import type { IdRessource } from '../donnees/ressources';
import type { IdCulture } from './contrat';
import type { Cuisine } from './cuisine-etat';
import { type Monde, RIEN, quantite } from './monde';

/**
 * De quoi sont faites les réserves. Raves, choux, pois, oignons et herbes se rangent avec les légumes ; seigle, orge et avoine avec le grain (`ble`) :
 * ainsi réserves, marchand et comptes ne changent pas. On retient seulement quelle part vient de quelle culture.
 */
export const LEGUMES: readonly IdCulture[] = ['raves', 'choux', 'pois', 'oignons', 'herbes'];
export const GRAINS: readonly IdCulture[] = ['seigle', 'orge', 'avoine'];
export type Commune = 'ble' | 'legumes';
export const communeDe = (c: IdCulture): Commune | null => (LEGUMES.includes(c) ? 'legumes' : GRAINS.includes(c) ? 'ble' : null);
const especesDe = (r: Commune): readonly IdCulture[] => (r === 'ble' ? GRAINS : LEGUMES);

const total = (m: Pick<Monde, 'sim'>, r: IdRessource): number => m.sim.stocks.reduce((s, x) => s + quantite(x.contenu, r), 0) + m.sim.personnes.reduce((s, p) => s + quantite(p.porte, r), 0);
function changerGarde(m: Monde, r: Commune, f: (q: number, c: IdCulture) => number, vu: number): void {
  const c = m.sim.cuisine!;
  const garde: Partial<Record<IdCulture, number>> = { ...c.garde };
  for (const e of especesDe(r)) {
    if (garde[e] === undefined) continue;
    const q = f(garde[e], e);
    if (q > RIEN) garde[e] = q;
    else delete garde[e];
  }
  m.sim.cuisine = { ...c, garde, vu: { ...c.vu, [r]: Math.max(0, vu) } };
}
/** Une récolte entre. */
export function entrer(m: Monde, culture: IdCulture, r: IdRessource, q: number): void {
  const c = m.sim.cuisine;
  if (!c || communeDe(culture) !== r || q <= 0) return;
  m.sim.cuisine = { ...c, garde: { ...c.garde, [culture]: (c.garde[culture] ?? 0) + q }, vu: { ...c.vu, [r]: c.vu[r as Commune] + q } };
}
/** Quelque chose a été mangé ou employé : cette culture-là, ou toutes à proportion. */
export function sortir(m: Monde, r: IdRessource, q: number, culture?: IdCulture | 'autre'): void {
  if (!m.sim.cuisine || (r !== 'ble' && r !== 'legumes') || q <= 0) return;
  const vu = m.sim.cuisine.vu[r];
  changerGarde(m, r, culture ? (n, c) => (c === culture ? n - q : n) : (n) => n * (vu > RIEN ? Math.max(0, 1 - q / vu) : 0), vu - q);
}
/** Une fois par heure : ce qui s'est gâté, vendu ou perdu l'a été à proportion ; ce qui est venu d'ailleurs est du mélange ordinaire. */
export function compterGarde(m: Monde): void {
  if (!m.sim.cuisine) return;
  for (const r of ['ble', 'legumes'] as const) {
    const [la, vu] = [total(m, r), m.sim.cuisine.vu[r]];
    if (Math.abs(la - vu) > RIEN) changerGarde(m, r, (n) => (la < vu ? (n * la) / vu : n), la);
  }
}
/** Ce qu'il y a de chaque culture, le mélange ordinaire compris (`legumes`, `ble`). */
export function gardeDe(m: Pick<Monde, 'sim'>): Partial<Record<IdCulture, number>> {
  const c: Cuisine | undefined = m.sim.cuisine;
  const res: Partial<Record<IdCulture, number>> = {};
  for (const r of ['legumes', 'ble'] as const) {
    const la = total(m, r);
    const connus = especesDe(r).flatMap((e) => (c?.garde[e] ? [[e, c.garde[e]!] as const] : []));
    const somme = connus.reduce((s, [, q]) => s + q, 0);
    const k = somme > la ? la / somme : 1;
    for (const [e, q] of connus) if (q * k > RIEN) res[e] = q * k;
    if (la - somme > 1e-6) res[r] = la - somme;
  }
  return res;
}
