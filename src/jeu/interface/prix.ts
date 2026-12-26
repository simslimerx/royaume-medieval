import { type Addition, coutsDe } from '../../catalogue/couts';
import type { EntreeCatalogue } from '../../catalogue/index';
import { noterIncident } from './incidents';

/** Prix d'une fiche, ou rien si sa recette manque : la fiche se montre alors sans encadré. */
export function prixDe(e: EntreeCatalogue): readonly Addition[] {
  try {
    return coutsDe(e);
  } catch (erreur) {
    noterIncident(`Prix de ${e.nom} : ${String(erreur)}`);
    return [];
  }
}
