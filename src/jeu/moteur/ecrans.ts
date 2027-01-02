import { PLIS_PARAVENT, sorteRiche } from '../../donnees/richesses-meubles';
import { poseMonde } from '../../modele/etat';
import type { Boite } from '../../rendu/formes';
import { estFait } from '../../simulation';
import type { EtatJeu } from '../contrat';
import { type Obstacle, ecransDe } from './murs-lumiere';

/** Les panneaux du paravent, l'un après l'autre, dans son repère. */
const PANNEAUX = PLIS_PARAVENT.slice(1).map((b, i) => [PLIS_PARAVENT[i]!, b] as const);
/** Autour de la scène (m) : un paravent juste hors de l'écran fait encore de l'ombre dedans. */
const AUTOUR = 9;
/** Les meubles finis qui arrêtent la lumière, au niveau que l'on regarde. */
export function ecransDesMeubles(etat: EtatJeu, zone: Boite): Obstacle[] {
  return etat.meubles.flatMap((m) => {
    if (sorteRiche(m.type)?.famille !== 'paravent' || m.auNiveau || !estFait(etat, m.id)) return [];
    const p = poseMonde(etat, m);
    return p.x < zone.x0 - AUTOUR || p.x > zone.x1 + AUTOUR || p.y < zone.y0 - AUTOUR || p.y > zone.y1 + AUTOUR ? [] : ecransDe(p, PANNEAUX);
  });
}
