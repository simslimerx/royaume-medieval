import type { ExterieurPose, ExterieurTrace } from '../../donnees/exterieur';
import type { Env, ObjetScene, Vec } from '../contrat';

/** Ce que reçoit une fonction de dessin d'objet posé : elle dessine autour de (0, 0), sans rotation. */
export interface DemandePose {
  fiche: ExterieurPose;
  graine: number;
  modele: number;
  teinte?: string;
}

/** Ce que reçoit une fonction de dessin d'objet tracé : elle dessine directement dans le monde. */
export interface DemandeTrace {
  fiche: ExterieurTrace;
  trace: Vec[];
  graine: number;
  modele: number;
  ferme: boolean;
}

/** Objet dont une partie perce la neige : `surNeige` est peint après elle, et jamais en plein été (voir `enneiger`). */
export interface ObjetDehors extends ObjetScene {
  surNeige?(ctx: CanvasRenderingContext2D, env: Env): void;
}

export type DessinPose = (d: DemandePose) => ObjetDehors[];
export type DessinTrace = (d: DemandeTrace) => ObjetScene[];
