import type { ClientLogo, Locale, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { CLIENT_LOGOS, SOCIAL_LINKS, TEAM_MEMBERS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';
import { ClientLogos } from '../components/ClientLogos';
import { ClosingCta } from '../components/ClosingCta';

interface StudioPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlayClientFilm: (client: ClientLogo, part: 'film' | 'breakdown') => void;
  onOpenBriefing: (type?: ProjectTypeOption) => void;
  onTrackEmailCopy: () => void;
}

export default function StudioPage({
  locale,
  onNavigate,
  onPlayClientFilm,
  onOpenBriefing,
  onTrackEmailCopy,
}: StudioPageProps) {
  const copy = getCopy(locale);

  return (
    <main className="page !pb-0">
      <div className="shell grid items-end gap-x-6 gap-y-5 lg:grid-cols-12">
        <h1 className="display display-xl lg:col-span-7">{copy.studio.title}</h1>
        <p className="lead lg:col-span-5">{copy.studio.intro}</p>
      </div>

      <div className="mx-auto mt-10 aspect-[4/3] w-full max-w-[1760px] overflow-hidden sm:aspect-[2.4/1] min-[1760px]:max-w-[calc(1760px-2*var(--gutter))]">
        <img
          src={assetUrl('media/team/studio-bts.jpg')}
          alt={copy.studio.photoAlt}
          width={1400}
          height={567}
          className="h-full w-full object-cover"
        />
      </div>

      <section className="shell section grid gap-x-6 gap-y-8 lg:grid-cols-12">
        <h2 className="display display-lg lg:col-span-5">{copy.studio.historyTitle}</h2>
        <ol className="border-t border-line lg:col-span-7">
          {copy.studio.history.map((item) => (
            <li
              key={item.year}
              className="grid grid-cols-[5.5rem_1fr] gap-4 border-b border-line py-5 sm:grid-cols-[9rem_1fr]"
            >
              <span className="display display-md">{item.year}</span>
              <span className="max-w-[56ch] text-pretty text-lg leading-normal text-body">
                {item.text}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="shell">
        <h2 className="display display-lg">{copy.studio.headsTitle}</h2>
        <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-3">
          {TEAM_MEMBERS.map((member) => (
            <article key={member.id}>
              <img
                src={assetUrl(member.photo)}
                alt={member.name}
                loading="lazy"
                width={900}
                height={780}
                className="aspect-[900/780] w-full object-cover"
              />
              <h3 className="display display-md mt-4">{member.name}</h3>
              <p className="mt-1.5 text-ink">{member.role[locale]}</p>
              <p className="mt-2 max-w-[42ch] text-body">{member.bio[locale]}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="shell section">
        <h2 className="display display-lg">{copy.studio.clientsTitle}</h2>
        <ClientLogos
          clients={CLIENT_LOGOS}
          locale={locale}
          onNavigate={onNavigate}
          onPlayFilm={onPlayClientFilm}
          className="mt-12 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6"
        />
      </section>

      <section className="shell grid gap-x-6 gap-y-4 border-t border-line pt-10 lg:grid-cols-12">
        <h2 className="display display-lg lg:col-span-5">{copy.studio.locationTitle}</h2>
        <div className="lg:col-span-7">
          <p className="text-xl text-ink">{copy.studio.addressLine1}</p>
          <p className="mt-1 text-body">{copy.studio.addressLine2}</p>
          <a
            href={SOCIAL_LINKS.maps}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link mt-2"
          >
            {copy.studio.openMaps}
          </a>
        </div>
      </section>

      <ClosingCta
        locale={locale}
        onOpenBriefing={() => onOpenBriefing('vfx-film')}
        onEmailCopy={onTrackEmailCopy}
      />
    </main>
  );
}
