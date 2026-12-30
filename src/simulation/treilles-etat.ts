/**
 * La vigne, PAR MÈTRE DE TERRAIN et jamais par tracé : effacer un rang et le retracer au même endroit, le raccourcir ou en poser un autre dessus n'y
 * change rien. Aucun import du modèle ici : la sauvegarde lit ce fichier. Numéros de campagne : `vigne.ts`.
 */
export interface BoutDeRang { readonly a: { readonly x: number; readonly y: number }; readonly b: { readonly x: number; readonly y: number } }
export interface Ceps extends BoutDeRang {
  /** Campagne où le joueur les a plantés. Absente : ils étaient déjà là. */
  readonly an?: number;
  /** Une ancienne partie les avait serrés contre un autre rang : ils restent là, pour le coup d'œil, et ne donnent rien. */
  readonly serre?: true;
  /** Pas depuis lequel plus aucun rang n'en veut : arrachés quelques heures après. */
  readonly ote?: number;
}
export interface EtatTreilles {
  /** Les ceps en terre. Absent : tous les rangs debout sont de vieux rangs. Sans objet quand les tracés se bâtissent au mètre (`Simulation.ouvrages`). */
  readonly ceps?: readonly Ceps[];
  /** La campagne dont parlent les deux listes : ce qui est déjà taillé, et déjà vendangé. */
  readonly an?: number;
  readonly taille?: readonly BoutDeRang[];
  readonly vendange?: readonly BoutDeRang[];
}
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const point = (v: unknown): v is { x: number; y: number } => objet(v) && nombre(v['x']) && nombre(v['y']);
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireTreilles(v: unknown): EtatTreilles | undefined {
  if (!objet(v)) return undefined;
  const bouts = (l: unknown): Ceps[] => (Array.isArray(l) ? l : []).flatMap((x): Ceps[] => (objet(x) && point(x['a']) && point(x['b']) ? [{ a: { x: x['a'].x, y: x['a'].y }, b: { x: x['b'].x, y: x['b'].y }, ...(nombre(x['an']) && { an: x['an'] }), ...(x['serre'] === true && { serre: true as const }), ...(nombre(x['ote']) && { ote: x['ote'] }) }] : []));
  const seuls = (l: unknown): BoutDeRang[] => bouts(l).map(({ a, b }) => ({ a, b }));
  return { ...(Array.isArray(v['ceps']) && { ceps: bouts(v['ceps']) }), ...(nombre(v['an']) && { an: v['an'], taille: seuls(v['taille']), vendange: seuls(v['vendange']) }) };
}
