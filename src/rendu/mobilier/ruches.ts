import { hacher } from '../alea';
import type { Env } from '../contrat';
import { contourEncre, petitsTraits, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, filet, latte, moellon, onduler, plateau, rivet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bardeaux } from '../textures';
import { bomber, eclairerPan, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { bloc, bosse, dans, herbes, objet, ombreEntre } from './outils';
import type { DessinPose } from './registre';

/** Ruches : paniers de paille, troncs évidés, caisses de planches. Le trou de vol regarde vers y positif. */

/** Abeilles autour de l'entrée ; elles rentrent la nuit. */
function abeilles(ctx: Ctx, env: Env, x: number, y: number, r: number, n: number, graine: number): void {
  const jour = 1 - Math.min(1, env.nuit * 2);
  if (jour < 0.05) return;
  ctx.save();
  ctx.globalAlpha *= jour;
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 1) * 6.283;
    const d = r * (0.25 + 0.75 * hacher(graine, i, 2));
    dans(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, hacher(graine, i, 3) * 6.283, () => {
      ctx.scale(1.5, 1.5);
      remplir(ctx, ovale(0.014, 0.02, 0.018, 0.012, 1, 0, 0, 8), alpha(PALETTE.fondOmbre, 0.3));
      for (const s of [-1, 1]) remplir(ctx, ovale(0.002, s * 0.013, 0.008, 0.014, 1, 0, s * 0.4, 8), alpha('#f4f7f2', 0.85));
      remplir(ctx, ovale(0, 0, 0.019, 0.011, 1, 0, 0, 10), PALETTE.encre);
      remplir(ctx, ovale(-0.003, 0, 0.012, 0.0075, 1, 0, 0, 8), '#eeb02e');
      filet(ctx, [{ x: -0.004, y: -0.008 }, { x: -0.004, y: 0.008 }], PALETTE.encre, 0.005);
    });
  }
  ctx.restore();
}

/** Panier de paille : boudins cousus en spirale, du bord au bouton. */
function panierPaille(ctx: Ctx, x: number, y: number, r: number, teinte: string, graine: number): void {
  dans(ctx, x, y, 0, () => {
    const contour = ovale(0, 0, r, r * 0.97, graine, 0.012, 0, 40);
    ombreContact(ctx, contour, 0.07, 0.55);
    // Trou de vol et sa planchette, à demi cachés sous le bord.
    bloc(ctx, rectangleArrondi(0, r * 0.98, r * 0.62, r * 0.36, 0.02), PALETTE.boisClair, graine, { ep: 0.02, biseau: 0.02 });
    remplir(ctx, contour, teinte);
    const n = Math.max(5, Math.round(r / 0.048));
    for (let i = 0; i < n; i++) {
      const r0 = r * (1 - i / n);
      const c = varierDe(teinte, hacher(graine, i, 5), hacher(graine, i, 6), 0.1);
      const anneau = ovale(0, 0, r0, r0 * 0.97, graine, 0.012, 0, 40);
      remplir(ctx, anneau, i % 2 ? c : eclaircir(c, 0.12));
      filet(ctx, anneau, alpha(assombrir(teinte, 0.72), 0.75), 0.014, true);
      // Points d'osier qui lient deux boudins.
      const m = Math.max(5, Math.round(r0 * 62));
      ctx.strokeStyle = alpha(assombrir(teinte, 0.6), 0.6);
      ctx.lineWidth = 0.009;
      ctx.beginPath();
      for (let k = 0; k < m; k++) {
        const a = ((k + (i % 2) / 2) / m) * 6.283;
        ctx.moveTo(Math.cos(a) * r0 * 0.99, Math.sin(a) * r0 * 0.96);
        ctx.lineTo(Math.cos(a + 0.1) * (r0 - r / n), Math.sin(a + 0.1) * (r0 - r / n) * 0.97);
      }
      ctx.stroke();
    }
    bomber(ctx, contour, 0.8);
    remplir(ctx, ovale(0, r * 0.9, r * 0.2, r * 0.1, 1, 0.03), PALETTE.encre);
    bosse(ctx, ovale(0, 0, r * 0.16, r * 0.15, graine, 0.05), eclaircir(teinte, 0.3), graine, { ep: 0.016, ombre: 0.02 });
    contourEncre(ctx, contour, { ep: 0.03, graine });
  });
}

/** Tranche de tronc : écorce, cernes, creux éventuel. */
function tranche(ctx: Ctx, x: number, y: number, r: number, ecorce: string, graine: number): void {
  const bord = onduler(ovale(x, y, r, r * 0.96, graine, 0.05), 0.012, graine, 0.05);
  ombreContact(ctx, bord, 0.06, 0.5);
  remplir(ctx, bord, ecorce);
  petitsTraits(ctx, bord, { graine, densite: 130, longueur: 0.05, desordre: 1.6, couleur: assombrir(ecorce, 0.6), opacite: 0.7 });
  const coupe = ovale(x, y, r * 0.84, r * 0.8, graine, 0.05);
  remplir(ctx, coupe, '#cda06a');
  for (const k of [0.66, 0.48, 0.3, 0.14]) filet(ctx, ovale(x + r * 0.04, y, r * k, r * k * 0.94, graine + k * 9, 0.06), alpha(PALETTE.encreDouce, 0.45), 0.009, true);
  bomber(ctx, bord, 0.35);
  contourEncre(ctx, bord, { ep: 0.032, graine });
}

export const ruchePaille: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const paille = d.nuance(d.teinte ?? '#d6a950', 1, 0.11);
  const bois = d.nuance('#94643c', 2, 0.12);
  const ruches = modele === 1 ? [{ x: -0.215, y: -0.04, r: 0.21 }, { x: 0.215, y: -0.03, r: 0.2 }] : [{ x: 0, y: modele ? -0.02 : -0.05, r: modele ? 0.29 : 0.29 }];
  const pied = modele === 1 ? rectangle(0, 0, l, h * 0.66) : ovale(0, 0, l * 0.42, h * 0.46);
  return [objet('exterieurBas', [pied], (ctx, env) => {
    herbes(ctx, pied, graine, 0.6);
    if (modele === 0) tranche(ctx, 0, 0, l * 0.42, d.nuance('#6f4c33', 3, 0.1), graine);
    else if (modele === 1) {
      for (const s of [-1, 1]) latte(ctx, s * l * 0.38, 0, h * 0.8, 0.09, assombrir(bois, 0.2), { angle: Math.PI / 2, graine: graine + s, ep: 0.026 });
      plateau(ctx, 0, 0, l, h * 0.62, 2, eclaircir(bois, 0.12), { graine, usure: d.usure });
      contourEncre(ctx, rectangle(0, 0, l, h * 0.62), { ep: 0.03, graine });
    } else {
      // Dalle ronde sur trois piquets.
      moellon(ctx, ovale(0, 0, l * 0.4, h * 0.45, graine, 0.05, 0, 26), PALETTE.pierre, graine, { ep: 0.032 });
    }
    for (const [i, r] of ruches.entries()) panierPaille(ctx, r.x, r.y, r.r, i ? eclaircir(paille, 0.1) : paille, graine + i * 7);
    if (modele === 2) {
      // Capuchon de paille longue liée au sommet : il protège de la pluie.
      const n = 26;
      const cape = Array.from({ length: n * 2 }, (_, i) => {
        const a = (i / (n * 2)) * 6.283;
        const k = (i % 2 ? 0.255 : 0.225) + 0.03 * (hacher(graine, i, 8) - 0.5);
        return { x: Math.cos(a) * k, y: -0.03 + Math.sin(a) * k };
      });
      ombreContact(ctx, cape, 0.05, 0.55);
      const c = assombrir(paille, 0.12);
      remplir(ctx, cape, c);
      for (let i = 0; i < 70; i++) {
        const a = hacher(graine, i, 9) * 6.283;
        const k = 0.17 + 0.07 * hacher(graine, i, 10);
        filet(ctx, [{ x: Math.cos(a) * 0.05, y: -0.03 + Math.sin(a) * 0.05 }, { x: Math.cos(a) * k, y: -0.03 + Math.sin(a) * k }], alpha(i % 3 ? assombrir(c, 0.5) : eclaircir(c, 0.6), 0.65), 0.01);
      }
      bomber(ctx, cape, 0.7);
      contourEncre(ctx, cape, { ep: 0.024, graine });
      filet(ctx, ovale(0, -0.03, 0.075, 0.075), PALETTE.encre, 0.036, true);
      filet(ctx, ovale(0, -0.03, 0.075, 0.075), '#a8693a', 0.018, true);
      bosse(ctx, ovale(0, -0.03, 0.045, 0.045, graine, 0.12), eclaircir(c, 0.35), graine, { ep: 0.016, ombre: 0.015 });
    }
    for (const [i, r] of ruches.entries()) abeilles(ctx, env, r.x, r.y + r.r * 1.1, 0.24, modele === 1 ? 5 : 8, graine + i);
  }, (ctx, env) => {
    ombreVolume(ctx, pied, H * 0.45, env);
    for (const r of ruches) {
      ombreEntre(ctx, ovale(r.x, r.y, r.r * 0.95, r.r * 0.92), H * 0.45, H * 0.75, env);
      ombreEntre(ctx, ovale(r.x, r.y, r.r * 0.6, r.r * 0.6), H * 0.7, H, env);
    }
  })];
};

export const rucheTronc: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const ecorce = d.nuance(d.teinte ?? '#74502f', 1, 0.13);
  if (modele === 1) {
    // Tronc couché : bouchon de bois percé, vers y positif.
    const corps = rectangle(0, -0.04, 0.44, 0.66);
    return [objet('exterieurBas', [rectangle(0, 0, l * 0.9, h * 0.7)], (ctx, env) => {
      herbes(ctx, rectangle(0, 0, l * 0.86, h * 0.85), graine, 0.5);
      for (const y of [-0.24, 0.17]) {
        ombreContact(ctx, rectangle(0, y, l, 0.11), 0.05, 0.45);
        latte(ctx, 0, y, l, 0.11, d.nuance('#94643c', 2, 0.1), { graine: graine + y, usure: d.usure, ep: 0.028 });
        for (const s of [-1, 1]) bloc(ctx, [{ x: s * 0.2, y: y - 0.05 }, { x: s * 0.33, y: y - 0.045 }, { x: s * 0.33, y: y + 0.045 }, { x: s * 0.2, y: y + 0.05 }], '#b98a55', graine, { ep: 0.02, biseau: 0.02 });
      }
      ombreContact(ctx, corps, 0.07, 0.55);
      rondin(ctx, 0, -0.04, 0.68, 0.46, ecorce, { angle: Math.PI / 2, graine });
      for (const y of [-0.27, 0.13]) {
        filet(ctx, [{ x: -0.23, y }, { x: 0, y: y + 0.015 }, { x: 0.23, y }], PALETTE.encre, 0.05);
        filet(ctx, [{ x: -0.23, y }, { x: 0, y: y + 0.015 }, { x: 0.23, y }], '#8d8b95', 0.026);
      }
      // Trappe de récolte sur le dessus, puis le bouchon avant et ses trous.
      bloc(ctx, rectangleArrondi(0, -0.07, 0.2, 0.25, 0.02), '#c99a62', graine, { ep: 0.024, biseau: 0.02 });
      filet(ctx, [{ x: -0.07, y: -0.07 }, { x: 0.07, y: -0.065 }], alpha(PALETTE.encreDouce, 0.6), 0.01);
      rivet(ctx, 0, -0.15, 0.014);
      bosse(ctx, ovale(0, 0.31, 0.21, 0.065, graine, 0.02), '#d0a26c', graine + 1, { ep: 0.028, volume: 0.3 });
      for (const x of [-0.07, 0, 0.07]) remplir(ctx, ovale(x, 0.315, 0.02, 0.013, 1, 0), PALETTE.encre);
      abeilles(ctx, env, 0, 0.34, 0.24, 8, graine);
    }, (ctx, env) => {
      ombreVolume(ctx, corps, H * 0.75, env);
      for (const y of [-0.24, 0.17]) ombreVolume(ctx, rectangle(0, y, l * 0.95, 0.09), H * 0.25, env);
    })];
  }
  const troncs = modele === 0 ? [{ x: 0, y: -0.02, r: 0.31 }] : [{ x: -0.215, y: -0.08, r: 0.2 }, { x: 0.22, y: 0.03, r: 0.205 }];
  return [objet('exterieurBas', troncs.map((t) => ovale(t.x, t.y, t.r, t.r)), (ctx, env) => {
    for (const [i, t] of troncs.entries()) {
      const g = graine + i * 11;
      herbes(ctx, ovale(t.x, t.y, t.r * 1.08, t.r * 1.05), g, 0.8);
      latte(ctx, t.x, t.y + t.r * 1.03, t.r * 0.8, 0.09, PALETTE.boisClair, { graine: g, ep: 0.02 });
      remplir(ctx, ovale(t.x, t.y + t.r * 0.95, 0.04, 0.02, 1, 0), PALETTE.encre);
      tranche(ctx, t.x, t.y, t.r, ecorce, g);
      if (modele === 0) {
        // Couvercle de planches et grosse pierre qui le tient.
        dans(ctx, t.x, t.y, 0.15 + d.tirage(4) * 0.5, () => {
          ombreContact(ctx, rectangle(0, 0, 0.5, 0.4), 0.05, 0.55);
          plateau(ctx, 0, 0, 0.5, 0.42, 3, '#b58a58', { graine: g, usure: 0.8 });
          contourEncre(ctx, rectangle(0, 0, 0.5, 0.42), { ep: 0.03, graine: g });
        });
        const p = ovale(t.x + 0.02, t.y - 0.01, 0.13, 0.1, g, 0.13, 0.4, 14);
        ombreContact(ctx, p, 0.05, 0.6);
        moellon(ctx, p, PALETTE.pierreGrise, g, { rond: true, ep: 0.026 });
      } else {
        // Plaque d'écorce bombée, liée d'osier.
        const e = onduler(ovale(t.x, t.y, t.r * 0.98, t.r * 0.78, g, 0.09, i ? 0.4 : -0.3), 0.012, g, 0.05);
        const c = d.nuance('#8f6a48', 5 + i, 0.12);
        ombreContact(ctx, e, 0.05, 0.55);
        remplir(ctx, e, c);
        petitsTraits(ctx, e, { graine: g, densite: 190, longueur: 0.07, angle: i ? 0.4 : -0.3, desordre: 0.4, couleur: assombrir(c, 0.6), opacite: 0.7 });
        bomber(ctx, e, 0.65);
        contourEncre(ctx, e, { ep: 0.028, graine: g });
        for (const s of [-1, 1]) filet(ctx, [{ x: t.x + s * 0.07, y: t.y - t.r * 0.8 }, { x: t.x + s * 0.06, y: t.y + t.r * 0.8 }], '#d2ab6b', 0.02);
      }
      abeilles(ctx, env, t.x, t.y + t.r, 0.22, modele ? 5 : 8, g);
    }
  }, (ctx, env) => {
    for (const t of troncs) ombreVolume(ctx, ovale(t.x, t.y, t.r, t.r * 0.96), H, env);
  })];
};

/** Ruche de planches : caisse à hausses, toit débordant en deux pentes très douces ou plat. */
function ruchePlanches(ctx: Ctx, x: number, y: number, l: number, h: number, toit: string, bois: string, graine: number): void {
  dans(ctx, x, y, (hacher(graine, 21) - 0.5) * 0.05, () => {
    // Planche d'envol et entrée.
    ombreContact(ctx, rectangle(0, h / 2 + 0.03, l * 0.72, 0.13), 0.03, 0.5);
    latte(ctx, 0, h / 2 + 0.035, l * 0.72, 0.13, eclaircir(bois, 0.2), { graine, ep: 0.022 });
    const corps = rectangle(0, 0.02, l * 0.9, h);
    bloc(ctx, corps, bois, graine, { ep: 0.028, biseau: 0.03 });
    remplir(ctx, rectangle(0, h / 2 + 0.005, l * 0.4, 0.03), PALETTE.encre);
    const t = h * 0.93;
    const y0 = -0.03;
    for (const s of [-1, 1]) {
      const pan = [{ x: -l / 2, y: y0 }, { x: l / 2, y: y0 }, { x: l / 2, y: y0 + (s * t) / 2 }, { x: -l / 2, y: y0 + (s * t) / 2 }];
      ombreContact(ctx, pan, 0.03, 0.4);
      plateau(ctx, 0, y0 + (s * t) / 4, l, t / 2, 2, toit, { graine: graine + s, ep: 0.012, usure: 0.5 });
      eclairerPan(ctx, pan, (s * Math.PI) / 2, 0.45);
    }
    contourEncre(ctx, rectangle(0, y0, l, t), { ep: 0.032, graine });
    latte(ctx, 0, y0, l + 0.02, 0.05, eclaircir(toit, 0.25), { graine: graine + 4, ep: 0.02, relief: 1 });
  });
}

export const rucherPlanches: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? '#a8743f', 1, 0.12);
  const peintures = ['#b9503f', '#4f86a0', '#d9a63c', '#5d8f5c', '#d8cba6'];
  const depart = Math.floor(d.tirage(2) * 5);
  const teinte = (i: number): string => d.nuance(peintures[(depart + i * 2) % 5]!, 10 + i, 0.09);
  const places = modele === 2 ? [[-0.86, -0.23], [-0.28, 0.2], [0.29, -0.23], [0.87, 0.2]] : modele === 1 ? [[-0.75, 0.16], [0, 0.16], [0.75, 0.16]] : [[-0.76, -0.02], [0, -0.02], [0.76, -0.02]];
  const banc = rectangle(0, -0.02, l - 0.06, 0.5);
  const toit = rectangle(0, -0.29, l, 0.6);
  const [w, p] = modele === 2 ? [0.5, 0.5] : [0.56, 0.56];
  return [
    objet('exterieurBas', modele === 2 ? places.map(([x, y]) => rectangle(x!, y!, w, p)) : [banc], (ctx, env) => {
      if (modele === 2) for (const [i, [x, y]] of places.entries()) {
        herbes(ctx, rectangle(x!, y!, w, p), graine + i, 0.6);
        for (const s of [-1, 1]) for (const v of [-1, 1]) moellon(ctx, ovale(x! + s * w * 0.42, y! + v * p * 0.46 + 0.02, 0.08, 0.07, graine + i + s, 0.1), PALETTE.pierre, graine + i * 3 + s + v, { rond: true });
      } else {
        herbes(ctx, rectangle(0, 0, l * 0.96, h * 0.6), graine, 0.4);
        for (const x of [-0.42, 0, 0.42]) latte(ctx, x * l, 0, h * 0.72, 0.1, assombrir(bois, 0.25), { angle: Math.PI / 2, graine: graine + x, usure, ep: 0.028 });
        for (const y of [-0.16, 0.16]) latte(ctx, 0, y + (modele ? 0.12 : 0), l - 0.06, 0.15, bois, { graine: graine + y, usure, ep: 0.028 });
        if (modele === 1) for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.06), 0.02, 0.9, 0.08, assombrir(bois, 0.1), { angle: Math.PI / 2, graine: graine + s, ep: 0.026 });
      }
      for (const [i, [x, y]] of places.entries()) {
        ruchePlanches(ctx, x!, y!, w, p, modele === 0 ? d.nuance('#8b6748', 10 + i, 0.12) : teinte(i), modele === 0 ? eclaircir(bois, 0.2) : eclaircir(teinte(i), 0.35), graine + i * 9);
        abeilles(ctx, env, x!, y! + p / 2 + 0.08, 0.26, 6, graine + i);
      }
      if (modele !== 1) for (const [i, [x, y]] of places.entries()) if (hacher(graine, i, 33) < 0.5) moellon(ctx, ovale(x! + 0.05, y! - 0.04, 0.085, 0.07, graine + i, 0.12), PALETTE.pierreGrise, graine + i, { rond: true });
    }, (ctx, env) => {
      for (const [x, y] of places) ombreVolume(ctx, rectangle(x!, y!, w, p), modele === 2 ? H * 0.75 : H * 0.9, env);
      if (modele !== 2) ombreVolume(ctx, banc, H * 0.35, env);
    }),
    ...(modele === 1
      ? [objet('exterieurHaut', [], (ctx) => {
          const pan = onduler(toit, 0.01, graine, 0.12);
          const tuile = d.nuance(PALETTE.toitBardeau, 7, 0.13);
          ombreContact(ctx, pan, 0.1, 0.55);
          bardeaux(ctx, pan, { angle: Math.PI / 2, teinte: tuile, graine, rang: 0.16, largeur: 0.14, usure });
          eclairerPan(ctx, pan, Math.PI / 2, 0.25);
          contourEncre(ctx, pan, { ep: 0.036, graine });
          latte(ctx, 0, -h / 2 + 0.04, l + 0.02, 0.09, eclaircir(tuile, 0.22), { graine: graine + 5, usure, ep: 0.026, relief: 1 });
        }, (ctx, env) => {
          ombreSuspendue(ctx, toit, H * 1.5, env);
          for (const s of [-1, 1]) ombreVolume(ctx, rectangle(s * (l / 2 - 0.06), -0.3, 0.07, 0.07), H * 1.5, env);
        })]
      : []),
  ];
};
