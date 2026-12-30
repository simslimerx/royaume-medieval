import { FENETRES, PORTES } from '../../donnees/ouvertures';
import type { OuverturePlacee } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { etatDe } from '../exterieur/saisons';
import { ovale, rectangle, tourner } from '../formes';
import type { MurTrace } from '../maison/murs';
import { filet, latte } from '../meubles/outils';
import { PALETTE, alpha, eclaircir, varierDe } from '../palette';
import { biseau, ombreContact, ombreVolume } from '../volume';
import { BOIS_NEUF, CORDE, type Ctx, bout, perche, v } from './outils';

/**
 * Ce que les bâtisseurs laissent devant chaque ouverture à venir. MAQUETTE : trois versions entre lesquelles le créateur choisit ; rien ne se dessine
 * tant que `VITE_REPERES` n'est pas donné à la construction (`VITE_REPERES=piquets npm run dev`).
 *   piquets      deux grands piquets et un seuil de planche pour une porte ; deux petits et une ficelle pour une fenêtre
 *   composantes  la vraie porte couchée devant sa place, le vrai châssis ou les volets au pied du mur
 *   ensemble     les piquets dès le tracé, puis la menuiserie quand les murs montent
 */
export type Reperes = 'aucun' | 'piquets' | 'composantes' | 'ensemble';
const voulu: unknown = import.meta.env.VITE_REPERES;
export const REPERES: Reperes = voulu === 'piquets' || voulu === 'composantes' || voulu === 'ensemble' ? voulu : 'aucun';

/** Une ouverture à venir, dans son mur ; `pose` : 0 baie vide, 0,5 huisserie, 1 finie. */
export interface AVenir {
  o: OuverturePlacee;
  m: MurTrace;
  pose: number;
  graine: number;
}
const estPorte = (q: AVenir): boolean => q.o.ouverture.type === 'porte';
const auVolet = (q: AVenir): boolean => (q.o.ouverture.style ?? 'volet_bois') === 'volet_bois';
/** Le vantail et les volets se pendent en dernier, le châssis vient avec l'huisserie : ils quittent alors le sol. */
const aTerre = (q: AVenir): boolean => !q.o.ouverture.libre && q.pose < (estPorte(q) || auVolet(q) ? 0.72 : 0.5);
const plante = (q: AVenir): boolean => q.pose < 0.5;

/** Du mur vers le dehors (m) : les piquets, juste au-delà du bord du toit ; la menuiserie couchée. */
const recul = (q: AVenir): number => q.m.epaisseur / 2 + 0.48;
const depart = (q: AVenir, version: Reperes): number => q.m.epaisseur / 2 + (version === 'ensemble' ? 0.74 : 0.34);

/** Au milieu de l'ouverture : x le long du mur, y négatif vers le dehors. */
function chez(ctx: Ctx, q: AVenir, f: () => void): void {
  ctx.save();
  ctx.translate(q.o.centre.x, q.o.centre.y);
  ctx.rotate(q.m.angle);
  f();
  ctx.restore();
}
const enPlan = (q: AVenir, p: Vec): Vec => { const r = tourner(p, q.m.angle); return { x: q.o.centre.x + r.x, y: q.o.centre.y + r.y }; };

// ───────────── Les piquets ─────────────

const demi = (q: AVenir): number => q.o.largeur / 2 + 0.06;

/** Un piquet épointé, un peu penché : le pied, puis la tête qui a reçu la masse. */
function piquet(ctx: Ctx, x: number, y: number, r: number, penche: number, graine: number): void {
  const pied = ovale(x, y, r * 1.7, r * 1.5, graine, 0.16);
  remplir(ctx, pied, alpha('#5d4430', 0.75));
  const tete = { x: x + penche * r * 2.6, y: y - r * 1.9 };
  perche(ctx, [{ x, y }, tete], r * 1.5, BOIS_NEUF);
  bout(ctx, tete.x, tete.y, r, BOIS_NEUF, graine);
}
/** Bande de lin nouée, qui pend d'un côté (`vers`). */
function chiffon(ctx: Ctx, x: number, y: number, l: number, vers: number, graine: number): void {
  const a = (hacher(graine, 1) - 0.5) * 0.06;
  const f = v([x - vers * 0.02, y - 0.045], [x + vers * l * 0.5, y - 0.02 + a], [x + vers * l, y + 0.03 + a], [x + vers * l * 0.86, y + 0.08 + a], [x + vers * l, y + 0.13 + a], [x + vers * l * 0.45, y + 0.075], [x - vers * 0.02, y + 0.045]);
  ombreContact(ctx, f, 0.05, 0.4);
  remplir(ctx, f, '#efe4c8');
  filet(ctx, v([x + vers * 0.03, y + 0.02], [x + vers * l * 0.8, y + 0.07 + a]), '#cdbb92', 0.016);
  contourEncre(ctx, f, { ep: 0.024, graine });
}
function piquets(ctx: Ctx, q: AVenir): void {
  const [d, y, g] = [demi(q), -recul(q), q.graine];
  if (estPorte(q)) {
    for (const s of [-1, 1]) {
      piquet(ctx, s * d, y, 0.095, s * 0.35, g + s);
      chiffon(ctx, s * (d + 0.1), y - 0.13, 0.3, s, g + s * 5);
    }
    return;
  }
  // La ficelle, à hauteur d'appui, et son nœud.
  const L = v([-d, y - 0.09], [0, y - 0.05], [d, y - 0.09]);
  filet(ctx, L.map((p) => ({ x: p.x + 0.04, y: p.y + 0.09 })), alpha(PALETTE.fondOmbre, 0.4), 0.04);
  filet(ctx, L, PALETTE.encre, 0.085);
  filet(ctx, L, eclaircir(CORDE, 0.5), 0.05);
  for (const s of [-1, 1]) piquet(ctx, s * d, y, 0.065, s * 0.2, g + s);
  bout(ctx, 0, y - 0.05, 0.045, CORDE, g);
}
/** Le seuil de planche, posé dans la baie et qui dépasse dehors : par-dessus la terre battue, sous le linteau s'il est là. */
export function seuilDePlanche(ctx: Ctx, q: AVenir): void {
  if (!estPorte(q) || !plante(q)) return;
  chez(ctx, q, () => {
    const e = q.m.epaisseur / 2;
    const [y0, y1] = [-(q.o.segment.type === 'exterieur' ? recul(q) - 0.08 : e + 0.04), e + 0.04];
    const l = q.o.largeur + 0.02;
    ombreContact(ctx, rectangle(0, (y0 + y1) / 2, l, y1 - y0), 0.07, 0.45);
    const n = 3;
    for (let i = 0; i < n; i++) latte(ctx, 0, y0 + ((i + 0.5) * (y1 - y0)) / n, l + (hacher(q.graine, i) - 0.5) * 0.08, (y1 - y0) / n - 0.012, varierDe(eclaircir(BOIS_NEUF, 0.16), hacher(q.graine, i, 2), 0.5, 0.08), { graine: q.graine + i, ep: 0.032, relief: 1, usure: 0.2 });
  });
}

// ───────────── La menuiserie à terre ─────────────

/** Hauteur d'une porte et d'une fenêtre (m) : couchées, elles montrent leur vraie taille. */
const HAUT_PORTE = 1.85;
const hautFenetre = (l: number): number => Math.min(0.82, l * 0.8 + 0.18);

/** Deux cales sous la pièce, pour qu'elle ne boive pas l'eau du sol. */
function cales(ctx: Ctx, l: number, h: number, graine: number): void {
  for (const s of [-1, 1]) latte(ctx, s * l * 0.32, 0, h + 0.2, 0.09, '#8f6a40', { angle: Math.PI / 2, graine: graine + s, ep: 0.026 });
}
/** Un vantail vu de face, couché : sa hauteur le long de x, `cote` : le côté des gonds. */
function vantailAPlat(ctx: Ctx, q: AVenir, y: number, l: number, cote: number, graine: number): void {
  const s = PORTES[q.o.ouverture.style ?? ''] ?? PORTES['porte_planches']!;
  // Bois fraîchement raboté : la teinte du modèle, avant la patine.
  const bois = eclaircir(s.teinte, 0.34);
  const [L, fer] = [HAUT_PORTE, s.ferrures];
  const forme = rectangle(0, y, L, l);
  ombreContact(ctx, forme.map((p) => ({ x: p.x + 0.03, y: p.y + 0.04 })), 0.13, 0.6);
  const n = Math.max(2, Math.round(l / (s.decor === 'planches' ? 0.21 : 0.17)));
  for (let i = 0; i < n; i++) latte(ctx, 0, y - l / 2 + ((i + 0.5) * l) / n, L, l / n - 0.004, varierDe(bois, hacher(graine, i), 0.5, 0.09), { graine: graine + i, ep: 0.02, usure: s.decor === 'planches' ? 0.6 : 0.2 });
  const piece = (f: readonly Vec[], teinte: string, relief: number): void => {
    remplir(ctx, f, teinte);
    biseau(ctx, f, 0.022, relief);
    contourEncre(ctx, f, { ep: 0.02, graine });
  };
  if (s.decor === 'planches' || s.decor === 'clous') {
    for (const x of [-0.6, 0.6]) {
      if (s.decor === 'planches') latte(ctx, x, y, l * 0.94, 0.14, eclaircir(bois, 0.16), { angle: Math.PI / 2, graine: graine + x * 10, ep: 0.028, relief: 1.1 });
      else piece(rectangle(x, y + cote * l * 0.06, 0.075, l * 0.88), fer, 1);
      for (let i = 0; i < n; i++) for (const d of s.decor === 'planches' ? [-0.03, 0.03] : [0]) remplir(ctx, ovale(x + d, y - l / 2 + ((i + 0.5) * l) / n, 0.018, 0.018, 1, 0, 0, 8), '#3a363e');
    }
    if (s.decor === 'clous') for (const x of [-0.25, 0, 0.25]) for (let i = 0; i < n; i++) remplir(ctx, ovale(x, y - l / 2 + ((i + 0.5) * l) / n, 0.02, 0.02, 1, 0, 0, 8), fer);
  } else {
    const rangs = 3;
    for (let i = 0; i < rangs; i++) {
      const x = ((i + 0.5) / rangs - 0.5) * L;
      piece(rectangle(x, y, L / rangs - 0.14, l - 0.2), eclaircir(bois, 0.12), -0.9);
      if (s.decor !== 'panneaux') piece(v([x - 0.13, y], [x, y - l * 0.22], [x + 0.13, y], [x, y + l * 0.22]), s.decor === 'ferrures' ? fer : eclaircir(bois, 0.35), 0.9);
    }
    if (s.decor === 'ferrures') for (const x of [-L / 2 + 0.1, L / 2 - 0.1]) piece(rectangle(x, y, 0.07, l * 0.96), fer, 1);
  }
  contourEncre(ctx, forme, { ep: 0.05, graine });
  // Anneau de fer, du côté qui s'ouvre.
  filet(ctx, ovale(0.06, y - cote * (l / 2 - 0.12), 0.055, 0.055, 1, 0, 0, 14), PALETTE.encre, 0.045, true);
  filet(ctx, ovale(0.06, y - cote * (l / 2 - 0.12), 0.055, 0.055, 1, 0, 0, 14), s.decor === 'planches' ? '#8b8590' : eclaircir(fer, 0.3), 0.02, true);
}

/** La fenêtre de ce modèle, vue de face, couchée : le dormant et son volet, ou le châssis et sa garniture. */
function chassisAPlat(ctx: Ctx, q: AVenir, y: number, l: number, h: number, graine: number): void {
  const forme = rectangle(0, y, l, h);
  /** Le dormant de chêne neuf, celui que `huisserie` met dans la baie. */
  const dormant = (): void => {
    for (const k of [-1, 1]) {
      latte(ctx, 0, y + k * (h / 2 - 0.03), l + 0.06, 0.095, '#d6a45f', { graine: graine + k, ep: 0.03, relief: 1.1 });
      latte(ctx, k * (l / 2 - 0.03), y, h - 0.06, 0.095, '#d6a45f', { angle: Math.PI / 2, graine: graine + k + 3, ep: 0.03, relief: 1.1 });
    }
  };
  if (auVolet(q)) {
    // Une baie sans vitre : on voit la terre au travers. Son volet de bois est jeté dessus, de biais.
    ombreContact(ctx, forme.map((p) => ({ x: p.x + 0.025, y: p.y + 0.035 })), 0.1, 0.6);
    remplir(ctx, forme, alpha('#4b3428', 0.75));
    latte(ctx, 0, y, h, 0.05, '#cd9550', { angle: Math.PI / 2, graine, ep: 0.02 });
    latte(ctx, 0, y, l, 0.05, '#cd9550', { graine, ep: 0.02 });
    dormant();
    ctx.save();
    ctx.translate(l * 0.72, y + 0.03);
    ctx.rotate(0.16);
    const [w, bois] = [l * 0.62, eclaircir(PALETTE.bois, 0.12)];
    ombreContact(ctx, rectangle(0.02, 0.03, w, h * 0.96), 0.1, 0.6);
    for (let i = 0; i < 3; i++) latte(ctx, ((i - 1) * w) / 3, 0, h * 0.96, w / 3 - 0.004, varierDe(bois, hacher(graine, i), 0.5, 0.1), { angle: Math.PI / 2, graine: graine + i, ep: 0.02, usure: 0.5 });
    for (const u of [-0.27, 0.27]) latte(ctx, 0, u * h, w * 0.94, 0.08, eclaircir(PALETTE.bois, 0.38), { graine: graine + u * 10, ep: 0.024, relief: 1 });
    contourEncre(ctx, rectangle(0, 0, w, h * 0.96), { ep: 0.042, graine });
    ctx.restore();
    return;
  }
  const s = FENETRES[q.o.ouverture.style ?? ''];
  const g = s?.garniture ?? 'croisillons';
  ombreContact(ctx, forme.map((p) => ({ x: p.x + 0.025, y: p.y + 0.035 })), 0.1, 0.6);
  remplir(ctx, forme, s?.verre ?? '#cfe0dc');
  ctx.save();
  ctx.beginPath();
  forme.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.clip();
  if (g === 'vitrail') {
    const verres = s?.verres ?? [];
    const [nx, ny] = [4, 3];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const c = rectangle(((i + 0.5) / nx - 0.5) * l, y + ((j + 0.5) / ny - 0.5) * h, l / nx, h / ny);
      remplir(ctx, c, verres[(i + j * 2) % verres.length] ?? '#cfe0dc');
      filet(ctx, c, '#3a363e', 0.025, true);
    }
  } else if (g === 'losanges') {
    for (let k = -8; k <= 8; k++) for (const p of [-1, 1]) filet(ctx, v([k * 0.17 - p * h, y - h], [k * 0.17 + p * h, y + h]), '#4a4550', 0.02);
  } else if (g !== 'toile') {
    for (const u of [-1 / 6, 1 / 6]) latte(ctx, u * l, y, h, 0.04, '#c08a4a', { angle: Math.PI / 2, graine, ep: 0.016 });
    latte(ctx, 0, y, l, 0.04, '#c08a4a', { graine, ep: 0.016 });
  }
  // Un reflet en biais, comme sur les vitres du jeu.
  if (g !== 'toile') filet(ctx, v([-l * 0.36, y + h * 0.3], [-l * 0.1, y - h * 0.36]), alpha(PALETTE.jour, 0.7), 0.05);
  ctx.restore();
  dormant();
}

/** Encombrement de la pièce couchée, dans le repère de l'ouverture : son milieu, sa longueur, sa largeur. */
function place(q: AVenir, version: Reperes): { y: number; l: number; h: number } {
  const [l, h] = estPorte(q) ? [HAUT_PORTE, Math.min(1.15, q.o.largeur)] : [q.o.largeur, hautFenetre(q.o.largeur)];
  return { y: -(depart(q, version) + h / 2), l, h };
}
function menuiserie(ctx: Ctx, q: AVenir, env: Env, version: Reperes): void {
  const { y, l, h } = place(q, version);
  const biais = (hacher(q.graine, 77) - 0.5) * 0.09;
  ctx.translate(0, y);
  ctx.rotate(biais);
  if (estPorte(q)) {
    cales(ctx, l, h, q.graine);
    const deux = PORTES[q.o.ouverture.style ?? '']?.vantaux === 2;
    if (deux) for (const s of [-1, 1]) vantailAPlat(ctx, q, (s * h) / 4, h / 2 - 0.03, s, q.graine + s);
    else vantailAPlat(ctx, q, 0, h, hacher(q.graine, 5) < 0.5 ? -1 : 1, q.graine);
  } else chassisAPlat(ctx, q, 0, l, h, q.graine);
  const neige = etatDe(env)?.neige ?? 0;
  if (neige > 0.01) neigeSur(ctx, [rectangle(0, 0, l, h)], neige * 0.42, env.nuit, { graine: q.graine, taille: 0.5 });
}

// ───────────── L'ensemble ─────────────

/** Ce qui est posé par terre, devant les murs. `murs` : leur avancement, 0..1. */
export function reperesAuSol(ctx: Ctx, env: Env, liste: readonly AVenir[], version: Reperes, murs: number): void {
  if (version === 'aucun') return;
  const pieces = version === 'composantes' || (version === 'ensemble' && murs > 0);
  if (pieces) for (const q of liste) if (aTerre(q)) chez(ctx, q, () => menuiserie(ctx, q, env, version));
  if (version === 'composantes') return;
  for (const q of liste) if (plante(q) && q.o.segment.type === 'exterieur') chez(ctx, q, () => piquets(ctx, q));
}
/** Les piquets sont debout : leur ombre tourne avec le soleil. */
export function ombreReperes(ctx: Ctx, env: Env, liste: readonly AVenir[], version: Reperes): void {
  if (version === 'aucun' || version === 'composantes') return;
  for (const q of liste) if (plante(q) && q.o.segment.type === 'exterieur') for (const s of [-1, 1]) {
    const r = estPorte(q) ? 0.075 : 0.05;
    ombreVolume(ctx, rectangle(s * demi(q), -recul(q), r * 2, r * 2).map((p) => enPlan(q, p)), estPorte(q) ? 1.3 : 0.7, env);
  }
}
