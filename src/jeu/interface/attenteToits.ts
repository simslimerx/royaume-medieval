import type { MoteurJeu } from '../moteur';

/**
 * Un toit qu'on ouvre attend que l'intérieur soit peint. Quand cela dure, le contour de la maison pulse : le toucher a bien compté.
 */

/** En dessous (ms), l'ouverture paraît immédiate : rien à montrer. */
export const DELAI_ATTENTE = 250;
const APPARITION = 300;
const PERIODE = 1300;

/**
 * Maisons dont le toit attend encore. Le moteur n'a pas de méthode pour le dire : on lit, sans jamais y toucher, la table où il
 * suit ses toits. Si elle change de forme, il n'y a simplement plus de contour. À remplacer dès qu'il offre `toitsEnAttente()`.
 */
export function toitsEnAttente(moteur: MoteurJeu): string[] {
  const { toits } = moteur as unknown as { toits?: unknown };
  return toits instanceof Map ? [...toits].flatMap(([id, o]) => (typeof id === 'string' && (o as { attente?: number } | null)?.attente ? [id] : [])) : [];
}

export class AttenteToits {
  private readonly depuis = new Map<string, number>();

  /** À chaque image : les maisons qui attendent en ce moment. `t` en ms. */
  suivre(ids: readonly string[], t: number): void {
    for (const id of this.depuis.keys()) if (!ids.includes(id)) this.depuis.delete(id);
    for (const id of ids) if (!this.depuis.has(id)) this.depuis.set(id, t);
  }
  /** Force du contour de chaque maison, de 0 à 1 ; vide tant que l'attente est courte. `calme` : sans mouvement. */
  pouls(t: number, calme = false): { id: string; force: number }[] {
    return [...this.depuis].flatMap(([id, t0]) => {
      const d = t - t0 - DELAI_ATTENTE;
      return d > 0 ? [{ id, force: Math.min(1, d / APPARITION) * (calme ? 0.8 : 0.6 - 0.4 * Math.cos((d / PERIODE) * 2 * Math.PI)) }] : [];
    });
  }
}
