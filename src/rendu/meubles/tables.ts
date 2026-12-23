import { hacher } from '../alea';
import { contourEncre, remplir } from '../encre';
import { decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { type Ctx, type Plan, couture, etoffe, filet, latte, leLong, objetMeuble, onduler, patine, plateau } from './outils';
import { bomber, ombreContact } from '../volume';
import { bougie, chope, coupeDeFruits, cuillere, ecuelle, pichet, planchePain, rondDeChope } from './vaisselle';

/** Tables et souches. */

export function plateauDeTable(ctx: Ctx, p: Plan, bois: string): void {
  const { l, h, graine } = p;
  const about = 0.12;
  plateau(ctx, 0, 0, l - 2 * about + 0.03, h - 0.03, 4, bois, { graine, usure: p.usure });
  for (const s of [-1, 1]) {
    const x = s * (l / 2 - about / 2);
    latte(ctx, x, 0, h, about, eclaircir(bois, 0.1), { angle: Math.PI / 2, graine: graine + 5 + s, usure: p.usure, ep: 0.02 });
    // Chevilles.
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = alpha(PALETTE.encre, 0.7);
      ctx.beginPath();
      ctx.arc(x, ((k + 0.5) / 4 - 0.5) * h * 0.92, 0.014, 0, 7);
      ctx.fill();
    }
  }
}

export function tableBois(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(modele === 0 && p.teinte ? p.teinte : [PALETTE.boisClair, '#a5713f', '#94613a'][modele]!, 1, 0.11);
  const contour = rectangleArrondi(0, 0, l, h, 0.03);
  return [
    objetMeuble(p, contour, (ctx) => {
      plateauDeTable(ctx, p, bois);
      patine(ctx, contour, p, 0.2);
      if (modele === 0) {
        // Table de travail : entailles et ronds de chope.
        for (let i = 0; i < 9; i++) {
          const x = (hacher(graine, i, 1) - 0.5) * l * 0.55 - 0.15;
          const y = (hacher(graine, i, 2) - 0.5) * h * 0.6;
          const a = 0.6 + hacher(graine, i, 3) * 0.7;
          filet(ctx, [{ x, y }, { x: x + Math.cos(a) * 0.1, y: y + Math.sin(a) * 0.1 }], alpha(PALETTE.encre, 0.4), 0.009);
        }
        rondDeChope(ctx, l * 0.24, h * 0.18, 0.06);
        rondDeChope(ctx, l * 0.28, h * 0.1, 0.055);
        bougie(ctx, l * (0.02 + 0.1 * p.tirage(4)), -h * 0.12, graine);
      } else if (modele === 1) {
        nappe(ctx, p);
      } else {
        dresser(ctx, p);
      }
      contourEncre(ctx, contour, { ep: 0.036, graine });
    }),
  ];
}

function nappe(ctx: Ctx, p: Plan): void {
  const { l, h, graine } = p;
  const teinte = p.nuance(p.teinte ?? '#e4d7b6', 3, 0.05);
  const galon = p.nuance(PALETTE.tissuBleu, 4, 0.12);
  const drap = onduler(rectangle(0, 0, l * 0.74, h - 0.015), 0.008, graine + 2);
  etoffe(ctx, drap, { graine: graine + 2, teinte, plis: 0.55, usure: 0.1 }, () => {
    for (const s of [-1, 1]) {
      const x = s * l * 0.315;
      ctx.fillStyle = galon;
      ctx.fillRect(x - 0.055, -h, 0.11, h * 2);
      for (let y = -h / 2 + 0.045; y < h / 2; y += 0.09) {
        remplir(ctx, [{ x: x - 0.04, y }, { x, y: y - 0.035 }, { x: x + 0.04, y }, { x, y: y + 0.035 }], '#e9d9a6');
      }
      for (const d of [-0.075, 0.075]) filet(ctx, [{ x: x + d, y: -h }, { x: x + d, y: h }], galon, 0.014);
    }
    // Losange brodé au centre.
    const los = (k: number) => [{ x: -0.4 * k, y: 0 }, { x: 0, y: -0.33 * k }, { x: 0.4 * k, y: 0 }, { x: 0, y: 0.33 * k }];
    filet(ctx, los(1), galon, 0.028, true);
    couture(ctx, los(0.84), galon, true, 0.03);
  });
  coupeDeFruits(ctx, 0, 0, 0.17, p.nuance(PALETTE.boisDore, 5), graine + 3);
  bougie(ctx, -l * 0.21, -h * 0.02, graine + 4);
  chope(ctx, l * 0.21, h * 0.06, 0.06, PALETTE.bois, graine + 5, 0.8);
}

function dresser(ctx: Ctx, p: Plan): void {
  const { l, h, graine } = p;
  // Chemin de table étroit.
  const rouge = p.nuance(p.teinte ?? PALETTE.tissuRouge, 6, 0.1);
  const chemin = onduler(rectangle(0, 0, l * 0.86, h * 0.25), 0.007, graine + 1);
  etoffe(ctx, chemin, { graine, teinte: rouge, plis: 0.4 }, () => {
    for (const s of [-1, 1]) filet(ctx, [{ x: -l, y: s * h * 0.095 }, { x: l, y: s * h * 0.095 }], PALETTE.or, 0.016);
  });
  const soupes = ['#b9702e', '#8d9a45', '#a5442b', '#c79a3f'];
  [[-0.27, -1], [0.2, -1], [-0.22, 1], [0.27, 1]].forEach(([fx, s], i) => {
    const x = l * fx! + (p.tirage(10 + i) - 0.5) * 0.06;
    const y = s! * h * 0.31;
    ecuelle(ctx, x, y, 0.105, varierDe(PALETTE.boisClair, hacher(graine, i, 5), 0.6, 0.15), soupes[(i + graine) % 4 | 0]!, graine + i);
    cuillere(ctx, x + 0.17, y, 0.16, -Math.PI / 2 + (p.tirage(20 + i) - 0.5) * 0.5, '#d8b27a');
  });
  chope(ctx, -l * 0.08, -h * 0.29, 0.058, PALETTE.bois, graine + 6, 2.5);
  chope(ctx, l * 0.05, h * 0.31, 0.058, '#9b6a3e', graine + 7, 0.3);
  chope(ctx, -l * 0.39, h * 0.27, 0.055, PALETTE.bois, graine + 8, -0.7);
  planchePain(ctx, -l * 0.2, 0.005, 0.08, graine + 8);
  bougie(ctx, l * 0.06, -0.01, graine + 9);
  pichet(ctx, l * 0.24, 0, 0.08, '#a5673f', graine + 10);
}

export function souche(p: Plan) {
  const { l, h, modele, graine } = p;
  const coupe = p.nuance(p.teinte ?? (modele ? '#c99f66' : '#d6ab6c'), 1, 0.1);
  const ecorce = p.nuance(modele ? '#5d4733' : '#6e4c33', 2, 0.14);
  // Le modèle 1 a des racines : cinq lobes qui s'élargissent au sol.
  const base = ovale(0, 0, l / 2 - 0.012, h / 2 - 0.012, graine, 0.03, 0, 60);
  const dehors = base.map((q, i) => {
    const a = (i / 60) * Math.PI * 2;
    const lobe = (0.5 + 0.5 * Math.cos(a * 5 + graine)) ** 1.5;
    const k = modele ? 0.8 + 0.2 * lobe : 0.97 + 0.03 * Math.sin(i * 2.4 + graine);
    return { x: q.x * k, y: q.y * k };
  });
  const r = l * (modele ? 0.35 : 0.42);
  const face = ovale(0, modele ? -0.01 : 0, r, r * 0.97, graine + 1, 0.05, 0, 44);
  return [
    objetMeuble(p, dehors, (ctx) => {
      if (modele) {
        // Mousse au pied, entre les racines.
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257 + 0.6 - graine / 5;
          const x = Math.cos(a) * l * 0.4;
          const y = Math.sin(a) * h * 0.4;
          const touffe = ovale(x, y, 0.06, 0.05, graine + i, 0.3);
          remplir(ctx, touffe, p.nuance(PALETTE.mousse, 30 + i, 0.2));
          contourEncre(ctx, touffe, { ep: 0.014, graine: i, couleur: assombrir(PALETTE.mousse, 0.65) });
        }
      }
      remplir(ctx, dehors, ecorce);
      bomber(ctx, dehors, 0.5);
      // Côtes de l'écorce, du bord de la coupe vers l'extérieur.
      ctx.strokeStyle = alpha(assombrir(ecorce, 0.7), 0.85);
      ctx.lineWidth = 0.014;
      ctx.beginPath();
      leLong(dehors, 0.045, (x, y, _a, i) => {
        const k = r / Math.hypot(x, y);
        const t = k + (1 - k) * (0.1 + 0.4 * hacher(graine, i));
        ctx.moveTo(x, y);
        ctx.lineTo(x * t, y * t);
      });
      ctx.stroke();
      contourEncre(ctx, dehors, { ep: 0.034, graine });
      ombreContact(ctx, face, 0.02, 0.5);
      remplir(ctx, face, coupe);
      // Cernes : cœur décentré, espacement inégal.
      const cx = r * 0.14 * (p.tirage(3) - 0.5) * 2;
      const cy = r * 0.16 * (p.tirage(4) - 0.5) * 2;
      let k = 0.1;
      for (let i = 0; k < 0.96; i++) {
        const c = i % 3 === 1 ? alpha(assombrir(coupe, 0.6), 0.75) : alpha(assombrir(coupe, 0.45), 0.55);
        filet(ctx, ovale(cx * (1 - k), cy * (1 - k), r * k, r * k * 0.97, graine + 1, 0.05, 0, 32), c, i % 3 === 1 ? 0.013 : 0.008, true);
        k += 0.08 + 0.05 * hacher(graine, i, 6);
      }
      remplir(ctx, ovale(cx, cy, r * 0.09, r * 0.08, graine, 0.1), assombrir(coupe, 0.4));
      // Fentes en étoile.
      const n = modele ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const a = graine + (i / n) * 6.28 + (p.tirage(40 + i) - 0.5) * 0.8;
        const d = r * (i ? 0.5 + 0.35 * p.tirage(50 + i) : 0.97);
        const bout = { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d };
        const mi = { x: cx + Math.cos(a + 0.12) * d * 0.55, y: cy + Math.sin(a + 0.12) * d * 0.55 };
        filet(ctx, [{ x: cx, y: cy }, mi, bout], alpha(PALETTE.encre, 0.75), i ? 0.012 : 0.02);
      }
      bomber(ctx, face, 0.22);
      filet(ctx, decaler(face, -0.012), alpha(PALETTE.jour, 0.4), 0.012, true);
      contourEncre(ctx, face, { ep: 0.024, graine: graine + 2 });
      if (modele) {
        // Deux petits champignons.
        for (const [x, y, t] of [[-0.19, 0.17, 0.045], [-0.13, 0.215, 0.032]] as const) {
          const chapeau = ovale(x, y, t, t * 0.92, graine, 0.05);
          ombreContact(ctx, chapeau, 0.02, 0.5);
          remplir(ctx, chapeau, '#c4632f');
          bomber(ctx, chapeau, 0.6);
          contourEncre(ctx, chapeau, { ep: 0.014, graine });
          for (const [u, v] of [[-0.3, -0.2], [0.35, 0], [0, 0.4]] as const) remplir(ctx, ovale(x + u * t, y + v * t, t * 0.14, t * 0.14, 2), '#f3e3bd');
        }
      }
    }),
  ];
}
