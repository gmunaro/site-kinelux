import { ArrowLeft, Play } from 'lucide-react';
import type { Locale, ProjectItem, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { PROJECTS } from '../data/kinelux';
import { BREAKDOWNS, GOBLIN_PAIR_SLUG, type FilmBreakdown } from '../data/films';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';
import { BreakdownCard } from '../components/BreakdownCard';
import { FilmFrame } from '../components/FilmFrame';
import { GoblinCompare } from '../components/GoblinCompare';
import { creditLine } from '../components/ProjectCard';

interface ProjectDetailPageProps {
  project: ProjectItem;
  locale: Locale;
  onNavigate: (path: string) => void;
  onOpenBriefing: (type: ProjectTypeOption, contextNote: string) => void;
  onPlayVideo: (project: ProjectItem) => void;
  onPlayBreakdown: (breakdown: FilmBreakdown) => void;
  onCompare: () => void;
}

export default function ProjectDetailPage({
  project,
  locale,
  onNavigate,
  onOpenBriefing,
  onPlayVideo,
  onPlayBreakdown,
  onCompare,
}: ProjectDetailPageProps) {
  const copy = getCopy(locale);
  const index = PROJECTS.findIndex((p) => p.slug === project.slug);
  const next = PROJECTS[(index + 1) % PROJECTS.length] ?? project;
  const breakdown = BREAKDOWNS.find((b) => b.slug === project.slug);
  const hasFilm = project.video.kind !== 'still-only';
  // Without the finished film, the main button opens the breakdown
  const watchLabel = hasFilm ? copy.work.watchFilm : copy.work.watchBreakdown;
  const name = `${project.client}, ${project.title}`;

  const facts: Array<[label: string, value: string]> = [];
  if (project.productionCompany) {
    facts.push([copy.work.partnerLabel, project.productionCompany]);
  }
  facts.push([copy.work.yearLabel, project.year]);
  if (project.duration) facts.push([copy.work.durationLabel, project.duration]);

  return (
    <main className="page shell !pt-[calc(5.5rem+var(--safe-top))]">
      <AppLink
        to={localizePath({ page: 'work' }, locale)}
        onNavigate={onNavigate}
        className="inline-flex min-h-11 items-center gap-2 text-body hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {copy.work.backToWork}
      </AppLink>

      <div className="relative mt-2">
        <FilmFrame
          key={project.slug}
          slug={project.slug}
          image={project.thumbnail}
          alt={hasFilm || breakdown ? '' : name}
          priority
          className={`max-h-[72svh] w-full ${
            project.aspectRatio === '2.35/1' ? 'aspect-video sm:aspect-[2.35/1]' : 'aspect-video'
          }`}
        />
        {(hasFilm || breakdown) && (
          <button
            type="button"
            onClick={(event) => {
              // A double click on the card that opened this page lands its second click here
              if (event.detail > 1) return;
              if (hasFilm) onPlayVideo(project);
              else if (breakdown) onPlayBreakdown(breakdown);
            }}
            aria-label={`${watchLabel}: ${name}`}
            className="group absolute inset-0 flex cursor-pointer items-end p-4 focus-visible:outline-offset-[-3px] sm:p-7"
          >
            <span className="btn btn-primary group-hover:bg-[#ffbd52]">
              <Play aria-hidden="true" className="h-4 w-4 fill-current" />
              {watchLabel}
              {hasFilm && project.duration && <span className="timecode">{project.duration}</span>}
            </span>
          </button>
        )}
      </div>

      <div className="mt-8 grid gap-x-6 gap-y-10 lg:mt-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-lg text-body">{creditLine(project)}</p>
          <h1 className="display display-xl mt-1">{project.title}</h1>
          <p className="mt-6 max-w-[52ch] text-pretty text-[clamp(1.15rem,1.6vw,1.5rem)] leading-normal text-ink">
            {project.summary[locale]}
          </p>
        </div>
        <dl className="border-t border-line lg:col-span-5 lg:mt-3">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-line py-3.5">
              <dt className="text-muted">{label}</dt>
              <dd className="text-ink">{value}</dd>
            </div>
          ))}
          <div className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-line py-3.5">
            <dt className="text-muted">{copy.work.deliverablesLabel}</dt>
            <dd className="text-ink">
              {project.disciplines.map((d) => (
                <span key={d.en} className="block">
                  {d[locale]}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </div>

      {breakdown && (
        <section className="mt-[clamp(4rem,8vw,7rem)]">
          <h2 className="display display-lg mb-6">{copy.work.breakdownTitle}</h2>
          <div className="space-y-10">
            {project.slug === GOBLIN_PAIR_SLUG && <GoblinCompare locale={locale} onInteract={onCompare} />}
            {breakdown && <BreakdownCard breakdown={breakdown} locale={locale} onPlay={onPlayBreakdown} />}
          </div>
        </section>
      )}

      <section className="mt-[clamp(4rem,8vw,7rem)] flex flex-col items-start justify-between gap-6 border-t border-line pt-10 lg:flex-row lg:items-end">
        <div>
          <h2 className="display display-lg">{copy.work.projectCtaTitle}</h2>
          <p className="lead mt-3">{copy.work.projectCtaDesc}</p>
        </div>
        <button
          type="button"
          onClick={() =>
            onOpenBriefing(
              project.category === 'inhouse' ? 'vfx-film' : 'commercial-3d',
              locale === 'pt' ? `Referência: ${name}.` : `Reference: ${name}.`,
            )
          }
          className="btn btn-primary"
        >
          {copy.nav.cta}
        </button>
      </section>

      <section className="group relative mt-[clamp(4rem,8vw,7rem)]">
        <FilmFrame
          key={next.slug}
          slug={next.slug}
          image={next.thumbnail}
          className="aspect-video sm:aspect-[2.6/1]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_top,rgba(7,7,9,0.92),rgba(7,7,9,0.15)_75%)]"
        />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-7">
          <p className="text-body">{copy.work.nextProject}</p>
          <h2 className="display display-lg mt-1">
            <AppLink
              to={localizePath({ page: 'project', slug: next.slug }, locale)}
              onNavigate={onNavigate}
              className="after:absolute after:inset-0"
            >
              {next.title}
            </AppLink>
          </h2>
        </div>
      </section>
    </main>
  );
}
