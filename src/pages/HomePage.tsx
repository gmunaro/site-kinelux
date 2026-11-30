import { useState } from 'react';
import { ArrowUpRight, Check, Copy, Film, Play } from 'lucide-react';
import type { Locale, ProjectCategory, ProjectItem, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { CAPABILITIES, INHOUSE_PROJECTS, PROJECTS } from '../data/kinelux';
import { STUDIO_EMAIL } from '../lib/briefing';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { Hero } from '../components/Hero';
import { ClientMarquee } from '../components/ClientMarquee';
import { ProjectCard } from '../components/ProjectCard';
import { BreakdownInspector } from '../components/BreakdownInspector';
import { AppLink } from '../components/AppLink';

interface HomePageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlayVideo: (project: ProjectItem) => void;
  onPlayShowreel: (vimeoId?: string, title?: string) => void;
  onOpenBriefing: (type?: ProjectTypeOption, contextNote?: string) => void;
  onTrackFilter?: (filter: string) => void;
  onTrackBreakdown?: (sceneId: string) => void;
  onTrackPackshot?: (packshotId: string) => void;
  onTrackEmailCopy?: () => void;
}

export function HomePage({
  locale,
  onNavigate,
  onPlayVideo,
  onPlayShowreel,
  onOpenBriefing,
  onTrackFilter,
  onTrackBreakdown,
  onTrackPackshot,
  onTrackEmailCopy,
}: HomePageProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<'all' | ProjectCategory>('all');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const visibleProjects =
    filter === 'all'
      ? PROJECTS.filter((p) => p.featured).slice(0, 8)
      : PROJECTS.filter((p) => p.category === filter).slice(0, 8);

  const handleFilter = (next: 'all' | ProjectCategory) => {
    setFilter(next);
    onTrackFilter?.(next);
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(STUDIO_EMAIL);
      setCopiedEmail(true);
      onTrackEmailCopy?.();
      setTimeout(() => setCopiedEmail(false), 2400);
    } catch {
      // ignore
    }
  };

  const scrollToWork = () => {
    document.getElementById('selected-work')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main className="bg-[#070709]">
      <Hero
        locale={locale}
        onPlayShowreel={onPlayShowreel}
        onOpenBriefing={() => onOpenBriefing('commercial-3d')}
        onScrollToWork={scrollToWork}
      />

      <ClientMarquee locale={locale} />

      {/* 01 / Selected Work */}
      <section
        id="selected-work"
        className="mx-auto max-w-[1600px] px-4 py-16 sm:px-6 sm:py-24 lg:px-10"
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
              {copy.work.sectionIndex}
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.3rem,5.2vw,4.5rem)] font-semibold uppercase leading-[0.95] tracking-tight text-[#F5F3EE]">
              {copy.work.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
              {copy.work.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', copy.work.filters.all],
                ['commercial', copy.work.filters.commercial],
                ['vfx3d', copy.work.filters.vfx3d],
                ['inhouse', copy.work.filters.inhouse],
              ] as const
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleFilter(key)}
                  aria-pressed={active}
                  className={`min-h-[42px] cursor-pointer rounded-[2px] border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
                    active
                      ? 'border-[#F7A828] bg-[#F7A828] font-semibold text-[#070709]'
                      : 'border-white/15 bg-[#0F1014] text-[#B8B5AD] hover:border-white/30 hover:text-[#F5F3EE]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          aria-live="polite"
          className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12 lg:gap-6"
        >
          {visibleProjects.map((project, idx) => {
            const isWide =
              filter === 'all' &&
              (project.gridSpan === 'wide' || idx === 0 || idx === 3 || idx === 6);
            const spanClass = isWide ? 'lg:col-span-7' : 'lg:col-span-5';
            return (
              <ProjectCard
                key={project.slug}
                project={project}
                locale={locale}
                onNavigate={onNavigate}
                onQuickPlay={onPlayVideo}
                spanClassName={filter === 'all' ? spanClass : 'lg:col-span-6'}
              />
            );
          })}
        </div>

        <div className="mt-10 flex justify-center sm:justify-end">
          <AppLink
            to={localizePath({ page: 'work' }, locale)}
            onNavigate={onNavigate}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[2px] border border-white/20 bg-[#0F1014] px-6 font-mono text-xs uppercase tracking-[0.14em] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
          >
            <span>
              {copy.work.viewAll} ({PROJECTS.length})
            </span>
            <ArrowUpRight className="h-4 w-4" />
          </AppLink>
        </div>
      </section>

      {/* 02 / Interactive Breakdown Inspector + 3D Packshots */}
      <BreakdownInspector
        locale={locale}
        onInteract={onTrackBreakdown}
        onPackshotOpen={onTrackPackshot}
      />

      {/* 03 / Capabilities */}
      <section className="mx-auto max-w-[1600px] border-t border-white/10 px-4 py-16 sm:px-6 sm:py-24 lg:px-10">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
            {copy.capabilities.sectionIndex}
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.2rem,5vw,4.3rem)] font-semibold uppercase leading-[0.95] tracking-tight text-[#F5F3EE]">
            {copy.capabilities.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
            {copy.capabilities.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((cap) => (
            <div
              key={cap.id}
              className="flex flex-col justify-between rounded-[2px] border border-white/10 bg-[#0F1014] p-6 transition-colors hover:border-white/25"
            >
              <div>
                <span className="font-mono text-xs text-[#F7A828]">{cap.index}</span>
                <h3 className="mt-3 font-display text-2xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
                  {cap.title[locale]}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#B8B5AD]">
                  {cap.description[locale]}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap gap-1.5 border-t border-white/8 pt-4">
                {cap.specs.map((spec) => (
                  <span
                    key={spec}
                    className="rounded-[2px] border border-white/10 bg-[#16181F] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#B8B5AD]"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 04 / In-House Originals */}
      <section className="border-t border-white/10 bg-[#0A0B0E] py-16 sm:py-24">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
                {copy.originals.sectionIndex}
              </p>
              <h2 className="mt-2 font-display text-[clamp(2.2rem,5vw,4.3rem)] font-semibold uppercase leading-[0.95] tracking-tight text-[#F5F3EE]">
                {copy.originals.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
                {copy.originals.subtitle}
              </p>
            </div>
            <AppLink
              to={localizePath({ page: 'originals' }, locale)}
              onNavigate={onNavigate}
              className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-[2px] border border-white/18 bg-[#0F1014] px-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
            >
              <Film className="h-3.5 w-3.5 text-[#F7A828]" />
              <span>{copy.originals.exploreAll}</span>
            </AppLink>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {INHOUSE_PROJECTS.map((item) => {
              const hasPlayableVideo = Boolean(item.video && item.video.kind !== 'still-only');
              const playableProject = hasPlayableVideo
                ? PROJECTS.find((p) => p.slug === item.slug && p.video.kind !== 'still-only')
                : undefined;
              return (
                <div
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-[2px] border border-white/10 bg-[#0F1014] transition-colors hover:border-white/25"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#070709]">
                    <img
                      src={assetUrl(item.image)}
                      alt={item.title}
                      loading="lazy"
                      width={640}
                      height={480}
                      className={`card-media-zoom h-full w-full ${
                        item.id === 'isabel'
                          ? 'bg-[#0C0B09] object-contain p-6'
                          : item.poster
                            ? 'object-cover object-top'
                            : 'object-cover'
                      }`}
                    />
                    {item.highlight && (
                      <span className="absolute left-3 top-3 rounded-[2px] bg-[#070709]/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F7A828] backdrop-blur-sm">
                        {item.highlight[locale]}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9B978F]">
                        {item.format[locale]} · {item.year}
                      </p>
                      <h3 className="mt-1.5 font-display text-2xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#B8B5AD]">
                        {item.logline[locale]}
                      </p>
                    </div>

                    {playableProject ? (
                      <button
                        type="button"
                        onClick={() => onPlayVideo(playableProject)}
                        className="mt-4 inline-flex min-h-[38px] w-fit cursor-pointer items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7A828] hover:underline"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>
                          {item.video?.kind === 'youtube'
                            ? copy.originals.watchOnYoutube
                            : copy.originals.watchOnVimeo}
                        </span>
                      </button>
                    ) : item.slug && (
                      <AppLink
                        to={localizePath({ page: 'project', slug: item.slug }, locale)}
                        onNavigate={onNavigate}
                        className="mt-4 inline-flex min-h-[38px] w-fit items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7A828] hover:underline"
                      >
                        {hasPlayableVideo ? (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {!hasPlayableVideo
                            ? copy.work.viewCase
                            : item.video?.kind === 'youtube'
                              ? copy.originals.watchOnYoutube
                              : copy.originals.watchOnVimeo}
                        </span>
                      </AppLink>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Conversion Block */}
      <section className="mx-auto max-w-[1600px] border-t border-white/10 px-4 py-16 sm:px-6 sm:py-24 lg:px-10">
        <div className="relative overflow-hidden rounded-[2px] border border-[#F7A828]/30 bg-[#0F1014] p-7 sm:p-12 lg:p-16">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#F7A828]/8 blur-3xl" />

          <div className="relative z-10 max-w-3xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
              {copy.conversion.eyebrow}
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.4rem,5.8vw,5rem)] font-semibold uppercase leading-[0.94] tracking-tight text-[#F5F3EE]">
              {copy.conversion.title}
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
              {copy.conversion.subtitle}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => onOpenBriefing('commercial-3d')}
                className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#F7A828] px-7 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] transition-colors hover:bg-[#ffba47]"
              >
                <span>{copy.conversion.primaryCta}</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-white/20 bg-[#070709] px-6 font-mono text-xs tracking-[0.06em] text-[#F5F3EE] transition-colors hover:border-[#F7A828]"
              >
                {copiedEmail ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span role="status" aria-live="polite">
                      {copy.conversion.emailCopied}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#F7A828]" />
                    <span>{STUDIO_EMAIL}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
