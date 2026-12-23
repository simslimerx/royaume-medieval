/** Arbres, buissons et rochers sauvages, recalculés bloc par bloc. */
import { EXTERIEUR } from '../donnees/exterieur';
import { ROCHERS, type TypeRocher } from '../donnees/nature';
import { COTE_BLOC_SAUVAGES, EAUX, ESSENCES, SOLS, type Carte, type Essence, type Sauvage, type Sol } from './contrat';
import { SOL_EAU, SOL_MONTAGNE, distanceDepart, indiceSol } from './lecture';
import { TOUR, bruit, hasard, longueur, marche } from './outils';

type Plante = 'chene' | 'hetre' | 'bouleau' | 'sapin' | 'pin' | 'saule' | 'buisson' | 'fougere' | 'herbes_hautes' | 'roseaux';

/** Maille du semis, en mètres : un candidat au plus par maille. Un rang sur deux est décalé, pour ne jamais voir de quinconce. */
const MAILLE = 3.3;
const ECART_ALEATOIRE = 1.15;
/** Deux voisins peuvent mêler leurs feuillages, pas davantage : distance minimale, en part de la somme des rayons. */
export const SERREMENT = 0.56;
/** Autour du départ, la plaine reste nue sur cette distance : on ne pourra rien enlever avant l'étape 3. */
export const PLAINE_NUE = 45;

interface Candidat {
  sorte: Sauvage['sorte'];
  type: Plante | TypeRocher;
  modele: number;
  x: number;
  y: number;
  echelle: number;
  rayon: number;
  /** Le plus fort des deux garde la place. */
  rang: number;
}

type Semis = readonly (readonly [number, Plante])[];
/** Part de chaque plante dans un bois : [seuil cumulé, plante]. Le reste jusqu'à 1 demeure vide. */
const HETRAIE: Semis = [[0.58, 'hetre'], [0.72, 'chene'], [0.78, 'buisson'], [0.86, 'fougere']];
const CHENAIE: Semis = [[0.54, 'chene'], [0.68, 'hetre'], [0.72, 'bouleau'], [0.8, 'buisson'], [0.88, 'fougere']];
const SAPINIERE: Semis = [[0.8, 'sapin'], [0.83, 'bouleau'], [0.93, 'fougere']];
const PINEDE: Semis = [[0.6, 'pin'], [0.66, 'sapin'], [0.74, 'buisson'], [0.84, 'herbes_hautes']];
const BOULAIE: Semis = [[0.7, 'bouleau'], [0.74, 'saule'], [0.82, 'buisson'], [0.92, 'herbes_hautes']];
const MIXTE: Semis = [[0.18, 'hetre'], [0.34, 'chene'], [0.52, 'sapin'], [0.6, 'pin'], [0.73, 'bouleau'], [0.82, 'buisson'], [0.9, 'fougere']];
const VIEILLE_FORET: Semis = [[0.5, 'chene'], [0.66, 'hetre'], [0.72, 'sapin'], [0.94, 'fougere']];

/** Y a-t-il une case où `bon` est vrai à `d` mètres, dans une des huit directions ? */
function alentour(carte: Carte, x: number, y: number, d: number, bon: (i: number) => boolean): boolean {
  const e = d * 0.7071067811865476;
  for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d], [e, e], [-e, e], [e, -e], [-e, -e]] as const) {
    const u = Math.floor(x + dx);
    const v = Math.floor(y + dy);
    if (u >= 0 && v >= 0 && u < carte.cote && v < carte.cote && bon(v * carte.cote + u)) return true;
  }
  return false;
}
const FORET = SOLS.indexOf('foret');
const OCEAN = EAUX.indexOf('ocean');

/** Une plante, ou un rocher de modèle choisi. */
interface Pousse {
  type: Plante | TypeRocher;
  modele?: number;
  echelle?: number;
}
const plante = (semis: Semis, p: number): Pousse | null => {
  for (const [seuil, type] of semis) if (p < seuil) return { type };
  return null;
};
/** Pierres d'un éboulis ou d'un champ : beaucoup de petites, de tailles très inégales, rarement une grosse. */
const caillou = (r: (n: number) => number): Pousse => {
  const q = r(8);
  const petit = r(9);
  const echelle = 0.6 + 0.9 * petit * petit;
  return q < 0.42 ? { type: 'rocher_sauvage', modele: 0, echelle } : q < 0.66 ? { type: 'rocher_sauvage', modele: 2, echelle } : q < 0.86 ? { type: 'rocher_sauvage', modele: 1, echelle } : { type: 'affleurement', modele: 2, echelle: 0.7 + 0.5 * petit };
};
/** Bloc solitaire, posé là depuis toujours. */
const grosBloc = (r: (n: number) => number): Pousse => {
  const q = r(8);
  const echelle = 0.85 + 0.65 * r(9);
  return q < 0.55 ? { type: 'rocher_sauvage', modele: 3, echelle } : q < 0.85 ? { type: 'affleurement', modele: 1, echelle } : { type: 'affleurement', modele: 0, echelle };
};

function planter(carte: Carte, sol: Sol, essence: Essence, x: number, y: number, r: (n: number) => number): Pousse | null {
  const g = carte.graine * 1000;
  const p = r(1);
  const cote = (d: number): boolean => alentour(carte, x, y, d, (i) => carte.eaux[i] === OCEAN);
  switch (sol) {
    case 'foret': {
      // Quelques trouées, sauf dans la vieille forêt.
      if (essence !== 'vieille_foret' && bruit(x / 27, y / 27, g + 3) > 0.52) return plante([[0.12, 'herbes_hautes'], [0.18, 'buisson']], p);
      // Le premier rang s'éclaircit et se borde de buissons.
      if (r(2) < 0.25 && alentour(carte, x, y, 4.5, (i) => carte.sols[i] !== FORET)) return plante([[0.4, 'buisson'], [0.55, 'fougere']], p);
      const peuplement = bruit(x / 46, y / 46, g + 8);
      switch (essence) {
        case 'feuillus':
          return plante(peuplement > -0.12 ? HETRAIE : CHENAIE, p);
        case 'coniferes': {
          const altitude = carte.relief[Math.floor(y) * carte.cote + Math.floor(x)]!;
          return plante(peuplement + (altitude < 60 ? 0.25 : -0.25) > 0 || cote(40) ? PINEDE : SAPINIERE, p);
        }
        case 'bouleaux':
          return plante(BOULAIE, p);
        case 'mixte':
          return plante(cote(40) ? PINEDE : MIXTE, p);
        case 'vieille_foret':
          return plante(VIEILLE_FORET, p);
      }
      return null;
    }
    case 'plaine': {
      const depart = distanceDepart(carte, x, y);
      // Des arbres isolés en avant de la lisière, de plus en plus rares.
      if (p < 0.26 && depart > 16) {
        const bois = (i: number): boolean => carte.sols[i] === FORET;
        if (p < 0.075 ? alentour(carte, x, y, 6, bois) || alentour(carte, x, y, 12, bois) : alentour(carte, x, y, 4, bois)) return { type: r(2) < 0.45 ? 'buisson' : arbreDuVoisin(carte, x, y, r(9)) };
      }
      // De grandes clairières vraiment vides, et çà et là un bosquet.
      if (depart < PLAINE_NUE) return null;
      const bosquet = marche(0.5, 0.75, bruit(x / 48, y / 48, g + 1) + 0.25 * bruit(x / 15, y / 15, g + 2));
      if (p >= bosquet * 0.55) return null;
      return cote(34) ? { type: p < bosquet * 0.38 ? 'pin' : 'herbes_hautes' } : plante([[bosquet * 0.17, 'chene'], [bosquet * 0.3, 'hetre'], [bosquet * 0.38, 'bouleau'], [bosquet * 0.55, 'buisson']], p);
    }
    case 'coteau': {
      // La butte voisine du départ est toujours pierreuse : le premier carrier y trouvera de quoi faire. Ailleurs, des champs
      // de pierres bien groupés et beaucoup de pente libre, surtout au pied des montagnes, où l'on voudra bâtir.
      const pres = distanceDepart(carte, x, y) < 55;
      const champ = pres ? 0.6 + 0.4 * marche(-0.3, 0.2, bruit(x / 13, y / 13, g + 4)) : marche(0.28, 0.6, bruit(x / 24, y / 24, g + 4));
      const q = r(2);
      if (q < 0.17 * champ) return caillou(r);
      if (q < 0.17 * champ + 0.006) return grosBloc(r);
      return plante([[0.035, 'pin'], [0.055, 'chene'], [0.1, 'buisson'], [0.14, 'herbes_hautes']], p);
    }
    case 'montagne': {
      // Surtout de la roche nue. Des éboulis groupés, plus fréquents au pied des pentes, et quelques gros blocs solitaires.
      const haut = marche(90, 170, carte.relief[Math.floor(y) * carte.cote + Math.floor(x)]!);
      const trainee = bruit(x / 21, y / 21, g + 5) + 0.35 * bruit(x / 9, y / 9, g + 9);
      if (p < 0.32 && trainee > 0.18) {
        const pied = alentour(carte, x, y, 11, (i) => carte.sols[i] !== SOL_MONTAGNE && carte.sols[i] !== SOL_EAU);
        if (p < 0.32 * marche(pied ? 0.18 : 0.42, pied ? 0.5 : 0.75, trainee)) return caillou(r);
      }
      if (p > 0.991) return grosBloc(r);
      const arbre = bruit(x / 30, y / 30, g + 10) > 0.1 ? 0.13 * (1 - haut) : 0.015 * (1 - haut);
      return p > 0.5 && p < 0.5 + arbre ? { type: r(2) < 0.35 ? 'pin' : 'sapin' } : null;
    }
    case 'humide':
      return plante(bruit(x / 20, y / 20, g + 6) > 0 ? [[0.1, 'saule'], [0.36, 'roseaux'], [0.42, 'buisson'], [0.52, 'herbes_hautes']] : [[0.02, 'saule'], [0.1, 'roseaux'], [0.16, 'herbes_hautes']], p);
    case 'rive': {
      if (distanceDepart(carte, x, y) < 12) return null;
      const fourni = bruit(x / 17, y / 17, g + 7) > 0.05;
      if (cote(12)) return fourni ? plante([[0.07, 'pin'], [0.22, 'herbes_hautes']], p) : p < 0.02 ? caillou(r) : null;
      return fourni ? plante([[0.34, 'roseaux'], [0.42, 'saule'], [0.48, 'buisson']], p) : p < 0.025 ? caillou(r) : plante([[0.05, 'saule']], p);
    }
    case 'eau':
      return null;
  }
}

/** L'arbre qui s'aventure hors du bois voisin est de la même essence que lui. */
function arbreDuVoisin(carte: Carte, x: number, y: number, tirage: number): Plante {
  let essence: Essence = 'feuillus';
  for (const d of [4, 6, 12]) {
    const vu = alentour(carte, x, y, d, (i) => {
      if (carte.sols[i] !== FORET) return false;
      essence = ESSENCES[carte.varietes[i]!]!;
      return true;
    });
    if (vu) break;
  }
  const deux: Record<Essence, readonly [Plante, Plante]> = { feuillus: ['hetre', 'chene'], coniferes: ['pin', 'sapin'], bouleaux: ['bouleau', 'bouleau'], mixte: ['bouleau', 'chene'], vieille_foret: ['chene', 'hetre'] };
  return deux[essence][tirage < 0.5 ? 0 : 1];
}

/** Ce qui voudrait pousser dans la maille (i, j), avant de départager les voisins. Ne dépend que de la carte et de la maille. */
function candidat(carte: Carte, i: number, j: number): Candidat | null {
  const g = carte.graine * 1000;
  const r = (n: number): number => hasard(i, j, g + 100 + n);
  const x = (i + 0.5 + 0.5 * (j & 1)) * MAILLE + (r(3) - 0.5) * 2 * ECART_ALEATOIRE;
  const y = (j + 0.5) * MAILLE + (r(4) - 0.5) * 2 * ECART_ALEATOIRE;
  if (x < 1 || y < 1 || x > carte.cote - 1 || y > carte.cote - 1) return null;
  const s = indiceSol(carte, x, y);
  if (s === SOL_EAU) return null;
  const essence = ESSENCES[carte.varietes[Math.floor(y) * carte.cote + Math.floor(x)]!]!;
  const sol = SOLS[s]!;
  const pousse = planter(carte, sol, essence, x, y, r);
  if (!pousse) return null;
  const { type } = pousse;

  const rocher = type === 'rocher_sauvage' || type === 'affleurement';
  const modeles = rocher ? ROCHERS[type].modeles.length : EXTERIEUR[type].modeles.length;
  let modele = pousse.modele ?? Math.floor(r(5) * modeles);
  let echelle = pousse.echelle ?? 0.8 + 0.4 * r(6);
  const vieux = sol === 'foret' && essence === 'vieille_foret';
  if (vieux && (type === 'chene' || type === 'sapin')) {
    modele = 2; // le vieux chêne noueux, le vieux sapin irrégulier
    echelle = 1.1 + 0.4 * r(6);
  }
  const rayon = echelle * (rocher ? ROCHERS[type].modeles[modele]!.rayon : EXTERIEUR[type].rayon);
  // Le pied reste au sec, le feuillage hors du départ et des lieux.
  const pied = rocher ? rayon : 0.8;
  for (const [dx, dy] of [[pied, 0], [-pied, 0], [0, pied], [0, -pied]] as const) if (indiceSol(carte, x + dx, y + dy) === SOL_EAU) return null;
  if (distanceDepart(carte, x, y) < rayon + 0.5) return null;
  for (const l of carte.lieux) if (Math.abs(l.x - x) < l.rayon + rayon && Math.abs(l.y - y) < l.rayon + rayon && longueur(l.x - x, l.y - y) < l.rayon + rayon) return null;
  const buisson = type === 'buisson' || type === 'fougere' || type === 'herbes_hautes' || type === 'roseaux';
  // Les grands d'abord : un buisson ne chasse pas un arbre.
  return { sorte: rocher ? 'rocher' : buisson ? 'buisson' : 'arbre', type, modele, x, y, echelle, rayon, rang: r(7) + (buisson ? 0 : 1) };
}

export function sauvagesDuBloc(carte: Carte, bx: number, by: number): readonly Sauvage[] {
  const B = COTE_BLOC_SAUVAGES;
  if (bx < 0 || by < 0 || bx * B >= carte.cote || by * B >= carte.cote) return [];
  const i0 = Math.floor((bx * B) / MAILLE) - 2;
  const j0 = Math.floor((by * B) / MAILLE) - 1;
  const cotes = Math.ceil(B / MAILLE) + 4;
  // Une marge de deux mailles : on départage les voisins d'un bloc à l'autre de la même façon des deux côtés.
  const M = 2;
  const large = cotes + 2 * M;
  const semis: (Candidat | null)[] = [];
  for (let j = -M; j < cotes + M; j++) for (let i = -M; i < cotes + M; i++) semis.push(candidat(carte, i0 + i, j0 + j));
  const garde: Sauvage[] = [];
  for (let j = M; j < cotes + M; j++) {
    for (let i = M; i < cotes + M; i++) {
      const a = semis[j * large + i];
      if (!a || a.x < bx * B || a.y < by * B || a.x >= bx * B + B || a.y >= by * B + B) continue;
      let libre = true;
      for (let dj = -M; dj <= M && libre; dj++) {
        for (let di = -M; di <= M; di++) {
          const b = semis[(j + dj) * large + i + di];
          if (!b || b === a || b.rang < a.rang) continue;
          if (longueur(a.x - b.x, a.y - b.y) < (a.rayon + b.rayon) * SERREMENT) {
            libre = false;
            break;
          }
        }
      }
      if (!libre) continue;
      const angle = hasard(Math.round(a.x * 1000), Math.round(a.y * 1000), 5) * TOUR;
      garde.push({ id: `s:${bx}:${by}:${garde.length}`, sorte: a.sorte, type: a.type, modele: a.modele, x: a.x, y: a.y, angle, echelle: a.echelle });
    }
  }
  return garde;
}
