import { ROCHES, SOLS } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe } from '../modele';

/**
 * CE QUE CE PAYS N'A PAS (décision du créateur : c'est sa particularité ; aucune règle n'y change rien, le jeu le dit). Le sable ne se ramasse qu'au bord de l'eau ; le grès et le
 * calcaire viennent de leur massif, et la chaux comme le marbre brut, du calcaire. Le reste se trouve partout : la mine, les champs, la chasse, le marchand.
 */
export type Gisement = 'calcaire' | 'gres' | 'sable';
type Pays = { readonly carte?: EtatJeu['carte'] };
const vus = new WeakMap<object, ReadonlySet<Gisement>>();
const RIEN: ReadonlySet<Gisement> = new Set();
export function manquesDuPays(etat: Pays): ReadonlySet<Gisement> {
  const c = etat.carte ? carteDe(etat as EtatJeu) : null;
  if (!c) return RIEN;
  const deja = vus.get(c);
  if (deja) return deja;
  const [rive, montagne] = [SOLS.indexOf('rive'), SOLS.indexOf('montagne')];
  const la = new Set<number>();
  let eau = false;
  for (let i = 0; i < c.sols.length; i++) {
    if (c.sols[i] === rive) eau = true;
    else if (c.sols[i] === montagne) la.add(c.varietes[i]!);
  }
  const res = new Set<Gisement>([...(la.has(ROCHES.indexOf('calcaire')) ? [] : ['calcaire' as const]), ...(la.has(ROCHES.indexOf('gres_rouge')) ? [] : ['gres' as const]), ...(eau ? [] : ['sable' as const])]);
  vus.set(c, res);
  return res;
}
/** Ce qui ne se trouve pas sans ce gisement, et comment on le dit : la phrase entière, puis ce qui suit « Il manque de la chaux : ». */
const DE: Readonly<Partial<Record<IdRessource, readonly [Gisement, string, string]>>> = {
  chaux: ['calcaire', 'Ce pays n’a pas de calcaire : pas de chaux ici.', 'ce pays n’a pas de calcaire, donc pas de chaux'],
  calcaire: ['calcaire', 'Ce pays n’a pas de calcaire.', 'ce pays n’en a pas'],
  marbre: ['calcaire', 'Ce pays n’a pas de calcaire : pas de marbre à tailler ici.', 'ce pays n’a pas de calcaire, donc pas de marbre'],
  gres: ['gres', 'Ce pays n’a pas de grès.', 'ce pays n’en a pas'],
  sable: ['sable', 'Ce pays n’a pas d’eau : pas de sable ici.', 'ce pays n’en a pas, et personne n’en vend'],
  verre: ['sable', '', 'ce pays n’a pas de sable pour en faire, attends le marchand'],
  bouteilles: ['sable', '', 'ce pays n’a pas de sable pour en faire'],
  vin_bouteille: ['sable', '', 'ce pays n’a pas de sable pour faire des bouteilles'],
};
/** « ce pays n'en a pas » ; absent : il en a, ou cela se trouve partout. */
export const pasIci = (etat: Pays, r: IdRessource): string | undefined => { const d = DE[r]; return d && manquesDuPays(etat).has(d[0]) ? d[2] : undefined; };
/** Ce que l'on ne trouvera jamais ici pour cet ouvrage, en une phrase ou deux ; vide : tout se trouve. */
export function direPasIci(etat: Pays, l: readonly IdRessource[]): string {
  const dit = new Map<Gisement, string>();
  // De deux phrases sur le même gisement, la plus longue dit tout.
  for (const r of l) if (pasIci(etat, r) !== undefined && DE[r]![1].length > (dit.get(DE[r]![0])?.length ?? 0)) dit.set(DE[r]![0], DE[r]![1]);
  return [...dit.values()].join(' ');
}
export const paysSansSable = (etat: Pays): boolean => manquesDuPays(etat).has('sable');
export const SANS_SABLE = 'Ce pays n’a pas de sable : pas de verre fait ici, achète-le au marchand.';
