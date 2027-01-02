import { CROISSANCE } from '../donnees/croissance';
import { ficheExterieur } from '../donnees/exterieur';
import type { ExterieurPose } from '../jeu/contrat';
import { arbresDates, croissanceAu, croissanceDe, instantDe, mouiller, planteLe } from '../modele/croissance';
import { parIdentifiant } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import type { Motif } from './chemin';
import type { JeuneEau, Personne } from './contrat';
import { direFerme, enfermeLoinDe, horsDAtteinte } from './atteindre';
import { EAU } from './donnees/eau';
import { type PointDEau, pointDEau } from './eau';
import { entameDe } from './entames';
import { effetsDuTemps } from './meteo';
import { DT, MINUTES_JOUR, type Monde, RIEN, grille, memoire, publier } from './monde';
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
const UNE_EAU = 'w:eau/';
const cleEau = (q: Vec): string => `${UNE_EAU}${q.x},${q.y}`;
/** Tout ce qui se retient ici vaut une heure de l'horloge, et se juge à son début : la réponse ne dépend pas du moment où on la demande. */
const debutDHeure = (m: Monde): number => { const x = instantDe(m.etat); return x - (x % 60); };
const oublie = (m: Monde, cle: string): boolean => (m.sim.inaccessibles[cle] ?? 0) > m.sim.pas - (instantDe(m.etat) % 60);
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
  const jeunes: JeuneEau[] = [];
  // Sans eau à donner, il n'y a qu'à accueillir les nouveaux ; et une fois par jour, à oublier les adultes.
  const compter = eau || instant % MINUTES_JOUR < 60;
  for (const id of arbresDates(m.etat)) {
    const connu = connus.get(id);
    if (connu && !compter) { jeunes.push(connu); continue; }
    if (!croissanceDe(m.etat, id)) continue;
    const j = connu ?? { id, mouille: instant + CROISSANCE.soif.jours * MINUTES_JOUR, retard: 0 };
    // Tombé, il attend tel quel. Arraché, la pluie compte aussi : « Annuler » le rend comme s'il n'avait pas bougé.
    jeunes.push(eau && !entameDe(m.sim, { exterieurId: id }) ? mouiller(planteLe(m.etat, id)!, j, instant) : j);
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

const eauxVues = memoire<string>();
const eauxOubliees = (m: Monde): string => eauxVues([m.sim.inaccessibles, debutDHeure(m)], () => Object.keys(m.sim.inaccessibles).filter((k) => k.startsWith(UNE_EAU) && oublie(m, k)).join());
const points = memoire<Map<string, PointDEau | null>>();
/** Le puits ou la rive de cet arbre, parmi ceux que l'on n'a pas renoncé à rejoindre. Retenu tant que ni le sol ni ces renoncements ne changent : on cherche loin. */
function eauDe(m: Monde, e: ExterieurPose): PointDEau | null {
  const connus = points([m.etat.exterieurs, m.etat.simulation?.faits, grille(m), eauxOubliees(m)], () => new Map());
  let q = connus.get(e.id);
  if (q === undefined) connus.set(e.id, (q = pointDEau(m, e, EAU.loin, (x) => !oublie(m, cleEau(x)))));
  return q;
}
const assoiffes = memoire<readonly ExterieurPose[]>();
/** Les arbres à arroser maintenant : ils ont soif, l'eau est à portée, et l'on ne va pas les couper. */
export const arbresAssoiffes = (m: Monde): readonly ExterieurPose[] => {
  // La liste publiée, et non celle du plan de travail : elle garde le même objet d'une minute à l'autre tant que rien n'y change.
  const jeunes = m.sim.jeunes && m.etat.simulation?.jeunes;
  if (!jeunes || !m.sim.cuisine || !m.sim.meteo) return [];
  const instant = debutDHeure(m);
  const coupes = m.sim.taches.flatMap((t) => (t.genre === 'abattre' && t.exterieurId !== undefined ? [t.exterieurId] : [])).concat((m.sim.entames ?? []).map((x) => x.id));
  return assoiffes([jeunes, coupes.join(), m.sim.inaccessibles, instant, m.etat.exterieurs, m.etat.simulation?.faits], () => {
    const secs = jeunes.filter((j) => j.mouille <= instant);
    if (!secs.length) return [];
    const la = parIdentifiant(m.etat.exterieurs);
    const promis = new Set(coupes);
    return secs.flatMap((j) => {
      const e = la.get(j.id);
      const plante = planteLe(m.etat, j.id);
      const soif = e && plante !== undefined && !promis.has(j.id) && !oublie(m, cleArbre(j.id)) && croissanceAu(plante / MINUTES_JOUR, instant / MINUTES_JOUR, j).soif;
      return soif && eauDe(m, e) ? [e] : [];
    });
  });
};
// ───────────── Peut-on y aller ? ─────────────

/** De quelle distance on verse (m) : le pied tient déjà la place de l'adulte. */
const PORTEE = 1.3;
/** Pourquoi cette personne n'ira pas jusqu'à cet arbre ; null : elle y va. Chaque arbre est son propre lieu : un arbre enfermé n'empêche pas d'arroser les autres. */
const arbreFerme = (m: Monde, e: Vec, p: Personne): ReturnType<typeof horsDAtteinte> => horsDAtteinte(m, { x: e.x, y: e.y, portee: PORTEE }, p);
/** L'eau de cet arbre que cette personne peut rejoindre, la plus proche de lui. */
function eauPour(m: Monde, e: ExterieurPose, p: Personne): PointDEau | null {
  const q = eauDe(m, e);
  const loin = (x: PointDEau): boolean => horsDAtteinte(m, x, p) !== null || enfermeLoinDe(m, x, p);
  return !q || !loin(q) ? q : pointDEau(m, e, EAU.loin, (x) => !oublie(m, cleEau(x)) && !loin(x));
}
const peutArroser = (m: Monde, e: ExterieurPose, p: Personne): boolean => !arbreFerme(m, e, p) && eauPour(m, e, p) !== null;
/** Le travail de tous a-t-il au moins un arbre pour cette personne ? */
export const unArbrePour = (m: Monde, p: Personne): boolean => arbresAssoiffes(m).some((e) => peutArroser(m, e, p));

/** Les assoiffés que le personnage du joueur pourrait arroser lui-même. */
export const arbresAccessibles = (m: Monde): readonly ExterieurPose[] => { const p = m.sim.personnes.find((x) => x.statut === 'joueur'); return p ? arbresAssoiffes(m).filter((e) => peutArroser(m, e, p)) : []; };

const SANS_PASSAGE = 'L’eau est hors d’atteinte : ouvre un passage jusqu’à elle.';
/** Pourquoi on ne peut pas arroser cet arbre, en une phrase ; null : on le peut. Undefined : la question ne se pose pas (arbre du pays, d'avant, tombé, ou sans cultures ni météo). `p` : s'il est à la portée de cette personne. */
export function refusArroserArbre(m: Monde, id: string, p?: Personne): string | null | undefined {
  const e = parIdentifiant(m.etat.exterieurs).get(id);
  const plante = planteLe(m.etat, id);
  if (!e || plante === undefined || !m.sim.cuisine || !m.sim.meteo || entameDe(m.sim, { exterieurId: id })) return undefined;
  const c = croissanceDe(m.etat, id);
  if (!c) return 'Il est adulte : il n’a plus besoin d’eau.';
  if (m.climat.saison === CROISSANCE.repos) return 'L’hiver, il dort : il n’a pas besoin d’eau.';
  if (!c.soif) return 'La terre est encore humide : il n’a pas besoin d’eau.';
  if (eauDe(m, e)) {
    if (oublie(m, cleArbre(id))) return 'Cet arbre est hors d’atteinte : ouvre un passage jusqu’à lui.';
    const ferme = p && arbreFerme(m, e, p);
    if (ferme) return direFerme({ nom: 'cet arbre' }, ferme);
    if (!p || eauPour(m, e, p)) return null;
    const sec = horsDAtteinte(m, eauDe(m, e)!, p);
    return sec ? direFerme({ nom: 'l’eau', feminin: true }, sec) : SANS_PASSAGE;
  }
  return pointDEau(m, e) ? SANS_PASSAGE : `L’eau est trop loin pour l’arroser : bâtis un puits à moins de ${EAU.loin} m de lui.`;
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
/** Pourquoi cette personne ne peut pas s'y mettre, en une phrase ; null : elle y va. */
export function blocageArbres(m: Monde, t: Pick<Travail, 'cle'>, qui?: string): string | null {
  const p = qui === undefined ? undefined : m.sim.personnes.find((x) => x.id === qui);
  if (!p) return null;
  const id = arbreDeLaCle(t.cle);
  if (id === undefined) return unArbrePour(m, p) ? null : 'Aucun arbre assoiffé ne se rejoint à pied : ouvre un passage.';
  // Déjà arrosé, il en est à ses voisins.
  return refusArroserArbre(m, id) === null ? (refusArroserArbre(m, id, p) ?? null) : null;
}
/** Un seul travail, quel que soit leur nombre ; null : aucun n'a soif, ou aucun de ses gens ne peut en rejoindre un. */
export function arrosageDesArbres(m: Monde): Travail | null {
  const l = arbresAssoiffes(m);
  const gens = l.length ? m.sim.personnes.filter((p) => p.statut === 'solde') : [];
  const e = l.find((x) => gens.some((p) => peutArroser(m, x, p)));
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
    const plein = (p.activite.reste ?? 0) > RIEN;
    // Du plus proche au plus loin, le premier où il peut aller, et son eau avec s'il doit la chercher.
    for (const non = new Set<ExterieurPose>(); ; non.add(e)) {
      e = undefined;
      let d = Infinity;
      for (const x of l) {
        const k = non.has(x) || (x !== voulu && pris.has(x.id)) ? Infinity : Math.hypot(x.x - p.x, x.y - p.y);
        if (k < d) [e, d] = [x, k];
      }
      if (!e || e === voulu || (plein ? !arbreFerme(m, e, p) : peutArroser(m, e, p))) break;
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
  const eau = seau <= RIEN ? (eauPour(m, e, p) ?? eauDe(m, e)!) : null;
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
