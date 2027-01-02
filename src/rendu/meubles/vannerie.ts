import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { type Ctx, type Plan, etoffe, filet, leLong, objetMeuble, onduler } from './outils';

/** Paniers d'osier (niveau 1), et les légumes qu'on y met. */

/** Osier tressé en couronne : brins passés tour à tour dessus et dessous les montants. `pente` -1 = paroi intérieure. */
function tressage(ctx: Ctx, rx: number, ry: number, k0: number, k1: number, montants: number, rangs: number, osier: string, graine: number, pente: number): void {
  const L = versLumiere(ctx);
  const pt = (a: number, k: number): Vec => ({ x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k });
  const da = (Math.PI * 2) / montants;
  for (let j = 0; j < rangs; j++) {
    const [a, b] = [k0 + ((k1 - k0) * j) / rangs, k0 + ((k1 - k0) * (j + 1)) / rangs];
    for (let i = 0; i < montants; i++) {
      const t = i * da + (hacher(graine, i, 5) - 0.5) * da * 0.2;
      const m = t + da / 2;
      const face = (Math.cos(m) * L.x + Math.sin(m) * L.y) * pente;
      const dessus = (i + j) & 1;
      const c = varierDe(osier, hacher(graine, i, j, 1), hacher(graine, i, j, 2), 0.12);
      const e = dessus ? 0.12 : 0.02;
      const brin = [pt(t - e * da, (a + b) / 2), pt(t + 0.15 * da, a), pt(t + 0.85 * da, a), pt(t + (1 + e) * da, (a + b) / 2), pt(t + 0.85 * da, b), pt(t + 0.15 * da, b)];
      const teinte = dessus ? eclaircir(c, 0.14) : assombrir(c, 0.36);
      remplir(ctx, brin, face > 0 ? eclaircir(teinte, face * 0.3) : assombrir(teinte, -face * 0.45));
      filet(ctx, brin, alpha(PALETTE.encre, dessus ? 0.6 : 0.4), 0.007, true);
    }
  }
}

/** Bourrelet du bord : gros brins torsadés. */
function torsade(ctx: Ctx, bord: readonly Vec[], epaisseur: number, osier: string, graine: number): void {
  leLong(bord, epaisseur * 0.72, (x, y, a, i) => {
    const brin = ovale(x, y, epaisseur * 0.66, epaisseur * 0.34, graine + i, 0.03, a + 0.75, 12);
    remplir(ctx, brin, varierDe(osier, hacher(graine, i, 7), hacher(graine, i, 8), 0.14));
    bomber(ctx, brin, 0.45);
    filet(ctx, brin, alpha(PALETTE.encre, 0.85), 0.01, true);
  });
}

export function corbeille(ctx: Ctx, rx: number, ry: number, osier: string, graine: number): Vec[] {
  const dehors = ovale(0, 0, rx, ry, graine, 0.015, 0, 48);
  remplir(ctx, dehors, assombrir(osier, 0.5));
  tressage(ctx, rx, ry, 0.9, 0.52, 22, 4, osier, graine, -1);
  tressage(ctx, rx, ry, 0.52, 0.14, 11, 3, assombrir(osier, 0.06), graine + 1, 0);
  const noeud = ovale(0, 0, rx * 0.15, ry * 0.15, graine, 0.06);
  remplir(ctx, noeud, eclaircir(osier, 0.1));
  bomber(ctx, noeud, 0.5);
  filet(ctx, noeud, alpha(PALETTE.encre, 0.7), 0.01, true);
  const dedans = ovale(0, 0, rx * 0.88, ry * 0.88, graine, 0.015, 0, 48);
  ombreInterne(ctx, dedans, rx * 0.4, 0.38);
  return dehors;
}

export function couronneOsier(ctx: Ctx, rx: number, ry: number, osier: string, graine: number): void {
  const e = 0.046;
  const bord = ovale(0, 0, rx - e / 2, ry - e / 2, graine, 0.012, 0, 48);
  contourEncre(ctx, bord, { ep: e + 0.024, graine, tremblement: 0.003 });
  torsade(ctx, bord, e, eclaircir(osier, 0.12), graine);
}

export function panier(p: Plan) {
  const { l, h, modele, graine } = p;
  const osier = p.nuance(p.teinte ?? ['#c99a55', '#b98a4a', '#c08c48'][modele]!, 1, 0.1);
  const rx = l / 2 - 0.022;
  const ry = modele === 2 ? h * 0.36 : h / 2 - 0.022;
  const contour = ovale(0, 0, rx, ry, graine, 0.015, 0, 40);
  return [
    objetMeuble(p, contour, (ctx) => {
      if (modele !== 2) {
        // Deux petites anses de corde sur les côtés.
        for (const s of [-1, 1]) {
          const anse = [{ x: s * (rx - 0.02), y: -0.055 }, { x: s * (rx + 0.016), y: -0.035 }, { x: s * (rx + 0.016), y: 0.035 }, { x: s * (rx - 0.02), y: 0.055 }];
          filet(ctx, anse, PALETTE.encre, 0.034);
          filet(ctx, anse, eclaircir(osier, 0.2), 0.017);
        }
      }
      const dehors = corbeille(ctx, rx, ry, osier, graine);
      if (modele === 1) {
        ctx.save();
        tracer(ctx, dehors);
        ctx.clip();
        legumes(ctx, rx, graine);
        ctx.restore();
        ombreInterne(ctx, dehors, 0.09, 0.35);
      } else if (modele === 2) {
        // Linge à carreaux qui dépasse, œufs, et l'anse par-dessus.
        const linge = onduler(ovale(0, 0, rx * 0.9, ry * 0.86, graine + 3, 0.05, 0, 40), 0.012, graine + 3, 0.05);
        etoffe(ctx, linge, { graine: graine + 3, teinte: '#e8dcc0', teinte2: p.nuance(PALETTE.tissuRouge, 6), motif: 'carreaux', pas: 0.03, plis: 0.5, epaisseur: 0.02, ep: 0.016 });
        ombreInterne(ctx, ovale(0, 0, rx * 0.66, ry * 0.6, graine, 0.05), 0.06, 0.5);
        [[-0.1, -0.035], [-0.115, 0.045], [-0.035, 0.0], [-0.03, 0.075], [0.075, -0.045], [0.12, 0.02], [0.06, 0.05]].forEach(([x, y], i) => {
          const oeuf = ovale(x!, y!, 0.044, 0.034, graine + i, 0.015, hacher(graine, i, 9) * 3, 18);
          ombreContact(ctx, oeuf, 0.018, 0.5);
          remplir(ctx, oeuf, ['#f1e3c4', '#d9a878', '#efd9b6'][Math.floor(hacher(graine, i, 10) * 3)]!);
          bomber(ctx, oeuf, 0.55);
          filet(ctx, oeuf, PALETTE.encre, 0.012, true);
        });
      }
      couronneOsier(ctx, rx, ry, osier, graine);
      if (modele === 2) {
        const a = -0.06 + p.tirage(4) * 0.12;
        const c = Math.sin(a) * h * 0.4;
        const anse = [{ x: c, y: -h * 0.44 }, { x: c * 0.4, y: -h * 0.2 }, { x: 0, y: 0 }, { x: -c * 0.4, y: h * 0.2 }, { x: -c, y: h * 0.44 }];
        filet(ctx, anse.map((q) => ({ x: q.x + 0.022, y: q.y + 0.018 })), alpha(PALETTE.fondOmbre, 0.4), 0.06);
        filet(ctx, anse, PALETTE.encre, 0.064);
        filet(ctx, anse, osier, 0.045);
        ctx.strokeStyle = alpha(assombrir(osier, 0.65), 0.85);
        ctx.lineWidth = 0.011;
        ctx.beginPath();
        for (let y = -h * 0.42; y < h * 0.42; y += 0.03) {
          ctx.moveTo(-0.02, y + 0.012);
          ctx.lineTo(0.02, y - 0.008);
        }
        ctx.stroke();
        filet(ctx, anse.map((q) => ({ x: q.x - 0.012, y: q.y })), alpha(PALETTE.jour, 0.5), 0.009);
      }
    }),
  ];
}

function legumes(ctx: Ctx, r: number, g: number): void {
  chou(ctx, -r * 0.4, -r * 0.34, r * 0.5, g);
  navet(ctx, r * 0.12, -r * 0.56, r * 0.27, g + 1);
  navet(ctx, r * 0.56, -r * 0.3, r * 0.27, g + 2);
  carotte(ctx, r * 0.3, r * 0.02, r * 0.82, 0.45, g + 3);
  carotte(ctx, r * 0.12, r * 0.24, r * 0.86, 0.68, g + 4);
  carotte(ctx, -r * 0.16, r * 0.36, r * 0.8, 0.95, g + 5);
  for (const [x, y] of [[0.5, 0.5], [-0.58, 0.32]] as const) {
    const oignon = ovale(x * r, y * r, r * 0.24, r * 0.22, g + 6, 0.05);
    ombreContact(ctx, oignon, 0.02, 0.5);
    remplir(ctx, oignon, '#c98a3e');
    for (const k of [0.3, 0.65]) filet(ctx, ovale(x * r, y * r, r * 0.24 * k, r * 0.21, g, 0.02), alpha('#7d4522', 0.6), 0.007, true);
    bomber(ctx, oignon, 0.65);
    filet(ctx, oignon, PALETTE.encre, 0.014, true);
  }
}

/** Fanes au bout de la racine, pointe dans la direction `angle`. */
export function carotte(ctx: Ctx, x: number, y: number, l: number, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const [c, ep] of [[PALETTE.encre, 0.024], ['#5f9a3a', 0.012]] as const) {
    for (const d of [-0.5, -0.15, 0.2, 0.55]) filet(ctx, [{ x: -l * 0.3, y: 0 }, { x: -l * 0.5, y: d * l * 0.16 }, { x: -l * 0.66, y: d * l * 0.34 }], c, ep);
  }
  const racine = [{ x: -l * 0.34, y: -l * 0.05 }, { x: -l * 0.26, y: -l * 0.115 }, { x: 0, y: -l * 0.085 }, { x: l * 0.5, y: 0 }, { x: 0, y: l * 0.085 }, { x: -l * 0.26, y: l * 0.115 }, { x: -l * 0.34, y: l * 0.05 }];
  ombreContact(ctx, racine, 0.02, 0.5);
  remplir(ctx, racine, varierDe('#e07a2c', hacher(graine), hacher(graine, 1), 0.1));
  for (const u of [-0.2, -0.06, 0.1]) filet(ctx, [{ x: u * l, y: -l * 0.08 }, { x: u * l + 0.004, y: -l * 0.01 }], alpha('#8a3a14', 0.8), 0.009);
  filet(ctx, [{ x: -l * 0.24, y: -l * 0.045 }, { x: l * 0.2, y: -l * 0.02 }], alpha(PALETTE.jour, 0.45), 0.012);
  filet(ctx, racine, PALETTE.encre, 0.015, true);
  ctx.restore();
}

export function navet(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.04);
  ombreContact(ctx, forme, 0.02, 0.5);
  remplir(ctx, forme, '#efe2cf');
  remplir(ctx, ovale(x, y, r * 0.72, r * 0.72, graine, 0.12), '#a4527c');
  bomber(ctx, forme, 0.6);
  for (let k = 0; k < 5; k++) {
    const a = graine + k * 1.256;
    const q = [{ x, y }, { x: x + Math.cos(a) * r * 0.75, y: y + Math.sin(a) * r * 0.75 }];
    filet(ctx, q, PALETTE.encre, 0.022);
    filet(ctx, q, '#6fa544', 0.011);
  }
  filet(ctx, forme, PALETTE.encre, 0.014, true);
}

export function chou(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  for (const [n, d, t, c] of [[7, 0.62, 0.46, '#5f8f3c'], [5, 0.34, 0.42, '#7fae4c'], [1, 0, 0.4, '#b4cf78']] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + graine + d;
      const feuille = ovale(x + Math.cos(a) * r * d, y + Math.sin(a) * r * d, r * t, r * t * 0.92, graine + i, 0.12, a, 16);
      remplir(ctx, feuille, varierDe(c, hacher(graine, i, n), hacher(graine, i, n, 1), 0.1));
      bomber(ctx, feuille, 0.4);
      filet(ctx, feuille, alpha('#1f3a1c', 0.9), 0.012, true);
      if (n > 1) filet(ctx, [{ x: x + Math.cos(a) * r * d * 0.6, y: y + Math.sin(a) * r * d * 0.6 }, { x: x + Math.cos(a) * r * (d + t * 0.7), y: y + Math.sin(a) * r * (d + t * 0.7) }], alpha('#dcecb4', 0.8), 0.01);
    }
  }
}
