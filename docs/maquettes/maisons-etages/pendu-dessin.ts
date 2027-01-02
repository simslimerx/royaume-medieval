import { METAUX } from './donnees/finitions';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, remplir, tracer } from './rendu/encre';
import { courbe, ovale, rectangle, rectangleArrondi } from './rendu/formes';
import type { Pendu } from './rendu/meubles/conserves';
import { provision } from './rendu/meubles/objets';
import { ferrure, filet, latte } from './rendu/meubles/outils';
import { poisson } from './rendu/meubles/reserves';
import { cercle, douelles } from './rendu/meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { paille, planches } from './rendu/textures';
import { biseau, bomber, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Le tonneau qui se vide et la viande pendue, vus d'en haut. Quarante dans un gros tonneau, dix-huit dans un petit, douze crochets. */
type Ctx = CanvasRenderingContext2D;
export type Dedans = 'vin' | 'biere' | 'viande' | 'poisson' | 'pommes';
export const [PLEIN_TONNEAU, CROCHETS] = [40, 12];
const BOIS = '#a5703f';
/** La tranche de lard du jeu, telle quelle. */
function lard(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, graine: number): void {
  const forme = rectangleArrondi(x, y, l, h, 0.02, angle);
  ombreContact(ctx, forme, 0.02, 0.5);
  remplir(ctx, forme, '#f0d3c2');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const v of [-0.2, 0.18]) filet(ctx, [{ x: -l * 0.45, y: v * h }, { x: 0, y: v * h + 0.006 }, { x: l * 0.45, y: v * h }], '#b8523f', h * 0.2);
  ctx.restore();
  contourEncre(ctx, forme, { ep: 0.018, graine });
}
/** Un morceau posé dans le tonneau : chacun est un peu différent. */
function morceau(c: Ctx, quoi: Dedans, x: number, y: number, a: number, k: number, i: number): void {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k);
  if (quoi === 'poisson') { ombreContact(c, ovale(0, 0, 0.12, 0.04, 1, 0, 0, 18), 0.035, 0.6); poisson(c, 0, 0, 0.285 - 0.04 * hacher(i, 71), 0, ['#8fa3ad', '#c98a78', '#a9b4a0', '#7f95a8'][i % 4]!, i); }
  else if (quoi === 'pommes') { const r = 0.056 + 0.008 * hacher(i, 72); const q = ovale(0, 0, r, r * 0.96, i, 0.03, 0, 20); const t = ['#c5352b', '#d4a63a', '#8fae3f', '#b8432f'][i % 4]!; ombreContact(c, q, 0.035, 0.6); remplir(c, q, t); bomber(c, q, 0.7); remplir(c, ovale(-r * 0.35, -r * 0.4, r * 0.3, r * 0.2, 1, 0, -0.6, 10), alpha('#fff6e0', 0.55)); filet(c, [{ x: 0, y: 0 }, { x: 0.012, y: -0.022 }], '#3a2416', 0.011); contourEncre(c, q, { ep: 0.014, graine: i }); }
  else if (i % 4 === 1) lard(c, 0, 0, 0.17, 0.08, 0, i);
  else if (i % 4 === 3) { for (const s of [-1, 0, 1]) { const q = ovale(s * 0.062, s ? 0.008 : -0.008, 0.038, 0.026, i + s, 0.05, s * 0.2, 16); ombreContact(c, q, 0.02, 0.55); remplir(c, q, s ? '#a24a34' : '#b8623f'); bomber(c, q, 0.6); contourEncre(c, q, { ep: 0.013, graine: i }); } }
  else provision(c, 0, 0, 0.165, 'jambon', i);
  c.restore();
}
/** L'intérieur d'un tonneau ouvert, de rayon `R` : les douves mouillées, le fond, et ce qui reste dedans, couche par couche. */
function interieur(c: Ctx, R: number, quoi: Dedans, n: number, places: number): void {
  const part = n / places; const rond = (k: number): Vec[] => ovale(0, 0, R * k, R * k, 1, 0, 0, 48); const bord = rond(1); const FOND = 0.62;
  c.save(); tracer(c, bord); c.clip();
  remplir(c, bord, assombrir(BOIS, 0.5));
  // Les douves du dedans descendent vers le fond ; celles que la lumière touche sont plus claires.
  for (let i = 0; i < 24; i++) {
    const [a, b] = [(i / 24) * 6.283, ((i + 1) / 24) * 6.283]; const p = (u: number, r: number): Vec => ({ x: Math.cos(u) * R * r, y: Math.sin(u) * R * r });
    const q = [p(a, 1.02), p(b, 1.02), p(b, FOND), p(a, FOND)]; const clair = 0.5 + 0.5 * Math.cos(a - 0.9); remplir(c, q, assombrir(BOIS, 0.62 - 0.3 * clair - 0.06 * hacher(i, 80))); filet(c, [p(a, 1.02), p(a, FOND)], alpha(PALETTE.encre, 0.7), 0.009);
    filet(c, [p((a + b) / 2, 0.97), p((a + b) / 2 + 0.03, FOND + 0.08)], alpha('#d9a870', 0.12 * clair), 0.01);
  }
  const fond = rond(FOND); planches(c, fond, { teinte: assombrir(BOIS, 0.42), largeur: 0.1, longueur: 2, graine: 8 }); ombreInterne(c, fond, 0.05, 0.7); contourEncre(c, fond, { ep: 0.012, graine: 2 });
  for (const k of [0.84, 0.72]) filet(c, rond(k), alpha('#15100e', 0.35), 0.012, true);
  if (quoi === 'vin' || quoi === 'biere') {
    const vin = quoi === 'vin'; const teinte = vin ? '#8a2038' : '#cf8a2b';
    // La marque des niveaux d'avant, sur le bois.
    if (part < 0.95) for (let i = 0; i < 5; i++) { const k = FOND + 0.02 + 0.36 * (part + (1 - part) * ((i + 1) / 6)); filet(c, rond(k), alpha(vin ? '#5a1426' : '#8a5a1c', 0.5 - 0.07 * i), 0.012, true); }
    if (n) {
      const f = FOND + 0.36 * part; const r = R * f; const eau = rond(f); remplir(c, eau, assombrir(teinte, 0.34 * (1 - part)));
      c.save(); tracer(c, eau); c.clip();
      const g = c.createRadialGradient(-r * 0.3, -r * 0.35, 0, 0, 0, r); g.addColorStop(0, alpha(vin ? '#c2455f' : '#f0bb5a', 0.6)); g.addColorStop(0.55, alpha(teinte, 0)); g.addColorStop(1, alpha('#1a080c', 0.55)); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
      for (const [k, x] of [[0.3, 0.1], [0.46, 0.1], [0.64, 0.1]] as const) filet(c, ovale(x * r, x * r, r * k, r * k * 0.94, 1, 0, 0, 36), alpha(vin ? '#e0788c' : '#ffe0a0', 0.2), 0.011, true);
      const mousse = vin ? 16 : 120; for (let i = 0; i < mousse; i++) { const a = hacher(i, 2) * 6.283; const d = vin ? 0.9 + 0.08 * hacher(i, 3) : 1 - 0.38 * hacher(i, 3) ** 1.6; const s = (vin ? 0.007 : 0.011) + (vin ? 0.006 : 0.017) * hacher(i, 4); const q = ovale(Math.cos(a) * d * r, Math.sin(a) * d * r, s, s * 0.9, 1, 0, 0, 12); remplir(c, q, alpha(vin ? '#d98a9a' : '#fff1cc', vin ? 0.7 : 0.9)); if (!vin && i % 3 === 0) filet(c, q, alpha('#a8701f', 0.5), 0.005, true); }
      for (const [a, d, l] of [[-2.45, 0.68, 0.42], [-2.2, 0.48, 0.26]] as const) filet(c, courbe([-l, 0, l].map((u) => ({ x: Math.cos(a + u) * r * d, y: Math.sin(a + u) * r * d })), 8), alpha('#fff6e6', 0.6), 0.02);
      c.restore(); contourEncre(c, eau, { ep: 0.012, graine: 2 });
    }
  } else {
    // Dix par couche dans un gros, six dans un petit. Chaque couche couvre celle d'avant et monte vers le bord.
    const par = places > 20 ? 10 : 6; const couches = Math.ceil(places / par); const k = R / (places > 20 ? 0.27 : 0.235);
    const sel = quoi !== 'pommes';
    if (sel && n) remplir(c, rond(FOND + 0.05), '#d8d2c2'); else if (n) paille(c, rond(FOND), { graine: 3, teinte: '#c9a65a', desordre: 0.9 });
    for (let e = 0; e * par < n; e++) {
      const haut = e / Math.max(1, couches - 1); const etend = 0.5 + 0.28 * haut;
      if (e) { remplir(c, bord, alpha('#160c08', quoi === 'poisson' ? 0.15 : 0.22)); if (sel) for (let i = 0; i < 26; i++) { const a = hacher(e, i, 81) * 6.283; const d = R * (0.6 + 0.3 * haut) * Math.sqrt(hacher(e, i, 82)); remplir(c, ovale(Math.cos(a) * d, Math.sin(a) * d, 0.009, 0.008, 1, 0, 0, 6), alpha('#f6f1e4', 0.75)); } }
      for (let j = 0; j < par && e * par + j < n; j++) { const i = e * par + j; const dehors = j < par - 3; const a = dehors ? (j / (par - 3)) * 6.283 + e * 0.47 : ((j - par + 3) / 3) * 6.283 + e * 0.9; const d = R * etend * (dehors ? 1 : 0.34); morceau(c, quoi, Math.cos(a) * d, Math.sin(a) * d, a + 1.35 + (hacher(i, 83) - 0.5) * 0.9, k * (0.86 + 0.2 * haut), i); }
    }
  }
  ombreInterne(c, bord, 0.06 + 0.07 * (1 - part), 0.6);
  c.restore(); contourEncre(c, bord, { ep: 0.022, graine: 2 });
}
/** Un tonneau debout, ouvert. */
export function dessinerTonneau(c: Ctx, x: number, y: number, quoi: Dedans, n: number, k: number, o: { R?: number; couvercle?: boolean; places?: number } = {}): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const R = o.R ?? 0.36;
  if (o.couvercle !== false) {
    const q = ovale(-R * 0.98, R * 0.92, 0.215, 0.195, 2, 0, 0.3, 36); ombreContact(c, q, 0.06, 0.5); planches(c, q, { teinte: eclaircir(BOIS, 0.08), largeur: 0.1, longueur: 2, graine: 3, angle: 0.4 }); biseau(c, q, 0.014, 0.9); contourEncre(c, q, { ep: 0.022, graine: 3 });
    const b = rectangleArrondi(-R * 0.98, R * 0.92, 0.3, 0.05, 0.01, 0.4 + Math.PI / 2); ombreContact(c, b, 0.02, 0.5); planches(c, b, { teinte: eclaircir(BOIS, 0.2), largeur: 0.06, longueur: 2, graine: 5, angle: 0.4 + Math.PI / 2 }); contourEncre(c, b, { ep: 0.014, graine: 4 });
  }
  const tour = ovale(0, 0, R, R, 1, 0, 0, 48);
  ombreContact(c, tour, 0.13, 0.6);
  douelles(c, R, R, 0, 0.05, 24, eclaircir(BOIS, 0.06), 5, 1); cercle(c, R, R, 0.034, 0.026, METAUX.fer, 6); douelles(c, R, R, 0.056, 0.082, 24, eclaircir(BOIS, 0.28), 5, 0.35);
  for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2; remplir(c, ovale(Math.cos(a) * (R - 0.034), Math.sin(a) * (R - 0.034), 0.008, 0.008, 1, 0, 0, 8), '#c9c7d0'); }
  interieur(c, R - 0.082, quoi, n, o.places ?? PLEIN_TONNEAU);
  contourEncre(c, tour, { ep: 0.03, graine: 5 });
  c.restore();
}
/** Le gros tonneau couché sur son berceau, robinet vers la pièce. Vin et bière seulement. Une trappe vitrée, dessus, laisse voir dedans. */
export function dessinerRobinet(c: Ctx, x: number, y: number, quoi: Dedans, n: number, k: number): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const part = n / PLEIN_TONNEAU; const vin = quoi !== 'biere'; const teinte = vin ? '#8a2038' : '#cf8a2b';
  const [L, V, B] = [0.95, 0.4, 0.31]; const large = (u: number): number => B + (V - B) * (1 - u * u);
  const bande = (u0: number, u1: number, e = 0): Vec[] => { const s = Array.from({ length: 15 }, (_, i) => u0 + ((u1 - u0) * i) / 14); return [...s.map((u) => ({ x: -(large(u) + e), y: (u * L) / 2 })).reverse(), ...s.map((u) => ({ x: large(u) + e, y: (u * L) / 2 }))]; };
  // Le berceau : deux longerons, deux traverses, et des cales contre le flanc.
  for (const s of [-1, 1]) { const q = rectangle(s * 0.27, 0, 0.1, L + 0.2); ombreContact(c, q, 0.09, 0.5); planches(c, q, { angle: Math.PI / 2, teinte: '#6a4128', largeur: 0.1, longueur: 2, graine: 3 }); contourEncre(c, q, { ep: 0.02, graine: 3 }); }
  for (const s of [-0.62, 0.62]) { const q = rectangle(0, (s * L) / 2, 1.02, 0.12); ombreContact(c, q, 0.08, 0.5); planches(c, q, { angle: 0, teinte: '#7a4e30', largeur: 0.12, longueur: 2, graine: 6 }); biseau(c, q, 0.014, 0.9); contourEncre(c, q, { ep: 0.024, graine: 5 }); for (const e of [-1, 1]) { const w = large(s); const cale = [{ x: e * (w + 0.005), y: (s * L) / 2 - 0.05 }, { x: e * (w + 0.11), y: (s * L) / 2 - 0.035 }, { x: e * (w + 0.11), y: (s * L) / 2 + 0.035 }, { x: e * (w + 0.005), y: (s * L) / 2 + 0.05 }]; ombreContact(c, cale, 0.03, 0.5); polygoneEncre(c, cale, '#a9774a', { ep: 0.016, graine: 2 }); } }
  // Le robinet de laiton et le seau qui attend dessous.
  const yr = L / 2; const seau = ovale(0, yr + 0.27, 0.15, 0.15, 1, 0, 0, 36); ombreContact(c, seau, 0.08, 0.55); douelles(c, 0.15, 0.15, 0, 0.032, 14, '#b98a58', 4, 0.6);
  c.save(); c.translate(0, yr + 0.27); cercle(c, 0.15, 0.15, 0.014, 0.014, METAUX.fer, 3); c.restore();
  c.save(); c.translate(0, yr + 0.27); douelles(c, 0.15, 0.15, 0, 0.034, 14, '#b98a58', 4, 0.6); cercle(c, 0.15, 0.15, 0.012, 0.014, METAUX.fer, 3); const se = ovale(0, 0, 0.116, 0.116, 1, 0, 0, 32); remplir(c, se, assombrir(teinte, 0.12)); ombreInterne(c, se, 0.04, 0.6); filet(c, courbe([{ x: -0.075, y: -0.01 }, { x: -0.055, y: -0.055 }, { x: -0.01, y: -0.075 }], 6), alpha('#fff6e6', 0.6), 0.012); contourEncre(c, se, { ep: 0.012, graine: 2 }); contourEncre(c, ovale(0, 0, 0.15, 0.15, 1, 0, 0, 36), { ep: 0.02, graine: 2 }); c.restore();
  const flanc = bande(-1, 1); ombreContact(c, flanc, 0.13, 0.62);
  c.save(); tracer(c, flanc); c.clip(); remplir(c, flanc, BOIS);
  // Les douves, larges au milieu et serrées sur les côtés : un vrai rond vu de dessus.
  const N = 13; const us = Array.from({ length: 19 }, (_, i) => (i / 18) * 2 - 1); const pos = (i: number): number => Math.sin(((i / N) * 2 - 1) * (Math.PI / 2));
  for (let i = 0; i < N; i++) { const [a, b] = [pos(i), pos(i + 1)]; const q = [...us.map((u) => ({ x: a * large(u), y: (u * L) / 2 })), ...us.map((u) => ({ x: b * large(u), y: (u * L) / 2 })).reverse()]; const m = (a + b) / 2; const jour = Math.max(-0.5, 0.28 - Math.abs(m + 0.28) * 0.75); const t = jour > 0 ? eclaircir(BOIS, jour * 0.8) : assombrir(BOIS, -jour); remplir(c, q, hacher(i, 84) > 0.5 ? t : assombrir(t, 0.07)); for (let v = 0; v < 3; v++) { const z = a + (b - a) * (0.2 + 0.3 * v + 0.1 * hacher(i, v, 85)); const [d, e] = [hacher(i, v, 86) * 1.2 - 1, 0.4 + 0.5 * hacher(i, v, 87)]; filet(c, [0, 0.5, 1].map((s) => ({ x: z * large(d + e * s), y: ((d + e * s) * L) / 2 })), alpha('#4a2a16', 0.3), 0.007); } filet(c, us.map((u) => ({ x: a * large(u), y: (u * L) / 2 })), alpha(PALETTE.encre, 0.75), 0.011); }
  // Six cercles de fer, rivetés.
  for (const u of [-0.93, -0.7, -0.5, 0.5, 0.7, 0.93]) { const q = bande(u - 0.045, u + 0.045, 0.01); remplir(c, q, '#55535e'); const g = c.createLinearGradient(-V, 0, V, 0); g.addColorStop(0, '#1a182099'); g.addColorStop(0.33, '#e6e4f066'); g.addColorStop(0.55, '#55535e00'); g.addColorStop(1, '#1a1820b0'); c.fillStyle = g; c.fillRect(-V - 0.05, (u * L) / 2 - 0.03, 2 * V + 0.1, 0.06); contourEncre(c, q, { ep: 0.014, graine: 2 }); for (const v of [-0.05, 0.05]) remplir(c, ovale(0.3 * large(u) + v, (u * L) / 2, 0.009, 0.009, 1, 0, 0, 8), '#cfcdd8'); }
  c.restore(); contourEncre(c, flanc, { ep: 0.032, graine: 4 });
  // La trappe vitrée : on voit les douves du fond, puis le vin ou la bière qui baisse.
  const [tl, th] = [0.3, 0.4]; const cadre = rectangleArrondi(0, 0, tl + 0.07, th + 0.07, 0.05); ombreContact(c, cadre, 0.03, 0.5); polygoneEncre(c, cadre, '#c9973f', { ep: 0.018, graine: 2 }); biseau(c, cadre, 0.014, 1);
  const vitre = rectangleArrondi(0, 0, tl, th, 0.035); c.save(); tracer(c, vitre); c.clip(); remplir(c, vitre, '#2c1a11');
  for (let i = -5; i < 6; i++) { const w = Math.sin(i / 5.5); filet(c, [{ x: w * tl * 0.62, y: -th }, { x: w * tl * 0.62, y: th }], alpha('#7a5232', 0.55), 0.011); }
  if (n) {
    // Dans un tonneau couché, la surface est plus étroite quand il est presque vide.
    const w = Math.max(0.07, tl * (0.3 + 0.85 * Math.sqrt(part))); const eau = rectangleArrondi(0, 0, w, th + 0.1, 0.02); remplir(c, eau, assombrir(teinte, 0.4 * (1 - part)));
    c.save(); tracer(c, eau); c.clip(); const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, alpha('#12060a', 0.5)); g.addColorStop(0.35, alpha(vin ? '#d0566f' : '#ffd27a', 0.45)); g.addColorStop(1, alpha('#12060a', 0.5)); c.fillStyle = g; c.fillRect(-tl, -th, 2 * tl, 2 * th);
    for (let i = 0; i < (vin ? 12 : 60); i++) { const s = 0.005 + (vin ? 0.004 : 0.01) * hacher(i, 91); const bordure = hacher(i, 92) < 0.5 ? -1 : 1; remplir(c, ovale(bordure * (w / 2 - 0.05 * hacher(i, 93) ** 2), (hacher(i, 94) - 0.5) * th, s, s, 1, 0, 0, 10), alpha(vin ? '#e59aaa' : '#fff1cc', 0.85)); } c.restore();
    for (const s of [-1, 1]) filet(c, [{ x: (s * w) / 2, y: -th }, { x: (s * w) / 2, y: th }], alpha(PALETTE.encre, 0.8), 0.01);
  }
  ombreInterne(c, vitre, 0.05 + 0.04 * (1 - part), 0.6);
  for (const [a, b] of [[-0.1, 0.05], [-0.04, 0.025]] as const) filet(c, [{ x: a, y: th * 0.34 }, { x: a + 0.1, y: -th * 0.36 }], alpha('#ffffff', 0.22), b);
  c.restore(); contourEncre(c, vitre, { ep: 0.014, graine: 2 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) remplir(c, ovale(sx * (tl / 2 + 0.012), sy * (th / 2 + 0.012), 0.009, 0.009, 1, 0, 0, 8), '#6a4a18');
  // La jauge : un tube de verre le long du flanc, un trait tous les dix.
  const jx = 0.245; const jh = 0.44; const tube = rectangleArrondi(jx, 0, 0.042, jh, 0.02); ombreContact(c, tube, 0.02, 0.5); remplir(c, tube, '#e9e6da'); if (n) { const h = (jh - 0.02) * part; remplir(c, rectangleArrondi(jx, (jh - 0.02) / 2 - h / 2, 0.026, h, Math.min(0.012, h / 2)), teinte); }
  for (let i = 1; i < 4; i++) { const yy = jh / 2 - 0.01 - ((jh - 0.02) * i) / 4; filet(c, [{ x: jx - 0.02, y: yy }, { x: jx + 0.02, y: yy }], PALETTE.encre, 0.008); } contourEncre(c, tube, { ep: 0.014, graine: 1 });
  // La bonde de liège.
  const bonde = ovale(0, -0.315, 0.036, 0.036, 1, 0.02, 0, 20); ombreContact(c, bonde, 0.02, 0.6); polygoneEncre(c, bonde, '#d9ab70', { ep: 0.014, graine: 2 });
  // Le robinet par-dessus : le corps, la clef en croix, le bec au-dessus du seau.
  const OR = '#e0ac45'; const corps = rectangleArrondi(0, yr + 0.09, 0.062, 0.24, 0.018); ombreContact(c, corps, 0.05, 0.55); polygoneEncre(c, corps, OR, { ep: 0.018, graine: 2 }); filet(c, [{ x: -0.014, y: yr }, { x: -0.014, y: yr + 0.18 }], '#fff0b8', 0.01);
  const col = rectangleArrondi(0, yr + 0.005, 0.11, 0.045, 0.012); polygoneEncre(c, col, '#b98226', { ep: 0.016, graine: 2 }); const clef = rectangleArrondi(0, yr + 0.085, 0.2, 0.042, 0.02); ombreContact(c, clef, 0.03, 0.55); polygoneEncre(c, clef, OR, { ep: 0.016, graine: 3 }); for (const s of [-1, 1]) polygoneEncre(c, ovale(s * 0.1, yr + 0.085, 0.029, 0.029, 1, 0, 0, 18), OR, { ep: 0.014 }); polygoneEncre(c, ovale(0, yr + 0.085, 0.026, 0.026, 1, 0, 0, 18), '#f4d27a', { ep: 0.012 });
  if (n) remplir(c, ovale(0, yr + 0.235, 0.014, 0.02, 1, 0, 0, 12), teinte);
  c.restore();
}
export const PENDUS: readonly Pendu[] = ['jambon', 'saucisses', 'lard', 'jambon', 'jambon', 'saucisses', 'lard', 'jambon', 'saucisses', 'jambon', 'lard', 'jambon'];
/** Un quartier pendu, vu d'en haut : on voit son dessus, la ficelle au milieu, et son ombre loin dessous. Centré sur le crochet. */
export function pendu(c: Ctx, x: number, y: number, i: number, k = 1): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const genre = PENDUS[i % PENDUS.length]!; const a = (hacher(i, 41) - 0.5) * 1.2;
  c.save(); c.filter = 'blur(2px)'; c.fillStyle = alpha('#1a1030', 0.34); c.beginPath(); c.ellipse(0.09, 0.15, 0.115, 0.095, a, 0, 7); c.fill(); c.restore();
  c.rotate(a);
  if (genre === 'jambon') {
    const q = ovale(0, 0.012, 0.125, 0.1, i, 0.05, 0, 30); ombreContact(c, q, 0.03, 0.5); remplir(c, q, '#8f3b2a'); bomber(c, q, 0.7);
    remplir(c, ovale(-0.008, 0.002, 0.083, 0.062, i + 1, 0.06, 0, 24), '#b9573c'); contourEncre(c, q, { ep: 0.018, graine: i });
    for (let j = 0; j < 5; j++) { const b = j * 1.257 + i; filet(c, [{ x: Math.cos(b) * 0.04, y: Math.sin(b) * 0.032 }, { x: Math.cos(b) * 0.1, y: Math.sin(b) * 0.078 }], alpha('#5f2117', 0.55), 0.008); }
    polygoneEncre(c, ovale(0, 0, 0.03, 0.027, 2, 0.05, 0, 14), '#efe2c4', { ep: 0.012 });
  } else if (genre === 'saucisses') {
    for (let j = 0; j < 7; j++) { const b = (j / 7) * 6.283; const q = ovale(Math.cos(b) * 0.076, Math.sin(b) * 0.066, 0.037, 0.034, j, 0.05, 0, 16); ombreContact(c, q, 0.02, 0.55); remplir(c, q, j % 2 ? '#a24a34' : '#b8623f'); bomber(c, q, 0.7); filet(c, [{ x: 0, y: 0 }, { x: Math.cos(b) * 0.05, y: Math.sin(b) * 0.045 }], '#c9a873', 0.008); contourEncre(c, q, { ep: 0.014, graine: j }); }
  } else {
    const q = rectangleArrondi(0, 0, 0.25, 0.085, 0.02); ombreContact(c, q, 0.03, 0.5); remplir(c, q, '#f0d3c2');
    for (const v of [-0.018, 0.016]) filet(c, [{ x: -0.115, y: v }, { x: 0, y: v + 0.005 }, { x: 0.115, y: v }], '#b8523f', 0.015);
    filet(c, [{ x: -0.12, y: -0.037 }, { x: 0.12, y: -0.037 }], '#8a5a3a', 0.012); contourEncre(c, q, { ep: 0.018, graine: i });
  }
  c.restore();
}
/** Le crochet vu d'en haut : un anneau de fer passé autour de la barre. */
export function anneauCrochet(c: Ctx, x: number, y: number, a: number): void {
  c.save(); c.translate(x, y); c.rotate(a); c.lineCap = 'round';
  filet(c, [{ x: 0, y: -0.042 }, { x: 0, y: 0.042 }], PALETTE.encre, 0.036); filet(c, [{ x: 0, y: -0.038 }, { x: 0, y: 0.038 }], '#a9a7b0', 0.018); c.restore();
}
/** La barre à crochets, un crochet par quartier, à un pied du mur. `x`, `y` : le milieu de la barre. */
export function dessinerCrochets(c: Ctx, x: number, y: number, n: number, k: number): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const l = 2.5; const pas = (l - 0.14) / CROCHETS; const ici = (i: number): number => (i - (CROCHETS - 1) / 2) * pas;
  for (let i = 0; i < n; i++) pendu(c, ici(i), 0, i, 0.88);
  for (const s of [-1, 1]) ferrure(c, s * (l / 2 - 0.1), -0.13, 0.28, 0.05, { angle: Math.PI / 2, couleur: METAUX.fer, graine: 3 + s });
  latte(c, 0, 0, l, 0.05, '#8a5230', { graine: 4, usure: 0.5, ep: 0.02, relief: 1 });
  for (let i = 0; i < CROCHETS; i++) anneauCrochet(c, ici(i), 0, 0);
  c.restore();
}
