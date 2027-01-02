# Lot 3 : la lumière et le noir

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 5, « Le noir du sous-sol », et chapitre 9, « Sept meubles neufs », bouton La nuit).

## Ce que tu bâtis

1. TOUTES les lumières du jeu s’arrêtent aux murs et passent par les portes ouvertes. Dedans, c’est déjà vrai. À corriger : celles du DEHORS (lampadaire, torche sur pied, lueur autour du personnage), qui traversent les murs dans le jeu en ligne.
2. Une lumière de flamme est orangée, et son bord danse : beaucoup pour une torche, peu pour une lanterne.
3. Au sous-sol, il fait noir ; au −2, « noir noir ». On ne voit que ce qu’éclaire une lumière portée ou posée. Descendre sans lumière : on voit à peine et l’on avance lentement.
4. La torche et la lanterne PORTÉES, dont le dessin existe déjà, servent enfin : une place « Lumière » dans la page Équipement, pour le joueur et ses gens, garnie depuis la réserve ; elle s’allume en descendant et s’éteint en remontant, et s’allume aussi la nuit dehors (réglage « Au sous-sol seulement »). Les lanternes posées restent à leur place. Ses gens prennent seuls une lumière libre de la réserve ; sans rien, on descend dans le noir, plus lentement.
5. Lanternes : simple 1 nuit, bonne 2, belle 4, superbe 7 ; la meilleure éclaire plus loin. Vide, on y remet des bougies. `MeublePose.richesse` en dit la qualité.
6. Une fonction que le lot 7 appellera : un meuble qui arrête la lumière (le paravent) et un feu qui sort par quatre ouvertures (le poêle).

## Les décisions qui comptent, à relire mot à mot

Tour 10, de « Rajoute aussi que au sous-sol il fait sombre » à « Avec les maisons » ; tour 11 (lanternes, sous-sol, foyer) ; les phrases sur le poêle et le paravent.

## Ce que tu reçois du socle

- `PlanMaison.etages`, `.liaisons`, `.lucarnes` (`src/modele/plan.ts` : `EtageMaison`, `Liaison`, `Lucarne`, `Niveau`). Niveaux : −2, −1, 1, 2, et `GRENIER` = 3 ; le bas n’est jamais écrit.
- `src/modele/etages-maison.ts` (repris par `src/modele/index.ts`) : `niveauxDe`, `etageDe`, `planDuNiveau(plan, n)`, `vueDuNiveau(etat, n, maisonId?)`, `rendreNiveau(etat, n, vue, maisonId?)`, `tientDessus`, `appuiDe`, `meublesEnBas`, `niveauDuMeuble`, `NOMS_NIVEAU`, `surPoteaux`, `surBalcon`. Un niveau ne peut jamais se retrouver dans le vide : changer le bas, ou un étage sous un autre, est refusé en une phrase. Ce qui est posé sur un balcon (banc, fleurs, linge) est dans `EtageMaison.dehors` et se voit dans `exterieurs` de la vue. **La clé** : pour changer un étage, prends sa `vueDuNiveau`, fais-y le geste avec les commandes habituelles (`poserMur`, `poserMeuble`, `poserOuverture`…), puis `rendreNiveau`.
- `MeublePose.auNiveau`, `.richesse` (1 à 3), `.ouvert` ; `Personne.auNiveau` et `Stock.auNiveau`. **Ce n’est pas `etage`**, qui est celui de la mine.
- Les murs d’un niveau : `planDuNiveau(plan, n)` puis `segmentsMur`. Le lot 1 avance en même temps que toi : essaie ton sous-sol sur un état fabriqué, comme dans `tests/simulation/demeures-socle.test.ts`.
- Une lumière sait déjà porter une découpe : `Lumiere.decoupe`.

## Tes fichiers

**À toi** : `src/jeu/moteur/murs-lumiere.ts` (ce qu’une lumière voit), `src/jeu/moteur/noir.ts`, `src/simulation/lanternes.ts` et `donnees/lanternes.ts`, leurs essais. Départ : `sombre-dessin.ts` de la maquette (`eclaire`).

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `src/jeu/moteur/lumieres-gl.ts` et `gl.ts` (**à toi seul dans la première vague**), dans `moteur.ts` seulement l’endroit où les lumières sont posées, `foule.ts` (la lueur du personnage).

**N’y touche pas** : les murs et les étages eux-mêmes (lot 1), `src/donnees/meubles.ts` sauf la lanterne.

## Tes essais

- Rayons arrêtés par un mur, une cloison, un muret (qui n’arrête rien) ; porte ouverte, fermée ; fenêtre.
- Lampadaire contre un mur : rien dans la pièce. La correction du dehors est DERRIÈRE l’interrupteur, comme tout le reste : le créateur a répondu « Avec les maisons ». Éteint, rien ne bouge.
- Durée des lanternes ; lanterne vide, puis regarnie.
- Images par seconde, la nuit, dans un village : pas plus lentes qu’avant (`npm run mesure`).

## Les vues à jouer

Vue `noir` : un lampadaire contre une maison, la nuit ; une pièce de sous-sol sans lumière, à la torche, avec deux lanternes ; une porte ouverte puis fermée. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

Aucune lumière ne traverse un mur, nulle part ; le sous-sol est noir et se lit ; la nuit du village n’est pas plus lente.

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
