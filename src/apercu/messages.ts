import type { Carte, Climat, TailleCarte } from '../carte/contrat';
import type { Lumiere, Vec } from '../rendu/contrat';

/** Ce que la page et ses ouvriers se disent. */

export interface Raccourci {
  id: string;
  nom: string;
  groupe: 'reperes' | 'forets' | 'montagnes' | 'lieux';
  x: number;
  y: number;
  /** Mètres visibles dans la largeur d'un téléphone. */
  large: number;
}

/** Une route d'exemple : ses morceaux sur la terre, et le pont entre les deux. */
export interface RouteExemple {
  troncons: Vec[][];
  pont: { a: Vec; b: Vec; materiau: 'bois' | 'pierre' } | null;
}

export interface Pays {
  carte: Carte;
  route: RouteExemple | null;
  raccourcis: Raccourci[];
  /** Portes et fenêtres éclairées la nuit. */
  lumieres: Lumiere[];
}

export interface DemandeTuile {
  /** Pixels de canevas par mètre. */
  e: number;
  i: number;
  j: number;
  climat: Climat;
  /** Heure des ombres. */
  heure: number;
  /** Pixels de canevas par pixel d'écran. */
  gros: number;
}

export type Ordre = { genre: 'creer'; graine: number; taille: TailleCarte } | { genre: 'pays'; pays: Pays } | { genre: 'tuile'; numero: number; tuile: DemandeTuile };
export type Reponse = { genre: 'pret' } | { genre: 'pays'; pays: Pays } | { genre: 'tuile'; numero: number; image: ImageBitmap; ms: number } | { genre: 'erreur'; numero: number; message: string };

/** Côté d'une tuile, en pixels de canevas. */
export const TUILE = 256;
/** Échelles auxquelles on peint, en pixels de canevas par mètre. */
export const NIVEAUX = [0.75, 1.5, 3, 6, 12, 24, 48, 96] as const;
/** Dessin façon carte ancienne jusqu'à cette échelle comprise. */
export const DERNIER_SIMPLE = 6;
