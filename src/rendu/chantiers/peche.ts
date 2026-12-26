import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, brins, filet } from '../meubles/outils';
import { nappeEau, neigeDe, touffes, verdure } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { CORDE, borner, bout, dansRepere, objet, perche, souple, v } from './outils';
import { type EspeceGibier, LONGUEUR_GIBIER, gibierPose, poissonPose, poudrerGibier, rides } from './prises';
import { panier } from './recoltes';

/**
 * Pêche à la ligne et collets : ce qu'on voit au sol et sur l'eau. Tout est centré sur (0, 0) et se pose avec `placer`. `temps`
 * (secondes) anime l'eau et le bouchon ; à laisser de côté pour une image fixe.
 */

/** Tige droite de `a` à `b`, dont les bouts sont à `ha` et `hb` au-dessus du sol. */
function ombreTige(ctx: Ctx, env: Env, a: Vec, ha: number, b: Vec, hb: number, ep: number): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [nx, ny] = [(-(b.y - a.y) / l) * (ep / 2), ((b.x - a.x) / l) * (ep / 2)];
  const { dx, dy } = env.ombre;
  const en = (p: Vec, h: number, s: number): Vec => ({ x: p.x + nx * s + dx * h, y: p.y + ny * s + dy * h });
  ombreSuspendue(ctx, [en(a, ha, 1), en(b, hb, 1), en(b, hb, -1), en(a, ha, -1)], 0, env);
}
const fil = (ctx: Ctx, pts: readonly Vec[], ep = 0.012): void => {
  filet(ctx, pts, alpha('#2c2a30', 0.7), ep + 0.012);
  filet(ctx, pts, '#f3ecd6', ep);
};

/** Pied d'une bête posée par `gibierPose` : tête, corps et cuisse. */
const ombreDuGibier = (espece: EspeceGibier, x: number, y: number, a: number, graine: number): Vec[] => {
  const l = LONGUEUR_GIBIER[espece];
  return ovale(x - Math.cos(a) * 0.25 * l, y - Math.sin(a) * 0.25 * l, 0.42 * l, 0.095 * l, graine, 0, a, 18);
};

// ───────────── Le collet ─────────────

/** `tendu` : prêt ; `pris` : une bête dedans ; `detendu` : déclenché à vide, à retendre. */
export const ETATS_COLLET = ['tendu', 'pris', 'detendu'] as const;
export type EtatCollet = (typeof ETATS_COLLET)[number];
export interface OptionsCollet {
  /** `tendu` par défaut. */
  etat?: EtatCollet;
  /** La bête, quand il est `pris`. Lapin par défaut. */
  espece?: EspeceGibier;
}
/** Ce que dit un collet des règles : `creerCollet(graine, optionsDuCollet(collet))`. */
export const optionsDuCollet = (c: { prise?: { espece: EspeceGibier } }): OptionsCollet => (c.prise ? { etat: 'pris', espece: c.prise.espece } : { etat: 'tendu' });

const PIQUETS = [{ x: 0, y: -0.2 }, { x: 0, y: 0.2 }] as const;
const REPERE = { x: -0.02, y: -0.36 };
/** Collet d'osier entre deux piquets bas, en travers d'une passée ; une baguette et son chiffon jaune aident à le retrouver. */
export function creerCollet(graine: number, o: OptionsCollet = {}): ObjetScene[] {
  const etat = o.etat ?? 'tendu';
  const espece = o.espece ?? 'lapin';
  const herbes = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 15) * 6.283 + hacher(graine, i, 1) * 0.3;
    const d = 0.38 + 0.16 * hacher(graine, i, 2);
    return { x: Math.cos(a) * d * 1.05, y: Math.sin(a) * d };
    // La passée reste libre, de gauche à droite.
  }).filter((p) => Math.abs(p.y) > 0.13);
  const penche = etat === 'detendu' ? { x: 0.17, y: 0.1 } : { x: 0, y: 0 };
  const res = [objet('exterieurBas', (ctx, env) => {
    const neige = neigeDe(env.climat);
    // Herbe couchée par les bêtes.
    if (neige < 0.6) brins(ctx, Array.from({ length: 34 }, (_, i) => ({ x: (hacher(graine, i, 3) - 0.5) * 1, y: (hacher(graine, i, 4) - 0.5) * 0.2, a: (hacher(graine, i, 5) - 0.5) * 0.7 })), verdure('#a3ad5a', env.climat), graine, 0.11);
    touffes(ctx, herbes, 0.17, graine, env.climat);
    const bois = varierDe('#8d6a45', hacher(graine, 6), 0.5, 0.1);
    // Le repère : baguette et chiffon noué.
    perche(ctx, v([REPERE.x, REPERE.y], [REPERE.x - 0.05, REPERE.y - 0.13]), 0.026, '#a98a58');
    const chiffon = souple(v([REPERE.x - 0.05, REPERE.y - 0.14], [REPERE.x + 0.04, REPERE.y - 0.19], [REPERE.x + 0.15, REPERE.y - 0.15], [REPERE.x + 0.11, REPERE.y - 0.12], [REPERE.x + 0.14, REPERE.y - 0.08], [REPERE.x + 0.03, REPERE.y - 0.1]), 3);
    ombreContact(ctx, chiffon, 0.03, 0.4);
    remplir(ctx, chiffon, '#f0b93a');
    contourEncre(ctx, chiffon, { ep: 0.016, graine });
    filet(ctx, v([REPERE.x - 0.02, REPERE.y - 0.14], [REPERE.x + 0.1, REPERE.y - 0.14]), alpha('#a8741c', 0.8), 0.011);
    const [a, b] = PIQUETS;
    for (const [i, p] of PIQUETS.entries()) {
      const q = i ? penche : { x: 0, y: 0 };
      if (i && etat === 'detendu') perche(ctx, v([p.x, p.y], [p.x + q.x, p.y + q.y]), 0.04, bois);
      bout(ctx, p.x + q.x, p.y + q.y, 0.036, bois, graine + i);
    }
    if (etat === 'tendu') {
      // Le nœud coulant, bien ouvert, tenu par la traverse.
      perche(ctx, v([a.x, a.y + 0.02], [b.x, b.y - 0.02]), 0.022, '#b08a52');
      const boucle = ovale(0.045, 0, 0.075, 0.128, graine, 0.03, 0, 26);
      filet(ctx, boucle, PALETTE.encre, 0.034, true);
      filet(ctx, boucle, '#e2b766', 0.018, true);
      bout(ctx, 0, 0, 0.022, '#e2b766', graine + 3);
    } else if (etat === 'detendu') {
      // Le nœud serré sur rien, qui traîne.
      const traine = souple(v([a.x, a.y + 0.02], [0.1, -0.1], [0.04, 0.0], [0.15, 0.03], [0.24, -0.03], [0.17, -0.07], [0.12, -0.01]), 6);
      filet(ctx, traine, PALETTE.encre, 0.032);
      filet(ctx, traine, '#e2b766', 0.017);
    }
  }, {
    emprise: 0.8, graine, neige: { force: 0.4 },
    ombre(ctx, env) {
      for (const [i, p] of PIQUETS.entries()) if (!i || etat !== 'detendu') ombreVolume(ctx, rectangle(p.x, p.y, 0.05, 0.05), 0.32, env);
      ombreTige(ctx, env, REPERE, 0, { x: REPERE.x - 0.05, y: REPERE.y - 0.13 }, 0.55, 0.03);
    },
  })];
  if (etat !== 'pris') return res;
  const angle = 0.06 + (hacher(graine, 7) - 0.5) * 0.24;
  return [...res, objet('exterieurBas', (ctx, env) => {
    // Le lien, du piquet à la nuque, puis le nœud serré, sous les oreilles et la tête.
    const lien = (pts: readonly Vec[]): void => { for (const [c, ep] of [[PALETTE.encre, 0.026], ['#e2b766', 0.013]] as const) filet(ctx, pts, c, ep); };
    const demi = 0.053 * LONGUEUR_GIBIER[espece];
    lien(souple(v([PIQUETS[0].x, PIQUETS[0].y + 0.02], [0.045, -0.13], [0.012, 0.02 - demi]), 5));
    gibierPose(ctx, 0.02, 0.02, angle, espece, graine, () => lien(souple(v([-0.012, -demi * 1.15], [-0.02, 0], [-0.012, demi * 1.0]), 5)));
    poudrerGibier(ctx, 0.02, 0.02, angle, espece, graine, neigeDe(env.climat), env.nuit);
  }, { emprise: 0.8, graine, neige: false, ombre: (ctx, env) => ombreVolume(ctx, ombreDuGibier(espece, 0.02, 0.02, angle, graine), 0.1, env) })];
}

// ───────────── La ligne ─────────────

/** `posee` : le bouchon flotte ; `touche` : il plonge, le fil se tend. */
export const ETATS_LIGNE = ['posee', 'touche'] as const;
export type EtatLigne = (typeof ETATS_LIGNE)[number];
export interface OptionsFil {
  /** `posee` par défaut. */
  etat?: EtatLigne;
  /** Le bout de la gaule. */
  de: Vec;
  /** Le bouchon, sur l'eau. */
  vers: Vec;
  temps?: number;
}
/** Le bouchon et le fil seuls, du bout de la gaule que tient un pêcheur jusqu'à l'eau. `de` et `vers` dans un même repère : celui de `placer`. */
export function creerFilDePeche(graine: number, o: OptionsFil): ObjetScene[] {
  const { de, vers } = o;
  const touche = o.etat === 'touche';
  const t = o.temps ?? 0.4;
  const l = Math.hypot(vers.x - de.x, vers.y - de.y);
  const mou = touche ? 0 : 0.1 * l;
  return [{
    couche: 'exterieurBas',
    dessiner(ctx) {
      const flotte = touche ? 0 : 0.008 * Math.sin(t * 2.4 + graine);
      const b = { x: vers.x + flotte, y: vers.y + flotte * 0.6 };
      if (touche) {
        // L'ombre du poisson, sous l'eau.
        const a = hacher(graine, 1) * 6.283;
        dansRepere(ctx, b.x + Math.cos(a) * 0.13, b.y + Math.sin(a) * 0.13, a + 3.14 + 0.15 * Math.sin(t * 9), () => {
          remplir(ctx, ovale(0, 0, 0.17, 0.05, graine, 0.03, 0, 18), alpha('#12384c', 0.6));
          remplir(ctx, v([-0.14, 0], [-0.24, -0.06], [-0.21, 0], [-0.24, 0.06]), alpha('#12384c', 0.6));
        });
      }
      rides(ctx, b.x, b.y, touche ? 0.42 : 0.24, touche ? 1 : 0.35, t, graine);
      const fin = { x: b.x + 0.012, y: b.y - 0.03 };
      fil(ctx, souple([de, { x: (de.x + b.x) / 2 - (b.y - de.y) / (l || 1) * mou, y: (de.y + b.y) / 2 + (b.x - de.x) / (l || 1) * mou }, fin], 10));
      if (touche) {
        // On ne voit plus que la pointe, dans les éclaboussures.
        for (let i = 0; i < 8; i++) {
          const a = i * 0.785 + hacher(graine, i, 2);
          const r = 0.075 + 0.07 * hacher(graine, i, 3);
          remplir(ctx, ovale(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, 0.012, 0.012, 1, 0, 0, 7), '#f4fcfb');
        }
        const pointe = ovale(b.x, b.y, 0.034, 0.026, graine, 0.02, 0, 14);
        remplir(ctx, pointe, '#c8402f');
        contourEncre(ctx, pointe, { ep: 0.014, graine });
        return;
      }
      const liege = ovale(b.x, b.y, 0.052, 0.052, graine, 0.02, 0, 18);
      ombreContact(ctx, liege, 0.03, 0.45);
      remplir(ctx, liege, '#f4ead0');
      remplir(ctx, ovale(b.x, b.y, 0.034, 0.034, graine, 0.02, 0, 14), '#c8402f');
      remplir(ctx, ovale(b.x - 0.014, b.y - 0.016, 0.01, 0.01, 1, 0, 0, 7), '#f6c9b8');
      contourEncre(ctx, liege, { ep: 0.016, graine });
    },
  }];
}

export interface OptionsLigne {
  etat?: EtatLigne;
  /** Mètres de la fourche au bouchon, vers +x. 1,6 par défaut : ce que donnent les règles entre la berge et l'eau. */
  portee?: number;
  temps?: number;
}
/** Bout de la gaule posée, dans son repère. */
const POINTE = { x: 1.05, y: -0.04 };
/** La gaule sur sa fourche, au bord ; l'eau est vers +x. L'origine est au pied de la fourche, sur la terre. */
export function creerLigne(graine: number, o: OptionsLigne = {}): ObjetScene[] {
  const touche = o.etat === 'touche';
  const t = o.temps ?? 0.4;
  const secousse = touche ? 0.03 * Math.sin(t * 11) : 0;
  const pointe = { x: POINTE.x, y: POINTE.y + (touche ? 0.14 : 0) + secousse };
  const portee = Math.max(1.2, o.portee ?? 1.6);
  const talon = { x: -0.95, y: 0.1 };
  return [...creerFilDePeche(graine, { etat: o.etat, de: pointe, vers: { x: portee, y: 0.16 }, temps: t }), objet('exterieurBas', (ctx, env) => {
    const bois = varierDe('#b58a4e', hacher(graine, 1), 0.5, 0.1);
    touffes(ctx, v([-0.06, 0.12], [0.1, -0.1], [-0.16, -0.06]), 0.13, graine, env.climat);
    // Une pierre cale le talon.
    const cale = ovale(talon.x + 0.12, talon.y - 0.02, 0.12, 0.09, graine, 0.12, 0.3, 14);
    // La fourche, puis la gaule d'une seule venue, qui plie à la touche.
    perche(ctx, v([0, 0.02], [-0.01, 0.0]), 0.05, '#8a6640');
    for (const s of [-1, 1]) perche(ctx, v([0, 0], [0.05, s * 0.085]), 0.034, '#8a6640');
    const axe = souple([talon, { x: -0.3, y: 0.04 }, { x: 0.35, y: 0 }, { x: 0.75, y: touche ? 0.02 : -0.025 }, pointe], 6);
    const n = axe.length - 1;
    for (const [c, plus, d] of [[PALETTE.encre, 0.022, 0], [bois, 0, 0], [eclaircir(bois, 0.4), -0.6, -0.006]] as const) {
      for (let i = 0; i < n; i++) {
        const ep = 0.046 - 0.03 * (i / n);
        filet(ctx, axe.slice(i, i + 2).map((p) => ({ x: p.x + d, y: p.y + d })), c, plus < 0 ? ep * 0.35 : ep + plus);
      }
    }
    for (const x of [-0.72, -0.62]) filet(ctx, v([x, 0.045], [x, 0.1]), assombrir(bois, 0.5), 0.014);
    ombreContact(ctx, cale, 0.05, 0.5);
    remplir(ctx, cale, varierDe(PALETTE.pierreGrise, hacher(graine, 2), 0.5, 0.1));
    contourEncre(ctx, cale, { ep: 0.022, graine });
    filet(ctx, v([talon.x + 0.06, talon.y - 0.06], [talon.x + 0.14, talon.y - 0.08]), alpha('#ffffff', 0.5), 0.016);
  }, {
    emprise: { x0: -1.2, y0: -0.4, x1: 1.2, y1: 0.5 }, graine, neige: { force: 0.4 },
    ombre(ctx, env) {
      ombreTige(ctx, env, talon, 0.03, { x: 0, y: 0.02 }, 0.45, 0.04);
      ombreTige(ctx, env, { x: 0, y: 0.02 }, 0.45, pointe, 0.85, 0.028);
      ombreTige(ctx, env, { x: 0, y: 0 }, 0, { x: 0.02, y: 0 }, 0.45, 0.04);
    },
  })];
}

// ───────────── Les prises ─────────────

export interface OptionsPoissons {
  /** 1 par défaut ; on en dessine 5 au plus sur l'herbe ou le jonc, 8 dans le panier. */
  nombre?: number;
  /** `herbe` : posés ; `jonc` : enfilés par les ouïes ; `panier`. Par défaut : seul sur l'herbe, à plusieurs sur un jonc. */
  pose?: 'herbe' | 'jonc' | 'panier';
}
/** La pêche du jour, posée près du pêcheur. Rien si le nombre est nul. Chaque poisson garde sa place quand un autre arrive. */
export function creerPoissons(graine: number, o: OptionsPoissons = {}): ObjetScene[] {
  const pose = o.pose ?? ((o.nombre ?? 1) > 1 ? 'jonc' : 'herbe');
  const n = Math.min(pose === 'panier' ? 8 : 5, Math.max(0, Math.ceil(o.nombre ?? 1)));
  if (!n) return [];
  const long = (i: number): number => 0.3 + 0.1 * hacher(graine, i, 1);
  const place = (i: number): { x: number; y: number; a: number } => {
    const h = hacher(graine, i, 2) - 0.5;
    if (pose === 'jonc') return { x: -0.24 + i * 0.12, y: 0.12 + 0.02 * h, a: -1.571 + h * 0.3 };
    const [x, y] = ([[0, 0], [0.05, 0.13], [-0.04, -0.13], [0.03, 0.25], [0.02, -0.25]] as const)[i]!;
    return { x, y, a: (i % 2 ? 3.14 : 0) + h * 0.5 };
  };
  return [objet('exterieurBas', (ctx, env) => {
    if (pose === 'panier') {
      ctx.save();
      panier(ctx, 0.27, graine, () => {
        for (let i = 0; i < n; i++) poissonPose(ctx, (hacher(graine, i, 3) - 0.5) * 0.1, [0, 0.08, -0.08, 0.04, -0.04, 0.12, -0.12, 0.02][i]!, 0.33, (i % 2 ? 3.14 : 0) + (hacher(graine, i, 4) - 0.5) * 0.7, graine + i * 7);
      });
      ctx.restore();
      return;
    }
    if (neigeDe(env.climat) < 0.6) brins(ctx, Array.from({ length: 26 }, (_, i) => ({ x: (hacher(graine, i, 5) - 0.5) * 0.7, y: (hacher(graine, i, 6) - 0.5) * 0.6, a: (hacher(graine, i, 7) - 0.5) * 2 })), verdure('#8fa548', env.climat), graine, 0.12);
    for (let i = 0; i < n; i++) {
      const p = place(i);
      poissonPose(ctx, p.x, p.y, long(i), p.a, graine + i * 7);
    }
    if (pose === 'jonc') {
      // Le jonc passe par les ouïes ; un nœud à chaque bout.
      const jonc = souple(v([-0.42, 0.03], [-0.2, 0.015], [0.1, 0.02], [0.4, -0.05]), 6);
      filet(ctx, jonc, PALETTE.encre, 0.034);
      filet(ctx, jonc, '#8fae58', 0.02);
      bout(ctx, -0.42, 0.03, 0.026, '#8fae58', graine);
      bout(ctx, 0.4, -0.05, 0.026, '#8fae58', graine);
    }
  }, {
    emprise: 0.75, graine, neige: { force: 0.45 },
    ombre(ctx, env) {
      if (pose === 'panier') return ombreVolume(ctx, ovale(0, 0, 0.26, 0.24, graine, 0, 0, 18), 0.24, env);
      for (let i = 0; i < n; i++) {
        const p = place(i);
        ombreVolume(ctx, ovale(p.x, p.y, long(i) * 0.42, long(i) * 0.09, graine, 0, p.a, 14), 0.06, env);
      }
    },
  })];
}

export interface OptionsGibier {
  espece?: EspeceGibier;
  /** 1 par défaut, 4 au plus. */
  nombre?: number;
}
/** Lapins ou lièvres pris, posés sur l'herbe. */
export function creerGibier(graine: number, o: OptionsGibier = {}): ObjetScene[] {
  const espece = o.espece ?? 'lapin';
  const l = LONGUEUR_GIBIER[espece];
  const n = Math.min(4, Math.max(0, Math.ceil(o.nombre ?? 1)));
  if (!n) return [];
  const place = (i: number): { x: number; y: number; a: number } => ({ x: (0.24 + (i % 2) * 0.09) * l, y: [-0.04, 0.32, -0.4, 0.68][i]! * l, a: (hacher(graine, i, 1) - 0.5) * 0.22 });
  return [objet('exterieurBas', (ctx, env) => {
    for (const i of [2, 0, 1, 3]) if (i < n) {
      const { x, y, a } = place(i);
      gibierPose(ctx, x, y, a, espece, graine + i * 5);
      poudrerGibier(ctx, x, y, a, espece, graine + i * 5, neigeDe(env.climat), env.nuit);
    }
  }, {
    emprise: 0.9, graine, neige: false,
    ombre(ctx, env) {
      for (let i = 0; i < n; i++) ombreVolume(ctx, ombreDuGibier(espece, place(i).x, place(i).y, place(i).a, graine), 0.1, env);
    },
  })];
}

// ───────────── Le trou dans la glace ─────────────

export interface OptionsTrouGlace {
  /** 1 = tout juste ouvert (défaut), 0 = repris par le gel : une cicatrice claire. */
  ouvert?: number;
  /** Une ligne courte tendue au-dessus. Absente : pas de ligne. */
  ligne?: EtatLigne;
  temps?: number;
}
/** Rayon du trou, bourrelet non compris (m). */
export const RAYON_TROU_GLACE = 0.32;
/** Trou de pêche taillé dans la glace, avec ses éclats rejetés autour. À poser sur une eau gelée. */
export function creerTrouDansLaGlace(graine: number, o: OptionsTrouGlace = {}): ObjetScene[] {
  const ouvert = borner(o.ouvert ?? 1);
  const t = o.temps ?? 0.4;
  const R = RAYON_TROU_GLACE;
  const bord = ovale(0, 0, R * 1.13, R * 1.06, graine, 0.07, 0, 26);
  const trou = ovale(0, 0, R, R * 0.93, graine, 0.08, 0, 26);
  const eclats = Array.from({ length: 16 }, (_, i) => {
    const a = i * 0.393 + hacher(graine, i, 1) * 0.5;
    const d = R * (1.35 + 0.55 * hacher(graine, i, 2));
    return { f: ovale(Math.cos(a) * d, Math.sin(a) * d, 0.035 + 0.05 * hacher(graine, i, 3), 0.028 + 0.03 * hacher(graine, i, 4), graine + i, 0.25, a, 6), i };
  });
  const res: ObjetScene[] = [{
    couche: 'sol',
    dessiner(ctx, env) {
      // Neige balayée : un rond de glace nue, plus bleu.
      remplir(ctx, ovale(0, 0, R * 1.9, R * 1.8, graine + 1, 0.07, 0, 30), alpha('#a9cede', 0.55));
      for (const { f, i } of eclats) {
        ombreContact(ctx, f, 0.03, 0.35, '#3a5a80');
        remplir(ctx, f, i % 3 ? '#e9f5fa' : '#bfdfee');
        contourEncre(ctx, f, { ep: 0.013, graine: i, couleur: alpha('#34506e', 0.85) });
      }
      // L'épaisseur de la glace, puis l'eau noire.
      remplir(ctx, bord, '#f4fbfd');
      contourEncre(ctx, bord, { ep: 0.02, graine, couleur: '#4a6a88' });
      remplir(ctx, trou, '#8fc4d8');
      const k = 0.86;
      const eau = trou.map((p) => ({ x: p.x * k + 0.008, y: p.y * k + 0.016 }));
      remplir(ctx, eau, melanger('#123748', '#0f2230', 0.5 * env.nuit));
      ombreInterne(ctx, eau, 0.1, 0.5);
      ctx.save();
      tracer(ctx, eau);
      ctx.clip();
      filet(ctx, souple(v([-0.17, -0.08], [-0.08, -0.13], [0.03, -0.14]), 5), alpha('#cfe9f2', 0.6), 0.02);
      if (ouvert < 1) {
        // Une peau de glace qui revient des bords.
        ctx.beginPath();
        for (const f of [eau.map((p) => ({ x: p.x * 1.1, y: p.y * 1.1 })), eau.map((p) => ({ x: p.x * ouvert * 0.98, y: p.y * ouvert * 0.98 }))]) f.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.fillStyle = alpha('#c3e0ec', 0.9);
        ctx.fill('evenodd');
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257 + hacher(graine, i, 5);
          filet(ctx, v([Math.cos(a) * R, Math.sin(a) * R], [Math.cos(a + 0.4) * R * Math.max(ouvert, 0.25), Math.sin(a + 0.4) * R * Math.max(ouvert, 0.25)]), alpha('#ffffff', 0.8), 0.012);
        }
      }
      ctx.restore();
      contourEncre(ctx, trou, { ep: 0.02, graine, couleur: '#2f5570' });
    },
  }];
  if (o.ligne && ouvert > 0.3) {
    const pointe = { x: 0.1, y: -0.05 };
    const dedans = (d: ObjetScene): ObjetScene => ({ ...d, dessiner(ctx, env) {
      // Les rides s'arrêtent à la glace.
      ctx.save();
      tracer(ctx, trou);
      ctx.clip();
      d.dessiner(ctx, env);
      ctx.restore();
    } });
    res.push(...creerFilDePeche(graine, { etat: o.ligne, de: pointe, vers: { x: 0.02, y: 0.09 }, temps: t }).map(dedans), objet('exterieurBas', (ctx) => {
      // Un bâton court en travers, calé par un bloc de glace.
      perche(ctx, v([-0.62, 0.02], [-0.1, -0.03], [pointe.x, pointe.y]), 0.036, '#a87c4c');
      const f = rectangleArrondi(-0.52, 0.02, 0.15, 0.2, 0.03);
      ombreContact(ctx, f, 0.05, 0.4, '#3a5a80');
      remplir(ctx, f, '#d3eaf3');
      filet(ctx, v([-0.57, -0.05], [-0.49, -0.055]), '#ffffff', 0.02);
      contourEncre(ctx, f, { ep: 0.018, graine, couleur: '#34506e' });
      filet(ctx, v([-0.5, -0.04], [-0.5, 0.07]), CORDE, 0.022);
    }, { emprise: 0.8, graine, neige: false, ombre(ctx, env) {
      ombreVolume(ctx, rectangle(-0.52, 0.02, 0.15, 0.2), 0.14, env);
      ombreTige(ctx, env, { x: -0.62, y: 0.02 }, 0.1, pointe, 0.26, 0.035);
    } }));
  }
  return res;
}

// ───────────── Vignettes ─────────────

export const VIGNETTES_PECHE = ['collet', 'ligne', 'poisson', 'lapin', 'lievre'] as const;
export type VignettePeche = (typeof VIGNETTES_PECHE)[number];
/** Pour un menu : dans un carré de 0,6 m de demi-côté, centré sur (0, 0), comme `vignetteCulture`. Sans ombre portée. */
export function vignettePeche(quoi: VignettePeche, graine = 5): ObjetScene[] {
  const carre = rectangleArrondi(0, 0, 1.08, 1.08, 0.2);
  return [{
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      const e = { ...env, climat: undefined };
      const poser = (objets: ObjetScene[], x: number, y: number, a: number, k: number): void => dansRepere(ctx, x, y, a, () => objets.forEach((q) => q.dessiner(ctx, e)), k);
      ombreContact(ctx, carre, 0.05, 0.4);
      ctx.save();
      tracer(ctx, carre);
      ctx.clip();
      remplir(ctx, carre, '#8fb85a');
      touffes(ctx, Array.from({ length: 22 }, (_, i) => ({ x: (hacher(graine, i, 1) - 0.5) * 1.1, y: (hacher(graine, i, 2) - 0.5) * 1.1 })), 0.09, graine, undefined, '#7fa84c');
      if (quoi === 'ligne') {
        nappeEau(ctx, e, { forme: souple(v([-0.1, -0.75], [0.04, -0.3], [-0.06, 0.1], [0.06, 0.75], [0.8, 0.75], [0.8, -0.75], [-0.1, -0.75]), 5), graine });
        poser(creerLigne(graine, { portee: 1.45 }), -0.17, 0.14, -0.35, 0.4);
      } else if (quoi === 'collet') poser(creerCollet(graine), -0.02, 0.1, 0, 1.05);
      else if (quoi === 'poisson') {
        poissonPose(ctx, 0.02, -0.15, 0.82, -0.2, 3);
        poissonPose(ctx, -0.02, 0.2, 0.82, -0.2, 6);
      } else dansRepere(ctx, 0.24, -0.06, -0.14, () => gibierPose(ctx, 0, 0, 0, quoi, graine), (quoi === 'lievre' ? 0.86 : 0.84) / LONGUEUR_GIBIER[quoi]);
      ctx.restore();
      contourEncre(ctx, carre, { ep: 0.03, graine });
    },
  }];
}
