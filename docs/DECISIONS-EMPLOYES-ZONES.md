# Les employés s'organisent, et chacun ses affaires

Décisions du créateur, 31 décembre. Tout va au CHAPITRE 6 et part en ligne d'un seul bloc (« J'aime mieux tout envoyer d'un seul bloc pour le chapitre 6 »). Les phrases entre « » sont les siennes, dictées. « Proposé » : dit devant lui, pas confirmé mot à mot.

Maquettes (privées, à lui) : « Les travaux des employés » et « Les zones et les affaires de chacun ». Rien n'est branché dans le jeu pour l'instant.

## Le travail des employés

- **Sans liste, seulement les travaux simples** : aider aux champs, « aller chercher les roches, les branches mortes à terre, ramasser du foin aussi ». « Transformer des ressources, couper des arbres, ça, je ne veux pas. » Remplace la décision du 29 décembre (les ouvriers fabriquent tout seuls). Proposé : aussi ranger, garnir le feu, puiser, aider aux chantiers, se tailler un outil de bois.
- **La liste numérotée d'aujourd'hui reste** (Gens, fiche, Travaux). On y ajoute scier, cuisiner, forger, les ateliers et fours, remplir les coffres.
- **Tout ce que son personnage sait faire, un ouvrier peut le faire** (« Mon but »). La pêche de chaque jour est à tout le monde, mais dans une zone peinte au bord de l'eau, jamais « partout ». Les collets et la chasse se confient à quelqu'un du métier (« avec la spécialité du métier ») ; ce qu'il ne peut pas faire est dans une section à part, « Il lui faut un métier », avec le métier voulu. Reste à part ce qui se décide (parler, commercer, se marier, envoyer une bête au boucher).
- **La zone d'abord, la tâche ensuite** : on peint, et seules les tâches possibles à cet endroit paraissent. Remplace le cercle « Coin ». « Partout » reste possible.
- **Une zone de travail = un employé et une seule tâche.** Il peut en avoir plusieurs. Un autre peut peindre le même endroit ; il a alors la sienne. Les autres employés ne la voient pas, sauf sur la carte des zones.
- **Le bois** : quelqu'un coupe jusqu'à ce qu'il y en ait assez ; il sert d'abord au feu, aux chantiers et aux 10 bûches gardées des réserves communes ; le reste se scie. Personne pour scier : un avertissement, personne ne le fait à sa place. Bloqué, on passe à la tâche suivante.
- **Par employé, oui ou non** : « Collecter tout seul » (oui au départ, proposé) et « Produire tout seul » (non au départ).
- **Couleurs** : vert, en ce moment ; bleu, attend son tour ; jaune, bloqué pour un temps ; rouge, impossible ; gris, assez ou l'hiver. Sans icône. La phrase est toujours écrite à côté.
- **Page Gens** : un sommaire par employé, réduit à l'ouverture, qui s'agrandit. Travaux en menu déroulant (version A).
- **Choisir un travail** : une seule barre qui se déroule de haut en bas, un travail par ligne ; elle réunit « Ou partout » et « Un travail précis » (plus de bulles). Le nom sur une ligne, puis « une ligne seulement » de description, ou rien si le nom suffit. Approuvé.
- **Le temps où il ne fait rien** (31 décembre) : « le pourcentage de temps qui ne font rien. Dans la section Gens. Ça me donne une idée claire de qui a encore du temps. » Dans la liste, à droite et aligné (« Libre 81 % »), et dans la fiche : « OK. Parfait. » ; sans liste et à 25 % ou plus, la fiche ajoute « Donne-lui des travaux » (proposé). `temps-perdu.ts`.
- **Alerte** seulement si personne ne peut régler le problème ; le mot est au-dessus de la personne.
- **Absent** : ses tâches l'attendent, alerte après une journée. **Parti** : sa liste reste et se donne à un autre. **Copier une liste** : la copie est à part. **L'hiver** : les champs en pause, sans alerte.
- **Carte des zones** : une couleur par employé, hachures aux chevauchements. Elle s'ouvre comme en mode Regarder, « rien en bas, rien en haut », sauf une petite barre déroulante : tous les employés, à cocher, un ou plusieurs ; au départ, personne.
- **Le personnage du joueur est à part** : « Deux choses différentes. »
- **Anciennes parties** : « Tout le monde tout de suite », avec un message clair à l'ouverture.

- **Replanter**, une tâche de plus : un arbre pour chaque arbre coupé, « à la même endroit ou autour », jamais en ligne : « que ça soit un peu aléatoire ».

## Les outils

- Chacun garde le sien et ne le prête pas. S'il lui en manque un, il le taille en bois : deux bûches, même parmi les 10 gardées ; s'il n'y en a pas, il part en ramasser. Un outil à la fois.
- « Je la donne moi-même ou je peux définir quel rang chaque employé peut avoir » : la qualité permise se règle par employé, bois seulement au départ ; le joueur peut aussi donner un outil précis.
- Ses employés laissent toujours au joueur un outil de chaque sorte (« Oui, c'est parfait »).
- L'alerte « il faut mieux que du bois » attend qu'un travail exige vraiment du fer.

## Le transporteur

Il remplit les coffres d'un atelier ; l'artisan prend d'abord dans les siens. L'ordre de SA liste dit quel dépôt il remplit en premier (« Ah oui, parfait »). Il ne prend dans un autre dépôt que ce qui dépasse sa quantité à garder (règle d'aujourd'hui). **Dépôt de transit** (son idée, « Oui, on a le dépôt transit ») : un oui ou non dans « Quantités à garder ». Tout le monde y dépose, rien n'y reste, le transporteur le vide vers les autres dans l'ordre de sa liste.

Les commandes des gens au forgeron sont reportées (« On va attendre pour cette partie-là »).

## À qui sont les choses

Règles pures : `src/simulation/zones.ts`. Tiroir Construire, Zones, version A : choisir la sorte, peindre, puis associer la personne ou le prix. Toutes les zones se peignent au doigt.

- **Hors de toute zone** : au joueur seul. **Exception** : bois mort, foin et petites pierres par terre sont à tout le monde, partout.
- **Commune** : ateliers, outils et coffres pour ses employés. Une famille ne s'y sert qu'en dernier recours, quand elle n'a plus rien.
- **Personnelle** : à une personne, sans loyer. Le joueur peut tout y faire.
- **Louée** : le joueur y va et change les murs, mais ne touche ni aux affaires ni aux meubles du locataire. Remplace la décision du 26 décembre (propriétaire = tout modifier). Terre louée où la famille a bâti elle-même sa maison : elle seule change les murs.
- **Vendue** : le joueur s'y promène, sans entrer dans le bâtiment ni rien y faire, sauf la racheter : le jeu conseille un prix, il offre, la famille accepte ou refuse.
- **Hiérarchie** : vendue, louée, personnelle, commune. On ne peint pas sur une terre prise. On peut toujours traverser dehors ; les murs se contournent.
- **À louer, à vendre** : une famille se présente, il accepte ou refuse. Tant que personne ne l'a prise, la terre est à lui (proposé). Les familles adaptent leur maison à la forme peinte.
- **Nouvelle partie** : tout le terrain est commun ; la première maison en sort et devient à lui ; le terrain ajouté ensuite est à définir.
- **Ancienne partie** : tout le terrain actuel devient commun, sa maison comprise.
- **Fiche d'une famille** : « Repas pris au commun » et « Valeur de tout ce qui est pris ».

- **Expliquer les zones** : pas de guide, mais « une petite bulle à côté de la zone, qu'est-ce que c'est, pourquoi, comment » (le petit « i » qui existe déjà dans le tiroir de Construire).
- **Pas d'équipes** d'employés.
- **Images du tiroir** (planche des vingt scènes) : Commune, Le feu du soir (2) ; Personnelle, Le banc devant chez soi (4) ; À louer, La remise des clés (1) ; À vendre, La terre bornée (4).

## LA PRÉSENTATION FINALE, AVANT LA MISE EN LIGNE

**On construit d'abord, on présente à la fin** : « Tu peux pas construire et après ça me le présenter à la fin ? » (remplace la maquette de la section Gens demandée avant de réunir ; les deux premières sont approuvées). Avant la mise en ligne, il voit la section Gens VRAIMENT construite, à toucher, à côté de celle en ligne. Rien ne part sans son accord. Un choix qui n'est pas dans ce cahier lui est demandé en route.

Elle réunit : le sommaire par employé et ses couleurs ; Travaux (zone peinte, menu déroulant, ordre, copier une liste) ; Collecter et Produire tout seul ; « Ses outils » et la qualité qu'il prend de lui-même ; le transporteur ; l'employé absent ou parti ; la carte des zones ; les alertes ; et ce qui existe déjà (salaire, habits, qui cherche du travail, babillard, renvoyer) ; la page Voisins avec les deux lignes sur le commun.

« Ses outils », tel que montré dans la seconde maquette : approuvé (« Oui, je l'approuve »).

## Garde-fous

- Un besoin manquant ralentit, ne tue jamais : essai « personne ne dépérit » sur 60 jours, zone mal peinte comprise.
- Les stocks se comptent et se prennent par une seule porte, `cote.ts` : la propriété y passe, sans en ouvrir d'autre.
- Mesurer le coût avant de lever la limite de 400 cases d'une zone commune.

## LA MAQUETTE DEMANDÉE DÈS QUE L'ÉTAPE 4 EST FINIE

Page HTML interactive, « l'ancienne version à gauche et la nouvelle à droite », côte à côte, avec « une petite barre en haut » pour choisir la situation : « quand tu peins, voici comme ça ; quand un ouvrier manque de quoi, voici comme ça ». « Toutes les situations possibles ». Elle couvre la page Gens et la page Voisins, pour qu'il valide tout le fonctionnement.

Créée le 31 décembre, privée : https://claude.ai/artifact/34BCDZ3HaaXqsBy2ETqvZ6. Le vrai jeu des deux côtés, séparée par chapitre à sa demande (1er janvier), six chapitres, 54 situations, neuf employés, quatorze questions rangées par chapitre ; ses réponses sont attendues.

## OÙ EN EST LA CONSTRUCTION (branche `claude/essai-employes-zones`)

- Étape 1 (débloquer) : construite, APPROUVÉE par lui le 31 décembre (« approuvé par moi »). L'accord pour mettre en ligne reste à demander, en un seul bloc. `production.ts` (`produit`, `chargeDe`), `outils-a-soi.ts`, `ses-travaux.ts`, `collecte.ts`.
- Étape 2 (page Gens) : construite, APPROUVÉE par lui le 31 décembre. Couleurs, Outils, copier une liste, `listes-laissees.ts`.
- Étape 3 (zones de travail) : construite, APPROUVÉE par lui le 31 décembre. `zone-peinte.ts`, `zone-de-travail.ts`, `dictee.ts` (peindre, carte des zones).
- Étape 4 (zones commune et personnelle) : construite, à lui présenter dans la maquette. `terres.ts`, `au-commun.ts`, `dictee.ts` (`peindreTerres`), `construire/zones.ts`.
- Étape 5 (transporteur) : construite, à lui présenter dans la maquette. `Consigne.depot`, `remplirSelonSaListe`, `reglerTransit` (`entrepots.ts`), `arrivee` (`ramassage.ts`), `replante.ts`. Choisi par prudence, PAS décidé par lui (questions dans la maquette) : on ne dépose au transit que s'il n'est pas plus loin que le vrai dépôt ; replanter ne coûte rien ; les souches d'avant comptent aussi ; un bâtiment avec un atelier ne peut pas être un transit.
- Étape 6 (louer, vendre, racheter) : construite sur `claude/essai-louer-vendre`, à lui présenter. `louer-vendre.ts`, `dictee.ts` (le prix), `compteurPrix.ts`, `carteFamille.ts`, `royaume/familles.ts`.
- Sa vraie partie rejouée avec des listes (1er janvier, 72 h puis 25 jours) : santé 1,00, outils taillés, chantier fini, transit vidé, arbre remis. Corrigé ensuite : celui qui scie ne dit plus « un tel en coupe » quand cet autre n'a plus d'arbre ; un arbre planté (par lui ou par « Replanter ») se coupe une fois grand dans une zone « Couper du bois » : « Un employé peut-il couper les arbres que tu as plantés toi-même ? Oui » (1er janvier). « Ne coupe pas les arbres fruitiers et buisson » (1er janvier) : fruitiers et buissons plantés restent debout ; les buissons sauvages ne s'enlèvent que par « Débroussailler », une tâche à part. PAS décidé non plus : une zone de travail peinte par-dessus sa zone personnelle y ouvre tout à l'employé (`refusDuLieu`, règle de l'étape 4), donc ses arbres plantés là se coupent aussi (vu à l'essai, 60 h). À lui dire aussi : les arbres d'ornement (arbre bleu, saule) se coupent comme les autres ; un arbre planté avant que le jeu retienne sa date compte comme grand. Un outil rangé dans une caisse hors du commun se prend encore : le registre ne dit pas dans quelle caisse il est.
- Maison vendue par une zone, puis abandonnée (`TerreFamille.convenu`) : elle se reprend au prix payé, même si l'on attend, pour qu'on ne gagne rien à chasser la famille par l'impôt (883 pièces par tour, mesuré). Fait par prudence, à lui confirmer ; les autres maisons laissées gardent la moitié du prix.
- À la toute fin, une seule fois : refaire les empreintes (`*-identite.test.ts`, `socle-chapitre-4`, `chapitre-4-allume`), après avoir prouvé que seules les règles voulues les changent.

## CHOIX PRUDENTS DE L'ÉTAPE 6, À LUI DEMANDER (rien de ceci n'est décidé)

- Sans aucune zone peinte, des familles viennent encore demander une terre, comme aujourd'hui ; leur carte dit de peindre.
- Loyer : le jeu conseille la part de la page Impôts sur ce que gagne une famille modeste (90 pièces) ; au-delà d'un quart de ses gains, elle ne vient pas. Le loyer convenu remplace le taux de la page Impôts pour cette famille, et attend toujours le rang de paysan libre.
- Prix de vente : la valeur de la terre et de la maison ; personne n'achète au-delà de 30 % de plus.
- Une zone où restent ses affaires, un champ, un pré, ou plusieurs maisons ne se donne pas.
- Rachetée, la famille s'en va tout de suite, sans tort à la réputation ; ce qu'elle doit encore est retiré du prix. Seules les terres vendues par une zone peinte se rachètent ainsi.
- Une famille partie libère sa zone ; la maison qu'elle a bâtie reste à racheter pendant un an, comme aujourd'hui.

## SES CHOIX SUR LA MAQUETTE (1er janvier), mot à mot : ils font foi et remplacent ce qui les contredit plus haut

Ensuite : « tu pourras me proposer une nouvelle actualisation de la maquette avec les correction et en dessous mes reponses et tu peux me reproposer si j'accepte ou on change. Avec mon historique je saurai quoi regarder. »

**« Ça me va »** : chapitre 1, tout sauf ce qui suit ; chapitre 3 : Après avoir peint, La pêche, Plus rien dans sa zone, La carte des zones ; chapitre 4 : tout sauf ce qui suit ; chapitre 5 : « tout me va » ; chapitre 6 : Les quatre zones, Peindre une terre à louer, Une famille arrive rien n'est peint, Une famille veut louer, Une famille veut acheter, Une famille locataire, Leur maison suit ta forme, Tes zones louées ou vendues.

**À changer**
- Il manque de bois, personne n'en coupe : « mettre une petite pastille rouge a cote de son nom pour signifier que nous avons du rouge ».
- La page Travaux : « compacte moi les fleches de droite soit le ^ et lautre inverser avec le x plus compact a droite. On peux enlever le partout et essaie de mettre le m2 peint a cote de dans sa zone. Enlever dans sa zone si cela n'indique rien et si oui me l'ecrire dans la session et me revenir si je dois le supprimer ou non ».
- Choisir un travail : « Possible de mettre le tout par categorie. Si tu ne sais pas propose moi des categories. »
- Il lui faut un métier : « Insere le dans ou choisi un travail partout mais met le en gris et mettre sa raison en dessous comme forger un outil, il faut etre forgeron. Il peut etre afficher si la forge est dans la zone sinon ne pas afficher. Un peu comme les autres travail. »
- Copier une liste : « Il ne sajoute pas, il remplace, difference. Important de mentionner que copier est copier. »
- Ses outils : « a place de mettre le texte, pourquoi pas les icone que nous avons dans outils ? une petite tuile avec sa barre de durabilite en dessous. »
- Un employé est parti : « A place de bulle une barre defilance un peu comme la carte des zone et tu selectionne a qui tu le donne. »
- Quand tu peins sa zone : « le menu pour peindre doit etre affiche en bas et non en haut et affiche le selon nos standard. »
- La fiche d'une famille : « je vois le au commun, mais javais mentionner une ligne pour le nombre de jour de repas pris je crois et le second est le montant monetaire quil ont pris en ressource dans nos entrepot ».
- Choisir le loyer : « je crois que le prix peu varier en fonction de la classe de la famille. Disons que haute noblesse peut supporter des prix. Je crois qu'il serait interessant davoir une jauge d'accpetation ou non. Genre 50% de chance qu'il accepte. S'il refuse, il part, sinon il demenage. AUssi, nous pouvons aussi varier le loyer plus tard et nous avons toujours cet jauge d'Acceptation. Plus la famille est aisé, plus il peut supporter un cout eleve. »
- Choisir le prix de vente : « meme chose que le loyer ». Racheter une terre vendue : « meme chose que louer et vendre ». Racheter, depuis Voisins : « meme barre qui s'affiche ici que la diapo avant ».

**Remarques**
- La page Mes gens : « petite precision que veut dire travail dans la fiche de l'employe ? » (lui répondre)
- Il lui manque un outil : « il peut soit se tailler un outil en bois ou s'il est autorisé a de meilleur qualité, il peut aller en chercher, s'il en ont de dispo ».
- Collecter et produire tout seul : « produire tout exclus les outils quil doit se faire en bois sil en manque ».
- La pêche : « un peu comme toutes les autres tache, nous enlevons partout comme option ».
- La carte des zones : « tu peux compacter plus la liste, supprimer lespace entre les noms ». Le petit « i » : « compacte entre les description, moins despace ».
- Choisir un dépôt à remplir : « comment tu sais que cest remplir bucher et remplir le grenier et non remplir les roches ? si dans la zone il y a plusieurs rangemnet » (lui répondre)
- Les quatre zones : « A louer, changer le nom par Zone a louer et a vendre par Zone a vendre ».
- Une famille veut louer : « Sinon, comment lui proposer un autre endroit ou zone ? »

**Réponses aux questions**
- Commun presque vide : une famille laisse deux jours de vivres à tes gens.
- Un employé s'en va : sa zone personnelle redevient au joueur seul.
- Sans liste, il range, garnit le feu, puise et aide aux chantiers : oui. Couper un arbre choisi par le joueur : non, il faut « Couper du bois » dans sa liste. Presser le raisin : non, il faut le lui confier.
- Transit plus loin que le vrai dépôt : toujours au dépôt de transit.
- Replanter ne coûte rien.
- Aucune zone peinte : des familles viennent quand même, et leur carte dit de peindre.
- Loyer conseillé 90 pièces, 225 au plus : oui. Aucun loyer avant paysan libre : oui, et le jeu le dit quand on fixe le loyer.
- Terre rachetée : la famille RESTE et paie un loyer. Le prix compte la terre et la maison. Les terres vendues avant la mise à jour se rachètent aussi.
- Plusieurs zones libres : la famille choisit, le joueur accepte ou refuse.

**Fait depuis (employés et listes)** : pastille rouge ; page Travaux serrée, sans « Partout », les m² à côté de « Dans sa zone » ; travaux par catégorie (huit, proposées : Bois et forêt, Champs et récoltes, Manger et boire, Bêtes, Ateliers et outils, Bâtir et réparer, Pierre et mine, Ranger et chauffer) ; métier manquant en gris dans sa catégorie, seulement si l'on a l'atelier ; copier remplace ; outils en tuiles ; liste d'un parti dans une barre déroulante (elle s'AJOUTE encore à celle de qui la reçoit : à lui confirmer) ; peindre en bas de l'écran ; carte des zones et bulle « i » serrées ; transit toujours. « Travaille » s'appelle « Lieu de travail ». Dehors (arbres, rochers, buissons, souches, branches, pêche, collets), choisir un travail fait peindre sa zone ; une ancienne liste sans zone continue comme avant.
## LA JAUGE D'ACCEPTATION, telle que construite (`acceptation.ts`, `louer-vendre.ts`)

Ses mots plus haut font foi. Choisi pour construire, PAS décidé mot à mot par lui :
- Loyer : 95 % de chances au loyer conseillé (90) et 10 % à 225 pour une famille modeste ; un métier qui gagne plus et une maison aisée repoussent la limite (jusqu'à 541 pour un forgeron aisé). Vente : 90 % au prix conseillé, 10 % à 30 % de plus pour une modeste. Le tiers comptant reste exigé.
- Le sort est écrit d'avance pour chaque famille et chaque zone : recharger ou changer de quelques pièces ne le rejoue pas.
- Refus d'une famille qui attend : elle repart ; un ouvrier qui fondait sa famille reste à ton service. Les frais d'une annonce ne sont pas rendus.
- Changer un loyer : plus bas, toujours accepté ; une seule hausse par saison ; refusé, ils s'en vont tout de suite, et l'estime baisse d'autant plus que le loyer était hors de leur portée (au pire, comme un renvoi).
- Un loyer accepté ne les fâche pas comme un impôt trop lourd, et ne prend jamais plus de 42 % de ce qu'ils gagnent.
- Rachat : 0 % sous ce qu'ils ont payé, 90 % environ au prix conseillé ; les pièces vont dans leur bourse, leur maison, leurs meubles et leur jardin deviennent au joueur, et ils louent au loyer conseillé.
- « Autre zone » : la famille choisit d'abord, le joueur peut lui proposer une autre de ses zones libres.
- Le sort tient à la famille et à la sorte (louer, vendre, racheter), plus à la zone : repeindre ou proposer une autre zone ne le rejoue pas. Un rachat refusé ne se rejoue pas non plus au même prix : il faut offrir plus.
- À LUI FAIRE DIRE (argent, trouvé par le vérificateur) : un loyer impossible chasse une locataire qui a bâti ; sa maison se rachète à moitié prix (621) et se revend (1297 conseillé, dont 185 de terre nue) : 676 pièces de gain, estime 65 puis 59. Le renvoi ordinaire donnait déjà autant, après 12 jours.

## SES CHOIX, DEUXIÈME TOUR (1er janvier) : ils font foi

« J'accepte » : tous les écrans revus (27), sauf **la page Travaux** : « Colle les de 50% encore » (les flèches et le x).
- Une zone de coupe peinte par-dessus sa zone personnelle : l'employé y coupe aussi ses arbres plantés. « Oui, si tu as peint sa zone là. » (fruitiers et buissons toujours exclus)
- La liste d'un employé parti REMPLACE celle de qui la reçoit, comme pour copier. Fait.
- Un outil rangé hors de la zone commune : l'employé ne le prend pas. Fait : `OutilReel.ou` suit chaque outil d'une réserve à l'autre (`situerLesOutils`).
- Loyer au-dessus de 225 : oui, selon la famille.
- Un locataire qui refuse une hausse part à la fin de la saison, et non tout de suite. Fait : il reste à l'ancien loyer, et s'en va le premier matin de la saison d'après ; l'estime baisse au moment du refus.

Troisième tour : « J'accepte : La page Travaux ; Un employé est parti ; Changer le loyer plus tard. On change : rien. » Tous les écrans sont acceptés. L'accord de MISE EN LIGNE reste à lui demander, après les dernières vérifications.

**Faire partir un locataire** (renvoi, ou loyer trop haut), 1er janvier : « On peux le faire mes ton estimé de soi prend un gros coup plusieurs de point. Genre 9. Ensuite le locataire part avec ses biens et la maison peut etre endommager et peut mettre la maison a terre donc tout est permis et des chances que la situation se produit pour tout peut arriver. » Construit : estime −9 dans les deux cas (c'était −6 pour un renvoi), meubles emportés, et pour la maison : 45 % rien, 40 % abîmée de moitié, 15 % à terre (`COLERE_DU_DEPART`). Les pourcentages sont choisis pour construire. Une maison bâtie par le JOUEUR peut être abîmée (son toit), jamais mise à terre : à lui dire. Le sort est écrit d'avance, famille par famille.

**Corrigé après la relecture de f9431fb (vérificateur)** : l'estime ne baisse plus deux fois (loyer refusé, puis renvoi) ; une maison abîmée ne rapporte plus davantage qu'une intacte (le prix de rachat ne baisse que de la moitié de ce que son toit a perdu) ; un ouvrage commandé dont la matière est hors de la zone commune le dit (fenêtre de l'atelier, ligne de l'employé, alerte) quand le joueur n'y va pas de lui-même ; un outil vendu ou cassé sort de la réserve où il était rangé.

**Plein prix (1er janvier)** : « Si tu fais partir une famille, sa maison se rachète-t-elle à son plein prix ? » Réponse : « Oui mais quel autre manière on pourrais etre affecter par le départ au niveau de la parti ? » Construit : `MaisonLaissee.chassee`, plein prix moins l'usure du toit, et attendre ne la rend pas plus rentable. Partie d'elle-même, elle reste à moitié prix. Les autres effets d'un départ sont en discussion, rien n'est décidé.

(Répondu plus bas : une famille partie à cause des impôts.)

## SES CHOIX, MENUS ÉPURÉS (1er janvier), mot à mot : branche `claude/essai-epure`

- « Je garde l'après » : « Le reste », dans sa fiche ; La page Travaux ; La fiche d'une famille ; Choisir le loyer ; À faire, dans Aujourd'hui ; Une réserve hors zone ; Un transit qui ne se vide plus ; Le message à l'ouverture.
- La fiche d'un employé : « Pourquoi ne pas fusionné outils et habit comme nous avons avec notre page » (donc un seul bouton « Équipement »).
- Changer un loyer, depuis Voisins : « Le bouton pour choisir le loyer je le veux vraiment petit et ce partout pour aller chercher le plus de gain despace ». Même remarque pour Racheter (Voisins et sur sa carte), Une famille veut louer, Changer un loyer sur sa carte (« Approuvé mais change le bouton comme les autre »).
- Peindre une zone : « Aucun changement ici » (compris : on garde l'avant).
- Boutons toujours visibles : Travaux, Outils, Voir, et « Le reste ».
- Avant de construire le bouton : « Présente moi avant 5 version du bouton » (dicté « Période moi »). Choix attendu.
- Bouton du prix : « version 1, « Tout réuni » » (sur cinq) : le nom et les chances à gauche, le petit compteur à droite, une barre dessous ; le même partout.
- Deuxième tour : « Je garde l'après » pour les neuf écrans revus ; « Je garde l'avant : rien ; Autre chose : rien ». Tout est accepté, donc réuni au chapitre 6.

**Partie à cause des impôts (1er janvier)** : « sa maison se rachète-t-elle aussi à plein prix ? » Réponse : « Elle sera décrépitude et oui ». Construit : plein prix, et toujours en mauvais état (la moitié de son état ; son toit est à refaire une fois reprise). Les états dessinés de toute la maison viendront avec l'idée « maisons qui vieillissent ».

**La ligne « Ne fait rien X % » de la fiche** : retirée avec son accord (premier tour des menus épurés, dont le texte disait : « « Libre 8 % » est déjà à côté de son nom, alors « Ne fait rien » s'en va »). « Libre X % » reste dans la liste. « Carte des zones » ne change pas.

**À savoir (vérificateur, tête 1ad85dc)** : tout le terrain étant commun à l'ouverture, le puits du joueur sert aussi aux familles du village. Dans une partie à deux familles, leur bonheur monte un peu (93 à 96 en 60 jours) et l'estime aussi (84 à 90). À dire au créateur. Peindre la zone commune ailleurs le reprend.

**« Ramasser » dans une zone (2 janvier)** : sa question : « au niveau de la collecte des employés pour les branches, roche, etc, Sont il limite a une zone ou il vont aller parcourir toutes la carte si des brindilles se trouve de lautre cote de la carte ? » Un essai a montré que la zone peinte ne comptait pas. Proposé : dans une zone, il ramasse là et seulement là, et s'arrête quand il y en a assez ; sans zone, rien ne change (120 mètres au plus autour du terrain de départ). Sa réponse : « Corriger Ramasser ». Construit : `ramasserDansSaZone` et `etatDuRamassage` (`collecte.ts`), `trouverDansLaZone` (`lieux.ts`). Vaut même si « Collecter tout seul » est décoché, à son rang dans la liste. Avec lui, trois phrases : « Attend une liste de travaux » ne change plus d'une minute à l'autre ; une pause se dit sous le premier travail (« Reprend à son réveil ») ; des miettes sans place (moins d'un de chaque), ou les provisions au sec dans le baluchon, ne valent plus ni rouge ni alerte (vu dans sa vraie partie : « Plus de place pour le pain », dès qu'un autre tas était pris).

**Précisé après trois relectures indépendantes (2 janvier)** : « assez » compte aussi ce qui est déjà par terre et que l'on peut rejoindre (la liste dit alors « Il y en a déjà par terre, à ranger ») ; il rentre sa collecte avant d'en chercher d'autre ; une zone donnée en plein voyage vaut tout de suite ; s'il s'en va ou si sa liste change, personne n'hérite de ce qu'il s'était noté ; un ordre du joueur, lui, reste. Choisi par prudence, dit au créateur : un enfant ne part pas ramasser seul (un voyage prend la journée), comme sans zone. Reste à faire un jour : un avis du babillard avec une zone « Ramasser » est sans effet.

**Un enfant et « Ramasser » (2 janvier)** : « Un enfant peut-il aller ramasser tout seul dans une zone ? » Réponse : « non garder ainsi ». C'est donc sa décision : un enfant ne part pas ramasser tout seul, avec ou sans zone.

**« Ramasser » au babillard (2 janvier)** : « vas y corrige ». Construit : un avis « Ramasser » envoie le premier employé libre dans la zone peinte, et seulement là ; sans zone peinte, autour du panneau, comme les autres avis. La feuille s'en va quand il y en a assez, ou reste si elle vaut chaque jour. S'il en manque encore mais que tout est ramassé, elle attend que ça revienne (`feuilleRamassee`, `oublierLaFeuille`, `collecte.ts`).

**Relu trois fois par un vérificateur indépendant (2 janvier), sans opposition à la fin** : un endroit fermé est retenu une heure environ (`ramasse/<pied>` dans `inaccessibles`), puis réessayé, comme un arbre à couper ; rien ne reste au nom d'un employé une fois la feuille rendue, retirée, ou lui parti. À savoir : une feuille « Ramasser » pour des pierres attend tant qu'aucun dépôt ne dit combien en garder.
