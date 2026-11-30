import type { Locale, ProjectItem, RouteView } from '../types';
import { PROJECTS, SHOWREEL, SOCIAL_LINKS } from '../data/kinelux';
import { STUDIO_EMAIL } from './briefing';
import { assetUrl } from './assets';
import { buildHref, localizePath } from './router';

export const SEO_KEYWORDS = {
  pt: [
    'Kinelux Studios',
    'produtora de VFX São Paulo',
    'estúdio de pós-produção',
    'CGI publicidade',
    'animação 3D comercial',
    'packshot 3D',
    'efeitos visuais cinema e TV',
    'supervisão de VFX',
    'simulação 3D fluidos partículas',
    'mixagem Dolby Atmos São Paulo',
    'geração de DCP cinema',
    'finalização audiovisual Pinheiros',
  ],
  en: [
    'Kinelux Studios',
    'VFX studio Brazil',
    'CGI production São Paulo',
    '3D animation commercials',
    '3D packshots',
    'post-production house Brazil',
    'on-set VFX supervision',
    'Dolby Atmos mixing Brazil',
    'cinema DCP mastering',
    'visual effects advertising film TV',
  ],
} as const;

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, extra?: Record<string, string>): void {
  if (typeof document === 'undefined') return;
  const selector = extra?.hreflang
    ? `link[rel="${rel}"][hreflang="${extra.hreflang}"]`
    : `link[rel="${rel}"]`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        el.setAttribute(k, v);
      }
    }
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(id: string, data: Record<string, unknown>): void {
  if (typeof document === 'undefined') return;
  let script = document.head.querySelector<HTMLScriptElement>(`script#${id}`);
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function buildAbsoluteUrl(pathOrRelative: string, origin?: string): string {
  const resolvedOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://kinelux.com.br');
  return new URL(pathOrRelative, resolvedOrigin).toString();
}

export function buildCanonicalUrl(route: RouteView, locale: Locale, origin?: string): string {
  const localized = localizePath(route, locale);
  const withBase = buildHref(localized);
  const withTrailingSlash = withBase.endsWith('/') ? withBase : `${withBase}/`;
  return buildAbsoluteUrl(withTrailingSlash, origin);
}

export function buildOrganizationJsonLd(origin?: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'LocalBusiness'],
    name: 'Kinelux Studios',
    url: buildCanonicalUrl({ page: 'home' }, 'pt', origin),
    logo: buildAbsoluteUrl(assetUrl('media/brand/kinelux-logo-color.png'), origin),
    image: buildAbsoluteUrl(assetUrl(SHOWREEL.thumbnail), origin),
    email: STUDIO_EMAIL,
    foundingDate: '2016',
    description:
      'Estúdio de VFX, CGI, animação 3D, packshots e pós-produção em São Paulo para publicidade, TV e cinema, com mixagem Dolby Atmos e geração de DCP.',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Rua Joaquim Antunes, 767 - Pinheiros',
      addressLocality: 'São Paulo',
      addressRegion: 'SP',
      addressCountry: 'BR',
    },
    areaServed: ['BR', 'US', 'EU'],
    knowsAbout: [
      'Visual Effects (VFX)',
      'Computer-Generated Imagery (CGI)',
      '3D Animation',
      '3D Commercial Packshots',
      'Post-Production',
      'Dolby Atmos Sound Mixing',
      'DCP Mastering',
    ],
    sameAs: [SOCIAL_LINKS.vimeo, SOCIAL_LINKS.instagram],
  };
}

export function buildProjectJsonLd(
  project: ProjectItem,
  locale: Locale,
  pageUrl: string,
  origin?: string,
): Record<string, unknown> {
  const thumb = buildAbsoluteUrl(assetUrl(project.thumbnail), origin);
  const isVideo = project.video.kind !== 'still-only';
  const base: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': isVideo ? 'VideoObject' : 'CreativeWork',
    name: `${project.client} - ${project.title}`,
    description: project.summary[locale],
    thumbnailUrl: thumb,
    ...(isVideo
      ? { uploadDate: project.publishedAt ?? `${project.year}-01-01` }
      : { dateCreated: project.year }),
    url: pageUrl,
    creator: {
      '@type': 'Organization',
      name: 'Kinelux Studios',
    },
    keywords: project.disciplines.map((d) => d[locale]).join(', '),
  };

  if (project.video.kind === 'vimeo') {
    base.embedUrl = `https://player.vimeo.com/video/${project.video.id}`;
    base.contentUrl = `https://vimeo.com/${project.video.id}`;
  } else if (project.video.kind === 'youtube') {
    base.embedUrl = `https://www.youtube.com/embed/${project.video.id}`;
    base.contentUrl = `https://www.youtube.com/watch?v=${project.video.id}`;
  }
  return base;
}

function removeHeadSelectors(selectors: string[]): void {
  if (typeof document === 'undefined') return;
  for (const sel of selectors) {
    document.head.querySelectorAll(sel).forEach((el) => el.remove());
  }
}

export function applyRouteSeo(route: RouteView, locale: Locale): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const isPt = locale === 'pt';
  document.documentElement.lang = isPt ? 'pt-BR' : 'en';

  const origin = window.location.origin;

  if (route.page === 'admin' || route.page === 'lab') {
    document.title =
      route.page === 'admin' ? 'Kinelux Ops Console' : 'Kinelux · Direction Lab v1';
    upsertMeta('name', 'robots', 'noindex, nofollow, noarchive, nosnippet');
    upsertMeta(
      'name',
      'description',
      route.page === 'admin'
        ? 'Restricted console.'
        : 'Laboratório interativo de direção artística e protótipos WebGPU da Kinelux Studios.',
    );
    removeHeadSelectors([
      'link[rel="canonical"]',
      'link[rel="alternate"][hreflang]',
      'script#kinelux-page-ld',
    ]);
    return;
  }

  const projectMatch =
    route.page === 'project' ? PROJECTS.find((p) => p.slug === route.slug) : undefined;

  if (route.page === 'not-found' || (route.page === 'project' && !projectMatch)) {
    document.title = isPt ? 'Página não encontrada | Kinelux Studios' : 'Page Not Found | Kinelux Studios';
    upsertMeta('name', 'robots', 'noindex, nofollow');
    removeHeadSelectors([
      'link[rel="canonical"]',
      'link[rel="alternate"][hreflang]',
      'script#kinelux-page-ld',
    ]);
    return;
  }

  const canonicalUrl = buildCanonicalUrl(route, locale, origin);
  const ptAltUrl = buildCanonicalUrl(route, 'pt', origin);
  const enAltUrl = buildCanonicalUrl(route, 'en', origin);

  upsertMeta(
    'name',
    'robots',
    'index, follow, max-image-preview:large, max-video-preview:-1, max-snippet:-1',
  );
  upsertMeta('name', 'keywords', SEO_KEYWORDS[locale].join(', '));
  upsertLink('canonical', canonicalUrl);
  upsertLink('alternate', ptAltUrl, { hreflang: 'pt-BR' });
  upsertLink('alternate', enAltUrl, { hreflang: 'en' });
  upsertLink('alternate', ptAltUrl, { hreflang: 'x-default' });

  let title = isPt
    ? 'Kinelux Studios | VFX, CGI, 3D e Pós-Produção em São Paulo'
    : 'Kinelux Studios | VFX, CGI, 3D & Post-Production Studio';
  let description = isPt
    ? 'Estúdio de VFX, CGI, animação 3D, packshots e pós-produção em São Paulo com 10 anos de mercado para publicidade, TV e cinema. HBO, Dolby, Shell, Jeep, Banco do Brasil e Bradesco.'
    : 'VFX, CGI, 3D animation, packshots and post-production studio in São Paulo with 10 years crafting imagery for commercials, TV and film.';
  let ogImage = buildAbsoluteUrl(assetUrl(SHOWREEL.thumbnail), origin);
  let projectJsonLd: Record<string, unknown> | null = null;

  if (route.page === 'work') {
    title = isPt
      ? 'Projetos & Portfólio VFX/CGI | Kinelux Studios'
      : 'Selected Work & VFX/CGI Portfolio | Kinelux Studios';
    description = isPt
      ? 'Catálogo de filmes publicitários, simulações 3D, packshots CGI e produções originais da Kinelux Studios para Shell, Jeep, HBO, Bauducco, Uber e Banco do Brasil.'
      : 'Commercial campaigns, 3D simulations, CGI packshots and original films by Kinelux Studios for Shell, Jeep, HBO, Bauducco and Uber.';
  } else if (route.page === 'originals') {
    title = isPt
      ? 'Originais In-House & Cinema | Kinelux Studios'
      : 'In-House Originals & Film | Kinelux Studios';
    description = isPt
      ? 'Curtas-metragens e produções autorais da Kinelux Studios: MUJIRA, Helga, Isabel e Pietro (Dolby Atmos).'
      : 'Original shorts and studio films by Kinelux Studios: MUJIRA, Helga, Isabel and Pietro (Dolby Atmos).';
  } else if (route.page === 'studio') {
    title = isPt
      ? 'O Estúdio | 10 Anos de VFX, 3D e Pós-Produção | Kinelux Studios'
      : 'About the Studio | 10 Years of VFX, 3D & Post | Kinelux Studios';
    description = isPt
      ? 'Conheça a história, liderança e pipeline da Kinelux Studios em Pinheiros, São Paulo. De documentários no History Channel a VFX e Dolby Atmos.'
      : 'Meet the history, leadership and pipeline of Kinelux Studios in Pinheiros, São Paulo. From History Channel documentaries to VFX and Dolby Atmos.';
  } else if (route.page === 'contact') {
    title = isPt
      ? 'Contato & Orçamento de VFX / 3D | Kinelux Studios'
      : 'Contact & Project Brief | Kinelux Studios';
    description = isPt
      ? 'Envie seu roteiro ou mini-briefing em 30 segundos para a produção executiva da Kinelux Studios em São Paulo.'
      : 'Send your script or 30-second project brief to Kinelux Studios executive production in São Paulo.';
  } else if (route.page === 'careers') {
    title = isPt
      ? 'Carreiras & Banco de Talentos 3D/VFX | Kinelux Studios'
      : 'Careers & 3D/VFX Talent Roster | Kinelux Studios';
    description = isPt
      ? 'Envie seu reel de composição VFX, animação 3D, modelagem, simulação FX, edição ou color grading para trabalhar com a Kinelux Studios.'
      : 'Submit your VFX compositing, 3D animation, modeling, FX simulation, editing or grading reel to join Kinelux Studios roster.';
  } else if (route.page === 'privacy') {
    title = isPt ? 'Privacidade & LGPD | Kinelux Studios' : 'Privacy Policy | Kinelux Studios';
    description = isPt
      ? 'Política de privacidade e telemetria própria da Kinelux Studios conforme a LGPD.'
      : 'Privacy and first-party analytics policy for Kinelux Studios.';
  } else if (route.page === 'project' && projectMatch) {
    title = `${projectMatch.client} - ${projectMatch.title} | Kinelux Studios`;
    description = projectMatch.summary[locale];
    ogImage = buildAbsoluteUrl(assetUrl(projectMatch.thumbnail), origin);
    projectJsonLd = buildProjectJsonLd(projectMatch, locale, canonicalUrl, origin);
  }

  const pageJsonLd: Record<string, unknown> = projectJsonLd ?? {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: canonicalUrl,
    inLanguage: isPt ? 'pt-BR' : 'en',
  };

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImage);
  upsertMeta('property', 'og:type', route.page === 'project' ? 'video.other' : 'website');
  upsertMeta('property', 'og:locale', isPt ? 'pt_BR' : 'en_US');
  upsertMeta('property', 'og:locale:alternate', isPt ? 'en_US' : 'pt_BR');
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', ogImage);

  upsertJsonLd('kinelux-org-ld', buildOrganizationJsonLd(origin));
  upsertJsonLd('kinelux-page-ld', pageJsonLd);
}
