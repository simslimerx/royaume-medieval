import type { PlanMaison } from '../modele/plan';
import { vignettes as maisons } from '../planche/vignettes-maison';
import type { ObjetScene, Vec } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { creerExterieur, creerTrace } from '../rendu/exterieur';
import { contourDentele, courbe, rectangle, ruban } from '../rendu/formes';
import { creerMaison } from '../rendu/maison';
import { creerMeuble } from '../rendu/meubles';
import { rendreScene } from '../rendu/pipeline';
import { dallesIrregulieres, herbe, lisiere } from '../rendu/textures';
import { placer } from '../rendu/volume';
import { HEURE_JOUR, HEURE_NUIT } from '../catalogue/vignette';

/** Grandes scènes de la planche de style, en mètres. */

/** Peint des objets sur tout le canevas ; `largeur` mètres vont d'un bord à l'autre, depuis l'origine en haut à gauche. */
function peindre(canevas: HTMLCanvasElement, objets: readonly ObjetScene[], largeur: number, nuit: boolean): void {
  const { width, height } = canevas;
  const echelle = width / largeur;
  rendreScene(canevas.getContext('2d')!, objets, envPourHeure(nuit ? HEURE_NUIT : HEURE_JOUR, { pxParM: echelle, temps: 1.3 }), {
    cx: largeur / 2, cy: height / echelle / 2, echelle, px: 0, py: 0, largeur: width, hauteur: height,
  });
}

/** Les maisons déjà approuvées sur la planche de référence. */
export const TITRES_MAISONS = {
  chaumiere: { ferme: 'Chaumière : le toit', ouvert: "Chaumière : l'intérieur" },
  artisan: { ferme: "Maison d'artisan : le toit", ouvert: "Maison d'artisan : l'intérieur" },
} as const;
export type Maison = keyof typeof TITRES_MAISONS;

export function maison(nom: Maison, toit: 'ferme' | 'ouvert', x = 0, y = 0): ObjetScene[] {
  const v = maisons.find((m) => m.titre === TITRES_MAISONS[nom][toit]);
  if (!v) throw new Error(`Maison introuvable : ${TITRES_MAISONS[nom][toit]}`);
  return v.construire().map((o) => placer(o, x, y));
}

const v = (...pts: [number, number][]): Vec[] => pts.map(([x, y]) => ({ x, y }));
const gazon = (l: number, h: number, graine: number): ObjetScene => ({ couche: 'sol', dessiner: (ctx) => herbe(ctx, rectangle(l / 2, h / 2, l + 1, h + 1), { graine, fleurs: 0.5 }) });

/** Côté du terrain, en mètres. */
export const TERRAIN = 20;

function chemins(): ObjetScene {
  const route = contourDentele(ruban(courbe(v([-1, 17.6], [4, 17], [8.2, 17.3], [12.5, 18.6], [16.5, 18.7], [21, 18.2]), 14), 1.7), 0.09, 3, 0.3);
  const allees = [
    contourDentele(ruban(courbe(v([6.35, 6.3], [6.5, 8.6], [7.7, 11.4], [7.5, 14.4], [7, 17.2]), 14), 1.15), 0.08, 5, 0.3),
    contourDentele(ruban(courbe(v([14.35, 16.2], [14.3, 17.4], [14.2, 18.6]), 10), 1), 0.08, 7, 0.3),
  ];
  return {
    couche: 'sol',
    dessiner(ctx) {
      for (const c of [route, ...allees]) lisiere(ctx, c, { graine: 4 });
      allees.forEach((c, i) => dallesIrregulieres(ctx, c, { graine: 11 + i, taille: 0.4 }));
      dallesIrregulieres(ctx, route, { graine: 3 });
    },
  };
}

export function peindreTerrain(canevas: HTMLCanvasElement, nuit: boolean): void {
  const pose = (type: string, x: number, y: number, angle: number, modele: number, graine: number): ObjetScene[] => creerExterieur(type, x, y, angle, { modele, graine });
  peindre(canevas, [
    gazon(TERRAIN, TERRAIN, 2),
    chemins(),
    ...maison('artisan', 'ouvert', 0.4, 0.5),
    ...maison('chaumiere', 'ferme', 10.2, 10.6),
    // Autour de la maison d'artisan : un muret au nord-est, une haie taillée à l'est.
    ...creerTrace('muret_pierre', [...v([12.2, 0.9]), ...courbe(v([12.2, 0.9], [15.5, 0.7], [19.3, 1])), ...v([19.3, 5.6])].slice(1), { graine: 3, modele: 1 }),
    ...creerTrace('haie', courbe(v([11.7, 7.4], [14.2, 7], [16.8, 7.4], [19.4, 7.1])), { graine: 5, modele: 1 }),
    // Le potager de la chaumière, derrière ses piquets.
    ...creerTrace('cloture_piquets', [...courbe(v([10.2, 17], [9.6, 14.4], [9.9, 11.2])), ...courbe(v([9.9, 11.2], [14, 10.3], [19.4, 10.6])).slice(1), { x: 19.4, y: 16.9 }], { graine: 4, modele: 0 }),
    ...pose('chene', 15.9, 4, 0, 0, 12),
    ...pose('arbre_bleu', 2.6, 12.3, 0, 0, 4),
    ...pose('chene', 4.4, 19.9, 0, 1, 17),
    ...pose('buisson', 0.9, 10.4, 0, 0, 2),
    ...pose('buisson', 5.2, 11.2, 0, 2, 14),
    ...pose('buisson', 18.4, 3, 0, 1, 6),
    ...pose('buisson', 18.3, 19.8, 0, 2, 33),
    ...pose('massif_fleurs', 8.8, 7.2, 0, 0, 5),
    // Entre la haie et la chaumière : puits, potager et pommier. Au bord de la route : un banc et un étal sous ses fanions.
    ...creerExterieur('pommier', 17.4, 9.1, 0, { modele: 0, graine: 8, echelle: 0.85 }),
    ...pose('potager', 13.9, 9.15, -0.04, 0, 7),
    ...pose('puits', 10.7, 9.1, 0.2, 0, 6),
    ...pose('banc_jardin', 5.5, 13.4, 1.65, 1, 3),
    ...pose('etal', 1.6, 15.4, -0.08, 0, 2),
    ...creerTrace('fanions', v([0.4, 14.1], [2.6, 14.45], [4.9, 14.4]), { graine: 3, modele: 0 }),
    ...pose('massif_fleurs', 12.2, 16.5, -0.1, 1, 9),
    ...pose('massif_fleurs', 12.9, 2.4, 0.3, 1, 21),
    ...pose('lampadaire', 8.75, 10.2, 2.6, 0, 3),
    ...pose('lampadaire', 5.6, 15.6, 0.4, 1, 9),
    ...pose('lampadaire', 16.6, 17.3, 1.3, 1, 15),
  ], TERRAIN, nuit);
}

/** Une maison seule sur l'herbe. Les deux maisons ont la même échelle, pour comparer leur taille. */
export const CADRE_MAISON = { l: 11, h: 10 };
export function peindreMaison(canevas: HTMLCanvasElement, nom: Maison, toit: 'ferme' | 'ouvert', nuit: boolean): void {
  const [x, y] = nom === 'chaumiere' ? [1.1, 1.6] : [0.4, 0.4];
  peindre(canevas, [gazon(CADRE_MAISON.l, CADRE_MAISON.h, 6), ...maison(nom, toit, x, y)], CADRE_MAISON.l, nuit);
}

/** La pièce témoin de « La lumière de nuit » : seuls les objets qui éclairent changent d'une image à l'autre. */
export const PIECE = { l: 4.4, h: 5.2 };
export type Source = 'bougie' | 'torche' | 'lanterne' | 'chandelier' | 'atre_pierre';
/** Contre le mur du fond, ou au milieu de la table. */
const PLACES: Readonly<Record<Source, readonly [x: number, y: number, angle: number, graine: number]>> = {
  bougie: [1.8, 2.5, 0.3, 6], lanterne: [1.8, 2.5, 0.3, 6], chandelier: [1.8, 1.05, 0.2, 6], torche: [1.8, 0.3, 0, 6], atre_pierre: [1.8, 0.5, 0, 3],
};
const PLAN: PlanMaison = {
  id: 'temoin', x: 0.4, y: 0.4, angle: 0, toit: 'chaume', graine: 4,
  pieces: [{ id: 'p', contour: v([0, 0], [3.6, 0], [3.6, 4.4], [0, 4.4]), sol: 'bois', mur: 'bois' }],
  ouvertures: [{ id: 'e', type: 'porte', pieceId: 'p', cote: 2, position: 0.3, largeur: 0.9 }],
};
export function peindrePiece(canevas: HTMLCanvasElement, source: Source): void {
  const [x, y, angle, graine] = PLACES[source];
  const meubles = [
    ...creerMeuble('table_bois', 1.8, 2.5, 0, { graine: 6 }),
    ...creerMeuble('chaise', 1.4, 3.15, Math.PI, { graine: 3 }),
    ...creerMeuble('chaise', 2.25, 1.85, 0, { graine: 2 }),
    ...creerMeuble('coffre', 0.62, 4.02, Math.PI, { graine: 4 }),
    ...creerMeuble('tonneau', 3.12, 0.52, 0, { graine: 5 }),
    ...creerMeuble('plante_pot', 0.48, 0.48, 0, { graine: 8 }),
    ...creerMeuble(source, x, y, angle, { graine, ...(source === 'chandelier' ? { modele: 0 } : source === 'torche' ? { modele: 1 } : {}) }),
  ];
  peindre(canevas, [gazon(PIECE.l, PIECE.h, 9), ...creerMaison(PLAN, { opaciteToit: 0, piecesEclairees: ['p'], meubles: { p: meubles } })], PIECE.l, true);
}
