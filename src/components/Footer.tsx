import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { SOCIAL_LINKS } from '../data/kinelux';
import { STUDIO_EMAIL } from '../lib/briefing';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { AppLink } from './AppLink';

interface FooterProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onOutbound?: (label: string) => void;
}

const LINK = 'inline-flex min-h-11 items-center text-body transition-colors hover:text-ink';

export function Footer({ locale, onNavigate, onOutbound }: FooterProps) {
  const copy = getCopy(locale);

  return (
    <footer className="border-t border-line" style={{ paddingBottom: 'var(--safe-bottom)' }}>
      <div className="shell py-12">
        <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <img
              src={assetUrl('media/brand/kinelux-logo-darkbg.png')}
              alt="Kinelux Studios"
              width={142}
              height={88}
              loading="lazy"
              className="h-14 w-auto"
            />
            <p className="mt-5 text-body">{copy.footer.tagline}</p>
            <p className="text-body">
              {copy.studio.addressLine1}. {copy.studio.addressLine2}.
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-x-6 lg:col-span-3">
            {(['work', 'originals', 'studio', 'contact', 'careers', 'privacy'] as const).map(
              (page) => (
                <li key={page}>
                  <AppLink
                    to={localizePath({ page }, locale)}
                    onNavigate={onNavigate}
                    className={LINK}
                  >
                    {copy.nav[page]}
                  </AppLink>
                </li>
              ),
            )}
          </ul>

          <div className="sm:col-start-2 lg:col-span-3 lg:col-start-auto">
            <a
              href={`mailto:${STUDIO_EMAIL}`}
              onClick={() => onOutbound?.('footer_email')}
              className="text-link"
            >
              {STUDIO_EMAIL}
            </a>
            <div className="flex flex-wrap gap-x-6 whitespace-nowrap">
              {(
                [
                  ['Vimeo', SOCIAL_LINKS.vimeo],
                  ['Instagram', SOCIAL_LINKS.instagram],
                  ['Google Maps', SOCIAL_LINKS.maps],
                ] as const
              ).map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onOutbound?.(label === 'Google Maps' ? 'maps' : label.toLowerCase())}
                  className={LINK}
                >
                  {label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <p className="mt-10 text-[0.9375rem] text-muted">
          &copy; {new Date().getFullYear()} {copy.footer.rights}
        </p>
      </div>
    </footer>
  );
}
