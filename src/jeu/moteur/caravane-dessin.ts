import { creerCaravane, creerMenuiseries, creerTas } from '../../rendu/chantiers';
import { creerMeuble } from '../../rendu/meubles';
import { placer } from '../../rendu/volume';
import type { ObjetScene } from '../../rendu/contrat';
import { type Boite, boite, tourner } from '../../rendu/formes';
import { POSE_REPOS } from '../../rendu/nature/deplacement';
import type { ExterieurPose } from '../contrat';
import type { Bete } from './animaux';

/** Dessins de la caravane (voir `caravane.ts`). À part : l'ouvrier n'a pas besoin de la simulation. L'âne, qui bouge, est une bête comme les autres. */

/** Le dessin de ce chargement, autour de l'origine : le chariot, puis l'âne. */
export function objetsCaravane(charge: string, graine: number, temps?: number): ObjetScene[] {
  const [murs = 0, plancher = 0, toit = 0, portes = 0, fenetres = 0, lits = 0] = charge.split('.').map(Number);
  // Les pièces visibles d'un chargement plein : on les rend telles quelles à `piecesDeCaravane`.
  return creerCaravane(graine, { reste: { murs, plancher, toit, portes, fenetres, lits }, plein: { murs: 8, plancher: 10, toit: 8, portes: 1, fenetres: 2, lits: 1 }, temps });
}

/** Les mêmes pièces déchargées, en petits tas : panneaux de mur, planches du sol, bottes du toit, porte et volets, lit. */
export function piecesATerre(charge: string, graine: number): ObjetScene[] {
  const [murs = 0, plancher = 0, toit = 0, portes = 0, fenetres = 0, lits = 0] = charge.split('.').map(Number);
  const poser = (l: readonly ObjetScene[], x: number, y: number, angle: number): ObjetScene[] => l.map((o) => placer({ ...o, couche: 'exterieurBas' }, x, y, angle));
  return [
    ...poser(murs ? creerTas('planches', graine, murs / 8) : [], -1.2, -1.45, 0.05),
    ...poser(toit ? creerTas('paille', graine + 1, toit / 8) : [], 1.35, -1.35, -0.08),
    ...poser(plancher ? creerTas('planches', graine + 2, plancher / 10) : [], -1.2, -0.05, -0.04),
    ...poser(lits ? creerMeuble('lit_planches', 0, 0, 0, { graine, modele: 1 }) : [], 1.45, 0.65, 0.1),
    // Sans la porte, les volets restent à droite de l'origine du dessin : on les ramène à leur tas.
    ...poser(creerMenuiseries(portes, fenetres, graine + 3, { volets: true }), portes ? -0.95 : -1.9, 1.5, 0.03),
  ];
}

/** Place du chariot tourné, brancards compris. */
export const boiteChariot = (angle: number): Boite => boite([[-1.7, -3.4], [1.75, -3.4], [1.75, 2.45], [-1.7, 2.45]].map(([x, y]) => tourner({ x: x!, y: y! }, angle)));

/** Milieu de l'âne et de sa longe, depuis le centre du chariot (m). */
const ANE = { x: 2.35, y: -1.55 };
/** Attitudes par seconde. */
const CADENCE = 5;
export function aneDeCaravane(e: ExterieurPose, temps: number): Bete {
  const pas = Math.floor(temps * CADENCE);
  const ou = tourner(ANE, e.angle);
  return {
    cle: `ane/${e.id}`, longueur: 1.5, hauteur: 1.2, marcheur: true, couche: 'air',
    // `marche` et `phase` disent seulement qu'il faut le repeindre : il reste à sa place.
    ou: { x: e.x + ou.x, y: e.y + ou.y, angle: e.angle, pose: { ...POSE_REPOS, marche: 0.1, phase: (pas % 8) / 8 } },
    peindre(ctx, _pose, env) {
      ctx.translate(-ANE.x, -ANE.y);
      objetsCaravane('0.0.0.0.0.0', e.graine, pas / CADENCE)[1]!.dessiner(ctx, env);
    },
  };
}
