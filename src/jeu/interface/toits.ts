/** Maisons ouvertes en Regarder, retenues d'une visite à l'autre. À part de la sauvegarde : ce n'est qu'une façon de regarder. */
const CLE = 'royaume-toits';
/** Assez pour tous les pays et l'Atelier ; les plus anciens s'effacent. */
const MAX = 12;

type Memoire = [cle: string, maisons: string[]][];
function lire(): Memoire {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLE) ?? '[]');
    return Array.isArray(v) ? (v as Memoire).filter((x) => Array.isArray(x) && typeof x[0] === 'string' && Array.isArray(x[1])) : [];
  } catch {
    return [];
  }
}

export const lireToits = (cle: string): readonly string[] => lire().find(([k]) => k === cle)?.[1] ?? [];

export function ecrireToits(cle: string, maisons: Iterable<string>): void {
  try {
    const autres = lire().filter(([k]) => k !== cle);
    localStorage.setItem(CLE, JSON.stringify([[cle, [...maisons]], ...autres].slice(0, MAX)));
  } catch {
    // Sans stockage, les toits se retiennent le temps de la visite.
  }
}
