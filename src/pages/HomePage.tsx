import type { ClientLogo, Locale, ProjectItem, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { CAPABILITIES, CLIENT_LOGOS, INHOUSE_PROJECTS, PROJECTS } from '../data/kinelux';
import { BREAKDOWNS, type FilmBreakdown } from '../data/films';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';
import { BreakdownCard } from '../components/BreakdownCard';
import { ClientLogos } from '../components/ClientLogos';
import { ClosingCta } from '../components/ClosingCta';
import { FilmFrame } from '../components/FilmFrame';
import { GoblinCompare } from '../components/GoblinCompare';
import { Hero } from '../components/Hero';
import { PackshotStrip } from '../components/PackshotStrip';
import { ProjectCard } from '../components/ProjectCard';

interface HomePageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlayVideo: (project: ProjectItem) => void;
  onPlayShowreel: () => void;
  onPlayClientFilm: (client: ClientLogo, part: 'film' | 'breakdown') => void;
  onPlayBreakdown: (breakdown: FilmBreakdown) => void;
  onOpenBriefing: (type?: ProjectTypeOption) => void;
  onCompare: () => void;
  onTrackPackshot: (packshotId: string) => void;
  onTrackEmailCopy: () => void;
}

/** Featured films after the opening one, in the order they appear, with their column span. */
const FEATURED: Array<{ slug: string; wide: boolean }> = [
  { slug: 'jeep-blackhawk', wide: true },
  { slug: 'shell-v-power', wide: false },
  { slug: 'hbo-champions', wide: false },
  { slug: 'bauducco-shippa', wide: true },
  { slug: 'esportes-da-sorte-corinthians', wide: true },
  { slug: 'alongue-se-blackthorn', wide: false },
];
const OPENING_SLUG = 'mujira';

const projectBySlug = (slug: string) => PROJECTS.find((p) => p.slug === slug);

export function HomePage({
  locale,
  onNavigate,
  onPlayVideo,
  onPlayShowreel,
  onPlayClientFilm,
  onPlayBreakdown,
  onOpenBriefing,
  onCompare,
  onTrackPackshot,
  onTrackEmailCopy,
}: HomePageProps) {
  const copy = getCopy(locale);
  const opening = projectBySlug(OPENING_SLUG);
  const cardProps = { locale, onNavigate, onPlay: onPlayVideo };

  return (
    <main>
      <Hero
        locale={locale}
        onPlayShowreel={onPlayShowreel}
        onPlayProject={onPlayVideo}
        onOpenBriefing={() => onOpenBriefing()}
      />

      <section className="shell pt-[clamp(3.5rem,6vw,6rem)]">
        <h2 className="text-body">{copy.hero.clientsLead}</h2>
        <ClientLogos
          clients={CLIENT_LOGOS.filter((c) => c.tier === 'marquee')}
          locale={locale}
          onNavigate={onNavigate}
          onPlayFilm={onPlayClientFilm}
          className="mt-9 grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 sm:max-lg:[&>li:nth-child(n+13)]:hidden max-sm:[&>li:nth-child(n+13)]:hidden"
        />
      </section>

      <section className="shell section">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <h2 className="display display-lg">{copy.work.homeTitle}</h2>
          <AppLink
            to={localizePath({ page: 'work' }, locale)}
            onNavigate={onNavigate}
            className="text-link"
          >
            {copy.work.viewAll}
          </AppLink>
        </div>

        <div className="mt-8 grid gap-x-6 gap-y-12 md:grid-cols-2 lg:grid-cols-12 lg:gap-y-16">
          {opening && (
            <ProjectCard
              project={opening}
              {...cardProps}
              className="md:col-span-full"
              frameClassName="aspect-video sm:aspect-[2.35/1]"
            />
          )}
          {FEATURED.map(({ slug, wide }) => {
            const project = projectBySlug(slug);
            return (
              project && (
                <ProjectCard
                  key={slug}
                  project={project}
                  {...cardProps}
                  className={wide ? 'lg:col-span-7' : 'lg:col-span-5'}
                  frameClassName={wide ? 'aspect-video' : 'aspect-video lg:aspect-auto lg:flex-1'}
                />
              )
            );
          })}
        </div>
      </section>

      <section className="section bg-surface">
        <div className="shell">
          <h2 className="display display-lg">{copy.breakdown.title}</h2>
          <p className="lead mb-8 mt-3">{copy.breakdown.subtitle}</p>
          <GoblinCompare locale={locale} onInteract={onCompare} />

          <h3 className="display display-md mt-16">{copy.breakdown.moreTitle}</h3>
          <div className="mt-6 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {BREAKDOWNS.map((breakdown) => {
              const project = projectBySlug(breakdown.slug);
              return (
                <BreakdownCard
                  key={breakdown.slug}
                  breakdown={breakdown}
                  title={project?.client}
                  locale={locale}
                  onPlay={onPlayBreakdown}
                />
              );
            })}
          </div>
        </div>
      </section>

      <PackshotStrip locale={locale} onOpen={onTrackPackshot} />

      <section className="shell pb-[clamp(4.5rem,10vw,9rem)]">
        <div className="grid gap-x-6 gap-y-8 lg:grid-cols-12">
          <h2 className="display display-lg lg:col-span-5">{copy.capabilities.title}</h2>
          <dl className="border-t border-line lg:col-span-7">
            {CAPABILITIES.map((item) => (
              <div
                key={item.id}
                className="grid gap-x-6 gap-y-2 border-b border-line py-5 sm:grid-cols-2"
              >
                <dt className="display display-md">{item.title[locale]}</dt>
                <dd className="text-body">{item.description[locale]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="shell pb-[clamp(4.5rem,10vw,9rem)]">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <h2 className="display display-lg">{copy.originals.title}</h2>
            <p className="lead mt-3">{copy.originals.subtitle}</p>
          </div>
          <AppLink
            to={localizePath({ page: 'originals' }, locale)}
            onNavigate={onNavigate}
            className="text-link"
          >
            {copy.originals.exploreAll}
          </AppLink>
        </div>
        <div className="mt-8 grid gap-x-6 gap-y-10 md:grid-cols-3">
          {INHOUSE_PROJECTS.filter((item) => item.id !== OPENING_SLUG).map((item) => (
            <article key={item.id} className="relative">
              <FilmFrame slug={item.slug ?? item.id} image={item.image} />
              <h3 className="display display-md mt-4">
                <AppLink
                  to={localizePath(
                    item.slug ? { page: 'project', slug: item.slug } : { page: 'originals' },
                    locale,
                  )}
                  onNavigate={onNavigate}
                  className="after:absolute after:inset-0"
                >
                  {item.title}
                </AppLink>
              </h3>
              <p className="mt-1.5 text-body">
                {item.format[locale]}, {item.year}
              </p>
            </article>
          ))}
        </div>
      </section>

      <ClosingCta
        locale={locale}
        onOpenBriefing={() => onOpenBriefing()}
        onEmailCopy={onTrackEmailCopy}
        withSign
      />
    </main>
  );
}
