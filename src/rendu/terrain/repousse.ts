import type { Carte, Climat } from '../../carte/contrat';
import type { Masque } from '../../jeu/contrat';
import { creerCanevas } from '../canevas';
import { TABLE, borner01, palier, tablesDeBruit } from './bruit';
import { couverture } from './sol';
import { BERGE, DEMI, NEIGE, gammeAnnee, gammeFixe } from './teintes';
import { type Toile, grille, poserImage } from './toile';

/**
 * L'herbe qui se propage : un sol mis à nu reverdit tout seul, depuis ses bords, par touffes puis par plaques.
 * Rien n'est branché : le jeu donnera la zone et l'âge de la terre.
 */

/** Une zone de terre nue, en mètres. */
export interface ZoneNue {
  /** 0 hors de la zone, 1 dedans, avec un passage doux. */
  part(x: number, y: number): number;
  /** Distance au bord d'où vient l'herbe, en mètres (0 au bord et dehors). */
  bord(x: number, y: number): number;
}

export interface OptionsRepousse {
  echelle: number;
  climat: Climat;
  graine: number;
  /** Peindre la terre nue (par défaut). Non : elle est déjà peinte, on n'ajoute que l'herbe. */
  terre?: boolean;
  /** Distance au bord que l'herbe met tout son temps à parcourir, en mètres (7 par défaut). */
  portee?: number;
}

const RAYON = 12;

/** Zone faite de cases entières. Ne lit que les cases proches du rectangle : même résultat d'un bloc au voisin. */
export function zoneDepuisMasque(m: Masque, x: number, y: number, largeur: number, hauteur: number): ZoneNue {
  const M = RAYON + 3;
  const [i0, j0] = [Math.floor(x) - M, Math.floor(y) - M];
  const [nx, ny] = [Math.ceil(x + largeur) + M - i0, Math.ceil(y + hauteur) + M - j0];
  const part = new Float32Array(nx * ny);
  const loin = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const plages = m.lignes[j0 + j] ?? [];
    for (let k = 0; k < plages.length; k += 2) for (let X = Math.max(i0, plages[k]!); X < Math.min(i0 + nx, plages[k + 1]!); X++) {
      part[j * nx + X - i0] = 1;
      loin[j * nx + X - i0] = RAYON;
    }
  }
  const D = Math.SQRT2;
  const passe = (sens: 1 | -1): void => {
    for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) {
      const n = sens > 0 ? b * nx + a : (ny - 1 - b) * nx + nx - 1 - a;
      loin[n] = Math.min(loin[n]!, loin[n - sens]! + 1, loin[n - sens * nx]! + 1, loin[n - sens * (nx + 1)]! + D, loin[n - sens * (nx - 1)]! + D);
    }
  };
  passe(1);
  passe(-1);
  const poids = (t: number): [number, number, number, number] => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (3 * (1 - t) ** 3 - 6 * (1 - t) ** 2 + 4) / 6, t ** 3 / 6];
  const lire = (a: Float32Array, X: number, Y: number): number => {
    const [u, v] = [X - 0.5 - i0, Y - 0.5 - j0];
    const [i, j] = [Math.max(1, Math.min(nx - 3, Math.floor(u))), Math.max(1, Math.min(ny - 3, Math.floor(v)))];
    const [p, q] = [poids(borner01(u - i)), poids(borner01(v - j))];
    let s = 0;
    for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) s += p[c]! * q[b]! * a[(j - 1 + b) * nx + i - 1 + c]!;
    return s;
  };
  return { part: (X, Y) => lire(part, X, Y), bord: (X, Y) => Math.max(0, lire(loin, X, Y) - 0.5) };
}

/** Une prairie sans fin : `dessinerTerrain` prolonge le bord d'une carte d'une seule case. */
const prairie = (graine: number): Carte => ({
  graine, taille: 'petite', cote: 1, sols: new Uint8Array(1), eaux: new Uint8Array(1), relief: new Uint8Array(1), varietes: new Uint8Array(1), depart: { x: 0, y: 0 }, lieux: [], gisements: [],
});
const prairies = new Map<number, Carte>();

const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;
let calque: CanvasRenderingContext2D | null = null;

type DessinerSol = (ctx: Toile, carte: Carte, x: number, y: number, largeur: number, hauteur: number, options: { echelle: number; climat: Climat }) => void;

/**
 * Terre nue reprise par l'herbe, sur le rectangle [x, x+largeur[ × [y, y+hauteur[ (origine du contexte en (x, y), en mètres).
 * `repousse` : 0 = terre nue, 1 = prairie entière. Continu, sans couture d'un rectangle au voisin.
 */
export function peindreRepousse(dessinerSol: DessinerSol, ctx: Toile, zone: ZoneNue | Masque, repousse: number, x: number, y: number, largeur: number, hauteur: number, options: OptionsRepousse): void {
  const { echelle: e, climat, graine, terre = true, portee = 7 } = options;
  const z = 'lignes' in zone ? zoneDepuisMasque(zone, x, y, largeur, hauteur) : zone;
  const [gx, gy] = [grille(x, largeur, e), grille(y, hauteur, e)];
  const [l, h] = [gx.n, gy.n];
  // Zone lue tous les 25 cm, sur un réseau fixé au monde.
  const PAS = 0.25;
  const [i0, j0] = [Math.floor(gx.p0 / e / PAS), Math.floor(gy.p0 / e / PAS)];
  const [nx, ny] = [Math.ceil((gx.p0 + l) / e / PAS) - i0 + 2, Math.ceil((gy.p0 + h) / e / PAS) - j0 + 2];
  const [part, bord] = [new Float32Array(nx * ny), new Float32Array(nx * ny)];
  let vide = true;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = (part[j * nx + i] = z.part((i0 + i) * PAS, (j0 + j) * PAS));
    if (p < 0.02) continue;
    vide = false;
    bord[j * nx + i] = z.bord((i0 + i) * PAS, (j0 + j) * PAS);
  }
  if (vide) return;
  const { taches } = tablesDeBruit();
  const sol = new Uint8ClampedArray(l * h * 4);
  const herbe = new Uint8ClampedArray(l * h * 4);
  const [gTerre, gNeige] = [gammeAnnee(BERGE, climat), gammeFixe(NEIGE)];
  for (let j = 0; j < h; j++) {
    const wy = (gy.p0 + j + 0.5) / e;
    const v = wy / PAS - j0;
    const b0 = Math.floor(v);
    for (let i = 0; i < l; i++) {
      const wx = (gx.p0 + i + 0.5) / e;
      const u = wx / PAS - i0;
      const a0 = Math.floor(u);
      const k = b0 * nx + a0;
      const lire = (a: Float32Array): number => {
        const p = a[k]! + (a[k + 1]! - a[k]!) * (u - a0);
        return p + (a[k + nx]! + (a[k + nx + 1]! - a[k + nx]!) * (u - a0) - p) * (v - b0);
      };
      const p0 = lire(part);
      if (p0 < 0.02) continue;
      const n = (f: number, d: number): number => taches[(((wy * f + d + RECUL) & MASQUE) << 9) | ((wx * f + d * 1.7 + RECUL) & MASQUE)]!;
      const [A, B, F] = [n(31, 13), n(98, 71), n(330, 29)];
      const dedans = palier(0.34, 0.62, p0 + B * 0.1 + F * 0.03);
      if (dedans <= 0) continue;
      const o = (j * l + i) * 4;
      const t = borner01(0.55 - A * 0.17 - B * 0.15 - F * 0.1);
      const q = ((t * 2 * DEMI) | 0) * 3;
      const cov = climat.neige > 0 ? couverture(climat.neige, borner01(0.5 + A * 0.28 + B * 0.1)) * 0.84 : 0;
      const qn = ((borner01(0.6 - B * 0.14) * 2 * DEMI) | 0) * 3;
      for (let c = 0; c < 3; c++) sol[o + c] = gTerre[q + c]! + (gNeige[qn + c]! - gTerre[q + c]!) * cov;
      // Rang d'arrivée de l'herbe : le bord d'abord ; loin de lui, quelques touffes en avant-garde, puis les plaques.
      const rang = borner01(0.1 + 0.62 * borner01(lire(bord) / portee) + A * 0.13 + B * 0.13 + F * 0.12);
      const pris = dedans * couverture(repousse, rang);
      herbe[o + 3] = 255 * pris;
      // La terre ne garde que la place laissée par l'herbe : là où tout a repoussé, il n'en reste aucune trace.
      sol[o + 3] = pris >= 0.999 ? 0 : (255 * (dedans - pris)) / (1 - pris);
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  if (terre) poserImage(ctx, sol, l, h, gx.p0, gy.p0, e, x, y);
  if (repousse > 0) {
    if (!calque || calque.canvas.width < l || calque.canvas.height < h) calque = creerCanevas(Math.max(l, calque?.canvas.width ?? 0), Math.max(h, calque?.canvas.height ?? 0)).getContext('2d', { willReadFrequently: true })!;
    const c = calque;
    let pre = prairies.get(graine);
    if (!pre) prairies.set(graine, (pre = prairie(graine)));
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(e, 0, 0, e, 0, 0);
    dessinerSol(c, pre, gx.p0 / e, gy.p0 / e, l / e, h / e, { echelle: e, climat });
    c.globalCompositeOperation = 'destination-in';
    c.save();
    c.beginPath();
    c.rect(0, 0, l / e, h / e);
    c.clip();
    poserImage(c, herbe, l, h, gx.p0, gy.p0, e, gx.p0 / e, gy.p0 / e);
    c.restore();
    ctx.drawImage(c.canvas, 0, 0, l, h, gx.p0 / e - x, gy.p0 / e - y, l / e, h / e);
  }
  ctx.restore();
}
