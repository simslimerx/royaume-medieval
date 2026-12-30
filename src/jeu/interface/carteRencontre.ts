import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { type NomIcone, icone } from './icones';
import { insecables } from './mode';
import { dessinerQuestion } from './questionCarte';
import { iconeRoyaume } from './royaume/icones';
import { portrait } from './royaume/images';
import type { Session } from './session';

/** La petite carte d'une rencontre (maquette b19) : à quel point vous vous plaisez, qui c'est, et trois gestes. */
export function creerCarteRencontre(session: Session, peintre: Peintre): { element: HTMLElement; suivre(maintenant: number): void } {
  const f = session.maFamille;
  const titre = h('b', '');
  const fermer = bouton('fermer', () => f.fermer(), icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer');
  const corps = h('div', 'corps-rencontre');
  const question = h('div', 'question-carte');
  const pied = h('div', 'pied-rencontre');
  const element = h('div', 'carte-rencontre', h('div', 'tete-crans', h('p', '', titre), fermer), corps, question, pied);
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  let vu = '';
  let prochain = 0;
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  const ligne = (ic: Element, nom: string, valeur = '', classe = ''): HTMLElement => h('div', 'ligne-famille', ic, h('span', '', insecables(nom)), h('b', classe, insecables(valeur)));
  const geste = (ic: NomIcone | Element, dire: string, possible: boolean, faire: () => void): HTMLElement => {
    const b = bouton('action-meuble', () => { faire(); vu = ''; prochain = 0; }, typeof ic === 'string' ? icone(ic) : ic, h('span', '', dire));
    b.disabled = !possible;
    return b;
  };
  return {
    element,
    suivre(maintenant) {
      const la = f.carte !== null && session.visite && !session.tiroir;
      if (element.hidden === la) { element.hidden = !la; vu = ''; prochain = 0; }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const v = f.lire();
      if (!v) return f.fermer();
      const cle = JSON.stringify([v.nom, v.barre, v.humeur, v.age, v.metier, v.qui, v.promener, v.offrir, v.demander, f.lireQuestion()]);
      if (cle === vu) return;
      vu = cle;
      titre.textContent = v.nom;
      element.setAttribute('aria-label', v.nom);
      const plein = h('i', v.barre >= 55 ? '' : 'gene');
      plein.style.width = `${v.barre}%`;
      peintre.oublier(corps);
      // Une seule phrase : ce qui manque pour le geste suivant.
      const mot = !v.demander.possible && v.barre >= 55 ? v.demander.raison! : v.demander.possible ? (v.demander.risque ? 'Tu peux demander, mais c’est encore tôt : la réponse peut être non.' : `Tu peux demander ${v.nom.split(' ')[0]} en mariage.`) : !v.promener.possible ? v.promener.raison! : 'Promenez-vous : vous vous connaîtrez mieux.';
      corps.replaceChildren(
        h('div', 'ligne-famille', iconeRoyaume('coeur'), h('span', '', v.humeur, h('span', 'jauge-recolte', plein)), h('b', '', `${v.barre} sur 100`)), h('p', 'mot-famille', insecables(mot)),
        ligne(portrait(peintre, `rencontre/${v.id}`, v.nom, v.personne), `${v.age} ans`, v.metier), ligne(iconeRoyaume('gens'), v.qui), ligne(iconeRoyaume('valide'), `Aime ${v.aime}`),
        h('p', 'mot-famille', insecables(v.offrir.possible ? `Offrir : ${v.offrir.dit}.` : v.offrir.dit)),
      );
      question.replaceChildren(...dessinerQuestion(f.lireQuestion(), () => { f.repondre(); prochain = 0; }));
      pied.replaceChildren(geste('regarder', 'Se promener', v.promener.possible, () => f.promener()), geste('reserve', 'Offrir', v.offrir.possible, () => f.offrir()), geste(iconeRoyaume('coeur'), 'Demander', v.demander.possible, () => f.demander()));
    },
  };
}
