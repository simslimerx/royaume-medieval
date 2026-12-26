import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { metal } from './ornements';
import { type Ctx, type Plan, ferrure, filet, latte, objetMeuble, plateau, rivet } from './outils';

/** Où l'on garde les barres et les pierres fines. `stock` : ce qu'il y a de chaque sorte ; sans lui, `plein` remplit tout également. */

const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));
function partDe(p: Plan, sorte: string, juste: number): number {
  const q = p.stock ? (p.stock[sorte] ?? 0) / juste : (p.plein ?? 1);
  return q <= 0 ? 0 : Math.max(1, Math.min(8, Math.round(q * 8))) / 8;
}

/** Teintes des images de ressources, un peu écartées pour qu'on les distingue de haut. Le fer rouille, le plomb bleuit. */
const METAUX = [['fer', '#6b6770'], ['cuivre', '#cb7440'], ['etain', '#bdb7a6'], ['plomb', '#4f5d7d'], ['bronze', '#b98a35'], ['acier', '#a3b4c9']] as const;

/** Râtelier contre un mur : les barres y sont debout, un peu penchées en arrière ; de haut, on voit leur bout et leur longueur raccourcie. */
export function ratelierBarres(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(modele ? '#7a5234' : '#a27547', 1, 0.08);
  const contour = rectangle(0, 0, l - 0.02, h - 0.02);
  const n = METAUX.length;
  const w = (l - 0.1) / n;
  return [objetMeuble(p, contour, (ctx, env) => {
    remplir(ctx, contour, assombrir(bois, 0.6));
    plateau(ctx, 0, 0.02, l - 0.06, h - 0.08, 3, assombrir(bois, 0.45), { graine: graine + 2, usure: 0.4 });
    ombreInterne(ctx, contour, 0.1, 0.55);
    METAUX.forEach(([id, teinte], i) => {
      const x = -l / 2 + 0.05 + w * (i + 0.5);
      const c = ['cuivre', 'bronze'].includes(id) ? eclatMetal(teinte, env, 0.5) : teinte;
      const nb = Math.round(partDe(p, id, 10) * 8);
      for (let k = 0; k < nb; k++) {
        const devant = k >= 4;
        const bx = x + ((k % 4) - 1.5) * (w - 0.075) * 0.25 + (devant ? 0.012 : 0);
        const by = devant ? 0.045 : -0.035;
        const g = graine + i * 17 + k;
        const [bw, bl] = [0.044, 0.25];
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate((hacher(g, 1) - 0.5) * 0.14);
        const f = rectangleArrondi(0, 0, bw, bl, 0.006);
        ombreContact(ctx, f, 0.03, 0.6);
        remplir(ctx, f, varierDe(c, hacher(g, 2), hacher(g, 3), 0.12));
        ctx.fillStyle = alpha('#ffffff', id === 'plomb' || id === 'fer' ? 0.22 : 0.45);
        ctx.fillRect(-bw * 0.3, -bl * 0.42, bw * 0.24, bl * 0.84);
        if (id === 'fer') remplir(ctx, ovale(0.004, 0.03, 0.014, 0.03, g, 0.2), alpha('#a5532f', 0.75));
        // Le bout, face à nous.
        const bout = rectangle(0, -bl / 2 + 0.02, bw, 0.04);
        remplir(ctx, bout, eclaircir(c, 0.42));
        filet(ctx, bout, alpha(PALETTE.encre, 0.8), 0.009, true);
        contourEncre(ctx, f, { ep: 0.016, graine: g });
        ctx.restore();
      }
    });
    // Cloisons, puis les deux lisses qui retiennent les barres.
    for (let i = 0; i <= n; i++) latte(ctx, -l / 2 + 0.05 + w * i, 0, h - 0.04, 0.036, eclaircir(bois, 0.12), { angle: Math.PI / 2, graine: graine + i, ep: 0.02, usure: 0.3 });
    latte(ctx, 0, -h / 2 + 0.045, l - 0.01, 0.075, bois, { graine: graine + 9, ep: 0.026, usure: 0.4, relief: 1 });
    ombreContact(ctx, rectangle(0, h / 2 - 0.05, l - 0.02, 0.07), 0.04, 0.5);
    latte(ctx, 0, h / 2 - 0.05, l - 0.01, 0.07, eclaircir(bois, 0.08), { graine: graine + 11, ep: 0.026, usure: 0.4, relief: 1 });
    if (modele) for (let i = 0; i <= n; i++) {
      ferrure(ctx, -l / 2 + 0.05 + w * i, h / 2 - 0.05, 0.075, 0.04, { angle: Math.PI / 2, graine: graine + i });
      rivet(ctx, -l / 2 + 0.05 + w * i, -h / 2 + 0.045, 0.011);
    }
    contourEncre(ctx, contour, { ep: 0.034, graine });
  })];
}

const GEMMES = [['diamant', '#d6effa', '#ffffff', 4], ['emeraude', '#1f9a5b', '#a6f5c8', 6], ['lapis_lazuli', '#2549a8', '#8fb0f2', 8], ['diamant_brut', '#a9c4cf', '#eef9fd', 5], ['emeraude_brute', '#2f7a52', '#7fd0a0', 5], ['lapis_brut', '#3c5699', '#8a9fd0', 5]] as const;

/** Cassette ouverte, couvercle rabattu en arrière : chaque sorte a son creux dans le velours. */
export function ecrinGemmes(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance('#7a3f2a', 1, 0.06);
  const velours = p.nuance(p.teinte ?? (modele ? '#2c4a86' : '#9c2b34'), 2, 0.05);
  const contour = rectangleArrondi(0, 0, l - 0.01, h - 0.01, 0.015);
  const [hc, hb] = [h * 0.36, h * 0.62];
  const yc = -h / 2 + hc / 2 + 0.006;
  const yb = h / 2 - hb / 2 - 0.006;
  const cadre = (ctx: Ctx, y: number, H: number, e: number, g: number, or: string): void => {
    const f = rectangleArrondi(0, y, l - 0.012, H, 0.012);
    remplir(ctx, f, bois);
    for (const s of [-1, 1]) {
      latte(ctx, 0, y + s * (H / 2 - e / 2), l - 0.014, e, varierDe(bois, hacher(g, s), 0.5, 0.1), { graine: g + s, ep: 0.01, usure: 0 });
      latte(ctx, s * (l / 2 - e / 2 - 0.007), y, H, e, eclaircir(bois, 0.08), { angle: Math.PI / 2, graine: g + 3 + s, ep: 0.01, usure: 0 });
      // Filet de marqueterie blonde.
      filet(ctx, v([-l / 2 + e, y + s * (H / 2 - e / 2)], [l / 2 - e, y + s * (H / 2 - e / 2)]), '#e3b96a', 0.006);
    }
    const dedans = rectangle(0, y, l - 0.014 - 2 * e, H - 2 * e);
    tissu(ctx, dedans, { graine: g, teinte: velours, plis: 0.4, usure: 0 });
    ombreInterne(ctx, dedans, 0.03, 0.5);
    filet(ctx, dedans, alpha(PALETTE.encre, 0.85), 0.009, true);
    contourEncre(ctx, f, { ep: 0.02, graine: g });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const coin = rectangle(sx * (l / 2 - 0.022), y + sy * (H / 2 - 0.018), 0.034, 0.028);
      metal(ctx, coin, or, g, { ep: 0.008 });
    }
  };
  return [objetMeuble(p, contour, (ctx, env) => {
    const or = eclatMetal('#dba73a', env, 0.5);
    const argent = eclatMetal('#d9e0ea', env, 0.3);
    cadre(ctx, yc, hc, 0.026, graine + 7, or);
    // Losange piqué dans la doublure du couvercle.
    for (const x of [-0.14, 0, 0.14]) {
      filet(ctx, v([x - 0.05, yc], [x, yc - 0.032], [x + 0.05, yc], [x, yc + 0.032]), alpha(eclaircir(velours, 0.45), 0.7), 0.006, true);
      rivet(ctx, x, yc, 0.006, or);
    }
    ombreContact(ctx, rectangle(0, yb, l - 0.012, hb), 0.03, 0.6);
    cadre(ctx, yb, hb, 0.026, graine, or);
    for (const x of [-0.17, 0.17]) metal(ctx, rectangle(x, yb - hb / 2 - 0.004, 0.05, 0.022), or, graine, { ep: 0.007 });
    // Six creux de pierres sur deux rangs, puis l'or et l'argent à droite.
    const gemme = (x: number, y: number, r: number, i: number, g: number): void => {
      const [, c, clair, cotes] = GEMMES[i]!;
      const f = cotes === 8 || cotes === 5 ? ovale(x, y, r, r * 0.86, g, cotes === 5 ? 0.16 : 0.02, g, cotes === 5 ? 7 : 14) : polygoneRegulier(x, y, r, cotes, hacher(g, 5) * 3);
      ombreContact(ctx, f, 0.014, 0.6);
      remplir(ctx, f, c);
      const m = f.length;
      remplir(ctx, [f[Math.floor(m * 0.5)]!, f[Math.floor(m * 0.68)]!, f[Math.floor(m * 0.84)]!, { x, y }], clair);
      remplir(ctx, [f[0]!, f[Math.max(1, Math.floor(m * 0.2))]!, { x, y }], assombrir(c, 0.35));
      contourEncre(ctx, f, { ep: 0.009, graine: g });
      remplir(ctx, ovale(x - r * 0.3, y - r * 0.34, r * 0.2, r * 0.14, 1, 0, -0.6, 8), alpha('#ffffff', cotes === 5 ? 0.45 : 0.95));
    };
    const places = [[-0.215, 0.05], [-0.075, 0.05], [0.055, 0.05], [-0.215, 0.135], [-0.075, 0.135], [0.055, 0.135]] as const;
    GEMMES.forEach(([id], i) => {
      const [x, y0] = places[i]!;
      const y = yb - hb / 2 + y0 + 0.012;
      const creux = rectangleArrondi(x, y, 0.122, 0.074, 0.02);
      remplir(ctx, creux, assombrir(velours, 0.42));
      filet(ctx, creux, alpha(eclaircir(velours, 0.3), 0.6), 0.005, true);
      const nb = Math.ceil(partDe(p, id, 6) * 5);
      for (let k = 0; k < nb; k++) gemme(x + [-0.034, 0.03, 0, -0.012, 0.034][k]!, y + [-0.012, -0.014, 0.014, 0.018, 0.014][k]!, 0.021 + 0.005 * hacher(graine, i, k), i, graine + i * 7 + k);
    });
    const [ox, oy] = [0.188, yb - hb / 2 + 0.105];
    const creux = rectangleArrondi(ox, oy, 0.112, 0.16, 0.02);
    remplir(ctx, creux, assombrir(velours, 0.42));
    filet(ctx, creux, alpha(eclaircir(velours, 0.3), 0.6), 0.005, true);
    for (let k = 0; k < Math.ceil(partDe(p, 'argent', 6) * 3); k++) {
      const f = rectangleArrondi(ox - 0.002, oy + 0.022 + k * 0.021, 0.082, 0.02, 0.004, (k - 1) * 0.08);
      ombreContact(ctx, f, 0.01, 0.6);
      remplir(ctx, f, argent);
      biseau(ctx, f, 0.006, 1);
      contourEncre(ctx, f, { ep: 0.008, graine: k });
    }
    for (let k = 0; k < Math.ceil(partDe(p, 'or', 6) * 5); k++) {
      const f = ovale(ox + [-0.026, 0.024, 0, -0.03, 0.03][k]!, oy + [-0.052, -0.05, -0.03, -0.022, -0.02][k]!, 0.018, 0.015, graine + k, 0.14, k, 11);
      ombreContact(ctx, f, 0.01, 0.6);
      remplir(ctx, f, or);
      bomber(ctx, f, 0.6);
      contourEncre(ctx, f, { ep: 0.008, graine: k });
    }
    // Fermoir.
    metal(ctx, rectangleArrondi(0, h / 2 - 0.022, 0.05, 0.03, 0.006), or, graine, { ep: 0.008 });
  })];
}
