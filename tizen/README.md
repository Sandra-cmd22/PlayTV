# Play-TV — Samsung Tizen (WGT)

Versão instalável para Smart TV Samsung, compartilhando o mesmo código React da web (`src/tv/`). O build web (`npm run build`) **não é alterado** (`base: /`).

**Modelo alvo documentado:** Crystal UHD **TU7020** (UN58TU7020GXZD). A compatibilidade real do `.wgt` só pode ser confirmada na TV após instalação e testes.

## Pré-requisitos

- **VS Code / Cursor:** extensão [Tizen](https://marketplace.visualstudio.com/items?itemName=tizen.vscode-tizen-csharp) (`tizen.vscode-tizen-csharp`) e, para Samsung TV, [Tizen TV Extension](https://marketplace.visualstudio.com/items?itemName=samsungtvsdk.tv-vscode-tizen) — passo a passo em **[VSCODE-SETUP.md](VSCODE-SETUP.md)**
- **Alternativa:** [Tizen Studio](https://developer.samsung.com/smarttv/develop/getting-started/setup-sdk/installing-tv-sdk.html) com extensão **TV**
- TV na mesma rede, **Developer Mode** ativo e IP do PC cadastrado (Apps → 12345)
- Node.js 20+ no Mac/PC (para build do front)

## Comandos (raiz do repositório)

```bash
# Web (inalterado)
npm run build
npm run preview

# Tizen: compila com base ./ + copia assets para tizen/Play-TV/
npm run package:tizen

# Só validar estrutura do widget (após package:tizen)
npm run validate:tizen
```

O widget empacotável fica em **`tizen/Play-TV/`** (ao lado de `config.xml`):

- `index.html`, `assets/`
- `data/`, `catalogo/` (JSON do catálogo)
- `icon.png` (gerado do `favicon.svg` no macOS via `sips`, se ainda não existir)

## Abrir no Tizen Studio

1. **File → Open Project from File System** → selecione a pasta `tizen/Play-TV` (contém `config.xml` e `.tproject`).
2. Confirme o perfil **tv-samsung-5.5** (ajuste se sua TV exigir 6.0+ no `config.xml` → `required_version`).
3. Rode **`npm run package:tizen`** no terminal **antes** de empacotar, para atualizar `index.html` e JSON.

## Certificado de desenvolvedor

1. **Tools → Certificate Manager** → **+** → Samsung → **TV** → crie um perfil de autor (**author**).
2. No assistente, associe o DUID da TV (Developer Mode mostra o DUID).
3. Para testes locais, use perfil de **developer** (author + distributor de teste conforme assistente Samsung).

## Empacotar WGT

1. Clique direito no projeto **Play-TV** → **Build Signed Package** (ou **Project → Build Signed Package**).
2. Ou via CLI (com variáveis do SDK no PATH):

```bash
cd tizen/Play-TV
tizen package -t wgt -s <NOME_DO_PERFIL_CERTIFICADO> -- .
```

O arquivo `.wgt` costuma sair em `tizen/Play-TV/.buildResult/` ou pasta de output do Studio.

## Instalar na TV (rede local)

1. **Connection Manager** (Tizen Studio): **+** → IP da TV (ex. `192.168.1.xx`) → conectar.
2. **Run As → Tizen Web Application** no projeto, ou:

```bash
tizen install -n Play-TV.wgt -t <DEVICE_SERIAL> -- .
```

3. No menu Apps da TV, abra **Play-TV**.

## TMDB na TV

Copie sua chave para build Tizen (opcional):

```bash
grep VITE_TMDB_API_KEY .env >> .env.tizen
```

O Vite carrega `.env.tizen` em `--mode tizen`. A chave fica embutida no bundle (mesmo comportamento da web).

## Controle remoto (Etapa B — preparação)

O módulo `src/tv/platform/tizenRemote.ts` só instala listeners quando `VITE_PLATFORM=tizen`. Na web, é **no-op**. A navegação espacial ainda será implementada em etapa futura via `subscribeTizenRemote()`.

## Limitações conhecidas (não validado na TU7020 ainda)

- React 19 + ES modules exigem motor WebKit recente; TVs muito antigas podem falhar.
- Reprodução via iframe (Drive, Gofile, YouTube) pode não funcionar na TV.
- Navegação por controle remoto completa ainda não implementada.
- Tamanho do acervo + `localStorage` pode pressionar memória na primeira carga.

## Estrutura

```
tizen/
  Play-TV/
    config.xml      # manifest WGT
    .tproject       # import Tizen Studio
    index.html      # gerado — não versionar (ver .gitignore)
    icon.png
    assets/
    data/
    catalogo/
```