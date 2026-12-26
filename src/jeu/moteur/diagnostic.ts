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
/** Le quart le plus court : sous la charge, des images manquent, mais aucune n'arrive en avance sur l'écran. */
const quartCourt = (l: readonly number[]): number => [...l].sort((a, b) => a - b)[l.length >> 2] ?? 0;
/** L'heure de l'image selon le navigateur, calée sur l'écran. `performance.now()` dépend de ce que la page a fait avant nous. */
export const heureImage = (): number => {
  const t = typeof document === 'undefined' ? null : document.timeline?.currentTime;
  return typeof t === 'number' && t > 0 ? t : performance.now();
};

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
      this.vides.length = this.pleins.length = this.cadence = this.fois = 0;
    }
    if (e <= 0 || e > 1000) return 0;
    const l = dessinait ? this.pleins : this.vides;
    l.push(e);
    if (l.length > (dessinait ? N : 30)) l.shift();
    this.ecarts.push(e);
    if (this.ecarts.length > N) this.ecarts.shift();
    if (++this.lus % 8 === 0) this.estimer();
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
  private lus = 0;
  private cadence = 0;
  private candidate = 0;
  private fois = 0;
  /** Une nouvelle cadence doit se confirmer trois fois : un à-coup ne change pas l'écran. */
  private estimer(): void {
    if (this.vides.length < 10) return;
    let p = quartCourt(this.vides);
    // Certains écrans accélèrent sous le doigt : si l'on dessine plus vite qu'au repos, c'est cette cadence qui compte.
    if (this.pleins.length >= 10) p = Math.min(p, quartCourt(this.pleins.slice(-24)));
    const ips = CADENCES.reduce((m, c) => (Math.abs(Math.log((c * p) / 1000)) < Math.abs(Math.log((m * p) / 1000)) ? c : m));
    this.fois = ips === this.candidate ? this.fois + 1 : 1;
    this.candidate = ips;
    if (!this.cadence || this.fois >= 3) this.cadence = ips;
  }
  /** Temps entre deux images de l'écran, ms ; 0 tant qu'on l'ignore. */
  get periode(): number {
    return this.cadence ? 1000 / this.cadence : 0;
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

/** Au-delà de cette part de la période, la cadence n'est plus tenue (54 images par seconde sur un écran à 60). */
const TENU = 1.12;
/** Une remontée doit tenir ce nombre de mesures (12 images chacune) ; sinon elle a échoué. */
const EPREUVE = 25;

/**
 * Tenir la cadence d'abord : la finesse baisse dès qu'elle n'est plus tenue, et ne remonte que si elle l'est depuis un moment.
 * Rien ne dit la marge qui reste à l'appareil : une remontée est donc un essai. S'il échoue, l'attente triple avant le suivant,
 * pour ne pas osciller sans fin. Deux baisses de suite qui ne rendent pas l'image plus rapide étaient inutiles (l'appareil
 * peine ailleurs) : elles sont aussitôt annulées.
 */
export class Finesse {
  private rang = 0;
  private lent = 0;
  private n = 0;
  private somme = 0;
  private bonDepuis = 0;
  private attente = 4000;
  /** Mesures faites depuis la dernière remontée. */
  private depuisMontee = Infinity;
  private periode = 0;
  /** Baisse à l'essai : d'où l'on vient, et le débit d'avant. */
  private essai: { rang: number; moyen: number; pas: number } | null = null;
  private inutileJusque = -Infinity;

  get part(): number {
    return NIVEAUX[this.rang]!;
  }

  /** `ecart` : ms depuis l'image précédente ; `periode` : entre deux images de l'écran, 0 si inconnue. Un écran bridé à 30 n'est pas un appareil lent. Vrai si la finesse vient de changer. */
  noter(ecart: number, t: number, periode = 0): boolean {
    const p = Math.max(PERIODE_VISEE, periode);
    if (periode && this.periode && Math.abs(periode / this.periode - 1) > 0.2) {
      // Portable branché, économie d'énergie levée : on repart de la pleine finesse, sans rancune.
      const change = this.rang > 0;
      Object.assign(this, { rang: 0, lent: 0, n: 0, somme: 0, bonDepuis: t, attente: 4000, periode, essai: null, inutileJusque: -Infinity });
      return change;
    }
    if (periode) this.periode = periode;
    if (ecart <= 0) return false;
    this.n++;
    // Une image isolée très longue est un à-coup, pas un écran trop grand.
    this.somme += Math.min(ecart, 4 * p);
    if (this.n < 12) return false;
    const moyen = this.somme / this.n;
    this.n = this.somme = 0;
    this.depuisMontee++;
    if (this.essai) {
      // La première mesure suit le changement de taille : elle ne compte pas.
      if (++this.lent < 3) return false;
      const { rang, moyen: avant, pas } = this.essai;
      this.essai = null;
      this.lent = 0;
      if (moyen > p * TENU && moyen > avant * (pas > 1 ? 0.9 : 0.95)) {
        if (pas < 2 && this.rang < NIVEAUX.length - 1) {
          this.essai = { rang, moyen: avant, pas: 2 };
          this.rang++;
          return true;
        }
        this.rang = rang;
        this.bonDepuis = t;
        this.inutileJusque = t + 30000;
        return true;
      }
    }
    if (moyen > p * TENU) {
      this.bonDepuis = t;
      if (t < this.inutileJusque) return false;
      // Trois mesures lentes de suite : un simple à-coup ne compte pas.
      if (++this.lent < 3 || this.rang >= NIVEAUX.length - 1) return false;
      this.lent = 0;
      if (this.depuisMontee < EPREUVE) this.attente = Math.min(120000, this.attente * 3);
      // Débit effondré : inutile de descendre marche par marche.
      const pas = Math.min(NIVEAUX.length - 1 - this.rang, moyen > p * 1.8 ? 2 : 1);
      this.essai = { rang: this.rang, moyen, pas };
      this.rang += pas;
      return true;
    }
    this.lent = 0;
    if (moyen > p * 1.055) this.bonDepuis = t;
    if (this.rang > 0 && t - this.bonDepuis > this.attente) {
      this.rang--;
      this.bonDepuis = t;
      this.depuisMontee = 0;
      return true;
    }
    return false;
  }
}
