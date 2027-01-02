import type { AnimalSauvage, Climat, Espece } from '../../carte/contrat';
import { ANIMAUX } from '../../donnees/nature';
import { hacher } from '../alea';
import { CHARPENTES, peindreMembres, placerMembres } from '../attelage/membres';
import type { Env, Vec } from '../contrat';
import { ajouter, echelleCtx, tracer } from '../encre';
import { boite, courbe, normaleEn, ovale, tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import type { PoseAnimal } from './deplacement';
import { estLievre } from './lievre';
import { type Ctx, dans, deplacer, gelDe, neigeDe } from './outils';

/**
 * Animaux vus de dessus, museau vers +x, autour de (0, 0). Unité de dessin : la longueur de l'espèce.
 * Même main que les chats et les chiens de la maison (`meubles/animaux.ts`) : membres articulés, cuisses
 * et épaules marquées, mèches, cerne plus gras à l'ombre. La silhouette doit se reconnaître à 20 px.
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

const TOUR = Math.PI * 2;
/** Cerne brun plutôt que noir, et couleurs rapprochées du sous-bois : les bêtes se fondent dans le décor. */
const ENCRE = melanger(PALETTE.encre, '#6b5a44', 0.3);
const sourdine = (c: string, force = 0.22): string => melanger(c, '#7f7a5e', force);

/** Corps fuselé le long d'un axe, d'après des demi-largeurs [x, w] de la croupe au museau. */
function fuseau(profil: readonly (readonly [number, number])[], plier: (p: Vec) => Vec = (p) => p): Vec[] {
  const haut = courbe(profil.map(([x, w]) => ({ x, y: -w })), 4);
  const bas = courbe(profil.map(([x, w]) => ({ x, y: w })), 4).reverse();
  return [...haut, ...bas].map(plier);
}

function peindrePieces(ctx: Ctx, env: Env, pieces: readonly Piece[], L: number): void {
  cerner(ctx, pieces.map((p) => p.f), Math.max(0.0055, 0.4 / env.pxParM) / L);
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

const v = (pts: readonly (readonly [number, number])[]): Vec[] => pts.map(([x, y]) => ({ x, y }));

/** Épaisseur du cerne, en unités de l'animal : fin, pour que l'animal reste discret, mais jamais imperceptible. */
const cerne = (env: Env, espece: Espece): number => Math.max(ANIMAUX[espece].longueur < 0.7 ? 0.0055 : 0.0085, 0.4 / env.pxParM) / ANIMAUX[espece].longueur;

/** Contour symétrique et lissé, d'après des demi-largeurs [x, w] : la taille se creuse, les hanches ressortent. */
const symetrique = (profil: readonly (readonly [number, number])[]): Vec[] => {
  const haut = profil.map(([x, w]) => ({ x, y: -w }));
  const q = [...haut, ...profil.map(([x, w]) => ({ x, y: w })).reverse()];
  const n = 5;
  return courbe([q[q.length - 1]!, ...q, q[0]!, q[1]!], n).slice(n, n * (q.length + 1));
};

/** Tige effilée de la largeur w0 à w1 le long d'une courbe : cou, patte, andouiller. */
function effile(points: readonly Vec[], w0: number, w1: number, n = 5): Vec[] {
  const axe = courbe(points, n);
  const g: Vec[] = [];
  const d: Vec[] = [];
  axe.forEach((p, i) => {
    const o = normaleEn(axe, i, false);
    const w = (w0 + ((w1 - w0) * i) / (axe.length - 1)) / 2;
    g.push({ x: p.x + o.x * w, y: p.y + o.y * w });
    d.push({ x: p.x - o.x * w, y: p.y - o.y * w });
  });
  return [...g, ...d.reverse()];
}

/** Cerne commun de plusieurs formes, plus gras du côté de l'ombre : à peindre avant leurs couleurs. */
function cerner(ctx: Ctx, formes: readonly (readonly Vec[])[], ep: number): void {
  const V = versLumiere(ctx);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = ENCRE;
  ctx.lineWidth = ep * 2;
  for (const k of [0, 0.4]) {
    ctx.beginPath();
    for (const f of formes) ajouter(ctx, deplacer(f, -V.x * ep * k, -V.y * ep * k));
    ctx.stroke();
  }
}

interface OptionsPelage {
  /** Cerne ; absent = pièce fondue dans le corps. */
  ep?: number;
  /** Modelé, 0..1. */
  force?: number;
  /** Nombre et longueur des mèches ; `epi` : écart de leur direction. */
  meches?: number;
  long?: number;
  /** Bord clair du ventre sur les flancs. */
  flancs?: string;
  motif?: () => void;
}

/** Pelage : teinte, flancs clairs, motif, mèches couchées vers la croupe, puis lumière du haut-gauche. */
function pelage(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, o: OptionsPelage = {}): void {
  const { ep = 0, force = 0.6, meches = 26, long = 0.035 } = o;
  if (ep) cerner(ctx, [forme], ep);
  const b = boite(forme);
  const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  ctx.save();
  tracer(ctx, forme);
  ctx.fillStyle = teinte;
  ctx.fill();
  ctx.clip();
  if (o.flancs) {
    for (const [w, a] of [[0.34, 0.22], [0.2, 0.32], [0.09, 0.4]] as const) trait(ctx, forme, alpha(o.flancs, a), h * w, true);
  }
  o.motif?.();
  // De loin, les mèches ne feraient que salir la robe.
  if (meches && echelleCtx(ctx) > 24) {
    ctx.lineWidth = Math.min(0.012, h * 0.05);
    for (const [c, k] of [[alpha(assombrir(teinte, 0.6), 0.42), 0], [alpha(eclaircir(teinte, 0.6), 0.45), 50]] as const) {
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let i = 0; i < meches; i++) {
        const x = b.x0 + hacher(graine, i, k) * l;
        const y = b.y0 + hacher(graine, i, k + 1) * h;
        // Le poil s'écarte de l'échine en allant vers l'arrière.
        const e = ((y - (b.y0 + b.y1) / 2) / h) * 0.9;
        const t = long * (0.6 + 0.8 * hacher(graine, i, k + 2));
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - t * 0.5, y + e * t * 0.2, x - t, y + e * t);
      }
      ctx.stroke();
    }
  }
  const V = versLumiere(ctx);
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const R = (Math.abs(V.x) * l + Math.abs(V.y) * h) / 2;
  const g = ctx.createLinearGradient(c.x + V.x * R, c.y + V.y * R, c.x - V.x * R, c.y - V.y * R);
  g.addColorStop(0, alpha(PALETTE.jour, 0.42 * force));
  g.addColorStop(0.42, alpha(PALETTE.jour, 0));
  g.addColorStop(0.55, alpha(PALETTE.fondOmbre, 0));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.62 * force));
  ctx.fillStyle = g;
  ctx.fillRect(b.x0, b.y0, l, h);
  // Liseré d'ombre tout autour : c'est lui qui arrondit le dos.
  trait(ctx, forme, alpha(PALETTE.fondOmbre, 0.2 * force), h * 0.12, true);
  ctx.restore();
}

/** Cuisse ou épaule : bosse posée sur le corps, cernée du seul côté du dos par un pli léger. */
function masse(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number, teinte: string, graine: number, pli: string): void {
  const f = ovale(x, y, rx, ry, graine, 0.03, a, 22);
  ctx.save();
  ctx.lineJoin = 'round';
  trait(ctx, f, alpha(pli, 0.3), ry * 0.42, true);
  ctx.restore();
  pelage(ctx, f, teinte, graine, { force: 0.5, meches: 8, long: 0.03 });
  const dos = f.filter((p) => (p.y - y) * Math.sign(y) < ry * 0.25);
  if (dos.length > 3) trait(ctx, ovale(x, y, rx, ry, graine, 0.03, a, 22).filter((_, i) => (i + (y > 0 ? 11 : 0)) % 22 < 8), alpha(pli, 0.6), 0.009);
}

interface Patte {
  /** Attache, coude et pied au repos, côté y > 0. */
  attache: readonly [number, number];
  coude: readonly [number, number];
  pied: readonly [number, number];
}

/** Quatre pattes articulées qui dépassent sur les côtés et avancent en diagonale. `bout` : sabot ou chaussette. */
export function pattes(ctx: Ctx, pose: PoseAnimal, avant: Patte, arriere: Patte, pas: number, w: number, teinte: string, bout: string, part: number, ep: number): void {
  const p = pose.phase * TOUR;
  const membres = ([[avant, -1, 0], [avant, 1, Math.PI], [arriere, -1, Math.PI], [arriere, 1, 0]] as const).map(([m, s, d]) => {
    const e = pose.marche * Math.sin(p + d) * pas;
    // La patte levée se rapproche du corps.
    const leve = 1 - 0.16 * pose.marche * Math.max(0, Math.cos(p + d));
    const pied = { x: m.pied[0] + e, y: s * m.pied[1] * leve };
    const axe = courbe([{ x: m.attache[0], y: s * m.attache[1] }, { x: m.coude[0] + e * 0.45, y: s * m.coude[1] * leve }, pied], 5);
    const f = effile([axe[0]!, axe[5]!, axe[10]!], w, w * 0.62);
    const q = axe[10]!;
    const o = axe[8]!;
    const l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
    const u = { x: (q.x - o.x) / l, y: (q.y - o.y) / l };
    const k = w * part;
    const sabot = effile([{ x: q.x - u.x * k, y: q.y - u.y * k }, { x: q.x, y: q.y }, { x: q.x + u.x * w * 0.55, y: q.y + u.y * w * 0.55 }], w * 0.7, w * 0.62, 3);
    return { f, sabot, axe };
  });
  cerner(ctx, membres.flatMap((m) => [m.f, m.sabot]), ep);
  const V = versLumiere(ctx);
  for (const m of membres) {
    tracer(ctx, m.f);
    ctx.fillStyle = teinte;
    ctx.fill();
    tracer(ctx, m.sabot);
    ctx.fillStyle = bout;
    ctx.fill();
    trait(ctx, deplacer(m.axe, V.x * w * 0.16, V.y * w * 0.16), alpha(PALETTE.jour, 0.24), w * 0.24);
  }
}

/** Où se trouve la tête, au bout d'un cou articulé : le regard plie d'abord le cou, puis la nuque. */
function porter(pose: PoseAnimal, base: number, cou: number, allonge: number): { axe: Vec[]; x: number; y: number; angle: number; k: number } {
  const l = cou * (1 + allonge * pose.broute);
  const [a1, a2] = [pose.regard * 0.35, pose.regard * 0.75];
  const m = { x: base + Math.cos(a1) * l * 0.5, y: Math.sin(a1) * l * 0.5 };
  const bout = { x: m.x + Math.cos(a2) * l * 0.5, y: m.y + Math.sin(a2) * l * 0.5 };
  // Tête basse, elle est plus loin de nous : un rien plus petite.
  return { axe: [{ x: base, y: 0 }, m, bout], ...bout, angle: pose.regard, k: 1 - 0.07 * pose.broute };
}

/** Deux yeux en amande, avec leur éclat. */
function yeux(ctx: Ctx, x: number, y: number, r: number): void {
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x, s * y, r * 1.25, r * 0.85, -s * 0.35, 0, 7);
    ctx.fillStyle = PALETTE.encre;
    ctx.fill();
  }
  pois(ctx, [{ x: x - r * 0.2, y: -y - r * 0.2 }, { x: x - r * 0.2, y: y - r * 0.2 }], r * 0.32, '#fff6e0');
}

/** Oreille en feuille : dehors, puis le creux plus clair. */
function oreilles(ctx: Ctx, x: number, y: number, l: number, w: number, a: number, dehors: string, dedans: string, ep: number, bouge: (s: number) => number = () => 0): void {
  const formes = [-1, 1].map((s) => ({ s, f: v([[0, -0.32], [0.3, -0.5], [0.68, -0.4], [1, 0], [0.68, 0.4], [0.3, 0.5], [0, 0.32]]).map((p) => {
    const q = tourner({ x: p.x * l, y: p.y * w }, s * (a + bouge(s)));
    return { x: x + q.x, y: s * y + q.y };
  }) }));
  cerner(ctx, formes.map((o) => o.f), ep);
  for (const { s, f } of formes) {
    tracer(ctx, f);
    ctx.fillStyle = dehors;
    ctx.fill();
    const m = { x: x + Math.cos(s * a) * l * 0.42, y: s * y + Math.sin(s * a) * l * 0.42 };
    tracer(ctx, f.map((p) => ({ x: m.x + (p.x - m.x) * 0.62, y: m.y + (p.y - m.y) * 0.56 })));
    ctx.fillStyle = dedans;
    ctx.fill();
  }
}

type Dessin = (ctx: Ctx, env: Env, pose: PoseAnimal, g: number, robe: (c: string) => string, o: OptionsAnimal) => void;

/** Cerf et biche : même charpente ; le cerf a la crinière, l'encolure forte et les bois. */
const cervide = (male: boolean): Dessin => (ctx, env, pose, g, robe) => {
  const espece = male ? 'cerf' : 'biche';
  const ep = cerne(env, espece);
  const dos = robe(male ? '#96602f' : '#b57a42');
  const sombre = assombrir(dos, 0.45);
  const creme = sourdine('#f0deb6', 0.16);
  const roulis = pose.marche * Math.sin(pose.phase * TOUR) * 0.01;
  const c = porter(pose, 0.1, 0.225, 0.12);
  pattes(ctx, pose, { attache: [0.03, 0.05], coude: [0.045, 0.115], pied: [0.11, 0.15] }, { attache: [-0.29, 0.06], coude: [-0.375, 0.132], pied: [-0.325, 0.172] }, 0.085, 0.037, eclaircir(dos, 0.06), '#33241f', 0.7, ep);
  // Queue courte, claire dessous, qui frétille par moments.
  const q = 0.5 * Math.sin(pose.t * 6) * Math.max(0, Math.sin(pose.t * 0.7)) ** 6;
  const queue = effile([{ x: -0.42, y: 0 }, { x: -0.475, y: 0.012 * q }, { x: -0.52, y: 0.05 * q }], 0.056, 0.02);
  cerner(ctx, [queue], ep);
  tracer(ctx, queue);
  ctx.fillStyle = creme;
  ctx.fill();
  trait(ctx, [{ x: -0.42, y: 0 }, { x: -0.49, y: 0.02 * q }], sombre, 0.018);
  // Croupe ronde, taille creusée, épaules, poitrail étroit : jamais un tube.
  const corps = symetrique([[-0.45, 0.032], [-0.405, 0.088], [-0.31, 0.117], [-0.2, 0.093], [-0.1, 0.078], [-0.01, 0.094], [0.06, 0.092], [0.13, 0.05], [0.16, 0.02]]).map((p) => ({ x: p.x, y: p.y + roulis * Math.sin(p.x * 6) }));
  const cou = effile(c.axe, male ? 0.135 : 0.094, male ? 0.082 : 0.062, 4);
  cerner(ctx, [corps, cou], ep);
  pelage(ctx, corps, dos, g, {
    flancs: creme,
    meches: 42,
    motif() {
      // Miroir clair de la croupe, bordé de sombre.
      const miroir = symetrique([[-0.47, 0.03], [-0.44, 0.062], [-0.395, 0.052], [-0.365, 0.01]]);
      trait(ctx, miroir, alpha(sombre, 0.55), 0.02, true);
      tracer(ctx, miroir);
      ctx.fillStyle = creme;
      ctx.fill();
    },
  });
  for (const s of [-1, 1]) {
    masse(ctx, -0.3, s * 0.062, 0.088, 0.046, s * 0.22, eclaircir(dos, 0.05), g + 2 + s, sombre);
    masse(ctx, 0.02, s * 0.052, 0.072, 0.036, s * 0.3, eclaircir(dos, 0.05), g + 5 + s, sombre);
  }
  pelage(ctx, cou, male ? assombrir(dos, 0.2) : dos, g + 3, { force: 0.6, meches: male ? 30 : 14, long: male ? 0.06 : 0.035 });
  // Raie de mulet, de la nuque à la queue.
  const echine = courbe([{ x: -0.36, y: 0 }, { x: -0.12, y: 0 }, c.axe[0]!, c.axe[1]!, c.axe[2]!], 5);
  trait(ctx, echine, alpha(sombre, 0.35), 0.034);
  trait(ctx, echine, alpha(sombre, 0.6), 0.014);
  if (!male) {
    pois(ctx, Array.from({ length: 22 }, (_, i) => {
      const x = -0.35 + (Math.floor(i / 2) % 11) * 0.038 + 0.014 * hacher(i, g);
      return { x, y: (i % 2 ? 1 : -1) * (0.026 + 0.042 * hacher(i, g, 1)) };
    }), 0.0085, alpha('#fdf1d6', 0.9));
  }
  dans(ctx, c.x, c.y, c.angle, () => {
    const o = (s: number): number => 0.22 * Math.max(0, Math.sin(pose.t * 1.3 + s * 1.4)) ** 7;
    oreilles(ctx, -0.012, 0.034, male ? 0.1 : 0.115, male ? 0.046 : 0.056, 1.95, eclaircir(dos, 0.1), sourdine('#e7c3a0', 0.2), ep, o);
    const crane = symetrique([[-0.045, 0.022], [-0.015, 0.045], [0.03, 0.05], [0.075, 0.035], [0.125, 0.024], [0.155, 0.024], [0.172, 0.012]]);
    pelage(ctx, crane, eclaircir(dos, 0.08), g + 7, {
      ep,
      force: 0.55,
      meches: 12,
      long: 0.022,
      motif() {
        // Chanfrein sombre, tour de museau clair.
        tracer(ctx, symetrique([[-0.03, 0.008], [0.03, 0.022], [0.1, 0.011], [0.13, 0.006]]));
        ctx.fillStyle = alpha(sombre, 0.42);
        ctx.fill();
        tracer(ctx, symetrique([[0.118, 0.03], [0.14, 0.03], [0.18, 0.03]]));
        ctx.fillStyle = alpha(creme, 0.75);
        ctx.fill();
      },
    });
    yeux(ctx, 0.052, 0.039, 0.0115);
    tracer(ctx, symetrique([[0.15, 0.012], [0.163, 0.017], [0.178, 0.009]]));
    ctx.fillStyle = '#2b2026';
    ctx.fill();
    if (male) ramure(ctx, 3 + Math.floor(hacher(g, 5) * 3), ep);
  }, c.k);
};

/** Bois du cerf, dans le repère de la tête : deux merrains en lyre, exactement symétriques. `cors` : pointes par bois. */
function ramure(ctx: Ctx, cors: number, ep: number): void {
  const merrain = courbe(v([[0.0, 0.02], [-0.055, 0.075], [-0.085, 0.155], [-0.055, 0.235], [0.02, 0.285], [0.085, 0.285]]), 6);
  const cotes = ([-1, 1] as const).map((s) => {
    const en = (p: Vec): Vec => ({ x: p.x, y: p.y * s });
    const formes = [effile([0, 6, 12, 18, 24, 30].map((i) => en(merrain[i]!)), 0.03, 0.009, 4)];
    // Andouiller d'œil près de la tête, chevillure au milieu, puis l'empaumure en fourche.
    const pointes = [[4, 0.1, 0.045], [12, 0.105, 0.0], [19, 0.092, -0.02], [24, 0.05, 0.07], [27, 0.072, -0.03]] as const;
    pointes.slice(0, cors).forEach(([i, dx, dy]) => {
      const p = merrain[i]!;
      formes.push(effile([p, { x: p.x + dx * 0.55, y: p.y + dy * 0.85 + 0.012 }, { x: p.x + dx, y: p.y + dy }].map(en), 0.022, 0.005, 4));
    });
    return formes;
  });
  const tout = cotes.flat();
  cerner(ctx, tout, ep);
  const V = versLumiere(ctx);
  ctx.beginPath();
  for (const f of tout) ajouter(ctx, f);
  ctx.fillStyle = sourdine('#c9a56d', 0.18);
  ctx.fill();
  for (const s of [-1, 1]) trait(ctx, merrain.slice(2, 27).map((p) => ({ x: p.x + V.x * 0.004, y: p.y * s + V.y * 0.004 })), alpha('#fbeccb', 0.8), 0.007);
  // Meules, à la base.
  pois(ctx, [{ x: 0.002, y: -0.021 }, { x: 0.002, y: 0.021 }], 0.015, '#7c5a3a');
}

/** Ce qui sépare le lapin de garenne du lièvre. Mesures en parts de la longueur, comme tout dessin d'animal. */
interface Leporide {
  longueur: number;
  robes: readonly string[];
  nuque: string;
  /** Largeur du corps, taille de la tête. */
  corps: number;
  tete: number;
  oreille: number;
  /** Part noire au bout de l'oreille. */
  noir: number;
  /** Longueur des pattes. */
  patte: number;
  queue: string;
}
const LAPIN: Leporide = { longueur: ANIMAUX.lapin.longueur, robes: ['#8f7a5c', '#857662', '#96805a'], nuque: '#ad6f3c', corps: 1, tete: 1.17, oreille: 0.32, noir: 0.1, patte: 1, queue: '#574839' };
const LIEVRE: Leporide = { longueur: 0.62, robes: ['#a3733f', '#ad7a42', '#996a3c'], nuque: '#b8763c', corps: 0.84, tete: 1, oreille: 0.4, noir: 0.3, patte: 1.25, queue: '#241d1c' };

/** Valeur au moment `t` (0..1) d'un cycle décrit par ses repères [t, valeur], en fondu ; le dernier repère vaut le premier. */
function auCycle(t: number, reperes: readonly (readonly [number, number])[]): number {
  let i = 0;
  while (i < reperes.length - 2 && t > reperes[i + 1]![0]) i++;
  const [[t0, v0], [t1, v1]] = [reperes[i]!, reperes[i + 1]!];
  const u = (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, (t - t0) / (t1 - t0))))) / 2;
  return v0 + (v1 - v0) * u;
}

const leporide = (G: Leporide): Dessin => (ctx, env, pose, g, robe, o) => {
  // Le garenne ne blanchit pas : son poil d'hiver est seulement plus gris et plus pâle.
  const pale = 0.24 * Math.max(neigeDe(o.climat), o.climat?.poids.hiver ?? 0);
  const ep = Math.max(0.0055, 0.4 / env.pxParM) / G.longueur;
  const hiver = (c: string): string => melanger(c, '#cfc8ba', pale);
  const dos = hiver(robe(G.robes[Math.floor(hacher(g, 7) * 3)]!));
  const pli = assombrir(dos, 0.55);
  const flanc = melanger(eclaircir(dos, 0.3), '#d8c4a0', 0.35);
  const roux = hiver(sourdine(G.nuque, 0.1));

  // ── Le bond, de réception en réception. Les postérieurs se posent devant les antérieurs, détendent tout le corps, traînent, reviennent.
  const m = pose.marche;
  const f = ((pose.phase % 1) + 1) % 1;
  const enBond = (repos: number, reperes: readonly (readonly [number, number])[]): number => repos + (auCycle(f, reperes) - repos) * m;
  const talon = enBond(-0.3, [[0, 0.03], [0.14, -0.08], [0.32, -0.38], [0.5, -0.43], [0.72, -0.27], [0.9, 0], [1, 0.03]]);
  /** Où pointent les orteils : 1 devant le talon, -1 derrière lui quand la patte a fini de pousser. */
  const orteils = enBond(1, [[0, 1], [0.12, 1], [0.32, -0.8], [0.5, -1], [0.7, -0.35], [0.86, 0.9], [1, 1]]);
  const main = enBond(0.15, [[0, 0.06], [0.22, 0.2], [0.5, 0.42], [0.72, 0.36], [0.88, 0.14], [1, 0.06]]);
  const s = enBond(0, [[0, -0.35], [0.2, 0.3], [0.45, 1], [0.7, 0.55], [1, -0.35]]);
  const e = 1 + 0.17 * s;
  const w = G.corps * (1 - 0.13 * s);
  const c = porter(pose, 0.15 * e, 0.12, 0.6);

  // ── Pattes : le pied long et étroit, à plat contre la cuisse à l'arrêt ; de petites mains sous le poitrail.
  const L = 0.23 * G.patte;
  const membres = [-1, 1].flatMap((k) => {
    // Un postérieur devance un peu l'autre, et les mains se posent l'une après l'autre.
    const d = k * 0.022 * m;
    const recul = (1 - orteils) / 2;
    const [tx, ty] = [talon + d, k * (0.142 * G.corps + 0.012 * m - 0.055 * recul)];
    // Talon fin, plante large, orteils arrondis ; dressé pendant l'élan, le pied se voit raccourci.
    const pied = symetrique([[-0.02, 0.012], [0.02, 0.02], [0.5, 0.021], [0.78, 0.027], [0.94, 0.022], [1, 0.008]]).map((p) => ({ x: tx + p.x * L * (Math.abs(orteils) < 0.3 ? Math.sign(orteils || 1) * 0.3 : orteils), y: ty + p.y + k * 0.01 * Math.sin(Math.PI * p.x) }));
    const jambe = effile([{ x: -0.17 * e, y: k * 0.085 * w }, { x: (-0.2 * e + tx) / 2, y: k * 0.12 * w }, { x: tx + 0.015, y: ty }], 0.085, 0.046, 4);
    const mx = main * (0.9 + 0.1 * G.patte) - d * 1.6;
    const bras = effile([{ x: 0.08 * e, y: k * 0.06 }, { x: (0.08 * e + mx) / 2 + 0.02, y: k * 0.068 }, { x: mx + 0.03, y: k * 0.052 }], 0.05, 0.034, 4);
    const patte = ovale(mx + 0.035, k * 0.052, 0.034, 0.021, 1, 0, 0, 14);
    return [jambe, pied, bras, patte];
  });
  cerner(ctx, membres, ep);
  for (const f of membres) {
    tracer(ctx, f);
    ctx.fillStyle = melanger(flanc, dos, 0.25);
    ctx.fill();
  }

  // ── Queue courte, brune dessus ; relevée en fuite, elle montre son blanc.
  const [q, fuite] = [-0.415 * e, m];
  const queue = symetrique([[q - 0.085, 0.012], [q - 0.066, 0.036], [q - 0.015, 0.044], [q + 0.04, 0.03]]);
  cerner(ctx, [queue], ep);
  tracer(ctx, queue);
  ctx.fillStyle = sourdine('#f2ece0', 0.1);
  ctx.fill();
  tracer(ctx, symetrique([[q - 0.082 + 0.044 * fuite, 0.009], [q - 0.062 + 0.036 * fuite, 0.031 - 0.012 * fuite], [q, 0.041 - 0.01 * fuite], [q + 0.05, 0.028]]));
  ctx.fillStyle = G.queue;
  ctx.fill();

  // ── Corps souple : croupe ronde, taille prise, épaules ; il se plie un peu vers où la bête regarde.
  const onde = (p: Vec): Vec => ({ x: p.x, y: p.y + 0.05 * pose.regard * Math.max(0, p.x + 0.05) });
  const corps = symetrique([[-0.425, 0.045], [-0.385, 0.098], [-0.29, 0.146], [-0.18, 0.148], [-0.07, 0.12], [0.03, 0.109], [0.11, 0.1], [0.18, 0.068], [0.22, 0.03]].map(([x, l]) => [x! * e, l! * w] as const)).map(onde);
  pelage(ctx, corps, dos, g, { ep, flancs: flanc, meches: 64, long: 0.05, motif() {
    // Échine sombre, nuque rousse.
    const dosse = [{ x: -0.36 * e, y: 0 }, { x: -0.05, y: 0 }, { x: 0.1 * e, y: 0 }];
    trait(ctx, dosse, alpha(pli, 0.16), 0.13 * w);
    trait(ctx, dosse, alpha(pli, 0.2), 0.055 * w);
    for (const r of [0.075, 0.05]) pois(ctx, [onde({ x: 0.14 * e, y: 0 })], r, alpha(roux, 0.45));
  } });
  for (const k of [-1, 1]) {
    masse(ctx, -0.235 * e, k * 0.084 * w, 0.135 + 0.02 * s, 0.063 * w, k * 0.2, eclaircir(dos, 0.05), g + 2 + k, pli);
    masse(ctx, 0.075 * e, k * 0.066 * w, 0.075 + 0.015 * s, 0.038 * w, k * 0.25, eclaircir(dos, 0.04), g + 5 + k, pli);
  }
  // Poil mêlé : de courtes touches rousses parmi les sombres et les claires.
  if (echelleCtx(ctx) > 24) {
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const x = (-0.38 + 0.52 * hacher(g, i, 61)) * e;
      const y = (hacher(g, i, 62) - 0.5) * 0.2 * w;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 0.035, y + y * 0.12);
    }
    ctx.strokeStyle = alpha(roux, 0.6);
    ctx.lineWidth = 0.009;
    ctx.stroke();
  }

  // Le cou, qui s'allonge pour brouter.
  const cou = effile(c.axe, 0.155 * G.corps, 0.115 * G.tete, 4);
  cerner(ctx, [cou.slice(6, 12)], ep * 0.5);
  pelage(ctx, cou, melanger(dos, roux, 0.3), g + 3, { force: 0.35, meches: 14, long: 0.03 });

  dans(ctx, c.x, c.y, c.angle, () => {
    // Oreilles : dressées et tournées quand il écoute, basses quand il broute, plaquées sur le dos quand il file.
    const guet = (1 - m) * (1 - 0.8 * pose.broute);
    const oreille = (k: number): { f: Vec[]; creux: Vec[]; bout: Vec[]; axe: Vec[] } => {
      const tourne = 0.16 * guet * Math.sin(pose.t * 1.3 + k * 1.9);
      const a = k * (Math.PI - 0.13 - 0.1 * (1 - m) - 0.42 * guet + tourne);
      // Dressée, on la voit d'en haut : plus courte, plus ouverte.
      const [l, h] = [G.oreille * (1 - 0.24 * guet), 0.03 * (1 + 0.25 * guet)];
      const en = (x: number, y: number): Vec => {
        const p = tourner({ x: x * l, y: y * h }, a);
        return { x: -0.03 * G.tete + p.x, y: k * 0.034 * G.tete + p.y };
      };
      const bord = (n: number, d = 0): Vec[] => courbe([[0, -0.5], [0.25, -0.9], [0.52, -1], [0.82, -0.55], [1, 0], [0.82, 0.55], [0.52, 1], [0.25, 0.9], [0, 0.5]].map(([x, y]) => en(d + x! * (1 - 1.6 * d), y! * n)), 3);
      const n0 = 1 - G.noir;
      return { f: bord(1), creux: bord(0.5, 0.08), axe: [en(0.05, 0), en(0.85, 0)], bout: [en(n0, -1.2), en(1.08, -1.2), en(1.08, 1.2), en(n0, 1.2)] };
    };
    const crane = symetrique([[-0.085, 0.042], [-0.05, 0.064], [0, 0.077], [0.045, 0.075], [0.085, 0.062], [0.12, 0.049], [0.148, 0.04], [0.164, 0.02]].map(([x, l]) => [x! * G.tete, l! * G.tete] as const));
    const k = G.tete;
    pelage(ctx, crane, eclaircir(dos, 0.05), g + 7, { ep, force: 0.5, meches: 20, long: 0.028, flancs: flanc, motif() {
      // Front et chanfrein sombres, joues claires, nuque rousse.
      tracer(ctx, symetrique([[-0.05, 0.03], [0.02, 0.038], [0.09, 0.02], [0.15, 0.012]].map(([x, l]) => [x! * k, l! * k] as const)));
      ctx.fillStyle = alpha(pli, 0.28);
      ctx.fill();
      pois(ctx, [{ x: 0.145 * k, y: 0 }], 0.034 * k, alpha(flanc, 0.75));
      pois(ctx, [{ x: -0.075 * k, y: 0 }], 0.04 * k, alpha(roux, 0.6));
    } });
    // L'œil sombre, sur le côté, dans son cercle pâle.
    for (const j of [-1, 1]) pois(ctx, [{ x: 0.052 * k, y: j * 0.059 * k }], 0.021 * k, alpha(eclaircir(flanc, 0.35), 0.9));
    yeux(ctx, 0.053 * k, 0.064 * k, 0.0135);
    // Bout du nez brun, moustaches fines.
    trait(ctx, [{ x: 0.155 * k, y: -0.01 }, { x: 0.161 * k, y: 0 }, { x: 0.155 * k, y: 0.01 }], alpha('#4a352c', 0.9), 0.01);
    if (echelleCtx(ctx) > 40) for (const j of [-1, 1]) for (const d of [0.0, 0.03, 0.055]) trait(ctx, [{ x: 0.148 * k, y: j * 0.024 }, { x: 0.135 + d, y: j * (0.09 - d * 0.3) }], alpha('#efe6d2', 0.6), 0.0045);
    const paire = [oreille(-1), oreille(1)];
    cerner(ctx, paire.map((q) => q.f), ep);
    for (const q of paire) {
      ctx.save();
      tracer(ctx, q.f);
      ctx.fillStyle = eclaircir(dos, 0.18);
      ctx.fill();
      ctx.clip();
      // Le creux ne se voit que dressé ; plaquée, elle ne montre que son dos.
      if (guet > 0.05) {
        tracer(ctx, q.creux);
        ctx.fillStyle = alpha(sourdine('#c2a48f', 0.15), 0.9 * guet);
        ctx.fill();
      }
      trait(ctx, q.f, alpha('#2f2420', 0.55), 0.02, true);
      tracer(ctx, q.bout);
      ctx.fillStyle = '#2b2220';
      ctx.fill();
      ctx.restore();
      trait(ctx, q.axe, alpha(pli, 0.4 * (1 - guet)), 0.007);
    }
  }, c.k);
};
const lapin = leporide(LAPIN);

const renard: Dessin = (ctx, env, pose, g, robe) => {
  const ep = cerne(env, 'renard');
  const roux = robe('#cf6a2c');
  const sombre = assombrir(roux, 0.45);
  const creme = sourdine('#f8ecd4', 0.14);
  const noir = '#3b2a2a';
  const p = pose.phase * TOUR;
  const c = porter(pose, 0.13, 0.11, 0.25);
  // La queue balance à contretemps, et lentement quand il s'arrête.
  const b = 0.28 * pose.marche * Math.sin(p) + 0.32 * (1 - pose.marche) * Math.sin(pose.t * 0.8);
  const plier = (q: Vec): Vec => {
    const r = tourner({ x: q.x, y: q.y }, b * (-q.x / 0.5));
    return { x: -0.22 + r.x, y: r.y };
  };
  pattes(ctx, pose, { attache: [0.07, 0.04], coude: [0.09, 0.088], pied: [0.155, 0.112] }, { attache: [-0.17, 0.045], coude: [-0.235, 0.098], pied: [-0.19, 0.126] }, 0.085, 0.04, roux, noir, 1.5, ep);
  const queue = symetrique([[-0.52, 0.004], [-0.46, 0.036], [-0.36, 0.075], [-0.23, 0.08], [-0.1, 0.045], [0, 0.02]]).map(plier);
  pelage(ctx, queue, roux, g + 4, {
    ep,
    meches: 34,
    long: 0.06,
    motif() {
      // Bout blanc, limite en dents de poil.
      const dents = [-0.1, -0.05, -0.02, 0.02, 0.05, 0.1].map((y, i) => plier({ x: i % 2 ? -0.33 : -0.385, y }));
      tracer(ctx, [...dents, plier({ x: -0.56, y: 0.1 }), plier({ x: -0.56, y: -0.1 })]);
      ctx.fillStyle = creme;
      ctx.fill();
      trait(ctx, courbe([{ x: -0.3, y: 0 }, { x: -0.15, y: 0 }, { x: 0, y: 0 }].map(plier), 5), alpha(sombre, 0.4), 0.035);
    },
  });
  const corps = symetrique([[-0.265, 0.025], [-0.225, 0.07], [-0.16, 0.086], [-0.07, 0.066], [0.02, 0.071], [0.085, 0.08], [0.15, 0.06], [0.19, 0.03]]);
  const cou = effile(c.axe, 0.13, 0.115, 4);
  cerner(ctx, [corps, cou], ep);
  pelage(ctx, corps, roux, g, { flancs: sourdine('#f3c48c', 0.25), meches: 34 });
  for (const s of [-1, 1]) {
    masse(ctx, -0.165, s * 0.044, 0.065, 0.034, s * 0.22, eclaircir(roux, 0.06), g + 2 + s, sombre);
    masse(ctx, 0.07, s * 0.042, 0.052, 0.028, s * 0.25, eclaircir(roux, 0.06), g + 5 + s, sombre);
  }
  pelage(ctx, cou, roux, g + 3, { meches: 18, long: 0.05 });
  trait(ctx, courbe([{ x: -0.2, y: 0 }, { x: -0.03, y: 0 }, ...c.axe], 4), alpha(sombre, 0.42), 0.03);
  dans(ctx, c.x, c.y, c.angle, () => {
    const o = v([[0.03, 0.04], [-0.035, 0.142], [-0.065, 0.035]]);
    cerner(ctx, [-1, 1].map((s) => o.map((q) => ({ x: q.x, y: q.y * s }))), ep);
    for (const s of [-1, 1]) {
      tracer(ctx, o.map((q) => ({ x: q.x, y: q.y * s })));
      ctx.fillStyle = noir;
      ctx.fill();
      tracer(ctx, v([[0.012, s * 0.055], [-0.032, s * 0.115], [-0.045, s * 0.055]]));
      ctx.fillStyle = '#e8b48c';
      ctx.fill();
    }
    const crane = symetrique([[-0.055, 0.045], [-0.02, 0.076], [0.03, 0.072], [0.075, 0.04], [0.13, 0.024], [0.175, 0.017], [0.19, 0.008]]);
    pelage(ctx, crane, eclaircir(roux, 0.07), g + 7, {
      ep,
      meches: 14,
      motif() {
        for (const s of [-1, 1]) {
          tracer(ctx, v([[-0.03, s * 0.085], [0.03, s * 0.044], [0.09, s * 0.018], [0.18, s * 0.012], [0.19, s * 0.05]]));
          ctx.fillStyle = creme;
          ctx.fill();
        }
      },
    });
    yeux(ctx, 0.052, 0.037, 0.0125);
    pois(ctx, [{ x: 0.186, y: 0 }], 0.017, '#2b2026');
    pois(ctx, [{ x: 0.182, y: -0.005 }], 0.005, '#b9aeb4');
  }, c.k);
};

const sanglier: Dessin = (ctx, env, pose, g, robe) => {
  const ep = cerne(env, 'sanglier');
  const poil = robe('#6a5040');
  const noir = '#2c1f1e';
  const c = porter(pose, 0.15, 0.09, 0.35);
  // Petites pattes fines sous une grosse masse.
  pattes(ctx, pose, { attache: [0.09, 0.09], coude: [0.11, 0.165], pied: [0.155, 0.195] }, { attache: [-0.3, 0.07], coude: [-0.35, 0.14], pied: [-0.315, 0.172] }, 0.065, 0.044, assombrir(poil, 0.32), noir, 0.8, ep);
  const q = 0.035 * Math.sin(pose.t * 2.3);
  const queue = courbe([{ x: -0.43, y: 0 }, { x: -0.49, y: 0.02 + q * 0.4 }, { x: -0.535, y: q }], 5);
  trait(ctx, queue, PALETTE.encre, 0.022 + ep * 1.4);
  trait(ctx, queue, poil, 0.016);
  // Pinceau de crins au bout.
  for (const d of [-0.5, 0, 0.5]) trait(ctx, [{ x: -0.53, y: q }, { x: -0.575, y: q + d * 0.045 }], noir, 0.013);
  // Garrot énorme, arrière-train étroit.
  const corps = symetrique([[-0.44, 0.04], [-0.4, 0.092], [-0.31, 0.12], [-0.19, 0.115], [-0.07, 0.136], [0.04, 0.166], [0.12, 0.163], [0.19, 0.115], [0.23, 0.05]]);
  pelage(ctx, corps, poil, g, { ep, flancs: '#b0906e', meches: 90, long: 0.06, force: 0.7 });
  for (const s of [-1, 1]) {
    masse(ctx, -0.305, s * 0.066, 0.08, 0.046, s * 0.15, eclaircir(poil, 0.06), g + 2 + s, noir);
    masse(ctx, 0.07, s * 0.092, 0.09, 0.056, s * 0.2, eclaircir(poil, 0.06), g + 5 + s, noir);
  }
  dans(ctx, c.x, c.y, c.angle, () => {
    // Hure : long coin de tête, joues grises, boutoir rose, défenses.
    const oreille = 0.1 * Math.max(0, Math.sin(pose.t * 1.7)) ** 5;
    const hure = symetrique([[-0.12, 0.085], [-0.06, 0.12], [0.01, 0.104], [0.08, 0.066], [0.16, 0.043], [0.225, 0.036], [0.25, 0.032]]);
    pelage(ctx, hure, eclaircir(poil, 0.05), g + 7, {
      ep,
      meches: 34,
      long: 0.05,
      motif() {
        for (const s of [-1, 1]) {
          tracer(ctx, v([[-0.03, s * 0.13], [0.03, s * 0.06], [0.12, s * 0.03], [0.17, s * 0.07]]));
          ctx.fillStyle = alpha('#b7a08a', 0.6);
          ctx.fill();
        }
        trait(ctx, [{ x: -0.05, y: 0 }, { x: 0.2, y: 0 }], alpha(noir, 0.35), 0.03);
      },
    });
    oreilles(ctx, -0.05, 0.072, 0.105, 0.068, 2.05, poil, '#9a7462', ep, (s) => oreille * s);
    for (const s of [-1, 1]) {
      const d = effile([{ x: 0.165, y: s * 0.04 }, { x: 0.18, y: s * 0.073 }, { x: 0.215, y: s * 0.082 }], 0.022, 0.006, 4);
      cerner(ctx, [d], ep * 0.8);
      tracer(ctx, d);
      ctx.fillStyle = sourdine('#f9efd6', 0.12);
      ctx.fill();
    }
    const boutoir = ovale(0.248, 0, 0.018, 0.037, 1, 0, 0, 16);
    cerner(ctx, [boutoir], ep);
    tracer(ctx, boutoir);
    ctx.fillStyle = sourdine('#b57f72', 0.25);
    ctx.fill();
    pois(ctx, [{ x: 0.252, y: -0.014 }, { x: 0.252, y: 0.014 }], 0.0065, noir);
    yeux(ctx, 0.055, 0.056, 0.0115);
  }, c.k);
  // Échine hérissée : une crête de soies raides du front au rein, en épis.
  const ligne = courbe([{ x: -0.34, y: 0 }, { x: -0.1, y: 0 }, { x: 0.12, y: 0 }, { x: c.x - 0.02 * Math.cos(c.angle), y: c.y - 0.02 * Math.sin(c.angle) }], 9);
  const n = ligne.length;
  const crete = (k: number): Vec[] => {
    const bord = (s: number): Vec[] => ligne.flatMap((o, i) => {
      const t = i / (n - 1);
      const w = k * 0.034 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)) * (0.8 + 0.4 * hacher(i, g, s, 9));
      return [{ x: o.x, y: o.y + s * w * 0.45 }, { x: o.x - 0.028, y: o.y + s * w * 1.35 }];
    });
    return [...bord(-1), ...bord(1).reverse()];
  };
  tracer(ctx, crete(1.25));
  ctx.fillStyle = noir;
  ctx.fill();
  tracer(ctx, crete(0.62));
  ctx.fillStyle = eclaircir(poil, 0.16);
  ctx.fill();
  trait(ctx, ligne, alpha(noir, 0.75), 0.01);
};

const OISEAUX = [
  { dos: '#4a4652', ventre: '#c8553a', aile: '#393642' },
  { dos: '#5a83ad', ventre: '#ecd37a', aile: '#3f6188' },
  { dos: '#8a6d50', ventre: '#d9c4a0', aile: '#66503c' },
] as const;

interface Plumage {
  dos: string;
  ventre: string;
  aile: string;
  bec?: string;
}
/** Oiseau posé ou en vol : l'aile se replie le long du corps ou s'ouvre, selon `vol`. */
const oiseau: Dessin = (ctx, env, pose, g, robe) => volatile(ctx, env, pose, robe, OISEAUX[Math.floor(hacher(g, 6) * OISEAUX.length)]!);
const volatile = (ctx: Ctx, env: Env, pose: PoseAnimal, robe: (c: string) => string, t: Plumage): void => {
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
    { f: [T({ x: 0.4, y: -0.045 }), T({ x: 0.56, y: 0 }), T({ x: 0.4, y: 0.045 })], c: sourdine(t.bec ?? '#e0a23a', 0.28) },
    { f: fuseau([[-0.34, 0.05], [-0.18, 0.14], [0.04, 0.175], [0.2, 0.13], [0.28, 0.08]]), c: dos, v: 1 },
    { f: aile(-1), c: eclaircir(robe(t.aile), 0.16) },
    { f: aile(1), c: robe(t.aile) },
    { f: ovale(0.3, 0, 0.13, 0.115, 1, 0, 0, 16).map(T), c: melanger(dos, sourdine(t.ventre), 0.7), v: 1 },
  ], 0.42);
  for (const s of [-1, 1]) {
    const a = aile(s);
    // Rémiges : un trait sombre par plume, et la barre claire des couvertures.
    for (let k = 0; k < 6; k++) {
      const u = a[Math.round(2 + k * 1.9)]!;
      const w = a[Math.round(26 - k * 1.7)]!;
      trait(ctx, [{ x: u.x + (w.x - u.x) * 0.38, y: u.y + (w.y - u.y) * 0.38 }, { x: u.x + (w.x - u.x) * 0.94, y: u.y + (w.y - u.y) * 0.94 }], alpha(assombrir(t.aile, 0.6), 0.6), 0.016);
    }
    trait(ctx, courbe([1, 6, 11, 16].map((i) => {
      const [u, w] = [a[i]!, a[28 - i]!];
      return { x: u.x + (w.x - u.x) * 0.34, y: u.y + (w.y - u.y) * 0.34 };
    }), 4), alpha(eclaircir(t.aile, 0.6), 0.65), 0.026);
  }
  for (const k of [-0.5, 0, 0.5]) trait(ctx, [{ x: -0.34, y: k * 0.05 }, { x: -0.55, y: k * queue * 1.2 }], alpha(assombrir(t.aile, 0.6), 0.6), 0.014);
  for (const p of [-0.075, 0.075]) {
    pois(ctx, [T({ x: 0.34, y: p })], 0.026, PALETTE.encre);
    pois(ctx, [T({ x: 0.335, y: p - 0.008 })], 0.009, '#fff6e0');
  }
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
    { f: fuseau([[0.12, 0.09], [0.22, 0.095], [0.3, 0.08]], T), c: male ? sourdine('#f3ecdc', 0.2) : eclaircir(dos, 0.15) },
    { f: fuseau([[0.42, 0.05], [0.5, 0.062], [0.56, 0.05], [0.58, 0.02]], T), c: sourdine('#e2a338', 0.28) },
    { f: ovale(0.35, 0, 0.125, 0.105, 1, 0, 0, 16).map(T), c: male ? sourdine('#2f7a55', 0.3) : eclaircir(dos, 0.06), v: 1 },
  ], 0.62);
  // Plumes en écailles sur le dos, rémiges sur les ailes, miroir bleu bordé de blanc.
  ctx.beginPath();
  for (let i = 0; i < 15; i++) {
    const r = 0.034;
    const x = -0.24 + Math.floor(i / 3) * 0.075;
    const y = ((i % 3) - 1) * 0.056 + (Math.floor(i / 3) % 2 ? 0.02 : -0.02);
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x - r * 1.5, y, x, y + r);
  }
  ctx.strokeStyle = alpha(assombrir(dos, 0.55), 0.5);
  ctx.lineWidth = 0.013;
  ctx.stroke();
  for (const s of [-1, 1]) {
    for (const k of [0, 1, 2]) trait(ctx, courbe([{ x: 0.06 - k * 0.05, y: s * (0.1 + k * 0.035) }, { x: -0.14, y: s * (0.115 + k * 0.03) }, { x: -0.31 + k * 0.03, y: s * (0.125 + k * 0.014) }], 4), alpha(assombrir(dos, 0.65), 0.55), 0.012);
    trait(ctx, [{ x: -0.21, y: s * 0.178 }, { x: -0.07, y: s * 0.193 }], sourdine('#f7f1e2', 0.3), 0.06);
    trait(ctx, [{ x: -0.2, y: s * 0.178 }, { x: -0.08, y: s * 0.192 }], sourdine('#4a74b8', 0.35), 0.038);
  }
  if (male) trait(ctx, courbe([T({ x: 0.28, y: 0 }), T({ x: 0.36, y: -0.03 }), T({ x: 0.43, y: -0.02 })], 4), alpha(sourdine('#9ad6a8', 0.4), 0.6), 0.03);
  else trait(ctx, [T({ x: 0.27, y: 0 }), T({ x: 0.42, y: 0 })], alpha(assombrir(dos, 0.6), 0.6), 0.035);
  pois(ctx, [T({ x: 0.53, y: -0.022 }), T({ x: 0.53, y: 0.022 })], 0.008, alpha(PALETTE.encre, 0.8));
  for (const p of [-0.075, 0.075]) {
    pois(ctx, [T({ x: 0.39, y: p })], 0.02, PALETTE.encre);
    pois(ctx, [T({ x: 0.386, y: p - 0.006 })], 0.007, '#fff6e0');
  }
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
  // Écailles à peine visibles, rayons des nageoires, ouïes.
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const p = onde({ x: 0.2 - Math.floor(i / 2) * 0.055, y: (i % 2 ? 1 : -1) * (0.05 - Math.floor(i / 2) * 0.003) });
    ctx.moveTo(p.x + 0.014, p.y - 0.022);
    ctx.quadraticCurveTo(p.x - 0.018, p.y, p.x + 0.014, p.y + 0.022);
  }
  ctx.strokeStyle = alpha('#9fc6cc', 0.4);
  ctx.lineWidth = 0.012;
  ctx.stroke();
  for (const s of [-1, 1]) {
    trait(ctx, [onde({ x: 0.17, y: s * 0.1 }), onde({ x: 0.07, y: s * 0.17 })], alpha('#9fc6cc', 0.4), 0.012);
    trait(ctx, [onde({ x: -0.35, y: s * 0.015 }), onde({ x: -0.48, y: s * 0.085 })], alpha('#9fc6cc', 0.4), 0.012);
    trait(ctx, courbe([{ x: 0.27, y: s * 0.03 }, { x: 0.245, y: s * 0.06 }, { x: 0.255, y: s * 0.09 }].map(onde), 3), alpha('#0b1c2e', 0.7), 0.014);
    pois(ctx, [onde({ x: 0.36, y: s * 0.05 })], 0.014, '#0b1c2e');
  }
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
  const robe = (c: string): string => sourdine(varierDe(c, hacher(g, 32), hacher(g, 33), 0.13));
  const l = longueurIndividu(espece, g) * (1 + 0.06 * pose.altitude);
  ctx.save();
  ctx.scale(l, l);
  DESSINS[espece](ctx, env, pose, g, robe, options);
  ctx.restore();
}

/** Longueur du lièvre (m) : celle de la bête prise au collet. */
export const LONGUEUR_LIEVRE = LIEVRE.longueur;
const HAUTEUR_LIEVRE = 0.28;
/** Un lièvre vivant, dans le même repère et avec les mêmes poses que `dessinerAnimal('lapin')`. Voir `aspectAnimal`. */
export function dessinerLievre(ctx: Ctx, pose: PoseAnimal, env: Env, options: OptionsAnimal = {}): void {
  const g = options.graine ?? 1;
  const l = LONGUEUR_LIEVRE * (0.9 + 0.2 * hacher(g, 31)) * (1 + 0.06 * pose.altitude);
  ctx.save();
  ctx.scale(l, l);
  leporide(LIEVRE)(ctx, env, pose, g, (c) => sourdine(varierDe(c, hacher(g, 32), hacher(g, 33), 0.13)), options);
  ctx.restore();
}
export function ombreLievre(ctx: Ctx, pose: PoseAnimal, env: Env, options: OptionsAnimal = {}): void {
  const l = LONGUEUR_LIEVRE * (0.9 + 0.2 * hacher(options.graine ?? 1, 31));
  const corps = ovale(-0.08 * l, 0, 0.38 * l, 0.13 * l, 1, 0, 0, 16);
  if (pose.altitude > 0.005) ombreSuspendue(ctx, corps, pose.altitude + HAUTEUR_LIEVRE * 0.5, env);
  else ombreVolume(ctx, corps, HAUTEUR_LIEVRE * 0.38, env);
}

/** Tout ce qu'il faut pour montrer un animal de la carte : certains lapins sont des lièvres, plus grands. */
export interface AspectAnimal {
  /** Mètres, du museau à la croupe ; et au garrot. */
  longueur: number;
  hauteur: number;
  dessiner: (ctx: Ctx, pose: PoseAnimal, env: Env, options?: OptionsAnimal) => void;
  ombre: (ctx: Ctx, pose: PoseAnimal, env: Env, options?: OptionsAnimal) => void;
}
export function aspectAnimal(animal: Pick<AnimalSauvage, 'id' | 'espece'>): AspectAnimal {
  if (estLievre(animal)) return { longueur: LONGUEUR_LIEVRE, hauteur: HAUTEUR_LIEVRE, dessiner: dessinerLievre, ombre: ombreLievre };
  const { espece } = animal;
  const { longueur, hauteur } = ANIMAUX[espece];
  return { longueur, hauteur, dessiner: (ctx, pose, env, o) => dessinerAnimal(ctx, espece, pose, env, o), ombre: (ctx, pose, env, o) => ombreAnimal(ctx, espece, pose, env, o) };
}

/** Voleurs de grain : ils ne font pas partie des animaux de la carte. Longueur en mètres. */
export const PILLEURS = {
  corneille: { longueur: 0.46, plumage: { dos: '#33323d', ventre: '#474654', aile: '#282733', bec: '#4d4a50' } },
  moineau: { longueur: 0.17, plumage: { dos: '#8d6642', ventre: '#d3bf9d', aile: '#5f4632', bec: '#6b5a48' } },
} as const satisfies Record<string, { longueur: number; plumage: Plumage }>;
export type EspecePilleur = keyof typeof PILLEURS;

/** Corneille ou moineau, dans le même repère que `dessinerAnimal` ; `ombrePilleur` de même. */
export function dessinerPilleur(ctx: Ctx, espece: EspecePilleur, pose: PoseAnimal, env: Env, graine = 1): void {
  const { longueur, plumage } = PILLEURS[espece];
  const l = longueur * (0.92 + 0.16 * hacher(graine, 31)) * (1 + 0.06 * pose.altitude);
  ctx.save();
  ctx.scale(l, l);
  volatile(ctx, env, pose, (c) => varierDe(c, hacher(graine, 32), hacher(graine, 33), 0.1), plumage);
  ctx.restore();
}
export function ombrePilleur(ctx: Ctx, espece: EspecePilleur, pose: PoseAnimal, env: Env): void {
  const l = PILLEURS[espece].longueur;
  const h = pose.altitude + l * 0.2;
  ombreSuspendue(ctx, ovale(-0.05 * l, 0, 0.42 * l, 0.15 * l, 1, 0, 0, 14), h, env);
  if (pose.vol > 0.01) ombreSuspendue(ctx, ovale(0.05 * l, 0, 0.17 * l, (0.15 + 0.85 * pose.vol) * l, 1, 0, 0, 18), h, env);
}

/** Longueur de l'âne, du museau à la croupe (m). */
const ANE = 1.75;
/** L'âne du marchand, au repos, museau vers +x, dans le même repère que `dessinerAnimal`. `ombreAne` de même. */
export function dessinerAne(ctx: Ctx, env: Env, graine: number, pose: PoseAnimal): void {
  const ep = Math.max(0.0085, 0.4 / env.pxParM) / ANE;
  const dos = varierDe('#8d8478', hacher(graine, 32), hacher(graine, 33), 0.1);
  const sombre = '#40382f';
  const creme = '#e6dcc8';
  ctx.save();
  ctx.scale(ANE, ANE);
  const c = porter(pose, 0.12, 0.2, 0.12);
  peindreMembres(ctx, placerMembres(CHARPENTES.ane, pose, false), CHARPENTES.ane.canon, { haut: eclaircir(dos, 0.12), bas: eclaircir(dos, 0.12), sabot: '#2f2723' }, ep);
  // Queue nue, houppe au bout, qui chasse les mouches.
  const q = 0.6 * Math.sin(pose.t * 2.1) * Math.max(0, Math.sin(pose.t * 0.6)) ** 4;
  const queue = courbe([{ x: -0.4, y: 0 }, { x: -0.47, y: 0.02 * q }, { x: -0.53, y: 0.09 * q }], 5);
  cerner(ctx, [effile(queue.filter((_, i) => i % 5 === 0), 0.03, 0.02), ovale(-0.55, 0.1 * q, 0.045, 0.024, 1, 0, 0, 12)], ep);
  trait(ctx, queue, dos, 0.024);
  tracer(ctx, ovale(-0.55, 0.1 * q, 0.045, 0.024, 1, 0, 0, 12));
  ctx.fillStyle = sombre;
  ctx.fill();
  const corps = symetrique([[-0.42, 0.04], [-0.37, 0.108], [-0.27, 0.138], [-0.14, 0.142], [-0.02, 0.135], [0.07, 0.112], [0.14, 0.065], [0.17, 0.025]]);
  const cou = effile(c.axe, 0.13, 0.088, 4);
  cerner(ctx, [corps, cou], ep);
  pelage(ctx, corps, dos, graine, { flancs: creme, meches: 40, long: 0.03 });
  for (const s of [-1, 1]) {
    masse(ctx, -0.28, s * 0.078, 0.088, 0.05, s * 0.2, eclaircir(dos, 0.05), graine + 2 + s, sombre);
    masse(ctx, 0.05, s * 0.066, 0.07, 0.04, s * 0.3, eclaircir(dos, 0.05), graine + 5 + s, sombre);
  }
  pelage(ctx, cou, dos, graine + 3, { force: 0.6, meches: 14 });
  // La croix de l'âne : raie sur l'échine, barre sur les épaules ; crinière courte et dressée.
  trait(ctx, courbe([{ x: -0.38, y: 0 }, { x: -0.1, y: 0 }, c.axe[0]!], 5), alpha(sombre, 0.8), 0.02);
  trait(ctx, [{ x: 0.045, y: -0.1 }, { x: 0.06, y: 0 }, { x: 0.045, y: 0.1 }], alpha(sombre, 0.7), 0.018);
  trait(ctx, courbe(c.axe, 5), sombre, 0.034);
  trait(ctx, courbe(c.axe, 5), alpha(eclaircir(sombre, 0.35), 0.8), 0.01);
  dans(ctx, c.x, c.y, c.angle, () => {
    const bouge = (s: number): number => 0.3 * Math.max(0, Math.sin(pose.t * 0.9 + s * 1.7)) ** 5;
    oreilles(ctx, -0.015, 0.036, 0.165, 0.055, 2.05, eclaircir(dos, 0.06), '#d9c2ac', ep, bouge);
    const crane = symetrique([[-0.05, 0.026], [-0.015, 0.054], [0.035, 0.055], [0.1, 0.04], [0.155, 0.038], [0.19, 0.034], [0.207, 0.014]]);
    pelage(ctx, crane, dos, graine + 7, { ep, force: 0.55, meches: 12, long: 0.022, motif() {
      // Museau farineux.
      tracer(ctx, symetrique([[0.125, 0.06], [0.16, 0.06], [0.22, 0.05]]));
      ctx.fillStyle = alpha(creme, 0.9);
      ctx.fill();
    } });
    yeux(ctx, 0.045, 0.046, 0.0115);
    pois(ctx, [{ x: 0.187, y: -0.015 }, { x: 0.187, y: 0.015 }], 0.006, '#4a3a36');
    // Licol de corde.
    trait(ctx, [{ x: 0.115, y: -0.044 }, { x: 0.12, y: 0 }, { x: 0.115, y: 0.044 }], '#7a3f2c', 0.013);
    trait(ctx, [{ x: 0.0, y: -0.05 }, { x: 0.005, y: 0 }, { x: 0.0, y: 0.05 }], '#7a3f2c', 0.013);
  }, c.k);
  ctx.restore();
}
export function ombreAne(ctx: Ctx, env: Env, pose: PoseAnimal): void {
  const en = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: p.x * ANE, y: p.y * ANE }));
  ombreVolume(ctx, en(ovale(-0.13, 0, 0.29, 0.125, 1, 0, 0, 18)), 0.75, env);
  ombreSuspendue(ctx, en(ovale(0.33, 0.12 * Math.sin(pose.regard), 0.2, 0.055, 1, 0, pose.regard * 0.5, 14)), 0.85, env);
}

/** Ombre portée du même animal, dans le même repère : corps, tête, et ailes ouvertes. Le poisson n'en a pas. */
export function ombreAnimal(ctx: Ctx, espece: Espece, pose: PoseAnimal, env: Env, options: OptionsAnimal = {}): void {
  if (espece === 'poisson') return;
  const l = longueurIndividu(espece, options.graine ?? 1);
  const h = ANIMAUX[espece].hauteur;
  const en = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: p.x * l, y: p.y * l }));
  const large = espece === 'canard' ? 0.19 : espece === 'lapin' ? 0.155 : espece === 'sanglier' ? 0.15 : 0.095;
  const corps = en(ovale(-0.08, 0, 0.36, large, 1, 0, 0, 16));
  const tetiere = en(ovale(0.24, 0.12 * Math.sin(pose.regard), 0.26, 0.065, 1, 0, pose.regard * 0.5, 14));
  if (pose.altitude > 0.005) {
    ombreSuspendue(ctx, corps, pose.altitude + h * 0.5, env);
    ombreSuspendue(ctx, tetiere, pose.altitude + h * 0.5, env);
    if (pose.vol > 0.01) ombreSuspendue(ctx, en(ovale(0.05, 0, 0.17, 0.15 + 0.85 * pose.vol, 1, 0, 0, 18)), pose.altitude + h * 0.5, env);
    return;
  }
  // Ombre courte : elle pose la bête au sol sans la souligner.
  ombreVolume(ctx, corps, h * 0.38, env);
  ombreSuspendue(ctx, tetiere, h * (0.45 - 0.25 * pose.broute), env);
}
