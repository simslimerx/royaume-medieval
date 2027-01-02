import { cerner, masse, pelage, symetrique, trait, yeux } from '../attelage/pinceaux';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, polygoneEncre } from '../encre';
import { aire, boite, courbe, ovale } from '../formes';
import { PALETTE, alpha, eclaircir } from '../palette';
import type { Toit } from './geometrie-toit';

/** Ce que l'on voit des petits ennuis d'une maison, d'en haut : des souris et leur grain, des éclats de vitre, la fumée qui reste, la neige qui pèse. Rien ici ne bouge. Départ : la maquette acceptée. */
type Ctx = CanvasRenderingContext2D;
export const ENNUIS = ['souris', 'vitre', 'fumee', 'neige'] as const;
export type Ennui = (typeof ENNUIS)[number];
/** Une souris grise, du même pinceau que les lapins du jeu : pelage en mèches, ventre clair, oreilles rondes, yeux noirs. Museau vers +x. */
function souris(c: Ctx, x: number, y: number, a: number, t: number, graine: number): void {
  const robe = ['#8d8177', '#9a7f66', '#7c746f'][graine % 3]!;
  const bat = Math.sin(t * 5);
  c.save(); c.translate(x, y); c.rotate(a); c.scale(0.4, 0.4); c.lineJoin = c.lineCap = 'round';
  const corps = symetrique([[-0.5, 0.03], [-0.47, 0.13], [-0.34, 0.205], [-0.14, 0.215], [0.04, 0.17], [0.13, 0.14]]);
  c.fillStyle = alpha('#1a1030', 0.32); c.beginPath(); corps.forEach((q, i) => (i ? c.lineTo(q.x + 0.05, q.y + 0.08) : c.moveTo(q.x + 0.05, q.y + 0.08))); c.fill();
  const queue = courbe([{ x: -0.46, y: 0 }, { x: -0.68, y: 0.07 * bat }, { x: -0.9, y: -0.06 * bat }, { x: -1.1, y: 0.1 * bat }], 6);
  trait(c, queue, PALETTE.encre, 0.062); trait(c, queue, '#cf9f95', 0.036);
  for (const s of [-1, 1]) { for (const [px, d] of [[-0.36, 0.2], [0.06, 0.16]] as const) { const q = ovale(px + 0.05 * bat * s, s * (d + 0.02), 0.07, 0.035, 1, 0, 0, 14); cerner(c, [q], 0.014); c.fillStyle = '#dcb0a6'; c.beginPath(); q.forEach((m, i) => (i ? c.lineTo(m.x, m.y) : c.moveTo(m.x, m.y))); c.fill(); } }
  pelage(c, corps, robe, graine, { ep: 0.018, meches: 46, long: 0.07 });
  for (const s of [-1, 1]) masse(c, -0.28, s * 0.1, 0.15, 0.085, s * 0.12, eclaircir(robe, 0.08), graine + s, '#3a2e28');
  const tete = symetrique([[0.06, 0.1], [0.14, 0.135], [0.25, 0.125], [0.36, 0.08], [0.44, 0.04], [0.475, 0.012]]);
  for (const s of [-1, 1]) { const o = ovale(0.12, s * 0.135, 0.088, 0.082, graine, 0.02, 0, 20); cerner(c, [o], 0.016); pelage(c, o, robe, graine + 4, { meches: 0 }); polygoneEncre(c, ovale(0.125, s * 0.137, 0.052, 0.048, 2, 0, 0, 16), '#dba99e', { ep: TRAIT.detail }); }
  pelage(c, tete, eclaircir(robe, 0.06), graine + 7, { ep: 0.018, meches: 22, long: 0.045 });
  yeux(c, 0.27, 0.075, 0.021);
  c.fillStyle = '#c97f7a'; c.beginPath(); c.arc(0.47, 0, 0.022, 0, 7); c.fill();
  for (const s of [-1, 1]) for (const b of [0.5, 0.9]) trait(c, [{ x: 0.42, y: s * 0.035 }, { x: 0.45 + 0.04 * Math.cos(b * 3), y: s * (0.11 + b * 0.07) }], alpha('#f4ece0', 0.9), 0.009);
  c.restore();
}
const blob = (c: Ctx, x: number, y: number, r: number, t: string, a: number): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(t, a)); g.addColorStop(1, alpha(t, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
/** Par terre, dans une pièce : des souris dans le grain. */
export function peindreSouris(c: Ctx, contour: readonly Vec[], graine: number): void {
  const b = boite(contour);
  const [x, y] = [b.x0 + 0.9, b.y1 - 0.95];
  c.save(); c.beginPath(); ajouter(c, contour); c.clip();
  for (let i = 0; i < 26; i++) polygoneEncre(c, ovale(x + 0.5 * Math.sin(i * 7.3), y + 0.35 * Math.cos(i * 4.1), 0.035, 0.022, i, 0, 0, 8), '#dfb75a', { ep: TRAIT.detail });
  for (const [u, v, a, k] of [[0.35, 0.05, 2.9, 0], [-0.35, 0.3, 5.3, 1], [1.05, -0.35, 3, 2]] as const) souris(c, x + u, y + v, a, k * 1.3, (graine % 7) + k);
  c.restore();
}
/** Sous la fenêtre cassée : des éclats, et l'eau qui entre. `p` : le milieu de la fenêtre ; `n` : vers le dehors. */
export function peindreEclats(c: Ctx, p: Vec, n: Vec): void {
  const t = { x: -n.y, y: n.x };
  const la = (u: number, v: number): Vec => ({ x: p.x + t.x * u - n.x * v, y: p.y + t.y * u - n.y * v });
  for (let i = 0; i < 4; i++) { const q = la(Math.sin(i * 3) * 0.3, 0.35 + i * 0.16); blob(c, q.x, q.y, 0.5, '#3f6f8c', 0.35); }
  for (let i = 0; i < 11; i++) { const q = la(Math.sin(i * 5.1) * 0.55, 0.32 + ((i * 0.37) % 1) * 0.75); const a = i * 1.3; polygoneEncre(c, [0, 2.3, 4.1].map((b) => ({ x: q.x + Math.cos(a + b) * 0.08, y: q.y + Math.sin(a + b) * 0.08 })), '#cfe6ee', { ep: TRAIT.detail, graine: i }); }
}
/** La fumée qui reste en bas, par-dessus les meubles : on voit encore la pièce. */
export function peindreFumee(c: Ctx, contour: readonly Vec[], graine: number): void {
  const b = boite(contour);
  c.save(); c.beginPath(); ajouter(c, contour); c.clip();
  const n = Math.round(1.1 * Math.abs(aire(contour)));
  for (let i = 0; i < n; i++) blob(c, b.x0 + hacher(graine, i, 1) * (b.x1 - b.x0), b.y0 + hacher(graine, i, 2) * (b.y1 - b.y0), 0.6 + 0.8 * hacher(graine, i, 3), i % 2 ? '#a5a19b' : '#77726c', 0.42);
  c.restore();
}
/** Une neige si épaisse qu'on ne voit plus la couverture : chaque pan à sa lumière, les arêtes à peine devinées, un bourrelet bleu au bord. */
export function peindreManteau(c: Ctx, toit: Toit, graine: number): void {
  c.save();
  c.lineJoin = 'round';
  for (const [teinte, ep] of [['#7183ab', 0.34], ['#eaf0fa', 0.27]] as const) { c.strokeStyle = teinte; c.lineWidth = ep; for (const e of toit.emprises) { c.beginPath(); ajouter(c, e); c.stroke(); } }
  for (const p of toit.pans) {
    // La lumière vient du haut à gauche.
    const jour = -(Math.cos(p.angle) + Math.sin(p.angle)) * Math.SQRT1_2;
    c.fillStyle = jour > 0.5 ? '#fafcff' : jour > -0.1 ? '#eef3fc' : jour > -0.6 ? '#d3def3' : '#c3d0ea';
    c.beginPath(); for (const v of p.visibles) ajouter(c, v); c.fill();
  }
  const b = boite(toit.emprises.flat());
  c.beginPath(); for (const e of toit.emprises) ajouter(c, e); c.clip();
  const n = Math.round(1.6 * (b.x1 - b.x0) * (b.y1 - b.y0));
  for (let i = 0; i < n; i++) blob(c, b.x0 + hacher(graine, i, 11) * (b.x1 - b.x0), b.y0 + hacher(graine, i, 12) * (b.y1 - b.y0), 0.35 + 0.5 * hacher(graine, i, 13), i % 3 ? '#ffffff' : '#a8badf', i % 3 ? 0.4 : 0.26);
  c.restore();
}
