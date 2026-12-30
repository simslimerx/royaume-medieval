# La fenêtre d'un atelier : les décisions

Choisies par le créateur le 30 décembre, transmises par la session principale. À voir dans `maquettes-atelier/atelier.html` (version A). Ce que le jeu fait aujourd'hui : `INVENTAIRE.md`.

Les décisions 1 à 9 sont du créateur. Les points 10 à 12 ont été réglés par la session principale. Le reste du document est une proposition technique : ce que la maquette montre, il l'a vu ; les détails des règles, non.

## Les décisions

1. **Des lignes** (version A). Une ligne par chose : son image, son nom, ses matières, sa durée, **Commander**.
2. **Une seule fenêtre.** Toucher ou tenir le doigt sur un atelier ouvre la même. Le petit menu disparaît pour les ateliers, ses gestes passent dans la fenêtre.
3. **Sans artisan, on commande d'avance.** La ligne dit « En attente d'un orfèvre » ; il s'y met en arrivant. Un bouton **Clouer** met un avis au babillard pour en faire venir un.
4. **Un chef-d'œuvre se fait à l'établi**, comme un bijou, va en réserve, et se place ensuite quand on veut.
5. **« Toujours en garder N »** se règle dans la fenêtre de l'atelier et dans Réserves : c'est le même réglage.
6. **Au-dessus du niveau : caché.** La fenêtre ne montre que ce qu'on peut faire aujourd'hui. Pas de ligne pâle « Dès le niveau 26 ».
7. **La file** : neuf lignes, neuf de chaque.
8. **Un chef-d'œuvre déjà en chantier** à sa place, dans une ancienne partie, s'y finit, sans conversion.
9. **Un composant manque et l'atelier sait le faire** : la ligne dit « Il faut 2 tissus : les faire d'abord », et un bouton commande les deux dans l'ordre. Jamais automatique sans demander. Pas de pièce nouvelle (pas de monture pour l'instant).
10. Le chevalet et le foyer gardent leur petit menu.
11. « Garder N » réglé dans plusieurs rangements : la fenêtre change le plus proche et écrit « dans 2 rangements ».
12. Si l'on refuse l'artisan venu, l'avis reste.

## La fenêtre, de haut en bas

- **Le titre** : portrait, nom de l'atelier, « Aubin, orfèvre, attend tes ordres ». Pas de croix : on touche à côté. Échap la ferme aussi.
- **Sans artisan** : « Pas d'orfèvre chez toi » / « Cloue un avis au babillard pour le faire venir » / **Clouer**. Quand le personnage peut le faire : « Un boulanger ferait mieux ».
- **L'ouvrage en cours** : image, nom, « Encore 6 h », jauge. Le toucher ouvre **M'en occuper** (si l'on sait), **Priorité**, **Y renoncer**.
- **« Ensuite »**, repliée, avec le nombre. Une ligne par ouvrage : « À son tour », « Attend : lapis », « En attente d'un orfèvre ». Le toucher ouvre **Plus tôt** et **Oublier**.
- **Les choses à faire**, par sections. Établi : Tête, Cou, Poignet, Doigt, Chefs-d'œuvre. Couture : Habits, Contre le froid, Coiffes.
  - Matières en vert quand on a tout ; en pâle avec « 1 / 2 » quand il en manque. Bouton clair au lieu de rouge s'il manque quelque chose.
  - Au-dessus du niveau : la ligne n'existe pas ; une section vide non plus. C'est `permis` qui décide, et non `visible` : `vueFours` donne aujourd'hui aussi les trois niveaux d'après.
  - Un ouvrage déjà lancé ou en file reste montré, même si le niveau a baissé.
  - Un composant manque et se fait ici : « Il faut 2 tissus : les faire d'abord » sous les matières, et le bouton **Les deux** (voir R7).
- **Toucher le nom** ouvre dessous, une chose à la fois : les matières en cases (les toucher dit d'où elles viennent), qui le fera et en combien de temps, le compteur de 1 à 9, **Commander**, « Toujours en garder ».
- **« Oui »** sur place quand les matières valent 100 pièces ou plus.
- **En bas** : « Lise travaille sans ordre » (l'« Attendre mes ordres » du jeu), pour les ateliers qui l'ont ; puis **Aller** et **Modifier**.
- **Durées** : en heures jusqu'à 20, puis en jours de dix heures (« 2 jours et demi »).
- **Téléphone** : en bas, 470 pixels de haut au plus ; la carte remonte pour que l'atelier reste visible. **Ordinateur** : 360 pixels de large, à côté de l'atelier, qui reste entouré ; jamais sur les cinq boutons.
- **Un atelier mal placé** (trop près d'un toit, trop loin de l'eau) : sa phrase, une seule fois, en haut. Pas montré dans la maquette.
- Le chevalet et le foyer gardent leur petit menu : ils n'utilisent pas le moteur des ateliers.

## Ce qui change dans les règles

Vérificateur indépendant avant la mise en ligne. `VERSION_ETAT` et `VERSION_GENERATEUR` ne changent pas : tout ce qui s'ajoute est facultatif, et une partie sans ces champs se comporte comme avant.

### R1. Une file de choses différentes par atelier

Aujourd'hui : une fournée par atelier (`refusDeLancer`, `fours.ts`), et `encore` répète la même.

- Proposition : une liste à part, facultative, dans `EtatFours` (`fours-etat.ts`) : identifiant, atelier, recette, combien, et pour qui. **Ne pas mettre plusieurs fournées sur un même atelier** : `production.ts`, `travaux.ts` et `vueFours` comptent sur une seule.
- Quand l'atelier est libre, le premier ouvrage **dont toutes les matières sont là** devient la fournée. Les autres attendent sans bloquer ni retenir de matières.
- Un ouvrage qui attend ne prend jamais ce que retiennent un chantier, une fournée, le feu ou une quantité gardée ailleurs.
- L'atelier démoli : sa file s'oublie. Rien n'y est encore apporté, donc rien à rendre.
- Une ancienne partie : une fournée en cours et son `encore` continuent comme avant, et se lisent « 2 fois ».
- Tant qu'une file attend, l'artisan qui travaille sans ordre passe après elle.
- Neuf lignes au plus, neuf de chaque (décision 7), l'ouvrage en cours compris. Au-delà : « La file est pleine : neuf lignes au plus. » ou « Neuf de chaque, au plus. »

### R2. Choisir qui le fera

Nouveau : un ouvrage peut être pour l'artisan ou pour toi. Aujourd'hui, c'est le jeu qui choisit (`reserve`, champ `pour` d'un travail), et « M'en occuper maintenant » donne l'ordre au personnage. Si la personne choisie s'en va, l'ouvrage revient au métier.

### R3. Commander sans artisan

`fauteDeMetier` refuse aujourd'hui de lancer. Il doit laisser entrer dans la file, et seulement empêcher de commencer. Le précédent existe : un outil de fer se commande sans forgeron (`commanderOutil`).

### R4. Un avis qui demande un métier

Aujourd'hui, un avis porte sur un travail. Tout avis affiché fait venir du monde plus vite (`accueillir`, `embauche.ts`), et un métier utile passe une fois sur deux, à tour de rôle (`journalierUtile`).

- `Avis` a déjà un champ `metier`, mais il dit **qui peut prendre la feuille**. Ne pas le réutiliser sans regarder ce qui le lit ; un genre d'avis « on cherche » est plus sûr.
- Un avis affiché qui cherche un métier : le prochain journalier est de ce métier, comme pour le forgeron quand un outil est commandé.
- L'avis s'en va quand quelqu'un de ce métier est engagé.
- Il se cloue comme les autres : quelqu'un doit passer au babillard. Sans babillard : « Pose un babillard », et le bouton ouvre Construire.
- Si l'on refuse celui qui vient, l'avis reste (point 12), et un autre viendra.

### R5. Le chef-d'œuvre à l'établi, puis rangé

- Quatre recettes de plus à l'établi (`RECETTES_FOUR`), avec `meuble`, comme la tapisserie : mêmes matières et mêmes jours que `RECETTES_MEUBLES`, orfèvre obligatoire, même niveau. Le meuble fini va dans `ranges`, sous le toit de l'établi (`rangerNeuf`).
- `ranges` est absent si le mobilier rangé n'est pas activé, et `rangerNeuf` ne vérifie pas la place : à traiter.
- Dans Construire, un chef-d'œuvre ne se commence plus. En réserve, il se place ; sinon, la case renvoie à l'établi.
- **Un chef-d'œuvre DÉJÀ en chantier à sa place, dans une ancienne partie : il s'y finit comme avant** (décision 8). Même place, mêmes matières déjà apportées, même avancement. On ne le convertit pas. Abandonné, il rend ses matières comme aujourd'hui, et le suivant se fait à l'établi.
- Un chef-d'œuvre déjà posé ne change pas. L'estime ne compte toujours que ceux qui sont exposés, pas ceux en réserve.
- `production.ts` l'ignore déjà (pas de « garder » pour un meuble) : ne pas l'y faire entrer.

### R6. « Toujours en garder N » depuis l'atelier

La règle existe et marche pour les bijoux (vérifié) : `reglerEntrepot`, par rangement. Il ne faut pas de second réglage.

- **Lire** : la somme gardée dans tous les rangements (`gardeEnTout`).
- **Régler** : le rangement qui garde déjà cette chose ; sinon, le plus proche de l'atelier qui l'accepte. S'il y en a plusieurs, on change le plus proche et on écrit « dans 2 rangements » (point 11).
- Aucun rangement ne convient : la phrase du jeu, et **Poser**.
- Il ne se passe rien si l'atelier « attend tes ordres », ou si toi seul peux le faire et que « Fabriquer ce qui manque » n'est pas coché. La fenêtre doit le dire.
- Pas proposé pour les chefs-d'œuvre, la tapisserie, les bougies de cire et les herbes de serre.

### R7. « Le faire d'abord »

Un bouton, jamais une suite automatique. Cela concerne trois recettes d'aujourd'hui : le **tapis** (tissu), au métier à tisser ; le **bronze** (cuivre et étain) et l'**acier** (fer), au four de fondeur. Aucune recette ne change.

- **Quand le proposer** : une seule matière manque, une recette **du même atelier** la donne, elle est permise au niveau, et tout le reste est là pour les deux ouvrages ensemble. La laine d'un tissu et celle du tapis se comptent donc ensemble.
- **Combien** : assez de tours pour ce qui manque, selon ce qu'en tire celui qui le fera (quatre coupons avec un tisserand, trois sans).
- **Plusieurs recettes donnent la même chose** (tissu de laine, de fil, de lin) : la première dont on a les matières.
- **Le bouton** met deux lignes dans la file, le composant puis la chose. Le composant dit « pour : tapis », la chose « Après le tissu de laine ». Il faut deux lignes libres. « Oui » si l'ensemble vaut 100 pièces ou plus.
- **Le lien** entre les deux est retenu : la chose attend son composant, et ce qui en sort lui est gardé. Oublier le composant ne supprime pas la chose : elle attend sa matière, comme les autres.
- **Fait dans un autre atelier** (du tissu pour un habit) : rien de nouveau, la phrase du jeu dit d'où cela vient. Pas demandé par le créateur.
- `production.ts` enchaîne déjà pour une quantité à garder. Reprendre son calcul du nombre de tours, pas son lancement automatique.
- Le bronze manque souvent de deux matières à la fois (cuivre et étain) : dans ce cas, pas de bouton pour l'instant.

## Le découpage

| Affichage pur (`src/jeu/interface`) | Règle (`src/simulation`) |
|---|---|
| La fenêtre et ses lignes, au téléphone et sur ordinateur | R1, la file |
| Toucher et tenir ouvrent la même fenêtre | R2, qui le fera |
| Les matières, visibles même sans artisan (`lireFours` les donne déjà) | R3, commander sans artisan |
| La question « Oui » dès 100 pièces | R4, l'avis d'un métier |
| Priorité, Y renoncer, M'en occuper, travaille sans ordre : les commandes existent | R5, le chef-d'œuvre à l'établi |
| « Toujours en garder » : le bouton (`reglerEntrepot` existe) | R6, seulement trouver le bon rangement et lire la somme |
| Cacher ce qui est au-dessus du niveau | R7, « le faire d'abord » (la phrase et le bouton sont de l'affichage) |

## L'ordre de construction

1. **L'enclume** (voir plus bas), et le métier donné par `vueFours` pour tous les ateliers.
2. **La fenêtre, avec les règles d'aujourd'hui** : un ouvrage à la fois, « Une de plus » pour la suite, rien au-dessus du niveau. Elle peut partir seule.
3. **R6**, avec la fenêtre ou juste après.
4. **R1, R2 et R3 ensemble** : elles touchent les mêmes fichiers.
5. **R7**, qui a besoin de R1.
6. **R4 et R5**, chacune à part, quand on veut.

## À corriger avant

**L'enclume sans forgeron fait planter la lecture** : rien ne s'ouvre. `leMetier` (`src/jeu/interface/fours.ts`, ligne 75) lit `f.metier`, qui n'est donné qu'aux ateliers `seul`. La même ligne est dans la version en ligne. La nouvelle fenêtre dit le métier partout : `vueFours` doit donc le donner pour tous.
