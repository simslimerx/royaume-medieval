import { type PlanTout, batis, contoursPlan, etatInitial, poserPlan, versMonde } from '../../../modele';
import { envPourHeure } from '../../../rendu/env';
import { boite } from '../../../rendu/formes';
import { rendreScene } from '../../../rendu/pipeline';
import { sceneReference } from '../../moteur/scene';

/** Vue du dessus, toit ouvert, d'une maison toute faite. */
export function dessinerPlan(c: HTMLCanvasElement, plan: PlanTout): void {
  const r = poserPlan(etatInitial(5), plan, { x: 10, y: 10 });
  if (!r.ok) throw new Error(r.raison);
  const b = boite([...contoursPlan(plan, { x: 10, y: 10 }).flat(), ...batis(r.etat).flatMap((m) => (m.coins ?? []).map((c) => versMonde(m, c)))]);
  const echelle = Math.min(c.width / (b.x1 - b.x0 + 1.4), c.height / (b.y1 - b.y0 + 1.4));
  rendreScene(c.getContext('2d')!, sceneReference(r.etat, () => 0), envPourHeure(13, { pxParM: echelle }), {
    cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, echelle, px: 0, py: 0, largeur: c.width, hauteur: c.height,
  });
}
