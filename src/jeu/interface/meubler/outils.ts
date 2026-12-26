import type { Peintre } from '../../../catalogue/peintre';
import { dessinerVignette } from '../../../catalogue/vignette';
import type { EntreeCatalogue } from '../../../catalogue/index';
import type { IdFinition } from '../../../donnees/finitions';
import type { EtatJeu } from '../../contrat';
import { h } from '../dom';
import { icone } from '../icones';
import { peindreOuNeutre } from '../incidents';
import { iconeRoyaume } from '../royaume/icones';
import type { Boite } from './place';
import type { IdRubrique } from './rubriques';

/** Un meuble à prendre. Sans `modele`, il change à chaque pose, comme aujourd'hui. */
export interface Choix {
  type: string;
  modele?: number;
  /** Un objet du dehors, et non un meuble. */
  dehors?: true;
}
/** Ce que les composants lisent du jeu. */
export interface SourceMeubler {
  etat(): EtatJeu;
  /** Le meuble que le joueur a en main ; null : rien, ou autre chose. */
  main?(): Choix | null;
  /** Niveau de richesse du joueur, de 1 à 9 : les listes s'ouvrent là. Absent : 1. */
  niveau?(): number;
  /** Ce meuble est-il accroché à un mur ? On ne propose pas de le tourner. */
  accroche?(meubleId: string): boolean;
  /** L'endroit de l'écran où le petit menu peut aller (px de la fenêtre) ; absent : tout l'élément qui le contient. */
  libre?(): Boite;
}
/** Ce que le joueur demande. Rien n'est changé ici : le jeu applique. */
export interface EvenementsMeubler {
  choisi(x: Choix): void;
  ameliorer(x: { meubleId: string; vers: IdFinition }): void;
  /** Mettre ce meuble-là à la place de celui-ci. */
  remplacer(x: { meubleId: string } & Choix): void;
  modele(x: { meubleId: string; modele: number }): void;
  deplacer(x: { meubleId: string }): void;
  tourner(x: { meubleId: string }): void;
  /** La couleur d'un tapis. */
  couleur(x: { meubleId: string }): void;
  enlever(x: { meubleId: string }): void;
  details(x: { meubleId: string }): void;
}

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
  abris: () => icone('maison'), champs: () => icone('ble'), arbres: () => icone('jardin'), vegetation: () => icone('legumes'), clotures: () => icone('portail'), village: () => icone('lieux'),
  sols: () => icone('sol'), murs: () => icone('mur'), toits: () => icone('toit'), portes: () => icone('porte'), fenetres: () => icone('fenetre'),
  decorer: () => {
    const x = icone('croix');
    x.firstElementChild!.setAttribute('d', VASE);
    return x;
  },
};
export const iconeRubrique = (id: IdRubrique): SVGElement => ICONES[id]();
