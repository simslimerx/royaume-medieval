import { HABITS, type IdHabit, type IdPorte, PORTABLES, type Place } from './donnees/habits';

/** Ce que la partie retient du rôle des meubles. Aucun import du modèle ici : la sauvegarde lit ce fichier. */
export interface EtatRoles {
  /** Pas où ces règles se sont allumées dans ce pays. */
  readonly depuis: number;
  /** Le dernier bain de chacun : quand, et combien il protège (`FicheBain.sain`). */
  readonly bains?: Readonly<Record<string, { readonly pas: number; readonly sain: number }>>;
  /** Avant le chapitre 6 : le pas où le manteau de chacun serait usé. `activerRoles` en fait des `fourres`. */
  readonly manteaux?: Readonly<Record<string, number>>;
  /** L'habit de chacun (`habits.ts`). Absent : personne n'en a reçu. Il ne s'use pas. */
  readonly habits?: Readonly<Record<string, IdHabit>>;
  /** Le manteau de fourrure que porte chacun, par-dessus son habit. */
  readonly fourres?: Readonly<Record<string, 'manteaux'>>;
  /** Ce que chacun porte aux autres places (`PLACES`) : la tête aujourd'hui, les bijoux ensuite. */
  readonly parures?: Readonly<Record<string, Parure>>;
  /** L'habit au niveau des gens (`tenue.ts`). Absent : la règle n'est pas entrée dans ce pays. */
  readonly tenue?: EtatTenue;
  /** Ce que l'entrée des règles a donné, et que l'on a encore : hors de l'avoir (`avoir.ts`), pour qu'une mise à jour ne fasse monter ni de niveau ni de rang. */
  readonly dons?: Readonly<Partial<Record<IdPorte, number>>>;
  /** La dernière veillée en musique : quand, et dans quelles maisons. */
  readonly veillee?: { readonly pas: number; readonly maisons: readonly string[] };
}
export type Parure = Readonly<Partial<Record<Exclude<Place, 'habit' | 'manteau'>, IdPorte>>>;
export interface EtatTenue {
  /** Pas où la règle est entrée ici. */
  readonly depuis: number;
  /** Des habits ont été offerts ce jour-là. */
  readonly offert?: true;
  /** L'estime perdue dans une saison à cause de l'habit : laquelle (depuis le premier jour), combien, et le pas de la dernière fois. */
  readonly saison?: number;
  readonly perdu?: number;
  readonly dernier?: number;
  /** Qui l'a remarqué, et quel jour. */
  readonly vus?: Readonly<Record<string, number>>;
}
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const relireTenue = (t: Record<string, unknown>, depuis: number): EtatTenue => ({
  depuis, ...(t['offert'] === true && { offert: true as const }), ...(nombre(t['saison']) && { saison: t['saison'] }), ...(nombre(t['perdu']) && { perdu: t['perdu'] }), ...(nombre(t['dernier']) && { dernier: t['dernier'] }),
  ...(objet(t['vus']) && { vus: Object.fromEntries(Object.entries(t['vus']).filter((x): x is [string, number] => nombre(x[1]))) }),
});
/** Null : ce pays n'a pas ces règles, ou ce qu'on a lu n'en est pas ; l'ouverture du pays les rallumera. */
export function relireRoles(v: unknown): EtatRoles | null {
  if (!objet(v) || !nombre(v['depuis'])) return null;
  const { bains, manteaux, fourres, parures, habits, tenue, dons, veillee: s } = v;
  return {
    depuis: Math.floor(v['depuis']),
    ...(objet(bains) && { bains: Object.fromEntries(Object.entries(bains).flatMap(([id, b]) => (objet(b) && nombre(b['pas']) ? [[id, { pas: b['pas'], sain: nombre(b['sain']) ? Math.max(1, b['sain']) : 1 }]] : []))) }),
    ...(objet(manteaux) && { manteaux: Object.fromEntries(Object.entries(manteaux).flatMap(([id, n]) => (nombre(n) ? [[id, n]] : []))) }),
    ...(objet(fourres) && { fourres: Object.fromEntries(Object.entries(fourres).flatMap(([id, o]) => (o === 'manteaux' ? [[id, o]] : []))) }),
    ...(objet(parures) && { parures: Object.fromEntries(Object.entries(parures).flatMap(([id, l]) => (objet(l) ? [[id, Object.fromEntries(Object.entries(l).filter(([place, o]) => typeof o === 'string' && Object.hasOwn(PORTABLES, o) && PORTABLES[o as IdPorte].place === place)) as Parure]] : []))) }),
    ...(objet(habits) && { habits: Object.fromEntries(Object.entries(habits).flatMap(([id, h]) => (typeof h === 'string' && Object.hasOwn(HABITS, h) ? [[id, h as IdHabit]] : []))) }),
    ...(objet(tenue) && nombre(tenue['depuis']) && { tenue: relireTenue(tenue, tenue['depuis']) }),
    ...(objet(dons) && { dons: Object.fromEntries(Object.entries(dons).filter((x): x is [IdPorte, number] => Object.hasOwn(PORTABLES, x[0]) && nombre(x[1]) && x[1] > 0)) }),
    ...(objet(s) && nombre(s['pas']) && Array.isArray(s['maisons']) && { veillee: { pas: s['pas'], maisons: s['maisons'].filter((x): x is string => typeof x === 'string') } }),
  };
}
