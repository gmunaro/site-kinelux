import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MotionConfig } from 'motion/react';
import type {
  ClientLogo,
  Locale,
  ProjectItem,
  ProjectTypeOption,
  RouteView,
  VideoSource,
} from './types';
import { PROJECTS, SHOWREEL } from './data/kinelux';
import {
  buildHref,
  detectLocaleFromPath,
  localizePath,
  parseRoute,
  resolveLegacyRedirect,
  stripBasePath,
} from './lib/router';
import { assetUrl } from './lib/assets';
import { applyRouteSeo } from './lib/seo';
import { trackEvent } from './lib/analytics';
import { runTransition } from './lib/filmTransition';
import { lazyPage } from './lib/lazyPage';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { creditLine } from './components/ProjectCard';
import { FilmPlayer, type FilmPlayerItem } from './components/FilmPlayer';
import { buildBreakdownItem, buildFilmItem, FILM_MASTERS_LARGE, GOBLIN_PAIR_SLUG, type FilmBreakdown } from './data/films';
import { BriefingDrawer } from './components/BriefingDrawer';
import { HomePage } from './pages/HomePage';

const WorkPage = lazyPage(() => import('./pages/WorkPage'));
const ProjectDetailPage = lazyPage(() => import('./pages/ProjectDetailPage'));
const OriginalsPage = lazyPage(() => import('./pages/OriginalsPage'));
const StudioPage = lazyPage(() => import('./pages/StudioPage'));
const ContactPage = lazyPage(() => import('./pages/ContactPage'));
const CareersPage = lazyPage(() => import('./pages/CareersPage'));
const PrivacyPage = lazyPage(() => import('./pages/PrivacyPage'));
const NotFoundPage = lazyPage(() => import('./pages/NotFoundPage'));
const AdminConsolePage = lazyPage(() => import('./pages/AdminConsolePage'));
const CreativeLabPage = lazyPage(() => import('./pages/CreativeLabPage'));

/** Loads the code of a page before it is shown. */
function preloadPage(page: RouteView['page']): Promise<unknown> {
  switch (page) {
    case 'home':
      return Promise.resolve();
    case 'work':
      return WorkPage.preload();
    case 'project':
      return Promise.all([ProjectDetailPage.preload(), NotFoundPage.preload()]);
    case 'originals':
      return OriginalsPage.preload();
    case 'studio':
      return StudioPage.preload();
    case 'contact':
      return ContactPage.preload();
    case 'careers':
      return CareersPage.preload();
    case 'privacy':
      return PrivacyPage.preload();
    case 'admin':
      return AdminConsolePage.preload();
    case 'lab':
      return CreativeLabPage.preload();
    case 'not-found':
      return NotFoundPage.preload();
  }
}

/** Film whose frame links two routes: the case being opened, or the one being left. */
function sharedFilm(from: RouteView, to: RouteView): string | undefined {
  if (to.page === 'project') return to.slug;
  return from.page === 'project' ? from.slug : undefined;
}

function savedScroll(state: unknown): number {
  return typeof state === 'object' && state !== null && 'scrollY' in state
    ? Number(state.scrollY) || 0
    : 0;
}

const LOCALE_STORAGE_KEY = 'kinelux_locale_v1';

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'pt';
  const fromPath = detectLocaleFromPath(window.location.pathname);
  if (fromPath) return fromPath;
  const params = new URLSearchParams(window.location.search);
  const queryLang = params.get('lang');
  if (queryLang === 'en' || queryLang === 'pt') return queryLang;
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'pt') return saved;
  } catch {
    // ignore
  }
  return 'pt';
}

export function App() {
  const [locale, setLocale] = useState<Locale>(detectInitialLocale);
  const [route, setRoute] = useState<RouteView>(() =>
    typeof window !== 'undefined' ? parseRoute(window.location.pathname) : { page: 'home' },
  );
  const [activeFilm, setActiveFilm] = useState<FilmPlayerItem | null>(null);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [briefingType, setBriefingType] = useState<ProjectTypeOption>('commercial-3d');
  const [briefingContext, setBriefingContext] = useState('');
  const scrollDepthTracked = useRef<Set<number>>(new Set());
  const skipNextPageViewRef = useRef(false);
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;
  const routeRef = useRef<RouteView>(route);
  routeRef.current = route;
  const navigationRef = useRef(0);

  const currentPath =
    typeof window !== 'undefined' ? stripBasePath(window.location.pathname) : '/';

  // Normalize legacy Wix URLs in the address bar on first load using replaceState
  useEffect(() => {
    const legacyTarget = resolveLegacyRedirect(window.location.pathname);
    if (legacyTarget) {
      const targetHref = buildHref(legacyTarget);
      window.history.replaceState({}, '', targetHref);
      const pathLocale = detectLocaleFromPath(targetHref);
      if (pathLocale) setLocale(pathLocale);
      setRoute(parseRoute(targetHref));
    }
  }, []);

  /** Swaps the page once its code is ready. `update` changes history before the new page renders. */
  const showRoute = useCallback(
    (nextRoute: RouteView, nextLocale: Locale | null, scrollTop: number, update?: () => void, animate = true) => {
      const navigation = ++navigationRef.current;
      const commit = () => {
        update?.();
        if (nextLocale) setLocale(nextLocale);
        setRoute(nextRoute);
      };
      const settle = () => {
        // 'auto' would inherit the smooth scrolling set in CSS
        window.scrollTo({ top: scrollTop, behavior: 'instant' });
        document.getElementById('main-content')?.focus({ preventScroll: true });
        scrollDepthTracked.current.clear();
      };
      return preloadPage(nextRoute.page).then(() => {
        if (navigation !== navigationRef.current) return false;
        if (animate) {
          runTransition(commit, settle, sharedFilm(routeRef.current, nextRoute));
        } else {
          flushSync(commit);
          settle();
        }
        return true;
      });
    },
    [],
  );

  const navigate = useCallback(
    (targetPath: string) => {
      const nextRoute = parseRoute(targetPath, '');
      const pathLocale = detectLocaleFromPath(targetPath, '');
      const href = buildHref(targetPath);
      if (window.location.pathname === href) {
        navigationRef.current++;
        window.scrollTo({ top: 0 });
        return;
      }

      showRoute(nextRoute, pathLocale, 0, () => {
        window.history.replaceState({ scrollY: window.scrollY }, '');
        window.history.pushState({}, '', href);
      }).then(
        (shown) => {
          if (!shown || nextRoute.page !== 'project') return;
          const proj = PROJECTS.find((p) => p.slug === nextRoute.slug);
          trackEvent('project_open', {
            path: targetPath,
            locale: pathLocale ?? localeRef.current,
            meta: {
              slug: nextRoute.slug,
              title: proj ? `${proj.client} - ${proj.title}` : nextRoute.slug,
            },
          });
        },
        // The page code is gone (a new version was published): load the address from the server
        () => window.location.assign(href),
      );
    },
    [showRoute],
  );

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      showRoute(
        parseRoute(window.location.pathname),
        detectLocaleFromPath(window.location.pathname),
        savedScroll(event.state),
        undefined,
        // Safari already animates its own swipe-back gesture
        !event.hasUAVisualTransition,
      ).catch(() => window.location.reload());
    };
    // Pages load in chunks, so the browser would restore the scroll before there is a page to scroll
    window.history.scrollRestoration = 'manual';
    let saveTimer = 0;
    const onScroll = () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(
        () => window.history.replaceState({ scrollY: window.scrollY }, ''),
        150,
      );
    };
    const scrollBeforeReload = savedScroll(window.history.state);
    let restoreFrame = 0;
    if (scrollBeforeReload > 0) {
      let giveUpAt = Infinity;
      // Waits for the page and its fonts: the text reflows when they arrive
      const restore = () => {
        // The visitor already scrolled or opened another page
        if (navigationRef.current > 0 || window.scrollY > 0) return;
        const reachable = document.documentElement.scrollHeight - window.innerHeight;
        const settled = reachable >= scrollBeforeReload && document.fonts.status === 'loaded';
        if (settled || performance.now() > giveUpAt) {
          window.scrollTo({ top: scrollBeforeReload, behavior: 'instant' });
        } else {
          restoreFrame = requestAnimationFrame(restore);
        }
      };
      void preloadPage(routeRef.current.page)
        .catch(() => {})
        .then(() => {
          giveUpAt = performance.now() + 3000;
        });
      restoreFrame = requestAnimationFrame(restore);
    }
    window.addEventListener('popstate', onPopState);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('popstate', onPopState);
      cancelAnimationFrame(restoreFrame);
      window.clearTimeout(saveTimer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [showRoute]);

  // Update SEO metadata on route or locale change
  useEffect(() => {
    applyRouteSeo(route, locale);
  }, [route, locale]);

  // Record page_view ONLY on route/path navigation (never double-count on locale toggle)
  useEffect(() => {
    if (skipNextPageViewRef.current) {
      skipNextPageViewRef.current = false;
      return;
    }
    trackEvent('page_view', {
      path: currentPath,
      locale: localeRef.current,
      meta: { page: route.page },
    });
  }, [route, currentPath]);

  // Track scroll depth milestones (25, 50, 75, 90%)
  useEffect(() => {
    if (route.page === 'admin' || route.page === 'lab') return;
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.round((window.scrollY / docHeight) * 100);
      for (const milestone of [25, 50, 75, 90]) {
        if (pct >= milestone && !scrollDepthTracked.current.has(milestone)) {
          scrollDepthTracked.current.add(milestone);
          trackEvent('scroll_depth', {
            path: currentPath,
            locale: localeRef.current,
            meta: { percent: milestone },
          });
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [route.page, currentPath]);

  const handleLocaleChange = (next: Locale) => {
    if (next === locale) return;
    let nextPath = currentPath;
    if (route.page !== 'admin' && route.page !== 'not-found') {
      nextPath = localizePath(route, next);
      const nextHref = buildHref(nextPath);
      if (window.location.pathname !== nextHref) {
        skipNextPageViewRef.current = true;
        window.history.replaceState({ scrollY: window.scrollY }, '', nextHref);
      }
    }
    setLocale(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    trackEvent('locale_change', {
      path: nextPath,
      locale: next,
      meta: { to: next },
    });
  };

  const handleOpenBriefing = (type: ProjectTypeOption = 'commercial-3d', contextNote = '') => {
    setBriefingType(type);
    setBriefingContext(contextNote);
    setBriefingOpen(true);
    trackEvent('briefing_open', {
      path: currentPath,
      locale,
      meta: { projectType: type, hasContext: Boolean(contextNote) },
    });
  };

  const handlePlayShowreel = () => {
    setActiveFilm(
      buildFilmItem(
        { kind: 'own', id: SHOWREEL.id },
        SHOWREEL.title,
        `Kinelux Studios, ${SHOWREEL.year}`,
        '16/9',
      ),
    );
    trackEvent('showreel_play', {
      path: currentPath,
      locale,
      meta: { title: SHOWREEL.title },
    });
  };

  const trackBreakdown = (sceneId: string) =>
    trackEvent('breakdown_interact', { path: currentPath, locale, meta: { sceneId } });

  const handlePlayBreakdown = (breakdown: FilmBreakdown) => {
    const project = PROJECTS.find((p) => p.slug === breakdown.slug);
    setActiveFilm(
      buildBreakdownItem(breakdown, project ? `${project.client}, ${project.title}` : 'Breakdown'),
    );
    trackBreakdown(breakdown.slug);
  };

  const handlePlayProjectVideo = (project: ProjectItem) => {
    if (project.video.kind === 'still-only') {
      navigate(localizePath({ page: 'project', slug: project.slug }, locale));
      return;
    }
    setActiveFilm(
      buildFilmItem(
        project.video,
        project.title,
        creditLine(project),
        project.aspectRatio,
      ),
    );
    trackEvent('video_play', {
      path: currentPath,
      locale,
      meta: { slug: project.slug, title: `${project.client} - ${project.title}` },
    });
  };

  const handlePlayClientFilm = ({ id, name, film }: ClientLogo, part: 'film' | 'breakdown') => {
    if (!film) return;
    const poster = assetUrl(film.poster);
    if (part === 'breakdown') {
      if (!film.breakdown) return;
      setActiveFilm({
        title: `${name}, ${film.title}`,
        subtitle: 'Breakdown',
        src: assetUrl(film.breakdown.src),
        poster,
      });
      trackBreakdown(id);
      return;
    }
    const large = FILM_MASTERS_LARGE[film.src];
    setActiveFilm({
      title: film.title,
      subtitle: name,
      src: assetUrl(film.src),
      largeSrc: large ? assetUrl(large) : undefined,
      poster,
    });
    trackEvent('video_play', {
      path: currentPath,
      locale,
      meta: { title: `${name} - ${film.title}` },
    });
  };

  const handlePlayArbitraryVideo = (title: string, subtitle: string, video: VideoSource) => {
    if (video.kind === 'still-only') return;
    setActiveFilm(
      buildFilmItem(
        video,
        title,
        subtitle,
        // Every original is finished in 2.35
        '2.35/1',
      ),
    );
    trackEvent('video_play', {
      path: currentPath,
      locale,
      meta: { title },
    });
  };

  const pageFallback = (
    <div className="flex min-h-[70svh] items-center justify-center bg-canvas text-muted">
      {locale === 'pt' ? 'Carregando...' : 'Loading...'}
    </div>
  );

  if (route.page === 'admin') {
    return (
      <MotionConfig reducedMotion="never">
        <Suspense fallback={pageFallback}>
          <AdminConsolePage onExit={() => navigate('/')} />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.page === 'lab') {
    return (
      <MotionConfig reducedMotion="never">
        <Suspense fallback={pageFallback}>
          <CreativeLabPage onExit={() => navigate('/')} />
        </Suspense>
      </MotionConfig>
    );
  }

  const activeProject =
    route.page === 'project' ? PROJECTS.find((p) => p.slug === route.slug) : undefined;

  return (
    <MotionConfig reducedMotion="never">
      <div className="min-h-[100svh]">
        <Navbar
          locale={locale}
          onLocaleChange={handleLocaleChange}
          route={route}
          onNavigate={navigate}
          onOpenBriefing={() => handleOpenBriefing('commercial-3d')}
        />

        <div id="main-content" tabIndex={-1} className="outline-none">
          {route.page === 'home' && (
            <HomePage
              locale={locale}
              onNavigate={navigate}
              onPlayVideo={handlePlayProjectVideo}
              onPlayShowreel={handlePlayShowreel}
              onPlayClientFilm={handlePlayClientFilm}
              onPlayBreakdown={handlePlayBreakdown}
              onOpenBriefing={(type) => handleOpenBriefing(type)}
              onCompare={() => trackBreakdown(GOBLIN_PAIR_SLUG)}
              onTrackPackshot={(packshotId) =>
                trackEvent('packshot_open', { path: currentPath, locale, meta: { packshotId } })
              }
              onTrackEmailCopy={() => trackEvent('email_copy', { path: currentPath, locale })}
            />
          )}

          <Suspense fallback={pageFallback}>
            {route.page === 'work' && (
              <WorkPage
                locale={locale}
                initialFilter={route.initialFilter}
                onNavigate={navigate}
                onPlayVideo={handlePlayProjectVideo}
                onTrackFilter={(filter) =>
                  trackEvent('filter_change', { path: currentPath, locale, meta: { filter } })
                }
              />
            )}

            {route.page === 'project' &&
              (activeProject ? (
                <ProjectDetailPage
                  project={activeProject}
                  locale={locale}
                  onNavigate={navigate}
                  onOpenBriefing={(type, note) => handleOpenBriefing(type, note)}
                  onPlayVideo={handlePlayProjectVideo}
                  onPlayBreakdown={handlePlayBreakdown}
                  onCompare={() => trackBreakdown(GOBLIN_PAIR_SLUG)}
                />
              ) : (
                <NotFoundPage locale={locale} onNavigate={navigate} />
              ))}

            {route.page === 'originals' && (
              <OriginalsPage
                locale={locale}
                onNavigate={navigate}
                onPlayVideo={handlePlayArbitraryVideo}
                onOpenBriefing={(type) => handleOpenBriefing(type)}
                onTrackEmailCopy={() => trackEvent('email_copy', { path: currentPath, locale })}
              />
            )}

            {route.page === 'studio' && (
              <StudioPage
                locale={locale}
                onNavigate={navigate}
                onPlayClientFilm={handlePlayClientFilm}
                onOpenBriefing={(type) => handleOpenBriefing(type)}
                onTrackEmailCopy={() => trackEvent('email_copy', { path: currentPath, locale })}
              />
            )}

            {route.page === 'contact' && (
              <ContactPage
                locale={locale}
                onNavigate={navigate}
                onOpenBriefing={(type) => handleOpenBriefing(type)}
                onTrackEmailCopy={() => trackEvent('email_copy', { path: currentPath, locale })}
              />
            )}

            {route.page === 'careers' && <CareersPage locale={locale} />}

            {route.page === 'privacy' && <PrivacyPage locale={locale} />}

            {route.page === 'not-found' && <NotFoundPage locale={locale} onNavigate={navigate} />}
          </Suspense>
        </div>

        <Footer
          locale={locale}
          onNavigate={navigate}
          onOutbound={(label) =>
            trackEvent('outbound_click', { path: currentPath, locale, meta: { label } })
          }
        />

        <FilmPlayer film={activeFilm} locale={locale} onClose={() => setActiveFilm(null)} />

        <BriefingDrawer
          open={briefingOpen}
          locale={locale}
          sourcePath={currentPath}
          initialProjectType={briefingType}
          contextNote={briefingContext}
          onClose={() => setBriefingOpen(false)}
          onTrackSubmit={(method, projectType) =>
            trackEvent(method === 'copy' ? 'briefing_copy' : 'briefing_submit', {
              path: currentPath,
              locale,
              meta: { method, projectType },
            })
          }
          onTrackEmailCopy={() => trackEvent('email_copy', { path: currentPath, locale })}
        />
      </div>
    </MotionConfig>
  );
}
export default App;
