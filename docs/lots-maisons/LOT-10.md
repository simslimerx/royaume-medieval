# Lot 10 : la réunion

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (toute la maquette).

## Ce que tu bâtis

1. Une réunion par PARTIE (`docs/PLAN-MAISONS.md`) : réunir ses lots, et eux seuls, avec la tête en ligne du moment, un à la fois, la suite entière entre deux.
2. Allumer : `MAISONS_BRANCHEES` devient `reste('maisons')`, comme les autres morceaux, et `#eteins=maisons` l’éteint pour un essai. Dans le MÊME envoi, `VERSION_DEMEURES` (`src/jeu/contrat.ts`) passe de `VERSION_ETAT` à 7 à la première partie (le créateur a dit oui), puis monte d’un à chaque partie. Attention : la lecture (`src/modele/sauvegarde.ts`) n’accepte aujourd’hui que le numéro EXACT ; à la deuxième partie, elle doit accepter aussi les précédents. `VERSION_ETAT` reste 6.
3. L’Aide, les notices, les dessins de l’Aide ; `docs/CHAPITRES.md`, les `GUIDE.md`, le numéro de version et les nouveautés (dont : les lanternes usent maintenant des bougies, et se portent par la place « Lumière » d’Équipement).
4. Mesurer sur un téléphone modeste : la nuit au village, et un mur que l’on tire jusqu’au bord de l’étage (16 ms par geste sur la machine d’essai ; `couvert` dans `etages-maison.ts`). Relire l’ensemble avec les yeux du créateur : prix, durées, mots, avertissements trop nombreux.
5. La tête va à la séance principale, qui met en ligne avec le « oui » du créateur donné chez elle, pour chaque partie.

## Les décisions qui comptent, à relire mot à mot

Toutes. Refais la liste de ce qu’il a ACCEPTÉ, page par page, et coche ce que le jeu montre vraiment.

## Ce que tu reçois du socle

- Les rapports des dix autres lots, et ce qu’ils disent ne pas avoir vérifié : c’est ta première liste de travail.

## Tes fichiers

**À toi** : `tests/interface/maisons-ensemble.test.ts` et les textes de l’Aide.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : tout, pour corriger.

**N’y touche pas** : rien de neuf : une idée de plus attend la version suivante.

## Tes essais

- Toutes les vieilles parties des essais (`tests/interface/parties-*.json`) s’ouvrent, s’enregistrent, vivent un an ; aucune maison abîmée à l’ouverture, rien de perdu, comptes à l’appui.
- Une partie enregistrée avec les maisons, rouverte avec `#eteins=maisons` : rien ne se perd.
- Téléphone modeste : images par seconde la nuit, au sous-sol, pendant que l’or monte, et dans un village à étages.

## Les vues à jouer

Toutes celles de la « Vérification complète », et celles des lots. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

GitHub est entièrement vert, des vérificateurs indépendants ont joué chaque partie, et le créateur a dit oui.

## Règles communes à tous les lots

- Ta branche part du socle. Jamais de pull request, jamais d’envoi sur `claude/admiring-turing-w5sqaq` : c’est la séance principale qui met en ligne, PAR PARTIES : une partie réunit les lots acceptés et vérifiés, et eux seuls (`docs/PLAN-MAISONS.md`).
- Interrupteur : `MAISONS_BRANCHEES` (`src/jeu/interface/ajouts.ts`), ÉTEINT chez toi ; il n’est allumé qu’à la réunion de ta partie. Éteint, le jeu est le même au bit près : aucune empreinte ne bouge. Si une seule bouge, prouve pourquoi AVANT de la refaire.
- `VERSION_ETAT` reste 6, `VERSION_GENERATEUR` reste 3. Tout champ nouveau est facultatif, lu par une fonction `relire…` qui ne lève jamais d’erreur, et son absence veut dire « comme avant ».
- Un manque ralentit, ne tue jamais. Rien ne se perd sans avoir été annoncé ; seule exception voulue : les vivres d’une maison abandonnée.
- Tout se dessine VU D’EN HAUT, avec les pinceaux du jeu (`src/rendu`). Aucun nom ni apparence pris à un autre jeu, nulle part ; aucune image du créateur dans le dépôt ; aucune adresse de courriel.
- Textes du jeu : français simple, apostrophe ’, une phrase par idée. Menus : le carnet `maquettes/DECISIONS-MENUS.md` (branche `claude/maquette-menus`) et `src/jeu/interface/royaume/standard.ts`. « Demander Oui » dès 100 pièces ou pour un geste sans retour.
- Une décision qui ne va pas avec la façon dont le jeu marche : ne tranche pas seul. Écris la question, avec ta recommandation, à la séance de référence (celle de `claude/essai-maisons-vieillissent`), qui la pose au créateur.
- Envois intermédiaires avec `[skip ci]` ; un seul envoi final sans, quand ta suite et tes vues passent sur ta machine. Jamais de test sauté ni relancé « pour voir ».
- Rapport final : le SHA, le passage GitHub, ce qui est vérifié, ce qui ne l’est pas.
