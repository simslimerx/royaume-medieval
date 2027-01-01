# Construire refait : rien n'est perdu

À gauche, ce que faisaient les quatre onglets (Bâtir, Meubler, Jardin, Terrain). À droite, où cela se trouve maintenant, et l'essai qui le joue.
Les essais sont dans `tests/interface/` ; « écran » veut dire une vue de `scripts/essai-jeu.mjs`, jouée au doigt et à la souris dans le vrai jeu.

## Ouvrir et chercher

| Avant | Maintenant | Joué par |
| --- | --- | --- |
| Quatre onglets en bas | Un tiroir, une rangée de 17 sections ; une section vide ne se montre pas | `contenus`, `chercher` (« toutes les sections, et rien d'autre »), écran `chercher` |
| La loupe de chaque onglet | Une seule loupe, à droite de « À faire », pour tout Construire | `chercher`, écran `chercher` |
| La loupe trouve entrepôt, transporteur, chasse, brouette | Pareil | `chercher` |
| « Terminer » rend le tiroir où l'on était | Pareil ; la dernière section se rouvre aussi | `decisions`, `barre-unique` |
| Tirer une carte du tiroir vers la terre | Tirer une case vers la terre | `session` (« glisser depuis le tiroir »), écran `partie` |
| Le temps s'arrête dans Bâtir, le bouton le relance | Le temps s'arrête dans « Maison », le bouton le relance | `decisions`, `barre-unique` |
| Les toits s'ouvrent dans Bâtir et Meubler | Dans « Maison » et les six sections de meubles | `regarder` |
| Annuler et Refaire, en haut | Pareil, un pas à la fois. En plus, « Effacer le tracé » en bas défait tout l'ouvrage | `murs`, `barre-unique`, `construire` |

## Bâtir

| Avant | Maintenant | Joué par |
| --- | --- | --- |
| Mur : tracer coin par coin, ou d'un glissement | Maison, Mur, « Tracer » | `murs`, écran `murs` |
| Matériau du mur, mur plein, muret, poteaux, aimant | Dans la liste des murs, au-dessus de « Tracer » | `murs`, `retouches`, écran `murs` |
| « Ajouter une porte ici ? », Plus tard | Pareil | `murs` |
| Le choix du sol quand le bois manque | Pareil, dans le bandeau du haut | `bandeau-devis` |
| Sol : peindre, gommer, remplir, largeur, point par point | Maison, Sol, « Peindre » ; Gomme, Remplir et la largeur dans la barre | `chemins`, écran `sols` |
| Changer le sol d'une pièce | Toucher la pièce, « Sol » | `boutons`, écran `batir` |
| Porte, Fenêtre, Passage à poser | Maison, Porte ou Fenêtre ; ou toucher le mur, puis « Porte », « Fenêtre », « Passage » | `retouches`, écran `batir` |
| Glisser une porte, l'élargir par ses ronds | Pareil ; le petit menu ne couvre jamais les ronds | `retouches`, écran `murs` |
| Modèle de porte, Sans porte, Remettre la porte, Barrer (Atelier) | Dans le petit menu : « Modèle », « Sans porte », « Une porte », « Barrer » | `retouches`, `boutons` |
| Plans tout faits, mes plans, les effacer | Maison, Maison : la même liste, la corbeille sur les miens | `chercher`, écran `partie` et `chantier` |
| Garder le plan | Toucher la maison, « Plan » | `retouches` |
| La maison de la caravane | Maison, Maison, en tête ; et le bouton des Débuts | écran `caravane` |
| Murs, Toit de la maison | « Murs » (la pièce ou toute la maison), « Toit » | `boutons`, écran `batir` |
| Tirer un coin ou un mur | Toucher la maison, « Agrandir » ; ou toucher le mur et le tirer | `retouches`, `session` |
| Portes et volets (quand les ouvrir) | « Volets » | écran `partie` |
| Déplacer et Tourner une maison pas encore bâtie | « Déplacer », avec « Tourner » dans la barre | `session`, `retouches` |
| Rebâtir la même ailleurs | « Copier » | `retouches` |
| Démolir, et ce qui revient | « Démolir » : bâtie, une question « Oui » d'abord ; tracée ou en chantier, tout de suite | `boutons`, écran `chantier` |
| Un mur : Plier, Matériau, muret, poteaux, tous ces murs, démolir | Le petit menu du mur : « Plier », « Matière », « Muret », « Poteaux », « Tous », « Démolir » (bâti : « Oui » d'abord) | `retouches`, `boutons` |
| Un coin : Mur d'ici | Le petit menu du coin | `retouches` |
| Un sol ou un pont touché : Matière, Enlever | « Continuer », « Enlever » | `boutons` |
| Pont : peindre un sol d'une rive à l'autre | Pareil ; et Terrain, Pont, d'une rive à l'autre avec sa largeur | `pont`, `construire` |

## Meubler et Jardin

| Avant | Maintenant | Joué par |
| --- | --- | --- |
| Six rubriques de meubles | Sept sections : Dormir, Manger, Ranger (avec Dépôts et Réserves), Cuisiner, Décorer, Animaux (basse-cour, abreuvoir, ruche, râtelier à foin, familiers), et Établis (les bureaux, le soufflet, ce qui se fabrique dans une pièce : rouet, enclume, métiers…) | `contenus` |
| Sept rubriques du dehors | La Hutte dans Maison ; Ateliers (avec Sciage et Fumoir), Champs (avec la Serre et la Vigne), Arbres, Fleurs, Clôtures, Village ; chaque objet une fois et une seule | `contenus` |
| Une carte par sorte, ses versions dans un petit menu | Une case par sorte, ses modèles dans une liste | écran `batir` |
| Possible, ce qui manque, « Caravane : 1 », « Déjà à toi » | À droite de chaque ligne | écran `batir`, `caravane` |
| Le prix et le temps ; ce qui manque à un chantier touché | Sous la liste, pour le modèle choisi ; puis au-dessus de la barre | écran `chantier` |
| Le petit « i » | Au bout de chaque ligne, et dans le petit menu de la chose posée | `menu-meuble`, écran `batir`, `chercher` |
| Un dessin qui varie, ou un dessin choisi | Les dessins à côté du nom ; « Varié » pour le dehors | `decisions` |
| Poser plusieurs fois de suite, puis Terminer | Pareil : après le premier « Bâtir », un toucher par pose, puis « Terminer », qui rend la liste d'où l'on vient | `decisions`, `construire` |
| Tirer une chose posée | Pareil, ou « Déplacer » | `menu-meuble`, `session` |
| Tourner : bouton, poignée, deux doigts, molette | « Tourner » dans la barre de « Déplacer » ; poignée, doigts et molette pareils | `session`, `retours`, `clavier` |
| Remplacer un meuble, garder l'ancien | « Modèle » | `menu-meuble` |
| Améliorer, avec son prix | « Améliorer » | `menu-meuble` |
| Couleur et taille d'un tapis | « Couleur » ; ses coins se tirent | `session` |
| Dupliquer (la copie était commandée tout de suite) | « Copier » : la copie se montre, « Bâtir » la commande | `session`, `construire`, écran `chantier` |
| Enlever | « Enlever », en dernier | `boutons` |
| Clôtures et haies : coins, courbe au doigt | Pareil | `retouches`, écran `murs` |
| Un portail, sa largeur, son modèle, quand l'ouvrir | « Portail » ; puis « Largeur », « Modèle », « Ouverture » | `chemins`, écran `elevage` |
| Écrire sur une pancarte | « Écrire » | écran `partie` |
| Déplacer ou enlever la caravane | Pareil | `boutons` |

## Terrain

| Avant | Maintenant | Joué par |
| --- | --- | --- |
| Agrandir, Rendre | Zones, Mon terrain | `carte`, écran `carte`, `batir` |
| « Acheter ce terrain ? » à partir de 100 pièces | Pareil : la même question, « Oui » | `carte` et les essais du terrain, écran `batir` |
| Zone commune | Zones, Zone commune | écran `impots` |
| Défricher | Terrain, Défricher ; ou toucher un buisson, « Couper » | `carte`, `recolte` |
| Champ, choisir la culture | Champs, Champ : une ligne par culture | `cultures`, écran `champ`, `cultures` |
| Pré à foin | Dans la même liste, si l'élevage est là | écran `elevage` |
| Creuser, Combler, acheter ce qui manque pour creuser | Terrain, Creuser ou Combler ; « Acheter » dans la barre | `terre-betes-roche`, écran `terre` |
| Mine, Carrière, Demeure creusée, l'étage de la galerie | Terrain, sur un pays qui a sa montagne | `terre-betes-roche`, `etages`, écran `terre`, `etages` |
| Largeur du pinceau, gomme, Valider | Dans la barre ; le bouton rouge dit ce qu'il fait | `terre-betes-roche`, `carte` |
| Un champ touché : le continuer, l'enlever après une question | « Continuer », « Enlever » avec « Oui » | `boutons` |
| Un arbre, un rocher, un buisson sauvage touché | « Couper » ou « Casser » | `carte`, `boutons` |

## Les productions du chapitre 6

Écrites pour l'ancien Construire, elles ont leur place dans le tiroir unique. Chacune se montre trois niveaux avant le sien, avec son prix sous la liste.
Joué par `productions`, `productions-fiches`, `conservation` et l'écran `productions`.

| Chose | Où | Niveau (se montre dès) |
| --- | --- | --- |
| Rang de vigne | Champs, Vigne, « Tracer » : au mètre, deux plants et une bûche | 17 (14) |
| Petite et grande serre | Champs, Serre | 17 et 24 (14 et 21) |
| Four de verrier | Ateliers, Fours | 9 (6) |
| Pressoir | Ateliers, Pressoir | 17 (14) |
| Table de couture, pupitre de copiste, établi d'orfèvre | Établis, chacun sa case | 10, 15, 10 (7, 12, 7) |
| Tapis noué, de haute laine, d'apparat | Décorer, Tapis | 14, 18, 23 |
| Bibliothèque | Ranger, Armoire | 16 (13) |
| Coffret aux étoiles, arbre aux oiseaux, œuf au nid, couronne de fête | Décorer, Objets | 22, 25, 28, 30 |
| Fenêtres : « Vitrée » ou « Sans vitre », sous la liste | Maison, Fenêtre ; ou la fenêtre, « Modèle » | croisillons toujours, les autres 20 à 24 |
| Riz | Champs, Champ | une ligne parmi les douze cultures |

Tant qu'il y a moins de dix-huit mètres de vigne en tout (dix-neuf sans vigneron parmi ses gens), la ligne du prix ajoute « Pour presser : 18 m au moins, 19 m si tu vendanges seul » ; « Bâtir » reste permis.

La vigne est un tracé comme un autre : rien n'est commandé avant « Bâtir ». Un rang déjà planté ne se déplace pas ; « Arracher » demande « Oui ». Retracé dans les six heures, il est encore en terre et ne coûte rien, et la
ligne du prix le dit. Arraché pour de bon, Refaire le rend en tracé, avec son prix : il ne se replante, et ne se paie, qu'à « Bâtir ».

## Autour

| Avant | Maintenant | Joué par |
| --- | --- | --- |
| Royaume ouvre le bon onglet | Royaume ouvre la section, la liste, et la ligne conseillée | `construire`, écran `alertes` |
| Les touches B, M, J, T et les chiffres | Les chiffres mènent aux familles de sections ; P, F, X et les autres pareils ; Entrée presse le bouton rouge de la liste | `clavier`, écran `ordinateur` |
| L'Aide | Les mêmes gestes, aux nouveaux endroits | les essais de l'Aide |

## Ce qui est nouveau

« À faire » en tête du tiroir, « Récents » (huit), la pose qui se montre avant « Bâtir », « Effacer le tracé », qui défait tout l'ouvrage, le pont tiré d'une
rive à l'autre, le prix qui grandit pendant qu'on trace.

## Ce qui a changé de façon voulue

- La première pose se montre avant d'être commandée par « Bâtir » ; les suivantes se posent d'un toucher, comme avant.
- En bas, « Effacer le tracé » (ou « Retour » quand rien n'est tracé) ; « Annuler », en haut, ne reprend que le dernier geste.
- Le retour du téléphone et Échap font comme le bouton de gauche, en bas : le tracé en cours s'efface d'un seul geste, et Refaire le rend. Avant, les murs déjà tracés restaient.
- Toucher un collet passe en Agir et ouvre son menu, du premier coup (`reperes`, écran `collets`).
- Toucher l'herbe referme le petit menu ouvert ; sans rien d'ouvert ni en main, ramène en Agir.
- Pendant qu'on tient une chose, on n'en change plus la matière sur place : Terminer ou Retour rend la liste.

## Retrouvé en vérifiant

Ces points manquaient ou se comportaient mal dans une étape du travail ; ils sont rétablis.

- Toucher un chantier dit encore ce qui lui manque et le temps qu'il reste (`construire`, écran `chantier`).
- L'alerte du feu mène à la maison où poser le foyer (écran `foyer`).
- Le petit menu qui paraît sous le doigt ne prend pas le toucher qui l'a ouvert (écran `elevage`, en téléphone couché).

## Un tracé, avant « Bâtir »

Rien de ce qui est tracé n'est dans la partie : ni chantier, ni livraison, ni paiement, ni sauvegarde.

| Pendant qu'un tracé attend | Ce qui se passe | Essai |
|---|---|---|
| Retour du téléphone ou Échap, sur un gros tracé (une pièce fermée, trois murs, vingt mètres de clôture, vingt mètres carrés de sol) | « Retirer ce tracé ? », avec « Oui » ; le même geste encore, ou toucher à côté, y renonce | `brouillon`, écrans `ordinateur` et `chantier` |
| « Effacer le tracé », « Retour », Échap sur un petit tracé, changer d'outil | Le tracé s'en va, la partie est exactement celle d'avant ; Refaire le rend, toujours à bâtir | `brouillon`, `conservation`, écran `chantier` |
| Acheter ou creuser un terrain, semer, poser, copier, déplacer, enlever, démolir, la caravane, un pont | Le tracé s'en va, puis cela se fait pour de bon, une seule fois | `conservation`, `pont`, écran `terre` |
| Un ordre ou un achat dans Royaume, une réponse sur un parchemin | Fait pour de bon ; le tracé reste à bâtir | `conservation` |
| Boire, Rentrer, Creuser, Poser, une annonce, un visiteur | Passe toujours : le tracé s'en va d'abord, et on le dit | `conservation`, écran `soif` |
| Lire Royaume, la bande des réserves, les alertes | Le tracé n'y paraît pas | `conservation`, écran `chantier` |
| Fermer ou recharger la page | Le tracé est perdu, et on le dit au retour | écran `chantier` |
| Un ordre d'une fiche ou d'une carte, un réglage ou un achat venu d'une autre page | Refusé : « Ton tracé attend d'abord : touche Bâtir, ou Effacer le tracé, puis recommence. » | `conservation` |
| L'heure, la vitesse, une porte ouverte | Valent pour la partie ; le tracé reste | `brouillon`, `conservation` |
