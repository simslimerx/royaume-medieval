import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Contenu, Ordre, Personne, Stock } from './contrat';
import { CAPACITE_PORTAGE, RATIONS_MIN_REPAS, ROUTE } from './donnees/besoins';
import { ID_JOUEUR } from './donnees/depart';
import { NOURRITURE } from './donnees/ressources';
import type { IdRessource } from '../donnees/ressources';
import { etageVise } from './etages';
import { type Monde, RIEN, changer, entrees, quantite } from './monde';
import { ordreActif } from './ordres';
import { chargeDe, poidsDe, rationsDe, rationsUnite, stockDe } from './stocks';
import { travailDe } from './travaux';

/**
 * Le voyage : un endroit lointain que le joueur a donné. Un besoin l'interrompt sans l'effacer (`Personne.voyage`), et il repart de lui-même.
 * En route, on ne fait un détour que de `ROUTE.pres` mètres pour un lit ou un feu, sinon on dort sur place ; on mange ce que l'on porte ; sans
 * vivres, on ne rentre que si la réserve est plus proche que le but, et l'on emporte alors de quoi finir la route.
 * La même règle vaut pour un ordre direct dont l'ouvrage est au loin : l'ordre, lui, reste déjà dans la file.
 */

const ecart = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Envoyé par `allerA`, et non par un ordre. */
export const promene = (p: Personne): boolean => p.activite.genre === 'se_deplacer' && p.activite.ordre === undefined;
/** Là où le joueur l'a envoyé du doigt, qu'il marche ou qu'un besoin l'arrête. */
export function butDuVoyage(p: Personne): Personne['voyage'] {
  const { lieu } = p.activite;
  if (!promene(p) || !lieu) return p.voyage;
  const etage = etageVise(p.activite);
  return { x: lieu.x, y: lieu.y, ...(etage !== undefined && { etage }), depuis: 0, ...(p.activite.dit && { dit: true as const }) };
}
/** Un besoin l'arrête en chemin : il retient où il allait. */
export const retenir = (m: Monde, p: Personne): Pick<Personne, 'voyage'> => {
  const v = promene(p) ? butDuVoyage(p) : undefined;
  return v ? { voyage: { ...v, depuis: m.sim.pas } } : {};
};
export const sansVoyage = ({ voyage: _voyage, ...p }: Personne): Personne => p;

function lieuDeLOrdre(m: Monde, p: Personne, o: Ordre): Vec | null {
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
/** En train de rentrer manger, loin : il lui faut dormir et boire en chemin. */
export function rentreManger(m: Monde, p: Personne): boolean {
  const a = p.activite;
  const s = a.genre === 'manger' && a.etape === 'aller' ? stockDe(m, a.de) : undefined;
  return !!s && !aCote(p, s) && enRoute(m, p) !== null;
}
/** Ce qu'il emporte d'une réserve pour finir la route : ce qui se mange sans feu, sans prendre la part des autres. */
export function vivresDeRoute(m: Monde, p: Personne, s: Stock): Contenu {
  const but = enRoute(m, p);
  if (!but || aCote(p, but)) return {};
  const bouches = Math.max(1, m.sim.personnes.filter((q) => q.statut !== 'libre').length);
  let reste = Math.min(Math.ceil(ecart(p, but) / ROUTE.jour) + ROUTE.avance - rationsDe(p.porte, false), rationsDe(s.contenu, false) / bouches);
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
  const rentre = !!s && !aCote(p, s);
  const arret = rentre ? 'il n’a plus rien à manger sur lui et rentre prendre des vivres, puis repart'
    : a.genre === 'dormir' ? (a.etape === 'faire' ? 'il dort, puis repart' : 'il va dormir, puis repart')
    : a.genre === 'manger' ? 'il s’arrête pour manger, puis repart'
    : a.genre === 'boire' ? 'il s’arrête pour boire, puis repart'
    : a.genre === 'se_chauffer' ? 'il se réchauffe, puis repart'
    : a.genre === 'souffler' ? 'il reprend son souffle, puis repart' : undefined;
  return { x: v.x, y: v.y, ...(v.etage !== undefined && { etage: v.etage }), metres: ecart(p, v), ...(arret && { arret }), ...(rentre && { rentre: true as const }) };
}
