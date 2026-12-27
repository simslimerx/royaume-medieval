import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type VueMetier, type VueMetiers, lireMetiers } from '../lectures';
import { accorder } from '../outillage';
import type { Outils, Rubrique } from './outils';

/** La liste des métiers : ceux que l'on a chez soi, ceux qui serviraient, les autres, et en gris ceux dont l'ouvrage n'existe pas encore. */

export interface GroupeMetiers { titre: string; metiers: VueMetier[]; gris?: true }
export function rangerMetiers(l: readonly VueMetier[]): GroupeMetiers[] {
  const la = l.filter((m) => !m.grise);
  const groupes: GroupeMetiers[] = [
    { titre: 'Chez toi', metiers: la.filter((m) => m.gens.length) },
    { titre: 'Utiles en ce moment', metiers: la.filter((m) => !m.gens.length && m.utile) },
    { titre: 'Les autres métiers', metiers: la.filter((m) => !m.gens.length && !m.utile) },
    { titre: 'Plus tard', metiers: l.filter((m) => m.grise), gris: true },
  ];
  return groupes.filter((g) => g.metiers.length);
}
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export function creerMetiers(o: Outils): Rubrique {
  let vue: VueMetiers | null = null;
  let ouvert: string | null = null;
  const ligne = (m: VueMetier): HTMLElement => {
    const la = ouvert === m.id;
    const b = bouton('ligne-r depliant-r', () => { ouvert = la ? null : m.id; o.peindre(); }, h('span', 'texte-r', h('b', '', majuscule(m.nom)), m.gens.length ? h('span', 'doux', m.gens.map((g) => g.nom).join(', ')) : null), icone('retour'));
    b.dataset.cle = `metier/${m.id}`;
    b.setAttribute('aria-expanded', String(la));
    return h('div', 'pli-r', b, la ? h('div', 'dedans-r', m.dit ? h('p', '', m.dit) : null, m.chiffre ? h('p', 'doux', `${majuscule(m.chiffre)}.`) : null, ...m.gens.map((g) => h('p', 'doux', `${g.nom} : ${accorder(g.maitrise, g.femme)}`)), h('p', 'doux', `Salaire habituel : ${o.nombre(m.salaire)} pièce${m.salaire > 1 ? 's' : ''} par jour.`)) : null);
  };
  const gris = (m: VueMetier): HTMLElement => {
    const b = bouton('ligne-r gris-r', () => {}, h('span', 'texte-r', h('b', '', majuscule(m.nom)), m.raison ? h('span', 'doux', majuscule(m.raison)) : null));
    b.disabled = true;
    return b;
  };
  return {
    lire(etat) { return (vue = lireMetiers(etat)); },
    corps() {
      if (!vue) return o.vide('Rien à montrer pour le moment.');
      const { intendant, metiers } = vue;
      return h('div', '', intendant ? o.section('Ton intendant', o.cadre('', [h('div', 'ligne-r', icone('moi'), h('p', '', h('b', '', intendant.nom), h('span', '', intendant.phrase)))])) : null,
        ...rangerMetiers(metiers).map((g) => o.section(g.titre, h('div', 'cadre-r metiers-r', ...g.metiers.map(g.gris ? gris : ligne)))));
    },
    reculer: () => false,
    ouvrir() { ouvert = null; },
  };
}
