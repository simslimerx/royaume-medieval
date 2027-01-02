import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { couronneRoyale, dorure, etoile, gemme, gland, metal, perles, rinceau, velours } from './ornements';
import { type Ctx, boule, cylindre, etoffe, filet, fleuron, latte, onduler } from './outils';
import { feuille, livreFerme, piece } from './papeterie';

/** Boîte à objets des maisons aisées : ce qui, posé sur un meuble, dit sa richesse. Chacun reste lisible à 40 px/m. */

const rond = (x: number, y: number, r: number, k = 1, n = 32): Vec[] => ovale(x, y, r * k, r * k, 1, 0.004, 0, n);

/** Vase ou potiche de porcelaine, décor peint, couvercle à bouton. */
export function porcelaine(ctx: Ctx, x: number, y: number, r: number, fond: string, decor: string, graine: number, or: string = PALETTE.or): void {
  ombreContact(ctx, rond(x, y, r), 0.04, 0.55);
  remplir(ctx, rond(x, y, r), fond);
  ctx.fillStyle = decor;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + graine;
    const [u, v] = [x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76];
    ctx.moveTo(u, v);
    ctx.ellipse(u, v, r * 0.17, r * 0.1, a, 0, 7);
  }
  ctx.fill();
  bomber(ctx, rond(x, y, r), 0.6);
  contourEncre(ctx, rond(x, y, r), { ep: 0.02, graine });
  const col = rond(x, y, r, 0.5);
  ombreContact(ctx, col, 0.02, 0.4);
  remplir(ctx, col, decor);
  bomber(ctx, col, 0.5);
  dorure(ctx, col, or, 0.012, true);
  boule(ctx, x, y, r * 0.2, or, graine);
}

/** Horloge de table, cadran vers le ciel : cercle d'or, émail blanc, deux aiguilles. */
export function pendule(ctx: Ctx, x: number, y: number, r: number, or: string, graine: number): void {
  const socle = Array.from({ length: 8 }, (_, i) => ({ x: x + Math.cos((i + 0.5) * 0.7854) * r * 1.12, y: y + Math.sin((i + 0.5) * 0.7854) * r * 1.12 }));
  ombreContact(ctx, socle, 0.05, 0.55);
  metal(ctx, socle, or, graine, { ep: 0.024 });
  const cadran = rond(x, y, r, 0.82, 40);
  remplir(ctx, cadran, '#f7f0de');
  ombreInterne(ctx, cadran, 0.02, 0.35);
  filet(ctx, cadran, PALETTE.encre, 0.014, true);
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const [c, s] = [Math.cos(i * 0.5236), Math.sin(i * 0.5236)];
    ctx.moveTo(x + c * r * 0.74, y + s * r * 0.74);
    ctx.lineTo(x + c * r * (i % 3 ? 0.62 : 0.52), y + s * r * (i % 3 ? 0.62 : 0.52));
  }
  ctx.stroke();
  const h = hacher(graine, 61) * 6.283;
  filet(ctx, [{ x, y }, { x: x + Math.cos(h) * r * 0.38, y: y + Math.sin(h) * r * 0.38 }], '#27549a', r * 0.12);
  filet(ctx, [{ x, y }, { x: x + Math.cos(h * 5) * r * 0.6, y: y + Math.sin(h * 5) * r * 0.6 }], '#27549a', r * 0.07);
  boule(ctx, x, y, r * 0.09, or, graine);
}

/** Sablier couché : deux ampoules de verre entre trois plateaux. */
export function sablier(ctx: Ctx, x: number, y: number, l: number, angle: number, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const W = l * 0.52;
  ombreContact(ctx, rectangle(0, 0, l, W), 0.03, 0.5);
  for (const s of [-1, 1]) {
    const verre = ovale(s * l * 0.21, 0, l * 0.22, W * 0.4, graine, 0.01, 0, 24);
    remplir(ctx, verre, '#d5e8e4');
    if (s > 0) remplir(ctx, [...ovale(l * 0.24, 0, l * 0.17, W * 0.32, graine, 0.03, 0, 20)], '#e0a94a');
    else remplir(ctx, ovale(-l * 0.1, W * 0.04, l * 0.08, W * 0.12, graine, 0.05, 0, 14), '#e0a94a');
    bomber(ctx, verre, 0.45);
    filet(ctx, verre, PALETTE.encre, 0.014, true);
  }
  for (const v of [-1, 1]) dorure(ctx, [{ x: -l / 2, y: v * W * 0.45 }, { x: l / 2, y: v * W * 0.45 }], or, 0.018);
  for (const u of [-0.5, 0.5]) dorure(ctx, [{ x: u * l, y: -W / 2 }, { x: u * l, y: W / 2 }], or, 0.034);
  ctx.restore();
}

/** Statuette vue du dessus : un aigle aux ailes ouvertes sur son socle de marbre. */
export function statuette(ctx: Ctx, x: number, y: number, t: number, bronze: string, graine: number): void {
  const socle = rond(x, y, t * 0.5);
  ombreContact(ctx, socle, 0.04, 0.5);
  remplir(ctx, socle, '#efe7d6');
  biseau(ctx, socle, 0.02, 1);
  contourEncre(ctx, socle, { ep: 0.02, graine });
  for (const s of [-1, 1]) {
    const aile = courbe(([[0.0, -0.16], [0.26, -0.36], [0.58, -0.22], [0.66, 0.1], [0.5, 0.02], [0.42, 0.18], [0.3, 0.08], [0.18, 0.24], [0.0, 0.14]] as const).map(([u, v]) => ({ x: x + s * u * t, y: y + v * t })), 4);
    remplir(ctx, aile, s < 0 ? eclaircir(bronze, 0.2) : bronze);
    for (const [u, v, a, b] of [[0.2, -0.2, 0.3, 0.06], [0.36, -0.22, 0.44, 0.1], [0.48, -0.18, 0.56, 0.04]] as const) filet(ctx, [{ x: x + s * u * t, y: y + v * t }, { x: x + s * a * t, y: y + b * t }], alpha(PALETTE.encre, 0.55), 0.009);
    filet(ctx, aile, PALETTE.encre, 0.015, true);
  }
  const corps = ovale(x, y + t * 0.05, t * 0.12, t * 0.32, graine, 0.02, 0, 24);
  remplir(ctx, corps, eclaircir(bronze, 0.12));
  bomber(ctx, corps, 0.5);
  filet(ctx, corps, PALETTE.encre, 0.015, true);
  boule(ctx, x, y - t * 0.29, t * 0.11, eclaircir(bronze, 0.4), graine);
}

/** Coffret ouvert, doublé de velours, plein de bijoux et de pièces ; le couvercle est rabattu derrière. */
export function coffretOuvert(ctx: Ctx, x: number, y: number, l: number, h: number, bois: string, tissu: string, or: string, pierres: readonly string[], graine: number): void {
  const dos = rectangle(x, y - h * 0.34, l, h * 0.32);
  ombreContact(ctx, rectangle(x, y, l, h), 0.05, 0.55);
  remplir(ctx, dos, bois);
  biseau(ctx, dos, 0.016, 1);
  dorure(ctx, rectangle(x, y - h * 0.34, l - 0.035, h * 0.32 - 0.035), or, 0.011, true);
  contourEncre(ctx, dos, { ep: 0.02, graine });
  const caisse = rectangle(x, y + h * 0.16, l, h * 0.68);
  metal(ctx, caisse, or, graine, { ep: 0.022 });
  const fond = rectangle(x, y + h * 0.16, l - 0.045, h * 0.68 - 0.045);
  velours(ctx, fond, tissu, graine);
  ombreInterne(ctx, fond, 0.03, 0.55);
  filet(ctx, fond, PALETTE.encre, 0.012, true);
  const [a, b] = [l * 0.36, h * 0.2];
  for (let i = 0; i < 9; i++) piece(ctx, x + (hacher(graine, i, 1) - 0.5) * 2 * a, y + h * 0.16 + (hacher(graine, i, 2) - 0.5) * 2 * b, 0.021, or, graine + i);
  perles(ctx, courbe([{ x: x - a, y: y + h * 0.02 }, { x: x - a * 0.4, y: y + h * 0.3 }, { x: x + a * 0.3, y: y + h * 0.1 }, { x: x + a, y: y + h * 0.34 }], 6), 0.025, 0.0115, '#f6eddc');
  pierres.forEach((c, i) => gemme(ctx, x + (i - (pierres.length - 1) / 2) * (l * 0.62) / Math.max(1, pierres.length - 1), y + h * (i & 1 ? 0.24 : 0.1), 0.023, c, or));
}

/** Coffret fermé à ferrures, posé de face. */
export function coffret(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, or: string, graine: number): void {
  const forme = rectangleArrondi(x, y, l, h, 0.015);
  ombreContact(ctx, forme, 0.05, 0.55);
  latte(ctx, x, y, l, h, teinte, { graine, usure: 0, ep: 0.022 });
  cylindre(ctx, forme, 0.4);
  dorure(ctx, rectangle(x, y, l - 0.03, h - 0.03), or, 0.013, true);
  for (const s of [-1, 1]) dorure(ctx, [{ x: x + s * l * 0.27, y: y - h / 2 }, { x: x + s * l * 0.27, y: y + h / 2 }], or, 0.02);
  etoile(ctx, x, y - h * 0.05, h * 0.2, 8, 0.45, or, assombrir(or, 0.4));
  boule(ctx, x, y + h / 2 - 0.008, 0.019, or, graine);
}

/** Couronne posée sur son coussin à glands : on voit le cercle, ses fleurons et la calotte de velours. */
export function couronneSurCoussin(ctx: Ctx, x: number, y: number, t: number, tissu: string, or: string, pierres: readonly string[], graine: number): void {
  const coin = t / 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) gland(ctx, x + sx * coin * 0.9, y + sy * coin * 0.9, t * 0.13, Math.atan2(sy, sx), or);
  const carre = onduler(rectangleArrondi(x, y, t, t, t * 0.1), 0.005, graine);
  ombreContact(ctx, carre, 0.05, 0.55);
  velours(ctx, carre, tissu, graine);
  bomber(ctx, carre, 0.5);
  contourEncre(ctx, carre, { ep: 0.022, graine });
  filet(ctx, rectangleArrondi(x, y, t * 0.9, t * 0.9, t * 0.08), or, 0.014, true);
  const r = t * 0.3;
  ombreContact(ctx, rond(x, y, r * 1.1), 0.05, 0.6);
  // Fleurons : boules d'or qui dépassent du cercle.
  for (let i = 0; i < 8; i++) boule(ctx, x + Math.cos(i * 0.7854 + 0.39) * r * 1.12, y + Math.sin(i * 0.7854 + 0.39) * r * 1.12, r * 0.2, eclaircir(or, 0.15), graine + i);
  metal(ctx, rond(x, y, r * 1.08), or, graine, { ep: 0.018 });
  const calotte = rond(x, y, r, 0.72);
  remplir(ctx, calotte, '#b3283f');
  bomber(ctx, calotte, 0.65);
  filet(ctx, calotte, PALETTE.encre, 0.012, true);
  for (const a of [0, Math.PI / 2]) dorure(ctx, [{ x: x - Math.cos(a) * r, y: y - Math.sin(a) * r }, { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }], eclaircir(or, 0.1), 0.022);
  for (let i = 0; i < 4; i++) gemme(ctx, x + Math.cos(i * 1.5708) * r * 0.9, y + Math.sin(i * 1.5708) * r * 0.9, r * 0.14, pierres[i % pierres.length]!);
  boule(ctx, x, y, r * 0.24, eclaircir(or, 0.25), graine);
}

/** Loupe à manche. */
export function loupe(ctx: Ctx, x: number, y: number, r: number, angle: number, or: string, graine: number): void {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const manche = [{ x: x + c * r, y: y + s * r }, { x: x + c * r * 3, y: y + s * r * 3 }];
  filet(ctx, manche, PALETTE.encre, 0.04);
  filet(ctx, manche, '#6d3b26', 0.024);
  const verre = rond(x, y, r);
  ombreContact(ctx, verre, 0.03, 0.4);
  remplir(ctx, verre, '#cfe6e6');
  bomber(ctx, verre, 0.5);
  dorure(ctx, verre, or, 0.02, true);
  boule(ctx, x + c * r * 3, y + s * r * 3, 0.016, or, graine);
}

/** Compas de navigateur ouvert, pointes vers le bas du dessin. */
export function compas(ctx: Ctx, x: number, y: number, l: number, angle: number, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const s of [-1, 1]) {
    const branche = [{ x: 0, y: -l / 2 }, { x: s * l * 0.2, y: l * 0.12 }, { x: s * l * 0.3, y: l / 2 }];
    filet(ctx, branche.map((q) => ({ x: q.x, y: q.y + 0.012 })), alpha(PALETTE.fondOmbre, 0.35), 0.04);
    dorure(ctx, branche, or, 0.021);
  }
  dorure(ctx, courbe([{ x: -l * 0.17, y: l * 0.04 }, { x: 0, y: l * 0.11 }, { x: l * 0.17, y: l * 0.04 }], 5), or, 0.012);
  boule(ctx, 0, -l / 2, 0.028, or, graine);
  ctx.restore();
}

/** Livres empilés un peu de travers, le plus grand dessous. */
export function pileDeLivres(ctx: Ctx, x: number, y: number, l: number, h: number, cuirs: readonly string[], graine: number): void {
  cuirs.forEach((c, i) => {
    const k = 1 - i * 0.15;
    livreFerme(ctx, x + (hacher(graine, i, 71) - 0.5) * 0.03, y - i * 0.012, l * k, h * k, (hacher(graine, i, 72) - 0.5) * 0.5, c, graine + i);
  });
}

/** Lettres pliées, nouées d'un ruban, cachetées de cire. */
export function lettres(ctx: Ctx, x: number, y: number, l: number, n: number, ruban: string, graine: number): void {
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(x + (hacher(graine, i, 73) - 0.5) * l * 0.25, y + (i - (n - 1) / 2) * l * 0.24);
    ctx.rotate((hacher(graine, i, 74) - 0.5) * 0.5);
    const pli = rectangle(0, 0, l, l * 0.62);
    ombreContact(ctx, pli, 0.025, 0.5);
    remplir(ctx, pli, i & 1 ? '#f3e6c2' : '#e8d5a4');
    biseau(ctx, pli, 0.012, 0.6);
    filet(ctx, [{ x: -l / 2, y: -l * 0.31 }, { x: 0, y: l * 0.05 }, { x: l / 2, y: -l * 0.31 }], alpha(PALETTE.encreDouce, 0.7), 0.009);
    contourEncre(ctx, pli, { ep: 0.016, graine });
    if (i === n - 1) for (const q of [[{ x: 0, y: -l * 0.31 }, { x: 0, y: l * 0.31 }], [{ x: -l / 2, y: 0.01 }, { x: l / 2, y: 0.01 }]]) filet(ctx, q, ruban, 0.018);
    boule(ctx, 0, l * 0.03, l * 0.13, '#a92f2c', graine + i);
    ctx.restore();
  }
}

/** Charte à grand sceau pendant, enluminée. */
export function charte(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  feuille(ctx, 0, 0, l, h, 0, graine);
  filet(ctx, rectangle(0, 0, l - 0.035, h - 0.035), or, 0.013, true);
  for (const s of [-1, 1]) filet(ctx, [{ x: s * 0.02, y: h * 0.4 }, { x: s * 0.03, y: h * 0.56 }], '#27549a', 0.02);
  boule(ctx, 0, h * 0.55, 0.045, '#a92f2c', graine);
  etoile(ctx, 0, h * 0.55, 0.024, 6, 0.5, '#e0705a', '#7c1c1c');
  ctx.restore();
}

/** Plateau de métal ovale ; `garnir` dessine ce qu'il porte. */
export function plateauDe(ctx: Ctx, x: number, y: number, rx: number, ry: number, teinte: string, graine: number, garnir?: () => void): void {
  const forme = ovale(x, y, rx, ry, graine, 0.004, 0, 44);
  ombreContact(ctx, forme, 0.035, 0.5);
  metal(ctx, forme, teinte, graine, { ep: 0.02 });
  filet(ctx, ovale(x, y, rx * 0.84, ry * 0.8, graine, 0.004, 0, 40), alpha(PALETTE.encre, 0.55), 0.009, true);
  garnir?.();
}

/** Flacon de verre taillé, bouchon d'or. */
export function flacon(ctx: Ctx, x: number, y: number, r: number, verre: string, or: string, graine: number): void {
  ombreContact(ctx, rond(x, y, r), 0.02, 0.5);
  gemme(ctx, x, y, r, verre);
  boule(ctx, x, y, r * 0.42, or, graine);
}

/** Serviettes roulées, empilées en pyramide. */
export function serviettes(ctx: Ctx, x: number, y: number, l: number, teintes: readonly string[], graine: number, angle = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const W = l * 0.3;
  teintes.forEach((c, i) => {
    const forme = rectangleArrondi(0, (i - (teintes.length - 1) / 2) * W * 0.95, l, W, W * 0.3);
    ombreContact(ctx, forme, 0.02, 0.5);
    remplir(ctx, forme, c);
    cylindre(ctx, forme, 0.6);
    for (const s of [-1, 1]) filet(ctx, [{ x: s * l * 0.36, y: (i - (teintes.length - 1) / 2) * W * 0.95 - W * 0.45 }, { x: s * l * 0.36, y: (i - (teintes.length - 1) / 2) * W * 0.95 + W * 0.45 }], alpha(PALETTE.jour, 0.75), 0.012);
    contourEncre(ctx, forme, { ep: 0.018, graine });
  });
  ctx.restore();
}

/** Coquillage nacré, en éventail. */
export function coquille(ctx: Ctx, x: number, y: number, r: number, teinte: string, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const forme = [{ x: 0, y: r * 0.6 }, ...Array.from({ length: 29 }, (_, i) => {
    const a = Math.PI * (1.02 + (i / 28) * 0.96);
    const k = r * (1 + 0.07 * Math.abs(Math.sin((i / 28) * Math.PI * 6)));
    return { x: Math.cos(a) * k, y: Math.sin(a) * k + r * 0.25 };
  })];
  ombreContact(ctx, forme, 0.02, 0.5);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, 0.55);
  for (let i = 1; i < 6; i++) filet(ctx, [{ x: 0, y: r * 0.55 }, { x: Math.cos(Math.PI * (1 + i / 6)) * r * 0.95, y: Math.sin(Math.PI * (1 + i / 6)) * r * 0.95 + r * 0.25 }], alpha(assombrir(teinte, 0.6), 0.7), 0.008);
  contourEncre(ctx, forme, { ep: 0.015, graine });
  ctx.restore();
}

/** Collier étalé en boucle sur le velours, avec son pendentif. */
export function collier(ctx: Ctx, x: number, y: number, rx: number, ry: number, grain: string, pendentif: string, or: string): void {
  perles(ctx, ovale(x, y, rx, ry, 1, 0, 0, 40), 0.029, 0.013, grain);
  gemme(ctx, x, y + ry + 0.012, 0.03, pendentif, or);
}

/** Bouquet d'herbes, tresse d'ail ou jambon, pendus à la crédence. */
export function provision(ctx: Ctx, x: number, y: number, t: number, genre: 'jambon' | 'ail' | 'herbes', graine: number): void {
  if (genre === 'jambon') {
    const os = [{ x: x + t * 0.3, y }, { x: x + t * 0.72, y: y - t * 0.05 }];
    filet(ctx, os, PALETTE.encre, 0.044);
    filet(ctx, os, '#efe2c4', 0.026);
    const chair = ovale(x - t * 0.08, y, t * 0.46, t * 0.28, graine, 0.06, 0.1, 26);
    ombreContact(ctx, chair, 0.03, 0.5);
    remplir(ctx, chair, '#b5523c');
    bomber(ctx, chair, 0.6);
    remplir(ctx, ovale(x - t * 0.26, y, t * 0.17, t * 0.19, graine, 0.05, 0, 18), '#e79a86');
    contourEncre(ctx, chair, { ep: 0.018, graine });
  } else if (genre === 'ail') {
    for (let i = 0; i < 5; i++) boule(ctx, x + (i - 2) * t * 0.2, y + (i & 1 ? 0.018 : -0.012), t * 0.13, i % 2 ? '#e9dfd2' : '#d9c3c4', graine + i);
  } else fleuron(ctx, x, y, t * 0.42, 9, '#5f8f3c', '#a5342b', graine);
}

/** Paravent plié en accordéon, vu par la tranche. */
export function paravent(ctx: Ctx, x: number, y: number, L: number, W: number, angle: number, teinte: string, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const n = 5;
  const p = (i: number): Vec => ({ x: (i / n - 0.5) * L, y: (i & 1 ? 0.5 : -0.5) * W });
  for (let i = 0; i < n; i++) {
    const [a, b] = [p(i), p(i + 1)];
    const [m, t] = [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, Math.atan2(b.y - a.y, b.x - a.x)];
    const feuilleP = rectangle(m.x, m.y, Math.hypot(b.x - a.x, b.y - a.y), 0.04, t);
    ombreContact(ctx, feuilleP, 0.04, 0.5);
    remplir(ctx, feuilleP, i & 1 ? eclaircir(teinte, 0.2) : teinte);
    dorure(ctx, [a, b], or, 0.011);
    contourEncre(ctx, feuilleP, { ep: 0.018, graine: graine + i });
  }
  for (let i = 0; i <= n; i++) boule(ctx, p(i).x, p(i).y, 0.022, or, graine);
  ctx.restore();
}

/** Plaid jeté, à franges et rayures. */
export function plaid(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, teinte: string, clair: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const s of [-1, 1]) for (const [c, ep] of [[PALETTE.encre, 0.02], [clair, 0.01]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i <= Math.round(l / 0.03); i++) {
      const u = -l / 2 + (i / Math.round(l / 0.03)) * l;
      ctx.moveTo(u, (s * h) / 2 - s * 0.01);
      ctx.lineTo(u, (s * h) / 2 + s * 0.03);
    }
    ctx.stroke();
  }
  etoffe(ctx, onduler(rectangle(0, 0, l, h), 0.008, graine), { graine, teinte, plis: 0.8, usure: 0, epaisseur: 0.025 }, () => {
    for (const v of [-0.36, -0.28, 0.28, 0.36]) filet(ctx, [{ x: -l, y: v * h }, { x: l, y: v * h }], clair, 0.022);
  });
  ctx.restore();
}

/** Longue-vue de laiton en trois tubes. */
export function longueVue(ctx: Ctx, x: number, y: number, l: number, angle: number, or: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const [u, w, L, c] of [[-0.32, 0.038, 0.34, or], [0, 0.052, 0.34, '#7a3f2a'], [0.32, 0.066, 0.36, or]] as const) {
    const tube = rectangleArrondi(u * l, 0, L * l, w, 0.008);
    ombreContact(ctx, tube, 0.025, 0.5);
    metal(ctx, tube, c, graine, { ep: 0.016 });
    filet(ctx, [{ x: (u + L / 2) * l - 0.014, y: -w / 2 }, { x: (u + L / 2) * l - 0.014, y: w / 2 }], PALETTE.encre, 0.008);
  }
  ctx.restore();
}

/** Mappemonde dans son cercle gradué. */
export function mappemonde(ctx: Ctx, x: number, y: number, r: number, or: string, graine: number): void {
  const cercle = ovale(x, y, r, r, graine, 0.005, 0, 48);
  ombreContact(ctx, cercle, 0.05, 0.55);
  metal(ctx, cercle, or, graine);
  ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
  ctx.lineWidth = 0.007;
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * 6.283;
    ctx.moveTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
    ctx.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88);
  }
  ctx.stroke();
  const globe = ovale(x, y, r * 0.8, r * 0.8, graine, 0.005, 0, 44);
  remplir(ctx, globe, '#3f83ad');
  ctx.save();
  tracer(ctx, globe);
  ctx.clip();
  for (const [u, v, a, b, t] of [[-0.3, -0.25, 0.32, 0.22, 0.4], [0.32, 0.12, 0.26, 0.36, 0.2], [-0.2, 0.45, 0.22, 0.15, -0.3], [0.35, -0.55, 0.22, 0.1, 0.1]] as const) {
    const terre = contourDentele(ovale(x + u * r, y + v * r, a * r, b * r, graine, 0.2, t, 24), r * 0.08, graine, r * 0.12);
    remplir(ctx, terre, '#c9a75c');
    filet(ctx, terre, alpha(PALETTE.encre, 0.75), 0.008, true);
  }
  for (const k of [-0.5, 0, 0.5]) {
    filet(ctx, courbe([{ x: x - r, y: y + k * r }, { x, y: y + k * r * 1.25 }, { x: x + r, y: y + k * r }], 8), alpha(PALETTE.jour, 0.45), 0.006);
    filet(ctx, courbe([{ x: x + k * r * 0.6, y: y - r }, { x: x + k * r * 1.3, y }, { x: x + k * r * 0.6, y: y + r }], 8), alpha(PALETTE.jour, 0.45), 0.006);
  }
  ctx.restore();
  bomber(ctx, globe, 0.8);
  filet(ctx, globe, PALETTE.encre, 0.014, true);
  dorure(ctx, [{ x, y: y - r }, { x: x + r * 0.05, y }, { x, y: y + r }], or, 0.014);
}

/** Carte peinte : côte, fleuve, montagnes, rose des vents ; maintenue par des poids d'or. */
export function carte(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, graine: number, or: string, royale: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const papier = contourDentele(rectangle(0, 0, l, h), 0.008, graine, 0.07);
  ombreContact(ctx, papier, 0.03, 0.5);
  remplir(ctx, papier, '#ecd9a8');
  ctx.save();
  tracer(ctx, papier);
  ctx.clip();
  const cote: Vec[] = courbe([[-0.5, 0.12], [-0.3, 0.2], [-0.12, 0.08], [0.04, 0.24], [0.2, 0.18], [0.32, 0.34], [0.5, 0.28]].map(([u, v]) => ({ x: u! * l, y: v! * h })), 6);
  remplir(ctx, [...cote, { x: l, y: h }, { x: -l, y: h }], '#8fbcc4');
  filet(ctx, cote, PALETTE.encreDouce, 0.011);
  filet(ctx, courbe([{ x: -0.1 * l, y: -h * 0.5 }, { x: -0.02 * l, y: -h * 0.2 }, { x: -0.1 * l, y: 0 }, { x: 0.0, y: h * 0.2 }], 6), '#5f98a8', 0.014);
  ctx.strokeStyle = alpha(PALETTE.encre, 0.75);
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  for (const [u, v] of [[-0.34, -0.25], [-0.28, -0.2], [-0.38, -0.13], [-0.24, -0.29], [0.3, -0.3], [0.36, -0.24]] as const) {
    ctx.moveTo(u * l - 0.024, v * h + 0.02);
    ctx.lineTo(u * l, v * h - 0.022);
    ctx.lineTo(u * l + 0.024, v * h + 0.02);
  }
  ctx.stroke();
  for (const [u, v] of [[0.12, -0.12], [0.24, 0.04], [-0.2, 0.05]] as const) {
    remplir(ctx, rectangle(u * l, v * h, 0.026, 0.026), '#a5342b');
    filet(ctx, rectangle(u * l, v * h, 0.026, 0.026), PALETTE.encre, 0.007, true);
  }
  filet(ctx, [{ x: 0.12 * l, y: -0.12 * h }, { x: 0.18 * l, y: -0.02 * h }, { x: 0.24 * l, y: 0.04 * h }], '#a5342b', 0.008);
  etoile(ctx, -l * 0.36, h * 0.34, 0.052, 8, 0.4, '#a5342b', '#5a2a22');
  ctx.restore();
  biseau(ctx, papier, 0.018, 0.5);
  contourEncre(ctx, papier, { ep: 0.015, graine });
  for (const s of [-1, 1]) for (const t of [-1, 1]) boule(ctx, s * (l / 2 - 0.022), t * (h / 2 - 0.022), 0.02, or, graine);
  if (royale) couronneRoyale(ctx, 0.12 * l, -0.33 * h, 0.05, or, '#bf2440');
  ctx.restore();
}

export function sceptre(ctx: Ctx, x: number, y: number, l: number, angle: number, or: string, pierre: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const tige = rectangleArrondi(0, 0, l, 0.03, 0.012);
  ombreContact(ctx, tige, 0.03, 0.5);
  metal(ctx, tige, or, graine, { ep: 0.018 });
  for (const u of [-0.38, -0.1, 0.18]) boule(ctx, u * l, 0, 0.022, eclaircir(or, 0.2), graine);
  gemme(ctx, l / 2 + 0.01, 0, 0.034, pierre, or);
  ctx.restore();
}
