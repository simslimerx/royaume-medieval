/** Mesures des portes et des fenêtres, et la place qu'il leur reste sur un mur. */

/** Distance entre une ouverture et un angle (la même que le dessin). */
export const MARGE_ANGLE = 0.32;
/** Écart minimal entre deux ouvertures d'un même mur. */
export const ENTRE_OUVERTURES = 0.15;
export const LARGEURS = {
  porte: { min: 0.6, defaut: 0.95, max: 2.4 },
  fenetre: { min: 0.3, defaut: 0.8, max: 2.4 },
} as const;

/** Cherche sur un mur de longueur `l` la place la plus proche de `s` pour une ouverture ; `occupes` : [centre, largeur]. */
export function placeLibre(l: number, occupes: readonly (readonly [number, number])[], s: number, largeur: number, min: number): { s: number; largeur: number } | null {
  let libres: [number, number][] = [[MARGE_ANGLE, l - MARGE_ANGLE]];
  for (const [c, w] of occupes) {
    const [a, b] = [c - w / 2 - ENTRE_OUVERTURES, c + w / 2 + ENTRE_OUVERTURES];
    libres = libres.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]]));
  }
  let mieux: { s: number; largeur: number } | null = null;
  for (const [x, y] of libres) {
    if (y - x < Math.min(min, largeur) - 1e-6) continue;
    const w = Math.min(largeur, y - x);
    const c = Math.max(x + w / 2, Math.min(y - w / 2, s));
    if (!mieux || Math.abs(c - s) < Math.abs(mieux.s - s) - 1e-9) mieux = { s: c, largeur: w };
  }
  return mieux;
}
