/** Ce que l'état retient des sentiers tracés par les gens dans l'herbe, et sa relecture. À part des sentiers dans la neige (`pistes`, `trajets`), qui ne changent pas. */

/** Au plus tant de cases gardées. */
export const SENTIERS_MAX = 4000;
/**
 * Des paires qui se suivent dans une seule liste, pour que la sauvegarde reste légère : le numéro de la case (y × côté de la carte + x),
 * puis ce qu'elle compte de passages. Jamais deux fois la même case.
 */
export type CasesFoulees = readonly number[];
export interface EtatSentiers {
  /** L'herbe foulée, telle qu'on la voit : elle ne change qu'une fois par nuit. */
  readonly cases: CasesFoulees;
  /** Les passages du jour, pas encore comptés dans `cases`. */
  readonly jour: CasesFoulees;
}
export const HERBE_VIERGE: EtatSentiers = { cases: [], jour: [] };

/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireSentiers(v: unknown): EtatSentiers | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const paires = (l: unknown): number[] => {
    if (!Array.isArray(l)) return [];
    const res: number[] = [];
    const vues = new Set<number>();
    for (let i = 0; i + 1 < l.length && vues.size < SENTIERS_MAX; i += 2) {
      const [c, n] = [l[i] as unknown, l[i + 1] as unknown];
      if (!Number.isSafeInteger(c) || (c as number) < 0 || vues.has(c as number) || typeof n !== 'number' || !Number.isFinite(n) || n <= 0) continue;
      vues.add(c as number);
      res.push(c as number, n);
    }
    return res;
  };
  const b = v as Record<string, unknown>;
  return { cases: paires(b['cases']), jour: paires(b['jour']) };
}
