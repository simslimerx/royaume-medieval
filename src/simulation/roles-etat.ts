import { HABITS, type IdHabit } from './donnees/habits';

/** Ce que la partie retient du rôle des meubles. Aucun import du modèle ici : la sauvegarde lit ce fichier. */
export interface EtatRoles {
  /** Pas où ces règles se sont allumées dans ce pays. */
  readonly depuis: number;
  /** Le dernier bain de chacun : quand, et combien il protège (`FicheBain.sain`). */
  readonly bains?: Readonly<Record<string, { readonly pas: number; readonly sain: number }>>;
  /** Le manteau de fourrure de chacun : le pas où il sera usé. */
  readonly manteaux?: Readonly<Record<string, number>>;
  /** L'habit de chacun (`habits.ts`). Absent : personne n'en a reçu. Il ne s'use pas. */
  readonly habits?: Readonly<Record<string, IdHabit>>;
  /** La dernière veillée en musique : quand, et dans quelles maisons. */
  readonly veillee?: { readonly pas: number; readonly maisons: readonly string[] };
}
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Null : ce pays n'a pas ces règles, ou ce qu'on a lu n'en est pas ; l'ouverture du pays les rallumera. */
export function relireRoles(v: unknown): EtatRoles | null {
  if (!objet(v) || !nombre(v['depuis'])) return null;
  const { bains, manteaux, habits, veillee: s } = v;
  return {
    depuis: Math.floor(v['depuis']),
    ...(objet(bains) && { bains: Object.fromEntries(Object.entries(bains).flatMap(([id, b]) => (objet(b) && nombre(b['pas']) ? [[id, { pas: b['pas'], sain: nombre(b['sain']) ? Math.max(1, b['sain']) : 1 }]] : []))) }),
    ...(objet(manteaux) && { manteaux: Object.fromEntries(Object.entries(manteaux).flatMap(([id, n]) => (nombre(n) ? [[id, n]] : []))) }),
    ...(objet(habits) && { habits: Object.fromEntries(Object.entries(habits).flatMap(([id, h]) => (typeof h === 'string' && Object.hasOwn(HABITS, h) ? [[id, h as IdHabit]] : []))) }),
    ...(objet(s) && nombre(s['pas']) && Array.isArray(s['maisons']) && { veillee: { pas: s['pas'], maisons: s['maisons'].filter((x): x is string => typeof x === 'string') } }),
  };
}
