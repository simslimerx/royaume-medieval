#!/bin/bash
# bash bati.sh <copie du dépôt avec node_modules> <dossier du site> : le même jeu sert aux deux téléphones.
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; J="$1"; O="$(cd "$2" && pwd)"
cd "$J"; cp "$ICI/maquette-jeu.html" .; cp "$ICI/maquette.ts" "$ICI/etages-dessin.ts" src/
node scripts/fichier-unique.mjs maquette-jeu; cp dist-fichier/maquette-jeu.html "$O/jeu.html"; cp "$ICI/index.html" "$O/index.html" 2>/dev/null || true
