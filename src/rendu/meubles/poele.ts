import type { Richesse } from '../../donnees/richesses-meubles';
import { feuParOuvertures } from '../../jeu/moteur/murs-lumiere';
import type { ObjetScene } from '../contrat';
import { TRAIT, contourEncre, ligneEncre, polygoneEncre, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { alpha, eclaircir } from '../palette';
import { blocsPierre, planches } from '../textures';
import { biseau, ombreContact } from '../volume';
import { CH, FO, richesseDe } from './meubles-riches';
import { type Ctx, type Plan, eclairage, objetMeuble } from './outils';

/** Poêle de faïence vu d'en haut : sa dalle de pierre, ses carreaux peints un à un, sa couronne, sa cheminée ronde au milieu, et le milieu de chaque face ouvert sur le feu. */
function dessiner(c: Ctx, r: Richesse, brule: boolean): void {
  const or = ['#6a6873', '#7d7b86', '#dba947', '#f0c24e'][r]!; const couleurs = [['#a8593a', '#a8593a'], ['#4f7f4a', '#5d8f55'], ['#3d6c9c', '#f2ecdd'], ['#2f5f93', '#f6efdc']][r]!;
  const dalle = rectangleArrondi(0, 0.1, 1.62, 1.66, 0.05); ombreContact(c, dalle, 0.06, 0.45); blocsPierre(c, dalle, { teinte: r === 3 ? '#ece6da' : '#a89d8c', largeur: r === 3 ? 0.55 : 0.42, hauteur: r === 3 ? 0.55 : 0.28, graine: 6 }); if (r === 3) { c.strokeStyle = or; c.lineWidth = 0.016; tracer(c, rectangleArrondi(0, 0.1, 1.52, 1.56, 0.04)); c.stroke(); } biseau(c, dalle, 0.025, 1); contourEncre(c, dalle, { ep: TRAIT.fin, graine: 2 });
  /** Les quatre faces du corps : le milieu du bord, l'angle qui met le dehors vers +y, et la profondeur de l'ouverture. */
  const FACES = [[0, 0.48, 0, 0.17], [0.6, -0.06, -CH, 0.15], [0, -0.6, Math.PI, 0.115], [-0.6, -0.06, CH, 0.15]] as const;
  const face = (f: (d: number) => void): void => { for (const [x, y, a, d] of FACES) { c.save(); c.translate(x, y); c.rotate(a); f(d); c.restore(); } };
  // Le feu brûle sous le bord : d'en haut, on ne voit que sa lumière, qui s'étale en éventail sur la dalle et le plancher, coupée par les barreaux.
  c.save(); tracer(c, dalle); c.clip();
  if (brule) face(() => {
    for (let i = 0; i < 7; i++) { const w = 0.2 + i * 0.018; const W = 0.4 + i * 0.07; const D = 0.95 - i * 0.03; const g = c.createLinearGradient(0, -0.02, 0, D); g.addColorStop(0, alpha('#ffdf8e', 0.3)); g.addColorStop(0.3, alpha('#ffab45', 0.17)); g.addColorStop(0.7, alpha('#ff8a2a', 0.06)); g.addColorStop(1, alpha('#ff8a2a', 0)); c.fillStyle = g; tracer(c, courbe([{ x: -w, y: -0.03 }, { x: -W, y: D * 0.75 }, { x: 0, y: D }, { x: W, y: D * 0.75 }, { x: w, y: -0.03 }], 8)); c.fill(); }
    for (const u of [-0.6, 0, 0.6]) { const g = c.createLinearGradient(0, 0, 0, 0.5); g.addColorStop(0, alpha('#4a1f0c', 0.2)); g.addColorStop(1, alpha('#4a1f0c', 0)); c.fillStyle = g; tracer(c, [{ x: u * 0.2 - 0.008, y: 0 }, { x: u * 0.2 + 0.008, y: 0 }, { x: u * 0.52 + 0.03, y: 0.5 }, { x: u * 0.52 - 0.03, y: 0.5 }]); c.fill(); }
  });
  c.restore();
  /** Une braise tombée, avec sa petite lueur. */
  const braise = (x: number, y: number, s: number, g: number): void => { if (!brule) return polygoneEncre(c, ovale(x, y, s, s * 0.78, g, 0.2, g, 10), '#4a423e', { ep: 0.005 }); const h = c.createRadialGradient(x, y, 0, x, y, s * 3); h.addColorStop(0, alpha('#ffb04a', 0.7)); h.addColorStop(1, alpha('#ff7a26', 0)); c.fillStyle = h; c.fillRect(x - s * 3, y - s * 3, s * 6, s * 6); polygoneEncre(c, ovale(x, y, s, s * 0.78, g, 0.2, g, 10), '#7a2a12', { ep: 0.005 }); polygoneEncre(c, ovale(x - s * 0.15, y - s * 0.15, s * 0.5, s * 0.36, g, 0.2, g, 8), '#ffc35a', { ep: 0.001 }); };
  const cendres = (x: number, y: number, l: number, h: number, g: number): void => { for (let i = 0; i < 4; i++) { c.fillStyle = alpha(i % 2 ? '#d8d0c6' : '#8f877f', 0.38); tracer(c, ovale(x + (i - 1.5) * l * 0.16, y + (i % 2 ? 0.006 : -0.004), l * (0.34 - i * 0.04), h * (0.8 - i * 0.1), g + i, 0.18, 0, 20)); c.fill(); } };
  /** Un étage carrelé : chaque carreau a son motif bleu, ses joints et son reflet. */
  const carrelage = (x: number, y: number, l: number, h: number, n: number, m: number, g: number): void => {
    if (!r) { const q = rectangleArrondi(x, y, l, h, 0.04); blocsPierre(c, q, { teinte: '#b0603e', largeur: 0.2, hauteur: 0.1, graine: g }); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); return; }
    const q = rectangleArrondi(x, y, l, h, 0.03); polygoneEncre(c, q, '#c9c0ac', { ep: TRAIT.moyen, graine: g }); const [u, v] = [l / n, h / m];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const [px, py] = [x - l / 2 + (i + 0.5) * u, y - h / 2 + (j + 0.5) * v]; const s = Math.min(u, v) * 0.44; const bleu = (i + j + g) % 2 === 1;
      const k = rectangleArrondi(px, py, u * 0.92, v * 0.92, 0.014); polygoneEncre(c, k, r === 1 ? (bleu ? couleurs[0]! : couleurs[1]!) : bleu ? (r === 3 ? ['#2f5f93', '#9c3a2c', '#2f7a63'][(i + 2 * j) % 3]! : couleurs[0]!) : ['#f2ecdd', '#ebe4d2', '#f6f1e5'][(i * 3 + j) % 3]!, { ep: 0.008, graine: i + j }); const t = r === 3 ? (bleu ? '#f3d98a' : ['#2f5f93', '#9c3a2c', '#2f7a63'][(i + j) % 3]!) : bleu ? '#e9eef0' : '#2f5f93';
      if (r === 1) { polygoneEncre(c, rectangleArrondi(px, py, u * 0.56, v * 0.56, 0.02), eclaircir(bleu ? couleurs[0]! : couleurs[1]!, 0.1), { ep: 0.005, graine: i }); ligneEncre(c, { x: px - u * 0.36, y: py - v * 0.36 }, { x: px + u * 0.12, y: py - v * 0.36 }, { ep: 0.014, graine: 1, couleur: alpha('#e9ffe0', 0.7) }); continue; }
      if ((i * 2 + j + g) % 3 === 0) { for (let a = 0; a < 4; a++) { const b = a * 1.571 + 0.785; polygoneEncre(c, ovale(px + Math.cos(b) * s * 0.45, py + Math.sin(b) * s * 0.45, s * 0.32, s * 0.16, 1, 0, b, 12), t, { ep: 0.003 }); } }
      else if ((i * 2 + j + g) % 3 === 1) { polygoneEncre(c, [{ x: px - s * 0.7, y: py }, { x: px, y: py - s * 0.7 }, { x: px + s * 0.7, y: py }, { x: px, y: py + s * 0.7 }], t, { ep: 0.003 }); polygoneEncre(c, ovale(px, py, s * 0.24, s * 0.24, 1, 0, 0, 12), bleu ? '#3d6c9c' : '#f2ecdd', { ep: 0.003 }); }
      else { for (let a = 0; a < 6; a++) { const b = a * 1.047; polygoneEncre(c, ovale(px + Math.cos(b) * s * 0.5, py + Math.sin(b) * s * 0.5, s * 0.17, s * 0.17, 1, 0, 0, 10), t, { ep: 0.002 }); } polygoneEncre(c, ovale(px, py, s * 0.2, s * 0.2, 1, 0, 0, 10), '#d9a441', { ep: 0.003 }); }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.fillStyle = alpha(t, 0.75); c.beginPath(); c.arc(px + sx * u * 0.38, py + sy * v * 0.38, 0.011, 0, 7); c.fill(); }
      ligneEncre(c, { x: px - u * 0.36, y: py - v * 0.37 }, { x: px + u * 0.1, y: py - v * 0.37 }, { ep: 0.01, graine: 1, couleur: alpha('#ffffff', 0.75) });
    }
  };
  const corps = rectangleArrondi(0, -0.06, 1.2, 1.08, 0.05); ombreContact(c, corps, 0.24, 0.65);
  carrelage(0, -0.06, 1.2, 1.08, 7, 6, 1);
  // La couronne, un étage plus haut, bordée d'une moulure blanche.
  const moulure = rectangleArrondi(0, -0.1, 0.84, 0.74, 0.06); ombreContact(c, moulure, 0.14, 0.65); polygoneEncre(c, moulure, ['#8f4a30', '#3f6a3c', '#f4eedf', '#eebf4c'][r]!, { ep: TRAIT.moyen, graine: 3 }); biseau(c, moulure, 0.03, 1); carrelage(0, -0.1, 0.7, 0.6, 5, 4, 2);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const z = ovale(sx * 0.38, -0.1 + sy * 0.33, 0.05, 0.05, 1, 0, 0, 20); ombreContact(c, z, 0.05, 0.6); polygoneEncre(c, z, or, { ep: 0.014 }); polygoneEncre(c, ovale(sx * 0.38 - 0.012, -0.1 + sy * 0.33 - 0.014, 0.018, 0.016, 1, 0, 0, 10), '#fbe7ab', { ep: 0.002 }); }
  // Le linteau de chaque ouverture : une pierre dans l'épaisseur du mur, chauffée par-dessous, et un mince fil de feu au ras du bord.
  face((d) => {
    const z = rectangleArrondi(0, -d * 0.36, 0.52, d * 0.68, 0.02); ombreContact(c, z, 0.025, 0.45); blocsPierre(c, z, { teinte: ['#9a7a64', '#a89d8c', '#d9d0bf', '#ece6da'][r]!, largeur: 0.18, hauteur: 0.3, graine: 4 }); const g = c.createLinearGradient(0, -d * 0.7, 0, 0); g.addColorStop(0, alpha('#3a1a0c', 0.05)); g.addColorStop(0.6, alpha('#3a1a0c', 0.3)); g.addColorStop(1, alpha('#1c0c08', 0.6)); c.fillStyle = g; tracer(c, z); c.fill(); biseau(c, z, 0.01, 0.9); contourEncre(c, z, { ep: 0.014, graine: 3 });
    if (brule) ligneEncre(c, { x: -0.215, y: 0.006 }, { x: 0.215, y: 0.006 }, { ep: 0.032, graine: 2, couleur: alpha('#ff8a2a', 0.75) }); if (brule) ligneEncre(c, { x: -0.19, y: 0.008 }, { x: 0.19, y: 0.008 }, { ep: 0.012, graine: 3, couleur: '#ffe9a6' });
  });
  // Chaque foyer a sa vie : des cendres, des braises tombées, une bûche qui dépasse, un cendrier de fer.
  { const q = rectangleArrondi(0, 0.545, 0.46, 0.14, 0.02); ombreContact(c, q, 0.04, 0.55); polygoneEncre(c, q, '#4a4852', { ep: 0.014, graine: 3 }); const d = rectangleArrondi(0, 0.55, 0.39, 0.09, 0.015); polygoneEncre(c, d, '#2a2428', { ep: 0.008, graine: 2 }); cendres(0, 0.55, 0.36, 0.05, 3); for (const [x, y] of [[-0.11, 0.545], [0.03, 0.56], [0.13, 0.54]] as const) braise(x, y, 0.016, 4); polygoneEncre(c, rectangleArrondi(0, 0.635, 0.13, 0.035, 0.012), or, { ep: 0.01, graine: 2 }); }
  cendres(-0.66, -0.02, 0.1, 0.16, 7); for (const [x, y, s] of [[-0.655, -0.12, 0.02], [-0.7, 0.03, 0.015], [-0.645, 0.08, 0.018]] as const) braise(x, y, s, 5);
  { c.save(); c.translate(0.745, -0.1); c.rotate(0.22); const z = rectangleArrondi(0.02, 0, 0.3, 0.09, 0.025); ombreContact(c, z, 0.05, 0.6); planches(c, z, { angle: FO, teinte: '#7a4e2e', largeur: 0.09, longueur: 1, graine: 4 }); const g = c.createLinearGradient(-0.12, 0, 0.08, 0); g.addColorStop(0, brule ? '#ff9a30' : '#2a1a14'); g.addColorStop(0.35, alpha('#5a1f0a', 0.9)); g.addColorStop(1, alpha('#2a120a', 0)); c.fillStyle = g; tracer(c, z); c.fill(); contourEncre(c, z, { ep: 0.013, graine: 3 }); polygoneEncre(c, ovale(0.165, 0, 0.018, 0.042, 1, 0, 0, 16), '#d3a26a', { ep: 0.008 }); c.restore(); cendres(0.66, 0.06, 0.1, 0.07, 9); braise(0.68, 0.07, 0.015, 6); }
  cendres(0.04, -0.655, 0.3, 0.045, 11); for (const [x, y] of [[-0.09, -0.65], [0.12, -0.665]] as const) braise(x, y, 0.014, 8);
  // La sortie de cheminée, vue d'en haut : un collier, un rebord rond, et le noir du conduit.
  const collier = ovale(0, -0.1, 0.235, 0.235, 1, 0, 0, 44); ombreContact(c, collier, 0.12, 0.62); polygoneEncre(c, collier, '#57555f', { ep: TRAIT.fin, graine: 2 }); biseau(c, collier, 0.02, 1); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; polygoneEncre(c, ovale(Math.cos(a) * 0.207, -0.1 + Math.sin(a) * 0.207, 0.014, 0.014, 1, 0, 0, 10), '#c9c7d2', { ep: 0.004 }); }
  const bordRond = ovale(0, -0.1, 0.175, 0.175, 1, 0, 0, 40); ombreContact(c, bordRond, 0.07, 0.6); polygoneEncre(c, bordRond, '#3d3b44', { ep: TRAIT.fin, graine: 2 }); c.strokeStyle = alpha('#d8d6e2', 0.6); c.lineWidth = 0.016; c.beginPath(); c.arc(0, -0.1, 0.155, 2.9, 4.9); c.stroke(); if (r > 1) { c.strokeStyle = or; c.lineWidth = 0.014; c.beginPath(); c.arc(0, -0.1, 0.172, 0, 7); c.stroke(); }
  const conduit = ovale(0, -0.1, 0.128, 0.128, 1, 0, 0, 36); const fond = c.createRadialGradient(0.03, -0.06, 0, 0, -0.1, 0.13); fond.addColorStop(0, '#4a2412'); fond.addColorStop(0.45, '#1a0e0a'); fond.addColorStop(1, '#050304'); tracer(c, conduit); c.fillStyle = fond; c.fill(); contourEncre(c, conduit, { ep: 0.014, graine: 2 });
  // Un peu de fumée qui en sort et s'étale.
  if (brule) for (const [x, y, s, f] of [[0.01, -0.12, 0.1, 0.34], [0.07, -0.23, 0.13, 0.26], [0.16, -0.36, 0.16, 0.18], [0.27, -0.52, 0.2, 0.11]] as const) { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, alpha('#e9e4dc', f)); g.addColorStop(0.6, alpha('#cfc9c0', f * 0.7)); g.addColorStop(1, alpha('#cfc9c0', 0)); c.fillStyle = g; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
  // Le petit bois qui attend, et le tisonnier.
  for (let i = 0; i < 5; i++) { const z = rectangleArrondi(-0.62 + (i % 3) * 0.075, 0.74 + (i > 2 ? -0.06 : 0), 0.07, 0.34, 0.02, 0.06 * (i - 2)); ombreContact(c, z, 0.03, 0.5); planches(c, z, { angle: CH, teinte: ['#8a5f3c', '#a37447', '#76502f'][i % 3]!, largeur: 0.07, longueur: 1, graine: i }); contourEncre(c, z, { ep: 0.012, graine: i }); }
  ligneEncre(c, { x: 0.5, y: 0.62 }, { x: 0.68, y: 0.88 }, { ep: 0.04, graine: 2, couleur: '#1c1a20' }); ligneEncre(c, { x: 0.5, y: 0.62 }, { x: 0.68, y: 0.88 }, { ep: 0.02, graine: 2, couleur: '#8d8b97' }); polygoneEncre(c, ovale(0.5, 0.62, 0.03, 0.03, 1, 0, 0, 14), or, { ep: 0.01 });
}

/** Le corps du poêle, au milieu de sa dalle ; `BAIE` : la moitié de la largeur d'une ouverture (m). */
const [CORPS, MILIEU, BAIE] = [{ x: 0.6, y: 0.54 }, -0.16, 0.215];
/** Le feu est SOUS le bord : sa lumière ne sort que par les quatre ouvertures, et s'ouvre en éventail. */
export const poele = (p: Plan): ObjetScene[] => [objetMeuble(p, rectangle(0, MILIEU, CORPS.x * 2, CORPS.y * 2), (c, env) => {
  c.save(); c.translate(0, -0.1); c.lineJoin = c.lineCap = 'round'; dessiner(c, richesseDe(p), !p.feu && !env.eteint); c.restore();
}, () => feuParOuvertures({ x: 0, y: MILIEU, angle: 0 }, eclairage(p, 0, 0), CORPS, BAIE))];
