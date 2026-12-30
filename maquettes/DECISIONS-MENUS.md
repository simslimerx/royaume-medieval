# Décisions du créateur sur les menus

Tenu à jour à chaque décision, menu par menu : ce qui change par rapport au jeu actuel. Un menu qui n'est pas listé ici reste comme il est.

La maquette : `maquettes/menus.html` (un seul fichier, à ouvrir dans un navigateur). Sa version « A » est toujours le jeu tel qu'il était le 30 décembre, relevé écran par écran.

**À appliquer.** Le 30 décembre, le créateur a autorisé tout ce qui est sous « Le standard » et « Menus arrêtés ». Il approuve ensuite page par page : chaque nouvelle page approuvée s'ajoute à « Menus arrêtés ». Ce qui est « En discussion » n'est pas à appliquer.

## Le standard de toutes les pages de Royaume (30 décembre)

Demandé par le créateur, pour Aujourd'hui, toutes les pages de Biens, et celles qui viendront (Gens, Mon rang, Argent).

- **« À faire »** : un seul nom partout pour ce qui demande quelque chose (remplace « Ce qui presse », « À ranger », « Urgent »). Tout en haut, une rangée dans un cadre rouge : « À faire » à gauche, le nombre à droite, le chevron. Fermée quand on arrive ; **ouverte d'avance seulement dans Aujourd'hui**. Absente s'il n'y a rien. Chasse n'en a pas.
- **Les boutons en double restent** : un souci peut avoir son bouton rouge dans « À faire » et aussi sur sa ligne plus bas. Le créateur les garde exprès, au cas où.
- **Le dessin au début d'une ligne** : 28 pixels partout (c'était 20, 26, 28 ou 34).
- **Pas de lien souligné** : un vrai bouton clair.
- **Sur téléphone, jamais de barre de défilement visible**, dans tout le jeu : les pages et les listes glissent au doigt (`scrollbar-width: none`). Sur ordinateur, elle reste.
- **Ce qui manque** (30 décembre) : une seule façon de le dire dans tout le jeu, « 9 / 21 » : ce que l'on a, puis en rouge et un peu plus petit ce qu'il faut, avec une petite barre rouge dessous (la part que l'on a). Remplace « il en manque 12 », « manque 35 », « 0/1, il en manque 1 ». Seulement quand il en manque ; sinon, le nombre seul.
  - Dans une case : même hauteur que les autres (50 pixels), bord rouge. Le créateur veut que trois chiffres y tiennent, « 200 / 540 », sur une seule ligne : nombre à 15 pixels, « / 540 » à 13 (13 et 11,5 sur un écran de moins de 345 pixels de large). À partir de quatre chiffres (« 41 / 1 200 »), la case garde la même taille et le texte rapetisse : 12,5 et 11 pixels, image de 24 pixels (11, 10 et 20 sur un écran de moins de 345 pixels). Le créateur ne veut pas de case plus large que les autres.
  - Toucher la case ouvre d'abord « Il en manque 12 » / « Pour tes chantiers, il en faut 21 » / **Voir** (le chantier qui attend), puis où cela se trouve. La voix lit « Planches : 9 sur 21, il en manque 12 ».
  - C'est pour les quantités : cases, coûts, listes de matériaux. Les phrases de « À faire » (« Il manque 5 jours de nourriture ») restent des phrases.
  - Vaut aussi pour les coûts dans Construire et sur un chantier ; le chantier est arrêté (voir « Un chantier en cours ») ; Construire sera montré plus tard, ne pas le refaire avant.
- **Demander « Oui »** (30 décembre) : dans tout le jeu, une question avant une dépense de 100 pièces ou plus, ou avant un geste sans retour. Sur place, juste dessous, sans fenêtre, comme pour Renvoyer : la question avec le prix, puis **Oui**. Toucher ailleurs ou refermer annule. En dessous de 100 pièces, et si cela s'annule, tout se fait au premier toucher.
- **Une chose n'est qu'à un endroit** : les collets sont dans Chasse, plus dans Outils.

## Les nouveaux noms (30 décembre)

Choisis par le créateur. À écrire partout où le joueur les lit : boutons du bas, bulle, haut des pages, Aide, phrases qui y renvoient (« dans Gens, Familles » devient « dans Gens, Voisins »). Dans ce carnet, les sections gardent l'ancien nom.

| Avant | Maintenant |
|---|---|
| Biens (bouton du bas) | **Domaine** |
| Ouvriers | **Mes gens** |
| Familles | **Voisins** |
| Échelle | **Niveaux** |
| Estime et réputation (« Estime » dans la bulle) | **Réputation** |

- Dans la page « Mes gens », la section « Mes gens : 7 pièces par jour » devient « Au travail : 7 pièces par jour », pour ne pas répéter le titre. Le retour des pages intérieures dit « Mes gens ».
- La page « Réputation » garde ses deux notes, « Estime » et « Réputation ».
- Le reste ne change pas : Aujourd'hui, Mon rang, Gens, Argent, et toutes les autres pages.

## Menus arrêtés

### Royaume, Biens, page « Chasse » (30 décembre)

Version « cases ». Compacte comme « Aujourd'hui ».

1. **La rangée d'armes**, tout en haut, sans titre : une case par équipement (Fronde, Filet, Arc, Pointes, Arc long, Épieu, Cor), son dessin et son nom court. Celles que l'on n'a pas sont en gris. En toucher une ouvre sa ligne juste dessous, une seule à la fois : « Prêt » et la jauge, ou ce qu'il manque (« Il faut un forgeron ») et **Faire**.
2. **« Gibier »** : une petite case par animal, son image, son nom, et dessous sa distance (« à 40 m »), « aucun en vue », ou « dès l’automne » hors saison (la saison où on le chasse). Toucher la case fait ce que fait « Voir » aujourd'hui.
   - D'abord ceux que l'on peut chasser, le plus proche en premier ; puis, en gris, ceux pour qui il manque une arme : « il faut : pointes de fer ».
3. **Le gros gibier** (biches, cerfs, sangliers, loups, ours), demandé par le créateur :
   - **Avant le titre d'Écuyer** : pas dans les cases ; juste sous elles, une rangée repliée « Gros gibier », « dès Écuyer, niveau 21 ».
   - **Dès le titre d'Écuyer** (`titre` vrai dans `lireChasse`) : ses cases passent dans « Gibier », mêlées aux autres et sous les mêmes règles (en gris s'il manque l'arme), et la rangée « Gros gibier » disparaît.
   - La maquette le montre sous « Une fois Écuyer » : c'est un exemple, avec un arc long déjà fait.
4. **« Ce qui aide »**, tout en bas, toujours ouverte (demandé par le créateur) : une ligne pour le chien de chasse, une pour les collets, comme aujourd'hui mais en phrases courtes ; un affût posé y a aussi sa ligne.
5. Les blessés, s'il y en a, gardent leur section, tout en haut (pas montrés dans la maquette).

### Royaume, Biens, page « Maisons » (30 décembre)

Version « lignes » (D), avec la section « À faire » de la version B. Compacte comme « Aujourd'hui ».

 Les deux cases du haut (habitants, lits prêts) disparaissent.

1. **« À faire »**, une rangée dans un cadre rouge, comme sur les autres pages (voir le standard) : le nom à gauche, le nombre de lignes à droite, le chevron. Fermée quand on arrive ; la toucher ouvre les lignes dessous, dans le même cadre. Absente s'il n'y a rien. Dedans :
   - « 1 habitant sans lit » / « Place libre dans Maison 4 » (une maison finie sans aucun lit ; sinon « Pose un lit de plus ») / **Poser** : ouvre Construire, Meubler, avec « Les lits sont dans Dormir. »
   - « Toit troué » / « Maison 2 » / **Réparer**. De même « Toit qui vieillit », « Toit brûlé », « Toit abîmé par la tempête ». Seulement quand le jeu dit que cela presse (`presse` dans `aReparer`) et que la réparation n'est pas déjà demandée.
   - Le toit d'une halle, seulement quand il presse, avec la même règle : « Toit troué » / « Halle 2 » / **Réparer**. Nulle part ailleurs dans la page.
   - « Le four est en panne » / « Zone commune 1 » / **Réparer** : le « Remettre en état » d'aujourd'hui.
2. **« Maisons : 8 lits pour 9 »** (lits prêts, puis habitants) : une ligne par logement, ceux qui ont quelque chose à régler en premier. Le nom, puis « 2 lits, toit troué », la jauge du toit (celle de l'ouvrage, en brun, si la maison est en chantier), et un seul bouton :
   - **Réparer** si le toit presse ; sinon **Meubler** s'il n'y a aucun lit ; sinon **Voir**.
   - Réparation déjà demandée : « 2 lits, toit : réparation demandée », bouton **Voir**. En chantier : l'étape, « Murs à mi-hauteur ». Hutte : « 1 place, on y dort mal ».
   - Un toit usé sans que cela presse n'a plus de bouton « Réparer » ici : on le répare depuis le petit menu de la maison, sur la carte.
3. **Une section par zone commune, vraiment séparée** (demandé par le créateur), comme les enclos dans « Bêtes » : « Zone commune 1 », « Zone commune 2 » ; « Zone commune » s'il n'y en a qu'une. Dans son cadre :
   - Une ligne par lieu qui est dans cette zone (même calcul que `lieuxCommunsDe`), ceux en panne en premier : « Le puits » / « 3 familles, au tour des Caron », sa jauge, **Voir** ; en panne : « En panne » en rouge et **Réparer**. Jamais regroupés avec ceux d'une autre zone.
   - Un numéro seulement pour deux pareils dans la même zone : « Puits 1 », « Puits 2 ». Sinon « Le puits », le même mot dans chaque zone.
   - Zone vide : « Rien encore » / « Bâtis-y un puits, un four ou un fumoir » / **Bâtir**.
   - En dernier, « Le terrain » / « 96 m² », avec **Retirer** (enlève la zone) et **Voir**.
   - Les lieux communs qui ne sont dans aucune zone (`cuisine.communs`) : une section « Hors zone », après les autres (pas montrée dans la maquette).
   - Aucune zone ni lieu : section « Lieux communs », « Aucun pour le moment » / « Un puits ou un four pour toutes les familles » / **Tracer** (Construire, Zones, Zone commune).

La maquette montre un village d'exemple, avec les phrases du jeu.

### Royaume, onglet « Aujourd’hui » (30 décembre)

Le créateur a comparé plusieurs présentations et choisi « l'essentiel d'abord ». À voir dans la maquette : Aller à…, Royaume, Aujourd'hui, « Choisi » (« Avant » est le jeu actuel).

La page, de haut en bas :

1. **Le temps**, en une ligne (nouveau) : pictogramme du jour, « Pluie le matin » en gras, à droite « demain : nuageux », et un chevron. La toucher déplie les deux lignes d'aujourd'hui (« Aujourd’hui : Pluie le matin, de 5 h à 14 h », « Demain : Nuageux »). La section « Le temps » disparaît.
2. **« À faire »** (voir le standard), ouverte d'avance, remplace « Ce qui manque ». Une ligne par sorte de problème : titre court en gras, explication en petit, et un bouton rouge qui mène là où ça se règle.
   - Hiver : « L’hiver arrive dans 3 jours » / « Il manque 5 jours de nourriture » / bouton **Ramasser** : passe en Agir, avec « Tiens le doigt sur un buisson pour cueillir ses baies. »
   - Lits : « 3 ouvriers dorment dehors » (un seul : « Colin dort dehors ») / « Un lit ou une hutte avant 3 jours » (le délai le plus court) / bouton **Loger** : ouvre Construire, Meubler, Dormir. La ligne « Il manque 1 lit » se fond dans celle-ci ; si personne ne dort dehors, elle reste seule : « Il manque 1 lit » / « Pose un lit sous un toit ».
   - Rangements pleins : « Plus de place : bois et pierre » / « Pose un bûcher et un tas de pierres » / bouton **Poser** : ouvre Construire, Jardin, Abris.
   - Pas de réserve : « Pas de réserve : fer » / « Pose un râtelier à barres » / bouton **Poser** : ouvre Construire, Meubler.
   - Les autres alertes gardent leur phrase et leur bouton d'aujourd'hui.
   - Rien à signaler : une seule ligne, « Rien ne presse aujourd’hui. »
3. **« On t’attend »** remplace « À savoir ». Phrases raccourcies : « Une lettre t’attend », « Le marchand est là jusqu’à 17 h », « Choisis tes couleurs », « Les Noël veulent Colin 4 jours, pour 50 pièces », « Tu as un fils : son prénom ? », « Thomas, 12 ans : son métier ? », « Ta fortune baisse : répare tes toits » ; la phrase entière reste lue par la voix, et se retrouve là où mène le bouton. Les autres gardent leur phrase d'aujourd'hui. Les liens « Voir » deviennent des boutons clairs qui disent ce qu'ils font : **Lire** (lettre), **Y aller** (marchand), **Choisir** (couleurs, prénom, métier d'un enfant), **Répondre** (une famille demande un ouvrier), **Voir** pour le reste. « Il n’y a rien à faire… » n'y est plus : « Toi » le dit déjà. La section disparaît si elle est vide.
4. **« Toi »** : sa propre section, avec son titre et son cadre, toujours ouverte. Même contenu qu'aujourd'hui.
5. **« Le reste »** : deux rangées, dans cet ordre.
   - **Travaux en cours** : ouverte d'avance, le nombre de travaux à droite ; mêmes lignes qu'aujourd'hui, ou « Aucun chantier, aucun champ, rien de désigné. » On peut la replier.
   - **Lettres** (leur nombre), repliée ; absente s'il n'y en a pas.

La page est compacte, à la demande du créateur : titres de section de 16 pixels avec 10 pixels au-dessus et 4 au-dessous, lignes de 44 pixels au moins avec 4 pixels d'air, texte de 14 pixels, explications de 12,5, pictogrammes de 28 (voir le standard).

Tous les boutons de la page (Ramasser, Loger, Poser, Lire, Y aller, Choisir, Répondre, Voir, Relire) ont la même petite taille, 76 sur 32 pixels (texte de 13 pixels) ; la zone qui répond au doigt reste d'au moins 44 pixels de haut, sans se voir. Ils s'alignent en une seule colonne à droite.

Disparaissent de cette page : les quatre cases du haut (habitants, lits, à manger, pièces), les sections « Réserves », « Habitants » et « Logements » (leurs onglets ne changent pas), et la section « Plus tard » avec son bouton gris « Justice ». Exception voulue par le créateur, pour cette page seulement : ailleurs, ce qui n'est pas encore fait reste montré en gris.

Sur ordinateur : la ligne du temps sur toute la largeur, puis deux colonnes.

### Royaume, Biens, page « Réserves » (30 décembre)

Version « une page ». Compacte comme « Aujourd'hui » (mêmes tailles de lignes, de titres et de boutons). De haut en bas :

1. **« À faire »** (voir le standard), fermée.
   - « Plein : bûcher et tas de pierres » / « Pose d’autres rangements » (un seul : « Pose un autre rangement ») / bouton **Poser** : ouvre Construire, Jardin, Abris.
   - « 3 tas par terre » / « Bois et pierre » / bouton **Ranger** : le « Tout ranger » d'aujourd'hui.
2. **Les ressources**, en petites cases, trois par rangée au téléphone, six sur grand écran : l'image, le nombre en gras, le nom dessous. Titres de famille raccourcis : « Matières », « Matériaux », « À manger : 22 jours », « Biens et outils ». Le lieu n'est plus écrit sous chaque nom.
   - Toucher une case ouvre dessous la liste des endroits où cette ressource se trouve : le rangement, son bâtiment ou « dehors », combien de temps elle se garde, la quantité, et **Voir**. Une seule case ouverte à la fois.
3. **« Tout montrer »**, un bouton clair au lieu d'un lien souligné : les ressources que l'on n'a pas paraissent en pâle.
4. **« Où et combien »** : deux rangées repliées.
   - **Rangements** (« 6, dont 2 pleins ») : un rangement par ligne, avec son contenu, sa jauge, « 64/40 » et **Voir**. Le nom porte le bâtiment (« Coffre, Maison 1 »). Tous les tas à terre tiennent en une ligne.
   - **Quantités à garder** (« Rien de réglé », ou « 1 réglée ») : les mêmes lignes qu'aujourd'hui, avec Régler.
5. **« Où va quoi ? »**, comme aujourd'hui, avec un bouton clair au lieu d'un lien souligné.

Disparaissent : les trois cases du haut (à manger, ressources, pièces) et les sections par bâtiment (« Maison 1 », « Dehors »), remplacées par « Rangements ».

### Royaume, les boutons de la barre du bas (30 décembre)

Version « bulle », partout pareille : toucher **Mon rang**, **Gens**, **Biens** ou **Argent** ne change plus de page tout de suite. **Aujourd'hui**, qui n'a qu'une page, s'ouvre directement comme aujourd'hui.

- **La bulle** : étroite (136 pixels au moins, selon le plus long nom), posée juste au-dessus du bouton touché, avec une pointe vers lui. Sur ordinateur et en paysage, où la barre est sur le côté, elle s'ouvre à gauche du bouton. Fond de carte, coins ronds, ombre ; l'écran derrière ne s'assombrit pas et ne bouge pas.
- **Dedans, dans cet ordre**, une ligne de 44 pixels chacun, le pictogramme puis le nom :
  - Mon rang : Rang (couronne), Échelle (flèche qui monte), Estime (étoile), Chronique (plume). « Estime et réputation » s'écrit « Estime » dans la bulle, et en entier en haut de sa page.
  - Gens : Ouvriers (personne), Métiers (marteau), Familles (deux personnes), Ma famille (cœur).
  - Biens : Réserves (réserve), Outils (marteau), Bêtes (poule), Chasse (arc), Maisons (maison).
  - Argent : Commerce (pièces), Impôts (coffre), Prêts (bourse, à dessiner).
- **La page où l'on est** est en foncé.
- **Un point rouge** sur le pictogramme quand la page demande l'attention : Rang si la fortune baisse ; Ouvriers si quelqu'un se plaint ; Ma famille si une question attend une réponse (prénom, métier) ; Réserves si un rangement est plein ; Outils si l'un est à réparer ; Bêtes si une bête manque de place ou de soins ; Maisons s'il y a moins de lits que d'habitants. Les autres : jamais. La voix lit la raison.
- **Elle s'ouvre depuis n'importe quelle page de Royaume**, par-dessus. Toucher un nom y mène et la referme. Toucher un autre bouton du bas passe à sa bulle. Toucher à côté, ou le même bouton encore, la referme sans rien faire d'autre.
- **Retoucher le bouton de la rubrique où l'on est** (demandé par le créateur) : ferme Royaume et revient à la carte, en mode **Agir**. Par exemple, **Argent** quand on est dans Commerce, Impôts ou Prêts. Pareil pour Mon rang, Gens, Domaine et Aujourd'hui, et depuis leurs pages intérieures. La bulle de cette rubrique ne s'ouvre donc plus par le bouton du bas : pour changer de page dans la même rubrique, on touche le nom en haut (« Commerce ⌄ »). Si une bulle est déjà ouverte, toucher le bouton la referme d'abord.
- **Disparaissent** : toutes les rangées d'onglets au-dessus de la barre.
- **Nouveau en haut de chaque page** : son nom avec un chevron (« Réserves ⌄ ») ; le toucher ouvre la même bulle.

### Royaume, Biens, page « Outils » (30 décembre)

Version « à faire ». Compacte comme « Aujourd'hui ». De haut en bas :

1. **« À faire »** (voir le standard), fermée. Une ligne par outil qui manque ou dont il reste moins d'un cinquième : son dessin, son nom en gras, l'état en rouge, la jauge, un bouton rouge.
   - Usé : « Marteau de bois » / « Presque fini » (au lieu de « Très usé : à réparer ») / bouton **Réparer** (nouveau sur cette page : le personnage va réparer cet outil ; aujourd'hui les gens le font d'eux-mêmes, et cela continue).
   - Qui manque : « Faux » / « Il en manque : deux bûches et trois heures » / bouton **Tailler** (le « Tailler en bois » d'aujourd'hui ; grisé dans les mêmes cas, et « Il le taille » pendant l'ouvrage).
2. **« En bon état »** (ou « Tous en bon état » quand il n'y a rien à faire) : les autres outils en petites cases, trois par rangée au téléphone, six sur grand écran : le dessin, le nom en gras, la matière dessous (« fer »), la jauge. Ces cases ne se touchent pas. Quand on a plusieurs outils de la même sorte, la case montre le meilleur.
3. **« Pêche »** : la ligne à pêche seulement. Les collets n'y sont plus : ils sont dans Chasse, « Ce qui aide », qui dit aussi combien sont tendus (« 2 sur 6 tendus »), avec **Voir** quand il y en a. « Il la noue avant de partir, avec du bois et de l’osier. » devient « Se fait seule, avec bois et osier » ; **Voir** devient un bouton comme les autres.

Les commandes en cours chez le forgeron (« … % fait »), que la maquette n'a pas pu montrer, gardent leur ligne, sous les outils.

### Royaume, Biens, page « Bêtes » (30 décembre)

Version « par enclos », avec une section « À faire » en plus, tout en haut. Compacte comme « Aujourd'hui ».

1. **« À faire »** (voir le standard), une rangée dans un cadre rouge, comme « Lettres » dans « Aujourd'hui » : « À faire » à gauche, le nombre de lignes à droite (3), puis le chevron. Absente s'il n'y a rien. Seulement ce qui ne peut pas attendre : les bêtes malades, et celles qui ont faim (jauge sous un tiers). Une ligne chacune : le dessin de la bête, le souci en gras, le nom du lieu dessous, un bouton rouge.
   - « 2 vaches malades » / « Enclos 1 » / **Soigner**.
   - « 2 cochons ont faim » / « Enclos 1 » / **Nourrir**. De même pour l'âne et le cheval (« Bayard a faim » / « Au piquet ») : aujourd'hui la page ne le dit pas.
   - Une étable ou un poulailler qui manque n'y est pas : c'est dans la section de l'enclos.
   - **Toucher la rangée « À faire »** (toute la largeur, au moins 42 pixels de haut) ouvre les lignes juste dessous, dans le même cadre ; la toucher encore les referme. Fermée quand on arrive sur la page. Pas de bouton à part, pas de phrase qui résume : le créateur n'en veut pas.
2. **Puis une section par enclos, vraiment séparée** : ses bêtes à lui, jamais additionnées avec celles d'un autre, même quand c'est la même sorte. Titre : « Enclos 1 : 9 bêtes », « Enclos 2 : 3 bêtes », « Basse-cour : 10 bêtes » (rien que des volailles). Le numéro ne paraît que s'il y a plusieurs enclos, ou plusieurs basses-cours. Enfin « Au piquet » pour l'âne et le cheval (et la charrette, que la maquette n'a pas pu montrer).
   - **Pas de bouton « Nourrir » dans le titre** : le créateur n'en veut pas. On nourrit depuis « À faire » quand des bêtes ont faim ; sinon par l'ordre « S’en occuper » du petit menu de l'enclos, qui reste.
   - D'abord ce qui manque à tout l'enclos, dit une seule fois : « 9 bêtes auront froid l’hiver » / « Bâtis-leur une étable » / **Bâtir** (ouvre Construire, Bâtir, avec « Une étable : une pièce couverte contre l’enclos, avec un râtelier à foin. ») ; pour une seule, « 1 bête aura froid l’hiver » / « Bâtis-lui une étable » ; « 10 volailles dorment dehors » / « Il faut un poulailler » / **Bâtir** (ouvre Construire, Jardin, Champs). Clôture ouverte et plus de portail suivent la même règle (pas montrés dans la maquette).
   - Puis une ligne par sorte : son dessin, « 2 vaches », l'état dessous (« En forme », ou en rouge « Malades », « Ont faim »), la jauge, et **Soigner** si elles sont malades, sinon **Voir**, comme aujourd'hui.
   - Les œufs, le lait et la laine à ramasser, écrits aujourd'hui dans la phrase, restent sous « En forme » quand il y en a.
3. **Un dessin par sorte** (nouveau ; aujourd'hui un sabot pour tous sauf les volailles) : vache, mouton, cochon, chèvre, poule, oie, cheval, âne. Les tracés sont dans `maquettes/atelier/variantes.js`, `TETES`.

Les prés à foin gardent leur ligne, dans une section à eux, après « Au piquet ».

### Royaume, Gens, page « Ouvriers » (30 décembre)

Version « lignes », avec Salaire et Renvoyer dans la fiche. Suit le standard. Les trois cases du haut (ouvriers, pièces par jour, places libres) disparaissent. De haut en bas :

1. **« À faire »**, fermée ; une ligne par plainte, avec le portrait :
   - « Colin dort dehors » / « Il partira dans 3 jours » / **Loger** (ouvre Construire, Meubler, Dormir). À plusieurs, une seule ligne : « 3 ouvriers dorment dehors » / « Ils partiront dans 3 jours », le délai le plus court.
   - « Aubin n’est pas payé » / « Tu lui dois 8 pièces » / **Payer**.
   - « a faim », « a trop froid », « est à bout de forces » / « Il partira dans 2 jours » / **Voir**.
2. **« Cherche du travail »** (« Ils cherchent du travail » à plusieurs), seulement s'il y a quelqu'un : « Guillot, maçon » / « Son salaire, en pièces par jour : » / **Engager** ; dessous, le compteur − 0 +, **Habituel : 5** (met le salaire d'usage), **Voir**. Mêmes refus qu'aujourd'hui, dits en petit sous la ligne.
3. **« Mes gens : 7 pièces par jour »** (« Mes gens » si personne n'est payé) : une ligne par personne, Toi en premier, dans l'ordre d'aujourd'hui. Portrait, « Perrin, charpentier », dessous ce qu'il fait, ou en rouge son souci en deux mots (« Dort dehors », « Pas payé », « A faim », « A trop froid », « À bout de forces »), et un chevron.
   - **La toucher ouvre sa fiche dessous**, une seule à la fois : s'il a un souci, ce qu'il fait et « Il partira dans 2 jours » ; les six jauges, trois par rangée ; Salaire (ou Famille), Dort, Chaque jour (« Bâtir, puis couper du bois ») ; puis les boutons sur une rangée : **Travaux**, **Salaire** (ou **Payer** en rouge si on lui doit), **Renvoyer**, **Voir**. Un proche n'a que Travaux et Voir ; Toi, que Voir. Des ordres qu'il n'a pas entendus : **Dire** en plus (« Aller lui dire ses ordres » d'aujourd'hui, pas montré).
   - En dernier, s'il n'y a pas de place : « Engager quelqu’un » / « Il faut un lit de plus » / **Poser**. Sinon, la phrase d'aujourd'hui.
4. **« Le reste »**, deux rangées fermées :
   - **Babillard** (« 2 avis ») : une ligne par avis, « Couper du bois » / « Chaque jour : Perrin » / **Retirer** ; « Un autre travail ? » / **Écrire** (le « Nouvel avis » d'aujourd'hui) ; « Qui le tient ? », comme aujourd'hui. **Voir** (sur la carte) et « Aller l’afficher » restent aussi. Pas de babillard : « À poser », et **Poser**.
   - **De passage** (leur nombre) : les mêmes lignes qu'aujourd'hui.

5. **Salaire et Renvoyer s'ouvrent dans la fiche** (choix C du créateur), sous la rangée de boutons ; le bouton touché est cerclé, et l'un referme l'autre. Plus de page à part pour ces deux-là.
   - **Salaire** : le compteur − 3 +, « 3 pièces par jour » (ou « Nourri et logé ») / « Tu as 1 240 pièces » / **Fixer**, qui change le salaire et referme.
   - **Renvoyer** : « Renvoyer Perrin ? » / « Il pose ce qu’il porte et s’en va » (et ce qu'on lui doit, s'il y a lieu) / **Oui**. Toucher encore **Renvoyer** referme sans rien faire.
   - **Trop loin** : Fixer ou Oui est grisé, et une ligne rouge dessous dit « Trop loin pour t’entendre » / « Va d’abord voir Colin » / **Y aller**.
6. **Travaux** et **Nouvel avis** gardent leur page, serrée, sans « De passage ». En haut, une flèche et le nom de la page (« ‹ Travaux de Perrin ») ramènent à la liste.
   - **Travaux** : « Dans l’ordre, chaque jour » (numéro, travail, « Partout », **Coin**, monter, descendre, enlever ; ou « Rien de prévu » / « Il prend ce qu’il y a à faire ») ; « Ajouter » (les mêmes choix, et « Un travail précis » replié) ; « Quand c’est fini » (Il aide ailleurs, Il se repose, et la case des entrepôts) ; « Trop loin pour t’entendre : il le saura en te croisant. » s'il y a lieu ; **Donner ces ordres**.
   - **Nouvel avis** : « Quel travail ? » ; « Comment ? », un seul cadre, une ligne chacun : Combien de fois, Pressé ?, Personnes, Où avec **Coin** ; **Afficher cet avis**.
7. **Voir** n'a pas de page : il montre la personne sur la carte, comme aujourd'hui.

La maquette montre un exemple, avec les phrases du jeu.

### Royaume, Gens, page « Métiers » (30 décembre)

Version « par besoin » (C). Suit le standard.

1. **« Ton intendant »**, en haut, comme aujourd'hui, s'il y en a un.
2. **« Pour quoi faire ? »**, un cadre, une rangée par besoin, avec un chevron. À droite : « 3 chez toi, 1 utile » (« utile » seulement s'il y en a). Nourrir est ouverte d'avance ; on peut en ouvrir plusieurs. Un métier qui viendrait s'ajouter va dans Fabriquer, sauf avis du créateur.
   - **Nourrir** : paysan, éleveur, pêcheur, jardinier, apiculteur, meunier, boulanger, brasseur, vigneron, cuisinier, boucher, berger, fromager, chasseur, saunier.
   - **Bâtir** : bûcheron, carrier, charpentier, couvreur, maçon, tailleur de pierre, terrassier, puisatier, chaufournier, tuilier-briquetier, verrier, marbrier, mineur.
   - **Transporter** : charretier, transporteur, maréchal-ferrant, charron, bourrelier-sellier.
   - **Soigner et servir** : soigneur, herboriste, barbier, ménestrel, intendant, boutiquier, banquier.
   - **Fabriquer** : vannier, tanneur, cirier, potier, tisserand, tailleur, menuisier, forgeron, tapissier, fondeur, copiste, ébéniste, brodeur, doreur, orfèvre, charbonnier, tonnelier, cordier, fileuse, armurier.
3. **Dedans**, de petites cases, trois par rangée au téléphone, six sur grand écran : d'abord ceux que l'on a (bord vert, les noms dessous : « Toi, Colin »), puis ceux qui seraient utiles en ce moment (bord rouge, « Utile »), puis les autres, le nom seul.
   - **Toucher une case** ouvre son détail dessous, un seul à la fois : ce qu'il fait, de combien, « Chez toi : » avec les noms et leur maîtrise (la maquette ne montre que les noms), « Salaire habituel : 13 pièces par jour ».
4. **« Plus tard »** (leur nombre), dernière rangée, repliée : en gris, avec ce qu'ils attendent (« Curé » / « Attend l’église »).

### Royaume, Gens, page « Familles » (30 décembre)

Version « lignes » (B), comme « Ouvriers ». Suit le standard. Les phrases du haut (familles à ton niveau, maison vide) disparaissent : elles sont dans le titre et dans « Maisons vides ».

1. **« À faire »**, fermée : une ligne par famille qui a un souci, avec son portrait. « Les Caron sont malheureux » / « Leur toit fuit » / **Aider** ; « Il leur manque 3 jours de pain » / **Donner** ; sinon la cause la plus lourde / **Voir**.
2. **« Veut venir »** (« Veulent venir » à plusieurs), seulement s'il y a une demande : « Les Morel, menuisier » / « Modeste, 5 âmes, encore 3 jours » / **Placer** (le « Choisir où » de leur petite carte : on passe sur la carte) ; dessous **Refuser** et **Voir**.
3. **« Sur tes terres : 3 sur 8 »** (familles installées, puis ce que ton niveau permet) : une ligne par famille, portrait, « Les Noël, paysan » / « Contents, pauvre, 4 âmes », ou en rouge son souci, et un chevron. Aucune : « Personne encore » / « Une famille bâtit sa maison elle-même ».
   - **La toucher ouvre sa fiche dessous**, une seule à la fois. Tout vient de `lireFamilles`, comme leur petite carte : « Bonheur : contents » avec la cause à droite et la jauge ; Bourse, Vivres (en rouge sous 8 jours), Terre, Loyer par an (ou ce qu'ils te doivent encore), Famille (les prénoms) ; pendant qu'ils bâtissent, l'avancement de leur maison. Boutons : **Aider** ou **Donner** s'il le faut, **Offrir** (gris si c'est refusé, avec la raison), **Renvoyer** (même question qu'aujourd'hui avant de le faire ; absent si la terre est à eux), **Voir**.
4. **« Le reste »**, deux rangées fermées :
   - **Maisons vides** (leur nombre), absente s'il n'y en a pas : « Maison des Petit » / « 140 pièces, encore 6 jours » / **Racheter** et **Voir** ; « Une maison à toi, vide » / « Une famille pourrait y vivre ».
   - **Faire venir une famille** (à droite « une dans 8 jours » quand le jeu le sait et que c'est sous 100 jours) : « Une annonce au babillard. Tu paies les frais de route. », puis une case par métier avec son prix ; toucher la case cloue l'annonce. Pas de babillard : « Pas encore possible » et la raison du jeu. Une annonce déjà clouée : on dit quel métier est cherché.

La maquette montre un exemple, avec les phrases du jeu.

### Royaume, Gens, page « Ma famille » (30 décembre)

Version « arbre » (C). Suit le standard. De haut en bas :

1. **« À faire »**, fermée : ce qui attend une réponse (les cartes rouges d'aujourd'hui), une ligne chacun, avec le portrait.
   - « Tu as un fils » (ou une fille) / « Choisis son prénom » ; dessous, sur une ligne : le champ, **Au hasard**, **Garder**. De même pour un enfant adopté.
   - « Thomas a 12 ans » / « Que va-t-il apprendre ? » / **Choisir** : ouvre la page Métier. S'il est doué, le dire ici.
   - Pas montrés dans la maquette, mêmes gestes qu'aujourd'hui : une lettre d'un père (**Lire**, sa page), les noces (« Dans 3 jours, à 15 h » et le choix du jour dessous), un adieu (**Sa page** devient sa fiche, **Poser sa pierre**).
2. **L'arbre**, titre « Ma famille » ou le nom de la maison : les parents s'il y en a, le couple, puis les enfants sous un trait. Portrait de 44 pixels, prénom, âge (« bébé » avant un an). Celui qui attend une réponse : prénom en rouge et point rouge. Les flèches vers les aïeux restent, au-dessus, quand il y a plusieurs générations. Plus de quatre enfants : ils passent à la ligne.
   - **Toucher un portrait ouvre sa fiche dessous**, une seule à la fois ; le toucher encore la referme. Le prénom, puis « 12 ans, attend un métier, enfant de toi et Alix ». Une rangée de boutons, qui ouvrent juste dessous, l'un refermant l'autre :
     - **Métier** (de 12 à 17 ans ; rouge s'il n'en a pas) : ouvre la page Métier.
     - **Prénom** : le champ, **Au hasard**, **Garder**.
     - **Chronique** : ses lignes (« An 1 » / « Naissance de Thomas. »), douze au plus ; absent s'il n'y en a pas.
     - **Voir** : sur la carte ; absent si la personne n'y est pas.
     - Aussi, pas montrés : la jauge de ce qu'il sait déjà, sous la phrase ; pour Toi, « Homme ou femme » tant que c'est permis ; pour un disparu, « Vécut 61 ans » et **Poser sa pierre**.
3. **« Ta maison »**, une ligne chacun :
   - « Souhaiter un enfant » / la raison ou « Une bouche de plus, et des bras plus tard » / **Souhaiter** (gris si impossible). Attendu : « Un enfant est attendu » / « Il naîtra dans 20 jours ». Souhaité : **Changer** (« Changer d’avis »). « Adopter un enfant » dessous, dès 30 ans.
   - « Passer la main » / « Un neveu ou une nièce te suivrait » / **Voir** : la page Mon héritier.
   - « Tes couleurs » / « Pas encore choisies », ou leurs noms avec le petit fanion / **Choisir** ou **Changer** : la page Mes couleurs.
   - « Nom de ta maison » (« Pas encore », ou le nom), rangée repliée : le champ, **Au hasard**, **Garder**.
   - « Qui te plaît ? », rangée repliée, seulement tant qu'on n'est pas marié : « Personne pour le moment », ou leur nombre et, dedans, les fiches d'aujourd'hui (Se promener, Offrir, Demander), serrées.
4. **Disparaissent** : « Tes enfants » (en double avec l'arbre ; leur phrase est dans la fiche), les sections « Un enfant », « Plus tard », « Tes couleurs », « Le nom de ta maison » (réunies dans « Ta maison »), et la page de chaque personne (devenue sa fiche). « Sous ton toit » (les proches) : une rangée de portraits de plus dans l'arbre, sous un trait.
5. **Les pages intérieures**, avec en haut une flèche et leur nom (« ‹ Mon héritier ») :
   - **Métier de Thomas** : « Que va-t-il apprendre ? » (« elle » pour une fille), une case par métier permis ; bord vert et les noms quand quelqu'un chez toi le sait, ceux-là en premier ; « Doué » s'il l'est. Dessous : « En vert, quelqu’un chez toi le sait : il l’apprendra mieux. » et « On peut changer plus tard, mais tout est à reprendre. »
   - **Mon héritier** : « Qui te suivra ? », une ligne chacun, « Adulte dans 6 ans », **Choisir** ou « Choisi » ; « Pour les autres » comme aujourd'hui (**Une terre**, **Une dot**) ; la raison si c'est impossible ; **Passer la main**, qui pose la même question qu'aujourd'hui avant de le faire.
   - **Mes couleurs** : le fanion et sa phrase côte à côte, les quatre dessins, les deux couleurs (une seule pour « Uni ») ; le fanion change à chaque touche ; **Prendre ces couleurs**.

Partie qui commence : l'arbre ne montre que Toi, et « À faire » est absente. Sur ordinateur : deux colonnes, comme les autres pages.

### Royaume, Mon rang, page « Rang » (30 décembre)

Suit le standard. De haut en bas :

1. **« À faire »**, fermée : « Ta fortune baisse » / « Tu descends d’un niveau dans 9 jours » / **Réparer** (ouvre Maisons ; si la cause n'est pas les toits, la cause et **Voir**) ; « Tu es devenu Manouvrier » / « Donne une fête à tes gens » / **Fêter**. Tout ce qui attend une réponse aujourd'hui (un rang proposé, un titre) y vient aussi, avec ses boutons.
2. **L'escalier**, dans un cadre : ton portrait, « Artisan », « Gens de métier, niveau 12 sur 30 » ; cinq marches, les deux d'avant, la tienne en rouge, les deux d'après en pointillé, chacune son numéro et son nom (court s'il le faut : « Maître », « Tenancier »). Dessous, « Il te manque 45 740 pièces pour le rester », sinon « Encore 61 740 pièces pour être Maître artisan ». Au premier niveau, on commence à la marche 1. **Toucher le cadre ouvre l'Échelle.**
3. **« Ton avoir : 13 760 pièces »** : une barre de couleurs, chaque part à sa vraie largeur (deux pour cent au moins) ; puis six cases, trois par rangée, un trait de la même couleur en bas : Maisons, Meubles, Terres, Bêtes, Réserves, Pièces.
   - **Toucher une case ouvre dessous ce que vaut chaque chose** (demandé par le créateur), puis une phrase courte :
     - Maisons : **une ligne par maison**, « Maison 1 » / « 2 pièces, toit de chaume » / 937 ; « Dehors » (puits, clôtures, sols) ; « Usure des toits », en rouge, en moins.
     - Bêtes : **une ligne par sorte**, « 4 moutons » / 160 ; les charrettes aussi.
     - Meubles : **un sommaire par catégorie**, celles de Construire, Meubler : « Dormir » / « 4 lits, 1 berceau » / 257.
     - Terres : celle du départ, puis chaque terre achetée. Réserves : Outils, Matériaux, Vivres. Pièces : la phrase seule.
     - Les lignes font le total de la case. Les montants de la maquette sont des exemples ; plus de dix maisons : les dix plus chères, puis « Les 14 autres ».
4. **« À poser »**, des rangées fermées : « Ouvert par ton niveau » (10), « Ensuite : Maître artisan » (13) ; dedans, une ligne par sorte avec les noms (« Meubles : 6 » / « Banc à coussins, Coffre à serrure… »), et « Tu peux déjà les poser, si tu as de quoi payer. » Un nouveau rang ensuite : le dire en premier.
5. « Triche utilisée 3 fois », en petit, tout en bas, s'il y a lieu.

**Disparaissent** : les phrases longues sous l'avoir (remplacées par le détail), la section « Plus tard » (Vassaux est en gris dans la bulle). Sur ordinateur : deux colonnes.

### Royaume, Mon rang, page « Échelle » (30 décembre)

Version « escalier » (C). Suit le standard.

1. Un cadre : « Artisan, niveau 12 » / « Ensuite, Maître artisan : 75 500 pièces » ; tout en haut de l'échelle, « Tu es tout en haut ».
2. **L'escalier**, du plus haut niveau connu au premier, groupé par rang (« Gens de métier », « Paysans libres », « Gens de peu » en titres). Une marche par niveau, collée à droite : son numéro, son nom, ce qu'elle demande. Chaque marche est un peu plus longue que celle du dessous (de 58 à 100 pour cent de la largeur) et porte la couleur de son rang, en clair.
   - **La tienne** : en rouge, plus haute, avec une ligne de plus dessous (demandée par le créateur) : ton portrait et « Toi, 13 760 pièces », ton avoir. Celles d'après : en pointillé, sans couleur. On arrive sur la page avec sa marche visible.
3. « La suite se découvre en montant. », comme aujourd'hui, avec la même limite.

Les marches ne se touchent pas. **Disparaissent** : les bandeaux de couleur pleine et « · toi ».

### Royaume, Mon rang, page « Estime et réputation » (30 décembre)

Version « deux cadres » (B). Suit le standard.

1. **« Estime »** : un cadre. Le mot et la note : « Bonne » / « Ceux qui vivent chez toi », 59 en grand à droite. Le mot : 75 et plus « Très bonne », 55 « Bonne », 45 « Ordinaire », 25 « Mauvaise », dessous « Très mauvaise ». Puis la bande de couleur et son repère.
   - Dessous, une ligne par cause, celles qui la montent d'abord : « Impôts légers » / « +7 par saison » en vert ; puis celles qui la baissent, en rouge : « Un lieu commun en panne » / « −2 par saison ». Un fait passé : « +4, il y a 6 jours ».
   - **Voir**, seulement quand on peut y faire quelque chose : lieu commun en panne (ouvre Maisons), impôts lourds (ouvre Impôts).
   - Aucune cause : « Rien ne la fait bouger » / « Elle bougera quand une famille vivra chez toi ».
2. **« Réputation »** : le même cadre, « Ce qu’on dit au loin ». Sans cause : la phrase d'aujourd'hui (« On te connaît peu… »).
3. **« Ce que cela change »** : une ligne par effet, « Les familles viennent plus vite » / « 9 % de plus ».

**Disparaissent** : « 0, 50 : ordinaire, 100 » sous la bande (la note reste dite à la voix), et les sous-titres « Ce qui la monte », « Ce qui la baisse ».

### Royaume, Mon rang, page « Chronique » (30 décembre)

Version « par année » (B). Suit le standard.

1. **« Ma maison »** ou **« Le village »**, les deux boutons d'aujourd'hui, tout en haut.
2. Le nom de la maison (ou « Ma maison », « Le village »), puis **une rangée par année**, la plus récente en haut : « An 3 », le nombre de moments, le chevron. La dernière est ouverte ; on peut en ouvrir plusieurs.
   - Dedans, une ligne par moment, le plus récent en haut, avec un dessin selon le sujet : naissance (cœur), mariage (anneaux), rang (couronne), maison ou toit (maison), quelqu'un qui arrive ou grandit (personne), le reste (plume). Un décès : une pierre, à dessiner.
3. Rien encore : « Rien encore » / « Cela s’écrira tout seul ». « Plus loin dans le passé » n'est plus nécessaire pour les années repliées ; dans une année de plus de soixante moments, il reste, en bouton clair.

### Royaume, Argent, page « Commerce » (30 décembre)

Version « cases » (B). Suit le standard. « Le marchand » et « Au village », les deux boutons d'aujourd'hui, restent tout en haut.

1. **Le marchand est là**
   - Une ligne : son portrait, « Le marchand est là » / « Il reste jusqu’à 17 h, avec 120 pièces ». Trop loin : la suite « Approche-toi pour échanger », en rouge, et **Y aller**. On le dit ici une seule fois, plus sur chaque bête.
   - Trois onglets : **Vendre**, **Acheter**, **Bêtes**.
   - **Vendre** et **Acheter** : une case par chose, trois par rangée, son image, son nom, son prix. **La toucher ouvre dessous**, une seule à la fois : « 1,5 pièce par bûche » / « Tu en as 124 » (« Il en a 12 »), le compteur, et **+ 10**. Une pastille rouge sur la case dit combien on en a pris ; elle reste quand la case se referme. Taper le nombre au clavier reste possible.
   - « Plus de 20 de la même chose : moitié prix. » (Vendre) ; « Ce que tu achètes est posé à ses pieds : tes gens le rangent. » (Acheter).
   - **Bêtes** (ses cages, derrière sa charrette, l'âne, le cheval, la charrette, réunis) : une ligne chacune, « Poule » / « 12 pièces », **Par 4** (ou **Par 2**) et **Acheter**. Impossible : la raison en court et en rouge (« Il faut un enclos », « Plus de place dans l’enclos »), boutons gris.
   - **Le total, toujours collé en bas** dans Vendre et Acheter : « Tu reçois 17 pièces » ou « Tu paies 12 pièces » / « 11 bois, 3 pain », **Vider**, **Conclure**. Vide : « Ton panier est vide », boutons gris. Trop pour lui : « Il n’a que 120 pièces ». Les avis d'aujourd'hui (jours de nourriture qui restent) se disent là aussi. Dans Bêtes, l'achat est immédiat, comme aujourd'hui : le total n'y paraît que si le panier n'est pas vide.
2. **Le marchand n'est pas là** : « Le marchand est en route » / « Il passe dans 2 jours, Été, jour 10 » ; « Il t’achèterait », les cases avec leur prix, qui ne se touchent pas ; « Il vendra », une rangée repliée « Des bêtes et une charrette ».
3. **Au village**
   - **« À faire »**, fermée : « Les Noël veulent Colin » / « 4 jours, pour 50 pièces » / **Non**, **Oui**. Colin déjà parti : une ligne à part, « Colin est chez les Noël » / « Encore 3 jours » / **Rappeler**.
   - Trois onglets : **Acheter** (une ligne par chose, « Blé, chez les Noël » / « 1,4 pièce, ils en ont 120 », le compteur ; dès un, **Payer 14** dessous) ; **Leur vendre** (une ligne par chose, et Non, Bas, Juste, Haut ; choisi, « Garder pour toi » dessous avec son compteur ; « Non » remplace « Ne plus vendre ») ; **Commander** (une ligne par meuble, « Par les Morel, en 4 jours » / **Commander** avec le prix ; en train de se faire, en premier ; personne : « Il faut un menuisier ou un forgeron » / **Chercher**, qui ouvre Voisins).
4. « Marché » est en gris dans la bulle ; la section « Plus tard » disparaît.

### Royaume, Argent, page « Impôts » (30 décembre)

Version « curseur » (B). Suit le standard.

1. **Un cadre par impôt** : « Loyer et cens », et à droite « 10 %, supportable » dans la couleur du mot (vert jusqu'à 25, doré jusqu'à 40, rouge ensuite ; « aucun » à 0). Dessous, le curseur aux trois couleurs et le compteur, qui se suivent. Puis, en petit, « Sur le revenu de la famille logée chez toi ». La maquette arrête le curseur à 60 ; dans le jeu, il va à 100, comme aujourd'hui.
2. **« Ce que cela fait »**, trois cases qui changent à chaque mouvement (`essayerImpots`) : les pièces par an ; « Les familles » (Très bien, Bien, Difficilement, Mal, ou « 2 partiraient ») ; « Estime : 59 » (« +5 par saison »). L'alerte du jeu, s'il y en a une, en ligne rouge au-dessus.
3. **Faire grâce** et **Appliquer**, côte à côte ; Appliquer est gris tant que rien n'a changé. Pendant une grâce : « Grâce : encore 5 jours », gris. La phrase dessous, en plus court.
4. Pas encore d'impôt possible, ou aucune famille : la phrase du jeu, seule.

**Disparaît** : la légende des couleurs (le mot la remplace).

### Royaume, Argent, page « Prêts » (30 décembre)

Version « lignes » (B). Suit le standard.

1. **« À faire »**, seulement si une dette est à rendre dans douze jours ou moins, ou si des voisins demandent un prêt (« Les Caron veulent 40 pièces » / **Non**, **Oui**).
2. **« Ta dette »** (« Tes dettes ») : « Le seigneur du pays : 180 pièces » / « À rendre dans 47 jours », en rouge sous douze jours, avec ce qu'il te manque. Puis une ligne chacun :
   - « Combien ? » / « Tout, ou une partie » : le compteur et **Rendre**.
   - « 12 jours de plus » / « Pour 9 pièces » / **Demander**.
   - « En garantie : armoire » / « Si tu ne rends pas, il la prend, et ne te prête plus pendant un an ». S'il prendrait aussi des marchandises, le dire ici.
   - Une lettre en route : « Réponse dans 2 jours », sans bouton.
3. **« Emprunter »** : une ligne par prêteur, « Le seigneur du pays » / « Par lettre, réponse en 3 jours », « jusqu’à 1 321 » à droite, et un chevron. Impossible : en gris, avec la raison. **La toucher ouvre la demande dessous**, une seule à la fois :
   - « Tu reçois » : le compteur, de 20 à ce qu'il prête.
   - « Ta garantie : touche ce que tu mets en jeu » : deux cases par rangée, le nom et la valeur ; choisies, elles se colorent. Six d'abord, puis « Voir plus ».
   - « Tu rendras 110 pièces » / « Dans un an ; moins si tu rends plus tôt » / **Écrire** (ou **Emprunter**), gris tant que la garantie ne suffit pas, avec « Il manque 40 pièces de garantie ».
   - Rappel court sous le bouton : ce qui est en garantie reste chez toi, mais ne peut être ni vendu ni démoli.
4. **« Tes voisins »**, s'ils te doivent quelque chose : « Les Caron » / « Te doivent encore 40 pièces » / **Effacer**.

### Le Menu (30 décembre)

Version « lignes ». La feuille du bas (à droite en paysage et sur ordinateur) reste, avec sa hauteur et sa croix ; dedans, les mêmes cadres et les mêmes lignes que dans Royaume (dessin de 28 pixels, titre, petite phrase, bouton clair de 76 pixels). La feuille glisse au doigt, sans barre visible.

1. La date, en petit et en pâle : « Automne, jour 10, année 1 ».
2. **« Ta partie »**, un cadre, trois lignes :
   - « Sauvegarder » / « Une copie, pour un autre appareil » / **Copier** : ouvre la fenêtre « Sauvegarder » (plus bas).
   - « Changer de pays » / « Celui-ci t’attendra » / **Changer** : comme aujourd'hui.
   - « Aide » / « Tous les gestes, par sujet » / **Ouvrir**.
3. **« À l’écran »**, un cadre :
   - « Apparence », et dessous les trois boutons Clair, Sombre, Selon l’heure (38 pixels de haut, le dessin à gauche du mot).
   - « Pluie et neige » / « Si le jeu ralentit, choisis Légères ou Coupées », et dessous Complètes, Légères, Coupées.
   - « Les toits » / « Pour voir dans les maisons » / **Ouvrir** ou **Fermer**, selon l'état.
4. **« Triche »**, une rangée repliée, seule dans son cadre, avec « Éteinte » ou « Allumée » à droite. La feuille garde ce qui est déplié quand un réglage change.
   - Éteinte : « Pour essayer » / « Des ressources, aller plus vite, plus de besoins » / **Allumer**. Puis, sur place et sans fenêtre : « Allumer la triche ? » / « Ton pays en gardera la marque. Tu peux l’éteindre quand tu veux. » / **Oui**.
   - Allumée, « Donner » : sept ressources en petits boutons (Bois, Pierre, Pain, Pièces, Planches, Paille, Clous) ; dessous, la recherche, qui montre à la place huit réponses au plus ; puis une seule ligne : le compteur, **+10**, **+100**, **Donner 110**.
   - « Je travaille plus vite » : Normal, ×5, ×10, ×20 ; « Mes ouvriers aussi » paraît seulement si c'est plus vite que Normal.
   - « Sans faim, ni froid, ni sommeil » : « Mon personnage », « Mes gens et mes bêtes ». En dernier, **Tout remplir** et **Éteindre**.
5. **Fermer** : la croix, toucher la carte, ou retoucher **Menu** ramène à la carte. Toucher la carte ou retoucher Menu met en mode **Agir**, comme pour les boutons de Royaume.
6. Le Menu ouvert hors d'un pays est celui de l'Atelier : voir juste après.

### Le Menu de l'Atelier (30 décembre)

Là où l'on dessine sans pays (`surLaCarte` faux). Les mêmes lignes que le Menu, sans date, sans pluie et neige, sans triche.

1. **« Le temps »** : « Heure du jour », l'heure en gras et la barre à glisser ; « Vitesse » / « En pause pendant que tu construis », avec Pause, ×1, ×2, ×3, ×5, ×10. La petite phrase ne paraît que pendant la construction.
2. **« Ta partie »** : « Catalogue » / « Tout ce que tu peux poser » / **Ouvrir** ; « Nouveau terrain » / « Vide celui-ci, tes plans restent » / **Vider** (la question du jeu, « Nouveau terrain ? », reste) ; « Mes pays » / « Ton terrain t’attendra » / **Ouvrir** ; « Sauvegarder » / **Copier** (copier seulement) ; « Aide » / **Ouvrir**.
3. **« À l’écran »** : « Apparence », puis « Les toits » / **Ouvrir** ou **Fermer**.

### Le Menu, fenêtre « Sauvegarder » (30 décembre)

Remplace « Copier ma partie » et son grand carré de texte.

- « Sauvegarder », puis « Ta partie s’enregistre toute seule sur cet appareil. Fais une copie pour la reprendre ailleurs. », **Fermer** et **Copier** (rouge).
- Après la copie : « C’est copié. Colle-la dans une note ou un message à toi-même. », et le bouton devient **Copier encore**.
- Le long texte ne paraît que si la copie échoue, pour que le joueur puisse le copier à la main.
- Quand la partie ne s'enregistre pas (`perdue`, `stockagePerdu`) ou que des réserves sont illisibles, garder la phrase d'avertissement du jeu à la place de « Ta partie s’enregistre toute seule ».

### Le Menu, page « Aide » (30 décembre)

Version « par sujet ». Le titre est « Aide » (au lieu de « Les gestes » et « Clavier et souris »).

1. **La recherche**, tout en haut : « Chercher : clôture, pain, impôts ». Elle cherche dans les titres puis dans les textes, sans tenir compte des accents. Dessous, « 5 réponses » et les gestes trouvés, ceux du titre en premier ; « Rien de ce nom » sinon. Vide, on revoit les sujets.
2. **Un cadre, une rangée repliée par sujet** : son dessin, son nom, le nombre de gestes, le chevron. Dedans, une rangée par geste ; la toucher ouvre son dessin (92 pixels, voir le point 5) et son texte d'aujourd'hui. Plusieurs peuvent rester ouvertes.
3. Les dix sujets, dans cet ordre :
   - **Commander** (8) : Agir : l’envoyer quelque part ; Agir : tenir le doigt ; Récolter et ranger ; Paille, osier, argile, racines ; Pendant qu’il travaille ; Le royaume ; Revenir en arrière ; Le temps.
   - **La carte** (5) : Se repérer ; Visiter une maison ; Portes et volets ; Bouger la carte ; Zoomer.
   - **Bâtir et meubler** (16) : Bâtir ta maison ; Tracer des murs ; Fermer une maison ; Tirer un mur ou un coin ; Retoucher un mur ; Halle, galerie, porche ; Peindre un sol ; Agrandir, couper en deux ; Aimant ; Porte ou fenêtre ; Poser un meuble ; À quoi sert un meuble ; Bouger toute la maison ; Tourner ; Écrire une pancarte ; Modifier une chose.
   - **Terrain et clôtures** (6) : Agrandir ton terrain ; Débroussailler ; Bâtir un pont ; Une zone commune ; Tracer une clôture ; Portails.
   - **Manger et cultiver** (9) : Garder au sec, trier ; Manger, dormir, avoir chaud ; Cultiver un champ ; Farine, pain, bière, toile et pots ; Les ruches ; Le temps qu’il fait ; La gelée et le foin mouillé ; Faire du foin ; Un rhume.
   - **Bêtes et chasse** (6) : Élever des poules ; Élever des troupeaux ; Ce que donnent les troupeaux ; Le cuir, le fil, le fromage ; Chasser ; Le gros gibier.
   - **Ouvriers et réserves** (5) : Engager quelqu’un ; Le babillard ; Un entrepôt ; Fabriquer ce qui manque ; Les transporteurs.
   - **Voisins** (10) : Une famille se présente ; Leur donner une terre ; Tes voisins vivent leur vie ; Ce que vivent les familles ; Artisans et clients ; Leur maison s’embellit ; Une maison laissée ; Boutiquier, barbier, banquier ; Un ouvrier fonde une famille ; Le village vit aussi.
   - **Ma famille** (5) : Faire sa cour ; Les noces ; Les enfants ; L’âge et la chronique ; Passer la main.
   - **Argent et rang** (8) : Ta caravane ; L’argent au village ; Les impôts ; Emprunter ; Prêter aux familles ; Tes couleurs ; Estime et réputation ; Vendre et acheter.
   Un geste ajouté plus tard va dans le sujet le plus proche.
4. **Sur ordinateur**, un onzième sujet, « Clavier et souris », avec les sections d'aujourd'hui, une rangée chacune.
5. **De nouvelles images** (demandé par le créateur), genre **« la vraie carte »** : chaque geste montre un morceau du vrai jeu, vu de haut, tel que le jeu le dessine (maisons, clôtures, arbres, champs), avec par-dessus ce qu'il faut faire.
   - Le morceau est dessiné par le moteur du jeu, sur une petite scène préparée pour ce geste ; aucune image venue d'ailleurs. Choisir une scène claire et simple : une seule chose au milieu, pas de bulle « ! », pas de monde autour. L'éclaircir un peu (environ 30 % dans la maquette), sinon elle est trop sombre en petit.
   - Par-dessus, toujours les mêmes signes : une main blanche au trait d'encre, un rond clair au bout du doigt, un trait blanc pour ce que l'on trace, pointillé pour ce qui reste à tracer, un point rouge pour chaque coin touché, un petit panneau de parchemin pour un menu qui s'ouvre.
   - 100 sur 70, lisible à 92 pixels de large, coins ronds et bord d'encre ; un peu assombri en apparence sombre.
   - La maquette en montre quatre (« Les dessins de l'Aide ») : Tracer des murs, Élever des poules (dans le jeu, y mettre de vraies poules), Agir : tenir le doigt, Cultiver un champ. En montrer une dizaine au créateur avant de faire les 78.
6. Écrire les nouveaux noms dans les textes (Domaine, Mes gens, Voisins, Niveaux, Réputation).

### La carte, « Le temps qu'il fait » (30 décembre)

La petite fiche sous l'heure. Version « lignes », que le créateur a voulue plus compacte : pas de cadre dans la fiche, des lignes séparées par un trait fin.

- **La fiche** : 316 pixels de large au plus, marges de 6 et 10 pixels, la croix en haut à droite (on garde ses 44 pixels à toucher). Elle s'ouvre et se ferme comme aujourd'hui.
- **Le titre** : la saison, le jour et l'année, « Automne, jour 10, an 1 » (l'année demandée par le créateur, pour savoir depuis combien de temps il joue, sur téléphone aussi) ; à côté, en petit et en pâle, « l’hiver dans 3 jours » (« demain » le dernier jour). Il passe dessous si la place manque.
- **Une ligne par jour**, de 34 pixels au moins : dessin de 24 pixels, titre de 13,5 pixels, petite phrase de 12 pixels, chacun sur une seule ligne.
  - « Aujourd’hui : pluie jusqu’à 14 h » si elle a commencé ; « pluie de 13 h à 18 h » si elle est à venir ; « pluie, c’est fini » après. Sans heures : « nuageux ».
  - « Demain : nuageux ».
  - Dessous, ce que cela change (`EFFETS`), en plus court : pluie, « Bon pour les champs, ouvrage ralenti » ; orage, « On s’abrite, sentiers boueux après » ; tempête, « On s’abrite, gare aux toits de chaume » ; vent, « Le foin sèche deux fois plus vite » ; neige, « Ouvrage ralenti dehors ». Rien sinon.
- **Puis une ligne par chose à savoir** (`lignesDuCiel`), ce qui presse en premier :
  - Gelée, en rouge : « Il va geler cette nuit » / « Les jeunes pousses craignent » / **Couvrir**. Nouveau : le bouton couvre de paille les champs qui craignent (l'ordre de `offresCiel`, pour chacun). Pas de bouton s'il n'y a pas de champ à couvrir ou pas de paille ; une fois demandé, « Il couvre tes champs », sans bouton.
  - Tempête et temps sec : la première phrase du jeu en titre, la suite dessous.
  - Boue : « La terre colle » / « Reste sur le gravier et les pavés ».
  - Jours tranquilles : « Encore 3 jours tranquilles » / « Ni pluie ni gros temps ».

La maquette montre un jour de pluie, et un matin de printemps où il va geler (exemple).

### Royaume, Domaine, régler les quantités à garder (30 décembre)

L'écran d'un lieu (`entrepots.ts`, `ecran`), ouvert par **Régler** dans Réserves ou par le petit menu du lieu. Version « lignes ».

1. **En haut, sur une ligne** : la flèche de retour vers Réserves, le nom du lieu (« Grenier sur pilotis », sans « : quantités à garder »), et **Voir** en bouton clair.
2. **La place** : « Place prise : 59 sur 100 » et sa jauge ; « Plein : 64 pour 40 », jauge rouge, quand il n'y a plus de place.
3. **« À garder »**, un cadre, une ligne par ressource :
   - Son image de 28 pixels, son nom avec un petit chevron, et dessous ce qu'il y a : « 18 », ou « 41 / 60 » avec la barre rouge s'il en manque (voir « Ce qui manque » dans le standard).
   - À droite, tout de suite, le compteur − 60 +. Toucher le nombre permet de l'écrire au clavier ; tenir − ou + va plus vite, avec les crans du jeu. La barre à glisser disparaît.
   - Toucher le nom ouvre dessous, une ressource à la fois : « Au plus » / « Sans limite » / **Limiter** (puis un compteur, « Le reste va ailleurs », et **Libre**) ; « Ne plus garder » / « Ce qui est là reste là » / **Retirer**. Les phrases du jeu (en route, en attente, « Se fabrique ici ») y vont aussi. Mais quand c'est au joueur de faire quelque chose, la phrase se montre tout de suite, en rouge, sous la ligne : « Pour les briques, il faut une meule à briques. » (P3).
   - En dernier, la rangée repliée **« Ajouter »**, avec le nombre de ressources possibles : un petit bouton chacune, image et nom, ce qui est déjà là en premier avec sa quantité (« Bois, 64 »). En toucher une l'ajoute et referme la rangée.
   - Rien de réglé : « Rien de réglé. Choisis ce que tu veux toujours avoir ici. », puis « Ajouter ».
4. **Deux boutons côte à côte** : **Remplir maintenant**, en rouge, seulement s'il manque quelque chose ; **Garder ce qu’il y a**, clair (le « Garder ce qu’il y a aujourd’hui » du jeu).
5. **Un cadre de rangées repliées** : « Remplir ce lieu », avec le choix à droite (« Normal »), et dedans En dernier, Normal, En premier ; « Comment ça marche », l'explication du jeu en trois phrases courtes.
6. Les rangements à cases ont une section de plus, entre la place et « À garder » : voir « un rangement à cases », juste après.

La maquette montre un grenier où il manque du blé (exemple).

### Royaume, Domaine, un rangement à cases (30 décembre)

Version « par ressource ». Pour les lieux qui ont des cases (aire de dépôt, dépôts, casiers). Remplace « Quoi dans chaque case ? » et sa longue explication ; le reste de la page est celui de « régler les quantités à garder ».

1. **Le titre** : « 10 cases, 3 libres ».
2. **Une rangée de petites cases** (dix par ligne), à regarder seulement : l'image de ce qu'il y a, un fond vert qui monte selon ce qu'elle contient ; une case libre est en pointillés.
3. **Une ligne par ressource** : image, nom, « 72 sur 80 » (tout ce que ses cases contiennent, sur ce qu'elles peuvent garder), et le compteur − 2 + qui dit **combien de cases** elle a.
   - **+** lui donne une case libre (`reglerCase`) ; gris s'il n'y en a plus.
   - **−** lui en retire une, la moins pleine d'abord. Si elle n'est pas vide, rien ne bouge et la ligne le dit : « Une case sera libre quand elle sera vide » (P1).
   - Une case libre qui s'est remplie toute seule compte comme une case de cette ressource.
4. **« Donner une case »**, une rangée repliée, « 3 libres » : un bouton par ressource, image et nom ; en toucher une lui donne une case libre.
5. Plusieurs casiers d'une seule case dans le même lieu : une seule section, « Casier de rangement : 6 cases, 4 libres » (P2). Deux aires de dépôt : une section chacune, avec son numéro.

### Royaume, Aujourd'hui, lire une lettre (30 décembre)

Version « cadeau d'abord ». Le parchemin et son sceau restent, bien plus courts.

1. Le titre (« Ta première maison »), et dessous, en petit, qui écrit et quand : « Le seigneur du pays, printemps, jour 4 ».
2. **Ce que la lettre donne**, dans son cadre en pointillés : « 100 mètres carrés gratuits » / « Un carré de 10 mètres sur 10 ». Une lettre sans cadeau montre à la place sa première phrase qui dit quelque chose, pas le salut (P4).
3. **« Lire la lettre »**, une rangée repliée ; la toucher déplie tout le texte dans le parchemin, avec la grande lettre du début et la signature. S'il est long, il glisse au doigt, sans barre visible.
4. **Les boutons, côte à côte** : **Plus tard** (clair) et le bouton rouge de la lettre (**Choisir ma terre**). Sans cadeau, ou déjà utilisé : **Refermer** seul. « Le bon ne se perd pas » se lit à la voix sur Plus tard.
5. En paysage et sur ordinateur, le même parchemin étroit (420 pixels), au milieu. De même pour les lettres que l'on relit.
6. **« Mon arrivée »**, le récit du tout début, n'est pas repliée : tout le texte est ouvert, avec un seul bouton (P5).

### La carte, les petits menus (30 décembre)

Ce qui s'ouvre en Agir quand on tient le doigt sur une chose (`roulette.ts`, `rouleau.ts`). Version « deux lignes ». Le geste ne change pas : tenir, glisser jusqu'à une ligne et lever le doigt, ou lever d'abord puis toucher. Vaut aussi pour les menus qu'une ligne ouvre (l'eau, la trousse, « Que semer ? »).

- **La carte** : 236 pixels de large, coins de 14 pixels, ombre comme la bulle de Royaume. Elle reste entière à l'écran.
- **En haut** : le nom en entier, jamais coupé (« Le marchand ambulant »), et dessous ce qu'il faut savoir, une chose par ligne : « Charpentier, 39 ans » / « S’occupe de son ouvrage » ; « Donnera environ 9 paniers de légumes… ». « Le jeu est en pause », en pâle, au lieu d'« En pause ». La loupe et la croix restent à droite.
- **Une action, deux lignes** (44 pixels au moins) : l'image de 26 pixels, le nom en gras, et dessous ce qu'elle donne et combien de temps : « Couper » / « 7 bûches, 12 h » (au lieu de « 7 · 12 h ») ; « Réparer » / « 5 bottes de paille, 2 h ». Sans chiffre, quelques mots sur une seule ligne : « Un travail » / « Puis touche la chose » ; « Conduire » / « Puis touche l’endroit » ; « Quantités à garder » / « Ce que tes gens regarnissent ». La phrase entière du jeu reste à la voix.
  - Un état a sa jauge dessous : « Le toit » / « Patiné ». Une action impossible : nom et image pâles, la raison en rouge, « Pleine ». Une ligne qui ouvre un autre menu garde son chevron.
- **Plus de cinq actions** : les quatre plus utiles, puis une rangée repliée **« Le reste »**, avec le nombre. Pour un ouvrier : Un travail, Son eau, Chaque jour, Salaire ; le reste : métier, leçon, trousse, renvoyer. Plus de liste à faire défiler dans la carte, ni de petite barre à droite. En glissant le doigt sans le lever, s'arrêter sur « Le reste » l'ouvre.
- **En bas**, les gestes simples en petits boutons clairs, image et mot : Dedans, Aller, Modifier, Viens.
- La carte d'une famille a sa propre section. Celle d'une rencontre aussi.

### La carte, le haut de l'écran (30 décembre)

Version « deux rangées », partout où l'on voit la carte. Le haut couvre 88 pixels avec un message, au lieu de 204.

1. **Première rangée**, 42 pixels (c'était 48) : l'heure, Pause, les quatre réserves. Sous l'heure, la date avec l'**année**, demandée par le créateur : « Automne 10, an 1 » (« jour » s'enlève pour que cela tienne).
2. **Seconde rangée**, 38 pixels :
   - À gauche, les sept petites barres, plus courtes, toutes visibles ; la première, jaune, reste l'Estime. Toucher ouvre « Ce que je fais », comme aujourd'hui.
   - À droite, sur la place qui reste, **le message** : son image, deux lignes de texte au plus, et au bout « 1/3 » en rouge, qui passe au suivant. Remplace la grande carte et le bouton « Suivant (1 sur 3) ». On l'écarte toujours en le glissant de côté.
   - Une alerte grave garde son bord rouge et son bouton, dans la même place : voir « L'alerte grave, en haut de la carte ».
3. **Les réserves, « À déplier »** (choisi après, remplace le toucher qui menait aux Réserves). La barre garde ses quatre nombres et reçoit une petite flèche rouge au bout, à droite.
   - Toucher la barre ouvre un **tiroir juste dessous**, sur la carte, sans la quitter : des cases toutes de la même largeur, quatre par rangée. Dans chaque case : l'image, le nombre, le nom.
   - Les quatre de la barre d'abord (Bois, Pierre, Nourriture en jours, Pièces), puis ce que l'on a, puis ce que l'on n'a pas, en pâle, avec 0. Trois rangées au plus : 12 cases.
   - En bas, un bouton sur toute la largeur, **« Voir les réserves »**, mène à Royaume, Domaine, Réserves.
   - Retoucher la barre, ou toucher ailleurs, ferme le tiroir. La flèche se retourne quand il est ouvert. Il passe par-dessus les petites barres et le message.
   - Une réserve qui manque reste rouge, dans la barre comme dans le tiroir. Avec un clavier et une souris : le même tiroir, 348 pixels de large, en haut à gauche.
4. La bulle de conseil (« Touche le sol pour l’y envoyer… ») se met dessous, comme aujourd'hui.
5. Avec un clavier et une souris, les mêmes deux rangées, en haut à gauche ; le message a 290 pixels de large.

### « Ce que je fais » (30 décembre)

Version « Petite bulle » : la carte qui s'ouvre en touchant les petites barres. 236 pixels de large, juste sous elles, sur téléphone comme sur ordinateur ; la carte du pays reste visible à droite.

1. **En haut, le travail du moment**, à la place du titre « Ce que je fais » : son image, son nom, sa barre et « 40 % », une petite flèche (toucher ouvre Voir, Plus tard, Oublier), la croix au bout. Rien à faire : « Attend du travail », et dessous « Tiens le doigt sur un arbre ou un champ ».
2. **Ensuite**, une ligne repliée avec le nombre d'ouvrages (« 3 »), ou « Rien ». Dépliée, une ligne par ouvrage : le numéro (celui de la carte), l'image, le nom. Dessous, en rouge, ce qui manque (« Il manque 2 lingots de fer »), au lieu de « Attend ». Les chantiers qu'il fait de lui-même suivent, sans numéro : « 2 %, de lui-même ».
   - Toucher un ouvrage ouvre ses boutons sur place, deux par rangée : **Voir**, **Plus tôt**, **Plus tard**, **Oublier** (en rouge). Un seul ouvert à la fois. Un chantier fait de lui-même n'a que **Voir**.
   - « Avant » et « Après » deviennent « Plus tôt » et « Plus tard ». « D'abord » s'enlève.
3. **De lui-même**, repliée, dit ce qui est allumé (« Range », « Range, Fabrique », ou « Rien »). Dépliée, deux interrupteurs au lieu des cases à cocher : « Ranger ce qui traîne », « Fabriquer ce qui manque ». Les mêmes réglages qu'aujourd'hui.
4. **Besoins** et **Outils** : deux lignes avec une flèche, qui ouvrent les mêmes pages qu'aujourd'hui.
5. **« Planches » (scier des planches) s'enlève d'ici**, demandé par le créateur. On scie toujours des planches en touchant un tas de bûches ou un bûcher (petit menu, « Scier des planches »), et les chantiers en font scier d'eux-mêmes.
6. **Tout arrêter**, en rouge, tout en bas, seulement s'il a des ordres. Pendant un voyage sans ordre, « Arrêter le voyage », comme aujourd'hui (pas montré au créateur).
7. Si la bulle est trop haute, le milieu glisse, sans barre visible ; le haut et « Tout arrêter » restent en place.

### Un chantier en cours, quand on le touche (30 décembre)

Le créateur garde la version du jeu, dans le même ordre, avec les standards. Dans la maquette : « Aller à… », Un chantier en cours (deux maisons, un puits).

1. Le petit menu de 236 pixels, comme les autres. **En haut** : le nom, dessous l'avancement (« Étape 3 sur 10 », ou « Creusement, 0 % » pour ce qui n'a pas d'étapes), la loupe « Détails » et la croix. Le « 0 % » ou « Étape 2/10 » à côté de la loupe s'enlève.
2. **Les matériaux de l'étape, en cases** toutes de la même largeur, trois par rangée, 58 pixels de haut : l'image, « 29 / 40 » et une petite barre verte. Tout est là : le nombre seul, puis « Sur place ».
   - Il en manque vraiment (on n'en a nulle part assez) : la case est bordée de rouge et **les deux chiffres sont rouges**. En route ou en réserve : pas de rouge.
   - **La phrase « Il manque 1 barre de fer : le marchand en vend » s'enlève du petit menu**, demandé par le créateur. Elle reste dans « Détails ». La voix lit toujours « Fer : 0 sur 1, il en manque 1 ».
   - Une autre raison qui arrête le chantier (un métier, un toit, un sol) ne se lit pas dans une case : elle garde sa phrase, en rouge. Pas montré au créateur.
3. **Y travailler, Priorité, Abandonner** : une ligne chacun, 38 pixels, seulement le dessin et le nom. **Pas de texte dessous**, demandé par le créateur. Exception, acceptée par le créateur : une action impossible garde sa raison dessous. Les autres petits menus de la carte gardent leurs deux lignes.
4. **Aller** et **Modifier** : les deux boutons du bas, comme dans les autres petits menus.
5. « Détails » reste la page d'aujourd'hui.

Aussi, en haut de l'écran : le mot « Soif » (ou un autre besoin) à côté des petites barres s'efface quand il y a un message à droite, sinon il passe dessous. La goutte orange reste.

### Construire, au complet (30 décembre)

Approuvé par le créateur (« J'approuve Construire »). **Remplace les onglets Bâtir, Meubler, Jardin et Terrain** par un seul tiroir. À voir dans la maquette : « Le mode Construire », version « Choisi » (code : `modeK`, `catalogueK`, `modifierK`, `tracerK`, `peindreK` dans `maquettes/atelier/variantes.js`). Les règles du jeu, les prix et les niveaux ne changent pas.

**1. Le tiroir**
- Ni titre ni croix : la petite poignée, puis une rangée : « À faire » (cadre rouge, fermé, son nombre) et, **à sa droite, la loupe**. Ouverte, on écrit à la place de « À faire » ; la croix, ou une section touchée, la referme. Rien trouvé : « Rien de ce nom ». Une chose rangée à deux endroits ne sort qu'une fois.
- « À faire » s'ouvre sur place, avec **Poser** (« Un lit de plus » / « Colin dort dehors »).
- **Les sections, sur une rangée qui glisse**, dans cet ordre : Récents, Maison, Zones, Dormir, Manger, Ranger, Cuisiner, Travailler, Décorer, Abris, Ateliers, Champs, Arbres, Fleurs, Clôtures, Village, Terrain. Une icône, un mot. Aucune barre de défilement visible.
  - **Récents** : les 8 dernières choses bâties, la plus récente d'abord.
  - **Maison** : Maison (les plans), Mur, Sol, Toit, Porte, Fenêtre, Portillon.
  - **Zones** : l'endroit où l'on trace des limites, dit par le créateur. **Mon terrain** (une seule case pour Agrandir et Rendre, deux lignes dans la liste) et **Zone commune**. Une nouvelle sorte de zone irait là ; pas de bâtiment.
  - **Ateliers** : fours, moulin, tannerie, marbrerie, charrois, meule à affûter ; ils sortent de Village et de Champs.
  - **Champs** : Champ en premier, avec ses cultures et le pré à foin.
  - **Terrain** : Défricher, Creuser, Combler, Pont, Mine, Carrière, Demeure creusée.
- **Les cases** : la grande image du jeu, le nombre de modèles dans le coin, et **seulement le nom** dessous (ni « Possible », ni « Manque clous », ni métier). Deux rangées qui glissent de droite à gauche ; à l'ordinateur, une grille. Chaque outil de Terrain et de Zones a son image, dessinée avec l'herbe, l'eau, la forêt et la roche du jeu (`maquettes/atelier/releve/terrain.cjs`).
- La maquette montre aussi, en pâle, ce qui est au-dessus du niveau du joueur : c'était pour que le créateur voie tout. **Dans le jeu, la règle d'aujourd'hui reste** (rien au-delà de trois niveaux d'avance).

**2. La liste d'une case**
- Elle prend la place des cases, dans le tiroir : une ligne par modèle (image, nom, « Possible » ou ce qui manque, « i »). Quatre lignes visibles, on déroule vers le bas.
- Dessous : le nom, le temps, le prix en cases (« 9 / 16 » et bord rouges s'il en manque), les couvertures d'un lit, puis la flèche de retour et le bouton rouge : **Placer**, **Peindre** ou **Tracer**.
- « i » ouvre ce que la chose change, dans la même liste.

**3. Sortir et revenir**
- Glisser de gauche à droite, ou la flèche : du « i » à la liste, de la liste aux cases.
- Toucher l'herbe, ou retoucher Construire : retour en Agir. Toucher une chose bâtie : son petit menu (point 7).

**4. Placer** : le tiroir se ferme ; une ligne au-dessus de la barre dit le nom et le prix ; la barre devient Annuler, Tourner, **Bâtir**.

**5. Peindre** (Champ, Sol, Mon terrain, Défricher, Creuser, Combler, Mine, Carrière, Demeure creusée)
- Le doigt peint. Une ligne au-dessus de la barre : le nom, la surface, le coût, et ce que l'on récoltera pour un champ (« 59 m² », graines 3, légumes +32). En rouge sur la carte : là où c'est impossible ; si tout est impossible, la ligne dit pourquoi en quelques mots.
- La barre : Annuler, le pinceau avec sa largeur (« 3 m », on touche pour changer), Gomme, et l'action : Semer (Garder pour un pré), Bâtir, Acheter, Rendre, Couper, Creuser, Combler. L'action reste éteinte tant que rien n'est possible.
- Largeurs : Champ, Mon terrain, Défricher 1, 3, 7 m ; Creuser, Combler 1, 2, 3, 5 m ; Sol 1, 2, 3, 4 m, et 0,5 m comme aujourd'hui ; Carrière, Demeure 1, 2, 3 m ; Mine 1 m, l'étage se choisit comme aujourd'hui.
- Sol a aussi **Remplir** (une pièce ou une cour fermée, d'un toucher). Creuser a aussi **Acheter**, quand on peint hors de sa terre.
- Mine, Carrière, Demeure : la ligne dit aussi le bois et ce que l'on en tire, comme aujourd'hui. Pas essayées dans la maquette, dont la carte n'a pas de montagne.
- **Zone commune** se trace en rectangle ; la barre : Annuler, Tracer.

**6. Tracer** (Mur, Clôture, Haie, Bordure, Vigne, Pont)
- On glisse d'un coin à l'autre, ou l'on touche chaque coin. La longueur se lit sur le trait ; la ligne dit les mètres et le coût. La barre : Annuler, Bâtir.
- **Pont** a en plus **Largeur** (1 à 4 m) : au-dessus de l'eau seulement, 30 m au plus ; le prix suit la longueur et la largeur (le prix de la fiche vaut pour un mètre, sur 2 m de large).

**7. Modifier ce qui existe**
- Toucher une chose bâtie l'entoure et ouvre son petit menu juste à côté : le nom, la taille, puis des cases (une icône, un mot, sur une ligne). Ce qui enlève est rouge, en dernier. La croix rouvre le tiroir.
- **Maison** : Murs, Sol, Toit, Volets, Agrandir, Copier, Plan, Démolir. Bâtie, elle ne se déplace pas (règle d'aujourd'hui) ; seulement tracée, elle a en plus Déplacer.
- **Mur** : Porte, Fenêtre, Passage, Plier, Matière, Démolir ; un mur libre garde muret, poteaux et mur plein.
- **Porte, fenêtre** : Modèle, Sans porte (une porte), Enlever. **Clôture** : Modèle, Portail, Copier, Enlever. **Portail** : ses réglages d'aujourd'hui.
- **Objet** : Déplacer (Tourner est dedans), Modèle s'il y en a plusieurs, Copier, Enlever, et Écrire pour ce qui porte un texte.
- **Champ, sol, mur** : Continuer (le pinceau ou le tracé se rouvre), Enlever. **Arbre** : Couper.
- Murs, Sol, Toit, Matière, Modèle, Porte et Fenêtre ouvrent la liste du point 2, avec le prix **pour toute la chose** (« 20 m de mur ») ; le bouton dit **Changer** ou **Poser** ; la flèche revient au petit menu.
- Agrandir et Plier : on tire un coin ou un mur ; la ligne dit la surface et le coût. **Le prix doit compter les murs, le sol et le toit** ; la maquette ne compte que les murs.
- Démolir et Enlever se font tout de suite, sans question.

**8. Partout** : « Annuler », en haut, défait le dernier geste. Pendant qu'on place, peint, trace ou déplace, la petite carte ronde se cache. Textes sur une seule ligne, pas de lien souligné.

**Ce que cela change ailleurs** : les boutons de Royaume et d'« À faire » qui ouvraient un onglet de Construire ouvrent la section voulue (un lit : Dormir ; un rangement : Ranger ; « Tracer » un lieu commun : Zones, Zone commune). Les pages de l'Aide qui disent « onglet Bâtir », « onglet Terrain » sont à récrire.

### La carte d'une famille, quand on la touche (30 décembre)

Approuvée par le créateur (« J'approuve la famille »), version « En cases ». C'est `carteFamille.ts`. Rien ne change aux règles. Maquette : « Une famille », « Une famille qui veut venir », « Une famille malheureuse », « Une maison laissée » (code : `carteFam`, `CAS_F` dans `maquettes/atelier/variantes.js`). Les noms et les chiffres d'exemple sont inventés.

1. **La carte** : 264 pixels de large, coins de 14 pixels, à la même place qu'aujourd'hui. **En haut** : le portrait, le nom, dessous « Paysan, 4 âmes », puis le « i » et la croix.
2. **Ce qu'ils demandent, juste dessous, encadré en rouge** : une ligne en gras, une ligne dessous, deux boutons. Remplace la phrase et les boutons du bas.
   - Ils veulent quelqu'un : « Ils veulent Colin 4 jours » / « Contre 50 pièces » : Refuser, Accepter.
   - Ils ont faim : « Il leur manque 3 jours de pain » / « Tu en as pour 22 jours » : Refuser, Donner (éteint si l'on n'a rien à donner).
   - Ils veulent emprunter : « Ils veulent 40 pièces » / « Ils n'ont presque plus rien » : Refuser, Prêter (pas dessiné dans la maquette, même forme).
   - Ils veulent venir : « Ils veulent s'installer » / « Encore 3 jours » : Refuser, Choisir où.
3. **Le bonheur** : le mot (« Contents » en vert, « Malheureux » en rouge), la cause à droite, la jauge dessous, rouge sous 30. Si leur toit fuit : la cause passe sous le mot, et **Aider** se met à droite.
4. **Quatre cases** (une icône, un chiffre, un mot) : la bourse, avec leur fortune comme mot (« 119 », « Pauvre ») ; « 53 j », « Vivres » ; « 80 m² », « Louée » (ou « À eux ») ; « 90 », « Loyer/an ». En rouge, chiffre et bord : les vivres sous 8 jours, et une dette (« 12 », « Dette »), qui prend la place du loyer.
5. **Quand ils ne demandent rien**, quatre petits boutons en bas : Donner, Suivre, Toit, Nommer. Pendant qu'ils bâtissent, l'avancement de leur maison garde sa ligne, avec sa jauge.
6. **Le « i »** remplace le corps de la carte par des rangées repliées, une seule ouverte à la fois : **Famille** (prénom et âge, ce qu'il fait), **Leur bonheur** (chaque cause et ses points), **Leur argent** (gagné et dépensé en un an, dernier loyer, leur maison), **Leurs goûts** (caractère, ce qu'ils aiment). En bas : **Offrir** (gris si c'est refusé, avec la raison) et **Renvoyer** en rouge, qui demande « Renvoyer cette famille ? » / « Ton estime baissera beaucoup » : Non, Oui. Retoucher le « i » revient. Si un des leurs peut te plaire, son bouton reste là, comme aujourd'hui.
7. **Ils veulent venir** : à la place du bonheur, leur caractère et leurs enfants ; trois cases : la bourse, la terre voulue (« 150 m² », « Voulus »), le loyer en vert. S'il travaille déjà pour toi : « Il partira de chez toi ».
8. **Une maison laissée** : « Maison des Huet » / « Ils sont partis », sans « i » ; « La racheter ? » / « 140 pièces, encore 6 jours » : Plus tard, Racheter (éteint si l'on n'a pas assez, avec « 90 / 140 » en rouge) ; dessous, son état et sa jauge.
9. La phrase entière du jeu reste à la voix.

### La carte d'une rencontre (30 décembre)

Approuvée par le créateur (« J'approuve la rencontre »), version « Trois cases ». C'est `carteRencontre.ts`. Rien ne change aux règles. Maquette : « Une rencontre », « Une rencontre : le grand jour », « Une rencontre : il faut attendre » (code : `carteRen`, `CAS_R` dans `maquettes/atelier/variantes.js`). Margot Caron est un exemple inventé.

1. **La carte** : la même forme que celle d'une famille (264 pixels, coins de 14). **En haut** : le portrait, le nom, dessous « Tisserande, 24 ans », et la croix.
2. **La barre** : l'humeur en gras (« Vous vous entendez bien ») et le nombre à droite (« 48 ») ; dessous la jauge rouge, avec **deux petits traits**, à `COUR.oser` (55, on peut demander) et `COUR.sur` (70, c'est oui).
3. **Une ligne** : de qui (« Fille des Caron », « Travaille chez toi », « Venue par lettre ») et « Aime les fleurs ».
4. **Trois cases** (une icône, le geste, un mot court) :
   - **Se promener** : « +8 ». Impossible : pâle, la raison en rouge et en deux ou trois mots (« Demain », « La nuit », « Trop loin », « Quelqu'un dort », « Occupé »).
   - **Offrir** : « +12 » si le cadeau est à son goût, « +4 » pour un panier. Impossible : « Dans 2 jours », ou « Rien à offrir ».
   - **Demander** : pâle avec « Dès 55 » ; entre 55 et 70, rouge avec « Pas certain » ; dès 70, rouge avec « Elle dira oui » (ou « Il dira oui »). Un autre empêchement : « Une maison », « Un lit », « Estime 40 », « Dans 5 jours ».
   - Les chiffres viennent de `COUR` : ne pas les écrire en dur. La raison entière du jeu reste à la voix, et s'affiche en touchant la case pâle.
5. **Demander** remplace les trois cases par la question, encadrée en rouge : « Demander Margot en mariage ? » / « Vous vous plaisez beaucoup » (ou « Un non : douze jours d'attente ») : **Pas encore**, **Demander**.
6. Les deux phrases d'aujourd'hui s'enlèvent.

### L'alerte grave, en haut de la carte (30 décembre)

Approuvée par le créateur (« J'approuve l'alerte »), version « Courte », avec la liste des phrases. C'est `vie.ts` et `barres.css`. Quand une alerte est grave ne change pas. Maquette : « Une alerte grave », « … : le feu », « … et une lettre », « Toutes les alertes graves » (code : `graveM`, `CAS_G`, `TOUT_G` dans `maquettes/atelier/variantes.js`). **Remplace la réponse Y3** (« la phrase entière, la case descend »).

1. **À la place du message**, à droite des petites barres, 38 pixels de haut, bord rouge de 2 pixels : le triangle, deux lignes courtes jamais coupées (le sujet en gras, ce qui presse dessous), et **un vrai bouton rouge**. Plus de « Voir » souligné.
2. **Le bouton** dit le geste quand il y en a un (Poser, Boire, Creuser, Rentrer), sinon « Voir ». Il fait ce qu'il fait aujourd'hui.
3. **Toucher le texte** ouvre la phrase entière du jeu sur toute la largeur, avec le bouton et **Réduire**. On l'écarte en la glissant, comme aujourd'hui. La phrase entière reste à la voix.
4. **Une lettre en même temps** : une case de la même largeur, juste dessous, « Une lettre t'attend » (Y4 ne change pas).
5. **Les phrases courtes.** Quelqu'un : le nom seul en haut (il tient toujours), l'état dessous ; « il » ou « elle », « Toi » pour le joueur.

| Alerte (`id`) | Ligne 1 | Ligne 2 | Bouton |
|---|---|---|---|
| nourriture, plus rien | Rien à manger | Cherche des vivres | Voir |
| nourriture, 1 jour | 1 jour de vivres | Il en faut vite | Voir |
| `provisions` | Peu de vivres | 9 / 27 jours | Voir |
| `bois` | Peu de bois | 9 / 40 bûches | Voir |
| `toit`, aucun | Pas de toit | Hiver dans 2 jours | Voir |
| `toit`, sans porte | Pas de porte | Hiver dans 2 jours | Voir |
| `toit` ou `feu`, chantier commencé | Toit pas fini (Feu pas fini) | 12 / 24 paille | Voir |
| `feu` | Pas de feu | Hiver dans 2 jours | Poser |
| `travail`, garnir le feu | Le feu s'éteint | Plus de bois | Voir |
| `gel` | Moissonne vite | Gel dans 2 jours | Voir |
| `sante`, à bout | Guillaume | À bout, il a froid | Voir |
| `sante`, s'affaiblit | Colin | Faible, il a sommeil | Voir |
| `soif` | Colin | Il a très soif | Boire |
| `soif`, sans eau | Toi | Soif, pas d'eau | Creuser |
| `loin` | Toi | Faim, loin de tout | Rentrer |
| `enferme` | Colin | Enfermé, sans porte | Voir |
| `plainte` | Guillaume | Part demain : paie-le | Voir |
| `famille_part` | Les Charpentier | Partent dans 2 jours | Voir |
| `pret` | Dette : 120 pièces | À rendre demain | Voir |

En hiver, « Hiver dans 2 jours » devient « C'est l'hiver ». Une alerte grave qui n'est pas dans ce tableau : garder la phrase entière sur deux lignes, et le signaler ici.

## En discussion (ne rien appliquer)

Rien pour l'instant.

## Réponses à la session principale

### 30 décembre, première série

**Réserves**
- **R1, ce qui se gâte** : une ligne par denrée dans « À faire », bouton **Ranger**.
- **R2, la mine** : une troisième rangée repliée dans « Où et combien », « Mine et pierres », seulement si l'on en a une.
- **R3, « il en manque 12 »** : remplacé par « 9 / 21 » et une barre rouge (voir « Ce qui manque » dans le standard).
- **R4, d'où cela vient** : toucher une case pâle ouvre dessous « D'où cela vient ».

**La bulle et les boutons du bas**
- **S1, le point rouge** : là chaque fois que « À faire » de la page a quelque chose. Remplace la liste écrite dans la section de la bulle.
- **S2** : pas de point rouge sur les boutons du bas, seulement dans la bulle.
- **S3, glisser de côté** : gardé, et il passe aussi d'une rubrique à l'autre : après la dernière page de Mon rang vient la première de Gens, et ainsi de suite.
- **S4, une page qui n'existe pas encore** : en gris dans la bulle.

**Maisons**
- **M1, une maison prêtée ou vendue à une famille** : ses lits ne comptent plus dans le titre, et on écrit « Les Noël y vivent » sous le nom. Le créateur est d'accord pour changer ce compte du jeu.
- **M2, un lieu commun** : **Réparer** en clair dès la moitié de la jauge, en rouge en panne.
- **M3, aucune maison** : la phrase d'aujourd'hui, sans bouton.
- **M4, le toit d'une halle** : oui. Quand il presse, une ligne dans « À faire » : « Toit troué » / « Halle 2 » / **Réparer**. Sinon, rien.
- **M5, « Retirer » une zone** : demander « Retirer la zone ? » / **Oui**, comme pour Renvoyer.

**Aujourd'hui**
- **A1, « Ramasser »** : quand il y a des baies ; sinon le conseil du jeu, avec **Voir**.
- **A2, « On t'attend »** : les six premières lignes, puis une rangée « Et 9 autres » à déplier.
- **A3, le nombre d'habitants** : on ne le remet pas.

**Chasse** (approuvé le 30 décembre, après l'avoir vu dans la maquette)
- **C1, les armes** : toujours les sept, en gris ; en toucher une dit « Dès le niveau 9 ».
- **C2, les deux épieux** : une seule case « Épieu », qui montre les deux lignes. L'acier trop haut : « Dès le niveau 14 : pour le loup et l’ours ».
- **C3, aucun en vue** : toucher la case dit « Aucun faisan en vue pour le moment. »
- **C4, un animal rare** : « rare, 3 jours » en rouge à la place de la distance, après ceux qu'on peut chasser ; toucher dit « Les canards sont rares : il en reviendra dans 3 jours. »
- **C5, les prises et les armes utiles** : à la voix seulement (ta recommandation ; le créateur n'a rien demandé d'autre).

### 30 décembre, deuxième série

- **C2bis, l'épieu d'acier** : écrire « Dès le niveau 14 », ce que le jeu fait déjà. La règle ne change pas.
- **M6, un couple qui partage un grand lit** : il est logé. Reprendre le compte du jeu qui sait qui dort où (un couple = un grand lit), pour « sans lit », le point rouge et le titre « Maisons : 8 lits pour 9 ».

### 30 décembre, troisième série

**Aujourd'hui**
- **A4, « À faire » trop long** : **une ligne par sorte**, « 14 personnes ont faim », et non six lignes puis le reste. S'il n'y en a qu'une, son nom, comme maintenant (« Colin a faim »). Le bouton d'une ligne qui en regroupe plusieurs n'a pas été demandé : garder celui de la sorte s'il vaut pour tous, sinon **Voir** vers la page où elles sont.
- **A5, « Pour tes chantiers, il manque… »** : **Voir**, qui ouvre Réserves.

**Réserves**
- **R5, ce qui se gâte** : dans « À faire » seulement s'il reste 12 jours ou moins.
- **R6, pas encore le bon rangement** : le bouton dit **Poser** et ouvre Construire au bon endroit ; sinon **Ranger**.
- **R7, « Plein : coffre »** : **Poser** ouvre toujours les abris, comme c'est écrit. Rien à changer.
- **R8, l'ordre de « Rangements »** : par bâtiment, comme maintenant.

### 30 décembre, séries quatre à huit (Argent, Menu, Outils, Bêtes, Gens, Mon rang)

Le créateur a répondu lui-même à toutes ces questions, avec une image des deux choix pour la plupart.

**Demander « Oui »** : voir le standard. Vaut pour G1 et G2 (bête, cheval, charrette, meuble commandé, dès 100 pièces), G6 (faire grâce), G12 (effacer une dette), H6 (faire venir une famille, racheter une maison), H8 (demander en mariage, la même question que sur la carte), H9 (une terre, une dot).

**Argent**
- **G3** : « Approche-toi » redit dans le total du bas quand le panier est plein.
- **G4** : sans aucune famille, le réglage de l'impôt reste visible sous la phrase.
- **G5** : un mot par impôt ; la case « Les familles » et l'alerte disent le vrai total.
- **G7** : une phrase plus courte, en rouge, juste au-dessus d'« Emprunter » (ou d'« Écrire ») : « Il peut aussi prendre des marchandises. » La règle ne change pas : jamais les vivres, les outils ni le bois, ni ce que garde un coffre.
- **G8** : « 9 pièces de plus à rendre ».
- **G9** : une ligne avec **Voir** sous les cases, pour la garantie choisie.
- **G10** : en choisissant une terre, une phrase dessous : « Tu ne pourras pas bâtir sur cette terre avant d’avoir rendu. »
- **G11** : « Si tu ne rends pas : d’abord les pièces de ta bourse (pas le coffre), puis l’armoire ».
- **G13** : les familles qui doivent au marchand, et non à toi, ne sont plus montrées.

**Le Menu**
- **N1** : sept ressources, puis la recherche, qui accepte aussi un nom de famille.
- **N2** : « Éteinte » seulement.
- **N3** : Menu ouvert pendant qu'on construit : toucher la carte le ferme et l'on reste dans Construire. Partout ailleurs, on passe en Agir.
- **N4** : le Menu de l'Atelier se refait en lignes (voir sa section).

**Outils**
- **O1** : outil de fer qui ne se répare plus : **Commander** (en fer) s'il y a un forgeron, sinon **Tailler** (en bois).
- **O2** : **Arrêter** une commande pas encore commencée, comme dans Chasse.
- **O3** : la case dit combien il y en a, « fer, 6 en tout ».

**Bêtes**
- **B1** : sans mangeoire, « Nourrir » devient **Poser** et ouvre Construire à la mangeoire ; s'il manque seulement le foin ou le grain, il reste gris avec la raison.
- **B2** : en hiver sans étable, en rouge sous la ligne à soigner : « Il leur faut aussi une étable » (« Il lui faut » pour une seule).
- **B3** : « Foin pour l'hiver, 35 / 284 » du début de l'été à la fin de l'hiver, s'il en manque.
- **B4** : « 3 moutons partent demain » dans leur enclos, avec **Garder**.

**Mes gens**
- **H1** : « Prêté aux Noël, encore 3 jours » sur sa ligne ; **Rappeler** dans sa fiche.
- **H2** : au-delà de 20 personnes, ceux qui ont un souci d'abord, puis une rangée repliée par métier.
- **H3** : dans « À faire », « Plus assez pour les salaires » / « 18 pièces par jour, tu en as 12 ».
- **H4** : « A pris froid » en rouge sur sa ligne ; le conseil du jeu dans sa fiche.

**Métiers, Voisins, Ma famille**
- **H5** : écrire une phrase courte pour chacun des 32 métiers qui n'en ont pas, sauf Pêcheur et Vigneron (W2).
- **H7** : **Refuser** à côté de **Donner**.
- **H10** : la fin de vie annoncée est aussi dans « À faire », avec **Voir**.

**Mon rang**
- **K1** : « Triche utilisée 3 fois » tout en bas.
- **K2** : une ligne, « Il te le proposera dans 48 jours ».
- **K3** : la garantie n'est dite que pour les maisons.
- **K4** : les marches de Niveaux ne se touchent pas.
- **K5** : assez riche mais pas encore ce rang : la phrase de Rang, « Assez riche pour être Métayer… », avec la raison.
- **K6** : dans le cadre Estime, « Ceux qui vivent chez toi : la barre jaune ».
- **K7** : accorder les phrases du jeu aux cinq mots de la réputation (texte seulement).
- **K8** : quand la réputation est mauvaise, la phrase se montre en rouge, sous la barre : « On dit du mal de toi dans le pays : peu de gens viendront avant 3 ans. » Sinon, à la voix seulement.
- **K9** : une rangée par an, même après des dizaines d'années.
- **K10** : sur ordinateur, les années sur **deux colonnes**, pour remplir la largeur : on lit la première de haut en bas, puis la seconde. Une année n'est pas coupée entre les deux, si possible.

### 30 décembre, neuvième série (cases, quantités, lettre)

Répondu par le créateur, images à l'appui. Les sections de ces pages sont à jour.

- **P1, « − » sur une case pleine** : rien ne bouge ; « Une case sera libre quand elle sera vide ». Pas de nouvelle règle.
- **P2, plusieurs casiers d'une case** : une seule section.
- **P3, quand ça bloque** : la phrase en rouge tout de suite, seulement si c'est au joueur d'agir.
- **P4, lettre sans cadeau** : la phrase après le salut.
- **P5, « Mon arrivée »** : ouverte, en entier.
- **A4, la suite** : une ligne par sorte, aussi pour les champs, les enclos, les familles et les outils. D'accord aussi pour montrer le premier champ sur la carte.

### 30 décembre, dixième série (le temps, l'Aide, l'Atelier, Métiers)

Répondu par le créateur, les deux choix côte à côte dans la maquette.

- **T1, pas assez de paille** : **Couvrir** couvre les champs qui ont le plus à perdre, puis la ligne dit « Plus assez de paille pour 2 champs ».
- **T2, rentrer le foin** : pas dans la fiche du temps ; seulement dans l'alerte sur la carte.
- **T3, tempête et temps sec** : titre court, coupé aux deux-points (« Une tempête approche » / « Elle sera là demain après-midi »).
- **U1, gestes absents** : les ajouter à l'Aide, avec leurs dessins : écarter une alerte, améliorer une aire de dépôt, avoir plusieurs champs.
- **U2, F1 sur ordinateur** : ouvre l'Aide avec « Clavier et souris » déjà déplié, en premier.
- **U3, un sujet « Commencer »** : non.
- **V1, Copier dans l'Atelier** : seulement copier, la même fenêtre courte que dans un pays. On reprend une partie copiée depuis l'accueil, où ce choix doit rester.
- **V2, le titre « Menu »** dans l'Atelier : pas de titre, comme dans un pays. La croix ne doit cacher aucun bouton quand la feuille glisse : garder 48 pixels libres à droite en haut, ou faire glisser la croix avec le reste.
- **W1, « On dit du bien de toi dans le pays. »** : d'accord, le créateur l'avait vue et choisie avec K7.
- **W2, Pêcheur et Vigneron** : pas de phrase ; leur détail montre seulement les noms et le salaire. H5 vaut pour les autres métiers.

### 30 décembre, onzième série (les petits menus de la carte)

Le créateur a lu les sept questions en résumé et a laissé choisir les réponses recommandées ; il ne les a pas vues en images.

- **X1, un petit menu trop haut** : il peut couvrir l'endroit touché ; lever le doigt sans glisser ne lance rien.
- **X2, « Le reste » plus haut que l'écran** : cette liste-là glisse au doigt, sans barre, le bord s'efface.
- **X3, les quatre premières** : ce qui presse ou se fait déjà, le choix en place, ce qui est possible, ce qui est refusé, puis ce qui défait. Toujours dans l'ordre du menu.
- **X4, un ouvrier à payer ou à prévenir** : « Le payer » / « Le prévenir » passent en tête, « Salaire » va dans « Le reste ».
- **X5, le salaire** : il se lit sous l'action « Salaire », « 5 pièces par jour », au lieu de « Ou nourri et logé ». Sans salaire : « Nourri et logé ».
- **X6, « Que semer ? »** : quatre, puis « Le reste » ; la culture déjà choisie est toujours visible.
- **X7, les petits menus de Construire** : avec la page Construire, plus tard.

### 30 décembre, douzième et treizième séries (le haut de l'écran, un chantier, « Ce que je fais »)

Répondu par le créateur, question par question.

- **Y1, message trop long ou qui demande une réponse** : le toucher l'ouvre en entier, avec ses boutons.
- **Y2, « Débuts 1/5 » avec un message** : juste sous les petites barres.
- **Y3, alerte grave longue** : remplacée par la section « L'alerte grave, en haut de la carte » (version courte).
- **Y4, une lettre pendant une alerte grave** : les deux, la lettre dessous.
- **Y5, glisser un visiteur ou une lettre** : passe au message suivant, il reste.
- **Y6, glisser « Trop tard pour semer… »** : vaut « Laisser », le jeu n'en reparle plus.
- **Y7, plus de douze réserves** : d'abord ce qui manque à un chantier, puis l'ordre de la page Réserves ; chaque aliment a sa case.
- **Y8** : remplacée par Z6.
- **Z1, case rouge d'un chantier** : quand ce qui est sur place et tout ce que l'on a ailleurs ne suffit pas à ce chantier-là.
- **Z2, ouvrage déjà demandé** : « Arrêter d'y travailler », et « En priorité ».
- **Z3, téléphone couché, plus de trois matériaux** : cases plus basses, sans la petite barre.
- **Z4, les numéros d'« Ensuite »** : ceux de la carte ; la liste commence à 2 quand le travail du moment est le n° 1.
- **Z5, toucher le travail du moment** : ouvre ses boutons (Voir, Plus tard, Oublier), avec une petite flèche pour le montrer.
- **Z6, Aujourd'hui, bloc « Toi »** : la même présentation que la bulle (Plus tôt, Plus tard, interrupteurs).
- **Z7, un message court** : à côté des petites barres, pas par-dessus « Tout arrêter ».

## Demandé d'avance

- *(Déjà fait dans le jeu le 30 décembre.)* **Partout, sur ordinateur** : le bouton « Plus » disparaît, et tous les boutons qu'il cachait sont dans la barre, à sa place et dans le même ordre. Sur téléphone, le bouton « Plus » reste. (Montré dans la maquette, format « Ordinateur » ; à revoir avec le créateur.)
