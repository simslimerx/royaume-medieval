import type { IdRessource } from '../donnees/ressources';
import { carteDe, coutMarche, estAMoi } from '../modele';
import type { Vec } from '../rendu/contrat';
import { estCouverte } from './bati';
import { enclosSous } from './clos';
import type { Parcelle } from './contrat';
import { TAS } from './donnees/travaux';
import { chezUneFamille, maisonsPrises } from './familles-union';
import { coutEn, ecartAuMur } from './grille';
import { type Monde, grille } from './monde';
import { conteneursDe, contenancePour, placeSurTas } from './stocks';
import { deToutesParts, surUnMeubleOuUnMur, surUnOuvrage } from './tas';
import { estCreusee } from './terre';

/**
 * Où se dépose ce que l'on moissonne : À CÔTÉ du champ, sur la bordure la plus proche d'un rangement qui en veut, ou de la maison à défaut (décision du créateur).
 * Rien n'est retenu : l'endroit se retrouve à chaque minute de moisson, le même tant que rien n'est bâti autour.
 */

/** Vers où le porter ensuite : le rangement le plus proche qui garde cette ressource, plein ou non ; sinon une maison couverte à soi ; sinon le milieu du champ. */
function versOu(m: Monde, p: Parcelle, r: IdRessource): Vec {
  const prises = maisonsPrises(m.etat);
  const pres = <T extends Vec>(l: readonly T[]): T | undefined => l.reduce<T | undefined>((a, b) => (a && Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b), undefined);
  const chez = conteneursDe(m.etat);
  return pres(m.sim.stocks.filter((s) => s.genre === 'reserve' && s.etage === undefined && contenancePour(m.etat, s, r) && !prises.has(chez.get(s.id)?.maisonId ?? '')))
    ?? pres(m.etat.maisons.filter((h) => estCouverte(m.etat, h) && !prises.has(h.id))) ?? p;
}
/** Le milieu d'une case libre qui touche le champ. Aucune : le milieu du champ, comme avant. `q` : ce qu'on y pose, `r`. */
export function depotDeLaMoisson(m: Monde, p: Parcelle, r: IdRessource, q: number): Vec {
  const milieu = { x: p.x, y: p.y };
  const carte = carteDe(m.etat);
  if (!p.cases.length || !carte) return milieu;
  const cle = (c: Vec): number => c.y * carte.cote + c.x;
  const siennes = new Set([...p.cases, ...(p.cachees ?? [])].map(cle));
  const bord = new Map<number, Vec>();
  for (const c of p.cases) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const v = { x: c.x + dx, y: c.y + dy }; if (!siennes.has(cle(v))) bord.set(cle(v), v); }
  const cible = versOu(m, p, r);
  const loin = (c: Vec): number => Math.hypot(c.x + 0.5 - cible.x, c.y + 0.5 - cible.y);
  const g = grille(m);
  const cultivees = new Set(m.sim.parcelles.filter((x) => x.id !== p.id).flatMap((x) => [...x.cases, ...(x.cachees ?? [])].map(cle)));
  for (const pre of m.sim.elevage?.pres ?? []) for (const c of pre.cases) cultivees.add(cle(c));
  const pleins = m.sim.stocks.filter((s) => s.genre === 'sol' && s.etage === undefined && placeSurTas(s, r) < q);
  const tient = (c: Vec): boolean => {
    const o = { x: c.x + 0.5, y: c.y + 0.5 };
    // Pas sur l'eau, même gelée ou à gué ; ni dans un enclos, où les bêtes se serviraient.
    return !cultivees.has(cle(c)) && !carte.eaux[cle(c)] && !estCreusee(m.etat, c) && estAMoi(m.etat, c.x, c.y) && coutEn(g, o) > 0 && coutMarche(m.etat, o) === null && !chezUneFamille(m.etat, c.x, c.y)
      && !surUnOuvrage(m.etat, o) && ecartAuMur(g, o) >= 0.35 && !surUnMeubleOuUnMur(m.etat, g, o) && deToutesParts(m, o) && !enclosSous(m.etat, o) && !pleins.some((s) => Math.hypot(s.x - o.x, s.y - o.y) < TAS.ecart);
  };
  const la = [...bord.values()].sort((a, b) => loin(a) - loin(b) || a.y - b.y || a.x - b.x).find(tient);
  return la ? { x: la.x + 0.5, y: la.y + 0.5 } : milieu;
}
