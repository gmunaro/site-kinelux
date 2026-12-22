import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Locale, RouteView } from '../types';
import { getCopy } from '../data/i18n';
import { STUDIO_EMAIL } from '../lib/briefing';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { useFocusTrap } from '../lib/useFocusTrap';
import { AppLink } from './AppLink';

interface NavbarProps {
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
  route: RouteView;
  onNavigate: (path: string) => void;
  onOpenBriefing: () => void;
}

const LOCALES: Locale[] = ['pt', 'en'];

export function Navbar({
  locale,
  onLocaleChange,
  route,
  onNavigate,
  onOpenBriefing,
}: NavbarProps) {
  const copy = getCopy(locale);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useFocusTrap(menuRef, menuOpen, () => setMenuOpen(false));

  const activePage = route.page === 'project' ? 'work' : route.page;
  const link = (page: 'home' | 'work' | 'originals' | 'studio' | 'contact' | 'careers') => ({
    to: localizePath({ page }, locale),
    label: copy.nav[page],
    active: activePage === page,
  });

  const handleLink = (path: string) => {
    setMenuOpen(false);
    onNavigate(path);
  };

  const logo = (
    <img
      src={assetUrl('media/brand/kinelux-logo-darkbg.png')}
      alt="Kinelux Studios"
      width={142}
      height={88}
      className="h-10 w-auto sm:h-12"
    />
  );

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-accent focus:px-4 focus:py-3 focus:font-semibold focus:text-accent-ink"
      >
        {copy.skipToContent}
      </a>

      <header
        className={`site-header fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          scrolled ? 'bg-canvas/95' : 'bg-gradient-to-b from-canvas/80 to-transparent'
        }`}
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="shell flex h-16 items-center justify-between gap-4 sm:h-20">
          <AppLink to={link('home').to} onNavigate={handleLink} className="shrink-0 py-1">
            {logo}
          </AppLink>

          <nav aria-label={copy.nav.mainLabel} className="hidden items-center gap-8 lg:flex">
            {(['work', 'originals', 'studio', 'contact'] as const).map(link).map((item) => (
              <AppLink
                key={item.to}
                to={item.to}
                onNavigate={handleLink}
                aria-current={item.active ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center border-y-2 border-t-transparent font-medium transition-colors ${
                  item.active
                    ? 'border-b-accent text-ink'
                    : 'border-b-transparent text-ink/80 hover:text-ink'
                }`}
              >
                {item.label}
              </AppLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-4">
            <div role="group" aria-label={copy.nav.languageLabel} className="flex">
              {LOCALES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onLocaleChange(code)}
                  aria-pressed={locale === code}
                  className={`h-11 min-w-10 cursor-pointer text-[0.9375rem] uppercase transition-colors ${
                    locale === code ? 'font-semibold text-ink' : 'text-ink/65 hover:text-ink'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenBriefing}
              className={`btn btn-sm max-sm:hidden ${scrolled ? 'btn-primary' : 'btn-quiet'}`}
            >
              {copy.nav.cta}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-label={copy.nav.menuOpen}
              className="-mr-2.5 inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ink lg:hidden"
            >
              <Menu className="h-6 w-6" />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            ref={menuRef}
            role="dialog"
            aria-modal="true"
            aria-label={copy.nav.mainLabel}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-canvas lg:hidden"
            style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'calc(1.5rem + var(--safe-bottom))' }}
          >
            <div className="shell flex h-16 shrink-0 items-center justify-between sm:h-20">
              {logo}
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={copy.nav.menuClose}
                className="-mr-2.5 inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ink"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <nav aria-label={copy.nav.mainLabel} className="shell my-auto py-6">
              {(['home', 'work', 'originals', 'studio', 'contact', 'careers'] as const)
                .map(link)
                .map((item) => (
                  <AppLink
                    key={item.to}
                    to={item.to}
                    onNavigate={handleLink}
                    aria-current={item.active ? 'page' : undefined}
                    className={`display flex min-h-14 items-center text-[clamp(2.5rem,12vw,4rem)] ${
                      item.active ? '!text-accent' : ''
                    }`}
                  >
                    {item.label}
                  </AppLink>
                ))}
            </nav>

            <div className="shell shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenBriefing();
                }}
                className="btn btn-primary w-full"
              >
                {copy.nav.cta}
              </button>
              <a href={`mailto:${STUDIO_EMAIL}`} className="text-link mt-3">
                {STUDIO_EMAIL}
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
