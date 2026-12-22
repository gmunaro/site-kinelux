import fs from 'node:fs';
import path from 'node:path';
import { filmMasterPath } from '../src/data/films.ts';
import { PROJECTS } from '../src/data/kinelux.ts';
import { ROUTE_SEO } from '../src/data/seoCopy.ts';

const distDir = path.resolve('dist');
const indexPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexPath)) {
  throw new Error('dist/index.html not found after vite build');
}

const baseHtml = fs.readFileSync(indexPath, 'utf8');
const siteOrigin = (process.env.SITE_ORIGIN || 'https://gmunaro.github.io/site-kinelux').replace(
  /\/+$/,
  '',
);

/** Path prefix the site is served from, matching Vite's `base`. */
const basePath = (process.env.VITE_BASE_PATH || '/').replace(/\/+$/, '');

const ROUTE_PATHS = {
  home: ['', 'en'],
  work: ['projetos', 'en/work'],
  originals: ['originais', 'en/originals'],
  studio: ['estudio', 'en/studio'],
  contact: ['contato', 'en/contact'],
  careers: ['carreiras', 'en/careers'],
  privacy: ['privacidade', 'en/privacy'],
};

const routePairs = [
  ...Object.entries(ROUTE_PATHS).map(([page, [pt, en]]) => ({ pt, en, ...ROUTE_SEO[page] })),
  ...PROJECTS.map((project) => {
    const title = `${project.client} - ${project.title} | Kinelux Studios`;
    return {
      pt: `projeto/${project.slug}`,
      en: `en/work/${project.slug}`,
      title: { pt: title, en: title },
      description: project.summary,
      image: project.thumbnail,
      priority: '0.8',
      project,
    };
  }),
];

const legacyRedirects = [
  ['quem-somos', 'estudio/'],
  ['about', 'en/studio/'],
  ['publicitario', 'projetos/'],
  ['reel', ''],
  ['copy-of-reel', ''],
  ['jobs', 'carreiras/'],
  ['join-us', 'en/careers/'],
  ['copy-of-phenomena', 'projeto/karcher-bot/'],
  ['copy-of-phenomena-1', 'projeto/dicas-bradesco/'],
  ['atevocechegar', 'projeto/subway-sub-insano/'],
  ['valda', 'projetos/'],
  ['bb', 'projeto/bb-tem-tem-tem/'],
  ['expo-23', 'projeto/expocine-23/'],
  ['expo-22', 'projetos/'],
  ['phenomena', 'projetos/'],
  ['scofflaw', 'projetos/'],
  ['criar', 'projetos/'],
  ['ravache', 'projetos/'],
  ['expressionismo', 'projetos/'],
  ['curso-vfx', 'estudio/'],
  ['cursocurta', 'originais/'],
];

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function fullUrl(rel) {
  return rel ? `${siteOrigin}/${rel.replace(/^\/+|\/+$/g, '')}/` : `${siteOrigin}/`;
}

const apiOrigin = (() => {
  const raw = process.env.VITE_ANALYTICS_API_URL || '';
  try {
    return raw ? new URL(raw).origin : '';
  } catch {
    return '';
  }
})();

const connectSources = [
  "'self'",
  'https://kinelux-analytics-api.openstrut-relato.workers.dev',
  'https://*.kinelux.com.br',
  ...(apiOrigin ? [apiOrigin] : []),
];
const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "frame-src 'self' https://player.vimeo.com https://www.youtube.com https://www.youtube-nocookie.com",
  `connect-src ${[...new Set(connectSources)].join(' ')}`,
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

const orgJsonLd = {
  '@context': 'https://schema.org',
  '@type': ['Organization', 'LocalBusiness'],
  name: 'Kinelux Studios',
  url: `${siteOrigin}/`,
  logo: `${siteOrigin}/media/brand/kinelux-logo-color.png`,
  image: `${siteOrigin}/media/projects/vimeo-1210631934.jpg`,
  email: 'contato@kinelux.com.br',
  foundingDate: '2016',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Rua Joaquim Antunes, 767 - Pinheiros',
    addressLocality: 'São Paulo',
    addressRegion: 'SP',
    addressCountry: 'BR',
  },
  sameAs: ['https://vimeo.com/kinelux', 'https://www.instagram.com/kinelux.studios/'],
};

function buildPageHtml({ lang, title, desc, image, pageUrl, ptUrl, enUrl, project, isHome }) {
  const imgUrl = `${siteOrigin}/${image}`;
  let html = baseHtml;
  html = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${lang}"`);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escapeHtml(desc)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"[^>]*>/i,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"[^>]*>/i,
    `<meta property="og:description" content="${escapeHtml(desc)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image"[^>]*>/i,
    `<meta property="og:image" content="${escapeHtml(imgUrl)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:type"[^>]*>/i,
    `<meta property="og:type" content="${project ? 'video.other' : 'website'}" />`,
  );

  let pageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description: desc,
    url: pageUrl,
    inLanguage: lang,
  };
  if (project) {
    const { video } = project;
    const isVideo = video.kind !== 'still-only';
    pageLd = {
      '@context': 'https://schema.org',
      '@type': isVideo ? 'VideoObject' : 'CreativeWork',
      name: `${project.client} - ${project.title}`,
      description: desc,
      thumbnailUrl: imgUrl,
      ...(isVideo
        ? { uploadDate: project.publishedAt || `${project.year}-01-01` }
        : { dateCreated: project.year }),
      url: pageUrl,
      creator: { '@type': 'Organization', name: 'Kinelux Studios' },
      ...(video.kind === 'vimeo'
        ? {
            embedUrl: `https://player.vimeo.com/video/${video.id}`,
            contentUrl: `https://vimeo.com/${video.id}`,
          }
        : {}),
      ...(video.kind === 'youtube'
        ? {
            embedUrl: `https://www.youtube-nocookie.com/embed/${video.id}`,
            contentUrl: `https://www.youtube.com/watch?v=${video.id}`,
          }
        : {}),
      ...(video.kind === 'own' ? { contentUrl: new URL(filmMasterPath(video), `${siteOrigin}/`).href } : {}),
    };
  }

  const isEn = lang === 'en';
  const keywords = isEn
    ? 'Kinelux Studios, VFX studio Brazil, CGI production São Paulo, 3D animation commercials, 3D packshots, post-production house Brazil, Dolby Atmos, cinema DCP'
    : 'Kinelux Studios, produtora de VFX São Paulo, estúdio CGI Brasil, animação 3D publicidade, packshot 3D, pós-produção audiovisual, Dolby Atmos, DCP cinema';

  // The opening still is the largest paint on the home page; fetch it before the script runs
  const heroPreload = isHome
    ? ['portrait', 'landscape']
        .map((orientation) => {
          const file = orientation === 'portrait' ? 'hero-tall.jpg' : 'hero-wide.jpg';
          return `<link rel="preload" as="image" href="${basePath}/media/loops/${file}" media="(orientation: ${orientation})" fetchpriority="high" />`;
        })
        .join('\n    ')
    : '';

  const seoExtras = `
    ${heroPreload}
    <meta http-equiv="Content-Security-Policy" content="${escapeHtml(CSP_POLICY)}" />
    <meta name="keywords" content="${escapeHtml(keywords)}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta property="og:locale" content="${isEn ? 'en_US' : 'pt_BR'}" />
    <meta property="og:locale:alternate" content="${isEn ? 'pt_BR' : 'en_US'}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(desc)}" />
    <meta name="twitter:image" content="${escapeHtml(imgUrl)}" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
    <link rel="alternate" hreflang="pt-BR" href="${escapeHtml(ptUrl)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(ptUrl)}" />
    <script id="kinelux-org-ld" type="application/ld+json">${JSON.stringify(orgJsonLd)}</script>
    <script id="kinelux-page-ld" type="application/ld+json">${JSON.stringify(pageLd)}</script>
  `;

  html = html.replace('</head>', `${seoExtras}\n  </head>`);
  // Static semantic fallback inside #root for non-JS crawlers (replaced immediately when React mounts)
  const navHtml = isEn
    ? `<a href="${escapeHtml(ptUrl)}">PT-BR</a> · <a href="${escapeHtml(enUrl)}">EN</a> · <a href="${escapeHtml(fullUrl('en/work'))}">Work</a> · <a href="${escapeHtml(fullUrl('en/studio'))}">Studio</a> · <a href="${escapeHtml(fullUrl('en/contact'))}">Contact</a>`
    : `<a href="${escapeHtml(ptUrl)}">PT-BR</a> · <a href="${escapeHtml(enUrl)}">EN</a> · <a href="${escapeHtml(fullUrl('projetos'))}">Projetos</a> · <a href="${escapeHtml(fullUrl('estudio'))}">Estúdio</a> · <a href="${escapeHtml(fullUrl('contato'))}">Contato</a>`;
  const semanticFallback = `<div id="root"><main style="padding:32px;max-width:960px;margin:0 auto;font-family:sans-serif"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(desc)}</p><nav>${navHtml}</nav></main></div>`;
  return html.replace('<div id="root"></div>', semanticFallback);
}

const sitemapUrls = [];

for (const pair of routePairs) {
  const ptUrl = fullUrl(pair.pt);
  const enUrl = fullUrl(pair.en);

  const ptHtml = buildPageHtml({
    lang: 'pt-BR',
    title: pair.title.pt,
    desc: pair.description.pt,
    image: pair.image,
    pageUrl: ptUrl,
    ptUrl,
    enUrl,
    project: pair.project,
    isHome: !pair.pt,
  });

  if (!pair.pt) {
    fs.writeFileSync(indexPath, ptHtml);
  } else {
    const dir = path.join(distDir, pair.pt);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), ptHtml);
  }

  const enHtml = buildPageHtml({
    lang: 'en',
    title: pair.title.en,
    desc: pair.description.en,
    image: pair.image,
    pageUrl: enUrl,
    ptUrl,
    enUrl,
    project: pair.project,
    isHome: !pair.pt,
  });
  const enDir = path.join(distDir, pair.en);
  fs.mkdirSync(enDir, { recursive: true });
  fs.writeFileSync(path.join(enDir, 'index.html'), enHtml);

  sitemapUrls.push({ loc: ptUrl, ptUrl, enUrl, priority: pair.priority });
  sitemapUrls.push({ loc: enUrl, ptUrl, enUrl, priority: pair.priority });
}

// Legacy Wix URL redirect shells (meta refresh + canonical so link equity transfers cleanly even on GitHub Pages)
for (const [legacy, target] of legacyRedirects) {
  const targetUrl = fullUrl(target);
  const dir = path.join(distDir, legacy);
  fs.mkdirSync(dir, { recursive: true });
  const redirectHtml = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="robots" content="noindex, follow" />
    <meta http-equiv="refresh" content="0; url=${escapeHtml(targetUrl)}" />
    <link rel="canonical" href="${escapeHtml(targetUrl)}" />
    <title>Redirecionando | Kinelux Studios</title>
  </head>
  <body style="background:#070709;color:#F5F3EE;font-family:sans-serif;padding:32px">
    <p>Redirecionando para <a href="${escapeHtml(targetUrl)}" style="color:#F7A828">${escapeHtml(targetUrl)}</a>...</p>
    <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
  </body>
</html>`;
  fs.writeFileSync(path.join(dir, 'index.html'), redirectHtml);
}

// Hidden admin route shell with explicit noindex + CSP
const adminDir = path.join(distDir, 'ops-console');
fs.mkdirSync(adminDir, { recursive: true });
const adminHtml = baseHtml
  .replace(/<title>[\s\S]*?<\/title>/i, '<title>Kinelux Ops Console</title>')
  .replace(
    '</head>',
    `  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(CSP_POLICY)}" />\n  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />\n  </head>`,
  );
fs.writeFileSync(path.join(adminDir, 'index.html'), adminHtml);

// Hidden Creative Direction Lab route shell with explicit noindex + CSP
const labDir = path.join(distDir, 'lab');
fs.mkdirSync(labDir, { recursive: true });
const labHtml = baseHtml
  .replace(/<title>[\s\S]*?<\/title>/i, '<title>Kinelux · Direction Lab v1</title>')
  .replace(
    '</head>',
    `  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(CSP_POLICY)}" />\n  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />\n  </head>`,
  );
fs.writeFileSync(path.join(labDir, 'index.html'), labHtml);

// 404.html with explicit noindex + CSP (never pretends to be the Home canonical)
const notFoundHtml = baseHtml
  .replace(/<title>[\s\S]*?<\/title>/i, '<title>Página não encontrada | Kinelux Studios</title>')
  .replace(
    '</head>',
    `  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(CSP_POLICY)}" />\n  <meta name="robots" content="noindex, nofollow" />\n  </head>`,
  );
fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml);
fs.writeFileSync(path.join(distDir, '.nojekyll'), '');

// Cloudflare Pages / Netlify 301 rules for future custom domain cutover
const redirectsFile = legacyRedirects
  .map(([legacy, target]) => `/${legacy} /${target} 301`)
  .join('\n');
fs.writeFileSync(path.join(distDir, '_redirects'), `${redirectsFile}\n`);

// robots.txt blocking hidden admin console (both root and subpath installs)
const originPath = new URL(`${siteOrigin}/`).pathname.replace(/\/+$/, '');
const subpathRules = originPath
  ? `Disallow: ${originPath}/ops-console\nDisallow: ${originPath}/__studio-ops\nDisallow: ${originPath}/lab\n`
  : '';
const robotsTxt = `User-agent: *
Allow: /
Disallow: /ops-console
Disallow: /__studio-ops
Disallow: /lab
${subpathRules}
Sitemap: ${siteOrigin}/sitemap.xml
`;
fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt);

// Bilingual sitemap.xml with xhtml:link hreflang alternates (omits synthetic build-date lastmod)
const urlEntries = sitemapUrls
  .map(
    (entry) => `  <url>
    <loc>${entry.loc}</loc>
    <xhtml:link rel="alternate" hreflang="pt-BR" href="${entry.ptUrl}" />
    <xhtml:link rel="alternate" hreflang="en" href="${entry.enUrl}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${entry.ptUrl}" />
    <priority>${entry.priority}</priority>
  </url>`,
  )
  .join('\n');

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlEntries}
</urlset>
`;
fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml);

console.log(
  `Postbuild SEO complete: ${sitemapUrls.length} bilingual prerendered routes (PT+EN with hreflang & JSON-LD), ${legacyRedirects.length} legacy Wix redirect shells + _redirects 301, ops-console (noindex), 404.html (noindex), robots.txt and sitemap.xml.`,
);
