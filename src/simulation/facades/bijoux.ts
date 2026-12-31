/** Ce que `src/simulation/index.ts` montre des bijoux. Les gestes : `offrirCadeau`, `offrirA`, `doter` (un bijou en dernier), `emprunter` (les clés de `lirePrets`). */
import * as bijoux from '../bijoux';
import { sure } from '../lectures';

export type { VueBijou } from '../bijoux';
export { type IdBijou, IDS_BIJOUX } from '../../donnees/recettes';
export const lireBijoux = sure('lireBijoux', () => bijoux.lireBijoux, (): never[] => []);
