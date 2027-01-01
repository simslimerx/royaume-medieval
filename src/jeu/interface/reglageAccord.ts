import { creerCompteurPrix, type ReglagePrix } from './compteurPrix';
import { jauge } from './carteGens';
import { h } from './dom';
import { insecables } from './mode';

/** Ce qu'un prix a de chances de leur aller, de 0 à 1. `nom` : « Chance qu'ils acceptent », ou de quelle famille on parle. */
export interface Chance { nom: string; part: number }
export const ACCORD = 'Chance qu’ils acceptent';
/** Jamais « 0 % » quand il en reste un peu, ni « 100 % » quand ce n'est pas sûr. */
export const enPourCent = (part: number): number => (part <= 0 ? 0 : part >= 1 ? 100 : Math.max(1, Math.min(99, Math.round(part * 100))));
/** Une barre par chance, son nom à gauche et le pourcentage à droite. */
export function jaugeAccord(c: Chance): HTMLElement {
  const n = enPourCent(c.part);
  const e = h('div', 'jauge-accord', h('p', '', h('span', '', insecables(c.nom)), h('b', n < 25 ? 'mal' : '', `${n}\u00a0%`)), jauge(c.part, n < 25 ? 'mal' : n < 60 ? 'gene' : ''));
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', `${c.nom} : ${n} %`);
  return e;
}
/** Le compteur d'un prix, et la jauge qui bouge avec lui : le même sur la petite carte d'une famille, dans Voisins, et quand on peint une zone. */
export function creerReglageAccord(): { element: HTMLElement; montrer(r: ReglagePrix, chances: readonly Chance[]): void } {
  const compteur = creerCompteurPrix();
  const jauges = h('div', 'jauges-accord');
  let vu = '';
  return {
    element: h('div', 'reglage-accord', compteur.element, jauges),
    montrer(r, chances) {
      compteur.montrer(r);
      const cle = JSON.stringify(chances.map((c) => [c.nom, enPourCent(c.part)]));
      if (cle !== vu) { vu = cle; jauges.replaceChildren(...chances.map(jaugeAccord)); }
    },
  };
}
