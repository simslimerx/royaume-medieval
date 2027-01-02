# Notice du modèle

Le modèle est de la logique pure : aucun écran, aucun DOM (sauf `stockage.ts`). Tout s'importe depuis `src/modele` (`index.ts`). Les types partagés (`EtatJeu`, `Cible`…) viennent de `src/jeu/contrat.ts`.

## Les six règles à connaître

1. **L'état ne se modifie jamais.** Une commande reçoit un état et renvoie un résultat ; si `ok` est vrai, `etat` est le nouvel état. Ce qui n'a pas changé garde la même référence.
2. **Pendant un geste, repars toujours de l'état du début du geste** (`base`), jamais de l'aperçu précédent. Les déplacements sont donnés par rapport à ce départ. Les identifiants restent alors les mêmes d'une image à l'autre, et ce qui a été poussé ou retiré par un mur revient si le doigt recule.
3. **Tout est dans le monde** : points, déplacements et angles passés aux commandes, zones et contours rendus. Le modèle convertit seul dans le repère des maisons. Pour lire la position d'un meuble, utilise `poseMonde`, pas `m.x` / `m.y`.
4. **On aimante d'abord, on commande ensuite.** Les fonctions `aimanter…` ne changent rien : elles rendent une valeur corrigée et les `aimants` à dessiner.
5. **Après chaque commande, garde la `cible` rendue.** Une pièce qui rejoint une autre maison ou s'en sépare change de `maisonId` (son `pieceId`, jamais).
6. **Une maison, ce sont ses murs.** `coins` et `murs` font foi ; `salles`, `pieces` et la place des ouvertures en sont calculées. Une vieille partie, écrite en pièces, devient des murs à la lecture. Ne change jamais `pieces` toi-même.

## Le résultat d'une commande : `ResultatDetaille`

- `{ ok: false, raison, zone? }` : refusé. Affiche la phrase et la zone (marque « erreur »), garde le dernier aperçu valable.
- `{ ok: true, etat, cible?, avis?, zone?, bloque?, ouverturesRetirees? }` : accepté.
  - `avis` est toujours **une seule** information, la plus importante ; le reste est dans `autresAvis` (facultatif à montrer).
  - `bloque: true` : le geste a été **arrêté à la limite** (il glisse le long de l'obstacle) ; `avis` dit laquelle, `zone` la montre. L'état rendu est valable.
  - `avis` sans `bloque` : quelque chose d'autre a changé. Montre toujours la phrase : ouverture retirée, déplacée ou qui donne maintenant sur une autre pièce ; meuble rangé parce qu'un mur passait dessus ; meuble du jardin entré dans la maison ; maisons réunies ou coupées.

Les gestes d'étirement, de déplacement et de rotation d'une chose déjà posée ne sont **jamais refusés en cours de route** (sauf `tournerExterieur` pour un grand objet, voir « Ce que font les limites ») : collés à une limite dès le départ, ils rendent `ok: true, bloque: true` avec l'état d'origine. `{ bloquer: false }` les fait refuser au lieu de s'arrêter. Seules les créations (pièce, copie, plan, ouverture, tracé) et les changements de réglage peuvent être refusés.

Un geste sans mouvement rend l'état d'origine **lui-même** (`r.etat === base`), et `pousser` l'ignore : toucher sans bouger ne crée pas de pas et ne vide pas « refaire ».

### Quand le geste est bloqué

La chose s'arrête, mais le doigt continue : ils se séparent. Pendant que `bloque` est vrai, dessine **un fantôme sous le doigt** (marque « fantome » : le contour de `contourCible(base, cible)` décalé du mouvement demandé) en plus de l'aperçu, et montre `avis` et `zone`. Sans lui, le joueur est surpris quand le doigt ressort de l'autre côté de l'obstacle : la chose y saute d'un coup, parce que la position demandée est redevenue valable. Au lever du doigt, c'est l'aperçu (`r.etat`) qui compte, pas le fantôme.

`zone` est un polygone (3 points ou plus), un trait (2 points) ou un point.

## Gestes types

`h` est l'historique, `aimant = { aimant: boutonAimant, distance: Math.min(0.35, 14 / camera.echelle) }`. (Le modèle plafonne de toute façon : voir « Portées ».) Un geste entier fait un seul pas si on n'appelle `pousser` qu'au lever du doigt ; l'aperçu va dans `affichage.apercu`.

L'historique se crée après le chargement : voir « Sauvegarder ».

**Bâtir** : mur par mur, voir « L'outil Mur, de bout en bout ».

**Pousser une maison**
```ts
const { d, aimants } = aimanterDeplacement(base, { maisonId }, glissement, aimant);
const r = deplacerMaison(base, maisonId, d);
```

**Réunir et séparer des maisons.** Deux maisons amenées mur contre mur n'en font plus qu'une : la plus grande garde son identifiant, son toit et son repère ; l'autre `maisonId` **disparaît**. Le résultat l'annonce, et `cible` désigne la maison résultante : remplace ta sélection par elle, et mets à jour `toitsOuverts`. L'inverse arrive quand on retire un mur.

**Poser une porte** : `poserOuvertureAuPoint(etat, 'porte', point, 30 / camera.echelle)`. Pour la faire glisser : `deplacerOuverture(base, maisonId, ouvertureId, doigt)`. Elle passe seule d'un mur à l'autre. Si le mur touché est trop court, la porte va sur le mur voisin le plus proche qui a la place.

Quand un mur s'allonge ou raccourcit, ses ouvertures restent au même endroit du monde. Une pièce bâtie contre une porte la garde : elle relie alors les deux.

**Choisir un style de porte ou de fenêtre** : les styles sont les clés de `OUVERTURES` (`src/donnees/ouvertures.ts`), chacun d'un seul `type`. À la pose, `style` donne aussi la largeur conseillée. Ensuite : `changerStyleOuverture(etat, cible, 'porte_chene')`, ou `null` pour revenir au dessin par défaut. Le style suit l'ouverture partout (déplacement, copie, plan, sauvegarde) ; changer une porte en fenêtre l'efface.

**Poser puis tourner un meuble**
```ts
const m = aimanterMeuble(base, { type: 'coffre' }, doigt, angle, { aimant: true, distance: 0.4 });
const r = poserMeuble(base, { type: 'coffre', modele: 1, point: m.point, angle: m.angle }); // angle dans le monde
// déplacer : deplacerMeuble(base, meubleId, point, angle?)   tourner : tournerMeuble(base, meubleId, angleMonde)
```
Les meubles **peuvent se superposer** (tapis sous une table, bougie sur une table) : le modèle ne l'empêche jamais. Ils ne peuvent pas être en travers d'un mur.

Seuls les meubles `contreMur` du catalogue se collent ; `{ contreMur: true }` force les autres.

Pour déplacer un meuble sans saut, garde l'écart entre le doigt et `poseMonde(base, meuble)` au début du geste.

**Tourner une maison à deux doigts** : `tournerMaison(base, maisonId, aimanterAngle(base, maisonId, delta, { aimant }).delta)`, `delta` étant l'angle parcouru depuis le début du geste.

**Fixer une enseigne ou une lanterne murale** : ces objets (`contreMur` dans leur fiche) se posent SUR la façade.
```ts
const m = aimanterExterieur(base, { type }, doigt, angle, { aimant: true, distance: 0.6 });
const r = poserExterieur(base, { type, point: m.point, angle: m.angle }); // ou deplacerExterieur puis tournerExterieur
```
Pour tout autre objet, la fonction rend le point et l'angle tels quels : on peut l'appeler toujours. Une fois posé, il suit sa maison et le mur qu'on tire.

Un objet mural **exige un mur** : enseigne et lanterne murale une façade, trophée de chasse et torche à support mural (`estMeubleMural`) n'importe quel mur. Les commandes les collent elles-mêmes au mur à 0,5 m au plus (`PORTEE_MURALE`), même aimant coupé, et refusent sinon. Ils ne tournent pas. Un meuble seulement `contreMur` (coffre, armoire) se pose aussi au milieu.

**Tracer une clôture** : accumule les points du doigt, puis `creerTraceObjet(base, { type: 'cloture_piquets', points })`. Le tracé est lissé, et fermé si le doigt revient à moins de `rayonFermeture` (0,6 m) du départ. Pour l'aperçu, appelle la même commande pendant le geste.

**Écrire sur une pancarte.** Certains objets (pancartes, banderole) portent un texte du joueur. Montre l'action « Écrire » si `porteUnTexte(etat, cible)` :
```ts
champ.value = texteDe(etat, cible) ?? '';
champ.maxLength = longueurTexte(objet.type);                // 60 au plus, moins si la fiche le dit
const r = changerTexte(h.present, cible, champ.value);      // à la validation, pas à chaque lettre
if (r.ok) h = pousser(h, r.etat);                           // même texte : aucun pas d'historique
```
Le modèle nettoie seul : une seule ligne, blancs réduits, texte trop long coupé sans casser un accent ni un émoji (un émoji compte pour plusieurs caractères, comme dans `maxLength`). Un texte vide efface. Aucun mot n'est filtré. `poserExterieur` et `creerTraceObjet` acceptent aussi `texte`. Le texte suit l'objet partout. Affiche-le toujours avec `textContent` ou sur le canvas, jamais avec `innerHTML`.

**Annuler, refaire** : `h = annuler(h)`, `h = refaire(h)` ; grise les boutons avec `peutAnnuler(h)` et `peutRefaire(h)`. Vérifie ensuite que la sélection existe encore (`contourCible(h.present, cible) !== null`).

Si tu préfères pousser à chaque mouvement : `h = debutGeste(h)`, des `pousser`, puis `finGeste(h)` (un seul pas) ou `annulerGeste(h)`. Attention : dans ce cas `h.present` est l'aperçu ; la base à utiliser reste `h.geste`.

**Le temps**, à chaque image : `h = pousser(h, avancer(h.present, dt))`. Cela ne crée pas de pas. Avec un `apercu` calculé sur `base`, reprends l'horloge courante : `{ ...r.etat, horloge: h.present.horloge }`.

**Trouver ce qu'on touche**
```ts
const [premiere] = quoiSous(etat, doigt, { tolerance: 22 / camera.echelle, toitsOuverts, preferer: selection });
```
Ordre : meuble sous le doigt (le plus petit d'abord), coin, ouverture, objet ou tracé, mur, meuble proche, couronne d'arbre, pièce, maison. Toucher plusieurs fois au même endroit peut parcourir la liste. Avec `toitsOuverts`, une maison au toit fermé ne répond que par « maison ». Les coins et les murs ne portent jamais à plus de 0,4 m (`TOLERANCE_MUR_MAX`), même si tu passes plus : en vue large, on touche la pièce, et il faut zoomer pour attraper un coin. `preferer` fait passer la sélection devant ; si c'est une pièce, ce sont ses coins et ses murs qui passent devant ceux des voisines. Conseil : hors du mode construction, passe `genres` sans `sommet` ni `mur`.

**Charger et sauvegarder**
```ts
const partie = magasinPartie();
const { valeur, erreur, reparations } = await partie.charger();
if (erreur) await prevenirLeJoueur(erreur, valeur !== null); // AVANT toute écriture : il doit accepter de continuer
let h = creerHistorique(valeur ?? etatInitial(graine));

void partie.sauver(h.present);                              // après CHAQUE action validée (et réglage d'heure ou de vitesse)

const partir = () => void partie.sauverMaintenant(h.present); // page cachée, quittée ou rechargée
addEventListener('pagehide', partir);
document.addEventListener('visibilitychange', () => document.hidden && partir());
```
Rien de ce qui est passé à `sauver` ne se perd, même si la page se recharge dans la foulée : une copie de secours est écrite dans `localStorage` avant le retour de l'appel (environ 0,1 ms pour 100 meubles, 2 ms pour 1500, sur un ordinateur). IndexedDB, le stockage principal, suit en différé (300 ms au plus entre deux écritures). Au chargement, la copie la plus récente gagne.
- Appelle `sauver` par action, **pas à chaque image** : la copie de secours est synchrone. L'heure qui passe toute seule est rangée par `sauverMaintenant(h.present)`.
- Au-delà de `SECOURS_MAX` (300 000 caractères), la copie de secours n'est plus écrite qu'à `sauverMaintenant` : les deux écouteurs ci-dessus sont donc indispensables. N'utilise pas `beforeunload` ni `unload`, peu fiables sur téléphone.
- `sauverMaintenant()` sans valeur (ou `finir()`, son ancien nom) écrit ce qui attend. Fais de même avec `magasinPlans()`.
- Quota plein ou stockage refusé : jamais d'exception. Si la copie de secours échoue, IndexedDB continue ; si tout échoue, `support()` vaut `'memoire'`.
- `erreur` sans `valeur` : quelque chose existe peut-être, mais n'a pas pu être lu. N'appelle **pas** `sauver` tant que le joueur n'a pas choisi de repartir de zéro, sinon sa partie est écrasée.
- `erreur` avec `valeur` : la sauvegarde la plus récente est illisible, une plus ancienne est rendue. Dis-le avant de continuer.
- `reparations` : phrases à montrer si la liste n'est pas vide.
- `partie.support()` vaut `null` avant la première écriture, puis le nom du support utilisé. S'il vaut `'memoire'`, la partie sera perdue en fermant l'onglet : préviens le joueur.

## La carte (étape 2)

Deux sortes de partie : **Atelier** (`etat.carte` absent, terrain de 20 × 20 m, inchangé) et **Carte** (`etat.carte` présent). `modeDe(etat)` les distingue. Toutes les commandes de ce guide marchent dans les deux ; en Carte, elles refusent en plus ce qui sort de son terrain.

```ts
import { climatPour, generateur } from '../carte';
brancherCarte(generateur, climatPour);                       // UNE fois au démarrage, avant de créer ou de charger une partie
const etat = nouvellePartieCarte({ taille: 'moyenne', graine });
// Pour ranger les pays : creerCollectionPays(), voir « Plusieurs pays ». magasinPartie() garde l'Atelier, à part.
```
La carte générée n'est ni dans l'état ni dans la sauvegarde : `carteDe(etat)` la rend (la même référence à chaque appel).

**Plusieurs pays.** `creerCollectionPays()` garde jusqu'à `PAYS_MAX` (8) pays, chacun dans sa propre sauvegarde.
```ts
const pays = creerCollectionPays();                          // une seule par page
const { dernier, avis, retires } = await pays.charger();     // d'abord ; reprend aussi le pays unique d'avant
const r = await pays.reprendre();                            // le dernier joué ; null s'il n'y en a pas
if (r?.ok) partie.remplacer(r.etat);                         // montrer r.avis et r.reparations s'il y en a

pays.lister();                                               // fiches à afficher, du dernier joué au plus ancien, sans rien ouvrir
await pays.creer({ taille, graine, nom });                   // nom facultatif : nomDePays(graine) sinon ; ouvre le pays
await pays.ouvrir(id);                                       // range d'abord le pays quitté
```
- **Pendant le jeu**, `pays` s'utilise comme un magasin : `pays.sauver(etat)` après chaque action, `pays.sauverMaintenant(etat)` sur `pagehide` et `visibilitychange`, `pays.support()`, `pays.finir()`. Appelle `sauverMaintenant(etat)` juste avant `ouvrir`, `creer` ou `fermer` : ensuite, l'ancien état est ignoré. Un état qui n'est pas celui du pays ouvert rend `false` et n'écrase rien.
- **Toutes** les autres rendent `{ ok: false, raison }` avec une phrase à montrer : `renommer(id, nom)`, `dupliquer(id)`, `ajouter(etat, nom?)`, `supprimer(id)`. Celle-ci est définitive : demande confirmation avant.
- **Partie collée** : lis-la avec `deserialiser` ; `modeDe(etat) === 'carte'` → `pays.ajouter(etat)`, qui l'ajoute sans l'ouvrir ni rien écraser ; sinon elle va dans l'Atelier, comme avant.
- **Atelier** : `await pays.fermer()` en y allant ; il garde `magasinPartie()`.
- `avis` sur un pays ouvert ou ajouté : stockage plein ou refusé (il sera perdu en fermant la page), ou sauvegarde plus ancienne retrouvée. Ne passe plus par `magasinCarte()` : `charger` vide cette ancienne place.
- **Carte changée** : quand `VERSION_GENERATEUR` augmente, `charger` efface pour de bon les pays d'une version plus ancienne et rend `retires: { nombre, noms }` (absent sinon). À dire une fois : au chargement suivant, il n'y est plus. Un pays abîmé, mal lu ou venu d'une version plus récente n'est jamais effacé. Coller une partie d'une ancienne carte est refusé par `deserialiser`.
- `FichePays` : `{ id, nom, graine, taille, saison, jourDeSaison, annee, jour, surface, maisons, dateJeu, poids }`. `pays.poids()` donne la place totale, en caractères.

**Agrandir son terrain au doigt**
```ts
const cases = casesDuPinceau(base, pointsDuDoigt, rayonM);   // pendant le geste
const devis = devisTerrain(base, cases);                     // { acceptees, refusees, prix, raison? } : à dessiner
const r = agrandirTerrain(base, cases);                      // au lever du doigt ; rendreTerrain pour l'inverse
```
`agrandirTerrain` prend ce qui est possible et laisse le reste, avec un `avis`. `rendreTerrain` refuse en bloc si le terrain serait coupé, ou si quelque chose est posé dessus. **Le prix est provisoire** et n'est jamais payé à l'étape 2.

**Dessiner le terrain possédé et le brouillard.** `etat.carte.possede` (cases de 1 m) et `etat.carte.decouvert` (cellules de 8 m) sont des `Masque` : `lignes[y]` donne les plages `[début, fin exclue, …]`. Une ligne inchangée garde sa référence : ne redessine que les autres. Pour une case : `estAMoi(etat, x, y)`, `estDecouvert(etat, x, y)` (en mètres). Mini-carte : lire `decouvert.lignes`, et ne montrer que `lieuxDecouverts(etat)`. `boiteTerrain(etat)` cadre la caméra sur chez soi (bouton maison).

**Nature.** Le moteur dessine `sauvagesDuBloc(etat, bx, by)` et `animauxDuBloc(etat, bx, by)` pour les `blocsVisibles(etat, boite)`, jamais ceux du générateur : les buissons enlevés, et les herbes sur lesquelles on a bâti, n'y sont plus. `natureSous(etat, point, { tolerance })` dit quel sauvage ou lieu est touché, à demander quand `quoiSous` ne rend rien ; `contourNature` l'entoure ; `enleverSauvage` et `deplacerSauvage` refusent un arbre ou un rocher avec la phrase à montrer.

**Débroussailler.** Un buisson sauvage gêne comme un arbre (« Un buisson gêne : débroussaille-le d’abord. »), mais le joueur l'enlève lui-même : `debroussailler(etat, sauvageId)` pour un seul, `debroussailler(etat, casesDuPinceau(etat, points, rayon))` pour une zone peinte. Seulement sur son terrain ; annulable comme le reste. C'est immédiat et gratuit à l'étape 2 ; le résultat porte déjà `devis` (`{ buissons, materiaux: { outils }, jours }`), et `devisDebroussaillage(etat, ou)` le donne d'avance, pour l'étape 3. Fougères, herbes hautes et roseaux ne gênent pas.

**Chemins et ponts.** Il n'y a plus de routes : un chemin est un sol peint, et un pont naît en peignant d'une rive à l'autre, sur `PONT_MAX` (30) mètres. Voir « Chemins, ponts et portails ».

**Calendrier.** `avancer` compte les jours (`horloge.jour`). `climatDe(etat)` donne saison, date, neige et gel ; en Atelier, toujours l'été. `jourDe(etat)` : jours écoulés, avec la fraction. `reglerJour(etat, n)` sert aux essais.

**Annuler** rend ou reprend le terrain, mais ne remet jamais le brouillard.

## Toutes les fonctions

Sauf mention, `→ R` veut dire `ResultatDetaille`.

### État et lecture
- `etatInitial(graine = 1) → EtatJeu` · `etatDeDemonstration() → EtatJeu`
- `maisonDe(etat, id)` · `pieceDe(etat, maisonId, pieceId)` · `pieceSous(etat, point) → { maison, piece, index } | null`
- `contoursMonde(maison) → Vec[][]` (une entrée par pièce, même ordre que `maison.pieces`)
- `poseMonde(etat, meuble) → { x, y, angle }` · `tailleMeuble(meuble) → { l, h }` · `pieceDuMeuble(etat, meubleId) → { maisonId, pieceId } | null`
- `versMonde(repere, p)` · `versLocal(repere, p)` · `tousLesIds(etat)` · `segmentsMur(maison)` · `placerOuvertures(maison)`
- Limites : `LARGEUR_MIN`, `SURFACE_MIN`, `ARETE_MIN`, `ANGLE_MIN`, `LARGEURS` (ouvertures), `TAILLE_TAPIS`, `ECHELLES`

### Aimants (`OptionsAimant = { aimant, distance, pas?, maisonId?, angle?, ignorer? }`)
- `aimanterDeplacement(etat, { maisonId }, d, o) → { d, aimants }`
- `aimanterContours(etat, contours, d, o) → { d, aimants }` (pour un plan : `contoursPlan(plan, point, angle)`)
- `aimanterAngle(etat, maisonId, delta, { aimant, tolerance?, pas? }) → { delta, aimants }`
- `aimanterExterieur(etat, { type }, point, angle, { aimant, distance }) → { point, angle, aimants }`
- `aimanterMeuble(etat, { type, l?, h? }, point, angle, { aimant, distance, contreMur? }) → { point, angle, aimants }`

`Aimant = { genre, points }` : un point ou un trait, prêt pour une `Marque` de style « aimant ».

**Portées** (`PORTEES`, en mètres), quelle que soit la `distance` passée : coins et murs des autres pièces 0,35 ; angles et alignements 0,25 ; grille 0,2. En vue large, il reste donc toujours des positions libres entre deux lignes de grille. En vue rapprochée, un mur attire encore à 0,2 m (`JOUR_MIN`), pour ne pas laisser deux murs se recouvrir. `aimant: false` coupe tout.

### Pièces et murs
- Tracer, tirer, couper, supprimer : voir « L'outil Mur, de bout en bout »
- `changerSol(etat, maisonId, pieceId, sol) → R` · `changerMur(…, mur) → R` · `changerPiece(…, { sol?, mur? }) → R`

### Maisons
- `deplacerMaison(etat, maisonId, d, { bloquer? }) → R` · `tournerMaison(etat, maisonId, delta, { bloquer?, pivot? }) → R` · `centreMaison(maison) → Vec`
- `changerToit(etat, maisonId, toit) → R` · `supprimerMaison(etat, maisonId) → R` · `dupliquerMaison(etat, maisonId, decalage?) → R`

Sans `decalage`, une copie se pose au premier endroit libre à côté.

### Portes et fenêtres
- `poserOuverture(etat, { type, maisonId, murId, ou, largeur?, style?, libre? }) → R`, ou `pieceId` et `cote` au lieu de `murId` (`ou` : point du monde ou position 0..1)
- `poserOuvertureAuPoint(etat, type, point, rayon, largeur?, style?) → R`
- `deplacerOuverture(etat, maisonId, ouvertureId, point, rayon?) → R` · `changerOuverture(etat, maisonId, ouvertureId, { largeur?, type? }) → R` · `supprimerOuverture(etat, maisonId, ouvertureId) → R`
- `changerStyleOuverture(etat, cible, style | null) → R` (`cible` de genre « ouverture ») · `typeDuStyle(style) → 'porte' | 'fenetre' | null`

### Ouvrir, fermer et barrer
« Battant » : une porte, ou les volets d'une fenêtre qui en a (`aDesVolets(ouverture)`).
- Joueur : `basculerBattant(etat, ouvertureId) → R` (un toucher) · `ouvrirBattant` · `fermerBattant` · `barrerPorte` (la ferme aussi) · `debarrerPorte`
- Habitudes : `reglerHabitude(etat, maisonId, 'sortie' | 'nuit' | 'jamais') → R` · `reglerHabitudeVolets(etat, maisonId, 'dormir' | 'nuit' | 'ouverts') → R` · `habitudeDe(maison)` · `habitudeVoletsDe(maison)` · `proprietaireDe(maison)` · `HABITUDES` et `HABITUDES_VOLETS` (`{ id, nom, phrase }`)
- Maisons faites de murs : `glisserOuverture` · `bordsOuverture` · `reglerLargeur` · `bornesLargeur` · `piecesSansEntree` ; voir `docs/CONCEPTION-MURS.md`
- Lecture : `etatsOuvertures(etat, maison, moment?) → { [ouvertureId]: { ouverture: 0 | 1, barree } }` · `battantsDe(etat, maison, moment?) → BattantLu[]` · `battantDe(etat, ouvertureId, moment?) → BattantLu | null` · `battantSous(etat, point, { tolerance, toitsOuverts? }) → Cible | null`
- Gens : `REGLES_PORTES` · `peutPasser(etat, ouvertureId, passant, moment?) → boolean` · `ouvrirPour(etat, ouvertureId, passant, moment?) → EtatJeu` · `refermerApres(etat, ouvertureId) → EtatJeu` · `ouvertSurDehors(etat, maisonId, pieceId, moment?) → { nombre, surface, portes, volets, passages }` · `estHabitant(maison, passant)` · `maisonOccupee(etat, maison)` · `auMatin(etat, depuis, jusque) → EtatJeu`
- Règles pures : `barreeSelon(habitude, heure, occupee)` · `voletsFermesSelon(habitude, heure, coucher, veille?)` · `heureCoucher(maison)` · `faitNuit(heure)`

Voir « Portes et volets » plus bas.

### Portails des clôtures
- `poserPortail(etat, { traceId, ou, largeur?, modele? }) → R & { portailId? }` (`ou` : point du monde, ou mètres le long du tracé) · `glisserPortail(etat, portailId, point) → R` · `changerPortail(etat, portailId, { largeur?, modele? }) → R` · `supprimerPortail(etat, portailId) → R` · `reglerHabitudePortail(etat, portailId, 'ouvert' | 'nuit' | 'ferme') → R`
- Lecture : `portailSous(etat, point, tolerance)` · `acceptePortail(type)` · `habitudePortail(portail)` · `HABITUDES_PORTAIL` · `portailsPlaces(trace) → { portail, a, b }[]` · `morceauxCloture(trace) → Vec[][]` · `etatsPortails(etat, heure?)`
- Ouvrir, fermer, barrer : les commandes des portes, avec l'identifiant du portail.

Voir « Chemins, ponts et portails » plus bas.

### Meubles
- Torche, trophée, lanterne murale : refusés sur une porte, une fenêtre ou un passage, et sur un autre objet accroché. L'enseigne pend au-dessus de la porte. Une ouverture percée derrière un objet accroché le décroche (`objetsDecroches`), et `avis` le dit. Une torche sur pied, elle, est rangée juste à côté ; sans place, l'ouverture est refusée.
- `poserMeuble(etat, { type, point, angle?, modele?, l?, h?, teinte?, graine? }) → R`
- `deplacerMeuble(etat, id, point, angle?) → R` · `tournerMeuble(etat, id, angleMonde) → R`
- `changerMeuble(etat, id, { modele?, l?, h?, teinte? }) → R` (taille et teinte : tapis seulement)
- `dupliquerMeuble(etat, id, decalage?) → R` · `supprimerMeuble(etat, id) → R`

### Extérieur
- `poserExterieur(etat, { type, point, angle?, modele?, echelle?, graine?, texte? }) → R` · `deplacerExterieur(etat, id, point) → R` · `tournerExterieur(etat, id, angle) → R`
- `changerExterieur(etat, id, { modele?, echelle? }) → R` · `dupliquerExterieur(etat, id, decalage?) → R` · `supprimerExterieur(etat, id) → R`
- `creerTraceObjet(etat, { type, points, modele?, ferme?, rayonFermeture?, graine?, texte? }) → R` · `lisserTrace(points, { ferme?, rayonFermeture? }) → { trace, ferme }`
- `deplacerTrace(etat, id, d, { bloquer? }) → R` · `changerTrace(etat, id, { modele?, ferme? }) → R` · `dupliquerTrace(etat, id, decalage?) → R` · `supprimerTrace(etat, id) → R`
- `changerTexte(etat, cible, texte) → R` · `porteUnTexte(etat, cible) → boolean` · `texteDe(etat, cible) → string | undefined` · `longueurTexte(type) → number` (0 : pas de texte) · `nettoyerTexte(brut, max?) → string`

### Carte
- `brancherCarte(generateur, climatPour)` · `carteBranchee() → boolean` · `nouvellePartieCarte({ taille, graine }) → EtatJeu` · `modeDe(etat) → 'atelier' | 'carte'` · `carteDe(etat) → Carte | null` · `genererCarte({ graine, taille }) → Carte`
- `casesDuPinceau(etat, points, rayon) → Case[]` · `devisTerrain(etat, cases) → Devis` · `agrandirTerrain(etat, cases) → R` · `rendreTerrain(etat, cases) → R`
- `estAMoi(etat, x, y)` · `estDecouvert(etat, x, y)` · `surfaceTerrain(etat)` · `boiteTerrain(etat)` · `prixCase(etat, x, y)` · `prixZone(etat, cases)`
- `contientCase(masque, x, y)` · `contientPlage(masque, y, debut, fin)` · `nombreCases(masque)` · `boiteMasque(masque)`
- `blocsVisibles(etat, boite)` · `sauvagesDuBloc(etat, bx, by)` · `animauxDuBloc(etat, bx, by)` · `sauvageDe(etat, id)` · `enleverSauvage(etat, id) → R` · `deplacerSauvage(etat, id, point) → R`
- `debroussailler(etat, sauvageId | cases) → R` (avec `devis`) · `devisDebroussaillage(etat, sauvageId | cases) → DevisDebroussaillage` · `estBuisson(sauvage) → boolean`
- `lieuxDe(etat)` · `lieuxDecouverts(etat)` · `natureSous(etat, point, { tolerance }) → CibleNature[]` · `contourNature(etat, cible)`
- `constructible(carte, x, y)` · `estEau(carte, x, y)` · `eauEn(carte, x, y)` · `estRoute(type)` · `PONT_MAX`

### Toucher et sélection
- `quoiSous(etat, point, { tolerance, toleranceSommet?, toleranceMur?, toleranceObjet?, genres?, toitsOuverts?, maisonId?, preferer? }) → Cible[]` · `memeCible(a, b) → boolean`
- `contourCible(etat, cible) → { points, ferme } | null` · `contourMaison(maison) → Vec[][]` · `centreCible(etat, cible) → Vec | null`
- `poignees(etat, cible, recul = 0.8) → Poignee[]` (la rotation, avec son pivot ; coins et murs : `poigneesMurs`)

### Temps
- `jourDe(etat)` · `climatDe(etat) → Climat` · `reglerJour(etat, jour) → R`
- `avancer(etat, dtSecondes) → EtatJeu` · `reglerHeure(etat, heure) → R` · `reglerVitesse(etat, 0 | 1 | 2 | 3) → R` · `facteurVitesse(vitesse) → number` (0, 1, 2, 3 : à afficher tel quel, « ×2 »)

### Historique (100 pas ; l'heure n'en fait pas partie)
- `creerHistorique(etat, limite = 100)` · `pousser(h, etat)` · `annuler(h)` · `refaire(h)` · `peutAnnuler(h)` · `peutRefaire(h)`
- `debutGeste(h)` · `finGeste(h)` · `annulerGeste(h)`

### Plans
- `PLANS` (plans tout faits) · `planToutFait(id)` · `poserPlan(etat, plan, point, angle = 0) → R` (centre du plan en `point`) · `contoursPlan(plan, point, angle?) → Vec[][]`
- `enregistrerPlan(plans, etat, maisonId, nom) → { ok, plans, planId } | { ok: false, raison }` · `supprimerPlan(plans, planId)`

Un plan personnel se pose avec la même commande `poserPlan`. La liste vit hors de `EtatJeu` : garde-la à part et range-la avec `magasinPlans()`.

### Sauvegarde
- `serialiser(etat) → string` · `deserialiser(texte) → { ok, etat, reparations } | { ok: false, raison }` · `serialiserPlans` · `deserialiserPlans`
- `creerCollectionPays() → CollectionPays` : `charger()`, `lister()`, `ouvert()`, `reprendre()`, `ouvrir(id)`, `creer(…)`, `ajouter(etat, nom?)`, `dupliquer(id)`, `renommer(id, nom)`, `supprimer(id)`, `fermer()`, `sauver(etat)`, `sauverMaintenant(etat?)`, `finir()`, `support()`, `poids()` · `nomDePays(graine) → string` · `PAYS_MAX`
- `magasinPartie()` (Atelier) · `magasinCarte()` (ancien pays unique) · `magasinPlans()` → `Magasin` : `charger()`, `sauver(valeur)`, `sauverMaintenant(valeur?)`, `finir()`, `effacer()`, `support()`

## Ce que font les limites

| Situation | Effet |
|---|---|
| Coin, mur, pièce ou maison tirés trop loin | arrêtés à la limite (`bloque`) |
| Pièce fermée trop petite | mur refusé, avec la zone |
| Point tracé hors du terrain | ramené au bord |
| Meuble dans un mur, arbre dans une maison | rangé à la place valable la plus proche |
| Coin, mur, pièce ou maison déjà collés à la limite | `bloque`, état d'origine : jamais refusé |
| Mur posé ou poussé sur un meuble, dedans ou au jardin | le meuble est rangé à la place la plus proche, `avis` le dit |
| Mur poussé sur un meuble qui n'a plus aucune place | le mur s'arrête (`bloque`) ; une création est refusée |
| Grand objet du dehors (serre, étal, charrette…) posé sur une maison, sur un autre grand objet, ou tourné là où il ne tient pas | refusé, avec son emprise en `zone` |
| Grand objet poussé contre une maison, un autre grand objet | arrêté à la limite (`bloque`) |
| Maison bâtie, étirée, déplacée, tournée ou copiée contre un tel objet | comme contre un arbre : refusée ou arrêtée |
| Aller-retour du doigt en traçant une clôture | une seule ligne ; une boucle doit entourer au moins 0,5 m² |
| Pièce tracée autour d'un meuble de jardin | le meuble entre dans la maison |
| Mur devenu trop court pour sa porte | porte retirée, `avis` le dit |

**Emprise des objets du dehors.** Un objet dont la fiche donne `l` et `h` occupe ce rectangle, tourné et mis à l'échelle avec lui : `empriseObjet(objet)` le rend dans le monde (`null` pour un arbre, dont la couronne surplombe, et pour un objet mural). Il peut mordre de 0,35 m (`JEU_OBJET`) sur une maison. Entre eux, seuls les objets d'au moins 2 m de long s'évitent : une lanterne se pose dans une serre. Posé ou déplacé, l'objet entier rentre sur le terrain. Pour un objet d'au moins 2 m, `contourCible` rend ce rectangle (4 points) et `quoiSous` le touche avec 0,3 m de marge ; les autres gardent leur rond. `tournerExterieur` est la seule rotation refusée en cours de route : garde alors le dernier angle accepté. Ce qui se chevauchait déjà dans une ancienne partie se charge tel quel et reste déplaçable.

Une pièce : 1 m de large au moins dans tous les sens, 2 m², murs de 0,4 m au moins (pour les pans coupés), coins de 30° au moins.

## L'outil Mur, de bout en bout (pour l'interface)

Le modèle est prêt ; l'interface n'est pas encore branchée. Conception et tableaux complets : `docs/CONCEPTION-MURS.md`.

**1. À l'ouverture d'une partie.** `etat = mettreEnMurs(etat)`, une fois, avant de créer l'historique. Les parties d'avant la version 3 sont déjà converties à la lecture, mais une maison créée depuis par l'ancien outil est encore en pièces. Une maison ou une **enceinte** (murs qui ne ferment aucune pièce) se cherche par `batiDe(etat, maisonId)` ; `batis(etat)` les donne toutes. L'identifiant ne change pas quand l'une devient l'autre.

**2. Tracer, en chaîne.** Le même geste sert aux murs, murets, clôtures, haies et chemins peints ; seul l'outil change.
```ts
let chaine = nouvelleChaine({ genre: 'mur', options: { mur, toit, sol } });     // muret : options.genre = 'muret' ; poteaux : 'poteaux'
// clôture, haie : nouvelleChaine({ genre: 'trace', type, modele }) ; chemin : { genre: 'sol', sol, largeur }

const v = viserChaine(etat, chaine, doigt, { aimant, distance });               // à chaque mouvement ; distance = 14 px en mètres, 0,35 au plus
const r = avancerChaine(etat, chaine, v.point);                                 // au toucher ; et sans l'enregistrer, pour l'aperçu
if (r.ok) { h = pousser(h, r.etat); chaine = r.finie ? nouvelleChaine(chaine.outil) : r.chaine; }
```
- Le premier toucher ne change pas l'état : il pose le départ. Chacun des suivants ajoute un trait et un pas d'annulation. Un refus laisse la chaîne intacte : montre `raison` et `zone`.
- `v.aimants` sont les repères à dessiner. `sens` dit ce qui est reconnu, et `NOMS_AIMANT[sens]` donne le mot (« Angle droit », « Fermer »…). `v.longueur` est à afficher ; `v.ferme` : ce toucher fermera la forme.
- **Tracer droit.** Un trait à moins de `REDRESSE` (8 à 12°) d'un angle droit, du prolongement ou d'une parallèle la prend, dans toutes les vues ; 5° pour le 45°. Au-delà, il est voulu de biais et reste libre. Donne `doigt: metres(14)`, sans plafond, avec `distance` : de près, la marge se resserre à 8° ; sans `doigt`, elle est toujours de 12°. Le bout ne bouge jamais de plus de 1,6 m. Le coin d'avant la fermeture se met d'équerre avec le premier, pour que le dernier mur soit droit.
- **Rejoindre un mur.** Un mur qui va vers un autre le rejoint à une largeur de `doigt` près (90 cm au plus ; 45 cm pour le premier coin), et prend un coin qu'il frôle. Un mur qui longe l'autre n'est pas attiré. Pour un coin qu'on tire (`aimanterCoin`), rien de cela : l'aimant reste celui des 25 cm, pour que le coin suive le doigt.
- `aimant: false` : angle et longueur libres. Le premier coin, les coins et les murs attirent encore, de plus près, sinon rien ne se fermerait au doigt.
- `finie` : la forme est fermée, ou le trait a rejoint un mur déjà là. Bouton « Terminer » : oublie la chaîne, ce qui est tracé reste.
- Après « Annuler » pendant un tracé : `chaine = reculerChaine(chaine) ?? nouvelleChaine(chaine.outil)`.

**3. Toucher.** `mursSous(etat, point, { tolerance, preferer, toitsOuverts, maisonId? })`, `tolerance` = 22 px en mètres. L'ordre est réglé : poignée de largeur de l'ouverture sélectionnée, ouverture en face du doigt, coin, puis mur. Rien trouvé : `quoiSous` pour la pièce, le meuble, la maison. `contourMur` donne le point ou le trait à dessiner, et la longueur ; `poigneesMurs(etat, maisonId)` toutes les poignées ; `memeTouche` compare deux sélections. Une sélection peut disparaître après un geste : `contourMur` rend alors `null`.

**4. Tirer.** Toujours depuis l'état du début du geste.

| Touché | À chaque mouvement |
|---|---|
| `coin` | `a = aimanterCoin(base, maisonId, coinId, doigt, o)`, puis `deplacerCoin(base, maisonId, coinId, a.point)` |
| `pan` | `d = distanceMur(base, maisonId, murId, doigt)`, `a = aimanterPan(base, maisonId, murId, d, o)`, puis `deplacerPan(base, maisonId, murId, a.distance)` |
| `ouverture` | `glisserOuverture(base, maisonId, ouvertureId, doigt)` ; pour l'emmener sur un autre mur, `deplacerOuverture` |
| `bord` | `reglerLargeur(base, maisonId, ouvertureId, bord, doigt)` |
| maison ou enceinte | `aimanterDeplacement`, `deplacerMaison`, `tournerMaison`, comme avant |

Une limite n'annule pas le geste : il s'arrête au plus loin, avec `bloque: true`, la phrase dans `avis` et l'endroit dans `zone`. Pour qu'un mur se plie, propose « Couper en deux » (`couperMur(etat, maisonId, murId, point)`, là où l'on a touché : sur une porte, le coin va juste à côté) avant de tirer.

**5. Menu d'un mur.** `changerMateriauMur(etat, maisonId, materiau, murId?)` (sans `murId` : toute la maison) · `changerGenreMur(etat, maisonId, murId, 'muret' | 'poteaux' | null)` · `couperMur` · `supprimerMur` · `poserOuverture(etat, { type, maisonId, murId, ou, style?, libre? })` (`libre` : passage sans porte). Pas de fenêtre dans un muret. Un portillon (`estPortillon(style)`) ne va que dans un muret : ne le propose que là, à côté des portes ordinaires. Un muret redevenu mur plein change ses portillons en portes du même niveau.

**6. Pièce sans entrée.** `poserMur`, `avancerChaine`, `supprimerMur` et les gestes rendent `sansEntree` quand une pièce naît sans porte ou perd la sienne. Pose la question une fois, puis `poserOuverture(etat, sansEntree[0].proposition)` telle quelle (`proposition` peut manquer si aucun mur n'a la place).

**7. Maison rouverte.** Si un mur retiré ouvre la maison, elle passe dans `etat.enceintes` avec l'avis « Cette maison n’est plus fermée. ». `souvenirs` garde le contour et le sol de chaque pièce ouverte, à dessiner grisés, à ciel ouvert. Les meubles restent en place, et se manient comme ceux du jardin (`maisonId` est null) : choisir, déplacer, sortir, tourner, copier, supprimer. Dès que la forme se referme, tout revient. Ce qui ne tient plus est rangé à côté du mur, ou reste dehors, et l'avis le dit. Un objet accroché (trophée, torche, enseigne, lanterne murale) dont le mur est parti est **décroché** : posé par terre là où il était, éteint, et l'avis le dit. `objetsDecroches(etat)` donne leurs identifiants (même référence tant que rien ne bouge) ; rien n'est enregistré, c'est l'absence de mur derrière lui qui le dit. Si le mur revient au même endroit, l'objet y est de nouveau ; sinon le joueur le remet sur un mur avec les commandes habituelles. Un mur qu'on tire emmène ce qu'il porte.

**8. Phrases.** `raison` (refus) et `avis` sont toujours UNE phrase prête à montrer ; `autresAvis` donne les suivantes, à montrer au plus une par une. N'en écris pas d'autres pour ces cas.

## Poteaux et toits sans murs (pour l'interface)

Halle, auvent, galerie, porche, appentis : une forme fermée dont au moins un côté est une rangée de poteaux **qui donne dehors**. Elle a un toit, compte dans `etat.maisons`, et le reste se passe comme dehors.

- **Tracer.** Le même outil Mur, avec `options.genre = 'poteaux'` et un matériau. Un appentis : pars d'un mur de la maison, trace trois côtés de poteaux, reviens sur le mur. On peut mêler murs et poteaux dans une même chaîne.
- **Changer un côté.** `changerGenreMur(etat, maisonId, murId, 'poteaux' | 'muret' | null)`. Un mur devenu poteaux perd portes et fenêtres (`ouverturesRetirees`) ; la pièce garde son sol, et l'avis dit qu'elle est ouverte sur le dehors. Une halle fermée de tous côtés redevient une pièce : sans sol, elle reçoit de la terre battue, et `sansEntree` propose une porte. C'est refusé si cela enferme un objet du dehors.
- **Sol, facultatif.** Aucun au départ, quel que soit `options.sol`. `changerSol(etat, maisonId, pieceId, sol)` en pose un ; `changerSol(…, SANS_SOL)` l'enlève : à ne proposer que si `estHalle(maison, pieceId)`. Sans sol, on y peint comme dehors (`peindreSol`).
- **Dessous.** Meubles (ils suivent la halle), objets du dehors (ils restent où ils sont si on la bouge), clôtures : tout se pose, avec les mêmes commandes. Ne refuse donc pas un objet parce que `pieceSous` répond : demande `lieuSous(etat, point)`, qui dit `'dehors'`, `'halle'` ou `'dedans'`. Les arbres n'y vont pas. Rien ne se pose à cheval sur une rangée de poteaux, sauf une route ou une clôture.
- **Menus.** Pas de porte ni de fenêtre sur des poteaux. `piecesSansEntree` ne parle jamais d'une halle.
- **Salle à colonnes.** Des poteaux entre deux pièces fermées ne font pas une halle : les deux parts gardent leur sol et leur chaleur, et une seule porte leur suffit.

Le mur entre une pièce et une halle est une façade : portes barrées par l'habitude, volets, froid, prix. `segmentsMur` en fait pourtant une `cloison`, et le calcul du toit en a besoin. Pour savoir si un mur donne dehors, demande `facade(maison, segment)` : le segment tourné vers le dehors, ou null.

## Les pancartes suivent leur maison (pour l'interface)

Une pancarte, une enseigne ou une lanterne murale à moins de 60 cm (`PORTEE_PANCARTE`) d'un mur extérieur est à cette maison ; on l'éloigne, elle ne l'est plus. Rien n'est enregistré : c'est sa place qui le dit, donc les anciennes parties en profitent.

Une pancarte **à texte** (`porteUnNom`) se pose aussi contre une halle sur poteaux ; une enseigne ou une lanterne a toujours besoin d'un vrai mur. À quel lieu elle donne un nom : `src/simulation/noms-lieux.ts`.

- `maisonDePancarte(etat, exterieurId)` : la maison qu'elle suit, ou null. Quand on choisit une pancarte, montre-le : un petit trait vers le mur, ou le contour de la maison éclairci. `pancartesDe(etat, maisonId)` : l'inverse, à éclairer quand on choisit la maison.
- `deplacerMaison`, `tournerMaison`, `dupliquerMaison` (même texte), `deplacerPan` et `deplacerCoin` les emmènent, dans le même pas d'annulation. Place prise : elle se met juste à côté.
- `supprimerMaison` : elle reste où elle est, détachée. Une enseigne ou une lanterne murale est alors décrochée, à remettre sur une autre façade.

## Le sol peint (pour l'interface, le rendu et le moteur)

Un seul outil, dedans comme dehors. Les cases font un demi-mètre (`COTE_DALLE`).
- **Dehors** (terrasse, cour, parvis, sous une halle sans sol) : `etat.dallages`, un masque par matériau, dans la grille du monde. Il tient au terrain ; une maison posée dessus le cache sans l'effacer.
- **Dedans** : `maison.dalles`, un masque par matériau, dans le repère de la maison, par-dessus le sol de base de la pièce. Il tient à la maison. Une halle qui a un sol est « dedans ».

```ts
const cases = casesPinceauSol(base, pointsDuDoigt, largeurM);   // PINCEAUX_SOL : 0,5 · 1 · 2 · 3 · 4 m
const devis = devisSol(base, cases, sol);                       // { acceptees, refusees, surface, cout, raison? } ; sol null : la gomme
const r = peindreSol(base, cases, sol);                         // au lever du doigt : UN pas d'annulation ; gommerSol(base, cases)
const z = remplirSol(base, point, sol);                         // dehors : zone fermée ; dans une pièce : toute la pièce ; sol null : efface
```
- **Le pinceau s'arrête aux murs.** Près d'une maison, chaque case porte `lieu` : la pièce d'où le doigt l'a touchée, vide pour le dehors. Garde-le. Si tu cumules des cases par clé, la clé est `x, y, lieu` : une case à cheval sur un mur peut venir une fois de chaque côté. Un trait qui passe de la pièce au dehors peint les deux. Sans `lieu`, une case peint de tous les côtés.
- **Gommer** rend l'herbe dehors, le sol de base dedans. Peindre une pièce avec son propre sol de base revient à gommer.
- **Remplir une pièce** change son sol de base et retire ce qui était peint dessus. `changerSol` (toucher la pièce) fait de même, même avec le sol qu'elle a déjà : elle est remise à neuf.
- Toutes les matières se peignent partout, gravier et pavés compris. Peindre contourne arbres et rochers, sans avis. Refus : hors de ton terrain, maison d'un autre.
- Pendant le geste, garde tous les points et repars de `base`. `solPeintEn(etat, point)` : le matériau peint sous le doigt, dedans ou dehors ; null dans une pièce veut dire son sol de base.
- **Prix.** `devis.cout.total` pour le geste, pont compris ; `devisDallages(etat)` pour le dehors et ses ponts ; `devisMaison(maison)` pour le dedans. Seul ce qui se voit se paie : le fond caché par un sol peint n'y est pas.

**Le sol suit le lieu où il se trouve.** Une cloison ajoutée ou retirée ne le change pas. Un mur tiré vers l'intérieur : ce qui sort de la pièce devient un sol du dehors. Maison déplacée, tournée, copiée, réunie à une autre, gardée en plan : il la suit. Maison supprimée : il part avec elle. Maison rouverte : il attend, avec le sol de base. Halle sans sol qu'on ferme : ce qui était peint par terre entre dans la maison. Si on lui donne un sol avec `changerSol`, il cache ce qui est peint par terre, qui reparaît quand on le retire.

**À dessiner** : `solsDedans(maison)` rend une entrée par pièce, même référence tant que rien ne change :
`{ salleId, contour, fond, peints: [{ sol, x, y, cases }], surfaces, ouverte? }`. Tout est dans le repère de la maison. Dessine `fond`, puis chaque masque, le tout découpé par `contour` : les cases à cheval continuent exprès sous les murs. La case (i, j) d'un masque commence à ((x + i) ; (y + j)) × `COTE_DALLE`, et `x`, `y` peuvent être négatifs. Les motifs à cadre ou à centre n'ont pas de sens sur un morceau : le modèle ne dit que la forme, le dessin décide.

## Chemins, ponts et portails

Il n'y a plus de routes : un chemin est un sol peint. Celles des vieilles parties sont converties à la lecture, à la même largeur et à la même place ; `creerTraceObjet` les refuse. `convertirRoutes(etat)` convertit une partie bâtie par du code. Les fiches et recettes `route_*` ne servent plus qu'à cela : ne les propose jamais.

**Interface : au doigt.** Donne le chemin du doigt et la largeur, sinon aucun pont ne naît :
```ts
const options = { trait: pointsDuDoigt, largeur };             // points du monde, dans l'ordre
devisSol(base, cases, sol, options);                           // en plus : ponts?, portails?
peindreSol(base, cases, sol, options);
```
**Interface : de point en point.** `nouvelleChaine({ genre: 'sol', sol, largeur })`, puis `viserChaine`, `avancerChaine`, `reculerChaine` et « Terminer », exactement comme un mur. Un pas d'annulation par trait. Le trait ne peint que là où sont ses deux bouts : il passe derrière une maison sans peindre dedans.

**Ponts.** `etat.ponts`, chacun un tablier droit de `a` à `b`. Il naît quand le trait quitte une rive à soi et en retrouve une autre, à 30 m au plus ; sinon le sol s'arrête à la rive et `avis` dit pourquoi. Repeint d'une rive à l'autre, il change de sol et de largeur. Il part quand on gomme au-dessus de l'eau, quand il n'y a plus de sol peint à l'une de ses têtes, ou quand on rend sa rive. `pontSous(etat, point)` le trouve.

**Vieux ponts.** Le lieu à découvrir « vieux pont » se traverse, même rompu : des planches passent le trou. Un chemin qui le croise ne bâtit rien ; il est mené jusqu'à ses deux têtes, et `avis` le dit. `pontsPraticables(etat)` donne tous les ponts où l'on marche, ceux du joueur et ceux-là ; ne dessine que `etat.ponts`. Aucun sol n'est jamais enregistré sur l'eau.

**Portails.** `trace.portails`, pour toute clôture (`acceptePortail(type)`) : piquets, muret de pierre, haie, palissade, clôture tressée, grille. Un chemin de point en point en pose un tout seul à chaque clôture qu'il traverse, et `avis` le dit. Le pinceau aussi, dès que tu passes `trait`, si le doigt passe pour de bon de l'autre côté (60 cm) ; longer la clôture n'en pose pas. L'inverse aussi : une clôture posée, prolongée, fermée, copiée ou déplacée en travers d'un chemin peint y met un portail, dans le même pas d'annulation. Compte comme chemin tout sol peint dehors qu'elle traverse d'un bord à l'autre sur moins de 4,5 m (`CHEMIN_MAX`), avec du sol peint des deux côtés : longer le bord d'une cour, ou finir sur le chemin, n'en pose pas. À la main : bouton « Portail » dans le menu d'une clôture, puis `poserPortail`.
- **Muret de l'outil Mur** : même règle dans les deux sens, avec un passage libre (3 m au plus) au lieu d'un portail, et l'avis « Un passage est ouvert dans le muret, pour le chemin. ». `devisSol` rend `passages`. Un mur plein, lui, barre le chemin.
- Un chemin repeint un peu à côté d'un portail l'élargit pour passer aussi, jusqu'à 4 m.
- Il suit sa clôture, déplacée, copiée ou prolongée. Son identifiant vit dans `etat.portes` : `basculerBattant`, `ouvrirBattant`, `fermerBattant`, `barrerPorte`, `debarrerPorte`, `battantDe` et `peutPasser` le prennent tel quel. `battantSous` ne le voit pas : essaie `portailSous` ensuite.
- Il est ouvert au départ, habitude « Toujours ouvert ». Touché à la main, il reste ainsi jusqu'à ce qu'on le touche de nouveau ou qu'on règle son habitude. Barré, il n'arrête que les gens d'ailleurs. Quelqu'un qui le passe le referme derrière lui : l'état ne change pas.

**À dessiner.**
- Un pont : tablier droit de `a` à `b`, large de `largeur`, qui porte `sol`. Bois pour la terre battue et les planchers, pierre pour le reste. Par-dessus l'eau et les sols peints, sous les objets et les gens.
- Une clôture : `morceauxCloture(trace)` donne ce qui reste plein ; `portailsPlaces(trace)` les deux poteaux de chaque portail ; `etatsPortails(etat, heure)` s'il est ouvert (objet neuf à chaque appel). Trois dessins (`MODELES_PORTAIL`), dans la matière de la clôture ; pour une haie, une arche ou un portillon de bois.
- Le bord d'un sol dehors dépend de la matière, et deux sols qui se touchent se fondent. Rien n'est enregistré : tout se lit dans les masques.

**Simulation.** `coutMarche(etat, point)` : coût d'un mètre à pied sur le sol peint ou le pont, null ailleurs (herbe : 1). Un pont rend l'eau praticable. Une clôture arrête sauf entre `a` et `b` de ses portails.

## Portes et volets

Une porte est ouverte ou fermée, barrée (verrouillée) ou non ; barrée, elle est toujours fermée. Des volets sont ouverts ou fermés. Une fenêtre sans volets n'a pas d'état.

- **Qui décide.** Ce que personne n'a touché suit l'habitude de la maison.
  - Portes du dehors : `sortie` (par défaut : barrées la nuit, et quand la maison est vide), `nuit`, `jamais`. Tant que la partie n'a pas de gens, une maison compte comme occupée. Les portes entre deux pièces ne se barrent qu'à la main.
  - Volets : `dormir` (par défaut), `nuit` (du coucher au lever du soleil, 20 h à 6 h), `ouverts`. Avec `dormir`, ils sont ouverts si quelqu'un veille dans la pièce, fermés si on y dort ; dans une pièce sans personne, ils se ferment à `heureCoucher(maison)`, entre 21 h et 23 h 30 selon la maison, et se rouvrent à 6 h.
- **Ce qu'on fait à la main.** Une porte laissée ouverte le reste, même la nuit, jusqu'à ce que quelqu'un la ferme. Fermée, elle suit de nouveau l'habitude. Barrée ou débarrée, elle le reste jusqu'à ce que quelqu'un y passe ou qu'on règle l'habitude. Des volets touchés restent ainsi jusqu'à 6 h, ou jusqu'à ce qu'on règle leur habitude.
- **Maison d'un autre** (`proprietaire`) : le joueur ne peut ni la barrer, ni la débarrer, ni toucher ses volets, ni régler ses habitudes ; il peut pousser une porte non barrée.
- **Interface.** En mode Regarder : `battantSous`, puis `basculerBattant`. Il trouve les battants du dehors même sous un toit fermé, là où `quoiSous` ne rend que « maison ». Ces commandes passent par `pousser` sans créer de pas d'annulation : ne jette donc pas l'état parce que `h.passe` n'a pas bougé, et pense à sauver. Régler une habitude s'annule, comme changer le toit.
- **Moteur.** `etatsOuvertures` se donne tel quel à `OptionsMaison.etats` ; au moteur d'animer de 0 à 1. Même objet tant que rien n'a changé. À relire à chaque image : l'heure et les gens suffisent à changer un battant sans que `maison` change.
- **Simulation.** `brancherPortes(REGLES_PORTES)`. Au passage d'une porte : `ouvrirPour`, puis `refermerApres` une fois la personne de l'autre côté. Quand l'horloge avance sans passer par `avancer` du modèle : `auMatin(etat, heureAvant, heureAvant + heures)`. Froid : `ouvertSurDehors` compte tout ce qui est ouvert, à toute heure ; `REGLES_PORTES.ouvertesDehors` ne compte les volets que la nuit. Sous une halle, chaque rangée de poteaux compte comme un passage ouvert ; qui s'y trouve n'occupe pas la maison.
- **Ce qui suit.** La sauvegarde garde tout. « Dupliquer » et les plans gardent les habitudes, pas l'état du moment ni le propriétaire. « Annuler » ne touche jamais à un battant.

## Étages, grenier et sous-sols

Ils sont DANS le plan de leur maison (`PlanMaison.etages`, `liaisons`, `lucarnes`) et la suivent partout : déplacée, tournée, copiée, réunie, coupée, annulée, enregistrée. `pieces`, `murs` et `ouvertures` d'une maison sont toujours ceux du bas, et `etat.meubles` contient ceux de tous les niveaux : `meublesEnBas(etat.meubles)` pour ceux du bas et du dehors. Fichier : `etages-maison.ts`.
```ts
const vue = vueDuNiveau(h.present, 1);                       // l'étage y est le rez-de-chaussée
const r = poserMur(vue, a, b, options);                      // murs, sols, portes, meubles : les commandes du modèle
const s = r.ok ? rendreNiveau(h.present, 1, r.etat) : r;     // refuse, en une phrase, ce qui serait dans le vide
if (s.ok) h = pousser(h, s.etat);
```
`rendreNiveau` rapporte les murs, les sols, les meubles, l'état des portes et des volets, les habitudes et le toit. Un niveau tient sur celui du dessous, partout et pas seulement à ses coins (`tientDessus`) : tirer, ouvrir ou couper le bas, ou un étage sous un autre, est refusé si celui du dessus tombait (`neTientPlus`).

**Un étage commencé.** Il n'y a pas de tuile « Étage » : `poserLiaison` (`chantier-etages.ts`) fait MONTER du niveau regardé, jusqu'où le joueur l'a dit (« Il mène où ? » : `destinations`), et commence ce niveau s'il n'existe pas (`EtageMaison.commence`). À l'étage, le joueur peint le sol et trace les murs avec les outils d'en bas, ou `commeEnBas` recopie ceux du dessous ; au grenier, le premier trait de sol planchéie tout l'espace sous le toit. Tant qu'aucune pièce n'est fermée, `estCommence` est vrai : le niveau se garde et s'enregistre, mais il ne se bâtit pas, ne coûte rien, et le toit du dessous reste. Qui compte des niveaux lit `niveauxFaits`, pas `niveauxDe`. Sous un grenier déjà là, l'étage reste commencé tant que ses pièces ne le portent pas tout entier (`porteLeGrenier`), et le grenier tient encore sur le bas (`appuiDe`) ; puis il monte avec le toit, et n'est plus accessible tant que l'étage n'est pas bâti (`niveauPret`).

**Balcon, du trait aux poteaux.** `rendreOutils` (`balcon-pose.ts`) garde la forme d'un sol peint hors des murs et contre la maison, à la case, sans ce qui est trop petit (`contour.ts`), et plante ses poteaux le long de son bord, au niveau du dessous, avant d'appeler `rendreNiveau` ; la gomme les refait de même. Un plancher qui couvre toute sa galerie (`galeries.ts`) en a exactement la forme, biais compris : `balconDe`. Tirer une rangée de poteaux fait suivre le plancher (`suivreBalcons`, `balcon-suivi.ts`, appelé par `conclure`) ; ce qui est posé sur le bout ôté refuse le geste.

**Balcon.** Un sol peint hors des pièces, au-dessus d'une galerie à poteaux (`surPoteaux`), est le plancher d'un balcon : il reste dans les `dalles` du niveau. `surBalcon` dit si l'on est dessus. Ce qu'on y pose est, pour un meuble, dans `etat.meubles` avec `auNiveau` ; pour un objet du dehors, dans `EtageMaison.dehors`, que la vue montre dans `exterieurs` : il n'est donc PAS dans `etat.exterieurs`.

**Sous-sol.** `poserLiaison` avec `mene: 'soussol'` commence −1 (ou −2, depuis −1). Une `vue` de sous-sol porte `carte.sousTerre` : ni eau, ni nature, ni pont. On y peint la ZONE avec l'outil Sol : `zoneEnPieces` (`zone-soussol.ts`, appelé par `rendreOutils`) dresse d'un coup les murs autour, redresse un bord qui tremble d'une case, et refait avec elle les pièces que l'on n'a pas encore creusées et qu'elle touche ; contre une pièce déjà creusée, elle en fait une autre, avec sa porte. Tant que l'escalier n'y arrive pas, le niveau reste commencé. Une pièce, c'est une `salle` : `pieces` n'en est que les morceaux, qui portent le même `id`. Où l'on ne creuse pas, et pourquoi : `sous-sol-terrain.ts` (`refusDeCreuser`, `RAISONS_TERRAIN`) : hors de son terrain, sous une famille, à moins de trois mètres de l'eau, dans la roche, chez une autre de ses maisons. Une fenêtre y est toujours refusée.

Tant que `MAISONS_BRANCHEES` est éteint, aucune commande n'en crée.

## Pour qui modifie le modèle

- Toute commande de construction finit par `conclure` (`murs.ts`) : déduire les salles, séparer ou réunir les maisons, ajuster les ouvertures, ranger et rattacher les meubles, faire suivre les sols peints.
- Un champ ajouté à l'état doit être lu dans `sauvegarde.ts`, sinon il est perdu au rechargement. Un changement incompatible : augmenter `VERSION_ETAT` et ajouter une entrée à `MIGRATIONS`.
- L'état porte un `compteur` d'identifiants : garde-le en copiant l'état avec `{ ...etat }`.
- Une maison qu'on pose ou qu'on bouge passe par `installerBati` (`retouches.ts`), qui vérifie sa place (`fauteBati`) puis appelle `conclure`.
