/** Racheter une parcelle vendue : le jeu conseille un prix, le joueur offre ce qu'il veut, la famille accepte ou refuse. Des règles pures. */
export const RACHAT = {
  /** Ce qu'ils demandent de plus par année passée là, et au plus (parts de la valeur). */
  parAn: 0.05,
  auPlus: 0.3,
  /** Contents d'y vivre, ils y tiennent davantage. */
  contents: { bonheur: 70, part: 0.1 },
  /** Refusés, on peut leur redemander après tant de jours. */
  redemander: 12,
} as const;

/** `valeur` : la terre et ce qu'ils y ont bâti, au prix du jeu. Le prix conseillé est aussi le plus bas qu'ils acceptent. */
export function prixConseille(valeur: number, annees: number, bonheur: number): number {
  const plus = Math.min(RACHAT.auPlus, Math.max(0, Math.floor(annees)) * RACHAT.parAn) + (bonheur >= RACHAT.contents.bonheur ? RACHAT.contents.part : 0);
  return Math.max(1, Math.ceil(valeur * (1 + plus) - 1e-9));
}
/** Ce que devient l'offre. `bourse` : les pièces du joueur. */
export function repondreRachat(offre: number, conseille: number, bourse: number, joursDepuisRefus: number | null): { oui: true } | { oui: false; raison: string } {
  if (joursDepuisRefus !== null && joursDepuisRefus < RACHAT.redemander) { const n = Math.ceil(RACHAT.redemander - joursDepuisRefus); return { oui: false, raison: `Ils viennent de refuser : redemande dans ${n} jour${n > 1 ? 's' : ''}.` }; }
  if (offre > bourse) return { oui: false, raison: `Tu n’as que ${bourse} pièces.` };
  return offre >= conseille ? { oui: true } : { oui: false, raison: 'Ils refusent : c’est moins que ce qu’elle vaut pour eux.' };
}
