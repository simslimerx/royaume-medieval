import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, ovale } from '../formes';
import { objet, perche } from '../chantiers/outils';
import { couture, filet } from '../meubles/outils';
import { pichet } from '../meubles/vaisselle';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { hacher } from '../alea';
import type { Couche } from '../contrat';

/** De quoi boire, posé à terre ou sur une table, centré sur (0, 0). Leurs vignettes : `dessinerImageSoif` (`ressources`). */

export interface OptionsBoire {
  /** 0 (vide) à 1 (pleine, par défaut). */
  plein?: number;
  /** `sol` (défaut) : dehors ou à terre, avec son ombre et la neige ; `table` : sur un meuble, sans ombre portée. */
  sur?: 'sol' | 'table';
}
const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));
const poser = (graine: number, o: OptionsBoire, emprise: number, pied: Vec[], haut: number, dessiner: Parameters<typeof objet>[1]): ObjetScene[] => {
  const table = o.sur === 'table';
  const couche: Couche = table ? 'meuble' : 'exterieurBas';
  return [objet(couche, dessiner, { emprise, graine, ...(table ? { neige: false as const } : { ombre: (ctx, env) => ombreVolume(ctx, pied, haut, env), neige: { force: 0.5 } }) })];
};

/** Outre de peau cousue, couchée, sa lanière à côté. 0,42 m de long. Elle s'aplatit et se plisse en se vidant. */
export function creerOutre(graine: number, o: OptionsBoire = {}): ObjetScene[] {
  const plein = Math.max(0, Math.min(1, o.plein ?? 1));
  const w = 0.075 + 0.055 * plein;
  const peau = varierDe('#a86f42', hacher(graine, 1), hacher(graine, 2), 0.12);
  const moitie = v([0.15, -0.024], [0.08, -w * 0.72], [-0.04, -w], [-0.16, -w * 0.78], [-0.2, 0]);
  const demi = courbe(moitie, 6);
  const corps = [...demi, ...demi.map((q) => ({ x: q.x, y: -q.y * (1 - 0.16 * (1 - plein)) })).reverse()];
  return poser(graine, o, 0.42, corps, 0.08 + 0.1 * plein, (ctx) => {
    const laniere = courbe(v([0.15, 0.01], [0.21, 0.1], [0.05, 0.19], [-0.16, 0.16], [-0.18, 0.05]), 7);
    perche(ctx, laniere, 0.016, '#6b4630');
    ombreContact(ctx, corps, 0.05, 0.55);
    remplir(ctx, corps, plein > 0.05 ? peau : assombrir(peau, 0.12));
    bomber(ctx, corps, 0.25 + 0.45 * plein);
    // Plis de la peau vide ; reflet de la peau tendue.
    for (let i = 0; i < Math.round(5 * (1 - plein)); i++) {
      const y = (hacher(graine, i, 3) - 0.5) * w * 1.2;
      filet(ctx, courbe(v([-0.13 + 0.05 * hacher(graine, i, 4), y], [-0.02, y + 0.018], [0.09, y * 0.4]), 5), alpha(assombrir(peau, 0.6), 0.7), 0.011);
    }
    if (plein > 0.4) filet(ctx, courbe(v([-0.13, -w * 0.5], [-0.03, -w * 0.66], [0.06, -w * 0.45]), 5), alpha(eclaircir(peau, 0.6), 0.7), 0.02);
    filet(ctx, v([-0.19, 0.012], [0.13, 0.008]), assombrir(peau, 0.55), 0.01);
    for (let i = 0; i < 8; i++) filet(ctx, v([-0.17 + i * 0.036, -0.012], [-0.16 + i * 0.036, 0.03]), '#e2c68f', 0.009);
    contourEncre(ctx, corps, { ep: 0.022, graine });
    // Col lié, bouchon de bois.
    const col = v([0.13, -0.03], [0.19, -0.024], [0.19, 0.024], [0.13, 0.03]);
    remplir(ctx, col, assombrir(peau, 0.2));
    contourEncre(ctx, col, { ep: 0.016, graine });
    filet(ctx, v([0.145, -0.032], [0.147, 0.032]), '#d9c08a', 0.014);
    const bouchon = v([0.185, -0.018], [0.225, -0.022], [0.225, 0.022], [0.185, 0.018]);
    remplir(ctx, bouchon, PALETTE.boisClair);
    contourEncre(ctx, bouchon, { ep: 0.015, graine });
  });
}

/** Cruche de terre, vue de dessus : panse, anse, bec, et l'eau qui baisse au fond. 0,3 m. */
export function creerCruche(graine: number, o: OptionsBoire = {}): ObjetScene[] {
  const plein = Math.max(0, Math.min(1, o.plein ?? 1));
  const terre = varierDe('#b5683f', hacher(graine, 1), hacher(graine, 2), 0.1);
  const r = 0.125;
  return poser(graine, o, 0.35, ovale(0, 0, r, r, 1, 0, 0, 20), 0.28, (ctx) => {
    pichet(ctx, 0, 0, r, terre, graine, 0.6);
    const col = ovale(0, 0, r * 0.56, r * 0.56, graine, 0.02, 0, 22);
    remplir(ctx, col, '#3a201b');
    if (plein > 0) {
      const k = 0.3 + 0.24 * plein;
      remplir(ctx, ovale(0.002, 0.003, r * k, r * k, graine, 0.02, 0, 20), '#4d9ab4');
      filet(ctx, ovale(0, 0, r * k * 0.6, r * k * 0.6, graine, 0.02, 0, 20).slice(9, 17), alpha('#e4f8f0', 0.9), 0.01);
    }
    ombreInterne(ctx, col, 0.02 + 0.035 * (1 - plein), 0.6);
    filet(ctx, col, alpha(PALETTE.encre, 0.9), 0.013, true);
    couture(ctx, ovale(0, 0, r * 0.82, r * 0.82, graine, 0.01, 0, 30), alpha('#f0d9a8', 0.7), true, 0.02);
  });
}
