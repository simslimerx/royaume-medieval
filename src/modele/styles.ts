import { OUVERTURES, PORTES } from '../donnees/ouvertures';
import type { Ouverture } from './plan';

/** Styles de portes et de fenêtres : les modèles de `src/donnees/ouvertures.ts`. */
const modele = (style: string) => (Object.hasOwn(OUVERTURES, style) ? OUVERTURES[style] : undefined);

/** Type d'ouverture auquel ce style s'applique, ou null si le style est inconnu. */
export const typeDuStyle = (style: string): Ouverture['type'] | null => modele(style)?.type ?? null;

/** Largeur conseillée pour un style (m), à défaut de celle demandée par l'appelant. */
export const largeurDuStyle = (style: string | undefined): number | undefined => (style === undefined ? undefined : modele(style)?.largeur);

/** Ce modèle est-il un portillon, fait pour un muret et pour lui seul ? */
export function estPortillon(style: string | undefined): boolean {
  const m = style === undefined ? undefined : modele(style);
  return m?.type === 'porte' && !!m.muret;
}
/** Porte de maison qui remplace un portillon quand son muret devient un mur plein : la meilleure de son niveau ou d'en dessous. */
export function porteOrdinaire(portillon: string): string {
  const niveau = modele(portillon)?.niveau ?? 1;
  const portes = Object.values(PORTES).sort((a, b) => a.niveau - b.niveau);
  return (portes.filter((p) => p.niveau <= niveau).pop() ?? portes[0]!).id;
}

/** Réparation à la lecture d'une sauvegarde. */
export const PORTILLON_DEVENU = 'Un portillon hors d’un muret est devenu une porte.';
export const PORTILLON_HORS_MURET = 'Un portillon se pose dans un muret.';
/** Phrase de refus, ou null si ce style convient à ce type d'ouverture. `muret` : l'ouverture est dans un muret. */
export function erreurStyle(type: Ouverture['type'], style: string, muret = false): string | null {
  const attendu = typeDuStyle(style);
  if (!attendu) return 'Ce style n’existe pas.';
  if (attendu === type) return estPortillon(style) && !muret ? PORTILLON_HORS_MURET : null;
  return attendu === 'porte' ? 'Ce style est celui d’une porte, pas d’une fenêtre.' : 'Ce style est celui d’une fenêtre, pas d’une porte.';
}
