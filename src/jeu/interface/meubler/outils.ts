import type { Peintre } from '../../../catalogue/peintre';
import { dessinerVignette } from '../../../catalogue/vignette';
import type { EntreeCatalogue } from '../../../catalogue/index';
import type { IdFinition } from '../../../donnees/finitions';
import { h } from '../dom';
import { icone } from '../icones';
import { peindreOuNeutre } from '../incidents';
import { iconeRoyaume } from '../royaume/icones';
import type { IdRubrique } from './rubriques';

/** Entre deux lectures de ce que l'on a en réserve (ms). */
export const RELIRE = 1500;

export function image(peintre: Peintre, e: EntreeCatalogue, modele = 0, finition?: IdFinition): HTMLCanvasElement {
  const c = h('canvas', 'vignette');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas, nuit) => peindreOuNeutre(canevas, `${e.nom}, modèle ${modele + 1}`, () => dessinerVignette(canevas, e, modele, nuit, undefined, finition)), { nom: `${e.nom}, ${e.modeles[modele] ?? ''}`, cle: `${e.cle}/${modele}${finition ? `/${finition}` : ''}` });
  return c;
}

const VASE = 'M9 11h6M9.500 11c0 2.500-3 3.500-3 6.500 0 2 1.500 3 3 3h5c1.500 0 3-1 3-3 0-3-3-4-3-6.500M12 11V7M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 9.500c-2 0-4-.5-4.500-3M12 9.500c2 0 4-.5 4.500-3';
const ICONES: Readonly<Record<IdRubrique, () => SVGElement>> = {
  dormir: () => icone('meubler'), manger: () => iconeRoyaume('repas'), ranger: () => icone('reserve'), cuisiner: () => iconeRoyaume('chaleur'), travailler: () => icone('plume'),
  abris: () => icone('maison'), ateliers: () => icone('marteau'), champs: () => icone('ble'), arbres: () => icone('jardin'), vegetation: () => icone('legumes'), clotures: () => icone('portail'), village: () => icone('lieux'),
  sols: () => icone('sol'), murs: () => icone('mur'), toits: () => icone('toit'), portes: () => icone('porte'), fenetres: () => icone('fenetre'),
  decorer: () => {
    const x = icone('croix');
    x.firstElementChild!.setAttribute('d', VASE);
    return x;
  },
};
export const iconeRubrique = (id: IdRubrique): SVGElement => ICONES[id]();
