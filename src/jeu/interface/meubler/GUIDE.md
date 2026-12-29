# Tiroir « Meubles » et petit menu

Trois pièces, sans aucune modification du reste de l'interface :

| Pièce | Ce que c'est |
| --- | --- |
| `creerTiroirMeubler` | Le contenu du tiroir : six rubriques, une carte par sorte de meuble. Même forme que les autres contenus (`{ titre, corps, rafraichir() }`). |
| `creerMenuMeubler` … `.versions()` | Le petit menu des versions, ouvert en touchant une carte. |
| `creerMenuMeubler` … `.pose()` | Le même petit menu, pour un meuble déjà posé. |

Rien ici ne change la partie : chaque choix sort par un événement, et le jeu applique.

## Monter

Une seule fois, dans `application.ts` :

```ts
import { creerMenuMeubler, creerTiroirMeubler } from './meubler';

const source = {
  etat: () => s.partie.etat,
  main: () => (s.main?.genre === 'meuble' ? { type: s.main.type, ...(s.main.fixe && { modele: s.main.modele }) } : null),
  niveau: () => (s.vit ? niveauDuMarchand(richesseDe(s.partie.etat)) : 1), // les listes s'ouvrent là
  accroche: (meubleId) => estAccroche(s.partie.etat, { genre: 'meuble', meubleId }),
};
const menuMeubler = creerMenuMeubler(peintre, source, evenements);
racine.append(menuMeubler.element); // après les barres, dans l'élément qui porte déjà la roulette
```

Le tiroir remplace `tiroirObjets(s, peintre, 'meubles', tirer)` :

```ts
creerTiroirMeubler(peintre, source, menuMeubler, (x, ev, depart) => {
  s.prendre({ genre: 'meuble', type: x.type, modele: x.modele ?? 0, ...(x.modele !== undefined && { fixe: true }) });
  tirer(ev, depart);
});
```

À appeler ensuite :

- `contenu.rafraichir()` : au même endroit que les autres tiroirs (les réserves ne sont relues que toutes les 1,5 s) ;
- `menuMeubler.suivre(t)` : à chaque image (idem ; il se referme si le meuble a disparu) ;
- `menuMeubler.replacer()` : quand l'écran change de taille ;
- `menuMeubler.reculer()` : sur Retour ou Échap, **avant** le reste ; rend `false` s'il n'y avait rien d'ouvert ;
- `menuMeubler.fermer()` : quand le tiroir se ferme, quand on change de mode, quand la carte bouge.

Le menu est volontairement serré : des lignes de 40 px, un mot chacune, 284 px de large au plus. Ce qui manque se dit d'un mot rouge
(`dispo.mot`) ; la phrase entière reste pour la voix (`dispo.texte`, `dispo.raison`). 
Le petit « i », au bout de chaque version et dans le titre d'un meuble posé, ouvre le panneau du meuble : à quoi il sert, ce qu'on y range, ce qu'il
change, ce qu'il coûte. Il ne prend rien en main. Tout vient de `lireMeuble` (`lecture.ts`), qui lit les fiches et les règles ; `corpsInfos`
(`panneau.ts`) le dessine, ici et dans le tiroir « Détails » d'un objet du dehors.

Toucher à côté le referme tout seul, sans avaler le toucher.

## Ouvrir le menu d'un meuble posé

```ts
menuMeubler.pose(meubleId, { x, y }); // le doigt, en pixels de la fenêtre
```

À la place des actions de `case 'meuble'` dans `actions.ts`. Le menu se range au-dessus ou au-dessous du doigt, jamais dessus.

## Événements

| Événement | Données | À faire |
| --- | --- | --- |
| `choisi` | `{ type, modele? }` | `s.prendreDuTiroir({ genre: 'meuble', type, modele: modele ?? 0, …(modele !== undefined && { fixe: true }) })`. Sans `modele` : le modèle change à chaque pose, comme aujourd'hui. |
| `ameliorer` | `{ meubleId, vers }` | `s.appliquer(ameliorer(etat, meubleId, vers))` |
| `remplacer` | `{ meubleId, type, modele? }` | Changer le meuble sur place. **À écrire** : voir ci-dessous. |
| `modele` | `{ meubleId, modele }` | `changerMeuble(etat, meubleId, …)` ; le menu reste ouvert pour comparer |
| `tourner` | `{ meubleId }` | `tournerDe(s, QUART)` ; le menu reste ouvert |
| `deplacer` | `{ meubleId }` | Sélectionner le meuble, puis dire « Tire-le où tu veux » |
| `couleur` | `{ meubleId }` | `s.ouvrir('teinte')` (tapis seulement) |
| `enlever` | `{ meubleId }` | `supprimerMeuble` ; ou `rangerMeuble` si les meubles rangés sont activés |

**Remplacer** : poser le nouveau à la place de l'ancien (même endroit, même angle). S'il ne tient pas, garder l'ancien et le dire : le plus sûr est
alors de mettre le nouveau en main. L'ancien meuble doit aller au rangement (`rangerMeuble`) quand il est activé, pour ne pas être perdu.

## Données

Tout se lit dans `donnees.ts`, testé sans page. « Possible », ce qui manque et la caravane viennent de `etatCarte` (`../devis.ts`), donc de
`faisable`. L'amélioration vient de `coutAmelioration` et d'un essai à blanc de `ameliorer`. En Atelier, tout est « Possible » et la ligne
« Améliorer » n'est pas montrée.

Un meuble ajouté dans `src/donnees/meubles.ts` doit être rangé dans `rubriques.ts` : un test le réclame. En attendant, il paraît sous « Autres »,
dans Décorer.

## Jardin et Bâtir

Le même tiroir sert au Jardin (`RUBRIQUES_JARDIN`, objets `dehors`) et à Bâtir (`RUBRIQUES_BATIR`, sortes `batir` : sols, murs, toits, portes, fenêtres).
Dans Bâtir, il n'y a qu'une rubrique, donc pas d'onglets mais la `barre` de l'outil, et un `Emploi` dit ce que devient une version choisie. Le menu
du jeu se retrouve par `menuDe(peintre)`.

## Les niveaux

`../tiroirs/offre.ts` est la seule porte vers `estOffert` : tiroirs, petit menu, loupe, plans et catalogue y passent (le marchand trie dans
`src/simulation/mobilier.ts` et `commerce.ts`). Sans `simulation.richesse`, tout passe et l'ordre ne change pas.

## Essai

`npm run dev`, puis `/src/jeu/interface/meubler/essai.html` (réglages en tête de `essai.ts`). Captures et contrôles :
`node src/jeu/interface/meubler/capture.mjs <dossier>`.
