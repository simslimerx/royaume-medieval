import { describe, expect, it } from 'vitest';
import type { Masque } from '../../src/jeu/contrat';
import { placesVoilees } from '../../src/jeu/moteur/voile';
import { peindreBrouillard } from '../../src/rendu/terrain/brouillard';

const N = 24;
/** Un pays de 192 m où l'on a découvert quelques ronds, tirés au sort mais toujours les mêmes. */
function masque(graine: number): Masque {
  let g = graine;
  const alea = (): number => (g = (g * 16807) % 2147483647) / 2147483647;
  const ronds = Array.from({ length: 5 }, () => ({ x: alea() * N, y: alea() * N, r: 3 + alea() * 6 }));
  const lignes = Array.from({ length: N }, (_, y) => {
    const l: number[] = [];
    for (let x = 0; x < N; x++) {
      if (!ronds.some((q) => Math.hypot(q.x - x, q.y - y) < q.r)) continue;
      if (l[l.length - 1] === x) l[l.length - 1] = x + 1;
      else l.push(x, x + 1);
    }
    return l;
  });
  return { largeur: N, hauteur: N, lignes };
}

describe('le voile n’est dessiné que là où il en reste', () => {
  const n = 258;
  it.each([[1, 1], [2, 2], [3, 4], [4, 2], [5, 1], [6, 4]])('pays %i, à %i px par mètre : aucun point voilé n’est oublié, aucun n’est mélangé deux fois', (graine, e) => {
    const image = peindreBrouillard(masque(graine * 7919), 0, 0, n, n, { echelle: e, graine })!;
    const vus = new Uint8Array(n * n);
    for (const p of placesVoilees(image, n)) for (let y = p.y0; y < p.y1; y++) for (let x = p.x0; x < p.x1; x++) vus[y * n + x]!++;
    let [oublies, doubles, pres] = [0, 0, 0];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (vus[y * n + x]! > 1) doubles++;
      if (!image[(y * n + x) * 4 + 3]) continue;
      if (!vus[y * n + x]) oublies++;
      // L'écran lit aussi les voisins du point.
      for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [0, 2]] as const) if (x + a >= 0 && x + a < n && y + b >= 0 && y + b < n && !vus[(y + b) * n + x + a]) pres++;
    }
    expect([oublies, doubles, pres]).toEqual([0, 0, 0]);
  });
  it('transparente partout : rien ; pleine partout : une seule place', () => {
    expect(placesVoilees(new Uint8ClampedArray(n * n * 4), n)).toEqual([]);
    expect(placesVoilees(new Uint8ClampedArray(n * n * 4).fill(255), n)).toEqual([{ x0: 0, y0: 0, x1: n, y1: n }]);
  });
});
