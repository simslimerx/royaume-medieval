import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourFeuillu, courbe, ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, filet, latte, poteau, rivet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bardeaux, voilePeint } from '../textures';
import { eclairerPan, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { anneauPierres, bloc, bosse, cadrePierres, dans, herbes, membre, objet, ombreEntre } from './outils';
import type { DessinPose } from './registre';

// ---------------------------------------------------------------- Statue

/** Plis d'une étoffe sculptée, en éventail autour de (0, 0). */
function plis(ctx: Ctx, n: number, a0: number, a1: number, r0: number, r1: number, aplat: number, teinte: string): void {
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
    const p = (r: number, e: number): Vec => ({ x: Math.cos(a + e) * r, y: Math.sin(a + e) * r * aplat });
    filet(ctx, [p(r0, 0), p((r0 + r1) / 2, 0.04), p(r1, 0)], alpha(assombrir(teinte, 0.7), 0.6), 0.016);
    filet(ctx, [p(r0, 0.09), p(r1, 0.07)], alpha(PALETTE.jour, 0.45), 0.012);
  }
}

function chevalier(ctx: Ctx, pierre: string, graine: number): void {
  const sombre = assombrir(pierre, 0.3);
  const clair = eclaircir(pierre, 0.34);
  // Longue cape que le vent rabat d'un côté : elle dit où est le dos.
  const cape = courbe([{ x: -0.2, y: -0.02 }, { x: -0.25, y: -0.2 }, { x: -0.2, y: -0.42 }, { x: -0.04, y: -0.47 }, { x: 0.1, y: -0.53 }, { x: 0.27, y: -0.47 }, { x: 0.4, y: -0.4 }, { x: 0.33, y: -0.2 }, { x: 0.22, y: -0.02 }], 6);
  bosse(ctx, cape, sombre, graine, { ep: 0.032, volume: 0.35, ombre: 0.08 });
  for (const [x, y] of [[-0.14, -0.4], [-0.03, -0.44], [0.09, -0.5], [0.21, -0.46], [0.32, -0.38]] as const) {
    filet(ctx, [{ x: x * 0.45, y: -0.1 }, { x: x * 0.8, y: y * 0.6 }, { x, y }], alpha(PALETTE.encre, 0.6), 0.014);
    filet(ctx, [{ x: x * 0.45 + 0.02, y: -0.12 }, { x: x * 0.8 + 0.022, y: y * 0.6 }, { x: x + 0.022, y }], alpha(PALETTE.jour, 0.35), 0.014);
  }
  // Bras droit vers l'avant, gantelet fermé sur la poignée ; la longue lame pointe devant.
  const lame = [{ x: -0.235, y: 0.24 }, { x: -0.165, y: 0.24 }, { x: -0.172, y: 0.52 }, { x: -0.2, y: 0.59 }, { x: -0.228, y: 0.52 }];
  bloc(ctx, lame, clair, graine + 1, { ep: 0.024, biseau: 0.02 });
  filet(ctx, [{ x: -0.2, y: 0.26 }, { x: -0.2, y: 0.5 }], alpha(PALETTE.encre, 0.55), 0.011);
  bloc(ctx, rectangleArrondi(-0.2, 0.235, 0.23, 0.05, 0.02), PALETTE.or, graine + 2, { ep: 0.022, biseau: 0.018 });
  membre(ctx, [{ x: -0.21, y: 0 }, { x: -0.265, y: 0.09 }, { x: -0.205, y: 0.17 }], 0.095, pierre);
  bosse(ctx, ovale(-0.2, 0.18, 0.052, 0.045, graine, 0.03), clair, graine, { ep: 0.022, ombre: 0.02 });
  // Bras gauche, puis l'écu porté sur le côté, tourné vers l'extérieur.
  membre(ctx, [{ x: 0.21, y: 0 }, { x: 0.29, y: 0.07 }, { x: 0.27, y: 0.16 }], 0.095, pierre);
  dans(ctx, 0.3, 0.14, -0.62, () => {
    const ecu = courbe([{ x: -0.15, y: -0.18 }, { x: 0, y: -0.2 }, { x: 0.15, y: -0.18 }, { x: 0.15, y: 0.02 }, { x: 0, y: 0.23 }, { x: -0.15, y: 0.02 }, { x: -0.15, y: -0.18 }], 5).slice(0, -1);
    bloc(ctx, ecu, eclaircir(pierre, 0.12), graine + 4, { ep: 0.032, biseau: 0.035, ombre: 0.06 });
    for (const [c, ep] of [[PALETTE.encre, 0.066], [PALETTE.or, 0.038]] as const) {
      filet(ctx, [{ x: 0, y: -0.145 }, { x: 0, y: 0.15 }], c, ep);
      filet(ctx, [{ x: -0.105, y: -0.05 }, { x: 0.105, y: -0.05 }], c, ep);
    }
  });
  // Épaules d'un seul tenant, lames d'acier qui descendent vers chaque bras.
  bosse(ctx, ovale(0, -0.02, 0.27, 0.125, graine, 0.01), pierre, graine + 5, { ep: 0.032, ombre: 0.06, volume: 0.6 });
  for (const s of [-1, 1]) for (const x of [0.15, 0.195, 0.235]) {
    const arc = Array.from({ length: 7 }, (_, i) => ({ x: s * (x + 0.022 * Math.cos((i / 3 - 1) * 1.1)), y: -0.02 + (i / 3 - 1) * 0.118 * Math.sqrt(1 - (x / 0.275) ** 2) }));
    filet(ctx, arc, alpha(PALETTE.encre, 0.75), 0.014);
    filet(ctx, arc.map((p) => ({ x: p.x - 0.011, y: p.y })), alpha(PALETTE.jour, 0.5), 0.01);
  }
  // Panache couché vers l'arrière, puis le heaume : arête, fente des yeux et trous d'aération à l'avant.
  const panache = courbe([{ x: -0.02, y: 0 }, { x: -0.065, y: -0.1 }, { x: -0.05, y: -0.22 }, { x: 0.02, y: -0.31 }, { x: 0.09, y: -0.25 }, { x: 0.06, y: -0.12 }, { x: 0.02, y: 0 }], 5);
  bosse(ctx, panache, '#a4463c', graine + 9, { ep: 0.026, ombre: 0.04 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) filet(ctx, [{ x: 0.01 + i * 0.004, y: -0.09 - i * 0.04 }, { x: 0.01 + s * 0.045, y: -0.125 - i * 0.04 }], alpha(PALETTE.encre, 0.5), 0.01);
  const heaume = [...courbe([{ x: -0.118, y: 0.06 }, { x: -0.125, y: -0.03 }, { x: -0.07, y: -0.115 }, { x: 0.07, y: -0.115 }, { x: 0.125, y: -0.03 }, { x: 0.118, y: 0.06 }, { x: 0.06, y: 0.145 }, { x: 0, y: 0.185 }, { x: -0.06, y: 0.145 }, { x: -0.118, y: 0.06 }], 4)].slice(0, -1);
  bosse(ctx, heaume, clair, graine + 8, { ep: 0.034, ombre: 0.08, volume: 0.65 });
  filet(ctx, [{ x: 0, y: -0.1 }, { x: 0, y: 0.17 }], alpha(PALETTE.encre, 0.7), 0.03);
  filet(ctx, [{ x: 0, y: -0.095 }, { x: 0, y: 0.165 }], PALETTE.or, 0.014);
  for (const s of [-1, 1]) {
    filet(ctx, [{ x: s * 0.024, y: 0.103 }, { x: s * 0.095, y: 0.068 }], PALETTE.encre, 0.024);
    for (const [x, y] of [[0.032, 0.138], [0.055, 0.124]] as const) remplir(ctx, ovale(s * x, y, 0.007, 0.007, 1, 0, 0, 7), PALETTE.encre);
  }
}

function dame(ctx: Ctx, pierre: string, graine: number): void {
  const clair = eclaircir(pierre, 0.25);
  const n = 11;
  // Robe en corolle, traîne vers l'arrière.
  const robe = Array.from({ length: n * 6 }, (_, i) => {
    const a = (i / (n * 6)) * 6.283;
    const r = 0.37 + 0.035 * Math.abs(Math.sin((a * n) / 2)) + (Math.sin(a) < 0 ? 0.07 * Math.sin(a) ** 2 : 0);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
  bosse(ctx, robe, pierre, graine, { ep: 0.034, volume: 0.6, ombre: 0.08 });
  plis(ctx, 17, 0, 6.283, 0.17, 0.35, 1, pierre);
  filet(ctx, robe.map((p) => ({ x: p.x * 0.9, y: p.y * 0.9 })), alpha(clair, 0.9), 0.016, true);
  // Longues manches jointes sur un bouquet.
  for (const s of [-1, 1]) membre(ctx, [{ x: s * 0.16, y: 0 }, { x: s * 0.21, y: 0.13 }, { x: s * 0.05, y: 0.22 }], 0.09, eclaircir(pierre, 0.1));
  bosse(ctx, ovale(0, 0, 0.19, 0.115, graine, 0.01), eclaircir(pierre, 0.1), graine + 1, { ep: 0.026, ombre: 0.05 });
  filet(ctx, ovale(0, 0.035, 0.1, 0.075, 1, 0, 0, 20).slice(0, 11), alpha(PALETTE.encreDouce, 0.7), 0.014);
  const feuilles = contourFeuillu(0, 0.27, 0.13, graine, 9, 0.2);
  bosse(ctx, feuilles, assombrir(pierre, 0.12), graine + 2, { ep: 0.022, ombre: 0.05 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 5) * 6.283 + graine;
    const d = i === 5 ? 0 : 0.066;
    const [x, y] = [Math.cos(a) * d, 0.27 + Math.sin(a) * d];
    bosse(ctx, ovale(x, y, 0.034, 0.034, graine + i, 0.08, 0, 14), clair, graine + i, { ep: 0.014, ombre: 0.012 });
    filet(ctx, ovale(x, y, 0.014, 0.014, 1, 0, 0, 9), alpha(PALETTE.encre, 0.6), 0.009, true);
  }
  // Chevelure : nattes dans le dos, couronne de tresse.
  membre(ctx, [{ x: 0.02, y: -0.1 }, { x: -0.03, y: -0.2 }, { x: 0.01, y: -0.31 }], 0.075, eclaircir(pierre, 0.05));
  for (let i = 0; i < 4; i++) filet(ctx, [{ x: -0.045, y: -0.15 - i * 0.045 }, { x: 0.035, y: -0.17 - i * 0.045 }], alpha(PALETTE.encre, 0.6), 0.012);
  bosse(ctx, ovale(0, -0.01, 0.12, 0.135, graine, 0.01), clair, graine + 5, { ep: 0.03, ombre: 0.06, volume: 0.7 });
  for (const k of [-0.6, -0.25, 0.1, 0.45]) filet(ctx, [{ x: k * 0.13, y: 0.07 }, { x: k * 0.17, y: -0.02 }, { x: k * 0.07, y: -0.12 }], alpha(PALETTE.encreDouce, 0.6), 0.01);
  const tresse = ovale(0, -0.01, 0.092, 0.1, graine, 0.01, 0, 26);
  filet(ctx, tresse, PALETTE.encre, 0.036, true);
  ctx.save();
  ctx.setLineDash([0.03, 0.016]);
  filet(ctx, tresse, PALETTE.or, 0.022, true);
  ctx.restore();
}

function lion(ctx: Ctx, pierre: string, graine: number): void {
  const clair = eclaircir(pierre, 0.2);
  const sombre = assombrir(pierre, 0.22);
  // Queue qui contourne la croupe.
  const queue = courbe([{ x: 0.03, y: -0.44 }, { x: 0.2, y: -0.5 }, { x: 0.35, y: -0.36 }, { x: 0.33, y: -0.14 }], 6);
  membre(ctx, queue, 0.045, pierre);
  bosse(ctx, ovale(0.325, -0.09, 0.045, 0.07, graine, 0.1), sombre, graine, { ep: 0.02, ombre: 0.02 });
  // Pattes avant allongées, griffes.
  for (const s of [-1, 1]) {
    const patte = rectangleArrondi(s * 0.145, 0.33, 0.13, 0.42, 0.06);
    bosse(ctx, patte, pierre, graine + s, { ep: 0.028, ombre: 0.05 });
    bosse(ctx, ovale(s * 0.145, 0.5, 0.082, 0.062, graine + s, 0.03), clair, graine + 2 + s, { ep: 0.024, ombre: 0.02 });
    for (const k of [-0.03, 0, 0.03]) filet(ctx, [{ x: s * 0.145 + k, y: 0.51 }, { x: s * 0.145 + k, y: 0.555 }], PALETTE.encre, 0.013);
  }
  // Corps couché et cuisses.
  bosse(ctx, ovale(0, -0.17, 0.215, 0.32, graine, 0.015), pierre, graine + 4, { ep: 0.032, ombre: 0.07, volume: 0.65 });
  for (const s of [-1, 1]) bosse(ctx, ovale(s * 0.185, -0.29, 0.105, 0.165, graine + s, 0.02, s * 0.25), eclaircir(pierre, 0.06), graine + 5 + s, { ep: 0.026, ombre: 0.04 });
  for (let i = 0; i < 6; i++) filet(ctx, [{ x: -0.045, y: -0.1 - i * 0.05 }, { x: 0, y: -0.115 - i * 0.05 }, { x: 0.045, y: -0.1 - i * 0.05 }], alpha(PALETTE.encreDouce, 0.55), 0.012);
  // Crinière en deux couronnes de mèches, face devant.
  for (const [r, n, c] of [[0.29, 15, sombre], [0.215, 12, assombrir(pierre, 0.05)]] as const) {
    const meches = Array.from({ length: n * 5 }, (_, i) => {
      const u = (i / 5) % 1;
      const a = (i / (n * 5)) * 6.283;
      const k = 0.82 + 0.24 * Math.sin(u * Math.PI) ** 0.8 * (0.85 + 0.3 * hacher(graine, Math.floor(i / 5), n));
      return { x: Math.cos(a) * r * k, y: 0.14 + Math.sin(a) * r * k };
    });
    bosse(ctx, meches, c, graine + n, { ep: 0.026, ombre: 0.05, volume: 0.5 });
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * 6.283;
      filet(ctx, [{ x: Math.cos(a) * r * 0.5, y: 0.14 + Math.sin(a) * r * 0.5 }, { x: Math.cos(a + 0.08) * r * 0.84, y: 0.14 + Math.sin(a + 0.08) * r * 0.84 }], alpha(assombrir(pierre, 0.7), 0.5), 0.012);
    }
  }
  for (const s of [-1, 1]) bosse(ctx, ovale(s * 0.105, 0.07, 0.042, 0.042, graine + s, 0.05), pierre, graine + 8, { ep: 0.02, ombre: 0.02 });
  bosse(ctx, ovale(0, 0.17, 0.118, 0.135, graine, 0.015), clair, graine + 9, { ep: 0.028, ombre: 0.05, volume: 0.6 });
  bosse(ctx, ovale(0, 0.265, 0.075, 0.06, graine, 0.02), eclaircir(pierre, 0.32), graine + 10, { ep: 0.02, ombre: 0.02 });
  remplir(ctx, [{ x: -0.032, y: 0.262 }, { x: 0.032, y: 0.262 }, { x: 0, y: 0.295 }], PALETTE.encre);
  filet(ctx, [{ x: 0, y: 0.29 }, { x: 0, y: 0.318 }], PALETTE.encre, 0.012);
  for (const s of [-1, 1]) {
    filet(ctx, [{ x: s * 0.075, y: 0.175 }, { x: s * 0.035, y: 0.2 }], PALETTE.encre, 0.022);
    filet(ctx, [{ x: s * 0.02, y: 0.08 }, { x: s * 0.022, y: 0.21 }], alpha(PALETTE.encreDouce, 0.5), 0.01);
  }
}

export const statue: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const R = fiche.rayon;
  const H = fiche.hauteur;
  const socle = d.nuance(eclaircir(PALETTE.pierre, 0.06), 1, 0.08);
  const taille = d.nuance(d.teinte ?? [PALETTE.pierreGrise, PALETTE.marbre, '#c9a873'][modele]!, 2, 0.06);
  const base = (k: number): Vec[] =>
    modele === 1 ? ovale(0, 0, R * k, R * k, 3, 0.004, 0, 44) : modele === 0 ? polygoneRegulier(0, 0, R * k * 1.05, 8, Math.PI / 8) : rectangleArrondi(0, 0, R * 1.62 * k, R * 2 * k, 0.03);
  return [
    objet('exterieurBas', [base(1)], (ctx) => {
      herbes(ctx, base(1), graine, 0.4);
      if (modele === 1) anneauPierres(ctx, R * 0.6, R, 12, assombrir(socle, 0.1), graine, { ep: 0.02, saillie: 0.008 });
      else cadrePierres(ctx, base(1), base(0.72), modele === 0 ? 1 : 3, assombrir(socle, 0.1), graine, 0.02);
      contourEncre(ctx, base(1), { ep: 0.038, graine });
    }, (ctx, env) => ombreVolume(ctx, base(1), 0.3, env)),
    objet('exterieurHaut', [], (ctx) => {
      ombreContact(ctx, base(0.84), 0.06, 0.55);
      bloc(ctx, base(0.84), eclaircir(socle, 0.12), graine, { ep: 0.032, biseau: 0.045 });
      voilePeint(ctx, base(0.84), { graine, force: 0.3, taille: 1.2 });
      filet(ctx, base(0.75), alpha(PALETTE.encreDouce, 0.55), 0.014, true);
      dans(ctx, 0, modele === 2 ? 0 : 0.02, 0, () => [chevalier, dame, lion][modele]!(ctx, taille, graine), modele === 2 ? 0.98 : 0.95);
    }, (ctx, env) => {
      ombreEntre(ctx, base(0.84), 0.2, 0.95, env);
      if (modele === 2) {
        ombreEntre(ctx, ovale(0, -0.1, 0.24, 0.38), 0.95, 1.45, env);
        ombreEntre(ctx, ovale(0, 0.14, 0.25, 0.25), 0.95, 1.7, env);
        return;
      }
      ombreEntre(ctx, ovale(0, 0, modele ? 0.3 : 0.24, modele ? 0.3 : 0.2), 0.95, H * 0.72, env);
      ombreEntre(ctx, ovale(0, 0, 0.28, 0.14), H * 0.72, H * 0.86, env);
      ombreEntre(ctx, ovale(0, 0, 0.11, 0.12), H * 0.86, H, env);
    }),
  ];
};

// ---------------------------------------------------------------- Kiosque

export const kiosque: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const R = fiche.rayon * 1.04;
  const H = fiche.hauteur;
  const t = Math.PI / 8;
  const oct = (r: number): Vec[] => polygoneRegulier(0, 0, r, 8, t);
  const bois = d.nuance(d.teinte ?? '#a9743f', 1, 0.12);
  const pierre = d.nuance(PALETTE.pierre, 2, 0.08);
  const tuile = d.nuance(PALETTE.toitBardeau, 3, 0.13);
  const sol = oct(R * 0.9);
  const rp = R * 0.845;
  const poteaux = oct(rp);
  const milieu = (i: number): number => t + ((i + 0.5) / 8) * 6.283;
  // Côté ouvert : celui qui regarde vers y positif.
  const entree = 1;

  const pied = objet('exterieurBas', [oct(R)], (ctx) => {
    herbes(ctx, oct(R), graine, 0.4);
    cadrePierres(ctx, oct(R), oct(R * 0.88), 3, pierre, graine, 0.022);
    // Plancher en huit quartiers, lames parallèles à chaque côté.
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const quartier = [{ x: 0, y: 0 }, sol[i]!, sol[j]!];
      const a = milieu(i);
      ctx.save();
      tracer(ctx, quartier);
      ctx.clip();
      ctx.rotate(a);
      const apo = R * 0.9 * Math.cos(t);
      const n = 9;
      for (let k = modele ? 0 : 4; k < n; k++) {
        const x = (apo * (k + 0.5)) / n;
        latte(ctx, x, 0, 2 * (apo / n) * (k + 1) * Math.tan(t) + 0.06, apo / n, varierDe(bois, hacher(graine, i, k), hacher(graine, i, k, 1), 0.14), { angle: Math.PI / 2, graine: graine + i * 20 + k, usure, ep: 0.014, relief: 0.5 });
      }
      ctx.restore();
      filet(ctx, [{ x: 0, y: 0 }, sol[i]!], alpha(PALETTE.encre, 0.75), 0.02);
    }
    voilePeint(ctx, sol, { graine, force: 0.25, taille: 2 });
    contourEncre(ctx, sol, { ep: 0.03, graine });
    contourEncre(ctx, oct(R), { ep: 0.044, graine });
    // Marche devant l'entrée.
    dans(ctx, 0, 0, milieu(entree), () => {
      const marche = rectangleArrondi(R * 0.985, 0, 0.2, 0.86, 0.03);
      bloc(ctx, marche, eclaircir(pierre, 0.16), graine, { ep: 0.032, biseau: 0.04 });
    });
  }, (ctx, env) => ombreVolume(ctx, oct(R), 0.3, env));

  const garde = (ctx: Ctx): void => {
    for (let i = 0; i < 8; i++) {
      if (i === entree) continue;
      const [a, b] = [poteaux[i]!, poteaux[(i + 1) % 8]!];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const an = Math.atan2(b.y - a.y, b.x - a.x);
      ombreContact(ctx, rectangle(c.x, c.y, L, 0.09, an), 0.05, 0.45);
      latte(ctx, c.x, c.y, L, 0.085, eclaircir(bois, 0.22), { angle: an, graine: graine + 60 + i, usure, ep: 0.024, relief: 1 });
    }
    poteaux.forEach((p, i) => dans(ctx, p.x, p.y, t + (i / 8) * 6.283, () => poteau(ctx, 0, 0, 0.17, eclaircir(bois, 0.12), graine + i)));
  };

  /** Pans de bardeaux entre les rayons r0 et r1. */
  const couverture = (ctx: Ctx, r0: number, r1: number, rang: number): void => {
    const [hautPts, basPts] = [oct(r0), oct(r1)];
    ombreContact(ctx, basPts, 0.1, 0.5);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const pan = [hautPts[i]!, basPts[i]!, basPts[j]!, hautPts[j]!];
      bardeaux(ctx, pan, { angle: milieu(i), teinte: tuile, graine: graine + i, rang, largeur: 0.14, usure });
      eclairerPan(ctx, pan, milieu(i), 0.5);
    }
    basPts.forEach((p, i) => {
      const q = hautPts[i]!;
      const L = Math.hypot(p.x - q.x, p.y - q.y);
      latte(ctx, (p.x + q.x) / 2, (p.y + q.y) / 2, L, 0.07, eclaircir(tuile, 0.22), { angle: t + (i / 8) * 6.283, graine: graine + 80 + i, ep: 0.022, relief: 1 });
    });
    contourEncre(ctx, basPts, { ep: 0.042, graine });
  };

  const epi = (ctx: Ctx): void => {
    bosse(ctx, polygoneRegulier(0, 0, 0.15, 8, t), eclaircir(tuile, 0.1), graine, { ep: 0.026, ombre: 0.05 });
    bosse(ctx, ovale(0, 0, 0.085, 0.085, 1, 0), PALETTE.or, graine, { ep: 0.022, volume: 0.75 });
    rivet(ctx, 0, 0, 0.02, PALETTE.or);
  };

  const ombres = objet('exterieurHaut', [], (ctx) => {
    garde(ctx);
    if (modele === 0) {
      // Bouts de chevrons, du toit vers les poteaux.
      poteaux.forEach((p, i) => latte(ctx, p.x * 0.85, p.y * 0.85, rp * 0.36, 0.075, bois, { angle: t + (i / 8) * 6.283, graine: graine + 30 + i, ep: 0.022 }));
      couverture(ctx, 0.12, R * 0.65, 0.17);
      epi(ctx);
      return;
    }
    // Charpente nue : chevrons et deux cours de pannes, lierre qui grimpe, petit chapeau de bardeaux.
    for (const k of [0.66, 0.46]) {
      const o = oct(R * k);
      o.forEach((a, i) => {
        const b = o[(i + 1) % 8]!;
        const an = Math.atan2(b.y - a.y, b.x - a.x);
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        ombreContact(ctx, rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, L, 0.05, an), 0.05, 0.35);
        latte(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, L, 0.06, eclaircir(bois, 0.12), { angle: an, graine: graine + i + k * 100, ep: 0.02 });
      });
    }
    poteaux.forEach((p, i) => {
      const a = t + (i / 8) * 6.283;
      ombreContact(ctx, rectangle(p.x * 0.55, p.y * 0.55, rp * 0.92, 0.08, a), 0.06, 0.4);
      latte(ctx, p.x * 0.56, p.y * 0.56, rp * 0.96, 0.09, eclaircir(bois, 0.26), { angle: a, graine: graine + 30 + i, usure, ep: 0.026, relief: 1 });
    });
    lierre(ctx, poteaux, graine);
    couverture(ctx, 0.12, R * 0.34, 0.14);
    epi(ctx);
  }, (ctx, env) => {
    for (const p of poteaux) ombreVolume(ctx, ovale(p.x, p.y, 0.07, 0.07), H * 0.8, env);
    if (modele === 0) ombreEntre(ctx, oct(R * 0.65), H * 0.8, H, env);
    else {
      ombreSuspendue(ctx, oct(R * 0.34), H, env);
      poteaux.forEach((p, i) => ombreSuspendue(ctx, rectangle(p.x * 0.56, p.y * 0.56, rp * 0.96, 0.08, t + (i / 8) * 6.283), H * 0.9, env));
      for (const k of [0.66, 0.46]) oct(R * k).forEach((a, i, o) => {
        const b = o[(i + 1) % 8]!;
        ombreSuspendue(ctx, rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y), 0.06, Math.atan2(b.y - a.y, b.x - a.x)), H * 0.88, env);
      });
    }
  });
  return [pied, ombres];
};

/** Feuilles de lierre le long de quelques chevrons, touffues près des poteaux. */
function lierre(ctx: Ctx, poteaux: readonly Vec[], graine: number): void {
  const depart = Math.floor(hacher(graine, 41) * 8);
  const feuilles: { x: number; y: number; r: number; a: number; c: string }[] = [];
  for (const [saut, portee, nb] of [[0, 0.62, 46], [1, 0.3, 20], [4, 0.45, 30]] as const) {
    const p = poteaux[(depart + saut) % 8]!;
    for (let i = 0; i < nb; i++) {
      const u = hacher(graine, i, saut, 42) ** 1.5 * portee;
      const large = 0.17 * (1 - u / portee) + 0.05;
      feuilles.push({
        x: p.x * (1.03 - u) + (hacher(graine, i, saut, 43) - 0.5) * large * 2,
        y: p.y * (1.03 - u) + (hacher(graine, i, saut, 44) - 0.5) * large * 2,
        r: 0.05 + 0.03 * hacher(graine, i, saut, 45),
        a: hacher(graine, i, saut, 46) * 6.283,
        c: melanger('#2f6a30', '#8dbb45', hacher(graine, i, saut, 47) ** 1.4),
      });
    }
  }
  const forme = (f: (typeof feuilles)[number], k: number): Vec[] =>
    ([[1, 0], [0.35, 0.35], [0.25, 0.85], [-0.3, 0.45], [-0.7, 0.55], [-0.5, 0], [-0.7, -0.55], [-0.3, -0.45], [0.25, -0.85], [0.35, -0.35]] as const).map(([u, v]) => ({
      x: f.x + (Math.cos(f.a) * u - Math.sin(f.a) * v) * f.r * k,
      y: f.y + (Math.sin(f.a) * u + Math.cos(f.a) * v) * f.r * k,
    }));
  for (const f of feuilles) remplir(ctx, forme(f, 1.45).map((p) => ({ x: p.x + 0.012, y: p.y + 0.016 })), alpha('#142a1c', 0.8));
  for (const f of feuilles) {
    const p = forme(f, 1.1);
    remplir(ctx, p, f.c);
    filet(ctx, p, alpha('#17311c', 0.85), 0.01, true);
  }
}

