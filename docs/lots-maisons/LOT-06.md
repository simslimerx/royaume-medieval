# Lot 6 : les réserves que l’on voit, les coffres et l’or

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 5 (casier, viande, tonneaux) et chapitre 9 (coffres, or, rangements)).

## Ce que tu bâtis

1. Le contenu se voit, à chaque ajout, sans paliers. Casier à vin « Goulots », 24 places, une par bouteille. Viande pendue : barre, couronne et cordes, douze crochets chacune.
2. Trois tonneaux : ouvert 40 (neuf), à robinet 40 pour le vin et la bière (neuf), et le petit, LE tonneau du jeu, qui passe de 16 à 18 places. Le couvercle est posé à côté ; la nourriture s’empile en couches.
3. Maie 80, caisse 40, table à fromages 30 (neuve). Coffres à vêtements, paniers : leur contenu aussi.
4. Coffres d’argent : « Ouvrir » et « Fermer » au toucher, et il reste comme ça (`MeublePose.ouvert`). L’or monte ; les bijoux et les pierres qu’on y voit sont LES VRAIS, rangés dedans, dans des places À PART : aucun coffre ne garde moins de pièces qu’avant. Ouvert ou fermé, l’argent est à l’abri du prêteur.
5. L’or par terre, qui grossit : en tas (deux montagnes qui se rejoignent, avec sommets et crêtes) ou en lingots empilés en croix. Il n’est pas à l’abri du prêteur, mais rien ne se perd. Le sac de 1 500 pièces est un objet qui se pose sur un meuble plat.

## Les décisions qui comptent, à relire mot à mot

Tours 11 à 15 : casier, tonneaux, viande, coffres, or, « dimension réelle », « les bijoux sont mes vrais bijoux ». ABANDONNÉS : foudre, cuve, séchoir, perche de coin, piles d’or, tapis d’or, coffre à vêtements neuf.

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `plein` et `stock` arrivent déjà aux dessins des meubles (`src/jeu/moteur/recolte.ts`, `gardes`) ; aujourd’hui par huitièmes (`huitieme`) : il faut l’unité près pour tes meubles, et pour eux seuls.

## Tes fichiers

**À toi** : `src/rendu/meubles/reserves-pleines.ts`, `tonneaux.ts`, `coffres-pleins.ts`, `or-par-terre.ts`, `src/simulation/tresors.ts`, leurs essais. Départ : `casier-dessin.ts`, `pendu-dessin.ts`, `coffres-dessin.ts`, `variantes-dessin.ts`, `presentoirs-dessin.ts` (la maie, la caisse et les fromages) de la maquette.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `src/donnees/meubles.ts` (**à toi seul dans la première vague** : fiches neuves et capacités), `recettes.ts`, `niveaux-objets.ts`, `src/jeu/moteur/recolte.ts`, `stocks.ts`, `prets.ts`, `bijoux.ts`.

**N’y touche pas** : `moteur.ts`, la lumière, les sept meubles neufs et les présentoirs (lot 7), la recette du lingot (lot 8 : tu ne fais que son dessin par terre).

## Tes essais

- De 0 à plein, un par un : autant d’objets à l’écran que dans la réserve.
- Une ancienne partie dont le tonneau est plein de 16 : rien ne bouge, deux places de plus.
- Pièces et bijoux : ni perdus ni doublés en ouvrant, en déplaçant, en rangeant, en vendant le coffre ; prêteur qui saisit.
- Les dessins passent `tests/dessins/rangements.test.ts` et restent vus d’en haut.

## Les vues à jouer

Vue `reservespleines` : chaque meuble vide, à moitié, plein ; un coffre ouvert ; l’or à 500, 5 000, 30 000 pièces. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

On voit baisser le vin bouteille par bouteille et monter l’or dans le coffre, et les comptes sont justes à la pièce près.

## Règles communes à tous les lots

- Ta branche part du socle. Jamais de pull request, jamais d’envoi sur `claude/admiring-turing-w5sqaq` : rien ne part en ligne avant la réunion de tous les lots.
- Interrupteur : `MAISONS_BRANCHEES` (`src/jeu/interface/ajouts.ts`), ÉTEINT ; il n’est allumé qu’à la réunion. Éteint, le jeu est le même au bit près : aucune empreinte ne bouge. Si une seule bouge, prouve pourquoi AVANT de la refaire.
- `VERSION_ETAT` reste 6, `VERSION_GENERATEUR` reste 3. Tout champ nouveau est facultatif, lu par une fonction `relire…` qui ne lève jamais d’erreur, et son absence veut dire « comme avant ».
- Un manque ralentit, ne tue jamais. Rien ne se perd sans avoir été annoncé ; seule exception voulue : les vivres d’une maison abandonnée.
- Tout se dessine VU D’EN HAUT, avec les pinceaux du jeu (`src/rendu`). Aucun nom ni apparence pris à un autre jeu, nulle part ; aucune image du créateur dans le dépôt ; aucune adresse de courriel.
- Textes du jeu : français simple, apostrophe ’, une phrase par idée. Menus : le carnet `maquettes/DECISIONS-MENUS.md` (branche `claude/maquette-menus`) et `src/jeu/interface/royaume/standard.ts`. « Demander Oui » dès 100 pièces ou pour un geste sans retour.
- Une décision qui ne va pas avec la façon dont le jeu marche : ne tranche pas seul. Écris la question, avec ta recommandation, à la séance de référence (celle de `claude/essai-maisons-vieillissent`), qui la pose au créateur.
- Envois intermédiaires avec `[skip ci]` ; un seul envoi final sans, quand ta suite et tes vues passent sur ta machine. Jamais de test sauté ni relancé « pour voir ».
- Rapport final : le SHA, le passage GitHub, ce qui est vérifié, ce qui ne l’est pas.

## Bâti

- L’or : les pièces restent un seul nombre ; elles se montrent dans les coffres d’abord, puis les sacs, puis le tas, puis sur soi (`src/simulation/tresors.ts`). Décidé par le créateur : « Le coffre d’abord ».
- Le casier à vin et la caisse gardent la taille du jeu. Places pour les bijoux et les pierres, du pot caché au trésor royal : 1, 2, 3, 4, 8, 13, 16, 20, 30.
- Laissé au lot 8 : la ressource du lingot et la fiche du meuble. Son dessin est prêt : `lingotsEnCroix`, trente places (`src/rendu/meubles/or-par-terre.ts`).
- À la réunion (lot 10) : ôter le drapeau `maisons` de `niveaux-objets.ts`, pour que ces meubles soient annoncés à leur niveau. Lire l’or et les réserves sur l’état entier, jamais sur la vue d’un étage.
- Essais : `tests/simulation/tresors.test.ts`, `tests/dessins/reserves-pleines.test.ts`, vue `reservespleines`.
- Interrupteur éteint, le catalogue public est le même qu’en ligne, groupes et rappels compris (`catalogueEnLigne`, essai dans `tests/catalogue.test.ts`).
