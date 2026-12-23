import type { Alea } from './alea';

/** Palette du jeu. Partir toujours d'une de ces couleurs, puis varier légèrement. */
export const PALETTE = {
  encre: '#2a1a16',
  encreDouce: '#4a3025',
  /** Teinte des ombres portées (multipliée sur la scène). */
  ombre: '#836f9e',
  /** Ombre propre : ce vers quoi `assombrir` tire les couleurs. */
  fondOmbre: '#22142a',
  /** Lumière du jour : ce vers quoi `eclaircir` tire les couleurs. */
  jour: '#fff2cc',

  toitRouge: '#b04a32',
  toitRougeClair: '#cc6242',
  toitArdoise: '#56697c',
  toitArdoiseClair: '#6b87a0',
  toitChaume: '#c09a55',
  toitBardeau: '#8b6748',

  pierre: '#c4b496',
  pierreClaire: '#dccfb0',
  pierreGrise: '#a09d98',
  pave: '#c2ad8a',
  joint: '#7c674e',
  marbre: '#e6e0d4',
  brique: '#a8553d',

  bois: '#8a5a38',
  boisFonce: '#5f3a26',
  boisClair: '#b98a55',
  boisDore: '#cb9440',
  paille: '#dcb456',

  terre: '#94683f',
  terreClaire: '#b38a58',
  herbe: '#6fae35',
  herbeClaire: '#97cf45',
  herbeFoncee: '#3f7d2c',
  feuillage: '#4a8a34',
  feuillageFonce: '#23512b',
  feuillageBleu: '#4a68b4',
  mousse: '#74883c',
  eau: '#24557f',
  eauClaire: '#5296b4',

  tissuRouge: '#ab352b',
  tissuBleu: '#446f94',
  tissuVert: '#4a7d5c',
  tissuTurquoise: '#3f9a92',
  tissuCreme: '#e6d9b8',
  or: '#e2b03c',
  fer: '#4b4a50',
  cuivre: '#b96f42',

  neige: '#eef3f8',
  flamme: '#ffc14d',
  braise: '#f0662a',
  /**
   * Pour `Lumiere.couleur` : teinte que prend une surface blanche tout près de la flamme.
   * Choisir donc une couleur CLAIRE et dorée, pas un orange saturé.
   */
  lumiereChaude: '#ffc67e',
  /** Lumière dorée qui remplit une pièce habitée. */
  lumierePiece: '#ffe0a6',
  /** Lueur qui sort d'une porte ou d'une fenêtre : plus ambrée que la pièce, sinon l'herbe verdit. */
  lumiereDehors: '#ffca88',
  /** Cœur visible d'une lanterne ou d'une vitre éclairée. */
  vitreEclairee: '#ffe09a',
} as const;

type Rvb = [number, number, number];
const cacheRvb = new Map<string, Rvb>();

/** Lit `#rgb`, `#rrggbb` ou `rgb(...)`. */
export function lireCouleur(couleur: string): Rvb {
  const connu = cacheRvb.get(couleur);
  if (connu) return connu;
  let rvb: Rvb;
  if (couleur.startsWith('#')) {
    const h = couleur.length === 4 ? couleur.replace(/[0-9a-f]/gi, '$&$&') : couleur;
    rvb = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  } else {
    const n = couleur.match(/[\d.]+/g) ?? ['0', '0', '0'];
    rvb = [Number(n[0]), Number(n[1]), Number(n[2])];
  }
  if (cacheRvb.size > 4000) cacheRvb.clear();
  cacheRvb.set(couleur, rvb);
  return rvb;
}

const borner = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
const ecrire = (r: number, v: number, b: number): string => `rgb(${borner(r)},${borner(v)},${borner(b)})`;

/** t = 0 donne a, t = 1 donne b. */
export function melanger(a: string, b: string, t: number): string {
  const [r1, v1, b1] = lireCouleur(a);
  const [r2, v2, b2] = lireCouleur(b);
  return ecrire(r1 + (r2 - r1) * t, v1 + (v2 - v1) * t, b1 + (b2 - b1) * t);
}

/** Tire vers la lumière chaude du jour. */
export const eclaircir = (couleur: string, t: number): string => melanger(couleur, PALETTE.jour, t);

/** Tire vers un violet sombre (jamais vers le noir ni le gris). */
export const assombrir = (couleur: string, t: number): string => melanger(couleur, PALETTE.fondOmbre, t);

export function alpha(couleur: string, a: number): string {
  const [r, v, b] = lireCouleur(couleur);
  return `rgba(${borner(r)},${borner(v)},${borner(b)},${a})`;
}

/** Variation à partir de deux nombres 0..1 : `h1` joue sur la lumière, `h2` sur chaud/froid. */
export function varierDe(couleur: string, h1: number, h2: number, force = 0.1): string {
  const [r, v, b] = lireCouleur(couleur);
  const lum = 1 + (h1 * 2 - 1) * force;
  const chaud = (h2 * 2 - 1) * force * 45;
  return ecrire(r * lum + chaud, v * lum + chaud * 0.15, b * lum - chaud * 0.7);
}

/** Variation naturelle d'une teinte ; force 0.05 = discret, 0.1 = normal, 0.2 = marqué. */
export const varier = (couleur: string, alea: Alea, force = 0.1): string =>
  varierDe(couleur, alea.suivant(), alea.suivant(), force);
