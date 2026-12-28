import type { Climat } from '../../carte/contrat';
import { hacher } from '../alea';
import { type Charpente, peindreMembres, placerMembres } from '../attelage/membres';
import { type Ctx, TOUR as T, cerner, effile, oreilles, pelage, pois, porter, symetrique, trait, v, yeux } from '../attelage/pinceaux';
import type { Env, ObjetScene, Vec } from '../contrat';
import { ajouter, tracer } from '../encre';
import { boite, courbe, ovale } from '../formes';
import { pattes } from '../nature/animaux';
import { type PoseAnimal, POSE_REPOS } from '../nature/deplacement';
import { dans } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ombreSuspendue, ombreVolume, placer, versLumiere } from '../volume';

/**
 * Les troupeaux, vus du dessus, à leur vraie taille : moutons laineux et tondus, chèvres, cochons, vaches, et leurs petits. Ce sont, trait pour trait,
 * ceux de la planche que le créateur a approuvée (`docs/croquis-chapitre-5/01-betes-elevage.jpg`). Même trait et même lumière que l'âne et le cerf.
 * Dessinés dans un carré d'un mètre, la tête vers la droite ; `longueur` les met à l'échelle.
 */
type Dessin = (c: Ctx, env: Env, p: PoseAnimal, g: number, ep: number, robe: string | undefined) => void;

const plein = (c: Ctx, f: readonly Vec[], t: string): void => { tracer(c, f); c.fillStyle = t; c.fill(); };
const dedansDe = (c: Ctx, f: readonly Vec[], q: () => void): void => { c.save(); tracer(c, f); c.clip(); q(); c.restore(); };
const mir = (f: readonly (readonly [number, number])[], s: number): Vec[] => f.map(([x, y]) => ({ x, y: y * s }));
/** Tache douce, sans bord : le modelé d'un muscle ou d'une joue. */
function flou(c: Ctx, x: number, y: number, rx: number, ry: number, a: number, t: string, f: number): void {
  dans(c, x, y, a, () => { c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, alpha(t, f)); g.addColorStop(0.55, alpha(t, f * 0.6)); g.addColorStop(1, alpha(t, 0)); c.fillStyle = g; c.fillRect(-rx, -rx, 2 * rx, 2 * rx); });
}
/** Taches de robe à bord franc et ondulé. */
const taches = (c: Ctx, l: readonly (readonly [number, number, number, number])[], t: string, g: number): void => l.forEach(([x, y, rx, ry], i) => plein(c, ovale(x, y, rx, ry, g + i, 0.24, i, 30), t));
/** Poil fin et serré, couché de la tête vers la croupe, de plusieurs couleurs mêlées : le vrai pelage « agouti ». */
function poils(c: Ctx, f: readonly Vec[], n: number, long: number, ep: number, teintes: readonly (readonly [string, number])[], g: number, ouvre = 1.1): void {
  const b = boite(f); const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  dedansDe(c, f, () => { c.lineCap = 'round'; teintes.forEach(([t, a], k) => { c.strokeStyle = alpha(t, a); c.lineWidth = ep; c.beginPath();
    for (let i = 0; i < n; i++) { const x = b.x0 + hacher(g, i, k * 7 + 200) * l; const y = b.y0 + hacher(g, i, k * 7 + 201) * h; const e = ((y - (b.y0 + b.y1) / 2) / h) * ouvre; const q = long * (0.6 + 0.8 * hacher(g, i, k * 7 + 202)); c.moveTo(x, y); c.quadraticCurveTo(x - q * 0.5, y + e * q * 0.25, x - q, y + e * q); } c.stroke(); }); });
}
/** Écailles de plumes en rangs, pointes vers la queue. */

// ───────────── Bœufs
const boeuf = (veau: boolean): Dessin => (c, env, p, g, ep, robe) => {
  const pie = robe !== 'fauve' && robe !== 'noire';
  const dos = varierDe(robe === 'fauve' ? '#c08a4e' : robe === 'noire' ? '#3d3436' : '#9c4f2c', hacher(g, 1), hacher(g, 2), 0.06);
  const sombre = assombrir(dos, 0.5); const creme = '#f1e7d2';
  const k = veau ? 1.12 : 1; // tête du veau plus grosse
  const q = porter(p, 0.12, veau ? 0.16 : 0.145, 0.3);
  const ch: Charpente = { avant: { x: 0.04, y: 0.075, ecart: 0.085, repos: 0.15, milieu: 0.115 }, arriere: { x: -0.3, y: 0.085, ecart: 0.09, repos: -0.42, milieu: -0.37 }, canon: veau ? 0.036 : 0.03, course: { marche: 0.13, trot: 0.13 } };
  peindreMembres(c, placerMembres(ch, p, false), ch.canon, { haut: assombrir(dos, 0.12), bas: pie ? creme : eclaircir(dos, 0.1), sabot: '#3a2f2b' }, ep);
  // Queue : fouet au bout, posée de côté.
  const qv = 0.07 * Math.sin(p.t * 1.7 + g); const queue = courbe([{ x: -0.42, y: 0 }, { x: -0.475, y: 0.02 + qv * 0.4 }, { x: -0.52, y: 0.045 + qv }], 6);
  const houppe = effile([queue[11]!, { x: -0.55, y: 0.055 + qv * 1.2 }, { x: -0.595, y: 0.05 + qv * 1.5 }], 0.03, 0.006, 4);
  cerner(c, [effile([queue[0]!, queue[6]!, queue[12]!], 0.026, 0.016), houppe], ep); plein(c, effile([queue[0]!, queue[6]!, queue[12]!], 0.026, 0.016), dos); plein(c, houppe, pie ? creme : sombre);
  for (const d of [-0.006, 0.006]) trait(c, [{ x: -0.53, y: 0.05 + qv + d }, { x: -0.59, y: 0.05 + qv * 1.5 + d }], alpha(sombre, 0.5), 0.004);
  // Bassin carré, ventre en tonneau, épaules : une bête large, pas un tube.
  const corps = symetrique(veau ? [[-0.435, 0.022], [-0.42, 0.062], [-0.375, 0.1], [-0.31, 0.112], [-0.2, 0.112], [-0.06, 0.118], [0.06, 0.108], [0.13, 0.075], [0.165, 0.03]] : [[-0.435, 0.022], [-0.422, 0.062], [-0.385, 0.1], [-0.335, 0.124], [-0.27, 0.127], [-0.15, 0.147], [-0.03, 0.15], [0.06, 0.125], [0.13, 0.085], [0.17, 0.035]]);
  const cou = effile(q.axe, 0.165, 0.092, 4);
  cerner(c, [corps, cou], ep);
  pelage(c, corps, dos, g, { flancs: pie ? undefined : eclaircir(dos, 0.4), meches: 0, force: 0.75, motif() {
    if (pie) { taches(c, [[-0.4, 0.05, 0.08, 0.06], [-0.16, -0.12, 0.1, 0.065], [-0.06, 0.13, 0.12, 0.05], [0.1, -0.08, 0.06, 0.05], [-0.3, -0.12, 0.05, 0.035]], creme, g); }
    for (const s of [-1, 1]) { flou(c, -0.14, s * 0.075, 0.15, 0.055, 0, PALETTE.jour, 0.16); flou(c, -0.235, s * 0.07, 0.035, 0.05, 0, sombre, 0.3); flou(c, -0.02, s * 0.08, 0.028, 0.07, s * 0.2, sombre, 0.28); }
  } });
  poils(c, corps, 170, 0.022, 0.0035, [[sombre, 0.3], [eclaircir(dos, 0.5), 0.35]], g);
  // Hanches saillantes, échine.
  for (const s of [-1, 1]) { flou(c, -0.3, s * 0.072, 0.05, 0.034, s * 0.3, PALETTE.jour, 0.36); trait(c, courbe(v([[-0.35, s * 0.04], [-0.285, s * 0.095], [-0.225, s * 0.1]]), 5), alpha(sombre, 0.32), 0.008); trait(c, courbe(v([[0.03, s * 0.03], [-0.005, s * 0.07], [0.005, s * 0.112]]), 5), alpha(sombre, 0.35), 0.008); }
  trait(c, courbe(v([[-0.4, 0], [-0.2, 0.002], [0.06, 0]]), 5), alpha(sombre, 0.5), 0.012); trait(c, courbe(v([[-0.38, -0.008], [-0.2, -0.007], [0.05, -0.008]]), 5), alpha(PALETTE.jour, 0.3), 0.007);
  pelage(c, cou, assombrir(dos, 0.06), g + 3, { force: 0.6, meches: 0 });
  poils(c, cou, 40, 0.02, 0.0035, [[sombre, 0.3], [eclaircir(dos, 0.5), 0.35]], g);
  for (const t of [0.35, 0.55, 0.75]) { const a = q.axe[0]!, b = q.axe[2]!; const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; trait(c, courbe([{ x: x - 0.008, y: y - 0.05 }, { x: x + 0.006, y }, { x: x - 0.008, y: y + 0.05 }], 4), alpha(sombre, 0.22), 0.006); }
  dans(c, q.x, q.y, q.angle, () => {
    oreilles(c, 0.002, 0.045, 0.085, 0.045, 1.72, dos, '#d8a68c', ep, (s) => 0.14 * Math.sin(p.t + s));
    if (!veau) { const cornes = [-1, 1].map((s) => effile(mir([[-0.012, 0.034], [-0.012, 0.085], [0.028, 0.118], [0.078, 0.112]], s), 0.03, 0.007, 5)); cerner(c, cornes, ep); cornes.forEach((f, i) => { plein(c, f, '#e9dcb9'); const s = i ? 1 : -1; trait(c, courbe(mir([[0.03, 0.115], [0.076, 0.111]], s), 4), '#5b4a3c', 0.011); trait(c, courbe(mir([[-0.016, 0.05], [-0.012, 0.082], [0.02, 0.108]], s), 4), alpha('#ffffff', 0.55), 0.006); }); }
    const crane = symetrique([[-0.045, 0.028], [-0.022, 0.05], [0.03, 0.052], [0.07, 0.04], [0.115, 0.033], [0.15, 0.036], [0.176, 0.032], [0.19, 0.014]]);
    pelage(c, crane, dos, g + 7, { ep, force: 0.55, meches: 0, motif() {
      if (pie) plein(c, symetrique([[-0.03, 0.006], [0.02, 0.02], [0.07, 0.016], [0.13, 0.022], [0.16, 0.05], [0.2, 0.04]]), creme);
      plein(c, symetrique([[0.142, 0.05], [0.17, 0.05], [0.2, 0.04]]), robe === 'noire' ? '#8a7f80' : '#dba994');
    } });
    // Toupet frisé.
    for (let i = 0; i < 13; i++) { const y = (hacher(g, i, 70) - 0.5) * 0.05; const x = -0.035 + 0.03 * hacher(g, i, 71); trait(c, courbe([{ x, y: y * 0.7 }, { x: x + 0.014, y: y + 0.005 }, { x: x + 0.024, y: y - 0.003 }], 3), [sombre, eclaircir(dos, 0.3), dos][i % 3]!, 0.0055); }
    yeux(c, 0.045, 0.047, 0.0105);
    pois(c, [{ x: 0.18, y: -0.015 }, { x: 0.18, y: 0.015 }], 0.0065, '#5a3a34');
  }, q.k * k);
};

// ───────────── Moutons
const mouton = (laine: boolean): Dessin => (c, env, p, g, ep, robe) => {
  const tete = robe === 'noire' ? '#3a322f' : robe === 'blanche' ? '#ead9bd' : '#4a3d36';
  const toison = varierDe('#efe4cc', hacher(g, 1), hacher(g, 2), 0.05); const creux = '#a68f70';
  const q = porter(p, laine ? 0.17 : 0.13, laine ? 0.11 : 0.16, 0.45);
  pattes(c, p, { attache: [0.05, 0.06], coude: [0.07, 0.12], pied: [0.13, laine ? 0.135 : 0.12] }, { attache: [-0.28, 0.07], coude: [-0.36, 0.13], pied: [-0.33, laine ? 0.17 : 0.15] }, 0.06, 0.04, tete, '#2a2220', 0.6, ep);
  if (laine) {
    // Contour en boucles : des lobes ronds le long du corps.
    const base = symetrique([[-0.43, 0.06], [-0.4, 0.13], [-0.3, 0.185], [-0.14, 0.2], [0.02, 0.19], [0.13, 0.15], [0.19, 0.08]]);
    const N = 24; const pts = Array.from({ length: N }, (_, i) => base[Math.floor((i / N) * base.length)]!);
    const boucles = pts.map((o, i) => ovale(o.x * 0.96, o.y * 0.93, 0.05 + 0.014 * hacher(g, i, 3), 0.045 + 0.012 * hacher(g, i, 4), g + i, 0.08, i, 14));
    const bout = ovale(-0.46, 0.01 * Math.sin(p.t), 0.05, 0.04, g, 0.12, 0, 14);
    cerner(c, [bout, ...boucles, base], ep); for (const f of [bout, ...boucles, base]) plein(c, f, toison);
    c.save(); c.beginPath(); for (const f of [...boucles, base]) ajouter(c, f); c.clip();
    const V = versLumiere(c);
    flou(c, -0.12 - V.x * 0.1, -V.y * 0.13, 0.42, 0.22, 0, creux, 0.55); flou(c, -0.12 + V.x * 0.1, V.y * 0.1, 0.32, 0.16, 0, '#fffaf0', 0.95);
    // Mèches frisées : de petits « c » serrés, l'ombre puis le clair.
    for (const [t, a, d, w] of [[creux, 0.75, 0, 0.0095], ['#fffdf6', 0.9, 0.007, 0.0075]] as const) { c.beginPath(); for (let i = 0; i < 190; i++) { const x = -0.45 + 0.67 * hacher(g, i, 11), y = (hacher(g, i, 12) - 0.5) * 0.44; const r = 0.013 + 0.011 * hacher(g, i, 13); const a0 = hacher(g, i, 14) * T; c.moveTo(x + V.x * d + Math.cos(a0) * r, y + V.y * d + Math.sin(a0) * r); c.arc(x + V.x * d, y + V.y * d, r, a0, a0 + 3.9); } c.strokeStyle = alpha(t, a); c.lineWidth = w; c.stroke(); }
    c.restore();
    for (const [i, f] of boucles.entries()) if (hacher(g, i, 20) < 0.75) { const o = pts[i]!; trait(c, f.filter((r) => Math.hypot(r.x, r.y) < Math.hypot(o.x, o.y) * 0.97), alpha(creux, 0.55), 0.008); }
  } else {
    // Tondu : la bête a fondu de moitié, on voit le cou, les côtes et les passes des ciseaux.
    const queue = effile(v([[-0.42, 0], [-0.47, 0.01], [-0.51, 0.02]]), 0.045, 0.03); const peau = '#ead7bd';
    const corps = symetrique([[-0.43, 0.035], [-0.4, 0.095], [-0.31, 0.12], [-0.18, 0.118], [-0.05, 0.122], [0.06, 0.112], [0.13, 0.075], [0.17, 0.03]]); const cou = effile(q.axe, 0.115, 0.08, 4);
    cerner(c, [queue, corps, cou], ep); plein(c, queue, peau);
    pelage(c, corps, peau, g, { meches: 0, force: 0.7, motif() { for (const s of [-1, 1]) { flou(c, -0.3, s * 0.07, 0.08, 0.05, 0, '#fff', 0.35); flou(c, 0.05, s * 0.065, 0.07, 0.045, 0, '#fff', 0.35); flou(c, -0.2, s * 0.08, 0.03, 0.05, 0, '#b98f72', 0.4); } } });
    for (let i = 0; i < 15; i++) { const x = -0.38 + i * 0.034; for (const s of [-1, 1]) { trait(c, courbe([{ x, y: s * 0.012 }, { x: x - 0.014, y: s * 0.06 }, { x: x - 0.004, y: s * 0.108 }].map((o) => ({ x: o.x, y: o.y * (x > 0.06 ? 0.75 : 1) })), 4), alpha('#a98564', 0.38), 0.006); } }
    trait(c, v([[-0.4, 0], [0.1, 0]]), alpha('#a07c5e', 0.45), 0.009);
    pelage(c, cou, peau, g + 1, { meches: 0, force: 0.5 });
  }
  dans(c, q.x, q.y, q.angle, () => {
    oreilles(c, -0.005, 0.04, 0.085, 0.036, 1.75, tete, robe === 'blanche' ? '#dba890' : '#8a6a5c', ep, (s) => 0.1 * Math.sin(p.t * 1.3 + s));
    const crane = symetrique([[-0.05, 0.03], [-0.02, 0.052], [0.03, 0.05], [0.08, 0.034], [0.125, 0.027], [0.15, 0.022], [0.163, 0.01]]);
    pelage(c, crane, tete, g + 7, { ep, meches: 8, long: 0.018, force: 0.6, motif() { flou(c, 0.05, -0.008, 0.08, 0.02, 0, '#fff2cc', 0.28); } });
    if (laine) for (const [x, y, r] of [[-0.045, 0, 0.042], [-0.03, -0.024, 0.026], [-0.03, 0.024, 0.026], [-0.008, 0, 0.026]] as const) { const f = ovale(x, y, r, r * 0.95, g, 0.12, 0, 14); cerner(c, [f], ep * 0.6); plein(c, f, toison); trait(c, f.slice(2, 7), alpha(creux, 0.6), 0.007); }
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(0.04, s * 0.043, 0.013, 0.009, 0, 0, 7); c.fillStyle = '#d9a441'; c.fill(); trait(c, v([[0.032, s * 0.043], [0.048, s * 0.043]]), '#1c1413', 0.0065); }
    for (const s of [-1, 1]) trait(c, v([[0.148, s * 0.012], [0.156, s * 0.005]]), '#1c1413', 0.006);
  }, q.k * 1.06);
};

// ───────────── Chèvre
const chevre: Dessin = (c, env, p, g, ep, robe) => {
  const dos = varierDe(robe === 'blanche' ? '#e9dfca' : '#a9713f', hacher(g, 1), hacher(g, 2), 0.06); const noir = robe === 'blanche' ? '#8f7a5f' : '#33261f'; const creme = '#f0e4cb';
  const q = porter(p, 0.12, 0.17, 0.35);
  pattes(c, p, { attache: [0.05, 0.05], coude: [0.07, 0.095], pied: [0.135, 0.115] }, { attache: [-0.28, 0.055], coude: [-0.355, 0.11], pied: [-0.32, 0.14] }, 0.07, 0.034, robe === 'blanche' ? creme : noir, '#241b18', 0.6, ep);
  // Queue courte, relevée.
  const queue = effile(v([[-0.4, 0], [-0.445, 0.005], [-0.48, 0.0]]), 0.045, 0.02); cerner(c, [queue], ep); plein(c, queue, noir); trait(c, v([[-0.41, -0.004], [-0.47, -0.002]]), creme, 0.008);
  const corps = symetrique([[-0.42, 0.025], [-0.395, 0.075], [-0.32, 0.098], [-0.2, 0.105], [-0.07, 0.112], [0.04, 0.092], [0.12, 0.06], [0.16, 0.025]]); const cou = effile(q.axe, 0.105, 0.07, 4);
  cerner(c, [corps, cou], ep);
  pelage(c, corps, dos, g, { flancs: creme, meches: 0, force: 0.7, motif() { for (const s of [-1, 1]) flou(c, -0.18, s * 0.08, 0.04, 0.05, 0, noir, 0.3); } });
  poils(c, corps, 110, 0.045, 0.005, [[noir, 0.4], [eclaircir(dos, 0.55), 0.55]], g);
  for (const s of [-1, 1]) { flou(c, -0.3, s * 0.055, 0.075, 0.038, s * 0.2, PALETTE.jour, 0.4); flou(c, 0.03, s * 0.05, 0.06, 0.032, s * 0.3, PALETTE.jour, 0.4); trait(c, courbe(v([[-0.35, s * 0.03], [-0.235, s * 0.062], [-0.225, s * 0.095]]), 5), alpha(noir, 0.45), 0.008); trait(c, courbe(v([[0.07, s * 0.02], [-0.03, s * 0.05], [-0.01, s * 0.088]]), 5), alpha(noir, 0.45), 0.008); }
  pelage(c, cou, dos, g + 3, { force: 0.6, meches: 0 }); poils(c, cou, 40, 0.045, 0.005, [[noir, 0.4], [eclaircir(dos, 0.55), 0.55]], g);
  trait(c, courbe([{ x: -0.38, y: 0 }, { x: -0.1, y: 0 }, ...q.axe], 5), alpha(noir, 0.75), 0.02);
  dans(c, q.x, q.y, q.angle, () => {
    oreilles(c, 0.0, 0.038, 0.1, 0.036, 1.55, eclaircir(dos, 0.05), '#d9a890', ep, (s) => 0.12 * Math.sin(p.t + s * 2));
    // Barbiche : elle dépasse sous le menton.
    const barbe = v([[0.13, -0.017], [0.18, -0.01], [0.192, 0.002], [0.18, 0.011], [0.13, 0.017]]); cerner(c, [barbe], ep * 0.7); plein(c, barbe, robe === 'blanche' ? '#d9c8a8' : assombrir(dos, 0.25)); for (const y of [-0.006, 0.004]) trait(c, v([[0.15, y], [0.198, y * 0.6]]), alpha(noir, 0.45), 0.004);
    const crane = symetrique([[-0.045, 0.024], [-0.015, 0.042], [0.03, 0.043], [0.08, 0.029], [0.13, 0.024], [0.155, 0.02], [0.168, 0.009]]);
    pelage(c, crane, dos, g + 7, { ep, meches: 12, long: 0.02, motif() { for (const s of [-1, 1]) plein(c, v([[-0.02, s * 0.03], [0.05, s * 0.026], [0.13, s * 0.013], [0.13, s * 0.024], [0.04, s * 0.041]]), alpha(creme, 0.9)); } });
    // Cornes en sabre, couchées vers l'arrière, annelées.
    const cornes = [-1, 1].map((s) => effile(mir([[0.008, 0.016], [-0.05, 0.03], [-0.12, 0.072], [-0.165, 0.135], [-0.175, 0.17]], s), 0.04, 0.007, 6)); cerner(c, cornes, ep);
    cornes.forEach((f, i) => { const s = i ? 1 : -1; plein(c, f, '#7d6a55'); const ax = courbe(mir([[0.008, 0.016], [-0.05, 0.03], [-0.12, 0.072], [-0.165, 0.135]], s), 8); dedansDe(c, f, () => { trait(c, ax.map((o) => ({ x: o.x - 0.004, y: o.y - 0.004 })), alpha('#e9dcc0', 0.6), 0.009); for (let j = 1; j < 11; j++) { const o = ax[j * 2]!, n = ax[j * 2 + 1]!; const dx = n.x - o.x, dy = n.y - o.y, l = Math.hypot(dx, dy) || 1; trait(c, [{ x: o.x - (dy / l) * 0.025, y: o.y + (dx / l) * 0.025 }, { x: o.x + (dy / l) * 0.025, y: o.y - (dx / l) * 0.025 }], alpha('#2a1f1a', 0.5), 0.0045); } }); });
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(0.042, s * 0.037, 0.012, 0.0085, 0, 0, 7); c.fillStyle = '#e0b04a'; c.fill(); trait(c, v([[0.034, s * 0.037], [0.05, s * 0.037]]), '#1c1413', 0.006); }
    pois(c, v([[0.157, -0.01], [0.157, 0.01]]), 0.005, '#2a1c1a');
  }, q.k * 1.05);
};

// ───────────── Cochon
const cochon: Dessin = (c, env, p, g, ep, robe) => {
  const dos = varierDe(robe === 'noire' ? '#5b4a47' : '#e2a68c', hacher(g, 1), hacher(g, 2), 0.05); const pli = assombrir(dos, 0.45); const rose = robe === 'noire' ? '#a37a70' : '#d98a78';
  const q = porter(p, 0.2, 0.06, 0.5);
  pattes(c, p, { attache: [0.08, 0.08], coude: [0.1, 0.13], pied: [0.15, 0.142] }, { attache: [-0.3, 0.08], coude: [-0.36, 0.14], pied: [-0.335, 0.158] }, 0.05, 0.046, assombrir(dos, 0.1), '#5b4038', 0.6, ep);
  // Queue en tire-bouchon.
  const tb = Array.from({ length: 26 }, (_, i) => { const t = i / 25; return { x: -0.43 - 0.075 * t + 0.02 * Math.cos(t * 9), y: 0.024 * Math.sin(t * 9) }; }); trait(c, tb, PALETTE.encre, 0.017 + ep * 1.6); trait(c, tb, dos, 0.015);
  const corps = symetrique([[-0.445, 0.04], [-0.425, 0.105], [-0.35, 0.145], [-0.2, 0.158], [-0.05, 0.16], [0.08, 0.15], [0.17, 0.12], [0.225, 0.07]]);
  pelage(c, corps, dos, g, { ep, meches: 0, force: 0.8, motif() {
    if (robe === 'tachete') taches(c, [[-0.28, -0.08, 0.1, 0.07], [0.02, 0.1, 0.09, 0.06], [-0.08, -0.13, 0.06, 0.05], [-0.4, 0.09, 0.05, 0.05]], '#5a4643', g);
    for (const s of [-1, 1]) { flou(c, -0.31, s * 0.075, 0.1, 0.06, 0, '#fff', 0.3); flou(c, 0.08, s * 0.08, 0.09, 0.05, 0, '#fff', 0.3); flou(c, -0.18, s * 0.11, 0.05, 0.07, 0, pli, 0.2); }
    flou(c, -0.12, -0.02, 0.26, 0.035, 0, '#fff', 0.4);
  } });
  poils(c, corps, 60, 0.02, 0.0035, [[pli, 0.35], ['#fff2dc', 0.5]], g);
  for (const s of [-1, 1]) { trait(c, courbe(v([[-0.37, s * 0.05], [-0.245, s * 0.085], [-0.24, s * 0.14]]), 5), alpha(pli, 0.4), 0.008); trait(c, courbe(v([[0.13, s * 0.035], [0.0, s * 0.08], [0.02, s * 0.14]]), 5), alpha(pli, 0.4), 0.008); }
  trait(c, courbe(v([[0.16, -0.1], [0.18, 0], [0.16, 0.1]]), 5), alpha(pli, 0.4), 0.007);
  dans(c, q.x, q.y, q.angle, () => {
    const crane = symetrique([[-0.08, 0.09], [-0.03, 0.105], [0.03, 0.085], [0.09, 0.052], [0.15, 0.04], [0.195, 0.042], [0.208, 0.036]]);
    pelage(c, crane, eclaircir(dos, 0.04), g + 7, { ep, meches: 0, force: 0.6 });
    for (const x of [0.115, 0.135, 0.155]) trait(c, courbe(v([[x - 0.004, -0.032], [x + 0.004, 0], [x - 0.004, 0.032]]), 4), alpha(pli, 0.45), 0.005);
    yeux(c, 0.068, 0.056, 0.0085);
    // Grandes oreilles tombantes, vers l'avant, par-dessus les yeux.
    for (const s of [-1, 1]) { const o = courbe(mir([[-0.05, 0.045], [-0.045, 0.1], [0.005, 0.128], [0.075, 0.108], [0.045, 0.062], [0.0, 0.04], [-0.05, 0.045]], s), 5); cerner(c, [o], ep); plein(c, o, eclaircir(dos, 0.02)); dedansDe(c, o, () => flou(c, 0.03, s * 0.095, 0.06, 0.03, -s * 0.2, rose, 0.7)); trait(c, courbe(mir([[-0.03, 0.06], [0.01, 0.085], [0.06, 0.102]], s), 4), alpha(pli, 0.4), 0.006); }
    const groin = ovale(0.207, 0, 0.018, 0.042, 1, 0, 0, 18); cerner(c, [groin], ep); plein(c, groin, rose); pois(c, v([[0.211, -0.016], [0.211, 0.016]]), 0.0085, '#6b3a34');
  }, q.k);
};

export type BeteDuTroupeau = 'vache' | 'veau' | 'mouton' | 'mi_laine' | 'tondu' | 'agneau' | 'chevre' | 'chevreau' | 'cochon' | 'porcelet';
interface FicheTroupeau {
  /** Mètres, du museau à la croupe ; hauteur, et demi-largeur du corps, pour l'ombre. */
  longueur: number;
  hauteur: number;
  large: number;
  robes: readonly string[];
  dessin: Dessin;
}
/** Entre la tonte et la pleine laine : la même toison, plus mince. */
const miLaine: Dessin = (c, env, p, g, ep, robe) => { c.save(); c.scale(1, 0.8); mouton(true)(c, env, p, g, ep, robe); c.restore(); };
const VACHES = ['pie', 'fauve'] as const;
const MOUTONS = ['brune', 'blanche', 'noire'] as const;
export const FICHES_TROUPEAUX: Readonly<Record<BeteDuTroupeau, FicheTroupeau>> = {
  vache: { longueur: 2.3, hauteur: 1.25, large: 0.15, robes: VACHES, dessin: boeuf(false) },
  veau: { longueur: 1.35, hauteur: 0.8, large: 0.12, robes: VACHES, dessin: boeuf(true) },
  mouton: { longueur: 1.2, hauteur: 0.7, large: 0.21, robes: MOUTONS, dessin: mouton(true) },
  mi_laine: { longueur: 1.2, hauteur: 0.68, large: 0.17, robes: MOUTONS, dessin: miLaine },
  tondu: { longueur: 1.2, hauteur: 0.65, large: 0.13, robes: MOUTONS, dessin: mouton(false) },
  agneau: { longueur: 0.7, hauteur: 0.4, large: 0.19, robes: MOUTONS, dessin: mouton(true) },
  chevre: { longueur: 1.25, hauteur: 0.7, large: 0.11, robes: ['brune', 'blanche'], dessin: chevre },
  chevreau: { longueur: 0.72, hauteur: 0.42, large: 0.11, robes: ['brune', 'blanche'], dessin: chevre },
  cochon: { longueur: 1.4, hauteur: 0.7, large: 0.16, robes: ['rose', 'tachete'], dessin: cochon },
  porcelet: { longueur: 0.62, hauteur: 0.32, large: 0.16, robes: ['rose', 'rose', 'tachete'], dessin: cochon },
};
/** Sa robe, toujours la même pour la même bête. */
export const robeDuTroupeau = (nom: BeteDuTroupeau, graine: number): string => { const { robes } = FICHES_TROUPEAUX[nom]; return robes[Math.floor(hacher(graine, 71) * robes.length)]!; };

/** Peint une bête centrée en (0, 0), la tête vers la droite, en mètres. Sans ombre : le moteur la fait. */
export function dessinerTroupeau(c: Ctx, nom: BeteDuTroupeau, pose: PoseAnimal, env: Env, options: { graine?: number; robe?: string; climat?: Climat | undefined } = {}): void {
  const f = FICHES_TROUPEAUX[nom];
  const g = options.graine ?? 1;
  const l = f.longueur * (0.96 + 0.08 * hacher(g, 9));
  c.save();
  c.scale(l, l);
  f.dessin(c, env, pose, g, Math.max(f.longueur < 0.7 ? 0.0055 : 0.0085, 0.4 / env.pxParM) / l, options.robe ?? robeDuTroupeau(nom, g));
  c.restore();
}
/** La même, avec son ombre, pour une planche ou une scène de référence. */
export function creerBeteDuTroupeau(nom: BeteDuTroupeau, x: number, y: number, angle: number, options: { graine?: number; robe?: string; pose?: Partial<PoseAnimal>; couche?: ObjetScene['couche'] } = {}): ObjetScene {
  const f = FICHES_TROUPEAUX[nom];
  const g = options.graine ?? 1;
  const p: PoseAnimal = { ...POSE_REPOS, t: g * 1.7, regard: 0.35 * (hacher(g, 8) - 0.5), ...options.pose };
  const en = (q: readonly Vec[]): Vec[] => q.map((r) => ({ x: r.x * f.longueur, y: r.y * f.longueur }));
  return placer({
    couche: options.couche ?? 'exterieurBas',
    dessiner: (c, env) => dessinerTroupeau(c, nom, p, env, options),
    dessinerOmbre(c, env) { ombreVolume(c, en(ovale(-0.1, 0, 0.32, f.large * 0.95, 1, 0, 0, 20)), f.hauteur * 0.55, env); ombreSuspendue(c, en(ovale(0.27, 0.1 * Math.sin(p.regard), 0.17, 0.055, 1, 0, p.regard * 0.5, 14)), f.hauteur * 0.6, env); },
  }, x, y, angle);
}
