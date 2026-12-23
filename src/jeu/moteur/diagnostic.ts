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
  /**
   * Images par seconde que l'écran et le navigateur accordent (30, 60, 90, 120…), mesurées quand le moteur ne fait rien ;
   * 0 tant qu'on l'ignore. À 30, l'appareil est plafonné (économie d'énergie) : ce n'est pas le jeu qui peine.
   */
  cadenceEcran: number;
  /** Images de l'écran manquées pendant que le moteur dessinait, parmi les 120 dernières. */
  manquees: number;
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
/** Durée visée d'une image : on ne sacrifie rien pour dépasser 60 images par seconde. */
export const PERIODE_VISEE = 1000 / 60;
/** Cadences d'écran usuelles. */
const CADENCES = [24, 30, 40, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240] as const;
const mediane = (l: readonly number[]): number => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;

export class Chronometre {
  private readonly ecarts: number[] = [];
  private readonly couts: number[] = [];
  private avant = 0;
  private readonly dessins: number[] = [];
  /** Écarts qui suivent une image où le moteur n'a rien dessiné : la cadence de l'écran, toute nue. */
  private readonly vides: number[] = [];
  /** Écarts qui suivent une image dessinée. */
  private readonly pleins: number[] = [];
  private dessinait = false;

  /** Début d'une image. Une longue pause (onglet caché) ne compte pas. Renvoie l'écart avec la précédente, ou 0. */
  debut(t: number): number {
    const e = this.avant ? t - this.avant : 0;
    this.avant = t;
    const { dessinait } = this;
    this.dessinait = false;
    if (e > 1000) {
      // La page était cachée : l'écran ou le mode d'énergie a pu changer.
      this.vides.length = this.pleins.length = 0;
    }
    if (e <= 0 || e > 1000) return 0;
    const l = dessinait ? this.pleins : this.vides;
    l.push(e);
    if (l.length > (dessinait ? N : 30)) l.shift();
    this.ecarts.push(e);
    if (this.ecarts.length > N) this.ecarts.shift();
    return e;
  }
  /** Fin d'une image dessinée, commencée à l'heure `t`. */
  fin(cout: number, t = 0): void {
    this.dessinait = true;
    this.dessins.push(t);
    if (this.dessins.length > N) this.dessins.shift();
    this.couts.push(cout);
    if (this.couts.length > N) this.couts.shift();
  }
  /** Temps entre deux images de l'écran, ms ; 0 tant qu'on l'ignore. */
  get periode(): number {
    if (this.vides.length < 10) return 0;
    let p = mediane(this.vides);
    // Certains écrans accélèrent sous le doigt : si l'on dessine plus vite qu'au repos, c'est cette cadence qui compte.
    if (this.pleins.length >= 10) p = Math.min(p, mediane(this.pleins.slice(-20)));
    const ips = CADENCES.reduce((m, c) => (Math.abs(c - 1000 / p) < Math.abs(m - 1000 / p) ? c : m));
    return 1000 / ips;
  }
  lire(maintenant = 0): Pick<Diagnostic, 'ips' | 'dessinees' | 'msMoyen' | 'msPire' | 'ecartPire' | 'cadenceEcran' | 'manquees'> {
    const somme = (l: number[]): number => l.reduce((a, b) => a + b, 0);
    const { periode } = this;
    const recents = this.dessins.filter((t) => maintenant - t < 2000);
    return {
      dessinees: recents.length / 2,
      ips: this.ecarts.length ? (1000 * this.ecarts.length) / somme(this.ecarts) : 0,
      msMoyen: this.couts.length ? somme(this.couts) / this.couts.length : 0,
      msPire: Math.max(0, ...this.couts),
      cadenceEcran: periode ? Math.round(1000 / periode) : 0,
      manquees: periode ? this.pleins.reduce((n, e) => n + Math.max(0, Math.round(e / periode) - 1), 0) : 0,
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
  private periode = 0;

  get part(): number {
    return NIVEAUX[this.rang]!;
  }

  /** `ecart` : ms depuis l'image précédente ; `periode` : entre deux images de l'écran, 0 si inconnue. Un écran bridé à 30 n'est pas un appareil lent. Vrai si la finesse vient de changer. */
  noter(ecart: number, t: number, periode = 0): boolean {
    const p = Math.max(PERIODE_VISEE, periode);
    if (periode && this.periode && Math.abs(periode / this.periode - 1) > 0.2) {
      // Portable branché, économie d'énergie levée : on repart de la pleine finesse, sans rancune.
      const change = this.rang > 0;
      Object.assign(this, { rang: 0, lent: 0, n: 0, somme: 0, bonDepuis: t, attente: 4000, periode });
      return change;
    }
    if (periode) this.periode = periode;
    if (ecart <= 0) return false;
    this.n++;
    this.somme += ecart;
    if (this.n < 12) return false;
    const moyen = this.somme / this.n;
    this.n = this.somme = 0;
    if (moyen > p * 1.23) {
      this.bonDepuis = t;
      // Trois mesures lentes de suite : un simple à-coup ne compte pas.
      if (++this.lent < 3 || this.rang >= NIVEAUX.length - 1) return false;
      this.lent = 0;
      if (t - this.monteeA < 5000) this.attente = Math.min(20000, this.attente * 2);
      // Débit effondré : inutile de descendre marche par marche.
      this.rang = Math.min(NIVEAUX.length - 1, this.rang + (moyen > p * 1.8 ? 2 : 1));
      return true;
    }
    this.lent = 0;
    if (moyen > p * 1.055) this.bonDepuis = t;
    if (this.rang > 0 && t - this.bonDepuis > this.attente) {
      this.rang--;
      this.monteeA = this.bonDepuis = t;
      return true;
    }
    return false;
  }
}
