# Codecs, MKV e Google Drive no Play-TV

O Play-TV é uma **PWA** com `<video>` HTML5 no navegador do computador. Não usa o player transcodificado do site do Google Drive.

## Drive no browser vs Play-TV

| Onde abre | O que toca |
|-----------|------------|
| **drive.google.com** (player do Google) | Versão **transcodificada** (costuma ser H.264 + AAC estéreo), parecido com YouTube. |
| **Play-TV** (`/api/drive-media`) | Ficheiro **original** no Drive (`usercontent.google.com`), via proxy com suporte a Range. |

Por isso um filme pode **rodar com áudio no Drive** e ficar **mudo ou falhar no app** se o arquivo for MKV, áudio surround (AC3/DTS/TrueHD) ou vídeo HEVC/4K HDR sem decode no dispositivo.

Código relevante: `worker/index.ts`, `src/lib/playbackProbe.ts`, `src/tv/components/PlayScreen.tsx` (aviso amarelo quando o HEAD reporta nome `.mkv`).

---

## Por que MKV costuma falhar na web

1. **Contentor MKV** — Safari (iPhone, macOS, muitas TVs) tem suporte fraco ou nulo a MKV. Na web o padrão é **MP4** ou **HLS** (`.m3u8`).
2. **Áudio AC3 / E-AC3 / DTS / TrueHD** — browsers e WebViews em geral **não licenciam** esses codecs → vídeo sem som ou erro.
3. **DUAL (várias faixas)** — `<video>` simples não escolhe bem trilhas; no catálogo o ideal é **dois links** (PT/EN) ou um MP4 já com a faixa desejada.

## 4K agrava

- Áudio costuma ser ainda mais restrito (DTS-HD, Atmos, TrueHD).
- Vídeo muitas vezes **HEVC (x265)** ou **AV1 10-bit (HDR)** — sem hardware decode → tela preta, travamentos ou não inicia.
- **1080p H.264 (x264)** é o alvo mais seguro para PWA no Chrome/Safari/Firefox.

---

## Checklist para o catálogo (web / PWA)

Antes de publicar um link no `acervo_playtv.json`:

- [ ] Preferir URL **`/file/d/…`** (ficheiro), não só pasta (`/folders/…`), quando possível.
- [ ] Ficheiro **`.mp4`** com vídeo **H.264** e áudio **AAC estéreo (2.0)** para reprodução universal.
- [ ] Evitar **`.mkv`** como única fonte para quem usa browser/TV; manter MKV só se houver **segunda opção MP4** no mesmo título.
- [ ] **Dublado + original**: dois `links[]` com `idioma` `pt-BR` / `en` e labels claros.
- [ ] Depois de trocar ficheiro no Drive, atualizar a URL e correr `npm run catalog:validate`.

Relatório automático de URLs/nomes suspeitos: `npm run catalog:audit-drive` → `docs/catalogo-mkv-web.json`.

---

## Converter no servidor (recomendado)

Se o master é MKV com áudio pesado, **remuxar/transcodificar** antes de subir ao Drive:

```bash
# Vídeo já H.264: copiar vídeo, só converter áudio para AAC estéreo
ffmpeg -i entrada.mkv -c:v copy -c:a aac -b:a 192k -ac 2 saida.mp4

# Vídeo HEVC ou incompatível: recodificar vídeo (exemplo 1080p)
ffmpeg -i entrada.mkv -c:v libx264 -preset medium -crf 20 -c:a aac -b:a 192k -ac 2 saida.mp4
```

Validar no computador (`ffprobe saida.mp4`) e testar no Play-TV em `localhost` antes do deploy Firebase.

### Script no Play-TV (download + remux)

Com `npm run dev` ativo noutro terminal:

```bash
npm run video:remux-drive -- <driveFileId> [nome-base]
# Ex.: Devoradores de Estrelas (MKV no Drive)
npm run video:remux-drive -- 138M_Svc7ukVvcbe_LiZnq0eODaM56XBl project-hail-mary
```

Grava em `~/Desktop/Videos/`. Se o proxy falhar a meio, volte a correr o mesmo comando — retoma o `.mkv` parcial.

---

## Cliente nativo (fora da PWA)

Apps com **VLC**, **MPV** ou players nativos com FFmpeg conseguem MKV e 5.1; o Play-TV no browser continua limitado ao que o `<video>` suporta.

---

## Documentação relacionada

- [CATALOGO-MANUTENCAO.md](./CATALOGO-MANUTENCAO.md) — fluxo de manutenção do JSON.
- [PLAYER-QA.md](./PLAYER-QA.md) — testes manuais do player.
- [CLOUDFLARE-WORKER.md](./CLOUDFLARE-WORKER.md) — proxy Drive em produção.