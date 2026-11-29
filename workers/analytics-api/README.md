# Kinelux Analytics API + Google OAuth Whitelist (Cloudflare Workers + D1)

Backend leve na borda da Cloudflare (plano gratuito) responsavel por:
1. Coletar telemetria completa do site (`POST /api/collect`).
2. Autenticar administradores via **Google OAuth 2.0** (`GET /api/auth/login` e `GET /api/auth/callback`) validando `email_verified === true` e conferindo o email na tabela `oauth_whitelist` (mais `OAUTH_BOOTSTRAP_EMAILS` de seguranca).
3. Servir analytics agregados, gestao da whitelist e log de auditoria em `/api/admin/*` apenas para sessoes com cookie `HttpOnly` assinado via HMAC-SHA256.

## Passo a passo para ativar em producao

1. Crie o banco D1 e aplique o schema:
   ```bash
   bunx wrangler d1 create kinelux-analytics
   # copie o database_id retornado para wrangler.toml
   bunx wrangler d1 execute kinelux-analytics --remote --file=./schema.sql
   ```

2. No Google Cloud Console (APIs & Services -> Credentials -> Create OAuth Client ID -> Web application):
   - Authorized redirect URI: `https://<seu-worker>.workers.dev/api/auth/callback`

3. Configure os secrets no Worker:
   ```bash
   bunx wrangler secret put GOOGLE_CLIENT_ID
   bunx wrangler secret put GOOGLE_CLIENT_SECRET
   bunx wrangler secret put SESSION_SECRET
   ```

4. Ajuste os emails finais em `OAUTH_BOOTSTRAP_EMAILS` no `wrangler.toml` (seu email e o email do Caio) e publique:
   ```bash
   bunx wrangler deploy
   ```

5. No repositorio GitHub (`Settings -> Secrets and variables -> Actions -> Variables`), crie a variavel:
   - `VITE_ANALYTICS_API_URL = https://<seu-worker>.workers.dev`
   No proximo deploy, o site enviara eventos globais para o D1 e `/ops-console` exigira login Google OAuth contra a whitelist server-side.
