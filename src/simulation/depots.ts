import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { RESSOURCES_DE_CASE } from '../donnees/cases';
import type { EtatJeu } from '../jeu/contrat';
import { type Case, repartirCases } from './cases';
import type { Personne } from './contrat';
import { type Monde, entrees, quantite } from './monde';
import { nomDuRangement } from './rangement';
import { type Conteneur, aDesCases, casesDe, conteneursDe, enTout, poserASol, prendre, stockDe } from './stocks';
import { type ResultatTache, commander } from './taches';

/** Les rangements à cases, côté joueur : lire ce qu'il y a dans chacune, et choisir ce qu'on y met. Le compte des cases : `cases.ts` ; ce qu'elles valent pour qui range : `stocks.ts`, `rangement.ts`, `entrepots.ts`. */

export interface VueCases {
  objetId: string;
  /** « Aire de dépôt ». */
  nom: string;
  /** Ce que garde une case. */
  par: number;
  /** Dans l'ordre du dessin : la rangée du fond d'abord, de gauche à droite. */
  cases: readonly Case[];
}
const cesCases = (m: Pick<Monde, 'etat'>, objetId: string): { k: Conteneur; choix: readonly (IdRessource | null)[]; par: number } | null => {
  const k = conteneursDe(m.etat).get(`k:${objetId}`);
  const x = k && casesDe(m.etat, k);
  return x ? { k: k!, ...x } : null;
};
export function vueCases(m: Pick<Monde, 'etat' | 'sim'>, objetId: string): VueCases | null {
  const x = cesCases(m, objetId);
  return x && { objetId, nom: nomDuRangement(x.k.type), par: x.par, cases: repartirCases(stockDe(m, x.k.id)?.contenu ?? {}, x.choix, x.par).cases };
}
/** Ce que l'on peut choisir dans CE pays, ce que l'on a d'abord : rien de ce qui n'existe pas encore ici, sauf si l'on en a. */
export function choixDeCase(m: Monde): IdRessource[] {
  const mineraux = !!(m.sim.fours ?? m.sim.montagne?.filons);
  const la = (r: IdRessource): number => enTout(m, r) + m.sim.personnes.reduce((n: number, p: Personne) => n + quantite(p.porte, r), 0);
  const vues = RESSOURCES_DE_CASE.map((r) => ({ r, q: la(r) })).filter(({ r, q }) => q > 0 || (RESSOURCES[r].attend ? mineraux && r !== 'fourrures' : !/mithril|runite/.test(r) || !!m.sim.legendes));
  return [...vues.filter((x) => x.q >= 1).sort((a, b) => b.q - a.q), ...vues.filter((x) => x.q < 1)].map((x) => x.r);
}
/** « Ici, de la paille. » Null : libre, la première chose apportée y va. Ce qui ne tient plus dans les cases se retrouve en tas, juste à côté. */
export const reglerCase = (etat: EtatJeu, objetId: string, rang: number, r: IdRessource | null): ResultatTache =>
  commander(etat, (m) => {
    const x = cesCases(m, objetId);
    if (!x) return { raison: 'Ce rangement n’a pas de cases à régler.' };
    if (!Number.isInteger(rang) || rang < 0 || rang >= x.choix.length) return { raison: 'Cette case n’existe pas.' };
    if (r !== null && !RESSOURCES_DE_CASE.includes(r)) return { raison: 'Cela ne se garde pas dans une case.' };
    if (x.choix[rang] === r) return undefined;
    const choix = x.choix.map((c, i) => (i === rang ? r : c));
    const { [objetId]: _avant, ...autres } = m.sim.cases ?? {};
    const cases = { ...garder(m, autres), ...(choix.some((c) => c !== null) && { [objetId]: choix }) };
    m.sim.cases = Object.keys(cases).length ? cases : undefined;
    const s = stockDe(m, x.k.id);
    const sorti = entrees(s ? repartirCases(s.contenu, choix, x.par).reste : {});
    for (const [q, n] of sorti) { prendre(m, stockDe(m, x.k.id)!, q, n); poserASol(m, q, n, x.k.x, x.k.y + x.k.rayon + 0.8); }
    return sorti.length ? { avis: 'Ce qui n’a plus sa case est posé juste à côté.' } : undefined;
  });
/** Sans ce qui n'existe plus du tout, posé ou rangé. */
const garder = (m: Monde, l: NonNullable<Monde['sim']['cases']>): NonNullable<Monde['sim']['cases']> =>
  Object.fromEntries(Object.entries(l).filter(([id]) => m.etat.exterieurs.some((e) => e.id === id) || m.etat.meubles.some((e) => e.id === id) || m.sim.ranges?.some((x) => x.id === id)));
/** Les rangements à cases d'un lieu où l'on range (`lieuxDeRangement`). */
export const casesDuLieu = (m: Pick<Monde, 'etat' | 'sim'>, meubles: readonly Conteneur[]): VueCases[] => meubles.flatMap((k) => (aDesCases(k.type) ? (vueCases(m, k.objetId) ?? []) : []));
