import { METAUX } from './donnees/finitions';
import { hacher } from './rendu/alea';
import { contourEncre, remplir, tracer } from './rendu/encre';
import { courbe, ovale, rectangle } from './rendu/formes';
import { type Pendu, pendre } from './rendu/meubles/conserves';
import { provision } from './rendu/meubles/objets';
import { ferrure, filet, latte } from './rendu/meubles/outils';
import { poisson } from './rendu/meubles/reserves';
import { cercle, douelles } from './rendu/meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { planches } from './rendu/textures';
import { ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Le tonneau qui se vide et la viande pendue, vus d'en haut. Contenances du jeu : 16 et 12. */
type Ctx = CanvasRenderingContext2D;
export type Dedans = 'vin' | 'biere' | 'viande' | 'poisson';
export const [PLEIN_TONNEAU, CROCHETS] = [16, 12];
const BOIS = '#a5703f';
export function dessinerTonneau(c: Ctx, x: number, y: number, quoi: Dedans, n: number, k: number): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  // Le couvercle, posé contre lui.
  const cx = -0.3; const cy = 0.33; const couvercle = ovale(cx, cy, 0.2, 0.17, 2, 0, 0.3, 34);
  ombreContact(c, couvercle, 0.05, 0.5); planches(c, couvercle, { teinte: eclaircir(BOIS, 0.08), largeur: 0.1, longueur: 2, graine: 3, angle: 0.4 }); contourEncre(c, couvercle, { ep: 0.024, graine: 3 });
  const R = 0.34; const tour = ovale(0, 0, R, R, 1, 0, 0, 44);
  ombreContact(c, tour, 0.12, 0.6);
  douelles(c, R, R, 0, 0.055, 20, eclaircir(BOIS, 0.08), 5, 1); cercle(c, R, R, 0.04, 0.026, METAUX.fer, 6); douelles(c, R, R, 0.062, 0.09, 20, eclaircir(BOIS, 0.24), 5, 0.35);
  const bord = ovale(0, 0, R - 0.09, R - 0.09, 1, 0, 0, 40); const r = R - 0.09;
  const part = n / PLEIN_TONNEAU;
  c.save(); tracer(c, bord); c.clip();
  // Les parois, puis le fond : plus il est vide, plus on les voit.
  remplir(c, bord, assombrir(BOIS, 0.45));
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; filet(c, [{ x: Math.cos(a) * r, y: Math.sin(a) * r }, { x: Math.cos(a) * r * 0.6, y: Math.sin(a) * r * 0.6 }], alpha(PALETTE.encre, 0.45), 0.008); }
  const bas = ovale(0, 0, r * 0.66, r * 0.66, 1, 0, 0, 34); planches(c, bas, { teinte: assombrir(BOIS, 0.4), largeur: 0.09, longueur: 2, graine: 8 }); contourEncre(c, bas, { ep: 0.01, graine: 2 });
  if ((quoi === 'vin' || quoi === 'biere') && n) {
    const rr = r * (0.66 + 0.33 * part); const eau = ovale(0, 0, rr, rr, 2, 0, 0, 40); const teinte = quoi === 'vin' ? '#7c1f36' : '#c8862c';
    remplir(c, eau, assombrir(teinte, 0.3 * (1 - part)));
    if (quoi === 'biere') for (let i = 0; i < 46; i++) { const a = hacher(i, 2) * 6.283; const d = rr * (0.62 + 0.36 * hacher(i, 3)); remplir(c, ovale(Math.cos(a) * d, Math.sin(a) * d, 0.016 + 0.014 * hacher(i, 4), 0.016 + 0.012 * hacher(i, 5), 1, 0, 0, 10), alpha('#fff3d2', 0.85)); }
    for (const [a, d] of [[-2.5, 0.62], [-2.2, 0.36]] as const) filet(c, courbe([{ x: Math.cos(a - 0.35) * rr * d, y: Math.sin(a - 0.35) * rr * d }, { x: Math.cos(a) * rr * (d + 0.06), y: Math.sin(a) * rr * (d + 0.06) }, { x: Math.cos(a + 0.35) * rr * d, y: Math.sin(a + 0.35) * rr * d }], 6), alpha('#fff6e6', 0.55), 0.016);
    contourEncre(c, eau, { ep: 0.012, graine: 2 });
  }
  if (quoi === 'viande' || quoi === 'poisson') {
    if (n) { const sel = ovale(0, 0, r * (0.7 + 0.28 * part), r * (0.7 + 0.28 * part), 4, 0.04, 0, 30); remplir(c, sel, '#e9e4d6'); }
    for (let i = 0; i < n; i++) {
      // Deux couches, la plus haute en dernier : c'est elle qu'on prend d'abord.
      const couche = Math.floor(i / 8); const a = i * 2.4 + couche * 0.9; const d = r * 0.8 * Math.sqrt(((i % 8) + 0.3) / 8);
      const [px, py] = [Math.cos(a) * d, Math.sin(a) * d];
      if (quoi === 'poisson') poisson(c, px, py, 0.18, a + 0.9, i % 2 ? '#8fa3ad' : '#c98a78', i); else { c.save(); c.translate(px, py); c.rotate(a); provision(c, 0, 0, 0.135, 'jambon', i); c.restore(); }
      if (i === 7 && i < n - 1) remplir(c, bord, alpha('#1a0e08', 0.3));
    }
  }
  ombreInterne(c, bord, 0.05 + 0.1 * (1 - part), 0.6);
  c.restore(); contourEncre(c, bord, { ep: 0.02, graine: 2 }); contourEncre(c, tour, { ep: 0.03, graine: 5 });
  c.restore();
}
const PENDUS: readonly Pendu[] = ['jambon', 'saucisses', 'lard', 'jambon', 'jambon', 'saucisses', 'lard', 'jambon', 'saucisses', 'jambon', 'lard', 'jambon'];
/** La barre à crochets du jeu, avec un crochet par quartier. `x`, `y` : le milieu de la barre. */
export function dessinerCrochets(c: Ctx, x: number, y: number, n: number, k: number): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const l = 2.1; const pas = (l - 0.14) / CROCHETS; const ici = (i: number): number => (i - (CROCHETS - 1) / 2) * pas;
  ombreContact(c, rectangle(0, 0, l, 0.075), 0.06, 0.5);
  for (const s of [-1, 1]) ferrure(c, s * (l / 2 - 0.1), -0.05, 0.16, 0.05, { angle: Math.PI / 2, couleur: METAUX.fer, graine: 3 + s });
  latte(c, 0, 0, l, 0.085, '#8a5230', { graine: 4, usure: 0.5, ep: 0.026, relief: 1 });
  for (let i = 0; i < CROCHETS; i++) { const [a, b] = [ici(i), 0.03]; const s = courbe([{ x: a - 0.018, y: b - 0.02 }, { x: a + 0.012, y: b - 0.03 }, { x: a + 0.012, y: b + 0.02 }, { x: a - 0.004, y: b + 0.06 }, { x: a - 0.028, y: b + 0.04 }], 5); filet(c, s, PALETTE.encre, 0.028); filet(c, s, '#a9a7b0', 0.013); }
  for (const pair of [0, 1]) for (let i = pair; i < n; i += 2) pendre(c, ici(i), 0.06 + (pair ? 0.03 : 0), 0.36 * (pair ? 0.92 : 1), PENDUS[i]!, 5 + i * 3, (hacher(5, i, 31) - 0.5) * 0.16);
  c.restore();
}
