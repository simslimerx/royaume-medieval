import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { contourDentele, ovale, rectangle } from '../formes';
import { couper } from '../maison/geometrie-toit';
import { filet, moellon } from '../meubles/outils';
import { galets, tacheDeSol } from '../nature/outils';
import { TEINTES_ROCHE, creerRoche, ombreRoche, peindreRoche } from '../nature/roche';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ombreContact, ombreInterne, ombreVolume } from '../volume';
import { type Ctx, borner, objet, v } from './outils';

/** Rocher que l'on débite : il recule devant une face fraîche, et les blocs taillés s'alignent devant. */

export interface OptionsRocherExploite {
  graine: number;
  /** Rayon du rocher de départ (m) : ceux de `ROCHERS` (src/donnees/nature.ts), 1,7 pour le gros rocher fendu. */
  rayon?: number;
  hauteur?: number;
  /** Faux : sans les blocs taillés alignés devant, quand le jeu montre ceux qu'on a vraiment tirés. */
  tas?: boolean;
}

/** Coin de fer planté dans la roche, vu du dessus. */
function coin(ctx: Ctx, x: number, y: number): void {
  const f = rectangle(x, y, 0.05, 0.085);
  remplir(ctx, f, '#77757f');
  contourEncre(ctx, f, { ep: 0.02 });
  filet(ctx, v([x - 0.012, y - 0.03], [x - 0.012, y + 0.02]), alpha('#ffffff', 0.6), 0.01);
}

/** `k` : 0 = rocher intact, 1 = plus rien qu'une place grattée, des blocs et des éclats. */
export function creerRocherExploite(k: number, o: OptionsRocherExploite): ObjetScene[] {
  const q = borner(k);
  const { graine } = o;
  const R = o.rayon ?? 1.6;
  const H = o.hauteur ?? 1.4;
  const alea = creerAlea(graine + 0.33);
  const teinte = alea.choix(TEINTES_ROCHE);
  const plein = ovale(0, 0, R, R * 0.8, graine, 0.1, alea.entre(-0.4, 0.4), 11);
  // La taille avance de droite à gauche.
  const front = R * 1.02 - q * R * 1.95;
  const garde = q <= 0.01 ? plein : couper(plein, { a: -1, b: 0.12, c: front });
  const reste = garde.length >= 4 && front > -R * 0.72;
  const roche = reste ? creerRoche({ contour: garde, rx: R * (1 - q * 0.55), ry: R * 0.75, hauteur: H * (1 - q * 0.35), teinte, graine: graine + 2, plat: 0.75, mousse: 0.4 * (1 - q), lichen: 0.6 * (1 - q) }) : null;
  const vif = eclaircir(teinte, 0.42);
  // Face taillée : gradins clairs entre le rocher et le sol.
  const haut = Math.min(R * 0.72, R * 0.8 * Math.sqrt(Math.max(0.05, 1 - (front / (R * 1.04)) ** 2)));
  const gradins = [0.34, 0.17].map((d, i) => contourDentele(v([front - 0.12, -haut * (0.96 - i * 0.1)], [front + d, -haut * (0.8 - i * 0.12)], [front + d * 1.15, 0], [front + d, haut * (0.78 - i * 0.1)], [front - 0.12, haut * (0.92 - i * 0.1)]), 0.035, graine + i, 0.16));
  const nb = o.tas === false ? 0 : Math.round(q * 9);
  const blocs = Array.from({ length: nb }, (_, i) => {
    const l = 0.34 + 0.1 * hacher(graine, i, 1);
    return rectangle(R * 1.12 + 0.35 + (i % 3) * 0.44, -0.62 + Math.floor(i / 3) * 0.42 + (hacher(graine, i, 2) - 0.5) * 0.05, l, 0.3, (hacher(graine, i, 3) - 0.5) * 0.12);
  });
  const eclats: (Vec & { r: number })[] = Array.from({ length: Math.round(10 + 70 * q) }, (_, i) => {
    const a = hacher(graine, i, 11) * 6.283;
    const d = Math.sqrt(hacher(graine, i, 12));
    const x0 = Math.max(front, -R);
    return { x: x0 + 0.3 + (R * 1.15 - x0) * hacher(graine, i, 14) ** (1.6 - q * 0.8), y: Math.sin(a) * d * R * 0.95, r: 0.022 + 0.06 * hacher(graine, i, 13) ** 2 };
  });
  return [objet('exterieurBas', (ctx, env) => {
    if (q > 0) {
      tacheDeSol(ctx, ovale(0.35, 0, R * 1.25, R * 0.95, graine, 0.08), '#a39a80', graine, 0.72 * Math.min(1, q * 3), env.climat);
      galets(ctx, eclats, graine, vif, env.climat);
    }
    if (roche) {
      if (q > 0.01) for (const [i, g] of gradins.entries()) {
        ombreContact(ctx, g, 0.12, 0.4);
        remplir(ctx, g, i ? eclaircir(vif, 0.25) : assombrir(vif, 0.1));
        ctx.save();
        tracer(ctx, g);
        ctx.clip();
        // Traces d'aiguille : des lignes parallèles, nettes.
        for (let j = -6; j <= 6; j++) filet(ctx, v([front - 0.1, j * 0.16 + i * 0.05], [front + 0.5, j * 0.16 + 0.03]), alpha(assombrir(teinte, 0.45), 0.5), 0.016);
        ctx.restore();
        ombreInterne(ctx, g, 0.06, 0.3);
        contourEncre(ctx, g, { ep: 0.034, graine: graine + i });
      }
      peindreRoche(ctx, env, roche, undefined);
      if (q > 0.01) {
        // Arête vive, puis la ligne de coins de la prochaine levée.
        polyligneEncre(ctx, v([front, -haut * 0.9], [front - 0.02, 0], [front + 0.02, haut * 0.86]), { ep: 0.05, graine });
        polyligneEncre(ctx, v([front - 0.03, -haut * 0.86], [front - 0.05, 0], [front - 0.01, haut * 0.82]), { ep: 0.04, graine, couleur: alpha(PALETTE.jour, 0.75) });
        if (front > -R * 0.4) for (let i = 0; i < 4; i++) coin(ctx, front - 0.32, (i - 1.5) * haut * 0.42);
        polyligneEncre(ctx, v([front - 0.34, -haut * 0.75], [front - 0.3, -haut * 0.2], [front - 0.33, haut * 0.3], [front - 0.29, haut * 0.72]), { ep: 0.022, graine: graine + 4, effile: true });
      }
    }
    blocs.forEach((b, i) => {
      ombreContact(ctx, b, 0.07, 0.45);
      moellon(ctx, b, varierDe(vif, hacher(graine, i, 21), 0.5, 0.08), graine + i, { ep: 0.032 });
    });
  }, {
    emprise: { x0: -R * 1.4, y0: -R * 1.3, x1: R * 1.4 + 1.6, y1: R * 1.3 }, graine,
    ombre(ctx, env) {
      if (roche) ombreRoche(ctx, env, roche);
      for (const b of blocs) ombreVolume(ctx, b, 0.26, env);
    },
  })];
}
