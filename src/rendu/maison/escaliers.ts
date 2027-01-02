import type { Vec } from '../contrat';
import { contourEncre, polygoneEncre, polyligneEncre, TRAIT, tracer } from '../encre';
import { ovale, rectangle } from '../formes';
import { dessinerPoteau } from './murs';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { blocsPierre, planches, tissu } from '../textures';
import { biseau, ombreContact, ombreInterne } from '../volume';

/** Échelles (niveaux 1 à 4) et escaliers (niveaux 3 à 9), vus de dessus, du pied (en bas de l'image) à la tête. */
type Ctx = CanvasRenderingContext2D;
export type Forme = 'droit' | 'tournant' | 'rond';
/** Une marche : son bord du dedans et son bord du dehors, chacun du bas vers le haut. */
interface Marche { dedans: [Vec, Vec]; dehors: Vec[] }
const p = (x: number, y: number): Vec => ({ x, y });
const entre = (a: Vec, b: Vec, t: number): Vec => p(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);

function tracerEscalier(forme: Forme, double: boolean): { marches: Marche[]; rampes: Vec[][] } {
  const W = double ? 1.8 : 1;
  if (forme === 'droit') {
    const [n, L] = [10, 2.9];
    const y = (i: number): number => L / 2 - (i * L) / n;
    return { marches: Array.from({ length: n }, (_, i) => ({ dedans: [p(-W / 2, y(i)), p(-W / 2, y(i + 1))], dehors: [p(W / 2, y(i)), p(W / 2, y(i + 1))] })), rampes: [-1, 1].map((s) => [p((s * W) / 2, L / 2), p((s * W) / 2, -L / 2)]) };
  }
  if (forme === 'rond') {
    const [R, r, n, tour] = [double ? 1.65 : 1.15, double ? 0.3 : 0.14, double ? 16 : 13, 1.72 * Math.PI];
    const en = (q: number, i: number): Vec => { const a = Math.PI / 2 + (i * tour) / n; return p(Math.cos(a) * q, Math.sin(a) * q); };
    return { marches: Array.from({ length: n }, (_, i) => ({ dedans: [en(r, i), en(r, i + 1)], dehors: [en(R, i), en(R, i + 0.5), en(R, i + 1)] })), rampes: [Array.from({ length: n * 2 + 1 }, (_, i) => en(R, i / 2))] };
  }
  // Tournant : une volée, trois marches en éventail dans le coin, une autre volée.
  const [s, n] = [0.3, 4];
  const t = W * Math.tan(Math.PI / 6);
  const pivot = p(W, W);
  const marches: Marche[] = [];
  for (let i = n; i > 0; i--) marches.push({ dedans: [p(W, W + i * s), p(W, W + (i - 1) * s)], dehors: [p(0, W + i * s), p(0, W + (i - 1) * s)] });
  marches.push({ dedans: [pivot, pivot], dehors: [p(0, W), p(0, W - t)] }, { dedans: [pivot, pivot], dehors: [p(0, W - t), p(0, 0), p(W - t, 0)] }, { dedans: [pivot, pivot], dehors: [p(W - t, 0), p(W, 0)] });
  for (let i = 0; i < n; i++) marches.push({ dedans: [p(W + i * s, W), p(W + (i + 1) * s, W)], dehors: [p(W + i * s, 0), p(W + (i + 1) * s, 0)] });
  const F = W + n * s;
  const d = F / 2;
  const c = (q: Vec): Vec => p(q.x - d, q.y - d);
  return { marches: marches.map((m) => ({ dedans: [c(m.dedans[0]), c(m.dedans[1])], dehors: m.dehors.map(c) })), rampes: [[p(0, F), p(0, 0), p(F, 0)].map(c), [p(W, F), pivot, p(F, W)].map(c)] };
}

function matiere(c: Ctx, q: readonly Vec[], angle: number, niveau: number, clair: number, graine: number): void {
  const nuance = (t: string): string => (clair < 0.5 ? assombrir(t, (0.5 - clair) * 0.7) : eclaircir(t, (clair - 0.5) * 0.35));
  if (niveau <= 5) planches(c, q, { angle, teinte: nuance(niveau === 3 ? PALETTE.bois : niveau === 4 ? '#a06c40' : '#74391f'), largeur: 0.34, longueur: 4, graine, usure: niveau === 3 ? 0.5 : 0.1 });
  else if (niveau === 6) blocsPierre(c, q, { angle, teinte: nuance(PALETTE.pierreGrise), largeur: 0.5, hauteur: 0.34, graine });
  else {
    polygoneEncre(c, q, nuance(niveau === 7 ? PALETTE.pierreClaire : '#eee9e0'), { ep: TRAIT.fin, graine });
    if (niveau >= 8) {
      // Les veines du marbre.
      c.save(); tracer(c, q); c.clip();
      const m = q.reduce((a, b) => p(a.x + b.x / q.length, a.y + b.y / q.length), p(0, 0));
      for (let i = 0; i < 2; i++) { const a = angle + 0.5 + Math.sin(graine * 3 + i * 2); const o = p(m.x + Math.sin(graine * 5 + i) * 0.3, m.y + Math.cos(graine * 7 + i) * 0.1); polyligneEncre(c, [p(o.x - Math.cos(a), o.y - Math.sin(a)), p(o.x + 0.04, o.y - 0.03), p(o.x + Math.cos(a), o.y + Math.sin(a))], { couleur: '#a9a3a8', ep: 0.014, graine: graine + i }); }
      c.restore();
    }
  }
}

/** Centré sur (x, y). */
export function dessinerEscalier(c: Ctx, x: number, y: number, o: { forme: Forme; double: boolean; niveau: number; /** L'escalier en coin tourne à gauche. */ miroir?: boolean }): void {
  const { marches, rampes } = tracerEscalier(o.forme, o.double);
  const N = o.niveau;
  c.save(); c.translate(x, y); if (o.miroir) c.scale(-1, 1); c.lineJoin = c.lineCap = 'round';
  const poly = (m: Marche): Vec[] => [m.dedans[0], ...m.dehors, m.dedans[1]].filter((q, i, l) => i === 0 || Math.hypot(q.x - l[i - 1]!.x, q.y - l[i - 1]!.y) > 0.001).filter((q, i, l) => i < l.length - 1 || Math.hypot(q.x - l[0]!.x, q.y - l[0]!.y) > 0.001);
  // Plus on monte, plus l'ombre au sol est large.
  marches.forEach((m, i) => ombreContact(c, poly(m), 0.1 + (0.3 * i) / marches.length, 0.45));
  marches.forEach((m, i) => {
    const q = poly(m);
    const long = Math.atan2(m.dehors[0]!.y - m.dedans[0].y, m.dehors[0]!.x - m.dedans[0].x);
    matiere(c, q, long, N, i / (marches.length - 1), i + 5);
    biseau(c, q, N >= 6 ? 0.045 : 0.035, 0.9);
    contourEncre(c, q, { ep: TRAIT.fin, graine: i });
    // L'ombre de la marche du dessus, sur son bord.
    if (i < marches.length - 1) polyligneEncre(c, [entre(m.dedans[1], m.dehors.at(-1)!, 0.04), entre(m.dedans[1], m.dehors.at(-1)!, 0.96)], { couleur: alpha(PALETTE.fondOmbre, 0.45), ep: 0.07, graine: i });
    if (N === 9) polyligneEncre(c, [entre(m.dedans[0], m.dehors[0]!, 0.06), entre(m.dedans[0], m.dehors[0]!, 0.94)], { couleur: PALETTE.or, ep: 0.035, graine: i });
  });
  if (N === 9) marches.forEach((m, i) => {
    const bas = m.dehors[0]!; const haut = m.dehors.at(-1)!;
    const milieu = m.dehors.length > 2 && o.forme === 'tournant' ? [entre(m.dedans[0], m.dehors[1]!, 0.74)] : [];
    const q = [entre(m.dedans[0], bas, 0.28), entre(m.dedans[0], bas, 0.74), ...milieu, entre(m.dedans[1], haut, 0.74), entre(m.dedans[1], haut, 0.28)];
    tissu(c, q, { teinte: i % 2 ? PALETTE.tissuRouge : assombrir(PALETTE.tissuRouge, 0.12), graine: i, plis: 0 });
    polyligneEncre(c, [q[0]!, q[1]!], { couleur: PALETTE.or, ep: 0.03, graine: i });
  });
  if (o.forme === 'rond') dessinerPoteau(c, p(0, 0), 0, o.double ? 0.5 : 0.32, N <= 5 ? (N === 5 ? '#74391f' : PALETTE.bois) : N >= 8 ? '#eee9e0' : PALETTE.pierre, 4);
  if (N >= 4) for (const r of rampes) rampe(c, r, N);
  c.restore();
}
/** La rampe : bois, bois tourné, mur bas de pierre, marbre, marbre à filet d'or. */
function rampe(c: Ctx, r: readonly Vec[], N: number): void {
  const ep = N >= 6 ? 0.17 : 0.11;
  const teinte = N === 4 ? PALETTE.boisClair : N === 5 ? '#8c4a28' : N === 6 ? PALETTE.pierreGrise : N === 7 ? PALETTE.pierreClaire : '#f4f0e8';
  const trait = (t: string, l: number): void => { c.strokeStyle = t; c.lineWidth = l; c.beginPath(); r.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke(); };
  c.save(); c.translate(0.07, 0.09); trait(alpha(PALETTE.fondOmbre, 0.4), ep * 1.2); c.restore();
  trait(PALETTE.encre, ep + 0.045); trait(teinte, ep);
  c.save(); c.translate(-0.012, -0.015); trait(alpha(PALETTE.jour, 0.55), ep * 0.3); c.restore();
  if (N === 9) trait(PALETTE.or, 0.04);
  for (const q of [r[0]!, r.at(-1)!]) {
    if (N <= 4) dessinerPoteau(c, q, 0, 0.19, PALETTE.bois, 7);
    else {
      const R = N >= 8 ? 0.17 : 0.14;
      polygoneEncre(c, N >= 6 ? rectangle(q.x, q.y, R * 2, R * 2) : ovale(q.x, q.y, R, R, 1, 0, 0, 16), teinte, { ep: TRAIT.moyen });
      polygoneEncre(c, ovale(q.x, q.y, R * 0.6, R * 0.6, 1, 0, 0, 14), N === 9 ? PALETTE.or : eclaircir(teinte, 0.2), { ep: TRAIT.fin });
    }
  }
}

/** L'échelle choisie par le créateur : deux montants et des barreaux. `ombree` : elle se dresse au-dessus du sol. */
function echelleClassique(c: Ctx, niveau: number, ombree: boolean): void {
  c.save(); c.scale(1.06, 1.06);
  const [b, h, e0, e1] = [0.62, -0.72, 0.19, 0.27];
  const g = [0, PALETTE.bois, PALETTE.boisClair, '#a06c40', '#8f5a33'][niveau] as string;
  const montant = (s: number): Vec[] => (niveau === 1 ? [p(s * e0, b), p(s * 0.27, 0.2), p(s * 0.19, -0.25), p(s * e1, h)] : [p(s * e0, b), p(s * e1, h)]);
  const ep = [0, 0.085, 0.09, 0.13, 0.13][niveau]!;
  const tirer = (q: readonly Vec[], t: string, l: number): void => { c.strokeStyle = t; c.lineWidth = l; c.beginPath(); q.forEach((a, i) => (i ? c.lineTo(a.x, a.y) : c.moveTo(a.x, a.y))); c.stroke(); };
  if (ombree) { c.save(); c.translate(0.16, 0.12); for (const s of [-1, 1]) tirer(montant(s), alpha(PALETTE.fondOmbre, 0.45), ep); c.restore(); }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6; const y0 = b + (h - b) * t; const w = e0 + (e1 - e0) * t + 0.04;
    const biais = niveau === 1 ? Math.sin(i * 2.4) * 0.05 : 0;
    const q = [p(-w, y0 + biais), p(w, y0 - biais)];
    tirer(q, PALETTE.encre, ep * 0.85 + 0.035); tirer(q, eclaircir(g, 0.05 + 0.2 * t), ep * 0.85);
    tirer(q.map((a) => p(a.x, a.y - 0.015)), alpha(PALETTE.jour, 0.35), 0.016);
  }
  for (const s of [-1, 1]) {
    tirer(montant(s), PALETTE.encre, ep + 0.04); tirer(montant(s), g, ep); tirer(montant(s).map((a) => p(a.x - 0.015, a.y)), alpha(PALETTE.jour, 0.4), 0.02);
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6; const q = p(s * (e0 + (e1 - e0) * t), b + (h - b) * t);
      if (niveau === 1) { tirer([p(q.x - 0.06, q.y - 0.05), p(q.x + 0.06, q.y + 0.05)], PALETTE.encre, 0.055); tirer([p(q.x - 0.06, q.y - 0.05), p(q.x + 0.06, q.y + 0.05)], '#d9bd84', 0.03); tirer([p(q.x + 0.06, q.y - 0.05), p(q.x - 0.06, q.y + 0.05)], '#d9bd84', 0.03); }
      else { c.fillStyle = PALETTE.fer; c.beginPath(); c.arc(q.x, q.y, niveau === 2 ? 0.02 : 0.028, 0, 7); c.fill(); }
    }
  }
  if (niveau === 4) for (const s of [-1, 1]) { const q = [p(s * 0.4, 0.5), p(s * 0.47, -0.75)]; tirer(q, PALETTE.encre, 0.12); tirer(q, PALETTE.boisClair, 0.08); tirer(q.map((a) => p(a.x - 0.012, a.y)), alpha(PALETTE.jour, 0.5), 0.02); for (const a of q) dessinerPoteau(c, a, 0, 0.16, PALETTE.bois, 5); }
  c.restore();
}

/** Le plancher coupé net au-dessus d'une volée, bordé de quatre madriers. */
function bordDuTrou(c: Ctx, l: number, h: number): void {
  for (const [cx, cy, d, a] of [[0, -h / 2 - 0.05, l + 0.22, 0], [0, h / 2 + 0.05, l + 0.22, 0], [-l / 2 - 0.06, 0, h + 0.22, Math.PI / 2], [l / 2 + 0.06, 0, h + 0.22, Math.PI / 2]] as const) {
    const q = a ? rectangle(cx, cy, 0.13, d) : rectangle(cx, cy, d, 0.13);
    planches(c, q, { angle: a, teinte: PALETTE.boisClair, largeur: 0.14, longueur: 4, graine: 3 + Math.round(cx * 9) });
    biseau(c, q, 0.035, 0.9);
    contourEncre(c, q, { ep: TRAIT.moyen, graine: 2 });
  }
}
/** Vue d'en haut : ce qui descend se perd dans le noir, du pied vers la tête. */
function noircir(c: Ctx, forme: readonly Vec[], de: Vec, a: Vec): void {
  c.save();
  tracer(c, forme); c.clip();
  const g = c.createLinearGradient(a.x, a.y, de.x, de.y);
  g.addColorStop(0, '#120b0a00'); g.addColorStop(0.35, '#120b0a55'); g.addColorStop(1, '#120b0ae6');
  c.fillStyle = g;
  const z = Math.max(...forme.map((q) => Math.hypot(q.x, q.y))) + 0.1;
  c.fillRect(-z, -z, 2 * z, 2 * z);
  c.restore();
}
/** L'échelle d'une maison, toujours au même endroit d'un niveau à l'autre. `dessous` : elle sort d'un trou du plancher ; `dessus` : elle continue vers le haut. */
export function dessinerEchelle(c: Ctx, x: number, y: number, o: { niveau: number; dessous: boolean; dessus: boolean }): void {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  const trou = rectangle(0, 0, 0.98, 1.5);
  if (o.dessous) {
    ombreContact(c, rectangle(0, 0, 1.16, 1.68), 0.12, 0.5);
    c.fillStyle = '#120b0a'; tracer(c, trou); c.fill();
    if (!o.dessus) {
      // Elle s'arrête ici : on ne voit que sa tête.
      c.save(); tracer(c, trou); c.clip(); echelleClassique(c, o.niveau, false); c.restore();
      noircir(c, trou, p(0, 0.75), p(0, -0.75));
    }
    ombreInterne(c, trou, 0.16, 0.9);
    bordDuTrou(c, 0.98, 1.5);
  }
  if (!o.dessous || o.dessus) echelleClassique(c, o.niveau, !o.dessous);
  c.restore();
}
/** L'arrivée d'un escalier, vue du niveau où il mène. */
export function dessinerArrivee(c: Ctx, x: number, y: number, o: { forme: Forme; double: boolean; niveau: number }): void {
  const w = o.double ? 1.8 : 1;
  const f = o.forme === 'droit' ? [w, 2.9] as const : o.forme === 'rond' ? [o.double ? 3.3 : 2.3, o.double ? 3.3 : 2.3] as const : [w + 1.2, w + 1.2] as const;
  const forme = o.forme === 'rond' ? ovale(0, 0, f[0] / 2, f[0] / 2, 1, 0, 0, 40) : o.forme === 'droit' ? rectangle(0, 0, f[0], f[1]) : [p(-f[0] / 2, -f[1] / 2), p(f[0] / 2, -f[1] / 2), p(f[0] / 2, w - f[1] / 2), p(w - f[0] / 2, w - f[1] / 2), p(w - f[0] / 2, f[1] / 2), p(-f[0] / 2, f[1] / 2)];
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  c.fillStyle = '#120b0a'; tracer(c, forme); c.fill();
  c.save(); tracer(c, forme); c.clip();
  dessinerEscalier(c, 0, 0, o);
  c.restore();
  const [de, a] = o.forme === 'droit' ? [p(0, f[1] / 2), p(0, -f[1] / 2)] : o.forme === 'rond' ? [p(-f[0] / 2, f[0] / 2), p(f[0] / 2, -f[0] / 4)] : [p(-f[0] / 2, f[1] / 2), p(f[0] / 2, -f[1] / 2)];
  noircir(c, forme, de, a);
  ombreInterne(c, forme, 0.16, 0.8);
  if (o.forme === 'droit') bordDuTrou(c, f[0], f[1]);
  else { polyligneEncre(c, forme, { couleur: PALETTE.boisClair, ep: 0.12, graine: 3 }, true); contourEncre(c, forme, { ep: TRAIT.fin, graine: 2 }); }
  c.restore();
}
