import type { AnimalSauvage } from '../../carte/contrat';
import type { Gibier } from '../../carte/gibier';
import { ANIMAUX, type FicheAnimal } from '../../donnees/nature';
import { graineTexte, hacher } from '../alea';
import { type Ctx, cerner, effile, masse, oreilles, pelage, pois, porter, symetrique, trait, v, yeux } from '../attelage/pinceaux';
import type { Env, Vec } from '../contrat';
import { echelleCtx, tracer } from '../encre';
import { boite, courbe, ovale, tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import { type AspectAnimal, type OptionsAnimal, aspectAnimal, pattes } from './animaux';
import type { PoseAnimal } from './deplacement';
import { dans } from './outils';

/**
 * Le gibier vivant, vu de dessus, à sa vraie taille : lapin et lièvre refaits, perdrix, faisan (coq et poule), loup ; trait pour trait ceux de la planche que le créateur a
 * approuvée (`docs/croquis-chapitre-5/02-gibier.jpg`). Le chevreuil, l'ours et le chien dressé, de la même main. Cerf, biche, sanglier, renard, canard et petits oiseaux
 * restent ceux de `animaux.ts`. Museau vers +x ; unité de dessin : la longueur de la bête.
 */
type Dessin = (c: Ctx, env: Env, p: PoseAnimal, g: number, ep: number, robe: string | undefined) => void;

const plein = (c: Ctx, f: readonly Vec[], t: string): void => { tracer(c, f); c.fillStyle = t; c.fill(); };
const dedansDe = (c: Ctx, f: readonly Vec[], q: () => void): void => { c.save(); tracer(c, f); c.clip(); q(); c.restore(); };
const mir = (f: readonly (readonly [number, number])[], s: number): Vec[] => f.map(([x, y]) => ({ x, y: y * s }));
/** Tache douce, sans bord : le modelé d'un muscle ou d'une joue. */
function flou(c: Ctx, x: number, y: number, rx: number, ry: number, a: number, t: string, f: number): void {
  dans(c, x, y, a, () => { c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, alpha(t, f)); g.addColorStop(0.55, alpha(t, f * 0.6)); g.addColorStop(1, alpha(t, 0)); c.fillStyle = g; c.fillRect(-rx, -rx, 2 * rx, 2 * rx); });
}
/** Poil court et mêlé, couché de la tête vers la croupe. De loin il ne ferait que salir la robe, et coûterait pour rien : il s'éclaircit avec la distance. */
function poils(c: Ctx, f: readonly Vec[], voulu: number, long: number, ep: number, teintes: readonly (readonly [string, number])[], g: number, ouvre = 1.1): void {
  const px = echelleCtx(c);
  const n = Math.round(voulu * Math.max(0, Math.min(1, (px - 24) / 90)));
  if (n < 4) return;
  const b = boite(f); const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  dedansDe(c, f, () => { c.lineCap = 'round'; teintes.forEach(([t, a], k) => { c.strokeStyle = alpha(t, a); c.lineWidth = Math.max(ep, 0.5 / px); c.beginPath();
    for (let i = 0; i < n; i++) { const x = b.x0 + hacher(g, i, k * 7 + 200) * l; const y = b.y0 + hacher(g, i, k * 7 + 201) * h; const e = ((y - (b.y0 + b.y1) / 2) / h) * ouvre; const q = long * (0.6 + 0.8 * hacher(g, i, k * 7 + 202)); c.moveTo(x, y); c.quadraticCurveTo(x - q * 0.5, y + e * q * 0.25, x - q, y + e * q); } c.stroke(); }); });
}
/** Écailles de plumes en rangs, pointes vers la queue. */
function plumes(c: Ctx, f: readonly Vec[], pas: number, r: number, t: string, a: number, ep: number, clair?: string): void {
  if (echelleCtx(c) * pas < 1.2) return;
  const b = boite(f);
  dedansDe(c, f, () => { for (const [q, k, d] of [[t, a, 0], ...(clair ? [[clair, a * 0.7, 0.18] as const] : [])] as const) { c.beginPath(); let i = 0;
    for (let x = b.x0; x < b.x1 + r; x += pas, i++) for (let y = b.y0 + (i % 2 ? pas * 0.55 : 0); y < b.y1; y += pas * 1.1) { const X = x + d * r; c.moveTo(X + r * 0.5, y - r * 0.62); c.quadraticCurveTo(X - r * 1.05, y, X + r * 0.5, y + r * 0.62); }
    c.strokeStyle = alpha(q, k); c.lineWidth = ep; c.stroke(); } });
}
/** Ailes ouvertes et courtes, qui battent vite : l'envol bruyant de la perdrix et du faisan. `k` : envergure d'un côté. */
function ailes(c: Ctx, p: PoseAnimal, ep: number, teinte: string, plume: string, k: number): void {
  const b = Math.sin(p.t * 19); const e = k * p.vol * (0.84 + 0.16 * b); const r = -0.05 * b * p.vol;
  const f = [-1, 1].map((s) => courbe(mir([[0.14, 0.08], [0.2 + r, 0.4 * e], [0.13 + r, 0.8 * e], [-0.02 + r, e], [-0.1 + r, 0.86 * e], [-0.15, 0.6 * e], [-0.18, 0.3 * e], [-0.14, 0.07]], s), 4));
  cerner(c, f, ep);
  for (const a of f) { pelage(c, a, teinte, 3, { meches: 0, force: 0.6 }); plumes(c, a, 0.07, 0.06, plume, 0.55, 0.01, eclaircir(teinte, 0.5)); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y = (0.35 + i * 0.11) * e; trait(c, [{ x: 0.08 + r, y: s * y }, { x: -0.12 + r * 0.6, y: s * y * 1.03 }], alpha(plume, 0.6), 0.012); }
}

// ───────────── Lapin et lièvre, plus vrais
interface Lep { base: string; roux: string; clair: string; noir: string; fin: number; oreille: number; bout: number; patte: number; oeil: string }
const GARENNE: Lep = { base: '#8f7657', roux: '#aa7142', clair: '#d3c2a2', noir: '#4a3a2c', fin: 1, oreille: 0.27, bout: 0.05, patte: 1, oeil: '#2a1a14' };
const LIEVRE: Lep = { base: '#a3703c', roux: '#bd7638', clair: '#e2c897', noir: '#3a2a20', fin: 0.8, oreille: 0.36, bout: 0.3, patte: 1.35, oeil: '#c98a2e' };
/**
 * Ce qui change par rapport au premier dessin du jeu : une seule masse ronde sans bosses cernées, un poil court mêlé (roux, noir, crème),
 * une vraie tête d'œuf aux joues pleines, des oreilles en cuiller à la base étroite, le ventre et la queue blancs.
 */
const leporide = (G: Lep): Dessin => (c, env, p, g, ep) => {
  const m = p.marche; const base = varierDe(G.base, hacher(g, 1), hacher(g, 2), 0.06); const e = 1 + 0.2 * m; const w = G.fin * (1 - 0.14 * m);
  const TE: readonly (readonly [string, number])[] = [[G.noir, 0.45], [G.roux, 0.75], [G.clair, 0.6], [assombrir(base, 0.35), 0.4]];
  const aplat = (f: readonly Vec[], t: string): void => { plein(c, f, t); };
  // Pattes : ramassées et cachées au repos ; en course, jetées loin devant et derrière.
  const memb: Vec[][] = [];
  for (const s of [-1, 1]) {
    if (m > 0.4) {
      memb.push(effile([{ x: -0.2, y: s * 0.07 * w }, { x: -0.38, y: s * (0.085 + 0.01 * s) }, { x: -0.5 * G.patte ** 0.4, y: s * 0.075 }, { x: -0.62 * G.patte ** 0.4 + 0.02 * s, y: s * 0.06 }], 0.1, 0.034, 5)); memb.push(ovale(-0.62 * G.patte ** 0.4 + 0.02 * s, s * 0.06, 0.036, 0.021, 1, 0, 0, 14));
      memb.push(effile([{ x: 0.14, y: s * 0.05 }, { x: 0.3, y: s * 0.062 }, { x: 0.44 * G.patte ** 0.4 + 0.04 * s, y: s * 0.05 }], 0.055, 0.03, 5)); memb.push(ovale(0.44 * G.patte ** 0.4 + 0.04 * s, s * 0.05, 0.03, 0.02, 1, 0, 0, 14));
    } else {
      // Le long pied arrière dépasse sous la cuisse.
      memb.push(symetrique([[0, 0.012], [0.03, 0.021], [0.15 * G.patte, 0.022], [0.185 * G.patte, 0.018], [0.2 * G.patte, 0.006]]).map((q) => ({ x: q.x - 0.2, y: q.y + s * 0.143 * w })));
      memb.push(ovale(0.235, s * 0.04, 0.036, 0.021, 1, 0, s * 0.1, 14));
    }
  }
  cerner(c, memb, ep); memb.forEach((f) => { aplat(f, melanger(base, G.clair, 0.5)); poils(c, f, 14, 0.03, 0.006, TE, g); });
  // Queue : pompon blanc, dessus sombre.
  const qx = -0.4 * e; const queue = ovale(qx - 0.03, 0, 0.055, 0.052, g, 0.1, 0, 20); cerner(c, [queue], ep); aplat(queue, '#fbf5e8'); flou(c, qx + 0.005, 0, 0.05, 0.036, 0, G.noir, 0.75 * (1 - 0.6 * m)); dedansDe(c, queue, () => { for (let i = 0; i < 11; i++) { const a = Math.PI + (i - 5) * 0.3; trait(c, [{ x: qx - 0.02 + Math.cos(a) * 0.02, y: Math.sin(a) * 0.018 }, { x: qx - 0.025 + Math.cos(a) * 0.05, y: Math.sin(a) * 0.045 }], alpha(i % 2 ? '#ffffff' : '#c9bca4', 0.8), 0.006); } });
  // Une seule poire : croupe très ronde, taille à peine prise, épaules étroites.
  const corps = symetrique((m > 0.4 ? [[-0.42, 0.04], [-0.38, 0.1], [-0.27, 0.142], [-0.13, 0.125], [0, 0.108], [0.1, 0.1], [0.18, 0.075], [0.22, 0.035]] : [[-0.405, 0.045], [-0.375, 0.115], [-0.285, 0.17], [-0.16, 0.18], [-0.03, 0.155], [0.08, 0.12], [0.16, 0.085], [0.2, 0.04]]).map(([x, l]) => [x! * e, l! * w] as const));
  cerner(c, [corps], ep); aplat(corps, base);
  dedansDe(c, corps, () => {
    trait(c, corps, alpha(G.clair, 0.35), 0.07, true); trait(c, corps, alpha(G.clair, 0.45), 0.03, true); // ventre pâle
    flou(c, -0.12 * e, 0, 0.3, 0.075 * w, 0, G.noir, 0.38); flou(c, 0.14 * e, 0, 0.07, 0.06, 0, G.roux, 0.95);
    // Cuisses : deux rondeurs douces, sans trait.
    for (const s of [-1, 1]) { flou(c, -0.23 * e, s * 0.1 * w, 0.13, 0.062, s * 0.18, eclaircir(G.roux, 0.35), 0.62); flou(c, -0.095 * e, s * 0.105 * w, 0.028, 0.055, s * 0.5, G.noir, 0.42); flou(c, 0.075 * e, s * 0.07 * w, 0.06, 0.034, s * 0.3, eclaircir(base, 0.45), 0.5); }
  });
  poils(c, corps, 330, 0.04, 0.0062, TE, g, 1.3);
  const V = versLumiere(c); dedansDe(c, corps, () => { flou(c, -0.12 + V.x * 0.09, V.y * 0.08, 0.26, 0.1, 0, PALETTE.jour, 0.4); flou(c, -0.12 - V.x * 0.14, -V.y * 0.19, 0.34, 0.1, 0, PALETTE.fondOmbre, 0.42); });
  const hx = (0.2 + 0.05 * p.broute) * e; const a = p.regard * (1 - 0.6 * m);
  dans(c, hx, 0.03 * Math.sin(a), a, () => {
    const guet = (1 - m) * (1 - p.broute);
    const crane = symetrique([[-0.075, 0.04], [-0.045, 0.066], [0, 0.078], [0.045, 0.073], [0.09, 0.052], [0.125, 0.036], [0.148, 0.026], [0.158, 0.01]]);
    // Moustaches sous la tête.
    if (echelleCtx(c) > 60) for (const s of [-1, 1]) for (const d of [0, 1, 2]) trait(c, courbe([{ x: 0.128, y: s * 0.028 }, { x: 0.13 - d * 0.02, y: s * 0.07 }, { x: 0.115 - d * 0.032, y: s * 0.105 }], 4), alpha('#f7efdd', 0.75), 0.0034);
    cerner(c, [crane], ep); aplat(crane, eclaircir(base, 0.05));
    dedansDe(c, crane, () => { flou(c, 0.03, 0, 0.1, 0.03, 0, G.noir, 0.3); for (const s of [-1, 1]) { flou(c, 0.015, s * 0.07, 0.05, 0.028, 0, G.clair, 0.9); flou(c, 0.055, s * 0.053, 0.032, 0.022, 0, '#f6ead0', 0.95); } flou(c, 0.15, 0, 0.032, 0.036, 0, '#f6ead0', 0.85); flou(c, -0.07, 0, 0.04, 0.05, 0, G.roux, 0.8); });
    poils(c, crane, 90, 0.022, 0.0052, TE, g + 5); dedansDe(c, crane, () => { flou(c, 0.02 + V.x * 0.03, V.y * 0.035, 0.08, 0.05, 0, PALETTE.jour, 0.35); flou(c, 0.03 - V.x * 0.05, -V.y * 0.08, 0.1, 0.04, 0, PALETTE.fondOmbre, 0.35); });
    for (const s of [-1, 1]) { c.save(); c.translate(0.055, s * 0.06); c.rotate(-s * 0.3); c.beginPath(); c.ellipse(0, 0, 0.021, 0.0145, 0, 0, 7); c.fillStyle = '#1b100d'; c.fill(); c.beginPath(); c.ellipse(0, 0, 0.0168, 0.0112, 0, 0, 7); c.fillStyle = G.oeil; c.fill(); c.beginPath(); c.arc(0.001, 0, 0.0075, 0, 7); c.fillStyle = '#140b09'; c.fill(); c.beginPath(); c.arc(-0.004, -0.004, 0.0035, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore(); }
    trait(c, courbe(v([[0.143, -0.013], [0.155, -0.004], [0.155, 0.004], [0.143, 0.013]]), 4), '#7a4a40', 0.0085); trait(c, v([[0.156, 0], [0.147, 0]]), '#3a201c', 0.004);
    // Oreilles en cuiller, base étroite, bord sombre, creux rosé quand il écoute.
    const or = [-1, 1].map((s) => { const L = G.oreille * (1 - 0.2 * guet); const an = s * (Math.PI - 0.12 - 0.42 * guet - 0.1 * (1 - m)); const en = (x: number, y: number): Vec => { const q = tourner({ x: x * L, y: y * 0.04 * (1 + 0.15 * guet) * s }, an); return { x: -0.035 + q.x, y: s * 0.03 + q.y }; }; return { s, en, f: courbe([en(0, -0.35), en(0.2, -0.6), en(0.5, -1), en(0.8, -0.8), en(1, 0.05), en(0.82, 0.72), en(0.5, 0.92), en(0.2, 0.55), en(0, 0.35)], 4) }; });
    cerner(c, or.map((o) => o.f), ep);
    for (const { f, en } of or) { aplat(f, eclaircir(base, 0.12)); dedansDe(c, f, () => {
      if (guet > 0.2) { const cr = courbe([en(0.1, -0.2), en(0.5, -0.62), en(0.82, -0.42), en(0.93, 0.02), en(0.78, 0.4), en(0.5, 0.5), en(0.1, 0.2)], 4); plein(c, cr, alpha('#d9ab93', 0.9 * guet)); trait(c, [en(0.12, 0), en(0.85, 0)], alpha('#a8705c', 0.7), 0.006); trait(c, cr, alpha('#fff3dc', 0.6), 0.006); }
      const b = [en(1 - G.bout, -1.4), en(1.1, -1.4), en(1.1, 1.4), en(1 - G.bout, 1.4)]; plein(c, b, '#2a1f1c'); trait(c, f, alpha(G.noir, 0.75), 0.01);
    }); poils(c, f, 24, 0.03, 0.005, TE.slice(0, 3), g); }
    // Un épi de poils couvre l'attache des oreilles.
    flou(c, -0.03, 0, 0.055, 0.06, 0, melanger(base, G.roux, 0.4), 1); for (let i = 0; i < 26; i++) { const y = (hacher(g, i, 81) - 0.5) * 0.11; const x = 0.012 - 0.05 * hacher(g, i, 82); trait(c, [{ x, y }, { x: x - 0.032, y: y * 1.15 }], alpha([G.noir, G.roux, G.clair][i % 3]!, 0.6), 0.005); }
  }, 1.13);
};

// ───────────── Loup
/** Le loup ; et le chien dressé, de la même charpente : robe fauve et blanche, oreilles tombantes, queue fine. */
const canide = (chien: boolean): Dessin => (c, env, p, g, ep) => {
  const dos = varierDe(chien ? '#a8632f' : '#8b8378', hacher(g, 1), hacher(g, 2), 0.06); const noir = chien ? '#4a2a17' : '#39332f'; const creme = chien ? '#f6ecd8' : '#e6dcc9';
  const q = porter(p, 0.13, 0.12, 0.25);
  pattes(c, p, { attache: [0.07, 0.045], coude: [0.09, 0.085], pied: [0.165, 0.098] }, { attache: [-0.19, 0.05], coude: [-0.26, 0.1], pied: [-0.215, 0.118] }, 0.085, 0.04, melanger(dos, creme, 0.55), '#4a423c', 0.5, ep);
  const b = 0.1 * Math.sin(p.t * 0.8 + g); const queue = symetrique(chien ? [[-0.5, 0.008], [-0.46, 0.016], [-0.36, 0.022], [-0.28, 0.026], [-0.22, 0.025]] : [[-0.52, 0.008], [-0.47, 0.032], [-0.38, 0.05], [-0.28, 0.044], [-0.22, 0.025]]).map((o) => ({ x: o.x, y: o.y + b * Math.max(0, -o.x - 0.24) * 1.4 }));
  pelage(c, queue, dos, g + 4, { ep, meches: 0, motif() { plein(c, ovale(-0.52, b * 0.4, 0.05, 0.06), chien ? creme : noir); flou(c, -0.34, b * 0.12, 0.1, 0.02, 0, noir, 0.7); } });
  poils(c, queue, 50, 0.05, 0.005, [[noir, 0.5], [creme, 0.5]], g);
  for (const [x, y] of [[0.172, 0.1], [-0.208, 0.12]] as const) for (const s of [-1, 1]) { const k = ovale(x + 0.012, y * s, 0.028, 0.02, 1, 0, 0, 14); cerner(c, [k], ep); plein(c, k, melanger(dos, creme, 0.45)); for (const d of [-0.007, 0.004]) trait(c, [{ x: x + 0.022, y: y * s + d }, { x: x + 0.038, y: y * s + d }], alpha(noir, 0.7), 0.004); }
  const corps = symetrique([[-0.29, 0.03], [-0.255, 0.075], [-0.18, 0.09], [-0.08, 0.077], [0.02, 0.09], [0.1, 0.1], [0.16, 0.08], [0.2, 0.04]]); const cou = effile(q.axe, 0.17, 0.14, 4);
  cerner(c, [corps, cou], ep);
  pelage(c, corps, dos, g, { flancs: creme, meches: 0, force: 0.7, motif() { flou(c, -0.06, 0, 0.26, 0.05, 0, noir, 0.75); } }); poils(c, corps, 170, 0.04, 0.0045, [[noir, 0.45], [creme, 0.55], ['#a08a6e', 0.5]], g);
  for (const s of [-1, 1]) { flou(c, -0.19, s * 0.052, 0.08, 0.036, s * 0.22, PALETTE.jour, 0.32); flou(c, 0.06, s * 0.06, 0.065, 0.032, s * 0.25, PALETTE.jour, 0.3); flou(c, -0.115, s * 0.055, 0.02, 0.035, s * 0.4, noir, 0.45); }
  for (let i = 0; i < 90; i++) { const t = hacher(g, i, 41); const y = (hacher(g, i, 42) - 0.5) * 0.15; const x = 0.05 + t * 0.2; trait(c, courbe([{ x, y: y + p.regard * 0.05 * t }, { x: x - 0.03, y: y * 1.12 }, { x: x - 0.065, y: y * 1.3 }], 3), alpha([noir, creme, dos, '#a08a6e'][i % 4]!, Math.abs(y) < 0.03 && i % 4 === 1 ? 0.25 : 0.75), 0.006); }
  dans(c, q.x, q.y, q.angle, () => {
    const o = chien ? v([[0.03, 0.05], [0.012, 0.098], [-0.045, 0.118], [-0.075, 0.088], [-0.04, 0.05]]) : v([[0.025, 0.035], [-0.03, 0.1], [-0.05, 0.03]]); cerner(c, [-1, 1].map((s) => o.map((k) => ({ x: k.x, y: k.y * s }))), ep); for (const s of [-1, 1]) { plein(c, o.map((k) => ({ x: k.x, y: k.y * s })), assombrir(dos, 0.25)); if (!chien) plein(c, v([[0.008, s * 0.042], [-0.028, s * 0.082], [-0.036, s * 0.042]]), '#c9a58c'); }
    const crane = symetrique([[-0.055, 0.045], [-0.02, 0.072], [0.03, 0.066], [0.075, 0.04], [0.13, 0.027], [0.175, 0.022], [0.193, 0.01]]);
    pelage(c, crane, dos, g + 7, { ep, meches: 24, long: 0.025, motif() { for (const s of [-1, 1]) plein(c, v([[-0.03, s * 0.085], [0.03, s * 0.047], [0.09, s * 0.02], [0.18, s * 0.012], [0.19, s * 0.05]]), alpha(creme, 0.9)); flou(c, 0.06, 0, 0.1, 0.018, 0, noir, 0.5); } });
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(0.052, s * 0.034, 0.013, 0.0085, -s * 0.5, 0, 7); c.fillStyle = chien ? '#5a3418' : '#e0a82e'; c.fill(); pois(c, v([[0.053, s * 0.034]]), 0.0055, '#140d0b'); trait(c, v([[0.034, s * 0.044], [0.07, s * 0.03]]), alpha(noir, 0.8), 0.006); }
    pois(c, v([[0.188, 0]]), 0.0165, '#231b1c'); pois(c, v([[0.184, -0.005]]), 0.005, '#b9aeb4');
  }, q.k);
};

// ───────────── Perdrix, faisan
const perdrix: Dessin = (c, env, p, g, ep) => {
  if (p.vol > 0.05) ailes(c, p, ep, '#8b6a48', '#43301f', 0.95);
  const queue = v([[-0.3, -0.08], [-0.46, -0.08], [-0.49, 0], [-0.46, 0.08], [-0.3, 0.08]]); cerner(c, [queue], ep); plein(c, queue, '#a9562f'); for (const k of [-0.05, 0, 0.05]) trait(c, v([[-0.32, k], [-0.47, k * 1.1]]), alpha('#5a2a18', 0.7), 0.01);
  const corps = symetrique([[-0.36, 0.05], [-0.3, 0.13], [-0.14, 0.205], [0.03, 0.215], [0.15, 0.17], [0.22, 0.1], [0.25, 0.05]]); pelage(c, corps, '#9c8263', g, { ep, meches: 0, force: 0.8 }); plumes(c, corps, 0.055, 0.05, '#4e3826', 0.6, 0.01, '#e2d0ac');
  if (p.vol < 0.4) for (const s of [-1, 1]) { const a = courbe(mir([[0.13, 0.12], [0.07, 0.2], [-0.08, 0.22], [-0.26, 0.15], [-0.36, 0.06], [-0.2, 0.08], [0.02, 0.08], [0.13, 0.12]], s), 5); cerner(c, [a], ep * 0.7); pelage(c, a, '#8b6a48', g, { meches: 0, force: 0.6 }); plumes(c, a, 0.05, 0.045, '#43301f', 0.6, 0.009, '#e8d6b0'); dedansDe(c, a, () => { for (let i = 0; i < 4; i++) { const q = courbe(mir([[0.03 - i * 0.07, 0.15], [0.05 - i * 0.07, 0.185], [0.045 - i * 0.07, 0.225]], s), 3); trait(c, q, '#f0e4cc', 0.034); trait(c, q, '#a34a2a', 0.02); } }); }
  const a = p.regard; dans(c, 0.26, 0.04 * Math.sin(a), a, () => { const gorge = ovale(-0.02, 0, 0.1, 0.095, g, 0.03, 0, 20); pelage(c, gorge, '#a7a2a0', g, { ep, meches: 0, force: 0.5 }); const bec = v([[0.09, -0.028], [0.155, 0], [0.09, 0.028]]); cerner(c, [bec], ep); plein(c, bec, '#c8433a'); const t = ovale(0.04, 0, 0.078, 0.066, 1, 0, 0, 20); pelage(c, t, '#b8774a', g, { ep, meches: 0, force: 0.5 }); trait(c, v([[-0.03, 0], [0.09, 0]]), alpha('#6e5a48', 0.8), 0.045); for (const s of [-1, 1]) { pois(c, v([[0.055, s * 0.05]]), 0.017, '#c8433a'); pois(c, v([[0.056, s * 0.05]]), 0.009, '#140d0b'); } });
};
const faisan: Dessin = (c, env, p, g, ep, robe) => {
  const F = robe === 'poule'; const long = F ? 0.4 : 0.62;
  if (p.vol > 0.05) ailes(c, p, ep, F ? '#947249' : '#a56b34', '#43261a', 0.52);
  // Longue queue étagée et barrée.
  const f = [-3, 3, -2, 2, -1, 1, 0].map((k) => { const l = long * (1 - 0.17 * Math.abs(k)); return courbe(v([[-0.12, k * 0.008 - 0.022], [-0.12 - l * 0.5, k * 0.019 - 0.02], [-0.12 - l, k * 0.026], [-0.12 - l * 0.5, k * 0.019 + 0.02], [-0.12, k * 0.008 + 0.022]]), 4); });
  cerner(c, f, ep); f.forEach((q, i) => { const k = [-3, 3, -2, 2, -1, 1, 0][i]!; plein(c, q, i === 6 ? '#c39a62' : '#a8804f'); dedansDe(c, q, () => { const l = long * (1 - 0.17 * Math.abs(k)); for (let j = 1; j < 9; j++) { const x = -0.12 - (l * j) / 9; const y = k * 0.026 * (j / 9); trait(c, v([[x + 0.012, y - 0.03], [x, y], [x + 0.012, y + 0.03]]), '#4a2f1e', 0.009); } }); });
  const corps = symetrique([[-0.2, 0.04], [-0.16, 0.08], [-0.05, 0.112], [0.07, 0.112], [0.15, 0.085], [0.2, 0.04]]); const T0 = F ? '#a98a60' : '#b3541f';
  pelage(c, corps, T0, g, { ep, meches: 0, force: 0.8 }); plumes(c, corps, 0.034, 0.031, F ? '#4e3826' : '#3a1420', 0.75, 0.007, F ? '#eadab4' : '#f0a84a');
  if (p.vol < 0.4) for (const s of [-1, 1]) { const a = courbe(mir([[0.12, 0.065], [0.08, 0.108], [-0.02, 0.122], [-0.14, 0.085], [-0.21, 0.03], [-0.1, 0.045], [0.03, 0.045], [0.12, 0.065]], s), 5); cerner(c, [a], ep * 0.7); pelage(c, a, F ? '#947249' : '#a56b34', g, { meches: 0, force: 0.6 }); plumes(c, a, 0.03, 0.027, '#43261a', 0.7, 0.006, '#f3dca6'); if (!F) flou(c, -0.08, s * 0.08, 0.06, 0.028, 0, '#7fa09a', 0.75); }
  const a = p.regard; dans(c, 0.2, 0.05 * Math.sin(a), a, () => { const col = effile(v([[-0.05, 0], [0.02, 0], [0.09, 0]]), 0.085, 0.055, 4); pelage(c, col, F ? '#b5966a' : '#1f5b4c', g, { ep, meches: 0, force: 0.7 }); if (!F) { trait(c, courbe(v([[-0.03, -0.036], [-0.02, 0], [-0.03, 0.036]]), 4), '#f6f0e2', 0.014); flou(c, 0.03, -0.012, 0.05, 0.014, 0, '#7fe0c0', 0.8); } const bec = v([[0.13, -0.013], [0.17, 0], [0.13, 0.013]]); cerner(c, [bec], ep); plein(c, bec, '#dcc995'); const t = ovale(0.103, 0, 0.042, 0.034, 1, 0, 0, 18); pelage(c, t, F ? '#b5966a' : '#1a4a58', g, { ep, meches: 0, force: 0.6 }); for (const s of [-1, 1]) { if (!F) plein(c, ovale(0.112, s * 0.026, 0.024, 0.012, 1, 0, 0, 12), '#cf2f2a'); pois(c, v([[0.115, s * 0.026]]), 0.006, '#140d0b'); if (!F) trait(c, v([[0.085, s * 0.018], [0.06, s * 0.034]]), '#1a4a58', 0.008); } });
};


// ───────────── Chevreuil
/** Plus petit et plus roux que la biche, sans taches : un grand miroir blanc en cœur, pas de queue, le nez noir au menton blanc ; et de courts bois droits au mâle. */
const chevreuil: Dessin = (c, env, p, g, ep) => {
  const dos = varierDe('#b3622c', hacher(g, 1), hacher(g, 2), 0.06); const sombre = assombrir(dos, 0.5); const creme = '#f4e6cb';
  const q = porter(p, 0.1, 0.2, 0.12);
  pattes(c, p, { attache: [0.03, 0.045], coude: [0.045, 0.1], pied: [0.12, 0.128] }, { attache: [-0.27, 0.05], coude: [-0.355, 0.115], pied: [-0.3, 0.148] }, 0.09, 0.032, eclaircir(dos, 0.1), '#2b1f1c', 0.7, ep);
  const corps = symetrique([[-0.41, 0.045], [-0.37, 0.092], [-0.28, 0.108], [-0.17, 0.09], [-0.07, 0.078], [0.02, 0.088], [0.09, 0.078], [0.15, 0.04], [0.17, 0.015]]);
  const cou = effile(q.axe, 0.1, 0.066, 4);
  cerner(c, [corps, cou], ep);
  pelage(c, corps, dos, g, { flancs: '#e6b98a', meches: 30, long: 0.03, force: 0.6, motif() {
    // Le miroir : un cœur blanc, bien plus grand que chez la biche.
    const coeur = symetrique([[-0.44, 0.05], [-0.4, 0.082], [-0.345, 0.07], [-0.32, 0.03], [-0.335, 0.004]]);
    trait(c, coeur, alpha(sombre, 0.5), 0.016, true); plein(c, coeur, '#fffaf0');
  } });
  for (const s of [-1, 1]) { masse(c, -0.26, s * 0.055, 0.08, 0.04, s * 0.22, eclaircir(dos, 0.06), g + 2 + s, sombre); masse(c, 0.02, s * 0.046, 0.062, 0.032, s * 0.3, eclaircir(dos, 0.06), g + 5 + s, sombre); }
  pelage(c, cou, melanger(dos, '#9a8a78', 0.25), g + 3, { force: 0.5, meches: 10, long: 0.03 });
  trait(c, courbe([{ x: -0.3, y: 0 }, { x: -0.08, y: 0 }, q.axe[0]!, q.axe[1]!, q.axe[2]!], 5), alpha(sombre, 0.32), 0.028);
  dans(c, q.x, q.y, q.angle, () => {
    const o = (s: number): number => 0.2 * Math.max(0, Math.sin(p.t * 1.3 + s * 1.4)) ** 7;
    oreilles(c, -0.014, 0.036, 0.125, 0.062, 1.9, melanger(dos, '#8a7a68', 0.3), '#efd9c0', ep, o);
    const crane = symetrique([[-0.045, 0.024], [-0.012, 0.046], [0.03, 0.05], [0.07, 0.034], [0.112, 0.025], [0.138, 0.023], [0.15, 0.01]]);
    pelage(c, crane, melanger(dos, '#9a8a78', 0.35), g + 7, { ep, force: 0.5, meches: 10, long: 0.02, motif() { plein(c, ovale(0.12, 0, 0.018, 0.034, 1, 0, 0, 14), alpha('#2b2026', 0.75)); plein(c, ovale(0.146, 0, 0.012, 0.03, 1, 0, 0, 14), creme); } });
    yeux(c, 0.048, 0.04, 0.0125);
    plein(c, ovale(0.141, 0, 0.012, 0.014, 1, 0, 0, 12), '#1c1414');
    if (hacher(g, 5) < 0.45) for (const s of [-1, 1]) {
      const b = effile([{ x: 0.0, y: s * 0.022 }, { x: -0.03, y: s * 0.05 }, { x: -0.075, y: s * 0.062 }], 0.022, 0.008, 4); const d = effile([{ x: -0.032, y: s * 0.052 }, { x: -0.022, y: s * 0.083 }], 0.014, 0.006, 3);
      cerner(c, [b, d], ep * 0.8); for (const f of [b, d]) plein(c, f, '#c9ac80'); pois(c, [{ x: 0.0, y: s * 0.022 }], 0.014, '#8a6a48');
    }
  }, q.k);
};

// ───────────── Ours
/** Une masse : la croupe large, la bosse des épaules, la tête ronde aux petites oreilles, le museau clair ; il avance l'amble, les pieds en dedans. */
const ours: Dessin = (c, env, p, g, ep) => {
  const dos = varierDe('#6a4326', hacher(g, 1), hacher(g, 2), 0.06); const noir = '#2e1c12'; const clair = '#a97a4e';
  const roulis = 0.018 * p.marche * Math.sin(p.phase * Math.PI * 2);
  const q = porter(p, 0.17, 0.1, 0.35);
  pattes(c, p, { attache: [0.09, 0.12], coude: [0.13, 0.2], pied: [0.2, 0.215] }, { attache: [-0.25, 0.12], coude: [-0.3, 0.2], pied: [-0.24, 0.225] }, 0.07, 0.095, assombrir(dos, 0.2), noir, 0.35, ep);
  // Les griffes, claires, au bout de chaque pied.
  const pas = (d: number): number => 0.07 * p.marche * Math.sin(p.phase * Math.PI * 2 + d);
  for (const [x, y, d] of [[0.25, -0.215, 0], [0.25, 0.215, Math.PI], [-0.19, -0.225, Math.PI], [-0.19, 0.225, 0]] as const) for (const k of [-0.02, 0, 0.02]) trait(c, [{ x: x + pas(d) - 0.012, y: y + k }, { x: x + pas(d) + 0.018, y: y + k * 1.2 }], '#e6d5b4', 0.008);
  const corps = symetrique([[-0.43, 0.05], [-0.4, 0.13], [-0.32, 0.19], [-0.2, 0.2], [-0.07, 0.185], [0.04, 0.2], [0.13, 0.19], [0.2, 0.13], [0.24, 0.06]]).map((o) => ({ x: o.x, y: o.y + roulis * Math.sin(o.x * 5) }));
  cerner(c, [corps], ep);
  pelage(c, corps, dos, g, { flancs: clair, meches: 60, long: 0.055, force: 0.75, motif() { flou(c, 0.06, roulis, 0.16, 0.12, 0, eclaircir(dos, 0.35), 0.75); flou(c, -0.26, -roulis, 0.17, 0.12, 0, eclaircir(dos, 0.2), 0.5); flou(c, -0.1, 0, 0.09, 0.16, 0, noir, 0.4); } });
  poils(c, corps, 150, 0.05, 0.006, [[noir, 0.4], [clair, 0.5], [eclaircir(dos, 0.4), 0.4]], g, 1.2);
  for (const s of [-1, 1]) { masse(c, -0.27, s * 0.115, 0.12, 0.075, s * 0.1, eclaircir(dos, 0.05), g + 2 + s, noir); masse(c, 0.08, s * 0.115, 0.105, 0.07, s * 0.2, eclaircir(dos, 0.07), g + 5 + s, noir); }
  dans(c, q.x, q.y, q.angle, () => {
    const or = [-1, 1].map((s) => ovale(-0.035, s * 0.098, 0.036, 0.034, 1, 0, 0, 16)); cerner(c, or, ep); for (const o of or) plein(c, o, assombrir(dos, 0.1)); for (const s of [-1, 1]) plein(c, ovale(-0.028, s * 0.098, 0.018, 0.018, 1, 0, 0, 12), clair);
    const crane = symetrique([[-0.09, 0.06], [-0.055, 0.1], [0, 0.112], [0.05, 0.096], [0.085, 0.06], [0.13, 0.046], [0.165, 0.038], [0.18, 0.016]]);
    pelage(c, crane, eclaircir(dos, 0.06), g + 7, { ep, meches: 26, long: 0.035, motif() { plein(c, symetrique([[0.06, 0.03], [0.09, 0.05], [0.14, 0.046], [0.18, 0.03]]), clair); flou(c, 0.0, 0, 0.08, 0.03, 0, noir, 0.3); } });
    yeux(c, 0.062, 0.052, 0.0105);
    plein(c, ovale(0.17, 0, 0.018, 0.024, 1, 0, 0, 14), '#1c1210'); pois(c, [{ x: 0.166, y: -0.008 }], 0.005, '#b9aeb4');
  }, q.k);
};

// ───────────── Ce que montre le jeu
interface Fiche extends FicheAnimal { large: number; dessin: Dessin }
/** Les bêtes de ce fichier : ce qu'il faut pour les faire marcher et pour les peindre. Leurs longueurs sont vraies, jamais grossies. */
export const FICHES_VIVANTES: Readonly<Partial<Record<Gibier | 'chien', Fiche>>> = {
  lapin: { ...ANIMAUX.lapin, large: 0.17, dessin: leporide(GARENNE) },
  lievre: { ...ANIMAUX.lapin, nom: 'Lièvre', longueur: 0.62, hauteur: 0.28, large: 0.13, dessin: leporide(LIEVRE) },
  // Elles piètent dans l'herbe ; elles ne s'envolent que si on les lève.
  perdrix: { nom: 'Perdrix', allure: 'marcheur', longueur: 0.32, hauteur: 0.2, vitesse: 0.5, foulee: 0.22, halte: 8, large: 0.2, dessin: perdrix },
  faisan: { nom: 'Faisan', allure: 'marcheur', longueur: 0.85, hauteur: 0.3, vitesse: 0.55, foulee: 0.35, halte: 9, large: 0.1, dessin: faisan },
  chevreuil: { nom: 'Chevreuil', allure: 'marcheur', longueur: 1.15, hauteur: 0.7, vitesse: 0.85, foulee: 0.8, halte: 10, large: 0.09, dessin: chevreuil },
  loup: { nom: 'Loup', allure: 'marcheur', longueur: 1.45, hauteur: 0.75, vitesse: 1, foulee: 0.95, halte: 8, large: 0.09, dessin: canide(false) },
  ours: { nom: 'Ours', allure: 'marcheur', longueur: 1.9, hauteur: 1, vitesse: 0.6, foulee: 1.1, halte: 14, large: 0.19, dessin: ours },
  chien: { nom: 'Chien', allure: 'marcheur', longueur: 0.95, hauteur: 0.5, vitesse: 1.2, foulee: 0.7, halte: 5, large: 0.09, dessin: canide(true) },
};
const cadreDe = (f: Fiche, g: number, p: PoseAnimal): number => f.longueur * (0.94 + 0.12 * hacher(g, 9)) * (1 + 0.06 * p.altitude);
function dessiner(f: Fiche, c: Ctx, p: PoseAnimal, env: Env, o: OptionsAnimal = {}, robe?: string): void {
  const g = o.graine ?? 1; const l = cadreDe(f, g, p);
  c.save(); c.scale(l, l); f.dessin(c, env, p, g, Math.max(f.longueur < 0.7 ? 0.0055 : 0.0085, 0.4 / env.pxParM) / l, robe); c.restore();
}
function ombre(f: Fiche, c: Ctx, p: PoseAnimal, env: Env, o: OptionsAnimal = {}): void {
  const l = cadreDe(f, o.graine ?? 1, { ...p, altitude: 0 }); const en = (q: readonly Vec[]): Vec[] => q.map((r) => ({ x: r.x * l, y: r.y * l }));
  const corps = en(ovale(-0.1, 0, 0.32, f.large * 0.95, 1, 0, 0, 20));
  if (p.altitude > 0.005) { ombreSuspendue(c, corps, p.altitude + f.hauteur * 0.5, env); if (p.vol > 0.05) ombreSuspendue(c, en(ovale(0.03, 0, 0.15, 0.1 + 0.75 * p.vol, 1, 0, 0, 18)), p.altitude + f.hauteur * 0.5, env); return; }
  ombreVolume(c, corps, f.hauteur * 0.45, env); ombreSuspendue(c, en(ovale(0.27, 0.1 * Math.sin(p.regard), 0.17, 0.055, 1, 0, p.regard * 0.5, 14)), f.hauteur * (0.45 - 0.2 * p.broute), env);
}
/** Une bête de ce fichier, sans la carte : la vignette d'une fiche, le chien qui suit son maître. */
export const dessinerGibier = (c: Ctx, quoi: Gibier | 'chien', p: PoseAnimal, env: Env, o: OptionsAnimal & { robe?: string } = {}): void => { const f = FICHES_VIVANTES[quoi]; if (f) dessiner(f, c, p, env, o, o.robe); };

/** L'aspect d'un groupe de la carte, une fois que l'on sait quelle bête c'est (`gibierDe`) ; et sa fiche de marche, si elle n'est pas celle de son espèce. */
export function aspectGibier(animal: Pick<AnimalSauvage, 'id' | 'espece'>, g: Gibier | null): AspectAnimal & { fiche?: FicheAnimal } {
  const f = g ? FICHES_VIVANTES[g] : undefined;
  if (!f) return aspectAnimal(animal);
  // Un coq pour deux poules.
  const robe = (o?: OptionsAnimal): string | undefined => (g === 'faisan' && Math.round(((o?.graine ?? 0) - graineTexte(animal.id)) / 7) % 3 !== 0 ? 'poule' : undefined);
  return { fiche: f, longueur: f.longueur, hauteur: f.hauteur, dessiner: (c, p, env, o) => dessiner(f, c, p, env, o, robe(o)), ombre: (c, p, env, o) => ombre(f, c, p, env, o) };
}
