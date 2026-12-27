# Proxy Drive na Cloudflare (site continua no Firebase)

## Erro “Cannot modify Vite config”

O painel Cloudflare estava com **Framework: Vite**. O `wrangler deploy` tenta alterar o `vite.config.ts` do Play-TV e falha.

**Corrija no painel** (Workers & Pages → **playtv-media-proxy** → **Settings** → **Build**):

| Campo | Valor correto |
|--------|----------------|
| **Root directory** | *(vazio — raiz do repo)* |
| **Framework preset** | **None** (não Vite) |
| **Build command** | `npm ci && npm run cf-worker:build` |
| **Deploy command** | `npx wrangler deploy --config worker/wrangler.toml` |

Não uses `npm run build` nem pasta `dist` neste projeto Cloudflare — isso é o **site** (Firebase). Aqui só sobe o ficheiro `worker/index.ts`.

## Depois do deploy

1. Copie a URL do Worker (ex.: `https://playtv-media-proxy.xxx.workers.dev`).
2. No `.env` do Mac: `VITE_DRIVE_PROXY_BASE=https://playtv-media-proxy.xxx.workers.dev`
3. `npm run build && npx firebase deploy --only hosting`

## Teste rápido

Abrir no browser: `https://SUA-URL.workers.dev` → JSON com `"service": "playtv-media-proxy"`.