#!/bin/bash
# Bâtit la maquette en un seul fichier : bash docs/maquettes/vue-en-biais/bati.sh  ->  dist-fichier/vue-en-biais.html
set -e
cd "$(dirname "$0")/../../.."
trap 'rm -f vue-en-biais.html' EXIT
sed 's#src="./page.ts"#src="/docs/maquettes/vue-en-biais/page.ts"#' docs/maquettes/vue-en-biais/index.html > vue-en-biais.html
node scripts/fichier-unique.mjs vue-en-biais
