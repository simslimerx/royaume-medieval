#!/bin/bash
# <dossier de travail>/connus.txt : les sortes de meubles du jeu en ligne, séparées par des virgules.
# bash bati.sh <jeu en ligne> <jeu du lot 7> <dossier de travail> : deux copies du dépôt avec leur node_modules. Le site est dans <dossier de travail>/site.
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; M="$ICI/../modele"; A="$(cd "$1" && pwd)"; B="$(cd "$2" && pwd)"; mkdir -p "$3/site"; T="$(cd "$3" && pwd)"
cp "$ICI/prep.mjs" "$B/prep.mjs"; (cd "$B" && CONNUS="$(cat "$T/connus.txt")" DEST="$T" node prep.mjs); rm "$B/prep.mjs"
bati() { ( cd "$1"; cp "$M/maquette-jeu.html" .; cp "$M/maquette.ts" "$ICI/maquette-situations.ts" src/; cp "$T/bases-$2.json" src/maquette-bases.json; node -p 'JSON.parse(require("fs").readFileSync("src/maquette-bases.json","utf8")).sortes' > src/maquette-base.txt; node scripts/fichier-unique.mjs maquette-jeu; cp dist-fichier/maquette-jeu.html "$T/site/jeu-$2.html"; rm -f maquette-jeu.html src/maquette.ts src/maquette-situations.ts src/maquette-base.txt src/maquette-bases.json ); }
bati "$A" actuel & X=$!; bati "$B" nouveau & Y=$!; wait $X; wait $Y
# Les maisons sont éteintes dans le jeu : la page les allume, à droite seulement.
node -e 'const fs=require("fs"),[p,c,o]=process.argv.slice(1),d=JSON.parse(fs.readFileSync(c,"utf8"));fs.writeFileSync(o,fs.readFileSync(p,"utf8").replace("/*CONTENU*/null",()=>JSON.stringify(d).replace(/</g,"\\u003c")).replace("/*TITRE*/",()=>d.titre).replace("</title>",()=>`</title>\n<meta name="claude:search" content="${d.recherche}">`).replace("jeu-nouveau.html","jeu-nouveau.html#allume=maisons"))' "$M/page.html" "$ICI/contenu.json" "$T/site/index.html"
