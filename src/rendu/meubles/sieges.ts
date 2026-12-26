import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, rectangle, rectangleArrondi, ruban } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact } from '../volume';
import { type Ctx, type Plan, coussin, etoffe, filet, latte, objetMeuble, onduler, patine, plateau, poteau, rivet } from './outils';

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

/** Bancs : planche nue sur deux pieds, banc à dossier, banc garni d'un long coussin. */
export function banc(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 2 && p.teinte) || ['#a8743f', '#8a5733', '#98653a'][modele]!, 1, 0.12);
  const a = l / 2;
  const b = h / 2;

  if (modele === 1) {
    // Dossier le long du fond, accoudoirs aux deux bouts, assise en trois lattes.
    const contour = rectangle(0, 0, l, h);
    const dos = -b + 0.045;
    return [
      objetMeuble(p, contour, (ctx) => {
        remplir(ctx, rectangle(0, 0.02, l - 0.06, h - 0.06), assombrir(bois, 0.62));
        const pas = (h - 0.09) / 3;
        for (let i = 0; i < 3; i++) latte(ctx, 0, -b + 0.082 + pas * (i + 0.5), l - 0.07, pas - 0.008, p.nuance(eclaircir(bois, 0.08), 20 + i, 0.09), { graine: graine + i, usure: p.usure, ep: 0.018 });
        // Ombre du dossier sur l'assise.
        const rail = rectangleArrondi(0, dos, l - 0.05, 0.085, 0.02);
        ombreContact(ctx, rail, 0.06, 0.45);
        // Lattes du dossier, penchées vers l'arrière : on n'en voit que le pied.
        for (let i = 0; i < 9; i++) latte(ctx, ((i + 0.5) / 9 - 0.5) * (l - 0.2), dos + 0.055, 0.09, 0.055, bois, { angle: Math.PI / 2, graine: graine + 30 + i, ep: 0.014, arrondi: 0.008 });
        for (const s of [-1, 1]) {
          const x = s * (a - 0.036);
          ombreContact(ctx, rectangle(x, 0.01, 0.06, h - 0.05), 0.045, 0.5);
          latte(ctx, x, 0.01, h - 0.04, 0.066, eclaircir(bois, 0.14), { angle: Math.PI / 2, graine: graine + 6 + s, usure: p.usure, ep: 0.024, arrondi: 0.024 });
        }
        latte(ctx, 0, dos, l - 0.05, 0.082, eclaircir(bois, 0.2), { graine: graine + 5, usure: p.usure, ep: 0.026, arrondi: 0.02 });
        for (const s of [-1, 1]) {
          poteau(ctx, s * (a - 0.046), dos, 0.092, eclaircir(bois, 0.28), graine + 8 + s, true);
          poteau(ctx, s * (a - 0.038), b - 0.04, 0.074, eclaircir(bois, 0.22), graine + 10 + s, true);
        }
        patine(ctx, contour, p, 0.12);
      }),
    ];
  }

  // Pieds en travers, un peu plus larges que l'assise ; leurs tenons traversent la planche.
  const W = h - 0.09;
  const assise = onduler(rectangleArrondi(0, 0, l, W, 0.03), modele ? 0.002 : 0.007, graine + 1, 0.1);
  const pied = l * 0.355;
  return [
    objetMeuble(p, assise, (ctx) => {
      for (const s of [-1, 1]) {
        ombreContact(ctx, rectangle(s * pied, 0, 0.12, h), 0.05, 0.45);
        latte(ctx, s * pied, 0, h - 0.005, 0.12, assombrir(bois, 0.22), { angle: Math.PI / 2, graine: graine + s, usure: p.usure, ep: 0.026 });
      }
      ombreContact(ctx, assise, 0.03, 0.5);
      if (modele === 0) {
        // Une seule grosse planche, au bord mal équarri.
        ctx.save();
        tracer(ctx, assise);
        ctx.clip();
        latte(ctx, 0, 0, l + 0.02, W + 0.02, bois, { graine: graine + 3, usure: 0.55 + p.usure * 0.45, relief: 0 });
        for (let i = 0; i < 7; i++) {
          const x = (p.tirage(40 + i) - 0.5) * l * 0.85;
          const y = (p.tirage(50 + i) - 0.5) * W * 0.6;
          filet(ctx, [{ x, y }, { x: x + 0.05, y: y + 0.014 * (i % 3 - 1) }], alpha(PALETTE.encre, 0.4), 0.009);
        }
        ctx.restore();
        biseau(ctx, assise, 0.035, 0.9);
      } else {
        plateau(ctx, 0, 0, l, W, 2, bois, { graine: graine + 3, usure: p.usure });
        biseau(ctx, assise, 0.025, 0.7);
      }
      patine(ctx, assise, p, 0.16);
      contourEncre(ctx, assise, { ep: 0.034, graine });
      for (const s of [-1, 1]) {
        for (const c of [-1, 1]) {
          const tenon = rectangleArrondi(s * pied, c * W * 0.27, 0.05, 0.06, 0.006);
          remplir(ctx, tenon, eclaircir(bois, 0.32));
          biseau(ctx, tenon, 0.012, 0.9);
          contourEncre(ctx, tenon, { ep: 0.015, graine: graine + c });
          filet(ctx, [{ x: s * pied - 0.018, y: c * W * 0.27 }, { x: s * pied + 0.018, y: c * W * 0.27 }], alpha(PALETTE.encre, 0.7), 0.01);
        }
      }
      if (modele === 2) coussinLong(ctx, p, l * 0.86, W * 0.9);
    }),
  ];
}

/** Coussin de banc : rayures en travers, piqûres régulières, glands aux coins. */
function coussinLong(ctx: Ctx, p: Plan, l: number, h: number): void {
  const { graine } = p;
  const teinte = p.nuance(p.teinte ?? PALETTE.tissuBleu, 3, 0.12);
  const clair = '#e4d5ab';
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const q = { x: sx * (l / 2 - 0.005), y: sy * (h / 2 - 0.012) };
      const bout = { x: q.x + sx * 0.042, y: q.y + sy * 0.012 };
      filet(ctx, [q, bout], PALETTE.encre, 0.034);
      filet(ctx, [q, bout], PALETTE.or, 0.018);
    }
  }
  const forme = onduler(rectangleArrondi(0, 0, l, h, 0.045), 0.006, graine + 5);
  etoffe(ctx, forme, { graine: graine + 5, teinte, plis: 0.25, usure: 0.1, epaisseur: 0.05 }, () => {
    for (let i = 0; i <= 4; i++) {
      const x = (i / 4 - 0.5) * l * 0.86;
      ctx.fillStyle = alpha(clair, 0.9);
      ctx.fillRect(x - 0.026, -h, 0.052, h * 2);
      for (const d of [-0.044, 0.044]) filet(ctx, [{ x: x + d, y: -h }, { x: x + d, y: h }], alpha(clair, 0.8), 0.011);
    }
    // Bourrelets entre les piqûres.
    for (let i = 0; i < 4; i++) bomber(ctx, rectangleArrondi(((i + 0.5) / 4 - 0.5) * l * 0.86, 0, l * 0.21, h, 0.05), 0.24);
  });
  for (let i = 0; i <= 4; i++) {
    const x = (i / 4 - 0.5) * l * 0.86;
    for (const s of [-1, 1]) filet(ctx, [{ x, y: s * 0.012 }, { x: x + 0.004, y: s * h * 0.24 }], alpha(PALETTE.encreDouce, 0.55), 0.01);
    rivet(ctx, x, 0, 0.012, assombrir(teinte, 0.2));
  }
}
