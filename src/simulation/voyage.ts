import { sansBesoins } from './triche-etat';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Contenu, Ordre, Personne, Stock } from './contrat';
import { CAPACITE_PORTAGE, FROIDEUR_FEU, RATIONS_MIN_REPAS, ROUTE, SEUILS } from './donnees/besoins';
import { ID_JOUEUR } from './donnees/depart';
import { NOURRITURE } from './donnees/ressources';
import { partDuLait, sansLait } from './fours';
import type { IdRessource } from '../donnees/ressources';
import { lieuVise } from './niveaux-marche';
import { type Monde, RIEN, changer, entrees, estVide, froideur, quantite } from './monde';
import { ordreActif } from './ordres';
import { herbesPendues } from './rangement';
import { chargeDe, estNourriture, poidsDe, rationsDe, rationsUnite, stockDe } from './stocks';
import { beteDe } from './attelage';
import { condamne, estInaccessible, travailDe } from './travaux';

/**
 * Le voyage : un endroit lointain que le joueur a donné. Un besoin l'interrompt sans l'effacer (`Personne.voyage`), et il repart de lui-même.
 * En route, on ne fait un détour que de `ROUTE.pres` mètres pour un lit ou un feu, sinon on dort sur place ; on mange ce que l'on porte ; sans
 * vivres, on ne rentre que si la réserve est plus proche que le but, et l'on emporte alors de quoi finir la route.
 * Avant une longue route, on passe à la réserve si elle est tout près (`vivresAuDepart`). Le cheval que l'on montait attend là où l'on s'arrête.
 * La même règle vaut pour un ordre direct dont l'ouvrage est au loin : l'ordre, lui, reste déjà dans la file.
 */

const ecart = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Envoyé par `allerA`, et non par un ordre. */
export const promene = (p: Personne): boolean => p.activite.genre === 'se_deplacer' && p.activite.ordre === undefined;
/** Là où le joueur l'a envoyé du doigt, qu'il marche ou qu'un besoin l'arrête. */
export function butDuVoyage(p: Personne): Personne['voyage'] {
  const { lieu } = p.activite;
  if (!promene(p) || !lieu) return p.voyage;
  const etage = lieuVise(p.activite);
  return { x: lieu.x, y: lieu.y, ...(etage !== undefined && { etage }), depuis: 0, ...(p.activite.dit && { dit: true as const }) };
}
/** Un besoin l'arrête en chemin : il retient où il allait. */
export const retenir = (m: Monde, p: Personne): Pick<Personne, 'voyage'> => {
  const v = promene(p) ? butDuVoyage(p) : undefined;
  return v ? { voyage: { ...v, depuis: m.sim.pas } } : {};
};
export const sansVoyage = ({ voyage: _voyage, ...p }: Personne): Personne => p;

export function lieuDeLOrdre(m: Monde, p: Personne, o: Ordre): Vec | null {
  if (o.genre === 'manger' || o.genre === 'dormir') return null;
  if (o.genre === 'prevenir') return m.sim.personnes.find((q) => q.id === o.personneId) ?? null;
  if (o.genre === 'porter') return stockDe(m, quantite(p.porte, o.ressource!) > RIEN ? o.vers : o.de) ?? null;
  return o.lieu ?? (o.cle !== undefined ? travailDe(m, o.cle) : null);
}
/** Le but de sa route : l'endroit touché, ou l'ouvrage lointain d'un ordre direct. Null : il est à ses affaires, chez lui. */
export function enRoute(m: Monde, p: Personne): Vec | null {
  const v = butDuVoyage(p);
  if (v) return v;
  const o = ordreActif(p);
  const la = o ? lieuDeLOrdre(m, p, o) : null;
  return la && ecart(la, p) > ROUTE.pres ? la : null;
}
/** Un lit, un feu, une réserve assez proche pour s'y arrêter sans défaire le voyage. */
export const aCote = (p: Vec, la: Vec): boolean => ecart(p, la) <= ROUTE.pres;
/** Il a de quoi faire un repas sur lui. */
export const aDesVivres = (p: Personne): boolean => rationsDe(p.porte, false) >= RATIONS_MIN_REPAS;
/** Sans vivres sur lui : il ne rentre manger que s'il a vraiment faim, que la réserve est plus proche que le but, et qu'il y trouvera de quoi repartir. */
export const vautLeRetour = (p: Personne, but: Vec, reserve: Stock): boolean => p.besoins.faim >= ROUTE.faim && ecart(p, reserve) < ecart(p, but) && rationsDe(reserve.contenu, false) >= RATIONS_MIN_REPAS;
/** Trop loin pour y aller dormir ou y passer en voisin. En voyage, on ne fait pas ce détour ; sinon, il est loin de chez lui. */
export const horsDePortee = (m: Monde, p: Personne, la: Vec): boolean => ecart(p, la) > (enRoute(m, p) ? ROUTE.pres : p.besoins.sommeil >= SEUILS.sommeil ? ROUTE.epuise : ROUTE.chez);
/** En train de rentrer manger, loin : il lui faut dormir et boire en chemin. */
export function rentreManger(m: Monde, p: Personne): boolean {
  const a = p.activite;
  const s = a.genre === 'manger' && a.etape === 'aller' ? stockDe(m, a.de) : undefined;
  return !!s && horsDePortee(m, p, s);
}
/**
 * Un besoin l'emmène chercher aussi loin qu'il faut : sa réserve, son feu, l'eau ; l'hiver, son lit. Pas en plein voyage, où l'on ne quitte sa route
 * que pour rentrer manger. Aux beaux jours, si le chemin de son lit est long, il dort sur son ouvrage ; et tant que la faim ne le presse pas, il y reste.
 */
export function vaAuLoin(m: Monde, p: Personne): boolean {
  const a = p.activite;
  if (rentreManger(m, p)) return true;
  if (!BESOINS.has(a.genre) || enRoute(m, p)) return false;
  if (a.genre === 'dormir') return froideur(m) >= FROIDEUR_FEU;
  const s = a.genre === 'manger' ? stockDe(m, a.de) : undefined;
  return !s || presse(p, s);
}
/** Ce qu'il porte et ce qu'il peut encore jeûner suffisent tout juste à rejoindre cette réserve. */
const presse = (p: Personne, s: Vec): boolean => rationsDe(p.porte, false) + Math.max(0, ROUTE.creux - p.besoins.faim) / ROUTE.parJour <= (ecart(p, s) * ROUTE.detours) / ROUTE.jour;
/** Il n'y va pas : tout a échoué, ou seulement la recherche courte, mais la faim peut attendre. */
export const passeSonTour = (m: Monde, p: Personne, s: Stock): boolean => (presse(p, s) || enRoute(m, p) || horsDePortee(m, p, s) ? condamne(m, s.id) : estInaccessible(m, s.id));
/**
 * Loin de cette réserve, il est temps de rentrer. Sans ouvrage et avec des vivres de route : dès qu'il ne lui reste que de quoi manger au retour.
 * Sinon, ce qu'il porte et ce qu'il peut encore jeûner comptent ensemble : ne rien porter ne suffit pas, il faut que la faim le presse vraiment.
 */
export function tempsDeRentrer(m: Monde, p: Personne, s: Stock): boolean {
  if (!horsDePortee(m, p, s)) return false;
  return p.vivres && p.activite.cle === undefined ? rationsDe(p.porte, false) <= ecart(p, s) / ROUTE.jour + ROUTE.marge : presse(p, s);
}
/** Loin de toute réserve où manger, sans vivres sur lui et sans être en train de rentrer. La plus proche ; null : il s'en tire. */
export function loinDeSesVivres(m: Monde, p: Personne): Stock | null {
  if (p.statut === 'libre' || p.besoins.faim < ROUTE.faim || aDesVivres(p) || rentreManger(m, p)) return null;
  let mieux: Stock | null = null;
  let d = Infinity;
  for (const s of m.sim.stocks) {
    const e = ecart(p, s);
    if (e < d && s.genre !== 'foyer' && rationsDe(s.contenu, true) >= RATIONS_MIN_REPAS) [mieux, d] = [s, e];
  }
  return d > ROUTE.chez ? mieux : null;
}
/** Ce qu'il emporte d'une réserve pour la route : l'aller, un jour sur place et le retour, sauf si une réserve l'attend là-bas ; ce qui se mange sans feu, sans prendre la part des autres. */
export function vivresDeRoute(m: Monde, p: Personne, recu: Stock): Contenu {
  const s = { ...recu, contenu: sansLait(recu.contenu, partDuLait(m, p)) };
  const but = enRoute(m, p);
  if (!but || aCote(p, but)) return {};
  const bouches = Math.max(1, m.sim.personnes.filter((q) => q.statut !== 'libre').length);
  const trajets = m.sim.stocks.some((x) => x.genre !== 'foyer' && ecart(x, but) <= ROUTE.chez && rationsDe(x.contenu, false) >= RATIONS_MIN_REPAS) ? 1 : 2;
  let reste = Math.min((trajets * ecart(p, but)) / ROUTE.jour + ROUTE.avance - rationsDe(p.porte, false), rationsDe(s.contenu, false) / bouches);
  let place = CAPACITE_PORTAGE - chargeDe(p.porte);
  let pris: Contenu = {};
  // Le plus nourrissant pour son poids d'abord.
  const choix = (Object.keys(NOURRITURE) as IdRessource[]).filter((r) => quantite(s.contenu, r) > RIEN && rationsUnite(r, false) > 0).sort((a, b) => rationsUnite(b, false) / poidsDe(b) - rationsUnite(a, false) / poidsDe(a));
  for (const r of choix) {
    const q = Math.min(quantite(s.contenu, r), reste / rationsUnite(r, false), place / poidsDe(r));
    if (q <= RIEN) continue;
    pris = changer(pris, r, q);
    reste -= q * rationsUnite(r, false);
    place -= q * poidsDe(r);
  }
  return entrees(pris).length ? pris : {};
}

/** La réserve où passer avant une longue route vers `but` : tout près, avec de quoi emporter. Null : il part comme il est. */
export function vivresAuDepart(m: Monde, p: Personne, but: Vec): Stock | null {
  const l = ecart(p, but);
  if (l < ROUTE.long || p.statut === 'libre' || sansBesoins(m.sim, p) || p.etage !== undefined || p.echelle) return null;
  const q: Personne = { ...p, activite: { genre: 'oisif', etape: 'faire' }, voyage: { x: but.x, y: but.y, depuis: 0 } };
  let mieux: Stock | null = null;
  let d = Math.max(ROUTE.pres, l * ROUTE.detour);
  for (const s of m.sim.stocks) {
    const e = ecart(p, s);
    if (e > d || s.genre === 'foyer' || s.charrette || s.etage !== undefined || condamne(m, s.id) || herbesPendues(m, s) || estVide(vivresDeRoute(m, q, s))) continue;
    [mieux, d] = [s, e];
  }
  return mieux;
}
/** Il ne porte que ses vivres de route : ses mains sont libres pour l'ouvrage. */
export const mainsLibres = (p: Personne): boolean => estVide(p.porte) || (p.vivres === true && entrees(p.porte).every(([r]) => estNourriture(r)));
export const VIVRES_DABORD = 'Il prend des vivres pour la route, puis part.';

// ───────────── Le cheval qui attend ─────────────

/** Ce cheval est loin de son piquet : c'est à son cavalier de le ramener, même le voyage fini. */
const auLoin = (m: Monde, id: string): boolean => { const b = beteDe(m.sim, id); return !!b && ecart(b, b.piquet) > ROUTE.pres; };
/** Un besoin l'arrête, à cheval ou en chemin vers son cheval, à l'aller comme au retour : il retient lequel l'attend. */
export const garderCheval = (m: Monde, p: Personne): Pick<Personne, 'cheval'> => {
  const id = p.mene?.avec === 'selle' || p.mene?.longe ? p.mene.bete : p.monture;
  return id !== undefined && (enRoute(m, p) || auLoin(m, id)) ? { cheval: id } : {};
};
export const sansCheval = ({ cheval: _cheval, ...p }: Personne): Personne => p;
/** L'attend-il encore ? Plus dès qu'il repart sans lui, ou qu'il est arrivé. */
export const chevalAttendu = (m: Monde, p: Personne): boolean => (enRoute(m, p) !== null || auLoin(m, p.cheval!)) && (BESOINS.has(p.activite.genre) || !p.chemin.length);
const BESOINS: ReadonlySet<Personne['activite']['genre']> = new Set(['manger', 'dormir', 'se_chauffer', 'souffler', 'boire', 's_abriter', 'se_laver']);

/** Ce que l'écran montre d'un voyage. */
export interface VueVoyage {
  x: number;
  y: number;
  etage?: number;
  /** Ce qu'il reste, à vol d'oiseau (m). */
  metres: number;
  /** Ce qui l'arrête : « il dort, puis repart ». Absent : il marche. */
  arret?: string;
  /** Il rentre chercher à manger. */
  rentre?: true;
}
/** Le voyage du personnage du joueur, tant qu'il n'est pas arrivé ; null : il n'en a pas. */
export function voyageDuJoueur(etat: EtatJeu): VueVoyage | null {
  const p = etat.simulation?.personnes.find((q) => q.id === ID_JOUEUR);
  const v = p && butDuVoyage(p);
  if (!p || !v) return null;
  const a = p.activite;
  const s = a.genre === 'manger' && a.etape === 'aller' ? etat.simulation!.stocks.find((q) => q.id === a.de) : undefined;
  const rentre = !!s && !v.vivres && !aCote(p, s);
  const arret = s && v.vivres ? 'il prend des vivres pour la route, puis part'
    : rentre ? 'il n’a plus rien à manger sur lui et rentre prendre des vivres, puis repart'
    : a.genre === 'dormir' ? (a.etape === 'faire' ? 'il dort, puis repart' : 'il va dormir, puis repart')
    : a.genre === 'manger' ? 'il s’arrête pour manger, puis repart'
    : a.genre === 'boire' ? 'il s’arrête pour boire, puis repart'
    : a.genre === 'se_chauffer' ? 'il se réchauffe, puis repart'
    : a.genre === 's_abriter' ? 'il s’abrite de l’orage, puis repart'
    : a.genre === 'souffler' ? 'il reprend son souffle, puis repart' : undefined;
  return { x: v.x, y: v.y, ...(v.etage !== undefined && { etage: v.etage }), metres: ecart(p, v), ...(arret && { arret }), ...(rentre && { rentre: true as const }) };
}
