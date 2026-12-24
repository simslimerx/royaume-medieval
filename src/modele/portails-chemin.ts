import type { EtatJeu, Portail, TracePose } from '../jeu/contrat';
import { solPeintEn } from './dallage';
import type { Numeros } from './etat';
import { distance } from './geometrie';
import { longueurLigne, acceptePortail, bornerLargeur, placerPortail } from './portails';
import { segmentsTrace } from './regles';

/** Un chemin a moins que cela d'un bord à l'autre, mesuré le long de la clôture (m) ; plus large, c'est une cour. */
export const CHEMIN_MAX = 4.5;
const PAS = 0.1;
/** Il faut du sol peint à cette distance de chaque côté (m) : une clôture qui longe le bord d'une cour n'en a que d'un. */
const DE_PART_ET_D_AUTRE = 1;

/**
 * La clôture qu'on pose, avec un portail à chaque chemin peint qu'elle traverse d'un bord à l'autre. `depuis` : on ne regarde que ce qui
 * vient d'être tracé, à partir de ces mètres, pour ne pas remettre ailleurs un portail que le joueur a ôté.
 */
export function ouvrirSurChemins(etat: EtatJeu, t: TracePose, n: Numeros, depuis = 0): { trace: TracePose; poses: number } {
  if (!etat.dallages || !acceptePortail(t.type)) return { trace: t, poses: 0 };
  const total = longueurLigne(t);
  const points: { s: number; peint: boolean; traverse: boolean }[] = [];
  let fait = 0;
  for (const [a, b] of segmentsTrace(t)) {
    const l = distance(a, b);
    if (l < 1e-6) continue;
    const [u, v] = [(b.x - a.x) / l, (b.y - a.y) / l];
    const pas = Math.ceil(l / PAS);
    for (let i = points.length ? 1 : 0; i <= pas; i++) {
      const d = (l * i) / pas;
      const [x, y] = [a.x + u * d, a.y + v * d];
      const peint = solPeintEn(etat, { x, y }) !== null;
      // Un chemin peut passer de biais.
      const cote = (k: number): boolean => [0, -0.5, 0.5, -1, 1, -1.5, 1.5].some((w) => solPeintEn(etat, { x: x + u * w - v * k, y: y + v * w + u * k }) !== null);
      points.push({ s: fait + d, peint, traverse: peint && cote(DE_PART_ET_D_AUTRE) && cote(-DE_PART_ET_D_AUTRE) });
    }
    fait += l;
  }
  let trace = t;
  let poses = 0;
  for (let i = 0; i < points.length;) {
    if (!points[i]!.peint) { i++; continue; }
    let j = i;
    while (j + 1 < points.length && points[j + 1]!.peint) j++;
    const [x, y] = [points[i]!.s, points[j]!.s];
    const milieu = points[Math.floor((i + j) / 2)]!;
    // Une clôture qui commence ou finit sur le chemin ne le ferme pas.
    const entier = i > 0 && j < points.length - 1;
    if (entier && milieu.traverse && y - x < CHEMIN_MAX && y >= depuis && !trace.portails?.some((p) => p.ou + p.largeur / 2 > x && p.ou - p.largeur / 2 < y)) {
      const s = (x + y) / 2;
      const place = placerPortail(trace, s, Math.min(bornerLargeur(y - x), total));
      if (place && Math.abs(place.s - s) <= 1) {
        const p: Portail = { id: n.id('portail'), ou: place.s, largeur: place.largeur, modele: 0 };
        trace = { ...trace, portails: [...(trace.portails ?? []), p] };
        poses++;
      }
    }
    i = j + 1;
  }
  return { trace, poses };
}
