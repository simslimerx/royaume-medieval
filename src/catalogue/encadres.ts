import type { IdRessource } from '../donnees/ressources';
import { coutRessource } from '../economie';
import { type Addition, joursDePaysan, prixEnClair } from './couts';
import { h, icone, lien } from './dom';
import { quantiteLisible, travailLisible } from './mots';
import { type EntreeRessource, ressource } from './ressources';

/** Encadrés de coût et pastilles de ressource. Aucun nombre ici. */

/** Une forme par groupe, pour ne pas compter sur la seule couleur. */
const FORMES: Readonly<Record<EntreeRessource['groupe'], string>> = {
  primaire: 'M20 2a18 18 0 1 0 0 36 18 18 0 0 0 0-36z',
  construction: 'M6 4h28a2 2 0 0 1 2 2v28a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  nourriture: 'M4 4h32v18c0 9-7 15-16 16C11 37 4 31 4 22z',
  bien: 'M20 1.5l16 9.25v18.5L20 38.5 4 29.25v-18.5z',
  importee: 'M20 0l20 20-20 20L0 20z',
};

/** Les deux premières lettres de la ressource, sur la forme et la couleur de son groupe. */
export function pastille(r: EntreeRessource): SVGElement {
  const creer = (balise: string, attributs: Record<string, string>): SVGElement => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', balise) as SVGElement;
    for (const [nom, valeur] of Object.entries(attributs)) e.setAttribute(nom, valeur);
    return e;
  };
  const svg = creer('svg', { viewBox: '0 0 40 40', class: `pastille ${r.groupe}`, 'aria-hidden': 'true' });
  const lettres = creer('text', { x: '20', y: '25.5', 'text-anchor': 'middle' });
  lettres.textContent = r.nom.slice(0, 2);
  svg.append(creer('path', { d: FORMES[r.groupe] }), lettres);
  return svg;
}

/** Petit bouton rond : pastille et nom. */
export const jeton = (r: EntreeRessource): HTMLElement => lien(`#${r.ancre}`, 'jeton', pastille(r), h('span', '', r.nom));

/** La recette ligne à ligne : chaque matériau mène à sa fiche, et le travail ferme la marche. */
export function encadreCout(a: Addition, balise: 'h3' | 'h4' = 'h3'): HTMLElement {
  const materiaux = Object.entries(a.recette.materiaux) as [IdRessource, number][];
  return h('div', 'cout',
    a.titre && h(balise, '', a.titre),
    h('p', 'prix', h('b', '', prixEnClair(a.cout.total)), a.par && h('span', '', a.par)),
    h('p', 'sous', `${joursDePaysan(a.cout.total)}.`.replace(/^./, (c) => c.toUpperCase())),
    h('ul', '',
      ...materiaux.map(([id, q]) => {
        const r = ressource(id);
        return h('li', '', lien(`#${r.ancre}`, '', pastille(r), h('span', 'nom', quantiteLisible(id, q)), h('span', 'montant', prixEnClair(q * coutRessource(id)))));
      }),
      h('li', '', h('span', 'travail', icone('travail'), h('span', 'nom', travailLisible(a.recette)), h('span', 'montant', prixEnClair(a.cout.mainDoeuvre))))),
    a.note && h('p', 'sous note', a.note));
}

export const mentionPrix = (): HTMLElement => h('p', 'sous mention', 'Prix proposés, à ajuster. Le prototype est en mode libre : tout y est gratuit.');
