# Play-TV — Catálogo local (Fase 1)

App **para o computador no navegador** (visual inspirado no case [Kartina TV no Behance](https://www.behance.net/gallery/219492757/Kartina-TV-Streaming-Platform-UX-UI-Design-Case)): hero cinematográfico, menu lateral com ícones e fileiras horizontais.

O **painel de cadastro** (importar JSON/CSV, TMDB, links) fica separado em `#admin`.

## Como rodar

```bash
npm install
cp .env.example .env
# Cole sua chave TMDB em VITE_TMDB_API_KEY
npm run dev
```

- **Catálogo / player:** http://localhost:5173/
- **Gerenciamento:** http://localhost:5173/#admin

## Persistência

- Primeira visita: carrega seed em `public/data/catalogo_completo.json`.
- Alterações: `localStorage` (`playtv_catalog_v1`).
- **Exportar JSON** (Gerenciar) gera `filmes.json`, `series.json`, `generos.json` e `catalogo_completo.json`.

## CSV

Colunas suportadas:

`tipo,id,titulo,titulo_original,sinopse,ano,generos,tmdb_id,temporada,episodio,link_url,link_label,favorito`

## Google Drive (futuro)

Links do Drive recebem `driveRef.fileId` ao cadastrar a URL. Isso prepara sincronização futura com seu acervo sem baixar vídeos automaticamente.

## Build para produção

```bash
npm run build
npm run preview
```

Sirva a pasta `dist/` no Hosting (Firebase, etc.) ou abra via `preview` no mesmo Mac.

## Firebase (Hosting + Analytics)

1. Copie `.env.example` → `.env` e preencha as variáveis `VITE_FIREBASE_*` (console Firebase → Configuração do app web).
2. Login e deploy:

```bash
npx firebase-tools login
npm run deploy:firebase
```

O site fica em `https://playtv-14591.web.app` (ou `.firebaseapp.com`). Catálogo e `localStorage` continuam como no modelo só-front; Firestore/Auth ficam para uma fase futura se precisar.

**Player Drive em produção:** Worker Cloudflare **à parte** (`playtv-media-proxy`). No `.env`: `VITE_MEDIA_PROXY_URL=https://….workers.dev`, depois `npm run deploy:firebase` (só Hosting). Ver [docs/CLOUDFLARE-WORKER.md](docs/CLOUDFLARE-WORKER.md). Opcional: `functions/` + plano Blaze (legado).
