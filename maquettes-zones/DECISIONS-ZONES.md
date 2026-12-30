# Nommer des zones : les décisions, version finale

**Approuvé par le créateur le 30 décembre : « J'approuve, construis ».** Consigne pour la session de construction. Quand la maquette et ce document diffèrent, ce document vaut. Dans la liste des décisions, la plus récente l'emporte ; la règle ci-dessous et les pages « écran par écran » en tiennent déjà compte.

Chapitre 6. Maquette : `maquettes-zones/zones.html`, colonne « Choisi » (à côté du jeu en ligne). Les versions A, B et C y restent repliées, pour mémoire. Le village et ses noms sont inventés.

## La règle, en tête de tout

> « D'une certaine manière, AUCUN NOM n'est mentionné sur le bâtiment ou donné TANT QU'UNE PANCARTE N'EST PAS PRÉSENTE. » (le créateur)

**Elle porte sur les LIEUX, pas sur les GENS** (dernière précision du créateur) : une famille « PEUT AVOIR SON NOM ; mais si je n'ai pas de pancarte sur la maison, alors PAS DE MENTION dans Lieux ou Maisons, ni d'affichage sur la carte ». « Les Huet » gardent donc toujours leur nom, avec ou sans pancarte.

Sans pancarte, aucun nom propre nulle part pour ce lieu : ni sur la carte, ni dans le petit menu, ni dans Royaume, ni dans les messages. On lit seulement ce qu'il **est**.

**Où paraît le numéro ?** Correction du créateur, devant l'écran « Un lieu sans pancarte » : « lorsque nous avons ceci, PAS DE MENTION DE HALLE 1 ». Le numéro n'est pas un nom ; il sert à ne pas confondre deux lieux dans une liste, et ne change jamais.

| Sur le lieu lui-même : **sans numéro** | Dans une liste ou un message : **avec le numéro** |
|---|---|
| Titre du petit menu, une fois la pancarte posée : « Halle », « Maison », « Zone commune », « Four du village » | Royaume : Réserves, Maisons, Lieux, régler un lieu, Mes gens (Dort, Travaille), Ton avoir : « Halle 1 » |
| La petite ligne sous un nom : « Halle » | Aujourd'hui : « Plein : la halle 1 » |
| Le petit menu de la pancarte, d'un bûcher, d'un puits | Ce que fait quelqu'un, une alerte : « Range la pierre à la halle 1 » |
| La pose, le lieu étant entouré : « touche le sol près de la halle » | « Halle 2 s'appelle déjà ainsi » : il faut dire laquelle |
| « Pancarte enlevée. On lit « Halle ». » | |
| La maison où loge une famille, une fois sa pancarte posée : « Maison » | Maisons, Lieux : « Maison 2 », et dessous « Les Huet y vivent » |

Le numéro ne paraît que s'il y a plusieurs lieux de même sorte, ou s'il y en a eu : une fois donné, il reste.

**Le petit menu d'un lieu a trois états.** « LORSQUE NOUS N'AVONS PAS DE PANCARTE, CETTE SECTION EST CACHÉE. » ; « l'en-tête revient dès que la pancarte est posée » ; « UNE FOIS LA PANCARTE MISE, ON VOIT LE NOM EN HAUT. » (le créateur)

| État | En haut du menu |
|---|---|
| Sans pancarte | **rien** : ni titre, ni « Halle ». Le menu commence par « Poser une pancarte » / « Pour nommer cette halle », puis ses lignes |
| Pancarte, pas encore de nom | « Halle » et la plume, qui ouvre le champ « Son nom » |
| Pancarte et nom | **« La Grande Halle »** et la plume ; « Halle » en petit dessous, sans numéro |

- Vaut pour tous les lieux que l'on nomme : maison, halle, atelier dehors, enclos, champ, zone commune. Un arbre, un rocher, un meuble, l'herbe hors d'une zone gardent leur titre.
- **Savoir ce qu'on a touché** : la petite ligne le dit, « Pour nommer cette halle », « cette maison », « cet enclos », « ce champ », « cette zone », « ce four », « ce moulin » ; et le lieu est entouré sur la carte.
- **Ce que l'en-tête disait en plus** (« 4 moutons en forme », ce que donnera un champ) et la loupe « Détails » ne paraissent qu'avec la pancarte : « RIEN SANS PANCARTE ». Dans Royaume, la page Bêtes dit toujours comment vont les bêtes. Les lignes du menu, elles, restent toutes (S'en occuper, Herbe, Fumer, Changer…).

**Décision générale, pour TOUS les petits menus de la carte** (construction confiée à une autre session) :
- **Pas de croix** : « pas besoin du X, on clique à côté pour le faire disparaître ».
- **Pas de « Le jeu est en pause »** : « on le voit en haut ».
- **Fermer**, lu dans le code : toucher la carte à côté (`session.ts`, au doigt et à la souris) et Échap (`application.ts`) ferment déjà. À essayer dans le vrai jeu : le bouton retour du téléphone, et un menu qui couvre presque tout l'écran en paysage.
- **Pour la voix**, un menu sans titre garde un nom : « Halle, petit menu » (`aria-label` du menu). Le bouton « Fermer » disparaît aussi pour elle : prévoir un geste (Échap), à vérifier avec un lecteur d'écran.
- La carte d'une famille n'est pas un petit menu : elle garde sa croix.

À voir dans « Aller à… » : Un lieu sans pancarte ; Une halle ; Changer ou enlever un nom.

## Les décisions du créateur, mot pour mot

Transmises par la session principale le 30 décembre. Entre guillemets, ses mots.

1. **OÙ NOMMER** : « l'option D » = A ET B ENSEMBLE : on nomme SUR PLACE en touchant le titre du petit menu du lieu, ET une page « Lieux » dans Royaume > Domaine les réunit tous (on peut y renommer aussi). Mais : « pas besoin d'avoir des exemples en bas, juste un champ pour nommer » → AUCUN nom proposé, seulement le champ à écrire.
2. **SUR LA CARTE** : les noms se voient en mode REGARDER seulement, pour les lieux nommés.
3. **MÊME NOM** : permis ; le jeu ajoute « 2 » et le dit avant de valider.
4. **DÈS LA POSE** : NON, le jeu ne propose rien quand on trace une zone ou qu'on bâtit ; on nomme quand on veut.
5. **NUMÉROS** : un lieu sans nom démoli ne fait PAS changer le numéro des autres.
6. La maison d'une famille GARDE son nom quand la famille part.
7. Le nom de ta maison et le nom de ta lignée sont SÉPARÉS ; dans Ma famille la ligne devient « Nom de ta famille ».
8. **LA PANCARTE** : « pour nommer un lieu ou une maison, IL FAUT POSER UNE PANCARTE dessus ; sinon on ne peut nommer ni l'habitation ni le lieu ». Donc : pas de pancarte = pas de nom possible ; le titre du petit menu montre alors, à la place de la plume, de quoi poser une pancarte (« Poser une pancarte pour le nommer », qui mène à la pose) ; la pancarte posée porte le nom, sur la carte. (Depuis, le menu sans pancarte n'a plus de titre du tout : voir « trois états ».)
9. **PANCARTE ENLEVÉE** : le nom s'efface, le lieu redevient « Halle 3 », son numéro stable. Geste sans retour, donc « Oui » d'abord : « Enlever la pancarte ? Le nom « la Grande Halle » sera effacé ».
10. **LE « NOMMER » D'UNE FAMILLE** demande une pancarte sur leur maison. Sans pancarte : pas de bouton Nommer, mais leur nom se lit. Pancarte enlevée : le nom de la maison s'efface, avec « Oui » avant ; la famille garde le sien (décision 15).
11. **ANCIENNE PARTIE** (« parfait ») : à l'ouverture, un lieu qui porte déjà un nom reçoit sa pancarte, sans rien coûter ; aucun nom ne s'efface.
12. **PANCARTE DÉJÀ ÉCRITE** (« Attention au chien ») : elle ne nomme PAS d'office la maison ; son texte est prêt dans le champ, il ne devient le nom que si l'on touche « Garder ».
13. **PANCARTE D'UNE FAMILLE** : le nom de la maison si elle en a un, sinon « Les Huet ».
14. **RETENUS AUSSI** : 24 lettres au plus ; une seconde pancarte au même endroit reste un texte libre ; le nom se lit dès la pose, avant la fin du chantier ; les phrases nouvelles (« Range la pierre à la Grande Halle », « Travaille », « Plein : la Grande Halle »).
15. **LES GENS ET LES LIEUX.** Le créateur avait d'abord dit « PAS DE PANCARTE, PAS DE NOM » pour les familles aussi, puis il a précisé : la famille « PEUT AVOIR SON NOM ; mais si je n'ai pas de pancarte sur la maison, alors PAS DE MENTION dans Lieux ou Maisons, ni d'affichage sur la carte ». **C'est cette dernière règle qui vaut.** Les gens gardent toujours leur nom : Voisins, messages, chronique, leur carte, et l'annonce quand ils veulent venir. Seul le lieu a besoin d'une pancarte.
16. **UN ATELIER SEUL DEHORS SE NOMME AUSSI**, avec sa pancarte à côté : les bâtiments de travail, ateliers compris.
17. **RETENUES AUSSI** : deux champs ou deux enclos réunis gardent le nom du plus grand ; un champ coupé laisse le nom au morceau qui a la pancarte ; un geste qui sépare une pancarte de son lieu nommé demande « Oui ».
18. **« Les Huet y vivent »** sous « Maison 2 » : oui.
19. **LE NUMÉRO DANS UNE LISTE** : seulement s'il y a, ou s'il y a eu, plusieurs lieux de même sorte.
20. **PANCARTE À PORTÉE DE PLUSIEURS LIEUX** : « LE JEU TE DEMANDE ». Une petite question sur place, s'il y a un doute ; aucune question si on l'a posée depuis la ligne « Poser une pancarte » d'un lieu : elle est à lui.
21. **FAMILLE LOGÉE CHEZ LE JOUEUR** : pancarte gratuite à l'ouverture d'une ancienne partie, une seule fois.
22. **« RIEN SANS PANCARTE »** : les renseignements de l'en-tête (« 4 moutons en forme », ce que donnera un champ) ne se lisent que si le lieu a sa pancarte. Pas de bouton « Détails » à la place.

Décidé avant : on nomme les maisons (la sienne, celles de ses gens et des familles), les zones communes et les bâtiments de travail (halles, ateliers, enclos, champs), pas « tout ce qu'on peut toucher ».

## Une famille et sa maison

| | La famille | Sa maison |
|---|---|---|
| **Sur sa terre** | « Les Huet » | elle a sa pancarte dès le premier jour, « Les Huet » ; on peut la nommer |
| **Logée dans une maison à toi, sans pancarte** | « Les Huet », partout ; pas de bouton Nommer | sur la carte, un petit menu sans en-tête, rien en Regarder ; dans les listes « Maison 2 ». **Jamais « Maison des Huet »** |
| **Logée, avec une pancarte** | « Les Huet », et l'on peut changer ce nom | on peut la nommer : « La Maison du Gué ». La pancarte porte ce nom, sinon « Les Huet » |
| **Logée, pancarte enlevée** | « Les Huet », inchangé | son nom s'efface, après « Oui » |
| **Veut venir** | « Famille Boucher », comme aujourd'hui, sans pancarte | pas encore de maison |

- **Dire qui y vit** : « Les Huet y vivent », sous « Maison 2 », dans Maisons et dans Lieux, et sous le titre du petit menu de la maison, une fois la pancarte posée. C'est une phrase sur les gens, pas un nom de lieu. Dans Maisons, elle existe déjà (`maisons.ts`). Approuvé.
- Leurs phrases (« Les Huet ont trop d'ouvrage ») ne changent pas : rien à récrire.
- Sur sa propre terre, une maison sans nom à elle se lit « Maison des Huet » dans Lieux : sa pancarte le dit.

### La pancarte d'une famille sur sa propre terre peut-elle disparaître ?

Non, d'après le code :
- **Le joueur ne peut pas l'enlever** : elle est rangée avec la famille, pas dans ses objets (`supprimerExterieur` ne la trouve pas).
- **Une tempête** n'abîme que les toits, les clôtures légères et l'épouvantail ; **le feu**, les toits (`usure.ts`).
- **Une démolition** est refusée sur leur terre (`empieteChezEux`).
- Elle change seulement quand la famille part (« À vendre »), ou quand le joueur rachète la maison.

Devant une maison du joueur, louée ou vendue à une famille, la pancarte est au joueur : elle s'enlève, avec la question si la maison a un nom.

### La chronique garde les noms du passé

- **Déjà bon** : naissances, noces, fins de vie, départs, maisons laissées, cadeaux, renvois. Le nom est écrit dans la partie au moment des faits.
- **À corriger** : « Les Huet s'installent : boulanger. » est refait à chaque lecture avec le nom **d'aujourd'hui** (`lireChronique`, `lignee-lire.ts`). Renommer une famille récrit donc déjà le passé. Garder le nom du jour de l'installation, dans un champ facultatif ; pour une ancienne partie, le nom qu'elle a à la première ouverture.

Plus aucune question ouverte.

## Les parties en cours : qui a déjà un nom ?

Lu dans le code, cas par cas. Aucun nom de lieu ne disparaît.

| Cas | Aujourd'hui | À l'ouverture |
|---|---|---|
| Famille installée sur sa terre | a sa pancarte dès le premier jour, « Les Huet » (`familles-plans.ts`) | rien ne change, elle garde les deux. Cette pancarte est à elle, pas dans les objets du joueur |
| **Famille logée dans une maison à toi** | la famille a un nom, que l'on peut changer ; la maison n'en a pas, et il n'y a pas de pancarte (`logerFamille`) | **une pancarte sur piquet, gratuite, une seule fois**, « Les Huet », devant un mur extérieur, près de la porte : on peut toujours renommer la famille, comme aujourd'hui. La maison reste sans nom propre |
| Famille logée après cette version | | pas de pancarte offerte |
| Maison laissée | sa pancarte est là et dit « À vendre » (`village.ts`) ; Voisins dit « Maison des Huet » | rien ne change. « Maison des Huet » dit là d'où elle vient, et sa pancarte est là |
| « Nom de ta maison », Ma famille | le nom de la lignée (`nommerMaison`), pas d'un bâtiment | il reste, sans pancarte ; la ligne devient « Nom de ta famille » |
| Tes maisons, halles, zones communes, champs | un numéro, ou « Champ de blé » : ce que c'est, pas un nom | rien |
| Enclos | « Enclos des moutons » : ce que c'est. Mais la partie **peut** garder un nom (`Enclos.nom`, réglé par `reglerEnclos`), qu'aucun écran d'aujourd'hui ne donne | s'il y en a un, une pancarte gratuite contre la clôture, avec ce nom |
| Pancartes à texte libre | un texte, qui ne nomme rien | rien (décision 12) |

- La pancarte offerte ne se donne **qu'une fois** : à la première ouverture après la mise à jour, avec une marque facultative dans la partie. Sinon, l'enlever la ferait revenir à chaque ouverture.
- Pas de place devant la maison : essayer tout autour, puis plus loin ; sans aucune place, garder le nom et le signaler. Ne jamais effacer un nom à l'ouverture.

## Ce que sont les pancartes aujourd'hui (vu dans le jeu)

- Construire, Jardin, Village, « Pancarte ». Celles qui portent un texte : pancarte sur piquet, grande pancarte à deux poteaux, écriteau suspendu, ardoise sur chevalet, pierre gravée, plaque de bronze.
- **La pancarte sur piquet** : 3 bûches, moins d'un jour (0,75), 30 lettres, trois modèles. Elle est `libre` : permise à tout niveau. Les autres demandent un métier ou d'autres matériaux.
- On touche la ligne, elle est « en main », on touche le sol, et le panneau d'écriture s'ouvre tout de suite. Le texte se lit dans une bulle au-dessus d'elle quand on est près.
- **Elle ne suit que les maisons à murs**, à 60 cm au plus d'un mur extérieur (`PORTEE_PANCARTE`, `maisonDePancarte`, dans `src/modele/pancartes.ts`). Essayé : devant une halle sur poteaux, un enclos, un champ, ou dans une zone commune, elle n'est reliée à rien. **C'est le plus gros du travail à ajouter.**
- Lieu supprimé : la pancarte reste debout, avec son texte.
- Les familles installées ont la leur dès le premier jour, « Les Huet » ; « Nommer », sur leur carte, change leur nom et ce texte.

## La règle : où planter la pancarte, et ce qu'il faut changer

**Un lieu a une pancarte** quand une pancarte à texte est à la bonne place. Aujourd'hui, seule la première ligne marche, et seulement pour des murs pleins.

| Lieu | Où la planter | Ce qu'il faut changer |
|---|---|---|
| **Maison** | devant un mur extérieur, à 60 cm au plus | Rien pour l'attache (`attache`, `src/modele/pancartes.ts`). Ranger le nom avec la maison. |
| **Halle** | devant un côté, murs ou poteaux, à 60 cm au plus | `faces` écarte les côtés `poteaux` : les accepter pour une halle, **seulement pour une pancarte à texte**. Une enseigne ou une lanterne murale a toujours besoin d'un vrai mur. Attention : la pancarte suivra alors la halle qu'on déplace, tourne, copie ou étire ; c'est voulu, à essayer. |
| **Enclos** | contre la clôture, dedans ou dehors, à 60 cm au plus ; ou n'importe où dedans | Rien n'existe. Dedans : `enclosSous` (`src/simulation/clos.ts`). Dehors : mesurer jusqu'aux tracés de sa clôture. `Enclos.nom` et `reglerEnclos` existent déjà, avec 40 lettres : passer à 24. |
| **Champ** | dedans, ou à 60 cm au plus du bord | Rien n'existe. Regarder les `cases` de la parcelle. Un nom facultatif à ajouter à `Parcelle`. Planter dans une case semée ne doit rien abîmer. |
| **Zone commune** | dedans | Rien n'existe. Un rectangle : `x, y, l, h` (`ZonePosee`). Un nom facultatif à y ajouter. Ses identifiants (`zone-1`, `zone-2`) ne doivent pas resservir : `creerZoneCommune` redonne aujourd'hui le numéro de la dernière zone retirée. |
| **Atelier seul dehors** | à côté, à 1 m au plus de son bord (pas de son milieu : un moulin fait 5 m) | Rien n'existe. Mesurer jusqu'au contour de l'objet (`tailleObjet`, `src/modele/regles.ts`). Un nom facultatif à ajouter à l'objet posé. Sorte et numéro : « Four du village », « Four du village 2 ». |
| **Atelier sous une halle ou dans une maison** | la pancarte est au bâtiment | Rien : l'atelier dit où il est (« La Grande Halle »). |
| **Famille sur sa terre** | la sienne, déjà là, à l'entrée de sa parcelle (à plus de 60 cm de ses murs) | La reconnaître par la parcelle, pas par la distance : c'est la pancarte à texte de ses `exterieurs`. |
| **Famille dans une maison à toi** | devant cette maison | Comme une maison. Le nom est celui de la maison ; la famille a le sien, qui ne dépend pas de la pancarte. |

- **Les ateliers du dehors** : `four_banal`, `four_potier`, `four_fondeur`, `bas_fourneau`, `meule_charbon`, `meule_briques`, `moulin_eau`, `moulin_vent`, `cuve_tanneur`, `banc_polisseur`, `meule_affuter`, `chevalet_sciage`, `fumoir`. Une seule liste dans les données, à étendre avec les ateliers à venir. Pas dedans : les réserves (bûcher, meule de foin), le puits, qui se nomme par sa zone.
- **Une seule fonction** dit à quel lieu est une pancarte, et une seule dit le nom d'un lieu. Toutes les pages, les alertes et la voix passent par la seconde. Elle remplace `nomDuBatiment`, `nomDuLieu`, `nomMaison`, et le nom lu dans `elevage.ts`.
- **Ce qui se coupe ou se réunit.** Deux champs, ou deux enclos, qui n'en font plus qu'un : le nom du plus grand. Un champ coupé en deux : le nom reste au morceau qui a la pancarte ; sinon au plus grand.
- **Une pancarte qui n'est plus au bon endroit** (clôture enlevée, champ réduit, mur tiré) : le geste qui la sépare d'un lieu nommé demande « Oui », comme si on l'enlevait. Agrandir, tirer un mur d'une maison ou d'une halle : elle suit, donc rien à demander.
- **Une pancarte n'est qu'à un seul lieu.** Posée depuis le petit menu d'un lieu : à ce lieu, sans question ; trop loin de lui, elle ne se pose pas.
- **Posée depuis Construire** : un seul lieu à portée, elle est à lui. Plusieurs : le jeu demande sur place, avant d'écrire, « Cette pancarte est pour… », et un bouton par lieu : **La halle**, **L'enclos**. Deux de même sorte : leur nom, ou leur numéro (**Halle 1**, **Halle 2**), et chacun s'entoure sur la carte. Toucher à côté : elle reste un texte libre. (Pas montré dans la maquette.)
- Un lieu qui a déjà sa pancarte n'est pas proposé. Un atelier sous une halle ne compte pas à part.
- **La réponse se garde** dans la partie, en champ facultatif : on ne la recalcule pas d'après la distance, sinon la pancarte pourrait changer de lieu toute seule. Une pancarte d'avant, à portée de plusieurs lieux : la question vient quand on touche **Écrire** ou la plume.
- **Un lieu, un nom.** Une seconde pancarte au même endroit reste un texte libre.
- Le nom : 24 lettres au plus, sans blancs inutiles (`nettoyerTexte`). Jamais coupé à l'écran : il passe à la ligne. Vide, puis **Garder** : le nom est enlevé, la pancarte reste, « Sans rien d'écrit, on lira de nouveau « Halle ». »
- Un seul « Oui » : enlever une pancarte qui porte un nom. Changer un nom, ou enlever une pancarte sans nom, se fait tout de suite.
- **Déplacer** la pancarte : le nom reste tant qu'elle est encore au même lieu ; l'en éloigner vaut l'enlever, avec la même question. Changer son modèle ne change rien.
- Il se lit dès qu'on l'a gardé, sans attendre que la pancarte soit finie (comme son texte aujourd'hui).
- **Dans une phrase**, le petit mot s'accorde : « à la Grande Halle », « au Vieux Logis », « aux Tilleuls », « à l'Aire », « le Clos des Moutons demande ». Sans petit mot : « Range la pierre : Bellevue ».
- **Une ancienne partie s'ouvre toujours** : le nom et le numéro d'un lieu sont des champs facultatifs ; `VERSION_ETAT` et `VERSION_GENERATEUR` ne changent pas. Un lieu sans numéro enregistré reçoit celui qu'on lit aujourd'hui dans Réserves.
- **Agrandir** garde le nom. **Copier** une maison ne copie pas son nom (sa pancarte, copiée, garde son texte : décision 12). **Démolir** : le nom part avec le lieu et redevient libre ; la pancarte reste debout. « Annuler » remet les deux.

## Écran par écran

### La carte, Agir : le petit menu d'un lieu
- **Sans pancarte** : aucun en-tête. La première ligne est « Poser une pancarte » / « Pour nommer cette halle », avec une flèche. Reposer une pancarte ouvre un champ vide : l'ancien nom ne revient pas.
- **La toucher** : la pancarte sur piquet est en main ; l'écran de pose du jeu, avec « Pancarte en main : touche le sol près de la halle. » et le lieu entouré. Trop loin : la dire « trop loin », ne rien poser. **Terminer** : rien n'est posé.
- **Posée depuis là** : retour au petit menu du lieu, le champ ouvert, « Sa pancarte est posée : moins d'un jour ».
- **Avec pancarte** : le titre et une petite plume, 44 pixels à toucher. Le toucher remplace les actions par **le champ et Garder, rien d'autre**. Aucun nom proposé, pas de « Au hasard ».
- **Avec un nom** : le nom en titre, « Halle » en petit dessous.
- **Même nom qu'un autre** : « Halle 2 s'appelle déjà ainsi. Ici, on lira « La Grande Halle 2 ». », sous le champ, avant de garder.

### La carte, Agir : une zone commune
- Toucher son herbe : le menu de l'herbe (Faucher, Graines…), mais au nom de la zone. Sans pancarte, pas d'en-tête : « Poser une pancarte » / « Pour nommer cette zone ». Avec pancarte : « Zone commune » ou son nom, et la plume. Hors d'une zone : « Herbe », comme aujourd'hui.
- Un puits, un bûcher disent où ils sont : « La Place du Puits », « La Grande Halle », en petit sous leur titre. Un four ou un moulin dehors aussi, et il se nomme comme les autres lieux.

### La carte, Agir : la pancarte elle-même
- Son petit menu : « Pancarte », et le nom du lieu dessous (« Halle, rien d'écrit »). **Aller**, **Modifier**.
- **Modifier** : la barre d'aujourd'hui. **Écrire** mène au champ du lieu si la pancarte en nomme un, sinon au panneau d'écriture d'aujourd'hui. **Supprimer**, si elle porte un nom, ouvre la question au-dessus de la barre : « Enlever la pancarte ? » / « Le nom « La Grande Halle » sera effacé » / **Oui**. Retoucher Supprimer ou toucher ailleurs annule. Puis : « Pancarte enlevée. On lit « Halle ». »
- La même question partout où elle peut partir : la touche du clavier, et ce qui l'enlève sans la viser.

### La carte, Regarder
- Les noms des lieux nommés, dans la bulle du jeu, au-dessus de leur pancarte. Si deux se gênent : dessous, à côté, plus haut ; sinon l'une se cache.
- **Jamais en Agir ni en Construire** pour une pancarte qui nomme un lieu. Une pancarte au texte libre garde sa bulle d'aujourd'hui.

### Construire
- Montré tel qu'en ligne. Rien n'est proposé quand on bâtit ou qu'on trace une zone.
- Une pancarte posée depuis Construire garde son panneau d'écriture ; si elle est à un lieu qui n'a pas de nom (décision 20), **Valider** donne ce texte comme nom : c'est le joueur qui vient de l'écrire là. (La décision 12 vaut pour les pancartes d'avant.)

### Royaume, Domaine, « Lieux » (nouvelle page)
- Dernière de la bulle « Domaine ». Suit le standard des pages.
- Trois sections : **Maisons** (les tiennes, puis celles des familles), **Zones communes**, **Travail** (halles, ateliers du dehors, enclos, champs). Une ligne chacun, une seule ouverte à la fois.
- Dessous le nom : « Halle 1, bois 36, pierre 40 » ; « Pancarte sans nom, bois 38 » ; « Sans pancarte, à bêcher », ligne un peu pâle.
- **Ouverte, avec pancarte** : le champ et **Garder** ; qui dort là, qui y travaille ; **Voir**.
- **Ouverte, sans pancarte** : « Pas de pancarte » / « Il en faut une pour le nommer » / **Poser** (ferme Royaume, pancarte en main) ; **Voir**.
- **Voir** montre le lieu en Regarder.

### Royaume, les autres pages
- **Maisons** : le nom à la place de « Maison 1 » et « Zone commune 1 ».
- **Réserves** : « Bûcher, La Grande Halle » ; « Quantités à garder » et l'écran d'un lieu, le nom en titre.
- **Bêtes** : « Le Clos des Moutons : 4 bêtes ».
- **Mes gens** : « Range la pierre à la Grande Halle » ; « Dort », et une ligne nouvelle « Travaille ».
- **Voisins** : une ligne nouvelle « Maison », le nom de leur maison ou « Maison 2 ».
- **Aujourd'hui** : « Plus de place : pierre » / « Plein : la Grande Halle ».
- **Ma famille** : « Nom de ta maison » devient « Nom de ta famille ». (Pas montré dans la maquette.)
- Le reste qui cite un lieu suit : Mon rang, « Ton avoir » ; les phrases de la simulation. Tout passe par une seule fonction.

### Messages et alertes
- « Pour l'hiver, le Clos des Moutons demande 24 bottes de fourrage… » La voix lit les mêmes noms.

### La carte d'une famille, et son « Nommer »
- **Avec pancarte** : toucher leur titre (ou **Nommer**) ouvre deux champs sur place, « Leur nom », « Leur maison ». Plus de fenêtre au milieu de l'écran.
- **Sans pancarte** (logés dans une maison à toi) : le titre est « Les Huet », sans plume ni bouton Nommer. Une ligne « Poser une pancarte » / « Pour nommer leur maison ». Une fois plantée, le petit menu de la maison s'ouvre sur le champ « Son nom ». À voir dans « Aller à… », Une famille logée, sans pancarte.
- **Enlever la pancarte** : « Le nom « La Boulange » sera effacé ». La maison n'a pas de nom : la pancarte s'enlève tout de suite.
- Leur pancarte, sur leur propre terre, ne s'enlève pas : elle est à eux. Devant une maison à toi, elle est à toi, et s'enlève avec la question.
- Une ligne de plus : « Leur maison » / son nom, ou « Sans nom ».
- Changer « Leur nom » récrit leur pancarte seulement si leur maison n'a pas de nom (décision 13) : aujourd'hui `nommerFamille` récrit tous les textes de leur terre.
- **Ils partent** : la maison garde son nom, donc sa pancarte. Trois endroits à reprendre dans `village.ts`, qui récrivent ou retirent le texte aujourd'hui : la maison laissée (« À vendre »), la famille suivante (« Les … »), et **le rachat, qui enlève les pancartes à texte** : si la maison a un nom, sa pancarte doit rester, sinon le nom s'effacerait.

## Six défauts du jeu actuel, à corriger à la construction

1. **Une même halle a deux numéros.** Réserves compte les halles à part (`nomDuBatiment`, `src/simulation/entrepots.ts`) : « Halle 1 ». Maisons compte maisons et halles ensemble (`nomMaison`, `src/jeu/interface/royaume/donnees.ts`) : la même serait « Halle 3 », quand son toit presse. Lu dans le code ; seule « Halle 1 » a été vue à l'écran. Et dans son petit menu, on lit « Halle », sans numéro. À corriger en premier : un seul nom, un seul numéro, qui ne change plus (décision 5).
2. **La fenêtre « Le nom de cette famille » dépasse à 320 px** et coupe **Garder**. Elle disparaît avec les deux champs sur place ; vérifier les autres fenêtres du même genre (`dialogue.ts`).
3. **Une zone commune ne se touche pas** : on tombe sur « Herbe ».
4. **La carte d'une famille qui demande quelque chose n'a pas de bouton Nommer.** Le titre à toucher y remédie, qu'elle demande ou non.
5. **La chronique récrit le passé** quand on renomme une famille : « Les Huet s'installent » prend le nom d'aujourd'hui (`lireChronique`, `lignee-lire.ts`). Voir « La chronique garde les noms du passé ».
6. **L'identifiant d'une zone commune retirée peut resservir** (`creerZoneCommune`, `village.ts`) : son nom ou son numéro passerait à une autre.

## À savoir sur la maquette

- La question « Cette pancarte est pour… » n'y est pas, ni « Nom de ta famille ».
- La pancarte se met toujours à la même place près du lieu, où que l'on touche autour. Dans le jeu, elle va sous le doigt.
- Elle est plantée d'un coup, un peu pâle ; dans le jeu, quelqu'un doit la bâtir.
- « Une famille logée » : les Huet sont montrés dans Maison 2 pour l'exemple.
- Dans le jeu en ligne, à gauche, le fond derrière le panneau d'écriture n'est pas au même zoom que le vrai.

## Dans quel ordre construire

1. Un seul numéro par lieu, qui ne change plus (défaut 1), et la fonction unique qui dit le nom d'un lieu.
2. À quel lieu est une pancarte, pour chaque sorte de lieu ; la question, s'il y en a plusieurs à portée.
3. Nommer, effacer avec « Oui », les parties en cours. Essayer avec d'anciennes parties (`tests/modele/anciennes-parties.json`).
4. Les petits menus, puis la page Lieux, puis les autres pages et les phrases.
5. La carte en Regarder.

Les étapes 1 à 3 touchent aux règles : GitHub vert **et** vérificateur indépendant avant la mise en ligne (`CLAUDE.md`).
