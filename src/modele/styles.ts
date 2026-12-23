import { OUVERTURES } from '../donnees/ouvertures';
import type { Ouverture } from './plan';

/** Styles de portes et de fenêtres : les modèles de `src/donnees/ouvertures.ts`. */
const modele = (style: string) => (Object.hasOwn(OUVERTURES, style) ? OUVERTURES[style] : undefined);

/** Type d'ouverture auquel ce style s'applique, ou null si le style est inconnu. */
export const typeDuStyle = (style: string): Ouverture['type'] | null => modele(style)?.type ?? null;

/** Largeur conseillée pour un style (m), à défaut de celle demandée par l'appelant. */
export const largeurDuStyle = (style: string | undefined): number | undefined => (style === undefined ? undefined : modele(style)?.largeur);

/** Phrase de refus, ou null si ce style convient à ce type d'ouverture. */
export function erreurStyle(type: Ouverture['type'], style: string): string | null {
  const attendu = typeDuStyle(style);
  if (!attendu) return 'Ce style n’existe pas.';
  if (attendu === type) return null;
  return attendu === 'porte' ? 'Ce style est celui d’une porte, pas d’une fenêtre.' : 'Ce style est celui d’une fenêtre, pas d’une porte.';
}
