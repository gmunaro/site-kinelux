import type { RouteView } from '../types';

const LEGACY_REDIRECTS: Record<string, string> = {
  '/quem-somos': '/estudio',
  '/about': '/estudio',
  '/publicitario': '/projetos',
  '/reel': '/',
  '/copy-of-reel': '/',
  '/contato': '/contato',
  '/contact': '/contato',
  '/jobs': '/carreiras',
  '/join-us': '/carreiras',
  '/copy-of-phenomena': '/projeto/karcher-bot',
  '/copy-of-phenomena-1': '/projeto/dicas-bradesco',
  '/atevocechegar': '/projeto/subway-sub-insano',
  '/bb': '/projeto/bb-tem-tem-tem',
  '/expo-23': '/projeto/expocine-23',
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
  return `${basePath}${normalized}` || '/';
}

export const HIDDEN_ADMIN_PATH = '/ops-console';

export function parseRoute(pathname: string, basePath = getBasePath()): RouteView {
  const raw = stripBasePath(pathname, basePath);
  const path = LEGACY_REDIRECTS[raw.toLowerCase()] ?? raw;

  if (path === HIDDEN_ADMIN_PATH || path === '/__studio-ops') {
    return { page: 'admin' };
  }
  if (path === '/' || path === '') {
    return { page: 'home' };
  }
  if (path === '/projetos' || path === '/work') {
    return { page: 'work' };
  }
  if (path === '/originais' || path === '/originals' || path === '/inhouse') {
    return { page: 'originals' };
  }
  if (path === '/estudio' || path === '/studio') {
    return { page: 'studio' };
  }
  if (path === '/contato' || path === '/contact') {
    return { page: 'contact' };
  }
  if (path === '/carreiras' || path === '/careers') {
    return { page: 'careers' };
  }
  if (path.startsWith('/projeto/') || path.startsWith('/work/')) {
    const slug = path.replace(/^\/(?:projeto|work)\//, '').trim();
    if (slug) {
      return { page: 'project', slug };
    }
  }

  return { page: 'home' };
}
