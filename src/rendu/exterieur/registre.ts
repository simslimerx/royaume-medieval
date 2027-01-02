import type { ExterieurPose, ExterieurTrace } from '../../donnees/exterieur';
import type { JeuneArbre } from '../../donnees/croissance';
import type { Env, ObjetScene, Vec } from '../contrat';

/** Ce que reçoit une fonction de dessin d'objet posé : elle dessine autour de (0, 0), sans rotation. */
export interface DemandePose {
  fiche: ExterieurPose;
  graine: number;
  modele: number;
  teinte?: string;
  /** Fougère, herbes hautes, roseaux : part fauchée, 0..1. Absente ou 0 : la touffe entière. */
  fauchee?: number;
  /** Un arbre qui grandit : `fiche` est déjà à sa taille ; ceci dit s'il porte des fleurs et des fruits. Absent : adulte. */
  jeune?: JeuneArbre;
}

/** Ce que reçoit une fonction de dessin d'objet tracé : elle dessine directement dans le monde. */
export interface DemandeTrace {
  fiche: ExterieurTrace;
  trace: Vec[];
  graine: number;
  modele: number;
  ferme: boolean;
  type: string;
  /** Routes seulement. Voir `creerTrace`. */
  voisins?: readonly VoisinTrace[];
  portion?: PortionTrace;
  /** Clôture de piquets : palier d'usure, 0 à 3. */
  palier?: number;
  /** Rang de vigne : plus une grappe. */
  vendange?: boolean;
}

/** Autre tracé qui passe près d'une route, dans le MÊME repère que le tracé dessiné. */
export interface VoisinTrace {
  type: string;
  trace: readonly Vec[];
  modele: number;
  graine: number;
  ferme?: boolean;
  /** Où tombe l'origine de son propre dessin : son premier point si rien n'est dit (repère du moteur). */
  ancre?: Vec;
}

/** Morceau d'un tracé, en part de sa longueur (0..1). */
export interface PortionTrace {
  debut: number;
  fin: number;
}

/** Objet dont une partie perce la neige : `surNeige` est peint après elle, et jamais en plein été (voir `enneiger`). */
export interface ObjetDehors extends ObjetScene {
  surNeige?(ctx: CanvasRenderingContext2D, env: Env): void;
}

export type DessinPose = (d: DemandePose) => ObjetDehors[];
export type DessinTrace = (d: DemandeTrace) => ObjetScene[];
