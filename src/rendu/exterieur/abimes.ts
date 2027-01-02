import { ficheExterieur } from '../../donnees/exterieur';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { type Boite, courbe, ovale, rectangle } from '../formes';
import { brins, etoffe, filet, latte, rondin } from '../meubles/outils';
import { creerEpouvantail } from '../mobilier/epouvantail';
import { neigeDe, tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bomber, ombreContact, ombreVolume, placer } from '../volume';
import { enneiger, surCalque } from './neige';

/**
 * Ce que le temps et la tempête font aux clôtures légères et à l'épouvantail : bois grisé, piquet manquant, bout couché dans l'herbe.
 * `usure` va de 0 (neuf) à 1 (à bout) : `1 - etatCloture(etat, id)`. Le dessin ne change qu'aux quatre paliers de `palierUsure`.
 */
type Ctx = CanvasRenderingContext2D;

/** Les clôtures que l'usure et le vent touchent. */
export const LEGERES: ReadonlySet<string> = new Set(['cloture_piquets', 'cloture_tressee']);
/** 0 neuve, 1 patinée, 2 vieillie, 3 à bout : mêmes seuils que les toits. */
export type PalierUsure = 0 | 1 | 2 | 3;
export const palierUsure = (usure = 0): PalierUsure => (usure > 0.75 ? 3 : usure > 0.5 ? 2 : usure > 0.25 ? 1 : 0);

const GRIS = '#8f8d88';
const FORCE = [0, 0.24, 0.36, 0.46] as const;

/** Le même objet, en vieux bois : un voile gris sur ce qui est peint, des taches de lichen, et des trous dans un clayonnage. */
export function vieillir(objet: ObjetScene, p: PalierUsure, zone: Boite, o: { graine: number; ligne?: readonly Vec[]; accrocs?: boolean }): ObjetScene {
  if (!p) return objet;
  const points = semer(o.ligne ?? [], o.graine);
  const trous = o.accrocs && p > 1 ? points.filter((q, i) => i === points.length >> 1 || (i % 6 === 3 && hacher(o.graine, i, 5) < (p === 3 ? 0.75 : 0.35))) : [];
  const res = Object.create(objet) as ObjetScene;
  res.dessiner = (ctx, env) => surCalque(ctx, zone, (c) => {
    objet.dessiner(c, env);
    const nu = 1 - 0.8 * neigeDe(env.climat);
    for (const [i, q] of trous.entries()) accroc(c, q, o.graine + i * 7);
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = alpha(GRIS, FORCE[p] * nu);
    c.fillRect(zone.x0, zone.y0, zone.x1 - zone.x0, zone.y1 - zone.y0);
    points.forEach((q, i) => {
      if (hacher(o.graine, i, 6) > 0.16 * p) return;
      const r = 0.025 + 0.05 * hacher(o.graine, i, 7);
      remplir(c, ovale(q.x + (hacher(o.graine, i, 8) - 0.5) * 0.2, q.y + (hacher(o.graine, i, 9) - 0.5) * 0.2, r, r * 0.7, i, 0.2, i, 9), alpha(i % 3 ? '#a9b08a' : '#5f5a50', 0.55 * nu));
    });
    c.restore();
  });
  return res;
}
/** Un point tous les 35 cm le long de la ligne, avec sa direction. */
function semer(ligne: readonly Vec[], graine: number): (Vec & { a: number })[] {
  const res: (Vec & { a: number })[] = [];
  for (let i = 1; i < ligne.length; i++) {
    const [a, b] = [ligne[i - 1]!, ligne[i]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.floor(l / 0.35);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.3 + 0.4 * hacher(graine, i, k)) / n;
      res.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) });
    }
  }
  return res;
}
/** Un trou dans le clayonnage, d'où sortent des brins cassés. */
function accroc(c: Ctx, q: Vec & { a: number }, g: number): void {
  c.save();
  c.translate(q.x, q.y);
  c.rotate(q.a);
  c.globalCompositeOperation = 'destination-out';
  remplir(c, ovale(0, 0, 0.15, 0.2, g, 0.24, 0, 11), '#000');
  c.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 7; k++) {
    const s = k % 2 ? 1 : -1;
    const y = (hacher(g, k, 1) - 0.5) * 0.2;
    const l = 0.07 + 0.1 * hacher(g, k, 2);
    const f = [{ x: s * 0.17, y }, { x: s * (0.17 - l), y: y + (hacher(g, k, 3) - 0.5) * 0.16 }];
    filet(c, f, PALETTE.encre, 0.046);
    filet(c, f, '#b08a58', 0.024);
  }
  c.restore();
}

export interface OptionsCouchee {
  graine?: number;
  modele?: number;
  usure?: number;
  /** De quel côté elle est tombée : 1 à droite en allant de `a` vers `b`, -1 à gauche. Au hasard de la graine si absent. */
  cote?: 1 | -1;
}

/**
 * Un bout de clôture légère renversé entre `a` et `b` (un `degat` de la simulation) : trous des piquets sur la ligne, et le panneau à plat
 * à côté, sur la hauteur de la clôture. Rien pour les clôtures qui ne tombent pas. `creerTrace` avec `couche` l'appelle de lui-même.
 */
export function creerClotureCouchee(type: string, a: Vec, b: Vec, o: OptionsCouchee = {}): ObjetScene[] {
  const fiche = ficheExterieur(type);
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (!LEGERES.has(type) || fiche?.mode !== 'trace' || l < 0.2) return [];
  const g = Math.floor(o.graine ?? hacher(a.x, a.y, 19) * 100000);
  const cote = o.cote ?? (hacher(g, 12) < 0.5 ? -1 : 1);
  const H = fiche.hauteur * 0.92;
  const m = (((o.modele ?? 0) % fiche.modeles.length) + fiche.modeles.length) % fiche.modeles.length;
  const tressee = type === 'cloture_tressee';
  const zone = { x0: -0.6, y0: -0.6, x1: l + 0.6, y1: H + 0.8 };
  const panneau: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      const nu = 1 - neigeDe(env.climat);
      if (nu > 0.05) {
        // Herbe foulée sous le panneau, terre retournée là où les piquets ont cédé.
        tacheDeSol(ctx, rectangle(l / 2, 0.12 + H / 2, l + 0.3, H + 0.2), '#4d6428', g, 0.34 * nu);
        for (const x of trous(l, 1)) {
          tacheDeSol(ctx, ovale(x, 0, 0.2, 0.15, g + x, 0.16), '#6d4c33', g, 0.85 * nu);
          remplir(ctx, ovale(x, 0.01, 0.075, 0.055, g + x, 0.12, 0, 10), alpha('#2c1c18', 0.8 * nu));
        }
      }
      (tressee ? claie : m ? lattes : piquets)(ctx, l, H, g, m);
    },
    dessinerOmbre: (ctx, env) => ombreVolume(ctx, rectangle(l / 2, 0.14 + H / 2, l * 0.94, H * (tressee ? 0.86 : 0.6)), 0.1, env),
  };
  const vieux = vieillir(panneau, palierUsure(o.usure), zone, { graine: g, ligne: [{ x: 0, y: H / 2 }, { x: l, y: H / 2 }] });
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const pose = enneiger(vieux, { boite: zone, graine: 1, force: 0.8 });
  // Tombée à gauche : le même panneau, vu depuis l'autre bout.
  return [cote > 0 ? placer(pose, a.x, a.y, angle) : placer(pose, b.x, b.y, angle + Math.PI)];
}
const trous = (l: number, ecart: number): number[] => {
  const n = Math.max(1, Math.round(l / ecart));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) * l) / n);
};
const h = (g: number, i: number, k: number, a: number): number => (hacher(g, i, k) - 0.5) * a;

/** Un piquet arraché : sa pointe est encore pleine de terre. `y` : son pied. */
function pieu(ctx: Ctx, x: number, y: number, l: number, w: number, a: number, teinte: string, g: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const pointe = [{ x: -w / 2, y: 0.02 }, { x: w / 2, y: 0.02 }, { x: w * 0.1, y: -0.17 }, { x: -w * 0.12, y: -0.16 }];
  ombreContact(ctx, rectangle(0, l / 2, w, l), 0.07, 0.5);
  remplir(ctx, pointe, '#5d412c');
  contourEncre(ctx, pointe, { ep: 0.024, graine: g });
  rondin(ctx, 0, l / 2, l, w, teinte, { angle: Math.PI / 2, graine: g });
  const tete = ovale(0, l - 0.01, w * 0.46, w * 0.24, g, 0.06, 0, 12);
  remplir(ctx, tete, eclaircir(teinte, 0.42));
  contourEncre(ctx, tete, { ep: 0.016, graine: g });
  ctx.restore();
}
/** Lisse d'un bout à l'autre, ou cassée en deux : les morceaux ne sont plus en face. */
function lisse(ctx: Ctx, l: number, y: number, w: number, teinte: string, g: number, cassee: boolean): void {
  const bout = (x: number, y1: number, L: number, a: number, k: number): void => {
    ombreContact(ctx, rectangle(x, y1, L, w, a), 0.05, 0.45);
    latte(ctx, x, y1, L, w, varierDe(teinte, hacher(g, k), hacher(g, k, 1), 0.14), { angle: a, graine: g + k, ep: 0.03, usure: 0.3 });
  };
  if (!cassee) return bout(l / 2 + h(g, 3, 1, 0.1), y, l * 1.02, h(g, 4, 1, 0.05), 5);
  const c = l * (0.4 + 0.2 * hacher(g, 6));
  bout(c / 2 - 0.05, y, c, -0.05, 7);
  bout(c + (l - c) / 2 + 0.06, y + 0.07, l - c, 0.11, 8);
  // Éclats à la cassure.
  for (let k = 0; k < 4; k++) latte(ctx, c + h(g, k, 9, 0.2), y + h(g, k, 10, 0.24), 0.12, 0.025, eclaircir(teinte, 0.3), { angle: h(g, k, 11, 2.4), graine: k, ep: 0.014 });
}
function piquets(ctx: Ctx, l: number, H: number, g: number): void {
  const p = trous(l, 1);
  const parti = p.length > 1 ? Math.floor(hacher(g, 13) * p.length) : -1;
  p.forEach((x, i) => {
    // L'un a sauté plus loin, seul.
    if (i !== parti) pieu(ctx, x + h(g, i, 1, 0.12), 0.16, H, 0.17, h(g, i, 2, 0.22), varierDe(PALETTE.bois, hacher(g, i, 3), hacher(g, i, 4), 0.14), g + i);
  });
  lisse(ctx, l, 0.16 + H * 0.38, 0.115, PALETTE.boisClair, g + 20, false);
  lisse(ctx, l, 0.16 + H * 0.74, 0.115, PALETTE.boisClair, g + 40, l > 1.4);
  if (parti >= 0) pieu(ctx, p[parti]! - 0.4, 0.3 + H * 0.96, H, 0.17, -1.15, varierDe(PALETTE.bois, hacher(g, 14), 0.5, 0.14), g + 60);
}
function lattes(ctx: Ctx, l: number, H: number, g: number): void {
  lisse(ctx, l, 0.16 + H * 0.28, 0.1, PALETTE.bois, g + 20, false);
  lisse(ctx, l, 0.16 + H * 0.72, 0.1, PALETTE.bois, g + 40, l > 1.4);
  const n = Math.max(2, Math.round(l / 0.24));
  const teinte = (i: number): string => varierDe(eclaircir(PALETTE.boisClair, 0.2), hacher(g, i, 3), hacher(g, i, 4), 0.16);
  for (let i = 0; i < n; i++) {
    if (hacher(g, i, 5) < 0.14) continue;
    const [x, y, a] = [((i + 0.5) * l) / n, 0.16 + H * 0.5 + h(g, i, 6, 0.07), Math.PI / 2 + h(g, i, 7, 0.13)];
    ombreContact(ctx, rectangle(x, y, H * 0.95, 0.13, a), 0.05, 0.45);
    latte(ctx, x, y, H * 0.95, 0.13, teinte(i), { angle: a, graine: g + i, ep: 0.026, usure: 0.3 });
    // Les clous sont restés.
    for (const k of [0.28, 0.72]) remplir(ctx, ovale(x, 0.16 + H * k, 0.012, 0.012, 1, 0, 0, 7), PALETTE.encre);
  }
  for (const [i, x] of [l * 0.3, l * 0.74].entries()) latte(ctx, x, 0.34 + H * 1.04, H * 0.8, 0.13, teinte(90 + i), { angle: h(g, i, 8, 0.9), graine: g + 90 + i, ep: 0.026, usure: 0.4 });
}
/** Panneau tressé à plat : brins couchés qui passent dessus puis dessous les pieux. */
function claie(ctx: Ctx, l: number, H: number, g: number, m: number): void {
  const osier = m ? '#c39a5c' : '#97683f';
  const bois = m ? '#8a5c39' : '#a97a4c';
  const pieux = trous(l, m ? 0.4 : 0.5).map((x, i) => ({ x: x + h(g, i, 1, 0.04), a: h(g, i, 2, 0.06), c: varierDe(bois, hacher(g, i, 3), hacher(g, i, 4), 0.14) }));
  for (const [i, p] of pieux.entries()) pieu(ctx, p.x, 0.14, H, 0.085, p.a, p.c, g + i);
  const n = Math.round(H / 0.075);
  for (let r = 0; r < n; r++) {
    const y = 0.2 + (H * 0.86 * r) / n;
    // Le bord du haut s'est défait par un bout.
    const court = r > n * 0.6 ? 0.5 * hacher(g, r, 5) * (r / n) : 0.06 * hacher(g, r, 5);
    const [x0, x1] = [0.03 + (g % 2 ? 0 : court), l - 0.03 - (g % 2 ? court : 0)];
    const k = Math.max(4, Math.round((x1 - x0) / 0.16));
    const brin = courbe(Array.from({ length: k + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / k, y: y + h(g + r, i, 6, 0.028) })), 3);
    const c = varierDe(osier, hacher(g, r, 7), hacher(g, r, 8), 0.2);
    filet(ctx, brin, PALETTE.encre, 0.078);
    filet(ctx, brin, c, 0.054);
    filet(ctx, brin.map((q) => ({ x: q.x, y: q.y - 0.013 })), alpha(eclaircir(c, 0.4), 0.7), 0.013);
    // Un pieu sur deux repasse par-dessus.
    for (const [i, p] of pieux.entries()) if ((i + r) % 2 && p.x > x0 && p.x < x1) {
      const x = p.x - Math.sin(p.a) * (y - 0.14);
      filet(ctx, [{ x, y: y - 0.036 }, { x, y: y + 0.036 }], PALETTE.encre, 0.1);
      filet(ctx, [{ x, y: y - 0.04 }, { x, y: y + 0.04 }], p.c, 0.076);
      filet(ctx, [{ x: x - 0.018, y: y - 0.036 }, { x: x - 0.018, y: y + 0.036 }], alpha(eclaircir(p.c, 0.45), 0.7), 0.014);
    }
  }
  for (let k = 0; k < 6; k++) {
    const x = g % 2 ? l - 0.3 * hacher(g, k, 10) : 0.3 * hacher(g, k, 10);
    const y = 0.2 + H * (0.5 + 0.6 * hacher(g, k, 11));
    const f = courbe([{ x, y }, { x: x + h(g, k, 12, 0.3), y: y + h(g, k, 13, 0.16) }, { x: x + h(g, k, 12, 0.5), y: y + 0.12 + h(g, k, 14, 0.3) }], 4);
    filet(ctx, f, PALETTE.encre, 0.046);
    filet(ctx, f, osier, 0.026);
  }
}

// ---------------------------------------------------------------- Épouvantail

const PAILLE = '#dcb65a';
/** Les hardes de chaque modèle : celles de l'épouvantail debout (`mobilier/epouvantail.ts`). */
const HARDES = [
  { habit: '#8f5f43', motif: 'carreaux', second: '#c79a62', pan: 0.06, tete: 0.27 },
  { habit: '#55604f', motif: 'uni', second: '#6f7a60', pan: 0.2, tete: 0.235 },
  { habit: '#a98f68', motif: 'rayures', second: '#5f7690', pan: 0.06, tete: 0.17 },
] as const;

/**
 * L'épouvantail renversé, sur le dos : le trou de son pieu est à l'origine, là où il se tenait. Même graine et même modèle que debout :
 * mêmes hardes, même chapeau, tombé à côté.
 */
export function creerEpouvantailCouche(o: { graine: number; modele: number }): ObjetScene[] {
  const g = o.graine;
  const n = HARDES.length;
  const m = ((o.modele % n) + n) % n;
  const a = HARDES[m]!;
  // Même tirage de teintes que `creerMobilier`.
  const nuance = (c: string, k: number, force = 0.1): string => varierDe(c, hacher(g, k + 100, 613), hacher(g, k + 200, 613), force);
  const usure = 0.15 + 0.7 * hacher(g, 0, 613);
  const debout = creerEpouvantail({ graine: g, modele: m, usure, nuance })[1]!;
  const habit = nuance(a.habit, 3, 0.12);
  const bois = nuance('#8a6846', 4, 0.12);
  const penche = 0.5 * (hacher(g, 21) < 0.5 ? -1 : 1) + (hacher(g, 22) - 0.5) * 0.4;
  const tissu = { graine: g, teinte: habit, teinte2: a.second, motif: a.motif, pas: 0.07, plis: 0.9, usure: 0.45 + 0.4 * usure, epaisseur: 0.03, ep: 0.026 };
  /** Ce qui le coiffe debout, découpé dans son propre dessin. */
  const coiffe = (ctx: Ctx, env: Parameters<ObjetScene['dessiner']>[1], x: number, y: number, tour: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tour);
    ombreContact(ctx, ovale(0, 0, a.tete * 0.96, a.tete * 0.9, g, 0.04, 0, 20), 0.09, 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0.004, a.tete * 1.03, a.tete * 0.97, 0, 0, Math.PI * 2);
    ctx.clip();
    debout.dessiner(ctx, env);
    ctx.restore();
  };
  const bas = -0.5 + a.pan;
  const buste = [{ x: -0.17, y: -1.36 }, { x: 0.17, y: -1.36 }, { x: 0.23, y: -1.18 }, { x: 0.21, y: -0.85 }, ...Array.from({ length: 9 }, (_, i) => ({ x: 0.27 - (0.54 * i) / 8, y: bas + (i % 2 ? 0.07 : 0) * (0.5 + hacher(g, i, 31)) })), { x: -0.21, y: -0.85 }, { x: -0.23, y: -1.18 }];
  const manche = (s: number): Vec[] => [{ x: s * 0.13, y: -1.36 }, { x: s * 0.6, y: -1.33 }, ...Array.from({ length: 6 }, (_, i) => ({ x: s * (0.62 - 0.44 * (i / 5)), y: -1.15 + 0.1 * Math.sin(i) * 0.4 + (i % 2 ? 0.07 : 0) * (0.6 + 0.6 * hacher(g, i, s)) }))];
  const zone = { x0: -1, y0: -2.2, x1: 1, y1: 0.4 };
  const gisant: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      const paille = (nb: number, x: number, y: number, l: number, w: number, k: number): void =>
        brins(ctx, Array.from({ length: nb }, (_, i) => ({ x: x + h(g, i, k, l), y: y + h(g, i, k + 1, w), a: hacher(g, i, k + 2) * 6.283 })), PAILLE, g + k, 0.12);
      // Pieu arraché, traverse déclouée : elle n'est plus d'équerre.
      ombreContact(ctx, rectangle(0, -0.75, 0.08, 1.4), 0.08, 0.5);
      pieu(ctx, 0, -0.2, 1.3, 0.075, Math.PI, bois, g);
      paille(22, 0, bas + 0.06, 0.6, 0.3, 40);
      ctx.save();
      ctx.translate(0, -1.26);
      ctx.rotate(h(g, 23, 1, 0.2));
      ctx.translate(0, 1.26);
      rondin(ctx, 0, -1.26, 1.44, 0.065, bois, { graine: g });
      for (const s of [-1, 1]) {
        brins(ctx, Array.from({ length: 16 }, (_, i) => ({ x: s * 0.62, y: -1.26 + (i / 15 - 0.5) * 0.09, a: (s > 0 ? 0 : Math.PI) + (i / 15 - 0.5) * 1.6 * s })), PAILLE, g + s, 0.2);
        filet(ctx, [{ x: s * 0.61, y: -1.31 }, { x: s * 0.615, y: -1.2 }], PALETTE.encre, 0.04);
        filet(ctx, [{ x: s * 0.61, y: -1.31 }, { x: s * 0.615, y: -1.2 }], '#cbb07a', 0.022);
        etoffe(ctx, manche(s), tissu);
      }
      ctx.restore();
      etoffe(ctx, buste, tissu);
      // Il est couché sur le dos : on voit le devant.
      if (m === 1) {
        filet(ctx, courbe([{ x: 0, y: -1.34 }, { x: 0.02, y: -1 }, { x: -0.02, y: bas + 0.03 }], 4), alpha(assombrir(habit, 0.75), 0.9), 0.026);
        for (const y of [-1.16, -0.94]) remplir(ctx, ovale(-0.05, y, 0.02, 0.02, 1, 0, 0, 10), '#d9c08a');
      } else {
        const corde = courbe([{ x: -0.215, y: -0.9 }, { x: 0, y: -0.87 }, { x: 0.215, y: -0.91 }], 4);
        filet(ctx, corde, PALETTE.encre, 0.05);
        filet(ctx, corde, '#cbb07a', 0.03);
        filet(ctx, [{ x: 0.05, y: -0.88 }, { x: 0.09, y: -0.72 }], '#cbb07a', 0.024);
      }
      const piece = rectangle(0.1, -1.06, 0.12, 0.1, 0.2);
      remplir(ctx, piece, nuance(m === 1 ? '#8a5a48' : '#6f7f64', 6, 0.12));
      ctx.setLineDash([0.018, 0.014]);
      filet(ctx, piece, '#f1e6cc', 0.01, true);
      ctx.setLineDash([]);
      // Un accroc d'où sort la paille.
      paille(9, -0.1, -0.74, 0.1, 0.1, 50);
      brins(ctx, Array.from({ length: 16 }, (_, i) => ({ x: Math.cos(i * 0.39) * 0.1, y: -1.42 + Math.sin(i * 0.39) * 0.06, a: i * 0.39 })), PAILLE, g + 5, 0.11);
      if (m === 2) coiffe(ctx, env, 0.02, -1.55, 0.12);
      else {
        // Tête nue : une boule de toile, deux points et une bouche, et le chapeau a roulé.
        const tete = ovale(0.02, -1.54, 0.145, 0.15, g, 0.05, 0, 22);
        etoffe(ctx, tete, { graine: g, teinte: '#cdb487', plis: 0.3, usure: 0.4, epaisseur: 0.03, ep: 0.026 });
        bomber(ctx, tete, 0.5);
        for (const x of [-0.035, 0.075]) remplir(ctx, ovale(x, -1.55, 0.016, 0.02, 1, 0, 0, 9), PALETTE.encre);
        filet(ctx, courbe([{ x: -0.04, y: -1.48 }, { x: 0.025, y: -1.465 }, { x: 0.085, y: -1.485 }], 4), PALETTE.encre, 0.012);
        coiffe(ctx, env, hacher(g, 24) < 0.5 ? -0.52 : 0.54, -1.72, hacher(g, 25) * 6);
      }
    },
    dessinerOmbre(ctx, env) {
      ombreVolume(ctx, buste.filter((_, i) => i < 4 || i > 11 || i % 2 === 0), 0.18, env);
      ombreVolume(ctx, rectangle(0, -1.26, 1.4, 0.12), 0.12, env);
      ombreVolume(ctx, ovale(0.02, -1.55, 0.15, 0.15, 1, 0, 0, 14), 0.22, env);
    },
  };
  const sol: ObjetScene = {
    couche: 'sol',
    dessiner(ctx, env) {
      const nu = 1 - neigeDe(env.climat);
      tacheDeSol(ctx, ovale(0, 0.02, 0.24, 0.19, g, 0.16), '#6d4c33', g, 0.9 * nu);
      if (nu > 0.05) remplir(ctx, ovale(0, 0, 0.085, 0.065, g, 0.12, 0, 12), alpha('#2c1c18', 0.85 * nu));
    },
  };
  return [sol, placer(enneiger(gisant, { boite: zone, graine: 1, force: 0.85 }), 0, 0, penche)];
}
