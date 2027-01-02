import type { AnimalSauvage } from '../../carte/contrat';
import { ANIMAUX, type FicheAnimal } from '../../donnees/nature';
import { graineTexte, hacher } from '../alea';
import type { Vec } from '../contrat';
import { rampe } from './outils';

/**
 * Déplacement des animaux : une fonction pure du temps, sans mémoire. On peut donc sauter à n'importe
 * quel instant, arrêter le jeu ou ne calculer que les animaux visibles : la trajectoire reste la même.
 */

/** Attitude d'un animal. Toutes les valeurs sont des dosages continus : on passe de l'une à l'autre sans saut. */
export interface PoseAnimal {
  /** 0 = arrêté, 1 = marche, bond ou nage à pleine allure. */
  marche: number;
  /** Avancement dans le cycle de marche (1 = un cycle) ; sans effet quand `marche` vaut 0. */
  phase: number;
  /** Tête : 0 = levée, aux aguets ; 1 = au sol, à brouter ou picorer. */
  broute: number;
  /** Tête tournée, en radians par rapport au corps. */
  regard: number;
  /** 0 = posé, 1 = ailes ouvertes en plein vol (oiseau). */
  vol: number;
  /** Hauteur au-dessus du sol (m) : bond du lapin, vol de l'oiseau. Décale l'ombre. */
  altitude: number;
  /** Temps (s) : souffle, battements d'ailes, ondulation des poissons. */
  t: number;
}

export interface PositionAnimal {
  x: number;
  y: number;
  /** Direction du museau, en radians (0 = vers la droite). */
  angle: number;
  pose: PoseAnimal;
}

export const POSE_REPOS: PoseAnimal = { marche: 0, phase: 0, broute: 0, regard: 0, vol: 0, altitude: 0, t: 0 };

const TOUR = Math.PI * 2;
/** Étapes par ronde : de petits pas sur place, puis un long trajet commun à toute la harde. */
const ETAPES = 3;

interface Etape {
  debut: number;
  duree: number;
}

/** Durée des étapes d'une ronde : la même pour chaque ronde, ce qui donne accès à n'importe quel instant. */
function etapes(f: FicheAnimal, domaine: number): Etape[] {
  const longue = (1.6 * domaine) / f.vitesse;
  const courte = Math.min(longue, (0.7 * domaine) / f.vitesse, 9);
  const durees = [courte + f.halte, courte + f.halte, longue + f.halte];
  let debut = 0;
  return durees.map((duree) => {
    const e = { debut, duree };
    debut += duree;
    return e;
  });
}

/** Point de passage n° k d'un individu, dans le disque du domaine. */
function halte(animal: AnimalSauvage, g: number, individu: number, k: number, f: FicheAnimal): Vec {
  const D = animal.domaine;
  const ronde = Math.floor(k / ETAPES);
  const groupe = animal.nombre > 1 ? Math.min(D * 0.36, f.longueur * (0.75 + 0.42 * animal.nombre)) : Math.min(D * 0.22, f.longueur * 3);
  // Lieu de pâture de la ronde, puis place de chacun autour.
  const a = hacher(g, ronde, 1) * TOUR;
  const r = Math.sqrt(hacher(g, ronde, 2)) * Math.max(0, D * 0.86 - groupe);
  const b = ((individu + 0.55 * hacher(g, individu, k, 3)) / Math.max(1, animal.nombre) + hacher(g, ronde, 4)) * TOUR;
  const e = groupe * (0.45 + 0.55 * hacher(g, individu, k, 5));
  return { x: Math.cos(a) * r + Math.cos(b) * e, y: Math.sin(a) * r + Math.sin(b) * e };
}

const borner = (p: Vec, d: number): Vec => {
  const l = Math.hypot(p.x, p.y);
  return l > d ? { x: (p.x * d) / l, y: (p.y * d) / l } : p;
};

/** Un poisson ne s'arrête jamais : il tourne sur une boucle ondulée, chacun décalé derrière l'autre. */
function nageDePoisson(animal: AnimalSauvage, g: number, individu: number, tempsS: number, f: FicheAnimal): PositionAnimal {
  const D = animal.domaine;
  const w = f.vitesse / (0.62 * Math.max(0.5, D));
  const sens = hacher(g, 11) < 0.5 ? -1 : 1;
  const u = w * (tempsS - individu * (f.longueur * 1.15) / f.vitesse) + hacher(g, 12) * 100;
  const q = hacher(g, 13) * TOUR;
  const x = D * (0.62 * Math.cos(u) + 0.16 * Math.cos(1.7 * u + q));
  const y = sens * D * (0.62 * Math.sin(u) - 0.16 * Math.sin(1.7 * u + q));
  const dx = -D * (0.62 * Math.sin(u) + 0.272 * Math.sin(1.7 * u + q));
  const dy = sens * D * (0.62 * Math.cos(u) - 0.272 * Math.cos(1.7 * u + q));
  // Écart fixe dans le banc.
  const a = hacher(g, individu, 14) * TOUR;
  const e = Math.min(D * 0.18, f.longueur * 0.9) * Math.sqrt(hacher(g, individu, 15));
  return {
    x: animal.x + x + Math.cos(a) * e,
    y: animal.y + y + Math.sin(a) * e,
    angle: Math.atan2(dy, dx),
    pose: { ...POSE_REPOS, marche: 0.55 + 0.25 * Math.sin(tempsS * 0.5 + individu), phase: tempsS * 1.1 + hacher(g, individu, 16), t: tempsS + hacher(g, individu, 16) * 9 },
  };
}

/**
 * Où se trouve l'individu n° `individu` (0..nombre-1) à l'instant `tempsS`, et que fait-il ?
 * Position et angle sont continus ; l'animal ne sort jamais du disque `domaine`.
 */
/** `fiche` : la marche d'une autre bête que celle de la carte (une perdrix piète, là où la carte met des oiseaux). */
export function positionAnimal(animal: AnimalSauvage, individu: number, tempsS: number, fiche?: FicheAnimal): PositionAnimal {
  const f = fiche ?? ANIMAUX[animal.espece];
  const g = graineTexte(animal.id);
  if (f.allure === 'poisson') return nageDePoisson(animal, g, individu, tempsS, f);
  const D = Math.max(0.1, animal.domaine);
  const plan = etapes(f, D);
  const ronde = plan[ETAPES - 1]!.debut + plan[ETAPES - 1]!.duree;
  // Chaque animal vit à son heure ; dans une harde, on se suit à quelques instants près.
  const T = tempsS + hacher(g, 21) * ronde * 40;
  const n = Math.floor(T / ronde);
  const reste = T - n * ronde;
  let e = ETAPES - 1;
  while (e > 0 && reste < plan[e]!.debut) e--;
  const { debut, duree } = plan[e]!;
  const k = n * ETAPES + e;
  const [p0, p1, p2, p3] = [k - 1, k, k + 1, k + 2].map((i) => halte(animal, g, individu, i, f)) as [Vec, Vec, Vec, Vec];

  // Courbe de p1 à p2 : la direction à chaque halte est la même à l'arrivée et au départ, l'animal ne pivote donc pas d'un coup.
  const d = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const tangente = (a: Vec, b: Vec): Vec => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return l > 1e-6 ? { x: (b.x - a.x) / l, y: (b.y - a.y) / l } : { x: 1, y: 0 };
  };
  // Bissectrice des deux trajets : jamais à plus d'un quart de tour de l'un ni de l'autre, donc pas de rebroussement.
  const bissectrice = (a: Vec, b: Vec, c: Vec): Vec => {
    const [u1, u2] = [tangente(a, b), tangente(b, c)];
    return Math.hypot(u1.x + u2.x, u1.y + u2.y) > 1e-3 ? tangente({ x: 0, y: 0 }, { x: u1.x + u2.x, y: u1.y + u2.y }) : { x: -u1.y, y: u1.x };
  };
  const [m1, m2] = [bissectrice(p0, p1, p2), bissectrice(p1, p2, p3)];
  const bras = d * 0.36;
  // Une branche de Bézier reste dans l'enveloppe de ses quatre points : tous dans le disque.
  const c1 = borner({ x: p1.x + m1.x * bras, y: p1.y + m1.y * bras }, D);
  const c2 = borner({ x: p2.x - m2.x * bras, y: p2.y - m2.y * bras }, D);
  const en = (u: number): Vec => {
    const v = 1 - u;
    const [a, b, c, q] = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
    return { x: a * p1.x + b * c1.x + c * c2.x + q * p2.x, y: a * p1.y + b * c1.y + c * c2.y + q * p2.y };
  };
  // Abscisse curviligne, pour une allure régulière quelle que soit la courbe.
  const N = 24;
  const cumul = [0];
  let avant = p1;
  for (let i = 1; i <= N; i++) {
    const p = en(i / N);
    cumul.push(cumul[i - 1]! + Math.hypot(p.x - avant.x, p.y - avant.y));
    avant = p;
  }
  const L = cumul[N]!;
  const s = reste - debut;
  // Départ retardé, élan, vitesse de croisière, ralentissement. Un trajet court se fait plus doucement.
  const depart = f.halte * (0.15 + 0.35 * hacher(g, individu, k, 22));
  const libre = duree - depart - f.halte * 0.3;
  const elan = Math.min(f.allure === 'oiseau' ? 1.1 : 1.4, libre * 0.3);
  const vitesse = Math.max(L / Math.max(0.1, libre - elan), Math.min(f.vitesse, L / 1.6));
  const trajet = L / vitesse + elan;
  const w = Math.max(0, Math.min(trajet, s - depart));
  // Vitesse en trapèze aux coins adoucis : primitive exacte de rampe(0, elan, w) puis de sa symétrique.
  const prim = (x: number): number => {
    const y = Math.max(0, Math.min(1, x / elan));
    return elan * (y * y * y - (y * y * y * y) / 2) + Math.max(0, x - elan);
  };
  const parcouru = Math.min(L, vitesse * (w <= trajet / 2 ? prim(w) : prim(trajet) - elan / 2 - (prim(trajet - w))));
  let i = 0;
  while (i < N - 1 && cumul[i + 1]! < parcouru) i++;
  const u = L > 1e-6 ? (i + (parcouru - cumul[i]!) / (cumul[i + 1]! - cumul[i]! || 1)) / N : 0;
  const p = en(u);
  const v = 1 - u;
  const dx = 3 * v * v * (c1.x - p1.x) + 6 * v * u * (c2.x - c1.x) + 3 * u * u * (p2.x - c2.x);
  const dy = 3 * v * v * (c1.y - p1.y) + 6 * v * u * (c2.y - c1.y) + 3 * u * u * (p2.y - c2.y);
  const angle = Math.hypot(dx, dy) > 1e-9 ? Math.atan2(dy, dx) : Math.atan2(m1.y, m1.x);

  const allure = Math.min(rampe(0, elan, w), rampe(0, elan, trajet - w));
  const oiseau = f.allure === 'oiseau';
  // L'oiseau sautille pour un petit trajet, s'envole pour un grand.
  const vol = oiseau ? rampe(2, 5, L) * Math.min(rampe(0, 0.7, w), rampe(0, 0.9, trajet - w)) : 0;
  const altitude = vol * Math.min(3.5, 0.8 + L * 0.22) * rampe(0, 1, Math.min(w, trajet - w) / Math.max(0.2, Math.min(2.4, trajet * 0.45)));
  const phase = parcouru / f.foulee;
  // À l'arrêt, on broute, puis on relève la tête pour écouter.
  const t = tempsS + hacher(g, individu, 23) * 60;
  const arret = 1 - rampe(0, 0.35, allure);
  const lent = 0.5 + 0.5 * Math.sin(t * (oiseau ? 0.9 : 0.42)) * Math.cos(t * 0.17 + individu);
  const broute = arret * rampe(0.34, 0.62, lent) * (oiseau ? 0.5 + 0.5 * Math.sin(t * 5.5) : 1);
  const regard = 0.75 * (0.25 + 0.75 * arret) * (1 - broute * 0.6) * (1 - vol) * Math.sin(t * 0.55 + 2 * Math.sin(t * 0.23));
  const bond = f.allure === 'bondissant' ? allure * 0.16 * Math.abs(Math.sin(Math.PI * phase)) : 0;
  return { x: animal.x + p.x, y: animal.y + p.y, angle, pose: { marche: allure * (1 - vol), phase, broute, regard, vol, altitude: altitude + bond, t } };
}
