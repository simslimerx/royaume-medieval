# Guide de style

Esprit : carte de jeu de rôle **peinte et encrée**, vue strictement du dessus. Référence de rendu : les panneaux « échantillons » de la planche (`?groupe=textures`).

## Voir son travail

    npm run planche -- --groupe=meubles --sortie=/tmp/meubles

Groupes : `maison`, `meubles`, `exterieur`, `textures` (séparés par des virgules). Autres options : `--jour=8 --nuit=21 --largeur=390 --densite=3 --format=jpg` (bien plus léger). Sans option, les images de `docs/planche/` sont refaites : à réserver à l'assemblage. **Regarder les captures, de jour et de nuit, avant de dire « fini ».**

## Repère

- Tout est en mètres. x à droite, y vers le bas, angles en radians.
- Dessiner chaque objet autour de (0, 0), sans rotation, puis `placer(objet, x, y, angle, echelle)`. L'ombre et les lumières suivent toutes seules.
- La lumière peinte vient toujours du **haut-gauche de l'écran**. `biseau`, `bomber`, `eclairerPan` et les textures compensent la rotation.
- Ne pas remettre à zéro la transformation du contexte (`setTransform`) dans un objet. Toujours `save` / `restore`. Multiplier `globalAlpha`, ne pas l'écraser.

## Ordre des gestes, pour chaque objet

1. `ombreContact(ctx, forme, 0.1 à 0.35, 0.35)` : ancre l'objet au sol.
2. Remplir : une texture (`planches`, `blocsPierre`, `tissu`...) ou `remplir`.
3. Volume : `biseau` (objet à arêtes) ou `bomber` (objet rond). `ombreInterne` dans les creux et au pied des murs.
4. Détails : `ligneEncre`, `hachures`, `petitsTraits`.
5. Contour **en dernier** : `contourEncre`.
6. `dessinerOmbre` : `ombreVolume` (posé au sol) ou `ombreSuspendue` (houppier, auvent), avec la vraie hauteur.

## Traits (constantes `TRAIT`, en mètres)

| Usage | Épaisseur |
|---|---|
| Murs, toits, grands arbres | `fort` 0,055 |
| Contour d'un meuble, d'un objet | `moyen` 0,035 |
| Séparations dans un objet | `fin` 0,02 |
| Veines, fissures, coutures | `detail` 0,012 |

Couleur : `PALETTE.encre`. Dans le feuillage ou la paille, une version très sombre de la teinte locale.

## Couleurs

- Partir de `PALETTE`, puis `varier` / `varierDe` : 0,05 discret, 0,1 normal, 0,2 marqué.
- `assombrir` tire vers le violet, `eclaircir` vers le jaune chaud. Jamais de noir, de gris ni de blanc purs.
- Trois valeurs au moins par matière : creux, ton moyen, arête claire.
- Terminer toute grande surface faite à la main par `voilePeint` (force 0,2 à 0,35) : les textures le font déjà.

## Varier

- Chaque objet reçoit une `graine`. Deux voisins n'ont ni la même graine, ni exactement la même teinte ou rotation.
- `hacher(i, j, graine, k)` : une valeur par élément, avec un `k` différent par usage. `creerAlea(graine)` : une suite, à recréer à chaque appel de `dessiner`.
- Tout `modele` (0, 1, 2) garde la même taille : seul le dessin change.

## Toits

`angle` = direction de la **descente** (`-Math.PI / 2` pour un pan qui descend vers le haut de l'écran). Après chaque pan : `eclairerPan(ctx, pan, angle)`. C'est l'écart de lumière entre pans qui fait lire le toit.

## Ombres portées

- Les couches `sol`, `plancher`, `tapis`, `meuble` tombent sous les meubles ; `mur`, `exterieurBas`, `exterieurHaut`, `toit` tombent sur le sol et les meubles.
- Mur : hauteur 2,4 m dehors, mais environ 0,6 m dans la pièce, sinon l'intérieur devient illisible (exemple dans `vignettes-maison.ts`).
- Pas de transparence ni de couleur dans `dessinerOmbre` : le pipeline s'en occupe.

## Nuit : dedans doré, dehors lavande

- Ne pas dessiner une « version nuit ». Le pipeline bleuit la scène ; il suffit de déclarer des `lumieres`.
- Pièce habitée : `lumierePiece(polygone, x, y)`. Pour dorer aussi l'arête intérieure des murs, passer un polygone agrandi : `decaler(piece, epaisseur / 2)`. Sans lumière, la pièce reste sombre et bleutée : c'est voulu.
- Devant une porte ou une fenêtre éclairée : `lumiereOuverture(x, y, angleVersDehors, largeur)`.
- Lanterne, torche, foyer : `lumiereFlamme(x, y, rayon, intensite)`. Rayon 2 bougie, 3 lanterne, 4 lampadaire, 5 grand feu.
- `Lumiere.couleur` est la teinte d'une surface blanche tout près de la source : claire et dorée, jamais un orange saturé.
- Vitre ou verre allumé : passer de la couleur de jour à `PALETTE.vitreEclairee` selon `env.nuit`.

## À ne pas faire

- `Math.random`, `Date.now`, images, polices externes, `ctx.filter` et `shadowBlur` (absents ou lents sur téléphone).
- Aplats nus, dégradés lisses « informatiques », lignes parfaitement droites, coins parfaits.
- Vue de côté : on voit le dessus des choses, jamais une façade.
- Aucun élément repris des cartes de référence.
- Coût : grouper les petits traits dans un seul `beginPath`. Sauter les détails sous 25 px/m (`env.pxParM`).
