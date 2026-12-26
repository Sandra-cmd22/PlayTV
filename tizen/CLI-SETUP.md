# Tizen CLI 10.0 (web-cli) — Mac + Play-TV

Você baixou o instalador:

`~/Downloads/web-cli_Tizen_SDK_10.0_brazil_macos-64.bin`

Esse arquivo instala **ferramentas de linha de comando** (sem IDE), incluindo empacotamento **WGT**, **sdb** (conexão com a TV) e, após pacotes extras, perfis de certificado Samsung TV.

**Apple Silicon:** use **Rosetta 2** (`sudo softwareupdate --install-rosetta --agree-to-license`) — você já instalou.

---

## 1. Instalar o SDK

No **Terminal.app** (não dentro do sandbox do Cursor), na pasta do projeto:

```bash
cd ~/Desktop/Play-TV
bash scripts/install-tizen-web-cli.sh
```

Ou com caminho explícito:

```bash
bash scripts/install-tizen-web-cli.sh ~/Downloads/web-cli_Tizen_SDK_10.0_brazil_macos-64.bin
```

- Destino padrão: **`~/tizen-studio`**
- Não crie `~/tizen-studio` antes; o instalador cria.
- Ler licença: `chmod +x ~/Downloads/web-cli_*.bin && ~/Downloads/web-cli_*.bin --show-license`

Se o macOS bloquear “Operation not permitted” no Downloads, vá em **Ajustes → Privacidade → Ficheiros e Pastas** e permita o Terminal, ou mova o `.bin` para `~/Desktop/Play-TV/tizen/installer/` e passe esse caminho ao script.

---

## 2. PATH no terminal

Adicione ao **`~/.zshrc`**:

```bash
source ~/Desktop/Play-TV/scripts/tizen-env.sh
```

Abra um terminal novo e verifique:

```bash
tz --version    # Tizen 10 — CLI principal em tools/tizen-core
sdb version     # conexão com a TV
```

Se `tz` não existir, tente `tizen version` (versões mais antigas).

---

## 3. Pacotes Samsung TV

O **web-cli** sozinho é só base Web. Para TV, instale o pacote TV via Package Manager:

```bash
cd ~/Desktop/Play-TV
source scripts/tizen-env.sh
bash scripts/tizen-tv-packages.sh
```

Copie o nome exato (ex. `TV-Samsung-9.0` ou `TV-Samsung.wearable-9.0`) e instale:

```bash
$HOME/tizen-studio/package-manager/package-manager-cli.bin install --accept-license TV-Samsung-9.0
```

(O nome real aparece no `show-pkgs`; ajuste conforme a sua lista.)

---

## 4. Certificado (Developer)

Com pacote **Samsung Certificate Extension** instalado:

1. **GUI (se existir no SDK):**  
   `$HOME/tizen-studio/tools/certificate-generator/bin/certificate-manager`  
   (caminho pode variar; procure em `tools/` por `certificate`.)

2. **Ou** use o assistente da extensão **Tizen** no Cursor após o SDK CLI estar instalado.

Crie perfil **Samsung / TV / Author** e associe o **DUID** da TV (Developer Mode).

Liste perfis (quando `tz` suportar):

```bash
tz security-profiles list
```

O nome do perfil é usado em `-s NomeDoPerfil` ao empacotar.

---

## 5. Play-TV: gerar e assinar WGT

```bash
cd ~/Desktop/Play-TV
npm run package:tizen
source scripts/tizen-env.sh
cd tizen/Play-TV
```

Empacotar e assinar (substitua `PlayTV` pelo nome do seu perfil de certificado):

```bash
tz package -t wgt -s PlayTV -- .
# ou, em SDKs antigos:
# tizen package -t wgt -s PlayTV -- .
```

O `.wgt` sai na pasta do projeto ou em `.buildResult` — veja a mensagem do comando.

---

## 6. Conectar e instalar na TU7020

TV: Developer Mode, IP do Mac, mesma Wi‑Fi.

```bash
sdb connect 192.168.x.x    # IP da TV
sdb devices
tz install -n Play-TV.wgt -t 192.168.x.x -- .
```

---

## Relação com a extensão Cursor

| Ferramenta | Papel |
|------------|--------|
| Extensão **tizen.vscode-tizen-csharp** | UI Build/Run, SDK embutido |
| **web-cli** em `~/tizen-studio` | `tz`, `sdb`, certificado, WGT no terminal |

Você pode usar **só o CLI** para o Play-TV sem depender do Certificate Manager da extensão.

---

## Problemas comuns

| Problema | Solução |
|----------|---------|
| `which tizen` vazio | Normal no SDK 10 — use `tz` após `source scripts/tizen-env.sh` |
| Instalador não abre | Terminal com permissão em Downloads; `chmod +x` no `.bin` |
| TV rejeita app | Certificado + DUID + Developer Mode |
| `required_version` no config.xml | Play-TV usa `5.5`; TV 2020 geralmente aceita — teste na TV |

Fluxo web do app: [VSCODE-SETUP.md](VSCODE-SETUP.md) · [README.md](README.md)