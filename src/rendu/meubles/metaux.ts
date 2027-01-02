import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { carreaux } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { buchePour, flammes, litDeFeu, suieDuFond } from './feux';
import { boiseries, borderFini, couronneFinie, decorTraverse, metalBati } from './finir';
import { dorure, etoile, galonner, gemme, lys, marbre, metal, perles, rinceau, rosaceIncrustee, velours } from './ornements';
import { type Ctx, type Plan, boule, cylindre, eclairage, etoffe, ferrure, filet, fleuron, latte, lustre, objetMeuble, onduler, patine, plateau, rivet, rondin } from './outils';
import { carotte, chou } from './vannerie';
import { eau } from './tonnellerie';
import { bougie, cuillere, fruit, lingePlie } from './vaisselle';

/** Les meubles des métaux et des belles pierres : fer, cuivre, bronze, étain, acier, grès, calcaire, argent, marbre, or. */

type P2 = readonly [number, number];
const v = (pts: readonly P2[]): Vec[] => pts.map(([x, y]) => ({ x, y }));
const rond = (x: number, y: number, r: number, n = 40): Vec[] => ovale(x, y, r, r, 1, 0.004, 0, n);
const arc = (x: number, y: number, rx: number, ry: number, a0: number, a1: number, n = 16): Vec[] => Array.from({ length: n + 1 }, (_, i) => ({ x: x + Math.cos(a0 + ((a1 - a0) * i) / n) * rx, y: y + Math.sin(a0 + ((a1 - a0) * i) / n) * ry }));

const TEINTES = { fer: '#6f6d78', cuivre: '#d27b42', bronze: '#b98a3e', etain: '#b2b8c1', acier: '#c6ccd4', argent: '#d3d9de', or: '#eab63f' } as const;
/** Métal propre à l'objet : ni la finition offerte ni la fiche ne le changent. La nuit, il garde un léger éclat. */
const poli = (p: Plan, m: keyof typeof TEINTES, env: Env, k: number): string => p.nuance(m === 'fer' ? TEINTES.fer : eclatMetal(TEINTES[m], env, 0.6), k, 0.04);
/** Un métal précieux se reconnaît encore dans le noir. */
const brillant = (o: ObjetScene): ObjetScene => ({ ...o, brille: true });

function dans(ctx: Ctx, x: number, y: number, angle: number, dessin: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  dessin();
  ctx.restore();
}
function decouper(ctx: Ctx, forme: readonly Vec[], dessin: () => void): void {
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  dessin();
  ctx.restore();
}
/** Barre de métal : ombre, encre, métal, reflet. */
function barre(ctx: Ctx, pts: readonly Vec[], teinte: string, ep: number): void {
  filet(ctx, pts.map((q) => ({ x: q.x + 0.008, y: q.y + 0.014 })), alpha(PALETTE.fondOmbre, 0.35), ep + 0.014);
  dorure(ctx, pts, teinte, ep);
}
/** Récipient de métal vu du dessus : lèvre, creux, contenu. */
function vase(ctx: Ctx, x: number, y: number, r: number, teinte: string, dedans: string, graine: number, levre = 0.8): void {
  ombreContact(ctx, rond(x, y, r), r * 0.3, 0.5);
  metal(ctx, rond(x, y, r), teinte, graine, { ep: 0.02 });
  const creux = rond(x, y, r * levre);
  remplir(ctx, creux, dedans);
  ombreInterne(ctx, creux, r * 0.34, 0.55);
  filet(ctx, creux, PALETTE.encre, 0.012, true);
}
/** Dessus de petite table : planches encadrées, bord de la finition offerte. */
function tableau(ctx: Ctx, p: Plan, env: Env, forme: readonly Vec[], l: number, h: number, marge: number, n = 3): void {
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const dedans = decaler(forme, -marge);
  remplir(ctx, forme, moulure);
  decouper(ctx, dedans, () => plateau(ctx, 0, 0, l, h, n, bois, { graine: p.graine, usure: 0.05 }));
  ombreInterne(ctx, dedans, 0.02, 0.4);
  lustre(ctx, forme, p.graine, p.bati.lustre);
  borderFini(ctx, p, forme, marge, metalBati(p, env, 3));
  biseau(ctx, forme, 0.02, 0.9);
  contourEncre(ctx, forme, { ep: 0.03, graine: p.graine });
}

// ---------------------------------------------------------------- Fer

/** Garde-feu : la grille est rabattue vers la pièce, les bûches de réserve attendent derrière, côté foyer. */
export function gardeFeu(p: Plan) {
  const { l, h, modele, graine } = p;
  const [a, b] = [l / 2 - 0.03, h / 2 - 0.03];
  // Droit, bombé, ou en trois volets.
  const creux = [0, 0.075, 0.09][modele]!;
  const pied = (u: number): number => (modele === 1 ? b - creux * u * u : modele === 2 ? b - creux * Math.max(0, (Math.abs(u) - 0.5) * 2) : b);
  const us = Array.from({ length: 25 }, (_, i) => i / 12 - 1);
  const bas = us.map((u) => ({ x: u * a, y: pied(u) }));
  const haut = us.map((u) => ({ x: u * a, y: pied(u) - 0.17 }));
  const contour = [...haut, ...[...bas].reverse()];
  const emprise = [{ x: -a, y: -b }, { x: a, y: -b }, ...[...bas].reverse()];
  return [objetMeuble(p, emprise, (ctx, env) => {
    const fer = poli(p, 'fer', env, 2);
    // Porte-bûches au ras du sol.
    for (const s of [-1, 1]) barre(ctx, v([[s * 0.3, -b], [s * 0.3, -b + 0.2]]), fer, 0.02);
    for (let i = 0; i < 2; i++) rondin(ctx, (i ? -1 : 1) * 0.03, -b + 0.055 + i * 0.095, a * 1.55 - i * 0.1, 0.098, p.nuance(['#a5764a', '#b98a58'][i]!, 5 + i), { graine: graine + i, angle: (i ? -1 : 1) * 0.012 });
    // Grille : on devine les bûches au travers.
    ombreContact(ctx, contour, 0.05, 0.45);
    remplir(ctx, contour, alpha('#2f2830', 0.5));
    const n = modele === 2 ? 15 : 13;
    for (let i = 1; i < n; i++) {
      const u = (i / n) * 2 - 1;
      dorure(ctx, [{ x: u * a, y: pied(u) }, { x: u * a, y: pied(u) - 0.17 }], fer, 0.012);
    }
    const clair = eclaircir(fer, 0.22);
    if (modele === 0) for (const s of [-1, 1]) {
      const volute = Array.from({ length: 22 }, (_, i) => ({ x: s * (0.1 + Math.cos(i * 0.42) * 0.06 * (1 - i / 26) + i * 0.006), y: b - 0.085 + Math.sin(i * 0.42) * 0.06 * (1 - i / 26) }));
      dorure(ctx, volute, clair, 0.016);
      dorure(ctx, volute.map((q) => ({ x: s * (0.62 * a) + (q.x - s * 0.1), y: q.y })), clair, 0.016);
    }
    else if (modele === 1) {
      const milieu = us.map((u) => ({ x: u * a, y: pied(u) - 0.085 }));
      dorure(ctx, milieu, clair, 0.014);
      for (let i = 2; i < n - 1; i += 2) {
        const u = ((i + 0.5) / n) * 2 - 1;
        fleuron(ctx, u * a, pied(u) - 0.085, 0.05, 4, PALETTE.encre, PALETTE.encre, 0.785);
        fleuron(ctx, u * a, pied(u) - 0.085, 0.041, 4, clair, eclaircir(clair, 0.3), 0.785);
      }
    } else for (const u of [-0.75, 0, 0.75]) lys(ctx, u * a, pied(u) - 0.085, 0.06, clair);
    for (const [ligne, ep] of [[bas, 0.026], [haut, 0.032]] as const) barre(ctx, ligne, fer, ep);
    for (const u of modele === 2 ? [-1, -0.5, 0.5, 1] : [-1, 1]) {
      barre(ctx, [{ x: u * a, y: pied(u) + 0.008 }, { x: u * a, y: pied(u) - 0.185 }], fer, 0.03);
      boule(ctx, u * a, pied(u) - 0.185, 0.03, clair, graine);
    }
    if (modele !== 2) boule(ctx, 0, pied(0) - 0.175, 0.034, clair, graine);
  })];
}

// ---------------------------------------------------------------- Cuivre, bronze, étain

export function chaudronCuivre(p: Plan) {
  const { l, modele, graine } = p;
  const R = l / 2 - 0.02;
  const r = R * 0.72;
  return [brillant(objetMeuble(p, rond(0, 0, R), (ctx, env) => {
    const cuivre = poli(p, 'cuivre', env, 2);
    const fer = poli(p, 'fer', env, 3);
    const pendu = modele === 1;
    if (pendu) {
      // Dalle de l'âtre, et la crémaillère : une potence dont la crémaille porte l'anse.
      const dalle = rectangleArrondi(0, 0.01, R * 1.86, R * 1.8, 0.05);
      remplir(ctx, dalle, p.nuance('#9d948c', 6));
      biseau(ctx, dalle, 0.025, 0.8);
      contourEncre(ctx, dalle, { ep: 0.024, graine });
    } else {
      // Trois pieds évasés, tenus par un cercle.
      for (let i = 0; i < 3; i++) {
        const t = Math.PI / 2 + (i * Math.PI * 2) / 3;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        barre(ctx, [{ x: c * r * 0.8, y: s * r * 0.8 }, { x: c * (R - 0.03), y: s * (R - 0.03) }], fer, 0.034);
        boule(ctx, c * (R - 0.026), s * (R - 0.026), 0.028, fer, graine + i);
      }
      dorure(ctx, rond(0, 0, r * 1.07), fer, 0.024, true);
    }
    for (const s of [-1, 1]) barre(ctx, arc(s * r * 0.96, 0, 0.05, 0.05, -Math.PI / 2, s * Math.PI - Math.PI / 2), cuivre, 0.02);
    ombreContact(ctx, rond(0, 0, r), 0.08, 0.6);
    metal(ctx, rond(0, 0, r, 56), cuivre, graine, { ep: 0.028, relief: 0.022 });
    if (modele === 2) {
      // Couvercle martelé, rivets et bouton.
      for (const k of [0.82, 0.5]) filet(ctx, rond(0, 0, r * k, 48), alpha(PALETTE.encre, 0.55), 0.011, true);
      for (let i = 0; i < 40; i++) {
        const [t, d] = [hacher(graine, i, 1) * 6.283, r * (0.2 + 0.6 * Math.sqrt(hacher(graine, i, 2)))];
        remplir(ctx, ovale(Math.cos(t) * d, Math.sin(t) * d, 0.015, 0.011, i, 0.05, t, 10), alpha(i % 2 ? '#ffe2c0' : '#6b2f16', 0.28));
      }
      bomber(ctx, rond(0, 0, r * 0.8), 0.35);
      barre(ctx, v([[-0.075, 0], [0.075, 0]]), fer, 0.03);
      for (const s of [-1, 1]) rivet(ctx, s * 0.075, 0, 0.014, fer);
      boule(ctx, 0, 0, 0.034, eclaircir(cuivre, 0.15), graine);
    } else {
      const creux = rond(0, 0, r * 0.83, 48);
      remplir(ctx, creux, assombrir(cuivre, 0.45));
      const potage = rond(0, 0, r * 0.75, 44);
      if (pendu) decouper(ctx, potage, () => eau(ctx, 0, 0, r * 0.76, r * 0.76, graine));
      else {
        remplir(ctx, potage, '#c4913f');
        decouper(ctx, potage, () => {
          for (let i = 0; i < 15; i++) {
            const [t, d] = [i * 2.4 + graine, r * 0.68 * Math.sqrt((i + 0.5) / 15)];
            const q = ovale(Math.cos(t) * d, Math.sin(t) * d, 0.026, 0.02, graine + i, 0.12, t, 12);
            remplir(ctx, q, ['#d9682c', '#7f9c3a', '#efd9a0'][i % 3]!);
            filet(ctx, q, alpha(PALETTE.encre, 0.55), 0.008, true);
          }
        });
      }
      ombreInterne(ctx, creux, 0.07, 0.6);
      filet(ctx, creux, PALETTE.encre, 0.015, true);
      if (!pendu) dans(ctx, r * 0.42, -r * 0.4, -0.75, () => {
        barre(ctx, v([[-0.1, 0], [0.2, 0]]), PALETTE.boisClair, 0.026);
      });
    }
    // Anse de fer : rabattue sur le bord, ou tendue par la crémaillère.
    if (pendu) {
      barre(ctx, arc(0, 0, r * 0.99, r * 0.16, Math.PI, Math.PI * 2), fer, 0.022);
      barre(ctx, v([[0, -R + 0.015], [0, -r * 0.1]]), fer, 0.05);
      for (let i = 0; i < 5; i++) {
        const y = -R + 0.05 + i * 0.043;
        const dent = v([[0.02, y], [0.055, y + 0.013], [0.02, y + 0.028]]);
        remplir(ctx, dent, fer);
        filet(ctx, dent, PALETTE.encre, 0.012);
      }
      barre(ctx, v([[-0.17, -R + 0.03], [0.17, -R + 0.03]]), fer, 0.036);
      for (const s of [-1, 1]) boule(ctx, s * 0.17, -R + 0.03, 0.028, fer, graine);
      barre(ctx, arc(0, -r * 0.13, 0.035, 0.035, -0.4, Math.PI * 1.1), eclaircir(fer, 0.15), 0.02);
    } else barre(ctx, arc(0, 0, r * 1.0, r * 0.93, 0.05, Math.PI - 0.05, 24), fer, 0.02);
  }))];
}

/** Mortier de bronze sur son billot : deux oreilles, des côtes, le pilon posé en travers. */
export function mortierBronze(p: Plan) {
  const { l, modele, graine } = p;
  const R = l / 2 - 0.012;
  const contour = onduler(rond(0, 0, R, 48), 0.008, graine);
  return [objetMeuble(p, contour, (ctx, env) => {
    const bronze = poli(p, 'bronze', env, 2);
    const ecorce = p.nuance('#7a5133', 1);
    remplir(ctx, contour, ecorce);
    contourEncre(ctx, contour, { ep: 0.026, graine });
    const aubier = onduler(rond(0, 0, R * 0.9, 48), 0.006, graine + 1);
    remplir(ctx, aubier, p.nuance('#d0a268', 3));
    for (let i = 1; i < 5; i++) filet(ctx, onduler(rond(0.012, -0.008, R * 0.88 * (i / 5), 36), 0.005, graine + i), alpha('#7a4c28', 0.55), 0.009, true);
    filet(ctx, v([[R * 0.45, R * 0.3], [R * 0.83, R * 0.42]]), alpha(PALETTE.encre, 0.7), 0.013);
    filet(ctx, aubier, PALETTE.encre, 0.013, true);
    const [x, y, r] = [-0.018, -0.028, R * 0.62];
    // Oreilles.
    for (const s of [-1, 1]) {
      const o = rectangleArrondi(x + s * (r + 0.012), y, 0.05, 0.062, 0.014);
      ombreContact(ctx, o, 0.02, 0.4);
      metal(ctx, o, bronze, graine + s, { ep: 0.018 });
    }
    const levre = Array.from({ length: 56 }, (_, i) => ({ x: x + Math.cos((i / 56) * 6.283) * r * (1 + 0.035 * Math.cos((i / 56) * 6.283 * 8)), y: y + Math.sin((i / 56) * 6.283) * r * (1 + 0.035 * Math.cos((i / 56) * 6.283 * 8)) }));
    ombreContact(ctx, levre, 0.04, 0.5);
    metal(ctx, levre, eclaircir(bronze, 0.1), graine, { ep: 0.018, relief: 0.012 });
    const creux = rond(x, y, r * 0.74);
    remplir(ctx, creux, assombrir(bronze, 0.38));
    const poudre = ovale(x + 0.004, y + 0.006, r * 0.66, r * 0.63, graine, 0.08, 0, 24);
    remplir(ctx, poudre, ['#7d9a45', '#c4502c', '#d8b05a'][modele]!);
    decouper(ctx, poudre, () => {
      for (let i = 0; i < 16; i++) remplir(ctx, ovale(x + (hacher(graine, i) - 0.5) * r, y + (hacher(graine, i, 1) - 0.5) * r, 0.011, 0.007, i, 0.1, i, 8), i % 2 ? ['#b9cf74', '#e88a4a', '#f3dc9c'][modele]! : ['#4f6f2c', '#7e2c1c', '#99712c'][modele]!);
    });
    ombreInterne(ctx, creux, 0.03, 0.45);
    filet(ctx, creux, PALETTE.encre, 0.01, true);
    // Pilon : tête dans le mortier, manche qui dépasse.
    const [px, py] = [x + r * 1.42, y - r * 1.02];
    barre(ctx, [{ x: x + 0.004, y: y + 0.004 }, { x: px, y: py }], eclaircir(bronze, 0.2), 0.034);
    boule(ctx, x + 0.004, y + 0.004, 0.03, bronze, graine);
    boule(ctx, px, py, 0.028, eclaircir(bronze, 0.18), graine + 1);
    // Ce qu'on pile.
    const [gx, gy] = [0.07, R * 0.71];
    if (modele === 0) for (let i = 0; i < 7; i++) {
      const t = 0.15 + i * 0.09;
      const tige = v([[gx - 0.09, gy + 0.01], [gx - 0.02 + Math.cos(t) * 0.05, gy - 0.05 + i * 0.013]]);
      filet(ctx, tige, '#4c6b2c', 0.01);
      fleuron(ctx, tige[1]!.x, tige[1]!.y, 0.022, 4, i % 2 ? '#7fa648' : '#5f8a38', '#4c6b2c', i);
    }
    else if (modele === 1) for (const [i, c] of ['#d9a32e', '#8c3322'].entries()) vase(ctx, gx - 0.05 + i * 0.085, gy - 0.005 - i * 0.035, 0.036, p.nuance('#b5683f', 7), c, graine + i, 0.7);
    else {
      carotte(ctx, gx - 0.01, gy - 0.01, 0.13, -0.35, graine);
      for (const [u, w] of [[-0.09, 0.012], [-0.055, 0.035]] as const) boule(ctx, gx + u, gy - 0.02 + w, 0.017, '#efe0c0', graine);
    }
  })];
}

/** Pichet d'étain vu du dessus : panse, col, couvercle à charnière et poucier, bec, anse. */
function pichetDe(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, angle: number, ouvert = false): void {
  dans(ctx, x, y, angle, () => {
    barre(ctx, courbe(v([[-r * 0.7, -r * 0.12], [-r * 1.5, -r * 0.3], [-r * 1.62, r * 0.12], [-r * 0.75, r * 0.2]]), 6), teinte, r * 0.22);
    ombreContact(ctx, rond(0, 0, r), r * 0.4, 0.55);
    metal(ctx, rond(0, 0, r), teinte, graine, { ep: 0.018, relief: 0.012 });
    const col = [...arc(0, 0, r * 0.66, r * 0.66, 0.42, 5.86, 26), { x: r * 1.08, y: 0 }];
    metal(ctx, col, eclaircir(teinte, 0.18), graine + 1, { ep: 0.011, relief: 0.008 });
    if (ouvert) {
      const vin = [...arc(0, 0, r * 0.5, r * 0.5, 0.42, 5.86, 22), { x: r * 0.78, y: 0 }];
      remplir(ctx, vin, '#98283f');
      ombreInterne(ctx, vin, r * 0.25, 0.5);
      filet(ctx, vin, PALETTE.encre, 0.01, true);
    } else {
      boule(ctx, 0, 0, r * 0.17, eclaircir(teinte, 0.25), graine);
      dorure(ctx, v([[-r * 0.8, 0], [-r * 0.5, 0]]), teinte, r * 0.16);
      boule(ctx, -r * 0.82, 0, r * 0.17, eclaircir(teinte, 0.2), graine + 2);
    }
  });
}
/** Fond d'un gobelet vide. */
const VIDE = '#868c97';
function gobelet(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number, dedans = VIDE): void {
  ombreContact(ctx, rond(x, y, r), r * 0.5, 0.45);
  metal(ctx, rond(x, y, r), teinte, graine, { ep: 0.013, relief: 0.008 });
  const creux = rond(x, y, r * 0.7, 24);
  remplir(ctx, creux, dedans);
  ombreInterne(ctx, creux, r * 0.25, 0.35);
  filet(ctx, creux, PALETTE.encre, 0.007, true);
}

export function pichetsEtain(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangleArrondi(0, 0, l - 0.02, h - 0.02, 0.03);
  return [objetMeuble(p, contour, (ctx, env) => {
    const etain = poli(p, 'etain', env, 2);
    const bois = p.nuance('#8d5732', 1, 0.08);
    plateau(ctx, 0, 0, l - 0.02, h - 0.02, 3, bois, { graine, usure: 0.2 });
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.035), 0, h - 0.02, 0.05, eclaircir(bois, 0.14), { angle: Math.PI / 2, graine: graine + s, usure: 0.1, ep: 0.018 });
    contourEncre(ctx, contour, { ep: 0.03, graine });
    if (modele === 0) {
      // Trois mesures, de la pinte au setier.
      const drap = onduler(rectangle(0, 0.005, l * 0.76, h * 0.62), 0.005, graine);
      etoffe(ctx, drap, { graine, teinte: '#e9dfc6', plis: 0.3, usure: 0, epaisseur: 0.014, ep: 0.018 }, () => {
        for (const s of [-1, 1]) filet(ctx, v([[s * l * 0.34, -h], [s * l * 0.34, h]]), '#9c3a33', 0.016);
      });
      ([[-0.2, 0.0, 0.122], [0.075, 0.0, 0.098], [0.285, 0.0, 0.074]] as const).forEach(([x, y, r], i) => pichetDe(ctx, x, y, r, etain, graine + i, 0.55 + i * 0.1));
    } else if (modele === 1) {
      // Plateau rond, un pichet ouvert, quatre gobelets.
      const plat = ovale(0, 0, l * 0.4, h * 0.42, 1, 0.003, 0, 52);
      ombreContact(ctx, plat, 0.03, 0.5);
      metal(ctx, plat, assombrir(etain, 0.06), graine, { ep: 0.022 });
      filet(ctx, ovale(0, 0, l * 0.36, h * 0.36, 1, 0.003, 0, 48), alpha(PALETTE.encre, 0.5), 0.01, true);
      pichetDe(ctx, -0.075, 0, 0.12, etain, graine + 1, 0.3, true);
      for (const [i, [x, y]] of ([[0.125, -0.1], [0.225, -0.045], [0.21, 0.06], [0.11, 0.105]] as const).entries()) gobelet(ctx, x, y, 0.047, etain, graine + i, i === 1 ? VIDE : '#98283f');
    } else {
      pichetDe(ctx, -0.18, 0.0, 0.128, etain, graine, 0.45);
      pichetDe(ctx, 0.18, -0.07, 0.09, etain, graine + 1, 2.7, true);
      gobelet(ctx, 0.055, 0.105, 0.047, etain, graine + 2, '#c98a2e');
      for (const [x, y, c] of [[0.22, 0.105, '#c23b2c'], [0.3, 0.09, '#d9a531'], [0.265, 0.145, '#a83248']] as const) fruit(ctx, x, y, 0.041, c, graine + x * 90);
    }
  })];
}

// ---------------------------------------------------------------- Le riche : vaisselier, évier, coutellerie

/** Assiette dressée sur la tranche contre le fond du vaisselier : on la voit de trois quarts. */
function assiette(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  const e = (k: number): Vec[] => ovale(x, y, r * k, r * k * 0.86, 1, 0.003, 0, 34);
  ombreContact(ctx, e(1), 0.03, 0.55);
  metal(ctx, e(1), teinte, graine, { ep: 0.018 });
  ombreInterne(ctx, e(0.64), r * 0.2, 0.42);
  filet(ctx, e(0.64), alpha(PALETTE.encre, 0.65), 0.009, true);
  filet(ctx, e(0.9), alpha(PALETTE.jour, 0.55), 0.006, true);
}

/** Vaisselier : étagère haute au fond, garnie de plats dressés ; dessous, la tablette avancée et ses pots. */
export function vaisselier(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangleArrondi(0, 0, l, h - 0.03, 0.02);
  const [y0, y1] = [-h / 2 + 0.015, h / 2 - 0.015];
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  return [objetMeuble(p, contour, (ctx, env) => {
    const etain = poli(p, 'etain', env, 2);
    const fer = metalBati(p, env, 3);
    // Tablette du bas, ses tiroirs au ras du bord.
    for (let i = 0; i < 3; i++) {
      latte(ctx, (i - 1) * (l / 3.15), y1 - 0.018, l / 3.4, 0.05, eclaircir(bois, 0.08), { graine: graine + i, usure: 0, ep: 0.018 });
      boule(ctx, (i - 1) * (l / 3.15), y1 - 0.004, 0.017, fer, graine);
    }
    const bas = rectangle(0, (y0 + y1 - 0.05) / 2, l, y1 - 0.05 - y0);
    remplir(ctx, bas, bois);
    decouper(ctx, bas, () => plateau(ctx, 0, (y0 + y1) / 2, l, y1 - y0, 4, bois, { graine: graine + 3, usure: 0.05 }));
    lustre(ctx, bas, graine, p.bati.lustre);
    decorTraverse(ctx, p, 0, y1 - 0.072, l - 0.1, 0.036, fer);
    contourEncre(ctx, bas, { ep: 0.026, graine });
    // Haut du meuble : fond sombre, étagère, montants.
    const fond = y0 + 0.235;
    const niche = rectangle(0, (y0 + fond) / 2, l - 0.05, fond - y0);
    ombreContact(ctx, rectangle(0, (y0 + fond) / 2, l, fond - y0), 0.07, 0.55);
    remplir(ctx, niche, assombrir(bois, 0.5));
    ombreInterne(ctx, niche, 0.06, 0.6);
    const n = [6, 5, 7][modele]!;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * (l - 0.14);
      const r = modele === 2 ? (i % 2 ? 0.066 : 0.096) : (l - 0.14) / n / 2 - 0.004;
      if (modele === 1 && i % 2) pichetDe(ctx, x, y0 + 0.135, 0.075, etain, graine + i, 0.7);
      else assiette(ctx, x, y0 + 0.132, Math.min(0.108, r), etain, graine + i);
    }
    latte(ctx, 0, fond - 0.008, l - 0.04, 0.036, moulure, { graine: graine + 8, usure: 0, ep: 0.02 });
    latte(ctx, 0, y0 + 0.022, l, 0.05, moulure, { graine: graine + 9, usure: 0, ep: 0.022 });
    decorTraverse(ctx, p, 0, y0 + 0.022, l - 0.12, 0.042, fer);
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.024), (y0 + fond) / 2 + 0.004, fond - y0 + 0.02, 0.048, moulure, { angle: Math.PI / 2, graine: graine + s, usure: 0, ep: 0.02 });
    patine(ctx, contour, p, 0.05);
    // Sur la tablette.
    const y = (fond + y1 - 0.08) / 2 + 0.004;
    if (modele === 0) {
      pichetDe(ctx, -l * 0.33, y, 0.078, etain, graine + 20, 0.5);
      for (const [i, x] of [-0.17, -0.09, -0.01].entries()) gobelet(ctx, x * l, y + (i & 1 ? 0.025 : -0.02), 0.04, etain, graine + i);
      vase(ctx, l * 0.14, y, 0.088, etain, '#8a8f98', graine + 22, 0.82);
      filet(ctx, rond(l * 0.14, y, 0.045), alpha(PALETTE.encre, 0.5), 0.009, true);
      for (let i = 0; i < 4; i++) cuillere(ctx, l * 0.32 + i * 0.045, y + 0.008, 0.16, -Math.PI / 2 + 0.05 * (i - 1.5), etain);
    } else if (modele === 1) {
      const soupiere = ovale(0, y, 0.135, 0.09, 1, 0.003, 0, 44);
      for (const s of [-1, 1]) barre(ctx, arc(s * 0.125, y, 0.045, 0.035, -Math.PI / 2, s * Math.PI - Math.PI / 2), etain, 0.017);
      ombreContact(ctx, soupiere, 0.04, 0.5);
      metal(ctx, soupiere, etain, graine, { ep: 0.022 });
      filet(ctx, ovale(0, y, 0.105, 0.064, 1, 0.003, 0, 40), alpha(PALETTE.encre, 0.55), 0.01, true);
      boule(ctx, 0, y, 0.025, eclaircir(etain, 0.2), graine);
      for (const s of [-1, 1]) for (const [i, u] of [0.2, 0.28, 0.37].entries()) gobelet(ctx, s * u * l, y + (i & 1 ? 0.03 : -0.02), 0.043, etain, graine + i, i === 1 ? '#98283f' : VIDE);
    } else {
      lingePlie(ctx, -l * 0.33, y, 0.22, 0.14, '#efe5cc', graine);
      lingePlie(ctx, -l * 0.33, y - 0.008, 0.19, 0.1, '#b9c9d2', graine + 1);
      for (const [i, u] of [-0.1, 0.06].entries()) for (let k = 0; k < 3; k++) assiette(ctx, u * l + k * 0.006, y + 0.012 - k * 0.012, 0.088 - i * 0.012, etain, graine + i * 3 + k);
      pichetDe(ctx, l * 0.27, y, 0.073, etain, graine + 5, 2.6, true);
      gobelet(ctx, l * 0.4, y + 0.02, 0.04, etain, graine);
    }
    contourEncre(ctx, contour, { ep: 0.034, graine });
  })];
}

/** Évier de grès : la pierre creusée repose sur un bâti de bois ; l'eau s'en va au seau par un goulot. */
export function evierGres(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangle(0, 0, l, h);
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const [y0, y1] = [-h / 2, h / 2 - 0.165];
  const xs = (modele ? 1 : -1) * (l / 2 - 0.27);
  return [objetMeuble(p, contour, (ctx, env) => {
    const fer = metalBati(p, env, 3);
    const cuivre = poli(p, 'cuivre', env, 4);
    const gres = p.nuance(p.teinte ?? (modele ? '#bfa58c' : '#c99f6c'), 5, 0.04);
    // Bâti : ombre dessous, traverse basse, pieds, seau.
    remplir(ctx, contour, '#46343a');
    latte(ctx, 0, h / 2 - 0.045, l, 0.07, bois, { graine, usure: 0.1, ep: 0.022 });
    decorTraverse(ctx, p, 0, h / 2 - 0.045, l - 0.22, 0.05, fer);
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.045), h / 2 - 0.07, 0.14, 0.09, moulure, { angle: Math.PI / 2, graine: graine + s, usure: 0.1, ep: 0.024 });
    const [sx, sy] = [xs, h / 2 - 0.13];
    const seau = rond(sx, sy, 0.122);
    ombreContact(ctx, seau, 0.03, 0.5);
    remplir(ctx, seau, '#a9774a');
    contourEncre(ctx, seau, { ep: 0.024, graine });
    dorure(ctx, rond(sx, sy, 0.108), '#85838e', 0.014, true);
    decouper(ctx, rond(sx, sy, 0.09), () => eau(ctx, sx, sy, 0.095, 0.095, graine));
    filet(ctx, rond(sx, sy, 0.09), PALETTE.encre, 0.014, true);
    // La pierre, d'un seul bloc, avec son goulot au-dessus du seau.
    const pierre = [...v([[-l / 2, y0], [l / 2, y0], [l / 2, y1 - 0.02], [l / 2 - 0.02, y1]]), ...(xs > 0 ? [] : [...v([[xs + 0.06, y1]]), ...v([[xs + 0.04, y1 + 0.03], [xs - 0.04, y1 + 0.03], [xs - 0.06, y1]])]), ...(xs > 0 ? v([[xs + 0.06, y1], [xs + 0.04, y1 + 0.03], [xs - 0.04, y1 + 0.03], [xs - 0.06, y1]]) : []), ...v([[-l / 2 + 0.02, y1], [-l / 2, y1 - 0.02]])];
    ombreContact(ctx, pierre, 0.05, 0.6);
    remplir(ctx, pierre, gres);
    decouper(ctx, pierre, () => {
      // Grain du grès : lits de sable et points sombres.
      for (let i = 0; i < 7; i++) filet(ctx, courbe(v([[-l / 2, y0 + i * 0.09 + 0.02], [-l * 0.15, y0 + i * 0.09 + 0.045 * hacher(graine, i)], [l * 0.2, y0 + i * 0.09 - 0.01], [l / 2, y0 + i * 0.09 + 0.03]]), 5), alpha(i % 2 ? '#8a5f3a' : '#f3dcb4', 0.35), 0.018);
      for (let i = 0; i < 90; i++) remplir(ctx, ovale((hacher(graine, i, 3) - 0.5) * l, y0 + hacher(graine, i, 4) * h, 0.005, 0.004, 1, 0, 0, 6), alpha(i % 3 ? '#6d4a30' : '#fff0d0', 0.5));
    });
    biseau(ctx, pierre, 0.032, 1);
    contourEncre(ctx, pierre, { ep: 0.034, graine });
    filet(ctx, v([[xs, y1 - 0.02], [xs, y1 + 0.02]]), '#4d3a34', 0.045);
    filet(ctx, v([[xs, y1 - 0.02], [xs, y1 + 0.02]]), '#8fc5cd', 0.024);
    const cy = (y0 + y1) / 2 - 0.005;
    const H = y1 - y0 - 0.105;
    const cuves: readonly (readonly [number, number])[] = modele ? [[-l * 0.238, l * 0.43], [l * 0.238, l * 0.43]] : [[-l * 0.13, l * 0.64]];
    cuves.forEach(([x, L], i) => {
      const cuve = rectangleArrondi(x, cy, L, H, 0.055);
      remplir(ctx, cuve, assombrir(gres, 0.2));
      const pleine = !modele || i === 0;
      decouper(ctx, cuve, () => {
        if (pleine) eau(ctx, x, cy, L / 2 - 0.025, H / 2 - 0.022, graine + i, 4);
        if (!modele) {
          carotte(ctx, x - 0.2, cy + 0.05, 0.2, 0.3, graine);
          carotte(ctx, x - 0.11, cy + 0.08, 0.18, -0.2, graine + 1);
          chou(ctx, x + 0.22, cy + 0.02, 0.085, graine);
        }
        ombreInterne(ctx, cuve, 0.085, 0.65);
      });
      contourEncre(ctx, cuve, { ep: 0.024, graine });
      filet(ctx, decaler(cuve, 0.016), alpha('#fff0d0', 0.55), 0.01, true);
      if (!pleine) {
        for (let k = 0; k < 6; k++) remplir(ctx, ovale(x + 0.19 + Math.cos(k * 1.047) * 0.02, cy + 0.03 + Math.sin(k * 1.047) * 0.02, 0.007, 0.007, 1, 0, 0, 8), PALETTE.encre);
        for (let k = 0; k < 3; k++) assiette(ctx, x - 0.13 + k * 0.065, cy - 0.01, 0.105, eclaircir('#c9a27a', k * 0.12), graine + k);
      }
    });
    // Cruche de cuivre et torchon, sur la margelle.
    if (!modele) {
      pichetDe(ctx, l * 0.365, cy - 0.09, 0.085, cuivre, graine, 2.5);
      const linge = onduler(rectangle(l * 0.365, y1 - 0.075, 0.17, 0.2), 0.006, graine);
      etoffe(ctx, linge, { graine, teinte: '#efe5cc', plis: 0.6, usure: 0.1, epaisseur: 0.016, ep: 0.018 }, () => {
        for (const d of [0.05, 0.075]) filet(ctx, v([[l * 0.2, y1 - 0.075 + d], [l / 2, y1 - 0.075 + d]]), '#3f6690', 0.012);
      });
    }
  })];
}

/** Couteau d'acier pendu par le manche : lame vers +y. `genre` : tranchelard, couperet, fendoir. */
function lameDe(ctx: Ctx, x: number, y: number, L: number, W: number, acier: string, manche: string, laiton: string, genre: 'pointu' | 'carre'): void {
  const m = L * 0.36;
  const lame = genre === 'carre' ? v([[x - W / 2, y + m], [x + W / 2, y + m], [x + W / 2, y + L - 0.01], [x + W / 2 - 0.012, y + L], [x - W / 2, y + L - 0.012]])
    : courbe(v([[x - W / 2, y + m], [x - W / 2, y + L * 0.72], [x - W * 0.35, y + L]]), 4).concat(courbe(v([[x - W * 0.35, y + L], [x + W * 0.42, y + L * 0.8], [x + W / 2, y + m]]), 5));
  ombreContact(ctx, lame, 0.025, 0.5);
  remplir(ctx, lame, acier);
  // Fil de la lame : un biseau clair, d'un seul côté.
  decouper(ctx, lame, () => {
    remplir(ctx, rectangle(x + W * 0.3, y + L * 0.7, W * 0.4, L), alpha('#ffffff', 0.55));
    filet(ctx, v([[x - W * 0.2, y + m], [x - W * 0.2, y + L * 0.85]]), alpha('#5d6873', 0.55), 0.007);
  });
  contourEncre(ctx, lame, { ep: 0.015 });
  if (genre === 'carre') remplir(ctx, rond(x - W * 0.25, y + m + 0.022, 0.008, 10), PALETTE.encre);
  const poignee = rectangleArrondi(x, y + m / 2, 0.034, m, 0.012);
  remplir(ctx, poignee, manche);
  biseau(ctx, poignee, 0.009, 0.9);
  contourEncre(ctx, poignee, { ep: 0.014 });
  for (const k of [0.28, 0.68]) rivet(ctx, x, y + m * k, 0.006, laiton);
}

export function coutellerieAcier(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangleArrondi(0, 0, l - 0.01, h - 0.01, 0.02);
  return [objetMeuble(p, contour, (ctx, env) => {
    const acier = poli(p, 'acier', env, 2);
    const fer = metalBati(p, env, 3);
    const laiton = '#d9a441';
    tableau(ctx, p, env, contour, l, h, 0.045);
    const { moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
    const y0 = -h / 2;
    const manches = ['#5a3324', '#7a4a2c', '#3f2c2a'];
    if (modele === 0) {
      // Râtelier au mur : la barre tient les manches, les lames pendent devant.
      const barreY = y0 + 0.06;
      const lames: readonly (readonly [number, number, number, 'pointu' | 'carre'])[] = [[-0.265, 0.3, 0.046, 'pointu'], [-0.165, 0.27, 0.036, 'pointu'], [-0.035, 0.27, 0.115, 'carre'], [0.1, 0.33, 0.05, 'pointu'], [0.19, 0.24, 0.034, 'pointu'], [0.27, 0.2, 0.03, 'pointu']];
      lames.forEach(([x, L, W, g], i) => lameDe(ctx, x, y0 + 0.035, L, W, acier, manches[i % 3]!, laiton, g));
      latte(ctx, 0, barreY + 0.012, l - 0.03, 0.045, moulure, { graine, usure: 0, ep: 0.02 });
      decorTraverse(ctx, p, 0, barreY + 0.012, l - 0.1, 0.036, fer);
      for (const s of [-1, 1]) rivet(ctx, s * (l / 2 - 0.035), barreY + 0.012, 0.012, fer);
    } else {
      // Bloc de hêtre : les manches en sortent ; dehors, le grand couteau, le fendoir et la pierre à aiguiser.
      const bloc = rectangleArrondi(-0.17, -0.035, 0.24, 0.22, 0.018);
      ombreContact(ctx, bloc, 0.07, 0.6);
      remplir(ctx, bloc, p.nuance('#d3a266', 6));
      for (let i = 0; i < 5; i++) filet(ctx, v([[-0.28, -0.12 + i * 0.045], [-0.06, -0.115 + i * 0.043]]), alpha('#7a4c28', 0.4), 0.007);
      biseau(ctx, bloc, 0.025, 1);
      contourEncre(ctx, bloc, { ep: 0.026, graine });
      for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
        const [x, y] = [-0.24 + i * 0.07, -0.085 + j * 0.095];
        filet(ctx, v([[x - 0.022, y], [x + 0.022, y]]), PALETTE.encre, 0.018);
        const manche = rectangleArrondi(x, y + 0.018, 0.034, 0.062, 0.013);
        ombreContact(ctx, manche, 0.025, 0.55);
        remplir(ctx, manche, manches[(i + j) % 3]!);
        bomber(ctx, manche, 0.6);
        contourEncre(ctx, manche, { ep: 0.014 });
        rivet(ctx, x, y + 0.018, 0.006, laiton);
      }
      dans(ctx, 0.055, 0.115, -Math.PI / 2 + 0.05, () => lameDe(ctx, 0, -0.13, 0.36, 0.046, acier, manches[0]!, laiton, 'pointu'));
      dans(ctx, 0.17, -0.06, -0.25, () => lameDe(ctx, 0, -0.1, 0.24, 0.1, acier, manches[1]!, laiton, 'carre'));
      const queux = rectangleArrondi(0.255, 0.105, 0.05, 0.13, 0.012, 0.2);
      ombreContact(ctx, queux, 0.02, 0.5);
      remplir(ctx, queux, '#8d8b94');
      biseau(ctx, queux, 0.012, 0.9);
      contourEncre(ctx, queux, { ep: 0.016, graine });
    }
  })];
}

// ---------------------------------------------------------------- Le très riche : miroir d'argent, guéridon de marbre, cheminée sculptée

export function miroirArgent(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangleArrondi(0, 0, l, h, 0.035);
  const cy = -0.035;
  const [a, b] = [l * 0.35, h * 0.375];
  const forme = (d: number): Vec[] => (modele ? rectangleArrondi(0, cy, 2 * (a - d), 2 * (b - d), 0.07 - d * 0.5) : ovale(0, cy, a - d, b - d, 1, 0, 0, 60));
  return [brillant(objetMeuble(p, contour, (ctx, env) => {
    const argent = poli(p, 'argent', env, 2);
    tableau(ctx, p, env, contour, l, h, 0.045);
    // Fronton et pieds ciselés, puis le cadre.
    ombreContact(ctx, forme(-0.02), 0.06, 0.6);
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const [x, y] = [s * a * (modele ? 0.95 : 0.8), cy + t * b * (modele ? 0.92 : 0.8)];
      boule(ctx, x, y, 0.03, argent, graine);
      boule(ctx, x + s * 0.03, y + t * 0.02, 0.018, eclaircir(argent, 0.15), graine);
    }
    metal(ctx, forme(0), argent, graine, { ep: 0.026, relief: 0.02 });
    perles(ctx, forme(0.02), 0.05, 0.008, eclaircir(argent, 0.2));
    const glace = forme(0.042);
    remplir(ctx, glace, '#a9d0de');
    decouper(ctx, glace, () => {
      remplir(ctx, ovale(-0.06, cy + b * 0.6, a * 1.1, b * 0.6, graine, 0.05, 0, 30), '#7fafc3');
      for (const [x, w, f] of [[-0.17, 0.085, 0.75], [-0.05, 0.03, 0.6], [0.1, 0.05, 0.45]] as const) remplir(ctx, v([[x, cy + b], [x + w, cy + b], [x + w + 0.15, cy - b], [x + 0.15, cy - b]]), alpha('#ffffff', f));
    });
    ombreInterne(ctx, glace, 0.025, 0.4);
    contourEncre(ctx, glace, { ep: 0.018, graine });
    // Coquille au sommet, bouton d'améthyste.
    const haut = cy - b + 0.004;
    etoile(ctx, 0, haut + 0.012, 0.05, 8, 0.6, eclaircir(argent, 0.15), assombrir(argent, 0.3));
    gemme(ctx, 0, haut + 0.012, 0.017, '#7f5fc0', argent);
    // Peigne d'argent, boîte à poudre.
    const y = h / 2 - 0.068;
    const boite = rond(l * 0.37, y - 0.01, 0.043);
    ombreContact(ctx, boite, 0.03, 0.5);
    metal(ctx, boite, argent, graine + 1, { ep: 0.018 });
    filet(ctx, rond(l * 0.37, y - 0.01, 0.029), alpha(PALETTE.encre, 0.55), 0.008, true);
    boule(ctx, l * 0.37, y - 0.01, 0.011, eclaircir(argent, 0.3), graine);
    dans(ctx, -l * 0.355, y - 0.005, -0.25, () => {
      for (let i = 0; i < 8; i++) filet(ctx, v([[-0.042 + i * 0.012, 0], [-0.042 + i * 0.012, 0.03]]), PALETTE.encre, 0.007);
      const dos = rectangleArrondi(0, -0.012, 0.12, 0.034, 0.012);
      metal(ctx, dos, argent, graine + 2, { ep: 0.014 });
    });
  }))];
}

/** Guéridon : la dalle ronde reste libre au milieu, pour y poser une belle pièce ; trois pieds dépassent dessous. */
export function gueridonMarbre(p: Plan) {
  const { l, modele, graine } = p;
  const R = l / 2 - 0.006;
  const r = R * 0.9;
  const contour = rond(0, 0, R, 60);
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.05]);
  const [t, ve] = ([['#ece7dc', '#8f8a99'], ['#3a7d66', '#dcebc9'], ['#cf9486', '#f6e4d2']] as const)[modele]!;
  const dalle = p.nuance(p.teinte ?? t, 4, 0.03);
  return [objetMeuble(p, rond(0, 0, r, 60), (ctx, env) => {
    const or = metalBati(p, env, 3);
    for (let i = 0; i < 3; i++) {
      const c = Math.PI / 2 + (i * Math.PI * 2) / 3;
      dans(ctx, Math.cos(c) * (R - 0.055), Math.sin(c) * (R - 0.055), c, () => {
        const patte = v([[-0.06, -0.042], [0.03, -0.034], [0.055, 0], [0.03, 0.034], [-0.06, 0.042]]);
        ombreContact(ctx, patte, 0.03, 0.5);
        remplir(ctx, patte, bois);
        contourEncre(ctx, patte, { ep: 0.022, graine });
        for (const s of [-1, 1]) filet(ctx, v([[0.015, s * 0.012], [0.045, s * 0.01]]), PALETTE.encre, 0.009);
      });
    }
    const ceinture = rond(0, 0, r, 60);
    ombreContact(ctx, ceinture, 0.05, 0.55);
    remplir(ctx, ceinture, moulure);
    couronneFinie(ctx, p, rond(0, 0, r * 0.925, 60), r * 0.13, or);
    biseau(ctx, ceinture, 0.02, 1);
    contourEncre(ctx, ceinture, { ep: 0.03, graine });
    const pierre = rond(0, 0, r * 0.85, 60);
    marbre(ctx, pierre, dalle, ve, graine, { reflet: 0.5, n: 6 });
    dorure(ctx, rond(0, 0, r * 0.85, 60), or, 0.013, true);
    // Incrustation propre au modèle, à plat.
    const encre2 = modele === 1 ? '#efe4c8' : '#5b2f38';
    if (modele === 0) {
      filet(ctx, rond(0, 0, r * 0.62, 50), encre2, 0.012, true);
      etoile(ctx, 0, 0, r * 0.5, 8, 0.42, '#c98f5a', '#5b2f38', -Math.PI / 2 + Math.PI / 8);
      etoile(ctx, 0, 0, r * 0.5, 4, 0.26, '#2f6f5e', '#1f4a44');
    } else if (modele === 1) rosaceIncrustee(ctx, 0, 0, r * 0.46, '#efe4c8', '#26483f', '#c98f5a');
    else for (let i = 0; i < 12; i++) {
      const c = (i / 12) * 6.283;
      const [x, y] = [Math.cos(c) * r * 0.62, Math.sin(c) * r * 0.62];
      const q = [0, 1, 2, 3].map((k) => ({ x: x + Math.cos(c + (k * Math.PI) / 2) * (k % 2 ? 0.028 : 0.042), y: y + Math.sin(c + (k * Math.PI) / 2) * (k % 2 ? 0.028 : 0.042) }));
      remplir(ctx, q, i % 2 ? '#f3e8d6' : '#5b2f38');
      filet(ctx, q, PALETTE.encre, 0.008, true);
    }
    lustre(ctx, pierre, graine + 2, 0.22);
  })];
}

/** Cheminée de calcaire : manteau taillé en relief, colonnettes engagées, foyer de brique. Même feu que les autres : allumé, garni ou vide. */
export function chemineeCalcaire(p: Plan) {
  const { l, h, modele, graine } = p;
  const [x, y] = [l / 2, h / 2];
  const pierre = p.nuance(p.teinte ?? (modele ? '#d9cfba' : '#e6d6b2'), 1, 0.04);
  const [manteau, pilier] = [0.27, 0.3];
  const seuil = y - 0.13;
  const yf = (-y + manteau + seuil) / 2 + 0.01;
  const contour = rectangle(0, 0, l, h);
  const [creuse, saillie] = [assombrir(pierre, 0.36), eclaircir(pierre, 0.42)];
  const dalle = (ctx: Ctx, f: readonly Vec[], g: number, teinte = pierre): void => {
    remplir(ctx, f, p.nuance(teinte, 40 + g, 0.03));
    decouper(ctx, f, () => {
      for (let i = 0; i < 26; i++) remplir(ctx, ovale((hacher(graine, g, i) - 0.5) * l, (hacher(graine, g, i, 1) - 0.5) * h, 0.014 + 0.014 * hacher(i, g), 0.007, i, 0.2, 0.3, 10), alpha(i % 2 ? '#a08a66' : '#fff8e4', 0.35));
    });
    biseau(ctx, f, 0.026, 0.95);
    contourEncre(ctx, f, { ep: 0.026, graine: graine + g });
  };
  return [
    objetMeuble(p, contour, (ctx, env) => {
      remplir(ctx, contour, '#3a2a2a');
      const ame = rectangle(0, (-y + manteau + seuil) / 2, l - 2 * pilier + 0.04, seuil + y - manteau + 0.06);
      carreaux(ctx, ame, { teinte: '#8a5340', taille: 0.09, decale: true, graine });
      remplir(ctx, ovale(0, yf, l * 0.28, 0.23, graine, 0.15), alpha('#241a1e', 0.65));
      ombreInterne(ctx, ame, 0.16, 0.75);
      litDeFeu(ctx, p.feu, ame, 0, yf, l * 0.24, 0.17, graine, 60, env.eteint);
      buchePour(ctx, p.feu, -l * 0.05, yf - 0.09, l * 0.36, 0.05, graine + 1, 0.11);
      buchePour(ctx, p.feu, l * 0.05, yf + 0.09, l * 0.36, -0.05, graine + 2, 0.11);
      buchePour(ctx, p.feu, 0.01, yf, l * 0.28, 0.32, graine + 3, 0.095);
      if (!env.eteint && !p.feu) {
        flammes(ctx, 0, yf, 0.25, 0.185, graine, env.temps);
        flammes(ctx, -l * 0.15, yf + 0.015, 0.16, 0.135, graine + 5, env.temps + 1);
        flammes(ctx, l * 0.15, yf - 0.01, 0.16, 0.135, graine + 8, env.temps + 2.3);
      }
      for (const s of [-1, 1]) {
        const c = s * (l / 2 - pilier - 0.1);
        ferrure(ctx, c, yf + 0.02, 0.38, 0.032, { angle: Math.PI / 2, graine });
        boule(ctx, c, yf + 0.21, 0.038, TEINTES.fer, graine);
      }
      // Seuil de grandes dalles.
      const n = 5;
      for (let i = 0; i < n; i++) dalle(ctx, rectangleArrondi(((i + 0.5) / n - 0.5) * l, (seuil + y) / 2, l / n - 0.008, y - seuil, 0.015), i, assombrir(pierre, 0.07));
      // Jambages et leurs colonnettes jumelles, chapiteaux à feuilles.
      const [j0, j1] = [-y + manteau, seuil + 0.05];
      for (const s of [-1, 1]) {
        const cx = s * (x - pilier / 2);
        const jambage = rectangleArrondi(cx, (j0 + j1) / 2, pilier, j1 - j0, 0.02);
        ombreContact(ctx, jambage, 0.06, 0.55);
        dalle(ctx, jambage, 10 + s);
        filet(ctx, rectangleArrondi(cx, (j0 + j1) / 2 - 0.02, pilier - 0.08, j1 - j0 - 0.1, 0.02), alpha(creuse, 0.75), 0.014, true);
        for (const d of [-1, 1]) {
          const [qx, qy] = [cx + d * 0.066, j1 - 0.085];
          ombreContact(ctx, rond(qx, qy, 0.066), 0.03, 0.5);
          fleuron(ctx, qx, qy, 0.082, 8, PALETTE.encre, PALETTE.encre);
          fleuron(ctx, qx, qy, 0.07, 8, saillie, creuse);
          const fut = rond(qx, qy, 0.04);
          remplir(ctx, fut, pierre);
          bomber(ctx, fut, 0.6);
          filet(ctx, fut, PALETTE.encre, 0.014, true);
        }
        // Rosace en creux au-dessus.
        etoile(ctx, cx, (j0 + j1) / 2 - 0.075, 0.075, modele ? 4 : 8, modele ? 0.36 : 0.5, saillie, creuse);
      }
      // Manteau : corniche, frise en relief, armes au milieu.
      const tablette = rectangle(0, -y + manteau / 2, l, manteau);
      ombreContact(ctx, tablette, 0.09, 0.6);
      dalle(ctx, tablette, 20);
      suieDuFond(ctx, 0, -y + manteau, 0.3);
      const yc = -y + 0.045;
      for (const d of [0.032, 0.055]) filet(ctx, v([[-x + 0.02, yc + d], [x - 0.02, yc + d]]), alpha(creuse, 0.85), 0.01);
      perles(ctx, v([[-x + 0.05, -y + manteau - 0.03], [x - 0.05, -y + manteau - 0.03]]), 0.05, 0.014, saillie);
      const ym = -y + 0.165;
      if (modele === 0) for (const s of [-1, 1]) {
        rinceau(ctx, s * 0.19, ym + 0.012, s * (x - 0.09), ym + 0.012, 0.075, 7, creuse, creuse, false);
        rinceau(ctx, s * 0.19, ym, s * (x - 0.09), ym, 0.075, 7, pierre, saillie);
      }
      else for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
        const cx = s * (0.235 + i * ((x - 0.33) / 5));
        const arche = [...arc(cx, ym - 0.005, 0.054, 0.056, Math.PI, Math.PI * 2, 12), { x: cx + 0.054, y: ym + 0.056 }, { x: cx - 0.054, y: ym + 0.056 }];
        remplir(ctx, arche, creuse);
        ombreInterne(ctx, arche, 0.03, 0.5);
        filet(ctx, arche, PALETTE.encre, 0.013, true);
        fleuron(ctx, cx, ym + 0.012, 0.03, 4, saillie, pierre, 0.785);
      }
      const ecu = v([[-0.115, -0.1], [0.115, -0.1], [0.115, 0.01], [0.08, 0.07], [0, 0.105], [-0.08, 0.07], [-0.115, 0.01]]).map((q) => ({ x: q.x, y: q.y + ym - 0.005 }));
      ombreContact(ctx, ecu, 0.05, 0.6);
      remplir(ctx, ecu, eclaircir(pierre, 0.22));
      biseau(ctx, ecu, 0.02, 1);
      contourEncre(ctx, ecu, { ep: 0.022, graine });
      lys(ctx, 0.004, ym - 0.004, 0.066, creuse, false);
      lys(ctx, 0, ym - 0.012, 0.066, saillie);
      for (const s of [-1, 1]) bougie(ctx, s * (x - 0.05 - 0.03), -y + 0.075, graine + s);
      patine(ctx, contour, p, 0.05);
      contourEncre(ctx, contour, { ep: 0.04, graine });
    }, () => [eclairage(p, 0, yf + 0.08)]),
  ];
}

// ---------------------------------------------------------------- L'orfèvrerie : aiguière et nef

export function aiguiereArgent(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangleArrondi(0, 0, l, h, 0.05);
  return [brillant(objetMeuble(p, contour, (ctx, env) => {
    const argent = poli(p, 'argent', env, 2);
    const or = poli(p, 'or', env, 3);
    tableau(ctx, p, env, contour, l, h, 0.05);
    // Bassin : godrons, marli gravé, eau claire.
    const [bx, by, r] = [-l * 0.135, 0.005, h * 0.4];
    const n = modele ? 16 : 40;
    const bord = Array.from({ length: n * 6 }, (_, i) => {
      const t = (i / (n * 6)) * Math.PI * 2;
      const k = modele ? r * (0.93 + 0.07 * Math.abs(Math.sin((t * n) / 2))) : r;
      return { x: bx + Math.cos(t) * k * 1.12, y: by + Math.sin(t) * k };
    });
    const e = (k: number): Vec[] => ovale(bx, by, r * 1.12 * k, r * k, 1, 0.002, 0, 52);
    ombreContact(ctx, bord, 0.05, 0.55);
    metal(ctx, bord, argent, graine, { ep: 0.024, relief: 0.018 });
    if (modele) for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      filet(ctx, v([[bx + Math.cos(t) * r * 0.85, by + Math.sin(t) * r * 0.76], [bx + Math.cos(t) * r * 1.03, by + Math.sin(t) * r * 0.92]]), alpha(PALETTE.encre, 0.55), 0.009);
    } else perles(ctx, e(0.87), 0.05, 0.0085, or);
    decouper(ctx, e(0.73), () => eau(ctx, bx, by, r * 0.84, r * 0.75, graine));
    ombreInterne(ctx, e(0.73), 0.04, 0.5);
    filet(ctx, e(0.73), PALETTE.encre, 0.014, true);
    filet(ctx, e(0.77), or, 0.01, true);
    // Aiguière : panse, long bec vers le bassin, anse en crosse, couvercle à bouton d'or.
    const [ax, ay] = [l * 0.27, -0.045];
    dans(ctx, ax, ay, Math.PI + 0.12, () => {
      barre(ctx, courbe(v([[-0.05, -0.02], [-0.13, -0.055], [-0.165, 0.01], [-0.12, 0.05], [-0.105, 0.02]]), 7), argent, 0.022);
      const bec = v([[0.05, -0.034], [0.13, -0.02], [0.185, -0.016], [0.2, 0], [0.185, 0.016], [0.13, 0.02], [0.05, 0.034]]);
      ombreContact(ctx, bec, 0.03, 0.5);
      metal(ctx, bec, argent, graine + 2, { ep: 0.018 });
      const panse = ovale(0, 0, 0.112, 0.1, 1, 0.003, 0, 44);
      ombreContact(ctx, panse, 0.05, 0.6);
      metal(ctx, panse, argent, graine + 3, { ep: 0.02, relief: 0.014 });
      filet(ctx, ovale(0, 0, 0.082, 0.073, 1, 0.003, 0, 40), or, 0.012, true);
      const col = ovale(0, 0, 0.054, 0.049, 1, 0.003, 0, 34);
      metal(ctx, col, eclaircir(argent, 0.2), graine + 4, { ep: 0.012, relief: 0.008 });
      boule(ctx, 0, 0, 0.022, or, graine);
    });
    // Linge à essuyer les mains, plié devant.
    const [tx, ty] = [l * 0.285, h * 0.25];
    lingePlie(ctx, tx, ty, 0.2, 0.115, '#f3ebd8', graine, -0.08);
    dans(ctx, tx, ty, -0.08, () => {
      if (modele) {
        for (const u of [-0.062, 0, 0.062]) fleuron(ctx, u, -0.012, 0.022, 6, '#27549a', '#d9a441');
      } else for (const u of [-0.075, -0.06]) filet(ctx, v([[u, -0.05], [u, 0.05]]), '#a8322e', 0.01);
    });
  }))];
}

/** Nef de table : un navire d'or posé sur sa nappe, coque pontée, gaillards, voile d'argent gonflée. */
export function nefOr(p: Plan) {
  const { l, h, modele, graine } = p;
  const contour = rectangleArrondi(0, 0, l, h, 0.05);
  return [brillant(objetMeuble(p, contour, (ctx, env) => {
    const or = poli(p, 'or', env, 2);
    const argent = poli(p, 'argent', env, 3);
    tableau(ctx, p, env, contour, l, h, 0.055);
    // Nappe de velours galonnée.
    const [nl, nh] = [l - 0.15, h - 0.15];
    const nappe = rectangleArrondi(0, 0, nl, nh, 0.02);
    ombreContact(ctx, nappe, 0.03, 0.45);
    velours(ctx, nappe, p.nuance(modele ? '#27468a' : '#8a1f38', 5, 0.04), graine, 0.15);
    galonner(ctx, 0, 0, nl - 0.01, nh - 0.01, 0.036, modele ? '#1b2f60' : '#5c1428', '#e3b554');
    contourEncre(ctx, nappe, { ep: 0.02, graine });
    // Socle : quatre lions couchés aux angles, réduits à des boules, et vagues d'argent.
    for (const s of [-1, 1]) for (const t of [-1, 1]) boule(ctx, s * 0.27, t * 0.175, 0.03, or, graine);
    const L = 0.385;
    const W = 0.155;
    const coque = courbe(v([[-L, -0.052], [-L * 0.7, -W * 0.92], [0, -W], [L * 0.55, -W * 0.82], [L * 1.02, 0], [L * 0.55, W * 0.82], [0, W], [-L * 0.7, W * 0.92], [-L, 0.052]]), 7);
    const vague = decaler(coque, 0.034).map((q, i) => ({ x: q.x + Math.cos(i * 1.3) * 0.005, y: q.y + Math.sin(i * 1.3) * 0.005 }));
    ombreContact(ctx, vague, 0.06, 0.55);
    metal(ctx, vague, argent, graine + 7, { ep: 0.018, relief: 0.01 });
    // Beaupré.
    barre(ctx, v([[L * 0.85, 0], [L * 1.22, 0]]), or, 0.018);
    ombreContact(ctx, coque, 0.03, 0.5);
    metal(ctx, coque, or, graine, { ep: 0.018, relief: 0.014 });
    const pont = decaler(coque, -0.036);
    remplir(ctx, pont, assombrir(or, 0.22));
    decouper(ctx, pont, () => {
      for (let i = -4; i <= 4; i++) filet(ctx, v([[-L, i * 0.028], [L, i * 0.028]]), alpha(PALETTE.encre, 0.45), 0.006);
      remplir(ctx, rectangle(-0.05, 0, 0.42, 0.13), alpha(or, 0.4));
    });
    ombreInterne(ctx, pont, 0.03, 0.4);
    filet(ctx, pont, PALETTE.encre, 0.01, true);
    // Pierres le long du bordage.
    const pierres = modele ? ['#bf2440', '#1f9a66'] : ['#2b58bd', '#1f9a66'];
    for (const s of [-1, 1]) for (const [i, u] of [-0.62, -0.31, 0, 0.31].entries()) gemme(ctx, u * L, s * W * [0.83, 0.87, 0.88, 0.84][i]!, 0.0115, pierres[i % 2]!, or);
    // Gaillard d'arrière crénelé, gaillard d'avant.
    const arriere = rectangleArrondi(-L * 0.8, 0, 0.12, 0.18, 0.014);
    const avant = v([[L * 0.52, -0.08], [L * 0.86, 0], [L * 0.52, 0.08]]);
    for (const [f, g] of [[arriere, 1], [avant, 2]] as const) {
      ombreContact(ctx, f, 0.04, 0.6);
      metal(ctx, f, eclaircir(or, 0.12), graine + g, { ep: 0.015, relief: 0.01 });
      filet(ctx, decaler(f, -0.018), alpha(PALETTE.encre, 0.6), 0.008, true);
    }
    for (const t of [-1, 0, 1]) boule(ctx, -L * 0.8 - 0.048, t * 0.07, 0.016, eclaircir(or, 0.2), graine);
    gemme(ctx, -L * 0.76, 0, 0.026, pierres[0]!, or);
    // Voile gonflée vers l'avant, vergue, mât, haubans.
    const voile = (mx: number, H: number, B: number, g: number): void => {
      for (const t of [-1, 1]) for (const d of [-0.05, 0.0]) filet(ctx, v([[mx, 0], [mx + d - 0.02, t * W * 0.86]]), alpha(PALETTE.encre, 0.75), 0.007);
      const f = [...courbe(v([[mx, -H], [mx + B * 0.72, -H * 0.72], [mx + B, 0], [mx + B * 0.72, H * 0.72], [mx, H]]), 7), ...courbe(v([[mx, H], [mx + B * 0.16, 0], [mx, -H]]), 6)];
      ombreContact(ctx, f, 0.05, 0.55);
      metal(ctx, f, eclaircir(argent, 0.2), graine + g, { ep: 0.016, relief: 0.01 });
      decouper(ctx, f, () => {
        for (const k of [-0.6, -0.2, 0.2, 0.6]) filet(ctx, courbe(v([[mx, k * H], [mx + B * 0.6, k * H * 0.88], [mx + B * 1.1, k * H * 0.7]]), 5), alpha(PALETTE.encre, 0.28), 0.007);
      });
      if (B > 0.1) lys(ctx, mx + B * 0.58, 0, 0.05, or);
      barre(ctx, v([[mx, -H - 0.014], [mx, H + 0.014]]), or, 0.018);
      for (const t of [-1, 1]) boule(ctx, mx, t * (H + 0.014), 0.012, or, g);
      boule(ctx, mx, 0, 0.026, eclaircir(or, 0.18), graine);
    };
    if (modele) {
      voile(-0.145, 0.165, 0.11, 11);
      voile(0.045, 0.2, 0.145, 12);
    } else voile(-0.07, 0.215, 0.19, 11);
    // Flamme au grand mât.
    const mx = modele ? 0.045 : -0.07;
    const flamme = courbe(v([[mx - 0.01, -0.012], [mx - 0.07, -0.026], [mx - 0.135, -0.008], [mx - 0.07, 0.006], [mx - 0.01, 0.012]]), 5);
    remplir(ctx, flamme, modele ? '#bf2440' : '#27549a');
    filet(ctx, flamme, PALETTE.encre, 0.011, true);
    cylindre(ctx, flamme, 0.25);
    boule(ctx, mx, 0, 0.018, eclaircir(or, 0.3), graine);
  }))];
}
