import { useState } from 'react';
import type { Locale, ProjectCategory, ProjectItem } from '../types';
import { getCopy } from '../data/i18n';
import { PROJECTS } from '../data/kinelux';
import { runTransition } from '../lib/filmTransition';
import { ProjectCard } from '../components/ProjectCard';

interface WorkPageProps {
  locale: Locale;
  initialFilter?: 'all' | ProjectCategory;
  onNavigate: (path: string) => void;
  onPlayVideo: (project: ProjectItem) => void;
  onTrackFilter?: (filter: string) => void;
}

const FILTERS = ['all', 'commercial', 'vfx3d', 'inhouse'] as const;

export default function WorkPage({
  locale,
  initialFilter = 'all',
  onNavigate,
  onPlayVideo,
  onTrackFilter,
}: WorkPageProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<'all' | ProjectCategory>(initialFilter);
  const count = (key: 'all' | ProjectCategory) =>
    key === 'all' ? PROJECTS.length : PROJECTS.filter((p) => p.category === key).length;
  const visible = filter === 'all' ? PROJECTS : PROJECTS.filter((p) => p.category === filter);

  const handleFilter = (next: 'all' | ProjectCategory) => {
    if (next === filter) return;
    runTransition(() => setFilter(next));
    onTrackFilter?.(next);
  };

  return (
    <main className="page shell">
      <h1 className="display display-xl">{copy.work.title}</h1>
      <p className="lead mt-4">{copy.work.subtitle}</p>

      <div
        role="group"
        aria-label={copy.work.filterLabel}
        className="no-scrollbar -mx-[var(--gutter)] mt-8 flex gap-6 overflow-x-auto px-[var(--gutter)] sm:gap-8"
      >
        {FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => handleFilter(key)}
            aria-pressed={filter === key}
            className={`min-h-11 shrink-0 cursor-pointer border-b-2 text-[1.0625rem] font-medium transition-colors focus-visible:outline-offset-[-3px] ${
              filter === key
                ? 'border-accent text-ink'
                : 'border-transparent text-body hover:text-ink'
            }`}
          >
            {copy.work.filters[key]} <span className="timecode text-muted">{count(key)}</span>
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-x-6 gap-y-12 md:grid-cols-2 min-[1800px]:grid-cols-3">
        {visible.map((project, i) => (
          <ProjectCard
            key={project.slug}
            project={project}
            locale={locale}
            onNavigate={onNavigate}
            onPlay={onPlayVideo}
            heading="h2"
            priority={i < 2}
          />
        ))}
      </div>
    </main>
  );
}
