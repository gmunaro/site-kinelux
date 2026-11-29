import { useState } from 'react';
import { motion } from 'motion/react';
import type { Locale, ProjectCategory, ProjectItem } from '../types';
import { getCopy } from '../data/i18n';
import { PROJECTS } from '../data/kinelux';
import { ProjectCard } from '../components/ProjectCard';

interface WorkPageProps {
  locale: Locale;
  initialFilter?: 'all' | ProjectCategory;
  onNavigate: (path: string) => void;
  onPlayVideo: (project: ProjectItem) => void;
  onTrackFilter?: (filter: string) => void;
}

export function WorkPage({
  locale,
  initialFilter = 'all',
  onNavigate,
  onPlayVideo,
  onTrackFilter,
}: WorkPageProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<'all' | ProjectCategory>(initialFilter);

  const filtered =
    filter === 'all' ? PROJECTS : PROJECTS.filter((project) => project.category === filter);

  const handleFilter = (next: 'all' | ProjectCategory) => {
    setFilter(next);
    onTrackFilter?.(next);
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#070709] pb-24 pt-28 sm:pt-32"
    >
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
              {copy.work.sectionIndex} · {filtered.length}
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.8rem,6vw,5.4rem)] font-semibold uppercase leading-[0.94] tracking-tight text-[#F5F3EE]">
              {copy.work.title}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
              {copy.work.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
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
                  className={`min-h-[42px] cursor-pointer rounded-[2px] border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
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

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <ProjectCard
              key={project.slug}
              project={project}
              locale={locale}
              onSelect={(slug) => onNavigate(`/projeto/${slug}`)}
              onQuickPlay={onPlayVideo}
            />
          ))}
        </div>
      </div>
    </motion.main>
  );
}
