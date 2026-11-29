import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { Locale, ProjectItem, ProjectTypeOption, RouteView, VideoSource } from './types';
import { PROJECTS, SHOWREEL } from './data/kinelux';
import { buildHref, parseRoute, stripBasePath } from './lib/router';
import { applyRouteSeo } from './lib/seo';
import { trackEvent } from './lib/analytics';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { VideoLightbox, type ActiveVideoModal } from './components/VideoLightbox';
import { BriefingDrawer } from './components/BriefingDrawer';
import { HomePage } from './pages/HomePage';
import { WorkPage } from './pages/WorkPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { OriginalsPage } from './pages/OriginalsPage';
import { StudioPage } from './pages/StudioPage';
import { ContactPage } from './pages/ContactPage';
import { CareersPage } from './pages/CareersPage';

const AdminConsolePage = lazy(() => import('./pages/AdminConsolePage'));

const LOCALE_STORAGE_KEY = 'kinelux_locale_v1';

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'pt';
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

  const currentPath =
    typeof window !== 'undefined' ? stripBasePath(window.location.pathname) : '/';

  const navigate = useCallback(
    (targetPath: string) => {
      const nextRoute = parseRoute(targetPath, '');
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
          locale,
          meta: { slug: nextRoute.slug, title: proj ? `${proj.client} - ${proj.title}` : nextRoute.slug },
        });
      }
    },
    [locale],
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
      window.scrollTo({ top: 0, behavior: 'auto' });
      scrollDepthTracked.current.clear();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Apply dynamic SEO + JSON-LD and record page_view telemetry
  useEffect(() => {
    applyRouteSeo(route, locale);
    trackEvent('page_view', {
      path: currentPath,
      locale,
      meta: { page: route.page },
    });
  }, [route, locale, currentPath]);

  // Track scroll depth milestones (25, 50, 75, 90%)
  useEffect(() => {
    if (route.page === 'admin') return;
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.round((window.scrollY / docHeight) * 100);
      for (const milestone of [25, 50, 75, 90]) {
        if (pct >= milestone && !scrollDepthTracked.current.has(milestone)) {
          scrollDepthTracked.current.add(milestone);
          trackEvent('scroll_depth', {
            path: currentPath,
            locale,
            meta: { percent: milestone },
          });
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [route.page, currentPath, locale]);

  const handleLocaleChange = (next: Locale) => {
    setLocale(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    trackEvent('locale_change', {
      path: currentPath,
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
      navigate(`/projeto/${project.slug}`);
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

  // Hidden Admin Console route renders isolated without public navigation
  if (route.page === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[100svh] items-center justify-center bg-[#070709] font-mono text-xs uppercase tracking-[0.16em] text-[#B8B5AD]">
            Carregando console...
          </div>
        }
      >
        <AdminConsolePage onExit={() => navigate('/')} />
      </Suspense>
    );
  }

  const activeProject =
    route.page === 'project'
      ? (PROJECTS.find((p) => p.slug === route.slug) ?? PROJECTS[0]!)
      : null;

  return (
    <div className="min-h-[100svh] bg-[#070709] text-[#F5F3EE]">
      <Navbar
        locale={locale}
        onLocaleChange={handleLocaleChange}
        route={route}
        onNavigate={navigate}
        onOpenBriefing={() => handleOpenBriefing('commercial-3d')}
      />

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

      {route.page === 'project' && activeProject && (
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
      )}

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

      <Footer
        locale={locale}
        onNavigate={navigate}
        onOutbound={(label) =>
          trackEvent('outbound_click', { path: currentPath, locale, meta: { label } })
        }
      />

      <VideoLightbox
        modal={videoModal}
        locale={locale}
        onClose={() => setVideoModal(null)}
      />

      <BriefingDrawer
        open={briefingOpen}
        locale={locale}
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
  );
}
export default App;
