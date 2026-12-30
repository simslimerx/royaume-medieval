import { bouton, h } from './dom';
import { insecables, nouer } from './mode';
import type { Session } from './session';

/**
 * Ce que l'on demande d'une pancarte, sur place, au-dessus de la barre (`nommer.ts`) : « Enlever la pancarte ? », avec « Oui » ; « Cette pancarte est pour… », avec un bouton
 * par lieu, qui s'entoure sur la carte. Toucher à côté y renonce : la carte le fait elle-même (`Session.toucher`), le reste de l'écran ici.
 */
export function creerQuestionLieu(s: Session): { element: HTMLElement; suivre(): void } {
  const element = h('div', 'question-carte question-terrain question-lieu');
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  let vue: unknown = null;
  document.addEventListener('pointerdown', (e) => {
    const la = e.target as Element | null;
    // Les boutons du bas gardent leur effet : retoucher « Supprimer » retire la question.
    if (s.nommer.question && !la?.closest?.('.question-lieu, .outils, canvas')) s.nommer.repondre(null);
  }, true);
  return {
    element,
    suivre() {
      const q = s.nommer.question;
      if (q === vue) return;
      vue = q;
      element.hidden = !q;
      if (!q) return void element.replaceChildren();
      element.setAttribute('aria-label', insecables(`${q.titre} ${q.texte}`.trim()));
      const boutons = q.choix.map((c, i) => {
        const b = bouton(c.cle === undefined ? 'oui-cran' : 'lieu-cran', () => s.nommer.repondre(i), nouer(c.mot));
        b.setAttribute('aria-label', insecables(c.voix));
        // Le lieu que l'on vise s'entoure seul.
        if (c.cle !== undefined) for (const [quand, vise] of [['pointerenter', i], ['focus', i], ['pointerleave', null], ['blur', null]] as const) b.addEventListener(quand, () => s.nommer.viser(vise));
        return b;
      });
      const choisir = q.choix.some((c) => c.cle !== undefined);
      element.replaceChildren(h('div', 'question-cran', h('b', '', insecables(q.titre)), ...(q.texte ? [h('span', 'sous-cran', insecables(q.texte))] : []), ...(choisir ? [h('div', 'lieux-crans', ...boutons)] : boutons)));
    },
  };
}
