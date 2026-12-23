import { bouton, h } from '../../catalogue/dom';
import { type NomIcone, icone } from './icones';

export { bouton, h };

/** Bouton avec une icône et son libellé dessous. */
export function boutonIcone(classe: string, nom: NomIcone, libelle: string, action: () => void): HTMLButtonElement {
  const b = bouton(`bi ${classe}`, action, icone(nom), h('span', '', libelle));
  b.setAttribute('aria-label', libelle);
  return b;
}

/** Change icône et libellé sans refaire le bouton. */
export function habillerBouton(b: HTMLButtonElement, nom: NomIcone, libelle: string): void {
  if (b.dataset.icone === nom && b.lastElementChild!.textContent === libelle) return;
  b.dataset.icone = nom;
  b.replaceChildren(icone(nom), h('span', '', libelle));
  b.setAttribute('aria-label', libelle);
}

export const presser = (b: HTMLButtonElement, actif: boolean): void => b.setAttribute('aria-pressed', String(actif));
