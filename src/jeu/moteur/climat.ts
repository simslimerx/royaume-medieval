import { climatPour } from '../../carte/saisons';
import type { Climat } from '../../carte/contrat';

/**
 * Le climat avance sans cesse, mais rien ne peut être repeint à chaque instant. On l’arrondit à la demi-journée :
 * une douzaine de petits pas par changement de saison, et chaque pas se fond dans le suivant (voir `Monde`).
 */
export const PAS_CLIMAT = 0.5;

export interface Cran {
  /** Vide en plein été et en Atelier : les dessins sont alors ceux de toujours. */
  cle: string;
  climat?: Climat;
}

export const SANS_CLIMAT: Cran = { cle: '' };

const connus = new Map<string, Cran>();

/** Cran du climat pour un nombre de jours écoulés. Deux instants au climat pareil rendent le même objet. */
export function cranClimat(jour: number): Cran {
  const climat = climatPour(Math.round(jour / PAS_CLIMAT) * PAS_CLIMAT);
  const { printemps, ete, automne, hiver } = climat.poids;
  const n = (v: number): number => Math.round(v * 100);
  if (n(ete) === 100 && !n(climat.neige) && !n(climat.gel)) return SANS_CLIMAT;
  const cle = [printemps, automne, hiver, climat.neige, climat.gel].map(n).join('.');
  let c = connus.get(cle);
  if (!c) {
    if (connus.size > 200) connus.clear();
    connus.set(cle, (c = { cle, climat }));
  }
  return c;
}
