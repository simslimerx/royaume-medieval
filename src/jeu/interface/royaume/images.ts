import type { Peintre } from '../../../catalogue/peintre';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { type Personne, dessinerPersonne } from '../../../rendu/personnages';
import { dessinerRessource } from '../../../rendu/ressources';
import { h } from '../dom';
import { peindreOuNeutre } from '../incidents';

/**
 * Les petites images de la bande et de la page, confiées au peintre du jeu, qui les refait au changement de taille. Toujours le dessin de
 * jour, assombri la nuit par la feuille de style : le peintre efface les autres au crépuscule, et la bande restait vide un instant.
 */
export function imageRessource(peintre: Peintre, id: IdRessource): HTMLCanvasElement {
  const c = h('canvas', 'image-res');
  c.setAttribute('aria-hidden', 'true');
  const { nom } = RESSOURCES[id];
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, nom, () => dessinerRessource(canevas.getContext('2d')!, id, canevas.width, { nuit: false })), { nom, cle: `ressource/${id}`, toujours: 'jour' });
  return c;
}

/** Mètres montrés de haut en bas : la tête et les épaules, vues du dessus. */
const CADRE = 1.15;
/** Le marchand ambulant, tel qu'on le voit sur la carte. */
export const MARCHAND_DESSINE: Personne = { graine: 11, role: 'marchand' };
export function portrait(peintre: Peintre, cle: string, nom: string, personne: Personne): HTMLCanvasElement {
  const c = h('canvas', 'portrait');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas) => peindreOuNeutre(canevas, nom, () => {
    const ctx = canevas.getContext('2d')!;
    const e = canevas.height / CADRE;
    ctx.setTransform(e, 0, 0, e, canevas.width / 2, canevas.height / 2);
    dessinerPersonne(ctx, personne, { angle: Math.PI / 2, pose: 'attendre', phase: 0.3, objetPorte: null });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }), { nom, cle: `portrait/${cle}` });
  return c;
}
