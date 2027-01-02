import { bouton, h } from './dom';
import { insecables } from './mode';
import type { Session } from './session';

/** « Demander Oui » hors de Royaume et des petits menus : pour un achat de terrain, ici ; dans la petite carte d'une famille ou d'une rencontre, voir `carteGens.ts`. La question au-dessus des boutons, « Oui », et l'action encore touchée la retire. */
export interface QuestionCarte {
  titre: string;
  texte: string;
  /** La phrase entière, pour la voix, quand `texte` est raccourci. */
  dit?: string;
  /** Les mots des deux boutons ; sinon « Non » et « Oui ». */
  non?: string;
  oui?: string;
}
export function dessinerQuestion(q: QuestionCarte | null, oui: () => void): HTMLElement[] {
  if (!q) return [];
  const b = bouton('oui-cran', oui, 'Oui');
  b.setAttribute('aria-label', `Oui. ${insecables(`${q.titre} ${q.texte}`)}`);
  return [h('div', 'question-cran', h('b', '', insecables(q.titre)), h('span', 'sous-cran', insecables(q.texte)), b)];
}
/** « Acheter ce terrain ? », « Retirer ce tracé ? », au-dessus des boutons du pinceau. Toucher ailleurs y renonce, sans perdre ce qui est peint. */
export function creerQuestionTerrain(s: Session): { element: HTMLElement; suivre(): void } {
  const element = h('div', 'question-carte question-terrain');
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  let vu = '';
  // Les boutons du bas gardent leur effet : retoucher « Valider » retire aussi la question.
  document.addEventListener('pointerdown', (e) => {
    if (!vu || (e.target as Element | null)?.closest?.('.question-terrain, .outils')) return;
    // On tient encore de quoi tracer : ce toucher ne fait que renoncer, il n'ajoute pas un coin.
    if (s.construire.lireRetrait()) e.stopPropagation();
    s.repondreAchat(false);
  }, true);
  return {
    element,
    suivre() {
      const q = s.lireAchat();
      const cle = q ? q.titre + q.texte : '';
      if (cle === vu) return;
      vu = cle;
      element.hidden = !q;
      element.setAttribute('aria-label', q?.titre ?? '');
      element.replaceChildren(...dessinerQuestion(q, () => s.repondreAchat(true)));
    },
  };
}
