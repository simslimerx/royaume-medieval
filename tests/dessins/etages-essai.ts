import type { VueRoche } from '../../src/simulation/montagne';
import { type FilonVu, type LampeMine, type PuitsMine, soutenementsEtage } from '../../src/rendu/terrain';

type Case = { x: number; y: number };
const pave = (x0: number, y0: number, x1: number, y1: number): Case[] => {
  const r: Case[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) r.push({ x, y });
  return r;
};
const vueDe = (galeries: Case[], etais: VueRoche['etais'], front?: VueRoche['projets'][number]): VueRoche => ({ carriere: null, galeries, etais, bouches: [], demeures: [], projets: front ? [front] : [] });

/** Un étage profond, écrit à la main : on arrive à gauche, une galerie, un détour, un puits qui redescend à droite. */
export function etageEssai(etage: number, part = 1, reste = 1): { vue: VueRoche; lampes: LampeMine[]; puits: PuitsMine[]; filons: FilonVu[] } {
  const galeries = [...pave(14, 22, 18, 22), ...pave(18, 18, 18, 21).reverse(), ...pave(14, 23, 14, 25), ...pave(15, 25, 19, 25), ...pave(13, 20, 14, 21), ...pave(11, 20, 12, 20).reverse()];
  const { etais, lampes } = soutenementsEtage(galeries, etage, [{ x: 18, y: 18 }, { x: 14, y: 22 }]);
  const metaux = ({ '-1': ['fer', 'charbon'], '-2': ['minerai_cuivre', 'minerai_etain'], '-3': ['minerai_argent', 'minerai_plomb'], '-4': ['minerai_or', 'fer'], '-5': ['diamant_brut', 'emeraude_brute'] } as Record<string, [string, string]>)[String(etage)]!;
  return {
    vue: vueDe(galeries, etais, { id: 'roche-1', forme: 'galerie', reste: pave(20, 25, 21, 25), front: { x: 20, y: 25, part: 0.6 } }),
    lampes,
    puits: [{ x: 18.5, y: 18.5, sens: 'descend', part }, { x: 14.5, y: 22.5, sens: 'arrive', part }],
    filons: [{ ressource: metaux[0], x: 19, y: 24.5, rayon: 2.4, richesse: 'riche', reste }, { ressource: metaux[1], x: 12.5, y: 20, rayon: 2, richesse: 'riche', reste }] as FilonVu[],
  };
}
const DESSUS = [...pave(9, 18, 9, 28), ...pave(10, 23, 14, 23), ...pave(14, 22, 14, 22), ...pave(10, 19, 22, 19), ...pave(22, 20, 22, 26)];
/** L'étage du dessus : son puits tombe au pied de l'échelle de l'étage d'essai. */
export const ETAGE_DESSUS: { vue: VueRoche; puits: PuitsMine[] } = { vue: vueDe(DESSUS, soutenementsEtage(DESSUS, -1).etais), puits: [{ x: 14.5, y: 22.5, sens: 'descend' }] };
