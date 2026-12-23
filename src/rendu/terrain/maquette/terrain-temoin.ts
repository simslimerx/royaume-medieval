import { type Carte, type Climat, ROCHES, type Roche, SOLS } from '../../../carte/contrat';
import { bruitDoux } from '../bruit';

/** Le morceau de montagne de la maquette : 26 × 30 m, la montagne en haut, un peu de prairie en bas. */
export const LARGEUR = 26;
export const HAUTEUR = 30;
const COTE = 40;

export const CLIMAT: Climat = { saison: 'printemps', jourDeSaison: 8, annee: 1, poids: { printemps: 0.7, ete: 0.3, automne: 0, hiver: 0 }, neige: 0, gel: 0 };

/** Ordonnée du pied de la montagne à l'abscisse x. */
export const pied = (x: number): number => 21 + (bruitDoux(x / 4.5, 0, 3) - 0.5) * 1.6 - Math.max(0, 5 - x) * 0.35 - Math.max(0, x - 22) * 0.4;

export function carteTemoin(roche: Roche): Carte {
  const n = COTE * COTE;
  const carte: Carte = {
    graine: 17, taille: 'petite', cote: COTE, sols: new Uint8Array(n), eaux: new Uint8Array(n), relief: new Uint8Array(n), varietes: new Uint8Array(n),
    depart: { x: 0, y: 0 }, lieux: [], gisements: [],
  };
  for (let y = 0; y < COTE; y++) {
    for (let x = 0; x < COTE; x++) {
      const i = y * COTE + x;
      const h = pied(x + 0.5) - y - 0.5;
      const sol = h > 0 ? 'montagne' : h > -1.6 ? 'coteau' : 'plaine';
      carte.sols[i] = SOLS.indexOf(sol);
      carte.varietes[i] = h > 0 ? ROCHES.indexOf(roche) : 0;
      // Un sommet en haut à droite, une épaule à gauche.
      const bosse = (cx: number, cy: number, r: number): number => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
      const cime = bosse(17.5, 2, 12) * 120 + bosse(4, 8, 6.5) * 46 + bosse(25, 13, 5) * 26 + (bruitDoux(x / 7, y / 7, 5) - 0.5) * 34;
      carte.relief[i] = Math.max(20, Math.round(50 + Math.max(0, h) * 1.2 + (h > 0 ? cime : 0)));
    }
  }
  return carte;
}
