import { type MatiereOutil, type P, type Pinceau, type Teinte, ENCRE, M, aplat, dans, piece, plaque, points, rond, teinte, tige, traits } from './pinceaux';
import type { Objet } from './roles';

/** Outils, charges et attributs, vus du dessus. */

/**
 * Où l'objet se tient sur la personne :
 *   epaule   manche sur l'épaule droite, fer derrière     droit    bâton tenu debout, à peine penché
 *   main     dans la main droite, devant                  gauche   dans la main gauche, devant
 *   bas      au bout du bras droit, le long du corps      bras     à deux mains contre la poitrine
 *   charge   posé sur l'épaule droite                     dos      sur le dos
 *   bandouliere en travers de l'épaule gauche, mains libres
 *   ceinture au côté gauche       hanche   au côté droit   joug, brouette, semence : à leur façon
 */
export type Place = 'epaule' | 'droit' | 'main' | 'gauche' | 'bas' | 'bras' | 'charge' | 'dos' | 'ceinture' | 'hanche' | 'bandouliere' | 'joug' | 'brouette' | 'semence';

export interface FicheObjet {
  place: Place;
  /** `k` : longueur vue du dessus (outils au travail ; négative = passé derrière). `g` : graine. `n` : nuit, 0 à 1. */
  dessin(b: Pinceau, k: number, g: number, n: number): void;
  /** Encombrement, pour l'ombre : [x0, y0, x1, y1, épaisseur, hauteur] dans le repère de l'objet. */
  ombre?: readonly [number, number, number, number, number, number];
}

const CHAUX = teinte('#f7f4ec', 0.7);
const CHANVRE = teinte('#dcb96a', 1.2);
const LAINE = teinte('#f2ead6', 0.8);
const HERBE_SOMBRE = teinte('#2f5a34');
const HERBE_PALE = teinte('#86b04a');
const SAUGE = teinte('#4f9088');
const FER_VIF = teinte('#b9c0cc', 1.3);
const FIL = 'rgba(42,26,22,0.6)';
const SANG = '#b23a33';
const CRETE = '#d8372c';
const BRAISE = teinte('#ff9a3c', 0.6);
const FLAMME = teinte('#ffd977', 0.4);
const BRIQUE = teinte('#bb5b3e');
const BRIQUE2 = teinte('#cf7450');
const RAISIN = teinte('#7a3f8a');
const CHARBON = teinte('#3a343c');
const MOUSSE_BIERE = teinte('#f6e7bd', 0.6);
const POISSON = teinte('#8fa9b8');
const PLUMES = teinte('#c9763a');
const PLUMES_N = teinte('#8f4326');
const CIRE = teinte('#f1dc9c', 0.7);
const PAIN = teinte('#c98a42');
const GOURDE = teinte('#d39a4a');
const ROTI = teinte('#b9682c');
const PELAGE = teinte('#a58358');
const ROBE_FAUVE = teinte('#b3622c');
const BRUN_PLUME = teinte('#9c8263');
const GRIS_PLUME = teinte('#a79a8a');
const VERT_PLUME = teinte('#2f7a55');
const SOUPE = teinte('#c98d3f');

const ligne = (b: Pinceau, x0: number, y0: number, x1: number, y1: number, w: number, t: Teinte): void => tige(b, [[x0, y0], [x1, y1]], w, t);

/** Un fer au bout d'un manche de longueur `l`. */
const outil = (l: number, w: number, bois: Teinte, fer: (b: Pinceau) => void) => (b: Pinceau, k: number): void => {
  ligne(b, -0.09 * Math.sign(k || 1), 0, l * k, 0, w, b.outil?.manche ?? bois);
  dans(b, l * k, 0, k < 0 ? Math.PI : 0, () => fer(b));
};
const lame = (b: Pinceau, pts: readonly P[], fil: readonly (readonly number[])[], t: Teinte = M.fer): void => {
  piece(b, pts, b.outil?.tete ?? t, 0.7);
  traits(b, fil, b.outil?.fil ?? 'rgba(240,244,250,0.85)', 0.017);
};

function osier(b: Pinceau, rx: number, ry: number, dedans: Teinte): void {
  piece(b, rond(0, 0, rx, ry), M.osier, 0.6);
  piece(b, rond(0, 0, rx * 0.76, ry * 0.76), dedans, 0.35, b.ep * 0.6);
  if (!b.net) return;
  const l: number[][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    l.push([Math.cos(a) * rx * 0.82, Math.sin(a) * ry * 0.82, Math.cos(a + 0.12) * rx * 0.98, Math.sin(a + 0.12) * ry * 0.98]);
  }
  traits(b, l, M.osier.t, 0.01);
}

/** Points épars mais fixes dans un rectangle de demi-côtés x et y. */
const semis = (nb: number, g: number, x: number, y: number): P[] =>
  Array.from({ length: nb }, (_, i) => [((i * 0.7549 + (g % 97) * 0.137) % 1) * x * 2 - x, ((i * 0.5698 + 0.21) % 1) * y * 2 - y] as const);

/** Hotte sur le dos : une caisse d'osier, vue par le dessus, pleine à ras bord. */
function hotte(b: Pinceau, contenu: Teinte, grain: () => void): void {
  piece(b, plaque(-0.02, 0, 0.27, 0.38), M.osier, 0.6);
  piece(b, plaque(-0.02, 0, 0.2, 0.31), contenu, 0.3, b.ep * 0.7);
  grain();
}
const HOTTE = [-0.02, -0.08, -0.02, 0.08, 0.3, 1.1] as const;

function pain(b: Pinceau, x: number, y: number, a: number, l: number): void {
  dans(b, x, y, a, () => {
    piece(b, rond(0, 0, l, l * 0.6), PAIN, 1, b.ep * 0.8);
    if (b.net) traits(b, [[-l * 0.45, -l * 0.28, -l * 0.2, l * 0.28], [0.02, -l * 0.3, l * 0.3, l * 0.28]], '#f3d9a0', 0.012);
  });
}
function seau(b: Pinceau, dedans: Teinte): void {
  piece(b, rond(0, 0, 0.115), M.manchePale, 0.5);
  piece(b, rond(0, 0, 0.083), dedans, 0.5, b.ep * 0.7);
  tige(b, [[0, -0.11], [-0.03, 0], [0, 0.11]], 0.016, M.ferNoir);
}
const brique = (b: Pinceau, x: number, y: number, a: number, t: Teinte): void => piece(b, plaque(x, y, 0.15, 0.1, a), t, 0.7, b.ep * 0.7);
const poisson = (b: Pinceau, x: number, y: number, a: number): void =>
  dans(b, x, y, a, () => {
    piece(b, [[0.13, 0], [0.05, 0.035], [-0.07, 0.015], [-0.13, 0.05], [-0.12, 0], [-0.13, -0.05], [-0.07, -0.015], [0.05, -0.035]], POISSON, 0.9, b.ep * 0.75);
    points(b, [[0.08, 0]], 0.01, ENCRE);
  });

/** Outre de peau cousue, pendue par sa lanière : ventrue quand elle est pleine, plate et plissée quand elle est vide. */
export function outre(b: Pinceau, plein: number): void {
  const w = 0.048 + 0.03 * plein;
  tige(b, [[0.13, -0.03], [0.03, -0.075], [-0.1, -0.04]], 0.013, M.cuirNoir, { ep: b.ep * 0.6 });
  piece(b, [[0.105, -0.018], [0.05, -w * 0.8], [-0.04, -w], [-0.11, -w * 0.7], [-0.135, 0], [-0.11, w * 0.7], [-0.04, w], [0.05, w * 0.8], [0.105, 0.018]], plein ? OUTRE : OUTRE_VIDE, plein ? 1 : 0.3);
  if (b.net) traits(b, plein ? [[-0.12, 0, -0.03, 0.006, 0.08, 0]] : [[-0.1, 0.015, -0.02, -0.02, 0.06, 0.004], [-0.06, 0.03, 0.02, 0.016]], M.cuirNoir.m, 0.01);
  tige(b, [[0.1, 0], [0.135, 0]], 0.03, M.manchePale, { ep: b.ep * 0.7 });
}
const OUTRE = teinte('#a86f42');
const OUTRE_VIDE = teinte('#8d6243');

export const OBJETS: Readonly<Record<Objet, FicheObjet>> = {
  hache: {
    place: 'epaule',
    ombre: [0, 0, 0.55, 0, 0.05, 1],
    dessin: outil(0.56, 0.032, M.manche, (b) => lame(b, [[-0.055, -0.045], [0.045, -0.045], [0.05, 0.03], [0.105, 0.16], [0, 0.195], [-0.105, 0.16], [-0.05, 0.03]], [[-0.085, 0.158, 0, 0.186, 0.085, 0.158]])),
  },
  pic: {
    place: 'epaule',
    ombre: [0, 0, 0.52, 0, 0.05, 1],
    dessin: outil(0.53, 0.034, M.manche, (b) => lame(b, [[0.045, 0], [0.03, 0.12], [-0.045, 0.24], [-0.05, 0.22], [-0.035, 0.1], [-0.045, 0], [-0.035, -0.1], [-0.05, -0.22], [-0.045, -0.24], [0.03, -0.12]], [[0.02, -0.1, 0.03, 0, 0.02, 0.1]])),
  },
  marteau: { place: 'bas', dessin: outil(0.26, 0.032, M.manchePale, (b) => lame(b, plaque(0, 0.01, 0.095, 0.195), [[-0.02, -0.06, -0.02, 0.08], [0.045, 0.085, -0.045, 0.085]])) },
  maillet: { place: 'bas', dessin: outil(0.24, 0.03, M.manche, (b) => piece(b, plaque(0, 0, 0.1, 0.17), M.manchePale, 0.7)) },
  beche: {
    place: 'epaule',
    ombre: [0, 0, 0.55, 0, 0.05, 1],
    dessin: outil(0.5, 0.032, M.manchePale, (b) => {
      piece(b, plaque(0.08, 0, 0.21, 0.17), b.outil?.tete ?? M.ferNoir, 0.7);
      traits(b, [[0.165, -0.06, 0.165, 0.06]], b.outil?.fil ?? '#dfe3ea', 0.02);
    }),
  },
  fourche: {
    place: 'epaule',
    ombre: [0, 0, 0.6, 0, 0.05, 1],
    dessin: outil(0.46, 0.03, M.manchePale, (b) => {
      for (const y of [-0.075, 0, 0.075]) tige(b, [[0, 0], [0.04, y * 1.25], [0.2, y]], 0.018, M.manchePale);
    }),
  },
  faux: {
    place: 'epaule',
    ombre: [0, 0, 0.6, 0, 0.05, 1],
    dessin: outil(0.6, 0.03, M.manchePale, (b) => lame(b, [[0.03, 0.03], [0.035, -0.14], [-0.03, -0.32], [-0.17, -0.47], [-0.19, -0.48], [-0.09, -0.32], [-0.045, -0.14], [-0.03, 0.02]], [[-0.02, -0.02, -0.03, -0.3, -0.16, -0.46]])),
  },
  scie: {
    place: 'charge',
    ombre: [-0.65, 0, 0.65, 0, 0.1, 1.2],
    dessin(b) {
      lame(b, [[0.6, -0.045], [0.6, 0.04], [0.2, 0.085], [-0.2, 0.085], [-0.6, 0.04], [-0.6, -0.045]], [[-0.55, -0.03, 0.55, -0.03]]);
      const l: number[][] = [];
      for (let i = 0; i < 17; i++) {
        const y = 0.055 + 0.02 * Math.sin((i / 16) * 3.14);
        l.push([-0.5 + i * 0.062, y, -0.48 + i * 0.062, y + 0.035]);
      }
      traits(b, l, ENCRE, 0.015);
      for (const x of [-0.63, 0.63]) ligne(b, x, -0.09, x, 0.09, 0.04, M.manche);
    },
  },
  houlette: {
    place: 'droit',
    ombre: [-0.1, 0, 0.45, 0, 0.04, 1],
    dessin(b) {
      ligne(b, -0.2, 0, 0.32, 0, 0.034, M.manchePale);
      tige(b, [[0.32, 0], [0.5, -0.02], [0.43, -0.15]], 0.03, M.manchePale);
      tige(b, [[0.43, -0.15], [0.36, -0.2], [0.33, -0.1]], 0.026, M.manchePale);
    },
  },
  lance: {
    place: 'droit',
    ombre: [-0.2, 0, 0.55, 0, 0.04, 1.2],
    dessin(b) {
      ligne(b, -0.36, 0, 0.4, 0, 0.034, M.manche);
      piece(b, [[0.56, 0], [0.49, 0.05], [0.4, 0.03], [0.38, 0], [0.4, -0.03], [0.49, -0.05]], M.fer, 0.6);
      piece(b, [[0.36, 0], [0.34, 0.05], [0.22, 0.12], [0.14, 0.08], [0.2, 0.03], [0.18, 0]], M.rougeGarde, 0.5, b.ep * 0.8);
    },
  },
  canne: {
    place: 'droit',
    dessin(b) {
      ligne(b, -0.03, 0, 0.2, 0.02, 0.032, M.manche);
      piece(b, rond(-0.03, 0, 0.036), M.manche);
    },
  },
  bourdon: {
    place: 'droit',
    ombre: [-0.2, 0, 0.4, 0, 0.04, 1],
    dessin(b) {
      ligne(b, -0.25, 0, 0.42, 0, 0.034, M.manche);
      piece(b, rond(0.43, 0, 0.045), M.manche);
      piece(b, rond(0.22, 0.06, 0.062, 0.05, 0.3), GOURDE);
      piece(b, rond(0.3, 0.065, 0.036), GOURDE);
    },
  },
  gaffe: {
    place: 'epaule',
    ombre: [0, 0, 0.75, 0, 0.05, 1],
    dessin(b, k) {
      ligne(b, -0.4, 0, 0.42 * k, 0, 0.036, M.manchePale);
      piece(b, [[0.38 * k, 0.03], [0.48 * k, 0.075], [0.66 * k, 0.075], [0.71 * k, 0], [0.66 * k, -0.075], [0.48 * k, -0.075], [0.38 * k, -0.03]], M.manchePale, 0.6);
      traits(b, [[0.45 * k, 0, 0.64 * k, 0]], M.manchePale.t, 0.012);
    },
  },
  canne_peche: {
    place: 'epaule',
    ombre: [0, 0, 0.6, 0, 0.03, 1.2],
    dessin(b) {
      ligne(b, -0.12, 0, 0.36, 0, 0.026, M.manchePale);
      ligne(b, 0.36, 0, 0.68, 0.02, 0.013, M.manchePale);
      traits(b, [[0.68, 0.02, 0.58, 0.2, 0.42, 0.12]], 'rgba(250,246,230,0.9)', 0.009);
      points(b, [[0.42, 0.12]], 0.022, CRETE);
    },
  },
  canne_verre: {
    place: 'main',
    dessin(b, _k, _g, n) {
      dans(b, 0, 0, -0.55, () => {
        ligne(b, -0.22, 0, 0.3, 0, 0.024, M.ferNoir);
        points(b, [[0.38, 0]], 0.13, `rgba(255,170,60,${0.28 + 0.2 * n})`);
        piece(b, rond(0.38, 0, 0.085, 0.07), BRAISE, 1);
        points(b, [[0.39, -0.01]], 0.03, '#fff0b8');
      });
    },
  },
  sac: {
    place: 'charge',
    ombre: [-0.2, 0, 0.12, 0, 0.26, 1.3],
    dessin(b) {
      piece(b, [[0.2, 0.02], [0.2, 0.1], [0.06, 0.15], [-0.16, 0.16], [-0.28, 0.1], [-0.3, 0], [-0.27, -0.09], [-0.14, -0.13], [0.06, -0.12], [0.19, -0.06]], M.jute, 1);
      piece(b, [[0.2, 0.02], [0.27, 0.07], [0.3, 0.02], [0.27, -0.03]], M.jute, 0.8, b.ep * 0.8);
      traits(b, [[0.2, -0.045, 0.21, 0.08]], '#7b5233', 0.02);
      if (b.net) traits(b, [[0.15, 0.05, 0, 0.09, -0.12, 0.08], [0.14, -0.04, -0.02, -0.07, -0.2, -0.05]], M.jute.t, 0.011);
    },
  },
  fagot: {
    place: 'charge',
    ombre: [-0.4, 0, 0.35, 0, 0.18, 1.3],
    dessin(b) {
      for (const [y, x, e, t] of [[-0.075, 0.02, 0.02, M.ecorce], [0.08, -0.03, -0.02, M.manche], [-0.03, -0.05, 0.03, M.manche], [0.035, 0.04, -0.01, M.ecorce], [0, 0, 0.01, M.manche]] as const) {
        ligne(b, -0.4 + x, y + e, 0.36 + x, y - e, 0.045, t);
        points(b, [[0.375 + x, y - e]], 0.017, M.aubier.c);
      }
      traits(b, [[-0.17, -0.11, -0.19, 0, -0.17, 0.11], [0.16, -0.11, 0.18, 0, 0.16, 0.11]], M.jute.c, 0.026);
    },
  },
  gerbe: {
    place: 'charge',
    ombre: [-0.45, 0, 0.35, 0, 0.26, 1.3],
    dessin(b) {
      piece(b, [[0.38, -0.02], [0.36, 0.1], [0.08, 0.075], [-0.12, 0.1], [-0.46, 0.2], [-0.52, 0.05], [-0.5, -0.1], [-0.44, -0.17], [-0.12, -0.09], [0.08, -0.07], [0.34, -0.11]], M.paille, 0.8);
      const l: number[][] = [];
      for (let i = -4; i <= 4; i++) l.push([0.33, i * 0.018, 0, i * 0.014, -0.44 + (i % 2) * 0.03, i * 0.032]);
      traits(b, l, M.paille.t, 0.009);
      traits(b, [[0, -0.08, 0.015, 0, 0, 0.08]], '#8a5a30', 0.034);
    },
  },
  planche: {
    place: 'charge',
    ombre: [-0.68, 0, 0.68, 0, 0.16, 1.3],
    dessin(b) {
      piece(b, plaque(0, 0.01, 1.36, 0.16), M.manchePale, 0.35);
      traits(b, [[-0.6, -0.02, 0, -0.045, 0.6, -0.02], [-0.62, 0.04, -0.1, 0.02, 0.3, 0.045], [0.4, 0.05, 0.62, 0.045]], M.manchePale.t, 0.01);
      points(b, [[0.22, 0.01], [-0.35, 0.02]], 0.016, M.manche.o);
    },
  },
  chevron: {
    place: 'charge',
    ombre: [-0.66, 0, 0.66, 0, 0.1, 1.3],
    dessin(b) {
      tige(b, [[-0.64, 0.01], [0.64, 0.01]], 0.095, M.aubier, { plat: true });
      traits(b, [[-0.55, 0, 0, -0.015, 0.55, 0], [-0.3, 0.035, 0.1, 0.025, 0.5, 0.035]], M.aubier.t, 0.01);
      for (const x of [-0.65, 0.65]) piece(b, plaque(x, 0.01, 0.03, 0.095), M.manche, 0.3, b.ep * 0.7);
      // Le tenon taillé au bout.
      traits(b, [[0.52, -0.03, 0.52, 0.05]], M.manche.o, 0.018);
    },
  },
  plat: {
    place: 'bras',
    ombre: [0.07, -0.06, 0.07, 0.06, 0.26, 0.9],
    dessin(b) {
      piece(b, rond(0.08, 0, 0.17, 0.225), M.fer, 0.5);
      piece(b, rond(0.08, 0, 0.13, 0.185), M.farine, 0.3, b.ep * 0.5);
      // Volaille rôtie, racines et herbes.
      piece(b, [[0.16, 0], [0.13, 0.07], [0.05, 0.095], [-0.01, 0.05], [-0.01, -0.05], [0.05, -0.095], [0.13, -0.07]], ROTI, 1, b.ep * 0.8);
      for (const q of [-1, 1]) piece(b, rond(0.06, q * 0.085, 0.045, 0.024, q * 0.5), ROTI, 0.9, b.ep * 0.6);
      for (const [x, y] of [[0.15, 0.12], [0.02, 0.145], [0.03, -0.14]] as const) piece(b, rond(x, y, 0.028), M.orange, 1, b.ep * 0.5);
      points(b, [[0.15, -0.12], [0.1, -0.15], [0.08, 0.15]], 0.02, M.verdure.c);
    },
  },
  tonneau: {
    place: 'bras',
    ombre: [0.05, 0, 0.05, 0, 0.36, 0.9],
    dessin(b) {
      piece(b, rond(0.07, 0, 0.185), M.manche, 0.8);
      piece(b, rond(0.07, 0, 0.135), M.manchePale, 0.4, b.ep * 0.7);
      traits(b, [[-0.01, -0.09, -0.01, 0.09], [0.045, -0.12, 0.045, 0.12], [0.1, -0.12, 0.1, 0.12], [0.15, -0.09, 0.15, 0.09]], M.manche.t, 0.01);
      points(b, [[0.07, 0.03]], 0.018, ENCRE);
      b.ctx.beginPath();
      b.ctx.arc(0.07, 0, 0.165, 0, 7);
      b.ctx.strokeStyle = M.ferNoir.c;
      b.ctx.lineWidth = 0.024;
      b.ctx.stroke();
    },
  },
  tuiles: {
    place: 'dos',
    ombre: [-0.02, -0.1, -0.02, 0.1, 0.3, 1],
    dessin(b) {
      piece(b, plaque(-0.03, 0, 0.32, 0.4), M.manche, 0.4);
      for (let i = 0; i < 6; i++) piece(b, plaque(-0.1 + (i % 2) * 0.14, -0.125 + (i >> 1) * 0.125, 0.15, 0.115, (i - 2) * 0.03), i % 3 ? BRIQUE : BRIQUE2, 0.7, b.ep * 0.75);
    },
  },
  peau: {
    place: 'charge',
    ombre: [-0.25, 0, 0.2, 0, 0.2, 1.3],
    dessin(b) {
      piece(b, [[0.27, -0.02], [0.24, 0.05], [0.3, 0.16], [0.2, 0.16], [0.1, 0.1], [-0.12, 0.12], [-0.28, 0.2], [-0.34, 0.14], [-0.25, 0.04], [-0.4, 0], [-0.25, -0.05], [-0.32, -0.15], [-0.22, -0.17], [-0.1, -0.1], [0.1, -0.09], [0.19, -0.14], [0.27, -0.11]], M.vache, 0.5);
      aplat(b, [[0.12, 0.02], [0.04, 0.08], [-0.05, 0.03], [0.02, -0.04]], '#7a4b30');
      aplat(b, [[-0.12, 0.05], [-0.2, 0.11], [-0.24, 0.02], [-0.15, -0.05]], '#7a4b30');
      aplat(b, [[0.18, -0.03], [0.13, -0.08], [0.08, -0.05]], '#7a4b30');
    },
  },
  baluchon: {
    place: 'epaule',
    ombre: [0.35, 0, 0.5, 0, 0.2, 1.1],
    dessin(b, k) {
      ligne(b, -0.12, 0, 0.58 * k, 0, 0.032, M.manche);
      dans(b, 0.46 * k, 0, 0, () => {
        piece(b, [[-0.03, -0.04], [-0.12, -0.14], [-0.03, -0.1]], M.rouge, 0.6, b.ep * 0.8);
        piece(b, [[0.03, -0.04], [0.13, -0.12], [0.05, -0.1]], M.rouge, 0.6, b.ep * 0.8);
        piece(b, rond(0, 0.03, 0.145, 0.13, 0.2), M.rouge, 1);
        points(b, [[-0.08, 0.01], [-0.02, 0.09], [0.05, 0.03], [0.09, 0.09], [-0.05, 0.12], [0.02, -0.03]], 0.017, '#fbeccb');
        traits(b, [[-0.02, -0.03, -0.06, 0.02], [0.02, -0.03, 0.07, 0]], M.rouge.t, 0.012);
        piece(b, rond(0, -0.05, 0.036), M.rouge, 0.8, b.ep * 0.8);
      });
    },
  },
  rouleaux: {
    place: 'bras',
    ombre: [0.05, -0.2, 0.05, 0.2, 0.2, 1],
    dessin(b) {
      const r = (x: number, y: number, a: number, t: Teinte): void => dans(b, x, y, a, () => {
        piece(b, plaque(0, 0, 0.11, 0.52), t, 0.9);
        traits(b, [[0.02, -0.21, 0.02, 0.2]], t.a, 0.012);
      });
      r(0, 0.01, 0.06, M.bleu);
      r(0.13, -0.02, -0.05, M.orange);
      r(0.065, 0, 0.02, M.pourpre);
    },
  },
  seau_vide: { place: 'bas', ombre: [0, 0.02, 0, 0.02, 0.22, 0.4], dessin: (b) => seau(b, M.ecorce) },
  pelle: {
    place: 'epaule',
    ombre: [0, 0, 0.6, 0, 0.06, 1],
    dessin(b, k) {
      const t = b.outil?.tete ?? M.fer;
      // Poignée en T, manche, puis le fer arrondi, creux et pointu.
      ligne(b, -0.13 * Math.sign(k || 1), -0.05, -0.13 * Math.sign(k || 1), 0.05, 0.03, b.outil?.manche ?? M.manche);
      ligne(b, -0.12 * Math.sign(k || 1), 0, 0.46 * k, 0, 0.034, b.outil?.manche ?? M.manchePale);
      dans(b, 0.46 * k, 0, k < 0 ? Math.PI : 0, () => {
        piece(b, [[0.23, 0], [0.17, 0.07], [0.09, 0.1], [-0.015, 0.1], [-0.03, 0], [-0.015, -0.1], [0.09, -0.1], [0.17, -0.07]], t, 0.8);
        traits(b, [[0, 0, 0.1, 0]], t.t, 0.022);
        traits(b, [[0.1, 0.082, 0.19, 0.05, 0.208, 0], [0.1, -0.082, 0.19, -0.05, 0.208, 0]], b.outil?.fil ?? 'rgba(240,244,250,0.85)', 0.017);
      });
    },
  },
  seau: { place: 'bas', ombre: [0, 0.02, 0, 0.02, 0.22, 0.4], dessin: (b) => seau(b, M.eau) },
  panier: {
    place: 'bras',
    ombre: [0.06, 0, 0.06, 0, 0.3, 0.9],
    dessin(b) {
      dans(b, 0.06, 0, 0, () => {
        osier(b, 0.17, 0.17, M.verdure);
        for (const [x, y, t] of [[-0.05, -0.05, M.orange], [0.05, -0.06, M.rouge], [0.02, 0.05, M.orange], [-0.07, 0.05, M.rouge], [0.08, 0.03, M.paille]] as const) piece(b, rond(x, y, 0.042), t, 1, b.ep * 0.7);
        tige(b, [[0, -0.17], [-0.02, 0], [0, 0.17]], 0.026, M.osier);
      });
    },
  },
  semence: {
    place: 'semence',
    dessin(b) {
      piece(b, [[0.12, -0.14], [0.13, 0.03], [0.03, 0.12], [-0.09, 0.07], [-0.11, -0.07], [-0.02, -0.16]], M.lin, 0.8);
      piece(b, rond(0.02, -0.02, 0.08, 0.085), M.paille, 0.5, b.ep * 0.7);
      if (b.net) points(b, semis(12, 3, 0.05, 0.05).map(([x, y]) => [x + 0.02, y - 0.02]), 0.008, M.paille.o);
    },
  },
  poule: {
    place: 'bras',
    ombre: [0.05, 0, 0.05, 0, 0.24, 0.9],
    dessin(b) {
      dans(b, 0.06, 0, -1.15, () => {
        piece(b, [[-0.16, 0], [-0.27, 0.075], [-0.29, 0], [-0.27, -0.075]], PLUMES_N, 0.6);
        piece(b, [[0.14, 0], [0.09, 0.09], [-0.05, 0.12], [-0.17, 0.06], [-0.2, 0], [-0.17, -0.06], [-0.05, -0.12], [0.09, -0.09]], PLUMES, 1);
        for (const s of [-1, 1]) piece(b, [[0.06, s * 0.06], [0, s * 0.115], [-0.14, s * 0.08], [-0.08, s * 0.045]], PLUMES_N, 0.6, b.ep * 0.6);
        piece(b, [[0.27, 0], [0.22, 0.02], [0.22, -0.02]], M.or, 0, b.ep * 0.7);
        piece(b, rond(0.18, 0, 0.052), PLUMES, 0.8);
        traits(b, [[0.13, 0, 0.215, 0]], CRETE, 0.03);
      });
    },
  },
  enfumoir: {
    place: 'main',
    dessin(b, _k, g) {
      piece(b, rond(0.05, 0, 0.075), M.cuivre, 0.9);
      piece(b, [[0.1, -0.02], [0.2, -0.015], [0.2, 0.015], [0.1, 0.02]], M.cuivre, 0.6);
      points(b, [[0.27, 0.015]], 0.045, 'rgba(236,236,240,0.75)');
      points(b, [[0.35, -0.04 + (g % 5) * 0.004]], 0.065, 'rgba(232,232,238,0.5)');
      points(b, [[0.41, 0.015]], 0.07, 'rgba(230,230,238,0.3)');
    },
  },
  joug: {
    place: 'joug',
    ombre: [0, -0.5, 0, 0.5, 0.1, 1.2],
    dessin(b) {
      for (const s of [-1, 1]) dans(b, 0.05, s * 0.52, 0, () => seau(b, M.farine));
      tige(b, [[0.05, -0.52], [-0.09, 0], [0.05, 0.52]], 0.062, M.manchePale);
    },
  },
  pierre: {
    place: 'bras',
    ombre: [0.05, 0, 0.05, 0, 0.3, 0.9],
    dessin(b) {
      piece(b, plaque(0.06, 0, 0.25, 0.33, 0.06), M.pierre, 0.55);
      traits(b, [[-0.02, -0.12, 0.02, -0.05], [0.1, 0.05, 0.13, 0.12], [0.02, 0.05, 0.05, 0.02], [0.1, -0.11, 0.12, -0.05]], M.pierre.t, 0.012);
      dans(b, 0.05, -0.02, 0.6, () => {
        ligne(b, -0.02, 0, 0.1, 0, 0.026, M.fer);
        ligne(b, -0.09, 0, -0.02, 0, 0.034, M.manchePale);
      });
    },
  },
  auge: {
    place: 'bras',
    ombre: [0.05, 0, 0.05, 0, 0.32, 0.9],
    dessin(b) {
      piece(b, plaque(0.06, 0, 0.27, 0.4), M.manche, 0.5);
      piece(b, plaque(0.06, 0, 0.2, 0.33), M.mortier, 0.4, b.ep * 0.7);
      dans(b, 0.07, 0.05, -0.7, () => {
        piece(b, [[0.14, 0], [0.04, 0.055], [0, 0], [0.04, -0.055]], M.fer, 0.6, b.ep * 0.8);
        ligne(b, -0.09, 0, 0, 0, 0.034, M.manche);
      });
    },
  },
  brouette: {
    place: 'brouette',
    ombre: [0.1, 0, 0.45, 0, 0.36, 0.4],
    dessin(b) {
      for (const s of [-1, 1]) ligne(b, -0.1, s * 0.2, 0.5, s * 0.09, 0.036, M.manche);
      piece(b, plaque(0.55, 0, 0.18, 0.05), M.ferNoir, 0.6);
      piece(b, [[0.52, -0.11], [0.52, 0.11], [0.3, 0.2], [0.08, 0.2], [0.08, -0.2], [0.3, -0.2]], M.manchePale, 0.4);
      piece(b, [[0.47, -0.09], [0.47, 0.09], [0.3, 0.15], [0.12, 0.15], [0.12, -0.15], [0.3, -0.15]], M.manche, 0.3, 0);
      for (const [x, y, a] of [[0.2, -0.08, 0.1], [0.2, 0.08, -0.1], [0.36, -0.05, 1.4], [0.33, 0.07, 0.3], [0.26, 0, 0.7]] as const) brique(b, x, y, a, BRIQUE);
    },
  },
  pince: {
    place: 'gauche',
    dessin(b) {
      dans(b, 0, 0, 0.25, () => {
        ligne(b, -0.08, -0.02, 0.17, 0.015, 0.02, M.ferNoir);
        ligne(b, -0.08, 0.02, 0.17, -0.015, 0.02, M.ferNoir);
        points(b, [[0.24, 0]], 0.09, 'rgba(255,140,40,0.35)');
        piece(b, plaque(0.24, 0, 0.17, 0.065), BRAISE, 0.7);
      });
    },
  },
  pot: {
    place: 'bras',
    ombre: [0.06, 0, 0.06, 0, 0.26, 0.9],
    dessin(b) {
      piece(b, rond(0.08, 0, 0.155), M.argile, 1);
      for (const s of [-1, 1]) tige(b, [[0.05, s * 0.13], [0.08, s * 0.21], [0.13, s * 0.13]], 0.026, M.argile);
      piece(b, rond(0.08, 0, 0.09), M.argile, 0.5, b.ep * 0.8);
      points(b, [[0.08, 0]], 0.064, '#4a2420');
      if (b.net) points(b, [[0.2, 0.03], [0.17, 0.08], [0.11, 0.12], [0.2, -0.03], [0.17, -0.08], [0.11, -0.12]], 0.011, M.lin.c);
    },
  },
  ciseaux: {
    place: 'main',
    dessin(b) {
      piece(b, plaque(0.0, -0.3, 0.17, 0.3, 0.1), M.pourpre, 0.5);
      for (const s of [-1, 1]) {
        piece(b, [[0.06, s * 0.012], [0.25, s * 0.06], [0.27, s * 0.035], [0.08, s * -0.02]], M.fer, 0.5, b.ep * 0.9);
        b.ctx.beginPath();
        b.ctx.arc(0, s * 0.045, 0.033, 0, 7);
        b.ctx.strokeStyle = ENCRE;
        b.ctx.lineWidth = 0.034;
        b.ctx.stroke();
        b.ctx.strokeStyle = M.fer.m;
        b.ctx.lineWidth = 0.016;
        b.ctx.stroke();
      }
    },
  },
  coupe: {
    place: 'bras',
    dessin(b) {
      piece(b, plaque(0.06, 0, 0.24, 0.28, 0.06), M.pourpre, 0.9);
      points(b, [[0.16, 0.125], [0.17, -0.105], [-0.05, 0.11], [-0.04, -0.12]], 0.02, M.or.c);
      piece(b, rond(0.06, 0, 0.09), M.or, 0.9);
      piece(b, rond(0.06, 0, 0.055), M.or, 0.2, b.ep * 0.5);
      points(b, [[0.06, 0]], 0.036, '#8a4b18');
      points(b, [[0.13, 0.02], [0.03, 0.065], [0.03, -0.065]], 0.014, CRETE);
    },
  },
  chandelles: {
    place: 'bras',
    ombre: [0.06, -0.2, 0.06, 0.2, 0.14, 0.9],
    dessin(b) {
      ligne(b, 0.05, -0.32, 0.05, 0.32, 0.034, M.manche);
      for (let i = 0; i < 6; i++) {
        const y = -0.265 + i * 0.106;
        ligne(b, 0.09, y, 0.2, y, 0.044, CIRE);
        ligne(b, 0.01, y, -0.05, y, 0.044, CIRE);
      }
    },
  },
  pains: {
    place: 'bras',
    ombre: [0.08, -0.12, 0.08, 0.12, 0.26, 0.9],
    dessin(b) {
      piece(b, plaque(0.08, 0, 0.29, 0.52), M.manchePale, 0.35);
      piece(b, plaque(0.08, 0, 0.23, 0.46), M.lin, 0.2, 0);
      for (const [x, y, a] of [[0.03, -0.15, 0.3], [0.14, -0.13, 0.2], [0.04, 0, -0.2], [0.14, 0.02, 0.4], [0.03, 0.15, 0.1], [0.14, 0.16, -0.3]] as const) pain(b, x, y, a, 0.072);
    },
  },
  couperet: {
    place: 'main',
    dessin(b) {
      ligne(b, -0.05, 0, 0.07, 0, 0.034, M.manche);
      lame(b, plaque(0.17, -0.035, 0.19, 0.13), [[0.09, -0.09, 0.25, -0.09]]);
      points(b, [[0.2, -0.07], [0.15, -0.085]], 0.012, SANG);
      dans(b, 0.02, -0.4, 0.4, () => {
        ligne(b, 0.08, 0, 0.2, 0, 0.03, M.farine);
        piece(b, [[0.12, 0], [0.06, 0.075], [-0.07, 0.085], [-0.12, 0], [-0.07, -0.085], [0.06, -0.075]], M.viande, 1);
        piece(b, rond(-0.07, 0, 0.035, 0.05), M.farine, 0.3, 0);
      });
    },
  },
  chopes: {
    place: 'bras',
    ombre: [0.08, 0, 0.08, 0, 0.34, 0.9],
    dessin(b) {
      piece(b, rond(0.08, 0, 0.2), M.manchePale, 0.35);
      piece(b, rond(0.08, 0, 0.165), M.manche, 0.2, 0);
      for (const [x, y] of [[0, 0], [0.09, 0.1], [0.09, -0.1], [0.18, 0]] as const) {
        piece(b, rond(x, y, 0.05), M.aubier, 0.4, b.ep * 0.8);
        piece(b, rond(x, y, 0.036), MOUSSE_BIERE, 0.8, 0);
      }
    },
  },
  marmite: {
    place: 'bras',
    ombre: [0.08, 0, 0.08, 0, 0.3, 0.9],
    dessin(b) {
      for (const s of [-1, 1]) tige(b, [[0.03, s * 0.15], [0.08, s * 0.22], [0.13, s * 0.15]], 0.026, M.ferNoir);
      piece(b, rond(0.08, 0, 0.17), M.ferNoir, 0.8);
      piece(b, rond(0.08, 0, 0.125), SOUPE, 0.3, b.ep * 0.6);
      points(b, [[0.04, -0.05], [0.12, -0.05]], 0.02, M.orange.m);
      points(b, [[0.13, 0.03], [0.05, 0.06]], 0.02, M.verdure.m);
      ligne(b, 0.09, 0.01, -0.02, 0.18, 0.026, M.manchePale);
      points(b, [[0.2, -0.05]], 0.05, 'rgba(255,255,255,0.35)');
      points(b, [[0.26, 0.02]], 0.06, 'rgba(255,255,255,0.22)');
    },
  },
  poissons: {
    place: 'gauche',
    dessin(b) {
      // Trois poissons enfilés par les ouïes sur un jonc.
      tige(b, [[-0.03, 0.03], [0.05, -0.16], [0.17, -0.13]], 0.018, M.verdure, { ep: b.ep * 0.7 });
      poisson(b, 0.05, -0.02, -2.2);
      poisson(b, 0.11, -0.06, -2.5);
      poisson(b, 0.17, -0.06, -2.85);
      piece(b, rond(0, 0, 0.02), M.verdure, 0.6, b.ep * 0.6);
    },
  },
  lapin: {
    place: 'gauche',
    ombre: [0.02, 0, 0.18, -0.03, 0.12, 0.6],
    dessin(b) {
      // Tenu par les pattes de derrière, la tête en bas.
      dans(b, 0, 0, -0.35, () => {
        for (const q of [-1, 1]) tige(b, [[-0.02, q * 0.012], [0.07, q * 0.045]], 0.026, PELAGE, { ep: b.ep * 0.8 });
        piece(b, [[0.24, 0], [0.19, 0.055], [0.1, 0.075], [0.03, 0.04], [0.02, 0], [0.03, -0.04], [0.1, -0.075], [0.19, -0.055]], PELAGE, 1);
        piece(b, rond(0.045, 0, 0.028), M.farine, 0.8, b.ep * 0.6);
        for (const q of [-1, 1]) piece(b, [[0.3, q * 0.02], [0.37, q * 0.055], [0.41, q * 0.07], [0.37, q * 0.025], [0.31, q * 0.005]], PELAGE, 0.5, b.ep * 0.8);
        piece(b, rond(0.275, 0, 0.048, 0.04), PELAGE, 0.9);
        for (const q of [-1, 1]) tige(b, [[0.18, q * 0.05], [0.23, q * 0.085]], 0.02, PELAGE, { ep: b.ep * 0.7 });
      });
    },
  },
  // Perdrix, canards ou faisans, liés par les pattes et portés à bout de bras.
  oiseaux: {
    place: 'gauche',
    ombre: [0.02, 0, 0.18, 0, 0.13, 0.6],
    dessin(b) {
      tige(b, [[-0.02, 0], [0.06, 0]], 0.014, M.jute, { ep: b.ep * 0.6 });
      for (const [a, corps, cou] of [[-0.55, BRUN_PLUME, BRUN_PLUME], [0.12, GRIS_PLUME, VERT_PLUME]] as const) dans(b, 0.05, 0, a, () => {
        piece(b, [[0.02, 0], [0.07, 0.045], [0.16, 0.06], [0.24, 0.035], [0.27, 0], [0.24, -0.035], [0.16, -0.06], [0.07, -0.045]], corps, 1, b.ep * 0.8);
        piece(b, [[0.06, 0.03], [0.13, 0.095], [0.22, 0.075], [0.17, 0.02]], corps, 0.4, b.ep * 0.7);
        tige(b, [[0.25, 0], [0.31, 0.01]], 0.03, cou, { ep: b.ep * 0.7 });
        piece(b, rond(0.34, 0.012, 0.027), cou, 0.8, b.ep * 0.7);
        tige(b, [[0.36, 0.014], [0.385, 0.016]], 0.01, M.or, { ep: b.ep * 0.4 });
      });
    },
  },
  // Sur les épaules, pattes liées devant : la tête pend d'un côté.
  chevreuil: {
    place: 'epaule',
    ombre: [0, -0.3, 0, 0.3, 0.17, 1.2],
    dessin(b) {
      dans(b, -0.05, 0, 0, () => {
        for (const y of [-1, 1]) for (const d of [0, 0.045]) tige(b, [[0.02, y * (0.19 + d)], [0.13, y * (0.17 + d)], [0.2, y * (0.12 + d * 0.5)]], 0.026, ROBE_FAUVE, { ep: b.ep * 0.8 });
        piece(b, [[0.03, -0.27], [0.085, -0.12], [0.085, 0.12], [0.03, 0.28], [-0.06, 0.29], [-0.1, 0.12], [-0.1, -0.12], [-0.06, -0.27]], ROBE_FAUVE, 1);
        traits(b, [[-0.02, -0.2, -0.035, 0, -0.02, 0.2]], ROBE_FAUVE.t, 0.02);
        piece(b, rond(-0.015, 0.29, 0.05, 0.04), M.farine, 0.5, b.ep * 0.7);
        tige(b, [[-0.01, -0.25], [0.02, -0.35]], 0.07, ROBE_FAUVE, { ep: b.ep * 0.8 });
        dans(b, 0.035, -0.4, -1.1, () => {
          for (const q of [-1, 1]) piece(b, [[-0.03, q * 0.03], [-0.08, q * 0.075], [-0.045, q * 0.05]], ROBE_FAUVE, 0.4, b.ep * 0.7);
          piece(b, [[-0.045, 0], [-0.02, 0.04], [0.04, 0.03], [0.085, 0.01], [0.085, -0.01], [0.04, -0.03], [-0.02, -0.04]], ROBE_FAUVE, 0.9, b.ep * 0.8);
          points(b, [[0.085, 0]], 0.014, ENCRE);
        });
      });
    },
  },
  bourriche: {
    place: 'gauche',
    dessin(b) {
      dans(b, 0.02, -0.02, 0, () => {
        osier(b, 0.14, 0.14, M.noir);
        poisson(b, -0.03, -0.03, 0.5);
        poisson(b, 0.02, 0.05, 0.2);
        poisson(b, 0.04, -0.03, 0.9);
      });
    },
  },
  bourse: {
    place: 'ceinture',
    dessin(b) {
      piece(b, rond(0.03, -0.02, 0.07, 0.06), M.cuir, 1);
      piece(b, rond(0.05, -0.02, 0.026), M.or, 0.7, b.ep * 0.6);
    },
  },
  outre: { place: 'hanche', dessin: (b) => outre(b, 1) },
  outre_vide: { place: 'hanche', dessin: (b) => outre(b, 0) },
  // ───────────── Métiers du chapitre 4 : un seul signe chacun, assez gros pour se lire de loin. ─────────────
  poelon: {
    place: 'main',
    dessin(b) {
      ligne(b, -0.06, 0, 0.1, 0, 0.034, M.manche);
      piece(b, rond(0.2, 0, 0.125), M.ferNoir, 0.7);
      piece(b, rond(0.2, 0, 0.09), SOUPE, 0.4, b.ep * 0.6);
      points(b, [[0.23, 0.03], [0.17, -0.03], [0.2, 0.05]], 0.022, M.orange.c);
      points(b, [[0.24, -0.03], [0.16, 0.025]], 0.017, M.verdure.c);
    },
  },
  pelle_chaux: {
    place: 'epaule',
    ombre: [0, 0, 0.6, 0, 0.08, 1],
    dessin(b, k) {
      ligne(b, -0.12 * Math.sign(k || 1), 0, 0.4 * k, 0, 0.034, M.manche);
      dans(b, 0.4 * k, 0, k < 0 ? Math.PI : 0, () => {
        piece(b, plaque(0.11, 0, 0.27, 0.25), M.ferNoir, 0.6);
        piece(b, [[0.22, -0.02], [0.18, 0.09], [0.08, 0.1], [0, 0.05], [0, -0.06], [0.08, -0.1], [0.18, -0.08]], CHAUX, 1, b.ep * 0.6);
      });
    },
  },
  corde_epaule: {
    place: 'bandouliere',
    ombre: [0, -0.02, 0, 0.1, 0.12, 1.2],
    dessin(b) {
      // Une glène passée en travers : trois tours, liés devant.
      for (const [r, y] of [[0.185, 0.02], [0.15, 0.035]] as const) {
        const o = rond(-0.01, y + 0.02, r * 0.94, r * 1.12, 0, 12);
        tige(b, [...o, o[0]!, o[1]!], 0.044, CHANVRE, { ep: b.ep * 0.8 });
      }
      if (b.net) traits(b, [[0.13, -0.08, 0.17, -0.05], [0.16, 0, 0.18, 0.04], [-0.15, -0.1, -0.18, -0.06], [-0.19, 0, -0.18, 0.05], [0.02, -0.15, -0.03, -0.14]], CHANVRE.t, 0.013);
      piece(b, plaque(0.12, -0.08, 0.07, 0.085, 0.6), M.cuirNoir, 0.4, b.ep * 0.6);
    },
  },
  fouet: {
    place: 'main',
    dessin(b) {
      dans(b, 0, 0, -0.35, () => {
        // La lanière part en boucle devant lui, claire sous son cerne.
        tige(b, [[0.24, 0], [0.35, -0.05], [0.4, -0.18], [0.3, -0.27], [0.18, -0.22], [0.2, -0.12], [0.3, -0.12]], 0.02, M.cuir, { ep: b.ep * 0.8 });
        ligne(b, -0.13, 0, 0.25, 0, 0.038, M.manchePale);
        ligne(b, -0.13, 0, -0.03, 0, 0.05, M.rouge);
      });
    },
  },
  rateau_sel: {
    place: 'epaule',
    ombre: [0, 0, 0.6, 0, 0.06, 1],
    dessin(b, k) {
      ligne(b, -0.12 * Math.sign(k || 1), 0, 0.54 * k, 0, 0.032, M.manchePale);
      // Pas de dents : une large planche, blanchie par le sel.
      dans(b, 0.55 * k, 0, 0, () => {
        piece(b, plaque(0, 0, 0.09, 0.42), M.aubier, 0.5);
        piece(b, plaque(0.02, 0, 0.045, 0.38), CHAUX, 0.4, b.ep * 0.4);
      });
    },
  },
  sac_sel: {
    place: 'bandouliere',
    ombre: [-0.1, 0, -0.1, 0, 0.2, 1.1],
    dessin(b) {
      piece(b, [[0.12, 0.02], [0.08, 0.1], [-0.06, 0.12], [-0.19, 0.08], [-0.21, -0.03], [-0.13, -0.11], [0.03, -0.11], [0.11, -0.05]], CHAUX, 1);
      piece(b, [[0.11, 0.02], [0.18, 0.055], [0.2, 0], [0.17, -0.04]], CHAUX, 0.8, b.ep * 0.8);
      traits(b, [[0.115, -0.035, 0.125, 0.055]], '#3f6f94', 0.026);
    },
  },
  echeveau: {
    place: 'hanche',
    ombre: [0, 0, 0, 0, 0.2, 0.7],
    dessin(b) {
      const o = rond(-0.01, 0.03, 0.13, 0.1, 0.1, 12);
      tige(b, [...o, o[0]!, o[1]!], 0.062, CHANVRE);
      if (b.net) for (const q of [0.62, 1.12]) traits(b, [rond(-0.01, 0.03, 0.12 * q + 0.02, 0.09 * q + 0.015, 0.1, 10).flatMap(([x, y]) => [x, y])], CHANVRE.t, 0.009);
      piece(b, plaque(0.11, 0.02, 0.06, 0.09, 0.2), M.rayure, 0.5, b.ep * 0.6);
      tige(b, [[-0.13, 0.05], [-0.22, 0.07], [-0.26, 0.03]], 0.026, CHANVRE, { ep: b.ep * 0.7 });
    },
  },
  quenouille: {
    place: 'gauche',
    ombre: [0.1, 0, 0.32, -0.06, 0.12, 1.2],
    dessin(b) {
      dans(b, 0, 0, -0.35, () => {
        ligne(b, -0.13, 0, 0.44, 0, 0.026, M.manche);
        piece(b, [[0.44, 0], [0.38, 0.07], [0.26, 0.1], [0.14, 0.06], [0.11, 0], [0.14, -0.06], [0.26, -0.1], [0.38, -0.07]], LAINE, 1);
        traits(b, [[0.16, -0.05, 0.22, 0.085], [0.27, -0.09, 0.33, 0.08]], '#b0503a', 0.022);
      });
    },
  },
  fuseau: {
    place: 'main',
    dessin(b) {
      traits(b, [[0.06, 0, 0.12, -0.2, 0.16, -0.38]], ENCRE, 0.02);
      traits(b, [[0.06, 0, 0.12, -0.2, 0.16, -0.38]], LAINE.c, 0.011);
      ligne(b, -0.04, 0, 0.15, 0, 0.018, M.manche);
      piece(b, rond(0.07, 0, 0.06, 0.042), LAINE, 0.9, b.ep * 0.8);
      piece(b, rond(0.13, 0, 0.02, 0.045), M.cuir, 0.6, b.ep * 0.6);
    },
  },
  herbes: {
    place: 'gauche',
    ombre: [0.05, 0, 0.05, 0, 0.3, 0.7],
    dessin(b) {
      dans(b, 0.05, -0.02, 0, () => {
        osier(b, 0.145, 0.17, HERBE_SOMBRE);
        for (const [x, y, a] of [[0.06, -0.09, -0.5], [0.1, 0.02, 0.1], [0.05, 0.1, 0.7], [-0.06, -0.06, 2.6], [-0.07, 0.07, 3.6]] as const) piece(b, rond(x, y, 0.075, 0.032, a), HERBE_PALE, 0.8, b.ep * 0.7);
        points(b, [[0.03, -0.03], [-0.02, 0.05], [0.09, 0.07]], 0.024, '#a878d8');
        points(b, [[-0.02, -0.09], [0.07, -0.02]], 0.021, '#f4dc6a');
      });
    },
  },
  serpette: {
    place: 'main',
    dessin(b) {
      ligne(b, -0.05, 0, 0.07, 0, 0.036, M.manche);
      piece(b, [[0.06, 0.02], [0.17, 0.035], [0.25, -0.02], [0.24, -0.11], [0.19, -0.13], [0.2, -0.05], [0.15, -0.01], [0.06, -0.02]], M.fer, 0.8);
    },
  },
  registre: {
    place: 'gauche',
    ombre: [-0.08, 0.02, 0.06, 0.02, 0.2, 0.9],
    dessin(b) {
      // Tenu sous le bras : le plat, le dos, les fermoirs, la tranche claire.
      dans(b, -0.06, 0.01, 0.12, () => {
        piece(b, plaque(0, -0.015, 0.3, 0.19), M.papier, 0.3);
        piece(b, plaque(0, 0.012, 0.31, 0.17), M.rougeGarde, 0.5);
        traits(b, [[-0.08, -0.06, -0.08, 0.085], [0.08, -0.06, 0.08, 0.085]], M.or.m, 0.024);
        piece(b, plaque(0, 0.012, 0.07, 0.06, 0.785), M.or, 0.7, b.ep * 0.5);
      });
    },
  },
  cles: {
    place: 'hanche',
    dessin(b) {
      const o = rond(-0.01, 0.02, 0.055, 0.055, 0, 10);
      for (const [x, y, a] of [[-0.05, 0.06, 2.3], [0, 0.075, 1.5], [0.05, 0.06, 0.75]] as const) dans(b, x, y, a, () => {
        tige(b, [[0, 0], [0.12, 0]], 0.024, M.or, { ep: b.ep * 0.8 });
        tige(b, [[0.1, 0], [0.1, 0.035]], 0.022, M.or, { ep: b.ep * 0.7 });
      });
      tige(b, [...o, o[0]!, o[1]!], 0.02, M.or, { ep: b.ep * 0.8 });
    },
  },
  moule_briques: {
    place: 'bras',
    ombre: [0.08, -0.06, 0.08, 0.06, 0.3, 0.9],
    dessin(b) {
      piece(b, plaque(0.08, 0, 0.27, 0.48), M.manchePale, 0.5);
      for (const y of [-0.145, 0, 0.145]) piece(b, plaque(0.08, y, 0.19, 0.115), y ? BRIQUE : BRIQUE2, 0.5, b.ep * 0.8);
      for (const y of [-0.27, 0.27]) ligne(b, 0.08, y * 0.86, 0.08, y, 0.04, M.manche);
    },
  },
  brouette_terre: {
    place: 'brouette',
    ombre: [0.1, 0, 0.45, 0, 0.36, 0.4],
    dessin: (b) => dans(b, -0.02, 0, 0, () => {
      for (const s of [-1, 1]) ligne(b, -0.1, s * 0.2, 0.5, s * 0.09, 0.036, M.manche);
      piece(b, plaque(0.55, 0, 0.18, 0.05), M.ferNoir, 0.6);
      piece(b, [[0.52, -0.11], [0.52, 0.11], [0.3, 0.2], [0.08, 0.2], [0.08, -0.2], [0.3, -0.2]], M.manche, 0.4);
      piece(b, [[0.49, 0], [0.44, 0.1], [0.28, 0.16], [0.12, 0.15], [0.09, 0], [0.13, -0.16], [0.29, -0.15], [0.45, -0.09]], M.terre, 1);
      points(b, [[0.2, 0.08], [0.33, 0.07], [0.4, -0.03], [0.17, -0.06]], 0.022, M.terre.a);
      // La pelle large, jetée en travers du tas.
      dans(b, 0.17, 0.19, -0.95, () => {
        ligne(b, -0.06, 0, 0.26, 0, 0.03, M.manchePale);
        piece(b, [[0.45, 0], [0.4, 0.075], [0.25, 0.085], [0.24, -0.085], [0.4, -0.075]], M.fer, 0.8);
      });
    }),
  },
  fer_cheval: {
    // À gauche : le marteau pend à droite.
    place: 'ceinture',
    dessin(b) {
      dans(b, 0, -0.045, 0.25, () => {
        piece(b, [[-0.1, -0.12], [0.02, -0.135], [0.11, -0.085], [0.135, 0], [0.11, 0.085], [0.02, 0.135], [-0.1, 0.12], [-0.1, 0.06], [0, 0.07], [0.055, 0.04], [0.065, 0], [0.055, -0.04], [0, -0.07], [-0.1, -0.06]], FER_VIF, 0.8);
        points(b, [[-0.03, -0.098], [0.06, -0.078], [0.098, 0], [0.06, 0.078], [-0.03, 0.098]], 0.012, ENCRE);
      });
    },
  },
  roue: {
    place: 'bras',
    ombre: [0.1, 0, 0.1, 0, 0.42, 0.9],
    dessin(b) {
      dans(b, 0.1, 0, 0.2, () => {
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 4;
          ligne(b, -0.17 * Math.cos(a), -0.17 * Math.sin(a), 0.17 * Math.cos(a), 0.17 * Math.sin(a), 0.03, M.manchePale);
        }
        const o = rond(0, 0, 0.185, 0.185, 0, 14);
        tige(b, [...o, o[0]!, o[1]!], 0.05, M.aubier);
        piece(b, rond(0, 0, 0.055), M.manche, 0.8);
        points(b, [[0, 0]], 0.02, ENCRE);
      });
    },
  },
  collier: {
    place: 'bras',
    ombre: [0.1, -0.05, 0.1, 0.05, 0.32, 0.9],
    dessin(b) {
      // Collier de cheval : un boudin en goutte, ses attelles de bois, ses deux anneaux.
      const o: P[] = [[0.27, 0], [0.2, 0.1], [0.06, 0.155], [-0.05, 0.1], [-0.08, 0], [-0.05, -0.1], [0.06, -0.155], [0.2, -0.1]];
      dans(b, 0.05, 0, 0, () => {
        tige(b, [...o, o[0]!, o[1]!], 0.085, M.cuir);
        tige(b, [[0.24, 0.05], [0.13, 0.13], [0, 0.135]], 0.026, M.or, { ep: b.ep * 0.6 });
        tige(b, [[0.24, -0.05], [0.13, -0.13], [0, -0.135]], 0.026, M.or, { ep: b.ep * 0.6 });
        points(b, [[0.07, 0.165], [0.07, -0.165]], 0.026, M.fer.c);
      });
      // L'alêne, dans la main droite.
      dans(b, 0.03, 0.19, 0.5, () => {
        ligne(b, 0.02, 0, 0.13, 0, 0.012, M.fer);
        piece(b, rond(0, 0, 0.04, 0.026), M.manchePale, 0.8, b.ep * 0.7);
      });
    },
  },
  gantelet: {
    place: 'gauche',
    ombre: [0, 0, 0.12, 0, 0.16, 0.9],
    dessin(b) {
      // Manchette évasée, puis les lames des doigts.
      piece(b, [[-0.11, -0.095], [-0.02, -0.055], [0.02, -0.06], [0.02, 0.06], [-0.02, 0.055], [-0.11, 0.095]], FER_VIF, 0.8);
      piece(b, plaque(0.06, 0, 0.11, 0.135), FER_VIF, 0.9);
      for (const [y, l] of [[-0.05, 0.1], [-0.017, 0.125], [0.017, 0.12], [0.05, 0.095]] as const) ligne(b, 0.12, y, 0.12 + l, y * 1.25, 0.03, FER_VIF);
      ligne(b, 0.03, 0.07, 0.12, 0.125, 0.032, FER_VIF);
      traits(b, [[-0.085, -0.065, -0.085, 0.065]], M.or.m, 0.022);
      if (b.net) traits(b, [[0.03, -0.055, 0.03, 0.055], [0.07, -0.06, 0.07, 0.06]], M.ferNoir.m, 0.011);
    },
  },
  besace: {
    place: 'hanche',
    ombre: [-0.02, 0.05, -0.02, 0.05, 0.2, 0.7],
    dessin(b) {
      tige(b, [[0.07, 0], [0.11, -0.14], [0.02, -0.3], [-0.1, -0.38]], 0.032, M.lin, { ep: b.ep * 0.8 });
      piece(b, plaque(-0.03, 0.05, 0.25, 0.15, 0.05), M.lin, 0.9);
      piece(b, [[0.09, -0.02], [0.09, 0.05], [-0.03, 0.085], [-0.15, 0.05], [-0.15, -0.02]], SAUGE, 0.6, b.ep * 0.7);
      points(b, [[-0.03, 0.065]], 0.017, M.manche.m);
    },
  },
  bandes: {
    place: 'gauche',
    dessin(b) {
      // Un rouleau de toile, et sa bande qui pend.
      piece(b, [[0.06, 0.03], [0.13, 0.06], [0.2, 0.02], [0.27, 0.05], [0.28, 0], [0.2, -0.04], [0.13, 0], [0.06, -0.03]], CHAUX, 0.4, b.ep * 0.8);
      piece(b, rond(0.02, 0, 0.082), CHAUX, 0.9);
      if (b.net) for (const r of [0.052, 0.026]) traits(b, [rond(0.02, 0, r, r, 0, 9).flatMap(([x, y]) => [x, y])], M.lin.t, 0.01);
      points(b, [[0.02, 0]], 0.013, ENCRE);
    },
  },
  lettre: {
    place: 'main',
    dessin(b) {
      piece(b, plaque(0.06, 0, 0.17, 0.23, 0.1), M.papier, 0.25);
      traits(b, [[-0.02, -0.1, 0.07, 0.005], [-0.035, 0.09, 0.07, 0.005]], 'rgba(120,90,60,0.6)', 0.011);
      piece(b, rond(0.07, 0.005, 0.036), M.rougeGarde, 0.9, b.ep * 0.6);
    },
  },
  luth: {
    place: 'bras',
    ombre: [0.05, -0.2, 0.05, 0.25, 0.2, 0.9],
    dessin(b) {
      dans(b, 0.06, 0.06, -1.25, () => {
        ligne(b, 0.1, 0, 0.44, 0, 0.044, M.manche);
        piece(b, plaque(0.46, 0.03, 0.08, 0.1, 0.4), M.manche, 0.6);
        piece(b, [[0.18, 0], [0.08, 0.1], [-0.06, 0.155], [-0.19, 0.11], [-0.24, 0], [-0.19, -0.11], [-0.06, -0.155], [0.08, -0.1]], M.aubier, 0.8);
        points(b, [[0, 0]], 0.048, '#5a3220');
        ligne(b, -0.15, -0.055, -0.15, 0.055, 0.02, M.manche);
        traits(b, [[-0.15, -0.018, 0.44, -0.01], [-0.15, 0, 0.44, 0], [-0.15, 0.018, 0.44, 0.01]], 'rgba(255,248,225,0.8)', 0.006);
      });
    },
  },
  bol: {
    place: 'gauche',
    dessin(b) {
      piece(b, rond(0.03, 0, 0.09), M.manche, 0.8);
      points(b, [[0.03, 0]], 0.064, '#43271b');
      points(b, [[0.05, 0.015], [0.01, -0.02]], 0.018, M.or.c);
    },
  },
  epee: {
    place: 'ceinture',
    dessin(b) {
      dans(b, 0.04, -0.02, Math.PI + 0.25, () => {
        ligne(b, 0.02, 0, 0.44, 0, 0.05, M.cuirNoir);
        ligne(b, 0.4, 0, 0.45, 0, 0.05, M.or);
        ligne(b, 0, -0.075, 0, 0.075, 0.03, M.or);
        ligne(b, -0.03, 0, -0.12, 0, 0.034, M.cuir);
        piece(b, rond(-0.14, 0, 0.034), M.or, 1);
      });
    },
  },
  ecu: {
    place: 'gauche',
    ombre: [0, -0.1, 0, 0.1, 0.12, 0.9],
    dessin(b) {
      dans(b, 0, -0.05, 0.3, () => {
        piece(b, [[0.21, 0], [0.13, 0.065], [0, 0.09], [-0.13, 0.065], [-0.21, 0], [-0.13, -0.055], [0, -0.07], [0.13, -0.055]], M.fer, 0.5);
        piece(b, [[0.17, 0], [0.09, 0.04], [0, 0.055], [-0.09, 0.04], [-0.17, 0], [-0.09, -0.04], [0, -0.05], [0.09, -0.04]], M.rougeGarde, 0.6, 0);
        traits(b, [[-0.15, 0, 0, -0.012, 0.15, 0], [0, 0.04, 0, -0.045]], M.or.c, 0.026);
      });
    },
  },
  parchemin: {
    place: 'bras',
    dessin(b) {
      piece(b, plaque(0.08, 0, 0.18, 0.25), M.papier, 0.2);
      traits(b, [[0.04, -0.09, 0.04, 0.08], [0.075, -0.09, 0.075, 0.09], [0.11, -0.09, 0.11, 0.03]], 'rgba(80,55,40,0.7)', 0.011);
      for (const x of [-0.015, 0.175]) ligne(b, x, -0.13, x, 0.13, 0.036, M.papier);
      points(b, [[0.13, 0.08]], 0.026, SANG);
    },
  },
  livre: {
    place: 'bras',
    dessin(b) {
      piece(b, plaque(0.08, 0, 0.21, 0.32), M.cuir, 0.3);
      for (const s of [-1, 1]) piece(b, plaque(0.08, s * 0.072, 0.17, 0.135), M.papier, 0.4, b.ep * 0.5);
      if (b.net) {
        const l: number[][] = [];
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) l.push([0.025 + i * 0.036, s * 0.03, 0.025 + i * 0.036, s * 0.115]);
        traits(b, l, 'rgba(80,55,40,0.6)', 0.009);
      }
      traits(b, [[0, 0, 0.165, 0]], FIL, 0.012);
    },
  },
  plume: {
    place: 'main',
    dessin(b) {
      piece(b, [[0, 0], [0.06, 0.05], [0.18, 0.1], [0.25, 0.11], [0.2, 0.05], [0.08, 0]], M.farine, 0.5, b.ep * 0.8);
      traits(b, [[-0.02, -0.02, 0.1, 0.03, 0.22, 0.1]], FIL, 0.009);
    },
  },
  fioles: {
    place: 'bras',
    dessin(b) {
      piece(b, plaque(0.07, 0, 0.21, 0.35), M.manche, 0.4);
      for (const [y, t] of [[-0.11, M.fiole1], [0, M.fiole2], [0.11, M.fiole3]] as const) {
        piece(b, rond(0.07, y, 0.052), t, 1, b.ep * 0.7);
        points(b, [[0.07, y]], 0.018, '#d9ad6c');
        points(b, [[0.055, y - 0.025]], 0.011, '#ffffff');
      }
    },
  },
  linge: {
    place: 'bras',
    ombre: [0.07, 0, 0.07, 0, 0.36, 0.9],
    dessin(b) {
      dans(b, 0.07, 0, 0, () => {
        osier(b, 0.16, 0.23, M.lin);
        piece(b, [[0.11, -0.06], [0.1, 0.08], [0.02, 0.17], [-0.09, 0.1], [-0.11, -0.04], [-0.05, -0.16], [0.05, -0.16]], M.farine, 0.7, b.ep * 0.6);
        piece(b, [[0.09, 0.03], [0.05, 0.15], [-0.06, 0.12], [-0.05, 0.02]], M.ciel, 0.7, b.ep * 0.6);
        traits(b, [[-0.08, -0.06, 0, -0.1, 0.08, -0.05], [-0.05, -0.12, 0.03, -0.13]], M.lin.t, 0.01);
      });
    },
  },
  cerceau: {
    place: 'main',
    dessin(b) {
      dans(b, 0.16, 0.08, 0.2, () => {
        for (const [w, c] of [[0.058, ENCRE], [0.03, M.aubier.m], [0.01, M.aubier.a]] as const) {
          b.ctx.beginPath();
          b.ctx.ellipse(0, 0, 0.17, 0.13, 0, 0, 7);
          b.ctx.strokeStyle = c;
          b.ctx.lineWidth = w;
          b.ctx.stroke();
        }
      });
      ligne(b, -0.02, 0, 0.14, 0.05, 0.022, M.manche);
    },
  },
  arc: {
    place: 'gauche',
    ombre: [0.05, -0.35, 0.05, 0.35, 0.04, 0.9],
    dessin(b) {
      dans(b, 0.02, 0, 0.45, () => {
        traits(b, [[-0.1, -0.36, -0.1, 0.36]], '#f4ecd6', 0.011);
        tige(b, [[-0.1, -0.36], [0.16, 0], [-0.1, 0.36]], 0.034, M.manche);
        ligne(b, 0.03, -0.045, 0.03, 0.045, 0.04, M.cuir);
      });
    },
  },
  eventail: {
    place: 'main',
    dessin(b) {
      dans(b, 0.02, 0, -0.5, () => {
        piece(b, [[0, 0], [0.12, -0.13], [0.2, -0.08], [0.23, 0], [0.2, 0.08], [0.12, 0.13]], M.farine, 0.5);
        traits(b, [[0, 0, 0.18, -0.1], [0, 0, 0.215, -0.05], [0, 0, 0.225, 0], [0, 0, 0.215, 0.05], [0, 0, 0.18, 0.1]], M.or.o, 0.011);
        traits(b, [[0.13, -0.11, 0.24, 0, 0.13, 0.11]], M.pourpre.m, 0.022);
      });
    },
  },
  chapelet: {
    place: 'bras',
    dessin(b) {
      const p: P[] = [];
      for (let i = 0; i < 11; i++) p.push([0.05 + 0.075 * Math.cos((i / 11) * 6.28 + 0.3), 0.055 * Math.sin((i / 11) * 6.28 + 0.3)]);
      points(b, p, 0.02, ENCRE);
      points(b, p, 0.013, '#d9a35a');
      ligne(b, 0.12, 0, 0.21, 0, 0.022, M.or);
      ligne(b, 0.16, -0.032, 0.16, 0.032, 0.022, M.or);
    },
  },
  hotte_raisin: {
    place: 'dos',
    ombre: HOTTE,
    dessin(b, _k, g) {
      hotte(b, M.violet, () => {
        for (const p of semis(b.net ? 18 : 9, g, 0.085, 0.135)) piece(b, rond(p[0] - 0.02, p[1], b.net ? 0.03 : 0.042, undefined, 0, 6), RAISIN, 1, b.ep * 0.45);
        piece(b, [[0.06, 0.1], [0.02, 0.17], [-0.05, 0.12], [0, 0.07]], M.verdure, 0.7, b.ep * 0.6);
        piece(b, [[-0.06, -0.14], [-0.1, -0.08], [-0.03, -0.06]], M.verdure, 0.7, b.ep * 0.6);
      });
    },
  },
  hotte_charbon: {
    place: 'dos',
    ombre: HOTTE,
    dessin: (b, _k, g) => hotte(b, M.noir, () => {
      for (const p of semis(b.net ? 13 : 7, g, 0.08, 0.13)) piece(b, rond(p[0] - 0.02, p[1], 0.036, 0.028, p[0] * 40, 5), CHARBON, 1, b.ep * 0.5);
    }),
  },
  hotte_minerai: {
    place: 'dos',
    ombre: HOTTE,
    dessin: (b, _k, g) => hotte(b, M.ferNoir, () => {
      for (const p of semis(b.net ? 12 : 7, g, 0.08, 0.13)) piece(b, rond(p[0] - 0.02, p[1], 0.04, 0.032, p[0] * 40, 5), p[1] > 0.04 ? M.cuivre : M.pierre, 1, b.ep * 0.5);
    }),
  },
  ballot: {
    place: 'dos',
    ombre: [-0.02, -0.1, -0.02, 0.1, 0.3, 1.1],
    dessin(b) {
      piece(b, plaque(-0.03, 0, 0.28, 0.42), M.jute, 0.8);
      piece(b, plaque(-0.17, 0, 0.12, 0.48), M.bleu, 0.9);
      traits(b, [[0.1, -0.11, -0.22, -0.11], [0.1, 0.11, -0.22, 0.11], [-0.03, -0.2, -0.03, 0.2]], '#6a4327', 0.024);
    },
  },
  colportage: {
    place: 'dos',
    ombre: [-0.04, -0.14, -0.04, 0.14, 0.36, 1.2],
    dessin(b) {
      piece(b, plaque(-0.06, 0, 0.36, 0.52), M.manche, 0.4);
      piece(b, plaque(-0.18, 0, 0.12, 0.6), M.rayure, 0.9);
      piece(b, rond(-0.03, -0.17, 0.095), M.cuivre, 0.7);
      points(b, [[-0.03, -0.17]], 0.06, M.cuivre.o);
      piece(b, plaque(-0.02, 0.03, 0.15, 0.14, 0.2), M.bleu, 0.7);
      piece(b, rond(-0.02, 0.2, 0.06), M.fer, 0.9);
      piece(b, rond(-0.09, 0.12, 0.05), M.argile, 1);
      piece(b, plaque(-0.08, -0.05, 0.07, 0.12, -0.3), M.paille, 0.7);
    },
  },
  // Un cadre de bois à bretelles : deux montants, trois barreaux, le rebord où pose la charge, et la corde qui la tient.
  crochets: {
    place: 'dos',
    ombre: [-0.04, -0.12, -0.04, 0.12, 0.3, 1.1],
    dessin(b) {
      piece(b, plaque(-0.17, 0, 0.09, 0.44), M.manche, 0.6);
      for (const x of [-0.08, 0, 0.08]) ligne(b, x, -0.17, x, 0.17, 0.028, M.manchePale);
      for (const y of [-0.16, 0.16]) ligne(b, -0.17, y, 0.14, y * 0.9, 0.042, M.manche);
      traits(b, [[-0.13, -0.15, 0.09, 0.14], [-0.13, 0.15, 0.09, -0.14]], M.lin.m, 0.02);
      points(b, [[-0.02, 0]], 0.028, M.lin.t);
    },
  },
  carquois: {
    place: 'dos',
    dessin(b) {
      dans(b, 0.02, 0.03, 2.45, () => {
        piece(b, plaque(0.02, 0, 0.32, 0.105), M.cuir, 0.9);
        for (const y of [-0.03, 0.005, 0.035]) {
          tige(b, [[-0.13, y], [-0.22, y]], 0.012, M.manchePale);
          traits(b, [[-0.25, y, -0.19, y]], y > 0 ? '#f6efe0' : '#d8553c', 0.03);
        }
        traits(b, [[-0.1, -0.04, -0.1, 0.04], [0.12, -0.04, 0.12, 0.04]], M.cuir.a, 0.016);
      });
    },
  },
  lanterne: {
    place: 'gauche',
    dessin(b, _k, _g, n) {
      if (n > 0) for (const [r, a] of [[0.2, 0.18], [0.12, 0.3]] as const) points(b, [[0.07, 0]], r, `rgba(255,205,110,${a * n})`);
      piece(b, plaque(0.07, 0, 0.13, 0.13), M.cuirNoir, 0.6);
      piece(b, plaque(0.07, 0, 0.09, 0.09), n > 0.2 ? FLAMME : M.verre, 0.4, 0);
      traits(b, [[0.02, -0.05, 0.12, 0.05], [0.02, 0.05, 0.12, -0.05]], ENCRE, 0.012);
      piece(b, rond(0.07, 0, 0.022), M.ferNoir, 0.8, b.ep * 0.5);
    },
  },
  torche: {
    place: 'gauche',
    dessin(b, _k, _g, n) {
      ligne(b, -0.07, 0, 0.1, 0, 0.034, M.manche);
      if (n <= 0.05) return piece(b, rond(0.13, 0, 0.045), M.noir, 0.8);
      points(b, [[0.14, 0]], 0.16, `rgba(255,170,60,${0.32 * n})`);
      piece(b, [[0.27, 0.01], [0.19, 0.06], [0.1, 0.06], [0.07, 0], [0.1, -0.06], [0.2, -0.05]], BRAISE, 0.8, b.ep * 0.5);
      points(b, [[0.14, 0]], 0.035, '#fff0b0');
    },
  },
};

/** Qualités d'outil, sous les mêmes noms que les règles (`IdQualite`). */
export type QualiteOutil = 'bois' | 'fer' | 'bronze' | 'acier' | 'mithril' | 'runite';
const matiere = (tete: string, fil: string, manche: string, contraste = 1.1): MatiereOutil => ({ tete: teinte(tete, contraste), fil, manche: teinte(manche) });
/** Mêmes couleurs que les outils du catalogue (`src/rendu/outils/matieres.ts`). */
const MATIERES: Readonly<Record<QualiteOutil | 'pierre', MatiereOutil>> = {
  bois: matiere('#a5713f', '#ecca90', '#bd9160'),
  pierre: matiere('#9b958c', '#dcd6ca', '#bd9160'),
  fer: matiere('#686b76', '#b4b9c3', '#a9794a', 1.2),
  bronze: matiere('#c08a3e', '#f7dc94', '#9c6b3f', 1.2),
  acier: matiere('#aeb8c4', '#fbfdff', '#9c6b3f', 1.2),
  mithril: matiere('#dcebea', '#ffffff', '#d3b482', 0.9),
  runite: matiere('#3d4a6e', '#7fb2ee', '#6b4632', 1.2),
};
/** Un outil de premier rang est de pierre liée s'il frappe, de bois dur s'il racle. */
export const matiereOutil = (o: Objet, q: QualiteOutil): MatiereOutil => MATIERES[q === 'bois' && (o === 'hache' || o === 'pic' || o === 'marteau') ? 'pierre' : q];
/** Les cinq outils du jeu, et la bêche : seuls ceux-là changent de matière. */
export const OUTILS_A_QUALITE: ReadonlySet<Objet> = new Set<Objet>(['hache', 'pelle', 'beche', 'faux', 'pic', 'marteau']);

type Tenue = readonly [x: number, y: number, coude: number];
/** Pour chaque façon de porter : point d'ancrage, direction, étage de dessin, et les mains qu'elle occupe. */
export const PLACES: Readonly<Record<Place, { x: number; y: number; a: number; etage: 'bas' | 'dos' | 'devant' | 'epaule'; g?: Tenue; d?: Tenue }>> = {
  epaule: { x: 0.19, y: 0.2, a: Math.PI - 0.14, etage: 'epaule', d: [0.19, 0.2, 0.09] },
  droit: { x: 0.12, y: 0.32, a: 0.08, etage: 'devant', d: [0.12, 0.32, 0.03] },
  main: { x: 0.25, y: 0.2, a: 0, etage: 'devant', d: [0.25, 0.2, 0.05] },
  gauche: { x: 0.24, y: -0.22, a: 0, etage: 'devant', g: [0.24, -0.22, 0.05] },
  bas: { x: 0.07, y: 0.3, a: 0.1, etage: 'bas', d: [0.07, 0.29, 0.02] },
  bras: { x: 0.22, y: 0, a: 0, etage: 'devant', g: [0.25, -0.16, 0.06], d: [0.25, 0.16, 0.06] },
  charge: { x: 0, y: 0.19, a: 0.05, etage: 'epaule', d: [0.13, 0.27, 0.07] },
  dos: { x: -0.2, y: 0, a: 0, etage: 'dos' },
  ceinture: { x: 0.03, y: -0.25, a: 0, etage: 'devant' },
  hanche: { x: -0.05, y: 0.265, a: -0.1, etage: 'devant' },
  bandouliere: { x: -0.02, y: -0.13, a: 0, etage: 'epaule' },
  joug: { x: 0, y: 0, a: 0, etage: 'epaule', g: [0.09, -0.38, 0.03], d: [0.09, 0.38, 0.03] },
  brouette: { x: 0.14, y: 0, a: 0, etage: 'bas', g: [0.1, -0.2, 0.02], d: [0.1, 0.2, 0.02] },
  semence: { x: 0.14, y: -0.17, a: 0.2, etage: 'devant', g: [0.2, -0.23, 0.07] },
};
