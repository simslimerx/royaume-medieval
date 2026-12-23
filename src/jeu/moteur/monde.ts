import type { Carte } from '../../carte/contrat';
import { Animaux } from './animaux';
import { ETAPES, type Etape, Saisons, situer } from './etapes';
import { Foret, type Obtenir } from './foret';
import type { Atelier3D } from './gl';
import { Pavage, type Sources } from './pavage';

/** Durée du passage entre la vue détaillée et la carte ancienne, quand le doigt s'arrête à mi-chemin (ms). */
export const FONDU_VUE = 380;
/** Au plus, la vue détaillée attend ce temps avant de remplacer la carte ancienne. */
export const ATTENTE_VUE = 2500;

let numero = 0;

/** Ce que le moteur retient d'une partie sur la carte. Absent en Atelier. */
export class Monde {
  readonly cote: number;
  readonly pavage: Pavage;
  readonly foret: Foret;
  readonly animaux: Animaux;

  /** Étapes de l'année affichées, et leur mélange. */
  readonly saisons: Saisons;
  /** Blocs de nature déjà semés par le modèle : les relire ne coûte rien. */
  readonly semes = new Set<number>();
  /** L'étape voisine est entièrement peinte. */
  voisinePrete = false;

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
    jour: number,
  ) {
    this.saisons = new Saisons(situer(jour));
    this.cote = carte.cote;
    this.pavage = new Pavage(carte.cote, String(++numero), sources);
    this.foret = new Foret(outils, obtenir);
    this.animaux = new Animaux(outils);
  }

  get etape(): Etape {
    return ETAPES[this.saisons.a]!;
  }
  get voisine(): Etape {
    return ETAPES[this.saisons.b]!;
  }
  /** Climat dont l'écran est le plus proche, pour ce qui ne sait pas se mêler. */
  get dominante(): Etape {
    return this.saisons.part > 0.5 ? this.voisine : this.etape;
  }
  /** Résumé du climat affiché. */
  get cleSaison(): string {
    const { a, b, part } = this.saisons;
    return part ? `${a}>${b}:${part}` : String(a);
  }

  /** Vrai tant qu'un fondu est en cours ou attendu. */
  get bouge(): boolean {
    return this.loin !== (this.cible === 'loin' ? 1 : 0) || (this.saisons.presse && this.voisinePrete);
  }
}
