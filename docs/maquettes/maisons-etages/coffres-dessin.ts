import { hacher } from './rendu/alea';
import { envPourHeure } from './rendu/env';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, remplir, TRAIT } from './rendu/encre';
import { filet, onduler } from './rendu/meubles/outils';
import { monceau } from './rendu/meubles/coffres';
import { creerMeuble } from './rendu/meubles';
import { dorure, gemme, metal, perles } from './rendu/meubles/ornements';
import { bourse } from './rendu/meubles/papeterie';
import { coupe } from './rendu/meubles/vaisselle';
import { PIERRES } from './donnees/finitions';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { alpha, melanger } from './rendu/palette';
import { ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Les coffres du jeu, ouverts ou fermés, qui se remplissent ; et l'or que l'on entasse par terre. */
type Ctx = CanvasRenderingContext2D;
const env = { ...envPourHeure(13), pxParM: 56 };
/** Les contenances sont celles du jeu. `l`, `h` : la taille du meuble, en mètres. */
const COFFRES = [{ type: 'coffre_serrure', garde: 1500, l: 0.9, h: 0.55, x: 0.95 }, { type: 'coffre_cloute', garde: 4000, l: 1, h: 0.6, x: 2.7 }, { type: 'coffre_fort', garde: 10000, l: 1, h: 0.7, x: 4.5 }] as const;
const OR = '#e2ae3a';
const K = 1.55;

/** Combien va dans chaque coffre, du plus petit au plus grand, et combien reste par terre. */
export function repartir(or: number, parTerre: boolean): { coffres: number[]; terre: number } {
  let reste = or;
  const coffres = COFFRES.map((q) => { const n = parTerre ? 0 : Math.min(reste, q.garde); reste -= n; return n; });
  return { coffres, terre: reste };
}
/** Ce qui se mêle aux pièces, à partir de quelle part du coffre on le voit. Plus le coffre est riche, plus c'est varié. */
type Tresor = [des: number, x: number, y: number, dessiner: (c: Ctx, x: number, y: number) => void];
export const anneau = (pierre?: string, metal: string = OR) => (c: Ctx, x: number, y: number): void => { ombreContact(c, ovale(x, y, 0.036, 0.036, 1, 0, 0, 18), 0.02, 0.5); dorure(c, ovale(x, y, 0.032, 0.032, 1, 0, 0, 22), metal, 0.013, true); if (pierre) gemme(c, x, y - 0.034, 0.02, pierre, metal); };
export const pierre = (t: string, r = 0.034) => (c: Ctx, x: number, y: number): void => { ombreContact(c, ovale(x, y, r, r, 1, 0, 0, 14), 0.02, 0.6); gemme(c, x, y, r, t); };
export const collier = (c: Ctx, x: number, y: number): void => { const q = Array.from({ length: 22 }, (_, i) => ({ x: x + Math.cos(i * 0.2856) * 0.1, y: y + Math.sin(i * 0.2856) * 0.055 + 0.012 * Math.sin(i) })); ombreContact(c, q, 0.02, 0.4); perles(c, q, 0.026, 0.0125, '#f4ecdc'); };
const chaine = (c: Ctx, x: number, y: number): void => { const q = Array.from({ length: 16 }, (_, i) => ({ x: x - 0.11 + i * 0.0147, y: y + 0.03 * Math.sin(i * 0.8) })); dorure(c, q, '#f0cf6a', 0.014); gemme(c, q[15]!.x, q[15]!.y, 0.024, PIERRES.rubis, OR); };
export const calice = (c: Ctx, x: number, y: number): void => coupe(c, x, y, 0.058, OR, 4);
/** Un lingot vu d'en haut : un pain d'or aux quatre flancs inclinés, chacun éclairé selon son côté, et la marque frappée dessus. */
export function barre(c: Ctx, x: number, y: number, L: number, a: number, g: number, haut = 0.07): void {
  const W = L * 0.4; const e = L * 0.085; const ep = L * 0.026;
  const de = (px: number, py: number): Vec => ({ x: x + px * Math.cos(a) - py * Math.sin(a), y: y + px * Math.sin(a) + py * Math.cos(a) });
  const coins = (l: number, h: number): Vec[] => [de(-l / 2, -h / 2), de(l / 2, -h / 2), de(l / 2, h / 2), de(-l / 2, h / 2)];
  const bas = rectangleArrondi(x, y, L, W, L * 0.03, a); ombreContact(c, bas, haut, 0.6); remplir(c, bas, '#c98d22');
  const [B, H] = [coins(L * 0.985, W * 0.97), coins(L - e * 2, W - e * 2)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4; const n = a + (i - 1) * Math.PI / 2; // La normale du flanc : haut, droite, bas, gauche.
    const jour = Math.cos(n) * -0.6 + Math.sin(n) * -0.8;
    remplir(c, [B[i]!, B[j]!, H[j]!, H[i]!], jour > 0 ? melanger('#e0a630', '#fff0a8', jour) : melanger('#e0a630', '#84500f', -jour));
  }
  const dessus = rectangleArrondi(x, y, L - e * 2, W - e * 2, L * 0.02, a); metal(c, dessus, '#f0c044', g, { ep: ep * 0.45, relief: L * 0.014 });
  for (let i = 0; i < 4; i++) filet(c, [B[i]!, H[i]!], alpha('#6b3f0c', 0.55), ep * 0.4);
  // La marque : un cadre en creux, et une couronne entre deux points.
  const creux = (q: Vec[], ferme = false): void => { filet(c, q.map((p) => ({ x: p.x + ep * 0.3, y: p.y + ep * 0.35 })), alpha('#fff6cc', 0.85), ep * 0.55, ferme); filet(c, q, '#8a5512', ep * 0.6, ferme); };
  creux(rectangleArrondi(x, y, L * 0.44, W * 0.5, L * 0.03, a), true);
  const k = L * 0.085; creux([[-1, 0.6], [-1.15, -0.5], [-0.5, 0], [0, -0.75], [0.5, 0], [1.15, -0.5], [1, 0.6]].map(([u, v]) => de(u! * k, v! * k)), true);
  for (const s of [-1, 1]) { const p = de(s * L * 0.3, 0); remplir(c, ovale(p.x, p.y, L * 0.018, L * 0.018, 1, 0, 0, 10), '#8a5512'); }
  contourEncre(c, bas, { ep, graine: g });
}
export const lingot = (a: number) => (c: Ctx, x: number, y: number): void => barre(c, x, y, 0.16, a, 5, 0.025);
const sac = (c: Ctx, x: number, y: number): void => bourse(c, x, y, 0.07, 0.2, '#8b5a35', 6);
export const couronne = (c: Ctx, x: number, y: number): void => { const q = ovale(x, y, 0.085, 0.07, 2, 0, 0, 30); ombreContact(c, q, 0.03, 0.55); dorure(c, q, OR, 0.03, true); for (let i = 0; i < 6; i++) { const a = i * 1.047; gemme(c, x + Math.cos(a) * 0.085, y + Math.sin(a) * 0.07, 0.019, [PIERRES.rubis, PIERRES.lapis, PIERRES.emeraude][i % 3]!, OR); } };
const ARGENT = '#c9ccd6';
const TRESORS: readonly (readonly Tresor[])[] = [
  [[0.3, 0.16, 0.02, anneau(undefined, ARGENT)], [0.55, -0.2, -0.02, anneau()], [0.8, 0.02, 0.05, sac]],
  [[0.12, -0.05, 0.02, anneau(undefined, ARGENT)], [0.25, 0.14, -0.02, anneau(PIERRES.lapis)], [0.38, -0.24, 0.02, collier], [0.5, 0.29, 0.05, calice], [0.62, 0.03, -0.06, pierre(PIERRES.emeraude, 0.026)], [0.74, 0.12, 0.07, chaine], [0.86, -0.08, 0.07, anneau(PIERRES.rubis)], [0.95, -0.36, -0.06, pierre(PIERRES.lapis, 0.026)]],
  [[0.06, 0.02, 0.03, pierre(PIERRES.diamant)], [0.13, -0.14, 0, anneau(PIERRES.lapis)], [0.2, 0.18, -0.04, pierre(PIERRES.rubis)], [0.28, -0.28, 0.05, lingot(0.3)], [0.36, 0.3, 0.06, collier], [0.44, -0.05, -0.08, pierre(PIERRES.emeraude)], [0.52, -0.27, -0.03, lingot(-0.25)], [0.6, 0.09, 0.08, pierre(PIERRES.diamant, 0.042)], [0.68, 0.32, -0.07, calice], [0.76, -0.14, 0.09, pierre(PIERRES.lapis)], [0.84, 0.05, -0.02, couronne], [0.91, -0.39, -0.08, pierre(PIERRES.rubis, 0.03)], [0.97, 0.2, 0.1, pierre(PIERRES.diamant, 0.036)]],
];
/** Les pièces ne bougent pas d'une image à l'autre : c'est le bord du tas qui avance. */
function contenu(c: Ctx, l: number, h: number, part: number, g: number, tresors: readonly Tresor[]): void {
  const [H, L] = [h - 0.02, l - 0.07];
  const [cy, ch] = [H * 0.155, H * 0.66];
  const dedans = rectangle(0, cy, L - 0.1, ch - 0.1);
  polygoneEncre(c, dedans, '#33231d', { ep: 0.02, graine: g });
  c.save(); c.beginPath(); c.rect(-L / 2 + 0.05, cy - ch / 2 + 0.05, L - 0.1, ch - 0.1); c.clip();
  if (part > 0) {
    const seules = Math.min(34, 1 + Math.floor(part * 160));
    for (let i = 0; i < seules; i++) piece(c, (hacher(i, g, 1) - 0.5) * (L - 0.16), cy + (hacher(i, g, 2) - 0.5) * (ch - 0.16), 0.024);
    const r = Math.sqrt(Math.max(0, part - 0.04)) * 1.14;
    if (r > 0.12) {
      const tas = onduler(rectangleArrondi(0, cy, (L - 0.1) * r, (ch - 0.1) * r, 0.1 * Math.min(1, r)), 0.014, g);
      ombreContact(c, tas, 0.04, 0.6);
      c.save(); c.beginPath(); tas.forEach((q) => c.lineTo(q.x, q.y)); c.closePath(); c.clip(); monceau(c, dedans, g, OR);
      const b = c.createRadialGradient(-L * 0.08, cy - 0.04, 0, 0, cy, L * 0.5 * r + 0.02); b.addColorStop(0, '#fff3b840'); b.addColorStop(0.5, '#fff3b800'); b.addColorStop(1, '#5a34008c'); c.fillStyle = b; c.fillRect(-L, -H, 2 * L, 2 * H); c.restore();
    }
    for (const [des, x, y, dessiner] of tresors) if (part >= des) dessiner(c, x * (L - 0.1) / 0.83, cy + y);
  }
  c.restore();
  ombreInterne(c, dedans, 0.07 * (1.3 - part), 0.55);
  // Plein à ras bord : quelques pièces ont roulé devant.
  for (let i = 0; i < Math.max(0, part - 0.9) * 70; i++) piece(c, (hacher(i, g, 5) - 0.5) * L, H / 2 + 0.05 + hacher(i, g, 6) * 0.1, 0.026);
}
const piece = (c: Ctx, x: number, y: number, r: number): void => { const q = ovale(x, y, r, r, 1, 0, 0, 14); ombreContact(c, q, 0.02, 0.6); polygoneEncre(c, q, OR, { ep: 0.008 }); };
/** Le relief de l'or : deux montagnes qui s'élèvent chacune de leur côté, avec leurs sommets et leurs crêtes, puis se rejoignent. */
const [CARTE, LT, HT] = [58, 4.4, 2.9];
function sommets(n: number): { x: number; y: number; h: number; r: number; g: number }[] {
  const v = Math.cbrt(n / 30000); const ecart = 0.98 - 0.42 * v; const r = 0.26 + 1.0 * v;
  // Chaque tas : un grand sommet, et deux plus petits sur ses flancs. Quand tout est réuni, une crête se lève au milieu.
  const tas = (s: number, k: number): { x: number; y: number; h: number; r: number; g: number }[] => [{ x: s * ecart, y: s * 0.06, h: 1.05 * r * k, r: r * k, g: s + 2 }, { x: s * (ecart + 0.34 * r), y: -0.34 * r, h: 0.72 * r * k, r: 0.62 * r * k, g: s + 7 }, { x: s * (ecart - 0.2 * r), y: 0.38 * r, h: 0.66 * r * k, r: 0.6 * r * k, g: s + 11 }];
  const milieu = Math.max(0, v - 0.66) / 0.34; return [...tas(-1, 1), ...tas(1, 0.86), ...(milieu > 0 ? [{ x: 0.05, y: -0.05, h: 1.25 * milieu, r: 1.05 * milieu, g: 19 }] : [])];
}
let pieces: HTMLCanvasElement | null = null;
const reliefs = new Map<number, HTMLCanvasElement>();
function relief(n: number): HTMLCanvasElement {
  const vu = reliefs.get(n); if (vu) return vu;
  const [L, H] = [Math.round(LT * CARTE), Math.round(HT * CARTE)]; const S = sommets(n); const alt = new Float32Array(L * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < L; i++) {
    const [x, y] = [i / CARTE - LT / 2, j / CARTE - HT / 2]; let a = 0;
    for (const p of S) { const [dx, dy] = [x - p.x, (y - p.y) / 0.82]; const d = Math.hypot(dx, dy); if (d > p.r * 1.35) continue; const w = Math.atan2(dy, dx);
      // Les crêtes : le flanc avance et recule selon la direction, de plus en plus en descendant.
      const crete = 1 + (0.17 * Math.abs(Math.sin(w * 2.5 + p.g)) + 0.1 * Math.abs(Math.sin(w * 5.5 + p.g * 2.3)) - 0.13) * Math.min(1, (d / p.r) * 1.8); const u = d / (p.r * crete); let h = p.h * (1 - Math.pow(u, 0.86)); if (h <= 0) continue;
      // Les ravins entre les crêtes : plus creux à mi-pente, rien au sommet ni au pied.
      h *= 1 - 0.5 * Math.pow(Math.abs(Math.sin(w * 3.5 + p.g * 1.7 + u * 0.9)), 2.2) * 4 * u * (1 - u) * 0.9;
      const [hi, lo] = [Math.max(a, h), Math.min(a, h)]; a = hi + lo * lo * 0.35 / (hi + 0.05); }
    alt[j * L + i] = a > 0 ? a + 0.012 * Math.sin(x * 31 + y * 17) * Math.sin(y * 37 - x * 11) : 0;
  }
  const au = (i: number, j: number): number => (i < 0 || j < 0 || i >= L || j >= H ? 0 : alt[j * L + i]!);
  const faire = (f: (i: number, j: number, h: number) => readonly [number, number, number, number]): HTMLCanvasElement => { const q = document.createElement('canvas'); q.width = L; q.height = H; const w = q.getContext('2d')!; const d = w.createImageData(L, H); for (let j = 0; j < H; j++) for (let i = 0; i < L; i++) { const k = (j * L + i) * 4; const v = f(i, j, alt[j * L + i]!); for (let e = 0; e < 4; e++) d.data[k + e] = v[e]!; } w.putImageData(d, 0, 0); return q; };
  const masque = faire((_, __, h) => [0, 0, 0, Math.min(255, Math.max(0, h * 9000))]);
  // La lumière vient d'en haut à gauche : flancs clairs d'un côté, sombres de l'autre, et l'ombre que chaque sommet jette derrière lui.
  const nuit = new Float32Array(L * H);
  const ombres = faire((i, j, h) => { if (h <= 0) return [0, 0, 0, 0]; const [gx, gy] = [(au(i + 2, j) - au(i - 2, j)) * CARTE / 4, (au(i, j + 2) - au(i, j - 2)) * CARTE / 4]; const jour = -(gx * -0.62 + gy * -0.72); let cache = 0; for (let s = 2; s < 26; s += 2) cache = Math.max(cache, au(Math.round(i - 0.65 * s), Math.round(j - 0.76 * s)) - h - (s / CARTE) * 0.95); const sombre = Math.min(0.84, Math.max(0, -jour * 0.72) + Math.min(0.4, cache * 3.2)); nuit[j * L + i] = jour; return [58, 24, 6, sombre * 255]; });
  const clairs = faire((i, j, h) => { if (h <= 0) return [0, 0, 0, 0]; const jour = nuit[j * L + i]!; const arete = Math.max(0, h * 2 - au(i - 3, j) - au(i + 3, j)) + Math.max(0, h * 2 - au(i, j - 3) - au(i, j + 3)); return [255, 244, 190, Math.min(0.72, Math.max(0, jour * 0.46 - 0.06) + Math.max(0, arete * 3.2 - 0.05)) * 255]; });
  const P = 115;
  if (!pieces) { pieces = document.createElement('canvas'); pieces.width = LT * P; pieces.height = HT * P; const w = pieces.getContext('2d')!; w.scale(P, P); monceau(w, rectangle(LT / 2, HT / 2, LT, HT), 3, OR, 0.036); }
  const q = document.createElement('canvas'); q.width = LT * P; q.height = HT * P; const w = q.getContext('2d')!; w.drawImage(pieces, 0, 0); w.drawImage(ombres, 0, 0, q.width, q.height); w.drawImage(clairs, 0, 0, q.width, q.height);
  // Quelques pièces entières brillent sur les pentes.
  w.save(); w.scale(P, P); for (let i = 0; i < 90; i++) { const [x, y] = [hacher(i, 41) * LT, hacher(i, 42) * HT]; const h = au(Math.round(x * CARTE), Math.round(y * CARTE)); if (h > 0.05) piece(w, x, y, 0.034 + 0.008 * hacher(i, 43)); } w.restore();
  w.globalCompositeOperation = 'destination-in'; w.drawImage(masque, 0, 0, q.width, q.height);
  // Le trait d'encre, tout autour.
  const fini = document.createElement('canvas'); fini.width = q.width; fini.height = q.height; const f = fini.getContext('2d')!; for (let a = 0; a < 12; a++) f.drawImage(masque, Math.cos(a * 0.5236) * 2.6, Math.sin(a * 0.5236) * 2.6, q.width, q.height); f.globalCompositeOperation = 'source-in'; f.fillStyle = '#2b1a10'; f.fillRect(0, 0, q.width, q.height); f.globalCompositeOperation = 'source-over'; f.drawImage(q, 0, 0);
  if (reliefs.size > 6) reliefs.delete(reliefs.keys().next().value!); reliefs.set(n, fini); return fini;
}
/** L'or par terre : des pièces éparses, puis deux montagnes, puis une seule chaîne. */
export function tasDOr(c: Ctx, n: number, x: number, y: number): void {
  if (!n) return;
  const q = relief(n); const S = sommets(n).filter((_, i) => i === 0 || i === 3);
  for (const [k, p] of S.entries()) for (let i = 0; i < 9 + p.r * 16; i++) { const a = hacher(i, k, 7) * 6.283; const d = p.r * (1.06 + 0.34 * hacher(i, k, 8)); piece(c, x + p.x + Math.cos(a) * d, y + p.y + Math.sin(a) * d * 0.82, 0.034); }
  c.save(); c.filter = 'blur(5px)'; c.globalAlpha = 0.5; c.drawImage(q, x - LT / 2 + 0.07, y - HT / 2 + 0.1, LT, HT); c.restore();
  c.save(); c.shadowColor = '#1a103088'; c.shadowBlur = 14; c.shadowOffsetX = 5; c.shadowOffsetY = 8; c.drawImage(q, x - LT / 2, y - HT / 2, LT, HT); c.restore();
}
export function dessinerCoffres(c: Ctx, x: number, y: number, or: number, ouvert: boolean, parTerre: boolean): void {
  const { coffres, terre } = repartir(or, parTerre);
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  COFFRES.forEach((q, i) => {
    c.save(); c.translate(q.x, 0.95); c.scale(K, K);
    for (const o of creerMeuble(q.type, 0, 0, 0, { modele: ouvert ? 2 : 0, graine: 5 + i })) o.dessiner(c, env);
    if (ouvert) contenu(c, q.l, q.h, coffres[i]! / q.garde, 11 + i, TRESORS[i]!);
    c.restore();
  });
  tasDOr(c, terre, 2.55, 3.05);
  c.restore();
}
