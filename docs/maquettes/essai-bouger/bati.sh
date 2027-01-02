#!/bin/bash
# bash bati.sh <jeu en ligne> <jeu du lot 1, copie jetable> <dossier de travail> : deux copies du dépôt avec leur node_modules. La seconde reçoit `patch.mjs`. Le site est dans <dossier de travail>/site.
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; M="$ICI/../modele"; A="$(cd "$1" && pwd)"; B="$(cd "$2" && pwd)"; mkdir -p "$3/site"; T="$(cd "$3" && pwd)"
(cd "$B" && git checkout -q . ); node "$ICI/patch.mjs" "$B"
cp "$ICI/prep.mjs" "$B/prep.mjs"; (cd "$B" && DEST="$T" node prep.mjs); rm "$B/prep.mjs"
bati() { ( cd "$1"; cp "$M/maquette-jeu.html" .; cp "$M/maquette.ts" "$ICI/maquette-situations.ts" src/; cp "$T/base-$2.txt" src/maquette-base.txt; cp "$T/lieux.json" src/maquette-lieux.json; if [ $2 = actuel ]; then echo 'export {};' > src/modele/chantier-etages.ts; fi
  node scripts/fichier-unique.mjs maquette-jeu; cp dist-fichier/maquette-jeu.html "$T/site/jeu-$2.html"; rm -f maquette-jeu.html src/maquette.ts src/maquette-situations.ts src/maquette-base.txt src/maquette-lieux.json; if [ $2 = actuel ]; then rm src/modele/chantier-etages.ts; fi ); }
bati "$A" actuel & X=$!; bati "$B" nouveau & Y=$!; wait $X; wait $Y
if [ -f "$ICI/contenu.json" ]; then node -e 'const fs=require("fs"),[p,c,o]=process.argv.slice(1),d=JSON.parse(fs.readFileSync(c,"utf8"));fs.writeFileSync(o,fs.readFileSync(p,"utf8").replace("/*CONTENU*/null",()=>JSON.stringify(d).replace(/</g,"\\u003c")).replace("/*TITRE*/",()=>d.titre).replace("</title>",()=>`</title>\n<meta name="claude:search" content="${d.recherche}">`).replace("jeu-nouveau.html","jeu-nouveau.html#allume=maisons,niveaux"))' "$M/page.html" "$ICI/contenu.json" "$T/site/index.html"; fi
