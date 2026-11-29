import { ArrowUpRight } from 'lucide-react';
import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { SOCIAL_LINKS } from '../data/kinelux';
import { STUDIO_EMAIL } from '../lib/briefing';
import { assetUrl } from '../lib/assets';

interface FooterProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onOutbound?: (label: string) => void;
}

export function Footer({ locale, onNavigate, onOutbound }: FooterProps) {
  const copy = getCopy(locale);
  const year = new Date().getFullYear();

  return (
    <footer
      className="border-t border-white/10 bg-[#070709]"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
    >
      <div className="mx-auto max-w-[1600px] px-4 py-14 sm:px-6 lg:px-10 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <img
              src={assetUrl('media/brand/kinelux-logo-darkbg.png')}
              alt="Kinelux Studios"
              className="h-11 w-auto object-contain"
            />
            <p className="max-w-sm text-sm leading-relaxed text-[#B8B5AD]">
              {copy.footer.tagline}
            </p>
            <p className="font-mono text-xs text-[#7A7770]">
              {copy.studio.addressLine1} · {copy.studio.addressLine2}
            </p>
          </div>

          <div className="space-y-3 md:col-span-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7A7770]">
              {copy.footer.navigation}
            </p>
            <ul className="space-y-2 text-sm text-[#B8B5AD]">
              {[
                { label: copy.nav.work, path: '/projetos' },
                { label: copy.nav.originals, path: '/originais' },
                { label: copy.nav.studio, path: '/estudio' },
                { label: copy.nav.contact, path: '/contato' },
                { label: copy.nav.careers, path: '/carreiras' },
              ].map((item) => (
                <li key={item.path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    className="cursor-pointer py-0.5 transition-colors hover:text-[#F7A828]"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#7A7770]">
              {copy.footer.contact}
            </p>
            <a
              href={`mailto:${STUDIO_EMAIL}`}
              onClick={() => onOutbound?.('footer_email')}
              className="block font-display text-2xl font-semibold tracking-tight text-[#F5F3EE] transition-colors hover:text-[#F7A828]"
            >
              {STUDIO_EMAIL}
            </a>

            <div className="flex flex-wrap gap-3 pt-2">
              {[
                { label: 'Vimeo', href: SOCIAL_LINKS.vimeo },
                { label: 'Instagram', href: SOCIAL_LINKS.instagram },
                { label: 'LinkedIn', href: SOCIAL_LINKS.linkedin },
                { label: 'Maps', href: SOCIAL_LINKS.maps },
              ].map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onOutbound?.(s.label.toLowerCase())}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-[2px] border border-white/12 bg-[#0F1014] px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B5AD] transition-colors hover:border-[#F7A828] hover:text-[#F5F3EE]"
                >
                  <span>{s.label}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col justify-between gap-2 border-t border-white/10 pt-6 font-mono text-[11px] text-[#7A7770] sm:flex-row">
          <span>
            &copy; {year} {copy.footer.rights}
          </span>
          <span>PINHEIROS · SAO PAULO · 24FPS · DOLBY ATMOS</span>
        </div>
      </div>
    </footer>
  );
}
