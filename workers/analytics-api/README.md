# Kinelux Analytics API + Google OAuth Whitelist (Cloudflare Workers + D1)

Backend na borda da Cloudflare conectado ao banco D1 `kinelux-analytics` (`3d78d4ef-a609-4f40-96f2-ef932734f6df`).

- **Worker URL (staging):** `https://kinelux-analytics-api.openstrut-relato.workers.dev`
- **Healthcheck:** `https://kinelux-analytics-api.openstrut-relato.workers.dev/api/health`
- **OAuth Redirect URI:** `https://kinelux-analytics-api.openstrut-relato.workers.dev/api/auth/callback`
- **Whitelist OAuth:** gerenciada na tabela D1 `oauth_whitelist` (com `OAUTH_BOOTSTRAP_EMAILS` injetado via ambiente apenas para recuperação de emergência caso o D1 fique sem owners ativos).

## Como ativar o login Google OAuth (único passo manual)

1. No Google Cloud Console (`APIs & Services -> Credentials -> Create OAuth Client ID -> Web application`):
   - Authorized JavaScript origins: `https://gmunaro.github.io` e `https://kinelux.com.br`
   - Authorized redirect URI: `https://kinelux-analytics-api.openstrut-relato.workers.dev/api/auth/callback` (e `https://api.kinelux.com.br/api/auth/callback` ao migrar para o domínio próprio).
2. Grave `SESSION_SECRET`, `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (e opcionalmente `LEAD_WEBHOOK_URL` para avisos imediatos de briefing no Slack/Discord/webhook) num arquivo JSON fora do git e faça o deploy:
   ```powershell
   cd workers/analytics-api
   $env:OAUTH_BOOTSTRAP_EMAILS = "owner@example.com"
   $env:INCLUDE_GOOGLE_OAUTH_SECRETS = "1"
   # opcional: $env:INCLUDE_LEAD_WEBHOOK = "1"
   bun build-prebuilt.mjs
   cf deploy --prebuilt --secrets-file C:\caminho\fora-do-git\worker_secrets.json
   ```
3. Para gerenciar emails na whitelist sem redeploy:
   - Pelo painel `/ops-console` (aba **Whitelist**), ou via SQL no D1:
   ```powershell
   cf d1 query 3d78d4ef-a609-4f40-96f2-ef932734f6df --sql "INSERT OR REPLACE INTO oauth_whitelist (email, display_name, role, active, added_by, created_at) VALUES ('email@exemplo.com', 'Nome', 'admin', 1, 'owner', datetime('now'));"
   ```

## Visitantes e replay

Cada evento guarda IP, cidade, CEP estimado, região, país, fuso, provedor, navegador e sistema, lidos da borda da Cloudflare (`CF-Connecting-IP`, `request.cf` e `User-Agent`), nunca do corpo enviado. Visita é uma sessão (`session_id`); recorrente é o `visitor_id` com mais de uma sessão.

O CEP só serve para achar a rua e o bairro no ViaCEP, uma vez por código, guardados em `postal_addresses`. Boa parte das conexões recebe o CEP genérico da cidade (`01000-000` em São Paulo), que não tem rua: nesse caso o painel mostra só a cidade.

Em `meta`, o Worker só guarda texto curto, número e booleano, até 1.000 caracteres (`src/lib/eventMeta.ts`). O resto é descartado na gravação e de novo na leitura.

A retenção é de 12 meses para eventos e 90 dias para replays, apagados pela mesma rotina. Ela não tem horário marcado: roda em cerca de 2% dos eventos recebidos e em cada login no painel. Sem visitas e sem logins, dados vencidos ficam no banco até o próximo acesso.

| Rota | Quem lê |
| --- | --- |
| `GET /api/admin/visitors?days&kind&q&page&limit` | todos; `viewer` recebe o IP mascarado e não busca por IP |
| `GET /api/admin/visitors/:id` | todos; `viewer` recebe o IP mascarado |
| `GET /api/admin/replays/:sessionId` | `owner` e `admin` |
| `POST /api/replay` | o site grava, em blocos de até 32 kB e 200 kB por visita |

O formato do replay fica em `src/lib/replay.ts`, usado pelo site, pelo Worker e pelo painel.

Além do limite por visita, há um teto por dia (UTC), contado na tabela `replay_usage`: 3 MB no total e 600 kB por IP (por rede /64 no IPv6). Cada bloco conta no mínimo 1.000 bytes. Acima do teto, `/api/replay` responde 429 e a visita segue sem gravação; eventos e pedidos de orçamento não passam por esse teto.

As contas, com os [limites](https://developers.cloudflare.com/d1/platform/limits/) e a [cota gratuita](https://developers.cloudflare.com/d1/platform/pricing/) do D1: 3 MB × 90 dias dá cerca de 270 MB dos 500 MB por banco; no pior caso são 3.000 blocos por dia, cerca de 18 mil das 100 mil linhas gravadas por dia, mais umas 12 mil quando blocos antigos são apagados.

### Atualizar um banco que já existe

A ordem importa: migração, depois o Worker, depois o site. O Worker novo grava nas colunas novas; sem elas, cada evento recebido responde erro e se perde, porque o site não reenvia. O Worker antigo continua funcionando com as colunas novas.

```powershell
cd workers/analytics-api
cf d1 migrations apply 3d78d4ef-a609-4f40-96f2-ef932734f6df
```

Um banco novo usa só o `schema.sql`, que já inclui as migrações. Registre todas como aplicadas nele; sem isso, o próximo `migrations apply` tenta criar de novo colunas que já existem e falha:

```powershell
cf d1 query <id-do-banco-novo> --sql "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL); INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0001_visitors_and_replays.sql'), ('0002_postal_code.sql');"
```

### Atender um pedido de exclusão

Ache o código do visitante no painel e rode:

```powershell
cf d1 query 3d78d4ef-a609-4f40-96f2-ef932734f6df --sql "DELETE FROM visit_replays WHERE visitor_id = 'vis_...'; DELETE FROM analytics_events WHERE visitor_id = 'vis_...';"
```

## Nota sobre cookies em staging vs produção

- No ambiente de staging (`gmunaro.github.io` + `*.workers.dev`), o cookie `__Host-kinelux_ops_session` usa `SameSite=None; Secure` (cross-site), compatível com Chrome normal; Safari (ITP) e Firefox (Total Cookie Protection) bloqueiam cookies third-party entre domínios distintos.
- Ao publicar no domínio próprio (`kinelux.com.br` + rota do Worker em `api.kinelux.com.br`), o Worker detecta automaticamente o mesmo eTLD+1 e alterna o cookie para `SameSite=Lax; Secure`, funcionando em todos os navegadores (Safari/iOS, Firefox, Chrome).
