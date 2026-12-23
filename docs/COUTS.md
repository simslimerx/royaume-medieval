# Combien ça coûte ?

> **Tous ces nombres sont des propositions à valider.** Ils se règlent dans trois fichiers de données : `ressources.ts`, `metiers.ts` et `recettes.ts` (dossier `src/donnees`). Ce tableau se refait tout seul avec la commande `npm run couts`.

**La règle** : le coût d’une chose, ce sont ses matériaux plus les jours de travail payés à l’artisan. Aucun prix n’est écrit à la main : si le bois devient rare, tout ce qui est en bois coûte plus cher.

**Pour s’y retrouver** : un paysan gagne **10 pièces par jour**. Les coûts sont en pièces, arrondis (un total peut donc sembler décalé d’une pièce) ; « Niv. » est le niveau de richesse, de 1 (Paysan) à 9 (Royal).

## Quelques repères
En jours de salaire d’un paysan, s’il ne dépensait rien d’autre :

| Achat | Coût | Travail d’un paysan |
|---|---:|---:|
| Une miche de pain | 2 | moins d’un jour |
| Paillasse | 28 | 3 jours |
| Coffre | 55 | 5 jours |
| Table en bois | 82 | 8 jours |
| Lit en bois | 219 | 22 jours |
| Lit sculpté | 371 | 37 jours |
| Planter un chêne | 20 | 2 jours |
| Clôture de piquets, 20 m | 114 | 11 jours |
| Chaumière d’une pièce | 551 | 55 jours |
| Chaumière de deux pièces | 927 | environ 3 mois |
| Maison d’artisan en L | 4 024 | environ 13 mois |
| Petite tour octogonale | 1 899 | environ 6 mois |
| Un bijou | 420 | 42 jours |

## Les 46 ressources
La valeur est celle d’**une** unité : une bûche, un sac, une planche…

### Ressources primaires (21)

Ce sont les seules valeurs choisies à la main : elles représentent le travail de récolte.

| Ressource | Vient de | Niv. | Valeur |
|---|---|---:|---:|
| Bois (bûche) | Forêt | 1 | 2 |
| Pierre (bloc) | Montagne | 1 | 2 |
| Blé (gerbe) | Plaine | 1 | 2 |
| Légumes (panier) | Plaine | 1 | 3 |
| Argile (panier) | Rive et côte | 2 | 2 |
| Charbon (panier) | Montagne | 2 | 3 |
| Lait (seau) | Plaine | 2 | 3 |
| Fruits (panier) | Coteau | 2 | 4 |
| Laine (toison) | Plaine | 2 | 5 |
| Poisson (panier) | Rive et côte | 2 | 5 |
| Fer (barre) | Montagne | 2 | 8 |
| Peaux (peau) | Plaine | 2 | 8 |
| Sable (seau) | Rive et côte | 3 | 1 |
| Riz (sac) | Terrain humide | 3 | 5 |
| Cuivre (barre) | Montagne | 4 | 12 |
| Légumes de serre (panier) | Plaine | 5 | 10 |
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

### Nourriture et boissons (7)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Pain (miche) | 2 | 2 |
| Viande (quartier) | 2 | 8,8 |
| Farine (sac) | 2 | 12 |
| Fromage (meule) | 2 | 12 |
| Poisson fumé (panier) | 3 | 7,4 |
| Bière (tonnelet) | 3 | 7,8 |
| Vin (tonnelet) | 4 | 12 |

### Biens et outils (10)

| Ressource | Niv. | Valeur |
|---|---:|---:|
| Bougies (bougie) | 2 | 2,2 |
| Poterie (pot) | 2 | 3,5 |
| Tissu (coupon) | 2 | 9 |
| Outils (outil) | 2 | 23 |
| Tapis (tapis) | 2 | 60 |
| Vêtements (habit) | 3 | 36 |
| Meubles (meuble) | 3 | 43 |
| Cuir (pièce) | 4 | 12 |
| Livres (livre) | 5 | 123 |
| Bijoux (bijou) | 7 | 420 |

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
| 2 quartiers de viande | 3 gerbes de blé, 2 paniers de légumes, ½ jour d’éleveur | Boucherie |
| 2 paniers de poisson fumé | 2 paniers de poisson, 1 bûche, ¼ de jour de pêcheur | Fumoir |
| 1 outil | 1 bûche, 1 barre de fer, 1 panier de charbon, ½ jour de forgeron | Forge |
| 2 coupons de tissu | 2 toisons de laine, ½ jour de tisserand | Tissage |
| 1 habit | 2 coupons de tissu, 1 jour de tailleur | Atelier de couture |
| 2 pièces de cuir | 2 peaux, ½ jour de tanneur | Tannerie |
| 1 tapis tissé | 2 coupons de tissu, 2 toisons de laine, 2 jours de tisserand | Tissage |
| 1 meuble | 6 planches, 1 poignée de clous, 1,5 jour de menuisier | Menuiserie |
| 4 pots en terre cuite | 2 paniers d’argile, 1 bûche, ½ jour de potier | Poterie |
| 8 bougies | 1 quartier de viande, 1 toison de laine, ¼ de jour de cirier | Chandellerie |
| 1 livre | 2 pièces de cuir, 4 jours de copiste | Atelier d’écriture |
| 1 bijou | 1 pépite d’or, 1 émeraude, 3 jours d’orfèvre | Orfèvrerie |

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
Tous les modèles d’un même meuble ont le même coût.

### Lits

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Paillasse | 1 | 6 gerbes de blé, 3 bûches, 1 jour de paysan | 28 |
| Lit de planches | 2 | 10 planches, 2 poignées de clous, 1 coupon de tissu, 4 gerbes de blé, 2,5 jours de menuisier | 90 |
| Lit en bois | 3 | 16 planches, 3 poignées de clous, 4 coupons de tissu, 6 toisons de laine, 6 jours de menuisier | 219 |
| Lit sculpté | 4 | 22 planches, 4 poignées de clous, 8 coupons de tissu, 8 toisons de laine, 11 jours de menuisier | 371 |

### Rangements

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Panier | 1 | 3 bûches, ½ jour de vannier | 12 |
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
| Table cirée | 4 | 14 planches, 3 poignées de clous, 4 bougies, 5,5 jours de menuisier | 148 |

### Sièges

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bûche | 1 | 1 bûche, 0,1 jour de bûcheron | 3,2 |
| Tabouret | 2 | 2 planches, ½ jour de menuisier | 13 |
| Banc | 2 | 4 planches, 1 poignée de clous, ¾ de jour de menuisier | 26 |
| Chaise | 3 | 4 planches, 1 poignée de clous, 2 gerbes de blé, 1,25 jour de menuisier | 39 |
| Banc à coussins | 4 | 8 planches, 2 poignées de clous, 3 coupons de tissu, 3 toisons de laine, 2,25 jours de menuisier | 107 |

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
| Bougie | 1 | 1 bûche, 1 gerbe de blé, ¼ de jour de paysan | 6,5 |
| Torche | 2 | 1 bûche, 1 barre de fer, ¼ de jour de forgeron | 15 |
| Lanterne | 3 | 1 barre de fer, 1 plaque de verre, 1 bougie, ¾ de jour de forgeron | 35 |
| Chandelier | 4 | 2 barres de cuivre, 6 bougies, 2 jours de forgeron | 77 |

### Décor

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Plante en pot | 2 | 2 pots en terre cuite, ½ jour de jardinier | 13 |
| Tapis | 2 | 1 tapis tissé, ¼ de jour de tisserand | 64 |

## L’extérieur
Les objets marqués « le mètre » se tracent au doigt : leur coût est celui d’un mètre. Pour les plantes, le temps du jardinier comprend celui passé à élever le jeune plant.

### Lumières

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Torche de jardin | 1 | 2 bûches, 1 gerbe de blé, ¼ de jour de paysan | 8,5 |
| Lanterne de jardin | 2 | 3 blocs de pierre, 1 barre de fer, 1 bougie, ¾ de jour de forgeron | 31 |
| Brasero | 2 | 3 barres de fer, 2 paniers de charbon, 1 jour de forgeron | 50 |
| Lanterne murale | 3 | 1 barre de fer, 1 plaque de verre, 1 bougie, 0,9 jour de forgeron | 38 |
| Lampadaire | 3 | 3 bûches, 1 barre de fer, 1 plaque de verre, 1 bougie, 1 jour de forgeron | 46 |
| Guirlande de lanternes (le mètre) | 4 | 0,5 barre de fer, 0,5 plaque de verre, 1 bougie, ¼ de jour de forgeron | 16 |

### Arbres

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Bouleau | 1 | jeune bouleau, 1 bûche, 1,25 jour de jardinier | 17 |
| Sapin | 1 | jeune sapin, 1 bûche, 1,25 jour de jardinier | 17 |
| Chêne | 1 | jeune chêne, 1 bûche, 1,5 jour de jardinier | 20 |
| Saule | 2 | jeune saule, 1 bûche, 1,75 jour de jardinier | 23 |
| Pommier | 2 | jeune pommier, 1 bûche, 2,25 jours de jardinier | 29 |
| Cerisier | 3 | jeune cerisier, 1 bûche, 2,75 jours de jardinier | 35 |
| Olivier | 3 | jeune olivier, 1 bûche, 4 jours de jardinier | 50 |
| Arbre bleu | 4 | jeune arbre bleu, 1 bûche, 5 jours de jardinier | 62 |

### Végétation

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Herbes hautes | 1 | graines d’herbe, 0,2 jour de jardinier | 2,4 |
| Fougère | 1 | jeune fougère, ¼ de jour de jardinier | 3 |
| Roseaux | 1 | plants de roseaux, ¼ de jour de jardinier | 3 |
| Buisson | 1 | jeune buisson, ½ jour de jardinier | 6 |
| Rocher | 1 | 4 blocs de pierre, ½ jour de carrier | 15 |
| Potager | 2 | graines potagères, 1 panier de légumes, 2 bûches, 1 jour de jardinier | 19 |
| Bac de fleurs | 2 | plants fleuris, 4 planches, 1 poignée de clous, ¾ de jour de jardinier | 21 |
| Rang de vigne (le mètre) | 3 | plants de vigne, 1 bûche, ½ jour de jardinier | 8 |

### Fleurs

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Marguerites | 1 | graines de marguerites, 0,3 jour de jardinier | 3,6 |
| Coquelicots | 1 | graines de coquelicots, 0,3 jour de jardinier | 3,6 |
| Tournesols | 2 | graines de tournesols, ½ jour de jardinier | 6 |
| Bordure de fleurs (le mètre) | 2 | plants fleuris, 1 bloc de pierre, 0,4 jour de jardinier | 6,8 |
| Lavande | 2 | plants de lavande, 0,6 jour de jardinier | 7,2 |
| Tulipes | 2 | bulbes de tulipes, 0,9 jour de jardinier | 11 |
| Massif de fleurs | 2 | graines de fleurs, 3 blocs de pierre, ¾ de jour de jardinier | 15 |
| Roses | 2 | plants de rosiers, 1,25 jour de jardinier | 15 |

### Clôtures

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Clôture de piquets (le mètre) | 1 | 1,5 bûche, 0,15 jour de charpentier | 5,7 |
| Clôture tressée (le mètre) | 1 | 2 bûches, ¼ de jour de vannier | 7 |
| Palissade (le mètre) | 1 | 4 bûches, 0,3 jour de charpentier | 13 |
| Haie (le mètre) | 2 | plants de haie, ½ jour de jardinier | 6 |
| Muret de pierre (le mètre) | 2 | 5 blocs de pierre, 0,35 jour de maçon | 16 |
| Grille en fer forgé (le mètre) | 5 | 4 barres de fer, 2 paniers de charbon, 2 blocs de pierre taillée, ¾ de jour de forgeron | 64 |

### Mobilier de rue et de jardin

| Objet | Niv. | Recette | Coût |
|---|---:|---|---:|
| Panneau | 1 | 2 bûches, ½ jour de menuisier | 13 |
| Banc de jardin | 1 | 6 bûches, 1 jour de menuisier | 30 |
| Tonneaux et caisses | 1 | 12 bûches, 2,5 jours de menuisier | 69 |
| Abreuvoir | 2 | 8 planches, 1 barre de fer, 1,5 jour de menuisier | 52 |
| Puits | 2 | 40 blocs de pierre, 6 planches, 1 barre de fer, 6 jours de maçon | 209 |
| Fanions (le mètre) | 3 | 0,5 coupon de tissu, 0,15 jour de tailleur | 7,2 |
| Enseigne | 3 | 2 planches, 2 barres de fer, 1 jour de forgeron | 40 |
| Étal de marché | 3 | 10 planches, 2 poignées de clous, 4 coupons de tissu, 2 jours de menuisier | 100 |
| Charrette | 3 | 16 planches, 3 poignées de clous, 4 barres de fer, 6 jours de charpentier | 185 |
| Fontaine | 4 | 30 blocs de pierre taillée, 6 sacs de chaux, 2 barres de cuivre, 15 jours de tailleur de pierre | 519 |
| Statue | 5 | 10 blocs de pierre taillée, 1 sac de chaux, 25 jours de tailleur de pierre | 559 |
| Kiosque | 5 | 40 planches, 10 poignées de clous, 10 blocs de pierre taillée, 20 piles de tuiles, 20 jours de charpentier | 653 |
| Horloge publique | 6 | 20 blocs de pierre taillée, 8 barres de fer, 6 barres de cuivre, 2 plaques de verre, 25 jours de forgeron | 763 |

## Construire une maison

### Murs
Au mètre. Un mur entre deux pièces est plus mince, et ne se paie qu’une fois.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Murs de bois, dehors | 1 | 4 bûches, 1 bloc de pierre, 0,4 jour de charpentier | 17 |
| Murs de bois, entre deux pièces | 1 | 3 bûches, 0,3 jour de charpentier | 11 |
| Murs de pierre, dehors | 3 | 8 blocs de pierre, 2 blocs de pierre taillée, 2 sacs de chaux, 1 jour de maçon | 56 |
| Murs de pierre, entre deux pièces | 3 | 2 bûches, 4 planches, 1 sac de chaux, ½ jour de charpentier | 27 |

### Sols
Au mètre carré.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Terre battue | 1 | 0,1 jour de paysan | 1 |
| Plancher de bois | 2 | 4 planches, 0,5 poignée de clous, 0,2 jour de charpentier | 14 |
| Dalles de pierre | 3 | 2,5 blocs de pierre taillée, 0,5 sac de chaux, ¼ de jour de maçon | 21 |
| Brique | 3 | 2 piles de briques, 0,5 sac de chaux, 1 seau de sable, 0,3 jour de maçon | 19 |
| Carreaux | 4 | 2 blocs de pierre taillée, 1,5 pile de briques, 1 sac de chaux, 0,4 jour de maçon | 31 |

### Toits
Au mètre carré de maison couverte, charpente comprise.

| Matériau | Niv. | Recette | Coût |
|---|---:|---|---:|
| Chaume | 1 | 2 gerbes de blé, 0,5 bûche, 0,15 jour de charpentier | 7,7 |
| Bardeaux de bois | 2 | 4 planches, 0,5 poignée de clous, 0,2 jour de charpentier | 14 |
| Tuiles rouges | 3 | 2 piles de tuiles, 1 bûche, 0,25 poignée de clous, 0,2 jour de charpentier | 18 |
| Ardoise | 4 | 3 blocs de pierre taillée, 2 planches, 0,5 poignée de clous, 0,35 jour de charpentier | 28 |

### Portes et fenêtres
À la pièce.

| Ouverture | Recette | Coût |
|---|---|---:|
| Porte | 4 bûches, ¾ de jour de menuisier | 22 |
| Fenêtre | 2 bûches, 1 plaque de verre, ½ jour de menuisier | 23 |

## Devis des maisons toutes faites
Durées avec 2 ouvriers : plus d’ouvriers vont plus vite, pour le même coût. Démolir rend 50 % des matériaux.

### Chaumière d’une pièce
Niveau 1, 20 m², chantier de 7 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de bois | 18 m | 310 |
| Sol : terre battue | 20 m² | 20 |
| Toit : chaume | 20 m² | 154 |
| Porte | 1 | 22 |
| Fenêtres | 2 | 46 |
| **Maison vide** |  | **551** |
| Ses meubles | 5 | 70 |
| **Maison meublée** |  | **621** |

**À livrer sur le chantier** (maison vide) : 90 bûches, 18 blocs de pierre, 40 gerbes de blé, 2 plaques de verre.

**Si on la démolit** : 158 pièces de matériaux récupérés.

### Chaumière de deux pièces
Niveau 2, 29 m², chantier de 11 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de bois | 24 m | 413 |
| Murs de bois, entre pièces | 3 m | 34 |
| Sol : terre battue | 20 m² | 20 |
| Sol : plancher de bois | 9 m² | 125 |
| Toit : chaume | 29 m² | 223 |
| Portes | 2 | 43 |
| Fenêtres | 3 | 69 |
| **Maison vide** |  | **927** |
| Ses meubles | 8 | 386 |
| **Maison meublée** |  | **1 313** |

**À livrer sur le chantier** (maison vide) : 134 bûches, 24 blocs de pierre, 36 planches, 5 poignées de clous, 58 gerbes de blé, 3 plaques de verre.

**Si on la démolit** : 277 pièces de matériaux récupérés.

### Maison d’artisan en L
Niveau 3, 53 m², chantier de 32 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de pierre | 32,2 m | 1 811 |
| Murs de pierre, entre pièces | 8,5 m | 232 |
| Sol : plancher de bois | 40 m² | 554 |
| Sol : dalles de pierre | 13 m² | 269 |
| Toit : tuiles rouges | 53 m² | 979 |
| Portes | 3 | 65 |
| Fenêtres | 5 | 115 |
| **Maison vide** |  | **4 024** |
| Ses meubles | 18 | 1 133 |
| **Maison meublée** |  | **5 158** |

**À livrer sur le chantier** (maison vide) : 258 blocs de pierre, 97 blocs de pierre taillée, 80 sacs de chaux, 92 bûches, 194 planches, 34 poignées de clous, 106 piles de tuiles, 5 plaques de verre.

**Si on la démolit** : 1 444 pièces de matériaux récupérés.

### Petite tour octogonale
Niveau 4, 19 m², chantier de 15 jours.

| Poste | Quantité | Coût |
|---|---:|---:|
| Murs de pierre | 15,9 m | 894 |
| Sol : dalles de pierre | 19,1 m² | 396 |
| Toit : ardoise | 19,1 m² | 541 |
| Porte | 1 | 22 |
| Fenêtres | 2 | 46 |
| **Maison vide** |  | **1 899** |
| Ses meubles | 5 | 299 |
| **Maison meublée** |  | **2 198** |

**À livrer sur le chantier** (maison vide) : 128 blocs de pierre, 138 blocs de pierre taillée, 42 sacs de chaux, 39 planches, 10 poignées de clous, 8 bûches, 2 plaques de verre.

**Si on la démolit** : 687 pièces de matériaux récupérés.
