import { bouton, h, presser } from '../dom';
import { type VueChronique, lireChronique, lireLignee } from '../lectures';
import { insecables } from '../mode';
import type { Outils, Rubrique } from './outils';

/** La Chronique (maquette b19) : année par année, une ligne par grand moment, écrite toute seule. « Ma maison », ou « Le village ». */
const D_UN_COUP = 60;
export function creerChronique(o: Outils): Rubrique {
  let vue: VueChronique | null = null;
  let maison: string | null = null;
  let choix: 'maison' | 'village' = 'maison';
  let montrees = D_UN_COUP;
  const onglet = (id: typeof choix, nom: string): HTMLElement => {
    const b = bouton('', () => { choix = id; montrees = D_UN_COUP; o.peindre(); }, nom);
    b.dataset.cle = `chronique/${id}`;
    presser(b, choix === id);
    return b;
  };
  return {
    lire(e) { maison = lireLignee(e)?.maison ?? null; return [(vue = lireChronique(e)), maison]; },
    corps() {
      if (!vue) return o.vide('La chronique commence sur la carte.');
      const l = vue[choix];
      // La plus récente en haut ; l'année ne s'écrit qu'une fois.
      const vues = [...l].reverse().slice(0, montrees);
      const s = h('div', 'segments choix-r', onglet('maison', 'Ma maison'), onglet('village', 'Le village'));
      s.setAttribute('role', 'group');
      s.setAttribute('aria-label', 'De qui parle la chronique');
      const suite = l.length > montrees ? bouton('lien-r', () => { montrees += D_UN_COUP; o.peindre(); }, `Plus loin dans le passé (${l.length - montrees})`) : null;
      if (suite) suite.dataset.cle = 'chronique/suite';
      return h('div', 'une-r', s, o.section(choix === 'maison' ? (maison ?? 'Ma maison') : 'Le village', vues.length ? o.cadre('chronique-r', vues.map((x, i) => h('div', 'ligne-r', h('b', 'an-r', vues[i - 1]?.an === x.an ? '' : `An ${x.an}`), h('p', '', insecables(x.texte))))) : o.vide('Rien encore : le village s’écrira quand des familles s’installeront.'), suite));
    },
    reculer: () => false,
    ouvrir() { choix = 'maison'; montrees = D_UN_COUP; },
  };
}
