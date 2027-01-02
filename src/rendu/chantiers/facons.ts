import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { braises, buche } from '../meubles/feux';
import { etoffe, ferrure, filet, moellon } from '../meubles/outils';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, eclaircir, melanger, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { botte, creerEtabli, tasMeuble } from './materiaux';
import { BOIS_COUPE, CORDE, type Ctx, bille, borner, brinsCouches, copeaux, dansRepere, ligature, objet, perche, semis, tranche, v } from './outils';

/**
 * Ce que l'on fabrique ou bâtit, à voir selon sa matière : on ne scie pas un feu de camp sur des tréteaux. `maconnerie`, `creuse` et
 * `plantation` se dessinent à la place de la chose et à sa taille ; les autres, à côté, dans deux mètres au plus.
 */
export type Facon = 'menuiserie' | 'rondin' | 'maconnerie' | 'taille' | 'forge' | 'paille' | 'poterie' | 'etoffe' | 'creuse' | 'plantation';

export interface OptionsFacon {
  /** Place de la chose (m). */
  l?: number;
  h?: number;
  /** Bâtie en rond, et non au carré. */
  rond?: boolean;
  /** Pierre grise, brique, pierre claire. */
  ton?: number;
  /** Un feu de camp reçoit ses bûches à la fin. */
  foyer?: boolean;
}
const PIERRES = [melanger(PALETTE.pierreGrise, '#8d8378', 0.4), PALETTE.brique, '#ddd6c8'] as const;
const FER = '#5b5a62';
const POUSSIERE = '#c9bda6';

/** Pierres du premier rang, dans l'ordre où elles se posent : un cercle, ou le tour d'un âtre ou d'un four. */
function assise(l: number, h: number, graine: number, rond: boolean): Vec[][] {
  if (rond) {
    const t0 = Math.min(0.17, Math.max(0.1, l * 0.09));
    const r = Math.min(l, h) / 2 - t0 * 0.9;
    const n = Math.max(6, Math.round((r * 2 * Math.PI) / (t0 * 2)));
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + (hacher(graine, i, 1) - 0.5) * 0.14 + graine;
      const t = t0 * (0.92 + 0.22 * hacher(graine, i, 2));
      return ovale(Math.cos(a) * r, Math.sin(a) * r, t * 0.88, t * 1.08, graine + i, 0.11, a);
    });
  }
  const blocs: Vec[][] = [];
  const e = 0.2;
  const rang = (n: number, bloc: (t: number) => Vec[]): void => { for (let i = 0; i < n; i++) blocs.push(bloc((i + 0.5) / n - 0.5)); };
  const [nl, nh] = [Math.max(3, Math.round(l / 0.32)), Math.max(1, Math.round((h - 2 * e) / 0.32))];
  // Le fond d'abord, puis les côtés ; l'ouverture du devant reste libre au milieu.
  rang(nl, (t) => rectangleArrondi(t * l, -h / 2 + e / 2, l / nl - 0.02, e, 0.04));
  for (const s of [-1, 1]) rang(nh, (t) => rectangleArrondi((s * (l - e)) / 2, t * (h - 2 * e), e, (h - 2 * e) / nh - 0.02, 0.04));
  for (const s of [-1, 1]) blocs.push(rectangleArrondi((s * (l - 0.32)) / 2, h / 2 - e / 2, 0.32, e, 0.04));
  return blocs;
}

/** La terre grattée, puis les pierres posées une à une dans leur mortier ; un feu de camp, à sec, reçoit ses bûches à la fin. */
function maconnerie(p: number, graine: number, { l = 0.8, h = 0.8, rond = true, ton = 0, foyer = false }: OptionsFacon): ObjetScene {
  const toutes = assise(l, h, graine, rond);
  const posees = toutes.slice(0, Math.max(1, Math.ceil(toutes.length * Math.min(1, p / 0.75))));
  const fond = rond ? ovale(0, 0, l / 2 - 0.05, h / 2 - 0.05, graine, 0.06) : rectangleArrondi(0, 0, l - 0.08, h - 0.08, 0.08);
  const teinte = PIERRES[ton] ?? PIERRES[0];
  return objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(0, 0, l / 2 + 0.14, h / 2 + 0.12, graine, 0.1), '#5e4a38', graine, 0.55);
    remplir(ctx, fond, alpha('#4b3a2d', 0.75));
    ombreInterne(ctx, fond, 0.07, 0.4);
    if (foyer && p > 0.75) for (let i = 0; i < Math.ceil((p - 0.75) * 12); i++) {
      const a = 0.4 + i * 2.09;
      buche(ctx, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.3, a, graine + i, 0.075);
    }
    // Le lit de mortier déborde un peu sous chaque pierre.
    if (!foyer) for (const f of posees) {
      const c = { x: f.reduce((n, q) => n + q.x, 0) / f.length, y: f.reduce((n, q) => n + q.y, 0) / f.length };
      remplir(ctx, f.map((q) => ({ x: c.x + (q.x - c.x) * 1.22, y: c.y + (q.y - c.y) * 1.22 })), POUSSIERE);
    }
    posees.forEach((f, i) => {
      ombreContact(ctx, f, 0.04, 0.5);
      moellon(ctx, f, varierDe(teinte, hacher(graine, i, 3), hacher(graine, i, 4), 0.14), graine * 3 + i, { rond, ep: 0.028 });
    });
  }, { emprise: Math.hypot(l, h) / 2 + 0.3, graine, neige: { force: 0.8 }, ombre: (ctx, env) => posees.forEach((f) => ombreVolume(ctx, f, 0.13, env)) });
}

/** Un bloc que l'on équarrit sur deux cales, ses éclats autour, le ciseau et le maillet dessus. */
function taille(p: number, graine: number, { ton = 0 }: OptionsFacon): ObjetScene {
  const bloc = rectangleArrondi(0, 0, 1.15, 0.66, 0.1 * (1 - p) + 0.02);
  const teinte = PIERRES[ton] ?? PIERRES[0];
  return objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(0, 0.04, 0.95, 0.68, graine, 0.1), POUSSIERE, graine, 0.6);
    for (const x of [-0.36, 0.36]) bille(ctx, x, 0, 0.95, 0.12, '#7b5a38', BOIS_COUPE, graine + x, Math.PI / 2);
    for (let i = 0; i < 10 + 14 * p; i++) {
      const a = hacher(graine, i, 1) * 6.283;
      const d = 0.62 + 0.3 * hacher(graine, i, 2);
      const t = 0.025 + 0.035 * hacher(graine, i, 3);
      const f = ovale(Math.cos(a) * d, Math.sin(a) * d * 0.72, t, t * 0.7, graine + i, 0.25, a, 6);
      remplir(ctx, f, eclaircir(teinte, 0.1));
      contourEncre(ctx, f, { ep: 0.01, graine: i });
    }
    ombreContact(ctx, bloc, 0.08, 0.5);
    moellon(ctx, bloc, teinte, graine, { ep: 0.034 });
    // Traits de ciseau, de plus en plus nombreux.
    for (let i = 0; i < 4 + 10 * p; i++) filet(ctx, v([-0.5 + i * 0.072, -0.24], [-0.46 + i * 0.072, -0.1]), alpha(PALETTE.encre, 0.35), 0.012);
    ferrure(ctx, 0.1, 0.1, 0.26, 0.035, { angle: -0.5, couleur: FER, graine });
    perche(ctx, v([0.2, 0.2], [0.48, 0.04]), 0.04, '#8f6a40');
    const tete = rectangleArrondi(0.24, 0.18, 0.12, 0.2, 0.03, -0.52);
    remplir(ctx, tete, '#a97c4a');
    contourEncre(ctx, tete, { ep: 0.022, graine });
  }, { emprise: 1.1, graine, ombre: (ctx, env) => ombreVolume(ctx, bloc, 0.45, env) });
}

/** Une bûche que l'on fend et que l'on creuse à la hache, à même le sol. */
function rondin(p: number, graine: number): ObjetScene {
  const pied = rectangle(-0.15, 0, 1.2, 0.36);
  return objet('exterieurBas', (ctx) => {
    copeaux(ctx, 0.05, 0.05, 0.85, Math.round(16 + 40 * p), graine);
    ombreContact(ctx, pied, 0.07, 0.45);
    bille(ctx, -0.15, 0, 1.2, 0.36, '#7b5a38', BOIS_COUPE, graine);
    // La face que la hache aplanit gagne le long de la bûche.
    const plat = rectangleArrondi(-0.7 + 0.5 * Math.max(0.15, p), -0.02, Math.max(0.15, p), 0.17, 0.05);
    remplir(ctx, plat, BOIS_COUPE);
    contourEncre(ctx, plat, { ep: 0.016, graine });
    tranche(ctx, 0.75, 0.34, 0.17, '#7b5a38', BOIS_COUPE, graine + 2);
    perche(ctx, v([0.1, 0.62], [0.62, 0.34]), 0.045, '#9b7345');
    const fer = v([0.56, 0.28], [0.72, 0.2], [0.8, 0.34], [0.66, 0.42]);
    remplir(ctx, fer, eclaircir(FER, 0.25));
    contourEncre(ctx, fer, { ep: 0.022, graine });
  }, { emprise: 1.1, graine, ombre: (ctx, env) => ombreVolume(ctx, pied, 0.35, env) });
}

/** L'enclume sur son billot, la barre rougie, et le feu de charbon à côté. */
function forge(p: number, graine: number): ObjetScene {
  const corps = v([-0.34, -0.1], [0.14, -0.12], [0.44, -0.02], [0.44, 0.02], [0.14, 0.12], [-0.34, 0.1]);
  const feu = ovale(-0.62, 0.42, 0.26, 0.24, graine, 0.08);
  return objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(-0.1, 0.12, 1, 0.75, graine, 0.1), '#4a403a', graine, 0.55);
    remplir(ctx, feu, '#3a3232');
    braises(ctx, feu, -0.62, 0.42, 0.2, 0.18, graine, 40, false);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      const f = ovale(-0.62 + Math.cos(a) * 0.26, 0.42 + Math.sin(a) * 0.24, 0.075, 0.09, graine + i, 0.12, a);
      ombreContact(ctx, f, 0.03, 0.5);
      moellon(ctx, f, varierDe(PIERRES[0], hacher(graine, i, 1), 0.4, 0.14), graine + i, { rond: true, ep: 0.024 });
    }
    dansRepere(ctx, 0.25, -0.12, 0, () => {
      tranche(ctx, -0.02, 0, 0.32, '#7b5a38', '#b8925a', graine, 0.6);
      ombreContact(ctx, corps, 0.06, 0.6);
      remplir(ctx, corps, FER);
      bomber(ctx, corps, 0.6);
      contourEncre(ctx, corps, { ep: 0.03, graine });
      // La pièce s'allonge sous le marteau.
      const long = 0.24 + 0.4 * p;
      const barre = rectangle(-0.05, 0.02, long, 0.055, 1.25);
      ombreContact(ctx, barre, 0.03, 0.5);
      remplir(ctx, barre, '#e8742c');
      filet(ctx, v([-0.05 - Math.cos(1.25) * long * 0.4, 0.02 - Math.sin(1.25) * long * 0.4], [-0.05, 0.02]), '#ffd27a', 0.024);
      contourEncre(ctx, barre, { ep: 0.018, graine });
    });
  }, { emprise: 1.15, graine, ombre: (ctx, env) => ombreVolume(ctx, corps.map((q) => ({ x: q.x + 0.25, y: q.y - 0.12 })), 0.6, env) });
}

/** De la paille étalée, des bottes que l'on lie une à une, et la corde. */
function paille(p: number, graine: number): ObjetScene {
  const n = 1 + Math.round(3 * p);
  return objet('exterieurBas', (ctx) => {
    brinsCouches(ctx, semis(110, 1.7, 1.25, graine), 0.26, 0.3, 1.5, PALETTE.paille, graine);
    for (let i = 0; i < n; i++) botte(ctx, -0.18 + (i % 2) * 0.05, -0.36 + i * 0.24, 0.95, 0.24, (hacher(graine, i, 1) - 0.5) * 0.14, graine + i);
    for (const r of [0.13, 0.09, 0.05]) filet(ctx, ovale(0.6, 0.3, r, r * 0.9, graine, 0.06), CORDE, 0.03, true);
    filet(ctx, v([0.72, 0.3], [0.8, 0.12], [0.66, -0.05]), CORDE, 0.03);
  }, { emprise: 1.15, graine, ombre: (ctx, env) => ombreVolume(ctx, rectangle(-0.16, -0.36 + (n - 1) * 0.12, 0.9, 0.2 + 0.22 * n), 0.2, env) });
}

/** Le tour : une roue de bois, la pièce de terre qui monte dessus, la motte et l'écuelle d'eau. */
function poterie(p: number, graine: number): ObjetScene {
  const roue = ovale(0, 0, 0.42, 0.42, graine, 0.02);
  const r = 0.14 + 0.13 * p;
  return objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(0, 0.05, 0.9, 0.65, graine, 0.1), '#a07a55', graine, 0.55);
    ombreContact(ctx, roue, 0.08, 0.5);
    tranche(ctx, 0, 0, 0.42, '#7b5a38', '#b58d58', graine);
    const pot = ovale(0, 0, r, r, graine + 1, 0.03);
    ombreContact(ctx, pot, 0.05, 0.5);
    remplir(ctx, pot, '#b98a62');
    bomber(ctx, pot, 0.6);
    contourEncre(ctx, pot, { ep: 0.024, graine });
    const creux = ovale(0, 0, r * 0.62, r * 0.62, graine + 2, 0.03);
    remplir(ctx, creux, '#6f4c34');
    filet(ctx, ovale(0, 0, r * 0.82, r * 0.82, graine + 3, 0.03), alpha('#7d5a3e', 0.8), 0.012, true);
    dansRepere(ctx, -0.68, 0.24, 0, () => tasMeuble(ctx, graine, 0.3, '#a9825a'), 0.42 * (1.2 - 0.5 * p));
    const eau = ovale(0.62, 0.28, 0.13, 0.12, graine, 0.03);
    ombreContact(ctx, eau, 0.04, 0.5);
    remplir(ctx, eau, '#8a6440');
    remplir(ctx, ovale(0.62, 0.28, 0.095, 0.085, graine, 0.03), '#6f98a5');
    contourEncre(ctx, eau, { ep: 0.02, graine });
  }, { emprise: 1.05, graine, ombre: (ctx, env) => ombreVolume(ctx, roue, 0.4, env) });
}

/** Une toile tendue sur un cadre de perches ; elle se couvre à mesure. */
function toile(p: number, graine: number): ObjetScene {
  const cadre = rectangle(0, 0, 1.5, 1);
  return objet('exterieurBas', (ctx) => {
    const large = 1.24 * Math.max(0.12, p);
    // Les fils tendus, puis l'étoffe qui les couvre.
    for (let i = 0; i < 16; i++) filet(ctx, v([-0.62 + i * 0.0827, -0.42], [-0.62 + i * 0.0827, 0.42]), '#e6dcc4', 0.012);
    etoffe(ctx, rectangle(-0.62 + large / 2, 0, large, 0.76), { teinte: PALETTE.tissuRouge, graine });
    for (const y of [-0.44, 0.44]) perche(ctx, v([-0.82, y], [0.82, y + 0.01]), 0.07, '#8f6a40');
    for (const x of [-0.7, 0.7]) perche(ctx, v([x, -0.56], [x, 0.56]), 0.07, '#9b7345');
    for (const x of [-0.7, 0.7]) for (const y of [-0.44, 0.44]) ligature(ctx, x, y, 0.05);
  }, { emprise: 1.15, graine, ombre: (ctx, env) => ombreVolume(ctx, cadre, 0.2, env) });
}

/** Le trou qui s'élargit, et la terre qui monte à côté ; vers la fin, les pierres de la margelle. */
function creuse(p: number, graine: number, o: OptionsFacon): ObjetScene[] {
  const r = Math.max(0.3, (o.l ?? 1) / 2) * (0.5 + 0.45 * Math.min(1, p / 0.6));
  const trou = ovale(0, 0, r, r * 0.96, graine, 0.07);
  const R = (o.l ?? 1) / 2;
  return [objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(0.1, 0.05, R + 0.35, R + 0.25, graine, 0.12), '#7a5a3c', graine, 0.75);
    dansRepere(ctx, R + 0.22, -R * 0.45, 0.4, () => tasMeuble(ctx, graine, 0.25 + 0.75 * p, '#8a6643'), 0.62);
    remplir(ctx, trou, '#4d3725');
    remplir(ctx, trou.map((q) => ({ x: q.x * 0.72 + 0.02, y: q.y * 0.72 + 0.03 })), alpha('#1f1510', 0.4 + 0.5 * p));
    ombreInterne(ctx, trou, r * 0.6, 0.8);
    contourEncre(ctx, trou, { ep: 0.032, graine });
    if (p > 0.6) {
      const l = assise(R * 2, R * 2, graine, true);
      l.slice(0, Math.ceil((l.length * (p - 0.6)) / 0.4)).forEach((f, i) => {
        ombreContact(ctx, f, 0.04, 0.5);
        moellon(ctx, f, varierDe(PIERRES[0], hacher(graine, i, 3), 0.4, 0.14), graine + i, { rond: true, ep: 0.028 });
      });
    }
    perche(ctx, v([-R - 0.3, R * 0.7], [-R * 0.55, R + 0.3]), 0.045, '#9b7345');
    const pelle = ovale(-R * 0.5, R + 0.34, 0.13, 0.09, graine, 0.05, 0.6);
    remplir(ctx, pelle, eclaircir(FER, 0.2));
    contourEncre(ctx, pelle, { ep: 0.022, graine });
  }, { emprise: R + 0.7, graine })];
}

/** La terre ameublie, plus large à mesure, et ses mottes. */
function plantation(p: number, graine: number, o: OptionsFacon): ObjetScene {
  // Au pied d'un arbre, on ne bêche pas toute l'ombre de sa couronne.
  const r = Math.min(0.7, Math.max(0.28, (o.l ?? 1) / 2)) * (0.55 + 0.45 * p);
  return objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(0, 0, r + 0.1, r * 0.92 + 0.08, graine, 0.12), '#5b4029', graine, 0.9);
    for (let i = 0; i < 9 + 12 * p; i++) {
      const a = hacher(graine, i, 1) * 6.283;
      const d = r * Math.sqrt(hacher(graine, i, 2));
      const t = 0.04 + 0.05 * hacher(graine, i, 3);
      const f = ovale(Math.cos(a) * d, Math.sin(a) * d * 0.9, t, t * 0.75, graine + i, 0.2, a, 9);
      ombreContact(ctx, f, 0.02, 0.4);
      remplir(ctx, f, varierDe('#77553a', hacher(graine, i, 4), 0.4, 0.16));
      contourEncre(ctx, f, { ep: 0.012, graine: i });
    }
  }, { emprise: r + 0.25, graine });
}

/** Où en est l'ouvrage (`part` 0..1), centré sur (0, 0). */
export function creerFacon(facon: Facon, part: number, graine: number, o: OptionsFacon = {}): ObjetScene[] {
  const p = borner(part);
  switch (facon) {
    case 'menuiserie': return creerEtabli(graine);
    case 'rondin': return [rondin(p, graine)];
    case 'maconnerie': return [maconnerie(p, graine, o)];
    case 'taille': return [taille(p, graine, o)];
    case 'forge': return [forge(p, graine)];
    case 'paille': return [paille(p, graine)];
    case 'poterie': return [poterie(p, graine)];
    case 'etoffe': return [toile(p, graine)];
    case 'creuse': return creuse(p, graine, o);
    case 'plantation': return [plantation(p, graine, o)];
  }
}
