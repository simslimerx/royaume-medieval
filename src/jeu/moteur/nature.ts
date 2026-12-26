import { COTE_BLOC_SAUVAGES } from '../../carte/contrat';
import type { Boite } from '../../rendu/formes';

/** Blocs de nature qui touchent une zone. */
export function blocsNature(z: Boite, cote: number): { bx: number; by: number }[] {
  const c = COTE_BLOC_SAUVAGES;
  const res: { bx: number; by: number }[] = [];
  for (let by = Math.max(0, Math.floor(z.y0 / c)); by * c < Math.min(cote, z.y1); by++) for (let bx = Math.max(0, Math.floor(z.x0 / c)); bx * c < Math.min(cote, z.x1); bx++) res.push({ bx, by });
  return res;
}
