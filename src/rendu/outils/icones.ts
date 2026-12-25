import { creerCanevas } from '../canevas';
import { echelleCtx, remplir } from '../encre';
import { ovale } from '../formes';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { DESSINS, dansForme, hamecon, piece } from './dessins';
import { type Pinceau, type QualiteOutil, type TypeOutil, arc, cordon, lame, lien, manche, matiereDe, palier, teintesDe, v } from './matieres';

/** Icônes d'outils : même gabarit, même encre, même ombre et même thème de nuit que `ressources/dessinerRessource`. */

export interface OptionsIcone {
  /** Coin haut-gauche. */
  x?: number;
  y?: number;
  /** 0 = thème de jour, 1 = thème de nuit. */
  nuit?: number | boolean;
  /** 0 neuf .. 1 à bout. */
  usure?: number;
}
export type PeintreIcone = (ctx: CanvasRenderingContext2D, taille: number, options?: OptionsIcone) => void;

const VOILE_NUIT = '#1f2147';
const LISERE_NUIT = '#a3957c';
const MARGE = 0.95;

/** Demi-côté utile du carré, et réglages des outils simplement couchés en biais. */
const UTILE = 0.45;
const BIAIS: Partial<Record<TypeOutil, { a: number; k?: number; dx?: number; dy?: number }>> = {
  hache: { a: -0.85, k: 1.12 }, pelle: { a: -0.785, k: 1.12 }, faux: { a: -0.35, k: 1.13, dx: 0.02 }, pioche: { a: -0.785, k: 1.2, dx: -0.03, dy: 0.03 }, marteau: { a: -0.785, k: 1.16 },
};

const CUIR = '#7a4a2e';
const CUIR_CLAIR = '#a86f42';

/** Objets à part, de trois quarts ou de profil : vus du dessus, ils ne se liraient pas en petit. Repère ±0,46. */
const PROPRES: Partial<Record<TypeOutil, (p: Pinceau) => void>> = {
  ligne_peche(p) {
    const t = teintesDe(p);
    manche({ ...p, gros: 1 }, arc([-0.43, 0.42], [-0.12, 0.08], [0.13, -0.22], [0.31, -0.42]), 0.045);
    for (const u of [0, 1]) lien({ ...p, usure: 0 }, -0.27 + u * 0.075, 0.245 - u * 0.082, 0.05, 0.075, -0.83);
    const fil = arc([0.31, -0.42], [0.33, -0.2], [0.3, -0.02]);
    filet(p.ctx, fil, PALETTE.encre, 0.028);
    filet(p.ctx, fil, '#f7f1dc', 0.013);
    const b = ovale(0.3, 0.03, 0.055, 0.075, 1, 0.01, 0, 20);
    piece(p, b, '#f1e6cc');
    dansForme(p.ctx, b, () => remplir(p.ctx, v([0.1, 0.03], [0.5, 0.03], [0.5, 0.2], [0.1, 0.2]), '#c8382e'));
    filet(p.ctx, b, PALETTE.encre, p.e * 0.8, true);
    p.ctx.save();
    p.ctx.translate(0.29, 0.13);
    p.ctx.rotate(-Math.PI / 2);
    hamecon({ ...p, e: p.e * 0.9 }, 0, 0, 0.3, t);
    p.ctx.restore();
  },
  collet(p) {
    const t = teintesDe(p);
    // Piquet planté, nœud coulant dressé, une touffe d'herbe au pied.
    for (const [x, a] of [[-0.12, -0.3], [0.0, 0.05], [0.12, 0.35], [-0.26, -0.5], [0.24, 0.6]] as const) {
      filet(p.ctx, v([x, 0.42], [x + a * 0.3, 0.27]), PALETTE.encre, 0.055);
      filet(p.ctx, v([x, 0.42], [x + a * 0.3, 0.27]), '#6fae35', 0.03);
    }
    manche({ ...p, gros: 1 }, v([-0.3, -0.36], [-0.27, 0], [-0.24, 0.42]), 0.085);
    const w = p.m === 'corde' ? 0.05 : 0.034;
    const boucleFil = ovale(0.13, 0.02, 0.24, 0.27, 2, 0.02, 0, 40);
    cordon(p, [...arc([-0.27, -0.2], [-0.16, -0.27], [-0.02, -0.22])], w, t.fond);
    cordon(p, boucleFil, w, t.fond, true);
    if (p.m === 'corde') {
      p.ctx.save();
      p.ctx.setLineDash([0.035, 0.035]);
      filet(p.ctx, boucleFil, alpha(assombrir('#cbb07a', 0.5), 0.8), w * 0.5, true);
      p.ctx.restore();
    } else filet(p.ctx, boucleFil.slice(20, 32), t.fil, w * 0.5);
    piece(p, ovale(-0.03, -0.2, 0.05, 0.045, 1, 0.04, 0, 14), t.fond, 0.6);
    for (const y of [-0.23, -0.17]) cordon({ ...p, e: p.e * 0.7 }, v([-0.35, y], [-0.235, y + 0.02]), w * 0.7, t.fond);
  },
  seau(p) {
    const t = teintesDe(p);
    const bois = '#a87443';
    cordon(p, arc([-0.31, -0.08], [-0.25, -0.33], [0, -0.42], [0.25, -0.33], [0.31, -0.08]), 0.03, t.fond);
    const corps = [...v([-0.33, -0.08]), ...arc([-0.25, 0.36], [-0.13, 0.425], [0, 0.44], [0.13, 0.425], [0.25, 0.36]), ...v([0.33, -0.08])];
    remplir(p.ctx, corps, bois);
    dansForme(p.ctx, corps, () => {
      for (const u of [-0.66, -0.33, 0, 0.33, 0.66]) filet(p.ctx, v([u * 0.33, -0.05], [u * 0.26, 0.44]), alpha(PALETTE.encre, 0.6), p.e * 0.5);
      if (p.usure >= 2) remplir(p.ctx, v([0.02, 0.44], [0.03, 0.2], [0.07, 0.12], [0.085, 0.44]), '#2f1f1c');
      remplir(p.ctx, v([0.12, -0.1], [0.4, -0.1], [0.4, 0.5], [0.1, 0.5]), alpha(PALETTE.fondOmbre, 0.25));
      remplir(p.ctx, v([-0.3, -0.1], [-0.18, -0.1], [-0.14, 0.5], [-0.24, 0.5]), alpha(PALETTE.jour, 0.25));
      for (const [y, l] of [[0.09, 0.32], [0.29, 0.29]] as const) {
        const c = arc([-l, y - 0.03], [0, y + 0.05], [l, y - 0.03]);
        filet(p.ctx, c, PALETTE.encre, 0.092);
        filet(p.ctx, c, t.fond, 0.062);
        filet(p.ctx, c.slice(1, 5), t.fil, 0.026);
        if (p.usure && p.m !== 'mithril' && p.m !== 'runite') filet(p.ctx, c.slice(8, 8 + p.usure), alpha(t.tache, 0.85), 0.05);
      }
    });
    filet(p.ctx, corps, PALETTE.encre, p.e, true);
    piece(p, ovale(0, -0.08, 0.335, 0.125, 1, 0.01, 0, 30), eclaircir(bois, 0.35), 0);
    piece(p, ovale(0, -0.075, 0.275, 0.09, 1, 0.01, 0, 30), '#4a3024', 0);
    for (const s of [-1, 1]) piece({ ...p, e: p.e * 0.8 }, ovale(s * 0.315, -0.09, 0.04, 0.045, 1, 0.02, 0, 14), t.fond, 0.6);
  },
  araire(p) {
    const bois = '#8f6239';
    // De profil : l'age courbe, les mancherons, le sep et son soc.
    cordon(p, arc([-0.1, 0.2], [-0.02, -0.06], [0.2, -0.16], [0.45, -0.2]), 0.075, bois);
    cordon(p, arc([-0.02, 0.28], [-0.2, 0.05], [-0.34, -0.2], [-0.44, -0.3]), 0.065, eclaircir(bois, 0.12));
    cordon(p, v([-0.3, -0.13], [-0.14, -0.2]), 0.05, eclaircir(bois, 0.2));
    cordon(p, v([-0.26, 0.31], [0.12, 0.31]), 0.1, assombrir(bois, 0.12));
    lame({ ...p, m: p.m }, v([0.02, 0.38], [0.02, 0.21], [0.12, 0.19]), arc([0.12, 0.19], [0.32, 0.27], [0.46, 0.4], [0.2, 0.4]), {});
    lien({ ...p, usure: 0 }, -0.02, 0.05, 0.11, 0.11, -1.2);
    for (const x of [-0.4, -0.22, 0.02]) piece({ ...p, e: p.e * 0.7 }, ovale(x, 0.41, 0.075, 0.04, 2, 0.12, 0, 11), '#7d5a3a', 0.4);
  },
  selle(p) {
    const t = teintesDe(p);
    // De profil : tapis, quartier, siège creusé, étrier.
    const tapis = [...arc([-0.36, -0.02], [-0.38, 0.2], [-0.3, 0.27]), ...arc([0.3, 0.24], [0.37, 0.14], [0.35, -0.05])];
    piece(p, tapis, '#35557f', 0.3);
    filet(p.ctx, arc([-0.325, 0.02], [-0.335, 0.18], [-0.27, 0.225], [0.27, 0.195], [0.325, 0.12], [0.31, 0.0]), p.m === 'corde' ? '#8fa3bd' : t.fond, 0.026);
    const quartier = [...arc([-0.18, -0.12], [-0.2, 0.1], [-0.1, 0.19]), ...arc([0.13, 0.19], [0.22, 0.08], [0.2, -0.12])];
    piece(p, quartier, CUIR_CLAIR, 0.45);
    const siege = [...arc([-0.4, -0.36], [-0.3, -0.2], [-0.08, -0.13], [0.14, -0.19], [0.25, -0.33], [0.33, -0.36]), ...arc([0.37, -0.28], [0.3, -0.1], [0.05, -0.01], [-0.24, -0.02], [-0.36, -0.14], [-0.44, -0.32])];
    piece(p, siege, CUIR, 0.65);
    if (p.usure) for (let i = 0; i < p.usure * 2; i++) filet(p.ctx, v([-0.2 + i * 0.09, -0.08], [-0.17 + i * 0.09, -0.04]), alpha('#e6c79c', 0.8), 0.016);
    piece({ ...p, e: p.e * 0.9 }, ovale(0.3, -0.36, 0.055, 0.05, 1, 0.02, 0, 16), p.m === 'corde' ? '#ead9b0' : t.fond, 0.6);
    cordon(p, v([0.02, 0.02], [0.03, 0.22]), 0.05, assombrir(CUIR, 0.1));
    const etrier = [...v([0.03, 0.2]), ...arc([-0.07, 0.28], [-0.09, 0.41]), ...v([0.15, 0.41]), ...arc([0.13, 0.28], [0.03, 0.2])];
    filet(p.ctx, etrier, PALETTE.encre, 0.045 + p.e * 1.3, true);
    filet(p.ctx, etrier, p.m === 'corde' ? '#c08a50' : t.fond, 0.045, true);
    filet(p.ctx, etrier.slice(1, 8), t.fil, 0.018);
  },
  harnais(p) {
    const t = teintesDe(p);
    // Le collier de face, ses attelles, ses anneaux, et les traits qui pendent.
    for (const s of [-1, 1]) {
      cordon(p, arc([s * 0.28, 0.1], [s * 0.4, 0.22], [s * 0.36, 0.42]), 0.05, CUIR_CLAIR);
      const b = ovale(s * 0.365, 0.33, 0.05, 0.055, 1, 0, 0, 16);
      filet(p.ctx, b, PALETTE.encre, 0.03 + p.e * 1.2, true);
      filet(p.ctx, b, p.m === 'corde' ? '#ead9b0' : t.fond, 0.03, true);
    }
    const c = [...arc([0, -0.37], [0.17, -0.25], [0.23, 0.02], [0.17, 0.25], [0, 0.34]), ...arc([0, 0.34], [-0.17, 0.25], [-0.23, 0.02], [-0.17, -0.25], [0, -0.37])];
    filet(p.ctx, c, PALETTE.encre, 0.15 + p.e * 1.4, true);
    filet(p.ctx, c, CUIR, 0.15, true);
    filet(p.ctx, c.map((q) => ({ x: q.x - 0.015, y: q.y - 0.02 })), alpha(eclaircir(CUIR, 0.45), 0.6), 0.045, true);
    if (p.usure >= 2) for (const [x, y] of [[-0.23, -0.05], [0.19, 0.2], [0.13, -0.28]] as const) remplir(p.ctx, ovale(x, y, 0.045, 0.035, 2, 0.2), '#e0c67a');
    for (const s of [-1, 1]) {
      cordon(p, arc([s * 0.045, -0.45], [s * 0.22, -0.28], [s * 0.285, 0], [s * 0.2, 0.28], [s * 0.05, 0.42]), 0.04, '#c08a50');
      const a = ovale(s * 0.285, 0.05, 0.06, 0.06, 1, 0, 0, 18);
      filet(p.ctx, a, PALETTE.encre, 0.032 + p.e * 1.2, true);
      filet(p.ctx, a, p.m === 'corde' ? '#ead9b0' : t.fond, 0.032, true);
      filet(p.ctx, a.slice(8, 13), t.fil, 0.014);
    }
    piece({ ...p, e: p.e * 0.9 }, ovale(0, -0.43, 0.05, 0.05, 1, 0, 0, 16), p.m === 'corde' ? '#ead9b0' : t.fond, 0.6);
  },
};

/** Peint l'outil dans le carré de côté 1 centré sur (0, 0). */
function peindre(ctx: CanvasRenderingContext2D, type: TypeOutil, qualite: QualiteOutil, px: number, nuit: number, usure: number): void {
  const m = matiereDe(type, qualite);
  const e = Math.max(0.03, 1.25 / px);
  const base = { ctx, env: { nuit }, m, g: 5, usure: palier(usure), court: 1, gros: 1 };
  const propre = PROPRES[type];
  if (propre) return propre({ ...base, e });
  const f = DESSINS[type as Exclude<TypeOutil, 'araire'>];
  const b = BIAIS[type]!;
  const [x0, y0, x1, y1] = f.boiteCourte;
  const [c, s] = [Math.abs(Math.cos(b.a)), Math.abs(Math.sin(b.a))];
  const k = ((2 * UTILE) / Math.max((x1 - x0) * c + (y1 - y0) * s, (x1 - x0) * s + (y1 - y0) * c)) * (b.k ?? 1);
  ctx.save();
  ctx.translate(b.dx ?? 0, b.dy ?? 0);
  ctx.rotate(b.a);
  ctx.scale(k, k);
  ctx.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  f.dessiner({ ...base, e: e / k, court: f.court, gros: 1.35 });
  ctx.restore();
}

/**
 * L'icône d'un outil, prête à peindre dans un carré de côté `taille` sur fond transparent, dans l'unité du contexte :
 * mêmes conventions que `dessinerRessource` (ombre portée le jour, liseré clair la nuit).
 */
export function iconeOutil(type: TypeOutil, qualite: QualiteOutil): PeintreIcone {
  return (ctx, taille, options = {}) => {
    const { x = 0, y = 0 } = options;
    const nuit = Math.max(0, Math.min(1, Number(options.nuit ?? 0)));
    const px = Math.max(1, Math.ceil(taille * echelleCtx(ctx)));
    const calque = creerCanevas(px, px);
    const c = calque.getContext('2d')!;
    c.save();
    c.scale(px * MARGE, px * MARGE);
    c.translate(0.5 / MARGE, 0.5 / MARGE);
    peindre(c, type, qualite, px, nuit, options.usure ?? 0);
    c.restore();
    if (nuit > 0) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = alpha(VOILE_NUIT, 0.26 * nuit);
      c.fillRect(0, 0, px, px);
    }
    const silhouette = (couleur: string): HTMLCanvasElement => {
      const s = creerCanevas(px, px);
      const d = s.getContext('2d')!;
      d.drawImage(calque, 0, 0);
      d.globalCompositeOperation = 'source-in';
      d.fillStyle = couleur;
      d.fillRect(0, 0, px, px);
      return s;
    };
    ctx.save();
    if (nuit < 1) {
      ctx.save();
      ctx.globalAlpha *= 0.26 * (1 - nuit);
      ctx.drawImage(silhouette(PALETTE.fondOmbre), x + taille * 0.022, y + taille * 0.03, taille, taille);
      ctx.restore();
    }
    if (nuit > 0) {
      const s = silhouette(LISERE_NUIT);
      const e = Math.max(taille * 0.012, (0.7 * taille) / px);
      ctx.save();
      ctx.globalAlpha *= 0.55 * nuit;
      for (let i = 0; i < 8; i++) ctx.drawImage(s, x + Math.cos((i * Math.PI) / 4) * e, y + Math.sin((i * Math.PI) / 4) * e, taille, taille);
      ctx.restore();
    }
    ctx.drawImage(calque, x, y, taille, taille);
    ctx.restore();
  };
}
