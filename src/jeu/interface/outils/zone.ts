import { GRENIER, appuiDe, estCommence, etageDe, planDuNiveau } from '../../../modele';
import { piecesFermees } from '../../../modele/chantier-etages';
import { versMonde } from '../../../modele/geometrie';
import { type PlanMaison, contoursExterieurs, segmentsMur } from '../../../modele/plan';
import { boiteMaison } from '../../../modele/etat';
import { decaler } from '../../../rendu/formes';
import type { Vec } from '../../../rendu/contrat';
import type { Session } from '../session';

/**
 * La zone à peindre d'un étage : l'intérieur de ses murs, ou de ceux du bas tant qu'il n'est que commencé, et sous le toit pour un grenier. Le trait,
 * l'aperçu et le sol s'y arrêtent.
 */
export interface ZoneDuNiveau { /** Dans le monde. */ readonly contours: readonly (readonly Vec[])[]; /** Ceux où rien ne se peint en dehors : un étage commencé, un grenier. */ readonly fermes: readonly (readonly Vec[])[]; /** Il n'y a que de ceux-là. */ readonly fermee: boolean }

/** Le demi-mur, qui se voit par-dessus le sol (m). */
const MUR = 0.14;
const vues = new WeakMap<PlanMaison, Map<number, readonly (readonly Vec[])[]>>();
function contoursDe(h: PlanMaison, n: number): readonly (readonly Vec[])[] {
  let m = vues.get(h);
  if (!m) vues.set(h, (m = new Map()));
  let r = m.get(n);
  if (!r) {
    const p = planDuNiveau(h, estCommence(h, n) ? appuiDe(h, n) : n)!;
    const bords = contoursExterieurs(segmentsMur({ ...p, pieces: piecesFermees(p) }));
    m.set(n, (r = bords.map((c) => decaler(c, -MUR).map((q) => versMonde(h, q)))));
  }
  return r;
}
/** Null : on est en bas, ou l'on ne tient pas un sol. */
export function zoneDuNiveau(s: Session): ZoneDuNiveau | null {
  const { niveau: n, reel } = s.partie;
  // Sous la terre, la zone peut dépasser la maison : c'est le pinceau qui dit où l'on s'arrête (`brosse.ts`).
  if (!n || n < 0 || s.visite || s.main?.genre !== 'sol') return null;
  const { camera } = s;
  const z = camera.zone;
  const [a, b] = [camera.versMonde({ x: z.x0, y: z.y0 }), camera.versMonde({ x: z.x1, y: z.y1 })];
  const la = reel.maisons.filter((h) => { if (!etageDe(h, n)) return false; const q = boiteMaison(h); return q.x0 < b.x && q.x1 > a.x && q.y0 < b.y && q.y1 > a.y; });
  const closes = la.filter((h) => n === GRENIER || estCommence(h, n));
  return la.length ? { contours: la.flatMap((h) => contoursDe(h, n)), fermes: closes.flatMap((h) => contoursDe(h, n)), fermee: closes.length === la.length } : null;
}
