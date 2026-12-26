import { type Dallage, COTE_DALLE, type EtatJeu } from '../contrat';

/** Sols peints dehors : une rue pavée qui tourne, un chemin de terre qui la croise, du gravier, une cour à trou, un parquet et du marbre. */
export function avecSols(etat: EtatJeu, x: number, y: number): EtatJeu {
  const [largeur, hauteur] = [etat.terrain.largeur, etat.terrain.hauteur].map((v) => Math.floor(v / COTE_DALLE)) as [number, number];
  const rue = (px: number): number => 6.5 + (px > 8 ? (px - 8) * 0.35 : 0);
  const sols: [string, (px: number, py: number) => boolean][] = [
    ['paves', (px, py) => px > -48 && px < 48 && Math.abs(py - rue(px)) < 2],
    ['terre_battue', (px, py) => py > -30 && py < 40 && Math.abs(px + 6 - Math.sin(py / 7) * 2) < 1.5],
    ['gravier', (px, py) => Math.hypot(px - 5, py + 1) < 3],
    ['pierre', (px, py) => px > 9 && px < 17 && py > -6 && py < 1 && !(px > 12 && px < 14 && py > -3.5 && py < -1.5)],
    ['bois', (px, py) => px > -16 && px < -11 && py > -5 && py < 0],
    ['parquet_royal', (px, py) => px > -11 && px < -9 && py > -5 && py < 0],
  ];
  const pris = new Set<number>();
  const dallages: Dallage[] = sols.map(([sol, dans], n) => ({
    id: `sol-${n}`, sol, graine: 11 + n * 7,
    cases: {
      largeur, hauteur,
      lignes: Array.from({ length: hauteur }, (_, j) => {
        const l: number[] = [];
        const py = (j + 0.5) * COTE_DALLE - y;
        if (Math.abs(py) > 60) return l;
        for (let i = Math.max(0, Math.floor((x - 60) / COTE_DALLE)); i < Math.min(largeur, (x + 60) / COTE_DALLE); i++) {
          if (!dans((i + 0.5) * COTE_DALLE - x, py) || pris.has(j * largeur + i)) continue;
          pris.add(j * largeur + i);
          if (l[l.length - 1] === i) l[l.length - 1] = i + 1;
          else l.push(i, i + 1);
        }
        return l;
      }),
    },
  }));
  return { ...etat, traces: [], dallages };
}
