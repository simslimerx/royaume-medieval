# Lot 9 : la fiche d’une maison

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 10 ; `fiche-maison.ts` y est déjà bâtie avec les vraies pièces de Royaume).

## Ce que tu bâtis

Dans Royaume, Domaine, Maisons, « Voir » devient « Gérer » et ouvre la fiche, une page intérieure sur un seul écran :
1. en haut, la flèche et le nom ; à droite « Voir sur la carte » ;
2. le toit ou la maison à réparer, dans un cadre rouge, SEULEMENT s’il y a un problème ;
3. les quatre niveaux sur une rangée, chacun avec sa flamme de couleur ; rien si la maison n’a que le bas ;
4. le plan du niveau choisi, couleurs de la chaleur dessus. La petite flamme (24 pixels à l’œil, 44 pour le doigt) les montre ou les cache ; + et −, ou deux doigts, grossissent ; un doigt fait glisser ;
5. une ligne sur ce niveau ;
6. cinq rangées fermées : Qui habite ici, Rangé ici, Agrandir, Son nom, Entretien (Mes gens ou Moi).
Le nom suit la règle du jeu : pas de pancarte, pas de nom (`lieux.ts`).

## Les décisions qui comptent, à relire mot à mot

Tour 15 depuis « La fiche d’une maison » jusqu’à « Accepter la fiche ». REMPLACÉ : l’ouverture depuis la maison, les barres d’état, les conseils, la valeur, la deuxième flamme « Cacher ».

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `Simulation.demeures` (`src/simulation/demeures-etat.ts` : `EtatDemeures`, `SoinMaison`, `Ruine`), posé par `activerDemeures` ; lectures `demeuresActives`, `etatDeMaison`, `usureDeMaison`, `matiereDe` ; façade `src/simulation/facades/demeures.ts`, où tu ajoutes ce que l’écran lit. Chaque lot a SA place dans `EtatDemeures`, avec son type et sa relecture dans son fichier (`creusements-etat.ts` lot 2, `lanternes-etat.ts` lot 3, `incidents-etat.ts` lot 5) : ne touche pas à `demeures-etat.ts`. Une maison peut changer de numéro (rachetée, rouverte, coupée) : `suivreSoin` et `accorderSoins` lui gardent son âge, et un `SoinMaison` neuf n’a rien à faire de plus.
- Champs neufs des gens et des choses : `src/simulation/contrat.ts`, et leur relecture dans `src/simulation/sauvegarde.ts` ; partagés par tous les lots, une ligne chacun, facultative.
- La richesse d’un meuble survit quand on le range et le ressort ; rangé, un coffre est refermé.
- `src/simulation/donnees/demeures.ts` : `ANS_AVANT_RUINE`, `ETATS_MAISON`, `DEBUTS_ETAT`, `REPARATION`, `MATIERE_DU_MUR`, `etatSelon`.
- Du lot 4 : la chaleur de chaque pièce. Du lot 5 : l’état, réparer, l’entretien. Du lot 1 : agrandir. Des réserves : `stocks`.

## Tes fichiers

**À toi** : `src/jeu/interface/royaume/fiche-maison.ts`, `plan-maison.ts`, `fiche-maison.css`, leurs essais.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `src/jeu/interface/royaume/maisons.ts` (« Gérer »), `royaume/donnees.ts`, `page.ts` (la page intérieure).

**N’y touche pas** : `standard.ts` et `standard.css` : tu t’en sers, tu ne les changes pas.

## Tes essais

- Une maison sans étage, à un étage, à cinq niveaux ; sans lit ; à une famille ; en chantier ; en ruine.
- Zoom : bornes, glissement, retour au départ quand on change de niveau. Au clavier aussi.
- La voix lit chaque bouton.

## Les vues à jouer

Vue `fichemaison`, et la vue `etages` de Royaume reste verte. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

La fiche ressemble à la maquette acceptée, avec de vrais nombres, et tient sur un écran de 390 × 780.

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
