# Bande des ressources et page Royaume

Tout s'importe de `./royaume` (`index.ts`, qui charge aussi la feuille de style). Rien ici ne modifie l'état : les données viennent de `donnees.ts`, lues dans la simulation.

## Bande

```ts
const bande = creerBande(peintre, { ouvrir: () => ouvrirRoyaume('Réserves') });
vitesse.after(bande.element);              // dans `.haut`, juste après l'heure et la vitesse
haut.classList.toggle('avec-bande', !bande.element.hidden);
haut.classList.toggle('sans-annuler', s.outil === 'regarder' && !s.peutAnnuler && !s.peutRefaire);
bande.suivre(s.partie.etat);               // à chaque image (dans `battre`)
```
- Branchée dans `../application.ts`. Elle se cache seule dans l'Atelier et tant que `recolteActive(etat)` est faux : refaire le premier `toggle` après `suivre`.
- Sur un téléphone debout, Annuler et Refaire passent sous la bande. Quand `sans-annuler` change, la barre change de hauteur : appeler `mesurer()`.

## Page

```ts
const page = creerPageRoyaume(peintre, { ferme: fermerRoyaume, montrer: (ou) => /* centrer la carte sur ou {x, y} */, lire: (id) => ouvrirLettre(id) });
racine.append(page.element);               // après la barre du bas, comme le catalogue
page.ouvrir(s.partie.etat, onglet?);       // bouton Royaume ; puis empiler(couche) pour le retour du téléphone
page.suivre(s.partie.etat);                // à chaque image : ne lit qu'une fois par seconde, et rien si la page est fermée
page.reculer() || fermerRoyaume();         // Échap et retour du téléphone
```
- `fermerRoyaume` appelle `page.fermer()` et dépile la couche. « Voir » appelle `ferme`, puis `montrer`.
- Le bouton : `icone('royaume')`, entre Construire et Carte ; commande `royaume`, touche R.
- Tant que `besoinsActifs(etat)` est faux (`vue.vit`), ni jauges, ni santé, ni lits à compter.
- **Les champs dans « Aujourd'hui »** (`champsDuJour`, `donnees.ts`) : ce qui pousse tranquillement tient en une ligne repliée du « Reste » (`vue.champs.poussent`) ; un champ mûr monte dans « À faire », sauf si une alerte le dit déjà (`murs`) ; à bêcher, à semer, étouffé par l'herbe ou pris par le gel, il est un travail (`vue.ouvrages`). « Travaux en cours » ne compte que cela et les chantiers.
- Le temps continue quand la page est ouverte (décision du créateur) : ne pas le mettre en pause. À l'ordinateur, Espace l'arrête et le relance là aussi.
- **Redessiner une fenêtre, ici ou ailleurs** : jamais `.focus()` à la main sur un bouton refait. `cleTenue(fenetre)` avant, `rendreLeClavier(fenetre, cle)` après, `entrerDans` à l'ouverture, `revenirA` à la fermeture (`../tenirClavier.ts`) : le clavier ne revient à un bouton que si l'on navigue au clavier. Sinon, après un clic, Espace rappuie dessus. Essai d'écran : `--vue=espace`.

- **Sur ordinateur** (`s.bureau`, `../bureau.ts`, `../styles/bureau.css` ; au clavier et à la souris, fenêtre d'au moins 800 sur 500), la page est un panneau à gauche de la colonne des cinq boutons, et la carte reste vivante à côté : les rubriques sont en haut, leur bulle s'ouvre dessous. Une page a donc 780 pixels de large (1060 sur un très grand écran), pas toute la fenêtre. Ce qui ouvre un tiroir ou Construire la referme.

## Gens et Commerce (branchés dans `../application.ts`)

```ts
agir(commande) { … },                      // toutes les commandes passent par ici : `partie.vivre(r.etat)`, sans pas d'annulation. La page affiche `avis` ou `raison`
zoner(travaux, depuis, rendre) { … },      // choisir un coin sur la carte (`../dictee.ts`) : la page se ferme, se rouvre sur Gens, puis `rendre(zone ou null)`
commerce: { lire: lireCommerce, echanger, nourriture: nourritureApres },
page.ouvrir(etat, 'Gens', { ecran: 'travaux' | 'salaire' | 'renvoyer' | 'avis', id }); // droit sur ce qui concerne quelqu'un, ou un babillard
```
- `page.reculer()` quitte aussi un écran intérieur (travaux, salaire, avis) : ne rien changer à Échap ni au retour du téléphone.
- Les champs de nombre arrêtent leurs touches : les raccourcis du jeu ne se déclenchent pas pendant la saisie.
- **Touches** : une seule table, `RACCOURCIS` (`../clavier.ts`), sert à l'écoute (`../ecouteClavier.ts`), aux pastilles et infobulles (`../pastilles.ts`) et à l'Aide. Une touche nouvelle s'ajoute là, jamais dans une écoute à part. `ou: 'royaume'` : les flèches qui tournent les pages ; `partout` : ce qui répond encore quand un panneau est ouvert à côté de la carte (le temps, les modes, la carte ; rien qui bâtisse, paie ou enlève). Devant une question « Oui », Entrée répond oui et Échap non (`questionVue`, `../application.ts`) ; Entrée gardée enfoncée n'appuie qu'une fois. Lettres lues par ce qu'elles écrivent, déplacements et chiffres par leur place : A, D, Q, S, W et Z ne servent qu'à bouger la carte, pour que AZERTY et QWERTY marchent tous les deux.
- `passants` : tous les `libre`, dont le journalier et le marchand ; ceux qui cherchent du travail (`candidat`) sont montrés à part.
- En Agir, les mêmes choses se touchent sur la carte : `../fiches.ts` (`ficheOuvrier`, `ficheMarchand`, `ficheBabillard`) ; `fichePour` adresse la carte d'un arbre ou d'un chantier à quelqu'un d'autre.
- La couleur d'un babillard ne se choisit pas encore : il faut une `teinte` sur les objets du dehors.

## Les cinq rubriques (`NIVEAUX_BRANCHES`, éteintes avec `#eteins=niveaux`)

- Où tout se range : la table de `rubriques.ts`. Éteint, les cinq onglets d'avant. Les anciennes adresses (`page.ouvrir(etat, 'Réserves')`) marchent dans les deux cas.
- Un bouton du bas ouvre une bulle (`bulle.ts`) avec les pages de sa rubrique ; « Aujourd'hui », seule, s'ouvre tout de suite. **Le bouton de la rubrique où l'on est ferme Royaume et revient à la carte, en Agir** (depuis un écran intérieur aussi) ; si une bulle est ouverte, il la referme d'abord. Pour changer de page dans la même rubrique : le nom en haut de la page. Dans un essai d'écran, `versPage(o, 'Domaine', 'Chasse')` choisit le bon chemin ; ne pas toucher soi-même le bouton de la rubrique ouverte. On passe à la page voisine en glissant de côté (`../glissement.ts`) ou avec ← et →, d'une rubrique à l'autre ; ce qui est gris se saute. Chaque page garde sa hauteur tant qu'on ne change pas de rubrique. Un écran intérieur (`.ecran-r`) ne se glisse pas et cache le nom de la page.
- Les noms que lit le joueur ne sont écrits que dans `rubriques.ts` (`nomDePage`) ; une phrase qui renvoie à une page prend `cheminDe('Familles')` : « Royaume, Gens, Voisins ». Les identifiants du code gardent l'ancien nom.
- Une entrée sans `ecran`, ou dans `bientot`, se montre en gris (dans la bulle, ou au bas de la page) et ne répond pas. Le jour où elle existe : lui donner un écran et un `icone`, et son corps dans `corps()` de `page.ts`.
- `rang.ts` : « Rang », d'après `lireRichesse` ; `avoir.ts` : ce que vaut chaque chose, d'après `detaillerAvoir` ; `niveaux.ts` : l'escalier des niveaux. `metiers.ts` : la liste des métiers, si `METIERS_BRANCHES` l'est aussi.
- Dans une rubrique, écrire les nombres avec `outils.nombre` : « 120 k » comme dans la barre du haut.
- La lettre d'un rang montre « Plus tard » et « J'accepte » si `creerVueLettre` reçoit `repondre(commande, dit)` ; sinon elle renvoie à Mon rang.

## Bâtir une page au standard

Une page est une `Rubrique` (`outils.ts`) dans son fichier, inscrite dans `rubriques` de `page.ts`. Exemples : `maisons.ts` (lignes, « À faire », deux colonnes), `chasse.ts` (cases, rangée repliée). Tout vient de `o.std` (`standard.ts`) ; les styles communs sont dans `standard.css`, ceux d'une page à la suite, sous sa classe.

```ts
const { std } = o;
const reparer = std.bouton({ texte: 'Réparer', cle: `maison/toit/${id}`, dit: `Réparer le toit : ${nom}`, faire: () => void o.agir(commande) }); // rouge ; `clair`, `inactif`, `ouvert`
const ligne = std.ligne({ dessin: icone('maison'), titre: 'Maison 2', sous: '2 lits, toit troué', mal: true, jauge: [0.18, 'mal'], boutons: [reparer] });
return std.page('maisons-r', std.aFaire(lignes), std.colonnes([std.section('Maisons', l)], zones));   // une section vide, un « À faire » vide : null, ignorés
```
- `aFaire(lignes)` : fermée en arrivant ; `aFaire(lignes, true)` : ouverte (« Aujourd'hui » seulement). La page donne aussi `presse(etat)`, le nombre de ces lignes : c'est le point rouge de la bulle.
- `rangees([{ cle, titre, droite, dAvance, dedans }])` : une ou plusieurs rangées repliables dans un cadre. `dedans` n'est appelé qu'ouverte.
- `cases('groupe', [{ cle, dit, dessin, gros, petit, … }])` : petites cases, trois par rangée, six sur grand écran. `faire` : le toucher agit ; `detail` : il ouvre dessous, une seule à la fois ; ni l'un ni l'autre : elle ne se touche pas.
- Ce qui manque se dit d'une seule façon : « 9 / 21 » et une barre rouge. Dans une case : `quantite: { a: 9, faut: 21 }` à la place de `gros` (à quatre chiffres, le texte rapetisse tout seul ; la case ne s'élargit jamais), `dit: direQuantite('Planches', q)`, et `detail` qui commence par `std.manque(q, 'Pour tes chantiers', [voir])`. Au bout d'une ligne : `std.quantite('Clous', q)` dans `boutons`. Rien ne manque : le même appel montre le nombre seul. `faut` est ce qu'il faut en tout, pas ce qui manque. Les phrases de « À faire » restent des phrases. Pour un ouvrage, `classe: 'ouvrage-std'` : c'est ce que l'on a qui est rouge (`../construire/GUIDE.md`).
- Une ligne sans titre : `phrase` (« Une lettre t’attend »), courte à l'écran et entière pour la voix si on lui donne `{ court, entier }`. Une rangée prend un `dessin` ; `rangees(l, classe, avant)` garde des lignes toujours visibles au-dessus (« Et 9 autres »).
- `o.aller('Réserves', sujet?)` passe à une autre page de Royaume ; `o.famille?.(id, ou)` ferme la page et ouvre la petite carte d'une famille.
- Un lieu se dit toujours par `nomDuLieu` (`noms-lieux.ts`, dans la simulation) : le même nom et le même numéro sur toutes les pages. `o.planter?.(cle)` ferme la page, une pancarte en main ; `o.regarder?.(cle, ou)` montre le lieu en Regarder. La page « Lieux » : `lieux.ts`, et ce qu'elle lit : `donnees-lieux.ts`.
- `aujourdhui.ts` lit les phrases de la simulation avec `jour.ts` : une alerte dont la phrase change doit y être revue, sinon elle se montre entière, avec « Voir ».
- `std.plis` : ce qui est ouvert. `choisi(groupe)` et `choisir(groupe, cle)` pour « une seule fiche à la fois » ou une question dessous (« Retirer la zone ? »). Tout se referme quand on change de page ; ne rien retenir d'autre.
- **Ce que prend un geste, quand ce ne sont pas des pièces** : écrit sous le bouton avant de le toucher, `sousLeBouton(bouton, '82 pains')` (`fete.ts`). La voix le dit dans le nom du bouton. Pas assez : bouton gris, et la raison dans `note`.
- **Demander « Oui »** avant une dépense de 100 pièces ou plus, ou un geste sans retour : `std.demanderOui`, jamais une fenêtre ni une question faite à la main. Il décide seul ; sous 100 pièces, le même appel agit au premier toucher. `question` se met **juste sous** la ligne du bouton (vide quand rien n'est demandé) :
  ```ts
  const { bouton, question } = std.demanderOui({ question: 'Acheter le cheval ?', sous: 'Il ira au piquet', cout: 240, bouton: { texte: 'Acheter', cle: 'achat/cheval', dit: 'Acheter le cheval', faire: () => void o.agir(acheter) } });
  return [std.ligne({ titre: 'Cheval', sous: '240 pièces', boutons: [bouton] }), ...question];   // « Acheter le cheval ? » / « Pour 240 pièces. Il ira au piquet » / Oui
  ```
  `cout` : le prix du moment, en pièces ; il s'écrit tout seul. `sansRetour: true` : demande toujours. La clé de « Oui » est `oui/` suivi de celle du bouton. `empeche: true` : la question se lit, mais « Oui » est gris, et la page dit pourquoi dessous (« Trop loin pour t’entendre »). Sous une petite case : `faire: () => bouton.click(), dessous: question`. Une question à la fois ; retoucher le bouton, toucher ailleurs, Échap ou changer de page l'annule. Hors de Royaume (petits menus de la carte) : la même règle avec `fautDemander({ cout, sansRetour })` et `direCout(cout)`, de `../demander.ts`.
- Une fenêtre qui s'ouvre d'un toucher de la carte peut paraître sous le doigt : le « clic » de ce toucher n'est jamais pour elle. `garderLesTouchersDeLaCarte` (`../construire/rebond.ts`) s'en charge pour tout le jeu, il n'y a rien à ajouter ; vue d'essai `doigtleve`.
- Les petites cartes de la carte du pays (une famille, une maison laissée, une rencontre) ont une seule forme : `../carteGens.ts`, styles dans `../styles/cartes.css`. Une carte donne sa `VueCarte` (nom, ligne dessous, phrase pour la voix, `corps`) et compose `encadre` (ce qui est demandé, deux boutons), `rangee`, `cases`, `gestes`, `plis` ; `carte.question(q, non, oui)` pose « Demander Oui » dans le cadre rouge, à la place de ce qui l'a posée. Pas de croix : on touche à côté, ou le portrait (pas le nom) ; une autre famille touchée prend la place d'un seul toucher ; Échap et le retour du téléphone ferment aussi, et la voix a son bouton « Fermer » (`.fermer-voix`).
- `std.voir(cle, quoi, ou)` : le petit bouton « Voir ». `o.montrer(cle, ou)` : la même chose, sans bouton. `o.mener('dormir', phrase, type)` : ferme la page et ouvre Construire à la bonne section (`Destination`), et sur ce modèle si `type` est donné ; absent hors du jeu, donc à vérifier.
- `sous` peut être `{ court, entier }` : le court se lit, l'entier est pour la voix. Un portrait, une image ou une icône en tête de ligne fait 28 pixels sans rien ajouter.
- `prise` : une case que l'on coche (une garantie dans Prêts) ; avec `faire`, elle dit si elle est prise.
- `pastille` : un petit nombre rouge sur le coin d'une case (« 10 » dans le panier). `o.aller('Familles')` : passer à une autre page. `o.versMarchand()` : le personnage va voir le marchand, et Commerce se rouvre quand il arrive.
- Argent (`commerce.ts`, `au-village.ts`, `impots.ts`, `prets.ts`) : styles dans `argent.css`, sous `.argent-r` ; son `.compteur-r` fait 32 à l'œil et 44 pour le doigt, et `.total-r` reste collé en bas.
- Le petit bouton fait 76 sur 32 à l'œil et 44 de haut pour le doigt : c'est sa vraie boîte, les essais la mesurent. Ne pas lui donner d'autre hauteur.
- `cle` doit être unique sur la page (« À faire » et la section ont chacun la leur) et stable : c'est elle qui rend le clavier au bouton quand la page se redessine.

- Les pages de Gens partagent `qui.ts` (styles : `gens.css`) : `ligne` (une personne ou une famille, sa fiche dessous, une seule à la fois), `gestes` (les boutons d'une fiche), `faits`, `nommer` (un nom à écrire), `dedans` (une page intérieure), `surPlace` (rien ne bouge sous le doigt). Un même portrait ne peut pas être à deux endroits : donner un autre `ou` à `dessinGens`.

## Équipement (`page-equipement.ts`, `habiller.ts`, `donnees-habits.ts` ; styles : `equipement.css`)

- Les décisions du créateur : `docs/DECISIONS-EQUIPEMENT.md`.
- `lireTenue(etat).montrer` faux (ni habit ni bijou dans la partie, et personne ne te refuse) : la page ne montre que les outils. Un refus s'explique toujours, même sans rien à mettre. Sinon, « Outils », « Habits et bijoux », « Comment on te reçoit ». « À faire » ne parle que des outils.
- `creerHabiller(o)(lirePlaces(etat, id), { groupe, toi, mal })` : les six places et le choix **sous** elles. Sert aussi à « Habiller », dans Mes gens. Les cases ont une hauteur fixe : ne rien y mettre qui les agrandisse.
- Rien ne bouge sous le doigt : passer par `o.agirSurPlace` (la réponse n'est que pour la voix, sauf un refus ou des bras pleins, qui se posent par-dessus) ; `peindre` laisse assez de bas à une page qui raccourcit.
- `lireTenue(etat).attente` : qui refuse de parler au personnage (`refuse`, en rouge, et une ligne dans « Aujourd'hui », avec le `remede` de `lirePlaces`, jamais récrit ici), ou attend mieux (dit sans rouge). `o.aller('Équipement', { ecran: 'habit', id })` ouvre droit sur l'habit.
- Un bijou mis en gage (`bijouxEnGage`) paraît à sa place avec un cadenas : il ne se met pas, et une ligne mène à Prêts.
- Rien ne se fabrique ici, et l'on ne dit pas comment : la page sert à mettre ce que l'on a.

## Lettre (branchée : `ouvrirLettre` dans `../application.ts`, annonce dans `../vie.ts`)

```ts
const lettre = creerVueLettre({
  lue: (id) => /* pousser lireLettre(etat, id), sans pas d'annulation */,
  choisirTerrain: () => { fermerRoyaume(); s.changerOutil('terrain'); },
  ferme: fermerLettre,                     // appelle lettre.fermer() et dépile la couche
});
racine.append(lettre.element);             // après la page Royaume, qui reste ouverte dessous
lettre.ouvrir(s.partie.etat, id?);         // sans `id` : la première non lue ; faux s'il n'y a rien à lire. Puis empiler(couche)
```
- **Accepter** : rien à créditer. La simulation donne les mètres carrés à la remise (`terrainOffert`) ; ouvrir la lettre appelle `lireLettre`, et « Choisir ma terre » ouvre le pinceau du terrain.
- Le bon se dépense dans ce pinceau : `devisAchat(etat, cases)` pendant que le doigt peint et `acheterTerrain(etat, cases)` au lever, à la place de `devisTerrain` et `agrandirTerrain`. Sans ce branchement, le bon ne sert à rien.
- On y arrive par la page Royaume (« Lire », « Relire »). Pour l'ouvrir aussi dès l'arrivée du messager ou en le touchant, appeler `lettre.ouvrir(etat)`.
- Une lettre sans `surface` (première moisson, première maison) s'affiche avec son texte et « Refermer la lettre ».

## Essayer

`npm run dev`, puis `/src/jeu/interface/royaume/essai.html` (options en tête d'`essai.ts`). Captures et contrôles : `node src/jeu/interface/royaume/capture.mjs <dossier>`. `exemple.ts` fabrique les états d'essai ; le jeu ne doit pas l'importer.

## La fenêtre d'un atelier (`../atelier.ts`, `../tiroirs/atelier.ts`, `../styles/atelier.css`)

- `lireAtelier(etat, id)` rend tout ce qu'elle montre, sans élément de page ; `lireGarde` lit « Toujours en garder ». Le dessin n'emploie que `creerStandard`.
- Toucher et tenir ouvrent la même (`RecolteMinerale.derouler`, `nommer`) : `s.tiroir` vaut `recolte`, `s.recolte.atelier` dit lequel, `data-tiroir` vaut `atelier` sur `#jeu`. Le chevalet et le foyer gardent leur petit menu.
- « Les deux », ou « Le tout » quand il manque plusieurs pièces (`DabordVu.tous`). `dUnCoup` arrête le compteur à neuf montures à la fois, et la phrase dessous le dit. Dans Réserves, la famille « Montures » vient de `parRubrique`.
- Une recette fermée par le niveau (`ouvre`, `offreCle(...).permis`) n'a pas de ligne. Sa section se range dans `SECTIONS`, sinon sous le titre de l'atelier (`TITRES`).
- **UN SEUL GABARIT pour tous les ateliers** (demande du créateur) : le dessin ne regarde jamais de quel atelier il s'agit. Ce qui ne s'applique pas garde sa place, éteint, et dit pourquoi. De haut en bas :
  1. **L'en-tête** : l'image de l'atelier, son nom, l'artisan sur une ligne (« Aubin, fondeur », « Toi, à défaut d'un boulanger », « Personne »).
  2. **Un message**, s'il y en a un, toujours ici : mal placé, sans artisan, ce qu'on attend.
  3. **L'ouvrage en cours** : image et « ×4 » dessous, nom, son état, la jauge, le temps qui reste, qui. « Rien en cours » a la même place. Le toucher ouvre M'en occuper, Priorité, Y renoncer : toujours les trois, dans cet ordre.
  4. **Le titre de l'atelier** (`TITRES` : « À fondre », « À tisser », toujours « À » et un verbe), puis les sections. Chaque ligne : image et « ×4 » dessous, nom, les matières (image et « ×12 », vert ; « 1 / 2 » pâle s'il en manque), la durée, qui, **Commander**. Dépliée : les cases, qui et le détail du temps, le compteur et Commander, « Toujours en garder ».
  5. **« Travaille sans ordre »**, puis **Aller** et **Modifier**.
- **Une icône par idée** (`IDEES`, `tiroirs/atelier.ts`) : durée, artisan, travail, attente, manque, garder. **Une durée** : `dureeTotale`, tout compris (« 15 h », « 2 jours et demi ») ; le détail dit « 3 h de travail, puis 12 h d'attente ». **Cinq états** : On apporte les matières ; Tout est là, à son tour ; Au travail ; Se fait tout seul ; Fini, il reste à le sortir.
- **Un seul mot pour demander un ouvrage : « Commander »** (choix du créateur), dans la fenêtre, l'aide et les annonces.
- Un atelier de plus : rien à dessiner, mais son titre dans `TITRES` (sans lui, le projet ne se construit pas). `tests/interface/atelier-gabarit.test.ts` lit la liste dans les règles et ouvre chacun ; `TOUS_LES_ATELIERS` et `unAtelier` (`src/jeu/banc/ateliers.ts`) les bâtissent.
- Essais : `tests/interface/atelier.test.ts`, vue `atelier` de `scripts/essai-jeu.mjs`, pays préparé dans `src/jeu/banc/ateliers.ts`.

## Les fenêtres qui défilent (choix du créateur)

Une seule règle, pour le petit menu (`../roulette.ts`), « Moi » (`../carteFile.ts`), les tiroirs, la fenêtre d'un atelier, les cartes des gens et les pages :

- elle ne recouvre jamais la barre du haut ni celle des modes ; debout et sur ordinateur, elle prend au plus 49 % de la hauteur de l'écran (`PART`). Couché, un demi-écran ne montrerait que deux lignes : elle prend ce que laissent les barres. Une page entière (Royaume, l'Aide, le Catalogue) garde l'écran ;
- son titre reste en place, et la légende avec lui ; seule la liste défile, et la carte derrière ne bouge pas ;
- un fondu en haut et en bas tant qu'il reste quelque chose (`indiquerSuite`, `../defilement.ts`), et un petit trait au bord (`poserLeFil`, `.fil-suite`) ;
- une rangée a deux lignes au plus : le nom, puis une ligne. Un refus se dit en quelques mots (`refus`), sa phrase entière se lit en le touchant ;
- la chose choisie se voit à l'ouverture ;
- une liste où l'on choisit (`choix` dans la fiche : cultures, plat du jour) montre tout, d’abord ce qui se peut, puis le plus difficile sous un trait. Un menu d'actions garde ses quatre plus utiles, puis « Le reste ».
