import type { MateriauSol } from '../../donnees/materiaux';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter } from '../encre';
import { type Boite, aire, ovale, polygoneRegulier, tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { versLumiere } from '../volume';
import { type Salle, bordure, carre, cases, largeurBordure, polir } from './cadre-sol';
import { type Affine, bordsDe, couper } from './geometrie-toit';
import { dallePolie, dansRepere, fond, losange, rentrer, veiner } from './textures-riches';

/** Sols des derniers niveaux : parquets d'assemblage et de marqueterie, dalles polies, marbres de couleurs. Motifs larges et calmes : les meubles passent devant. */
type Ctx = CanvasRenderingContext2D;

/**
 * Pose le motif pour qu'il tombe juste contre la bordure : un nombre entier de carreaux dans la petite
 * dimension de la pièce, et la même coupe aux deux bouts de la grande. Dans une salle en L ou en biais, il se cale sur
 * son plus grand rectangle et continue dans le reste.
 */
function caler(m: MateriauSol, s: Salle): { T: number; origine: Vec } {
  if (s.nu) return { T: m.taille, origine: s.c };
  const b = s.utile;
  const l = largeurBordure(m, s);
  const lx = b.x1 - b.x0 - 2 * l;
  const ly = b.y1 - b.y0 - 2 * l;
  const petit = Math.max(0.2, Math.min(lx, ly));
  const T = petit / Math.max(1, Math.round(petit / m.taille));
  // Nombre pair de carreaux : c'est une croisée, et non un carreau, qui se place au milieu.
  const decal = (longueur: number): number => (Math.round(longueur / T) % 2 ? 0 : T / 2);
  const o = tourner({ x: (b.x0 + b.x1) / 2 + decal(lx), y: (b.y0 + b.y1) / 2 + decal(ly) }, s.angle);
  return { T, origine: { x: s.c.x + o.x, y: s.c.y + o.y } };
}

// ---------------------------------------------------------------- Bois

/** Une pièce de bois d'un panneau, dans le repère du panneau. */
interface Lame {
  poly: Vec[];
  bords: Affine[];
  /** Numéro de l'essence ; -1 : couleur du joint. */
  essence: number;
  /** Direction du fil du bois. */
  fil: number;
  /** Les pièces de rang 1 se posent sur celles de rang 0. */
  rang: number;
}

/** Pièce retirée d'un demi-joint sur tout son tour ; rien si elle est trop petite pour se voir. */
function lame(poly: readonly Vec[], essence: number, fil: number, joint: number, rang = 0): Lame[] {
  const p = rentrer(poly, joint / 2);
  return p.length > 2 && Math.abs(aire(p)) > 2e-4 ? [{ poly: p, bords: bordsDe(p), essence, fil, rang }] : [];
}

const NUANCES = 5;

/** Répète des panneaux sur la zone. Les pièces de même couleur partent en un seul remplissage. */
function assembler(ctx: Ctx, b: Boite, px: number, T: number, motif: (i: number, j: number) => readonly Lame[], essences: readonly string[], joint: string, graine: number, force: number): void {
  const nuances = essences.map((e) => Array.from({ length: NUANCES }, (_, n) => varierDe(e, n / (NUANCES - 1), ((n * 2) % NUANCES) / (NUANCES - 1), force)));
  const lots = [new Map<string, Path2D>(), new Map<string, Path2D>()] as const;
  const veines = new Path2D();
  const reflets = new Path2D();
  const fin = px > 26;
  fond(ctx, b, joint);
  for (const [i, j] of cases(b, T)) {
    const [x, y] = [i * T, j * T];
    motif(i, j).forEach((l, k) => {
      const h = (n: number): number => hacher(i * 97 + k, j, graine, n);
      const couleur = l.essence < 0 ? joint : nuances[l.essence]![Math.floor(h(1) * NUANCES * 0.999)]!;
      const lot = lots[l.rang ? 1 : 0];
      let p = lot.get(couleur);
      if (!p) lot.set(couleur, (p = new Path2D()));
      l.poly.forEach((q, n) => (n ? p.lineTo(x + q.x, y + q.y) : p.moveTo(x + q.x, y + q.y)));
      p.closePath();
      if (!fin || l.essence < 0) return;
      // Fil du bois : quelques cordes de la pièce, dans le sens de la fibre.
      const [dx, dy] = [Math.cos(l.fil), Math.sin(l.fil)];
      for (let n = 0; n < 3; n++) {
        const s = l.poly[Math.floor(h(2 + n) * l.poly.length * 0.999)]!;
        const m = l.poly.reduce((r, q) => ({ x: r.x + q.x / l.poly.length, y: r.y + q.y / l.poly.length }), { x: 0, y: 0 });
        const u = 0.75 * h(5 + n);
        const o = { x: m.x + (s.x - m.x) * u, y: m.y + (s.y - m.y) * u };
        let [t0, t1] = [-9, 9];
        for (const f of l.bords) {
          const v = f.a * o.x + f.b * o.y + f.c;
          const pente = f.a * dx + f.b * dy;
          if (pente > 1e-6) t0 = Math.max(t0, -v / pente);
          else if (pente < -1e-6) t1 = Math.min(t1, -v / pente);
        }
        if (t1 - t0 < 0.05) continue;
        const marge = (t1 - t0) * (0.06 + 0.2 * h(8 + n));
        const trait = n === 2 ? reflets : veines;
        trait.moveTo(x + o.x + dx * (t0 + marge), y + o.y + dy * (t0 + marge));
        trait.lineTo(x + o.x + dx * (t1 - marge), y + o.y + dy * (t1 - marge));
      }
    });
  }
  for (const lot of lots) {
    for (const [c, p] of lot) {
      ctx.fillStyle = c;
      ctx.fill(p);
    }
  }
  if (!fin) return;
  ctx.lineWidth = Math.max(0.01, 0.6 / px);
  ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.17);
  ctx.stroke(veines);
  ctx.strokeStyle = alpha(PALETTE.jour, 0.16);
  ctx.stroke(reflets);
}

const joindre = (px: number): number => Math.max(TRAIT.detail, 0.6 / px);

/** Quatre lames d'onglet autour d'un carré, de demi-côté `a` à `b`. */
const cadre = (a: number, b: number, essence: number, joint: number): Lame[] =>
  [0, 1, 2, 3].flatMap((k) => lame([{ x: -a, y: -a }, { x: a, y: -a }, { x: b, y: -b }, { x: -b, y: -b }].map((p) => tourner(p, (k * Math.PI) / 2)), essence, (k * Math.PI) / 2, joint));

/** Panneau de Versailles : un cadre, et dedans des traverses en diagonale qui passent tour à tour dessus et dessous. */
function versailles(T: number, joint: number): Lame[] {
  const h = T * 0.405;
  const dedans = bordsDe(carre(0, 0, h));
  const e = (h * Math.SQRT2) / 2;
  const w = T * 0.041;
  const piece = (u0: number, v0: number, u1: number, v1: number, essence: number, fil: number): Lame[] => {
    const poly = [{ x: u0, y: v0 }, { x: u1, y: v0 }, { x: u1, y: v1 }, { x: u0, y: v1 }].map((p) => tourner(p, Math.PI / 4));
    return lame(dedans.reduce<Vec[]>((p, f) => (p.length ? couper(p, f) : p), poly), essence, fil + Math.PI / 4, joint);
  };
  const res = cadre(T / 2, h, 2, joint);
  const rangs = [-1, 0, 1];
  for (const k of rangs) {
    for (const sens of [0, 1]) {
      const coupes = rangs.filter((n) => ((n + k) & 1) === sens).flatMap((n) => [n * e - w, n * e + w]);
      const bouts = [-2 * e, ...coupes, 2 * e];
      for (let n = 0; n < bouts.length; n += 2) {
        const [a, b] = [bouts[n]!, bouts[n + 1]!];
        res.push(...(sens ? piece(k * e - w, a, k * e + w, b, 0, Math.PI / 2) : piece(a, k * e - w, b, k * e + w, 0, 0)));
      }
    }
  }
  for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) res.push(...piece(i * e + w, j * e + w, (i + 1) * e - w, (j + 1) * e - w, 1, (i + j) & 1 ? 0 : Math.PI / 2));
  return res;
}

function panneaux(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { T, origine } = caler(m, s);
  const [carres = m.teinte, cadres = m.teinte] = m.teintes ?? [];
  dansRepere(ctx, s.contour, origine, s.angle, (b, px) => {
    const motif = versailles(T, joindre(px));
    assembler(ctx, b, px, T, () => motif, [m.teinte, carres, cadres], assombrir(cadres, 0.55), s.graine, 0.09);
  });
  bordure(ctx, m, s, cadres, m.teinte, 0.5, 0.7);
  finirBois(ctx, m, s, 0.24);
}

function finirBois(ctx: Ctx, m: MateriauSol, s: Salle, reflet: number): void {
  voilePeint(ctx, s.contour, { graine: s.graine, force: 0.18 + m.usure * 0.15, taille: 4 });
  polir(ctx, s, reflet);
}

/** Étoile à `n` branches : chaque branche est fendue en une moitié claire et une moitié sombre. */
function etoile(n: number, r: number, creux: number, claire: number, sombre: number, joint: number, depart = 0): Lame[] {
  const pas = Math.PI / n;
  const en = (a: number, d: number): Vec => ({ x: Math.cos(a) * d, y: Math.sin(a) * d });
  const contour = Array.from({ length: 2 * n }, (_, k) => en(depart + k * pas, k & 1 ? creux : r));
  const base: Lame = { poly: contour, bords: [], essence: -1, fil: 0, rang: 1 };
  return [base, ...contour.flatMap((p, k) => lame([{ x: 0, y: 0 }, p, contour[(k + 1) % contour.length]!], k & 1 ? sombre : claire, depart + (k + (k & 1)) * pas, joint, 1))];
}

/** Carrés d'essences claires à fil rayonnant : une étoile de noyer dans l'un, un losange dans l'autre. */
function marqueterie(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { T, origine } = caler(m, s);
  const [claire = m.teinte, moyenne = m.teinte, sombre = m.teinte] = m.teintes ?? [];
  dansRepere(ctx, s.contour, origine, s.angle, (b, px) => {
    const j = joindre(px) * 0.8;
    const h = T * 0.465;
    const champ = [
      ...cadre(T / 2, h, 3, j),
      ...[0, 1, 2, 3].flatMap((k) => lame([{ x: 0, y: 0 }, { x: -h, y: -h }, { x: h, y: -h }].map((p) => tourner(p, (k * Math.PI) / 2)), k & 1, (k * Math.PI) / 2, j)),
    ];
    const enLosange = (r: number, essence: number): Lame[] =>
      [0, 1, 2, 3].flatMap((k) => lame([{ x: 0, y: 0 }, { x: r, y: 0 }, { x: 0, y: r }].map((p) => tourner(p, (k * Math.PI) / 2)), essence, Math.PI / 4 + (k * Math.PI) / 2, j, 1));
    const motifs: readonly [Lame[], Lame[]] = [
      [...champ, ...etoile(4, T * 0.36, T * 0.13, 2, 3, j)],
      [...champ, { poly: carre(0, 0, T * 0.235).map((p) => tourner(p, Math.PI / 4)), bords: [], essence: -1, fil: 0, rang: 1 }, ...enLosange(T * 0.325, 2)],
    ];
    assembler(ctx, b, px, T, (i, k) => motifs[(i + k) & 1 ? 1 : 0], [m.teinte, claire, moyenne, sombre], assombrir(sombre, 0.4), s.graine, 0.075);
  });
  bordure(ctx, m, s, moyenne, sombre, 0.5, 0.64);
  finirBois(ctx, m, s, 0.26);
}

/** Octogones d'acajou cernés de palissandre et d'un filet d'or, une petite étoile claire au cœur. */
function marqueterieDoree(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { T, origine } = caler(m, s);
  const [seconde = m.teinte, sombre = m.teinte, claire = m.teinte, metal = PALETTE.or] = m.teintes ?? [];
  const or = s.dorer(assombrir(metal, 0.12));
  dansRepere(ctx, s.contour, origine, s.angle, (b, px) => {
    const j = joindre(px) * 0.8;
    const octogone = (apotheme: number): Vec[] => polygoneRegulier(0, 0, apotheme / Math.cos(Math.PI / 8), 8, Math.PI / 8);
    const [dehors, dedans] = [octogone(T / 2), octogone(T * 0.425)];
    const bout = Math.abs(dehors[0]!.y);
    const cote = (p: readonly Vec[], k: number): [Vec, Vec] => [p[k % 8]!, p[(k + 1) % 8]!];
    const motif: Lame[] = [];
    for (let k = 0; k < 8; k++) {
      const [a, c] = cote(dehors, k);
      const [d, e] = cote(dedans, k);
      const fil = Math.atan2(c.y - a.y, c.x - a.x);
      motif.push(...lame([a, c, e, d], 2, fil, j), ...lame([{ x: 0, y: 0 }, d, e], k & 1, fil, j));
    }
    for (let k = 0; k < 4; k++) motif.push(...lame([{ x: T / 2, y: bout }, { x: T / 2, y: T / 2 }, { x: bout, y: T / 2 }].map((p) => tourner(p, (k * Math.PI) / 2)), 1, Math.PI / 4, j));
    motif.push(...etoile(8, T * 0.2, T * 0.105, 3, 2, j * 0.8));
    assembler(ctx, b, px, T, () => motif, [m.teinte, seconde, sombre, claire], assombrir(sombre, 0.35), s.graine, 0.075);
    // Filets d'or : un par octogone, un par petit carré d'angle.
    ctx.beginPath();
    for (const [i, k] of cases(b, T)) ajouter(ctx, dedans.map((p) => ({ x: p.x + i * T, y: p.y + k * T })));
    for (const [i, k] of cases({ x0: b.x0 - T, y0: b.y0 - T, x1: b.x1, y1: b.y1 }, T)) losange(ctx, (i + 0.5) * T, (k + 0.5) * T, (T / 2 - bout) * 0.62);
    ctx.strokeStyle = alpha(or, 0.85);
    ctx.lineWidth = Math.max(0.016, 0.8 / px);
    ctx.stroke();
  });
  const l = bordure(ctx, m, s, sombre, m.teinte, 0.34, 0.74);
  if (s.nu) return finirBois(ctx, m, s, 0.3);
  ctx.beginPath();
  for (const d of [0.34, 0.74]) ajouter(ctx, rentrer(s.pied, l * d));
  ctx.strokeStyle = or;
  ctx.lineWidth = 0.02;
  ctx.stroke();
  finirBois(ctx, m, s, 0.3);
}

// ---------------------------------------------------------------- Pierre

/** Grandes dalles claires aux angles rabattus, un petit carreau sombre à chaque croisée. */
function dallesPolies(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const { T, origine } = caler(m, s);
  const [cabochon = PALETTE.encre, veines = PALETTE.pierreGrise] = m.teintes ?? [];
  const D = T * 0.13;
  dansRepere(ctx, s.contour, origine, s.angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, assombrir(m.teinte, 0.42));
    const e = T / 2 - 0.006;
    const c = D;
    const dalles: Vec[][] = [];
    for (const [i, j] of cases(b, T)) {
      const [x, y] = [i * T, j * T];
      const q = [[-e + c, -e], [e - c, -e], [e, -e + c], [e, e - c], [e - c, e], [-e + c, e], [-e, e - c], [-e, -e + c]].map(([u, w]) => ({ x: x + u!, y: y + w! }));
      dallePolie(ctx, q, varierDe(m.teinte, hacher(i, j, graine, 1), hacher(i, j, graine, 2), 0.055), L, px, 0.8);
      dalles.push(carre(x, y, e));
    }
    if (px > 20) veiner(ctx, dalles, veines, graine, px, 0.45, s.nu);
    for (const [i, j] of cases({ x0: b.x0 - T, y0: b.y0 - T, x1: b.x1, y1: b.y1 }, T)) {
      const [x, y, r] = [(i + 0.5) * T, (j + 0.5) * T, D - 0.008];
      dallePolie(ctx, [{ x: x + r, y }, { x, y: y + r }, { x: x - r, y }, { x, y: y - r }], varierDe(cabochon, hacher(i, j, graine, 31), hacher(i, j, graine, 32), 0.14), L, px, 0.6);
    }
  });
  bordure(ctx, m, s, assombrir(m.teinte, 0.08), cabochon, 0.55, 0.78);
  voilePeint(ctx, s.contour, { graine, force: 0.16 + m.usure * 0.12, taille: 4 });
  polir(ctx, s, 0.34);
}

/** Compartiments de marbres : un losange clair dans chaque carré, un cœur de couleur, un disque au milieu. */
function marbres(ctx: Ctx, m: MateriauSol, s: Salle): void {
  const { graine } = s;
  const { T, origine } = caler(m, s);
  const [vert = m.teinte, rouge = m.teinte, jaune = m.teinte, gris = m.teinte, filet = m.teinte] = m.teintes ?? [];
  dansRepere(ctx, s.contour, origine, s.angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, filet);
    const colores: Vec[][] = [];
    const clairs: Vec[][] = [];
    const cercles = new Path2D();
    const h = T / 2 - 0.03;
    const [r1, r2] = [h - 0.045, h * 0.62];
    const quart = (p: readonly Vec[], k: number, x: number, y: number): Vec[] =>
      p.map((q) => {
        const t = tourner(q, (k * Math.PI) / 2);
        return { x: t.x + x, y: t.y + y };
      });
    for (const [i, j] of cases(b, T)) {
      const [x, y] = [i * T, j * T];
      const pair = !((i + j) & 1);
      const poser = (q: Vec[], teinte: string, k: number, lot: Vec[][]): void => {
        dallePolie(ctx, q, varierDe(teinte, hacher(i, j, graine, k), hacher(i, j, graine, k + 20), 0.06), L, px, 0.6);
        lot.push(q);
      };
      for (let k = 0; k < 4; k++) {
        // Le quatrième point, au milieu du grand côté, donne aux veines une dalle à quatre côtés.
        poser(quart([{ x: h, y: 0.045 }, { x: h, y: h }, { x: 0.045, y: h }, { x: (h + 0.045) / 2, y: (h + 0.045) / 2 }], k, x, y), k & 1 ? gris : jaune, k, colores);
        poser(quart([{ x: r1, y: 0 }, { x: 0, y: r1 }, { x: 0, y: r2 + 0.02 }, { x: r2 + 0.02, y: 0 }], k, x, y), m.teinte, 4 + k, clairs);
      }
      poser(quart([{ x: r2, y: 0 }, { x: 0, y: r2 }, { x: -r2, y: 0 }, { x: 0, y: -r2 }], 0, x, y), pair ? vert : rouge, 9, colores);
    }
    if (px > 20) {
      veiner(ctx, clairs, gris, graine, px, 0.5, s.nu);
      veiner(ctx, colores, eclaircir(filet, 0.2), graine + 5, px, 0.45, s.nu);
    }
    for (const [i, j] of cases(b, T)) {
      const r = r2 * 0.42;
      const disque = ovale(i * T, j * T, r, r, 1, 0, 0, 28);
      dallePolie(ctx, disque, varierDe((i + j) & 1 ? jaune : m.teinte, hacher(i, j, graine, 11), hacher(i, j, graine, 12), 0.06), L, px, 0.6);
      cercles.moveTo(i * T + r + 0.02, j * T);
      cercles.arc(i * T, j * T, r + 0.02, 0, 7);
    }
    ctx.strokeStyle = filet;
    ctx.lineWidth = Math.max(0.03, 1 / px);
    ctx.stroke(cercles);
  });
  bordure(ctx, m, s, vert, m.teinte, 0.36, 0.72);
  voilePeint(ctx, s.contour, { graine, force: 0.17 + m.usure * 0.1, taille: 4.5 });
  polir(ctx, s, 0.36);
}

export const SOLS_NOBLES: Partial<Record<MateriauSol['texture'], (ctx: Ctx, m: MateriauSol, s: Salle) => void>> = {
  panneaux,
  marqueterie,
  marqueterie_doree: marqueterieDoree,
  dalles_polies: dallesPolies,
  marbres,
};
