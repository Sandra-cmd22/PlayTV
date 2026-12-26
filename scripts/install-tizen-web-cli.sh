#!/usr/bin/env bash
# Instala o Tizen Web CLI a partir do .bin baixado (Samsung / download.tizen.org).
# Uso: bash scripts/install-tizen-web-cli.sh
#      bash scripts/install-tizen-web-cli.sh /caminho/para/web-cli_....bin

set -euo pipefail

INSTALLER="${1:-$HOME/Downloads/web-cli_Tizen_SDK_10.0_brazil_macos-64.bin}"
TIZEN_SDK="${TIZEN_SDK:-$HOME/tizen-studio}"

if [[ ! -f "$INSTALLER" ]]; then
  echo "Instalador não encontrado: $INSTALLER"
  echo "Passe o caminho do .bin como argumento ou coloque o arquivo em Downloads."
  exit 1
fi

if [[ -d "$TIZEN_SDK" ]] && [[ -x "$TIZEN_SDK/tools/tizen-core/tz" || -x "$TIZEN_SDK/tools/tizen-cli/bin/tizen" ]]; then
  echo "Parece que o SDK já existe em: $TIZEN_SDK"
  echo "Remova a pasta ou defina TIZEN_SDK=/outro/caminho para reinstalar."
  exit 1
fi

echo "Instalador: $INSTALLER"
echo "Destino:    $TIZEN_SDK"
echo ""
echo "Licença (resumo): execute só para ler:"
echo "  chmod +x \"$INSTALLER\" && \"$INSTALLER\" --show-license"
echo ""

chmod +x "$INSTALLER"
"$INSTALLER" --accept-license "$TIZEN_SDK"

echo ""
echo "Instalação concluída em $TIZEN_SDK"
echo "Adicione ao ~/.zshrc:"
echo "  source \"$PWD/scripts/tizen-env.sh\""
echo ""
echo "Depois instale pacotes TV (nomes podem variar):"
echo "  source scripts/tizen-env.sh"
echo "  \"\$TIZEN_SDK/package-manager/package-manager-cli.bin\" show-pkgs | grep -i tv"
echo ""
echo "Veja tizen/CLI-SETUP.md para certificado, sdb e WGT do Play-TV."