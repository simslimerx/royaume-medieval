import type { Peintre } from '../../../catalogue/peintre';
import type { EtatJeu } from '../../contrat';
import { bouton, h } from '../dom';
import { type CaseBande, lireBande } from './donnees';
import { imageRessource } from './images';

/** La bande des ressources : l'heure et quatre ressources sur une seule ligne. */
export interface Bande {
  /** À glisser dans la barre du haut, juste après l'heure et la vitesse. */
  element: HTMLButtonElement;
  /** À chaque image : ne relit l'état que qu'une fois par seconde, et ne touche la page que si un chiffre change. */
  suivre(etat: EtatJeu, maintenant?: number): void;
}

const PAUSE = 1000;

export function creerBande(peintre: Peintre, o: { /** On touche la bande : tout ce que l'on a. */ ouvrir(): void }): Bande {
  const element = bouton('bande-res', o.ouvrir);
  element.hidden = true;
  const textes = new Map<CaseBande['id'], { case: HTMLElement; texte: HTMLElement }>();
  let vu: EtatJeu['simulation'];
  let prochain = -Infinity;
  let montre = '';

  const construire = (cases: readonly CaseBande[]): void => {
    element.replaceChildren(...cases.map((c) => {
      const image = c.id === 'pieces' ? h('span', 'piece-or') : imageRessource(peintre, c.id === 'nourriture' ? 'pain' : c.id);
      const texte = h('span', 'nombre');
      const boite = h('span', 'case-res', image, texte);
      boite.dataset.id = c.id;
      textes.set(c.id, { case: boite, texte });
      return boite;
    }));
  };
  return {
    element,
    suivre(etat, maintenant = performance.now()) {
      if (etat.simulation === vu || (vu && etat.simulation && maintenant < prochain)) return;
      prochain = maintenant + PAUSE;
      vu = etat.simulation;
      const cases = lireBande(etat);
      element.hidden = !cases;
      if (!cases) return;
      const cle = cases.map((c) => `${c.texte}|${c.alerte}`).join();
      if (cle === montre) return;
      montre = cle;
      if (!textes.size) construire(cases);
      for (const c of cases) {
        const t = textes.get(c.id)!;
        t.texte.textContent = c.texte;
        t.case.classList.toggle('manque', c.alerte);
      }
      element.setAttribute('aria-label', `Réserves : ${cases.map((c) => c.dit).join(', ')}. Voir tout.`);
    },
  };
}
