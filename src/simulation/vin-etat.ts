/** Ce que la partie retient du vin. ABSENT tant qu'on n'en a ni pressé ni acheté. Aucun import du modèle ici : la sauvegarde lit ce fichier. */
export interface Millesime {
  /** L'année de sa vendange, ou celle où on l'a acheté. */
  readonly an: number;
  readonly quantite: number;
  /** Années passées à se bonifier ; en bouteille, une année en vaut deux. */
  readonly age: number;
}
export interface EtatVin {
  /** Pas du premier vin. */
  readonly depuis: number;
  /** À quel point la maison est à l'aise (1 à 6), revu chaque soir : autant l'avoir que le rang. Absent : pas encore un soir de passé, le rang seul. */
  readonly aisance?: number;
  /** Tout le vin du joueur, du plus vieux au plus jeune. */
  readonly millesimes: readonly Millesime[];
  /** De même pour ses bouteilles, en bouteilles. Absent : il n'en a jamais eu. */
  readonly bouteilles?: readonly Millesime[];
  /** Le dernier verre de chacun, et combien il en a bu sans boire d'eau. */
  readonly verres: Readonly<Record<string, { readonly pas: number; readonly sec?: number }>>;
}
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const annees = (v: unknown): Millesime[] => (Array.isArray(v) ? v : []).flatMap((x): Millesime[] => (objet(x) && nombre(x['an']) && nombre(x['quantite']) && x['quantite'] > 0 && nombre(x['age']) ? [{ an: x['an'], quantite: x['quantite'], age: x['age'] }] : []));
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireVin(v: unknown): EtatVin | undefined {
  if (!objet(v)) return undefined;
  const { depuis, millesimes, bouteilles, verres, aisance } = v;
  return {
    depuis: nombre(depuis) ? Math.floor(depuis) : 0, ...(nombre(aisance) && { aisance: Math.max(1, Math.min(6, Math.round(aisance))) }),
    millesimes: annees(millesimes), ...((l) => l.length > 0 && { bouteilles: l })(annees(bouteilles)),
    verres: objet(verres) ? Object.fromEntries(Object.entries(verres).flatMap(([id, x]) => (objet(x) && nombre(x['pas']) ? [[id, { pas: x['pas'], ...(nombre(x['sec']) && x['sec'] > 0 && { sec: x['sec'] }) }]] : []))) : {},
  };
}
