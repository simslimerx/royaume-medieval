import type { ObjetScene, Vec } from '../contrat';
import { bruit2, hacher } from '../alea';
import { TRAIT, ajouter, contourEncre, echelleCtx, remplir, tracer } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { etatDe, verdure } from '../exterieur/saisons';
import { boite, contourDentele, ovale } from '../formes';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { terreBattue, voilePeint } from '../textures';
import { bomber, ombreContact, ombreVolume, versLumiere } from '../volume';
import { CORDE, type Ctx, borner, brinsCouches, objet, part, semis, v } from './outils';

/**
 * Les champs, dessinés d'après l'état de la simulation : `phase` et `croissance` d'une `Parcelle`, `herbes`, et la part
 * faite du travail en cours. Un champ est une suite de cases de 1 m : on le travaille case après case.
 */

/** Phases de la simulation, et `moisson` : la récolte en cours ou qui vient d'être faite (chaumes et gerbes). */
export type PhaseChamp = 'friche' | 'bechee' | 'pousse' | 'mure' | 'moisson';
export const CULTURES_DESSINEES = ['ble', 'orge', 'avoine', 'lin', 'chanvre', 'legumes'] as const;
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
}

interface Fiche {
  /** Écart entre deux rangs (m), et hauteur à maturité. */
  rang: number;
  haut: number;
  /** Feuillage jeune, puis mûr ; épi ou fleur. */
  jeune: string;
  mur: string;
  tete: string;
  forme: 'epi' | 'barbe' | 'grappe' | 'fleur' | 'palme' | 'legume';
}
const FICHES: Record<CultureDessinee, Fiche> = {
  ble: { rang: 0.25, haut: 1, jeune: '#6fa83c', mur: '#d9ab45', tete: '#eec762', forme: 'epi' },
  orge: { rang: 0.25, haut: 0.9, jeune: '#7cae4a', mur: '#dcbf72', tete: '#f0dc9c', forme: 'barbe' },
  avoine: { rang: 0.25, haut: 1, jeune: '#6aa257', mur: '#cdb982', tete: '#e9dcb0', forme: 'grappe' },
  lin: { rang: 0.2, haut: 0.7, jeune: '#6ea36a', mur: '#a9a35a', tete: '#5f82e0', forme: 'fleur' },
  chanvre: { rang: 0.36, haut: 1.7, jeune: '#4f8f3c', mur: '#6d8f3a', tete: '#a8b85a', forme: 'palme' },
  legumes: { rang: 0.5, haut: 0.35, jeune: '#6fae45', mur: '#4f9a3f', tete: '#8fc46a', forme: 'legume' },
};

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
function labour(ctx: Ctx, formes: readonly Vec[][], rang: number, net: number, graine: number): void {
  for (const f of formes) terreBattue(ctx, f, { graine, teinte: varierDe(TERRE, hacher(graine, 1), 0.5, 0.06), usure: 0.1 });
  const b = boite(formes.flat());
  decouper(ctx, formes, () => {
    const lignes = (dy: number, couleur: string, ep: number): void => {
      ctx.beginPath();
      for (let j = Math.floor(b.y0 / rang); j * rang < b.y1 + rang; j++) {
        for (let x = Math.floor(b.x0 / 0.5) * 0.5; x <= b.x1 + 0.5; x += 0.5) {
          const y = (j + 0.5) * rang + dy + (bruit2(x * 0.7, j * 1.7, graine) - 0.5) * 0.07;
          if (x === Math.floor(b.x0 / 0.5) * 0.5) ctx.moveTo(x, y);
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
      const n = Math.min(900, (b.x1 - b.x0) * (b.y1 - b.y0) * 14);
      for (const p of semis(n, b.x1 - b.x0, b.y1 - b.y0, graine + 4, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2)) {
        const r = 0.018 + 0.03 * hacher(p.x, p.y);
        ctx.moveTo(p.x + r, p.y);
        ctx.ellipse(p.x, p.y, r, r * 0.7, p.x, 0, 7);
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

/** Une case plantée : ses pieds s'ajoutent aux chemins communs du champ. `t` 0..1 : de la levée à la maturité. */
function planterCase(lots: Lots, c: Vec, f: Fiche, t: number, mur: number, graine: number): void {
  const nx = f.forme === 'palme' ? 4 : 7 + Math.round(t);
  const rangs = Math.round(1 / f.rang);
  const taille = 0.045 + (f.forme === 'palme' ? 0.24 : 0.2) * Math.min(1, t * 1.25);
  for (let r = 0; r < rangs; r++) {
    for (let i = 0; i < nx; i++) {
      const g = hacher(c.x * 9 + i, c.y * 9 + r, graine);
      const h = hacher(c.x * 9 + i, c.y * 9 + r, graine, 2);
      // Reculé d'autant que le vent le couche : le bord du champ reste plein.
      const x = c.x + (i + 0.2 + 0.6 * g) / nx - 0.09 * t;
      const y = c.y + (r + 0.32 + 0.36 * h * (0.4 + t)) / rangs;
      // Le vent couche tout un carré dans le même sens.
      const couche = part(0.3, 0.8, t);
      const vent = -1.57 * (1 - couche) + couche * (-0.55 + (bruit2(c.x * 0.45 + i * 0.07, c.y * 0.45, 8) - 0.5) * 1.6);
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
      if (s <= 0 || (f.forme === 'fleur' && (g > 0.72 || mur > 0.8)) || (f.forme === 'palme' && g > 0.6)) continue;
      const a = vent + (h - 0.5) * 0.6;
      const [ex, ey] = [x + Math.cos(a) * taille * 0.95, y + Math.sin(a) * taille * 0.95];
      const tete = lots.tetes[h < 0.5 ? 0 : 1]!;
      if (f.forme === 'fleur') {
        const q = 0.044 * s;
        tete.moveTo(ex + q, ey);
        tete.arc(ex, ey, q, 0, 7);
        continue;
      }
      if (f.forme === 'grappe') {
        for (let k = 0; k < 4; k++) {
          const [u, w] = [ex + (hacher(i, r, k, 5) - 0.5) * 0.1, ey + (hacher(i, r, k, 6) - 0.5) * 0.09];
          tete.moveTo(u + 0.019 * s, w);
          tete.ellipse(u, w, 0.021 * s, 0.012 * s, a, 0, 7);
        }
        continue;
      }
      const L = (f.forme === 'palme' ? 0.05 : 0.075) * s;
      tete.moveTo(ex + Math.cos(a) * L, ey + Math.sin(a) * L);
      tete.ellipse(ex, ey, L, L * 0.4, a, 0, 6.2832);
      if (f.forme === 'epi' || f.forme === 'barbe') {
        const long = f.forme === 'barbe' ? 0.085 : 0.03;
        for (const d of f.forme === 'barbe' ? [-0.3, -0.1, 0.1, 0.3] : [-0.25, 0.25]) {
          lots.detail.moveTo(ex + Math.cos(a) * L * 0.6, ey + Math.sin(a) * L * 0.6);
          lots.detail.lineTo(ex + Math.cos(a + d) * (L + long * s), ey + Math.sin(a + d) * (L + long * s));
        }
      }
    }
  }
}

function moissonVerte(ctx: Ctx, cases: readonly Vec[], f: Fiche, t: number, mur: number, graine: number, teinter: (c: string) => string): void {
  const lots: Lots = { tiges: [new Path2D(), new Path2D(), new Path2D()], tetes: [new Path2D(), new Path2D()], detail: new Path2D() };
  for (const c of cases) planterCase(lots, c, f, t, mur, graine);
  const base = teinter(melanger(f.jeune, f.mur, mur));
  const dense = part(0.1, 0.6, t);
  ctx.save();
  ctx.lineCap = 'round';
  // La masse d'abord : à maturité on ne voit plus la terre.
  if (dense > 0) {
    ctx.fillStyle = alpha(assombrir(base, 0.2 + 0.08 * mur), 0.88 * dense);
    ctx.beginPath();
    for (const c of cases) ctx.rect(c.x - 0.01, c.y - 0.01, 1.02, 1.02);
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
  const tete = f.forme === 'fleur' ? melanger(f.tete, '#8a6a34', part(0.6, 0.9, mur)) : teinter(melanger(eclaircir(f.jeune, 0.3), f.tete, mur));
  ctx.strokeStyle = alpha(eclaircir(tete, 0.35), 0.85);
  ctx.lineWidth = 0.009;
  ctx.stroke(lots.detail);
  ctx.strokeStyle = alpha(assombrir(tete, 0.62), 0.8);
  ctx.lineWidth = 0.022;
  for (const p of lots.tetes) ctx.stroke(p);
  [assombrir(tete, 0.08), eclaircir(tete, 0.24)].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.fill(lots.tetes[k]!);
  });
  ctx.restore();
}

/** Légumes : un rang de choux, un rang de fanes, un rang de poireaux, un rang de pois, et l'on recommence. */
function legumes(ctx: Ctx, cases: readonly Vec[], t: number, graine: number, teinter: (c: string) => string): void {
  const L = versLumiere(ctx);
  const k = 0.18 + 0.82 * t;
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
  }));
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

/** Chaumes : tiges coupées court, en rangs, sur une terre blonde de paille. */
function chaumes(ctx: Ctx, cases: readonly Vec[], f: Fiche, graine: number): void {
  const teinte = f.forme === 'fleur' || f.forme === 'palme' ? '#a99a62' : PALETTE.paille;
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
  const b = boite(cases.flatMap((c) => [c, { x: c.x + 1, y: c.y + 1 }]));
  brinsCouches(ctx, semis(cases.length * 5, b.x1 - b.x0, b.y1 - b.y0, graine, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), 0.16, 0, 1.5, teinte, graine);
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
export function gerbe(ctx: Ctx, x: number, y: number, r: number, angle: number, graine: number, teinte: string = PALETTE.paille): void {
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
  ctx.fillStyle = '#efcb6a';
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

/** Champ entier. Les cases sont en mètres du monde, dans l'ordre où on les travaille. */
export function creerChamp(cases: readonly Vec[], e: EtatChamp, graine: number): ObjetScene[] {
  if (!cases.length) return [];
  const f = FICHES[e.culture];
  const coupe = Math.round(borner(e.fait ?? 0) * cases.length);
  const [passees, reste] = [cases.slice(0, coupe), cases.slice(coupe)];
  const bords = (liste: readonly Vec[], k: number): Vec[][] => contoursCases(liste).map((c, i) => contourDentele(c, 0.09, graine + k + i, 0.22));
  const tout = bords(cases, 0);
  const jeune = borner(e.croissance ?? (e.phase === 'mure' || e.phase === 'moisson' ? 1 : 0));
  const debout = e.phase === 'moisson' || e.phase === 'mure' ? reste : e.phase === 'pousse' && (e.croissance ?? 0) > LEVE ? cases : [];
  const murit = e.phase === 'mure' || e.phase === 'moisson' ? 1 : part(0.68, 1, jeune) * 0.9;
  const haut = f.haut * (0.12 + 0.88 * jeune);
  const nus = e.phase === 'friche' ? passees : cases;
  const pousseDe = (liste: readonly Vec[], ctx: Ctx, t: number, teinter: (c: string) => string): void => {
    if (!liste.length) return;
    if (f.forme === 'legume') legumes(ctx, liste, t, graine, teinter);
    else moissonVerte(ctx, liste, f, t, murit, graine, teinter);
  };
  const b = boite(tout.flat());
  const terre: ObjetScene = {
    couche: 'sol',
    dessiner(ctx, env) {
      const s = etatDe(env);
      const neige = s?.neige ?? 0;
      const teinter = (c: string): string => verdure(c, s && { ...s, a: s.a * (1 - murit) * 0.5, h: s.h * 0.6 });
      const friche = e.phase === 'friche' ? reste : [];
      const sol = nus.length === cases.length ? tout : bords(nus, 0);
      if (friche.length) {
        // Jachère : l'herbe a repris, les vieux sillons se devinent.
        const z = bords(friche, 0);
        for (const c of z) {
          remplir(ctx, c, alpha(melanger('#8a7a48', TERRE, 0.3), 0.72));
          voilePeint(ctx, c, { graine, force: 0.5, taille: 2.6, sombre: '#5c5a2c', clair: '#b8b765' });
        }
        decouper(ctx, z, () => {
          ctx.beginPath();
          for (let y = Math.floor(b.y0 / f.rang) * f.rang; y < b.y1; y += f.rang * 1.5) {
            ctx.moveTo(b.x0, y);
            ctx.lineTo(b.x1, y);
          }
          ctx.strokeStyle = alpha('#4a3a22', 0.22);
          ctx.lineWidth = f.rang * 0.4;
          ctx.stroke();
          herbesFolles(ctx, friche, 1.05, graine, teinter, s ? s.p * 0.7 + s.e : 1);
        });
      }
      if (sol.length) labour(ctx, sol, f.rang, e.phase === 'bechee' || e.phase === 'friche' ? 1 : 0.7 - 0.4 * jeune, graine);
      const semees = e.phase === 'bechee' ? passees : e.phase === 'pousse' && jeune < 0.1 ? cases : [];
      if (semees.length) semence(ctx, semees, f, graine);
      if (neige > 0.004) neigeSur(ctx, tout, neige * (debout.length ? 0.62 : 0.86), env.nuit, { graine, taille: 0.9 });
      if (neige > 0.004) decouper(ctx, tout, () => sillonsNeige(ctx, b, f.rang, neige, graine));
      decouper(ctx, tout, () => {
        const coupees = e.phase === 'moisson' ? cases.slice(0, coupe) : e.phase === 'mure' ? passees : [];
        if (coupees.length && f.forme !== 'legume') chaumes(ctx, coupees, f, graine);
        if (e.phase === 'pousse' && !debout.length) {
          pousseDe(cases, ctx, Math.max(0.02, jeune), teinter);
          herbesFolles(ctx, cases, (e.herbes ?? 0) * 0.85, graine + 9, teinter, 1);
        }
      });
      if (neige > 0.004 && e.phase === 'pousse' && !debout.length) neigeSur(ctx, tout, neige * 0.55, env.nuit, { graine: graine + 2, taille: 0.5 });
      // Lisière : un trait rompu, et quelques brins qui mordent sur la terre.
      for (const c of tout) contourEncre(ctx, c, { ep: 0.035, graine, couleur: alpha(PALETTE.encre, 0.5) });
      if (neige < 0.95) {
        ctx.save();
        ctx.globalAlpha *= 1 - neige;
        const bord = tout.flat().filter((_, i) => i % 2 === 0);
        brinsCouches(ctx, bord, 0.15, -1.57, 0.8, teinter(melanger(PALETTE.herbe, PALETTE.herbeFoncee, 0.3)), graine, 0.026);
        ctx.restore();
      }
    },
  };
  const res: ObjetScene[] = [terre];
  if (debout.length) {
    const formes = bords(debout, 40);
    const legume = f.forme === 'legume';
    res.push({
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const s = etatDe(env);
        const teinter = (c: string): string => verdure(c, s && { ...s, a: s.a * (1 - murit) * 0.5, h: s.h * 0.6 });
        if (!legume) for (const c of formes) ombreContact(ctx, c, 0.1 * jeune, 0.35);
        pousseDe(debout, ctx, jeune, teinter);
        if (e.herbes) herbesFolles(ctx, debout, e.herbes * 0.85, graine + 9, teinter, 1);
        if (s && s.neige > 0.004) neigeSur(ctx, formes, s.neige * (0.8 - 0.3 * jeune), env.nuit, { graine, taille: 0.5 });
      },
      dessinerOmbre(ctx, env) {
        // Seulement hors du champ : la culture ne s'assombrit pas elle-même.
        ctx.save();
        ctx.beginPath();
        ajouter(ctx, [{ x: b.x0 - 4, y: b.y0 - 4 }, { x: b.x1 + 4, y: b.y0 - 4 }, { x: b.x1 + 4, y: b.y1 + 4 }, { x: b.x0 - 4, y: b.y1 + 4 }]);
        for (const c of formes) ajouter(ctx, c);
        ctx.clip('evenodd');
        formes.forEach((c) => ombreVolume(ctx, c, haut * 0.65, env));
        ctx.restore();
      },
    });
  }
  if (e.phase === 'moisson' && f.forme !== 'legume') res.push(...gerbesDuChamp(passees, f, graine));
  return res;
}

/** Grains jetés à la volée, visibles tant que rien n'a levé. */
function semence(ctx: Ctx, cases: readonly Vec[], f: Fiche, graine: number): void {
  ctx.beginPath();
  for (const c of cases) for (let i = 0; i < 34; i++) {
    const x = c.x + hacher(c.x, c.y, i, graine);
    const y = c.y + (Math.floor(hacher(c.x, c.y, i, graine + 1) / f.rang) + 0.42 + 0.2 * hacher(i, graine)) * f.rang;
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
    for (let j = Math.floor(b.y0 / pas); j * pas < b.y1; j++) {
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
