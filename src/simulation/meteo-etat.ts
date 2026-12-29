/** Ce que la partie retient de la météo : presque rien. Le ciel, lui, se recalcule (`meteo-ciel.ts`). Aucun import du modèle ici : la sauvegarde lit ce fichier. */
export interface EtatMeteo {
  /** Pas où la météo s'est allumée dans ce pays : dix jours tranquilles à partir de là. */
  readonly depuis: number;
  /** Champs que le joueur veut couvrir de paille avant la gelée : heures faites, et si c'est couvert. Absent : aucun. */
  readonly paille?: Readonly<Record<string, { readonly fait: number; readonly pris?: true; readonly couvert?: true }>>;
  /** Où la foudre est tombée la dernière fois, et quel jour. */
  readonly foudre?: { readonly jour: number; readonly x: number; readonly y: number };
}
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Null : ce pays n'a pas de météo, ou ce qu'on a lu n'en est pas une ; l'ouverture du pays la rallumera. */
export function relireMeteo(v: unknown): EtatMeteo | null {
  if (!objet(v) || !nombre(v['depuis'])) return null;
  const f = v['foudre'];
  const paille = objet(v['paille']) ? Object.fromEntries(Object.entries(v['paille']).flatMap(([id, x]) => (objet(x) ? [[id, { fait: nombre(x['fait']) ? x['fait'] : 0, ...(x['pris'] === true && { pris: true as const }), ...(x['couvert'] === true && { couvert: true as const }) }]] : []))) : {};
  return { depuis: Math.floor(v['depuis']), ...(Object.keys(paille).length && { paille }), ...(objet(f) && nombre(f['jour']) && nombre(f['x']) && nombre(f['y']) && { foudre: { jour: f['jour'], x: f['x'], y: f['y'] } }) };
}
