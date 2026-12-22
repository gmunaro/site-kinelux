import { useRef } from 'react';
import { Play } from 'lucide-react';
import type { Locale, ProjectItem } from '../types';
import { getCopy } from '../data/i18n';
import { localizePath } from '../lib/router';
import { AppLink } from './AppLink';
import { FilmFrame } from './FilmFrame';

interface ProjectCardProps {
  project: ProjectItem;
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlay: (project: ProjectItem) => void;
  /** Heading level of the title, to follow the section it sits in. */
  heading?: 'h2' | 'h3';
  className?: string;
  frameClassName?: string;
  priority?: boolean;
}

/** Client and, when someone else produced it, the production company. */
export function creditLine(project: ProjectItem): string {
  const { client, productionCompany } = project;
  return productionCompany && project.category !== 'inhouse'
    ? `${client}, ${productionCompany}`
    : client;
}

export function ProjectCard({
  project,
  locale,
  onNavigate,
  onPlay,
  heading: Heading = 'h3',
  className = '',
  frameClassName,
  priority,
}: ProjectCardProps) {
  const copy = getCopy(locale);
  const cardRef = useRef<HTMLElement>(null);

  return (
    <article ref={cardRef} className={`group relative flex flex-col ${className}`}>
      <FilmFrame
        slug={project.slug}
        image={project.thumbnail}
        previewTrigger={cardRef}
        className={frameClassName}
        priority={priority}
      />

      <div className="flex items-start justify-between gap-4 pt-4">
        <div className="min-w-0">
          <Heading className="display display-md">
            {/* The link covers the whole card; the play button sits above it */}
            <AppLink
              to={localizePath({ page: 'project', slug: project.slug }, locale)}
              onNavigate={onNavigate}
              className="after:absolute after:inset-0"
            >
              {project.title}
            </AppLink>
          </Heading>
          <p className="mt-1.5 text-body">{creditLine(project)}</p>
        </div>

        {project.video.kind !== 'still-only' && (
          <button
            type="button"
            onClick={() => onPlay(project)}
            aria-label={`${copy.work.watchFilm}: ${project.client}, ${project.title}`}
            className="relative z-10 -mr-2 inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 px-2 text-ink transition-colors hover:text-accent"
          >
            <Play aria-hidden="true" className="h-4 w-4 fill-current" />
            <span className="timecode">{project.duration}</span>
          </button>
        )}
      </div>
    </article>
  );
}
