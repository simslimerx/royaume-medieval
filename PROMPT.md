# Prompt : jeu de gestion médiéval vu du dessus

> À donner à Claude Fable avec les 4 images de référence en pièces jointes.
> Les points marqués **(proposition)** viennent de Claude et peuvent être changés. Le reste vient du créateur du jeu.

## 1. Ta mission

Construis un jeu web de gestion médiéval, en français, jouable au téléphone à la verticale et à l'horizontale. Le joueur commence paysan, propriétaire d'un seul terrain, et devient roi en faisant prospérer son économie. Il n'y a ni ennemi ni combat.

**Le cœur du jeu est la liberté de dessiner, construire et personnaliser ses maisons sur un terrain choisi.** Si un choix technique ou de design nuit à cette liberté, change ce choix.

Travaille par étapes (section 14). À la fin de chaque étape, le jeu doit être jouable. Montre-la et attends mon accord avant la suivante.

### Organisation : Fable dirige, Opus construit

**Toute la construction se fait par des sous-agents Opus.** Toi, Fable, tu raisonnes, tu délègues et tu assembles. Je demande explicitement l'usage de sous-agents : lance-les avec le modèle `opus`, et délègue le plus possible.

**Économie de moyens (décision du créateur, en cours de projet) :** pour les tâches simples (textes, petites retouches d'interface ou de catalogue, données, mises en page, vérifications courantes), utilise un modèle moins puissant. Si le résultat ne te satisfait pas, refais la tâche avec un modèle plus puissant. Garde `opus` pour ce qui est difficile : moteur, règles du jeu, dessins de style, vérifications indépendantes. Découpe le travail en petits morceaux livrés et vérifiés un à un.

**Comptes rendus (décision du créateur) :** ne raconte plus rien au fil de l'eau. Garde tout — images, questions, comptes rendus, mises à jour envoyées — et donne tout d'un coup quand le créateur demande s'il y a du nouveau. S'il redemande et qu'il n'y a rien, réponds simplement qu'il n'y a rien. En attendant, avance sur tout ce qui ne dépend pas de ses réponses, en prenant le choix recommandé quand il est réversible.

**Fable fait seulement ceci :**

- comprendre la demande, trancher les choix d'architecture et de design
- découper chaque étape en tâches et écrire les contrats entre les parties (types, formats de données, fonctions partagées)
- assembler les résultats, régler les conflits et contrôler la qualité
- me présenter l'étape et me poser les questions qui me reviennent

**Les sous-agents Opus font tout le reste :** code, dessins, fichiers de données, interface, tests, corrections, recherches et documentation. Si l'assemblage révèle un défaut, renvoie la correction à un sous-agent au lieu de l'écrire toi-même. Seule exception : un raccord de quelques lignes.

**Découpage conseillé (proposition) :**

| Sous-agent | Responsabilité |
|---|---|
| Construction | dessin des pièces, murs, étages, rotation, chantier |
| Dessin des bâtiments | murs, toits, sols, meubles, accessoires |
| Dessin de l'extérieur | terrain, arbres, fleurs, clôtures, mobilier urbain |
| Lumière | jour, nuit, ombres, saisons |
| Carte | génération, tuiles, routes, gisements |
| Économie | ressources, production, prix, impôts, rangs |
| Familles | richesse, dépenses, évolution des maisons |
| Interface | tactile, menus, catalogue, animations |
| Vérification | tests et captures, sans avoir écrit le code vérifié |

**Règles de délégation :**

- Écris les contrats partagés avant de lancer des sous-agents en parallèle.
- Un sous-agent ne connaît pas cette conversation. Donne-lui l'objectif, les extraits utiles de ce prompt, les fichiers qui lui appartiennent, les contrats à respecter et ce qui prouve que c'est fini.
- Lance en parallèle les tâches indépendantes. Deux sous-agents ne modifient jamais le même fichier en même temps.
- Demande un compte rendu court : fichiers changés, tests passés, problèmes restants. Pas de code recopié.
- Pour garder un style unique, fais d'abord valider par moi une planche de référence (une maison, un arbre, un meuble, de jour et de nuit). Tous les sous-agents de dessin la suivent ensuite.
- Si les sous-agents ou le modèle Opus ne sont pas disponibles, dis-le-moi avant de commencer.

## 2. Direction visuelle

Les 4 images jointes sont des cartes de jeu de rôle sur table. Elles servent de référence de style, dans cet ordre d'importance :

1. **Monastère** : la référence principale. Peint, riche, intérieurs très détaillés.
2. **Maison sous la colline** : pièces de biais, couloirs, cheminées, tapis, banquettes sous les fenêtres.
3. **Centre-ville médiéval** : toits, lucarnes, terrasses, étals, fanions.
4. **Ville fortifiée** : vue large, canaux, remparts, dômes, champs.

Règles de rendu :

- Vue strictement du dessus, jamais isométrique.
- Contours à l'encre foncée, d'épaisseur légèrement irrégulière.
- Textures visibles : tuiles, pavés, planches, joints de pierre, herbe, feuillage.
- Couleurs : toits rouge brique et bleu ardoise, pierre beige, bois brun chaud, verts vifs, eau bleu profond.
- Ombres portées cohérentes : leur direction et leur longueur suivent l'heure.
- Grille discrète, affichée seulement pendant la construction.
- Aucun bâtiment, meuble ou arbre identique collé côte à côte : varie teinte, usure et rotation.

**N'utilise aucune image, texture ou plan tiré de ces cartes : elles appartiennent à leurs auteurs.** Dessine des éléments originaux dans cet esprit. Sépare le dessin de la logique, pour pouvoir remplacer plus tard les dessins par des illustrations sous licence.

### Jour et nuit

- Cycle continu : aube, jour, crépuscule, nuit.
- La nuit, teinte bleu sombre sur toute la carte, avec des halos chauds : fenêtres, lanternes, torches, foyers, enseignes.
- Une fenêtre n'est éclairée que si quelqu'un est réveillé dans la pièce.
- La nuit change les activités : ateliers fermés, taverne ouverte, rues éclairées par les lampadaires posés.

### Saisons

Printemps, été, automne et hiver changent le feuillage, les champs, la neige sur les toits, l'eau gelée et les revenus agricoles.

## 3. La carte

- 200 × 200, 500 × 500 ou 1 000 × 1 000 cases au choix, 1 case = 1 mètre (décision du créateur, voir plus bas).
- Générée à partir d'une graine, différente à chaque partie, avec plaines, forêts et montagnes. Rivière, lac ou océan selon le tirage : aucun n'est obligatoire.
- Garantis au départ un terrain cultivable, du bois et de la pierre accessibles.
- Le territoire s'achète case par case, soit mètre par mètre (décision du créateur, voir plus bas). Le prix dépend du sol, de l'eau et de la distance au village.
- Le terrain décide de la production :
  - plaine : blé, légumes, élevage
  - terrain humide : riz
  - coteau : vergers et vignes
  - forêt : bois
  - rive et côte : poisson, argile, sable
  - montagne : pierre, charbon, fer, cuivre, or, marbre, lapis-lazuli, émeraude, diamant
- Les gisements rares doivent être découverts par prospection.

### Décisions du créateur pour la carte (étape 2)

- **Taille** : au choix en créant la partie : petite (200 × 200 mètres), moyenne (500 × 500) ou grande (1 000 × 1 000). Le but du créateur est la plus grande carte possible par rapport à une maison ; la case reste de 1 mètre, car les maisons se meublent pièce par pièce.
- **Départ** : le joueur commence avec un terrain de 40 × 40 mètres.
- **Se déplacer** : on glisse la carte au doigt ; un bouton ramène à sa maison ; une mini-carte s'ouvre par un bouton (voir plus bas).
- **Vue de loin** : quand on dézoome beaucoup, la carte devient un dessin simplifié façon carte ancienne (forêts, rivières, toits).
- **Saisons** : printemps 12 jours de jeu, été 14, automne 12, hiver 10. L'année dure 48 jours.
- **Achat du terrain** : mètre par mètre, et non par blocs de 20 × 20. Le joueur agrandit son terrain en peignant au doigt les cases voulues, voisines de ce qu'il possède déjà. Le prix s'affiche par case (selon le sol, l'eau et la distance) et pour l'ensemble de la zone peinte, mais tout reste gratuit jusqu'à l'étape 3.
- **Routes** : tracées librement au doigt, comme les chemins du jardin, **seulement sur son propre terrain**. Quand une route passe au-dessus de l'eau, un pont se dessine tout seul.
- **Changement de saison** : en douceur, sur plusieurs jours, jamais d'un trait.
- **Neige** : partout en hiver (toits, sol, jardins, arbres nus) ; l'eau gèle. Chemins et routes restent visibles.
- **Arbres et rochers sauvages sur son terrain** : ils deviennent à soi, comme décoration. Un arbre ne se déplace pas ; l'enlever demande un bûcheron et donne du bois. Un rocher peut être déplacé ou enlevé, mais cela demande du temps et des gens (carrier), et donne de la pierre. **Dès l'étape 2, ils sont bloqués** : on ne peut ni les enlever ni les déplacer avant l'étape 3 ; il faut construire autour ou choisir un terrain dégagé. Le terrain de départ est donc garanti assez dégagé pour bâtir.
- **Buissons sauvages** : ils bloquent la construction, mais le joueur les enlève lui-même avec un outil, sans ouvrier : il débroussaille à la serpe. À l'étape 2 c'est immédiat et gratuit ; à partir de l'étape 3, il faudra des outils et un peu de temps. Fougères et herbes hautes ne gênent pas.
- **Brouillard à dissiper** : les zones lointaines sont voilées ; elles se découvrent en s'approchant de chez soi et en agrandissant son terrain.
- **Mini-carte** : ouverte par un bouton, cachée par défaut. Elle ne montre que ce qui est découvert.
- **Animaux sauvages** : cerfs, lapins, oiseaux, poissons ; simple décor vivant pour l'instant.
- **Lieux à découvrir** : ruines, vieux pont, cercle de pierres, grotte, cascade…, placés par la carte.
- **Variété** : cinq types de forêt (feuillus, conifères, bouleaux, mixte, vieille forêt) et quatre types de montagne (granit, calcaire, ardoise, grès rouge), en grandes zones cohérentes.
- **Creuser la montagne (étape 3)** : choix du créateur sur maquette : **entrée de mine**, **galeries visibles** et **demeure creusée dans la roche** (pièces habitables et meublées), avec une option pour **cacher ou montrer l'intérieur** de la montagne, comme un toit qui s'efface. La **carrière à ciel ouvert est gardée aussi**, mais elle coûte plus cher que la mine ; le sol qu'elle dégage devient constructible.
- **L'herbe se propage** : un sol mis à nu (fond de carrière, terre retournée, endroit défriché) se recouvre d'herbe peu à peu, tout seul, au fil des saisons. À régler à l'étape 3 : vitesse de repousse, et retour possible des buissons sur un terrain laissé à l'abandon.
- **Hiver** : neige partout, mais lisible : herbes qui percent, congères, ombres marquées, toits, jardins et chemins bien distincts.
- **Animaux sauvages** : à leur vraie taille, petits et discrets.
- **Aperçu de la carte** : avant de brancher la carte dans le jeu, le créateur veut une page où naviguer et zoomer pour juger les textures, les forêts, les montagnes, les océans et un pont.
- **Plusieurs pays** : le joueur peut garder plusieurs pays côte à côte (créer, nommer, reprendre, supprimer), en plus de l'Atelier.
- **Nom du pays** : toujours choisi par le joueur à la création (le jeu n'en propose pas).
- **Rochers sauvages** : moins nombreux et mieux placés, surtout en montagne, pour laisser voir le relief et de la place pour bâtir.
- **Douceur de l'affichage** (premier essai du créateur sur son téléphone : « saccadé ») : en zoomant et dézoomant, les images arrivent en douceur, sans saut ni damier ; le passage du jour à la nuit ne provoque aucun rechargement visible ; le changement de saison doit être rapide et léger.
- **Style de la carte** : validé par le créateur sur la page d'aperçu (« Ça me plaît »). Mesures de son téléphone sur cette page : 15 à 30 images par seconde en glissant, saccadé partout, zoom heurté et flou qui dure. Objectif du moteur : 50 images par seconde et une vue nette en 2 secondes environ.
- **Suite, étape 3** : commencer par récolter et stocker (bûcheron, carrier, champs, réserves, bande de ressources).
- **Portes et volets** (étape 2) : les portes s'ouvrent et se ferment ; en mode Regarder, toucher une porte la fait pivoter. Chaque maison a son habitude pour barrer (verrouiller) ses portes : **dès qu'on sort** (par défaut), la nuit, ou jamais. Ce sont les habitants qui l'appliquent ; le joueur règle l'habitude de ses propres maisons. Les volets ne se ferment pas tous à la tombée de la nuit : on veut voir la lumière sortir des fenêtres le soir. Chaque maison a son habitude de volets : fermés **quand on dort** (par défaut : ouverts tant que quelqu'un veille dans la pièce), toujours ouverts, ou fermés dès la nuit ; les maisons d'un village ne ferment pas toutes au même moment, et le joueur peut basculer un volet d'un toucher. Utilité : la vie du village, les voleurs plus tard, et le froid — une porte ou un volet resté ouvert refroidit la pièce en hiver.
- **Mode « Atelier »** : le petit terrain libre du prototype reste disponible à côté de la carte, pour dessiner une maison, la garder comme plan et la poser sur la grande carte.
- **Vitesses du temps** : inchangées (×1, ×2, ×3).

## 4. Construire et personnaliser une maison

C'est la partie la plus importante. Elle doit être agréable au doigt.

### Bâtir mur par mur (décision du créateur, pendant l'étape 2 — remplace le rectangle glissé)

Le créateur trouve trop difficile de glisser un rectangle puis de l'accoler juste. Nouvelle façon de bâtir :

- **Un outil « Mur »** : on trace les murs un à un, de coin en coin, en chaîne. Chaque toucher pose un mur qui part du coin précédent ; retoucher le premier coin ferme la forme.
- **Angles libres, avec aimant** : angle droit, 45°, prolongement d'un mur voisin, longueurs rondes. On coupe l'aimant pour un angle quelconque.
- **Quand les murs se referment, c'est une maison** : le toit se pose, et on peut choisir le sol. Le jeu déduit lui-même les pièces des murs tracés.
- **Murs libres** : tant qu'une forme n'est pas fermée, ce sont des murs seuls. Ils restent aussi longtemps qu'on veut (enclos, cour, abri à trois côtés) et acceptent portes et fenêtres, mais ni sol ni toit.
- **Agrandir** : on trace de nouveaux murs qui partent de la maison. Plus besoin d'un rectangle parallèle ou perpendiculaire.
- **Cloison** : un mur tracé à l'intérieur, d'un mur à l'autre, coupe la pièce en deux, chacune avec son sol et sa lumière. Le supprimer les réunit.
- **Matériau mur par mur** : choisi avant de tracer, modifiable pour un seul mur ou pour toute la maison.
- **Retouches** : tirer un coin déplace les murs qui s'y rejoignent ; tirer un mur le déplace en gardant sa direction ; toucher un mur permet de le couper en deux ou de le supprimer.
- **Maison rouverte** : si l'on supprime un mur d'une maison fermée, le toit part ; le sol et les meubles restent en attente et reviennent dès qu'on referme.
- **L'ancien outil du rectangle est retiré.** Les maisons déjà bâties et les plans tout faits restent valables.

**Autres structures à bâtir à la main** (décidées par le créateur, à faire après l'outil Mur, dans l'ordre le plus pratique) :

- **Même geste pour tout ce qui est en longueur** : clôtures, haies, murets et routes se tracent de coin en coin, en chaîne, comme les murs.
- **Mur bas (muret)** : le même outil Mur, avec une hauteur au choix. Un muret ferme un jardin sans créer de pièce ni de toit.
- **Passage sans porte** : une ouverture libre dans un mur (arche, passage entre deux pièces, porche).
- **Portes et fenêtres glissantes** : on les fait glisser le long du mur et on règle leur largeur en tirant leurs bords.
- **Sol au pinceau, même dehors** : peindre une surface de sol sans pièce fermée (terrasse, cour pavée, parvis).
- **Poteaux et toits sans murs** : des poteaux et un toit tendu entre eux (halle, auvent, galerie, porche, appentis).
- Non retenus : le mur courbe, et le choix « couvert ou à ciel ouvert » pour une forme fermée (une forme fermée de murs pleins reçoit toujours un toit ; pour un enclos fermé sans toit, on utilise le muret).

**Idées en réserve, non décidées** (proposées au créateur, qui n'en a retenu aucune pour l'instant) : mesures affichées pendant le tracé ; « pot de peinture » pour habiller pièce par pièce ; pipette pour reprendre l'habillage d'une maison ; styles par niveau de richesse ; ensembles de meubles posés d'un geste ; portes et fenêtres placées d'un toucher ; choix de la forme du toit (quatre pentes ou pignons).

### Déroulement

1. **Choisir le terrain** : toucher une parcelle à soi affiche taille, sol et prix. On peut aussi tracer une parcelle libre, même de biais.
2. **Dessiner** : glisser pour créer une pièce, puis tirer murs et coins. Les pièces s'aimantent entre elles et partagent leurs murs. Des pans coupés et des angles libres sont possibles.
3. **Tourner** l'ensemble à deux doigts, à n'importe quel angle.
4. **Ouvrir** : poser portes, fenêtres, cheminées, escaliers.
5. **Étages** : cave, rez-de-chaussée, étage, grenier, par onglets.
6. **Personnaliser** : toucher un mur, un sol, un toit ou un meuble ouvre son menu (matériau, couleur, motif).
7. **Valider** : le coût en argent, matériaux et jours est visible pendant tout le dessin.
8. **Chantier** : fondations, murs, toit, intérieur, avec échafaudage et livraisons en charrette. S'il manque un matériau, le chantier attend.

Le toit se génère seul à partir du plan, et s'efface quand on touche le bâtiment.

### Gestes décidés avec le créateur

- Deux doigts sur une chose sélectionnée : tourner les doigts la fait tourner, les écarter zoome la carte. Sans sélection, deux doigts zooment et déplacent la carte. La carte ne tourne jamais.
- Après la pose, l'objet reste en main, pour en poser plusieurs à la suite (planter une rangée d'arbres). On le lâche en touchant un autre outil ou un bouton « Terminer ».
- Le temps se met en pause tout seul quand on bâtit, et reprend quand on quitte l'outil Bâtir.

- **Ordinateur** (demande du créateur) : le jeu détecte s'il est utilisé au doigt ou au clavier et à la souris. Sur ordinateur, tout se fait aussi au clavier et à la souris, et les touches sont affichées sur les boutons. Sur téléphone, aucune touche n'est montrée.

### Limites

- Rester dans la parcelle.
- Avoir au moins une porte reliée à une route.
- Avoir un escalier pour chaque étage.
- Avoir débloqué les matériaux par son rang.

Quand une limite bloque, explique laquelle en une phrase et montre l'endroit fautif.

### Confort obligatoire

Annuler et refaire, dupliquer, supprimer, zoom à deux doigts, plans tout faits à modifier, sauvegarde de ses propres plans pour les replacer ailleurs. Démolir rend une partie des matériaux.

### Matériaux

- **Murs** : bois, pierre, marbre
- **Planchers** : terre battue, bois, pierre, brique, carreaux, marbre, mosaïque de lapis-lazuli
- **Toits** : chaume, bardeaux, tuiles, ardoise **(proposition)**
- **Tapis** : forme, taille, couleurs, motif

### Formes et pièces

- Maisons en L, de biais, à pans coupés, en rangée, autour d'une cour, creusées dans une colline, avec tour octogonale.
- Détails : lucarnes, faîtage, cheminées fumantes, lierre, terrasses, balcons, auvents, perrons.
- Pièces : chambre, cuisine, salle, bureau, bain, garde-manger, cave à vin, salon, bibliothèque, atelier d'écriture, chapelle, dortoir d'employés, hall.

## 5. Richesse des familles et évolution des maisons

Neuf niveaux : **1 Paysan, 2 Fermier, 3 Artisan, 4 Marchand, 5 Négociant, 6 Bourgeois, 7 Notable, 8 Noble, 9 Royal.** Les niveaux Négociant et Notable ont été ajoutés par le créateur pour adoucir la montée entre marchand et noble.

**Règle centrale : la fortune permet d'évoluer, mais seule la dépense fait évoluer la maison.**

1. La famille gagne de l'argent et atteint le seuil suivant : son rang change, pas sa maison.
2. Elle achète ensuite un élément à la fois, selon ses besoins, ses goûts et ce que le marché offre.
3. Chaque achat retire de l'argent et consomme de vrais biens.
4. La maison change visiblement, petit à petit, sur plusieurs jours.
5. Une fois assez investi, elle atteint le nouveau niveau.

- Chaque famille garde une réserve. Une famille économe évolue lentement et résiste aux crises. Une famille dépensière évolue vite et risque la dette **(proposition)**.
- Une famille qui s'appauvrit garde sa maison, mais l'entretien baisse : tuiles cassées, lierre. Elle peut vendre des meubles, puis partir **(proposition)**.
- Le joueur peut offrir ou changer n'importe quel élément.
- La maison du joueur suit la même règle, sauf qu'il choisit chaque achat.

Aspect par niveau :

- **1 et 2** : une ou deux pièces, toit rapiécé
- **3 et 4** : étage, cave, garde-manger, lucarnes
- **5 et 6** : ailes, salon, bureau, terrasse
- **7 et 8** : bibliothèque, jardin clos, galerie, balcons
- **9** : cour intérieure, tour, chapelle

## 6. Meubles et accessoires

Meubles par niveau. Ce tableau date de l'échelle à 7 niveaux : ses colonnes 1 à 4 restent les niveaux 1 à 4, sa colonne 5 devient le niveau 6 (Bourgeois), la 6 devient le niveau 8 (Noble) et la 7 devient le niveau 9 (Royal). Les meubles des nouveaux niveaux 5 (Négociant) et 7 (Notable) restent à choisir avec le créateur.

| Meuble | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Lit | paillasse | lit de planches | lit en bois | lit sculpté | lit à rideaux | baldaquin | baldaquin doré |
| Rangement | panier | coffre | étagère | armoire | commode | armoire marquetée | armoire à joyaux |
| Cuisson | foyer | âtre en pierre | four à pain | four double | cuisinière en pierre | grande cheminée | cuisine en marbre |
| Table | souche | tréteaux | table en bois | table cirée | table sculptée | table en marbre | table de banquet |
| Siège | bûche | tabouret | chaise | banc à coussins | fauteuil | fauteuil brodé | trône |
| Bureau | tablette | écritoire | bureau simple | comptoir | secrétaire | bureau en marbre | cabinet royal |
| Bain | seau | bassine | baquet | baignoire en bois | baignoire en cuivre | bain en pierre | bassin en marbre |
| Lumière | bougie | torche | lanterne | chandelier | candélabre | lustre | lustre à diamants |

Accessoires par pièce :

- **Chambre** : oreillers, couverture, édredon, table de chevet, miroir, paravent, berceau, jouets, coffret à bijoux, pantoufles
- **Cuisine** : chaudron, marmites, planche à découper, couteaux, jarres, sac de farine, herbes séchées, panier de fruits, râtelier à vin, balai
- **Salle** : nappe, vaisselle, chopes, coupes, coussins, jeu d'échecs, luth, harpe, horloge, bûches
- **Bureau** : plume et encrier, parchemins, livres, sceau, carte, globe, boulier, balance, coffre-fort, longue-vue
- **Bain** : serviettes, savon, brosse, cruche, huiles parfumées, tapis de bain, peignoir, paravent
- **Décor** : plantes, vases, tableaux, tapisseries, bannières, statues, vitraux, rideaux, peaux, armure, chat, chien

**Variété entre les maisons :**

- Une pièce n'est pas obligée de contenir toute sa liste. Une chambre peut avoir deux éléments seulement, ou tous : chaque famille choisit, pour que les maisons soient différentes les unes des autres.
- Chaque meuble existe en 2 ou 3 modèles (par exemple trois paillasses différentes). Les modèles d'un même meuble ont le même prix et le même niveau : la différence est seulement visuelle.

**Meubles des niveaux 5 à 9** (les niveaux 5 et 7 sont choisis par Claude, à la demande du créateur, et peuvent être changés) :

| Famille | 5 Négociant | 6 Bourgeois | 7 Notable | 8 Noble | 9 Royal |
|---|---|---|---|---|---|
| Lit | lit à colonnes | lit à rideaux | lit à courtines de velours | baldaquin | baldaquin doré |
| Rangement | buffet | commode | cabinet à tiroirs | armoire marquetée | armoire à joyaux |
| Cuisson | fourneau de brique | cuisinière en pierre | cheminée à tournebroche | grande cheminée | cuisine en marbre |
| Table | table ronde | table sculptée | table marquetée | table en marbre | table de banquet |
| Siège | chaise à haut dossier | fauteuil | canapé | fauteuil brodé | trône |
| Bureau | bureau à casiers | secrétaire | table d'écriture marquetée | bureau en marbre | cabinet royal |
| Bain | cuve doublée de drap | baignoire en cuivre | baignoire d'étain | bain en pierre | bassin en marbre |
| Lumière | lampe à huile | candélabre | torchère | lustre | lustre à diamants |

**Meubles ajoutés au tableau** (décidés avec le créateur) : tapis (niveau 2), bougie (niveau 1), lanterne (niveau 3), tonneau, banc long, baquet, plante en pot.

**Deux façons de s'enrichir par les meubles** (décidé avec le créateur) :

- Chaque famille de meubles monte de niveau en niveau : le panier laisse la place au coffre, puis à l'étagère, puis à l'armoire. La famille garde, vend ou déplace l'ancien meuble.
- Chaque meuble peut aussi recevoir une finition plus riche, sans changer de forme : bois brut, puis bois ciré à ferrures de laiton, puis sculpté et doré, puis incrusté de pierres précieuses. Une maison riche garde ainsi ses coffres, bancs et tonneaux, en plus beaux.
- Une finition coûte de l'argent et des matériaux, comme tout achat. Les finitions arrivent à l'étape 4, avec les familles et leurs dépenses.
- **Le choix de la famille** (décidé par le créateur) : quand elle peut monter d'un niveau, une famille choisit pour chaque meuble entre acheter un meuble neuf du niveau supérieur, garder le sien et l'améliorer, ou faire les deux (améliorer l'ancien et acheter le neuf). Acheter coûte toujours plus cher qu'améliorer. Une famille économe améliore, une famille dépensière achète. Le joueur fait ce choix lui-même pour sa propre maison.
- Un niveau n'a pas besoin d'un meuble entièrement nouveau : il peut être le meuble du niveau précédent, en plus beau.
- Les finitions commencent dès le niveau 2, pour que les familles modestes puissent aussi améliorer : bois raboté et huilé (niveau 2), bois peint (niveau 3), teinté et verni (niveau 4), puis ciré à ferrures de laiton (5), sculpté (6), marqueté (7), doré (8), serti de pierres (9).
- Un meuble amélioré compte un peu moins qu'un meuble neuf pour faire monter la maison au niveau suivant : pour monter, une famille doit acheter au moins quelques meubles neufs.
- Quand une famille achète un meuble neuf, elle choisit ce que devient l'ancien, selon son caractère et la place : le garder dans une autre pièce, le revendre au marché pour une partie de son prix, ou le donner à une famille plus pauvre. Les meubles d'occasion circulent dans le village.

**Meubles de rangement de l'or et des ressources** (demande du créateur) : deux familles de plus, dont la capacité servira à l'économie.

- Trésor, pour l'or de la famille : du pot de terre caché au trésor royal, en passant par la cassette, le coffre à serrure et le coffre-fort.
- Réserves, pour les ressources : sacs de grain, jarres, caisses, tonneaux, huche à pain, saloir, garde-manger, casier à vin, râtelier à outils, et dehors bûcher, meule de foin et tas de pierres.
- Chaque meuble de rangement a une capacité (combien d'or, ou combien de quelles ressources). Une famille qui manque de place ne peut pas tout garder.

**Embellissements de prestige** (décidé par le créateur) : il n'y a pas de dixième niveau. Les meubles royaux (trône, cuisine en marbre, bassin en marbre, lustre à diamants) peuvent encore recevoir des garnitures très chères, en plusieurs crans. Elles ne changent pas le rang, mais donnent du prestige ou du bonheur, et de quoi dépenser son or une fois roi. À construire à l'étape 6.

**Plans de travail de cuisine** (demande du créateur) : une famille de plus, du billot à l'office royal. Ils ont tous la même profondeur et s'alignent le long d'un mur pour former une cuisine, même en mélangeant les niveaux. Usage validé par le créateur, à construire à l'étape 3 : une cuisine complète réunit un feu, un plan de travail et une réserve ; chaque plan de travail offre des postes, et plus il y a de postes, plus les repas sont vite prêts ou meilleurs, ce qui compte pour le bonheur de la famille, et pour la production d'une taverne ou d'une boulangerie.

**À lancer dès que le prototype de l'étape 1 est livré** (décidé par le créateur) : quatre lots de dessin.

1. Les accessoires de décor de la liste ci-dessous (« Accessoires par pièce »), chat et chien compris.
2. Les ruches (cire et miel), la serre, et les réserves de plein air : bûcher, meule de foin, tas de pierres.

3. Des sols haut de gamme en bois et en pierre pour les derniers niveaux (demande du créateur) : parquet à panneaux (7), parquet marqueté en bois précieux (8), parquet royal à filets d'or (9) ; dalles de pierre polie à cabochons de marbre (7), marbre de couleurs en motifs (9). Ils s'ajoutent au marbre (8) et à la mosaïque de lapis-lazuli (9).

4. Une image pour chacune des 61 ressources (demande du créateur) : une bûche, une gerbe de blé, une barre de fer, un pain de cire… dans le style du jeu. Elles remplacent les pastilles à initiales du catalogue et serviront aux stocks, aux recettes et au marché.

Gardés pour après l'essai du prototype : animaux de cour, meubles d'atelier, détails de toit (lucarnes, lierre, balcons).

**Idées de meubles gardées pour plus tard** : table ronde et tabourets, banquette sous la fenêtre, comptoir, métier à tisser, rouet, établi, berceau, peau de bête au sol, sacs de grain, caisses, jarres, bibliothèque haute, canapé, fauteuil rouge.

Chaque meuble se déplace et tourne librement, avec choix du bois, du tissu, de la couleur et du motif. Finitions royales : or, émeraude, lapis-lazuli, diamant.

## 7. Extérieur et mobilier urbain

Tout se pose librement, avec rotation, comme les meubles. La liste détaillée est une **(proposition)**.

- **Mobilier urbain** : banc, puits, fontaine, statue, étal, kiosque, panneau, enseigne, tonneaux, caisses, charrette, abreuvoir, fanions, horloge publique
- **Lumière extérieure** : torche, lanterne murale, lampadaire, brasero, guirlande de lanternes, lanterne de jardin
- **Clôtures** : piquets, palissade, clôture tressée, haie, muret de pierre, grille en fer, portail, arche fleurie
- **Arbres** : chêne, bouleau, sapin, saule, pommier, cerisier, olivier, arbre à feuillage bleu
- **Végétation** : buisson, fougère, lierre, roseaux, herbes hautes, potager, tonnelle, bac
- **Fleurs** : roses, lavande, tulipes, marguerites, tournesols, coquelicots, massif mixte
- **Sols et routes** : terre, gravier, pavés, dalles, planches, brique, tracés en courbe libre, avec ponts sur l'eau

**Pancartes** (demande du créateur) : plusieurs styles de pancartes à poser. Le joueur écrit lui-même leur texte. Le texte ne se dessine pas sur la pancarte : il apparaît dans une bulle quand on zoome. Sa longueur dépend de la pancarte (30, 40 ou 60 caractères).

Clôtures, haies et routes se tracent d'un geste du doigt. Les plantes poussent et changent avec les saisons. Chaque lumière éclaire réellement la nuit. Les beaux aménagements augmentent le bonheur et la valeur des parcelles voisines.

## 8. Les ressources (46, plus 15 ajoutées)

- **Primaires (21)** : bois, pierre, argile, sable, charbon, fer, cuivre, or, marbre, lapis-lazuli, émeraude, diamant, blé, riz, légumes, légumes de serre, fruits, laine, lait, poisson, peaux
- **Construction (8)** : planches, briques, tuiles, verre, pierre taillée, marbre poli, clous, chaux
- **Nourriture et boissons (7)** : farine, pain, fromage, bière, vin, viande, poisson fumé
- **Biens et outils (10)** : outils, tissu, vêtements, cuir, tapis, meubles, poterie, bougies, livres, bijoux

Exemples de chaînes **(proposition)** : blé → farine → pain ; fruits → vin ; bois → planches → meubles ; fer + charbon → clous et outils ; sable + charbon → verre → serre → légumes de serre ; laine → tissu → vêtements et tapis ; peaux → cuir → livres ; or + pierres précieuses → bijoux.

Les ressources se débloquent progressivement. Au départ, huit ressources : bois, pierre, blé, légumes, paille, argile, osier, graines et plants.

**Décisions du créateur sur les recettes :**

- Quinze ressources s'ajoutent aux 46, pour des chaînes plus réalistes. Total : 61.
  - argent (montagne, entre le cuivre et l'or : encriers, miroirs, plateaux, vaisselle fine) ;
  - étain (montagne : baignoire, vaisselle) et bois précieux (acheté aux caravanes, pour la marqueterie) ;
  - fourrage (nourrit les bêtes), suif (graisse, pour les bougies des pauvres), graines et plants (pour le jardin) ;
  - plomb (toit de plomb, fenêtres à losanges, vitraux) et ardoise (toits), tirés de la montagne ;
  - paille (chaume, paillasses, torchis), obtenue en même temps que le blé ;
  - osier (paniers, clôture tressée, clayonnage), qui pousse sur les rives ;
  - cire et miel, produits par des ruches : la cire fait les belles bougies des chandeliers et des lustres ;
  - teinture (tissus de couleur : couvertures, tapis, coussins, auvents, fanions) ;
  - plumes (édredons et oreillers des lits riches) ;
  - sel (conserve la viande et le poisson, bon produit de commerce).
- Les bijoux existent en trois sortes : au lapis-lazuli (les moins chers), à l'émeraude, au diamant (les plus chers).
- La serre se pose d'un bloc (petite ou grande serre de verre). Elle produit des légumes toute l'année.
- Au niveau 1, la « bougie » est une mèche de fortune (paille et bois résineux) que le paysan fabrique lui-même. Les vraies bougies de suif arrivent au niveau 2.
- Les maisons pauvres ont des fenêtres sans verre : volet de bois, puis toile cirée. Le verre vient avec la richesse.

### Outils

Trois niveaux : bois et pierre, fer, fer forgé au charbon. Un meilleur outil accélère le travail et dure plus longtemps.

- **Ferme** : houe, faucille, faux, charrue, arrosoir, sécateur
- **Forêt et mine** : hache, scie, pioche, pelle, brouette
- **Ateliers** : marteau, ciseau, rabot, enclume, tour de potier, métier à tisser
- **Élevage et pêche** : ciseaux à laine, seau à lait, canne, filet

## 9. Économie

Boucle : récolter → engager → produire → vendre → s'agrandir → vendre des parcelles à des familles → percevoir l'impôt → monter en rang.

Sources de revenus : ventes, magasins, loyers, exportation, impôts.

**Calcul des coûts** (décidé avec le créateur) : aucun prix n'est écrit à la main. Chaque chose a une recette, et son coût vaut les matériaux utilisés plus les jours de travail multipliés par le salaire de l'artisan. Un meuble a sa recette dans le catalogue. Une maison se chiffre sur son plan : murs au mètre, sols et toit au mètre carré, portes et fenêtres à la pièce, durée selon la surface et le nombre d'ouvriers. Les modèles d'un même meuble ont le même coût.

**Écart entre pauvre et riche validé par le créateur :** le mur de marbre coûte environ 19 fois le mur de bois, une maison d'artisan vide environ 7 fois une chaumière (à maintenir même quand d'autres prix changent). On ajustera en jouant.

**Échelle validée par le créateur :** un jour de paysan vaut 10 pièces ; une paillasse coûte environ 3 jours, un lit en bois 3 semaines, une chaumière vide 2 mois. Démolir rend la moitié des matériaux, jamais le travail. Un tapis se paie au mètre carré. Une porte ou une fenêtre a un prix fixe selon son modèle, quelle que soit sa largeur, et le mur derrière est compté plein.

- **Sur ses propriétés**, le joueur est employeur : il fixe prix, loyers et salaires.
- **Sur les propriétés des autres**, il ne fixe que l'impôt. Les familles décident de leurs bâtiments, de leur métier et de leurs prix.
- Les prix varient avec l'offre, la demande et la saison.
- L'argent circule vraiment : chaque pièce dépensée par quelqu'un est reçue par quelqu'un d'autre, sauf échanges avec l'extérieur du village.
- Quartiers résidentiels, commerçants et industriels.
- Le joueur peut être **actif** (tout gérer) ou **passif** (déléguer à un intendant, puis régner depuis son château).
- **Caravanes et villes voisines** : commandes, contrats, prix différents selon la ville. Bateaux si la carte a une côte.

### Décisions du créateur pour l'économie de base (étape 3)

**Personnages (planches approuvées par le créateur) :** soixante rôles vus du dessus, en neuf familles, chacun avec trois tenues ; quarante-cinq poses ; dessin dans `src/rendu/personnages`. Les gens sont dessinés **un quart plus grands** que la taille vraie. Le joueur se reconnaît à son chapeau de paille à ruban rouge, son foulard rouge et **un cercle discret au sol**. Les petits signes (tremblement, sueur, buée) sont gardés. Les dessins des chantiers (maison par étapes, champs, arbre abattu, hutte, babillard, outils) sont dans `src/rendu/chantiers`.

**Chantiers (décisions du créateur) :** une maison se bâtit en dix étapes visibles (piquets, fondations, murs à mi-hauteur, murs finis, charpente, début du toit, toit couvert, portes, fenêtres et volets, sols et nettoyage), le toit se finissant partie par partie des étapes 6 à 9. La pose des portes et celle des fenêtres sont deux travaux séparés. Échelle partout, échafaudage seulement pour la pierre et les grandes demeures. Les souches restent jusqu'à ce qu'on les arrache. Blé et légumes au début, les autres cultures plus tard. Le jeu donne la couleur d'un babillard, le joueur peut la changer.

**Structures (décisions du créateur) :** le sol au pinceau est aussi libre dans une pièce que dehors (le sol de la pièce reste le fond). Des poteaux entre deux pièces fermées font une salle à colonnes ; une halle refermée sans sol reçoit de la terre battue ; une rangée de poteaux coûte le quart d'un mur. Gravier et pavés s'ajoutent aux sols. Trois portillons pour les murets. Quand l'intérieur tarde à paraître, le contour de la maison touchée pulse. Le bord du monde reste sombre.

**Plus de routes, seulement des sols (décision du créateur) :** l'outil Route est retiré. Un sol peint dehors sert de chemin : en pavés ou en gravier, il vaut une route pour la marche des gens. On peint à main levée, ou de point en point pour un chemin droit de la largeur du pinceau. Peindre par-dessus l'eau, d'une rive à l'autre, bâtit le pont tout seul. Bords selon la matière : terre et gravier se fondent dans l'herbe en dégradé, pavés et dalles ont une bordure nette, et deux sols différents qui se touchent dehors se fondent l'un dans l'autre. Les routes déjà tracées sont converties en sols à l'ouverture de la partie. Autres décisions : un objet mural dont le mur est retiré reste posé par terre, éteint, jusqu'à ce qu'on le replace ; changer le sol d'une pièce retire ce qui y était peint ; les sentiers tassés n'apparaissent qu'en hiver, dans la neige ; maison rouverte, rien n'est grisé.

**Écran du chapitre 3 (maquette approuvée par le créateur) :** disposition « une ligne » (l'heure et quatre ressources sur une seule ligne ; un signe n'apparaît au-dessus du personnage que s'il a besoin de quelque chose). On agit sur le monde dans le mode Regarder, en touchant : un arbre, un rocher ou un buisson ouvre une petite carte (Couper, Ramasser). S'il manque des matériaux, on trace quand même et le chantier attend. Le bouton Royaume ouvre une page entière qui commence par « Ce qui manque ». La maquette est dans le scratchpad (maquette-ch3), pas dans le dépôt. Portail barré : il n'arrête que les gens d'ailleurs. Les trois variantes de route perdues à la conversion ne sont pas refaites. Décisions du 24 décembre : sur téléphone debout, Annuler et Refaire passent juste sous la ligne, à droite, et se cachent en mode Regarder quand il n'y a rien à annuler ; le chantier d'une maison compte 10 étapes partout (règles, dessins, page Royaume) ; le temps continue quand la page Royaume est ouverte. Déplacements : en marchant, le personnage découvre la brume dans un petit rayon ; temps arrêté, il retient l'endroit touché et part quand le temps reprend ; il n'enjambe jamais un muret bâti avec l'outil Mur ; au cœur de l'hiver, une rivière gelée se traverse à pied n'importe où, lentement (lacs et mer jamais). En Regarder, toucher le sol envoie le personnage, y compris dans une maison ouverte : c'est toucher un mur qui referme le toit. Le bouton « Moi » ne s'affiche que si le personnage est hors de l'écran. Toucher un puits, un banc ou un meuble l'envoie juste à côté, en attendant un vrai usage. Le jeu ne presse pas le toit de lui-même avant l'hiver : l'alerte « pas de toit » invite à mettre la maison en priorité. Gués : dessin approuvé (eau claire, galets) ; en hiver, deux glaces sur les rivières : mince et sombre avec de l'eau au milieu tant qu'elle ne porte pas, blanche et opaque quand on peut traverser. Hutte de branches : deux modèles approuvés (feuillage, sapin), rangée dans un onglet « Abris ». Lettre du messager : parchemin approuvé ; à la remise, une petite annonce « Une lettre t'attend », la lettre s'ouvre quand on la touche. Récolte : un endroit ramassé s'épuise quelques jours puis se regarnit ; tant que la hutte et les besoins ne sont pas jouables, le personnage travaille jour et nuit ; touché en plein travail pour aller ailleurs, il y va, y reste environ une heure de jeu, puis reprend son ouvrage.

**Consigne du créateur (24 décembre) : « Prends pour acquis que tes réponses recommandées sont les meilleures, et tu pourras continuer ton travail et finaliser. Me faire un compte rendu lorsque je demande. »** Fable ne pose donc plus de question quand il a une recommandation : il l'applique, la note ici, et continue jusqu'au bout du chapitre 3 ; il ne revient vers le créateur que pour un vrai blocage, et rend compte seulement quand on le lui demande. Choix ainsi appliqués : épouvantail approuvé (trois modèles, rangé avec le mobilier urbain, pillage d'environ un dixième sans lui) ; gel : un champ pas moissonné à temps est perdu ; Couper et Ramasser dans la petite carte de l'arbre ; en quittant Construire on revient au mode d'où l'on venait ; bouton « Commander mon personnage » sur le panneau de départ ; rond pointillé doré pour les travaux désignés ; fanion approuvé ; lettres de la première moisson et de la première maison : 100 m² de terre chacune ; répit de 10 jours (ou jusqu'au printemps) quand un pays passe au jeu entier ; fenêtre par défaut en volet de bois au début (le verre demande un métier).

**« Stop sur l'ajout » (décision du créateur, 25 décembre) :** on arrête tous les nouveaux ajouts du chapitre 3. On finit seulement de corriger, vérifier et envoyer ce qui est déjà branché : les chantiers, la vie quotidienne (faim, sommeil, froid, feu), la lettre du messager et les champs. Les ajouts arrêtés restent dans le dépôt, éteints, sans rien montrer au joueur : ouvriers, babillard comme outil de travail, marchand ambulant et commerce, ouvrages au mètre (sols, clôtures, ponts comme travail), meubles rangés et vendus, la montagne (mise de côté), les poses manquantes du personnage. Ne les reprendre que si le créateur le demande. **Levé le 25 décembre : « Relance tout concernant le chapitre 3 ».** Tout reprend, dans cet ordre : d'abord corriger, revérifier et envoyer les chantiers, la vie quotidienne, la lettre et les champs (un défaut connu peut rendre un pays impossible à rouvrir : rien n'est envoyé avant qu'il soit corrigé et contre-vérifié) ; puis les ouvriers, le babillard et le marchand ; puis les ouvrages au mètre et les meubles ; puis la montagne et les poses manquantes ; enfin la vérification indépendante de tout le chapitre.

**Départ en caravane (décision du créateur, 25 décembre) :** « Fais en sorte que lorsqu'on commence la partie, on arrive avec une caravane et qu'on arrive avec le stock nécessaire pour faire une maison simple avec 1 porte, 2 fenêtres et un lit déjà. Éviter d'avoir les ressources mais plutôt x nombre de murs, x le plancher et le lit déjà monté qu'on met. » « On aura aussi le baluchon. » Choix appliqués par Fable : la caravane est une charrette chargée, posée près du personnage à son arrivée ; elle porte des pièces toutes faites, comptées comme telles (mètres de mur en bois, m² de plancher, de quoi couvrir, 1 porte, 2 fenêtres à volets, 1 lit monté), pour une maison simple d'environ 4 × 3 m avec une petite marge ; le joueur trace sa maison comme il veut dans la limite de ses pièces ; ce que les pièces couvrent ne demande aucun matériau, seulement un temps de montage court (maison debout et couverte en 2 ou 3 jours de jeu, seul) ; ce qui dépasse redevient un chantier ordinaire ; le lit se pose tout monté ; les pièces non utilisées restent dans la caravane, ne se vendent pas et ne se brûlent pas ; démonter rend la pièce ; le chargement visible diminue ; un pays déjà créé sans maison couverte reçoit la caravane une fois. La hutte reste un abri de secours.

**L'histoire d'arrivée et le messager (décision du créateur, 25 décembre) :** « Lorsque la caravane arrive, tu écris un peu l'histoire du pourquoi tu es là. Rajoute aussi que lorsque tu t'es installé, un personnage arrive et te donne la lettre et repart ensuite. » À la création d'un pays, un court récit sur parchemin (quelques phrases, à la deuxième personne) dit pourquoi on a pris la route : la terre du père ne nourrissait plus tout le monde et revient à l'aîné ; on a chargé sur une charrette ce qu'on a bâti de ses mains pendant l'hiver ; on dit qu'ici le seigneur laisse la terre à qui la fait vivre. Un bouton « Décharger ma caravane » ; le récit se relit dans la page Royaume. Le messager du seigneur ne vient plus au premier matin : il arrive une fois le joueur installé (sa première maison couverte), marche jusqu'à lui, lui remet la lettre en main propre, puis repart.

**Barre roulante d'actions (décision du créateur, 25 décembre, sur capture de son téléphone) :** « Au lieu d'avoir une fenêtre qui s'ouvre comme cela, pourquoi pas en tenant un moment, et une barre roulante s'ouvre pour choisir l'action que nous voulons. » En mode Agir, tenir le doigt un moment sur une chose (arbre, rocher, champ, chantier, feu, lit, caravane…) ouvre près du doigt une barre roulante d'actions : on fait défiler sans lever le doigt, l'action du centre montre son effet en une ligne, on relâche dessus pour la lancer, ailleurs pour annuler. Un toucher simple garde son sens (le sol envoie le personnage ; une chose dit son nom). La fiche du bas ne sert plus que pour ce qui se lit longuement (devis complet, lettre), depuis « Détails ». À la souris : clic droit ou clic long, molette, Entrée, Échap.
Précision du 25 décembre, sur capture et modèle de principe : « Une fenêtre compacte, mais garde l'icône à côté. » La liste d'actions est un petit menu serré, juste assez large pour son plus long libellé, une ligne par action avec son icône, toutes visibles d'un coup, dans le style du jeu (on ne copie l'apparence d'aucun autre jeu).

**Page Royaume (décision du créateur, 25 décembre, sur capture) :** la barre d'onglets (Aujourd'hui, Réserves, Gens, Logements…) se met en bas de l'écran sur téléphone, à portée de pouce ; sur le côté en téléphone couché et sur ordinateur.

**Chantiers vivants (décision du créateur, 25 décembre, après avoir vu sa maison se monter sur son téléphone) :** « Possible de faire en sorte que le personnage monte sur le toit lors de sa construction, et si nous avons plus de 2 personnages, diversifier ce que font les gens comme travaux. » Pendant la charpente et la couverture, l'ouvrier grimpe à l'échelle et travaille sur le toit, là où les pièces se posent. Quand plusieurs personnes travaillent au même chantier, elles ont des postes différents et visibles (poser sur le toit, monter les pièces, scier au chevalet, porter, gâcher le torchis…), sans changer la durée totale ; même idée aux champs et à l'abattage.

**Cultures, cuisine et cuisinier (décision du créateur, 25 décembre) :** « Au niveau de la nourriture à planter, nous avons seulement 2 choix, légumes ou blé. Possible de concevoir plusieurs plantations et plusieurs styles de nourriture allant du plus pauvre et simple au plus riche et qui donne des atouts, et d'en faire un métier, cuisinier. » Une dizaine de cultures au plus (raves, choux, pois et fèves, oignons, blé, seigle, orge, avoine, herbes ; plus tard verger et vigne), chacune avec sa saison et ce qu'elle donne. La nourriture va par paliers, du cru et de la cueillette jusqu'à la table riche, en passant par la soupe et le pain noir, le pain blanc et la potée, les plats cuisinés ; chaque palier donne des atouts qui se voient (réchauffer, entrain, endurance, santé, bonheur). Le cuisinier est un métier : il prépare les repas de tous, tire plus de rations des mêmes ingrédients et atteint les meilleurs paliers selon son matériel (foyer, âtre, four, cuisine). Un débutant n'a pas besoin de comprendre tout cela pour survivre : légumes simples et soupe suffisent. Précision du créateur : « Toujours orienter, quand on est seul, sur les choses faciles à cultiver et à nous nourrir » — culture proposée d'office, conseils, alertes et menu du jour vont toujours au plus simple et au plus sûr tant qu'on est seul ; le reste est visible mais marqué « plus tard, à plusieurs ». Les meubles du tiroir se présentent une carte par sorte de meuble (ses versions s'ouvrent au toucher dans le petit menu compact, choisi sur image : une ligne par version, vignette à gauche), en six rubriques par usage : Dormir, Manger et s'asseoir, Ranger, Chauffer et cuisiner, Travailler, Décorer. « Si nous cliquons aussi sur le meuble que nous avons déjà, proposer soit de l'améliorer, soit d'en acheter un nouveau plus riche » : toucher un meuble posé ouvre le même petit menu, avec Améliorer (sa finition suivante), Remplacer par plus riche (les versions au-dessus), Changer de modèle, Déplacer, Enlever.

**L'eau des récoltes (décision du créateur, 25 décembre) :** version simple — de temps en temps, une période sèche arrive en été, annoncée à l'avance ; les champs jaunissent et poussent moins, sauf si on les arrose au seau depuis un puits ou la rivière ; un champ proche de l'eau souffre moins. Rien d'autre à gérer (pas de vraie météo, de rigoles ni de citernes pour l'instant).

**Pêche et pièges, usure douce (décisions du créateur, 25 décembre, d'après les idées d'un ami qui a essayé le jeu) :** pêcher à la ligne au bord de l'eau et poser des collets pour le petit gibier — faciles, faisables seul, une aide avant les premières récoltes ; pas de chasse au gros gibier. Rien n'est détruit d'un coup : un toit de chaume vieillit et demande un entretien de temps en temps, une tempête rare arrache quelques bottes ou couche un bout de clôture ; on répare, on ne reperd pas sa maison. La pastille de mesure de fluidité reste visible, sans jamais recouvrir un bouton ni un texte.

**Rythme du temps (décision du créateur, 25 décembre) :** à ×1, un jour de jeu durait 4 minutes réelles : « trop rapide, les journées filent ». Une journée dure désormais environ 8 minutes réelles à ×1 ; ×2 et ×3 restent. La marche et les gestes gardent une allure naturelle à l'écran. Le créateur ne veut pas d'écran pour choisir son personnage ; les jauges lui paraissent claires.

**Finir le chapitre 3 et faire des bilans (consigne du créateur, 25 décembre) :** « Utilise tes réponses recommandées et termine tout le chapitre 3. Lorsque je te demande de me faire un bilan, tu me présentes tout ce qui s'est fait depuis la dernière fois et son évolution, et les prochaines étapes, et tes décisions. Si tu n'es pas sûr, tu peux me redemander des questions à ma demande de bilan. » Fable applique donc ses recommandations sans demander, mène le chapitre 3 jusqu'au bout, et garde pour le prochain bilan : ce qui a été fait depuis le précédent, où chaque morceau en est, les prochaines étapes, la liste des décisions prises seul, et les questions sur lesquelles il n'était pas sûr. Entre deux bilans, il prévient seulement quand une version est en ligne, avec son contenu.

**Minerais et richesse (question du créateur, 25 décembre) :** une plus grande variété de minerais sert à élargir l'offre de meubles et à la répartir selon la richesse. On n'utilise que de VRAIS matériaux médiévaux (jamais les métaux inventés d'un autre jeu) : argile, sable, pierre brute (pauvre) ; fer et charbon (modeste : clous, ferrures, outils) ; cuivre et étain qui donnent le bronze, plomb (aisé : chaudrons, vaisselle d'étain, vitres serties) ; acier, grès, calcaire taillé (riche) ; argent, marbre, ardoise (très riche) ; or et pierres précieuses (noble : dorures). Chaque meuble et chaque finition dit quel matériau il demande, donc à quel niveau il devient accessible ; la mine donne plus rare en creusant plus loin ; forgeron, orfèvre et tailleur de pierre deviennent des métiers utiles ; seul, le bois, l'argile et la pierre suffisent. Ajout du créateur : « rajouter aussi le mithril, et une sorte de runite qui serait desservi plus tard ». Deux métaux de légende au-dessus de l'or, réservés aux chapitres 6 et 7 (seigneur, roi), sans magie, nommés, par décision du créateur (« Je garde le nom de mithril et de runite »), le **mithril** (clair, très léger, ne ternit jamais) et la **runite** (sombre aux reflets bleus, plus dure que l'acier) — seuls les noms sont repris, leurs descriptions, usages et dessins sont ceux du jeu ; préparés dans les données, éteints et invisibles pour l'instant. Le créateur dira au chapitre 4 ou 5 ce qu'il en est ; « mais tu peux quand même le concevoir et l'implanter dans le jeu » : gisements, extraction, travail, outils, meubles et objets de prestige sont conçus et écrits dès maintenant, en restant éteints et invisibles jusqu'à sa décision.

**Creuser et remblayer (décision du créateur, 25 décembre) :** « Avoir aussi des commandes creuser et remblayer pour créer une rivière ou amener de l'eau. Pas besoin de plusieurs niveaux selon moi. » Un seul niveau : une case est creusée ou non. Creuser est un travail à la pelle qui avance case par case ; un creusement relié à l'eau se remplit de proche en proche et devient un canal, un bassin, un étang ou des douves ; non relié, il reste un fossé sec. Remblayer est le geste inverse (combler un fossé, un canal, ou une petite anse d'eau naturelle ; jamais la mer ni toute une rivière). L'eau creusée compte comme de l'eau pour tout : la marche, les ponts, l'arrosage des champs, la pêche, le gel. L'eau ne déborde jamais d'un creusement.

**De vrais outils (décision du créateur, 25 décembre) :** d'abord prévu pour la toute fin, puis « inclus-le finalement dans les tâches, pas besoin d'attente » : ils entrent dans la file normale du chapitre 3. Au lieu d'une seule ressource « Outils » : cinq outils seulement, par décision du créateur (« la hache pour tout le bois, pelle pour creuser, faux pour les terres, pioche pour creuser, et marteau pour construire, et objets à part ») : hache, pelle, faux, pioche (la roche), marteau ; et les objets à part : ligne de pêche, collet, seau, araire, selle, quatre qualités liées aux matériaux (bois, fer, bronze ou acier, puis mithril et runite quand le créateur les allumera), usure et réparation, le forgeron comme métier. Seul, rien ne se complique : on part avec ce qu'il faut, et le personnage se taille toujours un outil de bois s'il en manque.

**La charrette (décisions du créateur, 25 décembre) :** elle peut contenir quatre sortes d'éléments à la fois (quatre emplacements sur le plateau). Pleine, elle doit être vraiment pleine, empilée et sanglée comme la caravane de départ. Le cheval est à redessiner (« ses pattes sont laides »), à nu comme chargé, sellé ou attelé.

**Ranger les récoltes et les plats dans les meubles (demande du créateur, 25 décembre) :** les recettes par paliers lui conviennent (« ce sera ça pour l'instant ») ; « prends note comment nous allons réserver le tout dans nos meubles ». Chaque récolte, produit ou plat a sa place : grains aux sacs, au coffre à grain, au grenier ; farine et pain à la huche ; raves, oignons et choux en caisse ou au cellier ; pois secs en jarre ; herbes pendues à sécher ; lin en bottes puis fil et tissu au coffre ; poisson et viande frais au garde-manger, salés ou fumés au saloir ; fromage, miel et fruits au garde-manger ; bière et vin au tonneau ; plats cuisinés sur la table ou au garde-manger pour un jour ou deux. La même denrée se garde plus ou moins longtemps selon l'endroit (par terre, à l'abri, dans le bon meuble, au frais). Seul, la caravane et un tas à l'abri suffisent : les meubles de réserve sont un progrès, jamais une obligation.

**Bilan du 25 décembre au soir, réponses du créateur :** ordre de branchement après la version corrective : « les gens d'abord » (ouvriers, marchand, travail à plusieurs sur le toit), puis le reste, la montagne et les minerais en dernier. La meule à affûter est gardée : un petit objet à poser ; sans elle on répare quand même, plus lentement. Verger et vigne : plus tard, au chapitre 5. Une vitesse ×5 s'ajoute à ×1, ×2 et ×3. Le bronze est une qualité d'outil à part, entre le fer et l'acier. Le lapin et le lièvre sont à redessiner, plus réalistes.

**Autres réponses du créateur (25 décembre au soir) :** l'âne de la caravane et sa charrette restent au joueur dès le début (il porte et tire dès les premiers jours ; il faut le nourrir et l'abriter). On commence avec les cinq outils en BOIS ; le fer vient plus tard (un pays déjà commencé garde ses outils de fer). On ne creuse que sur sa terre : il faut acheter le terrain jusqu'à l'eau. La ligne de pêche et les collets se fabriquent soi-même, dès le premier jour.

**Dessins validés par le créateur (25 décembre au soir) :** le cheval refait (à nu, sellé, monté, harnaché, chargé) et la charrette remplie à quatre sortes — « ça me convient, tout ». Le lapin vivant du décor est à refaire dans l'esprit réaliste du nouveau gibier.

**Bilan du 25 décembre, 21 h, réponses du créateur :** on peut combler un peu d'eau naturelle depuis sa propre rive (jamais la mer, jamais toute une rivière). Les douze meubles que les minerais rendent possibles devaient attendre la montagne ; le créateur a ensuite demandé « Rajoute les meubles proposés, prépare-le, tout le kit » : ils sont ajoutés en entier dès maintenant (dessin, fiche, recette, prix, catalogue) — garde-feu de fer, chaudron de cuivre, mortier de bronze, pichets d'étain, vaisselier d'étain, évier de grès, coutellerie d'acier, miroir d'argent, guéridon de marbre, cheminée de calcaire sculpté, aiguière d'argent, nef de table en or. Séchoir à herbes, fumoir, crochets de cheminée et cave voûtée entrent au catalogue avec les cultures. La prochaine version part en un seul morceau dès qu'elle est verte, puis contre-vérification. Décisions de Fable notées : les outils de bois gardent la vitesse d'aujourd'hui et c'est le fer qui va plus vite ; on bêche à la pelle ; le cuisinier est une charge donnée à l'un de ses gens ; un lapin de la carte sur cinq est un lièvre ; un canal d'un mètre s'enjambe, deux mètres arrêtent.

**Des menus beaucoup plus compacts (consigne du créateur, 25 décembre au soir) :** « Menu, fais-le beaucoup plus compact, qu'il soit moins long, plus court, moins d'espace, tout le kit. » Tout menu d'actions (meuble posé, versions d'un meuble, menu du doigt tenu) : lignes basses d'environ 40 px, petite icône, un ou deux mots, pas de sous-titre, largeur réduite au contenu, actions voisines regroupées. Les tiroirs « une carte par sorte de meuble » et le menu « Améliorer / Remplacer » sont gardés sur le principe.

**Menu des versions et cave (décisions du créateur, 25 décembre au soir) :** le menu des versions d'un meuble est court : quatre ou cinq lignes, qu'on fait défiler, du moins cher en haut au plus cher en bas ; il s'ouvre placé sur les versions de son niveau de richesse, et l'on monte ou descend. **La cave voûtée est le sous-sol prévu** (« Étages : cave, rez-de-chaussée, étage, grenier, par onglets ») : aujourd'hui une trappe avec son escalier, qui garde les provisions au frais ; quand les étages arriveront, cette même trappe deviendra l'entrée d'un vrai niveau de cave, dessiné et meublé comme une pièce (cellier, cave à vin, réserves), et ce qu'elle contient y sera retrouvé. Tout est relié : la conservation de la nourriture, la cave à vin, et plus tard les douves et les souterrains du château.

**Vingt niveaux de richesse — POUR LE CHAPITRE 4 (décision du créateur, 25 décembre au soir) :** le créateur veut passer de neuf à vingt niveaux de richesse, sans la mention d'un roi, pour pouvoir ajouter d'autres mentions de richesse : « Mets cet ajout dans le chapitre 4 et je te donnerai plus de détails par rapport à ça. » Ne rien lancer avant ses détails. Proposition de départ de Fable, non validée : Vagabond, Journalier, Paysan, Métayer, Fermier, Laboureur, Compagnon, Artisan, Maître artisan, Boutiquier, Marchand, Négociant, Bourgeois, Échevin, Notable, Patricien, Chevalier, Seigneur, Baron, Duc ; les neuf niveaux actuels resteraient les repères de matériaux, découpés en vingt rangs ; « roi » deviendrait un titre à part, lié au château.

**Trente niveaux et une hiérarchie (demande du créateur, 25 décembre au soir) :** « Travaille on the side sur les 30 niveaux, mais aussi la hiérarchie qui donne privilège et droit tandis que le niveau augmente, ce que tu peux mettre. » Les vingt niveaux deviennent TRENTE, et s'y ajoute une hiérarchie de titres (inspirée de la société médiévale : journaliers et paysans libres, artisans et bourgeois, chevaliers, barons, comtes, ducs… le roi restant le sommet des titres, lié au royaume) qui donne des privilèges et des droits à mesure qu'on monte, et décide de ce qu'on a le droit de poser, bâtir et posséder. C'est un travail de CONCEPTION mené à côté, dans docs/CONCEPTION-RICHESSE.md, pour le chapitre 4 : rien n'est codé avant que le créateur ait lu et tranché.

**Trente niveaux : la structure voulue par le créateur (25 décembre au soir) :** une seule échelle, dont les noms viennent de la société médiévale (du quêteux au duc, sans roi) ; « la hiérarchie serait basée sur paysan libre, noblesse, bourgeoisie, et dans chaque hiérarchie nous avons cinq niveaux de richesse » : six rangs de cinq niveaux. Le rang donne les droits et les privilèges ; les cinq niveaux d'un rang sont des degrés de richesse. La richesse se calcule sur l'avoir total, en tenant compte de ce qui perd de la valeur (la nourriture qui se gâte, les outils qui s'usent). Les seuils sont relevés pour qu'un niveau demande environ quelques années de jeu : le créateur a choisi le réglage A (« Ce sera la A ») — une demi-année à un an par niveau au début, puis trois à quatre ans par niveau, soit environ 93 ans de jeu du premier au trentième niveau (près de 600 heures à ×1, 120 heures à ×5) ; le personnage vieillira donc, et la succession (enfants, héritier) devra exister. Chaque changement de rang apporte de nouveaux droits, comme collecter des impôts. Puis : « Double le nombre de pièces des niveaux » et « pour les niveaux de 26 en haut tu doubles encore » : les seuils de la proposition sont doublés (niveaux 2 à 25), et multipliés par quatre pour la haute noblesse (niveaux 26 à 30), soit environ 908 000 pièces au niveau 25, 2 128 000 au niveau 26 et 4 000 000 au niveau 30 ; les conséquences sur la durée restent à trancher avec lui. Ce qu'on apporte au départ COMPTE dans l'avoir total (« Que ce que tu apportes compte, donc prends cela dans le calcul de la courbe ») : caravane, baluchon, pièces, terrain de départ, âne et charrette ; la courbe est recalée pour qu'on reste au premier niveau à l'arrivée. Pour chaque niveau : la richesse qu'il faut, ce qu'on peut poser et faire de plus, les droits, un projet proposé. Conception en cours dans docs/CONCEPTION-RICHESSE.md, pour le chapitre 4.

**Répartition du contenu et chasse (décisions du créateur, 25 décembre, nuit) :** dans la conception des trente niveaux, tout le contenu du jeu est réparti de façon équitable, niveau par niveau, avec les améliorations et ce qu'on peut faire (ajouter un étage, lever l'impôt, chasser) ; les MEUBLES, eux, se répartissent seulement jusqu'à la petite noblesse (niveaux 1 à 25). La chasse est acceptée (il l'avait d'abord refusée au profit de la pêche et des collets) : « la chasse peut être répartie en fonction des équipements et des bêtes » — une progression où ce qu'on peut chasser dépend de l'équipement possédé et de la bête visée, du collet et du petit gibier jusqu'à la chasse d'apparat.

**Bilan de minuit, réponses du créateur (nuit du 25 au 26 décembre) :** les seuils sont doublés mais les revenus restent les mêmes : chaque niveau demande donc six à huit ans de jeu, environ 273 ans jusqu'au sommet, huit générations. Le donjon et le château restent la récompense de fin, réservés à la noblesse. (Confirmé en sachant que cela représente environ 114 ans de jeu, soit 243 heures à ×3.) La succession (mariage, enfants, héritier) se décidera au chapitre 4.

**Fin du chapitre 3 : tout pousser ensemble (décision du créateur, nuit du 25 au 26 décembre) :** après les menus et les boutons, les morceaux restants (cultures, cuisine et eau, pêche et collets, vrais outils, usure, creuser et remblayer, attelage, montagne) partent « tous en même temps », dans une seule version. Fable la fait vérifier par un regard indépendant AVANT de l'envoyer, vu sa taille. Pas de moyen d'aller plus vite que ×5 (ni « passer la saison », ni ×10). À la chasse, des bêtes dangereuses peuvent blesser, sans rien de sanglant. Quand on remplace un meuble par un plus riche, l'ancien peut être démonté ou déplacé ailleurs, au choix.

**Derniers réglages avant la grosse version (réponses du créateur, nuit du 25 au 26 décembre) :** quand les morceaux s'allument, ils s'allument partout, y compris dans les pays déjà commencés (âne et charrette, vrais outils — le fer reste du fer —, usure, cultures), sans rien perdre. La chasse viendra au chapitre 4, avec les niveaux. En traçant un champ, on choisit sa culture à chaque fois (le menu des cultures s'ouvre avant de tracer, les plus faciles en premier). « Ajuste le tout en fonction de mes réponses et pousse le tout ensuite. » Pour les trente niveaux (chapitre 4) : changer de rang demande la richesse et une condition visible ; on peut refuser un rang ; le niveau verrouille les objets plus riches, avec trois niveaux d'avance, et les meubles de plus de trois niveaux au-dessus du sien ne sont pas montrés du tout (ils apparaissent quand l'écart tombe à trois ou moins) ; les niveaux des étages se décideront au chapitre 5. Chaque impôt a son propre réglage : un pourcentage libre de 0 à 100 (décidé en voyant la maquette), sans plafond lié au revenu des familles. On ne perd un niveau qu'après une saison entière sous le seuil, jamais son rang. Aucune limite de terre selon le rang. La nourriture compte pour moitié si elle se garde, pas du tout si elle est fraîche. La liste des trente noms (du Quêteux au Prince) et les six rangs de cinq sont validés ; les familles affichent leur métier et un degré ; les terres reçues par lettre comptent peu à peu, sur quatre ans ; le terrain de départ vaut le même prix dans tous les pays. (Il a ensuite essayé de sortir les terres de l'avoir, puis y a renoncé en voyant le résultat : « Reviens-nous à l'ancien calcul. » Les terres COMPTENT donc dans l'avoir total, et l'avoir de départ vaut environ 7 500 pièces.)

**Chasse, roi, vassaux (réponses du créateur, nuit du 25 au 26 décembre) :** le gros gibier ne se chasse que « quand tu as acquis un titre, sinon tu ne peux pas le chasser » (compris comme un titre de noblesse, à partir de la petite noblesse ; le petit gibier reste ouvert à tous selon l'équipement). Le roi : « je te dirai au chapitre 7 ». Les fiefs des vassaux dans l'avoir : plus tard.

**Quatre-vingt-douze réponses du créateur (nuit du 25 au 26 décembre) :** il a répondu à une longue série de questions sur la suite du jeu (niveaux, familles, mariage et succession, santé, dangers, saisons, commerce, bêtes, bâtiments, ouvriers, cultures, outils, canaux, mine, catalogue…). Elles sont toutes dans **docs/REPONSES-CREATEUR.md**, qui fait foi pour les chapitres 3 à 7. À retenir d'abord, là où il s'écarte des recommandations : le niveau ne s'affiche que dans la page Royaume ; une fête au village à chaque niveau gagné ; ni buts par niveau ni bilan annuel ; pas de caravanes vers les villes, seulement le marchand ambulant ; on peut emprunter ; une vraie soif à gérer ; la charrette ne bouge que sur ordre ; le personnage peut devenir maître dans un métier ; un petit feu rare et vite éteint peut abîmer un toit de chaume ; marché hebdomadaire et marché permanent, dans une zone que le joueur trace ; mithril et runite trouvables très rarement en creusant profond, leur usage venant avec la haute noblesse.

**Maquettes des menus à venir (26 décembre) :** à la demande du créateur, tous les menus et boutons des ajouts décidés ont été dessinés à l'avance (74 écrans, dans docs/maquettes/, avec la carte « où tout se range » : toujours cinq boutons en bas, Royaume en cinq rubriques — Aujourd'hui, Mon rang, Gens, Biens, Argent). Il les a validés : « sinon tout est beau pour moi », à l'exception de la page Impôts, refaite en pourcentages. Ces maquettes servent de modèle à l'interface. La nouvelle organisation des menus se met en place avec le chapitre 4 ; les sections dont le contenu n'existe pas encore dans le jeu y sont affichées en grisé, pas cachées.

**Métiers (décision du créateur, 26 décembre) :** pas de « métiers larges » : le jeu garde ses 33 métiers précis et reçoit ceux qui manquent, chacun à son chapitre (liste complète dans docs/REPONSES-CREATEUR.md : cuisinier, couvreur, charbonnier, chaufournier, tuilier-briquetier, terrassier, maréchal-ferrant, charron, bourrelier-sellier, boucher, fromager, saunier, tonnelier, cordonnier, cordier, fileuse, herboriste, sage-femme, barbier, boutiquier, colporteur, puisatier, berger, chasseur, charretier, aubergiste, banquier, ménestrel, maître d'école, curé, garde, veneur, fauconnier, prévôt, intendant, armurier, héraut). Aucun métier n'est obligatoire pour vivre : un métier rend une chose plus rapide, meilleure, ou possible à un niveau plus riche. On devient spécialiste par ce qu'on fait le plus ; le personnage du joueur prend le tablier du métier qu'il exerce et peut devenir maître de tous, avec le temps.

**Ne rien casser d'une partie en cours (consigne du créateur, 26 décembre) :** quand une nouveauté ou un nouveau chapitre arrive, tout s'ajoute à la partie du joueur sans rien lui faire perdre — « on fait le maximum pour éviter d'avoir des impacts ». Chaque morceau doit donc convertir proprement un pays déjà commencé et se vérifier sur d'anciennes sauvegardes.

**Plusieurs niveaux sous la montagne (décision du créateur, 26 décembre) :** un SÉLECTEUR D'ÉTAGE sur le bord de l'écran (flèches haut et bas ; étages 0, −1, −2, −3), l'étage du dessus deviné en très pâle, des échelles ou des puits pour relier les niveaux, le non-creusé en noir (maquette : docs/maquettes/niveaux/niveaux-A-etages.jpg). À faire AU CHAPITRE 4, EN PRIORITÉ, juste après les trente niveaux de richesse et les rangs. Le même sélecteur servira aux étages et aux sous-sols des maisons, dont le créateur parlera au chapitre 5 : le bâtir une seule fois, de façon réutilisable. La mine du chapitre 3 reste sur un seul niveau. Avec les étages viennent DEUX FOURS À MINERAI (décision du 26 décembre) : le bas fourneau, tôt, puis le four de fondeur ; la chaîne devient mine → minerai → four, avec du charbon de bois → barres de métal → forge (foyer, soufflet, enclume) → outils, ferrures et meubles. Le charbon vient du bois (meule de charbonnier) et de la mine. Les filons sont épuisables mais généreux, et beaucoup plus au fond (un coup de pioche donne toujours 1 ; le filon dure plus longtemps). Une mine finie peut être EFFONDRÉE sur ordre (étais et lanternes en partie récupérés) : la roche redevient neuve, avec de nouveaux minerais, et l'on rouvre une entrée à côté.

**Début du chapitre 4 (consigne du créateur, 26 décembre) :** il commence dès que la grosse version de fin de chapitre 3 est en ligne, sans attendre l'approbation du chapitre 3 (les corrections du chapitre 3 continuent en parallèle) ; faire D'UN COUP cinq morceaux — (1) les trente niveaux de richesse et les rangs, (2) les étages sous la montagne avec le sélecteur, (3) la soif et les nouveaux métiers, (5) les impôts en pourcentage avec l'estime et la réputation, (11) les lieux communs (zone « commune » tracée), et les SENTIERS que le passage des gens trace dans l'herbe (herbe couchée, clairsemée, puis terre battue ; ils se referment s'ils sont délaissés ; on y marche un peu plus vite ; à bâtir sur les sentiers dans la neige déjà faits) — puis vérifier qu'il n'y a pas de bugs, pousser, et ATTENDRE ses prochains ordres avant d'aller plus loin (familles, mariage, chasse).

**Avancer par petits morceaux (consigne du créateur, 25 décembre) :** « Décortique le projet en plusieurs petits morceaux et sors les avancements au fur et à mesure si possible. » Le travail est réparti entre de nombreux sous-agents en parallèle, sur des fichiers séparés ; chaque morceau part en petite version dès qu'il tient debout (construction, tests), sans attendre les autres ; la vérification indépendante passe derrière.

**L'âne et la charrette (décision du créateur, 25 décembre) :** après le montage de la maison, ils deviennent des outils de travail. Quatre usages choisis : transporter en charrette (l'âne attelé rapporte une dizaine de charges d'un coup ; la charrette roule bien sur un chemin, mal dans l'herbe, pas en forêt dense ni sur un gué) ; porter sur son dos (l'âne bâté porte deux ou trois charges et passe partout) ; labourer les champs (avec un araire, bêcher va deux à trois fois plus vite) ; un animal à soigner (il broute seul à la belle saison, il lui faut du foin et un abri l'hiver, sinon il travaille mal). La charrette à l'arrêt reste une réserve au sec. **Les chevaux aussi, comme moyen de transport** (ajout du créateur) : une monture pour se déplacer bien plus vite sur les chemins et en terrain dégagé, et une bête de trait plus forte que l'âne ; on ne part pas avec un cheval, on l'achète (au marchand ambulant, plus tard aux familles) quand on peut le loger et le nourrir ; il coûte plus cher à entretenir.

**Apparence jour ou nuit (décision du créateur, 25 décembre, sur capture) :** « Dans le menu, avoir une version jour et nuit, lorsqu'on joue dans le noir. » Le Menu offre trois positions : Clair, Sombre, Selon l'heure du jeu (par défaut). Cela ne change que l'habillage de l'interface, jamais la lumière du monde ; le choix est retenu.

**Quand prévenir le créateur (25 décembre) :** « Juste me mentionner quand tu fais une nouvelle mise à jour, avec son contenu : tu as le droit de m'aviser. » Fable ne donne donc plus de nouvelles intermédiaires : il prévient seulement quand une nouvelle version est en ligne, avec ce qu'elle contient ; le reste se dit quand le créateur le demande, ou en cas de vrai blocage.

**Regarder et Agir (décision du créateur, 24 décembre, qui remplace « on agit dans le mode Regarder ») :** « Fais une différence entre regarder et le personnage que nous contrôlons. » Un nouveau bouton **Agir**, juste à côté de Regarder, sert à tout ce qui commande le personnage : toucher le sol pour l'y envoyer, toucher un arbre, un rocher ou un buisson pour Couper ou Ramasser, annuler un ordre. En Agir, toucher un toit fermé l'ouvre aussi ; dans une maison ouverte, le sol envoie le personnage et le mur referme le toit. **Regarder** redevient de la pure observation, comme au chapitre 2 : toits, portes, se promener partout, sans rien affecter ni donner d'ordre ; on y voit toujours le personnage. On arrive en Regarder à l'ouverture d'un pays. La barre a cinq boutons : Regarder, Agir, Construire, Royaume, Menu ; le bouton Carte est retiré, la grande carte s'ouvre en touchant une petite carte au coin de l'écran. Sous un toit fermé, un petit fanion rouge et or au faîte de la maison montre où est le personnage. Les réserves se dessinent selon ce qu'elles contiennent (approuvé) ; un tas à terre grandit d'un élément à chaque charge déposée (une personne porte une quantité maximale par voyage). Au-delà de 12 charges, un nouveau tas commence à côté. On voit sur la carte ce qu'on peut ramasser : branches tombées au pied des arbres, petites pierres au sol ; une fois ramassées elles disparaissent, puis reviennent quelques jours plus tard. Ce qui est ramassé reste du bois et de la pierre, dessinés comme aujourd'hui.

**Fin du chapitre 2 (consigne du créateur) :** une fois les morceaux en cours terminés, lancer la vérification indépendante, corriger directement les défauts trouvés sans demander d'accord pour chacun, puis pousser tout le travail dans l'application. Ne revenir vers lui que pour un vrai choix. Le premier morceau du chapitre 3, « ton personnage sur la carte » (le moteur affiche des gens en mouvement ; on touche un endroit en mode Regarder et le personnage s'y rend), ne se lance qu'après. Gués : on traverse une rivière à pied là où l'eau est peu profonde, lentement, pas en hiver ; si un pont est proche, on prend le pont. Une clôture posée en travers d'un chemin y reçoit un portail.

**Chapitre 2 validé par le créateur le 24 décembre 2026 (v2.032)**, après vérification indépendante et contre-vérification. **Le chapitre 3 est lancé** ; premier morceau : « ton personnage sur la carte ». Les numéros de version passeront à v3.NNN avec le premier morceau livré (constante CHAPITRE de scripts/application.ts). Deux briques de règles existent déjà, sans affichage : « Récolter et stocker » et les chantiers (src/simulation). La suite prévue : engager, loger et payer des ouvriers ; vendre ; la montagne.

- **Au début, le joueur est seul** : un seul personnage, le sien. Il engage d'autres gens ensuite.
- **Départ avec un petit baluchon** : quelques outils, de quoi manger une vingtaine de jours (doublé à la demande du créateur, 29 décembre), un peu de bois et quelques pièces. Assez pour bâtir un abri, pas plus.
- **Les gens marchent sur la carte** : chacun se déplace vraiment jusqu'à son travail et rapporte ce qu'il récolte à la réserve. La distance compte.
- **Qui obéit à qui** (précision du créateur) : au début, le joueur contrôle directement son paysan et lui donne des ordres précis (va couper, récolte, porte). Quand il a une famille ou des ouvriers à sa solde, c'est son personnage qui leur donne des ordres. Sans ordre, ses gens s'occupent d'eux-mêmes selon leur métier. Le reste de la population ne se commande jamais : chacun vit selon sa vocation, avec réalisme.
- **Portée de voix** : pour donner un ordre à quelqu'un à sa solde, le personnage du joueur doit être près de lui. Un ordre donné de trop loin reste en attente et se transmet à la première rencontre.
- **Ordres permanents** : un ordre peut valoir chaque jour (« tu coupes du bois ici tous les jours »), ou prendre la forme d'une liste de travaux rangés selon les besoins du joueur. La personne les suit seule jusqu'à nouvel ordre.
- **Le babillard** (idée du créateur) : un panneau d'affichage que le joueur pose sur son domaine. Il y affiche ses travaux, ponctuels ou permanents, sans avoir à rejoindre chacun. Les gens à sa solde qui n'ont plus rien à faire, et plus tard ceux qui cherchent du travail (journaliers, familles indépendantes), viennent y lire les avis et prennent celui qui leur convient.
  - Pour afficher ou changer un avis, le personnage du joueur doit se rendre au babillard, ou en charger quelqu'un de confiance (un intendant, plus tard).
  - On voit les papiers s'accumuler sur le panneau, et disparaître quand le travail est fait.
  - Plusieurs babillards possibles, chacun pour sa zone : chacun va au plus proche.
- **Le personnage du joueur travaille toujours de ses mains** tant que le joueur le veut, même devenu employeur.
- **Obéissance** : quelqu'un à sa solde obéit s'il est payé et pas à bout. Non payé, affamé ou épuisé, il travaille mal, puis s'en va, après avoir prévenu.
- **Famille du joueur** : aucune au départ. Le personnage reste seul jusqu'à l'arrivée d'autres familles, puis peut se marier dans le village (étape 4).
- **Je désigne, ils s'organisent** : le joueur marque ce qu'il faut faire (arbres à couper, champ à semer, maison à bâtir) et règle les priorités ; chacun prend la tâche la plus utile selon son métier.
- **Un chantier qui avance** : une maison tracée apparaît en chantier ; les matériaux y sont apportés et elle se monte en plusieurs jours. Un meuble arrive quand l'artisan l'a fait.
- **Sommeil et besoins** : sommeil, faim, froid en hiver, repos. Chaque besoin compte et se voit.
- **Tout le monde mange, dès le début** : il faut des réserves pour passer l'hiver.
- **Premier abri** : un abri de fortune (hutte de branches, faite en un ou deux jours avec du bois seul, où l'on dort mal et où l'on a froid), et un baluchon assez garni en paille et en pierre pour bâtir une petite cabane dans les premières semaines.
- **Baluchon** : bûches, outils, rations, pièces, paille, pierre, un sachet de graines (légumes et blé) et un sac qui garde les rations au sec.
- **Ramasser partout, couper chez soi** : on ramasse à la main sur les terres sauvages (branches, pierres, baies, osier, argile, sable, graines), mais abattre un arbre ou enlever un rocher demande de posséder l'endroit. Le terrain de départ a donc quelques arbres à ses extrémités.
- **Outils** : ils s'usent dès le début, mais on peut en fabriquer en bois, moins solides et moins efficaces que ceux du forgeron.
- **Nourriture** : mieux on mange, mieux on va ; le blé et la viande demandent un feu (et un moulin pour la farine) ; au début, on trouve de quoi manger sans feu ni moulin (fruits, baies, légumes crus).
- **Bon de terrain** (idée du créateur) : au début, un messager arrive chez le joueur avec une lettre lui donnant le droit de prendre gratuitement une certaine surface de terrain. Le bon se dépense avec le pinceau du terrain. D'autres lettres pourront suivre, comme récompenses.
- **Planches** : un paysan seul peut scier ses planches lui-même, lentement, pour ses premiers meubles.
- **Déplacer** : un meuble se déplace librement (quelqu'un le porte) ; une maison bâtie ne se déplace plus, il faut la démolir et la rebâtir.
- **Chat et chien** : bloqués jusqu'au marché ou à l'élevage.
- **Lettres du seigneur** : après le premier bon de terrain, une lettre pour la première moisson et une pour la première maison.
- **Vitraux** : la lumière colorée que les fenêtres à vitraux projettent dehors la nuit est voulue et gardée.
- **Pays d'essai** : quand la carte change, les anciens pays sont supprimés.
- **Ordre de construction** : d'abord les règles (inventaire, réserves, récolte, champs, nourriture, journées de travail), testées sans affichage.

## 10. Familles

Chaque famille a un nom, des membres, un métier, un caractère, des goûts, une fortune et un niveau de bonheur. Il y a des mariages, des naissances et des héritages. Toucher une famille montre d'où vient son argent, où il va et son prochain achat prévu.

### Décisions du créateur pour les familles (étape 4)

- **Arrivée** : les deux. Des familles se présentent d'elles-mêmes quand le lieu attire (terre libre, travail, nourriture, route), et le joueur les accepte ou les refuse ; il peut aussi en faire venir d'un métier précis en payant.
- **Installation** : sur une parcelle que le joueur leur vend ou leur loue, où elles bâtissent leur maison elles-mêmes ; ou dans une maison que le joueur a bâtie, louée ou vendue toute faite.
- **Ce qu'elles font** : paysans, artisans, commerçants, journaliers, gens de passage. Elles travaillent entre elles, achètent et vendent, embauchent, vivent leurs journées (repas, sommeil, marché, taverne, portes barrées, volets).
- **Liens avec le joueur** : commercer ; leur proposer du travail, qu'elles acceptent ou non ; leur faire des cadeaux, qui augmentent leur bonheur ; l'impôt, puis les règlements en montant en rang. Jamais d'ordres.
- **Concurrence douce** : elles vendent les mêmes choses que le joueur et font baisser les prix quand l'offre dépasse la demande, sans chercher à le ruiner.

## 11. Rangs et pouvoirs

Paysan → Fermier libre → Marchand → Bourgmestre → Baron → Comte → Roi **(noms proposés)**.

On monte selon la production, la richesse et la population. **Les pouvoirs grandissent avec le rang** : au début, aucun droit sur ce que font les autres familles, puis zones, règlements et lois. Devenir roi demande de bâtir un château. La partie continue ensuite sans fin **(proposition)**.

## 12. Difficultés

- Dettes et faillite
- Familles mécontentes qui partent : impôt trop haut, manque de nourriture ou de travail
- Hiver rude, incendie, mauvaise récolte

Préviens toujours le joueur assez tôt pour qu'il puisse réagir, et explique la cause.

## 13. Temps, festivals et interface

- Pause et vitesses x1, x2, x3. Le jeu s'arrête quand on le ferme.
- Festivals : foire de printemps, moissons, marché d'hiver, avec étals, fanions et ventes en hausse.
- Interface au pouce : barre d'outils en bas à la verticale, sur le côté à l'horizontale. Boutons d'au moins 44 px. La carte occupe la plus grande partie de l'écran.
- **Barre d'outils en cinq boutons** (décision du créateur, dès l'étape 2) : **Regarder** ; **Construire** (Bâtir, Meubler, Jardin, Routes et Terrain en onglets, le dernier utilisé se rouvre) ; **Royaume** (ressources et inventaire, puis ouvriers, familles, commerce — n'apparaît qu'à l'étape 3) ; **Carte** (mini-carte, retour à la maison, lieux trouvés) ; **Menu** (catalogue, mes pays, aide, réglages).
- **Une seule barre à la fois** (décision du créateur) : quand un outil a ses propres actions (pinceau du terrain, chose sélectionnée, objet en main…), elles prennent la place de la barre principale, avec un bouton « Retour ». Jamais deux barres côte à côte ni empilées. Le but est de dégager l'écran le plus possible : pas de boutons flottants sur la carte, rien en double.
- **Regarder ne modifie rien** (décision du créateur) : en mode Regarder, toucher un bâtiment ouvre ou referme seulement son toit, et il reste ainsi jusqu'au prochain toucher. Pour modifier, on passe par Construire (ou un appui long sur la chose, qui y mène directement).
- **Ressources à l'écran** (étape 3) : une fine bande en haut avec les pièces et les ressources de base toujours visibles ; le coût d'un objet et ce qui manque s'affichent dans le tiroir au moment de le choisir ; l'inventaire complet (61 ressources par famille, contenu et capacité des réserves) s'ouvre d'un toucher.
- **Catalogue complet** dans le jeu : chaque bâtiment, meuble, accessoire, plante et ressource, avec son dessin, son coût, son niveau et son rang.
- **Petites animations d'explication** : semer et récolter, engager, produire, vendre, céder une parcelle, percevoir l'impôt.
- Sauvegarde automatique, plusieurs parties, export et import de la partie.

## 14. Étapes

1. **Prototype de construction** : un terrain, dessin des pièces, rotation, sols, meubles, extérieur (section 7), toit qui s'efface, jour et nuit. C'est le test principal : est-ce agréable au doigt ? Le catalogue existe dès cette étape : il montre tout ce qui est déjà construit (matériaux, meubles et leurs modèles, objets d'extérieur), avec son dessin, et s'enrichit à chaque étape.
2. **Carte** : génération, achat de tuiles, routes libres, saisons.
3. **Économie de base** : récolter, engager, produire, vendre, de paysan à marchand.
4. **Familles** : parcelles vendues, impôts, richesse, maisons qui évoluent par la dépense, finitions des meubles par niveau.
5. **Vie du village** : caravanes, festivals, étages, catalogue complet, animations.
6. **Vers le trône** : bourgmestre à roi, lois, château, gestion passive.
7. **Plus tard** : lieux de prestige, petites histoires, météo, ambiance sonore.

## 15. Technique (proposition)

- TypeScript et Vite, rendu Canvas 2D ou WebGL. Aucun serveur : le jeu est un site statique publié avec GitHub Pages.
- Trois parties séparées : simulation, rendu, interface. La simulation doit tourner sans affichage, pour être testée seule.
- Contenu (ressources, meubles, plantes, recettes, seuils) dans des fichiers de données, jamais écrit en dur dans la logique.
- Carte dessinée par blocs mis en cache. Vise 60 images par seconde, et jamais sous 30 sur un téléphone moyen.
- **Application installable** (décision du créateur) : le jeu s'installe sur le téléphone depuis Chrome (« Ajouter à l'écran d'accueil »), s'ouvre en plein écran, marche hors ligne et se met à jour à chaque modification poussée sur la branche. Hébergement : GitHub Pages, **dépôt rendu public par le créateur lui-même** (il lève ainsi sa consigne de départ ; adresse non annoncée, sans mot de passe).
- Sauvegarde dans IndexedDB, avec un numéro de version pour garder les anciennes parties lisibles.
- Tests automatiques sur l'économie : l'argent ne se crée ni ne disparaît sans raison, aucune ressource négative, un village bien géré survit dix ans.

## 16. Une étape est finie quand

- Je peux y jouer sur mon téléphone, dans les deux orientations.
- Tu as regardé toi-même des captures de jour et de nuit, comparées aux images de référence.
- Les tests passent et rien n'est simulé par un faux bouton ou un texte « à venir ».
- Tu me dis en quelques lignes ce qui marche, ce qui manque et ce que tu me demandes de décider.

**Décalage des chapitres (décision du créateur, 28 décembre) :** « La dernière partie du chapitre 4 sera le chapitre 5 et tout sera décalé d'un chapitre. » Le chapitre 4 est donc ce qui est en ligne (trente niveaux et rangs, mine à étages, fours, soif, métiers, sentiers, très grand pays). Le chapitre 5 reprend le reste de l'ancien chapitre 4 : familles, impôts, estime et lieux communs, mariage et succession, chasse, élevage, argent et prêts, météo. L'ancien chapitre 5 (la vie du village) devient le 6, l'ancien 6 (vers le trône) le 7, l'ancien 7 (plus tard) le 8. ATTENTION : dans les notes écrites AVANT cette date, les numéros de chapitre à partir de 5 sont les anciens (ajouter un) ; et « au chapitre 4 » y désigne parfois ce qui est maintenant au chapitre 5 (familles, succession, chasse).
