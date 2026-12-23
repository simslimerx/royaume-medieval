import { hacher } from '../alea';
import type { Env } from '../contrat';
import { melanger } from '../palette';

/**
 * Les saisons vues par le dessin. Tout part de `env.climat` ; absent, ou en plein été sans neige ni gel,
 * `etatDe` rend null et chaque dessin suit son chemin d'été, au pixel près.
 *
 * Rien ne bascule d'un coup : chaque feuille, fleur ou touffe a son propre seuil et passe par toutes les tailles.
 */
export interface Etat {
  /** Poids du printemps, de l'été, de l'automne et de l'hiver, somme 1. */
  p: number;
  e: number;
  a: number;
  h: number;
  neige: number;
  gel: number;
}

const borne = (x: number): number => Math.max(0, Math.min(1, x));

/** null = plein été, ou climat absent : ne rien changer. */
export function etatDe(env: Env): Etat | null {
  const c = env.climat;
  if (!c) return null;
  const { printemps: p, ete: e, automne: a, hiver: h } = c.poids;
  if (p + a + h < 0.002 && c.neige < 0.002 && c.gel < 0.002) return null;
  const s = p + e + a + h || 1;
  return { p: p / s, e: e / s, a: a / s, h: h / s, neige: borne(c.neige), gel: borne(c.gel) };
}

/**
 * Le même état, vu par UNE plante : l'une est en avance, l'autre en retard. Les saisons pures ne bougent pas,
 * seuls les passages de l'une à l'autre sont décalés ; la forêt ne change donc pas d'un bloc.
 */
export function etatPropre(t: Etat, graine: number): Etat {
  const k = (i: number): number => 4 ** (hacher(graine, i, 807) * 2 - 1);
  const [p, e, a, h] = [t.p * k(1), t.e * k(2), t.a * k(3), t.h * k(4)];
  const s = p + e + a + h || 1;
  return { p: p / s, e: e / s, a: a / s, h: h / s, neige: t.neige ** (0.75 + 0.6 * hacher(graine, 5, 807)), gel: t.gel };
}

/** Une valeur par saison : printemps, été, automne, hiver. */
export type Quatre = readonly [number, number, number, number];
export const fondre = (t: Etat, q: Quatre): number => t.p * q[0] + t.e * q[1] + t.a * q[2] + t.h * q[3];

/**
 * Taille 0..1 d'un élément parmi d'autres quand la part présente est `part`. `u` (0..1) est son rang : les petits
 * rangs restent les derniers. Tous absents à 0, tous entiers à 1, et chacun grandit ou rétrécit en douceur.
 */
export function pousse(part: number, u: number, fondu = 0.35): number {
  const x = borne((part * (1 + fondu) - u) / fondu);
  return x * x * (3 - 2 * x);
}

/** Couleur d'une verdure basse : tendre au printemps, jaunie en automne, paille en hiver. */
export function verdure(couleur: string, t: Etat | null): string {
  if (!t) return couleur;
  let c = couleur;
  if (t.p > 0) c = melanger(c, '#a3cf55', 0.28 * t.p);
  if (t.a > 0) c = melanger(c, '#a8803a', 0.55 * t.a);
  if (t.h > 0) c = melanger(c, '#7f6b4a', 0.78 * t.h);
  return c;
}

/** Part des fleurs ouvertes, et des feuilles, d'une plante de massif. L'été vaut toujours 1. */
export const FLORAISON: Quatre = [0.62, 1, 0.5, 0];
export const FEUILLES: Quatre = [0.9, 1, 0.85, 0.3];

/** Une fleur ou un pied parmi d'autres : sa taille, sa couleur fanée. null = rien à dessiner. `u` : rang 0..1. */
export function auMoment<T extends { r: number }>(q: T, t: Etat | null, presence: Quatre, u: number, peindre?: (q: T, t: Etat) => Partial<T>): T | null {
  if (!t) return q;
  const s = pousse(fondre(t, presence), u);
  return s < 0.12 ? null : { ...q, r: q.r * s, ...peindre?.(q, t) };
}

/** Hauteur d'une plantation, 1 en été : elle s'affaisse avec ses feuilles, et son ombre avec elle. */
export function hauteurPlantee(env: Env, nue = 0.2): number {
  const t = etatDe(env);
  return t ? nue + (1 - nue) * fondre(t, [0.7, 1, 0.8, 0]) : 1;
}

/** Pétales qui se fanent avant de tomber. */
export const faner = (couleur: string, t: Etat): string => melanger(couleur, '#8f6b46', 0.6 * t.a + 0.85 * t.h);

let courant: Etat | null = null;

/** État du dessin en cours, pour les petits outils qui ne reçoivent pas `env` (herbes au pied d'un objet). */
export const etatCourant = (): Etat | null => courant;

/** Exécute un dessin en rendant son état lisible par `etatCourant`. */
export function pendant(t: Etat | null, f: () => void): void {
  const avant = courant;
  courant = t;
  try {
    f();
  } finally {
    courant = avant;
  }
}
