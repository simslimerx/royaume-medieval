import type { ObjetScene, Vec } from '../contrat';
import { bruit2, hacher } from '../alea';
import { TRAIT, ajouter, contourEncre, echelleCtx, remplir, tracer } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { etatDe, verdure } from '../exterieur/saisons';
import { type Boite, boite, ovale, rectangle, rectangleArrondi } from '../formes';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { terreBattue, voilePeint } from '../textures';
import { bomber, ombreContact, ombreVolume, versLumiere } from '../volume';
import { CORDE, type Ctx, borner, bout, brinsCouches, objet, part, v } from './outils';

/**
 * Les champs, dessinés d'après l'état de la simulation : `phase` et `croissance` d'une `Parcelle`, `herbes`, et la part
 * faite du travail en cours. Un champ est une suite de cases de 1 m : on le travaille case après case.
 */

/** Phases de la simulation, et `moisson` : la récolte en cours ou qui vient d'être faite (chaumes et gerbes). */
export type PhaseChamp = 'friche' | 'bechee' | 'pousse' | 'mure' | 'moisson';
export const CULTURES_DESSINEES = ['legumes', 'ble', 'raves', 'choux', 'pois', 'oignons', 'seigle', 'orge', 'avoine', 'herbes', 'lin', 'chanvre', 'vigne'] as const;
export type CultureDessinee = (typeof CULTURES_DESSINEES)[number];

export interface EtatChamp {
  culture: CultureDessinee;
  phase: PhaseChamp;
  /** 0..1 pendant `pousse`. */
  croissance?: number;
  /** 0..1 : part des cases déjà passées à la phase SUIVANTE (bêchées, semées, fauchées). */
  fait?: number;
  /** Mauvaises herbes, 0..1. */
  herbes?: number;
  /** 0..1 : part des cases déjà désherbées, dans l'ordre du travail. */
  desherbe?: number;
  /** 0..1 : part du semis mangée par les oiseaux : grains picorés, puis pieds qui manquent. */
  pille?: number;
  /** 0..1 : manque d'eau. Le feuillage jaunit et s'affaisse, la terre pâlit et se fend. Sans effet sur une friche. */
  soif?: number;
  /** 0..1 : part des cases arrosées, dans l'ordre du travail : terre sombre, plantes qui se redressent. */
  arrose?: number;
  /** D'où vient une friche ; absent : une vieille jachère. */
  friche?: Friche;
}
/**
 * `neuf` : champ qu'on vient de tracer, encore en pré ; `moisson` : chaumes ; `gel` : plants noircis ; `perdue` : récolte pourrie sur
 * pied. `age` 0..1 : 0 le jour même, 1 quand l'herbe a tout repris.
 */
export interface Friche {
  de: 'neuf' | 'moisson' | 'gel' | 'perdue';
  age: number;
}

interface Fiche {
  /** Écart entre deux rangs (m), et hauteur à maturité. */
  rang: number;
  haut: number;
  /** Feuillage jeune, puis mûr ; épi ou fleur. */
  jeune: string;
  mur: string;
  tete: string;
  forme: 'epi' | 'barbe' | 'grappe' | 'fleur' | 'palme' | FormePotager;
  /** Taille des tiges, de l'épi et de ses barbes, quand ce ne sont pas celles du blé. */
  tige?: number;
  epi?: { long: number; large: number; barbe: number };
}
/** Ce qui pousse par pieds séparés, la terre visible entre eux, et s'arrache au lieu de se faucher. */
type FormePotager = 'legume' | 'raves' | 'choux' | 'pois' | 'oignons' | 'herbes' | 'vigne';
const FICHES: Record<CultureDessinee, Fiche> = {
  ble: { rang: 0.25, haut: 1, jeune: '#6fa83c', mur: '#d9ab45', tete: '#eec762', forme: 'epi' },
  seigle: { rang: 0.25, haut: 1.4, jeune: '#6d9f86', mur: '#a3a68c', tete: '#c6cbb0', forme: 'epi', tige: 1.22, epi: { long: 0.1, large: 0.27, barbe: 0.05 } },
  orge: { rang: 0.25, haut: 0.85, jeune: '#8fb84e', mur: '#dccb86', tete: '#f6eab6', forme: 'barbe', tige: 0.95, epi: { long: 0.066, large: 0.5, barbe: 0.15 } },
  avoine: { rang: 0.25, haut: 1, jeune: '#6aa257', mur: '#c2ab78', tete: '#f3e8c8', forme: 'grappe' },
  lin: { rang: 0.2, haut: 0.7, jeune: '#6ea36a', mur: '#a9a35a', tete: '#5f86f0', forme: 'fleur' },
  chanvre: { rang: 0.36, haut: 1.7, jeune: '#4f8f3c', mur: '#6d8f3a', tete: '#a8b85a', forme: 'palme' },
  legumes: { rang: 0.5, haut: 0.35, jeune: '#6fae45', mur: '#4f9a3f', tete: '#8fc46a', forme: 'legume' },
  raves: { rang: 0.5, haut: 0.35, jeune: '#86b440', mur: '#7fa83a', tete: '#a4527c', forme: 'raves' },
  choux: { rang: 0.5, haut: 0.4, jeune: '#7fb08a', mur: '#6fa38a', tete: '#cfe0a0', forme: 'choux' },
  pois: { rang: 0.5, haut: 1.5, jeune: '#6fb04a', mur: '#8fae4a', tete: '#f6eef2', forme: 'pois' },
  oignons: { rang: 0.25, haut: 0.45, jeune: '#5f9f7a', mur: '#7fa262', tete: '#d9963f', forme: 'oignons' },
  herbes: { rang: 0.5, haut: 0.45, jeune: '#7aa860', mur: '#7aa860', tete: '#9a78c8', forme: 'herbes' },
  // Un rang par mètre ; la terre, elle, est labourée plus serré entre les ceps.
  vigne: { rang: 0.5, haut: 1.5, jeune: '#86ad3e', mur: '#6f9234', tete: '#5b3a7a', forme: 'vigne' },
};
const POTAGERS: readonly string[] = ['legume', 'raves', 'choux', 'pois', 'oignons', 'herbes', 'vigne'] satisfies FormePotager[];
const estPotager = (f: Fiche): boolean => POTAGERS.includes(f.forme);

const TERRE = '#7c5637';
/** Au-delà, la culture se dresse : elle se peint par-dessus les ombres du sol, et porte la sienne. */
const LEVE = 0.14;

/** Contour(s) d'un ensemble de cases de 1 m, coins alignés retirés. */
export function contoursCases(cases: readonly Vec[]): Vec[][] {
  const dedans = new Set(cases.map((c) => `${c.x},${c.y}`));
  const suivant = new Map<string, Vec[]>();
  const poser = (a: Vec, b: Vec): void => {
    const k = `${a.x},${a.y}`;
    suivant.set(k, [...(suivant.get(k) ?? []), b]);
  };
  for (const { x, y } of cases) {
    if (!dedans.has(`${x},${y - 1}`)) poser({ x, y }, { x: x + 1, y });
    if (!dedans.has(`${x + 1},${y}`)) poser({ x: x + 1, y }, { x: x + 1, y: y + 1 });
    if (!dedans.has(`${x},${y + 1}`)) poser({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
    if (!dedans.has(`${x - 1},${y}`)) poser({ x, y: y + 1 }, { x, y });
  }
  const res: Vec[][] = [];
  while (suivant.size) {
    const cle = suivant.keys().next().value!;
    const [x, y] = cle.split(',').map(Number) as [number, number];
    const boucle: Vec[] = [];
    let p: Vec = { x, y };
    for (;;) {
      const k = `${p.x},${p.y}`;
      const q = suivant.get(k)?.shift();
      if (!q) break;
      if (!suivant.get(k)!.length) suivant.delete(k);
      boucle.push(p);
      p = q;
    }
    res.push(boucle.filter((q, i) => {
      const a = boucle[(i - 1 + boucle.length) % boucle.length]!;
      const b = boucle[(i + 1) % boucle.length]!;
      return Math.abs((q.x - a.x) * (b.y - q.y) - (q.y - a.y) * (b.x - q.x)) > 1e-9;
    }));
  }
  return res;
}

const boiteCases = (cases: readonly Vec[]): Boite => {
  const b = boite([...cases]);
  return { x0: b.x0, y0: b.y0, x1: b.x1 + 1, y1: b.y1 + 1 };
};

/**
 * Contours d'un groupe de cases, un peu tremblés. Le tremblement ne dépend que de l'endroit : un morceau du champ a exactement les
 * bords du champ entier.
 */
function bordsDe(cases: readonly Vec[], graine: number): Vec[][] {
  const PAS = 8;
  return contoursCases(cases).map((c) => c.flatMap((a, i) => {
    const b = c[(i + 1) % c.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const [u, w] = [(b.x - a.x) / l, (b.y - a.y) / l];
    return Array.from({ length: Math.round(l * PAS) }, (_, k) => {
      const [x, y] = [a.x + (u * k) / PAS, a.y + (w * k) / PAS];
      const e = ((bruit2(x * 0.9, y * 0.9, graine) - 0.5) * 1.4 + (hacher(x, y, graine, 4) - 0.5) * 0.8) * 0.085;
      return { x: x - w * e, y: y + u * e };
    });
  }));
}

/** Brins couchés autour d'une direction, comme `brinsCouches`, mais tirés de leur place et non de leur rang. */
function brinsEpars(ctx: Ctx, points: readonly Vec[], long: number, angle: number, desordre: number, teinte: string, graine: number, ep = 0.016): void {
  ctx.save();
  ctx.lineCap = 'round';
  [assombrir(teinte, 0.42), teinte, eclaircir(teinte, 0.38)].forEach((c, k) => {
    ctx.beginPath();
    for (const p of points) {
      if (Math.floor(hacher(p.x, p.y, graine, 81) * 3) !== k) continue;
      const a = angle + (hacher(p.x, p.y, graine, 82) - 0.5) * 2 * desordre;
      const l = long * (0.6 + 0.7 * hacher(p.x, p.y, graine, 83));
      ctx.moveTo(p.x - (Math.cos(a) * l) / 2, p.y - (Math.sin(a) * l) / 2);
      ctx.lineTo(p.x + (Math.cos(a) * l) / 2, p.y + (Math.sin(a) * l) / 2);
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke();
  });
  ctx.restore();
}

const decouper = (ctx: Ctx, formes: readonly (readonly Vec[])[], f: () => void): void => {
  if (!formes.length) return;
  ctx.save();
  ctx.beginPath();
  for (const c of formes) ajouter(ctx, c);
  ctx.clip('evenodd');
  f();
  ctx.restore();
};

/** Sillons : creux sombre, crête éclairée, mottes. `net` 1 = fraîchement labouré, 0 = tassé par la pluie. */
function labour(ctx: Ctx, cases: readonly Vec[], formes: readonly Vec[][], rang: number, net: number, graine: number): void {
  for (const f of formes) terreBattue(ctx, f, { graine, teinte: varierDe(TERRE, hacher(graine, 1), 0.5, 0.06), usure: 0.1 });
  const b = boiteCases(cases);
  decouper(ctx, formes, () => {
    const lignes = (dy: number, couleur: string, ep: number): void => {
      ctx.beginPath();
      for (let j = Math.floor(b.y0 / rang) - 1; j * rang < b.y1 + rang; j++) {
        for (let x = b.x0 - 0.5; x <= b.x1 + 0.5; x += 0.5) {
          const y = (j + 0.5) * rang + dy + (bruit2(x * 0.7, j * 1.7, graine) - 0.5) * 0.07;
          if (x === b.x0 - 0.5) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = couleur;
      ctx.lineWidth = ep;
      ctx.stroke();
    };
    lignes(rang * 0.5, alpha('#3b2418', 0.3 + 0.38 * net), rang * 0.36);
    lignes(rang * 0.42, alpha('#2d1a16', 0.25 + 0.3 * net), rang * 0.13);
    lignes(-rang * 0.08, alpha(eclaircir(TERRE, 0.5), 0.18 + 0.3 * net), rang * 0.22);
    if (net > 0.3 && echelleCtx(ctx) > 20) {
      // Mottes retournées par le fer.
      ctx.beginPath();
      for (const c of cases) for (let i = 0; i < 13; i++) {
        const [x, y] = [c.x + hacher(c.x, c.y, i, graine + 4), c.y + hacher(c.x, c.y, i, graine + 5)];
        const r = 0.018 + 0.03 * hacher(x, y);
        ctx.moveTo(x + r, y);
        ctx.ellipse(x, y, r, r * 0.7, x, 0, 7);
      }
      ctx.fillStyle = alpha(eclaircir(TERRE, 0.28), 0.8 * net);
      ctx.fill();
      ctx.strokeStyle = alpha('#2d1a16', 0.5 * net);
      ctx.lineWidth = 0.012;
      ctx.stroke();
    }
  });
}

interface Lots {
  tiges: [Path2D, Path2D, Path2D];
  tetes: [Path2D, Path2D];
  detail: Path2D;
}

/** Ce pied-là a-t-il été mangé ? Par taches d'un mètre ou deux, là où la bande s'est posée. */
const estPille = (x: number, y: number, pille: number, graine: number): boolean => (bruit2(x * 0.8, y * 0.8, graine + 51) - 0.5) * 1.5 + 0.5 + (hacher(x, y, 53) - 0.5) * 0.24 < pille;

/** Trous de bec, terre grattée et pattes d'oiseaux, dans les taches pillées. */
function picorage(ctx: Ctx, cases: readonly Vec[], pille: number, graine: number): void {
  const points = cases.flatMap((c) => Array.from({ length: 22 }, (_, i) => ({ x: c.x + hacher(c.x, c.y, i, graine + 54), y: c.y + hacher(c.x, c.y, i, graine + 55), i }))).filter((p) => estPille(p.x, p.y, pille, graine));
  const ronds = (garder: (i: number) => boolean, r: number, dx: number, c: string): void => {
    ctx.beginPath();
    for (const p of points) if (garder(p.i)) {
      const q = r * (0.7 + 0.6 * hacher(p.x, p.i));
      ctx.moveTo(p.x + dx + q, p.y + dx);
      ctx.ellipse(p.x + dx, p.y + dx, q, q * 0.72, p.i, 0, 7);
    }
    ctx.fillStyle = c;
    ctx.fill();
  };
  ronds((i) => i % 2 === 0, 0.052, 0.016, alpha('#dcb482', 0.75));
  ronds((i) => i % 2 === 0, 0.044, 0, '#38231a');
  ctx.beginPath();
  for (const p of points) if (p.i % 5 === 1) {
    const a = hacher(p.x, p.y, 56) * 6.283;
    for (const d of [-0.55, 0, 0.55, Math.PI]) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a + d) * (d > 3 ? 0.035 : 0.065), p.y + Math.sin(a + d) * (d > 3 ? 0.035 : 0.065));
    }
  }
  ctx.strokeStyle = alpha('#3f281c', 0.8);
  ctx.lineWidth = 0.014;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Une case plantée : ses pieds s'ajoutent aux chemins communs du champ. `t` 0..1 : de la levée à la maturité. */
function planterCase(lots: Lots, c: Vec, f: Fiche, t: number, mur: number, graine: number, pille = 0, mou = 0): void {
  const nx = f.forme === 'palme' ? 4 : 7 + Math.round(t);
  const rangs = Math.round(1 / f.rang);
  const taille = (0.045 + (f.forme === 'palme' ? 0.24 : 0.2 * (f.tige ?? 1)) * Math.min(1, t * 1.25)) * (1 - 0.22 * mou);
  for (let r = 0; r < rangs; r++) {
    for (let i = 0; i < nx; i++) {
      const g = hacher(c.x * 9 + i, c.y * 9 + r, graine);
      const h = hacher(c.x * 9 + i, c.y * 9 + r, graine, 2);
      // Reculé d'autant que le vent le couche : le bord du champ reste plein.
      const x = c.x + (i + 0.2 + 0.6 * g) / nx - 0.09 * t;
      const y = c.y + (r + 0.32 + 0.36 * h * (0.4 + t)) / rangs;
      if (pille && estPille(x, y, pille, graine)) continue;
      // Le vent couche tout un carré dans le même sens.
      const couche = part(0.3, 0.8, t);
      const vent = -1.57 * (1 - couche) + couche * (-0.55 + (bruit2(c.x * 0.45 + i * 0.07, c.y * 0.45, 8) - 0.5) * 1.6) + (mou ? (h - 0.5) * 2.4 * mou : 0); // assoiffées, elles versent chacune de son côté
      const n = t < 0.18 ? 3 : t < 0.35 ? 4 : 5 - Math.round(t);
      const lot = lots.tiges[Math.floor(h * 3) as 0 | 1 | 2]!;
      for (let k = 0; k < n; k++) {
        const a = vent + (k - (n - 1) / 2) * (0.72 - 0.22 * t) + (g - 0.5) * 0.5;
        const l = taille * (0.7 + 0.5 * hacher(i, r, k, g * 9));
        lot.moveTo(x, y);
        lot.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 - 0.01, x + Math.cos(a + 0.25) * l, y + Math.sin(a + 0.25) * l);
      }
      if (f.forme === 'palme') {
        // Feuilles de chanvre : doigts étalés en étoile, plusieurs étages.
        for (let k = 0; k < 7; k++) {
          const a = g * 6 + (k / 7) * 6.283;
          const l = taille * (0.5 + 0.35 * hacher(i, r, k, 3));
          lots.tiges[(k % 3) as 0 | 1 | 2]!.moveTo(x, y);
          lots.tiges[(k % 3) as 0 | 1 | 2]!.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        }
      }
      const s = part(0.55, 0.85, t);
      if (s <= 0 || (f.forme === 'fleur' && g > 0.72) || (f.forme === 'grappe' && g > 0.8) || (f.forme === 'palme' && g > 0.6)) continue;
      const a = vent + (h - 0.5) * 0.6;
      const [ex, ey] = [x + Math.cos(a) * taille * 0.95, y + Math.sin(a) * taille * 0.95];
      const tete = lots.tetes[h < 0.5 ? 0 : 1]!;
      if (f.forme === 'fleur') {
        // Une fleur sur cinq tarde encore quand les capsules sont mûres.
        const fane = hacher(g, h, 6) < mur * 0.85;
        const q = (fane ? 0.026 : 0.058) * s;
        const tete = lots.tetes[fane ? 1 : 0];
        tete.moveTo(ex + q, ey);
        tete.arc(ex, ey, q, 0, 7);
        continue;
      }
      if (f.forme === 'grappe') {
        // Panicule lâche : des grains qui pendent, chacun au bout de son fil.
        for (let k = 0; k < 4; k++) {
          const b = a + (k - 1.5) * 0.78 + (hacher(i, r, k, 5) - 0.5) * 0.4;
          const d = (0.05 + 0.055 * hacher(i, r, k, 6)) * s;
          const [u, w] = [ex + Math.cos(b) * d, ey + Math.sin(b) * d];
          lots.detail.moveTo(ex, ey);
          lots.detail.lineTo(u, w);
          tete.moveTo(u, w);
          tete.lineTo(u + Math.cos(b) * 0.026 * s, w + Math.sin(b) * 0.026 * s);
        }
        continue;
      }
      const L = (f.forme === 'palme' ? 0.05 : (f.epi?.long ?? 0.075)) * s;
      tete.moveTo(ex + Math.cos(a) * L, ey + Math.sin(a) * L);
      tete.ellipse(ex, ey, L, L * (f.epi?.large ?? 0.4), a, 0, 6.2832);
      if (f.forme === 'epi' || f.forme === 'barbe') {
        const long = f.epi?.barbe ?? 0.03;
        for (const d of f.forme === 'barbe' ? [-0.42, -0.15, 0.15, 0.42] : [-0.25, 0.25]) {
          lots.detail.moveTo(ex + Math.cos(a) * L * 0.6, ey + Math.sin(a) * L * 0.6);
          lots.detail.lineTo(ex + Math.cos(a + d) * (L + long * s), ey + Math.sin(a + d) * (L + long * s));
        }
      }
    }
  }
}

function moissonVerte(ctx: Ctx, cases: readonly Vec[], f: Fiche, t: number, mur: number, graine: number, teinter: (c: string) => string, pille = 0, mou = 0): void {
  const lots: Lots = { tiges: [new Path2D(), new Path2D(), new Path2D()], tetes: [new Path2D(), new Path2D()], detail: new Path2D() };
  for (const c of cases) planterCase(lots, c, f, t, mur, graine, pille, mou);
  const base = teinter(melanger(f.jeune, f.mur, mur));
  const dense = part(0.1, 0.6, t) * (1 - 0.6 * mou * (1 - mur));
  ctx.save();
  ctx.lineCap = 'round';
  // La masse d'abord : à maturité on ne voit plus la terre.
  if (dense > 0) {
    ctx.fillStyle = alpha(assombrir(base, 0.2 + 0.08 * mur), 0.88 * dense);
    ctx.beginPath();
    for (const c of cases) {
      if (!pille) ctx.rect(c.x - 0.01, c.y - 0.01, 1.02, 1.02);
      // Là où l'on a mangé les pieds, on revoit la terre.
      else for (let k = 0; k < 16; k++) {
        const [x, y] = [c.x + (k % 4) / 4, c.y + (k >> 2) / 4];
        if (!estPille(x + 0.125, y + 0.125, pille, graine)) ctx.rect(x - 0.005, y - 0.005, 0.26, 0.26);
      }
    }
    ctx.fill();
  }
  const ep = 0.017 + 0.014 * t;
  ctx.strokeStyle = alpha(assombrir(base, 0.62), 0.42);
  ctx.lineWidth = ep + 0.016;
  for (const p of lots.tiges) ctx.stroke(p);
  [assombrir(base, 0.22), base, eclaircir(base, 0.26)].forEach((c, k) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke(lots.tiges[k]!);
  });
  const fleur = f.forme === 'fleur';
  const tete = fleur ? f.tete : teinter(melanger(eclaircir(f.jeune, 0.3), f.tete, mur));
  ctx.strokeStyle = alpha(eclaircir(tete, 0.35), 0.85);
  ctx.lineWidth = f.forme === 'barbe' ? 0.011 : 0.009;
  ctx.stroke(lots.detail);
  ctx.strokeStyle = alpha(assombrir(tete, 0.62), 0.8);
  // Les grains d'avoine sont de simples traits à bouts ronds : cent ellipses au mètre carré coûteraient cinq fois le blé.
  const grains = f.forme === 'grappe';
  ctx.lineWidth = grains ? 0.04 : 0.022;
  for (const p of lots.tetes) ctx.stroke(p);
  [assombrir(tete, 0.08), fleur && mur > 0.02 ? '#b08a48' : eclaircir(tete, 0.24)].forEach((c, k) => {
    if (grains) {
      ctx.strokeStyle = c;
      ctx.lineWidth = 0.022;
      return ctx.stroke(lots.tetes[k]!);
    }
    ctx.fillStyle = c;
    ctx.fill(lots.tetes[k]!);
  });
  ctx.restore();
}

/** Légumes : un rang de choux, un rang de fanes, un rang de poireaux, un rang de pois, et l'on recommence. */
function legumes(ctx: Ctx, cases: readonly Vec[], t: number, graine: number, teinter: (c: string) => string, pille = 0, mou = 0): void {
  const L = versLumiere(ctx);
  const k = (0.18 + 0.82 * t) * (1 - 0.24 * mou);
  const feuille = (x: number, y: number, a: number, l: number, w: number): void => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + c * l * 0.55 - s * w, y + s * l * 0.55 + c * w, x + c * l, y + s * l);
    ctx.quadraticCurveTo(x + c * l * 0.55 + s * w, y + s * l * 0.55 - c * w, x, y);
  };
  const plants = cases.flatMap((c) => [0, 1].flatMap((r) => {
    const sorte = (((Math.round(c.y) * 2 + r) % 4) + 4) % 4;
    const n = sorte === 0 ? 2 : 4;
    return Array.from({ length: n }, (_, i) => ({ sorte, x: c.x + (i + 0.5 + (hacher(c.x, c.y, i, r + 3) - 0.5) * 0.24) / n, y: c.y + (r + 0.5) * 0.5 + (hacher(c.x, c.y, i, r + 5) - 0.5) * 0.05, g: hacher(c.x, c.y, i, r) }));
  })).filter((p) => !pille || !estPille(p.x, p.y, pille, graine));
  const teintes = ['#7fae72', '#4f9638', '#6b9f8e', '#5fa344'].map(teinter);
  ctx.save();
  ctx.lineJoin = 'round';
  for (let sorte = 0; sorte < 4; sorte++) {
    const lot = plants.filter((p) => p.sorte === sorte);
    const passer = (couleur: string, garder: (a: number) => boolean, contour = false, echelle = 1): void => {
      ctx.beginPath();
      for (const p of lot) {
        const n = [8, 9, 6, 7][sorte]!;
        const l = [0.21, 0.15, 0.2, 0.14][sorte]! * k * echelle * (0.85 + 0.3 * p.g);
        for (let i = 0; i < n; i++) {
          const a = p.g * 6 + (i / n) * 6.283 + (sorte === 2 ? 0.5 * Math.sin(i * 2) : 0);
          if (garder(a)) feuille(p.x, p.y, a, l, l * [0.42, 0.13, 0.15, 0.34][sorte]!);
        }
      }
      if (contour) {
        ctx.strokeStyle = couleur;
        ctx.lineWidth = 0.028;
        ctx.stroke();
      } else {
        ctx.fillStyle = couleur;
        ctx.fill();
      }
    };
    const c = teintes[sorte]!;
    const jour = (a: number): number => Math.cos(a) * L.x + Math.sin(a) * L.y;
    passer(alpha(assombrir(c, 0.72), 0.9), () => true, true);
    passer(assombrir(c, 0.24), () => true);
    passer(c, (a) => jour(a) > -0.4);
    passer(eclaircir(c, 0.24), (a) => jour(a) > 0.35);
    if (sorte === 0 && t > 0.35) {
      passer(eclaircir(c, 0.3), () => true, false, 0.62);
      ctx.beginPath();
      for (const p of lot) {
        const r = 0.062 * part(0.3, 0.9, t);
        ctx.moveTo(p.x + r, p.y);
        ctx.arc(p.x, p.y, r, 0, 7);
      }
      ctx.fillStyle = eclaircir(c, 0.52);
      ctx.fill();
      ctx.strokeStyle = alpha(assombrir(c, 0.6), 0.8);
      ctx.lineWidth = 0.014;
      ctx.stroke();
    }
    if ((sorte === 1 || sorte === 3) && t > 0.6) {
      ctx.beginPath();
      for (const p of lot) {
        const r = (sorte === 1 ? 0.034 : 0.02) * part(0.6, 1, t);
        for (let i = 0; i < (sorte === 1 ? 1 : 3); i++) {
          const [x, y] = sorte === 1 ? [p.x, p.y] : [p.x + Math.cos(i * 2.1 + p.g * 6) * 0.07, p.y + Math.sin(i * 2.1 + p.g * 6) * 0.06];
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, 7);
        }
      }
      ctx.fillStyle = sorte === 1 ? '#e58135' : '#f4eedd';
      ctx.fill();
      ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
      ctx.lineWidth = 0.012;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Un pied du potager : sa place, son rang, et de quoi varier. */
interface Pied {
  x: number;
  y: number;
  r: number;
  g: number;
  h: number;
}
/** Feuilles en rosette : combien, leur longueur, et leur largeur (part de la longueur). */
interface Rosette {
  n: number;
  l: number;
  w: number;
}
const piedsDe = (cases: readonly Vec[], rangs: number, n: number, graine: number, pille: number, desordre = 0.24): Pied[] =>
  cases.flatMap((c) => Array.from({ length: rangs * n }, (_, k) => {
    const [r, i] = [Math.floor(k / n), k % n];
    const [g, h] = [hacher(c.x, c.y, k, graine + 31), hacher(c.x, c.y, k, graine + 32)];
    return { x: c.x + (i + 0.5 + (g - 0.5) * desordre) / n, y: c.y + (r + 0.5 + (h - 0.5) * desordre * 0.6) / rangs, r: Math.round(c.y) * rangs + r, g, h };
  })).filter((p) => !pille || !estPille(p.x, p.y, pille, graine));

/** Un chemin commun à tous les pieds, puis son contour et son fond. */
function semer(ctx: Ctx, pieds: readonly Pied[], tracerUn: (p: Pied) => void, fond: string | null, trait: string | null, ep = 0.014): void {
  if (!pieds.length) return;
  ctx.beginPath();
  for (const p of pieds) tracerUn(p);
  if (trait) {
    ctx.strokeStyle = trait;
    ctx.lineWidth = ep;
    ctx.stroke();
  }
  if (fond) {
    ctx.fillStyle = fond;
    ctx.fill();
  }
}
const disque = (ctx: Ctx, x: number, y: number, r: number): void => {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, 7);
};
/** Quatre passes : cerne, ombre, ton, lumière. */
function rosettes(ctx: Ctx, pieds: readonly Pied[], o: Rosette, c: string): void {
  const L = versLumiere(ctx);
  const passe = (garder: (jour: number) => boolean) => (p: Pied): void => {
    for (let i = 0; i < o.n; i++) {
      const a = p.g * 6.283 + (i / o.n) * 6.283;
      const [u, w] = [Math.cos(a), Math.sin(a)];
      if (!garder(u * L.x + w * L.y)) continue;
      const l = o.l * (0.82 + 0.36 * hacher(p.g, i));
      const e = l * o.w;
      ctx.moveTo(p.x, p.y);
      ctx.bezierCurveTo(p.x + u * l * 0.4 - w * e, p.y + w * l * 0.4 + u * e, p.x + u * l * 0.95 - w * e * 0.8, p.y + w * l * 0.95 + u * e * 0.8, p.x + u * l, p.y + w * l);
      ctx.bezierCurveTo(p.x + u * l * 0.95 + w * e * 0.8, p.y + w * l * 0.95 - u * e * 0.8, p.x + u * l * 0.4 + w * e, p.y + w * l * 0.4 - u * e, p.x, p.y);
    }
  };
  semer(ctx, pieds, passe(() => true), assombrir(c, 0.24), alpha(assombrir(c, 0.72), 0.9), 0.028);
  semer(ctx, pieds, passe((j) => j > -0.4), c, null);
  semer(ctx, pieds, passe((j) => j > 0.35), eclaircir(c, 0.24), null);
}
/** Combien de feuilles il lui faut pour que l'on ne voie plus que des ceps nus. */
const FEUILLAISON = 0.03;
/**
 * La vigne : des ceps noueux palissés sur deux fils, un rang par mètre, et l'herbe rase entre eux. `t` 0 : nue, taillée ; puis les feuilles gagnent le rang.
 * `grappes` 0..1 : vertes d'abord, violettes une fois mûres.
 */
function rangsDeVigne(ctx: Ctx, cases: readonly Vec[], f: Fiche, t: number, grappes: number, graine: number, teinter: (c: string) => string, vif: (c: string) => string, pille = 0, mou = 0): void {
  const bois = vif('#7d5a3c');
  const pieds = piedsDe(cases, 1, 2, graine, 0, 0.12);
  const feuilles = part(FEUILLAISON, 0.45, t);
  // Nus, les ceps sont tout ce que l'on voit : plus épais et plus clairs, sur leur ombre.
  const nu = 1 - feuilles;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (nu > 0) semer(ctx, cases.map((c) => ({ x: c.x, y: c.y + 0.5, r: 0, g: 0, h: 0 })), (p) => ctx.rect(p.x, p.y - 0.02, 1.002, 0.2), alpha(PALETTE.encre, 0.22 * nu), null);
  // Piquets, et les deux fils où l'on attache les sarments.
  const fils = cases.flatMap((c) => [-0.1, 0.1].map((d) => ({ x: c.x, y: c.y + 0.5 + d, r: 0, g: 0, h: 0 })));
  traits(ctx, fils, (p) => { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 1, p.y); }, '#b9a98c', 0.014, 0.018);
  // Le cep, tordu, et ses deux bras le long du fil.
  traits(ctx, pieds, (p) => {
    for (const s of [-1, 1]) {
      const l = 0.2 + 0.05 * hacher(p.g, s);
      ctx.moveTo(p.x, p.y + 0.02);
      ctx.bezierCurveTo(p.x + s * l * 0.3, p.y + 0.07 * (p.g - 0.5) - 0.05, p.x + s * l * 0.6, p.y + 0.09 * (p.h - 0.5) + 0.04, p.x + s * l, p.y + 0.05 * (p.g - 0.5));
    }
  }, eclaircir(bois, 0.22 * nu), 0.05 + 0.035 * nu, 0.026 + 0.012 * nu);
  semer(ctx, pieds, (p) => disque(ctx, p.x, p.y, 0.052 + 0.045 * nu), assombrir(bois, 0.12), alpha(PALETTE.encre, 0.8), 0.024);
  semer(ctx, pieds, (p) => disque(ctx, p.x - 0.014, p.y - 0.016, 0.02), eclaircir(bois, 0.35), null);
  if (feuilles > 0) {
    const vert = teinter(melanger(f.jeune, f.mur, t));
    const large = (0.1 + 0.13 * feuilles) * (1 - 0.2 * mou);
    // Une haie de feuilles : une masse sombre, puis trois étages de feuilles larges qui montent vers la lumière.
    const touffes = piedsDe(cases, 1, 5, graine + 3, 0, 0.5);
    if (feuilles > 0.45) semer(ctx, touffes, (p) => ctx.rect(p.x - 0.12, p.y - large * 0.8, 0.24, large * 1.6), alpha(assombrir(vert, 0.45), 0.8 * part(0.45, 1, feuilles)), null);
    const bords = touffes.flatMap((p) => [-1, 1].map((c) => ({ ...p, x: p.x + c * 0.045, y: p.y + c * large * 0.62, g: (p.g + 0.41 * (c + 1)) % 1 })));
    const o: Rosette = { n: 5, l: 0.07 + 0.085 * feuilles, w: 0.62 * (1 - 0.35 * mou) };
    rosettes(ctx, bords, o, vert);
    if (grappes > 0) {
      // Une grappe à chaque bord de la haie : elles pendent, et se voient d'en haut.
      const mures = bords.filter((p) => p.h < 0.62 && (!pille || !estPille(p.x, p.y, pille, graine))).map((p) => ({ ...p, y: p.y + Math.sign(p.y - (Math.floor(p.y) + 0.5)) * 0.055 }));
      const r = 0.018 + 0.012 * grappes;
      const c = melanger('#a9bf5a', f.tete, part(0.55, 1, grappes));
      const grains = (dx: number, dy: number, q: number) => (p: Pied): void => {
        const s = Math.sign(p.y - (Math.floor(p.y) + 0.5)) || 1;
        for (const [u, w] of [[-1.5, 0], [0, 0], [1.5, 0], [-0.8, 1.35], [0.8, 1.35], [0, 2.6]] as const) disque(ctx, p.x + u * r + dx, p.y + s * w * r + dy, q);
      };
      semer(ctx, mures, grains(0, 0, r), vif(c), alpha(PALETTE.encre, 0.8), 0.022);
      semer(ctx, mures, grains(-r * 0.3, -r * 0.35, r * 0.34), vif(eclaircir(c, 0.55)), null);
    }
    rosettes(ctx, touffes.map((p) => ({ ...p, g: (p.g * 7) % 1 })), { ...o, l: o.l * 0.92 }, eclaircir(vert, 0.12));
  }
  // Un piquet tous les deux mètres, par-dessus tout.
  semer(ctx, cases.filter((c) => (Math.round(c.x) + 2 * Math.round(c.y)) % 2 === 0).map((c) => ({ x: c.x + 0.02, y: c.y + 0.5, r: 0, g: 0, h: 0 })), (p) => ctx.rect(p.x - 0.042, p.y - 0.042, 0.084, 0.084), vif('#b98f5c'), PALETTE.encre, 0.03);
  ctx.restore();
}
/** Traits partant du pied (tiges, nervures, brins) : cernés, puis clairs. */
function traits(ctx: Ctx, pieds: readonly Pied[], un: (p: Pied) => void, c: string, ep: number, cerne = 0.018): void {
  if (cerne) semer(ctx, pieds, un, null, alpha(assombrir(c, 0.68), 0.75), ep + cerne);
  semer(ctx, pieds, un, null, c, ep);
}

/**
 * Le potager, une culture à la fois. `t` 0..1 : de la levée à la maturité. `teinter` : la saison et la soif ; `vif` : pour fleurs,
 * racines et bois, que seule la mort de la plante éteint. `mou` 0..1 : feuilles affaissées.
 */
function potager(ctx: Ctx, cases: readonly Vec[], f: Fiche, t: number, graine: number, teinter: (c: string) => string, vif: (c: string) => string, pille = 0, mou = 0): void {
  if (f.forme === 'vigne') return rangsDeVigne(ctx, cases, f, t, part(0.55, 1, t), graine, teinter, vif, pille, mou);
  if (f.forme === 'legume') return legumes(ctx, cases, t, graine, teinter, pille, mou);
  const k = (0.2 + 0.8 * t) * (1 - 0.24 * mou);
  const mince = 1 - 0.4 * mou;
  const vert = teinter(melanger(f.jeune, f.mur, t));
  const encre = alpha(PALETTE.encre, 0.75);
  /** Autour du pied, `n` directions régulières. */
  const autour = (n: number, un: (p: Pied, a: number, i: number) => void) => (p: Pied): void => { for (let i = 0; i < n; i++) un(p, p.g * 6.283 + (i / n) * 6.283, i); };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (f.forme === 'raves') {
    const pieds = piedsDe(cases, 2, 4, graine, pille);
    rosettes(ctx, pieds, { n: 7, l: 0.2 * k, w: 0.24 * mince }, vert);
    // Côtes pâles, puis le collet violet qui sort de terre.
    traits(ctx, pieds, autour(7, (p, a) => { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(a) * 0.12 * k, p.y + Math.sin(a) * 0.12 * k); }), eclaircir(vert, 0.5), 0.01, 0);
    const s = part(0.4, 0.95, t);
    if (s > 0) {
      const R = (p: Pied): number => (0.03 + 0.05 * s) * (0.85 + 0.3 * p.h);
      semer(ctx, pieds, (p) => disque(ctx, p.x, p.y, R(p)), vif('#f1e4d4'), encre, 0.024);
      semer(ctx, pieds, (p) => disque(ctx, p.x - 0.004, p.y - 0.004, R(p) * 0.86), vif('#ad4f84'), null);
      semer(ctx, pieds, (p) => disque(ctx, p.x - R(p) * 0.35, p.y - R(p) * 0.4, R(p) * 0.22), alpha(vif('#f0c4d8'), 0.85), null);
      semer(ctx, pieds, (p) => disque(ctx, p.x, p.y, R(p) * 0.3), eclaircir(vert, 0.12), alpha(assombrir(vert, 0.6), 0.8), 0.012);
    }
  } else if (f.forme === 'choux') {
    const pieds = piedsDe(cases, 2, 2, graine, pille, 0.16);
    rosettes(ctx, pieds, { n: 8, l: 0.27 * k, w: 0.46 * mince }, vert);
    traits(ctx, pieds, autour(8, (p, a) => { ctx.moveTo(p.x + Math.cos(a) * 0.08 * k, p.y + Math.sin(a) * 0.08 * k); ctx.lineTo(p.x + Math.cos(a) * 0.21 * k, p.y + Math.sin(a) * 0.21 * k); }), eclaircir(vert, 0.45), 0.012, 0);
    const s = part(0.3, 1, t);
    if (s > 0) {
      const pomme = teinter(melanger(melanger(f.jeune, f.mur, t), f.tete, 0.45 + 0.5 * s));
      const R = (p: Pied): number => (0.05 + 0.095 * s) * (0.9 + 0.2 * p.h) * (1 - 0.15 * mou);
      semer(ctx, pieds, (p) => disque(ctx, p.x, p.y, R(p)), assombrir(pomme, 0.14), alpha(assombrir(vert, 0.75), 0.9), 0.03);
      semer(ctx, pieds, (p) => disque(ctx, p.x - R(p) * 0.12, p.y - R(p) * 0.15, R(p) * 0.8), pomme, null);
      semer(ctx, pieds, (p) => disque(ctx, p.x - R(p) * 0.3, p.y - R(p) * 0.36, R(p) * 0.36), eclaircir(pomme, 0.4), null);
      // Feuilles serrées l'une sur l'autre.
      semer(ctx, pieds, autour(3, (p, a) => {
        const q = (d: number, l: number): [number, number] => [p.x + Math.cos(a + d) * R(p) * l, p.y + Math.sin(a + d) * R(p) * l];
        ctx.moveTo(...q(0, 0.95));
        ctx.quadraticCurveTo(...q(0.9, 0.65), ...q(2.2, 0.3));
      }), null, alpha(assombrir(pomme, 0.5), 0.75), 0.013);
    }
  } else if (f.forme === 'oignons') {
    // Trois rangs d'oignons, un rang de poireaux.
    const tous = piedsDe(cases, 4, 6, graine, pille, 0.2);
    const [oignons, poireaux] = [tous.filter((p) => p.r & 3), tous.filter((p) => !(p.r & 3))];
    const verse = Math.max(part(0.8, 1, t), mou * 0.8);
    const s = part(0.5, 1, t);
    if (s > 0) {
      semer(ctx, oignons, (p) => disque(ctx, p.x, p.y, 0.02 + 0.03 * s), vif(f.tete), encre, 0.02);
      semer(ctx, oignons, (p) => disque(ctx, p.x - 0.012, p.y - 0.014, 0.014 * s), vif('#f6d79a'), null);
    }
    // Tiges creuses et fines, presque droites ; elles se couchent quand l'oignon est mûr.
    traits(ctx, oignons, (p) => {
      for (let i = 0; i < 4; i++) {
        const a = -1.57 + (i - 1.5) * (0.62 - 0.2 * verse) + (p.g - 0.5) * 0.4 + verse * 1.1;
        const q = 0.2 * k * (0.75 + 0.45 * hacher(p.g, i));
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + Math.cos(a) * q * 0.55, p.y + Math.sin(a) * q * 0.55, p.x + Math.cos(a + 0.28) * q, p.y + Math.sin(a + 0.28) * q);
      }
    }, melanger(vert, vif('#c9b45c'), 0.35 * part(0.8, 1, t)), 0.016, 0.02);
    rosettes(ctx, poireaux, { n: 5, l: 0.2 * k, w: 0.13 * mince }, teinter('#5f9696'));
    if (s > 0) semer(ctx, poireaux, (p) => disque(ctx, p.x, p.y, 0.016 + 0.018 * s), vif('#f1f0dc'), encre, 0.016);
  } else if (f.forme === 'pois') {
    // Un rang par mètre, sur ses rames : on passe entre deux.
    const bois = vif('#a37a4c');
    const pieds = piedsDe(cases, 1, 5, graine, pille, 0.3);
    const rames = piedsDe(cases, 1, 3, graine + 5, 0, 0.2);
    const large = 0.06 + 0.17 * Math.min(1, t * 1.2) * (1 - 0.2 * mou);
    const feuille = Math.min(1, t * 1.2) * (1 - 0.24 * mou);
    // La haie : un pied de chaque côté du faîte, puis un au milieu.
    const touffes = pieds.flatMap((p) => [-1, 1].map((c) => ({ ...p, x: p.x + c * 0.03, y: p.y + c * large * 0.62, g: (p.g + 0.37 * (c + 1)) % 1 })));
    if (t > 0.3) semer(ctx, pieds, (p) => ctx.rect(p.x - 0.13, p.y - large * 0.9, 0.26, large * 1.8), alpha(assombrir(vert, 0.42), 0.85 * part(0.3, 0.6, t) * (1 - 0.6 * mou)), null);
    rosettes(ctx, touffes, { n: 6, l: 0.05 + 0.11 * feuille, w: 0.4 * mince }, vert);
    traits(ctx, rames, (p) => { for (const c of [-1, 1]) { ctx.moveTo(p.x - 0.05 * c, p.y + 0.3 * c); ctx.lineTo(p.x + 0.035 * c, p.y - 0.07 * c); } }, bois, 0.024, 0.026);
    traits(ctx, cases.map((c) => ({ x: c.x, y: c.y + 0.5, r: 0, g: 0, h: 0 })), (p) => { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 1, p.y); }, eclaircir(bois, 0.15), 0.026, 0.026);
    if (t > 0.35) rosettes(ctx, pieds.map((p) => ({ ...p, x: p.x + 0.09, g: (p.g * 7) % 1 })), { n: 5, l: 0.1 * feuille, w: 0.42 * mince }, eclaircir(vert, 0.12));
    const fleur = part(0.45, 0.6, t) * (1 - 0.65 * part(0.8, 1, t)) * (1 - 0.6 * mou);
    if (fleur > 0) [vif('#fbf4f4'), vif('#d98ab4')].forEach((c, rose) => semer(ctx, touffes.filter((p) => hacher(p.g, 4) < 0.8 * fleur && +(p.h > 0.6) === rose), (p) => { for (const d of [-0.022, 0.022]) disque(ctx, p.x + d, p.y + 0.04 * (p.g - 0.5), 0.024); }, c, encre, 0.016));
    const cosses = part(0.7, 0.95, t);
    if (cosses > 0) traits(ctx, touffes.filter((p) => p.h < 0.75 * cosses || p.g < 0.3), (p) => {
      const [u, w] = [Math.cos(p.g * 3 + 0.2) * 0.05, Math.sin(p.g * 3 + 0.2) * 0.05];
      ctx.moveTo(p.x - u, p.y + 0.05 - w);
      ctx.quadraticCurveTo(p.x + 0.02, p.y + 0.09, p.x + u, p.y + 0.05 + w);
    }, vif('#cfe07a'), 0.026, 0.022);
  } else {
    // Herbes : chaque touffe a sa sorte. Lavande, sauge, persil, ciboulette, camomille.
    const tous = piedsDe(cases, 2, 3, graine, pille, 0.42).map((p) => ({ ...p, r: Math.floor(hacher(p.g, p.h, 9) * 5) }));
    const [lavande, sauge, persil, ciboulette, camomille] = [0, 1, 2, 3, 4].map((q) => tous.filter((p) => p.r === q)) as [Pied[], Pied[], Pied[], Pied[], Pied[]];
    const s = part(0.45, 0.8, t) * (1 - 0.3 * mou);
    const bouts = (n: number, l: number, un: (x: number, y: number, a: number) => void): ((p: Pied) => void) => autour(n, (p, a, i) => { const q = l * k * (0.75 + 0.5 * hacher(p.g, i)); un(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q, a); });
    const eventail = (n: number, l: number): ((p: Pied) => void) => autour(n, (p, a, i) => { const q = l * k * (0.75 + 0.5 * hacher(p.g, i)); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); });
    const ronds = (r: number) => (x: number, y: number): void => disque(ctx, x, y, r);
    traits(ctx, lavande, eventail(13, 0.16), teinter('#8fa58a'), 0.016);
    rosettes(ctx, sauge, { n: 9, l: 0.17 * k, w: 0.3 * mince }, teinter('#9fb59a'));
    rosettes(ctx, sauge, { n: 6, l: 0.09 * k, w: 0.4 * mince }, teinter('#b7c8ae'));
    const frise = teinter('#4f9a34');
    semer(ctx, persil, bouts(9, 0.12, ronds(0.045 * k)), frise, alpha(assombrir(frise, 0.7), 0.9), 0.026);
    semer(ctx, persil, bouts(9, 0.07, ronds(0.032 * k)), eclaircir(frise, 0.28), null);
    traits(ctx, ciboulette, eventail(16, 0.16), teinter('#5fa650'), 0.013);
    traits(ctx, camomille, eventail(11, 0.13), teinter('#86ae4a'), 0.018);
    if (s > 0) {
      semer(ctx, lavande, bouts(13, 0.15, (x, y, a) => { ctx.moveTo(x + Math.cos(a) * 0.045 * s, y + Math.sin(a) * 0.045 * s); ctx.ellipse(x, y, 0.045 * s, 0.02 * s, a, 0, 6.2832); }), vif('#8f6fcb'), alpha('#3a2458', 0.8), 0.016);
      semer(ctx, ciboulette, bouts(6, 0.1, ronds(0.028 * s)), vif('#d58bc6'), alpha('#5a2450', 0.8), 0.016);
      semer(ctx, camomille, bouts(7, 0.12, ronds(0.034 * s)), vif('#fbf8ee'), encre, 0.016);
      semer(ctx, camomille, bouts(7, 0.12, ronds(0.015 * s)), vif('#f0b93a'), null);
    }
  }
  ctx.restore();
}

// ───────────── L'eau ─────────────

/** Terre assoiffée : pâle, fendue en plaques. Les fentes se tirent de leur place : elles se suivent d'une case à l'autre. */
function terreSeche(ctx: Ctx, cases: readonly Vec[], soif: number, graine: number): void {
  ctx.beginPath();
  for (const c of cases) ctx.rect(c.x, c.y, 1, 1);
  ctx.fillStyle = alpha('#cfab7c', 0.5 * soif);
  ctx.fill();
  const n = 4;
  const noeud = (i: number, j: number): [number, number] => [(i + 0.5 + (hacher(i, j, graine, 61) - 0.5) * 0.8) / n, (j + 0.5 + (hacher(i, j, graine, 62) - 0.5) * 0.8) / n];
  const fentes = (dx: number, dy: number): void => {
    ctx.beginPath();
    for (const c of cases) for (let k = 0; k < n * n; k++) {
      const [i, j] = [Math.round(c.x * n) + (k % n), Math.round(c.y * n) + Math.floor(k / n)];
      const [x, y] = noeud(i, j);
      for (const [u, w, s] of [[1, 0, 63], [0, 1, 64]] as const) {
        if (hacher(i, j, graine, s) > 0.25 + 0.65 * soif) continue;
        const [x2, y2] = noeud(i + u, j + w);
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo((x + x2) / 2 + dx + (hacher(i, j, s) - 0.5) * 0.06, (y + y2) / 2 + dy + (hacher(j, i, s) - 0.5) * 0.06);
        ctx.lineTo(x2 + dx, y2 + dy);
      }
    }
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  fentes(0.012, 0.014);
  ctx.strokeStyle = alpha('#f3dfb8', 0.6 * soif);
  ctx.lineWidth = 0.02;
  ctx.stroke();
  fentes(0, 0);
  ctx.strokeStyle = alpha('#4a2f20', 0.3 + 0.35 * soif);
  ctx.lineWidth = 0.011 + 0.008 * soif;
  ctx.stroke();
}
/** Terre qui vient d'être arrosée : sombre, avec un peu d'eau qui brille au creux des sillons. */
function terreMouillee(ctx: Ctx, cases: readonly Vec[], graine: number): void {
  decouper(ctx, bordsDe(cases, graine + 60), () => {
    ctx.beginPath();
    for (const c of cases) ctx.rect(c.x - 0.1, c.y - 0.1, 1.2, 1.2);
    ctx.fillStyle = alpha('#2b1a18', 0.55);
    ctx.fill('nonzero');
    for (const [k, c] of [[1, alpha('#5f7488', 0.75)], [0.5, alpha('#c8dbe6', 0.85)]] as const) {
      ctx.beginPath();
      for (const q of cases) for (let i = 0; i < 5; i++) {
        const [x, y, l] = [q.x + hacher(q.x, q.y, i, graine + 65), q.y + (Math.floor(hacher(q.x, q.y, i, graine + 66) * 4) + 0.98) / 4, 0.03 + 0.05 * hacher(q.x, q.y, i, graine + 67)];
        ctx.moveTo(x + l * k, y);
        ctx.ellipse(x - l * 0.2 * (1 - k), y, l * k, 0.016 * k, 0, 0, 7);
      }
      ctx.fillStyle = c;
      ctx.fill();
    }
  });
}

/** La paille que laisse chaque culture fauchée. */
const paillis = (f: Fiche): string => (f.forme === 'fleur' || f.forme === 'palme' ? '#a99a62' : f === FICHES.ble ? PALETTE.paille : f.mur);

/** Chaumes : tiges coupées court, en rangs, sur une terre blonde de paille. */
function chaumes(ctx: Ctx, cases: readonly Vec[], f: Fiche, graine: number, ton?: string): void {
  const teinte = ton ?? paillis(f);
  ctx.beginPath();
  for (const c of cases) ctx.rect(c.x, c.y, 1, 1);
  ctx.fillStyle = alpha(assombrir(teinte, 0.2), 0.34);
  ctx.fill();
  const rangs = Math.round(1 / f.rang);
  const tons = [assombrir(teinte, 0.45), teinte, eclaircir(teinte, 0.35)];
  tons.forEach((c, k) => {
    ctx.beginPath();
    for (const q of cases) {
      for (let r = 0; r < rangs; r++) for (let i = 0; i < 9; i++) {
        const h = hacher(q.x * 9 + i, q.y * 9 + r, graine, k);
        const x = q.x + (i + h) / 9;
        const y = q.y + (r + 0.42 + 0.2 * hacher(i, r, k, h)) / rangs;
        ctx.moveTo(x, y);
        ctx.lineTo(x + (h - 0.5) * 0.045, y - 0.05 - 0.035 * h);
      }
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = k ? 0.017 : 0.03;
    ctx.stroke();
  });
  // Brins oubliés, couchés en tous sens : chaque case a les siens.
  const brins = cases.flatMap((c) => Array.from({ length: 5 }, (_, i) => ({ x: c.x + hacher(c.x, c.y, i, graine + 6), y: c.y + hacher(c.x, c.y, i, graine + 7) })));
  brinsEpars(ctx, brins, 0.16, 0, 1.5, teinte, graine);
}

/** Herbes folles : par plaques, avec leurs fleurs. `k` 0..1. */
function herbesFolles(ctx: Ctx, cases: readonly Vec[], k: number, graine: number, teinter: (c: string) => string, fleurs: number): void {
  if (k <= 0.01) return;
  const lots = [new Path2D(), new Path2D(), new Path2D()];
  const petales: { x: number; y: number; c: number }[] = [];
  for (const c of cases) {
    for (let i = 0; i < 16; i++) {
      const [g, h] = [hacher(c.x, c.y, i, graine), hacher(c.x, c.y, i, graine + 1)];
      const [x, y] = [c.x + g, c.y + h];
      // Chaque touffe a son seuil : elles gagnent le champ par taches.
      const s = part(0, 0.3, k * 1.3 - bruit2(x * 0.9, y * 0.9, graine + 3) * 0.75 - hacher(i, g, 7) * 0.25);
      if (s <= 0.05) continue;
      const lot = lots[i % 3]!;
      for (let q = 0; q < 4; q++) {
        const a = -1.57 + (q - 1.5) * 0.75 + (h - 0.5);
        const l = (0.1 + 0.12 * hacher(i, q, g)) * s;
        lot.moveTo(x, y);
        lot.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.6, x + Math.cos(a) * l * 1.1, y + Math.sin(a) * l * 0.9);
      }
      if (fleurs > 0 && hacher(i, h, 8) < 0.16 * fleurs) petales.push({ x, y: y - 0.1 * s, c: Math.floor(hacher(i, g, 9) * 4) });
    }
  }
  const base = teinter('#6f9f3c');
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = alpha(assombrir(base, 0.65), 0.6);
  ctx.lineWidth = 0.046;
  lots.forEach((l) => ctx.stroke(l));
  [assombrir(base, 0.25), base, eclaircir(base, 0.32)].forEach((c, i) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 0.025;
    ctx.stroke(lots[i]!);
  });
  for (const [i, c] of ['#e2553f', '#f4f0e4', '#6f7fd0', '#f2cf4a'].entries()) {
    ctx.beginPath();
    for (const p of petales) if (p.c === i) {
      ctx.moveTo(p.x + 0.035, p.y);
      ctx.arc(p.x, p.y, 0.035, 0, 7);
    }
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = alpha(PALETTE.encre, 0.55);
    ctx.lineWidth = 0.012;
    ctx.stroke();
  }
  ctx.restore();
}

/** Gerbe liée, debout ou couchée. Vue de dessus : un éventail d'épis serré à la taille. */
export function gerbe(ctx: Ctx, x: number, y: number, r: number, angle: number, graine: number, teinte: string = PALETTE.paille, epis = '#efcb6a'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const f = v([-1.05, -0.36], [-0.5, -0.2], [0, -0.17], [0.5, -0.3], [1.02, -0.5], [1.14, 0], [1.02, 0.5], [0.5, 0.3], [0, 0.17], [-0.5, 0.2], [-1.05, 0.36], [-1.1, 0]).map((p) => ({ x: p.x * r, y: p.y * r }));
  ombreContact(ctx, f, 0.06, 0.45);
  remplir(ctx, f, assombrir(teinte, 0.12));
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  ctx.lineCap = 'round';
  for (const [k, c] of [[0, assombrir(teinte, 0.45)], [1, eclaircir(teinte, 0.18)], [2, eclaircir(teinte, 0.45)]] as const) {
    ctx.beginPath();
    for (let i = 0; i < 15; i++) {
      const w = (hacher(graine, i, k) - 0.5) * 1.1;
      ctx.moveTo(-r * 1.1, w * r * 0.7);
      ctx.quadraticCurveTo(0, w * r * 0.16, r * 1.12, w * r);
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = 0.014;
    ctx.stroke();
  }
  // Les épis, au bout large.
  ctx.beginPath();
  for (let i = 0; i < 22; i++) {
    const w = (hacher(graine, i, 5) - 0.5) * 0.95;
    const u = r * (0.7 + 0.36 * hacher(graine, i, 6));
    ctx.moveTo(u + 0.03, w * u);
    ctx.ellipse(u, w * u, 0.04, 0.016, w, 0, 7);
  }
  ctx.fillStyle = epis;
  ctx.fill();
  ctx.strokeStyle = alpha(PALETTE.encre, 0.6);
  ctx.lineWidth = 0.01;
  ctx.stroke();
  ctx.restore();
  bomber(ctx, f, 0.35);
  contourEncre(ctx, f, { ep: Math.min(TRAIT.moyen, r * 0.07), graine });
  const lien = v([0, -r * 0.19], [0.012, 0], [0, r * 0.19]);
  filet(ctx, lien, PALETTE.encre, 0.055);
  filet(ctx, lien, CORDE, 0.03);
  ctx.restore();
}

/** Champ entier. Les cases sont en mètres du monde, dans l'ordre où on les travaille. Pour le jeu, voir plutôt `carreauxDuChamp`. */
export function creerChamp(cases: readonly Vec[], e: EtatChamp, graine: number): ObjetScene[] {
  if (!cases.length) return [];
  const coupe = Math.round(borner(e.fait ?? 0) * cases.length);
  const passees = cases.slice(0, coupe);
  const res = peindreCases({ passees, reste: cases.slice(coupe), propres: cases.slice(0, Math.round(borner(e.desherbe ?? 0) * cases.length)), ...(e.arrose && { mouillees: cases.slice(0, Math.round(borner(e.arrose) * cases.length)) }) }, e, graine);
  const f = FICHES[e.culture];
  if (e.phase === 'moisson' && !estPotager(f)) res.push(...gerbesDuChamp(passees, f, graine));
  return res;
}

/** Cases d'un champ ou d'un morceau de champ : déjà travaillées, pas encore ; `propres` : déjà désherbées. */
interface Lotissement {
  passees: readonly Vec[];
  reste: readonly Vec[];
  propres: readonly Vec[];
  /** Arrosées depuis peu. */
  mouillees?: readonly Vec[];
}

/**
 * Le sol, puis la culture debout. Tout se tire de la place de chaque case : deux morceaux voisins se raccordent. `portee` : où ce
 * morceau porte son ombre ; au-delà, son bord n'est pas celui du champ.
 */
function peindreCases({ passees, reste, propres, mouillees = [] }: Lotissement, e: EtatChamp, graine: number, portee?: Boite): ObjetScene[] {
  const cases = [...passees, ...reste];
  const f = FICHES[e.culture];
  const legume = estPotager(f);
  const tout = bordsDe(cases, graine);
  const jeune = borner(e.croissance ?? (e.phase === 'mure' || e.phase === 'moisson' ? 1 : 0));
  // Une vigne est toujours debout, même nue ; vendangée, elle garde ses feuilles.
  const vigne = f.forme === 'vigne';
  const debout = vigne && (e.phase === 'pousse' || e.phase === 'mure') ? cases : e.phase === 'moisson' || e.phase === 'mure' ? reste : e.phase === 'pousse' && (e.croissance ?? 0) > LEVE ? cases : [];
  const vendangees = new Set(vigne && e.phase === 'mure' ? passees.map((c) => `${c.x},${c.y}`) : []);
  const murit = e.phase === 'mure' || e.phase === 'moisson' ? 1 : part(0.68, 1, jeune) * 0.9;
  const haut = f.haut * (0.12 + 0.88 * jeune);
  const nus = e.phase === 'friche' ? passees : cases;
  // Le voisinage entier sert aux bords et à l'ombre ; mais une tige ne penche que sur la case d'à côté.
  const v0 = portee && { x0: portee.x0 - 0.15, y0: portee.y0 - 0.15, x1: portee.x1 - 0.85, y1: portee.y1 - 0.85 };
  const proches = (l: readonly Vec[]): readonly Vec[] => (v0 ? l.filter((c) => c.x >= v0.x0 + 1 - 1e-6 && c.y >= v0.y0 + 1 - 1e-6 && c.x < v0.x1 - 1e-6 && c.y < v0.y1 - 1e-6) : l);
  const faites = new Set(propres.map((c) => `${c.x},${c.y}`));
  const sales = (l: readonly Vec[]): readonly Vec[] => (faites.size ? proches(l).filter((c) => !faites.has(`${c.x},${c.y}`)) : proches(l));
  const soif = e.phase === 'friche' ? 0 : borner(e.soif ?? 0);
  const trempees = new Set(e.phase === 'friche' ? [] : mouillees.map((c) => `${c.x},${c.y}`));
  const trempee = (c: Vec): boolean => trempees.has(`${c.x},${c.y}`);
  const pousserLot = (ctx: Ctx, liste: readonly Vec[], t: number, saison: (c: string) => string, mou: number): void => {
    if (!liste.length) return;
    if (vendangees.size) {
      rangsDeVigne(ctx, liste.filter((c) => vendangees.has(`${c.x},${c.y}`)), f, t, 0, graine, saison, (c) => c, 0, mou);
      liste = liste.filter((c) => !vendangees.has(`${c.x},${c.y}`));
    }
    // Une céréale mûre est déjà sèche : la soif ne s'y voit presque plus.
    const jaunir = mou * (legume ? 0.5 : 0.72 * (1 - 0.8 * murit));
    const teinter = jaunir ? (c: string): string => melanger(saison(c), '#cdb05a', jaunir) : saison;
    if (legume) potager(ctx, liste, f, t, graine, teinter, (c) => c, pille, mou);
    else moissonVerte(ctx, liste, f, t, murit, graine, teinter, pille, mou * (1 - 0.8 * murit));
  };
  const pousseDe = (liste: readonly Vec[], ctx: Ctx, t: number, teinter: (c: string) => string): void => {
    liste = proches(liste);
    if (!soif || !trempees.size) return pousserLot(ctx, liste, t, teinter, soif);
    // Arrosées, les plantes se redressent déjà un peu.
    pousserLot(ctx, liste.filter((c) => !trempee(c)), t, teinter, soif);
    pousserLot(ctx, liste.filter(trempee), t, teinter, soif * 0.35);
  };
  const pille = borner(e.pille ?? 0);
  const b = boiteCases(cases);
  const terre: ObjetScene = {
    couche: 'sol',
    dessiner(ctx, env) {
      const s = etatDe(env);
      const neige = s?.neige ?? 0;
      const teinter = (c: string): string => verdure(c, s && { ...s, a: s.a * (1 - murit) * 0.5, h: s.h * 0.6 });
      const friche = e.phase === 'friche' ? reste : [];
      if (friche.length) peindreFriche(ctx, friche, f, e.friche, graine, teinter, s ? s.p * 0.7 + s.e : 1);
      if (nus.length) labour(ctx, nus, nus.length === cases.length ? tout : bordsDe(nus, graine), f.rang, e.phase === 'bechee' || e.phase === 'friche' ? 1 : 0.7 - 0.4 * jeune, graine);
      if (soif) decouper(ctx, tout, () => terreSeche(ctx, proches(nus).filter((c) => !trempee(c)), soif, graine));
      const mouille = trempees.size ? nus.filter(trempee) : [];
      if (mouille.length) terreMouillee(ctx, mouille, graine);
      const semees = e.phase === 'bechee' ? passees : e.phase === 'pousse' && jeune < 0.1 && !vigne ? cases : [];
      if (semees.length) semence(ctx, proches(semees), f, graine, pille);
      const picorees = pille && jeune < 0.35 ? (e.phase === 'bechee' ? passees : e.phase === 'pousse' ? cases : []) : [];
      if (picorees.length) decouper(ctx, tout, () => picorage(ctx, proches(picorees), pille, graine));
      if (neige > 0.004) neigeSur(ctx, tout, neige * (debout.length ? 0.62 : 0.86), env.nuit, { graine, taille: 0.9 });
      if (neige > 0.004) decouper(ctx, tout, () => sillonsNeige(ctx, b, f.rang, neige, graine));
      decouper(ctx, tout, () => {
        const coupees = !vigne && (e.phase === 'moisson' || e.phase === 'mure') ? passees : [];
        if (coupees.length) legume ? restes(ctx, proches(coupees), f, graine, 1) : chaumes(ctx, proches(coupees), f, graine);
        if (e.phase === 'pousse' && !debout.length) {
          pousseDe(cases, ctx, Math.max(0.02, jeune), teinter);
          herbesFolles(ctx, sales(cases), (e.herbes ?? 0) * 0.85, graine + 9, teinter, 1);
        }
      });
      if (neige > 0.004 && e.phase === 'pousse' && !debout.length) neigeSur(ctx, tout, neige * 0.55, env.nuit, { graine: graine + 2, taille: 0.5 });
      // Lisière : un trait rompu, et quelques brins qui mordent sur la terre.
      ctx.beginPath();
      for (const c of tout) c.forEach((p, i) => {
        if (hacher(Math.round(p.x * 2), Math.round(p.y * 2), graine, 12) < 0.18) return;
        const q = c[(i + 1) % c.length]!;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
      });
      ctx.lineCap = 'round';
      ctx.strokeStyle = alpha(PALETTE.encre, 0.45);
      ctx.lineWidth = 0.032;
      ctx.stroke();
      if (neige < 0.95) {
        ctx.save();
        ctx.globalAlpha *= 1 - neige;
        brinsEpars(ctx, tout.flat().filter((p) => hacher(p.x, p.y, graine, 13) < 0.6), 0.17, -1.57, 0.8, teinter(melanger(PALETTE.herbe, PALETTE.herbeFoncee, 0.3)), graine, 0.026);
        ctx.restore();
      }
    },
  };
  const res: ObjetScene[] = [terre];
  if (debout.length) {
    const formes = bordsDe(debout, graine + 40);
    res.push({
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const s = etatDe(env);
        const teinter = (c: string): string => verdure(c, s && { ...s, a: s.a * (1 - murit) * 0.5, h: s.h * 0.6 });
        if (!legume) for (const c of formes) ombreContact(ctx, c, 0.1 * jeune, 0.35);
        pousseDe(debout, ctx, jeune, teinter);
        if (e.herbes) herbesFolles(ctx, sales(debout), e.herbes * 0.85, graine + 9, teinter, 1);
        if (s && s.neige > 0.004) neigeSur(ctx, formes, s.neige * (vigne ? 0.2 : 0.8 - 0.3 * jeune), env.nuit, { graine, taille: 0.5 });
      },
      dessinerOmbre(ctx, env) {
        // Seulement hors du champ : la culture ne s'assombrit pas elle-même.
        ctx.save();
        ctx.beginPath();
        const o = portee ?? { x0: b.x0 - 4, y0: b.y0 - 4, x1: b.x1 + 4, y1: b.y1 + 4 };
        ajouter(ctx, [{ x: o.x0, y: o.y0 }, { x: o.x1, y: o.y0 }, { x: o.x1, y: o.y1 }, { x: o.x0, y: o.y1 }]);
        for (const c of formes) ajouter(ctx, c.map((p) => ({ x: Math.max(o.x0, Math.min(o.x1, p.x)), y: Math.max(o.y0, Math.min(o.y1, p.y)) })));
        ctx.clip('evenodd');
        formes.forEach((c) => ombreVolume(ctx, c, haut * (vigne ? 0.4 : 0.65), env));
        ctx.restore();
      },
    });
  }
  return res;
}

/** Ce qu'on laisse des légumes arrachés : des feuilles jetées entre les rangs. `k` 1 = du jour, 0 = plus rien. */
function fanes(ctx: Ctx, cases: readonly Vec[], graine: number, k: number, teinte = '#7f9a45'): void {
  const points = cases.flatMap((c) => Array.from({ length: Math.round(9 * k) }, (_, i) => ({ x: c.x + hacher(c.x, c.y, i, graine + 21), y: c.y + hacher(c.x, c.y, i, graine + 22) })));
  brinsEpars(ctx, points, 0.15, 0.4, 1.6, assombrir(teinte, 0.62), graine, 0.066);
  brinsEpars(ctx, points, 0.13, 0.4, 1.6, teinte, graine, 0.04);
}

/** Ce qui reste d'un potager vidé : fanes de la couleur du feuillage, trognons coupés pour les choux. */
function restes(ctx: Ctx, cases: readonly Vec[], f: Fiche, graine: number, k: number): void {
  if (f.forme === 'legume') return fanes(ctx, cases, graine, k);
  fanes(ctx, cases, graine, k, melanger(f.mur, f.forme === 'pois' ? '#c9b45c' : '#8f9a45', 0.45));
  if (f.forme !== 'choux') return;
  const pieds = piedsDe(cases, 2, 2, graine, 0, 0.16);
  semer(ctx, pieds, (p) => disque(ctx, p.x, p.y, 0.042), '#dfe6bd', alpha(PALETTE.encre, 0.75), 0.026);
  semer(ctx, pieds, (p) => disque(ctx, p.x, p.y, 0.018), '#a9b878', null);
}

/** Terre au repos : ce qu'y a laissé la dernière culture s'efface à mesure que l'herbe revient. */
function peindreFriche(ctx: Ctx, cases: readonly Vec[], f: Fiche, d: Friche | undefined, graine: number, teinter: (c: string) => string, fleurs: number): void {
  const z = bordsDe(cases, graine);
  const b = boiteCases(cases);
  if (d?.de === 'neuf') {
    // Le pré, à peine foulé : on voit seulement où sera le champ.
    for (const c of z) remplir(ctx, c, alpha(teinter('#8f9a4a'), 0.3));
    decouper(ctx, z, () => herbesFolles(ctx, cases, 0.45, graine, teinter, fleurs * 0.5));
    return;
  }
  const age = d ? borner(d.age) : 1;
  if (age < 1) {
    labour(ctx, cases, z, f.rang, 0.25, graine);
    decouper(ctx, z, () => {
      ctx.globalAlpha *= 1 - part(0.35, 1, age);
      if (d!.de === 'moisson') return estPotager(f) ? restes(ctx, cases, f, graine, 1 - 0.6 * age) : chaumes(ctx, cases, f, graine, melanger(paillis(f), '#9a8f74', age));
      // Culture morte sur pied : noircie par le gel, ou grise et versée d'avoir trop attendu.
      const mort = d!.de === 'gel' ? '#57462f' : '#978a70';
      const eteindre = (c: string): string => melanger(c, mort, 0.82);
      if (estPotager(f)) potager(ctx, cases, f, 0.72, graine, eteindre, eteindre);
      else {
        chaumes(ctx, cases, f, graine, mort);
        moissonVerte(ctx, cases, f, 0.5, 1, graine, eteindre);
      }
    });
  }
  // Jachère : l'herbe a repris, les vieux sillons se devinent.
  const k = part(0.15, 1, age);
  if (k <= 0) return;
  ctx.save();
  ctx.globalAlpha *= k;
  for (const c of z) {
    remplir(ctx, c, alpha(melanger('#8a7a48', TERRE, 0.3), 0.72));
    voilePeint(ctx, c, { graine, force: 0.5, taille: 2.6, sombre: '#5c5a2c', clair: '#b8b765' });
  }
  ctx.restore();
  decouper(ctx, z, () => {
    ctx.beginPath();
    const pas = f.rang * 1.5;
    for (let j = Math.floor(b.y0 / pas); j * pas < b.y1; j++) {
      ctx.moveTo(b.x0 - 0.2, j * pas);
      ctx.lineTo(b.x1 + 0.2, j * pas);
    }
    ctx.strokeStyle = alpha('#4a3a22', 0.22 * k);
    ctx.lineWidth = f.rang * 0.4;
    ctx.stroke();
    herbesFolles(ctx, cases, 1.05 * k, graine, teinter, fleurs);
  });
}

// ───────────── Pour le jeu : un champ en carreaux ─────────────

/** Ce que le dessin lit d'un champ de la simulation (`champs(etat)`). */
export interface VueChamp {
  culture: CultureDessinee;
  /** Ce qui y pousse vraiment, quand `culture` n'en donne que la famille : passe avant elle. */
  espece?: CultureDessinee;
  phase: 'friche' | 'bechee' | 'pousse' | 'mure';
  croissance: number;
  herbes: number;
  travail?: { genre: string; avancement: number };
  /** Ce que les oiseaux ont pris, 0..1 : 1 = tout ce qu'ils pouvaient prendre. */
  pille?: number;
  /** Manque d'eau : 0 = bien, 1 = très sec. */
  soif?: number;
  /** Vrai un jour ou deux après l'arrosage. Pendant le travail `arroser`, les cases se mouillent une à une sans lui. */
  arrose?: boolean;
}
/** Taches visibles quand les oiseaux ont pris tout ce qu'ils pouvaient : grossies, car ils ne mangent qu'une petite part du semis. */
const PILLE_VISIBLE = 0.42;
/** L'état à dessiner, d'après les règles. La moisson tombe en tas au milieu du champ : pas de gerbes éparses ici. */
export function etatDuChamp(c: VueChamp, friche?: Friche): EtatChamp {
  const fait = (...genres: string[]): number => (c.travail && genres.includes(c.travail.genre) ? borner(c.travail.avancement) : 0);
  const mouille = c.arrose ? 1 : fait('arroser');
  const eau = { ...(c.soif && { soif: borner(c.soif) }), ...(mouille && { arrose: mouille }) };
  const culture = c.espece ?? c.culture;
  switch (c.phase) {
    case 'friche': return { culture, phase: 'friche', fait: fait('becher'), ...(friche && { friche }) };
    case 'bechee': return { culture, phase: 'bechee', fait: fait('semer'), ...(c.pille && { pille: borner(c.pille) * PILLE_VISIBLE }), ...eau };
    case 'pousse': return { culture, phase: 'pousse', croissance: c.croissance, herbes: c.herbes, desherbe: fait('desherber'), ...(c.pille && { pille: borner(c.pille) * PILLE_VISIBLE }), ...eau };
    case 'mure': return { culture, phase: 'mure', herbes: c.herbes, fait: fait('recolter', 'vendanger'), ...(c.pille && { pille: borner(c.pille) * PILLE_VISIBLE }), ...eau };
  }
}

/** Côté d'un carreau de champ (m), aligné sur la carte. */
export const COTE_CARREAU = 8;
/** Paliers de croissance, d'herbes et de friche : entre deux, rien n'est à repeindre. */
const PALIERS = { croissance: 16, herbes: 5, friche: 6, pille: 8, soif: 4 };
/** Cases voisines dont dépend un carreau : leurs tiges penchent chez lui, et son ombre s'arrête à elles. */
const VOISINAGE = 2;

/** Tout ce qu'il faut pour peindre un carreau, sans le reste du champ : se passe tel quel à un ouvrier. */
export interface SujetCarreau extends Lotissement {
  etat: EtatChamp;
  graine: number;
  /** Rectangles du monde que ce carreau peint : le sien, et un liseré du vide au bord du champ. */
  places: readonly Boite[];
  /** Où il porte son ombre. */
  portee: Boite;
}
export interface Carreau {
  /** Change quand ce carreau, et lui seul, est à repeindre (la saison et l'heure à part). Unique dans le champ. */
  cle: string;
  /** Place peinte, ombre portée non comprise (m du monde). */
  boite: Boite;
  sujet: SujetCarreau;
}

/** L'état arrondi à ses paliers : deux états du même palier donnent la même image. */
function arrondir(e: EtatChamp): EtatChamp {
  const a = (x: number | undefined, n: number): number | undefined => (x === undefined ? undefined : Math.round(borner(x) * n) / n);
  const croissance = a(e.croissance, PALIERS.croissance);
  const herbes = a(e.herbes, PALIERS.herbes);
  const pille = a(e.pille, PALIERS.pille);
  const soif = a(e.soif, PALIERS.soif);
  return {
    culture: e.culture, phase: e.phase, ...(pille && e.phase !== 'friche' && { pille }), ...(soif && e.phase !== 'friche' && { soif }),
    ...(e.phase === 'pousse' && croissance !== undefined && { croissance }),
    ...((e.phase === 'pousse' || e.phase === 'mure') && herbes && { herbes }),
    ...(e.phase === 'friche' && e.friche && { friche: { de: e.friche.de, age: e.friche.de === 'neuf' ? 0 : a(e.friche.age, PALIERS.friche)! } }),
  };
}

/**
 * Un champ découpé en carreaux de 8 m. Chaque carreau a sa clé : à chaque case travaillée, un ou deux seulement changent. Bon marché :
 * à appeler quand le champ a changé, puis peindre avec `creerCarreau` les clés qu'on n'a pas.
 */
export function carreauxDuChamp(cases: readonly Vec[], e: EtatChamp, graine: number): readonly Carreau[] {
  const coupe = Math.round(borner(e.fait ?? 0) * cases.length);
  const nettes = Math.round(borner(e.desherbe ?? 0) * cases.length);
  const trempees = e.phase === 'friche' ? 0 : Math.round(borner(e.arrose ?? 0) * cases.length);
  const etat = arrondir(e);
  // Tant qu'aucun palier n'est passé, les carreaux sont les mêmes.
  const palier = JSON.stringify([etat, coupe, nettes, trempees, graine]);
  const connus = decoupes.get(cases);
  if (connus?.palier === palier) return connus.carreaux;
  const carreaux = decouperChamp(cases, etat, graine, coupe, nettes, trempees);
  decoupes.set(cases, { palier, carreaux });
  return carreaux;
}
const decoupes = new WeakMap<readonly Vec[], { palier: string; carreaux: readonly Carreau[] }>();
function decouperChamp(cases: readonly Vec[], etat: EtatChamp, graine: number, coupe: number, nettes: number, trempees: number): Carreau[] {
  const groupes = new Map<string, { i: number; j: number }>();
  for (const c of cases) {
    const [i, j] = [Math.floor(c.x / COTE_CARREAU), Math.floor(c.y / COTE_CARREAU)];
    groupes.set(`${i},${j}`, { i, j });
  }
  /** Le premier carreau qui touche ce mètre carré vide au bord du champ : lui seul le peint, sinon les brins seraient doublés. */
  const maitre = (x: number, y: number): string | undefined => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nom = `${Math.floor((x + dx) / COTE_CARREAU)},${Math.floor((y + dy) / COTE_CARREAU)}`;
      if (groupes.has(nom)) return nom;
    }
    return undefined;
  };
  return [...groupes].map(([nom, { i, j }]) => {
    const m = { x0: i * COTE_CARREAU, y0: j * COTE_CARREAU, x1: (i + 1) * COTE_CARREAU, y1: (j + 1) * COTE_CARREAU };
    const lots = { passees: [] as Vec[], reste: [] as Vec[], propres: [] as Vec[], ...(trempees && { mouillees: [] as Vec[] }) };
    cases.forEach((c, k) => {
      if (c.x < m.x0 - VOISINAGE || c.y < m.y0 - VOISINAGE || c.x >= m.x1 + VOISINAGE || c.y >= m.y1 + VOISINAGE) return;
      (k < coupe ? lots.passees : lots.reste).push({ x: c.x, y: c.y });
      if (k < trempees) lots.mouillees!.push({ x: c.x, y: c.y });
      if (k < nettes) lots.propres.push({ x: c.x, y: c.y });
    });
    const b = boiteCases([...lots.passees, ...lots.reste]);
    const places: Boite[] = [{ x0: Math.max(m.x0, b.x0 - 1), y0: Math.max(m.y0, b.y0 - 1), x1: Math.min(m.x1, b.x1 + 1), y1: Math.min(m.y1, b.y1 + 1) }];
    for (let y = m.y0 - 1; y <= m.y1; y++) {
      let ligne: Boite | null = null;
      for (let x = m.x0 - 1; x <= m.x1; x++) {
        const dehors = !groupes.has(`${Math.floor(x / COTE_CARREAU)},${Math.floor(y / COTE_CARREAU)}`) && maitre(x, y) === nom && x >= b.x0 - 1 && y >= b.y0 - 1 && x <= b.x1 && y <= b.y1;
        if (!dehors) ligne = null;
        else if (ligne) ligne.x1 = x + 1;
        else {
          // Une colonne qui descend : on allonge celle du dessus.
          const dessus = places.find((p) => p.x0 === x && p.x1 === x + 1 && p.y1 === y);
          if (dessus) dessus.y1 = y + 1;
          else places.push((ligne = { x0: x, y0: y, x1: x + 1, y1: y + 1 }));
        }
      }
    }
    // En deçà du bord tremblé du voisinage, qui n'est pas un vrai bord.
    const o = VOISINAGE - 0.15;
    const portee = { x0: m.x0 - o, y0: m.y0 - o, x1: m.x1 + o, y1: m.y1 + o };
    const boiteVue = { x0: Math.min(...places.map((p) => p.x0)), y0: Math.min(...places.map((p) => p.y0)), x1: Math.max(...places.map((p) => p.x1)), y1: Math.max(...places.map((p) => p.y1)) };
    const forme = [...lots.passees, ...lots.reste].map((c) => (c.x - m.x0 + VOISINAGE) * 16 + c.y - m.y0 + VOISINAGE).sort((x, y) => x - y).reduce((h, k) => (Math.imul(h, 31) + k) | 0, 7);
    // Une case peut être travaillée puis enlevée : le nombre ne suffit pas, la dernière case faite si.
    const fin = (l: readonly Vec[]): string => (l.length ? `${l.length}@${l[l.length - 1]!.x},${l[l.length - 1]!.y}` : '0');
    const cle = [nom, graine, etat.culture, etat.phase, etat.croissance ?? '', etat.herbes ?? '', etat.pille ? `p${etat.pille}` : '', etat.friche ? `${etat.friche.de}${etat.friche.age}` : '', forme, places.map((p) => `${p.x0}:${p.y0}:${p.x1}:${p.y1}`).join(), fin(lots.passees), etat.herbes ? fin(lots.propres) : '', ...(etat.soif ? [`s${etat.soif}`] : []), ...(lots.mouillees?.length ? [`a${fin(lots.mouillees)}`] : [])].join('|');
    return { cle, boite: boiteVue, sujet: { ...lots, etat, graine, places, portee } };
  });
}

/**
 * Les carreaux se touchent sur des mètres entiers, sans se recouvrir : poser leurs images sur des pixels entiers.
 * Les objets d'un carreau, à leur place dans le monde : le sol (`sol`), puis la culture debout et son ombre (`exterieurBas`).
 */
export function creerCarreau(s: SujetCarreau): ObjetScene[] {
  const rogner = (dessiner: ObjetScene['dessiner']): ObjetScene['dessiner'] => (ctx, env) => {
    ctx.save();
    ctx.beginPath();
    for (const p of s.places) ctx.rect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
    ctx.clip();
    dessiner(ctx, env);
    ctx.restore();
  };
  return peindreCases(s, s.etat, s.graine, s.portee).map((o) => ({ ...o, dessiner: rogner(o.dessiner) }));
}

// ───────────── Bornage et tracé provisoire ─────────────

/** Angles d'un champ, et un point tous les 5 m au plus sur les longs côtés. */
const jalons = (cases: readonly Vec[]): Vec[] => contoursCases(cases).flatMap((c) => c.flatMap((a, i) => {
  const b = c[(i + 1) % c.length]!;
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5);
  return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, coin: k === 0 })).filter((p) => p.coin || n > 1);
}));

/** Piquets et cordeau tout autour d'un champ, pour un champ tout neuf ou pas encore bêché. Dans le monde. */
export function creerBornage(cases: readonly Vec[], graine: number): ObjetScene[] {
  if (!cases.length) return [];
  const pieux = jalons(cases);
  return [{
    couche: 'exterieurBas',
    dessiner(ctx) {
      for (const c of contoursCases(cases)) {
        filet(ctx, c.map((p) => ({ x: p.x + 0.03, y: p.y + 0.05 })), alpha(PALETTE.fondOmbre, 0.35), 0.04, true);
        filet(ctx, c, PALETTE.encre, 0.045, true);
        filet(ctx, c, CORDE, 0.022, true);
      }
      for (const [i, p] of pieux.entries()) bout(ctx, p.x, p.y, 0.075, '#a67c4a', graine + i);
    },
    dessinerOmbre: (ctx, env) => pieux.forEach((p) => ombreVolume(ctx, rectangle(p.x, p.y, 0.09, 0.09), 0.5, env)),
  }];
}

export interface OptionsApercuChamp {
  /** Teinte et écart des rangs annoncés. Blé par défaut. */
  culture?: CultureDessinee;
  /** Cases touchées par le doigt mais qu'on ne pourra pas cultiver. */
  refusees?: readonly Vec[];
  /** Faux : le champ est trop petit, trop grand ou hors du terrain. */
  valide?: boolean;
}
/** Le champ que le joueur est en train de tracer : cordeau, piquets, sillons promis ; en rouge, ce qui n'ira pas. Dans le monde. */
export function creerApercuChamp(cases: readonly Vec[], graine: number, o: OptionsApercuChamp = {}): ObjetScene[] {
  const refusees = o.refusees ?? [];
  if (!cases.length && !refusees.length) return [];
  const valide = o.valide !== false;
  const f = FICHES[o.culture ?? 'ble'];
  const rouge = '#c4402f';
  const res: ObjetScene[] = [{
    couche: 'sol',
    dessiner(ctx) {
      const plage = (liste: readonly Vec[], c: string, a: number): void => {
        ctx.beginPath();
        for (const q of liste) ctx.rect(q.x, q.y, 1, 1);
        ctx.fillStyle = alpha(c, a);
        ctx.fill();
      };
      if (cases.length) {
        plage(cases, valide ? '#e8c56a' : rouge, 0.34);
        ctx.beginPath();
        const pas = Math.max(0.5, f.rang * 2);
        for (const q of cases) for (let y = pas / 2; y < 1; y += pas) {
          ctx.moveTo(q.x, q.y + y);
          ctx.lineTo(q.x + 1, q.y + y);
        }
        ctx.strokeStyle = alpha(valide ? estPotager(f) ? '#4f7f34' : '#8a5f24' : '#7c2018', 0.55);
        ctx.lineWidth = 0.07;
        ctx.stroke();
      }
      if (refusees.length) {
        plage(refusees, rouge, 0.3);
        ctx.beginPath();
        for (const q of refusees) {
          ctx.moveTo(q.x + 0.25, q.y + 0.25);
          ctx.lineTo(q.x + 0.75, q.y + 0.75);
          ctx.moveTo(q.x + 0.75, q.y + 0.25);
          ctx.lineTo(q.x + 0.25, q.y + 0.75);
        }
        ctx.strokeStyle = alpha('#7c2018', 0.8);
        ctx.lineWidth = 0.08;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    },
  }];
  return [...res, ...creerBornage(cases, graine)];
}

/** Grains jetés à la volée, visibles tant que rien n'a levé. */
function semence(ctx: Ctx, cases: readonly Vec[], f: Fiche, graine: number, pille = 0): void {
  // De jeunes plants, piqués un à un le long de leurs fils.
  if (f.forme === 'vigne') return rangsDeVigne(ctx, cases, f, 0, 0, graine, (c) => c, (c) => c);
  // La terre ratissée par-dessus est plus plate et plus pâle : de loin, on voit où l'on a semé.
  ctx.beginPath();
  for (const c of cases) ctx.rect(c.x, c.y, 1, 1);
  ctx.fillStyle = alpha('#c79c68', 0.3);
  ctx.fill();
  ctx.beginPath();
  for (const c of cases) for (let i = 0; i < 34; i++) {
    const x = c.x + hacher(c.x, c.y, i, graine);
    const y = c.y + (Math.floor(hacher(c.x, c.y, i, graine + 1) / f.rang) + 0.42 + 0.2 * hacher(i, graine)) * f.rang;
    if (pille && estPille(x, y, pille, graine)) continue;
    ctx.moveTo(x + 0.014, y);
    ctx.ellipse(x, y, 0.017, 0.01, i, 0, 7);
  }
  ctx.fillStyle = '#ecd08c';
  ctx.fill();
  ctx.strokeStyle = alpha(PALETTE.encre, 0.6);
  ctx.lineWidth = 0.009;
  ctx.stroke();
}

/** Sous la neige, les sillons font des vagues bleutées. */
function sillonsNeige(ctx: Ctx, b: { x0: number; y0: number; x1: number; y1: number }, rang: number, neige: number, graine: number): void {
  const pas = Math.max(rang, 0.3);
  for (const [dy, c, w] of [[0.5, '#7d8db8', 0.3], [0.12, '#ffffff', 0.24]] as const) {
    ctx.beginPath();
    for (let j = Math.floor(b.y0 / pas) - 1; j * pas < b.y1; j++) {
      for (let x = b.x0; x <= b.x1 + 0.5; x += 0.5) {
        const y = (j + dy) * pas + (bruit2(x * 0.7, j * 1.7, graine) - 0.5) * 0.07;
        if (x === b.x0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = alpha(c, 0.36 * neige);
    ctx.lineWidth = pas * w;
    ctx.stroke();
  }
}

/** Une gerbe pour quatre mètres carrés, puis des moyettes quand il y en a assez. */
function gerbesDuChamp(cases: readonly Vec[], f: Fiche, graine: number): ObjetScene[] {
  const teinte = f.forme === 'fleur' ? '#b3a865' : f.forme === 'palme' ? '#8d9a52' : f.mur;
  const lots: Vec[] = cases.filter((_, i) => i % 9 === 4).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 }));
  return lots.flatMap((p, i) => {
    const moyette = i % 2 === 0;
    return creerGerbes(moyette ? 'moyette' : 'gerbes', graine + i, teinte).map((o) => ({ ...decale(o, p) }));
  });
}
const decale = (o: ObjetScene, p: Vec): ObjetScene => ({
  couche: o.couche,
  dessiner(ctx, env) {
    ctx.save();
    ctx.translate(p.x, p.y);
    o.dessiner(ctx, env);
    ctx.restore();
  },
  ...(o.dessinerOmbre && {
    dessinerOmbre(ctx, env) {
      ctx.save();
      ctx.translate(p.x, p.y);
      o.dessinerOmbre!(ctx, env);
      ctx.restore();
    },
  }),
});

/** Gerbes couchées, moyette (gerbes dressées tête contre tête) ou grande meule. */
export function creerGerbes(sorte: 'gerbes' | 'moyette' | 'meule', graine: number, teinte: string = FICHES.ble.mur): ObjetScene[] {
  if (sorte === 'gerbes') {
    const poses = [[-0.12, -0.2, 0.2], [0.1, 0.14, -0.25]] as const;
    return [objet('exterieurBas', (ctx) => poses.forEach(([x, y, a], i) => gerbe(ctx, x, y, 0.4, a + (hacher(graine, i) - 0.5) * 0.5, graine + i, teinte)), { emprise: 0.75, graine, ombre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.4, 0.26, graine), 0.3, env) })];
  }
  if (sorte === 'moyette') {
    const n = 7;
    const pied = ovale(0, 0, 0.5, 0.47, graine, 0.05);
    return [objet('exterieurBas', (ctx) => {
      ombreContact(ctx, pied, 0.14, 0.45);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + hacher(graine, 1);
        gerbe(ctx, Math.cos(a) * 0.3, Math.sin(a) * 0.28, 0.28, a + Math.PI, graine + i, varierDe(teinte, hacher(graine, i, 2), 0.5, 0.1));
      }
      gerbe(ctx, 0, 0, 0.2, hacher(graine, 3) * 6, graine + 20, eclaircir(teinte, 0.15));
    }, { emprise: 0.8, graine, ombre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.36, 0.34, graine), 0.95, env) })];
  }
  const R = 1.25;
  const bord = ovale(0, 0, R, R * 0.97, graine, 0.025);
  return [objet('exterieurBas', (ctx) => {
    ombreContact(ctx, bord, 0.25, 0.45);
    brinsCouches(ctx, Array.from({ length: 90 }, (_, i) => ({ x: Math.cos(i * 0.07) * R * 1.08, y: Math.sin(i * 0.07) * R * 1.05 })), 0.3, 0, 3, teinte, graine);
    remplir(ctx, bord, assombrir(teinte, 0.25));
    // Couronnes de javelles, de l'extérieur vers la pointe.
    for (let k = 0; k < 6; k++) {
      const r1 = R * (1 - k * 0.155);
      const n = Math.round(r1 * 78);
      const c = varierDe(eclaircir(teinte, k * 0.055), hacher(graine, k), 0.5, 0.06);
      const anneau = ovale(0, 0, r1, r1 * 0.97, graine + k, 0.03);
      ombreContact(ctx, anneau, 0.07, 0.3);
      remplir(ctx, anneau, c);
      for (const [m, t] of [[0, assombrir(c, 0.4)], [1, eclaircir(c, 0.35)]] as const) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 + hacher(graine, i, k, m) * 0.06;
          const q = r1 * (0.97 + 0.07 * hacher(i, k, m));
          ctx.moveTo(Math.cos(a) * r1 * 0.72, Math.sin(a) * r1 * 0.7);
          ctx.lineTo(Math.cos(a + 0.03) * q, Math.sin(a + 0.03) * q * 0.97);
        }
        ctx.strokeStyle = alpha(t, 0.75);
        ctx.lineWidth = 0.016;
        ctx.stroke();
      }
    }
    bomber(ctx, bord, 0.65);
    contourEncre(ctx, bord, { ep: 0.05, graine, tremblement: 0.03 });
    const tete = ovale(0, 0, 0.15, 0.14, graine, 0.1);
    remplir(ctx, tete, eclaircir(teinte, 0.3));
    contourEncre(ctx, tete, { ep: 0.03, graine });
    filet(ctx, ovale(0, 0, 0.27, 0.26, graine, 0.03), CORDE, 0.03, true);
  }, { emprise: 1.8, graine, ombre: (ctx, env) => {
    ombreVolume(ctx, bord, 0.9, env);
    ombreVolume(ctx, ovale(0, 0, R * 0.55, R * 0.53, graine), 1.9, env);
  } })];
}

// ───────────── Vignette ─────────────

/** Demi-côté de la vignette (m) : tout tient dedans, centré sur (0, 0). */
export const DEMI_VIGNETTE_CULTURE = 0.6;
/** Une culture pour un menu : un carré de terre et la plante à son plus reconnaissable. Sans ombre portée ni saison. */
export function vignetteCulture(culture: CultureDessinee, graine = 5): ObjetScene[] {
  const f = FICHES[culture];
  // Les légumes mêlés veulent quatre rangs ; les autres se montrent de plus près.
  const n = f.forme === 'legume' ? 2 : 1;
  const cases = Array.from({ length: (n + 2) ** 2 }, (_, i) => ({ x: (i % (n + 2)) - 1, y: Math.floor(i / (n + 2)) - 1 }));
  const carre = rectangleArrondi(0, 0, 1.08, 1.08, 0.2);
  return [{
    couche: 'exterieurBas',
    dessiner(ctx) {
      ombreContact(ctx, carre, 0.05, 0.4);
      decouper(ctx, [carre], () => {
        ctx.scale(1 / n, 1 / n);
        ctx.translate(-n / 2, -n / 2);
        labour(ctx, cases, [rectangle(n / 2, n / 2, n + 2, n + 2)], f.rang, 0.7, graine);
        const lin = f.forme === 'fleur';
        if (estPotager(f)) potager(ctx, cases, f, 1, graine, (c) => c, (c) => c);
        else moissonVerte(ctx, cases, f, lin ? 0.8 : 1, lin ? 0 : 1, graine, (c) => c);
      });
      contourEncre(ctx, carre, { ep: 0.03, graine });
    },
  }];
}
