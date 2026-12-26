# Play-TV no VS Code / Cursor — Samsung Tizen TV

Guia alinhado ao fluxo oficial da **Visual Studio Code Extension for Tizen** + TV. Use na **raiz do repositório** Play-TV ou abra a pasta `tizen/Play-TV` como workspace do widget.

---

## 1. Instalar a extensão do Tizen

1. Abra o **Cursor** ou **VS Code**.
2. **Extensões** (`Cmd + Shift + X` no Mac).
3. Instale:
   - **Tizen Extension** — publicador `tizen`, ID `tizen.vscode-tizen-csharp` (nome: *Visual Studio Code Extension for Tizen*).
   - **Tizen TV Extension** (opcional mas recomendado para Samsung TV) — procure **“Tizen TV”** com publicador **`samsungtvsdk`**. Se o Marketplace do Cursor não listar, instale pelo [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=samsungtvsdk.tv-vscode-tizen) ou use a extensão core apenas (muitos fluxos de Web TV funcionam só com `tizen.vscode-tizen-csharp`).

Via terminal (quando `code` apontar para o Cursor):

```bash
code --install-extension tizen.vscode-tizen-csharp
# Se disponível no seu marketplace:
# code --install-extension samsungtvsdk.tv-vscode-tizen
```

No seu Mac, a extensão **Tizen Extension** (`tizen.vscode-tizen-csharp`) **já aparece instalada** se você rodar `code --list-extensions | grep -i tizen`.

4. Na **primeira abertura**, a extensão Tizen pede uma **pasta para o SDK** e faz o download do **Baseline SDK** e pacotes necessários. Aceite o caminho sugerido ou escolha um disco com espaço (~vários GB).

**Verificação:** o ícone **Tizen** aparece na **Activity Bar** (barra lateral esquerda).

> **Play-TV:** isso não substitui o build React. Antes de cada run/empacote na TV, gere o widget atualizado (passo 5 abaixo).

---

## 2. Modo desenvolvedor na TV (TU7020 e compatíveis)

1. Na Samsung, abra a **loja de Apps**.
2. No controle remoto, digite **`12345`**.
3. Ative **Developer mode**.
4. Em **Host PC IP**, informe o **IP do Mac** na mesma rede Wi-Fi (ex.: `192.168.0.xx` — em *Preferências do Sistema → Rede*).
5. **Reinicie a TV** (segure o botão de energia até desligar e ligar de novo).

**Verificação:** no topo da tela de Apps deve aparecer **Developer Mode**.

---

## 3. Certificado Tizen (obrigatório em TV real)

1. Na barra **Tizen**, abra o **Certificate Manager**.
2. Crie um perfil **Developer** (Samsung / TV).
3. Informe o **DUID** da TV quando solicitado (costuma aparecer no painel Developer Mode).

**Verificação:** o perfil aparece na lista e pode ser marcado como **ativo** para assinatura.

Sem certificado válido, a TV **bloqueia** a instalação do `.wgt`.

---

## 4. Conectar a TV (Device Manager)

1. Mac e TV na **mesma rede Wi-Fi**.
2. Na extensão Tizen, abra **Device Manager** (ou use **SDB**).
3. Adicione o **IP da TV** e conecte.

**Verificação:** status **Connected** na lista de dispositivos.

---

## 5. Compilar o Play-TV e enviar para a TV

### 5.1 Gerar o conteúdo web do widget

Na **raiz** do repositório Play-TV:

```bash
npm install
npm run package:tizen
npm run validate:tizen
```

Isso compila com `base: './'`, copia `index.html`, `assets/`, `data/` e `catalogo/` para `tizen/Play-TV/`.

Opcional (TMDB na TV):

```bash
grep VITE_TMDB_API_KEY .env >> .env.tizen
npm run package:tizen
```

### 5.2 Abrir o projeto no VS Code / Cursor

- **Opção A:** abra a pasta **`tizen/Play-TV`** (contém `config.xml`).
- **Opção B:** abra a raiz Play-TV e use a subpasta `tizen/Play-TV` como alvo do run da extensão.

### 5.3 Build e Run na TV

1. Clique com o botão direito no projeto **Play-TV** (ou use a barra Tizen).
2. Escolha **Build Signed Package** / **Run** ou **Install** e selecione a **TV conectada**.

**Verificação:** o app abre na TV e permanece em **Meus Apps**.

Se o Studio/extensão sobrescrever arquivos, rode **`npm run package:tizen`** de novo antes de reinstalar.

---

## Resolução de problemas

| Sintoma | Ação |
|--------|------|
| Tela branca no app | Confirme `npm run package:tizen` e caminhos `./assets/` no `index.html`. |
| Catálogo vazio | Verifique `tizen/Play-TV/data/` e `catalogo/` após o package. |
| Instalação recusada | Certificado Developer + DUID da TV. |
| TV não conecta | Mesma rede, firewall do Mac, reiniciar TV após Developer Mode. |

Documentação complementar: [README.md](README.md) (Tizen Studio / CLI).

---

## Alternativa: CLI que você baixou (`web-cli_Tizen_SDK_10.0_….bin`)

Se a extensão não mostrar certificado, instale o SDK no Terminal e use `tz` / `sdb`:

```bash
bash scripts/install-tizen-web-cli.sh ~/Downloads/web-cli_Tizen_SDK_10.0_brazil_macos-64.bin
source scripts/tizen-env.sh
```

Guia completo: **[CLI-SETUP.md](CLI-SETUP.md)**.

---

## O que não dá para automatizar daqui

- Ativar Developer Mode na TV física.
- Criar certificado no Certificate Manager (exige sua conta Samsung / TV).
- Confirmar que o `.wgt` roda na **UN58TU7020GXZD** — só após install real na etapa 5.