import { type PlanMaison, SANS_SOL, segmentsMur } from './plan';

/** Dire en pièces une maison faite de murs, pour ce qui ne connaît encore que les pièces. */

const simples = new WeakMap<PlanMaison, boolean>();
/** Une maison qu'on peut dire en pièces sans rien perdre : ni pièce en L, ni muret, ni mur seul, ni pièce ouverte, ni matériau choisi mur par mur. */
export function enPieces(m: PlanMaison): boolean {
  let r = simples.get(m);
  if (r === undefined) {
    const segments = segmentsMur(m);
    r = !m.souvenirs?.length && !m.pieces.some((p) => p.salle || p.sol === SANS_SOL) && !m.ouvertures.some((o) => !o.pieceId || o.libre) && segments.every((s) => s.type !== 'libre' && !s.genre && s.autre !== s.piece);
    if (r) {
      const vus = segmentsMur(nue(m));
      r = vus.length === segments.length && vus.every((s, i) => s.mur === segments[i]!.mur);
    }
    simples.set(m, r);
  }
  return r;
}

const nues = new WeakMap<PlanMaison, PlanMaison>();
/** La même maison, dite en pièces. */
export function nue(m: PlanMaison): PlanMaison {
  let r = nues.get(m);
  if (!r) {
    const { coins: _coins, murs: _murs, salles: _salles, souvenirs: _souvenirs, ...reste } = m;
    nues.set(m, (r = { ...reste, ouvertures: m.ouvertures.map(({ murId: _murId, surMur: _surMur, ...o }) => o) }));
  }
  return r;
}
