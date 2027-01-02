import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { paille, tissu } from '../textures';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { boiseries, borderFini, decorTraverse, metalBati, metalDe } from './finir';
import { provision } from './objets';
import { dorure, metal, rinceau } from './ornements';
import { type Ctx, type Plan, boule, couture, cylindre, etoffe, ferrure, filet, latte, objetMeuble, onduler, combien, patine, plateau, rivet } from './outils';
import { FER, cercle, couronne, douelles } from './tonnellerie';
import { carotte } from './vannerie';
import { bouteille, miche, pain, panier, pot, tasDeFruits } from './vaisselle';

/** Réserves : où la maison garde ses ressources. Ce qu'on y range se voit toujours, car c'est à cela que sert le meuble. */

const TOILE = '#cdb488';

/** Grains en vrac : petits ovales orientés, en trois teintes. */
export function grain(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number): void {
  remplir(ctx, forme, assombrir(teinte, 0.35));
  const xs = forme.map((q) => q.x);
  const ys = forme.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const n = Math.min(900, Math.round((x1 - x0) * (y1 - y0) * 4200));
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (const [k, c] of [assombrir(teinte, 0.18), teinte, eclaircir(teinte, 0.4)].entries()) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let i = k; i < n; i += 3) {
      const [x, y] = [x0 + hacher(graine, i, 1) * (x1 - x0), y0 + hacher(graine, i, 2) * (y1 - y0)];
      ctx.moveTo(x, y);
      ctx.ellipse(x, y, 0.013, 0.0065, hacher(graine, i, 3) * 3.14, 0, 7);
    }
    ctx.fill();
  }
  ctx.restore();
}

/** Sac de toile : ventru, noué par une corde, ou ouvert, bord roulé sur ce qu'il contient. */
export function sac(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, dedans?: string, plein = 1): void {
  if (plein <= 0) return sacVide(ctx, x, y, r, teinte, graine);
  if (plein < 1) {
    // Entamé : ouvert, affaissé, le grain au fond.
    dedans ??= '#ddae4f';
    r *= 0.86 + 0.14 * plein;
  }
  const forme = onduler(ovale(x, y, r, r * 0.9, graine, 0.07, 0, 30), r * 0.05, graine, 0.07);
  ombreContact(ctx, forme, 0.05, 0.55);
  tissu(ctx, forme, { graine, teinte, plis: 0.5, usure: 0.4 });
  bomber(ctx, forme, 0.55);
  contourEncre(ctx, forme, { ep: 0.026, graine });
  if (dedans) {
    const bord = onduler(ovale(x, y, r * 0.72, r * 0.62, graine + 1, 0.05, 0, 26), r * 0.04, graine, 0.06);
    ombreContact(ctx, bord, 0.02, 0.45);
    remplir(ctx, bord, eclaircir(teinte, 0.25));
    contourEncre(ctx, bord, { ep: 0.018, graine });
    const creux = ovale(x, y, r * 0.56, r * 0.47, graine + 2, 0.05, 0, 24);
    if (plein < 1) {
      const k = 0.5 + 0.42 * plein;
      remplir(ctx, creux, assombrir(teinte, 0.6));
      grain(ctx, ovale(x, y + r * 0.03, r * 0.56 * k, r * 0.47 * k, graine + 2, 0.06, 0, 22), dedans, graine);
    } else grain(ctx, creux, dedans, graine);
    ombreInterne(ctx, creux, plein < 1 ? 0.035 + 0.05 * (1 - plein) : 0.035, 0.45);
    contourEncre(ctx, creux, { ep: 0.014, graine });
    return;
  }
  // Plis froncés vers le nœud, collerette au-dessus.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + graine;
    filet(ctx, [{ x: x + Math.cos(a) * r * 0.28, y: y + Math.sin(a) * r * 0.25 }, { x: x + Math.cos(a + 0.1) * r * (0.6 + 0.2 * hacher(graine, i)), y: y + Math.sin(a + 0.1) * r * 0.62 }], alpha(assombrir(teinte, 0.6), 0.6), 0.011);
  }
  const col = Array.from({ length: 18 }, (_, i) => ({ x: x + Math.cos((i / 18) * 6.283) * r * (i & 1 ? 0.36 : 0.27), y: y + Math.sin((i / 18) * 6.283) * r * (i & 1 ? 0.33 : 0.25) }));
  remplir(ctx, col, eclaircir(teinte, 0.2));
  filet(ctx, col, PALETTE.encre, 0.014, true);
  for (const [c, ep] of [[PALETTE.encre, 0.03], ['#8a6237', 0.016]] as const) filet(ctx, ovale(x, y, r * 0.2, r * 0.18, 1, 0, 0, 18), c, ep, true);
}

/** Sac vide, aplati, jeté au sol. */
function sacVide(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const forme = onduler(rectangleArrondi(x, y, r * 1.5, r * 1.15, r * 0.2, (hacher(graine, 61) - 0.5) * 0.9), r * 0.07, graine, 0.06);
  ombreContact(ctx, forme, 0.025, 0.4);
  tissu(ctx, forme, { graine, teinte, plis: 1, usure: 0.6 });
  contourEncre(ctx, forme, { ep: 0.02, graine });
}

/** Part du i-ème contenant quand on en vide `n` l'un après l'autre. */
const part = (p: Plan, n: number, i: number): number => Math.max(0, Math.min(1, (p.plein ?? 1) * n - i));

export function sacsGrain(p: Plan) {
  const { l, h, modele, graine } = p;
  const toile = (k: number): string => p.nuance(TOILE, k, 0.11);
  const contour = ovale(0, 0, l / 2 - 0.03, h / 2 - 0.02, graine, 0.05);
  return [
    objetMeuble(p, contour, (ctx) => {
      const ble = p.nuance('#ddae4f', 5, 0.06);
      if (modele === 0) {
        sac(ctx, -l * 0.22, -h * 0.13, l * 0.24, toile(1), graine, undefined, part(p, 3, 0));
        sac(ctx, l * 0.21, -h * 0.17, l * 0.22, toile(2), graine + 1, undefined, part(p, 3, 1));
        sac(ctx, l * 0.03, h * 0.17, l * 0.255, toile(3), graine + 2, ble, part(p, 3, 2));
      } else if (modele === 1) {
        sac(ctx, l * 0.21, -h * 0.02, l * 0.265, toile(1), graine, ble, part(p, 2, 1));
        sac(ctx, -l * 0.22, 0.01, l * 0.27, toile(2), graine + 1, undefined, part(p, 2, 0));
      } else {
        sac(ctx, -l * 0.24, h * 0.1, l * 0.235, toile(1), graine, ble, part(p, 3, 1));
        sac(ctx, l * 0.02, -h * 0.17, l * 0.23, toile(2), graine + 1, undefined, part(p, 3, 0));
        sac(ctx, l * 0.25, h * 0.12, l * 0.225, toile(3), graine + 2, '#efe6d0', part(p, 3, 2));
      }
      // Grains tombés au pied des sacs, et la pelle à main.
      for (let i = 0; i < combien(p, 9); i++) remplir(ctx, ovale((hacher(graine, i, 7) - 0.5) * l * 0.7, h * (0.38 + 0.07 * hacher(graine, i, 8)), 0.011, 0.006, 1, 0, hacher(graine, i, 9) * 3, 8), ble);
    }),
  ];
}

export function jarre(p: Plan) {
  const { l, h, modele, graine } = p;
  const R = Math.min(l, h) / 2 - 0.012;
  const terre = p.nuance(p.teinte ?? ['#b8663f', '#a9794c', '#c07a4a'][modele]!, 1, 0.1);
  const rond = (k: number): Vec[] => ovale(0, 0, R * k, R * k, graine, 0.012, 0, 46);
  return [
    objetMeuble(p, rond(1), (ctx) => {
      // Anses.
      for (const s of [-1, 1]) {
        const anse = [{ x: s * R * 0.62, y: -R * 0.2 }, { x: s * R * 0.99, y: -R * 0.14 }, { x: s * R * 0.99, y: R * 0.14 }, { x: s * R * 0.62, y: R * 0.2 }];
        filet(ctx, anse, PALETTE.encre, 0.062);
        filet(ctx, anse, assombrir(terre, 0.1), 0.038);
      }
      remplir(ctx, rond(0.92), terre);
      bomber(ctx, rond(0.92), 0.6);
      contourEncre(ctx, rond(0.92), { ep: 0.03, graine });
      for (const k of [0.8, 0.74]) filet(ctx, rond(k), alpha('#f0d9a8', 0.75), 0.013, true);
      const col = rond(0.56);
      ombreContact(ctx, col, 0.04, 0.5);
      remplir(ctx, col, eclaircir(terre, 0.16));
      bomber(ctx, col, 0.4);
      contourEncre(ctx, col, { ep: 0.022, graine });
      const plein = p.plein ?? 1;
      if (plein < 1) {
        // Entamée ou vide : on voit le niveau baisser au fond, et le linge est rabattu.
        const creux = rond(0.42);
        remplir(ctx, creux, assombrir(terre, 0.72));
        if (plein > 0) {
          const k = 0.42 * (0.42 + 0.55 * plein);
          remplir(ctx, rond(k), ['#d9a03a', '#3d8fae', '#4f4a20'][modele]!);
          if (modele === 2) for (let i = 0; i < Math.ceil(plein * 13); i++) {
            const d = R * (k - 0.09) * Math.sqrt(i / 13);
            boule(ctx, Math.cos(i * 2.4) * d, Math.sin(i * 2.4) * d, R * 0.085, i % 3 ? '#7f8f3a' : '#4d3a52', graine + i);
          } else filet(ctx, rond(k * 0.6).slice(3, 24), alpha('#fff4d8', 0.7), 0.011);
        }
        ombreInterne(ctx, creux, 0.05 + 0.05 * (1 - plein), 0.7);
        contourEncre(ctx, creux, { ep: 0.018, graine });
        if (modele === 0) etoffe(ctx, onduler(ovale(-R * 0.5, -R * 0.42, R * 0.38, R * 0.2, graine, 0.1, -0.7, 26), 0.012, graine), { graine, teinte: p.nuance('#e6d7b2', 4, 0.05), plis: 1, usure: 0.2, epaisseur: 0.02, ep: 0.018 });
      } else if (modele === 0) {
        // Linge noué d'une ficelle.
        const linge = Array.from({ length: 34 }, (_, i) => ({ x: Math.cos((i / 34) * 6.283) * R * (i & 1 ? 0.7 : 0.62), y: Math.sin((i / 34) * 6.283) * R * (i & 1 ? 0.7 : 0.62) }));
        etoffe(ctx, linge, { graine, teinte: p.nuance('#e6d7b2', 4, 0.05), plis: 0.4, usure: 0.2, epaisseur: 0.025, ep: 0.02 });
        for (const [c, ep] of [[PALETTE.encre, 0.026], ['#a8593f', 0.014]] as const) filet(ctx, rond(0.48), c, ep, true);
      } else {
        const creux = rond(0.42);
        remplir(ctx, creux, modele === 1 ? '#3d8fae' : '#4f4a20');
        if (modele === 2) for (let i = 0; i < 15; i++) {
          const a = i * 2.4;
          const d = R * 0.33 * Math.sqrt(i / 15);
          boule(ctx, Math.cos(a) * d, Math.sin(a) * d, R * 0.085, i % 3 ? '#7f8f3a' : '#4d3a52', graine + i);
        } else for (const k of [0.16, 0.28]) filet(ctx, rond(k).slice(3, 26), alpha('#e4f8f0', 0.8), 0.011);
        ombreInterne(ctx, creux, 0.05, 0.6);
        contourEncre(ctx, creux, { ep: 0.018, graine });
      }
      patine(ctx, rond(0.92), p, 0.1);
    }),
  ];
}

export function caisse(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.1, 0.08]);
  const [L, H] = [l - 0.02, h - 0.02];
  const contour = rectangle(0, 0, L, H);
  const e = 0.07;
  const usure = p.bati.id === 'brut' ? 0.9 : 0.4;
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const plein = p.plein ?? 1;
      if (modele === 0 && plein === 1) {
        // Fermée : planches clouées, écharpe en travers.
        plateau(ctx, 0, 0, L, H, 5, bois, { graine, usure });
        latte(ctx, 0, 0, L * 1.2, 0.09, moulure, { angle: Math.PI / 4, graine: graine + 3, usure, ep: 0.022 });
      } else {
        const dedans = rectangle(0, 0, L - 2 * e + 0.02, H - 2 * e + 0.02);
        remplir(ctx, dedans, assombrir(bois, 0.7));
        if (plein < 1) plateau(ctx, 0, 0, L - 2 * e + 0.02, H - 2 * e + 0.02, 4, assombrir(bois, 0.42), { graine: graine + 8, usure });
        if (modele < 2) {
          if (plein) paille(ctx, plein < 1 ? onduler(rectangleArrondi(0, 0, (L - 2 * e) * (0.62 + 0.34 * plein), (H - 2 * e) * (0.62 + 0.34 * plein), 0.12), 0.03, graine) : dedans, { graine, teinte: '#d8b45a', desordre: 1 });
          for (const [i, [u, v, a]] of ([[-0.14, -0.13, 0.4], [0.1, -0.16, 0.9], [-0.02, 0.05, 0.2], [0.13, 0.13, 0.6], [-0.15, 0.16, 1.1]] as const).slice(0, combien(p, 7)).entries()) carotte(ctx, u, v, 0.27, a, graine + i);
          for (const [u, v] of ([[0.16, -0.02], [-0.18, 0.02]] as const).slice(0, Math.max(0, combien(p, 7) - 5))) {
            boule(ctx, u, v, 0.062, '#8db04e', graine);
            filet(ctx, ovale(u, v, 0.036, 0.036, graine, 0.2, 0, 14), alpha('#3f6a2c', 0.8), 0.012, true);
          }
        } else if (plein < 1) {
          // Entamée : les pommes une à une, au fond de la caisse.
          for (let i = 0; i < Math.round(plein * 32); i++) {
            const c = (i * 11 + 14) % 36;
            const [x, y] = [((c % 6) + 0.5 + (hacher(graine, i, 71) - 0.5) * 0.7) / 6 - 0.5, (Math.floor(c / 6) + 0.5 + (hacher(graine, i, 72) - 0.5) * 0.7) / 6 - 0.5].map((q, k) => q * ((k ? H : L) - 2 * e - 0.05)) as [number, number];
            boule(ctx, x, y, 0.05, ['#c23b2c', '#cf5a30', '#9aa53c', '#c8542f'][i % 4]!, graine + i);
          }
        } else for (const [u, v] of [[-0.14, -0.14], [0.14, -0.13], [-0.13, 0.14], [0.14, 0.14], [0, 0]] as const) tasDeFruits(ctx, u, v, 0.14, ['#c23b2c', '#cf5a30', '#9aa53c', '#c8542f'], graine + u * 10 + v * 30);
        ombreInterne(ctx, dedans, 0.07 + (plein < 1 ? 0.05 * (1 - plein) : 0), 0.5);
      }
      for (const s of [-1, 1]) {
        latte(ctx, 0, s * (H / 2 - e / 2), L, e, moulure, { graine: graine + s, usure, ep: 0.024 });
        latte(ctx, s * (L / 2 - e / 2), 0, H, e, eclaircir(moulure, 0.08), { angle: Math.PI / 2, graine: graine + 4 + s, usure, ep: 0.024 });
      }
      if (p.bati.ornement > 0) for (const s of [-1, 1]) {
        decorTraverse(ctx, p, 0, s * (H / 2 - e / 2), L - 0.18, e * 0.8, fer);
        decorTraverse(ctx, p, s * (L / 2 - e / 2), 0, H - 0.18, e * 0.8, fer, Math.PI / 2);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        ferrure(ctx, sx * (L / 2 - 0.05), sy * (H / 2 - e / 2), 0.1, 0.05, { couleur: fer, graine });
        for (const d of [0.028, 0.075]) rivet(ctx, sx * (L / 2 - d), sy * (H / 2 - e / 2), 0.011, fer);
      }
      patine(ctx, contour, p, 0.12);
      contourEncre(ctx, contour, { ep: 0.034, graine });
    }),
  ];
}

/** Pain entamé : à mi-part, la moitié droite est mangée et la mie se voit. */
function entamer(ctx: Ctx, x: number, y: number, r: number, reste: number, dessin: () => void): void {
  if (reste >= 0.75) return dessin();
  ctx.save();
  tracer(ctx, rectangle(x - r, y, r * 2, r * 3));
  ctx.clip();
  dessin();
  ctx.restore();
  const mie = ovale(x + 0.004, y, r * 0.16, r * 0.86, 1, 0.03, 0, 20);
  remplir(ctx, mie, '#f1dcae');
  filet(ctx, mie, PALETTE.encre, 0.014, true);
}

export function huchePain(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.1, 0.08]);
  const contour = rectangleArrondi(0, 0, l, h - 0.01, 0.02);
  const usure = p.bati.id === 'brut' ? 0.8 : 0.3;
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const fer = metalBati(p, env, 3);
      // Couvercle rabattu contre le mur, puis la cuve et ses miches.
      latte(ctx, 0, -h / 2 + 0.06, l, 0.11, bois, { graine, usure, ep: 0.026 });
      if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, -h / 2 + 0.06, l - 0.1, 0.085, fer);
      const [cy, H] = [0.055, h - 0.125];
      remplir(ctx, rectangle(0, cy, l - 0.02, H), assombrir(bois, 0.55));
      const dedans = rectangle(0, cy, l - 0.13, H - 0.12);
      etoffe(ctx, onduler(rectangle(0, cy, l - 0.1, H - 0.08), 0.01, graine), { graine, teinte: p.nuance('#e9dcbc', 5, 0.04), plis: 0.8, usure: 0, epaisseur: 0.02, ep: 0.016 }, () => filet(ctx, rectangle(0, cy, l - 0.15, H - 0.13), alpha('#a5342b', 0.8), 0.013, true));
      if (modele === 0) {
        for (const [i, u] of [-0.33, -0.11, 0.11, 0.33].entries()) if (part(p, 4, i) > 0) entamer(ctx, u * l, cy + (i & 1 ? 0.025 : -0.02), 0.1, part(p, 4, i), () => miche(ctx, u * l, cy + (i & 1 ? 0.025 : -0.02), 0.1, graine + i));
      } else {
        for (const [i, [u, v, a]] of ([[-0.31, -0.03, 0.3], [-0.25, 0.06, -0.15], [0.02, -0.045, 0.1], [0.05, 0.055, -0.3]] as const).slice(0, combien(p, 6)).entries()) pain(ctx, u * l, cy + v, 0.24, a, graine + i);
        for (const v of [-0.045, 0.06].slice(0, Math.max(0, combien(p, 6) - 4))) miche(ctx, l * 0.32, cy + v, 0.08, graine + 9 + v * 10);
      }
      ombreInterne(ctx, dedans, 0.05, 0.3);
      for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.028), cy, H, 0.056, moulure, { angle: Math.PI / 2, graine: graine + s, usure, ep: 0.022 });
      latte(ctx, 0, h / 2 - 0.035, l, 0.06, moulure, { graine: graine + 5, usure, ep: 0.024 });
      if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, h / 2 - 0.035, l - 0.16, 0.046, fer);
      for (const s of [-1, 1]) ferrure(ctx, s * l * 0.3, -h / 2 + 0.115, 0.06, 0.04, { angle: Math.PI / 2, couleur: fer, graine });
      patine(ctx, contour, p, 0.1);
      contourEncre(ctx, contour, { ep: 0.034, graine });
    }),
  ];
}

export function saloir(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.1, 0.08]);
  const [rx, ry] = [l / 2 - 0.01, h / 2 - 0.01];
  const bord = couronne(rx, ry, 0, graine);
  return [
    objetMeuble(p, bord, (ctx, env) => {
      const fer = p.bati === p.finition ? p.nuance(FER, 2, 0.08) : metalBati(p, env, 2);
      douelles(ctx, rx, ry, 0, 0.05, 26, bois, graine, 1);
      cercle(ctx, rx, ry, 0.012, 0.03, fer, graine);
      douelles(ctx, rx, ry, 0.045, 0.085, 26, moulure, graine, 0.3);
      if (p.bati.ornement >= 2) dorure(ctx, couronne(rx, ry, 0.066, graine), fer, 0.018, true);
      contourEncre(ctx, bord, { ep: 0.032, graine });
      // Lit de gros sel, et les pièces à conserver.
      const sel = couronne(rx, ry, 0.088, graine);
      const plein = p.plein ?? 1;
      if (plein < 1) {
        // Le sel baisse avec les pièces ; vide, il n'en reste qu'une croûte.
        remplir(ctx, sel, assombrir(bois, 0.5));
        const k = 0.55 + 0.42 * plein;
        grain(ctx, onduler(sel.map((q) => ({ x: q.x * k, y: q.y * k })), 0.02, graine), plein ? '#f3efe4' : '#cfc7bb', graine);
      } else grain(ctx, sel, '#f3efe4', graine);
      ombreInterne(ctx, sel, plein < 1 ? 0.07 + 0.05 * (1 - plein) : 0.07, 0.45);
      const pieces = combien(p, 4);
      contourEncre(ctx, sel, { ep: 0.02, graine });
      ctx.save();
      tracer(ctx, sel);
      ctx.clip();
      if (modele === 0) {
        if (pieces > 0) provision(ctx, -l * 0.17, -h * 0.05, 0.27, 'jambon', graine);
        if (pieces > 1) provision(ctx, l * 0.1, h * 0.17, 0.25, 'jambon', graine + 1);
        for (const [u, v] of ([[0.17, -0.16], [0.25, -0.02]] as const).slice(0, Math.max(0, pieces - 2))) lard(ctx, u * l, v * h, 0.17, 0.085, 0.3 + u, graine);
      } else {
        for (const [i, [u, v, a]] of ([[-0.2, -0.14, 0.15], [-0.12, 0.06, -0.1], [0.12, -0.1, 0.2], [0.16, 0.13, -0.15]] as const).slice(0, pieces).entries()) poisson(ctx, u * l, v * h, 0.25, a, i % 2 ? '#8fa3ad' : '#c98a78', graine + i);
      }
      ctx.restore();
      // Demi-couvercle posé de travers.
      const couvercle = ovale(l * 0.31, -h * 0.26, 0.17, 0.115, graine, 0.01, -0.5, 30);
      ombreContact(ctx, couvercle, 0.04, 0.55);
      ctx.save();
      tracer(ctx, couvercle);
      ctx.clip();
      plateau(ctx, l * 0.31, -h * 0.26, 0.4, 0.26, 3, eclaircir(bois, 0.1), { graine, usure: 0.4, angle: -0.5 });
      ctx.restore();
      contourEncre(ctx, couvercle, { ep: 0.024, graine });
      boule(ctx, l * 0.31, -h * 0.26, 0.026, moulure, graine);
    }),
  ];
}

/** Pièce de lard : couenne, gras, maigre. */
function lard(ctx: Ctx, x: number, y: number, l: number, h: number, angle: number, graine: number): void {
  const forme = rectangleArrondi(x, y, l, h, 0.02, angle);
  ombreContact(ctx, forme, 0.02, 0.5);
  remplir(ctx, forme, '#f0d3c2');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const v of [-0.2, 0.18]) filet(ctx, [{ x: -l * 0.45, y: v * h }, { x: 0, y: v * h + 0.006 }, { x: l * 0.45, y: v * h }], '#b8523f', h * 0.2);
  ctx.restore();
  contourEncre(ctx, forme, { ep: 0.018, graine });
}

/** Poisson entier, tête vers x négatif. */
export function poisson(ctx: Ctx, x: number, y: number, l: number, angle: number, teinte: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const queue = [{ x: l * 0.3, y: 0 }, { x: l * 0.5, y: -l * 0.13 }, { x: l * 0.45, y: 0 }, { x: l * 0.5, y: l * 0.13 }];
  const corps = ovale(-l * 0.06, 0, l * 0.42, l * 0.14, graine, 0.02, 0, 26);
  for (const q of [queue, corps]) {
    remplir(ctx, q, teinte);
    filet(ctx, q, PALETTE.encre, 0.016, true);
  }
  bomber(ctx, corps, 0.6);
  for (let i = 0; i < 4; i++) filet(ctx, courbe([{ x: -l * 0.16 + i * l * 0.12, y: -l * 0.08 }, { x: -l * 0.12 + i * l * 0.12, y: 0 }, { x: -l * 0.16 + i * l * 0.12, y: l * 0.08 }], 4), alpha(assombrir(teinte, 0.6), 0.55), 0.008);
  remplir(ctx, ovale(-l * 0.36, -l * 0.03, 0.009, 0.009, 1, 0, 0, 8), PALETTE.encre);
  ctx.restore();
}

/** Outil accroché, manche vers le mur, fer vers la pièce. `t` : longueur. */
function outil(ctx: Ctx, x: number, y0: number, t: number, genre: 'hache' | 'marteau' | 'pelle' | 'houe' | 'faux' | 'scie', bois: string, fer: string, graine: number): void {
  const y1 = y0 + t;
  filet(ctx, [{ x: x + 0.012, y: y0 + 0.012 }, { x: x + 0.012, y: y1 - 0.03 }], alpha(PALETTE.fondOmbre, 0.4), 0.034);
  if (genre !== 'scie') {
    filet(ctx, [{ x, y: y0 }, { x, y: y1 - 0.02 }], PALETTE.encre, 0.036);
    filet(ctx, [{ x, y: y0 }, { x, y: y1 - 0.02 }], bois, 0.022);
  }
  const formes: Record<typeof genre, readonly (readonly [number, number])[]> = {
    hache: [[-0.02, -0.075], [0.03, -0.075], [0.085, -0.1], [0.085, 0.0], [0.03, -0.022], [-0.02, -0.022]],
    marteau: [[-0.06, -0.07], [0.06, -0.07], [0.06, -0.02], [-0.06, -0.02]],
    pelle: [[-0.055, -0.115], [0.055, -0.115], [0.055, -0.03], [0, 0.005], [-0.055, -0.03]],
    houe: [[-0.022, -0.045], [0.022, -0.045], [0.07, -0.005], [-0.07, -0.005]],
    faux: [[0.0, -0.05], [-0.06, -0.06], [-0.14, -0.02], [-0.155, 0.0], [-0.07, -0.028], [0, -0.015]],
    scie: [[-0.05, -0.2], [0.05, -0.2], [0.03, 0], [-0.03, 0]],
  };
  const lame = formes[genre].map(([u, v]) => ({ x: x + u * (genre === 'faux' ? 1.15 : 1.4), y: y1 + v * (genre === 'scie' ? 1.05 : 1.45) }));
  ombreContact(ctx, lame, 0.02, 0.5);
  metal(ctx, lame, fer, graine, { ep: 0.018 });
  if (genre === 'scie') {
    const poignee = rectangleArrondi(x, y0 + 0.03, 0.11, 0.055, 0.02);
    remplir(ctx, poignee, bois);
    contourEncre(ctx, poignee, { ep: 0.018, graine });
  }
}

export function ratelierOutils(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.1, 0.08]);
  const contour = rectangleArrondi(0, 0, l, h - 0.02, 0.015);
  const usure = 0.4;
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const fer = metalBati(p, env, 3);
      // Panneau en pente contre le mur.
      plateau(ctx, 0, 0.01, l, h - 0.03, 3, assombrir(bois, 0.42), { graine, usure });
      ombreInterne(ctx, contour, 0.04, 0.35);
      latte(ctx, 0, -h / 2 + 0.035, l, 0.06, moulure, { graine: graine + 2, usure, ep: 0.024 });
      if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, -h / 2 + 0.035, l - 0.08, 0.05, fer);
      const genres = (modele ? ['pelle', 'scie', 'hache', 'houe', 'marteau', 'faux'] : ['houe', 'faux', 'hache', 'pelle', 'marteau', 'scie']) as readonly ('hache' | 'marteau' | 'pelle' | 'houe' | 'faux' | 'scie')[];
      genres.slice(0, combien(p, 6)).forEach((g, i) => {
        const x = ((i + 0.5) / 6 - 0.5) * (l - 0.08) + (g === 'faux' ? 0.075 : 0);
        for (const s of [-1, 1]) rivet(ctx, x + s * 0.024, -h / 2 + 0.06, 0.01, fer);
        outil(ctx, x, -h / 2 + 0.03, h - 0.055, g, p.nuance('#c99a5c', 10 + i, 0.1), '#c3c9d2', graine + i);
      });
      contourEncre(ctx, contour, { ep: 0.03, graine });
    }),
  ];
}

/** Meule de fromage, entamée ou non. */
export function fromage(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, entame = false): void {
  const forme = entame ? [{ x, y }, ...Array.from({ length: 26 }, (_, i) => ({ x: x + Math.cos(0.5 + (i / 25) * 5.3) * r, y: y + Math.sin(0.5 + (i / 25) * 5.3) * r }))] : ovale(x, y, r, r, graine, 0.012, 0, 30);
  ombreContact(ctx, forme, 0.03, 0.5);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, 0.35);
  if (!entame) filet(ctx, ovale(x, y, r * 0.8, r * 0.8, graine, 0.01, 0, 26), alpha(assombrir(teinte, 0.5), 0.6), 0.009, true);
  for (let i = 0; i < 4; i++) remplir(ctx, ovale(x + (hacher(graine, i, 1) - 0.7) * r * 0.9, y + (hacher(graine, i, 2) - 0.5) * r * 0.9, r * 0.09, r * 0.07, 1, 0, 0, 10), alpha(assombrir(teinte, 0.45), 0.6));
  contourEncre(ctx, forme, { ep: 0.02, graine });
}

/** Cadre commun des meubles à rayons : fond, joues, devant ; le contenu se dessine entre les deux. */
export function rayonnage(ctx: Ctx, p: Plan, bois: string, moulure: string, fer: string, contenu: () => void): void {
  const { l, h, graine } = p;
  const e = 0.055;
  plateau(ctx, 0, 0, l - e, h - 0.02, 2, assombrir(bois, 0.35), { graine, usure: 0.2 });
  ombreInterne(ctx, rectangle(0, e / 2, l - 2 * e, h - e), 0.09, 0.6);
  contenu();
  latte(ctx, 0, -h / 2 + e / 2, l, e, bois, { graine: graine + 1, usure: 0.1, ep: 0.024 });
  for (const s of [-1, 1]) latte(ctx, s * (l / 2 - e / 2), 0, h, e, moulure, { angle: Math.PI / 2, graine: graine + 3 + s, usure: 0.1, ep: 0.024 });
  latte(ctx, 0, h / 2 - 0.026, l, 0.05, moulure, { graine: graine + 6, usure: 0.1, ep: 0.022 });
  if (p.bati.ornement > 0) {
    decorTraverse(ctx, p, 0, h / 2 - 0.026, l - 0.1, 0.044, fer);
    decorTraverse(ctx, p, 0, -h / 2 + e / 2, l - 0.1, 0.044, fer);
    for (const s of [-1, 1]) decorTraverse(ctx, p, s * (l / 2 - e / 2), 0, h - 0.14, 0.044, fer, Math.PI / 2);
  }
  contourEncre(ctx, rectangle(0, 0, l, h), { ep: 0.034, graine });
}

export function gardeManger(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.09, 0.07]);
  const H = h - 0.02;
  const q: Plan = { ...p, h: H };
  return [
    objetMeuble(p, rectangle(0, 0, l, H), (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const s = modele ? -1 : 1;
      rayonnage(ctx, q, bois, moulure, fer, () => {
        // Dix pièces : on se sert d'abord à droite, l'ail en dernier.
        const reste = combien(p, 10);
        if (reste > 0) provision(ctx, -s * l * 0.3, -0.1, 0.32, 'jambon', graine);
        if (reste > 2) provision(ctx, -s * l * 0.27, 0.12, 0.3, 'jambon', graine + 1);
        if (reste > 1) fromage(ctx, s * l * 0.07, -0.09, 0.115, '#e6bf5a', graine);
        if (reste > 4) fromage(ctx, s * l * 0.1, 0.13, 0.1, '#efe0b0', graine + 1, true);
        if (reste > 5) fromage(ctx, -s * l * 0.06, 0.13, 0.085, '#d9893c', graine + 2);
        for (const [i, [u, v]] of ([[0.27, -0.12], [0.39, -0.1], [0.3, 0.1], [0.41, 0.12]] as const).entries()) if (reste > [3, 6, 7, 8][i]!) pot(ctx, s * u * l, v, 0.082, ['#b5683f', '#d2b98c', '#5f7f86', '#a8794a'][i]!, graine + i, i % 2 ? '#c98f3a' : undefined);
        if (reste > 9) provision(ctx, s * l * 0.2, 0.0, 0.17, 'ail', graine);
      });
      // Claire-voie : grillage de lattes au-dessus d'une moitié ; l'autre porte est ouverte.
      const x = -s * l * 0.245;
      for (let i = 0; i < 6; i++) latte(ctx, x + (i - 2.5) * 0.095, 0, H - 0.1, 0.02, eclaircir(moulure, 0.12), { angle: Math.PI / 2, graine: graine + 20 + i, usure: 0.1, ep: 0.014, arrondi: 0.006 });
      for (const v of [-0.12, 0.02, 0.15]) latte(ctx, x, v, l * 0.44, 0.02, eclaircir(moulure, 0.18), { graine: graine + 30 + v * 10, usure: 0.1, ep: 0.014, arrondi: 0.006 });
      rivet(ctx, x + s * l * 0.2, H / 2 - 0.05, 0.016, fer);
      patine(ctx, rectangle(0, 0, l, H), p, 0.08);
    }),
  ];
}

/** Bouteille couchée, goulot vers la pièce. */
export function couchee(ctx: Ctx, x: number, y: number, L: number, W: number, verre: string, graine: number, cire: string): void {
  const [a, b] = [y - L / 2, y + L / 2];
  const forme = [{ x: x - W / 2, y: a }, { x: x + W / 2, y: a }, { x: x + W / 2, y: b - L * 0.36 }, { x: x + W * 0.17, y: b - L * 0.22 }, { x: x + W * 0.17, y: b }, { x: x - W * 0.17, y: b }, { x: x - W * 0.17, y: b - L * 0.22 }, { x: x - W / 2, y: b - L * 0.36 }];
  ombreContact(ctx, forme, 0.025, 0.55);
  remplir(ctx, forme, verre);
  filet(ctx, [{ x: x - W * 0.22, y: a + 0.02 }, { x: x - W * 0.22, y: b - L * 0.42 }], alpha('#fff6d8', 0.6), W * 0.12);
  remplir(ctx, rectangle(x, y - L * 0.12, W * 0.9, L * 0.2), '#ecdcae');
  remplir(ctx, rectangle(x, b - 0.018, W * 0.4, 0.04), cire);
  contourEncre(ctx, forme, { ep: 0.018, graine });
}

/** Tonnelet couché dans son berceau, bonde vers le ciel. */
function tonnelet(ctx: Ctx, x: number, y: number, L: number, W: number, bois: string, fer: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  const flanc = (s: number): Vec[] => Array.from({ length: 11 }, (_, i) => ({ x: (i / 10 - 0.5) * L, y: (s * W * (0.8 + 0.2 * Math.sin((i / 10) * Math.PI))) / 2 }));
  const forme = [...flanc(-1), ...flanc(1).reverse()];
  ombreContact(ctx, forme, 0.045, 0.6);
  remplir(ctx, forme, bois);
  for (let k = -2; k <= 2; k++) filet(ctx, flanc(1).map((q) => ({ x: q.x, y: q.y * k * 0.38 })), alpha(assombrir(bois, 0.65), 0.75), 0.01);
  for (const u of [-0.38, -0.2, 0.2, 0.38]) {
    const w = (W * (0.8 + 0.2 * Math.sin((u + 0.5) * Math.PI))) / 2;
    dorure(ctx, [{ x: u * L, y: -w }, { x: u * L, y: w }], fer, 0.018);
  }
  cylindre(ctx, forme, 0.7);
  contourEncre(ctx, forme, { ep: 0.024, graine });
  boule(ctx, 0, 0, 0.022, '#d9ab70', graine);
  ctx.restore();
}

export function casierVin(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.09, 0.07]);
  return [
    objetMeuble(p, rectangle(0, 0, l, h), (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const s = modele ? -1 : 1;
      rayonnage(ctx, p, bois, moulure, fer, () => {
        const verres = ['#3e6a47', '#6d2434', '#3e6a47', '#7a5a2c', '#6d2434', '#3e6a47', '#6d2434'];
        const n = 7;
        const zone = l * 0.52;
        const x0 = s > 0 ? -l / 2 + 0.07 : l / 2 - 0.07 - zone;
        const reste = combien(p, n + 2);
        for (let i = 0; i < Math.min(n, Math.max(0, reste - 1)); i++) {
          const x = x0 + ((i + 0.5) / n) * zone;
          couchee(ctx, x, 0.012, h - 0.13, 0.082, p.nuance(verres[(i + modele * 2) % 7]!, 20 + i, 0.08), graine + i, i % 3 ? '#a5342b' : '#d9a441');
        }
        for (let i = 1; i < n; i++) latte(ctx, x0 + (i / n) * zone, 0.01, h - 0.1, 0.014, moulure, { angle: Math.PI / 2, graine: graine + 40 + i, usure: 0.1, ep: 0.012 });
        for (const k of [0, 1]) if (reste > (k ? n + 1 : 0)) tonnelet(ctx, s * (l * 0.155 + k * 0.215), 0.01, h - 0.12, 0.2, p.nuance('#a56b3a', 50 + k, 0.1), FER, graine + k);
      });
      patine(ctx, rectangle(0, 0, l, h), p, 0.07);
    }),
  ];
}

/** Mesure à grain : boisseau cerclé, plein. */
export function boisseau(ctx: Ctx, x: number, y: number, r: number, bois: string, contenu: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.01, 0, 30);
  ombreContact(ctx, forme, 0.045, 0.55);
  remplir(ctx, forme, bois);
  bomber(ctx, forme, 0.4);
  contourEncre(ctx, forme, { ep: 0.022, graine });
  dorure(ctx, ovale(x, y, r * 0.9, r * 0.9, graine, 0.01, 0, 28), FER, 0.012, true);
  const creux = ovale(x, y, r * 0.76, r * 0.76, graine, 0.01, 0, 26);
  grain(ctx, creux, contenu, graine);
  ombreInterne(ctx, creux, 0.035, 0.45);
  contourEncre(ctx, creux, { ep: 0.014, graine });
}

/** Pelle à main, creuse, pleine de grain. */
function pelleAMain(ctx: Ctx, x: number, y: number, t: number, angle: number, bois: string, contenu: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const manche = [{ x: 0, y: 0 }, { x: t * 0.55, y: 0 }];
  filet(ctx, manche, PALETTE.encre, 0.042);
  filet(ctx, manche, bois, 0.026);
  const cuiller = rectangleArrondi(-t * 0.24, 0, t * 0.52, t * 0.36, 0.04);
  ombreContact(ctx, cuiller, 0.03, 0.5);
  remplir(ctx, cuiller, eclaircir(bois, 0.15));
  contourEncre(ctx, cuiller, { ep: 0.02, graine });
  grain(ctx, rectangleArrondi(-t * 0.25, 0, t * 0.38, t * 0.23, 0.03), contenu, graine);
  ctx.restore();
}

export function coffreGrain(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.08, 0.07]);
  const contour = rectangleArrondi(0, 0, l, h - 0.02, 0.02);
  const ble = p.nuance('#ddae4f', 6, 0.05);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const y0 = -h / 2 + 0.01;
      const bas = h / 2 - 0.01;
      const plein = p.plein ?? 1;
      if (modele === 0 && plein === 1) {
        // Fermée : couvercle en pente, charnières, mesure et pelle posées dessus.
        const pente = rectangle(0, y0 + (h - 0.02) * 0.54, l, (h - 0.02) * 0.92);
        plateau(ctx, 0, y0 + (h - 0.02) * 0.54, l, (h - 0.02) * 0.92, 5, bois, { graine, usure: 0.1 });
        const g = ctx.createLinearGradient(0, y0, 0, bas);
        g.addColorStop(0, alpha(PALETTE.jour, 0.22));
        g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.25));
        remplir(ctx, pente, g);
        borderFini(ctx, p, rectangle(0, y0 + (h - 0.02) * 0.54, l - 0.01, (h - 0.02) * 0.9), 0.07, fer);
        latte(ctx, 0, y0 + 0.05, l, 0.1, moulure, { graine: graine + 2, usure: 0.1, ep: 0.026 });
        for (const u of [-0.32, 0.32]) ferrure(ctx, u * l, y0 + 0.16, 0.26, 0.05, { angle: Math.PI / 2, couleur: fer, graine, rivets: 4 });
        boisseau(ctx, -l * 0.14, 0.05, 0.14, moulure, ble, graine);
        pelleAMain(ctx, l * 0.13, 0.08, 0.36, -0.35, '#c99a5c', ble, graine);
        dorure(ctx, [{ x: -0.07, y: bas - 0.02 }, { x: 0.07, y: bas - 0.02 }], fer, 0.022);
      } else {
        // Ouverte : le blé au ras du bord, le couvercle relevé au mur.
        latte(ctx, 0, y0 + 0.07, l, 0.14, bois, { graine, usure: 0.1, ep: 0.026 });
        decorTraverse(ctx, p, 0, y0 + 0.07, l - 0.12, 0.1, fer);
        const [cy, H] = [(y0 + 0.14 + bas) / 2, bas - y0 - 0.14];
        const dedans = rectangle(0, cy, l - 0.13, H - 0.12);
        remplir(ctx, rectangle(0, cy, l, H), assombrir(bois, 0.5));
        if (plein < 1) {
          // Le blé se retire vers un bout, et le fond de planches reparaît.
          const L = l - 0.13;
          plateau(ctx, 0, cy, L, H - 0.12, 3, assombrir(bois, 0.35), { graine: graine + 8, usure: 0.2 });
          if (plein) {
            const w = L * (0.16 + 0.8 * plein);
            const tas = onduler(rectangleArrondi(-L / 2 + w / 2 + 0.01, cy, w, (H - 0.13) * (0.78 + 0.2 * plein), 0.09), 0.035, graine, 0.08);
            ombreContact(ctx, tas, 0.03, 0.4);
            grain(ctx, tas, ble, graine);
            bomber(ctx, tas, 0.35);
          }
        } else {
          grain(ctx, dedans, ble, graine);
          for (const [u, r] of [[-0.24, 0.2], [0.2, 0.24]] as const) bomber(ctx, ovale(u * l, cy, r, r * 0.65, graine, 0.1), 0.35);
        }
        ombreInterne(ctx, dedans, plein < 1 ? 0.07 + 0.05 * (1 - plein) : 0.07, 0.5);
        contourEncre(ctx, dedans, { ep: 0.02, graine });
        for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.034), cy, H, 0.068, moulure, { angle: Math.PI / 2, graine: graine + s, usure: 0.1, ep: 0.022 });
        for (const s of [-1, 1]) latte(ctx, 0, cy + s * (H / 2 - 0.034), l, 0.068, moulure, { graine: graine + 4 + s, usure: 0.1, ep: 0.022 });
        decorTraverse(ctx, p, 0, cy + H / 2 - 0.034, l - 0.16, 0.055, fer);
        if (plein) boisseau(ctx, l * 0.27, cy - 0.01, 0.12, moulure, ble, graine);
        if (plein) pelleAMain(ctx, -l * 0.18, cy + 0.03, 0.34, 0.3, '#c99a5c', eclaircir(ble, 0.2), graine);
      }
      patine(ctx, contour, p, 0.07);
      contourEncre(ctx, contour, { ep: 0.036, graine });
    }),
  ];
}

/** Étiquette de parchemin clouée au bord d'un rayon. */
function etiquette(ctx: Ctx, x: number, y: number, graine: number): void {
  const forme = rectangle(x, y, 0.1, 0.042);
  remplir(ctx, forme, '#eedfb6');
  for (const v of [-0.007, 0.007]) filet(ctx, [{ x: x - 0.034, y: y + v }, { x: x + 0.02 + 0.014 * hacher(graine, v), y: y + v }], alpha(PALETTE.encreDouce, 0.85), 0.006);
  filet(ctx, forme, PALETTE.encre, 0.01, true);
}

export function cellier(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.08, 0.07]);
  // Chaque case reçoit le nombre de pièces qui s'y voient encore.
  const parCase = [3, 2, 2, 5];
  const cases: readonly ((ctx: Ctx, x: number, reste: number) => void)[] = [
    (ctx, x, reste) => {
      for (const [i, [u, v]] of ([[-0.1, -0.1], [0.11, -0.11], [0, 0.1]] as const).slice(0, reste).entries()) pot(ctx, x + u, v, 0.105, ['#b5683f', '#8c4a36', '#d2b98c'][i]!, graine + i, i === 2 ? '#7f8f3a' : undefined);
    },
    (ctx, x, reste) => {
      if (reste > 0) sac(ctx, x - 0.08, -0.08, 0.145, p.nuance(TOILE, 60, 0.1), graine);
      if (reste > 1) sac(ctx, x + 0.075, 0.08, 0.15, p.nuance(TOILE, 61, 0.1), graine + 1, '#ddae4f');
    },
    (ctx, x, reste) => {
      if (reste > 0) panier(ctx, x, -0.1, 0.18, 0.11, '#c79a55', graine, () => tasDeFruits(ctx, x, -0.1, 0.115, ['#c23b2c', '#c8542f', '#9aa53c'], graine));
      if (reste > 1) panier(ctx, x, 0.115, 0.18, 0.105, '#b5834a', graine + 1, () => {
        for (const d of [-0.07, 0, 0.07]) boule(ctx, x + d, 0.115, 0.045, d ? '#d9702c' : '#8db04e', graine);
      });
    },
    (ctx, x, reste) => {
      if (reste > 0) fromage(ctx, x - 0.06, -0.09, 0.115, '#e6bf5a', graine);
      if (reste > 1) fromage(ctx, x + 0.08, 0.09, 0.105, '#d9893c', graine + 1);
      for (const [u, v] of ([[0.12, -0.13], [-0.13, 0.12], [-0.04, 0.14]] as const).slice(0, Math.max(0, reste - 2))) bouteille(ctx, x + u, v, 0.045, u > 0 ? '#3e6a47' : '#6d2434', graine);
    },
  ];
  return [
    objetMeuble(p, rectangle(0, 0, l, h), (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const w = (l - 0.11) / 4;
      rayonnage(ctx, p, bois, moulure, fer, () => {
        let reste = combien(p, 12);
        for (let i = 0; i < 4; i++) {
          const k = (i + modele) % 4;
          cases[k]!(ctx, (i - 1.5) * w, Math.max(0, reste));
          reste -= parCase[k]!;
        }
        for (let i = 1; i < 4; i++) latte(ctx, (i - 2) * w, 0, h - 0.06, 0.032, moulure, { angle: Math.PI / 2, graine: graine + 9 + i, usure: 0.1, ep: 0.018 });
      });
      for (let i = 0; i < 4; i++) etiquette(ctx, (i - 1.5) * w, h / 2 - 0.027, graine + i);
      patine(ctx, rectangle(0, 0, l, h), p, 0.06);
    }),
  ];
}

/** Rouleau d'étoffe couché, bout galonné vers la pièce. */
export function rouleau(ctx: Ctx, x: number, y: number, L: number, W: number, teinte: string, or: string, brode: boolean, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  const forme = onduler(rectangleArrondi(0, 0, L, W, 0.016), 0.003, graine);
  ombreContact(ctx, forme, 0.035, 0.55);
  tissu(ctx, forme, { graine, teinte, plis: 0, usure: 0 });
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (const u of [-0.42, 0.42]) {
    ctx.fillStyle = or;
    ctx.fillRect(u * L - 0.011, -W, 0.022, W * 2);
  }
  if (brode) rinceau(ctx, -L * 0.34, 0, L * 0.34, 0, W * 0.2, 5, or, eclaircir(or, 0.25), false);
  ctx.restore();
  cylindre(ctx, forme, 0.75);
  contourEncre(ctx, forme, { ep: 0.02, graine });
  // Spirale au bout du rouleau.
  const bout = ovale(L / 2 - 0.004, 0, 0.018, W * 0.42, 1, 0, 0, 18);
  remplir(ctx, bout, eclaircir(teinte, 0.3));
  filet(ctx, bout, PALETTE.encre, 0.011, true);
  ctx.restore();
}

export function armoireEtoffes(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  // Rangées par couleur, comme un arc-en-ciel.
  const teintes = ['#8e1f33', '#c9434a', '#d9702c', '#e2b03c', '#8aa84a', '#2f7a5a', '#2f8f96', '#34648f', '#4b3f8f', '#8a4a8f'];
  return [
    objetMeuble(p, rectangle(0, 0, l, h), (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const or = metalDe(p, env, 3);
      rayonnage(ctx, p, bois, moulure, fer, () => {
        const n = 10;
        const w = (l - 0.14) / n;
        for (let i = 0; i < combien(p, n); i++) {
          const k = modele ? n - 1 - i : i;
          rouleau(ctx, (i - (n - 1) / 2) * w, 0.01 + (i % 2) * 0.012, h - 0.17, w * 0.94, p.nuance(teintes[k]!, 20 + k, 0.05), i % 2 ? or : eclaircir(teintes[k]!, 0.55), i % 3 === modele, graine + i);
        }
        // Coupon déplié sur les rouleaux, avec l'aune.
        const x = (modele ? 1 : -1) * l * 0.16;
        const coupon = onduler(rectangle(x, 0.05, 0.4, 0.3, 0.06), 0.012, graine);
        if ((p.plein ?? 1) < 1) return;
        etoffe(ctx, coupon, { graine, teinte: p.nuance('#efe4c9', 40, 0.04), teinte2: '#a5342b', motif: 'carreaux', pas: 0.05, plis: 0.8, usure: 0 });
        couture(ctx, rectangle(x, 0.05, 0.34, 0.24, 0.06), '#a5342b', true, 0.02);
        ferrure(ctx, -x * 1.05, 0.12, 0.6, 0.03, { angle: -0.04, couleur: or, graine });
        for (let i = 0; i < 8; i++) filet(ctx, [{ x: -x * 1.05 - 0.26 + i * 0.074, y: 0.13 - i * 0.003 }, { x: -x * 1.05 - 0.26 + i * 0.074, y: 0.117 - i * 0.003 }], PALETTE.encre, 0.007);
      });
      patine(ctx, rectangle(0, 0, l, h), p, 0.05);
    }),
  ];
}
