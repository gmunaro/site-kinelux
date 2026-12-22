# Kinelux Studios — Site Oficial

## 1. Identidade
Site institucional e portfolio cinematografico da Kinelux Studios (Sao Paulo), estudio de VFX, CGI, animacao 3D e pos-producao com 10 anos de mercado.
Antes de criar ou alterar qualquer tela, leia `docs/PRODUCT.md` e `docs/DESIGN.md`.

## 2. Inegociaveis
- TypeScript strict sem `any`.
- PT-BR e EN completos e isolados (nunca misturar idiomas na mesma pagina).
- Responsivo real de 320px a 4K/ultrawide: usar `svh`/`dvh`, `env(safe-area-inset-*)`, `clamp()` e `@media (hover: hover)` para efeitos de ponteiro fino.
- Videos e animacoes tocam sempre: nao condicionar a `prefers-reduced-motion` nem a economia de dados (decisao do gmunaro). Manter o botao de pausa na abertura e no comparador.
- Nunca quebrar rotas no GitHub Pages: toda URL interna deve respeitar `import.meta.env.BASE_URL` e o build deve gerar `dist/404.html`.

## 3. Glossario
- **Showreel:** compilado principal do estudio (`KINELUX: 10 YEARS!`, Vimeo `1210631934`).
- **Case / Projeto:** filme publicitario, packshot 3D ou obra autoral com player, ficha tecnica e CTA contextual.
- **In-house / Originais:** curtas-metragens e series proprias da Kinelux (`MUJIRA`, `Helga`, `Isabel`, `Pietro`).
- **Breakdown:** comparacao tecnica de camadas de VFX/CGI (antes e depois).
- **Mini-Briefing:** fluxo rapido em drawer/pagina que qualifica demanda e entrega mensagem estruturada para comercial.

## 4. Comandos
- Dev: `bun run dev`
- Typecheck: `bun run typecheck`
- Lint: `bun run lint`
- Testes: `bun run test`
- Build: `bun run build`

## 5. Verificacao
Antes de declarar qualquer entrega pronta, rode:
`bun run typecheck && bun run lint && bun run test && bun run build`
E confirme que `dist/404.html` e os assets em `dist/media/` foram gerados.

## 6. Checklist todas as superficies
- Smartphone compacto (360px / 390px) com safe-area e menu mobile.
- Tablet e dobravel (768px / 1024px) com grade de 2 colunas e toque no slider de breakdown.
- Desktop (1440px) e ultrawide (2560px) com grade editorial e hover previews.
- Teclado e acessibilidade: foco visivel, Escape fecha modais/drawers, slider operavel por setas.

## 7. Gosto (taste)
Menos ornamento, mais cinema. Deixe os frames da Kinelux ocuparem a tela com bordas precisas, tipografia condensada forte e o ambar `#F7A828` usado com parcimonia cirurgica.
