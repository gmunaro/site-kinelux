import { useEffect, useRef, useState } from 'react';
import type { OrbitTile } from './labMedia';

export type OrbitBackend = 'webgpu' | 'webgl2' | 'unsupported';

interface OrbitStageProps {
  atlasSrcs: readonly string[];
  tiles: readonly OrbitTile[];
  posterSrc: string;
  /** Called with the tile's filmId when a card that has a master is clicked. */
  onOpenFilm: (filmId: string) => void;
  className?: string;
}

const RING_RADIUS = 4.3;
const CARD_W = 1.72;
const CARD_H = CARD_W * (9 / 16);

/**
 * Real-time 3D stage: the Kinelux 5-ray emblem in faceted gold, ringed by eight
 * video cards fed from two 2x2 atlases. three.js WebGPURenderer, with its own
 * WebGL2 fallback. Drag horizontally to spin, hover to inspect, click to open the
 * DI player. Pauses rendering and video decode when scrolled off screen.
 */
export function OrbitStage({ atlasSrcs, tiles, posterSrc, onOpenFilm, className = '' }: OrbitStageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const onOpenFilmRef = useRef(onOpenFilm);
  onOpenFilmRef.current = onOpenFilm;

  const [backend, setBackend] = useState<OrbitBackend | null>(null);
  const [hovered, setHovered] = useState<OrbitTile | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    let disposed = false;
    let cleanup: (() => void) | null = null;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    void (async () => {
      const THREE = await import('three/webgpu');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      if (disposed) return;

      const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: false });
      try {
        await renderer.init();
      } catch {
        if (!disposed) setBackend('unsupported');
        return;
      }
      if (disposed) {
        renderer.dispose();
        return;
      }
      setBackend('isWebGPUBackend' in renderer.backend ? 'webgpu' : 'webgl2');

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setClearColor(0x030304, 1);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
      scene.environment = envTex;
      const fog = new THREE.Fog(0x030304, 9, 17);
      scene.fog = fog;

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
      const camBase = new THREE.Vector3(0, 1.35, 10.5);
      camera.position.copy(camBase);

      // --- Emblem: five faceted rays fanning from a common origin, longest in the centre ---
      const roughCanvas = document.createElement('canvas');
      roughCanvas.width = roughCanvas.height = 256;
      const rctx = roughCanvas.getContext('2d');
      if (rctx) {
        const img = rctx.createImageData(256, 256);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = 70 + Math.random() * 150;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
        rctx.putImageData(img, 0, 0);
      }
      const roughTex = new THREE.CanvasTexture(roughCanvas);
      roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
      roughTex.repeat.set(3, 6);

      const gold = new THREE.MeshPhysicalMaterial({
        color: 0xd1a05a,
        metalness: 1,
        roughness: 0.3,
        envMapIntensity: 1.5,
        roughnessMap: roughTex,
        clearcoat: 0.25,
        clearcoatRoughness: 0.4,
        flatShading: true,
      });

      const emblem = new THREE.Group();
      const rays: Array<{ angle: number; length: number; width: number }> = [
        { angle: 0, length: 2.35, width: 0.2 },
        { angle: 0.56, length: 1.95, width: 0.18 },
        { angle: -0.56, length: 1.95, width: 0.18 },
        { angle: 1.1, length: 1.45, width: 0.16 },
        { angle: -1.1, length: 1.45, width: 0.16 },
      ];
      const rayGeos: Array<InstanceType<typeof THREE.ConeGeometry>> = [];
      for (const ray of rays) {
        // Cone apex points at the fan origin; the wide square cap faces outward
        const geo = new THREE.ConeGeometry(ray.width, ray.length, 4, 1);
        geo.rotateY(Math.PI / 4);
        geo.rotateZ(Math.PI);
        geo.translate(0, ray.length / 2 + 0.32, 0);
        rayGeos.push(geo);
        const mesh = new THREE.Mesh(geo, gold);
        mesh.rotation.z = -ray.angle;
        emblem.add(mesh);
      }
      emblem.position.y = -0.95;
      const emblemPivot = new THREE.Group();
      emblemPivot.add(emblem);
      scene.add(emblemPivot);

      const key = new THREE.DirectionalLight(0xffe9c8, 3.2);
      key.position.set(3, 5, 6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x9fb6ff, 1.2);
      rim.position.set(-5, 2, -4);
      scene.add(rim);

      // --- Video ring ---
      const videos = videoRefs.current;
      const atlasTextures = atlasSrcs.map((_, i) => {
        const v = videos[i];
        if (!v) return null;
        const tex = new THREE.VideoTexture(v);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      });

      const ring = new THREE.Group();
      ring.rotation.x = 0.16;
      ring.position.y = -0.35;
      scene.add(ring);

      const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
      const frameGeo = new THREE.PlaneGeometry(CARD_W + 0.05, CARD_H + 0.05);
      const frameMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2e, toneMapped: false });
      const cards: Array<{
        group: InstanceType<typeof THREE.Group>;
        mesh: InstanceType<typeof THREE.Mesh>;
        mat: InstanceType<typeof THREE.MeshBasicMaterial>;
        tile: OrbitTile;
        baseAngle: number;
      }> = [];
      const ownedTextures: Array<{ dispose: () => void }> = [];

      tiles.forEach((tile, i) => {
        const source = atlasTextures[tile.atlas];
        let map: InstanceType<typeof THREE.VideoTexture> | null = null;
        if (source) {
          // Clones share the video; each one crops its own quadrant of the atlas
          map = source.clone();
          map.repeat.set(0.5, 0.5);
          map.offset.set(tile.col * 0.5, (1 - tile.row) * 0.5);
          ownedTextures.push(map);
        }
        const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false });
        const mesh = new THREE.Mesh(cardGeo, mat);
        mesh.userData.tileIndex = i;
        const frame = new THREE.Mesh(frameGeo, frameMat);
        frame.position.z = -0.01;
        const group = new THREE.Group();
        group.add(frame);
        group.add(mesh);
        ring.add(group);
        cards.push({ group, mesh, mat, tile, baseAngle: (i / tiles.length) * Math.PI * 2 });
      });

      // --- Interaction: horizontal drag spins the ring, hover inspects, click opens ---
      const pointer = new THREE.Vector2(10, 10);
      const parallax = new THREE.Vector2(0, 0);
      const raycaster = new THREE.Raycaster();
      let ringAngle = 0;
      let ringVelocity = reducedMotion ? 0 : 0.12;
      let dragging = false;
      let dragMoved = 0;
      let lastX = 0;
      let hoverIndex = -1;
      // Landscape: wide flat ring. Portrait: narrow, steeper ellipse that spreads cards vertically
      let radiusX = RING_RADIUS;
      let cardMul = 1;

      const toNdc = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        parallax.copy(pointer);
      };
      const onPointerDown = (e: PointerEvent) => {
        dragging = true;
        dragMoved = 0;
        lastX = e.clientX;
        toNdc(e);
      };
      const onPointerMove = (e: PointerEvent) => {
        toNdc(e);
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        dragMoved += Math.abs(dx);
        ringAngle += dx * 0.006;
        ringVelocity = dx * 0.35;
      };
      const pick = () => {
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(cards.map((c) => c.mesh), false)[0];
        return hit ? Number(hit.object.userData.tileIndex) : -1;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (dragging && dragMoved < 6) {
          toNdc(e);
          const filmId = cards[pick()]?.tile.filmId;
          if (filmId) onOpenFilmRef.current(filmId);
        }
        dragging = false;
      };
      const onPointerLeave = () => {
        dragging = false;
        pointer.set(10, 10);
        parallax.set(0, 0);
      };
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerLeave);
      canvas.addEventListener('pointerleave', onPointerLeave);

      const resize = () => {
        const w = Math.max(2, wrapper.clientWidth);
        const h = Math.max(2, wrapper.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Pull back on portrait screens so the whole ring stays in frame
        const portrait = camera.aspect < 0.8;
        camBase.z = portrait ? 13 : 10.5;
        const halfVisibleX = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * camBase.z;
        radiusX = portrait ? Math.max(1.0, halfVisibleX - 0.95) : RING_RADIUS;
        cardMul = portrait ? 0.82 : 1;
        ring.rotation.x = portrait ? 0.42 : 0.16;
        // Fog band follows the camera so the far side of the ring dims instead of vanishing
        fog.near = camBase.z - 1.5;
        fog.far = camBase.z + 6.5;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(wrapper);

      const timer = new THREE.Timer();
      const tick = () => {
        timer.update();
        const dt = Math.min(0.05, timer.getDelta());
        const t = timer.getElapsed();

        // Idle drift toward a slow cruise; drag injects momentum that decays
        const cruise = reducedMotion ? 0 : 0.12;
        const target = hoverIndex >= 0 ? cruise * 0.15 : cruise;
        if (!dragging) {
          ringVelocity += (target - ringVelocity) * Math.min(1, dt * 1.6);
          ringAngle += ringVelocity * dt;
        }

        if (!reducedMotion) emblemPivot.rotation.y = t * 0.45;
        camera.position.x = camBase.x + parallax.x * 0.6;
        camera.position.y = camBase.y + parallax.y * 0.35;
        camera.position.z = camBase.z;
        camera.lookAt(0, 0.15, 0);

        for (const [i, card] of cards.entries()) {
          const a = card.baseAngle + ringAngle;
          card.group.position.set(Math.sin(a) * radiusX, Math.sin(a * 2 + t * 0.6) * 0.08, Math.cos(a) * RING_RADIUS);
          card.group.quaternion.copy(camera.quaternion);
          // 0 at the back of the ring, 1 at the front
          const depth = (card.group.position.z / RING_RADIUS + 1) / 2;
          const hot = i === hoverIndex;
          const scale = (0.72 + depth * 0.38 + (hot ? 0.12 : 0)) * cardMul;
          card.group.scale.setScalar(scale);
          card.mat.color.setScalar(hot ? 1 : 0.28 + depth * 0.72);
          card.group.renderOrder = Math.round(depth * 100);
        }

        const nextHover = pick();
        if (nextHover !== hoverIndex) {
          hoverIndex = nextHover;
          canvas.style.cursor = hoverIndex >= 0 && cards[hoverIndex]?.tile.filmId ? 'pointer' : 'grab';
          setHovered(hoverIndex >= 0 ? (cards[hoverIndex]?.tile ?? null) : null);
        }

        renderer.render(scene, camera);
      };

      let running = false;
      const setRunning = (next: boolean) => {
        if (next === running) return;
        running = next;
        void renderer.setAnimationLoop(next ? tick : null);
        for (const v of videos) {
          if (!v) continue;
          if (next && !reducedMotion) void v.play().catch(() => {});
          else v.pause();
        }
      };
      const io = new IntersectionObserver(([entry]) => setRunning(entry?.isIntersecting ?? true), {
        rootMargin: '120px 0px',
      });
      io.observe(wrapper);
      // Reduced motion still renders one composed frame
      if (reducedMotion) renderer.render(scene, camera);

      cleanup = () => {
        io.disconnect();
        ro.disconnect();
        void renderer.setAnimationLoop(null);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerLeave);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        for (const v of videos) v?.pause();
        ownedTextures.forEach((t) => t.dispose());
        atlasTextures.forEach((t) => t?.dispose());
        cards.forEach((c) => c.mat.dispose());
        rayGeos.forEach((g) => g.dispose());
        cardGeo.dispose();
        frameGeo.dispose();
        frameMat.dispose();
        gold.dispose();
        roughTex.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
      if (disposed) cleanup();
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [atlasSrcs, tiles]);

  return (
    <div ref={wrapperRef} className={`relative overflow-hidden bg-[#030304] ${className}`}>
      {(backend === null || backend === 'unsupported') && (
        <img
          src={posterSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
        />
      )}
      {atlasSrcs.map((src, i) => (
        <video
          key={src}
          ref={(el) => {
            videoRefs.current[i] = el;
          }}
          src={src}
          muted
          loop
          playsInline
          preload="auto"
          crossOrigin="anonymous"
          className="pointer-events-none absolute h-px w-px opacity-0"
        />
      ))}
      <canvas ref={canvasRef} className="block h-full w-full cursor-grab touch-pan-y select-none" />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-6 pb-6 sm:px-12 sm:pb-10">
        <div className="min-h-[3.25rem]" aria-live="polite">
          {hovered && (
            <>
              <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/55">{hovered.client}</p>
              <p className="font-display text-2xl font-semibold uppercase tracking-tight text-white sm:text-3xl">
                {hovered.title}
              </p>
            </>
          )}
        </div>
        {backend && backend !== 'unsupported' && (
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-emerald-300/80">
            {backend === 'webgpu' ? 'WebGPU' : 'WebGL2'} · 8 clipes · 2 decoders
          </span>
        )}
      </div>
    </div>
  );
}
