import { type MateriauSol, SOLS } from '../../donnees/materiaux';
import type { PontPose } from '../../jeu/contrat';
import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, ligneEncre, polygoneEncre, remplir } from '../encre';
import { type Boite, boite, ovale, rectangle, tourner } from '../formes';
import { dessinerRevetement } from '../maison/sols';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { blocsPierre, planches } from '../textures';
import { biseau, bomber, ombreContact, ombreVolume } from '../volume';
import { bordDe } from './dallages';
import { type MorceauBati, type Plage, faites, fournir, manques, tendre } from './au-metre';
import { neigeSur, surCalque } from './neige';
import { type Etat, etatDe, pendant } from './saisons';

/**
 * Ponts des chemins peints : un tablier droit entre deux rives, qui porte le sol du chemin.
 *
 * Pierre et brique passent sur un pont de pierre à parapets ; planchers, terre et gravier sur un pont de bois : la terre et
 * le gravier y sont un lit retenu entre deux longrines. Aux deux têtes, le sol déborde sur la rive et se fond dans celui du
 * chemin : même matière, même ancrage sur le monde, donc ni marche ni trou.
 */
type Ctx = CanvasRenderingContext2D;

/** Appui du tablier sur chaque rive, au-delà de `a` et de `b` (m). */
const APPUI = 0.7;
/** Longueur du raccord de sol, au-delà du tablier (m). */
const RACCORD = 1.15;
const TRAVEE = { bois: 2.6, pierre: 3.6 } as const;
const HAUTEUR = 0.95;
/** Rien n'est peint à plus de cette distance (m) des bords du passage, ni de ses deux rives. */
export const DEBORD_PONT = 2.1;

export type PontADessiner = Pick<PontPose, 'a' | 'b' | 'largeur' | 'sol' | 'graine'>;
export interface OptionsPont {
  /** Place dans le monde de l'origine du repère où sont donnés `a` et `b` : le sol du pont prolonge alors exactement celui du chemin. (0, 0) si absent. */
  origine?: Vec;
  /** `graine` du dallage de même sol (`Dallage.graine`) ; celle du pont si absente. */
  graineSol?: number;
  /** Pont en chantier : ce que rend `troncons(etat, id)`. Absent ou null : le pont fini, comme toujours. */
  bati?: readonly MorceauBati[] | null;
}

/** Emprise du pont, piles, parapets, ombre et raccords compris, dans le repère de `a` et de `b`. */
export function emprisePont(p: Pick<PontPose, 'a' | 'b' | 'largeur'>): Boite {
  const b = boite([p.a, p.b]);
  const m = p.largeur / 2 + DEBORD_PONT;
  return { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m };
}

/** Structure qui porte ce sol. */
export const structurePont = (sol: string): 'bois' | 'pierre' => {
  const m = SOLS[sol];
  return !m || bordDe(m) === 'bois' || bordDe(m) === 'terre' ? 'bois' : 'pierre';
};

/** Mesures communes, dans le repère du pont : x de 0 à L le long du passage, y en travers. */
interface Mesures {
  L: number;
  W: number;
  angle: number;
  /** Coin de départ : l'about du tablier, côté `a`. */
  o: Vec;
  piles: number[];
  graine: number;
  m: MateriauSol;
  origine: Vec;
  graineSol: number;
}

function moellon(ctx: Ctx, p: readonly Vec[], teinte: string, g: number): void {
  remplir(ctx, p, varierDe(teinte, hacher(g, 1), hacher(g, 2), 0.13));
  biseau(ctx, p, 0.07, 0.9);
  contourEncre(ctx, p, { ep: TRAIT.fin * 1.3, graine: g });
}

const enPont = (ctx: Ctx, q: Mesures, f: () => void): void => {
  ctx.save();
  ctx.translate(q.o.x, q.o.y);
  ctx.rotate(q.angle);
  f();
  ctx.restore();
};

/** Le sol du chemin, dans une forme donnée en repère du pont, mais ancré sur le monde. `ctx` est dans le repère du pont. */
function solMonde(ctx: Ctx, q: Mesures, formes: readonly (readonly Vec[])[], env: Env): void {
  ctx.save();
  ctx.beginPath();
  for (const f of formes) ajouter(ctx, f);
  ctx.clip();
  ctx.rotate(-q.angle);
  ctx.translate(-q.o.x - q.origine.x, -q.o.y - q.origine.y);
  const zone = boite(formes.flat().map((p) => {
    const r = tourner(p, q.angle);
    return { x: r.x + q.o.x + q.origine.x, y: r.y + q.o.y + q.origine.y };
  }));
  dessinerRevetement(ctx, q.m, zone, q.graineSol, env);
  ctx.restore();
}

/** Neige d'un chemin balayé, la même que sur les sols peints. */
function neigeDuChemin(ctx: Ctx, q: Mesures, forme: readonly Vec[], neige: number, nuit: number): void {
  if (neige <= 0.002) return;
  ctx.save();
  ctx.beginPath();
  ajouter(ctx, forme);
  ctx.clip();
  ctx.rotate(-q.angle);
  ctx.translate(-q.o.x - q.origine.x, -q.o.y - q.origine.y);
  const monde = forme.map((p) => {
    const r = tourner(p, q.angle);
    return { x: r.x + q.o.x + q.origine.x, y: r.y + q.o.y + q.origine.y };
  });
  for (const [taille, k] of [[0.83, 0], [1.37, 9]] as const) neigeSur(ctx, [monde], neige * 0.36, nuit, { graine: 41 + k, taille });
  ctx.restore();
}

/** Neige poussée contre un bord du tablier. */
function congere({ L, W, graine }: Mesures, s: number): Vec[] {
  const n = Math.max(8, Math.round(L / 0.35));
  const dedans = Array.from({ length: n + 1 }, (_, i) => {
    const x = 0.45 + ((L - 0.9) * i) / n;
    const effile = Math.min(1, i / 4, (n - i) / 4);
    return { x, y: s * (W / 2 - W * (0.07 + 0.12 * hacher(i, s, graine, 41)) * effile) };
  });
  return [...dedans, { x: L - 0.45, y: (s * W) / 2 }, { x: 0.45, y: (s * W) / 2 }];
}

/** Raccord : le sol sort du pont et se fond peu à peu dans celui de la rive. */
function raccorder(ctx: Ctx, q: Mesures, env: Env, etat: Etat | null, bouts: readonly number[] = [0, 1]): void {
  const { L, W } = q;
  for (const s of bouts) {
    const x = (u: number): number => (s ? L - u : u);
    // Un peu plus étroit au loin : il ne mord pas sur la bordure du chemin.
    const demi = (u: number): number => W / 2 - 0.02 - 0.24 * Math.min(1, W / 1.6) * Math.max(0, -u / RACCORD);
    const n = 12;
    const cote = (c: number): Vec[] => Array.from({ length: n + 1 }, (_, i) => {
      const u = 0.5 - ((0.5 + RACCORD) * i) / n;
      return { x: x(u), y: c * (demi(u) + (i > 3 ? (hacher(i, c, q.graine, s) - 0.5) * 0.07 : 0)) };
    });
    const forme = [...cote(-1), ...cote(1).reverse()];
    const b = boite(forme);
    surCalque(ctx, { x0: b.x0 - 0.1, y0: b.y0 - 0.1, x1: b.x1 + 0.1, y1: b.y1 + 0.1 }, (c) => {
      solMonde(c, q, [forme], env);
      neigeDuChemin(c, q, forme, etat?.neige ?? 0, env.nuit);
      c.globalCompositeOperation = 'destination-in';
      const g = c.createLinearGradient(x(-RACCORD), 0, x(0.45), 0);
      // Fondu des deux bouts : ni bord sur la rive, ni liseré sur le tablier.
      for (const [k, v] of [[0, 0], [0.28, 0.55], [0.62, 1], [0.76, 1], [1, 0]] as const) g.addColorStop(k, `rgba(0,0,0,${v})`);
      c.fillStyle = g;
      c.fillRect(b.x0 - 1, b.y0 - 1, b.x1 - b.x0 + 2, b.y1 - b.y0 + 2);
    });
  }
}

/** Ombre du pont sur l'eau et le pied des rives : elle suit le soleil, et bleuit sur la neige. */
function ombrePont(ctx: Ctx, q: Mesures, env: Env): void {
  const h = 0.85;
  const debord = structurePont(q.m.id) === 'pierre' ? 0.68 : 0.3;
  const forme = rectangle(q.L / 2, 0, q.L - APPUI * 1.1, q.W + debord).map((p) => {
    const r = tourner(p, q.angle);
    return { x: r.x + q.o.x + env.ombre.dx * h, y: r.y + q.o.y + env.ombre.dy * h };
  });
  const f = 0.34 * Math.max(0.35, env.ombre.force);
  remplir(ctx, forme, alpha(PALETTE.fondOmbre, f));
  ombreContact(ctx, forme, 0.3, f);
}

// ---------------------------------------------------------------- Pierre

const tonPierre = (): string => eclaircir(PALETTE.pierre, 0.12);

function dessousPierre(ctx: Ctx, q: Mesures, neige: number, nuit: number): void {
  const { L, W, piles, graine } = q;
  const ton = tonPierre();
  const D = W / 2 + 0.34;
  const enneigees: Vec[][] = [];
  // Avant-becs : chaque pile fend le courant des deux côtés. Ils maigrissent avec le pont.
  const k = Math.min(1, 0.45 + W * 0.28);
  for (const [i, x] of piles.entries()) {
    for (const s of [-1, 1]) {
      const bec = [{ x: x - 0.62 * k, y: s * D * 0.92 }, { x: x - 0.5 * k, y: s * (D + 0.3 * k) }, { x, y: s * (D + 0.85 * k) }, { x: x + 0.5 * k, y: s * (D + 0.3 * k) }, { x: x + 0.62 * k, y: s * D * 0.92 }];
      ombreContact(ctx, bec, 0.18, 0.5);
      contourEncre(ctx, bec.map((p) => ({ x: x + (p.x - x) * 1.22, y: p.y + s * 0.14 })), { ep: 0.05, graine: graine + i, couleur: 'rgba(240,246,240,0.55)', tremblement: 0.05 });
      remplir(ctx, bec, ton);
      blocsPierre(ctx, bec, { graine: graine + i * 3 + s, teinte: ton, largeur: 0.42, hauteur: 0.26 });
      biseau(ctx, bec, 0.12, 0.8);
      contourEncre(ctx, bec, { ep: TRAIT.moyen * 1.2, graine: graine + i });
      enneigees.push(bec);
    }
  }
  // Culées évasées : le pont s'ouvre sur la rive.
  for (const s of [0, 1]) {
    const [x0, x1] = s ? [L - APPUI * 0.9, L + 0.3] : [APPUI * 0.9, -0.3];
    for (const c of [-1, 1]) {
      const aile = [{ x: x0, y: c * (W / 2 - 0.02) }, { x: x0, y: c * D }, { x: x1, y: c * (D + 0.45) }, { x: x1, y: c * (D + 0.08) }];
      ombreContact(ctx, aile, 0.16, 0.45);
      moellon(ctx, aile, ton, graine + s * 7 + c);
      enneigees.push(aile);
    }
  }
  if (neige > 0) neigeSur(ctx, enneigees, neige * 0.8, nuit, { graine: graine + 1, taille: 0.7 });
}

function tablierPierre(ctx: Ctx, q: Mesures, env: Env): void {
  const { L, W } = q;
  const D = W / 2 + 0.34;
  // L'ombre ne ferme pas les deux bouts : on y entre de plain-pied.
  for (const s of [-1, 1]) ombreContact(ctx, rectangle(L / 2, s * (D - 0.1), L - 0.4, 0.2), 0.14, 0.45);
  remplir(ctx, rectangle(L / 2, 0, L - 0.1, D * 2), assombrir(tonPierre(), 0.5));
  solMonde(ctx, q, [rectangle(L / 2, 0, L, W + 0.04)], env);
  // Dos d'âne : le milieu prend la lumière, les bouts rejoignent le ton du chemin.
  const g = ctx.createLinearGradient(0, 0, L, 0);
  const pied = Math.min(0.3, 1.6 / L);
  g.addColorStop(0, alpha(PALETTE.fondOmbre, 0));
  g.addColorStop(pied, alpha(PALETTE.fondOmbre, 0.13));
  g.addColorStop(0.5, alpha(PALETTE.jour, 0.16));
  g.addColorStop(1 - pied, alpha(PALETTE.fondOmbre, 0.13));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, -W / 2, L, W);
}

function parapets(ctx: Ctx, q: Mesures, neige: number, nuit: number): void {
  const { L, W, piles, graine } = q;
  const ton = tonPierre();
  const enneigees: Vec[][] = [];
  const e = W < 1.2 ? 0.26 : 0.34;
  for (const s of [-1, 1]) {
    const y = s * (W / 2 + e / 2 - 0.01);
    ombreContact(ctx, rectangle(L / 2, y, L, e), 0.16, 0.5);
    const nb = Math.max(2, Math.round(L / 0.62));
    for (let i = 0; i < nb; i++) {
      const [u, v] = [(L * i) / nb + 0.012 + hacher(i, graine, 3) * 0.01, (L * (i + 1)) / nb - 0.012];
      moellon(ctx, rectangle((u + v) / 2, y, v - u, e - 0.01 + hacher(i, graine, 4) * 0.03), eclaircir(ton, 0.14), graine + i * 5 + s);
    }
    enneigees.push(rectangle(L / 2, y, L, e));
    // Une borne carrée aux deux bouts et au-dessus de chaque pile, qui déborde vers l'eau plutôt que vers le passage.
    const t = e * 1.47;
    for (const x of [0.1, ...piles, L - 0.1]) {
      const yb = y + s * (t - e) * 0.35;
      const borne = rectangle(x, yb, t, t, (hacher(x, graine) - 0.5) * 0.06);
      ombreContact(ctx, borne, 0.1, 0.5);
      moellon(ctx, borne, eclaircir(ton, 0.24), graine + x * 3 + s);
      polygoneEncre(ctx, rectangle(x, yb, t * 0.54, t * 0.54), eclaircir(ton, 0.42), { ep: TRAIT.fin, graine });
      enneigees.push(borne);
    }
  }
  if (neige > 0) neigeSur(ctx, enneigees, neige * 0.64, nuit, { graine: graine + 1, taille: 0.55 });
}

// ---------------------------------------------------------------- Bois

function dessousBois(ctx: Ctx, q: Mesures, neige: number, nuit: number): void {
  const { L, W, piles, graine } = q;
  const D = W / 2;
  const enneigees: Vec[][] = [];
  // Pieux plantés dans le lit : ils dépassent des deux côtés, coiffés d'une traverse sous le tablier.
  for (const [i, x] of piles.entries()) {
    const traverse = rectangle(x, 0, 0.24, W + 0.75);
    ombreContact(ctx, traverse, 0.14, 0.5);
    polygoneEncre(ctx, traverse, assombrir(PALETTE.bois, 0.22), { ep: TRAIT.moyen, graine: graine + i });
    for (const s of [-1, 1]) {
      const y = s * (D + 0.24);
      contourEncre(ctx, ovale(x, y, 0.28, 0.25, graine + i + s, 0.08), { ep: 0.045, couleur: 'rgba(240,246,240,0.5)', graine: graine + i, tremblement: 0.05 });
      const pieu = ovale(x, y, 0.17, 0.17, graine + i * 3 + s, 0.05);
      ombreContact(ctx, pieu, 0.12, 0.6);
      remplir(ctx, pieu, varierDe(PALETTE.boisClair, hacher(i, s, graine), 0.5, 0.12));
      bomber(ctx, pieu, 0.35);
      contourEncre(ctx, ovale(x, y, 0.09, 0.09, graine + i, 0.08), { ep: TRAIT.detail, graine, couleur: alpha(PALETTE.encre, 0.5) });
      contourEncre(ctx, pieu, { ep: TRAIT.moyen, graine: graine + i });
      enneigees.push(pieu);
    }
  }
  // Pierres d'appui sur les rives, de part et d'autre du passage seulement.
  for (const [i, x] of [0.14, 0.5, L - 0.5, L - 0.14].entries()) {
    for (const s of [-1, 1]) {
      const p = ovale(x + (hacher(i, s, graine) - 0.5) * 0.14, s * (D + 0.13 + 0.05 * hacher(i, s, graine, 2)), 0.25, 0.2, graine + i * 5 + s, 0.1, hacher(i, graine) * 3);
      ombreContact(ctx, p, 0.1, 0.5);
      moellon(ctx, p, eclaircir(PALETTE.pierreGrise, 0.15), graine + i * 3 + s);
      enneigees.push(p);
    }
  }
  if (neige > 0) neigeSur(ctx, enneigees, neige * 0.8, nuit, { graine: graine + 1, taille: 0.6 });
}

/** Planches en travers, aux bouts inégaux. Un plancher peint dehors leur donne sa couleur. */
function planchesPont(ctx: Ctx, q: Mesures): void {
  const { L, W, graine, m } = q;
  const D = W / 2;
  const teinte = bordDe(m) === 'bois' && m.id !== 'bois' ? m.teinte : PALETTE.boisDore;
  remplir(ctx, rectangle(L / 2, 0, L - 0.04, W), assombrir(PALETTE.bois, 0.55));
  const nb = Math.round(L / 0.3);
  const l = L / nb;
  for (let i = 0; i < nb; i++) {
    const [h1, h2] = [hacher(i, graine, 7), hacher(i, graine, 8)];
    const p = rectangle(l * (i + 0.5), (h1 - 0.5) * 0.08, l - 0.022, W + 0.02 + h2 * 0.12, (h2 - 0.5) * 0.018);
    const c = varierDe(teinte, h1, h2, 0.16);
    remplir(ctx, p, h1 < 0.08 ? assombrir(c, 0.2) : c);
    const z = boite(p);
    ctx.fillStyle = alpha(PALETTE.jour, 0.18);
    ctx.fillRect(z.x0 + 0.015, z.y0, 0.05, z.y1 - z.y0);
    ctx.strokeStyle = alpha(PALETTE.encre, 0.22);
    ctx.lineWidth = TRAIT.detail;
    ctx.beginPath();
    for (const k of [0.4, 0.68]) {
      ctx.moveTo(z.x0 + l * k, z.y0 + W * h2 * 0.3);
      ctx.quadraticCurveTo(z.x0 + l * (k + 0.08), 0, z.x0 + l * k, z.y1 - W * h1 * 0.3);
    }
    ctx.stroke();
    contourEncre(ctx, p, { ep: TRAIT.fin, graine: graine + i, couleur: alpha(PALETTE.encre, 0.8) });
    ctx.fillStyle = alpha(PALETTE.encre, 0.7);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(l * (i + 0.5), s * Math.max(0.08, D - 0.16), 0.022, 0, 7);
      ctx.fill();
    }
  }
  // Usure au milieu du passage.
  const g = ctx.createLinearGradient(0, -D, 0, D);
  g.addColorStop(0, alpha(PALETTE.fondOmbre, 0.22));
  g.addColorStop(0.28, alpha(PALETTE.jour, 0.12));
  g.addColorStop(0.72, alpha(PALETTE.jour, 0.12));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.16));
  ctx.fillStyle = g;
  ctx.fillRect(0, -D, L, W);
}

/** Terre ou gravier sur les madriers : un lit épais entre deux longrines, percé par places sur les bords. */
function litSurMadriers(ctx: Ctx, q: Mesures, env: Env): void {
  const { L, W, graine } = q;
  const D = W / 2;
  const e = Math.min(0.13, W * 0.14);
  const demi = D - e - Math.min(0.12, W * 0.06);
  const n = Math.max(4, Math.round(L / 0.22));
  const bord = (s: number): Vec[] => Array.from({ length: n + 1 }, (_, i) => ({ x: (L * i) / n, y: s * (demi - 0.02 - Math.min(0.2, W * 0.09) * hacher(i, s, graine, 31) ** 2) }));
  const lit = [...bord(-1), ...bord(1).reverse()];
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ajouter(ctx, bord(s), false);
    for (const [l, a] of [[0.16, 0.16], [0.08, 0.26]] as const) {
      ctx.strokeStyle = alpha(assombrir(PALETTE.terre, 0.5), a);
      ctx.lineWidth = l;
      ctx.stroke();
    }
  }
  solMonde(ctx, q, [lit], env);
  for (const s of [-1, 1]) {
    // Longrine : une poutre qui retient le lit.
    const p = rectangle(L / 2, s * (D - e / 2 - 0.02), L - 0.12, e);
    ombreContact(ctx, p, 0.07, 0.45);
    planches(ctx, p, { graine: graine + s * 3, largeur: e * 1.2, longueur: 3.1, teinte: assombrir(PALETTE.bois, 0.05) });
    biseau(ctx, p, 0.03, 0.9);
    contourEncre(ctx, p, { ep: TRAIT.fin * 1.3, graine: graine + s });
  }
}

/** Garde-corps de bois rond, porté par des poteaux ; sur une passerelle étroite, il s'écarte pour laisser passer. */
function gardeCorps(ctx: Ctx, q: Mesures, neige: number, nuit: number): void {
  const { L, graine } = q;
  const enneigees: Vec[][] = [];
  for (const s of [-1, 1]) {
    const y = s * placeLisse(q.W);
    const lisse = rectangle(L / 2, y, L - 0.2, 0.13);
    ombreContact(ctx, lisse.map((p) => ({ x: p.x + 0.05, y: p.y + 0.09 })), 0.08, 0.45);
    const nbP = Math.max(2, Math.round(L / 1.35));
    const poteaux = Array.from({ length: nbP + 1 }, (_, i) => 0.16 + ((L - 0.32) * i) / nbP);
    planches(ctx, lisse, { graine: graine + s, largeur: 0.14, longueur: 2.4, teinte: PALETTE.boisClair });
    biseau(ctx, lisse, 0.04, 0.9);
    contourEncre(ctx, lisse, { ep: TRAIT.fin * 1.3, graine: graine + s });
    for (const [i, x] of poteaux.entries()) {
      const p = rectangle(x, y, 0.2, 0.2, (hacher(i, graine, 9) - 0.5) * 0.2);
      ombreContact(ctx, p, 0.07, 0.5);
      polygoneEncre(ctx, p, varierDe(PALETTE.bois, hacher(i, graine, 10), 0.6, 0.14), { ep: TRAIT.fin * 1.4, graine: graine + i });
      biseau(ctx, p, 0.05, 0.9);
      if (i) ligneEncre(ctx, { x: poteaux[i - 1]! + 0.12, y: y - 0.02 }, { x: x - 0.12, y: y - 0.02 }, { ep: TRAIT.detail, graine: graine + i, couleur: alpha(PALETTE.encre, 0.3) });
      enneigees.push(p);
    }
    enneigees.push(lisse);
  }
  if (neige > 0) neigeSur(ctx, enneigees, neige * 0.62, nuit, { graine: graine + 1, taille: 0.45 });
}
const placeLisse = (W: number): number => W / 2 - 0.02 + 0.1 * Math.max(0, Math.min(1, (1.6 - W) / 0.8));

// ---------------------------------------------------------------- Pont

/**
 * Un pont de `etat.ponts`, prêt à peindre : le tablier et ses piles (`plancher`), puis les garde-corps ou parapets (`exterieurBas`), avec
 * leur ombre. `a` et `b` se donnent dans n'importe quel repère non tourné, par exemple autour de l'origine ; dire alors où il se
 * trouve dans le monde (`origine`). Tout tient dans `emprisePont`. La neige vient de `env.climat`.
 */
export function creerPont(pont: PontADessiner, options: OptionsPont = {}): ObjetScene[] {
  const m = SOLS[pont.sol] ?? SOLS['bois']!;
  const { a, b, largeur: W, graine } = pont;
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(l > 0.01) || !(W > 0)) return [];
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const L = l + APPUI * 2;
  const structure = structurePont(m.id);
  const n = Math.max(1, Math.round(l / TRAVEE[structure]));
  const q: Mesures = {
    L, W, angle, graine, m, piles: Array.from({ length: n - 1 }, (_, i) => APPUI + (l * (i + 1)) / n),
    o: { x: a.x - Math.cos(angle) * APPUI, y: a.y - Math.sin(angle) * APPUI }, origine: options.origine ?? { x: 0, y: 0 }, graineSol: options.graineSol ?? graine,
  };
  const pierre = structure === 'pierre';
  const lit = bordDe(m) === 'terre';
  const versMonde = (poly: readonly Vec[]): Vec[] => poly.map((p) => {
    const r = tourner(p, angle);
    return { x: r.x + q.o.x, y: r.y + q.o.y };
  });
  if (options.bati) return pontEnChantier(q, l, options.bati, versMonde);
  return [
    {
      couche: 'plancher',
      dessiner(ctx, env) {
        const etat = etatDe(env);
        const neige = etat?.neige ?? 0;
        pendant(etat, () => {
          ombrePont(ctx, q, env);
          enPont(ctx, q, () => {
            (pierre ? dessousPierre : dessousBois)(ctx, q, neige, env.nuit);
            if (pierre) tablierPierre(ctx, q, env);
            else {
              for (const s of [-1, 1]) ombreContact(ctx, rectangle(L / 2, s * (W / 2 - 0.05), L - 0.5, 0.1), 0.16, 0.45);
              planchesPont(ctx, q);
              if (lit) litSurMadriers(ctx, q, env);
            }
            // La même neige que sur le chemin, et deux congères contre les bords, qui s'effilent avant les têtes.
            neigeDuChemin(ctx, q, rectangle(L / 2, 0, L, W), neige, env.nuit);
            if (neige > 0) neigeSur(ctx, [-1, 1].map((s) => congere(q, s)), neige * 0.62, env.nuit, { graine, taille: 0.6 });
            // Le raccord en dernier : il passe sur l'about du tablier, qui ne fait plus de marche.
            if (pierre || lit) raccorder(ctx, q, env, etat);
          });
        });
      },
    },
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        enPont(ctx, q, () => (pierre ? parapets : gardeCorps)(ctx, q, etatDe(env)?.neige ?? 0, env.nuit));
      },
      dessinerOmbre(ctx, env) {
        if (pierre) {
          for (const s of [-1, 1]) ombreVolume(ctx, versMonde(rectangle(L / 2, s * (W / 2 + 0.15), L, 0.28)), HAUTEUR * 0.8, env);
          return;
        }
        const nbP = Math.max(2, Math.round(L / 1.35));
        for (const s of [-1, 1]) {
          const y = s * placeLisse(W);
          const h = HAUTEUR;
          const lisse = versMonde(rectangle(L / 2, y, L - 0.2, 0.1)).map((p) => ({ x: p.x + env.ombre.dx * h, y: p.y + env.ombre.dy * h }));
          remplirOmbre(ctx, lisse);
          for (let i = 0; i <= nbP; i++) ombreVolume(ctx, versMonde(rectangle(0.16 + ((L - 0.32) * i) / nbP, y, 0.14, 0.14)), h, env);
        }
      },
    },
  ];
}

function remplirOmbre(ctx: Ctx, poly: readonly Vec[]): void {
  ctx.beginPath();
  ajouter(ctx, poly);
  ctx.fill();
}

/**
 * Pont en chantier. Les piles d'abord, une travée en avant ; puis les longerons (ou, en pierre, le corps de moellons bruts) ; puis le
 * tablier et ses garde-corps. Tout avance d'une rive à l'autre, chaque pièce à la place qu'elle aura dans le pont fini.
 */
function pontEnChantier(q: Mesures, l: number, bati: readonly MorceauBati[], versMonde: (p: readonly Vec[]) => Vec[]): ObjetScene[] {
  const { L, W, graine } = q;
  const pierre = structurePont(q.m.id) === 'pierre';
  const lit = bordDe(q.m) === 'terre';
  const travee = l / (q.piles.length + 1);
  /** Du passage au tablier, dont les bouts s'appuient sur les rives. */
  const surPont = (p: Plage): Plage => ({ de: p.de < 0.05 ? 0 : p.de + APPUI, a: p.a > l - 0.05 ? L : p.a + APPUI });
  const corps = faites(bati, ['pont']).map(surPont);
  // Une planche est posée ou ne l'est pas.
  const planche = L / Math.round(L / 0.3);
  const dessus = faites(bati, ['tablier']).map(surPont).map((p) => (pierre || lit ? p : { de: Math.round(p.de / planche) * planche, a: Math.round(p.a / planche) * planche })).filter((p) => p.a > p.de);
  const proche = (x: number, d: number): boolean => corps.some((p) => x > p.de - d && x < p.a + d);
  const plantees = { ...q, piles: q.piles.filter((x) => proche(x, travee + 0.05)) };
  const reste = manques(corps, L);
  const y1 = W / 2 + DEBORD_PONT;
  /** Coupe en travers du pont ; en pierre et sur un lit de terre, le bord du travail est inégal. */
  const couper = (ctx: Ctx, plages: readonly Plage[], inegal: boolean): void => {
    ctx.beginPath();
    for (const { de, a } of plages) {
      const bord = (x: number, libre: boolean): Vec[] => Array.from({ length: 9 }, (_, i) => ({ x: x + (libre ? (x ? 2 : -2) : inegal ? (hacher(i, graine, 77) - 0.5) * 0.24 : 0), y: i === 0 ? -y1 : i === 8 ? y1 : -W / 2 + ((i - 0.5) * W) / 7 }));
      ajouter(ctx, [...bord(de, de < 0.01), ...bord(a, a > L - 0.01).reverse()]);
    }
    ctx.clip();
  };
  const dans = (ctx: Ctx, plages: readonly Plage[], inegal: boolean, f: () => void): void => {
    if (!plages.length) return;
    ctx.save();
    couper(ctx, plages, inegal);
    f();
    ctx.restore();
  };
  const objets: ObjetScene[] = [{
    couche: 'plancher',
    dessiner(ctx, env) {
      const etat = etatDe(env);
      const neige = etat?.neige ?? 0;
      pendant(etat, () => {
        enPont(ctx, q, () => dans(ctx, corps, false, () => {
          ctx.rotate(-q.angle);
          ctx.translate(-q.o.x, -q.o.y);
          ombrePont(ctx, q, env);
        }));
        enPont(ctx, q, () => {
          // Les piles ont toute leur place ; les culées, seulement là où le pont a commencé.
          const piles = [...corps, ...plantees.piles.map((x) => ({ de: x - 0.9, a: x + 0.9 }))];
          for (const p of piles) dans(ctx, [p], false, () => (pierre ? dessousPierre : dessousBois)(ctx, plantees, neige, env.nuit));
          // Une pile de pierre sort de l'eau entière, avant que le corps du pont ne la rejoigne.
          if (pierre) for (const x of plantees.piles) dans(ctx, [{ de: x - 0.45, a: x + 0.45 }], false, () => corpsBrut(ctx, q, neige, env.nuit));
          dans(ctx, corps, pierre, () => (pierre ? corpsBrut : longerons)(ctx, q, neige, env.nuit));
          dans(ctx, dessus, pierre || lit, () => {
            if (pierre) tablierPierre(ctx, q, env);
            else {
              planchesPont(ctx, q);
              if (lit) litSurMadriers(ctx, q, env);
            }
            neigeDuChemin(ctx, q, rectangle(L / 2, 0, L, W), neige, env.nuit);
          });
          if (pierre || lit) raccorder(ctx, q, env, etat, [...(dessus.some((p) => p.de < 0.01) ? [0] : []), ...(dessus.some((p) => p.a > L - 0.01) ? [1] : [])]);
        });
      });
    },
  }, {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      enPont(ctx, q, () => {
        dans(ctx, dessus, false, () => (pierre ? parapets : gardeCorps)(ctx, q, etatDe(env)?.neige ?? 0, env.nuit));
        for (const p of reste) for (const s of [-1, 1]) {
          const y = s * (W / 2 + 0.02);
          // D'un piquet à l'autre par-dessus l'eau : seuls ses bouts tiennent dans la rive ou sur l'ouvrage.
          tendre(ctx, [{ x: Math.max(0.15, p.de), y }, { x: Math.min(L - 0.15, p.a), y }], graine + s, 99);
        }
        // De quoi continuer, sur la rive d'où l'on vient.
        const arrivee = corps.length > 0 && !corps.some((p) => p.de < 0.01) && corps.some((p) => p.a > L - 0.01);
        const x = arrivee ? L + 0.95 : -0.95;
        fournir(ctx, pierre ? 'pierres' : 'planches', { x, y: -(W / 2 + 0.55) }, 0.1, graine);
        if (lit) fournir(ctx, 'terre', { x, y: W / 2 + 0.6 }, 0, graine + 1);
      });
    },
    dessinerOmbre(ctx, env) {
      for (const { de, a } of dessus) for (const s of [-1, 1]) {
        if (pierre) ombreVolume(ctx, versMonde(rectangle((de + a) / 2, s * (W / 2 + 0.15), a - de, 0.28)), HAUTEUR * 0.8, env);
        else {
          const y = s * placeLisse(W);
          remplirOmbre(ctx, versMonde(rectangle((de + a) / 2, y, a - de - 0.1, 0.1)).map((p) => ({ x: p.x + env.ombre.dx * HAUTEUR, y: p.y + env.ombre.dy * HAUTEUR })));
          const nb = Math.max(2, Math.round(L / 1.35));
          for (let i = 0; i <= nb; i++) {
            const x = 0.16 + ((L - 0.32) * i) / nb;
            if (x > de && x < a) ombreVolume(ctx, versMonde(rectangle(x, y, 0.14, 0.14)), HAUTEUR, env);
          }
        }
      }
    },
  }];
  return objets;
}

/** Charpente nue du pont de bois : des poutres d'une rive à l'autre, l'eau entre elles. */
function longerons(ctx: Ctx, { L, W, graine }: Mesures, neige: number, nuit: number): void {
  const poutres: Vec[][] = [];
  const n = Math.max(2, Math.round(W / 0.7) + 1);
  for (let i = 0; i < n; i++) {
    const p = rectangle(L / 2, (W / 2 - 0.12) * ((2 * i) / (n - 1) - 1), L - 0.1, 0.19);
    ombreContact(ctx, p, 0.1, 0.5);
    planches(ctx, p, { graine: graine + i * 5, largeur: 0.2, longueur: 3.4, teinte: PALETTE.boisClair });
    biseau(ctx, p, 0.05, 0.9);
    contourEncre(ctx, p, { ep: TRAIT.moyen, graine: graine + i });
    poutres.push(p);
  }
  if (neige > 0) neigeSur(ctx, poutres, neige * 0.5, nuit, { graine: graine + 1, taille: 0.45 });
}
/** Corps du pont de pierre avant son sol : moellons bruts et mortier. */
function corpsBrut(ctx: Ctx, { L, W, graine }: Mesures, neige: number, nuit: number): void {
  const p = rectangle(L / 2, 0, L - 0.1, W + 0.6);
  ombreContact(ctx, p, 0.12, 0.4);
  remplir(ctx, p, assombrir(tonPierre(), 0.4));
  blocsPierre(ctx, p, { graine, teinte: assombrir(tonPierre(), 0.26), largeur: 0.3, hauteur: 0.27 });
  contourEncre(ctx, p, { ep: TRAIT.moyen, graine });
  if (neige > 0) neigeSur(ctx, [p], neige * 0.42, nuit, { graine: graine + 1, taille: 0.7 });
}
