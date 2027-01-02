/** Lire une carte : sol d'un point, constructible, distance à l'eau, résumé d'une zone. */
import { COTE_DEPART, SOLS, type Carte, type Sol } from './contrat';
import { distancesA, longueur } from './outils';

export const SOL_EAU = SOLS.indexOf('eau');
export const SOL_MONTAGNE = SOLS.indexOf('montagne');

/** Indice du sol, ou -1 hors de la carte. */
export function indiceSol(carte: Carte, x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  return i >= 0 && j >= 0 && i < carte.cote && j < carte.cote ? carte.sols[j * carte.cote + i]! : -1;
}

/** Sol sous un point en mètres. Hors de la carte, celui de la case du bord la plus proche. */
export function solEn(carte: Carte, x: number, y: number): Sol {
  const dedans = (v: number): number => Math.min(carte.cote - 1, Math.max(0, Math.floor(v)));
  return SOLS[carte.sols[dedans(y) * carte.cote + dedans(x)]!]!;
}

/** Peut-on bâtir et posséder cette case ? Ni eau, ni montagne, ni hors de la carte. Les lieux se vérifient avec `lieuEn`. */
export function constructible(carte: Carte, x: number, y: number): boolean {
  const s = indiceSol(carte, x, y);
  return s >= 0 && s !== SOL_EAU && s !== SOL_MONTAGNE;
}

/** Le lieu dont l'emprise couvre ce point (agrandie de `marge` mètres), s'il y en a un. */
export const lieuEn = (carte: Carte, x: number, y: number, marge = 0) =>
  carte.lieux.find((l) => longueur(x - l.x, y - l.y) < l.rayon + marge);

/** Distance d'un point au carré de départ, en mètres (0 dedans). */
export function distanceDepart(carte: Pick<Carte, 'depart'>, x: number, y: number): number {
  const { x: dx, y: dy } = carte.depart;
  return longueur(Math.max(dx - x, 0, x - dx - COTE_DEPART), Math.max(dy - y, 0, y - dy - COTE_DEPART));
}

const champsEau = new WeakMap<Carte, Uint8Array | null>();
/** Distances déjà calculées par l'ouvrier qui fabrique la carte : la page n'a plus à parcourir tout le pays. */
export const retenirDistanceEau = (carte: Carte, champ: Uint8Array | null): void => void champsEau.set(carte, champ);
/** Distance à l'eau de chaque case, en mètres entiers, plafonnée à 255. Calculée à la première demande ; null si la carte est sans eau. */
export function champDistanceEau(carte: Carte): Uint8Array | null {
  let champ = champsEau.get(carte);
  if (champ === undefined) {
    champ = null;
    if (carte.sols.includes(SOL_EAU)) {
      const tiers = distancesA((i) => carte.sols[i] === SOL_EAU, carte.cote);
      champ = new Uint8Array(tiers.length);
      for (let i = 0; i < tiers.length; i++) champ[i] = Math.min(255, Math.round(tiers[i]! / 3));
    }
    champsEau.set(carte, champ);
  }
  return champ;
}
/** Distance à l'eau en mètres : 0 dans l'eau, 255 = « 255 m ou plus », Infinity sans eau ou hors de la carte. */
export function distanceEau(carte: Carte, x: number, y: number): number {
  const champ = champDistanceEau(carte);
  return champ && indiceSol(carte, x, y) >= 0 ? champ[Math.floor(y) * carte.cote + Math.floor(x)]! : Infinity;
}

export interface ResumeZone {
  cases: number;
  /** Nombre de cases de chaque sol. */
  sols: Record<Sol, number>;
  /** Cases ni eau ni montagne. */
  constructibles: number;
  /** Altitude moyenne, 0..255. */
  altitude: number;
  /** De la case la plus proche de l'eau (Infinity sans eau). */
  distanceEau: number;
  /** De la case la plus proche du terrain de départ. */
  distanceDepart: number;
}
/** Résumé de cases données par leur indice (y * cote + x), pour un futur prix du terrain. */
export function resumerZone(carte: Carte, cases: Iterable<number>): ResumeZone {
  const r: ResumeZone = {
    cases: 0,
    sols: { plaine: 0, foret: 0, coteau: 0, humide: 0, rive: 0, montagne: 0, eau: 0 },
    constructibles: 0,
    altitude: 0,
    distanceEau: Infinity,
    distanceDepart: Infinity,
  };
  const eau = champDistanceEau(carte);
  for (const i of cases) {
    const sol = carte.sols[i];
    if (sol === undefined) continue;
    r.cases++;
    r.sols[SOLS[sol]!]++;
    if (sol !== SOL_EAU && sol !== SOL_MONTAGNE) r.constructibles++;
    r.altitude += carte.relief[i]!;
    if (eau) r.distanceEau = Math.min(r.distanceEau, eau[i]!);
    r.distanceDepart = Math.min(r.distanceDepart, distanceDepart(carte, (i % carte.cote) + 0.5, Math.floor(i / carte.cote) + 0.5));
  }
  if (r.cases > 0) r.altitude /= r.cases;
  return r;
}
