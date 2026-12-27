# Play-TV — Catálogo local (Fase 1)

App **só para Smart TV** (visual inspirado no case [Kartina TV no Behance](https://www.behance.net/gallery/219492757/Kartina-TV-Streaming-Platform-UX-UI-Design-Case)): hero cinematográfico, menu lateral com ícones, fileiras horizontais e foco para controle remoto.

O **painel de cadastro** (importar JSON/CSV, TMDB, links) fica separado em `#admin`.

## Como rodar

```bash
npm install
cp .env.example .env
# Cole sua chave TMDB em VITE_TMDB_API_KEY
npm run dev
```

- **TV / catálogo:** http://localhost:5173/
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

## Build para TV / navegador

```bash
npm run build
npm run preview
```

Sirva a pasta `dist/` no dispositivo ou copie os JSON exportados para o app player.

## Firebase (Hosting + Analytics)

1. Copie `.env.example` → `.env` e preencha as variáveis `VITE_FIREBASE_*` (console Firebase → Configuração do app web).
2. Login e deploy:

```bash
npx firebase-tools login
npm run deploy:firebase
```

O site fica em `https://playtv-14591.web.app` (ou `.firebaseapp.com`). Catálogo e `localStorage` continuam como no modelo só-front; Firestore/Auth ficam para uma fase futura se precisar.

**Player Drive em produção:** Worker Cloudflare **à parte** (`playtv-media-proxy`). No `.env`: `VITE_MEDIA_PROXY_URL=https://….workers.dev`, depois `npm run deploy:firebase` (só Hosting). Ver [docs/CLOUDFLARE-WORKER.md](docs/CLOUDFLARE-WORKER.md). Opcional: `functions/` + plano Blaze (legado).

## Samsung Tizen (WGT)

Versão instalável separada, sem alterar o build web acima. Ver **[tizen/README.md](tizen/README.md)** e instalação na TV via VS Code em **[tizen/VSCODE-SETUP.md](tizen/VSCODE-SETUP.md)**.

```bash
npm run package:tizen   # build:tizen + copia para tizen/Play-TV/
npm run validate:tizen    # checagem de estrutura
```