import { ficheExterieur } from '../donnees/exterieur';
import { MURS, SOLS } from '../donnees/materiaux';
import { PART_POTEAUX, TAUX_DEMOLITION } from '../donnees/recettes';
import type { IdRessource } from '../donnees/ressources';
import { COTE_DALLE, type EtatJeu, type Masque } from '../jeu/contrat';
import { type PlanMaison, contoursMonde, facade, placerOuvertures, segmentsMur, versMonde } from '../modele';
import { modeleOuverture } from '../economie';
import { centreDeGravite } from '../modele/geometrie';
import { type Case, ajouterPlages, casesDes, contientCase, difference, masqueVide, morceaux, plagesDe, retirerPlages } from '../modele/masque';
import type { Vec } from '../rendu/contrat';
import type { BatiMaison, Bout, Chantier, Contenu, FormeRoche, SolBati } from './contrat';
import { type Lot, ajouter, nouveauChantier, oter, planDe, rendre, reperesDe, suspendre, tropTard } from './chantiers';
import { lieuClos } from './chemin';
import { ID_JOUEUR } from './donnees/depart';
import { OUVRAGES, SANS_METIER } from './donnees/chantiers';
import { ROCHE } from './donnees/montagne';
import { clore, ouvrirCase, posteRoche } from './montagne';
import { morceauxDuProjet, resteDeRoche } from './roche';
import { CLOTURES_BASSES } from './donnees/travaux';
import { caseLibre, caseVisible, coince, coutEn, grilleDe, peutEtreRelie } from './grille';
import { MINUTES_JOUR, type Monde, RIEN, changer, entrees, noter, publier, quantite, remplacer, retirer, ajouterA, mettre } from './monde';
import { poserASol } from './stocks';
import { JOURS_ANNEE } from '../carte/contrat';
import { jourDeCampagne } from './vigne';
import { type Morceau, SUFFIXE_MURS, type Voulu, entier, familleDe, manquants, memePlace, morceau, mursVoulus, ouvrageDe, partDe, plagesCouvertes, plagesNues, pontVoulu, traceVoulue, voulusDe } from './troncons';
import { etaitLa } from './pieces-otees';

/**
 * Bâtir au mètre : murs libres, clôtures et haies, portails, ponts, sols peints. Tant que `simulation.ouvrages` est absent, tout cela est
 * immédiat et gratuit, et rien ici ne tourne. Un chantier avance morceau par morceau : ce qui est fait sert aussitôt, le reste attend.
 */

export const estAuMetre = (c: Pick<Chantier, 'genre'>): boolean => c.genre === 'mur' || c.genre === 'trace' || c.genre === 'pont' || c.genre === 'sol';
/** Creuser la montagne se fait aussi morceau par morceau, mais le joueur l'ordonne : le plan n'en dit rien. */
const enRoche = (c: Pick<Chantier, 'genre'>): boolean => c.genre === 'roche';

// ───────────── Les sols, case par case ─────────────

const cleCase = (c: Case, l: number): number => c.y * l + c.x;
const ensembles = new WeakMap<Masque, ReadonlySet<number>>();
const enSet = (m: Masque): ReadonlySet<number> => {
  let s = ensembles.get(m);
  if (!s) ensembles.set(m, (s = new Set([...casesDes(m.lignes.entries())].map((c) => cleCase(c, m.largeur)))));
  return s;
};
const ordres = new WeakMap<Masque, Map<number, readonly number[]>>();
/** Les cases d'un seul tenant (coins compris), de proche en proche depuis `depart`. */
function depuis(m: Masque, depart: number): readonly number[] {
  let par = ordres.get(m);
  if (!par) ordres.set(m, (par = new Map()));
  let r = par.get(depart);
  if (r) return r;
  const la = enSet(m);
  const l = m.largeur;
  const vues = new Set(la.has(depart) ? [depart] : []);
  for (const k of vues) {
    const x = k % l;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) if (x + dx >= 0 && x + dx < l && la.has(k + dy * l + dx)) vues.add(k + dy * l + dx);
  }
  par.set(depart, (r = [...vues]));
  return r;
}
const coinSol = (id: string): { sol: string; x: number; y: number } => {
  const [, sol, x, y] = id.split('/') as [string, string, string, string];
  return { sol, x: Number(x), y: Number(y) };
};
const fait = (etat: EtatJeu, sol: string): Masque | undefined => etat.simulation?.ouvrages?.sols.find((s) => s.id === sol)?.cases;
function solsManquants(etat: EtatJeu, id: string): Morceau[] | null {
  const { sol, x, y } = coinSol(id);
  const voulu = etat.dallages?.find((d) => d.sol === sol)?.cases;
  if (!voulu || !contientCase(voulu, x, y) || !ouvrageDe(`sol/${sol}`)) return null;
  const la = fait(etat, sol);
  const reste = depuis(voulu, cleCase({ x, y }, voulu.largeur)).map((k): Case => ({ x: k % voulu.largeur, y: Math.floor(k / voulu.largeur) })).filter((c) => !la || !contientCase(la, c.x, c.y));
  const res: Morceau[] = [];
  for (let i = 0; i < reste.length; i += OUVRAGES.cases) {
    const cases = reste.slice(i, i + OUVRAGES.cases);
    const p = { x: (cases[0]!.x + 0.5) * COTE_DALLE, y: (cases[0]!.y + 0.5) * COTE_DALLE };
    res.push(morceau(`sol/${sol}`, p, p, cases.length * COTE_DALLE * COTE_DALLE, cases));
  }
  return res;
}

// ───────────── Ce qu'il reste à faire à un chantier ─────────────

const restes = new Map<string, { refs: readonly unknown[]; morceaux: readonly Morceau[] }>();
/** Les morceaux qui restent, dans l'ordre ; null si le plan n'en veut plus. Ce qui demande un métier vient en dernier. */
export function resteAFaire(etat: EtatJeu, c: Pick<Chantier, 'id' | 'genre' | 'x' | 'y'>): readonly Morceau[] | null {
  if (enRoche(c)) return resteDeRoche(etat, c.id);
  const o = etat.simulation?.ouvrages;
  if (!o) return null;
  const v = c.genre === 'sol' ? null : voulusDe(etat, c.genre, c.id);
  if (c.genre !== 'sol' && !v) return null;
  const refs = c.genre === 'sol' ? [etat.dallages, fait(etat, coinSol(c.id).sol)] : [v!.source, o.bouts, ...(c.genre === 'pont' ? [c.x, c.y] : [])];
  const connu = restes.get(c.id);
  if (connu && connu.refs.length === refs.length && connu.refs.every((r, i) => r === refs[i])) return connu.morceaux;
  const m = c.genre === 'sol' ? solsManquants(etat, c.id) : manquants(v!.voulus, o.bouts);
  if (!m) return null;
  if (c.genre === 'pont') {
    // Depuis la rive où l'on se tient : la structure d'abord, le tablier ensuite.
    const loin = (x: Morceau): number => Math.hypot((x.a.x + x.b.x) / 2 - c.x, (x.a.y + x.b.y) / 2 - c.y);
    m.sort((x, y) => (familleDe(x.cle) < familleDe(y.cle) ? -1 : familleDe(x.cle) > familleDe(y.cle) ? 1 : loin(x) - loin(y)));
  }
  const simples = m.filter((x) => x.niveau <= SANS_METIER.niveau);
  const tous = simples.length && simples.length < m.length ? [...simples, ...m.filter((x) => x.niveau > SANS_METIER.niveau)] : m;
  if (restes.size > 400) restes.clear();
  restes.set(c.id, { refs, morceaux: tous });
  return tous;
}
const assez = (la: Contenu, x: Morceau): boolean => entrees(x.materiaux).every(([r, q]) => quantite(la, r) >= q - 1e-6);
/** Celui auquel on travaille : le premier dont tout est là. */
export const morceauEnCours = (c: Pick<Chantier, 'apporte'>, l: readonly Morceau[]): Morceau | undefined => l.find((x) => assez(c.apporte, x)) ?? l[0];
/** Ce que demande tout le reste, ce que l'on peut en faire avec ce qui est là, et ce qu'il faut apporter maintenant. */
export function besoinAuMetre(etat: EtatJeu, c: Chantier): { heures: number; materiaux: Contenu; metier: Morceau['metier']; niveau: number; possibles: number; tranche: Contenu } | null {
  const l = resteAFaire(etat, c);
  const ici = l && morceauEnCours(c, l);
  if (!l || !ici) return null;
  let [heures, possibles, voulues] = [0, 0, 0];
  let materiaux: Contenu = {};
  let tranche: Contenu = {};
  let la = c.apporte;
  let bloque = false;
  for (const x of l) {
    const prochain = voulues < OUVRAGES.tranche;
    heures += x.heures;
    voulues += x.heures;
    for (const [r, q] of entrees(x.materiaux)) {
      materiaux = changer(materiaux, r, q);
      if (prochain) tranche = changer(tranche, r, q);
    }
    if (bloque) continue;
    if (assez(la, x)) {
      possibles += x.heures;
      for (const [r, q] of entrees(x.materiaux)) la = changer(la, r, -Math.min(q, quantite(la, r)));
    } else if (x.cle === ici.cle) bloque = true;
  }
  return { heures, materiaux, metier: ici.metier, niveau: ici.niveau, possibles, tranche };
}
/** Tout l'ouvrage, déjà bâti compris. */
export function totalAuMetre(etat: EtatJeu, c: Chantier): { heures: number; materiaux: Contenu; quantite: number; reste: number } {
  const l = resteAFaire(etat, c) ?? [];
  let [heures, n] = [0, 0];
  let materiaux: Contenu = {};
  const compter = (cle: string, q: number): void => {
    const o = ouvrageDe(cle);
    if (!o) return;
    heures += o.heures * q;
    if (!entier(cle) && familleDe(cle) !== 'tablier') n += q;
    for (const [r, x] of entrees(o.materiaux)) materiaux = changer(materiaux, r, x * q);
  };
  if (enRoche(c)) {
    const p = etat.simulation?.montagne?.projets.find((x) => x.id === c.id);
    for (const x of p ? morceauxDuProjet(etat, p) : []) {
      heures += x.heures;
      n++;
      for (const [r, q] of entrees(x.materiaux)) materiaux = changer(materiaux, r, q);
    }
  } else if (c.genre === 'sol') {
    const { sol, x, y } = coinSol(c.id);
    const m = etat.dallages?.find((d) => d.sol === sol)?.cases;
    if (m) compter(`sol/${sol}`, depuis(m, cleCase({ x, y }, m.largeur)).length * COTE_DALLE * COTE_DALLE);
  } else for (const v of voulusDe(etat, c.genre, c.id)?.voulus ?? []) compter(v.cle, entier(v.cle) ? 1 : Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y));
  return { heures, materiaux, quantite: n, reste: l.reduce((s, x) => s + (entier(x.cle) || familleDe(x.cle) === 'tablier' ? 0 : x.quantite), 0) };
}
/** Où se tenir : au bord du morceau en cours ; pour un pont, sur la rive. */
export function placeAuMetre(etat: EtatJeu, c: Chantier): { x: number; y: number; portee: number } {
  const l = resteAFaire(etat, c);
  const ici = l && morceauEnCours(c, l);
  if (!ici || c.genre === 'pont') return { x: c.x, y: c.y, portee: 1.5 };
  if (enRoche(c)) return { x: c.x, y: c.y, portee: 0.7 };
  // Le long d'un mur ou d'une clôture, on est à côté : là où sont les matériaux.
  return c.genre === 'sol' ? { x: ici.a.x, y: ici.a.y, portee: 1.3 } : { x: c.x, y: c.y, portee: 0.9 };
}
/** Où déposer les matériaux : une case libre, près de l'ouvrage. */
function depot(m: Monde, genre: Chantier['genre'], l: readonly Morceau[], id: string): Vec {
  const g = grilleDe(m.etat);
  const libre = (p: Vec): Vec => caseLibre(g, p, 12) ?? p;
  const { a, b } = l[0]!;
  const milieu = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (genre === 'roche') return posteRoche(m.etat, milieu);
  if (genre === 'sol') return libre(milieu);
  const joueur = m.sim.personnes.find((x) => x.id === ID_JOUEUR) ?? milieu;
  if (genre !== 'pont') {
    // Des deux côtés, celui d'où l'on peut aller partout, puis le plus près du joueur.
    const n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const cotes = [1, -1].map((s) => ({ x: milieu.x - ((b.y - a.y) / n) * 0.8 * s, y: milieu.y + ((b.x - a.x) / n) * 0.8 * s })).filter((q) => coutEn(g, q) > 0 && !coince(g, q, 0.25)).map((q) => {
      const c = caseVisible(g, q, 1);
      return { q, note: (c && !lieuClos(g, c.y * g.cote + c.x, () => true) ? 0 : 1e6) + Math.hypot(q.x - joueur.x, q.y - joueur.y) };
    });
    return cotes.length ? cotes.sort((x, y) => x.note - y.note)[0]!.q : libre(milieu);
  }
  const p = m.etat.ponts!.find((x) => x.id === id)!;
  const k = (q: Vec): number => Math.floor(q.y) * g.cote + Math.floor(q.x);
  const rives = [p.a, p.b].map(libre);
  const juger = (q: Vec): number => (peutEtreRelie(g, k(joueur), k(q), true) ? 0 : 1e6) + Math.hypot(q.x - joueur.x, q.y - joueur.y);
  return juger(rives[0]!) <= juger(rives[1]!) ? rives[0]! : rives[1]!;
}

// ───────────── Mettre au registre ─────────────

type Registre = NonNullable<EtatJeu['simulation']>['ouvrages'] & object;
function ecrire(m: Monde, o: Partial<Registre>): void {
  m.sim.ouvrages = { ...m.sim.ouvrages!, ...o };
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, ouvrages: m.sim.ouvrages } };
}
const colles = (p: Vec, q: Vec): boolean => Math.abs(p.x - q.x) < 0.02 && Math.abs(p.y - q.y) < 0.02;
/** Un seul trait pour deux bouts pareils qui se suivent tout droit. */
function souder(x: Bout, y: Bout): Bout | null {
  if (x.cle !== y.cle || entier(x.cle) || x.offert !== y.offert || x.enTrop !== y.enTrop || x.plante !== y.plante) return null;
  const [p, q, r] = colles(x.b, y.a) ? [x.a, x.b, y.b] : colles(x.a, y.b) ? [y.a, x.a, x.b] : colles(x.b, y.b) ? [x.a, x.b, y.a] : colles(x.a, y.a) ? [x.b, x.a, y.b] : [];
  if (!p || !q || !r) return null;
  const l = Math.hypot(r.x - p.x, r.y - p.y);
  const droit = l > 0 && Math.abs((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) / l < 1e-6 && (q.x - p.x) * (r.x - q.x) + (q.y - p.y) * (r.y - q.y) > 0;
  return droit ? { ...x, a: p, b: r } : null;
}
/** Ajoute un bout, soudé à son voisin s'il le prolonge. */
function joindre(bouts: readonly Bout[], b: Bout): Bout[] {
  for (let i = bouts.length - 1; i >= 0; i--) {
    const s = souder(bouts[i]!, b);
    if (s) return joindre(bouts.filter((_, j) => j !== i), s);
  }
  return [...bouts, b];
}
const quantiteDuBout = (b: Bout): number => (entier(b.cle) ? 1 : Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y));
const VIVANTS: ReadonlySet<string> = new Set(['haie', 'rang_vigne', 'bordure_fleurs']);
/** Ce qu'on démolit rend la moitié, sauf ce qui fut gratuit et ce qui était planté. */
function rendreBout(m: Monde, b: Bout): void {
  const o = ouvrageDe(b.cle);
  if (!o || b.offert || VIVANTS.has(b.cle.slice(6))) return;
  rendreFois(m, o.materiaux, quantiteDuBout(b), { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 });
}
function rendreFois(m: Monde, materiaux: Contenu, n: number, p: Vec): void {
  const la = caseLibre(grilleDe(m.etat), p, 12) ?? p;
  rendre(m, Object.fromEntries(entrees(materiaux).map(([r, q]) => [r, q * n])), TAUX_DEMOLITION, la.x, la.y);
}
/** Coupe des bouts là où passent ces traits : ce qui reste, et ce qui est ôté. */
function couper(bouts: readonly Bout[], vise: (b: Bout) => boolean, par: readonly { a: Vec; b: Vec }[]): { garde: Bout[]; ote: Bout[] } {
  const garde: Bout[] = [];
  const ote: Bout[] = [];
  for (const b of bouts) {
    if (!vise(b)) garde.push(b);
    else if (entier(b.cle)) (par.some((v) => memePlace(v, b)) ? ote : garde).push(b);
    else {
      const plages = plagesCouvertes(b, par);
      if (!plages.length) { garde.push(b); continue; }
      ote.push(...plages.map((p) => partDe(b, p)));
      garde.push(...plagesNues(b, par).map((p) => partDe(b, p)));
    }
  }
  return { garde, ote };
}

/** Met un sol à la place d'un autre sur ces cases, et rend ce que valait l'ancien. */
function poserCases(m: Monde, sol: string, cases: readonly Case[], offert: boolean): void {
  const dims = m.etat.dallages!.find((d) => d.sol === sol)!.cases;
  const plages = plagesDe(cases, dims.largeur, dims.hauteur);
  const sols: SolBati[] = [];
  for (const s of m.sim.ouvrages!.sols) {
    if (s.id === sol) continue;
    const dessous = cases.filter((c) => contientCase(s.cases, c.x, c.y));
    if (dessous.length) {
      const payees = dessous.filter((c) => !s.offerts || !contientCase(s.offerts, c.x, c.y)).length;
      if (payees) rendreFois(m, ouvrageDe(`sol/${s.id}`)?.materiaux ?? {}, payees * COTE_DALLE * COTE_DALLE, centre(dessous));
      const reste = sansCases(s, plages);
      if (reste) sols.push(reste);
    } else sols.push(s);
  }
  const la = m.sim.ouvrages!.sols.find((s) => s.id === sol) ?? { id: sol, cases: masqueVide(dims.largeur, dims.hauteur) };
  sols.push({ ...la, cases: ajouterPlages(la.cases, plages), ...(offert && { offerts: ajouterPlages(la.offerts ?? masqueVide(dims.largeur, dims.hauteur), plages) }) });
  ecrire(m, { sols: sols.sort((a, b) => (a.id < b.id ? -1 : 1)) });
}
const centre = (cases: readonly Case[]): Vec => {
  const c = cases[Math.floor(cases.length / 2)]!;
  return { x: (c.x + 0.5) * COTE_DALLE, y: (c.y + 0.5) * COTE_DALLE };
};
const vide = (m: Masque): boolean => m.lignes.every((l) => !l.length);
function sansCases(s: SolBati, plages: ReadonlyMap<number, readonly number[]>): SolBati | null {
  const cases = retirerPlages(s.cases, plages);
  if (vide(cases)) return null;
  const { offerts: avant, ...reste } = s;
  const offerts = avant && retirerPlages(avant, plages);
  return { ...reste, cases, ...(offerts && !vide(offerts) && { offerts }) };
}

// ───────────── L'ouvrage avance ─────────────

/** Heures d'ouvrage. Rend vrai quand on ne peut plus continuer : tout est fait, ou il manque de quoi. */
export function ouvrerAuMetre(m: Monde, id: string, heures: number, habilete: number): boolean {
  let c = m.sim.chantiers.find((x) => x.id === id)!;
  let reste = heures;
  for (;;) {
    const l = resteAFaire(m.etat, c);
    const x = l && morceauEnCours(c, l);
    if (!l || !x || !assez(c.apporte, x)) return true;
    const pris = Math.min(reste, Math.max(0, x.heures - c.fait));
    c = { ...c, fait: c.fait + pris, soin: c.soin + pris * habilete, heures: c.heures + pris };
    reste -= pris;
    if (c.fait < x.heures - RIEN) {
      remplacer(m.sim.chantiers, c);
      return false;
    }
    let { apporte } = c;
    for (const [r, q] of entrees(x.materiaux)) {
      const n = Math.min(q, quantite(apporte, r));
      noter(m, 'utilise', r, n);
      apporte = changer(apporte, r, -n);
    }
    c = { ...c, apporte, fait: 0 };
    remplacer(m.sim.chantiers, c);
    if (enRoche(c)) ouvrirCase(m, x.cle.slice(6) as FormeRoche, x.cases![0]!, c);
    else achever(m, x);
    const suite = resteAFaire(m.etat, c);
    if (!suite?.length) {
      fermerChantier(m, c);
      if (enRoche(c)) clore(m, c.id);
      return true;
    }
    if (c.genre !== 'pont') {
      const p = depot(m, c.genre, [morceauEnCours(c, suite)!], c.id);
      if (p.x !== c.x || p.y !== c.y) remplacer(m.sim.chantiers, (c = { ...c, ...p }));
    }
    if (reste <= RIEN) return !assez(c.apporte, morceauEnCours(c, suite)!);
  }
}
function fermerChantier(m: Monde, c: Chantier): void {
  retirer(m.sim.chantiers, c.id);
  for (const [r, q] of entrees(c.apporte)) poserASol(m, r, q, c.x, c.y);
}
function achever(m: Monde, x: Morceau): void {
  const avant = regle !== null && regle.ouvrages === m.sim.ouvrages;
  if (x.cases) poserCases(m, x.cle.slice(4), x.cases, false);
  else {
    // Le nouveau prend la place de l'ancien : un mur de pierre là où il y avait un mur de bois.
    const famille = familleDe(x.cle);
    const { garde, ote } = couper(m.sim.ouvrages!.bouts, (b) => familleDe(b.cle) === famille && (b.cle !== x.cle || b.enTrop !== undefined), [x]);
    ecrire(m, { bouts: joindre(garde, { cle: x.cle, a: x.a, b: x.b, ...(x.cle === 'trace/haie' && { plante: m.sim.pas }), ...(x.cle === VIGNE && { plante: Math.round(m.sim.pas - jourDeCampagne(m.jour) * MINUTES_JOUR) }) }) });
    for (const b of ote) rendreBout(m, b);
    if (famille === 'mur' || famille === 'trace') sortir(m, x);
  }
  // Rien d'autre à revoir : c'est justement ce que le plan voulait.
  if (avant && regle) regle = { ...regle, ouvrages: m.sim.ouvrages };
}
/** Il vient de fermer un enclos sur lui-même, sans portail : il pose le dernier morceau de l'autre côté. */
function sortir(m: Monde, x: Morceau): void {
  const milieu = { x: (x.a.x + x.b.x) / 2, y: (x.a.y + x.b.y) / 2 };
  if (x.cle === 'trace/haie' || x.cle.startsWith('mur/poteaux') || (familleDe(x.cle) === 'trace' && CLOTURES_BASSES.has(x.cle.slice(6)))) return;
  const g = grilleDe(m.etat);
  const l = Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y) || 1;
  const n = { x: -(x.b.y - x.a.y) / l, y: (x.b.x - x.a.x) / l };
  const tour = (p: Vec): number | null => {
    const c = caseVisible(g, p, 1);
    return c && (lieuClos(g, c.y * g.cote + c.x, () => true)?.size ?? Infinity);
  };
  m.sim.personnes.forEach((p, i) => {
    if (Math.hypot(p.x - milieu.x, p.y - milieu.y) > 3) return;
    const ici = tour(p);
    if (ici === null || ici === Infinity) return;
    const cote = Math.sign((p.x - milieu.x) * n.x + (p.y - milieu.y) * n.y) || 1;
    for (const d of [0.8, 1.1, 1.5]) {
      const q = { x: milieu.x - n.x * cote * d, y: milieu.y - n.y * cote * d };
      if (!coutEn(g, q) || coince(g, q, 0.3)) continue;
      if ((tour(q) ?? 0) <= ici) return;
      mettre(m.sim.personnes, i, { ...p, x: q.x, y: q.y, chemin: [] });
      return;
    }
  });
}

// ───────────── Accorder le voulu et le fait ─────────────

let regle: { plan: readonly unknown[]; ouvrages: unknown; batis: unknown; chantiers: string } | null = null;
const planDuJeu = (e: EtatJeu): readonly unknown[] => [e.maisons, e.enceintes, e.traces, e.ponts, e.dallages];
const chantiersDe = (m: Monde): string => m.sim.chantiers.filter(estAuMetre).map((c) => c.id).join();
/** Un ouvrage au mètre attend-il d'être démoli, ou une haie de pousser ? À revoir toutes les heures. */
export const ouvragesEnSuspens = (m: Monde): boolean => !!m.sim.ouvrages && (m.sim.ouvrages.bouts.some((b) => b.enTrop !== undefined || (b.plante !== undefined && (b.cle !== VIGNE || aPousse(m, b)))) || m.sim.ouvrages.sols.some((s) => s.enTrop !== undefined) || m.sim.chantiers.some((c) => estAuMetre(c) && c.absent !== undefined));

/** Tout ce que le plan veut, par chantier. */
function tousLesVoulus(etat: EtatJeu): { id: string; genre: 'mur' | 'trace' | 'pont'; voulus: readonly Voulu[] }[] {
  return [
    ...[...etat.maisons, ...(etat.enceintes ?? [])].map((h) => ({ id: `${h.id}${SUFFIXE_MURS}`, genre: 'mur' as const, voulus: mursVoulus(h) })),
    ...etat.traces.map((t) => ({ id: t.id, genre: 'trace' as const, voulus: traceVoulue(t) })),
    ...(etat.ponts ?? []).map((p) => ({ id: p.id, genre: 'pont' as const, voulus: pontVoulu(p) })),
  ];
}
/** Tout ce qui est tracé est tenu pour bâti, gratuitement. */
export function toutEstBati(m: Monde): void {
  const bouts: Bout[] = [];
  for (const { voulus } of tousLesVoulus(m.etat)) for (const v of voulus) {
    const b: Bout = { cle: v.cle, a: v.a, b: v.b, offert: true };
    const s = bouts.length ? souder(bouts[bouts.length - 1]!, b) : null;
    if (s) bouts[bouts.length - 1] = s;
    else bouts.push(b);
  }
  const sols = [...(m.etat.dallages ?? [])].map((d): SolBati => ({ id: d.sol, cases: d.cases, offerts: d.cases })).sort((a, b) => (a.id < b.id ? -1 : 1));
  ecrire(m, { bouts, sols });
}

/** Ces tracés sont déjà debout. */
export function inscrireTraces(m: Monde, traces: EtatJeu['traces']): void {
  if (m.sim.ouvrages) ecrire(m, { bouts: traces.flatMap(traceVoulue).reduce<readonly Bout[]>((l, v) => joindre(l, { cle: v.cle, a: v.a, b: v.b }), m.sim.ouvrages.bouts) });
}
/** Compare le plan et ce qui est bâti au mètre. `demolir` : le temps passe, ce qui est de trop finit par s'en aller. */
export function accorderOuvrages(m: Monde, demolir: boolean): void {
  if (!m.sim.ouvrages) return;
  const plan = planDuJeu(m.etat);
  if (regle && regle.ouvrages === m.sim.ouvrages && regle.batis === m.sim.batis && regle.plan.every((x, i) => x === plan[i]) && regle.chantiers === chantiersDe(m) && !ouvragesEnSuspens(m)) return;
  convertirMurs(m);
  pousserHaies(m);
  const tous = tousLesVoulus(m.etat);
  const vus = new Set<string>();
  for (const { id, genre, voulus } of tous) {
    vus.add(id);
    const donnes = voulus.filter((v) => !ouvrageDe(v.cle) && !m.sim.ouvrages!.bouts.some((b) => b.cle === v.cle && (entier(v.cle) ? memePlace(b, v) : !plagesNues(v, [b]).length)));
    if (donnes.length) ecrire(m, { bouts: donnes.reduce<readonly Bout[]>((l, v) => joindre(l, { cle: v.cle, a: v.a, b: v.b, offert: true }), m.sim.ouvrages!.bouts) });
    situer(m, id, genre);
  }
  for (const id of accorderSols(m)) vus.add(id);
  if (demolir) {
    demolirBouts(m, tous.flatMap((x) => x.voulus));
    demolirSols(m);
  }
  if (demolir) for (const c of m.sim.chantiers.filter(estAuMetre)) suspendre(m, c, vus.has(c.id));
  regle = demolir ? { plan, ouvrages: m.sim.ouvrages, batis: m.sim.batis, chantiers: chantiersDe(m) } : null;
}
/** Ouvre, déplace ou ferme un chantier selon ce qui manque. */
function situer(m: Monde, id: string, genre: 'mur' | 'trace' | 'pont' | 'sol'): void {
  const c = m.sim.chantiers.find((x) => x.id === id);
  const l = resteAFaire(m.etat, c ?? { id, genre, x: 0, y: 0 });
  if (!l?.length) {
    if (c) fermerChantier(m, c);
    return;
  }
  if (!c) ajouterA(m.sim.chantiers, { ...nouveauChantier(id, genre, 'ouvrage', depot(m, genre, l, id)), type: l[0]!.cle });
  else if (genre !== 'pont') {
    // Il ne bouge que si l'ouvrage n'est plus là : le même calcul, refait plus tard, ne doit rien changer.
    const x = morceauEnCours(c, l)!;
    const p = Math.hypot((x.a.x + x.b.x) / 2 - c.x, (x.a.y + x.b.y) / 2 - c.y) < 2.5 && coutEn(grilleDe(m.etat), c) > 0 ? c : depot(m, genre, [x], id);
    if (p !== c) remplacer(m.sim.chantiers, { ...c, x: p.x, y: p.y });
  }
}
function demolirBouts(m: Monde, voulus: readonly Voulu[]): void {
  const parCle = new Map<string, Voulu[]>();
  for (const v of voulus) if (!parCle.get(v.cle)?.push(v)) parCle.set(v.cle, [v]);
  const manque = new Map<string, Morceau[]>();
  for (const x of manquants(voulus, m.sim.ouvrages!.bouts)) if (!manque.get(familleDe(x.cle))?.push(x)) manque.set(familleDe(x.cle), [x]);
  let bouts: Bout[] = [];
  const partis: Bout[] = [];
  let change = false;
  const garder = (b: Bout, enTrop: number | undefined): void => {
    if (b.enTrop === enTrop) return void bouts.push(b);
    change = true;
    const { enTrop: _enTrop, ...reste } = b;
    bouts = joindre(bouts, enTrop === undefined ? reste : { ...reste, enTrop });
  };
  for (const b of m.sim.ouvrages!.bouts) {
    const siens = parCle.get(b.cle) ?? [];
    const nues = entier(b.cle) ? (siens.some((v) => memePlace(v, b)) ? [] : [null]) : plagesNues(b, siens);
    if (!nues.length) { garder(b, undefined); continue; }
    const depuisQuand = b.enTrop ?? m.sim.pas;
    const morceaux = nues.map((p) => (p ? partDe(b, p) : b));
    // Un mur déjà condamné garde sa date ; ses parties encore voulues redeviennent des murs comme les autres.
    if (nues[0] && morceaux.length) for (const p of plagesCouvertes(b, siens)) { change = true; garder(partDe(b, p), undefined); }
    for (const x of morceaux) {
      const remplace = (manque.get(familleDe(b.cle)) ?? []).some((v) => (entier(b.cle) ? memePlace(v, x) : plagesCouvertes(x, [v]).length));
      if (!remplace && tropTard(m, depuisQuand)) { change = true; partis.push(x); } else garder(x, depuisQuand);
    }
  }
  if (!change) return;
  ecrire(m, { bouts });
  for (const b of partis) rendreBout(m, b);
}

/** Les chantiers de sol : un par sol d'un seul tenant, depuis une case qui ne bouge pas. Rend leurs identifiants. */
function accorderSols(m: Monde): string[] {
  const ids: string[] = [];
  for (const d of m.etat.dallages ?? []) {
    const n = d.cases.largeur;
    if (!ouvrageDe(`sol/${d.sol}`)) {
      const neuves = [...casesDes(difference(d.cases, fait(m.etat, d.sol) ?? masqueVide(n, d.cases.hauteur)))];
      if (neuves.length) poserCases(m, d.sol, neuves, true);
      continue;
    }
    const la = fait(m.etat, d.sol);
    const manque = new Set<number>();
    for (const c of casesDes(la ? difference(d.cases, la) : d.cases.lignes.entries())) manque.add(cleCase(c, n));
    const siens = m.sim.chantiers.filter((c) => c.genre === 'sol' && coinSol(c.id).sol === d.sol);
    const chefs = new Map<number, string>();
    const suivre = (id: string, depart: number): void => {
      for (const k of depuis(d.cases, depart)) chefs.set(k, id);
      ids.push(id);
    };
    for (const c of siens) {
      const { x, y } = coinSol(c.id);
      const k = y * n + x;
      if (!contientCase(d.cases, x, y)) continue; // sa case de départ a été gommée
      const chef = chefs.get(k);
      if (chef === undefined) suivre(c.id, k);
      else {
        // Deux chemins se sont rejoints : un seul chantier.
        leguer(m, c, chef);
      }
    }
    const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
    const loin = (k: number): number => (joueur ? Math.hypot(((k % n) + 0.5) * COTE_DALLE - joueur.x, (Math.floor(k / n) + 0.5) * COTE_DALLE - joueur.y) : k);
    for (const k of manque) {
      if (chefs.has(k)) continue;
      // Par un bout : celui qui est le plus près du joueur.
      const bout = depuis(d.cases, k).filter((q) => manque.has(q)).at(-1)!;
      const depart = loin(bout) < loin(k) ? bout : k;
      const id = `sol/${d.sol}/${depart % n}/${Math.floor(depart / n)}`;
      suivre(id, depart);
      const orphelin = siens.find((c) => m.sim.chantiers.some((q) => q.id === c.id) && !ids.includes(c.id) && depuis(d.cases, depart).some((q) => Math.abs((q % n) - coinSol(c.id).x) <= 8 && Math.abs(Math.floor(q / n) - coinSol(c.id).y) <= 8));
      situer(m, id, 'sol');
      if (orphelin) leguer(m, orphelin, id);
    }
    for (const c of siens) if (ids.includes(c.id)) situer(m, c.id, 'sol');
  }
  return ids;
}
/** Un chantier en absorbe un autre, avec ce qui y était apporté. */
function leguer(m: Monde, de: Chantier, a: string): void {
  retirer(m.sim.chantiers, de.id);
  const c = m.sim.chantiers.find((x) => x.id === a);
  if (!c) for (const [r, q] of entrees(de.apporte)) poserASol(m, r, q, de.x, de.y);
  else remplacer(m.sim.chantiers, { ...c, priorite: Math.max(c.priorite, de.priorite) as Chantier['priorite'], apporte: entrees(de.apporte).reduce<Contenu>((s, [r, q]) => changer(s, r as IdRessource, q), c.apporte) });
}
function demolirSols(m: Monde): void {
  const voulus = new Map((m.etat.dallages ?? []).map((d) => [d.sol, d.cases]));
  for (const s of [...m.sim.ouvrages!.sols]) {
    const v = voulus.get(s.id);
    // Le vieux sol reste tant que le nouveau n'est pas posé dessus.
    const trop = [...casesDes(v ? difference(s.cases, v) : s.cases.lignes.entries())].filter((c) => ![...voulus].some(([sol, x]) => sol !== s.id && contientCase(x, c.x, c.y)));
    if (!trop.length) {
      if (s.enTrop !== undefined) ecrire(m, { sols: m.sim.ouvrages!.sols.map(({ enTrop, ...x }) => (x.id === s.id || enTrop === undefined ? x : { ...x, enTrop })) });
      continue;
    }
    if (!tropTard(m, s.enTrop ?? m.sim.pas)) {
      if (s.enTrop === undefined) ecrire(m, { sols: m.sim.ouvrages!.sols.map((x) => (x.id === s.id ? { ...x, enTrop: m.sim.pas } : x)) });
      continue;
    }
    const plages = plagesDe(trop, s.cases.largeur, s.cases.hauteur);
    const payees = trop.filter((c) => !s.offerts || !contientCase(s.offerts, c.x, c.y));
    const { enTrop: _enTrop, ...sain } = s;
    const reste = sansCases(sain, plages);
    ecrire(m, { sols: m.sim.ouvrages!.sols.flatMap((x) => (x.id === s.id ? (reste ? [reste] : []) : [x])) });
    if (!payees.length) continue;
    for (const p of morceaux(ajouterPlages(masqueVide(s.cases.largeur, s.cases.hauteur), plagesDe(payees, s.cases.largeur, s.cases.hauteur)))) {
      const cases = [...casesDes(p.lignes.entries())];
      rendreFois(m, ouvrageDe(`sol/${s.id}`)?.materiaux ?? {}, cases.length * COTE_DALLE * COTE_DALLE, centre(cases));
    }
  }
}
const VIGNE = 'trace/rang_vigne';
/** Une haie a fini de pousser ; un bout de vigne a passé son premier hiver. */
const aPousse = (m: Monde, b: Bout): boolean => b.plante !== undefined && m.sim.pas - b.plante >= (b.cle === VIGNE ? JOURS_ANNEE : OUVRAGES.haie) * MINUTES_JOUR;
function pousserHaies(m: Monde): void {
  const { bouts } = m.sim.ouvrages!;
  if (!bouts.some((b) => aPousse(m, b))) return;
  ecrire(m, {
    bouts: bouts.reduce<Bout[]>((l, b) => {
      if (!aPousse(m, b)) return [...l, b];
      const { plante: _plante, ...grande } = b;
      return joindre(l, grande);
    }, []),
  });
}

// ───────────── Un mur libre qui devient une maison, et l'inverse ─────────────

/** Étapes d'un mur dans le registre d'une maison. */
const ETAPES_MUR = ['piquets', 'fondations', 'murs_bas', 'murs'] as const;
/** Fermer un enclos bâti donne des murs à la maison ; ouvrir une maison rend ses murs à l'enclos. Rien n'est payé deux fois, ni perdu. */
function convertirMurs(m: Monde): void {
  if (!m.sim.batis) return;
  for (const h of m.etat.enceintes ?? []) if (m.sim.batis.some((b) => b.id === h.id)) rouvrir(m, h);
  for (const h of m.etat.maisons) {
    if (m.sim.batis.some((b) => b.id === h.id)) rouvrir(m, h);
    refermer(m, h);
  }
}
const lotDe = (b: BatiMaison, h: PlanMaison): Lot => ({ b, h, pieces: new Set(b.pieces), postes: { ...b.postes }, offerts: { ...b.offerts } });
function ranger(m: Monde, l: Lot, neuf?: BatiMaison): void {
  const { offerts: _offerts, ...reste } = l.b ?? neuf!;
  const b: BatiMaison = { ...reste, postes: l.postes, ...(Object.keys(l.offerts).length && { offerts: l.offerts }) };
  m.sim.batis = [...m.sim.batis!.filter((x) => x.id !== b.id), ...(Object.keys(b.postes).length ? [b] : [])];
  publier(m);
}
/** Les murs de la maison qui ne bordent plus aucune salle : ils quittent son registre pour celui des murs libres. */
function rouvrir(m: Monde, h: PlanMaison): void {
  const b = m.sim.batis!.find((x) => x.id === h.id)!;
  const plan = h.pieces.length ? planDe(h) : new Map<string, { quantite: number }>();
  const l = lotDe(b, h);
  let { bouts } = m.sim.ouvrages!;
  let change = false;
  for (const x of manquants(mursVoulus(h), bouts)) {
    const [famille, genre, materiau] = x.cle.split('/') as [string, string, string];
    const cles = famille === 'mur' ? ETAPES_MUR.map((e) => `${e}/mur/${materiau}`) : [famille === 'porte' ? `portes/porte/${genre}` : `fenetres/fenetre/${genre}`];
    if (genre === 'muret' || !etaitLa(h, b, milieu(x))) continue;
    const derniere = cles[cles.length - 1]!;
    const part = genre === 'poteaux' && famille === 'mur' ? PART_POTEAUX : 1;
    const n = Math.min(x.quantite, ((l.postes[derniere] ?? 0) - (plan.get(derniere)?.quantite ?? 0)) / part);
    if (n < (entier(x.cle) ? 1 - 1e-6 : 0.01)) continue;
    let paye = 0;
    for (const cle of cles) paye = oter(l, cle, Math.min(l.postes[cle] ?? 0, n * part)) / part;
    change = true;
    const [p, q] = entier(x.cle) ? [paye > 0.5 ? 1 : 0, 1] : [paye, n];
    if (p > 0.01) bouts = joindre(bouts, { cle: x.cle, ...(entier(x.cle) ? { a: x.a, b: x.b } : partAB(x, 0, p)) });
    if (q - p > 0.01) bouts = joindre(bouts, { cle: x.cle, ...(entier(x.cle) ? { a: x.a, b: x.b } : partAB(x, p, q)), offert: true });
  }
  if (!change) return;
  ecrire(m, { bouts });
  ranger(m, l);
}
const milieu = (x: { a: Vec; b: Vec }): Vec => ({ x: (x.a.x + x.b.x) / 2, y: (x.a.y + x.b.y) / 2 });
const partAB = (x: { a: Vec; b: Vec }, p: number, q: number): { a: Vec; b: Vec } => {
  const { a, b } = partDe({ a: x.a, b: x.b }, [p, q]);
  return { a, b };
};
/** Les murs libres déjà bâtis qui bordent maintenant une salle : la maison les compte pour elle. */
function refermer(m: Monde, h: PlanMaison): void {
  let { bouts } = m.sim.ouvrages!;
  if (!bouts.some((b) => ['mur', 'porte', 'fenetre'].includes(familleDe(b.cle)))) return;
  const plan = planDe(h);
  const avant = m.sim.batis!.find((x) => x.id === h.id);
  const l: Lot = avant ? lotDe(avant, h) : { b: null, h, pieces: new Set(), postes: {}, offerts: {} };
  let change = false;
  const segments = segmentsMur(h);
  const monde = (p: Vec): Vec => versMonde(h, p);
  const prendre = (cles: readonly string[], cle: string, trait: { a: Vec; b: Vec }, part: number): void => {
    const { garde, ote } = couper(bouts, (b) => b.cle === cle, [trait]);
    let pris = false;
    for (const b of ote) {
      const derniere = cles[cles.length - 1]!;
      const n = Math.min(quantiteDuBout(b) * part, (plan.get(derniere)?.quantite ?? 0) - (l.postes[derniere] ?? 0));
      if (n < 0.01) { garde.push(b); continue; }
      pris = true;
      // Le mur entier passe à la maison : ce qu'elle a en trop servira à la pièce d'à côté, ou sera démoli et rendu, jamais oublié.
      for (const k of cles) {
        ajouter(l.postes, k, quantiteDuBout(b) * part);
        if (b.offert) ajouter(l.offerts, k, quantiteDuBout(b) * part);
      }
    }
    if (pris) [bouts, change] = [garde, true];
  };
  for (const s of segments) {
    if (s.type === 'libre') continue;
    const trait = { a: monde(s.a), b: monde(s.b) };
    const etapes = s.genre === 'poteaux' || facade(h, s) ? ETAPES_MUR.map((e) => `${e}/mur/${s.mur}`) : [`murs_bas/cloison/${s.mur}`, `murs/cloison/${s.mur}`];
    prendre(etapes, `mur/${s.genre ?? 'plein'}/${s.mur}`, trait, s.genre === 'poteaux' ? PART_POTEAUX : 1);
  }
  for (const o of placerOuvertures(h, segments)) {
    const c = monde(o.centre);
    const modele = modeleOuverture(o.ouverture);
    prendre([`${o.ouverture.type === 'porte' ? 'portes' : 'fenetres'}/${o.ouverture.type}/${modele}`], `${o.ouverture.type}/${modele}`, { a: c, b: c }, 1);
  }
  if (!change) return;
  ecrire(m, { bouts });
  ranger(m, l, avant ? undefined : { id: h.id, pieces: h.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(h)), reperes: reperesDe(h), postes: {} });
}

// ───────────── L'écran ─────────────

/** Un tronçon de mur, de clôture ou de pont, à dessiner selon son état. */
export interface Troncon {
  famille: 'mur' | 'porte' | 'fenetre' | 'trace' | 'portail' | 'pont' | 'tablier';
  /** Matériau, type de clôture ou modèle ; pour un mur, `forme` dit plein, muret ou poteaux. */
  type: string;
  forme?: string;
  a: Vec;
  b: Vec;
  /** Du début du tracé ou du pont, en mètres. Pour un mur : du début du mur `murId`. */
  de: number;
  murId?: string;
  /** `pousse` : haie plantée, encore basse (`part`, sa taille de 0 à 1). `en_cours` : `part` de ce mètre-là est faite. */
  etat: 'fait' | 'pousse' | 'en_cours' | 'a_faire';
  part: number;
}
/** Les tronçons d'une maison ou d'une enceinte (ses murs libres), d'une clôture ou d'un pont ; null quand tout est bâti : dessine-la comme d'habitude. */
export function troncons(etat: EtatJeu, id: string): Troncon[] | null {
  const sim = etat.simulation;
  if (!sim?.ouvrages) return null;
  const genre = etat.traces.some((t) => t.id === id) ? 'trace' : etat.ponts?.some((p) => p.id === id) ? 'pont' : 'mur';
  const cle = genre === 'mur' ? `${id}${SUFFIXE_MURS}` : id;
  const v = voulusDe(etat, genre, cle);
  if (!v) return null;
  const c = sim.chantiers.find((x) => x.id === cle);
  const reste = resteAFaire(etat, c ?? { id: cle, genre, x: 0, y: 0 }) ?? [];
  const pousse = sim.ouvrages.bouts.filter((b) => b.plante !== undefined);
  if (!reste.length && !v.voulus.some((x) => x.cle === 'trace/haie' && plagesCouvertes(x, pousse).length)) return null;
  const ici = c && c.fait > 0 ? morceauEnCours(c, reste) : undefined;
  return v.voulus.flatMap((x) => {
    const [famille, m, n] = x.cle.split('/') as [Troncon['famille'], string, string | undefined];
    const base = { famille, type: famille === 'mur' ? n! : m, ...(famille === 'mur' && { forme: m }), ...(x.murId !== undefined && { murId: x.murId }) };
    const l = Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y);
    const siens = reste.filter((r) => r.cle === x.cle);
    if (entier(x.cle)) {
      const r = siens.find((y) => memePlace(y, x));
      return [{ ...base, a: x.a, b: x.b, de: x.de, etat: !r ? ('fait' as const) : r === ici ? ('en_cours' as const) : ('a_faire' as const), part: !r ? 1 : r === ici ? c!.fait / r.heures : 0 }];
    }
    const plages: { p: [number, number]; etat: Troncon['etat']; part: number }[] = [];
    const encours = ici && ici.cle === x.cle ? plagesCouvertes(x, [ici]) : [];
    for (const p of encours) plages.push({ p, etat: 'en_cours', part: c!.fait / ici!.heures });
    const nus = siens.filter((r) => r !== ici);
    for (const p of plagesCouvertes(x, nus)) plages.push({ p, etat: 'a_faire', part: 0 });
    for (const b of x.cle === 'trace/haie' ? pousse : []) for (const p of plagesCouvertes(x, [b])) plages.push({ p, etat: 'pousse', part: Math.min(1, (sim.pas - b.plante!) / (OUVRAGES.haie * MINUTES_JOUR)) });
    for (const p of plagesNues(x, plages.map((y) => partDe(x, y.p)))) plages.push({ p, etat: 'fait', part: 1 });
    return plages.sort((p, q) => p.p[0] - q.p[0]).filter(({ p }) => p[1] > p[0] && l > 0).map(({ p, etat: e, part }) => ({ ...base, ...partAB(x, p[0], p[1]), de: x.de + p[0], etat: e, part }));
  });
}
/** Ce qu'il y a vraiment au sol, dehors : à dessiner à la place de `etat.dallages`. Et ce qui n'est encore que tracé. Null : tout est posé. */
export function solsDehors(etat: EtatJeu): { poses: readonly { sol: string; cases: Masque }[]; traces: readonly { sol: string; cases: Masque }[] } | null {
  const o = etat.simulation?.ouvrages;
  if (!o) return null;
  const traces = (etat.dallages ?? []).flatMap((d) => {
    const la = fait(etat, d.sol);
    const reste = la ? difference(d.cases, la) : null;
    return !la ? [{ sol: d.sol, cases: d.cases }] : reste!.size ? [{ sol: d.sol, cases: ajouterPlages(masqueVide(la.largeur, la.hauteur), reste!) }] : [];
  });
  if (!traces.length && o.sols.length === (etat.dallages?.length ?? 0) && o.sols.every((s) => etat.dallages!.some((d) => d.sol === s.id && !difference(s.cases, d.cases).size))) return null;
  return { poses: o.sols.map((s) => ({ sol: s.id, cases: s.cases })), traces };
}
/** Ce que le joueur a effacé et qui est encore debout, le temps de changer d'avis. */
export const bientotDemolis = (etat: EtatJeu): { cle: string; a: Vec; b: Vec }[] => (etat.simulation?.ouvrages?.bouts ?? []).filter((b) => b.enTrop !== undefined).map(({ cle, a, b }) => ({ cle, a, b }));
/** Les chantiers au mètre d'une chose touchée (maison, enceinte, clôture, pont), ou du sol tracé à ce point. À passer à `ordonner`, `prioriser` ou `chantierDe`. */
export function ouvragesDe(etat: EtatJeu, quoi: string | Vec): string[] {
  const l = (etat.simulation?.ouvrages ? etat.simulation.chantiers : []).filter(estAuMetre);
  if (typeof quoi === 'string') return l.filter((c) => c.id === quoi || c.id === `${quoi}${SUFFIXE_MURS}`).map((c) => c.id);
  const [x, y] = [Math.floor(quoi.x / COTE_DALLE), Math.floor(quoi.y / COTE_DALLE)];
  return l.filter((c) => c.genre === 'sol' && resteAFaire(etat, c)?.some((r) => r.cases!.some((k) => k.x === x && k.y === y))).map((c) => c.id);
}
/** « Muret de pierre », « Palissade », « Chemin de gravier », « Pont de bois ». */
export function nomOuvrage(c: Pick<Chantier, 'genre' | 'id' | 'type'>): string {
  const [famille, x = '', y = ''] = (c.type ?? '').split('/');
  if (c.genre === 'roche') return ROCHE[x as FormeRoche]?.nom ?? 'Montagne';
  const matiere = (nom: string): string => nom.charAt(0).toLowerCase() + nom.slice(1);
  if (c.genre === 'sol') return `Sol : ${matiere(SOLS[coinSol(c.id).sol]?.nom ?? 'chemin')}`;
  if (c.genre === 'trace') return ficheExterieur(famille === 'trace' ? x : '')?.nom ?? 'Clôture';
  if (c.genre === 'pont') return famille === 'pont' ? `Pont de ${x}` : 'Pont';
  return `${x === 'muret' ? 'Muret' : x === 'poteaux' ? 'Poteaux' : 'Mur'} : ${matiere(MURS[y]?.nom ?? 'enclos')}`;
}
