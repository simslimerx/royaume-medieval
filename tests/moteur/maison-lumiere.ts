import type { EtatJeu, MeublePose } from '../../src/jeu/contrat';
import type { GenreMur, PlanMurs } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';

/** Une maison de deux pièces, son lampadaire contre le mur, et de quoi voir où va la lumière. Sert aux essais et à la vue `noir`. */
export function bati(id0: string, x: number, y: number, coins: [number, number][], murs: [number, number, GenreMur?][], ouvertures: PlanMurs['ouvertures'] = []): PlanMurs {
  let n = 0;
  return accorder({
    id: id0, x, y, angle: 0, graine: 5, toit: 'chaume', pieces: [], salles: [], ouvertures,
    coins: coins.map(([a, b], i) => ({ id: `${id0}-c${i}`, x: a, y: b })), murs: murs.map(([a, b, genre], i) => ({ id: `${id0}-m${i}`, a: `${id0}-c${a}`, b: `${id0}-c${b}`, materiau: 'bois', ...(genre && { genre }) })),
  }, (g) => `${id0}-${g}-${++n}`, null, 'bois');
}
export const porte = (id: string, mur: string, surMur: number, type: 'porte' | 'fenetre' = 'porte', largeur = 1): PlanMurs['ouvertures'][number] => ({ id, type, pieceId: '', cote: 0, position: 0.5, largeur, murId: mur, surMur });
/** Deux pièces de 4 m sur 5 ; une porte entre elles (`dedans`), une porte au sud (`dehors`), une fenêtre à l’ouest. */
export const maison = (id = 'maison-1', x = 6, y = 6): PlanMurs => bati(id, x, y, [[0, 0], [4, 0], [8, 0], [8, 5], [4, 5], [0, 5]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 4]],
  [porte(`${id}-dedans`, `${id}-m6`, 0.5), porte(`${id}-dehors`, `${id}-m4`, 0.5), porte(`${id}-fenetre`, `${id}-m5`, 0.5, 'fenetre')]);

const meuble = (id: string, type: string, x: number, y: number, maisonId: string | null = 'maison-1'): MeublePose => ({ id, type, modele: 0, graine: 3, maisonId, x, y, angle: 0 });
/** `base` : l’état d’un atelier vide. */
export const scene = (base: EtatJeu, heure: number): EtatJeu => ({
  ...base, compteur: 5000, horloge: { ...base.horloge, heure, vitesse: 0 }, maisons: [maison()],
  meubles: [meuble('meuble-1', 'lanterne', 1, 1), meuble('meuble-2', 'tapis', 6, 2.5)],
  exterieurs: [
    { id: 'ext-1', type: 'lampadaire', modele: 0, graine: 1, x: 14.9, y: 8.5, angle: 0 }, { id: 'ext-2', type: 'torche_jardin', modele: 0, graine: 2, x: 8, y: 11.8, angle: 0 },
  ] as EtatJeu['exterieurs'],
});
