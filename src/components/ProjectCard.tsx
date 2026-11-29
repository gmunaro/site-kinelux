import { ArrowUpRight, Play } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { Locale, ProjectItem } from '../types';
import { getCopy } from '../data/i18n';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { AppLink } from './AppLink';

interface ProjectCardProps {
  project: ProjectItem;
  locale: Locale;
  onNavigate: (path: string) => void;
  onQuickPlay?: (project: ProjectItem) => void;
  spanClassName?: string;
}

export function ProjectCard({
  project,
  locale,
  onNavigate,
  onQuickPlay,
  spanClassName = '',
}: ProjectCardProps) {
  const copy = getCopy(locale);
  const reducedMotion = useReducedMotion();
  const hasVideo = project.video.kind !== 'still-only';
  const projectHref = localizePath({ page: 'project', slug: project.slug }, locale);

  return (
    <motion.article
      layout={!reducedMotion}
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative flex flex-col overflow-hidden rounded-[2px] border border-white/10 bg-[#0F1014] transition-colors hover:border-white/28 ${spanClassName}`}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#070709] sm:aspect-video">
        <AppLink
          to={projectHref}
          onNavigate={onNavigate}
          className="block h-full w-full text-left focus-visible:outline-offset-[-3px]"
          aria-label={`${project.client} - ${project.title}`}
        >
          <img
            src={assetUrl(project.thumbnail)}
            alt={`${project.client} - ${project.title}`}
            loading="lazy"
            width={1280}
            height={720}
            className="card-media-zoom h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/85 via-[#070709]/15 to-transparent" />
        </AppLink>

        {/* Top badges */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {project.badge && (
              <span className="rounded-[2px] bg-[#F7A828] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#070709]">
                {project.badge[locale]}
              </span>
            )}
            <span className="rounded-[2px] border border-white/15 bg-[#070709]/75 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F5F3EE] backdrop-blur-sm">
              {project.year}
            </span>
          </div>

          {project.duration && (
            <span className="rounded-[2px] border border-white/15 bg-[#070709]/75 px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] text-[#F5F3EE] backdrop-blur-sm">
              {project.duration}
            </span>
          )}
        </div>

        {/* Always-accessible quick play button */}
        {hasVideo && onQuickPlay && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickPlay(project);
            }}
            aria-label={`${copy.work.watchFilm}: ${project.client} ${project.title}`}
            className="absolute bottom-3 right-3 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#070709]/80 text-[#F5F3EE] backdrop-blur-sm transition-all hover:scale-105 hover:border-[#F7A828] hover:bg-[#F7A828] hover:text-[#070709]"
          >
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </button>
        )}
      </div>

      {/* Editorial metadata link */}
      <AppLink
        to={projectHref}
        onNavigate={onNavigate}
        className="flex flex-1 flex-col justify-between gap-3 p-4 text-left sm:p-5"
      >
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8B5AD]">
            <span className="text-[#F7A828]">{project.client}</span>
            {project.productionCompany && (
              <>
                <span className="text-white/25">/</span>
                <span>
                  {copy.work.productionBy} {project.productionCompany}
                </span>
              </>
            )}
          </div>
          <h3 className="mt-1 font-display text-2xl font-semibold uppercase leading-none tracking-tight text-[#F5F3EE] transition-colors group-hover:text-[#F7A828] sm:text-3xl">
            {project.title}
          </h3>
        </div>

        <div className="flex items-end justify-between gap-3 border-t border-white/8 pt-3">
          <div className="flex flex-wrap gap-1.5">
            {project.disciplines.slice(0, 3).map((d) => (
              <span
                key={d.en}
                className="rounded-[2px] border border-white/10 bg-[#16181F] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#B8B5AD]"
              >
                {d[locale]}
              </span>
            ))}
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F5F3EE]">
            <span className="hidden sm:inline">{copy.work.viewCase}</span>
            <ArrowUpRight className="h-4 w-4 text-[#F7A828]" />
          </span>
        </div>
      </AppLink>
    </motion.article>
  );
}
