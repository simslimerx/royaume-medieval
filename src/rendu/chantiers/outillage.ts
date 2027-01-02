import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { filet, latte, plateau } from '../meubles/outils';
import { sac, seau } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { CORDE, type Ctx, objet, perche, v } from './outils';

/** Outils posés au sol, à leur vraie taille : d'abord taillés dans le bois dur, plus tard forgés. Et le bagage du départ. */

export const OUTILS_DESSINES = ['hache', 'pioche', 'beche', 'faux', 'faucille', 'marteau', 'scie', 'seau', 'panier', 'brouette'] as const;
export type OutilDessine = (typeof OUTILS_DESSINES)[number];
export type MatiereOutil = 'bois' | 'fer';

interface Pinceau {
  ctx: Ctx;
  g: number;
  fer: boolean;
  manche: string;
}

/** Manche rond le long d'une ligne, plus clair là où la main le polit. */
function manche(p: Pinceau, pts: readonly Vec[], ep = 0.042): void {
  perche(p.ctx, pts, ep, p.manche);
}

/** Pièce travaillante : fer à fil clair, ou bois dur au bord durci au feu. `fil` : le tranchant. */
function lameOutil(p: Pinceau, f: readonly Vec[], fil: readonly Vec[]): void {
  const { ctx, g, fer } = p;
  const c = fer ? varierDe('#6f717b', hacher(g, 1), 0.4, 0.08) : varierDe('#a5713f', hacher(g, 1), 0.6, 0.1);
  ombreContact(ctx, f, 0.03, 0.5);
  remplir(ctx, f, c);
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  if (fer) {
    filet(ctx, fil, alpha('#e9edf2', 0.95), 0.05);
    filet(ctx, fil, alpha('#a9afba', 0.7), 0.09);
    filet(ctx, fil, alpha('#f6f8fa', 0.95), 0.03);
  } else {
    // Le tranchant durci dans la braise, et le fil du bois.
    filet(ctx, fil, alpha('#3a2620', 0.55), 0.11);
    filet(ctx, fil, alpha('#2c1c1a', 0.7), 0.05);
    for (let i = 0; i < 5; i++) {
      const [a, b] = [f[Math.floor(hacher(g, i, 3) * f.length)]!, f[Math.floor(hacher(g, i, 4) * f.length)]!];
      filet(ctx, [a, b], alpha(assombrir(c, 0.5), 0.3), 0.008);
    }
  }
  ctx.restore();
  biseau(ctx, f, 0.018, 1);
  contourEncre(ctx, f, { ep: 0.022, graine: g });
}

/** Emmanchement : lien de cuir sur le bois, virole sur le fer. */
function collet(p: Pinceau, x: number, y: number, w = 0.055): void {
  if (p.fer) {
    const f = rectangle(x, y, 0.06, w * 1.5);
    remplir(p.ctx, f, '#54545e');
    biseau(p.ctx, f, 0.012, 1);
    contourEncre(p.ctx, f, { ep: 0.016, graine: p.g });
  } else {
    for (const d of [-0.022, 0.004, 0.03]) {
      filet(p.ctx, v([x + d, y - w * 0.7], [x + d + 0.008, y + w * 0.7]), PALETTE.encre, 0.034);
      filet(p.ctx, v([x + d, y - w * 0.7], [x + d + 0.008, y + w * 0.7]), CORDE, 0.018);
    }
  }
}

interface FicheOutil {
  /** Emprise couchée (m) et demi-épaisseur, pour l'ombre et la neige. */
  l: number;
  h: number;
  haut?: number;
  dessiner(p: Pinceau): void;
}
const OUTILS: Record<OutilDessine, FicheOutil> = {
  hache: { l: 0.82, h: 0.3, dessiner(p) {
    manche(p, v([-0.4, 0.03], [-0.1, 0], [0.38, 0.01]));
    const f = [...v([0.2, -0.045], [0.33, -0.045]), ...courbe(v([0.4, -0.2], [0.29, -0.245], [0.14, -0.22]), 5)];
    lameOutil(p, f, courbe(v([0.4, -0.2], [0.29, -0.245], [0.14, -0.22]), 5));
    const talon = rectangle(0.265, 0.015, 0.15, 0.1);
    lameOutil(p, talon, []);
    if (!p.fer) collet(p, 0.265, 0.01, 0.09);
  } },
  pioche: { l: 0.95, h: 0.62, dessiner(p) {
    manche(p, v([-0.46, 0], [0, 0.01], [0.4, 0]), 0.046);
    const f = [...courbe(v([0.2, -0.33], [0.33, -0.18], [0.37, 0], [0.33, 0.17], [0.23, 0.29]), 5), ...v([0.29, 0.31]), ...courbe(v([0.4, 0.19], [0.45, 0], [0.4, -0.2], [0.2, -0.33]), 5)];
    lameOutil(p, f, v([0.23, 0.29], [0.29, 0.31]));
    collet(p, 0.4, 0, 0.07);
  } },
  beche: { l: 1.12, h: 0.3, dessiner(p) {
    manche(p, v([-0.5, 0], [0.2, 0.01]), 0.042);
    manche(p, v([-0.51, -0.1], [-0.51, 0.1]), 0.045);
    if (p.fer) lameOutil(p, v([0.17, -0.045], [0.22, -0.105], [0.45, -0.1], [0.53, -0.03], [0.53, 0.03], [0.45, 0.1], [0.22, 0.105], [0.17, 0.045]), v([0.45, -0.1], [0.53, -0.03], [0.53, 0.03], [0.45, 0.1]));
    // De bois, elle est taillée d'une seule planche.
    else lameOutil(p, v([0.1, -0.03], [0.22, -0.1], [0.5, -0.105], [0.52, 0], [0.5, 0.105], [0.22, 0.1], [0.1, 0.03]), v([0.5, -0.105], [0.52, 0], [0.5, 0.105]));
  } },
  faux: { l: 1.6, h: 0.95, dessiner(p) {
    manche(p, courbe(v([-0.78, 0.3], [-0.4, 0.14], [0.1, 0.22], [0.62, 0.3]), 6), 0.044);
    for (const [x, y] of [[-0.42, 0.14], [0.02, 0.2]] as const) manche(p, v([x, y], [x + 0.05, y - 0.15]), 0.036);
    const dos = courbe(v([0.66, 0.33], [0.62, 0.02], [0.42, -0.26], [0.02, -0.42]), 7);
    const fil = courbe(v([0.02, -0.42], [0.35, -0.23], [0.52, 0.03], [0.56, 0.31]), 7);
    lameOutil(p, [...dos, ...fil], fil);
    collet(p, 0.6, 0.29, 0.07);
  } },
  faucille: { l: 0.5, h: 0.42, dessiner(p) {
    manche(p, v([-0.24, 0.14], [-0.09, 0.1]), 0.046);
    const dehors = courbe(v([-0.1, 0.08], [0.1, 0.17], [0.25, 0.06], [0.22, -0.13], [0.05, -0.2]), 6);
    const dedans = courbe(v([0.05, -0.2], [0.165, -0.1], [0.185, 0.04], [0.085, 0.115], [-0.08, 0.045]), 6);
    lameOutil(p, [...dehors, ...dedans], dedans);
  } },
  marteau: { l: 0.42, h: 0.2, dessiner(p) {
    manche(p, v([-0.2, 0], [0.13, 0]), 0.036);
    const f = p.fer ? v([0.1, -0.085], [0.17, -0.085], [0.175, 0.03], [0.155, 0.1], [0.12, 0.1], [0.095, 0.03]) : rectangleArrondi(0.14, 0, 0.12, 0.2, 0.03);
    lameOutil(p, f, []);
    if (p.fer) filet(p.ctx, v([0.108, -0.078], [0.165, -0.078]), '#e6eaef', 0.016);
  } },
  scie: { l: 0.86, h: 0.42, dessiner(p) {
    // Scie à cadre : traverse, bras, corde tordue ; la lame dessous. De bois dur, elle n'a que des dents de silex.
    const { ctx } = p;
    for (const s of [-1, 1]) manche(p, v([s * 0.37, -0.17], [s * 0.38, 0.17]), 0.05);
    manche(p, v([-0.36, 0], [0.36, 0]), 0.04);
    filet(ctx, v([-0.37, -0.15], [0.37, -0.15]), PALETTE.encre, 0.034);
    filet(ctx, v([-0.37, -0.15], [0.37, -0.15]), CORDE, 0.018);
    manche(p, v([0, -0.17], [0.03, -0.02]), 0.022);
    const dents = Array.from({ length: 34 }, (_, i) => ({ x: 0.36 - (i / 33) * 0.72, y: i % 2 ? 0.205 : 0.178 }));
    const f = [...v([-0.36, 0.125], [0.36, 0.125]), ...dents];
    lameOutil(p, f, dents);
  } },
  seau: { l: 0.4, h: 0.4, haut: 0.3, dessiner: (p) => seau(p.ctx, 0, 0, 0.17, p.fer ? '#8f8a84' : '#a87443', p.g) },
  panier: { l: 0.5, h: 0.44, haut: 0.28, dessiner: (p) => panier(p.ctx, p.g) },
  brouette: { l: 1.75, h: 0.75, haut: 0.45, dessiner: (p) => brouette(p) },
};

/** Panier d'osier rond : couronnes tressées, anse par-dessus. */
export function panier(ctx: Ctx, g: number, contenu?: (r: number) => void, r = 0.22): void {
  const osier = varierDe('#b98d52', hacher(g, 1), hacher(g, 2), 0.1);
  const bord = ovale(0, 0, r, r * 0.93, g, 0.02, 0, 36);
  ombreContact(ctx, bord, 0.06, 0.45);
  remplir(ctx, bord, assombrir(osier, 0.5));
  for (const [i, k] of [0.86, 0.66, 0.48, 0.3].entries()) {
    const n = Math.round(26 * k) * 2;
    const c = ovale(0, 0, r * k, r * k * 0.93, g + i, 0.01, 0, n);
    filet(ctx, c, alpha(eclaircir(osier, 0.1 - i * 0.12), 0.95), r * 0.13, true);
    ctx.beginPath();
    c.forEach((p, j) => {
      if ((j + i) % 2) return;
      ctx.moveTo(p.x * (1 - 0.13 / k), p.y * (1 - 0.13 / k));
      ctx.lineTo(p.x * (1 + 0.1 / k), p.y * (1 + 0.1 / k));
    });
    ctx.strokeStyle = alpha(assombrir(osier, 0.6), 0.75);
    ctx.lineWidth = 0.011;
    ctx.stroke();
  }
  ombreInterne(ctx, bord, r * 0.35, 0.5);
  contenu?.(r * 0.78);
  filet(ctx, bord, PALETTE.encre, r * 0.24, true);
  filet(ctx, bord, eclaircir(osier, 0.18), r * 0.15, true);
  ctx.save();
  ctx.setLineDash([0.02, 0.022]);
  filet(ctx, bord, alpha(assombrir(osier, 0.55), 0.7), r * 0.13, true);
  ctx.restore();
  const anse = courbe(v([-r * 0.98, 0.01], [-r * 0.4, -0.045], [r * 0.4, -0.045], [r * 0.98, 0.01]), 6);
  filet(ctx, anse, PALETTE.encre, 0.058);
  filet(ctx, anse, osier, 0.036);
  filet(ctx, anse, alpha(eclaircir(osier, 0.6), 0.8), 0.01);
}

function brouette(p: Pinceau): void {
  const { ctx, g } = p;
  const bois = '#9c6e40';
  // La roue, vue par la tranche, entre les deux brancards.
  const roue = rectangleArrondi(0.72, 0, 0.38, 0.09, 0.04);
  ombreContact(ctx, roue, 0.05, 0.5);
  remplir(ctx, roue, assombrir(bois, 0.25));
  bomber(ctx, roue, 0.5);
  if (p.fer) for (const s of [-1, 1]) filet(ctx, v([0.55, s * 0.034], [0.89, s * 0.034]), '#5d5d67', 0.016);
  contourEncre(ctx, roue, { ep: 0.028, graine: g });
  perche(ctx, v([0.72, -0.17], [0.72, 0.17]), 0.034, p.fer ? '#6a6a74' : bois);
  for (const s of [-1, 1]) perche(ctx, courbe(v([-0.86, s * 0.3], [-0.45, s * 0.27], [0.76, s * 0.14]), 5), 0.055, eclaircir(bois, 0.1));
  const fond = v([-0.4, -0.27], [0.44, -0.23], [0.44, 0.23], [-0.4, 0.27]);
  ombreContact(ctx, fond, 0.06, 0.45);
  plateau(ctx, 0.02, 0, 0.86, 0.5, 4, bois, { graine: g, usure: 0.7 });
  ombreInterne(ctx, fond, 0.12, 0.5);
  latte(ctx, 0.44, 0, 0.52, 0.06, eclaircir(bois, 0.15), { angle: Math.PI / 2, graine: g + 1, ep: 0.026, relief: 1 });
  for (const s of [-1, 1]) latte(ctx, 0.02, s * 0.26, 0.88, 0.06, eclaircir(bois, 0.18), { angle: s * -0.03, graine: g + 2 + s, ep: 0.026, relief: 1 });
}

export interface OptionsOutil {
  matiere?: MatiereOutil;
  /** Dressé contre un mur : le manche paraît plus court et l'ombre plus longue. Pied vers -x. */
  appuye?: boolean;
}

/** Un outil couché selon x, centré sur (0, 0). */
export function creerOutil(type: OutilDessine, graine: number, o: OptionsOutil = {}): ObjetScene[] {
  const f = OUTILS[type];
  const k = o.appuye && !f.haut ? 0.6 : 1;
  const p = (ctx: Ctx): Pinceau => ({ ctx, g: graine, fer: o.matiere === 'fer', manche: varierDe(o.matiere === 'fer' ? '#a9794a' : '#bd9160', hacher(graine, 7), hacher(graine, 8), 0.12) });
  const m = Math.max(f.l, f.h) / 2 + 0.25;
  return [objet('exterieurBas', (ctx) => {
    ctx.save();
    ctx.scale(k, 1);
    f.dessiner(p(ctx));
    ctx.restore();
  }, {
    emprise: m, graine,
    ombre(ctx, env) {
      if (f.haut) return ombreVolume(ctx, ovale(0, 0, f.l * 0.42, f.h * 0.42), f.haut, env);
      if (!o.appuye) return;
      const h = f.l * 0.8;
      const { dx, dy } = env.ombre;
      tracer(ctx, [{ x: -f.l * 0.27, y: -0.03 }, { x: f.l * 0.27 + dx * h, y: -0.03 + dy * h }, { x: f.l * 0.27 + dx * h, y: 0.03 + dy * h }, { x: -f.l * 0.27, y: 0.03 }]);
      ctx.fill();
    },
  })];
}

// ───────────── Le bagage ─────────────

/** Le baluchon du départ : toile nouée au bout d'un bâton. `plein` 0..1. */
export function creerBaluchon(graine: number, plein = 1): ObjetScene[] {
  const r = 0.2 + 0.1 * plein;
  const toile = varierDe('#a8564a', hacher(graine, 1), hacher(graine, 2), 0.08);
  const corps = ovale(0, 0, r * 1.06, r * 0.94, graine, 0.07);
  return [objet('exterieurBas', (ctx) => {
    ombreContact(ctx, corps, 0.09, 0.5);
    perche(ctx, v([-0.75, 0.24], [-0.1, 0.03], [0.44, -0.14]), 0.042, '#9b7448');
    remplir(ctx, corps, toile);
    ctx.save();
    tracer(ctx, corps);
    ctx.clip();
    // Carreaux passés, une pièce cousue, des plis qui courent vers le nœud.
    for (let i = -4; i <= 4; i++) {
      filet(ctx, v([i * 0.1 - 0.04, -0.5], [i * 0.1 + 0.04, 0.5]), alpha('#e9cfa2', 0.36), 0.026);
      filet(ctx, v([-0.5, i * 0.1 + 0.04], [0.5, i * 0.1 - 0.04]), alpha('#5c2a2c', 0.3), 0.026);
    }
    const piece = rectangle(r * 0.45, r * 0.42, 0.12, 0.11, 0.3);
    remplir(ctx, piece, '#6f86a0');
    ctx.setLineDash([0.018, 0.014]);
    filet(ctx, piece, '#f1e6cc', 0.01, true);
    ctx.setLineDash([]);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + hacher(graine, i, 3) * 0.3;
      polyligneEncre(ctx, v([Math.cos(a) * 0.07, Math.sin(a) * 0.06], [Math.cos(a + 0.1) * r * 0.5, Math.sin(a + 0.1) * r * 0.45], [Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.78]), { ep: 0.016, graine: i, couleur: alpha(PALETTE.encre, 0.55), effile: true });
    }
    ctx.restore();
    voilePeint(ctx, corps, { graine, force: 0.25, taille: 0.8 });
    bomber(ctx, corps, 0.65);
    contourEncre(ctx, corps, { ep: 0.034, graine });
    // Les quatre cornes de la toile, nouées sur le bâton.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.5 + hacher(graine, i, 4) * 0.4;
      const f = v([Math.cos(a - 0.6) * 0.04, Math.sin(a - 0.6) * 0.04], [Math.cos(a - 0.25) * 0.15, Math.sin(a - 0.25) * 0.14], [Math.cos(a) * 0.19, Math.sin(a) * 0.18], [Math.cos(a + 0.3) * 0.12, Math.sin(a + 0.3) * 0.11], [Math.cos(a + 0.7) * 0.04, Math.sin(a + 0.7) * 0.04]);
      ombreContact(ctx, f, 0.03, 0.45);
      remplir(ctx, f, i % 2 ? eclaircir(toile, 0.14) : assombrir(toile, 0.06));
      contourEncre(ctx, f, { ep: 0.02, graine: graine + i });
    }
    const noeud = ovale(0, 0, 0.06, 0.05, graine, 0.1);
    remplir(ctx, noeud, eclaircir(toile, 0.22));
    contourEncre(ctx, noeud, { ep: 0.022, graine });
    perche(ctx, v([0.1, -0.035], [0.44, -0.14]), 0.042, '#9b7448');
  }, { emprise: 1, graine, ombre: (ctx, env) => ombreVolume(ctx, corps, 0.3, env) })];
}

const GRAINES = { ble: '#e2b85a', legumes: '#8fae5a', lin: '#8a5a3a' } as const;
export type SorteGraines = keyof typeof GRAINES;
/** Sac de graines ouvert (on voit ce qu'on va semer), ou noué. */
export function creerSacGraines(sorte: SorteGraines, graine: number, ouvert = true): ObjetScene[] {
  return [objet('exterieurBas', (ctx) => {
    sac(ctx, 0, 0, 0.24, 0.2, graine, ouvert ? GRAINES[sorte] : undefined);
    if (ouvert) {
      const c = GRAINES[sorte];
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = hacher(graine, i, 21) * 1.4 + 0.2;
        const d = 0.27 + 0.13 * hacher(graine, i, 22);
        ctx.moveTo(Math.cos(a) * d + 0.013, Math.sin(a) * d);
        ctx.ellipse(Math.cos(a) * d, Math.sin(a) * d, 0.013, 0.008, a * 4, 0, 7);
      }
      ctx.fillStyle = eclaircir(c, 0.25);
      ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
      ctx.lineWidth = 0.012;
      ctx.stroke();
      ctx.fill();
    }
  }, { emprise: 0.6, graine, ombre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.2, 0.18), 0.32, env) })];
}

/** Lettre du seigneur : pliée et scellée, ou dépliée. */
export function creerLettre(graine: number, ouverte = false): ObjetScene[] {
  const [l, h] = ouverte ? [0.3, 0.38] : [0.32, 0.21];
  const f = rectangle(0, 0, l, h);
  const papier = '#f3e6c6';
  const cire = '#b02a26';
  return [objet('exterieurBas', (ctx) => {
    ombreContact(ctx, f, 0.05, 0.5);
    remplir(ctx, f, papier);
    voilePeint(ctx, f, { graine, force: 0.25, taille: 0.6, sombre: '#b08a4a' });
    const sceau = (x: number, y: number, r: number): void => {
      const c = ovale(x, y, r, r * 0.95, graine, 0.14, 0, 18);
      ombreContact(ctx, c, 0.018, 0.5);
      remplir(ctx, c, cire);
      bomber(ctx, c, 0.6);
      contourEncre(ctx, c, { ep: 0.013, graine });
      const creux = ovale(x, y, r * 0.66, r * 0.64, graine, 0.03);
      filet(ctx, creux, alpha(assombrir(cire, 0.45), 0.9), 0.008, true);
      // Une tour, les armes du seigneur.
      const q = r * 0.34;
      filet(ctx, v([x - q, y + q], [x - q, y - q], [x - q * 0.4, y - q], [x - q * 0.4, y - q * 0.5], [x + q * 0.4, y - q * 0.5], [x + q * 0.4, y - q], [x + q, y - q], [x + q, y + q], [x - q, y + q]), alpha('#f0a08c', 0.95), 0.008);
    };
    if (ouverte) {
      const lettrine = rectangle(-l * 0.33, -h * 0.33, 0.055, 0.06);
      remplir(ctx, lettrine, '#3f6f9e');
      contourEncre(ctx, lettrine, { ep: 0.009, graine });
      filet(ctx, v([-l * 0.33 - 0.01, -h * 0.33 + 0.02], [-l * 0.33, -h * 0.33 - 0.02], [-l * 0.33 + 0.012, -h * 0.33 + 0.02]), PALETTE.or, 0.009);
      for (let i = 0; i < 8; i++) {
        const y = -h * 0.36 + i * h * 0.083;
        const x0 = i < 2 ? -l * 0.2 : -l * 0.42;
        const x1 = i === 7 ? l * 0.05 : l * (0.36 + 0.06 * hacher(graine, i));
        filet(ctx, Array.from({ length: 12 }, (_, k) => ({ x: x0 + ((x1 - x0) * k) / 11, y: y + (hacher(graine, i, k) - 0.5) * 0.009 })), alpha('#4a3426', 0.8), 0.0075);
      }
      filet(ctx, v([-l / 2, 0], [l / 2, 0.003]), alpha('#a98a55', 0.5), 0.008);
      sceau(l * 0.2, h * 0.36, 0.042);
    } else {
      // Rabats de la lettre pliée, ruban, puis la cire.
      for (const s of [-1, 1]) polyligneEncre(ctx, v([(s * l) / 2, -h / 2], [0.0, h * 0.06]), { ep: 0.012, graine, couleur: alpha(PALETTE.encre, 0.7) });
      remplir(ctx, v([-l / 2, h / 2], [l / 2, h / 2], [0, h * 0.06]), alpha('#c9a96a', 0.2));
      for (const s of [-1, 1]) polyligneEncre(ctx, v([(s * l) / 2, h / 2], [0, h * 0.06]), { ep: 0.008, graine, couleur: alpha(PALETTE.encre, 0.4) });
      filet(ctx, v([-l / 2, h * 0.05], [l / 2, h * 0.08]), PALETTE.encre, 0.032);
      filet(ctx, v([-l / 2, h * 0.05], [l / 2, h * 0.08]), melanger(cire, '#6d1c22', 0.35), 0.022);
      for (const s of [-1, 1]) {
        const q = v([s * 0.012, 0.04], [s * 0.05, 0.11], [s * 0.03, 0.115], [s * 0.024, 0.13], [0, 0.05]);
        remplir(ctx, q, melanger(cire, '#6d1c22', 0.25));
        contourEncre(ctx, q, { ep: 0.008, graine });
      }
      sceau(0, h * 0.065, 0.052);
    }
    biseau(ctx, f, 0.012, 0.6);
    contourEncre(ctx, f, { ep: 0.018, graine });
  }, { emprise: 0.4, graine, neige: { force: 0.4 }, ombre: (ctx, env) => ombreVolume(ctx, f, 0.03, env) })];
}
