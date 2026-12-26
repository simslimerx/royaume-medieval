import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { pieceSous } from './etat';
import { distance, fois, moins, plus, rectangle, scalaire, segmentDans, unitaire } from './geometrie';
import { batisAutour, boitePoint } from './index-spatial';
import { chezSoi } from './monde';
import { type Trait, croise, mursMonde } from './murs-monde';
import { dansTerrain, fauteNature, noyau, ramener } from './regles';

/** Trouver une place à un meuble : ce sont les murs qui comptent, jamais la découpe d'une pièce en L. */

/** Phrase de refus quand un meuble n'a nulle part où aller. */
export const MEUBLE_COINCE = 'Un meuble gêne à cet endroit, et il n’y a pas de place pour le ranger.';

/**
 * Place la plus proche de `pose` où le meuble ne traverse aucun mur et que `permis` accepte ; null s'il n'y en a pas à côté.
 * On le pousse d'un côté ou de l'autre des murs qui le gênent, trois fois de suite au plus (un coin).
 */
export function chercherPlace(pose: Vec, angle: number, l: number, h: number, murs: readonly Trait[], permis: (c: Vec, emprise: Vec[]) => boolean): Vec | null {
  let essais: Vec[] = [pose];
  let mieux: Vec | null = null;
  for (let tour = 0; tour < 4 && essais.length; tour++) {
    const suite: Vec[] = [];
    for (const c of essais) {
      const emprise = noyau(c, angle, l, h);
      const genants = murs.filter(([a, b]) => segmentDans(emprise, a, b));
      if (!genants.length) {
        if (permis(c, emprise) && (!mieux || distance(c, pose) < distance(mieux, pose) - 1e-9)) mieux = c;
        continue;
      }
      for (const [a, b] of genants) {
        const u = unitaire(moins(b, a));
        const n = { x: u.y, y: -u.x };
        const ecarts = emprise.map((p) => scalaire(moins(p, a), n));
        suite.push(plus(c, fois(n, 1e-6 - Math.min(...ecarts))), plus(c, fois(n, -1e-6 - Math.max(...ecarts))));
      }
    }
    essais = suite.filter((c) => !mieux || distance(c, pose) < distance(mieux, pose)).sort((x, y) => distance(x, pose) - distance(y, pose)).slice(0, 12);
  }
  return mieux;
}

/** Position valable la plus proche pour un meuble (monde), du même côté des murs que le point visé ; null s'il ne tient pas. */
export function placerMeuble(etat: EtatJeu, vise: Vec, angle: number, l: number, h: number): Vec | null {
  // Le doigt a dépassé le bord du terrain : le meuble s'y arrête.
  const centre = pieceSous(etat, vise) ? vise : plus(vise, ramener(etat.terrain, rectangle(vise.x, vise.y, l, h, angle)));
  const autour = batisAutour(etat, boitePoint(centre), Math.max(l, h) * 2 + 3);
  const murs = autour.flatMap(mursMonde);
  const dedans = !!pieceSous(etat, centre);
  return chercherPlace(centre, angle, l, h, murs, (c, emprise) => {
    if (murs.some(([a, b]) => croise(centre, c, a, b)) || distance(c, centre) > Math.max(l, h) + 1 || !!pieceSous(etat, c) !== dedans) return false;
    return dedans || (emprise.every((p) => dansTerrain(etat.terrain, p)) && chezSoi(etat, emprise) && !fauteNature(etat, emprise));
  });
}
