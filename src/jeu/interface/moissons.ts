import type { IdRessource } from '../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../economie';
import { recolteDe, solMoyen } from '../../simulation/champs';
import type { Parcelle } from '../../simulation/contrat';
import { TOUTES_CULTURES } from '../../simulation/donnees/cultures';
import { CHAMP, OISEAUX } from '../../simulation/donnees/travaux';
import { aDuFeu } from '../../simulation/lecture';
import { rationsDe } from '../../simulation/stocks';
import type { EtatJeu } from '../contrat';
import type { Champ, IdCulture } from './lectures';

/** Ce que donnera un champ, et ce que cela nourrit : le petit menu, « Détails », le choix d'une culture et le pinceau disent la même chose. Les règles sont dans la simulation. Sans DOM. */

type Recolte = readonly (readonly [IdRessource, number])[];
export interface Prevision {
  /** « 24 paniers de raves » ; la nourriture d'abord. */
  quoi: string;
  /** La même chose, en nombre : 24 paniers de légumes. */
  gros: readonly [IdRessource, number];
  /** Jours de nourriture, cuite, pour toute la maisonnée ; 0 : cela ne se mange pas. */
  jours: number;
  /** « 6 jours de vivres pour toi », « 1 jour et demi de vivres pour 4 bouches ». */
  vivres: string;
}
/** Ce qui réduit la récolte, du pire au moindre. */
export interface Perte {
  cause: string;
  part: number;
}

/** Ceux que l'on nourrit : les mêmes que dans les jours de nourriture de la bande du haut. */
export const bouches = (etat: EtatJeu): number => Math.max(1, (etat.simulation?.personnes ?? []).filter((p) => p.statut !== 'libre').length);
/** « moins d'un jour », « 1 jour et demi », « 6 jours ». */
export function enJours(j: number): string {
  if (j < 0.95) return 'moins d’un jour';
  const demis = j < 5 ? Math.floor(j * 2 + 0.1) / 2 : Math.floor(j + 0.05);
  const n = Math.floor(demis);
  return `${nombre(n)} jour${n > 1 ? 's' : ''}${demis > n ? ' et demi' : ''}`;
}
/** Des légumes prennent le nom de ce qui pousse. */
const dire = (r: IdRessource, q: number, nom?: string): string => {
  const t = quantiteEnClair(r, Math.max(1, Math.round(q)));
  return r === 'legumes' && nom && nom !== 'Légumes' ? t.replace('de légumes', `${/^[aeiouyhéèêâ]/i.test(nom) ? 'd’' : 'de '}${nom.toLowerCase()}`) : t;
};
export function prevoir(etat: EtatJeu, recolte: Recolte, nom?: string): Prevision | null {
  const l = recolte.filter(([r, q]) => q > 0.05 && r !== 'graines_plants');
  const premier = l.find(([r]) => rationsDe({ [r]: 1 }, true) > 0) ?? l[0];
  if (!premier) return null;
  const contenu = Object.fromEntries(l);
  const n = bouches(etat);
  const jours = rationsDe(contenu, true) / n;
  const cuire = jours > 0 && !aDuFeu(etat) && rationsDe(contenu, false) / n < jours * 0.5;
  return { quoi: dire(premier[0], premier[1], nom), gros: [premier[0], Math.max(1, Math.round(premier[1]))], jours, vivres: jours ? `${enJours(jours)} de vivres pour ${n > 1 ? `${n} bouches` : 'toi'}${cuire ? ', une fois cuit' : ''}` : '' };
}

const parcelle = (etat: EtatJeu, id: string): Parcelle | undefined => etat.simulation?.parcelles.find((p) => p.id === id);
/**
 * Pourquoi ce champ donnera moins que sur une bonne terre bien tenue. La simulation garde un seul nombre (`soin`) pour les mauvaises herbes, le
 * semis clair et les oiseaux ; la part des oiseaux sur le semis est connue à part. Pour le reste, on ne tranche que si l'on en voit la cause.
 */
export function pertesDe(p: Pick<Parcelle, 'soin' | 'sol' | 'herbes' | 'pille'>): Perte[] {
  const oiseaux = (p.pille ?? 0) * OISEAUX.semis;
  const reste = 1 - p.soin / (1 - oiseaux);
  return [
    { cause: p.herbes > CHAMP.gene ? 'mauvaises herbes' : 'mauvaises herbes ou semis clair', part: reste },
    { cause: 'oiseaux', part: oiseaux },
    { cause: 'terre peu faite pour cela', part: 1 - p.sol },
  ].filter((x) => x.part >= 0.02).sort((a, b) => b.part - a.part);
}
export const direPerte = (x: Perte): string => `${x.cause} : −${Math.round(x.part * 100)} %`;

/** La récolte attendue de ce champ : en l'état s'il pousse, sinon celle qu'il donnerait une fois semé. Null : le gel prendra tout. */
export function moissonDe(etat: EtatJeu, c: Champ): { prevision: Prevision; pertes: Perte[]; phrase: string; court: string } | null {
  const p = parcelle(etat, c.id);
  const prevision = c.perdu || !p ? null : prevoir(etat, c.recolte, c.nom);
  if (!prevision || !p) return null;
  const pertes = pertesDe(p);
  const phrase = `Donnera environ ${prevision.quoi}${prevision.vivres ? ` : ${prevision.vivres}` : ''}`;
  return { prevision, pertes, phrase: `${phrase}.`, court: `${phrase}${pertes[0] ? ` (${direPerte(pertes[0])})` : ''}.` };
}
/** Ce que ce même champ donnerait avec une autre culture, la prochaine fois qu'on le sème. */
export function moissonAvec(etat: EtatJeu, champId: string, culture: IdCulture): Prevision | null {
  const p = parcelle(etat, champId);
  if (!p || !etat.carte) return null;
  const { araire, fume, avant, ...reste } = p;
  // Le fumier et l'araire servent à une récolte : mûre, elle les emporte, et compte pour l'alternance.
  const apres = p.phase === 'mure' ? { avant: p.culture } : { ...(avant && { avant }), ...(fume && { fume }), ...(araire !== undefined && p.phase !== 'pousse' && { araire }) };
  return prevoir(etat, recolteDe({ ...reste, ...apres, culture, soin: 1, sol: p.cases.length ? solMoyen(etat, culture, p.cases) : p.sol }), TOUTES_CULTURES[culture].nom);
}
/** Sur ces cases-là, bien tenues. */
export function moissonSur(etat: EtatJeu, culture: IdCulture, cases: readonly { x: number; y: number }[]): Prevision | null {
  if (!cases.length || !etat.carte) return null;
  const k = cases.length * solMoyen(etat, culture, cases);
  return prevoir(etat, (Object.entries(TOUTES_CULTURES[culture].recolte) as [IdRessource, number][]).map(([r, q]) => [r, q * k] as const), TOUTES_CULTURES[culture].nom);
}
/** Pour comparer avant de tracer : cent mètres carrés de bonne terre. */
export const PARCELLE_TYPE = 100;
export const moissonType = (etat: EtatJeu, culture: IdCulture): Prevision | null =>
  prevoir(etat, (Object.entries(TOUTES_CULTURES[culture].recolte) as [IdRessource, number][]).map(([r, q]) => [r, q * PARCELLE_TYPE] as const), TOUTES_CULTURES[culture].nom);
