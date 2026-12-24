# Notice de la simulation (étape 3)

Des gens qui marchent, travaillent, mangent et dorment. Fonctions pures, sans écran, sur la partie « carte » seulement : en Atelier, rien ne tourne. Tout s'importe de `src/simulation` (`index.ts`). L'état tient dans `etat.simulation` (types : `contrat.ts`), il est immuable et s'enregistre avec la partie. Les réglages sont dans `donnees/`, jamais dans la logique.

## Brancher

```ts
const r = commencer(etat, { nom });              // une fois, sur un pays neuf ou d'avant l'étape 3 : le joueur seul et son baluchon
h = passerLeTemps(h, avancerPartie(h.present, dt)); // à chaque image, À LA PLACE de pousser(h, avancer(h.present, dt)) du modèle
```
- `passerLeTemps` (modèle) ne crée pas de pas d'annulation, même quand un arbre tombe. « Annuler » ne défait jamais ce que les gens ont fait : stocks, arbres abattus (`parTravail`, `simulation.enleves`), rochers déplacés. Le contenu d'une réserve enlevée ou annulée tombe à terre, il n'est pas perdu.
- Les commandes rendent un `Resultat` comme le modèle : passe-les à `pousser` (sans pas d'annulation).
- `avancer(etat, heures)` fait passer des heures de jeu. Un pas vaut une minute ; dix petits appels donnent exactement la même chose qu'un grand.

## Trois sortes de gens

| `statut` | Qui | Reçoit des ordres |
|---|---|---|
| `joueur` | le personnage que l'on contrôle. Il travaille de ses mains tant que le joueur le veut, même devenu employeur | oui, directement |
| `solde` | ses ouvriers, plus tard sa famille | oui, de vive voix |
| `libre` | le reste de la population | jamais : `ordonner` refuse et le dit |

Au départ le joueur est seul, sans famille. Il pourra se marier quand d'autres familles seront arrivées (étape 4) : `parente` garde la place.

**Ce que fait une personne, dans cet ordre :**
1. ses **besoins vitaux** (faim, sommeil, froid, repos). Sous un ordre, elle tient plus longtemps (`SEUILS_ORDRE`), puis s'interrompt et reprend l'ordre ensuite ;
2. ses **ordres directs** (`ordonner`), en file, faits une fois ;
3. ses **ordres permanents** (`donnerConsignes`), une liste suivie chaque jour jusqu'à nouvel ordre : le premier travail de la liste qui a quelque chose à faire ;
4. les avis du **babillard** (étape 3) ;
5. les **tâches désignées** restantes (`designer`, `designerZone`, champs, rangement) si `autonome` ;
6. sa **vocation** : la routine de son métier (`donnees/vocations.ts`), à ses heures. Le personnage du joueur, lui, attend.

**Désignations et ordres permanents.** Une désignation est un travail DISPONIBLE, à qui veut. Un ordre permanent dit À QUI il revient et dans quel ordre. Il choisit parmi les désignations de sa sorte et de sa zone ; pour les arbres, rochers et buissons d'une zone où rien n'est désigné, la personne désigne elle-même le plus proche. Une tâche née d'un ordre direct est réservée (`pour`).

**Portée de voix** (`VOIX` : 18 m, 7 m à travers un mur). L'ordre vient du personnage (`donnePar`). Trop loin, il reste en attente (`transmis: false`, ou `consignesEnAttente`), le résultat porte l'avis « Il n’entend pas : approche-toi, ou il le recevra à son retour. », et il se transmet à la première rencontre. `ordonner(etat, ID_JOUEUR, { genre: 'prevenir', personneId })` envoie le personnage le lui dire. En attendant, l'autre continue ce qu'il faisait.

## Prévu, pas encore fait

- **Obéissance** (étape 3) : à la solde, on obéit si l'on est payé (`contrat`) et pas à bout. Sinon on travaille mal, puis on s'en va, après avoir prévenu le joueur, avec un délai lisible.
- **Babillard** (étape 3) : objet du dehors `babillard`. Plusieurs possibles, chacun pour sa zone (`BABILLARD.zone`) ; chacun va au plus proche. Un `Avis` est un travail décrit comme un ordre permanent, ponctuel ou quotidien, avec priorité, métier, bras voulus, salaire, et qui s'en charge (`pris`). Le joueur prépare ses avis quand il veut (`a_afficher`) ; ils ne se voient des autres qu'une fois cloués, au babillard même, par son personnage ou par la personne de confiance qui le tient (`intendants`). Clouer, changer, retirer est une tâche comme une autre, prioritaire pour l'intendant. Pas de gestion à distance. Point d'accroche : `travailAffiche` (`ordres.ts`). Dessin : `avisAffiches(etat, objetId)` donne le nombre de feuilles.
- **Familles indépendantes** (étape 4) : `statut: 'libre'`, leur vocation, leurs réserves à elles, les offres payées lues au babillard.
- **Autres lettres** : le messager peut porter d'autres `Lettre.genre` (nouvelles, commandes, impôts du seigneur). Seul le premier bon de terrain existe.

## Chantiers

L'état du jeu contient ce que le joueur VEUT (maisons tracées, meubles et objets posés) ; la simulation retient ce qui est FAIT (`faits`, `batis`). Le joueur trace, pose, étire et annule avec les commandes habituelles du modèle, sans rien appeler de plus.
- **Quand le temps passe**, ce qui manque devient un chantier, ce qui est en trop est démoli et rend la moitié de ses matériaux, jamais le travail. Temps arrêté, rien n'est décidé : essayer puis annuler ne coûte rien. Agrandir une maison garde ce qui est bâti et ne demande que le reste. Déplacer ne coûte rien.
- **Maison** : fondations, murs, charpente, toit, portes et fenêtres, sols. Le devis de `src/economie`, partagé entre les étapes. Elle arrête une fois les murs levés (`estDebout`), abrite une fois le toit posé (`estCouverte`).
- **Meuble** : fabriqué près du bois, puis porté et posé, une fois la maison couverte. Un feu, un objet du dehors, une clôture se font sur place.
- L'ouvrage n'avance pas plus vite que les matériaux n'arrivent. Un jour de recette vaut `HEURES_JOURNEE` heures d'artisan.
- **Qui sait faire** : avec le métier de la recette, tout ; sans lui, seulement le niveau 2 au plus, et moins bien (`SANS_METIER`). `Fait.qualite` retient le soin.
- `ameliorer(etat, meubleId, finition)` : règles et prix de `coutAmelioration`. `finitionDe(etat, meuble)` pour le dessin.
- Dans une partie d'avant les chantiers, tout ce qui est posé existe déjà.

## Vivre au début

- **Hutte** (`hutte_branches`, `ABRIS`) : 8 bûches, un jour et demi, un seul dormeur ; à peine mieux que dehors.
- **Outils** : une seule ressource. `outillage` retient combien sont de bois et leur usure. Fer : 200 heures d'ouvrage ; bois : 40 heures, 70 % d'efficacité. Quand il en manque, les gens en taillent un d'eux-mêmes avec deux bûches.
- **Manger** (`NOURRITURE`) : chaque aliment a ses rations et son goût, cru et cuit. Le blé, la viande, le poisson, le riz et la farine demandent un feu garni à moins de 40 m de la réserve. Un repas mêle trois aliments. Bon, cuit et varié, il fait monter l'entrain (`moral`), qui change l'ouvrage de -12 % à +8 %.
- **Le sac** du baluchon (`baluchon: true`) garde 40 unités de vivres et de graines au sec, et reste une réserve. À terre, on perd 2 % par jour.
- **Ramasser partout, couper chez soi** : `glaner` marche sur toute terre découverte ; abattre et casser demandent de posséder l'endroit.
- Quand il reste moins de quatre jours de vivres, récolter passe devant tout le reste.

## Lettres et terrain

- Le jour 2 à 8 h, un messager entre dans le pays, rejoint le joueur, lui remet une lettre et repart. C'est une personne `libre` de plus dans `gens`.
- `lettres(etat)` : `{ id, de, titre, texte, surface, lue, jour }`. `lireLettre(etat, id)` rend l'état où elle est lue.
- `devisAchat(etat, cases)` pendant que le doigt peint, `acheterTerrain(etat, cases)` au lever, À LA PLACE de `devisTerrain` et `agrandirTerrain` : le bon paie d'abord les cases les plus chères, les pièces le reste. Solde : `etat.simulation.terrainOffert`.

## Lire (moteur)

- `chantiers(etat)`, ou `chantierDe(etat, id)` : étape, `fraction` de l'étape, `avancement` de l'ensemble, `etapes` une à une (0..1), matériaux voulus et apportés, `raison` s'il est arrêté. Null : la chose est finie. Tant qu'il est là, un meuble ou un objet n'est qu'une intention : à dessiner en transparence.

- `gens(etat)`, à chaque image : `{ id, nom, statut, x, y, angle, personne, dessin, pose, travail?, meubleId?, porte, phrase, ordres, consignes, enAttente, aPortee }`. La position glisse entre deux minutes. `pose` : `debout`, `marche`, `travaille`, `mange`, `dort`, `se_chauffe`, `se_repose` ; `travail` choisit le geste et l'outil ; `porte` ce qu'on voit dans ses bras. Quand il dort ou se chauffe, `meubleId` est le lit ou le feu occupé : c'est là qu'il faut le dessiner.
- Pour dessiner : `dessinerPersonne(ctx, g.personne, g.dessin)`. `dessin` porte position, angle, pose (les 50 du dessin), phase, objet porté, hiver et nuit ; `personne` reste le même objet d'une image à l'autre. En marche, la phase suit les mètres parcourus. Le dormeur est déjà placé sur son lit.
- `traces(etat)` : `pistes`, à donner telles quelles à `dessinerTraces` (elles n'existent que par temps de neige, un jour au plus), et `sentiers` `{ graine, chemin, nombre, age }`, où `passages` vaut `tassement(nombre)`.
- `tachesMarquees(etat)` : ce qui est désigné, `avancement` 0..1, `gens` dessus, `raison` si rien ne se passe.
- `champs(etat)` : cases dans l'ordre du travail, `phase` (`friche`, `bechee`, `pousse`, `mure`), `croissance`, `herbes`, travail en cours et sa part faite, récolte attendue, jours avant la récolte.
- `marquesAuSol(etat)` : souches et terre nue, `reste` de 1 à 0 à mesure que l'herbe repousse.
- `stocks(etat)` : réserves, feux et tas à terre, avec contenu, `occupe` et `capacite`. Un feu brûle si son stock contient du bois et que quelqu'un est là par temps froid.
- Portes : la simulation les ouvre et les referme elle-même dans `etat.portes`.

## Montrer et commander (interface)

- Bande : `inventaire(etat)`, `pieces(etat)`, `joursDeNourriture(etat)`. Une réserve touchée : `stockDeLObjet(etat, id)`.
- `alertes(etat)`, une fois par seconde : `{ id, niveau: 'grave' | 'attention' | 'info', phrase, ou?, personneId? }`, du plus grave au plus léger.
- Désigner : `designer(etat, { genre, … }, priorite?)`, `designerZone(etat, genre, casesDuPinceau(…))`, `annulerTache`, `prioriser(etat, id, 1 | 2 | 3)` (tâche, champ ou chantier), `reglerImportance(etat, sorte, 0..3)` pour toute une sorte de travail. Un buisson se désigne ici au lieu du `debroussailler` immédiat du modèle.
- Champs : `creerChamp(etat, cases, 'ble' | 'legumes')`, `changerCulture`, `supprimerChamp`. Un potager posé se cultive tout seul ; un arbre fruitier donne à partir de sa deuxième année.
- Ordres : `ordonner(etat, personneId, demande, { file? })`. Demandes : celles de `designer`, `tache`, `champ`, `cueillir`, `porter`, `aller`, `manger`, `dormir`, `chantier`, `prevenir`. `annulerOrdres`, `donnerConsignes(etat, personneId, [{ travaux, zone?, parcelleId? }])`, `reglerAutonomie`.

## Règles

- **Rien ne se crée ni ne disparaît sans raison.** `bilan` tient le compte par cause : `depart` + `recolte` + `fabrique` + `rendu` = ce qui est là + `mange` + `brule` + `utilise` + `use` + `perdu`.
- **Personne ne meurt.** La santé baisse après trois jours sans manger, ou un froid trop long ; à zéro, on travaille au quart de ses moyens, assez pour se tirer d'affaire.
- **Marche.** Grille de 1 m, par tuiles de 32 m. Arrêtent : eau (sauf pont), montagne, rochers, objets à emprise, murs, murets et clôtures (des traits qu'aucun pas ne coupe). Laissent passer : portes et portillons que `peutPasser` autorise, passages sans battant, rangées de poteaux, et les portails des clôtures, qui sont des portes. Les troncs se frôlent, les meubles se contournent, ou s'enjambent s'il n'y a pas la place.
- **Coûts** (`MARCHE`) : sol peint ou pont de 0,6 (pavés) à 0,8 (terre battue) selon sa fiche (`marche`), herbe et intérieur 1, champ cultivé 1,35, forêt 1,5, marécage 2,4 ; la neige épaisse ajoute six dixièmes (deux sur un sol peint). Sous une halle on est dehors : le sol garde son coût.
- **Aucun chemin** : `chercherChemin` rend un `motif` (`eau`, `barree`, `murs`, `cloture`, `enferme`, `place`, `loin`), dit au joueur par `PHRASES_MOTIF`. On réessaie au bout d'une heure. Un ouvrage né en travers d'un trajet le fait recalculer.
- **Foule** : une porte se passe l'un après l'autre (six minutes d'attente au plus) ; arrêtés au même endroit, le dernier venu fait un pas de côté ; en se croisant, chacun tient sa droite, à l'affichage seulement.
- **Travail borné** : `BUDGET_PAS` par minute de jeu, `CASES_MAX` par recherche. Une tuile n'est refaite que si ce qui la touche a changé, un trajet connu ne ressert que si toutes les tuiles et portes regardées sont les mêmes : ces mémoires ne changent jamais un résultat. Tout ce qui agit sur la marche doit donc figurer dans `dependances` de `grille.ts`.
- **La nuit a une seule source** : `faitNuit` du modèle (20 h à 6 h), la même que la lumière à l'écran, pour le froid, les portes et les volets. `JOURNEE` donne autre chose : l'horaire des gens, qui suit la saison.

## Pour qui modifie

- Un champ ajouté au contrat doit être lu dans `sauvegarde.ts`, sinon il est perdu au rechargement. Ce fichier ne doit rien importer du modèle, qui l'appelle.
- Dans un pas, on REMPLACE les éléments des listes de `Monde`, on ne les modifie jamais.
- Toute ressource qui entre ou sort passe par `noter`. Aucun hasard : à égalité, l'ordre des listes décide.
