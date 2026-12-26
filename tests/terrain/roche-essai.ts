import type { Carte, Roche } from '../../src/carte/contrat';
import type { VueRoche } from '../../src/simulation/montagne';
import type { FilonVu } from '../../src/rendu/terrain';
import { masqueVide } from '../../src/modele/masque';
import { carteEssai } from './cartes';

type Case = { x: number; y: number };
const pave = (x0: number, y0: number, x1: number, y1: number): Case[] => {
  const r: Case[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) r.push({ x, y });
  return r;
};

/** Une falaise : montagne au nord de y = 30, prairie au sud. */
export const falaise = (roche: Roche = 'granit'): Carte =>
  carteEssai(64, 11, (x, y) => (y < 30 ? { sol: 'montagne', roche, relief: 60 + (30 - y) * 4 } : y < 33 ? { sol: 'coteau', relief: 50 } : { sol: 'plaine', relief: 40 }));

const GALERIES: Case[] = [...pave(10, 18, 10, 29).reverse(), ...pave(11, 22, 17, 22), ...pave(15, 18, 17, 21)];
const SALLE: Case[] = [{ x: 24, y: 29 }, ...pave(23, 28, 27, 29).filter((c) => c.x !== 24 || c.y !== 29), ...pave(22, 24, 28, 27), ...pave(24, 21, 26, 23)];
const CARRIERE = pave(36, 24, 47, 29).concat(pave(38, 21, 45, 23));

/** Ce que rendrait `roche(etat)`, écrit à la main : une mine, une demeure, une carrière, et trois creusements en cours. */
export function vueEssai(part = 0.5): VueRoche {
  const carriere = masqueVide(64, 64);
  const lignes = carriere.lignes.map((_, y) => {
    const xs = CARRIERE.filter((c) => c.y === y).map((c) => c.x);
    return xs.length ? [Math.min(...xs), Math.max(...xs) + 1] : [];
  });
  return {
    carriere: { ...carriere, lignes },
    galeries: GALERIES,
    etais: GALERIES.filter((_, i) => i % 2 === 0).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5, angle: c.x > 10 ? 0 : Math.PI / 2 })),
    bouches: [{ x: 10.5, y: 30, angle: Math.PI / 2, de: 'galerie' }, { x: 24.5, y: 30, angle: Math.PI / 2, de: 'salle' }, { x: 26.5, y: 30, angle: Math.PI / 2, de: 'salle' }],
    demeures: [{ id: 'demeure:24,29', cases: SALLE, surface: SALLE.length, meubles: [] }],
    projets: [
      { id: 'roche-1', forme: 'galerie', reste: pave(18, 22, 20, 22), front: { x: 18, y: 22, part } },
      { id: 'roche-2', forme: 'carriere', reste: pave(39, 19, 44, 20), front: { x: 41, y: 20, part } },
      { id: 'roche-3', forme: 'galerie', reste: pave(31, 26, 31, 29), front: { x: 31, y: 29, part } },
    ],
  };
}
export const FILONS_ESSAI: readonly FilonVu[] = [
  { ressource: 'fer', x: 16, y: 20, rayon: 4.5, richesse: 'riche' },
  { ressource: 'or', x: 9, y: 18, rayon: 3, richesse: 'bon' },
  { ressource: 'cuivre', x: 42, y: 21, rayon: 5, richesse: 'bon' },
];
