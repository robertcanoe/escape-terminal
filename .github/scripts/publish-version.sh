#!/bin/bash
# Publica la versión del proyecto, con sus novedades de CHANGELOG.md. Cada número se publica una sola vez: si ya
# existe, no hace nada.
# Uso: publish-version.sh
set -euo pipefail

scripts="$(dirname "$0")"
version="$("$scripts/version.py")"
tag="v$version"

if gh release view "$tag" > /dev/null 2>&1; then
  echo "Escape Terminal $version ya está publicada"
  exit 0
fi

gh release create "$tag" --target "$GITHUB_SHA" --title "Escape Terminal $version" --latest \
  --notes "$("$scripts/version.py" notes)"
