import type { Peintre } from '../../catalogue/peintre';
import { BIJOUX } from '../../donnees/recettes';
import { fautDemander } from './demander';
import { bouton, h } from './dom';
import type { IdBijou, VueBijou } from './lectures';
import { insecables, nouer } from './mode';
import type { QuestionCarte } from './questionCarte';
import { imageRessource } from './royaume/images';

/**
 * « Ou un bijou », sous le cadeau ordinaire, dans la petite carte d'une famille et celle d'une rencontre : les bijoux en réserve, ni portés ni en gage, un par case. On en
 * touche un : il se marque, son effet se lit dessous, et « Offrir » donne celui-là. Rien ne se décide ici : ce qui s'offre et ce que cela donne viennent de la simulation.
 */
export interface RangeeBijoux {
  /** Celui que l'on a marqué, s'il est encore là. */
  choisi(l: readonly VueBijou[]): VueBijou | undefined;
  oublier(): void;
  /** Vide : aucun bijou à offrir. */
  dessiner(l: readonly VueBijou[], effet: (b: VueBijou) => string): HTMLElement[];
}
const FORMES: Readonly<Record<string, string>> = { anneau: 'Anneau', bracelet: 'Bracelet', collier: 'Collier', diademe: 'Diadème', couronne: 'Couronne' };
export const enFeminin = (b: VueBijou): boolean => /^une /.test(b.nom);
/** Dès cent pièces, « Oui » d'abord. */
export const bijouADemander = (b: VueBijou): boolean => fautDemander({ cout: b.valeur });
export const questionBijou = (b: VueBijou): QuestionCarte => ({ titre: `Offrir ${b.nom} ?`, texte: `${enFeminin(b) ? 'Elle' : 'Il'} vaut ${b.valeur} pièces` });

export function creerRangeeBijoux(peintre: Peintre, refaire: () => void): RangeeBijoux {
  let marque: IdBijou | null = null;
  /** Où en est la rangée : la carte se redessine, le doigt garde sa place. */
  let glisse = 0;
  const images = new Map<IdBijou, HTMLCanvasElement>();
  const image = (r: IdBijou): HTMLCanvasElement => { let c = images.get(r); if (!c) images.set(r, (c = imageRessource(peintre, r))); return c; };
  // Offert, ou parti ailleurs : on ne le garde pas marqué pour la prochaine fois.
  const choisi = (l: readonly VueBijou[]): VueBijou | undefined => { const la = l.find((b) => b.ressource === marque); if (!la) marque = null; return la; };
  return {
    choisi,
    oublier() { marque = null; glisse = 0; },
    dessiner(l, effet) {
      if (!l.length) return [];
      const la = choisi(l);
      const rang = h('div', 'bijoux-gens', ...l.map((b) => {
        const e = bouton('', () => { marque = marque === b.ressource ? null : b.ressource; refaire(); }, image(b.ressource), h('b', '', FORMES[BIJOUX[b.ressource].forme] ?? 'Bijou'));
        e.dataset['cle'] = `bijou/${b.ressource}`;
        e.setAttribute('aria-label', insecables(`Choisir ${b.nom}. ${effet(b)}${b.libres > 1 ? ` Tu en as ${b.libres}.` : ''}`));
        e.setAttribute('aria-pressed', String(b === la));
        return e;
      }));
      rang.addEventListener('scroll', () => { glisse = rang.scrollLeft; });
      if (glisse) queueMicrotask(() => { rang.scrollLeft = glisse; });
      const dessous = la && h('p', 'phrase-gens', nouer(effet(la)));
      dessous?.setAttribute('role', 'status');
      return [h('p', 'titre-gens', 'Ou un bijou'), rang, ...(dessous ? [dessous] : [])];
    },
  };
}
