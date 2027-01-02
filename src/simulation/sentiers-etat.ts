/** Ce que l'état retient des sentiers tracés par les gens dans l'herbe, et sa relecture. À part des sentiers dans la neige (`pistes`, `trajets`), qui ne changent pas. */
import { SEUILS_PASSAGES } from './donnees/sentiers';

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

/** Herbe couchée 1, clairsemée 2, terre battue 3 ; 0 : on n'y voit rien. */
export const etatPour = (passages: number): 0 | 1 | 2 | 3 => (passages >= SEUILS_PASSAGES[2] ? 3 : passages >= SEUILS_PASSAGES[1] ? 2 : passages >= SEUILS_PASSAGES[0] ? 1 : 0);

/** Les états des cases d'un carré de 32 m : `texte` change avec eux, `etats` va par (y & 31) × 32 + (x & 31). */
export interface CarreFoule { readonly texte: string; readonly etats: Uint8Array }
const carres = new WeakMap<CasesFoulees, ReadonlyMap<number, CarreFoule>>();
/** Ce que la grille des chemins lit, rangé par carré (ty × nombre de carrés par côté + tx). Une fois par nuit : `cases` ne change pas le jour. */
export function carresFoules(cases: CasesFoulees, cote: number): ReadonlyMap<number, CarreFoule> {
  let r = carres.get(cases);
  if (r) return r;
  const nb = Math.ceil(cote / 32);
  const m = new Map<number, { cles: string[]; etats: Uint8Array }>();
  for (let i = 0; i < cases.length; i += 2) {
    const e = etatPour(cases[i + 1]!);
    if (!e) continue;
    const [x, y] = [cases[i]! % cote, Math.floor(cases[i]! / cote)];
    const k = (y >> 5) * nb + (x >> 5);
    let c = m.get(k);
    if (!c) m.set(k, (c = { cles: [], etats: new Uint8Array(1024) }));
    const j = ((y & 31) << 5) | (x & 31);
    c.etats[j] = e;
    c.cles.push(`${j}:${e}`);
  }
  r = new Map([...m].map(([k, c]) => [k, { texte: c.cles.sort().join(), etats: c.etats }]));
  carres.set(cases, r);
  return r;
}
