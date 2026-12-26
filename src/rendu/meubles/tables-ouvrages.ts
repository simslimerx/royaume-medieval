import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, decaler, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, ombreContact } from '../volume';
import { candelabre } from './luminaires';
import { type Ctx, type Plan, boule, couture, etoffe, filet, fleuron, latte, lustre, objetMeuble, onduler, patine, plateau } from './outils';
import { chope, coupe, coupeDeFruits, couteau, ecuelle, pain, pichet } from './vaisselle';

/** Table à tréteaux (niveau 2) et table cirée (niveau 4). */

export function treteaux(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 2 && p.teinte) || ['#b48a58', '#a47848', '#ab8150'][modele]!, 1, 0.12);
  const W = h - 0.17;
  const contour = rectangle(0, 0, l, W);
  const xp = l * 0.31;
  return [
    objetMeuble(p, contour, (ctx) => {
      // Tréteaux : la traverse et les pieds écartés dépassent devant et derrière.
      const sombre = assombrir(bois, 0.24);
      for (const s of [-1, 1]) {
        for (const c of [-1, 1]) {
          for (const d of [-1, 1]) {
            const a = Math.PI / 2 + d * c * 0.5;
            latte(ctx, s * xp + d * 0.06, c * (h / 2 - 0.07), 0.15, 0.055, sombre, { angle: a, graine: graine + d, ep: 0.02 });
          }
        }
        latte(ctx, s * xp, 0, h - 0.03, 0.075, eclaircir(sombre, 0.12), { angle: Math.PI / 2, graine: graine + s, ep: 0.024 });
      }
      ombreContact(ctx, contour, 0.035, 0.5);
      // Trois planches mal alignées.
      const lp = W / 3;
      for (let i = 0; i < 3; i++) {
        const L = l - 0.02 - 0.09 * p.tirage(10 + i);
        const x = (p.tirage(20 + i) - 0.5) * (l - L);
        latte(ctx, x, (i - 1) * lp, L, lp - 0.004, p.nuance(bois, 30 + i, 0.12), { graine: graine * 5 + i, usure: 0.7 + p.usure * 0.3, ep: 0.026, arrondi: 0.012 });
        ctx.fillStyle = alpha(PALETTE.encre, 0.7);
        ctx.beginPath();
        for (const s of [-1, 1]) {
          for (const d of [-0.045, 0.045]) {
            ctx.moveTo(s * xp + 0.012, (i - 1) * lp + d);
            ctx.arc(s * xp, (i - 1) * lp + d, 0.012, 0, 7);
          }
        }
        ctx.fill();
      }
      patine(ctx, contour, p, 0.18);
      if (modele === 1) {
        const a = (p.tirage(4) - 0.5) * 0.3;
        pichet(ctx, -l * 0.16, -W * 0.14, 0.095, p.nuance('#b0663d', 5), graine + 1);
        pain(ctx, l * 0.07, W * 0.04, 0.27, 0.3 + a, graine + 2);
        couteau(ctx, l * 0.2, W * 0.24, 0.22, -0.25);
        ecuelle(ctx, l * 0.32, -W * 0.16, 0.1, PALETTE.boisClair, '#b9702e', graine + 3);
        chope(ctx, -l * 0.33, W * 0.2, 0.06, PALETTE.bois, graine + 4, 2.7);
      } else if (modele === 2) {
        // Toile écrue jetée en biais, à franges.
        const toile = onduler(rectangle(0.02, 0, l * 0.56, W + 0.08, 0.035), 0.014, graine + 5);
        const teinte = p.nuance(p.teinte ?? '#d2c09a', 6, 0.07);
        etoffe(ctx, toile, { graine: graine + 5, teinte, plis: 1, usure: 0.4, epaisseur: 0.03 }, () => {
          for (const s of [-1, 1]) {
            for (const [d, w] of [[0.235, 0.05], [0.2, 0.012]] as const) {
              ctx.fillStyle = alpha('#a3563c', 0.85);
              ctx.fillRect(s * l * d - w / 2, -h, w, h * 2);
            }
          }
        });
        ecuelle(ctx, 0.01, 0.02, 0.13, PALETTE.bois, '#c79a3f', graine + 7);
        chope(ctx, l * 0.38, -W * 0.18, 0.058, PALETTE.bois, graine + 8, 0.5);
      } else {
        // Nue : entailles de couteau.
        for (let i = 0; i < 6; i++) {
          const [x, y, a] = [(p.tirage(50 + i) - 0.5) * l * 0.5, (p.tirage(60 + i) - 0.5) * W * 0.6, 0.6 + p.tirage(70 + i)];
          filet(ctx, [{ x, y }, { x: x + Math.cos(a) * 0.09, y: y + Math.sin(a) * 0.09 }], alpha(PALETTE.encre, 0.4), 0.009);
        }
      }
    }),
  ];
}

export function tableCiree(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 1 && p.teinte) || ['#6b3522', '#74402a', '#5d3024'][modele]!, 1, 0.07);
  const or = p.nuance('#d9a441', 2, 0.06);
  // Coins rentrants : silhouette d'ébéniste.
  const c = 0.1;
  const coin = (sx: number, sy: number): Vec[] => {
    const arc = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 5) * (Math.PI / 2);
      return { x: sx * (l / 2 - Math.cos(a) * c), y: sy * (h / 2 - Math.sin(a) * c) };
    });
    return sx * sy > 0 ? arc.reverse() : arc;
  };
  const contour = [...coin(-1, -1), ...coin(1, -1), ...coin(1, 1), ...coin(-1, 1)];
  return [
    objetMeuble(p, contour, (ctx, env) => {
      // Têtes des pieds tournés, dans le creux des coins.
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) boule(ctx, sx * (l / 2 - 0.055), sy * (h / 2 - 0.055), 0.05, eclaircir(bois, 0.1), graine);
      ombreContact(ctx, contour, 0.04, 0.5);
      ctx.save();
      tracer(ctx, contour);
      ctx.clip();
      plateau(ctx, 0, 0, l, h, 4, bois, { graine, usure: 0 });
      ctx.restore();
      // Fond du plateau encadré d'une frise plus sombre et d'un filet de bois doré.
      const panneau = decaler(contour, -0.085);
      ctx.beginPath();
      [contour, panneau].forEach((q) => {
        q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
        ctx.closePath();
      });
      ctx.fillStyle = alpha(assombrir(bois, 0.45), 0.55);
      ctx.fill('evenodd');
      patine(ctx, contour, p, 0.05);
      if (modele === 0) marqueterie(ctx, or, bois);
      lustre(ctx, contour, graine, 0.3);
      filet(ctx, panneau, PALETTE.encre, 0.026, true);
      filet(ctx, panneau, or, 0.014, true);
      if (modele === 1) chemin(ctx, p, or);
      if (modele === 2) service(ctx, env, p, or);
      biseau(ctx, contour, 0.03, 1);
      contourEncre(ctx, contour, { ep: 0.036, graine });
    }),
  ];
}

/** Étoile incrustée au centre et fleurons aux bouts. */
function marqueterie(ctx: Ctx, or: string, bois: string): void {
  const etoile = (r: number, n: number, creux: number, tour: number): Vec[] =>
    Array.from({ length: n * 2 }, (_, i) => {
      const a = tour + (i / (n * 2)) * Math.PI * 2;
      const k = i % 2 ? r * creux : r;
      return { x: Math.cos(a) * k, y: Math.sin(a) * k };
    });
  for (const [r, n, k, t, c] of [[0.26, 8, 0.6, 0.39, assombrir(or, 0.35)], [0.23, 8, 0.42, 0, or]] as const) {
    remplir(ctx, etoile(r, n, k, t), c);
    filet(ctx, etoile(r, n, k, t), assombrir(bois, 0.6), 0.012, true);
  }
  // Chaque branche a une moitié sombre : l'étoile paraît taillée.
  const e = etoile(0.23, 8, 0.42, 0);
  for (let i = 0; i < 16; i += 2) remplir(ctx, [{ x: 0, y: 0 }, e[i]!, e[i + 1]!], alpha(assombrir(bois, 0.4), 0.6));
  for (const s of [-1, 1]) {
    fleuron(ctx, s * 0.55, 0, 0.085, 6, or, assombrir(bois, 0.4));
    filet(ctx, courbe([{ x: s * 0.45, y: 0 }, { x: s * 0.39, y: -0.05 }, { x: s * 0.33, y: 0 }], 6), or, 0.012);
    filet(ctx, courbe([{ x: s * 0.45, y: 0 }, { x: s * 0.39, y: 0.05 }, { x: s * 0.33, y: 0 }], 6), or, 0.012);
  }
}

/** Long chemin de table brodé, à glands, qui retombe aux deux bouts. */
function chemin(ctx: Ctx, p: Plan, or: string): void {
  const { l, h, graine } = p;
  const teinte = p.nuance(p.teinte ?? '#8e2b38', 5, 0.08);
  const [a, b] = [l / 2 + 0.0, h * 0.19];
  for (const s of [-1, 1]) {
    for (const y of [-b, 0, b]) {
      const x = s * (y ? a - 0.13 : a - 0.012);
      filet(ctx, [{ x: x - s * 0.04, y }, { x: x + s * 0.012, y }], PALETTE.encre, 0.036);
      filet(ctx, [{ x: x - s * 0.04, y }, { x: x + s * 0.012, y }], or, 0.02);
    }
  }
  const forme = onduler([{ x: -a + 0.14, y: -b }, { x: a - 0.14, y: -b }, { x: a - 0.03, y: 0 }, { x: a - 0.14, y: b }, { x: -a + 0.14, y: b }, { x: -a + 0.03, y: 0 }], 0.005, graine + 3);
  etoffe(ctx, forme, { graine: graine + 3, teinte, plis: 0.35, usure: 0, epaisseur: 0.03 }, () => {
    const bord = decaler(forme, -0.04);
    filet(ctx, bord, or, 0.016, true);
    couture(ctx, decaler(forme, -0.068), alpha('#f3e0a8', 0.8), true, 0.025);
    for (const x of [-0.62, -0.38, 0.38, 0.62]) fleuron(ctx, x, 0, 0.065, 8, or, '#f3e0a8');
  });
  coupeDeFruits(ctx, 0, 0, 0.16, p.nuance('#d9a441', 7, 0.05), graine + 4);
}

/** Chandelier éteint, coupes d'argent doré et pichet. */
function service(ctx: Ctx, env: Env, p: Plan, or: string): void {
  const { l, h, graine } = p;
  const napperon = rectangleArrondi(0, 0, 0.62, 0.44, 0.2);
  etoffe(ctx, onduler(napperon, 0.006, graine), { graine, teinte: p.nuance('#e9dfc6', 6, 0.04), plis: 0.2, usure: 0, epaisseur: 0.015, ep: 0.018 }, () => filet(ctx, decaler(napperon, -0.035), alpha('#a5342b', 0.85), 0.014, true));
  candelabre(ctx, { ...env, eteint: true }, 0, 0, 0.17, 3, or, graine);
  const argent = p.nuance('#c9c6bd', 7, 0.04);
  [[-0.3, -0.27, or], [0.27, -0.27, argent], [-0.25, 0.28, argent], [0.31, 0.27, or]].forEach(([x, y, c], i) => coupe(ctx, (x as number) * l, (y as number) * h, 0.058, c as string, graine + i));
  pichet(ctx, l * 0.36, 0.0, 0.075, or, graine + 8, 2.6);
  coupeDeFruits(ctx, -l * 0.34, 0, 0.115, PALETTE.boisDore, graine + 9);
}
