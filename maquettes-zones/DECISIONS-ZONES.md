# Nommer des zones : les décisions

Chapitre 6. Maquette : `maquettes-zones/zones.html`, colonne « Choisi » (à côté du jeu en ligne). Les versions A, B et C y restent repliées, pour mémoire. Le village et ses noms sont inventés.

## La règle, en tête de tout

> « D'une certaine manière, AUCUN NOM n'est mentionné sur le bâtiment ou donné TANT QU'UNE PANCARTE N'EST PAS PRÉSENTE. » (le créateur)

Sans pancarte, aucun nom propre nulle part pour ce lieu : ni sur la carte, ni dans le petit menu, ni dans Royaume, ni dans les messages. On lit ce qu'il **est**, avec son numéro : « Halle 1 », « Halle 2 », « Halle 3 ». Confirmé par le créateur : ce numéro n'est pas un nom, il sert à ne pas confondre les lieux. Il ne change jamais.

## Les décisions du créateur, mot pour mot

Transmises par la session principale le 30 décembre. Entre guillemets, ses mots.

1. **OÙ NOMMER** : « l'option D » = A ET B ENSEMBLE : on nomme SUR PLACE en touchant le titre du petit menu du lieu, ET une page « Lieux » dans Royaume > Domaine les réunit tous (on peut y renommer aussi). Mais : « pas besoin d'avoir des exemples en bas, juste un champ pour nommer » → AUCUN nom proposé, seulement le champ à écrire.
2. **SUR LA CARTE** : les noms se voient en mode REGARDER seulement, pour les lieux nommés.
3. **MÊME NOM** : permis ; le jeu ajoute « 2 » et le dit avant de valider.
4. **DÈS LA POSE** : NON, le jeu ne propose rien quand on trace une zone ou qu'on bâtit ; on nomme quand on veut.
5. **NUMÉROS** : un lieu sans nom démoli ne fait PAS changer le numéro des autres.
6. La maison d'une famille GARDE son nom quand la famille part.
7. Le nom de ta maison et le nom de ta lignée sont SÉPARÉS ; dans Ma famille la ligne devient « Nom de ta famille ».
8. **LA PANCARTE** : « pour nommer un lieu ou une maison, IL FAUT POSER UNE PANCARTE dessus ; sinon on ne peut nommer ni l'habitation ni le lieu ». Donc : pas de pancarte = pas de nom possible ; le titre du petit menu montre alors, à la place de la plume, de quoi poser une pancarte (« Poser une pancarte pour le nommer », qui mène à la pose) ; la pancarte posée porte le nom, sur la carte.
9. **PANCARTE ENLEVÉE** : le nom s'efface, le lieu redevient « Halle 3 », son numéro stable. Geste sans retour, donc « Oui » d'abord : « Enlever la pancarte ? Le nom « la Grande Halle » sera effacé ».
10. **LE « NOMMER » D'UNE FAMILLE** suit la même règle : il faut une pancarte sur leur maison pour pouvoir nommer ; pancarte enlevée, le nom s'efface, avec « Oui » avant.
11. **ANCIENNE PARTIE** (« parfait ») : à l'ouverture, un lieu qui porte déjà un nom reçoit sa pancarte, sans rien coûter ; aucun nom ne s'efface.

Décidé avant : on nomme les maisons (la sienne, celles de ses gens et des familles), les zones communes et les bâtiments de travail (halles, ateliers, enclos, champs), pas « tout ce qu'on peut toucher ».

## Encore à décider

- **Q1, une pancarte déjà écrite près d'une maison** (« Attention au chien »). Recommandé : elle ne nomme rien toute seule. Son texte est déjà dans le champ ; il devient le nom si l'on touche **Garder**.
- **Q2, une famille logée dans une maison à toi : on enlève sa pancarte.** Le nom de la maison s'efface, c'est décidé. Mais « les Huet » sont des gens, comme Colin : le jeu les appelle ainsi dans Voisins, les messages, la chronique, les prêts. Recommandé : ils restent « les Huet » ; on ne peut plus changer ce nom tant qu'il n'y a pas de pancarte. L'autre lecture, sans aucun nom (« La famille du boulanger »), obligerait à récrire toutes ces phrases.
- **Q3, ce qu'on lit sur la pancarte d'une famille** dont la maison a un nom. Recommandé : le nom de la maison ; sans nom, « Les Huet ».
- **Quatre choix de la maquette, à valider** : 24 lettres au plus ; une seconde pancarte au même endroit reste un texte libre ; le nom se lit avant que la pancarte soit finie de bâtir ; les phrases nouvelles (« Range la pierre à la Grande Halle », « Travaille », « Plein : la Grande Halle »).

## Les parties en cours : qui a déjà un nom ?

Lu dans le code, cas par cas. Aucun de ces noms ne disparaît.

| Cas | Aujourd'hui | À l'ouverture |
|---|---|---|
| Famille installée sur sa terre | a sa pancarte dès le premier jour, « Les Huet » (`familles-plans.ts`) | rien ne change, elle garde les deux. Cette pancarte est à elle, pas dans les objets du joueur |
| **Famille logée dans une maison à toi** | a un nom, que l'on peut changer, **mais pas de pancarte** (`logerFamille` n'en pose pas) | **sa maison reçoit une pancarte sur piquet, gratuite, « Les Huet »**, devant un mur extérieur, près de la porte |
| Famille logée après cette version | | pas de pancarte offerte : « Les Huet », et « Poser une pancarte » pour les renommer |
| Maison laissée | sa pancarte est là et dit « À vendre » (`village.ts`) ; Voisins dit « Maison des Huet » | rien ne change |
| « Nom de ta maison », Ma famille | le nom de la lignée (`nommerMaison`), pas d'un bâtiment | il reste, sans pancarte ; la ligne devient « Nom de ta famille » |
| Tes maisons, halles, zones communes | un numéro, pas de nom | rien |
| Enclos, champs | « Enclos des moutons », « Champ de blé » : ce que c'est, pas un nom | rien |
| Pancartes à texte libre | un texte, qui ne nomme rien | rien (Q1) |

- La pancarte offerte ne se donne **qu'une fois** : à la première ouverture après la mise à jour, avec une marque facultative dans la partie. Sinon, l'enlever la ferait revenir à chaque ouverture.
- Pas de place devant la maison : essayer tout autour, puis plus loin ; sans aucune place, garder le nom et le signaler. Ne jamais effacer un nom à l'ouverture.

## Ce que sont les pancartes aujourd'hui (vu dans le jeu)

- Construire, Jardin, Village, « Pancarte ». Celles qui portent un texte : pancarte sur piquet, grande pancarte à deux poteaux, écriteau suspendu, ardoise sur chevalet, pierre gravée, plaque de bronze.
- **La pancarte sur piquet** : 3 bûches, moins d'un jour (0,75), 30 lettres, trois modèles. Elle est `libre` : permise à tout niveau. Les autres demandent un métier ou d'autres matériaux.
- On touche la ligne, elle est « en main », on touche le sol, et le panneau d'écriture s'ouvre tout de suite. Le texte se lit dans une bulle au-dessus d'elle quand on est près.
- **Elle ne suit que les maisons à murs**, à 60 cm au plus d'un mur extérieur (`PORTEE_PANCARTE`, `maisonDePancarte`, dans `src/modele/pancartes.ts`). Essayé : devant une halle sur poteaux, un enclos, un champ, ou dans une zone commune, elle n'est reliée à rien. **C'est le plus gros du travail à ajouter.**
- Lieu supprimé : la pancarte reste debout, avec son texte.
- Les familles installées ont la leur dès le premier jour, « Les Huet » ; « Nommer », sur leur carte, change leur nom et ce texte.

## La règle

**Un lieu a une pancarte** quand une pancarte à texte est :

| Lieu | Où la planter |
|---|---|
| Maison | devant un mur extérieur, à 60 cm au plus (comme aujourd'hui) |
| Halle | devant un côté, murs ou poteaux, à 60 cm au plus |
| Enclos | contre la clôture, dedans ou dehors, à 60 cm au plus |
| Champ | dedans, ou à 60 cm au plus du bord |
| Zone commune | dedans |
| Maison d'une famille | la leur, déjà là ; une famille logée dans une de tes maisons : une pancarte devant cette maison |

- Une pancarte n'est qu'à un seul lieu. Entre deux : la maison ou la halle, puis l'enclos, puis le champ, puis la zone.
- **Un lieu, un nom.** Une seconde pancarte au même endroit reste un texte libre.
- Le nom : 24 lettres au plus, sans blancs inutiles (`nettoyerTexte`). Jamais coupé à l'écran : il passe à la ligne. Vide, puis **Garder** : le nom est enlevé, la pancarte reste, « Sans rien d'écrit, on lira de nouveau « Halle 1 ». »
- Un seul « Oui » : enlever une pancarte qui porte un nom. Changer un nom, ou enlever une pancarte sans nom, se fait tout de suite.
- **Déplacer** la pancarte : le nom reste tant qu'elle est encore au même lieu ; l'en éloigner vaut l'enlever, avec la même question. Changer son modèle ne change rien.
- Il se lit dès qu'on l'a gardé, sans attendre que la pancarte soit finie (comme son texte aujourd'hui).
- **Dans une phrase**, le petit mot s'accorde : « à la Grande Halle », « au Vieux Logis », « aux Tilleuls », « à l'Aire », « le Clos des Moutons demande ». Sans petit mot : « Range la pierre : Bellevue ».
- **Une ancienne partie s'ouvre toujours** : le nom et le numéro d'un lieu sont des champs facultatifs ; `VERSION_ETAT` et `VERSION_GENERATEUR` ne changent pas. Un lieu sans numéro enregistré reçoit celui qu'on lit aujourd'hui dans Réserves.
- **Agrandir** garde le nom. **Copier** une maison ne copie pas son nom (sa pancarte, copiée, garde son texte : voir Q1). **Démolir** : le nom part avec le lieu et redevient libre ; la pancarte reste debout. « Annuler » remet les deux.

## Écran par écran

### La carte, Agir : le petit menu d'un lieu
- **Sans pancarte** : le titre est « Halle 1 », sans plume. Juste dessous, une ligne « Poser une pancarte » / « Pour nommer ce lieu » et une flèche. Reposer une pancarte ouvre un champ vide : l'ancien nom ne revient pas.
- **La toucher** : la pancarte sur piquet est en main ; l'écran de pose du jeu, avec « Pancarte en main : touche le sol près de la halle 1. » et le lieu entouré. Trop loin : la dire « trop loin », ne rien poser. **Terminer** : rien n'est posé.
- **Posée depuis là** : retour au petit menu du lieu, le champ ouvert, « Sa pancarte est posée : moins d'un jour ».
- **Avec pancarte** : le titre et une petite plume, 44 pixels à toucher. Le toucher remplace les actions par **le champ et Garder, rien d'autre**. Aucun nom proposé, pas de « Au hasard ».
- **Avec un nom** : le nom en titre, « Halle 1 » en petit dessous.
- **Même nom qu'un autre** : « Halle 2 s'appelle déjà ainsi. Ici, on lira « La Grande Halle 2 ». », sous le champ, avant de garder.

### La carte, Agir : une zone commune
- Toucher son herbe ouvre toujours « Herbe », avec une ligne de plus sous le titre : « Zone commune 2 » / « Poser une pancarte pour la nommer », ou son nom et la plume.
- Un puits, un four, un bûcher disent où ils sont : « La Place du Puits », « La Grande Halle », en petit sous leur titre.

### La carte, Agir : la pancarte elle-même
- Son petit menu : « Pancarte », et le nom du lieu dessous (« Halle 2, rien d'écrit »). **Aller**, **Modifier**.
- **Modifier** : la barre d'aujourd'hui. **Écrire** mène au champ du lieu si la pancarte en nomme un, sinon au panneau d'écriture d'aujourd'hui. **Supprimer**, si elle porte un nom, ouvre la question au-dessus de la barre : « Enlever la pancarte ? » / « Le nom « La Grande Halle » sera effacé » / **Oui**. Retoucher Supprimer ou toucher ailleurs annule. Puis : « Pancarte enlevée. On lit « Halle 1 ». »
- La même question partout où elle peut partir : la touche du clavier, et ce qui l'enlève sans la viser.

### La carte, Regarder
- Les noms des lieux nommés, dans la bulle du jeu, au-dessus de leur pancarte. Si deux se gênent : dessous, à côté, plus haut ; sinon l'une se cache.
- **Jamais en Agir ni en Construire** pour une pancarte qui nomme un lieu. Une pancarte au texte libre garde sa bulle d'aujourd'hui.

### Construire
- Montré tel qu'en ligne. Rien n'est proposé quand on bâtit ou qu'on trace une zone.
- Une pancarte posée depuis Construire garde son panneau d'écriture ; si elle touche un lieu qui n'a pas de nom, **Valider** donne ce texte comme nom.

### Royaume, Domaine, « Lieux » (nouvelle page)
- Dernière de la bulle « Domaine ». Suit le standard des pages.
- Trois sections : **Maisons** (les tiennes, puis celles des familles), **Zones communes**, **Travail** (halles, ateliers, enclos, champs). Une ligne chacun, une seule ouverte à la fois.
- Dessous le nom : « Halle 1, bois 36, pierre 40 » ; « Pancarte sans nom, bois 38 » ; « Sans pancarte, à bêcher », ligne un peu pâle.
- **Ouverte, avec pancarte** : le champ et **Garder** ; qui dort là, qui y travaille ; **Voir**.
- **Ouverte, sans pancarte** : « Pas de pancarte » / « Il en faut une pour le nommer » / **Poser** (ferme Royaume, pancarte en main) ; **Voir**.
- **Voir** montre le lieu en Regarder.

### Royaume, les autres pages
- **Maisons** : le nom à la place de « Maison 1 » et « Zone commune 1 ».
- **Réserves** : « Bûcher, La Grande Halle » ; « Quantités à garder » et l'écran d'un lieu, le nom en titre.
- **Bêtes** : « Le Clos des Moutons : 4 bêtes ».
- **Mes gens** : « Range la pierre à la Grande Halle » ; « Dort », et une ligne nouvelle « Travaille ».
- **Voisins** : une ligne nouvelle « Maison ».
- **Aujourd'hui** : « Plus de place : pierre » / « Plein : la Grande Halle ».
- **Ma famille** : « Nom de ta maison » devient « Nom de ta famille ». (Pas montré dans la maquette.)
- Le reste qui cite un lieu suit : Mon rang, « Ton avoir » ; les phrases de la simulation. Tout passe par une seule fonction.

### Messages et alertes
- « Pour l'hiver, le Clos des Moutons demande 24 bottes de fourrage… » La voix lit les mêmes noms.

### La carte d'une famille, et son « Nommer »
- **Avec pancarte** : toucher leur titre (ou **Nommer**) ouvre deux champs sur place, « Leur nom », « Leur maison ». Plus de fenêtre au milieu de l'écran.
- **Sans pancarte** (logés dans une maison à toi) : pas de plume, pas de bouton Nommer ; à la place, « Poser une pancarte » / « Pour les nommer ». Elle se plante devant cette maison. À voir dans « Aller à… », Une famille sans pancarte.
- Leur pancarte, sur leur propre terre, ne s'enlève pas : elle est à eux. Devant une maison à toi, elle est à toi, et s'enlève avec la question.
- Une ligne de plus : « Leur maison » / son nom, ou « Sans nom ».
- Changer « Leur nom » récrit leur pancarte seulement si leur maison n'a pas de nom (Q3) : aujourd'hui `nommerFamille` récrit tous les textes de leur terre.
- **Ils partent** : la maison garde son nom, donc sa pancarte. Trois endroits à reprendre dans `village.ts`, qui récrivent ou retirent le texte aujourd'hui : la maison laissée (« À vendre »), la famille suivante (« Les … »), et **le rachat, qui enlève les pancartes à texte** : si la maison a un nom, sa pancarte doit rester, sinon le nom s'effacerait.

## Quatre défauts du jeu actuel, à corriger à la construction

1. **Une même halle a deux numéros.** Réserves compte les halles à part (`nomDuBatiment`, `src/simulation/entrepots.ts`) : « Halle 1 ». Maisons compte maisons et halles ensemble (`nomMaison`, `src/jeu/interface/royaume/donnees.ts`) : la même serait « Halle 3 », quand son toit presse. Lu dans le code ; seule « Halle 1 » a été vue à l'écran. Et dans son petit menu, on lit « Halle », sans numéro. À corriger en premier : un seul nom, un seul numéro, qui ne change plus (décision 5).
2. **La fenêtre « Le nom de cette famille » dépasse à 320 px** et coupe **Garder**. Elle disparaît avec les deux champs sur place ; vérifier les autres fenêtres du même genre (`dialogue.ts`).
3. **Une zone commune ne se touche pas** : on tombe sur « Herbe ».
4. **La carte d'une famille qui demande quelque chose n'a pas de bouton Nommer.** Le titre à toucher y remédie, qu'elle demande ou non.

## À savoir sur la maquette

- La pancarte se met toujours à la même place près du lieu, où que l'on touche autour. Dans le jeu, elle va sous le doigt.
- Elle est plantée d'un coup, un peu pâle ; dans le jeu, quelqu'un doit la bâtir.
- « Une famille sans pancarte » : les Huet sont montrés dans Maison 2 pour l'exemple.
- Dans le jeu en ligne, à gauche, le fond derrière le panneau d'écriture n'est pas au même zoom que le vrai.
