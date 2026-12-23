/** Mesure de vitesse et réglage automatique de la finesse. Aucun écran ici : tout se teste seul. */

export interface Diagnostic {
  /** Images par seconde, sur les deux dernières secondes environ. */
  ips: number;
  /** Images réellement dessinées par seconde : au repos, bien moins que `ips`. */
  dessinees: number;
  /** Temps de calcul du moteur par image, en ms : moyenne et pire cas récents (hors carte graphique). */
  msMoyen: number;
  msPire: number;
  /** Plus long écart récent entre deux images, en ms. */
  ecartPire: number;
  images: number;
  memoireMo: number;
  /** Demandes de fabrication en attente ou en cours. */
  enAttente: number;
  ouvriers: number;
  /** Temps moyen de fabrication d'une demande, ms. */
  fabricationMs: number;
  /** Entre la modification d'un objet et son affichage, ms. */
  retardGesteMs: number;
  /** Pixels de canevas par pixel CSS. */
  densite: number;
  objets: number;
  appels: number;
  /** Blocs de carte en mémoire, et nombre qu'on s'autorise à peindre par image. */
  blocs: number;
  blocsParImage: number;
  /** 'webgl2', ou 'secours' : rendu lent de référence, faute de WebGL 2. */
  mode: 'webgl2' | 'secours';
  erreurs: string[];
}

const N = 120;

export class Chronometre {
  private readonly ecarts: number[] = [];
  private readonly couts: number[] = [];
  private avant = 0;
  private readonly dessins: number[] = [];

  /** Début d'une image. Une longue pause (onglet caché) ne compte pas. Renvoie l'écart avec la précédente, ou 0. */
  debut(t: number): number {
    const e = this.avant ? t - this.avant : 0;
    this.avant = t;
    if (e <= 0 || e > 1000) return 0;
    this.ecarts.push(e);
    if (this.ecarts.length > N) this.ecarts.shift();
    return e;
  }
  /** Fin d'une image dessinée, commencée à l'heure `t`. */
  fin(cout: number, t = 0): void {
    this.dessins.push(t);
    if (this.dessins.length > N) this.dessins.shift();
    this.couts.push(cout);
    if (this.couts.length > N) this.couts.shift();
  }
  lire(maintenant = 0): Pick<Diagnostic, 'ips' | 'dessinees' | 'msMoyen' | 'msPire' | 'ecartPire'> {
    const somme = (l: number[]): number => l.reduce((a, b) => a + b, 0);
    const recents = this.dessins.filter((t) => maintenant - t < 2000);
    return {
      dessinees: recents.length / 2,
      ips: this.ecarts.length ? (1000 * this.ecarts.length) / somme(this.ecarts) : 0,
      msMoyen: this.couts.length ? somme(this.couts) / this.couts.length : 0,
      msPire: Math.max(0, ...this.couts),
      ecartPire: Math.max(0, ...this.ecarts),
    };
  }
}

/** Part de la densité demandée réellement utilisée. */
export const NIVEAUX = [1, 0.85, 0.7, 0.58, 0.5] as const;

/**
 * Baisse la finesse quand le débit chute, la remonte quand il est bon depuis un moment.
 * Une remontée qui échoue double l'attente avant la suivante, pour ne pas osciller sans fin.
 */
export class Finesse {
  private rang = 0;
  private lent = 0;
  private n = 0;
  private somme = 0;
  private bonDepuis = 0;
  private attente = 4000;
  private monteeA = -Infinity;

  get part(): number {
    return NIVEAUX[this.rang]!;
  }

  /** `ecart` : ms depuis l'image précédente. Vrai si la finesse vient de changer. */
  noter(ecart: number, t: number): boolean {
    if (ecart <= 0) return false;
    this.n++;
    this.somme += ecart;
    if (this.n < 12) return false;
    const moyen = this.somme / this.n;
    this.n = this.somme = 0;
    if (moyen > 20.5) {
      this.bonDepuis = t;
      // Trois mesures lentes de suite : un simple à-coup ne compte pas.
      if (++this.lent < 3 || this.rang >= NIVEAUX.length - 1) return false;
      this.lent = 0;
      if (t - this.monteeA < 5000) this.attente = Math.min(64000, this.attente * 2);
      // Débit effondré : inutile de descendre marche par marche.
      this.rang = Math.min(NIVEAUX.length - 1, this.rang + (moyen > 30 ? 2 : 1));
      return true;
    }
    this.lent = 0;
    if (moyen > 17.6) this.bonDepuis = t;
    if (this.rang > 0 && t - this.bonDepuis > this.attente) {
      this.rang--;
      this.monteeA = this.bonDepuis = t;
      return true;
    }
    return false;
  }
}
