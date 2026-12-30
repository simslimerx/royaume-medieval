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
