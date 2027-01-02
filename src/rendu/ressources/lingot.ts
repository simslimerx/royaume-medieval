import { hacher } from '../alea';
import type { Ctx } from '../meubles/outils';
import { barre } from '../meubles/or-par-terre';
import { type Dessin, etincelle } from './outils';

/** L'image du lingot d'or : le même pain d'or que sur la pile et dans les coffres, vu d'en haut. */
export const lingot_or: Dessin = (t) => {
  barre(t.ctx, 0, 0.03, 0.9, -0.42, 3, 0.07);
  etincelle(t, 0.27, -0.3, 0.14);
};
/** Une charge de lingots posée à terre : deux côte à côte, le troisième en travers par-dessus. */
export function chargeDeLingots(c: Ctx, graine: number, n: number): void {
  for (let k = 0; k < n; k++) barre(c, 0, [-0.13, 0.13, 0][k]!, 0.56, k === 2 ? 1.45 : (hacher(graine, k, 5) - 0.5) * 0.14, graine + k, k === 2 ? 0.08 : 0.06);
}
