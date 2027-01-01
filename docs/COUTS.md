# Combien ça coûte ?

> **L’échelle générale est validée** (un jour de paysan vaut 10 pièces, une paillasse 3 jours, une chaumière vide 2 mois) ; le détail s’ajustera en jouant. Les nombres se règlent dans trois fichiers de données : `ressources.ts`, `metiers.ts` et `recettes.ts` (dossier `src/donnees`). Ce tableau se refait tout seul avec la commande `npm run couts`.

**La règle** : le coût d’une chose, ce sont ses matériaux plus les jours de travail payés à l’artisan. Aucun prix n’est écrit à la main : si le bois devient rare, tout ce qui est en bois coûte plus cher.

**Pour s’y retrouver** : un paysan gagne **10 pièces par jour**. Les coûts sont en pièces, arrondis (un total peut donc sembler décalé d’une pièce) ; « Niv. » est le niveau de richesse, de 1 (Paysan) à 9 (Royal).

## Quelques repères
En jours de salaire d’un paysan, s’il ne dépensait rien d’autre :

| Achat | Coût | Travail d’un paysan |
|---|---:|---:|
| Une miche de pain | 2 | moins d’un jour |
| Paillasse | 27 | 3 jours |
| Coffre | 55 | 5 jours |
| Table en bois | 82 | 8 jours |
| Lit en bois | 216 | 22 jours |
| Lit sculpté | 403 | 40 jours |
| Trône | 4 016 | environ 13 mois |
| Baldaquin doré | 8 505 | environ 2,3 ans |
| Planter un chêne | 20 | 2 jours |
| Clôture de piquets, 20 m | 114 | 11 jours |
| Chaumière d’une pièce | 526 | 53 jours |
| Chaumière de deux pièces | 915 | environ 3 mois |
| Maison d’artisan en L | 3 800 | environ 13 mois |
| Petite tour octogonale | 1 741 | environ 6 mois |
| Petite serre | 271 | 27 jours |
| Grande serre | 1 034 | environ 3 mois |
| Anneau de cuivre | 32 | 3 jours |
| Bracelet de cuivre | 64 | 6 jours |
| Anneau d’argent | 85 | 9 jours |
| Bracelet d’argent | 150 | 15 jours |
| Anneau d’or | 160 | 16 jours |
| Collier d’argent | 215 | 22 jours |
| Diadème au lapis-lazuli | 280 | 28 jours |
| Anneau au lapis-lazuli | 290 | 29 jours |
| Bracelet d’or | 320 | 32 jours |
| Collier à l’émeraude | 420 | 42 jours |
| Collier de lapis-lazuli | 540 | 54 jours |
| Bracelet à l’émeraude | 540 | 54 jours |
| Diadème au diamant | 670 | environ 2 mois |
| Couronne à l’émeraude | 960 | environ 3 mois |

## Les 105 ressources
La valeur est celle d’**une** unité : une bûche, un sac, une planche…

### Ressources primaires (48)

Ces valeurs sont choisies à la main : elles représentent le travail de récolte. L’étoile * marque les exceptions, calculées elles aussi par une recette : ce qui sort d’une moisson, et ce que donnent des bêtes à nourrir.

| Ressource | Vient de | Niv. | Valeur |
|---|---|---:|---:|
| Paille (botte) | Plaine | 1 | 0,5 * |
| Osier (fagot) | Rive et côte | 1 | 1 |
| Bois (bûche) | Forêt | 1 | 2 |
| Pierre (bloc) | Montagne | 1 | 2 |
| Argile (panier) | Rive et côte | 1 | 2 |
| Blé (gerbe) | Plaine | 1 | 2 * |
| Graines et plants (lot) | Plaine | 1 | 2 |
| Légumes (panier) | Plaine | 1 | 3 |
| Œufs (œuf) | Plaine | 2 | 0,4 |
| Fourrage (botte) | Plaine | 2 | 1 |
| Minerai de fer (morceau) | Montagne | 2 | 1,5 |
| Charbon de bois (panier) | Forêt | 2 | 1,5 |
| Charbon (panier) | Montagne | 2 | 3 |
| Sel (sac) | Rive et côte | 2 | 3 |
| Lait (seau) | Plaine | 2 | 3,2 * |
| Fruits (panier) | Coteau | 2 | 4 |
| Laine (toison) | Plaine | 2 | 5 * |
| Poisson (panier) | Rive et côte | 2 | 5 |
| Fil de laine (pelote) | Plaine | 2 | 5 |
| Lin à filer (botte) | Plaine | 2 | 5 |
| Teinture (pot) | Coteau | 2 | 6 |
| Peaux (peau) | Plaine | 2 | 7,8 * |
| Fer (barre) | Montagne | 2 | 8 |
| Sable (seau) | Rive et côte | 3 | 1 |
| Raisin (panier) | Coteau | 3 | 4 |
| Riz (sac) | Terrain humide | 3 | 5 |
| Fourrures (fourrure) | Forêt | 3 | 12 |
| Minerai de plomb (morceau) | Montagne | 4 | 2 |
| Minerai de cuivre (morceau) | Montagne | 4 | 2,5 |
| Minerai d’étain (morceau) | Montagne | 4 | 2,5 |
| Plumes (sac) | Plaine | 4 | 5,8 * |
| Plomb (barre) | Montagne | 4 | 10 |
| Cuivre (barre) | Montagne | 4 | 12 |
| Étain (barre) | Montagne | 4 | 14 |
| Grès (bloc) | Montagne | 5 | 3 |
| Calcaire (bloc) | Montagne | 5 | 3 |
| Ardoise (pile) | Montagne | 5 | 4 |
| Minerai d’argent (morceau) | Montagne | 6 | 5 |
| Marbre (bloc) | Montagne | 6 | 25 |
| Argent (barre) | Montagne | 6 | 45 |
| Minerai d’or (morceau) | Montagne | 7 | 9 |
| Lapis-lazuli brut (morceau) | Montagne | 7 | 15 |
| Émeraude brute (morceau) | Montagne | 7 | 15 |
| Lapis-lazuli (pierre) | Montagne | 7 | 90 |
| Or (pépite) | Montagne | 7 | 120 |
| Émeraude (gemme) | Montagne | 7 | 180 |
| Diamant brut (morceau) | Montagne | 8 | 15 |
| Diamant (gemme) | Montagne | 8 | 350 |

### Ressources importées (1)

Ce genre de ressource ne pousse pas au village et ne s’y fabrique pas : on l’**achète aux caravanes**. Sa valeur est ce prix d’achat, choisi à la main. Il pourra changer selon la ville et la saison.

| Ressource | Vient de | Niv. | Prix d’achat |
|---|---|---:|---:|
| Bois précieux (planche) | Caravanes | 7 | 30 |

### Matériaux de construction (10)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Planches (planche) | 2 | 2,1 |
| Clous (poignée) | 2 | 3,5 |
| Briques (pile) | 3 | 5 |
| Pierre taillée (bloc) | 3 | 5,3 |
| Chaux (sac) | 3 | 5,8 |
| Tuiles (pile) | 3 | 6 |
| Verre (plaque) | 3 | 10 |
| Bronze (barre) | 4 | 15 |
| Acier (barre) | 5 | 19 |
| Marbre poli (dalle) | 6 | 23 |

### Nourriture et boissons (10)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Pain (miche) | 2 | 2 |
| Miel (pot) | 2 | 2,5 |
| Viande (quartier) | 2 | 7,8 |
| Farine (sac) | 2 | 12 |
| Fromage (meule) | 2 | 12 |
| Bière (tonnelet) | 3 | 7,8 |
| Poisson fumé (panier) | 3 | 8,1 |
| Vin en bouteilles (bouteille) | 4 | 6,1 |
| Vin (tonnelet) | 4 | 12 |
| Légumes de serre (panier) | 5 | 5 |

### Biens et outils (36)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Bougies (bougie) | 2 | 2,2 |
| Suif (pain) | 2 | 2,2 |
| Poterie (pot) | 2 | 3,5 |
| Cire (pain) | 2 | 5 |
| Tissu (coupon) | 2 | 9 |
| Outils (outil) | 2 | 23 |
| Tapis (mètre carré) | 2 | 27 |
| Bouteilles et flacons (bouteille) | 3 | 2,5 |
| Capuchons (capuchon) | 3 | 23 |
| Chapeaux de feutre (chapeau de feutre) | 3 | 29 |
| Vêtements (habit) | 3 | 36 |
| Chaperons (chaperon) | 3 | 38 |
| Manteaux de fourrure (manteau de fourrure) | 3 | 42 |
| Meubles (meuble) | 3 | 43 |
| Habits de paysan libre (habit de paysan libre) | 3 | 51 |
| Habits chauds (habit chaud) | 3 | 67 |
| Habits de bourgeois (habit de bourgeois) | 3 | 98 |
| Cuir (pièce) | 4 | 11 |
| Anneaux de cuivre (anneau) | 4 | 32 |
| Bracelets de cuivre (bracelet) | 4 | 64 |
| Habits de gens de métier (habit de gens de métier) | 4 | 71 |
| Livres (livre) | 5 | 127 |
| Habits de petite noblesse (habit de petite noblesse) | 5 | 153 |
| Anneaux d’argent (anneau) | 6 | 85 |
| Bracelets d’argent (bracelet) | 6 | 150 |
| Colliers d’argent (collier) | 6 | 215 |
| Anneaux d’or (anneau) | 7 | 160 |
| Diadèmes au lapis-lazuli (diadème) | 7 | 280 |
| Anneaux au lapis-lazuli (anneau) | 7 | 290 |
| Bracelets d’or (bracelet) | 7 | 320 |
| Habits de haute noblesse (habit de haute noblesse) | 7 | 342 |
| Colliers à l’émeraude (collier) | 7 | 420 |
| Colliers de lapis-lazuli (collier) | 7 | 540 |
| Bracelets à l’émeraude (bracelet) | 7 | 540 |
| Diadèmes au diamant (diadème) | 8 | 670 |
| Couronnes à l’émeraude (couronne) | 8 | 960 |

## Minerais, métaux et richesse
Plus une famille est riche, plus ses meubles demandent des matériaux rares. **Le bois, l’argile et la pierre suffisent pour vivre.** Un meuble ne demande jamais un matériau d’un rang plus haut que le sien : ce qu’on tire de la montagne décide donc de ce qu’on peut offrir. Le bronze se fond avec quatre parts de cuivre et une d’étain ; l’acier est du fer longtemps travaillé au charbon ; le grès et le calcaire viennent des carrières.

| Rang | Niveaux | Matériaux | Ce qu’on en fait |
|---|---|---|---|
| Pauvre | 1 | bois, pierre, argile | tout ce qu’il faut pour vivre : foyer, jarre, billot |
| Modeste | 2 à 3 | charbon, clous, fer, sable, briques, pierre taillée, verre | clous, ferrures, outils, premières vitres |
| Aisé | 4 | plomb, cuivre, étain, bronze | chandeliers, poignées, mesures d’étain, vitres serties |
| Riche | 5 | grès, calcaire, ardoise, acier | coffres à serrure d’acier, fourneaux et éviers de grès |
| Très riche | 6 | marbre, marbre poli, argent | argenterie, marbre |
| Noble | 7 à 9 | bois précieux, or, lapis-lazuli, émeraude, diamant | marqueterie, dorures, pierres serties |

Les meubles de chaque niveau, avec le matériau qui fait leur rang :

| Niveau | Meubles |
|---:|---|
| 1 | paillasse (bois), grande paillasse (bois), berceau (bois), foyer (pierre), souche (bois), bougie (bois), bûche (bois), tablette (bois), seau (bois), pot de terre caché (argile), jarre de terre (argile), perche à peaux (bois), séchoir à herbes (bois), billot de cuisine (bois), balai et seau (bois), cruche et bols (argile) |
| 2 | coffre (fer), âtre en pierre (fer), tonneau (fer), banc (clous), plante en pot (argile), lit de planches (clous), table à tréteaux (clous), tabouret (bois), écritoire (clous), bassine (fer), torche (fer), bourse et coffret (clous), casier de rangement (clous), rangée de casiers (clous), caisse de bois (clous), huche à pain (clous), râtelier à barres (fer), râtelier à foin (clous), rouet (clous), égouttoir à fromage (bois), moule à chandelles (fer), meule à bras (pierre), table de cuisine (clous), enclume (fer), soufflet de forge (bois) |
| 3 | lit en bois (clous), étagère (clous), table en bois (clous), chaise (clous), lanterne (verre), baquet (fer), four à pain (briques), bureau simple (clous), cassette ferrée (fer), saloir (fer), râtelier à outils (fer), armoire à peaux (clous), crochets de cheminée (fer), métier à tisser (clous), table de couture (fer), plan de travail à étagère (fer), vase de fleurs (argile), garde-feu de fer (fer) |
| 4 | lit sculpté (clous), armoire (bronze), four double (briques), table cirée (clous), banc à coussins (clous), comptoir (étain), baignoire en bois (fer), chandelier (bronze), coffre à serrure (fer), casier de pierre (pierre taillée), rangée de casiers de pierre (pierre taillée), garde-manger (fer), casier à vin (clous), cuve à bière (cuivre), comptoir à tiroirs (fer), trophée de chasse (clous), ramure de cerf (clous), hure de sanglier (clous), cage à oiseau (cuivre), chaudron de cuivre (cuivre), mortier de bronze (bronze), pichets d’étain (étain) |
| 5 | lit à colonnes (cuivre), buffet (étain), fourneau de brique (grès), table ronde (cuivre), chaise à haut dossier (cuivre), bureau à casiers (cuivre), cuve doublée de drap (fer), lampe à huile (bronze), coffre clouté (acier), maie à grain (cuivre), cave voûtée (cuivre), pupitre de copiste (cuivre), bibliothèque (cuivre), établi d’orfèvre (cuivre), plan de travail carrelé (grès), instrument de musique (bois), miroir sur pied (étain), vaisselier d’étain (étain), évier de grès (grès), coutellerie d’acier (acier) |
| 6 | lit à rideaux (cuivre), commode (argent), cuisinière en pierre (grès), table sculptée (argent), fauteuil (cuivre), secrétaire (argent), baignoire en cuivre (cuivre), candélabre (bronze), coffre-fort (acier), rayonnage de cellier (cuivre), comptoir de pierre à évier (grès), métier à tapisser (bois), miroir d’argent (argent), guéridon de marbre (marbre poli), cheminée de calcaire sculpté (calcaire) |
| 7 | lit à courtines de velours (bois précieux), cabinet à tiroirs (bois précieux), cheminée à tournebroche (acier), table marquetée (bois précieux), canapé (bois précieux), table d’écriture marquetée (bois précieux), baignoire d’étain (argent), torchère (argent), coffre-fort scellé (acier), casier de marbre (marbre poli), rangée de casiers de marbre (marbre poli), armoire à étoffes (bois précieux), coffret aux étoiles (lapis-lazuli), écrin à gemmes (or), comptoir de pâtissier (bois précieux), horloge astronomique (or), portrait sur chevalet (bois précieux), aiguière d’argent (bois précieux) |
| 8 | tapis d’apparat (or), baldaquin (or), armoire marquetée (or), grande cheminée (or), table en marbre (or), fauteuil brodé (or), bureau en marbre (or), bain en pierre (or), lustre (or), armoire forte (or), armoire d’apparat (or), arbre aux oiseaux (émeraude), œuf au nid (diamant), comptoir de marbre (or), armure d’apparat (or), buste lauré (or), nef de table en or (lapis-lazuli) |
| 9 | baldaquin doré (diamant), armoire à joyaux (diamant), cuisine en marbre (émeraude), table de banquet (émeraude), trône (diamant), cabinet royal (émeraude), bassin en marbre (émeraude), lustre à diamants (diamant), trésor royal (diamant), couronne de fête (diamant), office royal (émeraude), harpe de cour (émeraude) |

## Qui fabrique quoi
Ce qu’il faut pour obtenir chaque produit, et où il se fabrique.

| On obtient | Avec | Lieu |
|---|---|---|
| 4 planches | 2 bûches, ¼ de jour de menuisier | Scierie |
| 2 piles de briques | 2 paniers d’argile, 1 bûche, ¼ de jour de potier | Four à briques |
| 3 piles de tuiles | 3 paniers d’argile, 2 bûches, ½ jour de potier | Four à briques |
| 2 plaques de verre | 3 seaux de sable, 2 paniers de charbon, ½ jour de verrier | Verrerie |
| 3 blocs de pierre taillée | 3 blocs de pierre, ½ jour de tailleur de pierre | Atelier de taille |
| 2 dalles de marbre poli | 1 bloc de marbre, 1 jour de tailleur de pierre | Atelier de taille |
| 6 poignées de clous | 1 barre de fer, 1 panier de charbon, ½ jour de forgeron | Forge |
| 4 sacs de chaux | 4 blocs de pierre, 2 paniers de charbon, ½ jour de maçon | Four à chaux |
| 5 barres de bronze | 4 barres de cuivre, 1 barre d’étain, 1 panier de charbon, ½ jour de fondeur | Fonderie |
| 3 barres d’acier | 3 barres de fer, 4 paniers de charbon, 1 jour de forgeron | Forge |
| 1 sac de farine | 4 gerbes de blé, ¼ de jour de meunier | Moulin |
| 10 miches de pain | 1 sac de farine, 1 bûche, ½ jour de boulanger | Boulangerie |
| 1 meule de fromage | 3 seaux de lait, ¼ de jour d’éleveur | Laiterie |
| 2 tonnelets de bière | 3 gerbes de blé, 1 bûche, ½ jour de brasseur | Brasserie |
| 2 tonnelets de vin | 4 paniers de raisin, ½ jour de vigneron | Pressoir |
| 4 bouteilles de vin | 1 tonnelet de vin, 4 bouteilles, 0,15 jour de vigneron | Pressoir |
| 2 paniers de poisson fumé | 2 paniers de poisson, 1 bûche, 0,5 sac de sel, ¼ de jour de pêcheur | Fumoir |
| 4 paniers de légumes de serre | 2 lots de graines et plants, 1 panier de charbon, 0,1 plaque de verre, 1 jour de jardinier | Serre |
| 3 seaux de lait | 4 bottes de fourrage, ½ jour d’éleveur | Étable |
| 4 toisons de laine | 9 bottes de fourrage, 1 jour d’éleveur | Bergerie |
| 2 sacs de plumes | 2 gerbes de blé, 2 bottes de fourrage, ½ jour d’éleveur | Basse-cour |
| 1 outil | 1 bûche, 1 barre de fer, 1 panier de charbon, ½ jour de forgeron | Forge |
| 2 coupons de tissu | 2 toisons de laine, ½ jour de tisserand | Tissage |
| 1 habit | 2 coupons de tissu, 1 jour de tailleur | Atelier de couture |
| 1 habit de paysan libre | 2 coupons de tissu, 2 toisons de laine, 1,25 jour de tailleur | Atelier de couture |
| 1 habit chaud | 2 peaux, 3 toisons de laine, 1 coupon de tissu, 1,5 jour de tailleur | Atelier de couture |
| 1 habit de gens de métier | 3 coupons de tissu, 1 pièce de cuir, 1 pot de teinture, 1,5 jour de tailleur | Atelier de couture |
| 1 habit de bourgeois | 4 coupons de tissu, 1 toison de laine, 2 pots de teinture, 2,5 jours de tailleur | Atelier de couture |
| 1 habit de petite noblesse | 5 coupons de tissu, 2 pots de teinture, 2 fourrures, 4 jours de tailleur | Atelier de couture |
| 1 habit de haute noblesse | 6 coupons de tissu, 4 pots de teinture, 3 fourrures, 1 pépite d’or, 6 jours de tailleur | Atelier de couture |
| 1 manteau de fourrure | 2 fourrures, 1 jour de tailleur | Atelier de couture |
| 1 capuchon | 1 coupon de tissu, 1 toison de laine, ½ jour de tailleur | Atelier de couture |
| 1 chapeau de feutre | 3 toisons de laine, ¾ de jour de tailleur | Atelier de couture |
| 1 chaperon | 2 coupons de tissu, 1 pot de teinture, ¾ de jour de tailleur | Atelier de couture |
| 2 pièces de cuir | 2 peaux, ½ jour de tanneur | Tannerie |
| 3 m² de tapis | 3 coupons de tissu, 3 toisons de laine, 1 pot de teinture, 2 jours de tisserand | Tissage |
| 1 meuble | 6 planches, 1 poignée de clous, 1,5 jour de menuisier | Menuiserie |
| 4 pots en terre cuite | 2 paniers d’argile, 1 bûche, ½ jour de potier | Poterie |
| 8 bouteilles | 3 seaux de sable, 2 paniers de charbon, ½ jour de verrier | Verrerie |
| 8 bougies | 4 pains de suif, 1 toison de laine, ¼ de jour de cirier | Chandellerie |
| 1 livre | 2 peaux, 1 pièce de cuir, 4 jours de copiste | Atelier d’écriture |

### Ce qui s’obtient ensemble
Certains travaux donnent plusieurs produits à la fois : chacun porte une part fixe de la dépense commune, et les parts font toujours 100 %.

**La moisson** (champ) : 1 jour de paysan, soit 10 pièces.

| On obtient | Part | Valeur d’une unité |
|---|---:|---:|
| 4 gerbes de blé | 80 % | 2 |
| 4 bottes de paille | 20 % | 0,5 |

**L’abattage d’une bête** (boucherie) : 18 bottes de fourrage, 3 gerbes de blé, 1 sac de sel, 1,5 jour d’éleveur, soit 44 pièces.

| On obtient | Part | Valeur d’une unité |
|---|---:|---:|
| 4 quartiers de viande | 72 % | 7,8 |
| 2 pains de suif | 10 % | 2,2 |
| 1 peau | 18 % | 7,8 |

**La récolte des ruches** (rucher) : 4 bottes de paille, 1,5 jour d’apiculteur, soit 20 pièces.

| On obtient | Part | Valeur d’une unité |
|---|---:|---:|
| 2 pains de cire | 50 % | 5 |
| 4 pots de miel | 50 % | 2,5 |

### Les bijoux
Chacune est une chose à part, que l’on range, que l’on offre et que l’on vend.

| Bijou | Niv. | Recette | Coût |
|---|---:|---|---:|
| Anneau de cuivre | 4 | 1 barre de cuivre, ½ jour d’orfèvre | 32 |
| Bracelet de cuivre | 4 | 2 barres de cuivre, 1 jour d’orfèvre | 64 |
| Anneau d’argent | 6 | 1 barre d’argent, 1 jour d’orfèvre | 85 |
| Bracelet d’argent | 6 | 2 barres d’argent, 1,5 jour d’orfèvre | 150 |
| Anneau d’or | 7 | 1 pépite d’or, 1 jour d’orfèvre | 160 |
| Collier d’argent | 6 | 3 barres d’argent, 2 jours d’orfèvre | 215 |
| Diadème au lapis-lazuli | 7 | 2 barres d’argent, 1 pierre de lapis-lazuli, 2,5 jours d’orfèvre | 280 |
| Anneau au lapis-lazuli | 7 | 1 pépite d’or, 1 pierre de lapis-lazuli, 2 jours d’orfèvre | 290 |
| Bracelet d’or | 7 | 2 pépites d’or, 2 jours d’orfèvre | 320 |
| Collier à l’émeraude | 7 | 1 pépite d’or, 1 émeraude, 3 jours d’orfèvre | 420 |
| Collier de lapis-lazuli | 7 | 2 pépites d’or, 2 pierres de lapis-lazuli, 3 jours d’orfèvre | 540 |
| Bracelet à l’émeraude | 7 | 2 pépites d’or, 1 émeraude, 3 jours d’orfèvre | 540 |
| Diadème au diamant | 8 | 1 pépite d’or, 1 diamant, 5 jours d’orfèvre | 670 |
| Couronne à l’émeraude | 8 | 3 pépites d’or, 2 émeraudes, 6 jours d’orfèvre | 960 |

### Les serres
Deux serres à poser d’un bloc, une petite et une grande. Il en faut au moins une pour cultiver des légumes de serre, toute l’année.

| Serre | Coût | Paniers par an | Gain par an |
|---|---:|---:|---:|
| Petite serre (niv. 5, 7 m²) | 271 | 69 | 126 |
| Grande serre (niv. 7, 22 m²) | 1 034 | 227 | 411 |

**Bien tenue, la petite se rembourse en 2,2 ans environ, la grande en 2,5 ans.** Le gain est ce qui reste une fois payés les graines, le chauffage, les vitres à remplacer et le jardinier. Un panier revient à 5 pièces, contre 3 aux champs, mais la serre produit aussi l’hiver, quand les champs ne donnent rien.

Les récoltes et les gains, saison par saison, pour 10 m² de serre :

| Saison | Paniers | Prix de vente | Gain |
|---|---:|---:|---:|
| Printemps | 30 | 6,8 | 53 |
| Été | 30 | 5,1 | 3 |
| Automne | 25 | 6 | 25 |
| Hiver | 20 | 10,5 | 110 |

Les récoltes et les prix de vente par saison sont des propositions : on les validera à l’étape 3, quand les prix suivront l’offre et la demande.

## Les salaires
En pièces par jour.

| Métier | Salaire |
|---|---:|
| Paysan | 10 |
| Éleveur | 11 |
| Pêcheur | 11 |
| Bûcheron | 12 |
| Vannier | 12 |
| Jardinier | 12 |
| Apiculteur | 12 |
| Carrier | 13 |
| Meunier | 14 |
| Boulanger | 14 |
| Tanneur | 14 |
| Cirier | 14 |
| Mineur | 15 |
| Brasseur | 15 |
| Vigneron | 16 |
| Potier | 16 |
| Tisserand | 16 |
| Tailleur | 18 |
| Menuisier | 18 |
| Charpentier | 18 |
| Maçon | 18 |
| Tailleur de pierre | 20 |
| Forgeron | 20 |
| Tapissier | 22 |
| Verrier | 22 |
| Fondeur | 24 |
| Copiste | 25 |
| Ébéniste | 26 |
| Marbrier | 26 |
| Brodeur | 28 |
| Doreur | 32 |
| Orfèvre | 40 |
| Cuisinier | 14 |
| Couvreur | 18 |
| Charbonnier | 12 |
| Chaufournier | 14 |
| Tuilier-briquetier | 15 |
| Terrassier | 12 |
| Puisatier | 16 |
| Charretier | 13 |
| Transporteur | 11 |
| Maréchal-ferrant | 19 |
| Charron | 18 |
| Bourrelier-sellier | 16 |
| Tonnelier | 17 |
| Boucher | 14 |
| Saunier | 12 |
| Cordier | 13 |
| Fileuse | 12 |
| Herboriste | 14 |
| Soigneur | 20 |
| Ménestrel | 16 |
| Intendant | 24 |
| Armurier | 26 |
| Berger | 11 |
| Chasseur | 14 |
| Fromager | 13 |
| Cordonnier | 16 |
| Barbier | 15 |
| Sage-femme | 16 |
| Maître d’école | 20 |
| Curé | 18 |
| Aubergiste | 18 |
| Boutiquier | 18 |
| Colporteur | 13 |
| Banquier | 30 |
| Garde | 16 |
| Prévôt | 28 |
| Veneur | 20 |
| Fauconnier | 22 |
| Héraut | 18 |

## Meubles par famille, du paysan au roi
Chaque famille de meubles monte du niveau 1 au niveau 9, et le prix monte à chaque niveau. Le trésor et les réserves ont leurs propres tableaux, plus bas. La dernière colonne dit combien de temps un paysan devrait travailler, sans rien dépenser d’autre.

### Lits, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Paillasse | 1 | 27 | 3 jours |
| Grande paillasse | 1 | 40 | 4 jours |
| Lit de planches | 2 | 86 | 9 jours |
| Lit en bois | 3 | 216 | 22 jours |
| Lit sculpté | 4 | 403 | 40 jours |
| Lit à colonnes | 5 | 676 | environ 2 mois |
| Lit à rideaux | 6 | 1 194 | environ 4 mois |
| Lit à courtines de velours | 7 | 2 084 | environ 7 mois |
| Baldaquin | 8 | 4 162 | environ 14 mois |
| Baldaquin doré | 9 | 8 505 | environ 2,3 ans |

### Rangements, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Panier | 1 | 10 | 1 jour |
| Tonneau | 2 | 48 | 5 jours |
| Coffre | 2 | 55 | 5 jours |
| Étagère | 3 | 79 | 8 jours |
| Armoire | 4 | 180 | 18 jours |
| Buffet | 5 | 315 | 31 jours |
| Vaisselier d’étain | 5 | 343 | 34 jours |
| Commode | 6 | 541 | 54 jours |
| Cabinet à tiroirs | 7 | 1 054 | environ 4 mois |
| Armoire marquetée | 8 | 2 094 | environ 7 mois |
| Armoire à joyaux | 9 | 5 012 | environ 17 mois |

### Cuisson, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Foyer | 1 | 21 | 2 jours |
| Âtre en pierre | 2 | 105 | 11 jours |
| Four à pain | 3 | 167 | 17 jours |
| Four double | 4 | 317 | 32 jours |
| Fourneau de brique | 5 | 486 | 49 jours |
| Cuisinière en pierre | 6 | 796 | environ 3 mois |
| Cheminée de calcaire sculpté | 6 | 842 | environ 3 mois |
| Cheminée à tournebroche | 7 | 1 400 | environ 5 mois |
| Grande cheminée | 8 | 2 895 | environ 10 mois |
| Cuisine en marbre | 9 | 6 517 | environ 1,8 an |

### Plans de travail de cuisine, du niveau 1 au niveau 9

Les plans de travail vont tous avoir la même profondeur, pour s’aligner le long d’un mur. Leur largeur pourra bouger un peu, mais pas leur prix.

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Billot de cuisine | 1 | 8,2 | moins d’un jour |
| Table de cuisine | 2 | 34 | 3 jours |
| Plan de travail à étagère | 3 | 86 | 9 jours |
| Comptoir à tiroirs | 4 | 159 | 16 jours |
| Évier de grès | 5 | 288 | 29 jours |
| Plan de travail carrelé | 5 | 289 | 29 jours |
| Comptoir de pierre à évier | 6 | 514 | 51 jours |
| Comptoir de pâtissier | 7 | 1 064 | environ 4 mois |
| Comptoir de marbre | 8 | 2 208 | environ 7 mois |
| Office royal | 9 | 5 001 | environ 17 mois |

### Tables, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Souche | 1 | 7 | moins d’un jour |
| Table à tréteaux | 2 | 34 | 3 jours |
| Table en bois | 3 | 82 | 8 jours |
| Table cirée | 4 | 149 | 15 jours |
| Table ronde | 5 | 237 | 24 jours |
| Table sculptée | 6 | 425 | 42 jours |
| Guéridon de marbre | 6 | 430 | 43 jours |
| Table marquetée | 7 | 912 | environ 3 mois |
| Table en marbre | 8 | 1 997 | environ 7 mois |
| Table de banquet | 9 | 4 495 | environ 15 mois |

### Sièges, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Bûche | 1 | 3,2 | moins d’un jour |
| Tabouret | 2 | 13 | 1 jour |
| Banc | 2 | 26 | 3 jours |
| Chaise | 3 | 36 | 4 jours |
| Banc à coussins | 4 | 113 | 11 jours |
| Chaise à haut dossier | 5 | 176 | 18 jours |
| Fauteuil | 6 | 335 | 33 jours |
| Canapé | 7 | 759 | environ 3 mois |
| Fauteuil brodé | 8 | 1 702 | environ 6 mois |
| Trône | 9 | 4 016 | environ 13 mois |

### Bureaux, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Tablette | 1 | 9 | moins d’un jour |
| Écritoire | 2 | 35 | 3 jours |
| Bureau simple | 3 | 87 | 9 jours |
| Comptoir | 4 | 156 | 16 jours |
| Bureau à casiers | 5 | 269 | 27 jours |
| Secrétaire | 6 | 504 | 50 jours |
| Table d’écriture marquetée | 7 | 998 | environ 3 mois |
| Bureau en marbre | 8 | 2 011 | environ 7 mois |
| Cabinet royal | 9 | 4 820 | environ 16 mois |

### Bain, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Seau | 1 | 13 | 1 jour |
| Bassine | 2 | 30 | 3 jours |
| Baquet | 3 | 82 | 8 jours |
| Baignoire en bois | 4 | 178 | 18 jours |
| Cuve doublée de drap | 5 | 287 | 29 jours |
| Baignoire en cuivre | 6 | 702 | environ 2 mois |
| Baignoire d’étain | 7 | 1 221 | environ 4 mois |
| Bain en pierre | 8 | 2 390 | environ 8 mois |
| Bassin en marbre | 9 | 6 045 | environ 1,7 an |

### Lumières, du niveau 1 au niveau 9

| Meuble | Niv. | Coût | Travail d’un paysan |
|---|---:|---:|---:|
| Bougie | 1 | 5 | moins d’un jour |
| Torche | 2 | 17 | 2 jours |
| Lanterne | 3 | 35 | 4 jours |
| Chandelier | 4 | 78 | 8 jours |
| Lampe à huile | 5 | 112 | 11 jours |
| Candélabre | 6 | 213 | 21 jours |
| Torchère | 7 | 430 | 43 jours |
| Lustre | 8 | 1 003 | environ 3 mois |
| Lustre à diamants | 9 | 3 508 | environ 12 mois |

## Améliorer ou acheter
Quand une famille peut monter d’un niveau, elle choisit pour chaque meuble : acheter le neuf, garder le sien et l’améliorer, ou faire les deux. **Améliorer coûte toujours moins cher qu’acheter**, même si la famille revend son ancien meuble. Dans ces exemples, le meuble gardé est resté comme à l’achat.

| Meuble gardé | Nouvelle finition | L’améliorer | Acheter neuf |
|---|---|---:|---:|
| Coffre | Peint | 34 (42 %) | 79 (étagère) |
| Lit en bois | Teinté et verni | 191 (47 %) | 403 (lit sculpté) |
| Chaise | Teinté et verni | 54 (48 %) | 113 (banc à coussins) |
| Lit sculpté | Bois ciré, ferrures de laiton | 380 (56 %) | 676 (lit à colonnes) |
| Commode | Marqueté de bois précieux | 497 (47 %) | 1 054 (cabinet à tiroirs) |
| Table marquetée | Sculpté et doré | 960 (48 %) | 1 997 (table en marbre) |
| Fauteuil brodé | Doré et serti de pierres | 1 526 (38 %) | 4 016 (trône) |

### Ce que demande chaque finition
Voici le prix pour un coffre. Un meuble plus grand en demande plus : un lit à colonnes compte comme 4,5 coffres, une chaise comme 0,9. Pour sauter une finition, on paie toutes les étapes.

| Finition | Niv. | Recette | Coût |
|---|---:|---|---:|
| Raboté et huilé | 2 | 1 lot de graines et plants, ½ jour de menuisier | 11 |
| Peint | 3 | 1 pot de teinture, 1 seau de lait, ¾ de jour de menuisier | 23 |
| Teinté et verni | 4 | 1 pot de teinture, 1 bûche, 1 jour de menuisier | 26 |
| Bois ciré, ferrures de laiton | 5 | 2 pains de cire, 1 barre de cuivre, 1,5 jour de menuisier | 49 |
| Bois sculpté | 6 | 1 pain de cire, 1 barre de cuivre, 3,5 jours d’ébéniste | 108 |
| Marqueté de bois précieux | 7 | 2 planches de bois précieux, 1 pain de cire, 1 barre de cuivre, 5 jours d’ébéniste | 207 |
| Sculpté et doré | 8 | 2 pépites d’or, 5 jours de doreur | 400 |
| Doré et serti de pierres | 9 | 3 pépites d’or, 1 pierre de lapis-lazuli, 0,5 émeraude, 0,25 diamant, 5,5 jours d’orfèvre | 848 |

- Un meuble amélioré compte pour **0,75** quand un meuble neuf compte pour 1 : pour faire monter sa maison, une famille doit donc aussi acheter du neuf.
- Un meuble d’occasion se revend **50 %** de son prix.
- Les améliorations commencent au niveau 2. Ensuite, chaque niveau apporte une finition nouvelle, jusqu’au niveau 9.
- Les objets du niveau 1 ne s’améliorent pas, ni ceux-ci : tapis, plante en pot, casier de rangement, rangée de casiers, râtelier à barres, râtelier à foin, rouet, égouttoir à fromage, moule à chandelles, meule à bras, peau de bête, enclume, soufflet de forge, métier à tisser, table de couture, vase de fleurs, garde-feu de fer, tapis noué, casier de pierre, rangée de casiers de pierre, cuve à bière, trophée de chasse, ramure de cerf, hure de sanglier, peau de loup, peau d’ours, cage à oiseau, chaudron de cuivre, mortier de bronze, pichets d’étain, pupitre de copiste, établi d’orfèvre, instrument de musique, tapis de haute laine, tapisserie, casier de marbre, rangée de casiers de marbre, coffret aux étoiles, écrin à gemmes, tapis d’apparat, arbre aux oiseaux, œuf au nid, armure d’apparat, buste lauré. Les meubles du niveau 9 ont déjà la plus belle finition.
- Les meubles de pierre et de métal reçoivent des accessoires à la place : voir « Garnitures ».

## Garnitures
On ne cire pas une cheminée et on ne sculpte pas une baignoire de cuivre. Les meubles de pierre et de métal s’améliorent en recevant des **accessoires**, de plus en plus riches. La règle reste la même : moins cher qu’un meuble neuf.

| Meuble gardé | Garniture | L’améliorer | Acheter neuf |
|---|---|---:|---:|
| Fourneau de brique | Ustensiles de fer et de cuivre, torchons, panier à bûches | 392 (49 %) | 796 (cuisinière en pierre) |
| Baignoire en cuivre | Voile brodé, bougies et bouquets | 492 (40 %) | 1 221 (baignoire d’étain) |
| Coffre-fort | Baguettes de laiton, doublure d’étoffe | 456 (37 %) | 1 237 (coffre-fort scellé) |
| Torchère | Feuilles et pendeloques d’or | 440 (44 %) | 1 003 (lustre) |
| Grande cheminée | Cadre d’or serti de pierres | 3 051 (47 %) | 6 517 (cuisine en marbre) |

### Garnitures : cuisson
Prix à multiplier par la taille du meuble : fourneau de brique 3,5, cuisinière en pierre 3,2, cheminée à tournebroche 3,5, grande cheminée 3,6, cheminée de calcaire sculpté 3,2.

| Garniture | Niv. | Recette | Coût |
|---|---:|---|---:|
| Ustensiles de fer et de cuivre, torchons, panier à bûches | 6 | 2 barres de fer, 3 barres de cuivre, 1 coupon de tissu, 1 fagot d’osier, 2,5 jours de forgeron | 112 |
| Batterie de laiton, pots d’épices | 7 | 5 barres de cuivre, 2 barres de fer, 2 paniers de charbon, 4 pots en terre cuite, 5,5 jours de forgeron | 206 |
| Écu, flambeaux et garde-feu dorés | 8 | 2 pépites d’or, 3 barres de fer, 2 pains de cire, 6,5 jours de forgeron | 404 |
| Cadre d’or serti de pierres | 9 | 3 pépites d’or, 1 pierre de lapis-lazuli, 0,5 émeraude, 0,25 diamant, 5,5 jours d’orfèvre | 848 |

### Garnitures : bain
Prix à multiplier par la taille du meuble : baignoire en cuivre 2,4, baignoire d’étain 2,6, bain en pierre 3.

| Garniture | Niv. | Recette | Coût |
|---|---:|---|---:|
| Linge de bain et flacons | 6 | 4 coupons de tissu, 2 pots de teinture, 2 plaques de verre, 2 jours de tailleur | 104 |
| Voile brodé, bougies et bouquets | 7 | 4 coupons de tissu, 2 pots de teinture, 3 pains de cire, 1 lot de graines et plants, 5 jours de brodeur | 205 |
| Plateau d’argent à parfums, broderies d’or | 8 | 2 pépites d’or, 1 barre d’argent, 3 plaques de verre, 3 coupons de tissu, 2,5 jours de brodeur | 412 |
| Bord d’or serti de lapis et d’émeraudes | 9 | 3 pépites d’or, 1 pierre de lapis-lazuli, 1 émeraude, 5,5 jours d’orfèvre | 850 |

### Garnitures : lumières
Prix à multiplier par la taille du meuble : lampe à huile 0,6, candélabre 0,9, torchère 1,1.

| Garniture | Niv. | Recette | Coût |
|---|---:|---|---:|
| Napperon, verres de couleur | 6 | 4 plaques de verre, 1 pot de teinture, 1 barre de cuivre, 2,25 jours de verrier | 108 |
| Filets de laiton, guirlandes de perles de verre | 7 | 6 plaques de verre, 4 barres de cuivre, 4 jours de fondeur | 204 |
| Feuilles et pendeloques d’or | 8 | 2 pépites d’or, 3 plaques de verre, 2 pains de cire, 3 jours d’orfèvre | 400 |
| Pendeloques d’or et de diamant | 9 | 3 pépites d’or, 0,75 diamant, 5,5 jours d’orfèvre | 843 |

### Garnitures : trésor
Prix à multiplier par la taille du meuble : coffre-fort 2,4, coffre-fort scellé 2,6, armoire forte 3,2.

| Garniture | Niv. | Recette | Coût |
|---|---:|---|---:|
| Appliques de laiton aux coins | 6 | 2 barres de fer, 3 barres de cuivre, 1 panier de charbon, 2,5 jours de forgeron | 105 |
| Baguettes de laiton, doublure d’étoffe | 7 | 5 barres de fer, 5 barres de cuivre, 2 paniers de charbon, 2 coupons de tissu, 1 pot de teinture, 3 jours de forgeron | 190 |
| Fleurons et appliques d’or | 8 | 2 pépites d’or, 5 barres de fer, 6 jours de forgeron | 400 |
| Pierres serties sur les ferrures | 9 | 3 pépites d’or, 1 pierre de lapis-lazuli, 0,5 émeraude, 0,25 diamant, 5,5 jours d’orfèvre | 848 |

### Garnitures royales
Quatre meubles du roi peuvent encore s’embellir, en quatre fois. C’est un luxe de fin de partie : le meuble reste de niveau 9 et la maison ne monte pas plus haut. Prix pour le meuble entier.

**Cuisine en marbre** (6 517 pièces) : tout ajouter coûte 9 778 pièces de plus.

| Embellissement | Recette | Coût |
|---|---|---:|
| Grande batterie de cuivre | 40 barres de cuivre, 10 barres de fer, 4 coupons de tissu, 20 jours de forgeron | 996 |
| Laitons, vaisselle d’argent, pots d’épices | 40 barres de cuivre, 6 barres d’argent, 12 pots en terre cuite, 35 jours de fondeur | 1 632 |
| Écu et flambeaux d’or | 14 pépites d’or, 10 barres de fer, 6 pains de cire, 20 jours d’orfèvre | 2 590 |
| Frise de pierres précieuses | 18 pépites d’or, 4 pierres de lapis-lazuli, 3 émeraudes, 2 diamants, 20 jours d’orfèvre | 4 560 |

**Bassin en marbre** (6 045 pièces) : tout ajouter coûte 9 088 pièces de plus.

| Embellissement | Recette | Coût |
|---|---|---:|
| Linge brodé, potiches et nénuphars | 30 coupons de tissu, 10 pots de teinture, 10 plaques de verre, 8 pots en terre cuite, 17 jours de brodeur | 934 |
| Voiles, bouquets et bougies | 24 coupons de tissu, 10 pots de teinture, 10 pains de cire, 10 lots de graines et plants, 42 jours de brodeur | 1 522 |
| Tapis brodé d’or et parfums | 20 coupons de tissu, 8 pots de teinture, 8 plaques de verre, 12 pépites d’or, 23 jours de brodeur | 2 392 |
| Bord d’or serti, au ras de l’eau | 16 pépites d’or, 8 pierres de lapis-lazuli, 4 émeraudes, 22 jours d’orfèvre | 4 240 |

**Lustre à diamants** (3 508 pièces) : tout ajouter coûte 5 238 pièces de plus.

| Embellissement | Recette | Coût |
|---|---|---:|
| Guirlande de feuillage et de roses | 10 coupons de tissu, 8 pots de teinture, 8 barres de cuivre, 12 jours de tapissier | 498 |
| Guirlandes de perles de verre | 25 plaques de verre, 4 barres de cuivre, 26 jours de verrier | 870 |
| Pendeloques d’or et de cristal | 6 pépites d’or, 10 plaques de verre, 8 pains de cire, 14 jours d’orfèvre | 1 420 |
| Cascade de diamants | 7 pépites d’or, 3 diamants, 14 jours d’orfèvre | 2 450 |

**Trône** (4 016 pièces) : tout ajouter coûte 6 094 pièces de plus.

| Embellissement | Recette | Coût |
|---|---|---:|
| Coussin de pied à glands d’or | 8 coupons de tissu, 4 pots de teinture, 8 sacs de plumes, 1 pépite d’or, 12 jours de brodeur | 598 |
| Deux grands candélabres | 30 barres de cuivre, 8 pains de cire, 25 jours de fondeur | 1 000 |
| Dais aux courtines brodées | 40 coupons de tissu, 16 pots de teinture, 5 pépites d’or, 20 jours de brodeur | 1 616 |
| Orbe et sceptre | 9 pépites d’or, 2 pierres de lapis-lazuli, 2 émeraudes, 2 diamants, 14 jours d’orfèvre | 2 880 |

## Trésor
Pour garder l’or de la famille. Le prix est celui du **meuble vide**. Les capacités sont des propositions : le jeu ne s’en sert pas encore.

| Meuble | Niv. | Coût | Or gardé |
|---|---:|---:|---:|
| Pot de terre caché | 1 | 8 | 50 pièces |
| Bourse et coffret | 2 | 26 | 150 pièces |
| Cassette ferrée | 3 | 60 | 500 pièces |
| Coffre à serrure | 4 | 144 | 1 500 pièces |
| Coffre clouté | 5 | 308 | 4 000 pièces |
| Coffre-fort | 6 | 617 | 10 000 pièces |
| Coffre-fort scellé | 7 | 1 237 | 25 000 pièces |
| Armoire forte | 8 | 2 488 | 50 000 pièces |
| Trésor royal | 9 | 6 024 | 100 000 pièces |

## Réserves
Pour garder les ressources. Là aussi, le prix est celui du **meuble vide**, et les capacités sont des propositions.

| Meuble | Coût | Capacité | On y range |
|---|---:|---:|---|
| Séchoir à herbes (niv. 1) | 9 | 5 unités | légumes |
| Sacs de grain (niv. 1) | 10 | 12 unités | blé, riz, farine, graines et plants |
| Perche à peaux (niv. 1) | 13 | 16 unités | peaux, cuir, fourrures, laine, lin à filer, fil de laine, tissu, vêtements, habits de paysan libre, habits chauds, habits de gens de métier, habits de bourgeois, habits de petite noblesse, habits de haute noblesse, manteaux de fourrure, capuchons, chapeaux de feutre, chaperons, tapis, plumes, teinture, cire |
| Jarre de terre (niv. 1) | 16 | 6 unités | lait, miel, fruits, légumes, suif, œufs |
| Caisse de bois (niv. 2) | 26 | 20 unités | légumes, légumes de serre, fruits, raisin, paille, poterie, clous, charbon, œufs |
| Huche à pain (niv. 2) | 34 | 16 unités | pain, farine |
| Crochets de cheminée (niv. 3) | 42 | 12 unités | viande, poisson fumé |
| Saloir (niv. 3) | 62 | 18 unités | viande, poisson, poisson fumé, sel |
| Râtelier à outils (niv. 3) | 67 | 12 unités | outils |
| Armoire à peaux (niv. 3) | 85 | 50 unités | peaux, cuir, fourrures, laine, lin à filer, fil de laine, tissu, vêtements, habits de paysan libre, habits chauds, habits de gens de métier, habits de bourgeois, habits de petite noblesse, habits de haute noblesse, manteaux de fourrure, capuchons, chapeaux de feutre, chaperons, tapis, plumes, teinture, cire |
| Casier à vin (niv. 4) | 129 | 24 unités | vin, vin en bouteilles, bière, bouteilles et flacons |
| Garde-manger (niv. 4) | 154 | 40 unités | tout le groupe « Nourriture et boissons », poisson, œufs |
| Bibliothèque (niv. 5) | 269 | 40 unités | livres |
| Maie à grain (niv. 5) | 269 | 80 unités | blé, riz, farine, graines et plants |
| Cave voûtée (niv. 5) | 318 | 100 unités | légumes, légumes de serre, fruits, raisin, lait, fromage, bière, vin, vin en bouteilles, viande, poisson, poisson fumé, miel, œufs |
| Rayonnage de cellier (niv. 6) | 511 | 120 unités | tout le groupe « Nourriture et boissons », blé, riz, légumes, fruits, raisin, lait, poisson, sel, poterie, bouteilles et flacons, bougies, suif, cire, œufs |
| Armoire à étoffes (niv. 7) | 1 024 | 100 unités | peaux, cuir, fourrures, laine, lin à filer, fil de laine, tissu, vêtements, habits de paysan libre, habits chauds, habits de gens de métier, habits de bourgeois, habits de petite noblesse, habits de haute noblesse, manteaux de fourrure, capuchons, chapeaux de feutre, chaperons, tapis, plumes, teinture, cire |
| Armoire d’apparat (niv. 8) | 2 183 | 160 unités | peaux, cuir, fourrures, laine, lin à filer, fil de laine, tissu, vêtements, habits de paysan libre, habits chauds, habits de gens de métier, habits de bourgeois, habits de petite noblesse, habits de haute noblesse, manteaux de fourrure, capuchons, chapeaux de feutre, chaperons, tapis, plumes, teinture, cire |

## La recette de chaque meuble
Le travail est compté au nom de l’artisan qui en fait la plus grande part. Tous les modèles d’un même meuble ont le même coût. Un tapis se paie au mètre carré.

### Lits

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Paillasse | 1 | 12 bottes de paille, 3 bûches, 1,5 jour de paysan | 27 |
| Grande paillasse | 1 | 20 bottes de paille, 5 bûches, 2 jours de paysan | 40 |
| Lit de planches | 2 | 10 planches, 2 poignées de clous, 1 coupon de tissu, 8 bottes de paille, 2,5 jours de menuisier | 86 |
| Lit en bois | 3 | 16 planches, 3 poignées de clous, 4 coupons de tissu, 6 toisons de laine, 1 pot de teinture, 5,5 jours de menuisier | 216 |
| Lit sculpté | 4 | 22 planches, 4 poignées de clous, 8 coupons de tissu, 4 toisons de laine, 6 sacs de plumes, 3 pots de teinture, 11 jours de menuisier | 403 |
| Lit à colonnes | 5 | 40 planches, 6 poignées de clous, 2 barres de cuivre, 4 pains de cire, 14 coupons de tissu, 4 pots de teinture, 6 toisons de laine, 10 sacs de plumes, 16 jours de menuisier | 676 |
| Lit à rideaux | 6 | 44 planches, 8 poignées de clous, 4 barres de cuivre, 4 pains de cire, 28 coupons de tissu, 8 pots de teinture, 14 sacs de plumes, 24 jours d’ébéniste | 1 194 |
| Lit à courtines de velours | 7 | 50 planches, 6 planches de bois précieux, 8 poignées de clous, 6 barres de cuivre, 5 pains de cire, 44 coupons de tissu, 16 pots de teinture, 20 sacs de plumes, 41 jours d’ébéniste | 2 084 |
| Baldaquin | 8 | 55 planches, 6 planches de bois précieux, 10 poignées de clous, 5 pains de cire, 56 coupons de tissu, 24 pots de teinture, 26 sacs de plumes, 8 pépites d’or, 64 jours de doreur | 4 162 |
| Baldaquin doré | 9 | 60 planches, 8 planches de bois précieux, 10 poignées de clous, 64 coupons de tissu, 30 pots de teinture, 32 sacs de plumes, 8 peaux, 22 pépites d’or, 8 pierres de lapis-lazuli, 4 émeraudes, 2 diamants, 58 jours d’orfèvre | 8 505 |

### Rangements

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Panier | 1 | 4 fagots d’osier, ½ jour de vannier | 10 |
| Tonneau | 2 | 6 planches, 1 barre de fer, 1,5 jour de menuisier | 48 |
| Coffre | 2 | 6 planches, 2 poignées de clous, 1 barre de fer, 1,5 jour de menuisier | 55 |
| Étagère | 3 | 10 planches, 2 poignées de clous, 3 pots en terre cuite, 2,25 jours de menuisier | 79 |
| Armoire | 4 | 20 planches, 4 poignées de clous, 1 barre de bronze, 6 jours de menuisier | 180 |
| Buffet | 5 | 26 planches, 5 poignées de clous, 2 barres de cuivre, 2 barres d’étain, 2 pains de cire, 10 jours de menuisier | 315 |
| Vaisselier d’étain | 5 | 24 planches, 5 poignées de clous, 6 barres d’étain, 2 pains de cire, 10 jours de menuisier | 343 |
| Commode | 6 | 30 planches, 5 poignées de clous, 3 barres de cuivre, 1 barre d’argent, 3 pains de cire, 14 jours d’ébéniste | 541 |
| Cabinet à tiroirs | 7 | 36 planches, 8 planches de bois précieux, 6 poignées de clous, 6 barres de cuivre, 4 pains de cire, 24 jours d’ébéniste | 1 054 |
| Armoire marquetée | 8 | 44 planches, 14 planches de bois précieux, 8 poignées de clous, 4 barres de cuivre, 4 pains de cire, 5 pépites d’or, 34 jours d’ébéniste | 2 094 |
| Armoire à joyaux | 9 | 50 planches, 8 planches de bois précieux, 8 poignées de clous, 4 coupons de tissu, 2 pots de teinture, 12 pépites d’or, 5 pierres de lapis-lazuli, 4 émeraudes, 2 diamants, 32 jours d’orfèvre | 5 012 |

### Cuisson

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Foyer | 1 | 5 blocs de pierre, 3 bûches, ½ jour de paysan | 21 |
| Âtre en pierre | 2 | 20 blocs de pierre, 6 paniers d’argile, 1 barre de fer, 2,5 jours de maçon | 105 |
| Four à pain | 3 | 14 blocs de pierre, 10 piles de briques, 3 sacs de chaux, 4 jours de maçon | 167 |
| Four double | 4 | 20 blocs de pierre, 20 piles de briques, 6 sacs de chaux, 2 barres de fer, 7 jours de maçon | 317 |
| Fourneau de brique | 5 | 36 piles de briques, 8 blocs de grès, 8 sacs de chaux, 4 barres de fer, 2 barres de cuivre, 10 jours de maçon | 486 |
| Cuisinière en pierre | 6 | 30 blocs de pierre taillée, 16 blocs de grès, 12 piles de briques, 10 sacs de chaux, 6 barres de fer, 6 barres de cuivre, 17,5 jours de tailleur de pierre | 796 |
| Cheminée de calcaire sculpté | 6 | 50 blocs de calcaire, 14 blocs de pierre taillée, 12 piles de briques, 12 sacs de chaux, 6 barres de fer, 22 jours de tailleur de pierre | 842 |
| Cheminée à tournebroche | 7 | 44 blocs de pierre taillée, 26 blocs de calcaire, 16 piles de briques, 14 sacs de chaux, 8 barres de fer, 4 barres d’acier, 4 paniers de charbon, 8 barres de cuivre, 34 jours de tailleur de pierre | 1 400 |
| Grande cheminée | 8 | 36 dalles de marbre poli, 30 blocs de pierre taillée, 14 sacs de chaux, 8 barres de fer, 4 pépites d’or, 50 jours de marbrier | 2 895 |
| Cuisine en marbre | 9 | 60 dalles de marbre poli, 20 blocs de pierre taillée, 16 sacs de chaux, 8 barres de fer, 10 barres de cuivre, 12 pépites d’or, 4 pierres de lapis-lazuli, 3 émeraudes, 94 jours de marbrier | 6 517 |

### Plans de travail de cuisine

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Billot de cuisine | 1 | 2 bûches, 0,35 jour de bûcheron | 8,2 |
| Table de cuisine | 2 | 6 planches, 1 poignée de clous, 1 jour de menuisier | 34 |
| Plan de travail à étagère | 3 | 10 planches, 2 poignées de clous, 1 barre de fer, 2,75 jours de menuisier | 86 |
| Comptoir à tiroirs | 4 | 18 planches, 4 poignées de clous, 1 barre de fer, 5,5 jours de menuisier | 159 |
| Évier de grès | 5 | 20 blocs de grès, 10 planches, 2 poignées de clous, 1 barre de plomb, 9,5 jours de tailleur de pierre | 288 |
| Plan de travail carrelé | 5 | 20 planches, 3 blocs de grès, 4 poignées de clous, 10 piles de briques, 3 sacs de chaux, 1 barre de cuivre, 8 jours de menuisier | 289 |
| Comptoir de pierre à évier | 6 | 26 blocs de pierre taillée, 12 blocs de grès, 10 planches, 6 sacs de chaux, 2 barres de plomb, 2 barres de cuivre, 12 jours de tailleur de pierre | 514 |
| Comptoir de pâtissier | 7 | 10 dalles de marbre poli, 26 planches, 5 planches de bois précieux, 5 poignées de clous, 8 barres de cuivre, 20 jours d’ébéniste | 1 064 |
| Comptoir de marbre | 8 | 28 dalles de marbre poli, 12 planches, 5 sacs de chaux, 5 barres d’argent, 4 pépites d’or, 31,5 jours de marbrier | 2 208 |
| Office royal | 9 | 36 dalles de marbre poli, 20 planches, 4 planches de bois précieux, 6 sacs de chaux, 6 barres de cuivre, 8 barres d’argent, 12 pépites d’or, 4 pierres de lapis-lazuli, 3 émeraudes, 47 jours de marbrier | 5 001 |

### Tables

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Souche | 1 | 2 bûches, ¼ de jour de bûcheron | 7 |
| Table à tréteaux | 2 | 6 planches, 1 poignée de clous, 1 jour de menuisier | 34 |
| Table en bois | 3 | 10 planches, 2 poignées de clous, 3 jours de menuisier | 82 |
| Table cirée | 4 | 14 planches, 3 poignées de clous, 2 pains de cire, 5,5 jours de menuisier | 149 |
| Table ronde | 5 | 20 planches, 4 poignées de clous, 1 barre de cuivre, 3 pains de cire, 8,5 jours de menuisier | 237 |
| Table sculptée | 6 | 28 planches, 4 poignées de clous, 1 barre de cuivre, 2 barres d’argent, 3 pains de cire, 9 jours d’ébéniste | 425 |
| Guéridon de marbre | 6 | 6 dalles de marbre poli, 6 planches, 1 barre de cuivre, 2 pains de cire, 10 jours de marbrier | 430 |
| Table marquetée | 7 | 32 planches, 7 planches de bois précieux, 4 poignées de clous, 3 barres de cuivre, 3 barres d’argent, 4 pains de cire, 16,5 jours d’ébéniste | 912 |
| Table en marbre | 8 | 20 dalles de marbre poli, 12 planches, 2 sacs de chaux, 5 pépites d’or, 35 jours de marbrier | 1 997 |
| Table de banquet | 9 | 50 planches, 14 coupons de tissu, 8 pots de teinture, 4 pains de cire, 1 barre d’argent, 14 pépites d’or, 5 pierres de lapis-lazuli, 3 émeraudes, 37 jours d’orfèvre | 4 495 |

### Sièges

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bûche | 1 | 1 bûche, 0,1 jour de bûcheron | 3,2 |
| Tabouret | 2 | 2 planches, ½ jour de menuisier | 13 |
| Banc | 2 | 4 planches, 1 poignée de clous, ¾ de jour de menuisier | 26 |
| Chaise | 3 | 4 planches, 1 poignée de clous, 2 bottes de paille, 1,25 jour de menuisier | 36 |
| Banc à coussins | 4 | 8 planches, 2 poignées de clous, 3 coupons de tissu, 3 toisons de laine, 1 pot de teinture, 2,25 jours de menuisier | 113 |
| Chaise à haut dossier | 5 | 8 planches, 3 poignées de clous, 1 barre de cuivre, 1 pain de cire, 2 pièces de cuir, 2 toisons de laine, 5,5 jours de menuisier | 176 |
| Fauteuil | 6 | 12 planches, 4 poignées de clous, 1 barre de cuivre, 1 pain de cire, 4 coupons de tissu, 2 pots de teinture, 4 toisons de laine, 4 sacs de plumes, 8,5 jours de tapissier | 335 |
| Canapé | 7 | 22 planches, 2 planches de bois précieux, 8 poignées de clous, 3 barres de cuivre, 2 pains de cire, 14 coupons de tissu, 6 pots de teinture, 8 toisons de laine, 10 sacs de plumes, 14,5 jours de tapissier | 759 |
| Fauteuil brodé | 8 | 14 planches, 6 poignées de clous, 10 coupons de tissu, 6 pots de teinture, 10 sacs de plumes, 5 pépites d’or, 31 jours de brodeur | 1 702 |
| Trône | 9 | 8 dalles de marbre poli, 14 planches, 8 coupons de tissu, 4 pots de teinture, 6 sacs de plumes, 2 peaux, 14 pépites d’or, 3 pierres de lapis-lazuli, 2 émeraudes, 1 diamant, 25 jours d’orfèvre | 4 016 |

### Bureaux

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Tablette | 1 | 2 bûches, ½ jour de paysan | 9 |
| Écritoire | 2 | 4 planches, 1 poignée de clous, 1,25 jour de menuisier | 35 |
| Bureau simple | 3 | 10 planches, 2 poignées de clous, 3,25 jours de menuisier | 87 |
| Comptoir | 4 | 18 planches, 4 poignées de clous, 1 barre d’étain, 5 jours de menuisier | 156 |
| Bureau à casiers | 5 | 26 planches, 5 poignées de clous, 2 barres de cuivre, 2 pains de cire, 9 jours de menuisier | 269 |
| Secrétaire | 6 | 30 planches, 5 poignées de clous, 2 barres de cuivre, 2 barres d’argent, 3 pains de cire, 3 pièces de cuir, 10 jours d’ébéniste | 504 |
| Table d’écriture marquetée | 7 | 32 planches, 7 planches de bois précieux, 4 poignées de clous, 6 barres de cuivre, 4 pains de cire, 1 plaque de verre, 1 pot de teinture, 23 jours d’ébéniste | 998 |
| Bureau en marbre | 8 | 18 dalles de marbre poli, 16 planches, 2 pains de cire, 5 pépites d’or, 37 jours de marbrier | 2 011 |
| Cabinet royal | 9 | 50 planches, 10 planches de bois précieux, 8 poignées de clous, 4 pains de cire, 4 pièces de cuir, 13 pépites d’or, 8 pierres de lapis-lazuli, 3 émeraudes, 37,5 jours d’orfèvre | 4 820 |

### Bain

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Seau | 1 | 2 bûches, ½ jour de menuisier | 13 |
| Bassine | 2 | 4 planches, 1 barre de fer, ¾ de jour de menuisier | 30 |
| Baquet | 3 | 10 planches, 2 barres de fer, 1 coupon de tissu, 2 jours de menuisier | 82 |
| Baignoire en bois | 4 | 18 planches, 4 barres de fer, 2 coupons de tissu, 5 jours de menuisier | 178 |
| Cuve doublée de drap | 5 | 24 planches, 5 barres de fer, 2 pains de cire, 5 coupons de tissu, 1 pot de teinture, 7,5 jours de menuisier | 287 |
| Baignoire en cuivre | 6 | 28 barres de cuivre, 3 barres de plomb, 8 paniers de charbon, 13 jours de fondeur | 702 |
| Baignoire d’étain | 7 | 36 barres d’étain, 3 barres d’argent, 10 paniers de charbon, 23 jours de fondeur | 1 221 |
| Bain en pierre | 8 | 56 blocs de pierre taillée, 40 blocs de calcaire, 20 sacs de chaux, 8 barres de plomb, 4 barres de cuivre, 4 pépites d’or, 48 jours de marbrier | 2 390 |
| Bassin en marbre | 9 | 70 dalles de marbre poli, 20 blocs de pierre taillée, 20 sacs de chaux, 10 barres de plomb, 10 pépites d’or, 10 pierres de lapis-lazuli, 3 émeraudes, 58 jours de marbrier | 6 045 |

### Lumières

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bougie | 1 | 1 bûche, 1 botte de paille, ¼ de jour de paysan | 5 |
| Torche | 2 | 1 bûche, 1 barre de fer, 1 pain de suif, ¼ de jour de forgeron | 17 |
| Lanterne | 3 | 1 barre de fer, 1 plaque de verre, 1 bougie, ¾ de jour de forgeron | 35 |
| Chandelier | 4 | 1,5 barre de bronze, 3 pains de cire, 2 jours de forgeron | 78 |
| Lampe à huile | 5 | 3 barres de bronze, 1 plaque de verre, 1 pain de suif, 2,25 jours de fondeur | 112 |
| Candélabre | 6 | 6 barres de bronze, 5 pains de cire, 4 jours de fondeur | 213 |
| Torchère | 7 | 12 barres de bronze, 1 barre d’argent, 4 bûches, 8 jours de fondeur | 430 |
| Lustre | 8 | 9 barres de bronze, 4 barres de fer, 8 pains de cire, 4 pépites d’or, 13 jours de fondeur | 1 003 |
| Lustre à diamants | 9 | 8 barres de cuivre, 4 barres de fer, 12 pains de cire, 10 pépites d’or, 4 diamants, 18 jours d’orfèvre | 3 508 |

### Décor

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Chat | 1 | 1 panier de légumes, 1 gerbe de blé, 1 botte de paille, 0,1 jour d’éleveur | 6,6 |
| Cruche et bols | 1 | 2 paniers d’argile, 1 botte de paille, 0,35 jour de potier | 10 |
| Chien | 1 | 2 paniers de légumes, 2 gerbes de blé, 2 bottes de paille, 0,1 jour d’éleveur | 12 |
| Balai et seau | 1 | 2 bûches, 2 bottes de paille, 1 fagot d’osier, 0,4 jour de menuisier | 13 |
| Berceau | 1 | 6 bûches, 2 bottes de paille, 1 jour de paysan | 23 |
| Plante en pot | 2 | 2 pots en terre cuite, 1 lot de graines et plants, ½ jour de jardinier | 15 |
| Soufflet de forge | 2 | 2 planches, 1 peau, ½ jour de paysan | 17 |
| Râtelier à foin | 2 | 4 planches, 1 poignée de clous, ½ jour de menuisier | 21 |
| Moule à chandelles | 2 | 2 planches, 1 barre de fer, ½ jour de menuisier | 21 |
| Tapis (le m²) | 2 | 1 m² de tapis, 0,1 jour de tisserand | 28 |
| Égouttoir à fromage | 2 | 5 planches, 1 fagot d’osier, 1 jour de menuisier | 30 |
| Casier de rangement | 2 | 6 planches, 1 poignée de clous, 1 jour de menuisier | 34 |
| Enclume | 2 | 3 barres de fer, 2 bûches, 1 jour de paysan | 38 |
| Peau de bête | 2 | 3 peaux, 1 sac de sel, 1 jour de tanneur | 40 |
| Meule à bras | 2 | 6 blocs de pierre, 3 planches, 1,5 jour de tailleur de pierre | 48 |
| Rouet | 2 | 6 planches, 1 poignée de clous, 2 jours de menuisier | 52 |
| Râtelier à barres | 2 | 8 planches, 2 barres de fer, 1,5 jour de menuisier | 60 |
| Rangée de casiers | 2 | 26 planches, 4 poignées de clous, 4 jours de menuisier | 141 |
| Vase de fleurs | 3 | 2 pots en terre cuite, 3 lots de graines et plants, ¾ de jour de jardinier | 22 |
| Garde-feu de fer | 3 | 4 barres de fer, 1 poignée de clous, 1,5 jour de forgeron | 66 |
| Table de couture | 3 | 10 planches, 2 poignées de clous, 1 barre de fer, 2,5 jours de menuisier | 81 |
| Métier à tisser | 3 | 14 planches, 2 poignées de clous, 4 jours de menuisier | 109 |
| Ramure de cerf | 4 | 1 peau, 2 planches, 1 poignée de clous, 1,5 jour de tanneur | 37 |
| Hure de sanglier | 4 | 2 peaux, 2 planches, 1 poignée de clous, 2 jours de tanneur | 51 |
| Cage à oiseau | 4 | 2 barres de cuivre, 2 planches, 2 fagots d’osier, 1,5 jour de forgeron | 60 |
| Trophée de chasse | 4 | 2 peaux, 3 planches, 1 poignée de clous, 2,5 jours de tanneur | 61 |
| Casier de pierre | 4 | 5 blocs de pierre taillée, 1 sac de chaux, 2 jours de maçon | 68 |
| Mortier de bronze | 4 | 3 barres de bronze, 2 bûches, 1,5 jour de fondeur | 86 |
| Peau de loup | 4 | 5 fourrures, 1 sac de sel, 2,5 jours de tanneur | 98 |
| Pichets d’étain | 4 | 4 barres d’étain, 3 planches, 1 poignée de clous, 2 jours de fondeur | 114 |
| Peau d’ours | 4 | 7 fourrures, 2 sacs de sel, 3 jours de tanneur | 132 |
| Chaudron de cuivre | 4 | 6 barres de cuivre, 2 barres de fer, 2 paniers de charbon, 2,5 jours de forgeron | 144 |
| Cuve à bière | 4 | 8 piles de briques, 4 barres de cuivre, 4 planches, 3 jours de menuisier | 151 |
| Tapis noué | 4 | 4 m² de tapis, 3 toisons de laine, 2 pots de teinture, 5 jours de tisserand | 214 |
| Rangée de casiers de pierre | 4 | 22 blocs de pierre taillée, 4 sacs de chaux, 8 jours de maçon | 284 |
| Instrument de musique | 5 | 4 planches, 1 coupon de tissu, 1 sac de plumes, 1 pain de cire, 7 jours de menuisier | 154 |
| Coutellerie d’acier | 5 | 4 barres d’acier, 4 planches, 1 pain de cire, 4 jours de forgeron | 168 |
| Miroir sur pied | 5 | 3 plaques de verre, 2 barres d’étain, 6 planches, 2 barres de cuivre, 5 jours de menuisier | 185 |
| Pupitre de copiste | 5 | 16 planches, 3 poignées de clous, 1 barre de cuivre, 2 pains de cire, 7 jours de menuisier | 193 |
| Établi d’orfèvre | 5 | 18 planches, 4 poignées de clous, 1 pièce de cuir, 2 barres de cuivre, 2 barres de fer, 8 jours de menuisier | 248 |
| Tapisserie | 6 | 10 pelotes de fil, 2 pots de teinture, 6 jours de tapissier | 194 |
| Métier à tapisser | 6 | 14 planches, 12 toisons de laine, 6 pots de teinture, 13,5 jours de tapissier | 423 |
| Miroir d’argent | 6 | 4 barres d’argent, 1 plaque de verre, 8 planches, 1 pain de cire, 6 jours d’orfèvre | 452 |
| Tapis de haute laine | 6 | 6 m² de tapis, 7 toisons de laine, 6 pots de teinture, 11 jours de tapissier | 473 |
| Casier de marbre | 7 | 5 dalles de marbre poli, 2 blocs de pierre taillée, 1 sac de chaux, 4 jours de marbrier | 233 |
| Écrin à gemmes | 7 | 2 planches, 2 planches de bois précieux, 1 coupon de tissu, 1 barre d’argent, 2 pépites d’or, 7,5 jours d’ébéniste | 553 |
| Coffret aux étoiles | 7 | 6 barres d’argent, 2 pierres de lapis-lazuli, 10 jours d’orfèvre | 850 |
| Portrait sur chevalet | 7 | 4 coupons de tissu, 10 pots de teinture, 6 planches, 4 planches de bois précieux, 27 jours de copiste | 904 |
| Aiguière d’argent | 7 | 9 barres d’argent, 8 planches, 2 planches de bois précieux, 1 coupon de tissu, 11 jours d’orfèvre | 931 |
| Horloge astronomique | 7 | 10 barres de cuivre, 1 pépite d’or, 8 planches, 3 planches de bois précieux, 25 jours de fondeur | 947 |
| Rangée de casiers de marbre | 7 | 22 dalles de marbre poli, 8 blocs de pierre taillée, 4 sacs de chaux, 16 jours de marbrier | 977 |
| Tapis d’apparat | 8 | 6 m² de tapis, 12 toisons de laine, 12 pots de teinture, 3 pépites d’or, 26 jours de brodeur | 1 380 |
| Arbre aux oiseaux | 8 | 5 pépites d’or, 2 émeraudes, 14 jours d’orfèvre | 1 520 |
| Buste lauré | 8 | 16 dalles de marbre poli, 3 pépites d’or, 6 barres de bronze, 42 jours de marbrier | 1 904 |
| Armure d’apparat | 8 | 6 barres de fer, 10 barres d’acier, 4 pièces de cuir, 4 sacs de plumes, 4 dalles de marbre poli, 3 pépites d’or, 62 jours de forgeron | 1 993 |
| Nef de table en or | 8 | 8 pépites d’or, 2 barres d’argent, 1 pierre de lapis-lazuli, 8 planches, 2 planches de bois précieux, 3 coupons de tissu, 2 pots de teinture, 22 jours d’orfèvre | 2 136 |
| Œuf au nid | 8 | 6 pépites d’or, 2 pierres de lapis-lazuli, 2 diamants, 20 jours d’orfèvre | 2 400 |
| Couronne de fête | 9 | 8 pépites d’or, 2 émeraudes, 3 diamants, 25 jours d’orfèvre | 3 370 |
| Harpe de cour | 9 | 16 planches de bois précieux, 10 pépites d’or, 4 pierres de lapis-lazuli, 2 émeraudes, 3 coupons de tissu, 50 jours d’ébéniste | 3 727 |

### Trésor

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Pot de terre caché | 1 | 1 panier d’argile, 1 bûche, 0,4 jour de paysan | 8 |
| Bourse et coffret | 2 | 3 planches, 0,5 poignée de clous, 0,5 peau, ¾ de jour de menuisier | 26 |
| Cassette ferrée | 3 | 4 planches, 1 poignée de clous, 2 barres de fer, 1,75 jour de menuisier | 60 |
| Coffre à serrure | 4 | 12 planches, 4 poignées de clous, 4 barres de fer, 4 jours de menuisier | 144 |
| Coffre clouté | 5 | 18 planches, 10 poignées de clous, 2 barres de fer, 2 barres d’acier, 3 barres de cuivre, 2 pains de cire, 7,5 jours de menuisier | 308 |
| Coffre-fort | 6 | 14 barres de fer, 6 barres d’acier, 4 paniers de charbon, 8 poignées de clous, 3 barres de cuivre, 8 planches, 15 jours de forgeron | 617 |
| Coffre-fort scellé | 7 | 22 barres de fer, 11 barres d’acier, 7 paniers de charbon, 10 poignées de clous, 10 barres de cuivre, 34 jours de forgeron | 1 237 |
| Armoire forte | 8 | 34 barres de fer, 18 barres d’acier, 10 paniers de charbon, 12 poignées de clous, 4 coupons de tissu, 2 pots de teinture, 4 pépites d’or, 64 jours de forgeron | 2 488 |
| Trésor royal | 9 | 40 planches, 6 planches de bois précieux, 8 poignées de clous, 4 barres de fer, 4 barres d’acier, 14 coupons de tissu, 8 pots de teinture, 16 pépites d’or, 4 pierres de lapis-lazuli, 4 émeraudes, 3 diamants, 35 jours d’orfèvre | 6 024 |

### Réserves

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Séchoir à herbes | 1 | 2 bûches, 1 fagot d’osier, 0,4 jour de paysan | 9 |
| Sacs de grain | 1 | 4 bottes de paille, 1 fagot d’osier, 0,7 jour de paysan | 10 |
| Perche à peaux | 1 | 3 bûches, 1 fagot d’osier, 0,6 jour de paysan | 13 |
| Jarre de terre | 1 | 3 paniers d’argile, 2 bûches, 0,35 jour de potier | 16 |
| Caisse de bois | 2 | 4 planches, 1 poignée de clous, ¾ de jour de menuisier | 26 |
| Huche à pain | 2 | 6 planches, 1 poignée de clous, 1 jour de menuisier | 34 |
| Crochets de cheminée | 3 | 1 bûche, 2 barres de fer, 1 poignée de clous, 1 jour de forgeron | 42 |
| Saloir | 3 | 8 planches, 2 barres de fer, 1,6 jour de menuisier | 62 |
| Râtelier à outils | 3 | 6 planches, 2 poignées de clous, 2 barres de fer, 1,75 jour de menuisier | 67 |
| Armoire à peaux | 3 | 14 planches, 3 poignées de clous, 2,5 jours de menuisier | 85 |
| Casier à vin | 4 | 18 planches, 4 poignées de clous, 4,25 jours de menuisier | 129 |
| Garde-manger | 4 | 22 planches, 4 poignées de clous, 1 barre de fer, 1 coupon de tissu, 4,25 jours de menuisier | 154 |
| Bibliothèque | 5 | 30 planches, 6 poignées de clous, 1 barre de cuivre, 2 pains de cire, 9 jours de menuisier | 269 |
| Maie à grain | 5 | 26 planches, 4 poignées de clous, 2 barres de fer, 1 barre de cuivre, 2 pains de cire, 9 jours de menuisier | 269 |
| Cave voûtée | 5 | 20 blocs de pierre, 10 blocs de pierre taillée, 8 planches, 3 sacs de chaux, 2 barres de fer, 1 barre de cuivre, 9 jours de maçon | 318 |
| Rayonnage de cellier | 6 | 40 planches, 7 poignées de clous, 2 barres de cuivre, 3 pains de cire, 3 fagots d’osier, 6 pots en terre cuite, 13 jours d’ébéniste | 511 |
| Armoire à étoffes | 7 | 40 planches, 7 planches de bois précieux, 7 poignées de clous, 5 barres de cuivre, 4 pains de cire, 24 jours d’ébéniste | 1 024 |
| Armoire d’apparat | 8 | 44 planches, 14 planches de bois précieux, 8 poignées de clous, 8 barres de cuivre, 5 pains de cire, 4 pépites d’or, 40 jours d’ébéniste | 2 183 |

## La végétation
Chaque plante posée consomme des graines ou des plants. Les objets marqués « le mètre » se tracent au doigt : leur coût est celui d’un mètre.

### Arbres

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bouleau | 1 | 2 lots de graines et plants, 1 bûche, 1 jour de jardinier | 18 |
| Sapin | 1 | 2 lots de graines et plants, 1 bûche, 1 jour de jardinier | 18 |
| Pin | 1 | 2 lots de graines et plants, 1 bûche, 1 jour de jardinier | 18 |
| Chêne | 1 | 3 lots de graines et plants, 1 bûche, 1 jour de jardinier | 20 |
| Hêtre | 1 | 3 lots de graines et plants, 1 bûche, 1 jour de jardinier | 20 |
| Saule | 2 | 3 lots de graines et plants, 1 bûche, 1,25 jour de jardinier | 23 |
| Pommier | 2 | 4 lots de graines et plants, 1 bûche, 1,5 jour de jardinier | 28 |
| Cerisier | 3 | 5 lots de graines et plants, 1 bûche, 2 jours de jardinier | 36 |
| Olivier | 3 | 8 lots de graines et plants, 1 bûche, 2,75 jours de jardinier | 51 |
| Arbre bleu | 4 | 10 lots de graines et plants, 1 bûche, 3,5 jours de jardinier | 64 |

### Végétation

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Herbes hautes | 1 | 1 lot de graines et plants, 0,1 jour de jardinier | 3,2 |
| Fougère | 1 | 1 lot de graines et plants, 0,15 jour de jardinier | 3,8 |
| Roseaux | 1 | 1 lot de graines et plants, 0,15 jour de jardinier | 3,8 |
| Buisson | 1 | 1 lot de graines et plants, 0,35 jour de jardinier | 6,2 |
| Rocher | 1 | 4 blocs de pierre, ½ jour de carrier | 15 |
| Bac de fleurs | 2 | 2 lots de graines et plants, 4 planches, 1 poignée de clous, ½ jour de jardinier | 22 |
| Potager | 2 | 4 lots de graines et plants, 2 bûches, 1 jour de jardinier | 24 |
| Rang de vigne (le mètre) | 3 | 2 lots de graines et plants, 1 bûche, 0,3 jour de jardinier | 9,6 |

### Fleurs

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Marguerites | 1 | 1 lot de graines et plants, 0,2 jour de jardinier | 4,4 |
| Coquelicots | 1 | 1 lot de graines et plants, 0,2 jour de jardinier | 4,4 |
| Tournesols | 2 | 1,5 lot de graines et plants, ¼ de jour de jardinier | 6 |
| Bordure de fleurs (le mètre) | 2 | 1 lot de graines et plants, 1 bloc de pierre, ¼ de jour de jardinier | 7 |
| Lavande | 2 | 2 lots de graines et plants, 0,3 jour de jardinier | 7,6 |
| Tulipes | 2 | 3 lots de graines et plants, 0,4 jour de jardinier | 11 |
| Roses | 2 | 3 lots de graines et plants, ¾ de jour de jardinier | 15 |
| Massif de fleurs | 2 | 2 lots de graines et plants, 3 blocs de pierre, ½ jour de jardinier | 16 |

### Clôtures

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Haie (le mètre) | 2 | 2 lots de graines et plants, ¼ de jour de jardinier | 7 |

## Le mobilier urbain, les lumières et les clôtures
Les objets marqués « le mètre » se tracent au doigt : leur coût est celui d’un mètre.

### Lumières

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Torche de jardin | 1 | 2 bûches, 2 bottes de paille, ¼ de jour de paysan | 7,5 |
| Lanterne de jardin | 2 | 3 blocs de pierre, 1 barre de fer, 1 bougie, ¾ de jour de forgeron | 31 |
| Brasero | 2 | 3 barres de fer, 2 paniers de charbon, 1 jour de forgeron | 50 |
| Lanterne murale | 3 | 1 barre de fer, 1 plaque de verre, 1 bougie, 0,9 jour de forgeron | 38 |
| Lampadaire | 3 | 3 bûches, 1 barre de fer, 1 plaque de verre, 1 bougie, 1 jour de forgeron | 46 |
| Guirlande de lanternes (le mètre) | 4 | 0,5 barre de fer, 0,5 plaque de verre, 1 bougie, ¼ de jour de forgeron | 16 |

### Clôtures

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Clôture de piquets (le mètre) | 1 | 1,5 bûche, 0,15 jour de charpentier | 5,7 |
| Clôture tressée (le mètre) | 1 | 1 bûche, 2 fagots d’osier, ¼ de jour de vannier | 7 |
| Palissade (le mètre) | 1 | 4 bûches, 0,3 jour de charpentier | 13 |
| Muret de pierre (le mètre) | 2 | 5 blocs de pierre, 0,35 jour de maçon | 16 |
| Grille en fer forgé (le mètre) | 5 | 4 barres de fer, 2 paniers de charbon, 2 blocs de pierre taillée, ¾ de jour de forgeron | 64 |

### Mobilier de rue et de jardin

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Épouvantail | 1 | 2 bûches, 1 botte de paille, 0,4 jour de paysan | 8,5 |
| Tas de pierres | 1 | 2 bûches, ½ jour de paysan | 9 |
| Pierre du souvenir | 1 | 3 blocs de pierre, 0,4 jour de paysan | 10 |
| Tas de sable et d’argile | 1 | 3 bûches, ½ jour de paysan | 11 |
| Panneau | 1 | 2 bûches, ½ jour de menuisier | 13 |
| Chevalet de sciage | 1 | 4 bûches, ½ jour de paysan | 13 |
| Meule de foin | 1 | 3 bûches, 4 bottes de paille, ¾ de jour de paysan | 16 |
| Pancarte sur piquet | 1 | 3 bûches, ¾ de jour de menuisier | 20 |
| Babillard | 1 | 5 bûches, ¾ de jour de charpentier | 24 |
| Meule à affûter | 1 | 4 bûches, 3 blocs de pierre, 1 jour de paysan | 24 |
| Banc de jardin | 1 | 6 bûches, 1 jour de menuisier | 30 |
| Hutte de branches | 1 | 8 bûches, 1,5 jour de paysan | 31 |
| Bûcher | 1 | 10 bûches, 3 bottes de paille, 1,5 jour de charpentier | 49 |
| Tonneaux et caisses | 1 | 10 bûches, 3 fagots d’osier, 1 botte de paille, 2,5 jours de menuisier | 69 |
| Puits de fortune | 1 | 20 blocs de pierre, 6 bûches, 2,5 jours de paysan | 77 |
| Meule à charbon | 2 | 2 bûches, ¼ de jour de paysan | 6,5 |
| Meule à briques | 2 | 4 paniers d’argile, 1 bûche, ¼ de jour de paysan | 13 |
| Mangeoire | 2 | 4 planches, 1 poignée de clous, ½ jour de menuisier | 21 |
| Ruche de paille | 2 | 6 bottes de paille, 3 fagots d’osier, 2 bûches, 1 jour de vannier | 22 |
| Ruche en tronc | 2 | 5 bûches, 1 bloc de pierre, 1 fagot d’osier, 1 jour de bûcheron | 25 |
| Poulailler | 2 | 10 planches, 4 bottes de paille, 1 poignée de clous, 1 jour de menuisier | 45 |
| Parc à minerai | 2 | 16 bûches, 1,5 jour de paysan | 47 |
| Grande pancarte à deux poteaux | 2 | 2 bûches, 8 planches, 2 poignées de clous, 1,25 jour de menuisier | 51 |
| Abreuvoir | 2 | 8 planches, 1 barre de fer, 1,5 jour de menuisier | 52 |
| Appentis à charbon | 2 | 8 bûches, 10 planches, 4 bottes de paille, 2 jours de charpentier | 75 |
| Cuve de tanneur | 2 | 12 planches, 2 barres de fer, 2 jours de menuisier | 78 |
| Aire de dépôt | 2 | 30 bûches, 6 planches, 1 jour de paysan | 83 |
| Bas fourneau | 2 | 20 paniers d’argile, 12 blocs de pierre, 2 jours de paysan | 84 |
| Aire couverte | 2 | 18 bûches, 14 planches, 8 bottes de paille, 3 jours de charpentier | 124 |
| Puits | 2 | 40 blocs de pierre, 6 planches, 1 barre de fer, 6 jours de maçon | 209 |
| Fanions (le mètre) | 3 | 0,5 coupon de tissu, 0,25 pot de teinture, 0,15 jour de tailleur | 8,7 |
| Banderole (le mètre) | 3 | 0,5 bûche, 1 coupon de tissu, 0,5 pot de teinture, 0,3 jour de tailleur | 18 |
| Enseigne | 3 | 2 planches, 2 barres de fer, 1 jour de forgeron | 40 |
| Ardoise sur chevalet | 3 | 4 planches, 1 poignée de clous, 2 blocs de pierre, 0,5 sac de chaux, 1,5 jour de menuisier | 46 |
| Écriteau suspendu | 3 | 3 bûches, 5 planches, 1 poignée de clous, 2 barres de fer, 1 pot de teinture, 1,75 jour de forgeron | 77 |
| Fumoir | 3 | 14 planches, 8 blocs de pierre, 2 poignées de clous, 1 barre de fer, 2,5 jours de charpentier | 106 |
| Étal de marché | 3 | 10 planches, 2 poignées de clous, 4 coupons de tissu, 2 pots de teinture, 2 jours de menuisier | 112 |
| Four de potier | 3 | 8 blocs de pierre, 12 piles de briques, 6 planches, 4 jours de maçon | 161 |
| Charrette | 3 | 16 planches, 3 poignées de clous, 4 barres de fer, 6 jours de charpentier | 185 |
| Four du village | 3 | 22 blocs de pierre, 17 piles de briques, 5 jours de maçon | 219 |
| Four de verrier | 3 | 14 blocs de pierre, 23 piles de briques, 1 barre de fer, 6 jours de maçon | 259 |
| Dépôt de bois massif | 3 | 24 bûches, 44 planches, 8 poignées de clous, 7 jours de charpentier | 296 |
| Grenier sur pilotis | 3 | 20 bûches, 30 planches, 8 blocs de pierre, 20 bottes de paille, 6 poignées de clous, 10 jours de charpentier | 331 |
| Pierre gravée | 4 | 3 blocs de pierre taillée, 0,5 sac de chaux, 4,5 jours de tailleur de pierre | 109 |
| Pressoir | 4 | 14 planches, 6 bûches, 6 blocs de pierre, 2 barres de fer, 4 jours de charpentier | 142 |
| Rucher de planches | 4 | 26 planches, 4 poignées de clous, 2 pots de teinture, 4 jours de menuisier | 153 |
| Four de fondeur | 4 | 24 piles de briques, 10 paniers d’argile, 8 blocs de pierre, 1 pièce de cuir, 5 jours de maçon | 257 |
| Fontaine | 4 | 30 blocs de pierre taillée, 6 sacs de chaux, 2 barres de cuivre, 15 jours de tailleur de pierre | 519 |
| Dépôt de pierre | 4 | 34 blocs de pierre taillée, 6 sacs de chaux, 16 planches, 14 piles de tuiles, 14 jours de maçon | 586 |
| Moulin à eau | 4 | 50 blocs de pierre, 50 planches, 10 poignées de clous, 6 barres de fer, 24 jours de charpentier | 721 |
| Moulin à vent | 4 | 40 blocs de pierre, 60 planches, 12 poignées de clous, 6 barres de fer, 10 coupons de tissu, 26 jours de charpentier | 856 |
| Petite serre | 5 | 9 plaques de verre, 16 planches, 10 blocs de pierre, 3 poignées de clous, 4 lots de graines et plants, 6 jours de charpentier | 271 |
| Statue | 5 | 10 blocs de pierre taillée, 1 sac de chaux, 25 jours de tailleur de pierre | 559 |
| Kiosque | 5 | 40 planches, 10 poignées de clous, 10 blocs de pierre taillée, 20 piles de tuiles, 20 jours de charpentier | 653 |
| Banc de polisseur | 6 | 6 blocs de pierre taillée, 8 planches, 2 barres de fer, 3 jours de tailleur de pierre | 125 |
| Plaque commémorative | 6 | 6 barres de bronze, 1 bloc de pierre taillée, 6 jours de fondeur | 242 |
| Horloge publique | 6 | 20 blocs de pierre taillée, 8 barres de fer, 6 barres de bronze, 2 plaques de verre, 1 barre d’argent, 25 jours de forgeron | 828 |
| Grande serre | 7 | 34 plaques de verre, 18 barres de fer, 5 barres de plomb, 15 blocs de pierre taillée, 10 lots de graines et plants, 20 jours de forgeron | 1 034 |
| Dépôt de marbre | 7 | 30 dalles de marbre poli, 20 blocs de pierre taillée, 8 sacs de chaux, 16 planches, 14 piles d’ardoises, 28 jours de marbrier | 1 646 |

## Chemins, ponts et portails

### Chemins
Un chemin est un sol peint dehors. Il se paie au mètre carré, au même prix que dans la maison : voir « Sols », plus bas.

### Ponts
Le pont se paie au mètre carré de tablier, et **le sol qu’il porte s’ajoute**. La terre, le gravier et les planchers passent sur un pont de bois, les autres sols sur un pont de pierre.

| Pont (le m²) | Recette | Coût |
|---|---|---:|
| Pont de bois | 3 bûches, 3 planches, 0,5 poignée de clous, 0,4 jour de charpentier | 21 |
| Pont de pierre | 12 blocs de pierre, 3 blocs de pierre taillée, 2 sacs de chaux, 1,2 jour de maçon | 73 |

Avec son sol, pour un pont de 2 mètres de large :

| Sol | Pont | Le mètre | 8 m de long |
|---|---|---:|---:|
| Terre battue | bois | 45 | 357 |
| Gravier | bois | 51 | 405 |
| Plancher de bois | bois | 70 | 563 |
| Parquet ciré | bois | 102 | 815 |
| Parquet à panneaux | bois | 144 | 1 149 |
| Dalles de pierre | pierre | 188 | 1 501 |
| Pavés de pierre | pierre | 191 | 1 530 |
| Brique | pierre | 195 | 1 558 |
| Carreaux | pierre | 222 | 1 779 |
| Parquet marqueté | bois | 232 | 1 852 |
| Damier de pierre | pierre | 245 | 1 962 |
| Carreaux émaillés à motifs | pierre | 246 | 1 969 |
| Dalles polies à cabochons | pierre | 254 | 2 030 |
| Marbre | pierre | 325 | 2 598 |
| Parquet royal | bois | 370 | 2 960 |
| Marbre de couleurs | pierre | 472 | 3 776 |
| Mosaïque de lapis-lazuli | pierre | 491 | 3 926 |

### Portails de clôture
À la pièce, poteaux compris, quelle que soit la largeur. Le premier dessin est celui de la clôture.

| Façon | Recette | Coût |
|---|---|---:|
| En claie | 1 bûche, 3 fagots d’osier, 0,4 jour de vannier | 9,8 |
| À perches | 2 bûches, 0,4 jour de charpentier | 11 |
| À lattes | 3 bûches, ½ jour de menuisier | 15 |
| En pieux | 5 bûches, 0,6 jour de charpentier | 21 |
| En planches | 6 planches, 1 poignée de clous, ¾ de jour de menuisier | 30 |
| À barreaux | 6 planches, 1 poignée de clous, 1 barre de fer, 1,75 jour de menuisier | 56 |
| En fer forgé | 7 barres de fer, 3 paniers de charbon, 2 blocs de pierre taillée, 4 jours de forgeron | 156 |

## Construire une maison

### Murs extérieurs
Au mètre. Le mur se compte plein, même derrière une porte ou une fenêtre.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Torchis | 1 | 3 paniers d’argile, 2 bottes de paille, 2 fagots d’osier, 1 bûche, 0,3 jour de maçon | 16 |
| Murs de bois | 1 | 4 bûches, 1 bloc de pierre, 0,4 jour de charpentier | 17 |
| Colombages et torchis | 2 | 5 bûches, 2 paniers d’argile, 1 botte de paille, 1 fagot d’osier, 0,6 jour de charpentier | 26 |
| Murs de pierre | 3 | 8 blocs de pierre, 2 blocs de pierre taillée, 1 sac de chaux, ¾ de jour de maçon | 46 |
| Murs de brique | 4 | 8 piles de briques, 1 bloc de pierre taillée, 2 sacs de chaux, 0,9 jour de maçon | 73 |
| Pierre de taille | 6 | 14 blocs de pierre taillée, 2,5 sacs de chaux, 1,8 jour de maçon | 121 |
| Murs de marbre | 8 | 10 dalles de marbre poli, 6 blocs de pierre, 3 sacs de chaux, 0,15 pépite d’or, 3 jours de tailleur de pierre | 332 |

### Murs entre deux pièces
Au mètre. Ils sont plus minces, et ne se paient qu’une fois pour les deux pièces.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Torchis | 1 | 2 paniers d’argile, 1 botte de paille, 1 fagot d’osier, ¼ de jour de maçon | 10 |
| Murs de bois | 1 | 3 bûches, 0,3 jour de charpentier | 11 |
| Colombages et torchis | 2 | 2,5 bûches, 1,5 panier d’argile, 1 botte de paille, 0,5 fagot d’osier, 0,4 jour de charpentier | 16 |
| Murs de pierre | 3 | 2 bûches, 4 planches, 1 sac de chaux, ½ jour de charpentier | 27 |
| Murs de brique | 4 | 4 piles de briques, 1 sac de chaux, ½ jour de maçon | 35 |
| Pierre de taille | 6 | 6 blocs de pierre taillée, 1 sac de chaux, 1 jour de maçon | 56 |
| Murs de marbre | 8 | 5 dalles de marbre poli, 1,5 sac de chaux, 1,5 jour de tailleur de pierre | 151 |

### Murets et rangées de poteaux
Au mètre. Un muret coûte le tiers du mur du dehors, une rangée de poteaux le quart. Un mur libre, qui ne ferme aucune pièce, coûte le prix d’un mur du dehors.

| Matériau | Niv. | Muret | Poteaux |
|---|---:|---:|---:|
| Torchis | 1 | 5,5 | 4,1 |
| Murs de bois | 1 | 5,7 | 4,3 |
| Colombages et torchis | 2 | 8,8 | 6,6 |
| Murs de pierre | 3 | 15 | 11 |
| Murs de brique | 4 | 24 | 18 |
| Pierre de taille | 6 | 40 | 30 |
| Murs de marbre | 8 | 111 | 83 |

### Passage sans porte
À la pièce : 2 bûches, ¼ de jour de charpentier, soit 8,5 pièces. C’est le linteau et ses montants ; le mur se compte plein.

### Sols
Au mètre carré, le même prix dans la maison et dehors.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Terre battue | 1 | 0,1 jour de paysan | 1 |
| Gravier | 1 | 1 bloc de pierre, 0,2 jour de paysan | 4 |
| Plancher de bois | 2 | 4 planches, 0,5 poignée de clous, 0,2 jour de charpentier | 14 |
| Dalles de pierre | 3 | 2,5 blocs de pierre taillée, 0,5 sac de chaux, ¼ de jour de maçon | 21 |
| Pavés de pierre | 4 | 2,5 blocs de pierre taillée, 2 seaux de sable, 0,4 jour de maçon | 23 |
| Brique | 4 | 3 piles de briques, 0,5 sac de chaux, 1 seau de sable, 0,3 jour de maçon | 24 |
| Parquet ciré | 5 | 6 planches, 0,5 poignée de clous, 0,5 pain de cire, 0,7 jour de menuisier | 30 |
| Carreaux | 6 | 2,5 blocs de pierre taillée, 2 piles de briques, 1 sac de chaux, ½ jour de maçon | 38 |
| Damier de pierre | 7 | 3 blocs de pierre taillée, 2 piles d’ardoises, 1 sac de chaux, 1,1 jour de maçon | 50 |
| Carreaux émaillés à motifs | 7 | 2 piles de briques, 1 seau de sable, 0,5 barre de plomb, 0,5 barre de cuivre, 1 panier de charbon, 1 sac de chaux, 1,2 jour de potier | 50 |
| Parquet à panneaux | 7 | 10 planches, 0,5 poignée de clous, 1 pain de cire, 1,25 jour de menuisier | 51 |
| Dalles polies à cabochons | 7 | 3 blocs de pierre taillée, 1 pile d’ardoises, 1 sac de chaux, 1,4 jour de tailleur de pierre | 54 |
| Marbre | 8 | 3 dalles de marbre poli, 1 sac de chaux, 0,8 jour de tailleur de pierre | 89 |
| Parquet marqueté | 8 | 5 planches, 1,5 planche de bois précieux, 1 pain de cire, 1,3 jour d’ébéniste | 94 |
| Marbre de couleurs | 9 | 4,5 dalles de marbre poli, 1,5 sac de chaux, 1 seau de sable, 2 jours de marbrier | 163 |
| Parquet royal | 9 | 2,5 planches de bois précieux, 4 planches, 0,15 pépite d’or, 1 pain de cire, 2,2 jours d’ébéniste | 164 |
| Mosaïque de lapis-lazuli | 9 | 0,8 pierre de lapis-lazuli, 0,1 pépite d’or, 1 dalle de marbre poli, 1 sac de chaux, 3 jours de tailleur de pierre | 172 |

### Toits
Au mètre carré de maison couverte, charpente comprise.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Chaume | 1 | 6 bottes de paille, 0,5 bûche, 0,2 jour de charpentier | 7,6 |
| Bardeaux de bois | 2 | 4 planches, 0,5 poignée de clous, 0,2 jour de charpentier | 14 |
| Tuiles rouges | 3 | 2 piles de tuiles, 1 bûche, 0,25 poignée de clous, ¼ de jour de charpentier | 19 |
| Lauzes | 3 | 5 blocs de pierre, 2 bûches, 0,3 jour de charpentier | 19 |
| Tuiles plates brunes | 4 | 2,75 piles de tuiles, 2 bûches, 0,3 jour de charpentier | 26 |
| Ardoise | 5 | 3 piles d’ardoises, 2 planches, 1 poignée de clous, 0,45 jour de charpentier | 28 |
| Tuiles vernissées | 6 | 3 piles de tuiles, 1,5 bûche, 0,5 barre de plomb, 0,25 barre de cuivre, ½ jour de charpentier | 38 |
| Plomb | 7 | 3 barres de plomb, 3 planches, 0,5 poignée de clous, 0,8 jour de forgeron | 54 |
| Cuivre vert-de-gris | 8 | 4 barres de cuivre, 4 planches, 0,5 poignée de clous, 1 jour de forgeron | 78 |
| Ardoise et or | 9 | 4 piles d’ardoises, 0,5 pépite d’or, 1 barre de cuivre, 3 planches, 1 poignée de clous, 2 jours de charpentier | 134 |

### Portes
À la pièce : un prix fixe par modèle, quelle que soit la largeur. Sans modèle choisi, on compte : porte de planches.

| Modèle | Niv. | Recette | Coût |
|---|---:|---|---:|
| Portillon de lattes | 1 | 3 bûches, ½ jour de menuisier | 15 |
| Porte de planches | 1 | 4 bûches, ¾ de jour de menuisier | 22 |
| Porte cloutée | 2 | 6 planches, 2 poignées de clous, 1 barre de fer, 1 jour de menuisier | 46 |
| Portillon à barreaux tournés | 4 | 6 planches, 1 poignée de clous, 1 barre de fer, 1,75 jour de menuisier | 56 |
| Porte de chêne | 4 | 10 planches, 2 poignées de clous, 2 barres de fer, 2 blocs de pierre taillée, 2,5 jours de menuisier | 100 |
| Grille de fer forgé | 6 | 7 barres de fer, 3 paniers de charbon, 2 blocs de pierre taillée, 4 jours de forgeron | 156 |
| Double porte sculptée | 6 | 18 planches, 4 poignées de clous, 2 barres de fer, 2 barres de cuivre, 4 blocs de pierre taillée, 7 jours de menuisier | 240 |
| Porte à ferrures dorées | 8 | 22 planches, 4 poignées de clous, 4 barres de fer, 1 pépite d’or, 6 blocs de pierre taillée, 10 jours de menuisier | 425 |

### Fenêtres
À la pièce : un prix fixe par modèle, quelle que soit la largeur. Sans modèle choisi, on compte : fenêtre à croisillons.

| Modèle | Niv. | Recette | Coût |
|---|---:|---|---:|
| Baie à volet de bois | 1 | 2 bûches, 0,4 jour de menuisier | 11 |
| Fenêtre de toile cirée | 2 | 2 bûches, 0,5 coupon de tissu, 0,5 pain de cire, ½ jour de menuisier | 20 |
| Fenêtre à croisillons | 3 | 3 planches, 1 plaque de verre, ¾ de jour de menuisier | 30 |
| Fenêtre à losanges | 5 | 3 planches, 2 plaques de verre, 1 barre de plomb, 1,25 jour de verrier | 64 |
| Fenêtre en saillie | 6 | 10 planches, 4 plaques de verre, 2 piles de tuiles, 2 blocs de pierre taillée, 1 coupon de tissu, 1 toison de laine, 0,5 pot de teinture, 3 jours de menuisier | 155 |
| Vitrail | 8 | 5 plaques de verre, 4 barres de plomb, 3 pots de teinture, 1 barre de fer, 4 blocs de pierre taillée, 8 jours de verrier | 313 |

## Devis des maisons toutes faites
Durées avec 2 ouvriers : plus d’ouvriers vont plus vite, pour le même coût. Démolir rend 50 % des matériaux.

### Chaumière d’une pièce
Niveau 1, 20 m², chantier de 8 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de bois | 18 m | 310 |
| Sol : terre battue | 20 m² | 20 |
| Toit : chaume | 20 m² | 152 |
| Porte de planches | 1 | 22 |
| Baie à volet de bois | 2 | 22 |
| **Maison vide** |  | **526** |
| Ses meubles | 5 | 67 |
| **Maison meublée** |  | **593** |

**À livrer sur le chantier** (maison vide) : 90 bûches, 18 blocs de pierre, 120 bottes de paille.

**Si on la démolit** : 138 pièces de matériaux récupérés.

### Chaumière de deux pièces
Niveau 2, 29 m², chantier de 12 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de bois | 24 m | 413 |
| Murs de bois, entre pièces | 3 m | 34 |
| Sol : terre battue | 20 m² | 20 |
| Sol : plancher de bois | 9 m² | 125 |
| Toit : chaume | 29 m² | 220 |
| Porte de planches | 2 | 43 |
| Fenêtre de toile cirée | 3 | 60 |
| **Maison vide** |  | **915** |
| Ses meubles | 8 | 359 |
| **Maison meublée** |  | **1 274** |

**À livrer sur le chantier** (maison vide) : 134 bûches, 24 blocs de pierre, 36 planches, 5 poignées de clous, 174 bottes de paille, 2 coupons de tissu, 2 pains de cire.

**Si on la démolit** : 258 pièces de matériaux récupérés.

### Maison d’artisan en L
Niveau 3, 53 m², chantier de 30 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de pierre | 32,2 m | 1 480 |
| Murs de pierre, entre pièces | 8,5 m | 232 |
| Sol : plancher de bois | 40 m² | 554 |
| Sol : dalles de pierre | 13 m² | 269 |
| Toit : tuiles rouges | 53 m² | 1 027 |
| Porte cloutée | 1 | 46 |
| Porte de planches | 2 | 43 |
| Fenêtre à croisillons | 5 | 149 |
| **Maison vide** |  | **3 800** |
| Ses meubles | 18 | 1 214 |
| **Maison meublée** |  | **5 014** |

**À livrer sur le chantier** (maison vide) : 258 blocs de pierre, 97 blocs de pierre taillée, 48 sacs de chaux, 78 bûches, 215 planches, 36 poignées de clous, 106 piles de tuiles, 1 barre de fer, 5 plaques de verre.

**Si on la démolit** : 1 368 pièces de matériaux récupérés.

### Petite tour octogonale
Niveau 5, 19 m², chantier de 14 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de pierre | 15,9 m | 731 |
| Sol : dalles de pierre | 19,1 m² | 396 |
| Toit : ardoise | 19,1 m² | 532 |
| Porte de planches | 1 | 22 |
| Fenêtre à croisillons | 2 | 60 |
| **Maison vide** |  | **1 741** |
| Ses meubles | 5 | 317 |
| **Maison meublée** |  | **2 058** |

**À livrer sur le chantier** (maison vide) : 128 blocs de pierre, 80 blocs de pierre taillée, 26 sacs de chaux, 58 piles d’ardoises, 45 planches, 20 poignées de clous, 4 bûches, 2 plaques de verre.

**Si on la démolit** : 622 pièces de matériaux récupérés.

**Pas de vitres chez les plus pauvres** : la première chaumière a des volets de bois, la seconde des fenêtres de toile cirée. Le verre arrive avec la maison d’artisan.

## Ce qui reste à décider
Rien pour le moment : toutes les questions posées ont reçu une réponse. Les nombres s’ajusteront en jouant.
