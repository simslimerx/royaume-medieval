import { type Climat, JOURS_ANNEE, JOURS_SAISON, SAISONS, type Saison } from '../carte/contrat';
import { climatPour } from '../carte/saisons';
import { EXTERIEUR } from '../donnees/exterieur';
import type { EntreeCatalogue } from './index';

export const NOMS_SAISONS: Readonly<Record<Saison, string>> = { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' };

/** Le climat au cœur d'une saison, de la deuxième année : l'hiver y a toute sa neige. */
export function climatDe(saison: Saison): Climat {
  const debut = SAISONS.slice(0, SAISONS.indexOf(saison)).reduce((s, x) => s + JOURS_SAISON[x], 0);
  return climatPour(JOURS_ANNEE + debut + JOURS_SAISON[saison] / 2);
}

/** Les fiches qui montrent les quatre saisons : arbres, potager, toits et terrains de la carte. */
export const changeAvecSaisons = (e: EntreeCatalogue): boolean =>
  e.source === 'terrain' || e.source === 'toit' || (e.source === 'exterieur' && (e.id === 'potager' || (EXTERIEUR as Readonly<Record<string, { categorie: string }>>)[e.id]?.categorie === 'arbre'));
