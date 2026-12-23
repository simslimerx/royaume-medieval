import type { Carte } from '../../carte/contrat';
import { Animaux } from './animaux';
import type { Jeu } from './blocs';
import { type Cran, SANS_CLIMAT } from './climat';
import { Foret, type Obtenir } from './foret';
import type { Atelier3D } from './gl';
import { Pavage, type Sources } from './pavage';

/** Durée du passage entre la vue détaillée et la carte ancienne, et d'un pas de climat au suivant (ms). */
export const FONDU_VUE = 380;
export const FONDU_SAISON = 2000;
/** Au plus, la vue détaillée attend ce temps avant de remplacer la carte ancienne. */
export const ATTENTE_VUE = 2500;

let numero = 0;

/** Ce que le moteur retient d'une partie sur la carte. Absent en Atelier. */
export class Monde {
  readonly cote: number;
  readonly pavage: Pavage;
  readonly foret: Foret;
  readonly animaux: Animaux;

  /** Climat affiché, et celui qu'on prépare en coulisse. */
  cran: Cran = SANS_CLIMAT;
  futur: Cran | null = null;
  /** Anciens blocs, le temps que le climat suivant se fonde dans l'image. */
  fantome: Jeu | null = null;
  fonduA: number | null = null;
  /** Climat précédent de la vue lointaine, et début de son fondu. */
  avantLoin: { cran: Cran; a: number } | null = null;

  /** Vue voulue ; `loin` : part de la carte ancienne à l'écran, 0 à 1. */
  cible: 'pres' | 'loin' | null = null;
  loin = 0;
  basculeA = 0;
  /** Les tuiles de la vue lointaine sont toutes au bon niveau. */
  loinPret = false;
  /** L'écran entier a au moins des tuiles grossières : on peut y basculer sans trou. */
  loinCouvert = false;
  voilePret = false;

  constructor(
    readonly carte: Carte,
    outils: Atelier3D,
    sources: Sources,
    obtenir: Obtenir,
  ) {
    this.cote = carte.cote;
    this.pavage = new Pavage(carte.cote, String(++numero), sources);
    this.foret = new Foret(outils, obtenir);
    this.animaux = new Animaux(outils);
  }

  /** Vrai tant qu'un fondu est en cours ou attendu. */
  get bouge(): boolean {
    return this.loin !== (this.cible === 'loin' ? 1 : 0) || !!this.avantLoin;
  }
}
