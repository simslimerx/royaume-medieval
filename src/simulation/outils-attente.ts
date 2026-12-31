import type { Ordre, Personne } from './contrat';
import type { Monde } from './monde';
import { outilDuTravail, raisonOutil } from './outils';
import { type Travail, raisonBlocage, travailDe } from './travaux';

/** UN ORDRE ATTEND SON OUTIL. Pris par un autre, ou plus un seul : l'ordre reste dans la file (`Ordre.attend`) au lieu de s'effacer, et la personne fait autre chose en attendant. */

/** L'ouvrage que vise un ordre : le champ, sinon ses graines ; le chantier, sinon ses matériaux. */
export function travailDeLOrdre(m: Monde, o: Ordre): Travail | null {
  if (o.genre !== 'travailler' || o.cle === undefined || o.quoi !== undefined) return null;
  const id = o.cle.slice(2);
  return travailDe(m, o.cle) ?? (o.cle[0] === 'p' ? travailDe(m, `s:${id}`) : o.cle[0] === 'c' ? travailDe(m, `a:${id}`) : null);
}
/** Pourquoi cet ordre attend son outil ; null : il ne l'attend pas (ou plus). Une autre raison que l'outil n'est pas une attente. */
export function attendSonOutil(m: Monde, p: Personne, o: Ordre, t: Travail | null = travailDeLOrdre(m, o)): string | null {
  // Une commande d'outil (`j:`) a ses propres raisons.
  if (!m.sim.outils || !t || t.cle[0] === 'j' || !outilDuTravail(m, t)?.requis) return null;
  const raison = raisonOutil(m, t, p.id);
  return raison && raisonBlocage(m, t, p.id) === raison ? raison : null;
}
