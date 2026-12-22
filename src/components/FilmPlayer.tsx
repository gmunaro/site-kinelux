import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Locale, VideoSource } from '../types';
import { getCopy } from '../data/i18n';
import { useFocusTrap } from '../lib/useFocusTrap';
import { useMediaQuery } from '../lib/ambientVideo';
import { embedUrlFor, externalUrlFor } from '../lib/videoUrls';

/** What the player shows. `src` plays natively; without it (or if it fails to load) `embed` is used. */
export interface FilmPlayerItem {
  title: string;
  /** Client / production line above the title. */
  subtitle?: string;
  /** Absolute media URL (already passed through `assetUrl`). */
  src?: string;
  /** Same film above 1080p, played on screens that can show it. */
  largeSrc?: string;
  poster?: string;
  /** Alternate pass of the same shot (clay, storyboard) toggled with A/B. */
  secondarySrc?: string;
  secondaryLabel?: string;
  /** Pipeline line shown next to the shortcuts. */
  pipeline?: string;
  embed?: VideoSource;
  aspectRatio?: '16/9' | '2.35/1' | '4/3';
  loop?: boolean;
}

interface FilmPlayerProps {
  film: FilmPlayerItem | null;
  locale: Locale;
  onClose: () => void;
  /** Lab-only chip with time to first decoded frame. */
  showLoadMetric?: boolean;
}

type MatteGuide = 'off' | '2.35:1' | '1.85:1';

const FPS = 24;
const SEEK_SECONDS = 5;
const CONTROLS_IDLE_MS = 2800;

/** HH:MM:SS:FF at 24fps. */
export function formatSmpte(seconds: number): string {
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

function aspectValue(aspect: FilmPlayerItem['aspectRatio']): string {
  if (aspect === '2.35/1') return '2.35';
  if (aspect === '4/3') return '(4 / 3)';
  return '(16 / 9)';
}

/** True on screens with more than 1080p to show. Phones stay on the lighter file. */
function isLargeScreen(): boolean {
  return Math.min(window.screen.width, window.screen.height) * window.devicePixelRatio >= 1400;
}

/** Full-screen DI player (24fps timecode, frame step, J/K/L) used by the site and the /lab. */
export function FilmPlayer({ film, locale, onClose, showLoadMetric = false }: FilmPlayerProps) {
  if (!film) return null;
  // Remount per film so playback state never leaks between films
  return (
    <FilmPlayerDialog
      key={`${film.src ?? ''}|${film.embed && film.embed.kind !== 'still-only' ? film.embed.id : ''}`}
      film={film}
      locale={locale}
      onClose={onClose}
      showLoadMetric={showLoadMetric}
    />
  );
}

function FilmPlayerDialog({
  film,
  locale,
  onClose,
  showLoadMetric,
}: FilmPlayerProps & { film: FilmPlayerItem }) {
  const copy = getCopy(locale).player;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const openedAtRef = useRef<number>(performance.now());

  const [nativeFailed, setNativeFailed] = useState(false);
  const [large, setLarge] = useState(() => Boolean(film.largeSrc) && isLargeScreen());
  const [is4k, setIs4k] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [firstFrameMs, setFirstFrameMs] = useState<number | null>(null);
  const [matte, setMatte] = useState<MatteGuide>('off');
  const [useSecondary, setUseSecondary] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const touch = useMediaQuery('(pointer: coarse)');
  const phoneOnItsSide = useMediaQuery('(orientation: landscape) and (max-height: 500px)');

  useFocusTrap(containerRef, true, onClose);

  const native = Boolean(film.src) && !nativeFailed;
  // The film takes the whole screen and the controls float over it
  const immersive = native && (fullscreen || phoneOnItsSide);
  const activeSrc = useSecondary && film.secondarySrc ? film.secondarySrc : ((large ? film.largeSrc : film.src) ?? '');
  const embedUrl = !native && film.embed ? embedUrlFor(film.embed) : null;
  const externalUrl = film.embed ? externalUrlFor(film.embed) : null;
  const externalLabel = film.embed?.kind === 'youtube' ? getCopy(locale).work.openOnYoutube : getCopy(locale).work.openOnVimeo;

  // Opening the player is the user's play gesture
  useEffect(() => {
    const v = videoRef.current;
    if (!native || !v) return;
    void v.play().catch(() => setPlaying(false));
  }, [native, large]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) void v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekTo = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const next = Math.max(0, Math.min(Number.isFinite(v.duration) ? v.duration : 0, t));
    v.currentTime = next;
    setCurrentTime(next);
  }, []);

  const stepFrame = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.pause();
      seekTo(v.currentTime + delta / FPS);
    },
    [seekTo],
  );

  const changeRate = useCallback((nextRate: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = nextRate;
    setRate(nextRate);
    if (v.paused) void v.play().catch(() => {});
  }, []);

  const toggleTrack = useCallback(() => {
    if (!film.secondarySrc) return;
    const v = videoRef.current;
    const savedTime = v ? v.currentTime : 0;
    const wasPlaying = v ? !v.paused : false;
    setUseSecondary((prev) => !prev);
    requestAnimationFrame(() => {
      const nextEl = videoRef.current;
      if (!nextEl) return;
      nextEl.currentTime = savedTime;
      nextEl.playbackRate = rate;
      if (wasPlaying) void nextEl.play().catch(() => {});
    });
  }, [film.secondarySrc, rate]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el
        .requestFullscreen()
        .then(() =>
          // Android turns the film sideways; elsewhere the lock is refused and the visitor turns the phone
          (screen.orientation as ScreenOrientation & { lock?: (to: 'landscape') => Promise<void> }).lock?.('landscape'),
        )
        .catch(() => {});
    } else {
      // iPhone Safari only allows fullscreen on the video element itself
      (videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
    }
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Over the film, the controls leave while it plays and come back on any input
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !immersive || !playing) {
      setIdle(false);
      return;
    }
    let timer = 0;
    const wake = (event?: Event) => {
      // A finger wakes them on click, after the tap, so it never presses a button it could not see
      if (event instanceof PointerEvent && event.type === 'pointermove' && event.pointerType !== 'mouse') return;
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), CONTROLS_IDLE_MS);
    };
    wake();
    const inputs = ['pointermove', 'click', 'keydown', 'input'] as const;
    for (const type of inputs) el.addEventListener(type, wake);
    return () => {
      window.clearTimeout(timer);
      for (const type of inputs) el.removeEventListener(type, wake);
    };
  }, [immersive, playing]);

  // NLE shortcuts; Escape and Tab belong to useFocusTrap
  useEffect(() => {
    if (!native) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      // Let a focused button/link handle its own activation keys
      if ((t instanceof HTMLButtonElement || t instanceof HTMLAnchorElement) && (e.key === ' ' || e.key === 'Enter')) return;
      const v = videoRef.current;
      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (v) seekTo(v.currentTime - SEEK_SECONDS);
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (v) seekTo(v.currentTime + SEEK_SECONDS);
          break;
        case ',':
          e.preventDefault();
          stepFrame(-1);
          break;
        case '.':
          e.preventDefault();
          stepFrame(1);
          break;
        case 'j':
        case 'J':
          changeRate(0.5);
          break;
        case 'l':
        case 'L':
          changeRate(rate === 1 ? 2 : 1);
          break;
        case 'm':
        case 'M':
          setMuted((prev) => !prev);
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          break;
        case 'a':
        case 'b':
          if (film.secondarySrc) toggleTrack();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [native, film.secondarySrc, togglePlay, seekTo, stepFrame, changeRate, rate, toggleFullscreen, toggleTrack]);

  // Frame-accurate timecode while playing (timeupdate fires only ~4x per second)
  useEffect(() => {
    if (!native || !playing) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) setCurrentTime(v.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [native, playing]);

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const titleLine = film.subtitle ? `${film.subtitle} · ${film.title}` : film.title;
  // Largest frame of the film's aspect that fits the viewport area (container query units)
  const ratio = aspectValue(film.aspectRatio);
  const frameStyle = {
    width: immersive ? `min(100cqw, 100cqh * ${ratio})` : `min(100cqw, 72rem, 100cqh * ${ratio})`,
    aspectRatio: ratio.replace(/[()]/g, ''),
  };

  const sidePadding = immersive
    ? { paddingLeft: 'max(1rem, var(--safe-left))', paddingRight: 'max(1rem, var(--safe-right))' }
    : {};
  const floating = `absolute inset-x-0 z-10 transition-opacity duration-300 ${idle ? 'pointer-events-none opacity-0' : ''}`;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={titleLine}
      className="fixed inset-0 z-50 flex flex-col bg-black text-[#F5F3EE]"
    >
      <div
        className={`flex items-center justify-between gap-3 px-4 pb-3 sm:px-6 ${
          immersive ? `${floating} top-0 bg-gradient-to-b from-black/80 to-transparent` : 'border-b border-white/10'
        }`}
        style={{ paddingTop: 'calc(0.75rem + var(--safe-top))', ...sidePadding }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.22em] text-white/50 sm:inline">
            {native ? `DI ${copy.label} · ${is4k ? '4K · ' : ''}24FPS` : copy.label}
          </span>
          <span className="hidden text-white/20 sm:inline">/</span>
          <h2 className="truncate font-mono text-xs uppercase tracking-[0.14em] text-white">{titleLine}</h2>
          {showLoadMetric && firstFrameMs !== null && (
            <span className="hidden border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300 md:inline">
              1o frame: {firstFrameMs}ms
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {native && film.secondarySrc && (
            <button
              type="button"
              onClick={toggleTrack}
              aria-pressed={useSecondary}
              className={`inline-flex min-h-9 items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors ${
                useSecondary ? 'border-white bg-white text-black' : 'border-white/20 text-white/80 hover:border-white/50'
              }`}
            >
              <Layers className="h-3 w-3" />
              {useSecondary ? film.secondaryLabel || 'BREAKDOWN' : copy.finalTrack}
            </button>
          )}
          {!native && externalUrl && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 border border-white/15 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-white/80 hover:border-white/50 hover:text-white"
            >
              <span>{externalLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="inline-flex h-11 w-11 items-center justify-center border border-white/15 text-white/80 transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        className={`flex items-center justify-center overflow-hidden bg-black ${
          immersive ? 'absolute inset-0' : 'relative min-h-0 flex-1 px-2 py-4 sm:px-8'
        }`}
        style={{ containerType: 'size' }}
      >
        {native ? (
          <div className="relative overflow-hidden bg-black" style={frameStyle}>
            <video
              key={activeSrc}
              ref={videoRef}
              src={activeSrc}
              poster={film.poster}
              preload="auto"
              loop={film.loop}
              playsInline
              muted={muted}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d) && d > 0) setDuration(d);
                setIs4k(e.currentTarget.videoWidth >= 3840);
              }}
              onSeeked={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedData={() => {
                setFirstFrameMs((prev) => prev ?? Math.max(1, Math.round(performance.now() - openedAtRef.current)));
              }}
              onError={() => {
                if (large && !useSecondary) setLarge(false);
                else if (film.embed) setNativeFailed(true);
              }}
              onClick={() => {
                // Over the film a tap only brings the controls back
                if (!(immersive && touch)) togglePlay();
              }}
              className={`h-full w-full object-contain ${idle ? 'cursor-none' : 'cursor-pointer'}`}
            />

            {matte !== 'off' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
                <div className="w-full border-b border-white/25 bg-black/75" style={{ height: matte === '2.35:1' ? '12.5%' : '4.5%' }} />
                <div className="w-full border-t border-white/25 bg-black/75" style={{ height: matte === '2.35:1' ? '12.5%' : '4.5%' }} />
              </div>
            )}
          </div>
        ) : embedUrl ? (
          <div className="relative overflow-hidden border border-white/10 bg-black" style={frameStyle}>
            <iframe
              src={embedUrl}
              title={titleLine}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
            />
          </div>
        ) : (
          film.poster && <img src={film.poster} alt={titleLine} className="h-full w-full object-contain" />
        )}
      </div>

      {native ? (
        <div
          className={`px-4 pt-3 sm:px-6 ${
            immersive ? `${floating} bottom-0 bg-gradient-to-t from-black/85 to-transparent` : 'border-t border-white/10 bg-[#050506]'
          }`}
          style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))', ...sidePadding }}
        >
          <div className="mb-3 flex items-center gap-3">
            <span className="w-[5.5rem] shrink-0 font-mono text-[11px] tabular-nums text-white sm:w-24 sm:text-xs">
              {formatSmpte(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={1 / FPS}
              value={currentTime}
              aria-label={copy.timeline}
              aria-valuetext={formatSmpte(currentTime)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="h-1 min-w-0 flex-1 cursor-pointer appearance-none bg-white/20 accent-white"
              style={{
                background: `linear-gradient(to right, #ffffff ${progress}%, rgba(255,255,255,0.18) ${progress}%)`,
              }}
            />
            <span className="hidden w-24 text-right font-mono text-xs tabular-nums text-white/50 sm:inline">
              {formatSmpte(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-autofocus
                onClick={togglePlay}
                aria-label={playing ? copy.pause : copy.play}
                className="inline-flex h-11 items-center gap-1.5 border border-white/20 px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white hover:bg-white hover:text-black"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span aria-hidden="true">{playing ? copy.pause : copy.play}</span>
              </button>
              <button
                type="button"
                onClick={() => stepFrame(-1)}
                aria-label={copy.frameBack}
                title={copy.frameBack}
                className="inline-flex h-11 items-center gap-1 border border-white/15 px-2.5 font-mono text-[11px] text-white/80 hover:border-white/50 hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                -1F
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                aria-label={copy.frameForward}
                title={copy.frameForward}
                className="inline-flex h-11 items-center gap-1 border border-white/15 px-2.5 font-mono text-[11px] text-white/80 hover:border-white/50 hover:text-white"
              >
                +1F
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              <div role="group" aria-label={copy.speed} className="ml-1 hidden items-center border border-white/15 sm:flex">
                {[0.5, 1, 2].map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => changeRate(speed)}
                    aria-pressed={rate === speed}
                    className={`h-11 px-2.5 font-mono text-[11px] ${
                      rate === speed ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {speed}x
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div role="group" aria-label={copy.matte} className="hidden items-center border border-white/15 md:flex">
                {(['off', '2.35:1', '1.85:1'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setMatte(g)}
                    aria-pressed={matte === g}
                    className={`h-9 px-2 font-mono text-[10px] uppercase tracking-[0.12em] ${
                      matte === g ? 'bg-white text-black' : 'text-white/55 hover:text-white'
                    }`}
                  >
                    {g === 'off' ? copy.matteFull : g}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                aria-label={muted ? copy.unmute : copy.mute}
                aria-pressed={muted}
                className="inline-flex h-11 w-11 items-center justify-center border border-white/15 text-white/80 hover:border-white/50"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={fullscreen ? copy.exitFullscreen : copy.fullscreen}
                className="inline-flex h-11 w-11 items-center justify-center border border-white/15 text-white/80 hover:border-white/50"
              >
                {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <p className={`mt-2 hidden font-mono text-[10px] uppercase tracking-[0.12em] text-white/40 ${immersive ? '' : 'sm:block'}`}>
            {copy.shortcuts}
            {film.pipeline ? ` · ${film.pipeline}` : ''}
          </p>
        </div>
      ) : (
        <p
          className="border-t border-white/10 bg-[#050506] px-4 pt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white/45 sm:px-6"
          style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}
        >
          {copy.externalNotice}
        </p>
      )}
    </div>
  );
}
