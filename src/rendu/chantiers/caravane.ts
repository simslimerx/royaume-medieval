import { MEUBLES } from '../../donnees/meubles';
import { hacher } from '../alea';
import type { Env, ObjetScene } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, brins, etoffe, filet, latte, rondin } from '../meubles/outils';
import { roue } from '../mobilier/marche';
import { accessoire, corde } from '../mobilier/outils';
import { dessinerAne, ombreAne } from '../nature/animaux';
import { POSE_REPOS } from '../nature/deplacement';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { botte } from './materiaux';
import { BOIS_NEUF, CORDE, bout, dansRepere, objet, perche, v } from './outils';

/**
 * La caravane du départ : un chariot chargé d'une maison en pièces. Chaque sorte de pièce a sa place et part une à une, sans déplacer
 * les autres : bottes du toit devant, panneaux de mur debout à gauche, planches au fond à droite, lit arrimé par-dessus, porte et volets
 * appuyés dehors contre les ridelles. Vide, il reste le chariot. L'avant est vers -y, on décharge par l'arrière (+y).
 */

/** Ce que porte la caravane : mètres de mur, m² de plancher et de toit, nombre de portes, de fenêtres et de lits. */
export interface ChargeCaravane {
  murs: number;
  plancher: number;
  toit: number;
  portes: number;
  fenetres: number;
  lits: number;
}
export interface OptionsCaravane {
  /** Ce qu'il reste ; une sorte absente est encore entière. Sans `reste`, la caravane est pleine. */
  reste?: Partial<ChargeCaravane>;
  /** Le chargement du départ, auquel on compare `reste`. */
  plein?: ChargeCaravane;
  /** De quoi couvrir : bottes de chaume (d'office) ou paquets de bardeaux. */
  couverture?: 'chaume' | 'bardeaux';
  /** Le lit arrimé : le meuble que le joueur posera. */
  lit?: { type: string; modele: number };
  /** L'âne dételé, à côté. `false` : le chariot seul. */
  ane?: boolean;
  /** Secondes : fait remuer l'âne ; à laisser de côté pour une image fixe. */
  temps?: number;
}

/** Maison simple de 4 × 3 m avec un peu de marge ; sert tant que le jeu ne donne pas `plein`. */
export const CHARGE_PLEINE: Readonly<ChargeCaravane> = { murs: 16, plancher: 14, toit: 20, portes: 1, fenetres: 2, lits: 1 };
/** Place prise autour du centre (m), brancards et âne compris ; et sans l'âne. */
export const EMPRISE_CARAVANE = { x0: -1.6, y0: -3.3, x1: 3.5, y1: 2.35 } as const;
export const EMPRISE_CHARIOT = { x0: -1.6, y0: -3.3, x1: 1.6, y1: 2.35 } as const;
/** Où se tient celui qui décharge, tourné vers le chariot. */
export const PLACE_DECHARGE = { x: 0.1, y: 2.75, angle: -Math.PI / 2 } as const;

/** Pièces dessinées quand tout est là. */
const PIECES = { murs: 8, plancher: 10, toit: 8 } as const;
const [L, H] = [1.8, 3.5];
const LIT = { x: 0.37, y: 0.5, l: 0.94, h: 1.86 };
const ANE = { x: 2.35, y: -1.5, angle: 0.2 };
const PIQUET = { x: 3.3, y: -2.05 };

/** Pièces visibles : la dernière ne disparaît qu'à zéro. Même résultat : même image. */
export function piecesDeCaravane(reste: Partial<ChargeCaravane> = {}, plein: ChargeCaravane = CHARGE_PLEINE): ChargeCaravane {
  const part = (k: keyof typeof PIECES): number => {
    const r = reste[k] ?? plein[k];
    return r > 1e-6 && plein[k] > 0 ? Math.min(PIECES[k], Math.max(1, Math.ceil((r / plein[k]) * PIECES[k] - 1e-6))) : 0;
  };
  const nombre = (k: 'portes' | 'fenetres' | 'lits', max: number): number => Math.max(0, Math.min(max, Math.ceil(reste[k] ?? plein[k])));
  return { murs: part('murs'), plancher: part('plancher'), toit: part('toit'), portes: nombre('portes', 2), fenetres: nombre('fenetres', 2), lits: nombre('lits', 1) };
}
/** Clé d'image : on ne repeint la caravane que lorsqu'elle change. */
export const cleCaravane = (reste?: Partial<ChargeCaravane>, plein?: ChargeCaravane): string => {
  const p = piecesDeCaravane(reste, plein);
  return [p.murs, p.plancher, p.toit, p.portes, p.fenetres, p.lits].join('.');
};

/** Petit panneau de planches penché vers le chariot : `l` dans le sens du chariot, `w` la hauteur vue en raccourci. */
function battant(ctx: Ctx, x: number, y: number, w: number, l: number, n: number, teinte: string, g: number): void {
  ombreContact(ctx, rectangle(x, y, w, l), 0.07, 0.5);
  for (let k = 0; k < n; k++) latte(ctx, x, y + (k - (n - 1) / 2) * (l / n), w, l / n - 0.004, varierDe(teinte, hacher(g, k), 0.5, 0.1), { graine: g + k, ep: 0.022, usure: 0.2 });
  for (const s of [-1, 1]) latte(ctx, x + s * w * 0.29, y, l - 0.05, Math.min(0.09, w * 0.2), assombrir(teinte, 0.24), { angle: Math.PI / 2, graine: g + 9 + s, ep: 0.02, relief: 1 });
}

function chariot(ctx: Ctx, bois: string, g: number): void {
  const caisse = rectangle(0, 0, L, H);
  ombreContact(ctx, caisse, 0.24, 0.45);
  // Brancards posés à terre, vers l'avant.
  for (const s of [-1, 1]) rondin(ctx, s * 0.42, -2.42, 1.4, 0.085, eclaircir(bois, 0.12), { angle: Math.PI / 2 + s * 0.05, graine: g + s });
  rondin(ctx, 0, -2.9, 0.96, 0.075, eclaircir(bois, 0.2), { graine: g + 4 });
  for (const y of [-1.2, 1.2]) {
    latte(ctx, 0, y, 2.36, 0.13, assombrir(bois, 0.25), { graine: g + 5 + y, ep: 0.028 });
    for (const s of [-1, 1]) roue(ctx, s * 1.08, y, 0.14, 0.44, bois, g + 7 + s + y * 10, s);
  }
  remplir(ctx, caisse, assombrir(bois, 0.4));
  for (let k = 0; k < 8; k++) latte(ctx, (k - 3.5) * (L / 8), 0, H, L / 8, assombrir(varierDe(bois, hacher(g, k, 20), 0.5, 0.1), 0.3), { angle: Math.PI / 2, graine: g + 20 + k, ep: 0.016, usure: 0.5 });
  ombreInterne(ctx, caisse, 0.2, 0.5);
  contourEncre(ctx, caisse, { ep: 0.038, graine: g });
}

function bottesDuToit(ctx: Ctx, n: number, sorte: 'chaume' | 'bardeaux', g: number): void {
  // On prend d'abord celles de l'arrière.
  for (let i = 0; i < n; i++) {
    const x = (i % 2 ? 1 : -1) * 0.425 + (hacher(g, i, 1) - 0.5) * 0.03;
    const y = -1.51 + Math.floor(i / 2) * 0.265;
    const a = (hacher(g, i, 2) - 0.5) * 0.07;
    if (sorte === 'chaume') botte(ctx, x, y, 0.82, 0.29, a, g + i);
    else dansRepere(ctx, x, y, a, () => {
      ombreContact(ctx, rectangle(0, 0, 0.78, 0.25), 0.05, 0.45);
      for (let k = 0; k < 6; k++) latte(ctx, (k - 2.5) * 0.13, (hacher(g, i, k) - 0.5) * 0.02, 0.24, 0.128, varierDe('#b88a5a', hacher(g, i, k, 1), 0.5, 0.16), { angle: Math.PI / 2, graine: g + i * 6 + k, ep: 0.016 });
      for (const u of [-0.2, 0.2]) corde(ctx, v([u, -0.13], [u + 0.01, 0.13]), 0.022, CORDE);
    });
  }
}

/** Panneaux de mur debout, penchés l'un sur l'autre contre la ridelle : on compte leurs chants. */
function panneaux(ctx: Ctx, n: number, g: number): void {
  for (let i = 0; i < n; i++) {
    const x = -0.72 + i * 0.066;
    const y = 0.52 + (hacher(g, i, 3) - 0.5) * 0.07;
    const teinte = varierDe('#b98a52', hacher(g, i, 4), 0.5, 0.12);
    ombreContact(ctx, rectangle(x, y, 0.24, 2.02), 0.05, 0.5);
    for (const k of [-1, 0, 1]) latte(ctx, x + k * 0.078, y, 2.02, 0.08, assombrir(teinte, 0.05 * (k + 1)), { angle: Math.PI / 2, graine: g + i * 4 + k, ep: 0.014 });
    for (const w of [-0.72, 0, 0.72]) latte(ctx, x + 0.01, y + w, 0.2, 0.1, assombrir(teinte, 0.3), { graine: g + i + w, ep: 0.018, relief: 1 });
    // Le chant du haut, scié de frais.
    latte(ctx, x - 0.1, y, 2.04, 0.05, eclaircir(BOIS_NEUF, 0.16), { angle: Math.PI / 2, graine: g + i, ep: 0.02, relief: 1 });
  }
}

function planchesDuSol(ctx: Ctx, n: number, g: number): void {
  for (let i = 0; i < n; i++) {
    const haut = i >= 5;
    latte(ctx, 0.01 + (i % 5) * 0.182, (haut ? 0.68 : 0.93) + (hacher(g, i, 5) - 0.5) * 0.09, 2.5, 0.176, varierDe(BOIS_NEUF, hacher(g, i, 6), 0.5, 0.12), { angle: Math.PI / 2, graine: g + i * 3, ep: 0.022, relief: haut ? 1 : 0.6 });
  }
}

/** La caravane entière, centrée sur la caisse du chariot. */
export function creerCaravane(graine: number, o: OptionsCaravane = {}): ObjetScene[] {
  const p = piecesDeCaravane(o.reste, o.plein);
  const lit = o.lit ?? { type: 'lit_planches', modele: 1 };
  const taille = (MEUBLES as Readonly<Record<string, { l: number; h: number }>>)[lit.type] ?? { l: 1, h: 1.9 };
  const reduit = Math.min(LIT.l / taille.l, LIT.h / taille.h);
  const bois = varierDe('#9a6a40', hacher(graine, 1), hacher(graine, 2), 0.1);

  const peindre = (ctx: Ctx, env: Env): void => {
    chariot(ctx, bois, graine);
    planchesDuSol(ctx, p.plancher, graine + 60);
    panneaux(ctx, p.murs, graine + 30);
    bottesDuToit(ctx, p.toit, o.couverture ?? 'chaume', graine + 90);
    // Ridelles ; le hayon est rabattu, l'arrière reste ouvert.
    for (const s of [-1, 1]) latte(ctx, s * (L / 2 - 0.01), 0, H + 0.08, 0.095, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: graine + 14 + s, ep: 0.03, relief: 1 });
    latte(ctx, 0, -H / 2, L + 0.1, 0.1, eclaircir(bois, 0.14), { graine: graine + 17, ep: 0.03, relief: 1 });
    if (p.lits) {
      for (const y of [-0.14, 1.14]) rondin(ctx, 0, y, L + 0.16, 0.085, eclaircir(bois, 0.26), { graine: graine + y * 9 });
      ombreContact(ctx, rectangle(LIT.x, LIT.y, taille.l * reduit, taille.h * reduit), 0.1, 0.5);
      accessoire(ctx, { ...env, climat: undefined }, lit.type, LIT.x, LIT.y, 0, reduit, graine, lit.modele);
      for (const y of [0.18, 0.92]) {
        corde(ctx, v([-0.92, y + 0.05], [-0.1, y + 0.01], [LIT.x, y - 0.01], [0.92, y + 0.03]), 0.032, CORDE);
        for (const s of [-1, 1]) bout(ctx, s * 0.9, y + 0.04, 0.035, CORDE, graine + s);
      }
    }
    for (let i = 0; i < p.portes; i++) {
      const [x, y] = [1.17 + i * 0.08, 0.02 + i * 0.1];
      battant(ctx, x, y, 0.5, 0.84, 4, '#b27c45', graine + 40 + i * 7);
      filet(ctx, ovale(x + 0.02, y + 0.29, 0.03, 0.045, 1, 0, 0, 12), '#3a363e', 0.02, true);
    }
    // Une fenêtre : sa paire de volets, l'un contre l'autre.
    for (let i = 0; i < p.fenetres; i++) for (const s of [-1, 1]) battant(ctx, -1.09, -0.36 + i * 0.72 + s * 0.158, 0.33, 0.3, 2, '#7f8f6a', graine + 50 + i * 5 + s);
    // Arceaux nus, et la bâche roulée sur celui de devant, nouée aux couleurs du joueur.
    for (const y of [-0.42, 1.66]) perche(ctx, v([-0.93, y + 0.03], [-0.5, y], [0, y - 0.015], [0.5, y], [0.93, y + 0.03]), 0.05, eclaircir(bois, 0.3));
    const rouleau = rectangleArrondi(0, -1.76, L + 0.22, 0.3, 0.12);
    ombreContact(ctx, rouleau, 0.12, 0.5);
    etoffe(ctx, rouleau, { graine, teinte: '#e8dcbc', plis: 0.35, usure: 0.35, epaisseur: 0.06, ep: 0.034 });
    for (const w of [-0.07, 0.01, 0.075]) filet(ctx, v([-0.94, -1.76 + w], [-0.3, -1.765 + w], [0.4, -1.755 + w], [0.94, -1.76 + w]), alpha(w > 0.05 ? PALETTE.fondOmbre : '#a08c62', w > 0.05 ? 0.35 : 0.6), w > 0.05 ? 0.05 : 0.014);
    for (const s of [-1, 1]) {
      filet(ctx, v([s * 0.56, -1.92], [s * 0.57, -1.6]), PALETTE.encre, 0.085);
      filet(ctx, v([s * 0.56, -1.91], [s * 0.57, -1.61]), '#b23a35', 0.058);
    }
  };

  const objets = [objet('exterieurHaut', peindre, {
    emprise: { x0: -1.5, y0: -3.25, x1: 1.55, y1: 2.3 }, graine, neige: { force: 0.8 },
    ombre(ctx, env) {
      ombreVolume(ctx, rectangle(0, 0, L, H), 0.95, env);
      for (const s of [-1, 1]) for (const y of [-1.2, 1.2]) ombreVolume(ctx, rectangle(s * 1.08, y, 0.14, 0.86), 0.88, env);
      ombreVolume(ctx, rectangle(0, -2.9, 0.96, 0.07), 0.15, env);
      if (p.toit) ombreVolume(ctx, rectangle(0, -1.51 + (Math.ceil(p.toit / 2) - 1) * 0.1325, 1.66, Math.ceil(p.toit / 2) * 0.265), 1.15, env);
      if (p.murs) ombreVolume(ctx, rectangle(-0.72 + (p.murs - 1) * 0.033, 0.52, 0.24 + (p.murs - 1) * 0.066, 2), 1.7, env);
      if (p.plancher) ombreSuspendue(ctx, rectangle(0.37, 1.95, 0.9, 0.34), 0.85, env);
      if (p.lits) ombreVolume(ctx, rectangle(LIT.x, LIT.y, taille.l * reduit, taille.h * reduit), 1.5, env);
      if (p.portes) ombreVolume(ctx, rectangle(1.17, 0.02, 0.5, 0.84), 0.9, env);
      if (p.fenetres) ombreVolume(ctx, rectangle(-1.09, p.fenetres > 1 ? 0 : -0.36, 0.33, p.fenetres > 1 ? 1.34 : 0.62), 0.6, env);
      ombreVolume(ctx, rectangle(0, -1.76, L + 0.2, 0.28), 1.9, env);
      // Un arceau : deux montants et son dos.
      for (const y of [-0.42, 1.66]) {
        ombreSuspendue(ctx, rectangle(0, y, 1, 0.05), 1.95, env);
        for (const s of [-1, 1]) {
          const coin = (x: number, h: number, w: number) => ({ x: s * x + env.ombre.dx * h, y: y + w + env.ombre.dy * h });
          ombreSuspendue(ctx, [coin(0.92, 0.95, -0.025), coin(0.5, 1.95, -0.025), coin(0.5, 1.95, 0.025), coin(0.92, 0.95, 0.025)], 0, env);
        }
      }
    },
  })];
  if (o.ane === false) return objets;

  const t = o.temps ?? 0.6;
  const cycle = (t / 9 + hacher(graine, 3)) % 1;
  const haut = Math.max(0, Math.min(1, Math.sin(cycle * 6.283) * 3 - 1.4));
  const pose = { ...POSE_REPOS, t, broute: 1 - haut, regard: 0.22 * Math.sin(t * 0.5) * haut };
  const museau = { x: ANE.x + 0.86 * Math.cos(ANE.angle), y: ANE.y + 0.86 * Math.sin(ANE.angle) };
  return [...objets, objet('exterieurBas', (ctx, env) => {
    brins(ctx, Array.from({ length: 40 }, (_, i) => ({ x: museau.x + 0.05 + (hacher(graine, i, 1) - 0.5) * 0.5, y: museau.y + 0.1 + (hacher(graine, i, 2) - 0.5) * 0.4, a: hacher(graine, i, 4) * 6.283 })), '#c9b45c', graine, 0.16);
    const longe = v([museau.x - 0.03, museau.y], [(museau.x + PIQUET.x) / 2 + 0.12, (museau.y + PIQUET.y) / 2 + 0.05], [PIQUET.x, PIQUET.y]);
    filet(ctx, longe, PALETTE.encre, 0.034);
    filet(ctx, longe, CORDE, 0.018);
    bout(ctx, PIQUET.x, PIQUET.y, 0.055, '#9b7448', graine);
    dansRepere(ctx, ANE.x, ANE.y, ANE.angle, () => dessinerAne(ctx, env, graine, pose));
  }, {
    emprise: { x0: 1.3, y0: -2.3, x1: 3.5, y1: -0.7 }, graine: graine + 2, neige: false,
    ombre(ctx, env) {
      ombreVolume(ctx, rectangle(PIQUET.x, PIQUET.y, 0.07, 0.07), 0.8, env);
      // Comme `placer` : on tourne le repère et l'on détourne le soleil d'autant.
      const [c, s] = [Math.cos(ANE.angle), Math.sin(ANE.angle)];
      const { dx, dy } = env.ombre;
      dansRepere(ctx, ANE.x, ANE.y, ANE.angle, () => ombreAne(ctx, { ...env, ombre: { ...env.ombre, dx: dx * c + dy * s, dy: dy * c - dx * s } }, pose));
    },
  })];
}
