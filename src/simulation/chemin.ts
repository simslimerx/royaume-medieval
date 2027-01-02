import type { Vec } from '../rendu/contrat';
import { projeter } from '../modele/geometrie';
import type { Porte } from './portes';
import { RALENTI_NEIGE } from './donnees/besoins';
import { DETOUR, MARCHE } from './donnees/travaux';
import { boiteDallage } from '../modele/dallage';
import { carresFoules } from './sentiers-etat';
import { Traversee } from './traversee';
import { solsEnService } from './troncons';
import { CLOTURE, ENCOMBRE, type Grille, type Lien, MUR, PAS, pasDepuis, aCote, caseLibre, boutsPres, caseVisible, coutCase, coutEn, encombree, gueEn, liensDe, memeTuile, peutEtreRelie, pointCase, presDunMur, rondsPres, suivre, surGlaceFondue, tuileNumero, voieLibre } from './grille';

/**
 * Recherche de chemin (A*) sur la grille de 1 m, bornée en travail, puis trajet tendu : tout droit là où ce n'est pas plus long, au ras
 * des troncs et des rochers, coins arrondis. Mêmes entrées, même chemin.
 */

/** Cases examinées au plus par recherche : au-delà, l'endroit est jugé trop loin, sauf pour qui le joueur envoie (`Facons.loin`). */
export const CASES_MAX = 30_000;
/** Travail permis par minute de jeu, pour tout le monde, et ce que compte une recherche en plus de ses cases. Au-delà, on attend la minute suivante. */
export const BUDGET_PAS = 5_000;
export const COUT_RECHERCHE = 400;
/**
 * Coût supposé d'un mètre pour deviner ce qui reste. Près, un peu moins que l'herbe : les chemins restent préférés ;
 * loin, davantage : on va plus droit au but, et la recherche reste courte sur une grande carte.
 */
const ESPOIR = { pres: 0.85, loin: 1.25, distance: 80 };
/** Un lieu clos (maison sans porte, enclos) se reconnaît en faisant le tour de ce qui l'entoure, sur tant de cases au plus. */
export const CLOS_MAX = 600;
/** Une recherche qui traîne vérifie une fois si le but n'est pas dans un grand enclos, plutôt que de fouiller tout le pays. */
const GRAND_CLOS = { apres: 1_500, max: 12_000 };
/** Enjamber un meuble coûte autant que ce détour (m). */
const ENJAMBER = 5;
/** Combien compte un mètre d'herbe ou de champ, à côté d'un mètre de chemin, pour tous : gens et bêtes. Le trajet change, pas l'allure. Le SEUL réglage de cette préférence (« nette » : 2 et 4). */
const PREFERE = { herbe: 1.35, champ: 2.2 };
/** Longueur d'un trait droit, au plus (m). */
const LIGNE_MAX = 40;
/** Un trait droit peut coûter un rien de plus que les cases : il est plus naturel. */
const TOLERANCE_DROIT = 1.02;
/** On passe à cette distance (m) d'un tronc ou d'un rocher. */
const FROLER = 0.35;
/** Et à celle-ci du bout d'un mur : un trait qui l'effleure tout juste serait tantôt libre, tantôt coupé, et l'on resterait planté là. */
const COUDE = 0.15;
/** Ce que l'on rogne d'un angle (m), au plus. */
const ARRONDI = 0.6;

export interface But {
  x: number;
  y: number;
  /** On est arrivé à cette distance (m), s'il n'y a pas de mur entre les deux. */
  portee: number;
  /** Seulement à ces cases-là (`autourDeLaChose`) ; on va à celle qui demande le moins de chemin. */
  cases?: readonly number[];
  /** −2 à −5, sous la montagne. Absent : à la surface, ou à −1. */
  etage?: number;
}
/** Pourquoi il n'y a pas de chemin. Fermé, un endroit se dit partout pareil : « enfermé », puis ce qu'il faut ouvrir (`direFerme`, `RAISONS_PROMENADE`). */
export type Motif = 'eau' | 'barree' | 'murs' | 'cloture' | 'enferme' | 'place' | 'loin' | 'gue' | 'brume';
export const PHRASES_MOTIF: Readonly<Record<Motif, string>> = {
  eau: 'Aucun chemin : l’eau ou la montagne barre le passage. Il faudrait un pont.',
  barree: 'Aucun chemin : la porte est barrée.',
  murs: 'Aucun chemin : cet endroit est enfermé. Perce une porte.',
  cloture: 'Aucun chemin : cet endroit est enfermé. Pose un portail dans la clôture.',
  enferme: 'Aucun chemin pour sortir : il faut une porte ou un passage.',
  place: 'Aucun chemin : il n’y a pas la place de s’y tenir. Dégage un côté, ou déplace-le.',
  loin: 'Aucun chemin : c’est trop loin à pied.',
  gue: 'Aucun chemin en cette saison : l’eau est trop froide pour passer à gué. Il faudrait un pont.',
  brume: 'Personne ne connaît encore cet endroit.',
};
export interface Trajet {
  /** Vide si l'on y est déjà ; null si l'on ne peut pas y aller. */
  points: Vec[] | null;
  /** Cases examinées : le travail fourni. */
  cases: number;
  motif?: Motif;
  /** Arrêté parce que c'est trop loin : le chemin vers l'endroit le plus proche du but qu'on ait vu. */
  proche?: Vec[];
}
export interface Facons {
  /** Peut-on passer à gué en ce moment (`guesOuverts`) ? */
  gues?: boolean;
  /** Peut-on enjamber les clôtures basses ? */
  enjambe?: boolean;
  /** La glace vient de céder : qui est sur la rivière finit de la traverser. Sans gel, c'est qu'on lui a retiré son pont. */
  degel?: boolean;
  /** Une charrette, ou un cavalier : ni bois, ni glace. Les chemins qui traversent un bois passent. */
  train?: 'roues' | 'selle';
  /** Au plus court, sans égard pour les chemins : la faim, la soif, le froid, l'abri. Sinon, TOUT trajet préfère les chemins et contourne les champs (`PREFERE`). */
  presse?: boolean;
  /** Le joueur l'y envoie : un long trajet se trouve en entier (`traverser`). Les gens, eux, ne partent pas au bout du pays pour une bûche. */
  loin?: boolean;
}

/**
 * Ce que la recherche en cours sait des cases, par carrés de 32 m, pris à mesure qu'elle y entre : sa mémoire suit le travail fait, pas la taille du
 * pays. Par case, son coût et un octet : d'où l'on vient (`PAS`, `PAR_LIEN` ou `DEPART`), et si elle est vue ou finie.
 */
const [PAR_LIEN, DEPART, VUE, FINIE] = [8, 9, 64, 128];
/** Carrés gardés d'une recherche à l'autre ; au-delà, la mémoire est rendue (5 ko chacun). */
const CARRES_GARDES = 256;
/** Pour chaque carré du pays, 1 + son rang dans les tableaux ; 0 : pas encore pris. */
let rangs = new Uint16Array(0);
const carresPris: number[] = [];
let couts = new Float32Array(0);
let etats = new Uint8Array(0);
/** Change à chaque recherche : elles partagent ces tableaux. */
let numero = 0;
function preparer({ nb }: Grille): void {
  numero++;
  clesTas.length = valsTas.length = 0;
  for (const c of carresPris) rangs[c] = 0;
  carresPris.length = 0;
  if (nb * nb > rangs.length) rangs = new Uint16Array(nb * nb);
  if (couts.length > CARRES_GARDES << 10) [couts, etats] = [new Float32Array(CARRES_GARDES << 10), new Uint8Array(CARRES_GARDES << 10)];
}
/** Où est rangée une case. */
function place(g: Grille, x: number, y: number): number {
  const c = (y >> 5) * g.nb + (x >> 5);
  return ((rangs[c] || prendre(c)) - 1) * 1024 + (((y & 31) << 5) | (x & 31));
}
function prendre(c: number): number {
  const n = carresPris.push(c);
  if (n << 10 > couts.length) {
    const [a, b] = [new Float32Array(Math.max(32 << 10, 2 * couts.length)), new Uint8Array(Math.max(32 << 10, 2 * couts.length))];
    a.set(couts);
    b.set(etats);
    [couts, etats] = [a, b];
  }
  etats.fill(0, (n - 1) << 10, n << 10);
  return (rangs[c] = n);
}

/** File de priorité : tas binaire. À égalité, l'ordre d'ajout ne dépend que des entrées. */
const clesTas: number[] = [];
const valsTas: number[] = [];
function empiler(cle: number, v: number): void {
  let i = clesTas.length;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (clesTas[p]! <= cle) break;
    clesTas[i] = clesTas[p]!;
    valsTas[i] = valsTas[p]!;
    i = p;
  }
  [clesTas[i], valsTas[i]] = [cle, v];
}
function depiler(): number {
  const tete = valsTas[0]!;
  const cle = clesTas.pop()!;
  const v = valsTas.pop()!;
  const n = clesTas.length;
  if (!n) return tete;
  let i = 0;
  for (;;) {
    let f = 2 * i + 1;
    if (f >= n) break;
    if (f + 1 < n && clesTas[f + 1]! < clesTas[f]!) f++;
    if (clesTas[f]! >= cle) break;
    clesTas[i] = clesTas[f]!;
    valsTas[i] = valsTas[f]!;
    i = f;
  }
  [clesTas[i], valsTas[i]] = [cle, v];
  return tete;
}

export const arrive = (g: Grille, p: Vec, but: But): boolean => Math.hypot(p.x - but.x, p.y - but.y) <= but.portee + 1e-6 && voieLibre(g, p, but);

/** Neige arrondie au quart : la recherche en dépend, et ne doit pas changer à chaque minute. */
const quart = (neige: number): number => Math.round(neige * 4) / 4;

interface Souvenir {
  trajet: Trajet;
  /** Cases rendues par tranches pendant la recherche. */
  travail: number;
  /** Tuiles regardées, telles qu'elles étaient. */
  tuiles: readonly (readonly [number, unknown])[];
  portes: readonly (readonly [Porte, boolean])[];
  /** Un long trajet dépend de tout le pays : il ne ressert que pour cette grille-là (`Grille.numero`). */
  grille?: number;
}
/**
 * Trajets déjà cherchés. Un souvenir ne sert que si tout ce que la recherche a regardé (tuiles, portes) est resté pareil : elle rendrait
 * donc exactement la même chose, et la garder en mémoire ne change aucun résultat. Un mur ajouté n'efface que les trajets d'à côté.
 */
const souvenirs = new Map<string, Souvenir>();
const SOUVENIRS_MAX = 600;
let souvenirsDe: { carte: unknown; ponts: string; sauvages: unknown } | null = null;

/**
 * Une recherche qu'on peut mener par tranches : elle rend la main tous les `TRANCHE` cases, avec le travail fait depuis la dernière fois.
 * Les recherches partagent leurs tableaux : si une autre a commencé entre-temps (`numero` a changé), il faut repartir du début.
 */
export type ParTranches<R> = Generator<number, R, void>;
const TRANCHE = 500;

let gardee: { cle: string; de: readonly unknown[]; recherche: ParTranches<unknown>; fait: number; numero: number } | null = null;
/**
 * Mène une recherche avec une part de travail limitée ; null : pas encore finie, redemander avec une part plus grande. La recherche en cours
 * est gardée d'une fois à l'autre ; perdue ou dérangée, elle se refait. Le résultat ne dépend donc que de `cle`, de `de` et de `part`.
 */
export function avecPart<R>(cle: string, de: readonly unknown[], lancer: () => ParTranches<R>, part: number): R | null {
  if (!gardee || gardee.cle !== cle || gardee.numero !== numero || gardee.de.some((x, i) => x !== de[i])) gardee = { cle, de, recherche: lancer(), fait: 0, numero: 0 };
  const e = gardee;
  while (e.fait < part) {
    const r = e.recherche.next();
    if (r.done) {
      gardee = null;
      return r.value as R;
    }
    e.fait += r.value;
  }
  e.numero = numero;
  return null;
}
/**
 * Cases examinées tout de suite, au toucher, puis à chaque minute de jeu tant que le chemin du joueur n'est pas trouvé : l'image ne gèle
 * jamais. Presque toujours, la première part suffit.
 */
export const PART = { toucher: 4_000, minute: 3_000 };

/** Tout d'une traite. */
export function chercherChemin(...args: Parameters<typeof chercherParTranches>): Trajet {
  const recherche = chercherParTranches(...args);
  for (;;) {
    const r = recherche.next();
    if (r.done) return r.value;
  }
}
export function* chercherParTranches(g: Grille, depart: Vec, but: But, passe: (porte: Porte) => boolean = () => true, neige = 0, facons: Facons = {}, max = CASES_MAX): ParTranches<Trajet> {
  // Ni chemin ni champ dans les parages : le trajet le plus court, comme toujours.
  const chemins = !facons.presse && g.etage === undefined && aDesChemins(g, depart, but);
  if (!but.cases && arrive(g, depart, but)) return { points: [], cases: 0 };
  // Les troncs que l'on frôle ne sont pas dans les tuiles : un arbre de moins, et l'on oublie tout.
  const { sauvages } = g.etat.carte!;
  if (g.etage === undefined && (souvenirsDe?.carte !== g.carte || souvenirsDe.ponts !== g.ponts || souvenirsDe.sauvages !== sauvages)) {
    souvenirs.clear();
    souvenirsDe = { carte: g.carte, ponts: g.ponts, sauvages };
  }
  const n = quart(neige);
  const cle = `${g.etage === undefined ? '' : `e${g.etage}/`}${depart.x},${depart.y},${but.x},${but.y},${but.portee},${n},${max},${facons.gues ? 'g' : ''}${facons.enjambe ? 'e' : ''}${facons.loin ? 'l' : ''}${facons.train ?? ''}${chemins ? 'c' : ''}${but.cases ? `,${but.cases.join()}` : ''}`;
  const connu = souvenirs.get(cle);
  if (connu && (connu.grille === undefined || connu.grille === g.numero) && connu.tuiles.every(([k, t]) => memeTuile(g, k, t)) && connu.portes.every(([p, oui]) => passe(p) === oui)) {
    // Le même travail que la première fois : s'en souvenir ne le fait pas partir plus tôt.
    if (connu.travail) yield connu.travail;
    return connu.trajet;
  }
  liensDe(g); // hors du suivi : ils se calculent pour toute la carte
  const portes = new Map<string, readonly [Porte, boolean]>();
  const passer = (p: Porte): boolean => {
    let r = portes.get(p.ouvertureId);
    if (!r) portes.set(p.ouvertureId, (r = [p, passe(p)]));
    return r[1];
  };
  const arreter = suivre(g);
  const carnet: Carnet = { long: false };
  const recherche = explorer(g, depart, but, passer, n, { ...facons, chemins }, max, carnet);
  let travail = 0;
  let r = recherche.next();
  for (; !r.done; r = recherche.next()) {
    travail += r.value;
    yield r.value;
  }
  const trajet = r.value;
  const vues = arreter();
  if (souvenirs.size >= SOUVENIRS_MAX) souvenirs.clear();
  souvenirs.set(cle, { trajet, travail, tuiles: carnet.long ? [] : [...vues].map((k) => [k, tuileNumero(g, k)] as const), portes: [...portes.values()], ...(carnet.long && { grille: g.numero }) });
  return trajet;
}

/** Y a-t-il un chemin, un sentier ou un champ entre ces deux points, ou à côté ? */
const PARAGES = 12;
function aDesChemins(g: Grille, a: Vec, b: Vec): boolean {
  const z = { x0: Math.min(a.x, b.x) - PARAGES, y0: Math.min(a.y, b.y) - PARAGES, x1: Math.max(a.x, b.x) + PARAGES, y1: Math.max(a.y, b.y) + PARAGES };
  if (g.labours.parcelles.some((p) => p.cases.some((c) => c.x >= z.x0 && c.x <= z.x1 && c.y >= z.y0 && c.y <= z.y1))) return true;
  if (solsEnService(g.etat).some((d) => { const q = boiteDallage({ ...d, graine: 0 }); return !!q && q.x1 >= z.x0 && q.x0 <= z.x1 && q.y1 >= z.y0 && q.y0 <= z.y1; })) return true;
  const cases = g.etat.simulation?.sentiers?.cases;
  if (!cases?.length) return false;
  const foules = carresFoules(cases, g.cote);
  for (let y = Math.max(0, Math.floor(z.y0 / 32)); y <= Math.min(g.nb - 1, Math.floor(z.y1 / 32)); y++) for (let x = Math.max(0, Math.floor(z.x0 / 32)); x <= Math.min(g.nb - 1, Math.floor(z.x1 / 32)); x++) if (foules.has(y * g.nb + x)) return true;
  return false;
}

interface Carnet { long: boolean }
function* explorer(g: Grille, depart: Vec, but: But, passe: (porte: Porte) => boolean, neige: number, { gues = false, enjambe = false, train, chemins, loin: auLoin = false }: Facons & { chemins: boolean }, max: number, carnet: Carnet): ParTranches<Trajet> {
  const { cote } = g;
  // Les cases d'arrivée : assez près, et sans mur entre elles et le but.
  const buts = new Set<number>(but.cases);
  const r = Math.ceil(but.portee) + 1;
  if (!but.cases) for (let y = Math.floor(but.y) - r; y <= Math.floor(but.y) + r; y++) for (let x = Math.floor(but.x) - r; x <= Math.floor(but.x) + r; x++) if (coutCase(g, x, y) && arrive(g, pointCase(g, x, y), but)) buts.add(y * cote + x);
  // D'où l'on part : sa case, ou, les pieds dans l'eau d'un gué, l'une ou l'autre de ses têtes.
  const departs = new Map<number, { cout: number; tete?: Vec }>();
  const gue = gueEn(g, depart);
  if (gue) {
    for (const tete of [gue.a, gue.b]) {
      const c = caseVisible(g, tete, 1);
      if (c) departs.set(c.y * cote + c.x, { cout: Math.hypot(tete.x - depart.x, tete.y - depart.y) * MARCHE.gue, tete });
    }
  } else {
    const rive = surGlaceFondue(g, depart) ? caseLibre(g, depart) : null;
    const c = rive ? { x: Math.floor(rive.x), y: Math.floor(rive.y) } : (caseVisible(g, depart, 1) ?? caseVisible(g, depart, 3));
    if (c) departs.set(c.y * cote + c.x, { cout: rive ? Math.hypot(rive.x - depart.x, rive.y - depart.y) * MARCHE.glace : 0 });
  }
  if (!buts.size || !departs.size) return { points: null, cases: 0, motif: departs.size ? 'place' : 'enferme' };
  const premiers = new Set(departs.keys());
  const relies = (avecGues: boolean): boolean => [...buts].some((b) => [...premiers].some((p) => peutEtreRelie(g, p, b, avecGues)));
  if (!relies(gues)) return { points: null, cases: 0, motif: !gues && relies(true) ? 'gue' : 'eau' };
  const suite: Suite = { passe, gues, enjambe };
  const tousPassent: Suite = { ...suite, passe: () => true };
  const raisonClos = (max?: number): Motif => (!estClos(g, buts, premiers, tousPassent, undefined, max).clos ? 'barree' : aCote(g, but, 'bati', 8) ? 'murs' : aCote(g, but, 'cloture', 30) ? 'cloture' : 'place');
  const tour = estClos(g, buts, premiers, suite);
  if (tour.clos) {
    return { points: null, cases: tour.cases, motif: raisonClos() };
  }
  const sortie = estClos(g, premiers, AUCUN, suite, buts);
  // Le travail compté reste celui d'un vrai tour.
  if (sortie.clos) return { points: null, cases: estClos(g, buts, premiers, suite, undefined, CLOS_MAX, true).cases + sortie.cases, motif: estClos(g, premiers, AUCUN, tousPassent, buts).clos ? 'enferme' : 'barree' };

  /** Coût d'une case avec la neige du moment. */
  const barre = (c: number): boolean => !!train && (Math.abs(c - MARCHE.foret) < 0.03 || Math.abs(c - MARCHE.glace) < 0.03);
  const estChamp = (c: number): boolean => Math.abs(c - MARCHE.champ) < 0.03;
  const gout = (c: number): number => (!chemins || c < 0.99 ? 1 : estChamp(c) ? PREFERE.champ : PREFERE.herbe);
  const peine = (c: number): number => gout(c) * peineDe(c);
  const peineDe = (c: number): number => (barre(c) ? Infinity : neige && c ? c * (1 + neige * (c <= MARCHE.pave ? RALENTI_NEIGE.route : RALENTI_NEIGE.herbe)) : c);
  const dehors = (): Motif => (aCote(g, but, 'bati', 8) ? 'murs' : aCote(g, but, 'cloture', 30) ? 'cloture' : 'eau');
  const traverse = auLoin && !train && g.etage === undefined;
  const long: Long = { but, buts, departs, suite, peine, raison: () => (new Traversee(g, enjambe).tracer(departs, buts, but, (l) => emprunte(l, tousPassent)) ? 'barree' : dehors()) };
  if (traverse && Math.hypot(but.x - depart.x, but.y - depart.y) > LOIN.distance) {
    carnet.long = true;
    return yield* traverser(g, depart, long, 0);
  }
  preparer(g);
  const empruntes = new Map<number, Emprunt>();
  const loin = Math.min(1, Math.hypot(but.x - depart.x, but.y - depart.y) / ESPOIR.distance);
  const espoir = ESPOIR.pres + (ESPOIR.loin - ESPOIR.pres) * loin * loin;
  const reste = (x: number, y: number): number => {
    const [dx, dy] = [Math.abs(x + 0.5 - but.x), Math.abs(y + 0.5 - but.y)];
    return espoir * Math.max(0, Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) - but.portee);
  };
  for (const [k, { cout }] of departs) partir(g, k, cout, reste);
  const ouvrir = ouvreur(g, suite, peine, reste, empruntes);
  let cases = 0;
  let proche = -1;
  let ecart = Infinity;
  const tracer = (fin: number): Vec[] => retracer(g, depart, remonter(g, fin, empruntes), departs.get(debutDe(g, fin, empruntes))?.tete, peine);
  while (clesTas.length) {
    const k = depiler();
    const x = k % cote;
    const y = (k - x) / cote;
    const i = place(g, x, y);
    if (etats[i]! & FINIE) continue;
    etats[i]! |= FINIE;
    if (buts.has(k)) return { points: tracer(k), cases };
    if (++cases > max) {
      if (traverse) {
        carnet.long = true;
        return yield* traverser(g, depart, long, cases);
      }
      return { points: null, cases, motif: 'loin', ...(proche >= 0 && { proche: tracer(proche) }) };
    }
    if (cases % TRANCHE === 0) yield TRANCHE;
    if (cases === GRAND_CLOS.apres) {
      const grand = estClos(g, buts, premiers, suite, undefined, GRAND_CLOS.max);
      if (grand.clos) return { points: null, cases: cases + grand.cases, motif: raisonClos(GRAND_CLOS.max) };
      yield Math.round(grand.cases / 4); // ce tour coûte moins qu'autant de cases cherchées
    }
    const loinDuBut = Math.hypot(x + 0.5 - but.x, y + 0.5 - but.y);
    if (loinDuBut < ecart) [proche, ecart] = [k, loinDuBut];
    ouvrir(k, x, y, couts[i]!);
  }
  return { points: null, cases, motif: dehors() };
}

/** Un passage pris (porte, gué), et la case d'où on l'a pris. */
interface Emprunt { de: number; lien: Lien }
type Reste = (x: number, y: number) => number;
function partir(g: Grille, k: number, cout: number, reste: Reste): void {
  const x = k % g.cote;
  const y = (k - x) / g.cote;
  const i = place(g, x, y);
  couts[i] = cout;
  etats[i] = VUE | DEPART;
  empiler(cout + reste(x, y), k);
}
/** Regarde les huit voisines d'une case, et les passages qui en partent. */
function ouvreur(g: Grille, suite: Suite, peine: (c: number) => number, reste: Reste, empruntes: Map<number, Emprunt>): (k: number, x: number, y: number, deja: number) => void {
  const { cote } = g;
  const liens = liensDe(g);
  const relacher = (i: number, vers: number, x: number, y: number, c: number, par: number): boolean => {
    if (etats[i]! & VUE && couts[i]! <= c + 1e-6) return false;
    couts[i] = c;
    etats[i] = VUE | par;
    empiler(c + reste(x, y), vers);
    return true;
  };
  return (k, x, y, deja) => {
    const ici = Math.min(peine(coutCase(g, x, y)), 3);
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 8; d++) {
      const [dx, dy, l] = PAS[d]!;
      const u = x + dx;
      const v = y + dy;
      const cout = peine(coutCase(g, u, v));
      if (!cout || cout === Infinity) continue;
      const i = place(g, u, v);
      if (etats[i]! & FINIE) continue;
      // Pas de diagonale au ras d'un coin infranchissable.
      if (dx && dy && (!coutCase(g, u, y) || !coutCase(g, x, v))) continue;
      const gene = (genes >> (2 * d)) & 3;
      if (gene === MUR || (gene === CLOTURE && !suite.enjambe)) continue;
      if (relacher(i, v * cote + u, u, v, deja + (gene === CLOTURE ? DETOUR.cloture : gene === ENCOMBRE ? ENJAMBER : 0) + (l * (ici + cout)) / 2, d) && empruntes.size) empruntes.delete(v * cote + u);
    }
    for (const lien of liens.get(k) ?? []) {
      if (!emprunte(lien, suite)) continue;
      const u = lien.vers % cote;
      const v = Math.floor(lien.vers / cote);
      const i = place(g, u, v);
      if (!(etats[i]! & FINIE) && relacher(i, lien.vers, u, v, deja + lien.longueur, PAR_LIEN)) empruntes.set(lien.vers, { de: k, lien });
    }
  };
}
/** La case d'où l'on est venu à celle-ci, −1 au départ. */
function avant(g: Grille, k: number, empruntes: ReadonlyMap<number, Emprunt>): number {
  const x = k % g.cote;
  const par = etats[place(g, x, (k - x) / g.cote)]! & 15;
  return par === DEPART ? -1 : par === PAR_LIEN ? empruntes.get(k)!.de : k - PAS[par]![1] * g.cote - PAS[par]![0];
}
/** Une case du trajet, et le passage par où l'on y est arrivé. */
interface Pas { k: number; lien?: Lien | undefined }
/** Les cases du trajet, de la dernière à la première. */
function remonter(g: Grille, fin: number, empruntes: ReadonlyMap<number, Emprunt>): Pas[] {
  const r: Pas[] = [];
  for (let k = fin; k >= 0; k = avant(g, k, empruntes)) r.push({ k, lien: empruntes.get(k)?.lien });
  return r;
}
function debutDe(g: Grille, fin: number, empruntes: ReadonlyMap<number, Emprunt>): number {
  let k = fin;
  for (let p = k; p >= 0; p = avant(g, p, empruntes)) k = p;
  return k;
}

// ───────────── Les longs trajets ─────────────

/**
 * Plus loin que `distance` (m) à vol d'oiseau, ou quand la recherche ordinaire a trop fouillé, on trace d'abord la grande ligne (`traversee.ts`), puis chaque
 * étape au mètre. `rayon` : on passe à cette distance d'une étape. `etape` : cases examinées avant de douter d'elle, puis au plus. `espoir` : ce que l'on ajoute au prix prévu d'un mètre pour deviner ce qui reste. `total` : cases en tout.
 */
const LOIN = { distance: 300, rayon: 6, espoir: 1.15, etape: 3_000, dure: 30_000, total: 90_000, retours: 40 };
/** Lire le sol d'un carré de 32 m pour la première fois (ses arbres, ses rochers) prend autant de temps que d'examiner tant de cases. */
const CARRE_LU = 80;
/** Un morceau de la grande ligne coûte autant que tant de cases, une fois divisé par ceci. */
const MORCEAUX = 2;
interface Long {
  but: But;
  buts: ReadonlySet<number>;
  departs: ReadonlyMap<number, { cout: number; tete?: Vec }>;
  suite: Suite;
  peine: (c: number) => number;
  raison: () => Motif;
}
function* traverser(g: Grille, depart: Vec, { but, buts, departs, suite, peine, raison }: Long, deja: number): ParTranches<Trajet> {
  const { cote } = g;
  const t = new Traversee(g, suite.enjambe);
  /** Étapes déjà faites, de cette case à ce point : une grande ligne corrigée les reprend. */
  const faites = new Map<string, Pas[]>();
  let cases = deja;
  /** Travail fait depuis qu'on a rendu la main. */
  let fait = 0;
  const lus = new Set<number>();
  let suivi: Pas[] = [];
  let ligne: ReturnType<Traversee['tracer']> = null;
  const tracer = (): Vec[] => retracer(g, depart, [...suivi].reverse(), departs.get(suivi[0]!.k)?.tete, peine);
  for (let retour = 0; retour < LOIN.retours && cases - deja < LOIN.total; retour++) {
    const avant = t.travail;
    ligne = t.tracer(departs, buts, but, (l) => emprunte(l, suite));
    const travail = Math.round((t.travail - avant) / MORCEAUX);
    cases += travail;
    yield travail;
    if (!ligne) return { points: null, cases, motif: raison() };
    suivi = [{ k: ligne.depart }];
    let bloquee = false;
    for (const [i, { p, prix, lien }] of ligne.etapes.entries()) {
      const k = suivi[suivi.length - 1]!.k;
      const fin = i === ligne.etapes.length - 1;
      const cle = `${k}>${p.x},${p.y}${lien ? '!' : ''}`;
      let pas = faites.get(cle);
      if (!pas) {
        const assez = lien ? (q: number): boolean => q === lien.de : fin ? (q: number): boolean => buts.has(q) : (_q: number, x: number, y: number): boolean => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= LOIN.rayon;
        const portee = lien ? 0 : fin ? but.portee : LOIN.rayon;
        // La grande ligne a déjà pesé les détours : dans un bois ou dans la neige, on va droit à l'étape au lieu de fouiller les alentours.
        const espoir = Math.max(ESPOIR.loin, peine(prix) * LOIN.espoir);
        for (const max of [LOIN.etape, LOIN.dure]) {
          const empruntes = new Map<number, Emprunt>();
          preparer(g);
          const reste: Reste = (x, y) => {
            const [dx, dy] = [Math.abs(x + 0.5 - p.x), Math.abs(y + 0.5 - p.y)];
            return espoir * Math.max(0, Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) - portee);
          };
          partir(g, k, 0, reste);
          const ouvrir = ouvreur(g, suite, peine, reste, empruntes);
          let connus = 0;
          for (let n = 0; clesTas.length && n < max && !pas; ) {
            const q = depiler();
            const x = q % cote;
            const y = (q - x) / cote;
            const c = place(g, x, y);
            if (etats[c]! & FINIE) continue;
            etats[c]! |= FINIE;
            if (assez(q, x, y)) pas = remonter(g, q, empruntes).reverse().slice(1);
            else ouvrir(q, x, y, couts[c]!);
            n++;
            cases++;
            fait++;
            for (; connus < carresPris.length; connus++) if (!lus.has(carresPris[connus]!)) {
              lus.add(carresPris[connus]!);
              fait += CARRE_LU;
            }
            if (fait < TRANCHE) continue;
            yield fait;
            fait = 0;
          }
          if (pas) break;
          // On ne passe pas par là comme la carte le croyait : ces blocs se regardent désormais case par case, et la grande ligne se retrace.
          let neuf = false;
          for (const c of carresPris) for (const [u, v] of [[0, 0], [16, 0], [0, 16], [16, 16]] as const) {
            const [x, y] = [(c % g.nb) * 32 + u, Math.floor(c / g.nb) * 32 + v];
            if (x < cote && y < cote && t.preciser(t.blocDe(x, y))) neuf = true;
          }
          if (neuf) {
            bloquee = true;
            break;
          }
        }
        if (!pas) {
          if (bloquee) break;
          return { points: null, cases, motif: 'loin', proche: tracer() };
        }
        faites.set(cle, pas);
      }
      suivi.push(...pas);
      if (lien) suivi.push({ k: lien.lien.vers, lien: lien.lien });
    }
    if (bloquee) continue;
    // Tendre le fil sur toute la longueur prend du temps aussi : si la part est finie, ce sera pour la minute suivante.
    yield fait + suivi.length;
    return { points: tracer(), cases };
  }
  return { points: null, cases, motif: 'loin', ...(suivi.length && { proche: tracer() }) };
}

/** Le but est-il enfermé ? On part de lui : un petit espace dont on a fait le tour sans trouver le départ n'a pas d'issue. */
interface Suite {
  passe: (porte: Porte) => boolean;
  gues: boolean;
  enjambe: boolean;
}
const AUCUN: ReadonlySet<number> = new Set();
const emprunte = (l: Lien, { passe, gues }: Suite): boolean => (l.gue ? gues : passe(l.porte));
/** Le tour de ce qui entoure une case, sans rien enjamber : son lieu clos, ou null si l'on en sort. */
export function lieuClos(g: Grille, k: number, passe: (porte: Porte) => boolean, facons: Facons = {}): ReadonlySet<number> | null {
  const r = estClos(g, new Set([k]), AUCUN, { passe, gues: !!facons.gues, enjambe: !!facons.enjambe });
  return r.clos ? new Set(r.vues.liste) : null;
}
/** La même question pour un grand lieu, aussi loin que la marche regarde : `clos` et tout ce lieu, ou les cases d'où l'on est au large. */
export function grandLieuClos(g: Grille, k: number, passe: (porte: Porte) => boolean, facons: Facons = {}): { clos: boolean; cases: readonly number[] } {
  const r = estClos(g, new Set([k]), AUCUN, { passe, gues: !!facons.gues, enjambe: !!facons.enjambe }, undefined, GRAND_CLOS.max);
  return { clos: r.clos, cases: r.vues.liste };
}
/** Les cases d'où l'on s'arrête devant ce but, les mêmes que la recherche de chemin. */
export function casesDuBut(g: Grille, but: But): number[] {
  if (but.cases) return [...but.cases];
  const l: number[] = [];
  const r = Math.ceil(but.portee) + 1;
  for (let y = Math.floor(but.y) - r; y <= Math.floor(but.y) + r; y++) for (let x = Math.floor(but.x) - r; x <= Math.floor(but.x) + r; x++) if (coutCase(g, x, y) && arrive(g, pointCase(g, x, y), but)) l.push(y * g.cote + x);
  return l;
}
/** D'où part quelqu'un qui se tient là ; null : les pieds dans l'eau, ou nulle part où marcher. */
export function caseDeDepart(g: Grille, p: Vec): number | null {
  if (gueEn(g, p) || surGlaceFondue(g, p)) return null;
  const c = caseVisible(g, p, 1) ?? caseVisible(g, p, 3);
  return c && c.y * g.cote + c.x;
}
/**
 * Va-t-on d'un but jusqu'à cette case ? On part du but, droit vers elle, sans chercher le meilleur chemin : dans un pays ouvert, quelques dizaines de cases. `clos` : on en a
 * fait tout le tour sans la trouver, et `vues` est ce lieu clos, si grand soit-il jusqu'à `max` cases. `loin` : on n'en sait rien.
 */
export function relier(g: Grille, buts: readonly number[], vers: number, { passe, gues }: { passe: (porte: Porte) => boolean; gues: boolean }, max = GRAND_CLOS.max): { etat: 'relie' | 'clos' | 'loin'; vues: ReadonlySet<number> } {
  const { cote } = g;
  const liens = liensDe(g);
  const suite: Suite = { passe, gues, enjambe: false };
  const [xv, yv] = [vers % cote, Math.floor(vers / cote)];
  const vues = new Set<number>();
  // Des seaux par distance à la case voulue : le plus proche d'abord.
  const seaux: number[][] = [];
  let bas = 0;
  let trouvee = false;
  const voir = (k: number): void => {
    if (vues.has(k)) return;
    vues.add(k);
    if (k === vers) trouvee = true;
    const x = k % cote;
    const d = Math.max(Math.abs(x - xv), Math.abs((k - x) / cote - yv));
    (seaux[d] ??= []).push(k);
    if (d < bas) bas = d;
  };
  bas = Infinity;
  for (const k of buts) voir(k);
  while (!trouvee) {
    while (bas < seaux.length && !seaux[bas]?.length) bas++;
    if (!(bas < seaux.length)) return { etat: 'clos', vues };
    if (vues.size > max) return { etat: 'loin', vues };
    const k = seaux[bas]!.pop()!;
    const x = k % cote;
    const y = (k - x) / cote;
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = PAS[d]!;
      if (((genes >> (2 * d)) & 3) >= CLOTURE || !coutCase(g, x + dx, y + dy) || (dx && dy && (!coutCase(g, x + dx, y) || !coutCase(g, x, y + dy)))) continue;
      voir((y + dy) * cote + x + dx);
    }
    for (const l of liens.get(k) ?? []) if (emprunte(l, suite)) voir(l.vers);
  }
  return { etat: 'relie', vues };
}
const AU_LARGE = { clos: false, cases: 0, vues: { liste: [] } } as const;
const larges = new WeakMap<Grille, Map<number, readonly number[] | null>>();
/**
 * Sans passer une porte ni rien enjamber, sort-on de plus de `CLOS_MAX` cases ? Alors aucun tour parti de là ne se ferme, quelles que soient les
 * portes. Rend les carrés de 32 m regardés pour le savoir, dont la réponse dépend ; null : le lieu est petit. Gardé avec la grille ; et qui
 * rejoint une case déjà connue pour être au large y est aussi.
 */
function auLarge(g: Grille, depart: number): readonly number[] | null {
  let connues = larges.get(g);
  if (!connues) larges.set(g, (connues = new Map()));
  const connu = connues.get(depart);
  if (connu !== undefined) return connu;
  const { cote, nb } = g;
  const tuiles = new Set<number>();
  const vues = new Cases(MARQUES_LARGE, [depart]);
  let suite: readonly number[] | null = null;
  let large = false;
  for (let i = 0; i < vues.size; i++) {
    const k = vues.liste[i]!;
    const la = i ? connues.get(k) : undefined;
    if (la || vues.size > CLOS_MAX) { [large, suite] = [true, la ?? null]; break; }
    const x = k % cote;
    const y = (k - x) / cote;
    const genes = pasDepuis(g, x, y);
    for (let v = y - 1; v <= y + 1; v += 2) for (let u = x - 1; u <= x + 1; u += 2) if (u >= 0 && v >= 0 && u < cote && v < cote) tuiles.add((v >> 5) * nb + (u >> 5));
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = PAS[d]!;
      const [u, v] = [x + dx, y + dy];
      const vers = v * cote + u;
      if (((genes >> (2 * d)) & 3) >= CLOTURE || vues.has(vers) || !coutCase(g, u, v) || (dx && dy && (!coutCase(g, u, y) || !coutCase(g, x, v)))) continue;
      vues.add(vers);
    }
  }
  let r: readonly number[] | null = null;
  if (large) {
    if (suite) for (const t of suite) tuiles.add(t);
    // Presque toujours les mêmes carrés que la case rejointe : une seule liste pour toutes.
    r = suite && suite.length === tuiles.size ? suite : [...tuiles];
  }
  connues.set(depart, r);
  return r;
}
function estClos(g: Grille, buts: ReadonlySet<number>, departs: ReadonlySet<number>, suite: Suite, sorties?: ReadonlySet<number>, max = CLOS_MAX, exact = false): { clos: boolean; cases: number; vues: { readonly liste: readonly number[] } } {
  const { cote } = g;
  const liens = liensDe(g);
  /** D'ici, on est déjà au large : inutile de finir le tour. Les carrés dont cela dépend comptent parmi ceux que l'on a regardés. */
  const vite = max === CLOS_MAX && !exact;
  const large = (k: number): boolean => {
    const tuiles = auLarge(g, k);
    if (tuiles && g.suivi) for (const t of tuiles) g.suivi.add(t);
    return tuiles !== null;
  };
  if (vite) for (const k of buts) { if (large(k)) return AU_LARGE; break; }
  const vues = new Cases(MARQUES_TOUR, buts);
  for (let i = 0; i < vues.size; i++) {
    const k = vues.liste[i]!;
    if (departs.has(k) || vues.size > max || sorties?.has(k)) return { clos: false, cases: vues.size, vues };
    const x = k % cote;
    const y = (k - x) / cote;
    const genes = pasDepuis(g, x, y);
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = PAS[d]!;
      const u = x + dx;
      const v = y + dy;
      const vers = v * cote + u;
      const gene = (genes >> (2 * d)) & 3;
      if (vues.has(vers) || !coutCase(g, u, v) || (dx && dy && (!coutCase(g, u, y) || !coutCase(g, x, v))) || gene === MUR || (gene === CLOTURE && !suite.enjambe)) continue;
      vues.add(vers);
    }
    for (const l of liens.get(k) ?? []) if (emprunte(l, suite)) {
      if (vite && !vues.has(l.vers) && large(l.vers)) return AU_LARGE;
      vues.add(l.vers);
    }
  }
  return { clos: true, cases: vues.size, vues };
}
/** Marques des cases vues, partagées d'un tour à l'autre : seules celles du tour en cours (`n`) comptent. */
interface Marques { cles: Int32Array; tours: Uint32Array; n: number }
const marques = (): Marques => ({ cles: new Int32Array(1 << 12), tours: new Uint32Array(1 << 12), n: 0 });
/** Un tour peut demander, en route, si une case est au large : chacun ses marques. */
const [MARQUES_TOUR, MARQUES_LARGE] = [marques(), marques()];
/** Un ensemble de cases qui se parcourt dans l'ordre où on les ajoute, comme un `Set`, bien plus vite. Un seul à la fois par jeu de marques. */
class Cases {
  readonly liste: number[] = [];
  private masque: number;
  constructor(private readonly m: Marques, debut: Iterable<number>) {
    this.masque = m.cles.length - 1;
    if (++m.n > 4e9) { m.tours.fill(0); m.n = 1; }
    for (const k of debut) this.add(k);
  }
  get size(): number { return this.liste.length; }
  private ou(k: number): number {
    const { cles, tours, n } = this.m;
    let i = (Math.imul(k, 0x9e3779b1) >>> 0) & this.masque;
    while (tours[i] === n && cles[i] !== k) i = (i + 1) & this.masque;
    return i;
  }
  has(k: number): boolean { return this.m.tours[this.ou(k)] === this.m.n; }
  add(k: number): void {
    const i = this.ou(k);
    const { m } = this;
    if (m.tours[i] === m.n) return;
    m.cles[i] = k;
    m.tours[i] = m.n;
    this.liste.push(k);
    if (this.liste.length * 2 > m.cles.length) this.agrandir();
  }
  private agrandir(): void {
    const { m } = this;
    [m.cles, m.tours] = [new Int32Array(2 * m.cles.length), new Uint32Array(2 * m.cles.length)];
    this.masque = m.cles.length - 1;
    for (const k of this.liste) { const i = this.ou(k); m.cles[i] = k; m.tours[i] = m.n; }
  }
}

interface Point {
  p: Vec;
  /** Point de porte, à garder absolument. */
  fixe: boolean;
}
/** `cases` : de la dernière à la première. `tete` : celle du gué où il a les pieds dans l'eau. */
function retracer(g: Grille, depart: Vec, cases: readonly Pas[], tete: Vec | undefined, peine: (c: number) => number): Vec[] {
  const pts: Point[] = [];
  for (const { k, lien } of cases) {
    pts.push({ p: pointCase(g, k % g.cote, Math.floor(k / g.cote)), fixe: false });
    if (lien) for (let i = lien.points.length - 1; i >= 0; i--) pts.push({ p: lien.points[i]!, fixe: true });
  }
  if (tete) pts.push({ p: tete, fixe: true });
  pts.push({ p: depart, fixe: false });
  pts.reverse();
  // On tend le fil : tout droit dès que ce n'est pas plus pénible que de suivre les cases.
  const cumul = [0];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!.p, pts[i]!.p];
    const c = coutDroit(g, a, b, peine);
    cumul.push(cumul[i - 1]! + (c < Infinity ? c : Math.hypot(b.x - a.x, b.y - a.y) * 2 + ENJAMBER));
  }
  const droit: Point[] = [pts[0]!];
  for (let i = 0; i < pts.length - 1; ) {
    let j = i + 1;
    while (j + 1 < pts.length && !pts[j]!.fixe && coutDroit(g, pts[i]!.p, pts[j + 1]!.p, peine) <= (cumul[j + 1]! - cumul[i]!) * TOLERANCE_DROIT) j++;
    droit.push(pts[j]!);
    i = j;
  }
  return arrondir(g, contourner(g, droit)).slice(1).map((q) => q.p);
}
/** Écarte le trajet des troncs et des rochers qu'il traverse, juste ce qu'il faut. */
function contourner(g: Grille, pts: readonly Point[]): Point[] {
  const res = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const fin = pts[i]!;
    if (!(pts[i - 1]!.fixe && fin.fixe)) {
      const a = pts[i - 1]!.p;
      const l = Math.hypot(fin.p.x - a.x, fin.p.y - a.y);
      const b = { x0: Math.min(a.x, fin.p.x), y0: Math.min(a.y, fin.p.y), x1: Math.max(a.x, fin.p.x), y1: Math.max(a.y, fin.p.y) };
      const ronds = l < 1 ? [] : [...rondsPres(g, b).map((o) => ({ o, marge: FROLER })), ...boutsPres(g, b).map((o) => ({ o, marge: COUDE }))].map((x) => ({ ...x, ...projeter(x.o, a, fin.p) })).filter((x) => x.d < x.o.r + x.marge && x.t * l > x.o.r + 0.3 && (1 - x.t) * l > x.o.r + 0.3).sort((x, y) => x.t - y.t || x.o.x - y.o.x);
      for (const { o, point, d, marge } of ronds) {
        const ici = res[res.length - 1]!.p;
        const n = d > 1e-6 ? { x: (point.x - o.x) / d, y: (point.y - o.y) / d } : { x: -(fin.p.y - a.y) / l, y: (fin.p.x - a.x) / l };
        for (const s of [1, -1]) {
          const w = { x: o.x + n.x * s * (o.r + marge), y: o.y + n.y * s * (o.r + marge) };
          if (!toutDroit(g, ici, w) || !toutDroit(g, w, fin.p)) continue;
          res.push({ p: w, fixe: false });
          break;
        }
      }
    }
    res.push(fin);
  }
  return res;
}
/** Un angle se prend en deux petits virages. Rien ne bouge près d'une porte ni d'un mur trop proche. */
function arrondir(g: Grille, pts: readonly Point[]): Point[] {
  const res = [pts[0]!];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, q, b] = [res[res.length - 1]!.p, pts[i]!, pts[i + 1]!.p];
    const [la, lb] = [Math.hypot(q.p.x - a.x, q.p.y - a.y), Math.hypot(b.x - q.p.x, b.y - q.p.y)];
    const virage = la && lb ? ((q.p.x - a.x) * (b.x - q.p.x) + (q.p.y - a.y) * (b.y - q.p.y)) / (la * lb) : 1;
    const k = Math.min(ARRONDI, la / 3, lb / 3);
    if (!q.fixe && virage < 0.97 && k > 0.1) {
      const [u, v] = [{ x: q.p.x + ((a.x - q.p.x) * k) / la, y: q.p.y + ((a.y - q.p.y) * k) / la }, { x: q.p.x + ((b.x - q.p.x) * k) / lb, y: q.p.y + ((b.y - q.p.y) * k) / lb }];
      if (toutDroit(g, a, u) && toutDroit(g, u, v) && toutDroit(g, v, b)) {
        res.push({ p: u, fixe: false }, { p: v, fixe: false });
        continue;
      }
    }
    res.push(q);
  }
  if (pts.length > 1) res.push(pts[pts.length - 1]!);
  return res;
}

const telQuel = (c: number): number => c;
/** Peine pour aller tout droit de a à b ; Infinity si un mur, une case interdite ou un meuble est sur le trait. */
export function coutDroit(g: Grille, a: Vec, b: Vec, peine: (c: number) => number = telQuel): number {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l > LIGNE_MAX) return Infinity;
  let [x, y] = [Math.floor(a.x), Math.floor(a.y)];
  const [fx, fy] = [Math.floor(b.x), Math.floor(b.y)];
  let cout = coutCase(g, x, y);
  if (!cout) return Infinity;
  let pres = presDunMur(g, x, y);
  const [sx, sy] = [b.x > a.x ? 1 : -1, b.y > a.y ? 1 : -1];
  const [ix, iy] = [b.x === a.x ? Infinity : Math.abs(1 / (b.x - a.x)), b.y === a.y ? Infinity : Math.abs(1 / (b.y - a.y))];
  let tx = ix === Infinity ? Infinity : (sx > 0 ? x + 1 - a.x : a.x - x) * ix;
  let ty = iy === Infinity ? Infinity : (sy > 0 ? y + 1 - a.y : a.y - y) * iy;
  let t = 0;
  let somme = 0;
  for (let n = 0; (x !== fx || y !== fy) && n < 200; n++) {
    const s = Math.min(1, tx, ty);
    somme += (s - t) * l * peine(cout);
    t = s;
    if (Math.abs(tx - ty) < 1e-9) {
      if (!coutCase(g, x + sx, y) || !coutCase(g, x, y + sy)) return Infinity;
      [x, y, tx, ty] = [x + sx, y + sy, tx + ix, ty + iy];
    } else if (tx < ty) [x, tx] = [x + sx, tx + ix];
    else [y, ty] = [y + sy, ty + iy];
    cout = coutCase(g, x, y);
    if (!cout) return Infinity;
    pres ||= presDunMur(g, x, y);
  }
  if (x !== fx || y !== fy || (pres && (!voieLibre(g, a, b) || encombree(g, a, b)))) return Infinity;
  return somme + (1 - t) * l * peine(cout);
}
/** Peut-on aller tout droit de a à b, sans mur, ni case interdite, ni meuble sur le trait ? */
export const toutDroit = (g: Grille, a: Vec, b: Vec): boolean => coutDroit(g, a, b) < Infinity;
/** Les traits déjà reconnus libres sur la terre ferme, par leur bout : d'où ils partent, sur quelle grille (son numéro : la garder, elle, retiendrait tout un état passé), et si l'on enjambe. */
const traitsLibres = new WeakMap<Vec, { a: Vec; g: number; enjambe: boolean }>();
/** Un trajet en cours est-il encore praticable ? Un mur, une clôture ou un rocher ont pu naître en travers. */
export function praticable(g: Grille, depart: Vec, points: readonly Vec[], { gues = false, enjambe = false, degel = false }: Facons = {}): boolean {
  // On finit toujours de traverser le gué, ou la rivière que le dégel vient d'ouvrir, où l'on est.
  const ici = gueEn(g, depart);
  const fondue = degel && surGlaceFondue(g, depart);
  const passe = (p: Vec): boolean => { if (coutEn(g, p)) return true; if (fondue && surGlaceFondue(g, p)) return true; const q = gueEn(g, p); return !!q && (gues || q === ici); };
  let a = depart;
  // Rien que de la terre ferme sur un trait : la réponse ne dépend ni des gués, ni du dégel, ni d'où l'on est, et se garde.
  for (const b of points) {
    const connu = traitsLibres.get(b);
    if (connu && connu.a === a && connu.g === g.numero && connu.enjambe === enjambe) { a = b; continue; }
    if (!passe(b) || !voieLibre(g, a, b, true, enjambe)) return false;
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5);
    let sec = coutEn(g, b) > 0;
    for (let i = 1; i < n && sec; i++) sec = coutEn(g, { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }) > 0;
    if (sec) {
      // Le premier trait part de la personne, qui bouge : inutile de le retenir, et elle avec.
      if (a !== depart) traitsLibres.set(b, { a, g: g.numero, enjambe });
      a = b;
      continue;
    }
    for (let i = 1; i < n; i++) if (!passe({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
    a = b;
  }
  return true;
}

export function longueurChemin(depart: Vec, points: readonly Vec[]): number {
  let l = 0;
  let p = depart;
  for (const q of points) [l, p] = [l + Math.hypot(q.x - p.x, q.y - p.y), q];
  return l;
}
