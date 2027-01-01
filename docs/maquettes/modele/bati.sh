#!/bin/bash
# Bâtit la maquette : bash docs/maquettes/modele/bati.sh <dossier du jeu en ligne> <dossier du nouveau jeu> <dossier de travail>
# Les deux premiers sont des copies du dépôt (git worktree), avec leur node_modules. Le troisième contient maquette-situations.ts, contenu.json et base.txt
# (une partie d'exemple, `serialiser(etat)` ; jamais la sauvegarde du créateur). Le résultat est dans <dossier de travail>/site.
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; AVANT="$1"; APRES="$2"; T="$(cd "$3" && pwd)"
mkdir -p "$T/site"
bati() { ( cd "$1"; cp "$ICI/maquette-jeu.html" .; cp "$ICI/maquette.ts" "$T/maquette-situations.ts" src/; cp "$T/base.txt" src/maquette-base.txt; node scripts/fichier-unique.mjs maquette-jeu; cp dist-fichier/maquette-jeu.html "$T/site/jeu-$2.html"; rm -f maquette-jeu.html src/maquette.ts src/maquette-situations.ts src/maquette-base.txt ); }
bati "$AVANT" actuel & A=$!; bati "$APRES" nouveau & B=$!; wait $A; wait $B
node -e 'const fs=require("fs"),[p,c,o]=process.argv.slice(1),d=JSON.parse(fs.readFileSync(c,"utf8"));fs.writeFileSync(o,fs.readFileSync(p,"utf8").replace("/*CONTENU*/null",()=>JSON.stringify(d).replace(/</g,"\\u003c")).replace("/*TITRE*/",()=>d.titre))' "$ICI/page.html" "$T/contenu.json" "$T/site/index.html"
