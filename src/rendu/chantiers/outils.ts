import { hacher } from '../alea';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, echelleCtx, remplir, tracer } from '../encre';
import { type OptionsNeige, enneiger } from '../exterieur/neige';
import { boite, courbe, ovale, rectangle } from '../formes';
import { filet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ombreContact, ombreSuspendue, ombreVolume, versLumiere } from '../volume';

/** Briques communes aux chantiers, aux champs, au bois coupé et au campement. */

export type Ctx = CanvasRenderingContext2D;
export type Point = readonly [x: number, y: number];
export const v = (...pts: Point[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
export const borner = (x: number): number => Math.max(0, Math.min(1, x));
/** Part 0..1 du morceau [a, b] d'un avancement. */
export const part = (a: number, b: number, x: number): number => borner((x - a) / (b - a));
export const entre = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Sciage frais, encore blond : il distingue l'ouvrage neuf du vieux bois. */
export const BOIS_NEUF = '#d6ac6c';
export const BOIS_COUPE = '#e8c88e';
export const CORDE = '#cbb07a';

export interface OptionsObjet {
  /** Demi-emprise peinte (m), autour de l'origine ; ou une vraie boîte. */
  emprise: number | { x0: number; y0: number; x1: number; y1: number };
  graine: number;
  /** Contours posés au sol : ombre de contact. */
  pieds?: readonly (readonly Vec[])[];
  ombre?: (ctx: Ctx, env: Env) => void;
  lumieres?: (env: Env) => Lumiere[];
  /** Réglages de la neige ; `false` : l'objet s'en charge lui-même. */
  neige?: Partial<Omit<OptionsNeige, 'boite' | 'graine'>> | false;
}

/** Objet complet, qui prend la neige comme tout le mobilier du jeu. */
export function objet(couche: Couche, dessiner: (ctx: Ctx, env: Env) => void, o: OptionsObjet): ObjetScene {
  const res: ObjetScene = {
    couche,
    dessiner(ctx, env) {
      for (const p of o.pieds ?? []) ombreContact(ctx, p, 0.14, 0.4);
      dessiner(ctx, env);
    },
  };
  if (o.ombre) res.dessinerOmbre = o.ombre;
  if (o.lumieres) res.lumieres = o.lumieres;
  if (o.neige === false) return res;
  const e = o.emprise;
  return enneiger(res, { boite: typeof e === 'number' ? { x0: -e, y0: -e, x1: e, y1: e } : e, graine: o.graine, ...o.neige });
}

/** Perche ronde (échafaudage, cordeau, branche écorcée) : trois traits, sans texture. Bon marché. */
export function perche(ctx: Ctx, pts: readonly Vec[], ep: number, teinte: string): void {
  const L = versLumiere(ctx);
  filet(ctx, pts, PALETTE.encre, ep + 0.032);
  filet(ctx, pts, assombrir(teinte, 0.14), ep);
  filet(ctx, pts.map((p) => ({ x: p.x + L.x * ep * 0.18, y: p.y + L.y * ep * 0.18 })), eclaircir(teinte, 0.32), ep * 0.36);
}

/** Tête de piquet ou de poteau rond. */
export function bout(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const f = ovale(x, y, r, r, graine, 0.05, 0, 12);
  remplir(ctx, f, eclaircir(teinte, 0.35));
  contourEncre(ctx, f, { ep: Math.min(TRAIT.fin, r * 0.5), graine });
  if (r > 0.05) filet(ctx, ovale(x, y, r * 0.5, r * 0.45, graine + 1, 0.06, 0, 9), alpha(assombrir(teinte, 0.4), 0.8), 0.01, true);
}

/** Ligature de corde autour d'un croisement. */
export function ligature(ctx: Ctx, x: number, y: number, r: number): void {
  for (const s of [-1, 1]) {
    filet(ctx, v([x - r, y - r * s], [x + r, y + r * s]), PALETTE.encre, 0.045);
    filet(ctx, v([x - r, y - r * s], [x + r, y + r * s]), CORDE, 0.024);
  }
}

/** Tranche de bois : cernes, fente, aubier clair. `coeur` : couleur du bois de cœur. */
export function tranche(ctx: Ctx, x: number, y: number, r: number, ecorce: string, coeur: string, graine: number, vieux = 0): void {
  const bord = ovale(x, y, r, r * 0.96, graine, 0.05, 0, 22);
  remplir(ctx, bord, ecorce);
  const dedans = bord.map((p) => ({ x: x + (p.x - x) * 0.84, y: y + (p.y - y) * 0.84 }));
  const c = vieux ? varierDe(coeur, 0.2, 0.3, 0.1) : coeur;
  remplir(ctx, dedans, c);
  for (const k of [0.66, 0.46, 0.26, 0.1]) filet(ctx, ovale(x + r * 0.04, y, r * k, r * k * 0.94, graine + k * 10, 0.1, 0, 16), alpha(assombrir(coeur, 0.5), 0.6), Math.max(0.008, r * 0.035), true);
  const n = 3 + Math.round(3 * vieux);
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 61) * 6.283;
    const d = r * (0.45 + 0.35 * hacher(graine, i, 62));
    filet(ctx, v([x, y], [x + Math.cos(a) * d * 0.55, y + Math.sin(a + 0.1) * d * 0.55], [x + Math.cos(a) * d, y + Math.sin(a) * d]), alpha(PALETTE.encre, 0.45 + 0.35 * vieux), 0.012 + 0.014 * vieux);
  }
  const L = versLumiere(ctx);
  ctx.save();
  tracer(ctx, dedans);
  ctx.clip();
  const g = ctx.createLinearGradient(x + L.x * r, y + L.y * r, x - L.x * r, y - L.y * r);
  g.addColorStop(0, alpha(PALETTE.jour, 0.3));
  g.addColorStop(0.5, alpha(PALETTE.jour, 0));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.3));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  contourEncre(ctx, bord, { ep: Math.min(TRAIT.moyen, r * 0.16), graine });
}

/** Copeaux et éclats de bois frais, épars dans un rond. */
export function copeaux(ctx: Ctx, x: number, y: number, r: number, nb: number, graine: number, teinte = BOIS_COUPE): void {
  if (echelleCtx(ctx) < 16) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const passe of [0, 1]) {
    ctx.beginPath();
    for (let i = 0; i < nb; i++) {
      const a = hacher(graine, i, 71) * 6.283;
      const d = r * Math.sqrt(hacher(graine, i, 72));
      const t = 0.03 + 0.05 * hacher(graine, i, 73);
      ajouter(ctx, rectangle(x + Math.cos(a) * d, y + Math.sin(a) * d, t * 1.6, t * 0.7, a * 3));
    }
    if (passe) {
      ctx.fillStyle = teinte;
      ctx.fill();
    } else {
      ctx.strokeStyle = alpha(PALETTE.encre, 0.75);
      ctx.lineWidth = 0.03;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Brins (paille, foin, brindilles) couchés autour d'une direction. Un seul chemin par ton. */
export function brinsCouches(ctx: Ctx, points: readonly Vec[], long: number, angle: number, desordre: number, teinte: string, graine: number, ep = 0.016): void {
  const tons = [assombrir(teinte, 0.42), teinte, eclaircir(teinte, 0.38)];
  ctx.save();
  ctx.lineCap = 'round';
  tons.forEach((c, k) => {
    ctx.beginPath();
    points.forEach((p, i) => {
      if (Math.floor(hacher(graine, i, 81) * 3) !== k) return;
      const a = angle + (hacher(graine, i, 82) - 0.5) * 2 * desordre;
      const l = long * (0.6 + 0.7 * hacher(graine, i, 83));
      const c1 = (hacher(graine, i, 84) - 0.5) * l * 0.3;
      ctx.moveTo(p.x - (Math.cos(a) * l) / 2, p.y - (Math.sin(a) * l) / 2);
      ctx.quadraticCurveTo(p.x - Math.sin(a) * c1, p.y + Math.cos(a) * c1, p.x + (Math.cos(a) * l) / 2, p.y + (Math.sin(a) * l) / 2);
    });
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke();
  });
  ctx.restore();
}

/** Points stables dans un rectangle centré. */
export const semis = (nb: number, l: number, h: number, graine: number, x = 0, y = 0): Vec[] =>
  Array.from({ length: Math.max(0, Math.round(nb)) }, (_, i) => ({ x: x + (hacher(graine, i, 91) - 0.5) * l, y: y + (hacher(graine, i, 92) - 0.5) * h }));

/** Bûche ou bille couchée le long de x, avec une tranche claire visible à un bout. */
export function bille(ctx: Ctx, x: number, y: number, l: number, w: number, ecorce: string, coeur: string, graine: number, angle = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ombreContact(ctx, rectangle(0, 0, l, w), Math.min(0.1, w * 0.3), 0.45);
  rondin(ctx, 0, 0, l, w, ecorce, { graine });
  for (const s of [-1, 1]) {
    const f = ovale(s * (l / 2 - w * 0.06), 0, w * 0.17, w * 0.47, graine, 0.03, 0, 16);
    remplir(ctx, f, coeur);
    filet(ctx, ovale(s * (l / 2 - w * 0.06), 0, w * 0.09, w * 0.25, graine + 2, 0.05, 0, 12), alpha(assombrir(coeur, 0.5), 0.8), 0.01, true);
    contourEncre(ctx, f, { ep: Math.min(0.022, w * 0.12), graine });
  }
  ctx.restore();
}

/** Tas posé sur un pied quelconque : ombre pleine jusqu'à `h`. */
export const ombreDe = (formes: readonly (readonly Vec[])[], h: number) => (ctx: Ctx, env: Env): void => formes.forEach((f) => ombreVolume(ctx, f, h, env));
export const ombreHaute = (ctx: Ctx, env: Env, f: readonly Vec[], h: number): void => ombreSuspendue(ctx, f, h, env);

/** Bande mince le long d'un segment. */
export function bande(a: Vec, b: Vec, w: number): Vec[] {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [nx, ny] = [((b.y - a.y) / l) * (w / 2), (-(b.x - a.x) / l) * (w / 2)];
  return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }];
}
export const emprise = (pts: readonly Vec[], marge: number): { x0: number; y0: number; x1: number; y1: number } => {
  const b = boite(pts);
  return { x0: b.x0 - marge, y0: b.y0 - marge, x1: b.x1 + marge, y1: b.y1 + marge };
};
export const souple = (pts: readonly Vec[], n = 6): Vec[] => courbe(pts, n);

/** Dessine dans un repère déplacé et tourné. */
export function dansRepere(ctx: Ctx, x: number, y: number, angle: number, f: () => void, echelle = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (echelle !== 1) ctx.scale(echelle, echelle);
  f();
  ctx.restore();
}
