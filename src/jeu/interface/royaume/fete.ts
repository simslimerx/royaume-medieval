import { nombre, quantiteEnClair } from '../../../economie';
import type { IdRessource } from '../../../donnees/ressources';
import type { EtatJeu } from '../../contrat';
import { h } from '../dom';
import { inventaire, joursDeNourriture, lancerFete } from '../lectures';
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
}
/** La fête, essayée sans la donner : le jeu dit lui-même ce qu'elle prend. */
export function repasDeFete(etat: EtatJeu): RepasDeFete {
  const r = lancerFete(etat);
  if (!r.ok) return { raison: r.raison };
  const [avant, apres] = [inventaire(etat), inventaire(r.etat)];
  const pris = (Object.keys(avant) as IdRessource[]).flatMap((id) => { const q = (avant[id] ?? 0) - (apres[id] ?? 0); return q > 1e-6 ? [[id, Math.ceil(q - 1e-6)] as const] : []; });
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
    bouton: { ...b, dit: `${b.dit}${repas?.entier ? ` : ${repas.entier}` : ''}`, inactif: !!repas?.raison } });
  return { bouton: sousLeBouton(bouton, repas?.court), question };
}
