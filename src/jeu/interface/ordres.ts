import { ID_JOUEUR, ordonner } from './lectures';
import { bouton, h } from './dom';
import { insecables } from './mode';
import type { Session } from './session';

/** Le petit panneau qui guide `Dictee` : ce que l'on attend du doigt, et de quoi finir ou renoncer. */
export function creerOrdres(s: Session): { element: HTMLElement; rafraichir(): void } {
  const texte = h('span', '');
  texte.setAttribute('role', 'status');
  const choisir = bouton('principal', () => s.dictee.valider(), 'Choisir cette zone');
  const peindre = bouton('', () => s.dictee.changerGomme(false), 'Peindre');
  const effacer = bouton('', () => s.dictee.changerGomme(true), 'Effacer');
  const vider = bouton('', () => s.dictee.vider(), 'Tout effacer');
  const prevenir = bouton('principal', () => {
    const { qui } = s.dictee;
    if (qui && s.recolte.appliquer(ordonner(s.partie.etat, ID_JOUEUR, { genre: 'prevenir', personneId: qui }))) s.avis('Ton personnage va le lui dire.');
  }, 'Aller le lui dire');
  const finir = bouton('', () => s.dictee.quitter(), 'C’est tout');
  const legende = h('div', 'legende-zones');
  const element = h('div', 'dictee', texte, legende, peindre, effacer, vider, choisir, prevenir, finir);
  return {
    element,
    rafraichir() {
      const { enCours: e } = s.dictee;
      element.hidden = !e;
      if (!e) return;
      texte.textContent = insecables(s.dictee.phrase());
      for (const b of [choisir, peindre, effacer, vider]) b.hidden = e.genre !== 'zone';
      peindre.setAttribute('aria-pressed', String(!s.dictee.gomme));
      effacer.setAttribute('aria-pressed', String(s.dictee.gomme));
      vider.disabled = effacer.disabled = !s.dictee.cases?.acceptees.length;
      choisir.disabled = e.genre === 'zone' && !e.zone;
      prevenir.hidden = !s.dictee.attend;
      legende.hidden = e.genre !== 'carte';
      legende.replaceChildren(...s.dictee.legende.map((g) => { const p = h('i', ''); p.style.background = g.couleur; return h('span', '', p, g.nom); }));
      finir.textContent = e.genre === 'zone' ? 'Annuler' : e.genre === 'carte' ? 'Fermer' : 'C’est tout';
    },
  };
}
