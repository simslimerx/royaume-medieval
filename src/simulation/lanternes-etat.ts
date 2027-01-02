/** Ce qu'il reste à brûler dans chaque lanterne entamée (`EtatDemeures.lanternes`). Absente : toutes pleines. */
export interface ResteLanterne {
  /** Le meuble. */
  readonly id: string;
  /** Heures qu'il lui reste à brûler ; 0 : vide. */
  readonly reste: number;
}
export type Lanternes = readonly ResteLanterne[];
/** Relit la liste ; ce qui est illisible est laissé, jamais d'erreur. */
export function relireLanternes(v: unknown): Lanternes | undefined {
  const vus = new Set<string>();
  const l = (Array.isArray(v) ? v : []).flatMap((b: unknown): ResteLanterne[] => {
    const { id, reste } = (typeof b === 'object' && b !== null ? b : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !id || vus.has(id) || typeof reste !== 'number' || !Number.isFinite(reste) || reste < 0) return [];
    vus.add(id);
    return [{ id, reste }];
  });
  return l.length ? l : undefined;
}
