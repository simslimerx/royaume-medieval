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

- `toitsOuverts` : le moteur anime le fondu (250 ms). Avant de s'ouvrir, le toit attend au plus 4 s que tous les meubles soient peints, et jamais il ne s'ouvre sur une maison sans murs (sauf panne : 16 s). Cet intérieur passe devant tout autre travail. Le toit s'ouvre d'un bloc, à toutes les échelles visibles.
- `grille: true` : 0,5 m, 1 m et 5 m ; les traits fins s'effacent en dézoomant.
- Chaque `atre_pierre` posé dans une pièce reçoit sa cheminée fumante sur le toit. Rien à faire.
- Toutes les pièces sont tenues pour habitées : leurs lampes s'allument la nuit.

## Pancartes et banderoles

- La pancarte ne porte que de fausses lignes d'écriture. Le champ `texte` de l'objet posé ou tracé s'affiche tout seul dans une **bulle** au-dessus d'elle, à partir d'environ 28 px par mètre, et y reste tant qu'on est près. Sans texte, pas de bulle, même si la pancarte est choisie : à l'interface d'y montrer son champ d'écriture.
- Changer le texte = un nouvel objet dans l'état. Cela ne repeint pas la pancarte : on peut le faire à chaque lettre tapée, par `apercu`.
- Deux étiquettes qui se gênent s'étagent ; s'il n'y a plus de place, la plus éloignée du centre se cache. Une étiquette en place y reste pendant que la carte glisse.
- L'objet dont le point de texte est **dans une marque `selection` fermée** garde toujours son étiquette : rien d'autre à faire que dessiner la sélection.
- `affichage.etiquettes` (facultatif) : `'auto'` par défaut, `'toujours'`, `'jamais'` (cache tout, même l'objet choisi).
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
- `densite` : pixels par pixel CSS. Le moteur la baisse seul pendant un geste si le débit chute, jamais sous 1, et repeint la carte à pleine densité dès que le geste s'arrête.
- `blocsParImage` : effort de peinture que l'appareil supporte. 1 ou 2 : carte graphique à la peine.
- `retardGesteMs` : entre un changement de plan et son affichage.
- Sur un appareil lent (`blocsParImage` sous 8), les images d'une maison qu'on tire sont espacées d'environ 85 ms : c'est voulu, la carte et les marques restent fluides.
- `enAttente` : images en fabrication ; doit revenir à 0. `erreurs` : dessins qui ont échoué (l'objet reste invisible, le jeu continue).
- `mode: 'secours'` : pas de WebGL 2, rendu de référence lent, seulement au repos.

Mesurer : `npm run mesure` (options en tête du script). Comparer avec le rendu de référence : `banc.html?nu=1&reference=1&heure=23&toits=1`, avec les mêmes options que sans `reference`.

## Comment c'est fait

1. **`sujets.ts`** transforme l'état en sujets : la description d'une chose sans sa position. Même sujet = même image.
2. **`atelier.ts`**, dans un ou plusieurs ouvriers (`ouvrier.ts`, distribués par `chantier.ts`), peint chaque sujet avec le kit `src/rendu`, par paliers de résolution (`camera.ts`) et par cases de 512 px. Il note aussi ses lumières et la **forme** de son ombre (`enregistreur.ts`) : la carte graphique la déplace ensuite avec le soleil, sans rien redessiner.
3. **`moteur.ts`** monte la scène quand quelque chose change, la compare à la précédente et salit les seuls rectangles touchés. Les **blocs** de 256 px (`blocs.ts`) sont repeints à petite dose, selon ce que l'appareil supporte.
4. À chaque image, les blocs sont posés à l'écran sous deux petites cartes de lumière (`lumieres-gl.ts`, mêmes formules que `src/rendu/pipeline.ts`), puis viennent les halos, les étiquettes (`etiquettes.ts`) et les guides (`guides.ts`). Les lumières ne sont envoyées qu'une fois par scène ; portée, force et vacillement sont calculés par la carte graphique. Hors de portée de toute lampe, un programme plus simple suffit.
5. Une grande retouche est peinte **en coulisse** sur quelques images, puis montrée d'un coup avec ses lumières : ni à-coup, ni maison à moitié changée. Après un geste, la carte à pleine densité se prépare de même, et passe avant les ombres que l'heure fait avancer : la pleine finesse puis le repos reviennent en quelques secondes, à toutes les vitesses.

**Métaux** : un objet qui porte `brille: true` donne une image de plus, son reflet, ajoutée la nuit (`src/rendu/metaux.ts`). **Horloges** : ce qui lit `env.heure` doit figurer dans `SELON_HEURE` (`sujets.ts`).

**Si `pipeline.ts` change ses formules, reporter le changement dans `gl.ts` et `lumieres-gl.ts`.** Un nouvel objet du kit fonctionne sans rien toucher ici, à une condition que les tests vérifient : dans `dessinerOmbre`, chaque point doit valoir « point + hauteur × `env.ombre` » (passer par `ombreVolume`, `ombreSuspendue`, `ombreFeuillage`). Le `rayon` de sa fiche d'extérieur doit aussi être juste : le moteur cherche le dessin jusqu'à 1,7 fois ce rayon.
