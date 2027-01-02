import type { Env, Vec } from '../contrat';
import type { FormeBalcon } from '../../modele/balustrade';
import type { ModeleBalustrade } from '../../modele/plan';
import { contourEncre, ligneEncre, polygoneEncre, remplir, TRAIT } from '../encre';
import { neigeSur, surCalque } from '../exterieur/neige';
import { boite, polygoneRegulier, rectangle } from '../formes';
import { PALETTE } from '../palette';
import { planches } from '../textures';
import { biseau, bomber, ombreVolume } from '../volume';
import { dessinerPoteau } from './murs';
import { dessinerSol } from './sols';

type Ctx = CanvasRenderingContext2D;

/** Une ombre portée par-dessus ce qui est déjà peint, d'un seul voile. Repère et soleil sont ceux de `env` : l'appelant a déjà tourné les deux. */
export function ombrer(c: Ctx, poly: readonly Vec[], hauteur: number, env: Env): void {
  const b = boite(poly);
  const d = hauteur * Math.hypot(env.ombre.dx, env.ombre.dy) + 0.2;
  c.save();
  c.globalAlpha *= 0.45 * Math.min(1, 0.35 + env.ombre.force);
  surCalque(c, { x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d }, (k) => { k.fillStyle = (env.climat?.neige ?? 0) > 0.3 ? '#4a5a96' : '#1a1030'; ombreVolume(k, poly, hauteur, env); });
  c.restore();
}

/** Un rond vu d'en haut : un fuseau tourné, un balustre, une pomme. */
function rond(c: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const p = polygoneRegulier(x, y, r, 14);
  polygoneEncre(c, p, teinte, { ep: TRAIT.detail, graine });
  bomber(c, p, 0.5);
}
/** À chaque `pas` mètres, bien répartis d'un bout à l'autre. */
function chaque(l: number, pas: number, f: (x: number, i: number) => void): void { const n = Math.max(1, Math.round(l / pas)); for (let i = 0; i < n; i++) f(-l / 2 + ((i + 0.5) * l) / n, i); }
const RICHES: Readonly<Record<ModeleBalustrade, (c: Ctx, l: number, graine: number) => void>> = {
  // Des fuseaux tournés qui débordent, une main courante large à filet, et une pomme de temps en temps.
  sculpte(c, l, graine) {
    chaque(l, 0.3, (x, i) => { rond(c, x, -0.11, 0.075, PALETTE.boisDore, graine + i); rond(c, x, 0.11, 0.075, PALETTE.boisDore, graine + i + 50); });
    const r = rectangle(0, 0, l, 0.19);
    planches(c, r, { angle: 0, teinte: PALETTE.boisDore, largeur: 0.2, longueur: 3, graine });
    biseau(c, r, 0.055, 1);
    contourEncre(c, r, { ep: TRAIT.moyen, graine });
    for (const y of [-0.045, 0.045]) ligneEncre(c, { x: -l / 2 + 0.05, y }, { x: l / 2 - 0.05, y }, { ep: TRAIT.detail, graine });
    chaque(l, 1.3, (x, i) => rond(c, x, 0, 0.085, PALETTE.boisClair, graine + i));
  },
  // Des balustres ronds, et une tablette de pierre taillée.
  pierre(c, l, graine) {
    chaque(l, 0.34, (x, i) => { rond(c, x, -0.14, 0.095, PALETTE.pierre, graine + i); rond(c, x, 0.14, 0.095, PALETTE.pierre, graine + i + 50); });
    const r = rectangle(0, 0, l, 0.27);
    remplir(c, r, PALETTE.pierreClaire);
    biseau(c, r, 0.06, 0.9);
    contourEncre(c, r, { ep: TRAIT.moyen, graine });
    const n = Math.max(1, Math.round(l / 0.85));
    for (let i = 1; i < n; i++) ligneEncre(c, { x: -l / 2 + (i * l) / n, y: -0.13 }, { x: -l / 2 + (i * l) / n, y: 0.13 }, { ep: TRAIT.detail, graine: graine + i });
  },
  // Une lisse mince, des barreaux, et des volutes forgées de part et d'autre.
  fer(c, l, graine) {
    c.save();
    c.strokeStyle = PALETTE.fer;
    c.lineWidth = 0.04;
    chaque(l, 0.44, (x) => { for (const s of [-1, 1]) { c.beginPath(); c.arc(x - 0.08, s * 0.09, 0.065, 0, Math.PI * 1.5); c.stroke(); c.beginPath(); c.arc(x + 0.08, s * 0.09, 0.065, Math.PI * 1.5, Math.PI * 3); c.stroke(); } });
    c.restore();
    const r = rectangle(0, 0, l, 0.075);
    remplir(c, r, PALETTE.fer);
    biseau(c, r, 0.025, 1);
    contourEncre(c, r, { ep: TRAIT.fin, graine });
    chaque(l, 0.44, (x, i) => rond(c, x, 0, 0.055, '#74727d', graine + i));
  },
};
/** Un bout de balustrade, vu d'en haut : ce qui la porte, et une main courante par-dessus. */
export function dessinerBalustrade(c: Ctx, env: Env, a: Vec, b: Vec, graine: number, modele: ModeleBalustrade | 'simple'): void {
  const [l, angle] = [Math.hypot(b.x - a.x, b.y - a.y), Math.atan2(b.y - a.y, b.x - a.x)];
  if (l < 0.3) return;
  ombrer(c, rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, l, 0.1, angle), 0.7, env);
  c.save();
  c.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  c.rotate(angle);
  if (modele !== 'simple') { RICHES[modele](c, l, graine); c.restore(); return; }
  for (let x = -l / 2 + 0.24; x < l / 2 - 0.1; x += 0.24) { const f = rectangle(x, 0, 0.085, 0.24); planches(c, f, { angle: Math.PI / 2, teinte: PALETTE.bois, largeur: 0.1, longueur: 1, graine: graine + Math.round(x * 9) }); contourEncre(c, f, { ep: TRAIT.detail, graine }); }
  const r = rectangle(0, 0, l, 0.13);
  planches(c, r, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.15, longueur: 3, graine });
  biseau(c, r, 0.04, 0.9);
  contourEncre(c, r, { ep: TRAIT.moyen, graine });
  c.restore();
}

/** Le balcon vu d'en haut : son plancher, son ombre sur le sol, la balustrade sur ses bords ouverts et la tête des poteaux qui le portent. */
export function dessinerBalcon(c: Ctx, env: Env, f: FormeBalcon, graine: number, bords: FormeBalcon['bords'] = f.bords, modele: ModeleBalustrade | 'simple' = 'simple'): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  for (const p of f.planchers) ombrer(c, p.contour, 2.4, env);
  f.planchers.forEach((p, i) => {
    dessinerSol(c, { contour: [...p.contour], sol: p.sol }, p.contour, graine + i, env);
    // Le vent et les pas la balaient : elle laisse voir les planches.
    neigeSur(c, [p.contour], (env.climat?.neige ?? 0) * 0.62, env.nuit, { graine: graine + i });
    contourEncre(c, p.contour, { ep: TRAIT.moyen, graine: 5 + i });
  });
  bords.forEach(([a, b], i) => dessinerBalustrade(c, env, a, b, graine + i * 5, modele));
  for (const p of f.poteaux) dessinerPoteau(c, p, 0, 0.3, PALETTE.bois, Math.round(p.x * 7 + p.y));
  c.restore();
}
/** Vu d'en bas : dessous, on marche à l'ombre. */
export function ombreSousBalcon(c: Ctx, f: FormeBalcon): void {
  c.save();
  c.globalAlpha *= 0.42;
  c.fillStyle = PALETTE.ombre;
  c.beginPath();
  for (const { contour } of f.planchers) { contour.forEach((p, i) => (i ? c.lineTo(p.x + 0.12, p.y + 0.16) : c.moveTo(p.x + 0.12, p.y + 0.16))); c.closePath(); }
  c.fill();
  c.restore();
}
