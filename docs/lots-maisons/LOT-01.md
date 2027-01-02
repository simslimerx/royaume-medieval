# Lot 1 : les étages, le grenier, les escaliers

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitres 1, 2, 3 et 4).

## Ce que tu bâtis

1. Dans Construire, trois tuiles neuves : **Escalier**, **Échelle**, **Lucarne**. AUCUNE tuile Étage. On pose l’escalier ou l’échelle, avec trois boutons, « Il mène où ? » : Étage, Grenier, Sous-sol (grisé jusqu’au lot 2), et une flèche dessus qui montre le sens. L’écran passe alors au niveau neuf, vide. Là, on pose le sol, les murs, les portes et les fenêtres avec les tuiles d’aujourd’hui : les murs du bas se voient en pâle, et « Comme en bas » les copie.
2. Tant que les murs d’un étage ne sont pas fermés, c’est un chantier pas fini : rien n’y compte et le toit du bas reste. Dès qu’ils le sont, le toit se refait tout seul au-dessus (celui d’avant est perdu là où l’étage le couvre, et le prix le dit avant). Un grenier garde le toit où il est ; un étage glissé dessous le fait monter avec le toit, avec ce qu’il contient, sans accès pendant les travaux. On habite le bas pendant ce temps. Matériaux ET temps : +10 % à l’étage et au grenier, +20 % au deuxième étage. Torchis et bois portent un étage, la pierre deux. Offert dès le niveau de richesse 3.
3. À l’écran : des boutons d’étage paraissent en douceur quand on zoome sur une maison qui a des étages ; G, 2, 1, 0 (et −1, −2), grisés si la maison regardée n’a pas ce niveau, absents si aucune n’en a. Tout le terrain montre le même niveau ; une maison plus basse montre son toit. Reculer referme tout.
4. Dehors : lucarnes (mises par le jeu si le joueur n’en pose pas), étage plus petit qui dépasse avec son ombre, balcon (on pose le sol, et les poteaux se mettent tout seuls dessous ; on les déplace ensuite au doigt, et le plancher suit ; le balcon garde la forme que le doigt a peinte, pas seulement un rectangle ; balustrade toute seule sur les bords ouverts, que l’on touche pour choisir son modèle (bois simple, bois sculpté, pierre, fer) ou en enlever un bout ; ombre dessous).
5. Les gens montent et descendent, dorment, rangent et travaillent à tous les niveaux. Échelles (niveaux 1 à 4) et escaliers (3 à 9), droits, tournants, ronds ; le double, dès le niveau 5, laisse deux personnes se croiser. Sur un simple : celle qui est dessus finit ; ensemble, celle qui porte une charge passe d’abord. Une échelle traverse tous les niveaux au même endroit ; deux escaliers ne se superposent jamais. Escalier du dehors jusqu’à un balcon ou une porte.
6. L’écran suit le personnage du joueur quand il change de niveau. Louer l’étage à une famille : lot 11.

## Les décisions qui comptent, à relire mot à mot

Tours 1, 2, 3, 5, 6, 7 et 8 ; « Le grenier et le sous-sol » ; la remarque « letage 1 serait grisée… ». Anciennes idées abandonnées : la trappe d’échelle, l’échelle à un seul montant, la tuile Balustrade, la tuile Étage.

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- `Affichage.etage` (`src/jeu/contrat.ts`) existe pour la mine : `{ lieu, n }`. Pour les maisons, c’est tout le terrain qui change de niveau.

## Tes fichiers

**À toi** : `src/modele/chantier-etages.ts`, `src/simulation/etages-maisons.ts` et `src/simulation/donnees/etages-maisons.ts`, `src/rendu/maison/etages.ts`, `escaliers.ts`, `lucarnes.ts`, `balcon.ts`, `src/jeu/interface/niveaux-maison.ts`, leurs essais. Départ des dessins : `etages-dessin.ts`, `escaliers-dessin.ts`, `tuiles-construire.ts` de la maquette.

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `src/jeu/moteur/moteur.ts` et `scene.ts` (quel niveau on montre ; **ce lot en est le seul maître dans la première vague**), `placement.ts`, `src/simulation/chantiers.ts` (les postes d’un étage), `chemin.ts` et `grille.ts` (passer d’un niveau à l’autre), `lits.ts`, `stocks.ts`, `src/jeu/interface/construire/`, `src/jeu/contrat.ts`.

**N’y touche pas** : la lumière (`lumieres-gl.ts`, `gl.ts` : lot 3), les meubles et leurs dessins (`src/rendu/meubles`, `src/donnees/meubles.ts` : lots 6 et 7), la mine (`src/simulation/etages.ts`, `etages-etat.ts`, `montagne.ts`).

## Tes essais

- Coût et temps à chaque niveau, au chiffre près ; refus en une phrase (torchis et deuxième étage, étage qui dépasse, escaliers superposés).
- Une personne monte se coucher, redescend manger, porte du grain au grenier ; deux se croisent sur un simple puis sur un double ; personne ne reste coincé ni ne traverse un mur.
- Annuler et refaire un étage ; déplacer, copier, réunir des maisons à étages en chantier.
- Aucun matériau ne disparaît : compte avant, compte après, comme dans `tests/simulation/conservation*.test.ts`.

## Les vues à jouer

Crée la vue `etagesmaison` dans `scripts/essai-jeu.mjs` et ajoute-la à `.github/workflows/verification.yml` : bâtir un étage au doigt, changer de niveau, grenier, balcon, maisons voisines de hauteurs différentes, l’hiver avec la neige. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

Un joueur peut, au doigt, bâtir un étage et un grenier sur sa maison, y meubler une chambre, et voir ses gens s’en servir ; les essais ci-dessus et toute la suite passent ; GitHub est vert et un vérificateur indépendant a fait le tour.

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
