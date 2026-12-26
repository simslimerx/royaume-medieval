import type { Carte, Climat, TailleCarte } from '../carte/contrat';
import type { Lumiere, Vec } from '../rendu/contrat';
import type { Village } from './village';

/** Ce que la page et ses ouvriers se disent. */

export interface Raccourci {
  id: string;
  nom: string;
  groupe: 'village' | 'reperes' | 'forets' | 'montagnes' | 'lieux';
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
  village: Village;
  /** La nuit : ce qui sort des portes et des fenêtres, puis toutes les flammes des pièces quand les toits sont ouverts. */
  lumieres: { fermes: Lumiere[]; ouverts: Lumiere[] };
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
  /** Toits effacés : on voit l'intérieur des maisons. */
  ouverts: boolean;
}

export type Ordre = { genre: 'creer'; graine: number; taille: TailleCarte } | { genre: 'pays'; pays: Pays } | { genre: 'tuile'; numero: number; tuile: DemandeTuile };
export type Reponse = { genre: 'pret' } | { genre: 'pays'; pays: Pays } | { genre: 'tuile'; numero: number; image: ImageBitmap; ms: number } | { genre: 'erreur'; numero: number; message: string };

/** Côté d'une tuile, en pixels de canevas. */
export const TUILE = 256;
/** Côté, en tuiles, d'un quartier confié à un même ouvrier ; les routes se gardent par carreaux de cette taille. */
export const CARREAU = 4;
/** Échelles auxquelles on peint, en pixels de canevas par mètre. */
export const NIVEAUX = [0.75, 1.5, 3, 6, 12, 24, 48, 96] as const;
/** Dessin façon carte ancienne jusqu'à cette échelle comprise. */
export const DERNIER_SIMPLE = 6;
