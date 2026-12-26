import { type Climat, SAISONS } from '../../carte/contrat';
import { PALETTE, assombrir, eclaircir, lireCouleur, melanger } from '../palette';

/**
 * Couleurs du terrain selon le climat. Tout est une moyenne pondérée par `climat.poids` : aucune couleur
 * ne « saute » quand une saison en remplace une autre.
 */

/** Les trois tons d'une matière : creux, ton moyen, clair. */
export type Tons = readonly [string, string, string];
/** Un jeu de tons par saison, dans l'ordre de SAISONS : printemps, été, automne, hiver (avant la neige). */
export type TonsAnnee = readonly [Tons, Tons, Tons, Tons];

/** Mêmes tons que la texture `herbe` du kit : la prairie de printemps EST l'herbe des maisons. */
const tonsHerbe = (teinte: string): Tons => [melanger(teinte, PALETTE.herbeFoncee, 0.85), teinte, melanger(teinte, PALETTE.herbeClaire, 0.75)];
const sables = (base: string): Tons => [melanger(assombrir(base, 0.22), PALETTE.terre, 0.3), base, eclaircir(base, 0.4)];
const toujours = (t: Tons): TonsAnnee => [t, t, t, t];

/** Tons de chaque matière, dans l'ordre de M (champs.ts). */
export const MATIERES: readonly TonsAnnee[] = [
  // plaine
  [tonsHerbe(PALETTE.herbe), ['#5a8130', '#8fae3c', '#bccb55'], ['#77692a', '#ad9738', '#d3b352'], ['#6d7145', '#9a985a', '#bdb679']],
  // coteau
  [['#5b8431', '#8fae48', '#bcc865'], ['#7d8438', '#aeab50', '#d2c471'], ['#806630', '#b28e43', '#d6b362'], ['#74704a', '#a09a66', '#c3b988']],
  // humide
  [['#2d5a33', '#4c8240', '#86ab4d'], ['#355c33', '#5a8141', '#91a54e'], ['#4f4f2b', '#7f7a3a', '#ab9a4b'], ['#4b523c', '#73765a', '#98977a']],
  // rive
  [sables('#d2b883'), sables('#d9bf87'), sables('#cdb07c'), sables('#c4b08a')],
  // feuillus : terreau vert puis tapis roux
  [['#2c4a22', '#4d6b2d', '#808f40'], ['#2f4823', '#50652d', '#828642'], ['#5a3520', '#93592a', '#c98638'], ['#4a3a2a', '#75603f', '#9c855a']],
  // conifères : aiguilles brunes, presque la même toute l'année
  [['#31281f', '#574228', '#7d6539'], ['#35291f', '#5d4529', '#84683a'], ['#38281e', '#624427', '#8c6737'], ['#352c25', '#5a4934', '#7e694a']],
  // bouleaux : herbe claire sous des arbres légers
  [['#4c7d33', '#82ab47', '#b4ce66'], ['#627f35', '#96a94a', '#c2c767'], ['#8a7130', '#c09f3e', '#e4c558'], ['#77704a', '#a19868', '#c4ba8a']],
  // mixte
  [['#2e4122', '#4e602b', '#7e823d'], ['#323f22', '#53592b', '#80783c'], ['#4b3320', '#7c5729', '#ae7c37'], ['#413629', '#67563b', '#8e7a55']],
  // vieille forêt : mousse épaisse
  [['#1c3b25', '#38662f', '#7b9d3b'], ['#1f3b24', '#3f6430', '#7f973c'], ['#33391f', '#5f642c', '#9a8f3c'], ['#2e3b28', '#53623b', '#7f8a55']],
  // granit gris moucheté
  toujours(['#6b6770', '#9b979a', '#c6c0b8']),
  // calcaire clair
  toujours(['#96876f', '#cbbd9d', '#ece2c6']),
  // ardoise sombre
  toujours(['#383d4e', '#5a6478', '#8492a2']),
  // grès rouge
  toujours(['#7d3f31', '#b26548', '#d99a6d']),
];

/** Terre nue des berges. */
export const BERGE: TonsAnnee = [sables('#a5814f'), sables('#ad8954'), sables('#9f7a4a'), sables('#96805e')];

/** Eau, du bord au plus profond. */
export const EAUX_TONS = {
  riviere: [['#a5bf9c', '#5fa3ad', '#2f7194'], ['#a9bd94', '#5fa4a8', '#33748f'], ['#a3ab87', '#5b959b', '#306985'], ['#97a89f', '#5a8c9e', '#2f6283']],
  lac: [['#9dbd9c', '#4f97a8', '#24608a'], ['#a0bd98', '#4f98a6', '#256286'], ['#9caa88', '#4b8a98', '#235a7c'], ['#92a49f', '#4d8095', '#255377']],
  ocean: [['#b5d3b8', '#53a9b4', '#1f5a86'], ['#b9d6b4', '#52adb4', '#205d88'], ['#aec4ab', '#4e9aa8', '#1f547c'], ['#a5bdb6', '#4f8ea3', '#214f76']],
} satisfies Record<string, TonsAnnee>;

/** Mêmes blancs que la neige des toits et des arbres (exterieur/neige.ts). */
export const NEIGE: Tons = ['#a3b5d6', '#e1e8f4', '#fffdf7'];
export const GLACE: Tons = ['#3f7d9c', '#7fb2c6', '#d3e9ee'];
/** Glace de rivière trop mince pour porter : sombre, l'eau se devine dessous. */
export const GLACE_MINCE: Tons = ['#24506b', '#3f7389', '#a9cbd3'];
/** Glace de rivière qui porte : blanche et mate, à peine plus bleue que la neige des rives. */
export const GLACE_FERME: Tons = ['#8db2c8', '#c6dce7', '#f1f7f8'];
/**
 * Ce que chaque matière garde de neige quand il y en a partout : part minimale, là où la couche est la plus mince.
 * Sous les conifères, il en tombe peu ; en prairie, elle cache presque tout. C'est ce qui laisse les sols reconnaissables.
 */
export const RETENUE: readonly number[] = [0.88, 0.62, 0.55, 0.6, 0.5, 0.26, 0.74, 0.44, 0.36, 0.66, 0.7, 0.62, 0.62];

export type Rvb = readonly [number, number, number];

const melangeRvb = (choix: (saison: number) => string, climat: Climat): Rvb => {
  const r = [0, 0, 0] as [number, number, number];
  SAISONS.forEach((s, i) => {
    const p = climat.poids[s];
    if (p <= 0) return;
    const c = lireCouleur(choix(i));
    for (let k = 0; k < 3; k++) r[k]! += c[k]! * p;
  });
  return r;
};

/** Teinte d'une matière à l'instant `climat` : rang 0 creux, 1 moyen, 2 clair. */
export function teinte(t: TonsAnnee, rang: 0 | 1 | 2, climat: Climat): Rvb {
  return melangeRvb((s) => t[s]![rang], climat);
}

export const css = (c: Rvb, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const vers = (a: Rvb, b: Rvb, t: number): Rvb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const [JOUR, OMBRE] = [lireCouleur(PALETTE.jour), lireCouleur(PALETTE.fondOmbre)];
/** Équivalents de `eclaircir` et `assombrir` du kit, sans passer par du texte. */
export const plusClair = (c: Rvb, t: number): Rvb => vers(c, JOUR, t);
export const plusSombre = (c: Rvb, t: number): Rvb => vers(c, OMBRE, t);

/** Mélange de quatre couleurs, une par saison. */
export const parSaison = (couleurs: readonly [string, string, string, string], climat: Climat): Rvb => melangeRvb((s) => couleurs[s]!, climat);

/** Moyenne pondérée d'une grandeur, une valeur par saison. */
export const dosage = (v: readonly [number, number, number, number], climat: Climat): number => SAISONS.reduce((t, s, i) => t + climat.poids[s] * v[i]!, 0);

/** Demi-longueur d'une gamme : l'indice d'un ton t (-1..1) est (t + 1) * DEMI. */
export const DEMI = 64;

/** Gamme continue creux → moyen → clair, prête à lire pixel par pixel. */
export function gamme([a, b, c]: readonly [Rvb, Rvb, Rvb]): Float32Array {
  const g = new Float32Array((DEMI * 2 + 1) * 3);
  for (let i = 0; i <= DEMI * 2; i++) {
    const t = i / DEMI;
    g.set(t < 1 ? vers(a, b, t) : vers(b, c, t - 1), i * 3);
  }
  return g;
}

export const gammeAnnee = (t: TonsAnnee, climat: Climat): Float32Array => gamme([teinte(t, 0, climat), teinte(t, 1, climat), teinte(t, 2, climat)]);
export const gammeFixe = (t: Tons): Float32Array => gamme([lireCouleur(t[0]), lireCouleur(t[1]), lireCouleur(t[2])]);
