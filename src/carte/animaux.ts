/** Animaux sauvages, recalculés bloc par bloc : peu nombreux, chacun chez soi. */
import { creerAlea, type Alea } from '../rendu/alea';
import { COTE_BLOC_SAUVAGES, type AnimalSauvage, type Carte, type Espece, type Sol } from './contrat';
import { distanceDepart, indiceSol, SOL_EAU, solEn } from './lecture';
import { TOUR, cosinus, hasard, sinus } from './outils';

/** Par sol : [chance, espèce, taille du groupe]. La somme des chances reste sous 1 : souvent, il n'y a personne. */
const HABITANTS: Record<Sol, readonly (readonly [number, Espece, number, number])[]> = {
  foret: [[0.07, 'cerf', 1, 2], [0.1, 'biche', 2, 5], [0.08, 'sanglier', 1, 5], [0.06, 'renard', 1, 1], [0.12, 'oiseau', 2, 6]],
  plaine: [[0.14, 'lapin', 2, 5], [0.12, 'oiseau', 3, 9]],
  coteau: [[0.1, 'lapin', 1, 4], [0.05, 'renard', 1, 1], [0.12, 'oiseau', 2, 7]],
  humide: [[0.18, 'oiseau', 2, 6], [0.05, 'sanglier', 1, 4]],
  rive: [[0.18, 'oiseau', 2, 7]],
  montagne: [[0.09, 'oiseau', 1, 3]],
  eau: [[0.3, 'poisson', 3, 9], [0.22, 'canard', 2, 6]],
};
/** En lisière, au bord d'une plaine : là où sortent les hardes et le renard. */
const LISIERE: (typeof HABITANTS)[Sol] = [[0.08, 'cerf', 1, 1], [0.12, 'biche', 2, 5], [0.12, 'renard', 1, 1], [0.12, 'lapin', 2, 4], [0.1, 'oiseau', 2, 6]];
const DOMAINE: Record<Espece, readonly [number, number]> = {
  cerf: [12, 22], biche: [10, 20], lapin: [5, 10], renard: [12, 22], sanglier: [8, 15], oiseau: [12, 28], canard: [4, 14], poisson: [2, 9],
};
const ESSAIS = 4;

/** Le plus grand rayon jusqu'à `max` où `bon` reste vrai dans 12 directions, moins un mètre de marge. */
function rayonLibre(x: number, y: number, max: number, bon: (x: number, y: number) => boolean): number {
  for (let d = 1; d <= max; d++) {
    for (let k = 0; k < 12; k++) if (!bon(x + cosinus((k * TOUR) / 12) * d, y + sinus((k * TOUR) / 12) * d)) return d - 1;
  }
  return max;
}

function choisir(alea: Alea, liste: (typeof HABITANTS)[Sol]) {
  let p = alea.suivant();
  for (const h of liste) if ((p -= h[0]) < 0) return h;
  return null;
}

export function animauxDuBloc(carte: Carte, bx: number, by: number): readonly AnimalSauvage[] {
  const B = COTE_BLOC_SAUVAGES;
  if (bx < 0 || by < 0 || bx * B >= carte.cote || by * B >= carte.cote) return [];
  const alea = creerAlea(Math.floor(hasard(bx, by, carte.graine * 1000 + 900) * 1e6));
  const groupes: AnimalSauvage[] = [];
  for (let essai = 0; essai < ESSAIS && groupes.length < 2; essai++) {
    const x = (bx + alea.suivant()) * B;
    const y = (by + alea.suivant()) * B;
    if (x >= carte.cote || y >= carte.cote) continue;
    const sol = solEn(carte, x, y);
    const lisiere = sol === 'plaine' && [[9, 0], [-9, 0], [0, 9], [0, -9]].some(([dx, dy]) => solEn(carte, x + dx!, y + dy!) === 'foret');
    const hote = choisir(alea, lisiere ? LISIERE : HABITANTS[sol]);
    if (!hote) continue;
    const [, espece, min, max] = hote;
    if (groupes.some((a) => a.espece === espece)) continue;
    let domaine = alea.entre(...DOMAINE[espece]);
    const nage = espece === 'canard' || espece === 'poisson';
    if (nage) domaine = Math.min(domaine, rayonLibre(x, y, domaine, (u, v) => indiceSol(carte, u, v) === SOL_EAU));
    else if (espece !== 'oiseau') domaine = Math.min(domaine, rayonLibre(x, y, domaine, (u, v) => { const s = indiceSol(carte, u, v); return s >= 0 && s !== SOL_EAU; }));
    // Le domaine entier reste hors du terrain de départ.
    domaine = Math.min(domaine, distanceDepart(carte, x, y) - 2);
    if (domaine < (nage ? 1.5 : 4)) continue;
    const nombre = Math.min(alea.entier(min, max), nage ? Math.max(1, Math.floor(domaine * 1.5)) : max);
    groupes.push({ id: `a:${bx}:${by}:${groupes.length}`, espece, x, y, domaine, nombre });
  }
  return groupes;
}
