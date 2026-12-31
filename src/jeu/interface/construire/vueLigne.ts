import type { Peintre } from '../../../catalogue/peintre';
import { h } from '../dom';
import { icone } from '../icones';
import { insecables, selonMode, type ModeDeJeu } from '../mode';
import { imageRessource } from '../royaume/images';
import type { Session } from '../session';
import { lireLigne } from './ligne';

/** La ligne au-dessus de la barre : le nom, la mesure, le prix. Une seule ligne, toujours. */
export function creerVueLigne(s: Session, peintre: Peintre, mode: () => ModeDeJeu): { element: HTMLElement; suivre(): void } {
  const element = h('p', 'ligne-prix-k');
  element.hidden = true;
  element.setAttribute('role', 'status');
  let vu = '';
  let lu: unknown[] = [];
  return {
    element,
    suivre() {
      // On ne recompte que si quelque chose a bougé.
      const quoi = [s.version, s.pinceau.version, s.brosse.version, s.trace.version, s.guides.apercu, s.selection.version, mode()];
      if (quoi.length === lu.length && quoi.every((x, i) => x === lu[i])) return;
      lu = quoi;
      const l = lireLigne(s);
      const cle = JSON.stringify(l);
      if (cle === vu) return;
      vu = cle;
      element.hidden = !l;
      peintre.oublier(element);
      if (!l) return void element.replaceChildren();
      element.replaceChildren(h('b', '', l.nom), h('span', '', ...l.morceaux.map((m) => h('i', m.ton ?? '', m.ressource === undefined ? (m.icone ? icone(m.icone) : null) : m.ressource === 'pieces' ? h('span', 'piece-or') : imageRessource(peintre, m.ressource), selonMode(insecables(m.texte), mode())))));
      element.setAttribute('aria-label', l.dit ?? `${l.nom} : ${l.morceaux.map((m) => m.texte).join(', ')}`);
    },
  };
}
