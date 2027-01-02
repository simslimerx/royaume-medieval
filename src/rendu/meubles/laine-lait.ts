import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { petitsTraits, remplir } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, bloc, bosse, dans } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ombreContact, ombreInterne, ombreVolume, placer } from '../volume';
import { type Plan, filet, latte, plateau, poteau, rondin } from './outils';
import { fromage } from './reserves';
import { FER, cercle, couronne, douelles } from './tonnellerie';
import { pelote } from './vaisselle';

/**
 * Les ateliers de l'élevage qui tiennent dans une pièce : le rouet (trait pour trait celui de la planche approuvée, `docs/croquis-chapitre-5/04-ateliers.jpg`), l'égouttoir à
 * fromage et le moule à chandelles, dans la même main. `stock.etape` : 0 rien dedans, 1 on le garnit, 2 il s'égoutte, 3 c'est prêt ; `stock.part` : où l'on en est, 0..1.
 * Sans cela (catalogue, Construire), on le montre au travail.
 */
const P = (x: number, y: number): Vec => ({ x, y });
const R = rectangle;
const etapeDe = (p: Plan): number => p.stock?.['etape'] ?? 2;
const partDe = (p: Plan): number => p.stock?.['part'] ?? 1;
const meuble = (pied: readonly Vec[], haut: number, dessiner: (c: Ctx) => void): ObjetScene => ({
  couche: 'meuble',
  dessiner(c) { ombreContact(c, pied, 0.14, 0.4); dessiner(c); },
  dessinerOmbre: (c, e) => ombreVolume(c, pied, haut, e),
});

/** Agrandi d'un dixième et recentré : la planche le montrait entre x -0,78 et 1,07 m, avec la laine à terre. */
const ECHELLE_ROUET = 1.08;
export function rouet(p: Plan): ObjetScene[] {
  const { graine: g } = p;
  const garni = etapeDe(p) > 0;
  const [clair, fonce, roue] = p.modele === 1 ? ['#8a5c3a', '#5f4029', '#97663c'] : ['#a8764a', '#7c5636', '#c08a50'];
  const o = meuble(R(0, 0.08, 1.35, 0.28), 0.7, (c) => {
    for (const [x, a] of [[-0.55, 0.9], [-0.55, -0.9], [0.58, 1.57]] as const) rondin(c, x, 0.08, 0.5, 0.055, fonce, { angle: a, graine: g + a });
    latte(c, 0, 0.08, 1.35, 0.2, clair, { graine: g, ep: 0.03, relief: 1 });
    // La roue est debout : on la dessine un peu penchée pour qu'elle se lise.
    const f = ovale(-0.22, -0.2, 0.5, 0.27, g, 0.004, 0, 60);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      const q = P(-0.22 + Math.cos(a) * 0.49, -0.2 + Math.sin(a) * 0.26);
      filet(c, [P(-0.22, -0.2), q], PALETTE.encre, 0.036);
      filet(c, [P(-0.22, -0.2), q], assombrir(roue, 0.12), 0.018);
    }
    filet(c, f, PALETTE.encre, 0.082, true);
    filet(c, f, roue, 0.052, true);
    filet(c, f.map((q) => P(q.x - 0.006, q.y - 0.01)), alpha(PALETTE.jour, 0.5), 0.014, true);
    bosse(c, ovale(-0.22, -0.2, 0.055, 0.045), fonce, g, { ep: 0.02 });
    // Montants, fuseau, fil de laine.
    for (const x of [-0.27, -0.17]) latte(c, x, -0.06, 0.32, 0.035, fonce, { angle: Math.PI / 2, ep: 0.018 });
    poteau(c, 0.45, 0.06, 0.09, assombrir(clair, 0.15), g);
    filet(c, [f[53]!, P(0.45, -0.05)], '#f4ead2', 0.01);
    filet(c, [f[8]!, P(0.45, 0.02)], '#f4ead2', 0.01);
    filet(c, [P(0.36, -0.03), P(0.72, -0.03)], PALETTE.encre, 0.028);
    filet(c, [P(0.36, -0.03), P(0.72, -0.03)], '#b9bcc4', 0.013);
    if (!garni) return;
    const n = partDe(p);
    bosse(c, ovale(0.56, -0.03, 0.055 + 0.02 * n, 0.03 + 0.018 * n, g, 0.06), '#f1e6cc', g, { ep: 0.02 });
    filet(c, courbe([P(0.7, -0.03), P(0.85, 0.12), P(0.9, 0.34)], 6), '#f1e6cc', 0.016);
    bosse(c, ovale(0.92, 0.42, 0.15, 0.12, g, 0.2), '#efe4cc', g, { ep: 0.022 });
    for (let i = 0; i < 14; i++) filet(c, Array.from({ length: 6 }, (_, k) => P(0.92 + (hacher(g, i, 1) - 0.5) * 0.2 + Math.cos(k) * 0.022, 0.42 + (hacher(g, i, 2) - 0.5) * 0.15 + Math.sin(k) * 0.022)), alpha('#a68f70', 0.6), 0.008);
  });
  return [placer(o, -0.145 * ECHELLE_ROUET, 0, 0, ECHELLE_ROUET)];
}

/** Table à rigole ou claie d'osier, trois faisselles, et le seau du petit-lait au bout. Le mur est du côté des y négatifs. */
export function egouttoir(p: Plan): ObjetScene[] {
  const { graine: g, modele, l, h } = p;
  const etape = etapeDe(p);
  const pied = R(0, 0, l, h);
  return [meuble(pied, 0.8, (c) => {
    const L = l - 0.38;
    const x0 = -l / 2 + L / 2;
    for (const s of [-1, 1]) for (const y of [-1, 1]) poteau(c, x0 + s * (L / 2 - 0.05), y * (h / 2 - 0.05), 0.1, '#7c5636', g + s * 3 + y);
    const t = R(x0, 0, L, h - 0.06);
    bloc(c, t, '#a8764a', g, { ep: 0.034 });
    const creux = rectangleArrondi(x0, 0, L - 0.12, h - 0.18, 0.05);
    remplir(c, creux, '#7a5636');
    ombreInterne(c, creux, 0.08, 0.5);
    if (modele === 0) {
      // Claie d'osier : des brins serrés, liés par trois traverses.
      for (let i = 0; i < 9; i++) rondin(c, x0, -h / 2 + 0.12 + i * ((h - 0.24) / 8), L - 0.14, 0.05, i % 2 ? '#d6b47c' : '#c69d62', { graine: g + i });
      for (const x of [-0.34, 0, 0.34]) filet(c, [P(x0 + x, -h / 2 + 0.1), P(x0 + x, h / 2 - 0.1)], '#7a5a34', 0.022);
    } else {
      plateau(c, x0, 0, L - 0.14, h - 0.2, 4, '#c39561', { graine: g });
      for (let i = 0; i < 4; i++) filet(c, [P(x0 - L / 2 + 0.12, -0.18 + i * 0.12), P(x0 + L / 2 - 0.08, -0.18 + i * 0.12 + 0.01)], alpha('#6d4a2c', 0.8), 0.018);
    }
    // Trois faisselles d'osier : vides, pleines de caillé, ou les fromages démoulés.
    for (const [i, x] of [-0.35, 0, 0.35].entries()) {
      const [fx, fy, r] = [x0 + x, i === 1 ? 0.02 : -0.03, 0.145];
      if (etape === 3) { if (i < 2) fromage(c, fx + 0.12, fy, 0.14, i ? '#eccb72' : '#f0d58a', g + i); continue; }
      bosse(c, ovale(fx, fy, r, r * 0.97, g + i, 0.015, 0, 30), '#c79f63', g + i, { ep: 0.024, volume: 0.5 });
      for (let k = 0; k < 18; k++) { const a = (k / 18) * 6.283; filet(c, [P(fx + Math.cos(a) * r * 0.8, fy + Math.sin(a) * r * 0.78), P(fx + Math.cos(a + 0.18) * r * 0.98, fy + Math.sin(a + 0.18) * r * 0.95)], alpha('#6f4d28', 0.75), 0.011); }
      const d = ovale(fx, fy, r * 0.76, r * 0.74, g + i, 0.015, 0, 26);
      remplir(c, d, etape === 2 ? '#fbf5e3' : etape === 1 ? '#efe6cf' : '#5b3d28');
      if (etape === 2) petitsTraits(c, d, { densite: 260, longueur: 0.018, desordre: 3, couleur: '#cdbf9d', graine: g + i, opacite: 0.7 });
      ombreInterne(c, d, 0.03, etape ? 0.3 : 0.6);
      filet(c, d, PALETTE.encre, 0.016, true);
    }
    // Le petit-lait goutte dans le seau, au bout de la rigole.
    const sx = l / 2 - 0.19;
    latte(c, sx - 0.17, 0, 0.22, 0.07, '#8a5f3a', { graine: g + 9, ep: 0.02 });
    const s = couronne(0.17, 0.17, 0, g);
    dans(c, sx, 0.02, 0, () => {
      ombreContact(c, s, 0.06, 0.5);
      douelles(c, 0.17, 0.17, 0, 0.045, 11, '#a97c4e', g, 0.8);
      cercle(c, 0.17, 0.17, 0.012, 0.024, FER, g);
      const q = ovale(0, 0, 0.12, 0.12, g, 0.01);
      remplir(c, q, etape === 0 ? '#5b3d28' : etape === 1 ? '#fdf8ea' : '#e9e6c4');
      ombreInterne(c, q, 0.04, 0.5);
      filet(c, q, PALETTE.encre, 0.016, true);
    });
  })];
}

const SUIF = '#f3e6c4';
/** Une chandelle couchée, mèche comprise. */
function chandelle(c: Ctx, x: number, y: number, L: number, a: number, g: number): void {
  dans(c, x, y, a, () => {
    filet(c, [P(L / 2, 0), P(L / 2 + 0.035, 0.006)], '#4a3a2c', 0.009);
    bosse(c, rectangleArrondi(0, 0, L, 0.04, 0.015), SUIF, g, { ep: 0.014, volume: 0.6, ombre: 0.02 });
  });
}
/** Un banc, le chaudron où fond le suif, et le moule de fer à huit trous ; ou les baguettes que l'on trempe. */
export function mouleChandelles(p: Plan): ObjetScene[] {
  const { graine: g, modele, l, h } = p;
  const etape = etapeDe(p);
  return [meuble(R(0, 0, l, h), 0.8, (c) => {
    for (const s of [-1, 1]) latte(c, s * (l / 2 - 0.1), 0, h, 0.08, '#7c5636', { angle: Math.PI / 2, graine: g + s, ep: 0.026, relief: 1 });
    plateau(c, 0, 0, l, h - 0.08, 3, '#a87a4c', { graine: g });
    // Le chaudron de suif, sur son trépied.
    const x = -l / 2 + 0.19;
    bosse(c, ovale(x, -0.05, 0.15, 0.145, g, 0.01, 0, 34), '#4b4a50', g, { ep: 0.026 });
    const q = ovale(x, -0.05, 0.115, 0.11, g, 0.01, 0, 30);
    remplir(c, q, etape ? '#ecd79c' : '#2b2629');
    ombreInterne(c, q, 0.04, 0.55);
    if (etape) filet(c, courbe([P(x - 0.06, -0.09), P(x - 0.01, -0.105), P(x + 0.05, -0.08)], 5), alpha('#fffbea', 0.9), 0.012);
    filet(c, q, PALETTE.encre, 0.016, true);
    latte(c, x + 0.02, 0.12, 0.26, 0.026, '#8a6040', { angle: 0.5, graine: g + 4, ep: 0.014 });
    const mx = 0.15;
    if (modele === 0) {
      const t = rectangleArrondi(mx, -0.07, 0.48, 0.26, 0.03);
      bloc(c, t, '#7d8189', g, { ep: 0.026 });
      for (let i = 0; i < 8; i++) {
        const [cx, cy] = [mx - 0.17 + (i % 4) * 0.113, -0.13 + Math.floor(i / 4) * 0.12];
        const o = ovale(cx, cy, 0.037, 0.037, g + i, 0.02, 0, 18);
        const plein = etape >= 1 && (i + 1) / 8 <= Math.max(0.13, partDe(p));
        remplir(c, o, plein ? SUIF : '#33302f');
        ombreInterne(c, o, 0.012, 0.5);
        filet(c, o, PALETTE.encre, 0.012, true);
        if (plein) filet(c, [P(cx, cy), P(cx + 0.016, cy - 0.022)], '#4a3a2c', 0.009);
      }
    } else {
      // Deux baguettes sur leurs tréteaux ; les chandelles y pendent, vues du dessus par la mèche.
      for (const s of [-1, 1]) latte(c, mx + s * 0.25, -0.07, 0.36, 0.045, '#6f4c32', { angle: Math.PI / 2, graine: g + s, ep: 0.018, relief: 1 });
      for (const y of [-0.15, 0.01]) {
        rondin(c, mx, y, 0.6, 0.026, '#c39a62', { graine: g + y * 9 });
        for (let i = 0; i < 4; i++) if (etape) bosse(c, ovale(mx - 0.17 + i * 0.113, y + 0.024, 0.032, 0.036, g + i, 0.03, 0, 18), SUIF, g + i, { ep: 0.013, volume: 0.6, ombre: 0.03 });
      }
    }
    // Celles qui sont finies, au bord ; et l'écheveau des mèches.
    if (etape >= 2) for (let i = 0; i < 3; i++) chandelle(c, 0.09 + i * 0.012, 0.13 + i * 0.045, 0.24, 0.05 - i * 0.04, g + i);
    pelote(c, l / 2 - 0.09, 0.19, 0.05, eclaircir('#e6d9b8', 0.2), g);
  })];
}
