import { PLIS_PARAVENT, sorteRiche } from '../../donnees/richesses-meubles';
import { poseMonde } from '../../modele/etat';
import type { Boite } from '../../rendu/formes';
import { estFait } from '../../simulation';
import type { EtatJeu } from '../contrat';
import { type Obstacle, ecransDe } from './murs-lumiere';

/** Les panneaux du paravent, l'un après l'autre, dans son repère. Chacun dépasse un peu (m) : à la charnière, aucun jour ne passe, comme au coin de deux murs. */
const DEPASSE = 0.04;
const PANNEAUX = PLIS_PARAVENT.slice(1).map((b, i) => {
  const a = PLIS_PARAVENT[i]!; const l = Math.hypot(b.x - a.x, b.y - a.y); const [x, y] = [((b.x - a.x) / l) * DEPASSE, ((b.y - a.y) / l) * DEPASSE];
  return [{ x: a.x - x, y: a.y - y }, { x: b.x + x, y: b.y + y }] as const;
});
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
