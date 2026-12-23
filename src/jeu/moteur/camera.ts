import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { Camera } from '../contrat';

/** Calculs purs de caméra, de paliers de zoom et de tuiles. Aucun écran ici : tout se teste seul. */

/** Point de l'écran (pixels CSS, origine en haut à gauche) vers le monde (mètres). */
export function ecranVersMonde(c: Camera, largeur: number, hauteur: number, p: Vec): Vec {
  return { x: c.cx + (p.x - largeur / 2) / c.echelle, y: c.cy + (p.y - hauteur / 2) / c.echelle };
}

export function mondeVersEcran(c: Camera, largeur: number, hauteur: number, p: Vec): Vec {
  return { x: largeur / 2 + (p.x - c.cx) * c.echelle, y: hauteur / 2 + (p.y - c.cy) * c.echelle };
}

/** Zone du monde visible à l'écran, élargie de `marge` mètres. */
export function zoneVisible(c: Camera, largeur: number, hauteur: number, marge = 0): Boite {
  const l = largeur / 2 / c.echelle + marge;
  const h = hauteur / 2 / c.echelle + marge;
  return { x0: c.cx - l, y0: c.cy - h, x1: c.cx + l, y1: c.cy + h };
}

export const seTouchent = (a: Boite, b: Boite): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Résolutions des images en cache, en pixels par mètre : chaque palier est environ 1,41 fois le précédent. */
export const PALIERS = [16, 22, 32, 45, 64, 90, 128, 180, 256] as const;

/**
 * Palier à utiliser pour une échelle réelle (pixels de canevas par mètre). On prend le premier palier assez fin.
 * `courant` évite les allers-retours : tant que le palier en place reste net et pas trop gros, on le garde.
 */
export function choisirPalier(echelle: number, courant = 0): number {
  const net = echelle * 0.92;
  if (courant >= net && courant <= echelle * 1.7) return courant;
  return PALIERS.find((p) => p >= net) ?? PALIERS[PALIERS.length - 1]!;
}

/** Côté d'une tuile, en pixels. Une image à peine plus grande reste d'un seul morceau. */
export const TUILE = 512;
export const ENTIERE_MAX = 640;

export interface Grille {
  /** Taille de l'image complète, en pixels. */
  l: number;
  h: number;
  colonnes: number;
  lignes: number;
}

/** Découpage d'une image (boîte en mètres) à un palier donné. Une seule case : l'image est entière. */
export function grilleDe(b: Boite, palier: number): Grille {
  const l = Math.max(1, Math.ceil((b.x1 - b.x0) * palier - 1e-6));
  const h = Math.max(1, Math.ceil((b.y1 - b.y0) * palier - 1e-6));
  if (l <= ENTIERE_MAX && h <= ENTIERE_MAX) return { l, h, colonnes: 1, lignes: 1 };
  return { l, h, colonnes: Math.ceil(l / TUILE), lignes: Math.ceil(h / TUILE) };
}

/** Plus grand palier pour lequel l'image tient en un seul morceau. */
export function palierEntier(b: Boite, voulu: number): number {
  let res: number = PALIERS[0];
  for (const p of PALIERS) if (p <= voulu && Math.max(b.x1 - b.x0, b.y1 - b.y0) * p <= ENTIERE_MAX) res = p;
  return res;
}
