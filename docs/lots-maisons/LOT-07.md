# Lot 7 : les sept meubles neufs et les quatre présentoirs

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 9, « Sept meubles neufs » et « Quatre présentoirs »).

## Ce que tu bâtis

1. Lits superposés, malle basse, banc-coffre, poêle, paravent, panier du chat, poulie. Chacun en quatre richesses. Niveaux (simple, bon, beau, superbe) : panier du chat 3/6/10/14 ; lits 4/7/11/15 ; malle 5/8/12/16 ; banc 6/9/13/17 ; poulie 7/10/14/18 ; paravent 8/11/15/19 ; poêle 9/12/16/20.
2. Prix et temps : 1, 2, 4 et 8 fois le simple. Effet : +5, +10, +15 % de repos, de place ou de chaleur, et il embellit la pièce. Passer à une richesse plus haute demande un meuble NEUF : aucun bouton « Améliorer ».
3. Ce qu’ils font : deux personnes dans la place d’un lit ; malle assez basse pour la pente du toit ; banc où l’on s’assoit et où l’on range ; poêle qui chauffe un étage avec peu de bois ; paravent qui arrête la lumière ; le chat éloigne les souris du grain ; la poulie monte les grosses charges au grenier.
4. Le poêle : ses quatre faces sont différentes, le feu est SOUS le bord, sa lumière sort en éventail de chaque côté ; la cheminée est un rond vu du dessus.
5. Présentoirs : comptoir à outils 12, armurier 12, table 10, râtelier double 16 (la poutre vue du dessus). Ils reçoivent ce qui existe déjà : outils, bijoux, nourriture, tissus. Les armes et les armures attendent le chapitre des commerçants : ne crée aucune ressource.
6. Un bouton « Ranger » dans le menu d’un meuble posé, en Construire : il va dans la réserve, avec sa richesse et sa finition, et se repose ailleurs.

## Les décisions qui comptent, à relire mot à mot

Tours 14, 15 et 16, et les phrases entre eux ; les quatre réglages du 2 janvier. ABANDONNÉ : le lit clos.

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `MeubleRange.richesse` : rangé puis ressorti, un meuble garde la sienne (vérifie la pose, `ressortirMeuble`).
- Du lot 3 : ce qui arrête la lumière, le feu à quatre ouvertures. Du lot 4 : la chaleur d’un étage. Du lot 5 : les souris.

## Tes fichiers

**À toi** : `src/rendu/meubles/meubles-riches.ts`, `poele.ts`, `paravent.ts`, `presentoirs.ts`, `src/donnees/richesses-meubles.ts`, `src/simulation/meubles-riches.ts`, leurs essais. Départ : `meubles-neufs.ts` et `presentoirs-dessin.ts` de la maquette.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `src/donnees/meubles.ts`, `recettes.ts`, `niveaux-objets.ts`, `src/economie` (`coutMeuble` selon la richesse), `mobilier.ts` (`valeur`), le tiroir Meubler (choisir la richesse).

**N’y touche pas** : les finitions des meubles d’avant (`src/donnees/finitions.ts`) : elles s’améliorent toujours sur place ; les deux façons vivent côte à côte.

## Tes essais

- 28 prix et 28 niveaux, un par un. Revendu, rangé, ressorti, saisi : la bonne richesse et la bonne valeur.
- Deux dormeurs dans les lits superposés ; le chat et les souris ; la poulie.
- Chaque dessin dans les quatre richesses, de jour et de nuit.

## Les vues à jouer

Vue `meublesneufs` : les 28 dessins, le poêle la nuit, les quatre présentoirs vides et pleins, le choix de la richesse dans Meubler. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

Les onze meubles se fabriquent, se posent, servent et se revendent à leur juste prix.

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
