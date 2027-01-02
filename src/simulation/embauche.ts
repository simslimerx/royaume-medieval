import { oublierSaZone } from './collecte';
import { laisserSaListe } from './listes-laissees';
import { metierCherche, trouve } from './avis';
import { JOURS_ANNEE } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { MEUBLES } from '../donnees/meubles';
import { type IdMetier, METIERS } from '../donnees/metiers';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { estCouverte, estFait } from './bati';
import { placesDuLit } from './meubles-riches';
import { maisonsPrises } from './familles-union';
import type { Personne, Plainte } from './contrat';
import type { Vie } from './lignee-etat';
import { ABRIS } from './donnees/chantiers';
import { ID_JOUEUR } from './donnees/depart';
import { ACCUEIL, CONTRAT, HABILETE_JOURNALIER, NOMS_JOURNALIERES, NOMS_JOURNALIERS, PLAINTES, TOUR, TOURS } from './donnees/embauche';
import { MAITRE } from './donnees/legendes';
import { attraitsDe } from './estime';
import { attraitDesMeubles } from './roles';
import { JOURNALIERS_ROCHE } from './donnees/montagne';
import { creuseDe, logementDe } from './roche';
import { BABILLARD } from './donnees/vocations';
import { aUnePorte } from './grille';
import { journalierUtile, prendreLaCuisine, tenirMetiers, voisinsDe } from './metiers';
import { type Monde, MINUTES_JOUR, nouvelId, remplacer, ajouterA, mettre } from './monde';
import { toutRendre } from './habits';
import { poserASol, rationsDe } from './stocks';
import { reserver } from './designation';
import { entrees } from './monde';
import { rejoindreEnVisite, trouverEntree } from './visites';
import { bouchesDesPetits } from './ages';
import { LIT_POUR_DEUX } from './donnees/lignee';

/**
 * Les ouvriers à sa solde, avant que des familles s'établissent (étape 4) : des journaliers de passage. Il en vient un quand le domaine peut
 * le loger et le nourrir ; il attend qu'on lui parle, s'engage, travaille, et s'en va si on le traite mal, après avoir prévenu.
 */

export const babillards = (etat: EtatJeu): EtatJeu['exterieurs'][number][] => etat.exterieurs.filter((e) => e.type === BABILLARD.type && estFait(etat, e.id));
/** Le babillard le plus proche d'un point, s'il est de sa zone. */
export function babillardDe(etat: EtatJeu, p: Vec): EtatJeu['exterieurs'][number] | null {
  let mieux: EtatJeu['exterieurs'][number] | null = null;
  let d: number = BABILLARD.zone;
  for (const b of babillards(etat)) {
    const e = Math.hypot(b.x - p.x, b.y - p.y);
    if (e <= d) [mieux, d] = [b, e];
  }
  return mieux;
}

/** Combien de gens peut-on loger : les lits faits sous un toit où l'on entre, une place par terre dans une maison qui n'en a pas, et les huttes. */
export function couchages(etat: EtatJeu): number {
  const lits = new Map<string, number>();
  const prises = maisonsPrises(etat);
  for (const f of etat.meubles) {
    const ou = MEUBLES[f.type]?.categorie === 'lit' && estFait(etat, f.id) ? logementDe(etat, f) : null;
    if (ou !== null) lits.set(ou, (lits.get(ou) ?? 0) + placesDuLit(f.type));
  }
  const maisons = etat.maisons.filter((h) => estCouverte(etat, h) && aUnePorte(h) && !prises.has(h.id)).reduce((n, h) => n + (lits.get(h.id) ?? 1), 0);
  const roche = creuseDe(etat).demeures.reduce((n, d) => n + (lits.get(d.id) ?? 1), 0);
  return maisons + roche + etat.exterieurs.filter((e) => Object.hasOwn(ABRIS, e.type) && estFait(etat, e.id)).length;
}
/** Combien de lits il leur faut : un couple partage un lit large, un petit de trois à sept ans en demande un. */
export function litsVoulus(m: Pick<Monde, 'sim' | 'etat'>, siens: number): number {
  const l = m.sim.lignee;
  if (!l) return siens;
  const large = l.conjoint !== undefined && m.etat.meubles.some((f) => MEUBLES[f.type]?.categorie === 'lit' && MEUBLES[f.type]!.l >= LIT_POUR_DEUX && estFait(m.etat, f.id));
  // Deux enfants de moins de douze ans dorment ensemble ; au berceau, ils n'ont pas de lit.
  const petits = l.enfants.filter((e) => m.sim.pas - e.ne >= 3 * JOURS_ANNEE * MINUTES_JOUR).length;
  return siens - (large ? 1 : 0) + Math.ceil(petits / 2);
}
/** Pour l'écran : les lits qu'il faut aux gens du joueur (un couple partage un grand lit), et ceux qui sont prêts dans une demeure sous la montagne, qui n'est pas une maison. */
export function comptesDeLits(etat: EtatJeu): { voulus: number; roche: number } {
  const sim = etat.simulation;
  if (!sim) return { voulus: 0, roche: 0 };
  const roche = etat.meubles.filter((f) => !f.maisonId && MEUBLES[f.type]?.categorie === 'lit' && estFait(etat, f.id) && logementDe(etat, f) !== null).reduce((n, f) => n + placesDuLit(f.type), 0);
  return { voulus: litsVoulus({ etat, sim: sim as unknown as Monde['sim'] }, sim.personnes.filter((p) => p.statut !== 'libre').length), roche };
}
export interface Attrait {
  /** Quelqu'un peut-il venir se présenter ? */
  pret: boolean;
  /** Lits ou huttes encore libres. */
  places: number;
  /** Jours de vivres pour tous, avec une bouche de plus. */
  vivres: number;
  /** Ce qu'il faut encore, en une phrase, ou quand quelqu'un pourrait venir. */
  phrase: string;
}
/** Jours de vivres qu'il faut pour chacun avant de prendre une bouche de plus. */
const vivresVoulus = (jour: number): number => {
  const d = jour % JOURS_ANNEE;
  return d <= ACCUEIL.tard ? ACCUEIL.vivres : Math.ceil(JOURS_ANNEE - d + ACCUEIL.soudure);
};
function attraitDe(m: Monde): Attrait {
  if (!m.sim.visiteurs) return { pret: false, places: 0, vivres: 0, phrase: '' };
  const voulus = vivresVoulus(m.jour);
  const siens = m.sim.personnes.filter((p) => p.statut !== 'libre').length;
  const places = couchages(m.etat) - litsVoulus(m, siens);
  const feu = m.sim.stocks.some((s) => s.genre === 'foyer');
  const vivres = m.sim.stocks.reduce((s, x) => s + rationsDe(x.contenu, feu), 0) / (siens + bouchesDesPetits(m.sim) + 1);
  const pret = places > 0 && vivres >= voulus && m.jour >= ACCUEIL.jour && m.climat.saison !== 'hiver';
  const phrase = places <= 0 ? 'Pour engager quelqu’un, il faut le loger : pose un lit de plus sous un toit, ou une hutte.'
    : vivres < voulus ? `Pour engager quelqu’un, il faut le nourrir : garde ${voulus} jours de vivres pour chacun, lui compris ; tu en as ${Math.floor(vivres)}.`
    : m.climat.saison === 'hiver' ? 'L’hiver, personne ne prend la route : quelqu’un viendra au printemps.'
    : m.sim.personnes.some((p) => p.venue && p.venue.etape !== 'repartir') ? 'Quelqu’un est là et cherche du travail : va lui parler.' : 'Tu peux loger et nourrir quelqu’un : un journalier se présentera bientôt.';
  return { pret, places: Math.max(0, places), vivres, phrase };
}
export { attraitDe };

const enPassage = (p: Personne): boolean => p.venue !== undefined && p.venue.etape !== 'repartir';
/** Le réglage est éteint : ceux qui étaient là d'une version d'essai reprennent la route, sans rien dire. */
export function congedierVisiteurs(m: Monde): void {
  m.sim.personnes.forEach((p, i) => {
    if (p.venue && p.venue.etape !== 'repartir') mettre(m.sim.personnes, i, { ...p, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, venue: { ...p.venue, etape: 'repartir', depuis: m.sim.pas } });
    else if (p.etal && p.etal.etape !== 'repartir') { const { halte: _halte, reduite: _reduite, ...e } = p.etal; mettre(m.sim.personnes, i, { ...p, chemin: [], etal: { ...e, etape: 'repartir', depuis: m.sim.pas } }); }
  });
}
/** Une fois par heure : un journalier se met-il en route ? */
export function accueillir(m: Monde): void {
  const [debut, fin] = ACCUEIL.heures;
  if (m.heure < debut || m.heure > fin || m.sim.personnes.some(enPassage)) return;
  const venus = m.sim.venus ?? { nombre: 0, pas: -Infinity, refus: 0 };
  const affiche = m.sim.avis?.some((a) => a.etat === 'affiche');
  // Ce qu'on dit du joueur au loin ; ordinaire, rien ne change.
  const v = m.sim.familles?.village;
  const vu = v ? attraitsDe(v.estime, v.reputation) : { metiers: 1, habilete: 1 };
  if (m.sim.pas - venus.pas < ((affiche ? ACCUEIL.ecartAvis : ACCUEIL.ecart + ACCUEIL.refus * Math.min(3, venus.refus ?? 0)) * MINUTES_JOUR) / (vu.metiers * attraitDesMeubles(m)) || !attraitDe(m).pret) return;
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  const entree = joueur && trouverEntree(m, joueur);
  // Compté comme laissé repartir tant qu'on ne l'engage pas.
  m.sim.venus = { nombre: venus.nombre + 1, pas: m.sim.pas, refus: (venus.refus ?? 0) + 1 };
  if (!joueur || !entree) return;
  const { graine } = m.etat.carte!;
  const passants: readonly IdMetier[] = TOURS[TOUR.voie];
  const roche = m.sim.montagne?.creusees.length ? [...JOURNALIERS_ROCHE, ...passants] : passants;
  // Le mithril et la runite font venir un maître forgeron.
  // Avec les vrais outils, un forgeron passe à son tour ; et tout de suite, si un outil de métal est commandé et qu'on n'en a pas.
  const forge = m.sim.outils?.commandes.some((c) => c.qualite !== 'bois') && !m.sim.personnes.some((p) => (p.metiers.forgeron ?? 0) >= 1);
  const metiers = m.sim.legendes || m.sim.outils ? [...roche, 'forgeron' as const] : roche;
  // Métiers du chapitre 4 : une fois sur deux la liste d'avant, une fois sur deux quelqu'un d'utile à ce que l'on possède. S'il n'y a personne d'utile, la liste encore.
  const [tour, un] = [Math.floor(venus.nombre / 2), venus.nombre % 2 === 1];
  const utile = m.sim.metiersNouveaux && un ? journalierUtile(m, tour) : null;
  const rang = !m.sim.metiersNouveaux ? venus.nombre : tour + (un ? Math.ceil(metiers.length / 2) : 0);
  // Un avis cloué qui cherche un métier passe avant tout : c'est le joueur qui l'a demandé. Refusé, l'avis reste, et un autre viendra.
  const vocation = metierCherche(m, venus.nombre) ?? (forge ? 'forgeron' : utile ?? metiers[rang % metiers.length]!);
  const pris = new Set(m.sim.personnes.map((p) => p.nom));
  const liste: readonly string[] = vocation === 'fileuse' ? NOMS_JOURNALIERES : NOMS_JOURNALIERS;
  const debutNom = Math.floor(hacher(graine, 911) * liste.length);
  const noms = liste.map((_, i) => liste[(debutNom + venus.nombre + i) % liste.length]!);
  ajouterA(m.sim.personnes, {
    id: nouvelId(m, 'journalier'), nom: noms.find((n) => !pris.has(n)) ?? noms[0]!, statut: 'libre', vocation, ordres: [], consignes: [], autonome: false, x: entree.x, y: entree.y,
    metiers: { paysan: HABILETE_JOURNALIER.terre, ...voisinsDe(vocation), [vocation]: vocation === 'forgeron' && m.sim.legendes ? MAITRE.habilete : HABILETE_JOURNALIER.metier * vu.habilete }, porte: {}, besoins: { faim: 0.1, sommeil: 0.1, froid: 0, repos: 0 }, moral: 0.6, regime: [], sante: 1,
    activite: { genre: 'oisif', etape: 'faire' }, chemin: [], venue: { etape: 'aller', sortie: entree, depuis: m.sim.pas },
  });
}

/** Une minute de quelqu'un qui arrive ou s'en va. `null` : il a quitté le pays. Rien pour qui attend : il vit comme tout le monde. */
export function passer(m: Monde, p: Personne, avancer: (p: Personne) => Personne): Personne | null {
  const v = p.venue!;
  const ecoule = (m.sim.pas - v.depuis) / 60;
  if (v.etape === 'aller') {
    const joueur = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
    const panneau = joueur && babillardDe(m.etat, joueur);
    const but = panneau ? { x: panneau.x, y: panneau.y, portee: 2.2 } : { x: joueur?.x ?? p.x, y: joueur?.y ?? p.y, portee: 2.5 };
    const r = rejoindreEnVisite(m, p, but, avancer);
    if (r !== 'arrive') return ecoule > ACCUEIL.attente ? { ...r, venue: { ...v, etape: 'repartir', depuis: m.sim.pas } } : r;
    return { ...p, chemin: [], venue: { ...v, etape: 'attendre', depuis: m.sim.pas, attente: { x: p.x, y: p.y } } };
  }
  const r = rejoindreEnVisite(m, p, { ...v.sortie, portee: 1.5 }, avancer);
  return r === 'arrive' || ecoule > 30 ? null : r;
}
/** Il a assez attendu : il reprend la route. */
export const seLasse = (m: Monde, p: Personne): boolean => p.venue?.etape === 'attendre' && m.sim.pas - p.venue.depuis > ACCUEIL.attente * 60;

/** Prend ce journalier à son service. Rend la raison si la première journée ne peut pas être payée. */
export function embaucher(m: Monde, p: Personne, salaire: number): string | null {
  if (salaire > m.sim.pieces) return 'Tu n’as pas de quoi payer sa première journée.';
  const { venue: _venue, ...reste } = p;
  const { pas } = m.sim;
  m.sim.pieces -= salaire;
  if (m.sim.venus) m.sim.venus = { nombre: m.sim.venus.nombre, pas: m.sim.venus.pas };
  remplacer(m.sim.personnes, { ...reste, statut: 'solde', autonome: true, contrat: { salaire, payeJusqua: pas + MINUTES_JOUR, depuis: pas, abrite: pas }, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] });
  trouve(m, p.metiers);
  if (m.sim.metiersNouveaux && p.vocation === 'cuisinier') prendreLaCuisine(m, p.id);
  return null;
}
/** Quitte la solde du joueur : rend ce qu'il porte et ce qu'on lui avait confié, et prend la route. */
export function sEnAller(m: Monde, p: Personne, motif: string): Personne {
  laisserSaListe(m, p);
  oublierSaZone(m, p);
  for (const t of m.sim.taches.filter((x) => x.pour === p.id)) remplacer(m.sim.taches, reserver(t, undefined));
  for (const [r, q] of entrees(p.porte)) poserASol(m, r, q, p.x, p.y);
  // Les habits et les bijoux que tu lui avais donnés sont à toi.
  toutRendre(m, p.id, p);
  if (m.sim.avis) m.sim.avis = m.sim.avis.map((a) => (a.pris.includes(p.id) ? { ...a, pris: a.pris.filter((x) => x !== p.id) } : a));
  if (m.sim.intendants) m.sim.intendants = Object.fromEntries(Object.entries(m.sim.intendants).filter(([, id]) => id !== p.id));
  const { contrat: _contrat, consignesEnAttente: _attente, refus: _refus, lit: _lit, litReserve: _litReserve, bougies: _bougies, ...reste } = p;
  const joueur = m.sim.personnes.find((q) => q.id === ID_JOUEUR) ?? p;
  return { ...reste, statut: 'libre', ordres: [], consignes: [], autonome: false, porte: {}, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, venue: { etape: 'repartir', sortie: trouverEntree(m, joueur) ?? { x: p.x, y: p.y }, depuis: m.sim.pas, motif } };
}

/** On le sait à son prénom, ou c'est écrit : le métier, lui, peut changer. */
export const estFemme = (p: Pick<Personne, 'nom'> & { vie?: Vie | undefined }): boolean => (p.vie?.sexe ? p.vie.sexe === 'femme' : (NOMS_JOURNALIERES as readonly string[]).includes(p.nom));
const motsDe = (p: Personne, raison: Plainte['raison']): { ouvrier: string; remede: string; depart: string } => ({ ...PLAINTES[raison], ...(estFemme(p) && PLAINTES[raison].elle) });
const abrite = (p: Personne): boolean => p.activite.genre === 'dormir' && p.activite.etape === 'faire' && (p.activite.meubleId !== undefined || p.activite.vers !== undefined);
/** De quoi se plaint-il ? Null : il est payé, nourri, logé et pas à bout. */
function griefDe(m: Monde, p: Personne): Plainte['raison'] | null {
  const c = p.contrat!;
  if (c.salaire > 0 && m.sim.pas - c.payeJusqua >= CONTRAT.retard * MINUTES_JOUR) return 'impaye';
  if (p.besoins.faim >= CONTRAT.faim) return 'faim';
  if (p.besoins.froid >= CONTRAT.froid) return 'froid';
  if (m.sim.pas - c.abrite >= (CONTRAT.sansToit + 0.5) * MINUTES_JOUR) return 'sans_toit';
  return p.sante < CONTRAT.sante || p.besoins.sommeil >= 0.97 ? 'epuise' : null;
}
/** Jours qui restent avant qu'il parte. */
export const joursAvantDepart = (m: Pick<Monde, 'sim'>, p: Personne): number => Math.max(0, CONTRAT.depart - (m.sim.pas - (p.contrat?.plainte?.depuis ?? m.sim.pas)) / MINUTES_JOUR);
/** Une fois par heure : la paie à l'aube, puis l'humeur de chacun. */
export function tenirLesContrats(m: Monde): void {
  if (m.sim.metiersNouveaux) tenirMetiers(m);
  m.sim.personnes.forEach((p0, i) => {
    let p = p0;
    if (!p.contrat || p.statut !== 'solde') return;
    let c = p.contrat;
    if (abrite(p)) c = { ...c, abrite: m.sim.pas };
    // Dû un jour après l'autre ; on rattrape les jours de retard dès qu'il y a de quoi.
    while (c.salaire > 0 && m.sim.pas >= c.payeJusqua && m.sim.pieces >= c.salaire) {
      m.sim.pieces -= c.salaire;
      c = { ...c, payeJusqua: c.payeJusqua + MINUTES_JOUR };
      p = { ...p, moral: Math.min(1, p.moral + CONTRAT.moralPaye) };
    }
    const raison = griefDe(m, { ...p, contrat: c });
    if (!raison) {
      const { plainte: _plainte, ...sain } = c;
      c = c.plainte ? sain : c;
    } else if (raison !== c.plainte?.raison) c = { ...c, plainte: { raison, depuis: c.plainte?.depuis ?? m.sim.pas } };
    p = c === p.contrat ? p : { ...p, contrat: c };
    // Au lit, à bout, il ne s'en va pas.
    if (c.plainte && p.alite === undefined && joursAvantDepart(m, p) <= 0) p = sEnAller(m, p, `${p.nom} s’en va : ${motsDe(p, c.plainte.raison).depart}.`);
    if (p !== p0) mettre(m.sim.personnes, i, p);
  });
}
/** Ce qu'il dit, prêt à afficher. */
export function phrasePlainte(m: Pick<Monde, 'sim'>, p: Personne): string | null {
  const plainte = p.contrat?.plainte;
  if (!plainte) return null;
  const n = Math.max(1, Math.ceil(joursAvantDepart(m, p)));
  const f = motsDe(p, plainte.raison);
  return `${p.nom} ${f.ouvrier} et travaille mal : ${f.remede}, ou ${estFemme(p) ? 'elle' : 'il'} partira dans ${n} jour${n > 1 ? 's' : ''}.`;
}
/** La même menace, en court : « Part demain : paie-le ». */
export function plainteEnCourt(m: Pick<Monde, 'sim'>, p: Personne): string {
  const n = Math.max(1, Math.ceil(joursAvantDepart(m, p)));
  const [il, e] = estFemme(p) ? ['elle', 'e'] : ['il', ''];
  const quoi = { impaye: e ? 'paie-la' : 'paie-le', faim: `${il} a faim`, froid: `${il} a froid`, sans_toit: 'sans lit', epuise: `épuisé${e}` }[p.contrat!.plainte!.raison];
  return `${n > 1 ? `Part dans ${n} jours` : 'Part demain'} : ${quoi}`;
}
/** Le nom d'un métier pour cette personne : « fileuse », « fileur ». Le personnage du joueur est un homme, quel que soit son nom, sauf s'il a choisi. */
export const metierPour = (x: IdMetier, p: Pick<Personne, 'id' | 'nom'> & { vie?: Vie | undefined }): string => {
  const { nom, elle, lui } = METIERS[x];
  return ((p.id !== ID_JOUEUR || p.vie?.sexe) && estFemme(p) ? elle : lui) ?? nom;
};
/** « Charpentier ». */
export const metierDit = (p: Pick<Personne, 'id' | 'nom' | 'vocation'> & { vie?: Vie | undefined }): string => {
  const n = metierPour(p.vocation, p);
  return n.charAt(0).toUpperCase() + n.slice(1);
};
