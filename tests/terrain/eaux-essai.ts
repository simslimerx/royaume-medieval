import type { Carte } from '../../src/carte/contrat';
import { bruitDoux } from '../../src/rendu/terrain/bruit';
import type { VueEaux } from '../../src/rendu/terrain';
import { carteEssai } from './cartes';

type Case = { x: number; y: number };
/** Une rivière nord-sud d'environ 7 m, dans une prairie bordée d'un bois. */
export const vallee = (): Carte =>
  carteEssai(72, 21, (x, y) => {
    const d = Math.abs(x - 14 - Math.sin(y / 11) * 2.5) + (bruitDoux(x / 6, y / 6, 3) - 0.5) * 1.2;
    return d < 3.5 ? { sol: 'eau', eau: 'riviere', relief: 20 } : d < 5 ? { sol: 'rive', relief: 26 } : x > 56 + bruitDoux(y / 8, 1, 4) * 5 ? { sol: 'foret', essence: 'mixte', relief: 40 } : { sol: 'plaine', relief: 40 };
  });

/** Suite de cases qui se touchent par un côté, le long d'une ligne brisée. */
export function trace(...points: [number, number][]): Case[] {
  const r: Case[] = [];
  const mettre = (x: number, y: number): void => {
    if (!r.some((c) => c.x === x && c.y === y)) r.push({ x, y });
  };
  for (let i = 1; i < points.length; i++) {
    let [x, y] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const [ax, ay] = [x, y];
    mettre(x, y);
    while (x !== bx || y !== by) {
      const [px, py] = [bx === ax ? 1 : (x - ax) / (bx - ax), by === ay ? 1 : (y - ay) / (by - ay)];
      if (px <= py && x !== bx) x += Math.sign(bx - x);
      else y += Math.sign(by - y);
      mettre(x, y);
    }
  }
  return r;
}
const pave = (x0: number, y0: number, x1: number, y1: number): Case[] => {
  const r: Case[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) r.push({ x, y });
  return r;
};
const seche = (carte: Carte, l: Case[]): Case[] => l.filter((c) => carte.sols[c.y * carte.cote + c.x] !== 1 && carte.eaux[c.y * carte.cote + c.x] === 0);

/** Une dérivation qui revient à la rivière, un étang au bout d'un bras, un fossé, un remblai, et tout ce qui est en chantier. */
export function vueEaux(carte: Carte, part = 0.5): VueEaux {
  const derivation = seche(carte, trace([12, 14], [22, 14], [32, 24], [32, 34], [24, 40], [10, 40])).filter((c) => c.x > 13);
  const bras = trace([33, 28], [38, 28]);
  const etang = pave(39, 24, 46, 32).filter((c) => Math.hypot((c.x - 42.5) / 4.4, (c.y - 28) / 4.8) < 1);
  const neuf = trace([33, 20], [44, 14]);
  const riviere = pave(8, 50, 20, 53).filter((c) => carte.eaux[c.y * carte.cote + c.x] !== 0);
  const avance = neuf.filter((c) => c.x < 40);
  return {
    canaux: [...avance.slice(0, -2).map((c, i) => ({ ...c, age: 0, clair: Math.max(0, 1 - i / 5) })), ...derivation.map((c) => ({ ...c, age: c.y > 25 ? 1 : 0.2 })), ...bras, ...etang],
    fosses: [...trace([26, 48], [36, 48], [44, 56]), ...trace([36, 44], [36, 47]), ...neuf.filter((c) => c.x >= 40)],
    remblais: riviere.map((c) => ({ ...c, age: c.y < 52 ? 0.75 : 0 })),
    enCours: [{ x: 45, y: 56, part, genre: 'creuser' }, { x: 45, y: 57, part: 0, genre: 'creuser' }, { x: 46, y: 57, part: 0, genre: 'creuser' }, { x: 47, y: 57, part: 0, genre: 'creuser' }, ...pave(11, 54, 13, 54).map((c, i) => ({ ...c, part: Math.min(1, part * (0.5 + i * 0.5)), genre: 'remblayer' as const }))],
    front: avance.slice(-2),
  };
}
