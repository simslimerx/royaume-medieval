import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, brins, etoffe, filet, latte, onduler, rondin } from '../meubles/outils';
import { caisse, jarre } from '../mobilier/marchandises';
import { roue } from '../mobilier/marche';
import { accessoire, bosse, sac } from '../mobilier/outils';
import { dessinerAne, ombreAne } from '../nature/animaux';
import { POSE_REPOS } from '../nature/deplacement';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ombreContact, ombreInterne, ombreVolume } from '../volume';
import { creerOutil } from './outillage';
import { CORDE, bout, dansRepere, objet, v } from './outils';

/**
 * La halte du marchand ambulant : sa charrette bâchée, son âne dételé qui mange, et ses marchandises étalées sur une toile. Il ne
 * vend que le jour, mais on peut le voir arriver à l'aube : rien n'éclaire. Les clients viennent du côté +y.
 */

/** Place qu'elle prend autour de son centre (m), brancards et client compris : à trouver libre avant de l'installer. */
export const EMPRISE_HALTE = { x0: -2.1, y0: -2.8, x1: 2.7, y1: 2 } as const;
/** Où se tient le marchand, derrière sa toile, tourné vers les clients ; et où s'arrête un client. */
export const PLACE_MARCHAND = { x: 0.3, y: -0.22, angle: Math.PI / 2 } as const;
export const PLACE_CLIENT = { x: 0.1, y: 1.62, angle: -Math.PI / 2 } as const;

const CHARRETTE = { x: -1.15, y: -1.05, angle: 0.07 };
const BOIS = '#94643c';
const ANE = { x: 1.45, y: -0.95, angle: 0.16 };
const TOILE = { x: -0.35, y: 0.72, l: 2.7, h: 1.12 };

/** Un objet posé sur la toile : son pied, sa hauteur, son dessin. */
interface Marchandise {
  x: number;
  y: number;
  a: number;
  b: number;
  haut: number;
  peindre: (ctx: Ctx, g: number) => void;
}

/** Rouleaux de drap, l'un contre l'autre. */
function rouleaux(ctx: Ctx, g: number): void {
  ['#9c3f36', '#3f6a8c', '#c79a3c', '#5f7f56'].forEach((c, i) => {
    const y = (i - 1.5) * 0.125;
    const f = rectangleArrondi((hacher(g, i) - 0.5) * 0.05, y, 0.5, 0.118, 0.04);
    bosse(ctx, f, varierDe(c, hacher(g, i, 1), 0.5, 0.08), g + i, { ep: 0.02, ombre: 0.03 });
    const x = (hacher(g, i) - 0.5) * 0.05 + 0.25;
    remplir(ctx, ovale(x, y, 0.022, 0.05, g, 0, 0, 12), eclaircir(c, 0.45));
    filet(ctx, ovale(x, y, 0.012, 0.028, g, 0, 0, 10), assombrir(c, 0.4), 0.008, true);
    filet(ctx, v([-0.12, y - 0.055], [-0.115, y + 0.055]), alpha('#f0e2c0', 0.9), 0.016);
  });
}
/** Pains de cire et bougies, dans une caissette. */
function bougies(ctx: Ctx, g: number): void {
  caisse(ctx, 0, 0, 0.42, 0.3, 0, '#b0824a', g, () => {
    for (let i = 0; i < 8; i++) {
      const y = -0.1 + (i % 4) * 0.066;
      const x = i < 4 ? -0.085 : 0.085;
      filet(ctx, v([x - 0.06, y], [x + 0.06, y]), PALETTE.encre, 0.05);
      filet(ctx, v([x - 0.06, y], [x + 0.06, y]), '#f3e3b4', 0.034);
      filet(ctx, v([x + 0.06, y], [x + 0.08, y]), '#6a5a48', 0.01);
    }
  });
}

const MARCHANDISES: readonly Marchandise[] = [
  { x: -1.32, y: 0.62, a: 0.27, b: 0.26, haut: 0.14, peindre: rouleaux },
  { x: -0.76, y: 0.52, a: 0.16, b: 0.16, haut: 0.34, peindre: (ctx, g) => jarre(ctx, 0, 0, 0.17, '#b5683f', g, 0.3) },
  { x: -0.68, y: 0.93, a: 0.12, b: 0.12, haut: 0.24, peindre: (ctx, g) => jarre(ctx, 0, 0, 0.125, '#7d8a6a', g, 1.2) },
  { x: -0.22, y: 0.62, a: 0.21, b: 0.15, haut: 0.16, peindre: bougies },
  { x: 0.28, y: 0.55, a: 0.17, b: 0.15, haut: 0.26, peindre: (ctx, g) => sac(ctx, 0, 0, 0.185, 0.4, g, '#eef0f0') },
  { x: 0.63, y: 0.66, a: 0.17, b: 0.15, haut: 0.26, peindre: (ctx, g) => sac(ctx, 0, 0, 0.18, 1.2, g, '#b98a45') },
];

/** Bâche tendue sur trois arceaux, rayée, nouée aux ridelles ; ouverte à l'arrière sur le chargement. */
function charretteBachee(ctx: Ctx, g: number): void {
  const [l, h] = [1.06, 1.62];
  const bois = varierDe(BOIS, hacher(g, 1), hacher(g, 2), 0.1);
  const plancher = rectangle(0, 0, l, h);
  ombreContact(ctx, plancher, 0.2, 0.45);
  // Brancards au repos sur une béquille, vers l'avant (-y).
  for (const s of [-1, 1]) rondin(ctx, s * 0.36, -1.18, 0.95, 0.075, eclaircir(bois, 0.12), { angle: Math.PI / 2 + s * 0.05, graine: g + s });
  rondin(ctx, 0, -1.5, 0.84, 0.07, eclaircir(bois, 0.2), { graine: g + 4 });
  latte(ctx, 0, 0.05, 1.52, 0.12, assombrir(bois, 0.25), { graine: g + 5, ep: 0.028 });
  for (const s of [-1, 1]) roue(ctx, s * 0.69, 0.05, 0.13, 0.48, bois, g + 7 + s, s);
  remplir(ctx, plancher, assombrir(bois, 0.45));
  ombreInterne(ctx, plancher, 0.14, 0.5);
  contourEncre(ctx, plancher, { ep: 0.036, graine: g });
  // Ce qu'on devine au fond, à l'arrière.
  caisse(ctx, -0.24, 0.6, 0.42, 0.3, 0.05, '#b0824a', g + 11);
  sac(ctx, 0.25, 0.6, 0.19, 0.8, g + 12);
  for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.02), 0, h + 0.06, 0.085, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: g + 14 + s, ep: 0.028, relief: 1 });
  const bache = onduler(rectangleArrondi(0, -0.2, l + 0.16, h - 0.36, 0.07), 0.018, g, 0.12);
  etoffe(ctx, bache, { graine: g, teinte: '#e4d3ab', teinte2: '#a9473a', motif: 'rayures', pas: 0.19, plis: 0.5, usure: 0.4, epaisseur: 0.06, ep: 0.034 });
  ctx.save();
  tracer(ctx, bache);
  ctx.clip();
  // Le dos rond de la bâche : claire au faîte, sombre sur les flancs ; chaque arceau la soulève.
  const flanc = ctx.createLinearGradient(-l / 2 - 0.08, 0, l / 2 + 0.08, 0);
  for (const [t, c] of [[0, alpha(PALETTE.fondOmbre, 0.28)], [0.36, alpha(PALETTE.jour, 0.34)], [0.6, alpha(PALETTE.jour, 0)], [1, alpha(PALETTE.fondOmbre, 0.52)]] as const) flanc.addColorStop(t, c);
  ctx.fillStyle = flanc;
  ctx.fillRect(-1, -1.2, 2, 2.2);
  for (const y of [-0.74, -0.2, 0.34]) {
    filet(ctx, v([-0.62, y + 0.035], [0, y + 0.045], [0.62, y + 0.035]), alpha(PALETTE.fondOmbre, 0.3), 0.07);
    filet(ctx, v([-0.62, y], [0, y + 0.01], [0.62, y]), alpha('#fff8e4', 0.5), 0.032);
  }
  ctx.restore();
  for (const s of [-1, 1]) for (const y of [-0.72, -0.2, 0.33]) {
    filet(ctx, v([s * 0.57, y], [s * 0.64, y + 0.05]), PALETTE.encre, 0.038);
    filet(ctx, v([s * 0.57, y], [s * 0.64, y + 0.05]), CORDE, 0.02);
  }
}

/** La halte entière, centrée sur (0, 0). `temps` (s) : fait remuer l'âne ; à laisser de côté pour une image fixe. */
export function creerHalteMarchand(graine: number, o: { temps?: number } = {}): ObjetScene[] {
  const t = o.temps ?? 0.6;
  // Il mange, relève la tête, regarde autour.
  const cycle = (t / 9 + hacher(graine, 3)) % 1;
  const haut = Math.max(0, Math.min(1, Math.sin(cycle * 6.283) * 3 - 1.4));
  const pose = { ...POSE_REPOS, t, broute: 1 - haut, regard: 0.22 * Math.sin(t * 0.5) * haut };
  const toile = onduler(rectangle(TOILE.x, TOILE.y, TOILE.l, TOILE.h, -0.02), 0.025, graine, 0.14);
  const piquet = { x: 2.38, y: -1.42 };
  return [
    // Une toile à terre, des poteries, des outils : bas, on passe devant.
    objet('exterieurBas', (ctx, env) => {
      brins(ctx, Array.from({ length: 46 }, (_, i) => ({ x: 2.2 + (hacher(graine, i, 1) - 0.5) * 0.6, y: -0.82 + (hacher(graine, i, 2) - 0.5) * 0.46, a: hacher(graine, i, 4) * 6.283 })), '#c9b45c', graine, 0.17);
      etoffe(ctx, toile, { graine, teinte: '#7f3b36', teinte2: '#c89a4a', motif: 'rayures', pas: 0.34, plis: 0.6, usure: 0.45, epaisseur: 0.025, ep: 0.028 });
      filet(ctx, rectangle(TOILE.x, TOILE.y, TOILE.l - 0.16, TOILE.h - 0.16, -0.02), alpha('#e8c878', 0.75), 0.022, true);
      MARCHANDISES.forEach((m, i) => dansRepere(ctx, m.x, m.y, (hacher(graine, i, 5) - 0.5) * 0.16, () => m.peindre(ctx, graine + i * 7)));
      ([['hache', -0.18, 1.05, 0.12], ['faucille', 0.42, 1.06, -0.25], ['marteau', 0.8, 1.02, 1.35]] as const).forEach(([type, x, y, a], i) => dansRepere(ctx, x, y, a, () => creerOutil(type, graine + i, { matiere: 'fer' })[0]!.dessiner(ctx, { ...env, climat: undefined }), 0.62));
      accessoire(ctx, env, 'tonneau', 1.42, 0.66, 1, 0.82, graine + 3, 0);
      caisse(ctx, 1.44, 1.2, 0.5, 0.38, 0.14, '#a9793f', graine + 4);
      bout(ctx, piquet.x, piquet.y, 0.055, '#9b7448', graine);
    }, {
      emprise: { x0: -2.1, y0: -1.8, x1: 2.75, y1: 1.7 }, graine, neige: { force: 0.75 },
      ombre(ctx, env) {
        for (const [i, m] of MARCHANDISES.entries()) ombreVolume(ctx, ovale(m.x, m.y, m.a, m.b, graine + i, 0.03, 0, 14), m.haut, env);
        ombreVolume(ctx, ovale(1.42, 0.66, 0.27, 0.27, 1, 0, 0, 18), 0.7, env);
        ombreVolume(ctx, rectangle(1.44, 1.2, 0.5, 0.38, 0.14), 0.34, env);
        ombreVolume(ctx, rectangle(piquet.x, piquet.y, 0.07, 0.07), 0.8, env);
      },
    }),
    objet('exterieurHaut', (ctx) => dansRepere(ctx, CHARRETTE.x, CHARRETTE.y, CHARRETTE.angle, () => charretteBachee(ctx, graine)), {
      emprise: { x0: -2.3, y0: -2.95, x1: 0.1, y1: 0.1 }, graine: graine + 1,
      ombre(ctx, env) {
        const en = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: CHARRETTE.x + p.x * Math.cos(CHARRETTE.angle) - p.y * Math.sin(CHARRETTE.angle), y: CHARRETTE.y + p.x * Math.sin(CHARRETTE.angle) + p.y * Math.cos(CHARRETTE.angle) }));
        ombreVolume(ctx, en(rectangle(0, -0.2, 1.1, 1.24)), 1.65, env);
        ombreVolume(ctx, en(rectangle(0, 0.6, 1.06, 0.42)), 0.9, env);
        for (const s of [-1, 1]) ombreVolume(ctx, en(rectangle(s * 0.69, 0.05, 0.13, 0.88)), 0.95, env);
        ombreVolume(ctx, en(rectangle(0, -1.5, 0.84, 0.07)), 0.5, env);
      },
    }),
    objet('exterieurBas', (ctx, env) => {
      // La longe, de l'anneau du licol au piquet.
      const m = { x: ANE.x + 0.86, y: ANE.y + 0.08 };
      const longe = v([m.x, m.y], [(m.x + piquet.x) / 2 + 0.1, (m.y + piquet.y) / 2 + 0.06], [piquet.x, piquet.y]);
      filet(ctx, longe, PALETTE.encre, 0.034);
      filet(ctx, longe, CORDE, 0.018);
      dansRepere(ctx, ANE.x, ANE.y, ANE.angle, () => dessinerAne(ctx, env, graine, pose));
    }, {
      emprise: { x0: 0.2, y0: -1.8, x1: 2.75, y1: 0 }, graine: graine + 2, neige: false,
      ombre: (ctx, env) => dansRepere(ctx, ANE.x, ANE.y, 0, () => ombreAne(ctx, env, pose)),
    }),
  ];
}
