---
name: Kinelux Studios
description: Vitrine cinematografica escura com tipografia Art Deco condensada e acento ambar derivado dos raios de luz da marca oficial.
colors:
  canvas: "#070709"
  surface: "#0F1014"
  surface-raised: "#16181F"
  ink: "#F5F3EE"
  body: "#C2BFB7"
  muted: "#9B978F"
  divider: "rgba(245, 243, 238, 0.14)"
  accent: "#F7A828"
  accent-foreground: "#070709"
  positive: "#4ADE80"
  error: "#F87171"
typography:
  display: { fontFamily: "Barlow Condensed", fontSize: "clamp(2.9rem, 6.6vw, 7rem)", fontWeight: 600, lineHeight: 0.96 }
  title: { fontFamily: "Barlow Condensed", fontSize: "clamp(1.6rem, 2.3vw, 2.35rem)", fontWeight: 600, lineHeight: 1.05 }
  body: { fontFamily: "DM Sans", fontSize: "clamp(0.95rem, 1.1vw, 1.05rem)", fontWeight: 400, lineHeight: 1.6 }
  timecode: { fontFamily: "JetBrains Mono", fontSize: "0.8125rem", fontWeight: 400 }
rounded: { sm: "2px", md: "4px", lg: "8px", full: "9999px" }
spacing: { xs: "4px", sm: "8px", md: "16px", lg: "24px", xl: "48px" }
components:
  button-primary: { backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", rounded: "{rounded.sm}" }
---

# Design system: Kinelux Studios

## 1. Visao geral

Interface de sala de finalizacao e cinema: fundo escuro neutro e quente (`#070709`), bordas hairline precisas, tipografia condensada forte dialogando com a logo original da Kinelux, e espaco generoso para que os frames dos comerciais e curtas brilhem sem competicao cromatica.

## 2. Cores

- **Canvas (`#070709`) e Surfaces (`#0F1014`, `#16181F`):** base de toda a navegacao e paineis.
- **Ink (`#F5F3EE`), Body (`#C2BFB7`) e Muted (`#9B978F`):** titulo, leitura e apoio.
- **Accent (`#F7A828`):** ambar dos raios da logo. Entra so no CTA principal, no estado ativo, no foco de teclado e na linha do comparador. Um CTA ambar por tela; os outros botoes sao de contorno.

## 3. Tipografia

- **Display (`Barlow Condensed` 600, caixa alta):** titulos de pagina, secao e filme.
- **Texto (`DM Sans`, caixa normal):** todo o resto, inclusive navegacao, botoes, creditos e ficha tecnica.
- **Timecode (`JetBrains Mono`):** so duracao de filme (`01:03`).
- As fontes sao servidas pelo proprio site (`@fontsource`), sem Google Fonts.

## 4. Elevacao

Sem sombras nem glows. Os planos se separam por superficie e por linhas de `1px` em `rgba(245, 243, 238, 0.14)`. Listas usam linhas, nao caixas.

## 5. Componentes

- **Hero:** montagem de planos reais. A tira embaixo mostra o filme que esta na tela, no ritmo do video, com botao de pausa.
- **Quadro de filme (`FilmFrame`):** still 16:9 com loop mudo que toca enquanto esta na tela, em qualquer aparelho. Titulo, cliente e duracao ficam sempre visiveis, fora da imagem.
- **Comparador do goblin (`GoblinCompare`):** storyboard e modelo de um lado, final do outro, no mesmo frame. Mouse, toque e setas.
- **Transicao de pagina:** o quadro do filme cresce do card ate o case (View Transitions). Onde o navegador nao suporta, a pagina so troca.
- **Orcamento (`BriefingDrawer`):** abre sobre qualquer tela, sem recarregar.
- **Player (`FilmPlayer`):** player proprio em 24 fps, com os arquivos do estudio.

## 6. Faca e nao faca

**Faca:**
- Nada de Vimeo, YouTube ou outra plataforma: todo video sai do nosso Worker `kinelux-media` (decisao do gmunaro, 23/12/2026). Video novo entra em `videos/`, depois `cd workers/media && bun build-prebuilt.mjs && cf deploy --prebuilt`, e so entao o site. O cache dura um ano: corte novo ganha nome novo.
- Use frames reais da Kinelux em `public/media/`. Os loops saem de `scripts/encode-loops.sh`, direto das finalizacoes, em 1280 e 1920 px. Packshot so entra com video; projeto sem filme mostra o still parado, sem efeito 3D (decisao do gmunaro, 23/12/2026). Logos de clientes sao de uma cor, com o desenho interno preservado, numa tela comum de 600x250.
- Alvos de toque de 44px, `svh` e `env(safe-area-inset-*)`.
- Videos e animacoes tocam sempre, mesmo com `prefers-reduced-motion` (decisao do gmunaro, 21/12/2026: o Windows liga essa opcao junto com o ajuste de desempenho). A abertura e o comparador tem botao de pausa.

**Nao faca:**
- Rotulo acima de titulo, numeracao (`01 / 06`), nuvem de tags, letreiro de logos ou secao que surge com fade.
- Titulo, cliente ou play que so aparecem no `:hover`.
- Animacao ligada a rolagem (`animation-timeline: view()`) em imagem com `loading="lazy"`: o Chrome deixa o quadro vazio.
- Animar propriedades que disparam layout.
