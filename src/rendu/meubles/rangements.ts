import { hacher } from '../alea';
import { contourEncre, remplir } from '../encre';
import { decaler, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { biseau, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, cylindre, ferrure, filet, latte, objetMeuble, patine, plateau, rivet } from './outils';
import { bouteille, lingePlie, pain, panier, pelote, pot, tasDeFruits } from './vaisselle';

/** Rangements. Le fond (côté mur) est le bord y négatif, la serrure est du côté y positif. */

/** Poignée de fer qui dépasse sur un petit côté. */
function poignee(ctx: Ctx, x: number, s: number): void {
  const pts = [{ x, y: -0.075 }, { x: x + s * 0.045, y: -0.06 }, { x: x + s * 0.045, y: 0.06 }, { x, y: 0.075 }];
  filet(ctx, pts, PALETTE.encre, 0.034);
  filet(ctx, pts, eclaircir(PALETTE.fer, 0.25), 0.014);
}

function serrure(ctx: Ctx, y: number, couleur: string, graine: number): void {
  const plaque = rectangleArrondi(0, y, 0.13, 0.12, 0.03);
  ombreContact(ctx, plaque, 0.025, 0.5);
  remplir(ctx, plaque, couleur);
  biseau(ctx, plaque, 0.02, 0.9);
  contourEncre(ctx, plaque, { ep: 0.018, graine });
  ctx.fillStyle = PALETTE.encre;
  ctx.beginPath();
  ctx.arc(0, y - 0.012, 0.017, 0, 7);
  ctx.fill();
  ctx.fillRect(-0.007, y - 0.012, 0.014, 0.045);
}

export function coffre(p: Plan) {
  const { l, h, modele, graine } = p;
  const lc = l - 0.09;
  const contour = rectangleArrondi(0, 0, lc, h, 0.025);
  const x = lc / 2;
  const y = h / 2;
  return [
    objetMeuble(p, contour, (ctx) => {
      for (const s of [-1, 1]) poignee(ctx, s * x, s);

      if (modele === 1) {
        // Couvercle bombé : douves dans la longueur, cerclées de bois clair et de laiton.
        const bois = p.nuance(p.teinte ?? '#7d4a2b', 1, 0.12);
        plateau(ctx, 0, 0, lc, h, 6, bois, { graine, usure: p.usure });
        for (const s of [-1, 0, 1]) latte(ctx, s * (x - 0.05), 0, h, 0.1, eclaircir(p.nuance(PALETTE.boisDore, 2), 0.05), { angle: Math.PI / 2, graine: graine + s, ep: 0.02 });
        cylindre(ctx, contour, 0.85);
        const laiton = p.nuance(PALETTE.or, 3);
        for (const s of [-1, 0, 1]) for (let k = 0; k < 4; k++) rivet(ctx, s * (x - 0.05), ((k + 0.5) / 4 - 0.5) * h * 0.92, 0.013, laiton);
        serrure(ctx, y - 0.075, laiton, graine);
      } else if (modele === 2) {
        // Couvercle peint, encadré de bois, cornières de laiton.
        const peint = p.nuance(p.teinte ?? '#3f7f78', 1, 0.12);
        plateau(ctx, 0, 0, lc, h, 3, p.nuance('#a87443', 2), { graine, usure: p.usure });
        const panneau = rectangleArrondi(0, 0, lc - 0.13, h - 0.13, 0.015);
        plateau(ctx, 0, 0, lc - 0.13, h - 0.13, 3, peint, { graine: graine + 1, usure: 0.2 });
        ombreInterne(ctx, panneau, 0.03, 0.45);
        contourEncre(ctx, panneau, { ep: 0.02, graine });
        filet(ctx, decaler(panneau, -0.035), alpha('#ecd9a0', 0.9), 0.014, true);
        // Rosace peinte de chaque côté.
        for (const s of [-1, 1]) {
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.fillStyle = k % 2 ? '#d8623e' : '#ecd9a0';
            ctx.beginPath();
            ctx.ellipse(s * 0.185 + Math.cos(a) * 0.046, Math.sin(a) * 0.046, 0.036, 0.02, a, 0, 7);
            ctx.fill();
          }
          rivet(ctx, s * 0.185, 0, 0.015, PALETTE.or);
        }
        const laiton = p.nuance(PALETTE.or, 3);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            const e = 0.13;
            const coin = [{ x: sx * x, y: sy * y }, { x: sx * (x - e), y: sy * y }, { x: sx * (x - e * 0.45), y: sy * (y - e * 0.45) }, { x: sx * x, y: sy * (y - e) }];
            remplir(ctx, coin, laiton);
            biseau(ctx, coin, 0.018, 0.9);
            filet(ctx, coin, PALETTE.encre, 0.016, true);
            rivet(ctx, sx * (x - 0.036), sy * (y - 0.036), 0.011, laiton);
          }
        }
        serrure(ctx, y - 0.065, laiton, graine);
      } else {
        // Coffre de chêne ferré.
        const bois = p.nuance(p.teinte ?? PALETTE.boisClair, 1, 0.12);
        plateau(ctx, 0, 0, lc, h, 4, bois, { graine, usure: p.usure });
        const fer = p.nuance('#5a5962', 2, 0.08);
        for (const s of [-1, 1]) {
          ferrure(ctx, s * lc * 0.29, 0, h, 0.075, { angle: Math.PI / 2, couleur: fer, rivets: 4, graine: graine + s });
          ferrure(ctx, s * (x - 0.022), 0, h, 0.044, { angle: Math.PI / 2, couleur: fer, graine: graine + 2 + s });
        }
        serrure(ctx, y - 0.07, eclaircir(fer, 0.12), graine);
      }
      patine(ctx, contour, p, 0.16);
      contourEncre(ctx, contour, { ep: 0.036, graine });
    }),
  ];
}

export const RELIURES = ['#9c3428', '#2f5d7c', '#4c7040', '#6d4a80', '#a8742c', '#3e3f58', '#7c3b2a', '#2f7a72'] as const;

/** Un livre debout : dos coloré vers la pièce, tranche de pages derrière. */
export function livre(ctx: Ctx, x: number, w: number, d: number, y: number, angle: number, teinte: string, graine: number): void {
  ctx.save();
  ctx.translate(x + w / 2, y);
  ctx.rotate(angle);
  const forme = rectangleArrondi(0, -d / 2, w, d, 0.008);
  remplir(ctx, forme, teinte);
  ctx.fillStyle = '#eadcb4';
  ctx.fillRect(-w / 2 + 0.011, -d + 0.008, w - 0.022, d * 0.42);
  filet(ctx, [{ x: 0, y: -d + 0.02 }, { x: 0, y: -d * 0.62 }], alpha(PALETTE.encreDouce, 0.5), 0.007);
  if (hacher(graine, 3) < 0.7) {
    ctx.fillStyle = PALETTE.or;
    for (const k of [0.1, 0.36]) ctx.fillRect(-w / 2, -d * k - 0.012, w, 0.013);
  }
  biseau(ctx, forme, 0.013, 0.9);
  contourEncre(ctx, forme, { ep: 0.016, graine });
  ctx.restore();
}

export function etagere(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#7a4b2d', '#9a6a3e', '#8a5d3b'][modele]!, 1, 0.12);
  const contour = rectangle(0, 0, l, h);
  const e = 0.055;
  const x = l / 2;
  const y = h / 2;
  return [
    objetMeuble(p, contour, (ctx) => {
      plateau(ctx, 0, 0, l - e, h - 0.02, 2, assombrir(bois, 0.25), { graine, usure: p.usure });
      const dedans = rectangle(0, e / 2, l - 2 * e, h - e);
      ombreInterne(ctx, dedans, 0.09, 0.6);
      if (modele === 0) livres(ctx, p, -x + e + 0.008, x - e - 0.008, y - 0.045);
      else if (modele === 1) pots(ctx, p, l - 2 * e);
      else paniers(ctx, p, l - 2 * e);
      // Fond, joues, et montant du milieu.
      latte(ctx, 0, -y + e / 2, l, e, eclaircir(bois, 0.1), { graine: graine + 1, ep: 0.024 });
      for (const s of [-1, 1]) latte(ctx, s * (x - e / 2), 0, h, e, eclaircir(bois, 0.16), { angle: Math.PI / 2, graine: graine + 3 + s, ep: 0.024 });
      filet(ctx, [{ x: -x + e, y: y - 0.012 }, { x: x - e, y: y - 0.012 }], eclaircir(bois, 0.2), 0.02);
      contourEncre(ctx, contour, { ep: 0.034, graine });
    }),
  ];
}

function livres(ctx: Ctx, p: Plan, x0: number, x1: number, y: number): void {
  let x = x0;
  const pose = p.tirage(8) * 0.35 + 0.35; // endroit des livres couchés
  let couches = false;
  for (let i = 0; x < x1 - 0.045; i++) {
    const t = (k: number): number => hacher(p.graine, i, k, 60);
    const c = varierDe(RELIURES[Math.floor(t(1) * RELIURES.length)]!, t(2), t(3), 0.14);
    if (!couches && x > x0 + (x1 - x0) * pose) {
      // Deux gros livres couchés l'un sur l'autre.
      couches = true;
      for (const [d, a, k] of [[0, 0.08, 1], [0.012, -0.14, 0.82]] as const) {
        const cx = x + 0.12;
        const cy = y - 0.125 + d;
        const f = rectangleArrondi(cx, cy, 0.2 * k, 0.24 * k, 0.012, a);
        ombreContact(ctx, f, 0.025, 0.55);
        remplir(ctx, f, d ? c : RELIURES[(Math.floor(t(1) * 8) + 3) % 8]!);
        biseau(ctx, f, 0.018, 0.9);
        filet(ctx, rectangle(cx, cy, 0.13 * k, 0.17 * k, a), PALETTE.or, 0.011, true);
        contourEncre(ctx, f, { ep: 0.018, graine: i });
      }
      x += 0.24;
      continue;
    }
    const w = Math.min(0.042 + 0.042 * t(4), x1 - x);
    livre(ctx, x, w, 0.23 + 0.07 * t(5), y - 0.012 * t(6), t(7) > 0.88 ? 0.09 : 0, c, p.graine * 50 + i);
    x += w + 0.002 + (t(7) > 0.88 ? 0.02 : 0);
  }
}

function pots(ctx: Ctx, p: Plan, largeur: number): void {
  const n = 5;
  const terres = ['#b5683f', '#d2b98c', '#5f7f86', '#a8794a', '#8c4a36'];
  const dedans = ['#c98f3a', undefined, '#6d8a3c', undefined, '#9c3428'];
  const d = Math.floor(p.tirage(9) * 5);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * largeur;
    const r = 0.092 + 0.014 * p.tirage(10 + i);
    pot(ctx, x, 0.045 + (p.tirage(20 + i) - 0.5) * 0.03, r, p.nuance(terres[(i + d) % 5]!, 30 + i, 0.12), p.graine + i, dedans[(i + d) % 5]);
  }
  for (let i = 0; i < n - 1; i++) {
    if (p.tirage(40 + i) < 0.25) continue;
    bouteille(ctx, ((i + 1) / n - 0.5) * largeur, i % 2 ? 0.14 : -0.075, 0.046, i % 2 ? '#6f9f74' : '#6a92b8', p.graine + 20 + i);
  }
}

function paniers(ctx: Ctx, p: Plan, largeur: number): void {
  const g = p.graine;
  const pas = largeur / 3;
  const osier = [0, 1, 2].map((i) => p.nuance(['#c79a55', '#b5834a', '#d1aa68'][i]!, 10 + i, 0.1));
  const decal = Math.floor(p.tirage(9) * 3);
  const dedans = [
    (x: number) => tasDeFruits(ctx, x, 0.03, 0.12, ['#c23b2c', '#c8542f', '#9aa53c'], g),
    (x: number) => {
      pelote(ctx, x - 0.065, 0.055, 0.062, PALETTE.tissuBleu, g);
      pelote(ctx, x + 0.06, 0.06, 0.06, '#d8c49a', g + 1);
      pelote(ctx, x + 0.005, -0.02, 0.064, PALETTE.tissuRouge, g + 2);
    },
    (x: number) => {
      lingePlie(ctx, x, 0.03, 0.24, 0.16, '#dfd0aa', g, 0.05);
      pain(ctx, x - 0.02, 0.015, 0.19, 0.5, g);
      pain(ctx, x + 0.05, 0.05, 0.17, -0.4, g + 1);
    },
  ];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * pas;
    panier(ctx, x, 0.03, pas * 0.47, 0.145, osier[i]!, g + i, () => dedans[(i + decal) % 3]!(x));
  }
}

