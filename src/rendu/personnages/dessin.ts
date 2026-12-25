import type { Climat } from '../../carte/contrat';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { tourner } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { alpha, melanger } from '../palette';
import { ombreSuspendue, ombreVolume } from '../volume';
import { type Apparence, type Personne, creerApparence } from './apparence';
import { criniere, rayonCoiffe, tete } from './coiffes';
import { OBJETS, PLACES } from './objets';
import { type Ctx, ENCRE, M, type P, type Pinceau, type Teinte, aplat, dans, miroir, ombrePropre, ourlet, piece, pinceau, plaque, points, rond, tige, traits } from './pinceaux';
import { POSES, type Pose, type Squelette, melangerSquelettes, squelette } from './poses';
import type { Coiffe, Objet } from './roles';

/** Dessin d'une personne vue du dessus, en mètres. Rien n'est tiré au hasard ici : tout vient de l'apparence et de la phase. */

export interface OptionsPersonne {
  /** Point entre les pieds (ou centre du siège), en mètres ; angle du regard, 0 = vers la droite. */
  x?: number;
  y?: number;
  angle?: number;
  pose?: Pose;
  /** 0 → 1 : avancement du cycle, ou du geste s'il ne se joue qu'une fois. */
  phase?: number;
  /** Enchaînement : la pose que l'on quitte, et l'avancée `k` (0 → 1) vers la nouvelle. */
  de?: { pose: Pose; phase?: number; k: number };
  /** Charge portée, à la place des attributs du rôle ; dans `donner` et `recevoir`, ce qui change de main. `null` = mains vides. */
  objetPorte?: Objet | null;
  lumiere?: 'lanterne' | 'torche';
  /** 0 à 1 : la nuit allume la lanterne. L'assombrissement lui-même vient de l'ambiance du moteur (`Env.ambiance`). */
  nuit?: number;
  /** Manteau, coiffe chaude, moufles, buée. */
  hiver?: boolean;
  /**
   * Pour glisser un meuble au milieu du corps : `bas` (jambes et jupe) se peint avant le plateau d'une table,
   * `haut` (buste, bras, tête) après.
   */
  partie?: 'tout' | 'bas' | 'haut';
  /** Sans coiffe : à table, au repos, à l'église. */
  teteNue?: boolean;
  /** Le vrai meuble est là : ne pas dessiner l'écuelle, la marmite, la bûche ou l'étoffe du geste. */
  sansAccessoire?: boolean;
}

const connues = new WeakMap<Personne, Apparence>();
/** Apparence d'une personne, gardée tant que sa description vit : elle est immuable. */
export function apparenceDe(p: Personne): Apparence {
  let a = connues.get(p);
  if (!a) connues.set(p, (a = creerApparence(p)));
  return a;
}

const OUTIL_DE: Partial<Record<Pose, Objet>> = { bucheronner: 'hache', piocher: 'pic', becher: 'beche', faucher: 'faux', marteler: 'marteau' };
const SANS_COIFFE: ReadonlySet<Pose> = new Set<Pose>(['dormir', 'dormir_lit', 'laver']);
const NUQUE_LIBRE: ReadonlySet<Coiffe> = new Set<Coiffe>(['aucune', 'bonnet', 'bandeau', 'calotte', 'toque', 'beret', 'casque', 'couronne', 'barrette', 'chaperon', 'coiffe', 'lampe', 'feutre']);

const FARINE = 'rgba(255,252,242,0.8)';
const SUIE = 'rgba(30,24,30,0.5)';
const SANG = 'rgba(165,40,36,0.85)';
const POUDRE = 'rgba(238,230,212,0.6)';
const BUEE = 'rgba(248,250,255,0.55)';

interface Scene {
  b: Pinceau;
  a: Apparence;
  s: Squelette;
  objets: readonly Objet[];
  /** 0 → 1 : objet en train d'être pris ou posé, pendant un enchaînement. */
  presence(o: Objet): number;
  /** Même dosage pour les accessoires du geste (écuelle, louche…). */
  fondu: number;
  seul: boolean;
  outil: Objet | null;
  pose: Pose;
  t: number;
  nuit: number;
  hiver: boolean;
  coiffe: Coiffe;
  main: Teinte;
  haut: Teinte;
}

function preparer(ctx: Ctx, p: Personne, o: OptionsPersonne): Scene {
  const a = apparenceDe(p);
  const pose = o.pose ?? 'debout';
  const phase = o.phase ?? 0;
  const de = o.de;
  // Au milieu d'un enchaînement, l'habit et les accessoires sont ceux de l'attitude la plus proche.
  const avantMilieu = !!de && de.k < 0.5;
  const tenue = avantMilieu ? de.pose : pose;
  const phaseT = avantMilieu ? (de.phase ?? 0) : phase;
  const fondu = de ? lisse(Math.abs(2 * de.k - 1)) : 1;

  let s = squelette(pose, phase);
  let outil = OUTIL_DE[pose] ?? null;
  if (de) {
    const avant = squelette(de.pose, de.phase ?? 0);
    const quitte = OUTIL_DE[de.pose] ?? null;
    // Un outil porté sur l'épaule en descend, ou y remonte, sans changer de main.
    const porte = (x: Objet | null, autre: Pose, corps: Squelette): boolean => {
      if (!x || !a.objets.includes(x) || POSES[autre].garde !== 'tout' || OUTIL_DE[autre]) return false;
      const { x: px, y: py, a: pa } = PLACES[OBJETS[x].place];
      Object.assign(corps, { ux: px, uy: py, ua: pa, uk: 1, uh: 0, dx: px, dy: py });
      return true;
    };
    if (porte(outil, de.pose, avant)) outil = OUTIL_DE[pose]!;
    else if (porte(quitte, pose, s)) outil = quitte;
    else outil = OUTIL_DE[tenue] ?? null;
    s = melangerSquelettes(avant, s, de.k);
  }

  const objets = objetsPortes(a, tenue, phaseT, o, outil);
  // Ce que les deux attitudes portent reste en main ; le reste se pose, ou se prend, peu à peu.
  const constants = de ? new Set(objetsPortes(a, avantMilieu ? pose : de.pose, avantMilieu ? phase : (de.phase ?? 0), o, outil)) : null;
  const presence = (x: Objet): number => (constants && !constants.has(x) ? fondu : 1);
  if (tenue !== 'donner' && tenue !== 'recevoir') {
    for (const x of objets) {
      const place = PLACES[OBJETS[x].place];
      const k = presence(x);
      // La main qui tient suit encore un peu le pas.
      if (place.g) {
        const [x1, y1, c] = place.g;
        s.gx += (x1 + 0.2 * (s.gx - 0.07) - s.gx) * k;
        s.gy += (y1 - s.gy) * k;
        s.gc += (c - s.gc) * k;
      }
      if (place.d) {
        const [x1, y1, c] = place.d;
        s.dx += (x1 + 0.2 * (s.dx - 0.07) - s.dx) * k;
        s.dy += (y1 - s.dy) * k;
        s.dc += (c - s.dc) * k;
      }
    }
  }
  const hiver = !!o.hiver && tenue !== 'laver' && tenue !== 'dormir_lit';
  const nu = SANS_COIFFE.has(tenue) || !!o.teteNue;
  return {
    b: pinceau(ctx), a, s, objets, presence, fondu, seul: !o.sansAccessoire, outil, pose: tenue, t: POSES[tenue].unique ? phaseT : phaseT - Math.floor(phaseT), nuit: o.nuit ?? 0, hiver,
    coiffe: nu ? (tenue === 'dormir' && a.coiffe === 'capuchon' ? 'capuchon' : 'aucune') : hiver ? a.coiffeHiver : a.coiffe,
    main: hiver ? M.cuir : a.peau,
    haut: tenue === 'laver' || tenue === 'dormir_lit' ? M.lin : hiver ? a.manteau : a.haut,
  };
}

const lisse = (k: number): number => k * k * (3 - 2 * k);

/** Ce que la personne tient ou porte dans une attitude. */
function objetsPortes(a: Apparence, pose: Pose, phase: number, o: OptionsPersonne, outil: Objet | null): Objet[] {
  const garde = POSES[pose].garde;
  let r: Objet[] = [];
  if (pose === 'donner' || pose === 'recevoir') return o.objetPorte && (phase < 0.5) === (pose === 'donner') ? [o.objetPorte] : [];
  if (o.objetPorte) r = garde === 'rien' ? [] : [o.objetPorte];
  else if (o.objetPorte !== null) {
    if (garde === 'tout') r = [...a.objets];
    else if (garde === 'dos') r = a.objets.filter((x) => OBJETS[x].place === 'dos' || OBJETS[x].place === 'ceinture');
  }
  if (outil) r = r.filter((x) => x !== outil);
  if (pose === 'porter' && !r.length) r = ['sac'];
  if (pose === 'semer') r = ['semence'];
  if (pose === 'jouer') r = ['luth'];
  if (o.lumiere && garde !== 'rien') r = [...r.filter((x) => !['gauche', 'bras', 'joug', 'brouette'].includes(OBJETS[x].place)), o.lumiere];
  return r;
}

const ECUME = 'rgba(238,248,252,';

/** L'eau du gué autour des jambes : un rond qui s'élargit à chaque pas, un sillage, quelques gouttes. */
function remous(c: Scene): void {
  const { b, s, a } = c;
  const { ctx } = b;
  const w = 0.02;
  const large = a.robe ? 0.045 : 0;
  // Pourtour sombre et liseré clair, là où le corps entre dans l'eau.
  ctx.beginPath();
  ctx.ellipse(s.hx + 0.02, s.hy, 0.225 + large, 0.235 + large, 0, 0, 7);
  ctx.fillStyle = `rgba(20,52,78,${0.34 * c.fondu})`;
  ctx.fill();
  ctx.strokeStyle = `${ECUME}${0.8 * c.fondu})`;
  ctx.lineWidth = w * 1.2;
  ctx.stroke();
  for (const [decale, q] of [[0, 1], [0.5, -1]] as const) {
    const k = (c.t + decale) % 1;
    ctx.beginPath();
    ctx.ellipse(0.05 - 0.12 * k, 0.05 * q, 0.26 + 0.27 * k, 0.25 + 0.24 * k, 0, 0, 7);
    ctx.strokeStyle = `${ECUME}${0.62 * (1 - k) * c.fondu})`;
    ctx.lineWidth = w * (1.3 - 0.6 * k);
    ctx.stroke();
  }
  const v = 0.02 * Math.sin(6.283 * c.t);
  traits(b, [[-0.17, 0.24, -0.36, 0.3 + v, -0.56, 0.4], [-0.17, -0.24, -0.36, -0.3 + v, -0.56, -0.4], [-0.27, 0.07, -0.4, 0.1 - v, -0.52, 0.08], [-0.27, -0.1, -0.36, -0.12 - v, -0.46, -0.1]], `${ECUME}${0.5 * c.fondu})`, w);
  // La jambe qui avance pousse l'eau devant elle et l'éclabousse.
  const avance = Math.sin(6.283 * c.t);
  const y = avance > 0 ? -0.1 : 0.1;
  const f = Math.abs(avance);
  traits(b, [[0.25 + 0.05 * f, y - 0.11, 0.33 + 0.07 * f, y, 0.25 + 0.05 * f, y + 0.11]], `${ECUME}${0.9 * f * c.fondu})`, w * 1.5);
  points(b, [[0.36 + 0.09 * f, y - 0.07], [0.39 + 0.07 * f, y + 0.045], [0.32 + 0.08 * f, y + 0.12]], 0.013, `${ECUME}${0.95 * f * c.fondu})`);
}

/** Sur la glace, chaque semelle laisse une courte rayure pâle. */
function glissades(c: Scene): void {
  const { b, s } = c;
  const l = [[s.pgx, s.pgy], [s.pdx, s.pdy]].flatMap(([x, y]) => [-0.022, 0.022].map((e) => [x! - 0.05, y! + e, x! - 0.27, y! + e * 1.2]));
  traits(b, l, `rgba(70,110,150,${0.32 * c.fondu})`, 0.022);
  traits(b, l, `rgba(255,255,255,${0.85 * c.fondu})`, 0.011);
}

/** Jambes, souliers, bas de la tunique ou de la robe. */
function dessinerBas(c: Scene): void {
  const { b, a, s } = c;
  if (c.pose === 'laver') return;
  const e = a.carrure;
  const jupe = a.robe && c.hiver ? a.manteau : c.haut;
  const { ctx } = b;
  const alpha0 = ctx.globalAlpha;
  const gue = c.pose === 'marcher_gue';
  // Dans l'eau, on devine à peine les jambes.
  if (gue) ctx.globalAlpha = alpha0 * (1 - 0.68 * c.fondu);
  else if (c.pose === 'marcher_glace') glissades(c);
  const pieds = [[s.pgx, s.pgy, s.pga, -1], [s.pdx, s.pdy, s.pda, 1]] as const;
  for (const [x, y, u, q] of pieds) {
    piece(b, rond(x + 0.035 * Math.cos(u), y + 0.035 * Math.sin(u), 0.074, 0.043, u), a.souliers, 0.8);
    const hanche: P = [s.hx, s.hy + q * 0.075 * e];
    const genou: P = [(s.hx + x) / 2 + s.kx, (s.hy + y) / 2 + s.ky + q * (0.03 + s.ecart)];
    tige(b, [hanche, genou, [x, y]], s.couche || Math.hypot(x - s.hx, y - s.hy) > 0.26 ? 0.095 : 0.075, a.bas);
  }
  ctx.globalAlpha = alpha0;
  if (gue) remous(c);
  if (s.couche) {
    // Couché, l'étoffe suit les jambes.
    const bout = a.robe ? 0.82 : 0.38;
    const gx = (s.pgx + s.pdx) / 2;
    const gy = (s.pgy + s.pdy) / 2;
    const mx = (s.hx + gx) / 2 + s.kx;
    const my = (s.hy + gy) / 2 + s.ky;
    const q = (u: number, h: number, m: number, f: number): number => (1 - u) * (1 - u) * h + 2 * u * (1 - u) * m + u * u * f;
    tige(b, [[s.hx, s.hy], [s.hx + (mx - s.hx) * bout, s.hy + (my - s.hy) * bout], [q(bout, s.hx, mx, gx), q(bout, s.hy, my, gy)]], 0.27 * e, jupe);
    return;
  }
  const loin = Math.max(s.pgx, s.pdx);
  const pres = Math.min(s.pgx, s.pdx);
  const f = a.robe ? Math.max(s.hx + 0.185, loin - 0.03) : Math.max(s.hx + 0.155, Math.min(s.hx + 0.27, loin - 0.12));
  const d = a.robe ? Math.min(s.hx - 0.19, pres + 0.02) : s.hx - 0.155;
  const w = (a.robe ? 0.222 : 0.19) * e;
  const m = (f + d) / 2;
  const ourletP: P[] = miroir([[f, 0], [f - 0.005, w * 0.6], [(f + m) / 2 + 0.03, w * 1.02], [m, w * 1.06], [(d + m) / 2, w * 0.98], [d, w * 0.55], [d - 0.008, 0]]).map(([x, y]) => [x, y + s.hy] as const);
  piece(b, ourletP, jupe, 0.55);
  if (a.galon && !c.hiver) ourlet(b, ourletP, a.galon.m, 0.022, 0.93);
  if (b.net) {
    // Plis qui rayonnent depuis la taille.
    const l: number[][] = [];
    for (let i = 0; i < 10; i++) {
      const u = i * 0.628 + 0.25;
      const [cx, cy] = [Math.cos(u), Math.sin(u)];
      l.push([m + cx * (f - d) * 0.34, s.hy + cy * w * 0.72, m + cx * (f - d) * 0.45, s.hy + cy * w * 0.95]);
    }
    traits(b, l, jupe.t, 0.01);
  }
  if (a.tablier && !c.hiver) {
    const t: P[] = [[f + 0.004, s.hy - 0.06], [f + 0.004, s.hy + 0.06], [f - 0.03, s.hy + w * 0.68], [0.05, s.hy + w * 0.6], [0.05, s.hy - w * 0.6], [f - 0.03, s.hy - w * 0.68]];
    piece(b, t, a.tablier, 0.4, b.ep * 0.8);
    if (b.net) traits(b, [[f - 0.05, s.hy + 0.05, f - 0.01, s.hy + 0.055], [f - 0.05, s.hy - 0.05, f - 0.01, s.hy - 0.055]], a.tablier.t, 0.01);
    if (a.marques.has('sang')) points(b, [[f - 0.03, 0.03], [f - 0.045, -0.05], [f - 0.02, -0.02]], 0.017, SANG);
  }
}

function bras(c: Scene, cote: -1 | 1): void {
  const { b, a, s } = c;
  const [mx, my, coude] = cote < 0 ? [s.gx, s.gy, s.gc] : [s.dx, s.dy, s.dc];
  const e = tourner({ x: -0.005, y: cote * 0.172 * a.carrure }, s.a);
  const ex = s.x + e.x;
  const ey = s.y + e.y;
  const l = Math.hypot(mx - ex, my - ey) || 1;
  // Le coude s'écarte vers l'extérieur du corps.
  const nx = -(my - ey) / l;
  const ny = (mx - ex) / l;
  const q = coude * (nx * 0 + ny * cote >= 0 ? 1 : -1);
  const k: P = [(ex + mx) / 2 + nx * q * 1.6, (ey + my) / 2 + ny * q * 1.6];
  const manche = a.marques.has('mailles') ? M.fer : a.marques.has('livree') && !c.hiver && cote > 0 ? a.second : c.haut;
  const w = 0.092 * (0.75 + 0.25 * a.carrure);
  const nu = a.marques.has('nu') && !c.hiver;
  // La manche s'arrête au poignet, ou au coude quand elle est retroussée.
  const [u, v] = [(mx - k[0]) / (Math.hypot(mx - k[0], my - k[1]) || 1), (my - k[1]) / (Math.hypot(mx - k[0], my - k[1]) || 1)];
  if (nu) {
    tige(b, [[ex, ey], k, [mx, my]], w * 0.76, a.peau);
    tige(b, [[ex, ey], [(ex + k[0]) / 2, (ey + k[1]) / 2], [(ex + 2 * k[0] + mx) / 4, (ey + 2 * k[1] + my) / 4]], w, manche);
  } else tige(b, [[ex, ey], k, [mx - u * 0.03, my - v * 0.03]], w, manche);
  if (a.marques.has('rayures') && !nu && b.net) points(b, [[k[0], k[1]]], 0.018, a.second.m);
  if (!nu && b.net && (a.galon ?? a.fourrure)) traits(b, [[mx - u * 0.036 - v * 0.034, my - v * 0.036 + u * 0.034, mx - u * 0.036 + v * 0.034, my - v * 0.036 - u * 0.034]], (a.galon ?? a.fourrure)!.m, 0.02);
  main(c, mx, my, Math.atan2(v, u));
}
const main = (c: Scene, x: number, y: number, u: number): void => piece(c.b, rond(x + 0.008 * Math.cos(u), y + 0.008 * Math.sin(u), 0.04, 0.033, u, 6), c.main, 0.7, c.b.ep * 0.9);

/** Les habits du buste, dans le repère des épaules. */
function dessinerBuste(c: Scene): void {
  const { b, a, s } = c;
  const e = 0.212 * a.carrure * (1 + s.souffle);
  const p = 0.117 * (1 + s.souffle);
  const q = e / 0.212;
  const recul = Math.max(0, s.x - s.hx);
  const demi: P[] = [[p, 0], [p * 1.02, e * 0.5], [p * 0.66, e * 0.93], [-0.015, e * 1.05], [-p * 0.75, e * 0.92]];
  if (recul > 0.055) demi.push([-recul * 0.6 - 0.04, e * 0.8], [-recul - 0.09, e * 0.62], [-recul - 0.13, 0]);
  else demi.push([-p * 1.08, e * 0.5], [-p * 1.14, 0]);
  const forme = miroir(demi);
  const t = c.haut;
  const h = c.hiver;
  const civil = !h && c.pose !== 'laver' && c.pose !== 'dormir_lit';
  const a1 = (m: Parameters<typeof a.marques.has>[0]): boolean => civil && a.marques.has(m);

  piece(b, forme, t, 0.75);
  if (a1('livree') || a1('losanges')) {
    piece(b, [[p, 0], [p * 1.02, e * 0.5], [p * 0.66, e * 0.93], [-0.015, e * 1.05], [-p * 0.75, e * 0.92], [-p * 1.08, e * 0.5], [-p * 1.12, 0], [0, 0.004]], a.second, 0.6, 0);
    if (a1('losanges')) for (const [x, y] of [[0.03, 0.14], [-0.05, 0.1], [0.03, -0.14], [-0.05, -0.1]] as const) piece(b, plaque(x, y, 0.05, 0.05, 0.785), y > 0 ? a.haut : a.second, 0.4, 0);
  }
  if (a1('rayures')) {
    const l: number[][] = [];
    for (const y of [-0.8, -0.52, 0.52, 0.8]) l.push([p * 0.7, y * e, -p * 0.75, y * e]);
    traits(b, l, a.second.m, 0.024);
  }
  // Coutures des épaules et plis du dos.
  if (b.net) {
    const l: number[][] = [[0.07, e * 0.62, 0, e * 0.7, -0.08, e * 0.62], [0.07, -e * 0.62, 0, -e * 0.7, -0.08, -e * 0.62]];
    if (recul > 0.055) l.push([-0.1, 0.02, -recul * 0.6 - 0.05, 0.035, -recul - 0.06, 0.03], [-0.1, -0.05, -recul * 0.6 - 0.04, -0.06, -recul - 0.05, -0.05]);
    traits(b, l, t.t, 0.01);
  }
  if (recul > 0.055 && !h) traits(b, [[-recul - 0.04, e * 0.62, -recul - 0.055, 0, -recul - 0.04, -e * 0.62]], M.cuirNoir.m, 0.028);
  if (civil) for (const r of a.pieces) if (!a.gilet && !a.cape) {
    piece(b, plaque(r.x, r.y * q, 0.062, 0.056, r.a), r.t, 0.3, b.ep * 0.6);
    if (b.fin) traits(b, [[r.x - 0.03, r.y * q - 0.034, r.x - 0.024, r.y * q - 0.022], [r.x + 0.02, r.y * q - 0.036, r.x + 0.022, r.y * q - 0.022], [r.x + 0.02, r.y * q + 0.022, r.x + 0.024, r.y * q + 0.036], [r.x - 0.022, r.y * q + 0.022, r.x - 0.026, r.y * q + 0.036]], '#f3e6c8', 0.007);
  }
  if (civil && a.gilet) {
    const r = recul > 0.055 ? recul : 0;
    piece(b, miroir([[0.04, 0.05], [0.115, 0.075], [0.075, 0.135 * q], [-0.02, 0.15 * q], [-0.1, 0.13 * q], [-r - 0.115, 0.07 * q], [-r - 0.12, 0]]), a.gilet, 0.6, b.ep * 0.8);
  }
  if (civil && a.tablier) {
    // Bavette devant, cordons croisés dans le dos.
    piece(b, miroir([[0.142, 0], [0.138, 0.085], [0.07, 0.095], [0.05, 0]]), a.tablier, 0.4, b.ep * 0.8);
    traits(b, [[0.08, 0.075, -0.02, 0.1, -0.11, 0.0], [0.08, -0.075, -0.02, -0.1, -0.11, 0.0]], ENCRE, 0.034);
    traits(b, [[0.08, 0.075, -0.02, 0.1, -0.11, 0.0], [0.08, -0.075, -0.02, -0.1, -0.11, 0.0]], a.tablier.m, 0.019);
  }
  if (a1('bretelles')) {
    const l = [[0.1, 0.085, 0, 0.12, -0.12, 0.035], [0.1, -0.085, 0, -0.12, -0.12, -0.035]];
    traits(b, l, ENCRE, 0.036);
    traits(b, l, M.cuir.m, 0.021);
  }
  if (a1('mailles')) {
    const col = miroir([[0.105, 0], [0.1, 0.09], [0.03, 0.135], [-0.06, 0.13], [-0.125, 0.07], [-0.135, 0]]);
    piece(b, col, M.fer, 0.6, b.ep * 0.8);
    if (b.net) {
      const g: P[] = [];
      for (let i = 0; i < 18; i++) g.push([Math.cos(i * 0.349) * 0.108 - 0.012, Math.sin(i * 0.349) * 0.115]);
      points(b, g, 0.008, M.ferNoir.m);
    }
  }
  if (a1('plates')) {
    piece(b, miroir([[0.12, 0], [0.11, 0.1], [0, 0.13], [-0.1, 0.1], [-0.13, 0]]), M.fer, 0.9);
    for (const y of [-1, 1]) {
      piece(b, rond(-0.005, y * 0.178 * q, 0.095, 0.075), M.fer, 1);
      ourlet(b, rond(-0.005, y * 0.178 * q, 0.066, 0.05), M.ferNoir.m, 0.01);
      points(b, [[-0.005, y * 0.178 * q]], 0.013, M.or.c);
    }
  }

  // Cape, puis col, capuche.
  if ((civil || h) && a.cape) {
    const v = 0.03 * Math.sin(6.283 * c.t) * (Math.abs(s.pgx - s.pdx) > 0.05 ? 1 : 0.2);
    const traine = s.couche ? 0.1 : a.niveau >= 8 ? 0.09 : a.niveau >= 5 ? 0.04 : 0;
    const large = 0.232 * q;
    const demiCape: P[] = [[0.05, 0.075], [0.112, 0.115], [0.075, large * 0.88], [-0.01, large * 1.07], [-0.13, large * 1.08], [-0.25 - traine, large * 0.86], [-0.285 - traine, large * 0.4], [-0.27 - traine, 0]];
    const cape = miroir(demiCape).map(([x, y]) => [x, y + (x < -0.1 ? v : 0)] as const);
    piece(b, cape, a.cape, 0.7);
    traits(b, [[-0.1, 0.09, -0.18, 0.12 + v, -0.25 - traine, 0.12 + v], [-0.13, 0, -0.2, 0.012 + v, -0.25 - traine, v], [-0.1, -0.09, -0.18, -0.12 + v, -0.25 - traine, -0.12 + v]], a.cape.t, 0.012);
    if (a.role === 'berger') {
      // Toison bouclée.
      const g: P[] = [];
      for (let i = 0; i < 22; i++) g.push([-0.11 - ((i * 0.618) % 1) * 0.15, (((i * 0.382 + 0.1) % 1) - 0.5) * 0.36 * q + v]);
      points(b, g, 0.02, a.cape.a);
      points(b, g.map(([x, y]) => [x - 0.008, y + 0.01]), 0.008, a.cape.t);
    } else if (a.galon) {
      const poil = a.niveau >= 9 || a.niveau === 6;
      const bord = a.niveau >= 9 ? M.fourrureClaire : poil ? M.fourrure : a.galon;
      if (bord) {
        const l = [[0.062, large * 0.9, -0.05, large * 1.12, -0.17, large * 0.98], [0.062, -large * 0.9, -0.05, -large * 1.12, -0.17, -large * 0.98], [-0.17, large * 0.98 + v, -0.3 - traine, large * 0.75 + v, -0.262 - traine, v], [-0.17, -large * 0.98 + v, -0.3 - traine, -large * 0.75 + v, -0.262 - traine, v]];
        if (poil) traits(b, l, ENCRE, 0.062);
        traits(b, l, bord.m, poil ? 0.048 : 0.02);
        if (a.niveau >= 9) points(b, [[-0.255 - traine, 0.06 + v], [-0.255 - traine, -0.06 + v], [-0.22 - traine, 0.15 + v], [-0.22 - traine, -0.15 + v], [-0.1, 0.24 * q], [-0.1, -0.24 * q]], 0.011, ENCRE);
        else if (a.niveau >= 7) {
          // Semis brodé.
          const g: P[] = [[-0.17, 0.05 + v], [-0.17, -0.06 + v], [-0.21 - traine, 0.0 + v], [-0.15, 0.13 + v], [-0.15, -0.14 + v], [-0.21 - traine, 0.11 + v], [-0.21 - traine, -0.11 + v], [-0.06, 0.18], [-0.06, -0.18]];
          points(b, g, 0.0125, bord.c);
        }
      }
    }
  }
  if (a1('croix')) {
    // Chasuble : un grand manteau rond, orfroi et croix dans le dos.
    const ch = miroir([[0.14, 0], [0.13, 0.12], [0.06, 0.225 * q], [-0.06, 0.24 * q], [-0.19, 0.16 * q], [-0.235, 0]]);
    piece(b, ch, a.cape ?? t, 0.6);
    ourlet(b, ch, a.second.m, 0.02, 0.9);
    traits(b, [[-0.215, 0, 0.13, 0], [-0.15, -0.075, -0.15, 0.075]], a.second.m, 0.034);
    traits(b, [[-0.215, 0, 0.13, 0], [-0.15, -0.075, -0.15, 0.075]], a.second.a, 0.01);
  }
  if (a1('etole') && !a.marques.has('croix')) {
    const l = [[-0.09, 0, 0, 0.11, 0.135, 0.06], [-0.09, 0, 0, -0.11, 0.135, -0.06]];
    traits(b, l, ENCRE, 0.058);
    traits(b, l, a.second.m, 0.038);
  }
  if (civil && a.fourrure && a.role !== 'berger') {
    piece(b, miroir([[0.075, 0.045], [0.12, 0.085], [0.05, 0.14], [-0.05, 0.145], [-0.13, 0.09], [-0.15, 0]]), a.fourrure, 0.7, b.ep * 0.8);
    if (a.marques.has('hermine')) points(b, [[0.06, 0.11], [0.06, -0.11], [-0.03, 0.125], [-0.03, -0.125], [-0.11, 0.075], [-0.11, -0.075]], 0.011, ENCRE);
    else if (b.net) traits(b, [[0.03, 0.12, 0.045, 0.145], [-0.03, 0.12, -0.03, 0.15], [-0.09, 0.09, -0.105, 0.115], [0.03, -0.12, 0.045, -0.145], [-0.03, -0.12, -0.03, -0.15], [-0.09, -0.09, -0.105, -0.115], [-0.125, 0.03, -0.15, 0.04], [-0.125, -0.03, -0.15, -0.04]], a.fourrure.t, 0.01);
  }
  if (h) {
    // Manteau d'hiver : grand col de fourrure et écharpe.
    piece(b, miroir([[0.09, 0.03], [0.125, 0.085], [0.05, 0.155], [-0.06, 0.155], [-0.14, 0.09], [-0.16, 0]]), a.niveau >= 6 ? M.fourrureClaire : M.fourrure, 0.7);
    if (c.coiffe === 'capuchon') piece(b, miroir([[0.09, 0], [0.1, 0.08], [0.02, 0.13], [-0.09, 0.1], [-0.14, 0]]), a.manteau, 0.6);
  } else if (c.coiffe === 'capuchon' && civil) {
    piece(b, miroir([[0.12, 0], [0.125, 0.09], [0.06, 0.18 * q], [-0.05, 0.195 * q], [-0.135, 0.12], [-0.165, 0]]), a.coiffeT, 0.6);
    traits(b, [[0.07, 0.1, 0.06, 0.14], [-0.04, 0.12, -0.05, 0.165], [0.07, -0.1, 0.06, -0.14], [-0.04, -0.12, -0.05, -0.165]], a.coiffeT.t, 0.011);
  } else if (civil && a.capuche) {
    piece(b, miroir([[0.095, 0.03], [0.1, 0.09], [0, 0.14], [-0.1, 0.12], [-0.19, 0.06], [-0.215, 0]]), a.capuche, 0.8);
    traits(b, [[-0.09, 0.07, -0.15, 0.05, -0.185, 0], [-0.09, -0.07, -0.15, -0.05, -0.185, 0]], a.capuche.t, 0.013);
  }
  if (a1('epaulieres')) for (const y of [-1, 1]) piece(b, rond(-0.005, y * 0.17 * q, 0.082, 0.06), a.niveau >= 8 ? M.or : M.cuir, 0.9);
  if (a1('chaine')) {
    const l = [[-0.03, 0.125, 0.08, 0.14, 0.135, 0.0], [-0.03, -0.125, 0.08, -0.14, 0.135, 0.0]];
    traits(b, l, ENCRE, 0.03);
    traits(b, l, M.or.m, 0.018);
    piece(b, rond(0.138, 0, 0.026), M.or, 1, b.ep * 0.7);
  }
  if (a1('corde')) {
    if (a.robe) {
      tige(b, [[0.13, 0.03], [0.17, 0.04], [0.2, 0.03]], 0.016, M.lin);
      points(b, [[0.165, 0.038]], 0.017, M.lin.c);
    } else for (const d of [0, 0.03]) tige(b, [[0.09 - d, -0.12], [-0.02, 0.02], [-0.09 - d * 0.4, 0.15]], 0.022, M.jute, { ep: b.ep * 0.7 });
  }
  if (a1('metre')) {
    traits(b, [[-0.09, 0, -0.03, 0.12, 0.14, 0.075], [-0.09, 0, -0.03, -0.12, 0.17, -0.07]], ENCRE, 0.036);
    traits(b, [[-0.09, 0, -0.03, 0.12, 0.14, 0.075], [-0.09, 0, -0.03, -0.12, 0.17, -0.07]], '#f2cf55', 0.021);
  }
  if (a1('guimpe')) piece(b, miroir([[0.135, 0], [0.12, 0.08], [0.04, 0.12], [-0.04, 0.09], [-0.05, 0]]), M.farine, 0.5, b.ep * 0.8);
  if (a1('sacoche')) {
    traits(b, [[0.09, -0.11, 0.02, 0.02, -0.02, 0.2]], ENCRE, 0.037);
    traits(b, [[0.09, -0.11, 0.02, 0.02, -0.02, 0.2]], M.cuir.m, 0.022);
    piece(b, plaque(-0.06, 0.222 * q, 0.16, 0.075, 0.05), M.cuir, 0.8);
    points(b, [[-0.06, 0.24 * q]], 0.012, M.or.c);
  }
  if (a1('farine')) points(b, [[0.03, 0.17], [-0.05, 0.13], [-0.04, -0.16], [0.05, -0.14], [0.02, -0.18]], 0.018, FARINE);
  if (a1('poussiere')) points(b, [[0.04, 0.15], [-0.06, 0.12], [-0.05, -0.15], [0.02, -0.17]], 0.017, POUDRE);
  if (a1('suie')) points(b, [[0.03, 0.15], [-0.06, 0.14], [-0.05, -0.13], [0.04, -0.16]], 0.024, SUIE);
  if (a1('haillons')) {
    aplat(b, [[-0.06, 0.1], [-0.12, 0.13], [-0.15, 0.08], [-0.1, 0.07]], a.haut.o);
    aplat(b, [[-0.1, -0.12], [-0.17, -0.1], [-0.14, -0.05]], a.haut.o);
    traits(b, [[-0.24, 0.1, -0.3, 0.11], [-0.25, 0.03, -0.31, 0.02], [-0.25, -0.05, -0.3, -0.07], [-0.23, -0.12, -0.28, -0.15]], (a.cape ?? a.haut).o, 0.02);
  }
  const lien = a.foulard ? M.rouge : (a1('echarpe') || (h && c.coiffe !== 'capuchon')) ? a.ruban : null;
  if (lien && c.pose !== 'laver' && c.pose !== 'dormir_lit') {
    piece(b, miroir([[0.12, 0], [0.105, 0.075], [0.02, 0.115], [-0.075, 0.095], [-0.125, 0.04], [-0.125, 0]]), lien, 0.6);
    // Le nœud sur la nuque et ses deux pans.
    piece(b, [[-0.1, 0.01], [-0.17, 0.07], [-0.25, 0.085], [-0.22, 0.03], [-0.15, 0]], lien, 0.6, b.ep * 0.8);
    piece(b, [[-0.1, -0.01], [-0.17, -0.045], [-0.235, -0.04], [-0.21, 0], [-0.15, 0.01]], lien, 0.6, b.ep * 0.8);
  }
}

function objet(c: Scene, o: Objet): void {
  const k = c.presence(o);
  if (k >= 0.999) return objetPlein(c, o, 1);
  if (k <= 0.02) return;
  const { ctx } = c.b;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * k;
  objetPlein(c, o, 0.6 + 0.4 * k);
  ctx.globalAlpha = alpha;
}

function objetPlein(c: Scene, o: Objet, grosseur: number): void {
  const f = OBJETS[o];
  const p = PLACES[f.place];
  const { s, a } = c;
  if (c.pose === 'donner' || c.pose === 'recevoir') return dans(c.b, s.dx + 0.03, c.pose === 'donner' ? s.dy : (s.dy + s.gy) / 2, 0, () => f.dessin(c.b, 1, a.graine, c.nuit), 0.9);
  let x = p.x;
  let y = p.y;
  let u = p.a;
  if (p.etage === 'dos' || p.etage === 'epaule') {
    // Solidaire du buste.
    const q = tourner({ x, y: y * (f.place === 'charge' ? a.carrure : 1) }, s.a);
    x = s.x + q.x;
    y = s.y + q.y;
    u += s.a;
  } else if (f.place === 'ceinture') {
    x += s.hx;
    y = y * a.carrure + s.hy;
  } else if (f.place === 'bras') {
    x = (s.gx + s.dx) / 2 - 0.03;
    y = (s.gy + s.dy) / 2;
  } else if (p.d && !p.g) [x, y] = [s.dx, s.dy];
  else if (p.g && !p.d && f.place !== 'semence') [x, y] = [s.gx, s.gy];
  dans(c.b, x, y, u, () => f.dessin(c.b, 1, a.graine, c.nuit), grosseur);
}

function outilEnMain(c: Scene): void {
  const { s, b } = c;
  dans(b, s.ux, s.uy, s.ua, () => OBJETS[c.outil!].dessin(b, s.uk, c.a.graine, c.nuit));
}

/** Petits riens qui accompagnent le geste : écuelle, gobelet, copeaux, graines, étincelles, buée. */
function accessoires(c: Scene, dessus: boolean): void {
  if (c.fondu <= 0.02 || (!dessus && !c.seul)) return;
  const { ctx } = c.b;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * c.fondu;
  peindreAccessoires(c, dessus);
  ctx.globalAlpha = alpha;
}

function peindreAccessoires(c: Scene, dessus: boolean): void {
  const { b, s, pose, t } = c;
  const choc = t > 0.6 && t < 0.86 ? (t - 0.6) / 0.26 : -1;
  if (!dessus) {
    if (pose === 'manger') {
      piece(b, rond(0.43, 0.02, 0.085), M.manche, 0.6);
      points(b, [[0.43, 0.02]], 0.06, '#c98d3f');
      piece(b, rond(0.4, -0.18, 0.06, 0.045, 0.4), M.aubier, 1, b.ep * 0.8);
    } else if (pose === 'manger_debout') {
      piece(b, rond(s.gx + 0.045, s.gy + 0.03, 0.078), M.manche, 0.6);
      points(b, [[s.gx + 0.045, s.gy + 0.03]], 0.055, '#c98d3f');
    } else if (pose === 'cueillir') {
      piece(b, rond(0.3, -0.38, 0.13), M.osier, 0.6);
      piece(b, rond(0.3, -0.38, 0.098), M.verdure, 0.4, b.ep * 0.6);
      points(b, [[0.27, -0.41], [0.33, -0.35], [0.33, -0.42], [0.26, -0.34]], 0.026, M.rouge.c);
    } else if (pose === 'becher') {
      aplat(b, rond(0.62, -0.02, 0.09, 0.12), M.terre.m);
    } else if (pose === 'marteler') {
      piece(b, plaque(0.45, -0.03, 0.13, 0.42, 0.1), M.manchePale, 0.3);
      points(b, [[0.42, -0.03]], 0.016, M.fer.c);
    } else if (pose === 'cuisiner') {
      dans(b, 0.36, 0, 0, () => OBJETS.marmite.dessin(b, 0, 0, 0), 0.95);
    } else if (pose === 'scier') {
      // Une bûche sur deux tréteaux.
      for (const y of [-0.24, 0.24]) tige(b, [[0.33, y], [0.56, y]], 0.036, M.manche);
      tige(b, [[0.45, -0.36], [0.45, 0.36]], 0.13, M.ecorce);
      for (const y of [-0.4, 0.4]) piece(b, rond(0.45, y, 0.066, 0.03), M.aubier, 0.3, b.ep * 0.8);
    } else if (pose === 'traire') {
      dans(b, 0.42, 0, 0, () => {
        piece(b, rond(0, 0, 0.12), M.manchePale, 0.5);
        piece(b, rond(0, 0, 0.09), M.farine, 0.5, b.ep * 0.7);
      });
    } else if (pose === 'tisser') {
      // La bande d'étoffe tendue devant soi.
      piece(b, plaque(0.46, 0, 0.26, 0.5), M.lin, 0.2);
      piece(b, plaque(0.4, 0, 0.13, 0.5), M.bleu, 0.3, b.ep * 0.5);
      traits(b, [[0.36, -0.2, 0.36, 0.2], [0.41, -0.2, 0.41, 0.2]], M.paille.c, 0.018);
    }
    return;
  }
  if (pose === 'manger' || pose === 'manger_debout') {
    dans(b, s.dx, s.dy, -0.5, () => {
      tige(b, [[0, 0], [0.09, 0]], 0.014, M.manchePale, { ep: b.ep * 0.7 });
      piece(b, rond(0.1, 0, 0.024, 0.018), M.manchePale, 0.5, b.ep * 0.7);
    });
  } else if (pose === 'boire') {
    piece(b, rond(s.dx + 0.03, s.dy - 0.01, 0.052), M.manche, 0.5);
    points(b, [[s.dx + 0.03, s.dy - 0.01]], 0.034, '#6d2c3a');
  } else if (pose === 'laver') {
    piece(b, [[s.dx + 0.05, s.dy - 0.04], [s.dx + 0.06, s.dy + 0.03], [s.dx, s.dy + 0.05], [s.dx - 0.04, s.dy], [s.dx, s.dy - 0.05]], M.farine, 0.6, b.ep * 0.7);
    points(b, [[s.dx + 0.07, s.dy + 0.05], [s.dx - 0.05, s.dy - 0.06], [s.dx + 0.02, s.dy + 0.08]], 0.014, 'rgba(255,255,255,0.9)');
  } else if (pose === 'cuisiner') {
    tige(b, [[s.dx, s.dy], [0.44, 0.0]], 0.024, M.manchePale, { ep: b.ep * 0.8 });
    const k = (t * 1.5) % 1;
    points(b, [[0.5 + 0.08 * k, -0.06 - 0.05 * k]], 0.035 + 0.04 * k, `rgba(255,255,255,${0.4 * (1 - k)})`);
  } else if (pose === 'scier') {
    dans(b, s.dx, s.dy, -0.12, () => {
      piece(b, [[0.06, -0.05], [0.4, -0.02], [0.41, 0.015], [0.08, 0.055]], M.fer, 0.5);
      traits(b, [[0.1, 0.045, 0.38, 0.015]], ENCRE, 0.012);
      piece(b, plaque(0.02, 0, 0.09, 0.09), M.manche, 0.8);
    });
    points(b, [[0.42, 0.2 + 0.03 * Math.sin(6.283 * t)], [0.5, 0.21], [0.46, 0.25], [0.53, 0.17]], 0.013, M.aubier.c);
  } else if (pose === 'traire') {
    const k = Math.sin(6.283 * t);
    traits(b, [[k > 0 ? s.gx : s.dx, k > 0 ? s.gy : s.dy, 0.44, 0]], '#fffaf0', 0.014);
  } else if (pose === 'tisser') {
    const y = 0.17 * Math.sin(6.283 * t);
    piece(b, [[0.52, y - 0.09], [0.545, y], [0.52, y + 0.09], [0.495, y]], M.manche, 0.8, b.ep * 0.8);
  } else if (pose === 'jouer') {
    // Une note qui s'envole.
    const x = 0.36 + 0.14 * t;
    const y = 0.26 + 0.1 * Math.sin(3.14 * t);
    points(b, [[x, y]], 0.036 * (1 - 0.4 * t), ENCRE);
    traits(b, [[x + 0.028, y, x + 0.028, y - 0.115], [x + 0.028, y - 0.115, x + 0.06, y - 0.09]], ENCRE, 0.018);
  } else if (pose === 'semer' && t > 0.42 && t < 0.78) {
    const k = (t - 0.42) / 0.36;
    const g: P[] = [];
    for (let i = 0; i < 14; i++) {
      const u = -0.35 + ((i * 0.618) % 1) * 1.3 * (0.3 + k);
      const r = 0.34 + ((i * 0.37) % 1) * 0.16 + 0.24 * k;
      g.push([Math.cos(u) * r, Math.sin(u) * r]);
    }
    points(b, g, 0.0125, M.paille.c);
  } else if (choc >= 0 && (pose === 'bucheronner' || pose === 'piocher' || pose === 'marteler')) {
    const x0 = pose === 'marteler' ? 0.5 : 0.62;
    const g: P[] = [];
    for (let i = 0; i < 6; i++) {
      const u = -1.3 + i * 0.52;
      const r = 0.05 + 0.12 * choc * (0.6 + 0.4 * ((i * 0.618) % 1));
      g.push([x0 + Math.cos(u) * r * 0.7, 0.02 + Math.sin(u) * r]);
    }
    const col = pose === 'bucheronner' ? M.aubier.c : pose === 'piocher' ? M.pierre.c : c.a.role === 'forgeron' ? '#ffd35a' : M.aubier.c;
    points(b, g, 0.022 * (1 - 0.6 * choc) + 0.006, ENCRE);
    points(b, g, 0.018 * (1 - 0.6 * choc), col);
  } else if (pose === 'becher' && s.uk > 0.75) {
    dans(b, s.ux, s.uy, s.ua, () => piece(b, rond(0.5 * s.uk + 0.08, 0, 0.075, 0.06), M.terre, 0.9));
  } else if (pose === 'grelotter') {
    // Deux petits traits de chaque côté : il tremble.
    const e = 0.014 * Math.sin(6.283 * 9 * t);
    const l = [-1, 1].flatMap((q) => [0.32, 0.38].map((r) => [-0.06, q * (r + e), 0.01, q * (r + 0.03 + e), 0.08, q * (r + e)]));
    traits(b, l, ENCRE, 0.03);
    traits(b, l, '#dfeefc', 0.016);
  } else if (pose === 'fatigue') {
    // La sueur perle de chaque côté.
    const g = b.net ? 1.35 : 1.8;
    for (const [q, r] of [[-1, 0], [1, 0.5]] as const) {
      const k = (t * 2 + r) % 1;
      const x = s.x + s.tx + 0.05;
      const y = q * (0.27 + 0.09 * k);
      piece(b, [[x, y - 0.04 * g * q], [x + 0.032 * g, y + 0.012 * g * q], [x, y + 0.04 * g * q], [x - 0.032 * g, y + 0.012 * g * q]], M.eau, 0.8, b.ep * 0.7);
    }
  } else if (pose === 'malade') {
    // Trois bulles verdâtres tournent autour de la tête ; la toux s'y ajoute.
    const g: P[] = [];
    for (let i = 0; i < 3; i++) {
      const u = 6.283 * (t + i / 3);
      g.push([s.x + s.tx + 0.28 * Math.cos(u), s.y + 0.28 * Math.sin(u)]);
    }
    points(b, g, b.net ? 0.05 : 0.058, ENCRE);
    points(b, g, b.net ? 0.036 : 0.043, '#d3ea6c');
    if (t > 0.62 && t < 0.92) {
      const k = (t - 0.62) / 0.3;
      points(b, [[s.x + s.tx + 0.24 + 0.1 * k, 0.05], [s.x + s.tx + 0.28 + 0.13 * k, 0.12], [s.x + s.tx + 0.3 + 0.14 * k, 0]], 0.03 + 0.03 * k, `rgba(240,244,236,${0.75 * (1 - k)})`);
    }
  } else if (pose === 'dormir' || pose === 'dormir_lit') return;
  if (c.hiver && t < 0.6) {
    const x = s.x + s.tx;
    const y = s.y + s.ty;
    const u = s.a + s.ta;
    points(b, [[x + Math.cos(u) * (0.2 + 0.1 * t), y + Math.sin(u) * (0.2 + 0.1 * t)], [x + Math.cos(u + 0.2) * (0.26 + 0.14 * t), y + Math.sin(u + 0.2) * (0.26 + 0.14 * t)]], 0.035 + 0.035 * t, BUEE);
  }
}

function dessinerHaut(c: Scene): void {
  const { b, s, a } = c;
  const etage = (e: string): Objet[] => c.objets.filter((o) => PLACES[OBJETS[o].place].etage === e);
  const levee = c.outil !== null && s.uh >= 0.5;
  accessoires(c, false);
  for (const o of etage('bas')) objet(c, o);
  const epaule = c.outil !== null && Math.cos(s.ua) < 0;
  if (c.outil && !levee && !epaule) outilEnMain(c);
  if (s.gh < 0.5) bras(c, -1);
  if (s.dh < 0.5) bras(c, 1);
  dans(b, s.x, s.y, s.a, () => dessinerBuste(c));
  for (const o of etage('dos')) objet(c, o);
  for (const o of etage('devant')) objet(c, o);
  for (const o of etage('epaule')) objet(c, o);
  if (epaule && !levee) {
    outilEnMain(c);
    main(c, s.dx, s.dy, -0.5);
  }
  // Les doigts passent par-dessus ce qu'ils tiennent.
  if (c.pose !== 'recevoir') for (const o of c.objets) {
    const p = PLACES[OBJETS[o].place];
    if (p.etage === 'dos' || p.etage === 'bas') continue;
    if (p.g && c.pose !== 'donner') main(c, s.gx, s.gy, 0.5);
    if (p.d || c.pose === 'donner') main(c, s.dx, s.dy, -0.5);
  }
  const t = tourner({ x: s.tx + (a.voute && !s.couche ? 0.035 : 0), y: s.ty }, s.a);
  const x = s.x + t.x;
  const y = s.y + t.y;
  const r = rayonCoiffe(c.coiffe);
  if (!s.couche) ombrePropre(b, rond(x - 0.01, y, r, r), 0.035);
  const teinteHiver = c.hiver && c.coiffe !== a.coiffe;
  const ap: Apparence = teinteHiver ? { ...a, coiffeT: c.coiffe === 'capuchon' ? a.manteau : a.foulard ? M.rouge : a.manteau } : a;
  dans(b, x, y, s.a + s.ta, () => {
    criniere(b, ap, c.coiffe);
    tete(b, ap, c.coiffe);
  }, a.tete);
  if (s.gh >= 0.5) bras(c, -1);
  if (s.dh >= 0.5) bras(c, 1);
  if (levee) {
    outilEnMain(c);
    main(c, s.dx, s.dy, 0);
    if (s.gh >= 0.5) main(c, s.gx, s.gy, 0);
  }
  accessoires(c, true);
}

function dansCorps(ctx: Ctx, c: Scene | null, a: Apparence, s: Squelette, o: OptionsPersonne, f: () => void): void {
  ctx.save();
  ctx.translate(o.x ?? 0, o.y ?? 0);
  ctx.rotate((o.angle ?? 0) + s.rot);
  ctx.scale(a.taille * GRANDEUR, a.taille * GRANDEUR);
  ctx.translate(s.ox, s.oy);
  if (c) c.b = pinceau(ctx);
  f();
  ctx.restore();
}

/** Peint une personne. Le contexte est en mètres. */
export function dessinerPersonne(ctx: Ctx, p: Personne, o: OptionsPersonne = {}): void {
  const c = preparer(ctx, p, o);
  // Une brouette tire l'ensemble vers l'avant : on recule la personne pour rester dans son carré.
  dansCorps(ctx, c, c.a, c.s, o, () => {
    if (c.objets.includes('brouette')) ctx.translate(-0.22, 0);
    if (o.partie !== 'haut') dessinerBas(c);
    if (o.partie !== 'bas') dessinerHaut(c);
  });
}

/**
 * Les gens sont dessinés un quart plus grands que nature (décision du créateur) : plus lisibles au téléphone.
 * Tout ce qui place un corps près d'un objet doit en tenir compte ; `usages.ts` le fait.
 */
export const GRANDEUR = 1.25;
/** Rien n'est peint au-delà de ce rayon (m) autour du point (x, y) : la case d'une petite image fait le double. */
export const RAYON = 0.8 * GRANDEUR;

/** Hauteur d'ombre : courte, comme celle des bêtes, pour ne pas noyer les gens dans leur propre ombre. */
const HAUTEUR = 0.62;

/** Forme de l'ombre portée, en couleur opaque quelconque, comme `ObjetScene.dessinerOmbre`. */
export function ombrePersonne(ctx: Ctx, p: Personne, env: Env, o: OptionsPersonne = {}): void {
  const c = preparer(ctx, p, o);
  const { a, s } = c;
  const u = (o.angle ?? 0) + s.rot;
  const v = tourner({ x: env.ombre.dx, y: env.ombre.dy }, -u);
  const local: Env = { ...env, ombre: { ...env.ombre, dx: v.x, dy: v.y } };
  const poly = (pts: readonly P[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
  dansCorps(ctx, null, a, s, o, () => {
    if (c.objets.includes('brouette')) ctx.translate(-0.22, 0);
    if (s.couche) {
      ombreVolume(ctx, poly(rond((s.x + s.hx) / 2, s.hy, 0.32, 0.2)), 0.16, local);
      ombreVolume(ctx, poly(rond((s.pgx + s.hx) / 2 + s.kx * 0.5, s.hy + s.ky * 0.5, 0.2, 0.12)), 0.12, local);
      ombreVolume(ctx, poly(rond(s.x + s.tx, s.y + s.ty, 0.12)), 0.14, local);
      return;
    }
    const assis = Math.min(s.pgx, s.pdx) > 0.2 ? 0.62 : 1;
    ombreVolume(ctx, poly(rond(s.hx, s.hy, a.robe ? 0.18 : 0.13, 0.19 * a.carrure)), HAUTEUR * 0.45 * assis, local);
    ombreVolume(ctx, poly(rond((s.x + s.hx) / 2, s.y, 0.12, 0.21 * a.carrure)), HAUTEUR * 0.8 * assis, local);
    const r = rayonCoiffe(c.coiffe) * a.tete;
    ombreSuspendue(ctx, poly(rond(s.x + s.tx, s.y, r)), HAUTEUR * assis, local);
    ctx.lineCap = 'round';
    for (const x of c.outil ? [...c.objets, c.outil] : c.objets) {
      const f = OBJETS[x];
      if (!f.ombre) continue;
      const [x0, y0, x1, y1, w, h] = f.ombre;
      const pl = PLACES[f.place];
      const travail = x === c.outil;
      const [px, py, pa, k] = travail ? [s.ux, s.uy, s.ua, s.uk] : [pl.x + (f.place === 'epaule' || f.place === 'dos' ? s.x : 0), pl.y, pl.a, 1];
      const d = h * HAUTEUR * 0.75;
      ctx.save();
      ctx.translate(px + v.x * d, py + v.y * d);
      ctx.rotate(pa);
      ctx.beginPath();
      ctx.moveTo(x0 * k, y0);
      ctx.lineTo(x1 * k + 0.001, y1);
      // Un objet qu'on pose ou qu'on prend perd son ombre avec lui.
      ctx.lineWidth = w * (travail ? 1 : c.presence(x));
      if (ctx.lineWidth > 0.005) ctx.stroke();
      ctx.restore();
    }
  });
}

export interface OptionsAura {
  x?: number;
  y?: number;
  angle?: number;
  /** 0 → 1 : respiration lente de la lueur (un cycle de 4 s convient). */
  phase?: number;
  nuit?: number;
  /** 0 à 1 : sur la neige, la teinte est plus soutenue. */
  neige?: number;
}
/** Rayon de l'aura, en mètres. */
export const RAYON_AURA = 0.7 * GRANDEUR;

/**
 * L'aura au sol qui désigne le personnage du joueur : une lueur chaude au bord fondu, un rien étirée vers l'avant.
 * À peindre sur le sol, avant les ombres et la personne.
 */
export function dessinerAuraJoueur(ctx: Ctx, o: OptionsAura = {}): void {
  const n = o.nuit ?? 0;
  const g = o.neige ?? 0;
  const souffle = Math.sin((o.phase ?? 0) * Math.PI * 2);
  const r = RAYON_AURA * (0.97 + 0.03 * souffle);
  const force = 0.94 + 0.06 * souffle;
  const coeur = melanger(melanger('#ffe98f', '#ffb347', g), '#fff0b8', n * (1 - g));
  const bord = melanger('#ff9a3d', '#f0562e', g);
  const lueur = ctx.createRadialGradient(0.06, 0, 0, 0, 0, r);
  lueur.addColorStop(0, alpha(coeur, 0.8 * force));
  lueur.addColorStop(0.36, alpha(coeur, 0.64 * force));
  lueur.addColorStop(0.66, alpha(melanger(coeur, bord, 0.6), 0.38 * force));
  lueur.addColorStop(0.85, alpha(bord, 0.13 * force));
  lueur.addColorStop(1, alpha(bord, 0));
  ctx.save();
  ctx.translate(o.x ?? 0, o.y ?? 0);
  ctx.rotate(o.angle ?? 0);
  ctx.translate(0.05, 0);
  ctx.scale(1.08, 0.96);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fillStyle = lueur;
  ctx.fill();
  ctx.restore();
}

/** Où poser l'aura : sous le corps, même quand un geste le déplace (s'asseoir) ou le fait tourner. */
export function centreAuSol(p: Personne, o: OptionsPersonne = {}): Vec & { angle: number } {
  let s = squelette(o.pose ?? 'debout', o.phase ?? 0);
  if (o.de) s = melangerSquelettes(squelette(o.de.pose, o.de.phase ?? 0), s, o.de.k);
  const angle = (o.angle ?? 0) + s.rot;
  const k = apparenceDe(p).taille * GRANDEUR;
  const q = tourner({ x: s.ox * k, y: s.oy * k }, angle);
  return { x: (o.x ?? 0) + q.x, y: (o.y ?? 0) + q.y, angle };
}

/** L'aura prête pour `rendreScene`, sur la couche du sol (`tapis` dans une pièce) ; la nuit, elle luit doucement. */
export const creerAuraJoueur = (o: OptionsAura = {}, couche: Couche = 'sol'): ObjetScene => ({
  couche,
  dessiner: (ctx, env) => dessinerAuraJoueur(ctx, { nuit: env.nuit, neige: env.climat?.neige ?? 0, ...o }),
  lumieres: () => [{ x: o.x ?? 0, y: o.y ?? 0, rayon: RAYON_AURA * 1.25, couleur: '#ffc98a', intensite: 0.85 }],
});

/** La lumière de sa lanterne ou de sa torche, dans le monde ; `null` si la personne n'en porte pas. */
export function lumierePersonne(p: Personne, o: OptionsPersonne = {}): Lumiere | null {
  if (!o.lumiere || POSES[o.pose ?? 'debout'].garde === 'rien') return null;
  const a = apparenceDe(p);
  const q = tourner({ x: 0.31 * a.taille * GRANDEUR, y: -0.22 * a.taille * GRANDEUR }, o.angle ?? 0);
  return lumiereFlamme((o.x ?? 0) + q.x, (o.y ?? 0) + q.y, o.lumiere === 'torche' ? 3.6 : 2.8, o.lumiere === 'torche' ? 1.05 : 0.85);
}

/** La personne prête pour `rendreScene`. */
export function creerPersonnage(p: Personne, o: OptionsPersonne = {}, couche: Couche = 'exterieurBas', climat?: Climat): ObjetScene {
  const complet = (env: Env): OptionsPersonne => ({ ...o, nuit: o.nuit ?? env.nuit, hiver: o.hiver ?? (climat ?? env.climat)?.saison === 'hiver' });
  const objet: ObjetScene = { couche, dessiner: (ctx, env) => dessinerPersonne(ctx, p, complet(env)) };
  if (o.partie !== 'haut') objet.dessinerOmbre = (ctx, env) => ombrePersonne(ctx, p, env, complet(env));
  if (o.lumiere) objet.lumieres = () => [lumierePersonne(p, o)].filter((l) => l !== null);
  return objet;
}
