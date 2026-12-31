# Guide du moteur

Pour l'interface : `src/jeu/contrat.ts` dit QUOI passer, ce guide dit COMMENT s'en servir sans ralentir le jeu. Démonstration complète : `banc.html` et `src/jeu/banc/main.ts`.

## Démarrer

```ts
import { creerMoteur } from '../moteur';

const moteur = creerMoteur(canvas); // canvas vierge : ne jamais avoir appelé getContext dessus
const tailler = () => moteur.redimensionner(innerWidth, innerHeight, devicePixelRatio);
tailler();
addEventListener('resize', tailler);

function image(t: number) {
  requestAnimationFrame(image);
  moteur.rendre(etat, camera, affichage, t / 1000);
}
requestAnimationFrame(image);
```

- Appeler `rendre` à **chaque** `requestAnimationFrame`, sans se demander si quelque chose a changé : le moteur compare et ne fait rien si tout est pareil. C'est aussi là qu'il range les images qui arrivent et fait avancer les fondus.
- Le moteur règle lui-même la taille du canevas (`width`, `height`, `style`). Mettre `touch-action: none` sur le canevas.
- `moteur.detruire()` libère tout ; le canevas ne peut plus resservir.
- `creerMoteur` renvoie un `MoteurJeu` : le `Moteur` du contrat, plus `diagnostic()` et `pret()` (tout ce qui est visible est net : écran de chargement, captures).
- Options (toutes facultatives) : `memoireMo`, `densiteMax`, `finesseAuto`, `sansOuvrier`.

## Pendant un geste

- État provisoire dans `affichage.apercu`, à chaque image si besoin. Garder les **mêmes références** pour ce qui ne bouge pas : c'est ainsi que le moteur sait quoi laisser tranquille.
- Garder le **même `id`** pour l'objet manipulé : son ancienne image reste affichée jusqu'à l'arrivée de la nouvelle. Un `id` neuf à chaque image le ferait clignoter.
- Au relâchement, remplacer `etat` et retirer `apercu` dans la même image.
- L'heure vient toujours de `etat.horloge`, jamais de l'aperçu.
- Un plan modifié (mur tiré, pièce ajoutée) s'affiche avec un petit retard sur le doigt (quelques images). Les marques, elles, sont immédiates : **toujours dessiner le contour en cours avec une marque**, c'est elle qui colle au doigt.
- Conversion : `moteur.ecranVersMonde(camera, { x, y })`, en pixels CSS depuis le coin du canevas. Zoom centré sur les doigts : voir `zoomer` dans le banc.

## Marques

Points en mètres, **dans le monde** (convertir ceux d'une maison : position, puis angle). Dessinées après l'éclairage, taille fixe à l'écran. Les bulles des pancartes passent devant les contours et derrière les poignées.

| Besoin | Marque |
|---|---|
| Objet sélectionné | `{ style: 'selection', points: contour, ferme: true }` |
| Poignée d'angle | `{ style: 'poignee', points: [p] }` |
| Poignée tenue | `{ style: 'poigneeActive', points: [p], texte: '3,1 m' }` |
| Fantôme de ce qu'on pose | `{ style: 'fantome', points: contour, ferme: true }`, ou l'objet lui-même dans `apercu` |
| Endroit refusé | `{ style: 'erreur', points: zone, ferme: true }` (la `zone` d'un `Resultat`) |
| Alignement | `{ style: 'aimant', points: [a, b] }` |
| Mesure | `texte` sur une marque de deux points : placé au milieu, à côté du trait |

- Le rond d'une poignée fait 16 à 22 px. **La zone tactile de 44 px au moins est à la charge de l'interface** : chercher la poignée la plus proche à moins de 22 px, avec `mondeVersEcran`.
- Les marques d'un seul point passent devant les autres. Un `texte` reste dans l'écran.
- Un seul coup d'œil : un contour de sélection et ses poignées, pas toutes les maisons à la fois.

## Toits, grille, lumière

- `moteur.toitsEnAttente()` : maisons dont le toit est demandé ouvert et dont l'intérieur n'est pas encore prêt.
- `toitsOuverts` : le moteur anime le fondu (250 ms). Avant de s'ouvrir, le toit attend que chaque image de l'intérieur soit là (`interieurPeint` : meubles, battants, murs, plancher, silhouettes de leurs ombres). Une fiche ne suffit pas : mémoire pleine, les images peintes d'avance sous un toit fermé partent les premières. Il renonce 4 s (8 sur la carte) après la dernière chose arrivée, et au plus tard au bout de 20 s ; ce qui manque encore vient ensuite d'un seul coup ; et jamais il ne s'ouvre sur une maison sans murs (sauf panne : 16 s). Cet intérieur passe devant tout autre travail. Le toit s'ouvre d'un bloc, à toutes les échelles visibles.
- `grille: true` : 0,5 m, 1 m et 5 m ; les traits fins s'effacent en dézoomant.
- Chaque `atre_pierre` posé dans une pièce reçoit sa cheminée fumante sur le toit. Rien à faire.
- Toutes les pièces sont tenues pour habitées : leurs lampes s'allument la nuit.

## Pancartes et banderoles

- La pancarte ne porte que de fausses lignes d'écriture. Le champ `texte` de l'objet posé ou tracé s'affiche tout seul dans une **bulle** au-dessus d'elle, à partir d'environ 28 px par mètre, et y reste tant qu'on est près. Sans texte, pas de bulle, même si la pancarte est choisie : à l'interface d'y montrer son champ d'écriture.
- Changer le texte = un nouvel objet dans l'état. Cela ne repeint pas la pancarte : on peut le faire à chaque lettre tapée, par `apercu`.
- Deux étiquettes qui se gênent s'étagent ; s'il n'y a plus de place, la plus éloignée du centre se cache. Une étiquette en place y reste pendant que la carte glisse.
- L'objet dont le point de texte est **dans une marque `selection` fermée** garde toujours son étiquette : rien d'autre à faire que dessiner la sélection.
- `affichage.etiquettes` (facultatif) : `'auto'` par défaut, `'toujours'`, `'jamais'` (cache tout, même l'objet choisi).
- `affichage.noms` (facultatif, en Regarder) : les noms des lieux, au-dessus de leur pancarte. Ils se lisent de plus loin qu'un texte libre, et cherchent une place dessous, d'un côté, de l'autre, puis plus haut. `affichage.pancartesDeLieu` : ces pancartes n'ont pas de bulle à elles. Donner le même objet tant que rien ne change.
- Rien sous un toit fermé, ni hors écran.
- Une bulle est toujours entière : elle glisse de côté, ou passe sous la pancarte, pour rester dans la zone libre. Donner la place prise par les barres dans `affichage.margesUtiles` (facultatif, px CSS : `{ haut, droite, bas, gauche }`). Sans lui, le moteur suppose 60 en haut, 72 en bas, 6 sur les côtés.

## Ce qui coûte

| Action | Coût |
|---|---|
| Personne ne touche depuis une seconde, une fumée, une flamme ou (la nuit) une lampe est à l'écran | une dizaine d'images par seconde, horloge en marche ou arrêtée |
| De même, rien d'animé à l'écran | 3 images par seconde au plus si le temps passe, aucune sinon |
| Marques, grille | négligeable |
| Déplacer la carte | très faible : seuls les blocs qui entrent sont peints |
| Pincer | faible : la carte s'étire, puis redevient nette quand les doigts s'arrêtent |
| Déplacer un meuble, un arbre, une maison | faible : aucune image à refaire, un rectangle à repeindre |
| Quarante étiquettes à l'écran | négligeable : textes mesurés et peints une fois |
| Beaucoup de lampes la nuit | surtout pour la carte graphique : leur scintillement ralentit avant le reste |
| Tourner | faible pendant le geste, image refaite à l'arrêt |
| Changer un plan, un tracé, la taille d'un tapis | une image refaite hors du fil principal, 15 à 100 ms |
| Changer `terrain`, ou toutes les graines à la fois | tout est refait : à éviter en cours de jeu |

L'état peut être un nouvel objet à chaque image quand l'horloge avance, et les marques refaites à chaque appel : le moteur compare leur contenu. En revanche `maisons`, `meubles`, `exterieurs`, `traces` et `terrain` doivent garder leur référence tant qu'ils ne changent pas.

À ne pas faire à chaque image : recopier en profondeur l'état (toutes les références changent, tout est recomparé), appeler `redimensionner`, lire les pixels du canevas, créer un second moteur.

## Bande noire sous une barre opaque

Une barre HTML **entièrement opaque**, collée en haut ou en bas du canevas, peut laisser une bande noire de même hauteur au bord opposé. C'est un défaut de Chromium quand il compose la page sans carte graphique (navigateur d'essai, machine virtuelle) : une page vide avec un simple canevas WebGL le montre aussi, quels que soient `alpha` et `preserveDrawingBuffer`. Laisser la barre à 97 % d'opacité l'évite. L'autre remède, étirer un rien le canevas (`scaleX(1.0001)`), rendrait l'image moins nette sur téléphone : ne pas l'employer.

## Diagnostic

`moteur.diagnostic()`, à lire deux fois par seconde au plus :

- `dessinees` : images vraiment dessinées par seconde. Au repos, 0 à 10 : c'est voulu, pour la batterie. Tout changement de caméra, de marque, d'aperçu ou d'état ramène aussitôt la pleine cadence.
- `ips`, `ecartPire` : fluidité réelle. `msMoyen`, `msPire` : part du moteur dans le fil principal (viser moins de 4 ms).
- `densite` : pixels par pixel CSS. Le moteur la baisse seul pendant un geste si l'affichage lui-même ne tient pas la cadence de l'écran (les images où il range des dessins ou peint beaucoup de blocs ne comptent pas), jamais sous 1 ; il annule une baisse qui n'accélère rien. Il repeint la carte à pleine densité dès que le geste s'arrête.
- `blocsParImage` : effort de peinture que l'appareil supporte. 1 ou 2 : carte graphique à la peine.
- `retardGesteMs` : entre un changement de plan et son affichage.
- Sur un appareil lent (`blocsParImage` sous 8), les images d'une maison qu'on tire sont espacées d'environ 85 ms : c'est voulu, la carte et les marques restent fluides.
- `enAttente` : images en fabrication ; doit revenir à 0. `erreurs` : dessins qui ont échoué (l'objet reste invisible, le jeu continue).
- `mode: 'secours'` : pas de WebGL 2, rendu de référence lent, seulement au repos. Chantiers, champs, matériaux, feux éteints et dormeurs y sont (`sceneReference`) , signes de besoin ; pas les oiseaux.

Mesurer : `npm run mesure` (options en tête du script). Comparer avec le rendu de référence : `banc.html?nu=1&reference=1&heure=23&toits=1`, avec les mêmes options que sans `reference`.

## Comment c'est fait

1. **`sujets.ts`** transforme l'état en sujets : la description d'une chose sans sa position. Même sujet = même image.
2. **`atelier.ts`**, dans un ou plusieurs ouvriers (`ouvrier.ts`, distribués par `chantier.ts`), peint chaque sujet avec le kit `src/rendu`, par paliers de résolution (`camera.ts`) et par cases de 512 px. Il note aussi ses lumières et la **forme** de son ombre (`enregistreur.ts`) : la carte graphique la déplace ensuite avec le soleil, sans rien redessiner.
3. **`moteur.ts`** monte la scène quand quelque chose change, la compare à la précédente et salit les seuls rectangles touchés. Les **blocs** de 256 px (`blocs.ts`) sont repeints à petite dose, selon ce que l'appareil supporte.
4. À chaque image, les blocs sont posés à l'écran sous deux petites cartes de lumière (`lumieres-gl.ts`, mêmes formules que `src/rendu/pipeline.ts`), puis viennent les halos, les étiquettes (`etiquettes.ts`) et les guides (`guides.ts`). Les lumières ne sont envoyées qu'une fois par scène ; portée, force et vacillement sont calculés par la carte graphique. Hors de portée de toute lampe, un programme plus simple suffit.
5. Une grande retouche est peinte **en coulisse** sur quelques images, puis montrée d'un coup avec ses lumières : ni à-coup, ni maison à moitié changée. Après un geste, la carte à pleine densité se prépare de même, et passe avant les ombres que l'heure fait avancer : la pleine finesse puis le repos reviennent en quelques secondes, à toutes les vitesses.

**Métaux** : un objet qui porte `brille: true` donne une image de plus, son reflet, ajoutée la nuit (`src/rendu/metaux.ts`). **Horloges** : ce qui lit `env.heure` doit figurer dans `SELON_HEURE` (`sujets.ts`).

**Si `pipeline.ts` change ses formules, reporter le changement dans `gl.ts` et `lumieres-gl.ts`.** Un nouvel objet du kit fonctionne sans rien toucher ici, à une condition que les tests vérifient : dans `dessinerOmbre`, chaque point doit valoir « point + hauteur × `env.ombre` » (passer par `ombreVolume`, `ombreSuspendue`, `ombreFeuillage`). Le `rayon` de sa fiche d'extérieur doit aussi être juste : le moteur cherche le dessin jusqu'à 1,7 fois ce rayon.

## La grande carte

Le moteur passe tout seul en mode carte quand `etat.carte` est présent. L'Atelier est inchangé.

**Au démarrage de la page**, une fois :
```ts
import { chargerCarte, generateurPret, preparerOuvriers } from '../moteur';
preparerOuvriers();                                   // dès l'accueil : un ouvrier neuf peint trois fois moins vite
brancherCarte(generateurPret, climatPour);            // à la place de `generateur`
```
**Avant de créer ou de relire une partie sur la carte** : `await chargerCarte({ graine, taille }, (part) => …)`. La carte se fabrique dans un ouvrier ; `part` va de 0 à 1 (estimation) pour l'écran d'attente. Sans cet appel, le modèle la fabrique dans la page, qui gèle une à cinq secondes. Ensuite, rien d'autre : `creerMoteur`, puis `rendre(etat, camera, affichage, tempsS)` comme avant. `moteur.pret()` dit quand la vue est nette.

**Caméra** (fonctions pures, exportées par l'index) :
- `echelleCarteEntiere(cote, largeur, hauteur, marges?)` : zoom le plus reculé. Bornes conseillées pour `cx`, `cy` : 0 et `cote`.
- `cadrer(boiteTerrain(etat), largeur, hauteur, { marges, echelleMax })` puis `trajet(de, vers, largeur, hauteur, echelleMin)` : bouton « maison ». `trajet(…).en(t)` donne la caméra après `t` secondes, jusqu'à `duree`.
- `moteur.vueLointaine` : la carte est un dessin simplifié, on n'y touche ni n'y pose rien. `seuilsVueLointaine(largeur, hauteur)` : entre `loin` et `pres`, les deux dessins se fondent selon le zoom.

**Terrain** : son contour se dessine seul. Pendant qu'on peint des cases : `affichage.zonePeinte = { sens: 'ajout' | 'retrait', acceptees, refusees }`, avec les listes de `devisTerrain`. Garde les mêmes listes tant qu'elles ne changent pas. `affichage.grille` ne couvre que le terrain possédé.

**Mini-carte** : `moteur.miniCarte(etat, 200)` rend toujours le même canevas carré, remis à jour à l'appel si besoin (10 à 30 ms ; rien du tout si rien n'a changé). 1 m = `cote / côté de la carte` pixels. Le cadre de la vue est à dessiner par l'interface.

**Compteur de fluidité** : `moteur.diagnostic()` donne `cadenceEcran` (images par seconde accordées par l'écran ou le navigateur, 0 tant qu'on l'ignore), `msMoyen` et `msPire` (travail du moteur par image), `manquees` (images manquées parmi les 120 dernières), `densite` (la finesse). À `cadenceEcran` 30, l'appareil est plafonné, souvent pour ménager la batterie : le jeu ne peine pas.

**Promenade en lecture seule** (page d'aperçu, sans l'interface du jeu) :
```ts
preparerOuvriers();
await chargerCarte({ graine, taille }, progres);
brancherCarte(generateurPret, climatPour);
const moteur = creerMoteur(canvas);
moteur.redimensionner(innerWidth, innerHeight, devicePixelRatio);
const image = (t: number): void => {
  const horloge = { ...etat.horloge, heure, jour };       // réglettes ; `jour` peut avoir des décimales
  moteur.rendre({ ...etat, horloge }, camera, { grille: false, marques: [], toitsOuverts: ouverts ? etat.maisons.map((m) => m.id) : [] }, t / 1000);
  requestAnimationFrame(image);
};
```
`camera` est un simple objet `{ cx, cy, echelle }` à modifier sur place. Sauter des jours est permis : l'écran rejoint la date par un fondu, sans montrer les étapes d'entre deux.

**Pour qui modifie le moteur**
- `pavage.ts` : tuiles du sol, de la carte ancienne et du brouillard, par niveaux qui doublent. D'abord à demi-finesse, puis fines, du centre vers les bords. Une tuile absente est remplacée par quatre plus fines ou par un morceau d'une plus grossière. Rien n'est demandé sous le brouillard ; tant que son voile n'est pas peint, un voile plus grossier le remplace. La brume montrée (`Monde.brume`) suit celle du jeu avec retard : `leverBrume` attend que le paysage découvert soit peint, puis l'efface en fondu ; jamais de carré vide.
- `etapes.ts` : quinze étapes par an, serrées là où tout change vite. La carte graphique mêle les deux étapes voisines (`melange`) ; l'étape suivante se peint au calme. Une chose garde la même place toute l'année (`boiteAnnee`), sinon les deux dessins trembleraient.
- `foret.ts` : jusqu'à 32 px/m, arbres et rochers sont posés par paquets de 32 m depuis un atlas (un par étape, même plan). Au-delà, ils deviennent des objets ordinaires. Ils partagent deux dessins par modèle.
- Le plus petit palier (16 px/m) sert à toutes les vues plus hautes, avec les réductions de la carte graphique : pincer vers le large ne repeint que le sol.
- La nuit est une teinte posée à l'écran. Seul ce qui s'allume a une variante de nuit ; elle est peinte dès l'après-midi.
- La scène ne contient que les environs de l'écran. Un bloc n'est peint que s'il y tient tout entier et si son sol est là. Un bloc neuf se pose en fondu sur ce qu'il remplace. Ce qui sort de la scène ne salit rien ; si l'état change, les blocs restés dehors sont jetés.
- Un nouveau jeu de blocs se peint derrière celui qu'on voit, puis le remplace d'un seul fondu : jamais deux finesses côte à côte. Sur une vue neuve, le sol paraît d'abord avec les routes, puis tout le reste d'un seul coup (4 s d'attente au plus, `PATIENCE_VUE`) ; pendant que la carte glisse, chaque chose entre dès qu'elle est prête, entière. Un ajout tardif se peint en coulisse sur tous ses blocs (`lot`), puis paraît d'un coup : jamais un toit à moitié. Les blocs qui entrent quand la carte glisse se dévoilent ensemble (`devoiler`).
- Au calme, on ne confie des blocs à la carte graphique que si elle a fini les précédents (`gpuEnRetard`) : une file trop pleine fige l'écran au moment de montrer le résultat.
- `manque` ne parle que de l'écran. Les abords et les préparatifs ont leurs priorités (`PRIORITE`) : écran, abords, un écran de plus tout autour (`preparerObjets`), forêt voisine, meubles sous les toits fermés, zooms voisins. Au-delà de 80 % du plafond d'images, les préparatifs lointains s'arrêtent (`memoirePleine`).
- `heure.ts` : le soir, les ombres s'allongent et pâlissent ; la nuit, il n'y en a pas.
- Sols peints dehors (`etat.dallages`, `dallages.ts`) : peints DANS les tuiles du sol, donc jamais en retard sur l'herbe, sans couture, sous toutes les ombres, avec les saisons. La clé d'une tuile contient celle de ses îlots ; après un coup de pinceau, l'ancienne tuile reste montrée jusqu'à l'arrivée de la nouvelle. Jusqu'à 4 px/m, un échantillon répété remplace les pavés. En Atelier, ils font partie du sujet `sol`. Essai : `essai-sols.mjs`.
- Objet mural sans mur (`objetsDecroches`) : par terre et éteint. `decroche` est dans la clé du sujet, et sa lumière ne compte plus dans la clarté de la pièce (`repartir`).
- Lumière des meubles : enfermée dans la SALLE (`sallesMonde`), pas dans ses morceaux convexes ; elle passe entre des poteaux. Une découpe en L ou à trous se remplit par `triangles.ts`, avec un liseré qui l'adoucit. Halle : rien ne l'enferme ; toit fermé, sa lanterne éclaire autour (`trous` = les toits).
- Très loin et sur la mini-carte (`loin.ts`, `aplatsDe`) : sols peints en aplats cernés, jamais plus étroits qu'un ou deux pixels ; murs libres d'un trait fin.
- Ponts (`etat.ponts`, `posePont`) : un objet du plancher et ses garde-corps, demandé et montré avec le sol, donc jamais après le chemin. Portails : la clôture percée (`portails` dans le sujet `trace`), et un battant à part (`posePortail`) animé comme une porte ; `portailsDe` relit leur état, contenu et non référence. Essai : `essai-ponts.mjs`.
- Un battant visible a toutes ses positions peintes d'avance (`preparerBattants`) : le mouvement part dès l'image qui suit le toucher.
- Ombres (`avancerPasse`) : l'écran montre un seul soleil (`soleil`), qui rattrape celui du moment (`astre`) par passages entiers. Un passage se peint en coulisse, un ou deux blocs par image, même entre deux images dessinées, puis remplace l'écran d'un coup : ni à-coup, ni damier. Un saut d'heure (`SAUT_HEURE`) va à plein débit. Essai : `essai-soir.mjs`.
- Gens (`foule.ts`) : aucun bloc n'est repeint pour eux. À chaque image dessinée, le morceau de bloc qu'ils occupent est repeint dans une copie (`peindreGens` puis `peindreBloc(…, foule)`), avec eux à leur couche : murs, feuillages, toits, ombres passent devant tout seuls. Bloc encore ancien à cet endroit : on recopie ses pixels et on ne pose que la personne. Leurs attitudes sont peintes à la demande et gardées. Quelqu'un qui marche réveille une vue fixe à plein débit ; si rien d'autre n'a changé, seul son rectangle (la nuit, avec sa lueur) est recomposé (`coinDesGens`, `composerAutour`, canevas à image conservée). Le joueur se devine à travers les feuillages (`fantome`), jamais à travers un toit ; sous 22 px par mètre, un point rouge et or prend peu à peu sa place (`POINT`).
- Récolte (`recolte.ts` lit la simulation, `recolte-dessin.ts` dessine chez l'ouvrier) : arbre entaillé, couché, débité, souche, terre nue, tas, baluchon, rocher qu'on casse sont des poses `r:` comme les autres. L'avancement va par crans ; le cran suivant se peint d'avance, l'ancien reste à l'écran jusqu'au neuf. L'arbre du décor ne s'efface que lorsque son remplaçant est prêt (`remplaces`). Un arbre abattu ne salit que sa place (`sauvagesChanges`, `difference` dans `foret.ts`). Réserves du dehors : `plein`, par huitièmes. Branches, pierres et baies à ramasser : poses `x:`, au-dessus de 32 px par mètre seulement, jamais attendues. Travaux désignés : rond pointillé dans les guides.
- Bâtir, vivre, cultiver (`vie.ts`) : lu quelques fois par seconde. Maison en travaux : pose `h:` comme la maison finie, sujet `chantier`, douze crans par étape ; sans couverture, rien n'est caché, ensuite son toit s'ouvre comme un autre. Meuble ou objet en chantier : deviné à sa place (`voile`). Feux éteints : `feu` dans la pose du meuble, sans lueur ni fumée. Champs : un carreau de 8 m par pose (`c:`), seules les clés neuves se peignent ; `enregistreur.ts` arrête son ombre à ses voisins. Oiseaux : des `Bete` de plus dans `animaux.ts`. Signes de besoin : `peindreSignes`, dans les guides.
- Foule : tous ceux du dehors, sauf le joueur, sont posés d'un seul trait sur l'écran composé (`preparerDevants`, `poserGens` : un dessin pour les ombres, un pour eux), dans la lumière des blocs. Rien au-dessus de quelqu'un : `ombrageDe` donne sa part d'ombre (`direct`). Un feuillage, un toit : il passe derrière (`derriere`) grâce au `Devant` de son bloc, une image de ce que le bloc montre au-dessus des gens et de ses ombres, rangée dans un atlas, repeinte seulement où et quand le bloc l'est. Là où l'écran vaut `d + (1 − d.a) × dessous`, écrire `p.a × d + (1 − d.a) × p` avec la transparence `p.a` glisse la personne sous `d` au point près, sans rien relire. Ne passent encore par des copies de blocs (`peindreGens`) que le joueur, ceux qui sont dedans, au lit ou sous un abri, et les figures (bêtes, charrettes). Chaque attitude connaît la place qu'elle peint vraiment (`utile`) : on ne pose et ne recompose que cela. Au-delà de cinq à l'écran, moins d'attitudes et de directions peintes ; de loin, moins encore.
- L'écran n'est recomposé que sur les carreaux où quelque chose a bougé (`coinDesGens`) : gens, bêtes, flammes, signes, blocs retouchés ; en entier trois fois par seconde. Donner sa place à `dessiner` : sans elle, le même dessin est refait dans chaque rectangle. Essai : `essai-fluidite.mjs --fidele` (l'écran refait par morceaux est celui que l'on aurait refait en entier) ; sans `--fidele`, le même banc mesure des villes de 0, 15 et 35 familles, et `--detail` dit ce que coûte chaque étape.
- Le joueur sous un toit fermé : un fanion au faîte de la maison (`peindreFanion`), sans dire où il est dedans.
- Gués : peints dans les tuiles du sol, liste cherchée une fois par `Chantier.poserCarte` et donnée aux ouvriers ; la clé d'une tuile porte son étape de l'année, donc crue et glace suivent.
- Pas dans la neige (`empreintes.ts`) : tuiles à part, juste au-dessus du sol. Brume qui se lève en marchant (`zoneDecouverte`) : ne compte pas comme un geste, ne repeint que ce coin.
- `rodage` : chaque programme graphique dessine une fois dès l'ouverture. Un programme ajouté doit y entrer, sinon son premier usage fige l'écran.
- Atlas de la forêt : un arbre qui arrive ne refait que ses propres réductions (`reduireZone`). Ne jamais rappeler `reduire` sur l'atlas entier : 8 millions de pixels à chaque fois, donc un à-coup.
- Finesse (`diagnostic.ts`) : elle baisse sous 54 images/s et ne remonte qu'à l'essai ; un essai raté triple l'attente. L'encart de fluidité garde la mesure du dernier geste : un chiffre figé n'est pas une cadence en cours.
- Portes et volets : jamais peints avec les murs. `etatsOuvertures` dit leur état ; `heureDesVolets` le relit deux fois par seconde, car ils se ferment aussi tout seuls. La lumière qui sort d'une maison et l'ombre de ses battants en dépendent (`etats` du sujet), pas ses images.
- Murs libres (`etat.enceintes`) : `poseMurs` pour les murs, une `poseBattant` par porte ou volet, qui bouge en 0,4 s quand `etat.portes` ou `etat.volets` change. Une maison rouverte montre ses sols en attente (`souvenirs`) et ses meubles, dans leurs couleurs. Essai : `src/jeu/banc/essai-murs.mjs` ; à l'œil : `banc.html?scene=murs`.
- `equipe.ts` : un à trois ouvriers, selon les cœurs. Le navigateur met une trentaine de dessins à compiler le code : on les échauffe.
- `animaux.ts` : peints dans la page, dix pas par seconde au plus, seulement s'ils sont visibles et mesurent 6 px. Leur peur (`fuite.ts`) ne dépend pas de leur taille à l'écran ; hors de l'écran et sur la carte ancienne, elle n'est pas calculée : ils détalent dès qu'on les retrouve.
- Livraisons des ouvriers : rangées de la plus pressée à la moins pressée (`Chantier.prendre`), jamais dans l'ordre d'arrivée.
- Brume (`voile.ts`) : chaque tuile dit où elle n'est pas transparente, et n'est dessinée que là.
- `places.ts` : place de chaque famille d'objets, faite par `node src/jeu/banc/places.mjs` (`--verifier` pour contrôler). Sans elle, il fallait deux à cinq essais par objet pour savoir où il dessine. Un objet absent de la table, ou qui en déborde, est mesuré sur place.
- `src/jeu/banc/essai-coupe.mjs` (rien de tranché au bord des blocs) `essai-vagues.mjs` (une vue neuve paraît d'un coup) et `essai-interieur.mjs` (un toit s'efface sur un intérieur complet) : à relancer après tout changement de priorité, de bloc ou d'attente.
- Essais : `banc.html?carte=grande&graine=12&maisons=30&echelle=14&jour=30&tout=1&accueil=4`, et `&reference=1` pour le rendu de référence.

- **Dormeurs** (`dormeurs.ts`) : `coucher` met la tête sur l'oreiller et peint la couverture avec le dormeur ; sous une hutte, le joueur se devine à travers les branches. **Touffes fauchées** : `poseFauchee`, option `fauchee` du dessin, par cinquièmes. Banc : `essai-dormir.mjs`.
- **Vue fixe** : au plus `BLOCS_CALME` blocs repeints par image ; ce qui dépasse passe par une retouche en coulisse, montrée d'un coup. Seul un saut d'heure va plus vite.
- **Caravane du départ** (`caravane.ts`, `caravane-dessin.ts`) : dessinée à la place de l'objet qui la porte. `chargeDe` compte ce qui n'est pas encore monté (`caravane(etat).reste`, lui, baisse dès le tracé). L'âne est une bête, peinte cinq fois par seconde. Banc : fin de `essai-chantier.mjs`.
- **Portes et fenêtres à venir** (`src/rendu/chantiers/reperes.ts`) : piquets et seuil dès le tracé, puis, quand les murs commencent, la menuiserie du modèle choisi couchée à terre (`coucher` lui trouve sa place), jusqu'à sa pose. Tout est lu dans `src/donnees/ouvertures.ts` : un modèle ajouté là, avec un `decor` ou une `garniture` connus, n'a rien à dessiner de plus. Peint dans l'image du chantier, dont la clé porte le modèle. Essai : `npm run essai -- --vue=ouvertures` (joué aussi par la vue `chantier`), maisons de `src/jeu/banc/ouvertures.ts`.
- **Chantier sans toit** (`surLesChantiers`) : on y est dehors, donc peint par-dessus les murs ; l'aura du joueur y baisse, et sous la charpente il se devine. Le chariot de la caravane se vide panneau après panneau (`etapeMaison().dessin`) ; enlevé, ses pièces sont montrées à terre (`piecesATerre`).
- **En hauteur** : tant que la couverture n'est pas finie, charpente et chaume sont à moitié transparents (`TOIT_EN_COURS`) ; qui travaille sur le toit est pâle (`EN_L_AIR`, foule.ts) et son ombre tombe loin de lui (`chuteDe`). L'ombre de l'échelle (`appuis.ts`) se pose par-dessus l'écran, comme celle des gens : dans l'ombre du mur, celle de leur dessin ne se voyait pas.
- **Mémoire trop pleine** : `evincer` garde ce que montrait la dernière image composée (`affichee`), pas seulement ce que la scène vient de lire : la brume et la carte ancienne ne sont relues qu'en composant l'écran. Sans cela, leurs tuiles partaient et revenaient sans fin, et chaque retour redessinait tout.
- **Mémoire à l'étroit** (`jaugerMemoire`) : de près sur un écran dense, l'écran, ses environs et l'anneau préparé autour dépassent ensemble le plafond. Le moteur renonce alors à l'anneau, puis à tout ce qui est hors de l'écran, jusqu'au zoom suivant ou un écran plus loin. Banc : scène `memoire` d'`essai-chapitre3.mjs` (`MEMOIRE=2|4|8` pour la mémoire de l'appareil).
- **Images commandées ensemble** : dans une vue fixe, la scène attend jusqu'à `ATTENTE_GROUPE` que toutes soient arrivées, et ne repeint leur place qu'une fois.
- **Halte du marchand** (`halte.ts`), **babillard** (`vie.feuilles`, dans la clé du sujet), plainte d'un ouvrier (« ! » quand aucun besoin ne presse). Banc : `essai-gens.mjs`.
- **Le chapitre 3, éteint par défaut** : chaque dessin ci-dessous suit sa lecture de la simulation et ne fait rien tant qu'elle est vide. Banc : `essai-chapitre3.mjs`, qui allume chaque réglage chez lui.
  - *Attelage* (`attelages.ts`) : `attelage(etat, gens)` devient des `Figure`, peintes par `Foule` dans la même passe que les gens (le cavalier ne se décale donc jamais de son cheval). Une figure plus grande qu'une personne prend plusieurs cases ; sa `cle` dit tout ce qui la change. La bête attelée tient sur une case ; les brancards (`creerBrancards`) sont une image fixe. Le chariot ne se repeint que si son chargement ou sa direction change ; les roues sont à part. Allumé, la caravane perd l'âne de `caravane-dessin.ts`.
  - *Creuser, montagne* (`fouilles.ts`, `fouilles-dessin.ts`) : peints DANS les tuiles du sol. `cleFouilles` s'ajoute à la clé des seules tuiles touchées, et l'ancienne reste là en attendant la neuve. La montagne s'ouvre avec `'montagne'` (`MONTAGNE`) ou l'identifiant d'une demeure dans `toitsOuverts`, et d'elle-même quand le joueur y est ; fermée, elle cache gens et meubles.
  - *Pêche* : collets dans `vie.abords`, donc sous les arbres ; leur repère (piquet à ruban, et le toucher qui va avec) est dans `../interface/reperes.ts`, peint par le calque par-dessus tout ; `lancer` tend le fil jusqu'à l'eau et remplace la pose `pecher_ligne`, qui a son petit fil, par le premier instant de `ferrer`, qui n'en a pas. `lapinsPris` retire des bêtes aux groupes.
  - *Réserves, outils* : `recolte.gardes` (`plein` des meubles de réserve, outils des râteliers), dans la clé du meuble mais pas dans `fixe`.
  - *Usure* (`vie.ts`) : `clotures` (palier et bouts couchés, dans la clé du tracé), `couches` (épouvantails renversés), `feu` (`feuDeToit` : flammes puis filet de fumée, `poseFeuDeToit`), `toits` (`etatToit`, brûlé et réparation comprises ; une fois refait, `refaits` le laisse se fondre en quatre jours). Sa clé (`cleDuToit`) va aussi au plancher : la paille tombée y est peinte.
  - *Le temps qu'il fait* (`ciel.ts`) : `cielVu(etat)`, lu trois fois par seconde, grise l'ambiance et efface les ombres (`assombrir`, par `envDe`). Pluie, neige, brume, feuilles et éclair se posent sur l'image déjà composée (`pleuvoir`) : une image de 256 × 64, un tampon réservé une fois, un appel ; aucun bloc, aucune tuile n'est repeint pour eux. Jamais dans une maison ouverte ni sous la roche. Les arbres sont des images fixes : ils ne plient pas.
    - Les ombres changent par TROIS crans (`CRANS_OMBRE`), car chacun repeint les blocs de l'écran, comme le soleil qui tourne ; la teinte, elle, ne coûte rien.
    - Au repos : vingt images par seconde sous la pluie et la neige, douze pour la brume et le vent ; trente si quelqu'un marche. Beau ou nuageux : rien de plus qu'avant.
    - `Allegement` : sous 41 images par seconde (mesurées pendant qu'il pleut), 40 % des particules ; sous 30, plus aucune. Il réessaie après vingt secondes, puis attend trois fois plus longtemps à chaque échec. Un écran bridé à trente n'est pas un appareil lent. `moteur.ciel.regule = false` l'arrête (essais, captures).
    - `affichage.ciel` : `completes` (défaut), `legeres` (un tiers, ni feuilles ni éclair), `coupees`. Le rendu de secours ne montre que la couleur du ciel.
- **Le chapitre 4, éteint par défaut** : mêmes règles. Banc : `essai-chapitre4.mjs` (avec `AVANT=<page d'avant>`, il compare au pixel).
  - *Étages de la mine* : l'écran donne `affichage.etage = { lieu: 'montagne', n }` à chaque image (`n` : 0 dehors, −1 à −5) ; absent, tout est comme avant. `moteur.etageMontre` dit l'étage que l'on VOIT : il suit dès que l'image est prête. Sans le réglage (`montagne.filons`), la demande est ignorée.
  - `Fouille` (`fouilles.ts`) lit `lireEtages` cinq fois par seconde et tient une vue par étage ; `peindreEtage` (`fouilles-dessin.ts`) peint DANS les tuiles du sol : roche pleine, étage du dessus estompé, puis l'étage. À −1, le pays reste devant l'entrée ; plus bas, on le devine. Une tuile entourée de roche a une clé sans saison (`SANS_SAISON`).
  - Au fond (−2 et plus bas) `envDuFond` remplace l'heure : ni nuit ni teinte, les lampes sont peintes dans la roche. À −1, l'heure du pays, et `lumieresRoche` la nuit. Les lampes respirent sur l'écran composé (`respirer`), sans repeindre un bloc.
  - Changer d'étage (`changerEtage`, `montrerEtage`) : les blocs neufs se peignent derrière les anciens, qui gardent leur lumière et leurs gens, puis les remplacent dans la même image, sans fondu. Les étages voisins se préparent au calme, si l'écran laisse assez de mémoire (`PART_ECRAN`).
  - `Fouille.cache` : quelqu'un, une bête, un tas d'un autre étage. `Fouille.absente` : une chose posée. Qui grimpe est à l'étage qu'il quitte pendant la première moitié de l'échelle, puis à celui où il va (`surLesEchelles`).
  - *Entrée effondrée* : `Fouille.eboulis`. Les règles retiennent l'endroit seize jours (`montagne.eboulis`) : il est encore là dans une partie rouverte, sans sa poussière.
  - *Ateliers* (`vie.ouvrages`) : état, avancement et contenu dans la clé, pas dans `fixe`. Au feu, le corps n'a qu'une image ; le panache a les siennes (`contenuOuvrage`). *Rangements des minéraux* : `recolte.sortes` dehors, `gardes.stock` dedans, par huitièmes de place.

## Les arbres qui grandissent

`jeuneDe(etat, objet)` dit comment peindre un arbre du joueur (`taille`, `couronne`) ; undefined : adulte, même image et même clé qu'avant. `src/rendu/exterieur/jeunes.ts` demande le dessin de toujours avec une fiche plus petite, et ajoute le tuteur. La couronne va d'une taille à l'autre en quatre petits pas : `Recolte.suivre` ne repeint que la place de l'arbre qui vient de changer.
