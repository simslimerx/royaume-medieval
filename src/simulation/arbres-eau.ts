import { CROISSANCE } from '../donnees/croissance';
import { ficheExterieur } from '../donnees/exterieur';
import type { ExterieurPose } from '../jeu/contrat';
import { arbresDates, croissanceDe, instantDe, mouiller, planteLe, soifAu } from '../modele/croissance';
import { parIdentifiant } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import type { Motif } from './chemin';
import type { JeuneEau, Personne } from './contrat';
import { EAU } from './donnees/eau';
import { type PointDEau, pointDEau } from './eau';
import { entameDe } from './entames';
import { effetsDuTemps } from './meteo';
import { DT, MINUTES_JOUR, type Monde, RIEN, memoire, publier, version } from './monde';
import type { Travail } from './travaux';

/**
 * L'eau des jeunes arbres. La pluie, la neige et le seau mouillent leur terre pour quelques jours ; ensuite ils ont soif et prennent du retard.
 * On ne retient que ce retard (`Simulation.jeunes`) ; la taille se calcule (`src/modele/croissance.ts`). Tous les nombres sont dans
 * `src/donnees/croissance.ts`. Un seul travail pour tous : le jeu ne parle jamais d'un groupe d'arbres.
 */

/** Le travail que les gens prennent d'eux-mêmes, unique. */
export const ARROSER_LES_ARBRES = 'w:arbres';
/** L'ordre d'arroser cet arbre-là. La même clé dit, dans `inaccessibles`, que l'on n'a pas pu l'atteindre. */
const UN_ARBRE = 'w:arbre/';
export const cleArbre = (id: string): string => UN_ARBRE + id;
/** L'arbre d'une telle clé ; undefined : elle parle d'autre chose. */
export const arbreDeLaCle = (cle: string | undefined): string | undefined => (cle?.startsWith(UN_ARBRE) ? cle.slice(UN_ARBRE.length) : undefined);
/** Un puits ou une rive que l'on n'a pas pu rejoindre : oublié de même, pour tous les arbres qu'il servirait. */
const cleEau = (q: Vec): string => `w:eau/${q.x},${q.y}`;
const oublie = (m: Monde, cle: string): boolean => (m.sim.inaccessibles[cle] ?? 0) > m.sim.pas;
export const arroseDesArbres = (cle: string | undefined): boolean => cle === ARROSER_LES_ARBRES || arbreDeLaCle(cle) !== undefined;

function ecrire(m: Monde, jeunes: readonly JeuneEau[]): void {
  m.sim.jeunes = jeunes;
  publier(m);
}
/** Chaque heure : ceux qui naissent, ceux qui sont adultes, et la pluie. Rien ne s'écrit tant qu'aucun arbre ne grandit. */
export function passerLEau(m: Monde): void {
  const actif = !!m.sim.cuisine && !!m.sim.meteo;
  if (!actif && !m.sim.jeunes) return;
  const temps = effetsDuTemps(m);
  // Sans cultures ou sans météo, personne n'a soif.
  const eau = !actif || temps.pluie || temps.neige;
  const connus = new Map((m.sim.jeunes ?? []).map((j) => [j.id, j]));
  const instant = instantDe(m.etat);
  const la = parIdentifiant(m.etat.exterieurs);
  const jeunes: JeuneEau[] = [];
  for (const id of arbresDates(m.etat)) {
    if (!croissanceDe(m.etat, id)) continue;
    const j = connus.get(id) ?? { id, mouille: instant + CROISSANCE.soif.jours * MINUTES_JOUR, retard: 0 };
    // Tombé, ou arraché et pas encore oublié : il attend tel quel.
    jeunes.push(eau && la.has(id) && !entameDe(m.sim, { exterieurId: id }) ? mouiller(planteLe(m.etat, id)!, j, instant) : j);
  }
  if (!jeunes.length) { if (m.sim.jeunes) oublier(m); return; }
  if (jeunes.length !== connus.size || jeunes.some((j) => connus.get(j.id) !== j)) ecrire(m, jeunes);
}
/** Le dernier est adulte, ou n'est plus là. */
function oublier(m: Monde): void {
  delete m.sim.jeunes;
  const { jeunes: _jeunes, ...reste } = m.etat.simulation!;
  m.etat = { ...m.etat, simulation: reste };
}

// ───────────── Qui a soif ─────────────

const points = memoire<Map<string, PointDEau | null>>();
/** Le puits ou la rive de cet arbre, parmi ceux que l'on n'a pas renoncé à rejoindre. Retenu une heure : on cherche loin, et il n'a pas bougé. */
function eauDe(m: Monde, e: ExterieurPose): PointDEau | null {
  const connus = points([m.etat.exterieurs, m.etat.simulation?.faits, m.sim.inaccessibles, Math.floor(m.sim.pas / 60)], () => new Map());
  let q = connus.get(e.id);
  if (q === undefined) connus.set(e.id, (q = pointDEau(m, e, EAU.loin, (x) => !oublie(m, cleEau(x)))));
  return q;
}
const assoiffes = memoire<readonly ExterieurPose[]>();
/** Les arbres à arroser maintenant : ils ont soif, l'eau est à portée, et l'on ne va pas les couper. */
export const arbresAssoiffes = (m: Monde): readonly ExterieurPose[] => {
  const { jeunes, taches, inaccessibles, entames, pas } = m.sim;
  if (!jeunes || !m.sim.cuisine || !m.sim.meteo) return [];
  return assoiffes([jeunes, taches, version(taches), inaccessibles, entames, pas, m.etat.exterieurs], () => {
    const instant = instantDe(m.etat);
    const secs = jeunes.filter((j) => j.mouille <= instant);
    if (!secs.length) return [];
    const la = parIdentifiant(m.etat.exterieurs);
    const coupes = new Set(taches.flatMap((t) => (t.genre === 'abattre' && t.exterieurId !== undefined ? [t.exterieurId] : [])));
    return secs.flatMap((j) => {
      const e = la.get(j.id);
      const plante = planteLe(m.etat, j.id);
      const soif = e && plante !== undefined && !coupes.has(j.id) && !entameDe(m.sim, { exterieurId: j.id }) && !oublie(m, cleArbre(j.id)) && soifAu(plante / MINUTES_JOUR, j, instant / MINUTES_JOUR).soif;
      return soif && eauDe(m, e) ? [e] : [];
    });
  });
};
/** Pourquoi on ne peut pas arroser cet arbre, en une phrase ; null : on le peut. Undefined : la question ne se pose pas (arbre du pays, d'avant, tombé, ou sans cultures ni météo). */
export function refusArroserArbre(m: Monde, id: string): string | null | undefined {
  const e = parIdentifiant(m.etat.exterieurs).get(id);
  const plante = planteLe(m.etat, id);
  if (!e || plante === undefined || !m.sim.cuisine || !m.sim.meteo || entameDe(m.sim, { exterieurId: id })) return undefined;
  const c = croissanceDe(m.etat, id);
  if (!c) return 'Il est adulte : il n’a plus besoin d’eau.';
  if (m.climat.saison === CROISSANCE.repos) return 'L’hiver, il dort : il n’a pas besoin d’eau.';
  if (!c.soif) return 'La terre est encore humide : il n’a pas besoin d’eau.';
  if (eauDe(m, e)) return oublie(m, cleArbre(id)) ? 'Cet arbre est hors d’atteinte : ouvre un passage jusqu’à lui.' : null;
  return pointDEau(m, e) ? 'L’eau est hors d’atteinte : ouvre un passage jusqu’à elle.' : `L’eau est trop loin pour l’arroser : bâtis un puits à moins de ${EAU.loin} m de lui.`;
}
/** Les assoiffés tout près de l'arbre demandé : ce qui reste du seau est pour eux. */
const voisinsDe = (m: Monde, id: string): readonly ExterieurPose[] => {
  const e = parIdentifiant(m.etat.exterieurs).get(id);
  return e ? arbresAssoiffes(m).filter((x) => x.id !== id && Math.hypot(x.x - e.x, x.y - e.y) <= CROISSANCE.soif.voisins) : [];
};
/** L'ordre « Arroser » : cet arbre, puis ses voisins jusqu'au fond du seau. Null : c'est fini, ou il n'a pas soif. */
export function arrosageDUnArbre(m: Monde, cle: string): Travail | null {
  const id = arbreDeLaCle(cle)!;
  const e = refusArroserArbre(m, id) === null ? parIdentifiant(m.etat.exterieurs).get(id) : m.sim.personnes.some((p) => p.activite.cle === cle && (p.activite.reste ?? 0) > RIEN) ? voisinsDe(m, id)[0] : undefined;
  return e ? { cle, genre: 'arroser', priorite: 3, x: e.x, y: e.y, portee: PORTEE, heures: 0, fait: 0, ensemble: 1 } : null;
}
/** Un seul travail, quel que soit leur nombre ; null : aucun n'a soif. */
export function arrosageDesArbres(m: Monde): Travail | null {
  const l = arbresAssoiffes(m);
  const e = l[0];
  if (!e) return null;
  const { arbresParPersonne, personnes } = CROISSANCE.soif;
  // Sans durée : la soif d'autres arbres s'y ajoute en route, une part faite ne voudrait rien dire.
  return { cle: ARROSER_LES_ARBRES, genre: 'arroser', priorite: 2, x: e.x, y: e.y, portee: PORTEE, heures: 0, fait: 0, ensemble: Math.min(personnes, Math.ceil(l.length / arbresParPersonne)) };
}
/** « les jeunes arbres », ou « le pommier » s'il n'y en a qu'un, ou si l'on a demandé celui-là. */
export function jeunesNommes(m: Pick<Monde, 'etat' | 'sim'>, cle?: string): string {
  const la = parIdentifiant(m.etat.exterieurs);
  const demande = arbreDeLaCle(cle);
  const siens = (demande !== undefined ? [demande] : (m.sim.jeunes ?? []).map((j) => j.id)).flatMap((id) => la.get(id) ?? []);
  const nom = siens.length === 1 && ficheExterieur(siens[0]!.type)?.nom.toLowerCase();
  return !nom ? 'les jeunes arbres' : /^[aeiouyéèêâîôû]/.test(nom) ? `l’${nom}` : `le ${nom}`;
}

// ───────────── Arroser ─────────────

/** De quelle distance on verse (m) : le pied tient déjà la place de l'adulte. */
const PORTEE = 1.3;
type Rejoindre = (p: Personne, but: Vec & { portee: number }) => { ou: 'la' | 'route' | 'impossible'; p: Personne; motif?: Motif };
/**
 * Une minute à arroser les arbres. `activite.vers` : l'arbre qu'il a choisi, le plus proche de lui que personne d'autre n'a pris ;
 * `activite.reste` : arbres que son seau peut encore arroser. Vide, il va le remplir avant d'aller plus loin. Null : c'est fini.
 * Sur ordre (`cleArbre`), l'arbre demandé d'abord, puis ses voisins, un seul seau.
 */
export function arroserLesArbres(m: Monde, p: Personne, force: number, rejoindre: Rejoindre, condamner: (cle: string, motif?: Motif) => void): Personne | 'impossible' | null {
  const { vers, ...sansArbre } = p.activite;
  const demande = arbreDeLaCle(p.activite.cle);
  const voulu = demande !== undefined && refusArroserArbre(m, demande) === null ? parIdentifiant(m.etat.exterieurs).get(demande) : undefined;
  const l = voulu ? [voulu] : demande !== undefined ? ((p.activite.reste ?? 0) > RIEN ? voisinsDe(m, demande) : []) : arbresAssoiffes(m);
  let e = l.find((x) => x.id === vers);
  if (!e) {
    const pris = new Set(m.sim.personnes.flatMap((q) => (q.id !== p.id && arroseDesArbres(q.activite.cle) && q.activite.vers !== undefined ? [q.activite.vers] : [])));
    let d = Infinity;
    for (const x of l) {
      const k = x !== voulu && pris.has(x.id) ? Infinity : Math.hypot(x.x - p.x, x.y - p.y);
      if (k < d) [e, d] = [x, k];
    }
    if (!e) return null;
    p = { ...p, chemin: [] };
    // Avant de partir au puits : ira-t-on seulement jusqu'à lui ? Jamais un seau rempli pour rien.
    const essai = (p.activite.reste ?? 0) <= RIEN ? rejoindre(p, { x: e.x, y: e.y, portee: PORTEE }) : null;
    if (essai?.ou === 'impossible') {
      condamner(cleArbre(e.id), essai.motif);
      return e === voulu ? 'impossible' : { ...p, activite: { ...sansArbre, etape: 'aller' } };
    }
  }
  const a = { ...sansArbre, vers: e.id };
  const seau = a.reste ?? 0;
  const eau = seau <= RIEN ? eauDe(m, e)! : null;
  const r = rejoindre({ ...p, activite: a }, eau ?? { x: e.x, y: e.y, portee: PORTEE });
  if (r.ou === 'impossible') {
    condamner(eau ? cleEau(eau) : cleArbre(e.id), r.motif);
    // L'arbre demandé, et plus d'autre eau : l'appelant oublie l'ordre et dit pourquoi.
    if (e === voulu && !(eau && eauDe(m, e))) return 'impossible';
    return { ...p, chemin: [], activite: { ...sansArbre, etape: 'aller' } };
  }
  if (r.ou === 'route') return { ...r.p, activite: { ...a, etape: 'aller' } };
  if (seau <= RIEN) return { ...r.p, activite: { ...a, etape: 'aller', reste: CROISSANCE.soif.arbresParSeau } };
  // Ce qui restera dans le seau quand cet arbre aura eu sa part.
  const apres = Math.ceil(seau - RIEN) - 1;
  const reste = seau - (force * DT) / CROISSANCE.soif.heures;
  if (reste > apres + RIEN) return { ...r.p, activite: { ...a, etape: 'faire', reste } };
  const plante = planteLe(m.etat, e.id)!;
  const instant = instantDe(m.etat);
  ecrire(m, m.sim.jeunes!.map((j) => (j.id === e.id ? mouiller(plante, j, instant) : j)));
  return { ...r.p, activite: { ...sansArbre, etape: 'faire', reste: apres } };
}
