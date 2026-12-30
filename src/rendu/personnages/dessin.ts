import type { Climat } from '../../carte/contrat';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { tourner } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { alpha, melanger } from '../palette';
import { ombreSuspendue, ombreVolume } from '../volume';
import { type Apparence, type Personne, creerApparence } from './apparence';
import { criniere, rayonCoiffe, tete } from './coiffes';
import { OBJETS, OUTILS_A_QUALITE, PLACES, type QualiteOutil, matiereOutil, outre } from './objets';
import { type Ctx, ENCRE, M, type P, type Pinceau, type Teinte, aplat, dans, miroir, ombrePropre, ourlet, piece, pinceau, plaque, points, rond, teinte, tige, traits } from './pinceaux';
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
  /** Outre pendue au côté droit : ce qu'elle contient, 0 (plate) à 1. Absente : il n'en a pas. S'ajoute au reste ; cachée quand la pose ne garde rien, et dans `boire_outre`, où elle est en main. */
  outre?: number;
  /** Il scie à un chevalet posé : la bûche seule se peint, sans les tréteaux de fortune. */
  auChevalet?: boolean;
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
  /** Matière des outils à qualité (hache, pelle, faux, pioche, marteau) que l'on voit en main ou à l'épaule. Absente = le fer ordinaire. */
  qualiteOutil?: QualiteOutil;
}

const connues = new WeakMap<Personne, Apparence>();
/** Apparence d'une personne, gardée tant que sa description vit : elle est immuable. */
export function apparenceDe(p: Personne): Apparence {
  let a = connues.get(p);
  if (!a) connues.set(p, (a = creerApparence(p)));
  return a;
}

const OUTIL_DE: Partial<Record<Pose, Objet>> = { bucheronner: 'hache', piocher: 'pic', becher: 'pelle', creuser_pelle: 'pelle', remblayer: 'pelle', faucher: 'faux', marteler: 'marteau', clouer_charpente: 'marteau', tailler_pierre: 'maillet', gacher_torchis: 'pelle' };
const SANS_COIFFE: ReadonlySet<Pose> = new Set<Pose>(['dormir', 'dormir_lit', 'laver']);
const NUQUE_LIBRE: ReadonlySet<Coiffe> = new Set<Coiffe>(['aucune', 'bonnet', 'bandeau', 'calotte', 'toque', 'beret', 'casque', 'couronne', 'barrette', 'chaperon', 'coiffe', 'lampe', 'feutre']);

const ECUME = 'rgba(238,248,252,';
const PATE = teinte('#ecd8ac', 0.8);
const TORCHIS = teinte('#9a7146');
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
  auChevalet: boolean;
  qualite: QualiteOutil | null;
  outil: Objet | null;
  pose: Pose;
  t: number;
  nuit: number;
  hiver: boolean;
  coiffe: Coiffe;
  main: Teinte;
  haut: Teinte;
}

function preparer(ctx: Ctx, p: Personne, o0: OptionsPersonne): Scene {
  // Puiser avec un seau en main, c'est le plonger dans la rivière ; sans rien, tirer la corde du puits.
  const o = o0.pose === 'puiser' && (o0.objetPorte === 'seau' || o0.objetPorte === 'seau_vide') ? { ...o0, pose: 'puiser_riviere' as const } : o0;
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
  // L'épée gênerait la jambe qui passe : elle ne reparaît au côté qu'une fois presque assis.
  const assisEnSelle = tenue === 'monter_en_selle' ? lisse(Math.max(0, Math.min(1, (phaseT - 0.62) / 0.3))) : 1;
  const presence = (x: Objet): number => (constants && !constants.has(x) ? fondu : 1) * assisEnSelle;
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
    b: pinceau(ctx), a, s, objets, presence, fondu, seul: !o.sansAccessoire, auChevalet: !!o.auChevalet, qualite: o.qualiteOutil ?? null, outil, pose: tenue, t: POSES[tenue].unique ? phaseT : phaseT - Math.floor(phaseT), nuit: o.nuit ?? 0, hiver,
    coiffe: nu ? (tenue === 'dormir' && a.coiffe === 'capuchon' ? 'capuchon' : 'aucune') : hiver ? a.coiffeHiver : a.coiffe,
    main: hiver ? M.cuir : a.peau,
    haut: tenue === 'laver' || tenue === 'dormir_lit' ? M.lin : hiver ? a.manteau : a.haut,
  };
}

const lisse = (k: number): number => k * k * (3 - 2 * k);
const rampe = (a: number, b: number, t: number): number => lisse(Math.max(0, Math.min(1, (t - a) / (b - a))));
/** 0 → 1 entre a et b, 1 → 0 entre c et d. */
const cloche = (a: number, b: number, c: number, d: number, t: number): number => rampe(a, b, t) * (1 - rampe(c, d, t));

/** Ce qui pend à la ceinture, d'un côté ou de l'autre. */
const ALA_TAILLE: ReadonlySet<string> = new Set(['ceinture', 'hanche']);
/** Ce que la personne tient ou porte dans une attitude. */
function objetsPortes(a: Apparence, pose: Pose, phase: number, o: OptionsPersonne, outil: Objet | null): Objet[] {
  const garde = POSES[pose].garde;
  let r: Objet[] = [];
  if (pose === 'donner' || pose === 'recevoir') return o.objetPorte && (phase < 0.5) === (pose === 'donner') ? [o.objetPorte] : [];
  if (o.objetPorte) r = garde === 'rien' ? [] : [o.objetPorte];
  else if (o.objetPorte !== null) {
    if (garde === 'tout') r = [...a.objets];
    else if (garde === 'dos') r = a.objets.filter((x) => OBJETS[x].place === 'dos' || ALA_TAILLE.has(OBJETS[x].place));
  }
  if (outil) r = r.filter((x) => x !== outil);
  if (pose === 'porter' && !r.length) r = ['sac'];
  if (pose === 'semer') r = ['semence'];
  if (pose === 'jouer') r = ['luth'];
  // L'outre reste à la taille, sauf quand on la boit.
  if (o.outre !== undefined && garde !== 'rien' && pose !== 'boire_outre') r = [...r, o.outre > 0 ? 'outre' : 'outre_vide'];
  // À cheval, hotte et ballot vont sur la bête : on ne garde que ce qui pend à la ceinture.
  if (pose === 'cavalier' || pose === 'monter_en_selle') r = r.filter((x) => ALA_TAILLE.has(OBJETS[x].place));
  // Une seule charge à la fois, même pour qui a déjà une hotte.
  if (pose === 'monter_piece') r = [o.objetPorte ?? 'gerbe'];
  if (pose === 'servir') r = [o.objetPorte ?? 'plat'];
  if (o.lumiere && garde !== 'rien') r = [...r.filter((x) => !['gauche', 'bras', 'joug', 'brouette'].includes(OBJETS[x].place)), o.lumiere];
  return r;
}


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
    if (a.marques.has('fendu')) {
      // Deux pans de cuir, écartés : on voit les chausses entre eux.
      piece(b, [[f + 0.012, s.hy - 0.028], [f + 0.012, s.hy + 0.028], [f - 0.06, s.hy + 0.012], [0.075, s.hy], [f - 0.06, s.hy - 0.012]], a.bas, 0.2, b.ep * 0.7);
      points(b, [[0.07, s.hy]], 0.014, M.ferNoir.m);
    }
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

/** Peint un objet, dans la matière de l'outil si c'en est un. */
function peindreObjet(c: Scene, o: Objet, k: number): void {
  const b = c.b;
  if (c.qualite && OUTILS_A_QUALITE.has(o)) b.outil = matiereOutil(o, c.qualite);
  OBJETS[o].dessin(b, k, c.a.graine, c.nuit);
  delete b.outil;
}

function objetPlein(c: Scene, o: Objet, grosseur: number): void {
  const f = OBJETS[o];
  const p = PLACES[f.place];
  const { s, a } = c;
  if (c.pose === 'donner' || c.pose === 'recevoir') return dans(c.b, s.dx + 0.03, c.pose === 'donner' ? s.dy : (s.dy + s.gy) / 2, 0, () => peindreObjet(c, o, 1), 0.9);
  let x = p.x;
  let y = p.y;
  let u = p.a;
  if (p.etage === 'dos' || p.etage === 'epaule') {
    // Solidaire du buste.
    const q = tourner({ x, y: y * (f.place === 'charge' ? a.carrure : 1) }, s.a);
    x = s.x + q.x;
    y = s.y + q.y;
    u += s.a;
  } else if (ALA_TAILLE.has(f.place)) {
    x += s.hx;
    y = y * a.carrure + s.hy;
  } else if (f.place === 'bras') {
    x = (s.gx + s.dx) / 2 - 0.03;
    y = (s.gy + s.dy) / 2;
  } else if (p.d && !p.g) [x, y] = [s.dx, s.dy];
  else if (p.g && !p.d && f.place !== 'semence') [x, y] = [s.gx, s.gy];
  dans(c.b, x, y, u, () => peindreObjet(c, o, 1), grosseur);
}

function outilEnMain(c: Scene): void {
  const { s, b } = c;
  dans(b, s.ux, s.uy, s.ua, () => peindreObjet(c, c.outil!, s.uk));
}

/** Petits riens qui accompagnent le geste : écuelle, gobelet, copeaux, graines, étincelles, buée. */
/** Gestes dont l'accessoire de dessous reste dans la main, avec ou sans meuble. */
const TENUS: ReadonlySet<Pose> = new Set<Pose>(['mener_bete', 'cavalier', 'monter_en_selle', 'petrir', 'couvrir_toit', 'pecher_ligne', 'pecher_assis', 'ferrer', 'poser_collet', 'relever_collet', 'tirer_arc', 'tourner_fronde', 'tenir_epieu']);

function accessoires(c: Scene, dessus: boolean): void {
  if (c.fondu <= 0.02 || (!dessus && !c.seul && !TENUS.has(c.pose))) return;
  const { ctx } = c.b;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * c.fondu;
  peindreAccessoires(c, dessus);
  ctx.globalAlpha = alpha;
}

const TERRE_NOIRE = teinte('#4a3020');
function tasDeTerre(b: Pinceau, x: number, y: number, r: number): void {
  piece(b, [[x + r, y], [x + r * 0.75, y + r * 0.7], [x, y + r * 1.02], [x - r * 0.8, y + r * 0.62], [x - r * 1.02, y - r * 0.1], [x - r * 0.6, y - r * 0.82], [x + r * 0.15, y - r], [x + r * 0.8, y - r * 0.6]], M.terre, 1);
  // Des mottes, plus claires vers le haut du tas.
  for (const [u, v, k, a] of [[0.45, 0.4, 0.42, 0.5], [-0.5, 0.25, 0.46, 2], [0.1, -0.45, 0.5, 1.1], [-0.05, 0.05, 0.4, 0.2]] as const) piece(b, rond(x + u * r, y + v * r, k * r, k * r * 0.78, a, 5), M.terre, 1, b.ep * 0.55);
  points(b, [[x + r * 1.15, y + r * 0.5], [x - r * 1.05, y - r * 0.7], [x - r * 0.6, y + r * 1.1]], 0.016, M.terre.o);
}

/** Bout de la gaule, dans le repère du corps. */
const boutDeGaule = (s: Squelette): P => [s.ux + 0.5 * s.uk * Math.cos(s.ua), s.uy + 0.5 * s.uk * Math.sin(s.ua)];
const FILIN = 'rgba(250,246,230,0.95)';
/** La gaule, le fil et le bouchon. Le bouchon flotte à 0,9 m environ devant le pêcheur. */
function gauleEtLigne(c: Scene): void {
  const { b, s, t, pose } = c;
  const [x, y] = boutDeGaule(s);
  dans(b, s.ux, s.uy, s.ua, () => {
    tige(b, [[-0.17, 0], [0.22 * s.uk, 0]], 0.032, M.manchePale);
    tige(b, [[0.22 * s.uk, 0], [0.5 * s.uk, 0]], 0.018, M.manchePale);
  });
  if (pose === 'ferrer') return;
  const secousse = cloche(0.3, 0.33, 0.49, 0.54, t);
  const fx = 0.69 - 0.02 * secousse;
  const fy = 0.1;
  // Ronds dans l'eau autour du bouchon.
  for (const k of [0, 0.5]) {
    const u = (t * 2 + k) % 1;
    b.ctx.beginPath();
    b.ctx.arc(fx, fy, 0.02 + 0.045 * u, 0, 7);
    b.ctx.strokeStyle = `${ECUME}${(0.45 + 0.5 * secousse) * (1 - u)})`;
    b.ctx.lineWidth = 0.013;
    b.ctx.stroke();
  }
  traits(b, [[x, y, (x + fx) / 2 + 0.01, (y + fy) / 2 + 0.05 * (1 - secousse), fx, fy]], FILIN, 0.01);
  points(b, [[fx, fy]], 0.027, ENCRE);
  points(b, [[fx, fy]], 0.019, M.rouge.m);
  points(b, [[fx - 0.004, fy - 0.005]], 0.008, '#fff6e0');
}
/** Le poisson jaillit de l'eau au bout du fil, frétille, et finit dans la main gauche. */
function poissonFerre(c: Scene): void {
  const { b, s, t } = c;
  if (t < 0.16) return;
  const [x, y] = boutDeGaule(s);
  const sort = lisse(Math.min(1, Math.max(0, (t - 0.16) / 0.26)));
  const prend = lisse(Math.min(1, Math.max(0, (t - 0.6) / 0.32)));
  const px = 0.67 + (0.5 - 0.67) * sort + (s.gx + 0.05 - 0.5) * prend;
  const py = 0.1 + (-0.08 - 0.1) * sort + (s.gy - 0.02 + 0.08) * prend;
  if (t < 0.45) {
    const u = (t - 0.16) / 0.29;
    b.ctx.beginPath();
    b.ctx.arc(0.67, 0.1, 0.03 + 0.05 * u, 0, 7);
    b.ctx.strokeStyle = `${ECUME}${0.95 * (1 - u)})`;
    b.ctx.lineWidth = 0.02;
    b.ctx.stroke();
    points(b, [[0.7, 0.02 - 0.06 * u], [0.65, 0.18 + 0.06 * u], [0.6, 0.08 - 0.08 * u]], 0.014, `${ECUME}${0.95 * (1 - u)})`);
  }
  traits(b, [[x, y, (x + px) / 2, (y + py) / 2 + 0.02, px, py]], FILIN, 0.011);
  dans(b, px, py, -0.5 + 0.5 * Math.sin(t * 60) * (1 - prend), () => {
    piece(b, [[0.13, 0], [0.06, 0.05], [-0.06, 0.035], [-0.12, 0.012], [-0.18, 0.06], [-0.165, 0], [-0.18, -0.06], [-0.12, -0.012], [-0.06, -0.035], [0.06, -0.05]], ARGENT, 1);
    points(b, [[0.085, -0.012]], 0.01, ENCRE);
  });
  if (prend > 0.7) piece(b, rond(s.gx, s.gy, 0.036), c.main, 0.7, b.ep * 0.9);
}
const ARGENT = teinte('#9db6c4');

/** Deux piquets, le nœud coulant ; et la prise, quand on le relève. */
function collet(c: Scene): void {
  const { b, s, t, pose } = c;
  if (c.seul) for (const q of [-1, 1]) piece(b, rond(0.58, q * 0.21, 0.032), M.manchePale, 0.8);
  const noeud = (x: number, rx: number, ry: number): void => {
    for (const [couleur, w] of [[ENCRE, 0.03], ['#d9b878', 0.015]] as const) {
      b.ctx.beginPath();
      b.ctx.ellipse(x, 0, rx, ry, 0, 0, 7);
      b.ctx.moveTo(x, -ry);
      b.ctx.lineTo(0.58, -0.21);
      b.ctx.moveTo(x, ry);
      b.ctx.lineTo(0.58, 0.21);
      b.ctx.strokeStyle = couleur;
      b.ctx.lineWidth = w;
      b.ctx.stroke();
    }
  };
  if (pose === 'poser_collet') return noeud(0.53, 0.03 + 0.03 * Math.min(1, s.dy / 0.13), Math.max(0.03, s.dy - 0.03));
  if (c.seul) dans(b, 0.6, 0.12, -1.75 + 0.03 * Math.sin(18.85 * t), () => OBJETS.lapin.dessin(b, 1, 0, 0), 1.05);
  if (t < 0.8) noeud(0.52, 0.03, 0.05);
}

const CORDE = '#f4ecd6';
/** L'arc en travers devant lui, la corde qui suit la main droite, et la flèche tant qu'elle n'est pas partie. */
function arcTendu(c: Scene): void {
  const { b, s, t } = c;
  const [x, y] = [s.gx + 0.01, s.gy];
  const parti = t > 0.735;
  // La corde rentre un peu dans l'arc en vibrant, juste après.
  const [cx, cy] = parti ? [x - 0.1 + 0.02 * Math.sin(t * 90) * Math.max(0, 1 - (t - 0.735) * 9), y] : [s.dx, s.dy];
  traits(b, [[x - 0.1, y - 0.36, cx, cy], [cx, cy, x - 0.1, y + 0.36]], ENCRE, 0.018);
  traits(b, [[x - 0.1, y - 0.36, cx, cy], [cx, cy, x - 0.1, y + 0.36]], CORDE, 0.009);
  tige(b, [[x - 0.1, y - 0.36], [x + 0.06, y - 0.14], [x + 0.06, y + 0.14], [x - 0.1, y + 0.36]], 0.034, M.manche);
  if (parti) return;
  tige(b, [[cx, cy], [cx + 0.44, cy - 0.03]], 0.014, M.manchePale, { ep: b.ep * 0.6 });
  piece(b, [[cx + 0.49, cy - 0.033], [cx + 0.43, cy - 0.012], [cx + 0.43, cy - 0.052]], M.fer, 0.6, b.ep * 0.6);
  traits(b, [[cx + 0.005, cy - 0.02, cx + 0.05, cy - 0.015], [cx + 0.005, cy + 0.02, cx + 0.05, cy + 0.012]], '#d8553c', 0.016);
}
/** La poche de peau au bout de ses deux lanières : elle tourne, puis se tend devant et laisse partir la pierre. */
function fronde(c: Scene): void {
  const { b, s, t } = c;
  const u = 6.283 * 3 * Math.min(0.72, t) / 0.72;
  const lance = lisse(Math.min(1, Math.max(0, (t - 0.7) / 0.09)));
  const [x, y] = [s.dx + (0.26 * Math.cos(u + 0.7)) * (1 - lance) + 0.24 * lance, s.dy + (0.26 * Math.sin(u + 0.7)) * (1 - lance) - 0.04 * lance];
  if (lance < 0.5 && t > 0.06) {
    // Le rond flou de sa course.
    b.ctx.beginPath();
    b.ctx.arc(s.dx, s.dy, 0.26, u - 0.9, u + 0.7);
    b.ctx.strokeStyle = 'rgba(244,236,214,0.35)';
    b.ctx.lineWidth = 0.03;
    b.ctx.stroke();
  }
  for (const [col, w] of [[ENCRE, 0.024], ['#c79a63', 0.012]] as const) traits(b, [[s.dx, s.dy, (s.dx + x) / 2 + 0.02, (s.dy + y) / 2, x, y], [s.dx, s.dy, (s.dx + x) / 2 - 0.02, (s.dy + y) / 2, x, y]], col, w);
  piece(b, rond(x, y, 0.045, 0.03, u), M.cuir, 0.7, b.ep * 0.8);
  if (lance < 0.6) piece(b, rond(x, y, 0.022), M.pierre, 0.9, b.ep * 0.6);
}
/** L'épieu : un manche épais, une traverse, un large fer en feuille. Tenu à deux mains, la pointe vers la bête. */
function epieu(c: Scene): void {
  const { b, s } = c;
  dans(b, s.ux, s.uy, s.ua, () => {
    tige(b, [[-0.32, 0], [0.38, 0]], 0.042, M.manche);
    tige(b, [[0.36, -0.075], [0.36, 0.075]], 0.028, M.fer);
    piece(b, [[0.61, 0], [0.52, 0.055], [0.41, 0.03], [0.39, 0], [0.41, -0.03], [0.52, -0.055]], M.fer, 0.7);
    traits(b, [[0.41, 0, 0.58, 0]], M.fer.a, 0.012);
  });
}

/** Ce qui saute au choc : copeaux, éclats de pierre ou étincelles. */
function eclats(c: Scene, choc: number, x0: number): void {
  const g: P[] = [];
  for (let i = 0; i < 6; i++) {
    const u = -1.3 + i * 0.52;
    const r = 0.05 + 0.12 * choc * (0.6 + 0.4 * ((i * 0.618) % 1));
    g.push([x0 + Math.cos(u) * r * 0.7, 0.02 + Math.sin(u) * r]);
  }
  const col = c.pose === 'piocher' || c.pose === 'tailler_pierre' ? M.pierre.c : c.pose === 'marteler' && c.a.role === 'forgeron' ? '#ffd35a' : M.aubier.c;
  points(c.b, g, 0.022 * (1 - 0.6 * choc) + 0.006, ENCRE);
  points(c.b, g, 0.018 * (1 - 0.6 * choc), col);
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
      if (!c.auChevalet) for (const y of [-0.24, 0.24]) tige(b, [[0.33, y], [0.56, y]], 0.036, M.manche);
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
    } else if (pose === 'pecher_ligne' || pose === 'pecher_assis' || pose === 'ferrer') {
      gauleEtLigne(c);
    } else if (pose === 'poser_collet' || pose === 'relever_collet') {
      collet(c);
    } else if (pose === 'tirer_arc') {
      arcTendu(c);
    } else if (pose === 'tenir_epieu') {
      epieu(c);
    } else if (pose === 'creuser_pelle') {
      // Le trou devant, le tas à gauche.
      piece(b, [[0.68, 0], [0.64, 0.15], [0.52, 0.19], [0.4, 0.12], [0.37, -0.02], [0.41, -0.16], [0.54, -0.2], [0.64, -0.13]], TERRE_NOIRE, 0);
      traits(b, [[0.44, -0.1, 0.55, -0.15, 0.65, -0.08]], M.terre.c, 0.02);
      tasDeTerre(b, 0.16, -0.535, 0.185);
    } else if (pose === 'remblayer') {
      const k = cloche(0.02, 0.32, 0.42, 0.56, t);
      aplat(b, rond(0.565, 0, 0.125, 0.23), M.terre.m);
      traits(b, [[0.55, -0.15, 0.6, -0.05], [0.63, 0.04, 0.6, 0.14], [0.64, -0.1, 0.66, -0.02]], M.terre.t, 0.014);
      const reste = t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.4);
      if (reste > 0.05) tasDeTerre(b, 0.49 + 0.08 * k, -0.02, 0.13 * (0.35 + 0.65 * reste));
    } else if (pose === 'arroser') {
      // La terre mouillée et deux jeunes plants.
      aplat(b, rond(0.6, 0.1, 0.12, 0.16), 'rgba(70,46,34,0.6)');
      for (const y of [0.0, 0.2]) for (const u of [0, 1.26, 2.5, 3.8, 5]) piece(b, rond(0.61 + 0.045 * Math.cos(u), y + 0.045 * Math.sin(u), 0.042, 0.02, u, 6), M.verdure, 0.8, b.ep * 0.6);
    } else if (pose === 'couvrir_toit') {
      // La botte glisse à sa place, le chaume dans le sens de la pente.
      const k = lisse(Math.min(1, t / 0.28)) * (1 - lisse(Math.max(0, (t - 0.94) / 0.06)));
      dans(b, 0.36 + 0.12 * k, 0, 0, () => {
        piece(b, [[0.2, -0.13], [0.22, 0], [0.2, 0.13], [0, 0.12], [-0.2, 0.19], [-0.24, 0.06], [-0.22, -0.07], [-0.19, -0.19], [0, -0.12]], M.paille, 0.7);
        const l: number[][] = [];
        for (let i = -4; i <= 4; i++) l.push([0.18, i * 0.027, 0, i * 0.025, -0.19 + (i % 2) * 0.02, i * 0.036]);
        traits(b, l, M.paille.t, 0.009);
        if (t > 0.5 && t < 0.97) traits(b, [[0.03, -0.12, 0.045, 0, 0.03, 0.12]], '#7a4b2c', 0.028);
      });
    } else if (pose === 'clouer_charpente') {
      // Le chevron posé en travers, et son clou.
      tige(b, [[0.47, -0.36], [0.47, 0.36]], 0.1, M.aubier, { plat: true });
      points(b, [[0.45, -0.02]], 0.017, M.ferNoir.o);
    } else if (pose === 'tailler_pierre') {
      piece(b, plaque(0.5, 0.0, 0.3, 0.42, 0.04), M.pierre, 0.5);
      traits(b, [[0.43, 0.08, 0.5, 0.13], [0.55, -0.1, 0.6, -0.04], [0.42, -0.14, 0.47, -0.11], [0.57, 0.1, 0.6, 0.15]], M.pierre.t, 0.012);
    } else if (pose === 'gacher_torchis') {
      const v = 0.012 * Math.sin(6.283 * t);
      piece(b, [[0.72, 0], [0.66, 0.2], [0.49, 0.29 + v], [0.31, 0.2], [0.27, 0], [0.31, -0.21], [0.49, -0.28 - v], [0.66, -0.2]], TORCHIS, 0.3);
      traits(b, [[0.36, -0.12, 0.44, -0.08], [0.55, 0.16, 0.63, 0.12], [0.5, -0.18, 0.56, -0.22], [0.4, 0.14, 0.45, 0.2], [0.62, -0.06, 0.68, 0], [0.6, -0.14, 0.62, -0.08]], M.paille.c, 0.014);
    } else if (pose === 'maconner') {
      // Une assise de mur, et le lit de mortier frais.
      for (const [y, l] of [[-0.29, 0.2], [0.27, 0.24]] as const) piece(b, plaque(0.5, y, 0.24, l), M.pierre, 0.6);
      piece(b, plaque(0.5, -0.01, 0.2, 0.31), M.mortier, 0.3, b.ep * 0.6);
    } else if (pose === 'mener_bete') {
      tige(b, [[s.dx + 0.05, s.dy - 0.01], [-0.4, 0.37 + 0.02 * Math.sin(6.283 * t)], [-0.69, 0.24]], 0.022, M.jute, { ep: b.ep * 0.7 });
    } else if (pose === 'cavalier' || (pose === 'monter_en_selle' && t > 0.86)) {
      for (const q of [-1, 1]) tige(b, [[q < 0 ? s.gx : s.dx, q < 0 ? s.gy : s.dy], [0.5, q * (0.075 + 0.012 * Math.sin(12.566 * t))], [0.735, q * 0.08]], 0.015, M.cuir, { ep: b.ep * 0.6 });
    } else if (pose === 'petrir') {
      if (c.seul) {
        piece(b, plaque(0.47, 0, 0.34, 0.62), M.manchePale, 0.3);
        points(b, [[0.36, 0.22], [0.42, 0.25], [0.55, -0.23], [0.5, -0.26], [0.58, 0.2]], 0.02, FARINE);
      }
      // La pâte s'allonge quand on pousse.
      const v = Math.sin(6.283 * t);
      piece(b, rond(0.44 + 0.015 * v, 0, 0.1 + 0.025 * v, 0.15 - 0.02 * v), PATE, 0.9);
      traits(b, [[0.42, -0.08, 0.45 + 0.02 * v, 0, 0.42, 0.08]], PATE.t, 0.012);
    }
    return;
  }
  if (pose === 'tourner_fronde') return fronde(c);
  if (pose === 'manger' || pose === 'manger_debout') {
    dans(b, s.dx, s.dy, -0.5, () => {
      tige(b, [[0, 0], [0.09, 0]], 0.014, M.manchePale, { ep: b.ep * 0.7 });
      piece(b, rond(0.1, 0, 0.024, 0.018), M.manchePale, 0.5, b.ep * 0.7);
    });
  } else if (pose === 'boire') {
    piece(b, rond(s.dx + 0.03, s.dy - 0.01, 0.052), M.manche, 0.5);
    points(b, [[s.dx + 0.03, s.dy - 0.01]], 0.034, '#6d2c3a');
  } else if (pose === 'boire_outre') {
    // L'outre levée à deux mains au-dessus du visage, et le filet d'eau.
    const verse = cloche(0.3, 0.4, 0.68, 0.76, t);
    const [x, y] = [(s.gx + s.dx) / 2, (s.gy + s.dy) / 2];
    if (verse > 0.05) {
      tige(b, [[x - 0.12, y - 0.05], [x - 0.17, y - 0.045]], 0.018 * verse, M.eau, { ep: 0 });
      points(b, [[x - 0.18, y - 0.01], [x - 0.15, y - 0.09]], 0.009, `${ECUME}${0.9 * verse})`);
    }
    // Une main au col, l'autre sous la panse.
    dans(b, x + 0.03, y, Math.PI - 0.32, () => outre(b, 1), 1.12);
    piece(b, rond(s.gx, s.gy, 0.033), c.main, 0.7, b.ep * 0.9);
    piece(b, rond(s.dx, s.dy, 0.036), c.main, 0.7, b.ep * 0.9);
  } else if (pose === 'boire_rive') {
    const plonge = cloche(0.04, 0.2, 0.3, 0.46, t);
    const plein = t > 0.26 && t < 0.86 ? 1 : 0;
    const [x, y] = [(s.gx + s.dx) / 2, (s.gy + s.dy) / 2];
    if (t < 0.6) for (const k of [0, 0.5]) {
      const u = (t * 2.2 + k) % 1;
      const f = t < 0.12 ? t / 0.12 : t > 0.4 ? (0.6 - t) / 0.2 : 1;
      b.ctx.beginPath();
      b.ctx.ellipse(0.47, 0, 0.07 + 0.11 * u, 0.09 + 0.13 * u, 0, 0, 7);
      b.ctx.strokeStyle = `${ECUME}${0.85 * Math.max(0, f) * (1 - u)})`;
      b.ctx.lineWidth = 0.018;
      b.ctx.stroke();
    }
    // L'eau au creux des paumes, et ce qui s'en échappe.
    if (plein && plonge < 0.7) {
      const reste = t < 0.62 ? 1 : (0.86 - t) / 0.24;
      piece(b, rond(x + 0.012, y, 0.03 * (0.5 + 0.5 * reste), 0.04 * (0.5 + 0.5 * reste)), M.eau, 0.8, b.ep * 0.4);
      const u = (t * 5) % 1;
      points(b, [[x + 0.03 + 0.05 * u, y - 0.05], [x + 0.05 * u, y + 0.055]], 0.011 * (1 - u) + 0.003, 'rgba(200,232,246,0.95)');
    }
  } else if (pose === 'laver') {
    piece(b, [[s.dx + 0.05, s.dy - 0.04], [s.dx + 0.06, s.dy + 0.03], [s.dx, s.dy + 0.05], [s.dx - 0.04, s.dy], [s.dx, s.dy - 0.05]], M.farine, 0.6, b.ep * 0.7);
    points(b, [[s.dx + 0.07, s.dy + 0.05], [s.dx - 0.05, s.dy - 0.06], [s.dx + 0.02, s.dy + 0.08]], 0.014, 'rgba(255,255,255,0.9)');
  } else if (pose === 'cuisiner') {
    tige(b, [[s.dx, s.dy], [0.44, 0.0]], 0.024, M.manchePale, { ep: b.ep * 0.8 });
    const k = (t * 1.5) % 1;
    points(b, [[0.5 + 0.08 * k, -0.06 - 0.05 * k]], 0.035 + 0.04 * k, `rgba(255,255,255,${0.4 * (1 - k)})`);
  } else if (pose === 'tailler_pierre') {
    // Le ciseau, tenu de biais.
    dans(b, s.gx, s.gy, 0.35, () => tige(b, [[-0.04, 0], [0.11, 0]], 0.024, M.fer));
    if (choc >= 0) eclats(c, choc, 0.5);
  } else if (pose === 'maconner') {
    // La pierre suit la main jusqu'à sa place, où elle reste ; elle se fond ensuite dans l'assise.
    const reste = t < 0.6 ? 1 : 1 - lisse(Math.max(0, (t - 0.93) / 0.07));
    const alpha = b.ctx.globalAlpha;
    b.ctx.globalAlpha = alpha * reste * Math.min(1, t / 0.05);
    dans(b, t < 0.6 ? s.gx + 0.08 : 0.48, t < 0.6 ? s.gy + 0.05 : -0.01, 0.06, () => piece(b, plaque(0, 0, 0.2, 0.24), M.pierre, 0.6));
    b.ctx.globalAlpha = alpha;
    if (t < 0.88) piece(b, rond(s.gx, s.gy, 0.036), c.main, 0.7, b.ep * 0.9);
    if (t < 0.52 || t > 0.95) dans(b, s.dx, s.dy, -0.5, () => {
      piece(b, [[0.18, 0], [0.09, 0.055], [0.04, 0], [0.09, -0.055]], M.fer, 0.6, b.ep * 0.8);
      tige(b, [[-0.05, 0], [0.04, 0]], 0.03, M.manche);
    });
  } else if (pose === 'ferrer') {
    poissonFerre(c);
  } else if (pose === 'creuser_pelle' || (pose === 'remblayer' && t < 0.42)) {
    // La motte sur le fer, puis les miettes qui volent.
    const charge = pose === 'remblayer' ? 0 : cloche(0.3, 0.38, 0.56, 0.64, t);
    if (charge > 0.05) dans(b, s.ux, s.uy, s.ua, () => piece(b, rond(0.46 * s.uk + 0.08, 0, 0.085 * charge, 0.07 * charge), M.terre, 0.9));
    const vol = pose === 'creuser_pelle' && t > 0.56 && t < 0.72 ? (t - 0.56) / 0.16 : -1;
    if (vol >= 0) points(b, [[0.2, -0.42 - 0.14 * vol], [0.12, -0.45 - 0.17 * vol], [0.25, -0.5 - 0.12 * vol], [0.17, -0.38 - 0.2 * vol]], 0.02, M.terre.o);
  } else if (pose === 'arroser') {
    // Le seau basculé, et le filet d'eau qui en tombe.
    const v = 0.012 * Math.sin(18.85 * t);
    piece(b, [[0.47, 0.03 + v], [0.5, 0.1], [0.47, 0.17 - v], [0.56, 0.18], [0.63, 0.1 + v], [0.56, 0.02]], M.eau, 0.8, 0);
    traits(b, [[0.42, 0.07, 0.52, 0.07 + v, 0.6, 0.05], [0.42, 0.13, 0.52, 0.13 - v, 0.61, 0.15]], 'rgba(235,248,255,0.9)', 0.013);
    points(b, [[0.64, 0.02 + v], [0.67, 0.12], [0.63, 0.2 - v], [0.55, -0.02]], 0.012, 'rgba(225,244,252,0.95)');
    dans(b, 0.34, 0.1, 0, () => {
      piece(b, [[0.11, -0.09], [0.13, 0], [0.11, 0.09], [-0.06, 0.1], [-0.12, 0.05], [-0.12, -0.05], [-0.06, -0.1]], M.manchePale, 0.8);
      piece(b, rond(0.1, 0, 0.032, 0.082), M.eau, 0.4, b.ep * 0.7);
      traits(b, [[-0.05, -0.09, -0.065, 0, -0.05, 0.09]], M.ferNoir.m, 0.018);
    });
    points(b, [[s.gx, s.gy], [s.dx, s.dy]], 0.034, c.main.m);
  } else if (pose === 'puiser_riviere') {
    const x = s.gx + 0.05;
    const fond = cloche(0.12, 0.28, 0.58, 0.72, t);
    const plein = t > 0.4 && t < 0.99;
    if (fond > 0.02) for (const k of [0, 0.5]) {
      const u = (t * 2.5 + k) % 1;
      b.ctx.beginPath();
      b.ctx.ellipse(x, 0, 0.13 + 0.1 * u, 0.13 + 0.12 * u, 0, 0, 7);
      b.ctx.strokeStyle = `${ECUME}${0.8 * fond * (1 - u)})`;
      b.ctx.lineWidth = 0.02;
      b.ctx.stroke();
    }
    dans(b, x, 0, 0, () => OBJETS[plein ? 'seau' : 'seau_vide'].dessin(b, 1, 0, 0));
    if (t > 0.72 && t < 0.95) points(b, [[x + 0.02, 0.15], [x + 0.09, -0.13], [x - 0.07, -0.14]], 0.013, `${ECUME}0.95)`);
    for (const [hx, hy] of [[s.gx, s.gy], [s.dx, s.dy]] as const) piece(b, rond(hx, hy, 0.036), c.main, 0.7, b.ep * 0.9);
  } else if (pose === 'petrir') {
    points(b, [[0.3, 0.17], [0.27, -0.16]], 0.016, FARINE);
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
  } else if (choc >= 0 && (pose === 'clouer_charpente' || pose === 'bucheronner' || pose === 'piocher' || pose === 'marteler')) {
    eclats(c, choc, pose === 'marteler' || pose === 'clouer_charpente' ? 0.5 : 0.62);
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
    if (a.noces) couronneDeFleurs(b, c.coiffe);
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

/** Le jour des noces : des fleurs tout autour de la tête, par-dessus le voile ou le chapeau. */
function couronneDeFleurs(b: Scene['b'], coiffe: Apparence['coiffe']): void {
  const r = Math.max(0.115, rayonCoiffe(coiffe) * 0.72);
  const vert = teinte('#4f7a3a');
  for (let i = 0; i < 11; i++) {
    const u = (i / 11) * Math.PI * 2;
    piece(b, rond(Math.cos(u + 0.28) * r, Math.sin(u + 0.28) * r, 0.022), vert, 0.2, 0);
    piece(b, rond(Math.cos(u) * r, Math.sin(u) * r, 0.034), FLEURS[i % FLEURS.length]!, 0.35, 0.012);
    aplat(b, rond(Math.cos(u) * r, Math.sin(u) * r, 0.012), M.or.m);
  }
}
const FLEURS = [teinte('#f6efe2', 0.7), teinte('#d9626e'), teinte('#efb4bd', 0.8)] as const;

/** Un nourrisson emmailloté : un petit paquet de lin, sa tête et son bonnet. Couché, la tête vers l'avant (x). */
function dessinerNourrisson(ctx: Ctx, a: Apparence, o: OptionsPersonne): void {
  ctx.save();
  ctx.translate(o.x ?? 0, o.y ?? 0);
  ctx.rotate(o.angle ?? 0);
  const k = 0.92 + 0.02 * Math.sin((o.phase ?? 0) * Math.PI * 2);
  ctx.scale(GRANDEUR * k, GRANDEUR * k);
  const b = pinceau(ctx);
  const lange: P[] = [[0.1, -0.095], [-0.02, -0.11], [-0.17, -0.08], [-0.25, 0], [-0.17, 0.08], [-0.02, 0.11], [0.1, 0.095]];
  piece(b, lange, a.haut, 0.6);
  piece(b, [[0.06, -0.1], [0.11, -0.095], [0.11, 0.095], [0.06, 0.1]], M.lin, 0.4);
  traits(b, [[-0.02, -0.1, -0.06, 0, -0.02, 0.1], [-0.12, -0.085, -0.16, 0, -0.12, 0.085]], a.haut.t, 0.011);
  piece(b, rond(0.18, 0, 0.082, 0.078), a.peau, 0.5);
  piece(b, [[0.2, -0.082], [0.27, -0.05], [0.285, 0], [0.27, 0.05], [0.2, 0.082], [0.215, 0]], M.farine, 0.4);
  traits(b, [[0.155, -0.04, 0.165, -0.028, 0.155, -0.016], [0.155, 0.016, 0.165, 0.028, 0.155, 0.04]], ENCRE, 0.01);
  ctx.restore();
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
  if (p.age === 'nourrisson') return o.partie === 'bas' ? undefined : dessinerNourrisson(ctx, apparenceDe(p), o);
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
  if (p.age === 'nourrisson') return;
  const c = preparer(ctx, p, o);
  const { a, s, pose } = c;
  const u = (o.angle ?? 0) + s.rot;
  const v = tourner({ x: env.ombre.dx, y: env.ombre.dy }, -u);
  const local: Env = { ...env, ombre: { ...env.ombre, dx: v.x, dy: v.y } };
  const poly = (pts: readonly P[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
  // En selle, l'ombre du cavalier tombe du haut de la bête : elle s'écarte d'autant.
  const monte = pose === 'cavalier' ? 1 : pose === 'monter_en_selle' ? lisse(Math.min(1, c.t)) : 0;
  dansCorps(ctx, null, a, s, o, () => {
    if (monte) ctx.translate(v.x * 0.55 * monte, v.y * 0.55 * monte);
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
