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
 * Sur la carte, un palier sur deux : on zoome beaucoup, et chaque palier changé fait repeindre tout ce qu'on voit.
 * Le plus petit sert à toutes les vues plus hautes : la carte graphique en garde des réductions (« mipmaps »).
 */
export const PALIERS_CARTE = [16, 32, 64, 128, 256] as const;

/**
 * Palier à utiliser pour une échelle réelle (pixels de canevas par mètre). On prend le premier palier assez fin.
 * `courant` évite les allers-retours : tant que le palier en place reste net et pas trop gros, on le garde.
 */
export function choisirPalier(echelle: number, courant = 0, paliers: readonly number[] = PALIERS): number {
  // Sur la carte, un quart d'agrandissement ne se voit pas, et le palier suivant coûte quatre fois plus.
  const net = echelle * (paliers === PALIERS ? 0.92 : 0.8);
  if (courant >= net && courant <= echelle * 1.7 && paliers === PALIERS) return courant;
  if (paliers !== PALIERS && courant >= echelle * 0.8 && (courant <= echelle * 2.1 || courant === paliers[0])) return courant;
  return paliers.find((p) => p >= net) ?? paliers[paliers.length - 1]!;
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

// ---------------------------------------------------------------- La grande carte

/** Échelle (pixels CSS par mètre) à laquelle la carte entière tient dans la zone libre de l'écran : le plus loin qu'on puisse reculer. */
export function echelleCarteEntiere(cote: number, largeur: number, hauteur: number, marges = { haut: 0, droite: 0, bas: 0, gauche: 0 }): number {
  return Math.min(Math.max(50, largeur - marges.gauche - marges.droite), Math.max(50, hauteur - marges.haut - marges.bas)) / cote;
}

/**
 * En dessous de `loin`, la carte est un dessin simplifié ; au-dessus de `pres`, elle est détaillée ; entre les deux, l'un
 * se fond dans l'autre avec le zoom. Un grand écran bascule plus tôt : il montrerait sinon des milliers d'arbres.
 */
export function seuilsVueLointaine(largeur: number, hauteur: number): { loin: number; pres: number } {
  const loin = Math.max(2.4, Math.min(5, Math.max(largeur, hauteur) / 320));
  return { loin, pres: loin * 1.5 };
}

/** Caméra qui montre une boîte entière au milieu de la zone libre, sans grossir au-delà de `echelleMax`. */
export function cadrer(b: Boite, largeur: number, hauteur: number, options: { marges?: { haut: number; droite: number; bas: number; gauche: number }; echelleMax?: number } = {}): Camera {
  const m = options.marges ?? { haut: 0, droite: 0, bas: 0, gauche: 0 };
  const [l, h] = [Math.max(50, largeur - m.gauche - m.droite), Math.max(50, hauteur - m.haut - m.bas)];
  const echelle = Math.min(options.echelleMax ?? 40, (l * 0.92) / Math.max(1, b.x1 - b.x0), (h * 0.92) / Math.max(1, b.y1 - b.y0));
  return { cx: (b.x0 + b.x1) / 2 - (m.gauche - m.droite) / 2 / echelle, cy: (b.y0 + b.y1) / 2 - (m.haut - m.bas) / 2 / echelle, echelle };
}

const doux = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Trajet en douceur d'une caméra à une autre : on recule un peu pour un long voyage, puis on redescend.
 * `en(t)` donne la caméra après `t` secondes ; au-delà de `duree`, l'arrivée exacte.
 */
export function trajet(de: Camera, vers: Camera, largeur: number, hauteur: number, echelleMin = 0): { duree: number; en(t: number): Camera } {
  const depart = { ...de };
  const vue = Math.min(largeur, hauteur);
  const distance = Math.hypot(vers.cx - de.cx, vers.cy - de.cy);
  const base = Math.min(de.echelle, vers.echelle);
  /** Nombre d'écrans à traverser, à l'échelle la plus large des deux. */
  const ecrans = (distance * base) / vue;
  const creux = Math.max(Math.min(base, echelleMin), Math.min(base, (1.4 * vue) / Math.max(1e-6, distance)));
  // Creux du recul, en logarithme : nul pour un petit déplacement.
  const recul = ecrans > 1.4 ? Math.log(base / creux) : 0;
  const duree = Math.min(2.2, 0.35 + 0.3 * Math.min(2, ecrans) + 0.22 * recul + 0.12 * Math.abs(Math.log(vers.echelle / de.echelle)));
  return {
    duree,
    en(t) {
      const u = Math.max(0, Math.min(1, t / duree));
      if (u <= 0) return { ...depart };
      if (u >= 1) return { ...vers };
      const k = doux(u);
      const e = Math.exp(Math.log(depart.echelle) * (1 - k) + Math.log(vers.echelle) * k - recul * Math.sin(Math.PI * u) ** 2);
      return { cx: depart.cx + (vers.cx - depart.cx) * k, cy: depart.cy + (vers.cy - depart.cy) * k, echelle: e };
    },
  };
}
