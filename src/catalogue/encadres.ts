import type { IdRessource } from '../donnees/ressources';
import { coutRessource } from '../economie';
import { dessinerRessource } from '../rendu/ressources';
import { type Addition, joursDePaysan, prixEnClair } from './couts';
import { h, icone, lien } from './dom';
import { momentAffiche } from './moment';
import { quantiteLisible, travailLisible } from './mots';
import { type EntreeRessource, ressource } from './ressources';

/** Encadrés de coût et images de ressource. Aucun nombre ici. */

/** Peint dans la page même, au moment affiché : pour les écrans qui n'ont pas confié les images à un peintre. */
function peindreIci(c: HTMLCanvasElement, id: IdRessource): void {
  const cote = Math.round((c.clientWidth || 30) * Math.min(2, window.devicePixelRatio || 1));
  c.width = c.height = cote;
  dessinerRessource(c.getContext('2d')!, id, cote, { nuit: momentAffiche() === 'nuit' });
}
let guetteur: MutationObserver | undefined;
let peindre = (c: HTMLCanvasElement, id: IdRessource): void => {
  c.dataset.ressource = id;
  // Une fois dans la page, pour connaître sa taille.
  requestAnimationFrame(() => peindreIci(c, id));
  if (guetteur) return;
  guetteur = new MutationObserver(() => document.querySelectorAll<HTMLCanvasElement>('canvas[data-ressource]').forEach((x) => peindreIci(x, x.dataset.ressource as IdRessource)));
  guetteur.observe(document.documentElement, { attributes: true, attributeFilter: ['data-moment'] });
};
/** Confie les images de ressource à un peintre, qui les prépare avec les autres dessins de la page. */
export const confierPastilles = (f: (c: HTMLCanvasElement, id: IdRessource) => void): void => {
  peindre = f;
};

/** La petite image d'une ressource. `cote` : taille fixe (px) ; à défaut, celle de la feuille de style. */
export function pastille(r: EntreeRessource, cote?: number): HTMLCanvasElement {
  const c = h('canvas', 'pastille');
  c.setAttribute('aria-hidden', 'true');
  if (cote) c.style.cssText = `flex: none; width: ${cote}px; height: ${cote}px; background: none; box-shadow: none`;
  peindre(c, r.id);
  return c;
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
        return h('li', '', lien(`#${r.ancre}`, '', pastille(r, 34), h('span', 'nom', quantiteLisible(id, q)), h('span', 'montant', prixEnClair(q * coutRessource(id)))));
      }),
      h('li', '', h('span', 'travail', icone('travail'), h('span', 'nom', travailLisible(a.recette)), h('span', 'montant', prixEnClair(a.cout.mainDoeuvre))))),
    a.note && h('p', 'sous note', a.note));
}

export const mentionPrix = (): HTMLElement => h('p', 'sous mention', 'Prix proposés, à ajuster. Le prototype est en mode libre : tout y est gratuit.');
