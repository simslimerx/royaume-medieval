import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { boite, courbe, ovale, rectangle } from '../formes';
import { filet } from '../meubles/outils';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { biseau, ombreContact, ombreInterne } from '../volume';

/** Matières des outils : ce qui dit la qualité d'un coup d'œil, et ce que l'usure en fait. */

export type Ctx = CanvasRenderingContext2D;

/** Du plus humble au plus rare. `mithril` et `runite` sont dessinés, mais à ne montrer que si les légendes sont allumées. */
export const QUALITES = ['bois', 'fer', 'bronze', 'acier', 'mithril', 'runite'] as const;
export type QualiteOutil = (typeof QUALITES)[number];

/** Les cinq outils. */
export const OUTILS = ['hache', 'pelle', 'faux', 'pioche', 'marteau'] as const;
export type Outil = (typeof OUTILS)[number];
/** Les objets à part. */
export const OBJETS_A_PART = ['ligne_peche', 'collet', 'seau', 'araire', 'selle', 'harnais'] as const;
export type ObjetAPart = (typeof OBJETS_A_PART)[number];
export type TypeOutil = Outil | ObjetAPart;
export const TYPES_OUTILS: readonly TypeOutil[] = [...OUTILS, ...OBJETS_A_PART];

export type Matiere = 'bois' | 'pierre' | 'corde' | 'fer' | 'acier' | 'bronze' | 'mithril' | 'runite';

/** Rien à y tremper : boucles, hameçons, fils et cercles demandés en acier se font en bronze. */
const EN_BRONZE: ReadonlySet<TypeOutil> = new Set<TypeOutil>(['ligne_peche', 'collet', 'seau', 'selle', 'harnais']);
/** Tout au début : pierre liée pour ce qui frappe, bois dur pour ce qui racle, corde et os pour le reste. */
const PREMIERS: Readonly<Record<TypeOutil, Matiere>> = {
  hache: 'pierre', pioche: 'pierre', marteau: 'pierre', pelle: 'bois', faux: 'bois', araire: 'bois',
  ligne_peche: 'corde', collet: 'corde', seau: 'corde', selle: 'corde', harnais: 'corde',
};
/** De quoi est faite la partie qui compte, pour cet outil et cette qualité. */
export function matiereDe(type: TypeOutil, qualite: QualiteOutil): Matiere {
  if (qualite === 'bois') return PREMIERS[type];
  return qualite === 'acier' && EN_BRONZE.has(type) ? 'bronze' : qualite;
}

interface Teintes {
  fond: string;
  /** Le tranchant, et le reflet au milieu de la pièce (absent : matière mate). */
  fil: string;
  reflet?: string;
  /** Ce que l'usure y laisse. */
  tache: string;
  manche: string;
}
const TEINTES: Readonly<Record<Matiere, Teintes>> = {
  bois: { fond: '#a5713f', fil: '#3a2620', tache: '#5a3a28', manche: '#bd9160' },
  pierre: { fond: '#9b958c', fil: '#cfc9bd', tache: '#6f685f', manche: '#bd9160' },
  corde: { fond: '#cbb07a', fil: '#ecd9a8', tache: '#8a7048', manche: '#bd9160' },
  fer: { fond: '#62656f', fil: '#a3a8b2', tache: '#94552e', manche: '#a9794a' },
  acier: { fond: '#aeb8c4', fil: '#fbfdff', reflet: '#eaf1f8', tache: '#a8683a', manche: '#9c6b3f' },
  bronze: { fond: '#c08a3e', fil: '#f7dc94', reflet: '#eebf66', tache: '#5f9a80', manche: '#9c6b3f' },
  mithril: { fond: '#dcebea', fil: '#ffffff', reflet: '#ffffff', tache: '#a9bfc4', manche: '#d3b482' },
  runite: { fond: '#36415e', fil: '#7fb2ee', reflet: '#5a8bd2', tache: '#232a40', manche: '#6b4632' },
};
/** Métaux qui gardent un peu d'éclat la nuit. */
const BRILLE: ReadonlySet<Matiere> = new Set<Matiere>(['bronze', 'mithril', 'runite']);
export const brille = (m: Matiere): boolean => BRILLE.has(m);
export const estMetal = (m: Matiere): boolean => m !== 'bois' && m !== 'pierre' && m !== 'corde';

export interface Pinceau {
  ctx: Ctx;
  env: Pick<Env, 'nuit' | 'metal'>;
  m: Matiere;
  g: number;
  /** 0 neuf, 1 émoussé, 2 ébréché, 3 à bout. */
  usure: number;
  /** Contour, en mètres du dessin. */
  e: number;
  /** Longueur du manche en part de la vraie, et son épaisseur en plus : raccourci, l'outil se lit en petit. */
  court: number;
  gros: number;
}
/** Paliers d'usure, à partir de 0..1. */
export const palier = (usure = 0): number => (usure >= 0.85 ? 3 : usure >= 0.5 ? 2 : usure >= 0.2 ? 1 : 0);

export const teintesDe = (p: Pinceau): Teintes => {
  const t = TEINTES[p.m];
  if (!BRILLE.has(p.m)) return t;
  const vif = (c: string): string => eclatMetal(c, p.env, 0.45);
  return { ...t, fond: vif(t.fond), fil: vif(t.fil), reflet: t.reflet && vif(t.reflet) };
};
/** Couleur sans éclat : dans la passe des reflets de nuit, tout ce qui n'est pas métal est noir. */
export const mat = (p: Pinceau, c: string): string => (p.env.metal ? eclatMetal('#000000', { ...p.env, metal: 'noir' }) : c);

export const v = (...pts: (readonly [number, number])[]): Vec[] => pts.map(([x, y]) => ({ x, y }));

/** Trait encré : matière, puis filet clair. */
export function cordon(p: Pinceau, pts: readonly Vec[], w: number, teinte: string, ferme = false): void {
  filet(p.ctx, pts, PALETTE.encre, w + p.e * 1.5, ferme);
  filet(p.ctx, pts, teinte, w, ferme);
  filet(p.ctx, pts.map((q) => ({ x: q.x - w * 0.16, y: q.y - w * 0.18 })), alpha(eclaircir(teinte, 0.55), 0.8), w * 0.28, ferme);
}

/** Manche de bois ; usé, il se fend, puis on le rafistole d'une corde. */
export function manche(p: Pinceau, pts: readonly Vec[], ep: number): void {
  const w = ep * p.gros;
  const c = varierDe(TEINTES[p.m].manche, hacher(p.g, 7), hacher(p.g, 8), 0.1);
  const { ctx } = p;
  filet(ctx, pts, PALETTE.encre, w + p.e * 1.5);
  filet(ctx, pts, assombrir(c, 0.16), w);
  filet(ctx, pts.map((q) => ({ x: q.x - w * 0.12, y: q.y - w * 0.16 })), eclaircir(c, 0.3), w * 0.38);
  // Un point de la moitié du pied (t de 0 à 1), écarté de `d` : il suit les manches courbes.
  const en = (t: number, d: number): Vec => {
    const k = Math.min(0.999, t * 0.55) * (pts.length - 1);
    const [a, b] = [pts[Math.floor(k)]!, pts[Math.floor(k) + 1]!];
    const u = k - Math.floor(k);
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: a.x + (b.x - a.x) * u - ((b.y - a.y) / l) * d, y: a.y + (b.y - a.y) * u + ((b.x - a.x) / l) * d };
  };
  if (p.usure >= 2) {
    // La fente court dans le fil, deux échardes s'en détachent.
    filet(ctx, [0.1, 0.25, 0.4, 0.56, 0.72].map((t, i) => en(t, w * [0.1, 0, -0.1, 0, 0.16][i]!)), alpha(PALETTE.encre, 0.9), p.e * 0.8);
    filet(ctx, [en(0.38, w * 0.4), en(0.5, w * 0.85)], PALETTE.encre, p.e * 0.9);
  }
  if (p.usure >= 3) for (const t of [0.52, 0.6, 0.68]) {
    filet(ctx, [en(t, -w * 0.75), en(t + 0.02, w * 0.75)], PALETTE.encre, w * 0.42 + p.e);
    filet(ctx, [en(t, -w * 0.75), en(t + 0.02, w * 0.75)], '#d9c08a', w * 0.42);
  }
}

/** Mord le tranchant : des brèches taillées vers le cœur de la pièce. */
function ebrecher(p: Pinceau, fil: readonly Vec[], coeur: Vec, taille: number): Vec[] {
  const nb = [0, 1, 2, 3][p.usure]!;
  if (!nb || fil.length < 2) return [...fil];
  const pts: Vec[] = [];
  const cumul = [0];
  for (let i = 1; i < fil.length; i++) cumul.push(cumul[i - 1]! + Math.hypot(fil[i]!.x - fil[i - 1]!.x, fil[i]!.y - fil[i - 1]!.y));
  const L = cumul[cumul.length - 1]!;
  const en = (s: number): Vec => {
    let i = 1;
    while (i < fil.length - 1 && cumul[i]! < s) i++;
    const t = (s - cumul[i - 1]!) / (cumul[i]! - cumul[i - 1]! || 1);
    return { x: fil[i - 1]!.x + (fil[i]!.x - fil[i - 1]!.x) * t, y: fil[i - 1]!.y + (fil[i]!.y - fil[i - 1]!.y) * t };
  };
  let s0 = 0;
  for (let k = 0; k < nb; k++) {
    const s = L * ((k + 0.5 + (hacher(p.g, k, 31) - 0.5) * 0.5) / nb);
    const w = Math.min(L * 0.12, taille * (0.045 + 0.012 * p.usure) * (0.6 + 0.8 * hacher(p.g, k, 32)));
    const c = en(s);
    const d = Math.hypot(coeur.x - c.x, coeur.y - c.y) || 1;
    const f = Math.min(d * 0.45, w * 1.15);
    for (let i = 0; i < 6; i++) pts.push(en(s0 + ((s - w - s0) * i) / 6));
    const creux = (u: number, q: number): Vec => {
      const b = en(s + u * w);
      return { x: b.x + ((coeur.x - c.x) / d) * f * q, y: b.y + ((coeur.y - c.y) / d) * f * q };
    };
    pts.push(en(s - w), creux(-0.45, 0.75), creux(0.05, 1), creux(0.6, 0.55), en(s + w));
    s0 = s + w;
  }
  for (let i = 1; i <= 6; i++) pts.push(en(s0 + ((L - s0) * i) / 6));
  return pts;
}

export interface OptionsLame {
  /** Creux au milieu (pelle). */
  creux?: boolean;
  /** Ce qui frappe s'écrase plus qu'il ne s'ébrèche. */
  mousse?: boolean;
  /** Dents de silex le long du tranchant, sur une lame de bois. */
  silex?: boolean;
}

/** Pièce qui travaille. `dos` puis `fil` font le tour ; `fil` est le tranchant (ou les pointes, ou la panne). */
export function lame(p: Pinceau, dos: readonly Vec[], fil: readonly Vec[], o: OptionsLame = {}): void {
  const { ctx, g, e } = p;
  const t = teintesDe(p);
  const b0 = boite([...dos, ...fil]);
  const taille = Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0);
  const contour = [...dos, ...fil];
  // Largeur vraie de la lame, même cintrée : l'aire sur la moitié du tour.
  const aire = Math.abs(contour.reduce((s, q, i) => { const r = contour[(i + 1) % contour.length]!; return s + q.x * r.y - r.x * q.y; }, 0)) / 2;
  const tour = contour.reduce((s, q, i) => { const r = contour[(i + 1) % contour.length]!; return s + Math.hypot(r.x - q.x, r.y - q.y); }, 0);
  const petit = (aire / tour) * 2.6;
  const tous = [...dos, ...fil];
  const coeur = { x: tous.reduce((s, q) => s + q.x, 0) / tous.length, y: tous.reduce((s, q) => s + q.y, 0) / tous.length };
  const f = ebrecher(p, fil, coeur, taille * (o.mousse ? 0.45 : 1));
  const forme = [...dos, ...f];
  const c = varierDe(t.fond, hacher(g, 1), 0.5, p.m === 'mithril' ? 0.02 : 0.06);
  ombreContact(ctx, forme, e * 1.4, 0.5);
  remplir(ctx, forme, c);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  if (t.reflet) {
    // Le métal poli prend une bande de ciel en biais.
    const [x0, x1, y0, y1] = [b0.x0, b0.x1, b0.y0, b0.y1];
    for (const [u, w, a] of [[0.3, 0.17, p.m === 'runite' ? 0.55 : 0.9], [0.56, 0.05, 0.7]] as const) {
      const x = x0 + (x1 - x0) * u;
      const l = (x1 - x0) * w;
      const k = (y1 - y0) * 0.35;
      remplir(ctx, v([x + k, y0], [x + k + l, y0], [x + l - k, y1], [x - k, y1]), alpha(t.reflet, a * (1 - p.usure * 0.22)));
    }
  }
  if (p.m === 'bois') for (let i = 0; i < 7; i++) {
    const [a, q] = [dos[Math.floor(hacher(g, i, 3) * dos.length)]!, f[Math.floor(hacher(g, i, 4) * f.length)]!];
    filet(ctx, [a, q], alpha(assombrir(c, 0.5), 0.35), e * 0.4);
  }
  if (p.m === 'pierre') {
    // Éclats de taille : facettes claires et sombres.
    for (let i = 0; i < 9; i++) {
      const [x, y] = [b0.x0 + hacher(g, i, 5) * (b0.x1 - b0.x0), b0.y0 + hacher(g, i, 6) * (b0.y1 - b0.y0)];
      const r = petit * (0.16 + 0.14 * hacher(g, i, 7));
      remplir(ctx, ovale(x, y, r, r * 0.7, g + i, 0.25, i, 6), alpha(i % 2 ? '#d5cfc3' : '#6f6a64', 0.4));
    }
  }
  if (fil.length > 1) {
    const terne = p.usure ? 0.55 : 1;
    if (p.m === 'bois') {
      filet(ctx, f, alpha(t.fil, 0.5), petit * 0.3);
      filet(ctx, f, alpha(t.fil, 0.75), petit * 0.13);
    } else {
      filet(ctx, f, alpha(t.fil, 0.45 * terne), petit * 0.52);
      filet(ctx, f, alpha(t.fil, 0.95 * terne), petit * 0.28);
    }
  }
  if (p.m === 'mithril' || p.m === 'runite') {
    // Un filet gravé court au dos : le signe des métaux rares.
    const grave = dos.map((q) => ({ x: coeur.x + (q.x - coeur.x) * 0.72, y: coeur.y + (q.y - coeur.y) * 0.72 }));
    filet(ctx, grave, alpha(p.m === 'mithril' ? mat(p, '#6f9fb4') : t.fil, 0.9), Math.max(e * 0.45, petit * 0.035));
  }
  if (p.usure) for (let i = 0; i < p.usure * 4; i++) {
    // Rouille, vert-de-gris ou simples rayures.
    const [x, y] = [b0.x0 + hacher(g, i, 11) * (b0.x1 - b0.x0), b0.y0 + hacher(g, i, 12) * (b0.y1 - b0.y0)];
    const r = petit * (0.07 + 0.045 * p.usure) * (0.6 + hacher(g, i, 13));
    if (p.m === 'mithril' || p.m === 'runite') filet(ctx, v([x - r, y - r * 0.6], [x + r, y + r * 0.6]), mat(p, t.tache), e * 0.35);
    else remplir(ctx, ovale(x, y, r, r * 0.75, g + i, 0.25, i, 9), alpha(mat(p, t.tache), 0.62));
  }
  ctx.restore();
  if (o.creux) ombreInterne(ctx, forme, petit * 0.24, 0.42);
  biseau(ctx, forme, petit * 0.09, p.m === 'mithril' ? 0.6 : 0.95);
  contourEncre(ctx, forme, { ep: e, graine: g });
  if (o.silex && p.m === 'bois') {
    const n = 11;
    for (let i = 0; i < n; i++) {
      if (p.usure && hacher(g, i, 14) < p.usure * 0.2) continue;
      const k = ((i + 0.5) / n) * (fil.length - 1);
      const [a, b] = [fil[Math.floor(k)]!, fil[Math.min(fil.length - 1, Math.floor(k) + 1)]!];
      const w = k - Math.floor(k);
      const q = { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w };
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const d = rectangle(q.x, q.y, taille * 0.075, taille * 0.05, angle + 0.15);
      remplir(ctx, d, i % 2 ? '#d8d2c6' : '#aaa49a');
      contourEncre(ctx, d, { ep: e * 0.6, graine: i });
    }
  }
}

/** Emmanchement : lien de corde croisé sur la pierre ou le bois, virole de métal ailleurs. */
export function lien(p: Pinceau, x: number, y: number, l: number, w: number, angle = 0): void {
  const { ctx } = p;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (estMetal(p.m)) {
    const f = rectangle(0, 0, l, w);
    const t = teintesDe(p);
    remplir(ctx, f, p.m === 'mithril' ? t.fond : assombrir(t.fond, 0.2));
    biseau(ctx, f, w * 0.2, 1);
    contourEncre(ctx, f, { ep: p.e * 0.75, graine: p.g });
  } else {
    const brins = [...[-0.4, 0, 0.4].map((k) => v([l * k - l * 0.12, -w / 2], [l * k + l * 0.12, w / 2])), v([-l * 0.45, w / 2], [l * 0.45, -w / 2])];
    for (const [c, k] of [[PALETTE.encre, 1.9], ['#d9c08a', 1]] as const) for (const b of brins) filet(ctx, b, c, l * 0.2 * k);
  }
  ctx.restore();
}

export const arc = (...pts: (readonly [number, number])[]): Vec[] => courbe(v(...pts), 6);
