import { nombre, quantiteEnClair } from '../../../economie';
import type { IdRessource } from '../../../donnees/ressources';
import type { EtatJeu } from '../../contrat';
import { bouton, h, presser } from '../dom';
import { type ChoixVin, type OffreVin, inventaire, joursDeNourriture, lancerFete, lireVinDeFete } from '../lectures';
import { insecables } from '../mode';
import type { BoutonStandard, Standard } from './standard';

/** Ce que mange la fête d'un niveau, ou pourquoi on ne peut pas la donner. */
export interface RepasDeFete {
  /** Pas assez de vivres : la phrase du jeu. */
  raison?: string;
  /** Sous le bouton : « 82 pains » ; de plusieurs sortes, « 82 vivres ». */
  court?: string;
  /** Pour la voix : « 40 pains, 42 pommes ». */
  entier?: string;
  /** Elle prend plus de la moitié des vivres : on demande « Oui ». */
  lourd?: boolean;
  /** Le vin que l'on peut servir ; absent : il n'y en a jamais eu ici. */
  vin?: VinAuChoix;
}
export interface VinAuChoix { choix: ChoixVin; offres: readonly OffreVin[] }
/** Le pli de la page qui retient le vin choisi : « Aucun » quand on y arrive (décision du créateur). */
const VIN = 'vin-fete';
export const vinChoisi = (std: Standard): ChoixVin => (std.plis.choisi(VIN) as ChoixVin | null) ?? 'aucun';
export function choisirVin(std: Standard, choix: ChoixVin): void { if (vinChoisi(std) !== choix) std.plis.choisir(VIN, choix === 'aucun' ? vinChoisi(std) : choix); }
/** La fête, essayée sans la donner : le jeu dit lui-même ce qu'elle prend. */
export function repasDeFete(etat: EtatJeu, vin: ChoixVin = 'aucun'): RepasDeFete {
  const offres = lireVinDeFete(etat);
  return { ...(offres && { vin: { choix: vin, offres } }), ...ceQuElleMange(etat, vin) };
}
function ceQuElleMange(etat: EtatJeu, vin: ChoixVin): Omit<RepasDeFete, 'vin'> {
  const r = lancerFete(etat, vin);
  if (!r.ok) return { raison: r.raison };
  const [avant, apres] = [inventaire(etat), inventaire(r.etat)];
  const pris = (Object.keys(avant) as IdRessource[]).filter((id) => id !== 'vin' && id !== 'vin_bouteille').flatMap((id) => { const q = (avant[id] ?? 0) - (apres[id] ?? 0); return q > 1e-6 ? [[id, Math.ceil(q - 1e-6)] as const] : []; });
  if (!pris.length) return {};
  const entier = pris.map(([id, q]) => quantiteEnClair(id, q)).join(', ');
  const lourd = joursDeNourriture(r.etat) < joursDeNourriture(etat) / 2 - 1e-9;
  return { ...(lourd && { lourd }), court: pris.length > 1 ? `${nombre(pris.reduce((n, [, q]) => n + q, 0))} vivres` : entier, entier };
}
/** Un bouton et, dessous, ce qu'il prend ; la voix l'a déjà dans le nom du bouton. */
export function sousLeBouton(bouton: HTMLElement, cout?: string): HTMLElement {
  if (!cout) return bouton;
  const e = h('small', '', insecables(cout));
  e.setAttribute('aria-hidden', 'true');
  return h('div', 'cout-std', bouton, e);
}
/** « Fêter », dans Rang comme dans Aujourd'hui : son coût dessous, gris sans assez de vivres, et une question s'il en prend plus de la moitié. */
export function feter(std: Standard, repas: RepasDeFete | null, b: BoutonStandard): { bouton: HTMLElement; question: HTMLElement[] } {
  const { bouton, question } = std.demanderOui({ question: 'Donner cette fête ?', sous: 'Ce repas prend plus de la moitié de tes vivres', sansRetour: !!repas?.lourd,
    bouton: { ...b, dit: `${b.dit}${repas?.entier ? ` : ${[repas.entier, repas.vin?.offres.find((x) => x.choix === repas.vin!.choix)?.cout].filter(Boolean).join(', et ')}` : ''}`, inactif: !!repas?.raison } });
  return { bouton: sousLeBouton(bouton, repas?.court), question };
}
const NOMS_VIN: Readonly<Record<ChoixVin, string>> = { aucun: 'Aucun', ordinaire: 'Ordinaire', meilleur: 'Le meilleur' };
/** « Vin : aucun, ordinaire, le meilleur », et dessous ce que coûte et ce qu'apporte celui que l'on a touché. `cle` : unique sur la page ; `note` : aux noces, qui viendront plus tard, ce qu'il en manque encore ; pour une fête, la ligne du dessus le dit déjà. */
export function ligneDuVin(v: VinAuChoix | undefined, cle: string, choisir: (x: ChoixVin) => void, note = false): HTMLElement[] {
  const la = v?.offres.find((x) => x.choix === v.choix);
  if (!v || !la) return [];
  const puces = v.offres.map((x) => {
    const b = bouton('puce-r', () => choisir(x.choix), NOMS_VIN[x.choix]);
    b.dataset.cle = `${cle}/vin/${x.choix}`;
    b.setAttribute('aria-label', insecables(`Vin : ${NOMS_VIN[x.choix].toLowerCase()}. ${[x.cout, x.apporte].filter(Boolean).join('. ')}`));
    presser(b, x.choix === v.choix);
    return b;
  });
  return [h('div', 'vin-fete', h('div', 'puces-r', h('b', '', 'Vin'), ...puces), h('p', 'doux', insecables([la.cout, la.apporte].filter(Boolean).join('. '))), note && la.raison ? h('p', 'manque-r', insecables(`${la.raison} Sinon, on trinquera à l’eau.`)) : null)];
}
