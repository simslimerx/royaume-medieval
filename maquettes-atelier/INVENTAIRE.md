# Les ateliers aujourd'hui

Relevé dans le code et joué à l'écran (téléphone 360 × 780 et ordinateur 1366 × 768) sur la base `claude/essai-ch6-couture`, le 30 décembre. Pays d'essai préparé, niveau 23, avec les ateliers posés ; quatre états : sans rien, avec des matières, avec des artisans, avec des ouvrages commencés. Le moulin à eau n'a pas été posé : il a été lu dans le code seulement.

## En bref

**L'idée du créateur existe déjà à moitié.** En Agir, toucher un atelier ouvre une fiche en bas de l'écran : la liste de ce qu'il fait, un bouton **Lancer** sur chaque ligne, et qui s'en occupe une fois l'ouvrage lancé. C'est le même moteur pour 25 ateliers, l'établi d'orfèvre compris.

**Ce qui manque** : voir qui le fera avant de commander ; commander plusieurs choses différentes ; des matières lisibles (ce que l'on a, ce qui manque) ; la recette quand il n'y a pas d'artisan ; un bouton pour faire venir l'artisan ; « Garder en réserve » depuis l'atelier.

## Que se passe-t-il quand on touche un atelier ?

| Geste | Résultat |
|---|---|
| **Regarder, toucher** | Rien. |
| **Regarder, tenir** (téléphone) | On passe dans Construire. Pour un atelier de maison : Modèle, Déplacer, Tourner, Enlever. Rien sur la fabrication. |
| **Agir, toucher** | La **fiche** s'ouvre en bas (à droite sur ordinateur) : « Rien dedans. Choisis ce que tu veux y faire. », puis une ligne et **Lancer** par chose. |
| **Agir, tenir** (clic droit) | Le **petit menu** : quatre choses, puis « Le reste ». Toucher une chose la lance tout de suite. |

Il faut un toit ouvert pour toucher un atelier de maison.

### Exceptions

| Chose | Toucher en Agir | Tenir en Agir |
|---|---|---|
| Les 25 ateliers (voir le tableau des recettes) | La fiche | Le petit menu |
| **Chevalet de sciage** | Son nom et « Tiens le doigt pour agir » : **pas de fiche** | 3, 6, 12 planches, ou tant qu'il y a du bois |
| **Foyer** | Son nom seulement | Cuisiner, plat du jour, cuisinier, bois |
| **Enclume, sans forgeron** | **Rien : le jeu plante** (voir plus bas) | Rien, même défaut |
| **Soufflet de forge** | Rien | Rien |
| Chevalet, foyer, fumoir | N'utilisent pas le moteur des ateliers | |

## Une fois l'ouvrage lancé

La fiche dit où il en est (« Anneau d'argent : on y travaille », 8 %, la jauge), ce qui est dedans, ce qui en sortira, et « Aubin s'en occupe ». On peut : s'en occuper soi-même, mettre en priorité, en demander un de plus, dire que c'est le dernier, y renoncer (tant que ce n'est pas au feu).

- **Une seule sorte à la fois.** Un anneau d'or demandé pendant un anneau d'argent est refusé : « Ton établi d'orfèvre sert déjà : attends que ce soit fini. »
- **La file ne répète que la même chose**, un toucher à la fois, 9 de plus au maximum.
- Pendant l'ouvrage, la liste des autres choses **disparaît** de la fiche.

## Par où commande-t-on une fabrication ?

| Chemin | Ce qu'il permet |
|---|---|
| L'atelier lui-même | Tout ce qu'il fait, un ouvrage à la fois |
| Royaume, Domaine, Réserves, **Quantités à garder** | « Garder 2 anneaux d'argent » dans un rangement : l'orfèvre s'y met seul. **Vérifié : cela marche pour les bijoux.** « Au plus » arrête. La quantité se règle par rangement, pas pour tout le domaine. |
| **Fabriquer ce qui manque** (fiche de chacun) | Qui a le droit de travailler pour ces quantités. Coché pour les ouvriers, pas pour toi. |
| « **Attendre mes ordres** » / « **Laisser faire sans ordre** », dans la fiche de l'atelier | L'homme du métier travaille seul, ou attend. Pas pour l'établi d'orfèvre, l'enclume, les serres, les fourneaux et le métier à tapisser : là, seulement sur ordre. |
| Royaume, Outils (et la trousse) | Les **outils** du forgeron. L'enclume ne fait que des clous ; rien ne renvoie de l'une à l'autre. |
| Royaume, Métiers | À lire seulement : rien ne se commande. |
| Construire, Meubler | Les **quatre chefs-d'œuvre** (Coffret aux étoiles, Arbre aux oiseaux, Œuf au nid, Couronne de fête) : ce sont des meubles que l'orfèvre fait sur place. **L'établi n'en parle pas.** |
| Royaume, Commerce, Au village | Commander un meuble à une famille d'artisans |

## Qui peut faire quoi ?

Trois cas seulement :

1. **Toi aussi, mais plus lentement** : couture, bas fourneau, meule à bras, tapisserie.
2. **Toi aussi, mais tu en perds** de 20 à 25 % : pain, tissu, fil, cuir, bière, vin, verre, pots, clous…
3. **Seulement l'homme du métier** : **les bijoux et les chefs-d'œuvre** (orfèvre), **les livres** (copiste), le **four de fondeur** (fondeur ; l'acier, aussi le forgeron). Ton personnage y arrive s'il a pris la leçon.

### Ce que dit le jeu quand personne ne peut

- Établi d'orfèvre, pupitre : « Il faut un orfèvre pour cet ouvrage : cloue un avis au babillard pour en faire venir un, ou prends une leçon. » **Répété sur chaque ligne**, à la place des matières : on ne sait plus ce qu'il faut pour un anneau.
- Four de fondeur : « … engage-en un, ou prends une leçon. » Rien sur le babillard.
- Table de couture : « Cloue un avis au babillard pour faire venir un tailleur. », en plus de la liste, qui reste possible.
- Les autres : une ligne « Avec un boulanger, donne 20 miches de pain ». Rien pour le faire venir.
- Aucun de ces conseils n'a de bouton.
- L'avis cloué porte sur un **travail**, pas sur un métier : on ne peut pas « demander un orfèvre ». L'avis fait venir du monde plus vite, et les métiers utiles passent à tour de rôle : poser l'établi rend l'orfèvre utile. La leçon ne se prend qu'auprès de quelqu'un qui sait déjà le métier.

## Ce qui est incohérent

1. **L'enclume plante sans forgeron.** La toucher ne montre rien : la fiche s'arrête sur une erreur (`leMetier`, `src/jeu/interface/fours.ts:75`, parce que l'enclume n'a pas de métier noté). Le même code est dans la version en ligne. Même risque pour les serres si personne ne connaît le jardinage (non observé : le personnage du départ s'y connaît).
2. **Le chevalet et le foyer** ne s'ouvrent pas d'un toucher, alors que les autres ateliers oui.
3. **Trois façons de dire qu'il manque quelqu'un**, selon l'atelier.
4. **« Un jour de travail »** se dit dès 24 heures d'ouvrage, alors qu'une journée de travail en compte dix.
5. **La durée se dit sans dire pour qui** : dix heures avec un tailleur, quinze sans.
6. **« Ce sera »** : dans le petit menu, « Ce sera la dernière » est coupé.
7. **Quand la matière manque**, la ligne est pâle mais **Lancer** marche : l'ouvrage attend, et bloque l'atelier.
8. **La fiche et le petit menu** font la même chose avec des phrases différentes.
9. **Le petit menu** a encore sa croix et « Le jeu est en pause » (déjà retirés dans la version en ligne ; cette base est plus ancienne).

## Toutes les recettes

Travail : heures d'ouvrage d'un homme du métier. « De charbon » : paniers de charbon de bois.

|Atelier|Ce qu’il fait|Matières|Travail|Attente|Métier|Sans ce métier|
|---|---|---|---|---|---|---|
|Meule à charbon|Charbon de bois, 26|12 bûches|4,5 h|48 h|charbonnier|toi aussi, 20 % de moins|
|Meule à briques|Briques, 12|12 paniers d’argile, 6 bûches|5,5 h|48 h|tuilier-briquetier ou potier|toi aussi, 20 % de moins|
|Meule à briques|Tuiles, 12|12 paniers d’argile, 8 bûches|6,5 h|48 h|tuilier-briquetier ou potier|toi aussi, 20 % de moins|
|Meule à briques|Chaux, 8|8 blocs de calcaire, 8 de charbon|5,5 h|48 h|chaufournier ou maçon|toi aussi, 20 % de moins|
|Bas fourneau|Fer, 3|12 morceaux de minerai de fer, 3 de charbon|5,5 h|24 h|fondeur|toi aussi, plus lent|
|Bas fourneau|Cuivre, 4|18 morceaux de minerai de cuivre, 2 de charbon|5,5 h|24 h|fondeur|toi aussi, plus lent|
|Bas fourneau|Étain, 4|18 morceaux de minerai d’étain, 2 de charbon|5,5 h|24 h|fondeur|toi aussi, plus lent|
|Bas fourneau|Plomb, 4|18 morceaux de minerai de plomb, 2 de charbon|5,5 h|24 h|fondeur|toi aussi, plus lent|
|Four de fondeur|Fer, 4|12 morceaux de minerai de fer, 3 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Cuivre, 4|16 morceaux de minerai de cuivre, 2 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Étain, 4|16 morceaux de minerai d’étain, 2 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Plomb, 4|16 morceaux de minerai de plomb, 2 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Argent, 2|16 morceaux de minerai d’argent, 4 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Or, 2|24 morceaux de minerai d’or, 4 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Bronze, 10|8 barres de cuivre, 2 barres d’étain, 4 de charbon|3 h|12 h|fondeur|personne d’autre|
|Four de fondeur|Acier, 6|6 barres de fer, 16 de charbon|4 h|24 h|fondeur ou forgeron|personne d’autre|
|Cuve de tanneur|Cuir, 4|4 peaux, 2 bûches|5 h|96 h|tanneur|toi aussi, 25 % de moins|
|Rouet|Fil de laine, 10|8 toisons de laine|6 h||fileuse|toi aussi, 20 % de moins|
|Égouttoir à fromage|Fromage, 2|6 seaux de lait|3 h|48 h|fromager ou éleveur|toi aussi, 20 % de moins|
|Moule à chandelles|Chandelles de suif, 8|4 pains de suif, 1 toison de laine|1,5 h||cirier|toi aussi, 25 % de moins|
|Moule à chandelles|Bougies de cire, 8|2 pains de cire, 1 toison de laine|1,5 h||cirier|toi aussi, 25 % de moins|
|Meule à bras|Farine, 1|4 gerbes de blé|3 h||meunier|toi aussi, plus lent|
|Moulin à eau|Farine, 4|16 gerbes de blé|2 h|20 h|meunier|toi aussi, 20 % de moins|
|Moulin à vent|Farine, 4|16 gerbes de blé|2 h|20 h|meunier|toi aussi, 20 % de moins|
|Four du village|Pain, 20|2 sacs de farine, 2 bûches|7 h|8 h|boulanger|toi aussi, 20 % de moins|
|Cuve à bière|Bière, 8|12 gerbes de blé, 4 bûches|20 h|96 h|brasseur|toi aussi, 20 % de moins|
|Pressoir|Vin, 8|16 paniers de raisin|20 h|96 h|vigneron|toi aussi, 25 % de moins|
|Métier à tisser|Tissu de fil, 4|4 pelotes de fil|7 h||tisserand|toi aussi, 20 % de moins|
|Métier à tisser|Tissu de laine, 4|4 toisons de laine|10 h||tisserand|toi aussi, 20 % de moins|
|Métier à tisser|Toile de lin, 4|4 bottes de lin|10 h||tisserand|toi aussi, 20 % de moins|
|Métier à tisser|Tapis, 3|3 coupons de tissu, 3 toisons de laine, 1 pot de teinture|20 h||tisserand|toi aussi, 20 % de moins|
|Métier à tisser|Tapis tout en laine, 3|10 toisons de laine|24 h||tisserand|toi aussi, 20 % de moins|
|Four de potier|Pots, 16|8 paniers d’argile, 4 bûches|20 h|24 h|potier|toi aussi, 20 % de moins|
|Table de couture|Vêtements, 1|2 coupons de tissu|10 h||tailleur|toi aussi, plus lent|
|Table de couture|Habit de paysan libre, 1|2 coupons de tissu, 2 toisons de laine|12,5 h||tailleur|toi aussi, plus lent|
|Table de couture|Habit chaud, 1|2 peaux, 3 toisons de laine, 1 coupon de tissu|15 h||tailleur|toi aussi, plus lent|
|Table de couture|Habit de gens de métier, 1|3 coupons de tissu, 1 pièce de cuir, 1 pot de teinture|15 h||tailleur|toi aussi, plus lent|
|Table de couture|Habit de bourgeois, 1|4 coupons de tissu, 1 toison de laine, 2 pots de teinture|25 h||tailleur|toi aussi, plus lent|
|Table de couture|Habit de petite noblesse, 1|5 coupons de tissu, 2 pots de teinture, 2 fourrures|40 h||tailleur|toi aussi, plus lent|
|Table de couture|Habit de haute noblesse, 1|6 coupons de tissu, 4 pots de teinture, 3 fourrures, 1 pépite d’or|60 h||tailleur|toi aussi, plus lent|
|Table de couture|Manteau de fourrure, 1|2 fourrures|10 h||tailleur|toi aussi, plus lent|
|Table de couture|Capuchon, 1|1 coupon de tissu, 1 toison de laine|5 h||tailleur|toi aussi, plus lent|
|Table de couture|Chapeau de feutre, 1|3 toisons de laine|7,5 h||tailleur|toi aussi, plus lent|
|Table de couture|Chaperon, 1|2 coupons de tissu, 1 pot de teinture|7,5 h||tailleur|toi aussi, plus lent|
|Enclume|Clous, 12|2 barres de fer, 4 de charbon|10 h||forgeron|toi aussi, 25 % de moins|
|Banc de polisseur|Marbre poli, 4|2 blocs de marbre|20 h||marbrier ou tailleur de pierre|toi aussi, 25 % de moins|
|Four de verrier|Verre à vitres, 6|9 seaux de sable, 12 de charbon|15 h|24 h|verrier|toi aussi, 25 % de moins|
|Four de verrier|Bouteilles et flacons, 16|6 seaux de sable, 8 de charbon|10 h|24 h|verrier|toi aussi, 25 % de moins|
|Petite serre|Légumes, 8|4 lots de graines et plants|20 h|288 h|jardinier|toi aussi, 25 % de moins|
|Petite serre|Légumes, serre chauffée, 8|4 lots de graines et plants, 4 de charbon|20 h|192 h|jardinier|toi aussi, 25 % de moins|
|Petite serre|Herbes, 4|3 lots de graines et plants|10 h|288 h|jardinier|toi aussi, 25 % de moins|
|Grande serre|Légumes, 24|12 lots de graines et plants|50 h|288 h|jardinier|toi aussi, 25 % de moins|
|Grande serre|Légumes, serre chauffée, 24|12 lots de graines et plants, 12 de charbon|50 h|192 h|jardinier|toi aussi, 25 % de moins|
|Grande serre|Herbes, 12|9 lots de graines et plants|25 h|288 h|jardinier|toi aussi, 25 % de moins|
|Métier à tapisser|Tapisserie, 1|10 pelotes de fil, 2 pots de teinture|60 h||tapissier|toi aussi, plus lent|
|Pupitre de copiste|Livre, 1|2 peaux, 1 pièce de cuir|40 h||copiste|personne d’autre|
|Établi d’orfèvre|Anneau de cuivre, 1|1 barre de cuivre|5 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Bracelet de cuivre, 1|2 barres de cuivre|10 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Anneau d’argent, 1|1 barre d’argent|10 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Bracelet d’argent, 1|2 barres d’argent|15 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Anneau d’or, 1|1 pépite d’or|10 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Collier d’argent, 1|3 barres d’argent|20 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Anneau au lapis-lazuli, 1|1 pépite d’or, 1 pierre de lapis-lazuli|20 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Bracelet d’or, 1|2 pépites d’or|20 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Collier à l’émeraude, 1|1 pépite d’or, 1 émeraude|30 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Collier de lapis-lazuli, 1|2 pépites d’or, 2 pierres de lapis-lazuli|30 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Bracelet à l’émeraude, 1|2 pépites d’or, 1 émeraude|30 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Diadème au diamant, 1|1 pépite d’or, 1 diamant|50 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Diadème au lapis-lazuli, 1|2 barres d’argent, 1 pierre de lapis-lazuli|25 h||orfèvre|personne d’autre|
|Établi d’orfèvre|Couronne à l’émeraude, 1|3 pépites d’or, 2 émeraudes|60 h||orfèvre|personne d’autre|

# Les chaînes

Note pour décider plus tard, demandée par le créateur le 30 décembre : « des composantes ou des matériaux qui peuvent être construits par eux et par la suite réutilisés dans le même atelier pour construire d'autres choses ». Rien n'est construit. Liste tirée des tables de recettes (`recettes.ts`, `donnees/fours.ts`).

## 1. Ce qui existe déjà

**L'idée existe déjà, et même deux fois dans un seul atelier :**

- **Four de fondeur** : le cuivre et l'étain qu'il fond deviennent du **bronze** ; le fer devient de l'**acier**.
- **Métier à tisser** : le **tissu** qu'il fait, avec de la laine et de la teinture, devient un **tapis**.

Les autres chaînes passent d'un atelier à l'autre. Entre parenthèses, le nombre de recettes de meubles, d'objets du dehors ou de parties de maison ; les murs ne sont pas comptés.

| Fait ici | Pièce | Sert là |
|---|---|---|
| Scie | Planches | Meubles (105), dehors (28), portes et fenêtres (8), sols, toits, ponts, portails |
| Enclume | Clous | Meubles (76), dehors (16), toits (6), portes et fenêtres (5) |
| Meule à charbon | Charbon de bois | Fourneaux, enclume, four de verrier, chaux, serre chauffée |
| Fourneaux | Fer | Acier, clous, outils, meubles (41), dehors (20), portes et fenêtres (7) |
| Fourneaux | Cuivre | Bronze, bijoux de cuivre, meubles (44) |
| Fourneaux | Étain, plomb | Bronze (étain), meubles, toits et fenêtres (plomb) |
| Four de fondeur | Argent, or | Bijoux, habit de haute noblesse (or), meubles (14 et 31) |
| Four de fondeur | Bronze, acier | Outils, meubles (8 et 8) |
| À terre, par l'orfèvre ou le tailleur de pierre | Lapis, émeraude, diamant dégrossis | Bijoux, meubles précieux |
| Taille de pierre | Pierre taillée | Meubles (13), dehors (12), portes et fenêtres (6), sols |
| Banc de polisseur | Marbre poli | Meubles (14), sols (3) |
| Meule à briques | Briques, tuiles, chaux | Meubles de pierre, dehors, sols, toits |
| Four de verrier | Verre | Fenêtres (4), dehors (6), meubles (5) |
| Rouet | Fil | Tissu, tapisserie |
| Métier à tisser | Tissu | Presque tous les habits, tapis, meubles (27) |
| Métier à tisser | Tapis | Meubles (4) |
| Cuve de tanneur | Cuir | Habit de gens de métier, livre, meubles (5) |
| Meules et moulins | Farine | Pain |
| Four de potier, moule à chandelles | Pots, bougies | Meubles (4 et 1), dehors (4, bougies) |

La chaîne la plus longue : laine, **fil**, **tissu**, **tapis**.

**Le jeu sait déjà enchaîner tout seul.** Avec « garder 10 pains », il fait d'abord la farine (`production.ts`). Mais seulement pour une quantité à garder, pas pour ce que l'on commande.

**Ne sont pas des pièces du jeu** : la teinture (le marchand en apporte, aucun atelier n'en fait), le parchemin (le copiste prend des peaux et du cuir). Ferrures et montures ne sont que des mots ou des dessins.

## 2. Là où une pièce de plus aurait du sens

Au bout de leur chaîne, ces ateliers ne font que des choses finies : établi d'orfèvre, table de couture, pupitre, four à pain, égouttoir, cuve à bière, pressoir. La cuisine n'y gagnerait rien : le pain a déjà sa farine.

| Proposition | Ce qu'elle apporte | Ce qu'elle coûte |
|---|---|---|
| **La monture**, à l'établi. Une d'argent, une d'or ; puis on y sertit la pierre, pour les seuls bijoux à pierre. | L'orfèvre prépare d'avance, même sans pierre. La pierre trouvée, le bijou va plus vite. C'est l'idée du créateur mot pour mot. | Deux ressources à dessiner et à ranger au coffre. Sept recettes à refaire. |
| **Les ferrures**, à l'enclume. Du fer et du charbon ; elles servent aux portes solides et aux coffres. | L'enclume, qui ne fait que des clous, devient utile. Le forgeron a de l'ouvrage sans commande d'outil. | Une ressource. Il faut toucher aux recettes de portes et de coffres, donc aux prix et aux chantiers. La plus lourde. |
| **La doublure**, à la table de couture. De la laine et du tissu ; elle sert à l'habit chaud et aux beaux habits. | Le tailleur prépare l'hiver à l'avance. | Une ressource, trois ou quatre recettes. Peu de différence visible : l'habit a déjà sa laine. |
| **Le parchemin**, au pupitre. Des peaux, puis le livre. | Le livre, 40 heures d'un trait, se coupe en deux étapes. | Une ressource pour une seule recette. |

**Mon avis** : si l'on n'en essaie qu'une, **la monture**. Elle reste dans un seul atelier, ne touche ni aux maisons ni aux chantiers, et se comprend tout de suite. Les ferrures ensuite, si elle plaît. Je laisserais la doublure et le parchemin.

**Sans rien inventer** : les **bouteilles** du four de verrier ne servent aujourd'hui à aucune recette. Du **vin en bouteilles** au pressoir (du vin et des bouteilles) donnerait une chaîne de plus, avec une pièce qui existe déjà. Il faudrait seulement le produit fini.

**Règles à tenir**

- Le bijou garde les mêmes matières et les mêmes heures **en tout** : la monture en prend une part. Les prix ne bougent pas.
- Un ouvrage déjà commencé dans une ancienne partie se finit avec l'ancienne recette.
- Jamais plus d'une pièce nouvelle par atelier, et jamais une pièce qui en demande une autre.
- Une chose simple reste en un temps : l'anneau d'or n'a pas besoin de monture.

## 3. Dans la fenêtre d'atelier (version A)

**Décidé ensuite par le créateur** : un bouton « le faire d'abord », sans pièce nouvelle (pas de monture pour l'instant). Voir R7 dans `DECISIONS-ATELIER.md`, qui remplace ce qui suit. La maquette le montre dans Tissage.

- **La ligne** : la monture est une matière comme une autre. Elle est en vert si l'on en a, en pâle avec « 0 / 1 » sinon.
- **Dessous**, quand elle manque et que l'atelier sait la faire : « Il faut 1 monture d'or : la faire d'abord ». Le bouton devient **Commander les deux**.
- **La file** reçoit deux lignes, la monture puis le bijou, avec « Pour le collier » sous la monture. Oublier la monture demande si l'on oublie aussi le collier.
- **La durée** compte les deux : « 3 jours, monture comprise ».
- **Les pièces** ont leur section, en dernier : « Pièces ». On peut aussi « Toujours en garder ».
- **Une pièce d'un autre atelier** (du tissu pour un habit) : « Il faut 2 tissus, faits au métier à tisser », avec **Voir**. Le bouton ne commande pas ailleurs. À décider plus tard : le moteur saurait le faire.

Cela demande la file de choses différentes (R1 de `DECISIONS-ATELIER.md`). À faire après elle, pas avant. Le four de fondeur et le métier à tisser en profiteraient aussitôt, avec le bronze, l'acier et le tapis, **sans aucune pièce nouvelle**. C'est le meilleur premier essai.
