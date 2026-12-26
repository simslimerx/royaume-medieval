import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { tissu } from '../textures';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { boiseries, metalBati, metalDe } from './finir';
import { baguette, capitons, couronneRoyale, damas, dorure, etoile, frange, galonner, gemme, gland, hermine, lys, metal, perles, rideau, rinceau, rosaceIncrustee, velours } from './ornements';
import { type Ctx, type Plan, type PlanFiche, boule, couture, coussin, cylindre, etoffe, filet, fleuron, latte, objetMeuble, onduler, patine } from './outils';

/**
 * Lits à ciel, niveaux 5 à 9 : un seul dessin, que la finition enrichit. Quatre colonnes portent un cadre ; vu du dessus,
 * le ciel de lit reste ajouré pour qu'on voie toujours le couvre-lit et les oreillers. La tête est du côté y négatif.
 */

interface Etoffes {
  couvre: string;
  rideau: string;
  accent: string;
}

/** Étoffes par degré d'ornement (1 à 5), puis par modèle. */
const ETOFFES: readonly (readonly Etoffes[])[] = [
  [{ couvre: '#b0503a', rideau: '', accent: '#e3c17a' }, { couvre: '#5b7f4a', rideau: '', accent: '#e6cf94' }, { couvre: '#456f97', rideau: '', accent: '#e8d9b4' }],
  [{ couvre: '#ead9b0', rideau: '#b8433a', accent: '#a8322e' }, { couvre: '#ead9b0', rideau: '#6f9a68', accent: '#3f7048' }, { couvre: '#ead9b0', rideau: '#5f8fb8', accent: '#34648f' }],
  [{ couvre: '#1f5a45', rideau: '#276b50', accent: '#8dba6a' }, { couvre: '#8e1f33', rideau: '#a3243a', accent: '#d8763f' }, { couvre: '#56307a', rideau: '#673a8f', accent: '#c07fb0' }],
  [{ couvre: '#a32537', rideau: '#b92f42', accent: '#e58a72' }, { couvre: '#27549a', rideau: '#3466b3', accent: '#8fb6e0' }, { couvre: '#1f7358', rideau: '#29886a', accent: '#8fcaa2' }],
  [{ couvre: '#1f3f9e', rideau: '#2a51bd', accent: '#7fa8f0' }, { couvre: '#7c1c5c', rideau: '#96246e', accent: '#d87ab8' }, { couvre: '#0f6f52', rideau: '#158a65', accent: '#6fd0a4' }],
];

export function litACiel(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = Math.max(1, f.ornement);
  const tons = ETOFFES[rang - 1]![modele]!;
  const { bois, moulure } = boiseries(p, [1, 1], [0.07, 0.07]);
  const couvre = p.nuance(p.teinte ?? tons.couvre, 3, 0.07);
  const tenture = p.nuance(p.teinte ?? tons.rideau, 3, 0.07);
  const drap = p.nuance('#f0e7d0', 4, 0.03);
  // Largeur du cadre du ciel, puis de la colonne.
  const e = 0.07 + rang * 0.008;
  const col = 0.15 + rang * 0.012;
  const lm = l - 2 * e + 0.02;
  const haut = -h / 2 + e + 0.03;
  const bas = h / 2 - e - 0.01;
  const contour = rectangle(0, 0, l, h);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const or = metalDe(p, env, 2);
      const orBati = metalBati(p, env, 2);
      remplir(ctx, rectangle(0, 0, l - 0.03, h - 0.03), assombrir(bois, 0.6));
      const matelas = onduler(rectangleArrondi(0, (haut + bas) / 2, lm, bas - haut, 0.05), 0.004, graine);
      tissu(ctx, matelas, { graine, teinte: drap, plis: 0.35, usure: 0 });
      contourEncre(ctx, matelas, { ep: 0.022, graine });
      oreillers(ctx, p, rang, haut, lm, rang === 2 ? tons.accent : couvre, drap, or);
      couverture(ctx, p, rang, haut + 0.47, bas, lm, couvre, tons.accent, drap, or);
      ombreInterne(ctx, matelas, 0.1, 0.42);

      // Rideaux : attachés aux colonnes, puis tirés tout le long pour le velours et la soie.
      const W = 0.16 + rang * 0.012;
      if (rang >= 2) {
        const x = l / 2 - e - W * 0.36;
        const galon = rang >= 3 ? or : '#f0dda8';
        for (const s of [-1, 1]) {
          const [y0, y1] = [-h / 2 + col * 0.8, h / 2 - col * 0.8];
          const t = [0, 0, 0.27, 0.42, 0.2, 0.2][rang]!;
          rideau(ctx, s * x, y0, s * x, y0 + h * (t + 0.02), W, tenture, graine + 30 + s, { galon, embrasse: 0.72 });
          rideau(ctx, s * x, y1, s * x, y1 - h * t, W, tenture, graine + 33 + s, { galon, embrasse: 0.72 });
        }
      }
      if (rang >= 4) ciel(ctx, p, rang, l - 2 * e, h - 2 * e, tenture, tons.accent, or);
      else if (rang === 3) lambrequin(ctx, p, l - 2 * e, -h / 2 + e, tenture, or);

      // Le bâti seul suit la finition offerte : traverses et colonnes. Leur taille reste celle du lit.
      const orne = Math.max(1, p.bati.ornement);
      cadre(ctx, p, orne, e, bois, moulure, orBati);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) colonne(ctx, p, orne, sx * (l / 2 - col / 2), sy * (h / 2 - col / 2), col, moulure, orBati);
      patine(ctx, contour, p, 0.03);
      if (rang === 5) couronneRoyale(ctx, 0, -h / 2 + 0.085, 0.13, eclaircir(or, 0.12), f.pierres![0]);
    }),
  ];
}

function oreillers(ctx: Ctx, p: PlanFiche, rang: number, haut: number, lm: number, couvre: string, drap: string, or: string): void {
  const { graine } = p;
  // Traversin d'étoffe assortie, embouts froncés.
  const boudin = onduler(rectangleArrondi(0, haut + 0.09, lm * 0.96, 0.17, 0.06), 0.004, graine + 2);
  ombreContact(ctx, boudin, 0.05, 0.5);
  velours(ctx, boudin, eclaircir(couvre, 0.08), graine + 2);
  cylindre(ctx, boudin, 0.75);
  for (const s of [-1, 1]) {
    filet(ctx, [{ x: s * lm * 0.38, y: haut + 0.01 }, { x: s * lm * 0.385, y: haut + 0.17 }], or, 0.022);
    filet(ctx, [{ x: s * lm * 0.41, y: haut + 0.01 }, { x: s * lm * 0.415, y: haut + 0.17 }], or, 0.01);
  }
  contourEncre(ctx, boudin, { ep: 0.024, graine });
  const jeu = (p.tirage(5) - 0.5) * 0.07;
  for (const s of [-1, 1]) {
    const [x, y, a] = [s * lm * 0.245, haut + 0.3, s * (0.03 + jeu)];
    coussin(ctx, x, y, lm * 0.47, 0.32, eclaircir(drap, 0.25), graine + 3 + s, { angle: a });
    filet(ctx, rectangleArrondi(x, y, lm * 0.37, 0.225, 0.03, a), alpha(rang >= 3 ? or : couvre, 0.9), 0.014, true);
    if (rang >= 2) fleuron(ctx, x, y, 0.04, 6, alpha(couvre, 0.9), or);
  }
  // Petits coussins d'apparat, de plus en plus nombreux.
  if (rang >= 3) coussin(ctx, 0, haut + 0.36, 0.34, 0.24, couvre, graine + 8, { bouton: rang === 3 });
  if (rang >= 4) {
    filet(ctx, rectangleArrondi(0, haut + 0.36, 0.27, 0.17, 0.02), or, 0.014, true);
    if (rang === 5) lys(ctx, 0, haut + 0.36, 0.062, or);
    else etoile(ctx, 0, haut + 0.36, 0.062, 6, 0.45, or, assombrir(or, 0.4));
  }
}

/** Couvre-lit : courtepointe en carreaux, ramages, velours capitonné, damas, puis semis de lys bordé d'hermine. */
function couverture(ctx: Ctx, p: PlanFiche, rang: number, y0: number, y1: number, l: number, couleur: string, accent: string, drap: string, or: string): void {
  const { graine } = p;
  const H = y1 - y0;
  const cy = (y0 + y1) / 2;
  const forme = onduler(rectangle(0, cy, l, H), 0.007, graine + 20);
  const fonce = assombrir(couleur, 0.35);
  const clair = melanger(couleur, accent, rang === 2 ? 0.8 : 0.45);
  etoffe(ctx, forme, { graine: graine + 20, teinte: couleur, plis: rang === 3 ? 0.2 : 0.55, usure: 0, ep: 0.028, epaisseur: 0.055 }, () => {
    const zone = { y: y0 + 0.13 + (H - 0.13) / 2, h: H - 0.13 };
    if (rang === 1) {
      // Courtepointe : carrés cousus, une étoile dans un sur deux.
      const [nx, ny] = [5, 5];
      const [tx, ty] = [(l - 0.2) / nx, (zone.h - 0.2) / ny];
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const [x, y] = [(i - (nx - 1) / 2) * tx, zone.y + (j - (ny - 1) / 2) * ty];
          const plein = (i + j) & 1;
          remplir(ctx, rectangle(x, y, tx, ty), plein ? alpha(fonce, 0.8) : alpha(p.nuance(melanger(couleur, accent, 0.72), 40 + i * 5 + j, 0.07), 0.92));
          if (plein) fleuron(ctx, x, y, tx * 0.36, 8, accent, '#c9493a', 0.39);
          else etoile(ctx, x, y, tx * 0.36, 4, 0.36, couleur, fonce);
        }
      }
      for (let i = 0; i <= nx; i++) couture(ctx, [{ x: (i - nx / 2) * tx, y: zone.y - (ny * ty) / 2 }, { x: (i - nx / 2) * tx, y: zone.y + (ny * ty) / 2 }], alpha(PALETTE.encre, 0.75), false, 0.02);
      for (let j = 0; j <= ny; j++) couture(ctx, [{ x: (-nx / 2) * tx, y: zone.y + (j - ny / 2) * ty }, { x: (nx / 2) * tx, y: zone.y + (j - ny / 2) * ty }], alpha(PALETTE.encre, 0.75), false, 0.02);
      galonner(ctx, 0, zone.y, l - 0.03, zone.h - 0.03, 0.08, fonce, accent);
    } else if (rang === 2) {
      // Ramages : quatre tiges fleuries autour d'un bouquet central.
      galonner(ctx, 0, zone.y, l - 0.05, zone.h - 0.05, 0.11, accent, or);
      for (const s of [-1, 1]) {
        rinceau(ctx, s * l * 0.3, zone.y + zone.h * 0.36, s * l * 0.3, zone.y - zone.h * 0.36, 0.07, 7, accent, clair, false);
        rinceau(ctx, s * l * 0.06, zone.y + zone.h * 0.36, s * l * 0.2, zone.y + zone.h * 0.3, 0.045, 2, accent, clair, false);
        for (const v of [-0.32, 0, 0.32]) fleuron(ctx, s * l * 0.3, zone.y + v * zone.h, 0.07, 6, accent, couleur);
        fleuron(ctx, 0, zone.y + s * zone.h * 0.33, 0.075, 6, accent, couleur);
      }
      fleuron(ctx, 0, zone.y, 0.21, 10, accent, couleur);
      fleuron(ctx, 0, zone.y, 0.14, 10, couleur, accent, 0.31);
      fleuron(ctx, 0, zone.y, 0.09, 6, accent, fonce);
    } else if (rang === 3) {
      velours(ctx, rectangle(0, zone.y, l + 0.1, zone.h + 0.2), couleur, graine + 21);
      capitons(ctx, 0, zone.y, l - 0.27, zone.h - 0.27, 0.2, couleur, or);
      galonner(ctx, 0, zone.y, l - 0.05, zone.h - 0.05, 0.1, fonce, or);
    } else if (rang === 4) {
      damas(ctx, rectangle(0, zone.y, l, zone.h), 0.21, alpha(accent, 0.62), alpha(or, 0.95));
      galonner(ctx, 0, zone.y, l - 0.05, zone.h - 0.05, 0.12, fonce, or);
      perles(ctx, rectangle(0, zone.y, l - 0.17, zone.h - 0.17), 0.075, 0.011, or);
    } else {
      velours(ctx, rectangle(0, zone.y, l + 0.1, zone.h + 0.2), couleur, graine + 21);
      for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) if ((i + j) & 1) lys(ctx, i * l * 0.115, zone.y + j * zone.h * 0.1, 0.045, or, false);
      galonner(ctx, 0, zone.y, l - 0.05, zone.h - 0.05, 0.12, fonce, or);
      perles(ctx, rectangle(0, zone.y, l - 0.17, zone.h - 0.17), 0.075, 0.012, or);
    }
    // Le lit est rembourré : flancs plus sombres.
    const dg = ctx.createLinearGradient(-l / 2, 0, l / 2, 0);
    for (const [t, c, a] of [[0, PALETTE.fondOmbre, 0.24], [0.13, PALETTE.fondOmbre, 0], [0.32, PALETTE.jour, 0.16], [0.75, PALETTE.fondOmbre, 0], [1, PALETTE.fondOmbre, 0.36]] as const) dg.addColorStop(t, alpha(c, a));
    ctx.fillStyle = dg;
    ctx.fillRect(-l, y0 - 0.05, l * 2, H + 0.1);
  });
  if (rang === 1) {
    // Plaid de laine plié au pied du lit, à franges.
    const y = y1 - 0.18;
    const plaid = onduler(rectangleArrondi(0.01, y, l + 0.005, 0.27, 0.02), 0.009, graine + 25);
    etoffe(ctx, plaid, { graine: graine + 25, teinte: fonce, teinte2: accent, motif: 'carreaux', pas: 0.045, plis: 0.5, usure: 0 }, () => {
      for (const v of [-0.1, 0.1]) filet(ctx, [{ x: -l, y: y + v }, { x: l, y: y + v }], or, 0.02);
    });
  }
  if (rang === 5) {
    // Hermine rabattue à la tête et jetée au pied.
    hermine(ctx, onduler(rectangleArrondi(0, y1 - 0.17, l + 0.005, 0.26, 0.03), 0.008, graine + 24), graine);
    for (const s of [-1, 1]) dorure(ctx, [{ x: -l / 2 + 0.01, y: y1 - 0.17 + s * 0.125 }, { x: l / 2 - 0.01, y: y1 - 0.17 + s * 0.125 }], or, 0.018);
  }
  const revers = onduler(rectangleArrondi(0, y0 + 0.06, l + 0.005, 0.17, 0.03), 0.007, graine + 22);
  if (rang === 5) hermine(ctx, revers, graine + 3);
  else {
    etoffe(ctx, revers, { graine: graine + 22, teinte: drap, plis: 0.35, usure: 0 }, () => {
      const ton = rang === 2 ? accent : couleur;
      filet(ctx, [{ x: -l, y: y0 + 0.11 }, { x: l, y: y0 + 0.11 }], alpha(ton, 0.9), 0.018);
      if (rang >= 2) rinceau(ctx, -l * 0.46, y0 + 0.055, l * 0.46, y0 + 0.055, 0.026, 13, alpha(ton, 0.8), alpha(rang === 4 ? or : ton, 0.85), false);
    });
  }
  if (rang >= 3) frange(ctx, { x: -l / 2 + 0.01, y: y1 }, { x: l / 2 - 0.01, y: y1 }, 0.035, or, -1);
}

/** Cadre du ciel de lit : traverses de bois, de bois incrusté, puis dorées et serties. */
function cadre(ctx: Ctx, p: Plan, rang: number, e: number, bois: string, moulure: string, or: string): void {
  const { l, h, graine, bati: f } = p;
  const cotes = [[0, -h / 2 + e / 2, l, 0], [0, h / 2 - e / 2, l, 0], [-l / 2 + e / 2, 0, h, Math.PI / 2], [l / 2 - e / 2, 0, h, Math.PI / 2]] as const;
  cotes.forEach(([x, y, L, a], i) => {
    if (rang >= 4) {
      baguette(ctx, x, y, L, e, or, graine + i, { angle: a, motif: 'feuilles' });
      return;
    }
    ombreContact(ctx, rectangle(x, y, L, e, a), 0.05, 0.5);
    latte(ctx, x, y, L, e, i % 2 ? bois : moulure, { angle: a, graine: graine + 10 + i, usure: 0.05, ep: 0.026 });
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    if (rang === 1) for (const s of [-1, 1]) filet(ctx, [{ x: -L / 2 + 0.12, y: s * e * 0.2 }, { x: L / 2 - 0.12, y: s * e * 0.2 }], alpha(or, 0.9), 0.009);
    else if (rang === 2) rinceau(ctx, -L / 2 + 0.16, 0, L / 2 - 0.16, 0, e * 0.36, Math.round(L / 0.14), eclaircir(moulure, 0.35), eclaircir(moulure, 0.5));
    else {
      const [clair, , accent] = f.marqueterie ?? [or, bois, or];
      const n = Math.round((L - 0.3) / 0.085);
      for (let k = 0; k <= n; k++) {
        const u = -L / 2 + 0.15 + (k / n) * (L - 0.3);
        remplir(ctx, [{ x: u - 0.034, y: 0 }, { x: u, y: -e * 0.27 }, { x: u + 0.034, y: 0 }, { x: u, y: e * 0.27 }], k % 2 ? accent : clair);
      }
      for (const s of [-1, 1]) dorure(ctx, [{ x: -L / 2 + 0.1, y: s * e * 0.42 }, { x: L / 2 - 0.1, y: s * e * 0.42 }], or, 0.012);
    }
    ctx.restore();
  });
  if (rang !== 5) return;
  // Pierres serties au milieu de chaque côté et au quart des longueurs.
  const [a, b, c] = f.pierres!;
  for (const s of [-1, 1]) {
    for (const [k, t] of [[-0.25, b], [0, a], [0.25, b]] as const) gemme(ctx, s * (l / 2 - e / 2), k * h, k ? 0.024 : 0.032, t, or, { rx: 0.85 });
    for (const [k, t] of [[-0.24, c], [0.24, c]] as const) {
      gemme(ctx, k * l * s, -h / 2 + e / 2, 0.024, t, or);
      gemme(ctx, k * l * s, h / 2 - e / 2, 0.024, t, or);
    }
  }
  gemme(ctx, 0, h / 2 - e / 2, 0.036, a, or, { rx: 1.3 });
}

/** Tête de colonne : bague de bois tourné, collier de métal, pomme de pin ou pierre. */
function colonne(ctx: Ctx, p: Plan, rang: number, x: number, y: number, t: number, bois: string, or: string): void {
  const { graine, bati: f } = p;
  const r = t / 2;
  const disque = (k: number): Vec[] => ovale(x, y, r * k, r * k, graine, 0.008, 0, 34);
  ombreContact(ctx, disque(1), 0.06, 0.55);
  if (rang >= 4) metal(ctx, disque(1), or, graine, { ep: 0.026 });
  else {
    remplir(ctx, disque(1), eclaircir(bois, 0.12));
    bomber(ctx, disque(1), 0.6);
    contourEncre(ctx, disque(1), { ep: 0.026, graine });
  }
  if (rang >= 2) dorure(ctx, disque(0.74), rang >= 4 ? eclaircir(or, 0.3) : or, 0.013, true);
  else filet(ctx, disque(0.74), alpha(PALETTE.encre, 0.6), 0.012, true);
  // Cannelures de la colonne torse.
  ctx.strokeStyle = alpha(PALETTE.encre, 0.55);
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283;
    ctx.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.3) * r * 0.7, y + Math.sin(a + 0.3) * r * 0.7, x + Math.cos(a + 0.8) * r * 0.5, y + Math.sin(a + 0.8) * r * 0.5);
  }
  ctx.stroke();
  boule(ctx, x, y, r * 0.44, or, graine);
  if (rang === 5) gemme(ctx, x, y, r * 0.3, f.pierres![2]);
}

/** Bandeau de velours festonné qui retombe du ciel, à la tête. */
function lambrequin(ctx: Ctx, p: PlanFiche, l: number, y: number, teinte: string, or: string): void {
  const n = 7;
  const t = 0.115;
  const bord = Array.from({ length: n * 8 + 1 }, (_, i) => {
    const u = i / (n * 8);
    return { x: (0.5 - u) * l, y: y + t * (0.45 + 0.55 * Math.abs(Math.sin(u * n * Math.PI))) };
  });
  const forme = [{ x: -l / 2, y: y - 0.02 }, { x: l / 2, y: y - 0.02 }, ...bord];
  ombreContact(ctx, forme, 0.05, 0.55);
  velours(ctx, forme, teinte, p.graine + 50, 0.6);
  contourEncre(ctx, forme, { ep: 0.022, graine: p.graine });
  dorure(ctx, bord.map((q) => ({ x: q.x, y: q.y - 0.014 })), or, 0.014);
  for (let i = 1; i < n; i++) gland(ctx, (i / n - 0.5) * l, y + t * 0.4, 0.045, Math.PI / 2, or);
}

/** Ciel ajouré : volants festonnés autour du cadre, voile léger froncé vers un médaillon. Le couvre-lit reste visible au travers. */
function ciel(ctx: Ctx, p: PlanFiche, rang: number, l: number, h: number, teinte: string, accent: string, or: string): void {
  const { graine, finition: f } = p;
  const zone = rectangle(0, 0, l, h);
  ctx.save();
  tracer(ctx, zone);
  ctx.clip();
  const c = { x: 0, y: h * 0.12 };
  const voile = eclaircir(accent, 0.55);
  // Fronces : fins rayons de gaze.
  for (const [couleur, ep, d] of [[alpha(voile, 0.13), 0.07, 0], [alpha(voile, 0.34), 0.01, 0.03], [alpha(assombrir(teinte, 0.4), 0.22), 0.009, 0.05]] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + d;
      ctx.moveTo(c.x + Math.cos(a) * 0.2, c.y + Math.sin(a) * 0.2);
      ctx.lineTo(c.x + Math.cos(a) * h, c.y + Math.sin(a) * h);
    }
    ctx.stroke();
  }
  // Volant festonné tout autour.
  const t = 0.085;
  const feston: Vec[] = [];
  const dedans = rectangle(0, 0, l - 2 * t, h - 2 * t);
  dedans.forEach((a, i) => {
    const b = dedans[(i + 1) % 4]!;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.round(L / 0.17);
    for (let k = 0; k < n * 7; k++) {
      const u = k / (n * 7);
      const v = Math.abs(Math.sin(u * n * Math.PI)) * 0.045;
      feston.push({ x: a.x + (b.x - a.x) * u - ((b.y - a.y) / L) * v, y: a.y + (b.y - a.y) * u + ((b.x - a.x) / L) * v });
    }
  });
  ctx.beginPath();
  for (const poly of [zone, feston]) {
    poly.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
  }
  ctx.fillStyle = alpha(teinte, 0.94);
  ctx.fill('evenodd');
  ctx.restore();
  filet(ctx, feston, alpha(PALETTE.fondOmbre, 0.3), 0.05, true);
  dorure(ctx, feston, or, 0.015, true);
  ombreInterne(ctx, zone, 0.05, 0.4);
  // Médaillon qui rassemble les fronces.
  const r = 0.17 + rang * 0.008;
  const anneau = (k: number): Vec[] => ovale(c.x, c.y, r * k, r * k, graine, 0.006, 0, 40);
  ombreContact(ctx, anneau(1), 0.07, 0.4);
  metal(ctx, anneau(1), or, graine, { ep: 0.024 });
  remplir(ctx, anneau(0.78), teinte);
  ombreInterne(ctx, anneau(0.78), 0.04, 0.5);
  filet(ctx, anneau(0.78), PALETTE.encre, 0.012, true);
  perles(ctx, anneau(0.89), 0.05, 0.01, eclaircir(or, 0.3));
  if (rang === 5) {
    etoile(ctx, c.x, c.y, r * 0.72, 12, 0.6, or, assombrir(or, 0.35));
    gemme(ctx, c.x, c.y, r * 0.3, f.pierres![0], eclaircir(or, 0.2));
    for (let i = 0; i < 6; i++) gemme(ctx, c.x + Math.cos(i * 1.047) * r * 0.56, c.y + Math.sin(i * 1.047) * r * 0.56, 0.013, f.pierres![2]);
  } else rosaceIncrustee(ctx, c.x, c.y, r * 0.66, eclaircir(or, 0.2), assombrir(teinte, 0.3), accent);

}
