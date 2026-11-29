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

## Nota sobre cookies em staging vs produção

- No ambiente de staging (`gmunaro.github.io` + `*.workers.dev`), o cookie `__Host-kinelux_ops_session` usa `SameSite=None; Secure` (cross-site), compatível com Chrome normal; Safari (ITP) e Firefox (Total Cookie Protection) bloqueiam cookies third-party entre domínios distintos.
- Ao publicar no domínio próprio (`kinelux.com.br` + rota do Worker em `api.kinelux.com.br`), o Worker detecta automaticamente o mesmo eTLD+1 e alterna o cookie para `SameSite=Lax; Secure`, funcionando em todos os navegadores (Safari/iOS, Firefox, Chrome).
