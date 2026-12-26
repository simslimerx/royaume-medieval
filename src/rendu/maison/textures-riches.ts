import { bruit2, hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, ajouterArrondi, echelleCtx, tracer } from '../encre';
import { type Boite, aire, boite, ovale, tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { versLumiere } from '../volume';
import { bordsDe, couper } from './geometrie-toit';

/** Outils et couvertures ajoutés au kit pour les matériaux de tous les niveaux. Mêmes règles : lumière en haut à gauche, trois valeurs, voile peint. */
type Ctx = CanvasRenderingContext2D;

/** Découpe, pose le repère du motif (origine, angle), et donne la boîte visible à couvrir. */
export function dansRepere(ctx: Ctx, poly: readonly Vec[], origine: Vec, angle: number, peindre: (b: Boite, px: number) => void): void {
  if (poly.length < 3) return;
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  ctx.translate(origine.x, origine.y);
  ctx.rotate(angle);
  const b = boite(poly.map((p) => tourner({ x: p.x - origine.x, y: p.y - origine.y }, -angle)));
  const inv = ctx.getTransform().inverse();
  const { width: w, height: h } = ctx.canvas;
  const v = boite([[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => ({ x: inv.a * x! + inv.c * y! + inv.e, y: inv.b * x! + inv.d * y! + inv.f })));
  b.x0 = Math.max(b.x0, v.x0);
  b.y0 = Math.max(b.y0, v.y0);
  b.x1 = Math.min(b.x1, v.x1);
  b.y1 = Math.min(b.y1, v.y1);
  if (b.x1 > b.x0 && b.y1 > b.y0) peindre(b, echelleCtx(ctx));
  ctx.restore();
}

export const fond = (ctx: Ctx, b: Boite, couleur: string): void => {
  ctx.fillStyle = couleur;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
};

/** Forme sans angle rentrant, au millimètre près. */
export function convexe(poly: readonly Vec[]): boolean {
  const s = Math.sign(aire(poly));
  return poly.every((p, i) => {
    const [q, r] = [poly[(i + 1) % poly.length]!, poly[(i + 2) % poly.length]!];
    return ((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x)) * s >= -1e-3 * Math.hypot(r.x - p.x, r.y - p.y) - 1e-9;
  });
}

/** Deux segments se croisent-ils, ou se touchent-ils ? */
const croises = (a: Vec, b: Vec, c: Vec, d: Vec): boolean => {
  const cote = (p: Vec, q: Vec, r: Vec): number => {
    const v = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return Math.abs(v) < 1e-9 ? 0 : v;
  };
  const [u, v, w, x] = [cote(a, b, c), cote(a, b, d), cote(c, d, a), cote(c, d, b)];
  if (u || v || w || x) return u * v <= 0 && w * x <= 0;
  // Sur la même droite : deux épaules d'un T sont alignées sans se toucher.
  const le = (p: Vec): number => (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
  return Math.min(le(b), Math.max(le(c), le(d))) - Math.max(0, Math.min(le(c), le(d))) >= -1e-9;
};

/** Le même retrait pour une salle en L, en T ou en biais : un côté trop court disparaît. Rien si un passage devient trop étroit. */
function rentrerCoude(poly: readonly Vec[], d: number): Vec[] {
  const s = aire(poly) > 0 ? 1 : -1;
  let cotes = poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l < 1e-6) return [];
    const [ux, uy] = [(q.x - p.x) / l, (q.y - p.y) / l];
    return [{ ux, uy, x: p.x - uy * s * d, y: p.y + ux * s * d }];
  });
  while (cotes.length > 2) {
    const n = cotes.length;
    const pts = cotes.map((v, i): Vec | null => {
      const u = cotes[(i - 1 + n) % n]!;
      const det = u.ux * v.uy - u.uy * v.ux;
      if (Math.abs(det) < 1e-3) return u.ux * v.ux + u.uy * v.uy > 0 ? { x: v.x, y: v.y } : null;
      const t = ((v.x - u.x) * v.uy - (v.y - u.y) * v.ux) / det;
      return { x: u.x + u.ux * t, y: u.y + u.uy * t };
    });
    if (pts.some((p) => !p)) return [];
    const res = pts as Vec[];
    // Le côté le plus retourné s'en va, et ses voisins se rejoignent.
    const longs = cotes.map((c, i) => (res[(i + 1) % n]!.x - res[i]!.x) * c.ux + (res[(i + 1) % n]!.y - res[i]!.y) * c.uy);
    const pire = longs.indexOf(Math.min(...longs));
    if (longs[pire]! < -1e-9) {
      cotes = cotes.filter((_, i) => i !== pire);
      continue;
    }
    const noue = res.some((a, i) => res.some((c, k) => k > i + 1 && (i || k < n - 1) && croises(a, res[(i + 1) % n]!, c, res[(k + 1) % n]!)));
    return noue || aire(res) * s <= 0 ? [] : res;
  }
  return [];
}

/** Polygone rétréci de `d` mètres, exact même quand un petit pan coupé disparaît. */
export function rentrer(poly: readonly Vec[], d: number): Vec[] {
  if (!convexe(poly)) return rentrerCoude(poly, d);
  return bordsDe(poly).reduce<Vec[]>((p, f) => (p.length ? couper(p, { ...f, c: f.c - d }) : p), [...poly]);
}

const dedans = (poly: readonly Vec[], p: Vec): boolean => {
  let oui = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) oui = !oui;
  });
  return oui;
};

/** Distance au mur le plus proche ; négative hors de la forme, convexe ou non. */
export function reculCoude(poly: readonly Vec[], p: Vec): number {
  const d = Math.min(...poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
    return Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t);
  }));
  return dedans(poly, p) ? d : -d;
}

/** Le plus grand rectangle d'une salle à angles rentrants, aligné sur `angle` (repère tourné) : c'est sur lui que se cale le motif. */
function plusGrandRectangle(poly: readonly Vec[], angle: number, c: Vec, r: number): Boite {
  const q = poly.map((p) => tourner(p, -angle));
  const m = tourner(c, -angle);
  const k = r * Math.SQRT1_2;
  let mieux: Boite = { x0: m.x - k, y0: m.y - k, x1: m.x + k, y1: m.y + k };
  const rangs = (v: number[]): number[] => v.sort((a, b) => a - b).filter((x, i, t) => !i || x - t[i - 1]! > 0.02);
  const xs = rangs([...q.map((p) => p.x), mieux.x0, mieux.x1]);
  const ys = rangs([...q.map((p) => p.y), mieux.y0, mieux.y1]);
  const surface = (b: Boite): number => (b.x1 - b.x0) * (b.y1 - b.y0);
  /** Un mur entre-t-il dans le rectangle ? */
  const libre = (b: Boite): boolean => dedans(q, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }) && !q.some((a, i) => {
    const e = q[(i + 1) % q.length]!;
    let [t0, t1] = [0, 1];
    for (const [o, d, bas, haut] of [[a.x, e.x - a.x, b.x0 + 0.03, b.x1 - 0.03], [a.y, e.y - a.y, b.y0 + 0.03, b.y1 - 0.03]] as const) {
      if (Math.abs(d) < 1e-9) {
        if (o <= bas || o >= haut) return false;
        continue;
      }
      const [u, v] = [(bas - o) / d, (haut - o) / d];
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 < t1;
  });
  xs.forEach((x0, i) => xs.slice(i + 1).forEach((x1) => ys.forEach((y0, j) => ys.slice(j + 1).forEach((y1) => {
    const b = { x0, y0, x1, y1 };
    if (surface(b) > surface(mieux) + 1e-6 && libre(b)) mieux = b;
  }))));
  return mieux;
}

export interface Mesures {
  /** Point le plus loin des murs, et cette distance. */
  c: Vec;
  r: number;
  /** Ce qui borne la largeur des bordures : `r`, ou moins si la salle a un passage étroit. */
  etroit: number;
  /** Zone où se cale le motif, dans le repère tourné de `angle` autour de `c`. */
  utile: Boite;
}
const mesures = new WeakMap<readonly Vec[], { angle: number; m: Mesures }>();

/** Centre, largeur et zone utile d'une salle, convexe ou non. Calculé une fois par contour : le jeu repeint un sol par morceaux. */
export function mesurer(poly: readonly Vec[], angle: number): Mesures {
  const connu = mesures.get(poly);
  if (connu?.angle === angle) return connu.m;
  const { c, r } = coeur(poly);
  let m: Mesures;
  if (convexe(poly)) m = { c, r, etroit: r, utile: boite(poly.map((p) => tourner({ x: p.x - c.x, y: p.y - c.y }, -angle))) };
  else {
    let souffle = 0;
    while (souffle < r && rentrerCoude(poly, souffle + 0.05).length) souffle += 0.05;
    const b = plusGrandRectangle(poly, angle, c, r);
    const o = tourner(c, -angle);
    m = { c, r, etroit: Math.min(r, souffle * 1.5), utile: { x0: b.x0 - o.x, y0: b.y0 - o.y, x1: b.x1 - o.x, y1: b.y1 - o.y } };
  }
  mesures.set(poly, { angle, m });
  return m;
}

/** Cœur d'une pièce : le point le plus loin de tous les murs (au milieu s'il y en a plusieurs), et cette distance. */
export function coeur(poly: readonly Vec[]): { c: Vec; r: number } {
  const bords = bordsDe(poly);
  const m = { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
  const droite = convexe(poly);
  const recul = (p: Vec): number => (droite ? Math.min(...bords.map((f) => f.a * p.x + f.b * p.y + f.c)) : reculCoude(poly, p));
  const note = (p: Vec): number => recul(p) - 0.03 * Math.hypot(p.x - m.x, p.y - m.y);
  let c = m;
  const b = boite(poly);
  // Une salle en L a plusieurs creux où s'arrêter : partir du meilleur point d'une grille.
  if (!droite) {
    for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) {
      const q = { x: b.x0 + ((b.x1 - b.x0) * i) / 16, y: b.y0 + ((b.y1 - b.y0) * j) / 16 };
      if (note(q) > note(c) + 1e-9) c = q;
    }
  }
  for (let pas = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 4; pas > 0.002; pas /= 2) {
    for (let bouge = true; bouge; ) {
      bouge = false;
      for (let k = 0; k < 12; k++) {
        const q = { x: c.x + Math.cos((k / 6) * Math.PI) * pas, y: c.y + Math.sin((k / 6) * Math.PI) * pas };
        if (note(q) > note(c) + 1e-9) {
          c = q;
          bouge = true;
        }
      }
    }
  }
  return { c, r: recul(c) };
}

/** Reflets d'une surface polie : longues taches claires, en travers de la lumière, aux bords fondus. */
export function lustre(ctx: Ctx, poly: readonly Vec[], graine: number, force: number): void {
  const b = boite(poly);
  const L = versLumiere(ctx);
  const cap = Math.atan2(L.x, -L.y);
  const nb = Math.max(2, Math.round((Math.abs(aire(poly)) / 16) * 5));
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  ctx.fillStyle = alpha(PALETTE.jour, force / 3);
  for (let i = 0; i < nb; i++) {
    const x = b.x0 + hacher(i, graine, 41) * (b.x1 - b.x0);
    const y = b.y0 + ((i + hacher(i, graine, 42)) / nb) * (b.y1 - b.y0);
    const l = 0.7 + 0.8 * hacher(i, graine, 43);
    const e = 0.1 + 0.13 * hacher(i, graine, 44);
    for (const k of [1, 0.72, 0.42]) {
      tracer(ctx, ovale(x, y, l * k, e * k, graine + i, 0.12, cap, 26));
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Veine de marbre : de `a` à `b`, tremblée, sans sortir d'une dalle convexe qui contient a et b. */
function veine(chemin: Path2D, a: Vec, b: Vec, graine: number, ampleur = 0.12): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = 7;
  chemin.moveTo(a.x, a.y);
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    const e = (hacher(k, graine, 51) - 0.5) * 2 * ampleur * l * Math.min(1, 2 * Math.min(t, 1 - t));
    chemin.lineTo(a.x + (b.x - a.x) * t - ((b.y - a.y) / l) * e, a.y + (b.y - a.y) * t + ((b.x - a.x) / l) * e);
  }
}

/** Deux jeux de veines (large et pâle, fine et nette) pour une série de dalles à quatre côtés, en deux tracés. */
export function veiner(ctx: Ctx, dalles: readonly (readonly Vec[])[], teinte: string, graine: number, px: number, force = 1, ancre = false): void {
  const larges = new Path2D();
  const fines = new Path2D();
  const surBord = (q: readonly Vec[], cote: number, t: number): Vec => {
    const a = q[cote % 4]!;
    const b = q[(cote + 1) % 4]!;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  dalles.forEach((q, i) => {
    // Dehors, la veine suit la place de la dalle dans le monde, et non son rang : le sol se peint par blocs.
    const g = ancre ? graine + Math.floor(hacher(Math.round(q[0]!.x * 40), Math.round(q[0]!.y * 40), graine, 69) * 1e5) : graine + i * 13;
    const cote = hacher(g, 61) < 0.5 ? 0 : 1;
    const t = 0.15 + 0.7 * hacher(g, 62);
    const s = 0.15 + 0.7 * hacher(g, 63);
    veine(larges, surBord(q, cote, t), surBord(q, cote + 2, s), g);
    veine(fines, surBord(q, cote, t), surBord(q, cote + 2, s), g);
    if (hacher(g, 64) < 0.75) veine(fines, surBord(q, cote, t), surBord(q, cote + 1, 0.2 + 0.6 * hacher(g, 65)), g + 1, 0.1);
    if (hacher(g, 66) < 0.45) veine(larges, surBord(q, cote + 1, hacher(g, 67)), surBord(q, cote + 2, s), g + 2, 0.1);
  });
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(teinte, 0.26 * force);
  ctx.lineWidth = 0.06;
  ctx.stroke(larges);
  ctx.strokeStyle = alpha(assombrir(teinte, 0.2), 0.6 * force);
  ctx.lineWidth = Math.max(TRAIT.detail, 0.7 / px);
  ctx.stroke(fines);
}

/** Dalle polie ou bloc taillé : dessus, arête éclairée, arête sombre. Joints francs, sans l'usure des pierres du kit. */
export function dallePolie(ctx: Ctx, q: readonly Vec[], couleur: string, L: Vec, px: number, force = 1): void {
  tracer(ctx, q);
  ctx.fillStyle = couleur;
  ctx.fill();
  const s = aire(q) > 0 ? 1 : -1;
  ctx.lineWidth = Math.max(0.026, 1 / px);
  for (const clair of [false, true]) {
    ctx.strokeStyle = clair ? alpha(PALETTE.jour, 0.55 * force) : alpha(PALETTE.fondOmbre, 0.32 * force);
    ctx.beginPath();
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const n = { x: ((b.y - a.y) / l) * s, y: (-(b.x - a.x) / l) * s };
      if (n.x * L.x + n.y * L.y > 0 !== clair) return;
      ctx.moveTo(a.x - n.x * 0.014, a.y - n.y * 0.014);
      ctx.lineTo(b.x - n.x * 0.014, b.y - n.y * 0.014);
    });
    ctx.stroke();
  }
}

/** Losange ajouté au chemin courant : cabochons, frises, pointes de diamant. */
export function losange(ctx: Ctx, x: number, y: number, a: number, b = a): void {
  ajouter(ctx, [{ x: x + a, y }, { x, y: y + b }, { x: x - a, y }, { x, y: y - b }]);
}

// ---------------------------------------------------------------- Toitures

export interface OptionsEcailles {
  graine: number;
  /** Direction de la descente. */
  angle: number;
  usure: number;
  rang: number;
  largeur: number;
  forme: 'plate' | 'arrondie';
  /** Milieu du motif, en travers de la pente (repère tourné). */
  milieu: number;
  contour: string;
  /** Force du reflet : 0.3 terre cuite, au-delà de 0.5 émail. */
  reflet: number;
  /** Irrégularité de pose, 0..1. */
  desordre: number;
  /** Couleur d'une écaille. `rang` : 0 à l'égout, puis en montant ; `p` et `q` : numéros de ses deux diagonales. */
  couleur(rang: number, p: number, q: number, h: number): string;
}

/** Écailles dont la couleur suit un motif. Peintes du bas vers le haut : chaque rang recouvre le précédent et lui fait de l'ombre. */
export function ecaillesMotif(ctx: Ctx, poly: readonly Vec[], o: OptionsEcailles): void {
  const { graine, rang, largeur, desordre } = o;
  dansRepere(ctx, poly, { x: 0, y: 0 }, o.angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, assombrir(o.contour, 0.2));
    ctx.lineJoin = 'round';
    for (let r = Math.ceil(b.x1 / rang) + 1; (r + 2) * rang > b.x0; r--) {
      const haut = r * rang - rang * 0.35;
      const tout = new Path2D();
      const rangee: { c: string; x1: number; ya: number; yb: number; h: number }[] = [];
      const bord = (k: number): number => o.milieu + (k + (r & 1) * 0.5 - 0.5 + (hacher(r, k, graine, 1) - 0.5) * 0.4 * desordre) * largeur;
      const forme = (p: Pick<Path2D, 'moveTo' | 'lineTo' | 'quadraticCurveTo'>, x1: number, ya: number, yb: number, h: number): void => {
        p.moveTo(haut, ya);
        if (o.forme === 'arrondie') {
          const m = (ya + yb) / 2;
          p.lineTo(x1 - rang * 0.5, ya);
          p.quadraticCurveTo(x1 - rang * 0.12, ya, x1, m);
          p.quadraticCurveTo(x1 - rang * 0.12, yb, x1 - rang * 0.5, yb);
        } else {
          p.lineTo(x1 - 0.02, ya + 0.003);
          p.quadraticCurveTo(x1, ya + 0.004, x1, ya + 0.026);
          p.lineTo(x1 + (h - 0.5) * 0.07 * desordre, yb - 0.026);
          p.quadraticCurveTo(x1, yb - 0.004, x1 - 0.02, yb - 0.003);
        }
        p.lineTo(haut, yb);
      };
      for (let i = Math.floor((b.y0 - o.milieu) / largeur) - 1; bord(i) < b.y1; i++) {
        const h = hacher(r, i, graine, 2);
        const a = 2 * i + (r & 1);
        const x1 = (r + 1) * rang + (hacher(r, i, graine, 3) - 0.5) * rang * 0.3 * desordre;
        const t = { c: o.couleur(-1 - r, (a + r) / 2, (a - r) / 2, h), x1, ya: bord(i), yb: bord(i + 1), h };
        rangee.push(t);
        forme(tout, x1, t.ya, t.yb, h);
      }
      ctx.save();
      ctx.translate(rang * 0.14 - L.x * 0.008, -L.y * 0.012);
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.45);
      ctx.fill(tout);
      ctx.restore();
      for (const t of rangee) {
        ctx.fillStyle = t.c;
        ctx.beginPath();
        forme(ctx, t.x1, t.ya, t.yb, t.h);
        ctx.fill();
      }
      ctx.strokeStyle = alpha(o.contour, 0.9);
      ctx.lineWidth = Math.max(TRAIT.detail * 1.15, 0.6 / px);
      ctx.stroke(tout);
      if (px < 18) continue;
      // Arête luisante côté lumière ; sur l'émail, une virgule vive en plus.
      ctx.lineCap = 'round';
      ctx.strokeStyle = alpha(PALETTE.jour, Math.min(0.6, o.reflet));
      ctx.lineWidth = Math.max(0.015, 0.6 / px);
      ctx.beginPath();
      for (const { x1, ya, yb } of rangee) {
        const y = L.y < 0 ? ya + 0.03 : yb - 0.03;
        ctx.moveTo(haut + rang * 0.5, y);
        ctx.lineTo(x1 - rang * (o.forme === 'arrondie' ? 0.45 : 0.15), y);
      }
      ctx.stroke();
      if (o.reflet < 0.5) continue;
      ctx.strokeStyle = alpha(eclaircir(PALETTE.jour, 0.5), 0.75);
      ctx.lineWidth = Math.max(0.026, 0.9 / px);
      ctx.beginPath();
      for (const { x1, ya, yb, h } of rangee) {
        if (h < 0.62) continue;
        const y = ya + (yb - ya) * (L.y < 0 ? 0.38 : 0.62);
        ctx.moveTo(x1 - rang * 0.62, y);
        ctx.lineTo(x1 - rang * 0.42, y);
      }
      ctx.stroke();
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.2 + o.usure * 0.2, taille: 4 });
}

/** Lauzes : pierres plates et lourdes, chacune d'une forme ; les plus grandes en bas du pan. */
export function dallesDeToit(ctx: Ctx, poly: readonly Vec[], o: { graine: number; angle: number; usure: number; teintes: readonly string[]; rang: number; largeur: number }): void {
  const { graine } = o;
  dansRepere(ctx, poly, { x: 0, y: 0 }, o.angle, (b, px) => {
    const L = versLumiere(ctx);
    const encre = assombrir(o.teintes[0]!, 0.76);
    fond(ctx, b, encre);
    // Les rangs se resserrent en montant. On les peint du bas vers le haut.
    for (let r = 0, x1 = 0.02; x1 > b.x0 - 0.3 && r < 80; r++) {
      const k = Math.max(0.56, 0.93 ** r);
      const pas = o.rang * k;
      const large = o.largeur * k;
      if (x1 - pas * 1.4 <= b.x1) {
        const bord = (i: number): number => (i + (r & 1) * 0.5 + (hacher(i, r, graine, 1) - 0.5) * 0.62) * large;
        for (let i = Math.floor(b.y0 / large) - 2; bord(i) < b.y1; i++) {
          const h = (n: number): number => hacher(i, r, graine, n);
          const ya = bord(i) + 0.008;
          const yb = bord(i + 1) - 0.008;
          const bas = x1 + (h(2) - 0.5) * pas * 0.34;
          const haut = x1 - pas * 1.5;
          const e = (yb - ya) * (0.12 + 0.16 * h(3));
          const pts = [
            { x: haut, y: ya }, { x: bas - pas * (0.18 + 0.2 * h(4)), y: ya + 0.02 * h(5) }, { x: bas - 0.03 * h(6), y: ya + e },
            { x: bas + (h(7) - 0.5) * 0.08, y: yb - e * 1.2 }, { x: bas - pas * (0.14 + 0.26 * h(8)), y: yb - 0.02 * h(9) }, { x: haut, y: yb },
          ];
          const c = varierDe(o.teintes[Math.floor(h(10) * o.teintes.length * 0.999)]!, h(11), h(12), 0.13);
          const peau = (dx: number, dy: number, couleur: string): void => {
            ctx.beginPath();
            ajouterArrondi(ctx, pts.map((p) => ({ x: p.x + dx, y: p.y + dy })), 0.05);
            ctx.fillStyle = couleur;
            ctx.fill();
          };
          // Ombre au sol du rang, tranche épaisse, arête claire, dessus.
          peau(0.085 - L.x * 0.02, -L.y * 0.03, alpha(PALETTE.fondOmbre, 0.4));
          peau(0.034, 0, assombrir(c, 0.45));
          ctx.strokeStyle = encre;
          ctx.lineWidth = Math.max(TRAIT.fin, 0.7 / px);
          ctx.stroke();
          peau(0, 0, eclaircir(c, 0.36));
          peau(-L.x * 0.024 - 0.006, -L.y * 0.024, c);
          if (px > 24 && h(13) < 0.5) {
            ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.28);
            ctx.lineWidth = TRAIT.detail;
            ctx.beginPath();
            const y = ya + (yb - ya) * (0.3 + 0.4 * h(14));
            ctx.moveTo(bas - pas * 0.75, y);
            ctx.quadraticCurveTo(bas - pas * 0.5, y + 0.03, bas - pas * 0.2, y + (h(15) - 0.5) * 0.1);
            ctx.stroke();
          }
        }
      }
      x1 -= pas;
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.26 + o.usure * 0.2, taille: 3 });
}

export interface OptionsMetal {
  graine: number;
  angle: number;
  teinte: string;
  /** Couleur des plaques et des coulures : métal à nu ou oxyde pâle. */
  nu: string;
  usure: number;
  /** Longueur et largeur d'une feuille. */
  longueur: number;
  largeur: number;
  milieu: number;
  /** Contraste de la patine, 0..1. */
  patine: number;
  /** Largeur des joints qui descendent la pente (m). */
  joint: number;
}

/** Feuilles de métal à joints debout : patine inégale, plaques d'une autre couleur, coulures dans la pente. */
export function feuillesMetal(ctx: Ctx, poly: readonly Vec[], o: OptionsMetal): void {
  const { graine, teinte, nu, largeur: l, longueur: H } = o;
  const claire = eclaircir(teinte, 0.35);
  dansRepere(ctx, poly, { x: 0, y: 0 }, o.angle, (b, px) => {
    const y0 = o.milieu - l / 2;
    fond(ctx, b, teinte);
    const travers = new Path2D();
    const reflets = new Path2D();
    const coulures = [new Path2D(), new Path2D(), new Path2D()] as const;
    for (let k = Math.floor((b.y0 - y0) / l); y0 + k * l < b.y1; k++) {
      const y = y0 + k * l;
      const dec = (k & 1) * 0.5 * H + (hacher(k, graine, 1) - 0.5) * 0.12;
      for (let i = Math.floor((b.x0 - dec) / H); i * H + dec < b.x1; i++) {
        const x = i * H + dec;
        const h = hacher(k, i, graine, 2);
        // Quelques feuilles, par plages, ont gardé la couleur du métal.
        const aNu = Math.max(0, bruit2(k * 0.45, i * 0.6, graine + 6) * 0.7 + h * 0.45 - 0.7) * 2.6 * o.patine;
        ctx.fillStyle = melanger(varierDe(teinte, h, hacher(k, i, graine, 3), 0.1), nu, Math.min(0.8, aNu));
        ctx.fillRect(x, y, H + 0.01, l);
        // Le bas de chaque feuille, où l'eau stagne, est plus pâle.
        ctx.fillStyle = alpha(claire, 0.16);
        ctx.fillRect(x + H * 0.6, y, H * 0.4, l);
        ctx.fillRect(x + H * 0.82, y, H * 0.18, l);
        travers.moveTo(x, y);
        travers.lineTo(x, y + l);
        reflets.moveTo(x + 0.024, y);
        reflets.lineTo(x + 0.024, y + l);
        for (let c = 0; c < 6; c++) {
          const g = hacher(k * 7 + c, i, graine, 4);
          const yy = y + l * (0.1 + 0.8 * hacher(k * 7 + c, i, graine, 5));
          const deb = x + 0.02 + H * 0.5 * hacher(k * 7 + c, i, graine, 7);
          const chemin = coulures[c % 3]!;
          chemin.moveTo(deb, yy);
          chemin.quadraticCurveTo(deb + 0.2, yy + (g - 0.5) * 0.04, Math.min(x + H, deb + 0.25 + 0.7 * g), yy);
        }
      }
    }
    ctx.lineCap = 'round';
    if (px > 16) {
      [alpha(claire, 0.4), alpha(nu, 0.45), alpha(assombrir(teinte, 0.5), 0.28)].forEach((c, k) => {
        ctx.strokeStyle = c;
        ctx.lineWidth = [0.045, 0.035, 0.02][k]!;
        ctx.stroke(coulures[k]!);
      });
    }
    ctx.strokeStyle = alpha(assombrir(teinte, 0.72), 0.75);
    ctx.lineWidth = Math.max(TRAIT.fin * 0.9, 0.7 / px);
    ctx.stroke(travers);
    ctx.strokeStyle = alpha(claire, 0.7);
    ctx.stroke(reflets);
  });
  voilePeint(ctx, poly, { graine, force: 0.55 * o.patine, taille: 2.8, sombre: melanger(nu, PALETTE.fondOmbre, 0.25), clair: eclaircir(teinte, 0.45) });
  voilePeint(ctx, poly, { graine: graine + 2, force: 0.16 + o.usure * 0.2, taille: 5 });
  dansRepere(ctx, poly, { x: 0, y: 0 }, o.angle, (b, px) => {
    // Joints : ombre d'un côté, corps d'encre, crête claire.
    const L = versLumiere(ctx);
    const y0 = o.milieu - l / 2;
    const s = L.y < 0 ? 1 : -1;
    const j = o.joint;
    for (const [d, w, c] of [[j * 0.85, j * 1.3, alpha(PALETTE.fondOmbre, 0.26)], [0, j, assombrir(teinte, 0.68)], [0, j * 0.66, teinte], [-j * 0.12, j * 0.34, eclaircir(teinte, 0.55)]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(w, (w * 24) / px);
      ctx.beginPath();
      for (let k = Math.floor((b.y0 - y0) / l); y0 + k * l < b.y1 + l; k++) {
        const y = y0 + k * l + d * s;
        ctx.moveTo(b.x0, y);
        for (let x = Math.ceil(b.x0 / 0.5) * 0.5; x < b.x1; x += 0.5) ctx.lineTo(x, y + (hacher(x, k, graine, 8) - 0.5) * 0.014);
        ctx.lineTo(b.x1, y);
      }
      ctx.stroke();
    }
  });
}

// ---------------------------------------------------------------- Crêtes et épis

/** Faîtage ou arêtier de métal, dans le repère de la ligne : x de `debut` à `fin`. Boudin luisant, colliers, et perles si `ouvrage`. */
export function creteMetal(ctx: Ctx, debut: number, fin: number, large: number, teinte: string, ouvrage: boolean, graine: number): void {
  const L = versLumiere(ctx);
  const s = L.y < 0 ? -1 : 1;
  const l = fin - debut;
  const encre = assombrir(teinte, 0.78);
  const bandeau = (y: number, h: number, c: string): void => {
    ctx.fillStyle = c;
    ctx.fillRect(debut, y - h / 2, l, h);
  };
  bandeau(-s * 0.08, large, alpha(PALETTE.fondOmbre, 0.34));
  if (ouvrage) {
    // Feston ajouré de part et d'autre du faîte.
    const n = Math.max(2, Math.round(l / 0.22));
    const perles = new Path2D();
    for (let i = 0; i < n; i++) {
      const x = debut + ((i + 0.5) * l) / n;
      for (const c of [-1, 1]) {
        perles.moveTo(x + 0.066, c * large * 0.6);
        perles.arc(x, c * large * 0.6, 0.066, 0, 7);
      }
    }
    ctx.strokeStyle = encre;
    ctx.lineWidth = 0.045;
    ctx.stroke(perles);
    ctx.fillStyle = eclaircir(teinte, 0.12);
    ctx.fill(perles);
  }
  bandeau(0, large + 0.05, encre);
  bandeau(0, large, teinte);
  bandeau(-s * large * 0.32, large * 0.34, alpha(PALETTE.fondOmbre, 0.34));
  bandeau(s * large * 0.2, large * 0.34, alpha(PALETTE.jour, 0.4));
  bandeau(s * large * 0.22, large * 0.13, alpha(eclaircir(PALETTE.jour, 0.5), 0.65));
  const n = Math.max(1, Math.round(l / (ouvrage ? 0.66 : 0.5)));
  for (let i = 0; i <= n; i++) {
    const x = debut + (i * l) / n + (hacher(i, graine, 3) - 0.5) * 0.02;
    ctx.fillStyle = encre;
    ctx.fillRect(x - 0.045, -large * 0.62, 0.09, large * 1.24);
    ctx.fillStyle = eclaircir(teinte, 0.3);
    ctx.fillRect(x - 0.024, -large * 0.56, 0.036, large * 1.12);
  }
}

/** Pierres plates posées à cheval sur le faîte ou l'arêtier, du bas (x = l) vers le haut. */
export function creteLauzes(ctx: Ctx, l: number, large: number, teintes: readonly string[], graine: number): void {
  const L = versLumiere(ctx);
  const n = Math.max(1, Math.round(l / 0.36));
  const p = l / n;
  for (let i = n - 1; i >= 0; i--) {
    const h = (k: number): number => hacher(i, graine, k);
    const c = varierDe(eclaircir(teintes[Math.floor(h(1) * teintes.length * 0.999)]!, 0.14), h(2), h(3), 0.12);
    const w = (large / 2) * (0.88 + 0.3 * h(4));
    const x = i * p;
    const pts = [{ x: x - 0.05, y: -w * (0.85 + 0.2 * h(5)) }, { x: x + p * (0.82 + 0.2 * h(6)), y: -w * (0.9 + 0.2 * h(10)) }, { x: x + p * (1 + 0.1 * h(7)), y: w * 0.2 }, { x: x + p * (0.82 + 0.2 * h(8)), y: w * (0.9 + 0.2 * h(11)) }, { x: x - 0.05, y: w * (0.85 + 0.2 * h(9)) }];
    const peau = (dx: number, dy: number, couleur: string): void => {
      ctx.beginPath();
      ajouterArrondi(ctx, pts.map((q) => ({ x: q.x + dx, y: q.y + dy })), 0.05);
      ctx.fillStyle = couleur;
      ctx.fill();
    };
    peau(-L.x * 0.07, -L.y * 0.07, alpha(PALETTE.fondOmbre, 0.4));
    peau(0, 0, assombrir(c, 0.4));
    ctx.strokeStyle = assombrir(c, 0.85);
    ctx.lineWidth = TRAIT.moyen;
    ctx.stroke();
    peau(L.x * 0.012, L.y * 0.012, eclaircir(c, 0.4));
    peau(-L.x * 0.012, -L.y * 0.012, c);
    // Le dessus plie sur l'arête : un versant à l'ombre.
    const s = L.y < 0 ? 1 : -1;
    tracer(ctx, [{ x: x - 0.02, y: 0 }, { x: x + p * 0.95, y: 0 }, { x: x + p * 0.8, y: s * w * 0.82 }, { x: x - 0.02, y: s * w * 0.78 }]);
    ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.26);
    ctx.fill();
  }
}

/** Épi de faîtage vu du dessus : socle, tore, boule luisante. */
export function epi(ctx: Ctx, p: Vec, r: number, teinte: string, graine: number): void {
  const L = versLumiere(ctx);
  const rond = (d: number, k: number, c: string): void => {
    ctx.fillStyle = c;
    tracer(ctx, ovale(p.x + L.x * r * d, p.y + L.y * r * d, r * k, r * k, graine, 0.02, 0, 22));
    ctx.fill();
  };
  const encre = assombrir(teinte, 0.8);
  // Il monte haut : son ombre s'étire sur le toit.
  for (const d of [0.5, 1, 1.5]) rond(-d, 1.05 - d * 0.2, alpha(PALETTE.fondOmbre, 0.2));
  rond(0, 1.12, encre);
  rond(0, 0.95, assombrir(teinte, 0.18));
  rond(0.08, 0.82, eclaircir(teinte, 0.2));
  rond(0, 0.64, encre);
  rond(0, 0.52, teinte);
  rond(0.14, 0.3, eclaircir(teinte, 0.45));
  rond(0.2, 0.13, eclaircir(PALETTE.jour, 0.6));
}
