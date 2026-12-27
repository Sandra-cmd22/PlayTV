# Checklist do player (legendas e séries)

## Antes de mudar o layout

Testar estas três situações (dev com `npm run dev` e build de produção com `npm run preview`):

| Cenário | O que validar |
|--------|----------------|
| **Série com legenda SRT no Drive** | Segundo link ou `subtitleUrl` no catálogo; menu Legendas lista faixas; texto aparece no vídeo. |
| **Série sem legenda** | Menu mostra “Nenhuma legenda…”; reprodução normal. |
| **Filme** | Sem nome pequeno de série; linha grande = título do filme; sem ícone de episódios. |
| **MKV no Drive** | Aviso amarelo no player; vídeo mudo ou sem play no Safari/TV — validar versão **MP4 H.264 + AAC** no catálogo ([PLAYER-CODECS.md](./PLAYER-CODECS.md)). |

## Worker `/api/drive-subtitle`

Legendas em ficheiros no **Google Drive** em produção dependem do proxy Cloudflare.

1. Raiz do Worker deve listar a rota:

   ```bash
   curl -sS "https://playtv-media-proxy.sandrinhaoliveira86.workers.dev/"
   ```

   Resposta esperada inclui `"/api/drive-subtitle?id="` em `routes`.

2. Se só aparecer `drive-stream` e `drive-media`, o código em `worker/index.ts` **não está publicado**. Na pasta `worker/`:

   ```bash
   npx wrangler deploy
   ```

3. Teste com um `id` real de ficheiro `.srt` partilhado (substitua `FILE_ID`):

   ```bash
   curl -sS -D - -o /tmp/leg.srt \
     "https://playtv-media-proxy.sandrinhaoliveira86.workers.dev/api/drive-subtitle?id=FILE_ID" | head
   ```

   Deve devolver texto (SRT/VTT), não JSON do serviço.

Em **dev**, o Vite expõe `/api/drive-subtitle` localmente (`vite.config.ts`).

## Próximo episódio e lista

- Ao terminar o vídeo de um episódio (exceto o último), o player inicia o seguinte automaticamente.
- Ícone de lista (séries): painel com todos os episódios com link e atalho “Próximo”.

## Melhoria futura: idiomas nas legendas

Quando houver várias faixas, usar rótulos do catálogo (`label`: “Português”, “English”) ou inferir do nome do ficheiro; hoje o `label` do `VideoLink` é o que aparece no menu.