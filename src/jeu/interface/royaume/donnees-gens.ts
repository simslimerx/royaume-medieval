import { METIERS } from '../../../donnees/metiers';
import { parIdentifiant } from '../../../modele/index-spatial';
import type { Vec } from '../../../rendu/contrat';
import type { Personne as Apparence } from '../../../rendu/personnages';
import { PLAINTES } from '../../../simulation/donnees/embauche';
import { auFeminin } from '../vivres';
import { type ListeLaissee, type Pastille, collecteSeul, partSansRienFaire, sesTravaux, veutFabriquer, BABILLARD, type Consigne, type GenreTravail, ID_JOUEUR, TRAVAUX, type VueAvis, attrait, babillard, ceQuOnDoit, engager, estFait, gens, lireAuVillage, lireMal, nomDuLieu, pieces } from '../lectures';
import type { EtatJeu } from '../../contrat';
import { nomDe, royaumeVivant } from './donnees';
import { lieuDeTravail } from './donnees-lieux';

/** Ce que montre l'onglet Gens, tiré de la simulation, sans DOM. */

export interface Candidat {
  id: string;
  nom: string;
  metier: string;
  phrase: string;
  /** Il attend qu'on lui parle ; sinon il est encore en chemin. */
  attend: boolean;
  /** Trop loin pour s'entendre : le personnage ira lui parler. */
  loin: boolean;
  /** Le personnage est déjà en route pour l'engager. */
  enRoute: boolean;
  /** Pourquoi on ne peut pas l'engager. */
  raison?: string;
  /** Ce que gagne d'ordinaire quelqu'un de ce métier. */
  habituel: number;
  personne: Apparence;
  femme: boolean;
  ou: Vec;
}
export interface Ouvrier {
  /** Part de son temps où il ne fait rien, de 0 à 100 ; absent : on ne le sait pas encore. */
  rien?: number;
  id: string;
  nom: string;
  salaire: number;
  /** « Payé jusqu'à demain ». */
  paie: string;
  /** Pièces qu'on lui doit. */
  du: number;
  plainte?: string;
  /** Ce dont il se plaint, et les jours qui restent avant qu'il parte. */
  souci?: { raison: keyof typeof PLAINTES; jours: number };
  /** On en parle au féminin. */
  femme: boolean;
  /** Où il dort ; absent : pas de lit à lui. */
  lit?: string;
  /** Où il travaille en ce moment : « La Grande Halle », ou « Dehors ». Absent : il ne travaille pas. */
  travaille?: string;
  aPortee: boolean;
  ou: Vec;
  /** Des ordres l'attendent, qu'il n'a pas entendus. */
  attend: boolean;
  autonome: boolean;
  /** Il fabrique ce qui manque aux entrepôts. */
  fabrique: boolean;
  /** Il va ramasser dehors ce qui manque, quand il n'a rien de mieux à faire. */
  collecte: boolean;
  consignes: readonly Consigne[];
  /** Où en est chacun de ses travaux, dans le même ordre : une couleur, et sa phrase. */
  suivi: readonly Pastille[];
  /** Prêté à une famille, pour tant de jours encore. */
  prete?: { chez: string; jours: number };
  /** Conjoint, enfant ou ancien : ni salaire, ni renvoi. */
  proche?: string;
}
export interface Panneau {
  id: string;
  nom: string;
  bati: boolean;
  avis: VueAvis[];
  aClouer: number;
  intendant?: string;
  ou: Vec;
}
export interface VueGens {
  /** Faux avant que l'on puisse engager. */
  ouvert: boolean;
  accueil?: { phrase: string; places: number };
  candidats: Candidat[];
  ouvriers: Ouvrier[];
  /** Les listes de ceux qui sont partis. */
  laissees: readonly ListeLaissee[];
  parJour: number;
  pieces: number;
  panneaux: Panneau[];
  joueur?: Vec;
  /** Ceux qui ont pris froid, toi compris : « Un rhume, encore 3 jours », et ce qui les guérirait plus vite. */
  maux: Readonly<Record<string, { phrase: string; conseil: string }>>;
}

const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
const direPaie = (salaire: number, payes: number, du: number): string =>
  !salaire ? 'Nourri et logé' : du ? `Tu lui dois ${du} pièces` : payes > 1 ? `Payé pour encore ${jours(payes)}` : payes === 1 ? 'Payé jusqu’à demain' : 'Payé pour aujourd’hui';

/** Le personnage va-t-il lui parler pour l'engager ? */
export const vaEngager = (etat: EtatJeu, id: string): boolean => !!etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.some((o) => o.personneId === id && o.embauche);

export function lireGens(etat: EtatJeu): VueGens | null {
  const sim = etat.simulation;
  if (!sim || !royaumeVivant(etat)) return null;
  const accueil = attrait(etat);
  const tous = gens(etat);
  const parId = new Map(sim.personnes.map((p) => [p.id, p]));
  const candidats = tous.filter((g) => g.venue === 'attendre' || g.venue === 'aller').map((g): Candidat => {
    // La simulation dit elle-même si l'on peut l'engager : on essaie, sans garder le résultat.
    const essai = engager(etat, g.id, { aller: true });
    return { id: g.id, nom: g.nom, metier: g.metier, phrase: g.phrase, attend: g.venue === 'attendre', loin: /^Ton personnage va parler/.test((essai.ok && essai.avis) || ''), enRoute: vaEngager(etat, g.id), ...(!essai.ok && { raison: essai.raison }), habituel: METIERS[g.vocation].salaire, personne: g.personne, femme: auFeminin(etat, g.id), ou: { x: g.x, y: g.y } };
  });
  const bras = lireAuVillage(etat)?.bras;
  const prete = bras?.etape === 'la' ? sim.familles?.village?.bras?.personne : undefined;
  const ouvriers = tous.flatMap((g): Ouvrier[] => {
    const p = parId.get(g.id)!;
    if (g.statut !== 'solde') return [];
    const du = ceQuOnDoit(etat, g.id);
    const salaire = g.contrat?.salaire ?? 0;
    const lit = p.lit !== undefined ? parIdentifiant(etat.meubles).get(p.lit) : undefined;
    const abri = lit?.maisonId ? nomDe(etat, lit.maisonId) : p.lit !== undefined && etat.exterieurs.some((x) => x.id === p.lit) ? nomDe(etat, p.lit) : undefined;
    const ou = lieuDeTravail(etat, p);
    const rien = partSansRienFaire(p);
    return [{ id: g.id, nom: g.nom, ...(rien !== null && { rien }), ...(ou !== null && { travaille: ou ? nomDuLieu(etat, ou.cle) : 'Dehors' }), salaire, paie: direPaie(salaire, g.contrat?.payes ?? 0, du), du, femme: auFeminin(etat, g.id), ...(g.contrat?.plainte && { plainte: g.contrat.plainte }), ...(p.contrat?.plainte && g.contrat?.plainte && (du || p.contrat.plainte.raison !== 'impaye') && { souci: { raison: p.contrat.plainte.raison, jours: Number(/dans (\d+) jour/.exec(g.contrat.plainte)?.[1] ?? 1) } }), ...(abri && { lit: abri }), aPortee: g.aPortee, ou: { x: g.x, y: g.y }, attend: g.enAttente, autonome: p.autonome, fabrique: veutFabriquer(etat, g.id), collecte: collecteSeul(sim, p), suivi: sesTravaux(etat, g.id), consignes: p.consignesEnAttente?.liste ?? g.consignes, ...(g.id === prete && { prete: { chez: bras!.nom, jours: bras!.jours } }), ...((p.parente || !p.contrat) && { proche: p.parente?.conjoint === ID_JOUEUR ? 'Ton conjoint' : p.parente?.parents?.includes(ID_JOUEUR) ? 'Ton enfant' : 'De ta maison' }) }];
  });
  const panneaux = etat.exterieurs.filter((e) => e.type === BABILLARD.type);
  const moi = tous.find((g) => g.id === ID_JOUEUR);
  return {
    ouvert: !!accueil, ...(accueil && { accueil: { phrase: accueil.phrase, places: accueil.places } }), candidats, ouvriers, laissees: sim.listesLaissees ?? [], parJour: ouvriers.reduce((s, x) => s + x.salaire, 0), pieces: Math.floor(pieces(etat)),
    panneaux: panneaux.map((e, i): Panneau => ({ id: e.id, nom: panneaux.length > 1 ? `Babillard ${i + 1}` : 'Babillard', bati: estFait(etat, e.id), ...babillard(etat, e.id), ou: { x: e.x, y: e.y } })),
    maux: Object.fromEntries(tous.flatMap((g) => { const mal = g.statut === 'libre' ? null : lireMal(etat, g.id); return mal ? [[g.id, mal] as const] : []; })),
    ...(moi && { joueur: { x: moi.x, y: moi.y } }),
  };
}

/** « Abattre un arbre, porter à la réserve ». */
export const direTravaux = (travaux: readonly GenreTravail[]): string => travaux.map((t, i) => (i ? TRAVAUX[t].nom.toLowerCase() : TRAVAUX[t].nom)).join(', ');
