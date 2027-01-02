import { hacher } from '../alea';
import { creerCanevas } from '../canevas';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, polygoneEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, melanger } from '../palette';
import { bomber, ombreContact } from '../volume';
import { monceau } from './coffres';
import { metal } from './ornements';
import { type Ctx, type Plan, filet, objetMeuble } from './outils';
import { poser } from './reserves-pleines';

/** L'or par terre, vu d'en haut : en tas (deux montagnes qui se rejoignent, avec leurs sommets et leurs crêtes), en lingots empilés en croix, et le sac de pièces qui se pose sur un meuble. */
const OR = '#e2ae3a';
/** Ce que le plus gros tas et un sac montrent, en pièces ; ce que vaut un lingot. */
export const [TAS_PLEIN, SAC_PLEIN] = [30000, 1500] as const;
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
const piece = (c: Ctx, x: number, y: number, r: number): void => { const q = ovale(x, y, r, r, 1, 0, 0, 14); ombreContact(c, q, 0.02, 0.6); polygoneEncre(c, q, OR, { ep: 0.008 }); };
/** Le relief de l'or : deux montagnes qui s'élèvent chacune de leur côté, avec leurs sommets et leurs crêtes, puis se rejoignent. */
const [CARTE, LT, HT] = [58, 4.4, 2.9];
function sommets(n: number, m: number): { x: number; y: number; h: number; r: number; g: number }[] {
  const v = Math.cbrt(n / 30000); const ecart = 0.98 - 0.42 * v; const r = 0.26 + 1.0 * v;
  // Chaque tas : un grand sommet, et deux plus petits sur ses flancs. Quand tout est réuni, une crête se lève au milieu.
  const tas = (s: number, k: number): { x: number; y: number; h: number; r: number; g: number }[] => [{ x: s * ecart, y: s * 0.06, h: 1.05 * r * k, r: r * k, g: s + 2 }, { x: s * (ecart + 0.34 * r), y: -0.34 * r, h: 0.72 * r * k, r: 0.62 * r * k, g: s + 7 }, { x: s * (ecart - 0.2 * r), y: 0.38 * r, h: 0.66 * r * k, r: 0.6 * r * k, g: s + 11 }];
  const milieu = Math.max(0, v - 0.66) / 0.34; return [...tas(-m, 1), ...tas(m, 0.86), ...(milieu > 0 ? [{ x: 0.05, y: -0.05, h: 1.25 * milieu, r: 1.05 * milieu, g: 19 }] : [])];
}
let pieces: HTMLCanvasElement | null = null;
/** Le même tas se repeint souvent (ombre, zoom, voisinage) : les derniers reliefs se gardent. */
const reliefs = new Map<string, HTMLCanvasElement>();
function relief(n: number, m: number): HTMLCanvasElement {
  const cle = `${n}/${m}`; const vu = reliefs.get(cle); if (vu) return vu;
  const [L, H] = [Math.round(LT * CARTE), Math.round(HT * CARTE)]; const S = sommets(n, m); const alt = new Float32Array(L * H);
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
  const faire = (f: (i: number, j: number, h: number) => readonly [number, number, number, number]): HTMLCanvasElement => { const q = creerCanevas(L, H); const w = q.getContext('2d')!; const d = w.createImageData(L, H); for (let j = 0; j < H; j++) for (let i = 0; i < L; i++) { const k = (j * L + i) * 4; const v = f(i, j, alt[j * L + i]!); for (let e = 0; e < 4; e++) d.data[k + e] = v[e]!; } w.putImageData(d, 0, 0); return q; };
  const masque = faire((_, __, h) => [0, 0, 0, Math.min(255, Math.max(0, h * 9000))]);
  // La lumière vient d'en haut à gauche : flancs clairs d'un côté, sombres de l'autre, et l'ombre que chaque sommet jette derrière lui.
  const nuit = new Float32Array(L * H);
  const ombres = faire((i, j, h) => { if (h <= 0) return [0, 0, 0, 0]; const [gx, gy] = [(au(i + 2, j) - au(i - 2, j)) * CARTE / 4, (au(i, j + 2) - au(i, j - 2)) * CARTE / 4]; const jour = -(gx * -0.62 + gy * -0.72); let cache = 0; for (let s = 2; s < 26; s += 2) cache = Math.max(cache, au(Math.round(i - 0.65 * s), Math.round(j - 0.76 * s)) - h - (s / CARTE) * 0.95); const sombre = Math.min(0.84, Math.max(0, -jour * 0.72) + Math.min(0.4, cache * 3.2)); nuit[j * L + i] = jour; return [58, 24, 6, sombre * 255]; });
  const clairs = faire((i, j, h) => { if (h <= 0) return [0, 0, 0, 0]; const jour = nuit[j * L + i]!; const arete = Math.max(0, h * 2 - au(i - 3, j) - au(i + 3, j)) + Math.max(0, h * 2 - au(i, j - 3) - au(i, j + 3)); return [255, 244, 190, Math.min(0.72, Math.max(0, jour * 0.46 - 0.06) + Math.max(0, arete * 3.2 - 0.05)) * 255]; });
  const P = 115;
  if (!pieces) { pieces = creerCanevas(LT * P, HT * P); const w = pieces.getContext('2d')!; w.scale(P, P); monceau(w, rectangle(LT / 2, HT / 2, LT, HT), 3, OR, 0.056); w.fillStyle = alpha('#ffcf4d', 0.3); w.fillRect(0, 0, LT, HT); }
  const q = creerCanevas(LT * P, HT * P); const w = q.getContext('2d')!; w.drawImage(pieces, 0, 0); w.drawImage(ombres, 0, 0, q.width, q.height); w.drawImage(clairs, 0, 0, q.width, q.height);
  // Quelques pièces entières brillent sur les pentes.
  w.save(); w.scale(P, P); for (let i = 0; i < 90; i++) { const [x, y] = [hacher(i, 41) * LT, hacher(i, 42) * HT]; const h = au(Math.round(x * CARTE), Math.round(y * CARTE)); if (h > 0.05) piece(w, x, y, 0.034 + 0.008 * hacher(i, 43)); } w.restore();
  w.globalCompositeOperation = 'destination-in'; w.drawImage(masque, 0, 0, q.width, q.height);
  // Le trait d'encre, tout autour.
  const fini = creerCanevas(q.width, q.height); const f = fini.getContext('2d')!; for (let a = 0; a < 12; a++) f.drawImage(masque, Math.cos(a * 0.5236) * 2.6, Math.sin(a * 0.5236) * 2.6, q.width, q.height); f.globalCompositeOperation = 'source-in'; f.fillStyle = '#2b1a10'; f.fillRect(0, 0, q.width, q.height); f.globalCompositeOperation = 'source-over'; f.drawImage(q, 0, 0);
  if (reliefs.size >= 4) reliefs.delete(reliefs.keys().next().value!);
  reliefs.set(cle, fini); return fini;
}
/** L'or par terre : des pièces éparses, puis deux montagnes, puis une seule chaîne. Dans son repère de 4,40 m sur 2,90 m. */
function tas(c: Ctx, n: number, m: number): void {
  if (!n) return;
  const q = relief(n, m); const S = sommets(n, m).filter((_, i) => i === 0 || i === 3);
  // Les pièces qui ont roulé tout autour ; puis l'ombre du tas, peinte sans flou : certains téléphones ne savent pas le faire.
  for (const [k, p] of S.entries()) {
    for (const [e, f] of [[1.16, 0.1], [1.08, 0.13], [1, 0.16]] as const) remplir(c, ovale(p.x + 0.09, p.y + 0.13, p.r * 1.14 * e, p.r * 0.95 * e, 1, 0, 0, 40), alpha('#1a1030', f));
    for (let i = 0; i < Math.min(n, 9 + p.r * 16); i++) { const a = hacher(i, k, 7) * 6.283; const d = p.r * (1.06 + 0.34 * hacher(i, k, 8)); piece(c, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.82, 0.034); }
  }
  c.drawImage(q, -LT / 2, -HT / 2, LT, HT);
}
/** Une bourse vue d'en haut : le cuir rebondi, les plis qui montent vers le nœud. */
const bourse = (c: Ctx, x: number, y: number, r: number, t: string, g: number, ky = r): void => poser(c, x, y, hacher(g, 9) * 6, r, () => {
  const q = ovale(0, 0, 1, 0.94, g, 0.05, 0, 40); ombreContact(c, q, 0.22, 0.6); remplir(c, q, t); bomber(c, q, 0.7);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + hacher(g, i) * 0.2; filet(c, [{ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3 }, { x: Math.cos(a + 0.06) * (0.62 + 0.24 * hacher(g, i, 2)), y: Math.sin(a + 0.06) * (0.62 + 0.2 * hacher(g, i, 2)) }], alpha('#2e1710', 0.6), 0.05); }
  contourEncre(c, q, { ep: 0.1, graine: g });
  const col = Array.from({ length: 18 }, (_, i) => ({ x: Math.cos(i * 0.349) * (i % 2 ? 0.25 : 0.38), y: Math.sin(i * 0.349) * (i % 2 ? 0.25 : 0.38) })); polygoneEncre(c, col, assombrir(t, 0.18), { ep: 0.06 });
  filet(c, ovale(0, 0, 0.23, 0.23, 1, 0, 0, 20), PALETTE.encre, 0.15, true); filet(c, ovale(0, 0, 0.23, 0.23, 1, 0, 0, 20), '#e0b04a', 0.08, true); remplir(c, ovale(0, 0, 0.13, 0.13, 1, 0, 0, 14), '#2e1710');
}, ky);
/** Trente lingots en trois couches croisées, chacune plus étroite : celles du dessous restent visibles. */
export const PLACES_LINGOTS = [
  ...Array.from({ length: 15 }, (_, i) => ({ x: (i % 3 - 1) * 0.84, y: (Math.floor(i / 3) - 2) * 0.37, a: 0, h: 0 })),
  ...Array.from({ length: 10 }, (_, i) => ({ x: (i % 5 - 2) * 0.37, y: (Math.floor(i / 5) - 0.5) * 0.83, a: Math.PI / 2, h: 1 })),
  ...Array.from({ length: 5 }, (_, i) => ({ x: 0, y: (i - 2) * 0.35, a: 0, h: 2 })),
];
/** Le tas d'or posé : tant de pièces, telles que les compte `simulation/tresors.ts`. Vide : un simple rond, qui dit sa place. */
export const tasOr = (p: Plan): ObjetScene[] => {
  const n = Math.min(TAS_PLEIN, p.stock ? p.stock['pieces'] ?? 0 : 12000);
  return [{
    couche: 'meuble',
    dessiner(c) {
      const k = p.l / LT;
      if (!n) { const q = ovale(0, 0, 0.42, 0.28, 3, 0.05, 0, 30); remplir(c, q, alpha('#5a4630', 0.25)); c.save(); c.setLineDash([0.07, 0.06]); filet(c, q, alpha(OR, 0.9), 0.02, true); c.restore(); return; }
      c.save(); c.scale(k, k); tas(c, n, p.modele ? -1 : 1); c.restore();
    },
  }];
};
/** `n` lingots, trente au plus : quinze, puis dix en travers, puis cinq. Dans son repère : 2,60 m sur 1,90 m. */
export function lingotsEnCroix(c: Ctx, n: number, desordre = 0.05): void {
  PLACES_LINGOTS.slice(0, n).forEach((p, i) => barre(c, p.x - p.h * 0.03, p.y - p.h * 0.05, 0.8 + 0.01 * hacher(i, 3), p.a + (hacher(i, 7) - 0.5) * desordre, 5 + i, 0.07 + p.h * 0.03));
}
/** La pile posée : autant de lingots qu'elle en garde vraiment (`stock`). Vide : deux traverses de bois et sa place en pointillé. Sans `stock`, l'image du catalogue : pleine. */
export const pileLingots = (p: Plan): ObjetScene[] => {
  const n = Math.max(0, Math.min(PLACES_LINGOTS.length, Math.floor(p.stock ? p.stock['lingot_or'] ?? 0 : PLACES_LINGOTS.length)));
  return [{
    couche: 'meuble',
    dessiner(c) {
      if (n) return lingotsEnCroix(c, n, p.modele ? 0.16 : 0.05);
      const q = rectangle(0, 0, 2.3, 1.55); remplir(c, q, alpha('#5a4630', 0.18));
      for (const y of [-0.5, 0.5]) { const b = rectangle(0, y, 2.2, 0.13); ombreContact(c, b, 0.03, 0.5); polygoneEncre(c, b, '#a8763f', { ep: 0.02, graine: p.graine + y }); filet(c, [{ x: -1, y: y - 0.02 }, { x: 1, y: y - 0.025 }], alpha('#e9c48c', 0.6), 0.014); }
      c.save(); c.setLineDash([0.07, 0.06]); filet(c, q, alpha(OR, 0.9), 0.02, true); c.restore();
    },
  }];
};
/** Le sac : rebondi quand il est plein, plat et froissé quand il est vide. */
export const sacPieces = (p: Plan): ObjetScene[] => {
  const part = p.stock ? Math.min(1, (p.stock['pieces'] ?? 0) / SAC_PLEIN) : 1;
  const r = p.l / 2 - 0.02;
  return [objetMeuble(p, ovale(0, 0, r, r * 0.94, p.graine, 0.05, 0, 30), (c) => {
    bourse(c, 0, 0, r * (0.8 + 0.2 * Math.sqrt(part)), ['#8b5a35', '#7a3f34', '#94683a'][p.modele]!, 4 + (p.graine % 5), r * (0.62 + 0.38 * Math.sqrt(part)));
    // Vide, le cuir retombe : deux plis en travers, et le lacet défait.
    if (!part) { for (const s of [-1, 1]) filet(c, [{ x: -r * 0.5, y: s * r * 0.3 }, { x: 0, y: s * r * 0.38 }, { x: r * 0.5, y: s * r * 0.28 }], alpha('#2e1710', 0.7), 0.014); filet(c, [{ x: r * 0.1, y: 0 }, { x: r * 0.55, y: r * 0.25 }, { x: r * 0.95, y: r * 0.1 }, { x: r * 1.1, y: r * 0.35 }], '#e0b04a', 0.016); }
    for (let i = 0; i < Math.ceil(part * 4); i++) piece(c, r * (0.55 + 0.12 * i) * (i % 2 ? 1 : -1), r * (0.86 - 0.05 * i), 0.02);
  })];
};
