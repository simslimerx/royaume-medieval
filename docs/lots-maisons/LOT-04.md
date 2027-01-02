# Lot 4 : la chaleur

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 6).

## Ce que tu bâtis

1. Chaque pièce de chaque niveau a sa température, d’après la saison, la météo, les feux, l’étage et le foin du grenier. Un feu chauffe le bas, un peu l’étage, à peine le grenier ; le sous-sol reste frais toute l’année.
2. On la dit en mots : Glacial, Froid, Frais, Bon, Trop chaud. Le joueur ne lit jamais de degrés.
3. Les couleurs sur le plancher, seulement quand on touche la flamme.
4. Effets : on dort moins bien au grenier l’hiver sans feu dessous, et un peu moins bien l’été sous le toit ; une maison usée garde moins bien la chaleur (le lot 5 donne l’état).

## Les décisions qui comptent, à relire mot à mot

« La chaleur » (après le tour 7), tour 8 (dormir au grenier), tour 10 (les mots, la flamme, trop chaud), tour 13.

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `Simulation.demeures` (`src/simulation/demeures-etat.ts` : `EtatDemeures`, `SoinMaison`, `Ruine`), posé par `activerDemeures` ; lectures `demeuresActives`, `etatDeMaison`, `usureDeMaison`, `matiereDe` ; façade `src/simulation/facades/demeures.ts`, où tu ajoutes ce que l’écran lit. Chaque lot a SA place dans `EtatDemeures`, avec son type et sa relecture dans son fichier (`creusements-etat.ts` lot 2, `lanternes-etat.ts` lot 3, `incidents-etat.ts` lot 5) : ne touche pas à `demeures-etat.ts`. Une maison peut changer de numéro (rachetée, rouverte, coupée) : `suivreSoin` et `accorderSoins` lui gardent son âge, et un `SoinMaison` neuf n’a rien à faire de plus.
- Champs neufs des gens et des choses : `src/simulation/contrat.ts`, et leur relecture dans `src/simulation/sauvegarde.ts` ; partagés par tous les lots, une ligne chacun, facultative.
- La richesse d’un meuble survit quand on le range et le ressort ; rangé, un coffre est refermé.
- `src/simulation/donnees/demeures.ts` : `ANS_AVANT_RUINE`, `ETATS_MAISON`, `DEBUTS_ETAT`, `REPARATION`, `MATIERE_DU_MUR`, `etatSelon`.
- Le froid existe déjà : `src/simulation/donnees/besoins.ts` (`FROID`, `FEU`), `au-chaud` et `gens.ts`. Ta température le nourrit, elle ne le double pas.

## Tes fichiers

**À toi** : `src/simulation/chaleur.ts`, `src/simulation/donnees/chaleur.ts`, `src/simulation/facades/chaleur.ts`, `src/rendu/maison/chaleur.ts`, leurs essais. Départ : `chaleur-dessin.ts` de la maquette ; ses nombres sont des EXEMPLES.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `gens.ts` (qui a froid, où), `effets.ts` (le repos), les boutons d’étage du lot 1 (la petite flamme).

**N’y touche pas** : les besoins eux-mêmes, la météo, la lumière.

## Tes essais

- Une maison en été, en hiver, avec et sans feu, avec et sans foin : les bons mots à chaque niveau.
- Éteint : le froid d’aujourd’hui au chiffre près. Allumé, dans une petite maison chauffée, personne n’a plus froid qu’avant.
- Jamais mortel.

## Les vues à jouer

Vue `chaleur` : la flamme touchée, aux quatre niveaux, hiver et été. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

Les mots sont justes, les couleurs paraissent et disparaissent, et un hiver entier se passe comme avant dans une maison d’avant.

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
