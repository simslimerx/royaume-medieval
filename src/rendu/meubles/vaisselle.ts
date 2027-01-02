import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, ovaleEncre, remplir, tracer } from '../encre';
import { ovale, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, couture, cylindre, filet, latte, leLong } from './outils';

/** Petits objets posés sur les tables et les étagères, vus du dessus. */

const fin = 0.016;

function rond(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, volume = 0.5): Vec[] {
  const forme = ovale(x, y, r, r, graine, 0.03, 0, 30);
  ombreContact(ctx, forme, 0.03, 0.5);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, volume);
  contourEncre(ctx, forme, { ep: fin * 1.2, graine });
  return forme;
}

/** Creux d'un récipient : ombre côté lumière, contenu au fond. */
function contenu(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine + 1, 0.03, 0, 26);
  remplir(ctx, forme, teinte);
  ombreInterne(ctx, forme, r * 0.45, 0.55);
  contourEncre(ctx, forme, { ep: fin * 0.8, graine: graine + 1 });
}

export function ecuelle(ctx: Ctx, x: number, y: number, r: number, bois: string, plat: string, graine: number): void {
  rond(ctx, x, y, r, bois, graine, 0.35);
  contenu(ctx, x, y, r * 0.72, plat, graine);
  // Morceaux dans la soupe.
  for (let i = 0; i < 4; i++) {
    const a = hacher(graine, i) * 6.28;
    const d = r * 0.4 * hacher(graine, i, 1);
    remplir(ctx, ovale(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.13, r * 0.1, graine + i, 0.2), i % 2 ? eclaircir(plat, 0.45) : PALETTE.mousse);
  }
}

export function chope(ctx: Ctx, x: number, y: number, r: number, bois: string, graine: number, angle = 0.4): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const [c, ep] of [[PALETTE.encre, 0.045], [bois, 0.02]] as const) {
    filet(ctx, [{ x: r * 0.7, y: -r * 0.5 }, { x: r * 1.65, y: -r * 0.45 }, { x: r * 1.65, y: r * 0.45 }, { x: r * 0.7, y: r * 0.5 }], c, ep);
  }
  ctx.restore();
  rond(ctx, x, y, r, bois, graine, 0.4);
  contenu(ctx, x, y, r * 0.72, '#efe0b4', graine);
  for (let i = 0; i < 3; i++) remplir(ctx, ovale(x + (hacher(graine, i, 3) - 0.5) * r * 0.8, y + (hacher(graine, i, 4) - 0.5) * r * 0.8, r * 0.2, r * 0.18, graine + i), alpha(PALETTE.jour, 0.8));
}

export function pichet(ctx: Ctx, x: number, y: number, r: number, terre: string, graine: number, angle = -0.6): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const [c, ep] of [[PALETTE.encre, 0.045], [terre, 0.022]] as const) filet(ctx, [{ x: -r * 0.8, y: -r * 0.3 }, { x: -r * 1.55, y: 0 }, { x: -r * 0.8, y: r * 0.3 }], c, ep);
  const bec = [{ x: r * 0.7, y: -r * 0.5 }, { x: r * 1.35, y: 0 }, { x: r * 0.7, y: r * 0.5 }];
  remplir(ctx, bec, terre);
  filet(ctx, bec, PALETTE.encre, fin * 1.2);
  ctx.restore();
  rond(ctx, x, y, r, terre, graine, 0.55);
  contenu(ctx, x, y, r * 0.58, assombrir('#6d2434', 0.1), graine);
}

export function pain(ctx: Ctx, x: number, y: number, l: number, angle: number, graine: number): void {
  const forme = ovale(x, y, l / 2, l * 0.29, graine, 0.05, angle);
  ombreContact(ctx, forme, 0.03, 0.5);
  remplir(ctx, forme, varierDe('#c98a45', hacher(graine), hacher(graine, 1), 0.12));
  bomber(ctx, forme, 0.6);
  contourEncre(ctx, forme, { ep: fin * 1.2, graine });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const k of [-0.24, 0, 0.24]) filet(ctx, [{ x: k * l - l * 0.05, y: l * 0.13 }, { x: k * l + l * 0.05, y: -l * 0.13 }], '#f0d49a', 0.02);
  ctx.restore();
}

export function cuillere(ctx: Ctx, x: number, y: number, l: number, angle: number, teinte: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const manche = [{ x: -l * 0.15, y: 0 }, { x: l * 0.55, y: 0 }];
  const tete = ovale(-l * 0.3, 0, l * 0.18, l * 0.12, 3, 0.02);
  filet(ctx, manche, PALETTE.encre, 0.03);
  filet(ctx, tete, PALETTE.encre, 0.026, true);
  filet(ctx, manche, teinte, 0.014);
  remplir(ctx, tete, teinte);
  ctx.restore();
}

export function couteau(ctx: Ctx, x: number, y: number, l: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const lame = [{ x: 0, y: -0.013 }, { x: l * 0.55, y: -0.013 }, { x: l * 0.62, y: 0.012 }, { x: 0, y: 0.012 }];
  filet(ctx, lame, PALETTE.encre, 0.02, true);
  remplir(ctx, lame, '#c9cbd0');
  filet(ctx, [{ x: -l * 0.35, y: 0 }, { x: -0.01, y: 0 }], PALETTE.encre, 0.04);
  filet(ctx, [{ x: -l * 0.35, y: 0 }, { x: -0.01, y: 0 }], PALETTE.bois, 0.022);
  ctx.restore();
}

/** Bougie éteinte : une table n'est pas une source de lumière. */
export function bougie(ctx: Ctx, x: number, y: number, graine: number): void {
  rond(ctx, x, y, 0.07, PALETTE.or, graine, 0.55);
  filet(ctx, ovale(x, y, 0.052, 0.052, graine), alpha(PALETTE.encre, 0.5), 0.01, true);
  rond(ctx, x, y, 0.043, '#f6ecd0', graine + 1, 0.3);
  filet(ctx, [{ x, y }, { x: x + 0.004, y: y - 0.004 }], PALETTE.encre, 0.013);
}

export function fruit(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const forme = ovale(x, y, r, r * 0.95, graine, 0.05);
  remplir(ctx, forme, varierDe(teinte, hacher(graine), hacher(graine, 1), 0.15));
  bomber(ctx, forme, 0.75);
  contourEncre(ctx, forme, { ep: fin * 0.85, graine });
  filet(ctx, [{ x, y }, { x: x + r * 0.3, y: y - r * 0.4 }], PALETTE.encre, 0.011);
}

/** Fruits serrés dans un rond : un au milieu, les autres autour. */
export function tasDeFruits(ctx: Ctx, x: number, y: number, r: number, teintes: readonly string[], graine: number): void {
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 6.28 + graine;
    const d = i === n ? 0 : r * 0.6;
    fruit(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.37, teintes[i % teintes.length]!, graine + i);
  }
}

export function coupeDeFruits(ctx: Ctx, x: number, y: number, r: number, bois: string, graine: number): void {
  rond(ctx, x, y, r, bois, graine, 0.35);
  contenu(ctx, x, y, r * 0.82, assombrir(bois, 0.45), graine);
  tasDeFruits(ctx, x, y, r * 0.78, ['#c23b2c', '#d9a531', '#7f9c3a', '#c8542f'], graine);
}

/** Pot de terre : coiffé d'un linge noué, ou ouvert sur son contenu. */
export function pot(ctx: Ctx, x: number, y: number, r: number, terre: string, graine: number, dedans?: string): void {
  rond(ctx, x, y, r, terre, graine, 0.6);
  if (dedans) {
    contenu(ctx, x, y, r * 0.66, dedans, graine);
    return;
  }
  // Linge à fronces, ficelle, dessus tendu.
  const n = 13;
  const linge = Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2 + graine;
    const d = r * (i % 2 ? 0.94 : 0.8);
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
  });
  const c = varierDe('#e2d2a8', hacher(graine, 5), hacher(graine, 6), 0.12);
  remplir(ctx, linge, c);
  bomber(ctx, linge, 0.4);
  contourEncre(ctx, linge, { ep: fin * 0.8, graine });
  filet(ctx, ovale(x, y, r * 0.58, r * 0.58, graine), '#a8593f', 0.018, true);
}

/** Bouteille debout : épaules puis goulot bouché. */
export function bouteille(ctx: Ctx, x: number, y: number, r: number, verre: string, graine: number): void {
  rond(ctx, x, y, r, verre, graine, 0.75);
  rond(ctx, x, y, r * 0.42, '#c79a62', graine + 1, 0.4);
}

/** Panier tressé, ovale ; `remplirDedans` dessine son contenu. */
export function panier(ctx: Ctx, x: number, y: number, rx: number, ry: number, osier: string, graine: number, remplirDedans: () => void): void {
  const forme = ovale(x, y, rx, ry, graine, 0.03, 0, 36);
  ombreContact(ctx, forme, 0.04, 0.5);
  remplir(ctx, forme, osier);
  const bord = ovale(x, y, rx * 0.87, ry * 0.84, graine, 0.02);
  ctx.strokeStyle = alpha(assombrir(osier, 0.7), 0.8);
  ctx.lineWidth = 0.011;
  ctx.beginPath();
  leLong(bord, 0.034, (u, v, a) => {
    const s = Math.sin(a + 0.8);
    const c = Math.cos(a + 0.8);
    ctx.moveTo(u - c * 0.025, v - s * 0.025);
    ctx.lineTo(u + c * 0.025, v + s * 0.025);
  });
  ctx.stroke();
  bomber(ctx, forme, 0.4);
  contourEncre(ctx, forme, { ep: fin * 1.25, graine });
  const dedans = ovale(x, y, rx * 0.74, ry * 0.68, graine + 1, 0.03);
  remplir(ctx, dedans, assombrir(osier, 0.62));
  ctx.save();
  tracer(ctx, dedans);
  ctx.clip();
  remplirDedans();
  ctx.restore();
  ombreInterne(ctx, dedans, 0.03, 0.4);
  contourEncre(ctx, dedans, { ep: fin, graine: graine + 1 });
}

/** Pelote de laine. */
export function pelote(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.03);
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.translate(x, y);
  ctx.strokeStyle = alpha(assombrir(teinte, 0.6), 0.75);
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  for (let k = 0; k < 9; k++) {
    const a = k < 5 ? graine : graine + 1.3;
    const d = ((k % 5) / 4 - 0.5) * r * 1.6;
    ctx.moveTo(Math.cos(a) * -r - Math.sin(a) * d, Math.sin(a) * -r + Math.cos(a) * d);
    ctx.quadraticCurveTo(-Math.sin(a) * d * 1.8, Math.cos(a) * d * 1.8, Math.cos(a) * r - Math.sin(a) * d, Math.sin(a) * r + Math.cos(a) * d);
  }
  ctx.stroke();
  ctx.restore();
  bomber(ctx, forme, 0.55);
  contourEncre(ctx, forme, { ep: fin * 0.85, graine });
}

/** Étoffe pliée en rectangle. */
export function lingePlie(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, graine: number, angle = 0): void {
  const forme = rectangleArrondi(x, y, l, h, 0.025, angle);
  ombreContact(ctx, forme, 0.02, 0.5);
  remplir(ctx, forme, teinte);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const f = rectangleArrondi(0, 0, l, h, 0.025);
  cylindre(ctx, f, 0.4);
  couture(ctx, [{ x: -l / 2 + 0.015, y: h * 0.18 }, { x: l / 2 - 0.015, y: h * 0.18 }], assombrir(teinte, 0.5), false, 0.018);
  ctx.restore();
  contourEncre(ctx, forme, { ep: fin * 0.9, graine });
}

/** Planche à découper avec pain et couteau. */
export function planchePain(ctx: Ctx, x: number, y: number, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ombreContact(ctx, rectangleArrondi(0, 0, 0.36, 0.23, 0.02), 0.03, 0.5);
  latte(ctx, 0, 0, 0.36, 0.23, PALETTE.boisClair, { graine, arrondi: 0.03, ep: fin * 1.2 });
  pain(ctx, -0.045, -0.01, 0.23, 0.35, graine);
  couteau(ctx, 0.1, 0.075, 0.2, 0.1);
  ctx.restore();
}

/** Miche ronde, incisée en croix et farinée. */
export function miche(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  const forme = ovale(x, y, r, r * 0.95, graine, 0.05);
  ombreContact(ctx, forme, 0.03, 0.5);
  remplir(ctx, forme, varierDe('#bf7c3a', hacher(graine), hacher(graine, 1), 0.12));
  bomber(ctx, forme, 0.65);
  const a = hacher(graine, 2) * 1.5;
  for (const t of [a, a + Math.PI / 2]) {
    const q = [{ x: x - Math.cos(t) * r * 0.62, y: y - Math.sin(t) * r * 0.62 }, { x: x + Math.cos(t) * r * 0.62, y: y + Math.sin(t) * r * 0.62 }];
    filet(ctx, q, '#7d4522', r * 0.24);
    filet(ctx, q, '#f0d49a', r * 0.14);
  }
  contourEncre(ctx, forme, { ep: fin * 1.2, graine });
}

/** Coupe à pied, en métal, pleine de vin. */
export function coupe(ctx: Ctx, x: number, y: number, r: number, metal: string, graine: number): void {
  rond(ctx, x, y, r, metal, graine, 0.75);
  filet(ctx, ovale(x, y, r * 0.86, r * 0.86, graine, 0.01), alpha(PALETTE.jour, 0.7), 0.009, true);
  contenu(ctx, x, y, r * 0.7, '#8c2436', graine);
  remplir(ctx, ovale(x - r * 0.18, y - r * 0.1, r * 0.2, r * 0.09, graine, 0.05, -0.6, 10), alpha('#f3c9b4', 0.7));
}

/** Mouches de cire, taches, ronds de chope sur un plateau de bois. */
export function rondDeChope(ctx: Ctx, x: number, y: number, r: number): void {
  ovaleEncre(ctx, x, y, r, r, alpha(PALETTE.encre, 0.05), { ep: 0.012, couleur: alpha(PALETTE.encre, 0.35), graine: x * 10 });
}
