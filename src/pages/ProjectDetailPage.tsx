import { ArrowLeft, ArrowRight, ArrowUpRight, ExternalLink, Play } from 'lucide-react';
import { motion } from 'motion/react';
import type { Locale, ProjectItem, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { PROJECTS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';

interface ProjectDetailPageProps {
  project: ProjectItem;
  locale: Locale;
  onNavigate: (path: string) => void;
  onOpenBriefing: (type: ProjectTypeOption, contextNote: string) => void;
  onVideoPlay?: (project: ProjectItem) => void;
}

export default function ProjectDetailPage({
  project,
  locale,
  onNavigate,
  onOpenBriefing,
  onVideoPlay,
}: ProjectDetailPageProps) {
  const copy = getCopy(locale);
  const currentIndex = PROJECTS.findIndex((p) => p.slug === project.slug);
  const nextProject = PROJECTS[(currentIndex + 1) % PROJECTS.length] ?? PROJECTS[0]!;

  const embedUrl =
    project.video.kind === 'vimeo'
      ? `https://player.vimeo.com/video/${project.video.id}?title=0&byline=0&portrait=0&dnt=1`
      : project.video.kind === 'youtube'
        ? `https://www.youtube-nocookie.com/embed/${project.video.id}?rel=0`
        : null;

  const externalUrl =
    project.video.kind === 'vimeo'
      ? `https://vimeo.com/${project.video.id}`
      : project.video.kind === 'youtube'
        ? `https://www.youtube.com/watch?v=${project.video.id}`
        : null;

  const recommendedBriefType: ProjectTypeOption =
    project.category === 'inhouse' ? 'vfx-film' : 'commercial-3d';

  const briefContext =
    locale === 'pt'
      ? `Referência de estilo/escopo: ${project.client} - ${project.title}.`
      : `Style/scope reference: ${project.client} - ${project.title}.`;

  return (
    <motion.main
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="min-h-screen bg-[#070709] pb-20 pt-24 sm:pt-28"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <AppLink
          to={localizePath({ page: 'work' }, locale)}
          onNavigate={onNavigate}
          className="inline-flex min-h-[42px] items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8B5AD] transition-colors hover:text-[#F7A828]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{copy.work.backToWork}</span>
        </AppLink>

        {/* Title Header */}
        <div className="mt-5 flex flex-col justify-between gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.16em]">
              <span className="text-[#F7A828]">{project.client}</span>
              {project.productionCompany && (
                <>
                  <span className="text-white/25">/</span>
                  <span className="text-[#B8B5AD]">
                    {copy.work.productionBy} {project.productionCompany}
                  </span>
                </>
              )}
              <span className="text-white/25">/</span>
              <span className="text-[#B8B5AD]">{project.year}</span>
            </div>
            <h1 className="mt-2 font-display text-[clamp(2.6rem,6vw,5.4rem)] font-semibold uppercase leading-[0.94] tracking-tight text-[#F5F3EE]">
              {project.title}
            </h1>
          </div>

          {externalUrl && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onVideoPlay?.(project)}
              className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-[2px] border border-white/18 bg-[#0F1014] px-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {project.video.kind === 'vimeo'
                  ? copy.work.openOnVimeo
                  : copy.work.openOnYoutube}
              </span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Video or Hero Frame */}
        <div
          className="mt-8 overflow-hidden rounded-[2px] border border-white/12 bg-black"
          style={{
            aspectRatio: project.aspectRatio === '2.35/1' ? '2.35 / 1' : '16 / 9',
          }}
        >
          {embedUrl ? (
            <iframe
              src={embedUrl}
              title={`${project.client} - ${project.title}`}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
            />
          ) : (
            <img
              src={assetUrl(project.thumbnail)}
              alt={`${project.client} - ${project.title}`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Summary + Technical Specs */}
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <p className="text-base leading-relaxed text-[#E2DFD7] sm:text-lg">
              {project.summary[locale]}
            </p>

            <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F7A828]">
                {copy.work.deliverablesLabel}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#B8B5AD]">
                {project.deliverables[locale]}
              </p>
            </div>
          </div>

          <aside className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5 sm:p-6 lg:col-span-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9B978F]">
              {copy.work.specsLabel}
            </p>
            <dl className="mt-4 divide-y divide-white/10 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#9B978F]">{copy.work.clientLabel}</dt>
                <dd className="text-right font-medium text-[#F5F3EE]">{project.client}</dd>
              </div>
              {project.productionCompany && (
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-[#9B978F]">{copy.work.partnerLabel}</dt>
                  <dd className="text-right font-medium text-[#F5F3EE]">
                    {project.productionCompany}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#9B978F]">{copy.work.yearLabel}</dt>
                <dd className="font-mono text-[#F5F3EE]">{project.year}</dd>
              </div>
              {project.duration && (
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-[#9B978F]">{copy.work.durationLabel}</dt>
                  <dd className="font-mono text-[#F5F3EE]">{project.duration}</dd>
                </div>
              )}
              <div className="py-3">
                <dt className="mb-2 text-[#9B978F]">{copy.work.servicesLabel}</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {project.disciplines.map((d) => (
                    <span
                      key={d.en}
                      className="rounded-[2px] border border-white/12 bg-[#16181F] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#F5F3EE]"
                    >
                      {d[locale]}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </aside>
        </div>

        {/* Contextual conversion box */}
        <div className="mt-14 flex flex-col justify-between gap-6 rounded-[2px] border border-[#F7A828]/35 bg-[#0F1014] p-6 sm:p-8 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE] sm:text-4xl">
              {copy.work.projectCtaTitle}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#B8B5AD]">{copy.work.projectCtaDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenBriefing(recommendedBriefType, briefContext)}
            className="inline-flex min-h-[50px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#F7A828] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] transition-colors hover:bg-[#ffba47]"
          >
            <span>{copy.work.projectCtaButton}</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        {/* Next project bar */}
        <div className="mt-12 border-t border-white/10 pt-8">
          <AppLink
            to={localizePath({ page: 'project', slug: nextProject.slug }, locale)}
            onNavigate={onNavigate}
            className="group flex w-full items-center justify-between gap-4 text-left"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9B978F]">
                {copy.work.nextProject}
              </p>
              <p className="mt-1 font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE] transition-colors group-hover:text-[#F7A828] sm:text-5xl">
                {nextProject.client} · {nextProject.title}
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 text-[#F5F3EE] transition-colors group-hover:border-[#F7A828] group-hover:bg-[#F7A828] group-hover:text-[#070709]">
              <ArrowRight className="h-5 w-5" />
            </span>
          </AppLink>
        </div>
      </div>
    </motion.main>
  );
}
