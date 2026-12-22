import { Play } from 'lucide-react';
import type { Locale, ProjectTypeOption, VideoSource } from '../types';
import { getCopy } from '../data/i18n';
import { INHOUSE_PROJECTS } from '../data/kinelux';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';
import { ClosingCta } from '../components/ClosingCta';
import { FilmFrame } from '../components/FilmFrame';

interface OriginalsPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlayVideo: (title: string, subtitle: string, video: VideoSource) => void;
  onOpenBriefing: (type: ProjectTypeOption) => void;
  onTrackEmailCopy: () => void;
}

export default function OriginalsPage({
  locale,
  onNavigate,
  onPlayVideo,
  onOpenBriefing,
  onTrackEmailCopy,
}: OriginalsPageProps) {
  const copy = getCopy(locale);

  return (
    <main className="page !pb-0">
      <div className="shell">
        <h1 className="display display-xl">{copy.originals.title}</h1>
        <p className="lead mt-4">{copy.originals.subtitle}</p>

        <div className="mt-12 space-y-[clamp(3.5rem,7vw,7rem)]">
          {INHOUSE_PROJECTS.map((item, i) => {
            const { video } = item;
            return (
              <article key={item.id} className="grid items-end gap-x-6 gap-y-6 lg:grid-cols-12">
                <FilmFrame
                  slug={item.slug ?? item.id}
                  image={item.image}
                  priority={i === 0}
                  className="aspect-video lg:col-span-8"
                />
                <div className="lg:col-span-4 lg:pl-4">
                  <p className="text-body">
                    {item.format[locale]}, {item.year}
                  </p>
                  <h2 className="display display-lg mt-1">{item.title}</h2>
                  <p className="mt-4 max-w-[52ch] text-pretty text-lg leading-normal text-ink">
                    {item.logline[locale]}
                  </p>
                  {item.credits && (
                    <p className="mt-3 max-w-[52ch] text-body">{item.credits[locale]}</p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                    {video && video.kind !== 'still-only' && (
                      <button
                        type="button"
                        onClick={() =>
                          onPlayVideo(item.title, `${item.format[locale]}, ${item.year}`, video)
                        }
                        aria-label={`${copy.work.watchFilm}: ${item.title}`}
                        className="btn btn-quiet"
                      >
                        <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                        {video.kind === 'youtube' ? copy.originals.watchShort : copy.work.watchFilm}
                      </button>
                    )}
                    {item.slug && (
                      <AppLink
                        to={localizePath({ page: 'project', slug: item.slug }, locale)}
                        onNavigate={onNavigate}
                        aria-label={`${copy.work.viewCase}: ${item.title}`}
                        className="text-link"
                      >
                        {copy.work.viewCase}
                      </AppLink>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <ClosingCta
        locale={locale}
        onOpenBriefing={() => onOpenBriefing('inhouse-collab')}
        onEmailCopy={onTrackEmailCopy}
      />
    </main>
  );
}
