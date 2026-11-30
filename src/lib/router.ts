import type { Locale, RouteView } from '../types';

export const HIDDEN_ADMIN_PATH = '/ops-console';
export const CREATIVE_LAB_PATH = '/lab';

export const LEGACY_REDIRECTS: Record<string, string> = {
  '/quem-somos': '/estudio',
  '/about': '/en/studio',
  '/publicitario': '/projetos',
  '/reel': '/',
  '/copy-of-reel': '/',
  '/jobs': '/carreiras',
  '/join-us': '/en/careers',
  '/copy-of-phenomena': '/projeto/karcher-bot',
  '/copy-of-phenomena-1': '/projeto/dicas-bradesco',
  '/atevocechegar': '/projeto/subway-sub-insano',
  '/valda': '/projetos',
  '/bb': '/projeto/bb-tem-tem-tem',
  '/expo-23': '/projeto/expocine-23',
  '/expo-22': '/projetos',
  '/phenomena': '/projetos',
  '/scofflaw': '/projetos',
  '/criar': '/projetos',
  '/ravache': '/projetos',
  '/expressionismo': '/projetos',
  '/curso-vfx': '/estudio',
  '/cursocurta': '/originais',
};

export function getBasePath(): string {
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/' || base === './') return '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

export function stripBasePath(pathname: string, basePath = getBasePath()): string {
  let path = pathname || '/';
  if (basePath && path.startsWith(basePath)) {
    path = path.slice(basePath.length) || '/';
  }
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  return path;
}

export function buildHref(routePath: string, basePath = getBasePath()): string {
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  if (normalized === '/') {
    return `${basePath}/`;
  }
  const withSlash = normalized.endsWith('/') ? normalized : `${normalized}/`;
  return `${basePath}${withSlash}`;
}

export function detectLocaleFromPath(pathname: string, basePath = getBasePath()): Locale | null {
  const clean = stripBasePath(pathname, basePath);
  if (clean === HIDDEN_ADMIN_PATH || clean === '/__studio-ops' || clean === CREATIVE_LAB_PATH) {
    return null;
  }
  if (clean === '/en' || clean.startsWith('/en/')) return 'en';
  if (
    clean === '/' ||
    clean === '/projetos' ||
    clean.startsWith('/projeto/') ||
    clean === '/originais' ||
    clean === '/estudio' ||
    clean === '/contato' ||
    clean === '/carreiras' ||
    clean === '/privacidade'
  ) {
    return 'pt';
  }
  return null;
}

export function resolveLegacyRedirect(pathname: string, basePath = getBasePath()): string | null {
  const raw = stripBasePath(pathname, basePath).toLowerCase();
  return LEGACY_REDIRECTS[raw] ?? null;
}

export function localizePath(route: RouteView, targetLocale: Locale): string {
  const en = targetLocale === 'en';
  switch (route.page) {
    case 'home':
      return en ? '/en' : '/';
    case 'work':
      return en ? '/en/work' : '/projetos';
    case 'project':
      return en ? `/en/work/${route.slug}` : `/projeto/${route.slug}`;
    case 'originals':
      return en ? '/en/originals' : '/originais';
    case 'studio':
      return en ? '/en/studio' : '/estudio';
    case 'contact':
      return en ? '/en/contact' : '/contato';
    case 'careers':
      return en ? '/en/careers' : '/carreiras';
    case 'privacy':
      return en ? '/en/privacy' : '/privacidade';
    case 'admin':
      return HIDDEN_ADMIN_PATH;
    case 'lab':
      return CREATIVE_LAB_PATH;
    case 'not-found':
      return en ? '/en' : '/';
  }
}

export function parseRoute(pathname: string, basePath = getBasePath()): RouteView {
  const raw = stripBasePath(pathname, basePath);
  const redirected = LEGACY_REDIRECTS[raw.toLowerCase()] ?? raw;

  if (redirected === HIDDEN_ADMIN_PATH || redirected === '/__studio-ops') {
    return { page: 'admin' };
  }
  if (redirected === CREATIVE_LAB_PATH || redirected === '/direction-lab') {
    return { page: 'lab' };
  }

  // Strip optional /en prefix for unified route matching
  const withoutLang =
    redirected === '/en'
      ? '/'
      : redirected.startsWith('/en/')
        ? redirected.slice(3) || '/'
        : redirected;

  if (withoutLang === '/' || withoutLang === '') {
    return { page: 'home' };
  }
  if (withoutLang === '/projetos' || withoutLang === '/work') {
    return { page: 'work' };
  }
  if (withoutLang === '/originais' || withoutLang === '/originals' || withoutLang === '/inhouse') {
    return { page: 'originals' };
  }
  if (withoutLang === '/estudio' || withoutLang === '/studio') {
    return { page: 'studio' };
  }
  if (withoutLang === '/contato' || withoutLang === '/contact') {
    return { page: 'contact' };
  }
  if (withoutLang === '/carreiras' || withoutLang === '/careers') {
    return { page: 'careers' };
  }
  if (withoutLang === '/privacidade' || withoutLang === '/privacy') {
    return { page: 'privacy' };
  }
  if (withoutLang.startsWith('/projeto/') || withoutLang.startsWith('/work/')) {
    const slug = withoutLang.replace(/^\/(?:projeto|work)\//, '').trim();
    if (slug && !slug.includes('/')) {
      return { page: 'project', slug };
    }
  }

  return { page: 'not-found', requestedPath: raw };
}
