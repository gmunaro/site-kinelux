import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { Locale, ProjectItem, ProjectTypeOption, RouteView, VideoSource } from './types';
import { PROJECTS, SHOWREEL } from './data/kinelux';
import {
  buildHref,
  detectLocaleFromPath,
  localizePath,
  parseRoute,
  resolveLegacyRedirect,
  stripBasePath,
} from './lib/router';
import { applyRouteSeo } from './lib/seo';
import { trackEvent } from './lib/analytics';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { VideoLightbox, type ActiveVideoModal } from './components/VideoLightbox';
import { BriefingDrawer } from './components/BriefingDrawer';
import { HomePage } from './pages/HomePage';

const WorkPage = lazy(() => import('./pages/WorkPage'));
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage'));
const OriginalsPage = lazy(() => import('./pages/OriginalsPage'));
const StudioPage = lazy(() => import('./pages/StudioPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const CareersPage = lazy(() => import('./pages/CareersPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const AdminConsolePage = lazy(() => import('./pages/AdminConsolePage'));
const CreativeLabPage = lazy(() => import('./pages/CreativeLabPage'));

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
  const [videoModal, setVideoModal] = useState<ActiveVideoModal | null>(null);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [briefingType, setBriefingType] = useState<ProjectTypeOption>('commercial-3d');
  const [briefingContext, setBriefingContext] = useState('');
  const scrollDepthTracked = useRef<Set<number>>(new Set());
  const skipNextPageViewRef = useRef(false);
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;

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

  const navigate = useCallback((targetPath: string) => {
    const nextRoute = parseRoute(targetPath, '');
    const pathLocale = detectLocaleFromPath(targetPath, '');
    if (pathLocale && pathLocale !== localeRef.current) {
      setLocale(pathLocale);
    }
    const href = buildHref(targetPath);
    if (window.location.pathname !== href) {
      window.history.pushState({}, '', href);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
    scrollDepthTracked.current.clear();

    if (nextRoute.page === 'project') {
      const proj = PROJECTS.find((p) => p.slug === nextRoute.slug);
      trackEvent('project_open', {
        path: targetPath,
        locale: pathLocale ?? localeRef.current,
        meta: {
          slug: nextRoute.slug,
          title: proj ? `${proj.client} - ${proj.title}` : nextRoute.slug,
        },
      });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const pathLocale = detectLocaleFromPath(window.location.pathname);
      if (pathLocale) setLocale(pathLocale);
      setRoute(parseRoute(window.location.pathname));
      window.scrollTo({ top: 0, behavior: 'auto' });
      scrollDepthTracked.current.clear();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
        window.history.replaceState({}, '', nextHref);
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

  const handlePlayShowreel = (vimeoId = SHOWREEL.id, title = SHOWREEL.title) => {
    setVideoModal({
      title,
      subtitle: 'KINELUX STUDIOS · 2026',
      video: { kind: 'vimeo', id: vimeoId },
      aspectRatio: vimeoId === '1249460549' ? '2.35/1' : '16/9',
    });
    trackEvent('showreel_play', {
      path: currentPath,
      locale,
      meta: { vimeoId, title },
    });
  };

  const handlePlayProjectVideo = (project: ProjectItem) => {
    if (project.video.kind === 'still-only') {
      navigate(localizePath({ page: 'project', slug: project.slug }, locale));
      return;
    }
    setVideoModal({
      title: project.title,
      subtitle: `${project.client}${project.productionCompany ? ` · ${project.productionCompany}` : ''}`,
      video: project.video,
      aspectRatio: project.aspectRatio,
    });
    trackEvent('video_play', {
      path: currentPath,
      locale,
      meta: { slug: project.slug, title: `${project.client} - ${project.title}` },
    });
  };

  const handlePlayArbitraryVideo = (title: string, subtitle: string, video: VideoSource) => {
    if (video.kind === 'still-only') return;
    setVideoModal({
      title,
      subtitle,
      video,
      aspectRatio: video.kind === 'vimeo' && video.id === '1249460549' ? '2.35/1' : '16/9',
    });
    trackEvent('video_play', {
      path: currentPath,
      locale,
      meta: { title },
    });
  };

  const pageFallback = (
    <div className="flex min-h-[70svh] items-center justify-center bg-[#070709] font-mono text-xs uppercase tracking-[0.16em] text-[#9B978F]">
      {locale === 'pt' ? 'Carregando...' : 'Loading...'}
    </div>
  );

  if (route.page === 'admin') {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={pageFallback}>
          <AdminConsolePage onExit={() => navigate('/')} />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.page === 'lab') {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={pageFallback}>
          <CreativeLabPage onExit={() => navigate('/')} />
        </Suspense>
      </MotionConfig>
    );
  }

  const activeProject =
    route.page === 'project' ? PROJECTS.find((p) => p.slug === route.slug) : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100svh] bg-[#070709] text-[#F5F3EE]">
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
              onOpenBriefing={handleOpenBriefing}
              onTrackFilter={(filter) =>
                trackEvent('filter_change', { path: currentPath, locale, meta: { filter } })
              }
              onTrackBreakdown={(sceneId) =>
                trackEvent('breakdown_interact', { path: currentPath, locale, meta: { sceneId } })
              }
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
                  onVideoPlay={(proj) =>
                    trackEvent('video_play', {
                      path: currentPath,
                      locale,
                      meta: { slug: proj.slug, title: `${proj.client} - ${proj.title}` },
                    })
                  }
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
              />
            )}

            {route.page === 'studio' && (
              <StudioPage
                locale={locale}
                onOpenBriefing={(type) => handleOpenBriefing(type)}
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

        <VideoLightbox modal={videoModal} locale={locale} onClose={() => setVideoModal(null)} />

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
