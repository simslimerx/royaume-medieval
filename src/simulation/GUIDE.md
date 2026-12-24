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
- Un gué compte 70 m de détour en plus (`DETOUR.gue`) et se passe lentement ; jamais l'hiver, ni tant qu'il reste de la glace. S'il est surpris au milieu, il finit de passer.
- Au cœur de l'hiver (`Climat.gel` d'au moins 0,95, `GEL_PORTEUR` : quatre jours environ), une RIVIÈRE gelée se traverse n'importe où, lentement. Jamais un lac ni la mer. Tant qu'elle paraît prise sans porter (ou ne porte plus), un toucher de l'autre côté le dit une fois par trajet : « La glace ne porte pas encore : il fait le tour. », « La glace cède : … » (`v.avis`, ou `avisJoueur` si cela arrive en route). Surpris par le dégel, il finit de traverser, ou regagne la rive s'il était arrêté.
- Il n'enjambe une clôture basse (piquets, tressée, muret de pierre tracé) que s'il n'y a aucun autre chemin, et l'avis le dit. Jamais une haie, une palissade, une grille, ni un muret de l'outil Mur.
- Un puits, un banc, une fontaine, un meuble, un tronc : il va juste à côté, du côté d'où il vient, sans avis.
- Quoi qu'on bâtisse, pose ou déplace sur lui, il est poussé aussitôt à côté, même temps arrêté (`degager`), de préférence là d'où il peut encore aller partout. `placerJoueur`, appelé à l'ouverture, répare de même une partie enregistrée alors qu'il était dans un mur : passe toujours son résultat à `passerLeTemps`.
- Enfermé pour de bon, il bouge à l'intérieur, et l'avis dit d'ouvrir un passage.
- Endroit inaccessible, dans la brume, dans l'eau : il va au plus près, jusqu'à 150 m autour.
- Calcul borné (`PART` dans `promenade.ts`) : 4 000 cases au toucher, puis 3 000 par minute de jeu ; 30 000 en tout, au-delà il s'approche et le dit.

### Pas géré

- Les lieux à découvrir (ruines, tour, cercle de pierres) ne l'arrêtent pas, sauf la grotte, qui est dans la montagne. Le vieux pont se traverse.
- Il n'y a pas de pose pour enjamber, ni pour marcher dans l'eau ou sur la glace : il marche, plus lentement dans le gué, à la même allure par-dessus la clôture.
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
- Arbre : couper chez soi, ramasser des branches partout. Rocher : casser chez soi, ramasser des pierres partout. Buisson : ramasser des baies l'été et l'automne, débroussailler chez soi. Souche : arracher. N'appelle plus le `debroussailler` ni l'`enleverSauvage` immédiats du modèle dans ces parties.
- **Annuler** : `annulerTache(etat, tacheId)`. `annulerOrdres` seul ne suffit pas : la chose reste désignée, et il y reviendrait de lui-même.
- **Un endroit s'épuise** : après 4 branches, 3 pierres ou 4 baies, l'action est refusée, `raison` dit « On a déjà tout ramassé ici : reviens dans 3 jours. » et `revient` donne ce nombre. Il se regarnit en 4 à 8 jours selon la chose (`REGARNIR`, `donnees/travaux.ts`). Ramassé à moitié, il propose le reste.
- **À mesure** : les branches, les baies et la moisson s'ajoutent à la bande pendant le travail, pièce par pièce ; le bois d'un arbre, d'un coup à la fin.
- **Pendant le travail** : `ouvrageDuJoueur(etat)` rend `{ phrase, genre, avancement?, tacheId?, ou, suite }`, ou null. `tachesMarquees(etat)` donne tout ce qui est désigné, à marquer sur la carte.
- **Toucher le sol en plein travail** (`allerA`) : il y va, y reste une heure de jeu, puis reprend. L'ordre n'est pas perdu.
- **Tout seul**, sans ordre, il range ce qui traîne et s'occupe des champs.
- **Alertes** (`alertes(etat)`) à ce palier : `ordre:` (l'ordre est impossible, et pourquoi), `travail:` (pas de réserve, pas d'outil, pas de graines…), `outil`, `champ:`, `oisif`, `enferme:`. Ni faim, ni froid, ni hiver. Un ordre impossible se lit aussi par `avisJoueur`, comme un trajet impossible : ne le dis qu'une fois.
- Champs : voir « Brancher les champs ».
- Terrain : `agrandirTerrain` du modèle, comme aujourd'hui. Pas `acheterTerrain`.

### (b) Moteur

- **Poses**, déjà dans `gens(etat)[i].dessin` : `bucheronner` (arbre), `piocher` (rocher), `cueillir` (ramasser, désherber), `becher` (bêcher, souche), `semer`, `faucher` (débroussailler, récolter), `scier` (outil de bois), `porter` avec `objetPorte` quand il est chargé.
- **Arbre que l'on abat** : `tachesMarquees(etat)` donne `tache.sauvageId` (ou `exterieurId`) et `abattage`, dès le premier coup : `{ debout, entaille, ebranche, debite, angle }`. Cache alors l'arbre du décor. `debout` : `creerArbreEntame(type, entaille, …)`. Sinon : `creerArbreCouche(type, { ebranche, debite, … })` tourné de `angle`. Pour un rocher, `creerRocherExploite(avancement, …)`.
- **Fini** : l'arbre quitte `sauvagesDuBloc` (ou `etat.exterieurs`), une souche paraît dans `marquesAuSol`, un tas dans `stocks`. Tout cela à la même minute.
- **Ce qui se ramasse, à montrer au sol** : `aRamasserAuPied(etat, sauvage)` rend `{ ressource, part, quantite }`, ou null. `part` va de 1 (rien de pris) à 0 (tout est pris), puis revient d'un coup à 1 après quelques jours.
  - Tous les arbres sauvages ont des branches, en toute saison. Tous les rochers ont des pierres, sauf l'hiver. Tous les vrais buissons (`estBuisson`) ont des baies, l'été et l'automne seulement. Hors saison, `part` vaut 0 : ne montre rien. Fougères, herbes et roseaux : null. Les arbres et rochers plantés par le joueur n'ont rien.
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
- Il n'enjambe pas de clôture pour travailler, contrairement à une promenade.
- L'arbre couché ne barre pas le chemin, et ne pousse pas de côté ce qui l'entoure.

## Brancher les champs

Actif dès le palier `recolte`. Semer, voir pousser, moissonner : le personnage s'en occupe de lui-même dès que le champ est tracé.

### (a) Interface

```ts
const t = trierChamp(etat, cases, culture);     // à chaque mouvement du doigt : { bonnes, refusees: [{ x, y, raison }], valide, raison?, jours, graines }
const r = creerChamp(etat, cases, culture);     // au lever du doigt, même règle. r.parcelleId, r.avis si des cases ont été laissées
```
- **Où** : cases de 1 m peintes, sur sa terre seulement, 4 m² au moins, 400 au plus. Refusés, avec leur phrase : terre d'un autre, champ déjà là, eau et roche, chemin peint ou pont, moins de 50 cm d'un mur, arbre ou rocher, objet posé. Une clôture et un épouvantail ne gênent pas. `raison` se montre près du doigt.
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

- `champs(etat)` : `mur` pour « Mûr dans N jours », absent si le gel passera avant (`perdu` : « Le gel viendra avant »). `recolte` : ce qu'il donnerait en l'état. `raison` : pourquoi rien ne s'y fait.

### Règles et limites

- Blé : semé au printemps ou en été, 18 jours. Légumes : printemps ou été, 10 jours. Le gel tue tout ce qui n'est pas moissonné ; mûr, un champ attend 12 jours.
- Oiseaux : un dixième de la récolte environ sans épouvantail (`OISEAUX`), le jour, hors de l'hiver.
- Un chemin peint, un objet posé ou une maison dont les murs sont levés prend la place des cases, sans retour, même si on l'annule ensuite. Une souche ne gêne pas.

## Brancher le morceau 3 : le jeu entier

```ts
const r = commencer(etat, { nom? });            // à l'ouverture d'un pays, à la place de commencerRecolte ; puis preparerMarche(r.etat)
```
Sans effet si c'est fait. Un pays du palier `recolte` garde tout : personnage, stocks, champs, souches ; pas de second baluchon ; ce qui est bâti est fini, et ne rend rien si on le démolit. `besoinsActifs(etat)` devient vrai.
**Répit** : un pays déjà entamé a dix jours, ou jusqu'aux premiers légumes du printemps s'il est tard dans l'année, pendant lesquels faim et froid gênent sans affaiblir. L'alerte `repit` le dit. Un pays neuf n'en a pas besoin.

**Ce qui est un chantier** : maisons, hutte, meubles, feux, objets du dehors, plantations. **Ce qui reste gratuit et immédiat** : murs libres, clôtures et haies, sols et chemins, ponts, portails (`IMMEDIATS`). Tracer, déplacer et annuler se font comme avant, avec les commandes du modèle.

### (a) Interface

- **Jauges** (`etat.simulation.personnes`, celle dont l'`id` est `ID_JOUEUR`) : `besoins.faim`, `.sommeil`, `.froid`, `.repos` (0 tout va, 1 à bout), `sante` et `moral` (1 au mieux).
- **Alertes** : `alertes(etat)`, une fois par seconde. Les graves toujours visibles. Ce sont elles qui sauvent un débutant : `nourriture`, `toit`, `feu`, `bois`, `provisions`, `gel:`, `oiseaux:`.
- **Un chantier touché** : `chantierDe(etat, id)` : `nom` de l'étape, `avancement`, `materiaux` (`voulu`, `apporte`), `raison`. Boutons : « Bâtir » `ordonner(etat, ID_JOUEUR, { genre: 'chantier', chantierId: id })` et « En priorité » `prioriser(etat, id, 3)`. Les matériaux y sont portés tout seuls.
- **Ordres sur soi** : `{ genre: 'manger' }`, `{ genre: 'dormir' }`. Garnir le feu : `{ genre: 'porter', ressource: 'bois', de, vers }`, où `de` et `vers` sont des `id` de `stocks(etat)` (le feu est de genre `foyer`). Tout cela se fait aussi sans ordre, au bon moment.
- **Conseiller un modèle** : `faisable(etat, { genre, type })` rend `{ possible, raison? }`. `genre` : `mur`, `cloison`, `sol`, `toit`, `porte`, `fenetre`, `meuble`, `exterieur`. À montrer sur les cartes du tiroir ; rien n'est interdit, le chantier attendrait. Seul, on sait faire `volet_bois`, `porte_planches`, murs de `bois` ou de `torchis`, toit de `chaume`. Garde `volet_bois` comme fenêtre par défaut (`session.styles`), et passe toujours le `style` à `poserOuvertureAuPoint` : sans lui, le modèle choisit une fenêtre à croisillons, qui demande du verre.
- **Démolir** : la moitié des matériaux revient, six heures de jeu plus tard. D'ici là, annuler ne coûte rien.
- **Lettres** : `lettres(etat)` ; une nouvelle dont `lue` est faux : annonce « Une lettre t'attend », et `lireLettre(etat, id)` à l'ouverture. Trois lettres : bon de terrain (400 m², au premier matin après le début), première moisson et première maison (100 m² chacune).
- **Dépenser les bons** : pinceau du terrain avec `devisAchat(etat, cases)` pendant que le doigt peint (`offerts`, `resteDuBon`, `pieces`, `assez`, `raison`) et `acheterTerrain(etat, cases)` au lever, À LA PLACE de `devisTerrain` et `agrandirTerrain`. Solde : `etat.simulation.terrainOffert`.

### (b) Moteur

- **Maison** : `etapeMaison(etat, id)`. `finie` ou `transforme` : `creerMaison`, entière (on y habite pendant les travaux). Sinon `creerMaisonEnChantier(plan, r.dessin)`.
- **Hutte** : `creerHutte(graine, { avancement: chantierDe(etat, id)?.avancement ?? 1, modele })`.
- **Meuble ou objet encore en chantier** : absent de sa place, à montrer en transparence. Pendant l'étape `ouvrage`, on le fabrique au point `x`, `y` du chantier ; à l'étape `pose`, il y attend, puis `gens` a le travail `poser`.
- **Feu** : `feux(etat)` rend `{ objetId, etat: 'allume' | 'garni' | 'vide', plein }`. `creerFeuDeCamp` ou l'âtre flambe si `allume`.
- **Gens** : `dessin` porte déjà la bonne pose : `marteler`, `scier` ou `becher` selon l'étape du chantier, `dormir_lit`, `manger_debout`, `chauffer`, `grelotter`, `fatigue`. `signe` : `{ besoin: 'faim' | 'froid' | 'sommeil' | 'repos', grave }`, à dessiner au-dessus de la tête, absent quand tout va.
- **Messager** : une personne de plus dans `gens`, `statut: 'libre'`, qui arrive à pied, remet et repart. Rien de spécial à faire.
- **Fréquence** : `gens` à chaque image. `chantiers`, `champs`, `feux`, `tachesMarquees`, `alertes` : quand `etat.simulation` change et au plus quelques fois par seconde.

### (c) Page Royaume

`besoinsActifs(etat)` fait réapparaître jauges, santé, entrain, logements et « Il manque un lit ». Ajoute l'étape sur dix des maisons (`etapeMaison().numero`), les provisions en jours, les lettres reçues. Le messager n'est pas un habitant.

### Les pièges d'un débutant, et ce qui l'en sort

| Piège | Ce qui le prévient |
|---|---|
| Baluchon vide vers le jour 12 | alerte `nourriture`, dès six jours d'avance, avec quoi faire aujourd'hui |
| Toutes les graines au blé | les légumes sont servis d'abord |
| Pas de toit ni de feu à l'hiver (jour 38) | alertes `toit` et `feu` vingt jours avant ; par temps froid, le feu passe avant tout ouvrage |
| Du blé, mais pas de feu | alerte `cuire` |
| Une fenêtre à verre, un meuble de planches | `faisable` avant, `raison` du chantier après |
| Plus d'outil | alerte `outil` ; il en taille un en bois tout seul |

Mesuré sur 40 pays, première année : sans régler aucune priorité, personne ne tombe à bout. En ne regardant que tous les quatre jours non plus. Celui qui abandonne tout au bout de cinq jours tombe à bout de forces en hiver, sans mourir, et se relève au printemps.

### Coût et limites

- Règles : 0,01 ms par image en moyenne, 0,1 ms dans 99 images sur 100, quelques millisecondes au pire. `trierChamp` sur 400 cases : 1,5 ms. `alertes` : 0,3 ms.
- Des murs libres que l'on referme en maison redeviennent un chantier : ils avaient été gratuits.
- Un sol changé dans une maison finie est gratuit, comme dehors.

### Le temps et « Annuler »

- `passerLeTemps` (modèle) ne crée pas de pas d'annulation. « Annuler » ne défait jamais ce que les gens ont fait. Le contenu d'une réserve enlevée tombe à terre.
- Un pas vaut une minute de jeu ; dix petits appels à `avancer` donnent exactement la même chose qu'un grand.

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
- **Autres lettres** : le messager peut porter d'autres `Lettre.genre` (nouvelles, commandes, impôts du seigneur).

## Chantiers

L'état du jeu contient ce que le joueur VEUT (maisons tracées, meubles et objets posés) ; la simulation retient ce qui est FAIT (`faits`, `batis`). Le joueur trace, pose, étire et annule avec les commandes habituelles du modèle, sans rien appeler de plus.
- **Quand le temps passe**, ce qui manque devient un chantier. Ce qui est en trop est démoli au bout de six heures de jeu (`DELAI_DEMOLITION`) et rend la moitié de ses matériaux, jamais le travail ; ce qui fut bâti gratuitement ne rend rien. D'ici là, annuler ne coûte rien. L'ancien mur tient tant que le nouveau n'est pas monté ; une maison rouverte garde tout jusqu'à ce qu'on la referme. Agrandir une maison garde ce qui est bâti et ne demande que le reste. Déplacer ne coûte rien.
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
- **Manger** (`NOURRITURE`) : chaque aliment a ses rations et son goût, cru et cuit. Le blé, la viande, le poisson, le riz et la farine demandent un feu garni à moins de 40 m de la réserve. Un repas mêle trois aliments. Bon, cuit et varié, il fait monter l'entrain (`moral`), qui change l'ouvrage de -12 % à +8 %.
- **Le sac** du baluchon (`baluchon: true`) garde 40 unités de vivres et de graines au sec, et reste une réserve. À terre, on perd 2 % par jour.
- **Ramasser partout, couper chez soi** : `glaner` marche sur toute terre découverte ; abattre et casser demandent de posséder l'endroit.
- Quand il reste moins de quatre jours de vivres, récolter passe devant tout le reste.
- **On récolte à mesure** : ce qu'on ramasse et ce qu'on moissonne tombe à terre au fil du travail. Interrompu par l'hiver ou par un ordre, on garde ce qui est fait. Un arbre et un rocher, eux, ne donnent qu'à la fin.
- **Tas à terre** : douze charges au plus (`CHARGES_PAR_TAS`, `donnees/travaux.ts`), tout compris ; la suivante commence un tas à côté, du même côté des murs et hors des chemins si possible. On vide le plus proche d'abord, et on finit de se charger au tas voisin.
- **Le feu** : par temps froid, un feu qui baisse passe avant tout autre ouvrage, et qui a froid devant des feux vides va d'abord y porter du bois.

## Lettres et terrain

- Le jour 2 à 8 h, puis après la première moisson et la première maison bâtie, à deux jours d'écart au moins, un messager entre dans le pays, rejoint le joueur, lui remet une lettre et repart. C'est une personne `libre` de plus dans `gens`.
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
- **Personne ne meurt.** La santé baisse après trois jours sans manger, ou un froid trop long ; à zéro, on travaille au quart de ses moyens, assez pour se tirer d'affaire.
- **Marche.** Grille de 1 m, par tuiles de 32 m. Arrêtent : eau (sauf pont, et gué hors de l'hiver), montagne, rochers, objets à emprise, murs, murets et clôtures (des traits qu'aucun pas ne coupe). Laissent passer : portes et portillons que `peutPasser` autorise, passages sans battant, rangées de poteaux, et les portails des clôtures, qui sont des portes. Les troncs se frôlent, les meubles se contournent, ou s'enjambent s'il n'y a pas la place.
- **Coûts** (`MARCHE`) : sol peint ou pont de 0,6 (pavés) à 0,8 (terre battue) selon sa fiche (`marche`), herbe et intérieur 1, gué 2,5, champ cultivé 1,35, forêt 1,5, marécage 2,4 ; la neige épaisse ajoute six dixièmes (deux sur un sol peint). Sous une halle on est dehors : le sol garde son coût.
- **Aucun chemin** : `chercherChemin` rend un `motif` (`eau`, `gue`, `barree`, `murs`, `cloture`, `enferme`, `place`, `loin`), dit au joueur par `PHRASES_MOTIF`. On réessaie au bout d'une heure. Un ouvrage né en travers d'un trajet le fait recalculer.
- **Foule** : une porte se passe l'un après l'autre (six minutes d'attente au plus) ; arrêtés au même endroit, le dernier venu fait un pas de côté ; en se croisant, chacun tient sa droite, à l'affichage seulement.
- **Travail borné** : `BUDGET_PAS` par minute de jeu, `CASES_MAX` par recherche. Une tuile n'est refaite que si ce qui la touche a changé, un trajet connu ne ressert que si toutes les tuiles et portes regardées sont les mêmes : ces mémoires ne changent jamais un résultat. Tout ce qui agit sur la marche doit donc figurer dans `dependances` de `grille.ts`.
- **La nuit a une seule source** : `faitNuit` du modèle (20 h à 6 h), la même que la lumière à l'écran, pour le froid, les portes et les volets. `JOURNEE` donne autre chose : l'horaire des gens, qui suit la saison.

## Pour qui modifie

- Un champ ajouté au contrat doit être lu dans `sauvegarde.ts`, sinon il est perdu au rechargement. Ce fichier ne doit rien importer du modèle, qui l'appelle.
- Dans un pas, on REMPLACE les éléments des listes de `Monde`, on ne les modifie jamais.
- Toute ressource qui entre ou sort passe par `noter`. Aucun hasard : à égalité, l'ordre des listes décide.
