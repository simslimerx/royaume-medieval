/** Arbres, buissons et rochers sauvages, recalculés bloc par bloc. */
import { EXTERIEUR } from '../donnees/exterieur';
import { ROCHERS, type TypeRocher } from '../donnees/nature';
import { COTE_BLOC_SAUVAGES, ESSENCES, SOLS, type Carte, type Essence, type Sauvage, type Sol } from './contrat';
import { SOL_EAU, distanceDepart, indiceSol } from './lecture';
import { TOUR, bruit, hasard, longueur, marche } from './outils';

type Plante = 'chene' | 'bouleau' | 'sapin' | 'saule' | 'buisson' | 'fougere' | 'herbes_hautes' | 'roseaux';

/** Maille du semis, en mètres : un candidat au plus par maille. Un rang sur deux est décalé, pour ne jamais voir de quinconce. */
const MAILLE = 3.3;
const ECART_ALEATOIRE = 1.15;
/** Deux voisins peuvent mêler leurs feuillages, pas davantage : distance minimale, en part de la somme des rayons. */
export const SERREMENT = 0.62;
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

/** Part de chaque plante dans un bois : [seuil cumulé, plante]. Le reste jusqu'à 1 demeure vide. */
const SOUS_BOIS: Record<Essence, readonly (readonly [number, Plante])[]> = {
  feuillus: [[0.66, 'chene'], [0.72, 'bouleau'], [0.82, 'buisson'], [0.9, 'fougere']],
  coniferes: [[0.8, 'sapin'], [0.84, 'bouleau'], [0.93, 'fougere']],
  bouleaux: [[0.7, 'bouleau'], [0.74, 'saule'], [0.82, 'buisson'], [0.92, 'herbes_hautes']],
  mixte: [[0.27, 'chene'], [0.52, 'sapin'], [0.72, 'bouleau'], [0.82, 'buisson'], [0.9, 'fougere']],
  vieille_foret: [[0.68, 'chene'], [0.74, 'sapin'], [0.94, 'fougere']],
};

function planter(carte: Carte, sol: Sol, essence: Essence, x: number, y: number, r: (n: number) => number): Plante | TypeRocher | null {
  const g = carte.graine * 1000;
  const p = r(1);
  const suite = (liste: readonly (readonly [number, Plante | TypeRocher])[]): Plante | TypeRocher | null => {
    for (const [seuil, type] of liste) if (p < seuil) return type;
    return null;
  };
  switch (sol) {
    case 'foret': {
      // Quelques trouées, sauf dans la vieille forêt.
      if (essence !== 'vieille_foret' && bruit(x / 27, y / 27, g + 3) > 0.52) return p < 0.12 ? 'herbes_hautes' : p < 0.18 ? 'buisson' : null;
      return suite(SOUS_BOIS[essence]);
    }
    case 'plaine': {
      // De grandes clairières vraiment vides, et çà et là un bosquet.
      if (distanceDepart(carte, x, y) < PLAINE_NUE) return null;
      const bosquet = marche(0.5, 0.75, bruit(x / 48, y / 48, g + 1) + 0.25 * bruit(x / 15, y / 15, g + 2));
      return p < bosquet * 0.3 ? 'chene' : p < bosquet * 0.38 ? 'bouleau' : p < bosquet * 0.55 ? 'buisson' : null;
    }
    case 'coteau': {
      // La butte voisine du départ est toujours pierreuse : le premier carrier y trouvera de quoi faire.
      const caillouteux = distanceDepart(carte, x, y) < 55 ? 2 : 0.4 + 1.6 * marche(-0.15, 0.45, bruit(x / 22, y / 22, g + 4));
      const q = r(2);
      if (q < 0.08 * caillouteux) return 'rocher_sauvage';
      if (q < 0.1 * caillouteux) return 'affleurement';
      return suite([[0.035, 'chene'], [0.055, 'sapin'], [0.115, 'buisson'], [0.15, 'herbes_hautes']]);
    }
    case 'montagne': {
      const haut = marche(90, 170, carte.relief[Math.floor(y) * carte.cote + Math.floor(x)]!);
      const eboulis = marche(-0.35, 0.4, bruit(x / 19, y / 19, g + 5));
      return p < 0.1 * (1 - haut) ? 'sapin' : p < 0.12 + 0.13 * eboulis ? 'affleurement' : p < 0.16 + 0.3 * eboulis ? 'rocher_sauvage' : null;
    }
    case 'humide':
      return bruit(x / 20, y / 20, g + 6) > 0 ? suite([[0.1, 'saule'], [0.36, 'roseaux'], [0.42, 'buisson'], [0.52, 'herbes_hautes']]) : suite([[0.02, 'saule'], [0.1, 'roseaux'], [0.16, 'herbes_hautes']]);
    case 'rive':
      if (distanceDepart(carte, x, y) < 12) return null;
      return bruit(x / 17, y / 17, g + 7) > 0.05 ? suite([[0.34, 'roseaux'], [0.42, 'saule'], [0.48, 'buisson']]) : suite([[0.03, 'rocher_sauvage'], [0.05, 'saule']]);
    default:
      return null;
  }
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
  const type = planter(carte, sol, essence, x, y, r);
  if (!type) return null;

  const rocher = type === 'rocher_sauvage' || type === 'affleurement';
  const modeles = rocher ? ROCHERS[type].modeles.length : EXTERIEUR[type].modeles.length;
  let modele = Math.floor(r(5) * modeles);
  let echelle = 0.8 + 0.4 * r(6);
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
