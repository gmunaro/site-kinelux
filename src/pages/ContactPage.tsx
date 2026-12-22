import type { Locale, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { SOCIAL_LINKS } from '../data/kinelux';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';
import { StudioEmail } from '../components/StudioEmail';

interface ContactPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onOpenBriefing: (type?: ProjectTypeOption) => void;
  onTrackEmailCopy?: () => void;
}

export default function ContactPage({
  locale,
  onNavigate,
  onOpenBriefing,
  onTrackEmailCopy,
}: ContactPageProps) {
  const copy = getCopy(locale);

  return (
    <main className="page shell">
      <h1 className="display display-xl">{copy.contact.title}</h1>
      <p className="lead mt-4">{copy.contact.subtitle}</p>
      <button type="button" onClick={() => onOpenBriefing()} className="btn btn-primary mt-8">
        {copy.nav.cta}
      </button>

      <div className="mt-[clamp(3.5rem,8vw,7rem)] grid gap-x-6 border-t border-line lg:grid-cols-3">
        <section className="py-7">
          <h2 className="text-muted">{copy.contact.emailLabel}</h2>
          <StudioEmail locale={locale} onCopy={onTrackEmailCopy} className="mt-1 text-lg" />
        </section>
        <section className="border-line py-7 max-lg:border-t">
          <h2 className="text-muted">{copy.contact.studioBase}</h2>
          <p className="mt-3 text-lg text-ink">{copy.studio.addressLine1}</p>
          <p className="text-body">{copy.studio.addressLine2}</p>
          <a
            href={SOCIAL_LINKS.maps}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link mt-1"
          >
            {copy.studio.openMaps}
          </a>
        </section>
        <section className="border-line py-7 max-lg:border-t">
          <h2 className="text-muted">{copy.contact.socialLabel}</h2>
          <div className="mt-1 flex gap-6 text-lg">
            <a href={SOCIAL_LINKS.vimeo} target="_blank" rel="noopener noreferrer" className="text-link">
              Vimeo
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
            >
              Instagram
            </a>
          </div>
        </section>
      </div>

      <p className="flex flex-wrap items-center gap-x-3 border-t border-line pt-6 text-body">
        {copy.contact.careersNote}
        <AppLink
          to={localizePath({ page: 'careers' }, locale)}
          onNavigate={onNavigate}
          className="text-link"
        >
          {copy.contact.careersLink}
        </AppLink>
      </p>
    </main>
  );
}
