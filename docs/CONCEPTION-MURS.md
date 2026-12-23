# Bâtir mur par mur : note de conception (M1)

But : remplacer le rectangle glissé par des murs tracés un à un (PROMPT.md, « Bâtir mur par mur »), sans réécrire le dessin, le moteur ni la simulation. Rien n'est encore codé.

**L'idée en trois phrases.** Les murs deviennent la source de vérité : des coins, et des murs qui les relient. Le modèle en déduit les salles, puis fabrique lui-même les `pieces` convexes et les `ouvertures` d'aujourd'hui, que tous les voisins continuent de lire. Une salle convexe donne exactement une pièce, avec le même identifiant et le même contour qu'avant : les maisons existantes doivent donc se dessiner à l'identique.

## 1. Le modèle de données

### Un bâti
Un **bâti** est un ensemble de murs reliés entre eux, avec sa position et son angle, comme `PlanMaison` aujourd'hui. On garde ce type et on lui ajoute `coins`, `murs` et `salles`. Déplacer ou tourner un bâti ne change que `x`, `y`, `angle`.

- **Avec au moins une salle couverte** : c'est une maison, rangée dans `etat.maisons`.
- **Sinon** : ce sont des murs libres (enclos, ruine, maison rouverte), rangés dans une nouvelle liste `etat.enceintes`, du même type.

Le bâti garde son identifiant, sa graine, son toit choisi, ses habitudes et son propriétaire quand il passe d'une liste à l'autre. Pourquoi deux listes : bien des lecteurs supposent qu'une maison a une pièce (`plan.pieces[0]!` dans le rendu, `contoursMonde(h)[0]!` dans la simulation). Avec deux listes, un voisin pas encore adapté ignore les murs libres au lieu de tomber en panne.

### Règles du graphe, vraies après chaque commande
1. Deux murs ne se touchent qu'à un coin commun. Un mur touché en T ou traversé est coupé à cet endroit.
2. Pas deux coins à moins de 5 cm (`TOLERANCE`), ni deux murs entre les mêmes coins.
3. Un coin aligné qui ne sert plus à rien disparaît (cloison supprimée) et les deux moitiés se recollent si elles ont le même matériau. Un coin posé exprès par « couper en deux » porte `voulu` et reste.
4. Une ouverture appartient à un mur, à une position 0..1 depuis son coin `a`.

**Ce que le joueur appelle « un mur » est un *pan*** : la suite de murs alignés de même matériau, que seules des jonctions en T découpent. Tirer, peindre ou supprimer agit sur le pan. Un coin `voulu` arrête le pan. Sans cela, une façade où s'appuie une cloison se casserait en deux quand on la tire.

### Les salles
On suit les murs pour trouver les faces fermées. Les bouts de mur qui pendent dans une salle (demi-cloison) ne la découpent pas. Une salle peut être en L, en biais ou en U.

- **Cour** : une face marquée `cour` n'a ni toit ni sol, et ses murs comptent comme extérieurs. C'est automatique quand la face entoure un arbre, un rocher, une route, un grand objet ou une autre maison ; ailleurs, le joueur choisit (question 1).
- **Trou** : une salle couverte ne peut pas contenir de murs reliés à rien ; on refuse ce tracé. Une maison autour d'une cour reste possible, dès qu'un mur relie l'anneau intérieur à l'extérieur. C'est une limite assumée de la première version.

### Identités stables
Après chaque changement, on relie les nouvelles faces aux anciennes salles :

| Cas | Règle |
|---|---|
| Même suite de murs (on a tiré un coin ou un pan) | même salle, quoi qu'il arrive à sa forme |
| Une cloison coupe une salle | la partie qui recouvre le plus l'ancienne garde l'identifiant ; l'autre en reçoit un neuf et **copie le sol** |
| Une cloison est supprimée | la plus grande des deux garde identifiant **et sol** ; un avis le dit si les sols différaient |
| Égalité | le plus petit numéro l'emporte, pour un résultat toujours identique |

- **Meubles** : ils appartiennent au bâti et à une position, jamais à une salle. Ils ne bougent donc pas quand une salle est coupée ; un meuble en travers du nouveau mur est rangé à côté, comme aujourd'hui (`rangerMeubles`).
- **Lumière** : la somme des sources qui se trouvent dans la salle. Rien à transférer.
- **Portes et volets** : leur état est rangé par identifiant d'ouverture. Couper un mur garde ces identifiants. Le plus long morceau garde l'identifiant du mur.

## 2. Le pont avec l'existant

`PlanMaison.pieces` et `PlanMaison.ouvertures` deviennent des **champs calculés** à la fin de chaque commande, jamais enregistrés ni modifiés à la main.

- Salle convexe : **une** pièce, `id` = identifiant de la salle, contour partant du même coin qu'avant, coins alignés inutiles retirés.
- Salle non convexe : plusieurs pièces convexes. La première porte l'identifiant de la salle, les suivantes `salle-7~1`, `salle-7~2` ; toutes portent `salle`.
- **Règle de découpe : toujours dans le prolongement d'un mur, jamais en diagonale.** Je l'ai essayée sur le calcul de toit actuel : deux découpes différentes d'un même L, d'un T ou d'un coude de biais donnent le même toit (écart nul). Une découpe en diagonale d'un L ajoute deux corps et trois noues, avec jusqu'à 21 cm d'écart. Un L à murs non parallèles montre encore jusqu'à 23 cm d'écart selon la découpe : c'est le risque principal, traité en M5.
- Un plan **sans** `murs` (catalogue, planche, vignettes, icône, essais) suit l'ancien chemin. Ces fichiers n'ont rien à changer.

`segmentsMur` et `placerOuvertures` gardent leur signature. Quand le plan a des murs, ils lisent le graphe : aucun segment entre deux morceaux d'une même salle, matériau pris sur le mur, et un troisième type `'libre'`.

### Ce que chaque voisin doit changer

| Voisin | À changer | Reste tel quel |
|---|---|---|
| **Rendu des murs** (`maison/index.ts`, `murs.ts`, `murs-riches.ts`) | Murs `'libre'` : épaisseur d'un mur extérieur, deux faces finies, ombre des deux côtés, bout de mur fermé. `onglet` ne traite que deux murs extérieurs : à trois murs ou plus, chacun s'arrête au poteau. Deux matériaux qui se rejoignent : le plus épais passe, l'autre bute ; le poteau prend le matériau du plus épais. Ne plus lire `pieces[0].mur` pour l'épaisseur ni la hauteur. Accepter un plan sans pièce. | `dessinerMur`, `dessinerPoteau`, portes, fenêtres et `vantaux.ts` : ils travaillent sur un segment. |
| **Sols** (`sols.ts`, `cadre-sol.ts`, `textures-riches.ts`, `sols-riches.ts`, `sols-nobles.ts`) | Un seul dessin par **salle**, avec son contour entier, sinon ombres, usure et bordures montrent la couture. `rentrer`, `coeur` et les `bordsDe(champ)` supposent une forme convexe : bordures et motifs centrés sont à généraliser. | Une salle convexe. Les textures simples, qui sont découpées au contour (à confirmer en M4). |
| **Toit** (`geometrie-toit.ts`) | `calculerToit` ne réunit les pièces que s'il existe une cloison : utiliser « deux pièces se touchent ». Pour une salle biaise, chercher les plus grandes formes convexes du contour au lieu de partir des morceaux. Exclure les cours. | Dessin du toit, neige, cheminées, jonctions, maison de plusieurs salles. |
| **Lumière de nuit** (`maison/index.ts`, `placement.ts`, `moteur.ts`) | `piecesEclairees`, `meubles` et `puissances` vont par pièce : les additionner par `salle ?? id`, et découper la lumière au contour de la salle, pas du morceau. Demi-cloison : pas d'ombre de lumière, comme aujourd'hui pour un meuble. | Lueurs des fenêtres et des portes. Une ouverture dans un mur libre n'éclaire rien. |
| **Moteur** (`scene.ts`, `sujets.ts`, `atelier.ts`, `moteur.ts`, `placement.ts`) | Peindre aussi `etat.enceintes` (sujet sans toit ni plancher). `clePlan` et `zoneModifiee` : ajouter les murs, leurs matériaux et leurs coins, sinon un mur repeint ne se redessine pas. Boîte calculée sur les murs. `MURS[p.mur]` : lire les murs. Vérifier dans `lumieres-gl.ts` qu'une découpe en L est bien remplie. | Blocs, caméra, ombres, animation des battants. |
| **Simulation** (`grille.ts`, `chantiers.ts`, `travaux.ts`, `taches.ts`) | Les murs libres arrêtent les gens, et leurs portes se franchissent. Un chantier pour une enceinte. Place de travail le long du mur en cours. Chantier « mur par mur » : le registre compte aujourd'hui des mètres par matériau ; il faudra des clés par mur pour savoir lequel est debout. | `batiDe`, qui lit `segmentsMur`. `BatiMaison.pieces` tant que les identifiants de salle sont stables. |
| **Économie** (`couts.ts`) | Compter un mur libre au prix d'un mur extérieur ; accepter un plan sans pièce. | Tout le reste : il lit déjà les segments. |
| **Interface** (`outils/batir.ts`, `poignees.ts`, `poser.ts`, `actions.ts`, `selection.ts`, `session.ts`, `tiroirs/contenus.ts`) | Nouvel outil Mur, poignées de coin et de pan, menu d'un mur, fin du rectangle. « N pièces » compte les salles. | Portes, meubles, toits, déplacer et tourner une maison entière. |

## 3. Les commandes

Toutes rendent un `ResultatDetaille`, ne modifient pas l'état reçu, et servent aussi d'aperçu pendant le geste.

| Commande | Effet |
|---|---|
| `aimanterMur(etat, depuis, point, options)` | Point accroché, par ordre de priorité : premier coin de la chaîne, coin, mur, angle droit ou 45° ou prolongement, longueur ronde (0,5 m). Rend les aimants à dessiner. |
| `poserMur(etat, depuis, vers, { mur })` | Pose un mur. S'accroche aux coins et murs à moins de 5 cm, coupe ceux qu'il touche ou traverse, réunit les bâtis reliés, ferme les salles. Rend le coin d'arrivée et `fermees`. |
| `fermer(etat, dernier, premier, { mur })` | Le dernier mur de la chaîne : `poserMur` vers le premier coin. |
| `deplacerCoin(etat, maisonId, coinId, point)` | Les murs du coin suivent. |
| `deplacerPan(etat, maisonId, murId, distance)` | Le pan garde sa direction ; ses voisins s'allongent. Si un voisin est parallèle, un petit mur de raccord naît. |
| `couperMur(etat, maisonId, murId, position)` | Ajoute un coin `voulu`. |
| `supprimerMur(etat, maisonId, murId)` | Retire le pan, avec ses portes et fenêtres. |
| `changerMateriauMur(etat, maisonId, mur, murId?)` | Un pan, ou tous les murs si `murId` est absent. |
| `poserOuverture(etat, { type, maisonId, murId, ou, … })` | Sur n'importe quel mur, libre ou non. |
| `reglerCour(etat, maisonId, salleId, cour)` | Salle couverte ou cour. |

`changerSol`, `changerToit`, `deplacerMaison`, `tournerMaison`, `dupliquerMaison`, `supprimerMaison`, `poserPlan`, `enregistrerPlan`, `basculerBattant` et `reglerHabitude` gardent leur nom ; elles acceptent aussi une enceinte quand cela a un sens. Un tracé en chaîne fait un pas d'annulation par mur.

### Ce qui se passe quand la forme change

| Événement | Toit et sol | Meubles | Portes et habitudes |
|---|---|---|---|
| **Se ferme** | Toit choisi dans l'outil, ou l'ancien ; terre battue, ou l'ancien sol | Ceux qui sont dedans y entrent | Les portes gardent leur état ; habitudes par défaut, ou les anciennes |
| **Se rouvre** | Le toit part. Le bâti retient toit et sols dans `souvenir` | Ils restent sur place et passent « dehors » | Gardées ; tant que c'est ouvert, rien ne se barre tout seul |
| **Se referme** | Chaque face reprend le sol du souvenir qu'elle recouvre le plus | Ils rentrent, selon leur place | Reviennent |
| **Fusion** | Toit de la maison qui avait la plus grande surface, comme aujourd'hui | Suivent | Habitudes de cette même maison. Propriétaires différents : refusé |
| **Séparation** | Les deux gardent toit et sols | Selon leur place | Copiées ; le plus grand morceau garde l'identifiant |

Déplacer une maison rouverte emporte les meubles qui sont dans ses anciennes salles. « Garder le plan » enregistre coins, murs, salles, ouvertures, toit, habitudes et meubles, sans l'état du moment. Des murs libres peuvent aussi devenir un plan.

### Limites et phrases
Les seuils actuels sont gardés.

| Limite | Phrase |
|---|---|
| Mur de moins de 0,4 m | « Ce mur est trop court. » |
| Deux murs à moins de 30° | « Ces deux murs sont trop serrés. » |
| Salle de moins de 2 m², ou de moins de 1 m de large | « Cette pièce serait trop petite. » |
| Mur posé sur un autre | « Il y a déjà un mur ici. » |
| Coin tiré à travers un autre mur | « Ce coin passerait de l’autre côté d’un mur. » |
| Hors du terrain, ou hors de chez soi | « Ce mur sort de ton terrain. » |
| Arbre ou objet sur le mur | « Un arbre ou un objet se trouve à cet endroit. » (existante) |
| Route sous le mur | « Une route passe à cet endroit. » (existante) |
| Maison d'une autre famille | « Cette maison n’est pas à toi. » |
| Mur isolé dans une salle | « Pars d’un mur de la pièce. » |
| Meuble impossible à ranger | phrase existante de `rangement.ts` |

La présence d'un arbre **à l'intérieur** ne bloque pas : la forme devient une cour, avec un avis (« Un arbre pousse au milieu : c’est une cour, sans toit. »).

## 4. La migration

`versGraphe(plan)` transforme n'importe quel ancien plan :
1. `segmentsMur` donne les murs, déjà coupés aux jonctions ; les bouts à moins de 7,5 cm sont soudés.
2. Chaque segment devient un mur avec le matériau dessiné aujourd'hui (pour une cloison entre deux matériaux, celui de la première pièce).
3. `placerOuvertures` dit sur quel mur est chaque ouverture ; elle garde identifiant, largeur et style.
4. Chaque pièce devient une salle : même identifiant, même sol, même coin de départ. Une face sans pièce (cour intérieure) devient une cour.

- **Sauvegardes et parties copiées** : `VERSION_ETAT` passe de 2 à 3, pour qu'une vieille page refuse proprement. On enregistre le graphe, pas les champs calculés. La version de la carte ne change pas : **aucun pays n'est effacé**.
- **Plans tout faits, plans personnels, demeures du village d'essai** : ils restent écrits en pièces et sont convertis à la pose.
- **Pertes acceptées** : les ouvertures déjà invisibles, faute de mur, et les écarts de quelques centimètres entre pièces mal jointes.
- **Preuve** : pour chaque plan, chaque demeure et 200 maisons au hasard, reconvertir le graphe redonne les mêmes contours, sols, ouvertures et devis.

## 5. Le découpage

| # | Contenu | Fichiers | Fini quand | Après |
|---|---|---|---|---|
| **M2** | Graphe pur : normaliser, faces, découpe convexe, identités ; types facultatifs | `modele/graphe.ts`, `modele/faces.ts`, `modele/plan.ts` (types) | Tests de formes (L, T, U, biais, cour, demi-cloison) et 500 suites au hasard : aucun invariant rompu | M1 |
| **M3** | Pont : `versGraphe`, `segmentsMur` et `placerOuvertures` sur le graphe | `modele/plan.ts`, `modele/pont.ts` | Aller-retour exact sur tous les plans ; dessin identique sur les vignettes de maison | M2 |
| **M4** | Rendu des murs et des sols par salle | `rendu/maison/` : `index`, `murs`, `murs-riches`, `sols`, `cadre-sol`, `textures-riches`, `sols-riches`, `sols-nobles` | Planche : L, T, biais, bout de mur, deux matériaux ; anciennes images inchangées | M3 |
| **M5** | Toit d'une salle non convexe | `rendu/maison/geometrie-toit.ts` | Le toit ne dépend plus de la découpe ; `plan-toit` et `toit-jonctions` verts | M3 |
| **M6** | Commandes de tracé : poser, fermer, couper, supprimer, cour, souvenir ; `enceintes` dans l'état, l'historique et la recherche | `modele/murs.ts`, `assemblage.ts`, `rangement.ts`, `regles.ts`, `etat.ts`, `index-spatial.ts`, `historique.ts`, `jeu/contrat.ts` | Chaque ligne des deux tableaux du § 3 a son test | M3 |
| **M7** | Sauvegarde version 3, plans personnels | `sauvegarde.ts`, `plans.ts`, `donnees/plans.ts` (type) | Anciennes parties relues sans perte ; aller-retour au hasard | M6 |
| **M8** | Retouches : coin, pan, matériau, ouvertures ; bouger, tourner, dupliquer ; portes et volets | `modele/murs.ts`, `maisons.ts`, `ouvertures.ts`, `portes.ts` | Tests, et suites de gestes au hasard | M6 |
| **M9** | Toucher et aimants | `cibles.ts`, `aimants.ts` | Un coin, un pan, un mur libre se touchent ; aimants testés | M8 |
| **M10** | Moteur : enceintes, clés, lumière par salle | `jeu/moteur/` (voir § 2) | Un mur libre s'affiche, se repeint et s'éclaire bien ; fluidité inchangée | M4, M6 |
| **M11** | Interface : outil Mur, poignées, menus | `jeu/interface/` (voir § 2) | Parcours complet au doigt et à la souris, sur téléphone simulé | M9, M10 |
| **M12** | Retrait du rectangle et des commandes par pièce ; notices | `pieces.ts`, `index.ts`, `GUIDE.md`, `batir.ts`, `scripts/essai-jeu.mjs`, tests | Plus aucune trace ; tout est vert | M11 |
| **M13** | Économie et simulation | `economie/couts.ts`, `simulation/` | Un enclos se chiffre, se bâtit mur par mur et arrête les gens | M12 |

**En parallèle, sans fichier commun** : M4, M5 et M6 après M3 ; M7 et M8 après M6 ; M10 avec M8 puis M9. M8 et M9 se suivent. L'ancien outil marche jusqu'à M12, à une condition : dès M6, les anciennes commandes par pièce passent par `versGraphe` à la sortie, pour que l'état reste cohérent.

**Où s'arrêter pour montrer** : après M5, une planche de formes ; après M11, le jeu.

## 6. Les types proposés

```ts
/** Dans le repère du bâti, en mètres. */
export interface Coin { id: string; x: number; y: number; /** Posé exprès : ne disparaît pas même s'il est aligné. */ voulu?: true }

export interface Mur { id: string; /** Identifiants de coins. */ a: string; b: string; materiau: string }

export interface Salle {
  id: string;
  sol: string;
  /** À ciel ouvert : ni sol ni toit. */
  cour?: true;
  /** Murs qui la bordent, dans l'ordre, à partir du coin de départ. Calculé. */
  murs: readonly string[];
  /** Coin où commence son contour : le dessin reste le même d'une fois à l'autre. */
  depart: string;
}

/** Ce qu'une maison rouverte retient, pour se refermer comme elle était. */
export interface Souvenir { toit: string; salles: readonly { id: string; sol: string; contour: readonly Vec[] }[] }

export interface Piece { /* … inchangé … */ /** Salle dont elle est un morceau. Absent : elle est la salle entière. */ salle?: string }
export interface Ouverture { /* … inchangé … */ /** Mur qui la porte ; `position` va alors de `a` vers `b`. `pieceId` et `cote` sont calculés. */ murId?: string; surMur?: number }

export interface PlanMaison {
  /* … inchangé ; `pieces` et `ouvertures` sont calculés si `murs` est là … */
  coins?: readonly Coin[];
  murs?: readonly Mur[];
  salles?: readonly Salle[];
  souvenir?: Souvenir;
}

export interface SegmentMur {
  /* … `piece` et `autre` portent l'identifiant de la salle ; `piece` vaut '' pour un mur libre … */
  type: 'exterieur' | 'cloison' | 'libre';
  murId?: string;
}

/** src/jeu/contrat.ts */
export interface EtatJeu { /* … */ enceintes?: readonly PlanMaison[] }
export type CibleMur =
  | { genre: 'coin'; maisonId: string; coinId: string }
  | { genre: 'pan'; maisonId: string; murId: string };
```

`position` garde son sens d'aujourd'hui (le long du côté de la pièce) pour les lecteurs actuels ; `surMur` (0..1 de `a` vers `b`) est la valeur vraie. `CibleMur` reste à part de `Cible` jusqu'à M11 : élargir `Cible` plus tôt empêcherait l'interface de compiler. À M12, elle y remplace `sommet` et `mur`.

## 7. Risques

1. **Toit d'une salle biaise** (M5) : seul endroit où la géométrie actuelle ne suffit pas. Solution de repli : une noue de plus, laide mais sans trou.
2. **Sols riches et nobles** dans une salle en L (M4) : bordures et motifs centrés à généraliser. Repli : pas de bordure dans une salle non convexe.
3. **Période de transition** : deux façons d'écrire une maison de M3 à M12. Un test vérifie après chaque commande que les champs calculés correspondent aux murs.
4. **Fichiers partagés** : `src/jeu/moteur` est en reprise ailleurs ; M10 attend que ce travail soit rendu.
5. **Gestes au téléphone** : coins serrés et murs courts se touchent mal. À essayer tôt, dès M9, sur un écran simulé.

## 8. Questions pour le client

1. **Un enclos entièrement fermé** devient une maison avec un toit, puisque c'est la règle. Comment faire une cour fermée ?
   a. Un bouton « Cour, sans toit » sur la forme fermée **(recommandé)** ; b. le jeu demande à chaque fermeture ; c. jamais de cour fermée : il faut laisser un passage.
2. **Maison rouverte** : que voit-on en attendant qu'elle se referme ?
   a. Le sol et les meubles, à ciel ouvert **(recommandé)** ; b. les meubles seulement ; c. rien, tout revient à la fermeture.
3. **Bouger une seule pièce** d'une maison (aujourd'hui possible) n'a plus vraiment de sens avec des murs partagés. On le retire ?
   a. Oui : on tire les murs, ou on bouge toute la maison **(recommandé)** ; b. non, garder la pièce détachable.
4. **Supprimer une cloison entre deux sols différents** : quel sol reste ?
   a. Celui de la plus grande pièce **(recommandé)** ; b. le jeu demande.
