import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, ovale, rectangle } from '../formes';
import { type Ctx, brins, etoffe, filet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact, ombreSuspendue } from '../volume';
import { dans, herbes, ombreEntre } from './outils';
import type { DemandePose, DessinPose } from './registre';

/**
 * Épouvantail vu du dessus : un pieu, une traverse pour bras, des hardes bourrées de paille. Il regarde vers +y. Trois allures :
 * chapeau de paille (ruban bleu : le rouge est au joueur), vieux manteau et feutre, tête de sac cousue.
 */

const PAILLE = '#dcb65a';
/** Haut des bras et de la tête (m). */
const BRAS = 1.3;

interface Allure {
  habit: string;
  motif: 'uni' | 'rayures' | 'carreaux';
  second: string;
  /** Longueur des pans devant et derrière, en mètres. */
  pan: number;
}
const ALLURES: readonly Allure[] = [
  { habit: '#8f5f43', motif: 'carreaux', second: '#c79a62', pan: 0.2 },
  { habit: '#55604f', motif: 'uni', second: '#6f7a60', pan: 0.32 },
  { habit: '#a98f68', motif: 'rayures', second: '#5f7690', pan: 0.2 },
];

/** Manche en guenille, de l'épaule au poignet : le bord du bas pend, déchiré. */
function manche(s: number, a: Allure, g: number): Vec[] {
  const bas = Array.from({ length: 7 }, (_, i) => {
    const t = 1 - i / 6;
    return { x: s * (0.14 + 0.44 * t), y: 0.07 + 0.05 * Math.sin(t * 3) + (i % 2 ? 0.055 : 0) * (0.6 + 0.8 * hacher(g, i, s)) + a.pan * 0.12 };
  });
  return [{ x: s * 0.12, y: -0.12 }, { x: s * 0.34, y: -0.1 }, { x: s * 0.57, y: -0.075 }, { x: s * 0.61, y: 0.0 }, ...bas];
}

/** Corps bourré, et ses pans qui flottent un peu en avant et en arrière. */
function corps(a: Allure, g: number): Vec[] {
  const bord = (y: number, n: number, sens: number): Vec[] => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { x: sens * (t - 0.5) * 0.42, y: y + (i % 2 ? 0.05 : 0) * Math.sign(y) * (0.5 + hacher(g, i, y)) };
  });
  return [...bord(-0.13 - a.pan * 0.3, 5, 1), { x: 0.24, y: 0 }, ...bord(0.13 + a.pan * 0.5, 7, -1), { x: -0.24, y: 0 }];
}

function chapeauDePaille(ctx: Ctx, g: number): void {
  const aile = ovale(0, 0, 0.27, 0.255, g, 0.05, 0, 30);
  ombreContact(ctx, aile, 0.09, 0.5);
  brins(ctx, Array.from({ length: 26 }, (_, i) => ({ x: Math.cos(i * 0.242) * 0.255, y: Math.sin(i * 0.242) * 0.24, a: i * 0.242 })), PAILLE, g, 0.06);
  remplir(ctx, aile, PAILLE);
  // La tresse, cousue en rond.
  for (const k of [0.92, 0.8, 0.68]) filet(ctx, ovale(0, 0, 0.27 * k, 0.255 * k, g, 0.04, 0, 26), alpha(assombrir(PAILLE, 0.45), 0.7), 0.011, true);
  bomber(ctx, aile, 0.35);
  contourEncre(ctx, aile, { ep: 0.028, graine: g });
  const calotte = ovale(0.005, 0, 0.135, 0.128, g + 1, 0.03, 0, 24);
  ombreContact(ctx, calotte, 0.035, 0.45);
  remplir(ctx, ovale(0.005, 0, 0.152, 0.144, g + 1, 0.02, 0, 24), '#4d6f93');
  remplir(ctx, calotte, eclaircir(PAILLE, 0.14));
  for (const k of [0.66, 0.34]) filet(ctx, ovale(0.005, 0, 0.135 * k, 0.128 * k, g, 0.04, 0, 18), alpha(assombrir(PAILLE, 0.45), 0.65), 0.01, true);
  bomber(ctx, calotte, 0.55);
  contourEncre(ctx, ovale(0.005, 0, 0.152, 0.144, g + 1, 0.02, 0, 24), { ep: 0.018, graine: g });
  // Un accroc au bord.
  remplir(ctx, [{ x: 0.17, y: 0.2 }, { x: 0.215, y: 0.13 }, { x: 0.13, y: 0.13 }], assombrir(PAILLE, 0.6));
}

function feutre(ctx: Ctx, g: number): void {
  const c = '#5b4433';
  const aile = courbe([...Array.from({ length: 10 }, (_, i) => {
    const r = 0.225 + 0.035 * Math.sin(i * 1.9 + g);
    return { x: Math.cos((i / 9) * 6.283) * r, y: Math.sin((i / 9) * 6.283) * r * 0.92 };
  })], 4);
  ombreContact(ctx, aile, 0.09, 0.5);
  remplir(ctx, aile, c);
  bomber(ctx, aile, 0.5);
  contourEncre(ctx, aile, { ep: 0.028, graine: g });
  const calotte = ovale(0, -0.005, 0.13, 0.115, g, 0.06, 0.2, 22);
  ombreContact(ctx, calotte, 0.04, 0.5);
  remplir(ctx, calotte, eclaircir(c, 0.14));
  bomber(ctx, calotte, 0.6);
  // Le creux du feutre, et une plume de corneille plantée dans le ruban.
  filet(ctx, [{ x: -0.07, y: 0.015 }, { x: 0, y: -0.02 }, { x: 0.075, y: -0.01 }], alpha(assombrir(c, 0.7), 0.9), 0.028);
  contourEncre(ctx, calotte, { ep: 0.018, graine: g });
  const plume = [{ x: 0.1, y: -0.06 }, { x: 0.2, y: -0.17 }, { x: 0.31, y: -0.23 }];
  filet(ctx, plume, PALETTE.encre, 0.055);
  filet(ctx, plume, '#3b3f55', 0.034);
  filet(ctx, plume, '#aab0c4', 0.008);
}

function teteDeSac(ctx: Ctx, g: number): void {
  // Des cheveux de paille sortent du col, tout autour.
  brins(ctx, Array.from({ length: 30 }, (_, i) => ({ x: Math.cos(i * 0.21) * 0.14, y: Math.sin(i * 0.21) * 0.13, a: i * 0.21 })), PAILLE, g, 0.14);
  const tete = ovale(0, 0.01, 0.165, 0.155, g, 0.06, 0, 26);
  etoffe(ctx, tete, { graine: g, teinte: '#cdb487', plis: 0.3, usure: 0.4, epaisseur: 0.03, ep: 0.026 });
  bomber(ctx, tete, 0.55);
  // La figure, tournée vers le champ : deux croix et un sourire de travers.
  for (const x of [-0.062, 0.062]) for (const s of [-1, 1]) filet(ctx, [{ x: x - 0.022, y: 0.055 - 0.02 * s }, { x: x + 0.022, y: 0.055 + 0.02 * s }], PALETTE.encre, 0.015);
  filet(ctx, courbe([{ x: -0.07, y: 0.108 }, { x: -0.01, y: 0.128 }, { x: 0.07, y: 0.104 }], 4), PALETTE.encre, 0.013);
  for (const x of [-0.04, 0, 0.04]) filet(ctx, [{ x, y: 0.108 }, { x: x + 0.004, y: 0.134 }], PALETTE.encre, 0.01);
  // Le nœud du sac, au sommet, et une pièce cousue.
  const noeud = ovale(0, -0.045, 0.05, 0.042, g, 0.14, 0, 12);
  ombreContact(ctx, noeud, 0.025, 0.5);
  remplir(ctx, noeud, '#e2cda0');
  contourEncre(ctx, noeud, { ep: 0.015, graine: g });
  filet(ctx, ovale(0, -0.045, 0.03, 0.026, g, 0, 0, 12), '#8a6237', 0.012, true);
}

const TETES = [chapeauDePaille, feutre, teteDeSac] as const;

/**
 * L'épouvantail, avec son balancement si on le demande : `vent` est l'angle dont le haut pivote, en radians (0,06 au plus pour rester
 * discret). Le jeu le pose fixe ; pour l'animer, repeindre avec `0.05 * Math.sin(temps * 2.1)`, une boucle de trois secondes.
 */
export function creerEpouvantail({ graine, modele, usure, nuance }: Pick<DemandePose, 'graine' | 'modele' | 'usure' | 'nuance'>, vent = 0): ObjetScene[] {
  const a = ALLURES[modele % ALLURES.length]!;
  const habit = nuance(a.habit, 3, 0.12);
  const bois = nuance('#8a6846', 4, 0.12);
  const tour = vent + (hacher(graine, 5) - 0.5) * 0.12;
  const pied = ovale(0, 0, 0.075, 0.07, graine, 0.08, 0, 14);
  const pose = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: p.x * Math.cos(tour) - p.y * Math.sin(tour), y: p.x * Math.sin(tour) + p.y * Math.cos(tour) }));
  const formes = { corps: corps(a, graine), manches: ([-1, 1] as const).map((s) => manche(s, a, graine + s)) };
  const sol: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx) {
      // Terre tassée autour du pieu, et la paille qui s'est échappée.
      const terre = ovale(0, 0.02, 0.2, 0.17, graine, 0.14, 0, 18);
      ombreContact(ctx, pied, 0.12, 0.5);
      remplir(ctx, terre, alpha('#6d4c33', 0.75));
      herbes(ctx, terre, graine, 0.5, 0.1);
      brins(ctx, Array.from({ length: 9 }, (_, i) => ({ x: (hacher(graine, i, 1) - 0.5) * 0.9, y: 0.12 + hacher(graine, i, 2) * 0.32, a: hacher(graine, i, 3) * 6 })), PAILLE, graine, 0.1);
    },
  };
  const haut: ObjetScene = {
    couche: 'exterieurHaut',
    dessiner(ctx: Ctx, _env: Env) {
      dans(ctx, 0, 0, tour, () => {
        rondin(ctx, 0, 0, 1.44, 0.065, bois, { graine });
        for (const s of [-1, 1]) {
          // Les mains : une poignée de paille ficelée au bout de la traverse.
          brins(ctx, Array.from({ length: 16 }, (_, i) => ({ x: s * 0.6, y: (i / 15 - 0.5) * 0.09, a: (s > 0 ? 0 : Math.PI) + (i / 15 - 0.5) * 1.5 * s })), PAILLE, graine + s, 0.2);
          filet(ctx, [{ x: s * 0.6, y: -0.05 }, { x: s * 0.605, y: 0.055 }], PALETTE.encre, 0.04);
          filet(ctx, [{ x: s * 0.6, y: -0.05 }, { x: s * 0.605, y: 0.055 }], '#cbb07a', 0.022);
        }
        const tissu = { graine, teinte: habit, teinte2: a.second, motif: a.motif, pas: 0.07, plis: 0.8, usure: 0.3 + 0.5 * usure, epaisseur: 0.03, ep: 0.026 };
        formes.manches.forEach((f) => etoffe(ctx, f, tissu));
        etoffe(ctx, formes.corps, tissu);
        if (modele % 3 === 1) {
          // Le manteau s'ouvre devant, un bouton a tenu.
          filet(ctx, [{ x: 0.02, y: 0.1 }, { x: 0, y: 0.2 }, { x: 0.03, y: 0.29 }], alpha(assombrir(habit, 0.75), 0.9), 0.03);
          remplir(ctx, ovale(-0.05, 0.19, 0.018, 0.018, 1, 0, 0, 10), '#d9c08a');
        }
        // Une pièce cousue sur la manche.
        const piece = rectangle(0.36, 0.01, 0.11, 0.09, 0.2);
        remplir(ctx, piece, nuance(modele % 3 === 1 ? '#8a5a48' : '#6f7f64', 6, 0.12));
        ctx.setLineDash([0.018, 0.014]);
        filet(ctx, piece, '#f1e6cc', 0.01, true);
        ctx.setLineDash([]);
        // Le cou, bourré de paille.
        brins(ctx, Array.from({ length: 18 }, (_, i) => ({ x: Math.cos(i * 0.35) * 0.13, y: Math.sin(i * 0.35) * 0.12, a: i * 0.35 })), PAILLE, graine + 5, 0.1);
        TETES[modele % 3]!(ctx, graine);
      });
    },
    dessinerOmbre(ctx, env) {
      ombreEntre(ctx, pied, 0, BRAS, env);
      ombreEntre(ctx, pose(ovale(0, 0.02, 0.2, 0.15, graine, 0.04, 0, 16)), 0.75, BRAS, env);
      for (const f of formes.manches) ombreSuspendue(ctx, pose(f), BRAS, env);
      ombreSuspendue(ctx, pose(rectangle(0, 0, 1.5, 0.06)), BRAS, env);
      ombreSuspendue(ctx, pose(ovale(0, 0, [0.27, 0.24, 0.17][modele % 3]!, [0.255, 0.22, 0.16][modele % 3]!, graine, 0.03, 0, 18)), 1.6, env);
    },
  };
  return [sol, haut];
}

export const epouvantail: DessinPose = (d) => creerEpouvantail(d);
