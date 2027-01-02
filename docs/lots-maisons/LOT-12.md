# Lot 12 : ce qui se déplace une fois bâti

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (la page d’essai `docs/maquettes/essai-bouger/` : `patch.mjs` dit où brancher, mais ce n’est qu’un essai, pas le code à garder).

## Ce que tu bâtis

1. Maison bâtie : rien à faire, elle ne se déplace déjà plus.
2. Porte, fenêtre : on la TIRE. La neuve devient un chantier là où on la lâche ; l’ancienne sert jusqu’à ce que la neuve soit bâtie, puis se démolit toute seule (moitié rendue) et le mur se rebouche. Changer seulement de modèle : pareil, sur place. Si elle est encore en chantier, elle glisse librement.
3. Murs : tous les murs tirés se bâtissent ensemble ; chaque ancien tient jusqu’à ce que le neuf soit monté. Personne d’enfermé, jamais de maison sans sortie.
4. Sol d’une maison bâtie : un chantier, au prix entier ; l’ancien rend la moitié.
5. Escalier, échelle : pas de « Déplacer ». Le neuf d’abord, l’ancien démoli après ; personne de bloqué en haut.
6. Meubles lourds : plus de « Déplacer » ni de « Ranger » ; « Démonter », avec « Oui », rend la moitié. Plein : ce qu’il contient est posé à côté, après l’avoir dit. La liste (`SUR_PLACE` de `patch.mjs`) : tous les feux, bain de pierre, bassin de marbre, comptoirs de pierre et de marbre, évier, plan carrelé, office royal, table et bureau de marbre, casiers de pierre et de marbre, cave voûtée, cuve à bière, coffre-fort scellé, armoire forte. Le foyer de départ compris.
7. Meubles qui se portent, même grands, même pleins : on les tire, et QUELQU’UN va les porter ; cela prend du temps, davantage pour un grand. Tant que personne ne l’a pris, il reste à sa place et son ombre montre où il va ; Annuler ne coûte rien. Un meuble pas encore fait se déplace librement.
8. Dehors : puits, fontaine, statue, kiosque, moulins, fours, serres, pressoir… comme la maison : « Démolir ». Arbres et fleurs : rien ne change.
9. Tout ce qui se trace (clôtures, murets, haies, portails, ponts, chemins et sols peints, murs seuls) coûte des matériaux et du travail : c’est `activerOuvrages`, qui existe déjà. Une clôture bâtie ne se tire plus. Ce qui est déjà tracé est tenu pour bâti, sans rien payer.
10. Quelqu’un dort dans la pièce ou se sert de la chose : les travaux attendent. Six heures de jeu pour changer d’avis, comme aujourd’hui.

## Les décisions qui comptent, à relire mot à mot

« une fois la maison construit en totalité… », « Escalier détruit et reconstruit », « L’essai de ce qui se déplace une fois bâti est FINI » et la ligne des clôtures.

## Ce que tu reçois du socle

- Les chantiers comparent déjà le plan et ce qui est bâti (`src/simulation/chantiers.ts`, `DELAI_DEMOLITION`, `TAUX_DEMOLITION`) : sers-t’en. Attention : ses postes se comptent par SORTE (`portes/porte/<style>`), donc une porte déplacée au même style n’y fait aujourd’hui aucun chantier.
- `ouvrages.ts`, `troncons.ts` et `activerOuvrages` (GUIDE de `src/simulation`, « Brancher les ouvrages au mètre ») : jamais allumés dans le vrai jeu, à relire et à essayer à fond. Pas de retour en arrière possible.
- Du lot 1 : les escaliers. Du lot 7 : « Ranger ».

## Tes fichiers

**À toi** : `src/donnees/sur-place.ts` (la liste, et rien d’autre), `src/simulation/porter-meuble.ts`, `src/simulation/ouvertures-rebaties.ts`, leurs essais.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `chantiers.ts`, `contrat.ts`, `sauvegarde.ts`, `outils/deplacer.ts`, `actions.ts`, `construire/ligne.ts` (le prix, qui dit encore « Gratuit »), `morceaux.ts` (`activerOuvrages`).

**N’y touche pas** : l’étage et l’escalier eux-mêmes (lot 1), la réserve (lot 7).

## Tes essais

- Comptes exacts : chaque matériau pris, rendu (moitié) ou annulé (tout), pour chaque cas.
- La seule porte tirée ailleurs, le seul escalier refait, quatre murs à la fois : personne d’enfermé, jamais de maison ouverte au froid.
- Le porteur meurt de faim ? Non : il va manger, et le meuble reste là où il est. Meuble vendu, rangé, maison démolie pendant le trajet : rien de perdu.
- Ancienne partie : clôtures, ponts, chemins et murs déjà là restent, gratuits, et rien ne bouge ; une partie neuve peut encore clore ses bêtes la première saison avec ce qu’elle a.
- Éteint : identique à l’octet.

## Les vues à jouer

Crée la vue `bouger` : porte, mur, sol, escalier, table portée, bain démonté, puits, clôture. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

Les douze écrans de la page d’essai se jouent pour de vrai dans le jeu, avec des prix et des comptes justes.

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
