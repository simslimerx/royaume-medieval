/**
 * Un point est-il dans l'ombre d'un objet ? L'ombre est un tas de triangles (x, y, hauteur), chaque sommet glissant au sol selon sa hauteur et le soleil. Une
 * maison en a des milliers : les essayer tous pour chaque passant coûtait plus que de dessiner la foule.
 *
 * Un point `p` est couvert si un point (x, y, h) d'un triangle vérifie p = (x, y) + soleil × h. Ce point est donc, vu d'en haut et sans soleil, quelque part
 * sur le segment qui va de `p` à p − soleil × (hauteur la plus grande). Les triangles sont rangés une fois pour toutes par cases, sans le soleil : on n'essaie que
 * ceux des cases que ce segment traverse.
 */
const CASE = 0.5;

export class OmbreAuSol {
  private readonly cases = new Map<number, number[]>();
  private haut = 0;

  /** `sommets` : trois nombres par sommet, neuf par triangle. */
  constructor(private readonly sommets: ArrayLike<number>) {
    const v = sommets;
    for (let i = 0; i + 8 < v.length; i += 9) {
      this.haut = Math.max(this.haut, v[i + 2]!, v[i + 5]!, v[i + 8]!);
      const [x0, x1] = [Math.min(v[i]!, v[i + 3]!, v[i + 6]!), Math.max(v[i]!, v[i + 3]!, v[i + 6]!)];
      const [y0, y1] = [Math.min(v[i + 1]!, v[i + 4]!, v[i + 7]!), Math.max(v[i + 1]!, v[i + 4]!, v[i + 7]!)];
      for (let j = Math.floor(y0 / CASE); j <= Math.floor(y1 / CASE); j++) for (let k = Math.floor(x0 / CASE); k <= Math.floor(x1 / CASE); k++) {
        const cle = j * 65536 + k;
        const la = this.cases.get(cle);
        if (la) la.push(i);
        else this.cases.set(cle, [i]);
      }
    }
  }

  /** (px, py) et le soleil (ux, uy), dans le repère de l'objet. */
  couvre(px: number, py: number, ux: number, uy: number): boolean {
    const [bx, by] = [px - ux * this.haut, py - uy * this.haut];
    // Un rien de marge : un triangle qui finit au bord d'une case.
    const e = 1e-6;
    const [y0, y1] = [Math.min(py, by) - e, Math.max(py, by) + e];
    for (let j = Math.floor(y0 / CASE); j * CASE <= y1; j++) {
      // La part du segment qui passe dans cette rangée.
      let [a, b] = [px, bx];
      if (Math.abs(by - py) > 1e-9) {
        const t = (y: number): number => Math.max(0, Math.min(1, (y - py) / (by - py)));
        [a, b] = [px + (bx - px) * t(j * CASE - e), px + (bx - px) * t((j + 1) * CASE + e)];
      }
      for (let k = Math.floor((Math.min(a, b) - e) / CASE); k * CASE <= Math.max(a, b) + e; k++) for (const i of this.cases.get(j * 65536 + k) ?? []) if (this.dans(i, px, py, ux, uy)) return true;
    }
    return false;
  }

  private dans(i: number, px: number, py: number, ux: number, uy: number): boolean {
    const v = this.sommets;
    const ax = v[i]! + ux * v[i + 2]! - px, ay = v[i + 1]! + uy * v[i + 2]! - py;
    const bx = v[i + 3]! + ux * v[i + 5]! - px, by = v[i + 4]! + uy * v[i + 5]! - py;
    const cx = v[i + 6]! + ux * v[i + 8]! - px, cy = v[i + 7]! + uy * v[i + 8]! - py;
    const d1 = ax * by - ay * bx, d2 = bx * cy - by * cx, d3 = cx * ay - cy * ax;
    // Un triangle réduit à un trait ne couvre rien.
    if (d1 === 0 && d2 === 0 && d3 === 0) return false;
    return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
  }
}
