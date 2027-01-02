import type { Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plan, etoffe, filet, leLong, objetMeuble, onduler, patine, plateau } from './outils';
import { FER, cercle, couronne, cuve, douelles, drapDeBain, eau, mousse, oreille, savon, vapeur } from './tonnellerie';
import { pichet } from './vaisselle';

/** Bains, du seau du paysan à la baignoire du marchand (le baquet est dans la tonnellerie). */

/** Récipient de douelles au bord mince, centré en (0, 0). Renvoie le rayon de l'eau. */
function cuvette(ctx: Ctx, r: number, bois: string, cerclage: string, graine: number, n: number): number {
  const dehors = couronne(r, r, 0, graine);
  douelles(ctx, r, r, 0, 0.032, n, bois, graine, 1);
  cercle(ctx, r, r, 0.007, 0.021, cerclage, graine);
  douelles(ctx, r, r, 0.03, 0.056, n, eclaircir(bois, 0.25), graine, 0.3);
  douelles(ctx, r, r, 0.056, 0.076, n, assombrir(bois, 0.35), graine, -0.9);
  eau(ctx, 0, 0, r - 0.07, r - 0.07, graine + 4);
  contourEncre(ctx, dehors, { ep: 0.028, graine });
  return r - 0.07;
}

export function seau(p: Plan) {
  const { l, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#a5774a', '#94693f', '#b0834f'][modele]!, 1, 0.13);
  const r = l / 2 - 0.008;
  return [
    objetMeuble(p, couronne(r, r, 0, graine), (ctx) => {
      // Cerclé d'osier et non de fer : c'est le seau du paysan.
      cuvette(ctx, r, bois, p.nuance('#7d5a34', 2), graine, 12);
      patine(ctx, couronne(r, r, 0, graine), p, 0.14);
      // Anse de corde rabattue.
      const tour = modele === 2 ? Math.PI : 0.3 * (p.tirage(3) - 0.5);
      const anse = Array.from({ length: 15 }, (_, i) => {
        const a = tour + (i / 14) * Math.PI;
        const k = r * 0.93 * (1 - 0.13 * Math.sin((i / 14) * Math.PI));
        return { x: Math.cos(a) * k, y: Math.sin(a) * k };
      });
      polyligneEncre(ctx, anse, { ep: 0.036, graine });
      polyligneEncre(ctx, anse, { ep: 0.02, graine, couleur: '#d8bd84', tremblement: 0 });
      ctx.strokeStyle = alpha(PALETTE.encreDouce, 0.8);
      ctx.lineWidth = 0.007;
      ctx.beginPath();
      anse.forEach((q) => {
        ctx.moveTo(q.x - 0.008, q.y - 0.006);
        ctx.lineTo(q.x + 0.008, q.y + 0.006);
      });
      ctx.stroke();
      for (const q of [anse[0]!, anse[14]!]) {
        const noeud = ovale(q.x, q.y, 0.021, 0.018, graine, 0.06, 0, 14);
        remplir(ctx, noeud, '#d8bd84');
        bomber(ctx, noeud, 0.5);
        contourEncre(ctx, noeud, { ep: 0.012, graine });
      }
      if (modele === 1) louche(ctx, -r * 0.2, -r * 0.12, 0.24, -0.75 + (p.tirage(4) - 0.5) * 0.4, p.nuance('#c79a62', 5), graine);
      if (modele === 2) {
        const chiffon = p.nuance('#c9bb95', 6, 0.08);
        const forme = onduler([{ x: -0.07, y: r * 0.25 }, { x: 0.045, y: r * 0.18 }, { x: 0.07, y: r * 0.95 }, { x: 0.03, y: r + 0.005 }, { x: -0.05, y: r * 0.98 }, { x: -0.085, y: r * 0.9 }], 0.012, graine, 0.04);
        ctx.save();
        ctx.rotate(-0.35 + p.tirage(7) * 0.7);
        etoffe(ctx, forme, { graine, teinte: chiffon, plis: 0.9, usure: 0.6, epaisseur: 0.018, ep: 0.018 }, () => {
          for (const d of [0.62, 0.7]) filet(ctx, [{ x: -0.2, y: r * d }, { x: 0.2, y: r * d }], alpha('#a3563c', 0.85), 0.012);
          filet(ctx, [{ x: -0.2, y: r * 0.82 }, { x: 0.2, y: r * 0.8 }], alpha(PALETTE.jour, 0.7), 0.02);
        });
        ctx.restore();
      }
    }),
  ];
}

/** Louche de bois posée en travers du bord. */
function louche(ctx: Ctx, x: number, y: number, l: number, angle: number, bois: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const manche = [{ x: 0.03, y: 0 }, { x: l * 0.92, y: 0 }];
  filet(ctx, manche.map((q) => ({ x: q.x, y: q.y + 0.014 })), alpha(PALETTE.fondOmbre, 0.4), 0.036);
  filet(ctx, manche, PALETTE.encre, 0.04);
  filet(ctx, manche, bois, 0.022);
  const tete = ovale(0, 0, 0.056, 0.052, graine, 0.03, 0, 24);
  ombreContact(ctx, tete, 0.025, 0.5);
  remplir(ctx, tete, bois);
  bomber(ctx, tete, 0.4);
  contourEncre(ctx, tete, { ep: 0.017, graine });
  const creux = ovale(0, 0, 0.037, 0.034, graine, 0.03, 0, 20);
  remplir(ctx, creux, '#5aa3bd');
  ombreInterne(ctx, creux, 0.018, 0.5);
  filet(ctx, creux, alpha(PALETTE.encre, 0.8), 0.01, true);
  ctx.restore();
}

export function bassine(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 1 && p.teinte) || ['#a9743f', '#a9743f', '#956239'][modele]!, 1, 0.12);
  const fer = p.nuance(FER, 2, 0.08);
  if (modele === 1) {
    // Terre cuite : lèvre épaisse, intérieur vernissé, frise peinte.
    const terre = p.nuance(p.teinte ?? '#bd6a42', 1, 0.09);
    const r = l / 2 - 0.012;
    const dehors = ovale(0, 0, r, r, graine, 0.012, 0, 52);
    return [
      objetMeuble(p, dehors, (ctx) => {
        for (const s of [-1, 1]) {
          const anse = rectangleArrondi(s * (r - 0.012), 0, 0.045, 0.13, 0.02);
          remplir(ctx, anse, assombrir(terre, 0.12));
          contourEncre(ctx, anse, { ep: 0.022, graine });
        }
        remplir(ctx, dehors, terre);
        bomber(ctx, dehors, 0.45);
        contourEncre(ctx, dehors, { ep: 0.03, graine });
        ctx.strokeStyle = '#f0dcae';
        ctx.lineWidth = 0.012;
        ctx.beginPath();
        leLong(ovale(0, 0, r - 0.033, r - 0.033, graine, 0.012, 0, 52), 0.042, (x, y, a) => {
          for (const d of [-1, 1]) {
            ctx.moveTo(x - Math.sin(a) * 0.014 * d, y + Math.cos(a) * 0.014 * d);
            ctx.lineTo(x + Math.cos(a) * 0.02 - Math.sin(a) * -0.014 * d, y + Math.sin(a) * 0.02 + Math.cos(a) * -0.014 * d);
          }
        });
        ctx.stroke();
        const dedans = ovale(0, 0, r - 0.064, r - 0.064, graine, 0.012, 0, 48);
        remplir(ctx, dedans, '#4d8f7e');
        ombreInterne(ctx, dedans, 0.04, 0.4);
        eau(ctx, 0, 0, r - 0.088, r - 0.088, graine + 3);
        contourEncre(ctx, dedans, { ep: 0.018, graine });
      }),
    ];
  }
  if (modele === 2) {
    const r = l * 0.4;
    const [x0, y0] = [-l / 2 + r + 0.006, h / 2 - r - 0.006];
    return [
      objetMeuble(p, couronne(r, r, 0, graine).map((q) => ({ x: q.x + x0, y: q.y + y0 })), (ctx) => {
        ctx.save();
        ctx.translate(x0, y0);
        cuvette(ctx, r, bois, fer, graine, 18);
        patine(ctx, couronne(r, r, 0, graine), p, 0.12);
        ctx.restore();
        cruche(ctx, l / 2 - 0.105, -h / 2 + 0.105, 0.09, p.nuance('#b0663d', 5), graine);
      }),
    ];
  }
  const r = l / 2 - 0.008;
  return [
    objetMeuble(p, couronne(r, r, 0, graine), (ctx) => {
      cuvette(ctx, r, bois, fer, graine, 22);
      patine(ctx, couronne(r, r, 0, graine), p, 0.12);
      for (const s of [-1, 1]) {
        const patte = rectangleArrondi(s * (r - 0.034), 0, 0.055, 0.13, 0.018);
        ombreContact(ctx, patte, 0.02, 0.45);
        remplir(ctx, patte, eclaircir(bois, 0.24));
        contourEncre(ctx, patte, { ep: 0.02, graine: graine + s });
        const trou = rectangleArrondi(s * (r - 0.034), 0, 0.018, 0.064, 0.009);
        remplir(ctx, trou, PALETTE.encre);
      }
      mousse(ctx, r * 0.2, -r * 0.28, 0.055, graine, 8);
      mousse(ctx, -r * 0.3, r * 0.2, 0.036, graine + 1, 6);
    }),
  ];
}

/** Cruche de terre pleine d'eau : l'anse et le bec de `pichet`, mais plus grande et claire. */
function cruche(ctx: Ctx, x: number, y: number, r: number, terre: string, graine: number): void {
  pichet(ctx, x, y, r, terre, graine, 2.3);
  const e = ovale(x, y, r * 0.5, r * 0.5, graine, 0.02, 0, 20);
  remplir(ctx, e, '#4d9ab4');
  ombreInterne(ctx, e, r * 0.3, 0.5);
  filet(ctx, e, alpha(PALETTE.encre, 0.85), 0.011, true);
}

export function baignoireBois(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 1 && p.teinte) || ['#8c5229', '#7b452a', '#965d30'][modele]!, 1, 0.08);
  const cuivre = p.nuance('#c98148', 2, 0.06);
  const carrure = 3;
  // Le drap ou le tabouret prennent un peu de place : la cuve se resserre, l'encombrement ne change pas.
  const rx = modele === 2 ? l / 2 - 0.13 : l / 2 - 0.01;
  const ry = modele === 1 ? h / 2 - 0.055 : h / 2 - 0.01;
  const [x0, y0] = [modele === 2 ? -0.12 : 0, modele === 1 ? -0.045 : 0];
  const place = (q: Vec): Vec => ({ x: q.x + x0, y: q.y + y0 });
  const bord = couronne(rx, ry, 0, graine, carrure);
  return [
    objetMeuble(p, bord.map(place), (ctx, env) => {
      if (modele === 2) tabouretDeBain(ctx, p, l / 2 - 0.128, h / 2 - 0.13);
      ctx.save();
      ctx.translate(x0, y0);
      ombreContact(ctx, bord, 0.06, 0.5);
      const e = cuve(ctx, p, rx, ry, bois, cuivre, 44, carrure);
      // Second cerclage de cuivre, sur la tranche.
      cercle(ctx, rx, ry, 0.092, 0.016, cuivre, graine + 3, carrure);
      mousse(ctx, -e.x * 0.66, -e.y * 0.3, 0.12, graine, 13);
      mousse(ctx, -e.x * 0.38, e.y * 0.42, 0.075, graine + 1, 9);
      mousse(ctx, e.x * 0.5, -e.y * 0.4, 0.07, graine + 2, 8);
      mousse(ctx, e.x * 0.16, e.y * 0.05, 0.04, graine + 3, 6);
      for (const s of modele === 2 ? [-1, 1] : [1]) oreille(ctx, s * (rx - 0.082), 0, 0, eclaircir(bois, 0.24), graine + s);
      patine(ctx, bord, p, 0.08);
      if (modele !== 2) reposeTete(ctx, p, -rx + 0.17, e.y);
      if (modele === 1) drapDeBain(ctx, p, l * 0.17, ry - 0.075, -0.05 + (p.tirage(5) - 0.5) * 0.1, 0.4, 0.17, 0.165);
      if (modele !== 1) savon(ctx, rx * 0.32, -ry + 0.066, 0.06, graine);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * e.x * 0.42, 0);
        vapeur(ctx, env, e.y * 0.95, graine + s);
        ctx.restore();
      }
      ctx.restore();
    }),
  ];
}

/** Linge roulé à la tête de la baignoire, en travers. */
function reposeTete(ctx: Ctx, p: Plan, x: number, ry: number): void {
  const teinte = p.nuance(p.teinte ?? ['#e8dcc0', '#8e2b38'][p.modele] ?? '#e8dcc0', 8, 0.05);
  const forme = onduler(rectangleArrondi(x - 0.06, 0, 0.12, ry * 1.1, 0.045), 0.006, p.graine);
  etoffe(ctx, forme, { graine: p.graine, teinte, plis: 0.3, usure: 0, epaisseur: 0.03 }, () => {
    for (const s of [-1, 1]) filet(ctx, [{ x: x - 0.2, y: s * ry * 0.36 }, { x: x + 0.2, y: s * ry * 0.36 }], PALETTE.or, 0.018);
  });
  bomber(ctx, forme, 0.3);
}

/** Petit tabouret avec serviette pliée et flacon d'huile. */
function tabouretDeBain(ctx: Ctx, p: Plan, x: number, y: number): void {
  const r = 0.12;
  const bois = p.nuance('#8a5533', 9);
  const assise = ovale(x, y, r, r, p.graine, 0.015, 0, 34);
  ombreContact(ctx, assise, 0.06, 0.5);
  ctx.save();
  tracer(ctx, assise);
  ctx.clip();
  plateau(ctx, x, y, r * 2, r * 2, 3, bois, { graine: p.graine, usure: 0.2, angle: 0.4 });
  ctx.restore();
  bomber(ctx, assise, 0.3);
  contourEncre(ctx, assise, { ep: 0.026, graine: p.graine });
  const linge = rectangle(x - 0.018, y + 0.012, 0.13, 0.1, -0.2);
  etoffe(ctx, linge, { graine: p.graine, teinte: '#eee2c4', plis: 0.3, usure: 0, epaisseur: 0.018, ep: 0.016 }, () => filet(ctx, [{ x: x - 0.1, y: y + 0.045 }, { x: x + 0.1, y: y + 0.005 }], '#a5342b', 0.014));
  const flacon = ovale(x + 0.058, y - 0.05, 0.03, 0.03, p.graine, 0.02, 0, 18);
  remplir(ctx, flacon, '#7fae7a');
  bomber(ctx, flacon, 0.75);
  contourEncre(ctx, flacon, { ep: 0.015, graine: p.graine });
  remplir(ctx, ovale(x + 0.058, y - 0.05, 0.012, 0.012, 1, 0), '#d9ab70');
}
