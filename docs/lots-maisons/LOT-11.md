# Lot 11 : les familles et les étages

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitres 1 et 3).

## Ce que tu bâtis

1. Louer un étage à une famille : il faut qu’il soit fini et qu’il ait SON entrée (escalier du dehors jusqu’à un balcon ou une porte). Elle habite en haut, le joueur en bas.
2. Chacun chez soi : ses gens et ceux du joueur ne dorment pas dans les lits des autres, ne prennent pas dans leurs réserves, et passent chacun par leur entrée. La famille paie son loyer pour l’étage seulement.
3. Si l’entrée est ôtée, ou si elle part, rien ne se perd et personne ne reste enfermé : le jeu le dit, et l’étage revient au joueur.
4. Les familles du village bâtissent elles-mêmes un étage quand elles s’enrichissent, avec le même chantier que le joueur ; rarement, et jamais aux dépens de leurs vivres. Leurs niveaux restent sur leur terrain.

## Les décisions qui comptent, à relire mot à mot

Tour 2 (« Les familles du village peuvent-elles bâtir des étages ? ») ; « Avec son entrée à part, peut-on louer l’étage à une famille ? Oui : elle habite en haut, et toi en bas. » ; les familles restent sur leur terrain.

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `Simulation.demeures` (`src/simulation/demeures-etat.ts` : `EtatDemeures`, `SoinMaison`, `Ruine`), posé par `activerDemeures` ; lectures `demeuresActives`, `etatDeMaison`, `usureDeMaison`, `matiereDe` ; façade `src/simulation/facades/demeures.ts`, où tu ajoutes ce que l’écran lit. Chaque lot a SA place dans `EtatDemeures`, avec son type et sa relecture dans son fichier (`creusements-etat.ts` lot 2, `lanternes-etat.ts` lot 3, `incidents-etat.ts` lot 5) : ne touche pas à `demeures-etat.ts`. Une maison peut changer de numéro (rachetée, rouverte, coupée) : `suivreSoin` et `accorderSoins` lui gardent son âge, et un `SoinMaison` neuf n’a rien à faire de plus.
- Champs neufs des gens et des choses : `src/simulation/contrat.ts`, et leur relecture dans `src/simulation/sauvegarde.ts` ; partagés par tous les lots, une ligne chacun, facultative.
- La richesse d’un meuble survit quand on le range et le ressort ; rangé, un coffre est refermé.
- `src/simulation/donnees/demeures.ts` : `ANS_AVANT_RUINE`, `ETATS_MAISON`, `DEBUTS_ETAT`, `REPARATION`, `MATIERE_DU_MUR`, `etatSelon`.
- Du lot 1 : `liaisons[].dehors` dit si l’étage a son entrée, `niveauPret()` s’il est fini, « maison^niveau » nomme le logement, et les fonctions de chantier d’un étage marchent sans écran.

## Tes fichiers

**À toi** : `src/simulation/logis-etage.ts` (à qui est un niveau : LA réponse que tous les autres lisent), `src/simulation/familles-etages.ts` (bâtir en s’enrichissant), leurs essais.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `zones.ts`, `terres.ts` (`maisonsPrises`, et ceux qui la lisent : lits, entrepôts, travaux, ramassage, embauche…), `louer-vendre.ts`, `familles.ts`, `familles-vie.ts`, `familles-compte.ts`, `familles-union.ts`, `contrat.ts` et `sauvegarde.ts`. Commence par faire passer toutes ces lectures par ta fonction, sans rien changer au jeu, et seulement ensuite apprends-lui les niveaux.

**N’y touche pas** : le chantier d’un étage lui-même (lot 1), les sous-sols (lot 2), la fiche (lot 9).

## Tes essais

- Une famille louée en haut, le joueur en bas, pendant un mois : lits, repas, réserves et loyers ne se mêlent jamais ; comptes exacts.
- Entrée ôtée, étage démoli, famille renvoyée, maison vendue : personne d’enfermé, rien de perdu.
- Une famille assez riche bâtit son étage ; une famille pauvre, jamais.
- Ancienne partie : les familles et leurs maisons sont les mêmes.

## Les vues à jouer

Crée la vue `etageloue` : louer l’étage, voir la famille monter par dehors, la renvoyer. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

On loue l’étage d’une maison à une famille, elle y vit un mois sans se mêler aux gens du bas, et une famille riche du village a bâti le sien.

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
