import type { IdRessource } from '../donnees/ressources';
import type { Contenu, Stock } from './contrat';
import { RECETTES_FOUR } from './donnees/fours';
import { type Monde, entrees, quantite } from './monde';
import { horsDesFeux, prendre } from './stocks';

/**
 * CE QUI EST MIS DE CÔTÉ POUR UN OUVRAGE D'ATELIER, ET LA SEULE PORTE POUR SE SERVIR.
 * « Les deux » (`fours.ts`) garde des barres pour un ouvrage de la file. Personne d'autre n'y touche : ni un chantier, ni un outil, ni une charrette, ni une vente. Tout ce qui se
 * sert dans les réserves regarde `libreDe`, puis prend par `prendreLibre`. Oublier l'ouvrage rend tout ; sinon le jeu le rend de lui-même (`GARDE_AU_PLUS`, `fours.ts`).
 * Une saisie, elle, prend quand même : `tenirPromesses` raye alors ce qui n'est plus là. `tests/simulation/cote.test.ts` connaît chaque fichier qui prend dans une réserve.
 * Rien n'est mis de côté : tout ceci rend ce que rendait `horsDesFeux`.
 */
type Lu = Pick<Monde, 'sim'>;
/** `pour` : la fournée, l'ouvrage de la file ou le chantier qui voudrait s'en servir ; ce qui est à elle ne compte pas. */
export function misDeCote(m: Lu, x: IdRessource, pour?: string): number {
  const f = m.sim.fours;
  if (!f) return 0;
  let n = 0;
  // Les tours suivants du même ouvrage : c'est à lui aussi. Un coupon gâté à terre se remplace par l'un des leurs.
  const sien = pour === undefined ? undefined : f.fournees.find((y) => y.id === pour)?.commande;
  for (const o of f.file ?? []) if (o.acquis && o.id !== sien && o.id !== pour) n += quantite(o.acquis, x);
  for (const y of f.fournees) {
    const q = y.acquis && y.etape === 'charger' && y.id !== pour ? quantite(y.acquis, x) : 0;
    const voulu = q && Object.hasOwn(RECETTES_FOUR, y.recette) ? quantite(RECETTES_FOUR[y.recette as keyof typeof RECETTES_FOUR].materiaux as Contenu, x) : 0;
    if (voulu) n += Math.max(0, Math.min(q, voulu - quantite(y.apporte, x) - m.sim.personnes.reduce((s, p) => s + (p.activite.vers === y.id ? quantite(p.porte, x) : 0), 0)));
  }
  return n;
}
/** Ce dont on peut se servir : tout ce qu'on a hors des feux, sauf ce qui est mis de côté pour un autre. */
export const libreDe = (m: Lu, x: IdRessource, pour?: string): number => { const n = misDeCote(m, x, pour); return n ? Math.max(0, horsDesFeux(m, x) - n) : horsDesFeux(m, x); };
/** La même chose, dans les seuls endroits où l'on a le droit de prendre ; ce qui est mis de côté est peut-être là : on le laisse. */
export const libreLa = (m: Lu, x: IdRessource, la: (s: Stock) => boolean): number => Math.max(0, m.sim.stocks.reduce((n, s) => n + (s.genre !== 'foyer' && la(s) ? quantite(s.contenu, x) : 0), 0) - misDeCote(m, x));
/** Ce qu'un porteur peut en prendre pour cet endroit-là ; sans limite quand rien n'est mis de côté. */
export const laissePour = (m: Lu, x: IdRessource, pour?: string): number => { const n = misDeCote(m, x, pour); return n ? Math.max(0, horsDesFeux(m, x) - n) : Infinity; };
/** Le premier de ces matériaux qui ne manque que parce qu'il est mis de côté ; undefined : aucun. */
export const retenuPour = (m: Lu, l: Contenu): IdRessource | undefined => entrees(l).find(([x, q]) => misDeCote(m, x) > 0 && libreDe(m, x) < q - 1e-6 && horsDesFeux(m, x) >= q - 1e-6)?.[0];
/** Prend tant de cette matière dans les réserves et les tas, dans leur ordre : jamais près des feux, jamais ce qui est mis de côté. Rend ce qu'on a pris ; à celui qui appelle de le noter au bilan, en une fois ou tas par tas (`pris`). */
export function prendreLibre(m: Monde, x: IdRessource, voulu: number, pris?: (n: number) => void, la?: (s: Stock) => boolean): number {
  const a = misDeCote(m, x) ? Math.min(voulu, libreDe(m, x)) : voulu;
  let reste = a;
  for (const { id } of [...m.sim.stocks]) {
    const s = m.sim.stocks.find((y) => y.id === id);
    const n = !s || s.genre === 'foyer' || (la && !la(s)) ? 0 : Math.min(reste, quantite(s.contenu, x));
    if (n > 0) { prendre(m, s!, x, n); pris?.(n); reste -= n; }
    if (reste <= 1e-9) break;
  }
  return a - Math.max(0, reste);
}
