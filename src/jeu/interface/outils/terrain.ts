import type { Vec } from '../../../rendu/contrat';
import type { Session } from '../session';
import type { GesteOutil, Outil } from './types';

/** Terrain (sur la carte seulement) : le doigt peint des cases ; deux doigts bougent la carte. */

/** En deçà, un trait interrompu par un deuxième doigt était le début d'un zoom (px). */
const TRAIT_VOULU = 70;

class Trait implements GesteOutil {
  readonly defile = true;
  private dernier: Vec;
  private parcouru = 0;

  constructor(private readonly s: Session, depart: Vec) {
    this.dernier = s.camera.versMonde(depart);
    s.pinceau.commencer();
    s.pinceau.passer(s.partie.etat, this.dernier, this.dernier);
  }
  get auDeuxieme(): 'annuler' | 'finir' {
    return this.parcouru < TRAIT_VOULU ? 'annuler' : 'finir';
  }
  bouger(doigt: Vec): void {
    const { s } = this;
    const p = s.camera.versMonde(doigt);
    this.parcouru += Math.hypot(p.x - this.dernier.x, p.y - this.dernier.y) * s.camera.vue.echelle;
    s.pinceau.passer(s.partie.etat, this.dernier, p);
    this.dernier = p;
  }
  private fin(garder: boolean): void {
    const { s } = this;
    s.pinceau.finirTrait(garder);
    s.pinceau.ici = null;
    s.pinceau.suivre(s.partie.etat);
    const { raison } = s.pinceau.apercu;
    // Pour un champ, le bandeau dit déjà pourquoi.
    if (garder && raison && s.pinceau.travail !== 'champ') s.avis(raison, 'limite');
    s.version++;
  }
  finir(): void {
    this.fin(true);
  }
  annuler(): void {
    this.fin(false);
  }
}

export const terrain: Outil = {
  viser: () => null,
  toucher(s, ecran) {
    new Trait(s, ecran).finir();
  },
  saisir: (s, depart, ici) => {
    const t = new Trait(s, depart);
    t.bouger(ici);
    return t;
  },
};
