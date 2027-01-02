import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { filet, latte, moellon } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { paille, terreBattue, voilePeint } from '../textures';
import { bomber, ombreContact, ombreVolume } from '../volume';
import { BOIS_COUPE, BOIS_NEUF, CORDE, type Ctx, bille, borner, brinsCouches, copeaux, ligature, objet, perche, semis, v } from './outils';

/**
 * Ce qui attend au bord d'un chantier. Chaque tas se vide à mesure : `part` 1 = livraison pleine, 0 = plus rien.
 * Les noms sont ceux de `src/donnees/ressources.ts`.
 */
export const TAS = ['bois', 'planches', 'pierre', 'pierre_taillee', 'paille', 'tuiles', 'ardoise', 'briques', 'argile', 'sable'] as const;
export type TypeTas = (typeof TAS)[number];
export const estTas = (r: string): r is TypeTas => (TAS as readonly string[]).includes(r);

/** Emprise au sol d'un tas plein (m). */
export const TAILLE_TAS: Record<TypeTas, { l: number; h: number; haut: number }> = {
  bois: { l: 1.9, h: 1.05, haut: 0.6 }, planches: { l: 2.2, h: 0.95, haut: 0.4 }, pierre: { l: 1.6, h: 1.25, haut: 0.5 }, pierre_taillee: { l: 1.6, h: 1.1, haut: 0.5 },
  paille: { l: 1.7, h: 1.35, haut: 0.7 }, tuiles: { l: 1.5, h: 0.95, haut: 0.4 }, ardoise: { l: 1.4, h: 0.95, haut: 0.35 }, briques: { l: 1.4, h: 0.95, haut: 0.5 },
  argile: { l: 1.5, h: 1.2, haut: 0.35 }, sable: { l: 1.5, h: 1.2, haut: 0.35 },
};

/** Botte de paille liée de deux cordes, vue de dessus, couchée selon x. */
export function botte(ctx: Ctx, x: number, y: number, l: number, w: number, angle: number, graine: number, teinte: string = PALETTE.paille): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const corps = v([-0.5, -0.4], [-0.22, -0.46], [0, -0.44], [0.22, -0.46], [0.5, -0.52], [0.53, 0], [0.5, 0.5], [0.22, 0.46], [0, 0.44], [-0.22, 0.46], [-0.5, 0.42], [-0.53, 0]).map((p) => ({ x: p.x * l, y: p.y * w }));
  ombreContact(ctx, corps, 0.08, 0.45);
  brinsCouches(ctx, semis(26, l * 1.08, w * 0.9, graine), l * 0.24, 0, 0.35, teinte, graine);
  paille(ctx, corps, { graine, teinte, desordre: 0.16 });
  bomber(ctx, corps, 0.55);
  contourEncre(ctx, corps, { ep: 0.034, graine, tremblement: 0.022 });
  for (const u of [-0.24, 0.22]) {
    const c = v([u * l, -w * 0.48], [u * l + 0.012, 0], [u * l, w * 0.48]);
    filet(ctx, c, PALETTE.encre, 0.05);
    filet(ctx, c, CORDE, 0.028);
  }
  ctx.restore();
}

/** Pile de petites pièces de champ (tuiles, ardoises, briques) : des rangées serrées, l'une sur l'autre. */
export function pile(ctx: Ctx, l: number, h: number, n: number, rang: number, teinte: string, graine: number, plein: number): void {
  const rangs = Math.max(1, Math.round(h / rang));
  const total = rangs * n;
  const garde = Math.ceil(total * plein);
  let k = 0;
  for (let r = 0; r < rangs; r++) {
    const y = (r + 0.5 - rangs / 2) * (h / rangs);
    const nb = Math.min(n, garde - k);
    if (nb <= 0) break;
    k += nb;
    const w = (l / n) * nb;
    const x0 = -l / 2 + (hacher(graine, r, 1) - 0.5) * 0.06;
    const corps = rectangle(x0 + w / 2, y, w, (h / rangs) * 0.93, (hacher(graine, r, 2) - 0.5) * 0.03);
    ombreContact(ctx, corps, 0.05, 0.45);
    for (let i = 0; i < nb; i++) {
      const c = varierDe(teinte, hacher(graine, r, i, 3), hacher(graine, r, i, 4), 0.16);
      remplir(ctx, rectangle(x0 + (i + 0.5) * (l / n), y + (hacher(graine, r, i, 5) - 0.5) * 0.025, l / n - 0.006, (h / rangs) * 0.93), i % 2 ? c : eclaircir(c, 0.1));
    }
    ctx.beginPath();
    for (let i = 1; i < nb; i++) {
      const x = x0 + i * (l / n);
      ctx.moveTo(x, y - (h / rangs) * 0.45);
      ctx.lineTo(x, y + (h / rangs) * 0.45);
    }
    ctx.strokeStyle = alpha(PALETTE.encre, 0.55);
    ctx.lineWidth = 0.012;
    ctx.stroke();
    bomber(ctx, corps, 0.3);
    contourEncre(ctx, corps, { ep: 0.03, graine: graine + r });
  }
}

const DESSINS: Record<TypeTas, (ctx: Ctx, g: number, plein: number) => void> = {
  bois(ctx, g, plein) {
    // Billes empilées, calées par deux piquets.
    const rangs = [[-0.36, 0], [-0.12, 1], [0.12, 2], [0.36, 3], [-0.24, 4], [0, 5], [0.24, 6], [-0.1, 7], [0.13, 8]] as const;
    const n = Math.ceil(rangs.length * plein);
    for (const [y, i] of rangs.slice(0, n)) {
      const c = varierDe(PALETTE.bois, hacher(g, i, 1), hacher(g, i, 2), 0.16);
      bille(ctx, (hacher(g, i, 3) - 0.5) * 0.16, y, 1.75 + 0.12 * hacher(g, i, 4), 0.23, c, BOIS_COUPE, g + i, (hacher(g, i, 5) - 0.5) * 0.05);
    }
  },
  planches(ctx, g, plein) {
    for (const x of [-0.7, 0.7]) latte(ctx, x, 0, 0.95, 0.1, assombrir(BOIS_NEUF, 0.3), { angle: Math.PI / 2, graine: g + x, ep: 0.026 });
    const n = Math.ceil(10 * plein);
    for (let i = 0; i < n; i++) {
      const haut = i >= 5;
      const y = ((i % 5) - 2) * 0.175 * (haut ? 0.92 : 1);
      ombreContact(ctx, rectangle(0, y, 2, 0.16), 0.04, 0.4);
      latte(ctx, (hacher(g, i, 1) - 0.5) * 0.14, y, 2 + 0.14 * hacher(g, i, 2), 0.165, varierDe(BOIS_NEUF, hacher(g, i, 3), hacher(g, i, 4), 0.12), { graine: g + i, ep: 0.024, usure: 0.2, angle: (hacher(g, i, 5) - 0.5) * (haut ? 0.07 : 0.02) });
    }
  },
  pierre(ctx, g, plein) {
    const alea = creerAlea(g + 0.4);
    const n = Math.ceil(26 * plein);
    // Le tas se resserre en se vidant ; les dernières pierres peintes sont celles du sommet.
    for (let i = n - 1; i >= 0; i--) {
      const d = Math.sqrt((i + 0.2) / 26);
      const t = i * 2.4 + alea.entre(-0.3, 0.3);
      const r = 0.13 + 0.07 * hacher(g, i, 3);
      const f = ovale(Math.cos(t) * d * 0.66, Math.sin(t) * d * 0.5, r, r * (0.68 + 0.22 * hacher(g, i, 4)), g + i, 0.16, hacher(g, i, 5) * 3, 9);
      ombreContact(ctx, f, 0.07, 0.5);
      moellon(ctx, f, melanger(PALETTE.pierreClaire, PALETTE.pierreGrise, hacher(g, i, 6)), g + i, { rond: true, ep: 0.028 });
    }
  },
  pierre_taillee(ctx, g, plein) {
    const n = Math.ceil(13 * plein);
    for (let i = 0; i < n; i++) {
      const haut = i >= 8;
      const [x, y] = haut ? [((i - 8) % 3 - 1) * 0.42, i < 11 ? -0.16 : 0.18] : [((i % 4) - 1.5) * 0.39, i < 4 ? -0.24 : 0.24];
      const f = rectangle(x + (hacher(g, i, 1) - 0.5) * 0.04, y, 0.36, haut ? 0.29 : 0.42, (hacher(g, i, 2) - 0.5) * 0.08);
      ombreContact(ctx, f, 0.07, 0.5);
      moellon(ctx, f, eclaircir(PALETTE.pierreClaire, haut ? 0.18 : 0), g + i, { ep: 0.03 });
    }
  },
  paille(ctx, g, plein) {
    brinsCouches(ctx, semis(60, 1.8, 1.4, g), 0.2, 0.4, 1.6, PALETTE.paille, g);
    const n = Math.ceil(6 * plein);
    for (let i = 0; i < n; i++) {
      const haut = i >= 4;
      const [x, y] = haut ? [(i - 4.5) * 0.12, (i - 4.5) * 0.4] : [(i % 2 ? 1 : -1) * 0.05, (i - 1.5) * 0.33];
      botte(ctx, x, y, 1.25, 0.38, (hacher(g, i, 1) - 0.5) * 0.16 + (haut ? 0.1 : 0), g + i);
    }
  },
  tuiles: (ctx, g, plein) => pile(ctx, 1.4, 0.88, 26, 0.3, PALETTE.toitRouge, g, plein),
  ardoise: (ctx, g, plein) => pile(ctx, 1.3, 0.86, 32, 0.3, PALETTE.toitArdoise, g, plein),
  briques: (ctx, g, plein) => pile(ctx, 1.3, 0.86, 11, 0.22, PALETTE.brique, g, plein),
  argile: (ctx, g, plein) => tasMeuble(ctx, g, plein, '#a9825a'),
  sable: (ctx, g, plein) => tasMeuble(ctx, g, plein, '#d8bd85'),
};

/** Terre à bâtir ou sable, en tas mou. */
export function tasMeuble(ctx: Ctx, g: number, plein: number, teinte: string): void {
  const k = 0.45 + 0.55 * Math.sqrt(plein);
  const f = ovale(0, 0, 0.74 * k, 0.58 * k, g, 0.14);
  ombreContact(ctx, f, 0.12, 0.45);
  terreBattue(ctx, f, { graine: g, teinte });
  for (const [e, a] of [[0.72, 0.3], [0.46, 0.35], [0.22, 0.4]] as const) {
    tracer(ctx, f.map((p) => ({ x: p.x * e - 0.05, y: p.y * e - 0.06 })));
    ctx.fillStyle = alpha(eclaircir(teinte, 0.3), a);
    ctx.fill();
  }
  bomber(ctx, f, 0.5);
  contourEncre(ctx, f, { ep: 0.03, graine: g });
}

/** Ce qui se range par lits, du fond vers l'avant : lits au sol, et pièces par tas plein (celles d'après montent sur les premières). */
const LITS: Partial<Record<TypeTas, readonly [lits: number, pieces: number]>> = { bois: [4, 9], planches: [5, 10], paille: [4, 6], tuiles: [3, 3], ardoise: [3, 3], briques: [4, 4], pierre_taillee: [2, 3.25] };

/** Tas de matériaux centré sur (0, 0), rangé selon x. Rien si `plein` vaut 0. */
export function creerTas(type: TypeTas, graine: number, plein = 1): ObjetScene[] {
  const p = borner(plein);
  if (p <= 0.004) return [];
  const { l, h, haut } = TAILLE_TAS[type];
  const lits = LITS[type];
  // L'ombre part de ce qui est vraiment là : un tas entamé n'occupe plus que le fond de sa place.
  const large = lits ? (h * 0.86 * Math.min(lits[0], Math.ceil(lits[1] * p))) / lits[0] : h * (0.4 + 0.6 * Math.sqrt(p)) * 0.86;
  // Tuiles, briques et blocs ne remplissent leur premier lit que peu à peu ; une bille ou une botte le prend en entier.
  const petites = type !== 'bois' && type !== 'planches' && type !== 'paille';
  const long = l * 0.9 * (!lits ? 0.25 + 0.75 * Math.sqrt(p) : petites ? Math.min(1, lits[1] * p) : 1);
  const pied = rectangleArrondi(lits ? (long - l * 0.9) / 2 : 0, lits ? (large - h * 0.86) / 2 : 0, long, large, Math.min(0.2, large * 0.4));
  return [objet('exterieurBas', (ctx) => DESSINS[type](ctx, graine, p), { emprise: Math.max(l, h) * 0.62, graine, ombre: (ctx, env) => ombreVolume(ctx, pied, haut * (0.35 + 0.65 * p), env) })];
}

/** Échelle couchée ou dressée : `l` est la longueur VUE de dessus (dressée contre un mur, elle paraît courte). */
export function echelle(ctx: Ctx, l: number, graine: number, w = 0.42): void {
  const n = Math.max(3, Math.round(l / 0.24));
  const teinte = varierDe('#a87c4c', hacher(graine, 1), 0.5, 0.1);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.6) / n - 0.5) * l;
    perche(ctx, v([x, -w / 2], [x + (hacher(graine, i, 2) - 0.5) * 0.02, w / 2]), 0.036, eclaircir(teinte, 0.2));
  }
  for (const s of [-1, 1]) perche(ctx, v([-l / 2, (s * w) / 2], [0, (s * w) / 2 + 0.008 * s], [l / 2, s * w * 0.44]), 0.052, teinte);
}

/** Échelle appuyée contre un mur, pied vers +x. `haut` : hauteur atteinte (m). */
export function creerEchelle(graine: number, haut = 2.4): ObjetScene[] {
  const l = 0.55 + haut * 0.36;
  return [objet('exterieurHaut', (ctx) => {
    ctx.translate(l / 2, 0);
    echelle(ctx, l, graine);
  }, {
    emprise: { x0: -0.2, y0: -0.4, x1: l + 0.2, y1: 0.4 }, graine, neige: { force: 0.6 },
    ombre(ctx, env) {
      // Le pied touche le sol, la tête est en haut du mur.
      const en = (t: number, y: number): Vec => ({ x: l * (1 - t) + env.ombre.dx * haut * t, y: y + env.ombre.dy * haut * t });
      const poly = (pts: Vec[]): void => {
        tracer(ctx, pts);
        ctx.fill();
      };
      for (const s of [-0.21, 0.21]) poly([en(0, s - 0.03), en(1, s - 0.03), en(1, s + 0.03), en(0, s + 0.03)]);
      for (let i = 1; i < 9; i++) poly([en(i / 9, -0.2), en(i / 9 + 0.02, -0.2), en(i / 9 + 0.02, 0.2), en(i / 9, 0.2)]);
    },
  })];
}

/** Échafaudage de perches le long d'un mur : `l` mètres selon x, le mur du côté y négatif. `haut` : hauteur du platelage. */
export function creerEchafaudage(l: number, graine: number, haut = 1.6): ObjetScene[] {
  const w = 0.82;
  const n = Math.max(2, Math.round(l / 1.7) + 1);
  const pieux = Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * (l - 0.24));
  const perches = '#9c7748';
  const platelage = rectangle(0, 0, l * 0.96, w * 0.66);
  return [objet('exterieurHaut', (ctx) => {
    // Traverses, planches à claire-voie, puis les lisses et les têtes des perches.
    for (const x of pieux) perche(ctx, v([x, -w * 0.56], [x + 0.02, w * 0.62]), 0.07, perches);
    ombreContact(ctx, platelage, 0.06, 0.4);
    for (let k = 0; k < 3; k++) {
      const y = (k - 1) * w * 0.225;
      let x = -l * 0.48;
      for (let i = 0; x < l * 0.46; i++) {
        const long = Math.min(l * 0.49 - x, 1.5 + 0.9 * hacher(graine, k, i, 1));
        latte(ctx, x + long / 2, y + (hacher(graine, k, i, 2) - 0.5) * 0.03, long, w * 0.205, varierDe('#c39a60', hacher(graine, k, i, 3), hacher(graine, k, i, 4), 0.14), { graine: graine + k * 7 + i, ep: 0.026, usure: 0.6, angle: (hacher(graine, k, i, 5) - 0.5) * 0.02 });
        x += long * 0.97;
      }
    }
    perche(ctx, v([-l / 2 - 0.1, w * 0.5], [0, w * 0.52], [l / 2 + 0.1, w * 0.5]), 0.066, perches);
    for (const x of pieux) {
      ligature(ctx, x, w * 0.5, 0.055);
      const f = ovale(x + 0.01, w * 0.5 + 0.02, 0.05, 0.05, graine + x, 0.05, 0, 11);
      remplir(ctx, f, eclaircir(perches, 0.4));
      contourEncre(ctx, f, { ep: 0.022, graine });
    }
  }, {
    emprise: { x0: -l / 2 - 0.4, y0: -w, x1: l / 2 + 0.4, y1: w }, graine, neige: { force: 0.8 },
    ombre(ctx, env) {
      for (const x of pieux) ombreVolume(ctx, rectangle(x, w * 0.5, 0.08, 0.08), haut + 0.9, env);
      tracer(ctx, platelage.map((p) => ({ x: p.x + env.ombre.dx * haut, y: p.y + env.ombre.dy * haut })));
      ctx.fill();
    },
  })];
}

/** Tréteau de sciage avec sa pièce de bois et ses copeaux : on taille la charpente au pied du mur. */
export function creerEtabli(graine: number, vide = false): ObjetScene[] {
  const pied = rectangle(0, 0, 1.9, 0.3);
  return [objet('exterieurBas', (ctx) => {
    copeaux(ctx, 0, 0.1, 0.85, vide ? 14 : 46, graine);
    for (const x of [-0.55, 0.55]) {
      for (const s of [-1, 1]) perche(ctx, v([x - 0.13 * s, -0.36], [x + 0.13 * s, 0.36]), 0.055, '#8f6a40');
      ligature(ctx, x, 0, 0.05);
    }
    if (vide) {
      // Une perche tient les deux croix.
      perche(ctx, v([-0.55, 0], [0.55, 0]), 0.05, '#8f6a40');
      return;
    }
    ombreContact(ctx, pied, 0.06, 0.45);
    latte(ctx, 0.05, 0, 2, 0.2, BOIS_NEUF, { graine, ep: 0.034, relief: 1, angle: 0.02 });
    for (const x of [-0.2, 0.42]) filet(ctx, v([x, -0.1], [x + 0.02, 0.1]), alpha(PALETTE.tissuRouge, 0.8), 0.014);
    ctx.save();
    voilePeint(ctx, pied, { graine, force: 0.12, taille: 1 });
    ctx.restore();
  }, { emprise: 1.2, graine, ombre: (ctx, env) => { for (const p of vide ? [-0.55, 0.55].map((x) => rectangle(x, 0, 0.3, 0.72)) : [pied]) ombreVolume(ctx, p, 0.65, env); } })];
}

export interface OptionsMenuiseries {
  /** Fenêtres sans verre : des paires de volets de bois empilées. `true` : toutes ; un nombre : tant d'entre elles, les autres vitrées. */
  volets?: boolean | number;
}
/** Portes et fenêtres prêtes à poser, couchées sur deux tréteaux. */
export function creerMenuiseries(portes: number, fenetres: number, graine: number, o: OptionsMenuiseries = {}): ObjetScene[] {
  const p = Math.min(3, Math.max(0, portes));
  const f = Math.min(4, Math.max(0, fenetres));
  if (!p && !f) return [];
  const volets = o.volets === true ? f : Math.min(f, Math.max(0, Math.ceil(Number(o.volets ?? 0))));
  return [objet('exterieurBas', (ctx) => {
    for (const x of [...(p ? [-0.95, 0.35] : []), ...(f ? [0.82, 1.32] : [])]) perche(ctx, v([x, -0.62], [x, 0.62]), 0.07, '#8f6a40');
    for (let i = 0; i < p; i++) {
      const [x, y] = [-0.3 + i * 0.07, i * 0.09 - 0.06];
      const feuille = rectangle(x, y, 1.8, 0.86, (hacher(graine, i) - 0.5) * 0.06);
      ombreContact(ctx, feuille, 0.07, 0.45);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((hacher(graine, i) - 0.5) * 0.06);
      for (let k = 0; k < 4; k++) latte(ctx, 0, (k - 1.5) * 0.215, 1.8, 0.21, varierDe('#b27c45', hacher(graine, i, k), 0.5, 0.1), { graine: graine + i * 5 + k, ep: 0.022, usure: 0.2 });
      for (const u of [-0.6, 0.6]) {
        latte(ctx, u, 0, 0.8, 0.13, '#93622f', { angle: Math.PI / 2, graine: graine + u, ep: 0.026, relief: 1 });
        for (const w of [-0.28, 0, 0.28]) {
          remplir(ctx, ovale(u, w, 0.022, 0.022, 1, 0, 0, 10), '#3a363e');
        }
      }
      const poignee = ovale(0.1, 0.3, 0.05, 0.05, 1, 0, 0, 14);
      filet(ctx, poignee, '#3a363e', 0.022, true);
      ctx.restore();
    }
    for (let i = 0; i < f - volets; i++) {
      const [x, y] = [1.02 + (i % 2) * 0.1, (i - (f - 1) / 2) * 0.32];
      const cadre = rectangle(x, y, 0.74, 0.62, (hacher(graine, i, 2) - 0.5) * 0.1);
      ombreContact(ctx, cadre, 0.05, 0.4);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((hacher(graine, i, 2) - 0.5) * 0.1);
      if (i % 2) {
        // Un volet plein.
        for (let k = 0; k < 3; k++) latte(ctx, 0, (k - 1) * 0.2, 0.74, 0.195, varierDe('#a26d3b', hacher(graine, i, k, 3), 0.5, 0.1), { graine: graine + i * 7 + k, ep: 0.02 });
        for (const u of [-0.22, 0.22]) latte(ctx, u, 0, 0.56, 0.08, '#80552c', { angle: Math.PI / 2, graine: graine + u, ep: 0.02, relief: 1 });
      } else {
        // Un châssis à croisillons.
        remplir(ctx, rectangle(0, 0, 0.7, 0.58), alpha('#b9d2cf', 0.8));
        for (const w of [-0.1, 0.1]) latte(ctx, 0, w, 0.7, 0.03, '#c08a4a', { graine, ep: 0.014 });
        for (const u of [-0.12, 0.12]) latte(ctx, u, 0, 0.58, 0.03, '#c08a4a', { angle: Math.PI / 2, graine, ep: 0.014 });
        for (const s of [-1, 1]) {
          latte(ctx, 0, s * 0.275, 0.74, 0.075, '#cd9550', { graine: graine + s, ep: 0.022, relief: 1 });
          latte(ctx, s * 0.335, 0, 0.6, 0.075, '#cd9550', { angle: Math.PI / 2, graine: graine + s + 3, ep: 0.022, relief: 1 });
        }
      }
      ctx.restore();
    }
    // Volets : la paire d'une fenêtre côte à côte, chaque paire en retrait sur la précédente, pour qu'on les compte.
    for (let i = 0; i < volets; i++) for (const s of [-1, 1]) {
      const [x, y] = [1.06 + i * 0.06, (volets < f ? 0.16 : 0) + s * 0.175 + (i - (volets - 1) / 2) * 0.07];
      ombreContact(ctx, rectangle(x, y, 0.8, 0.32), 0.05, 0.45);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((hacher(graine, i, s, 4) - 0.5) * 0.05);
      for (const k of [-1, 1]) latte(ctx, 0, k * 0.08, 0.8, 0.156, varierDe('#7f8f6a', hacher(graine, i, k, s), 0.5, 0.1), { graine: graine + i * 9 + k + s * 3, ep: 0.02, usure: 0.2 });
      for (const u of [-0.25, 0.25]) {
        latte(ctx, u, 0, 0.29, 0.075, '#626f50', { angle: Math.PI / 2, graine: graine + u, ep: 0.02, relief: 1 });
        // La penture, du côté du gond.
        remplir(ctx, ovale(u, s * 0.1, 0.017, 0.017, 1, 0, 0, 9), '#3a363e');
      }
      ctx.restore();
    }
  }, { emprise: 1.9, graine, ombre: (ctx, env) => ombreVolume(ctx, p ? rectangle(f ? 0.15 : -0.3, 0, f ? 2.6 : 1.8, 0.86) : rectangle(1.05, 0, 0.8, f && volets === f ? 0.6 + 0.07 * f : 0.3 + 0.3 * f), 0.55, env) })];
}
