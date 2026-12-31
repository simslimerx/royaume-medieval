import type { Peintre } from '../../../catalogue/peintre';
import { dessinerVignette } from '../../../catalogue/vignette';
import type { EntreeCatalogue } from '../../../catalogue/index';
import type { IdFinition } from '../../../donnees/finitions';
import { h } from '../dom';
import { peindreOuNeutre } from '../incidents';

/** Entre deux lectures de ce que l'on a en réserve (ms). */
export const RELIRE = 1500;

export function image(peintre: Peintre, e: EntreeCatalogue, modele = 0, finition?: IdFinition): HTMLCanvasElement {
  const c = h('canvas', 'vignette');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas, nuit) => peindreOuNeutre(canevas, `${e.nom}, modèle ${modele + 1}`, () => dessinerVignette(canevas, e, modele, nuit, undefined, finition)), { nom: `${e.nom}, ${e.modeles[modele] ?? ''}`, cle: `${e.cle}/${modele}${finition ? `/${finition}` : ''}` });
  return c;
}
