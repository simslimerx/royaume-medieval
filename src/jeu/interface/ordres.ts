import { ID_JOUEUR, ordonner } from './lectures';
import { bouton, h } from './dom';
import { insecables } from './mode';
import type { Session } from './session';

/** Le petit panneau qui guide `Dictee` : ce que l'on attend du doigt, et de quoi finir ou renoncer. */
export function creerOrdres(s: Session): { element: HTMLElement; rafraichir(): void } {
  const texte = h('span', '');
  texte.setAttribute('role', 'status');
  const choisir = bouton('principal', () => s.dictee.valider(), 'Choisir ce coin');
  const prevenir = bouton('principal', () => {
    const { qui } = s.dictee;
    if (qui && s.recolte.appliquer(ordonner(s.partie.etat, ID_JOUEUR, { genre: 'prevenir', personneId: qui }))) s.avis('Ton personnage va le lui dire.');
  }, 'Aller le lui dire');
  const finir = bouton('', () => s.dictee.quitter(), 'C’est tout');
  const element = h('div', 'dictee', texte, choisir, prevenir, finir);
  return {
    element,
    rafraichir() {
      const { enCours: e } = s.dictee;
      element.hidden = !e;
      if (!e) return;
      texte.textContent = insecables(s.dictee.phrase());
      choisir.hidden = e.genre !== 'zone';
      choisir.disabled = e.genre === 'zone' && !e.zone;
      prevenir.hidden = !s.dictee.attend;
      finir.textContent = e.genre === 'zone' ? 'Annuler' : 'C’est tout';
    },
  };
}
