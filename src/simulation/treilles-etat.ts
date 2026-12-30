/** Un rang de vigne (`treilles.ts`), en numéros de campagne (`vigne.ts`). ABSENT tant que personne n'y a mis la main. Aucun import du modèle ici : la sauvegarde lit ce fichier. */
export interface Treille {
  /** Le tracé. */
  readonly id: string;
  /** Campagne où il a été planté. Absente : il était déjà là, il donne. */
  readonly plantee?: number;
  /** La campagne dont parlent les deux nombres qui suivent : la part du rang déjà taillée, et déjà vendangée (0 à 1). */
  readonly an?: number;
  readonly taille?: number;
  readonly vendange?: number;
}
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireTreilles(v: unknown): readonly Treille[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const vus = new Set<string>();
  return v.flatMap((brut): Treille[] => {
    const x = (brut ?? {}) as Record<string, unknown>;
    if (typeof x['id'] !== 'string' || !x['id'] || vus.has(x['id'])) return [];
    vus.add(x['id']);
    const part = (k: 'taille' | 'vendange'): object => (nombre(x[k]) ? { [k]: Math.min(1, x[k]) } : {});
    return [{ id: x['id'], ...(nombre(x['plantee']) && { plantee: x['plantee'] }), ...(nombre(x['an']) && { an: x['an'], ...part('taille'), ...part('vendange') }) }];
  });
}
