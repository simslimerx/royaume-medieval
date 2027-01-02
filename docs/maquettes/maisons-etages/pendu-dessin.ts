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
import { blocsPierre, planches } from './rendu/textures';
import { biseau, bomber, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Le tonneau qui se vide et la viande pendue, vus d'en haut. Contenances du jeu : 16 et 12. */
type Ctx = CanvasRenderingContext2D;
export type Dedans = 'vin' | 'biere' | 'viande' | 'poisson';
export const [PLEIN_TONNEAU, CROCHETS] = [16, 12];
const BOIS = '#a5703f';
/** L'intérieur d'un tonneau ou d'une cuve : les parois, le fond, et ce qui reste dedans. `forme` : son contour, à une part de sa taille. */
function interieur(c: Ctx, forme: (k: number) => Vec[], rx: number, ry: number, quoi: Dedans, part: number, pieces: number, paroi: string): void {
  const bord = forme(1);
  c.save(); tracer(c, bord); c.clip();
  // Plus il est vide, plus on voit les parois.
  remplir(c, bord, assombrir(paroi, 0.45));
  const [haut, pied] = [bord, forme(0.66)];
  for (let i = 0; i < haut.length; i += 2) filet(c, [haut[i]!, pied[i]!], alpha(PALETTE.encre, 0.4), 0.008);
  planches(c, pied, { teinte: assombrir(paroi, 0.4), largeur: 0.09, longueur: 2, graine: 8 }); contourEncre(c, pied, { ep: 0.01, graine: 2 });
  if ((quoi === 'vin' || quoi === 'biere') && part > 0) {
    const f = 0.66 + 0.33 * part; const eau = forme(f); const teinte = quoi === 'vin' ? '#7c1f36' : '#c8862c';
    remplir(c, eau, assombrir(teinte, 0.3 * (1 - part)));
    if (quoi === 'biere') { c.save(); tracer(c, eau); c.clip(); for (let i = 0; i < 40 + rx * 60; i++) { const a = hacher(i, 2) * 6.283; const d = f * (0.66 + 0.4 * hacher(i, 3)); remplir(c, ovale(Math.cos(a) * d * rx, Math.sin(a) * d * ry, 0.018 + 0.014 * hacher(i, 4), 0.016 + 0.012 * hacher(i, 5), 1, 0, 0, 10), alpha('#fff3d2', 0.85)); } c.restore(); }
    for (const [a, d] of [[-2.5, 0.62], [-2.2, 0.36]] as const) filet(c, courbe([-0.35, 0, 0.35].map((u) => ({ x: Math.cos(a + u) * rx * f * (d + (u ? 0 : 0.06)), y: Math.sin(a + u) * ry * f * (d + (u ? 0 : 0.06)) })), 6), alpha('#fff6e6', 0.55), 0.016);
    contourEncre(c, eau, { ep: 0.012, graine: 2 });
  }
  if (quoi === 'viande' || quoi === 'poisson') {
    if (pieces) remplir(c, forme(0.7 + 0.28 * part), '#e9e4d6');
    for (let i = 0; i < pieces; i++) {
      // Deux couches, la plus haute en dernier : c'est elle qu'on prend d'abord.
      const couche = Math.floor(i / 8); const a = i * 2.4 + couche * 0.9; const d = 0.8 * Math.sqrt(((i % 8) + 0.3) / 8);
      const [px, py] = [Math.cos(a) * d * rx, Math.sin(a) * d * ry]; const g = Math.min(1.35, Math.max(0.7, Math.sqrt(rx * ry) / 0.25));
      if (quoi === 'poisson') poisson(c, px, py, 0.18 * g, a + 0.9, i % 2 ? '#8fa3ad' : '#c98a78', i); else { c.save(); c.translate(px, py); c.rotate(a); provision(c, 0, 0, 0.135 * g, 'jambon', i); c.restore(); }
      if (i === 7 && pieces > 8) remplir(c, bord, alpha('#1a0e08', 0.3));
    }
  }
  ombreInterne(c, bord, 0.05 + 0.1 * (1 - part), 0.6);
  c.restore(); contourEncre(c, bord, { ep: 0.02, graine: 2 });
}
export function dessinerTonneau(c: Ctx, x: number, y: number, quoi: Dedans, n: number, k: number, o: { rx?: number; ry?: number; couvercle?: boolean; places?: number } = {}): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const [rx, ry] = [o.rx ?? 0.34, o.ry ?? 0.34];
  if (o.couvercle !== false) { const couvercle = ovale(-rx * 0.9, ry, 0.2, 0.17, 2, 0, 0.3, 34); ombreContact(c, couvercle, 0.05, 0.5); planches(c, couvercle, { teinte: eclaircir(BOIS, 0.08), largeur: 0.1, longueur: 2, graine: 3, angle: 0.4 }); contourEncre(c, couvercle, { ep: 0.024, graine: 3 }); }
  const tour = ovale(0, 0, rx, ry, 1, 0, 0, 44); const douves = Math.round((rx + ry) * 30);
  ombreContact(c, tour, 0.12, 0.6);
  douelles(c, rx, ry, 0, 0.055, douves, eclaircir(BOIS, 0.08), 5, 1); cercle(c, rx, ry, 0.04, 0.026, METAUX.fer, 6); douelles(c, rx, ry, 0.062, 0.09, douves, eclaircir(BOIS, 0.24), 5, 0.35);
  interieur(c, (f) => ovale(0, 0, (rx - 0.09) * f, (ry - 0.09) * f, 1, 0, 0, 40), rx - 0.09, ry - 0.09, quoi, n / (o.places ?? PLEIN_TONNEAU), Math.ceil(n), BOIS);
  contourEncre(c, tour, { ep: 0.03, graine: 5 });
  c.restore();
}
/** Une cuve de pierre, carrée, scellée au sol. */
export function dessinerCuve(c: Ctx, x: number, y: number, quoi: Dedans, n: number, k: number): void {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  const q = rectangle(0, 0, 1.3, 0.9); ombreContact(c, q, 0.12, 0.55); blocsPierre(c, q, { teinte: '#a79d8e', largeur: 0.26, hauteur: 0.13, graine: 5 }); biseau(c, q, 0.035, 1); contourEncre(c, q, { ep: 0.03, graine: 3 });
  interieur(c, (f) => rectangleArrondi(0, 0, 1.04 * f, 0.64 * f, 0.06), 0.5, 0.3, quoi, n / PLEIN_TONNEAU, n, '#8b8378');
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
