import { useEffect, useRef, useState } from 'react';
import { MoveHorizontal, Pause, Play } from 'lucide-react';
import { animate } from 'motion/react';
import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { assetUrl } from '../lib/assets';
import { largeLoopPath, needsLargeLoop, playMuted, useInView } from '../lib/ambientVideo';

interface GoblinCompareProps {
  locale: Locale;
  /** First time the visitor moves the line. */
  onInteract?: () => void;
}

const PAIR = 'media/loops/goblin-pair.mp4';
const clamp = (value: number) => Math.min(100, Math.max(0, value));

/**
 * HBO goblin: storyboard and 3D model left of the line, final render right of it, on the same
 * frame. Both passes live stacked in one video file, so they can never drift apart.
 */
export function GoblinCompare({ locale, onInteract }: GoblinCompareProps) {
  const copy = getCopy(locale);
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const splitRef = useRef(50);
  const touchedRef = useRef(false);
  const introRef = useRef<{ stop: () => void } | null>(null);
  const [split, setSplitState] = useState(50);
  const [near, setNear] = useState(false);
  const [large, setLarge] = useState(false);
  const [paused, setPaused] = useState(false);
  const approaching = useInView(boxRef, '400px 0px');
  const onScreen = useInView(boxRef, '-20% 0px');
  const running = onScreen && !paused;
  const width = large ? 1920 : 1280;
  const height = (width * 9) / 16;

  const setSplit = (value: number) => {
    splitRef.current = clamp(value);
    setSplitState(splitRef.current);
  };
  const moveTo = (value: number) => {
    introRef.current?.stop();
    setSplit(value);
    if (!touchedRef.current) {
      touchedRef.current = true;
      onInteract?.();
    }
  };

  useEffect(() => {
    if (!approaching) return;
    setLarge(needsLargeLoop(boxRef.current?.firstElementChild ?? null));
    setNear(true);
  }, [approaching]);

  // Draws whenever the frame or the line changed
  useEffect(() => {
    if (!approaching) return;
    const video = videoRef.current;
    const ctx = canvasRef.current?.getContext('2d');
    if (!video || !ctx) return;
    let drawn = '';
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const state = `${video.currentTime}|${splitRef.current}`;
      if (video.readyState < 2 || state === drawn) return;
      drawn = state;
      const x = Math.round((splitRef.current / 100) * width);
      if (x > 0) ctx.drawImage(video, 0, 0, x, height, 0, 0, x, height);
      if (x < width) ctx.drawImage(video, x, height, width - x, height, x, 0, width - x, height);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [approaching, width, height]);

  useEffect(() => {
    const video = videoRef.current;
    if (video && near && running) return playMuted(video);
  }, [running, near]);

  // One sweep the first time it is seen, to show the line moves
  useEffect(() => {
    if (!running || introRef.current || touchedRef.current) return;
    introRef.current = animate(6, 50, {
      duration: 1.5,
      ease: [0.6, 0, 0.2, 1],
      onUpdate: setSplit,
    });
  }, [running]);

  const fromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0) moveTo(((e.clientX - rect.left) / rect.width) * 100);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 3;
    const next = {
      ArrowLeft: splitRef.current - step,
      ArrowDown: splitRef.current - step,
      ArrowRight: splitRef.current + step,
      ArrowUp: splitRef.current + step,
      Home: 0,
      End: 100,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    moveTo(next);
  };

  return (
    <div ref={boxRef} className="relative">
      <div
        role="slider"
        tabIndex={0}
        aria-label={copy.breakdown.sliderLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        aria-valuetext={`${copy.breakdown.leftLabel}: ${Math.round(split)}%`}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e);
        }}
        className="relative aspect-video touch-pan-y cursor-ew-resize select-none overflow-hidden bg-surface"
      >
        <img
          src={assetUrl('media/loops/goblin-final.jpg')}
          alt=""
          loading="lazy"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <video
          ref={videoRef}
          src={near ? assetUrl(large ? largeLoopPath(PAIR) : PAIR) : undefined}
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute h-px w-px opacity-0"
        />
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
        />
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-accent"
          style={{ left: `${split}%` }}
        >
          <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-accent-ink">
            <MoveHorizontal className="h-5 w-5" />
          </span>
        </span>
      </div>

      <div className="flex items-start justify-between gap-4 pt-3 text-body">
        <span>{copy.breakdown.leftLabel}</span>
        <span className="flex items-center gap-1">
          {copy.breakdown.rightLabel}
          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            aria-label={paused ? copy.breakdown.play : copy.breakdown.pause}
            className="-my-2.5 -mr-2.5 inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ink/80 hover:text-ink"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        </span>
      </div>
    </div>
  );
}
