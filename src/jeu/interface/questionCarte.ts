import { bouton, h } from './dom';
import { insecables } from './mode';

/** « Demander Oui » dans la petite carte d'une famille ou d'une rencontre : la question au-dessus de ses boutons, « Oui », et l'action encore touchée la retire. */
export interface QuestionCarte {
  titre: string;
  texte: string;
}
export function dessinerQuestion(q: QuestionCarte | null, oui: () => void): HTMLElement[] {
  if (!q) return [];
  const b = bouton('oui-cran', oui, 'Oui');
  b.setAttribute('aria-label', `Oui. ${insecables(`${q.titre} ${q.texte}`)}`);
  return [h('div', 'question-cran', h('b', '', insecables(q.titre)), h('span', 'sous-cran', insecables(q.texte)), b)];
}
