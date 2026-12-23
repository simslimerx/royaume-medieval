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

Points en mètres, **dans le monde** (convertir ceux d'une maison : position, puis angle). Dessinées après l'éclairage, taille fixe à l'écran.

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

- `toitsOuverts` : le moteur anime le fondu (250 ms). Il attend au plus 0,7 s que l'intérieur soit prêt.
- `grille: true` : 0,5 m, 1 m et 5 m ; les traits fins s'effacent en dézoomant.
- Chaque `atre_pierre` posé dans une pièce reçoit sa cheminée fumante sur le toit. Rien à faire.
- Toutes les pièces sont tenues pour habitées : leurs lampes s'allument la nuit.

## Ce qui coûte

| Action | Coût |
|---|---|
| Rien ne bouge, de jour | nul (une flamme visible : une image sur deux) |
| Marques, grille | négligeable |
| Déplacer la carte | très faible : seuls les blocs qui entrent sont peints |
| Pincer | faible : la carte s'étire, puis redevient nette quand les doigts s'arrêtent |
| Déplacer un meuble, un arbre, une maison | faible : aucune image à refaire, un rectangle à repeindre |
| Tourner | faible pendant le geste, image refaite à l'arrêt |
| Changer un plan, un tracé, la taille d'un tapis | une image refaite hors du fil principal, 15 à 100 ms |
| Changer `terrain`, ou toutes les graines à la fois | tout est refait : à éviter en cours de jeu |

À ne pas faire à chaque image : recopier en profondeur l'état (toutes les références changent, tout est recomparé), appeler `redimensionner`, lire les pixels du canevas, créer un second moteur.

## Diagnostic

`moteur.diagnostic()`, à lire deux fois par seconde au plus :

- `ips`, `ecartPire` : fluidité réelle. `msMoyen`, `msPire` : part du moteur dans le fil principal (viser moins de 4 ms).
- `densite` : pixels par pixel CSS. Le moteur la baisse seul si le débit chute, la remonte au calme. Durablement à 1 : appareil à la peine.
- `blocsParImage` : effort de peinture que l'appareil supporte. 1 ou 2 : carte graphique à la peine.
- `retardGesteMs` : entre un changement de plan et son affichage.
- `enAttente` : images en fabrication ; doit revenir à 0. `erreurs` : dessins qui ont échoué (l'objet reste invisible, le jeu continue).
- `mode: 'secours'` : pas de WebGL 2, rendu de référence lent, seulement au repos.

Mesurer : `npm run mesure` (options en tête du script). Comparer avec le rendu de référence : `banc.html?nu=1&reference=1&heure=23&toits=1`, avec les mêmes options que sans `reference`.

## Comment c'est fait

1. **`sujets.ts`** transforme l'état en sujets : la description d'une chose sans sa position. Même sujet = même image.
2. **`atelier.ts`**, dans un ou plusieurs ouvriers (`ouvrier.ts`, distribués par `chantier.ts`), peint chaque sujet avec le kit `src/rendu`, par paliers de résolution (`camera.ts`) et par cases de 512 px. Il note aussi ses lumières et la **forme** de son ombre (`enregistreur.ts`) : la carte graphique la déplace ensuite avec le soleil, sans rien redessiner.
3. **`moteur.ts`** monte la scène quand quelque chose change, la compare à la précédente et salit les seuls rectangles touchés. Les **blocs** de 256 px (`blocs.ts`) sont repeints à petite dose, selon ce que l'appareil supporte.
4. À chaque image, les blocs sont posés à l'écran sous deux petites cartes de lumière (`lumieres-gl.ts`, mêmes formules que `src/rendu/pipeline.ts`), puis viennent les halos et les guides (`guides.ts`).

**Si `pipeline.ts` change ses formules, reporter le changement dans `gl.ts` et `lumieres-gl.ts`.** Un nouvel objet du kit fonctionne sans rien toucher ici, à une condition que les tests vérifient : dans `dessinerOmbre`, chaque point doit valoir « point + hauteur × `env.ombre` » (passer par `ombreVolume`, `ombreSuspendue`, `ombreFeuillage`). Le `rayon` de sa fiche d'extérieur doit aussi être juste : le moteur cherche le dessin jusqu'à 1,7 fois ce rayon.
