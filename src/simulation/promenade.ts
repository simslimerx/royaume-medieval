import { maisonFermee } from './louer-vendre';
import { recevoirCaravane } from './caravane';
import { accorderRoche } from './montagne';
import { type Climat, COTE_DEPART } from '../carte/contrat';
import { guesOuverts } from '../carte/gues';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, eauEn, estAMoi, estDecouvert, lieuSous } from '../modele';
import { boiteMasque } from '../modele/masque';
import { type ResultatDetaille, echec } from '../modele/resultat';
import type { Vec } from '../rendu/contrat';
import { type Facons, type Motif, PART, type ParTranches, type Trajet, avecPart, chercherParTranches, lieuClos, longueurChemin, toutDroit } from './chemin';
import type { Personne, Simulation } from './contrat';
import { HABILETES_DEPART, ID_JOUEUR, NOM_JOUEUR } from './donnees/depart';
import { ETAL, HALTE_ORDRE, HALTE_TOUCHER } from './donnees/vocations';
import { avancee, degager, marcher, nouvellePersonne, tenirPorte } from './gens';
import { aSaMonture, aSonCheval, chevalPret, cheminMonte, detacher, enSelle, oublierMonture, quitterCheval, suivreEnSelle } from './attelage';
import { ROUTE } from './donnees/besoins';
import { ATTELAGE } from './donnees/attelage';
import { enjamberDroit } from './enjamber';
import { allerAuLieu, changerDeLieu, lieuVise } from './niveaux-marche';
import { solDe } from './niveaux-grille';
import { gueEn, type Grille, auSecSelonCarte, autourDeLaChose, caseVisible, coince, coutCase, coutEn, encombree, grilleDe, liensDe, lireLeSol, peutEtreRelie, placeLibre, pointCase } from './grille';
import { type Monde, fermer, grille, ouvrir, saisonLe, vue, mettre } from './monde';
import { vieillirPistes } from './pistes';
import { auPresDe, devantLEtal } from './ordres';
import { portes } from './portes';
import { degagerLesTas } from './tas';
import { Traversee } from './traversee';
import { VIVRES_DABORD, butDuVoyage, sansCheval, sansVoyage, vivresAuDepart, voyageDuJoueur } from './voyage';

/**
 * Le premier morceau du chapitre 3 : « ton personnage sur la carte ». Il se tient sur ses terres et va où l'on touche. Rien d'autre ne
 * tourne : ni faim, ni sommeil, ni travail (`Simulation.seulement`). Le reste de la simulation se branche ensuite par `commencer`.
 */

/** Jusqu'où (m) on cherche un endroit où s'arrêter, quand celui que l'on touche est hors d'atteinte. */
const RAYON_PROCHE = 150;
/** Endroits de repli essayés au plus. */
const ESSAIS = 3;
/** En dessous de cet écart (m) avec l'endroit touché, on y est : rien à dire. */
const ECART_MUET = 1.6;
/** Terrain lu d'avance autour de lui (m). */
const AUTOUR = 96;
/** En reculant sur son chemin pour trouver où se tenir, on regarde tous les tant de mètres. */
const PAS_ARRIERE = 0.1;
/** Portée d'arrivée (m). */
const PORTEE = 0.75;
/** Nouveaux trajets permis pour une même promenade, si l'on ne cesse de bâtir en travers. */
const DETOURS = 20;
/** On parle d'un détour à partir de tant de fois la ligne droite. */
const DETOUR_DIT = 1.15;

export const RAISONS_PROMENADE: Readonly<Record<Motif | 'enjambe' | 'pause' | 'bloque' | 'deja' | AvisGlace, string>> = {
  eau: 'L’eau ou la montagne barre le passage : il s’arrête au plus près. Il faudrait un pont.',
  gue: 'L’eau est trop froide pour passer à gué : il s’arrête au plus près. Il faudrait un pont, ou que la rivière gèle.',
  murs: 'Cet endroit est enfermé : il s’arrête au plus près. Perce une porte.',
  barree: 'La porte est barrée : il s’arrête au plus près.',
  cloture: 'Cet endroit est enfermé : il s’arrête au plus près. Pose un portail dans la clôture.',
  enferme: 'Il est enfermé : ouvre-lui un passage, une porte ou un portail dans ce qui l’entoure.',
  place: 'On ne peut pas se tenir là : il s’arrête au plus près.',
  loin: 'C’est trop loin pour y aller d’une traite : il s’en approche. Touche encore pour continuer.',
  brume: 'Tu ne connais pas encore cet endroit : il va au bord de la brume. Touche encore pour continuer.',
  enjambe: 'Il n’y a pas d’autre chemin : il enjambe la clôture. Un portail serait plus commode.',
  glaceTot: 'La glace ne porte pas encore : il fait le tour.',
  glaceTard: 'La glace cède : il fait le tour.',
  glaceTotArret: 'La glace ne porte pas encore : il s’arrête au bord.',
  glaceTardArret: 'La glace cède : il s’arrête au bord.',
  pause: 'Le temps est arrêté : il partira quand tu le relanceras.',
  deja: 'On ne peut pas aller plus près : il reste où il est.',
  bloque: 'Il ne trouve plus de chemin : il s’arrête ici.',
};

interface Plan {
  points: Vec[];
  /** À dire au joueur. */
  dire?: Motif | 'enjambe' | 'deja' | AvisGlace | undefined;
  enjambe?: true;
}

/** Cases autour d'un point, de la plus proche à la plus éloignée. */
function* autour(p: Vec, rayon: number): Generator<readonly [number, number]> {
  const [cx, cy] = [Math.floor(p.x), Math.floor(p.y)];
  // Par anneaux carrés d'un mètre, triés dans l'anneau ; les coins attendent leur tour.
  let attente: { x: number; y: number; d: number }[] = [];
  for (let r = 0; r <= rayon; r++) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x += y === cy - r || y === cy + r ? 1 : Math.max(1, 2 * r)) attente.push({ x, y, d: Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) });
    attente.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
    const n = attente.findIndex((c) => c.d > r + 0.5);
    for (const c of n < 0 ? attente : attente.slice(0, n)) yield [c.x, c.y];
    attente = n < 0 ? [] : attente.slice(n);
  }
}

/** Le chemin vers un endroit ; à défaut, vers le plus proche où l'on puisse aller. */
export function* planifier(etat: EtatJeu, g: Grille, depart: Vec, but: Vec, passe: Parameters<typeof chercherParTranches>[3], climat: Pick<Climat, 'saison' | 'gel' | 'neige'>): ParTranches<Plan> {
  // La grille ne se refait pas quand la brume se lève : ce qu'on connaît se lit dans l'état.
  const { cote } = g;
  // D'où il part, du bon côté du mur qu'il touche peut-être ; arrêté au milieu d'un gué, de l'une de ses rives.
  const gue = gueEn(g, depart);
  const debout = (gue && (caseVisible(g, gue.a, 1) ?? caseVisible(g, gue.b, 1))) ?? caseVisible(g, depart, 1) ?? caseVisible(g, depart, 3) ?? { x: Math.floor(depart.x), y: Math.floor(depart.y) };
  const gues = guesOuverts(climat);
  const chercher = (vers: Vec, portee: number, facons: Facons): ParTranches<Trajet> => chercherParTranches(g, depart, { x: vers.x, y: vers.y, portee }, passe, climat.neige, { ...facons, loin: true });
  let motif: Motif = 'brume';
  if (!estDecouvert(etat, but.x, but.y)) but = auBordDeLaBrume(etat, depart, but);
  else {
    // Un puits, un banc, un meuble, un tronc : on va juste à côté, du côté d'où l'on vient.
    const cases = autourDeLaChose(g, but);
    if (cases.length) {
      const vers = { x: but.x, y: but.y, portee: Math.max(...cases.map((k) => Math.hypot((k % cote) + 0.5 - but.x, Math.floor(k / cote) + 0.5 - but.y))), cases };
      const a = yield* chercherParTranches(g, depart, vers, passe, climat.neige, { gues, loin: true });
      if (a.points) return { points: auLarge(g, depart, a.points) };
    }
    const r = yield* chercher(but, PORTEE, { gues });
    if (r.points) return { points: jusquAuBout(g, depart, r.points, but) };
    motif = r.motif ?? 'murs';
    if (motif !== 'eau' && motif !== 'gue' && motif !== 'place' && motif !== 'loin' && motif !== 'barree') {
      const e = yield* chercher(but, PORTEE, { gues, enjambe: true });
      if (e.points) return { points: enjamberDroit(g, depart, jusquAuBout(g, depart, e.points, but)), dire: 'enjambe', enjambe: true };
    }
    if (motif === 'loin') return { points: auLarge(g, depart, r.proche ?? []), dire: 'loin' };
  }
  // Au plus près : la première case, en s'éloignant du but, que rien ne sépare de lui.
  const ici = debout.y * cote + debout.x;
  const mien = lieuClos(g, ici, passe!, { gues });
  const exclus = new Set<number>();
  let essais = 0;
  let clos = 0;
  for (const [x, y] of autour(but, RAYON_PROCHE)) {
    const k = y * cote + x;
    if (!auSecSelonCarte(g, x, y) || exclus.has(k) || (mien && !mien.has(k)) || !peutEtreRelie(g, ici, k, gues) || !estDecouvert(etat, x, y) || !coutCase(g, x, y)) continue;
    if (!mien && clos < 40) {
      const enclos = lieuClos(g, k, passe!, { gues });
      if (enclos && !enclos.has(ici)) {
        clos++;
        yield enclos.size;
        for (const q of enclos) exclus.add(q);
        continue;
      }
    }
    const r = yield* chercher(pointCase(g, x, y), 0.3, { gues });
    const muet = motif === 'place' && Math.hypot(x + 0.5 - but.x, y + 0.5 - but.y) < ECART_MUET;
    if (r.points) return { points: auLarge(g, depart, r.points), ...(!muet && { dire: motif }) };
    if (r.proche) return { points: auLarge(g, depart, r.proche), dire: 'loin' };
    if (++essais >= ESSAIS) break;
  }
  // Au large d'un lac ou de la mer, la rive est plus loin que cela : on la cherche de plus en plus large, puis de près.
  const rive = essais ? null : laRive(etat, g, but, (k) => (!mien || mien.has(k)) && !exclus.has(k) && peutEtreRelie(g, ici, k, gues), Math.hypot(but.x - depart.x, but.y - depart.y) - 1);
  if (rive) {
    yield RAYON_PROCHE;
    const r = yield* chercher(rive, 0.3, { gues });
    if (r.points || r.proche) return { points: auLarge(g, depart, r.points ?? r.proche!), dire: r.points ? motif : 'loin' };
  }
  return { points: [], dire: motif === 'enferme' || motif === 'brume' ? motif : 'deja' };
}
/** L'endroit sec le plus proche de `but`, entre `RAYON_PROCHE` et `max` mètres ; null : il est déjà au plus près. */
function laRive(etat: EtatJeu, g: Grille, but: Vec, permis: (k: number) => boolean, max: number): Vec | null {
  const bonne = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < g.cote && y < g.cote && auSecSelonCarte(g, x, y) && estDecouvert(etat, x, y) && !!coutCase(g, x, y) && permis(y * g.cote + x);
  for (let r = RAYON_PROCHE; r < max; r += MAILLE) {
    const n = Math.ceil((2 * Math.PI * r) / MAILLE);
    let mieux: { x: number; y: number; d: number } | null = null;
    for (let i = 0; i < n; i++) {
      const [cx, cy] = [Math.floor(but.x + Math.cos((i * 2 * Math.PI) / n) * r), Math.floor(but.y + Math.sin((i * 2 * Math.PI) / n) * r)];
      if (!bonne(cx, cy)) continue;
      for (let y = cy - MAILLE; y <= cy + MAILLE; y++) for (let x = cx - MAILLE; x <= cx + MAILLE; x++) {
        const d = Math.hypot(x + 0.5 - but.x, y + 0.5 - but.y);
        if (d < (mieux?.d ?? max) && bonne(x, y)) mieux = { x, y, d };
      }
    }
    if (mieux) return pointCase(g, mieux.x, mieux.y);
  }
  return null;
}
/** Pas de cette recherche (m). */
const MAILLE = 6;
/** Le dernier endroit connu en allant tout droit vers un endroit qui ne l'est pas. */
function auBordDeLaBrume(etat: EtatJeu, depart: Vec, but: Vec): Vec {
  const l = Math.hypot(but.x - depart.x, but.y - depart.y);
  let bord = depart;
  for (let s = 0; s < l; s += 2) {
    const p = { x: depart.x + ((but.x - depart.x) * s) / l, y: depart.y + ((but.y - depart.y) * s) / l };
    if (!estDecouvert(etat, p.x, p.y)) break;
    bord = p;
  }
  return bord;
}
/** Du dernier point de la grille à l'endroit exact que l'on a touché, s'il est libre. */
function jusquAuBout(g: Grille, depart: Vec, points: Vec[], but: Vec): Vec[] {
  const fin = points[points.length - 1] ?? depart;
  const la = coince(g, but) ? placeLibre(g, but) : but;
  if (la && Math.hypot(la.x - but.x, la.y - but.y) < ECART_MUET && toutDroit(g, fin, la)) return Math.hypot(fin.x - la.x, fin.y - la.y) > 0.05 ? [...points, { x: la.x, y: la.y }] : points;
  return auLarge(g, depart, points);
}
/**
 * On ne finit jamais sa marche collé à un mur ni à une chose, même quand on va seulement « au plus près » : on s'en écarte d'un pas s'il y a la
 * place, sinon on s'arrête en chemin, au dernier endroit où l'on tient debout. Vide : il est aussi bien là où il est.
 */
function auLarge(g: Grille, depart: Vec, points: Vec[]): Vec[] {
  const fin = points[points.length - 1];
  if (!fin || !coince(g, fin)) return points;
  const q = placeLibre(g, fin);
  if (q && toutDroit(g, fin, q)) return [...points, { x: q.x, y: q.y }];
  for (let i = points.length - 1; i >= 0; i--) {
    const [a, b] = [i ? points[i - 1]! : depart, points[i]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = l - PAS_ARRIERE; s > 0; s -= PAS_ARRIERE) {
      const p = { x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l };
      if (coutEn(g, p) && !coince(g, p)) return [...points.slice(0, i), p];
    }
    if (coutEn(g, a) && !coince(g, a)) return points.slice(0, i);
  }
  return points;
}

const joueurDe = (sim: Pick<Simulation, 'personnes'>): number => sim.personnes.findIndex((p) => p.id === ID_JOUEUR);

/** Où il se tient au début : au milieu de son premier terrain, sinon au milieu de ce qu'il possède ; dehors, et jamais enfermé. */
function premierePlace(etat: EtatJeu, g: Grille): Vec {
  const { depart } = g.carte;
  let milieu: Vec = { x: depart.x + COTE_DEPART / 2 + 0.5, y: depart.y + COTE_DEPART / 2 + 0.5 };
  if (!estAMoi(etat, milieu.x, milieu.y)) {
    const b = boiteMasque(etat.carte!.possede);
    if (b) milieu = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  }
  let secours: Vec | null = null;
  for (const aMoi of [true, false]) {
    let clos = 0;
    for (const [x, y] of autour(milieu, aMoi ? 400 : 100)) {
      if (!auSecSelonCarte(g, x, y) || (aMoi && !estAMoi(etat, x, y)) || !coutCase(g, x, y)) continue;
      const p = pointCase(g, x, y);
      if (encombree(g, p, p) || lieuSous(etat, p) !== 'dehors') continue;
      secours ??= p;
      if (!lieuClos(g, y * g.cote + x, () => true)) return p;
      if (++clos > 200) break;
    }
  }
  return secours ?? milieu;
}

/** Une simulation où l'on ne fait que se déplacer. */
const simulationVide = (joueur: Personne): Simulation => ({
  seulement: 'deplacements', pas: 0, personnes: [joueur], stocks: [], pieces: 0, taches: [], parcelles: [], fruitiers: [], marques: [], importances: {}, inaccessibles: {}, enleves: [], chantiers: [],
  outillage: { fortune: 0, usureFer: 0, usureFortune: 0, taille: 0 }, lettres: [], terrainOffert: 0, bilan: { depart: {}, recolte: {}, fabrique: {}, rendu: {}, mange: {}, brule: {}, utilise: {}, use: {}, perdu: {}, vendu: {}, achete: {} }, numero: 1,
});
/**
 * Fait entrer le personnage du joueur dans une partie sur la carte, neuve ou ancienne. Sans effet s'il y est déjà et debout au bon endroit : à appeler à chaque
 * ouverture d'un pays. Rien de ce qui est bâti ne change.
 */
export function placerJoueur(etat: EtatJeu, options: { nom?: string } = {}): ResultatDetaille {
  if (!carteDe(etat)) return echec('Dans l’Atelier, il n’y a pas de personnage.');
  if (etat.simulation && joueurDe(etat.simulation) >= 0) {
    // Un pays d'avant la caravane, sans maison couverte : elle l'attend à la réouverture, une seule fois.
    etat = recevoirCaravane(etat);
    if (!etat.simulation) return { ok: true, etat };
    // Une partie enregistrée alors qu'il était dans un mur ou sous un meuble : il s'en écarte.
    const m = ouvrir(etat);
    // Ses meubles dans la roche, que le modèle a écartés en relisant la partie.
    if (etat.simulation.montagne?.aRendre) accorderRoche(m);
    degagerLesTas(m, true);
    degager(m);
    const { simulation, meubles } = fermer(m);
    return { ok: true, etat: simulation === etat.simulation ? etat : { ...etat, meubles, simulation: simulation! } };
  }
  const ici = premierePlace(etat, grilleDe(etat));
  const joueur = nouvellePersonne({ id: ID_JOUEUR, nom: options.nom?.trim() || NOM_JOUEUR, statut: 'joueur', vocation: 'paysan', metiers: HABILETES_DEPART, x: ici.x, y: ici.y });
  return { ok: true, etat: { ...etat, simulation: etat.simulation ? { ...etat.simulation, personnes: [joueur, ...etat.simulation.personnes] } : simulationVide(joueur) } };
}
/** Calcule d'avance ce qui ne se calcule qu'une fois par pays (gués, régions, ponts, portes, sol d'alentour). À appeler derrière l'écran de chargement. */
export function preparerMarche(etat: EtatJeu): void {
  if (!carteDe(etat)) return;
  const g = grilleDe(etat);
  liensDe(g);
  peutEtreRelie(g, 0, 1, true);
  // Les vieux ponts et ce qui est déjà bâti, regardés de près : son premier long trajet ne les attend pas.
  new Traversee(g, false);
  // Le sol autour de lui et sur ses terres : un village meublé se lit lentement la première fois.
  const p = etat.simulation?.personnes.find((x) => x.id === ID_JOUEUR);
  const terres = boiteMasque(etat.carte!.possede);
  const zones = [...(p ? [{ x0: p.x - AUTOUR, y0: p.y - AUTOUR, x1: p.x + AUTOUR, y1: p.y + AUTOUR }] : []), ...(terres ? [terres] : [])];
  for (const z of zones) for (let y = Math.max(0, z.y0); y < Math.min(g.cote, z.y1 + 32); y += 32) for (let x = Math.max(0, z.x0); x < Math.min(g.cote, z.x1 + 32); x += 32) lireLeSol(g, Math.floor(x), Math.floor(y));
}

export type ResultatAller = ResultatDetaille & {
  /** Où il s'arrêtera. */
  arrivee?: Vec;
  /** Le chemin est long à trouver : il se met en route dans un instant, et `avisJoueur` dira s'il y a quelque chose à dire. */
  cherche?: true;
  /** Faux : il va au plus près de l'endroit touché, et `avis` dit pourquoi. */
  atteint?: boolean;
};
const AILLEURS = 'Il n’y a personne à envoyer.';
const passeDe = (m: Monde, p: Personne): Parameters<typeof chercherParTranches>[3] => {
  const etat = vue(m);
  return (porte) => portes().peutPasser(etat, p.id, porte, m.heure);
};
/** Le plan, s'il se trouve avec la part de travail permise après tant de minutes ; null : il faut encore chercher. */
function chercherPlan(m: Monde, p: Personne, but: Vec, minutes: number): Plan | null {
  const g = solDe(p) === undefined ? grille(m) : grilleDe(m.etat, m.labours, solDe(p));
  const cle = `aller,${p.id},${p.x},${p.y},${but.x},${but.y},${m.climat.neige},${guesOuverts(m.climat)}`;
  return avecPart(cle, [g, m.etat.carte!.decouvert], () => planifier(m.etat, g, p, but, passeDe(m, p), solDe(p) === undefined ? m.climat : { ...m.climat, neige: 0 }), PART.toucher + minutes * PART.minute);
}
type AvisGlace = 'glaceTot' | 'glaceTard' | 'glaceTotArret' | 'glaceTardArret';
/** La rivière paraît prise mais ne porte pas, et c'est elle qui l'empêche d'aller tout droit : on le dit, qu'il fasse le tour ou s'arrête. */
function direLaGlace(m: Monde, p: Vec, but: Vec, plan: Plan): AvisGlace | null {
  const g = grille(m);
  if (g.glace || guesOuverts(m.climat) || m.climat.gel <= 0 || (plan.dire && plan.dire !== 'eau' && plan.dire !== 'gue' && plan.dire !== 'place')) return null;
  const l = Math.hypot(but.x - p.x, but.y - p.y);
  let riviere = false;
  for (let s = 0; s <= l && !riviere; s += 0.5) {
    const q = { x: p.x + ((but.x - p.x) * s) / (l || 1), y: p.y + ((but.y - p.y) * s) / (l || 1) };
    riviere = !coutCase(g, Math.floor(q.x), Math.floor(q.y)) && eauEn(g.carte, q.x, q.y) === 'riviere';
  }
  if (!riviere) return null;
  const tot = saisonLe(m.jour + 0.25).gel > m.climat.gel;
  if (plan.dire) return tot ? 'glaceTotArret' : 'glaceTardArret';
  // Un pont juste à côté n'est pas un détour.
  return plan.points.length && longueurChemin(p, plan.points) > l * DETOUR_DIT ? (tot ? 'glaceTot' : 'glaceTard') : null;
}
/** `p` prend le chemin de `but`, ou continue de le chercher. */
function envoyer(m: Monde, p: Personne, but: Vec, reste: number, minutes = 0): { p: Personne; plan: Plan | null } {
  if (p.monture !== undefined) p = oublierMonture(m, p);
  if (p.mene && !aSonCheval(p)) p = detacher(m, p);
  const trouve = chercherPlan(m, p, but, minutes);
  const deja = p.activite.genre === 'se_deplacer' && !!p.activite.dit && p.activite.lieu?.x === but.x && p.activite.lieu.y === but.y;
  const glace = trouve && solDe(p) === undefined && direLaGlace(m, p, but, trouve);
  // Une seule fois par trajet, même s'il doit chercher un autre chemin en route.
  const plan = trouve && glace ? { ...trouve, dire: deja ? undefined : glace } : trouve;
  const dit = deja || !!glace;
  // Pour un long trajet, il monte le cheval qui l'attend tout près ; en selle, il y va par où un cheval passe.
  const fin = plan?.points[plan.points.length - 1];
  let points = plan?.points ?? [];
  if (fin && m.sim.attelage && solDe(p) === undefined && !plan!.enjambe) {
    const vers = { x: fin.x, y: fin.y, portee: PORTEE };
    const monte = p.mene ? cheminMonte(m, p, vers) : null;
    const a = p.mene ? null : longueurChemin(p, points) >= ATTELAGE.trajet ? enSelle(m, p, vers) : null;
    if (monte) [p, points] = [suivreEnSelle(p, monte), monte.points];
    else if (p.mene) p = detacher(m, p);
    else if (a) [p, points] = [a, a.chemin as Vec[]];
  }
  const { enjambe: _enjambe, refus: _refus, file: _file, cherche: _cherche, ...libre } = p;
  const part = !plan || plan.points.length > 0;
  return {
    plan,
    p: {
      ...libre, chemin: points, ...(!plan && { cherche: minutes }), ...(plan?.enjambe && { enjambe: true as const }),
      activite: part ? { genre: 'se_deplacer', etape: 'aller', lieu: { x: but.x, y: but.y, portee: PORTEE }, reste, ...(dit && { dit: true as const }), ...allerAuLieu(solDe(p)) } : { genre: 'oisif', etape: 'faire' },
    },
  };
}

const atteint = ({ dire }: Plan): boolean => dire === undefined || dire === 'enjambe' || dire === 'glaceTot' || dire === 'glaceTard';
/** Avant une longue route, il passe à la réserve d'à côté ; le cheval qui aurait servi l'attend. Null : rien à prendre, ou pas si loin. `plan` null : le chemin, long à trouver, se cherchera au départ. */
function passerPrendreDesVivres(m: Monde, p: Personne, but: Vec): { p: Personne; plan: Plan | null } | null {
  const s = vivresAuDepart(m, p, but);
  if (!s) return null;
  const plan = chercherPlan(m, p, but, 0);
  const fin = plan?.points.at(-1);
  // Il n'ira pas si loin.
  if (plan && !(fin && Math.hypot(fin.x - p.x, fin.y - p.y) >= ROUTE.long)) return null;
  if (p.monture !== undefined) p = oublierMonture(m, p);
  if (p.mene && !aSonCheval(p)) p = detacher(m, p);
  const cheval = p.mene?.bete ?? (p.statut === 'joueur' && m.sim.attelage?.seul !== false ? chevalPret(m, p, but)?.id : undefined);
  const { enjambe: _enjambe, refus: _refus, file: _file, cherche: _cherche, entame: _entame, ...libre } = p;
  return { plan, p: { ...libre, chemin: [], voyage: { ...but, depuis: m.sim.pas, vivres: true, ...(!plan && { neuf: true as const }) }, ...(cheval !== undefined && { cheval }), activite: { genre: 'manger', etape: 'aller', de: s.id } } };
}

/**
 * Le joueur touche un endroit : son personnage s'y rend. S'il ne peut pas l'atteindre, il va au plus près et `avis` le dit.
 * S'il travaillait, il s'interrompt, reste là une heure de jeu, puis reprend ses ordres. Il repart de là où on le voit, même au milieu d'un pas. À passer à `passerLeTemps` : ce n'est pas une action à annuler.
 * `etage` : l'étage de la mine que l'on montre (−1 à −5), ou le niveau d'une maison (`solDuNiveau`) ; il prend les échelles qu'il faut.
 */
export function allerA(etat: EtatJeu, point: Vec, etage?: number): ResultatAller {
  const carte = carteDe(etat);
  if (!etat.simulation || !carte) return echec(AILLEURS);
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.y < 0 || point.x >= carte.cote || point.y >= carte.cote) return echec('Cet endroit est hors du pays.');
  const chez = etage === undefined || etage >= -1 ? maisonFermee(etat, point) : null;
  if (chez) return echec(`Cette maison est aux ${chez} : on se promène chez eux, mais on n’entre pas.`);
  const m = ouvrir(etat);
  // On a pu bâtir sur lui depuis la dernière minute.
  degager(m);
  const i = joueurDe(m.sim);
  if (!m.sim.personnes[i]) return echec(AILLEURS);
  // Un autre but : celui d'avant s'oublie.
  const avant = sansVoyage(m.sim.personnes[i]);
  const vise = etage !== undefined && (etage > 0 || (etage < -1 && etat.simulation.montagne?.filons)) ? etage : undefined;
  if (vise !== solDe(avant) || avant.echelle || avant.escalier) {
    // D'abord les échelles : le chemin se cherche en route, étage par étage.
    const { enjambe: _enjambe, refus: _refus, file: _file, cherche: _cherche, ...libre } = sousLesYeux(etat, m, avant);
    mettre(m.sim.personnes, i, { ...libre, chemin: [], activite: { genre: 'se_deplacer', etape: 'aller', lieu: { x: point.x, y: point.y, portee: PORTEE }, reste: DETOURS, ...allerAuLieu(vise) } });
    return { ok: true, etat: { ...etat, simulation: fermer(m).simulation! }, cherche: true, ...(etat.horloge.vitesse === 0 && { avis: RAISONS_PROMENADE.pause }) };
  }
  const but = { x: point.x, y: point.y };
  const ici = sousLesYeux(etat, m, avant);
  const dAbord = passerPrendreDesVivres(m, ici, but);
  if (dAbord) {
    mettre(m.sim.personnes, i, dAbord.p);
    const { plan } = dAbord;
    const avis = etat.horloge.vitesse === 0 ? RAISONS_PROMENADE.pause : plan?.dire ? RAISONS_PROMENADE[plan.dire] : VIVRES_DABORD;
    return { ok: true, etat: { ...etat, simulation: fermer(m).simulation! }, avis, ...(plan ? { arrivee: plan.points.at(-1)!, atteint: atteint(plan) } : { cherche: true as const }) };
  }
  const { p, plan } = envoyer(m, ici, but, DETOURS);
  mettre(m.sim.personnes, i, p);
  if (!plan) return { ok: true, etat: { ...etat, simulation: fermer(m).simulation! }, cherche: true, ...(etat.horloge.vitesse === 0 && { avis: RAISONS_PROMENADE.pause }) };
  const arrivee = plan.points[plan.points.length - 1] ?? { x: p.x, y: p.y };
  const dire = plan.dire ?? (plan.points.length && etat.horloge.vitesse === 0 ? 'pause' : null);
  return { ok: true, etat: { ...etat, simulation: fermer(m).simulation! }, arrivee, atteint: atteint(plan), ...(dire && { avis: RAISONS_PROMENADE[dire], zone: [arrivee] }) };
}
/** Le besoin qui l'avait arrêté est passé : il repart vers l'endroit où le joueur l'envoyait. Ce qui l'attend au bout, il l'a déjà dit en partant ; la glace, une fois par trajet. */
export function repartir(m: Monde, q: Personne): Personne {
  const v = q.voyage!;
  const p = sansVoyage(q);
  const activite: Personne['activite'] = { genre: 'se_deplacer', etape: 'aller', lieu: { x: v.x, y: v.y, portee: PORTEE }, reste: DETOURS, ...(v.dit && { dit: true as const }), ...allerAuLieu(v.etage) };
  if (v.etage !== solDe(p) || p.echelle || p.escalier) return { ...p, chemin: [], activite };
  // Arrêté avant la réserve : il y passe encore, si elle a toujours de quoi.
  const dAbord = v.vivres ? passerPrendreDesVivres(m, p, { x: v.x, y: v.y }) : null;
  if (dAbord) return v.neuf ? { ...dAbord.p, voyage: { ...dAbord.p.voyage!, neuf: true } } : dAbord.p;
  const r = envoyer(m, { ...p, activite }, { x: v.x, y: v.y }, DETOURS);
  return r.plan?.dire && (v.neuf || !r.plan.points.length || r.plan.dire.startsWith('glace')) ? { ...r.p, refus: { phrase: RAISONS_PROMENADE[r.plan.dire], pas: m.sim.pas } } : r.p;
}
/** S'il se promène, il s'arrête là où on le voit, et l'endroit où il allait s'oublie, même si un besoin l'a arrêté ; s'il avait des ordres, il les reprend. Pour arrêter un travail : `annulerTache`. */
export function arreterJoueur(etat: EtatJeu): ResultatDetaille {
  if (!etat.simulation || !etat.carte) return echec(AILLEURS);
  const m = ouvrir(etat);
  const i = joueurDe(m.sim);
  const p = m.sim.personnes[i];
  if (!p) return echec(AILLEURS);
  if (!butDuVoyage(p)) return { ok: true, etat };
  // Il n'allait à la réserve que pour ce voyage.
  mettre(m.sim.personnes, i, sansCheval(p.voyage?.vivres && p.activite.genre === 'manger' ? sansBut(sansVoyage(sousLesYeux(etat, m, p))) : lacherVoyage(etat, m, p)));
  return { ok: true, etat: { ...etat, simulation: fermer(m).simulation! } };
}
/** Le joueur a fini de traiter ou de lire : son personnage n'attend plus là, il reprend ce qu'il faisait. */
export function finirLaHalte(etat: EtatJeu): EtatJeu {
  const s = etat.simulation;
  const p = s?.personnes.find((q) => q.id === ID_JOUEUR);
  if (!s || !p?.activite.halte || (p.activite.reste ?? 0) <= HALTE_TOUCHER) return etat;
  return { ...etat, simulation: { ...s, personnes: s.personnes.map((q) => (q === p ? { ...p, activite: { ...p.activite, reste: HALTE_TOUCHER } } : q)) } };
}
/** Commerce fermé, la longue halte de l'étal n'a plus de raison (page refermée, partie rouverte, autre chose touchée en chemin) : il reprend ce qu'il faisait. L'heure passée auprès de quelqu'un n'est pas touchée. */
export function quitterLEtal(etat: EtatJeu): EtatJeu {
  const { personnes = [] } = etat.simulation ?? {};
  const { halte, reste = 0 } = personnes.find((q) => q.id === ID_JOUEUR)?.activite ?? {};
  const marchand = personnes.find((q) => q.etal?.etape === 'tenir');
  return halte && reste > HALTE_ORDRE && marchand && devantLEtal(ouvrir(etat), marchand) ? finirLaHalte(etat) : etat;
}
/** Ce que l'on ne lui fait pas quitter pour traiter : un besoin, l'endroit où on l'envoie, un feu à éteindre. */
const QUITTABLES: ReadonlySet<string> = new Set(['oisif', 'travailler', 'porter', 'vaquer', 'conduire']);
/** La page Commerce s'ouvre et il est déjà devant l'étal, sans y avoir été envoyé : il s'y arrête comme s'il venait d'arriver. Ses ordres l'attendent. */
export function sArreterALEtal(etat: EtatJeu): EtatJeu {
  const s = etat.simulation;
  const avant = s?.personnes.find((q) => q.id === ID_JOUEUR);
  const marchand = s?.personnes.find((q) => q.etal?.etape === 'tenir');
  if (!s || !avant || !marchand || avant.activite.halte || avant.voyage || !QUITTABLES.has(avant.activite.genre) || avant.activite.cle?.startsWith('b:') || !devantLEtal(ouvrir(etat), marchand)) return etat;
  const p = sansBut(sousLesYeux(etat, ouvrir(etat), avant));
  return { ...etat, simulation: { ...s, personnes: s.personnes.map((q) => (q === avant ? { ...p, activite: { ...p.activite, reste: ETAL.halte, halte: true } } : q)) } };
}
/** La page du marchand est ouverte : tant qu'on la lit, son personnage reste devant l'étal. */
export function prolongerLaHalte(etat: EtatJeu): EtatJeu {
  const s = etat.simulation;
  const p = s?.personnes.find((q) => q.id === ID_JOUEUR);
  const marchand = s?.personnes.find((q) => q.etal?.etape === 'tenir');
  const { halte, reste = 0 } = p?.activite ?? {};
  if (!s || !p || !marchand || !halte || reste > ETAL.halte - 0.5 || !devantLEtal(ouvrir(etat), marchand)) return etat;
  return { ...etat, simulation: { ...s, personnes: s.personnes.map((q) => (q === p ? { ...p, activite: { ...p.activite, reste: ETAL.halte } } : q)) } };
}
/** Il oublie où le joueur l'envoyait. S'il marchait, il s'arrête là où on le voit ; s'il mange ou dort, il finit. */
export const lacherVoyage = (etat: EtatJeu, m: Monde, p: Personne): Personne =>
  p.activite.genre === 'se_deplacer' && p.activite.ordre === undefined ? sansBut(sousLesYeux(etat, m, p)) : sansVoyage(p);
/** Sa personne déplacée là où elle est dessinée, entre deux minutes. */
export function sousLesYeux(etat: EtatJeu, m: Monde, p: Personne): Personne {
  const minute = etat.horloge.heure * 60;
  const part = Math.min(1, Math.max(0, minute - Math.floor(minute + 1e-6)));
  const v = avancee(etat, m, p);
  return { ...p, x: v.ou.x, y: v.ou.y, metres: ((p.metres ?? 0) + v.metres) % 1000, entame: part };
}
/** Là où il va, tant qu'il marche : pour une petite marque au sol. */
export function destination(etat: EtatJeu): Vec | null {
  const p = etat.simulation?.personnes[joueurDe(etat.simulation)];
  // En selle, ou vers sa monture, son chemin s'arrête avant le but.
  return p?.chemin.length ? ((p.monture !== undefined || p.mene) && p.activite.lieu ? { x: p.activite.lieu.x, y: p.activite.lieu.y } : p.chemin[p.chemin.length - 1]!) : null;
}
/** Ce qui l'a arrêté ou détourné en route, à dire une seule fois : `cle` change à chaque nouvel avis. */
export function avisJoueur(etat: EtatJeu): { cle: string; phrase: string; ou: Vec } | null {
  const p = etat.simulation?.personnes[joueurDe(etat.simulation)];
  // Il s'arrête pour la nuit, ou rentre manger : le joueur le voit quitter sa route, on lui dit pourquoi. Un repas ou une gorgée en chemin se taisent.
  const v = p?.voyage && voyageDuJoueur(etat);
  if (v && (v.rentre || p.activite.genre === 'dormir')) return { cle: `voyage:${p.voyage!.depuis}:${p.activite.genre}`, phrase: `En route : ${v.arret}.`, ou: { x: p.x, y: p.y } };
  return p?.refus ? { cle: `${p.refus.pas}`, phrase: p.refus.phrase, ou: { x: p.x, y: p.y } } : null;
}

/** Une minute, quand on ne fait que se déplacer. */
export function pasDePromenade(m: Monde): void {
  m.sim.pas++;
  m.sim.personnes.forEach((q, i) => {
    mettre(m.sim.personnes, i, tenirPorte(m, avancerPromenade(m, q)));
  });
  if (m.sim.pas % 60 === 0) vieillirPistes(m);
}
/** Une minute de promenade de quelqu'un que `allerA` a envoyé quelque part. */
export function avancerPromenade(m: Monde, q: Personne): Personne {
  let p = q;
  const { lieu, genre } = p.activite;
  if (p.chemin.length) p = marcher(m, p);
  else if (p.entame !== undefined) p = sansEntame(p);
  if (genre === 'se_deplacer' && lieu && !p.chemin.length) {
    const vise = lieuVise(p.activite);
    const e = changerDeLieu(m, p, { ...lieu, ...(vise !== undefined && { etage: vise }) });
    if (e?.ou === 'route') return e.p;
    if (e) return { ...sansBut(p), refus: { phrase: RAISONS_PROMENADE.bloque, pas: m.sim.pas } };
    if (p.monture !== undefined) return aSaMonture(m, p);
    if (aSonCheval(p) && q.chemin.length && Math.hypot(q.chemin.at(-1)!.x - p.x, q.chemin.at(-1)!.y - p.y) < 0.05) return quitterCheval(m, p);
    if (m.sim.attelage && !q.chemin.length && !p.mene && p.cherche === undefined && Math.hypot(lieu.x - p.x, lieu.y - p.y) < 1.6) return arrive(m, p);
    const fin = q.chemin[q.chemin.length - 1];
    if (fin && Math.hypot(fin.x - p.x, fin.y - p.y) < 0.05) p = arrive(m, p);
    else {
      // Il cherche encore, ou l'on a bâti en travers : il lui faut un autre chemin.
      const essais = (p.activite.reste ?? DETOURS) - (p.cherche === undefined ? 1 : 0);
      const r = essais > 0 ? envoyer(m, p, lieu, essais, p.cherche === undefined ? 0 : p.cherche + 1) : null;
      const dire = r ? r.plan?.dire : 'bloque';
      p = { ...(r?.p ?? sansBut(p)), ...(dire && { refus: { phrase: RAISONS_PROMENADE[dire], pas: m.sim.pas } }) };
    }
  }
  return p;
}
/** Il y est. Sans autre ordre dans la seconde, il reprend ce qu'il faisait ; auprès de quelqu'un, il reste le temps de parler. */
const arrive = (m: Monde, p: Personne): Personne => {
  const q = sansBut(p);
  return m.sim.seulement === 'deplacements' ? q : { ...q, activite: { ...q.activite, reste: q.id === ID_JOUEUR && auPresDe(m, q) ? HALTE_ORDRE : HALTE_TOUCHER, halte: true } };
};
export const sansEntame = ({ entame: _entame, ...p }: Personne): Personne => p;
const sansBut = (p: Personne): Personne => {
  const { enjambe: _enjambe, cherche: _cherche, ...reste } = p;
  return { ...reste, chemin: [], activite: { genre: 'oisif', etape: 'faire' } };
};
