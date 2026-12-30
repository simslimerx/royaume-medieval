# La fenêtre d'un atelier : les décisions

Choisies par le créateur le 30 décembre, transmises par la session principale. À voir dans `maquettes-atelier/atelier.html` (version A). Ce que le jeu fait aujourd'hui : `INVENTAIRE.md`.

Les passages marqués **À trancher** sont mes propositions : le créateur ne les a pas vus.

## Les décisions

1. **Des lignes** (version A). Une ligne par chose : son image, son nom, ses matières, sa durée, **Commander**.
2. **Une seule fenêtre.** Toucher ou tenir le doigt sur un atelier ouvre la même. Le petit menu disparaît pour les ateliers, ses gestes passent dans la fenêtre.
3. **Sans artisan, on commande d'avance.** La ligne dit « En attente d'un orfèvre » ; il s'y met en arrivant. Un bouton **Clouer** met un avis au babillard pour en faire venir un.
4. **Un chef-d'œuvre se fait à l'établi**, comme un bijou, va en réserve, et se place ensuite quand on veut.
5. **« Toujours en garder N »** se règle dans la fenêtre de l'atelier et dans Réserves : c'est le même réglage.

## La fenêtre, de haut en bas

- **Le titre** : portrait, nom de l'atelier, « Aubin, orfèvre, attend tes ordres ». Pas de croix : on touche à côté. Échap la ferme aussi.
- **Sans artisan** : « Pas d'orfèvre chez toi » / « Cloue un avis au babillard pour le faire venir » / **Clouer**. Quand le personnage peut le faire : « Un boulanger ferait mieux ».
- **L'ouvrage en cours** : image, nom, « Encore 6 h », jauge. Le toucher ouvre **M'en occuper** (si l'on sait), **Priorité**, **Y renoncer**.
- **« Ensuite »**, repliée, avec le nombre. Une ligne par ouvrage : « À son tour », « Attend : lapis », « En attente d'un orfèvre ». Le toucher ouvre **Plus tôt** et **Oublier**.
- **Les choses à faire**, par sections. Établi : Tête, Cou, Poignet, Doigt, Chefs-d'œuvre. Couture : Habits, Contre le froid, Coiffes.
  - Matières en vert quand on a tout ; en pâle avec « 1 / 2 » quand il en manque. Bouton clair au lieu de rouge s'il manque quelque chose.
  - Au-dessus du niveau : en pâle, « Dès le niveau 26 », sans bouton. **À trancher** : la maquette montre les quatorze bijoux ; le jeu cache aujourd'hui ce qui est à plus de trois niveaux.
- **Toucher le nom** ouvre dessous, une chose à la fois : les matières en cases (les toucher dit d'où elles viennent), qui le fera et en combien de temps, le compteur de 1 à 9, **Commander**, « Toujours en garder ».
- **« Oui »** sur place quand les matières valent 100 pièces ou plus.
- **En bas** : « Lise travaille sans ordre » (l'« Attendre mes ordres » du jeu), pour les ateliers qui l'ont ; puis **Aller** et **Modifier**.
- **Durées** : en heures jusqu'à 20, puis en jours de dix heures (« 2 jours et demi »).
- **Téléphone** : en bas, 470 pixels de haut au plus ; la carte remonte pour que l'atelier reste visible. **Ordinateur** : 360 pixels de large, à côté de l'atelier, qui reste entouré ; jamais sur les cinq boutons.
- **Un atelier mal placé** (trop près d'un toit, trop loin de l'eau) : sa phrase, une seule fois, en haut. Pas montré dans la maquette.
- Le chevalet et le foyer gardent leur petit menu : ils n'utilisent pas le moteur des ateliers. **À trancher.**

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
- **À trancher** : la longueur de la file. Je propose neuf lignes, neuf fois chacune.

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
- **À trancher** : si l'on refuse celui qui vient, l'avis reste (ma proposition).

### R5. Le chef-d'œuvre à l'établi, puis rangé

- Quatre recettes de plus à l'établi (`RECETTES_FOUR`), avec `meuble`, comme la tapisserie : mêmes matières et mêmes jours que `RECETTES_MEUBLES`, orfèvre obligatoire, même niveau. Le meuble fini va dans `ranges`, sous le toit de l'établi (`rangerNeuf`).
- `ranges` est absent si le mobilier rangé n'est pas activé, et `rangerNeuf` ne vérifie pas la place : à traiter.
- Dans Construire, un chef-d'œuvre ne se commence plus. En réserve, il se place ; sinon, la case renvoie à l'établi.
- **Un chef-d'œuvre DÉJÀ en chantier à sa place, dans une ancienne partie : il s'y finit comme avant.** Même place, mêmes matières déjà apportées, même avancement. On ne le convertit pas. Abandonné, il rend ses matières comme aujourd'hui, et le suivant se fait à l'établi.
- Un chef-d'œuvre déjà posé ne change pas. L'estime ne compte toujours que ceux qui sont exposés, pas ceux en réserve.
- `production.ts` l'ignore déjà (pas de « garder » pour un meuble) : ne pas l'y faire entrer.

### R6. « Toujours en garder N » depuis l'atelier

La règle existe et marche pour les bijoux (vérifié) : `reglerEntrepot`, par rangement. Il ne faut pas de second réglage.

- **Lire** : la somme gardée dans tous les rangements (`gardeEnTout`).
- **Régler** : le rangement qui garde déjà cette chose ; sinon, le plus proche de l'atelier qui l'accepte. **À trancher** s'il y en a plusieurs : je propose de changer le plus proche, et d'écrire « dans 2 rangements ».
- Aucun rangement ne convient : la phrase du jeu, et **Poser**.
- Il ne se passe rien si l'atelier « attend tes ordres », ou si toi seul peux le faire et que « Fabriquer ce qui manque » n'est pas coché. La fenêtre doit le dire.
- Pas proposé pour les chefs-d'œuvre, la tapisserie, les bougies de cire et les herbes de serre.

## Le découpage

| Affichage pur (`src/jeu/interface`) | Règle (`src/simulation`) |
|---|---|
| La fenêtre et ses lignes, au téléphone et sur ordinateur | R1, la file |
| Toucher et tenir ouvrent la même fenêtre | R2, qui le fera |
| Les matières, visibles même sans artisan (`lireFours` les donne déjà) | R3, commander sans artisan |
| La question « Oui » dès 100 pièces | R4, l'avis d'un métier |
| Priorité, Y renoncer, M'en occuper, travaille sans ordre : les commandes existent | R5, le chef-d'œuvre à l'établi |
| « Toujours en garder » : le bouton (`reglerEntrepot` existe) | R6, seulement trouver le bon rangement et lire la somme |

Ordre proposé :

1. **La fenêtre, avec les règles d'aujourd'hui** : un ouvrage à la fois, « Une de plus » pour la suite. Elle peut partir seule.
2. **R1, R2 et R3 ensemble** : elles touchent les mêmes fichiers.
3. **R4 et R5**, chacune à part.
4. **R6** avec la fenêtre, ou juste après.

## À corriger avant

**L'enclume sans forgeron fait planter la lecture** : rien ne s'ouvre. `leMetier` (`src/jeu/interface/fours.ts`, ligne 75) lit `f.metier`, qui n'est donné qu'aux ateliers `seul`. La même ligne est dans la version en ligne. La nouvelle fenêtre dit le métier partout : `vueFours` doit donc le donner pour tous.
