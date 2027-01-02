import {
  type AnimalSauvage, COTE_BLOC_SAUVAGES, COTE_CARTE, COTE_CELLULE_BROUILLARD, type Carte, type ClimatPour, EAUX, type Generateur, type Lieu, SOLS, type Sauvage,
} from '../carte/contrat';
import { type ExterieurPose as DefPose, ficheExterieur } from '../donnees/exterieur';
import { type FicheRocher, ROCHERS } from '../donnees/nature';
import type { EtatJeu, PartieCarte, SauvageChange } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boite, polygoneRegulier } from '../rendu/formes';
import { boiteMaison, contoursMonde } from './etat';
import { distancePolygone } from './geometrie';
import { maisonsAutour } from './index-spatial';
import { contientCase, contientPlage } from './masque';

/**
 * Le monde d'une partie sur la carte : la carte générée, ce qu'on y possède, ce qui y pousse.
 * Le générateur est branché de l'extérieur (`brancherCarte`) : le modèle n'en connaît que le contrat.
 * En Atelier, toutes ces fonctions répondent « rien ne gêne ».
 */

let generateur: Generateur | null = null;
let climat: ClimatPour | null = null;
let cartes: Carte[] = [];

/** À appeler une fois au démarrage, avant de créer ou de relire une partie sur la carte. */
export function brancherCarte(g: Generateur, c: ClimatPour): void {
  [generateur, climat, cartes] = [g, c, []];
}
export const carteBranchee = (): boolean => generateur !== null;
export const climatBranche = (): ClimatPour | null => climat;

const leGenerateur = (): Generateur => {
  if (!generateur) throw new Error('Aucun générateur de carte : appeler brancherCarte() au démarrage.');
  return generateur;
};

/** Fabrique (ou retrouve) la carte d'une graine. Seules les deux dernières restent en mémoire. */
export function genererCarte({ graine, taille }: Pick<PartieCarte, 'graine' | 'taille'>): Carte {
  let c = cartes.find((x) => x.graine === graine && x.taille === taille);
  if (!c) c = leGenerateur().genererCarte(graine, taille);
  if (cartes[0] !== c) cartes = [c, ...cartes.filter((x) => x !== c)].slice(0, 2);
  return c;
}

export const modeDe = (etat: EtatJeu): 'atelier' | 'carte' => (etat.carte ? 'carte' : 'atelier');
/** Carte de la partie, ou null en Atelier. */
export const carteDe = (etat: EtatJeu): Carte | null => (etat.carte ? genererCarte(etat.carte) : null);

export const estEau = (c: Carte, x: number, y: number): boolean => SOLS[c.sols[Math.floor(y) * c.cote + Math.floor(x)]!] === 'eau';
export const eauEn = (c: Carte, x: number, y: number): (typeof EAUX)[number] => EAUX[c.eaux[Math.floor(y) * c.cote + Math.floor(x)]!] ?? 'aucune';
export const constructible = (c: Carte, x: number, y: number): boolean => x >= 0 && y >= 0 && x < c.cote && y < c.cote && leGenerateur().constructible(c, x, y);

// ───────────────────────────── Chez soi ─────────────────────────────

const EPS = 1e-6;

/** La case sous ce point est-elle à soi ? Toujours vrai en Atelier. */
export const estAMoi = (etat: EtatJeu, x: number, y: number): boolean => !etat.carte || contientCase(etat.carte.possede, Math.floor(x), Math.floor(y));

/** Un point est-il chez soi, à `jeu` mètres près ? */
export const pointChezSoi = (etat: EtatJeu, p: Vec, jeu = EPS): boolean =>
  !etat.carte || estAMoi(etat, p.x, p.y) || [[-jeu, -jeu], [jeu, -jeu], [jeu, jeu], [-jeu, jeu]].some(([x, y]) => estAMoi(etat, p.x + x!, p.y + y!));

/** Un polygone CONVEXE (monde) est-il tout entier chez soi ? */
export function chezSoi(etat: EtatJeu, contour: readonly Vec[]): boolean {
  if (!etat.carte) return true;
  const { possede } = etat.carte;
  const b = boite(contour);
  // Un contour plat posé juste sur une limite de cases occupe celles d'un côté ou de l'autre.
  if (b.y1 - b.y0 < 2 * EPS || b.x1 - b.x0 < 2 * EPS) return contour.every((p) => pointChezSoi(etat, p));
  for (let y = Math.floor(b.y0 + EPS); y < Math.ceil(b.y1 - EPS); y++) {
    // Dans une bande d'une case de haut, un polygone convexe occupe des colonnes toutes voisines.
    let x0 = Infinity;
    let x1 = -Infinity;
    for (let i = 0; i < contour.length; i++) {
      const p = contour[i]!;
      const q = contour[(i + 1) % contour.length]!;
      const [h, t] = [Math.max(y + EPS, Math.min(p.y, q.y)), Math.min(y + 1 - EPS, Math.max(p.y, q.y))];
      if (h > t) continue;
      const en = (v: number): number => (Math.abs(q.y - p.y) < 1e-12 ? p.x : p.x + ((q.x - p.x) * (v - p.y)) / (q.y - p.y));
      const xs = Math.abs(q.y - p.y) < 1e-12 ? [p.x, q.x] : [en(h), en(t)];
      x0 = Math.min(x0, ...xs);
      x1 = Math.max(x1, ...xs);
    }
    if (x1 >= x0 && !contientPlage(possede, y, Math.floor(x0 + EPS), Math.ceil(x1 - EPS))) return false;
  }
  return true;
}

/** Point de chez soi le plus proche, à `rayon` mètres au plus ; sinon le point lui-même. */
export function ramenerChezSoi(etat: EtatJeu, p: Vec, rayon = 1.5): Vec {
  if (pointChezSoi(etat, p)) return p;
  let mieux = p;
  let d = rayon;
  for (let y = Math.floor(p.y - rayon); y <= p.y + rayon; y++) {
    for (let x = Math.floor(p.x - rayon); x <= p.x + rayon; x++) {
      if (!estAMoi(etat, x, y)) continue;
      const q = { x: Math.max(x, Math.min(x + 1, p.x)), y: Math.max(y, Math.min(y + 1, p.y)) };
      const e = Math.hypot(q.x - p.x, q.y - p.y);
      if (e < d) [d, mieux] = [e, q];
    }
  }
  return mieux;
}

// ───────────────────────────── Nature sauvage ─────────────────────────────

const blocs = new WeakMap<Carte, Map<number, readonly Sauvage[]>>();
const betes = new WeakMap<Carte, Map<number, readonly AnimalSauvage[]>>();
function memoriser<T>(memoire: WeakMap<Carte, Map<number, T>>, carte: Carte, bx: number, by: number, faire: () => T): T {
  let m = memoire.get(carte);
  if (!m) memoire.set(carte, (m = new Map()));
  const cle = by * 4096 + bx;
  let v = m.get(cle);
  if (v === undefined) m.set(cle, (v = faire()));
  return v;
}
const horsCarte = (c: Carte, bx: number, by: number): boolean => bx < 0 || by < 0 || bx * COTE_BLOC_SAUVAGES >= c.cote || by * COTE_BLOC_SAUVAGES >= c.cote;

const visibles = new WeakMap<EtatJeu['maisons'], Map<number, { de: readonly Sauvage[]; reste: readonly Sauvage[] }>>();

/**
 * Sauvages du bloc (bx, by) à dessiner : sans ceux qu'on a enlevés, avec ceux qu'on y a déplacés, et sans les
 * fougères et les herbes sur lesquelles on a bâti. Même référence tant que ni eux ni les maisons ne changent.
 */
export function sauvagesDuBloc(etat: EtatJeu, bx: number, by: number): readonly Sauvage[] {
  const tous = sauvagesBruts(etat, bx, by);
  const c = COTE_BLOC_SAUVAGES;
  const maisons = tous.length ? maisonsAutour(etat, { x0: bx * c, y0: by * c, x1: bx * c + c, y1: by * c + c }) : [];
  if (!maisons.length) return tous;
  let m = visibles.get(etat.maisons);
  if (!m) visibles.set(etat.maisons, (m = new Map()));
  const connu = m.get(by * 4096 + bx);
  if (connu?.de === tous) return connu.reste;
  const contours = maisons.flatMap((x) => contoursMonde(x));
  const reste = tous.filter((s) => gene(s) || !contours.some((k) => distancePolygone(k, s) < rayonSauvage(s)));
  const res = reste.length === tous.length ? tous : reste;
  m.set(by * 4096 + bx, { de: tous, reste: res });
  return res;
}

interface Changements {
  parId: Map<string, SauvageChange>;
  /** Déplacés, par bloc d'arrivée. */
  venus: Map<number, SauvageChange[]>;
  /** Blocs déjà calculés avec ces changements : même référence à chaque appel. */
  blocs: Map<number, { de: readonly Sauvage[]; res: readonly Sauvage[] }>;
}
const changements = new WeakMap<readonly SauvageChange[], Changements>();
function changementsDe(liste: readonly SauvageChange[]): Changements {
  let c = changements.get(liste);
  if (c) return c;
  c = { parId: new Map(liste.map((x) => [x.id, x])), venus: new Map(), blocs: new Map() };
  for (const x of c.parId.values()) {
    if (x.x === undefined || x.y === undefined) continue;
    const k = Math.floor(x.y / COTE_BLOC_SAUVAGES) * 4096 + Math.floor(x.x / COTE_BLOC_SAUVAGES);
    c.venus.set(k, [...(c.venus.get(k) ?? []), x]);
  }
  changements.set(liste, c);
  return c;
}

function sauvagesBruts(etat: EtatJeu, bx: number, by: number): readonly Sauvage[] {
  const carte = carteDe(etat);
  if (!carte || horsCarte(carte, bx, by)) return [];
  const base = memoriser(blocs, carte, bx, by, () => leGenerateur().sauvagesDuBloc(carte, bx, by));
  if (!etat.carte!.sauvages.length) return base;
  const c = changementsDe(etat.carte!.sauvages);
  const k = by * 4096 + bx;
  const connu = c.blocs.get(k);
  if (connu?.de === base) return connu.res;
  const restes = base.filter((s) => !c.parId.has(s.id));
  const venus = (c.venus.get(k) ?? []).flatMap((x) => {
    const s = sauvageOriginal(carte, x.id);
    return s ? [{ ...s, x: x.x!, y: x.y!, angle: x.angle ?? s.angle }] : [];
  });
  const res = restes.length === base.length && !venus.length ? base : [...restes, ...venus];
  c.blocs.set(k, { de: base, res });
  return res;
}

function sauvageOriginal(carte: Carte, id: string): Sauvage | undefined {
  const m = /^s:(\d+):(\d+):/.exec(id);
  if (!m) return undefined;
  const [bx, by] = [Number(m[1]), Number(m[2])];
  return horsCarte(carte, bx, by) ? undefined : memoriser(blocs, carte, bx, by, () => leGenerateur().sauvagesDuBloc(carte, bx, by)).find((s) => s.id === id);
}

/** Un sauvage par son identifiant, là où il est maintenant ; undefined s'il n'existe pas ou a été enlevé. */
export function sauvageDe(etat: EtatJeu, id: string): Sauvage | undefined {
  const carte = carteDe(etat);
  const s = carte && sauvageOriginal(carte, id);
  if (!s) return undefined;
  const c = changementsDe(etat.carte!.sauvages).parId.get(id);
  if (!c) return s;
  return c.x === undefined || c.y === undefined ? undefined : { ...s, x: c.x, y: c.y, angle: c.angle ?? s.angle };
}

export function animauxDuBloc(etat: EtatJeu, bx: number, by: number): readonly AnimalSauvage[] {
  const carte = carteDe(etat);
  return !carte || horsCarte(carte, bx, by) ? [] : memoriser(betes, carte, bx, by, () => leGenerateur().animauxDuBloc(carte, bx, by));
}

/** Ce qui gêne au pied d'un sauvage (m). Le dessin peut manquer au catalogue : une valeur par sorte sert alors. */
const PIEDS: Record<Sauvage['sorte'], number> = { arbre: 0.35, rocher: 0.75, buisson: 0.35 };
export function rayonSauvage(s: Pick<Sauvage, 'sorte' | 'type' | 'modele' | 'echelle'>): number {
  const rocher = Object.hasOwn(ROCHERS, s.type) ? (ROCHERS as Readonly<Record<string, FicheRocher>>)[s.type]!.modeles[s.modele] : undefined;
  if (rocher) return rocher.rayon * 0.85 * s.echelle;
  const f = ficheExterieur(s.type);
  return (f?.mode === 'pose' ? ((f as DefPose).rayonPied ?? f.rayon * 0.6) : PIEDS[s.sorte]) * s.echelle;
}
export function rayonCouronne(s: Pick<Sauvage, 'sorte' | 'type' | 'modele' | 'echelle'>): number {
  const f = ficheExterieur(s.type);
  return f?.mode === 'pose' ? f.rayon * s.echelle : rayonSauvage(s) * 1.5;
}
const PIED_MAX = 3;

/** Sauvages dont le pied peut toucher une boîte (monde). */
export function sauvagesPres(etat: EtatJeu, b: { x0: number; y0: number; x1: number; y1: number }, marge = PIED_MAX): Sauvage[] {
  if (!etat.carte || etat.carte.sousTerre) return [];
  const res: Sauvage[] = [];
  const bloc = (v: number): number => Math.floor(v / COTE_BLOC_SAUVAGES);
  for (let by = bloc(b.y0 - marge); by <= bloc(b.y1 + marge); by++) {
    for (let bx = bloc(b.x0 - marge); bx <= bloc(b.x1 + marge); bx++) {
      for (const s of sauvagesBruts(etat, bx, by)) if (s.x > b.x0 - marge && s.x < b.x1 + marge && s.y > b.y0 - marge && s.y < b.y1 + marge) res.push(s);
    }
  }
  return res;
}

/** Végétation basse, rangée par le générateur avec les buissons, mais qui ne gêne pas. */
const HERBES: ReadonlySet<string> = new Set(['fougere', 'herbes_hautes', 'roseaux']);
/** Un vrai buisson : il gêne, et le joueur peut le débroussailler lui-même. */
export const estBuisson = (s: Pick<Sauvage, 'sorte' | 'type'>): boolean => s.sorte === 'buisson' && !HERBES.has(s.type);
/** Arbres, rochers et buissons empêchent de bâtir ; fougères et herbes disparaissent sous ce qu'on bâtit. */
export const gene = (s: Pick<Sauvage, 'sorte' | 'type'>): boolean => s.sorte !== 'buisson' || estBuisson(s);

const PLUS_TARD = 'au prochain chapitre.';
/** Pourquoi on ne peut pas toucher à ce sauvage. */
export const PHRASES_SAUVAGES: Record<Sauvage['sorte'], string> = {
  arbre: `Cet arbre ne peut être abattu que par un bûcheron : il arrivera ${PLUS_TARD}`,
  rocher: `Ce rocher ne peut être déplacé que par des carriers : ils arriveront ${PLUS_TARD}`,
  buisson: 'Un buisson gêne : débroussaille-le d’abord.',
};
export const zoneSauvage = (s: Sauvage): Vec[] => polygoneRegulier(s.x, s.y, rayonSauvage(s), 12);

// ───────────────────────────── Lieux et brouillard ─────────────────────────────

export const LIEU_PROTEGE = 'On ne bâtit pas sur un lieu à découvrir.';
export const zoneLieu = (l: Lieu): Vec[] => polygoneRegulier(l.x, l.y, l.rayon, 24);
export const lieuxDe = (etat: EtatJeu): readonly Lieu[] => carteDe(etat)?.lieux ?? [];

/** Ce point a-t-il été découvert ? Toujours vrai en Atelier. */
export const estDecouvert = (etat: EtatJeu, x: number, y: number): boolean =>
  !etat.carte || contientCase(etat.carte.decouvert, Math.floor(x / COTE_CELLULE_BROUILLARD), Math.floor(y / COTE_CELLULE_BROUILLARD));
/** Lieux que le joueur a découverts : les seuls à montrer. */
export const lieuxDecouverts = (etat: EtatJeu): Lieu[] => lieuxDe(etat).filter((l) => estDecouvert(etat, l.x, l.y));
/** Côté de la grille du brouillard, en cellules. */
export const coteBrouillard = (cote: number): number => Math.ceil(cote / COTE_CELLULE_BROUILLARD);
export const coteDe = (p: Pick<PartieCarte, 'taille'>): number => COTE_CARTE[p.taille];

/** Maisons dont la boîte est à moins de `marge` mètres d'une boîte. Sur une grande carte, on écarte ainsi presque tout. */
export function maisonsPres<T extends EtatJeu['maisons'][number]>(maisons: readonly T[], b: { x0: number; y0: number; x1: number; y1: number }, marge = 0): T[] {
  return maisons.filter((m) => {
    const c = boiteMaison(m);
    return c.x0 <= b.x1 + marge && c.x1 >= b.x0 - marge && c.y0 <= b.y1 + marge && c.y1 >= b.y0 - marge;
  });
}
