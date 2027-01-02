import { creerCompteurPrix, type ReglagePrix } from './compteurPrix';
import { jauge } from './carteGens';
import { h } from './dom';

/** Ce qu'un prix a de chances de leur aller, de 0 à 1. `nom` : « Chances », ou de quelle famille on parle (« Modeste »). */
export interface Chance { nom: string; part: number }
export const ACCORD = 'Chances';
/** Jamais « 0 % » quand il en reste un peu, ni « 100 % » quand ce n'est pas sûr. */
export const enPourCent = (part: number): number => (part <= 0 ? 0 : part >= 1 ? 100 : Math.max(1, Math.min(99, Math.round(part * 100))));
/**
 * Un prix à régler, tout réuni (choix du créateur, version 1 sur cinq) : son nom et les chances à gauche, le petit compteur à droite, et une barre par chance dessous.
 * Le même sur la petite carte d'une famille, dans Voisins (`bouton` : ce qui l'envoie, au bout de la ligne), et quand on peint une zone.
 */
export function creerReglageAccord(): { element: HTMLElement; montrer(r: ReglagePrix, chances: readonly Chance[], bouton?: HTMLElement): void } {
  const compteur = creerCompteurPrix();
  const nom = h('b', '');
  const dit = h('span', '');
  const jauges = h('div', 'jauges-accord');
  const ligne = h('div', 'ligne-accord', h('p', '', nom, dit), compteur.element);
  let vu = '';
  let envoi: HTMLElement | undefined;
  return {
    element: h('div', 'reglage-accord', ligne, jauges),
    montrer(r, chances, bouton) {
      compteur.montrer(r);
      nom.textContent = r.nom;
      if (bouton !== envoi) { envoi?.remove(); if (bouton) ligne.append(bouton); envoi = bouton; }
      const cle = JSON.stringify(chances.map((c) => [c.nom, enPourCent(c.part)]));
      if (cle === vu) return;
      vu = cle;
      const ton = (n: number): string => (n < 25 ? 'mal' : '');
      dit.replaceChildren(...chances.flatMap((c, i) => { const n = enPourCent(c.part); return [`${i ? `, ${c.nom.toLowerCase()}` : c.nom}${chances.length > 1 ? '' : '\u00a0:'} `, h('b', ton(n), `${n}\u00a0%`)]; }));
      jauges.replaceChildren(...chances.map((c) => { const n = enPourCent(c.part); return jauge(c.part, n < 25 ? 'mal' : n < 60 ? 'gene' : ''); }));
      jauges.setAttribute('role', 'img');
      jauges.setAttribute('aria-label', chances.map((c) => `${chances.length > 1 ? `Une famille ${c.nom.toLowerCase()} accepte` : 'Chance qu’ils acceptent'} : ${enPourCent(c.part)} %`).join('. '));
    },
  };
}
