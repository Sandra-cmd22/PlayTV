# Play-TV multiplataforma

## Fase 3 — Desktop (Electron + mpv)

### Pré-requisitos

- **Node.js** e dependências do projeto (`npm install`).
- **mpv** instalado no sistema (`brew install mpv` no macOS) ou caminho customizado em `PLAYTV_MPV_PATH`.
- **Electron** (devDependency) — instalado via `npm install`.

### Desenvolvimento

1. Terminal A: `npm run dev` (Vite em `http://127.0.0.1:5173`, proxy Drive local).
2. Terminal B: `npm run desktop:dev` (compila `desktop/` e abre o app Electron apontando para o Vite em **`http://localhost:5173`** — no macOS o Vite costuma escutar só em `localhost`, não em `127.0.0.1`).

Variáveis úteis:

| Variável | Descrição |
|----------|-----------|
| `PLAYTV_ELECTRON_DEV=1` | Carrega a UI do dev server (definida pelo script). |
| `PLAYTV_ELECTRON_DEV_URL` | URL do Vite (padrão `http://localhost:5173`). |
| `PLAYTV_MPV_PATH` | Binário mpv (padrão `mpv` no `PATH`). |
| `PLAYTV_MPV_HWDEC` | `auto-fallback` (padrão): tenta HW e, se o tempo avançar sem quadros (`video-params` zerado), recarrega **só esse título** com `hwdec=no`. `auto` = sempre HW. `no` = sempre software (diagnóstico). |

### Comportamento

- Na **PWA**, Drive continua com **Video.js** (`WebPlayerAdapter`).
- No **Electron**, reprodução Drive usa **mpv** (subprocesso + IPC JSON) via `DesktopMpvPlayerAdapter`.
- A URL de stream é a mesma do Worker/proxy (`/api/drive-media`), com suporte HTTP Range no mpv.

### Build desktop (arquivo estático)

```bash
npm run desktop:start
```

(`build:desktop:ui` usa `base: './'` para assets em `file://` + compila o main + abre Electron.)

Dev: `npm run dev` + `npm run desktop:dev`.

### Limitações da Fase 3 (POC)

- Empacotamento `.dmg` / `.exe` não incluído (Fase 5).
- mpv embutido via `wid` na janela — pode exigir ajuste visual (transparência) por SO.
- Faixas de áudio embutidas e `playbackRate` ainda não expostos no chrome.
- Validação real de MKV/AC3/HEVC depende do build mpv/ffmpeg local.