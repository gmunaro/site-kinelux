# Kinelux Analytics API + Google OAuth Whitelist (Cloudflare Workers + D1)

Backend publicado na borda da Cloudflare conectado ao banco D1 `kinelux-analytics` (`3d78d4ef-a609-4f40-96f2-ef932734f6df`).

- **Worker URL:** `https://kinelux-analytics-api.openstrut-relato.workers.dev`
- **Healthcheck:** `https://kinelux-analytics-api.openstrut-relato.workers.dev/api/health`
- **OAuth Redirect URI:** `https://kinelux-analytics-api.openstrut-relato.workers.dev/api/auth/callback`
- **Whitelist inicial (D1 + bootstrap):** `gmunaro@gmail.com` (`owner`), `midiamunaro@gmail.com` (`owner`), `caio@kinelux.com.br` (`admin`).

## Como ativar o login Google OAuth (unico passo manual)

1. No Google Cloud Console (`APIs & Services -> Credentials -> Create OAuth Client ID -> Web application`):
   - Authorized JavaScript origins: `https://gmunaro.github.io` e `https://kinelux.com.br`
   - Authorized redirect URI: `https://kinelux-analytics-api.openstrut-relato.workers.dev/api/auth/callback`
2. Grave os dois secrets no Worker:
   ```bash
   # crie um arquivo temporario fora do git com GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET
   cd workers/analytics-api
   bun build-prebuilt.mjs
   cf deploy --prebuilt --secrets-file /caminho/para/oauth-secrets.json
   ```
3. Para adicionar ou trocar o email do Caio a qualquer momento sem redeploy:
   - Pelo proprio painel `/ops-console` (aba **Whitelist OAuth**), ou via SQL:
   ```bash
   cf d1 query 3d78d4ef-a609-4f40-96f2-ef932734f6df --sql "INSERT OR REPLACE INTO oauth_whitelist (email, display_name, role, active, added_by, created_at) VALUES ('email@exemplo.com', 'Caio Alves', 'admin', 1, 'gmunaro', datetime('now'));"
   ```
