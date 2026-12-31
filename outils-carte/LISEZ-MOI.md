La carte des fabrications, lue dans les tables du jeu : `carte-fabrications.html` (un seul fichier, à ouvrir dans un navigateur).
La refaire quand le jeu change : `npm ci`, puis `git fetch origin claude/admiring-turing-w5sqaq`, puis `node outils-carte/generer.mjs` (`--garder-images` si seule la présentation change).
La vérifier : `node outils-carte/verifier.mjs` (trois chaînes comptées à la main, quatre tailles d'écran, filtres, recherche, aucun appel réseau).
