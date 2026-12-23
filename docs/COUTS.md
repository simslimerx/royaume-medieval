# Combien ça coûte ?

> **Tous ces nombres sont des propositions à valider.** Ils se règlent dans trois fichiers de données : `ressources.ts`, `metiers.ts` et `recettes.ts` (dossier `src/donnees`). Ce tableau se refait tout seul avec la commande `npm run couts`.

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
| Planter un chêne | 20 | 2 jours |
| Clôture de piquets, 20 m | 114 | 11 jours |
| Chaumière d’une pièce | 563 | 56 jours |
| Chaumière de deux pièces | 945 | environ 3 mois |
| Maison d’artisan en L | 4 266 | environ 14 mois |
| Petite tour octogonale | 1 904 | environ 6 mois |
| Serre de 20 m² | 1 514 | environ 5 mois |
| Bijou au lapis-lazuli | 290 | 29 jours |
| Bijou à l’émeraude | 420 | 42 jours |
| Bijou au diamant | 670 | environ 2 mois |

## Les 58 ressources
La valeur est celle d’**une** unité : une bûche, un sac, une planche…

### Ressources primaires (29)

Ces valeurs sont les seules choisies à la main : elles représentent le travail de récolte. L’étoile * marque les exceptions, calculées elles aussi par une recette : ce qui sort d’une moisson, et ce que donnent des bêtes à nourrir.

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
| Fourrage (botte) | Plaine | 2 | 1 |
| Charbon (panier) | Montagne | 2 | 3 |
| Sel (sac) | Rive et côte | 2 | 3 |
| Lait (seau) | Plaine | 2 | 3,2 * |
| Fruits (panier) | Coteau | 2 | 4 |
| Laine (toison) | Plaine | 2 | 5 * |
| Poisson (panier) | Rive et côte | 2 | 5 |
| Teinture (pot) | Coteau | 2 | 6 |
| Peaux (peau) | Plaine | 2 | 7,8 * |
| Fer (barre) | Montagne | 2 | 8 |
| Sable (seau) | Rive et côte | 3 | 1 |
| Riz (sac) | Terrain humide | 3 | 5 |
| Plumes (sac) | Plaine | 4 | 5,8 * |
| Cuivre (barre) | Montagne | 4 | 12 |
| Ardoise (pile) | Montagne | 5 | 4 |
| Plomb (barre) | Montagne | 5 | 10 |
| Marbre (bloc) | Montagne | 6 | 25 |
| Or (pépite) | Montagne | 6 | 120 |
| Lapis-lazuli (pierre) | Montagne | 7 | 90 |
| Émeraude (gemme) | Montagne | 7 | 180 |
| Diamant (gemme) | Montagne | 8 | 350 |

### Matériaux de construction (8)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Planches (planche) | 2 | 2,1 |
| Clous (poignée) | 2 | 3,5 |
| Briques (pile) | 3 | 5 |
| Pierre taillée (bloc) | 3 | 5,3 |
| Chaux (sac) | 3 | 5,8 |
| Tuiles (pile) | 3 | 6 |
| Verre (plaque) | 3 | 10 |
| Marbre poli (dalle) | 6 | 23 |

### Nourriture et boissons (9)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Pain (miche) | 2 | 2 |
| Miel (pot) | 2 | 2,5 |
| Viande (quartier) | 2 | 7,8 |
| Farine (sac) | 2 | 12 |
| Fromage (meule) | 2 | 12 |
| Bière (tonnelet) | 3 | 7,8 |
| Poisson fumé (panier) | 3 | 8,1 |
| Vin (tonnelet) | 4 | 12 |
| Légumes de serre (panier) | 5 | 11 |

### Biens et outils (12)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Bougies (bougie) | 2 | 2,2 |
| Suif (pain) | 2 | 2,2 |
| Poterie (pot) | 2 | 3,5 |
| Cire (pain) | 2 | 5 |
| Tissu (coupon) | 2 | 9 |
| Outils (outil) | 2 | 23 |
| Tapis (mètre carré) | 2 | 27 |
| Vêtements (habit) | 3 | 36 |
| Meubles (meuble) | 3 | 43 |
| Cuir (pièce) | 4 | 11 |
| Livres (livre) | 5 | 123 |
| Bijoux (bijou) | 7 | 290 |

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
| 1 sac de farine | 4 gerbes de blé, ¼ de jour de meunier | Moulin |
| 10 miches de pain | 1 sac de farine, 1 bûche, ½ jour de boulanger | Boulangerie |
| 1 meule de fromage | 3 seaux de lait, ¼ de jour d’éleveur | Laiterie |
| 2 tonnelets de bière | 3 gerbes de blé, 1 bûche, ½ jour de brasseur | Brasserie |
| 2 tonnelets de vin | 4 paniers de fruits, ½ jour de vigneron | Pressoir |
| 2 paniers de poisson fumé | 2 paniers de poisson, 1 bûche, 0,5 sac de sel, ¼ de jour de pêcheur | Fumoir |
| 2 paniers de légumes de serre | 2 lots de graines et plants, 1 panier de charbon, 0,25 plaque de verre, 1 jour de jardinier | Serre |
| 3 seaux de lait | 4 bottes de fourrage, ½ jour d’éleveur | Étable |
| 4 toisons de laine | 9 bottes de fourrage, 1 jour d’éleveur | Bergerie |
| 2 sacs de plumes | 2 gerbes de blé, 2 bottes de fourrage, ½ jour d’éleveur | Basse-cour |
| 1 outil | 1 bûche, 1 barre de fer, 1 panier de charbon, ½ jour de forgeron | Forge |
| 2 coupons de tissu | 2 toisons de laine, ½ jour de tisserand | Tissage |
| 1 habit | 2 coupons de tissu, 1 jour de tailleur | Atelier de couture |
| 2 pièces de cuir | 2 peaux, ½ jour de tanneur | Tannerie |
| 3 m² de tapis | 3 coupons de tissu, 3 toisons de laine, 1 pot de teinture, 2 jours de tisserand | Tissage |
| 1 meuble | 6 planches, 1 poignée de clous, 1,5 jour de menuisier | Menuiserie |
| 4 pots en terre cuite | 2 paniers d’argile, 1 bûche, ½ jour de potier | Poterie |
| 8 bougies | 4 pains de suif, 1 toison de laine, ¼ de jour de cirier | Chandellerie |
| 1 livre | 2 pièces de cuir, 4 jours de copiste | Atelier d’écriture |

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

### Les trois sortes de bijoux
Quand le jeu parle d’un bijou sans préciser, il compte le moins cher.

| Bijou | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bijou au lapis-lazuli | 7 | 1 pépite d’or, 1 pierre de lapis-lazuli, 2 jours d’orfèvre | 290 |
| Bijou à l’émeraude | 7 | 1 pépite d’or, 1 émeraude, 3 jours d’orfèvre | 420 |
| Bijou au diamant | 8 | 1 pépite d’or, 1 diamant, 5 jours d’orfèvre | 670 |

### La serre
Un bâtiment en verre à construire une fois ; ensuite, elle donne des légumes toute l’année.

| Bâtiment | Niv. | Recette | Coût |
|---|---:|---|---:|
| Serre de 20 m² | 5 | 60 plaques de verre, 12 barres de plomb, 40 planches, 8 poignées de clous, 20 blocs de pierre taillée, 6 sacs de chaux, 30 jours de charpentier | 1 514 |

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
| Verrier | 22 |
| Copiste | 25 |
| Orfèvre | 40 |

## Les meubles
Tous les modèles d’un même meuble ont le même coût. Un tapis se paie au mètre carré.

### Lits

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Paillasse | 1 | 12 bottes de paille, 3 bûches, 1,5 jour de paysan | 27 |
| Lit de planches | 2 | 10 planches, 2 poignées de clous, 1 coupon de tissu, 8 bottes de paille, 2,5 jours de menuisier | 86 |
| Lit en bois | 3 | 16 planches, 3 poignées de clous, 4 coupons de tissu, 6 toisons de laine, 1 pot de teinture, 5,5 jours de menuisier | 216 |
| Lit sculpté | 4 | 22 planches, 4 poignées de clous, 8 coupons de tissu, 4 toisons de laine, 6 sacs de plumes, 3 pots de teinture, 11 jours de menuisier | 403 |

### Rangements

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Panier | 1 | 4 fagots d’osier, ½ jour de vannier | 10 |
| Tonneau | 2 | 6 planches, 1 barre de fer, 1,5 jour de menuisier | 48 |
| Coffre | 2 | 6 planches, 2 poignées de clous, 1 barre de fer, 1,5 jour de menuisier | 55 |
| Étagère | 3 | 10 planches, 2 poignées de clous, 3 pots en terre cuite, 2,25 jours de menuisier | 79 |
| Armoire | 4 | 20 planches, 4 poignées de clous, 2 barres de fer, 6 jours de menuisier | 181 |

### Cuisson

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Foyer | 1 | 5 blocs de pierre, 3 bûches, ½ jour de paysan | 21 |
| Âtre en pierre | 2 | 20 blocs de pierre, 6 paniers d’argile, 1 barre de fer, 2,5 jours de maçon | 105 |
| Four à pain | 3 | 14 blocs de pierre, 10 piles de briques, 3 sacs de chaux, 4 jours de maçon | 167 |
| Four double | 4 | 20 blocs de pierre, 20 piles de briques, 6 sacs de chaux, 2 barres de fer, 7 jours de maçon | 317 |

### Tables

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Souche | 1 | 2 bûches, ¼ de jour de bûcheron | 7 |
| Table à tréteaux | 2 | 6 planches, 1 poignée de clous, 1 jour de menuisier | 34 |
| Table en bois | 3 | 10 planches, 2 poignées de clous, 3 jours de menuisier | 82 |
| Table cirée | 4 | 14 planches, 3 poignées de clous, 2 pains de cire, 5,5 jours de menuisier | 149 |

### Sièges

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bûche | 1 | 1 bûche, 0,1 jour de bûcheron | 3,2 |
| Tabouret | 2 | 2 planches, ½ jour de menuisier | 13 |
| Banc | 2 | 4 planches, 1 poignée de clous, ¾ de jour de menuisier | 26 |
| Chaise | 3 | 4 planches, 1 poignée de clous, 2 bottes de paille, 1,25 jour de menuisier | 36 |
| Banc à coussins | 4 | 8 planches, 2 poignées de clous, 3 coupons de tissu, 3 toisons de laine, 1 pot de teinture, 2,25 jours de menuisier | 113 |

### Bureaux

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Tablette | 1 | 2 bûches, ½ jour de paysan | 9 |
| Écritoire | 2 | 4 planches, 1 poignée de clous, 1,25 jour de menuisier | 35 |
| Bureau simple | 3 | 10 planches, 2 poignées de clous, 3,25 jours de menuisier | 87 |
| Comptoir | 4 | 18 planches, 4 poignées de clous, 1 barre de fer, 5 jours de menuisier | 150 |

### Bain

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Seau | 1 | 2 bûches, ½ jour de menuisier | 13 |
| Bassine | 2 | 4 planches, 1 barre de fer, ¾ de jour de menuisier | 30 |
| Baquet | 3 | 10 planches, 2 barres de fer, 1 coupon de tissu, 2 jours de menuisier | 82 |
| Baignoire en bois | 4 | 18 planches, 4 barres de fer, 2 coupons de tissu, 5 jours de menuisier | 178 |

### Lumières

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bougie | 1 | 1 bûche, 1 botte de paille, ¼ de jour de paysan | 5 |
| Torche | 2 | 1 bûche, 1 barre de fer, 1 pain de suif, ¼ de jour de forgeron | 17 |
| Lanterne | 3 | 1 barre de fer, 1 plaque de verre, 1 bougie, ¾ de jour de forgeron | 35 |
| Chandelier | 4 | 2 barres de cuivre, 3 pains de cire, 2 jours de forgeron | 79 |

### Décor

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Plante en pot | 2 | 2 pots en terre cuite, 1 lot de graines et plants, ½ jour de jardinier | 15 |
| Tapis (le m²) | 2 | 1 m² de tapis, 0,1 jour de tisserand | 28 |

## La végétation
Chaque plante posée consomme des graines ou des plants. Les objets marqués « le mètre » se tracent au doigt : leur coût est celui d’un mètre.

### Arbres

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bouleau | 1 | 2 lots de graines et plants, 1 bûche, 1 jour de jardinier | 18 |
| Sapin | 1 | 2 lots de graines et plants, 1 bûche, 1 jour de jardinier | 18 |
| Chêne | 1 | 3 lots de graines et plants, 1 bûche, 1 jour de jardinier | 20 |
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
| Panneau | 1 | 2 bûches, ½ jour de menuisier | 13 |
| Banc de jardin | 1 | 6 bûches, 1 jour de menuisier | 30 |
| Tonneaux et caisses | 1 | 10 bûches, 3 fagots d’osier, 1 botte de paille, 2,5 jours de menuisier | 69 |
| Abreuvoir | 2 | 8 planches, 1 barre de fer, 1,5 jour de menuisier | 52 |
| Puits | 2 | 40 blocs de pierre, 6 planches, 1 barre de fer, 6 jours de maçon | 209 |
| Fanions (le mètre) | 3 | 0,5 coupon de tissu, 0,25 pot de teinture, 0,15 jour de tailleur | 8,7 |
| Enseigne | 3 | 2 planches, 2 barres de fer, 1 jour de forgeron | 40 |
| Étal de marché | 3 | 10 planches, 2 poignées de clous, 4 coupons de tissu, 2 pots de teinture, 2 jours de menuisier | 112 |
| Charrette | 3 | 16 planches, 3 poignées de clous, 4 barres de fer, 6 jours de charpentier | 185 |
| Fontaine | 4 | 30 blocs de pierre taillée, 6 sacs de chaux, 2 barres de cuivre, 15 jours de tailleur de pierre | 519 |
| Statue | 5 | 10 blocs de pierre taillée, 1 sac de chaux, 25 jours de tailleur de pierre | 559 |
| Kiosque | 5 | 40 planches, 10 poignées de clous, 10 blocs de pierre taillée, 20 piles de tuiles, 20 jours de charpentier | 653 |
| Horloge publique | 6 | 20 blocs de pierre taillée, 8 barres de fer, 6 barres de cuivre, 2 plaques de verre, 0,5 pépite d’or, 25 jours de forgeron | 823 |

## Construire une maison

### Murs extérieurs
Au mètre. Le mur se compte plein, même derrière une porte ou une fenêtre.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Torchis | 1 | 3 paniers d’argile, 2 bottes de paille, 2 fagots d’osier, 1 bûche, 0,3 jour de maçon | 16 |
| Murs de bois | 1 | 4 bûches, 1 bloc de pierre, 0,4 jour de charpentier | 17 |
| Colombages et torchis | 2 | 5 bûches, 2 paniers d’argile, 1 botte de paille, 1 fagot d’osier, 0,6 jour de charpentier | 26 |
| Murs de pierre | 3 | 8 blocs de pierre, 2 blocs de pierre taillée, 2 sacs de chaux, 1 jour de maçon | 56 |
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

### Sols
Au mètre carré.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Terre battue | 1 | 0,1 jour de paysan | 1 |
| Plancher de bois | 2 | 4 planches, 0,5 poignée de clous, 0,2 jour de charpentier | 14 |
| Dalles de pierre | 3 | 2,5 blocs de pierre taillée, 0,5 sac de chaux, ¼ de jour de maçon | 21 |
| Brique | 4 | 3 piles de briques, 0,5 sac de chaux, 1 seau de sable, 0,3 jour de maçon | 24 |
| Parquet ciré | 5 | 6 planches, 0,5 poignée de clous, 0,5 pain de cire, 0,7 jour de menuisier | 30 |
| Carreaux | 6 | 2,5 blocs de pierre taillée, 2 piles de briques, 1 sac de chaux, ½ jour de maçon | 38 |
| Damier de pierre | 7 | 3 blocs de pierre taillée, 2 piles d’ardoises, 1 sac de chaux, 1,1 jour de maçon | 50 |
| Carreaux émaillés à motifs | 7 | 2 piles de briques, 1 seau de sable, 0,5 barre de plomb, 0,5 barre de cuivre, 1 panier de charbon, 1 sac de chaux, 1,2 jour de potier | 50 |
| Marbre | 8 | 3 dalles de marbre poli, 1 sac de chaux, 0,8 jour de tailleur de pierre | 89 |
| Mosaïque de lapis-lazuli | 9 | 0,8 pierre de lapis-lazuli, 0,1 pépite d’or, 1 dalle de marbre poli, 1 sac de chaux, 3 jours de tailleur de pierre | 172 |

### Toits
Au mètre carré de maison couverte, charpente comprise.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Chaume | 1 | 6 bottes de paille, 0,5 bûche, 0,2 jour de charpentier | 7,6 |
| Bardeaux de bois | 2 | 4 planches, 0,5 poignée de clous, 0,2 jour de charpentier | 14 |
| Tuiles plates brunes | 3 | 1,5 pile de tuiles, 1,5 bûche, ¼ de jour de charpentier | 17 |
| Lauzes | 3 | 5 blocs de pierre, 2 bûches, 0,3 jour de charpentier | 19 |
| Tuiles rouges | 4 | 2,5 piles de tuiles, 1 bûche, 0,25 poignée de clous, ¼ de jour de charpentier | 22 |
| Ardoise | 5 | 3 piles d’ardoises, 2 planches, 1 poignée de clous, 0,45 jour de charpentier | 28 |
| Tuiles vernissées | 6 | 3 piles de tuiles, 1,5 bûche, 0,5 barre de plomb, 0,25 barre de cuivre, ½ jour de charpentier | 38 |
| Plomb | 7 | 3 barres de plomb, 3 planches, 0,5 poignée de clous, 0,8 jour de forgeron | 54 |
| Cuivre vert-de-gris | 8 | 4 barres de cuivre, 4 planches, 0,5 poignée de clous, 1 jour de forgeron | 78 |
| Ardoise et or | 9 | 4 piles d’ardoises, 0,5 pépite d’or, 1 barre de cuivre, 3 planches, 1 poignée de clous, 2 jours de charpentier | 134 |

### Portes
À la pièce : un prix fixe par modèle, quelle que soit la largeur. Sans modèle choisi, on compte : porte de planches.

| Modèle | Niv. | Recette | Coût |
|---|---:|---|---:|
| Porte de planches | 1 | 4 bûches, ¾ de jour de menuisier | 22 |
| Porte cloutée | 2 | 6 planches, 2 poignées de clous, 1 barre de fer, 1 jour de menuisier | 46 |
| Porte de chêne | 4 | 10 planches, 2 poignées de clous, 2 barres de fer, 2 blocs de pierre taillée, 2,5 jours de menuisier | 100 |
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
| Fenêtre à croisillons | 2 | 60 |
| **Maison vide** |  | **563** |
| Ses meubles | 5 | 67 |
| **Maison meublée** |  | **630** |

**À livrer sur le chantier** (maison vide) : 86 bûches, 18 blocs de pierre, 120 bottes de paille, 6 planches, 2 plaques de verre.

**Si on la démolit** : 150 pièces de matériaux récupérés.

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
| Fenêtre à croisillons | 3 | 90 |
| **Maison vide** |  | **945** |
| Ses meubles | 8 | 359 |
| **Maison meublée** |  | **1 304** |

**À livrer sur le chantier** (maison vide) : 128 bûches, 24 blocs de pierre, 45 planches, 5 poignées de clous, 174 bottes de paille, 3 plaques de verre.

**Si on la démolit** : 266 pièces de matériaux récupérés.

### Maison d’artisan en L
Niveau 3, 53 m², chantier de 34 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de pierre | 32,2 m | 1 811 |
| Murs de pierre, entre pièces | 8,5 m | 232 |
| Sol : plancher de bois | 40 m² | 554 |
| Sol : dalles de pierre | 13 m² | 269 |
| Toit : tuiles rouges | 53 m² | 1 186 |
| Porte de planches | 3 | 65 |
| Fenêtre à croisillons | 5 | 149 |
| **Maison vide** |  | **4 266** |
| Ses meubles | 18 | 1 214 |
| **Maison meublée** |  | **5 479** |

**À livrer sur le chantier** (maison vide) : 258 blocs de pierre, 97 blocs de pierre taillée, 80 sacs de chaux, 82 bûches, 209 planches, 34 poignées de clous, 133 piles de tuiles, 5 plaques de verre.

**Si on la démolit** : 1 530 pièces de matériaux récupérés.

### Petite tour octogonale
Niveau 4, 19 m², chantier de 16 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de pierre | 15,9 m | 894 |
| Sol : dalles de pierre | 19,1 m² | 396 |
| Toit : ardoise | 19,1 m² | 532 |
| Porte de planches | 1 | 22 |
| Fenêtre à croisillons | 2 | 60 |
| **Maison vide** |  | **1 904** |
| Ses meubles | 5 | 317 |
| **Maison meublée** |  | **2 221** |

**À livrer sur le chantier** (maison vide) : 128 blocs de pierre, 80 blocs de pierre taillée, 42 sacs de chaux, 58 piles d’ardoises, 45 planches, 20 poignées de clous, 4 bûches, 2 plaques de verre.

**Si on la démolit** : 668 pièces de matériaux récupérés.

**Et sans verre ?** Ces plans ont encore des fenêtres à croisillons, même chez le paysan. Avec des volets de bois, la chaumière d’une pièce coûterait 526 pièces au lieu de 563.

## Ce qui reste à décider

1. **Les tout premiers matériaux.** Tu avais prévu quatre ressources au départ : bois, pierre, blé et légumes. Le mur de torchis, le panier et le jardin sont aussi au niveau 1 : j’ai donc débloqué dès le départ la paille, l’argile, l’osier, et les graines et plants. Est-ce que cela te va ?
2. **Le prix de la serre.** Elle coûte 1 514 pièces pour 20 m², et ses légumes 11 pièces le panier, contre 3 pour ceux des champs. Est-ce la bonne échelle ?
3. **Le luxe.** Un mètre de mur de marbre coûte 332 pièces, soit 19 fois un mur de bois. Veux-tu garder cet écart entre le paysan et le roi, ou l’agrandir ?
