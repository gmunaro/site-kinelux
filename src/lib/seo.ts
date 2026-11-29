import type { Locale, ProjectItem, RouteView } from '../types';
import { PROJECTS, SHOWREEL, SOCIAL_LINKS } from '../data/kinelux';
import { STUDIO_EMAIL } from './briefing';
import { assetUrl } from './assets';

export const SEO_KEYWORDS = {
  pt: [
    'Kinelux Studios',
    'produtora de VFX Sao Paulo',
    'estudio de pos-producao',
    'CGI publicidade',
    'animacao 3D comercial',
    'packshot 3D',
    'efeitos visuais cinema e TV',
    'supervisao de VFX',
    'simulacao 3D fluidos particulas',
    'mixagem Dolby Atmos Sao Paulo',
    'geracao de DCP cinema',
    'finalizacao audiovisual Pinheiros',
  ],
  en: [
    'Kinelux Studios',
    'VFX studio Brazil',
    'CGI production Sao Paulo',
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

function buildAbsoluteUrl(relativeOrPath: string): string {
  if (typeof window === 'undefined') return relativeOrPath;
  return new URL(relativeOrPath, window.location.origin).toString();
}

export function buildOrganizationJsonLd(origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'LocalBusiness'],
    name: 'Kinelux Studios',
    url: origin,
    logo: `${origin}/media/brand/kinelux-logo-color.png`,
    image: `${origin}/media/projects/vimeo-1210631934.jpg`,
    email: STUDIO_EMAIL,
    foundingDate: '2016',
    description:
      'Estudio de VFX, CGI, animacao 3D, packshots e pos-producao em Sao Paulo para publicidade, TV e cinema, com mixagem Dolby Atmos e geracao de DCP.',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Rua Joaquim Antunes, 767 - Pinheiros',
      addressLocality: 'Sao Paulo',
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
    sameAs: [SOCIAL_LINKS.vimeo, SOCIAL_LINKS.instagram, SOCIAL_LINKS.linkedin],
  };
}

export function buildProjectJsonLd(
  project: ProjectItem,
  locale: Locale,
  pageUrl: string,
  origin: string,
): Record<string, unknown> {
  const thumb = `${origin}/${project.thumbnail.replace(/^\/+/, '')}`;
  const base: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': project.video.kind === 'still-only' ? 'CreativeWork' : 'VideoObject',
    name: `${project.client} - ${project.title}`,
    description: project.summary[locale],
    thumbnailUrl: thumb,
    uploadDate: `${project.year}-01-01`,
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

export function applyRouteSeo(route: RouteView, locale: Locale): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const isPt = locale === 'pt';
  document.documentElement.lang = isPt ? 'pt-BR' : 'en';

  const currentUrl = window.location.href.split('#')[0] ?? window.location.href;
  const origin = window.location.origin;

  if (route.page === 'admin') {
    document.title = 'Kinelux Ops Console';
    upsertMeta('name', 'robots', 'noindex, nofollow, noarchive, nosnippet');
    upsertMeta('name', 'description', 'Restricted console.');
    return;
  }

  upsertMeta(
    'name',
    'robots',
    'index, follow, max-image-preview:large, max-video-preview:-1, max-snippet:-1',
  );
  upsertMeta('name', 'keywords', SEO_KEYWORDS[locale].join(', '));
  upsertLink('canonical', currentUrl);

  let title = isPt
    ? 'Kinelux Studios | VFX, CGI, 3D e Pos-Producao em Sao Paulo'
    : 'Kinelux Studios | VFX, CGI, 3D & Post-Production Studio';
  let description = isPt
    ? 'Estudio de VFX, CGI, animacao 3D, packshots e pos-producao em Sao Paulo com 10 anos de mercado para publicidade, TV e cinema. HBO, Dolby, Shell, Jeep, Banco do Brasil e Bradesco.'
    : 'VFX, CGI, 3D animation, packshots and post-production studio in Sao Paulo with 10 years crafting imagery for commercials, TV and film.';
  let ogImage = buildAbsoluteUrl(assetUrl(SHOWREEL.thumbnail));
  let pageJsonLd: Record<string, unknown> = buildOrganizationJsonLd(origin);

  if (route.page === 'work') {
    title = isPt
      ? 'Projetos & Portfolio VFX/CGI | Kinelux Studios'
      : 'Selected Work & VFX/CGI Portfolio | Kinelux Studios';
    description = isPt
      ? 'Catalogo de filmes publicitarios, simulacoes 3D, packshots CGI e producoes originais da Kinelux Studios para Shell, Jeep, HBO, Bauducco, Uber e Banco do Brasil.'
      : 'Commercial campaigns, 3D simulations, CGI packshots and original films by Kinelux Studios for Shell, Jeep, HBO, Bauducco and Uber.';
  } else if (route.page === 'originals') {
    title = isPt
      ? 'Originais In-House & Cinema | Kinelux Studios'
      : 'In-House Originals & Film | Kinelux Studios';
    description = isPt
      ? 'Curtas-metragens e producoes autorais da Kinelux Studios: MUJIRA, Helga, Isabel e Pietro (Dolby Atmos).'
      : 'Original shorts and studio films by Kinelux Studios: MUJIRA, Helga, Isabel and Pietro (Dolby Atmos).';
  } else if (route.page === 'studio') {
    title = isPt
      ? 'O Estudio | 10 Anos de VFX, 3D e Pos-Producao | Kinelux Studios'
      : 'About the Studio | 10 Years of VFX, 3D & Post | Kinelux Studios';
    description = isPt
      ? 'Conheca a historia, lideranca e pipeline da Kinelux Studios em Pinheiros, Sao Paulo. De documentarios no History Channel a VFX e Dolby Atmos.'
      : 'Meet the history, leadership and pipeline of Kinelux Studios in Pinheiros, Sao Paulo. From History Channel documentaries to VFX and Dolby Atmos.';
  } else if (route.page === 'contact') {
    title = isPt
      ? 'Contato & Orcamento de VFX / 3D | Kinelux Studios'
      : 'Contact & Project Brief | Kinelux Studios';
    description = isPt
      ? 'Envie seu roteiro ou mini-briefing em 30 segundos para a producao executiva da Kinelux Studios em Sao Paulo.'
      : 'Send your script or 30-second project brief to Kinelux Studios executive production in Sao Paulo.';
  } else if (route.page === 'careers') {
    title = isPt
      ? 'Carreiras & Banco de Talentos 3D/VFX | Kinelux Studios'
      : 'Careers & 3D/VFX Talent Roster | Kinelux Studios';
    description = isPt
      ? 'Envie seu reel de composicao VFX, animacao 3D, modelagem, simulacao FX, edicao ou color grading para trabalhar com a Kinelux Studios.'
      : 'Submit your VFX compositing, 3D animation, modeling, FX simulation, editing or grading reel to join Kinelux Studios roster.';
  } else if (route.page === 'project') {
    const project = PROJECTS.find((p) => p.slug === route.slug);
    if (project) {
      title = `${project.client} - ${project.title} | Kinelux Studios`;
      description = project.summary[locale];
      ogImage = buildAbsoluteUrl(assetUrl(project.thumbnail));
      pageJsonLd = buildProjectJsonLd(project, locale, currentUrl, origin);
    }
  }

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', currentUrl);
  upsertMeta('property', 'og:image', ogImage);
  upsertMeta('property', 'og:type', route.page === 'project' ? 'video.other' : 'website');
  upsertMeta('property', 'og:locale', isPt ? 'pt_BR' : 'en_US');
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', ogImage);

  upsertJsonLd('kinelux-org-ld', buildOrganizationJsonLd(origin));
  upsertJsonLd('kinelux-page-ld', pageJsonLd);
}
