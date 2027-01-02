import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, TRAIT, tracer } from './rendu/encre';
import { ovale, rectangle } from './rendu/formes';
import { dessinerPoteau } from './rendu/maison/murs';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { blocsPierre, planches, tissu } from './rendu/textures';
import { biseau, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Échelles (niveaux 1 à 4) et escaliers (niveaux 3 à 9), vus de dessus, avec les pinceaux du jeu. */
type Ctx = CanvasRenderingContext2D;
export type Forme = 'droit' | 'tournant' | 'rond';
export const NOMS_ECHELLES: Record<number, string> = { 1: 'Branches attachées', 2: 'Planches clouées', 3: 'Bois solide', 4: 'Bois solide, avec une rampe' };
export const NOMS_ESCALIERS: Record<number, string> = { 3: 'Bois simple', 4: 'Bois, avec une rampe', 5: 'Bois sculpté', 6: 'Pierre', 7: 'Pierre de taille', 8: 'Marbre', 9: 'Marbre et or, tapis rouge' };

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

/**
 * L'échelle de la maison, toujours au même endroit d'un étage à l'autre.
 * `dessous` : un trou dans le plancher, d'où elle sort ; `dessus` : elle continue vers le haut ; `fermee` : la trappe est rabattue sur le trou.
 */
export function dessinerEchelle(c: Ctx, x: number, y: number, o: { niveau: number; dessous: boolean; dessus: boolean; fermee: boolean }): void {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  const trou = rectangle(0, 0, 0.98, 1.5);
  if (o.dessous) {
    ombreContact(c, rectangle(0, 0, 1.16, 1.68), 0.12, 0.5);
    c.fillStyle = '#120b0a'; tracer(c, trou); c.fill();
  }
  const plein = (): void => echelleClassique(c, o.niveau, !o.dessous);
  if (!o.dessous) plein();
  else if (!o.dessus) {
    // Elle s'arrête ici : on ne voit que sa tête, et le reste se perd dans le noir.
    c.save(); tracer(c, trou); c.clip(); plein();
    const noir = c.createLinearGradient(0, -0.75, 0, 0.75); noir.addColorStop(0, '#120b0a00'); noir.addColorStop(0.35, '#120b0a55'); noir.addColorStop(1, '#120b0af0');
    c.fillStyle = noir; c.fillRect(-0.6, -0.8, 1.2, 1.6); c.restore();
  }
  if (o.dessous) {
    ombreInterne(c, trou, 0.16, 0.9);
    // Le plancher est coupé net, bordé de quatre madriers.
    for (const [cx, cy, l, a] of [[0, -0.8, 1.2, 0], [0, 0.8, 1.2, 0], [-0.55, 0, 1.72, Math.PI / 2], [0.55, 0, 1.72, Math.PI / 2]] as const) { const q = a ? rectangle(cx, cy, 0.13, l) : rectangle(cx, cy, l, 0.13); planches(c, q, { angle: a, teinte: PALETTE.boisClair, largeur: 0.14, longueur: 4, graine: 3 + Math.round(cx * 9) }); biseau(c, q, 0.035, 0.9); contourEncre(c, q, { ep: TRAIT.moyen, graine: 2 }); }
    if (o.dessus && !o.fermee) plein();
    const volet = o.fermee ? rectangle(0, 0, 0.98, 1.5) : rectangle(-1.02, 0, 0.72, 1.5);
    if (o.fermee) {
      planches(c, volet, { angle: Math.PI / 2, teinte: PALETTE.bois, largeur: 0.24, longueur: 4, graine: 12 }); biseau(c, volet, 0.05, 0.9); contourEncre(c, volet, { ep: TRAIT.moyen, graine: 6 });
      for (const yy of [-0.5, 0.5]) { const b = rectangle(0, yy, 0.94, 0.13); planches(c, b, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.14, longueur: 3, graine: 8 }); biseau(c, b, 0.03, 0.8); contourEncre(c, b, { ep: TRAIT.fin, graine: 3 }); }
      c.strokeStyle = PALETTE.encre; c.lineWidth = 0.085; c.beginPath(); c.arc(0.26, 0, 0.1, 0, 7); c.stroke(); c.strokeStyle = PALETTE.fer; c.lineWidth = 0.045; c.stroke();
    }
  }
  c.restore();
}

/** Cinq structures d'échelle, du pied (en bas de l'image) à la tête (en haut, plus près de l'œil). */
export const MODELES_ECHELLES = ['Marches plates', 'Un seul montant', 'Évasée', 'Croisillons', 'Tronc à encoches'] as const;
export function dessinerModeleEchelle(c: Ctx, x: number, y: number, modele: number, niveau: number, k = 1): void {
  const bois = ['#8a5a38', '#8a5a38', '#b98a55', '#a06c40', '#74391f'][niveau]!;
  const tirer = (q: readonly Vec[], l: number, t = bois): void => {
    const trait = (u: string, w: number, d = 0): void => { c.strokeStyle = u; c.lineWidth = w; c.beginPath(); q.forEach((a, i) => (i ? c.lineTo(a.x + d, a.y + d) : c.moveTo(a.x + d, a.y + d))); c.stroke(); };
    trait(PALETTE.encre, l + 0.045); trait(t, l); trait(alpha(PALETTE.jour, 0.42), l * 0.22, -l * 0.2);
  };
  const ombrer = (q: readonly Vec[], l: number): void => { c.save(); c.strokeStyle = alpha('#1a1030', 0.4); c.lineWidth = l; c.beginPath(); q.forEach((a, i) => { const h = (0.95 - a.y) / 1.9; const d = 0.05 + 0.24 * h; if (i) c.lineTo(a.x + d, a.y + d * 0.8); else c.moveTo(a.x + d, a.y + d * 0.8); }); c.stroke(); c.restore(); };
  const lien = (q: Vec): void => {
    // Ce qui tient les pièces : la corde, les clous, puis la cheville de fer et l'or.
    if (niveau === 1) for (const s of [-1, 1]) { tirer([p(q.x - 0.07, q.y - 0.05 * s), p(q.x + 0.07, q.y + 0.05 * s)], 0.03, '#d9bd84'); }
    else polygoneEncre(c, ovale(q.x, q.y, niveau === 4 ? 0.04 : 0.026, niveau === 4 ? 0.04 : 0.026, 1, 0, 0, 10), niveau === 4 ? PALETTE.or : PALETTE.fer, { ep: TRAIT.detail });
  };
  const plat = (cx: number, cy: number, l: number, h: number, angle: number, graine: number, t = bois): void => { const q = rectangle(cx, cy, l, h); planches(c, q, { angle, teinte: t, largeur: 0.2, longueur: 3, graine, usure: niveau < 3 ? 0.4 : 0.05 }); biseau(c, q, 0.03, 0.9); contourEncre(c, q, { ep: TRAIT.moyen, graine }); };
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const [B, H] = [0.95, -0.95];
  if (modele === 0) {
    // Deux larges planches de chant, et de vraies marches où poser le pied.
    for (const s of [-1, 1]) ombrer([p(s * 0.42, B), p(s * 0.46, H)], 0.14);
    for (let i = 0; i < 7; i++) { const yy = B - 0.14 - i * 0.265; ombreContact(c, rectangle(0, yy, 0.84, 0.2), 0.07, 0.55); plat(0, yy, 0.84, 0.2, 0, i + 3, eclaircir(bois, 0.04 + i * 0.03)); }
    for (const s of [-1, 1]) { plat(s * 0.45, 0, 0.11, 1.95, Math.PI / 2, 20 + s, assombrir(bois, 0.08)); for (let i = 0; i < 7; i++) lien(p(s * 0.45, B - 0.14 - i * 0.265)); }
  } else if (modele === 1) {
    // Un mât, et des barreaux qui le traversent.
    ombrer([p(0, B), p(0, H)], 0.18);
    for (let i = 0; i < 7; i++) { const yy = B - 0.2 - i * 0.265; const d = niveau === 1 ? Math.sin(i * 2.1) * 0.05 : 0; const q = [p(-0.42, yy + d), p(0.42, yy - d)]; ombrer(q, 0.08); tirer(q, 0.085, eclaircir(bois, 0.1)); for (const s of [-1, 1]) polygoneEncre(c, ovale(s * 0.43, yy - s * d, 0.055, 0.055, i, 0, 0, 12), eclaircir(bois, 0.28), { ep: TRAIT.fin }); }
    tirer(niveau === 1 ? [p(0.02, B), p(-0.04, 0.3), p(0.03, -0.4), p(0, H)] : [p(0, B), p(0, H)], 0.17);
    for (let i = 0; i < 7; i++) lien(p(0, B - 0.2 - i * 0.265));
  } else if (modele === 2) {
    // Large au pied, presque pointue en haut.
    const w = (t: number): number => 0.55 - 0.43 * t;
    for (const s of [-1, 1]) ombrer([p(s * w(0), B), p(s * w(1), H)], 0.11);
    for (let i = 0; i < 7; i++) { const t = 0.08 + i * 0.135; const yy = B + (H - B) * t; tirer([p(-w(t) - 0.03, yy), p(w(t) + 0.03, yy)], 0.075, eclaircir(bois, 0.12)); }
    for (const s of [-1, 1]) { tirer([p(s * w(0), B), p(s * w(1), H)], 0.11); for (let i = 0; i < 7; i++) { const t = 0.08 + i * 0.135; lien(p(s * w(t), B + (H - B) * t)); } }
    plat(0, H + 0.02, 0.36, 0.12, 0, 9, eclaircir(bois, 0.1));
  } else if (modele === 3) {
    // Des barreaux, et des croix de bois entre eux.
    for (const s of [-1, 1]) ombrer([p(s * 0.38, B), p(s * 0.38, H)], 0.11);
    for (let i = 0; i < 3; i++) { const [y0, y1] = [B - 0.1 - i * 0.58, B - 0.1 - (i + 1) * 0.58]; tirer([p(-0.36, y0), p(0.36, y1)], 0.055, assombrir(bois, 0.1)); tirer([p(0.36, y0), p(-0.36, y1)], 0.055, assombrir(bois, 0.1)); lien(p(0, (y0 + y1) / 2)); }
    for (let i = 0; i < 4; i++) tirer([p(-0.42, B - 0.1 - i * 0.58), p(0.42, B - 0.1 - i * 0.58)], 0.09, eclaircir(bois, 0.12));
    for (const s of [-1, 1]) { tirer([p(s * 0.38, B), p(s * 0.38, H)], 0.11); for (let i = 0; i < 4; i++) lien(p(s * 0.38, B - 0.1 - i * 0.58)); }
  } else {
    // Un seul gros tronc où l'on a taillé des marches.
    const t = [p(-0.25, B), p(0.25, B), p(0.29, 0.2), p(0.27, H), p(-0.27, H), p(-0.3, 0.1)];
    ombrer([p(0, B), p(0, H)], 0.5);
    planches(c, t, { angle: Math.PI / 2, teinte: bois, largeur: 0.16, longueur: 4, graine: 5, usure: niveau < 3 ? 0.6 : 0.1 }); biseau(c, t, 0.11, 1); contourEncre(c, t, { ep: TRAIT.fort, graine: 4 });
    for (let i = 0; i < 6; i++) { const yy = B - 0.24 - i * 0.29; const creux = [p(-0.21, yy + 0.07), p(0.21, yy + 0.07), p(0.25, yy - 0.08), p(-0.25, yy - 0.08)]; planches(c, creux, { angle: 0, teinte: eclaircir(bois, 0.34), largeur: 0.2, longueur: 2, graine: i }); ombreInterne(c, creux, 0.07, 0.55); contourEncre(c, creux, { ep: TRAIT.fin, graine: i }); if (niveau === 4) polyligneEncre(c, [p(-0.2, yy + 0.08), p(0.2, yy + 0.08)], { couleur: PALETTE.or, ep: 0.03, graine: i }); }
    polygoneEncre(c, ovale(0, H, 0.27, 0.11, 6, 0.06, 0, 22), eclaircir(bois, 0.4), { ep: TRAIT.moyen }); polygoneEncre(c, ovale(0, H, 0.13, 0.05, 7, 0.06, 0, 16), eclaircir(bois, 0.25), { ep: TRAIT.detail });
  }
  c.restore();
}
