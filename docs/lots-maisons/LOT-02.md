# Lot 2 : les sous-sols

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 5, du chantier au deuxième sous-sol).

## Ce que tu bâtis

1. « Sous-sol » dans la tuile Étage : on choisit la zone, un personnage pioche, le trou se forme sous ses coups, puis viennent les murs et le plancher. Un quart de journée par mètre carré ; quatre personnes au plus ensemble ; le −2 deux fois plus long.
2. Aussi grand qu’on veut sous SON terrain, jamais sous celui d’une famille, et à trois mètres au moins de l’eau. Les poteaux des grandes pièces se placent tout seuls. Aucune fenêtre : Construire refuse et dit pourquoi.
3. Ce qui sort : de la pierre à coup sûr, parfois un peu d’argile ou de sable, très rarement du charbon ou du minerai de fer. JAMAIS de terre. Les gens la portent à l’entrepôt le plus proche qui l’accepte ; sinon, en tas dehors, et le chantier continue.
4. Une trappe dehors pour descendre les tonneaux, si le joueur la bâtit. On dort au sous-sol, un peu moins bien.
5. Le frais : vin, légumes, fruits, viande et fromage s’y gardent plus longtemps ; le vin s’y bonifie deux fois plus vite. Le grenier est l’endroit sec (grain, farine, herbes, foin). Une réserve au mauvais endroit marche, mais garde moins longtemps. Un foyer allumé ne réchauffe que sa pièce.
6. Les familles du village bâtissent un étage quand elles s’enrichissent (tour 2), et leur sous-sol reste sous leur terrain. Même chantier que le joueur, avec les fonctions du lot 1 ; rarement, et jamais aux dépens de leurs vivres.

## Les décisions qui comptent, à relire mot à mot

Tours 10, 11 et 12 ; « Creuser » ; « juste s'assurer que nous ne pouvons pas mettre des fenetre dans le sous-sol » ; « seul de la pierre en ressort ».

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- Du lot 1 : le chantier d’un niveau, les échelles, les boutons d’étage, les gens qui changent de niveau.
- Le socle refuse déjà une fenêtre de sous-sol à la relecture, et laisse un sous-sol déborder de sa maison.

## Tes fichiers

**À toi** : `src/simulation/sous-sols.ts`, `src/simulation/donnees/sous-sols.ts`, `src/rendu/maison/sous-sol.ts`, leurs essais. Départ : `chantier-soussol.ts` et `mursSousSol` (`etages-dessin.ts`) de la maquette.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : les fichiers du lot 1 (tuile Étage), `chantiers.ts`, les fichiers des familles (`familles-*.ts`, la décision de bâtir), `garde-manger.ts` et `conserves.ts` (le bonus de place), `vin.ts`, `depots.ts`.

**N’y touche pas** : la mine (`montagne.ts`, `roche.ts`, `filons.ts`), le noir et les lanternes (lot 3), les meubles (lots 6 et 7).

## Tes essais

- Limites : terrain d’une famille, trois mètres de l’eau, sous une autre de ses maisons.
- Temps au mètre carré, à une et à quatre personnes ; −2 deux fois plus long.
- Ce qui sort est compté, porté, rangé ou en tas ; rien ne se perd ni ne se crée ; même tirage à chaque relecture.
- Une famille assez riche bâtit son étage ; une famille pauvre, jamais.
- Durées de garde au sec, au frais et au mauvais endroit.

## Les vues à jouer

Vue `soussol` : choisir la zone, le trou à trois moments, la pièce finie, le −2, un refus près de l’eau. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

On creuse deux sous-sols sous une maison, la pierre arrive à l’entrepôt, le vin y mûrit deux fois plus vite, et tout se relit à l’identique au milieu du chantier.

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
