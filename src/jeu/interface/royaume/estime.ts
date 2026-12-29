import { h } from '../dom';
import { type LigneEstime, type VueEstime, lireEstime } from '../lectures';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';

/** L'écran Estime et réputation (maquette b18) : ce que pensent ceux qui vivent chez toi, ce que l'on dit de toi au loin, et ce qui les fait bouger. */
const points = (l: LigneEstime): string => { const n = Math.abs(l.points); return `${l.points > 0 ? '+' : '−'}${n < 1 ? n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : Math.round(n)}${l.parSaison ? ' par saison' : ''}`; };
const quand = (j: number): string => (j < 1 ? 'aujourd’hui' : j < 2 ? 'hier' : `il y a ${j} jours`);
export function creerEstime(o: Outils): Rubrique {
  let vue: VueEstime | null = null;
  const cadran = (nom: string, valeur: number): HTMLElement => {
    const aiguille = h('i', '');
    aiguille.style.left = `${Math.max(1, Math.min(99, valeur))}%`;
    const n = h('b', '', String(Math.round(valeur)));
    n.style.left = `${Math.max(4, Math.min(96, valeur))}%`;
    const c = h('div', 'cadran-r', n, h('span', 'bande-r', aiguille), h('div', 'bornes-r', h('span', '', '0'), h('span', '', '50 : ordinaire'), h('span', '', '100')));
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `${nom} : ${Math.round(valeur)} sur 100`);
    return c;
  };
  const liste = (titre: string, l: readonly LigneEstime[]): HTMLElement | null => (l.length ? h('div', '', h('h3', 'sous-titre-r', titre), o.cadre('', l.map((x) => h('div', 'ligne-r', iconeRoyaume(x.points > 0 ? 'valide' : 'baisse'), h('p', '', insecables(x.quoi), x.jours === undefined ? null : h('span', 'doux', quand(x.jours))), h('b', x.points > 0 ? 'gagne-r' : 'manque-r', points(x)))))) : null);
  return {
    lire: (e) => (vue = lireEstime(e)),
    corps() {
      if (!vue) return o.vide('Les familles ne viennent pas encore ici.');
      return h('div', 'colonnes-r deux-un',
        h('div', '', o.section('Estime : ceux qui vivent chez toi', cadran('Estime', vue.estime), vue.vit ? null : h('p', 'doux note-r', 'Elle bougera quand une famille vivra chez toi.'), liste('Ce qui la monte', vue.monteEstime), liste('Ce qui la baisse', vue.baisseEstime)),
          o.section('Réputation : ce qu’on dit au loin', cadran('Réputation', vue.reputation), h('p', 'doux note-r', insecables(vue.phrase)), liste('Ce qui la monte', vue.monteReputation), liste('Ce qui la baisse', vue.baisseReputation))),
        h('div', '', o.section('Ce que cela change', o.cadre('', vue.effets.map((t) => h('div', 'ligne-r', iconeRoyaume('savoir'), h('p', '', insecables(t))))))));
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
