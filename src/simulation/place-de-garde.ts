import { planDuNiveau } from '../modele/etages-maison';
import { contient, versLocal } from '../modele/geometrie';
import type { IdRessource } from '../donnees/ressources';
import type { Vec } from '../rendu/contrat';
import type { Stock } from './contrat';
import { feuxDe } from './gens';
import type { Monde } from './monde';
import { gardeDeLaPlace, vinALaPlace } from './sous-sols';
import { type Conteneur, conteneursDe } from './stocks';
import { sousSolsActifs } from './trous';

/** Chaque réserve à sa place : le frais au sous-sol, le sec au grenier. Rien ne change au bas ni aux étages, ni tant que les sous-sols sont éteints. */
type Lu = Pick<Monde, 'etat'>;
const ici = (m: Lu, s: Pick<Stock, 'id'>): Conteneur | undefined => { const k = sousSolsActifs(m.etat) ? conteneursDe(m.etat).get(s.id) : undefined; return k?.auNiveau ? k : undefined; };
/** Un feu brûle-t-il dans la pièce de ce rangement ? « Un foyer allumé ne réchauffe que sa pièce. » */
function auChaud(m: Lu, k: Conteneur): boolean {
  if (!k.auNiveau || k.auNiveau > 0 || !('sim' in m)) return false;
  const h = m.etat.maisons.find((x) => x.id === k.maisonId);
  const plan = h && planDuNiveau(h, k.auNiveau);
  const dans = (p: Vec): string | undefined => plan?.pieces.find((q) => contient(q.contour, versLocal(h!, p)))?.id;
  const la = dans(k);
  const foyers = la ? [...conteneursDe(m.etat).values()].filter((f) => f.genre === 'foyer' && f.maisonId === k.maisonId && f.auNiveau === k.auNiveau && dans(f) === la) : [];
  return foyers.length > 0 && feuxDe(m as Monde).some((f) => f.etat === 'allume' && foyers.some((x) => x.objetId === f.objetId));
}
/** Combien de fois plus longtemps cette denrée se garde dans ce rangement, pour la place où il est. */
export const fraicheurDe = (m: Lu, s: Pick<Stock, 'id'>, r: IdRessource): number => { const k = ici(m, s); return k ? gardeDeLaPlace(r, k.auNiveau!, k.type, auChaud(m, k)) : 1; };
/** À quelle vitesse le vin s'y bonifie, par rapport au bas. */
export const vinIci = (m: Lu, s: Pick<Stock, 'id'>): number => { const k = ici(m, s); return k ? vinALaPlace(k.auNiveau!, auChaud(m, k)) : 1; };
