import { graineTexte } from '../../rendu/alea';
import { creerHalteMarchand } from '../../rendu/chantiers';
import { POSE_REPOS } from '../../rendu/nature/deplacement';
import type { Bete } from './animaux';
import { type Pose, poseRecolte } from './sujets';

/** La halte du marchand ambulant : la toile et la charrette ne bougent pas ; l'âne mange, relève la tête et regarde autour. */
export interface Halte {
  id: string;
  x: number;
  y: number;
  /** Sans charrette ni âne : elle n'avait pas la place. */
  reduite?: boolean;
}
export const graineHalte = (h: { id: string }): number => graineTexte(h.id) % 7;

export const poseHalte = (h: Halte): Pose => poseRecolte(`r:halte/${h.id}`, h, { quoi: 'halte', type: '', modele: 0, graine: graineHalte(h), angle: 0, echelle: 1, vers: 0, part: h.reduite ? 1 : 0, fin: 0 });

/** Milieu de l'âne et de sa longe, depuis le centre de la halte (m). */
const ANE = { x: 1.47, y: -0.9 };
/** Attitudes par seconde. */
const CADENCE = 5;
export function aneDuMarchand(h: Halte, temps: number): Bete {
  const pas = Math.floor(temps * CADENCE);
  return {
    cle: `ane/${h.id}`, longueur: 1.5, hauteur: 1.2, marcheur: true, couche: 'air',
    // `marche` et `phase` disent seulement qu'il faut le repeindre : il reste à sa place.
    ou: { x: h.x + ANE.x, y: h.y + ANE.y, angle: 0, pose: { ...POSE_REPOS, marche: 0.1, phase: (pas % 8) / 8 } },
    peindre(ctx, _pose, env) {
      ctx.translate(-ANE.x, -ANE.y);
      creerHalteMarchand(graineHalte(h), { temps: pas / CADENCE })[2]!.dessiner(ctx, env);
    },
  };
}
