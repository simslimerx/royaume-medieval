import type { EtatJeu } from '../jeu/contrat';
import { sauvageDe } from '../modele';
import type { Vec } from '../rendu/contrat';
import type { ActionRecolte } from './actions';
import type { Alerte } from './alertes';
import type { EspecePiegee, GenreTache, Tache } from './contrat';
import { type Designation, type Neuve, ajouterTache, preparer } from './designation';
import { alertesChasse, tenirChasse } from './chasse';
import { ENTRETIEN } from './donnees/usure';
import { BRAS_REPARATION } from './donnees/vieillir';
import { COLLETS, PECHE } from './donnees/peche';
import { ID_JOUEUR } from './donnees/depart';
import { SOURCES, TRAVAUX } from './donnees/travaux';
import { vigueur } from './gens';
import { caseLibre, grilleDe } from './grille';
import { aDuFeu, lire, quantiteDe } from './lecture';
import { trouverOu } from './lieux';
import { MINUTES_JOUR, type Monde, ouvrir, parEtat } from './monde';
import { type Berge, bergeSous, blocageDePeche, passerPeche, pecher, preparerPeche, refusDePecher, recetteTenue, travailDePeche, trouverBerge } from './peche';
import { blocageDeCollet, bonnePlace, colletPres, passerCollets, preparerCollet, tendre, travailDeCollet } from './pieges';
import { type Travail, habilete, raisonBlocage, travailDe } from './travaux';
import { type AReparer, type VueTempete, type VueToit, aReparer as reparations, blocageDeReparation, degatsDe, etatToit as toitDe, feuDeToitDe, type VueFeuDeToit, passerUsure, preparerReparation, reparer, tempeteDe, travailDeReparation } from './usure';

/** Le lien entre les tâches et la pêche, les collets, les réparations ; et tout ce que l'écran en lit. */

export type GenreNature = Extract<GenreTache, 'pecher' | 'poser_collet' | 'relever_collet' | 'reparer'>;
const GENRES: readonly GenreTache[] = ['pecher', 'poser_collet', 'relever_collet', 'reparer'];
export const deNature = <T extends { genre: string }>(t: T): t is T & { genre: GenreNature } => (GENRES as readonly string[]).includes(t.genre);

export function preparerNature(etat: EtatJeu, d: Extract<Designation, { genre: GenreNature }>): Neuve | { raison: string; zone?: Vec[] } {
  return d.genre === 'pecher' ? preparerPeche(etat, d) : d.genre === 'reparer' ? preparerReparation(etat, d) : preparerCollet(etat, d);
}
export function travailNature(m: Monde, t: Tache): Travail {
  const place = t.genre === 'pecher' ? travailDePeche(m, t) : t.genre === 'reparer' ? travailDeReparation(m, t) : travailDeCollet(m, t);
  return { cle: `t:${t.id}`, genre: t.genre, priorite: t.priorite, portee: t.rayon + (t.genre === 'pecher' ? 0.7 : 1.2), ensemble: TRAVAUX[t.genre].ensemble, ...(t.pour !== undefined && { pour: t.pour }), ...(t.genre !== 'reparer' && t.genre !== 'poser_collet' && { nourrit: true }), ...(m.sim.demeures && t.objetId?.startsWith('toit:') && { ouvrage: 'entretenir_maison' as const, ensemble: BRAS_REPARATION }), ...place };
}
export function ouvrerNature(m: Monde, t: Tache, heures: number): boolean {
  return t.genre === 'pecher' ? pecher(m, t, heures) : t.genre === 'reparer' ? reparer(m, t, heures) : tendre(m, t, heures);
}
export function blocageNature(m: Monde, t: Tache | undefined): string | null {
  return !t ? null : t.genre === 'pecher' ? blocageDePeche(m) : t.genre === 'reparer' ? blocageDeReparation(m, t) : t.genre === 'poser_collet' || t.genre === 'relever_collet' ? blocageDeCollet(m, t) : null;
}
/** Une heure de plus. Rien si les réglages sont éteints. */
export function passerNature(m: Monde): void {
  if (m.sim.peche) {
    passerPeche(m);
    passerCollets(m);
  }
  if (m.sim.usure) passerUsure(m);
  // Personne n'a jamais chassé ici : rien ne se calcule.
  if (m.sim.chasse) tenirChasse(m);
}

// ───────────── Ce qu'on touche ─────────────

function action(m: Monde, id: ActionRecolte['id'], nom: string, d: Extract<Designation, { genre: GenreNature }>): ActionRecolte {
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR)!;
  const n = preparer(m.etat, d);
  if ('raison' in n) return { id, nom, demande: d, possible: false, raison: n.raison, donne: [], heures: 0 };
  const la = m.sim.taches.find((t) => t.genre === n.genre && (n.objetId !== undefined ? t.objetId === n.objetId : Math.hypot(t.x - n.x, t.y - n.y) < COLLETS.ecart));
  const essai = ouvrir(m.etat);
  const t = travailDe(essai, `t:${la?.id ?? ajouterTache(essai, n, 2)}`)!;
  const raison = raisonBlocage(essai, t, ID_JOUEUR);
  const facon = n.genre === 'pecher' && !m.sim.peche!.ligne ? PECHE.facon : n.genre === 'poser_collet' && m.sim.peche!.prets < 1 ? COLLETS.facon : 0;
  return { id, nom, demande: d, possible: !raison, ...(raison && { raison }), donne: Object.entries(n.produit) as ActionRecolte['donne'][number][], heures: (n.heures - (la?.fait ?? 0) + facon) / (habilete(joueur, t) * vigueur(joueur)), ...(la && { tacheId: la.id, avancement: la.fait / la.heures }) };
}
/** Ce que la pêche et les collets ajoutent à `actionsSur`. Vide tant que le réglage est éteint. */
export function actionsNature(m: Monde, cible: { point: Vec } | { sauvageId: string }): ActionRecolte[] {
  if (!m.sim.peche || m.sim.seulement) return [];
  const s = 'sauvageId' in cible ? sauvageDe(m.etat, cible.sauvageId) : null;
  if ('sauvageId' in cible && (!s || s.type === 'roseaux' || !Object.hasOwn(SOURCES, s.type))) return [];
  const point = 'point' in cible ? cible.point : (caseLibre(grilleDe(m.etat), s!, 2) ?? s!);
  const c = colletPres(m.etat, point, 1.2);
  if (c) return [action(m, 'collet', c.prise ? 'Relever le collet' : c.detendu ? 'Remettre le collet' : 'Enlever le collet', { genre: 'relever_collet', colletId: c.id })];
  const res: ActionRecolte[] = [];
  if ('point' in cible && bergeSous(m.etat, point)) res.push(action(m, 'pecher', 'Pêcher à la ligne', { genre: 'pecher', point }));
  if (bonnePlace(m.etat, point)) res.push(action(m, 'collet', 'Poser un collet', { genre: 'poser_collet', point }));
  return res;
}

// ───────────── Conseils et alertes ─────────────

/**
 * Le geste facile à conseiller à qui manque de vivres : pêcher, ou tendre un collet. Null : réglage éteint, ou rien à faire de ce côté.
 * `dire` se met au milieu d'une phrase (« …, pêche à la ligne en tenant le doigt sur la berge »).
 */
export function conseilFacile(m: Monde): { dire: string; ou: Vec } | null {
  const s = m.sim.peche;
  // Poisson et lapin se mangent cuits.
  if (!s || !aDuFeu(m.etat)) return null;
  const b = trouverBerge(m.etat);
  if (b && !refusDePecher(m)) return { dire: s.ligne || recetteTenue(m, PECHE.recettes) ? 'pêche à la ligne en tenant le doigt sur la berge' : 'coupe de l’osier au bord de l’eau, puis pêche à la ligne', ou: b.pied };
  const herbes = s.collets.length < 3 && (s.prets > 0 || recetteTenue(m, COLLETS.recettes)) ? trouverOu(m.etat, 'paille') : null;
  return herbes && bonnePlace(m.etat, herbes) ? { dire: 'pose un collet en tenant le doigt sur des herbes hautes', ou: { x: herbes.x, y: herbes.y } } : null;
}
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
/** Les alertes de la pêche, des collets et de l'usure, à la suite des autres. */
export function alertesNature(m: Monde): Alerte[] {
  const res: Alerte[] = [];
  const prise = m.sim.peche?.collets.find((c) => c.prise);
  if (prise) res.push({ id: 'collet', niveau: 'info', phrase: `Un ${prise.prise!.espece === 'lapin' ? 'lapin' : 'lièvre'} est pris dans ton collet : relève-le d’ici ${jours(Math.max(1, Math.ceil(COLLETS.renard - (m.sim.pas - prise.prise!.pas) / MINUTES_JOUR)))}, avant le renard.`, ou: { x: prise.x, y: prise.y } });
  if (m.sim.peche && !aDuFeu(m.etat)) {
    const n = quantiteDe(m.etat, 'poisson') + quantiteDe(m.etat, 'viande');
    if (n > 0.1 && quantiteDe(m.etat, 'poisson') <= 1 && quantiteDe(m.etat, 'viande') <= 1) res.push({ id: 'cuire', niveau: 'attention', phrase: 'Ton poisson et ta viande se mangent cuits et se gardent peu : pose un foyer.' });
  }
  if (m.sim.chasse) res.push(...alertesChasse(m));
  if (!m.sim.usure) return res;
  const t = tempeteDe(m);
  if (t) res.push({ id: 'tempete', niveau: t.phase === 'en_cours' ? 'attention' : 'info', phrase: t.phrase });
  const feu = feuDeToitDe(m);
  if (feu) res.push({ id: 'feu_de_toit', niveau: feu.eteint ? 'info' : 'attention', phrase: feu.phrase, ou: feu.ou });
  for (const r of reparations(m)) {
    // Pendant qu'on l'éteint, on ne parle pas encore de réparer.
    if (!r.presse || r.tacheId !== undefined || (feu && !feu.eteint && r.maisonId === feu.maisonId)) continue;
    if (r.murs) { res.push({ id: `reparer:${r.id}`, niveau: r.murs === 'patinee' ? 'info' : 'attention', phrase: `${r.phrase} ${r.raison ?? 'Touche-la pour la réparer.'}`, cause: r.murs, ou: r.ou }); continue; }
    const quoi = r.raison ? r.raison.charAt(0).toLowerCase() + r.raison.slice(1) : r.genre === 'toit' ? 'quelques heures suffisent pour le remettre à neuf.' : r.traceId !== undefined ? 'redresse-la.' : 'redresse-le.';
    res.push({ id: `reparer:${r.id}`, niveau: r.genre === 'toit' && r.etat < ENTRETIEN.gene ? 'attention' : 'info', phrase: `${r.phrase.slice(0, -1)} : ${quoi}`, ou: r.ou });
  }
  return res;
}

// ───────────── Lectures de l'écran et du dessin (gardées dans `lectures.ts`) ─────────────

export interface VueCollet {
  id: string;
  x: number;
  y: number;
  /** Comme `EtatCollet` du dessin. */
  etat: 'tendu' | 'pris' | 'detendu';
  /** Ce qu'il tient : à dessiner au sol, sous le nœud. */
  prise?: EspecePiegee;
  /** Déjà en route pour le relever. */
  tacheId?: string;
}
export const collets = (etat: EtatJeu): VueCollet[] => {
  const m = lire(etat);
  return (m?.sim.peche?.collets ?? []).map((c) => {
    const t = m!.sim.taches.find((x) => x.genre === 'relever_collet' && x.objetId === c.id);
    return { id: c.id, x: c.x, y: c.y, etat: c.prise ? 'pris' as const : c.detendu ? 'detendu' as const : 'tendu' as const, ...(c.prise && { prise: c.prise.espece }), ...(t && { tacheId: t.id }) };
  });
};
/** Lapins pris il y a peu, par groupe du décor (`AnimalSauvage.id`) : le moteur en dessine autant de moins. */
export function lapinsPris(etat: EtatJeu): Readonly<Record<string, number>> {
  const res: Record<string, number> = {};
  const { simulation: sim } = etat;
  for (const c of sim?.peche?.coins ?? []) if (c.groupe && sim!.pas - c.pas < COLLETS.decor * MINUTES_JOUR) res[c.groupe] = (res[c.groupe] ?? 0) + 1;
  return res;
}
export interface VuePeche {
  /** Part d'usage de la ligne, 0..1 ; absente : il n'en a pas. */
  ligne?: number;
  /** Collets faits et pas encore posés. */
  prets: number;
  poses: number;
  /** Pourquoi rien ne mord ; absent : cela mord. */
  raison?: string;
  /** La berge à montrer, la plus proche de chez soi. */
  berge?: Berge;
}
/** Où en sont la ligne et les collets ; null tant que le réglage est éteint. */
export function peche(etat: EtatJeu): VuePeche | null {
  const m = lire(etat);
  const s = m?.sim.peche;
  if (!m || !s) return null;
  const [raison, berge] = [refusDePecher(m), trouverBerge(m.etat)];
  return { ...(s.ligne && { ligne: s.ligne.usure / PECHE.duree }), prets: s.prets, poses: s.collets.length, ...(raison && { raison }), ...(berge && { berge }) };
}
/** Qui pêche en ce moment, et où tombe sa ligne : pour dessiner le fil et le bouchon. */
export function lignesTendues(etat: EtatJeu): { personneId: string; eau: Vec }[] {
  const m = lire(etat);
  return m?.sim.peche?.ligne ? m.sim.personnes.flatMap((p) => {
    const t = p.activite.genre === 'travailler' && p.activite.etape === 'faire' && !p.chemin.length ? m.sim.taches.find((x) => `t:${x.id}` === p.activite.cle && x.genre === 'pecher') : undefined;
    return t?.vers && Math.hypot(p.x - t.x, p.y - t.y) < 1.5 ? [{ personneId: p.id, eau: t.vers }] : [];
  }) : [];
}
export const etatToit = (etat: EtatJeu, maisonId: string): VueToit | null => ((m) => m && toitDe(m, maisonId))(lire(etat));
export const aReparer = parEtat((etat: EtatJeu): readonly AReparer[] => ((m) => (m ? reparations(m) : []))(lire(etat)));
export const degats = (etat: EtatJeu) => ((m) => (m ? degatsDe(m) : []))(lire(etat));
export const tempete = (etat: EtatJeu): VueTempete | null => ((m) => m && tempeteDe(m))(lire(etat));
/** Un petit feu dans un toit, tant qu'on l'éteint et quelques heures après. `part` glisse entre deux minutes. */
export const feuDeToit = (etat: EtatJeu): VueFeuDeToit | null => ((m) => m && feuDeToitDe(m, (etat.horloge.heure * 60 + 1e-6) % 1))(lire(etat));
/** Une clôture légère qui penche, 0..1 (1 : bien droite). 1 aussi quand le réglage est éteint. */
export const etatCloture = (etat: EtatJeu, traceId: string): number => etat.simulation?.usure?.clotures.find((c) => c.id === traceId)?.etat ?? 1;
