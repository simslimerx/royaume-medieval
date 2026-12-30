/** Un rang de vigne du jardin (`treilles.ts`), en numéros de campagne (`vigne.ts`). ABSENT tant que personne n'y a mis la main. Aucun import du modèle ici : la sauvegarde lit ce fichier. */
export interface Treille {
  /** Le tracé. */
  readonly id: string;
  /** Campagne où il a été planté. Absente : il était déjà là, il donne. */
  readonly plantee?: number;
  readonly taillee?: number;
  readonly vendangee?: number;
  /** L'ouvrage entamé, sa campagne et ses heures déjà faites. */
  readonly quoi?: 'tailler_vigne' | 'vendanger';
  readonly an?: number;
  readonly fait?: number;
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
    return [{
      id: x['id'], ...(nombre(x['plantee']) && { plantee: x['plantee'] }), ...(nombre(x['taillee']) && { taillee: x['taillee'] }), ...(nombre(x['vendangee']) && { vendangee: x['vendangee'] }),
      ...((x['quoi'] === 'tailler_vigne' || x['quoi'] === 'vendanger') && nombre(x['an']) && nombre(x['fait']) && { quoi: x['quoi'], an: x['an'], fait: x['fait'] }),
    }];
  });
}
