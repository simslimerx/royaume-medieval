import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type VueCommuns, lireCommuns, reparerCommun, retirerZoneCommune } from '../lectures';
import { insecables } from '../mode';
import type { Outils, Rubrique } from './outils';

/** Les lieux communs, au bas de l'écran Maisons : leur état, qui les entretient, et les zones tracées. */
export function creerCommuns(o: Outils): Rubrique {
  let vue: VueCommuns | null = null;
  const barre = (part: number): HTMLElement => { const i = h('i', ''); i.style.width = `${Math.round(part * 100)}%`; return h('span', `jauge-r ${part < 0.2 ? 'mal' : part < 0.5 ? 'gene' : ''}`, i); };
  return {
    lire: (e) => (vue = lireCommuns(e)),
    corps() {
      if (!vue) return h('div', '');
      const { zones, lieux } = vue;
      return o.section('Lieux communs', vue.phrase ? o.vide(insecables(vue.phrase)) : lieux.length ? null : o.vide('Rien ne s’y partage encore : bâtis dans la zone un puits, un four ou un fumoir.'),
        lieux.length ? o.cadre('', lieux.map((l) => {
          const b = o.peutAgir && l.etat < 0.5 ? bouton('plat-r', () => void o.agir((e) => reparerCommun(e, l.id)), 'Remettre en état') : null;
          if (b) b.dataset.cle = `commun/${l.id}`;
          return h('div', 'ligne-r ouvrage', icone(l.quoi === 'puits' ? 'goutte' : 'marmite'), h('div', 'texte-r', h('p', '', h('b', '', l.nom), h('span', l.panne ? 'manque-r' : 'doux', insecables(l.panne ? `En panne : les familles ne s’en servent plus. ${l.phrase}` : `${l.usagers ? `${l.usagers} famille${l.usagers > 1 ? 's' : ''} s’en ser${l.usagers > 1 ? 'vent' : 't'}. ` : ''}${l.phrase}`))), barre(l.etat), b), o.voir(`commun/voir/${l.id}`, l.nom, l.ou));
        })) : null,
        ...zones.map((z, i) => {
          const b = o.peutAgir ? bouton('plat-r', () => void o.agir((e) => retirerZoneCommune(e, z.id)), 'Retirer') : null;
          if (b) b.dataset.cle = `zone/${z.id}`;
          return h('div', 'cadre-r', h('div', 'ligne-r', icone('lieux'), h('p', '', h('b', '', zones.length > 1 ? `Zone ${i + 1}` : 'La zone'), h('span', 'doux', `${z.l * z.h} m²`)), b, o.voir(`zone/voir/${z.id}`, 'la zone', { x: z.x + z.l / 2, y: z.y + z.h / 2 })));
        }));
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
