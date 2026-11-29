# Produto

## Registro

Marca (vitrine cinematografica e maquina de conversao B2B de estudio de VFX, CGI e pos-producao).

## Usuarios

- **Produtora de filme (producao executiva / atendimento):** entra pelo link enviado no WhatsApp ou email durante um orcamento. Quer confirmar em 20 segundos se a Kinelux entrega VFX/3D de alto padrao, ver quem sao os parceiros reais e acionar o comercial sem burocracia.
- **Agencia ou cliente direto:** quer ver packshots 3D, comerciais de grandes marcas (Shell, Jeep, HBO, Bauducco, Uber, Banco do Brasil) e entender o que o estudio resolve ponta a ponta.
- **Produtor de entretenimento / cinema:** quer avaliar projetos autorais (`MUJIRA`, `Helga`, `Isabel`, `Pietro`), experiencia com narrativa, Dolby Atmos e geracao de DCP.

Contexto de uso: grande parte das primeiras visitas acontece no celular entre reunioes ou em telas largas de escritorio/ilha de edicao. Ninguem vai criar conta ou ler blocos longos de texto institucional antes de ver imagem em movimento.

## Proposito

Transformar a primeira impressao online da Kinelux Studios em pedidos reais de orcamento, provando em segundos a qualidade tecnica de VFX, CGI, 3D e pos-producao construidos em 10 anos de operacao.

Coisas que o visitante precisa conseguir fazer:
1. Assistir ao showreel de 10 anos e aos filmes recentes sem atraso e sem friccao em qualquer tela.
2. Filtrar trabalhos por tipo/disciplina e inspecionar detalhes de craft (packshots 3D, breakdowns, projetos in-house).
3. Iniciar um contato ou enviar um mini-briefing contextual em menos de 30 segundos.

## Personalidade

Cinematografica, precisa, direta.

Voz: tecnica sem ser academica, confiante sem exagero de marketing. Mostra a imagem primeiro e explica o escopo em duas linhas.

Sensacao ao usar: entrar em uma sala de finalizacao escura e silenciosa onde a tela brilha e cada detalhe e intencional. O efeito visual existe para valorizar os filmes (transicoes limpas, comparador de breakdown, filmstrip tátil), nunca para competir com o trabalho do estudio.

## Anti-referencias

- **Templates genericos de agencia SaaS/IA:** fundos roxo-neon, gradientes arco-iris, cards iguais com icones coloridos em caixinhas, frases vazias ("elevamos sua marca ao proximo nivel").
- **Site antigo da Kinelux no Wix:** mistura de ingles e portugues, paginas duplicadas, copyright parado em 2022, copy informal ("WE're here 4 u!") e clientes escondidos no fundo de uma subpagina.
- **Portfolios de WebGL pesado que travam no celular:** particulas 3D sem funcao que derrubam FPS, bloqueiam scroll nativo ou escondem navegacao.

## Principios de design

1. **A imagem do filme manda na tela:** na duvida entre adicionar texto decorativo ou dar mais respiro ao frame do filme, escolha o frame.
2. **Prova antes de promessa:** clientes reais, produtores parceiros e videos aparecem antes de qualquer discurso sobre o estudio.
3. **Conversao sem barulho:** o botao de orcamento esta sempre acessivel, mas nunca usa pop-up agressivo nem linguagem de varejo.
4. **Toque e mouse em pe de igualdade:** nada essencial pode depender de `:hover`; o site no celular precisa ser tao completo quanto em monitor 4K.

## Acessibilidade

- Contraste minimo WCAG AA em todo texto sobre fundo escuro e sobre imagens (uso obrigatorio de scrim/gradiente escuro sob legendas).
- Navegacao completa por teclado, foco visivel em ambar, `aria-label` em controles de player e slider de breakdown (`role="slider"`).
- Respeito estrito a `prefers-reduced-motion` (desativa autoplay decorativo, marquee continuo e parallax automaticamente).
