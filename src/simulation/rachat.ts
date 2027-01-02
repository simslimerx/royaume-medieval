/** Racheter une parcelle vendue : le prix que le jeu conseille. Ce que la famille répond est dans `acceptation.ts`. */
export const RACHAT = {
  /** Ce qu'ils demandent de plus par année passée là, et au plus (parts de la valeur). */
  parAn: 0.05,
  auPlus: 0.3,
  /** Contents d'y vivre, ils y tiennent davantage. */
  contents: { bonheur: 70, part: 0.1 },
  /** Refusés, on peut leur redemander après tant de jours. */
  redemander: 12,
} as const;

/** `valeur` : la terre et ce qu'ils y ont bâti, au prix du jeu. */
export function prixConseille(valeur: number, annees: number, bonheur: number): number {
  const plus = Math.min(RACHAT.auPlus, Math.max(0, Math.floor(annees)) * RACHAT.parAn) + (bonheur >= RACHAT.contents.bonheur ? RACHAT.contents.part : 0);
  return Math.max(1, Math.ceil(valeur * (1 + plus) - 1e-9));
}
