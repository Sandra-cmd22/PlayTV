# Proxy Drive (Cloudflare) + app (Firebase)

Dois deploys **separados** — não misturar.

| O quê | Onde |
|--------|------|
| Site Play-TV (`dist/`) | Firebase Hosting → `npm run deploy:firebase` |
| Proxy Drive (`worker/index.ts` só) | Worker `playtv-media-proxy` → `npx wrangler deploy` no repo do Worker |

O Firebase **não** faz rewrite para URL externa; o app chama `workers.dev` direto (CORS `*` no Worker).

## URL do proxy

`https://playtv-media-proxy.sandrinhaoliveira86.workers.dev`

Rotas: `/api/drive-stream?id=`, `/api/drive-media?id=` e `/api/drive-subtitle?id=` (opcional `&resourcekey=` para links do catálogo). Legendas SRT/VTT no player usam **drive-subtitle** em produção.

Se vir `{"error":"drive_not_streamable"}`, o arquivo no Drive está inacessível (removido, privado ou link antigo). Atualize o `worker/index.ts` neste repo e rode **`npx wrangler deploy`** no projeto Cloudflare **playtv-media-proxy**.

## App Vite

No `.env` ou `.env.production` (antes do `npm run build`):

```env
VITE_MEDIA_PROXY_URL=https://playtv-media-proxy.sandrinhaoliveira86.workers.dev
```

Sem barra no final. O código está em `src/lib/googleDriveResolve.ts`.

## Worker na Cloudflare (este repo ou pasta à parte)

- **Não** usar preset Vite no Workers Builds.
- **Build:** `npm run cf-worker:build` (no-op) ou vazio na pasta só-Worker.
- **Deploy:** `npx wrangler deploy --config worker/wrangler.toml`
- Sem `[assets]`, sem `vite build` no deploy do Worker.

## CORS

`Access-Control-Allow-Origin: *` está ok para vídeo público. Para restringir ao Firebase, no Worker troque `*` por `https://playtv-14591.web.app` (e preview domains se usar).