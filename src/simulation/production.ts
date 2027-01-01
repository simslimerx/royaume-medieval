import { estPrive } from './terres';
import { METIERS } from '../donnees/metiers';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { petitAide } from './ages';
import { estFait } from './bati';
import { manqueEnTout, planchesParSciage } from './chantiers';
import type { Contenu, GenreTravail, Personne } from './contrat';
import { FROIDEUR_FEU } from './donnees/besoins';
import { OUVRAGES, SCIAGE } from './donnees/chantiers';
import { BUCHES_GARDEES, ENTREPOTS } from './donnees/entrepots';
import { ATELIERS, CHALEUR, IDS_PIERRES, IDS_RECETTES_FOUR, type IdPierre, METIERS_PIERRES, PIERRES, RECETTES_FOUR, type RecetteFour, SEULS } from './donnees/fours';
import { TAILLE } from './donnees/montagne';
import { FOURNEES } from './donnees/rangement';
import { AVEC_ARTICLE } from './donnees/ressources';
import { TRAVAUX } from './donnees/travaux';
import { tasDesBetes } from './elevage';
import { type LieuDeRangement, enRouteVers, enStock, entrepotDe, entrepotsRegles, gardeEnTout, libreDans, lieuDuStockId, lieuxDeRangement, placeOuverte, quantitesManquantes } from './entrepots';
import { atelierFerme } from './atteindre';
import { type Pose, ateliersPoses, attendue, brutesPromises, fourneeIci, malPlace, memeCote, ouTrouver, pasEncore, recetteDe, resteAMettre } from './fours';
import type { Fournee } from './fours-etat';
import { type Monde, cachetDe, changer, entrees, froideur, memoire, nouvelId, quantite, version, vue } from './monde';
import { nomDuRangement } from './rangement';
import { quantiteEnClair } from '../economie';
import { plusUnOutil } from './outils';
import { allerVers, partitif } from './ramassage';
import { conteneursDe, estNourriture, horsDesFeux, stockDe, stocksAvec } from './stocks';
import { type ResultatTache, commander } from './taches';
import { estInaccessible, nombreOutils, vivresAssures } from './travaux';

/**
 * Fabriquer ce qui manque aux entrepôts. « Garde 10 sacs de farine ici » : s'il n'y en a nulle part à apporter, quelqu'un du métier s'y met, et ce qu'il
 * lui faut se fabrique d'abord, étape par étape, tant que la matière du départ existe. Jamais on ne sème, n'abat, ne creuse ni n'achète pour cela.
 *
 * UN SEUL PLAN (`planDe`), relu de l'état : rien n'est enregistré, sinon `auto` sur les fournées lancées ainsi. Les quantités qui manquent s'y servent dans
 * l'ordre : priorité de l'entrepôt, puis ce qui se mange, puis le reste, la bière en dernier. Ce que l'une retient n'est plus libre pour la suivante :
 * deux fabrications ne se volent donc jamais leur matière. On n'entame ni ce qu'une quantité garde ailleurs, ni ce qu'attendent un chantier, une fournée,
 * le feu ou les bêtes.
 *
 * Aucune quantité réglée sur une chose qui se fabrique : rien ne se calcule, et la partie ne change pas.
 */

const PETIT = 1e-6;
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// ───────────── Les façons de faire ─────────────

type Sorte = 'four' | 'scie' | 'taille' | 'tri' | 'fumoir';
/** Une façon de fabriquer une chose : un tour prend `matieres` (et `chaleur`, en paniers de charbon de bois). */
interface Voie { sorte: Sorte; /** Clé de la recette, ou de la pierre. */ id: string; produit: IdRessource; matieres: readonly (readonly [IdRessource, number])[]; chaleur: number; genre: GenreTravail; recette?: RecetteFour }
let voiesVues: ReadonlyMap<IdRessource, readonly Voie[]> | null = null;
/** Tout ce que le jeu sait fabriquer : les ateliers et les fours (`RECETTES_FOUR`), la scie, la pierre, les gemmes, le fumoir. Une recette de plus dans ces tables y entre d'elle-même. */
function voies(): ReadonlyMap<IdRessource, readonly Voie[]> {
  if (voiesVues) return voiesVues;
  const res = new Map<IdRessource, Voie[]>();
  const ajouter = (v: Voie): void => { const l = res.get(v.produit); if (l) l.push(v); else res.set(v.produit, [v]); };
  ajouter({ sorte: 'scie', id: 'planches', produit: 'planches', matieres: [['bois', SCIAGE.bois]], chaleur: 0, genre: 'scier' });
  ajouter({ sorte: 'taille', id: 'pierre_taillee', produit: 'pierre_taillee', matieres: [['pierre', TAILLE.pierre]], chaleur: 0, genre: 'tailler' });
  for (const id of IDS_RECETTES_FOUR) {
    const r: RecetteFour = RECETTES_FOUR[id];
    // La cire ne part en bougies que si le joueur le dit. Une tapisserie sort en meuble, jamais dans un entrepôt : on en tisserait sans fin.
    // Une façon d'avant (`ancienne`) ne sert qu'à finir ce qui est commencé.
    if (!r.surOrdre && !r.meuble && !r.ancienne) ajouter({ sorte: 'four', id, produit: r.produit.ressource, matieres: entrees(r.materiaux), chaleur: r.chaleur, genre: ATELIERS[r.atelier].mots ? 'ouvrager' : 'fondre', recette: r });
  }
  for (const p of IDS_PIERRES) ajouter({ sorte: 'tri', id: p, produit: p, matieres: [[PIERRES[p].brute, PIERRES[p].nombre]], chaleur: 0, genre: 'trier' });
  ajouter({ sorte: 'fumoir', id: 'fumoir', produit: 'poisson_fume', matieres: [['poisson', 1], ['bois', FOURNEES['fumoir']!.bois / FOURNEES['fumoir']!.parFournee]], chaleur: 0, genre: 'conserver' });
  return (voiesVues = res);
}
/** Cette chose se fabrique-t-elle ? */
export const seFabrique = (r: IdRessource): boolean => voies().has(r);
/** On la tire de ce qui se mange. */
const amontMange = (r: IdRessource): boolean => (voies().get(r) ?? []).some((v) => v.matieres.some(([x]) => estNourriture(x)));
/** Cette chose se fabrique, et le joueur a dit d'en garder quelque part. */
export const fabriquePourGarder = (m: Pick<Monde, 'sim'>, r: IdRessource): boolean => !!m.sim.entrepots && seFabrique(r) && m.sim.entrepots.some((e) => e.regles[r]?.garder !== undefined);
/** Ces façons passent avant les plus courtes, même s'il faut d'abord en fabriquer la matière : huit laines filées font dix coupons, tissées telles quelles huit. */
const PAR_ETAPES: ReadonlySet<string> = new Set(['tissu_fil']);
const amonts = new Map<IdRessource, ReadonlySet<IdRessource>>();
/** Cette chose, et tout ce qu'il faudrait fabriquer avant elle. */
function amontDe(r: IdRessource): ReadonlySet<IdRessource> {
  let l = amonts.get(r);
  if (!l) {
    const vus = new Set([r]);
    for (const x of vus) for (const v of voies().get(x) ?? []) for (const y of [...v.matieres.map(([y]) => y), ...(v.chaleur ? ['charbon_bois' as const] : [])]) if (seFabrique(y)) vus.add(y);
    amonts.set(r, (l = vus));
  }
  return l;
}

// ───────────── Qui s'y met ─────────────

/** « Produire tout seul » : non pour tout le monde, tant qu'on ne le demande pas (décision du créateur). */
export const veutFabriquer = (sim: Monde['sim'] | NonNullable<EtatJeu['simulation']>, p: Pick<Personne, 'id' | 'statut'>): boolean => (p.statut === 'joueur' ? sim.fabrication?.joueur === true : p.statut === 'libre' ? false : sim.fabrication?.oui?.includes(p.id) === true);
/** Ce travail est dans sa liste (Gens, sa fiche, Travaux) : on le lui a confié, il le fait sans qu'on ait coché « Produire tout seul ». */
export const chargeDe = (p: Pick<Personne, 'consignes'>, genre: Voie['genre'] | 'scier'): boolean => p.consignes.some((c) => c.travaux.includes(genre));
/** S'y met-il de lui-même ? Parce que c'est dans sa liste, ou parce qu'il produit tout seul. */
export const produit = (m: Monde, p: Personne, genre: Voie['genre'] | 'scier'): boolean => p.statut !== 'libre' && !petitAide(m, p) && (chargeDe(p, genre) || (p.autonome && veutFabriquer(m.sim, p)));
const connait = (p: Personne, metiers: readonly string[]): boolean => metiers.some((x) => p.metiers[x as keyof Personne['metiers']] !== undefined);
const metiersDe = (v: Voie): readonly (keyof typeof METIERS)[] => (v.recette ? v.recette.metiers : v.sorte === 'taille' ? ['tailleur_pierre'] : v.sorte === 'tri' ? METIERS_PIERRES : []);
/** Ceux qui peuvent s'y mettre, le plus habile d'abord. Un atelier veut quelqu'un du métier ; le joueur qui l'a coché s'en passe, sauf au grand four. La scie et le fumoir sont à tout le monde. */
function mains(m: Monde, v: Voie): Personne[] {
  const metiers = metiersDe(v);
  const l = m.sim.personnes.filter((p) => produit(m, p, v.genre)).filter((p) => !metiers.length || connait(p, metiers) || (p.statut === 'joueur' && v.sorte === 'four' && !v.recette!.metierObligatoire));
  const don = (p: Personne): number => Math.max(0, ...metiers.map((x) => p.metiers[x] ?? 0)) + (metiers.includes(p.vocation) ? 1 : 0);
  return l.sort((a, b) => don(b) - don(a));
}
/** Le moment où la main compte, dans une fournée lancée ainsi : à qui elle revient. */
export const mainDeLaFournee = (m: Monde, f: Fournee): string | undefined => { const r = recetteDe(f.recette); const v = [...voies().values()].flat().find((x) => x.id === f.recette || (r?.ancienne && x.recette?.atelier === r.atelier)); return v && mains(m, v)[0]?.id; };

/** Cela se fabrique, et personne ne s'en charge : ni dans une liste, ni en produisant tout seul. */
export const nulNeSEnCharge = (m: Monde, r: IdRessource): boolean => { const l = voies().get(r); return !!l?.length && l.every((v) => !m.sim.personnes.some((p) => produit(m, p, v.genre))); };

export const reglerFabrication = (etat: EtatJeu, personneId: string, actif: boolean): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.personnes.find((x) => x.id === personneId);
    if (!p || p.statut === 'libre') return { raison: 'Cette personne ne travaille pas pour toi.' };
    const { joueur, oui = [] } = m.sim.fabrication ?? {};
    const moi = p.statut === 'joueur' ? actif || undefined : joueur;
    const l = oui.filter((id) => id !== personneId && m.sim.personnes.some((x) => x.id === id));
    if (p.statut !== 'joueur' && actif) l.push(personneId);
    m.sim.fabrication = moi || l.length ? { ...(moi && { joueur: true as const }), ...(l.length && { oui: l }) } : undefined;
    return undefined;
  });

// ───────────── Le plan ─────────────

/** `cours` : on en fabrique, ou c'est pour bientôt. `attente` : rien à y faire, cela viendra. `bloque` : `phrase` dit ce qui manque. */
export interface EtatFabrication { etat: 'cours' | 'attente' | 'bloque'; phrase: string; /** « farine ← blé (meule à bras, Basile) ». */ chaine?: string }
/** Le même, dans le plan : qui s'en charge se lit au moment de l'écrire, et ne refait donc pas le plan. */
interface EtatPrevu { etat: EtatFabrication['etat']; phrase: string | ((m: Monde) => string); chaine?: (m: Monde) => string }
interface Plan {
  lancer: readonly { objetId: string; recette: string }[];
  scier: boolean;
  tailler: boolean;
  fumer: boolean;
  trier: ReadonlySet<IdPierre>;
  /** Ce que ce plan retient de chaque matière. */
  retenu: Contenu;
  etats: ReadonlyMap<IdRessource, EtatPrevu>;
}
const SANS: Plan = { lancer: [], scier: false, tailler: false, fumer: false, trier: new Set(), retenu: {}, etats: new Map() };
/** Ce qui se décide en chemin ; on en essaie une copie, et l'on ne garde que la meilleure. */
interface Brouillon { dispo: Map<IdRessource, number>; libre: Map<IdRessource, number>; cours: Map<IdRessource, number>; retenu: Map<IdRessource, number>; lancer: { objetId: string; recette: string }[]; scier: boolean; tailler: boolean; fumer: boolean; trier: Set<IdPierre> }
const copier = (b: Brouillon): Brouillon => ({ ...b, dispo: new Map(b.dispo), libre: new Map(b.libre), cours: new Map(b.cours), retenu: new Map(b.retenu), lancer: [...b.lancer], trier: new Set(b.trier) });
/** Ce qui se mange passe avant le reste ; la bière après tout. */
const rangDe = (r: IdRessource): number => (r === 'biere' || r === 'vin' || r === 'vin_bouteille' ? 3 : r === 'farine' ? 1 : estNourriture(r) ? 0 : 2);

const cibles = (m: Monde) => quantitesManquantes(m).filter((t) => seFabrique(t.r));
const [planVu, planLu] = [memoire<Plan>(), memoire<Plan>()];
const gensLus = memoire<readonly unknown[]>();
let gensEnCours: readonly unknown[] = [];
/** Ce que le plan lit des gens : qui est là, son métier, ce qu'il porte et où, où il dort. La même liste tant que rien de cela ne change : marcher, se fatiguer ou devenir plus habile n'y fait rien. */
const gensDe = (m: Monde): readonly unknown[] => gensLus([m.sim.personnes, version(m.sim.personnes)], () => {
  const l: unknown[] = [];
  for (const p of m.sim.personnes) {
    const a = p.activite;
    l.push(p.id, p.statut, p.autonome, p.vocation, p.lit, p.litReserve, p.ordres, Object.keys(p.metiers).join(), a.genre === 'porter' ? a : a.genre === 'dormir' ? a.vers : null, a.genre === 'porter' ? p.porte : null, a.genre === 'porter' ? p.mene : null);
  }
  return l.length === gensEnCours.length && l.every((x, i) => x === gensEnCours[i]) ? gensEnCours : (gensEnCours = l);
});
/** Tout ce dont le plan dépend. L'heure ronde : ce qu'un chantier arrêté, une fournée ou l'âge des gens changent se compte à l'heure. */
const ceQuIlLit = (m: Monde): readonly unknown[] => {
  const s = m.sim;
  return [
    m.etat, s.stocks, version(s.stocks), gensDe(m), s.fours, s.entrepots, s.fabrication, s.chantiers, version(s.chantiers), s.parcelles, version(s.parcelles), s.importances, s.elevage, s.attelage, s.avancees, s.cases, s.montagne, m.climat, !!s.cuisine, Math.floor(s.pas / 60),
    s.outils ? s.outils.liste.map((o) => o.outil).join() : nombreOutils(m), Object.keys(s.inaccessibles).filter((k) => estInaccessible(m, k)).join(), cibles(m).some((t) => rangDe(t.r) >= 2 && amontMange(t.r)) && vivresAssures(m),
  ];
};
/** Ce qu'il y a à fabriquer en ce moment. */
export const planDe = (m: Monde): Plan => (!m.sim.entrepots || m.sim.seulement || !cibles(m).length ? SANS : planVu([cachetDe(m)], () => planLu(ceQuIlLit(m), () => calculer(m))));
/** Le plan, seulement s'il peut concerner cette chose : la scie se demande à chaque choix de chacun. */
const planPour = (m: Monde, r: IdRessource): Plan => (m.sim.entrepots && cibles(m).some((t) => amontDe(t.r).has(r)) ? planDe(m) : SANS);
export const sciageVoulu = (m: Monde): boolean => planPour(m, 'planches').scier;
export const tailleVoulue = (m: Monde): boolean => planPour(m, 'pierre_taillee').tailler;
export const triVoulu = (m: Monde, p: IdPierre): boolean => planPour(m, p).trier.has(p);
export const fumageVoulu = (m: Monde): boolean => planPour(m, 'poisson_fume').fumer;

/** « Le blé qui reste est gardé. » : le joueur a réglé qu'on en garde. */
const FEMININES: ReadonlySet<IdRessource> = new Set(['argile', 'ardoise', 'emeraude', 'emeraude_brute', 'peaux', 'plumes', 'graines_plants', 'fourrures', 'bouteilles', 'monture_anneau', 'monture_chaine']);
const resteGarde = (x: IdRessource): string => {
  const a = AVEC_ARTICLE[x];
  const [e, n] = [a.startsWith('la ') || FEMININES.has(x) ? 'e' : '', a.startsWith('les ')];
  return `${majuscule(a)} qui ${n ? `restent sont gardé${e}s` : `reste est gardé${e}`}.`;
};
/**
 * Ce qu'on a de cette matière et que personne n'attend : ni chantier, ni fournée, ni feu, ni bêtes, ni quantité gardée. Moins que rien : il en manque déjà.
 * `dejaPris` : ce qu'un porteur va seulement chercher est encore dans la réserve, et reste promis à sa fournée. Sans cela, la file des ateliers promettait deux fois les mêmes barres.
 */
export function dispoDe(m: Monde, dejaPris = false): (x: IdRessource) => number {
  const fournees = m.sim.fours?.fournees ?? [];
  let voulus: Contenu | undefined;
  let betes: ReturnType<typeof tasDesBetes> | undefined;
  const promisAuxFournees = (x: IdRessource): number => fournees.reduce((n, f) => {
    const r = f.etape === 'charger' ? recetteDe(f.recette) : undefined;
    const reste = r ? resteAMettre(r, f).find(([y]) => y === x)?.[1] ?? 0 : 0;
    return n + Math.max(0, reste - (!reste ? 0 : dejaPris ? m.sim.personnes.reduce((s, p) => s + (p.activite.vers === f.id ? quantite(p.porte, x) : 0), 0) : allerVers(m, f.id, x)));
  }, 0);
  return (x) => {
    voulus ??= Object.fromEntries(manqueEnTout(vue(m)).map((l) => [l.ressource, l.voulu]));
    let n = horsDesFeux(m, x) - quantite(voulus!, x) - promisAuxFournees(x);
    // Ce qui n'est qu'au joueur, ou à quelqu'un, ne se transforme pas.
    if (m.sim.terres) for (const s of stocksAvec(m, x)) if (s.genre !== 'foyer' && estPrive(m, s, x)) n -= quantite(s.contenu, x);
    // Une matière première gardée l'est tout de suite, même si elle n'est pas encore rangée : elle ne se refabrique pas.
    for (const { l, e } of entrepotsRegles(m)) { const g = e.regles[x]?.garder; if (g) n -= seFabrique(x) ? Math.min(g, enStock(m, l, x)) : g; }
    if (x === 'bois') n -= Math.max(BUCHES_GARDEES, froideur(m) >= FROIDEUR_FEU && m.sim.stocks.some((s) => s.genre === 'foyer') ? OUVRAGES.boisDuFeu : 0);
    // Ce qu'un composant a donné attend l'ouvrage pour lequel on l'a fait (`fours.ts`).
    for (const o of m.sim.fours?.file ?? []) if (o.acquis) n -= quantite(o.acquis, x);
    if (m.sim.elevage && (x === 'ble' || x === 'fourrage' || x === 'paille')) {
      betes ??= tasDesBetes(m);
      for (const s of stocksAvec(m, x)) if (betes.get(s.id)?.has(x) || (s.genre === 'reserve' && !lieuDuStockId(m.etat, s.id) && conteneursDe(m.etat).has(s.id))) n -= quantite(s.contenu, x);
    }
    return n;
  };
}
/** Planches qui manquent : aux chantiers, puis aux quantités à garder. */
export const planchesQuiManquent = (m: Monde): number => Math.max(0, -dispoDe(m)('planches')) + quantitesManquantes(m).reduce((n, t) => n + (t.r === 'planches' ? t.garder - t.la : 0), 0);
const assezVu = memoire<{ oui: boolean }>();
/** Y a-t-il assez de bois ? Les bûches gardées, le feu, les chantiers, les quantités à garder, et de quoi scier les planches qui manquent. Le bûcheron s'arrête là. */
export const assezDeBois = (m: Monde): boolean => assezVu([cachetDe(m)], () => ({ oui: dispoDe(m)('bois') >= Math.ceil(planchesQuiManquent(m) / planchesParSciage(m.sim) - PETIT) * SCIAGE.bois - PETIT })).oui;
function calculer(m: Monde): Plan {
  const fournees = m.sim.fours?.fournees ?? [];
  const poses = m.sim.fours ? ateliersPoses(m) : [];
  // Les pierres brutes d'un ouvrage commandé à l'établi sont à lui : une quantité à garder ne les prend pas.
  const [dispoBrut, brutes] = [dispoDe(m), new Set<IdRessource>(IDS_PIERRES.map((p) => PIERRES[p].brute))];
  const brut = (x: IdRessource): number => dispoBrut(x) - (brutes.has(x) ? brutesPromises(m, x) : 0);
  const b0: Brouillon = { dispo: new Map(), libre: new Map(), cours: new Map(), retenu: new Map(), lancer: [], scier: false, tailler: false, fumer: false, trier: new Set() };
  // Ce qui sortira de ce qui est déjà commencé.
  for (const f of fournees) {
    const r = recetteDe(f.recette);
    if (!r) continue;
    const x = r.produit.ressource;
    b0.cours.set(x, (b0.cours.get(x) ?? 0) + (f.etape === 'prete' ? quantite(f.apporte, x) : attendue(m, r, f)));
  }
  /** Le même compte, moins ce que ce plan a déjà retenu. */
  const dispo = (b: Brouillon, x: IdRessource): number => {
    let n = b.dispo.get(x);
    if (n === undefined) b.dispo.set(x, (n = brut(x)));
    return n;
  };
  const oter = (ou: Map<IdRessource, number>, x: IdRessource, q: number): void => { const n = ou.get(x); if (n !== undefined) ou.set(x, n - q); };
  const retenir = (b: Brouillon, x: IdRessource, q: number): void => { dispo(b, x); oter(b.dispo, x, q); oter(b.libre, x, q); b.retenu.set(x, (b.retenu.get(x) ?? 0) + q); };
  const bloque = (phrase: string): EtatPrevu => ({ etat: 'bloque', phrase });
  /** Où en est cette matière, quand elle manque. */
  const sansMatiere = (b: Brouillon, x: IdRessource, q: number, pour: IdRessource): EtatPrevu => {
    const la = horsDesFeux(m, x);
    const n = Math.max(0, Math.floor(dispo(b, x) + PETIT));
    const ou = ouTrouver(m.etat, x);
    if (la < q - PETIT) return bloque(`${la < 0.5 ? `Pas ${de(x)}` : `Pas assez ${de(x)}`} pour ${AVEC_ARTICLE[pour]}${la < 0.5 ? '' : ` : il en faut ${dire(q)}, il y en a ${Math.floor(la + PETIT)}`}${ou ? ` : ${ou}` : ''}.`.replace(/ : (il en faut [^:]+) : /, ' : $1. Pour en avoir : '));
    const gardee = seFabrique(x) ? 0 : gardeEnTout(m, x);
    if (gardee && dispo(b, x) + gardee >= q - PETIT) return bloque(resteGarde(x));
    if ((b.retenu.get(x) ?? 0) > PETIT) return bloque(`${majuscule(AVEC_ARTICLE[x])} sert d’abord à autre chose : il n’en reste pas assez pour ${AVEC_ARTICLE[pour]}.`.replace(/^(Les .+?) sert /, '$1 servent '));
    return bloque(`Pour ${AVEC_ARTICLE[pour]}, il faut ${quantiteEnClair(x, q)}, et il n’en reste que ${n} : le reste est gardé${x === 'bois' && froideur(m) >= FROIDEUR_FEU ? ' pour ton feu' : x === 'bois' ? `, ${BUCHES_GARDEES} bûches au moins pour le feu et les chantiers` : ' ou promis ailleurs'}.`);
  };
  /** Un tour de plus que nécessaire laisse un surplus : a-t-il sa place ? */
  const place = (b: Brouillon, r: IdRessource, q: number): boolean => {
    let n = q + (b.cours.get(r) ?? 0);
    for (const l of lieuxDeRangement(m.etat).values()) for (const k of l.meubles) { const s = stockDe(m, k.id); if (s && (n -= placeOuverte(m, s, r)) <= PETIT) return true; }
    return n <= PETIT;
  };
  /** Combien de tours. Pour une quantité à garder, on ne recommence pas pour trois fois rien. */
  function tours(b: Brouillon, r: IdRessource, n: number, sort: number, garder: number | null): number | EtatPrevu {
    const pleins = Math.floor(n / sort + PETIT);
    const reste = n - pleins * sort;
    if (reste <= PETIT) return pleins;
    const seuil = garder === null ? 0 : sort <= garder * ENTREPOTS.part ? Math.min(ENTREPOTS.miettes, garder) : Math.min(garder * ENTREPOTS.part, sort / 2);
    if (reste < seuil - PETIT) return pleins || { etat: 'attente', phrase: `On en refait dès qu’il en manque ${Math.ceil(seuil - PETIT)} : un tour en donne ${dire(sort)}.` };
    return reste >= sort / 2 - PETIT || place(b, r, sort - reste) ? pleins + 1 : pleins || bloque(`Un tour en donne ${dire(sort)}, et il n’y a pas de place pour ce qui serait en trop.`);
  }
  /** De quoi en avoir `n` de plus : ce qui est commencé, sinon la meilleure façon de s'y prendre. */
  function obtenir(b: Brouillon, r: IdRessource, n: number, pile: readonly IdRessource[], garder: number | null): { b: Brouillon; e: EtatPrevu } {
    const commence = Math.min(n, b.cours.get(r) ?? 0);
    const enCours = (): EtatPrevu => { const f = fournees.find((x) => recetteDe(x.recette)?.produit.ressource === r); const v = f && voies().get(r)?.find((x) => x.id === f.recette); return { etat: 'cours', phrase: 'On est en train d’en fabriquer.', ...(v && { chaine: (x: Monde) => chaineDe(x, v, f.objetId, f) }) }; };
    if (commence > PETIT) { b = copier(b); oter(b.cours, r, commence); }
    if (n - commence <= PETIT) return { b, e: enCours() };
    let mieux: { b: Brouillon; e: EtatPrevu; note: number } | null = null;
    for (const v of voies().get(r) ?? []) {
      const c = copier(b);
      const x = essayer(c, v, n - commence, [...pile, r], garder);
      if (!mieux || x.note > mieux.note) mieux = { b: x.b, e: x.e, note: x.note };
    }
    if (!mieux || (mieux.e.etat === 'bloque' && commence > PETIT)) return { b, e: enCours() };
    return mieux.e.etat === 'cours' ? mieux : { b, e: mieux.e };
  }
  /** `note` : de deux façons bloquées, on parle de celle à qui il manque le moins. */
  function essayer(b: Brouillon, v: Voie, n: number, pile: readonly IdRessource[], garder: number | null): { b: Brouillon; e: EtatPrevu; note: number } {
    const non = (note: number, e: EtatPrevu | string): { b: Brouillon; e: EtatPrevu; note: number } => ({ b, note, e: typeof e === 'string' ? bloque(e) : e });
    const r = v.produit;
    const atelier = atelierPour(m, v, poses);
    if ('raison' in atelier) return non(atelier.note, atelier.raison);
    if (m.sim.importances[v.genre] === 0) return non(2, `« ${TRAVAUX[v.genre].nom} » est arrêté : remonte son importance.`);
    if (!mains(m, v).length) return non(3, sansPersonne(m, v));
    // Ses gens se taillent eux-mêmes l'outil de bois qui leur manque (`outils-a-soi.ts`) : plus un au registre ne les arrête pas.
    const seLeTaille = !!m.sim.outils && m.sim.importances.fabriquer_outil !== 0 && mains(m, v).some((p) => p.statut === 'solde');
    const outil = seLeTaille ? null : m.sim.outils ? plusUnOutil(m, v.genre) : TRAVAUX[v.genre].outil && !nombreOutils(m) ? 'Il faut un outil, et tu n’en as plus.' : null;
    if (outil) return non(3, outil);
    const ou = atelier.libres[0] ?? atelier.tous[0];
    const chaine = (x: Monde): string => chaineDe(x, v, ou);
    const avec = (e: EtatPrevu): EtatPrevu => ({ ...e, chaine });
    const sort = sortieDe(m, v);
    const k = tours(b, r, n, sort, garder);
    if (typeof k !== 'number') return non(k.etat === 'attente' ? 9 : 5, avec(k));
    let fois = k;
    // La bière et les bougies ne mangent pas l'hiver de la maison.
    const mange = rangDe(r) >= 2 ? v.matieres.find(([x]) => estNourriture(x)) : undefined;
    if (mange && !vivresAssures(m)) return non(5, avec(bloque(`${majuscule(AVEC_ARTICLE[mange[0]])} est gardé${AVEC_ARTICLE[mange[0]].startsWith('la ') ? 'e' : ''} pour manger jusqu’au printemps : ${AVEC_ARTICLE[r]} attendra.`)));
    const besoins: { x: IdRessource; q: number; chaleur?: true }[] = [...v.matieres.map(([x, q]) => ({ x, q })), ...(v.chaleur ? [{ x: 'charbon_bois' as const, q: v.chaleur, chaleur: true as const }] : [])];
    const la = (y: Brouillon, { x, chaleur }: (typeof besoins)[number]): number => Math.max(0, dispo(y, x)) + (chaleur ? Math.max(0, dispo(y, 'charbon')) * CHALEUR.charbon : 0);
    // D'abord ce qui ne se fabrique pas : c'est lui qui dit combien de tours sont possibles.
    for (const z of besoins) if (!seFabrique(z.x) || pile.includes(z.x)) {
      fois = Math.min(fois, Math.floor(la(b, z) / z.q + PETIT));
      if (!fois) return non(5, avec(sansMatiere(b, z.x, z.q, r)));
    }
    /** Tours dont tout est déjà là. */
    let prets = fois;
    let avant: EtatPrevu | null = null;
    const prendre = (z: (typeof besoins)[number], q: number): void => {
      if (!z.chaleur) return retenir(b, z.x, q);
      const bois = Math.min(q, Math.max(0, dispo(b, z.x)));
      retenir(b, z.x, bois);
      if (q - bois > PETIT) retenir(b, 'charbon', (q - bois) / CHALEUR.charbon);
    };
    for (const z of besoins) if (!seFabrique(z.x) || pile.includes(z.x)) prendre(z, z.q * fois);
    for (const z of besoins) if (seFabrique(z.x) && !pile.includes(z.x)) {
      const a = Math.min(la(b, z), z.q * fois);
      prets = Math.min(prets, Math.floor(a / z.q + PETIT));
      prendre(z, a);
      if (z.q * fois - a <= PETIT) continue;
      const s = obtenir(b, z.x, z.q * fois - a, pile, null);
      if (s.e.etat !== 'cours') {
        if (!prets) return non(4, avec(s.e));
        fois = Math.min(fois, prets);
        continue;
      }
      b = s.b;
      avant = s.e;
    }
    if (prets) {
      if (v.sorte === 'scie') b.scier = true;
      else if (v.sorte === 'taille') b.tailler = true;
      else if (v.sorte === 'fumoir') b.fumer = true;
      else if (v.sorte === 'tri') b.trier.add(v.id as IdPierre);
      else {
        const libres = atelier.libres.filter((id) => !b.lancer.some((x) => x.objetId === id && memeCote(x.recette, v.id)));
        for (const objetId of libres.slice(0, prets)) b.lancer.push({ objetId, recette: v.id });
        if (!libres.length && !fournees.some((f) => f.recette === v.id)) return { b, note: 8, e: avec({ etat: 'cours', phrase: `${majuscule(ATELIERS[v.recette!.atelier].ton)} sert déjà : ce sera juste après.` }) };
      }
      return { b, note: 10, e: avec({ etat: 'cours', phrase: (x) => { const [p] = mains(x, v); return `Il en manque : ${p?.statut === 'joueur' ? 'ton personnage' : p?.nom ?? 'quelqu’un'} s’en charge.`; } }) };
    }
    const dabord = avant?.chaine;
    return { b, note: PAR_ETAPES.has(v.id) ? 10 : 7, e: avec({ etat: 'cours', phrase: dabord ? (x) => `D’abord : ${dabord(x)}.` : 'On fabrique d’abord ce qu’il lui faut.' }) };
  }

  let b = b0;
  // Une fournée lancée ainsi, et dont la matière est partie ailleurs : on la refait, si elle se fabrique.
  for (const f of fournees) {
    const r = f.auto && f.etape === 'charger' ? recetteDe(f.recette) : undefined;
    for (const [x, q] of r ? resteAMettre(r, f) : []) {
      const n = Math.min(q, -dispo(b, x));
      if (n > PETIT && seFabrique(x)) b = obtenir(b, x, n, [r!.produit.ressource], null).b;
    }
  }
  /** Ce que l'on peut encore apporter d'ailleurs : cela ne se fabrique pas. */
  const libre = (l: LieuDeRangement, x: IdRessource): number => {
    let n = b.libre.get(x);
    if (n === undefined) {
      const par = new Map<string, number>();
      for (const s of stocksAvec(m, x)) {
        if (s.genre === 'foyer' || estInaccessible(m, s.id) || Math.hypot(s.x - l.x, s.y - l.y) > ENTREPOTS.loin) continue;
        const lieu = lieuDuStockId(m.etat, s.id);
        const garder = entrepotDe(m, lieu)?.regles[x]?.garder;
        par.set(lieu?.cle ?? s.id, Math.min((par.get(lieu?.cle ?? s.id) ?? 0) + libreDans(m, s, x).q, garder !== undefined && lieu ? Math.max(0, enStock(m, lieu, x) - garder) : Infinity));
      }
      b.libre.set(x, (n = [...par.values()].reduce((a, q) => a + q, 0)));
    }
    return Math.max(0, n);
  };
  const etats = new Map<IdRessource, EtatPrevu>();
  const poids: Record<EtatPrevu['etat'], number> = { bloque: 2, cours: 1, attente: 0 };
  for (const t of cibles(m).map((t, i) => ({ ...t, i })).sort((x, y) => (y.e.priorite ?? 2) - (x.e.priorite ?? 2) || rangDe(x.r) - rangDe(y.r) || x.i - y.i)) {
    const manque = t.garder - t.la - enRouteVers(m, t.l, t.r).quantite;
    if (manque < Math.min(ENTREPOTS.miettes, t.garder) - PETIT) continue;
    const apporte = Math.min(manque, libre(t.l, t.r));
    if (apporte > PETIT) { dispo(b, t.r); oter(b.libre, t.r, apporte); oter(b.dispo, t.r, apporte); }
    if (manque - apporte <= PETIT) continue;
    const x = obtenir(b, t.r, manque - apporte, [], t.garder);
    b = x.b;
    const avant = etats.get(t.r);
    if (!avant || poids[x.e.etat] > poids[avant.etat]) etats.set(t.r, x.e);
  }
  return { lancer: b.lancer, scier: b.scier, tailler: b.tailler, fumer: b.fumer, trier: b.trier, retenu: Object.fromEntries(b.retenu), etats };
}

/** Ce qu'un tour donne, avec ceux qu'on a. */
const sortieDe = (m: Monde, v: Voie): number => (v.recette ? attendue(m, v.recette) : v.sorte === 'scie' ? planchesParSciage(m.sim) : v.sorte === 'taille' ? TAILLE.produit : 1);
const FUMOIR = 'fumoir';
/** Les endroits où cela se fait : tous, et ceux qui sont libres. */
function atelierPour(m: Monde, v: Voie, poses: readonly Pose[]): { tous: string[]; libres: string[] } | { raison: string; note: number } {
  if (v.sorte === 'taille') return m.sim.montagne ? { tous: [], libres: [] } : { note: 0, raison: 'On ne taille pas encore la pierre ici.' };
  if (v.sorte === 'tri') return m.sim.fours ? { tous: [], libres: [] } : { note: 0, raison: 'On ne dégrossit pas encore les pierres ici.' };
  if (v.sorte === 'fumoir') {
    if (![...conteneursDe(m.etat).values()].some((k) => k.type === FUMOIR)) return { note: 0, raison: `Pour ${AVEC_ARTICLE[v.produit]}, il faut un fumoir : pose-en un près de tes réserves.` };
    return m.sim.cuisine ? { tous: [], libres: [] } : { note: 0, raison: 'On ne fume pas encore le poisson ici.' };
  }
  if (v.sorte === 'scie') return { tous: [], libres: [] };
  const attend = pasEncore(m, v.recette!);
  if (attend) return { note: 0, raison: attend };
  const type = v.recette!.atelier;
  const { nom, ton, feminin } = ATELIERS[type];
  const l = poses.filter((e) => e.type === type);
  if (!l.length) return { note: 0, raison: `Pour ${AVEC_ARTICLE[v.produit]}, il faut ${feminin ? 'une' : 'un'} ${nom.toLowerCase()} : pose-${feminin ? 'la' : 'le'} d’abord.` };
  const batis = l.filter((e) => estFait(m.etat, e.id));
  if (!batis.length) return { note: 1, raison: `${majuscule(ton)} n’est pas encore ${feminin ? 'bâtie' : 'bâti'}.` };
  const suivis = batis.filter((e) => !m.sim.fours!.arretes?.includes(e.id));
  if (!suivis.length) return { note: 2, raison: `${majuscule(ton)} attend tes ordres : touche-${feminin ? 'la' : 'le'}, puis « travaille sans ordre ».` };
  const bons = suivis.filter((e) => !malPlace(m, e));
  if (!bons.length) return { note: 2, raison: malPlace(m, suivis[0]!)! };
  const ouverts = bons.filter((e) => !atelierFerme(m, e));
  if (!ouverts.length) return { note: 2, raison: atelierFerme(m, bons[0]!)! };
  return { tous: ouverts.map((e) => e.id), libres: ouverts.filter((e) => !fourneeIci(m, e.id, v.id)).map((e) => e.id) };
}
function sansPersonne(m: Monde, v: Voie): string {
  const metiers = metiersDe(v);
  const un = metiers.length ? METIERS[metiers[0]!].nom : null;
  const quoi = AVEC_ARTICLE[v.produit];
  const refuse = m.sim.personnes.find((p) => p.statut !== 'libre' && p.statut !== 'joueur' && !petitAide(m, p) && !produit(m, p, v.genre) && (!metiers.length || connait(p, metiers)));
  if (refuse) return `${refuse.nom} saurait faire ${quoi} : ajoute « ${TRAVAUX[v.genre].nom} » à ses travaux, dans Gens.`;
  const joueur = m.sim.personnes.find((p) => p.statut === 'joueur');
  const seul = !!joueur && !veutFabriquer(m.sim, joueur) && (!metiers.length || connait(joueur, metiers) || (v.sorte === 'four' && !v.recette!.metierObligatoire));
  return `Personne pour faire ${quoi} : engage ${un ? `un ${un}` : 'quelqu’un'}${seul ? ', ou coche « Fabriquer ce qui manque aux entrepôts » dans « Ce que je fais »' : ''}.`;
}
const dire = (q: number): string => String(Math.round(q * 10) / 10).replace('.', ',');
/** « de farine », « d'argile » : après « pas », « pas assez », « 16 ». */
const de = (r: IdRessource): string => partitif(r).replace(/^(?:du|des) /, 'de ').replace(/^de l’/, 'd’').replace(/^de la /, 'de ').replace(/^de (?=[aeiouyéèêœ])/i, 'd’');
/** « farine ← blé (meule à bras, Basile) ». */
function chaineDe(m: Monde, v: Voie, objetId: string | undefined, f?: Fournee): string {
  const cle = f ? `d:four/${f.id}` : v.sorte === 'scie' ? 'q:2' : v.sorte === 'taille' ? 'k:1' : v.sorte === 'tri' ? 'd:four/tri' : undefined;
  const qui = m.sim.personnes.find((p) => cle !== undefined && p.activite.cle === cle) ?? mains(m, v)[0];
  const type = objetId === undefined ? undefined : (m.etat.exterieurs.find((x) => x.id === objetId) ?? m.etat.meubles.find((x) => x.id === objetId))?.type;
  const ou = v.sorte === 'four' ? ATELIERS[(type as keyof typeof ATELIERS) ?? v.recette!.atelier]?.nom ?? '' : v.sorte === 'scie' ? 'scie' : v.sorte === 'fumoir' ? nomDuRangement(FUMOIR) : 'taille';
  const nom = (r: IdRessource): string => RESSOURCES[r].nom.toLowerCase();
  return `${nom(v.produit)} ← ${[...v.matieres.map(([x]) => nom(x)), ...(v.chaleur ? ['charbon'] : [])].join(' et ')} (${ou.toLowerCase()}${qui ? `, ${qui.statut === 'joueur' ? 'toi' : qui.nom}` : ''})`;
}

/** Où en est la fabrication de cette chose, là où il en manque ; null : elle ne se fabrique pas, ou il y en a à apporter. */
export const fabricationDe = (m: Monde, r: IdRessource): EtatFabrication | null => {
  const e = seFabrique(r) ? planDe(m).etats.get(r) : undefined;
  return e ? { etat: e.etat, phrase: typeof e.phrase === 'string' ? e.phrase : e.phrase(m), ...(e.chaine && { chaine: e.chaine(m) }) } : null;
};
/** Ce qui arrête quelqu'un à qui l'on a confié ces travaux-là : la raison de la première chose qui manque et qu'il saurait faire. Null : rien ne manque, ou cela se fait. */
export function ceQuiArrete(m: Monde, p: Personne, travaux: readonly GenreTravail[]): EtatFabrication | null {
  for (const { r } of cibles(m)) {
    if (!(voies().get(r) ?? []).some((v) => { const l = metiersDe(v); return travaux.includes(v.genre) && (!l.length || connait(p, l)); })) continue;
    const e = fabricationDe(m, r);
    if (e && e.etat !== 'cours') return e;
  }
  return null;
}
/** La façon dont elle se fait ici, tant que l'atelier et les gens y sont ; null : personne, ou nulle part. */
export function commentSeFabrique(m: Monde, r: IdRessource): string | null {
  for (const v of voies().get(r) ?? []) {
    const a = atelierPour(m, v, m.sim.fours ? ateliersPoses(m) : []);
    if (!('raison' in a) && mains(m, v).length) return chaineDe(m, v, a.tous[0]);
  }
  return null;
}

// ───────────── Chaque heure ─────────────

/** Le joueur a dit « au plus », et il n'y a plus de place pour cela nulle part : un atelier qui marche tout seul s'arrête aussi. */
export function assezPartout(m: Monde, r: IdRessource): boolean {
  if (!m.sim.entrepots?.some((e) => e.regles[r]?.max !== undefined)) return false;
  let n = 0;
  for (const l of lieuxDeRangement(m.etat).values()) for (const k of l.meubles) { const s = stockDe(m, k.id); if (s && (n += placeOuverte(m, s, r)) >= ENTREPOTS.miettes) return false; }
  return true;
}
/** Lancée d'elle-même, et personne n'y a encore rien porté : elle peut s'oublier sans rien perdre. */
export const intacte = (m: Monde, f: Fournee): boolean => !!f.auto && f.etape === 'charger' && !entrees(f.apporte).length && f.fait <= 0 && !m.sim.personnes.some((p) => p.activite.cle === `d:four/${f.id}` || p.activite.vers === f.id || p.ordres.some((o) => o.cle === `d:four/${f.id}`));
/** Une fois par heure de jeu, avant que les ateliers ne se servent d'eux-mêmes (`tenirFours`) : les fournées qu'il faut. Rend ce que le plan retient de matière. */
export function lancerCeQuiManque(m: Monde): Contenu {
  const { fournees } = m.sim.fours!;
  // Celles où l'on n'a encore rien porté se redécident : ce qui n'est plus voulu s'oublie, le reste garde sa place.
  const neuves = fournees.filter((f) => intacte(m, f));
  if (!m.sim.entrepots && !neuves.length) return {};
  const [des, a] = SEULS.heures;
  if (m.heure < des || m.heure > a) return planDe(m).retenu;
  const garder = (l: readonly Fournee[]): void => { m.sim.fours = { ...m.sim.fours!, fournees: l }; };
  if (neuves.length) garder(fournees.filter((f) => !neuves.includes(f)));
  const plan = planDe(m);
  const l = plan.lancer.map(({ objetId, recette }): Fournee => neuves.find((f) => f.objetId === objetId && f.recette === recette) ?? { id: nouvelId(m, 'fournee'), objetId, recette, etape: 'charger', priorite: 2, apporte: {}, fait: 0, auto: true });
  if (l.length) garder([...m.sim.fours!.fournees, ...l]);
  // Ce que les fournées neuves attendent est déjà promis : on ne le compte pas deux fois.
  return plan.lancer.reduce((c, { recette }) => entrees(recetteDe(recette)!.materiaux).reduce((d, [x, q]) => changer(d, x, -Math.min(q, quantite(d, x))), c), plan.retenu);
}
