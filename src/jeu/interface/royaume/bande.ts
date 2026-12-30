import type { Peintre } from '../../../catalogue/peintre';
import type { EtatJeu } from '../../contrat';
import { bouton, h } from '../dom';
import { type CaseBande, lireBande, lireTiroir } from './donnees';
import { imageRessource } from './images';

/** La bande des ressources : l'heure et quatre ressources sur une seule ligne. */
export interface Bande {
  /** À glisser dans la barre du haut, juste après l'heure et la vitesse. */
  element: HTMLButtonElement;
  /** À chaque image : ne relit l'état que qu'une fois par seconde, et ne touche la page que si un chiffre change. */
  suivre(etat: EtatJeu, maintenant?: number): void;
  /** Ce que la bande ouvre, juste dessous : douze réserves au plus, et de quoi aller les voir toutes. */
  tiroir: HTMLElement;
  /** Montre ou referme le tiroir. */
  basculer(oui?: boolean): void;
}

const PAUSE = 1000;

export function creerBande(peintre: Peintre, o: { /** La page Réserves. */ ouvrir(): void; /** Le tiroir s'ouvre ou se referme. */ change?(ouvert: boolean): void }): Bande {
  const element = bouton('bande-res', () => basculer());
  element.setAttribute('aria-expanded', 'false');
  const cases = h('div', 'cases-tiroir');
  const tiroir = h('section', 'tiroir-res', cases, bouton('voir-reserves', () => { basculer(false); o.ouvrir(); }, 'Voir les réserves'));
  tiroir.hidden = true;
  tiroir.setAttribute('role', 'dialog');
  tiroir.setAttribute('aria-label', 'Ce que tu as');
  let dedans = '';
  const peindre = (etat: EtatJeu): void => {
    const l = lireTiroir(etat) ?? [];
    const cle = JSON.stringify(l);
    if (cle === dedans) return;
    dedans = cle;
    peintre.oublier(cases);
    cases.replaceChildren(...l.map((c) => {
      const x = h('div', `case-tiroir${c.alerte ? ' manque' : ''}${c.zero ? ' zero' : ''}`, c.id === 'pieces' ? h('span', 'piece-or') : imageRessource(peintre, c.id === 'nourriture' ? 'pain' : c.id), h('b', '', c.texte), h('span', '', c.nom));
      x.setAttribute('role', 'img');
      x.setAttribute('aria-label', `${c.dit}${c.alerte ? ', il en manque' : ''}`);
      return x;
    }));
  };
  let lu: EtatJeu | null = null;
  function basculer(oui = tiroir.hidden as boolean): void {
    if (oui === !tiroir.hidden) return;
    if (oui && lu) peindre(lu);
    tiroir.hidden = !oui;
    element.setAttribute('aria-expanded', String(oui));
    o.change?.(oui);
  }
  element.hidden = true;
  const textes = new Map<CaseBande['id'], { case: HTMLElement; texte: HTMLElement }>();
  let vu: EtatJeu['simulation'];
  let prochain = -Infinity;
  let montre = '';

  const construire = (liste: readonly CaseBande[]): void => {
    element.replaceChildren(...liste.map((c) => {
      const image = c.id === 'pieces' ? h('span', 'piece-or') : imageRessource(peintre, c.id === 'nourriture' ? 'pain' : c.id);
      const texte = h('span', 'nombre');
      const boite = h('span', 'case-res', image, texte);
      boite.dataset.id = c.id;
      textes.set(c.id, { case: boite, texte });
      return boite;
    }), h('i', 'fleche-res'));
  };
  return {
    element, tiroir, basculer,
    suivre(etat, maintenant = performance.now()) {
      lu = etat;
      if (etat.simulation === vu || (vu && etat.simulation && maintenant < prochain)) return;
      prochain = maintenant + PAUSE;
      vu = etat.simulation;
      const vues = lireBande(etat);
      element.hidden = !vues;
      if (!vues) return basculer(false);
      if (!tiroir.hidden) peindre(etat);
      const cle = vues.map((c) => `${c.texte}|${c.alerte}`).join();
      if (cle === montre) return;
      montre = cle;
      if (!textes.size) construire(vues);
      for (const c of vues) {
        const t = textes.get(c.id)!;
        t.texte.textContent = c.texte;
        t.case.classList.toggle('manque', c.alerte);
      }
      element.setAttribute('aria-label', `Réserves : ${vues.map((c) => c.dit).join(', ')}. Voir ce que tu as d’autre.`);
    },
  };
}
