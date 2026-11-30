import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Droplets,
  Eraser,
  Film,
  Layers,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Vote,
  Waves,
} from 'lucide-react';
import { LAB_MEDIA, type LabFilmItem } from '../lab/labMedia';
import { GpuVideoCanvas, type GpuVideoCanvasHandle } from '../lab/GpuVideoCanvas';
import type { FluidIntensity, GpuEngineStatus } from '../lab/gpuFluidEngine';
import { FilmPlayer, type FilmPlayerItem } from '../components/FilmPlayer';
import { CaioVotingDrawer } from '../lab/CaioVotingDrawer';
import { OrbitStage } from '../lab/OrbitStage';

type DirectionId = 'A' | 'B' | 'C';
type PaletteMode = 'mono' | 'amber' | 'paper';
type HeroSourceMode = 'logo360' | 'showreel';

interface CreativeLabPageProps {
  onExit: () => void;
}

/** Resolves an orbit card's filmId to the item the DI player can open. */
function findFilm(filmId: string): LabFilmItem | undefined {
  const all: LabFilmItem[] = [LAB_MEDIA.showreelMaster, LAB_MEDIA.hboBreakdownPair, ...LAB_MEDIA.reelItems];
  return all.find((f) => f.id === filmId);
}

function backendLabel(status: GpuEngineStatus): string {
  switch (status.backend) {
    case 'webgpu':
      return `WebGPU · WGSL · ${status.simResolution}`;
    case 'webgl2-fluid':
      return `WebGL2 · Navier-Stokes · ${status.simResolution}`;
    case 'webgl2-ripple':
      return 'WebGL2 · Shader';
    case 'canvas2d':
      return 'Canvas 2D';
  }
}


/** Lab clips loop like dailies in a review room. */
function labFilmToPlayer(film: LabFilmItem): FilmPlayerItem {
  return {
    title: film.title,
    subtitle: film.client,
    src: film.videoSrc,
    poster: film.posterSrc,
    secondarySrc: film.secondarySrc,
    secondaryLabel: film.secondaryLabel,
    pipeline: film.pipeline,
    loop: true,
  };
}
export default function CreativeLabPage({ onExit }: CreativeLabPageProps) {
  const [direction, setDirection] = useState<DirectionId>('A');
  const [fluidIntensity, setFluidIntensity] = useState<FluidIntensity>('subtle');
  const [opticalGrain, setOpticalGrain] = useState(true);
  const [palette, setPalette] = useState<PaletteMode>('mono');
  const [heroSource, setHeroSource] = useState<HeroSourceMode>('logo360');
  const [gpuStatus, setGpuStatus] = useState<GpuEngineStatus>({
    backend: 'webgpu',
    fps: 60,
    simResolution: '224²',
  });

  // Dir A Breakdown Controls
  const [breakdownMode, setBreakdownMode] = useState<'brush' | 'wipe'>('brush');
  const [wipePos, setWipePos] = useState(0.5);
  const [brushPersist, setBrushPersist] = useState(false);
  const [breakdownPaused, setBreakdownPaused] = useState(false);
  const [selectedIndexFilm, setSelectedIndexFilm] = useState<LabFilmItem>(LAB_MEDIA.reelItems[0]!);

  // Dir B 3D Scroll Timeline state
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const [timelineProgress, setTimelineProgress] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  // Overlays
  const [playerFilm, setPlayerFilm] = useState<LabFilmItem | null>(null);
  const [voteOpen, setVoteOpen] = useState(false);
  const [controlsExpanded, setControlsExpanded] = useState(false);

  const heroCanvasRef = useRef<GpuVideoCanvasHandle | null>(null);
  const breakdownCanvasRef = useRef<GpuVideoCanvasHandle | null>(null);

  const switchDirection = useCallback((next: DirectionId) => {
    setDirection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (next === 'A') {
      setPalette((prev) => (prev === 'paper' ? 'mono' : prev));
      setFluidIntensity('subtle');
    } else if (next === 'B') {
      setPalette((prev) => (prev === 'paper' ? 'mono' : prev));
      setFluidIntensity('intense');
    } else if (next === 'C') {
      setPalette('paper');
      setFluidIntensity('subtle');
    }
  }, []);

  // Scroll-coupled 3D cinema timeline progress for Direction B
  useEffect(() => {
    if (direction !== 'B') return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = timelineRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
        const p = Math.min(1, Math.max(0, -rect.top / scrollable));
        setTimelineProgress(p);
        const idx = Math.min(
          LAB_MEDIA.timelineChapters.length - 1,
          Math.floor(p * LAB_MEDIA.timelineChapters.length),
        );
        setActiveChapterIdx(idx);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [direction]);

  const triggerFluidWave = (target: GpuVideoCanvasHandle | null) => {
    if (!target) return;
    target.splash(0.28, 0.52, 11.5, -4.5, 0.013);
    window.setTimeout(() => target.splash(0.68, 0.45, -10.5, 5.5, 0.013), 160);
    window.setTimeout(() => target.splash(0.5, 0.62, 6.0, -9.5, 0.012), 340);
  };

  const isLightPaper = direction === 'C' && palette === 'paper';
  const accentText = palette === 'amber' ? 'text-[#F7A828]' : isLightPaper ? 'text-[#0B0B0C]' : 'text-white';
  const accentBg =
    palette === 'amber'
      ? 'bg-[#F7A828] text-black'
      : isLightPaper
        ? 'bg-[#0B0B0C] text-[#F2EFE9]'
        : 'bg-white text-black';

  return (
    <div
      className={`min-h-[100svh] transition-colors duration-300 ${
        isLightPaper ? 'bg-[#F2EFE9] text-[#0B0B0C]' : 'bg-black text-[#F5F3EE]'
      }`}
    >
      {/* Floating Director's Control Bar */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-white/12 bg-black/85 text-[#F5F3EE] backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          {/* Left: Exit + Direction Switcher */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onExit}
              title="Voltar para o site atual"
              className="inline-flex h-8 items-center gap-1.5 border border-white/15 px-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-white/70 hover:border-white hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden md:inline">SITE ATUAL</span>
            </button>

            <nav aria-label="Direções artísticas" className="flex items-center border border-white/15">
              {(
                [
                  { id: 'A', short: 'A · DI', full: 'A · SALA DI' },
                  { id: 'B', short: 'B · 3D', full: 'B · FLUIDO 3D' },
                  { id: 'C', short: 'C · GAL', full: 'C · EDITORIAL' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchDirection(tab.id)}
                  className={`h-8 px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors sm:px-3.5 ${
                    direction === tab.id
                      ? 'bg-white font-semibold text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{tab.short}</span>
                  <span className="hidden sm:inline">{tab.full}</span>
                </button>
              ))}
            </nav>
          </div>

          {/* Center: Desktop Feature Toggles */}
          <div className="hidden items-center gap-2 xl:flex">
            {/* Fluid Level Toggle */}
            <div className="flex items-center border border-white/15">
              <span className="px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">
                FLUIDO
              </span>
              {(['off', 'subtle', 'intense'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setFluidIntensity(lvl)}
                  className={`h-8 px-2 font-mono text-[10px] uppercase ${
                    fluidIntensity === lvl ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {lvl === 'off' ? 'OFF' : lvl === 'subtle' ? 'SUTIL' : 'INTENSO'}
                </button>
              ))}
            </div>

            {/* Optical Grain Toggle */}
            <button
              type="button"
              onClick={() => setOpticalGrain((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 border px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                opticalGrain
                  ? 'border-white/50 bg-white/15 text-white'
                  : 'border-white/15 text-white/50'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              35MM {opticalGrain ? 'ON' : 'OFF'}
            </button>

            {/* Palette Toggle */}
            <div className="flex items-center border border-white/15">
              {(
                [
                  { id: 'mono', label: 'MONO' },
                  { id: 'amber', label: 'AMBAR' },
                  ...(direction === 'C' ? [{ id: 'paper' as const, label: 'PAPEL' }] : []),
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPalette(p.id)}
                  className={`h-8 px-2 font-mono text-[10px] uppercase ${
                    palette === p.id ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: GPU Status + Studio Player + Vote Button */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              className="hidden border border-white/15 px-2 py-1 font-mono text-[10px] text-emerald-300 lg:inline-block"
              title="Backend GPU ativo em tempo real"
            >
              {backendLabel(gpuStatus)} · {gpuStatus.fps} FPS
            </span>

            <button
              type="button"
              onClick={() => setControlsExpanded((prev) => !prev)}
              aria-label="Abrir controles de efeitos"
              className="inline-flex h-8 w-8 items-center justify-center border border-white/20 text-white/80 xl:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setPlayerFilm(LAB_MEDIA.showreelMaster)}
              className="hidden h-8 items-center gap-1.5 border border-white/25 px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:border-white sm:inline-flex"
            >
              <Film className="h-3.5 w-3.5" />
              PLAYER 24FPS
            </button>

            <button
              type="button"
              onClick={() => setVoteOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 bg-white px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black hover:opacity-90"
            >
              <Vote className="h-3.5 w-3.5" />
              VOTAR
            </button>
          </div>
        </div>

        {/* Collapsible Mobile / Tablet Effect Toggles */}
        {controlsExpanded && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 bg-[#070709] px-3 py-2.5 xl:hidden">
            <div className="flex items-center border border-white/15">
              <span className="px-2 font-mono text-[10px] text-white/50">FLUIDO</span>
              {(['off', 'subtle', 'intense'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setFluidIntensity(lvl)}
                  className={`h-7 px-2 font-mono text-[10px] uppercase ${
                    fluidIntensity === lvl ? 'bg-white text-black' : 'text-white/65'
                  }`}
                >
                  {lvl === 'off' ? 'OFF' : lvl === 'subtle' ? 'SUTIL' : 'MAX'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setOpticalGrain((prev) => !prev)}
              className={`h-7 border px-2 font-mono text-[10px] uppercase ${
                opticalGrain ? 'border-white bg-white/15 text-white' : 'border-white/15 text-white/50'
              }`}
            >
              35MM {opticalGrain ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() =>
                setPalette((prev) =>
                  direction === 'C'
                    ? prev === 'paper'
                      ? 'mono'
                      : 'paper'
                    : prev === 'mono'
                      ? 'amber'
                      : 'mono',
                )
              }
              className="h-7 border border-white/20 px-2 font-mono text-[10px] uppercase text-white/80"
            >
              TEMA: {palette}
            </button>
            <button
              type="button"
              onClick={() => setPlayerFilm(LAB_MEDIA.showreelMaster)}
              className="h-7 border border-white/20 px-2 font-mono text-[10px] uppercase text-white"
            >
              PLAYER 24FPS
            </button>
            <span className="font-mono text-[10px] text-emerald-300">
              {backendLabel(gpuStatus)} · {gpuStatus.fps} FPS
            </span>
          </div>
        )}
      </header>

      {/* ================================================================= */}
      {/* DIRECAO A: SALA DE COMPOSICAO (DI / NUKE)                         */}
      {/* ================================================================= */}
      {direction === 'A' && (
        <main className="pt-12">
          {/* A.1 Full-bleed Viewfinder Opening */}
          <section className="relative h-[calc(100svh-3rem)] min-h-[560px] w-full overflow-hidden border-b border-white/12 bg-black">
            <GpuVideoCanvas
              ref={heroCanvasRef}
              primarySrc={
                heroSource === 'logo360'
                  ? LAB_MEDIA.logo360.videoSrc
                  : LAB_MEDIA.showreelHero.videoSrc
              }
              posterSrc={
                heroSource === 'logo360'
                  ? LAB_MEDIA.logo360.posterSrc
                  : LAB_MEDIA.showreelHero.posterSrc
              }
              mode="fluid-refract"
              fluidIntensity={fluidIntensity}
              opticalGrain={opticalGrain}
              chromaticStrength={1.1}
              onStatus={setGpuStatus}
              className="h-full w-full"
            />

            {/* Viewfinder Corner Marks (non-blocking pointer events so fluid canvas stays interactive!) */}
            <div className="pointer-events-none absolute inset-4 sm:inset-8">
              <div className="absolute top-0 left-0 h-5 w-5 border-t border-l border-white/35" />
              <div className="absolute top-0 right-0 h-5 w-5 border-t border-r border-white/35" />
              <div className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-white/35" />
              <div className="absolute right-0 bottom-0 h-5 w-5 border-r border-b border-white/35" />
            </div>

            {/* Top HUD Info */}
            <div className="pointer-events-none absolute inset-x-0 top-6 flex items-center justify-between px-6 sm:px-12">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/65">
                DIRECAO A · SALA DE COMPOSICAO · ACEScg
              </div>
              <div className="pointer-events-auto flex items-center border border-white/20 bg-black/70 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setHeroSource('logo360')}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    heroSource === 'logo360' ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                  }`}
                >
                  LOGO 3D 360
                </button>
                <button
                  type="button"
                  onClick={() => setHeroSource('showreel')}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    heroSource === 'showreel' ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                  }`}
                >
                  REEL 10 ANOS
                </button>
              </div>
            </div>

            {/* Bottom Surgical Title & Action */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/55 to-transparent px-6 pt-24 pb-8 sm:px-12 sm:pb-12">
              <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-6 md:flex-row md:items-end">
                <div>
                  <p className={`font-mono text-[11px] uppercase tracking-[0.26em] ${accentText}`}>
                    VFX · CGI · POST-PRODUCTION · SAO PAULO · EST. 2016
                  </p>
                  <h1 className="mt-2 font-display text-6xl leading-[0.88] font-semibold uppercase tracking-[0.04em] text-white sm:text-8xl">
                    KINELUX STUDIOS
                  </h1>
                  <p className="mt-3 max-w-md font-mono text-[11px] uppercase tracking-[0.14em] text-white/60">
                    Arraste o cursor ou o dedo sobre o quadro para interagir com o fluido WebGPU em tempo real.
                  </p>
                </div>

                <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerFluidWave(heroCanvasRef.current)}
                    className="inline-flex h-11 items-center gap-2 border border-white/25 bg-black/75 px-4 font-mono text-[11px] uppercase tracking-[0.16em] text-white hover:border-white"
                  >
                    <Waves className="h-3.5 w-3.5" />
                    ONDA FLUIDA
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerFilm(LAB_MEDIA.showreelMaster)}
                    className={`inline-flex h-11 items-center gap-2 px-5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] ${accentBg}`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    ASSISTIR REEL 24FPS
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* A.2 REAL WebGPU Fluid-Brush Breakdown Stage (HBO Final vs Clay/Storyboard) */}
          <section className="mx-auto max-w-[1500px] border-b border-white/12 px-4 py-14 sm:px-10 sm:py-20">
            <div className="flex flex-col justify-between gap-4 border-b border-white/12 pb-6 md:flex-row md:items-end">
              <div>
                <p className={`font-mono text-[10px] uppercase tracking-[0.24em] ${accentText}`}>
                  INSPECAO DE CAMADAS · WEBGPU FLUID BRUSH
                </p>
                <h2 className="mt-2 font-display text-4xl font-semibold uppercase tracking-wide text-white sm:text-5xl">
                  {LAB_MEDIA.hboBreakdownPair.client} · {LAB_MEDIA.hboBreakdownPair.title}
                </h2>
              </div>
              <p className="max-w-md text-sm text-white/65">
                Dois masters 24fps sincronizados frame a frame no shader. Pinte com o cursor ou dedo para
                dissolver o render final no passe 3D / Storyboard real.
              </p>
            </div>

            <div className="mt-6">
              <div className="relative aspect-video w-full border border-white/15 bg-black">
                <GpuVideoCanvas
                  ref={breakdownCanvasRef}
                  primarySrc={LAB_MEDIA.hboBreakdownPair.videoSrc}
                  secondarySrc={LAB_MEDIA.hboBreakdownPair.secondarySrc}
                  posterSrc={LAB_MEDIA.hboBreakdownPair.posterSrc}
                  mode="fluid-brush"
                  fluidIntensity={fluidIntensity === 'off' ? 'subtle' : fluidIntensity}
                  opticalGrain={opticalGrain}
                  chromaticStrength={1.2}
                  ambientPulse={breakdownMode === 'brush'}
                  brushPersist={brushPersist}
                  splitWipe={breakdownMode === 'wipe' ? wipePos : null}
                  paused={breakdownPaused}
                  className="h-full w-full cursor-crosshair"
                />

                {/* Minimal Pass Labels */}
                <div className="pointer-events-none absolute top-3 left-3 bg-black/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/85">
                  {breakdownMode === 'brush'
                    ? 'PINTE PARA REVELAR CLAY / STORYBOARD'
                    : 'ESQ: CLAY / STORYBOARD · DIR: FINAL CGI'}
                </div>
              </div>

              {/* Surgical Nuke Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-x border-b border-white/15 bg-[#060608] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex border border-white/20">
                    <button
                      type="button"
                      onClick={() => setBreakdownMode('brush')}
                      className={`inline-flex h-8 items-center gap-1.5 px-3 font-mono text-[10px] uppercase tracking-[0.14em] ${
                        breakdownMode === 'brush' ? 'bg-white text-black' : 'text-white/70'
                      }`}
                    >
                      <Droplets className="h-3 w-3" />
                      PINCEL FLUIDO
                    </button>
                    <button
                      type="button"
                      onClick={() => setBreakdownMode('wipe')}
                      className={`inline-flex h-8 items-center gap-1.5 px-3 font-mono text-[10px] uppercase tracking-[0.14em] ${
                        breakdownMode === 'wipe' ? 'bg-white text-black' : 'text-white/70'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      WIPE A/B
                    </button>
                  </div>

                  {breakdownMode === 'brush' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setBrushPersist((prev) => !prev)}
                        className={`h-8 border px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                          brushPersist
                            ? 'border-white bg-white/15 text-white'
                            : 'border-white/15 text-white/60'
                        }`}
                      >
                        {brushPersist ? 'TINTA PERMANENTE: ON' : 'AUTO-CURA: ON'}
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerFluidWave(breakdownCanvasRef.current)}
                        className="inline-flex h-8 items-center gap-1.5 border border-white/15 px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/80 hover:border-white"
                      >
                        <Waves className="h-3 w-3" />
                        REVELAR ONDA
                      </button>
                      <button
                        type="button"
                        onClick={() => breakdownCanvasRef.current?.clearDye()}
                        className="inline-flex h-8 items-center gap-1.5 border border-white/15 px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/70 hover:border-white"
                      >
                        <Eraser className="h-3 w-3" />
                        LIMPAR
                      </button>
                    </>
                  )}

                  {breakdownMode === 'wipe' && (
                    <div className="flex items-center gap-2 px-2">
                      <span className="font-mono text-[10px] text-white/55">CLAY</span>
                      <input
                        type="range"
                        min={0.05}
                        max={0.95}
                        step={0.01}
                        value={wipePos}
                        aria-label="Posição do wipe A/B"
                        onChange={(e) => setWipePos(Number(e.target.value))}
                        className="w-36 accent-white sm:w-52"
                      />
                      <span className="font-mono text-[10px] text-white/55">FINAL</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBreakdownPaused((prev) => !prev)}
                    className="inline-flex h-8 items-center gap-1.5 border border-white/15 px-2.5 font-mono text-[10px] uppercase text-white/80 hover:border-white"
                  >
                    {breakdownPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    {breakdownPaused ? 'RETOMAR' : 'CONGELAR'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerFilm(LAB_MEDIA.hboBreakdownPair)}
                    className="inline-flex h-8 items-center gap-1.5 border border-white/25 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:bg-white hover:text-black"
                  >
                    PLAYER 24FPS
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* A.3 Minimalist Post-Production Reel Sheet (Zero SaaS Cards) */}
          <section className="mx-auto max-w-[1500px] px-4 py-14 sm:px-10 sm:py-20">
            <div className="mb-8 flex items-end justify-between">
              <div>
                <p className={`font-mono text-[10px] uppercase tracking-[0.24em] ${accentText}`}>
                  INDICE DE FILMES & BREAKDOWNS REAIS
                </p>
                <h2 className="mt-2 font-display text-4xl font-semibold uppercase tracking-wide text-white">
                  Sem cards, sem caixas: só o trabalho
                </h2>
              </div>
              <span className="hidden font-mono text-[11px] text-white/45 md:inline">
                HOVER PARA PREVIEW · CLIQUE PARA PLAYER DI 24FPS
              </span>
            </div>

            <div className="grid gap-10 lg:grid-cols-12">
              <div className="divide-y divide-white/12 border-y border-white/12 lg:col-span-7">
                {LAB_MEDIA.reelItems.map((film, idx) => {
                  const isActive = selectedIndexFilm.id === film.id;
                  return (
                    <button
                      key={film.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndexFilm(film)}
                      onFocus={() => setSelectedIndexFilm(film)}
                      onClick={() => setPlayerFilm(film)}
                      className={`group flex w-full items-center justify-between gap-4 py-5 text-left transition-colors ${
                        isActive ? 'text-white' : 'text-white/55 hover:text-white'
                      }`}
                    >
                      <div className="flex items-baseline gap-4">
                        <span className="font-mono text-xs text-white/40">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <p className="font-display text-2xl font-semibold uppercase tracking-wide sm:text-3xl">
                            {film.client} · {film.title}
                          </p>
                          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white/45">
                            {film.pipeline}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono text-[11px] tabular-nums text-white/60">
                        <div>{film.duration}</div>
                        <div className="text-[10px] text-white/35">{film.year}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sticky Preview Monitor */}
              <div className="lg:col-span-5">
                <div className="border border-white/15 bg-black">
                  <video
                    key={selectedIndexFilm.videoSrc}
                    src={selectedIndexFilm.videoSrc}
                    poster={selectedIndexFilm.posterSrc}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="aspect-video w-full object-cover"
                  />
                  <div className="flex items-center justify-between border-t border-white/12 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs uppercase text-white">
                        {selectedIndexFilm.client} · {selectedIndexFilm.title}
                      </p>
                      <p className="mt-0.5 text-xs text-white/55">{selectedIndexFilm.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPlayerFilm(selectedIndexFilm)}
                      className={`ml-3 shrink-0 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] ${accentBg}`}
                    >
                      ABRIR
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ================================================================= */}
      {/* DIRECAO B: CINEMA ESCULTORICO & FLUIDO (10 ANOS EM 3D)            */}
      {/* ================================================================= */}
      {direction === 'B' && (
        <main className="bg-[#030304] pt-12 text-[#F5F3EE]">
          {/* B.1 Full-bleed Liquid Cinema Hero */}
          <section className="relative h-[calc(100svh-3rem)] min-h-[580px] w-full overflow-hidden border-b border-white/10">
            <GpuVideoCanvas
              ref={heroCanvasRef}
              primarySrc={LAB_MEDIA.showreelHero.videoSrc}
              posterSrc={LAB_MEDIA.showreelHero.posterSrc}
              mode="fluid-refract"
              fluidIntensity={fluidIntensity}
              opticalGrain={opticalGrain}
              chromaticStrength={1.6}
              onStatus={setGpuStatus}
              className="h-full w-full"
            />

            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/45 via-transparent to-black/85 px-6 py-8 sm:px-12 sm:py-12">
              <div className="flex items-center justify-between">
                <p className={`font-mono text-[10px] uppercase tracking-[0.26em] ${accentText}`}>
                  DIRECAO B · CINEMA ESCULTORICO & DINAMICA DE FLUIDOS
                </p>
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
                  NAVIER-STOKES GPU · REAL TIME
                </span>
              </div>

              <div className="mx-auto w-full max-w-[1440px]">
                <h1 className="max-w-4xl font-display text-6xl leading-[0.86] font-semibold uppercase tracking-tight text-white sm:text-8xl lg:text-[7.5rem]">
                  A IMAGEM EM ESTADO LIQUIDO
                </h1>
                <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <p className="max-w-lg text-sm text-white/75 sm:text-base">
                    O showreel real da Kinelux vira textura viva na GPU. Mova o mouse ou deslize o dedo
                    para deformar o filme com simulacao de fluidos e refracao otica real.
                  </p>

                  {/* Live Shader Presets */}
                  <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFluidIntensity('intense');
                        setOpticalGrain(true);
                        triggerFluidWave(heroCanvasRef.current);
                      }}
                      className={`h-10 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] ${accentBg}`}
                    >
                      MERCURIO LIQUIDO
                    </button>
                    <button
                      type="button"
                      onClick={() => setFluidIntensity('subtle')}
                      className="h-10 border border-white/25 bg-black/60 px-4 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:border-white"
                    >
                      SUTIL
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerFluidWave(heroCanvasRef.current)}
                      className="inline-flex h-10 items-center gap-1.5 border border-white/25 bg-black/60 px-4 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:border-white"
                    >
                      <Waves className="h-3.5 w-3.5" />
                      IMPULSO
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* B.1b Orbit: 8 real clips playing at once around the 3D emblem */}
          <section className="relative border-b border-white/10">
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-6 pt-8 sm:px-12 sm:pt-12">
              <div>
                <p className={`font-mono text-[10px] uppercase tracking-[0.26em] ${accentText}`}>
                  ORBITA · 8 FILMES AO VIVO · WEBGPU
                </p>
                <h2 className="mt-2 font-display text-4xl leading-[0.9] font-semibold uppercase tracking-tight text-white sm:text-6xl">
                  O emblema e o trabalho
                </h2>
              </div>
              <p className="hidden max-w-xs text-right font-mono text-[10px] uppercase tracking-[0.18em] text-white/50 sm:block">
                Arraste para girar · clique num filme para abrir o player 24fps
              </p>
            </div>
            <OrbitStage
              atlasSrcs={LAB_MEDIA.orbit.atlasSrcs}
              tiles={LAB_MEDIA.orbit.tiles}
              posterSrc={LAB_MEDIA.orbit.posterSrc}
              onOpenFilm={(filmId) => {
                const film = findFilm(filmId);
                if (film) setPlayerFilm(film);
              }}
              className="h-[calc(100svh-3rem)] min-h-[560px] w-full"
            />
          </section>

          {/* B.2 3D Scroll-Driven Cinema Timeline (10 Years Storytelling in Motion) */}
          <section ref={timelineRef} className="relative h-[320svh] border-b border-white/10 bg-[#030304]">
            <div className="sticky top-12 flex h-[calc(100svh-3rem)] flex-col justify-between overflow-hidden px-6 py-8 sm:px-12">
              {/* Top Timeline Header */}
              <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between">
                <div>
                  <p className={`font-mono text-[10px] uppercase tracking-[0.24em] ${accentText}`}>
                    STORYTELLING 3D NO SCROLL · 2016 → 2026
                  </p>
                  <p className="mt-1 font-mono text-xs text-white/55">
                    Role a pagina para navegar pelos 10 anos da Kinelux em profundidade 3D
                  </p>
                </div>
                <div className="hidden items-center gap-2 sm:flex">
                  {LAB_MEDIA.timelineChapters.map((chap, idx) => (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => {
                        const el = timelineRef.current;
                        if (!el) return;
                        const top = el.offsetTop + (idx / LAB_MEDIA.timelineChapters.length) * (el.offsetHeight - window.innerHeight);
                        window.scrollTo({ top, behavior: 'smooth' });
                      }}
                      className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                        activeChapterIdx === idx
                          ? 'border-white bg-white text-black'
                          : 'border-white/15 text-white/55 hover:border-white/40'
                      }`}
                    >
                      {chap.era.slice(0, 4)}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3D Perspective Stage of Flying Live Video Planes */}
              <div
                className="relative mx-auto my-auto flex h-[54svh] w-full max-w-[1200px] items-center justify-center"
                style={{ perspective: '1400px' }}
              >
                {LAB_MEDIA.timelineChapters.map((chapter, idx) => {
                  const total = LAB_MEDIA.timelineChapters.length;
                  const chapterPos = timelineProgress * (total - 1);
                  const delta = idx - chapterPos; // 0 = centered front
                  const absDelta = Math.abs(delta);
                  const tx = delta * 52; // % horizontal slide
                  const tz = -absDelta * 260; // depth push
                  const ry = Math.max(-26, Math.min(26, -delta * 18));
                  const opacity = Math.max(0.12, 1 - absDelta * 0.62);
                  const scale = Math.max(0.74, 1 - absDelta * 0.14);

                  return (
                    <article
                      key={chapter.id}
                      style={{
                        transform: `translate3d(${tx}%, 0, ${tz}px) rotateY(${ry}deg) scale(${scale})`,
                        opacity,
                        zIndex: Math.round(10 - absDelta * 3),
                        transformStyle: 'preserve-3d',
                      }}
                      className="absolute inset-x-0 mx-auto w-[92%] max-w-[820px] transition-opacity duration-150 will-change-transform"
                    >
                      <div className="relative aspect-video overflow-hidden border border-white/20 bg-black shadow-2xl">
                        <video
                          src={chapter.videoSrc}
                          poster={chapter.posterSrc}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
                          <p className={`font-mono text-[10px] uppercase tracking-[0.24em] ${accentText}`}>
                            {chapter.era} · {chapter.metrics}
                          </p>
                          <h2 className="mt-1.5 font-display text-3xl font-semibold uppercase tracking-wide text-white sm:text-5xl">
                            {chapter.title}
                          </h2>
                          <p className="mt-2 max-w-xl text-xs text-white/75 sm:text-sm">
                            {chapter.caption}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Bottom Scroll Progress Scrubber */}
              <div className="mx-auto flex w-full max-w-[1440px] items-center gap-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                  CAPITULO 0{activeChapterIdx + 1} / 0{LAB_MEDIA.timelineChapters.length}
                </span>
                <div className="h-px flex-1 bg-white/15">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{ width: `${Math.max(4, timelineProgress * 100)}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] tabular-nums text-white/50">
                  {Math.round(timelineProgress * 100)}%
                </span>
              </div>
            </div>
          </section>

          {/* B.3 Sculptural 3D Kinelux Emblem Finale */}
          <section className="relative grid min-h-[70svh] items-center gap-8 px-6 py-16 sm:px-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="aspect-video w-full border border-white/12">
                <GpuVideoCanvas
                  primarySrc={LAB_MEDIA.logo360.videoSrc}
                  posterSrc={LAB_MEDIA.logo360.posterSrc}
                  mode="fluid-refract"
                  fluidIntensity={fluidIntensity}
                  opticalGrain={opticalGrain}
                  chromaticStrength={1.3}
                  className="h-full w-full"
                />
              </div>
            </div>
            <div className="lg:col-span-5">
              <p className={`font-mono text-[10px] uppercase tracking-[0.24em] ${accentText}`}>
                ASSET REAL DO TRUENAS · LOGO 3D 360
              </p>
              <h2 className="mt-3 font-display text-4xl font-semibold uppercase leading-none text-white sm:text-6xl">
                Emblema real da Kinelux em fluido GPU
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-white/70">
                Em vez de efeitos genericos de IA, usamos os proprios renders 3D do estudio (como o
                KIN_Logo_360_v01 do TrueNAS) combinados com fisica de fluidos em WebGPU.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setPlayerFilm(LAB_MEDIA.showreelMaster)}
                  className={`px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] ${accentBg}`}
                >
                  TESTAR PLAYER 24FPS
                </button>
                <button
                  type="button"
                  onClick={() => setVoteOpen(true)}
                  className="border border-white/25 px-5 py-3 font-mono text-[11px] uppercase tracking-[0.18em] text-white hover:border-white"
                >
                  VOTAR NA DIRECAO B
                </button>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ================================================================= */}
      {/* DIRECAO C: GALERIA EDITORIAL BRUTA (MUSEU DE CINEMA)              */}
      {/* ================================================================= */}
      {direction === 'C' && (
        <main className="pt-12">
          {/* C.1 Editorial Masthead */}
          <section
            className={`mx-auto max-w-[1520px] border-b px-6 pt-14 pb-16 sm:px-12 sm:pt-20 ${
              isLightPaper ? 'border-black/15' : 'border-white/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.26em] opacity-60">
                DIRECAO C · GALERIA EDITORIAL · SAO PAULO · EST. 2016
              </p>
              <button
                type="button"
                onClick={() => setPalette((prev) => (prev === 'paper' ? 'mono' : 'paper'))}
                className={`inline-flex items-center gap-2 border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] ${
                  isLightPaper
                    ? 'border-black/30 text-black hover:bg-black hover:text-[#F2EFE9]'
                    : 'border-white/30 text-white hover:bg-white hover:text-black'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                {isLightPaper ? 'VER EM FUNDO ESCURO' : 'VER EM PAPEL CLARO'}
              </button>
            </div>

            <h1 className="mt-8 font-display text-[clamp(3.6rem,11vw,10.5rem)] leading-[0.84] font-semibold uppercase tracking-[-0.02em]">
              KINELUX
            </h1>

            <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-4">
                <p className="text-base leading-relaxed opacity-80 sm:text-lg">
                  Zero caixas arredondadas, zero badges neon, zero aparencia de template de IA.
                  Tipografia crua de catalogo de cinema, espaco negativo generoso e o filme falando
                  sozinho em tela cheia.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setPlayerFilm(LAB_MEDIA.showreelMaster)}
                    className={`px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] ${accentBg}`}
                  >
                    SHOWREEL 10 ANOS
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoteOpen(true)}
                    className={`border px-5 py-3 font-mono text-[11px] uppercase tracking-[0.18em] ${
                      isLightPaper
                        ? 'border-black/35 text-black hover:bg-black hover:text-[#F2EFE9]'
                        : 'border-white/30 text-white hover:bg-white hover:text-black'
                    }`}
                  >
                    VOTAR NA DIRECAO C
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="aspect-[16/9] w-full overflow-hidden">
                  <GpuVideoCanvas
                    ref={heroCanvasRef}
                    primarySrc={LAB_MEDIA.showreelHero.videoSrc}
                    posterSrc={LAB_MEDIA.showreelHero.posterSrc}
                    mode="fluid-refract"
                    fluidIntensity={fluidIntensity}
                    opticalGrain={opticalGrain}
                    chromaticStrength={0.75}
                    onStatus={setGpuStatus}
                    className="h-full w-full"
                  />
                </div>
                <div className="mt-2.5 flex justify-between font-mono text-[10px] uppercase tracking-[0.18em] opacity-55">
                  <span>FIG. 01 · SHOWREEL 10 ANOS (2026)</span>
                  <span>24FPS · WEBGPU FLUID INERTIA</span>
                </div>
              </div>
            </div>
          </section>

          {/* C.2 Asymmetric Cinema Exhibition */}
          <section className="mx-auto max-w-[1520px] space-y-20 px-6 py-16 sm:px-12 sm:py-24">
            {LAB_MEDIA.reelItems.map((film, idx) => {
              const reversed = idx % 2 === 1;
              return (
                <article
                  key={film.id}
                  className={`grid gap-8 border-b pb-16 lg:grid-cols-12 lg:items-end ${
                    isLightPaper ? 'border-black/15' : 'border-white/15'
                  }`}
                >
                  <div className={reversed ? 'lg:order-2 lg:col-span-8' : 'lg:col-span-8'}>
                    <button
                      type="button"
                      onClick={() => setPlayerFilm(film)}
                      className="group relative block w-full overflow-hidden bg-black text-left"
                    >
                      <video
                        src={film.videoSrc}
                        poster={film.posterSrc}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="aspect-video w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                      />
                      <span className="absolute right-4 bottom-4 bg-black/80 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white opacity-90 group-hover:bg-white group-hover:text-black">
                        ABRIR PLAYER 24FPS
                      </span>
                    </button>
                  </div>

                  <div className={reversed ? 'lg:order-1 lg:col-span-4' : 'lg:col-span-4'}>
                    <p className="font-mono text-[10px] uppercase tracking-[0.22em] opacity-50">
                      OBRA 0{idx + 1} / {film.year} · {film.duration}
                    </p>
                    <h2 className="mt-2 font-display text-4xl font-semibold uppercase tracking-wide sm:text-5xl">
                      {film.client}
                    </h2>
                    <p className="font-display text-xl uppercase tracking-wide opacity-70">
                      {film.title}
                    </p>
                    <p className="mt-4 text-sm leading-relaxed opacity-75">{film.note}</p>
                    <p className="mt-4 border-t border-current/15 pt-3 font-mono text-[10px] uppercase tracking-[0.16em] opacity-55">
                      {film.pipeline}
                    </p>
                  </div>
                </article>
              );
            })}
          </section>
        </main>
      )}

      {/* Fullscreen Custom DI 24fps Video Player */}
      <FilmPlayer
        film={playerFilm ? labFilmToPlayer(playerFilm) : null}
        locale="pt"
        onClose={() => setPlayerFilm(null)}
        showLoadMetric
      />

      {/* Caio's Interactive Artistic Direction Voting Drawer */}
      <CaioVotingDrawer
        open={voteOpen}
        activeDirection={direction}
        onClose={() => setVoteOpen(false)}
      />
    </div>
  );
}
