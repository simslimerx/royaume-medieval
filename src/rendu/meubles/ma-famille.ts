import { contourEncre } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, assombrir, eclaircir, melanger } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { type Plan, bords, brins, couture, coussin, etoffe, objetMeuble, onduler, rondin } from './outils';
import { rapiecage } from './lits';

/** Pour ma famille : la grande paillasse où l'on dort à deux, et le berceau. La tête est du côté y négatif. */

export function grandePaillasse(p: Plan) {
  const { l, h, modele, graine } = p;
  const forme = onduler(rectangleArrondi(0, 0, l - 0.06, h - 0.06, 0.14), 0.022, graine + 3);
  const toile = p.nuance('#c9b083', 2, 0.08);
  const laine = p.nuance(p.teinte ?? (modele === 1 ? '#a2453a' : '#7d6450'), 4, 0.08);
  return [
    objetMeuble(p, forme, (ctx) => {
      brins(ctx, bords(forme, 0.045).filter((_, i) => i % 21 < 7), p.nuance(PALETTE.paille, 1, 0.09), graine, 0.1);
      tissu(ctx, forme, { graine, teinte: toile, plis: 0.9, usure: 0.35 });
      // Deux creux, un par dormeur.
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bomber(ctx, ovale(s * l * 0.23, (-0.24 + i * 0.16) * h, 0.24, 0.16, graine + i + s, 0.1), 0.16);
      biseau(ctx, forme, 0.085, 0.7);
      ombreInterne(ctx, forme, 0.07, 0.3);
      couture(ctx, onduler(rectangleArrondi(0, 0, l - 0.15, h - 0.15, 0.1), 0.016, graine + 3), assombrir(toile, 0.6), true, 0.04);
      rapiecage(ctx, -0.32 * l, -0.05 * h, 0.22, 0.2, 0.12, p.nuance(PALETTE.tissuBleu, 6, 0.1), graine + 1);
      contourEncre(ctx, forme, { ep: 0.032, graine });
      const plaid = onduler(rectangleArrondi(0, h * 0.2, l - 0.02, h * 0.5, 0.05), 0.02, graine + 2);
      etoffe(ctx, plaid, { graine: graine + 2, teinte: laine, plis: 1 }, () => {
        for (const y of [0.0, 0.05, 0.38]) { ctx.fillStyle = eclaircir(laine, 0.45); ctx.fillRect(-l, y * h, l * 2, 0.03); }
      });
      for (const s of [-1, 1]) coussin(ctx, s * l * 0.235, -h / 2 + 0.26, l * 0.39, 0.29, eclaircir(toile, 0.3), graine + 5 + s, { angle: s * 0.05, motif: 'rayures', teinte2: melanger(toile, laine, 0.5) });
    }),
  ];
}

const COUVERTURES = ['#4f7ba6', '#b0504a', '#4f8a5a'];
export function berceau(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance('#a8713c', 1, 0.08);
  const corps = rectangleArrondi(0, 0, l - 0.1, h - 0.06, 0.09);
  return [
    objetMeuble(p, corps, (ctx) => {
      // Les deux patins courbes, qui dépassent de chaque côté.
      for (const y of [-0.33, 0.33]) rondin(ctx, 0, y * h, l + 0.04, 0.07, assombrir(bois, 0.2), { graine: graine + 3 + y });
      etoffe(ctx, corps, { graine, teinte: bois, plis: 0, epaisseur: 0.05, ep: 0.028 });
      biseau(ctx, corps, 0.06, 0.8);
      const fond = rectangleArrondi(0, 0, l - 0.21, h - 0.17, 0.06);
      tissu(ctx, fond, { graine: graine + 1, teinte: '#e6dcc4', plis: 0.5 });
      ombreInterne(ctx, fond, 0.07, 0.6);
      contourEncre(ctx, fond, { ep: 0.018, graine });
      coussin(ctx, 0, -h * 0.29, l * 0.5, 0.17, '#f2ead8', graine + 5);
      const plaid = onduler(rectangle(0, h * 0.13, l - 0.24, h * 0.5), 0.008, graine + 2);
      ombreContact(ctx, plaid, 0.03, 0.4);
      const teinte = p.teinte ?? COUVERTURES[modele % 3]!;
      tissu(ctx, plaid, { graine: graine + 2, teinte, plis: 0.4, motif: 'carreaux', pas: 0.06 });
      contourEncre(ctx, plaid, { ep: 0.018, graine: graine + 2 });
      const drap = rectangle(0, -h * 0.1, l - 0.23, 0.055);
      tissu(ctx, drap, { graine, teinte: '#f4ecda', plis: 0 });
      contourEncre(ctx, drap, { ep: 0.014, graine });
      contourEncre(ctx, corps, { ep: 0.032, graine });
    }),
  ];
}
