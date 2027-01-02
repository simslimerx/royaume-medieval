#!/bin/bash
# bash bati.sh <copie du dépôt avec node_modules> <dossier du site> : le même jeu sert aux deux téléphones, la page lui dit quel côté il est.
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; J="$1"; O="$(cd "$2" && pwd)"
cd "$J"; cp "$ICI/maquette-jeu.html" .; cp "$ICI/maquette.ts" "$ICI/etages-dessin.ts" "$ICI/escaliers-dessin.ts" "$ICI/tuiles-construire.ts" "$ICI/chantier-soussol.ts" "$ICI/chaleur-dessin.ts" "$ICI/incidents-dessin.ts" "$ICI/vieillir-dessin.ts" "$ICI/meubles-neufs.ts" "$ICI/sombre-dessin.ts" "$ICI/coffres-dessin.ts" "$ICI/casier-dessin.ts" "$ICI/pendu-dessin.ts" src/
node scripts/fichier-unique.mjs maquette-jeu; cp dist-fichier/maquette-jeu.html "$O/jeu.html"
node -e 'const fs=require("fs"),[p,c,o]=process.argv.slice(1),d=JSON.parse(fs.readFileSync(c,"utf8"));fs.writeFileSync(o,fs.readFileSync(p,"utf8").replace("/*CONTENU*/null",()=>JSON.stringify(d).replace(/</g,"\\u003c")).replace("/*TITRE*/",()=>d.titre).replace("</title>",()=>`</title>\n<meta name="claude:search" content="${d.recherche}">`).replace("</style>",()=>"#chap{flex-wrap:wrap}#chap button{flex:1 1 17%}@media(min-width:840px){#chap button{flex:1 1 0}}</style>").replace(/jeu-(actuel|nouveau)\.html/g,"jeu.html").replace("{situation:x.vu}","{situation:x.vu,cote:x.f.classList.contains(\"n\")?\"nouveau\":\"actuel\"}"))' "$ICI/../modele/page.html" "$ICI/contenu.json" "$O/index.html"
