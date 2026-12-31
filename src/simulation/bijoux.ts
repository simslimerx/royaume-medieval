import { BIJOUX, type IdBijou, IDS_BIJOUX, estBijou } from '../donnees/recettes';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import { coutRessource } from '../economie';
import { de } from '../economie/elision';
import { COUR } from './donnees/lignee';
import { BONHEUR, DOUBLE, FOIS_BIJOU } from './donnees/village';
import { type Monde, changer, parEtat, quantite, remplacer } from './monde';
import { sorteDuGage } from './prets-etat';
import { prendre } from './stocks';

/**
 * Les bijoux (chapitre 6). Une marchandise comme une autre pour qui les porte et les range ; ici, ce qu'ils ont de plus : on en offre un, on en donne un en dot, on en met un en gage.
 * Un bijou engagé reste chez soi ; il ne se met, ne se vend, ne s'offre et ne se donne plus. Un bijou porté (`habits.ts`) n'est plus en réserve : il ne part ni en vente, ni en cadeau, ni en dot, ni en gage. Rien n'existe dans l'état tant que l'on n'en a pas.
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
/** Les seuls que l'on offre sans les avoir choisis : ils valent moins de 100 pièces. Du moins cher au plus cher. */
const SIMPLES: readonly IdBijou[] = IDS_BIJOUX.filter((r) => coutRessource(r) < 100);
/** Celui qui partirait d'office, faute de tout autre cadeau. Pour une famille, un cadeau qui compte double, comme le dit sa carte. */
export const bijouSimple = (m: Sim, famille = false): IdBijou | undefined => SIMPLES.find((r) => (!famille || FOIS_BIJOU[r] === DOUBLE) && bijouxLibres(m, r) > 0);
/** Le prêteur le trouve où qu'il soit : rangé d'abord, sinon dans les mains de qui le porte, qui finit sa tournée sans lui. */
export function saisirUnBijou(m: Monde, r: IdBijou): boolean {
  if (prendreUnBijou(m, r)) return true;
  const p = m.sim.personnes.find((x) => quantite(x.porte, r) >= 1 - 1e-6);
  if (!p) return false;
  remplacer(m.sim.personnes, { ...p, porte: changer(p.porte, r, -1) });
  return true;
}
export const unBijou = (r: IdBijou): string => `${BIJOUX[r].forme === 'couronne' ? 'une' : 'un'} ${RESSOURCES[r].compte[0]}`;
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
