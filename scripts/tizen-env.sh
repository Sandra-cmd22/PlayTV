#!/usr/bin/env bash
# Carrega PATH do Tizen CLI (10.x usa `tz` em tools/tizen-core).
export TIZEN_SDK="${TIZEN_SDK:-$HOME/tizen-studio}"

if [[ ! -d "$TIZEN_SDK" ]]; then
  echo "TIZEN_SDK não encontrado: $TIZEN_SDK" >&2
  echo "Rode: bash scripts/install-tizen-web-cli.sh" >&2
  return 1 2>/dev/null || exit 1
fi

export PATH="$TIZEN_SDK/tools:$TIZEN_SDK/tools/tizen-core:$PATH"

# Compat: algumas versões expõem `tizen` em tools/ide/bin
if [[ -d "$TIZEN_SDK/tools/ide/bin" ]]; then
  export PATH="$TIZEN_SDK/tools/ide/bin:$PATH"
fi