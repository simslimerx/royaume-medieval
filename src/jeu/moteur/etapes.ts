import type { Climat } from '../../carte/contrat';
import { JOURS_ANNEE, SAISONS } from '../../carte/contrat';
import { climatPour } from '../../carte/saisons';
import { GEL_PORTEUR } from '../../simulation/donnees/travaux';

/**
 * Le climat change sans cesse ; repeindre le monde à chaque instant est hors de prix. On ne peint donc que quinze
 * ÉTAPES de l'année, serrées là où tout change vite (chute des feuilles, première neige, dégel), et la carte graphique
 * mêle les deux étapes voisines. Une étape sert plusieurs jours, et se peint à l'avance pendant que rien ne presse.
 */

/**
 * Jour de chaque étape, dans une année ordinaire (l'hiver précédent finit de fondre au début du printemps). À 41,9 et 47,1,
 * le gel vaut 0,951 : la glace des rivières vient de se mettre à porter (`GEL_PORTEUR`), elle est blanche. À 41,6 et 47,4 elle est
 * encore, ou de nouveau, mince et sombre. On ne mêle pas ces deux glaces : l'une cède la place à l'autre au moment du seuil.
 */
const JOURS = [6, 12, 19, 26, 32, 36.5, 38, 39.5, 41, 41.6, 41.9, 47.1, 47.4, 48, 49.5] as const;
export const NB_ETAPES = JOURS.length;

export interface Etape {
  /** Rang dans l'année, de 0 (plein printemps) à 14 (dégel). */
  rang: number;
  cle: string;
  climat: Climat;
}

export const ETAPES: readonly Etape[] = JOURS.map((j, rang) => ({ rang, cle: `~${rang}`, climat: climatPour(JOURS_ANNEE + j) }));
/** Plein été, plein automne, plein hiver : de quoi mesurer la place qu'une chose prend dans l'année. */
export const ETAPES_EXTREMES: readonly Etape[] = [2, 4, 10].map((i) => ETAPES[i]!);

const ecart = (a: Climat, b: Climat): number =>
  SAISONS.reduce((s, q) => s + Math.abs(a.poids[q] - b.poids[q]), 0) / 2 + Math.abs(a.neige - b.neige) + Math.abs(a.gel - b.gel);

/** Entre quelles étapes se trouve un instant : `t` = part de la seconde, 0 à 1. */
export interface Moment {
  a: number;
  b: number;
  t: number;
}

export function situer(jour: number): Moment {
  const j = Math.max(0, Number.isFinite(jour) ? jour : 0);
  const dansAnnee = j % JOURS_ANNEE;
  // La toute première année commence en plein printemps, sans hiver derrière elle.
  if (j < JOURS[0]) return { a: 0, b: 1, t: 0 };
  const d = dansAnnee < JOURS[NB_ETAPES - 1]! - JOURS_ANNEE ? dansAnnee + JOURS_ANNEE : dansAnnee;
  let a = NB_ETAPES - 1;
  if (d >= JOURS[0]) for (a = 0; a < NB_ETAPES - 1 && JOURS[a + 1]! <= d; ) a++;
  const b = (a + 1) % NB_ETAPES;
  const c = climatPour(j);
  const [ga, gb] = [ETAPES[a]!.climat.gel >= GEL_PORTEUR, ETAPES[b]!.climat.gel >= GEL_PORTEUR];
  if (ga !== gb) {
    // Moins d'une demi-heure de jeu pour changer de glace : ce qu'on voit est ce qu'on peut traverser.
    const porte = Math.max(0, Math.min(1, 0.5 + (c.gel - GEL_PORTEUR) / 0.004));
    return { a, b, t: Math.round((gb ? porte : 1 - porte) * 1000) / 1000 };
  }
  const [da, db] = [ecart(c, ETAPES[a]!.climat), ecart(c, ETAPES[b]!.climat)];
  return { a, b, t: da + db < 1e-6 ? 0 : Math.round((da / (da + db)) * 1000) / 1000 };
}

/** Durée d'un fondu de rattrapage, d'une étape à une autre (ms). */
export const RATTRAPAGE = 900;
/** Crans du mélange : trop fins pour qu'on voie un bloc repeint avant son voisin. */
const CRANS = 24;

/**
 * Suit le climat à l'écran. Quand le temps coule, le mélange suit exactement. Quand on saute d'une date à l'autre, on
 * passe par l'étape la plus proche du but, dès qu'elle est peinte, en un fondu court, sans montrer celles d'entre deux.
 */
export class Saisons {
  a: number;
  b: number;
  private t = 0;
  private but: Moment;

  constructor(m: Moment) {
    this.but = m;
    this.a = m.t > 0.5 ? m.b : m.a;
    this.b = this.autre();
  }

  private poids(k: number): number {
    const { a, b, t } = this.but;
    return k === a ? 1 - t : k === b ? t : 0;
  }
  private vise(k: number): boolean {
    return k === this.but.a || k === this.but.b;
  }
  /** Étape à préparer maintenant. */
  private autre(): number {
    const { a, b, t } = this.but;
    if (this.a === a) return b;
    if (this.a === b) return a;
    return t > 0.5 ? b : a;
  }

  /** Part affichée de l'étape `b`. */
  get part(): number {
    return Math.round(this.t * CRANS) / CRANS;
  }
  /** D'un instant à l'autre, la glace des rivières change : la suite doit être prête avant l'heure. */
  get bascule(): boolean {
    return ETAPES[this.a]!.climat.gel >= GEL_PORTEUR !== ETAPES[this.b]!.climat.gel >= GEL_PORTEUR;
  }
  /** L'écran est loin de la date voulue : il faut se dépêcher. */
  get presse(): boolean {
    const cible = this.cible();
    return !this.vise(this.a) || (this.t > 0 && !this.vise(this.b)) || Math.abs(this.t - cible) > 0.12;
  }

  private cible(): number {
    if (!this.vise(this.b)) return 0;
    return this.vise(this.a) ? this.poids(this.b) : 1;
  }

  /** `pret` : l'étape `b` est entièrement peinte. */
  avancer(m: Moment, dt: number, pret: boolean): void {
    this.but = m;
    if (this.t === 0) {
      const autre = this.autre();
      if (autre !== this.b) {
        this.b = autre;
        return;
      }
      if (!pret) return;
    }
    const cible = this.cible();
    const pas = dt / RATTRAPAGE;
    this.t = Math.abs(cible - this.t) <= pas ? cible : this.t + Math.sign(cible - this.t) * pas;
    if (this.t >= 1) {
      this.a = this.b;
      this.t = 0;
      this.b = this.autre();
    }
  }
}
