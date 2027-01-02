import { METAUX } from '../../donnees/finitions';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, polygoneEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi, ruban } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { paille, planches } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne, ombreSuspendue } from '../volume';
import { estBijou } from '../../donnees/recettes';
import { coffre } from './coffres';
import { joyau } from './coffres-pleins';
import { livreFerme } from './papeterie';
import type { Pendu } from './conserves';
import { type Ctx, type Plan, boule, ferrure, filet, latte, objetMeuble, onduler, plateau, rivet } from './outils';
import { couchee, fromage, grain, poisson } from './reserves';
import { lingePlie } from './vaisselle';
import { corbeille, couronneOsier } from './vannerie';

/**
 * Les réserves qui montrent ce qu'elles gardent, À L'UNITÉ PRÈS, vues d'en haut : on en prend un, il en reste un de moins à l'écran. Elles lisent
 * `Plan.stock` : tant de chaque ressource. Sans lui (interrupteur des maisons éteint, catalogue), un meuble du jeu garde son dessin d'avant.
 * Les places sont calculées à part (`places…`), pour que les essais puissent les compter.
 */
export type Stock = Readonly<Record<string, number>>;
const FER = METAUX.fer; const CHENE = '#a5703f';
const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));
export const poser = (c: Ctx, x: number, y: number, a: number, k: number, f: () => void, ky = k): void => { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, ky); c.lineJoin = c.lineCap = 'round'; f(); c.restore(); };
/** Ce que l'on montre d'une quantité : des unités entières, comme les comptes ; et toujours une tant qu'il reste quelque chose. */
export const unites = (q: number): number => (q > 1e-6 ? Math.max(1, Math.floor(q + 1e-6)) : 0);
/** Une ressource par unité, toujours dans le même ordre ; jamais plus que de places. */
export function uneParUne(stock: Stock, places: number): string[] {
  const l = Object.keys(stock).sort().flatMap((r) => Array.from({ length: Math.min(places, unites(stock[r]!)) }, () => r));
  return l.slice(0, places);
}
/** Ce qu'une image du catalogue montre, plus ou moins garnie (`plein`) : il n'y a pas de vraie réserve derrière. */
export const stockDe = (p: Plan, exemple: Stock): Stock => p.stock ?? (p.plein === undefined ? exemple : Object.fromEntries(Object.entries(exemple).map(([r, q]) => [r, Math.round(q * p.plein!)])));
export interface PlaceVue { x: number; y: number; a: number; quoi: string; couche: number }

// ───────────── Le casier à vin : les goulots dépassent, sur deux étages ─────────────

export const PLACES_CASIER = 24;
const VERRES: Readonly<Record<string, readonly string[]>> = { vin: ['#6d2434', '#7a2a3c'], vin_bouteille: ['#3e6a47', '#355f40'], biere: ['#8a5a24', '#7a5a2c'], bouteilles: ['#9fc0b4', '#8fb4a8'] };
const CIRES: Readonly<Record<string, string>> = { vin: '#a5342b', vin_bouteille: '#d9a441', biere: '#e9dcc0', bouteilles: '#b98a5c' };
/** Douze en bas, qui avancent le plus ; puis douze en haut. */
export const placesCasier = (stock: Stock): PlaceVue[] => uneParUne(stock, PLACES_CASIER).map((quoi, i) => ({ x: ((i % 12) - 5.5) * 0.16, y: i < 12 ? 0.21 : 0.035, a: 0, quoi, couche: i < 12 ? 0 : 1 }));
export function casierPlein(p: Plan): ObjetScene[] {
  const l = 2.06; const [kx, ky] = [p.l / l, p.h / 0.81];
  const bois = (c: Ctx, q: readonly Vec[], teinte: string, g: number, ombre: number): void => { ombreContact(c, q, ombre, 0.55); planches(c, q, { teinte, largeur: 0.2, longueur: 3, graine: g, angle: 0 }); biseau(c, q, 0.03, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); };
  const debout = (c: Ctx, q: PlaceVue, L: number, i: number): void => { const t = VERRES[q.quoi] ?? VERRES['vin_bouteille']!; couchee(c, q.x, q.y, L, 0.112, t[i % t.length]!, i, CIRES[q.quoi] ?? '#a5342b'); };
  return [objetMeuble(p, rectangle(0, 0, p.l, p.h), (c) => poser(c, 0, 0, 0, kx, () => {
    const places = placesCasier(p.stock!);
    ombreContact(c, rectangleArrondi(0, -0.02, l, 0.52, 0.03), 0.13, 0.55);
    places.forEach((q, i) => { if (!q.couche) debout(c, q, 0.4, i); });
    bois(c, rectangleArrondi(0, -0.03, l, 0.44, 0.03), '#7a4327', 4, 0.05);
    for (let i = 0; i < 12; i++) { const x = (i - 5.5) * 0.16; const trou = rectangle(x, 0.12, 0.12, 0.13); remplir(c, trou, '#27160f'); ombreInterne(c, trou, 0.07, 0.7); contourEncre(c, trou, { ep: 0.016, graine: 2 }); }
    places.forEach((q, i) => { if (q.couche) debout(c, q, 0.36, i); });
    bois(c, rectangleArrondi(0, -0.19, l, 0.42, 0.03), '#a8683f', 7, 0.07);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) rivet(c, sx * (l / 2 - 0.035), -0.19 + sy * 0.175, 0.016, METAUX.laiton);
  }, ky))];
}

// ───────────── La viande pendue : la barre, la couronne, les cordes ─────────────

export const CROCHETS = 12;
/** Une tranche de lard. */
export function lard(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, graine: number): void {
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
export const PENDUS: readonly Pendu[] = ['jambon', 'saucisses', 'lard', 'jambon', 'jambon', 'saucisses', 'lard', 'jambon', 'saucisses', 'jambon', 'lard', 'jambon'];
/** Un quartier pendu, vu d'en haut : on voit son dessus, la ficelle au milieu, et son ombre loin dessous. Centré sur le crochet. */
export function pendu(c: Ctx, x: number, y: number, i: number, k = 1, quoi = 'viande'): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const genre = PENDUS[i % PENDUS.length]!; const a = (hacher(i, 41) - 0.5) * 1.2;
  // Son ombre, loin dessous : deux voiles, le bord plus clair que le cœur.
  for (const [r, f] of [[1.25, 0.13], [1, 0.16]] as const) remplir(c, ovale(0.09, 0.15, 0.115 * r, 0.095 * r, 1, 0, a, 24), alpha('#1a1030', f));
  c.rotate(a);
  if (quoi === 'poisson_fume') poisson(c, 0, 0, 0.27, 0, '#a8763c', i);
  else if (genre === 'jambon') {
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
export type SortePendue = 'barre' | 'couronne' | 'cordes';
/** La place de chaque crochet, dans l'ordre où l'on pend ; `a` : l'angle de l'anneau. */
export function placesPendues(sorte: SortePendue, stock: Stock, l: number, h: number): PlaceVue[] {
  return uneParUne(stock, CROCHETS).map((quoi, i) => ({ ...crochet(sorte, i, l, h), quoi, couche: 0 }));
}
function crochet(sorte: SortePendue, i: number, l: number, h: number): { x: number; y: number; a: number } {
  if (sorte === 'barre') return { x: (i - (CROCHETS - 1) / 2) * ((l - 0.12) / CROCHETS), y: BARRE(h), a: 0 };
  if (sorte === 'couronne') { const a = (i / CROCHETS) * Math.PI * 2; const R = rayonCouronne(l); return { x: Math.cos(a) * R, y: Math.sin(a) * R, a: a + Math.PI / 2 }; }
  return { ...surCorde(Math.floor(i / 6), ((i % 6) + 0.8) / 6.6, l, h), a: 0 };
}
const BARRE = (h: number): number => -h / 2 + 0.26;
const rayonCouronne = (l: number): number => l / 2 - 0.14;
const surCorde = (r: number, u: number, l: number, h: number): Vec => ({ x: (u - 0.5) * l, y: (r - 0.5) * h * 0.62 + (u - 0.5) * (r ? -0.2 : 0.2) });
const corde = (c: Ctx, q: readonly Vec[], t = '#c9a873'): void => { filet(c, q, PALETTE.encre, 0.034); filet(c, q, t, 0.018); };
function pendre(sorte: SortePendue, k: number, support: (c: Ctx, p: Plan) => void, ombre: (p: Plan) => Vec[]): (p: Plan) => ObjetScene[] {
  return (p) => {
    const places = placesPendues(sorte, stockDe(p, { viande: 9 }), p.l, p.h);
    return [{
      // Suspendu : par-dessus les autres meubles, sans gêner le passage.
      couche: 'exterieurHaut',
      dessiner(c) {
        c.save(); c.lineJoin = c.lineCap = 'round';
        places.forEach((q, i) => pendu(c, q.x, q.y, i, k, q.quoi));
        support(c, p);
        for (let i = 0; i < CROCHETS; i++) { const q = crochet(sorte, i, p.l, p.h); anneauCrochet(c, q.x, q.y, q.a); }
        c.restore();
      },
      dessinerOmbre: (c, env) => { ombreSuspendue(c, ombre(p), 0.5, env); for (const q of places) ombreSuspendue(c, ovale(q.x, q.y, 0.1 * k, 0.09 * k, 1, 0, 0, 14), 0.4, env); },
    }];
  };
}
export const barreViande = pendre('barre', 0.82, (c, p) => {
  const y = BARRE(p.h);
  for (const s of [-1, 1]) ferrure(c, s * (p.l / 2 - 0.1), y - 0.13, 0.26, 0.05, { angle: Math.PI / 2, couleur: FER, graine: 3 + s });
  latte(c, 0, y, p.l, 0.05, p.modele ? '#6a3f26' : '#9a6038', { graine: 4, usure: 0.5, ep: 0.02, relief: 1 });
}, (p) => rectangle(0, BARRE(p.h), p.l, 0.06));
export const couronneViande = pendre('couronne', 1, (c, p) => {
  const R = rayonCouronne(p.l); const q = ovale(0, 0, R, R, 1, 0, 0, 48); const fer = p.modele ? '#9a98a6' : '#74727d';
  for (let i = 0; i < 4; i++) { const a = ((i * 3 + 0.5) / 12) * Math.PI * 2; corde(c, [{ x: 0, y: 0 }, { x: Math.cos(a) * R, y: Math.sin(a) * R }]); }
  filet(c, q, PALETTE.encre, 0.056, true); filet(c, q, fer, 0.034, true); filet(c, ovale(-0.005, -0.006, R, R, 1, 0, 0, 48), eclaircir(fer, 0.45), 0.008, true);
  polygoneEncre(c, ovale(0, 0, 0.06, 0.06, 1, 0, 0, 20), fer, { ep: 0.02 });
}, (p) => ovale(0, 0, 0.08, 0.08, 1, 0, 0, 14));
export const cordesViande = pendre('cordes', 1.15, (c, p) => { for (let r = 0; r < 2; r++) corde(c, [surCorde(r, 0, p.l, p.h), surCorde(r, 1, p.l, p.h)], p.modele ? '#9a7444' : '#c9a873'); }, (p) => rectangle(0, -p.h * 0.31, p.l, 0.03));

// ───────────── La maie à grain : le niveau monte, en dunes ─────────────

export const PLACES_MAIE = 80;
const GRAINS: Readonly<Record<string, string>> = { ble: '#f0c566', riz: '#ece2c6', farine: '#f3ecdc', graines_plants: '#b98f58' };
/** La maie ouverte : le grain monte, en dunes, et laisse sa marque sur le bois. */
function maie(c: Ctx, part: number, quoi: string, aussi: readonly string[]): void {
  const n = part > 0; const t = GRAINS[quoi] ?? GRAINS['ble']!; const q = rectangle(0, 0, 1.6, 0.7);
  const dos = rectangle(0, -0.43, 1.56, 0.13); ombreContact(c, dos, 0.1, 0.5); plateau(c, 0, -0.43, 1.56, 0.13, 2, '#8a5630', { graine: 8 }); for (const x of [-0.55, 0.55]) ferrure(c, x, -0.39, 0.2, 0.045, { angle: Math.PI / 2, couleur: FER, graine: 4 });
  ombreContact(c, q, 0.14, 0.6); const d = rectangle(0, 0, 1.44, 0.54); remplir(c, q, assombrir(CHENE, 0.3)); remplir(c, d, assombrir(CHENE, 0.55));
  // Quatre parois qui descendent vers un fond plus petit.
  const F = rectangle(0, 0, 1.2, 0.34); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; remplir(c, [d[i]!, d[k]!, F[k]!, F[i]!], assombrir(CHENE, [0.62, 0.4, 0.3, 0.52][i]!)); filet(c, [d[i]!, F[i]!], alpha(PALETTE.encre, 0.7), 0.01); } plateau(c, 0, 0, 1.2, 0.34, 3, assombrir(CHENE, 0.45), { graine: 3 }); ombreInterne(c, F, 0.06, 0.6);
  for (let i = 1; i < 4; i++) { const z = rectangle(0, 0, 1.2 + 0.06 * i, 0.34 + 0.05 * i); filet(c, z, alpha('#d9a870', 0.35), 0.007, true); }
  if (n) {
    const [l, h] = [0.5 + 0.9 * Math.min(1, part * 1.6) * (0.78 + 0.22 * part) + 0.03, 0.2 + 0.31 * Math.min(1, part * 1.6) * (0.75 + 0.25 * part)]; const z = onduler(rectangleArrondi(0, 0, l, h, 0.08), 0.02 * (1.2 - part), 5); c.save(); tracer(c, d); c.clip(); ombreContact(c, z, 0.03, 0.5);
    if (quoi === 'farine') { remplir(c, z, t); for (let i = 0; i < 90; i++) remplir(c, ovale((hacher(i, 1) - 0.5) * l * 1.1, (hacher(i, 2) - 0.5) * h * 1.1, 0.006, 0.005, 1, 0, 0, 6), alpha('#fffaf0', 0.7)); } else grain(c, z, t, 5);
    // Trois dunes, éclairées d'en haut à gauche, creusées à droite par la pelle.
    c.save(); tracer(c, z); c.clip();
    for (const [x, y, r, e] of [[-0.3, -0.02, 0.34, 0.9], [0.08, 0.05, 0.28, 0.7], [0.36, -0.05, 0.22, 0.6]] as const) { const [X, Y, R] = [x * l * 0.75, y * h * 2, r * (0.45 + 0.55 * part)]; const g = c.createRadialGradient(X - R * 0.4, Y - R * 0.35, 0, X, Y, R); g.addColorStop(0, alpha('#fffbe0', 0.62 * e)); g.addColorStop(0.5, alpha(t, 0)); g.addColorStop(0.85, alpha('#4a2c10', 0.4 * e)); g.addColorStop(1, alpha('#4a2c10', 0)); c.fillStyle = g; c.fillRect(X - R, Y - R, 2 * R, 2 * R); }
    // Un autre grain s'y mêle : sa dune à lui, au bout.
    for (const [i, x] of aussi.entries()) { const d2 = onduler(ovale(-l * 0.32 + i * l * 0.24, h * 0.16, l * 0.13, h * 0.24, 3 + i, 0.08, 0, 24), 0.01, 7 + i); ombreContact(c, d2, 0.02, 0.4); if (x === 'farine') remplir(c, d2, GRAINS['farine']!); else grain(c, d2, GRAINS[x] ?? t, 9 + i); }
    c.restore(); filet(c, z, alpha(assombrir(t, 0.55), 0.8), 0.009, true);
    poser(c, 0.38 * l, 0.01, -0.5, 1, () => { const p = courbe(v([-0.1, -0.06], [0.04, -0.06], [0.1, 0], [0.04, 0.06], [-0.1, 0.06], [-0.1, -0.06]), 4); ombreContact(c, p, 0.04, 0.6); remplir(c, p, '#c89552'); const i = ovale(-0.03, 0, 0.055, 0.04, 2, 0.05, 0, 18); if (quoi === 'farine') remplir(c, i, '#fbf6ea'); else grain(c, i, eclaircir(t, 0.1), 3); contourEncre(c, p, { ep: 0.012 }); latte(c, 0.17, 0, 0.15, 0.032, '#a5703f', { graine: 2, ep: 0.01, arrondi: 0.014 }); });
    c.restore();
  }
  ombreInterne(c, d, 0.07 + 0.05 * (1 - part), 0.6); contourEncre(c, d, { ep: 0.013, graine: 2 });
  for (const s of [-1, 1]) { latte(c, 0, s * 0.31, 1.6, 0.085, '#b9834a', { graine: 4 + s, ep: 0.018, relief: 1, usure: 0.3 }); latte(c, s * 0.76, 0, 0.7, 0.085, '#c89552', { angle: Math.PI / 2, graine: 7 + s, ep: 0.018, relief: 1 }); for (const e of [-1, 1]) ferrure(c, s * 0.755, e * 0.305, 0.13, 0.08, { couleur: FER, graine: 3 }); } contourEncre(c, q, { ep: 0.025, graine: 3 });
  // Quelques grains tombés devant.
  if (n && quoi !== 'farine') for (let i = 0; i < 16; i++) remplir(c, ovale((hacher(i, 11) - 0.3) * 0.9, 0.38 + 0.09 * hacher(i, 12), 0.011, 0.006, 1, 0, hacher(i, 13) * 3, 8), i % 2 ? t : assombrir(t, 0.2));
}
export function maiePleine(p: Plan): ObjetScene[] {
  const s = p.stock!; const l = Object.keys(s).filter((r) => s[r]! > 1e-6).sort((a, b) => s[b]! - s[a]! || (a < b ? -1 : 1));
  const part = Math.min(1, l.reduce((n, r) => n + s[r]!, 0) / PLACES_MAIE);
  return [objetMeuble(p, rectangle(0, 0, p.l, p.h), (c) => poser(c, 0, 0.055, 0, p.l / 1.62, () => maie(c, part, l[0] ?? 'ble', l.slice(1, 4)), p.h / 0.86))];
}

// ───────────── Ce qui se mange, pièce par pièce ─────────────

/** Une unité de cette ressource, centrée, vue d'en haut : une dizaine de centimètres. */
export function vivre(c: Ctx, quoi: string, i: number): void {
  const autre = AUTRES[quoi]; if (autre) return autre(c, i);
  if (quoi === 'pain') { const q = i % 2 ? ovale(0, 0, 0.075, 0.072, i, 0.05, 0, 24) : rectangleArrondi(0, 0, 0.19, 0.085, 0.04); ombreContact(c, q, 0.03, 0.6); remplir(c, q, ['#b87a3a', '#c88c48', '#a5672e'][i % 3]!); bomber(c, q, 0.7); for (const e of [-0.04, 0, 0.04]) filet(c, v([e - 0.014, -0.024], [e + 0.014, 0.024]), '#f3ddb0', 0.011); contourEncre(c, q, { ep: 0.012, graine: i }); return; }
  if (quoi === 'oeufs') { const q = ovale(0, 0, 0.042, 0.031, i, 0.02, 0, 20); ombreContact(c, q, 0.022, 0.6); remplir(c, q, ['#f3e4cc', '#e2bd92', '#faf3e6'][i % 3]!); bomber(c, q, 0.65); remplir(c, ovale(-0.013, -0.01, 0.01, 0.006, 1, 0, 0, 8), alpha('#ffffff', 0.7)); contourEncre(c, q, { ep: 0.009, graine: i }); return; }
  if (quoi !== 'legumes') return ballot(c, i);
  if (i % 3 === 0) { const q = ovale(0, 0, 0.078, 0.076, i, 0.06, 0, 28); ombreContact(c, q, 0.035, 0.6); remplir(c, q, '#6f9a45'); for (const k of [0.84, 0.62, 0.4]) { const f = ovale(0, 0, 0.076 * k, 0.074 * k, i + k * 10, 0.13, k * 4, 22); remplir(c, f, melanger('#d2e29a', '#7fa850', k)); filet(c, f, alpha('#35561f', 0.7), 0.006, true); } for (let j = 0; j < 6; j++) filet(c, v([0, 0], [Math.cos(j * 1.05) * 0.066, Math.sin(j * 1.05) * 0.066]), alpha('#eaf3cb', 0.55), 0.005); contourEncre(c, q, { ep: 0.011, graine: i }); }
  else if (i % 3 === 1) { for (const s of [-1, 1, 0]) { const a = courbe(v([-0.1, s * 0.03 - 0.022], [0.02, s * 0.03 - 0.016], [0.11, s * 0.036], [0.02, s * 0.03 + 0.016], [-0.1, s * 0.03 + 0.022], [-0.1, s * 0.03 - 0.022]), 4); ombreContact(c, a, 0.02, 0.55); remplir(c, a, s ? '#d9742a' : '#e8873a'); for (let j = 0; j < 4; j++) filet(c, v([-0.07 + j * 0.035, s * 0.03 - 0.012], [-0.065 + j * 0.035, s * 0.03 - 0.002]), alpha('#8a3f10', 0.6), 0.005); contourEncre(c, a, { ep: 0.009, graine: i }); for (const e of [-0.014, 0, 0.014]) filet(c, v([-0.1, s * 0.03], [-0.15, s * 0.034 + e]), '#4f7f35', 0.01); } }
  else { const q = ovale(0, 0, 0.058, 0.056, i, 0.05, 0, 24); ombreContact(c, q, 0.03, 0.6); remplir(c, q, '#e9dccb'); remplir(c, ovale(-0.012, 0, 0.04, 0.045, i, 0.06, 0, 18), alpha('#a3406e', 0.75)); bomber(c, q, 0.6); contourEncre(c, q, { ep: 0.011, graine: i }); for (const e of [-0.5, 0, 0.5]) { const f = ruban(courbe(v([-0.04, 0], [-0.085, e * 0.06], [-0.13, e * 0.12]), 4), 0.02); polygoneEncre(c, f, '#5f9040', { ep: 0.006 }); } }
}
const gros = (r: number): readonly number[] => [r, r * 0.96];
const fruit = (c: Ctx, i: number): void => {
  const [rx, ry] = gros(0.058 + 0.008 * hacher(i, 72)) as [number, number]; const q = ovale(0, 0, rx, ry, i, 0.03, 0, 20); const t = ['#c5352b', '#d4a63a', '#8fae3f', '#b8432f'][i % 4]!;
  ombreContact(c, q, 0.035, 0.6); remplir(c, q, t); bomber(c, q, 0.7); remplir(c, ovale(-rx * 0.35, -rx * 0.4, rx * 0.3, rx * 0.2, 1, 0, -0.6, 10), alpha('#fff6e0', 0.55)); filet(c, v([0, 0], [0.012, -0.022]), '#3a2416', 0.011); contourEncre(c, q, { ep: 0.014, graine: i });
};
/** Une barre de métal couchée, aux bouts coupés net. */
const lingotin = (c: Ctx, t: string, i: number): void => { const q = rectangleArrondi(0, 0, 0.2, 0.062, 0.008); ombreContact(c, q, 0.03, 0.6); remplir(c, q, t); remplir(c, rectangle(0, -0.019, 0.19, 0.016), eclaircir(t, 0.4)); remplir(c, rectangle(0, 0.022, 0.19, 0.014), assombrir(t, 0.35)); contourEncre(c, q, { ep: 0.012, graine: i }); };
/** Ce que l'on ne sait pas dessiner autrement : un petit sac noué, jamais un légume. */
const ballot = (c: Ctx, i: number): void => { const q = ovale(0, 0, 0.066, 0.06, i, 0.06, 0, 22); ombreContact(c, q, 0.03, 0.55); remplir(c, q, '#cdb488'); bomber(c, q, 0.55); filet(c, ovale(0, 0, 0.022, 0.02, 1, 0, 0, 14), '#7a5a34', 0.014, true); contourEncre(c, q, { ep: 0.012, graine: i }); };
/** Ce qu'une caisse ou un tonneau garde en plus des légumes, du pain et des œufs. */
const AUTRES: Readonly<Record<string, (c: Ctx, i: number) => void>> = {
  fruits: fruit,
  ...Object.fromEntries(Object.entries({ fer: '#8b8f9a', cuivre: '#c9713a', etain: '#b9bec6', plomb: '#6d7280', bronze: '#a97a3a', acier: '#aeb9c8' }).map(([r, t]) => [r, (c: Ctx, i: number): void => lingotin(c, t, i)])),
  raisin: (c, i) => { for (let j = 0; j < 11; j++) { const y = j < 4 ? -0.045 : j < 7 ? -0.012 : j < 10 ? 0.02 : 0.052; const x = (j < 4 ? j - 1.5 : j < 7 ? j - 5 : j < 10 ? (j - 8) * 0.8 : 0) * 0.033; boule(c, x, y, 0.021, j % 3 ? '#6a3a78' : '#835092', i + j); } filet(c, v([0, -0.06], [0.014, -0.09]), '#6f8a3a', 0.012); },
  legumes_serre: (c, i) => { const q = ovale(0, 0, 0.066, 0.062, i, 0.08, 0, 24); const t = i % 2 ? '#d2452c' : '#7f9f3a'; ombreContact(c, q, 0.03, 0.6); remplir(c, q, t); bomber(c, q, 0.7); for (let j = 0; j < 5; j++) filet(c, v([0, 0], [Math.cos(j * 1.257) * 0.03, Math.sin(j * 1.257) * 0.03]), '#3f6a2c', 0.012); contourEncre(c, q, { ep: 0.012, graine: i }); },
  paille: (c, i) => { const q = rectangleArrondi(0, 0, 0.19, 0.12, 0.03); ombreContact(c, q, 0.03, 0.5); paille(c, q, { graine: i, teinte: '#d8b45a', desordre: 0.5 }); filet(c, v([0.01, -0.06], [0.01, 0.06]), '#8a5a2c', 0.014); contourEncre(c, q, { ep: 0.012, graine: i }); },
  poterie: (c, i) => { const q = ovale(0, 0, 0.07, 0.068, i, 0.02, 0, 26); ombreContact(c, q, 0.03, 0.6); remplir(c, q, i % 2 ? '#b8643f' : '#a5563a'); bomber(c, q, 0.5); const t = ovale(0, 0, 0.04, 0.038, 1, 0, 0, 20); remplir(c, t, '#3a1f16'); ombreInterne(c, t, 0.02, 0.6); contourEncre(c, q, { ep: 0.012, graine: i }); },
  clous: (c, i) => { const q = ovale(0, 0, 0.07, 0.062, i, 0.07, 0, 22); ombreContact(c, q, 0.03, 0.5); remplir(c, q, '#8a6a48'); for (let j = 0; j < 7; j++) { const a = hacher(i, j, 51) * 6.283; const [x, y] = [(hacher(i, j, 52) - 0.5) * 0.06, (hacher(i, j, 53) - 0.5) * 0.05]; filet(c, v([x, y], [x + Math.cos(a) * 0.035, y + Math.sin(a) * 0.035]), '#4a4a54', 0.009); rivet(c, x, y, 0.008, '#9a98a4'); } contourEncre(c, q, { ep: 0.011, graine: i }); },
  charbon: (c, i) => { for (let j = 0; j < 4; j++) { const q = ovale((j % 2 - 0.5) * 0.065, (Math.floor(j / 2) - 0.5) * 0.06, 0.04, 0.034, i + j, 0.2, hacher(i, j) * 3, 9); ombreContact(c, q, 0.02, 0.5); remplir(c, q, j % 2 ? '#2b2930' : '#3b3842'); filet(c, v([(j % 2 - 0.5) * 0.065 - 0.015, (Math.floor(j / 2) - 0.5) * 0.06 - 0.008], [(j % 2 - 0.5) * 0.065 + 0.012, (Math.floor(j / 2) - 0.5) * 0.06 - 0.014]), '#8b8894', 0.007); contourEncre(c, q, { ep: 0.01, graine: i + j }); } },
};

// ───────────── La caisse : quatre couches de dix ─────────────

export const PLACES_CAISSE = 40;
/** Dix par couche, en trois rangs ; chaque couche se décale un peu sur celle du dessous. */
export function placesCaisse(stock: Stock, l: number, h: number): PlaceVue[] {
  const [L, H] = [l - 0.12, h - 0.12];
  return uneParUne(stock, PLACES_CAISSE).map((quoi, i) => {
    const [e, j] = [Math.floor(i / 10), i % 10];
    const [n, u, rang] = j < 4 ? [4, j, 0] : j < 7 ? [3, j - 4, 1] : [3, j - 7, 2];
    const x = ((u + 0.5) / n - 0.5) * (L - 0.06) + (e % 2 ? 0.02 : -0.02) + (hacher(i, 5) - 0.5) * 0.024; const y = (rang - 1) * H * 0.31 + (e % 2 ? -0.018 : 0.018) + (hacher(i, 6) - 0.5) * 0.024;
    return { x: Math.max(-L / 2 + 0.05, Math.min(L / 2 - 0.05, x)), y, a: (hacher(i, 8) - 0.5) * 2, quoi, couche: e };
  });
}
export function caissePleine(p: Plan): ObjetScene[] {
  const { l, h } = p;
  return [objetMeuble(p, rectangle(0, 0, l, h), (c) => {
    const q = rectangle(0, 0, l, h); const [L, H] = [l - 0.12, h - 0.12]; const d = rectangle(0, 0, L, H);
    const places = placesCaisse(p.stock!, l, h); const n = places.length;
    plateau(c, 0, 0, L, H, 5, assombrir(CHENE, 0.45), { graine: 6 }); ombreInterne(c, d, 0.1, 0.6);
    c.save(); tracer(c, d); c.clip();
    if (n) { const k = Math.min(1, n / 10); paille(c, onduler(rectangleArrondi(0, 0, L * (0.64 + 0.36 * k), H * (0.62 + 0.38 * k), 0.08), 0.03, 3), { graine: 3, teinte: '#d8b45a', desordre: 0.9 }); }
    places.forEach((m, i) => { if (m.couche && i % 10 === 0) remplir(c, d, alpha('#1a0f0c', 0.2)); poser(c, m.x, m.y, m.a, (m.quoi === 'oeufs' ? 1.3 : 0.96) * (0.88 + 0.06 * m.couche), () => vivre(c, m.quoi, i * 7 + m.couche)); });
    ombreInterne(c, d, 0.05 + 0.05 * (1 - n / PLACES_CAISSE), 0.55); c.restore(); contourEncre(c, d, { ep: 0.013, graine: 2 });
    for (const s of [-1, 1]) {
      latte(c, 0, s * (h / 2 - 0.032), l, 0.065, '#b9834a', { graine: 4 + s, ep: 0.017, relief: 1, usure: 0.4 }); latte(c, s * (l / 2 - 0.032), 0, h, 0.065, '#c89552', { angle: Math.PI / 2, graine: 7 + s, ep: 0.017, relief: 1 });
      for (const e of [-1, 1]) ferrure(c, s * (l / 2 - 0.045), e * (h / 2 - 0.034), 0.1, 0.062, { couleur: FER, graine: 3 });
      const a = courbe(v([s * l * 0.5, -0.1], [s * (l / 2 + 0.045), -0.06], [s * (l / 2 + 0.045), 0.06], [s * l * 0.5, 0.1]), 5); filet(c, a, PALETTE.encre, 0.032); filet(c, a, '#c9a873', 0.018);
    }
    contourEncre(c, q, { ep: 0.024, graine: 3 });
  })];
}

// ───────────── Le panier : huit places ─────────────

export const PLACES_PANIER = 8;
export const placesPanier = (stock: Stock, r: number): PlaceVue[] => uneParUne(stock, PLACES_PANIER).map((quoi, i) => { const a = i < 5 ? i * 1.257 + 0.4 : (i - 5) * 2.094; const d = r * (i < 5 ? 0.56 : 0.2); return { x: Math.cos(a) * d, y: Math.sin(a) * d, a: a + hacher(i, 31), quoi, couche: i < 5 ? 0 : 1 }; });
export function panierPlein(p: Plan): ObjetScene[] {
  const osier = p.nuance(p.teinte ?? ['#c99a55', '#b98a4a', '#c08c48'][p.modele]!, 1, 0.1);
  const r = p.l / 2 - 0.022;
  return [objetMeuble(p, ovale(0, 0, r, r, p.graine, 0.015, 0, 40), (c) => {
    for (const s of [-1, 1]) { const anse = v([s * (r - 0.02), -0.055], [s * (r + 0.016), -0.035], [s * (r + 0.016), 0.035], [s * (r - 0.02), 0.055]); filet(c, anse, PALETTE.encre, 0.034); filet(c, anse, eclaircir(osier, 0.2), 0.017); }
    const dehors = corbeille(c, r, r, osier, p.graine);
    c.save(); tracer(c, dehors); c.clip();
    placesPanier(p.stock!, r).forEach((q, i) => poser(c, q.x, q.y, q.a, q.quoi === 'oeufs' ? 1.35 : 0.92, () => vivre(c, q.quoi, i * 7 + p.graine % 5)));
    c.restore(); ombreInterne(c, dehors, 0.07, 0.35);
    couronneOsier(c, r, r, osier, p.graine);
  })];
}

// ───────────── La table à fromages : trois étages de meules ─────────────

export const PLACES_FROMAGES = 30;
export const placesFromages = (stock: Stock): PlaceVue[] => { const P = [[6, 0], [5, 1], [4, 2]].flatMap(([m, e]) => Array.from({ length: m! * 2 }, (_, i) => ({ x: ((i % m!) - (m! - 1) / 2) * 0.245, y: (i < m! ? -0.135 : 0.135) - e! * 0.018, a: 0, couche: e! }))); return uneParUne(stock, PLACES_FROMAGES).map((quoi, i) => ({ ...P[i]!, quoi })); };
export const tableFromages = (p: Plan): ObjetScene[] => [objetMeuble(p, rectangle(0, 0, p.l, p.h), (c) => fromages(c, placesFromages(stockDe(p, { fromage: 22 })), p.modele ? ['#7d4f2c', '#8a5a34'] : ['#a5703f', '#b07a44']))];
/** La table à claies : trente meules en trois étages, chacune avec sa croûte. */
function fromages(c: Ctx, places: readonly PlaceVue[], bois: readonly [string, string]): void {
  const q = rectangle(0, 0, 1.64, 0.72); ombreContact(c, q, 0.14, 0.6); remplir(c, q, '#3a2012'); for (let i = 0; i < 17; i++) latte(c, -0.72 + i * 0.09, 0, 0.66, 0.05, bois[i % 2]!, { angle: Math.PI / 2, graine: i, ep: 0.011 });
  for (const s of [-1, 1]) { latte(c, 0, s * 0.33, 1.64, 0.06, '#c89552', { graine: 4 + s, ep: 0.016, relief: 1 }); latte(c, s * 0.79, 0, 0.72, 0.06, '#c89552', { angle: Math.PI / 2, graine: 7 + s, ep: 0.016, relief: 1 }); for (const e of [-1, 1]) ferrure(c, s * 0.78, e * 0.328, 0.09, 0.058, { couleur: FER, graine: 3 }); } contourEncre(c, q, { ep: 0.024, graine: 3 });
  places.forEach((p, i) => { const t = ['#e8c468', '#f2e4b8', '#d9a24a', '#c96a3a', '#efe9dc'][Math.floor(hacher(i, 21) * 5)]!; const r = 0.112 + 0.008 * hacher(i, 22); const tour = ovale(p.x, p.y, r, r, i, 0.02, 0, 32); ombreContact(c, tour, 0.05 + p.couche * 0.02, 0.6); remplir(c, tour, assombrir(t, 0.28)); poser(c, p.x - 0.005, p.y - 0.009, hacher(i, 23) * 6, 1, () => { fromage(c, 0, 0, r * 0.9, t, i, i % 7 === 3); if (t === '#efe9dc') for (let j = 0; j < 12; j++) remplir(c, ovale((hacher(i, j, 1) - 0.5) * r * 1.2, (hacher(i, j, 2) - 0.5) * r * 1.2, 0.01, 0.007, j, 0.1, j, 8), alpha('#5f7a8a', 0.6)); else { for (let j = -2; j < 3; j++) filet(c, v([-r * 0.55, j * r * 0.22], [r * 0.55, j * r * 0.22 + 0.006]), alpha(assombrir(t, 0.4), 0.3), 0.006); } }); contourEncre(c, tour, { ep: 0.013, graine: i }); });
}

// ───────────── Le coffre à vêtements, ouvert : vingt-quatre étoffes pliées ─────────────

export const PLACES_COFFRE = 24;
const ETOFFES: Readonly<Record<string, string>> = { tissu: '#4f7fa8', fil: '#e6d8b4', cuir: '#8a5634', fourrures: '#7a5a40', peaux: '#a07a50', laine: '#efe8d8', lin: '#d9cfae', manteaux: '#5a4636', habits_noblesse: '#7c1c3f', habits_cour: '#27549a', beaux_habits: '#6b3a78', habits_chauds: '#8a4a30', habits_metier: '#4c6b3a', habits_paysan: '#9a8258', tapis: '#9c3428', vetements: '#b08a5a', capuchons: '#6a7a4a', chapeaux: '#5f4a3a', chaperons: '#8a3a34' };
/** Ce que le coffre à vêtements garde d'autre : livres, bougies, teinture, barres, bijoux et pierres, chacun comme il est. */
function precieux(c: Ctx, quoi: string, i: number): void {
  if (quoi === 'livres') return livreFerme(c, 0, 0, 0.1, 0.13, 0, ['#9c3428', '#2f5d7c', '#4c7040'][i % 3]!, i);
  if (quoi === 'bougies') { const q = rectangleArrondi(0, 0, 0.034, 0.15, 0.012); ombreContact(c, q, 0.02, 0.5); remplir(c, q, '#f1e6c4'); filet(c, v([0, -0.075], [0, -0.095]), '#4a3222', 0.009); contourEncre(c, q, { ep: 0.01, graine: i }); return; }
  if (quoi === 'cuivre' || quoi === 'etain' || quoi === 'or' || quoi === 'argent') return lingotin(c, { cuivre: '#c9713a', etain: '#b9bec6', or: '#e2ae3a', argent: '#d3d7df' }[quoi], i);
  if (estBijou(quoi) || quoi.startsWith('monture') || ['lapis_lazuli', 'emeraude', 'diamant'].includes(quoi)) return joyau(c, quoi, 0, 0, 1, i);
  ballot(c, i);
}
/** Six piles de quatre, le linge dessous, les choses précieuses par-dessus : on voit dépasser un bord de chacune. */
export const placesCoffre = (stock: Stock, L: number, H: number): PlaceVue[] => uneParUne(stock, PLACES_COFFRE).sort((a, b) => Number(b in ETOFFES) - Number(a in ETOFFES)).map((quoi, i) => { const [e, j] = [Math.floor(i / 6), i % 6]; return { x: ((j + 0.5) / 6 - 0.5) * L, y: (e - 1.5) * -H * 0.09, a: (hacher(i, 61) - 0.5) * 0.08, quoi, couche: e }; });
export function coffreOuvert(p: Plan): ObjetScene[] {
  const { l, h } = p; const [H, L] = [h - 0.02, l - 0.07]; const [cy, ch] = [H * 0.155, H * 0.66];
  return [objetMeuble(p, rectangleArrondi(0, 0, l - 0.05, H, 0.03), (c) => {
    coffre(c, p, { y: 0, l, h: H, etat: 'ouvert', fer: false, bandes: 2, serrures: 1 }, p.nuance(p.teinte ?? ['#a8683f', '#7d4a2b', '#3f7f78'][p.modele]!, 1, 0.12), '#a87443', FER, METAUX.or);
    const d = rectangle(0, cy, L - 0.1, ch - 0.1); polygoneEncre(c, d, '#33231d', { ep: 0.02, graine: p.graine });
    c.save(); tracer(c, d); c.clip();
    const { ouvert: _o, ...stock } = p.stock!;
    placesCoffre(stock, L - 0.12, ch).forEach((q, i) => { if (!(q.quoi in ETOFFES)) return poser(c, q.x, cy + q.y * 1.3, 0, 0.9, () => precieux(c, q.quoi, i)); const t = ETOFFES[q.quoi] ?? '#b08a5a'; lingePlie(c, q.x, cy + q.y, (L - 0.12) / 6 - 0.008, ch * 0.52, i % 2 ? t : melanger(t, '#ffffff', 0.12), i, q.a); });
    c.restore(); ombreInterne(c, d, 0.05, 0.5);
  })];
}
