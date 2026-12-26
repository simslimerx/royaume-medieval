import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { dorure, metal } from './ornements';
import { type Ctx, type Plan, boule, filet, latte, leLong, objetMeuble, onduler, patine, plateau, rivet } from './outils';

/** La forge du joueur : l'enclume sur son billot, et le grand soufflet, tuyère vers l'avant (y positif). */

const FER = '#74727d';
const v = (pts: readonly (readonly [number, number])[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
const rond = (x: number, y: number, r: number, n = 40): Vec[] => ovale(x, y, r, r, 1, 0.004, 0, n);
/** Moitié droite, de l'arrière vers l'avant ; la gauche s'en déduit. */
const symetrique = (pts: readonly (readonly [number, number])[], n = 6): Vec[] => {
  const d = courbe(v(pts), n);
  return [...d, ...d.map((q) => ({ x: -q.x, y: q.y })).reverse()];
};

/** Marteau de forgeron : panne d'un côté, table de l'autre, tête à l'origine. */
function marteau(ctx: Ctx, x: number, y: number, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  latte(ctx, 0.115, 0, 0.25, 0.03, '#c08a50', { graine, usure: 0.1, ep: 0.014, arrondi: 0.012 });
  const tete = v([[-0.032, -0.062], [-0.018, -0.082], [0.018, -0.082], [0.032, -0.062], [0.032, 0.05], [0.026, 0.066], [-0.026, 0.066], [-0.032, 0.05]]);
  ombreContact(ctx, tete, 0.03, 0.6);
  metal(ctx, tete, '#4f4d58', graine, { ep: 0.018, relief: 0.012 });
  filet(ctx, v([[-0.03, 0.044], [0.03, 0.044]]), alpha(PALETTE.jour, 0.45), 0.008);
  rivet(ctx, 0, -0.005, 0.009, '#c08a50');
  ctx.restore();
}

export function enclume(p: Plan) {
  const { h, modele, graine } = p;
  const R = h / 2 - 0.006;
  const billot = onduler(rond(0, 0, R, 52), 0.006, graine);
  // Une corne ronde et un talon carré, ou deux cornes : la table au milieu.
  const table = 0.135;
  const corps = modele
    ? [...courbe(v([[-table, -0.072], [-0.21, -0.055], [-0.288, 0], [-0.21, 0.055], [-table, 0.072]]), 6), ...courbe(v([[table, 0.072], [0.21, 0.055], [0.288, 0], [0.21, -0.055], [table, -0.072]]), 6)].reverse()
    : [...courbe(v([[-table, -0.072], [-0.21, -0.058], [-0.288, 0], [-0.21, 0.058], [-table, 0.072]]), 6), ...v([[0.24, 0.072], [0.25, 0.062], [0.25, -0.062], [0.24, -0.072]])].reverse();
  return [objetMeuble(p, billot, (ctx) => {
    remplir(ctx, billot, p.nuance('#7a5133', 1));
    contourEncre(ctx, billot, { ep: 0.028, graine });
    const aubier = onduler(rond(0, 0, R * 0.9, 48), 0.005, graine + 1);
    remplir(ctx, aubier, p.nuance('#cf9f63', 2));
    for (let i = 1; i < 6; i++) filet(ctx, onduler(rond(0.008, -0.006, R * 0.9 * (i / 6), 34), 0.004, graine + i), alpha('#7a4c28', 0.5), 0.008, true);
    for (let i = 0; i < 4; i++) {
      const a = 0.9 + i * 1.5 + hacher(graine, i) * 0.4;
      filet(ctx, v([[Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55], [Math.cos(a + 0.05) * R * 0.88, Math.sin(a + 0.05) * R * 0.88]]), alpha(PALETTE.encre, 0.6), 0.01);
    }
    filet(ctx, aubier, PALETTE.encre, 0.012, true);
    if (modele) {
      dorure(ctx, rond(0, 0, R * 0.95, 52), FER, 0.018, true);
      for (let i = 0; i < 6; i++) rivet(ctx, Math.cos(i * 1.047 + 0.5) * R * 0.95, Math.sin(i * 1.047 + 0.5) * R * 0.95, 0.008, FER);
    }
    // Pied évasé, tenu par deux crampons.
    const pied = rectangleArrondi(0, 0, 0.19, 0.19, 0.03);
    ombreContact(ctx, pied, 0.05, 0.6);
    metal(ctx, pied, assombrir(FER, 0.25), graine + 2, { ep: 0.02 });
    for (const s of [-1, 1]) rivet(ctx, s * 0.068, 0.082, 0.01, FER);
    ombreContact(ctx, corps, 0.06, 0.65);
    metal(ctx, corps, p.nuance(FER, 3, 0.04), graine, { ep: 0.026, relief: 0.018 });
    // Cornes arrondies.
    ctx.save();
    tracer(ctx, corps);
    ctx.clip();
    for (const s of modele ? [-1, 1] : [-1]) {
      filet(ctx, v([[s * (table + 0.005), -0.02], [s * 0.25, -0.008]]), alpha('#ffffff', 0.5), 0.02);
      filet(ctx, v([[s * table, 0.05], [s * 0.255, 0.014]]), alpha(PALETTE.fondOmbre, 0.35), 0.024);
      filet(ctx, v([[s * table, -0.1], [s * table, 0.1]]), PALETTE.encre, 0.013);
    }
    ctx.restore();
    // Table d'acier, usée claire ; un trou carré, un rond.
    const x1 = modele ? table : 0.232;
    const dessus = rectangleArrondi((x1 - table + 0.012) / 2, 0, x1 + table - 0.03, 0.11, 0.01);
    remplir(ctx, dessus, '#aeb3bd');
    biseau(ctx, dessus, 0.012, 0.9);
    for (let i = 0; i < 9; i++) {
      const [x, y] = [-table + 0.04 + hacher(graine, i, 1) * (x1 + table - 0.09), (hacher(graine, i, 2) - 0.5) * 0.08];
      filet(ctx, v([[x, y], [x + 0.025, y + 0.006]]), alpha(i % 2 ? '#ffffff' : '#4a4954', 0.45), 0.006);
    }
    filet(ctx, dessus, alpha(PALETTE.encre, 0.75), 0.009, true);
    remplir(ctx, rectangle(x1 - 0.03, -0.024, 0.021, 0.021), PALETTE.encre);
    remplir(ctx, rond(x1 - 0.03, 0.026, 0.009, 12), PALETTE.encre);
    marteau(ctx, modele ? -0.035 : -0.01, 0.005, 0.95 + (p.tirage(4) - 0.5) * 0.2, graine);
  })];
}

export function souffletForge(p: Plan) {
  const { l, h, modele, graine } = p;
  const [a, b] = [l / 2, h / 2];
  const emprise = symetrique([[0, -b], [a * 0.6, -b * 0.92], [a - 0.02, -b * 0.55], [a - 0.02, 0], [a * 0.75, b * 0.42], [0.05, b - 0.02], [0, b]]);
  // Goutte de cuir, dont la planche du dessus laisse voir les plis.
  const cuir = symetrique([[0, -0.41], [0.13, -0.395], [0.225, -0.3], [0.235, -0.16], [0.17, 0.06], [0.075, 0.265], [0, 0.275]]);
  const planche = decaler(cuir, -0.07);
  const peau = p.nuance(p.teinte ?? (modele ? '#9c3f33' : '#8a5632'), 1, 0.06);
  const bois = p.nuance('#b98350', 2, 0.07);
  const chene = p.nuance('#7c5232', 3, 0.07);
  const clou = modele ? '#d9a441' : FER;
  return [objetMeuble(p, emprise, (ctx) => {
    // Bâti : deux longerons, deux traverses chevillées.
    for (const y of [-0.3, 0.17]) latte(ctx, 0, y, l - 0.03, 0.075, chene, { graine: graine + y * 10, usure: 0.3, ep: 0.024 });
    for (const s of [-1, 1]) {
      latte(ctx, s * (a - 0.045), -0.065, 0.62, 0.07, eclaircir(chene, 0.08), { angle: Math.PI / 2, graine: graine + s, usure: 0.3, ep: 0.024 });
      for (const y of [-0.3, 0.17]) rivet(ctx, s * (a - 0.045), y, 0.012, '#d0a268');
    }
    // Tuyère de fer, noircie au bout.
    const tuyere = v([[-0.062, 0.25], [0.062, 0.25], [0.034, b - 0.03], [0.036, b - 0.008], [-0.036, b - 0.008], [-0.034, b - 0.03]]);
    ombreContact(ctx, tuyere, 0.05, 0.55);
    metal(ctx, tuyere, FER, graine, { ep: 0.024 });
    ctx.save();
    tracer(ctx, tuyere);
    ctx.clip();
    for (const [y, f] of [[b - 0.02, 0.6], [b - 0.055, 0.35], [b - 0.09, 0.18]] as const) remplir(ctx, rectangle(0, y, 0.2, 0.05), alpha('#241a1e', f));
    ctx.restore();
    filet(ctx, v([[-0.018, b - 0.012], [0.018, b - 0.012]]), PALETTE.encre, 0.016);
    // Deux poignées, à l'arrière.
    for (const s of [-1, 1]) {
      const manche = v([[s * 0.055, -0.36], [s * 0.085, -0.5]]);
      const angle = Math.atan2(manche[1]!.y - manche[0]!.y, manche[1]!.x - manche[0]!.x);
      latte(ctx, s * 0.075, -0.465, 0.21, 0.044, bois, { angle, graine: graine + 5 + s, usure: 0.1, ep: 0.02, arrondi: 0.02 });
      boule(ctx, s * 0.093, -0.563, 0.029, eclaircir(bois, 0.12), graine + s);
    }
    // Plis du cuir.
    ombreContact(ctx, cuir, 0.08, 0.6);
    remplir(ctx, cuir, peau);
    ctx.save();
    tracer(ctx, cuir);
    ctx.clip();
    for (const [d, c, ep] of [[-0.012, alpha(eclaircir(peau, 0.5), 0.6), 0.012], [-0.03, alpha(PALETTE.encre, 0.75), 0.01], [-0.046, alpha(eclaircir(peau, 0.4), 0.5), 0.01]] as const) filet(ctx, decaler(cuir, d), c, ep, true);
    leLong(cuir, 0.075, (x, y, t) => filet(ctx, [{ x, y }, { x: x - Math.sin(t) * 0.075, y: y + Math.cos(t) * 0.075 }], alpha(assombrir(peau, 0.6), 0.65), 0.009));
    ctx.restore();
    contourEncre(ctx, cuir, { ep: 0.03, graine });
    // Planche du dessus, clouée tout autour.
    ombreContact(ctx, planche, 0.03, 0.5);
    remplir(ctx, planche, bois);
    ctx.save();
    tracer(ctx, planche);
    ctx.clip();
    plateau(ctx, 0, -0.07, 0.72, 0.44, 4, bois, { angle: Math.PI / 2, graine: graine + 3, usure: 0.35 });
    ctx.restore();
    biseau(ctx, planche, 0.022, 0.9);
    contourEncre(ctx, planche, { ep: 0.022, graine });
    leLong(decaler(planche, -0.02), 0.07, (x, y) => rivet(ctx, x, y, 0.0085, clou));
    // Soupape : un trou rond sous son clapet de cuir.
    const trou = rond(0, -0.2, 0.062);
    remplir(ctx, trou, '#33232a');
    ombreInterne(ctx, trou, 0.03, 0.6);
    dorure(ctx, trou, clou, 0.013, true);
    const clapet = rectangleArrondi(0.012, -0.185, 0.082, 0.07, 0.014, 0.18);
    ombreContact(ctx, clapet, 0.02, 0.5);
    remplir(ctx, clapet, eclaircir(peau, 0.16));
    bomber(ctx, clapet, 0.35);
    contourEncre(ctx, clapet, { ep: 0.014, graine });
    // Traverse de renfort, et le collier qui serre la tuyère.
    latte(ctx, 0, -0.045, 0.3, 0.05, eclaircir(chene, 0.05), { graine: graine + 9, usure: 0.1, ep: 0.018 });
    for (const s of [-1, 1]) rivet(ctx, s * 0.11, -0.045, 0.011, clou);
    const collier = rectangleArrondi(0, 0.262, 0.165, 0.05, 0.014);
    ombreContact(ctx, collier, 0.03, 0.5);
    metal(ctx, collier, modele ? '#c79a45' : FER, graine + 6, { ep: 0.02 });
    for (const s of [-1, 1]) rivet(ctx, s * 0.058, 0.262, 0.009, clou);
    patine(ctx, cuir, p, 0.05);
  })];
}
