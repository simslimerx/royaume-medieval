import type { Climat, Espece } from '../../carte/contrat';
import { ANIMAUX } from '../../donnees/nature';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { ajouter, tracer } from '../encre';
import { boite, courbe, ovale, tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import type { PoseAnimal } from './deplacement';
import { type Ctx, gelDe, neigeDe } from './outils';

/**
 * Animaux vus de dessus, museau vers +x, autour de (0, 0). Unité de dessin : la longueur de l'espèce.
 * Peu de détails, mais des silhouettes franches : elles doivent se reconnaître à 20 px.
 */

export interface OptionsAnimal {
  /** Fait varier la robe, la taille et les bois d'un individu à l'autre. */
  graine?: number;
  climat?: Climat;
}

/** Une pièce du corps : tous les cernes sont peints avant toutes les couleurs, pour une seule silhouette encrée. */
interface Piece {
  f: readonly Vec[];
  c: string;
  /** Volume arrondi, 0..1. */
  v?: number;
}

const PATTES = '#4a3326';

/** Corps fuselé le long d'un axe, d'après des demi-largeurs [x, w] de la croupe au museau. */
function fuseau(profil: readonly (readonly [number, number])[], plier: (p: Vec) => Vec = (p) => p): Vec[] {
  const haut = courbe(profil.map(([x, w]) => ({ x, y: -w })), 4);
  const bas = courbe(profil.map(([x, w]) => ({ x, y: w })), 4).reverse();
  return [...haut, ...bas].map(plier);
}

function peindrePieces(ctx: Ctx, env: Env, pieces: readonly Piece[], L: number): void {
  // Jamais moins d'un pixel de cerne, jamais plus que ce que la bête supporte.
  const ep = Math.min(0.07, Math.max(0.024 * (0.6 + L * 0.5), 0.9 / env.pxParM)) / L;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (const p of pieces) ajouter(ctx, p.f);
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = ep * 2;
  ctx.stroke();
  const V = versLumiere(ctx);
  for (const p of pieces) {
    tracer(ctx, p.f);
    ctx.fillStyle = p.v ? assombrir(p.c, 0.3 * p.v) : p.c;
    ctx.fill();
    if (!p.v) continue;
    // Dos rond : des aplats emboîtés, de plus en plus clairs, glissés vers la lumière.
    const b = boite(p.f);
    const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    const r = Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2;
    ctx.save();
    ctx.clip();
    for (const [kx, ky, d, clair] of [[0.97, 0.9, 0.14, 0], [0.9, 0.68, 0.2, 0.09], [0.78, 0.4, 0.28, 0.2]] as const) {
      tracer(ctx, p.f.map((q) => ({ x: c.x + (q.x - c.x) * kx + V.x * r * d, y: c.y + (q.y - c.y) * ky + V.y * r * d })));
      ctx.fillStyle = alpha(eclaircir(p.c, clair * p.v), 0.75);
      ctx.fill();
    }
    ctx.restore();
  }
}

const trait = (ctx: Ctx, pts: readonly Vec[], c: string, ep: number, ferme = false): void => {
  tracer(ctx, pts, ferme);
  ctx.strokeStyle = c;
  ctx.lineWidth = ep;
  ctx.stroke();
};
const pois = (ctx: Ctx, pts: readonly Vec[], r: number, c: string): void => {
  ctx.beginPath();
  for (const p of pts) {
    ctx.moveTo(p.x + r, p.y);
    ctx.arc(p.x, p.y, r, 0, 7);
  }
  ctx.fillStyle = c;
  ctx.fill();
};

/** Tête et cou articulés : le point d'attache, l'inclinaison (regard) et l'allonge (brouter tend le cou vers l'avant). */
const tete = (x: number, pose: PoseAnimal, allonge: number) => {
  const a = pose.regard;
  const k = 1 + allonge * pose.broute;
  return (p: Vec): Vec => {
    const t = Math.max(0, Math.min(1, (p.x - x) / 0.2));
    const q = tourner({ x: (p.x - x) * k, y: p.y }, a * t);
    return { x: x + q.x, y: q.y };
  };
};

/** Quatre pattes qui dépassent à peine du corps, en diagonale. */
function pattes(pose: PoseAnimal, avant: number, arriere: number, ecart: number, long: number, larg: number, c: string): Piece[] {
  const p = pose.phase * Math.PI * 2;
  return ([[avant, -1, 0], [avant, 1, Math.PI], [arriere, -1, Math.PI], [arriere, 1, 0]] as const).map(([x, s, d]) => {
    const e = pose.marche * Math.sin(p + d) * long;
    return { f: ovale(x + e, s * ecart, long * 0.62, larg, 1, 0, 0, 12), c };
  });
}

type Dessin = (ctx: Ctx, env: Env, pose: PoseAnimal, g: number, robe: (c: string) => string, o: OptionsAnimal) => void;

/** Cerf et biche : même corps, robe et tête différentes. */
const cervide = (male: boolean): Dessin => (ctx, env, pose, g, robe) => {
  const dos = robe(male ? '#8d5a35' : '#a9713f');
  const T = tete(0.12, pose, 0.14);
  const roulis = pose.marche * Math.sin(pose.phase * Math.PI * 2) * 0.012;
  const corps = fuseau([[-0.46, 0.035], [-0.41, 0.095], [-0.29, 0.128], [-0.13, 0.102], [0, 0.108], [0.1, 0.1], [0.17, 0.05]], (p) => ({ x: p.x, y: p.y + roulis * Math.sin(p.x * 6) }));
  const cou = fuseau([[0.02, male ? 0.07 : 0.055], [0.12, male ? 0.085 : 0.056], [0.24, male ? 0.064 : 0.042], [0.36, 0.045]], T);
  const crane = fuseau([[0.3, 0.035], [0.34, 0.062], [0.4, 0.058], [0.47, 0.034], [0.51, 0.027], [0.525, 0.012]], T);
  const oreille = (s: number): Vec[] => {
    const b = 0.12 * Math.sin(pose.t * 1.9 + s) ** 9;
    return ovale(0, 0, 0.066, 0.027, 1, 0, 0, 12).map((q) => {
      const r = tourner({ x: q.x + 0.055, y: q.y }, s * (1.95 + b));
      return T({ x: 0.335 + r.x, y: s * 0.045 + r.y });
    });
  };
  const pieces: Piece[] = [
    ...pattes(pose, 0.07, -0.33, 0.1, 0.1, 0.028, PATTES),
    { f: ovale(-0.47, 0, 0.05, 0.034, 1, 0, 0, 12), c: '#efe0c0' },
    { f: corps, c: dos, v: 1 },
    { f: cou, c: male ? assombrir(dos, 0.14) : dos, v: 0.6 },
  ];
  const face: Piece[] = [
    { f: oreille(-1), c: eclaircir(dos, 0.2) },
    { f: oreille(1), c: assombrir(dos, 0.12) },
    { f: crane, c: eclaircir(dos, 0.12), v: 0.6 },
  ];
  peindrePieces(ctx, env, pieces, male ? 2 : 1.7);
  peindrePieces(ctx, env, face, male ? 2.6 : 2.2);
  // Croupe claire, échine sombre, taches de la biche.
  tracer(ctx, fuseau([[-0.45, 0.03], [-0.42, 0.075], [-0.37, 0.07], [-0.33, 0.02]]));
  ctx.fillStyle = alpha('#f3e2be', 0.75);
  ctx.fill();
  trait(ctx, courbe([{ x: -0.36, y: 0 }, { x: -0.1, y: 0 }, { x: 0.1, y: 0 }, T({ x: 0.3, y: 0 })], 5), alpha(assombrir(dos, 0.5), 0.38), 0.022);
  if (!male) pois(ctx, Array.from({ length: 12 }, (_, i) => ({ x: -0.34 + (i % 6) * 0.085 + 0.02 * hacher(i, g), y: (i < 6 ? -1 : 1) * (0.05 + 0.035 * hacher(i, g, 1)) })), 0.0115, alpha('#fbeed0', 0.85));
  const nez = T({ x: 0.516, y: 0 });
  pois(ctx, [nez], 0.02, '#2a1c1c');
  pois(ctx, [T({ x: 0.405, y: -0.046 }), T({ x: 0.405, y: 0.046 })], 0.012, PALETTE.encre);
  if (!male) return;
  // Ramure : deux merrains en lyre, andouillers vers l'avant.
  const nb = 2 + Math.floor(hacher(g, 5) * 3);
  const bois: Vec[][] = [];
  for (const s of [-1, 1]) {
    const m = courbe([{ x: 0.35, y: s * 0.03 }, { x: 0.27, y: s * 0.12 }, { x: 0.21, y: s * 0.23 }, { x: 0.27, y: s * 0.33 }, { x: 0.36, y: s * 0.35 }], 6).map(T);
    bois.push(m);
    for (let i = 0; i < nb; i++) {
      const p = m[4 + Math.floor((i / nb) * 17)]!;
      const l = 0.13 - i * 0.014;
      bois.push([p, { x: p.x + l * 0.75, y: p.y + s * l * (0.05 + i * 0.12) }, { x: p.x + l * 1.1, y: p.y - s * l * 0.12 }]);
    }
  }
  const ep = Math.max(0.024, 1 / env.pxParM / 2);
  for (const b of bois) trait(ctx, b, PALETTE.encre, ep + 0.026);
  for (const b of bois) trait(ctx, b, '#d9bd8c', ep);
};

const lapin: Dessin = (ctx, env, pose, g, robe, o) => {
  // Pelage d'été brun-gris, qui blanchit avec l'hiver.
  const blanc = 0.72 * Math.max(neigeDe(o.climat), o.climat?.poids.hiver ?? 0);
  const dos = melanger(robe(['#a08058', '#8d7a68', '#b08c5e'][Math.floor(hacher(g, 7) * 3)]!), '#f1eee8', blanc);
  const s = Math.sin(Math.PI * pose.phase) ** 2 * pose.marche;
  // En plein bond, le corps s'allonge ; à l'arrêt, une boule.
  const e = 1 + 0.28 * s;
  const T = tete(0.12, pose, 0.12);
  const corps = fuseau([[-0.4, 0.07], [-0.34, 0.2], [-0.16, 0.26], [0.04, 0.21], [0.16, 0.13], [0.22, 0.08]].map(([x, w]) => [x! * e, w! / Math.sqrt(e)] as const));
  const crane = fuseau([[0.1, 0.08], [0.17, 0.135], [0.28, 0.13], [0.38, 0.07], [0.42, 0.02]], T).map((p) => ({ x: p.x + 0.08 * s, y: p.y }));
  const oreille = (c: number): Vec[] => ovale(0, 0, 0.19, 0.062, 1, 0, 0, 14).map((q) => {
    const r = tourner({ x: q.x - 0.17, y: q.y }, -c * (0.3 + 0.3 * (1 - s) + 0.1 * Math.sin(pose.t * 1.3 + c)));
    const p = T({ x: 0.22 + r.x, y: c * 0.07 + r.y });
    return { x: p.x + 0.08 * s, y: p.y };
  });
  peindrePieces(ctx, env, [
    { f: ovale(-0.3 * e - 0.12 * s, -0.19, 0.15, 0.055, 1, 0, 0, 12), c: eclaircir(dos, 0.2) },
    { f: ovale(-0.3 * e - 0.12 * s, 0.19, 0.15, 0.055, 1, 0, 0, 12), c: dos },
    { f: ovale(0.2 + 0.2 * s, -0.1, 0.08, 0.045, 1, 0, 0, 10), c: eclaircir(dos, 0.25) },
    { f: ovale(0.2 + 0.2 * s, 0.1, 0.08, 0.045, 1, 0, 0, 10), c: eclaircir(dos, 0.1) },
    { f: ovale(-0.42 * e, 0, 0.09, 0.085, 2, 0.12, 0, 12), c: '#f7f1e4' },
    { f: corps, c: dos, v: 1.2 },
  ], 0.55);
  peindrePieces(ctx, env, [
    { f: crane, c: eclaircir(dos, 0.12), v: 0.8 },
  ], 0.75);
  peindrePieces(ctx, env, [
    { f: oreille(-1), c: eclaircir(dos, 0.15) },
    { f: oreille(1), c: eclaircir(dos, 0.05) },
  ], 0.75);
  for (const c of [-1, 1]) trait(ctx, [oreille(c)[1]!, oreille(c)[7]!], alpha('#d69a8c', 0.8), 0.035);
  pois(ctx, [T({ x: 0.3, y: -0.11 }), T({ x: 0.3, y: 0.11 })].map((p) => ({ x: p.x + 0.08 * s, y: p.y })), 0.026, PALETTE.encre);
};

const renard: Dessin = (ctx, env, pose, _g, robe) => {
  const roux = robe('#c8622a');
  const T = tete(0.12, pose, 0.2);
  const p = pose.phase * Math.PI * 2;
  // La queue balance à contretemps, et lentement quand il s'arrête.
  const b = 0.28 * pose.marche * Math.sin(p) + 0.32 * (1 - pose.marche) * Math.sin(pose.t * 0.8);
  const queue = (de: number, a: number, k = 1): Vec[] => fuseau([[0, 0.02], [-0.1, 0.055], [-0.26, 0.085], [-0.4, 0.065], [-0.5, 0.004]].filter(([x]) => -x! >= de && -x! <= a).map(([x, w]) => [x!, w! * k] as const)).map((q) => {
    const c = b * (-q.x / 0.5);
    const r = tourner(q, c);
    return { x: -0.24 + r.x, y: r.y };
  });
  const oreille = (s: number): Vec[] => [{ x: 0.235, y: s * 0.02 }, { x: 0.19, y: s * 0.12 }, { x: 0.31, y: s * 0.075 }].map(T);
  peindrePieces(ctx, env, [
    ...pattes(pose, 0.11, -0.17, 0.085, 0.09, 0.027, '#3d2a26'),
    { f: queue(0, 1), c: roux, v: 1 },
    { f: fuseau([[-0.28, 0.04], [-0.21, 0.09], [-0.08, 0.085], [0.06, 0.09], [0.16, 0.07], [0.22, 0.04]]), c: roux, v: 1 },
  ], 1.05);
  peindrePieces(ctx, env, [
    { f: fuseau([[0.16, 0.05], [0.23, 0.092], [0.3, 0.085], [0.37, 0.036], [0.45, 0.02], [0.47, 0.008]], T), c: eclaircir(roux, 0.1), v: 0.6 },
    { f: oreille(-1), c: '#3d2a26' },
    { f: oreille(1), c: '#3d2a26' },
  ], 1.4);
  tracer(ctx, queue(0.35, 1, 0.98));
  ctx.fillStyle = '#f6e9d2';
  ctx.fill();
  // Joues blanches, échine foncée, truffe.
  for (const s of [-1, 1]) {
    tracer(ctx, [T({ x: 0.27, y: s * 0.083 }), T({ x: 0.34, y: s * 0.05 }), T({ x: 0.43, y: s * 0.02 }), T({ x: 0.35, y: s * 0.02 })]);
    ctx.fillStyle = '#f6e9d2';
    ctx.fill();
  }
  trait(ctx, [{ x: -0.22, y: 0 }, { x: 0.13, y: 0 }], alpha(assombrir(roux, 0.5), 0.55), 0.03);
  pois(ctx, [T({ x: 0.465, y: 0 })], 0.02, PALETTE.encre);
  pois(ctx, [T({ x: 0.32, y: -0.042 }), T({ x: 0.32, y: 0.042 })], 0.013, PALETTE.encre);
};

const sanglier: Dessin = (ctx, env, pose, g, robe) => {
  const poil = robe('#5d4638');
  const T = tete(0.2, pose, 0.12);
  const oreille = (s: number): Vec[] => [{ x: 0.25, y: s * 0.05 }, { x: 0.2, y: s * 0.15 }, { x: 0.32, y: s * 0.1 }].map(T);
  peindrePieces(ctx, env, [
    ...pattes(pose, 0.17, -0.29, 0.155, 0.075, 0.034, '#33241f'),
    { f: fuseau([[-0.47, 0.04], [-0.42, 0.115], [-0.25, 0.155], [-0.04, 0.17], [0.13, 0.185], [0.26, 0.13], [0.31, 0.07]]), c: poil, v: 1.1 },
  ], 1.45);
  peindrePieces(ctx, env, [
    { f: fuseau([[0.2, 0.1], [0.27, 0.115], [0.36, 0.08], [0.45, 0.05], [0.5, 0.045], [0.515, 0.03]], T), c: eclaircir(poil, 0.1), v: 0.7 },
    { f: oreille(-1), c: eclaircir(poil, 0.14) },
    { f: oreille(1), c: poil },
  ], 1.9);
  // Soies hérissées le long de l'échine.
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const x = -0.42 + 0.66 * hacher(i, g, 1);
    const y = (hacher(i, g, 2) - 0.5) * 0.28;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 0.055, y + y * 0.2);
  }
  ctx.strokeStyle = alpha(eclaircir(poil, 0.42), 0.55);
  ctx.lineWidth = 0.011;
  ctx.stroke();
  trait(ctx, [{ x: -0.42, y: 0 }, { x: -0.1, y: 0 }, { x: 0.24, y: 0 }], alpha('#241614', 0.85), 0.04);
  trait(ctx, courbe([{ x: -0.46, y: 0 }, { x: -0.51, y: 0.02 }, { x: -0.54, y: 0.05 * Math.sin(pose.t * 2.3) }], 3), PALETTE.encre, 0.022);
  for (const s of [-1, 1]) trait(ctx, [T({ x: 0.43, y: s * 0.05 }), T({ x: 0.45, y: s * 0.085 }), T({ x: 0.48, y: s * 0.085 })], '#f7ecd2', 0.02);
  pois(ctx, [T({ x: 0.505, y: 0 })], 0.028, '#a8786a');
  pois(ctx, [T({ x: 0.36, y: -0.06 }), T({ x: 0.36, y: 0.06 })], 0.013, '#150d10');
};

const OISEAUX = [
  { dos: '#4a4652', ventre: '#c8553a', aile: '#393642' },
  { dos: '#5a83ad', ventre: '#ecd37a', aile: '#3f6188' },
  { dos: '#8a6d50', ventre: '#d9c4a0', aile: '#66503c' },
] as const;

/** Oiseau posé ou en vol : l'aile se replie le long du corps ou s'ouvre, selon `vol`. */
const oiseau: Dessin = (ctx, env, pose, g, robe) => {
  const t = OISEAUX[Math.floor(hacher(g, 6) * OISEAUX.length)]!;
  const dos = robe(t.dos);
  const v = pose.vol;
  const battement = Math.sin(pose.t * 13);
  // Plume par plume : envergure réduite quand l'aile bat vers le haut ou le bas.
  const ouvert = v * (0.82 + 0.18 * battement);
  const aile = (s: number): Vec[] => {
    const plie: Vec[] = [{ x: 0.16, y: 0.1 }, { x: 0.12, y: 0.17 }, { x: 0, y: 0.19 }, { x: -0.16, y: 0.17 }, { x: -0.3, y: 0.11 }, { x: -0.42, y: 0.05 }, { x: -0.3, y: 0.04 }, { x: 0, y: 0.05 }];
    const deplie: Vec[] = [{ x: 0.2, y: 0.08 }, { x: 0.3, y: 0.42 }, { x: 0.2, y: 0.78 }, { x: -0.02, y: 1.06 }, { x: -0.08, y: 0.8 }, { x: -0.16, y: 0.55 }, { x: -0.2, y: 0.3 }, { x: -0.16, y: 0.08 }];
    return courbe(plie.map((p, i) => {
      const q = deplie[i]!;
      return { x: p.x + (q.x - 0.06 * battement * v - p.x) * v, y: s * (p.y + (q.y * (ouvert / Math.max(0.01, v)) - p.y) * v) };
    }), 4);
  };
  const T = tete(0.1, pose, 0.16);
  const queue = 0.06 + 0.07 * v;
  peindrePieces(ctx, env, [
    { f: [{ x: -0.25, y: -0.05 }, { x: -0.6, y: -queue }, { x: -0.57, y: 0 }, { x: -0.6, y: queue }, { x: -0.25, y: 0.05 }], c: robe(t.aile) },
    { f: [T({ x: 0.4, y: -0.045 }), T({ x: 0.56, y: 0 }), T({ x: 0.4, y: 0.045 })], c: '#e0a23a' },
    { f: fuseau([[-0.34, 0.05], [-0.18, 0.14], [0.04, 0.175], [0.2, 0.13], [0.28, 0.08]]), c: dos, v: 1 },
    { f: aile(-1), c: eclaircir(robe(t.aile), 0.16) },
    { f: aile(1), c: robe(t.aile) },
    { f: ovale(0.3, 0, 0.13, 0.115, 1, 0, 0, 16).map(T), c: melanger(dos, t.ventre, 0.75), v: 1 },
  ], 0.42);
  for (const s of [-1, 1]) {
    const a = aile(s);
    for (const [i, j] of [[8, 24], [5, 27], [11, 21]] as const) trait(ctx, [a[i]!, a[Math.min(a.length - 1, j)]!], alpha(eclaircir(t.aile, 0.45), 0.45), 0.022);
  }
  pois(ctx, [T({ x: 0.34, y: -0.075 }), T({ x: 0.34, y: 0.075 })], 0.024, PALETTE.encre);
};

const canard: Dessin = (ctx, env, pose, g, robe, o) => {
  const male = hacher(g, 8) < 0.55;
  const dos = robe(male ? '#a79a8a' : '#94704a');
  // Sillage en V, rides douces autour du corps ; rien sur la glace.
  const eau = 1 - gelDe(o.climat);
  for (let i = 0; i < 3; i++) {
    const k = (pose.t * 0.35 + i / 3) % 1;
    ctx.beginPath();
    ctx.ellipse(-0.05, 0, 0.55 + k * 0.45, 0.34 + k * 0.36, 0, 0, 7);
    ctx.strokeStyle = alpha('#dff4ef', 0.4 * (1 - k) * Math.min(1, k * 5) * eau);
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  for (const s of [-1, 1]) trait(ctx, courbe([{ x: 0.1, y: s * 0.3 }, { x: -0.4, y: s * 0.4 }, { x: -0.95, y: s * 0.56 }], 4), alpha('#e6f7f2', 0.4 * pose.marche * eau), 0.028);
  // Tête sous l'eau quand il barbote : elle s'enfonce, le croupion reste.
  const T = tete(0.16, pose, -0.25);
  const roulis = 0.02 * Math.sin(pose.t * 2.1);
  const tour = { x: 0, y: roulis };
  const aile = (s: number): Vec[] => fuseau([[-0.38, 0.015], [-0.2, 0.09], [0.02, 0.1], [0.14, 0.04]], (p) => ({ x: p.x, y: p.y + s * 0.13 + tour.y }));
  peindrePieces(ctx, env, [
    { f: [{ x: -0.36, y: -0.09 }, { x: -0.56, y: -0.03 }, { x: -0.56, y: 0.03 }, { x: -0.36, y: 0.09 }], c: male ? '#2f2b33' : assombrir(dos, 0.2) },
    { f: fuseau([[-0.44, 0.06], [-0.3, 0.2], [-0.04, 0.245], [0.16, 0.18], [0.26, 0.08]]), c: dos, v: 1 },
    { f: aile(-1), c: eclaircir(assombrir(dos, 0.18), 0.12) },
    { f: aile(1), c: assombrir(dos, 0.22) },
    { f: fuseau([[0.12, 0.09], [0.22, 0.095], [0.3, 0.08]], T), c: male ? '#f3ecdc' : eclaircir(dos, 0.15) },
    { f: fuseau([[0.42, 0.05], [0.5, 0.062], [0.56, 0.05], [0.58, 0.02]], T), c: '#e2a338' },
    { f: ovale(0.35, 0, 0.125, 0.105, 1, 0, 0, 16).map(T), c: male ? '#2f7a55' : eclaircir(dos, 0.06), v: 1 },
  ], 0.62);
  for (const s of [-1, 1]) trait(ctx, [{ x: -0.2, y: s * 0.17 }, { x: -0.08, y: s * 0.185 }], '#4a74b8', 0.045);
  pois(ctx, [T({ x: 0.39, y: -0.075 }), T({ x: 0.39, y: 0.075 })], 0.018, PALETTE.encre);
};

/** Poisson : une ombre bleutée sous la surface, avec un éclat d'écailles quand il tourne. */
const poisson: Dessin = (ctx, _env, pose, g, _robe, o) => {
  const onde = (p: Vec): Vec => ({ x: p.x, y: p.y + (0.02 + 0.085 * Math.max(0, 0.25 - p.x)) * Math.sin(pose.phase * 6.283 - (0.4 - p.x) * 4.2) * (0.6 + 0.6 * pose.marche) });
  const corps = fuseau([[-0.34, 0.02], [-0.2, 0.05], [0, 0.105], [0.22, 0.11], [0.38, 0.07], [0.46, 0.015]], onde);
  const queue = [{ x: -0.32, y: 0 }, { x: -0.52, y: -0.12 }, { x: -0.46, y: 0 }, { x: -0.52, y: 0.12 }].map(onde);
  const nageoires = [-1, 1].map((s) => [{ x: 0.2, y: s * 0.09 }, { x: 0.04, y: s * (0.2 + 0.03 * Math.sin(pose.t * 5)) }, { x: 0.06, y: s * 0.09 }].map(onde));
  const profond = 0.68 + 0.22 * hacher(g, 9);
  ctx.save();
  ctx.globalAlpha *= profond * (1 - 0.75 * gelDe(o.climat));
  // Halo flou de l'eau, puis la bête.
  ctx.lineJoin = 'round';
  for (const [ep, a] of [[0.14, 0.12], [0.07, 0.2]] as const) {
    ctx.beginPath();
    for (const f of [corps, queue, ...nageoires]) ajouter(ctx, f);
    ctx.strokeStyle = alpha('#0f2c48', a);
    ctx.lineWidth = ep;
    ctx.stroke();
  }
  ctx.beginPath();
  for (const f of [corps, queue, ...nageoires]) ajouter(ctx, f);
  ctx.fillStyle = hacher(g, 10) < 0.25 ? '#7a4a3c' : '#17344f';
  ctx.fill();
  trait(ctx, [onde({ x: 0.34, y: -0.02 }), onde({ x: 0.1, y: -0.035 }), onde({ x: -0.18, y: -0.015 })], alpha('#a9d6d8', 0.35 + 0.3 * Math.max(0, Math.sin(pose.t * 0.9))), 0.032);
  ctx.restore();
};

const DESSINS: Record<Espece, Dessin> = { cerf: cervide(true), biche: cervide(false), lapin, renard, sanglier, oiseau, canard, poisson };

/** Taille propre à l'individu, en mètres du museau à la croupe. */
export const longueurIndividu = (espece: Espece, graine: number): number => ANIMAUX[espece].longueur * (0.9 + 0.2 * hacher(graine, 31));

/**
 * Peint un animal autour de (0, 0), museau vers +x, en mètres. Coût faible (une trentaine de tracés) :
 * on peut le repeindre à chaque image. L'oiseau en vol grossit un peu, comme s'il montait vers nous.
 */
export function dessinerAnimal(ctx: Ctx, espece: Espece, pose: PoseAnimal, env: Env, options: OptionsAnimal = {}): void {
  const g = options.graine ?? 1;
  const robe = (c: string): string => varierDe(c, hacher(g, 32), hacher(g, 33), 0.13);
  const l = longueurIndividu(espece, g) * (1 + 0.06 * pose.altitude);
  ctx.save();
  ctx.scale(l, l);
  DESSINS[espece](ctx, env, pose, g, robe, options);
  ctx.restore();
}

/** Ombre portée du même animal, dans le même repère : corps, tête, et ailes ouvertes. Le poisson n'en a pas. */
export function ombreAnimal(ctx: Ctx, espece: Espece, pose: PoseAnimal, env: Env, options: OptionsAnimal = {}): void {
  if (espece === 'poisson') return;
  const l = longueurIndividu(espece, options.graine ?? 1);
  const h = ANIMAUX[espece].hauteur;
  const en = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: p.x * l, y: p.y * l }));
  const large = espece === 'lapin' || espece === 'canard' ? 0.22 : espece === 'sanglier' ? 0.18 : 0.12;
  const corps = en(ovale(-0.08, 0, 0.36, large, 1, 0, 0, 16));
  const tetiere = en(ovale(0.24, 0.12 * Math.sin(pose.regard), 0.26, 0.065, 1, 0, pose.regard * 0.5, 14));
  if (pose.altitude > 0.005) {
    ombreSuspendue(ctx, corps, pose.altitude + h * 0.5, env);
    ombreSuspendue(ctx, tetiere, pose.altitude + h * 0.5, env);
    if (pose.vol > 0.01) ombreSuspendue(ctx, en(ovale(0.05, 0, 0.17, 0.15 + 0.85 * pose.vol, 1, 0, 0, 18)), pose.altitude + h * 0.5, env);
    return;
  }
  ombreVolume(ctx, corps, h * 0.75, env);
  ombreSuspendue(ctx, tetiere, h * (0.8 - 0.5 * pose.broute), env);
}
