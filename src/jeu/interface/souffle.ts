import { DUREE_JOUR_S, type Horloge } from '../contrat';
import { ALLURES } from '../../modele/horloge';

/**
 * Le temps va aussi vite que la machine le permet, jamais plus. À ×10, une grande ville peut demander plus de calcul qu'une image n'en
 * laisse : on fait alors passer moins de minutes de jeu à chaque image. Aucune n'est sautée, ni calculée autrement ; elles viennent
 * seulement moins vite, et l'écran reste fluide.
 */

/** Millisecondes de calcul que l'on s'accorde par image quand le temps court. */
const BUDGET = 14;
/** Minutes de jeu par image que l'on accorde toujours : ce que ×5 demandait déjà au pire (une image de 0,1 s). ×1 à ×5 ne changent donc pas. */
export const MINUTES_SURES = 1.5;
/** Secondes réelles que dure une minute de jeu à ×1. */
const SECONDE_PAR_MINUTE = DUREE_JOUR_S / 1440;

/** Minutes de jeu entières commencées entre deux instants : autant de pas de la simulation. */
export const minutesEntre = (a: Horloge, b: Horloge): number => ((b.jour ?? 0) - (a.jour ?? 0)) * 1440 + Math.floor(b.heure * 60 + 1e-6) - Math.floor(a.heure * 60 + 1e-6);

export class Souffle {
  /** Coût d'une minute de jeu, ms, lissé : une minute plus lourde (l'heure juste) ne freine pas tout. */
  private cout = 0;
  /** Les secondes réelles à faire vivre pour cette image. */
  tenir(dt: number, vitesse: Horloge['vitesse']): number {
    const allure = ALLURES[vitesse];
    if (!allure || !this.cout) return dt;
    return Math.min(dt, (Math.max(MINUTES_SURES, BUDGET / this.cout) * SECONDE_PAR_MINUTE) / allure);
  }
  noter(minutes: number, ms: number): void {
    if (minutes > 0) this.cout += (ms / minutes - this.cout) * (this.cout ? 0.1 : 1);
  }
}
