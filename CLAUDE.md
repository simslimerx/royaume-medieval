# Notes de travail

Ces notes sont lues au début de chaque séance de travail sur ce dépôt.

## Aller vite
- Pour tout travail qui se découpe, ouvrir plusieurs séances en parallèle (une par rubrique ou par page), chacune sur sa branche `claude/essai-…`, puis réunir.
- Faire tourner les vérifications longues sur GitHub (workflow « Vérification complète », lancé par un envoi sur une branche `claude/essai-…`) plutôt que sur la machine de travail.
- GitHub ne lance qu'une vingtaine de machines à la fois : un envoi intermédiaire sur une branche d'essai porte `[skip ci]` dans son message ; seul l'envoi FINAL d'un lot (prêt à être relu et mis en ligne) lance la vérification complète. Ne jamais relancer un passage pour « voir » : jouer d'abord la suite et les vues sur sa machine.
- Pour une contre-vérification, ouvrir des vérificateurs indépendants en parallèle (un par partie du jeu), qui ne corrigent rien et rapportent.
- Ne jamais attendre en silence : si une séance ne répond pas en dix minutes sur un point qui en bloque d'autres, la relancer ou confier le point ailleurs.
- Archiver une séance dès qu'elle a fini et que son travail est réuni.

## Mettre en ligne
- Seule la branche `claude/admiring-turing-w5sqaq` met le jeu en ligne. Les branches `claude/essai-…` ne mettent rien en ligne.
- Ce qui transporte ou range des ressources, ou touche aux règles (`src/simulation`, `src/modele`, `src/donnees`) : GitHub vert ET vérificateur indépendant AVANT la mise en ligne.
- L'affichage et les menus : en ligne dès que GitHub est vert, vérification après.
- Relancer un essai jusqu'au vert n'est pas une vérification : chercher la cause.
- Une ancienne partie doit toujours s'ouvrir : `VERSION_ETAT` et `VERSION_GENERATEUR` ne changent pas.

## Avec le créateur
- Répondre en français simple : il n'est pas développeur.
- Tester soi-même avant d'affirmer.
- Le prévenir à chaque version en ligne, avec son contenu.
- Les menus suivent le carnet `maquettes/DECISIONS-MENUS.md` (branche `claude/maquette-menus`) ; règle commune « Demander Oui » avant une dépense de 100 pièces ou plus ou un geste sans retour.

## Avant de changer un menu ou un affichage
- La méthode entière, du cahier à la mise en ligne, et un modèle de page prêt à servir : `docs/METHODE-MAQUETTE.md` (le créateur veut la garder pour tous ses projets).
- Présenter d'abord une maquette au créateur : une page HTML interactive, au format téléphone, avec à gauche le modèle actuel du jeu (tel qu'en ligne) et à côté le modèle proposé en trois versions. Il choisit, ensuite seulement on construit.
- La maquette respecte les standards du carnet `maquettes/DECISIONS-MENUS.md`.
- Tout ce qu'on montre au créateur pour qu'il juge un écran (maquette avant de construire, ou aperçu d'un écran construit) est une page HTML interactive où il touche et choisit lui-même : versions sélectionnables, boutons qui réagissent. Jamais une planche d'images seule ; des captures peuvent l'accompagner, pas la remplacer.
- Cette page montre toujours deux téléphones CÔTE À CÔTE, sur la même ligne : à GAUCHE l'écran tel qu'il est en ligne aujourd'hui, à DROITE ce qu'on propose (avec ses versions à choisir s'il y en a). Les deux se touchent ; la même situation s'ouvre des deux côtés. Jamais d'onglets ni l'un sous l'autre : sur un écran étroit, les deux téléphones rapetissent ensemble pour tenir côte à côte, et un toucher agrandit celui qu'on veut essayer.
- Les questions au créateur sont dans la page elle-même, à cocher, et la réponse RECOMMANDÉE est mise en évidence (marquée « Recommandé », en premier, déjà cochée). La page a une partie à part, « Mes choix », qui réunit TOUS les choix faits (la version retenue et chaque réponse) sur un seul écran, avec UN SEUL bouton « Copier mes choix » : il copie tout en une fois, dans un texte court à coller dans la conversation.
- Cela vaut pour tout changement de présentation, pas pour une simple correction (mot coupé, accord, zone de toucher trop petite).
- Ajouter une vue ordinateur seulement quand le changement s'y voit différemment.

## Signer son travail

Chacun signe de son vrai nom : chaque session, chaque agent termine ses commits par sa propre ligne `Co-Authored-By` et le lien de sa propre session. On ne récrit jamais la signature d'un autre.
