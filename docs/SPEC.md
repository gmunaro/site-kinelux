# SPEC: Site institucional e portfolio Kinelux Studios

## 1. Problema

O site atual da Kinelux Studios (`kinelux.com.br`, hospedado no Wix) nao reflete o nivel tecnico de um estudio com 10 anos de mercado que entrega VFX, CGI, animacao 3D e pos-producao para HBO, Dolby, Banco do Brasil, Bradesco, Jeep, Shell, Uber, Bauducco e produtoras como Modernista e NoCandy.

Os gargalos verificados no site atual:
- Home vazia de trabalho, prova social e chamada para contato.
- Paginas quebradas e copias antigas no sitemap (`/valda` exibe texto do Subway, `/copy-of-phenomena` e Karcher, `/copy-of-reel` segue ativa).
- Mistura de ingles e portugues sem padrao.
- Sinais de abandono (`©2022`, texto solto em `/quem-somos`, LinkedIn apontando para `kinotec`, formulario informal).
- Peso excessivo de HTML inicial no Wix (587 KB a 1,57 MB antes de scripts e midia) e zero experiencia pensada para conversao em celular e tablet.

## 2. Publico-alvo

1. **Produtoras de filme** (atendimento e producao executiva) procurando parceiro confiavel de VFX, CGI, cleanup, simulacao ou mixagem Dolby Atmos.
2. **Agencias e marcas** procurando packshots 3D, filmes com CGI ou vinhetas de alto impacto.
3. **Produtores de cinema, TV e streaming** buscando pos-producao completa, supervisao de VFX e DCP.

## 3. Escopo do MVP (criterios de aceite)

1. **Home orientada a prova visual e conversao:**
   - Hero em `100svh` com showreel real da Kinelux (`KINELUX: 10 YEARS!`) e troca rapida de destaque na abertura, botao para assistir showreel com som e botao para abrir mini-briefing.
   - Faixa de clientes reais logo abaixo da dobra.
   - Grade editorial de projetos reais e cases publicitarios com filtro por categoria (`Todos`, `Publicidade`, `VFX & 3D`, `In-house / Cinema`).
   - Inspetor interativo Antes/Depois (arrastavel via mouse, toque e teclado) + filmstrip de packshots 3D reais.
   - Bloco de capacidades tecnicas e projetos originais in-house (`MUJIRA`, `Helga`, `Isabel`, `Pietro`).
2. **Pagina de detalhe de projeto (`/projeto/:slug`):**
   - Player proprio responsivo (videos no Worker `kinelux-media`, sem plataforma externa) respeitando proporcao do filme (16:9 ou 2.35:1 anamorfico), ficha tecnica, contexto do projeto, CTA contextual de orcamento e navegacao para o proximo projeto.
3. **Estudio (`/estudio`), Contato (`/contato`) e Carreiras (`/carreiras`):**
   - Trajetoria 2016-2026, fotos e cargos reais dos 3 socios, grade completa de clientes e produtoras parceiras, endereco em Pinheiros com Google Maps.
   - Drawer/pagina de mini-briefing em 30 segundos gerando envio real por email (`mailto`), WhatsApp ou copia estruturada do briefing, alem de copia do email em 1 clique.
   - Carreiras separado no rodape para artistas freelancers de 3D/VFX.
4. **Bilingue completo PT-BR / EN:**
   - PT-BR como padrao, troca instantanea no cabecalho com persistencia local, sem mistura de idiomas na mesma tela.
5. **Responsividade e performance em qualquer tela moderna:**
   - Suporte de 320px (smartphone compacto) a 2560px+ (ultrawide/4K), tablets, foldables e notches (`100svh`, `safe-area-inset`, `clamp()`, `@media (hover: hover)`, `prefers-reduced-motion`).
6. **Publicacao pronta para teste:**
   - Repositorio publico no GitHub com deploy automatico no GitHub Pages e suporte a reload direto em subrotas (`404.html`).

## 4. Fora de escopo nesta versao

- Paginas de venda de cursos para iniciantes (`/curso-vfx`, `/cursocurta`).
- CMS headless com login e painel administrativo (pode entrar na Fase 2 com Sanity ou Convex).
- Backend proprio para envio de formularios (a versao inicial usa canais reais sem risco de perder leads: email estruturado, WhatsApp comercial e copia de briefing; Fase 2 pode plugar Resend/API).

## 5. Stack escolhida

- **Runtime e pacotes:** Bun.
- **Frontend:** React 19, Vite, TypeScript strict.
- **Estilos e motion:** Tailwind CSS v4, Motion (`motion/react`), Lucide React.
- **Qualidade:** TypeScript (`tsc --noEmit`), Oxlint, Vitest.
- **Hospedagem de testes:** GitHub Pages via GitHub Actions (migravel sem alteracao para Cloudflare Pages ou Vercel no dominio `kinelux.com.br`).

## 6. Riscos e mitigacoes

- **Video fora do ar ou rede instavel:** o player mostra o still e um botao de tentar de novo. Nenhum filme depende de Vimeo, YouTube ou outra plataforma.
- **Peso das imagens de portfolio:** redimensionar e otimizar assets locais em `public/media/` mantendo carregamento preguicoso (`loading="lazy"`) abaixo da dobra.
- **Redirecionamento de URLs antigas do Wix na migracao de dominio:** mapear slugs antigos na camada de roteamento e documentar regras `301` para Cloudflare/Vercel.
