import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, boule, cylindre, filet, onduler } from './outils';

/** Objets de bureau et de marchand, vus du dessus : feuilles, livres, encre et plume, balance, pièces, bourse. */

const PAPIER = '#eedfb6';

/** Lignes d'écriture : petits traits inégaux, une lettrine de couleur. */
function ecriture(ctx: Ctx, x0: number, y0: number, l: number, h: number, graine: number, lettrine = false): void {
  const n = Math.max(2, Math.round(h / 0.026));
  ctx.strokeStyle = alpha(PALETTE.encreDouce, 0.75);
  ctx.lineWidth = 0.007;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const y = y0 + ((i + 0.5) / n) * h;
    let x = x0 + (lettrine && i < 2 ? 0.04 : 0);
    const fin = x0 + l * (i === n - 1 ? 0.55 : 0.92 + 0.08 * hacher(graine, i));
    for (let k = 0; x < fin; k++) {
      const w = 0.012 + 0.03 * hacher(graine, i, k, 1);
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - 0.006 * (hacher(graine, i, k, 2) - 0.2), Math.min(fin, x + w), y);
      x += w + 0.009;
    }
  }
  ctx.stroke();
  if (lettrine) {
    ctx.fillStyle = '#b23a2c';
    ctx.fillRect(x0, y0, 0.03, 0.036);
    ctx.fillStyle = PALETTE.or;
    ctx.fillRect(x0 + 0.009, y0 + 0.01, 0.012, 0.016);
  }
}

export function feuille(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, graine: number, sceau = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const forme = onduler(rectangle(0, 0, l, h), 0.004, graine, 0.04);
  ombreContact(ctx, forme, 0.022, 0.5);
  remplir(ctx, forme, varierDe(PAPIER, hacher(graine), hacher(graine, 1), 0.06));
  biseau(ctx, forme, 0.02, 0.45);
  ecriture(ctx, -l * 0.38, -h * 0.38, l * 0.76, h * (sceau ? 0.56 : 0.72), graine, l > 0.15);
  if (sceau) boule(ctx, l * 0.24, h * 0.32, 0.02, '#a52c2a', graine);
  contourEncre(ctx, forme, { ep: 0.014, graine });
  ctx.restore();
}

/** Parchemin roulé, noué d'un ruban. */
export function parchemin(ctx: Ctx, x: number, y: number, l: number, angle: number, ruban: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const W = 0.052;
  const forme = rectangleArrondi(0, 0, l, W, 0.012);
  ombreContact(ctx, forme, 0.028, 0.5);
  remplir(ctx, forme, varierDe(PAPIER, hacher(graine, 2), hacher(graine, 3), 0.07));
  cylindre(ctx, forme, 0.7);
  contourEncre(ctx, forme, { ep: 0.016, graine });
  for (const s of [-1, 1]) {
    const bout = ovale((s * l) / 2, 0, 0.012, W * 0.46, graine, 0.03, 0, 14);
    remplir(ctx, bout, assombrir(PAPIER, 0.28));
    filet(ctx, bout, PALETTE.encre, 0.01, true);
  }
  ctx.fillStyle = PALETTE.encre;
  ctx.fillRect(-0.018, -W / 2 - 0.004, 0.036, W + 0.008);
  ctx.fillStyle = ruban;
  ctx.fillRect(-0.011, -W / 2 - 0.002, 0.022, W + 0.004);
  ctx.restore();
}

/** Livre ouvert : couverture qui déborde, deux pages bombées, signet. */
export function livreOuvert(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, cuir: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const plat = rectangleArrondi(0, 0, l, h, 0.012);
  ombreContact(ctx, plat, 0.035, 0.55);
  remplir(ctx, plat, cuir);
  biseau(ctx, plat, 0.012, 0.9);
  contourEncre(ctx, plat, { ep: 0.02, graine });
  for (const s of [-1, 1]) {
    const m = l / 2 - 0.016;
    const n = 8;
    const bord = (c: number): Vec[] => Array.from({ length: n + 1 }, (_, i) => ({ x: (s * m * i) / n, y: c * (h / 2 - 0.014) - Math.sin((i / n) * Math.PI) * 0.009 }));
    const page = [...bord(-1), ...bord(1).reverse()];
    remplir(ctx, page, s < 0 ? eclaircir(PAPIER, 0.25) : PAPIER);
    ctx.save();
    tracer(ctx, page);
    ctx.clip();
    // Les pages plongent vers la reliure.
    const g = ctx.createLinearGradient(0, 0, s * m, 0);
    g.addColorStop(0, alpha(PALETTE.fondOmbre, 0.5));
    g.addColorStop(0.2, alpha(PALETTE.fondOmbre, 0.06));
    g.addColorStop(0.55, alpha(PALETTE.jour, 0.4));
    g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.18));
    ctx.fillStyle = g;
    ctx.fillRect(-l, -h, l * 2, h * 2);
    ecriture(ctx, s < 0 ? -m + 0.022 : 0.024, -h * 0.36, m - 0.05, h * 0.7, graine + s, s < 0);
    ctx.restore();
    filet(ctx, page, alpha(PALETTE.encre, 0.85), 0.011, true);
  }
  filet(ctx, [{ x: 0.01, y: -h / 2 }, { x: 0.016, y: h * 0.2 }, { x: 0.006, y: h / 2 + 0.03 }], '#a5342b', 0.013);
  ctx.restore();
}

/** Livre ou registre fermé, posé à plat. */
export function livreFerme(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, cuir: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const f = rectangleArrondi(0, 0, l, h, 0.01);
  ombreContact(ctx, f, 0.03, 0.55);
  remplir(ctx, f, PAPIER);
  const plat = rectangleArrondi(-0.006, -0.006, l - 0.012, h - 0.012, 0.01);
  remplir(ctx, plat, cuir);
  biseau(ctx, plat, 0.014, 0.9);
  filet(ctx, rectangle(-0.002, -0.006, l - 0.055, h - 0.055), PALETTE.or, 0.009, true);
  filet(ctx, [{ x: -l / 2 + 0.018, y: -h / 2 }, { x: -l / 2 + 0.018, y: h / 2 - 0.01 }], alpha(PALETTE.encre, 0.6), 0.009);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) boule(ctx, sx * (l / 2 - 0.022) - 0.004, sy * (h / 2 - 0.022) - 0.004, 0.01, PALETTE.or, graine);
  contourEncre(ctx, f, { ep: 0.018, graine });
  ctx.restore();
}

export function encrier(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.02, 0, 22);
  ombreContact(ctx, forme, 0.025, 0.5);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, 0.65);
  contourEncre(ctx, forme, { ep: 0.017, graine });
  const trou = ovale(x, y, r * 0.52, r * 0.52, graine, 0.02, 0, 18);
  remplir(ctx, trou, '#1c1a33');
  filet(ctx, trou, alpha(PALETTE.encre, 0.9), 0.009, true);
  ctx.fillStyle = alpha('#b9c4ea', 0.8);
  ctx.beginPath();
  ctx.arc(x - r * 0.16, y - r * 0.16, r * 0.1, 0, 7);
  ctx.fill();
}

/** Plume d'oie : bec au point (x, y), barbes dans la direction `angle`. */
export function plume(ctx: Ctx, x: number, y: number, l: number, angle: number, teinte: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const tige = courbe([{ x: 0, y: 0 }, { x: l * 0.35, y: -l * 0.03 }, { x: l * 0.7, y: -l * 0.02 }, { x: l, y: l * 0.07 }], 6);
  const barbe = (s: number, w: number): Vec[] => tige.slice(5).map((q, i, t) => {
    const u = i / (t.length - 1);
    return { x: q.x - l * 0.03, y: q.y + s * w * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7 };
  });
  const forme = [...barbe(-1, l * 0.075), ...barbe(1, l * 0.115).reverse()];
  ombreContact(ctx, forme, 0.02, 0.4);
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (let i = 0; i < 12; i++) {
    const u = l * (0.28 + i * 0.062);
    filet(ctx, [{ x: u, y: 0 }, { x: u + l * 0.09, y: l * 0.13 }], alpha(assombrir(teinte, 0.55), 0.5), 0.006);
    filet(ctx, [{ x: u, y: 0 }, { x: u + l * 0.08, y: -l * 0.1 }], alpha(assombrir(teinte, 0.55), 0.35), 0.006);
  }
  ctx.restore();
  filet(ctx, forme, PALETTE.encre, 0.012, true);
  filet(ctx, tige, PALETTE.encre, 0.014);
  filet(ctx, tige.slice(1), eclaircir(teinte, 0.6), 0.006);
  ctx.restore();
}

/** Balance à deux plateaux : fléau en travers, pied au milieu, poids d'un côté et marchandise de l'autre. */
export function balance(ctx: Ctx, x: number, y: number, l: number, angle: number, laiton: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const socle = rectangleArrondi(0, 0, l * 0.3, l * 0.3, 0.02);
  ombreContact(ctx, socle, 0.03, 0.5);
  remplir(ctx, socle, '#5d3326');
  biseau(ctx, socle, 0.018, 1);
  contourEncre(ctx, socle, { ep: 0.018, graine });
  const r = l * 0.2;
  for (const s of [-1, 1]) {
    const c = { x: s * (l / 2 - r), y: 0 };
    const plateau = ovale(c.x, c.y, r, r, graine, 0.012, 0, 28);
    ombreContact(ctx, plateau, 0.045, 0.55);
    remplir(ctx, plateau, laiton);
    bomber(ctx, plateau, 0.5);
    contourEncre(ctx, plateau, { ep: 0.018, graine });
    const creux = ovale(c.x, c.y, r * 0.8, r * 0.8, graine, 0.01, 0, 26);
    remplir(ctx, creux, assombrir(laiton, 0.18));
    ombreInterne(ctx, creux, r * 0.4, 0.45);
    if (s < 0) for (const [u, v, t] of [[-0.02, -0.02, 0.026], [0.028, 0.012, 0.02], [-0.012, 0.03, 0.015]] as const) boule(ctx, c.x + u, c.y + v, t, '#6a6970', graine);
    else for (let i = 0; i < 9; i++) boule(ctx, c.x + Math.cos(i * 2.4) * r * 0.16 * Math.sqrt(i), c.y + Math.sin(i * 2.4) * r * 0.16 * Math.sqrt(i), 0.012, ['#c4552b', '#d9912f', '#8f3b2a'][i % 3]!, graine + i);
    // Trois chaînettes vers le bout du fléau.
    for (let k = 0; k < 3; k++) {
      const a = k * 2.09 + 0.5;
      filet(ctx, [{ x: c.x + Math.cos(a) * r * 0.9, y: Math.sin(a) * r * 0.9 }, c], alpha(PALETTE.encre, 0.8), 0.009);
    }
  }
  const fleau = [{ x: -l / 2 + r, y: 0 }, { x: 0, y: 0 }, { x: l / 2 - r, y: 0 }];
  filet(ctx, fleau, PALETTE.encre, 0.034);
  filet(ctx, fleau, eclaircir(laiton, 0.2), 0.017);
  boule(ctx, 0, 0, 0.026, laiton, graine);
  ctx.restore();
}

export function piece(ctx: Ctx, x: number, y: number, r: number, metal: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.03, 0, 16);
  ombreContact(ctx, forme, 0.009, 0.55);
  remplir(ctx, forme, metal);
  filet(ctx, forme, PALETTE.encre, 0.01, true);
  filet(ctx, ovale(x, y, r * 0.58, r * 0.58, graine, 0.03, 0, 12), alpha(assombrir(metal, 0.5), 0.8), 0.006, true);
  filet(ctx, ovale(x, y, r * 0.78, r * 0.78, graine, 0.02, 0, 16).slice(8, 13), alpha('#fffbe0', 0.9), 0.007);
}

/** Pièces éparpillées dans un ovale. */
export function pieces(ctx: Ctx, x: number, y: number, rx: number, ry: number, n: number, graine: number): void {
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 1) * 6.283;
    const d = Math.sqrt((i + 0.4) / n);
    piece(ctx, x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, 0.0195, hacher(graine, i, 2) < 0.7 ? '#e8b93f' : '#cfccc2', graine + i);
  }
}

/** Bourse de cuir couchée : panse ronde, col serré par un cordon, collerette froncée au-dessus. */
export function bourse(ctx: Ctx, x: number, y: number, r: number, angle: number, cuir: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const n = 7;
  const evase = Array.from({ length: n * 2 + 1 }, (_, i) => {
    const u = (i / (n * 2)) * 2 - 1;
    return { x: u * r * 0.62, y: -r * (1.28 - 0.16 * u * u + (i % 2 ? 0.1 : 0)) };
  });
  const col = [{ x: -r * 0.24, y: -r * 0.68 }, ...evase, { x: r * 0.24, y: -r * 0.68 }];
  ombreContact(ctx, col, 0.03, 0.5);
  remplir(ctx, col, eclaircir(cuir, 0.2));
  for (let i = 1; i < n * 2; i += 2) filet(ctx, [{ x: evase[i]!.x * 0.4, y: -r * 0.72 }, { x: evase[i]!.x, y: evase[i]!.y + r * 0.08 }], alpha(assombrir(cuir, 0.6), 0.7), 0.01);
  contourEncre(ctx, col, { ep: 0.018, graine });
  // Panse alourdie par les pièces : plus large en bas.
  const panse = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    const bas = 0.5 + 0.5 * Math.sin(a);
    return { x: Math.cos(a) * r * (0.7 + 0.28 * bas), y: Math.sin(a) * r * 0.86 };
  });
  ombreContact(ctx, panse, 0.045, 0.55);
  remplir(ctx, panse, cuir);
  for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) filet(ctx, courbe([{ x: u * r * 0.45, y: -r * 0.76 }, { x: u * r * 1.0, y: -r * 0.42 }, { x: u * r * 1.25, y: -r * (0.1 - Math.abs(u) * 0.3) }], 5), alpha(assombrir(cuir, 0.6), 0.65), 0.011);
  bomber(ctx, panse, 0.62);
  contourEncre(ctx, panse, { ep: 0.022, graine });
  const lien = [{ x: -r * 0.3, y: -r * 0.74 }, { x: 0, y: -r * 0.7 }, { x: r * 0.3, y: -r * 0.74 }];
  const bout = courbe([{ x: r * 0.28, y: -r * 0.73 }, { x: r * 0.6, y: -r * 0.6 }, { x: r * 0.8, y: -r * 0.8 }, { x: r * 1.02, y: -r * 0.62 }], 6);
  for (const [c, ep] of [[PALETTE.encre, 0.034], [PALETTE.or, 0.019]] as const) filet(ctx, lien, c, ep);
  for (const [c, ep] of [[PALETTE.encre, 0.022], [PALETTE.or, 0.011]] as const) filet(ctx, bout, c, ep);
  ctx.restore();
}
