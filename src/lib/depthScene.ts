import type { StillMotion } from '../data/stills';

/**
 * Turns stills into small 3D scenes: the depth of each picture moves its near and far parts apart
 * as the camera drifts, and a light travels over its relief. Camera and light follow the pointer
 * wherever it is on the page; with no pointer around they wander by themselves.
 *
 * One hidden WebGL canvas draws every scene and copies it to the 2D canvas of each, so a page can
 * hold any number of stills with a single GPU context and a single frame loop.
 */

export interface StillSources {
  picture: string;
  depth: string;
  front: string | null;
  back: string | null;
  backDepth: string | null;
}

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 at;
void main() {
  at = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform sampler2D relief; // r = nearness, gb = slope of the surface
uniform vec2 cover;       // share of the picture inside the frame
uniform float aspect;     // width / height of the picture
uniform vec2 shift;       // where the camera is
uniform vec2 lamp;        // where the light is, in the frame
uniform vec3 tint;
uniform float strength;
uniform float lod;
in vec2 at;
out vec4 color;

const int STEPS = 28;
const float PIVOT = 0.45; // depth that stays still

// Walks from the nearest plane to the farthest until the ray meets the surface
vec2 trace(vec2 from) {
  float plane = 1.0;
  float stride = 1.0 / float(STEPS);
  float before = -1.0;
  for (int i = 0; i <= STEPS; i++) {
    float gap = textureLod(relief, from + shift * (plane - PIVOT), 0.0).r - plane;
    if (gap >= 0.0) {
      plane += i == 0 ? 0.0 : stride * gap / (gap - before);
      break;
    }
    before = gap;
    plane -= stride;
  }
  return from + shift * (clamp(plane, 0.0, 1.0) - PIVOT);
}

void main() {
  vec2 frame = 0.5 + (at - 0.5) * cover;
  vec2 spot = trace(frame);
  vec4 base = textureLod(picture, spot, lod);
  vec3 surface = textureLod(relief, spot, 0.0).rgb;
  vec2 slope = (surface.gb - 0.5) * 2.0;
  vec3 normal = vec3(slope, sqrt(max(0.0, 1.0 - dot(slope, slope))));
  // A steep slope is a jump in depth, not a surface: lit as flat, or it would trace a ring
  normal = normalize(mix(vec3(0.0, 0.0, 1.0), normal, smoothstep(0.45, 0.9, normal.z)));

  vec2 source = 0.5 + (lamp - 0.5) * cover;
  vec3 ray = vec3((source.x - frame.x), (source.y - frame.y) / aspect, 0.34 - 0.08 * surface.r);
  float facing = max(0.0, dot(normal, normalize(ray)));
  float pool = exp(-9.0 * dot(ray.xy, ray.xy));
  float glow = strength * pool * (0.65 + 0.35 * surface.r) * (facing + 0.8 * pow(facing, 12.0));
  // Multiplies what is already there, so blacks stay black. Fades on the outline of a cut-out
  float lit = max(base.r, max(base.g, base.b));
  float inside = smoothstep(0.6, 1.0, base.a);
  vec3 light = vec3(0.8 + 0.25 * pool) + 1.7 * glow * inside * (0.25 + lit) * tint;
  vec3 bright = base.rgb * light;
  vec3 over = max(bright - 0.75, 0.0);
  color = vec4(min(bright - over + 0.25 * (1.0 - exp(-over * 2.5)), vec3(base.a)), base.a);
}`;

const UNIFORMS = ['cover', 'aspect', 'shift', 'lamp', 'tint', 'strength', 'lod', 'picture', 'relief'] as const;
type Uniform = (typeof UNIFORMS)[number];

interface Renderer {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  at: Record<Uniform, WebGLUniformLocation | null>;
}

interface Layer {
  picture: WebGLTexture;
  relief: WebGLTexture;
  width: number;
  height: number;
}

interface Scene {
  canvas: HTMLCanvasElement;
  motion: StillMotion;
  layers: Layer[];
  onDraw: () => void;
  drawn: boolean;
  /** Camera and light, each from -1 to 1 (light: 0 to 1), easing toward their targets. */
  camera: [number, number];
  lamp: [number, number];
  /** Offset in the wandering path, so neighbors do not move in step. */
  phase: number;
}

const MAX_WIDTH = 1920;
const POINTER_REST_MS = 2500;
/** Frames slower than this, on average, make the scenes draw at a lower resolution. */
const SLOW_FRAME_MS = 24;

let shared: Renderer | null | undefined;
const scenes = new Set<Scene>();
let frame = 0;
let last = 0;
let pace = 16;
let paced = 0;
let quality = 1;
let born = 0;
const pointer = { x: 0, y: 0, time: -Infinity };

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function createRenderer(): Renderer | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, premultipliedAlpha: true });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vertex || !fragment) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'corner');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const at = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Renderer['at'];
  gl.uniform1i(at.picture, 0);
  gl.uniform1i(at.relief, 1);
  // The last frame of each scene stays on its own canvas; the next scene to mount starts over
  canvas.addEventListener('webglcontextlost', () => {
    shared = undefined;
    scenes.clear();
  });
  return { canvas, gl, at };
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function upload(gl: WebGL2RenderingContext, image: HTMLImageElement, mipmaps: boolean): WebGLTexture {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

/** Squeezes any distance into -1..1, almost linear near zero. */
const soft = (value: number) => value / Math.sqrt(1 + value * value);

function draw(renderer: Renderer, scene: Scene, now: number, ease: number): void {
  const { canvas, motion, layers } = scene;
  const box = canvas.getBoundingClientRect();
  if (box.width === 0 || box.height === 0 || layers.length === 0) return;

  // The wandering path never repeats in step, and keeps breathing a little under the pointer
  const time = now / 1000 + scene.phase;
  const wander: [number, number] = [Math.sin(time * 0.6), Math.cos(time * 0.43)];
  const middle: [number, number] = [box.left + box.width / 2, box.top + box.height / 2];
  const following = now - pointer.time < POINTER_REST_MS;
  const over =
    Math.abs(pointer.x - middle[0]) < box.width / 2 && Math.abs(pointer.y - middle[1]) < box.height / 2;
  const guided = following || (over && pointer.time > 0);
  const camera = guided
    ? [
        soft((pointer.x - middle[0]) / (box.width * 0.6)) + wander[0] * 0.12,
        soft((pointer.y - middle[1]) / (box.height * 0.9)) + wander[1] * 0.12,
      ]
    : // Scrolling past a still also walks around it
      [
        wander[0] * 0.7 + soft((middle[0] / window.innerWidth - 0.5) * 1.2) * 0.5,
        wander[1] * 0.6 + soft((middle[1] / window.innerHeight - 0.5) * 1.2) * 0.5,
      ];
  const lamp = guided
    ? [
        Math.min(1.15, Math.max(-0.15, (pointer.x - box.left) / box.width)),
        Math.min(1.2, Math.max(-0.2, (pointer.y - box.top) / box.height)),
      ]
    : [0.5 + Math.cos(time * 0.8) * 0.45, 0.35 + Math.sin(time * 0.8) * 0.35];
  for (const axis of [0, 1] as const) {
    scene.camera[axis] += ((camera[axis] ?? 0) - scene.camera[axis]) * ease;
    scene.lamp[axis] += ((lamp[axis] ?? 0) - scene.lamp[axis]) * ease;
  }

  const density = Math.min(window.devicePixelRatio, 2, MAX_WIDTH / box.width) * quality;
  const width = Math.round(box.width * density);
  const height = Math.round(box.height * density);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const { gl, at } = renderer;
  if (renderer.canvas.width < width) renderer.canvas.width = width;
  if (renderer.canvas.height < height) renderer.canvas.height = height;
  gl.viewport(0, renderer.canvas.height - height, width, height);
  gl.clear(gl.COLOR_BUFFER_BIT);

  // Just enough zoom that the moving edges never show
  const zoom = 1 + Math.max(...motion.travel) * 1.3;
  gl.uniform2f(at.shift, scene.camera[0] * motion.travel[0], scene.camera[1] * motion.travel[1]);
  gl.uniform2f(at.lamp, scene.lamp[0], scene.lamp[1]);
  gl.uniform3f(at.tint, ...motion.tint);
  layers.forEach((layer, i) => {
    const aspect = layer.width / layer.height;
    const fit = width / height / aspect;
    const cover: [number, number] = [Math.min(1, fit) / zoom, Math.min(1, 1 / fit) / zoom];
    gl.uniform2f(at.cover, ...cover);
    gl.uniform1f(at.aspect, aspect);
    gl.uniform1f(at.lod, Math.max(0, Math.log2((layer.width * cover[0]) / width) - 0.35));
    // The painted background behind a cut-out subject takes less light
    gl.uniform1f(at.strength, motion.light * (i < layers.length - 1 ? 0.5 : 1));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, layer.picture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, layer.relief);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  });

  const target = canvas.getContext('2d');
  if (!target) return;
  target.clearRect(0, 0, width, height);
  target.drawImage(renderer.canvas, 0, 0, width, height, 0, 0, width, height);
  if (!scene.drawn) {
    scene.drawn = true;
    scene.onDraw();
  }
}

function tick(now: number): void {
  frame = scenes.size > 0 ? requestAnimationFrame(tick) : 0;
  const elapsed = now - last;
  last = now;
  const ease = 1 - Math.exp(-Math.min(0.1, elapsed / 1000) * 5);
  // A gap this long is a tab coming back or a page loading, not a slow device
  if (elapsed < 200) {
    pace += (elapsed - pace) * 0.05;
    if (++paced > 40 && pace > SLOW_FRAME_MS && quality > 0.4) {
      quality *= 0.75;
      paced = 0;
    }
  }
  if (shared) for (const scene of scenes) draw(shared, scene, now, ease);
}

function onPointer(event: PointerEvent): void {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  // A finger only leads while it is down; afterwards the scene wanders again
  pointer.time = event.type === 'pointerleave' ? -Infinity : performance.now();
}

/**
 * Draws a still on the canvas until the returned cleanup runs. `onDraw` fires at the first frame.
 * Does nothing when the browser has no WebGL2: the plain picture under the canvas stays.
 */
export function mountStill(
  canvas: HTMLCanvasElement,
  sources: StillSources,
  motion: StillMotion,
  onDraw: () => void,
): () => void {
  if (shared === undefined) shared = createRenderer();
  const renderer = shared;
  if (!renderer) return () => {};
  const { gl } = renderer;
  const scene: Scene = {
    canvas,
    motion,
    layers: [],
    onDraw,
    drawn: false,
    camera: [0, 0],
    lamp: [0.5, 0.3],
    phase: (born++ * 2.4) % 20,
  };
  let gone = false;

  const pairs: Array<[string, string]> =
    sources.front && sources.back && sources.backDepth
      ? [
          [sources.back, sources.backDepth],
          [sources.front, sources.depth],
        ]
      : [[sources.picture, sources.depth]];
  Promise.all(pairs.flat().map(loadImage))
    .then((images) => {
      if (gone || renderer !== shared) return;
      for (let i = 0; i < images.length; i += 2) {
        const [picture, relief] = [images[i], images[i + 1]];
        if (!picture || !relief) return;
        scene.layers.push({
          picture: upload(gl, picture, true),
          relief: upload(gl, relief, false),
          width: picture.naturalWidth,
          height: picture.naturalHeight,
        });
      }
      if (scenes.size === 0) {
        window.addEventListener('pointermove', onPointer, { passive: true });
        document.documentElement.addEventListener('pointerleave', onPointer);
      }
      scenes.add(scene);
      if (!frame) frame = requestAnimationFrame(tick);
    })
    .catch(() => {});

  return () => {
    gone = true;
    scenes.delete(scene);
    for (const layer of scene.layers) {
      gl.deleteTexture(layer.picture);
      gl.deleteTexture(layer.relief);
    }
    scene.layers = [];
    if (scenes.size === 0) {
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onPointer);
    }
  };
}
