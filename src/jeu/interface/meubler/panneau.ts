import type { Peintre } from '../../../catalogue/peintre';
import { h } from '../dom';
import { insecables } from '../mode';
import { imageRessource } from '../royaume/images';
import type { LectureMeuble } from './lecture';
import './meubler.css';

/** Le corps du petit « i » : à quoi il sert, ce qu'on y range, ce qu'il change, ce qu'il coûte. Le même dans le petit menu et dans le tiroir « Détails ». */
export function corpsInfos(peintre: Peintre, l: LectureMeuble, plus: readonly string[] = []): HTMLElement {
  const phrase = (t: string, classe = ''): HTMLElement => h('p', classe, insecables(t));
  const partie = (titre: string, ...corps: (HTMLElement | null)[]): HTMLElement | null => (corps.some(Boolean) ? h('section', '', h('h3', '', titre), ...corps) : null);
  const liste = (classe: string, lignes: HTMLElement[]): HTMLElement | null => (lignes.length ? h('ul', classe, ...lignes) : null);
  const { rangement: r, prix: p } = l;
  return h('div', 'infos-meuble',
    partie('À quoi il sert', phrase(l.usage)),
    partie('Ce qu’on y range', r.phrase ? phrase(r.phrase) : null, liste('ressources-info', r.lignes.map((x) => h('li', '', imageRessource(peintre, x.ressource), h('span', '', x.texte))))),
    partie('Ce qu’il change', liste('effets-info', l.effets.map((t) => h('li', '', insecables(t))))),
    partie('Pour le faire',
      liste('ressources-info', p.lignes.map((x) => h('li', x.manque ? 'manque' : '', imageRessource(peintre, x.ressource), h('span', '', x.texte, x.la ? h('small', '', x.la) : null)))),
      ...p.phrases.map((t) => phrase(t)), p.raison ? phrase(p.raison, 'manque') : null),
    partie('Celui-ci', ...plus.map((t) => phrase(t))),
  );
}
