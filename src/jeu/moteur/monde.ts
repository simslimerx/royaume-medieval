import type { Carte } from '../../carte/contrat';
import type { Masque } from '../contrat';
import type { Boite } from '../../rendu/formes';
import { Animaux } from './animaux';
import { ETAPES, type Etape, Saisons, situer } from './etapes';
import { Foret, type Obtenir } from './foret';
import type { Atelier3D } from './gl';
import { Pavage, type Sources } from './pavage';

/** Durée du passage entre la vue détaillée et la carte ancienne, quand le doigt s'arrête à mi-chemin (ms). */
export const FONDU_VUE = 380;
/** Au plus, la vue détaillée attend ce temps avant de remplacer la carte ancienne. */
export const ATTENTE_VUE = 2500;

/** Au plus, le sol d'une vue neuve attend ce temps ses objets (ms). */
export const PATIENCE = 700;
/** Au plus, les objets d'une vue neuve s'attendent ce temps-là pour paraître ensemble (ms). */
export const PATIENCE_VUE = 4000;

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
  /**
   * Brume à l'écran. Elle ne suit pas aussitôt ce que le joueur découvre : `suivante` attend que le paysage qu'elle cache soit
   * peint, puis remplace `montree` en un fondu commencé à `a`.
   */
  readonly brume: { montree: Masque | null; suivante: { masque: Masque; zone: Boite; depuis: number } | null; a: number | null } = { montree: null, suivante: null, a: null };

  /** Finesse montrée : la même sur tout l'écran. Sol (demandé, montré), objets, forêts. */
  readonly sol = { voulu: 0, montre: 0 };
  palierMontre = 0;
  palierForet = 0;
  /** Objets à l'écran dont l'image fine n'est pas encore là. */
  retards = 0;
  /** Vue lointaine : niveau montré, et le précédent le temps d'un fondu. */
  readonly ancienne = { montre: 0, avant: 0, a: 0 };

  /**
   * Choses déjà montrées. Une nouvelle venue à l'écran attend les autres : le contenu d'une vue entre d'un seul fondu,
   * au plus tard après `PATIENCE_VUE`, et une clôture n'est jamais montrée sans ses portails.
   */
  readonly montrees = new Set<string>();
  attenteDepuis: number | null = null;
  /** On arrive sur une vue neuve : elle se compose derrière un sol grossier, et paraît d'un coup. */
  arrivee = true;
  /** Vitesse de la caméra (m/s), pour préparer ce qui vient. */
  readonly elan = { x: 0, y: 0, cx: 0, cy: 0, a: 0 };

  constructor(
    readonly carte: Carte,
    outils: Atelier3D,
    sources: Sources,
    obtenir: Obtenir,
    jour: number,
  ) {
    this.saisons = new Saisons(situer(jour));
    this.cote = carte.cote;
    this.pavage = new Pavage(carte.cote, String(++numero), sources, carte);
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
