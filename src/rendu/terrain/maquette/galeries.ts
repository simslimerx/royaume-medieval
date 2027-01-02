import type { Roche } from '../../../carte/contrat';
import { hacher } from '../../alea';
import type { Lumiere, Vec } from '../../contrat';
import { TRAIT, contourEncre, polygoneEncre, remplir } from '../../encre';
import { courbe, ovale, rectangle } from '../../formes';
import { lumiereFlamme } from '../../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../../palette';
import { biseau, ombreContact } from '../../volume';
import { palier } from '../bruit';
import { dessinerDeblais, dessinerRails, dessinerWagonnet } from '../mine';
import { MATIERES } from '../teintes';
import { ROCHE } from '../champs';
import { ROCHES } from '../../../carte/contrat';

type Ctx = CanvasRenderingContext2D;

/** Galeries d'une mine, vues comme si la roche s'effaçait. Elles s'allongent avec l'avancement. */

interface Galerie {
  axe: Vec[];
  /** Mètres creusés dans toute la mine quand celle-ci commence. */
  debut: number;
  largeur: number;
  /** Rayon de la salle au bout, en mètres. */
  salle: number;
  rails: boolean;
}

const v = (...p: [number, number][]): Vec[] => p.map(([x, y]) => ({ x, y }));
const longueur = (l: readonly Vec[]): number => l.reduce((s, p, i) => (i ? s + Math.hypot(p.x - l[i - 1]!.x, p.y - l[i - 1]!.y) : 0), 0);

export const SEUIL_MINE: Vec = { x: 16.4, y: 20.7 };

const GALERIES: readonly Galerie[] = [
  { axe: courbe(v([16.4, 20], [16.1, 17.4], [14.6, 15], [14.4, 12.2], [15.4, 9.4], [15.2, 6.2]), 8), debut: 0, largeur: 1.7, salle: 1.7, rails: true },
  { axe: courbe(v([14.6, 15], [11.8, 14.5], [9.2, 15.4], [6.4, 14.6]), 8), debut: 7, largeur: 1.5, salle: 1.8, rails: true },
  { axe: courbe(v([14.4, 12.4], [17.2, 12.2], [19.6, 13.4], [22, 12.6]), 8), debut: 11, largeur: 1.5, salle: 1.6, rails: false },
  { axe: courbe(v([9.6, 15.3], [8.6, 12.6], [9.4, 10], [8.2, 7.4]), 8), debut: 14.5, largeur: 1.3, salle: 1.5, rails: false },
  { axe: courbe(v([15.4, 9.2], [18, 8.6], [20, 6.6], [22.4, 6.4]), 8), debut: 17.5, largeur: 1.3, salle: 1.5, rails: false },
];
const TOTAL = Math.max(...GALERIES.map((g) => g.debut + longueur(g.axe) + 2));

/** Filons : un par métal, là où la mine finit par arriver. */
const FILONS: readonly { axe: Vec[]; teinte: string }[] = [
  { axe: v([3.4, 12.4], [5, 13.6], [6.6, 15.6], [7.6, 17.6]), teinte: '#e6b63f' },
  { axe: v([20.6, 15], [21.8, 13.4], [23.4, 12], [24.4, 10]), teinte: '#c9743f' },
  { axe: v([6.6, 4.8], [8, 6.6], [9.6, 7.8], [11.2, 8]), teinte: '#9a5d52' },
  { axe: v([13, 4], [15, 5], [17, 5.4], [18.6, 4.4]), teinte: '#dfe4ea' },
  { axe: v([20.4, 5], [22.2, 5.8], [23.8, 7.2]), teinte: '#4f9e86' },
];

/** Début d'une ligne, sur `l` mètres. */
function troncon(axe: readonly Vec[], l: number): Vec[] {
  const r: Vec[] = [axe[0]!];
  for (let i = 1; i < axe.length && l > 0; i++) {
    const [a, b] = [axe[i - 1]!, axe[i]!];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const t = Math.min(1, l / d);
    r.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    l -= d;
  }
  return r;
}
/** Point et direction à `s` mètres du départ. */
export function surLigne(axe: readonly Vec[], s: number): { p: Vec; angle: number } {
  for (let i = 1; i < axe.length; i++) {
    const [a, b] = [axe[i - 1]!, axe[i]!];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (s <= d || i === axe.length - 1) return { p: { x: a.x + ((b.x - a.x) * s) / d, y: a.y + ((b.y - a.y) * s) / d }, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    s -= d;
  }
  return { p: axe[0]!, angle: 0 };
}

interface Creusee extends Galerie {
  l: number;
  trace: Vec[];
  /** Rayon actuel de la salle. */
  r: number;
}
function creusees(avancement: number): Creusee[] {
  const fait = avancement * TOTAL;
  return GALERIES.flatMap((g) => {
    const total = longueur(g.axe);
    const l = Math.min(total, fait - g.debut);
    return l > 0.15 ? [{ ...g, l, trace: troncon(g.axe, l), r: g.salle * palier(total, total + 2, fait - g.debut) }] : [];
  });
}

/** Contour d'une galerie, aux parois bosselées. */
function parois(g: Creusee, marge: number): Vec[] {
  const [gauche, droite]: [Vec[], Vec[]] = [[], []];
  const n = Math.max(2, Math.ceil(g.l / 0.35));
  for (let i = 0; i <= n; i++) {
    const { p, angle } = surLigne(g.axe, (g.l * i) / n);
    // La bosse dépend de la place le long de la galerie, pas de sa longueur : les parois déjà creusées ne bougent pas.
    const s = Math.round((g.l * i) / n / 0.35);
    const w = g.largeur / 2 + marge;
    const [h1, h2] = [w + (hacher(s, g.debut, 1) - 0.5) * 0.3, w + (hacher(s, g.debut, 2) - 0.5) * 0.3];
    gauche.push({ x: p.x + Math.sin(angle) * h1, y: p.y - Math.cos(angle) * h1 });
    droite.push({ x: p.x - Math.sin(angle) * h2, y: p.y + Math.cos(angle) * h2 });
  }
  return [...gauche, ...droite.reverse()];
}

function formes(liste: readonly Creusee[], marge: number): Vec[][] {
  return liste.flatMap((g) => {
    const bout = g.trace[g.trace.length - 1]!;
    return [parois(g, marge), ovale(bout.x, bout.y, Math.max(g.r, g.largeur * 0.46) + marge, Math.max(g.r * 0.86, g.largeur * 0.46) + marge, g.debut + 3, 0.09, 0, 26)];
  });
}
const chemin = (ctx: Ctx, polys: readonly (readonly Vec[])[]): void => {
  ctx.beginPath();
  for (const p of polys) {
    p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
  }
};

/** Sol creusé, paroi en relief, ombre au pied : commun aux galeries et aux pièces en cours de creusement. */
export function peindreCreux(ctx: Ctx, bord: readonly (readonly Vec[])[], sol: readonly (readonly Vec[])[], teinteRoche: string, teinteSol: string): void {
  ctx.save();
  ctx.lineJoin = 'round';
  // Tranche de la roche : claire, cernée d'encre dehors comme dedans.
  chemin(ctx, bord);
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.fillStyle = teinteRoche;
  ctx.fill();
  chemin(ctx, sol);
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fillStyle = teinteSol;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.13);
  for (const l of [0.25, 0.5, 0.8, 1.1]) {
    chemin(ctx, sol.map((p) => p.map((q) => ({ x: q.x + 0.12, y: q.y + 0.18 }))));
    ctx.lineWidth = l;
    ctx.stroke();
  }
  ctx.restore();
}

/** Petits cailloux et taches du sol, partout où il est déjà creusé. */
function cailloux(ctx: Ctx, polys: readonly (readonly Vec[])[], teinte: string): void {
  ctx.save();
  chemin(ctx, polys);
  ctx.clip();
  const [clair, sombre] = [new Path2D(), new Path2D()];
  for (let j = 0; j < 62; j++) {
    for (let i = 0; i < 78; i++) {
      const h = hacher(i, j, 61);
      if (h > 0.42) continue;
      const [x, y, r] = [(i + hacher(i, j, 62)) * 0.34, (j + hacher(i, j, 63)) * 0.34, 0.03 + 0.05 * hacher(i, j, 64)];
      const p = h < 0.2 ? clair : sombre;
      p.moveTo(x + r, y);
      p.ellipse(x, y, r, r * 0.75, 0, 0, 7);
    }
  }
  ctx.fillStyle = alpha(eclaircir(teinte, 0.4), 0.7);
  ctx.fill(clair);
  ctx.fillStyle = alpha(assombrir(teinte, 0.45), 0.5);
  ctx.fill(sombre);
  ctx.restore();
}

/** Tout ce qu'on voit sous la roche, à l'avancement donné. `temps` en secondes : les wagonnets roulent. */
export function dessinerGaleries(ctx: Ctx, avancement: number, roche: Roche, temps: number): void {
  const liste = creusees(avancement);
  if (!liste.length) return;
  const tons = MATIERES[ROCHE + ROCHES.indexOf(roche)]![0];
  const bouts = liste.map((g) => ({ p: g.trace[g.trace.length - 1]!, r: g.r }));
  const pres = (p: Vec): number => Math.max(...liste.map((g) => palier(3.4, 1.6, Math.min(...g.trace.filter((_, i) => i % 3 === 0 || i === g.trace.length - 1).map((q) => Math.hypot(q.x - p.x, q.y - p.y))) - g.r)));

  // Filons dans la masse : on les découvre en s'en approchant.
  for (const [k, f] of FILONS.entries()) {
    const l = longueur(f.axe);
    for (let s = 0; s < l; s += 0.21) {
      const { p, angle } = surLigne(f.axe, s);
      const e = (hacher(k, s, 1) - 0.5) * 0.75;
      const q = { x: p.x - Math.sin(angle) * e, y: p.y + Math.cos(angle) * e };
      const vu = pres(q);
      if (vu < 0.05) continue;
      const r = (0.1 + 0.13 * hacher(k, s, 2)) * vu;
      const t = varierDe(f.teinte, hacher(k, s, 3), 0.5, 0.14);
      polygoneEncre(ctx, ovale(q.x, q.y, r * 1.3, r * 0.85, k + s * 9, 0.2, angle + hacher(k, s, 4), 7), t, { ep: TRAIT.fin * 1.2, graine: s * 7 });
      if (hacher(k, s, 5) < 0.6) remplir(ctx, ovale(q.x - r * 0.35, q.y - r * 0.25, r * 0.42, r * 0.24, 1, 0.1, angle), eclaircir(t, 0.5));
    }
  }

  const sol = eclaircir(PALETTE.terre, 0.08);
  const dedans = formes(liste, 0);
  peindreCreux(ctx, formes(liste, 0.32), dedans, eclaircir(tons[1], 0.1), sol);
  cailloux(ctx, dedans, sol);
  // Des éclats de filon restent sur le sol des salles.
  for (const [i, g] of liste.entries()) if (g.r > 0.3) for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + i;
    const p = { x: bouts[i]!.p.x + Math.cos(a) * g.r * 0.62, y: bouts[i]!.p.y + Math.sin(a) * g.r * 0.5 };
    polygoneEncre(ctx, ovale(p.x, p.y, 0.1, 0.08, k, 0.2, a, 7), FILONS[[3, 0, 1, 2, 4][i]!]!.teinte, { ep: TRAIT.fin, graine: k });
  }

  for (const g of liste) if (g.rails && g.trace.length > 1) dessinerRails(ctx, g.trace, 3);
  // Étais : un cadre de bois tous les 1,9 m, qu'on voit d'en haut comme une poutre et deux poteaux.
  for (const g of liste) {
    for (let s = 1.3; s < g.l - 0.35; s += 1.9) {
      const { p, angle } = surLigne(g.axe, s);
      const w = g.largeur + 0.34;
      const poutre = rectangle(p.x, p.y, 0.21, w, angle + (hacher(s, g.debut) - 0.5) * 0.1);
      ombreContact(ctx, poutre.map((q) => ({ x: q.x + 0.09, y: q.y + 0.13 })), 0.1, 0.5);
      polygoneEncre(ctx, poutre, varierDe(PALETTE.boisClair, hacher(s, g.debut, 1), 0.5, 0.12), { ep: TRAIT.moyen, graine: s });
      biseau(ctx, poutre, 0.06, 0.9);
      for (const c of [-1, 1]) {
        const q = { x: p.x - Math.sin(angle) * c * (w / 2 - 0.08), y: p.y + Math.cos(angle) * c * (w / 2 - 0.08) };
        polygoneEncre(ctx, rectangle(q.x, q.y, 0.27, 0.27, angle), PALETTE.bois, { ep: TRAIT.moyen, graine: s + c });
      }
    }
  }
  // Déblais au front de taille : c'est là qu'on creuse en ce moment.
  for (const [i, g] of liste.entries()) {
    const total = longueur(g.axe);
    if (g.l >= total && g.r >= g.salle * 0.98) continue;
    const { p, angle } = surLigne(g.axe, Math.max(0.1, g.l - 0.25));
    if (g.l > 1) dessinerDeblais(ctx, p.x - Math.sin(angle) * 0.3, p.y + Math.cos(angle) * 0.3, 0.42, eclaircir(tons[1], 0.1), i + 2);
  }
  for (const l of lanternes(avancement)) lanterne(ctx, l.x, l.y);
  // Wagonnets : l'un monte plein, l'autre redescend vide.
  const voies = liste.filter((g) => g.rails && g.l > 3);
  for (const [i, g] of voies.entries()) {
    const course = g.l - 1.6;
    const t = (temps * 0.55 + i * 3.1) % (course * 2);
    const { p, angle } = surLigne(g.axe, 0.8 + (t < course ? t : course * 2 - t));
    dessinerWagonnet(ctx, p.x, p.y, angle, t < course ? 0 : 0.95, FILONS[i ? 0 : 3]!.teinte, 4 + i);
  }
}

function lanterne(ctx: Ctx, x: number, y: number): void {
  const corps = ovale(x, y, 0.13, 0.13, 2, 0.03);
  ombreContact(ctx, corps, 0.09, 0.5);
  remplir(ctx, corps, PALETTE.fer);
  remplir(ctx, ovale(x, y, 0.08, 0.08, 3, 0.03), PALETTE.vitreEclairee);
  contourEncre(ctx, corps, { ep: TRAIT.fin * 1.3 });
}

function lanternes(avancement: number): Vec[] {
  return creusees(avancement).flatMap((g) => {
    const r: Vec[] = [];
    for (let s = 1.3; s < g.l - 0.4; s += 3.8) {
      const { p, angle } = surLigne(g.axe, s);
      const c = (g.largeur / 2 - 0.2) * (Math.round(s) % 2 ? 1 : -1);
      r.push({ x: p.x - Math.sin(angle) * c, y: p.y + Math.cos(angle) * c });
    }
    if (g.r > g.salle * 0.7) {
      const b = g.trace[g.trace.length - 1]!;
      r.push({ x: b.x + g.r * 0.4, y: b.y - g.r * 0.4 });
    }
    return r;
  });
}
export const lumieresGaleries = (avancement: number, force: number): Lumiere[] => lanternes(avancement).map((p) => lumiereFlamme(p.x, p.y, 3, 0.95 * force));
