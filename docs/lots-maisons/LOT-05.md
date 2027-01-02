# Lot 5 : les maisons qui vieillissent, les ruines, les incidents

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitres 4 (incidents), 7 et 8).

## Ce que tu bâtis

1. Une maison sans soin passe de neuve à patinée, usée, délabrée, puis ruine : torchis 6 ans, bois 10, colombage 14, brique 15, pierre 30, pierre de taille 45, marbre 60. Un toit troué la fait vieillir deux fois plus vite. Le jeu avertit à chaque état, avec le temps qu’il reste.
2. L’entretien : une visite par année, du TEMPS seulement, aucun matériau, par ses gens ou par le joueur (`SoinMaison.moi`). S’il manque des gens, elle attend un an avant de recommencer à vieillir. Chaque famille entretient la sienne. **Dans la fiche d’un employé** (Royaume, Gens, ses travaux), un travail de plus : « Entretenir les maisons ». Celui qui l’a dans sa liste fait les visites de l’année et les réparations demandées, dans l’ordre de sa liste et dans sa zone ; si personne ne l’a, ceux qui sont libres s’en chargent.
3. Réparer, depuis la maison : patinée un quart du prix, usée la moitié, délabrée le plein prix ; 1, 2 et 4 jours ; ses gens, ses réserves, et le joueur peut aider. Un SEUL bouton « Réparer » et un seul prix, pour le toit et les murs ensemble.
4. Usée ou délabrée, on perd de la chaleur, du confort, du loyer et de la valeur. Les meubles restent intacts jusqu’à « usée », abîmés (ils servent un peu moins) à « délabrée », brisés en ruine.
5. En ruine : tous les étages s’effondrent, le sous-sol tient ; environ un quart des affaires est perdu, la moitié de celles d’en haut. On ramasse, on déblaie (un tiers des matériaux), ou on la laisse : friche à 2, 5 et 10 ans. On rebâtit par Construire, au prix normal : aucun rabais. Elle garde la forme des murs. Tant qu’elle est là, l’estime baisse un peu.
6. Les vivres d’une maison abandonnée se gâtent SANS avertissement.
7. Cinq incidents rares (un ou deux par an) en plus du toit troué : souris, eau au sous-sol, neige lourde, cheminée bouchée, vitre cassée ; ses gens s’en occupent seuls s’ils sont libres.
8. Dessins : chaque matière vieillit à sa façon (la brique et la pierre de taille, comme la pierre, à leurs teintes) ; lierre en bande sur la FACE du mur, mousse et herbe seulement dans les joints et les fentes, éboulis de terre avec mottes et paille.

## Les décisions qui comptent, à relire mot à mot

Tours 1, 9, 10, 13 et 14 ; les remarques sur la friche, l’entretien et les meubles. REMPLACÉ : « Un tiers de moins à payer », « un douzième du prix ».

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `Simulation.demeures` (`src/simulation/demeures-etat.ts` : `EtatDemeures`, `SoinMaison`, `Ruine`), posé par `activerDemeures` ; lectures `demeuresActives`, `etatDeMaison`, `usureDeMaison`, `matiereDe` ; façade `src/simulation/facades/demeures.ts`, où tu ajoutes ce que l’écran lit. Chaque lot a SA place dans `EtatDemeures`, avec son type et sa relecture dans son fichier (`creusements-etat.ts` lot 2, `lanternes-etat.ts` lot 3, `incidents-etat.ts` lot 5) : ne touche pas à `demeures-etat.ts`. Une maison peut changer de numéro (rachetée, rouverte, coupée) : `suivreSoin` et `accorderSoins` lui gardent son âge, et un `SoinMaison` neuf n’a rien à faire de plus.
- Champs neufs des gens et des choses : `src/simulation/contrat.ts`, et leur relecture dans `src/simulation/sauvegarde.ts` ; partagés par tous les lots, une ligne chacun, facultative.
- La richesse d’un meuble survit quand on le range et le ressort ; rangé, un coffre est refermé.
- `src/simulation/donnees/demeures.ts` : `ANS_AVANT_RUINE`, `ETATS_MAISON`, `DEBUTS_ETAT`, `REPARATION`, `MATIERE_DU_MUR`, `etatSelon`.
- Le toit vieillit déjà (`src/simulation/usure.ts`, `reparer`, `aReparer`) : ne le refais pas, compose avec lui. Son bouton « Réparer » d’aujourd’hui devient celui de toute la maison.

## Tes fichiers

**À toi** : `src/simulation/vieillir.ts`, `ruines.ts`, `incidents-maison.ts`, leurs `donnees/`, `src/rendu/maison/decrepit.ts`, `ruine.ts`, `src/rendu/meubles/usure.ts`, leurs essais. Départ : `decrepit-dessin.ts`, `vieillir-dessin.ts`, `meubles-vieux.ts`, `incidents-dessin.ts` de la maquette.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `contrat.ts` (`GenreTravail`), `donnees/travaux.ts` et `ses-travaux.ts` (le travail « Entretenir les maisons »), `src/jeu/interface/royaume/gens.ts` (sa case), `usure.ts` (le toit troué), `temps.ts` (une fois par jour), `alertes.ts`, `avoir.ts` (la valeur), `louer-vendre.ts` (le loyer), `estime.ts`, `src/rendu/maison/index.ts` (l’état à peindre).

**N’y touche pas** : les meubles neufs (lot 7), la fiche de Royaume (lot 9).

## Tes essais

- Une ancienne partie s’ouvre : toutes ses maisons sont NEUVES, et aucun avertissement ne tombe avant le premier changement d’état.
- Chaque durée au jour près ; entretenue, elle ne vieillit jamais ; un an d’attente s’il manque des gens.
- L’employé qui a « Entretenir les maisons » y va, et lui d’abord ; une ancienne partie garde ses listes de travaux telles quelles.
- Chute d’une maison à deux étages et sous-sol : comptes exacts de ce qui reste, est perdu, se ramasse. Personne n’est blessé.
- Cinquante ans de partie en accéléré : la durée d’une image et la taille de la sauvegarde restent sages.

## Les vues à jouer

Vue `vieillir` : les cinq états de chaque matière, une réparation, une ruine en L et en tour, les trois friches. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

Une maison naît, vieillit, prévient, se répare ou tombe, et rien ne disparaît sans qu’on puisse dire où c’est passé.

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
