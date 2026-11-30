import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LabFilmItem } from './labMedia';

interface StudioVideoPlayerProps {
  film: LabFilmItem | null;
  onClose: () => void;
}

type MatteGuide = 'off' | '2.35:1' | '1.85:1';

const FPS = 24;

function formatSmpte(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.floor(safe * FPS);
  const ff = totalFrames % FPS;
  const totalSec = Math.floor(totalFrames / FPS);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60) % 60;
  const hh = Math.floor(totalSec / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

export function StudioVideoPlayer({ film, onClose }: StudioVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const openedAtRef = useRef<number>(performance.now());

  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [firstFrameMs, setFirstFrameMs] = useState<number | null>(null);
  const [matte, setMatte] = useState<MatteGuide>('off');
  const [useSecondary, setUseSecondary] = useState(false);

  const activeSrc = film
    ? useSecondary && film.secondarySrc
      ? film.secondarySrc
      : film.videoSrc
    : '';

  useEffect(() => {
    if (!film) return;
    openedAtRef.current = performance.now();
    setFirstFrameMs(null);
    setUseSecondary(false);
    setRate(1);
    setPlaying(true);
    setCurrentTime(0);
  }, [film]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }, []);

  const stepFrame = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setPlaying(false);
    const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta / FPS));
    v.currentTime = next;
    setCurrentTime(next);
  }, []);

  const cycleRate = useCallback((nextRate: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = nextRate;
    setRate(nextRate);
    if (v.paused) {
      void v.play();
      setPlaying(true);
    }
  }, []);

  const toggleTrack = useCallback(() => {
    if (!film?.secondarySrc) return;
    const v = videoRef.current;
    const savedTime = v ? v.currentTime : 0;
    const wasPlaying = v ? !v.paused : true;
    setUseSecondary((prev) => !prev);
    requestAnimationFrame(() => {
      const nextEl = videoRef.current;
      if (!nextEl) return;
      nextEl.currentTime = savedTime;
      if (wasPlaying) {
        void nextEl.play().catch(() => {});
      }
    });
  }, [film]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  // NLE / DaVinci Resolve keyboard shortcuts
  useEffect(() => {
    if (!film) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === ',') {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.key === '.') {
        e.preventDefault();
        stepFrame(1);
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        cycleRate(0.5);
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        cycleRate(rate === 1 ? 2 : 1);
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => !prev);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if ((e.key === 'a' || e.key === 'b') && film.secondarySrc) {
        toggleTrack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [film, onClose, togglePlay, stepFrame, cycleRate, rate, toggleFullscreen, toggleTrack]);

  // Accurate 24fps timecode loop
  useEffect(() => {
    if (!film) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        setCurrentTime(v.currentTime);
        if (Number.isFinite(v.duration) && v.duration > 0) {
          setDuration(v.duration);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [film]);

  if (!film) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${film.client} ${film.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-black text-[#F5F3EE]"
    >
      {/* Top DI Suite Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/50">
            DI PLAYER · 24FPS
          </span>
          <span className="hidden text-white/20 sm:inline">/</span>
          <span className="truncate font-mono text-xs uppercase tracking-[0.14em] text-white">
            {film.client} · {film.title}
          </span>
          {firstFrameMs !== null && (
            <span className="hidden border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300 md:inline">
              1o frame: {firstFrameMs}ms
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {film.secondarySrc && (
            <button
              type="button"
              onClick={toggleTrack}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors ${
                useSecondary
                  ? 'border-white bg-white text-black'
                  : 'border-white/20 text-white/80 hover:border-white/50'
              }`}
            >
              <Layers className="h-3 w-3" />
              {useSecondary ? film.secondaryLabel || 'BREAKDOWN' : 'FINAL CGI'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar player"
            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-white/80 transition-colors hover:border-white hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center Video Viewport */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black px-2 py-4 sm:px-8">
        <div className="relative max-h-full w-full max-w-6xl overflow-hidden bg-black">
          <video
            key={activeSrc}
            ref={videoRef}
            src={activeSrc}
            poster={film.posterSrc}
            autoPlay
            loop
            playsInline
            muted={muted}
            onLoadedData={() => {
              if (firstFrameMs === null) {
                setFirstFrameMs(Math.max(1, Math.round(performance.now() - openedAtRef.current)));
              }
            }}
            onClick={togglePlay}
            className="mx-auto max-h-[72svh] w-full cursor-pointer object-contain"
          />

          {/* Scope / Aspect Viewing Guides (Nuke / DaVinci style) */}
          {matte !== 'off' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
              <div
                className="w-full border-b border-white/25 bg-black/75 transition-all"
                style={{ height: matte === '2.35:1' ? '12.5%' : '4.5%' }}
              />
              <div
                className="w-full border-t border-white/25 bg-black/75 transition-all"
                style={{ height: matte === '2.35:1' ? '12.5%' : '4.5%' }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom NLE Transport Bar */}
      <div className="border-t border-white/10 bg-[#050506] px-4 py-3 sm:px-6">
        {/* Scrub Timeline */}
        <div className="mb-3 flex items-center gap-3">
          <span className="w-24 font-mono text-xs tabular-nums text-white">
            {formatSmpte(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={1 / FPS}
            value={currentTime}
            aria-label="Linha do tempo"
            onChange={(e) => {
              const v = videoRef.current;
              const t = Number(e.target.value);
              if (v) v.currentTime = t;
              setCurrentTime(t);
            }}
            className="h-1 flex-1 cursor-pointer appearance-none bg-white/20 accent-white"
            style={{
              background: `linear-gradient(to right, #ffffff ${progress}%, rgba(255,255,255,0.18) ${progress}%)`,
            }}
          />
          <span className="w-24 text-right font-mono text-xs tabular-nums text-white/50">
            {formatSmpte(duration)}
          </span>
        </div>

        {/* Transport Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-9 items-center gap-1.5 border border-white/20 px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white hover:bg-white hover:text-black"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'PAUSA' : 'PLAY'}
            </button>
            <button
              type="button"
              onClick={() => stepFrame(-1)}
              title="Voltar 1 frame (,)"
              className="inline-flex h-9 items-center gap-1 border border-white/15 px-2.5 font-mono text-[11px] text-white/80 hover:border-white/50 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              -1F
            </button>
            <button
              type="button"
              onClick={() => stepFrame(1)}
              title="Avançar 1 frame (.)"
              className="inline-flex h-9 items-center gap-1 border border-white/15 px-2.5 font-mono text-[11px] text-white/80 hover:border-white/50 hover:text-white"
            >
              +1F
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            <div className="ml-1 hidden items-center border border-white/15 sm:flex">
              {[0.5, 1, 2].map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => cycleRate(speed)}
                  className={`h-9 px-2.5 font-mono text-[11px] ${
                    rate === speed ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Matte Guides */}
            <div className="hidden items-center border border-white/15 md:flex">
              {(['off', '2.35:1', '1.85:1'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setMatte(g)}
                  className={`h-8 px-2 font-mono text-[10px] uppercase tracking-[0.12em] ${
                    matte === g ? 'bg-white text-black' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {g === 'off' ? 'FULL' : g}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Ativar som' : 'Silenciar'}
              className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-white/80 hover:border-white/50"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Tela cheia"
              className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-white/80 hover:border-white/50"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-2 hidden font-mono text-[10px] tracking-[0.12em] text-white/40 sm:block">
          ATALHOS: ESPACO PLAY/PAUSA · , / . FRAME A FRAME · J/K/L SHUTTLE · M SOM · F TELA CHEIA · {film.pipeline}
        </p>
      </div>
    </div>
  );
}
