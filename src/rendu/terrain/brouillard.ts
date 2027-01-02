import { COTE_CELLULE_BROUILLARD } from '../../carte/contrat';
import type { Masque } from '../../jeu/contrat';
import { TABLE, borner01, bruitDoux, palier, tablesDeBruit } from './bruit';
import { type Toile, grille, poserImage } from './toile';

/** Ce qui n'est pas encore découvert : le parchemin vierge de la carte, bordé d'une brume qui s'effiloche. */

export interface OptionsBrouillard {
  /** Pixels par mètre. */
  echelle: number;
  /** Graine de la carte : le nuage est toujours le même pour une même partie. */
  graine: number;
}

const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;
/** Teintes du parchemin : creux, corps, clair ; et la brume du bord. */
const [CREUX, CORPS, CLAIR, BRUME] = [[196, 178, 140], [228, 212, 176], [245, 234, 206], [246, 243, 234]] as const;

/** Part découverte (0..1) de chaque cellule d'un rectangle de cellules ; hors de la carte, comme la cellule du bord. */
function cellules(m: Masque, i0: number, j0: number, nx: number, ny: number): Float32Array {
  const r = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const plages = m.lignes[Math.max(0, Math.min(m.hauteur - 1, j0 + j))] ?? [];
    for (let i = 0; i < nx; i++) {
      const x = Math.max(0, Math.min(m.largeur - 1, i0 + i));
      for (let k = 0; k < plages.length; k += 2) if (x >= plages[k]! && x < plages[k + 1]!) r[j * nx + i] = 1;
    }
  }
  return r;
}

const spline = (t: number): [number, number, number, number] => {
  const u = 1 - t;
  return [(u * u * u) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, (t * t * t) / 6];
};

/** Voile calculé pixel par pixel (transparent là où tout est découvert), ou null si le rectangle est entièrement dégagé. */
export function peindreBrouillard(decouvert: Masque, px0: number, py0: number, l: number, h: number, o: OptionsBrouillard): Uint8ClampedArray<ArrayBuffer> | null {
  const { echelle: e, graine: g } = o;
  const cote = COTE_CELLULE_BROUILLARD;
  const pas = e >= 3 ? 1 : 2;
  const [i0, j0] = [Math.floor(px0 / e / pas), Math.floor(py0 / e / pas)];
  const [nx, ny] = [Math.ceil((px0 + l) / e / pas) - i0 + 2, Math.ceil((py0 + h) / e / pas) - j0 + 2];
  // Le bord ondule de quelques mètres : on lit les cellules un peu à côté.
  const ONDE = 5;
  const [ci, cj] = [Math.floor((i0 * pas - ONDE) / cote) - 2, Math.floor((j0 * pas - ONDE) / cote) - 2];
  const [cnx, cny] = [Math.ceil(((i0 + nx) * pas + ONDE) / cote) + 3 - ci, Math.ceil(((j0 + ny) * pas + ONDE) / cote) + 3 - cj];
  const c = cellules(decouvert, ci, cj, cnx, cny);
  if (c.every((v) => v === 1)) return null;
  const champ = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const [x, y] = [(i0 + i) * pas, (j0 + j) * pas];
      const u = (x + (bruitDoux(x / 13, y / 13, g + 301) - 0.5) * ONDE * 1.9) / cote - 0.5 - ci;
      const v = (y + (bruitDoux(x / 13, y / 13, g + 302) - 0.5) * ONDE * 1.9) / cote - 0.5 - cj;
      const [a, b] = [Math.floor(u), Math.floor(v)];
      const [p, q] = [spline(u - a), spline(v - b)];
      let s = 0;
      for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) s += p[m]! * q[n]! * c[(b - 1 + n) * cnx + a - 1 + m]!;
      champ[j * nx + i] = s;
    }
  }
  const { taches } = tablesDeBruit();
  const image = new Uint8ClampedArray(l * h * 4);
  // Volutes de 4 à 20 m, plus larges quand on s'éloigne.
  const f = 11 * 2 ** Math.max(-2, Math.min(0, Math.round(Math.log2(e / 6))));
  const lire = (x: number, y: number): number => taches[(((y + RECUL) & MASQUE) << 9) | ((x + RECUL) & MASQUE)]!;
  for (let j = 0; j < h; j++) {
    const wy = (py0 + j + 0.5) / e;
    const v = wy / pas - j0;
    const b = Math.floor(v);
    for (let i = 0; i < l; i++) {
      const wx = (px0 + i + 0.5) / e;
      const u = wx / pas - i0;
      const a = Math.floor(u);
      const k = b * nx + a;
      const haut = champ[k]! + (champ[k + 1]! - champ[k]!) * (u - a);
      const m = haut + (champ[k + nx]! + (champ[k + nx + 1]! - champ[k + nx]!) * (u - a) - haut) * (v - b);
      if (m > 0.985) continue;
      const A = lire(wx * f, wy * f);
      const B = lire((wx * 0.8 - wy * 0.6) * f * 2.3 + 91, (wx * 0.6 + wy * 0.8) * f * 2.3 + 37);
      // Le voile s'effiloche : volutes pleines d'un côté, lambeaux de l'autre.
      const n = m + (A * 0.11 + B * 0.07) * 4 * m * (1 - m) + 0.02;
      const voile = 1 - palier(0.3, 0.82, n);
      if (voile <= 0) continue;
      const brume = palier(0.04, 0.4, n);
      const t = borner01(0.62 - A * 0.24 - B * 0.13);
      const o4 = (j * l + i) * 4;
      for (let q = 0; q < 3; q++) {
        const p = t < 0.5 ? CREUX[q]! + (CORPS[q]! - CREUX[q]!) * t * 2 : CORPS[q]! + (CLAIR[q]! - CORPS[q]!) * (t * 2 - 1);
        image[o4 + q] = p + (BRUME[q]! - p) * brume * 0.85;
      }
      image[o4 + 3] = 255 * voile;
    }
  }
  return image;
}

/**
 * Voile les zones non découvertes du rectangle [x, x+largeur[ × [y, y+hauteur[, dans un contexte en mètres dont
 * l'origine est le coin (x, y), par-dessus tout le reste. `decouvert` : le `Masque` de l'état du jeu, une case par
 * cellule de COTE_CELLULE_BROUILLARD mètres. Sans couture d'un rectangle au voisin. Opaque dès le milieu d'une
 * cellule cachée, invisible dès le milieu d'une cellule découverte voisine. Rend faux si rien n'était à voiler.
 */
export function dessinerBrouillard(ctx: Toile, decouvert: Masque, x: number, y: number, largeur: number, hauteur: number, options: OptionsBrouillard): boolean {
  const e = options.echelle;
  const [gx, gy] = [grille(x, largeur, e), grille(y, hauteur, e)];
  const image = peindreBrouillard(decouvert, gx.p0, gy.p0, gx.n, gy.n, options);
  if (!image) return false;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  poserImage(ctx, image, gx.n, gy.n, gx.p0, gy.p0, e, x, y);
  ctx.restore();
  return true;
}
