import type { Climat } from '../../carte/contrat';
import type { ObjetScene } from '../contrat';

/** Ce que reçoit un lieu : il se dessine autour de (0, 0), sans rotation, à sa taille de fiche. */
export interface DemandeLieu {
  modele: number;
  graine: number;
  climat?: Climat;
}
export type DessinLieu = (d: DemandeLieu) => ObjetScene[];
