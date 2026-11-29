import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';
import type { Locale, RouteView } from '../types';
import { getCopy } from '../data/i18n';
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

export function Navbar({
  locale,
  onLocaleChange,
  route,
  onNavigate,
  onOpenBriefing,
}: NavbarProps) {
  const copy = getCopy(locale);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll();
  const progressX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useFocusTrap(mobileDrawerRef, mobileOpen, () => setMobileOpen(false));

  const homePath = localizePath({ page: 'home' }, locale);
  const navItems: Array<{ label: string; path: string; active: boolean }> = [
    {
      label: copy.nav.work,
      path: localizePath({ page: 'work' }, locale),
      active: route.page === 'work' || route.page === 'project',
    },
    {
      label: copy.nav.originals,
      path: localizePath({ page: 'originals' }, locale),
      active: route.page === 'originals',
    },
    {
      label: copy.nav.studio,
      path: localizePath({ page: 'studio' }, locale),
      active: route.page === 'studio',
    },
    {
      label: copy.nav.contact,
      path: localizePath({ page: 'contact' }, locale),
      active: route.page === 'contact',
    },
  ];

  const handleLink = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[2px] focus:bg-[#F7A828] focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:font-semibold focus:uppercase focus:text-[#070709]"
      >
        {copy.skipToContent}
      </a>

      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          scrolled || mobileOpen
            ? 'border-b border-white/10 bg-[#070709]/90 backdrop-blur-md'
            : 'bg-gradient-to-b from-[#070709]/80 via-[#070709]/35 to-transparent'
        }`}
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <motion.div
          aria-hidden="true"
          className="h-[2px] w-full origin-left bg-[#F7A828]"
          style={{ scaleX: progressX }}
        />

        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-4 sm:h-[74px] sm:px-6 lg:px-10">
          <AppLink
            to={homePath}
            onNavigate={handleLink}
            className="flex shrink-0 items-center py-1 focus-visible:rounded-sm"
            aria-label="Kinelux Studios - Home"
          >
            <img
              src={assetUrl('media/brand/kinelux-logo-darkbg.png')}
              alt="Kinelux Studios"
              width={142}
              height={88}
              className="h-9 w-auto object-contain sm:h-11"
            />
          </AppLink>

          <nav aria-label={locale === 'pt' ? 'Navegação principal' : 'Primary navigation'} className="hidden items-center gap-7 lg:flex">
            {navItems.map((item) => (
              <AppLink
                key={item.path}
                to={item.path}
                onNavigate={handleLink}
                aria-current={item.active ? 'page' : undefined}
                className={`relative py-2 text-[13px] font-medium uppercase tracking-[0.14em] transition-colors ${
                  item.active ? 'text-[#F5F3EE]' : 'text-[#B8B5AD] hover:text-[#F5F3EE]'
                }`}
              >
                {item.label}
                {item.active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-[#F7A828]" />
                )}
              </AppLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className="flex items-center rounded-sm border border-white/12 bg-[#0F1014]/80 p-0.5 font-mono text-[11px] tracking-[0.1em]"
              role="group"
              aria-label={locale === 'pt' ? 'Idioma' : 'Language'}
            >
              <button
                type="button"
                onClick={() => onLocaleChange('pt')}
                aria-pressed={locale === 'pt'}
                className={`min-h-[34px] min-w-[38px] cursor-pointer rounded-[2px] px-2 transition-colors ${
                  locale === 'pt'
                    ? 'bg-[#F5F3EE] font-semibold text-[#070709]'
                    : 'text-[#B8B5AD] hover:text-[#F5F3EE]'
                }`}
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => onLocaleChange('en')}
                aria-pressed={locale === 'en'}
                className={`min-h-[34px] min-w-[38px] cursor-pointer rounded-[2px] px-2 transition-colors ${
                  locale === 'en'
                    ? 'bg-[#F5F3EE] font-semibold text-[#070709]'
                    : 'text-[#B8B5AD] hover:text-[#F5F3EE]'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenBriefing}
              className="hidden min-h-[42px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#F7A828] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#070709] transition-colors hover:bg-[#ffba47] sm:inline-flex"
            >
              <span>{copy.nav.cta}</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? copy.nav.menuClose : copy.nav.menuOpen}
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[2px] border border-white/15 bg-[#0F1014]/90 text-[#F5F3EE] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={locale === 'pt' ? 'Menu mobile' : 'Mobile menu'}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 flex flex-col justify-between gap-6 overflow-y-auto bg-[#070709]/98 px-6 pb-8 backdrop-blur-xl lg:hidden"
            style={{
              paddingTop: 'calc(1rem + var(--safe-top))',
              paddingBottom: 'calc(2rem + var(--safe-bottom))',
            }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
                KINELUX STUDIOS
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={copy.nav.menuClose}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[2px] border border-white/15 bg-[#0F1014] text-[#F5F3EE] hover:border-[#F7A828]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav aria-label={locale === 'pt' ? 'Menu mobile' : 'Mobile navigation'} className="flex flex-col gap-2">
              {[
                { label: 'Home', path: homePath, active: route.page === 'home' },
                ...navItems,
                {
                  label: copy.nav.careers,
                  path: localizePath({ page: 'careers' }, locale),
                  active: route.page === 'careers',
                },
              ].map((item, idx) => (
                <AppLink
                  key={item.path}
                  to={item.path}
                  onNavigate={handleLink}
                  aria-current={item.active ? 'page' : undefined}
                  className="flex min-h-[56px] items-baseline justify-between border-b border-white/10 py-3 text-left"
                >
                  <span
                    className={`font-display text-4xl font-semibold uppercase tracking-tight ${
                      item.active ? 'text-[#F7A828]' : 'text-[#F5F3EE]'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="font-mono text-xs text-[#9B978F]">0{idx + 1}</span>
                </AppLink>
              ))}
            </nav>

            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenBriefing();
                }}
                className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#F7A828] px-5 text-sm font-semibold uppercase tracking-[0.12em] text-[#070709]"
              >
                <span>{copy.nav.cta}</span>
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <p className="font-mono text-xs tracking-[0.08em] text-[#9B978F]">
                contato@kinelux.com.br · Pinheiros, São Paulo
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
