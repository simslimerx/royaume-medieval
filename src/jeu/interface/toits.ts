/** De petites listes retenues dans ce navigateur, une par partie, à part de la sauvegarde : ce n'est qu'une façon de regarder ou de ranger. */
/** Assez pour tous les pays et l'Atelier ; les plus anciens s'effacent. */
const MAX = 12;

type Memoire = [cle: string, liste: string[]][];
function retenir(nom: string): { lire(cle: string): readonly string[]; ecrire(cle: string, l: Iterable<string>): void } {
  const tout = (): Memoire => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(nom) ?? '[]');
      return Array.isArray(v) ? (v as Memoire).filter((x) => Array.isArray(x) && typeof x[0] === 'string' && Array.isArray(x[1])) : [];
    } catch {
      return [];
    }
  };
  return {
    lire: (cle) => tout().find(([k]) => k === cle)?.[1] ?? [],
    ecrire(cle, l) {
      try {
        localStorage.setItem(nom, JSON.stringify([[cle, [...l]], ...tout().filter(([k]) => k !== cle)].slice(0, MAX)));
      } catch {
        // Sans stockage, cela se retient le temps de la visite.
      }
    },
  };
}
/** Maisons ouvertes en Regarder, retenues d'une visite à l'autre. */
export const { lire: lireToits, ecrire: ecrireToits } = retenir('royaume-toits');
/** Un tracé attendait « Bâtir » quand la page s'est fermée. */
export const { lire: lireTrace, ecrire: ecrireTrace } = retenir('royaume-trace');
/** Les dernières cases de Construire dont on s'est servi. */
export const { lire: lireRecents, ecrire: ecrireRecents } = retenir('royaume-recents');
/** Ce que chaque pays n'a pas (`manques.ts`) : « lu », puis les gisements absents. */
export const { lire: lireManques, ecrire: ecrireManques } = retenir('royaume-manques');
