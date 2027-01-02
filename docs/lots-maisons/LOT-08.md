# Lot 8 : le lingot d’or

Consigne pour une séance neuve. À lire avant : `CLAUDE.md`, `docs/METHODE-MAQUETTE.md`, `docs/DECISIONS-MAISONS.md` (la ligne la plus basse l’emporte), et cette page. Ce qu’on doit voir : la maquette, `docs/maquettes/maisons-etages/` (chapitre 9, « Fondre un lingot d’or »).

## Ce que tu bâtis

1. Deux recettes de plus au Four de fondeur : 1 000 pièces, ou 8 pépites d’or, avec 2 paniers de charbon ; 1 h 30 d’ouvrage, 12 h de cuisson, un fondeur obligatoire. Un lingot en sort.
2. Le lingot est une ressource neuve. Il se pose par terre et s’empile (dessin du lot 6), ou se range dans un coffre.
3. Il ne se dépense pas : pour ravoir l’argent, on le vend à un marchand, 1 000 pièces.
4. Fondre 1 000 pièces est une dépense : « Demander Oui ».

## Les décisions qui comptent, à relire mot à mot

« me refaire les lingots… », « Four du jeu », « Pièces et pépites », « Je dois d’abord le vendre à un marchand », les réglages du 2 janvier.

## Ce que tu reçois du socle

- Les fours : `src/simulation/donnees/fours.ts` (`grand`, `RECETTES_FOUR`), `fours.ts`. Aujourd’hui une recette ne prend que des ressources : payer en PIÈCES est neuf.
- Du lot 6 : le tas, les lingots, les coffres.

## Tes fichiers

**À toi** : `src/simulation/lingots.ts`, ses essais, le dessin de la ressource (`src/rendu/ressources/lingot.ts`).

**Partagés, au plus court** (une ligne d’appel, jamais un remaniement) : `src/donnees/ressources.ts`, `donnees/fours.ts`, `fours.ts` (les pièces), `commerce.ts` et `caravane.ts` (qui en achète), `avoir.ts` (il compte dans l’avoir).

**N’y touche pas** : le mithril et la runite, qui ont leurs propres lingots et restent éteints.

## Tes essais

- Comptes exacts : pièces, pépites, charbon, lingot ; fournée interrompue ou abandonnée : tout est rendu.
- Pas de machine à argent : fondre puis revendre ne rapporte jamais plus que l’or fondu, charbon et travail comptés.
- L’avoir et le niveau ne bougent pas quand on fond ses pièces.

## Les vues à jouer

Dans la vue `ateliers` : les deux recettes, la question, la coulée, la vente. Aux trois formats : 320 × 568, 568 × 320, et ordinateur (1366 × 768). Avec `#allume=maisons` dans l’adresse. Regarde chaque capture : vu d’en haut, mots entiers, zones de toucher de 44 pixels.

## C’est fini quand

On fond 1 000 pièces, on pose le lingot, on le revend 1 000 pièces, et le livre de comptes est juste.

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

- Les pièces quittent la bourse À LA COMMANDE, pour tous les tours demandés : le prix dit est le prix pris, et l’ouvrage n’attend jamais après elles. Elles restent écrites sur l’ouvrage (`pieces`, `fours-etat.ts`) jusqu’au bout de la cuisson. Y renoncer, l’oublier, garder « la dernière » ou perdre le four les rend. Four perdu pendant la cuisson : les pépites aussi reviennent ; seul le charbon brûlé est perdu.
- Personne ne fond la bourse du joueur sans son ordre (`surOrdre`).
- Décidé par le créateur : « Un lingot par passage » (`MARCHAND.lingots`). Six passages par an au plus, donc 6 000 pièces ; moins pour qui est mal vu au loin. Il le paie 1 000 pièces, tout de suite, EN PLUS de sa bourse de 120 pièces, et sans que la réputation y change rien : sinon fondre puis revendre ferait naître de l’argent. Le nombre ne s’écrit qu’à un endroit : `PIECES_DU_LINGOT` (`src/donnees/ressources.ts`).
- Une dette due, et la bourse n’y suffit pas : les pièces promises à des lingots pas encore au feu y reviennent d’abord (`reprendrePieces`). Commander n’est pas cacher son argent au prêteur.
- L’avoir compte les pièces et les pépites qui fondent, puis le lingot en entier : fondre ne change pas le niveau.
- Le lingot n’est dans aucune liste de `RESSOURCES` (comme le mithril) ; maisons allumées, `ressourcesDuPays` (`src/simulation/lingots.ts`) le donne.
- Le meuble : `pile_lingots`, trente lingots. Il se range aussi dans les coffres d’argent, aux places des bijoux.
- `caravane.ts` n’achète rien (c’est la charrette du départ) : rien n’y a changé.
- Essais : `tests/simulation/lingots.test.ts`, vue `lingot`.
- Réuni avec la tête finale du lot 6 (da4ea565). Prêt à relire.
