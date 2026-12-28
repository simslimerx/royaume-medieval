import type { MobilierPose, MobilierTrace, TexteLibre } from '../../donnees/mobilier';
import type { ObjetScene, Vec } from '../contrat';
import type { FeuilletAffiche } from '../chantiers/babillard';
import type { EtatAtelier } from './ateliers';
import type { EtatFeu } from '../meubles/outils';

/** Ce que reçoit une fonction de dessin d'objet posé : elle dessine autour de (0, 0), sans rotation. */
export interface DemandePose {
  fiche: MobilierPose;
  graine: number;
  modele: number;
  teinte?: string;
  /** Objet mural sans mur : couché par terre, éteint. Lu par l'enseigne et la lanterne murale. */
  decroche?: boolean;
  /** Réserves du dehors : part remplie, déjà ramenée au huitième. Absente = pleine. */
  plein?: number;
  /** Brasero éteint : bûches neuves prêtes, ou cendres froides seules. Absent = il brûle la nuit. */
  feu?: EtatFeu;
  /** Fumoir en service : braises et fumée. Absent = foyer froid. */
  fume?: boolean;
  /** Meules, fours et puits de fortune : où ils en sont. Absent = l'état montré au catalogue. Voir `ETATS_ATELIERS`. */
  atelier?: EtatAtelier;
  /** Avancement de cet état, 0..1 : bois ou briques empilés, chantier, charbon qu'il reste à sortir. */
  avance?: number;
  /** Ce qui cuit : `briques` (défaut), `tuiles` ou `chaux` dans la meule ; le métal d'un four (`fer` par défaut), vu quand il est prêt. */
  contenu?: string;
  /** Rangements à minerai et à charbon : quantité de chaque sorte. Absent : `plein` les remplit toutes également. Poulailler : `ouvert` (toit ôté) et `oeufs` dans les nids. */
  stock?: Readonly<Record<string, number>>;
  /** Babillard : ses feuilles clouées, ou leur nombre. Absent = aucune. */
  feuilles?: number | readonly FeuilletAffiche[];
  /** Surface à écrire du modèle choisi, si l'objet en a une, et ce que le joueur y a écrit. */
  surface?: TexteLibre;
  texte?: string;
  /** Usure propre à cet exemplaire, 0..1. */
  usure: number;
  /** Tirage 0..1 stable, un `k` par usage. */
  tirage(k: number): number;
  /** Teinte légèrement propre à cet exemplaire. */
  nuance(couleur: string, k: number, force?: number): string;
}

/** Ce que reçoit une fonction de dessin d'objet tracé : elle dessine directement dans le monde. */
export interface DemandeTrace {
  fiche: MobilierTrace;
  trace: Vec[];
  graine: number;
  modele: number;
  ferme: boolean;
  surface?: TexteLibre;
  texte?: string;
}

export type DessinPose = (d: DemandePose) => ObjetScene[];
export type DessinTrace = (d: DemandeTrace) => ObjetScene[];
