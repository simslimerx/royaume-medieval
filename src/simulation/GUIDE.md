# Notice de la simulation (étape 3)

Des gens qui marchent, travaillent, mangent et dorment. Fonctions pures, sans écran, sur la partie « carte » seulement : en Atelier, rien ne tourne. Tout s'importe de `src/simulation` (`index.ts`). L'état tient dans `etat.simulation` (types : `contrat.ts`), il est immuable et s'enregistre avec la partie. Les réglages sont dans `donnees/`, jamais dans la logique.

## Brancher le morceau 1 : ton personnage sur la carte

Le joueur touche un endroit, son personnage s'y rend à pied. Rien d'autre ne tourne : ni faim, ni sommeil, ni travail, ni chantiers, ni stocks. Bâtir reste gratuit et immédiat. C'est `etat.simulation.seulement === 'deplacements'`, posé par `placerJoueur` et gardé avec la partie. N'appelle PAS `commencer` pour l'instant : il met tout en route (plus tard, il reprendra le personnage là où il est). `alertes`, `inventaire`, `stocks`, `chantiers` et les commandes de travail n'ont rien à dire dans ce mode.

### (a) Interface

```ts
// À l'ouverture d'un pays, neuf ou ancien, derrière l'écran de chargement. Sans effet si le personnage y est déjà. En Atelier : { ok: false }.
const r = placerJoueur(etat);                         // passe r.etat à passerLeTemps : ce n'est pas une action à annuler
if (r.ok) preparerMarche(r.etat);                     // calcule d'avance les gués et les régions (une fois par pays)

// À chaque image, À LA PLACE de `pousser(h, avancer(h.present, dt))` du modèle. Vaut aussi pour l'Atelier.
h = passerLeTemps(h, avancerPartie(h.present, dt));

// Au toucher en mode Regarder, s'il n'y a sous le doigt rien qui réponde déjà (porte, volet, pancarte, toit à ouvrir…).
const v = allerA(h.present, point);                   // point en mètres du monde
if (v.ok) { h = passerLeTemps(h, v.etat); if (v.avis) dire(v.avis); } else dire(v.raison);
```
- **Avis au toucher** : `v.avis`, déjà rédigé, et `v.zone`, où il s'arrêtera. `v.atteint` est faux quand il va seulement au plus près. Pas d'avis : il y va. `v.cherche` : le chemin est long à trouver, il part dans une seconde environ et l'avis, s'il y en a un, viendra par `avisJoueur`.
- **Avis en route** : regarde `avisJoueur(etat)` une fois par seconde, `{ cle, phrase, ou } | null`. Montre `phrase` quand `cle` change, et une seule fois. À l'ouverture d'un pays, retiens la `cle` présente sans rien dire. Toutes les phrases sont dans `RAISONS_PROMENADE`.
- **Temps arrêté** : il prend l'ordre mais ne part pas, et `avis` le dit.
- **Brume** : en marchant, il découvre la carte à 24 m autour de lui (`VUE_EN_MARCHE`, `donnees/besoins.ts`). `etat.carte.decouvert` change donc hors de toute commande, pendant que le temps passe : les lieux découverts sont à annoncer à ce moment-là, et la partie à enregistrer. Un toucher dans la brume le mène au bord de ce que l'on connaît, tout droit vers l'endroit touché, et l'avis invite à toucher encore.
- `destination(etat)` : là où il va, pour une petite marque au sol ; null à l'arrêt. `arreterJoueur(etat)` l'arrête là où on le voit.
- **Portes** : maintenant que quelqu'un vit là, une maison vide se barre selon son habitude (« Dès qu'on sort »). Son propriétaire entre toujours, donc le joueur n'est jamais arrêté par une porte barrée.

### (b) Moteur

```ts
for (const g of gens(etat)) if (g.lieu !== 'dedans' || toitOuvert(g.maisonId)) dessinerPersonne(ctx, g.personne, g.dessin);
```
- `gens(etat)`, à chaque image (0,1 ms). `g.x`, `g.y` : mètres du monde, déjà interpolés entre deux minutes, sans saut, même s'il change de but en marche. `g.angle` : radians, 0 vers la droite, sens horaire.
- `g.dessin` : les options toutes prêtes de `dessinerPersonne` (place, angle, pose, phase, hiver, nuit). Poses vues dans ce morceau : `marcher`, `attendre`, `debout` (il cherche son chemin) et `ouvrir_porte`. En marche, la phase suit les mètres parcourus : les pieds ne glissent pas. `lumiere` n'est pas remplie : c'est la tienne.
- `g.personne` : qui il est (rôle `paysan`, `joueur: true`, donc chapeau à ruban et foulard rouges). Toujours le même objet : il peut servir de clé de cache. Le cercle au sol est à dessiner par `dessinerAuraJoueur`.
- `g.lieu` : `dehors`, `halle` ou `dedans`, et `g.maisonId`. Dedans, cache-le tant que le toit est fermé. Sous une halle, dessine-le SOUS son toit.
- `g.passage` : la porte ou le portail qu'il tient. Une porte de maison est déjà ouverte dans `etat.portes`. Un PORTAIL, non : dessine-le ouvert tant que `g.passage` porte son identifiant, et referme-le ensuite. À toi d'animer le battant.
- `traces(etat)` : `{ pistes, sentiers }`. Donne `pistes` telles quelles à `dessinerTraces`, et chaque sentier avec `passages: tassement(s.nombre)`. Listes vides sans neige. Elles changent à chaque minute de marche : ne les mets pas dans un bloc de terrain gardé en cache sans le refaire.
- `etat.carte.decouvert` est un nouveau `Masque` environ tous les 8 m de marche en terrain inconnu, la même référence sinon. Seules les cellules proches de lui changent : ne refais que le voile, la forêt et la petite carte de ce coin-là.

### Comment il choisit son chemin

- Il préfère les sols bâtis, évite les cultures et le marécage, contourne murs, murets, clôtures, eau, montagne, rochers, objets et meubles.
- Un gué compte 70 m de détour en plus (`DETOUR.gue`) et se passe lentement ; jamais l'hiver, ni tant qu'il reste de la glace. S'il est surpris au milieu, il finit de passer. Une seule exception : coupé de chez lui par un gué que l'hiver a fermé, à bout de faim ou de froid, il passe dans l'eau pour rejoindre son feu ou son repas (`rejoindre`). L'alerte `gue:` prévient trois jours avant l'hiver (`GUE.prevenir`) qui serait coupé de tout feu à lui ; son bouton (`remede: passer_le_gue`, `rentrerParLeGue`) le fait rentrer, même hors de portée de voix (`autre-rive.ts`).
- Au cœur de l'hiver (`Climat.gel` d'au moins 0,95, `GEL_PORTEUR` : quatre jours environ), une RIVIÈRE gelée se traverse n'importe où, lentement. Jamais un lac ni la mer. Tant qu'elle paraît prise sans porter (ou ne porte plus), un toucher de l'autre côté le dit une fois par trajet : « La glace ne porte pas encore : il fait le tour. », « La glace cède : … » (`v.avis`, ou `avisJoueur` si cela arrive en route). Surpris par le dégel, il finit de traverser, ou regagne la rive s'il était arrêté.
- `dessin.pose` : `marcher_gue` dans l'eau d'un gué, `marcher_glace` sur une rivière gelée, `enjamber` par-dessus une clôture basse (phase donnée par `phaseEnjamber`, trajet d'équerre de 1,5 m, 0,6 m/s). Chargé aussi : `objetPorte` est alors rempli. À deux, `porter_a_deux` reste.
- Il n'enjambe une clôture basse (piquets, tressée, muret de pierre tracé) que s'il n'y a aucun autre chemin, et l'avis le dit. Jamais une haie, une palissade, une grille, ni un muret de l'outil Mur.
- Un puits, un banc, une fontaine, un meuble, un tronc : il va juste à côté, du côté d'où il vient, sans avis.
- Quoi qu'on bâtisse, pose ou déplace sur lui, il est poussé aussitôt à côté, même temps arrêté (`degager`), de préférence là d'où il peut encore aller partout. `placerJoueur`, appelé à l'ouverture, répare de même une partie enregistrée alors qu'il était dans un mur : passe toujours son résultat à `passerLeTemps`.
- Enfermé pour de bon, il bouge à l'intérieur, et l'avis dit d'ouvrir un passage.
- Endroit inaccessible, dans la brume, dans l'eau : il va au plus près, jusqu'à 150 m autour.
- Calcul borné (`PART` dans `promenade.ts`) : 4 000 cases au toucher, puis 3 000 par minute de jeu ; 30 000 en tout, au-delà il s'approche et le dit.

### Pas géré

- Les lieux à découvrir (ruines, tour, cercle de pierres) ne l'arrêtent pas, sauf la grotte, qui est dans la montagne. Le vieux pont se traverse.
- Les bêtes ne s'écartent pas, et il passe à travers elles.
- Au-delà de 80 m environ, le chemin est bon mais pas toujours le plus court.

## Brancher le morceau 2 : récolter et stocker

Le joueur touche un arbre, un rocher ou un buisson ; son personnage y va, travaille, rapporte à la réserve. C'est `etat.simulation.seulement === 'recolte'`. En plus de la marche : ordres de récolte, outils, baluchon, réserves, champs de blé et de légumes, potagers et fruitiers posés. Pas encore : chantiers (bâtir reste gratuit et immédiat), lettres, et **faim, sommeil, froid**. Ces besoins attendent les abris : sans hutte ni chantiers à jouer, ils puniraient le joueur sans qu'il puisse y répondre. La nourriture se compte quand même (`joursDeNourriture`), mais personne n'en mange. Il travaille donc aussi la nuit.

**Passer d'un palier à l'autre**, toujours sans danger et sans effet la seconde fois :
- `commencerRecolte(etat, { nom? })` : pays neuf, ancien, ou du morceau 1. Le personnage reste où on le voit et reçoit son baluchon, une seule fois.
- `commencer(etat)` : tout. Voir « Brancher le morceau 3 ».

### (a) Interface

```ts
const r = commencerRecolte(etat);          // à l'ouverture d'un pays, à la place de placerJoueur ; puis preparerMarche(r.etat)
// Au toucher en Regarder : la cible vient de natureSous (sauvage), de quoiSous (arbre planté) ou de soucheSous(etat, point, tolerance).
const actions = actionsSur(etat, { sauvageId });   // ou { exterieurId }, { marqueId }. Vide : pas de carte, on envoie le personnage (allerA).
const o = ordonner(etat, ID_JOUEUR, actions[0].demande);         // { file: true } pour l'ajouter après les ordres en cours
if (o.ok) h = passerLeTemps(h, o.etat); else dire(o.raison);
```
- **La carte** : chaque action a `nom` (« Couper », « Ramasser des branches »), `possible`, `raison` (une phrase, à montrer sous le bouton grisé), `donne` (`[['bois', 6]]`), `heures` de jeu une fois sur place. Si `tacheId` est là, c'est déjà demandé : montre `avancement` et un bouton pour arrêter.
- Arbre : couper chez soi, ramasser des branches partout. Posé par le joueur, il donne la même chose par `{ exterieurId }`, fruits en tête quand c'est la saison ; un rocher posé, ses pierres seulement (`piedDe`, `lieux.ts` : un seul code pour les deux). Un endroit ramassé retient `sauvageId` ou `exterieurId`. Rocher : casser chez soi, ramasser des pierres partout. Buisson : ramasser des baies l'été et l'automne, débroussailler chez soi. Souche : arracher. N'appelle plus le `debroussailler` ni l'`enleverSauvage` immédiats du modèle dans ces parties.
- **Annuler** : `annulerTache(etat, tacheId)`. `annulerOrdres` seul ne suffit pas : la chose reste désignée, et il y reviendrait de lui-même.
- **Herbes et sol** (tout ce que les alertes conseillent se touche) :
  - hautes herbes : « Faucher pour la paille » (`faucher`), « Ramasser des graines » (`graines`) ; fougère : « Déterrer des racines » (`racines`), faucher ; roseaux : faucher, « Couper de l'osier » (`osier`). Le roseau et l'herbe sèche donnent de la paille : ils couvrent un toit comme celle du blé.
  - sol nu, par un appui long : `actionsSur(etat, { point })`. Bord de l'eau : `argile`, `sable`, `osier`. Pré : `faucher`, `graines`. Bois : `racines`. Marais : `osier`, `faucher`. Vide ailleurs.
  - `trouverOu(etat, ressource)` : `{ cible, x, y }`, l'endroit touchable le plus proche de chez soi, ou null. `cible` se passe à `actionsSur`. Les alertes `nourriture`, `toit` et `feu` portent déjà ce point dans `ou` : un toucher sur l'alerte doit y mener la vue.
- **Un endroit s'épuise** : après 4 branches, 3 pierres ou 4 baies, l'action est refusée, `raison` dit « On a déjà tout ramassé ici : reviens dans 3 jours. » et `revient` donne ce nombre. Il se regarnit en 4 à 8 jours selon la chose (`REGARNIR`, `donnees/travaux.ts`). Ramassé à moitié, il propose le reste.
- **À mesure** : les branches, les baies et la moisson s'ajoutent à la bande pendant le travail, pièce par pièce ; le bois d'un arbre, en trois fois : un tiers quand il tombe, un tiers ébranché, un tiers débité (`entames.ts`).
- **Pendant le travail** : `ouvrageDuJoueur(etat)` rend `{ phrase, genre, avancement?, tacheId?, ou, suite }`, ou null. `tachesMarquees(etat)` donne tout ce qui est désigné, à marquer sur la carte.
- **Toucher le sol en plein travail** (`allerA`) : il y va, s'y arrête trois minutes de jeu (`HALTE_TOUCHER`, une seconde réelle à ×1), puis reprend sa file, sinon ce qu'il fait de lui-même. L'ordre n'est pas perdu. Auprès du marchand, d'un visiteur, d'un des siens ou du babillard (`auPresDe`, distances `PARLER`), il reste jusqu'à une heure, tant que l'autre est là. `pourquoiAttend(etat)` : ce qui le retient, ou le travail qu'il va reprendre. « Aller le voir » (`prevenir`) et l'ouvrier envoyé quelque part restent une heure : le temps de parler. **On traite en personne** : avec le marchand (échange, meubles, bêtes, charrette, prêt), il faut être devant son étal (`devantLEtal` : la place du client, sans mur entre les deux, et du même côté de l'eau : `jointAPied`, un tour à pied de `PARLER.detour` m au plus) ; pour engager un journalier, face à lui (`faceAFace`). La portée de voix ne vaut que pour ses gens. Devant l'étal il attend jusqu'à `ETAL.halte` heures ; tant que Commerce est ouvert, `prolongerLaHalte` l'y retient (un petit creux attend, comme sous un ordre ; une vraie faim, non) ; déjà là sans y avoir été envoyé, `sArreterALEtal` l'y arrête quand Commerce s'ouvre ; la page fermée, de n'importe quelle façon, il reprend son travail (`lacherLEtal`, dans `recolte.ts`, se souvient que Commerce l’a retenu ; sans page, `quitterLEtal` ; l’heure passée auprès d’un visiteur, elle, ne change pas).
- **Un besoin l'arrête en route** (`voyage.ts`) : la destination touchée se garde (`Personne.voyage`), et il repart de lui-même une fois qu'il a mangé, bu, dormi ou s'est réchauffé. Elle s'oublie s'il touche ailleurs, reçoit un autre ordre (`commander`), ou par `arreterJoueur` et `annulerOrdres`. En route : un lit, un feu ou un repas à moins de `ROUTE.pres` mètres, sinon il dort sur place et mange ce qu'il porte ; l'hiver, il rentre dormir sous son toit s'il en est à `ROUTE.soir` (100 m) au plus, et repart le matin ; et il renonce à sa route (`renoncerAuFroid`, `gens.ts` ; `refus` : « Trop froid pour aller si loin : retour près du feu. ») quand il lui reste tout juste la santé de rejoindre un feu, en comptant ce que le froid, la faim et le manque de sommeil lui prendront d'ici là, par le vrai chemin (`retourReel`) ; rentré transi près d'un foyer vide, il le garnit avant de se coucher ; sans vivres, il ne rentre que si la réserve est plus proche que le but, et emporte de quoi finir la route. La même règle vaut pour un ordre direct lointain, de lui ou de ses gens. `voyageDuJoueur(etat)` : où, ce qu'il reste, et ce qui l'arrête ; `avisJoueur` dit la nuit dehors et le retour.
- **Avant une longue route** (`ROUTE.long`, 350 m), il passe à la réserve si elle est à moins de 60 m, ou du dixième du trajet, et prend de quoi aller, rester un jour et revenir, sans toucher à la part des autres. `allerA` rend alors l'avis `VIVRES_DABORD`. Loin de toute réserve, il garde ces vivres sur lui (`Personne.vivres`).
- **Arrivé loin** (plus de `ROUTE.chez`, 350 m), hors de tout voyage et sans ouvrage, il rentre de lui-même quand il ne lui reste que de quoi rentrer (`tempsDeRentrer`), et l'hiver dès que la nuit vient ou qu'il a froid ; ses gens aussi. Qui travaille au loin sans vivres y reste tant que la faim ne le presse pas : ne rien porter n'est jamais une raison de rentrer. Un échec de recherche courte (motif `loin`) n'interdit une réserve qu'aux ouvrages (`condamne`, `travaux.ts`). S'il est affamé loin de tout sans rentrer (un voyage, un ordre), l'alerte `loin:` le dit, avec le remède `rentrer`.
- **Tout seul**, sans ordre, il range ce qui traîne et s'occupe des champs.
- **Alertes** (`alertes(etat)`) à ce palier : `ordre:` (l'ordre est impossible, et pourquoi), `travail:` (pas de réserve, pas d'outil, pas de graines…), `outil`, `champ:`, `oisif`, `enferme:`. Ni faim, ni froid, ni hiver. Un ordre impossible se lit aussi par `avisJoueur`, comme un trajet impossible : ne le dis qu'une fois.
- Champs : voir « Brancher les champs ».
- Terrain : `agrandirTerrain` du modèle, comme aujourd'hui. Pas `acheterTerrain`.

### (b) Moteur

- **Poses**, déjà dans `gens(etat)[i].dessin` : `bucheronner` (arbre), `piocher` (rocher), `cueillir` (ramasser, désherber), `becher` (bêcher, souche), `semer`, `faucher` (débroussailler, récolter), `scier` (outil de bois), `porter` avec `objetPorte` quand il est chargé.
- **Arbre que l'on abat** : `tachesMarquees(etat)` donne `tache.sauvageId` (ou `exterieurId`) et `abattage`, dès le premier coup : `{ debout, entaille, ebranche, debite, angle }`. Cache alors l'arbre du décor. `debout` : `creerArbreEntame(type, entaille, …)`. Sinon : `creerArbreCouche(type, { ebranche, debite, … })` tourné de `angle`. Pour un rocher, `creerRocherExploite(avancement, …)`.
- **Arrêté en route** : encore debout, il se remet comme avant. Déjà tombé, il reste couché : `arbresLaisses(etat)` donne `id` et `abattage`, à dessiner de même. Ce qu'il a donné se retient sur l'arbre (`simulation.entames`, facultatif), jamais sur la tâche : redemandé, il reprend où il en était et ne redonne rien ; l'action « Couper » ne compte que ce qui reste, et `fois` dit en combien de fois.
- **Fini** : l'arbre quitte `sauvagesDuBloc` (ou `etat.exterieurs`), une souche paraît dans `marquesAuSol`, un tas dans `stocks`. Tout cela à la même minute.
- **Ce qui se ramasse, à montrer au sol** : `aRamasserAuPied(etat, sauvage)` rend `{ ressource, part, quantite }`, ou null. `part` va de 1 (rien de pris) à 0 (tout est pris), puis revient d'un coup à 1 après quelques jours.
  - Tous les arbres sauvages ont des branches, en toute saison. Tous les rochers ont des pierres, sauf l'hiver. Tous les vrais buissons (`estBuisson`) ont des baies, l'été et l'automne seulement. Hors saison, `part` vaut 0 : ne montre rien. Fougères, herbes et roseaux : null ; `fauchee(etat, sauvage)` dit la part déjà coupée (0..1), pour les dessiner plus courts. Un arbre ou un rocher posé par le joueur (`etat.exterieurs`) a les mêmes branches ou les mêmes pierres : passe `commeSauvage(etat, objet)` à `aRamasserAuPied`. Null : autre objet (un buisson posé ne donne rien), chantier pas fini, ou fruitier de moins de `VERGER.jours` jours. Les autres arbres se plantent déjà grands.
  - À relire quand `etat.simulation.ramasses` change de référence, et au changement de saison (`climatDe(etat).saison`). Pas à chaque image.
- **Souche** : `creerSouche(type, 1 - reste, graine)`. Elle grise en 24 jours puis reste jusqu'à ce qu'on l'arrache. `genre: 'terre_nue'` s'efface avec `reste`. La souche ne retient pas l'essence de l'arbre.
- **À terre** : les `stocks` de genre `sol` ; `creerTas(ressource, graine, quantité / 8)` si `estTas(ressource)`, `creerBaluchon` pour `baluchon`.
- **Réserves** : `occupe / capacite` et `contenu` de `stockDeLObjet(etat, id)`, pour montrer un bûcher plus ou moins plein.
- Ces listes gardent la même référence tant que rien ne change dans `etat.simulation` : `marques`, `stocks`, `taches`.

### (c) Page Royaume (`src/jeu/interface/royaume/donnees.ts`)

- `royaumeVivant` doit lire `recolteActive(etat)` au lieu de `!seulement`, sinon la bande et la page restent vides à ce palier.
- Tant que `besoinsActifs(etat)` est faux, ne montre ni jauges de besoins, ni santé, ni « Il manque un lit ».
- Rien d'autre ne manque : `inventaire`, `stocks`, `pieces`, `joursDeNourriture`, `tachesMarquees` et `champs` répondent.

### Pas géré à ce palier

- Pousser un rocher (`deplacer_rocher`) existe dans les règles, mais pas dans la carte : il faut aussi choisir où.
- La souche n'empêche pas de bâtir dessus, et reste alors sous la maison.
- Il n'enjambe pas de clôture pour travailler. Seule exception : enfermé par une clôture basse sans portail, il l'enjambe pour en sortir.
- L'arbre couché ne barre pas le chemin, et ne pousse pas de côté ce qui l'entoure.

## Brancher les champs

Actif dès le palier `recolte`. Semer, voir pousser, moissonner : le personnage s'en occupe de lui-même dès que le champ est tracé.

### (a) Interface

```ts
const t = trierChamp(etat, cases, culture);     // à chaque mouvement du doigt : { bonnes, refusees: [{ x, y, raison }], valide, raison?, jours, graines }
const r = creerChamp(etat, cases, culture);     // au lever du doigt, même règle. r.parcelleId, r.avis si des cases ont été laissées
```
- **Où** : cases de 1 m peintes, sur sa terre seulement, 4 m² au moins, 400 au plus. Refusés, avec leur phrase : terre d'un autre, champ déjà là, eau et roche, chemin peint ou pont, moins de 50 cm d'un mur, arbre ou rocher, objet posé. Une clôture et un épouvantail ne gênent pas. `raison` se montre près du doigt.
- **D'un seul tenant** (`lots.ts`) : des bandes qui ne se touchent pas (par un côté ; un coin ne compte pas) sont autant de champs. `creerChamp` rend `nombre`, et `parcelleId` le premier. Un chemin, un fossé ou un mur qui coupe un champ en fait deux : graines, travail fait, eau et paille se partagent selon la surface, et les ordres valent pour chacun. Un bout de moins de 4 m² reste avec son voisin. De la terre peinte ou rendue entre deux champs les réunit, jusqu'à 400 m², s'ils ont la même semence au même stade ; sinon `aReunir` attend qu'ils y soient. Deux champs voisins d'avant ne se réunissent jamais seuls. `separerChamps(etat)`, à l'ouverture, sépare ceux des anciennes parties.
- **Trop tard** : `t.tard` est une phrase quand le champ ne serait pas semé tout de suite (« Trop tard cette année, le gel prendrait ce blé : il ira le bêcher et le semer au printemps, dans 28 jours. »). Montre-la pendant le tracé ; `creerChamp` la rend dans `avis`. Ne dis « ton personnage ira le bêcher et le semer » que si `avis` est absent. Il ne sème jamais de lui-même un champ que le gel prendrait.
- **Un sol peint sur un champ** : `champsSous(etat, casesPinceauSol(…))` rend les mètres carrés pris, à dire au joueur. Ils reviennent si l'on enlève le sol, l'objet ou la maison.
- **Aide au tracé** : `jours`, ce qu'une récolte nourrit une personne (le blé demande un feu) ; `graines`, ce qu'il faudra semer, à comparer à `quantiteDe(etat, 'graines_plants')`. Conseille 80 m² de légumes et 120 m² de blé la première année : avec un feu, cela nourrit une personne jusqu'au printemps.
- **Toucher un champ** : nom de `champs(etat)[i].culture`, `phase`, travail en cours. Bouton « S'en occuper » : `ordonner(etat, ID_JOUEUR, { genre: 'champ', parcelleId })`. Refus en une phrase : rien à faire, pas la saison, pas de graines, pas d'outil.
- **Trop tard pour semer** : l'ordre est refusé (« Trop tard pour semer du blé : il ne sera pas mûr avant le gel. »). Propose « Semer quand même » : le même ordre avec `risque: true`.
- Aussi : `prioriser(etat, id, 1 | 2 | 3)`, `changerCulture` (refusé si quelque chose pousse), `supprimerChamp`. Un potager posé est un champ de légumes sans `cases`.
- **Graines** : huit dans le baluchon, soit 160 m². Une récolte rend la semence du champ suivant. Les légumes sont servis avant le blé. Avec la moitié des graines seulement, on sème clair et l'on récolte moins.
- **Alertes** : `gel:` (ne mûrira pas, ou à moissonner vite), `champ:` (récolte mûre bientôt perdue), `oiseaux:`, `travail:` (graines, outil, saison).
- **Pose d'un épouvantail** : cercle de `EPOUVANTAIL.rayon` mètres et `casesProtegees(etat, point)` en surbrillance.

### (b) Moteur

- `champs(etat)` : `etatDuChamp(champ, champ.friche)` puis `carreauxDuChamp`. `travail.avancement` (0..1) dit la part des `cases` déjà faites, dans l'ordre de la liste.
- `friche` : `{ de: 'neuf' | 'moisson' | 'gel' | 'perdue', age }`, l'herbe a tout repris à 1 (20 jours). `pille` : trous du semis, 0..1.
- `pillages(etat)` : `{ parcelleId, quoi: 'semis' | 'mure', present, ou, part }`. Des oiseaux sur les points `ou`, si `present` ; ils dorment la nuit.
- **Quand relire** : quand `etat.simulation.parcelles` change de référence (à chaque heure de jeu, et pendant qu'on y travaille), et au changement de saison. Pas à chaque image.

### (c) Page Royaume

- `recolte` est vide quand le gel doit tout prendre : ne promets rien.
- `champs(etat)` : `mur` pour « Mûr dans N jours », absent si le gel passera avant (`perdu` : « Le gel viendra avant »). `recolte` : ce qu'il donnerait en l'état. `raison` : pourquoi rien ne s'y fait.

### Règles et limites

- Blé : semé au printemps ou en été, 18 jours. Légumes : printemps ou été, 10 jours. Le gel tue tout ce qui n'est pas moissonné ; mûr, un champ attend 12 jours.
- Oiseaux : un dixième de la récolte environ sans épouvantail (`OISEAUX`), le jour, hors de l'hiver.
- Un chemin peint, un objet posé ou une maison dont les murs sont levés prend la place des cases ; elles reviennent quand on les dégage. Sous 4 m², le champ disparaît pour de bon. Une souche ne gêne pas.

## Brancher le morceau 3 : le jeu entier

```ts
const r = commencer(etat, { nom? });            // à l'ouverture d'un pays, à la place de commencerRecolte ; puis preparerMarche(r.etat)
```
Sans effet si c'est fait. Un pays du palier `recolte` garde tout : personnage, stocks, champs, souches ; pas de second baluchon ; ce qui est bâti est fini, et ne rend rien si on le démolit. `besoinsActifs(etat)` devient vrai.
**Répit** : un pays déjà entamé a dix jours, ou jusqu'aux premiers légumes du printemps s'il est tard dans l'année, pendant lesquels faim et froid gênent sans affaiblir. L'alerte `repit` le dit. Un pays neuf n'en a pas besoin.

**Ce qui est un chantier** : maisons, hutte, meubles, feux, objets du dehors, plantations. **Ce qui reste gratuit et immédiat** : murs libres, clôtures et haies, sols et chemins, ponts, portails (`IMMEDIATS`). Tracer et annuler se font comme avant, avec les commandes du modèle.

### (a) Interface

- **Jauges** (`etat.simulation.personnes`, celle dont l'`id` est `ID_JOUEUR`) : `besoins.faim`, `.sommeil`, `.froid`, `.repos` (0 tout va, 1 à bout), `sante` et `moral` (1 au mieux).
- **Alertes** : `alertes(etat)`, une fois par seconde. Les graves toujours visibles. Ce sont elles qui sauvent un débutant : `nourriture`, `toit`, `feu`, `bois`, `provisions`, `gel:`, `oiseaux:`.
- **La première maison** : `maisonConseillee(etat)` rend `{ l, h, mur, toit, sol, porte, fenetre, meubles, materiaux, jours, phrase }` : 3 mètres sur 3, bois et paille. Propose-la au départ, toute tracée ou en gabarit. Seul, elle prend 6 jours d'ouvrage (24 minutes à ×1) quand tout est là ; avec un ouvrier 3 jours, avec deux 2. Une 5 × 4 : 10, 5 et 4 jours. Une 6 × 5 : 13, 7 et 5.
- **Le devis d'un chantier** : `devisChantier(etat, id)` rend `{ materiaux: [{ ressource, voulu, reste, enReserve, manque }], heures, jours }`, ce qui est livré et bâti déduit, toutes étapes comprises. À montrer à la place de `devisMaison` dès que le chantier existe, et après un agrandissement (seul le supplément reste). `manqueEnTout(etat)` : les mêmes lignes pour tous les chantiers ensemble, le plus gros d'abord.
- **Déplacer une maison** : `peutDeplacerMaison(etat, id)` avant de montrer la poignée. Une maison bâtie ne se déplace ni ne se tourne plus ; de simples piquets, si. Si on le fait quand même, l'ancienne est démolie au bout de six heures et la nouvelle est à rebâtir.
- **Ordres à la suite** : par défaut, les travaux s'ajoutent dans l'ordre où on les demande ; manger, dormir et aller passent tout de suite. `{ file: false }` remplace tout. La nuit, et dès qu'un besoin presse, il s'interrompt, puis reprend.
- **Un chantier touché** : `chantierDe(etat, id)` : `nom` de l'étape, `avancement`, `materiaux` (`voulu`, `apporte`), `raison`. Boutons : « Bâtir » `ordonner(etat, ID_JOUEUR, { genre: 'chantier', chantierId: id })` et « En priorité » `prioriser(etat, id, 3)`. Les matériaux y sont portés tout seuls.
- **Ordres sur soi** : `{ genre: 'manger' }`, `{ genre: 'dormir' }`. Garnir le feu : `{ genre: 'porter', ressource: 'bois', de, vers }`, où `de` et `vers` sont des `id` de `stocks(etat)` (le feu est de genre `foyer`). Tout cela se fait aussi sans ordre, au bon moment.
- **Conseiller un modèle** : `faisable(etat, { genre, type })` rend `{ possible, raison? }`. `genre` : `mur`, `cloison`, `sol`, `toit`, `porte`, `fenetre`, `meuble`, `exterieur`. À montrer sur les cartes du tiroir ; rien n'est interdit, le chantier attendrait. Seul, on sait faire `volet_bois`, `porte_planches`, murs de `bois` ou de `torchis`, toit de `chaume`. Garde `volet_bois` comme fenêtre par défaut (`session.styles`), et passe toujours le `style` à `poserOuvertureAuPoint` : sans lui, le modèle choisit une fenêtre à croisillons, qui demande du verre.
- **Démolir** : la moitié des matériaux revient, six heures de jeu plus tard. D'ici là, annuler ne coûte rien.
- **Abandonner un chantier** (`suspendre`) : ce qu'on y avait apporté pour l'étape en cours et les suivantes retombe entier, en tas, sur place, dès que le temps passe. Les étapes finies attendent six heures, puis rendent la moitié, comme en démolissant. D'ici là, « Annuler » rend le chantier et son avance ; ce qui est retombé est à y rapporter.
- **Lettres** : `lettres(etat)` ; une nouvelle dont `lue` est faux : annonce « Une lettre t'attend », et `lireLettre(etat, id)` à l'ouverture. Quand elles viennent : voir « Lettres et terrain ».
- **Dépenser les bons** : pinceau du terrain avec `devisAchat(etat, cases)` pendant que le doigt peint (`offerts`, `resteDuBon`, `pieces`, `assez`, `raison`) et `acheterTerrain(etat, cases)` au lever, À LA PLACE de `devisTerrain` et `agrandirTerrain`. Solde : `etat.simulation.terrainOffert`.

### (b) Moteur

- **Maison** : `etapeMaison(etat, id)`. `finie` ou `transforme` : `creerMaison`, entière (on y habite pendant les travaux), telle que `pourDessin(etat)` la rend. `rallonge` : ce qu'on lui ajoute, `creerMaisonEnChantier(rallonge.plan, r.dessin, { debout: rallonge.debout })`, qui ne peint rien sur elle. Sinon `creerMaisonEnChantier(plan, r.dessin)`.
- **Hutte** : `creerHutte(graine, { avancement: chantierDe(etat, id)?.avancement ?? 1, modele })`.
- **Meuble ou objet encore en chantier** : absent de sa place, à montrer en transparence. Pendant l'étape `ouvrage`, on le fabrique au point `x`, `y` du chantier ; à l'étape `pose`, il y attend, puis `gens` a le travail `poser`.
- **Ses matériaux et son établi** : `depotsDuChantier(etat, chantier, places voulues)` rend les mêmes places, ou les plus proches qui ne mordent ni sur un meuble, ni sur un mur, ni dans une porte. La façon de le dessiner (`faconDe`, `src/jeu/moteur/facons.ts`) se lit dans la recette : tréteaux pour le bois, pierres d'un feu à sa place, forge, paille, tour, trou.
- **Feu** : `feux(etat)` rend `{ objetId, etat: 'allume' | 'garni' | 'vide', plein }`. `creerFeuDeCamp` ou l'âtre flambe si `allume`.
- **Couché** : `x`, `y` et `angle` sont ceux du lit ; sous une hutte, ceux de la hutte, et `abri` donne son identifiant : dessine-le dessous, caché par les branches.
- **Gens** : `dessin` porte déjà la bonne pose : `marteler`, `scier` ou `becher` selon l'étape du chantier, `dormir_lit`, `manger_debout`, `chauffer`, `grelotter`, `fatigue`. `signe` : `{ besoin: 'faim' | 'froid' | 'sommeil' | 'repos', grave }`, à dessiner au-dessus de la tête, absent quand tout va.
- **Messager** : une personne de plus dans `gens`, `statut: 'libre'`, qui arrive à pied, remet sa lettre face à face et repart. Rien de spécial à faire : poses et phases sont dans `dessin`.
- **Fréquence** : `gens` à chaque image. `chantiers`, `champs`, `feux`, `tachesMarquees`, `alertes` : quand `etat.simulation` change et au plus quelques fois par seconde.

### (c) Page Royaume

`besoinsActifs(etat)` fait réapparaître jauges, santé, entrain, logements et « Il manque un lit ». Ajoute l'étape sur dix des maisons (`etapeMaison().numero`), les provisions en jours, les lettres reçues. Le messager n'est pas un habitant.

### Les pièges d'un débutant, et ce qui l'en sort

| Piège | Ce qui le prévient |
|---|---|
| Baluchon vide vers le jour 24 | alerte `nourriture`, dès six jours d'avance, avec quoi faire aujourd'hui |
| Toutes les graines au blé | les légumes sont servis d'abord |
| Pas de toit ni de feu à l'hiver (jour 38) | alertes `toit` et `feu` vingt jours avant ; par temps froid, le feu passe avant tout ouvrage |
| Du blé, mais pas de feu | alerte `cuire` |
| Une fenêtre à verre, un meuble de planches | `faisable` avant, `raison` du chantier après |
| Plus d'outil | alerte `outil` ; il en taille un en bois tout seul |

Mesuré sur 40 pays, première année, avec les seuls gestes de l'écran, en bâtissant la maison conseillée (l'hiver commence le jour 38) :

| Le joueur | Maison couverte avant l'hiver | Santé |
|---|---|---|
| suit les alertes et met la maison en priorité | 40 sur 40, vers le jour 19 | jamais sous 86 % |
| ne règle aucune priorité, malgré l'alerte | 32 sur 40, vers le jour 34 | 31 restent au-dessus de 60 % |
| en plus, ne regarde que tous les quatre jours | 29 sur 40, vers le jour 36 | 27 restent au-dessus de 60 % |

Les autres ont froid quelques jours, sans mourir. L'alerte `toit` doit donc rester bien visible : c'est elle qui fait la différence.

### Coût et limites

- Règles : 0,03 ms par image en moyenne, 0,15 ms dans 99 images sur 100, une quinzaine de millisecondes au pire. `gens` : 0,04 ms. `trierChamp` sur 400 cases : 1,5 ms. `alertes` et `manqueEnTout` ensemble : 1,5 ms, jusqu'à 9 : une fois par seconde, jamais à chaque image.
- Des murs libres que l'on referme en maison redeviennent un chantier : ils avaient été gratuits.
- Un sol changé dans une maison finie est gratuit, comme dehors.

### Le temps et « Annuler »

- `passerLeTemps` (modèle) ne crée pas de pas d'annulation. « Annuler » ne défait jamais ce que les gens ont fait. Le contenu d'une réserve enlevée tombe à terre.
- Un pas vaut une minute de jeu ; dix petits appels à `avancer` donnent exactement la même chose qu'un grand.

## Brancher les ouvriers

Au palier complet seulement. Avant les familles (étape 4), ceux qu'on engage sont des **journaliers de passage** : il en vient un quand on peut le loger et le nourrir. Leurs métiers viennent à tour de rôle (`TOURS`, `donnees/embauche.ts`). Pour le menuisier, le vannier, l'ébéniste, le brodeur et le doreur, un seul réglage, `TOUR.voie` : `garder` (à leur tour, même sans ouvrage), `ouvrage` (le choix du créateur : quand un chantier les attend, par `metiersUtiles`), `paysan` (à leur tour, le paysan gardant son rythme d'avant).

### (a) Interface

- **Qui se présente** : alerte `journalier:<id>` (« Guillot, paysan, cherche du travail : va lui parler. »), avec `ou` et `personneId`. Dans `gens(etat)`, `venue` vaut `aller`, `attendre` ou `repartir`. Il attend 40 heures de jeu près du babillard, ou du joueur s'il n'y en a pas. Laissé sans réponse, il repart, et le suivant tarde davantage.
- **Pourquoi personne ne vient** : `attrait(etat)` rend `{ pret, places, vivres, phrase }`. `phrase` se montre telle quelle dans l'onglet Gens.
- **Carte d'une personne, en Agir** :
  - journalier (`venue` présent, pas `repartir`) : `nom`, `metier`, bouton « Engager » : `engager(etat, id, { salaire? })`. `salaire` en pièces par jour, 0 par défaut : nourri et logé. Trop loin de lui, c'est refusé ; avec `aller: true`, le personnage va d'abord lui parler et l'engage en arrivant (`r.avis` le dit). C'est ce que doit faire le bouton ;
  - à sa solde (`statut: 'solde'`) : `phrase`, `contrat: { salaire, payes, plainte? }`, `reglerSalaire(etat, id, n)`, `payer(etat, id, jours)` si `contrat.salaire`, `ceQuOnDoit(etat, id)`, `renvoyer(etat, id)` ;
  - ordres : les mêmes demandes que pour le joueur, avec l'id de la personne. Trop loin, `avis` le dit et l'ordre attend ; bouton « Aller le lui dire » : `prevenir`. `annulerOrdres(etat, id)` ;
  - chaque jour : `donnerConsignes(etat, id, [{ travaux, zone?, parcelleId? }])`, dans l'ordre d'importance. `BOUQUETS` donne des listes prêtes (« Couper du bois », « Tenir les champs », « Bâtir »…), `TRAVAUX_A_CONFIER` le détail, dont le nom est `TRAVAUX[g].nom`. `reglerAutonomie(etat, id, oui)` : prend-il aussi le reste ?
- **La paie** se fait seule chaque jour tant qu'il y a des pièces. Au début, nourri et logé suffit ; vendre au marchand donne de quoi payer.
- **S'il est mal traité** : alerte `plainte:<id>` (« Aubin n'est pas payé et travaille mal : paie-le, ou il partira dans 3 jours. »), grave le dernier jour, puis `depart:<id>`. Causes : pas payé depuis un jour, faim, grand froid, plus de deux nuits dehors, à bout de forces.
- **Le babillard**, objet du dehors `babillard`. Sa carte : `babillard(etat, objetId)` rend `{ avis, intendant?, aClouer }` ; chaque avis a `etat` (`a_afficher`, `affiche`, `a_retirer`), `travaux` en clair, `pris` (noms), `permanent`, `priorite`, `bras`, `metier?`.
  - Préparer : `preparerAvis(etat, objetId, { travail: { travaux, zone?, parcelleId? }, permanent?, priorite?, bras?, metier? })`, avec les mêmes `BOUQUETS`. Sans zone, il vaut à `BABILLARD.zone` mètres autour. Pas de bouton « changer » : retire, puis prépare.
  - **Un coin choisi au doigt**, pour un avis comme pour un ordre permanent : `zone: zoneAuDoigt(centre, bord)`, du point touché à celui où le doigt se lève (5 à 60 m). `aFaireDans(etat, { travaux, zone })` dit combien de choses à faire s'y trouvent, à montrer pendant le geste.
  - Il ne vaut qu'une fois cloué. Le personnage y va de lui-même s'il n'a pas d'ordre ; bouton « Aller l'afficher » : `ordonner(etat, ID_JOUEUR, { genre: 'afficher', babillardId })`.
  - `retirerAvis(etat, avisId)` ; `nommerIntendant(etat, objetId, personneId | null)` : quelqu'un à sa solde cloue à la place du joueur.
- **Page Royaume, onglet Gens** : habitants (`statut` autre que `libre`) avec `metier`, `contrat`, `phrase` ; de passage : ceux qui ont `venue` (aujourd'hui la page ne lit que `visite`, le messager). En tête, `attrait(etat).phrase` et `couchages(etat)`.

### (b) Moteur

- `gens(etat)` rend tout le monde ; la tenue suit le métier (`personne`), et reste la même quand on l'engage. Le journalier arrive et repart à pied par le bord du pays.
- Poses nouvelles : `lire` devant le panneau, `marteler` pour clouer. `signe` au-dessus de ses gens comme du joueur ; `contrat.plainte` mérite aussi un signe.
- Le panneau : `creerBabillard(graine, { avis: feuilles(etat, objetId) })`. À repeindre quand `etat.simulation.avis` change de référence.
- Il manque une fiche `babillard` dans `src/donnees/mobilier.ts` (2 m sur 1,5) et sa ligne dans `src/donnees/recettes.ts` : `babillard: { par: 'objet', ...RECETTES_OBJETS.babillard! }` (5 bûches, 0,75 jour).

### Règles

- **Il en vient un** à partir du jour 3, hors de l'hiver, le matin, tous les quatre jours au plus (deux s'il y a une feuille au babillard), s'il reste une place (`couchages` : lits sous un toit, une place par terre dans une maison sans lit, huttes) et assez de vivres pour chacun, lui compris : quatre jours au printemps et au début de l'été, de quoi tenir jusqu'aux récoltes suivantes ensuite.
- **Il fait seul** ce que ferait le joueur : tâches désignées, champs, chantiers, rangement, feu, chacun selon son métier ; puis sa vocation. Il mange sur les réserves, garde le même lit, se chauffe au feu commun. On n'entretient qu'un feu par maison habitée.
- **Portes** : ses gens entrent chez lui, même la nuit. Une porte que le joueur barre lui-même les arrête, sauf s'ils ont leur lit derrière.
- **Avis** : il ne le prend que s'il y a à faire, et s'il connaît le métier demandé. Ponctuel, la feuille s'en va une fois le travail fait ; permanente, elle reste.
- Tout est dans `donnees/embauche.ts`.

### Mesures, coût et limites

- Pays 1 à 6, deux années, avec un ou deux ouvriers : la santé ne descend pas sous 96 %. Compte environ 130 m² de légumes ou de blé de plus par bouche. Le premier vient d'ordinaire au printemps de la deuxième année ; dès la première si l'on a deux huttes et des vivres au printemps.
- Coût des règles par image, à ×1 (machine chargée) : 0,04 ms seul, 0,09 à cinq, 0,13 à dix ; 4 ms dans une image sur cent à dix, une trentaine au pire quand plusieurs cherchent leur chemin. `gens` : 0,1 ms à dix. `alertes` : 5 ms à dix, une fois par seconde.
- Pas encore : apprendre un métier, porter à deux, avis payés pour des gens d'ailleurs.

## Brancher le marchand ambulant

Au palier complet. Il passe les jours 4 et 10 du printemps, de l'été et de l'automne. Il entre à 4 h, arrive vers 9 h, tient son étal jusqu'à 17 h et repart. Nombres : `donnees/commerce.ts`, exportés par `MARCHAND`.

- **Interface** : `commerce: { lire: lireCommerce, echanger, nourriture: nourritureApres }` remplit `SourceCommerce` tel quel. `lireCommerce(etat)` rend `{ date, dans, la, raison?, pieces, bourse, vendre, acheter, achetes }`. `compter(vendre, acheter, vue.achetes)` donne le compte exact, abondance d'un échange à l'autre comprise : à prendre à la place de celui de `marchand.ts`. `echanger` refuse avec une phrase ; `avis` prévient quand la vente laisse moins de six jours de vivres.
- **Aller le voir** : `ordonner(etat, ID_JOUEUR, { genre: 'prevenir', personneId })`. Alerte `marchand`, la veille puis pendant qu'il est là, avec `ou` et `personneId`.
- **Moteur** : une personne de plus dans `gens`, tenue `marchand`, `etal` : `aller`, `tenir` ou `repartir`. Quand il tient étal, `halte` donne le centre où poser `creerHalteMarchand(graine, { temps })`, sans la tourner : la place (`EMPRISE_HALTE`, 4,8 m sur 4,8) est libre, dehors, au sec et hors des champs. Il se tient déjà à `PLACE_MARCHAND`, tourné vers le client ; « Aller le voir » arrête le joueur à `PLACE_CLIENT`. Sans place à 14 m, ou si l'on bâtit dessus, `halte` est absent : il reste debout, seul. Ce n'est pas un objet de la partie, on passe à travers. En route, il marche seul, sans charrette.
- **Règles** : il achète aux trois quarts de la valeur, vend un quart plus cher ; moitié prix au-delà de 20 de la même chose dans un passage ; 120 pièces, plus ce qu'on lui achète ; six sortes de choses, les mêmes pour un pays et un jour donnés. Fours allumés, deux matières de plus que l'on ne sait pas encore faire (`COFFRE_ATTENDU`), au double de leur valeur, à tour de rôle ; d'abord ce qui manque aux chantiers. Le jour où un métier en donne une, la retirer de cette table : un essai le rappelle. Ce qu'on vend quitte les réserves aussitôt, ce qu'on achète est posé à ses pieds. `bilan.vendu` et `bilan.achete`.

## Trois sortes de gens

| `statut` | Qui | Reçoit des ordres |
|---|---|---|
| `joueur` | le personnage que l'on contrôle. Il travaille de ses mains tant que le joueur le veut, même devenu employeur | oui, directement |
| `solde` | ses ouvriers, plus tard sa famille | oui, de vive voix |
| `libre` | le reste de la population | jamais : `ordonner` refuse et le dit |

Au départ le joueur est seul, sans famille. Il pourra se marier quand d'autres familles seront arrivées (étape 4) : `parente` garde la place.

**Ce que fait une personne, dans cet ordre :**
1. ses **besoins vitaux** (faim, sommeil, froid, repos). Sous un ordre, elle tient un peu plus longtemps (`SEUILS_ORDRE`), mais dort la nuit quand elle en a besoin ; l'ordre reprend ensuite. Qui a froid sans feu bâtit d'abord le foyer commandé ;
2. ses **ordres directs** (`ordonner`), en file, faits une fois ;
3. ses **ordres permanents** (`donnerConsignes`), une liste suivie chaque jour jusqu'à nouvel ordre : le premier travail de la liste qui a quelque chose à faire ;
4. les avis du **babillard** le plus proche, pour ses gens (voir « Brancher les ouvriers ») ;
5. les **tâches désignées** restantes (`designer`, `designerZone`, champs, rangement) si `autonome` ;
6. sa **vocation** : la routine de son métier (`donnees/vocations.ts`), à ses heures. Le personnage du joueur, lui, attend.

**Désignations et ordres permanents.** Une désignation est un travail DISPONIBLE, à qui veut. Un ordre permanent dit À QUI il revient et dans quel ordre. Il choisit parmi les désignations de sa sorte et de sa zone ; pour les arbres, rochers et buissons d'une zone où rien n'est désigné, la personne désigne elle-même le plus proche. Une tâche née d'un ordre direct est réservée (`pour`).

**Portée de voix** (`VOIX` : 18 m, 7 m à travers un mur). L'ordre vient du personnage (`donnePar`). Trop loin, il reste en attente (`transmis: false`, ou `consignesEnAttente`), le résultat porte l'avis « Il n’entend pas : approche-toi, ou il le recevra à son retour. », et il se transmet à la première rencontre. `ordonner(etat, ID_JOUEUR, { genre: 'prevenir', personneId })` envoie le personnage le lui dire. En attendant, l'autre continue ce qu'il faisait.

## Prévu, pas encore fait

- **Autres lettres** : le messager peut porter d'autres `Lettre.genre` (nouvelles, commandes, impôts du seigneur).

## Chantiers

L'état du jeu contient ce que le joueur VEUT (maisons tracées, meubles et objets posés) ; la simulation retient ce qui est FAIT (`faits`, `batis`). Le joueur trace, pose, étire et annule avec les commandes habituelles du modèle, sans rien appeler de plus.
- **Quand le temps passe**, ce qui manque devient un chantier. Ce qui est en trop est démoli au bout de six heures de jeu (`DELAI_DEMOLITION`) et rend la moitié de ses matériaux, jamais le travail ; ce qui fut bâti gratuitement ne rend rien. D'ici là, annuler ne coûte rien. L'ancien mur tient tant que le nouveau n'est pas monté ; une maison rouverte garde tout jusqu'à ce qu'on la referme. **Ce qu'on ôte puis remet exactement à sa place** dans ces six heures (murs, pièce, porte, fenêtre, maison entière), en autant de gestes qu'on veut et dans n'importe quel ordre, revient gratuit et bâti. Une pièce retracée ailleurs, même sur la même maison, même d'une demi-case, plus grande ou plus petite, se paie et se bâtit comme une neuve, et l'ancienne se démolit. `pieces-otees.ts` : ce qui en était bâti attend dans un `BatiMaison` à part, avec `ote` (son contour) et `debout` (la maison d'alors) ; `remettre` (`chantiers.ts`) rend sa part à ce qui revient en place. Tirer un mur, couper ou réunir des pièces n'est pas ôter. Agrandir une maison garde ce qui est bâti et ne demande que le reste. Jusqu'au bout des travaux, la maison d'avant (`BatiMaison.debout`, `agrandir.ts`) est celle que l'on voit, où l'on dort et que l'on contourne ; la rallonge est à ciel ouvert, et ses murs arrêtent une fois levés. Une partie agrandie avant cette règle n'a pas ce plan : elle reste entière. Une maison bâtie ne se déplace plus.
- **Maison** : dix étapes, les mêmes que les dessins (`ETAPES_CHANTIER`) : piquets, fondations, murs à mi-hauteur, murs finis, charpente, début du toit, toit, portes, fenêtres, sols. Le devis de `src/economie`, inchangé, est partagé entre elles ; les piquets ne demandent que du travail. Une étape sans objet (maison sans fenêtre) est passée, mais compte toujours parmi les dix. Elle arrête une fois les murs finis (`estDebout`, étape 4), abrite une fois le toit posé (`estCouverte`, étape 7) ; aux étapes 8 et 9 le dessin en finit les pans et le faîte.
- `etapeMaison(etat, maisonId)` : `{ numero, etape, nom, fraction, avancement, finie, dessin }`, ou null. `dessin` se donne tel quel à `creerMaisonEnChantier(plan, dessin)`. Une maison sans chantier est à l'étape 10, `finie: true` : dessine-la par `creerMaison`.
- **Meuble** : fabriqué près du bois, puis porté et posé, une fois la maison couverte. Un feu et un objet du dehors se font sur place.
- L'ouvrage n'avance pas plus vite que les matériaux n'arrivent. Un jour de recette vaut `HEURES_JOURNEE` heures d'artisan.
- **Qui sait faire** : avec le métier de la recette, tout ; sans lui, seulement le niveau 2 au plus, et moins bien (`SANS_METIER`). `Fait.qualite` retient le soin.
- `ameliorer(etat, meubleId, finition)` : règles et prix de `coutAmelioration`. `finitionDe(etat, meuble)` pour le dessin.
- Dans une partie d'avant les chantiers, tout ce qui est posé existe déjà.

## Vivre au début

- **Hutte** (`hutte_branches`, `ABRIS`) : 8 bûches, un jour et demi, un seul dormeur ; à peine mieux que dehors.
- **Outils** : une seule ressource. `outillage` retient combien sont de bois et leur usure. Fer : 200 heures d'ouvrage ; bois : 40 heures, 70 % d'efficacité. Quand il en manque, les gens en taillent un d'eux-mêmes avec deux bûches.
- **Manger** (`NOURRITURE`) : chaque aliment a ses rations et son goût, cru et cuit. Le blé, la viande, le poisson, le riz et la farine demandent un feu garni à moins de 40 m de la réserve. Il prend ce qui lui coûte le moins de marche, le trajet jusqu'au feu compris ; mais c'est la nourriture la plus proche, choisie ou non, qui dit quand manger (`choisirRepas`) : un meilleur choix ne reporte jamais un repas. Un repas mêle trois aliments. Bon, cuit et varié, il fait monter l'entrain (`moral`), qui change l'ouvrage de -12 % à +8 %.
- **Le sac** du baluchon (`baluchon: true`) garde des vivres et des graines au sec : 59 unités (`Stock.place`), 40 dans une partie commencée avant le doublement des vivres, et reste une réserve. Une partie neuve a aussi trois bûches de plus qu’avant (`BUCHES_EN_PLUS`, hors de `BALUCHON`). À terre, on perd 2 % par jour.
- **Déplacer le sac** : `ordonner(etat, qui, { genre: 'deplacer_sac', sacId, point })`. Un seul voyage, avec tout ce qu'il contient ; il se pose au point voulu ou au plus près (jamais sur un meuble, un mur, une porte), et reste une réserve, même vide. Pendant le trajet, le stock suit celui qui le porte (`stocks()[i].porte`) : interrompu, il le laisse à ses pieds et le reprend ensuite. `retirerLeSac(etat, sacId)` : seulement vide, et quand un vrai rangement garde les vivres. La bâche de la caravane (`bache-…`) ne se porte pas.
- **Ramasser partout, couper chez soi** : `glaner` marche sur toute terre découverte ; abattre et casser demandent de posséder l'endroit.
- Quand il reste moins de quatre jours de vivres, récolter passe devant tout le reste.
- **On récolte à mesure** : ce qu'on ramasse et ce qu'on moissonne tombe à terre au fil du travail. Interrompu par l'hiver ou par un ordre, on garde ce qui est fait. Un arbre et un rocher, eux, ne donnent qu'à la fin.
- **Tas à terre** : douze charges au plus (`CHARGES_PAR_TAS`, `donnees/travaux.ts`), tout compris ; la suivante commence un tas à côté, du même côté des murs et hors des chemins si possible. On vide le plus proche d'abord, et on finit de se charger au tas voisin.
- **Un feu par personne** : seul celui où l'on vit est garni, jamais ceux des maisons vides ; leur bois peut être repris.
- **Le feu** : par temps froid, un feu qui baisse passe avant tout autre ouvrage, et qui a froid devant des feux vides va d'abord y porter du bois.

## Lettres et terrain

- Trois lettres au plus, à deux jours d'écart au moins, portées par le messager, une personne `libre` de plus dans `gens`.
  1. **Bon de terrain** (400 m²) : à 8 h, le lendemain du jour où la première maison est couverte (ou une demeure creusée). Sans toit, le dixième jour. Dans un pays d'avant la caravane, rien ne change : au premier matin.
  2. **Première moisson** (100 m²).
  3. **Première maison** (100 m²) : la première bâtie avec ses propres matériaux. Ni celle de l'installation, ni une maison montée avec la caravane.
- **Ce qu'on voit.** Il sort de la brume, au bord du pays connu (180 m au plus), marche jusqu'au joueur, lui remet la lettre et repart par où il est venu.
  - Le joueur dort, ou il ne peut pas le joindre : il attend devant sa porte. Après 30 heures, il laisse la lettre et s'en va.
  - La remise dure 6 minutes de jeu (2 s à ×1). Le joueur s'arrête, puis reprend ce qu'il faisait. `dessin` est prêt des deux côtés : poses `donner` et `recevoir`, même `phase`, `objetPorte: 'lettre'`, tournés l'un vers l'autre. Le moteur n'a rien de spécial à faire.
  - Phrases : « T’apporte une lettre », « T’attend avec une lettre », « Te remet une lettre », « S’en retourne ». `visite.etape` : `aller`, `remettre`, `repartir`.
- La lettre n'est dans `lettres(etat)`, et le bon dans `terrainOffert`, qu'une fois le geste fini : c'est là que l'interface l'annonce. Avant, l'alerte `messager` dit qu'il arrive, avec l'endroit (`ou`).
- `lettres(etat)` : `{ id, de, titre, texte, surface, lue, jour }`. `lireLettre(etat, id)` rend l'état où elle est lue.
- `devisAchat(etat, cases)` pendant que le doigt peint, `acheterTerrain(etat, cases)` au lever, À LA PLACE de `devisTerrain` et `agrandirTerrain` : le bon paie d'abord les cases les plus chères, les pièces le reste. Solde : `etat.simulation.terrainOffert`.

## Lire (moteur)

- `chantiers(etat)`, ou `chantierDe(etat, id)` : étape, `fraction` de l'étape, `avancement` de l'ensemble, `etapes` une à une (0..1), matériaux voulus et apportés, `raison` s'il est arrêté. Null : la chose est finie. Tant qu'il est là, un meuble ou un objet n'est qu'une intention : à dessiner en transparence.

- `gens(etat)`, à chaque image : `{ id, nom, statut, x, y, angle, personne, dessin, pose, travail?, meubleId?, porte, phrase, ordres, consignes, enAttente, aPortee }`. La position glisse entre deux minutes. `pose` : `debout`, `marche`, `travaille`, `mange`, `dort`, `se_chauffe`, `se_repose` ; `travail` choisit le geste et l'outil ; `porte` ce qu'on voit dans ses bras. Quand il dort ou se chauffe, `meubleId` est le lit ou le feu occupé : c'est là qu'il faut le dessiner.
- Pour dessiner : `dessinerPersonne(ctx, g.personne, g.dessin)`. `dessin` porte position, angle, pose (les 50 du dessin), phase, objet porté, hiver et nuit ; `personne` reste le même objet d'une image à l'autre. En marche, la phase suit les mètres parcourus. Le dormeur est déjà placé sur son lit.
- `traces(etat)` : `pistes`, à donner telles quelles à `dessinerTraces` (elles n'existent que par temps de neige, un jour au plus), et `sentiers`, eux aussi dans la neige seulement, `{ graine, chemin, nombre, age }`, où `passages` vaut `tassement(nombre)`.
- `tachesMarquees(etat)` : ce qui est désigné, `avancement` 0..1, `gens` dessus, `raison` si rien ne se passe.
- `champs(etat)` : cases dans l'ordre du travail, `phase` (`friche`, `bechee`, `pousse`, `mure`), `croissance`, `herbes`, travail en cours et sa part faite, récolte attendue, jours avant la récolte. Voir « Brancher les champs ».
- `marquesAuSol(etat)` : souches et terre nue, `reste` de 1 à 0. À 0 la terre nue a disparu ; la souche grise reste jusqu'à ce qu'on l'arrache.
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
- **Ce qui est à portée sert** (essai permanent `sante-a-portee.test.ts`, un an de gestes au hasard) : avec du pain et un foyer garni à portée, personne ne tombe sous un quart de sa santé. Sans lit libre, on dort par terre dans la maison chauffée, pas sous le toit froid le plus proche. Transi, on ne s'éloigne plus de son feu pour boire. Restent permis : plus rien à manger, aucun foyer (alertes `nourriture` et `feu`), et une expédition à plus de `ROUTE.chez` (alerte `sante:`).
- **Chaque pièce a un nom** : le prix d'un âne, d'un cheval ou d'une charrette entre dans la bourse du marchand, qui peut t'en acheter d'autant plus ce jour-là. Une bête saisie est dételée d'abord, et n'est plus confiée à personne. Essais permanents : `conservation*.test.ts`.
- **Une porte ne se bouche pas** : un objet qui prendrait le devant de la dernière porte d'une maison est refusé à la pose (`RAISONS.porte`, `src/modele/regles.ts`). Dans une partie d'avant, l'alerte `enferme:` dit qui ne peut plus sortir, dès qu'un besoin le presse ; `ou` mène à l'objet à déplacer (`boucheLaPorte`), ou devant la porte si ce sont des murs ou une clôture. **Personne ne reste emmuré** (`evasion.ts`, activité `se_frayer`) : enfermé avec un besoin à 0,5 que rien ne satisfait dedans, ou un ordre dehors, il sort par la fenêtre (10 min), sinon il ouvre un mur et le refait (1 h 30, 3 h en pierre) ou une clôture (1 h). Ni le plan ni le bâti ne changent, rien ne se paie ; le mur ouvert laisse entrer le froid comme une porte. `Personne.sorti` garde l'alerte tant que l'endroit n'a pas d'issue. Pas sous terre.
- **Personne ne meurt d'un manque.** La santé baisse après trois jours sans manger, ou un froid trop long, jamais sous `A_BOUT.plancher` (0,05). Là, on est à bout (`Personne.alite`) et l'on garde le lit (`garderLeLit`) : ni ordre, ni ouvrage. Seul, on se traîne à demi-pas au plus près pour boire, manger, garnir son feu, puis on se recouche ; sans rien en réserve, on va ramasser soi-même, en saison, quelques poignées de quoi manger ou un peu de bois (`ramasserPourVivre`). On se relève à 0,15 de santé, faim, froid et soif sous 0,5 : un jour ou deux. Si ce qui manque n'est nulle part à portée, on vit comme avant, au quart de ses moyens : couché, on n'en sortirait jamais. Un ouvrier au lit ne s'en va pas. **Quelqu'un peut l'aider** (`secourir`, activité `veiller`) : à moins de `A_BOUT.secours` (trois heures) de marche et bien portant, il lui porte à boire, garnit son feu, lui porte à manger, avant ses ordres et son ouvrage ; l'autre reste couché et se relève en un peu plus d'un jour. Ce qu'il porte est compté dans ses mains jusqu'à ce que l'autre l'avale. Tous à bout, chacun se débrouille.
- **Marche.** Grille de 1 m, par tuiles de 32 m. Arrêtent : eau (sauf pont, et gué hors de l'hiver), montagne, rochers, objets à emprise, murs, murets et clôtures (des traits qu'aucun pas ne coupe). Laissent passer : portes et portillons que `peutPasser` autorise, passages sans battant, rangées de poteaux, et les portails des clôtures, qui sont des portes. Les troncs se frôlent, les meubles se contournent, ou s'enjambent s'il n'y a pas la place.
- **Coûts** (`MARCHE`) : sol peint ou pont de 0,6 (pavés) à 0,8 (terre battue) selon sa fiche (`marche`), herbe et intérieur 1, gué 2,5, champ cultivé 1,35, forêt 1,5, marécage 2,4 ; la neige épaisse ajoute six dixièmes (deux sur un sol peint). Sous une halle on est dehors : le sol garde son coût.
- **Aucun chemin** : `chercherChemin` rend un `motif` (`eau`, `gue`, `barree`, `murs`, `cloture`, `enferme`, `place`, `loin`), dit au joueur par `PHRASES_MOTIF`. On réessaie au bout d'une heure. Un ouvrage né en travers d'un trajet le fait recalculer.
- **Hors d'atteinte** (`atteindre.ts` ; décision du créateur : « ils n'essaient plus »). Un atelier, une réserve, un feu, un champ, un chantier où l'on porte, une mangeoire, un chevalet que des murs, une clôture ou l'eau coupent de tout : personne n'y porte rien, `raisonBlocage` et `reservePour` le savent avant de partir. L'alerte dit quoi faire (`direFerme` : « Le rouet est enfermé : perce une porte. »). Un passage s'ouvre : tout repart seul. Une règle de plus qui fait PORTER quelque chose quelque part donne son `transport`, et `destination` dit où l'on s'arrête : le même endroit pour marcher et pour savoir d'avance. `horsDAtteinte` ne suppose jamais : elle ne répond que là où la recherche de chemin échouerait à coup sûr (essai permanent `hors-d-atteinte.test.ts`). Rien n'est enregistré ; la réponse se garde avec la grille. Qui est lui-même enfermé garde ses règles (`evasion.ts`).
- **Foule** : une porte se passe l'un après l'autre (six minutes d'attente au plus) ; arrêtés au même endroit, le dernier venu fait un pas de côté ; en se croisant, chacun tient sa droite, à l'affichage seulement.
- **Travail borné** : `BUDGET_PAS` par minute de jeu, `CASES_MAX` par recherche. Qui le joueur envoie (`Facons.loin`) va plus loin : au-delà de 300 m à vol d'oiseau, ou de `CASES_MAX`, `traversee.ts` trace la grande ligne sur les blocs de 16 m de `blocs.ts`, puis `chemin.ts` cherche chaque étape de 80 m au mètre. Tout ce qui OUVRE un passage (pont, remblai, galerie) doit figurer dans `blocsBatis` de `grille.ts`. Une recherche ne prend de mémoire que pour les carrés de 32 m où elle entre. Une tuile n'est refaite que si ce qui la touche a changé, un trajet connu ne ressert que si toutes les tuiles et portes regardées sont les mêmes : ces mémoires ne changent jamais un résultat. Tout ce qui agit sur la marche doit donc figurer dans `dependances` de `grille.ts`.
- **La nuit a une seule source** : `faitNuit` du modèle (20 h à 6 h), la même que la lumière à l'écran, pour le froid, les portes et les volets. `JOURNEE` donne autre chose : l'horaire des gens, qui suit la saison.

## Pour qui modifie

- Un champ ajouté au contrat doit être lu dans `sauvegarde.ts`, sinon il est perdu au rechargement. Ce fichier ne doit rien importer du modèle, qui l'appelle.
- Dans un pas, on REMPLACE les éléments des listes de `Monde`, on ne les modifie jamais.
- Toute ressource qui entre ou sort passe par `noter`. Aucun hasard : à égalité, l'ordre des listes décide.

## Brancher les ouvrages au mètre

**Inactif par défaut.** Tant que `simulation.ouvrages` est absent, murs libres, clôtures, portails, ponts et sols peints restent immédiats et gratuits. `activerOuvrages(etat)`, une fois après `commencer`, le met en route : tout ce qui est déjà tracé est tenu pour bâti (et ne rendra rien si on l'efface). Il n'y a pas de retour en arrière. Fichiers : `troncons.ts` (géométrie et lecture), `ouvrages.ts` (chantiers), réglages `OUVRAGES` dans `donnees/chantiers.ts`.

**Interface.** Aucun geste ne change : on trace, le chantier s'ouvre seul.
- Pendant le tracé : `devisAuMetre(etat, { genre, type, modele?, largeur? }, quantite)` (matériaux, heures, jours) et `faisable(etat, { genre, type })`. Genres : `mur_libre`, `muret`, `poteaux`, `trace`, `portail`, `chemin`, `pont`. Mètres, mètres carrés pour un chemin, pièces pour un portail.
- Chose touchée : `ouvragesDe(etat, idOuPoint)` rend les identifiants de ses chantiers. Un mur : l'identifiant de la maison ou de l'enceinte ; un sol : le point touché. Puis `chantierDe`, `devisChantier`, `prioriser`, et `ordonner(etat, qui, { genre: 'chantier', chantierId })`.
- Une maison peut avoir deux chantiers : le sien, et `<id>/murs` pour ses murs libres.
- Annuler temps arrêté ne coûte rien. Temps en marche, on a six heures (`DELAI_DEMOLITION`), puis la moitié des matériaux est rendue à terre.

**Moteur et dessin.** Chaque fonction rend `null` quand il n'y a rien de spécial : dessine alors comme aujourd'hui.
- `troncons(etat, id)` : maison ou enceinte (murs libres et ses portes), clôture, pont. Des tronçons `a`→`b` dans le monde, avec `de` (mètres depuis le début) et `etat` : `fait`, `en_cours` (`part` faite), `a_faire` (piquets et cordeau), `pousse` (haie basse, `part` : sa taille). Pour un pont, `pont` est la structure et `tablier` son sol.
- `solsDehors(etat)` : `poses`, à dessiner à la place de `etat.dallages`, et `traces`, ce qui n'est que prévu.
- `bientotDemolis(etat)` : ce qu'on a effacé et qui est encore debout (facultatif).
- Il faut redessiner quand `simulation.ouvrages` ou le `fait` d'un chantier change, pas à chaque image.
- Sols peints DANS une maison finie : c'est un chantier de la maison, étape `sols`, `transforme`. Le registre compte des mètres carrés, pas des cases : montre l'ancien sol jusqu'à la fin de l'étape.

**Page Royaume.** `chantiers(etat)` donne ces chantiers avec les autres ; `ouvrage` porte le nom et la mesure (« Mur : bois », 12 m sur 40). `genre` peut valoir `mur`, `trace`, `pont` ou `sol`. Sans étape à montrer : une seule barre, `avancement`.

**Règles.**
- On avance morceau par morceau (1 m, ou 1 m² de sol). Fait, il sert aussitôt : un mètre de mur arrête, un mètre de clôture aussi, un mètre carré de chemin se marche. Le reste n'existe pas : on passe par les trous.
- Un pont ne se traverse que fini, tablier compris. Il se bâtit depuis la rive où est le joueur.
- Une haie plantée n'arrête personne pendant dix jours ; arrachée, elle ne rend rien.
- Les matériaux s'apportent par tranches de dix heures d'ouvrage : le tas suit le travail.
- Changer de matière : l'ancien reste jusqu'au nouveau, mètre par mètre, puis rend sa moitié.
- Fermer un enclos bâti en maison donne ses murs à la maison ; ôter un mur d'une maison les rend à l'enclos. Rien n'est payé deux fois.
- Sans portail, celui qui ferme un enclos finit du dehors.

## Brancher les meubles : ranger, vendre, acheter

**Allumé dans tous les pays**, neufs ou anciens (`allumer`, `morceaux.ts` ; `#eteins=mobilier`) : sans lui, on ne peut ni commander un meuble au village, ni garder un trophée. `activerMobilier(etat)`, une fois après `commencer`. Le marchand n'en apporte ni n'en vend (`MOBILIER.etal`), tant qu'aucun écran ne les montre ; « Ranger » n'a pas d'écran non plus. Rien ne se range chez une famille que l'on loge. Fichier `mobilier.ts`, réglages `MOBILIER` dans `donnees/commerce.ts`.

**Commander au fumoir et au séchoir** (`conserves.ts`) : `commanderConserve({ objetId, quoi, combien, pour })`, `oublierConserve`, `presserConserve`, `avancerConserve` ; lecture `lireConserves`. La file est dans `cuisine.conserves`, absente tant que le joueur n'y commande rien : la partie est alors la même à l'octet. Ce qui est commandé et dont on a de quoi passe d'abord ; le reste attend sans rien bloquer, et un ouvrier continue de fumer de lui-même.

**Un meuble sorti de la réserve n'est jamais démoli.** Fini, son registre garde `Fait.sorti` (dessin, graine, teinte, taille) ; annulé ou enlevé, `accorderObjets` le remet dans `ranges` (`remettreEnReserve`), avec le même identifiant, sa finition et sa qualité. Sans aucun toit, il attend au registre. `aPlacer(etat)` : ce que l'on peut placer maintenant. Dans la roche : `meublerDemeure({ reserve })`. Champs optionnels : une partie qui ne sort rien de la réserve ne change pas.

**Interface.**
- Fiche d'un meuble : `rangerMeuble(etat, id)` ; `peutRanger(etat, id)` dit pourquoi non ; `prixDuMeuble(etat, id)` ; `ameliorer` existe déjà.
- `reserveDeMeubles(etat)` : les meubles rangés (nom, place, prix, `sorti`) et la place sous chaque toit.
- `ressortirMeuble(etat, id, point, angle)` : le même geste que poser un meuble neuf ; quelqu'un le porte à sa place.
- Onglet Commerce : `lireCommerce(etat).meubles`, puis `acheterMeuble(etat, id)` et `vendreMeuble(etat, id)` (posé ou rangé). Il faut être près de lui.

**Moteur et dessin.** Rien de nouveau : un meuble rangé n'est plus dans `etat.meubles`, un meuble ressorti est un chantier à l'étape `pose`. Les meubles de l'étal ne se dessinent pas.

**Règles.**
- Rangé, un meuble ne compte ni comme lit, ni comme réserve, ni pour le confort. Ce qu'il contenait est posé à terre.
- Un toit garde 35 % de sa surface. Pas de maison couverte, pas de rangement, donc pas d'achat.
- Un feu est bâti sur place : ni rangé, ni vendu. Le chat et le chien non plus.
- Le marchand reprend à la moitié de la valeur au plus, selon le soin de l'ouvrage, dans la limite de sa bourse. Un chef-d'œuvre ou un décor (`SE_VENDENT`) plus cher que ce qu'il a sur lui, il le paie en six passages au plus : toute sa bourse du jour, puis, à chaque passage et EN PLUS de sa bourse, un sixième du reste (`MARCHAND.passages`), jamais moins de 80 (`versement`), dès qu'il s'installe (`installe`, `commerce.ts`) ; `simulation.marchandDoit` (`reste`, `part`), une seule dette à la fois, comptée dans l'avoir. La page Commerce propose `SE_VENDENT` (chefs-d'œuvre et décor, `VueMarchand.aVendre`) sous les ressources, dans le même panier : `conclureMarche`, tout ou rien. Il vend le neuf 30 % plus cher que fait chez soi.
- Il apporte trois meubles, selon la saison (tables et sièges au printemps, réserves et lits en automne) et la valeur du domaine (`richesseDe`, `niveauDuMarchand`).
- Une vente ne s'annule pas : « annuler » ramène le meuble dans le plan, mais il est à refaire.

## Lire sans jamais planter

Toutes les lectures de l'écran passent par `lectures.ts` : une faute se dit une fois dans la console et la lecture rend « rien » (liste vide, `null`, 0). Dans un essai, `lecturesSeveres(true)` la laisse passer. Une lecture voit ce qu'on vient de poser, temps arrêté : `devisChantier` et `manqueEnTout` connaissent déjà le chantier.

## La caravane du départ

`caravane(etat)` : `{ objetId?, x, y, angle, reste, plein }`, `reste` et `plein` de la forme `ChargeCaravane` du dessin. Charge : 16 m de mur, 14 m² de plancher, 14 m² de toit, 1 porte, 2 fenêtres, 1 lit. Une maison de 4 × 3 m en prend 14, 12 et 12.
- C'est un objet posé (`charrette`, identifiant `caravane`), qui garde aussi 60 unités de nourriture, de graines et d'outils au sec. Enlevée, ses pièces restent à prendre au même endroit.
- `devisTrace(etat, plan)` : `caravane` (ce qu'elle donne), `materiaux` (en plus seulement), `heures`, `jours`, et `phrase` toute prête. `maisonConseillee(etat)` est la maison du lot tant qu'il est entier (`fenetres` : combien).
- Pièces : murs `bois`, plancher `bois`, toit `chaume` ou `bardeaux`, porte `porte_planches`, fenêtre `volet_bois`, lit `lit_planches`. Un autre matériau se paie comme d'habitude.
- Tracer réserve, effacer rend. Monter prend 30 % du temps de bâtir, et passe avant la file d'ordres.
- **Tant qu'il en reste**, `faisable(etat, { genre, type })` répond `possible`, avec `caravane` (combien) et `note` (« Dans ta caravane, déjà fait. ») : montre la note à la place du prix. Vaut pour le lit, la porte, les volets, les murs, le plancher et le toit. `devisOuvrage(etat, { genre, type }, quantite)` donne le prix de ce qui dépasse : 0 bûche pour une fenêtre qui vient d'elle.
- Alerte `poser_lit`, avec `ou`, une fois la maison couverte (une porte, un toit : une halle n'en est pas une) et tant qu'aucun lit n'est posé.
- Un pays ancien la reçoit à l'ouverture (`placerJoueur`), une seule fois, s'il n'a aucune maison couverte.

## Sur le toit, et chacun son poste

Actif tout de suite ; rien à régler. Fichiers `postes.ts`, `donnees/postes.ts`.

**Moteur.**
- `g.perche` : `echelle`, `toit` ou `echafaudage`, quand il est monté. `g.x`, `g.y` disent où, sur l'emprise de la maison, et `g.hauteur` à combien de mètres du sol. Dessine-le alors PAR-DESSUS les murs, la charpente et la couverture. `g.lieu` vaut `dehors` : il ne se cache jamais avec le toit.
- `g.poste` : `role` (`toit`, `passeur`, `scier`, `matiere`, `mur`, `navette`…), `fait` (« monte les pièces à l’échelle »), et `geste`, la pose voulue. Tant que `POSES` n'a pas cette pose, `dessin.pose` donne la plus proche (`GESTES_REPLI`) ; dès qu'elle y est, elle sert toute seule.
- L'échelle, le tréteau de sciage et l'échafaudage sont là où `creerMaisonEnChantier` les met. `appuisDuChantier(etat, maisonId)` rend le `pied` et la `tete` de l'échelle, et le plancher `a`-`b` de l'échafaudage (monde).

**Règles.**
- Charpente : la faîtière, puis chevron après chevron. Couverture : pan par pan et rang par rang, dans l'ordre du dessin. Seul, il scie d'abord, puis monte ; aux portes et aux fenêtres, il va du toit à la baie.
- À plusieurs : un poste chacun, repris par un autre quand il se libère, le métier décide d'abord (menuisier au tréteau, maçon au mur). Pièces de la caravane : quelqu'un fait la navette.
- Appelé ailleurs, il redescend d'abord.
- Une heure d'ouvrage vaut la même chose qu'avant ; à partir du quatrième, on se gêne.
- Champ : une personne pour 30 m² (`CHAMP.parBras`), quatre au plus, deux pour désherber ; les autres vont ailleurs. L'un bêche ou fauche, l'autre passe derrière (râteau, bottes). Arbre : deux hommes face à face, puis l'un débite et l'autre ébranche. Porter les bûches reste un travail à part.

## Planches et alternatives

- **Planches** : il les scie lui-même dès qu'un chantier en demande et qu'il a du bois : 3 planches dans 2 bûches, 2 heures (4 avec un menuisier au pays). Rien à commander. Le joueur peut aussi en faire scier d'avance : `ordonner(etat, qui, { genre: 'scier', quantite?, de? })` (sans `quantite` : tant qu'il y a du bois), au même tarif (`tarifSciage`), jamais avec le bois du feu ni celui promis à un chantier ; le compte se lit dans la clé de l'ordre (`lireSciage`). `devisOuvrage(…).sciage` et `manqueEnTout` comptent les bûches. Un ouvrage simple se cheville : une demi-bûche à la place d'un clou.
- **Chevalet de sciage** (`chevalet_sciage`, dehors, dès le niveau 1, 4 bûches) : tout sciage se fait au chevalet le plus proche des bûches ; sans lui, au bord du tas, comme avant. On prend les bûches dans ses bras (quatre au plus), on les y porte, puis on scie ce que l'on tient (`prendreDesBuches`, `gens.ts`) : dérangé, on les range ou on les repose comme toute charge. `de` peut nommer un tas ou un chevalet. Même tarif partout, rien de neuf dans la sauvegarde. Le personnage porte alors `dessin.auChevalet` : les tréteaux de fortune ne se peignent pas.
- **Matériau hors de portée** : `faisable(…).raison` nomme ce qu'on peut avoir, et `alternative` le donne (`genre`, `type`, `nom`).
- **D'un seul geste** : `alternatives(etat, maisonId)`, pour une maison tracée, en chantier, ou un aperçu ajouté à `etat.maisons`. Chacune a `phrase`, `bouton` (« Mettre un sol en terre battue ») et `bloque` (vrai : impossible sans cela ; faux : seulement plus long). Au toucher : `choisirAlternative(etat, a)`, qui s'annule comme tout autre changement.
- Sol par défaut d'une maison neuve : `solConseille(etat, surface)`.

## La première année

- `vivres(etat)` : jours en réserve, `enTerre`, `voulu`, `manque`, `aSemer` (m²), `delai` (jours pour semer). Conseil : `CHAMP.parPersonne`, 100 m² de légumes par personne, semés au printemps et ressemés en été.
- `avantHiver(etat, maison)` pendant le tracé : `phrase` si elle ne sera pas prête avant l'hiver.
- Un champ mûr, et des légumes à semer quand les vivres ne suffisent pas, passent avant une mise en priorité et avant la file d'ordres. Priorité basse sur le champ : il attend.
- **« Prendre le travail qui attend »** (`reglerTravailAuto`, `simulation.travailSeul`, absent : allumé) : éteint, le personnage du joueur ne va plus de lui-même aux champs, aux chantiers, aux coupes, même pressés, et lâche aussitôt ce qu'il y faisait. Restent ses besoins, son feu, son eau, ses ordres, ce qu'il range et fabrique (`sansAttendre`). Pour ses gens, c'est `reglerAutonomie`, montré dans leur petit menu et dans leurs travaux (« Il se repose »).
- **Les gens du joueur d'abord** (`auxAutres`, `promis`, `travaux.ts`) : dès qu'il a quelqu'un à sa solde, son personnage prend ce qu'ils laissent, pour tout travail pris de lui-même. Ne compte que celui qui s'y met pour de bon : il y travaille, y va, s'arrête le temps d'un repas (`yEst`), ou n'a rien en main et s'apprête à le prendre. Être chargé d'un champ ne suffit pas : une récolte pourrirait à l'attendre. Un champ a assez de bras dès deux personnes, ou si une seule en vient à bout en une demi-journée (`assezDeBras`) ; sinon le personnage y reste. Il ne le quitte que s'il est de trop, ou qu'ils sont deux (`laisseLeChamp`), quand ils arrivent, et rend alors l'outil ; il ne prend pas non plus le dernier outil qu'un des siens reprendra pour un champ après son repas (`outilAttendu`). On n'attend que qui revient dans les deux heures (`PAUSE_COURTE`), jamais qui se chauffe ou dort. Quand la saison des semis se ferme, le premier libre y court (`finDesSemis`). Un ordre direct l'y envoie toujours. Tout cela se compte une seule fois par choix (`sesGens`, `quiPressent`), jamais une fois par travail : à trente personnes, le détour coûtait 18 % de temps de calcul.
- **Un champ qui n'attend plus** (`saisonPresse` : mûr, étouffé par l'herbe, semis bientôt impossible) passe, pour qui en est chargé, avant ses autres travaux de chaque jour, où qu'il soit dans la liste (`champConfieQuiPresse`). L'avis pris au babillard donne le même droit. `aideAuChamp(etat)` : celui des siens que le personnage aide parce qu'il y est seul.
- **Jamais de semis par temps de gel** (`attenteDuDegel`, `champs.ts`) : au tout début du printemps on bêche, et l'on attend le premier jour où cette culture ne gèle plus.
- `ordonner(etat, qui, demande, { devant: true })` : avant ses autres ordres, qui suivront. `{ file: false }` : tout de suite, à la place des autres.

## Brancher la montagne

**Inactif par défaut.** `activerMontagne(etat)`, une fois après `commencer` ; va aux pays déjà créés. Fichiers `roche.ts` (lecture), `montagne.ts` (règles), réglages dans `donnees/montagne.ts`.

**Interface.**
- Montagne touchée : `actionsRoche(etat, point)` : `prospecter`, `galerie` (« Ouvrir une mine »), `carriere`, `salle` (« Creuser une demeure »), avec `possible` et `raison`. Vide : ce n'est pas la montagne, ou c'est inactif.
- `prospecter` : `ordonner(etat, qui, { genre: 'prospecter', point })`. La réponse est l'alerte `roche`, et les filons connus sont dans `filons(etat)` (`raison` s'il faut un mineur).
- Les trois autres ouvrent un pinceau. Pendant le geste, `trierRoche(etat, forme, cases)` : `bonnes`, `refusees`, `raison`, `devis`, `donne`. Au relâcher, `creuser(etat, forme, cases)` rend `chantierId`. Galerie : `casesGalerie(points)` donne ses cases le long du trait.
- C'est un chantier comme un autre (`roche-N`) : `devisChantier`, `prioriser`, `ordonner(… { genre: 'chantier', chantierId })`. L'arrêter : `annulerCreusement(etat, id)`.
- Demeure finie : `meublerDemeure(etat, { type, point, angle?, meubleId? })` au lieu de `poserMeuble` et `deplacerMeuble`, qui refusent la montagne.
- Pierre taillée : `reglerTaille(etat, blocs)`, la réserve à garder. Il faut un tailleur de pierre.

**Moteur et dessin.** `roche(etat)`, ou `null` si c'est inactif. Toujours le MÊME objet tant que rien ne change : compare la référence.
- `carriere` : le masque que `dessinerCarriere` et `tailleDepuisMasque` attendent.
- `galeries` (cases), `etais` (milieu et direction), `bouches` (pour `dessinerEntreeMine`, tournées vers dehors, `de` : mine ou demeure).
- `demeures` : cases et meubles, dès la première case creusée (`enCours` tant qu'elle est trop petite pour qu'on y vive). `bouches` ne donne qu'une porte : là où on l'a ouverte. `murs` : les autres bords donnant dehors, maçonnés, qui arrêtent comme un mur. Galeries et demeures se montrent comme une maison au toit ouvert, et se cachent de même ; les gens dedans aussi.
- `projets` : cases qui restent, et `front`, la case attaquée avec sa part faite (`part` : 0,25, 0,5, 0,75 ou 1 ; absent avant le premier quart).

**Règles.**
- On part du pied de la montagne, sur son terrain ou contre ce qui est creusé, jusqu'à 40 m. La roche elle-même ne s'achète pas.
- On avance case par case ; ouverte, une case se marche aussitôt. Galerie : 4 h 30, 2 pierres, 2 bûches d'étais toutes les 2 cases. Carrière : 7 h 24, 6 pierres, 1 bûche toutes les 4 cases, sur tout son front. Salle : 6 h, 3 pierres, 4 cases au moins, et une porte (6 bûches). Temps d'une personne du métier ; seul et sans métier, c'est plus long.
- Sans métier : pierre, charbon, fer, cuivre, étain. Le reste demande un mineur, ou un carrier pour les pierres. Voir « Minerais, métaux et richesse ». Or, argent et pierres précieuses ne se reconnaissent qu'avec un mineur.
- La roche use les outils deux fois plus vite. Rien ne s'effondre.
- Une demeure loge comme une maison ; sans feu, on y sent 60 % du froid du dehors.

## Les visiteurs

`activerVisiteurs(etat)`, éteint par défaut ; `visiteursActifs(etat)`. Éteint : ni journalier, ni marchand, ni phrase qui en parle, `lireCommerce` rend `null` et les avis se refusent. Le messager vient toujours.

## Minerais, métaux et richesse

**L'échelle** (`src/donnees/richesse.ts`, `PALIERS`) : pauvre (1) bois, pierre, argile ; modeste (2-3) fer, charbon, verre, pierre taillée ; aisé (4) cuivre, étain, bronze, plomb ; riche (5) acier, grès, calcaire, ardoise ; très riche (6) argent, marbre ; noble (7-9) or, pierres précieuses, bois précieux. `materiauCaracteristique(recette.materiaux)` rend le matériau qui fait le rang d'un meuble ou d'une finition, et son palier : à montrer dans une fiche (« Demande du bronze »).

**De la mine à l'atelier.** Cuivre + étain + charbon → bronze (fondeur). Fer + charbon → acier (forgeron). Pierre → pierre taillée (tailleur de pierre). Or et pierres → bijoux (orfèvre). Le grès et le calcaire s'emploient bruts, taillés sur place. Ce sont des recettes (`TRANSFORMATIONS`) : les ateliers qui les font tourner viendront à l'étape 4 ; seule la taille de la pierre marche déjà (`reglerTaille`).

**Dans la montagne** (rien ne tourne sans `activerMontagne`), sans rien demander à la carte :
- un massif de grès rouge ou de calcaire rend un tiers de belle pierre dans une carrière (`BELLE_PIERRE`), d'après `Carte.varietes` ;
- une galerie rencontre de petites poches, tirées du numéro du pays (`POCHES`, `PAR_PROFONDEUR`) : cuivre dès 10 m du pied, étain 12, plomb 14, argent 20, or et lapis-lazuli 28, émeraude 32, diamant 34. Elles ne sont pas dans `filons` : c'est une surprise. `profondeursDe(carte)` donne la profondeur de chaque case.
- Une poche qui demande le métier arrête la galerie, comme un filon, jusqu'à l'arrivée d'un mineur.

**Règle.** Jusqu'au niveau 3, prix et recettes sont figés par un essai (`tests/economie/richesse.test.ts`).

## Mithril et runite

**ÉTEINTS par défaut, en attente de la décision du créateur.** `activerLegendes(etat)`, une fois, après `activerMontagne` ; va aux pays déjà créés. Éteints, `legendes(etat)` rend `null`, aucune veine n'existe et aucune phrase n'en parle. **Ne montre rien tant que `legendes(etat)` est `null`.** Données et noms affichés : `src/donnees/legendes.ts` (`NOMS_LEGENDE`) ; lieux et maîtres : `donnees/legendes.ts` ; règles : `legendes.ts`. Ce sont des métaux rares, sans aucun pouvoir. `RESSOURCES` les connaît par leur identifiant, mais ne les énumère jamais : une liste ou un magasin doit les ajouter elle-même (`IDS_LEGENDE`) une fois allumés.

**Règles.**
- Veines : mithril entre 22 et 36 m du pied de la montagne (1 à 6 par pays), runite entre 30 et 38 m (1 à 3), jamais à moins de 14 m l'une de l'autre, toujours les mêmes pour le même pays. Une montagne trop mince n'en a pas.
- Un **maître mineur** les reconnaît en sondant, et peut seul les ouvrir ; la roche y est 3 à 4 fois plus longue à creuser. Maître : habileté de 1,25 (`MAITRE`), soit environ 200 heures d'ouvrage pour un mineur engagé.
- Un **four à soufflets**, un seul, et un **maître forgeron** (il en vient un parmi les journaliers si les visiteurs sont allumés). Fonte : 3 blocs et 10 paniers de charbon pour un lingot de mithril (2 jours) ; 4 blocs et 20 paniers pour un de runite (4 jours). Le reste part en scories.
- Outils : comptés parmi les outils. Mithril : 20 fois la durée du fer, un dixième plus vite partout. Runite : 30 fois, un quart plus vite à la roche. L'usure double de la roche ne les touche pas.
- Ferrures : meubles de niveau 8 et plus (mithril), de niveau 9 (runite), sauf les décors. Le meuble garde son dessin et son niveau.
- Objets de prestige (`PRESTIGE`) : ils se forgent et se comptent, mais ne se posent pas encore.
- Commerce : seulement une valeur (`valeurs`, `coutRessource`). Ni tribut ni cadeau pour l'instant.

**Interface.** `legendes(etat)` : `four`, `offres` (nom, niveau, coût, `possible`, `raison`), `commandes` (avancement), `raison` si le four attend, `outils` (nombre, usure), `objets`, `finitions`, `valeurs`. Actions : `batirFourLegende(etat, point)`, `commanderLegende(etat, offre.quoi)`, `annulerCommandeLegende(etat, id)` (avant le premier coup de marteau seulement). Meuble touché : `offresFinition(etat, meubleId)`. Montagne : `filons` et `actionsRoche` les montrent d'eux-mêmes. Travail `forger` : à ajouter à `TRAVAUX_A_CONFIER` une fois allumé.

**Moteur.** `four` : où dessiner le four, en chantier tant que `fini` est absent ; rien n'empêche encore de marcher dessus. Le forgeron y prend la pose `marteler`. `finitions` : meuble → métal des ferrures.

**Dessins à faire.** Le four à soufflets (en chantier, éteint, allumé) ; les ferrures de mithril et de runite sur les meubles de niveau 8 et 9 ; les veines dans la paroi d'une galerie ; les deux outils ; et les dix objets de `PRESTIGE`. Les images des quatre ressources existent.

## Brancher la pêche et les collets

**Inactif par défaut.** `activerPeche(etat)`, une fois après `commencer` ; va aux pays déjà créés. Fichiers `peche.ts` (berge, ligne, poisson), `pieges.ts` (collets), `nature.ts` (lien avec les tâches, lectures), réglages dans `donnees/peche.ts`.

**Interface.** Rien de nouveau à appeler : `actionsSur` propose les gestes en tête de liste, `ordonner(etat, qui, a.demande)` les lance, `annulerTache` les arrête.
- **Pêcher à la ligne** (`id: 'pecher'`) : `actionsSur(etat, { point })`, avec un point sur la berge OU dans l'eau à moins de 4 m d'elle. Rivière, lac et mer. Il faut donc laisser passer un appui sur l'eau, qui ne donnait rien jusqu'ici ; plus loin au large, la liste reste vide.
- **Poser un collet** (`id: 'collet'`) : herbes hautes ou fougère touchées (`{ sauvageId }`), ou sol en lisière (`{ point }`, bois et pré à moins de 4 m).
- **Collet touché** : `actionsSur(etat, { point })` à moins de 1,2 m donne « Relever le collet » (il tient une bête ; il est aussitôt remis), « Remettre le collet » (détendu à vide) ou « Enlever le collet » (on le récupère).
- `donne` est vide pour la pêche : on ne sait pas si ça mordra. Dis plutôt « meilleur à l'aube et au crépuscule ». Titre conseillé de la fiche : « Bord de l’eau », « Collet ».
- `peche(etat)` : usure de la `ligne` (0..1), collets `prets` et `poses`, `raison` si rien ne mord, `berge` à montrer. `null` si c'est éteint.
- Alertes `collet` (une prise attend) et `cuire`. `conseilFacile(m)` est déjà appelé par l'alerte `nourriture`, avant la première récolte et dès qu'il y a un feu.

**Moteur et dessin.**
- `collets(etat)` : `{ id, x, y, etat, prise? }`, `etat` valant `tendu`, `pris` ou `detendu` (déclenché à vide), `prise` valant `lapin` ou `lievre`. À donner ainsi : `creerCollet(graine, { etat: c.etat, espece: c.prise })` (sans `espece` quand il n'y a pas de prise). `optionsDuCollet` ne connaît pas encore `detendu`.
- `lignesTendues(etat)` : `{ personneId, eau }`, à donner à `creerFilDePeche` : le fil et le bouchon, du bout de la gaule au point `eau`. Lui est déjà tourné vers l'eau.
- `lapinsPris(etat)` : par groupe d'animaux (`AnimalSauvage.id`), combien en dessiner en moins (`nombre` moins cette valeur, 0 au moins), pendant dix jours. La carte, elle, ne change pas.
- **Poses**, déjà dans `dessin` : `pecher_ligne` (il noue d'abord sa ligne près de l'osier, `cueillir`), `poser_collet`, `relever_collet` ; la bête rapportée est `objetPorte: 'lapin'`, le poisson `poissons`.
- **Dessins** : dans `src/rendu/chantiers/peche.ts` (`creerCollet`, `creerLigne`, `creerFilDePeche`, `creerPoissons`, `creerGibier`, `vignettePeche`). Identifiants : `ligne_peche`, `collet`.

**Page Royaume.** Rubrique nourriture : `peche(etat)`. Le poisson et la viande y sont comptés comme le reste, en fractions de panier et de quartier.

**Règles.**
- La ligne : une bûche et un fagot d'osier (ou un quart de coupon de tissu), une demi-heure, faite toute seule avant de partir. Elle dure 40 heures.
- Une partie de pêche dure 2 h, un lancer par heure, une chance sur deux environ : presque le double à l'aube et au crépuscule, moins à midi et la nuit. Un poisson fait 0,15 à 0,25 panier. Rien sous la glace.
- Deux fonds pour TOUT le pays bornent les prises, où que l'on aille et à combien que l'on soit : 2 poissons au plus, 0,45 de plus par jour ; 1 lapin, 0,22 de plus par jour. Un coin où l'on vient de prendre donne moins pendant quelques jours.
- Un fagot d'osier fait deux collets ; six tendus au plus. On regarde chaque matin à 5 h : une chance sur deux, moins un quart par autre collet à moins de 25 m (cinq serrés ne prennent rien), un peu plus près d'un groupe de lapins, un peu moins en hiver. Près d'un groupe du décor, la bête est de la même espèce que lui (`estLievre`) ; ailleurs, un lièvre sur cinq. Une prise donne 0,25 quartier de viande et 0,25 peau ; oubliée trois jours, un renard la prend. Un collet casse après quatre prises.
- Un matin sur dix, un collet se détend à vide. La tâche « Relever un collet » s'ajoute d'elle-même à chaque prise comme à chaque collet détendu.
- **Tout se fabrique soi-même, dès le premier jour** : ni outil, ni métier, rien dans le baluchon. L'osier se coupe à la main ; il y en a à moins de 80 m du départ dans les 80 pays essayés.
- Le poisson frais perd 20 % par jour où qu'il soit, la viande 10 % ; quatre fois moins quand il gèle. Fumer viendra plus tard.
- En pratique : 0,19 à 0,27 ration par jour les quinze premiers jours, 0,18 à 0,24 sur l'année. Jamais plus d'un tiers de ce que mange une personne.
- Aucun hasard caché : chaque tirage vient de la graine du pays et du nombre de lancers, ou du jour.

## Brancher l'usure

**Inactif par défaut.** `activerUsure(etat)`, une fois après `commencer`. Tous les toits sont alors neufs. Fichier `usure.ts`, réglages dans `donnees/usure.ts`.

**Interface.**
- Maison touchée : l'élément de `aReparer(etat)` qui a son `maisonId` : `phrase`, `materiaux`, `heures`, `possible`, `raison`, `tacheId` et `avancement` s'il est déjà demandé. « Réparer le toit » : `ordonner(etat, ID_JOUEUR, r.demande)`. Absent : le toit est presque neuf. De même `traceId` pour une clôture, `exterieurId` pour un épouvantail couché.
- `presse` : le jeu en parle déjà. Sinon, on peut l'entretenir d'avance, sans insister.
- `tempete(etat)` : `phase` `annoncee` (la veille) ou `en_cours`, `heures`, `phrase`. Alertes `tempete` et `reparer:<id>`.
- `feuDeToit(etat)` : un petit feu dans un toit, tant qu'on l'éteint et six heures après ; `phrase` toute prête, `eteint`. Alerte `feu_de_toit`, avec `ou`, quand il prend puis quand il est éteint. Rien à commander : ceux qui sont là s'en chargent.

**Moteur et dessin.**
- `etatToit(etat, maisonId)` : `palier` (`neuf`, `patine`, `vieilli`, `troue`), `trous` à montrer, `type`. Ne redessine le toit que si `palier` ou `trous` change. `null` : dessine comme aujourd'hui.
- `etatCloture(etat, traceId)` : 1 bien droite, 0 qui penche. `degats(etat)` : bouts de clôture couchés (`a`, `b`, `type`) et épouvantails couchés (`objetId`). Une clôture couchée arrête encore les gens.
- `tempete(etat)` : `force` (0..1, monte puis retombe) et `angle` du vent, pour l'herbe, les arbres et la pluie.
- `feuDeToit(etat)`, ou `null` : `maisonId`, `ou` (au-dessus du foyer : le pan à montrer), `part` (0..1, vers l'extinction), `force` (0..1, lueur et fumée ; 0 une fois éteint), `gens` (qui l'éteint : leur place et leur pose ne changent pas dans les règles). Après, un peu de fumée pendant ses six heures, puis `etatToit(…).brule` tant que le toit n'est pas réparé : une tache noire.
- **Dessins** : toit de chaume et de bardeaux patiné, vieilli, troué ; trous et bottes à terre après une tempête ; clôture qui penche, bout couché, épouvantail couché. **Pose** : `couvrir_toit` pour un toit, `marteler` pour le reste. Il répare depuis le pied du mur ; le faire monter à l'échelle demandera un poste dans `postes.ts`.

**Page Royaume.** Logements : `etatToit` et `aReparer`. Aujourd'hui : `tempete`, `feuDeToit`.

**Règles.**
- Un toit de chaume va de neuf à bout en deux ans et demi, les bardeaux en trois ans, la tuile en douze, l'ardoise et les lauzes en vingt. On prévient à 45 % ; la chaleur ne se perd que sous 25 %, et au pire comme par une porte à demi ouverte. Il n'est jamais détruit.
- Réparer rend tout neuf. Un toit de 12 m² à 40 % : 5 bottes de paille, un peu plus de 2 heures ; en plusieurs voyages s'il est grand. Les bardeaux se fendent dans une bûche : pas de planches.
- Tempête : aucune la première année, puis aucune, une ou deux par an (une en moyenne), en automne ou au printemps, de 14 h à 22 h. Un toit de chaume sur deux, trois au plus, perd 15 à 25 % et un à trois paquets de bottes ; les bardeaux perdent 6 à 10 % ; tuile et pierre rien. Trois mètres de clôture légère au plus et un épouvantail sont couchés. Ni maison, ni meuble, ni récolte.
- Petit feu : jamais la première année, au plus un tous les deux ou trois ans, aux premiers froids. Il part d'un foyer allumé, quelqu'un étant dans la maison, sous le chaume ; quatre fois moins souvent sous des bardeaux, jamais sous la tuile, l'ardoise, la pierre ou le métal. Sans feu allumé ces quatre jours-là, il ne se passe rien. Éteint en 50 minutes de jeu au plus, 30 avec un puits ou une rive à moins de 40 m, 5 de moins par personne en plus. Il ôte 10 à 20 % au toit, selon ce temps, et rien d'autre. Un `garde_feu` près du foyer le rend presque impossible (3 %).
- Clôtures de piquets et tressées : six ans, sans jamais rien gêner. La pierre ne s'use pas. Les outils s'usaient déjà : rien n'a changé pour eux.

## Brancher creuser et remblayer

**Inactif par défaut.** `activerTerrassement(etat)`, une fois après `commencer`, va aussi aux pays déjà créés ; `terrassementActif(etat)`. Fichiers : `terrassement.ts` (commandes, travail, l'eau qui vient), `terre.ts` (où est l'eau), `terrassement-etat.ts` (types, relecture), réglages `donnees/terrassement.ts`. La carte générée n'est jamais touchée : tout tient dans `simulation.terrassement`. Une case fait 1 m ; `{ x, y }` est son coin haut-gauche, en mètres entiers. Un seul niveau : creusée, ou non.

### (a) Interface : Construire, Terrain, « Creuser » et « Remblayer »

```ts
const cases = casesDuPinceau(etat, points, largeur / 2);        // du modèle ; largeurs : TERRASSEMENT.pinceaux (1, 2, 3, 5 m)
const d = devisTerrassement(etat, cases, 'creuser');            // à chaque mouvement du doigt ; ou 'remblayer'
const r = terrasser(etat, 'creuser', cases);                    // au lever. r.projetId, r.avis
```
- **Aperçu** : `d.bonnes` et `d.refusees` (`{ x, y, raison }`), `d.raison` près du doigt, `d.avis` (« Ce tracé coupe ton chemin : il faudra un pont. », « … il restera à sec. »). Bandeau : `heures`, `jours`, `enEau` (cases qui se rempliront), `champ`, `deblais: { donne, prend, reserve, manque }`. Sans terre de côté, remblayer est plus long (une fois et demie), jamais refusé.
- **Sur sa terre seulement** (décision du créateur) : `d.aAcheter` donne les cases à acheter d'abord ; `d.raison` ou `r.avis` disent « Ce terrain n'est pas à toi : achète-le pour creuser jusqu'à l'eau. ». S'il n'est pas vide, propose « Acheter ce terrain » : `devisAchat(etat, d.aAcheter)`, puis `acheterTerrain`, puis refais le tracé. Elles doivent toucher son terrain de proche en proche, comme tout achat.
- **Annuler** : `annulerTerrassement(etat, projetId)`, ou la gomme : `effacerTerrassement(etat, cases)`. Cela ne coûte rien ; ce qui est creusé le reste. Le bouton « Annuler » du jeu ne défait pas un tracé (c'est du travail, comme une désignation) : après un geste, propose `annulerTerrassement`.
- **Ordonner** : `ordonner(etat, ID_JOUEUR, { genre: 'terrasser', projetId })`. Sans ordre, on s'y met quand l'essentiel est fait ; `prioriser(etat, projetId, 3)` le fait passer devant. À confier à quelqu'un : `TRAVAUX_TERRE`.
- **Toucher** un fossé, un canal ou un tracé : `actionsSur(etat, { point })` rend « Remblayer », « Continuer à creuser », « Rouvrir l'eau ». Si l'action porte `pinceau`, ne l'ordonne pas : rouvre l'outil sur ce geste.
- **Pont** : le modèle ne connaît que l'eau de la carte. Au-dessus d'un canal, appelle `ponterCanal(etat, a, b, { sol, largeur })` AVANT `peindreSol` quand le trait passe sur des cases de `eauxCreusees` : c'est un vrai pont d'`etat.ponts`, qui coûte et se bâtit comme les autres si `activerOuvrages` est là. Conseille `terre_battue` au début (un tablier de planches demande des clous). Pour l'enlever : gommer le sol à l'une de ses têtes.
- **Bâtir** : le modèle laisserait poser une maison ou un objet sur un canal. Vérifie `creuseSous(etat, contour)` : non vide, refuse (« Un canal ou un fossé passe ici. »). `trierChamp` le fait déjà.
- **Alertes** : `chemin_coupe`, `terre_laissee`, et `travail:` (gel, outil).

### (b) Moteur et dessin

- `eauxCreusees(etat)` : `{ canaux, fosses, remblais, enCours, front }`, toujours un objet (listes vides quand c'est éteint). `canaux` : en eau. `fosses` : à sec. Ces trois listes portent `depuis`, un pas de simulation : l'arrivée de l'eau, le coup de pelle, le comblement. `remblais` : eau de la carte devenue terre, à dessiner en terre nue puis en herbe. `enCours` : `{ x, y, part, genre }`, `part` valant 0, 0,25, 0,5 ou 0,75. `front` : fossés que l'eau prend à la minute suivante ; ils sont aussi dans `fosses`.
- **Quand repeindre** : le même objet tant que rien ne change, et chaque liste garde aussi sa référence. Compare liste par liste, et ne refais que les blocs de terrain des cases qui ont changé (et leurs voisines, pour les berges). L'eau avance d'une rangée par minute de jeu, quatre cases au plus.
- **Dessiner** (`src/rendu/terrain`) : `const vue = vueDesEaux(eauxCreusees(etat), etat.simulation.pas)`, à chaque image si l'on veut (même objet tant qu'aucun âge ne franchit un cran).
  - De près : `dessinerTerrain(ctx, carteTerrassee(carte, vue), x, y, l, h, options)`, puis `dessinerEauxCreusees(ctx, carte, vue, x, y, l, h, { ...options, terrain: false })`.
  - De loin : `dessinerTerrain` avec la carte d'origine, puis `dessinerEauxCreusees(…, { ...options, simplifie: true })`, sans `terrain: false`.
  - `carteTerrassee` ne sert QU'AU dessin : partout ailleurs, `guesDe` compris, garde la carte d'origine.
  - `clesEauxCreusees(carte, vue, x, y, l, h)` : à ajouter à la clé d'un bloc gardé en image ; vide, rien à y dessiner.
- Gestes : poses `creuser_pelle` et `remblayer`. Sur un canal gelé : `marcher_glace`.
- Le gel d'un canal suit `Climat.gel`, comme une rivière. Bêtes et canards : `estEau(etat, case)`.

### (c) Page Royaume

`terrassements(etat)` : `{ id, nom, genre, fait, total, heures, jours, priorite, gens, raison?, ou }`, en m². `deblais(etat)` : terre de côté.

### Règles

- **Creuser** : seulement sur sa terre, sans exception pour rejoindre l'eau : on achète d'abord jusqu'à la rive. Pas la roche, un lieu, à moins de 25 cm d'un mur, sous un objet, un meuble, une clôture, un pont, un arbre, un rocher ou un buisson. Un champ perd ses cases (elles reviennent si l'on comble) ; un sol peint est coupé. 0,5 h la case, 0,3 pour combler ; `TERRASSEMENT.allure` est à remonter avec l'âge. On creuse à sec, et on ouvre la case qui touche l'eau en dernier.
- **L'eau** va d'elle-même dans ce qui est creusé et relié par un côté, jamais ailleurs. Elle s'arrête quand il gèle. Un canal coupé de sa source garde son eau : c'est un étang.
- **Combler l'eau de la carte** : elle ne s'achète pas ; on la comble donc depuis sa PROPRE rive, de proche en proche, jamais contre la terre d'un autre. Lac et mare : jusqu'à 3 m de la rive. Rivière : ses bords et ses petites anses, moins de la moitié de sa largeur, et jamais une case qui couperait le courant. La mer, jamais. On marche sur ce qui est comblé, mais on ne peut ni le posséder ni y bâtir : la carte y voit toujours de l'eau.
- **Passer** : un canal d'UN mètre s'enjambe, lentement ; dès deux mètres de large il arrête (des douves font donc deux mètres au moins). Un fossé sec se traverse à pied ; `roulable(etat, case)` est faux pour une charrette. Au cœur de l'hiver, un canal porte comme une rivière.

### Pour les autres règles

`estEau(etat, case)`, `eauLaPlusProche(etat, point, rayon = 80)` (`{ x, y, distance, genre } | null`, milieu de la case d'eau), `terreEn(etat, case)` et `peuplement(etat, case)` (poisson, 0 à 1 : six jours pour un canal relié à une rivière ou à un lac ; 0 dans un bassin fermé) répondent aussi quand le réglage est éteint. L'arrosage (`eau.ts`) et la pêche (`bergeSous`) s'en servent : on pêche au bord d'un canal relié, et la fiche dit pourquoi un bassin fermé n'a pas de poisson.

Coût : 2 à 4 ms au plus par minute de jeu quand un ouvrage de 2 350 cases se remplit, rien quand il est calme. `devisTerrassement` coûte autant que `trierChamp`.

## De vrais outils

**ÉTEINTS par défaut.** `activerOutils(etat)`, à l'ouverture de tout pays, neuf ou ancien, après `commencer` : rend l'état lui-même si c'est déjà fait. Cinq outils (`hache`, `pelle`, `faux`, `pioche`, `marteau`), chacun avec sa qualité, son usure et ses réparations. Conception, table geste → outil et chiffres : `docs/CONCEPTION-OUTILS.md`. Règles : `outils.ts` ; réglages : `donnees/outils.ts`.

- La ressource `outils` reste ce qui est rangé, vendu et acheté ; `simulation.outils.liste` dit lesquels ce sont. Allumé, `outillage` ne sert plus qu'au sciage.
- Un pays neuf commence avec les cinq en bois, aussi rapides que les « outils » d’avant ; le fer va 15 % plus vite, et le premier s’annonce (alerte `premier_outil`).
- **Rien ne se taille tout seul.** Un outil qui casse arrête l'ouvrage ; sans outil de la bonne sorte, on ne commence pas. Les autres travaux continuent, et l'ordre reste : il reprend dès que l'outil est là.
- **Réparer reste automatique**, pour ses gens comme pour le personnage : c'est de l'entretien. Dès 80 % d'usure, une heure sans matière (une demi-heure à la meule) ; à 90 %, cela passe avant ses autres ordres.
- **Un ordre attend son outil** (`outils-attente.ts`) : un ordre direct dont l'outil est pris, ou qui n'a plus d'outil du tout, reste dans la file avec `Ordre.attend` (le pas depuis lequel il attend). La personne fait autre chose, ou l'ordre suivant ; il reprend dès que l'outil se libère. Les autres raisons effacent l'ordre comme avant. `ordreActif` saute un ordre qui attend ; `Personne.refus.ordre` dit lequel, et ce refus s'efface dès qu'il s'y met. Personne ne rend son outil pour qu'un autre s'en serve (décision du créateur, `maquettes-outils/DECISIONS-OUTILS.md`).
- **Alerte `outil:hache`** (ou `outil:pelle`…) : elle porte `action: { genre: 'tailler_outil', outil, nom }`. Montre un bouton du nom de `nom`, qui appelle `taillerOutilDeBois(etat, outil)`. Avant : `tailleOutil(etat, outil)` donne `faisable`, `raison`, `cout`, `heures`, `donne` (« Hache de bois ») et `avancement` si c'est déjà demandé. Grisé quand `faisable` est faux : la phrase dit alors où trouver des bûches. Il s'y met tout de suite, avant ses autres ordres. Le même bouton est dans `outils(etat).familles[i].taille`.
- **Interface** : `outils(etat)` (les cinq familles, l'état de chacun, ce qui manque, commandes, offres, prochain achat, objets à part) ; `trousse(etat, personneId)` ; `commanderOutil(etat, { outil, qualite })`, `annulerCommandeOutil(etat, id)`. Éteint : `null` et liste vide.
- **Métal** : un forgeron engagé et un foyer suffisent. Le joueur forge lui-même s'il connaît le métier et si une `enclume` et un `soufflet_forge` sont à moins de 4 m d'un foyer (à créer dans le catalogue, recettes dans `FORGE` ; jusque-là, il ne peut pas forger seul). Bronze et acier demandent une habileté de 1. `offres[i].raison` dit ce qui manque.
- **Marchand** : à chaque passage, un outil de fer, 4 barres de fer, 4 de cuivre, 2 d'étain et 6 paniers de charbon, en plus de ses six sortes.
- **Leçons** (`lecons.ts`, pour tous les métiers) : `lecons(etat)` donne `{ personneId, nom, metier, titre, pieces, heures, ouvre, faisable, raison?, avancement? }` ; à montrer sur la fiche d'un journalier qui attend, ou d'un de ses gens. `prendreLecon(etat, personneId, metier)` la paie et y va ; rappelée, elle la reprend sans repayer. Deux journées de salaire (forgeron : 40 pièces), huit heures côte à côte ; elle ne s'avance que s'ils y sont tous les deux. On en sort à 0,5 ; la pratique apprend dix fois plus vite jusqu'à 1, puis comme pour tout le monde jusqu'à maître (1,25). Alerte `lecon`, un jour. Si le maître s'en va, il rend ce qui n'a pas servi.
- **Moteur** : `gens(etat)[i].outil`, `{ outil, qualite }` tant qu'elle travaille ; absent les mains nues. La pose choisit la forme, `qualite` la matière : `dessin.qualiteOutil` la porte déjà.
- **Dessins** (`src/rendu/outils`) : `creerOutil(type, qualite, { presentation: 'pose' | 'appuye', usure })`, `iconeOutil(type, qualite)`, `garnirRatelier(liste)`, `creerTrousse({ outils })`, `creerMeuleAffuter({ graine })`. Mêmes identifiants qu'ici ; `usure` vaut `1 - etat`.
- **Meule à affûter** (`meule_affuter`) : bâtie, on y répare deux fois plus vite.
- **Un travail nouveau qui veut un outil** : `outil: true` dans `TRAVAUX`, et une ligne dans `OUTIL_DU_GESTE`.

## Les avantages des meubles

Rien à allumer : `effets.ts` lit le champ `effets` de chaque fiche. Un meuble agit une fois bâti, dans sa maison, à sa portée. Deux pareils ne comptent qu'une fois ; deux différents s'ajoutent.

- **Toujours** : garde-feu (15 % de bois en moins au feu à 2 m, repas compris), cheminée de calcaire (réchauffe 25 % plus vite), miroir (entrain +3 % au réveil du matin), aiguière (guérison +10 % à 8 m), vaisselier (goût +5 % à 5 m), pichets d'étain (entrain +2 % par repas pris à 5 m, tant qu'ils gardent de la bière ou du vin : un vingtième de tonnelet).
- **Avec `activerCultures`** : chaudron (10 % de rations en plus), mortier (moitié moins d'aromates), évier et coutellerie (temps de cuisine −10 % et −15 %), nef de table et cheminée (`cuisineDuJour(etat).prestige`, +10 et +3 points).
- **Pas encore** : `support` (le guéridon porte un objet) : c'est au modèle.

### Le rôle de chaque meuble (`roles.ts`)

**ÉTEINT par défaut.** `activerRoles(etat)`, à l'ouverture de tout pays, neuf ou ancien (`morceaux.ts`). `simulation.roles` absent : la partie est la même au bit près. Nombres : `donnees/roles.ts`. Rien n'y est moins bon qu'avant : qui n'a rien changé chez lui ne perd rien, dans un pays ancien comme dans un neuf. Une règle de plus doit tenir cette promesse.

- **Ce qui est posé** : `posesDe(etat)`, une lecture gardée tant que les meubles ne changent pas. Seulement ce qui est bâti, hors des maisons louées à une famille.
- **Où chaque rôle s'accroche** : `gens.ts` (sommeil, réveil, table, bain, manteau, étude), `maladies.ts` (bain), `cuisine.ts` (`aiderEnCuisine` : une personne de plus par plan de travail à côté du feu ; `boisSec`), `rangement.ts` (sel), `travaux.ts` et `fours.ts` (`matiereTriee`), `prets.ts` (`piecesALAbri`, `saisissable`), `estime.ts` et `embauche.ts` (beaux meubles), `lignee.ts` (étude des enfants, noces à table). La veillée et le reste : `tenirRoles`, une fois par heure.
- **Manger à table** : `passerATable` garde le repas à sa place et n'y ajoute que le siège (`Activite.siege`), pour le dessin et l'entrain. Personne ne fait de détour de plus de 6 m, ni n'attend une place.
- **Le bain** (`se_laver`) vient de lui-même, le soir, au plus tous les six jours. Sans eau à 40 m, il ne se prend pas ; sans feu, il est froid : moitié moins d'entrain, et jamais en hiver. Il ne brûle pas une bûche de plus.
- **La saisie** : un prêteur prend d'abord la bourse, sauf ce que gardent les cachettes ; puis la garantie ; puis, pour un prêt demandé depuis l'allumage, des marchandises. Jamais de vivres, d'outils, de bois, ni ce qui est dans un coffre.
- **Lire** : `lireManteau`, `lireTresor` ; les phrases du panneau « i » : `direRole` (`src/jeu/interface/meubler/lecture.ts`), écrites d'après les nombres.
- **Peaux et étoffes** : quatre paliers sans cases (`perche_peaux` à `armoire_apparat`) passent aussi par `PALIERS` (`donnees/cases.ts`) et `ameliorerDepot`. Un palier change le type et garde le contenu ; la finition d'avant ne reste que si elle est plus belle.
- **Ateliers de plus** (`fours.ts`) : clous à l'enclume (près d'un foyer), marbre poli au banc de polisseur, tissu avec du fil, tapisserie. Une recette à `meuble` rend un meuble en réserve (`rangerNeuf`), pas une ressource. Aucun ne se lance sans un ordre.
- **Sel** : `selsDe(etat)`, les gisements du rivage. `glaner` + `sel` : trois sacs par gisement, qui reviennent en cinq jours. `croutesDeSel` : le dessin. Au saloir et au tonneau (`SEL`, `plusAuSel`, `saler`) : sans sel, la durée de `SALE`, comme toujours ; avec, une fois et demie. `lireSel(etat, objetId)` : la phrase de la fiche.

**Conseil de rangement** (`reserveConseillee`) : d'abord ce qui est fait pour garder (catégorie `reserve`, ou objet du dehors), puis les rangements et plans de travail. Jamais un ornement ni une table : sans vraie réserve pour cela, il ne conseille rien.

**Halte du marchand** : il cherche sa place jusqu'à 30 m. S'il n'y en a pas pour la charrette, il n'étale que sa toile : `g.halteReduite` au lieu de `g.halte`, même repère, sans charrette ni âne.

## Brancher l'attelage

**ÉTEINT par défaut.** `activerAttelage(etat)`, une fois après `commencer`, à l'ouverture de tout pays, neuf ou déjà commencé : rend l'état lui-même si c'est fait. L'âne et sa charrette sont là aussitôt, près de la caravane, ou près de la maison d'un pays ancien. Tout tient dans `etat.simulation.attelage`. Fichiers : `attelage.ts`, `donnees/attelage.ts`.

### Ce qui se passe tout seul
- **L'âne au bât** aide à ranger et à apporter quand on y gagne 20 % du temps : 3 charges d'homme, deux sortes. Une réserve dans la maison : il s'arrête devant la porte et finit à bras.
- **La charrette ne sort QUE sur ordre du joueur** (décision du créateur, réponse 77). Elle porte 10 charges, **quatre sortes** au plus. Ce qu'on y a chargé y reste, bâché, jusqu'à l'ordre de décharger.
- La charrette ne passe ni dans les bois (sauf sur un chemin), ni à gué, ni dans la neige épaisse, ni par un portail de moins de 2 m. Le bât passe partout où passe quelqu'un, sauf ce qu'on enjambe et les portes de maison.
- Tant que la caravane porte la maison, elle ne sert pas de charrette. Une fois la maison montée, le premier ordre la libère : l'objet `caravane` disparaît, et ce qu'elle gardait au sec reste à terre, sous sa bâche (un stock `baluchon`, `bache-…`, qui s'en va une fois vide).
- L'araire fait, il laboure avec l'âne ou le cheval : trois fois plus vite, et la récolte de ce champ-là est un dixième plus généreuse (`ARAIRE`, si l'araire en a ouvert la moitié).
- Un trajet de 60 m ou plus, le cheval à moins de 15 m : le personnage du joueur monte de lui-même (deux à trois fois plus vite), et descend là où le cheval ne passe plus. À partir de 250 m, il le garde : dans un bois ou à un gué, il le mène à la longe (`Mene.longe`), puis remonte. Quand il s'arrête pour manger, boire ou dormir, le cheval l'attend là (`Personne.cheval`), broute et se repose ; personne ne le ramène avant l'arrivée ou « Arrêter le voyage ». Au retour, il le ramène de même. Resté à plus de 350 m de son piquet, il broute là ; `placerPiquet` envoie alors le personnage le chercher, comme sur un ordre.
- La bête broute à la belle saison ; l'hiver, elle mange le fourrage puis la paille à moins de 12 m de son piquet. Son piquet va de lui-même près du foin et d'un mur, sauf si le joueur l'a choisi. Le soir, on l'y ramène. Mal nourrie ou dehors par grand froid, elle travaille moins ; l'hiver, elle finit par **tomber malade** (environ une semaine sans foin ni abri). Elle ne travaille plus jusqu'au printemps, ou jusqu'à quatre jours de soins : un abri et du foin. Elle ne meurt jamais.

### Moteur
À chaque image : `const g = gens(etat); const a = attelage(etat, g);` (`null` : éteint). Dessine alors la caravane SANS son âne (`ane: false`).
- `a.betes[i]` : `x`, `y`, `angle`, `dessin`, `allure`, `phase`, `monte` ; `creerBete(espece, dessin, { allure, phase, monte, charge: charges, ressource: charge[0]?.ressource })`. `dessin: 'attele'` : ne la dessine pas, la charrette s'en charge. `avec: 'longe'` et `dessin: 'broute'` : `creerBeteAuPiquet(espece, piquet, …)` ; `couche` et `arret` : à `x`, `y`, avec `creerLonge`.
- `a.charrettes` : **toutes** les charrettes, chacune avec son `id` ; `a.charrette` n'en est qu'une (celle qui roule, sinon la première), gardée pour l'écran d'aujourd'hui. Chacune : à `x`, `y`, `angle` ; `creerCharretteAttelee(graine, { bete, charge, plein, braquage, chemin, allure: roule ? 'marche' : 'arret' })`, tel quel. Liste vide, ou `null` : c'est encore la caravane.
- `a.araire` : à `x`, `y`, `angle` (la pointe du soc) ; avec `bete`, `creerAraire(graine, { bete, chemin })` ; sans, `creerAraireAuRepos`.
- Les gens : rien à faire. Poses `mener_bete`, `labourer_araire`, `monter_en_selle` (à rebours pour descendre) et `cavalier`, à la bonne place, au bon angle et à la bonne phase. Le cavalier se peint APRÈS son cheval. Ce que porte la bête n'est plus dans les bras (`objetPorte: null`).

### Interface
- **Bête touchée** (à moins d'un mètre de `x`, `y`) : `nom`, `phrase`, `faim`, `fatigue` (1 au pire), `etat` (1 au mieux), `refus` (pourquoi elle ne travaillera pas). Gestes : `demandesBete(etat, id)`, chacun avec `possible` ou `raison` ; « Le mettre à l'abri » et « Le mener au foin » : `placerPiquet(etat, id, demande.ou)` ; « L'attacher ailleurs » : le joueur touche l'endroit, puis `placerPiquet`.
- **Charrette touchée** : `charge` en clair, `part` (0..1), `refusCharrette`. Trois gestes, par `ordonner(etat, qui, demande, { file })` : « Conduire ici » `{ genre: 'conduire', point }` (il l'y mène et l'y laisse) ; « Charger » `{ genre: 'charger', point }` (les tas à 9 m) ; « Décharger » `{ genre: 'decharger' }` (chaque chose dans sa réserve), avec `vers` (cette réserve) ou `point` (à terre, là). À la suite avec `file: true` : il reste attelé. Dans la file, ces ordres ont `quoi` et sont de genre `travailler` : nomme-les d'après `quoi`.
- **« Laisser les bêtes à leur piquet »** : `reglerAttelage(etat, false)` ; `a.seul` dit ce qu'il en est.
- **Araire** : `fabriquerEquipement(etat, 'araire')` (six bûches, une journée, sans métier) ; `araireEnCours` : part faite.
- **Dans l'étal du marchand** : `a.achats` (`ane` 180 pièces, `cheval` 600, `charrette` 160), chacun avec `prix`, `possible` ou `raison` ; `acheterBete(etat, 'ane' | 'cheval')`, `acheterCharrette(etat)`. Pas de nombre limite : il faut trois mètres de mur sous un toit par bête, et six jours de foin d'avance pour toutes.
- **Plusieurs charrettes** : `charretteId` dans les demandes `conduire`, `charger`, `decharger` ; sans lui, la plus proche, ou une qui est chargée pour décharger.
- **Alertes** : `foin:<id>` (avant l'hiver, pour toutes), `bete:<id>` (faim, froid, « va tomber malade »), `malade:<id>`. Une bête malade : `malade` (0..1, part de la guérison), dessin `couche`.

## Brancher les cultures et la cuisine

**Inactif par défaut.** `activerCultures(etat)`, une fois après `commencer` ; va aux pays déjà créés ; `culturesActives(etat)`. Un seul réglage pour les cultures, la cuisine, l'arrosage et la conservation. Tout tient dans `etat.simulation.cuisine`. Fichiers : `cultures.ts`, `cuisine.ts`, `eau.ts`, `garde-manger.ts`, `rangement.ts`, `cuisine-etat.ts` (types, relecture) ; réglages `donnees/cultures.ts`, `cuisine.ts`, `eau.ts`, `rangement.ts`.

### (a) Interface

- **Choisir une culture** : `cultures(etat)`, déjà dans l'ordre du plus simple au plus savant : `nom`, `phrase`, `quand`, `donne`, `nourrit` (jours pour 10 m²), `conseillee`, `maintenant`, `attente` (jours). Avec `plusTard`, montre la carte en grisé doux, « Plus tard, à plusieurs », et cette phrase dessous ; elle reste choisissable. Avec `refus`, elle ne l'est pas (lin sans tisserand).
- **Choisir à chaque champ** : le menu s'ouvre à chaque tracé, `derniereCulture(etat)` déjà en valeur (la dernière choisie ; au tout premier champ, la plus facile). `cultures(etat)[i].derniere` la marque aussi. `cultureConseillee(etat)` (`{ culture, phrase }`) n'est plus qu'une étiquette « Conseillé ». `trierChamp`, `creerChamp`, `changerCulture` acceptent les onze.
- **Changer à tout moment** : `perteSiChange(etat, parcelleId)` d'abord. Si `question`, montre `phrase` (« Tes raves ne sont pas mûres : tu perdrais environ 14 paniers de légumes, et le travail déjà fait. ») et demande ; sinon passe tout de suite. Puis `changerCulture(etat, parcelleId, culture)`. Un champ mûr se récolte d'abord : `champs(etat)[i].ensuite` dit ce qui viendra. Rechoisir la culture en place y renonce.
- **Champ touché** : `champs(etat)` a en plus `espece` (la vraie culture), `nom`, `soif` (0..1) et `arrose`. `culture` reste `ble` ou `legumes`, pour les écrans qui ne connaissent qu'eux.
- **Arroser** : `ordonner(etat, qui, { genre: 'arroser', parcelleId })`. À ne montrer que si `secheresse(etat)?.enCours`. Refus en une phrase.
- **Cuisiner** : `ordonner(etat, qui, { genre: 'cuisiner', recette?, tous? })`. « Faire à manger pour tous » : `{ genre: 'cuisiner', tous: true }`, le jeu choisit le menu ; `cuisineDuJour(etat).menu` le dit d'avance, ou `raison`.
- **Recettes** : `recettes(etat, qui?, tous?)` : `possible` ou `raison`, `ingredients` et `feu` en clair, `heures`, `atouts` (« Ouvrage +4 % »), `plusTard`.
- **Imposer un plat** : `imposerPlat(etat, recette | null)`, jusqu'à nouvel ordre. `cuisineDuJour(etat).impose` : le plat, et `raison` s'il manque de quoi (il fait autre chose en attendant).
- **Personne** : `repasDe(etat, id)` : `nom`, `palier` 1 à 5, `atouts` et `reste` (heures), vides quand c'est passé.
- **Cuisinier** : `nommerCuisinier(etat, id, oui?)`, pour quelqu'un à sa solde. `cuisineDuJour(etat).cuisiniers` : `habilete`, `palierMax`.
- **Alerte** `secheresse`, avec `ou`.

### (b) Moteur et dessin

- Dessine un champ d'après `espece`. `soif` : il jaunit ; `arrose` : terre foncée, humide.
- Poses : `cuisiner` au feu (le feu flambe), `puiser` quand il arrose. Il verse avec `arroser` ; sur le trajet, `objetPorte` vaut `seau_vide` vers la rive, `seau` au retour.
- `cuisineDuJour(etat).plats` : un plat prêt, `objetId` du feu, `rations`. À dessiner : une marmite fumante posée sur ce meuble. `enCours` : ce qui mijote, `avancement`.
- Le métier affiché par `gens` devient « Cuisinier » ; sa tenue reste celle de sa vocation.

### (c) Page Royaume

`cuisineDuJour(etat)` : menu, plats, cuisiniers, `gardeManger` (combien de raves, de choux, de seigle…) et `prestige` (part des gens qui sortent d'une table riche).

### Règles

- **Onze cultures.** Faciles : raves (8 jours, printemps à automne), pois (9), choux (11), légumes (10). À plusieurs : oignons (13), herbes (9), seigle (16), blé (18), avoine (14, avec du fourrage), orge (15). Avec un tisserand : lin (14, du tissu). Choux, raves et seigle tiennent un ou deux jours de gel de plus. Oiseaux : ni oignons ni herbes. Alterner rend un vingtième de plus que resemer la même chose, un dixième après des pois (`ALTERNANCE`, `champs(etat)[i].alterne`) ; rien n'y oblige.
- **Réserves.** Raves, choux, pois, oignons et herbes comptent en `legumes` ; seigle, orge et avoine en `ble`. Il n'y a donc pas de ressource nouvelle : marchand et comptes ne changent pas. `garde-manger.ts` retient la part de chacune.
- **Cinq paliers**, `PALIERS` : (1) cru ; (2) soupe, bouillie, pain noir : froid −25 %, 4 h ; (3) pain blanc, potée, poisson, fromage : ouvrage +4 %, 6 h ; (4) tourte, rôti, ragoût : ouvrage +6 %, fatigue −20 %, guérison +50 %, 10 h ; (5) festin, gâteau : ouvrage +8 %, entrain +12 %, 12 h. Le meilleur repas encore dans le ventre garde ses atouts.
- **Sans cuisinier**, chacun mange comme avant et le jeu nomme son repas : palier 1 ou 2, 3 avec un four. Le joueur peut cuisiner : presque deux fois plus lentement, mêmes rations.
- **Le cuisinier** fait à manger de lui-même entre 5 h et 19 h dès qu'il reste moins d'une demi-ration par bouche : le meilleur plat possible, en variant. Il tire 20 à 36 % de rations de plus. Palier 3 au début, 4 à 0,7 d'habileté (environ treize plats), 5 à 0,95 (trente).
- Le feu est vide mais il y a du bois à moins de 40 m : le cuisinier va d'abord en chercher une brassée. Refus seulement s'il n'y en a ni au feu, ni autour.
- Un plat attend 36 heures près du feu. Les ingrédients sont pris dans les réserves à moins de 40 m du feu, à la fin de la cuisson.
- **Qui fait quoi seul** : ses ouvriers arrosent, rangent, fument et sèchent d'eux-mêmes. Le personnage du joueur, non : sur ordre seulement, mais il sème, moissonne et rentre le bois et la pierre comme avant. `declarerCommun(etat, objetId, oui?)` et `estCommun` retiennent les lieux publics : sans effet avant les familles.
- **Seul**, le conseil, les alertes et le menu vont toujours au plus facile. À plusieurs, avec vingt jours de vivres, le conseil passe au seigle et au blé.

### L'eau

- `secheresse(etat)` : `null` si rien n'est en vue ; sinon `enCours`, `dans` (jours), `reste` (jours), `champs` qui ont soif (`eau` : peut-on les arroser) et `phrase`. Annoncée deux jours avant.
- Trois étés sur quatre, 3 à 5 jours ; rarement au printemps et en automne ; jamais au premier printemps, 2 ou 3 jours la première année. Toujours la même pour un pays donné (`periodesSeches`).
- Une plante ordinaire a tout à fait soif en deux jours et demi et pousse alors 60 % moins vite. Négligée plus longtemps, elle perd 5 % de récolte par jour, jamais plus de 40 % en tout. Pois et seigle résistent, choux et lin souffrent plus. À moins de 15 m d'une rivière, d'un lac ou d'un canal creusé (`eauLaPlusProche`), on ne souffre que d'un tiers.
- Arroser : au puits, à la fontaine ou à la rive, 80 m au plus ; une charge de seaux pour 50 m², un champ arrosé tient deux jours. Le joueur n'arrose que sur ordre ; ses gens y pensent d'eux-mêmes.
- La vigne n'est pas une culture : elle se plante en rangs (« La vigne et le vin »). Plus tard : verger, rigoles, citernes.

**Par les chemins** (`PREFERE`, `chemin.ts`) : TOUT trajet, gens, bêtes, familles, visiteurs, personnage envoyé au doigt, préfère les sols peints et les sentiers, et l'on fait le tour des champs, au prix d'un détour raisonnable (un mètre d'herbe compte 1,35, un mètre de champ 2,2 : `PREFERE`, le seul réglage). L'allure ne change pas. Qui a faim, soif, froid, ou doit s'abriter coupe au plus court (`Facons.presse`, la seule exception) ; ni chemin ni champ alentour : le trajet le plus rapide, comme avant.

**Où s'arrête une bête** (`placeDeBete`, `PLACE`, `suivre`, `attelage.ts`) : jamais sur un tas, un objet, un champ, dans une maison ou un chantier, ni devant une porte. Toujours hors de la cour (décision du créateur) : là où va son meneur, pas de sol libre, ou trois choses et plus à moins de 2,5 m (`encombre`) ; la bête (la charrette avec elle) attend à l'entrée, sur le dernier sol libre de son trajet, aussi loin que ce soit ; il finit à pied, et les voyages de plus à bras se paient en temps (`aBras`). Ce qui est libre au milieu d'une cour ne compte pas : il faut pouvoir, de là, gagner le large (`degage`, `PLACE.large`) sans rien traverser d'encombré, ni clôture ni porte ; des réserves espacées de quatre mètres ne font donc pas une cour. Exception (décision du créateur) : une cour FERMÉE (`cloture` : soixante mètres de côté au plus, et l'on n'en sort que par un portail, une porte, un pont ou un gué) ; elle y entre avec lui, jusqu'au sol libre le plus proche du but, et repart avec lui. S'il repasse à côté d'elle en sortant, elle l'attend sans bouger. Elle ne cherche pas de place ailleurs. Il revient la prendre avant de repartir (`aReprendre`). Une clôture ou l'eau entre eux : elle passe par où il est passé, jamais tout droit. Lâchée au mauvais endroit, ou si l’on pose un tas sur elle, elle marche dès la minute suivante jusqu'au sol libre le plus proche où elle peut aller d'elle-même (`va`, `solLibre`). En marche, elle suit, tas compris, comme les gens. Jamais de saut : attelée, elle marche jusqu'aux brancards ou devant l'araire pendant qu'on la harnache (`placeAttelee`). L'araire ne s'arrête pas avant : le laboureur en tient les mancherons.

## Les sentiers dans l'herbe

`activerSentiers(etat)`, éteint par défaut. Seuls les gens tracent (ni bête, ni charrette, ni qui les mène, ni le marchand), sur l'herbe à nu de la plaine et des coteaux.
- On compte les passages par case de 1 m, le jour (`jour`) ; à 3 h, une seule fois, ils passent dans `cases`, qui perdent 7 % par nuit. Seuils : 6, 20, 45 passages ; 50 au plus. Délaissé, un sentier se referme en 30 jours au plus.
- Marche : 0,97, 0,92, 0,85 fois l'herbe. La grille ne se refait que la nuit, et seulement les carrés où un état a changé.
- Une maison bâtie sur un sentier le couvre aussitôt : `sentiersHerbe` ne rend rien sous une maison (sauf seulement tracée), ni à travers un mur ou une clôture, hors portes et portails ; un vieux bout qui fonçait dans un mur se perd avant. Seul le dessin change : `cases` attend la nuit, et la marche ignorait déjà ces cases.
- Moteur : `sentiersHerbe(etat)` rend des lignes prêtes à peindre (`{ graine, chemin, passages, joints }`, le même objet jusqu'à la nuit suivante) et `herbeANu(etat)` dit où l'herbe est à nu. Le moteur convertit les passages lui-même (`foulureDe`).

## Impôts, estime, réputation, lieux communs

Les règles pures : `impots.ts` (`leverImpots`, `joursAvantDeMenager`, `avancerColere`, `preavis`), `estime.ts` (`avancerEstime`, `marquerDepart`, `avancerReputation`, `attraitsDe`), `communs.ts` (`tracerZone`, `lieuxCommuns`, `deService`, `avancerCommun`). Réglages dans `donnees/`. Les familles les appellent par `village.ts` : voir « Ce que vivent les familles installées ».

## Ranger les récoltes et les plats

Même réglage, `activerCultures`. À ne pas confondre avec `ranges` (`mobilier.ts`), où l'on range les MEUBLES eux-mêmes : les deux s'entendent, un meuble qu'on range pose à terre ce qu'il gardait.

**Interface et page Royaume.**
- `reserves(etat)` : la page Réserves, lieu par lieu (« Chez toi », « Dehors ») ; dans chacun, chaque meuble ou tas : `nom`, `ou`, `occupe`, `capacite`, `contenu` (`nom`, `quantite`, `garde` : « 2 ans », `parJour` : ce qui s'en perd).
- `reserveDe(etat, objetId)` : un meuble touché. `ouEstRangee(etat, ressource)` : où elle est, la plus grosse part d'abord.
- `seGate(etat)` : ce qui se perd, avec `phrase` et `conseil` (meuble à faire, ou `deja` posé). Alerte `ranger`, toujours `info`.
- **Tout ranger**, d'un toucher : `ordonner(etat, ID_JOUEUR, { genre: 'ranger' })`. Il vide les tas l'un après l'autre, le plus proche d'abord. À mettre sur l'alerte `tout_ranger` (`info`, avec `ou`), qui paraît quand il est seul et que des vivres s'abîment par terre, et sur la page Réserves.
- **De lui-même** : quand le personnage du joueur n'a plus RIEN d'autre à faire (`rangerAuRepos`, `ramassage.ts`, dernier choix de `prochainTravail`), il range ce qui traîne, sans qu'aucune quantité soit réglée : les vivres d'abord, puis ce qui craint la pluie, puis le reste, au plus près, à 250 m au plus, et jamais ce qui est promis (`partLibre`), ni le tas où mangent des bêtes (`tasDesBetes`). Il fait une tournée, comme un transporteur. Réglage `simulation.rangeSeul` : `false` l'éteint, absent l'allume ; commande `reglerRangementAuto(etat, actif)`, la case à cocher de « Ce que je fais ». Avant ses autres travaux, il ne rentre que les œufs (et les vivres quand les cultures sont éteintes) : `rangeEnPassant`, `travaux.ts`.
- **Fumoir et séchoir touchés** : `fournee(etat, objetId)` : `nom` (« Fumer », « Pendre les herbes »), `possible` ou `raison`, `lot`, `heures`, `avancement`. Puis `ordonner(etat, qui, { genre: 'conserver', objetId })`.
- `tableRangement()` : quoi se range où, contenance et durée, cultures comprises. `MEUBLES_A_AJOUTER` : ce qui manquerait au catalogue (vide aujourd'hui). Le tonneau vaut un saloir pour la viande et le poisson ; le panier se pose aussi dehors.

**Moteur et dessin.** `plein` (0..1, par huitièmes) et `principale` (la denrée à montrer), dans `reserveDe`. Les réserves du dehors savent déjà le dessiner ; il reste à le faire pour les meubles d'intérieur (sacs, jarre, caisse, huche, saloir, garde-manger, casier, maie, cellier, armoire).

**Règles.**
- Le sac et la caravane du départ gardent tout au sec sans rien perdre, sauf le poisson, la viande et le lait frais : au début, il n'y a rien à fabriquer.
- Ailleurs, chaque jour prend sa part, selon l'endroit : dehors par terre, en tas sous un toit, dans un bon meuble, au frais dans un cellier. « Se garde 24 jours » : il s'en perd un vingt-quatrième par jour. Durées : `RANGEMENT`. Pois, oignons, herbes et raves tiennent mieux que l'ordinaire, les choux et l'avoine moins (`TENUE`). Au saloir, la viande et le poisson se gardent un à deux ans, et moitié plus avec du sel.
- On range au plus proche, en préférant un peu le meuble où cela se garde mieux. Les meubles qui n'étaient que du décor (`RANGEMENTS_NEUFS`) passent après ceux où la denrée tient plus longtemps (`detourne`). Ce qui ne tient pas reste en tas. Les ouvriers le font seuls ; le joueur, sur ordre. Ce qu'il a dans les bras, il le range toujours lui-même.
- Fumer (`FOURNEES`) : six unités, une heure et demie, une bûche ; le poisson devient du poisson fumé, la viande y pend un an. Séchoir : les herbes seulement, deux ans et plus ; personne n'en fait son repas. Crochets : viande un mois, poisson fumé deux ans. La cave voûtée vaut un cellier. On prend ce qu'il faut à moins de 40 m.
- Un plat tient 72 heures s'il y a un garde-manger ou un cellier à moins de 10 m du feu.
- Une même réserve mêle plusieurs denrées dans une seule contenance : c'est la fiche du meuble qui le veut.


## Le premier lot du chapitre 4 est allumé

- `peupler` et `allumer` (`src/jeu/interface/morceaux.ts`) l'ajoutent à tout pays, neuf ou ancien : étages, fours, soif, métiers, sentiers, niveaux. `activerLegendes` reste éteint.
- Pour un essai sur le pays d'avant : `peupler(etat, false)`, `allumer(etat, tout, false)`. À l'adresse : `#eteins=soif,etages`.
- `Demande` `{ genre: 'reprendre', cle }` : redonne un travail `d:soif/…`, `d:etage/…` ou `d:four/…` déjà demandé, pour changer l'ordre d'une file.
- Au fond de la mine, on boit à son outre ; sans outre, on remonte à l'eau, puis on redescend à son filon. Aucune règle de plus : `ouBoire` et `rejoindre` y suffisent.
- `donnees/niveaux-objets.ts` : `attend` met une chose de côté (le trône, jusqu'au chapitre 7). Elle n'est jamais offerte ; qui l'a la garde.

## Corrections de la v3.042 (ce que l'écran lit)

- **Alerte en court** : `Alerte.court?: { titre, etat }`, les deux lignes du haut de la carte (« Pas de feu », « Hiver dans 2 jours »), sur chaque alerte qui peut être `grave`. Une nouvelle alerte grave doit avoir les siennes ; sans elles, l'écran montre `phrase` en entier. Chaque cas a son essai (`alertes-courtes.test.ts`).
- **Alerte avec un meuble à poser** : `Alerte.poser?: { type, nom, maisonId? }`, sur `feu`, `cuire` et `sante:<id>` (froid, sans feu). Bouton `nom` (« Poser un foyer ») : prendre le meuble `type` en main, vue sur `ou`. Absent dès qu'un foyer est posé, même pas encore bâti. `feu` paraît dès le toit posé (`info`), puis `attention` vingt jours avant l'hiver et `grave` douze jours avant.
- **Santé basse** : `sante:<id>` reste (`attention`) tant que la santé est sous la moitié, même quand plus rien n'affaiblit.
- **Charger la charrette** : `{ genre: 'charger', point }` accepte un tas, le sac du départ ou une réserve touchée, même dans la maison (la charrette attend devant la porte). Du sac, les vivres et les graines restent au sec tant qu'il y a autre chose. Refus : `raison`, prête à afficher.
- **Petit feu de toit** : la maisonnée et les voisins à moins de `FEU_DE_TOIT.appel` mètres se lèvent et accourent (`feuDeToit(etat).gens`). `phrase` dit s'ils accourent ou s'ils l'éteignent déjà ; leur pose est `arroser`.
- **À qui est chaque lit** (`lits.ts`, choix du créateur dans `maquettes-lits/DECISIONS-LITS.md`) : `Personne.lit`, celui où il a dormi ; `Personne.litReserve`, facultatif, celui que le joueur lui a donné par `donnerLeLit` (null : au premier venu), fini ou en chantier, gardé même vide. Pour l'écran : `aQuiEstLeLit`, `sonLit`, `litADonner`. Un ouvrier laisse un lit libre au personnage du joueur tant qu'il n'en a pas (`litPourLeJoueur`) ; le lit où il dort déjà reste le sien. Par grand froid, c'est un lit au chaud qu'il lui laisse. Couché ailleurs pour la nuit, on n'en bloque pas deux (`litsPris`), et le lit donné reste le sien (`couchePourLaNuit`). Une maison dont un lit est donné n'est pas vide (`raisonOccupee`).
- **Lit en chantier** : autant de lits qu'il en manque (`litsAttendus`) passent devant l'ordinaire, matériaux et planches compris (`URGENCE_LIT_EN_COURS`), mais derrière un champ qui presse. Au coucher, qui n'a pas de lit finit le sien s'il en reste pour une heure au plus, sauf si le sommeil le tient (`FINIR_SON_LIT`, `litAFinir`), si son âge le lui interdit, ou s'il attend tes ordres (« Prendre le travail qui attend » décoché).
- **Lit prêt à poser** : quand quelqu'un dort par terre, il passe avant les champs, après la maison à monter et le feu qui presse.

## L'élevage (chapitre 5, lots 1 et 2)

Réglage `simulation.elevage`, posé par `peupler` / `activerElevage`. Tant qu'il n'y a ni enclos ni pré, rien ne change dans le pays : aucun tirage, aucun travail, aucune alerte. À l'adresse : `#eteins=elevage`.

- **Rien n'est gardé bête par bête.** `elevage.enclos[]` porte des nombres : `troupes` (`espece`, `adultes`, `petits`, `faim`, `etat`), `attente` (œufs et plumes à ramasser), `gardes`, `surplus`, `depart`. Le troupeau vit UNE fois par heure (`tenirElevage`), enclos par enclos.
- **Lire** : `lireElevage(etat)` rend `{ enclos, pres, offres }`, tout déjà compté et dit. `enclosA(etat, point)`, `candidatEnclos(etat, point)` (« En faire un enclos », ou la raison : pas de portail, trop petit, trop grand, clôture qui ne se referme pas ; null en pleine herbe), `regionEnclos(etat, enclos)` : les cases et le contour.
- **Commander** : `creerEnclos`, `retirerEnclos`, `reglerEnclos` (`tousLesJours`, `garder: { vache: 3, cochon: null }`, `surplus: 'eleveur' | 'naissances'`), `garderBetes`, `acheterVolaille`, `vendreVolaille`, `creerPre`, `supprimerPre`, `prioriserPre`.
- **Combien en garder** : par SORTE (`gardes`), en grandes bêtes ; les petits ne comptent qu'une fois grands. Partent d'abord les jeunes mâles nés ici (`Troupe.males`, qui n'existe que pour les troupeaux), puis les plus vieilles ; jamais la dernière femelle ni le dernier mâle (`COUPLE`), ni une mère qui allaite, ni une mère pleine (du 3e jour de l'hiver aux naissances). Tout est dans `partantes`.
- **Rien ne part sans être annoncé la veille** : `depart: { jour, quoi: 'vente' | 'marmite', betes }`, écrit entre 8 h et 20 h le jour d'avant (`departDeDemain`), dit par l'alerte `betes_depart:<jour>:<enclos>` et par `vue.depart`. Le jour venu, il ne part jamais plus que ce qui était annoncé. `garderBetes(etat, enclosId)` l'efface, et l'on garde désormais autant de bêtes qu'il y en a. Un nouveau réglage l'efface aussi : il se redira.
- **Ancienne sauvegarde** : `garder` (un nombre pour l'enclos entier) passe à chaque sorte, jamais sous le nombre de grandes bêtes présentes (`elevage-etat.ts`).
- **À l'image**, 120 bêtes de troupeau et 70 volailles au plus par enclos (`MONTREES`) : chacune cherche sa place parmi les autres, le coût monte au carré. La fiche le dit au-delà ; les règles les comptent toutes.
- **Travaux** : `d:elevage/soin/<enclos>`, `d:elevage/mangeoire/<objet>`, `d:elevage/pre/<pré>` ; ils passent par `ordonner` et la file comme les autres. L'éleveur y va de lui-même ; le personnage du joueur, sur demande ou « chaque jour ».
- **Nombres** : tous dans `donnees/elevage.ts`.
- **L'étable n'est pas un objet** : c'est une pièce couverte où l'on a posé un `ratelier_foin` (un meuble), et dont un mur est à moins d'un mètre de l'enclos. `etablesDe(etat, enclosId)` (`clos.ts`) les donne, avec leurs mètres carrés ; gardé tant que rien n'est bâti. `vue.etable`, `vue.betail`, `vue.betailDehors` comptent les places. Bâtie sur le repère de l'enclos, elle le pousse dehors (`deplacerRepere`).
- **Entrer** : `vue.acces` est faux quand plus aucun portail ni aucune maison traversante n'y mène ; l'alerte `enclos_sans_portail` le dit.
- **La mangeoire** : le rangement n'y met ni paille ni foin si aucune bête de l'enclos n'en mange, et garde la place du grain s'il y a des poules (`placeGardee`).
- **Travaux des troupeaux** : `d:elevage/tonte/<enclos>` (une demi-heure par mouton, la laine tombe bête par bête), `d:elevage/boucherie/<enclos>` (la file `abattre`, une bête à la fois), `d:elevage/fumier/<champ>` (`parcelle.fumer` : le joueur le veut ; `fume` : c'est fait, +15 % à la moisson suivante). La traite est dans les soins de chaque jour. L'éleveur fait tout ; le berger va deux fois plus vite là où moutons et chèvres font le plus gros des soins (`ouvragesElevage`), le boucher tire un tiers de viande en plus.
- **Commander, en plus** : `menerBoucher(etat, enclosId, espece, ±1)`, `fumerChamp(etat, parcelleId, oui)`, `acheterVolaille(etat, espece, nombre, enclosId?, petit?)` pour toutes les bêtes ; `reglerEnclos` accepte aussi `surplus: 'cuisine'`.
- **Une partie sans troupeau ne change pas** : `ratelier_foin` est exclu des meubles du marchand (`MOBILIER.ailleurs`), sans quoi ses tirages bougeraient. Le fumier ne se compte que pour les troupeaux.
- **Aucune bête ne meurt de négligence** : la faim et le froid font tomber `etat`, puis elle ne donne plus rien, puis elle est malade ; bien soignée, elle guérit. Seul le renard prend une volaille mal gardée, annoncé deux jours avant. La clôture ouverte, toutes les bêtes mangent encore à la mangeoire, au tas ou à la meule qui les servaient (`auDela`), et l'on garnit toujours mangeoire et râtelier (`enclosQuiA`).
- **À l'écran** : `src/jeu/moteur/basse-cour.ts` promène les volailles et les troupeaux ; `troupeau.ts` dit qui est tondu, où chacune se couche à l'étable, et laquelle est en main. Dans `animaux.ts`, les troupeaux ont leurs deux bandes (`BANDES`), dont les cases rétrécissent quand on en voit beaucoup. Ce sont des images : elles ne décident de rien, et on ne les tient que dans les enclos que l'on voit. Le pré se peint par carreaux de 8 m (`src/rendu/elevage/pre.ts`), comme un champ.
- **Format 6** : `familles`, `lignee`, `prets`, `chasse`, `meteo` et `Personne.vie` se relisent chacun dans leur fichier.
- **Ce qui quitte l'étal** (`quittees`, `commerce.ts`) : laine, lait, suif et plumes, dès qu'on en a récolté une unité ET tant qu'on a assez de bêtes (`PRODUITES_ICI`) pour en donner en un an autant que le marchand en apporte à la fois à ce niveau : trois moutons jusqu'au niveau 14, six ensuite ; dix oies au niveau 11. Le suif se compte sur les naissances de l'année. Vendues ou perdues, la matière revient au passage suivant. Une poule ne compte pas pour les plumes. La cire suit la même règle (`cireParAn`, `ruches.ts`).

## Les ateliers de l'élevage (chapitre 5, lot 3)

Quatre ateliers, dans les mêmes tables que les fours (`ATELIERS` et `RECETTES_FOUR`, `donnees/fours.ts`), et les ruches. Ils marchent dès que `simulation.fours` est là. À l'adresse : `#eteins=ateliers` les ôte de Construire. Un pays qui n'en a pas ne change pas : aucun travail, aucun tirage, aucun champ écrit.

| Atelier | Où | Entre | Ouvrage, attente | Sort, avec le métier / sans | Métier |
|---|---|---|---|---|---|
| `cuve_tanneur` (dehors) | puits ou rive à 40 m, à 12 m des toits | 4 peaux, 2 bois | 5 h, 4 jours, 2 visites | 4 cuirs / 3 | tanneur |
| `rouet` (meuble) | pièce couverte | 8 laines | 6 h | 10 fils / 8 | fileuse |
| `egouttoir` (meuble) | pièce couverte | 6 laits | 3 h, 2 jours, 1 visite | 2 fromages / 1,6 | fromager, éleveur |
| `moule_chandelles` (meuble) | pièce couverte, un feu à 8 m | 4 suifs ou 2 cires, 1 laine | 1,5 h | 8 bougies / 6 | cirier |

- **Lire et commander** : comme un four. `lireFours(etat)` donne en plus, pour eux, `mots` (ce qu'il faut écrire à la place de « au feu »), `seul` (`oui`, `attend`, `non`) et `metier`. `reglerAtelier(etat, objetId, seul)` : le laisser marcher tout seul, ou non (`fours.arretes`). Un meuble ou un objet du dehors : `objetId` sert pour les deux.
- **Sans un ordre** (`allerSeuls`) : chaque heure du jour, un atelier libre, un ouvrier à la solde qui a le métier pour vocation, et de quoi faire un tour entier : le tour commence. On n'entame jamais ce qu'un chantier attend, ni la réserve `SEULS.garde` (8 laines, 2 peaux, 1 suif, 12 bois), ni ce qui est mis de côté pour un ouvrage de n'importe quel atelier. On ne décide jamais sur une matière qu'on n'a pas le droit de prendre : `COMPTE` (`tests/simulation/cote.test.ts`) tient la liste de tous ceux qui comptent les réserves. La cire ne part jamais en bougies sans un ordre (`surOrdre`). Le moment où la main compte est réservé à qui a le métier (`reserve`), sauf ordre du joueur.
- **Le lait du fromager** : un fromager à la solde commence dès un demi-seau (`SEULS.lait`) et remplit l'égouttoir à mesure. Ce qu'il lui manque pour ce tour est mis de côté (`laitDeCote`) : à table et pour la route, on ne boit que le reste (`partDuLait`, `gens.ts`, `voyage.ts`), sauf à bout de faim. Pendant que le fromage s'égoutte, rien n'est réservé. Sans fromager, même avec un éleveur, rien ne change. S'il manque du lait, la fiche le dit (`fournee.raison`, ou `attend` quand l'atelier est vide) ; ce n'est pas une alerte (`attendSonLait`).
- **`cuisson: 0`** : rien n'attend ; l'ouvrage fini donne aussitôt son produit, sans passer par `cuire` ni `prete`. `pas` : le fromage se compte au dixième.
- **Les ruches** (`ruches.ts`) : du dixième jour de l'été à la fin de l'automne, une fois l'an, s'il y a des fleurs posées à moins de 30 m et si elles sont là depuis 12 jours. `elevage.ruches` : `{ id, depuis, annee?, fait? }`, absent sans ruche. Travail : `d:elevage/ruche/<objet>`. Lire : `lireRuche(etat, objetId)`. Petite ruche : 1 cire et 2 miels (0,7 et 1,5 sans apiculteur) ; rucher : 4 et 8 (3 et 6).
- **Dessin** : `src/rendu/mobilier/tannerie.ts` (l'état arrive par `atelier`, comme un four) et `src/rendu/meubles/laine-lait.ts` (`stock.etape` 0 à 3, `stock.part`), posés par `src/jeu/moteur/recolte.ts`.

### Les ateliers du village (lot A6)

Mêmes tables, mêmes règles, mêmes commandes. Les quantités sont exactement celles des recettes qui fixent les prix (`TRANSFORMATIONS`).

| Atelier | Où | Entre | Ouvrage, attente | Sort, avec le métier / sans | Métier |
|---|---|---|---|---|---|
| `meule_bras` (meuble) | pièce couverte | 4 gerbes | 3 h | 1 sac / 1 | meunier |
| `moulin_eau` (dehors) | la roue (côté droit) dans l'eau, non gelée (`roue`) | 16 gerbes | 2 h, 20 h, 1 visite | 4 sacs / 3 | meunier |
| `moulin_vent` (dehors) | aucun arbre à 15 m (`vent`) | 16 gerbes | 2 h, 20 h, 1 visite | 4 sacs / 3 | meunier |
| `four_banal` (dehors) | à 2 m des toits | 2 sacs, 2 bois | 7 h, 8 h, 1 visite | 20 miches / 16 | boulanger |
| `cuve_biere` (meuble) | pièce couverte | 12 gerbes, 4 bois | 20 h, 4 jours, 1 visite | 8 tonnelets / 6 | brasseur |
| `metier_tisser` (meuble) | pièce couverte | 4 laines ou 4 lins | 10 h | 4 coupons / 3 | tisserand |
| `four_potier` (dehors) | à 4 m des toits | 8 argiles, 4 bois | 20 h, 1 jour, 2 visites | 16 pots / 12 | potier |
| `pressoir` (dehors) | partout | 16 paniers de raisin | 20 h, 4 jours, 2 visites | 8 tonnelets / 6 | vigneron |
| le même, à côté | | 1 tonnelet de vin, 4 bouteilles | 1,5 h | 4 bouteilles de vin / 3 | vigneron |

`recette.garde` : ce qu'un homme du métier laisse de plus que `SEULS.garde` avant de s'y mettre sans un ordre (60 gerbes pour la bière). `aFiler` (`champs.ts`) : un métier à tisser bâti, et le lin se moissonne en `lin`, un tiers de plus. Dessins : `src/rendu/mobilier/village.ts` et `src/rendu/meubles/pain-toile.ts` ; ce qui bouge est dans la couche `exterieurHaut`, qui boucle.

### Le verre (chapitre 6)

| Atelier | Où | Entre | Ouvrage, attente | Sort, avec le métier / sans | Métier |
|---|---|---|---|---|---|
| `four_verrier` (dehors) | à 4 m des toits | 9 sables, chaleur 12 (6 charbons de la mine, ou 12 de bois) | 15 h, 1 jour, 2 visites | 6 plaques / 4 | verrier |
| le même | | 6 sables, chaleur 8 | 10 h, 1 jour, 2 visites | 16 bouteilles / 12 | verrier |

- **Sans un ordre**, c'est le premier atelier `seul` qui brûle du charbon : `allerSeuls` vérifie qu'il y est en entier (`chaleurLibre`), une fois servis les chantiers, les autres fournées et ce que le joueur garde. Le verre passe d'abord ; les bouteilles laissent toujours neuf seaux de sable (`garde`).
- **Le marchand continue d'apporter du verre** (`COFFRE_ATTENDU`), comme le marbre poli : une partie qui l'attendait de lui n'y perd rien, et la rotation de sa charrette ne change pas. `bouteilles` se vendent, ou se remplissent de vin au pressoir (`vin_bouteille`).
- **Les vitres** (`VITRES`, `donnees/roles.ts` ; `vitresDe`, `roles.ts`) : est vitrée une fenêtre dont le modèle demande du verre (croisillons, losanges, saillie, vitrail), une fois bâtie ET si son devis en a vraiment pris. Restent ordinaires : celles que le début d'une partie a données (`BatiMaison.offerts`) et celles d'avant les modèles (sans `style`). On vitre une fenêtre en lui choisissant un de ces modèles : le chantier prend le verre, l'ancienne tient jusque-là. `lireVitres` : combien, pour la fiche de la maison. Selon la part des fenêtres vitrées de la maison : le froid entre un quart moins vite sans feu, le feu réchauffe un dixième de mieux, et l'on gagne un peu d'entrain au réveil. Une maison TOUTE vitrée donne 0,02 point d'estime par jour, 0,1 au plus en tout. Volets et toile cirée ne changent pas. Seulement avec `simulation.roles`.
- **Dessin** : `src/rendu/mobilier/verrerie.ts`.

### Les serres (chapitre 6)

| Atelier | Entre | Ouvrage, attente | Sort, avec un jardinier / sans |
|---|---|---|---|
| `petite_serre` : légumes | 4 graines | 20 h, 12 jours, 4 visites | 8 paniers / 6 |
| `petite_serre` : légumes, chauffée | 4 graines, chaleur 4 (2 charbons de la mine) | 20 h, 8 jours, 4 visites | 8 paniers / 6 |
| `petite_serre` : herbes | 3 graines | 10 h, 12 jours, 4 visites | 4 paniers / 3 |
| `grande_serre` | trois fois plus | deux fois et demie l'ouvrage, même attente | trois fois plus |

- **En toute saison** : une culture sous serre est une fournée (`sousSerre`, `donnees/fours.ts`), pas une parcelle. Ni gel, ni gelée, ni oiseaux, ni sécheresse, ni paille à étendre. Chauffer n'est jamais obligatoire : cela va plus vite.
- **Jamais sans un ordre**, comme à l'enclume : les serres étaient là pour le décor, et une ancienne partie ne doit pas y perdre ses graines ni son charbon. « Garder des légumes de serre » dans un entrepôt vaut un ordre ; la production automatique ne prend que la recette sans feu.
- **Les herbes** (`RecetteFour.culture`) sortent en `legumes`, et le garde-manger les reconnaît (`entrer`, au moment où elles touchent terre). `surOrdre` : « garder des légumes » n'en fait pas pousser.
- **À table**, `legumes_serre` compte comme un légume pour le cuisinier, avant les autres : il se gâte plus vite (`rassembler`, `cuisine.ts`).
- **Équilibre** : pour le verre et les serres, l'essai compte aussi les journées de travail (`fours.test.ts`). Matière et travail payés, aucune de ces recettes ne rend plus de 1,45 fois sa mise, le plafond de la meule à tuiles.
- **Dessin** : `serres.ts` lit `atelier`, `avance` et `contenu` (`feu` : chauffée, elle luit la nuit). Vide ou pas encore semée, la terre nue ; puis de jeunes pousses, et des plantes fournies. Toute serre d'un pays suit ces états, même posée pour le décor dans une ancienne partie (décision du créateur) ; sa verrière n'est pas une fumée (`contenuOuvrage`, `atelier.ts`).

### Le riz (chapitre 6)

Une culture de plus (`TOUTES_CULTURES.riz`), et rien d'autre : semé au printemps, mûr en seize jours, il lui faut un champ ordinaire, meilleur en terre humide (1,2) ou près d'une rive, moins bon en plaine (0,7). Il craint la soif, qui compte moitié moins près de l'eau, comme pour toutes. Il ne nourrit pas mieux que le blé, n'est jamais conseillé d'office, et ne donne aucun atout : il change le repas (`variete`), et fait un plat simple, le riz aux légumes (`riz_legumes`, palier 2). Le champ se peint noyé tant qu'il est jeune (`nappe`, `champs.ts`).

### La couture (chapitre 6)

`table_couture` (meuble, pièce couverte, tailleur), dans les mêmes tables. Un habit à la fois ; sans tailleur, aussi bien mais plus lentement (`casse: 0`).

| Recette | Entre | Ouvrage | Sort |
|---|---|---|---|
| `vetements` | 2 tissus | 10 h | 1 vêtement ; un tailleur s'y met seul et laisse 8 tissus |
| `habits_chauds` | 2 peaux, 3 laines, 1 tissu | 15 h | 1 habit chaud |
| `habits_paysan` | 2 tissus, 2 laines | 12 h 30 | 1 habit de paysan libre |
| `habits_metier` | 3 tissus, 1 cuir, 1 teinture | 15 h | 1 habit de gens de métier |
| `beaux_habits` | 4 tissus, 1 laine, 2 teintures | 25 h | 1 habit de bourgeois |
| `habits_noblesse` | 5 tissus, 2 teintures, 2 fourrures | 40 h | 1 habit de petite noblesse |
| `habits_cour` | 6 tissus, 4 teintures, 3 fourrures, 1 or | 60 h | 1 habit de haute noblesse |
| `manteaux` | 2 fourrures | 10 h | 1 manteau de fourrure |
| `capuchons` | 1 tissu, 1 laine | 5 h | 1 capuchon (5 % de froid en moins, dehors) |
| `chapeaux` | 3 laines | 7 h 30 | 1 chapeau de feutre (3 %) |
| `chaperons` | 2 tissus, 1 teinture | 7 h 30 | 1 chaperon (4 %) |

- **Les niveaux** (`NIVEAUX_OBJETS.habit`, `RecetteFour.ouvre`) : chaque ouvrage attend le sien, trois niveaux d'avance compris. Vêtements, habit de paysan, habit chaud, capuchon et chapeau : 7, avec la table ; gens de métier, chaperon et manteau : 8 ; bourgeois : 13 ; petite noblesse : 18 ; haute noblesse : 23. Au-dessus, la table ne les montre pas. Ce que l'on a déjà se porte toujours.
- **`jamaisSeule`** : personne ne commence cette recette de lui-même (`allerSeuls`), mais une quantité à garder la fait faire (`production.ts`), à la différence de `surOrdre`.
- **Porter** (`habits.ts`, nombres dans `donnees/habits.ts`) : `lirePlaces(etat, id)` (les six places de `PLACES` : ce qui est porté, ce qui irait là, froid, estime ; pour le joueur, comment chaque catégorie le reçoit), `mettreSurLui(etat, id, objet)`, `enlever(etat, id, place)`, `lireHabits(etat, id)`. Une chose par place. Tout objet qui se porte est une ligne de `PORTABLES`, bijoux compris. `simulation.roles.habits` (`id` → habit) n'existe qu'une fois le premier donné : sans lui, la partie est la même au bit près. Donné : `utilise` ; enlevé ou remplacé : `rendu`, là où il se range ; sans place, dans les bras de celui qui le portait. Il ne s'use pas et ne s'abîme pas. Qui s'en va l'emporte.
- **Le manteau de fourrure** se porte par-dessus l'habit (`roles.fourres`), et ne s'use plus. Avant le chapitre 6, il se faisait en le mettant (`roles.manteaux`, le pas où il serait usé) : `activerRoles` convertit une fois ceux qui servent encore. Rien ne se coud avant le niveau 7, et le marchand n'en vend pas : l'hiver d'avant se passe avec le feu (`premiere-annee.test.ts`).
- **Le dessin** : `porteSurLui` (`dessin.ts`) donne `Personne.porte` ; `src/rendu/personnages/porte.ts` en fait l'allure. Un ouvrier garde le chapeau de son métier, sauf vêtu en noble ; la coiffe mise passe devant tout. Les familles gardent leur costume.
- **Ce qu'il change** : le froid, dehors et sous un toit sans feu (`subir`), en plus du manteau ; le bois du feu de la maison, à la moyenne de ceux qui y ont leur lit (`boisDesHabits`, dans `chauffer`, jamais pour la cuisine) ; l'attente avant un rhume (`maladies.ts`) ; l'estime, pour les habits de bourgeois et de nobles (`estimeDesHabits`, 0,1 par jour au plus).

### L'habit au niveau des gens (chapitre 6)

`tenue.ts`, nombres dans `TENUE` (`donnees/habits.ts`). Rien ne tourne tant que `simulation.roles.tenue` est absent (`activerTenue`, `TENUE_BRANCHEE`, `#eteins=tenue`).

- **Le cran d'un habit**, de 1 à 6, est la catégorie de gens qui le porte : les six rangs. Sans habit : 1. L'habit chaud : 2.
- **Qui attend quoi** (`Regard`) : une famille, la catégorie de sa maison (`degreDe`, cinq par cinq ; sans maison à elle, 1) ; le boutiquier, 3 ; le banquier, 4 ; le seigneur, l'habit du rang du joueur. Le marchand ambulant et ceux qui travaillent chez le joueur ne regardent rien.
- **Un cran trop bas** : `malusDe`, 5 % ; deux ou plus : 10 %. Ajouté à ce que l'on achète ou commande, ôté de ce que les familles paient à l'étal ; pour un prêt, part de la somme due en plus dès le premier jour (`DevisPret.plus`, `DemandePret.plus`). `deplaire` : un point d'estime par personne et par jour, trois par saison en tout.
- **Le refus** (`refusDeTenue`), à chaque fois, si la personne est d'un rang au-dessus de celui du joueur ET l'habit deux crans ou plus trop bas. Jamais avant le niveau qui permet de poser une table de couture (`peutCoudre`, niveau 7). Chacun demande l'habit de son rang, même celui que l'on ne sait pas encore coudre (décision du créateur) : le refus peut donc durer des niveaux, et sa phrase dit le moins qu'il faut mettre et comment l'avoir (`direRemede`) ; la page Équipement le lit dans `lirePlaces(etat, id).accueil[i].remede`. Le seigneur a sa propre ligne, `lirePlaces(etat, id).seigneur` : il attend l'habit du rang du joueur et refuse deux crans plus bas, alors que la ligne de ce rang dans `accueil` (tes égaux) dit seulement « plus cher ». Jamais le banquier (`ouvert`) ; jamais pour des vivres, du bois ou des outils (`seVendAToi`) ; jamais pour donner, aider, prêter, payer ou rendre : ces gestes n'appellent pas `tenue.ts`.
- **Seul le joueur est jugé** : ni son conjoint, ni ses gens. Ils portent un habit pour la chaleur et l'estime.
- **Entrer** : à l'ouverture d'une partie déjà commencée, une seule fois, le joueur porte l'habit de son rang (`porterDepuisLeDebut` : `depart` et `utilise`). Pays neuf : rien. Ce qui est donné ou converti ce jour-là (`roles.dons`) reste hors de l’avoir tant qu’on l’a : une mise à jour ne fait monter ni de niveau ni de rang.
- **Pas encore** : les familles n'en achètent pas (`COURSES` changerait leurs comptes) ; le dessin de la personne ne change pas.

### Les tapis (chapitre 6)

- **Tisser** : deux recettes de plus au `metier_tisser`, `jamaisSeule` : `tapis` (3 tissus, 3 laines, 1 teinture, 20 h) et `tapis_laine` (10 laines, 24 h) ; 3 m² avec un tisserand, 2 sans. Le tisserand laissé seul tisse sa toile, comme avant. Le marchand en vend jusqu'au premier que l'on tisse (`quittees`), tant que l'on a son métier.
- **Quatre qualités** : `tapis` (taille libre, au m²), `tapis_noue`, `tapis_haute_laine`, `tapis_apparat` (taille fixe). `estAPlat(type)` : tout ce qui se pose à plat sous le reste.
- **Ce qu'ils font** (`TAPIS`, `donnees/roles.ts` ; `tapisDe`, `roles.ts`) : le plus beau de chaque logement compte seul ; le tapis libre, dès `TAPIS_MIN` m². Moins de bois au feu qui chauffe, moins de froid sans feu, un peu d'entrain à l'heure de la veillée. Il faut `simulation.roles`. Leur notice (`utilite`) s'écrit d'après ces nombres.

## Les livres et les bijoux (chapitre 6)

Mêmes tables que les fours, elles aussi. Sans pupitre ni établi, un pays ne change pas : aucun travail, aucun tirage, aucun champ écrit.

| Atelier | Où | Entre | Ouvrage | Sort | Métier |
|---|---|---|---|---|---|
| `pupitre_copiste` (meuble) | pièce couverte | 2 peaux, 1 cuir | 40 h | 1 livre | copiste, obligatoire |
| `etabli_orfevre` (meuble) | pièce couverte, feu à 8 m | métal et pierres de `BIJOUX` | 10 h par jour d'ouvrage | 1 bijou | orfèvre, obligatoire |

- **Le copiste** à la solde écrit sans un ordre (`seul`), en laissant 2 cuirs et 2 peaux.
- **`rangeChezSoi(m, ressource)`** (`roles.ts`) : ce que gardent les meubles de ses propres maisons. Ni un tas, ni un dépôt du dehors, ni une maison louée. C'est ce qui compte pour l'estime (`estimeDesLivres`, `LIVRES`) et pour les rangs. `estimeDeLaMaison` réunit tout ce qui vient de chez soi : `village.ts` ne lit qu'elle.
- **Les rangs** (`LIVRES_DU_RANG`, `donnees/richesse.ts`) : petite noblesse, six livres ; haute noblesse, douze. `richesse.savoir` s'écrit avant que la lettre soit due (la règle est connue) ; il en manque ce jour-là : `savoir.pas` retient quand, et la lettre vient quand même 24 jours plus tard. Rien n'est demandé pour un rang tenu, une lettre déjà due dans une ancienne partie, déjà partie, ou un rang déjà refusé une fois. Lire : `lireRichesse(etat).prochain.livres` (`faut`, `la`, `jours`) ; alerte `rang_livres:<rang>`. Une partie commencée avant les livres garde, à sa première ouverture, les conditions d'avant pour le rang qu'elle vise alors (`savoir.dispense`, `dispenserDesLivres`, allumé par `morceaux.ts` après `activerRoles` : les parties en ligne avaient déjà `roles`).
- **Vendre** : le marchand prend toujours `MARCHAND.prix`, même au-dessus de son niveau. Tous les habits aussi ; l'habit le plus cher d'un panier, trop cher pour sa bourse, se paie comme un chef-d'œuvre : comptant, puis `marchandDoit` en six passages, une dette à la fois.
- **L'orfèvre** ne commence rien sans un ordre (ou une quantité à garder) : l'or et les pierres servent aussi aux beaux meubles.
- **Les bijoux** (`bijoux.ts`) sont quatorze ressources (`BIJOUX`, `src/donnees/recettes.ts`) ; `bijoux` est l'anneau au lapis-lazuli. Une forme, un usage : l'anneau à la cour (`COUR.bijoux`), le bracelet auprès des familles (`FOIS_BIJOU`), le collier et le diadème chez soi (`BIJOUX_CHEZ_SOI.par`) et en dot (`DOT_BIJOU`, un peu de réputation). Chacun s'ouvre à son niveau (`RecetteFour.ouvre`, `NIVEAUX_OBJETS.bijou`). `lireBijoux(etat)` dit pour chaque sorte : libres, engagés, valeur, effet d'un cadeau. `bijouxLibres` est la seule question à poser avant d'en sortir un.
- **Un bijou à pierre se fait en deux temps** (`MONTAGES`, `donnees/fours.ts` ; cahier : `maquettes-composants/DECISIONS-COMPOSANTS.md`) : ses montures (`MONTURES`, quatre ressources qui ne sont PAS des bijoux) et ses pierres, puis l'assemblage. Matières, heures et prix en tout : ceux de `BIJOUX`, tenus par un essai. Chaque monture s'ouvre avec le premier bijou qui s'en sert. Les pierres se taillent à l'établi (`taille_lapis`…) ou à terre, avec les mêmes nombres (`PIERRES`) ; les brutes mises de côté, commandées ou attendues à l'établi ne se taillent ni à terre ni pour une quantité à garder (`brutesPromises`), et une pierre que l'établi taille ne se taille pas aussi à terre (`seTaillent`).
- **`ancienne: true`** : les sept bijoux d'un trait d'avant. Commencés ou commandés, ils se finissent ; rien ne les propose ni ne les recommence. Leurs clés sont dans des sauvegardes : ne jamais les enlever.
- **Les chefs-d'œuvre** (`CHEFS_D_OEUVRE`) sont des meubles : bâtis par l'orfèvre, exposés dans la maison, engagés comme eux. Le premier de chaque sorte compte pour l'estime, sous le même plafond que les bijoux.
- **Offrir** : `offrirCadeau(etat, famille, bijou?)` et `offrirA(etat, id, bijou?)`. Sans choix : ce qu'ils aiment, sinon une tapisserie, sinon (à la cour) un panier de vivres, sinon un bijou de moins de 100 pièces, et l'écran dit d'avance lequel ; un bijou plus cher ne part que nommé. Effet : `FOIS_BIJOU` (familles, retenu dans `compte.fois`) et `COUR.bijoux`.
- **Artisans rares** (`RARES`, `fours.ts`) : copiste, orfèvre et tailleur se présentent très tard sans avis. Tant que personne ne sait le métier et qu'aucun avis n'est cloué, le refus le dit ; la fenêtre de l'atelier propose de clouer l'avis (`sansLui`, `interface/atelier.ts`). Rien ne change à qui vient.
- **Dot** : `doter(etat, enfant, pièces, bijou?)`. **Garantie** : genre `bijou`, identifiant `<sorte>/<numéro>`. Engagé, il reste à la maison, mais ne se met, ne se vend, ne s'offre et ne se donne plus ; aucun autre prêteur n'y touche. **Succession** : il reste à la maison, sans rien faire.
- **Porter** : `mettreSurLui`, `enlever`, `lirePlaces` (`habits.ts`) ; diadème et couronne à la tête, collier au cou, bracelet au poignet, anneau au doigt. Porté, un bijou n'est plus en réserve : ni vente, ni cadeau, ni dot, ni gage. Qui meurt, est renvoyé ou s'en va laisse TOUT ce qu'il portait, habits compris (`toutRendre` : en réserve, sinon à terre) ; un enfant doté ou établi sur sa terre part avec (`toutEmporter`, champ `emporte` de sa ligne au livre) ; à la succession, l'héritier met ceux du maître de maison (`passerLaTenue`).
- **Estime** : `BIJOUX_CHEZ_SOI.par`, seulement ce que PORTE le personnage du joueur ; au coffre ou sur quelqu'un d'autre, rien. À l'entrée d'une ancienne partie dans la règle, ses meilleurs bijoux libres se mettent d'eux-mêmes, une fois (`parerDOffice`, ligne `parure` de la chronique). **Vente** : la bourse du marchand est la même quoi que l'on possède. Une fois par passage, pour un bijou MIS EN VENTE, plus cher qu'elle, il le paie à part (`peutPayer`), quoi qu'on lui ait vendu d'autre. Porté, il compte toujours dans l'avoir (`portes`, `avoir.ts`).
- **Dessin** : `src/rendu/meubles/livres.ts`, `orfevrerie.ts` ; la bibliothèque se remplit par `plein`.

## La météo (chapitre 5, lots 4 et 5)

Réglage `simulation.meteo`, posé par `peupler` / `activerMeteo` : `{ depuis }`, et rien d'autre tant qu'on ne couvre aucun champ. À l'adresse : `#eteins=meteo`. Absent, la partie est la même qu'avant, au bit près. Fichiers : `meteo-ciel.ts` (le calendrier, pur), `meteo.ts` (ce qu'il change, ce qu'on lit), `meteo-etat.ts` (la sauvegarde) ; tous les nombres dans `donnees/meteo.ts`.

- **Le ciel n'est pas enregistré.** `cielDu(graine, jour)` rend le temps d'un jour, ses heures et sa force, par `hacher` avec un sel à lui (401 à 403) : aucun autre tirage n'en est décalé. Il fait place aux périodes sèches (`periodesSeches`) et aux tempêtes (`tempetesDe`) déjà prévues : jamais de pluie pendant le sec. Un seul temps par jour.
- **Dix jours tranquilles** (`METEO.calme`) après l'allumage, dans un pays neuf comme dans un ancien : `cielVrai` y remplace pluie, orage, vent et neige par des nuages. Jamais d'orage ni de gelée le premier printemps d'un pays.
- **`effetsDuTemps(m)`** : tout ce que le temps change à cette minute, calculé UNE fois pour tout le monde. Ne relis pas `cielDu` dans une boucle sur les gens.
- **Les gens** (`gens.ts`) : dehors, −10 % d'ouvrage sous la pluie ou la neige (`ouvrageDehors`). Sous l'orage et la tempête, on s'abrite : activité `s_abriter`, à un toit à moins de 60 m (`fuirLOrage`, `attendreDedans`). Elle compte comme un besoin : ordres et long voyage attendent, et reprennent. Toutes les cinq minutes, on regarde s'il y a un ouvrage DEDANS. Sans toit à portée, on continue, à trois quarts. Jamais interrompus : éteindre ou garnir un feu, puiser, cuisiner, mener une bête, un petit trajet au doigt.
- **La santé** ne baisse jamais à cause de la pluie seule : mouillé, on se refroidit de 15 % plus vite, et seulement en dessous de 0,45 de froid.
- **La boue**, un jour après un gros temps (`boue`) : `gainDuSentier` (`grille.ts`) est rendu, et ce qui a des roues ralentit d'un cinquième hors d'un sol peint. La grille des chemins ne change pas : aucun trajet n'est refait. Règles et écran (`marcher`, `avancee`) lisent la même chose.
- **Les champs** : la pluie arrose pour deux jours ; cela ne s'écrit (`arrose`) que si le temps sec arrive, sinon rien ne change. **La gelée tardive**, un printemps sur trois à partir du deuxième, à 5 h : au plus un quart de la récolte, moins à mesure que la plante grandit, rien au-delà de 0,6 de croissance ni pour les cultures qui ont leur propre `gel`.
- **Couvrir de paille** : `couvrirChamp(etat, parcelleId, oui?)`, travail `d:meteo/paille/<champ>` (genre `pailler`), une botte pour 10 m². `gelDuChamp(etat, id)` : `craint`, `demande` ou `couvert` ; null si rien ne menace.
- **Le foin** : pluie sur le foin coupé, un tiers de moins, une seule fois (`Pre.mouille`). De lui-même, personne ne fauche s'il doit pleuvoir d'ici deux jours (`attendLeBeau`) ; sur ordre, si. À moitié sec et la pluie annoncée, on peut déjà le rentrer, un dixième de moins (`rentrerVert`). Un jour de vent sèche deux fois plus vite. L'herbe pousse de 20 % de plus pendant un jour après la pluie.
- **Le reste** : pêche +20 % sous la pluie ; aucun feu de toit quand il pleut ; un orage sur deux, la foudre fait tomber trois bûches d'un arbre à l'écart, qui reste debout.
- **Lire** : `lireMeteo(etat)` : `aujourdhui`, `demain` (`temps`, `dit`, `heures`, `effet`), `maintenant` (pour l'icône), `gelee`, `boue`, `calme`, `phrase`. `cielVu(etat)` : temps, force et vent, pour le dessin.
- **Alertes** : `foin_pluie:<pré>` et `gelee:<champ>` (on peut agir), `meteo` (une fois, à la fin des jours tranquilles), `orage` (pourquoi l'ouvrage s'arrête), `foudre`. La simple pluie n'en a pas.
- **À l'écran** : `src/jeu/moteur/ciel.ts`, et `src/jeu/interface/ciel.ts` (icône, fiche sous l'heure, réglage du Menu, boutons).
- **Pour la chasse** : `effetsDuTemps(m).temps === 'brume'` pour les canards.
- **Mesurer** : `scripts/mesure-ciel.mjs` ; la preuve sur plusieurs pays, `tests/simulation/meteo-annees.test.ts` (`TRACE=<fichier> PAYS=20 FERMES=8 ANS=3`). Une ferme par tous les temps : `src/jeu/banc/ciel.ts` ; à l'écran : `--vue=meteo`.

## Les entrepôts et les transporteurs

« Garde 60 bûches ici. » Tout tient dans `simulation.entrepots` (`entrepots-etat.ts`), facultatif. **Absent** : aucune quantité n'est réglée, rien ne se calcule, et la partie est la même qu'avant, au bit près. Remettre la dernière quantité à zéro l'enlève. Fichiers : `entrepots.ts` (lieux, places, sources, commandes, lecture), `ramassage.ts` (ce qui traîne, ce qui est promis, la tournée), chiffres dans `donnees/entrepots.ts`.

- **Un lieu** (`lieuxDeRangement`) : un bâtiment entier, halle comprise, ou un meuble de rangement seul dehors. Clé `maison/<id>` ou `objet/<id>`. Ni un feu, ni une auge, ni un fumoir, ni la caravane, ni un ornement. La page Réserves (`reservesParLieu`) suit la même règle : une halle n'est plus « Dehors ».
- **Lire** : `lireEntrepots(etat)` : tous les lieux, avec `reglees` et `tenues` (une pastille) et `priorite`. `lireEntrepot(etat, cle)` : `lignes` (`quantite`, `garder`, `auPlus`, `tenue`, `phrase` ; `enRoute` : quelqu'un arrive ; `attente` : rien à y faire, cela viendra) et `autres`, ce que le lieu sait garder et qui n'est pas réglé. `promisA(etat, stockId)` : à qui un tas est promis.
- **Commander** : `reglerEntrepot(etat, cle, ressource, garder)` (0 l'ôte ; refus en une phrase au-delà de la place), `garderAujourdhui(etat, cle)`, et l'ordre `{ genre: 'remplir', entrepotId }` (« Le remplir maintenant »), qui va jusqu'à ce que le compte soit bon.
- **Garder veut dire regarnir**, pas interdire : chantiers, ateliers, repas et feux prennent partout.
- **D'où** : par terre, puis les réserves sans réglage, puis l'excédent des autres entrepôts, à 250 m au plus ; le rang suivant passe devant s'il épargne 100 m de marche. Jamais : un feu, une auge, un râtelier à foin, un fumoir, la charrette chargée, les vivres et graines du sac, la caravane, les vivres d'une maison où quelqu'un dort (sauf quantité réglée pour cette denrée). Celui qui donne ne descend jamais sous sa quantité.
- **Quand** : dès qu'il manque une charge d'homme ou le quart de la quantité ; le dernier peu se fait quand il n'y a plus rien d'autre. Ce que d'autres portent déjà compte comme arrivé : pour une charge manquante, un seul part.
- **Qui** : le `transporteur` (et le `charretier`, dès qu'une quantité est réglée) avant tout autre ouvrage : `travailDuPorteur`. Les autres gens à la solde, transporteur ou non, quand ils n'ont RIEN d'autre à faire (`remplirFauteDeMieux`, `ordres.ts`). Le personnage du joueur, seulement sur ordre.
- **Clé `m:<entrepôt>/<ressource>`**, genre `approvisionner`, HORS de `tousLesTravaux` : l'y mettre changerait les notes de tout le monde. `m:<entrepôt>/*` : l'ordre du joueur.
- **Ordre d'un porteur** : le feu qui baisse par grand froid ; un entrepôt vide ; des vivres qui se perdent pour de bon (`PERTE_A_DIRE`) ; les entrepôts entamés ; ce qui traîne, la plus grosse perte par jour d'abord ; le trop-plein ; les derniers manques ; puis l'ordinaire. Sans aucune quantité réglée, un transporteur range tout de même ce qui traîne.
- **La part libre d'un tas** (`partLibre`) : ce qu'il contient, moins ce que vient chercher quelqu'un et ce qu'attendent, à 40 m, un chantier (tout son reste, sauf s'il est en pause ou en dernier depuis un jour), une fournée, un champ à semer, un feu l'hiver. RIEN n'est enregistré : on le relit dans ce que chacun fait.
- **La tournée** (`tournee`, `gens.ts` ; `charger`, `ramassage.ts`) : ce qui a décidé du voyage d'abord, sa place garantie ; puis tout ce qui est par terre à 9 m et a une place quelque part, trois sortes au plus à pied, deux au bât. Dans une réserve, seulement ce qui est demandé. Rien n'est reposé en route ; les livraisons se suivent (`livraison`). Les autres métiers gardent `porter()`, inchangé.
- **La place gardée** (`placeReglee`) : `reservePour` laisse à chaque réserve la place de ce qui manque encore aux AUTRES quantités de son lieu. Un ordre direct (`porter`) passe outre.
- **Bâtir** (`accorderEntrepots`) : réunis, deux bâtiments ajoutent leurs quantités ; un meuble mis sous un toit y apporte la sienne ; déplacé, rangé, ou la maison rouverte, rien ne s'oublie.
- **« Au plus »** (`regles[r].max`, `limiterEntrepot`) : `placeReglee` arrête le rangement là (`reservePour`, `placeVers`, les conseils) ; un ordre direct (`porter`) passe outre. Au-delà, `aDegager` emporte le trop : clé `m:<entrepôt>/-<ressource>`, vers l'entrepôt à qui il en manque, sinon le rangement le plus proche. **Nulle part où aller : il reste là**, jamais par terre. Jamais sous `garder` : l'un pousse l'autre. 0 : rien de cela ici.
- **Priorité** (`priorite`, `prioriteEntrepot`) : 3 passe avant tout et va droit au but ; 1 attend que les autres soient servis, même vide. Aucune ne prend sous la quantité d'un autre.
- **En chemin** (`enChemin`, `ramassage.ts`) : une fois chargé, s'il reste de la place, un tas dont le détour ne passe ni 20 m ni le quart du trajet, et qui se range à moins de 20 m de l'arrivée. Tri à vol d'oiseau, puis trois recherches de chemin pour CE tas seulement (`longueurAPied`, sur le budget de la minute). Trois arrêts au plus (`activite.arrets`). Jamais si l'entrepôt est vide ou en priorité haute. **À l'aller**, les mains vides (`aLAller`, `auPassage`) : un tas sur sa route qui se range dans le LIEU MÊME où il ira ensuite, et seulement ce qui laisse sa place à la charge principale ; `activite.puis` retient où il allait.
- **L'alerte** (`alerteEntrepots`, id `entrepots`) : UNE pour tous les lieux, après un jour. `noterManques`, chaque heure, écrit `regles[r].depuis` quand il manque sans que personne n'en apporte. Muette si quelqu'un est en route, si les porteurs sont seulement occupés, ou si le reste est promis : le joueur n'y peut rien. Un trop-plein sans place nulle part y entre aussi (cause `trop`, même délai, même `depuis`). `Alerte.cause` dit ce qui ne va pas en un mot : écartée, l'alerte ne revient que si la cause change, pas la phrase.
- **Vite** : `allees` lit la liste des gens UNE fois par choix ; ne reviens pas à `m.sim.personnes` dans une boucle sur les tas. `partager` ne recompte que si un meuble du lieu a changé.
- **La brouette** (`attelage.brouettes`, chiffres dans `BROUETTE`, `donnees/attelage.ts`) : `mene: { bete: '', avec: 'brouette', brouette }`. Un transporteur la prend de lui-même dès qu'il y a plus d'une charge à porter ; trois fois plus qu'à pied, quatre sortes. Ses roues passent où passent celles de la charrette (ni bois, ni gué, ni neige épaisse, ni porte de maison), mais tous les portails. Pas de piquet : elle reste là où il s'arrête. Fabriquée comme l'araire (`fabriquerEquipement(etat, 'brouette')`).
- **Confier** (`personne.confie`, `confier`, `reprendre`, `confieDe`, `detenteur`) : `facons` dit avec quoi quelqu'un a le droit de porter de lui-même. Un transporteur : une brouette, et la bête ou la charrette CONFIÉES, rien d'autre. Les autres métiers : une bête au bât, comme avant. Confiée, elle n'est plus à personne d'autre, pas même au joueur (`refusDe`). Il change de métier ou s'en va : `confie` ne compte plus, sans rien effacer. Une charrette vient toujours avec une bête. Restée chargée (la nuit), il la rentre d'abord (`chargeARentrer`).
- À l'écran : `src/jeu/interface/confier.ts` (« Avec quoi porter ») ; le dessin : `src/rendu/attelage/brouette.ts`.
- **Avec les familles** (`tests/simulation/familles-transporteurs.test.ts`) : la maison louée ou vendue à une famille n'est plus un lieu (`maisonsPrises` : ni `lieuxDeRangement`, ni `reservePour`) ; sa quantité réglée attend son retour. Le grenier et la planche d'une famille sont des comptes, pas des stocks : personne n'y prend rien. Un ouvrier prêté (`village.bras`, étape `la`) n'a aucun travail à lui (`prochainTravail`), consignes comprises. Regarnir est un travail doux ; un enfant ne le fait qu'à ses heures.
- **Rangements à cases** (`capacite.cases` dans la fiche ; `cases.ts`, `depots.ts`) : une seule sorte par case. Le stock reste UN contenu comme les autres ; ce que tient chaque case s'en déduit (`repartirCases` : ses cases d'abord, puis les libres). On n'enregistre que le choix du joueur, `simulation.cases[objetId]` (`null` : libre ; tout libre : pas d'entrée). `lireCases(etat, objetId)`, `lireCasesDuLieu(etat, cle)`, `lireChoixDeCase(etat)`, `reglerCase(etat, objetId, rang, ressource | null)` : ce qui n'y tient plus sort en tas à côté. La place (`placePour`), les quantités à garder (`placesDe`, une place par case) et l'attrait (`ATTRAIT_CASES` : une case choisie attire, une libre passe après un vrai rangement) en tiennent compte. Au dessin : « <case>/<ressource> » par huitièmes (`parCase`, `moteur/recolte.ts`). Sans toit (`A_DECOUVERT`), on y perd comme en tas sous un toit.
- **Améliorer un rangement à cases** (`PALIERS`, `src/donnees/cases.ts`) : `lireAmelioration(etat, objetId)` (`nom`, `par`, `materiaux`, `avancement`, `raison`), `ameliorerDepot`, `annulerAmelioration`. C'est un chantier `amelioration` sans `vers` : `type` y est le palier visé, et l'objet change de type à la fin. On s'en sert pendant les travaux. La moitié de ce dont l'ancien est fait se reprend (`besoinPalier`). Dehors : `aire_depot`, `aire_couverte`, `depot_bois`, `depot_pierre`, `depot_marbre` (40, 60, 80, 120, 160 par case ; la pierre et le marbre gardent au frais, `AU_FRAIS`). Dans une maison : `casier_*` (une case) et `rangee_*` (cinq), en `bois`, `pierre`, `marbre` (60, 100, 140). Un palier de plus : sa fiche, sa recette, son niveau, son dessin (`depots.ts`), et sa ligne dans `PALIERS`. Dessin : `Vie.ouvrages` (`atelier: 'ameliorer'`, `contenu` : le palier qui monte) dehors, `Vie.travaux` dedans ; armoires à peaux, sans cases : rien ne monte.
- **Fabriquer ce qui manque** (`production.ts`) : une quantité à garder manque, rien à apporter, et la chose se fabrique : on la fabrique, en remontant la chaîne (`amontDe`) tant que les matières existent. `voies()` lit `RECETTES_FOUR` (sauf `surOrdre`), `PIERRES`, la scie, la taille et le fumoir : **une recette de plus dans ces tables y entre d'elle-même**. Jamais semer, abattre, creuser ni acheter.
  - **Un seul plan** (`planDe`), relu de l'état, retenu par `cachetDe`. Les manques s'y servent dans l'ordre : priorité de l'entrepôt, puis ce qui se mange, la farine, le reste, la bière. Ce que l'un retient n'est plus libre pour le suivant : pas de vol, pas de boucle. Une matière n'est libre (`dispo`) qu'une fois ôtés les quantités gardées où que ce soit, les chantiers, les autres fournées, `OUVRAGES.boisDuFeu` par temps froid et le manger des bêtes. Bière et bougies n'entament pas les vivres avant le printemps (`vivresAssures`).
  - **Ce qu'il lance** : des fournées marquées `auto` (chaque heure, `lancerCeQuiManque`, avant `allerSeuls`, qui respecte ce que le plan retient) ; la scie `q:2` ; la taille et le tri sans réglage du joueur ; le fumoir. Une fournée `auto` où l'on n'a rien porté se redécide chaque heure. Tout travail né de là porte `fabrique: true`.
  - **Quand** (`tours`) : dès qu'il en manque assez pour un tour, ou un quart de la quantité ; jamais un tour dont le surplus n'aurait pas sa place, sauf s'il en manque au moins la moitié d'un.
  - **Qui** (`veutFabriquer`, `reglerFabrication`, `sim.fabrication`) : les ouvriers du métier, sauf ceux à qui on l'a ôté ; le personnage du joueur, seulement s'il l'a coché. « Attendre mes ordres » (`fours.arretes`) vaut aussi ici.
  - **« Travaille sans ordre » continue** au-delà de la quantité, comme avant : « garder » n'est pas un plafond. Seul un « au plus » atteint partout arrête l'atelier (`assezPartout`).
  - **À l'écran** : `LigneEntrepot.fabrique` (« farine ← blé (meule à bras, Basile) ») et `phrase`. Un blocage a la cause `rien`, et entre donc dans l'alerte groupée ; `fabrique` : on s'en occupe, l'alerte se tait.
  - **Vite** : le plan ne se refait que si ce qu'il lit a changé (`ceQuIlLit`) ; ce que chacun fait à chaque minute n'y est pas. Qui s'en charge se lit au moment d'écrire la phrase. Une règle de plus qui lit autre chose doit l'ajouter à `ceQuIlLit`. Mesuré : sept personnes, 0,30 ms par minute de jeu avant, 0,31 après ; quarante personnes et des manques permanents, 2,2 avant, 2,1 après.
  - Ce que l'on fabrique pour un entrepôt ne se range dans la caravane ou le sac que faute de mieux (`reservePour`) : on ne l'en ressortirait plus, et l'on en referait sans fin.
- **Buisson planté** (`BUISSON_A_BAIES`, `aUnAge`, `donnees/travaux.ts`) : son âge est dans `simulation.fruitiers`, comme celui d'un pommier ; `commeSauvage` le rend au bout de `VERGER.jours`, et `joursAvantDePorter` dit ce qu'il reste.
- **Un prix qui change** (`ANCIENS_PRIX`, `donnees/chantiers.ts`) : `tarif: 2` sur le chantier, puis sur le fait, dit « payé au prix d'aujourd'hui ». Absent, l'ancien prix compte pour ce qui reste à apporter, l'amélioration et la démolition.
- Un domaine tout bâti pour les essais : `src/jeu/banc/entrepots.ts` ; à l'écran : `--vue=entrepots`.

## Les familles (chapitre 5, partie A, lots A0 à A5)

Réglage `simulation.familles`, posé par `peupler` / `activerFamilles`. À l'adresse : `#eteins=familles`. Fichiers : `familles-etat.ts` (types, relecture), `familles.ts` (règles, commandes, lecture), `familles-plans.ts` (la maison et le jardin d'après la parcelle), `familles-vie.ts` (où est chacun à cet instant), `familles-union.ts` (les deux listes réunies), réglages `donnees/familles.ts`.

- **Une famille est un compte, pas des marcheurs.** Ses membres ne sont PAS dans `sim.personnes`. `tenirFamilles` passe une fois par heure, en dernier, et n'écrit que dans `sim.familles` : jamais `nouvelId`, jamais une tâche, un stock ou un tirage partagé. Tout ce qu'elle est vient de `hacher(graine du pays, rang d'arrivée)`. Un pays où des familles passent sans qu'on leur réponde reste donc, à l'octet près, le même que sans elles. Deux exceptions, voulues : ce qu'elle a bâti arrête les pas, et une vente ou une annonce change `sim.pieces`.
- **Sa place est une formule.** `journee()` écrit la journée d'un membre (des moments, un trajet entre deux) ; `gensDesFamilles` y lit sa place. Regarder ne change jamais rien. Elle marche à `ALLURE` : un endroit où l'on n'a pas le temps d'aller et de revenir est sauté (`sinon`). Un jour de chantier s'écrit d'après ce qui était fait à l'aube : rien ne change sous leurs pas en cours de journée.
- **Leurs maisons sont à part.** `etat.maisons` ne contient que celles du joueur. `avecObstacles(etat)` (marche, `grilleDe`) y ajoute leurs murs, SANS porte : les gens du joueur contournent. `avecFamilles(etat, portesTenues(etat))` (dessin, au début de `Moteur.rendre`) y ajoute maisons, meubles, jardins, portes et volets. Rien de bâti : c'est l'état reçu lui-même. `lire` et `parEtat` reviennent toujours au vrai état (`sourceDe`) : une règle ne voit jamais l'état réuni. Leurs identifiants commencent par `famille-` (`estDeFamille`).
- **Étapes** : `arrive`, `attend` (3 jours), `repart` ; `emmenage`, `bati`, `installee`. `chantier` compte des heures : `debout`, `couverte`, `maison`, puis dix heures par ouvrage du jardin (`jardinFait`). `chemins` : de l'entrée de la parcelle au puits, chez toi, en promenade, recherchés chaque nuit, chaque famille à son heure (de 1 h à 4 h) : trente-cinq d'un coup se sentiraient.
- **Lire** : `lireFamilles(etat)` (`familles`, `demande`, `phrase`, `annonces`), `gens(etat)[i].famille`, `trierParcelle(etat, id, parcelle)` à chaque mouvement du doigt, `maisonsVides`, `refusLogement`. Alertes `famille:<id>` (elle attend une réponse), `famille_vient:`, `famille_batie:`, `familles` ; elles portent `familleId`.
- **Commander** : `refuserFamille`, `installerFamille(etat, id, 'loue' | 'vendue', parcelle)`, `logerFamille(etat, id, maisonId, vendre?)`, `nommerFamille`, `appelerFamille(etat, metier)`.
- **Une maison du joueur qu'on leur loue** reste dans sa liste et dans son avoir, mais n'offre plus de lit (`maisonsPrises`, lu par `litsBatis`, `couchages`, `lieuDeSommeil`). Vendue, elle sort de l'avoir ; une terre vendue aussi, à proportion. La terre vendue reste dans `carte.possede` : personne d'autre n'y bâtit.
- **Chez elles, le joueur ne bâtit pas** : `empieteChezEux(avant, apres)` rend la phrase du refus ; `Partie.permis` l'appelle avant chaque pas d'annulation, et `session.annuler` après. Les cases d'un champ, d'un pré ou d'un canal passent par `chezUneFamille`.
- **Dessin** : bornes, cordeau, toile et fanion dans `src/rendu/familles`, posés par `Vie.lireFamilles` ; la charrette par `figuresCharretteFamille`. L'âge `adolescent` est nouveau dans `src/rendu/personnages`.
- **Pas encore** (partie B, lot B6) : naissances, mariages et fins de vie dans les familles du village. La famille du joueur : voir plus bas.

### Ce que vivent les familles installées (lots A3 à A5)

Fichiers : `familles-compte.ts` (le compte d'une famille : un jour, un versement, le bonheur), `village.ts` (le temps, les départs, les commandes et les lectures), `donnees/village.ts` (tous les nombres).

- **Le compte** (`Famille.compte`) s'ouvre le jour où elle s'installe. Tout y est en pièces, au prix des choses, mais ce n'est PAS de l'argent : c'est du grain et de l'ouvrage. `grenier` (de quoi vivre), `cote` (pour la maison, lot A8), `gagne` (depuis le dernier versement), `bonheur`, `colere`, `faim`, `toit`. La vraie bourse est `Famille.bourse`.
- **Quand** (`tenirVillage`, une fois par heure) : 3 h, on décide qui portera son loyer (`compte.verse`, lu par `journee`) ; 7 h, ceux qui doivent partir partent ; 12 h, versement tous les six jours, chaque famille le sien ; 20 h, les comptes du jour, l'usure des lieux communs, l'estime et la réputation. Rien tant que personne n'est installé : une partie sans famille reste, à l'octet près, celle d'avant.
- **Le grand livre** (`village.livre`) : `grenier + cote` de tous = apporté + produit + reçu − mangé − besoins − versé − emporté − perdu. Ce qui est versé entre dans `bilan.achete` du joueur, au même prix ; ce qu'il donne sort par `bilan.vendu`. Les pièces ont leurs trois lignes (`piecesVenues`, `piecesParties`, `piecesRachat`). Toute règle nouvelle doit y écrire : `tests/simulation/village.test.ts` refait la somme sur un an.
- **Années** : `anneeDe(graine, jour)`, d'un été à l'autre, écrite d'avance ; bonne × 1,25, disette × 0,35.
- **Partir** : par colère contre l'impôt (délais de `impots.ts`), ou malheureux douze jours de suite, puis annoncé douze jours avant (`compte.part`). On ne se fâche que de ce que l'on a vraiment versé (`compte.poids`).
- **Maison laissée** (`familles.laissees`) : `occupants(etat)` rend les familles ET ces maisons vides, pour le dessin, les pas et la garde des lieux ; n'utilise `familles` seul que pour des gens. Prix (`prixLaissee`) : au joueur, son plein prix moins l'usure du toit, quelle que soit la raison du départ (`chassee`, posé à chaque départ) ; absent, elle a été laissée avant cette règle et garde sa moitié. À une autre famille, `LAISSEE.part`. `racheterMaison` la fait entrer chez le joueur sous de nouveaux numéros (`inscrireBati`, `vieillirToit`). Passé un an, `aReprendre` la donne à la première famille qui se met en route.
- **Crédit** : `terre.du` et `terre.part`. L'avoir ne perd que la part déjà payée.
- **Lire** : `lireFamilles(etat).familles[i].compte`, `.laissees`, `lireImpots`, `essayerImpots(etat, taux)` à chaque mouvement du curseur, `lireEstime`, `lireCommuns`, `trierZone`, `venteMaison`. Alertes : `famille_part:`, `famille_aide:`, `famille_toit:`, `famille_loyer:`, `famille_partie:`, `famille_annee`, `famille_panne:`.
- **Commander** : `reglerImpots`, `faireGrace`, `donnerVivres`, `refuserAide`, `reparerLeurToit`, `racheterMaison`, `creerZoneCommune`, `retirerZoneCommune`, `reparerCommun`.
- **Estime et réputation** : à 50, `attraitsDe` ne change rien. Hautes ou basses, elles jouent sur la venue des familles, des journaliers et leur habileté, les passages du marchand et ses prix (`VueMarchand.faveur`, à passer à `compter`).

### L'argent du village, les ateliers des familles, leurs maisons (lots A6 à A8)

Fichiers : `familles-marche.ts` (prix, courses, marchand, commandes, ouvriers prêtés, lectures), `familles-maisons.ts` (ce qui change dans une maison ; des fonctions pures), réglages `donnees/marche.ts` et `donnees/maisons-familles.ts`. `tenirMarche(m)` passe à la fin de `tenirVillage` : rien tant que personne n'est installé.

- **Deux lois**, comptées chaque jour par `tests/simulation/village-argent.test.ts`. Pièces du joueur + bourses des familles : elles ne changent que par `livre.piecesVenues`, `piecesParties`, `piecesRachat`. Greniers : apporté + produit + reçu + acheté − mangé − besoins − versé − emporté − perdu − vendu − bâti. Toutes les pièces sont entières. Une chose change de grenier à sa valeur du catalogue, quel que soit le prix payé.
- **Qui vend quoi** : `ARTISANS`. `compte.clients` (0 à 1) : les familles du village rapportées à ce qu'il peut servir, plus ce que donnent le marchand et une commande récente. `produitDe` en dépend : sans clients, il gagne comme un paysan. Sous `CLIENTS.peu`, le bonheur perd 5 au lieu d'en gagner 10.
- **Les prix** (`village.prix`, en part de la valeur) glissent de 0,05 par jour au plus vers `prixVise`, entre 0,7 et 1,5 ; caractère ± 10 % au moment de vendre.
- **Les heures** : 3 h, la maison (le jour anniversaire) et les commandes prêtes ; 8 h, demander un ouvrier ; 10 h, les courses (tous les six jours, `jourDesCourses`) ; 12 h, le marchand s'il tient son étal ; 20 h, les prix et les clients.
- **Le loyer** se paie en pièces si la bourse le permet (`GARDE_PIECES` y reste), sinon en récolte : `livre.piecesVersees` ou `livre.verse`, et `compte.dernier.pieces`.
- **Vendre aux familles** : `reglerEtal(etat, ressource, { prix, garde } | null)`. **Acheter** : `acheterAuVillage`. **Commander** : `commanderMeuble` ; le meuble arrive dans `sim.ranges`, même si la dernière famille s'en est allée (`tenirCommandes`). **Prêter un ouvrier** : la famille demande (`village.bras`, alerte `famille_bras:`), `repondreBras`, `rappelerBras` ; il est `autonome: false` pendant ce temps, avec un ordre `aller` chaque matin. Lire : `lireAuVillage(etat)`, `lireFamilles(etat).familles[i].compte.argent`.
- **La maison** : `ameliorations(etat, famille, budget)` rend une chose de mieux et son prix (la différence de `valeurChezEux`), dans l'ordre des envies. Payée d'abord avec `cote`, puis en pièces à un artisan du village, sinon au dehors. `agrandir` refait le plan avec `versMurs`. Les lits gardent leur identifiant : la journée en dépend. `poserAtelier` met l'atelier du métier dans la cour, s'il y a la place.
- **Renvoyer, offrir** : `renvoyerFamille` (douze jours, −6 d'estime, −4 de réputation ; pas chez qui possède sa terre), `offrirCadeau` (`OFFRIR` : une chose par goût ; compte double).
- **L'argent qui reste** : `depenserLeReste`, le jour anniversaire, après la maison (`PLAISIR_DU_RESTE`). Sans lui, un artisan seul entassait ses pièces sans fin.
- **La planche de vente** : `planchesDeVente(etat)`, de jour, sauf le jour de repos ; dessin `creerPlanche`. **L'atelier au travail** : `ateliersDesFamilles(etat)` dit si le père s'y tient ; `Vie` et `Recolte` en font un four qui cuit, une meule qui tourne.

### Prêts, dettes, boutiquier, barbier, banquier (lots A9 et A10)

Fichiers : `prets-etat.ts` (types, relecture, `detteDe`), `prets.ts` (prêteurs, garanties, temps, lectures), réglages `donnees/prets.ts`. `sim.prets` n'existe qu'après un premier emprunt : sans lui, rien ne tourne.

- **Lire** : `lirePrets(etat)`, `devisPret(etat, preteur, somme, cles)` à chaque changement. **Commander** : `emprunter`, `rendrePret`, `prolongerPret`.
- **La dette** : somme + intérêts au jour + délais. À 18 h le dernier jour, on prend dans la bourse ; s'il n'y a pas assez, `saisir` prend la garantie la moins chère qui suffit et rend le trop en pièces. Si rien n'y suffit, des marchandises, les moins chères d'abord, et il rend le trop de même (`marchandises` dans `lirePrets` : pour un prêt demandé depuis l'allumage des rôles) ; la page Prêts le dit avant d'emprunter.
- **Une chose en gage** ne se vend pas, ne se démolit pas, et l'on ne bâtit pas sur une terre engagée : `toucheAuGage(avant, apres)`, appelé par `Session.permis`. `vendreMeuble` refuse aussi.
- **Le niveau** : `avoirDe` et `richesseDe` enlèvent la dette. Emprunter ne fait jamais monter.
- **Dettes des familles** : `compte.dette`, dans `familles-marche.ts` (`chercherUnPret`, `rendreSaDette`). Au joueur bourgeois elle demande (`village.emprunt`, `repondreEmprunt`), sinon elle va au marchand. `effacerDette` vaut un cadeau.
- **Les trois métiers** : `metierAuVillage(m, metier)` rend la famille, ou `'toi'` si c'est un ouvrier du joueur. Le boutiquier vend sous l'identifiant `BOUTIQUE` dans les offres.
- **Un métier rare** (`MetierDeFamille.rare`, le brodeur) : hors du tirage des autres, qui ne change donc pas ; il prend une part des demandes là où assez de familles vivent déjà. Il s'appelle aussi par une annonce.
- **Fonder une famille** : `fonderUneFamille`. Tant que l'ouvrier attend, la famille porte `fondateur` : on ne la dessine pas, c'est lui que l'on voit. Jamais dans une partie sans famille installée.
- **Le moulin à eau** : `versLEau(etat, type, point, angle, peut)` rend la place et l'angle qui mettent la roue dans l'eau.
- **La ville** (A11) : `uneVille(etat, 35)` (`src/jeu/banc/village.ts`) recopie un village en trente-cinq familles. `node scripts/mesure-familles.mjs --ecran --cas=ville,ville-sans,ville-loin,ville-loin-sans [--format=ordinateur]` la mesure avec quarante ouvriers. À partir de trente personnes à l'écran (`FOULE`, `foule.ts`), qui passe sous un toit ou un arbre avance par pas de 90 ms ; et un morceau de carte n'est repeint que si quelqu'un y a bougé, ou si le bloc a été retouché juste là.
- **Le marchand** : `prochainPassage(jour, reputation)` saute les passages qu'il ne fera pas quand on est mal vu. Avec 45 ou plus, comme avant.

## Ma famille (chapitre 5, partie B, lots B0 à B8)

Fichiers : `lignee-etat.ts` (types, relecture), `ages.ts` (l'âge de chacun, ce qu'il permet), `lignee.ts` (règles, commandes, temps), `lignee-lire.ts` (lectures, chronique, alertes), `maisonnee-vie.ts` (où sont les petits et l'invité), réglages `donnees/lignee.ts`, façade `facades/lignee.ts`.

- **Seul, rien ne s'écrit.** `simulation.lignee` naît du premier geste du joueur (se promener, offrir, inviter, nommer sa maison) ; `Personne.vie.ne` s'écrit pour tous le jour où un conjoint ou un enfant arrive (`inscrireLesAges`). Avant, l'âge se lit par une formule et ne pèse sur rien ; toi, trente-cinq ans au plus. La lettre d'un parti est aussi une formule (`partiDeLAnnee`). `tests/simulation/ma-famille-identite.test.ts` compare jour par jour seize parties aux empreintes du code d'avant : ne les refais que pour une correction voulue ailleurs.
- **Deux meubles de plus** (`grande_paillasse`, `berceau`) sont dans `MOBILIER.ailleurs` : le marchand tire ses meubles par rang dans la liste, un de plus changerait tout son étal.
- **L'âge** : `interditParLAge` est appelé par `raisonBlocage` et par `ordonner` : aucun travail n'échappe à la règle. `vie.ouvrage`, `vie.marche`, `vie.faim` sont refaits chaque nuit à 3 h.
- **La cour** : `promisPossibles`, `barreDe` (baisse d'un point par jour, calculée à la lecture), `sePromener`, `offrirA`, `demanderEnMariage`, `fixerNoces`. Un ouvrier marche avec de vrais ordres ; quelqu'un d'une famille ou l'invité suit une formule (`enPromenade`).
- **Les noces** (`tenirLesNoces`, 15 h) : une ration par invité, sinon trois jours de plus. La dot sort de la bourse de la famille (`livre.piecesVersees`) ; par lettre, elle vient du dehors (`piecesVenues`). Le conjoint est une `Personne` `solde` sans contrat, avec `parente.conjoint`.
- **Un lit pour deux** : `litPourDeux` (1,40 m et plus) ; `litsVoulus` compte les lits qu'il faut.
- **Les enfants** : moins de huit ans dans `lignee.enfants` (une formule, celle des familles : `maisonnee()` les présente à `familles-vie.ts` comme une famille logée chez toi) ; ensuite dans `personnes`, sous le même identifiant. `bouchesDesPetits` : une demi-ration de trois à sept ans, prise à 19 h.
- **Leur visage** : `Vie.visage` est une graine ; `graineRessemblante` en cherche une qui a la peau d'un parent et les cheveux de l'autre.
- **Attention** : ces fichiers se chargent en rond avec `monde.ts` et `gens.ts`. Au premier niveau d'un module, n'y lis pas une constante d'un autre fichier de règles (`MINUTES_JOUR` y vaut encore `undefined`).
- **Lire** : `lireLignee`, `lirePromis`, `lireChronique`, `ageAffiche`, `questionsLignee` (ce qui fait repasser de ×5 à ×1). Alertes : elles portent `maFamille`.
- **Essais** : `unFoyer`, `uneFamille`, `uneVieilleFamille`, `laVeille`, `vieillir`, `donnerLAge` dans `src/jeu/banc/domaine.ts` ; `npm run essai -- --vue=mafamille`.

### La succession (B5, `succession.ts`)

- **Changer de personnage, c'est échanger des identifiants.** L'héritier devient `ID_JOUEUR`, l'ancien reçoit `aieul-N`. `renommerIds` parcourt TOUTE la simulation (clés, valeurs, fin d'une clé de travail), sauf `statut` et `donnePar`, qui sont des rôles. Un champ neuf qui range un identifiant de personne n'a donc rien à faire ; mais un champ où `'joueur'` serait un rôle doit s'ajouter à la liste des exceptions. `tests/simulation/succession.test.ts` cherche les restes.
- **La fin d'une vie** : `finTiree`, de 66 à 76 ans, écrite dans `Vie.fin` un an d'avance, et jamais par faim, froid ou fatigue. S'il n'y a que des enfants trop jeunes, elle attend les dix-huit ans de l'aîné ; sans enfant, un neveu arrive.
- **Qui n'est plus là** : une fiche courte dans `lignee.anciens` ; `lireAncien`, `lireArbre(etat, rang)`. La pierre (`pierre_souvenir`) est un objet ordinaire ; `lignee.pierres` dit de qui elle parle.
- **L'écran** guette `lignee.passage` (`maFamille.ts`), met en pause et l'explique.

### Le village vit (B6, `familles-lignees.ts`)

`nuitDuVillage(graine, familles, pas, reserves, place)` : une fonction pure, une fois par nuit, seulement si `familleFondee`. Les enfants s'ajoutent toujours à la FIN de `membres` (le lit suit le rang). `Membre.conjoint` et `Membre.nes` sont optionnels ; `Famille.derniers` empêche qu'un identifiant serve deux fois. Cent ans simulés dans `village-lignees.test.ts`.

### Couleurs (B7) et maladies (B8, `maladies.ts`)

`lignee.couleurs` : deux teintes et un dessin ; `couleursDuFanion` (toit), `creerFanion('a|b|dessin|taille')` (portes), `Apparence.lisere` (habits). `Vie.mal` : `reste` en jours sans soin, compté chaque heure ; `selonLAge` y met le quart d'ouvrage en moins.

## Aller vite : ce que la simulation retient

Dans une ville de 300 personnes, relire tous les meubles à chaque décision figeait le jeu. Les calculs lourds gardent donc leur dernière réponse. Une réponse gardée doit être EXACTEMENT celle qu'on aurait refaite : jamais une approximation, jamais « à peu près la même minute ».

- **Les listes du plan de travail** (`m.sim.stocks`, `personnes`, `taches`, `parcelles`, `fruitiers`, `marques`, `chantiers`) sont en lecture seule pour le compilateur. On ne les change que par `mettre`, `ajouterA`, `remplacer`, `retirer`, `raccourcir` (`monde.ts`), ou en posant une liste neuve : leur `version` suit toute seule.
- **`memoire()([…], calcul)`** garde un résultat tant que rien de `[…]` n'a changé. Y mettre tout ce que le calcul lit : des références (l'état est immuable), des nombres, et pour une liste du plan de travail la liste ET sa `version`. Jamais `m.etat.simulation` ni `vue(m).simulation` entière : prendre ses champs. L'heure (`m.sim.pas`) compte dès qu'on lit `inaccessibles`.
- **`memoireDe()`** : la même chose, une réponse par objet immuable (un chantier, une parcelle). **`cachetDe(m)`** : un nombre qui change au moindre changement du monde, quand on ne sait pas dire de quoi le calcul dépend.
- **`parEtat(lecture)`** : une lecture de l'écran, gardée avec les derniers états. Ce qu'elle rend ne se modifie pas : `readonly`.
- `vivresAssures` (`travaux.ts`) retient la réponse du PREMIER qui la demande dans la minute : ne pas l'appeler plus tôt ni pour quelqu'un de plus, l'ordre se verrait.
- `tests/simulation/memoires.test.ts` compare, à toute heure et après chaque geste, l'état dont on se souvient et une copie que le jeu n'a jamais vue. Toute nouvelle mémoire doit y passer.

## La chasse (chapitre 5, lots C6 et C7)

`simulation.chasse` (`chasse-etat.ts`) **n'existe pas** tant que personne n'a chassé ni rien fabriqué : rien ne se calcule, rien ne se tire au sort, et la partie est la même qu'avant, à l'octet près (`tests/simulation/chasse-identite.test.ts`). Aucun réglage à allumer. À l'écran seulement : `#eteins=chasse`.

- **Quelle bête** : `src/carte/gibier.ts`. La carte n'est pas retirée au sort. L'identité du groupe (`AnimalSauvage.id`) dit si des lapins sont des lièvres, des oiseaux des perdrix ou des faisans, des biches des chevreuils, un renard un loup, des sangliers un ours. Loup et ours redeviennent renard et sanglier si l'on bâtit à moins de 150 m.
- **Réserves du pays** : `fonds` (`{ reste, pas }`, calculées à la lecture). Elles bornent tout le pays, quel que soit le nombre de groupes et de chasseurs. Lapins et lièvres puisent dans celle des collets (`peche.gibier`).
- **Hasard** : `hacher(graine, essais, k, 617)`, à part de tout le reste.
- **Travaux** : `d:chasse/sortie/<id>` (une partie), `d:chasse/facon/<id>` (un équipement, un affût), `d:chasse/dresser/<chien>`. Demandes : `ordonner(etat, qui, { genre: 'chasser', groupe, moyen, gens? } | { genre: 'equiper', type, groupe? } | { genre: 'dresser', chien })`. `commanderEquipement(etat, type)` laisse aussi l'ouvrage à un homme du métier.
- **Ce qui empêche** (`refusGibier`, `preparer`) : le titre (rang 5), la saison, la réserve vide, la nuit, l'arme, les pointes pour le renard, l'affût pour le chevreuil à l'arc, les compagnons à portée de voix (partout avec le cor).
- **Butin** : porté par ceux qui étaient là, puis rangé comme le reste. Il passe par `prendreSonTour` et `emporter` (`metiers.ts`), parce que `gens.ts` réécrit la fiche de la personne en fin de minute.
- **Blessés** : `blesses`. La moitié de l'ouvrage pendant 96 h, 48 avec un soigneur. La santé ne baisse jamais : personne ne peut en mourir.
- **Le chasseur à la solde** (`partirSeul`) ne prend de lui-même que le petit gibier, à 220 m de chez lui, et s'arrête quand il est rare.
- **Trophées** : ils arrivent dans `simulation.ranges`, offerts, et se posent comme un meuble en réserve. Jamais au marchand (`MOBILIER.ailleurs`), jamais proposés à bâtir (`attend`).
- **À l'écran** : `src/jeu/moteur/fuite.ts` fait fuir les bêtes devant les gens (image seulement : les règles n'en savent rien) ; `src/rendu/nature/gibier.ts` les dessine ; `src/jeu/interface/chasse.ts` fait leurs menus ; `royaume/chasse.ts` la page.
- **Nombres** : tous dans `donnees/chasse.ts`. **Essayer** : `src/jeu/banc/chasse.ts` prépare un pays, noble ou non.

## La vigne et le vin (chapitre 6)

Aucun réglage à allumer. **`simulation.vin` est absent tant qu'aucun vin n'a été pressé ni acheté** (`ouvrirVin`) : d'ici là personne n'en boit, n'en réclame ni n'en perd, et la partie est la même au bit près. Fichiers : `vigne.ts` (son année), `treilles.ts` (les rangs), `vin.ts` (ce que fait le vin), `vin-etat.ts` (la sauvegarde), `facades/vin.ts` (ce que l'écran lit) ; nombres dans `donnees/vigne.ts` et `donnees/vin.ts`.

- **La vigne ne se plante qu'en rangs** (décision du créateur) : les `rang_vigne` du Jardin, au mètre, dans une ancienne partie comme dans une neuve. Il n'y a pas de culture « vigne » au pinceau. Tout est dans `treilles.ts` ; nombres dans `donnees/vigne.ts`. Un panier par mètre et par an sur une terre ordinaire (coteau 1,2 ; forêt et rive 0,8 ; humide 0,6). Pas de limite d'âge.
- **L'année** (`campagne` : du premier jour de l'hiver à la fin de l'automne) : `tailler_vigne` tout l'hiver et les quatre premiers jours du printemps (0,4 h par mètre ; pas taillé, trois cinquièmes du raisin ; à moitié taillé, entre les deux), `vendanger` tout l'automne (0,6 h par mètre ; en tout, quatre pièces de raisin par heure). Le raisin se pose à terre à mesure : l'hiver ne prend que ce qui reste sur les ceps.
- **Rien n'est imposé.** Leur travail (`f:<tracé>`) n'est PAS dans `tousLesTravaux`. Y vont : le vigneron à la solde du joueur, avant le reste (`rangDuVigneron`) ; qui n'a plus rien d'autre à faire, à moins de 60 m (`rangAuRepos`) ; et sur ordre, `{ genre: 'cueillir', exterieurId: <tracé> }`, depuis la fiche du rang.
- **Tout se compte par mètre de TERRAIN, jamais par tracé** (`simulation.treilles`, `treilles-etat.ts`) : `ceps` (en terre, avec leur campagne de plantation ; sans elle, de vieux ceps), `taille` et `vendange` de la campagne `an`. Un tracé dit seulement où le joueur veut de la vigne. Effacer et retracer, raccourcir puis rallonger, poser un rang sur un autre : jamais une grappe de plus. À la pose, `fauteTrace` refuse deux rangs l'un sur l'autre ou collés.
- **Planter est toujours un chantier**, même quand clôtures et haies sont gratuites (le jeu n'appelle pas `activerOuvrages`) : deux plants, une bûche et 0,3 jour de jardinier par mètre, dix mètres à la fois (`plantation`, `planterLeRang`). Allonger un vieux rang ne plante que les mètres ajoutés. Un rang ne se déplace pas (`deplacerTrace` refuse).
- **Arraché** : les ceps attendent six heures (`ote`, `DELAI_DEMOLITION`). Retracé avant, le rang revient tel qu'il était, vendange déjà cueillie comprise ; après, on replante, on paie et l'on attend un hiver ENTIER en terre : planté au cœur de l'hiver, il ne donne donc qu'à l'automne de l'année suivante. La fiche dit dans combien de jours (`joursAvantPremierRaisin`).
- **Ancienne partie** : à l'ouverture, `recenserVignes` tient tous les rangs déjà debout pour de vieux ceps. Ceux que l'on avait serrés pour décorer, à moins de l'écart que la pose exige aujourd'hui (`longeUnRang`), ne donnent que pour un : les autres restent, marqués `serre`, sans raisin ni ouvrage. `lireRang(etat, traceId)` dit où ils en sont ; `lireRangEnChantier`, ce qui reste à planter, pour le dessin. `metresAPlanter(etat)` : combien de mètres tracés ne sont pas en terre, pour le prix d'un tracé (`construire/ligne.ts`) et pour Refaire (`magasin.ts`).
- **Au tonneau** : on ne suit pas chaque tonnelet. `tenirVin` compare chaque heure ce qu'il y a à ce qu'il avait vu : ce qui s'ajoute est de l'année, ce qui manque est pris au plus jeune (vendu : un peu de chaque année, `vendreVin`). Il gagne à la vente (jamais dans l'avoir : vieillir ne fait pas monter de niveau) un dixième de valeur par an, le double au plus, là où `LIEUX_DU_VIN` le dit, et n'y perd rien. **Une cave s'ajoute dans cette table**, avec un nombre plus grand.
- **Pas de pressage sans tonneau** (décision du créateur, `placeDuVin`, `fours.ts`) : on porte le raisin, mais on ne presse que s'il y a où ranger toute la cuvée, une fois compté le vin qui traîne ou se fait déjà. Sinon le pressoir attend et le dit (sa fiche, les travaux arrêtés). Ni le raisin dans le pressoir, ni le vin dans la cuve, ni le tonnelet à terre qu'on va rentrer ne se perdent.
- **Dès le premier panier** (`allerSeuls`, `fours.ts`, `SEULS.raisin`) : à terre, le raisin perd un dixième par jour, et un rang de dix-sept mètres ne faisait jamais une cuvée. Le vigneron commence donc à remplir le pressoir tout de suite, comme le fromager son égouttoir. Sans vigneron, c'est la vendange qui le lance (`onVendange`) : le joueur qui cueille, ou qui en donne l'ordre, n'a rien d'autre à demander ; seul un pressoir à qui l'on a dit d'attendre reste vide. Dans le pressoir, rien ne se perd : ce qui ne fait pas une cuvée attend, d'une année à l'autre s'il le faut, et la vendange suivante le complète. La fiche le dit ; ce n'est pas un travail arrêté (`attendSaVendange`).
- **Pressoir ou four enfermé** (`clos`, `allerSeuls`) : un atelier que personne ne rejoint (`atteindre.ts`) ne commence pas quand un autre de sa sorte est à portée, et ne retient ni raisin ni charbon. Seul de sa sorte, il commence quand même, sans que l'on y porte rien : c'est par là que l'alerte dit ce qui le ferme. Un rang de vigne ou un arbre fruitier enfermé suit la même règle : sa fiche et « Agir » le disent.
- **Combien en planter** (`CONSEIL_VIGNE`, `VIGNE.metresPourPresser`) : dix-huit mètres, un peu plus que les seize paniers d'une cuvée ; dix-neuf si l'on vendange seul (`VIGNE.metresSeul`), car un panier se gâte à terre la nuit, avant le pressoir. Le tiroir, la ligne du prix (en dessous seulement : `metresPourPresser(etat)`, selon qu'un vigneron est de ses gens ou non, sans empêcher « Bâtir »), la fiche du rang et l'Aide le disent.
- **À table** (`vinATable`) : un verre (un vingtième de tonnelet) tous les six jours à la première aisance, chaque jour aux deux dernières. L'aisance (`aisanceDe`, 1 à 6, revue chaque soir) compte autant l'avoir que le rang. Un ouvrier, comme un cran plus bas ; pas avant quinze ans. En manquer ne pèse que sur la maison du joueur, dès la quatrième aisance, et seulement sur qui y a goûté : un peu d'entrain chaque soir, jamais sous la moitié ; oublié au bout d'un an.
- **Faute d'eau** (`vinFauteDEau`) : un verre n'ôte que la moitié de la soif. Trois verres tirés ainsi à la suite : un dixième d'ouvrage en moins jusqu'à la prochaine gorgée. La santé n'y perd rien ; l'alerte `vin_sans_eau` le dit. Un verre à table ne compte jamais.
- **En bouteilles** (`vin_bouteille`, `VIN.bouteille`) : recette du pressoir, un tonnelet et quatre `bouteilles` en donnent quatre (trois sans vigneron). `jamaisSeule` : sur ordre, ou pour une quantité à garder. `aCote` : elle se fait à côté de la cuve ; chaque atelier a donc deux places (`fourneeIci`, `memeCote`, `fours.ts`), et la fenêtre montre d'abord ce qui est à côté (`VueFour.fournee`), `etat` restant celui de la cuve. « Les deux » (`dabordPour`) ne promet jamais plus qu'une cuvée : au-delà, `direUneCuvee` dit combien demander. `mettreEnBouteilles` prend le plus vieux millésime, avec son âge (dix ans au plus : ce que le tonneau pouvait donner). `EtatVin.bouteilles` : leurs années, à part. Elles prennent un cinquième de valeur par an, jusqu'au triple, dans un casier à vin, un cellier ou une cave ; elles ne perdent rien nulle part (absentes de `RANGEMENT`), et `attraitDuRangement` les porte d'abord là où elles vieillissent. Un pays sans sable n'en a pas : le marchand ne vend pas de bouteilles vides.
- **Ce qui se boit d'abord** (`vinDeTable`, décision du créateur) : le tonneau tant qu'il en reste un verre entier dans un seul rangement du pays ; puis la bouteille la plus jeune, jamais sous ce que gardent les entrepôts (`gardeEnTout`). Tout passe par `libreDe`. Faute d'eau (`soif.ts`), jamais une bouteille.
- **À la fête** (`offreVin`, `vinDeFete`) : le joueur choisit, `aucun` d'avance. `ordinaire` : un dixième de tonnelet par convive, moitié plus d'entrain ; `meilleur` : des bouteilles entières, les plus vieilles, le double. Tous servis ou personne. `lancerFete(etat, choix)` refuse s'il en manque ; aux noces (`choisirVinDesNoces`, `EtatLignee.noces.vin`), on trinque alors à l'eau. À l'écran : `ligneDuVin` (`royaume/fete.ts`).
- **Les familles** en achètent selon le degré de leur maison (`VIN_FAMILLES`), à l'étal du joueur ou chez le boutiquier : +3 de bonheur, −3 si une maison aisée n'en trouve plus, jamais sous 40.
- **Le marchand** en apporte quatre tonnelets à son premier passage de chaque saison, à qui a de la vigne plantée, au moins un rang debout, ET s'y est mis : rangs plantés ou soignés, pressoir ou déjà du vin (`seMetAuVin`), et le rachète au prix de son âge.
- **À l'écran** : `lireVin(etat)` (millésimes, qualité, verres par jour, s'il manque) attend sa place dans Royaume ; `direLeVin(etat, objetId)` est déjà dans la fiche du tonneau. Dessins : planche `vin` de `scripts/apercu-chantiers.mjs`. Essais : `tests/simulation/vin.test.ts`, `vin-bouteilles.test.ts`, et la vue `vin` (`npm run essai -- --vue=vin`), dont les parties viennent de `src/jeu/banc/vin.ts`.

## Triche (pour essayer)

Tout tient dans `simulation.triche` (`triche-etat.ts`), facultatif. **Absent** : on n'y a jamais touché, rien ne se calcule, et la partie est la même qu'avant. Présent sans `allumee` : on a triché dans ce pays, c'est éteint ; le souvenir reste et se dit dans le Menu. Aucun rang n'est bloqué.

- `reglerTriche(etat, { allumee, vite, ouvriers, sansBesoins, gensSansBesoins })` ; `undefined` retire un réglage. Les autres commandes refusent tant qu'elle n'est pas allumée.
- `donnerRessource(etat, ressource | 'pieces', q)` : dans les réserves qui en veulent, la plus proche de lui d'abord, le reste en tas à ses pieds. Compté au bilan `depart`. `donnerCeQuiManque(etat, chantierId)` : tout ce que `devisChantier` dit manquant.
- **Plus vite** (`vite` : 5, 10, 20) : l'ouvrage et les durées (charger, poser…). La marche est plafonnée à ×3 (`MARCHE_TRICHE`). Un travail garde au moins une minute de jeu par étape.
- **Sans besoins** : faim, soif, sommeil, froid et fatigue restent à zéro, la santé pleine ; il ne s'arrête plus, n'entame pas les vivres et n'en emporte pas. Les bêtes : ni foin, ni grain, ni maladie. Les alertes de faim, de froid et de soif se taisent quand plus personne n'a de besoins. L'humeur (`moral`) suit son cours.
- `toutRemplir(etat)` : une fois, lui, ses gens et ses bêtes.
- **La marque** (`fois`, `avant`) : `direTriche(simulation)` donne « Triche utilisée 3 fois », montré dans Royaume, Mon rang, sans aucun effet. Compte chaque don, chaque « Tout remplir » et chaque effet que l'on allume ; ni l'ouverture du menu, ni l'extinction, ni un simple changement d'allure. Une partie d'avant ce compte, où un effet est réglé : « Triche utilisée », sans nombre (`avant`).

## Les lieux que l'on nomme : pas de pancarte, pas de nom

Une maison, une halle, un atelier seul dehors (`ATELIERS_DEHORS`), un enclos, un champ, une zone commune (`noms-lieux.ts`). La règle porte sur les lieux, jamais sur les gens : une famille garde toujours son nom. Tout tient dans `simulation.lieux`, facultatif ; **absent**, la partie est la même qu'avant.

- **Une seule fonction dit un nom**, à prendre pour toute phrase nouvelle ; la clé : `cleMaison(id)` (halles comprises), `objet/<id>`, `enclos/<id>`, `champ/<id>`, `zone/<id>`.
  - `nomDuLieu(etat, cle)` : dans une liste, « La Grande Halle » ou « Halle 2 ». `nomSurPlace` : sur le lieu lui-même, sans numéro, « Halle ». `sorteDuLieu` : ce que c'est, avec son numéro. `nomDonne` : le nom écrit par le joueur, ou undefined.
  - Au milieu d'une phrase : `leLieu` (« la Grande Halle », « la halle 2 »), `aCeLieu` (« Range la pierre » + « à la Grande Halle », l'espace compris), `leBatiment(etat, maisonId)`. Jamais `.toLowerCase()` sur un nom.
- **Le nom est rangé avec le lien de la pancarte** (`lieux.pancartes[id]`), et ne vaut que tant qu'elle est debout et à portée (`ecartAuLieu`) : l'ôter efface le nom **pour de bon** (`oublierNoms`, à chaque geste validé) : ni une neuve ni la même, ramenée, ne le rend, et la partie enregistrée ne le garde pas. Seul « Annuler » rend les deux, d'après l'historique (`rendreNoms`). `pancarteDuLieu`, `lieuDeLaPancarte`, `lieuxPossibles` (elle est à portée de plusieurs, et l'on n'a pas répondu), `rattacherPancarte`, `nommerLieu`, `essayerNom` (« 2 » si le nom est pris).
- **Aucune perte silencieuse.** `nomsPerdus(avant, apres)` : la pancarte ôtée ou éloignée, le lieu démoli, couvert par une halle, absorbé par un enclos voisin. `nomsReunis` : deux champs peints l'un contre l'autre. L'interface pose alors sa question (`../jeu/interface/nommer.ts`) ; enlever un champ, un enclos, une zone le dit dans la leur (`avecSonNom`). Un geste nouveau qui passe par `Partie.valider` est couvert ; une commande nouvelle, non.
- **Un mur ôté n'est pas une maison disparue.** Elle devient une enceinte, sous le même identifiant : son nom dort (`Liens.dort`) tant que sa pancarte reste là, et revient avec le mur.
- **Sur la carte, rien sans pancarte** (`../jeu/interface/lieux.ts`, `avecLieu`) : le petit menu d'un lieu n'a alors ni titre, ni renseignements, ni « Détails ». Ce que le joueur doit savoir pour ne rien perdre passe donc par une alerte ou par une ligne du menu, jamais par l'en-tête seul.
- **Les numéros** ne s'écrivent que le jour où un lieu s'en va (`suivreNumeros`) : les autres gardent le leur, et le sien ne resservira pas.
- **Les anciennes parties** : `offrirPancartes`, à l'ouverture, une seule fois (`lieux.offertes`). Une famille logée chez le joueur, un enclos qui avait un nom reçoivent une pancarte, qui ne rend rien si on l'enlève.
- **Un atelier nouveau, posé dehors** : l'ajouter à `ATELIERS_DEHORS` (`donnees/noms-lieux.ts`), avec « ce four ». Une sorte de lieu nouvelle : `lieuxDe`, `ecartAuLieu`, puis `contoursDuLieu` et `cibleDuLieu` (`../jeu/interface/lieux.ts`).
- Une ferme de chaque sorte, pour les essais : `src/jeu/banc/lieux.ts` ; à l'écran : `--vue=lieux`.

## Ce qu'un pays n'a pas (`pays.ts`)

Décision du créateur : pas de nouvelle source de chaux, mais on le dit. Aucune règle n'en dépend.

- **`manquesDuPays`** : `calcaire`, `gres`, `sable`, lus une fois sur la carte (massifs et rives). Sur soixante petits pays, vingt-neuf n'ont pas de calcaire.
- **`pasIci`** passe devant `OU_TROUVER` et `D_OU_VIENT` dans `ouTrouver` : partout où le jeu disait « cuis du calcaire », il dit que ce pays n'en a pas. Une matière de plus qui vient d'un gisement s'ajoute à sa table.
- **`direPasIci`** : la phrase entière, avant « Bâtir » (`selonLePays`, `interface/raisons.ts`). Elle passe devant le métier qui manque : inutile d'engager un maçon quand la chaux n'existe pas ici.

## Un avis qui cherche un métier (`avis.ts`, `gestion.ts`, `embauche.ts`)

- `Avis.cherche` (facultatif) : le métier que l'on cherche. À part de `Avis.metier`, qui dit qui peut PRENDRE une feuille. Son `travail` est vide, et `travailAffiche` l'ignore.
- `chercherMetier(etat, metier, pres)` écrit la feuille au babillard bâti le plus proche ; elle se cloue comme les autres. Clouée, le prochain journalier est de ce métier (`metierCherche`, dans `accueillir`), avant le forgeron et les métiers utiles ; plusieurs passent à tour de rôle. Refusé, l'avis reste. Engagé, ou un ouvrier qui prend ce métier : il s'en va (`trouve`).
- Il faut toujours un lit, des vivres et la belle saison (`attrait`) : la fenêtre de l'atelier le dit sous l'avis.

## La file d'un atelier (`fours.ts`, `fours-etat.ts`)

- `sim.fours.file` (facultatif) : les ouvrages qui attendent, à part des fournées. Un atelier n'a jamais qu'une fournée : `production.ts`, `travaux.ts` et `vueFours` comptent dessus.
- `commanderOuvrage(etat, { objetId, recette, combien?, pour? })` : atelier libre et tout sous la main, il commence, comme une fournée lancée à la main ; sinon il attend son tour, sa matière ou son artisan. Neuf lignes, neuf de chaque (`FILE_FOUR`).
- `avancerFile` : à la fin d'un tour, à chaque ordre et chaque heure, le premier dont tout est LIBRE commence (`dispoDe`, `production.ts` : ni ce que retient un chantier, une fournée, le feu, les bêtes, ni une quantité gardée). Entre deux heures, un atelier LIBRE relit sa file toutes les cinq minutes (`relireLaFile`), sauf si un ouvrage plus ancien attend la même matière : ce partage-là se fait à l'heure, après `servirLePlusAncien`. Il prend la place d'une fournée `auto` que personne n'a touchée. L'artisan qui travaille sans ordre laisse la matière de la file de son atelier.
- `Fournee.pour` : la personne choisie ; partie, prêtée ou incapable, l'ouvrage revient au métier. `Fournee.commande` : il reste d'autres tours du même ouvrage dans la file ; `annulerFournee` les oublie aussi, `finirAvecCelleCi` n'oublie qu'eux.
- Rien n'est apporté à ce qui attend : l'oublier, ou démolir l'atelier, ne rend rien.
- Sans file, tout se joue à l'octet comme avant : `tests/simulation/fours-identite.test.ts`.
- **« Le faire d'abord »** (`dabordPour`, `lireDabord`, `commanderAvecDabord`) : une seule matière manque, une recette du même atelier la donne, et tout le reste est là pour les deux ensemble. Deux lignes : le composant (`afin` : l'ouvrage qui l'attend), puis l'ouvrage, qui ne commence qu'après. Sauf ce qui se fait à côté de l'atelier (`aCote`) : il commence dès qu'il y a de quoi faire un tour (`tenuParSonComposant`). Ce qui en sort est noté `acquis` sur l'ouvrage : `dispoDe` ne le compte plus libre, et l'ouvrage passe le premier dès que l'atelier l'est. Oublier l'un n'efface pas l'autre. Une recette `ensemble` (les bijoux à pierre) peut manquer de plusieurs pièces : `Dabord.aussi` dit les autres, et « Le tout » commande une ligne pour chacune ; oublier l'une laisse l'autre se finir pour elle-même. Ce que l'on a déjà de cette matière est à lui dès la commande.
- **Mis de côté : une seule porte** (`cote.ts`). Pour se servir dans les réserves : `libreDe` (combien), `prendreLibre` (prendre), `retenuPour` et `direMisDeCote` (dire pourquoi non). Chantiers, outils, charrette, légendes, marchand, étal, cadeaux : personne ne prend ce qui est `acquis`. Une vente est refusée avec sa raison ; oublier l'ouvrage libère tout. `tests/simulation/cote.test.ts` refuse un fichier inconnu qui importe `prendre`. Le bois, les graines, le raisin et ce qui se mange ne se mettent jamais de côté.
- **Jamais gelé** (`tenirPromesses`, chaque heure) : si le composant est fini et qu'il en manque encore, on en refait ; si rien ne s'ajoute pendant `GARDE_AU_PLUS` jours (artisan parti, plus de minerai), on rend tout. Ce qui a été saisi ou perdu se raye (`rayerLesDisparus`).
- **Un ouvrage commencé qui n'a plus sa matière ou son artisan** laisse l'atelier à celui qui a tout (`sansRienAFaire`, `ceder`) : ce qu'on y avait porté revient à terre, il reprend la tête de la file et dit ce qu'il attend.
- **Le plus ancien** (`voulu`, `servirLePlusAncien`, `auPlusAncien`) : passé `ANCIEN` jours, ce qui est libre se garde pour lui, un seul ouvrage à la fois dans le pays. Les `GARDE_AU_PLUS` jours repartent à chaque pièce qui arrive, `GARDE_EN_TOUT` (12) jours en tout au plus : une barre par jour finit par en faire six. Tout rendu, il garde son ancienneté, mais les autres ont leur tour avant lui (`tenu`). La même chose commandée deux fois sert la première commande. Rendue faute d'avancer, une matière reste à tous pendant `ANCIEN` jours (`rendus`), et rien n'est remis de côté pour cet ouvrage avant qu'il arrive de ce qui lui manque (`manquait`). L'alerte dit « Si rien n'arrive, tu pourras t'en servir dans… » (`resteAGarder`) : c'est ce qui se passe.
- **Atelier fermé** (`atelierFerme`, `atteindre.ts` ; `neSertPas`) : personne ne peut s'y rendre. Rien ne s'y commence ni ne s'y commande, ce qui était mis de côté se rend dans l'heure, chaque ligne dit « Attend : un chemin », `VueFour.mal` et l'alerte disent pourquoi. La file reste : le chemin ouvert, elle repart. Artisan DEDANS au moment où l'on ferme : une pièce sans issue est dite fermée dès que quelqu'un d'autre en est coupé, même si l'artisan y est resté (rien ne lui parvient) ; il finit par sortir en ouvrant le mur. Une clôture basse, le boulanger l'enjambe ; une cour close peut tenir toute la ferme, et n'est pas dite fermée pour ceux qui y sont.
- **Le tissu promis ne s'use pas** (`commandeDe`, `partQuiSUse` dans `rangement.ts`) : dès qu'un ouvrage en demande, seul s'use ce que la file verrait libre en trop (`dispoDe`), et ce qui est privé, qui ne lui sert pas.
- **« Toi »** (`confieA`) est un ordre : le personnage y va même quand il ne prend plus rien de lui-même (`travailSeul`).
- **Un meuble précieux fait à l'atelier** (`meubleDAtelier`, `donnees/fours.ts`) : matières et jours de sa recette de meuble, son artisan obligatoire. Il ne commence que s'il y a de la place sous ce toit (`placeSousCeToit`, `mobilier.ts` ; sinon `attend: 'place'`), puis va en réserve (`rangerNeuf`) et se place avec `ressortirMeuble`. Pour en ajouter un : sa recette dans `RECETTES_FOUR`, son nom dans `D_ATELIER` et dans `OU_SE_FAIT` (`donnees/meubles.ts`) ; Construire dit alors où il se fait et n'en commence plus. La règle aussi refuse d'en poser ou d'en copier un neuf (`refusDAtelier`, `modele/meubles.ts`), sauf dans l'Atelier libre. Un chantier déjà ouvert à sa place dans une ancienne partie s'y finit.

## Un arbre planté grandit

Seulement ceux que le joueur met en terre : `Fait.plante` retient l'instant (minutes du calendrier) où le chantier s'achève. **Absent : adulte**, donc rien ne change pour les arbres du pays, ceux d'avant et ceux de l'Atelier. `VERSION_ETAT` ne bouge pas ; une version qui ne connaît pas le champ le perd et montre l'arbre adulte.

- `src/donnees/croissance.ts` : la table des six tailles (couronne, bois, souche, fruits, tuteur, vent) et `CROISSANCE` (4 ans, repos l'hiver, branches par année). `src/modele/croissance.ts` : le calcul, pur. `croissanceDe(etat, id)` est null pour un adulte : tout le code de toujours passe alors tel quel.
- L'hiver ne compte pas. Quatre ans contiennent quatre hivers : 152 jours de croissance, une taille tous les 30,4 (environ 38 jours de calendrier).
- Bois : `boisPlante`, la part de la taille. Une pousse n'en donne pas, et laisse de la terre nue plutôt qu'une souche. La part monte plus vite que l'âge : attendre rapporte toujours plus que couper et replanter (essai `arbres-grandissent`).
- Désigné mais intact, l'arbre continue de grandir et sa tâche suit (`suivreLesJeunes`, toutes les heures). Tombé, il ne grandit plus (`ArbreEntame.tombe`).
- Branches : `resteARamasser` en connaît le compte ; elles ne se ramassent qu'à l'arbre lui-même. Fruits, fleurs pour les ruches, vent des moulins : la même table.
- **Son pied garde dès le premier jour la place de l'adulte** (`rayonPied`, 40 cm au plus) : on ne bâtit donc jamais là où il finira, et la grille de marche ne dépend pas de l'heure. La couronne passe au-dessus des toits, comme toujours.
- Arraché à la main, on se souvient de lui (`Fait.enTrop`) jusqu'à ce que l'on rouvre la partie (`oublierLesDisparus`) : « Annuler » rend le même arbre, avec son âge et son reste de bois, adulte s'il l'était. Il ne rend rien quand on l'arrache : rien à compter. Déplacé, il garde aussi son âge ; copié, c'est une pousse. Posé mais pas encore planté, il ne se coupe pas (`preparer`).
- Près d'un moulin à vent, la ligne du prix prévient avant « Bâtir » (`prendraLeVent`).
- **La soif** (`arbres-eau.ts`, réglages dans `CROISSANCE.soif`) : la terre d'un jeune arbre garde l'eau 3 jours après la pluie, la neige, un seau ou la plantation ; ensuite il ne grandit plus qu'à un cinquième. `Simulation.jeunes` ne retient que l'instant où la terre sèche, le retard et l'année trop sèche pour des fruits ; la taille se calcule toujours (`croissanceAu`, son âge moins le retard). Le retard ne dépasse jamais le tiers de sa croissance : six ans au pire. Absent, sans cultures ou sans météo : personne n'a soif.
- **Un seul travail pour tous**, `w:arbres` (« Arroser les jeunes arbres »). Comme l'arrosage des champs, seulement pour ses gens : le personnage n'arrose jamais rien sans ordre (décision du créateur). Seul, une ligne d'Aujourd'hui (« On t'attend », alerte `arbres_soif`, niveau `info`) dit qu'ils ont soif. Un seau pour 6 arbres (`activite.reste`), du plus proche au plus proche (`activite.vers`), deux personnes au plus. Un arbre que l'on n'atteint pas s'oublie une heure (`w:arbre/<id>`), sans bloquer les autres. **Chaque arbre est son propre lieu** (`horsDAtteinte`, `atteindre.ts` ; `lieuFerme` ne juge donc pas ce travail) : un arbre ou une eau enfermés ne se proposent pas, l'ordre est refusé d'avance avec son remède, et les autres arbres s'arrosent. Enfermé lui-même loin de l'eau, il le sait aussi d'avance (`enfermeLoinDe`). En dernier recours, quand on ne le sait qu'en essayant, on s'assure d'aller jusqu'à lui avant de partir au puits ; une eau que l'on ne rejoint pas s'oublie de même pour tous les arbres (`w:eau/x,y`), et l'on prend la suivante.
- **L'ordre** `{ genre: 'arroser_arbre', exterieurId }` (clé `w:arbre/<id>`), pour lui ou l'un de ses gens : cet arbre d'abord, puis les assoiffés à moins de 20 m jusqu'au fond du seau, et c'est fini. `refusArroserArbre` dit pourquoi non ; `ordreDArroser` dit si la ligne a lieu d'être.
- **Un champ assoiffé passe avant les arbres** pour ses gens, si loin qu'il soit (`champAArroser`) : le champ peut perdre de sa récolte, l'arbre seulement du temps. Déjà parti aux arbres, on finit son seau.

## Louer et vendre une terre peinte (`louer-vendre.ts`)

- Une zone `louer` ou `vendre` libre est examinée par `accueilDe` : une maison du joueur tout entière dedans (`loger`), sinon le plus grand rectangle libre (`coinDeMaison`, puis `installer`). `raison` : pourquoi personne ne la prendra. Gardé une heure.
- `zonePour` choisit, parmi les zones qui vont à une famille, celle de son rang d'arrivée ; `lireOffre` la montre, `accepterFamille` conclut et marque la zone (`famille`, `leurMaison` si elle a bâti en location).
- `terre.loyer` : le loyer d'un an convenu ; `tauxPour` en fait une part de ce qu'elle gagne. `terre.refus` : le pas de leur dernier refus de revendre.
- `tenirLesPrises` (chaque heure, par `tenirTerres`) rend la zone d'une famille partie. `empieteSurUneZone` garde les zones prises ; une famille d'avant les zones, sans zone, garde les règles d'avant.
- Essais : `tests/simulation/louer-vendre.test.ts`, `tests/interface/louer-vendre.test.ts`.

## La mise à jour des maisons

Réglage `simulation.demeures`, posé par `activerDemeures` ; ÉTEINT (`MAISONS_BRANCHEES`) tant que ses lots ne sont pas réunis, `#allume=maisons` pour l'essayer. Absent, la partie est la même qu'avant, au bit près. Une maison sans entrée dans `soins` est NEUVE : une ancienne partie ne trouve donc aucune maison abîmée. Fichiers : `demeures-etat.ts` (types, relecture), `demeures.ts` (l'interrupteur, les lectures), `facades/demeures.ts` ; nombres dans `donnees/demeures.ts`. `auNiveau`, sur les gens, les tas et les meubles, est le niveau d'une maison ; `etage` reste celui de la mine. Une place par lot dans `EtatDemeures`, relue dans son propre fichier (`creusements-etat.ts`, `lanternes-etat.ts`, `incidents-etat.ts`). Une maison qui change de numéro garde son âge (`suivreSoin`, `accorderSoins`). `VERSION_DEMEURES` (`src/jeu/contrat.ts`) : à 7, une page restée sur l'ancienne version refuse ces parties au lieu d'en effacer les étages. Consignes des lots : `docs/lots-maisons/`.

### Les sept meubles neufs, les présentoirs, et « Ranger »

`src/donnees/richesses-meubles.ts` (fiches, recettes, niveaux, nombres) et `meubles-riches.ts` (ce qu'ils font). Cachés tant que `simulation.demeures` est absent (`MEUBLES_MAISONS`, `estOffert`).

- CHAQUE RICHESSE EST UNE FICHE : `poele`, `poele_bon`, `poele_beau`, `poele_superbe`. Prix, place, repos, vente, réserve et saisie se lisent partout d'après `type` : aucune richesse ne se perd. `richesseDuMeuble(m)` dit laquelle, 0 à 3 ; pour une vieille lanterne, `MeublePose.richesse`. `sorteRiche(type)` : le meuble et sa richesse ; `familleDe(type)` : les quatre comptent pour une seule sorte (beauté, prestige). Aucune ne s'améliore sur place.
- Prix et temps 1, 2, 4, 8 fois le simple (`FOIS`) ; repos, place ou chaleur + 5, 10, 15 % (`MIEUX`).
- Lits superposés : `placesDuLit(type)` vaut 2. Tout ce qui compte des lits compte des places (`parPlace`) ; `litsPleins` dit ceux où il n'y a plus personne à mettre ; `quiDortLa(etat, id)` rend les deux.
- Poêle : un feu (`categorie: 'cuisson'`), où l'on ne cuit rien (absent de `FEUX`), qui brûle la moitié du bois (`partDuBois`). Bâti sur place, il ne se range ni ne se vend.
- `gardeParLeChat(etat, ici, maisonId)` : pour les souris du lot 5. `monteeDeCharge(etat, maisonId)` : combien de fois plus vite une charge monte au grenier, pour le lot 1. ÉCRITES ET ESSAYÉES, PAS ENCORE APPELÉES : ni souris ni grenier ici.
- La poulie s'accroche dehors seulement (`src/modele/poulies.ts`). Le paravent arrête la lumière (`src/jeu/moteur/ecrans.ts`).
- Présentoirs : dans `SE_VOIENT`, à l'unité près. Le comptoir et le râtelier double montrent aussi, comme le râtelier à outils, les outils que personne ne tient.
- `lireRanger(etat, id)` : le bouton « Ranger » du petit menu ; null, pas de bouton.

### Lanternes, et le noir des sous-sols

`lanternes.ts`, nombres dans `donnees/lanternes.ts`. Rien sans `simulation.demeures`.

- Le meuble `lanterne` du joueur s'épuise : 1, 2, 4 ou 7 nuits selon sa richesse. Posé dehors, il brûle toute la nuit. Dans une maison, seulement quand quelqu'un est éveillé dans sa pièce et qu'il y fait noir ; le joueur peut choisir « Toute la nuit » ou « Éteinte » (`reglerLanterne`, `lireLanterne`, `ResteLanterne.quand` ; carte : `src/jeu/interface/lanterne-fiche.ts`). Ce que l'on voit éteint : `lanternesEteintes`. Personne ne l'emprunte. `demeures.lanternes` garde les heures qui restent (absente : pleine), même rangée. Vide, posé, il prend une bougie en réserve dès qu'il doit servir ; sans bougie, il s'éteint et une alerte le dit. Encore en chantier, chez une famille, au jardin : rien ne s'épuise.
- La place « Lumière » (`placeLumiere`, `equiperLumiere`, `oterLumiere`, `prendrePosee`) : `Personne.lumiere` est l'identifiant d'un meuble qui RESTE dans `ranges`. Départ, mort, avoir, prêteur et place sous le toit n'ont donc aucune règle à part ; `aPlacer` ne la propose plus. Elle s'allume sous terre (`auNiveau` < 0) et dehors la nuit, et ne s'use qu'allumée. Une torche dure une demi-nuit, puis repart avec une paille.
- `tenirLumieres` (chaque minute) : ses gens qui n'ont rien, ou rien qui marche, prennent la meilleure lumière libre de la réserve et la gardent. Le joueur choisit la sienne. Qui la regarnit ne prend que là où il a le droit (`peutSeServir`) ; une posée se regarnit dans toutes les réserves du joueur.
- `Personne.eclaire` : sa lumière brûle en ce moment ; c'est ce que lit `lumierePortee`. Dehors : de 20 h à 6 h (`faitNuit`), debout, ni sous un toit ni dans la montagne. Aucun réglage : elle s'allume toute seule dès qu'il fait noir là où l'on est.
- `Personne.bougies` (`bougies.ts`) : celles qu'il a sur lui pour sa LANTERNE, cinq au plus, sans celle qui brûle. Vide, elle en prend une là, jamais de loin dans la réserve. Quand il n'en reste qu'une, l'activité `garnir` l'envoie à la réserve la plus proche où il a le droit : entre deux ouvrages seulement (`chercher`, `gens.ts`), et un ordre l'interrompt ; il ne prend rien avant d'y être. Comptes comme les habits : `utilise` quand il prend, `rendu` quand il rend (lanterne ôtée, départ, mort), rien quand elle brûle ; `avoir.ts` les compte. Une torche se refait toujours d'une paille de la réserve, une lanterne posée d'une bougie.
- `Personne.noir` : sous terre, ni lumière à soi, ni lumière posée dans la pièce. On marche et on travaille deux fois moins vite, jamais moins.
- Autres portes d'entrée : `lumierePortee`, `lanternesEteintes`, `resteDeLanterne`, `dureeDe`, `porteeDeLumiere`, `qualiteLanterne`.

### Ce que les lumières éclairent (`src/jeu/moteur/murs-lumiere.ts`)

- `couper` : une lumière s'arrête à la face cachée du premier mur, et passe par les portes autant qu'elles sont ouvertes. Muret et poteaux n'arrêtent rien ; une fenêtre arrête. Sous un toit fermé, rien de ce qui passe une porte ne se voit, et la lumière du dehors ne monte pas sur le toit. Lampadaires, torches et lueur du personnage compris, avec le réglage seulement : éteint, le moteur ne coupe rien, comme avant.
- Pour un meuble qui arrête la lumière (paravent) : `ecransDe(pose, traits)`, à mettre dans `Murs.ecrans`. Pour un feu enfermé qui sort par ses ouvertures (poêle) : `feuParOuvertures(pose, feu, demi, baie)`, une lumière par côté.
- `noir.ts`, avec le réglage seulement : `Affichage.etage` d'une maison, `n` < 0, met le moteur dans le noir (−1 : on devine ; −2 : rien). `vif` fait danser le bord d'une flamme, beaucoup quand elle est nue, peu derrière une vitre.

- À raccorder quand les vrais sous-sols arrivent (lot 2) : `noirDe` lit aujourd'hui `Affichage.etage` ; `arreterAuxMurs` (`moteur.ts`) ne garde aucun mur sous −1, ce qui est voulu pour la mine seulement ; et la vue `noir` montre un niveau par un détour.
- Vue d'écran : `npm run essai -- --vue=noir`. Vitesse, la nuit, sur le banc de la fête (`npm run mesure -- --scene=fete --moments=nuit --modes=camera`) : 28 images par seconde avant ce lot, 28 réglage éteint et 27 à 28 allumé (finesse fixe, carte graphique imitée) ; processeur ralenti quatre fois, 19 partout. Cent lampadaires et six maisons : 24 à 26 avant, 23 à 25 allumé. Vingt personnes dehors, une lampe chacune : 33 sans lampes, 21 à 23 avec. Tout ce qu'on ajoute aux programmes des lumières (`DANSE`, `src/jeu/moteur/gl.ts`) se remesure.
L'or et les réserves que l'on voit (`tresors.ts`) : les pièces restent UN SEUL nombre (`Simulation.pieces`). `lireOr` dit seulement où les montrer, à la pièce près : les coffres d'abord (exactement ce que `piecesALAbri` protège), puis les sacs, puis les tas, puis sur soi. Rien n'est « dans » un coffre, donc rien ne se perd ni ne se double quand on l'ouvre, le déplace, le range ou le vend. Les BIJOUX et les PIERRES d'un coffre d'argent sont, eux, un vrai stock (`CAPACITES_MAISONS`, `src/donnees/meubles.ts`), et le prêteur n'y touche pas (`auCoffre`). La contenance d'un meuble se lit par `capaciteIci(etat, type)`, jamais par sa fiche : maisons éteintes, elle rend la fiche ; allumées, le tonneau garde 18, la caisse 40. `reservesVues` est ce que le dessin reçoit, meuble par meuble ; `MEUBLES_MAISONS` : les meubles neufs, cachés tant que le réglage est absent. Essais : `tests/simulation/tresors.test.ts`, `tests/dessins/reserves-pleines.test.ts`, vue `reservespleines`.
