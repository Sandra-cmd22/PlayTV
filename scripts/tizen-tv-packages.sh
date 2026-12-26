#!/usr/bin/env bash
# Lista e instala pacotes TV no SDK CLI (ajuste o nome do pacote conforme show-pkgs).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=tizen-env.sh
source "$SCRIPT_DIR/tizen-env.sh"

PM="$TIZEN_SDK/package-manager/package-manager-cli.bin"
if [[ ! -x "$PM" ]]; then
  echo "Package Manager não encontrado: $PM"
  exit 1
fi

echo "=== Pacotes com 'TV' no nome ==="
"$PM" show-pkgs 2>/dev/null | grep -i tv || true

echo ""
echo "Para instalar (exemplo — substitua pelo nome exato da lista acima):"
echo "  $PM install --accept-license TV-Samsung-9.0"
echo ""
if [[ "${1:-}" != "" ]]; then
  echo "Instalando: $*"
  "$PM" install --accept-license "$@"
fi