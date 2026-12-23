import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ruban } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, ombreContact } from '../volume';
import { type Plan, coussin, filet, latte, objetMeuble, plateau, poteau } from './outils';

/** Sièges. Le dossier est du côté y négatif : la personne regarde vers y positif. */

export function chaise(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(modele ? '#7a4a2c' : p.teinte ?? '#96643a', 1, 0.13);
  const a = l / 2;
  const b = h / 2;

  if (modele === 1) {
    // Dossier courbe qui enveloppe l'assise.
    const arc = courbe([{ x: -a + 0.04, y: 0.05 }, { x: -a + 0.055, y: -b + 0.13 }, { x: -0.1, y: -b + 0.045 }, { x: 0.1, y: -b + 0.045 }, { x: a - 0.055, y: -b + 0.13 }, { x: a - 0.04, y: 0.05 }], 8);
    const dossier = ruban(arc, 0.08);
    const assise: Vec[] = [{ x: -a + 0.06, y: -b + 0.1 }, { x: a - 0.06, y: -b + 0.1 }, { x: a - 0.03, y: b - 0.03 }, { x: a - 0.06, y: b - 0.005 }, { x: -a + 0.06, y: b - 0.005 }, { x: -a + 0.03, y: b - 0.03 }];
    return [
      objetMeuble(p, assise, (ctx) => {
        ctx.save();
        tracer(ctx, assise);
        ctx.clip();
        plateau(ctx, 0, 0.03, h, l, 4, bois, { angle: Math.PI / 2, graine, usure: p.usure });
        ctx.restore();
        biseau(ctx, assise, 0.03, 0.8);
        contourEncre(ctx, assise, { ep: 0.028, graine });
        coussin(ctx, 0, 0.055, l * 0.66, h * 0.62, p.nuance(p.teinte ?? PALETTE.tissuRouge, 3, 0.12), graine + 1, { bouton: true, angle: (p.tirage(4) - 0.5) * 0.12 });
        ombreContact(ctx, dossier, 0.045, 0.55);
        remplir(ctx, dossier, eclaircir(bois, 0.16));
        ctx.save();
        tracer(ctx, dossier);
        ctx.clip();
        for (const d of [-0.012, 0.014]) filet(ctx, arc.map((q) => ({ x: q.x * (1 + d * 2), y: q.y + d })), alpha(assombrir(bois, 0.6), 0.55), 0.009);
        ctx.restore();
        biseau(ctx, dossier, 0.022, 0.9);
        contourEncre(ctx, dossier, { ep: 0.026, graine: graine + 2 });
      }),
    ];
  }

  // Chaise paillée : quatre triangles de paille tressée, dossier droit à deux montants.
  const contour: Vec[] = [{ x: -a + 0.045, y: -b }, { x: a - 0.045, y: -b }, { x: a - 0.005, y: b - 0.005 }, { x: -a + 0.005, y: b - 0.005 }];
  const assise: Vec[] = [{ x: -a + 0.075, y: -b + 0.1 }, { x: a - 0.075, y: -b + 0.1 }, { x: a - 0.045, y: b - 0.045 }, { x: -a + 0.045, y: b - 0.045 }];
  const paille = p.nuance('#d9b260', 2, 0.1);
  return [
    objetMeuble(p, contour, (ctx) => {
      const c = { x: 0, y: 0.04 };
      assise.forEach((q, i) => {
        const r = assise[(i + 1) % 4]!;
        remplir(ctx, [q, r, c], [eclaircir(paille, 0.18), assombrir(paille, 0.12), assombrir(paille, 0.2), eclaircir(paille, 0.05)][i]!);
        // Brins parallèles au bord, de plus en plus courts vers le centre.
        for (let k = 1; k < 8; k++) {
          const t = k / 8;
          filet(ctx, [{ x: q.x + (c.x - q.x) * t, y: q.y + (c.y - q.y) * t }, { x: r.x + (c.x - r.x) * t, y: r.y + (c.y - r.y) * t }], alpha(assombrir(paille, 0.65), k % 2 ? 0.7 : 0.4), 0.009);
        }
      });
      for (const q of assise) filet(ctx, [q, c], alpha(PALETTE.encre, 0.7), 0.012);
      const cote = Math.atan2(h - 0.14, 0.03);
      latte(ctx, 0, b - 0.035, l - 0.06, 0.055, bois, { graine: graine + 1 });
      for (const s of [-1, 1]) latte(ctx, s * (a - 0.045), 0.02, h - 0.1, 0.05, bois, { angle: s > 0 ? cote : Math.PI - cote, graine: graine + 2 + s });
      ombreContact(ctx, [{ x: -a + 0.05, y: -b + 0.09 }, { x: a - 0.05, y: -b + 0.09 }], 0.05, 0.5);
      latte(ctx, 0, -b + 0.05, l - 0.1, 0.085, eclaircir(bois, 0.12), { graine: graine + 5, usure: p.usure, ep: 0.026, arrondi: 0.03 });
      for (const s of [-1, 1]) {
        poteau(ctx, s * (a - 0.075), -b + 0.05, 0.095, eclaircir(bois, 0.2), graine + 6 + s, true);
        poteau(ctx, s * (a - 0.045), b - 0.04, 0.075, eclaircir(bois, 0.12), graine + 8 + s, true);
      }
    }),
  ];
}
