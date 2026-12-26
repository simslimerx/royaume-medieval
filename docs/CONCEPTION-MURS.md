# Bâtir mur par mur : note de conception (M1)

But : remplacer le rectangle glissé par des murs tracés un à un (PROMPT.md, « Bâtir mur par mur »), sans réécrire le dessin, le moteur ni la simulation. M2, M3, M6 à M9 et la partie modèle de M14 et de M15 sont codés (`src/modele/graphe.ts`, `faces.ts`, `segments-graphe.ts`, `pont.ts`, `murs.ts`, `anciennes.ts`) ; l'interface ne s'en sert pas encore.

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

- **Cour** : une face marquée `cour` n'a ni toit ni sol, et ses murs comptent comme extérieurs. C'est automatique, et seulement quand la face entoure un arbre, un rocher, une route, un grand objet ou une autre maison. Partout ailleurs, une forme fermée de murs pleins reçoit un toit. Pour un jardin fermé, le joueur trace des murets ou laisse un passage.
- **Demi-cloison** : un mur qui avance dans une salle sans la couper se lit comme une cloison dont les deux côtés sont la même salle (`piece` = `autre`).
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

Fonctions à connaître : `accorder(plan, id, avant)` remet une maison d'accord après tout changement de ses murs ; `panDe`, `composantes`, `contourSalle` servent aux commandes et au dessin. `SegmentMur.piece` porte l'identifiant de la **salle**, et `cote` compte les côtés de son contour entier (`contourSalle`), pas ceux d'un morceau.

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
| `aimanterTrait(etat, point, { chaine, aimant, distance })` | Point accroché, par ordre de priorité : premier coin de la chaîne, coin, mur, angle droit ou 45° ou prolongement, longueur ronde (0,5 m). Rend les aimants à dessiner. |
| `poserMur(etat, depuis, vers, { mur })` | Pose un mur. S'accroche aux coins et murs à moins de 5 cm, coupe ceux qu'il touche ou traverse, réunit les bâtis reliés, ferme les salles. Rend le coin d'arrivée et `fermees`. |
| `fermer(etat, dernier, premier, { mur })` | Le dernier mur de la chaîne : `poserMur` vers le premier coin. |
| `deplacerCoin(etat, maisonId, coinId, point, { bloquer? })` | Les murs du coin suivent, et les cloisons qui s'y appuient. Le bout d'une cloison glisse le long du mur qui la porte ; pour plier ce mur, on le coupe d'abord. |
| `deplacerPan(etat, maisonId, murId, distance, { bloquer? })` | Le pan garde sa direction ; ses voisins s'allongent. Si un voisin est parallèle, un petit mur de raccord naît. |
| `couperMur(etat, maisonId, murId, position)` | Ajoute un coin `voulu`. |
| `supprimerMur(etat, maisonId, murId)` | Retire le pan, avec ses portes et fenêtres. |
| `changerMateriauMur(etat, maisonId, materiau, murId?)` | Un pan, ou tous les murs si `murId` est absent. |
| `changerGenreMur(etat, maisonId, murId, 'muret' ou null)` | Mur plein ou muret. Une pièce peut s'ouvrir ou se fermer ; un muret perd ses fenêtres. |
| `poserOuverture(etat, { type, maisonId, murId, ou, largeur?, style?, libre? })` | Sur n'importe quel mur, libre ou non. Pas de fenêtre dans un muret ; une porte, oui. |
| `glisserOuverture(etat, maisonId, id, point)` | Glisse le long du mur, d'un angle à l'autre, en gardant sa largeur. |
| `reglerLargeur(etat, maisonId, id, 'a' ou 'b', point)` | Tire un bord, l'autre ne bouge pas. `bordsOuverture` donne les deux poignées. |

`changerSol`, `changerToit`, `deplacerMaison`, `tournerMaison`, `dupliquerMaison`, `supprimerMaison`, `poserPlan`, `enregistrerPlan`, `basculerBattant` et `reglerHabitude` gardent leur nom ; elles acceptent aussi une enceinte quand cela a un sens. Un tracé en chaîne fait un pas d'annulation par mur.

### Ce qui se passe quand la forme change

| Événement | Toit et sol | Meubles | Portes et habitudes |
|---|---|---|---|
| **Se ferme** | Toit choisi dans l'outil, ou l'ancien ; terre battue, ou l'ancien sol | Ceux qui sont dedans y entrent | Les portes gardent leur état ; habitudes par défaut, ou les anciennes |
| **Se rouvre** | Le toit part, avec l'avis « Cette maison n’est plus fermée. ». Le bâti retient toit et sols dans `souvenir` ; le sol reste dessiné, grisé | Ils restent sur place, visibles, à ciel ouvert et grisés comme le sol | Gardées ; tant que c'est ouvert, rien ne se barre tout seul |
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

`versMurs(plan, id)` (`pont.ts`) transforme n'importe quel ancien plan :
1. Deux murs dos à dos à moins de 5 cm sont ramenés sur la même ligne. `segmentsMur` donne ensuite les murs, déjà coupés aux jonctions ; les bouts à moins de 7,5 cm sont soudés.
2. Chaque segment devient un mur avec le matériau dessiné aujourd'hui (pour une cloison entre deux matériaux, celui de la première pièce).
3. `placerOuvertures` dit sur quel mur est chaque ouverture ; elle garde identifiant, largeur et style.
4. Chaque pièce devient une salle : même identifiant, même sol, même coin de départ. Une face sans pièce (cour intérieure) devient une cour.

- **Sauvegardes et parties copiées** : `VERSION_ETAT` passe de 2 à 3, pour qu'une vieille page refuse proprement. On enregistre le graphe, pas les champs calculés. La version de la carte ne change pas : **aucun pays n'est effacé**.
- **Quand** : une partie d'une version précédente est convertie à la lecture. Une partie de la version 3 se relit telle quelle : une maison encore en pièces, créée par l'ancien outil, y reste jusqu'à ce que M11 appelle `mettreEnMurs(etat)`.
- **Plans tout faits et demeures du village d'essai** : ils restent écrits en pièces, et se posent en pièces.
- **Plans personnels** (version 2, la 1 se lit toujours) : une maison faite de murs y garde ses murs. Si elle peut se dire en pièces, elle se pose comme avant ; sinon (pièce en L, muret, matériaux mêlés) on pose ses murs, à l'écart de tout autre bâti.
- **Pertes acceptées** : les ouvertures déjà invisibles, faute de mur, et les écarts de quelques centimètres entre pièces mal jointes.
- **Preuve (M3)** : les plans tout faits, les bâtiments du village d'aperçu et toutes les maisons du pays d'essai donnent les mêmes contours, murs et ouvertures ; les plans tout faits donnent aussi le même devis et exactement les mêmes traits, de jour, de nuit, toit fermé ou ouvert. Sur 922 maisons bâties au hasard, toutes se convertissent sans perdre une pièce, un sol ou une ouverture ; les seules différences viennent de pièces jointes à quelques centimètres près.

## 5. Le découpage

| # | Contenu | Fichiers | Fini quand | Après |
|---|---|---|---|---|
| **M2** | Graphe pur : normaliser, faces, découpe convexe, identités ; types facultatifs | `modele/graphe.ts`, `modele/faces.ts`, `modele/plan.ts` (types) | Tests de formes (L, T, U, biais, cour, demi-cloison) et 500 suites au hasard : aucun invariant rompu | M1 |
| **M3** | Pont : `versMurs`, `segmentsMur` et `placerOuvertures` sur le graphe | `modele/plan.ts`, `modele/pont.ts` | Aller-retour exact sur tous les plans ; dessin identique sur les vignettes de maison | M2 |
| **M4** | Rendu des murs et des sols par salle | `rendu/maison/` : `index`, `murs`, `murs-riches`, `sols`, `cadre-sol`, `textures-riches`, `sols-riches`, `sols-nobles` | Planche : L, T, biais, bout de mur, deux matériaux ; anciennes images inchangées | M3 |
| **M5** | Toit d'une salle non convexe | `rendu/maison/geometrie-toit.ts` | Le toit ne dépend plus de la découpe ; `plan-toit` et `toit-jonctions` verts | M3 |
| **M6** | Commandes de tracé : poser, fermer, couper, supprimer, muret, cour automatique, souvenir ; `enceintes` dans l'état, l'historique et la recherche | `modele/murs.ts`, `assemblage.ts`, `rangement.ts`, `regles.ts`, `etat.ts`, `index-spatial.ts`, `historique.ts`, `jeu/contrat.ts` | Chaque ligne des deux tableaux du § 3 a son test | M3 |
| **M7** | Sauvegarde version 3, plans personnels | `sauvegarde.ts`, `plans.ts`, `donnees/plans.ts` (type) | Anciennes parties relues sans perte ; aller-retour au hasard | M6 |
| **M8** | Retouches : coin, pan, matériau, ouvertures ; bouger, tourner, dupliquer ; portes et volets | `modele/murs.ts`, `maisons.ts`, `ouvertures.ts`, `portes.ts` | Tests, et suites de gestes au hasard | M6 |
| **M9** | Toucher et aimants | `cibles.ts`, `aimants.ts` | Un coin, un pan, un mur libre se touchent ; aimants testés | M8 |
| **M10** | Moteur : enceintes, clés, lumière par salle | `jeu/moteur/` (voir § 2) | Un mur libre s'affiche, se repeint et s'éclaire bien ; fluidité inchangée | M4, M6 |
| **M11** | Interface : outil Mur, poignées, menus | `jeu/interface/` (voir § 2) | Parcours complet au doigt et à la souris, sur téléphone simulé | M9, M10 |
| **M12** (fait) | Retrait du rectangle et des commandes par pièce ; notices | `pieces.ts`, `index.ts`, `GUIDE.md`, `batir.ts`, `scripts/essai-jeu.mjs`, tests | Plus aucune trace ; tout est vert | M11 |
| **M13** | Économie et simulation (muret, passage libre et poteaux compris) | `economie/couts.ts`, `simulation/` | Un enclos se chiffre, se bâtit mur par mur et arrête les gens | M12 |

| **M14** | Sol peint dehors (§ 9 e) | `modele/dallage.ts`, `sauvegarde.ts`, `jeu/contrat.ts`, rendu du sol, moteur, interface | Une terrasse se peint, se gomme, s'annule et se sauve | M12 |
| **M15** | Poteaux et toits sans murs (§ 9 f) | `modele/murs.ts`, `segments-graphe.ts`, `rendu/maison/`, moteur, interface | Halle, galerie et appentis sur la planche, puis dans le jeu | M12 |

**En parallèle, sans fichier commun** : M4, M5 et M6 après M3 ; M7 et M8 après M6 ; M10 avec M8 puis M9. M8 et M9 se suivent. L'ancien outil marche jusqu'à M12, à une condition : dès M6, les anciennes commandes par pièce passent par `versMurs` à la sortie, pour que l'état reste cohérent.

**Où s'arrêter pour montrer** : après M5, une planche de formes ; après M11, le jeu.

## 6. Les types proposés

Déjà dans `src/modele/plan.ts` : `Coin`, `Mur` (avec `genre?: 'muret' | 'poteaux'`), `Salle`, `SANS_SOL`, `PlanMurs`, `estEnMurs`, et les champs facultatifs `Piece.salle`, `Ouverture.libre`, `Ouverture.murId`, `Ouverture.surMur`, `PlanMaison.coins`, `.murs`, `.salles`, `SegmentMur.murId` et `.genre`, plus le type de segment `'libre'`.

Ajoutés en M6 : `SalleOuverte` (`id`, `sol`, `contour`) et `PlanMaison.souvenirs`, pour les salles rouvertes ; `EtatJeu.enceintes` et `CibleMur` dans `src/jeu/contrat.ts`. Le toit d'une maison rouverte reste simplement dans son champ `toit`.

Ajouté en M14 : `Dallage`, `COTE_DALLE` et `EtatJeu.dallages` dans `src/jeu/contrat.ts`.

`position` garde son sens d'aujourd'hui (le long du côté de la pièce) pour les lecteurs actuels ; `surMur` (0..1 de `a` vers `b`) est la valeur vraie. `CibleMur` reste à part de `Cible` jusqu'à M11 : élargir `Cible` plus tôt empêcherait l'interface de compiler. À M12, elle y remplace `sommet` et `mur`.

### Ce que rendent les commandes de M6

`poserMur(etat, depuis, vers, { mur?, genre?, toit?, sol? })`, `fermerMurs(etat, dernier, premier, options)`, `supprimerMur(etat, maisonId, murId)`, `couperMur(etat, maisonId, murId, position)` rendent un `ResultatMur` : un `ResultatDetaille`, plus `maisonId`, `mur` (le pan posé), `arrivee` (`{ coinId, point }`, d'où part le mur suivant) et `fermees` (pièces qui viennent de se fermer). `maisonId` désigne aussi bien une enceinte : `batiDe(etat, id)` et `batis(etat)` cherchent dans les deux listes. Un petit objet posé dans la forme (pot, banc) empêche de la fermer et le dit ; seuls un arbre, un rocher, une route, un grand objet, un lieu ou une autre maison en font une cour.

### Ce que M8a ajoute (`src/modele/retouches.ts`)

- **Tirer** : `deplacerCoin` et `deplacerPan` s'arrêtent à la première limite (`bloque: true`, la phrase dans `avis`), ou refusent avec `bloquer: false`. `distanceMur(etat, maisonId, murId, point)` dit de combien tirer un mur pour qu'il passe sous le doigt ; `normaleMur` donne la direction. À appeler toujours sur l'état du début du geste.
- **En tirant**, une pièce ne passe jamais par-dessus un arbre et ne devient pas une cour. Les meubles restent dans leur pièce, les portes gardent leur place. Un mur qui vient toucher une maison voisine s'y relie ; il ne la traverse pas. Le raccord d'un demi-mur fait au moins 40 cm.
- **Bâti entier** : `deplacerMaison`, `tournerMaison`, `dupliquerMaison`, `supprimerMaison`, `changerToit` et `enregistrerPlan` acceptent aussi une enceinte ou une maison en L, sous les mêmes noms. Mur contre mur, deux bâtis se réunissent. Une maison rouverte emmène les meubles qui l'attendent.
- **Murs libres** : arbres, objets, clôtures et meubles s'en écartent ou sont refusés ; on ne rend pas le terrain sous une enceinte. Un meuble tient à cheval sur la découpe d'une pièce en L.

### Ce que M8b ajoute (`src/modele/ouvertures-murs.ts`)

- **Portes et volets** gardent leur identifiant, donc leur état, à travers toutes les retouches, même en changeant de maison. Une ouverture qui n'a plus de place est retirée, et le résultat le dit.
- **Passage sans porte** : `libre: true`. Toujours franchissable (`peutPasser`), compté par `ouvertSurDehors` dans `passages`. Lui donner un modèle de porte lui rend un battant.
- **Pièce sans entrée** : `poserMur`, `supprimerMur` et les gestes rendent `sansEntree`, une fois, quand une pièce naît sans porte ou perd la sienne. Chaque élément porte une `proposition` à donner telle quelle à `poserOuverture` : sur la cloison d'abord, sinon sur le plus long mur. `piecesSansEntree(etat, maisonId)` les liste à tout moment.
- **Portillon** : trois modèles (`PORTILLONS`), dans un muret seulement. Portes ordinaires et passages y sont admis aussi. Si le muret devient un mur plein, le portillon devient la porte ordinaire de son niveau.
- **Prix** (M13) : fixe par modèle, quelle que soit la largeur. Un passage n'a pas encore de prix à lui : il est compté comme une porte.

## 7. Risques

1. **Toit d'une salle biaise** (M5) : seul endroit où la géométrie actuelle ne suffit pas. Solution de repli : une noue de plus, laide mais sans trou.
2. **Sols riches et nobles** dans une salle en L (M4) : bordures et motifs centrés à généraliser. Repli : pas de bordure dans une salle non convexe.
3. **Période de transition** : deux façons d'écrire une maison de M3 à M12. Un test vérifie après chaque commande que les champs calculés correspondent aux murs.
4. **Fichiers partagés** : `src/jeu/moteur` est en reprise ailleurs ; M10 attend que ce travail soit rendu.
5. **Gestes au téléphone** : coins serrés et murs courts se touchent mal. À essayer tôt, dès M9, sur un écran simulé.

## 8. Décisions du client

1. **Forme fermée** : pas de bouton « Cour, sans toit ». Des murs pleins qui se ferment reçoivent toujours un toit, sauf autour d'un arbre, d'un rocher, d'une route, d'un grand objet ou d'une autre maison.
2. **Maison rouverte** : on voit le sol et les meubles, à ciel ouvert, grisés, avec la phrase « Cette maison n’est plus fermée. ».
3. **Bouger une seule pièce** : retiré.
4. **Cloison supprimée entre deux sols** : celui de la plus grande pièce reste.
5. Non retenus : mur courbe, bouton couvert ou à ciel ouvert.

## 9. Structures suivantes

Leur place est réservée dans les types. Aucune n'oblige à refaire M2 ni M3.

| | Modèle | Commandes | Dessin | Moteur, gens, prix |
|---|---|---|---|---|
| **a. Muret** | `Mur.genre = 'muret'`. Déjà ignoré quand on cherche les salles. Il se coupe et s'accroche comme un mur | M6 : `poserMur(…, { genre })`, `changerGenreMur` | M4 : hauteur et ombre basses, dessus visible, pas de poteau ni de fenêtre | M10, M13 : arrête les gens, moins cher qu'un mur |
| **b. Passage sans porte** | Une ouverture de type `porte` avec `libre: true` : tous les lecteurs la prennent déjà pour une porte | Fait (M8) : `poserOuverture(…, { libre: true })`, ou `changerOuverture(…, { libre })` ; sans battant dans `ouvrirBattant`, `barrerPorte` et `basculerBattant` | M4 : arche ou simple baie, sans battant ; lumière entière | M13 : toujours franchissable, compte comme ouverte pour le froid |
| **c. Ouvertures glissantes** | Rien de neuf : `surMur` et `largeur` | Fait (M8) : `glisserOuverture`, `reglerLargeur` ; `bornesLargeur` va des deux tiers à une fois et demie la largeur conseillée du modèle | Rien | Le prix reste fixe par modèle, **quelle que soit la largeur** |
| **d. Même geste pour les tracés** | `TracePose` ne change pas | Fait (M9) : `nouvelleChaine`, `viserChaine`, `avancerChaine`, `reculerChaine` (`src/modele/chaine.ts`), communs aux murs, murets, clôtures, haies et routes ; un pas d'annulation par trait | Rien | M11 : un seul outil « en chaîne ». Notice : `src/modele/GUIDE.md`, « L'outil Mur, de bout en bout » |
| **e. Sol peint dehors** | Fait (M14) : `EtatJeu.dallages`, un masque de cases d'un demi-mètre par matériau | `peindreSol`, `gommerSol`, `remplirSol`, `devisSol` (`src/modele/dallage.ts`) ; sur son terrain, autour des arbres et des rochers ; peindre remplace. Une maison posée dessus cache le sol sans l'effacer. Depuis, on peint aussi dedans : `PlanMaison.dalles`, dans le repère de la maison (`src/modele/sols-dedans.ts`) | À faire : contour adouci, bords mangés par l'herbe, neige posée dessus | À faire : couche sous tout le reste, sols des pièces compris ; les gens y marchent comme sur une route |
| **f. Poteaux et toits sans murs** | `Mur.genre = 'poteaux'`. Une forme fermée par des poteaux, ou par des poteaux et des murs, est déjà une salle, sans sol (`SANS_SOL`) | Fait (M15) : même outil Mur ; appentis et porche partent d'un mur existant ; sol facultatif ; objets, routes et meubles dessous (`src/modele/halles.ts`) | M5 : même toit qu'une salle. M15 : une rangée de poteaux au lieu du mur, pas de sol, ombre du toit seul | M15 : on voit dessous quand le toit s'efface ; les gens passent entre les poteaux ; protège de la pluie, pas du froid |

**Pourquoi un masque pour le sol dehors** : on peint, on gomme et on fusionne sans jamais fabriquer de polygone impossible, et le pinceau du terrain existe déjà. Le bord en escalier, contre une maison de biais, est caché par les murs ; ailleurs le dessin l'adoucit.

**Réglé en M15** : le mur commun entre une vraie pièce et une halle se lit comme un mur extérieur (volets, froid, porte à barrer, prix) par `facade(maison, segment)`. `segmentsDuGraphe` en fait toujours une cloison : le calcul du toit en a besoin.
