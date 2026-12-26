import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { filet } from '../meubles/outils';
import { cercle, couronne, douelles } from '../meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { type Pinceau, type TypeOutil, arc, cordon, lame, lien, manche, mat, teintesDe, v } from './matieres';

/**
 * Chaque outil vu à plat, en mètres, couché selon x : le manche vers -x, la tête en (0, 0). Les silhouettes sont celles des outils
 * posés de `chantiers/outillage.ts` et tenus en main de `personnages/objets.ts`.
 */

export interface FicheDessin {
  /** Encombrement couché, manche entier : [x0, y0, x1, y1]. */
  boite: readonly [number, number, number, number];
  /** Avec un manche de `court` : icône et râtelier. */
  court: number;
  boiteCourte: readonly [number, number, number, number];
  /** Hauteur, quand l'objet n'est pas plat. */
  haut?: number;
  dessiner(p: Pinceau): void;
}

const CUIR = '#7a4a2e';
const CUIR_CLAIR = '#a86f42';

/** Boucle ou anneau, dans la matière qui dit la qualité (os ou bois pour la première). */
function boucle(p: Pinceau, x: number, y: number, l: number, h: number, w: number, a = 0): void {
  const t = teintesDe(p);
  const c = p.m === 'corde' ? '#ead9b0' : t.fond;
  const f = rectangleArrondi(x, y, l, h, Math.min(l, h) * 0.3, a);
  filet(p.ctx, f, PALETTE.encre, w + p.e * 1.3, true);
  filet(p.ctx, f, c, w, true);
  filet(p.ctx, f.slice(8, 16), t.fil, w * 0.4);
  if (p.usure >= 2 && p.m !== 'mithril' && p.m !== 'runite') filet(p.ctx, f.slice(0, 5), alpha(mat(p, t.tache), 0.8), w * 0.8);
}
const sangle = (p: Pinceau, pts: readonly Vec[], w: number, c = CUIR): void => {
  cordon(p, pts, w, mat(p, c));
  // Cuir fatigué : craquelures.
  if (p.usure >= 2) for (let i = 1; i < pts.length - 1; i += 4 - p.usure) filet(p.ctx, [pts[i]!, { x: pts[i]!.x + w * 0.4, y: pts[i]!.y + w * 0.4 }], alpha('#e0c097', 0.7), p.e * 0.6);
};

export const DESSINS: Readonly<Record<Exclude<TypeOutil, 'araire'>, FicheDessin>> = {
  hache: { boite: [-0.68, -0.26, 0.15, 0.1], court: 0.62, boiteCourte: [-0.42, -0.26, 0.15, 0.08], dessiner(p) {
    const L = 0.66 * p.court;
    manche(p, arc([-L, 0.035 * p.court], [-L * 0.55, -0.005], [0.11, 0.01]), 0.042);
    if (p.m === 'pierre') {
      // Galet poli, passé dans le bois et ficelé.
      lame(p, v([0.075, 0.075], [-0.06, 0.08], [-0.075, -0.06]), arc([-0.105, -0.2], [0, -0.245], [0.105, -0.195], [0.08, -0.05]));
      lien(p, 0.0, 0.0, 0.14, 0.13);
      return;
    }
    const fil = arc([0.135, -0.2], [0.02, -0.25], [-0.135, -0.215]);
    lame(p, v([-0.065, -0.045], [-0.075, 0.055], [0.075, 0.055], [0.065, -0.045]), fil);
    lien(p, -0.115, 0.0, 0.035, 0.075 * p.gros);
  } },
  pelle: { boite: [-0.88, -0.13, 0.4, 0.13], court: 0.5, boiteCourte: [-0.45, -0.13, 0.4, 0.13], dessiner(p) {
    const L = 0.86 * p.court;
    manche(p, v([-L, 0], [-L * 0.4, 0.006], [0.08, 0]), 0.044);
    const fil = arc([0.24, 0.128], [0.345, 0.085], [0.395, 0], [0.345, -0.085], [0.24, -0.128]);
    lame(p, p.m === 'bois' ? v([0.06, -0.118], [-0.03, -0.045], [-0.03, 0.045], [0.06, 0.118]) : v([0.05, -0.128], [0.015, -0.1], [0.0, -0.035], [0.0, 0.035], [0.015, 0.1], [0.05, 0.128]), fil, { creux: true });
    // La douille, et l'arête qui raidit la tôle.
    if (p.m === 'bois') filet(p.ctx, v([-0.02, 0], [0.24, 0]), alpha(PALETTE.encre, 0.35), p.e * 0.7);
    else {
      lien(p, -0.01, 0, 0.1, 0.066 * p.gros);
      filet(p.ctx, v([0.05, 0], [0.22, 0]), alpha(PALETTE.encre, 0.55), p.e * 0.8);
    }
  } },
  faux: { boite: [-1.42, -0.74, 0.09, 0.06], court: 0.62, boiteCourte: [-0.88, -0.74, 0.09, 0.06], dessiner(p) {
    const k = p.court;
    manche(p, arc([-1.38 * k, 0], [-1.0 * k, -0.15 * k], [-0.5 * k, -0.075], [0.03, 0.005]), 0.044);
    // Deux poignées.
    for (const [x, y] of [[-1.02, -0.15 * k], [-0.56, -0.085]] as const) manche({ ...p, usure: 0 }, v([x * k, y], [x * k + 0.05, y - 0.15]), 0.036);
    lame(p, arc([0.06, 0.035], [0.02, -0.28], [-0.18, -0.56], [-0.58, -0.72]), arc([-0.58, -0.72], [-0.27, -0.51], [-0.1, -0.27], [-0.05, 0.015]), { silex: true });
    lien(p, 0.0, 0.0, 0.07, 0.085);
  } },
  pioche: { boite: [-0.88, -0.35, 0.08, 0.33], court: 0.6, boiteCourte: [-0.53, -0.35, 0.08, 0.33], dessiner(p) {
    const L = 0.86 * p.court;
    manche(p, v([-L, 0], [-L * 0.5, 0.01], [0.04, 0]), 0.046);
    // Une pointe d'un côté, une panne plate de l'autre : elle ouvre la roche, puis la fend.
    const w = p.m === 'pierre' ? 0.022 : 0;
    const dedans = arc([-0.2 + w, -0.33], [-0.085, -0.18], [-0.045 - w, 0], [-0.08, 0.17], [-0.185, 0.28]);
    const dehors = arc([-0.1, 0.325], [0.02 + w, 0.19], [0.055 + w, 0], [0.015, -0.2], [-0.2 + w, -0.33]);
    lame(p, [...dehors, ...dedans.slice(1)], v([-0.185, 0.28], [-0.143, 0.303], [-0.1, 0.325]));
    if (p.m !== 'pierre') filet(p.ctx, arc([-0.175, -0.29], [-0.06, -0.14]), alpha(teintesDe(p).fil, p.usure ? 0.5 : 0.95), 0.016);
    lien(p, 0.004, 0, 0.09, p.m === 'pierre' ? 0.14 : 0.085);
  } },
  marteau: { boite: [-0.36, -0.1, 0.06, 0.12], court: 0.85, boiteCourte: [-0.3, -0.11, 0.06, 0.12], dessiner(p) {
    const L = 0.34 * p.court;
    manche(p, v([-L, 0], [0.04, 0]), 0.036);
    if (p.m === 'pierre') {
      lame(p, arc([0.045, 0.1], [-0.05, 0.095], [-0.065, 0], [-0.05, -0.095], [0.045, -0.1]), arc([0.045, -0.1], [0.068, 0], [0.045, 0.1]).slice(1, -1));
      lien(p, -0.002, 0, 0.1, 0.09);
      return;
    }
    // Table carrée d'un côté, panne amincie de l'autre.
    lame(p, v([0.042, -0.045], [0.042, 0.03], [0.018, 0.115], [-0.018, 0.115], [-0.042, 0.03], [-0.042, -0.045], [-0.05, -0.055]), v([-0.05, -0.1], [0.05, -0.1], [0.05, -0.055]), { mousse: true });
    filet(p.ctx, v([-0.045, -0.058], [0.045, -0.058]), alpha(PALETTE.encre, 0.7), p.e * 0.7);
    lien(p, 0, 0, 0.034, 0.046 * p.gros);
  } },
  ligne_peche: { boite: [-0.95, -0.25, 0.98, 0.34], court: 1, boiteCourte: [-0.95, -0.25, 0.98, 0.34], dessiner(p) {
    const { ctx } = p;
    const t = teintesDe(p);
    manche(p, arc([-0.92, 0.02], [-0.2, 0.0], [0.4, -0.06], [0.95, -0.2]), 0.028);
    for (const x of [-0.72, -0.62]) lien({ ...p, usure: 0 }, x, 0.018, 0.045, 0.045);
    // Le fil quitte la pointe, fait deux boucles et finit au bouchon et à l'hameçon.
    const fil = courbe(v([0.95, -0.2], [0.8, 0.05], [0.55, 0.2], [0.32, 0.12], [0.42, 0.02], [0.58, 0.12], [0.4, 0.27], [0.1, 0.22], [-0.12, 0.16]), 7);
    filet(ctx, fil, alpha(PALETTE.encre, 0.85), 0.016);
    filet(ctx, fil, mat(p, p.usure >= 2 ? '#c4b590' : '#f7f1dc'), 0.008);
    const b = ovale(0.12, 0.225, 0.045, 0.033, p.g, 0.02);
    ombreContact(ctx, b, 0.02, 0.5);
    remplir(ctx, b, mat(p, '#f1e6cc'));
    remplir(ctx, v([0.12, 0.185], [0.17, 0.185], [0.17, 0.265], [0.12, 0.265]).map((q) => ({ x: Math.min(q.x, 0.162), y: Math.max(0.197, Math.min(0.253, q.y)) })), mat(p, '#c8382e'));
    bomber(ctx, b, 0.5);
    contourEncre(ctx, b, { ep: p.e * 0.7, graine: p.g });
    hamecon(p, -0.13, 0.16, 0.17, t);
  } },
  collet: { boite: [-0.3, -0.2, 0.34, 0.2], court: 1, boiteCourte: [-0.3, -0.2, 0.34, 0.2], dessiner(p) {
    const t = teintesDe(p);
    // Piquet taillé, fil torsadé, nœud coulant ouvert.
    manche(p, v([-0.28, 0.13], [-0.06, 0.05]), 0.042);
    remplir(p.ctx, v([-0.31, 0.142], [-0.255, 0.098], [-0.245, 0.142]), mat(p, '#e8c88e'));
    const w = p.m === 'corde' ? 0.02 : 0.013;
    const fil = [...arc([-0.17, 0.09], [-0.12, -0.02], [0.0, -0.03], [0.06, 0.02]), ...ovale(0.19, 0.0, 0.125, 0.15, p.g, 0.03, 0, 30).map((q, i, l) => l[(i + 15) % l.length]!), { x: 0.07, y: 0.03 }];
    cordon(p, fil, w, t.fond);
    if (p.m === 'corde') {
      p.ctx.save();
      p.ctx.setLineDash([0.016, 0.016]);
      filet(p.ctx, fil, alpha(assombrir('#cbb07a', 0.5), 0.8), w * 0.6);
      p.ctx.restore();
    } else filet(p.ctx, fil.slice(24, 40), t.fil, w * 0.5);
    const n = ovale(0.065, 0.02, 0.022, 0.028, p.g, 0.05);
    remplir(p.ctx, n, t.fond);
    contourEncre(p.ctx, n, { ep: p.e * 0.7, graine: p.g });
    for (const s of [0, 1]) filet(p.ctx, v([-0.185, 0.07 + s * 0.02], [-0.155, 0.11 + s * 0.015]), t.fond, w);
  } },
  seau: { boite: [-0.19, -0.19, 0.19, 0.19], court: 1, boiteCourte: [-0.19, -0.19, 0.19, 0.19], haut: 0.3, dessiner(p) {
    const { ctx, g } = p;
    const t = teintesDe(p);
    const r = 0.175;
    const bois = mat(p, '#a87443');
    ombreContact(ctx, couronne(r, r, 0, g), 0.05, 0.5);
    douelles(ctx, r, r, 0, 0.045, 13, bois, g, 0.8);
    if (p.usure >= 2) remplir(ctx, v([0.09, -0.16], [0.13, -0.135], [0.1, -0.095], [0.07, -0.115]), mat(p, '#3a2620'));
    cercle(ctx, r, r, 0.02, 0.03, t.fond, g);
    const fond = couronne(r, r, 0.045, g);
    remplir(ctx, fond, mat(p, '#6d472c'));
    for (const x of [-0.05, 0.0, 0.05]) filet(ctx, v([x, -0.12], [x, 0.12]), alpha(PALETTE.encre, 0.5), 0.008);
    ombreInterne(ctx, fond, 0.07, 0.7);
    contourEncre(ctx, fond, { ep: p.e * 0.7, graine: g });
    contourEncre(ctx, couronne(r, r, 0, g), { ep: p.e, graine: g });
    // Anse rabattue sur le bord.
    cordon(p, Array.from({ length: 13 }, (_, i) => ({ x: Math.cos((i / 12) * Math.PI) * r * 0.97, y: Math.sin((i / 12) * Math.PI) * r * 0.6 })), 0.017, t.fond);
    for (const s of [-1, 1]) {
      const o = ovale(s * r * 0.95, 0, 0.02, 0.024, g, 0.03);
      remplir(ctx, o, t.fond);
      contourEncre(ctx, o, { ep: p.e * 0.6, graine: g });
    }
  } },
  selle: { boite: [-0.38, -0.42, 0.36, 0.42], court: 1, boiteCourte: [-0.38, -0.42, 0.36, 0.42], haut: 0.35, dessiner(p) {
    const { ctx, g } = p;
    const t = teintesDe(p);
    // Tapis, étrivières rabattues, siège, troussequin et pommeau : la selle que porte le cheval.
    const tapis = rectangleArrondi(-0.02, 0, 0.66, 0.58, 0.09);
    ombreContact(ctx, tapis, 0.07, 0.5);
    remplir(ctx, tapis, mat(p, '#35557f'));
    filet(ctx, rectangleArrondi(-0.02, 0, 0.57, 0.49, 0.07), p.m === 'corde' ? mat(p, '#8fa3bd') : t.fond, 0.022, true);
    if (p.usure >= 2) remplir(ctx, rectangle(-0.22, 0.17, 0.1, 0.1, 0.2), mat(p, '#8c6a4a'));
    bomber(ctx, tapis, 0.4);
    contourEncre(ctx, tapis, { ep: p.e, graine: g });
    for (const s of [-1, 1]) {
      sangle(p, v([0.08, s * 0.18], [0.06, s * 0.26], [0.05, s * 0.33]), 0.03, CUIR_CLAIR);
      boucle(p, 0.05, s * 0.365, 0.13, 0.075, 0.024);
    }
    const demi = v([-0.27, 0.13], [-0.2, 0.185], [-0.05, 0.15], [0.1, 0.12], [0.2, 0.11], [0.25, 0.05]);
    const moitie = courbe([{ x: -0.29, y: 0 }, ...demi, { x: 0.265, y: 0 }], 4);
    const siege = [...moitie, ...[...moitie].reverse().map((q) => ({ x: q.x, y: -q.y }))];
    ombreContact(ctx, siege, 0.04, 0.5);
    remplir(ctx, siege, mat(p, CUIR));
    bomber(ctx, siege, 0.7);
    if (p.usure) for (let i = 0; i < p.usure * 4; i++) filet(ctx, v([-0.2 + hacher(g, i, 1) * 0.36, (hacher(g, i, 2) - 0.5) * 0.2], [-0.16 + hacher(g, i, 1) * 0.36, (hacher(g, i, 2) - 0.5) * 0.2 + 0.02]), alpha('#e0c097', 0.65), 0.009);
    contourEncre(ctx, siege, { ep: p.e, graine: g });
    cordon(p, arc([-0.23, -0.14], [-0.27, 0], [-0.23, 0.14]), 0.05, mat(p, CUIR_CLAIR));
    cordon(p, arc([0.19, -0.08], [0.225, 0], [0.19, 0.08]), 0.045, mat(p, CUIR_CLAIR));
    for (const y of [-0.1, 0, 0.1]) clou(p, -0.25 + Math.abs(y) * 0.14, y, 0.013);
    clou(p, 0.222, 0, 0.02);
  } },
  harnais: { boite: [-0.52, -0.36, 0.52, 0.38], court: 1, boiteCourte: [-0.52, -0.36, 0.52, 0.38], haut: 0.15, dessiner(p) {
    const { ctx, g } = p;
    // Traits et sangles en vrac, puis le collier rembourré et ses attelles.
    for (const [i, s] of [[0, 1], [1, 0.8], [2, 0.6]] as const) sangle(p, ovale(0.27, 0.04, 0.2 * s, 0.17 * s, g + i, 0.05, i * 0.3, 28), 0.026, i % 2 ? CUIR_CLAIR : CUIR);
    sangle(p, arc([0.42, 0.14], [0.36, 0.3], [0.1, 0.33], [-0.1, 0.27]), 0.028, CUIR_CLAIR);
    boucle(p, -0.1, 0.27, 0.075, 0.06, 0.018, 0.3);
    sangle(p, arc([0.3, -0.13], [0.42, -0.24], [0.3, -0.32], [0.08, -0.29]), 0.026);
    boucle(p, 0.08, -0.29, 0.07, 0.056, 0.018, -0.1);
    const collier = arc([-0.2, 0.31], [-0.4, 0.24], [-0.46, 0], [-0.4, -0.24], [-0.2, -0.31], [-0.04, -0.2], [0.0, 0], [-0.04, 0.2], [-0.2, 0.31]);
    ombreContact(ctx, collier, 0.06, 0.4);
    filet(ctx, collier, PALETTE.encre, 0.105 + p.e * 1.4, true);
    filet(ctx, collier, mat(p, CUIR), 0.105, true);
    filet(ctx, collier.map((q) => ({ x: q.x - 0.012, y: q.y - 0.014 })), alpha(eclaircir(CUIR, 0.45), 0.6), 0.03, true);
    ctx.save();
    ctx.setLineDash([0.02, 0.03]);
    filet(ctx, collier, alpha('#e8cfa0', 0.65), 0.009, true);
    ctx.restore();
    if (p.usure >= 2) for (const [x, y] of [[-0.43, 0.1], [-0.05, -0.18], [-0.3, 0.29]] as const) remplir(ctx, ovale(x, y, 0.03, 0.022, g, 0.2), mat(p, '#e0c67a'));
    for (const s of [-1, 1]) cordon(p, arc([-0.47, s * 0.06], [-0.37, s * 0.17], [-0.2, s * 0.235], [-0.09, s * 0.17], [-0.06, s * 0.06]).map((q) => ({ x: -0.23 + (q.x + 0.23) * 1.2, y: q.y * 1.3 })), 0.026, mat(p, '#c08a50'));
    for (const s of [-1, 1]) boucle(p, -0.2, s * 0.31, 0.066, 0.066, 0.02);
    clou(p, -0.51, 0, 0.022);
  } },
};

/** Tête de clou ou bosse de métal. */
function clou(p: Pinceau, x: number, y: number, r: number): void {
  const t = teintesDe(p);
  const f = ovale(x, y, r, r, 1, 0, 0, 14);
  remplir(p.ctx, ovale(x, y, r + p.e * 0.6, r + p.e * 0.6, 1, 0, 0, 14), PALETTE.encre);
  remplir(p.ctx, f, p.m === 'corde' ? '#ead9b0' : t.fond);
  remplir(p.ctx, ovale(x - r * 0.3, y - r * 0.3, r * 0.35, r * 0.35, 1, 0, 0, 8), t.fil);
}

/** Hameçon : la hampe, la courbe, l'ardillon. (x, y) : l'œillet. */
export function hamecon(p: Pinceau, x: number, y: number, h: number, t: { fond: string; fil: string }): void {
  const { ctx } = p;
  const c = p.m === 'corde' ? '#ead9b0' : t.fond;
  const pt = (u: number, w: number): Vec => ({ x: x - u * h, y: y + w * h });
  const corps = courbe([pt(0, 0), pt(0.45, 0), pt(0.85, 0.05), pt(1.0, 0.3), pt(0.82, 0.55), pt(0.5, 0.52)], 6);
  const w = h * 0.11;
  filet(ctx, corps, PALETTE.encre, w + p.e * 1.3);
  filet(ctx, [pt(0.5, 0.52), pt(0.68, 0.36)], PALETTE.encre, w * 0.9 + p.e * 1.2);
  filet(ctx, corps, c, w);
  filet(ctx, [pt(0.5, 0.52), pt(0.68, 0.36)], c, w * 0.8);
  filet(ctx, corps.slice(4, 16), t.fil, w * 0.35);
  const o = ovale(x + h * 0.05, y, h * 0.07, h * 0.07, 1, 0, 0, 14);
  filet(ctx, o, PALETTE.encre, w * 0.7 + p.e, true);
  filet(ctx, o, c, w * 0.7, true);
}

/** Contour rempli puis encré, pour les pièces sans matière à montrer. */
export function piece(p: Pinceau, f: readonly Vec[], c: string, volume = 0.4): void {
  remplir(p.ctx, f, mat(p, c));
  bomber(p.ctx, f, volume);
  contourEncre(p.ctx, f, { ep: p.e, graine: p.g });
}
export function dansForme(ctx: CanvasRenderingContext2D, f: readonly Vec[], dessin: () => void): void {
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  dessin();
  ctx.restore();
}
