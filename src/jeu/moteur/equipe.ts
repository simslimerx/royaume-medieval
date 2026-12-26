import Ouvrier from './ouvrier?worker&inline';

/**
 * Les ouvriers. Un ouvrier neuf peint trois à quatre fois moins vite pendant ses trente premières tuiles, le temps que
 * le navigateur compile le dessin : on les prépare donc pendant que la carte se fabrique, avant que quelqu'un attende.
 */

/** Un cœur pour la page, un pour la carte graphique ; au-delà de trois ouvriers, la mémoire coûte plus que le temps gagné. */
export const nombreOuvriers = (coeurs = navigator.hardwareConcurrency || 4): number => Math.max(1, Math.min(3, coeurs - 2));

const libres: Worker[] = [];

/** Un ouvrier déjà prêt s'il y en a un, sinon un neuf. */
export function embaucher(): { w: Worker; pret: boolean } {
  const w = libres.shift();
  return w ? { w, pret: true } : { w: new Ouvrier(), pret: false };
}

/** Garde un ouvrier pour le prochain moteur. */
export function garder(w: Worker): void {
  w.onmessage = w.onerror = null;
  if (libres.length < 3) libres.push(w);
  else w.terminate();
}

/** Moteurs en service : leurs ouvriers s'échauffent aussi. */
export const enService = new Set<{ chauffer(): void }>();
