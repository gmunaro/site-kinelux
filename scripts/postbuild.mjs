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

const staticRoutes = [
  {
    route: '',
    title: 'Kinelux Studios | VFX, CGI, 3D e Pos-Producao em Sao Paulo',
    desc: 'Estudio de VFX, CGI, animacao 3D, packshots e pos-producao em Sao Paulo com 10 anos de mercado para publicidade, TV e cinema. HBO, Dolby, Shell, Jeep, Banco do Brasil e Bradesco.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '1.0',
  },
  {
    route: 'projetos',
    title: 'Projetos & Portfolio VFX/CGI | Kinelux Studios',
    desc: 'Catalogo de filmes publicitarios, simulacoes 3D, packshots CGI e producoes originais da Kinelux Studios para Shell, Jeep, HBO, Bauducco, Uber e Banco do Brasil.',
    image: 'media/projects/vimeo-1144668042.jpg',
    priority: '0.9',
  },
  {
    route: 'originais',
    title: 'Originais In-House & Cinema | Kinelux Studios',
    desc: 'Curtas-metragens e producoes autorais da Kinelux Studios: MUJIRA, Helga, Isabel e Pietro (Dolby Atmos).',
    image: 'media/projects/vimeo-1249460549.jpg',
    priority: '0.8',
  },
  {
    route: 'estudio',
    title: 'O Estudio | 10 Anos de VFX, 3D e Pos-Producao | Kinelux Studios',
    desc: 'Conheca a historia, lideranca e pipeline da Kinelux Studios em Pinheiros, Sao Paulo. De documentarios no History Channel a VFX e Dolby Atmos.',
    image: 'media/team/studio-bts.jpg',
    priority: '0.8',
  },
  {
    route: 'contato',
    title: 'Contato & Orcamento de VFX / 3D | Kinelux Studios',
    desc: 'Envie seu roteiro ou mini-briefing em 30 segundos para a producao executiva da Kinelux Studios em Sao Paulo.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '0.9',
  },
  {
    route: 'carreiras',
    title: 'Carreiras & Banco de Talentos 3D/VFX | Kinelux Studios',
    desc: 'Envie seu reel de composicao VFX, animacao 3D, modelagem, simulacao FX, edicao ou color grading para a Kinelux Studios.',
    image: 'media/projects/vimeo-1210631934.jpg',
    priority: '0.6',
  },
  // Project detail pages for rich link previews (WhatsApp / LinkedIn / Googlebot)
  { route: 'projeto/mujira', title: 'MUJIRA (ムジラ) | Kinelux Originals', desc: 'Peca autoral em escopo anamorfico 2.35:1 explorando simulacao oceanica noturna e criatura 100% em CGI.', image: 'media/projects/vimeo-1249460549.jpg', priority: '0.8' },
  { route: 'projeto/jeep-blackhawk', title: 'Jeep - BLACKHAWK | Kinelux Studios', desc: 'VFX automotivo e composicao para Jeep Compass Blackhawk (Prod. NoCandy.film).', image: 'media/projects/vimeo-1144668042.jpg', priority: '0.8' },
  { route: 'projeto/shell-v-power', title: 'Shell - V-POWER | Kinelux Studios', desc: 'VFX, composicao e pos-producao para campanha nacional Shell V-Power.', image: 'media/projects/vimeo-1194136099.jpg', priority: '0.8' },
  { route: 'projeto/bauducco-shippa', title: 'Bauducco - SHIPPA | Kinelux Studios', desc: 'VFX, CGI e finalizacao para Bauducco Shippa (Prod. Modernista).', image: 'media/projects/vimeo-1194135287.jpg', priority: '0.8' },
  { route: 'projeto/hbo-champions', title: 'HBO - CHAMPIONS | Kinelux Studios', desc: 'VFX e composicao para campanha HBO Champions.', image: 'media/projects/vimeo-1194135747.jpg', priority: '0.8' },
  { route: 'projeto/uber-for-business', title: 'Uber - UBER FOR BUSINESS | Kinelux Studios', desc: 'VFX invisivel e cleanup para Uber for Business (Prod. Modernista).', image: 'media/projects/vimeo-1157693334.jpg', priority: '0.8' },
  { route: 'projeto/esportes-da-sorte-corinthians', title: 'Esportes da Sorte - CORINTHIANS | Kinelux Studios', desc: 'Campanha 60s com VFX e composicao (Prod. NoCandy.film).', image: 'media/projects/vimeo-1204338678.jpg', priority: '0.7' },
  { route: 'projeto/esportes-da-sorte-casa-do-chapeu', title: 'Esportes da Sorte - CASA DO CHAPEU | Kinelux Studios', desc: 'VFX e composicao comercial (Prod. NoCandy.film).', image: 'media/projects/vimeo-1204337593.jpg', priority: '0.7' },
  { route: 'projeto/alongue-se-blackthorn', title: 'Blackthorn - ALONGUE-SE | Kinelux Studios', desc: 'CGI, 3D e pos-producao completa in-house pela Kinelux Studios.', image: 'media/projects/vimeo-1152034327.jpg', priority: '0.7' },
  { route: 'projeto/karcher-bot', title: 'Karcher - KARCHER-BOT | Kinelux Studios', desc: 'Personagem robotico e galpao industrial integralmente em CGI 3D.', image: 'media/projects/karcher-bot.jpg', priority: '0.7' },
  { route: 'projeto/bb-tem-tem-tem', title: 'Banco do Brasil - TEM TEM TEM | Kinelux Studios', desc: 'VFX, animacao 3D, simulacao de agua e cleanup para Banco do Brasil.', image: 'media/projects/bb-tem-tem-tem.jpg', priority: '0.7' },
  { route: 'projeto/subway-sub-insano', title: 'Subway - SUB INSANO | Kinelux Studios', desc: 'VFX, simulacao e animacao 3D de produto para Subway.', image: 'media/projects/subway-sub-insano.jpg', priority: '0.7' },
  { route: 'projeto/dicas-bradesco', title: 'Bradesco - DICAS BRADESCO | Kinelux Studios', desc: 'Pecas em computacao grafica e lookdev para Bradesco.', image: 'media/projects/dicas-bradesco.jpg', priority: '0.7' },
  { route: 'projeto/expocine-23', title: 'Expocine 23 - PIETRO | Kinelux Studios', desc: 'Vinheta de abertura 3D com mixagem Dolby Atmos e DCP cinema.', image: 'media/projects/expocine-23.jpg', priority: '0.7' },
  { route: 'projeto/helga', title: 'HELGA (Curta 20 min) | Kinelux Originals', desc: 'Curta-metragem autoral da Kinelux Studios dirigido por Caio Alves e Gabriel Gardiman.', image: 'media/inhouse/helga-poster.png', priority: '0.8' },
];

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildRouteHtml(entry) {
  const pageUrl = entry.route ? `${siteOrigin}/${entry.route}` : `${siteOrigin}/`;
  const imgUrl = `${siteOrigin}/${entry.image}`;
  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(entry.title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escapeHtml(entry.desc)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"[^>]*>/i,
    `<meta property="og:title" content="${escapeHtml(entry.title)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"[^>]*>/i,
    `<meta property="og:description" content="${escapeHtml(entry.desc)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image"[^>]*>/i,
    `<meta property="og:image" content="${escapeHtml(imgUrl)}" />`,
  );

  const seoExtras = `
    <meta name="keywords" content="Kinelux Studios, produtora de VFX Sao Paulo, estudio CGI Brasil, animacao 3D publicidade, packshot 3D, pos-producao audiovisual, Dolby Atmos, DCP cinema" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(entry.title)}" />
    <meta name="twitter:description" content="${escapeHtml(entry.desc)}" />
    <meta name="twitter:image" content="${escapeHtml(imgUrl)}" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
  `;
  return html.replace('</head>', `${seoExtras}\n  </head>`);
}

// Update root index.html + emit route-specific HTML files for crawlers & WhatsApp/LinkedIn cards
for (const entry of staticRoutes) {
  const html = buildRouteHtml(entry);
  if (!entry.route) {
    fs.writeFileSync(indexPath, html);
  } else {
    const dir = path.join(distDir, entry.route);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
  }
}

// Hidden admin route gets explicit noindex HTML so direct hits on GitHub Pages work without 404 and never index
const adminDir = path.join(distDir, 'ops-console');
fs.mkdirSync(adminDir, { recursive: true });
const adminHtml = baseHtml
  .replace(/<title>[\s\S]*?<\/title>/i, '<title>Kinelux Ops Console</title>')
  .replace('</head>', '  <meta name="robots" content="noindex, nofollow, noarchive" />\n  </head>');
fs.writeFileSync(path.join(adminDir, 'index.html'), adminHtml);

// SPA fallback for legacy Wix URLs and unknown routes
fs.copyFileSync(indexPath, path.join(distDir, '404.html'));
fs.writeFileSync(path.join(distDir, '.nojekyll'), '');

// Generate robots.txt blocking hidden admin console
const robotsTxt = `User-agent: *
Allow: /
Disallow: /ops-console
Disallow: /__studio-ops

Sitemap: ${siteOrigin}/sitemap.xml
`;
fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt);

// Generate sitemap.xml (never includes /ops-console)
const today = new Date().toISOString().slice(0, 10);
const urlEntries = staticRoutes
  .map((entry) => {
    const loc = entry.route ? `${siteOrigin}/${entry.route}` : `${siteOrigin}/`;
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${entry.priority}</priority>\n  </url>`;
  })
  .join('\n');

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml);

console.log(
  `Postbuild SEO complete: ${staticRoutes.length} prerendered route shells, ops-console (noindex), 404.html, robots.txt and sitemap.xml.`,
);
