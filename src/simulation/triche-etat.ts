import type { Personne, Simulation } from './contrat';

/**
 * La triche (décision du créateur, 29 décembre) : pour essayer. Tout tient dans `simulation.triche`. Absent : on n'y a jamais touché, et rien ne se
 * calcule. Présent sans `allumee` : on a triché dans ce pays, c'est éteint ; seul le souvenir reste.
 */
export interface EtatTriche {
  readonly allumee?: true;
  /** Combien de fois plus vite travaille le personnage du joueur. Absent : comme tout le monde. */
  readonly vite?: Allure;
  /** Ses ouvriers aussi. */
  readonly ouvriers?: true;
  /** Son personnage n'a plus de besoins. */
  readonly sansBesoins?: true;
  /** Ses gens et ses bêtes non plus. */
  readonly gensSansBesoins?: true;
}
export const ALLURES_TRICHE = [5, 10, 20] as const;
export type Allure = (typeof ALLURES_TRICHE)[number];
/** On ne marche pas plus de trois fois plus vite : au-delà, on ne se suit plus des yeux. */
export const MARCHE_TRICHE = 3;

export function relireTriche(v: unknown): EtatTriche | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const b = v as Record<string, unknown>;
  const vite = ALLURES_TRICHE.find((x) => x === b['vite']);
  return {
    ...(b['allumee'] === true && { allumee: true as const }), ...(vite && { vite }), ...(b['ouvriers'] === true && { ouvriers: true as const }),
    ...(b['sansBesoins'] === true && { sansBesoins: true as const }), ...(b['gensSansBesoins'] === true && { gensSansBesoins: true as const }),
  };
}
type Avec = Pick<Simulation, 'triche'> | undefined;
/** Combien de fois plus vite il travaille. */
export function elanDe(sim: Avec, p: Pick<Personne, 'statut'>): number {
  const t = sim?.triche;
  return t?.allumee && t.vite && (p.statut === 'joueur' || (p.statut === 'solde' && t.ouvriers)) ? t.vite : 1;
}
/** Et combien de fois plus vite il marche. */
export const foulee = (sim: Avec, p: Pick<Personne, 'statut'>): number => (sim?.triche ? Math.min(MARCHE_TRICHE, elanDe(sim, p)) : 1);
/** Ni faim, ni soif, ni sommeil, ni froid, ni fatigue. */
export function sansBesoins(sim: Avec, p: Pick<Personne, 'statut'>): boolean {
  const t = sim?.triche;
  return !!t?.allumee && ((p.statut === 'joueur' && !!t.sansBesoins) || (p.statut === 'solde' && !!t.gensSansBesoins));
}
export const betesSansBesoins = (sim: Avec): boolean => !!sim?.triche?.allumee && !!sim.triche.gensSansBesoins;
/** Rassasié, reposé, au chaud, en pleine santé. */
export const comble = <P extends Pick<Personne, 'besoins' | 'sante'>>(p: P): P => ({ ...p, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0, ...(p.besoins.soif !== undefined && { soif: 0 }) }, sante: 1 });
