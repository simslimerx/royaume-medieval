import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, remplir } from '../encre';
import { boite, contourDentele } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { dallesIrregulieres, lisiere, terreBattue } from '../textures';
import { biseau, versLumiere } from '../volume';
import { motifNeige, neigeSur } from './neige';
import { type Axe, contours, decale } from './routes-geometrie';
import { type Etat, verdure } from './saisons';

/** Matières et pinceaux des routes : chacun sert au dessin d'une route seule et à celui des carrefours. */

type Ctx = CanvasRenderingContext2D;

/** Tout ce qui fait une route, sans rien peindre. Lu par son propre dessin et par les carrefours où elle passe. */
export interface Route {
  type: string;
  axe: Axe;
  /** Demi-largeur au sol, et retrait de la chaussée derrière son bord. */
  w: number;
  retrait: number;
  ondule: number;
  graine: number;
  modele: number;
  /** Teinte de la terre, du gravier ou des pavés. */
  teinte: string;
  /** Teinte des pierres de rive ou de la bordure. */
  rive: string;
  /** Pavés ; `rang` : du plus humble au plus noble, pour ranger les routes d'un carrefour. */
  rang: 0 | 1 | 2;
  ornieres: Vec[][];
  /** Force du creux des ornières ; 0 : bandes polies des pavés. */
  creux: number;
  touffes: Touffe[];
  /** Où la neige se tasse, et sur quelle largeur. */
  nids: Vec[][];
  epNids: number;
}
export interface Touffe extends Vec {
  r: number;
}

export const GRAINE = 7;
export const DALLAGE = { taille: 0.42, irregularite: 0.55 } as const;

/** Touffes d'herbe au milieu de la terre battue, par paquets. */
const touffesDe = (axe: Axe, graine: number): Touffe[] =>
  axe.pts.flatMap((p, i) => Array.from({ length: 11 }, (_, k) => {
    const m = axe.normales[i]!;
    const [e, s] = [(hacher(i, k, graine, 1) - 0.5) * 0.42, (hacher(i, k, graine, 2) - 0.5) * 0.5];
    return { x: p.x + m.x * e + m.y * s, y: p.y + m.y * e - m.x * s, r: 0.03 + 0.05 * hacher(i, k, graine, 3), u: bruit1(i * 0.3, graine + 5) };
  })).filter((q) => q.u > -0.55);

export function decrireRoute(type: string, axe: Axe, largeur: number, graine: number, modele: number): Route {
  const w = largeur / 2;
  const commun = { type, axe, w, graine, modele, ornieres: ornieres(axe, graine) };
  if (type === 'route_terre') {
    const touffes = modele === 1 ? touffesDe(axe, graine) : [];
    return { ...commun, retrait: 0.19, ondule: 0.12, teinte: melanger(PALETTE.terre, PALETTE.terreClaire, 0.55), rive: '', rang: 0, creux: 1, touffes, nids: touffes.length ? [...commun.ornieres, axe.pts] : commun.ornieres, epNids: 0.27 };
  }
  if (type === 'route_gravier') {
    const teinte = modele === 0 ? '#c9b48c' : '#aaa69f';
    return { ...commun, retrait: 0.2, ondule: 0.05, teinte, rive: eclaircir(teinte, 0.12), rang: 1, creux: 0.55, touffes: [], nids: commun.ornieres, epNids: 0.24 };
  }
  const [teinte, rive] = modele === 0 ? ([PALETTE.pave, PALETTE.pierreClaire] as const) : (['#9d9a9c', '#c3bfba'] as const);
  return { ...commun, retrait: 0.27, ondule: 0, teinte, rive, rang: 2, creux: 0, touffes: [], nids: [-1, 1].map((s) => decale(axe, (i) => s * (w - 0.33 + (axe.ecart?.[i] ?? 0)))), epNids: 0.2 };
}

/** Fond d'une chaussée : terre battue, ou terre sous le gravier. Les pavés ont le leur. */
export const peindreFond = (ctx: Ctx, poly: readonly Vec[], r: Route): void =>
  terreBattue(ctx, poly, r.rang ? { graine: GRAINE, teinte: assombrir(r.teinte, 0.14), usure: 0 } : { graine: GRAINE, teinte: r.teinte, usure: 0.3 });

export const peindrePaves = (ctx: Ctx, poly: readonly Vec[], r: Route): void => dallesIrregulieres(ctx, poly, { graine: GRAINE, teinte: r.teinte, ...DALLAGE, mousse: 0, usure: 0.35 });

/** Marques du passage : ornières creusées, ou bandes à peine plus claires sur les pavés. */
export function peindrePassage(ctx: Ctx, r: Route): void {
  if (r.creux) creuser(ctx, r.ornieres, r.rang ? assombrir(r.teinte, 0.1) : r.teinte, r.creux);
  else for (const [ep, a] of [[0.5, 0.07], [0.3, 0.08]] as const) trainer(ctx, r.ornieres, alpha(PALETTE.jour, a), ep);
}

export function peindreTouffes(ctx: Ctx, touffes: readonly Touffe[], etat: Etat | null): void {
  if (!touffes.length) return;
  for (const [k, c] of [[1.35, assombrir(PALETTE.herbeFoncee, 0.35)], [1, PALETTE.herbeFoncee], [0.62, PALETTE.herbe]] as const) {
    ctx.beginPath();
    for (const q of touffes) {
      const [x, y] = [q.x - (1 - k) * 0.03, q.y - (1 - k) * 0.04];
      ctx.moveTo(x + q.r * k, y);
      ctx.arc(x, y, q.r * k, 0, 7);
    }
    ctx.fillStyle = verdure(c, etat);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- Pinceaux

export function trainer(ctx: Ctx, lignes: readonly (readonly Vec[])[], couleur: string | CanvasPattern, ep: number, dx = 0, dy = 0): void {
  ctx.beginPath();
  for (const l of lignes) l.forEach((p, i) => (i ? ctx.lineTo(p.x + dx, p.y + dy) : ctx.moveTo(p.x + dx, p.y + dy)));
  ctx.strokeStyle = couleur;
  ctx.lineWidth = ep;
  ctx.stroke();
}

/** Deux ornières, à l'écart des roues d'une charrette, qui serpentent un peu. */
export const ornieres = (axe: Axe, graine: number): Vec[][] => [-0.62, 0.62].map((e, k) => decale(axe, (i) => e + 0.09 * bruit1(i * 0.35, graine + k) + 0.05 * bruit1(i * 1.1, graine + 3)));

export function creuser(ctx: Ctx, lignes: readonly (readonly Vec[])[], sol: string, force: number): void {
  const L = versLumiere(ctx);
  for (const [ep, a] of [[0.36, 0.13], [0.26, 0.17], [0.16, 0.2]] as const) trainer(ctx, lignes, alpha(assombrir(sol, 0.7), a * force), ep);
  // Lèvre claire du côté opposé à la lumière, ombre du côté de la lumière : c'est un creux.
  trainer(ctx, lignes, alpha(eclaircir(sol, 0.5), 0.5 * force), 0.035, -L.x * 0.17, -L.y * 0.17);
  trainer(ctx, lignes, alpha(assombrir(sol, 0.6), 0.5 * force), 0.03, L.x * 0.13, L.y * 0.13);
}

/** Neige de la chaussée : quelques plaques, et les creux qui se remplissent. Le sol reste toujours visible. */
export function enneigerChaussee(ctx: Ctx, polys: readonly (readonly Vec[])[], creux: readonly (readonly Vec[])[], epCreux: number, etat: Etat | null, nuit: number): void {
  const n = etat?.neige ?? 0;
  if (n <= 0.002) return;
  // Deux semis de tailles sans rapport : le long d'une route droite, un seul se répéterait à l'œil.
  for (const [taille, k] of [[0.83, 0], [1.37, 9]] as const) neigeSur(ctx, polys, n * 0.2, nuit, { graine: GRAINE + k, taille });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  trainer(ctx, creux, motifNeige(ctx, n * 0.84, nuit, GRAINE + 1, 0.55), epCreux * (0.4 + 0.6 * n));
  ctx.restore();
}

/** Accotement : terre sombre sous l'herbe qui mord, puis la neige, pleine comme dans le pré. */
export function accotement(ctx: Ctx, axe: Axe, w: number, sol: string, graine: number, etat: Etat | null, nuit: number, herbeux = true): void {
  const tours = contours(axe, w).map((c, k) => contourDentele(c, 0.09, graine + k, 0.16));
  ctx.beginPath();
  for (const c of tours) ajouter(ctx, c);
  ctx.fillStyle = assombrir(sol, 0.3);
  ctx.fill('evenodd');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(assombrir(sol, 0.6), 0.22);
  ctx.lineWidth = 0.12;
  ctx.stroke();
  if (herbeux) tours.forEach((c, k) => lisiere(ctx, c, { graine: graine + k, teinte: verdure(PALETTE.herbe, etat) }));
  if (etat && etat.neige > 0.002) {
    ctx.save();
    ctx.lineJoin = 'round';
    trainer(ctx, tours.map((c) => [...c, c[0]!]), motifNeige(ctx, etat.neige * 0.96, nuit, 1, 1.2), 0.42);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- Gravier et bordures

/** Caillou (u, v) d'une grille ancrée sur l'origine du repère. */
export interface Galet extends Vec {
  r: number;
  a: number;
  ton: number;
}
export const PAS_GALETS = 0.115;
export const galet = (u: number, v: number): Vec => ({ x: (u + hacher(u, v, 851)) * PAS_GALETS, y: (v + hacher(u, v, 852)) * PAS_GALETS });
export const formeGalet = (u: number, v: number, p: Vec): Galet => ({ ...p, r: 0.034 + 0.04 * hacher(u, v, 853) ** 1.5, a: hacher(u, v, 854) * 3.14, ton: Math.floor(hacher(u, v, 855) * 3) });

/** Tous les cailloux de la chaussée, à moins de `w` de l'axe. */
export function gravillons(axe: Axe, w: number, utile: (i: number) => boolean = () => true): Galet[] {
  const vus = new Set<string>();
  const res: Galet[] = [];
  axe.pts.forEach((p, i) => {
    if (!utile(i)) return;
    const m = axe.normales[i]!;
    const l = w + (axe.ecart?.[i] ?? 0);
    const b = boite([-1, 1].flatMap((s) => [-0.3, 0.3].map((t) => ({ x: p.x + m.x * l * s + m.y * t, y: p.y + m.y * l * s - m.x * t }))));
    for (let u = Math.floor(b.x0 / PAS_GALETS); u * PAS_GALETS < b.x1; u++) {
      for (let v = Math.floor(b.y0 / PAS_GALETS); v * PAS_GALETS < b.y1; v++) {
        const q = galet(u, v);
        if (Math.abs((q.x - p.x) * m.x + (q.y - p.y) * m.y) > l || Math.abs((q.x - p.x) * m.y - (q.y - p.y) * m.x) > 0.3) continue;
        const cle = `${u},${v}`;
        if (vus.has(cle)) continue;
        vus.add(cle);
        res.push(formeGalet(u, v, q));
      }
    }
  });
  return res;
}

/** Trois tons, un cerne commun, un éclat sur chacun. */
export function peindreGalets(ctx: Ctx, liste: readonly Galet[], teinte: string): void {
  const lots = [new Path2D(), new Path2D(), new Path2D()] as const;
  const eclats = new Path2D();
  for (const { x, y, r, a, ton } of liste) {
    const lot = lots[ton]!;
    lot.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    lot.ellipse(x, y, r, r * 0.72, a, 0, 6.2832);
    eclats.moveTo(x - r * 0.05, y - r * 0.28);
    eclats.arc(x - r * 0.25, y - r * 0.28, r * 0.3, 0, 7);
  }
  ctx.strokeStyle = alpha(assombrir(teinte, 0.72), 0.8);
  ctx.lineWidth = 0.022;
  for (const l of lots) ctx.stroke(l);
  [assombrir(teinte, 0.18), teinte, eclaircir(teinte, 0.35)].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.fill(lots[k]!);
  });
  ctx.fillStyle = alpha(PALETTE.jour, 0.55);
  ctx.fill(eclats);
}

/** Pierres de rive, posées bout à bout le long de la chaussée ; `droites` = bordures taillées. */
export function bordure(axe: Axe, d0: number, large: number, pas: number, graine: number, droites: boolean): { p: Vec[]; g: number }[] {
  // Aux coins d'un carrefour, la chaussée s'évase : les pierres de rive s'y arrêtent, entières.
  const libre = (i: number, cote: number): boolean => !axe.evase || Math.max(axe.evase[cote > 0 ? 0 : 1][i]!, axe.evase[cote > 0 ? 0 : 1][i + 1]!) < 0.05;
  const res: { p: Vec[]; g: number }[] = [];
  const cumul = [0];
  for (let i = 1; i < axe.pts.length; i++) cumul.push(cumul[i - 1]! + Math.hypot(axe.pts[i]!.x - axe.pts[i - 1]!.x, axe.pts[i]!.y - axe.pts[i - 1]!.y));
  const total = cumul[cumul.length - 1]!;
  const ecart = axe.ecart;
  for (const cote of [-1, 1]) {
    let i = 0;
    const point = (s: number, d: number): Vec => {
      while (i > 0 && cumul[i]! > s) i--;
      while (i < cumul.length - 2 && cumul[i + 1]! < s) i++;
      const t = (s - cumul[i]!) / (cumul[i + 1]! - cumul[i]! || 1);
      const [a, b, m, n] = [axe.pts[i]!, axe.pts[i + 1]!, axe.normales[i]!, axe.normales[i + 1]!];
      const e = (ecart ? d + ecart[i]! + (ecart[i + 1]! - ecart[i]!) * t : d) * cote;
      return { x: a.x + (b.x - a.x) * t + (m.x + (n.x - m.x) * t) * e, y: a.y + (b.y - a.y) * t + (m.y + (n.y - m.y) * t) * e };
    };
    const nb = Math.max(1, Math.round(total / pas));
    for (let k = 0; k < nb; k++) {
      const h = (j: number): number => hacher(k, cote, graine, j) - 0.5;
      const jeu = droites ? 0.02 : 0.05;
      const [s0, s1] = [(k / nb) * total + jeu * (0.5 + h(1)), ((k + 1) / nb) * total - jeu * (0.5 + h(2))];
      const [a, b] = [d0 + (droites ? 0 : h(3) * 0.08), d0 + large * (1 + (droites ? 0 : h(4) * 0.5))];
      if (axe.evase) {
        point(s0, 0);
        const debut = i;
        point(s1, 0);
        if (!libre(debut, cote) || !libre(i, cote)) continue;
      }
      const c = droites ? 0.03 : large * 0.3;
      res.push({ g: k * 7 + cote, p: [point(s0 + c, a), point((s0 + s1) / 2, a), point(s1 - c, a), point(s1, a + c), point(s1, b - c), point(s1 - c, b), point((s0 + s1) / 2, b), point(s0 + c, b), point(s0, b - c), point(s0, a + c)] });
    }
  }
  return res;
}

export function peindreBordure(ctx: Ctx, pierres: readonly { p: Vec[]; g: number }[], teinte: string, etat: Etat | null, nuit: number): void {
  ctx.beginPath();
  for (const q of pierres) ajouter(ctx, q.p);
  ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.14);
  for (const l of [0.3, 0.18]) {
    ctx.lineWidth = l;
    ctx.stroke();
  }
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = TRAIT.moyen * 1.5;
  ctx.stroke();
  for (const q of pierres) {
    remplir(ctx, q.p, varierDe(teinte, hacher(q.g, 861), hacher(q.g, 862), 0.13));
    biseau(ctx, q.p, 0.045, 0.9);
  }
  // Un peu de pierre reste à nu : la bordure guide l'œil même au cœur de l'hiver.
  if (etat) neigeSur(ctx, pierres.map((q) => q.p), etat.neige * 0.72, nuit, { graine: 3, taille: 0.5 });
}

