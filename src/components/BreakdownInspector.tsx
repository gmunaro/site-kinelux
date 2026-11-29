import { useCallback, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, MoveHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Locale, PackshotItem } from '../types';
import { getCopy } from '../data/i18n';
import { BREAKDOWN_SCENES, PACKSHOTS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';

interface BreakdownInspectorProps {
  locale: Locale;
  onInteract?: (sceneId: string) => void;
  onPackshotOpen?: (packshotId: string) => void;
}

export function BreakdownInspector({
  locale,
  onInteract,
  onPackshotOpen,
}: BreakdownInspectorProps) {
  const copy = getCopy(locale);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [splitPct, setSplitPct] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [activePackshot, setActivePackshot] = useState<PackshotItem | null>(null);
  const hasTrackedDragRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  const scene = BREAKDOWN_SCENES[sceneIdx] ?? BREAKDOWN_SCENES[0]!;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      const pct = Math.min(96, Math.max(4, ((clientX - rect.left) / rect.width) * 100));
      setSplitPct(pct);
      if (!hasTrackedDragRef.current) {
        hasTrackedDragRef.current = true;
        onInteract?.(scene.id);
      }
    },
    [onInteract, scene.id],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 4;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPct((v) => Math.max(4, v - step));
      onInteract?.(scene.id);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPct((v) => Math.min(96, v + step));
      onInteract?.(scene.id);
    }
  };

  const scrollStrip = (dir: -1 | 1) => {
    stripRef.current?.scrollBy({ left: dir * 380, behavior: 'smooth' });
  };

  return (
    <section className="border-t border-white/10 bg-[#0A0B0E] py-16 sm:py-24">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
        {/* Header */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
              {copy.breakdown.sectionIndex}
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.2rem,5vw,4.4rem)] font-semibold uppercase leading-[0.95] tracking-tight text-[#F5F3EE]">
              {copy.breakdown.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
              {copy.breakdown.subtitle}
            </p>
          </div>

          {/* Scene selector tabs */}
          <div className="flex flex-wrap gap-2 lg:col-span-5 lg:justify-end">
            {BREAKDOWN_SCENES.map((item, idx) => {
              const active = idx === sceneIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSceneIdx(idx);
                    setSplitPct(50);
                    hasTrackedDragRef.current = false;
                    onInteract?.(item.id);
                  }}
                  aria-pressed={active}
                  className={`min-h-[42px] cursor-pointer rounded-[2px] border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
                    active
                      ? 'border-[#F7A828] bg-[#F7A828] font-semibold text-[#070709]'
                      : 'border-white/15 bg-[#0F1014] text-[#B8B5AD] hover:border-white/30 hover:text-[#F5F3EE]'
                  }`}
                >
                  0{idx + 1} · {item.client}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Split Inspector */}
        <div className="mt-8 overflow-hidden rounded-[2px] border border-white/15 bg-[#070709]">
          <div
            ref={containerRef}
            role="slider"
            tabIndex={0}
            aria-label={copy.breakdown.dragHint}
            aria-valuemin={4}
            aria-valuemax={96}
            aria-valuenow={Math.round(splitPct)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown}
            className="relative aspect-[16/10] w-full touch-none select-none overflow-hidden sm:aspect-[21/9]"
          >
            {/* Right side (underlay): Final CGI + Color Grade */}
            <img
              src={assetUrl(scene.image)}
              alt={`${scene.title} - Final`}
              draggable={false}
              className="pointer-events-none h-full w-full object-cover object-center"
            />

            {/* Left side (clipped overlay): Technical Camera Base / Wireframe HUD pass */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img
                src={assetUrl(scene.image)}
                alt={`${scene.title} - Base pass`}
                draggable={false}
                className="h-full w-full object-cover object-center grayscale contrast-75 brightness-90"
              />
              {/* Technical wireframe / camera tracking overlay */}
              <div
                className="absolute inset-0 opacity-35"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(247, 168, 40, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(247, 168, 40, 0.28) 1px, transparent 1px)',
                  backgroundSize: '48px 48px',
                }}
              />
              {/* Camera safe-frame corners & tracking reticles */}
              <div className="absolute inset-4 border border-dashed border-[#F7A828]/45 sm:inset-7" />
              <div className="absolute left-1/4 top-1/3 h-5 w-5 -translate-x-1/2 -translate-y-1/2 border border-[#F7A828]/80">
                <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 bg-[#F7A828]" />
              </div>
              <div className="absolute left-[38%] top-[62%] h-5 w-5 -translate-x-1/2 -translate-y-1/2 border border-[#F7A828]/70">
                <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 bg-[#F7A828]" />
              </div>
            </div>

            {/* Corner pass labels */}
            <div className="pointer-events-none absolute left-3 top-3 rounded-[2px] border border-white/15 bg-[#070709]/82 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5F3EE] backdrop-blur-sm sm:left-4 sm:top-4">
              {copy.breakdown.leftLabel}
            </div>
            <div className="pointer-events-none absolute right-3 top-3 rounded-[2px] border border-[#F7A828]/50 bg-[#070709]/82 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#F7A828] backdrop-blur-sm sm:right-4 sm:top-4">
              {copy.breakdown.rightLabel}
            </div>

            {/* Amber vertical divider + 44px touch handle */}
            <div
              className="pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-[#F7A828]"
              style={{ left: `${splitPct}%`, transform: 'translateX(-50%)' }}
            >
              <div className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#070709] bg-[#F7A828] text-[#070709] shadow-lg">
                <MoveHorizontal className="h-5 w-5" strokeWidth={2.2} />
              </div>
            </div>
          </div>

          {/* Pipeline metadata bar */}
          <div className="flex flex-col justify-between gap-4 border-t border-white/10 bg-[#0F1014] p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl font-semibold uppercase tracking-tight text-[#F5F3EE] sm:text-2xl">
                  {scene.title}
                </h3>
                <span className="font-mono text-[11px] text-[#7A7770]">
                  {scene.aspect} · 24FPS
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#B8B5AD] sm:text-sm">
                {scene.focalNote[locale]}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {scene.layers.map((layer) => (
                <span
                  key={layer}
                  className="rounded-[2px] border border-white/10 bg-[#16181F] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#F5F3EE]"
                >
                  {layer}
                </span>
              ))}
            </div>
          </div>
        </div>

        <p className="mt-3 font-mono text-[11px] leading-relaxed text-[#7A7770]">
          {copy.breakdown.demoNote}
        </p>

        {/* Packshots 3D Filmstrip */}
        <div className="mt-14 border-t border-white/10 pt-12">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h3 className="font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE] sm:text-4xl">
                {copy.breakdown.packshotsTitle}
              </h3>
              <p className="mt-2 max-w-2xl text-sm text-[#B8B5AD]">
                {copy.breakdown.packshotsSubtitle}
              </p>
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollStrip(-1)}
                aria-label="Anterior"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[2px] border border-white/15 bg-[#0F1014] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollStrip(1)}
                aria-label="Proximo"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[2px] border border-white/15 bg-[#0F1014] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            ref={stripRef}
            className="no-scrollbar mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
          >
            {PACKSHOTS.map((shot) => (
              <button
                key={shot.id}
                type="button"
                onClick={() => {
                  setActivePackshot(shot);
                  onPackshotOpen?.(shot.id);
                }}
                className="group relative w-[82vw] max-w-[360px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-[2px] border border-white/10 bg-[#0F1014] text-left transition-colors hover:border-[#F7A828]/60 sm:w-[320px] lg:w-[360px]"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#070709]">
                  <img
                    src={assetUrl(shot.image)}
                    alt={shot.title[locale]}
                    loading="lazy"
                    className="card-media-zoom h-full w-full object-cover"
                  />
                  <span className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-[2px] border border-white/15 bg-[#070709]/80 text-[#F5F3EE]">
                    <Expand className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                  <span className="truncate text-sm font-medium text-[#F5F3EE]">
                    {shot.title[locale]}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F7A828]">
                    {shot.tag}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Packshot Image Lightbox */}
      <AnimatePresence>
        {activePackshot && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={activePackshot.title[locale]}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActivePackshot(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/95 p-4 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex w-full max-w-5xl flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F7A828]">
                    {activePackshot.tag}
                  </span>
                  <h4 className="font-display text-2xl font-semibold uppercase text-[#F5F3EE]">
                    {activePackshot.title[locale]}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePackshot(null)}
                  aria-label={copy.briefing.close}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[2px] border border-white/20 bg-[#0F1014] text-[#F5F3EE]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <img
                src={assetUrl(activePackshot.image)}
                alt={activePackshot.title[locale]}
                className="max-h-[78svh] w-full rounded-[2px] border border-white/15 bg-black object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
