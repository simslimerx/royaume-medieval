import type { ExterieurPose, ExterieurTrace } from '../../donnees/exterieur';
import type { ObjetScene, Vec } from '../contrat';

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

export type DessinPose = (d: DemandePose) => ObjetScene[];
export type DessinTrace = (d: DemandeTrace) => ObjetScene[];
