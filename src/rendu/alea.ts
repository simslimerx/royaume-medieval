/** Hasard à graine : mêmes entrées, même dessin. Ne jamais utiliser Math.random. */

function melanger32(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Hachage de nombres (arrondis au millième) vers 0..1. Idéal pour « une valeur par case (i, j) ». */
export function hacher(a: number, b = 0, c = 0, d = 0): number {
  let h = 0x9e3779b9;
  h = melanger32(h ^ Math.round(a * 1000));
  h = melanger32(Math.imul(h, 31) ^ Math.round(b * 1000));
  h = melanger32(Math.imul(h, 31) ^ Math.round(c * 1000));
  h = melanger32(Math.imul(h, 31) ^ Math.round(d * 1000));
  return h / 4294967296;
}

/** Graine entière tirée d'un texte (identifiant d'objet). */
export function graineTexte(texte: string): number {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  return (h >>> 0) % 1000003;
}

export interface Alea {
  /** 0 (inclus) à 1 (exclu). */
  suivant(): number;
  entre(min: number, max: number): number;
  /** Entier, bornes incluses. */
  entier(min: number, max: number): number;
  chance(p: number): boolean;
  choix<T>(liste: readonly T[]): T;
}

/** Générateur à graine (mulberry32). */
export function creerAlea(graine: number): Alea {
  let etat = melanger32(Math.round(graine * 1000) ^ 0x5bd1e995);
  const suivant = (): number => {
    etat = (etat + 0x6d2b79f5) | 0;
    let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    suivant,
    entre: (min, max) => min + (max - min) * suivant(),
    entier: (min, max) => Math.floor(min + (max - min + 1) * suivant()),
    chance: (p) => suivant() < p,
    choix: (liste) => liste[Math.floor(suivant() * liste.length)]!,
  };
}

const lisser = (t: number): number => t * t * (3 - 2 * t);

/** Bruit doux à une dimension, -1..1. Sert aux traits tremblés. */
export function bruit1(x: number, graine = 0): number {
  const i = Math.floor(x);
  const a = hacher(i, graine, 7);
  const b = hacher(i + 1, graine, 7);
  return (a + (b - a) * lisser(x - i)) * 2 - 1;
}

/** Bruit doux à deux dimensions, 0..1. `periode` (entier) le rend répétable sans couture. */
export function bruit2(x: number, y: number, graine = 0, periode = 0): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = lisser(x - i);
  const v = lisser(y - j);
  const p = (n: number): number => (periode > 0 ? ((n % periode) + periode) % periode : n);
  const h = (a: number, b: number): number => hacher(p(a), p(b), graine, 11);
  const haut = h(i, j) + (h(i + 1, j) - h(i, j)) * u;
  const bas = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * u;
  return haut + (bas - haut) * v;
}

/** Somme d'octaves de bruit2, 0..1. */
export function bruitFractal(x: number, y: number, graine = 0, octaves = 4, periode = 0): number {
  let total = 0;
  let poids = 0;
  let amplitude = 1;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    total += amplitude * bruit2(x * f, y * f, graine + o * 17, periode * f);
    poids += amplitude;
    amplitude *= 0.55;
    f *= 2;
  }
  return total / poids;
}
