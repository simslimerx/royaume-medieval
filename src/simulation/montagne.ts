import { type IdLegende, IDS_LEGENDE } from '../donnees/legendes';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { MEUBLES, estAPlat } from '../donnees/meubles';
import type { EtatJeu, Masque, MeublePose, SauvageChange } from '../jeu/contrat';
import { type Case, carteDe, estAMoi, estDecouvert, lieuxDe, tailleMeuble } from '../modele';
import { numeros } from '../modele/etat';
import { type ResultatDetaille, echec } from '../modele/resultat';
import { refusDAtelier } from '../modele/meubles';
import { ajouterPlages, masqueVide, plagesDe } from '../modele/masque';
import { rayonSauvage, sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { rectangle } from '../rendu/formes';
import { contient } from '../modele/geometrie';
import { estFait, sortiDe } from './bati';
import { aPlacer } from './mobilier';
import { type DevisChantier, devisDe, nouveauChantier } from './chantiers';
import type { Contenu, FormeRoche, Personne, Priorite, ProjetRoche } from './contrat';
import { MAITRE } from './donnees/legendes';
import { BRUT, ETAGES_MINE, FILON, PROFONDEUR, PROSPECTION, PUITS_MINE, RARES, ROCHE, SANS_MINEUR, TAILLE } from './donnees/montagne';
import { ouvrirFilon } from './filons';
import { caseLibre, coutCase, grilleDe } from './grille';
import { type Monde, changer, entrees, noter, nouvelId, quantite, retirer, ajouterA } from './monde';
import { aDesEtages, blocDe, cleRoche, creuseDe, creuseEn, creuseesA, demeureEn, estRoche, extrait, facadesDe, gisementCompte, gisementEn, gisementsDe, logementDe, morceauxDuProjet, resteDeRoche, tirageDe, voisines } from './roche';
import { horsDeLaGarde } from './entrepots';
import { tailleVoulue } from './production';
import { poserASol, prendre } from './stocks';
import { matiereTriee } from './roles';
import { type ResultatTache, commander } from './taches';

/**
 * Creuser la montagne : carrière à ciel ouvert, galerie de mine, demeure dans la roche ; sonder, tailler la pierre. Rien ne tourne tant que
 * `simulation.montagne` est absent. Un projet est un chantier comme un autre (`roche-N`) : même devis, même priorité, mêmes ordres.
 */

const PAS_ACTIF = 'On ne sait pas encore creuser la montagne.';
/** RÉGLAGE. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`. Va aux pays déjà créés. */
export const activerMontagne = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.montagne ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    ecrire(m, { creusees: [], projets: [], connus: [] });
    return undefined;
  });
type Montagne = NonNullable<NonNullable<EtatJeu['simulation']>['montagne']>;
export function ecrire(m: Monde, o: Partial<Montagne>): void {
  m.sim.montagne = { creusees: [], projets: [], connus: [], ...m.sim.montagne, ...o };
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, montagne: m.sim.montagne } };
}

// ───────────── Choisir où creuser ─────────────

/** Une galerie d'un mètre de large le long d'un trait. */
export function casesGalerie(points: readonly Vec[]): Case[] {
  const res: Case[] = [];
  const ajouter = (x: number, y: number): void => {
    const d = res[res.length - 1];
    if (d && d.x === x && d.y === y) return;
    // On avance par un côté, jamais par un coin.
    if (d && d.x !== x && d.y !== y) res.push({ x, y: d.y });
    res.push({ x, y });
  };
  points.forEach((p, i) => {
    const o = points[i - 1] ?? p;
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - o.x, p.y - o.y) * 4));
    for (let k = 1; k <= n; k++) ajouter(Math.floor(o.x + ((p.x - o.x) * k) / n), Math.floor(o.y + ((p.y - o.y) * k) / n));
  });
  const vues = new Set<string>();
  return res.filter((c) => !vues.has(cleRoche(c.x, c.y)) && !!vues.add(cleRoche(c.x, c.y)));
}
export interface TriRoche {
  /** Dans l'ordre où on les ouvrira. */
  bonnes: Case[];
  refusees: Case[];
  valide: boolean;
  raison?: string;
  /** Ce que cela demande : bois, heures, jours. */
  devis: DevisChantier;
  /** Au moins ce qu'on en tirera : la pierre, et les filons déjà connus. */
  donne: Contenu;
}
/** Le terrain du joueur est-il assez près ? */
function presDeChezSoi(etat: EtatJeu, c: Case): boolean {
  const { possede } = etat.carte!;
  for (let y = Math.max(0, c.y - PROFONDEUR); y <= Math.min(possede.hauteur - 1, c.y + PROFONDEUR); y++) {
    const l = possede.lignes[y]!;
    const dx = Math.sqrt(PROFONDEUR ** 2 - (y - c.y) ** 2);
    for (let i = 0; i < l.length; i += 2) if (l[i]! <= c.x + dx && l[i + 1]! > c.x - dx) return true;
  }
  return false;
}
const RAISONS = {
  roche: 'On ne creuse que la montagne.', brume: 'Cet endroit n’est pas encore découvert.', loin: `Trop loin de ton terrain : ${PROFONDEUR} mètres au plus.`, lieu: 'On ne creuse pas sous un lieu ancien.', bord: 'On ne creuse pas au bord du monde.',
  galerie: 'Sous le premier étage, on ne creuse que des galeries.', fond: 'On ne descend pas plus bas.', tombe: 'Cette mine va s’effondrer : on n’y creuse plus.',
  deja: 'C’est déjà creusé, ou prévu.', isole: 'Commence au pied de la montagne, contre ton terrain ou contre ce qui est déjà creusé.', isoleDessous: 'Commence au pied d’une échelle, ou contre une galerie de cet étage.',
} as const;
/** Dans la mine que l'on fait effondrer : ses cases du premier étage. Rien n'y commence plus. */
export function mineQuiTombe(etat: EtatJeu): ReadonlySet<string> {
  const e = etat.simulation?.montagne?.effondrement;
  return e ? galerieDe(etat, e) : AUCUNE_CASE;
}
const AUCUNE_CASE: ReadonlySet<string> = new Set();
/** Les cases de galerie d'un seul tenant depuis celle-ci, à cet étage. */
export function galerieDe(etat: EtatJeu, c: Case, etage = -1): ReadonlySet<string> {
  const { cases } = creuseDe(etat, etage);
  const suite = new Map<string, Vec>();
  const voir = (q: Vec): void => { const k = cleRoche(q.x, q.y); if (cases.get(k)?.forme === 'galerie' && !suite.has(k)) suite.set(k, q); };
  voir(c);
  for (const [, q] of suite) for (const v of voisines(q)) voir(v);
  return new Set(suite.keys());
}
/** Trie les cases montrées du doigt, pendant qu'on trace. `etage` : −1, la mine de plain-pied ; plus bas, des galeries seulement. */
export function trierRoche(etat: EtatJeu, forme: FormeRoche, cases: Iterable<Case>, etage = -1): TriRoche {
  const f = ROCHE[forme];
  const vues = new Map<string, Case>();
  const refusees: Case[] = [];
  let raison: string | undefined;
  const mt = etat.simulation?.montagne;
  const carte = carteDe(etat);
  if (!mt || !carte) return { bonnes: [], refusees: [...cases], valide: false, raison: PAS_ACTIF, devis: { materiaux: [], heures: 0, jours: 0 }, donne: {} };
  const { cases: creusees } = creuseDe(etat, etage);
  const prevues = new Set(mt.projets.filter((p) => (p.etage ?? -1) === etage && !p.puits).flatMap((p) => p.cases.map((c) => cleRoche(c.x, c.y))));
  const dessous = etage < -1;
  const tombe = mineQuiTombe(etat);
  const lieux = lieuxDe(etat);
  for (const { x: u, y: v } of cases) {
    const c = { x: Math.floor(u), y: Math.floor(v) };
    const k = cleRoche(c.x, c.y);
    if (vues.has(k)) continue;
    const faute = dessous && forme !== 'galerie' ? 'galerie' : dessous && (!mt.filons || !ETAGES_MINE[etage]) ? 'fond' : !estRoche(etat, c.x, c.y) ? 'roche' : c.x < 2 || c.y < 2 || c.x >= carte.cote - 2 || c.y >= carte.cote - 2 ? 'bord' : creusees.has(k) || prevues.has(k) ? 'deja' : !estDecouvert(etat, c.x, c.y) ? 'brume'
      : lieux.some((l) => Math.hypot(l.x - c.x - 0.5, l.y - c.y - 0.5) < l.rayon + 0.7) ? 'lieu' : !presDeChezSoi(etat, c) ? 'loin' : null;
    if (faute) {
      refusees.push(c);
      if (faute !== 'deja' || !raison) raison ??= RAISONS[faute];
    } else vues.set(k, c);
  }
  // De proche en proche, depuis le pied de la montagne ou une galerie.
  const g = grilleDe(etat);
  const ouverte = (c: Case): boolean => (dessous || !tombe.has(cleRoche(c.x, c.y))) && (dessous ? creusees.has(cleRoche(c.x, c.y)) : autour(c));
  const autour = (c: Case): boolean => creusees.has(cleRoche(c.x, c.y)) || (!estRoche(etat, c.x, c.y) && estAMoi(etat, c.x, c.y) && coutCase(g, c.x, c.y) > 0);
  const toutes = [...vues.values()];
  const entree = toutes.filter((c) => voisines(c).some(ouverte));
  // Une galerie et une demeure n'ont qu'une entrée : la première montrée. Une carrière recule sur tout son front.
  const suite = new Map((forme === 'carriere' ? entree : entree.slice(0, 1)).map((c) => [cleRoche(c.x, c.y), c]));
  for (const [, c] of suite) for (const v of voisines(c)) { const k = cleRoche(v.x, v.y); const n = vues.get(k); if (n) suite.set(k, n); }
  const bonnes = [...suite.values()].slice(0, f.max);
  if (toutes.length && !bonnes.length) raison = dessous ? RAISONS.isoleDessous : toutes.some((c) => voisines(c).some((v) => tombe.has(cleRoche(v.x, v.y)))) ? RAISONS.tombe : RAISONS.isole;
  else if (bonnes.length < f.min && bonnes.length) raison = `Il faut au moins ${f.min} mètres carrés d’un seul tenant.`;
  const gardees = new Set(bonnes);
  refusees.push(...toutes.filter((c) => !gardees.has(c)));
  const p = projet('essai', forme, bonnes, etat, etage);
  let donne: Contenu = {};
  for (const c of bonnes) {
    const la = dessous ? null : gisementEn(etat, c);
    for (const [r, q] of entrees(extrait(etat, forme, c, etage))) if (r === 'pierre' || r === 'gres' || r === 'calcaire' || (la && mt.connus.includes(la.i))) donne = changer(donne, r, q);
  }
  const l = morceauxDuProjet(etat, p);
  let materiaux: Contenu = {};
  for (const x of l) for (const [r, q] of entrees(x.materiaux)) materiaux = changer(materiaux, r, q);
  return { bonnes, refusees, valide: bonnes.length >= f.min, ...(raison !== undefined && { raison }), devis: devisDe(etat, materiaux, l.reduce((s, x) => s + x.heures, 0)), donne };
}
/** Une salle qui n'agrandit pas une demeure a besoin de sa porte. */
const projet = (id: string, forme: FormeRoche, cases: readonly Case[], etat: EtatJeu, etage = -1): ProjetRoche => {
  const agrandit = forme === 'salle' && cases.some((c) => voisines(c).some((v) => creuseEn(etat, { x: v.x + 0.5, y: v.y + 0.5 })?.forme === 'salle'));
  return { id, forme, cases, ...(forme === 'salle' && !agrandit && { porte: true as const }), ...(etage < -1 && { etage }) };
};
/** Ouvre le chantier. */
export const creuser = (etat: EtatJeu, forme: FormeRoche, cases: Iterable<Case>, priorite: Priorite = 2, etage = -1): ResultatTache & { chantierId?: string } => {
  let chantierId: string | undefined;
  const r = commander(etat, (m) => {
    const t = trierRoche(m.etat, forme, cases, etage);
    if (!t.valide) return { raison: t.raison ?? 'Montre d’abord où creuser.' };
    chantierId = nouvelId(m, 'roche');
    const p = projet(chantierId, forme, t.bonnes, m.etat, etage);
    ecrire(m, { projets: [...m.sim.montagne!.projets, p] });
    const ou = posteRoche(m.etat, t.bonnes[0]!, etage);
    ajouterA(m.sim.chantiers, { ...nouveauChantier(chantierId, 'roche', 'ouvrage', ou), type: `roche/${forme}`, priorite });
    return t.refusees.length ? { avis: `Une partie a été laissée : ${(t.raison ?? RAISONS.isole).charAt(0).toLowerCase()}${(t.raison ?? RAISONS.isole).slice(1)}` } : undefined;
  });
  return r.ok && chantierId !== undefined ? { ...r, chantierId } : r;
};
/** « Creuser vers le bas » : peut-on percer un puits dans le plancher de cette galerie ? `etage` : celui de la galerie. */
export function trierPuits(etat: EtatJeu, point: Vec, etage = -1): { possible: boolean; raison?: string; vers: number; devis: DevisChantier } {
  const c = { x: Math.floor(point.x), y: Math.floor(point.y) };
  const mt = etat.simulation?.montagne;
  const vers = etage - 1;
  const memes = (q: Vec): boolean => q.x === c.x && q.y === c.y;
  const tombe = mt?.filons ? mineQuiTombe(etat) : AUCUNE_CASE;
  const raison = !mt?.filons ? PAS_ACTIF : !ETAGES_MINE[vers] || etage > -1 ? RAISONS.fond : creuseEn(etat, point, etage)?.forme !== 'galerie' ? 'Un puits se perce dans le plancher d’une galerie.'
    : mt.puits?.some((q) => memes(q) && q.de === etage) || mt.projets.some((p) => p.puits && (p.etage ?? -1) === etage && memes(p.cases[0]!)) ? 'Il y a déjà un puits ici, ou il est prévu.'
    : mt.puits?.some((q) => memes(q) && q.de === etage + 1) ? 'Une échelle arrive déjà ici : perce un peu plus loin.' : tombe.size && etage === -1 && tombe.has(cleRoche(c.x, c.y)) ? RAISONS.tombe : undefined;
  if (raison !== undefined) return { possible: false, raison, vers, devis: { materiaux: [], heures: 0, jours: 0 } };
  const [x] = morceauxDuProjet(etat, { id: 'essai', forme: 'galerie', cases: [c], puits: true, ...(etage < -1 && { etage }) });
  return { possible: true, vers, devis: devisDe(etat, x!.materiaux, x!.heures) };
}
/** Ouvre le chantier d'un puits et de son échelle, comme une galerie. */
export const creuserPuits = (etat: EtatJeu, point: Vec, etage = -1, priorite: Priorite = 2): ResultatTache & { chantierId?: string } => {
  let chantierId: string | undefined;
  const r = commander(etat, (m) => {
    const t = trierPuits(m.etat, point, etage);
    if (!t.possible) return { raison: t.raison! };
    chantierId = nouvelId(m, 'roche');
    const c = { x: Math.floor(point.x), y: Math.floor(point.y) };
    ecrire(m, { projets: [...m.sim.montagne!.projets, { id: chantierId, forme: 'galerie', cases: [c], puits: true, ...(etage < -1 && { etage }) }] });
    ajouterA(m.sim.chantiers, { ...nouveauChantier(chantierId, 'roche', 'ouvrage', posteRoche(m.etat, c, etage)), type: 'roche/puits', priorite });
    return undefined;
  });
  return r.ok && chantierId !== undefined ? { ...r, chantierId } : r;
};
/** Arrête un projet : ce qui est creusé le reste, les matériaux pas encore employés sont rendus. */
export const annulerCreusement = (etat: EtatJeu, id: string): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.montagne?.projets.find((x) => x.id === id);
    if (!p) return { raison: 'Ce chantier n’existe plus.' };
    const ou = p.etage === undefined ? null : posteRoche(m.etat, resteDeRoche(m.etat, id)?.[0]?.cases![0] ?? p.cases[0]!, p.etage);
    const c = m.sim.chantiers.find((x) => x.id === id);
    retirer(m.sim.chantiers, id);
    clore(m, id);
    if (c) for (const [r, q] of entrees(c.apporte)) poserASol(m, r, q, ou?.x ?? c.x, ou?.y ?? c.y, p.etage);
    return undefined;
  });
export const clore = (m: Monde, id: string): void => ecrire(m, { projets: m.sim.montagne!.projets.filter((p) => p.id !== id) });

/** Où se tenir pour attaquer cette case : la case ouverte d'à côté, déjà creusée de préférence. */
export function posteRoche(etat: EtatJeu, c: Vec, etage = -1): Vec {
  const g = grilleDe(etat, undefined, etage);
  const { cases } = creuseDe(etat, etage);
  const libres = voisines({ x: Math.floor(c.x), y: Math.floor(c.y) }).filter((v) => coutCase(g, v.x, v.y) > 0);
  const v = libres.find((q) => cases.has(cleRoche(q.x, q.y))) ?? libres[0];
  return v ? { x: v.x + 0.5, y: v.y + 0.5 } : (caseLibre(g, c, 12) ?? { x: c.x, y: c.y });
}

// ───────────── La roche s'ouvre ─────────────

/** Une case vient d'être creusée : on ramasse ce qu'elle donne, et on devine ce qu'il y a derrière. `ou` : son chantier. `forme` : « puits » aussi. */
export function ouvrirCase(m: Monde, forme: FormeRoche | 'puits', c: Case, ou: Vec & { id?: string }): void {
  const mt = m.sim.montagne!;
  const projet_ = mt.projets.find((p) => p.id === ou.id);
  const etage = projet_?.etage ?? -1;
  if (projet_?.puits) return percerPuits(m, c, etage);
  const donne = extrait(m.etat, forme as FormeRoche, c, etage);
  // Sous le premier étage, le chantier ne sait pas toujours où l'on se tient (`ouvrages.ts`) : la case d'avant.
  if (etage < -1) ou = posteRoche(m.etat, c, etage);
  const filon = mt.filons && ouvrirFilon(m.etat, forme as FormeRoche, c, etage, mt.filons);
  ecrire(m, { creusees: [...mt.creusees, { x: c.x, y: c.y, forme: forme as FormeRoche, depuis: m.sim.pas, ...(etage < -1 && { etage }) }], ...(filon && { filons: [...mt.filons!, filon] }) });
  if (etage === -1) decouvrir(m, { x: c.x + 0.5, y: c.y + 0.5 }, FILON.flair, (r) => !estLegende(r) || m.sim.personnes.some((q) => q.statut !== 'libre' && estMaitreMineur(q)));
  for (const [r, q] of entrees(donne)) {
    noter(m, 'recolte', r, q);
    poserASol(m, r, q, ou.x, ou.y, etage);
  }
  if (forme !== 'carriere') return;
  // À ciel ouvert, les rochers posés là partent avec le reste.
  const carte = m.etat.carte!;
  const partis = sauvagesPres(m.etat, { x0: c.x, y0: c.y, x1: c.x + 1, y1: c.y + 1 }, 0).filter((s) => Math.floor(s.x) === c.x && Math.floor(s.y) === c.y);
  if (partis.length) m.etat = { ...m.etat, carte: { ...carte, sauvages: [...carte.sauvages.filter((s) => !partis.some((p) => p.id === s.id)), ...partis.map((s): SauvageChange => ({ id: s.id, parTravail: true }))] } };
}
/** Le puits est percé et l'échelle posée : l'étage du dessous s'ouvre d'une case. */
function percerPuits(m: Monde, c: Case, de: number): void {
  const mt = m.sim.montagne!;
  const ou = posteRoche(m.etat, c, de);
  const neuve = !creuseDe(m.etat, de - 1).cases.has(cleRoche(c.x, c.y));
  const filon = neuve ? ouvrirFilon(m.etat, 'galerie', c, de - 1, mt.filons!) : null;
  ecrire(m, { puits: [...(mt.puits ?? []), { x: c.x, y: c.y, de }], ...(neuve && { creusees: [...mt.creusees, { x: c.x, y: c.y, forme: 'galerie', depuis: m.sim.pas, etage: de - 1 }] }), ...(filon && { filons: [...mt.filons!, filon] }) });
  noter(m, 'recolte', 'pierre', PUITS_MINE.pierre);
  poserASol(m, 'pierre', PUITS_MINE.pierre, ou.x, ou.y, de);
}
const LEGENDES: ReadonlySet<string> = new Set(IDS_LEGENDE);
const estLegende = (r: IdRessource): r is IdLegende => LEGENDES.has(r);
const estMaitreMineur = (p: Personne): boolean => (p.metiers.mineur ?? 0) >= MAITRE.habilete;
/** Les gisements de la montagne dont le bord est à moins de `marge` m. */
function decouvrir(m: Monde, p: Vec, marge: number, reconnu: (r: IdRessource) => boolean): number[] {
  const connus = new Set(m.sim.montagne!.connus);
  const neufs = gisementsDe(m.etat).flatMap((g, i) => (!connus.has(i) && gisementCompte(m.etat, i, g) && Math.hypot(g.x - p.x, g.y - p.y) < g.rayon + marge && estRoche(m.etat, Math.floor(g.x), Math.floor(g.y)) && reconnu(g.ressource as IdRessource) ? [i] : []));
  if (neufs.length) ecrire(m, { connus: [...m.sim.montagne!.connus, ...neufs], trouve: { pas: m.sim.pas, gisements: neufs, x: p.x, y: p.y } });
  return neufs;
}

// ───────────── Sonder ─────────────

/** Où se tenir pour sonder ce point ; une phrase si ce n'est pas la montagne. */
export function lieuDeSonde(etat: EtatJeu, p: Vec): Vec | string {
  if (!etat.simulation?.montagne) return PAS_ACTIF;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !estRoche(etat, Math.floor(p.x), Math.floor(p.y))) return 'On ne sonde que la montagne.';
  if (!estDecouvert(etat, p.x, p.y)) return RAISONS.brume;
  const q = caseLibre(grilleDe(etat), p, PROSPECTION.pied);
  return q ?? `Trop loin du bord : touche la montagne à moins de ${PROSPECTION.pied} mètres de son pied.`;
}
/** Le sondage est fini. Seul un mineur reconnaît l'or, l'argent et les pierres précieuses. */
export function acheverSonde(m: Monde, tacheId: string, p: Vec): void {
  if (!m.sim.montagne) return;
  const mineur = m.sim.personnes.some((q) => q.activite.cle === `t:${tacheId}` && q.metiers.mineur !== undefined);
  const maitre = m.sim.personnes.some((q) => q.activite.cle === `t:${tacheId}` && estMaitreMineur(q));
  const neufs = decouvrir(m, p, PROSPECTION.rayon, (r) => (estLegende(r) ? maitre : mineur || !RARES.has(r)));
  if (!neufs.length) ecrire(m, { trouve: { pas: m.sim.pas, gisements: [], x: p.x, y: p.y } });
}

// ───────────── Tailler la pierre ─────────────

/** Combien de blocs taillés garder en réserve : 0, on ne taille plus. Il faut un tailleur de pierre. */
export const reglerTaille = (etat: EtatJeu, voulus: number): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.montagne) return { raison: PAS_ACTIF };
    if (!Number.isInteger(voulus) || voulus < 0 || voulus > 999) return { raison: 'Choisis un nombre de blocs.' };
    const { taille: _taille, ...reste } = m.sim.montagne;
    m.sim.montagne = reste;
    ecrire(m, voulus ? { taille: { voulus, fait: _taille?.fait ?? 0 } } : {});
    return undefined;
  });
const enTout = (m: Monde, r: IdRessource): number => [...m.sim.stocks.map((s) => s.contenu), ...m.sim.personnes.map((p) => p.porte)].reduce((s, c) => s + quantite(c, r), 0);
/** Le tas de pierre brute où l'on taille : le plus proche du joueur. Null : rien à tailler. */
export function tailleEnCours(m: Monde): { x: number; y: number; id: string; fait: number; fabrique?: true } | null {
  const t = m.sim.montagne?.taille;
  const demandee = !!t && enTout(m, 'pierre_taillee') < t.voulus;
  // Le joueur n'en a pas demandé, mais il en manque à un entrepôt.
  if (!demandee && !(m.sim.montagne && tailleVoulue(m))) return null;
  const o = m.sim.personnes[0]!;
  let mieux: (typeof m.sim.stocks)[number] | null = null;
  for (const s of m.sim.stocks) if (s.genre !== 'foyer' && s.etage === undefined && quantite(s.contenu, 'pierre') >= TAILLE.pierre && (demandee || horsDeLaGarde(m, s, 'pierre') >= TAILLE.pierre) && (!mieux || Math.hypot(s.x - o.x, s.y - o.y) < Math.hypot(mieux.x - o.x, mieux.y - o.y))) mieux = s;
  return mieux && { x: mieux.x, y: mieux.y, id: mieux.id, fait: t?.fait ?? 0, ...(!demandee && { fabrique: true as const }) };
}
/** Les blocs triés sur un tas de pierres se taillent plus vite. */
export const heuresDeTaille = (m: Monde, la: Vec): number => TAILLE.heures * (1 - matiereTriee(m, 'tas_pierres', la));
export function taillerPierre(m: Monde, heures: number): boolean {
  const la = tailleEnCours(m);
  if (!la) return true;
  const fait = la.fait + heures;
  const fini = fait >= heuresDeTaille(m, la);
  if (fini) {
    prendre(m, m.sim.stocks.find((s) => s.id === la.id)!, 'pierre', TAILLE.pierre);
    noter(m, 'utilise', 'pierre', TAILLE.pierre);
    noter(m, 'fabrique', 'pierre_taillee', TAILLE.produit);
    poserASol(m, 'pierre_taillee', TAILLE.produit, la.x, la.y);
  }
  const { taille = { voulus: 0 }, ...reste } = m.sim.montagne!;
  if (fini && !taille.voulus) m.sim.montagne = reste;
  else ecrire(m, { taille: { ...taille, fait: fini ? 0 : fait } });
  return fini;
}

// ───────────── Habiter la roche ─────────────

/** Pose un meuble dans une demeure creusée, là où le modèle ne connaît que la montagne. Il devient un chantier, comme ailleurs. `meubleId` : le déplacer. */
export function meublerDemeure(etat: EtatJeu, demande: { type: string; point: Vec; angle?: number; modele?: number; teinte?: string; meubleId?: string; /** Il est déjà fait, en réserve : on l'en sort. */ reserve?: string }): ResultatDetaille {
  const { point, angle = 0 } = demande;
  if (!etat.simulation?.montagne) return echec(PAS_ACTIF);
  const ancien = demande.meubleId === undefined ? undefined : etat.meubles.find((f) => f.id === demande.meubleId);
  const range = demande.reserve === undefined ? undefined : aPlacer(etat).find((r) => r.id === demande.reserve);
  if (demande.reserve !== undefined && !range) return echec('Ce meuble n’est plus en réserve.');
  const type = range?.type ?? ancien?.type ?? demande.type;
  if (!Object.hasOwn(MEUBLES, type)) return echec('Ce meuble n’existe pas.');
  const refus = ancien || range ? null : refusDAtelier(etat, type);
  if (refus) return echec(refus);
  const d = Number.isFinite(point.x) && Number.isFinite(point.y) ? demeureEn(etat, point) : undefined;
  if (!d) return echec('Il faut une salle creusée et finie.');
  const n = numeros(etat);
  const id = range?.id ?? ancien?.id ?? n.id('meuble');
  const m: MeublePose = range ? { id, type, ...sortiDe(range), maisonId: null, x: point.x, y: point.y, angle } : ancien ? { ...ancien, x: point.x, y: point.y, angle } : { id, type, modele: demande.modele ?? 0, graine: n.graine(id), maisonId: null, x: point.x, y: point.y, angle, ...(demande.teinte !== undefined && { teinte: demande.teinte }) };
  const t = tailleMeuble(m);
  const forme = (f: Pick<MeublePose, 'x' | 'y' | 'angle'>, l: number, h: number): Vec[] => rectangle(f.x, f.y, l, h, f.angle);
  /** Des points serrés de son emprise, un peu en dedans. */
  const points = [-0.46, -0.23, 0, 0.23, 0.46].flatMap((u) => [-0.46, -0.23, 0, 0.23, 0.46].map((v) => ({ x: m.x + Math.cos(angle) * u * t.l - Math.sin(angle) * v * t.h, y: m.y + Math.sin(angle) * u * t.l + Math.cos(angle) * v * t.h })));
  if (points.some((p) => demeureEn(etat, p) !== d)) return echec('Il ne tient pas ici : la roche est trop près.', forme(m, t.l, t.h));
  const autres = etat.meubles.filter((f) => f.id !== id && !estAPlat(f.type) && f.maisonId === null && Math.hypot(f.x - m.x, f.y - m.y) < 6);
  if (!estAPlat(type) && autres.some((f) => { const k = tailleMeuble(f); const c = forme(f, k.l * 0.92, k.h * 0.92); const moi = forme(m, t.l * 0.92, t.h * 0.92); return points.some((p) => contient(c, p)) || c.some((p) => contient(moi, p)); })) return echec('Un autre meuble est déjà là.', forme(m, t.l, t.h));
  const meubles = ancien ? etat.meubles.map((f) => (f === ancien ? m : f)) : [...etat.meubles, m];
  const suivant = { ...etat, meubles, ...(!ancien && { compteur: n.compteur }) } as EtatJeu;
  return { ok: true, etat: { ...suivant, simulation: { ...etat.simulation, montagne: { ...etat.simulation.montagne, meubles: dansLaRoche(suivant) } } }, cible: { genre: 'meuble', meubleId: id } };
}

/** Les meubles posés dans la roche. */
const dansLaRoche = (etat: EtatJeu): MeublePose[] => etat.meubles.filter((f) => f.maisonId === null && creuseEn(etat, f) !== undefined);
let copies: { meubles: unknown; creusees: unknown; copie: unknown } | null = null;
/** Remet ceux que la relecture a écartés, et tient leur copie à jour. */
export function accorderRoche(m: Monde): void {
  const mt = m.sim.montagne;
  if (!mt || (!mt.aRendre && copies?.meubles === m.etat.meubles && copies.creusees === mt.creusees && copies.copie === mt.meubles)) return;
  if (mt.aRendre) {
    const la = new Set(m.etat.meubles.map((f) => f.id));
    const rendus = (mt.meubles ?? []).filter((f) => !la.has(f.id));
    if (rendus.length) m.etat = { ...m.etat, meubles: [...m.etat.meubles, ...rendus] };
  }
  const l = dansLaRoche(m.etat);
  const { meubles: avant, aRendre: _aRendre, ...reste } = mt;
  if (mt.aRendre || l.length !== (avant?.length ?? 0) || l.some((f, i) => f !== avant![i])) {
    m.sim.montagne = reste;
    ecrire(m, l.length ? { meubles: l } : {});
  }
  copies = { meubles: m.etat.meubles, creusees: mt.creusees, copie: m.sim.montagne!.meubles };
}

// ───────────── L'écran ─────────────

/** Un filon ou un massif que l'on a trouvé. */
export interface Filon {
  ressource: IdRessource;
  x: number;
  y: number;
  rayon: number;
  richesse: 'pauvre' | 'bon' | 'riche';
  /** Personne ici ne sait l'exploiter : la phrase à montrer. */
  raison?: string;
}
const saitLe = (p: Personne, r: IdRessource): boolean => p.statut !== 'libre' && (estLegende(r) ? estMaitreMineur(p) : SANS_MINEUR.has(r) || p.metiers.mineur !== undefined || (RESSOURCES[r].metier === 'carrier' && p.metiers.carrier !== undefined));
export const filons = (etat: EtatJeu): Filon[] =>
  (etat.simulation?.montagne?.connus ?? []).flatMap((i) => {
    const g = gisementsDe(etat)[i];
    // Effondré, un gisement de la carte n'y est plus.
    if (!g || !Object.hasOwn(RESSOURCES, g.ressource) || (BRUT[g.ressource as IdRessource] && aDesEtages(etat) && tirageDe(etat, -1, blocDe({ x: g.x, y: g.y })) > 0)) return [];
    const r = g.ressource as IdRessource;
    return [{ ressource: r, x: g.x, y: g.y, rayon: g.rayon, richesse: g.richesse < 0.4 ? 'pauvre' : g.richesse < 0.7 ? 'bon' : 'riche', ...(!etat.simulation!.personnes.some((p) => saitLe(p, r)) && { raison: `Il faut un ${estLegende(r) ? 'maître ' : ''}mineur pour l’exploiter.` }) }];
  });

/** Tout ce que le dessin doit savoir de la roche creusée ; null tant que ce réglage est inactif. */
export interface VueRoche {
  /** À donner à `dessinerCarriere` et `tailleDepuisMasque`. Null : aucune carrière. */
  carriere: Masque | null;
  /** Cases de galerie, étais (milieu et direction du cadre) et bouches, tournées vers dehors (`dessinerEntreeMine`). */
  galeries: readonly Case[];
  etais: readonly { x: number; y: number; angle: number }[];
  bouches: readonly { x: number; y: number; angle: number; de: 'galerie' | 'salle' }[];
  /** Bords maçonnés des demeures, côté dehors (milieu du bord, et direction du dehors) : on n'y passe pas. */
  murs?: readonly { x: number; y: number; angle: number }[];
  /** `enCours` : encore trop petite pour qu'on y vive. */
  demeures: readonly { id: string; cases: readonly Case[]; surface: number; meubles: readonly string[]; enCours?: true }[];
  /** Projets : ce qui reste à creuser, et la case attaquée avec sa part faite, par quarts. */
  projets: readonly { id: string; forme: FormeRoche; reste: readonly Case[]; front?: Case & { part: number } }[];
}
let derniere: { de: readonly unknown[]; vue: VueRoche } | null = null;
/** Le même objet tant que rien de ce qu'il montre n'a changé. */
export function roche(etat: EtatJeu): VueRoche | null {
  const mt = etat.simulation?.montagne;
  const carte = carteDe(etat);
  if (!mt || !carte) return null;
  const { cases, demeures, ebauches } = creuseDe(etat);
  const salles = [...demeures, ...ebauches];
  const meubles = new Map(salles.map((d) => [d.id, [] as string[]]));
  if (salles.length) for (const f of etat.meubles) { const chez = f.maisonId === null ? logementDe(etat, f) : null; if (chez !== null && estFait(etat, f.id)) meubles.get(chez)?.push(f.id); }
  const creusees = creuseesA(etat);
  // Les puits et les étages du dessous sont dans `vueEtages`.
  const projets = mt.projets.filter((p) => p.etage === undefined && !p.puits).map((p) => {
    const l = resteDeRoche(etat, p.id) ?? [];
    const c = etat.simulation!.chantiers.find((x) => x.id === p.id);
    const part = l[0] && c ? Math.min(4, Math.floor((c.fait / l[0].heures) * 4 + 1e-6)) / 4 : 0;
    return { id: p.id, forme: p.forme, reste: l.map((x) => x.cases![0]!), ...(part > 0 && { front: { ...l[0]!.cases![0]!, part } }) };
  });
  const de = [carte, creusees, mt.projets, projets.map((p) => p.front?.part ?? 0).join(), [...meubles.values()].join('/')];
  if (derniere?.de.every((x, i) => x === de[i])) return derniere.vue;
  const ciel = creusees.filter((c) => c.forme === 'carriere');
  const galeries = creusees.filter((c) => c.forme === 'galerie');
  const ouvert = (v: Case): boolean => !estRoche(etat, v.x, v.y) || cases.get(cleRoche(v.x, v.y))?.forme === 'carriere';
  const versDehors = (c: Case): number | null => { const v = voisines(c).find(ouvert); return v ? Math.atan2(v.y - c.y, v.x - c.x) : null; };
  const long = (c: Case): number => { const [e, o] = [cases.has(cleRoche(c.x + 1, c.y)), cases.has(cleRoche(c.x - 1, c.y))]; return e || o ? 0 : Math.PI / 2; };
  // Une seule bouche par percée : deux cases voisines au bord n'en font pas deux.
  const bouches: { x: number; y: number; angle: number; de: 'galerie' | 'salle' }[] = [];
  const facades = facadesDe(etat);
  for (const c of galeries) {
    const angle = versDehors(c);
    if (angle !== null && !bouches.some((b) => b.angle === angle && Math.hypot(b.x - c.x - 0.5, b.y - c.y - 0.5) < 1.6)) bouches.push({ x: c.x + 0.5 + Math.cos(angle) / 2, y: c.y + 0.5 + Math.sin(angle) / 2, angle, de: 'galerie' });
  }
  // Une demeure n'a de porte que là où on l'a ouverte.
  for (const p of facades.portes) bouches.push({ ...p, de: 'salle' });
  const vue: VueRoche = {
    carriere: ciel.length ? ajouterPlages(masqueVide(carte.cote, carte.cote), plagesDe(ciel, carte.cote, carte.cote)) : null,
    galeries: galeries.map(({ x, y }) => ({ x, y })), etais: galeries.filter((_, i) => i % ROCHE.galerie.tous === 0).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5, angle: long(c) })), bouches,
    murs: facades.murs.map(({ x, y, angle }) => ({ x, y, angle })),
    demeures: salles.map((d) => ({ id: d.id, cases: d.cases.map(({ x, y }) => ({ x, y })), surface: d.cases.length, meubles: meubles.get(d.id)!, ...(ebauches.includes(d) && { enCours: true as const }) })),
    projets,
  };
  derniere = { de, vue };
  return vue;
}
export interface ActionRoche {
  id: 'prospecter' | 'carriere' | 'galerie' | 'salle';
  /** « Sonder la roche ». */
  nom: string;
  possible: boolean;
  raison?: string;
  /** Heures pour une case, ou pour sonder, à une personne du métier. */
  heures: number;
  donne: Contenu;
}
/** Ce qu'on propose quand on touche la montagne. Vide : ce n'en est pas, ou ce réglage est inactif. Les trois dernières ouvrent un pinceau (`trierRoche`, puis `creuser`). */
export function actionsRoche(etat: EtatJeu, point: Vec): ActionRoche[] {
  const c = { x: Math.floor(point.x), y: Math.floor(point.y) };
  if (!etat.simulation?.montagne || !estRoche(etat, c.x, c.y) || creuseEn(etat, point)) return [];
  const sonde = lieuDeSonde(etat, point);
  return [
    { id: 'prospecter', nom: 'Sonder la roche', possible: typeof sonde !== 'string', ...(typeof sonde === 'string' && { raison: sonde }), heures: PROSPECTION.heures, donne: {} },
    ...(['galerie', 'carriere', 'salle'] as const).map((forme): ActionRoche => {
      const t = trierRoche(etat, forme, [c]);
      // Une seule case ne dit pas si l'on pourra partir du pied : ce n'est pas encore un refus.
      const faute = t.refusees.length && t.raison !== RAISONS.isole ? t.raison : undefined;
      return { id: forme, nom: { galerie: 'Ouvrir une mine', carriere: 'Ouvrir une carrière', salle: 'Creuser une demeure' }[forme], possible: !faute, ...(faute && { raison: faute }), heures: ROCHE[forme].heures, donne: { pierre: ROCHE[forme].pierre } };
    }),
  ];
}
/** « Tu as trouvé un filon de fer » : la phrase d'un sondage ou d'un coup de pic, pendant une journée. */
export function trouvaille(m: Pick<Monde, 'etat' | 'sim'>): { phrase: string; ou: Vec } | null {
  const t = m.sim.montagne?.trouve;
  if (!t || m.sim.pas - t.pas > PROSPECTION.annonce * 60) return null;
  const noms = [...new Set(t.gisements.map((i) => gisementsDe(m.etat)[i]?.ressource).filter((r): r is IdRessource => !!r && Object.hasOwn(RESSOURCES, r)))].map((r) => RESSOURCES[r].nom.toLowerCase());
  return { phrase: noms.length ? `Tu as trouvé dans la roche : ${noms.join(', ')}.` : 'La roche sonne plein ici : rien que de la pierre.', ou: { x: t.x, y: t.y } };
}
