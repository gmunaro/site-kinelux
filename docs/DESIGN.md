---
name: Kinelux Studios
description: Vitrine cinematografica escura com tipografia Art Deco condensada e acento ambar derivado dos raios de luz da marca oficial.
colors:
  canvas: "#070709"
  surface: "#0F1014"
  surface-raised: "#16181F"
  ink: "#F5F3EE"
  body: "#B8B5AD"
  muted: "#7A7770"
  divider: "rgba(245, 243, 238, 0.11)"
  accent: "#F7A828"
  accent-foreground: "#070709"
  positive: "#4ADE80"
  error: "#F87171"
typography:
  display: { fontFamily: "Barlow Condensed", fontSize: "clamp(2.5rem, 6.5vw, 6.25rem)", fontWeight: 600, lineHeight: 0.96 }
  title: { fontFamily: "Barlow Condensed", fontSize: "clamp(1.6rem, 3vw, 2.75rem)", fontWeight: 600, lineHeight: 1.05 }
  body: { fontFamily: "DM Sans", fontSize: "clamp(0.95rem, 1.1vw, 1.05rem)", fontWeight: 400, lineHeight: 1.6 }
  label: { fontFamily: "JetBrains Mono", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.3 }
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
- **Ink (`#F5F3EE`), Body (`#B8B5AD`) e Muted (`#7A7770`):** hierarquia de leitura quente com alto contraste.
- **Accent (`#F7A828`):** ambar extraido diretamente dos cinco raios da logo Kinelux. Regra nomeada: o ambar entra apenas no CTA principal, no indicador de reproducao/filtro ativo, no foco de teclado e na haste do comparador de breakdown. Nunca pintar secoes inteiras ou fundos de card com ambar.

## 3. Tipografia

- **Display (`Barlow Condensed`, uppercase ou title forte, tracking fechado `-0.01em`):** manchetes, titulos de projetos e secoes.
- **Body (`DM Sans`):** textos de apoio, descricoes de case, formularios e navegacao.
- **Label (`JetBrains Mono`, uppercase, tracking `0.12em`):** timecodes (`01:03`), anos, nomes de produtoras, tags tecnicas (`VFX`, `CGI`, `DOLBY ATMOS`) e numeracao editorial (`01 / 06`).

## 4. Elevacao

Sem sombras pesadas ou glows coloridos. A separacao entre planos acontece por contraste de superficie (`#070709` -> `#0F1014` -> `#16181F`) e bordas hairline (`1px solid rgba(245, 243, 238, 0.11)`), subindo para `rgba(245, 243, 238, 0.28)` em hover/ativo.

## 5. Componentes

- **Header fixo translucido:** logo Kinelux a esquerda, 4 links centrais (`Projetos`, `Originais`, `Estudio`, `Contato`), seletor `PT / EN` e botao primario `Orcar projeto` a direita. No mobile, menu em tela cheia limpo com safe-area.
- **Card de projeto editorial:** thumbnail 16:9 ou anamorfica com gradiente de leitura, badge mono de duracao e disciplina, cliente + titulo + produtora parceira visiveis sem depender de hover.
- **Componente-assinatura (Inspetor de Breakdown VFX):** comparador interativo arrastavel por mouse, toque e teclado com linha ambar central, labels tecnicos de passagem (plate/wireframe vs. composicao final) e troca entre cenas reais.
- **Drawer de Mini-Briefing:** abre sobre qualquer tela sem recarregar, com selecao por chips, calculo imediato de resumo estruturado e saida direta para WhatsApp, Email ou Copia.

## 6. Faca e nao faca

**Faca:**
- Mantenha bordas secas (`2px` a `4px`) e alinhamento rigoroso de grade editorial.
- Use fotos e frames reais da Kinelux em `public/media/`.
- Garanta alvos de toque >= 44px e `100svh` + `env(safe-area-inset-*)` no mobile.

**Nao faca:**
- Nao use gradientes neon, roxo/azul de template SaaS nem glassmorphism exagerado.
- Nao esconda titulo de projeto, cliente ou botao de play atras de `:hover`.
- Nao use `100vh` fixo no Hero nem anime propriedades que disparam layout (`width`, `height`, `top`, `left`).
