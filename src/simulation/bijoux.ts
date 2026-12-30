import { type IdBijou, IDS_BIJOUX, estBijou } from '../donnees/recettes';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import { coutRessource } from '../economie';
import { de } from '../economie/elision';
import { COUR } from './donnees/lignee';
import { BONHEUR, FOIS_BIJOU } from './donnees/village';
import { type Monde, parEtat, quantite } from './monde';
import { sorteDuGage } from './prets-etat';
import { prendre } from './stocks';

/**
 * Les bijoux (chapitre 6). Une marchandise comme une autre pour qui les porte et les range ; ici, ce qu'ils ont de plus : on en offre un, on en donne un en dot, on en met un en gage.
 * Un bijou engagé reste chez soi et compte encore pour l'estime, mais il ne se vend, ne s'offre et ne se donne plus. Rien n'existe dans l'état tant que l'on n'en a pas.
 */
type Sim = Pick<Monde, 'sim'>;
/** Tous ceux des réserves et des tas, comptés à l'unité. */
const enReserve = (m: Sim, r: IdBijou): number => Math.floor(m.sim.stocks.reduce((n, s) => n + (s.genre === 'foyer' ? 0 : quantite(s.contenu, r)), 0) + 1e-6);
/** Combien de cette ressource sont en gage ; `sauf` : sans compter ce prêt-là. */
export const gardeEnGage = (m: Sim, r: IdRessource, sauf?: string): number =>
  m.sim.prets && estBijou(r) ? [...m.sim.prets.liste, ...m.sim.prets.demandes].filter((p) => p.id !== sauf).flatMap((p) => p.gages).filter((g) => g.genre === 'bijou' && sorteDuGage(g.id) === r).length : 0;
/** Ceux dont on peut disposer : ni engagés, ni en route sur le dos de quelqu'un. */
export const bijouxLibres = (m: Sim, r: IdBijou, sauf?: string): number => Math.max(0, enReserve(m, r) - gardeEnGage(m, r, sauf));
/** Sort un bijou des réserves ; à noter dans les comptes par qui l'appelle. Faux : il n'y en a pas. */
export function prendreUnBijou(m: Monde, r: IdBijou): boolean {
  if (enReserve(m, r) < 1) return false;
  let reste = 1;
  for (const { id } of m.sim.stocks.filter((s) => s.genre !== 'foyer' && quantite(s.contenu, r) > 0)) {
    const s = m.sim.stocks.find((x) => x.id === id)!;
    const n = Math.min(reste, quantite(s.contenu, r));
    prendre(m, s, r, n);
    reste -= n;
    if (reste <= 1e-9) break;
  }
  return true;
}
/** Le seul que l'on offre sans l'avoir choisi : il vaut moins de 100 pièces. */
export const BIJOU_SIMPLE = 'bijoux_argent' satisfies IdBijou;
export const unBijou = (r: IdBijou): string => `un ${RESSOURCES[r].compte[0]}`;
/** « avec 200 pièces et un anneau d’argent ». */
export const direDot = (n: number, bijou?: IdBijou): string => `avec ${[...(n > 0 || bijou === undefined ? [`${n} pièces`] : []), ...(bijou === undefined ? [] : [unBijou(bijou)])].join(' et ')}`;
export const aucunBijou = (r: IdBijou): string => `Tu n’as pas ${de(RESSOURCES[r].compte[0])} à donner.`;

export interface VueBijou {
  ressource: IdBijou;
  /** « un bijou au diamant ». */
  nom: string;
  /** Ceux que l'on peut offrir, donner en dot ou mettre en gage maintenant. */
  libres: number;
  engages: number;
  /** En pièces. À partir de 100, l'écran demande « Oui » avant de le donner. */
  valeur: number;
  /** Offert à une famille : points de bonheur. */
  bonheur: number;
  /** Offert à qui l'on fait la cour : points sur sa barre. */
  cour: number;
}
/** Les sortes que l'on possède, de la moins chère à la plus chère ; vide : aucun bijou. */
export const lireBijoux = parEtat((etat): readonly VueBijou[] => {
  const sim = etat.simulation;
  if (!sim) return [];
  const m = { sim } as unknown as Sim;
  return IDS_BIJOUX.filter((r) => enReserve(m, r) > 0).map((r) => ({ ressource: r, nom: unBijou(r), libres: bijouxLibres(m, r), engages: gardeEnGage(m, r), valeur: Math.round(coutRessource(r)), bonheur: BONHEUR.cadeau * FOIS_BIJOU[r], cour: COUR.bijoux[r] }));
});
