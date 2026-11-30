import fs from 'node:fs';
import path from 'node:path';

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

const routePairs = [
  {
    pt: '',
    en: 'en',
    ptTitle: 'Kinelux Studios | VFX, CGI, 3D e Pós-Produção em São Paulo',
    enTitle: 'Kinelux Studios | VFX, CGI, 3D & Post-Production Studio',
    ptDesc:
      'Estúdio de VFX, CGI, animação 3D, packshots e pós-produção em São Paulo com 10 anos de mercado para publicidade, TV e cinema. HBO, Dolby, Shell, Jeep, Banco do Brasil e Bradesco.',
    enDesc:
      'VFX, CGI, 3D animation, packshots and full post-production studio in São Paulo with 10 years crafting imagery for commercials, TV and film.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '1.0',
  },
  {
    pt: 'projetos',
    en: 'en/work',
    ptTitle: 'Projetos & Portfólio VFX/CGI | Kinelux Studios',
    enTitle: 'Selected Work & VFX/CGI Portfolio | Kinelux Studios',
    ptDesc:
      'Catálogo de filmes publicitários, simulações 3D, packshots CGI e produções originais da Kinelux Studios para Shell, Jeep, HBO, Bauducco, Uber e Banco do Brasil.',
    enDesc:
      'Commercial campaigns, 3D simulations, CGI packshots and original films by Kinelux Studios for Shell, Jeep, HBO, Bauducco and Uber.',
    image: 'media/projects/vimeo-1144668042.jpg',
    priority: '0.9',
  },
  {
    pt: 'originais',
    en: 'en/originals',
    ptTitle: 'Originais In-House & Cinema | Kinelux Studios',
    enTitle: 'In-House Originals & Film | Kinelux Studios',
    ptDesc:
      'Curtas-metragens e produções autorais da Kinelux Studios: MUJIRA, Helga, Isabel e Pietro (Dolby Atmos).',
    enDesc:
      'Original shorts and studio films by Kinelux Studios: MUJIRA, Helga, Isabel and Pietro (Dolby Atmos).',
    image: 'media/projects/vimeo-1249460549.jpg',
    priority: '0.8',
  },
  {
    pt: 'estudio',
    en: 'en/studio',
    ptTitle: 'O Estúdio | 10 Anos de VFX, 3D e Pós-Produção | Kinelux Studios',
    enTitle: 'About the Studio | 10 Years of VFX, 3D & Post | Kinelux Studios',
    ptDesc:
      'Conheça a história, liderança e pipeline da Kinelux Studios em Pinheiros, São Paulo. De documentários no History Channel a VFX e Dolby Atmos.',
    enDesc:
      'Meet the history, leadership and pipeline of Kinelux Studios in Pinheiros, São Paulo. From History Channel documentaries to VFX and Dolby Atmos.',
    image: 'media/team/studio-bts.jpg',
    priority: '0.8',
  },
  {
    pt: 'contato',
    en: 'en/contact',
    ptTitle: 'Contato & Orçamento de VFX / 3D | Kinelux Studios',
    enTitle: 'Contact & Project Brief | Kinelux Studios',
    ptDesc:
      'Envie seu roteiro ou mini-briefing em 30 segundos para a produção executiva da Kinelux Studios em São Paulo.',
    enDesc:
      'Send your script or 30-second project brief to Kinelux Studios executive production in São Paulo.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '0.9',
  },
  {
    pt: 'carreiras',
    en: 'en/careers',
    ptTitle: 'Carreiras & Banco de Talentos 3D/VFX | Kinelux Studios',
    enTitle: 'Careers & 3D/VFX Talent Roster | Kinelux Studios',
    ptDesc:
      'Envie seu reel de composição VFX, animação 3D, modelagem, simulação FX, edição ou color grading para a Kinelux Studios.',
    enDesc:
      'Submit your VFX compositing, 3D animation, modeling, FX simulation, editing or grading reel to Kinelux Studios.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '0.6',
  },
  {
    pt: 'privacidade',
    en: 'en/privacy',
    ptTitle: 'Privacidade & LGPD | Kinelux Studios',
    enTitle: 'Privacy Policy | Kinelux Studios',
    ptDesc: 'Política de privacidade e telemetria própria da Kinelux Studios conforme a LGPD.',
    enDesc: 'First-party analytics and privacy policy for Kinelux Studios.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '0.4',
  },
];

const projectSlugs = [
  { slug: 'mujira', name: 'MUJIRA (ムジラ)', client: 'Kinelux Originals', ptDesc: 'Peça autoral em escopo anamórfico 2.35:1 explorando simulação oceânica noturna e criatura 100% em CGI.', enDesc: 'Original 2.35:1 anamorphic piece exploring creature scale, ocean simulation and full-CGI cinematography.', image: 'media/projects/vimeo-1249460549.jpg', vimeoId: '1249460549', year: '2026', publishedAt: '2026-07-16' },
  { slug: 'jeep-blackhawk', name: 'BLACKHAWK', client: 'Jeep', ptDesc: 'VFX automotivo e composição para Jeep Compass Blackhawk (Prod. NoCandy.film).', enDesc: 'Automotive VFX and compositing for Jeep Compass Blackhawk (Prod. NoCandy.film).', image: 'media/projects/vimeo-1144668042.jpg', vimeoId: '1144668042', year: '2025' },
  { slug: 'shell-v-power', name: 'V-POWER', client: 'Shell', ptDesc: 'VFX, composição e pós-produção para campanha nacional Shell V-Power.', enDesc: 'VFX, compositing and post-production for Shell V-Power national campaign.', image: 'media/projects/vimeo-1194136099.jpg', vimeoId: '1194136099', year: '2026', publishedAt: '2026-05-20' },
  { slug: 'bauducco-shippa', name: 'SHIPPA', client: 'Bauducco', ptDesc: 'VFX, CGI e finalização para Bauducco Shippa (Prod. Modernista).', enDesc: 'VFX, CGI and finishing for Bauducco Shippa (Prod. Modernista).', image: 'media/projects/vimeo-1194135287.jpg', vimeoId: '1194135287', year: '2026', publishedAt: '2026-01-23' },
  { slug: 'hbo-champions', name: 'CHAMPIONS', client: 'HBO', ptDesc: 'VFX e composição para campanha HBO Champions.', enDesc: 'VFX and compositing for HBO Champions broadcast spot.', image: 'media/projects/vimeo-1194135747.jpg', vimeoId: '1194135747', year: '2026' },
  { slug: 'uber-for-business', name: 'UBER FOR BUSINESS', client: 'Uber', ptDesc: 'VFX invisível e cleanup para Uber for Business (Prod. Modernista).', enDesc: 'Invisible VFX and cleanup for Uber for Business (Prod. Modernista).', image: 'media/projects/vimeo-1157693334.jpg', vimeoId: '1157693334', year: '2026' },
  { slug: 'esportes-da-sorte-corinthians', name: 'CORINTHIANS', client: 'Esportes da Sorte', ptDesc: 'Campanha 60s com VFX e composição (Prod. NoCandy.film).', enDesc: '60s commercial with VFX and compositing (Prod. NoCandy.film).', image: 'media/projects/vimeo-1204338678.jpg', vimeoId: '1204338678', year: '2026', publishedAt: '2026-06-24' },
  { slug: 'esportes-da-sorte-casa-do-chapeu', name: 'CASA DO CHAPÉU', client: 'Esportes da Sorte', ptDesc: 'VFX e composição comercial (Prod. NoCandy.film).', enDesc: 'Commercial VFX and compositing (Prod. NoCandy.film).', image: 'media/projects/vimeo-1204337593.jpg', vimeoId: '1204337593', year: '2026' },
  { slug: 'alongue-se-blackthorn', name: 'ALONGUE-SE', client: 'Blackthorn', ptDesc: 'CGI, 3D e pós-produção completa in-house pela Kinelux Studios.', enDesc: 'Full in-house CGI, 3D and post-production by Kinelux Studios.', image: 'media/projects/vimeo-1152034327.jpg', vimeoId: '1152034327', year: '2026', publishedAt: '2025-12-08' },
  { slug: 'karcher-bot', name: 'KÄRCHER-BOT', client: 'Kärcher', ptDesc: 'Personagem robótico e galpão industrial integralmente em CGI 3D.', enDesc: 'Robotic character and industrial warehouse in full 3D CGI.', image: 'media/projects/karcher-bot.jpg', year: '2024' },
  { slug: 'bb-tem-tem-tem', name: 'BB: TEM TEM TEM', client: 'Banco do Brasil', ptDesc: 'VFX, animação 3D, simulação de água e cleanup para Banco do Brasil.', enDesc: 'VFX, 3D animation, water refraction simulation and cleanup for Banco do Brasil.', image: 'media/projects/bb-tem-tem-tem.jpg', year: '2024' },
  { slug: 'subway-sub-insano', name: 'SUB INSANO', client: 'Subway', ptDesc: 'VFX, simulação e animação 3D de produto para Subway.', enDesc: 'VFX, 3D product simulation and animation for Subway.', image: 'media/projects/subway-sub-insano.jpg', year: '2024' },
  { slug: 'dicas-bradesco', name: 'DICAS BRADESCO', client: 'Bradesco', ptDesc: 'Peças em computação gráfica e lookdev para Bradesco.', enDesc: 'CGI pieces and lookdev for Bradesco.', image: 'media/projects/dicas-bradesco.jpg', year: '2024' },
  { slug: 'expocine-23', name: 'EXPOCINE 23 · PIETRO', client: 'Expocine', ptDesc: 'Vinheta de abertura 3D com mixagem Dolby Atmos e DCP cinema.', enDesc: '3D opening short with Dolby Atmos mix and cinema DCP.', image: 'media/projects/expocine-23.jpg', year: '2023' },
  { slug: 'helga', name: 'HELGA', client: 'Kinelux Originals', ptDesc: 'Curta-metragem autoral de 20 min dirigido por Caio Alves e Gabriel Gardiman.', enDesc: '20-minute original short film directed by Caio Alves and Gabriel Gardiman.', image: 'media/inhouse/helga-poster.webp', youtubeId: 'QWZNMsBeMEA', year: '2024' },
];

for (const p of projectSlugs) {
  routePairs.push({
    pt: `projeto/${p.slug}`,
    en: `en/work/${p.slug}`,
    ptTitle: `${p.client} - ${p.name} | Kinelux Studios`,
    enTitle: `${p.client} - ${p.name} | Kinelux Studios`,
    ptDesc: p.ptDesc,
    enDesc: p.enDesc,
    image: p.image,
    priority: '0.8',
    projectMeta: p,
  });
}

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
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  'frame-src https://player.vimeo.com https://www.youtube.com https://www.youtube-nocookie.com',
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

function buildPageHtml({ lang, title, desc, image, pageUrl, ptUrl, enUrl, projectMeta }) {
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
    `<meta property="og:type" content="${projectMeta ? 'video.other' : 'website'}" />`,
  );

  let pageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description: desc,
    url: pageUrl,
    inLanguage: lang,
  };
  if (projectMeta) {
    const isVideo = Boolean(projectMeta.vimeoId || projectMeta.youtubeId);
    pageLd = {
      '@context': 'https://schema.org',
      '@type': isVideo ? 'VideoObject' : 'CreativeWork',
      name: `${projectMeta.client} - ${projectMeta.name}`,
      description: desc,
      thumbnailUrl: imgUrl,
      ...(isVideo
        ? { uploadDate: projectMeta.publishedAt || `${projectMeta.year}-01-01` }
        : { dateCreated: projectMeta.year }),
      url: pageUrl,
      creator: { '@type': 'Organization', name: 'Kinelux Studios' },
      ...(projectMeta.vimeoId
        ? {
            embedUrl: `https://player.vimeo.com/video/${projectMeta.vimeoId}`,
            contentUrl: `https://vimeo.com/${projectMeta.vimeoId}`,
          }
        : {}),
      ...(projectMeta.youtubeId
        ? {
            embedUrl: `https://www.youtube-nocookie.com/embed/${projectMeta.youtubeId}`,
            contentUrl: `https://www.youtube.com/watch?v=${projectMeta.youtubeId}`,
          }
        : {}),
    };
  }

  const isEn = lang === 'en';
  const keywords = isEn
    ? 'Kinelux Studios, VFX studio Brazil, CGI production São Paulo, 3D animation commercials, 3D packshots, post-production house Brazil, Dolby Atmos, cinema DCP'
    : 'Kinelux Studios, produtora de VFX São Paulo, estúdio CGI Brasil, animação 3D publicidade, packshot 3D, pós-produção audiovisual, Dolby Atmos, DCP cinema';

  const seoExtras = `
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
    title: pair.ptTitle,
    desc: pair.ptDesc,
    image: pair.image,
    pageUrl: ptUrl,
    ptUrl,
    enUrl,
    projectMeta: pair.projectMeta,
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
    title: pair.enTitle,
    desc: pair.enDesc,
    image: pair.image,
    pageUrl: enUrl,
    ptUrl,
    enUrl,
    projectMeta: pair.projectMeta,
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
