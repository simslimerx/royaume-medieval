import { type IdLegende, IDS_LEGENDE } from '../donnees/legendes';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { MEUBLES } from '../donnees/meubles';
import type { EtatJeu, Masque, MeublePose, SauvageChange } from '../jeu/contrat';
import { type Case, carteDe, estAMoi, estDecouvert, lieuxDe, tailleMeuble } from '../modele';
import { numeros } from '../modele/etat';
import { type ResultatDetaille, echec } from '../modele/resultat';
import { ajouterPlages, masqueVide, plagesDe } from '../modele/masque';
import { rayonSauvage, sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { rectangle } from '../rendu/formes';
import { contient } from '../modele/geometrie';
import { estFait } from './bati';
import { type DevisChantier, devisDe, nouveauChantier } from './chantiers';
import type { Contenu, FormeRoche, Personne, Priorite, ProjetRoche } from './contrat';
import { MAITRE } from './donnees/legendes';
import { FILON, PROFONDEUR, PROSPECTION, RARES, ROCHE, SANS_MINEUR, TAILLE } from './donnees/montagne';
import { caseLibre, coutCase, grilleDe } from './grille';
import { type Monde, changer, entrees, noter, nouvelId, quantite, retirer } from './monde';
import { cleRoche, creuseDe, creuseEn, demeureEn, estRoche, extrait, facadesDe, gisementEn, gisementsDe, logementDe, morceauxDuProjet, resteDeRoche, voisines } from './roche';
import { poserASol, prendre } from './stocks';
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
function ecrire(m: Monde, o: Partial<Montagne>): void {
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
  deja: 'C’est déjà creusé, ou prévu.', isole: 'Commence au pied de la montagne, contre ton terrain ou contre ce qui est déjà creusé.',
} as const;
/** Trie les cases montrées du doigt, pendant qu'on trace. */
export function trierRoche(etat: EtatJeu, forme: FormeRoche, cases: Iterable<Case>): TriRoche {
  const f = ROCHE[forme];
  const vues = new Map<string, Case>();
  const refusees: Case[] = [];
  let raison: string | undefined;
  const mt = etat.simulation?.montagne;
  const carte = carteDe(etat);
  if (!mt || !carte) return { bonnes: [], refusees: [...cases], valide: false, raison: PAS_ACTIF, devis: { materiaux: [], heures: 0, jours: 0 }, donne: {} };
  const { cases: creusees } = creuseDe(etat);
  const prevues = new Set(mt.projets.flatMap((p) => p.cases.map((c) => cleRoche(c.x, c.y))));
  const lieux = lieuxDe(etat);
  for (const { x: u, y: v } of cases) {
    const c = { x: Math.floor(u), y: Math.floor(v) };
    const k = cleRoche(c.x, c.y);
    if (vues.has(k)) continue;
    const faute = !estRoche(etat, c.x, c.y) ? 'roche' : c.x < 2 || c.y < 2 || c.x >= carte.cote - 2 || c.y >= carte.cote - 2 ? 'bord' : creusees.has(k) || prevues.has(k) ? 'deja' : !estDecouvert(etat, c.x, c.y) ? 'brume'
      : lieux.some((l) => Math.hypot(l.x - c.x - 0.5, l.y - c.y - 0.5) < l.rayon + 0.7) ? 'lieu' : !presDeChezSoi(etat, c) ? 'loin' : null;
    if (faute) {
      refusees.push(c);
      if (faute !== 'deja' || !raison) raison ??= RAISONS[faute];
    } else vues.set(k, c);
  }
  // De proche en proche, depuis le pied de la montagne ou une galerie.
  const g = grilleDe(etat);
  const ouverte = (c: Case): boolean => creusees.has(cleRoche(c.x, c.y)) || (!estRoche(etat, c.x, c.y) && estAMoi(etat, c.x, c.y) && coutCase(g, c.x, c.y) > 0);
  const toutes = [...vues.values()];
  const entree = toutes.filter((c) => voisines(c).some(ouverte));
  // Une galerie et une demeure n'ont qu'une entrée : la première montrée. Une carrière recule sur tout son front.
  const suite = new Map((forme === 'carriere' ? entree : entree.slice(0, 1)).map((c) => [cleRoche(c.x, c.y), c]));
  for (const [, c] of suite) for (const v of voisines(c)) { const k = cleRoche(v.x, v.y); const n = vues.get(k); if (n) suite.set(k, n); }
  const bonnes = [...suite.values()].slice(0, f.max);
  if (toutes.length && !bonnes.length) raison = RAISONS.isole;
  else if (bonnes.length < f.min && bonnes.length) raison = `Il faut au moins ${f.min} mètres carrés d’un seul tenant.`;
  const gardees = new Set(bonnes);
  refusees.push(...toutes.filter((c) => !gardees.has(c)));
  const p = projet('essai', forme, bonnes, etat);
  let donne: Contenu = {};
  for (const c of bonnes) {
    const la = gisementEn(etat, c);
    for (const [r, q] of entrees(extrait(etat, forme, c))) if (r === 'pierre' || r === 'gres' || r === 'calcaire' || (la && mt.connus.includes(la.i))) donne = changer(donne, r, q);
  }
  const l = morceauxDuProjet(etat, p);
  let materiaux: Contenu = {};
  for (const x of l) for (const [r, q] of entrees(x.materiaux)) materiaux = changer(materiaux, r, q);
  return { bonnes, refusees, valide: bonnes.length >= f.min, ...(raison !== undefined && { raison }), devis: devisDe(etat, materiaux, l.reduce((s, x) => s + x.heures, 0)), donne };
}
/** Une salle qui n'agrandit pas une demeure a besoin de sa porte. */
const projet = (id: string, forme: FormeRoche, cases: readonly Case[], etat: EtatJeu): ProjetRoche => {
  const agrandit = forme === 'salle' && cases.some((c) => voisines(c).some((v) => creuseEn(etat, { x: v.x + 0.5, y: v.y + 0.5 })?.forme === 'salle'));
  return { id, forme, cases, ...(forme === 'salle' && !agrandit && { porte: true as const }) };
};
/** Ouvre le chantier. */
export const creuser = (etat: EtatJeu, forme: FormeRoche, cases: Iterable<Case>, priorite: Priorite = 2): ResultatTache & { chantierId?: string } => {
  let chantierId: string | undefined;
  const r = commander(etat, (m) => {
    const t = trierRoche(m.etat, forme, cases);
    if (!t.valide) return { raison: t.raison ?? 'Montre d’abord où creuser.' };
    chantierId = nouvelId(m, 'roche');
    const p = projet(chantierId, forme, t.bonnes, m.etat);
    ecrire(m, { projets: [...m.sim.montagne!.projets, p] });
    const ou = posteRoche(m.etat, t.bonnes[0]!);
    m.sim.chantiers.push({ ...nouveauChantier(chantierId, 'roche', 'ouvrage', ou), type: `roche/${forme}`, priorite });
    return t.refusees.length ? { avis: `Une partie a été laissée : ${(t.raison ?? RAISONS.isole).charAt(0).toLowerCase()}${(t.raison ?? RAISONS.isole).slice(1)}` } : undefined;
  });
  return r.ok && chantierId !== undefined ? { ...r, chantierId } : r;
};
/** Arrête un projet : ce qui est creusé le reste, les matériaux pas encore employés sont rendus. */
export const annulerCreusement = (etat: EtatJeu, id: string): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.montagne?.projets.some((p) => p.id === id)) return { raison: 'Ce chantier n’existe plus.' };
    const c = m.sim.chantiers.find((x) => x.id === id);
    retirer(m.sim.chantiers, id);
    clore(m, id);
    if (c) for (const [r, q] of entrees(c.apporte)) poserASol(m, r, q, c.x, c.y);
    return undefined;
  });
export const clore = (m: Monde, id: string): void => ecrire(m, { projets: m.sim.montagne!.projets.filter((p) => p.id !== id) });

/** Où se tenir pour attaquer cette case : la case ouverte d'à côté, déjà creusée de préférence. */
export function posteRoche(etat: EtatJeu, c: Vec): Vec {
  const g = grilleDe(etat);
  const { cases } = creuseDe(etat);
  const libres = voisines({ x: Math.floor(c.x), y: Math.floor(c.y) }).filter((v) => coutCase(g, v.x, v.y) > 0);
  const v = libres.find((q) => cases.has(cleRoche(q.x, q.y))) ?? libres[0];
  return v ? { x: v.x + 0.5, y: v.y + 0.5 } : (caseLibre(g, c, 12) ?? { x: c.x, y: c.y });
}

// ───────────── La roche s'ouvre ─────────────

/** Une case vient d'être creusée : on ramasse ce qu'elle donne, et on devine ce qu'il y a derrière. */
export function ouvrirCase(m: Monde, forme: FormeRoche, c: Case, ou: Vec): void {
  const donne = extrait(m.etat, forme, c);
  const mt = m.sim.montagne!;
  ecrire(m, { creusees: [...mt.creusees, { x: c.x, y: c.y, forme, depuis: m.sim.pas }] });
  decouvrir(m, { x: c.x + 0.5, y: c.y + 0.5 }, FILON.flair, (r) => !estLegende(r) || m.sim.personnes.some((q) => q.statut !== 'libre' && estMaitreMineur(q)));
  for (const [r, q] of entrees(donne)) {
    noter(m, 'recolte', r, q);
    poserASol(m, r, q, ou.x, ou.y);
  }
  if (forme !== 'carriere') return;
  // À ciel ouvert, les rochers posés là partent avec le reste.
  const carte = m.etat.carte!;
  const partis = sauvagesPres(m.etat, { x0: c.x, y0: c.y, x1: c.x + 1, y1: c.y + 1 }, 0).filter((s) => Math.floor(s.x) === c.x && Math.floor(s.y) === c.y);
  if (partis.length) m.etat = { ...m.etat, carte: { ...carte, sauvages: [...carte.sauvages.filter((s) => !partis.some((p) => p.id === s.id)), ...partis.map((s): SauvageChange => ({ id: s.id, parTravail: true }))] } };
}
const LEGENDES: ReadonlySet<string> = new Set(IDS_LEGENDE);
const estLegende = (r: IdRessource): r is IdLegende => LEGENDES.has(r);
const estMaitreMineur = (p: Personne): boolean => (p.metiers.mineur ?? 0) >= MAITRE.habilete;
/** Les gisements de la montagne dont le bord est à moins de `marge` m. */
function decouvrir(m: Monde, p: Vec, marge: number, reconnu: (r: IdRessource) => boolean): number[] {
  const connus = new Set(m.sim.montagne!.connus);
  const neufs = gisementsDe(m.etat).flatMap((g, i) => (!connus.has(i) && Math.hypot(g.x - p.x, g.y - p.y) < g.rayon + marge && estRoche(m.etat, Math.floor(g.x), Math.floor(g.y)) && reconnu(g.ressource as IdRessource) ? [i] : []));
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
export function tailleEnCours(m: Monde): { x: number; y: number; id: string; fait: number } | null {
  const t = m.sim.montagne?.taille;
  if (!t || enTout(m, 'pierre_taillee') >= t.voulus) return null;
  const o = m.sim.personnes[0]!;
  let mieux: (typeof m.sim.stocks)[number] | null = null;
  for (const s of m.sim.stocks) if (s.genre !== 'foyer' && quantite(s.contenu, 'pierre') >= TAILLE.pierre && (!mieux || Math.hypot(s.x - o.x, s.y - o.y) < Math.hypot(mieux.x - o.x, mieux.y - o.y))) mieux = s;
  return mieux && { x: mieux.x, y: mieux.y, id: mieux.id, fait: t.fait };
}
export function taillerPierre(m: Monde, heures: number): boolean {
  const la = tailleEnCours(m);
  if (!la) return true;
  const fait = la.fait + heures;
  const fini = fait >= TAILLE.heures;
  if (fini) {
    prendre(m, m.sim.stocks.find((s) => s.id === la.id)!, 'pierre', TAILLE.pierre);
    noter(m, 'utilise', 'pierre', TAILLE.pierre);
    noter(m, 'fabrique', 'pierre_taillee', TAILLE.produit);
    poserASol(m, 'pierre_taillee', TAILLE.produit, la.x, la.y);
  }
  ecrire(m, { taille: { ...m.sim.montagne!.taille!, fait: fini ? 0 : fait } });
  return fini;
}

// ───────────── Habiter la roche ─────────────

/** Pose un meuble dans une demeure creusée, là où le modèle ne connaît que la montagne. Il devient un chantier, comme ailleurs. `meubleId` : le déplacer. */
export function meublerDemeure(etat: EtatJeu, demande: { type: string; point: Vec; angle?: number; modele?: number; teinte?: string; meubleId?: string }): ResultatDetaille {
  const { point, angle = 0 } = demande;
  if (!etat.simulation?.montagne) return echec(PAS_ACTIF);
  const ancien = demande.meubleId === undefined ? undefined : etat.meubles.find((f) => f.id === demande.meubleId);
  const type = ancien?.type ?? demande.type;
  if (!Object.hasOwn(MEUBLES, type)) return echec('Ce meuble n’existe pas.');
  const d = Number.isFinite(point.x) && Number.isFinite(point.y) ? demeureEn(etat, point) : undefined;
  if (!d) return echec('Il faut une salle creusée et finie.');
  const n = numeros(etat);
  const id = ancien?.id ?? n.id('meuble');
  const m: MeublePose = ancien ? { ...ancien, x: point.x, y: point.y, angle } : { id, type, modele: demande.modele ?? 0, graine: n.graine(id), maisonId: null, x: point.x, y: point.y, angle, ...(demande.teinte !== undefined && { teinte: demande.teinte }) };
  const t = tailleMeuble(m);
  const forme = (f: Pick<MeublePose, 'x' | 'y' | 'angle'>, l: number, h: number): Vec[] => rectangle(f.x, f.y, l, h, f.angle);
  /** Des points serrés de son emprise, un peu en dedans. */
  const points = [-0.46, -0.23, 0, 0.23, 0.46].flatMap((u) => [-0.46, -0.23, 0, 0.23, 0.46].map((v) => ({ x: m.x + Math.cos(angle) * u * t.l - Math.sin(angle) * v * t.h, y: m.y + Math.sin(angle) * u * t.l + Math.cos(angle) * v * t.h })));
  if (points.some((p) => demeureEn(etat, p) !== d)) return echec('Il ne tient pas ici : la roche est trop près.', forme(m, t.l, t.h));
  const autres = etat.meubles.filter((f) => f.id !== id && f.type !== 'tapis' && f.maisonId === null && Math.hypot(f.x - m.x, f.y - m.y) < 6);
  if (type !== 'tapis' && autres.some((f) => { const k = tailleMeuble(f); const c = forme(f, k.l * 0.92, k.h * 0.92); const moi = forme(m, t.l * 0.92, t.h * 0.92); return points.some((p) => contient(c, p)) || c.some((p) => contient(moi, p)); })) return echec('Un autre meuble est déjà là.', forme(m, t.l, t.h));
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
    if (!g || !Object.hasOwn(RESSOURCES, g.ressource)) return [];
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
  const projets = mt.projets.map((p) => {
    const l = resteDeRoche(etat, p.id) ?? [];
    const c = etat.simulation!.chantiers.find((x) => x.id === p.id);
    const part = l[0] && c ? Math.min(4, Math.floor((c.fait / l[0].heures) * 4 + 1e-6)) / 4 : 0;
    return { id: p.id, forme: p.forme, reste: l.map((x) => x.cases![0]!), ...(part > 0 && { front: { ...l[0]!.cases![0]!, part } }) };
  });
  const de = [carte, mt.creusees, mt.projets, projets.map((p) => p.front?.part ?? 0).join(), [...meubles.values()].join('/')];
  if (derniere?.de.every((x, i) => x === de[i])) return derniere.vue;
  const ciel = mt.creusees.filter((c) => c.forme === 'carriere');
  const galeries = mt.creusees.filter((c) => c.forme === 'galerie');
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
