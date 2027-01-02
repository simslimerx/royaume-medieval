/**
 * Hasard rapide du terrain. Le kit (`alea.ts`) hache des nombres quelconques ; ici tout est entier,
 * car on tire des dizaines de milliers de valeurs par bloc de carte.
 */

/** Hachage de trois entiers vers 0..1. */
export function tirer(i: number, j: number, k: number): number {
  let n = Math.imul(i, 0x9e3779b1);
  n = Math.imul((n ^ (n >>> 15)) + j, 0x85ebca77);
  n = Math.imul((n ^ (n >>> 13)) + k, 0xc2b2ae3d);
  n = Math.imul(n ^ (n >>> 16), 0x27d4eb2f);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

const lisser = (t: number): number => t * t * (3 - 2 * t);

/** Bruit doux 0..1, sans répétition. */
export function bruitDoux(x: number, y: number, k: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = lisser(x - i);
  const v = lisser(y - j);
  const a = tirer(i, j, k);
  const b = tirer(i, j + 1, k);
  const haut = a + (tirer(i + 1, j, k) - a) * u;
  return haut + (b + (tirer(i + 1, j + 1, k) - b) * u - haut) * v;
}

export const borner01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Passage doux de 0 (en a) à 1 (en b). */
export function palier(a: number, b: number, v: number): number {
  const t = borner01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Côté des tables de bruit, en texels (puissance de deux). */
export const TABLE = 512;
let tables: { taches: Float32Array; grain: Float32Array } | null = null;

/**
 * Deux champs de bruit répétables, de même nature que ceux de `voilePeint` (kit) : `taches`
 * (4 octaves, 10 motifs par côté) et `grain`. Calculés une seule fois, une vingtaine de millisecondes.
 */
export function tablesDeBruit(): { taches: Float32Array; grain: Float32Array } {
  if (tables) return tables;
  const n = TABLE * TABLE;
  const octave = (cible: Float32Array, periode: number, k: number, force: number): void => {
    const noeuds = new Float32Array(periode * periode);
    for (let j = 0; j < periode; j++) for (let i = 0; i < periode; i++) noeuds[j * periode + i] = tirer(i, j, k);
    for (let y = 0; y < TABLE; y++) {
      const fy = (y / TABLE) * periode;
      const j = Math.floor(fy);
      const v = lisser(fy - j);
      const l0 = j * periode;
      const l1 = ((j + 1) % periode) * periode;
      for (let x = 0; x < TABLE; x++) {
        const fx = (x / TABLE) * periode;
        const i = Math.floor(fx);
        const u = lisser(fx - i);
        const i1 = (i + 1) % periode;
        const a = noeuds[l0 + i]!;
        const b = noeuds[l1 + i]!;
        const haut = a + (noeuds[l0 + i1]! - a) * u;
        cible[y * TABLE + x]! += force * (haut + (b + (noeuds[l1 + i1]! - b) * u - haut) * v);
      }
    }
  };
  const taches = new Float32Array(n);
  const grain = new Float32Array(n);
  let amplitude = 1;
  let poids = 0;
  for (let o = 0; o < 4; o++) {
    octave(taches, 10 << o, 101 + o, amplitude);
    poids += amplitude;
    amplitude *= 0.55;
  }
  octave(grain, 120, 131, 0.5);
  for (let i = 0; i < n; i++) {
    taches[i] = (taches[i]! / poids - 0.5) * 3.2;
    grain[i] = (grain[i]! + tirer(i, 7, 132) * 0.5 - 0.5) * 2.2;
  }
  tables = { taches, grain };
  return tables;
}
