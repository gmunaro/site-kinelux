# Kinelux Studios

Novo site institucional e portfolio cinematografico da **Kinelux Studios** (Sao Paulo), estudio de VFX, CGI, animacao 3D, packshots e pos-producao.

## Destaques

- **Portfolio real:** showreel de 10 anos (`KINELUX: 10 YEARS!`), campanhas recentes no Vimeo (Shell, Jeep, HBO, Bauducco, Uber, Esportes da Sorte/Corinthians, Blackthorn), cases publicitarios (Banco do Brasil, Karcher, Subway, Bradesco, Expocine 23), packshots 3D e originais in-house (`MUJIRA`, `Helga`, `Isabel`, `Pietro`).
- **Craft & conversao:** inspetor interativo de Breakdown VFX (mouse, toque e teclado), mini-briefing guiado em 30 segundos, copia de email em 1 clique e troca limpa PT-BR / EN.
- **Responsividade real:** projetado de 320px a 4K/ultrawide com `100svh`, `env(safe-area-inset-*)`, `clamp()`, `@media (hover: hover)` e respeito a `prefers-reduced-motion`.
- **SEO completo:** meta tags dinamicas, JSON-LD (`Organization`, `LocalBusiness`, `VideoObject`), HTML pre-gerado por rota para previews em WhatsApp/LinkedIn/Googlebot, `sitemap.xml` e `robots.txt`.
- **Full Analytics + Painel Admin escondido (`/ops-console`):** coleta completa de eventos (pageviews, scroll depth, plays de video, interacoes de breakdown, dispositivos, idiomas, origens/UTMs e funil de leads) com backend pronto em `workers/analytics-api/` (Cloudflare Workers + D1 + Google OAuth 2.0 + Whitelist estruturada).

## Comandos

```bash
bun install
bun run dev
bun run typecheck
bun run lint
bun run test
bun run build
```

## Documentacao

- [docs/SPEC.md](docs/SPEC.md)
- [docs/PRODUCT.md](docs/PRODUCT.md)
- [docs/DESIGN.md](docs/DESIGN.md)
- [workers/analytics-api/README.md](workers/analytics-api/README.md)
