export type Moment = 'jour' | 'nuit';

/** Même nom que dans le petit script en tête de `catalogue.html`, qui relit ce choix à l'ouverture. */
export const CLE_MOMENT = 'royaume-moment';

/** Moment choisi avant le premier affichage par le script en tête de page. */
export const momentAffiche = (): Moment => (document.documentElement.dataset.moment === 'nuit' ? 'nuit' : 'jour');

/** Habille la page et la barre du téléphone pour ce moment. */
export function habiller(moment: Moment): void {
  document.documentElement.dataset.moment = moment;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = meta.dataset[moment] ?? meta.content;
}

/** Retient le choix du visiteur ; sans stockage (navigation privée, cadre isolé), la page s'en passe. */
export function retenirMoment(moment: Moment): void {
  try {
    localStorage.setItem(CLE_MOMENT, moment);
  } catch {
    // Rien à faire : le choix vaut pour cette visite.
  }
}
