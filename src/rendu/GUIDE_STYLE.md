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
- **La clarté d'une pièce vient des objets qui éclairent.** Donner les meubles à `creerMaison` (option `meubles`, par pièce) ; elle fait la somme des puissances `rayon² × intensite`, la rapporte à la surface (`clarte`, 0 à 1, plafonnée) et répand une lueur d'ambiance de cette force, en plus de la tache vive de chaque source. Rien ne traverse les murs. Une bougie seule : pièce sombre avec un petit rond chaud. Un âtre et deux lanternes : presque le plein jour. Aucune source : pièce sombre et bleutée, même habitée.
- `piecesEclairees` : pièces où quelqu'un veille, donc où les sources sont allumées. Ailleurs, `env.eteint` vaut vrai : ne dessiner ni flamme ni braise.
- La lueur des fenêtres et des portes, et la couleur des vitres, suivent la clarté de la pièce.
- Meuble lumineux : `lumiere: true` et `eclairage: { rayon, intensite }` dans `src/donnees/meubles.ts`, puis `eclairage(p, x, y)` dans le dessin. Repères : bougie 1,8 m / 0,8 ; lanterne 3 / 0,9 ; foyer 3 / 1 ; âtre 4,2 / 1,15.
- Échantillon isolé, sans maison : `lumierePiece(polygone, x, y)`, ou `lumiereAmbiance` et `clarte` avec un vrai meuble.
- Devant une porte ou une fenêtre éclairée : `lumiereOuverture(x, y, angleVersDehors, largeur)`.
- Lanterne, torche, foyer : `lumiereFlamme(x, y, rayon, intensite)`. Rayon 2 bougie, 3 lanterne, 4 lampadaire ou âtre, 5 grand feu.
- Le pipeline pâlit les couleurs la nuit (`PALEUR_*` dans `pipeline.ts`) : un peu partout, davantage sous les lumières du dehors (l'herbe devient olive doré, jamais fluo), pas du tout dans la lumière d'une pièce. Une lumière **avec** `decoupe` et `scintille` est tenue pour une flamme d'intérieur, **sans** `decoupe` pour une flamme du dehors.
- Feuillage bleu ou violet : `teintesDeNuit` l'assombrit, sinon la nuit bleue le rendrait électrique.
- `Lumiere.couleur` est la teinte d'une surface blanche tout près de la source : claire et dorée, jamais un orange saturé.
- Vitre ou verre allumé : passer de la couleur de jour à `PALETTE.vitreEclairee` selon `env.nuit`.

## Métal brillant : or, cuivre, laiton

La nuit pâlit tout ce qui est dehors, l'or comme le reste. Pour qu'il garde un léger éclat :

1. Faire passer la couleur du métal par `eclatMetal(couleur, env)` (`metaux.ts`), **avant** toute variation (`varierDe`, `eclaircir`...). Le jour, elle revient à l'identique. Troisième argument, facultatif : la force, 0 à 1 (0,15 pour un cuivre verdi).
2. Mettre `brille: true` sur l'`ObjetScene` : un reflet discret s'ajoute la nuit. **Pour les objets du dehors et les toits seulement.** Dans une pièce éclairée, l'étape 1 suffit, à 0,6 au plus : le métal est déjà dans la lumière.

- Le fer, le plomb et l'étain restent ternes : ne rien faire.
- Rien à découper : le reflet est la différence entre deux dessins, métaux vifs et métaux noirs. Le dessin doit donc être le même à chaque appel, et ne jamais choisir une forme selon la couleur du métal.
- Ce n'est pas une lampe. Pour éclairer autour, déclarer des `lumieres`.
- Exemples : `toitDeNuit` (`maison/toits-riches.ts`), `porteDeNuit` (`maison/ouvertures-styles.ts`).

## Meubles : la richesse se lit d'abord à ce qu'ils portent

Vu du dessus, on ne voit qu'un plateau : deux meubles voisins se ressemblent vite. À chaque niveau, donner un contenu **plus abondant et plus précieux**, et une finition un peu meilleure (`donnees/finitions.ts`).

- Buffet d'étain, commode et sa toilette, cabinet de curiosités, pendule et porcelaines, écrins : une idée par niveau, reconnaissable sans lire le nom.
- Quelques objets nets, de 0,15 à 0,35 m, plutôt que des miettes. Laisser voir le plateau, et rester dans la taille de la fiche.
- Les modèles d'un meuble portent des objets différents, mais de même valeur.
- Piocher dans `meubles/objets.ts`, `papeterie.ts` et `vaisselle.ts`. Juger les neuf niveaux côte à côte, à 46 px/m : chacun doit se distinguer de son voisin au premier coup d'œil.

## À ne pas faire

- `Math.random`, `Date.now`, images, polices externes, `ctx.filter` et `shadowBlur` (absents ou lents sur téléphone).
- Aplats nus, dégradés lisses « informatiques », lignes parfaitement droites, coins parfaits.
- Vue de côté : on voit le dessus des choses, jamais une façade.
- Aucun élément repris des cartes de référence.
- Coût : grouper les petits traits dans un seul `beginPath`. Sauter les détails sous 25 px/m (`env.pxParM`).
