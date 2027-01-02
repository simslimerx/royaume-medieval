import { ARBRE_INCONNU, estCoupe, replanter, travailReplanter } from './replante';
import { estPrise, estPrive, peutSeServir } from './terres';
import type { IdRessource } from '../donnees/ressources';
import { memeEndroit } from './designation';
import { idDuPied } from './lieux';
import type { SauvageChange } from '../jeu/contrat';
import { constructible, contoursMonde, estAMoi, sauvageDe } from '../modele';
import { ageDe, croissanceDe, instantDe } from '../modele/croissance';
import { distancePolygone } from '../modele/geometrie';
import { maisonsAutour, objetsAutour, parIdentifiant } from '../modele/index-spatial';
import { gene, rayonSauvage, sauvagesPres } from '../modele/monde';
import { rayonGenant } from '../modele/regles';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { acheverParcelle, attenteSemis, enSaison, attenteDuDegel, grainesVoulues, heuresAvantSemis, moissonner, peutSemer, semable, travailParcelle } from './champs';
import type { IdMetier } from '../donnees/metiers';
import { PHRASES_MOTIF } from './chemin';
import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import { quantiteEnClair } from '../economie';
import { auMetre, avoirLeMetier, manquePour, attenteDePose, faisable, obstacleDe, planchesParSciage, besoinDe, heuresPossibles, materiauxAttendus, nomMetier, phaseEntamee, ouvrerChantier, posteDeTravail, sansAbord, saitFaire } from './chantiers';
import { alternatives } from './alternatives';
import { direFerme, horsDAtteinte, lieuFerme, nomDuStock, stockHorsDAtteinte } from './atteindre';
import { deToutesParts, tasAtteignable } from './tas';
import { EQUIPEMENTS } from './donnees/attelage';
import { ARROSER_LES_ARBRES, arrosageDUnArbre, arrosageDesArbres, arroseDesArbres, blocageArbres } from './arbres-eau';
import { boisAVenir, donnerSonBois, entameDe, oublierLArbre } from './entames';
import { aRamener, beteDe, ecrireAttelage } from './attelage';
import { blocageTerre, ouvrerTerre, travailTerre, travauxTerre } from './terrassement';
import { NOMS_SIMPLES } from './donnees/chantiers';
import { HEURES_AVANCE, OUVRAGES, OUTILS, SCIAGE, CHEVALET } from './donnees/chantiers';
import type { Contenu, Chantier, Fruitier, IdCulture, Parcelle, Consigne, GenreTravail, Personne, Priorite, Stock, Tache } from './contrat';
import { ALLURE, CAPACITE_PORTAGE, DUREE_REPAS, FEU, FROIDEUR_FEU, HABILETE_ORDINAIRE, REPOS, SEUILS } from './donnees/besoins';
import { AVEC_ARTICLE } from './donnees/ressources';
import { TOUTES_CULTURES as CULTURES } from './donnees/cultures';
import { avancerRang, travailDuRang } from './treilles';
import { ID_JOUEUR } from './donnees/depart';
import { EAU } from './donnees/eau';
import { mijoter, raisonCuisine, travailCuisine } from './cuisine';
import { aArroser, refusArroser } from './eau';
import { DETOUR_NEUF } from './donnees/rangement';
import { attraitDuRangement, avancerFournee, detourne, estGardee, fournees, ordreDuMoment, refusConserver, travailConserver } from './rangement';
import { CHAMP, DISTANCE_REFERENCE, FRUITIERS, GLANAGE, HEURES_JOURNEE, type IdGlanage, POIDS_IMPORTANCE, PREVOYANCE, REGARNIR, REPOUSSE, TRAVAUX, URGENCE_CHAMP, URGENCE_FAIM, URGENCE_FEU, URGENCE_LIT, URGENCE_LIT_EN_COURS, VERGER } from './donnees/travaux';
import { type Monde, MINUTES_JOUR, RIEN, cachetDe, changer, entrees, froideur, grille, memoire, nouvelId, noter, quantite, rangDe, remplacer, retirer, total, ajouterA, version, vue } from './monde';
import { abordStock, chargeDe, phraseSansPlace, placePour, poserASol, prendre, sansCouper, rationsDe, enTout, foyersDe, stockDe, stocksAvec, tasEtFeux, contenancePour, reservesDe, tientDansLeSac, conteneursDe, estNourriture, aDesCases, horsDesFeux } from './stocks';
import { affichage, affichages, consigneDe, lecture } from './avis';
import { estFait, litsBatis, meubleDe } from './bati';
import { DEBUT_HIVER, provisions } from './provisions';
import { URGENCE_MONTAGE } from './donnees/caravane';
import { TAILLE } from './donnees/montagne';
import { blocageLegende, forgerLegende, travailLegende } from './legendes';
import { entamerSonOutil, blocageCommande, entretenirOutil, forgerOutil, entretienPresse, outilDuTravail, raisonOutil, travailCommande, travailEntretien, travauxOutils } from './outils';
import { type IdOutil, OUTIL_DU_GESTE } from './donnees/outils';
import { apprendre, travailLecon } from './lecons';
import { prelever, recetteTenue } from './peche';
import { blocageNature, deNature, ouvrerNature, travailNature } from './nature';
import { acheverSonde, heuresDeTaille, tailleEnCours, taillerPierre } from './montagne';
import { litsVoulus } from './embauche';
import { logementDe } from './roche';
import { blocageEtage, etageDuChantier, ouvrerEtage, travailEtage, travauxEtages } from './etages';
import { laissePour } from './cote';
import { blocageFour, confieA, direMisDeCote, ouTrouver, ouvrerFour, travailFour, travauxFours } from './fours';
import { blocageSoif, ouvrerSoif, travailSoif, travauxSoif } from './soif';
import { blocageElevage, dElevageSurOrdre, ouvrerElevage, placeGardee, travailElevage, travauxElevage } from './elevage';
import { blocageChasse, chasseSurOrdre, ouvrerChasse, travailChasse, travauxChasse } from './chasse';
import { feuAEteindre } from './usure';
import { ruineSous } from './ruines';
import { estEntretien, ouvrerMaison, sEnCharge, travailMaison, travauxMaisons } from './vieillir';
import { attendLeBeau, blocageMeteo, ouvrerMeteo, travailMeteo, travauxMeteo } from './meteo';
import { entrepotQuiManque, transitEnPassant, estTransit, horsDeLaGarde, lieuDuStockId, placeReglee, travailEntrepot } from './entrepots';
import { dansLaZone } from './zone-peinte';
import { faisable as peutSienne, outiller } from './outils-a-soi';
import { fabriquePourGarder, fumageVoulu, produit, sciageVoulu, tailleVoulue, veutFabriquer } from './production';
import { maisonsPrises } from './familles-union';
import { heureDAider, interditParLAge, petitAide } from './ages';
import { partLibre, sYMet } from './ramassage';

/**
 * Tout ce qu'il y a à faire, vu d'une seule façon : ce que le joueur a désigné (`t:`), les champs (`p:`), les arbres fruitiers (`f:`),
 * les chantiers (`c:` l'ouvrage, `a:` les matériaux), et ce que les gens font d'eux-mêmes : ranger un tas (`g:`), garnir le feu (`b:`),
 * apporter des graines (`s:`), tailler un outil de bois (`o:`). Ceux du premier lot du chapitre 4 : `d:etage/`, `d:four/`, `d:soif/` ; du chapitre 5 : `d:elevage/`, `d:chasse/`.
 * À PART, hors de `tousLesTravaux` : regarnir un entrepôt (`m:<entrepôt>/<ressource>`, `entrepots.ts`), que seuls cherchent les porteurs, et les ouvriers qui n'ont rien d'autre à faire.
 */
export interface Travail {
  cle: string;
  genre: GenreTravail;
  priorite: Priorite;
  /** Où se tenir pour travailler, et à quelle distance (m). */
  x: number;
  y: number;
  portee: number;
  /** Heures en tout et déjà faites (0 et 0 pour un transport). */
  heures: number;
  fait: number;
  /** La suite immédiate d'un ouvrage commencé : la seconde moitié d'un mur. On la préfère à un nouvel ouvrage. */
  entame?: true;
  /** Transport : ressource, stock de départ, destination (stock, ou parcelle). Absent : rien à porter, ou nulle part où aller. */
  /** Métier et niveau de l'ouvrage, quand ils viennent d'une recette. */
  metier?: IdMetier;
  niveau?: number;
  /** Ramassage de nourriture. */
  nourrit?: boolean;
  /** Bâtir un feu, ou y apporter ses matériaux. */
  foyer?: true;
  /** Travail d'un champ de légumes : de quoi manger bientôt. */
  vivres?: true;
  /** Ouvrage de confort : il attend que l'essentiel soit fait. */
  confort?: true;
  /** Champ qui n'attend pas (`URGENCE_CHAMP`). */
  presse?: true;
  /** Un lit tout prêt pour qui n'en a pas : le mettre en place ce soir, pas dans cinq jours. */
  couche?: true;
  /** Le lit que l'on bâtit pour qui n'en a pas : son bois, ses planches, son ouvrage. */
  litEnCours?: true;
  /** La maison en pièces de la caravane : la monter d'abord. */
  montage?: true;
  transport?: { ressource: IdRessource; de: string; vers: string };
  /** Le stock près duquel il faut se tenir : hors d'atteinte, on en prend un autre. */
  source?: string;
  /** Scier à un chevalet posé : lequel, et les bûches que l'on y prend. */
  chevalet?: { id: string; /** Les bûches à y porter ; absent : il les a dans les bras. */ bois?: string; /** Combien de fois scier, au plus, avec ce qu'il emporte. */ fois: number };
  /** Pour garnir un entrepôt, sans que personne ne l'ait demandé (`production.ts`) : seulement qui veut bien (`veutFabriquer`). */
  fabrique?: true;
  /** Une fournée lancée ainsi : le travail qu'elle est dans une liste. Y porter la matière en fait partie. */
  ouvrage?: 'fondre' | 'ouvrager' | 'entretenir_maison';
  /** Réservé à cette personne. */
  pour?: string;
  /** Vers où il se tourne en travaillant ; absent : vers `x`, `y`. */
  regard?: Vec;
  /** Combien de gens y sont utiles ensemble. */
  ensemble: number;
  /** −2 à −5, sous la montagne. Absent : à la surface, ou à −1. */
  etage?: number;
}

/** Où se tenir et où l'on en est, pour les travaux qui changent de place en route. */
export type Lieu = Pick<Travail, 'x' | 'y' | 'heures' | 'fait' | 'regard'> & Partial<Pick<Travail, 'portee' | 'source'>>;

const EST_TRANSPORT: ReadonlySet<GenreTravail> = new Set(['ranger', 'approvisionner', 'garnir_feu', 'apporter_graines', 'apporter_materiaux', 'poser']);
export const estTransport = (g: GenreTravail): boolean => EST_TRANSPORT.has(g);

export const tropTard = (c: IdCulture): string => `Trop tard pour semer ${CULTURES[c].mots.du} : ${CULTURES[c].mots.pasMur} avant le gel.`;
/** De quoi manger bientôt, sans moulin ni four. */
const vivriere = (c: IdCulture): boolean => CULTURES[c].vivriere === true;
export const estInaccessible = (m: Pick<Monde, 'sim'>, cle: string): boolean => (m.sim.inaccessibles[cle] ?? 0) > m.sim.pas;
/** Une recherche longue, elle aussi, a échoué pour cet endroit (`noterInaccessible`, `gens.ts`). */
export const cleLongue = (cle: string): string => `long/${cle}`;
/** Pour un besoin, qui va aussi loin qu'il faut : « trop loin » pour un ouvrage ne condamne pas la réserve où l'on rentre manger. */
export const condamne = (m: Pick<Monde, 'sim'>, cle: string): boolean => (estInaccessible(m, cle) && m.sim.motifs?.[cle] !== 'loin') || estInaccessible(m, cleLongue(cle));

interface Gardien { i: number; contenance: number | 'compter'; attrait: number; detour?: number }
const gardiensVus = memoire<Map<IdRessource, readonly Gardien[]>>();
/** Les réserves qui gardent cette ressource, dans l'ordre de la liste, pleines ou non. Gardées tant que rien n'est posé ni retiré. `contenance` « compter » : le sac du départ, ou des cases, dont la place ne se lit pas d'un seul nombre. */
function gardiens(m: Monde, r: IdRessource): readonly Gardien[] {
  const prises = maisonsPrises(m.etat);
  const par = gardiensVus([reservesDe(m), conteneursDe(m.etat), prises, !!m.sim.cuisine, m.etat.simulation?.fours, m.etat.simulation?.cases], () => new Map());
  let l = par.get(r);
  if (l) return l;
  l = reservesDe(m).flatMap(({ i }): Gardien[] => {
    const s = m.sim.stocks[i]!;
    // Chez une famille : ses coffres ne sont plus les nôtres.
    const chez = prises.size ? conteneursDe(m.etat).get(s.id)?.maisonId : undefined;
    if (chez != null && prises.has(chez)) return [];
    const contenance = s.baluchon ? 'compter' : contenancePour(m.etat, s, r);
    return contenance !== null ? [{ i, contenance: aDesCases(conteneursDe(m.etat).get(s.id)?.type ?? '') ? 'compter' : contenance, attrait: attraitDuRangement(m, s, r) }] : [];
  });
  const la = l.map((g) => m.sim.stocks[g.i]!);
  par.set(r, (l = l.map((g, n) => (detourne(m, la[n]!, la, r) ? { ...g, detour: DETOUR_NEUF } : g))));
  return l;
}
/** Plus loin que tout. */
const HORS_ENTREPOT = 1e6;
/** Réserve la plus proche qui a de la place, sans compter celles qu'on ne peut pas atteindre. */
export function reservePour(m: Monde, r: IdRessource, q: number, p: Vec, horsTransit = false): Stock | null {
  let mieux: Stock | null = null;
  let d = Infinity;
  // Ce que l'on fabrique pour un entrepôt ne va dans la caravane ou le sac que faute de mieux : on ne l'en ressortirait plus, et l'on en referait sans fin.
  const garde = fabriquePourGarder(m, r);
  for (const { i, contenance, attrait, detour = 0 } of gardiens(m, r)) {
    const s = m.sim.stocks[i]!;
    const e = Math.hypot(s.x - p.x, s.y - p.y) * attrait + detour + (garde && !lieuDuStockId(m.etat, s.id) ? HORS_ENTREPOT : 0) + (m.sim.terres && estPrive(m, s) ? HORS_ENTREPOT : 0);
    if (!(e < d) || (horsTransit && estTransit(m, lieuDuStockId(m.etat, s.id)))) continue;
    const place = contenance === 'compter' ? placePour(m.etat, s, r) : sansCouper(r, Math.max(0, contenance - total(s.contenu) - (m.sim.elevage ? placeGardee(m, s, r) : 0)));
    if (place < Math.min(0.5, q) || estInaccessible(m, s.id) || (m.sim.entrepots && placeReglee(m, s, r, place) < Math.min(0.5, q)) || stockHorsDAtteinte(m, s, p)) continue;
    [mieux, d] = [s, e];
  }
  return mieux;
}
/** Il y aurait de la place, mais dans une réserve que l'on ne peut pas rejoindre : c'est elle qu'il faut ouvrir. */
export function reserveFermee(m: Monde, r: IdRessource, de: Stock | Personne): string | null {
  for (const { i } of gardiens(m, r)) {
    const s = m.sim.stocks[i]!;
    // Le chemin d'abord : il est déjà connu, la place se calcule.
    const motif = horsDAtteinte(m, abordStock(m.etat, s), de);
    if (motif && placePour(m.etat, s, r) >= 0.5) return direFerme(nomDuStock(m, s), motif);
  }
  return null;
}
/** Ce tas attend une réserve qui existe, mais que l'on ne rejoint pas. */
export function rangementFerme(m: Monde, t: Travail): boolean {
  const s = t.genre === 'ranger' && !t.transport ? stockDe(m, t.cle.slice(2)) : undefined;
  const r = s && entrees(s.contenu)[0]?.[0];
  return !!r && reserveFermee(m, r, s) !== null;
}
const rationsEnTout = [memoire<number>(), memoire<number>()] as const;
/** Toutes les rations en réserve, mangées crues ou cuites. */
const rationsDesStocks = (m: Monde, feu: boolean): number => rationsEnTout[feu ? 1 : 0]([m.sim.stocks, version(m.sim.stocks)], () => m.sim.stocks.reduce((s, x) => s + rationsDe(x.contenu, feu), 0));
/**
 * `garde` : pour ce qui se fabrique tout seul, on n'entame pas ce que le joueur garde dans un entrepôt.
 * Stock le plus proche qui a de cette ressource (jamais le bois déjà près d'un feu). `assez` : on va y travailler sur place (scier, tailler un
 * outil), et non y prendre une charge ; un tas resté au fond de la mine ne compte alors pas, car cet ouvrage se fait dehors.
 */
export function sourceDe(m: Monde, r: IdRessource, p: Vec, assez?: number, garde = false, la?: (s: Stock) => boolean): Stock | null {
  let mieux: Stock | null = null;
  let d = Infinity;
  for (const s of assez === undefined || assez > 0 ? stocksAvec(m, r) : m.sim.stocks) {
    // Ce qui est à lui seul, ou à quelqu'un, ne sert à l'ouvrage de tous que s'il n'y a rien d'autre.
    const prive = m.sim.terres && estPrive(m, s, r) ? HORS_ENTREPOT : 0;
    if (s.genre === 'foyer' || quantite(s.contenu, r) < (assez ?? 0.01) || (assez !== undefined && s.etage !== undefined) || estInaccessible(m, s.id) || (la && !la(s))) continue;
    if (Math.hypot(s.x - p.x, s.y - p.y) + prive >= d || (s.genre === 'sol' && !tasAtteignable(m, s)) || (m.sim.terres && estPrise(m, s))) continue;
    if (garde && horsDeLaGarde(m, s, r) < (assez ?? 0.01) - 1e-6) continue;
    const e = Math.hypot(s.x - p.x, s.y - p.y) + prive;
    if (e < d) [mieux, d] = [s, e];
  }
  return mieux;
}

/** Un ouvrage qui se fait près de ce stock : au bord d'un bûcher, pas en son centre ; sans stock, là où est la personne. */
export const pres = (m: Monde, s: Stock | null, p: Vec): { x: number; y: number; portee: number } => {
  const a = s && abordStock(m.etat, s);
  return a ? { ...a, portee: Math.max(1.6, a.portee) } : { x: p.x, y: p.y, portee: 1.6 };
};
function dUneTache(m: Monde, t: Tache): Travail {
  if (deNature(t)) return travailNature(m, t);
  return { cle: `t:${t.id}`, genre: t.genre, priorite: t.priorite, x: t.x, y: t.y, portee: t.rayon + 1.2, heures: t.heures, fait: t.fait, ensemble: TRAVAUX[t.genre].ensemble, ...(t.pour !== undefined && { pour: t.pour }), ...(t.genre === 'glaner' && { nourrit: rationsDe(t.produit, false) > 0 }) };
}
/** Tout ce qu'il faut ; ou, quand il n'en reste nulle part, au moins la moitié : on sème clair plutôt que de laisser la terre nue. */
const assezDeGraines = (m: Monde, p: Parcelle): boolean =>
  p.graines >= grainesVoulues(p) - 1e-6 || (p.graines >= grainesVoulues(p) * CHAMP.clair && !sourceDe(m, 'graines_plants', p) && !m.sim.personnes.some((q) => quantite(q.porte, 'graines_plants') > RIEN));
/** Graines à garder pour les légumes, qui nourrissent les premiers : le blé attend, sauf si le joueur l'a mis devant. */
const grainesGardees = (m: Monde, p: Parcelle): number =>
  vivriere(p.culture) ? 0 : m.sim.parcelles.filter((q) => vivriere(q.culture) && q.priorite >= p.priorite && (q.phase === 'friche' || q.phase === 'bechee') && peutSemer(q.culture, m.jour)).reduce((s, q) => s + Math.max(0, grainesVoulues(q) - q.graines), 0);
const phasesDesChamps = memoire<string>();
let vus: { pas: number; parcelles: unknown; stocks: number; assure: boolean } | null = null;
/** Ce qu'on a et ce qui pousse suffit-il jusqu'au printemps ? Gardé en mémoire pour la minute. */
export function vivresAssures(m: Monde): boolean {
  const [pas, stocks] = [m.sim.pas, rationsDesStocks(m, true)];
  const phases = phasesDesChamps([m.sim.parcelles, version(m.sim.parcelles)], () => m.sim.parcelles.map((p) => `${p.id}${p.phase}${p.surface}`).join());
  if (vus && vus.pas === pas && vus.parcelles === phases && vus.stocks === stocks) return vus.assure;
  vus = { pas, parcelles: phases, stocks, assure: ((v) => v.jours + v.enTerre >= (m.jour % JOURS_ANNEE < JOURS_SAISON.printemps ? Math.min(v.voulu, CHAMP.printemps) : v.voulu))(provisions(m)) };
  return vus.assure;
}
/** Une récolte mûre se perd, et des légumes semés trop tard affament l'hiver. Le blé, lui, attend son tour. Le joueur peut toujours remettre à plus tard : priorité basse. */
const champPresse = (m: Monde, p: Parcelle, genre: GenreTravail): boolean =>
  p.priorite > 1 && !m.sim.seulement && (genre === 'recolter' || (vivriere(p.culture) && (genre === 'becher' || genre === 'semer') && semable(p, m.jour) && !vivresAssures(m)));
/** Combien de gens y sont utiles ensemble, selon sa taille. Un potager posé se travaille du bord : chacun y a son côté (`postes.ts`). */
const brasAuChamp = (p: Parcelle, genre: GenreTravail): number => (p.cases.length ? Math.min(TRAVAUX[genre].ensemble, Math.ceil(p.surface / CHAMP.parBras)) : TRAVAUX[genre].ensemble);
function dUneParcelle(m: Monde, id: string): Travail | null {
  const p = m.sim.parcelles.find((x) => x.id === id);
  const w = p && travailParcelle(p, m.jour);
  if (!p || !w || (w.genre === 'semer' && !assezDeGraines(m, p))) return null;
  // On avance dans le champ à mesure que le travail se fait.
  const c = p.cases[Math.min(p.cases.length - 1, Math.floor((p.fait / w.heures) * p.cases.length))];
  return { cle: `p:${p.id}`, genre: w.genre, priorite: p.priorite, x: c ? c.x + 0.5 : p.x, y: c ? c.y + 0.5 : p.y, portee: c ? 1 : 2.4, heures: w.heures, fait: p.fait, ensemble: brasAuChamp(p, w.genre), ...(vivriere(p.culture) && { vivres: true as const }), ...(champPresse(m, p, w.genre) && { presse: true as const }) };
}
/** Un fruitier dont on sait l'âge porte à partir d'une certaine taille ; planté avant cette règle, après un an. */
const enAgeDePorter = (m: Monde, f: Fruitier): boolean => { const c = ageDe(m.etat, f.id); return c ? c.fruits > 0 : m.sim.pas - f.depuis >= VERGER.jours * MINUTES_JOUR; };
/** Sa récolte grandit avec lui. */
const paniersDe = (m: Monde, e: { id: string; type: string }): number => Math.round(FRUITIERS[e.type]!.paniers * (ageDe(m.etat, e.id)?.fruits ?? 1));
function dUnFruitier(m: Monde, id: string, f = m.sim.fruitiers.find((x) => x.id === id)): Travail | null {
  const e = f && parIdentifiant(m.etat.exterieurs).get(id);
  const fiche = e && FRUITIERS[e.type];
  if (!f || !e || !fiche || m.climat.saison !== fiche.saison || f.cueilli >= m.climat.annee || !enAgeDePorter(m, f) || entameDe(m.sim, { exterieurId: id })) return null;
  return { cle: `f:${id}`, genre: 'cueillir', priorite: 2, x: e.x, y: e.y, portee: 1.6, heures: paniersDe(m, e) * VERGER.heuresParPanier, fait: f.fait, ensemble: TRAVAUX.cueillir.ensemble };
}
const transport = (cle: string, genre: GenreTravail, p: { x: number; y: number }, ensemble: number, t: Travail['transport'], priorite: Priorite = 2): Travail =>
  ({ cle, genre, priorite, x: p.x, y: p.y, portee: 1.25, heures: 0, fait: 0, ensemble, ...(t && { transport: t }) });
function rangement(m: Monde, s: Stock): Travail | null {
  // Ce qui est sur la charrette attend qu'on ordonne de la décharger.
  if (s.genre !== 'sol' || s.charrette) return null;
  let t: Travail['transport'];
  for (const [r, q] of entrees(s.contenu)) {
    if (s.baluchon && tientDansLeSac(r)) continue; // bien au sec où il est
    // Un dépôt de transit passe d'abord, même plus loin que le vrai (décision du créateur).
    const vers = transitEnPassant(m, r, s) ?? (fabriquePourGarder(m, r) ? entrepotQuiManque(m, r, s) : null) ?? reservePour(m, r, q, s);
    if (!vers) continue;
    t = { ressource: r, de: s.id, vers: vers.id };
    break;
  }
  return { ...transport(`g:${s.id}`, 'ranger', s, Math.ceil(chargeDe(s.contenu) / CAPACITE_PORTAGE), t), ...(s.etage !== undefined && { etage: s.etage }) };
}
const tasARangerVus = memoire<ReadonlyMap<string, Travail>>();
/** Tous les tas à ranger, par identifiant. Gardés tant que ni les stocks, ni les réserves, ni les endroits oubliés n'ont changé. */
const rangements = (m: Monde): ReadonlyMap<string, Travail> => tasARangerVus([m.sim.stocks, version(m.sim.stocks), conteneursDe(m.etat), !!m.sim.cuisine, m.etat.simulation?.fours, m.sim.inaccessibles, m.sim.pas, m.sim.entrepots, m.etat.simulation?.cases, grille(m).numero], () => {
  const r = new Map<string, Travail>();
  for (const s of m.sim.stocks) { const t = s.genre === 'sol' ? rangement(m, s) : null; if (t) r.set(s.id, t); }
  return r;
});
/** L'ordre « Tout ranger » : tous les tas l'un après l'autre. */
export const TOUT_RANGER = 'g:*';
/** Le tas le plus proche qui a une place quelque part ; null : tout est rangé, ou plus rien n'a de place. */
export function tasARanger(m: Monde, p: Vec): Travail | null {
  let mieux: Travail | null = null;
  let d = Infinity;
  for (const s of m.sim.stocks) {
    const e = Math.hypot(s.x - p.x, s.y - p.y);
    const t = e < d && !estInaccessible(m, `g:${s.id}`) ? rangement(m, s) : null;
    if (t?.transport) [mieux, d] = [t, e];
  }
  return mieux;
}
/** Il a coché « Fabriquer ce qui manque aux entrepôts », et il y manque du poisson fumé. */
const joueurFume = (m: Monde): boolean => m.sim.fabrication?.joueur === true && fumageVoulu(m);
/** Ce que le joueur a commandé au fumoir ou au séchoir est pour lui s'il s'est choisi, ou si aucun ouvrier ne s'y mettrait vite (`sYMet`) ; sinon, l'un d'eux s'y met. */
const commandePourMoi = (m: Monde, stockId: string): boolean => { const o = ordreDuMoment(m, stockId); return !!o && (o.pour === ID_JOUEUR || !m.sim.personnes.some((p) => sYMet(m, p) && (!m.sim.terres || !refusConserver(m, stockId, p)))); };
/** Ce que le personnage du joueur ne fait que sur ordre, cultures allumées : arroser (champs et arbres, décision du créateur), fumer, ranger les vivres avant le reste. Ses gens le font d'eux-mêmes. */
const surOrdre = (m: Monde, t: Travail): boolean => chasseSurOrdre(t) || (!!m.sim.elevage && dElevageSurOrdre(m, t)) || (!!m.sim.cuisine && (t.genre === 'arroser' || (t.genre === 'conserver' && !joueurFume(m) && !commandePourMoi(m, t.cle.slice(2))) || (t.genre === 'ranger' && t.transport?.ressource !== 'oeufs' && estGardee(t.transport?.ressource))));
/**
 * Les feux que l'on entretient : un par personne, pas ceux des maisons vides. D'abord là où il y a un lit, puis celui qui a déjà du bois :
 * on ne change pas de feu tous les jours.
 */
export function foyersUtiles(m: Monde): readonly Stock[] {
  // Les conteneurs changent d'objet avec tout ce qu'on pose, bâtit ou creuse ; l'heure compte pour les endroits oubliés.
  return foyersGardes([foyersDe(m), maisonneeDe(m), m.sim.inaccessibles, m.sim.pas, conteneursDe(m.etat), m.etat.meubles, m.etat.simulation?.faits, m.etat.simulation?.montagne, foyersFermes(m)], () => choisirFoyers(m));
}
const foyersGardes = memoire<readonly Stock[]>();
const fermesVus = memoire<string>();
/** Les feux qu'aucun des siens ne peut rejoindre, par leurs noms. Seul, un feu n'a pas à être choisi : on ne regarde pas. */
const foyersFermes = (m: Monde): string => (foyersDe(m).length < 2 ? '' : fermesVus([foyersDe(m), m.sim.personnes, version(m.sim.personnes), grille(m).numero, m.climat, m.etat.portes], () =>
  foyersDe(m).filter((s) => !m.sim.personnes.some((p) => p.statut !== 'libre' && !stockHorsDAtteinte(m, s, p))).map((s) => s.id).join()));
const maisonneeVue = memoire<readonly (string | undefined)[]>();
let maisonnee: readonly (string | undefined)[] = [];
/** Le lit de chacun des siens, dans l'ordre. La même liste tant que personne n'arrive, ne part ni ne change de lit : à chaque minute, chacun change, mais pas cela. */
const maisonneeDe = (m: Monde): readonly (string | undefined)[] => maisonneeVue([m.sim.personnes, version(m.sim.personnes)], () => {
  const l: (string | undefined)[] = [];
  for (const p of m.sim.personnes) if (p.statut !== 'libre') l.push(p.lit);
  return l.length === maisonnee.length && l.every((x, i) => x === maisonnee[i]) ? maisonnee : (maisonnee = l);
});
function choisirFoyers(m: Monde): Stock[] {
  const siens = maisonneeDe(m);
  const bras = siens.length;
  const vus = foyersDe(m).filter((s) => !estInaccessible(m, s.id));
  // Un feu que l'on ne peut pas rejoindre ne prend pas la place d'un autre ; s'il n'y a que lui, il reste, et l'alerte dit pourquoi il s'éteint.
  const fermes = foyersFermes(m).split(',');
  const ouverts = vus.filter((s) => !fermes.includes(s.id));
  const tous = ouverts.length ? ouverts : vus;
  if (!bras || tous.length <= 1) return tous;
  const conteneurs = conteneursDe(m.etat);
  const lits = new Set(litsBatis(m).flatMap((f) => logementDe(m.etat, f) ?? []));
  // Une seule maison chaude suffit à ceux qui y dorment ensemble.
  const foyers = new Set(siens.flatMap((lit) => ((f) => f && logementDe(m.etat, f))(meubleDe(m.etat, lit)) || []));
  const note = (s: Stock): number => {
    const h = conteneurs.get(s.id)?.maisonId;
    return (h && lits.has(h) ? 4 : h ? 2 : 0) + (quantite(s.contenu, 'bois') > RIEN ? 1 : 0);
  };
  const rang = tous.map((s, i) => ({ s, i, n: note(s) })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.s);
  // Le premier de chaque maison.
  const premiers = new Map<string | null | undefined, Stock>();
  for (const s of rang) { const h = conteneurs.get(s.id)?.maisonId; if (!premiers.has(h)) premiers.set(h, s); }
  const chez = [...foyers].flatMap((h) => premiers.get(h) ?? []);
  return chez.length ? chez : rang.slice(0, 1);
}
const dormants = memoire<Stock | undefined>();
/** Le premier feu où personne ne vient et où il reste du bois. */
const boisDormant = (m: Monde): Stock | undefined => dormants([foyersUtiles(m), m.sim.stocks, version(m.sim.stocks)], () => ((utiles) => foyersDe(m).find((x) => quantite(x.contenu, 'bois') > RIEN && !utiles.has(x.id)))(new Set(foyersUtiles(m).map((y) => y.id))));
const feuxAGarnir = memoire<ReadonlyMap<string, Travail>>();
/** Tous les feux à garnir, par identifiant de stock. Gardés tant que ni les stocks, ni les endroits oubliés, ni le froid, ni le sol n'ont changé ; et les gens non plus, si l'on compte sur eux pour atteindre un tas enfermé. */
const garnissages = (m: Monde): ReadonlyMap<string, Travail> => {
  const enferme = stocksAvec(m, 'bois').some((s) => s.genre === 'sol' && !deToutesParts(m, s));
  return feuxAGarnir([m.sim.stocks, version(m.sim.stocks), foyersUtiles(m), m.sim.inaccessibles, m.sim.pas, froideur(m), grille(m).numero, enferme ? m.sim.personnes : null, enferme ? version(m.sim.personnes) : 0], () => {
    const r = new Map<string, Travail>();
    for (const s of foyersDe(m)) { const t = garnissage(m, s); if (t) r.set(s.id, t); }
    return r;
  });
};
function garnissage(m: Monde, s: Stock): Travail | null {
  if (s.genre === 'foyer' && !foyersUtiles(m).includes(s)) return null;
  if (s.genre !== 'foyer' || quantite(s.contenu, 'bois') >= (froideur(m) < FROIDEUR_FEU ? FEU.ete : FEU.seuil)) return null;
  // Plus une bûche en réserve : on reprend celles qui dorment près d'un feu où personne ne vient.
  const de = sourceDe(m, 'bois', s) ?? boisDormant(m);
  return transport(`b:${s.id}`, 'garnir_feu', s, 1, de ? { ressource: 'bois', de: de.id, vers: s.id } : undefined);
}
function semailles(m: Monde, id: string): Travail | null {
  const p = m.sim.parcelles.find((x) => x.id === id);
  if (!p || p.phase !== 'bechee' || p.graines >= grainesVoulues(p) - 1e-6) return null;
  const gardees = grainesGardees(m, p);
  const la = enTout(m, 'graines_plants');
  const de = gardees > 0 && la - gardees < grainesVoulues(p) - p.graines ? null : sourceDe(m, 'graines_plants', p);
  return { ...transport(`s:${p.id}`, 'apporter_graines', p, 1, de ? { ressource: 'graines_plants', de: de.id, vers: p.id } : undefined, p.priorite), ...(vivriere(p.culture) && { vivres: true as const }), ...(champPresse(m, p, 'semer') && { presse: true as const }) };
}
const champsVus = memoire<readonly Travail[]>();
/** Ce que demandent les champs. Gardé tant que ni eux, ni les stocks, ni l'heure, ni le sol n'ont changé ; et les gens non plus, si l'on compte sur eux pour atteindre des graines enfermées. */
const travauxDesChamps = (m: Monde): readonly Travail[] => {
  const enferme = stocksAvec(m, 'graines_plants').some((s) => s.genre === 'sol' && !deToutesParts(m, s));
  const enMain = m.sim.personnes.some((q) => quantite(q.porte, 'graines_plants') > RIEN);
  return champsVus([m.sim.parcelles, version(m.sim.parcelles), m.sim.stocks, version(m.sim.stocks), m.sim.pas, m.jour, m.sim.seulement, m.sim.inaccessibles, grille(m).numero, enMain, enferme ? m.sim.personnes : null, enferme ? version(m.sim.personnes) : 0], () =>
    m.sim.parcelles.flatMap((p) => dUneParcelle(m, p.id) ?? semailles(m, p.id) ?? []));
};

/** Clôture, chemin, pont, mur d'enclos : personne n'en meurt. Le joueur garde le dernier mot, en le mettant en priorité. */
const peutAttendre = (m: Monde, c: Chantier): boolean => c.priorite < 3 && c.genre !== 'roche' && auMetre(m.etat, c);
/** Le bois qui reste est-il à garder pour le feu ? */
const boisDuFeu = (m: Monde, c: Chantier): boolean => peutAttendre(m, c) && feuDAbord(m);
const feuDAbord = (m: Monde): boolean =>
  froideur(m) >= FROIDEUR_FEU && foyersDe(m).length > 0 && enTout(m, 'bois') < OUVRAGES.boisDuFeu;
function dUnChantier(m: Monde, id: string): Travail | null {
  const c = m.sim.chantiers.find((x) => x.id === id);
  const b = c && besoinDe(m.etat, c);
  if (!c || !b) return null;
  const base = { cle: `c:${id}`, priorite: c.priorite, ...posteDeTravail(m.etat, c, b), ...(m.sim.montagne?.filons && etageDuChantier(m, c)), ...(peutAttendre(m, c) && { confort: true as const }) };
  if (c.etape === 'pose') return { ...base, genre: 'poser', heures: 0, fait: 0, ensemble: 1, ...(estUnLit(c) && litsManquants(m) > 0 && { couche: true as const }), ...(estUnFeu(c) && { foyer: true as const }) };
  if (heuresPossibles(c, b) <= RIEN && c.fait < b.heures) return null;
  if (c.genre === 'roche') return { ...base, genre: 'creuser', heures: b.heures, fait: c.fait, ensemble: TRAVAUX.creuser.ensemble, metier: b.metier, niveau: b.niveau };
  const montage = c.genre === 'maison' && !entrees(b.materiaux).length && !c.transforme && !!m.sim.caravane?.maisons.some((h) => h.id === c.id && h.pris.toit);
  return { ...base, ...(montage && { montage: true as const }), genre: 'batir', heures: b.heures, fait: c.fait, ...(phaseEntamee(c) && { entame: true as const }), ensemble: TRAVAUX.batir.ensemble, metier: b.metier, niveau: b.niveau, ...(estUnLit(c) && litsAttendus(m).has(c.id) && { litEnCours: true as const }), ...(estUnFeu(c) && { foyer: true as const }) };
}
const estUnLit = (c: Chantier): boolean => c.genre === 'meuble' && MEUBLES[c.type ?? '']?.categorie === 'lit';
/** Combien des siens dorment encore par terre, faute de lit en place. */
export const litsManquants = (m: Monde): number => maisonneeDe(m).length - litsLoges([litsBatis(m), m.etat.simulation?.montagne], () => litsBatis(m).filter((f) => logementDe(m.etat, f) !== null).length);
const litsLoges = memoire<number>();
const litsAttendusVus = memoire<ReadonlySet<string>>();
/** Les lits en chantier que quelqu'un attend, autant qu'il en manque : ceux déjà donnés à qui n'en a pas, puis les plus avancés. Un couple partage un grand lit. */
export const litsAttendus = (m: Monde): ReadonlySet<string> => litsAttendusVus([m.sim.chantiers, version(m.sim.chantiers), m.sim.personnes, version(m.sim.personnes), m.etat.meubles, litsBatis(m), m.sim.lignee], () => {
  const lits = m.sim.chantiers.filter((c) => estUnLit(c) && meubleDe(m.etat, c.id) && logementDe(m.etat, meubleDe(m.etat, c.id)!) !== null);
  if (!lits.length) return AUCUN;
  const loges = litsBatis(m).filter((f) => logementDe(m.etat, f) !== null);
  const manque = litsVoulus(m, maisonneeDe(m).length) - loges.length;
  if (manque <= 0) return AUCUN;
  const aLit = new Set(loges.map((f) => f.id));
  const attendu = (c: Chantier): number => (c.etape === 'pose' ? 2 : m.sim.personnes.some((p) => p.litReserve === c.id && !(p.lit !== undefined && aLit.has(p.lit))) ? 1 : 0);
  const part = (c: Chantier): number => (c.total > 0 ? c.fait / c.total : 0);
  return new Set(lits.sort((a, b) => attendu(b) - attendu(a) || b.priorite - a.priorite || part(b) - part(a)).slice(0, manque).map((c) => c.id));
});
export const estUnFeu = (c: Chantier): boolean => c.genre === 'meuble' && MEUBLES[c.type ?? '']?.categorie === 'cuisson';
function apport(m: Monde, id: string): Travail | null {
  const c = m.sim.chantiers.find((x) => x.id === id);
  const b = c && besoinDe(m.etat, c);
  if (!c || !b) return null;
  const manque = entrees(materiauxAttendus(m.etat, c)).filter(([r, q]) => quantite(c.apporte, r) < q - 1e-6).map(([r]) => r);
  if (!manque.length) return null;
  let t: Travail['transport'];
  for (const ressource of manque) {
    if ((ressource === 'bois' && boisDuFeu(m, c)) || laissePour(m, ressource, c.id) <= RIEN) continue;
    const de = sourceDe(m, ressource, c);
    if (!de) continue;
    t = { ressource, de: de.id, vers: c.id };
    break;
  }
  return { ...transport(`a:${id}`, 'apporter_materiaux', c, TRAVAUX.apporter_materiaux.ensemble, t, c.priorite), ...(m.sim.montagne?.filons && etageDuChantier(m, c)), metier: b.metier, niveau: b.niveau, ...(estUnLit(c) && litsAttendus(m).has(c.id) && { litEnCours: true as const }), ...(estUnFeu(c) && { foyer: true as const }), ...(peutAttendre(m, c) && { confort: true as const }) };
}
/** On taille soi-même un outil de bois quand il n'y en a plus assez pour tout le monde. */
function tailleOutil(m: Monde): Travail | null {
  const bras = m.sim.personnes.filter((p) => p.statut !== 'libre').length;
  if (nombreOutils(m) >= bras) return null;
  const joueur = m.sim.personnes[0]!;
  return { cle: 'o:1', genre: 'fabriquer_outil', priorite: 2, ...pres(m, sourceDe(m, 'bois', joueur, OUTILS.recette.bois), joueur), heures: OUTILS.recette.jours * HEURES_JOURNEE, fait: m.sim.outillage.taille, ensemble: 1 };
}

/** Il manque des planches à un chantier, et l'on a du bois : on en scie. Jamais pour ce qui attend un toit, un métier ou une autre matière introuvable. */
function sciage(m: Monde): Travail | null {
  let voulues = 0;
  let priorite: Priorite = 1;
  let lit = false;
  for (const c of m.sim.chantiers) {
    const b = besoinDe(m.etat, c);
    if (!b || !quantite(b.materiaux, 'planches') || (c.priorite < 3 && feuDAbord(m)) || attenteDePose(m.etat, c) || obstacleDe(m.etat, b)) continue;
    const n = quantite(materiauxAttendus(m.etat, c), 'planches') - quantite(c.apporte, 'planches');
    if (n > 1e-6) [voulues, priorite, lit] = [voulues + n, Math.max(priorite, c.priorite) as Priorite, lit || litsAttendus(m).has(c.id)];
  }
  if (voulues <= 0) return null;
  const la = enTout(m, 'planches') + m.sim.personnes.reduce((s, p) => s + quantite(p.porte, 'planches'), 0);
  const bras = dansLesBras(m, m.sim.personnes.find((p) => p.activite.cle === 'q:1'));
  const ou = la < voulues - 1e-6 ? bras ? { chevalet: bras } : lieuDeCoupe(m, m.sim.personnes[0]!) : null;
  return ou && { ...unSciage(m, 'q:1', priorite, ou, Math.ceil((voulues - la) / planchesParSciage(m.sim) - 1e-6)), ...(lit && { litEnCours: true as const }) };
}
/** Il manque des planches à un entrepôt, et rien d'autre ne les demande. */
const SCIAGE_VOULU = 'q:2';
function sciagePourGarder(m: Monde): Travail | null {
  const bras = m.sim.personnes.find((p) => p.activite.cle === SCIAGE_VOULU);
  const la = dansLesBras(m, bras);
  // Les bûches qu'il porte ne sont plus dans les réserves : il finit ce qu'il a commencé.
  if (la) return { ...unSciage(m, SCIAGE_VOULU, 2, { chevalet: la }), fabrique: true };
  if (!sciageVoulu(m) || sciage(m)) return null;
  const ou = lieuDeCoupe(m, m.sim.personnes[0]!, undefined, true, (p) => produit(m, p, 'scier'));
  return ou && { ...unSciage(m, SCIAGE_VOULU, 2, ou), fabrique: true };
}
/** Deux bûches au chevalet : la même façon, qu'un chantier les demande ou que le joueur l'ordonne. Une planche commencée se finit pour l'un ou pour l'autre. */
const unSciage = (m: Monde, cle: string, priorite: Priorite, { de, chevalet: c }: LieuDeCoupe, fois = 1): Travail => ({
  cle, genre: 'scier', priorite, heures: SCIAGE.heures, fait: m.sim.outillage.sciage ?? 0, ensemble: 1,
  // Sans chevalet posé, il s'installe au bord des bûches.
  ...(c ? { x: c.x - Math.sin(c.angle) * CHEVALET.devant, y: c.y + Math.cos(c.angle) * CHEVALET.devant, portee: 1, regard: { x: c.x, y: c.y }, source: c.id, chevalet: { id: c.id, fois, ...(de && { bois: de.id }) } } : pres(m, de!, de!)),
});
/** Où l'on scie : les bûches que l'on prend, et le chevalet posé où on les porte, s'il y en a un. Sans `de` : il les a déjà dans les bras. */
type LieuDeCoupe = { de: Stock; chevalet?: ExterieurPose } | { de?: undefined; chevalet: ExterieurPose };
const chevaletsPoses = memoire<readonly ExterieurPose[]>();
/** Les chevalets de sciage montés, où peut aller l'un de ceux-là. Presque toujours aucun : tout se passe alors comme avant qu'ils existent. */
const chevalets = (m: Monde, qui: (p: Personne) => boolean = (p) => p.statut === 'joueur' || (p.statut !== 'libre' && p.autonome)): readonly ExterieurPose[] => {
  const l = chevaletsPoses([m.etat.exterieurs, m.etat.simulation?.faits], () => m.etat.exterieurs.filter((e) => e.type === CHEVALET.type && estFait(m.etat, e.id)));
  if (!l.length) return l;
  const eux = m.sim.personnes.filter(qui);
  return l.filter((c) => { const la = { x: c.x - Math.sin(c.angle) * CHEVALET.devant, y: c.y + Math.cos(c.angle) * CHEVALET.devant, portee: 1 }; return !estInaccessible(m, c.id) && eux.some((p) => !horsDAtteinte(m, la, p)); });
};
const ecart = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const plusProche = (l: readonly ExterieurPose[], p: Vec): ExterieurPose | undefined => l.reduce<ExterieurPose | undefined>((x, c) => (x && ecart(x, p) <= ecart(c, p) ? x : c), undefined);
/** Ses bûches dans les bras, il va les scier : au chevalet le plus proche de lui. */
const dansLesBras = (m: Monde, p: Personne | undefined): ExterieurPose | undefined => (p && quantite(p.porte, 'bois') >= SCIAGE.bois - 1e-6 ? plusProche(chevalets(m, (q) => q.id === p.id), p) : undefined);
/**
 * Un tas montré par le joueur : celui-là, et le chevalet le plus proche. Sinon, le chevalet qui a des bûches le plus près de lui : le choix ne
 * dépend pas de qui marche, il ne change donc pas en route. Sans chevalet, on scie au bord des bûches.
 */
function lieuDeCoupe(m: Monde, p: Vec, touche?: Stock, garde = false, qui?: (p: Personne) => boolean): LieuDeCoupe | null {
  const de = sourceDe(m, 'bois', touche ?? p, SCIAGE.bois, garde);
  if (!de) return null;
  let mieux: LieuDeCoupe = { de };
  let d = Infinity;
  for (const c of chevalets(m, qui)) {
    const la = touche ? de : sourceDe(m, 'bois', c, SCIAGE.bois, garde)!;
    if (ecart(c, la) < d) [mieux, d] = [{ de: la, chevalet: c }, ecart(c, la)];
  }
  return mieux;
}
/** Combien de bûches prendre d'un coup : de quoi scier ce qui est demandé, sans toucher à ce que le feu ou les chantiers attendent. */
export function buchesAPrendre(m: Monde, t: Travail, la: number, libre: number): number {
  const reste = lireSciage(t.cle) ? horsDesFeux(m, 'bois') - boisPromis(m) : Infinity;
  const fois = froideur(m) >= FROIDEUR_FEU ? 1 : Math.max(1, Math.min(t.chevalet!.fois, Math.floor(reste / SCIAGE.bois + 1e-6)));
  return SCIAGE.bois * Math.max(1, Math.min(fois, Math.floor(la / SCIAGE.bois + 1e-6), Math.floor(libre / SCIAGE.bois + 1e-6)));
}
/** Le chevalet que nomme cet ordre, s'il est toujours là. */
export const chevaletDe = (m: Monde, id: string | undefined, qui?: string): ExterieurPose | undefined => (id === undefined ? undefined : chevalets(m, qui === undefined ? undefined : (p) => p.id === qui).find((c) => c.id === id));

/** « Scie six planches » : l'ordre tient tout entier dans sa clé, « q:qui/faites/voulues », ou « * » tant qu'il y a du bois. */
export interface OrdreDeScier { qui: string; faites: number; voulues: number | null }
export const cleDeSciage = ({ qui, faites, voulues }: OrdreDeScier): string => `q:${qui}/${faites}/${voulues ?? '*'}`;
export function lireSciage(cle: string | undefined): OrdreDeScier | null {
  const [, qui, faites, voulues] = /^q:(.+)\/(\d+)\/(\d+|\*)$/.exec(cle ?? '') ?? [];
  return qui === undefined ? null : { qui, faites: Number(faites), voulues: voulues === '*' ? null : Number(voulues) };
}
/** Le bois qu'un chantier attend encore, s'il peut avancer. */
const boisPromis = (m: Monde): number => m.sim.chantiers.reduce((s, c) => {
  const n = quantite(materiauxAttendus(m.etat, c), 'bois') - quantite(c.apporte, 'bois');
  if (!(n > 1e-6)) return s;
  const b = besoinDe(m.etat, c);
  return !b || attenteDePose(m.etat, c) || obstacleDe(m.etat, b) ? s : s + n;
}, 0);
/** Pourquoi l'on ne scie pas sur ordre ; null si l'on peut. Le feu d'abord, puis les chantiers. */
export function refusDeScier(m: Monde, qui: Personne, de?: string): string | null {
  if (dansLesBras(m, qui)) return null;
  const p = chevaletDe(m, de, qui.id) ?? stockDe(m, de) ?? qui;
  if (feuDAbord(m)) return 'Le bois qui reste est gardé pour ton feu : abats un arbre.';
  if (!sourceDe(m, 'bois', p, SCIAGE.bois)) return 'Il faut deux bûches pour scier des planches : abats un arbre.';
  return horsDesFeux(m, 'bois') - boisPromis(m) < SCIAGE.bois - 1e-6 ? 'Le bois qui reste est promis à tes chantiers : abats un arbre.' : null;
}
/** Le tas que le joueur a touché ; sinon, ou quand il est vide, le plus proche. */
function sciageOrdonne(m: Monde, cle: string, o: OrdreDeScier): Travail | null {
  const p = m.sim.personnes.find((x) => x.id === o.qui);
  if (!p) return null;
  const id = p.ordres.find((x) => x.cle === cle)?.de;
  const c = chevaletDe(m, id, p.id);
  const bras = dansLesBras(m, p);
  const du = c && !bras ? sourceDe(m, 'bois', c, SCIAGE.bois) : null;
  const ou = bras ? { chevalet: c ?? bras } : du ? { de: du, chevalet: c! } : lieuDeCoupe(m, p, stockDe(m, id), false, (x) => x.id === p.id);
  return ou && unSciage(m, cle, 2, ou, o.voulues === null ? Infinity : Math.ceil((o.voulues - o.faites) / planchesParSciage(m.sim) - 1e-6));
}
/** L'araire que l'on fabrique, près du bois. */
function equipement(m: Monde): Travail | null {
  const o = m.sim.attelage?.ouvrage;
  if (!o) return null;
  const f = EQUIPEMENTS[o.quoi];
  const de = o.quoi === 'araire' ? sourceDe(m, 'bois', m.sim.personnes[0]!, quantite(f.materiaux, 'bois')) : recetteTenue(m, [f.materiaux]) ? sourceDe(m, 'planches', m.sim.personnes[0]!) : null;
  return de && { cle: 'h:1', genre: 'fabriquer_outil', priorite: 2, ...pres(m, de, de), heures: f.heures, fait: o.fait, ensemble: 1 };
}
function fabriquer(m: Monde, t: Travail, heures: number): boolean {
  const a = m.sim.attelage!;
  const fait = t.fait + heures;
  if (fait < t.heures) {
    ecrireAttelage(m, { ouvrage: { ...a.ouvrage!, fait } });
    return false;
  }
  if (a.ouvrage!.quoi === 'brouette') {
    if (!prelever(m, EQUIPEMENTS.brouette.materiaux)) return true;
    ecrireAttelage(m, { ouvrage: undefined, brouettes: [...(a.brouettes ?? []), { id: nouvelId(m, 'brouette'), x: t.x + 1.4, y: t.y + 0.8, angle: 0 }] });
    return true;
  }
  if (a.ouvrage!.quoi === 'charrette') {
    if (!prelever(m, EQUIPEMENTS.charrette.materiaux)) return true;
    ecrireAttelage(m, { ouvrage: undefined, charrettes: [...a.charrettes, { id: nouvelId(m, 'charrette'), x: t.x + 2, y: t.y + 1.5, angle: -Math.PI / 2 }] });
    return true;
  }
  const n = quantite(EQUIPEMENTS[a.ouvrage!.quoi].materiaux, 'bois');
  const s = sourceDe(m, 'bois', t, n);
  if (!s) return true;
  prendre(m, s, 'bois', n);
  noter(m, 'utilise', 'bois', n);
  ecrireAttelage(m, { ouvrage: undefined, araire: { x: t.x + 1.4, y: t.y + 0.8, angle: 0 } });
  return true;
}
function scier(m: Monde, t: Travail, heures: number): boolean {
  const fait = t.fait + heures;
  const { sciage: _sciage, ...reste } = m.sim.outillage;
  if (fait < t.heures) {
    m.sim.outillage = { ...reste, sciage: fait };
    return false;
  }
  m.sim.outillage = reste;
  const planches = planchesParSciage(m.sim);
  const c = t.chevalet && chevaletDe(m, t.chevalet.id);
  if (!t.chevalet) {
    const s = sourceDe(m, 'bois', t, SCIAGE.bois, t.fabrique);
    if (!s) return true;
    prendre(m, s, 'bois', SCIAGE.bois);
  }
  noter(m, 'utilise', 'bois', SCIAGE.bois);
  noter(m, 'fabrique', 'planches', planches);
  // Au bout du chevalet, et non sous ses pieds. Les bûches, il les avait dans les bras : `travailler` les ôte.
  if (c) poserASol(m, 'planches', planches, c.x + Math.cos(c.angle) * CHEVALET.bout, c.y + Math.sin(c.angle) * CHEVALET.bout);
  else poserASol(m, 'planches', planches, t.x, t.y);
  return true;
}

/** Verser l'eau case après case ; ses seaux, il les remplit en chemin (`eau.ts`). */
function arrosage(m: Monde, id: string): Travail | null {
  const p = m.sim.parcelles.find((x) => x.id === id);
  if (!p || !aArroser(m, p)) return null;
  const fait = m.sim.cuisine!.arrosages[id] ?? 0;
  const c = p.cases[Math.min(p.cases.length - 1, Math.floor((fait / p.surface) * p.cases.length))];
  return { cle: `w:${id}`, genre: 'arroser', priorite: p.priorite, x: c ? c.x + 0.5 : p.x, y: c ? c.y + 0.5 : p.y, portee: c ? 1 : 2.4, heures: p.surface * EAU.heures, fait: fait * EAU.heures, ensemble: 1 };
}

/** Les travaux du premier lot du chapitre 4 : « d:<morceau>/<id> ». Un réglage éteint : aucun. */
function duLot(m: Monde, cle: string): { morceau: 'etage' | 'four' | 'soif' | 'elevage' | 'chasse' | 'meteo' | 'maison'; id: string } | null {
  const i = cle.indexOf('/');
  const morceau = cle.slice(2, i);
  const id = cle.slice(i + 1);
  return (morceau === 'etage' && m.sim.montagne?.filons) || (morceau === 'four' && m.sim.fours) || (morceau === 'soif' && m.sim.soif) || (morceau === 'elevage' && m.sim.elevage) || (morceau === 'chasse' && m.sim.chasse) || (morceau === 'meteo' && m.sim.meteo) || (morceau === 'maison' && m.sim.demeures) ? { morceau, id } : null;
}
function travailDuLot(m: Monde, cle: string): Travail | null {
  const la = duLot(m, cle);
  switch (la?.morceau) {
    case 'etage': return travailEtage(m, la.id);
    case 'four': return travailFour(m, la.id);
    case 'soif': return travailSoif(m, la.id);
    case 'elevage': return travailElevage(m, la.id);
    case 'chasse': return travailChasse(m, la.id);
    case 'meteo': return travailMeteo(m, la.id);
    case 'maison': return travailMaison(m, la.id);
    default: return null;
  }
}
function ouvrerDuLot(m: Monde, t: Travail, heures: number, soin: number): boolean {
  switch (duLot(m, t.cle)?.morceau) {
    case 'etage': return ouvrerEtage(m, t, heures, soin);
    case 'four': return ouvrerFour(m, t, heures, soin);
    case 'soif': return ouvrerSoif(m, t, heures, soin);
    case 'elevage': return ouvrerElevage(m, t, heures);
    case 'chasse': return ouvrerChasse(m, t, heures);
    case 'meteo': return ouvrerMeteo(m, t, heures);
    case 'maison': return ouvrerMaison(m, t, heures);
    default: return true;
  }
}
function blocageDuLot(m: Monde, t: Travail, sauf?: string): string | null {
  switch (duLot(m, t.cle)?.morceau) {
    case 'etage': return blocageEtage(m, t, sauf);
    case 'four': return blocageFour(m, t, sauf);
    case 'soif': return blocageSoif(m, t, sauf);
    case 'elevage': return blocageElevage(m, t);
    case 'chasse': return blocageChasse(m, t, sauf);
    case 'meteo': return blocageMeteo(m, t);
    default: return null;
  }
}

/** Le travail d'une clé, dans son état du moment ; null s'il n'y a plus rien à y faire. */
export function travailDe(m: Monde, cle: string | undefined): Travail | null {
  if (!cle) return null;
  const id = cle.slice(2);
  switch (cle[0]) {
    case 't': {
      const t = m.sim.taches.find((x) => x.id === id);
      return t ? dUneTache(m, t) : null;
    }
    case 'p': return dUneParcelle(m, id);
    case 'f': return dUnFruitier(m, id) ?? travailDuRang(m, id);
    case 's': return semailles(m, id);
    case 'c': return dUnChantier(m, id);
    case 'a': return apport(m, id);
    case 'o': return m.sim.outils ? null : tailleOutil(m);
    case 'i': return travailLecon(m, id);
    case 'n': return travailEntretien(m, id);
    case 'j': return travailCommande(m, id);
    case 'q': { const o = lireSciage(cle); return o ? sciageOrdonne(m, cle, o) : cle === SCIAGE_VOULU ? sciagePourGarder(m) : sciage(m); }
    case 'z': { const b = beteDe(m.sim, id); return b && (aRamener(m, b) || m.sim.personnes.some((p) => p.id === b.meneur && p.activite.cle === cle)) ? { cle, genre: 'soigner', priorite: 2, x: b.x, y: b.y, portee: 1.5, heures: 0, fait: 0, ensemble: 1 } : null; }
    case 'h': return equipement(m);
    case 'k': { const t = tailleEnCours(m); return t && { cle: 'k:1', genre: 'tailler', priorite: 2, x: t.x, y: t.y, portee: 1.6, heures: heuresDeTaille(m, t), fait: t.fait, ensemble: 1, metier: 'tailleur_pierre', niveau: 3, ...(t.fabrique && { fabrique: true as const }) }; }
    case 'y': return travailLegende(m);
    case 'v': return affichage(m, id);
    case 'u': return travailCuisine(m, id);
    case 'w': return cle === ARROSER_LES_ARBRES ? arrosageDesArbres(m) : arroseDesArbres(cle) ? arrosageDUnArbre(m, cle) : arrosage(m, id);
    case 'x': return travailConserver(m, id);
    case 'l': return lecture(m, id);
    case 'e': return travailTerre(m, id);
    case 'd': return travailDuLot(m, cle);
    case 'r': return feuAEteindre(m, id);
    case 'm': return travailEntrepot(m, cle);
    case 'R': return travailReplanter(m, id);
  }
  const s = stockDe(m, id);
  return !s ? null : cle[0] === 'g' ? rangement(m, s) : garnissage(m, s);
}

/** Tout ce qu'il y a à faire en ce moment, y compris ce qui est bloqué. */
export const tousLesTravaux = (m: Monde): readonly Travail[] => travauxVus([cachetDe(m)], () => listerTravaux(m));
const travauxVus = memoire<readonly Travail[]>();
function listerTravaux(m: Monde): Travail[] {
  const res: Travail[] = m.sim.taches.map((t) => dUneTache(m, t));
  const garder = (t: Travail | null): void => void (t && res.push(t));
  res.push(...travauxDesChamps(m));
  for (const f of m.sim.fruitiers) garder(dUnFruitier(m, f.id, f));
  for (const c of m.sim.chantiers) {
    const t = dUnChantier(m, c.id);
    // Assez de matériaux pour s'y mettre vraiment, ou tout est là.
    if (t && (t.genre === 'poser' || heuresPossibles(c, besoinDe(m.etat, c)!) >= Math.min(HEURES_AVANCE, t.heures - t.fait) - 1e-6)) garder(t);
    garder(apport(m, c.id));
  }
  if (!m.sim.outils) garder(tailleOutil(m));
  garder(sciage(m));
  if (m.sim.entrepots) garder(sciagePourGarder(m));
  if (m.sim.attelage) {
    for (const b of m.sim.attelage.betes) garder(travailDe(m, `z:${b.id}`));
    garder(equipement(m));
  }
  if (m.sim.montagne?.taille || (m.sim.montagne && tailleVoulue(m))) garder(travailDe(m, 'k:1'));
  if (m.sim.terrassement) res.push(...travauxTerre(m));
  if (m.sim.legendes) garder(travailLegende(m));
  if (m.sim.avis?.length) res.push(...affichages(m));
  if (m.sim.cuisine) {
    for (const c of m.sim.cuisine.commandes) garder(travailCuisine(m, c.id));
    // Seul, on n'arrose que sur ordre : c'est au joueur de choisir. Ses gens, eux, y pensent d'eux-mêmes.
    const aide = m.sim.personnes.some((p) => p.statut === 'solde');
    if (!aide && joueurFume(m)) for (const id of fournees(m)) garder(travailConserver(m, id));
    // Ce que le joueur a commandé au fumoir ou au séchoir : il s'y met lui-même s'il est seul.
    else if (!aide && m.sim.cuisine.conserves) for (const id of fournees(m)) if (ordreDuMoment(m, id)) garder(travailConserver(m, id));
    if (aide) {
      for (const p of m.sim.parcelles) garder(refusArroser(m, p) ? null : arrosage(m, p.id));
      if (m.sim.jeunes) garder(arrosageDesArbres(m));
      for (const id of fournees(m)) garder(travailConserver(m, id));
    }
  }
  // Sans besoins, personne n'a froid : on ne garnit pas les feux.
  const feux = m.sim.seulement ? null : garnissages(m);
  const tas = rangements(m);
  for (const s of tasEtFeux(m)) garder((s.genre === 'sol' ? tas : feux)?.get(s.id) ?? null);
  if (m.sim.outils) res.push(...travauxOutils(m));
  if (m.sim.montagne?.filons) res.push(...travauxEtages(m));
  if (m.sim.fours) res.push(...travauxFours(m));
  if (m.sim.soif) res.push(...travauxSoif(m));
  if (m.sim.elevage) res.push(...travauxElevage(m));
  if (m.sim.chasse) res.push(...travauxChasse(m));
  if (m.sim.meteo?.paille) res.push(...travauxMeteo(m));
  if (m.sim.demeures) res.push(...travauxMaisons(m));
  return res;
}

const clesVues = memoire<readonly (string | undefined)[]>();
let clesEnCours: readonly (string | undefined)[] = [];
/** L'ouvrage de chacun. La même liste tant que personne n'en change. */
const clesDe = (m: Pick<Monde, 'sim'>): readonly (string | undefined)[] => clesVues([m.sim.personnes, version(m.sim.personnes)], () =>
  clesEnCours.length === m.sim.personnes.length && m.sim.personnes.every((p, i) => p.activite.cle === clesEnCours[i]) ? clesEnCours : (clesEnCours = m.sim.personnes.map((p) => p.activite.cle)));
const occupes = memoire<ReadonlyMap<string, number>>();
/** Combien de gens ont cette clé pour occupation, sans compter `sauf`. */
export function auTravail(m: Pick<Monde, 'sim'>, cle: string, sauf?: string): number {
  const l = occupes([clesDe(m)], () => {
    const r = new Map<string, number>();
    for (const { activite: { cle: k } } of m.sim.personnes) if (k !== undefined) r.set(k, (r.get(k) ?? 0) + 1);
    return r;
  });
  const n = l.get(cle) ?? 0;
  return n && sauf !== undefined && m.sim.personnes[rangDe(m.sim.personnes, sauf)]?.activite.cle === cle ? n - 1 : n;
}
/** Outils que l'on a, et ceux que des gens tiennent déjà. */
export function outils(m: Monde, sauf?: string): { total: number; pris: number } {
  const total = nombreOutils(m);
  const pris = m.sim.personnes.filter((p) => p.id !== sauf && p.activite.genre === 'travailler' && TRAVAUX[travailDe(m, p.activite.cle)?.genre ?? 'ranger'].outil).length;
  return { total, pris };
}

export const nombreOutils = (m: Monde): number => Math.floor(enTout(m, 'outils') + m.sim.personnes.reduce((s, p) => s + quantite(p.porte, 'outils'), 0) + 1e-6);
/** L'outil qu'une personne a en main : les meilleurs vont aux premiers servis. Null s'il n'en reste pas. */
export function outilDe(m: Monde, p: Personne): 'fer' | 'fortune' | null {
  let rang = 0;
  for (const q of m.sim.personnes) {
    if (q.id === p.id) break;
    if (q.activite.genre === 'travailler' && TRAVAUX[travailDe(m, q.activite.cle)?.genre ?? 'ranger'].outil) rang++;
  }
  const total = nombreOutils(m);
  return rang >= total ? null : rang < total - m.sim.outillage.fortune ? 'fer' : 'fortune';
}
/** Un outil s'use à l'ouvrage, puis casse. */
export function userOutil(m: Monde, sorte: 'fer' | 'fortune', heures: number): void {
  const k = sorte === 'fer' ? 'usureFer' : 'usureFortune';
  const usure = m.sim.outillage[k] + heures;
  if (usure < OUTILS[sorte].duree) {
    m.sim.outillage = { ...m.sim.outillage, [k]: usure };
    return;
  }
  m.sim.outillage = { ...m.sim.outillage, [k]: 0, ...(sorte === 'fortune' && { fortune: Math.max(0, m.sim.outillage.fortune - 1) }) };
  oterUnOutil(m);
}
/** Un outil a cassé : il quitte le pays, qu'il soit rangé, dans les bras de quelqu'un, ou (une partie d'avant) en morceaux dans plusieurs tas. */
/** `ou` : la réserve où il était rangé, si l'on sait lequel c'est. */
export function oterUnOutil(m: Monde, ou?: string): void {
  const s = m.sim.stocks.find((x) => x.id === ou && quantite(x.contenu, 'outils') >= 1 - 1e-6) ?? m.sim.stocks.find((x) => quantite(x.contenu, 'outils') >= 1 - 1e-6);
  const p = m.sim.personnes.find((x) => quantite(x.porte, 'outils') >= 1 - 1e-6);
  if (s) prendre(m, s, 'outils', 1);
  else if (p) remplacer(m.sim.personnes, { ...p, porte: changer(p.porte, 'outils', -1) });
  else {
    if (nombreOutils(m) < 1) return;
    let reste = 1;
    const part = (c: Contenu): number => { const n = Math.min(reste, quantite(c, 'outils')); reste -= n; return n; };
    for (const x of stocksAvec(m, 'outils')) { const n = part(x.contenu); if (n > 0) prendre(m, x, 'outils', n); }
    for (const x of [...m.sim.personnes]) { const n = part(x.porte); if (n > 0) remplacer(m.sim.personnes, { ...x, porte: changer(x.porte, 'outils', -n) }); }
  }
  noter(m, 'use', 'outils', 1);
}

/** Ce que l'on peut vraiment obtenir à la place, pour ce chantier ; sinon, comment avoir le métier. */
function plutot(m: Monde, id: string, metier: IdMetier): string {
  const c = m.sim.chantiers.find((x) => x.id === id);
  const nom = c?.genre === 'maison' ? alternatives(m.etat, id).find((x) => x.bloque)?.poste : undefined;
  const autre = nom ? NOMS_SIMPLES[nom] : c?.genre === 'meuble' && c.type ? faisable(m.etat, { genre: 'meuble', type: c.type }).alternative?.nom : undefined;
  return autre ? `seul, choisis plutôt ${autre}` : avoirLeMetier(m.etat, metier);
}
/** Il n'a pas le droit de se servir là : la réserve où il prendrait, l'atelier où il travaillerait. Ce qu'on lui a confié dans une zone à lui ouvre l'endroit. */
function refusDuLieu(m: Monde, t: Travail, qui: string): string | null {
  const p = m.sim.personnes.find((x) => x.id === qui);
  if (!p || p.statut === 'joueur' || p.consignes.some((c) => c.zone && repondA(t, c))) return null;
  const de = stockDe(m, t.transport?.de ?? t.source);
  if (de && !peutSeServir(m, p, de, t.transport?.ressource ?? (t.genre === 'scier' ? 'bois' : undefined))) return 'Ces affaires ne sont pas dans une zone commune : tes employés n’y touchent pas.';
  // Ses gens entretiennent toutes les maisons du joueur, la sienne aussi : ils restent dehors et n'y prennent rien.
  const atelier = (t.cle[0] === 'd' && t.genre !== 'entretenir_maison') || t.cle[0] === 'u' || t.cle[0] === 'x' || (t.chevalet && t.cle[0] === 'q');
  return atelier && !peutSeServir(m, p, { x: t.x, y: t.y }) ? 'Cet atelier n’est pas dans une zone commune : tes employés ne peuvent pas s’en servir.' : null;
}
/** Pourquoi un travail n'avance pas : une phrase pour le joueur, ou null s'il peut se faire. `sauf` : la personne qui demande. `outil` : faux, sans regarder s'il lui en manque un. */
export function raisonBlocage(m: Monde, t: Travail, sauf?: string, outil = true): string | null {
  // Selon l'âge de celui qui le ferait, une fois que les âges comptent.
  const qui = m.sim.lignee && sauf !== undefined ? m.sim.personnes.find((p) => p.id === sauf) : undefined;
  const age = qui?.vie ? interditParLAge(m, qui, t) : null;
  if (age) return age;
  if (m.sim.importances[t.genre] === 0) return `« ${TRAVAUX[t.genre].nom} » est arrêté : remonte son importance.`;
  // Un ouvrage que personne ne peut approcher : on dit comment en sortir, et chacun fait autre chose en attendant.
  const chantier = t.cle[0] === 'c' || t.cle[0] === 'a' ? m.sim.chantiers.find((x) => x.id === t.cle.slice(2)) : undefined;
  const serre = chantier && sansAbord(m.etat, chantier);
  if (serre) return serre;
  const ruine = chantier?.genre === 'maison' && m.sim.demeures?.ruines.length ? ruineSous(m, chantier.id.split('^')[0]!) : null;
  if (ruine) return ruine;
  const pasALui = m.sim.terres && sauf !== undefined ? refusDuLieu(m, t, sauf) : null;
  if (pasALui) return pasALui;
  const ferme = lieuFerme(m, t, sauf);
  if (ferme) return ferme;
  if (estInaccessible(m, t.cle)) return PHRASES_MOTIF[m.sim.motifs?.[t.cle] ?? 'murs'];
  if (deNature(t)) return blocageNature(m, m.sim.taches.find((x) => `t:${x.id}` === t.cle));
  if (m.sim.outils) {
    const raison = t.cle[0] === 'j' ? blocageCommande(m, t.cle, sauf) : outil ? raisonOutil(m, t, sauf) : null;
    if (raison) return raison;
    if (t.cle[0] === 'j' || t.cle[0] === 'n' || t.cle[0] === 'i') return null;
  } else if (TRAVAUX[t.genre].outil) {
    const o = outils(m, sauf);
    if (!o.total) return 'Il faut un outil, et tu n’en as plus : avec deux bûches, on en taille un en bois.';
    if (o.pris >= o.total) return 'Tous les outils sont déjà pris.';
  }
  if (t.cle[0] === 'd') return blocageDuLot(m, t, sauf);
  if (t.cle[0] === 'u') return raisonCuisine(m, t.cle.slice(2));
  if (t.genre === 'conserver') return refusConserver(m, t.cle.slice(2), m.sim.terres && sauf !== undefined ? m.sim.personnes.find((p) => p.id === sauf) : undefined);
  // N'y sont que les arbres qui ont soif et de l'eau à portée ; reste à savoir si celui-ci peut y aller.
  if (arroseDesArbres(t.cle)) return blocageArbres(m, t, sauf);
  if (t.genre === 'arroser') return refusArroser(m, m.sim.parcelles.find((x) => x.id === t.cle.slice(2))!);
  if (t.cle[0] === 'h' && m.sim.attelage?.ouvrage?.quoi === 'charrette' && !m.sim.personnes.some((p) => p.statut !== 'libre' && (sauf === undefined || p.id === sauf) && p.metiers.charron !== undefined)) return 'Il faut un charron pour cette charrette.';
  if (t.cle[0] === 'h' || t.cle[0] === 'z') return null;
  if (t.genre === 'fabriquer_outil') return sourceDe(m, 'bois', t, OUTILS.recette.bois) ? null : 'Il faut deux bûches pour tailler un outil de bois : ramasse des branches.';
  if (t.cle[0] === 'c' || t.cle[0] === 'a') {
    const attente = attenteDePose(m.etat, m.sim.chantiers.find((x) => x.id === t.cle.slice(2))!);
    if (attente) return attente;
    // Inutile d'apporter ce que personne ne saura employer.
    const qui = m.sim.personnes.filter((p) => p.statut !== 'libre' && (t.genre === 'apporter_materiaux' || sauf === undefined || p.id === sauf));
    if (t.metier && !qui.some((p) => saitFaire(p, { metier: t.metier!, niveau: t.niveau! }))) return m.sim.chantiers.some((c) => c.id === t.cle.slice(2) && c.genre === 'roche') ? `Tu as touché un filon qui demande le métier : il faut un ${nomMetier(t.metier, t.niveau)}.` : `Il faut un ${nomMetier(t.metier)} pour cet ouvrage : ${plutot(m, t.cle.slice(2), t.metier)}.`;
    if (t.genre === 'poser') return null;
  }
  if (t.genre === 'forger') return blocageLegende(m, sauf);
  if (t.cle[0] === 'e') return blocageTerre(m);
  if (t.genre === 'tailler' && !m.sim.personnes.some((p) => p.statut !== 'libre' && (sauf === undefined || p.id === sauf) && p.metiers.tailleur_pierre !== undefined)) return 'Il faut un tailleur de pierre.';
  if (estTransport(t.genre) && !t.transport) {
    if (t.genre === 'apporter_materiaux') {
      const c = m.sim.chantiers.find((x) => x.id === t.cle.slice(2))!;
      const r = entrees(materiauxAttendus(m.etat, c)).find(([x, q]) => quantite(c.apporte, x) < q - 1e-6)![0];
      if (r === 'bois' && boisDuFeu(m, c)) return 'Le bois qui reste est gardé pour ton feu : abats un arbre, ou mets cet ouvrage en priorité.';
      const n = manquePour(m.etat, c).find((x) => x.ressource === r)?.manque;
      if (r === 'planches') {
        const autre = c.genre === 'maison' ? alternatives(m.etat, c.id).find((x) => x.de && !x.bloque) : undefined;
        const ou = autre ? `, ou choisis ${NOMS_SIMPLES[autre.poste]}` : '';
        // Ce n'est pas un ennui, mais il n'y a rien à porter tant qu'elles ne sont pas sciées.
        // Personne ne scie sans qu'on le lui demande ; le personnage du joueur, lui, le fait pour son chantier.
        if (sciage(m) && !m.sim.personnes.some((q) => produit(m, q, 'scier') || (q.statut === 'joueur' && q.autonome && m.sim.travailSeul !== false)))
          return `Il manque ${quantiteEnClair(r, Math.max(1, n ?? 1))} pour ce chantier, et personne ne scie : ajoute « ${TRAVAUX.scier.nom} » aux travaux de quelqu’un, dans Gens${ou}.`;
        if (sciage(m)) return `Il scie d’abord les planches : encore ${Math.max(1, n ?? 1)}${autre ? `. Pour aller plus vite, choisis ${NOMS_SIMPLES[autre.poste]}` : ''}.`;
        const obstacle = obstacleDe(m.etat, besoinDe(m.etat, c)!);
        if (!obstacle) return c.priorite < 3 && feuDAbord(m) ? `Le bois qui reste est gardé pour ton feu : abats un arbre${ou}.` : `Il manque ${quantiteEnClair(r, Math.max(1, n ?? 1))} pour ce chantier : il les scie lui-même, ${planchesParSciage(m.sim)} dans deux bûches. Abats un arbre${ou}.`;
      }
      if (horsDesFeux(m, r) > RIEN && laissePour(m, r, c.id) <= RIEN) return direMisDeCote(m, r);
      return `Il manque ${n ? quantiteEnClair(r, n) : AVEC_ARTICLE[r]} pour ce chantier : ${ouTrouver(m.etat, r) ?? 'personne ne sait encore en faire ici'}.`;
    }
    if (t.genre === 'garnir_feu') return horsDesFeux(m, 'bois') > 0.01 ? 'Le bois qui reste pour le feu est hors d’atteinte : ouvre un passage jusqu’à lui, ou fais abattre un arbre.' : 'Plus de bois pour le feu : fais abattre un arbre.';
    if (t.genre === 'apporter_graines') return grainesGardees(m, m.sim.parcelles.find((x) => x.id === t.cle.slice(2))!) > 0 && sourceDe(m, 'graines_plants', t) ? `Tes graines sont gardées pour les légumes : fais-en ramasser d’autres pour ${m.sim.cuisine ? 'le reste' : 'le blé'}.` : 'Pas assez de graines pour semer : fais-en ramasser.';
    const s = stockDe(m, t.cle.slice(2));
    // Du baluchon, on ne range que ce qui n'y tient pas au sec.
    const r = s && (entrees(s.contenu).find(([x]) => !(s.baluchon && tientDansLeSac(x))) ?? entrees(s.contenu)[0])?.[0];
    return r ? reserveFermee(m, r, s) ?? phraseSansPlace(m.etat, m.sim.stocks, r) : null;
  }
  if (t.genre === 'glaner') {
    const r = Object.keys(m.sim.taches.find((x) => `t:${x.id}` === t.cle)!.produit)[0] as IdGlanage;
    if (!(GLANAGE[r].saisons as readonly string[]).includes(m.climat.saison)) return `Ce n’est pas la saison pour ramasser ${AVEC_ARTICLE[r]}.`;
  }
  if (t.genre === 'semer' || t.genre === 'apporter_graines') {
    const p = m.sim.parcelles.find((x) => x.id === t.cle.slice(2))!;
    if (!semable(p, m.jour)) {
      const d = attenteSemis(p.culture, m.jour);
      const degel = attenteDuDegel(p.culture, m.jour);
      if (degel && degel <= CHAMP.avance && enSaison(p.culture, m.jour)) return `Il gèle encore : on sèmera ${CULTURES[p.culture].mots.ce} dans ${degel} jour${degel > 1 ? 's' : ''}.`;
      if (enSaison(p.culture, m.jour)) return `${tropTard(p.culture)} Ses graines sont gardées pour le printemps.`;
      return `Ce n’est pas le moment de semer ${CULTURES[p.culture].mots.du} : encore ${d} jour${d > 1 ? 's' : ''} à attendre.`;
    }
  }
  if (t.genre === 'deplacer_rocher') {
    const tache = m.sim.taches.find((x) => `t:${x.id}` === t.cle)!;
    return fauteDestination(m.etat, tache.vers!, tache.rayon, tache.sauvageId);
  }
  return null;
}

/** Ce qui empêche de poser un rocher à un endroit. */
export function fauteDestination(etat: EtatJeu, vers: Vec, rayon: number, sauf?: string): string | null {
  const carte = grille({ etat } as Monde).carte;
  const boite = { x0: vers.x - rayon, y0: vers.y - rayon, x1: vers.x + rayon, y1: vers.y + rayon };
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const [x, y] = [vers.x + dx * rayon, vers.y + dy * rayon];
    if (!constructible(carte, Math.floor(x), Math.floor(y))) return 'On ne pose pas un rocher dans l’eau ni sur la montagne.';
    if (!estAMoi(etat, x, y)) return 'Cet endroit n’est pas sur ton terrain.';
  }
  const occupe =
    maisonsAutour(etat, boite, 1).some((h) => contoursMonde(h).some((c) => distancePolygone(c, vers) < rayon)) ||
    sauvagesPres(etat, boite).some((s) => s.id !== sauf && gene(s) && Math.hypot(s.x - vers.x, s.y - vers.y) < rayon + rayonSauvage(s)) ||
    objetsAutour(etat, boite).some((e) => Math.hypot(e.x - vers.x, e.y - vers.y) < rayon + rayonGenant(e)) ||
    carte.lieux.some((l) => Math.hypot(l.x - vers.x, l.y - vers.y) < rayon + l.rayon);
  return occupe ? 'Il n’y a pas la place pour ce rocher à cet endroit.' : null;
}

/** Habileté pour un travail. Le métier est celui de la recette, s'il y en a une. */
export const habilete = (p: Personne, t: Pick<Travail, 'genre' | 'metier'>): number => p.metiers[metierDe(t)] ?? HABILETE_ORDINAIRE;
export const metierDe = (t: Pick<Travail, 'genre' | 'metier'>): IdMetier => ((t.genre === 'batir' || t.genre === 'creuser' || t.genre === 'fondre' || t.genre === 'ouvrager' || t.genre === 'trier') && t.metier) || TRAVAUX[t.genre].metier;

/** Ce qui passe avant une file d'ordres ordinaires, si cette personne peut le faire : la maison de la caravane à monter, puis un lit à mettre en place, puis un champ mûr ou à semer. */
export function champDAbord(m: Monde, p: Personne): Travail | null {
  const use = entretienPresse(m);
  if (use && auTravail(m, use.cle, p.id) < 1 && !raisonBlocage(m, use, p.id)) return use;
  // Il ne prend plus rien de lui-même : ses ordres, et rien d'autre.
  if (p.statut === 'joueur' && m.sim.travailSeul === false) return null;
  for (const c of m.sim.chantiers) {
    const t = c.genre === 'maison' && c.priorite > 1 ? travailDe(m, `c:${c.id}`) : null;
    if (t?.montage && m.sim.importances.batir !== 0 && auTravail(m, t.cle, p.id) < t.ensemble && !raisonBlocage(m, t, p.id)) return t;
  }
  for (const c of m.sim.chantiers) {
    const t = c.etape === 'pose' && c.priorite > 1 ? travailDe(m, `c:${c.id}`) : null;
    if (t?.couche && m.sim.importances.poser !== 0 && auTravail(m, t.cle, p.id) < 1 && !raisonBlocage(m, t, p.id)) return t;
  }
  let eux: SesGens | undefined;
  for (const x of m.sim.parcelles) for (const cle of [`p:${x.id}`, `s:${x.id}`]) {
    const t = travailDe(m, cle);
    // Ses gens y sont, ou y vont : le personnage du joueur, qui a ses ordres, ne s'en détourne pas.
    if (t?.presse && !(p.statut === 'joueur' && auxAutres(p, t, eux ??= sesGens(m))) && m.sim.importances[t.genre] !== 0 && auTravail(m, cle, p.id) < t.ensemble && !raisonBlocage(m, t, p.id)) return t;
  }
  return null;
}
/** Un travail répond-il à un ordre permanent ? */
export const repondA = (t: Travail, c: Consigne): boolean =>
  (c.travaux.includes(t.genre) || (t.ouvrage !== undefined && c.travaux.includes(t.ouvrage))) && (!c.zone || dansLaZone(c.zone, t)) && (c.parcelleId === undefined || t.cle === `p:${c.parcelleId}` || t.cle === `s:${c.parcelleId}`);
/** Ranger attend que le personnage du joueur n'ait plus rien à faire (`rangerAuRepos`), sauf les vivres qu'il rentrait déjà entre deux travaux : les œufs, et tous sans le réglage des cultures. Jamais ce qui est promis. */
const rangeEnPassant = (m: Monde, p: Personne, { cle, transport: r }: Travail): boolean => {
  const s = m.sim.rangeSeul !== false && r && estNourriture(r.ressource) ? stockDe(m, cle.slice(2)) : undefined;
  return !!s && partLibre(m, s, r!.ressource, p.id) > 0.01;
};
/** Il a un ordre à suivre, mais quitterait son ouvrage pour un champ qui n'attend pas (`suivreOrdre`) : pas ce qu'on lui a dit de faire tout de suite. */
export function cedeAuChamp(q: Personne): boolean {
  const o = q.ordres.find((x) => x.transmis && x.attend === undefined);
  return !!o && q.autonome && o.genre === 'travailler' && !o.presse && !['p', 's', 'x'].includes(o.cle![0]!);
}
/** On n'attend quelqu'un que s'il revient dans les deux heures : pas pour se chauffer ni dormir, qui durent bien plus. */
const PAUSE_COURTE = 120 / 60;
/** Heures avant qu'il soit de retour à cet ouvrage : le chemin, le repas ou le repos, puis le retour. */
function retourDans(q: Personne, t: Vec): number {
  const { genre, reste } = q.activite;
  const pause = genre === 'manger' ? reste ?? DUREE_REPAS : genre === 'souffler' ? Math.max(0, q.besoins.repos - SEUILS.reposPasse) / -REPOS.pause : genre === 'boire' ? 0 : Infinity;
  let [ici, metres]: [Vec, number] = [q, 0];
  for (const c of [...q.chemin, t]) { metres += Math.hypot(c.x - ici.x, c.y - ici.y); ici = c; }
  return pause + metres / ALLURE;
}
/** Un de ses gens s'en occupe pour de bon : il y travaille, il y va, ou il a lâché son poste le temps d'un repas. En être chargé ne suffit pas : une récolte pourrirait à l'attendre. */
const yEst = (q: Personne, t: Travail): boolean => q.statut === 'solde' && (q.activite.cle === t.cle || (q.poste?.cle === `${t.cle}/${t.genre}` && enPause(q, t)));
const enPause = (q: Personne, t: Vec): boolean => q.activite.cle === undefined && q.alite === undefined && retourDans(q, t) <= PAUSE_COURTE;
/** Un champ a assez de bras dès deux personnes, ou si une seule en vient à bout en une demi-journée. */
const assezDeBras = (t: Travail, n: number): boolean => n >= t.ensemble || n >= 2 || (n === 1 && t.cle[0] === 'p' && t.heures - t.fait <= CHAMP.heuresParJour / 2);
/** Ce que chacun de ses gens sans occupation s'apprête à prendre : ils passent avant le personnage du joueur. */
function promis(m: Monde): Map<string, Personne[]> {
  const r = new Map<string, Personne[]>();
  const bras = m.sim.familles?.village?.bras;
  for (const q of m.sim.personnes) {
    if (q.alite !== undefined) continue;
    if (q.statut === 'solde' && cedeAuChamp(q)) {
      // Il a un ordre, mais laisserait son ouvrage pour un champ qui presse.
      const t = champDAbord(m, q);
      if (t && q.activite.cle !== t.cle) r.set(t.cle, [...(r.get(t.cle) ?? []), q]);
      continue;
    }
    if (q.statut !== 'solde' || (q.activite.genre !== 'oisif' && q.activite.genre !== 'vaquer') || q.ordres.some((o) => o.transmis && o.attend === undefined) || (bras?.etape === 'la' && bras.personne === q.id)) continue;
    let t = champConfieQuiPresse(m, q);
    // Couper dans une zone sans fin : il y trouvera toujours quelque chose.
    for (const c of t ? [] : q.consignes) if ((t = lePlusUtile(m, q, (x) => repondA(x, c))) || c.zone) break;
    if (!t && !q.consignes.some((c) => c.zone)) t = choisirTravail(m, q);
    if (t) r.set(t.cle, [...(r.get(t.cle) ?? []), q]);
  }
  return r;
}
/** Ce que font ou vont faire les gens du joueur, compté une fois pour tout un choix : on le demande pour chaque travail. */
interface SesGens {
  /** Ceux qui s'y sont mis pour de bon (`yEst`). */
  presents(t: Travail): number;
  attendus: ReadonlyMap<string, readonly Personne[]>;
}
function sesGens(m: Monde): SesGens {
  const attendus = promis(m);
  const [la, pause] = [new Map<string, number>(), new Map<string, number>()];
  for (const q of m.sim.personnes) {
    if (q.statut !== 'solde') continue;
    if (q.activite.cle !== undefined) la.set(q.activite.cle, (la.get(q.activite.cle) ?? 0) + 1);
    else if (q.poste) { const t = travailDe(m, q.poste.cle.slice(0, q.poste.cle.lastIndexOf('/'))); if (t && enPause(q, t)) pause.set(q.poste!.cle, (pause.get(q.poste.cle) ?? 0) + 1); }
  }
  return { presents: (t) => (la.get(t.cle) ?? 0) + (pause.size ? pause.get(`${t.cle}/${t.genre}`) ?? 0 : 0), attendus };
}
/** Ce qui ne souffre pas qu'on attende quelqu'un de plus loin que cela (m). */
const PRES_POUR_URGENCE = 40;
/** Le personnage du joueur laisse-t-il ce travail à ses gens ? Oui s'ils en occupent les places ou suffisent au champ ; ceux qui s'apprêtent à le prendre comptent, sauf pour une urgence dont il est bien plus près. */
function auxAutres(p: Personne, t: Travail, { presents, attendus }: SesGens): boolean {
  const la = presents(t);
  const loin = (q: Vec): number => Math.hypot(q.x - t.x, q.y - t.y);
  const presse = t.presse || t.montage || t.couche || t.foyer || t.genre === 'garnir_feu';
  const n = la + (attendus.get(t.cle) ?? []).filter((q) => !presse || loin(q) < loin(p) + PRES_POUR_URGENCE).length;
  return n > 0 && (t.cle[0] === 'p' ? assezDeBras(t, n) : n >= t.ensemble);
}
/** Le champ qui n'attend plus : mûr, étouffé par l'herbe, à préparer quand les vivres manquent ou quand sa saison va passer. */
function saisonPresse(m: Monde, t: Travail, semis: ReadonlySet<string>): boolean {
  if (t.cle[0] !== 'p' && t.cle[0] !== 's') return false;
  if (t.presse || t.genre === 'recolter') return true;
  return t.genre === 'desherber' ? m.sim.parcelles.find((x) => x.id === t.cle.slice(2))!.herbes >= CHAMP.gene : semis.has(t.cle);
}
const AUCUN: ReadonlySet<string> = new Set();
const pressent = memoire<{ semis: ReadonlySet<string>; tous: readonly Travail[] }>();
/** Les champs dont les semis se ferment, et tous ceux qui n'attendent plus : gardés tant que la liste des travaux ne change pas. */
const quiPressent = (m: Monde): { semis: ReadonlySet<string>; tous: readonly Travail[] } => pressent([tousLesTravaux(m)], () => {
  const champs = tousLesTravaux(m).filter((t) => t.cle[0] === 'p' || t.cle[0] === 's');
  const semis = new Set(champs.filter((t) => finDesSemis(m, t)).map((t) => t.cle));
  return { semis, tous: champs.filter((t) => saisonPresse(m, t, semis)) };
});
/** À bêcher ou à semer dans les jours qui viennent, ou plus du tout cette année. */
function finDesSemis(m: Monde, t: Travail): boolean {
  if (t.genre !== 'becher' && t.genre !== 'semer' && t.genre !== 'apporter_graines') return false;
  const c = m.sim.parcelles.find((x) => x.id === t.cle.slice(2));
  return !!c && semable(c, m.jour) && !peutSemer(c.culture, m.jour + CHAMP.finDeSaison, heuresAvantSemis(c));
}
/** Parmi ses travaux de chaque jour, où qu'il soit dans la liste, ou l'avis qu'il a pris au babillard : un champ qui n'attend plus. On ne laisse pas pourrir une moisson pour couper du bois. */
export function champConfieQuiPresse(m: Monde, p: Personne): Travail | null {
  if (!m.sim.parcelles.length || (!p.consignes.length && !m.sim.avis?.length)) return null;
  const { tous } = quiPressent(m);
  if (!tous.length) return null;
  const avis = p.statut === 'solde' ? (m.sim.avis ?? []).filter((a) => a.etat === 'affiche' && a.pris.includes(p.id)).map((a) => consigneDe(m, a)) : [];
  const les = new Set(tous.filter((t) => p.consignes.some((c) => repondA(t, c)) || avis.some((c) => repondA(t, c))).map((t) => t.cle));
  return les.size ? lePlusUtile(m, p, (t) => les.has(t.cle)) : null;
}
/** Le personnage du joueur travaille de lui-même à un champ où un seul des siens peine : lequel. Pour le dire à l'écran. */
export function seulAuChamp(m: Monde, p: Personne): Personne | null {
  const { cle, ordre } = p.activite;
  const t = p.statut === 'joueur' && p.activite.genre === 'travailler' && ordre === undefined && cle?.[0] === 'p' ? travailDe(m, cle) : null;
  const eux = t ? m.sim.personnes.filter((q) => yEst(q, t)) : [];
  return eux.length === 1 ? eux[0]! : null;
}
/** Ce qui n'est pas « le travail qui attend » : son feu, son eau, son plat, et ce que règlent d'autres cases (ranger, fabriquer, soigner ses bêtes chaque jour). */
export const sansAttendre = (p: Personne, t: Travail): boolean =>
  t.fabrique === true || ['garnir_feu', 'puiser', 'ranger', 'soigner'].includes(t.genre) || (t.cle[0] === 'u' && t.pour === p.id);
/** La tâche désignée la plus utile pour cette personne : importance, métier, urgence, distance. Null s'il n'y a rien de faisable. */
export function choisirTravail(m: Monde, p: Personne, permis?: (t: Travail) => boolean): Travail | null {
  if (p.statut === 'libre' || !p.autonome) return null;
  const voulu = (t: Travail): boolean => (!permis || permis(t)) && !(m.sim.meteo && attendLeBeau(m, t)) && (p.statut !== 'joueur' || (!surOrdre(m, t) && (m.sim.travailSeul !== false || sansAttendre(p, t) || confieA(m, t.cle) === p.id) && (t.genre !== 'ranger' || rangeEnPassant(m, p, t))));
  if (p.statut !== 'joueur' || !m.sim.personnes.some((q) => q.statut === 'solde')) return lePlusUtile(m, p, voulu);
  // Rien pour lui, même sans compter les autres : inutile de les faire choisir.
  const envie = lePlusUtile(m, p, voulu);
  if (!envie) return null;
  // Il prend ce qui reste, une fois ses gens servis. Sans rien d'autre, il donne la main au champ où il y a encore une place.
  const eux = sesGens(m);
  const pourLui = (t: Travail): boolean => !auxAutres(p, t, eux);
  if (pourLui(envie)) return envie;
  return lePlusUtile(m, p, (t) => voulu(t) && pourLui(t))
    ?? lePlusUtile(m, p, (t) => t.cle[0] === 'p' && voulu(t) && eux.presents(t) + (eux.attendus.get(t.cle)?.length ?? 0) < t.ensemble);
}
/** Le personnage du joueur travaille de lui-même à ce champ, et ses gens y arrivent : leur laisse-t-il la place ? Oui s'il est de trop, ou s'ils sont deux et qu'il a autre chose à faire. */
export function laisseLeChamp(m: Monde, p: Personne, t: Travail): boolean {
  if (p.statut !== 'joueur' || t.cle[0] !== 'p' || p.consignes.some((c) => repondA(t, c))) return false;
  const la = m.sim.personnes.filter((q) => q.statut === 'solde' && q.activite.cle === t.cle && Math.hypot(q.x - t.x, q.y - t.y) < ARRIVE);
  if (!la.length) return false;
  // De trop, ou il tient le seul outil : il le rend.
  if (la.length >= t.ensemble || la.some((q) => raisonBlocage(m, t, q.id))) return true;
  // Avec un seul des siens, il finit ce qu'il a commencé : parti trop tôt, le semis attendait le lendemain.
  if (m.sim.pas % 30 || la.length < 2) return false;
  const mieux = choisirTravail(m, p);
  return !!mieux && mieux.cle !== t.cle;
}
/** À cette distance du champ (m), on est arrivé : l'ouvrage ne s'arrête pas entre deux personnes. */
const ARRIVE = 12;
/** Un champ dont le personnage du joueur s'occupe de lui-même se cède à celui de ses gens qui n'a rien d'autre à faire, ou qui en est chargé. */
export const champACeder = (m: Monde, p: Personne): Travail | null => {
  const j = m.sim.personnes.find((q) => q.statut === 'joueur');
  if (p.statut !== 'solde' || !j || j.activite.genre !== 'travailler' || j.activite.ordre !== undefined || j.activite.cle?.[0] !== 'p') return null;
  const t = travailDe(m, j.activite.cle);
  if (!t || j.consignes.some((c) => repondA(t, c)) || !(p.consignes.some((c) => repondA(t, c)) || p.autonome)) return null;
  // Un outil que le joueur tient à ce champ sera rendu : ce n'est pas un obstacle.
  return auTravail(m, t.cle, p.id) - 1 < t.ensemble && !(p.vie && interditParLAge(m, p, t)) && !raisonBlocage(m, t, j.id) ? t : null;
};
/** Un champ à arroser : ni les arbres, ni un feu à éteindre. */
export const champAArroser = (t: Travail): boolean => t.genre === 'arroser' && t.cle[0] === 'w' && !arroseDesArbres(t.cle);
/** `confie` : il l'a pris au babillard ; c'est le lui avoir demandé. */
export function lePlusUtile(m: Monde, p: Personne, voulu: (t: Travail) => boolean, confie = false): Travail | null {
  const siens = m.sim.personnes.filter((q) => q.statut !== 'libre').length;
  // Seul, il suit son idée ; à plusieurs, le premier libre court au champ dont la saison des semis se ferme.
  const semis = m.sim.parcelles.length && m.sim.personnes.some((q) => q.statut === 'solde') ? quiPressent(m).semis : AUCUN;
  const feu = foyersDe(m).length > 0;
  const vivres = rationsDesStocks(m, feu) / Math.max(1, siens);
  const faim = vivres < URGENCE_FAIM.jours;
  const court = !m.sim.seulement && vivres < PREVOYANCE.jours;
  const nourrit = (t: Travail): boolean => t.genre === 'recolter' || t.genre === 'cueillir' || t.nourrit === true;
  // Le premier foyer, avant les grands froids : une journée d'ouvrage qui n'attend pas.
  const approche = m.jour % JOURS_ANNEE >= DEBUT_HIVER - 12;
  const notes = tousLesTravaux(m).filter(voulu).map((t): { t: Travail; note: number } => {
    const f = TRAVAUX[t.genre];
    const importance = poidsDe(m, t);
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    // Finir ce qui est commencé plutôt que d'ouvrir dix chantiers.
    return { t, note: (importance * f.utilite * habilete(p, t) * (t.fait > 0 || t.entame ? 1.3 : 1) * (faim && nourrit(t) ? URGENCE_FAIM.poids : court && t.vivres ? PREVOYANCE.poids : 1) * (t.presse || (semis.size > 0 && semis.has(t.cle)) ? URGENCE_CHAMP : t.montage ? URGENCE_MONTAGE : t.couche ? URGENCE_LIT : t.litEnCours ? URGENCE_LIT_EN_COURS : 1) * (t.confort ? OUVRAGES.confort * (court ? OUVRAGES.sansVivres : 1) : 1) * (((t.genre === 'garnir_feu' || t.foyer) && froideur(m) >= FROIDEUR_FEU) || (t.foyer && !feu && approche) ? URGENCE_FEU : 1)) / (1 + d / DISTANCE_REFERENCE) };
  });
  notes.sort((a, b) => b.note - a.note || (a.t.cle < b.t.cle ? -1 : 1));
  // Un enfant n'aide que trois heures par jour, et chacun selon son âge.
  if (p.vie && petitAide(m, p) && !heureDAider(m.heure)) return null;
  // Un tas qui ne se range nulle part : `raisonBlocage` dirait pourquoi, mais seul le joueur a besoin de la phrase. Chacun la recalculait pour chaque tas, 190 000 fois par jour à trente personnes.
  const nullePart = (t: Travail): boolean => t.genre === 'ranger' && !t.transport && t.cle[0] === 'g';
  const peutFaire = (t: Travail): boolean => !nullePart(t) && (confie || prendDeLuiMeme(m, p, t)) && (t.pour === undefined || t.pour === p.id) && auTravail(m, t.cle, p.id) < t.ensemble && peutSienne(m, p, t);
  const mieux = notes.find(({ t }) => peutFaire(t))?.t ?? null;
  // Une demi-heure pour mettre son lit en place : aucun champ n'en souffre, sauf la moisson de qui n'a plus rien à manger.
  const lit = mieux?.presse && !(faim && nourrit(mieux)) ? notes.find(({ t }) => t.couche && peutFaire(t))?.t : undefined;
  // Un filon dure des semaines : il attend l'ouvrage que le joueur a demandé, sans quoi son puits ne se creuserait jamais.
  const commande = mieux?.genre === 'extraire' ? notes.find(({ t }) => avantLeFilon(m, p, t, mieux) && peutFaire(t))?.t : undefined;
  // Un champ assoiffé peut perdre de sa récolte, un arbre seulement du temps : le champ d'abord, si loin qu'il soit.
  const champ = mieux?.cle === ARROSER_LES_ARBRES ? notes.find(({ t }) => champAArroser(t) && peutFaire(t))?.t : undefined;
  return outiller(m, p, lit ?? commande ?? champ ?? mieux);
}
/**
 * Transformer une ressource ne se fait que si on le lui a confié, ou s'il produit tout seul : ce qui garnit un entrepôt, et les planches d'un
 * chantier. Celles-ci, le personnage du joueur les scie quand même : le chantier est le sien. Couper un arbre non plus : « couper des arbres, ça, je
 * ne veux pas » (décision du créateur), même quand c'est un autre qui l'a choisi dans sa zone. Fumer et sécher non plus, sauf si le joueur l'a commandé.
 */
const prendDeLuiMeme = (m: Monde, p: Personne, t: Travail): boolean => (!estEntretien(t) || sEnCharge(m, p, t, (q) => q.consignes.some((c) => repondA(t, c)))) && (
  !(t.fabrique || ((t.cle === 'q:1' || t.genre === 'abattre' || (t.genre === 'conserver' && !ordreDuMoment(m, t.cle.slice(2)))) && p.statut !== 'joueur')) || (p.autonome && veutFabriquer(m.sim, p)) || p.consignes.some((c) => repondA(t, c)));
const poidsDe = (m: Monde, t: Travail): number => POIDS_IMPORTANCE[m.sim.importances[t.genre] ?? 2] * POIDS_IMPORTANCE[t.priorite];
/**
 * L'ouvrage demandé qui passe avant un filon que l'on exploite de soi-même : tout ce qui se fait à la pioche (puits, galerie, rocher), et, pour le
 * personnage du joueur, tout ce qu'on a désigné. Le joueur garde le dernier mot : une priorité ou une importance plus basse le laisse derrière.
 */
export const avantLeFilon = (m: Monde, p: Personne, t: Travail, filon: Travail): boolean =>
  t.genre !== 'extraire' && (t.cle[0] === 't' || t.cle[0] === 'c' || t.cle[0] === 'k') && (p.statut === 'joueur' || OUTIL_DU_GESTE[t.genre]?.outil === 'pioche') && poidsDe(m, t) >= poidsDe(m, filon);

/** Ajoute des heures d'ouvrage. `soin` : la qualité qu'y met la personne. Rend vrai quand le travail est fini, ou ne peut plus avancer. */
export function ouvrer(m: Monde, t: Travail, heures: number, soin = 1): boolean {
  if (t.cle[0] === 'c') return ouvrerChantier(m, t.cle.slice(2), heures, soin);
  if (t.cle[0] === 'x') return avancerFournee(m, t.cle.slice(2), heures);
  if (t.cle[0] === 'u') return mijoter(m, t.cle.slice(2), heures);
  if (t.cle[0] === 'q') return scier(m, t, heures);
  if (t.cle[0] === 'h') return fabriquer(m, t, heures);
  if (t.cle[0] === 'e') return ouvrerTerre(m, t.cle.slice(2), heures);
  if (t.cle[0] === 'k') return taillerPierre(m, heures);
  if (t.cle[0] === 'y') return forgerLegende(m, heures);
  if (t.cle[0] === 'n') return entretenirOutil(m, t, heures);
  if (t.cle[0] === 'j') return forgerOutil(m, t, heures);
  if (t.cle[0] === 'i') return apprendre(m, t, heures);
  if (t.cle[0] === 'R') return replanter(m, t, heures);
  if (t.cle[0] === 'd') return ouvrerDuLot(m, t, heures, soin);
  if (t.cle[0] === 'o') {
    const taille = t.fait + heures;
    m.sim.outillage = { ...m.sim.outillage, taille };
    if (taille < t.heures) return false;
    const s = sourceDe(m, 'bois', t, OUTILS.recette.bois);
    if (!s) return true;
    m.sim.outillage = { ...m.sim.outillage, taille: 0, fortune: m.sim.outillage.fortune + 1 };
    prendre(m, s, 'bois', OUTILS.recette.bois);
    noter(m, 'utilise', 'bois', OUTILS.recette.bois);
    noter(m, 'fabrique', 'outils', 1);
    poserASol(m, 'outils', 1, t.x, t.y);
    return true;
  }
  const fait = t.fait + heures;
  const fini = fait >= t.heures - RIEN;
  const id = t.cle.slice(2);
  if (t.cle[0] === 't') {
    const tache = m.sim.taches.find((x) => x.id === id)!;
    if (deNature(tache)) return ouvrerNature(m, tache, heures);
    remplacer(m.sim.taches, { ...tache, fait: Math.min(fait, t.heures) });
    if (t.genre === 'glaner') ramasser(m, tache, Math.min(fait, t.heures));
    if (t.genre === 'abattre' && !fini) {
      const n = donnerSonBois(m.sim, tache, fait, tache.exterieurId !== undefined && croissanceDe(m.etat, tache.exterieurId) ? instantDe(m.etat) : undefined);
      if (n) recolter(m, 'bois', n, t.x, t.y);
    }
    if (fini) acheverTache(m, tache);
  } else if (t.cle[0] === 'p') {
    const p = m.sim.parcelles.find((x) => x.id === id)!;
    if (t.genre === 'recolter') moissonner(m, p, (Math.min(fait, t.heures) - p.fait) / t.heures);
    if (fini) acheverParcelle(m, p, t.genre as 'becher');
    else remplacer(m.sim.parcelles, { ...p, fait });
  } else if (t.genre === 'vendanger' || t.genre === 'tailler_vigne') {
    const q = avancerRang(m, t, heures, fini);
    if (q > 0) recolter(m, 'raisin', q, t.x, t.y);
  } else {
    const f = m.sim.fruitiers.find((x) => x.id === id)!;
    remplacer(m.sim.fruitiers, fini ? { ...f, fait: 0, cueilli: m.climat.annee } : { ...f, fait });
    if (fini) recolter(m, 'fruits', paniersDe(m, m.etat.exterieurs.find((e) => e.id === id)!), t.x, t.y);
  }
  return fini;
}
function recolter(m: Monde, r: IdRessource, q: number, x: number, y: number): void {
  noter(m, 'recolte', r, q);
  poserASol(m, r, q, x, y);
}

/** Ce qu'on ramasse se pose à terre pièce par pièce : interrompu, on garde ce qui est fait. */
function ramasser(m: Monde, t: Tache, fait: number): void {
  // Les deux bûches d'un outil qu'il se taille (`deuxBuches`) se posent ensemble, à la fin : une à une, un autre les rangerait chez le joueur.
  const ensemble = !!m.sim.terres && t.pour !== undefined && t.pour !== ID_JOUEUR && t.priorite === 3 && quantite(t.produit, 'bois') > 0;
  const pieces = (q: number, h: number): number => (h >= t.heures - RIEN ? q : ensemble ? 0 : Math.floor((q * h) / t.heures + 1e-9));
  for (const [r, q] of entrees(t.produit)) {
    const n = pieces(q, fait) - pieces(q, t.fait);
    if (n <= 0) continue;
    recolter(m, r, n, t.x, t.y);
    const autres = m.sim.ramasses ?? [];
    const la = autres.find((e) => e.ressource === r && memeEndroit(e, t, idDuPied(t)));
    const frais = la && m.sim.pas - la.depuis < REGARNIR.jours[r as IdGlanage] * MINUTES_JOUR ? la.pris : 0;
    m.sim.ramasses = [...autres.filter((e) => e !== la), { id: la?.id ?? nouvelId(m, 'endroit'), ressource: r, ...(t.sauvageId !== undefined && { sauvageId: t.sauvageId }), ...(t.exterieurId !== undefined && { exterieurId: t.exterieurId }), x: t.x, y: t.y, pris: frais + n, depuis: m.sim.pas }];
  }
}
function acheverTache(m: Monde, t: Tache): void {
  if (t.genre === 'deplacer_rocher' && fauteDestination(m.etat, t.vers!, t.rayon, t.sauvageId)) return; // le joueur verra pourquoi
  retirer(m.sim.taches, t.id);
  if (t.genre === 'glaner') return t.pour !== undefined && quantite(t.produit, 'bois') > 0 ? entamerSonOutil(m, t.pour) : undefined;
  if (t.genre === 'prospecter') return acheverSonde(m, t.id, t.vers ?? t);
  const age = t.exterieurId === undefined ? null : croissanceDe(vue(m), t.exterieurId);
  const deja = t.genre === 'abattre' ? quantite(t.produit, 'bois') - boisAVenir(m.sim, t) : 0;
  for (const [r, q] of entrees(t.produit)) if (r !== 'bois' || q > deja) recolter(m, r, r === 'bois' ? q - deja : q, t.x, t.y);
  if (t.genre === 'abattre') oublierLArbre(m.sim, t);
  // La souche partie, on sait encore qu'un arbre attend d'être remis là.
  const ancienne = t.genre === 'arracher_souche' ? m.sim.marques.find((x) => x.id === t.marqueId) : undefined;
  const arbre = t.genre === 'abattre' ? (t.exterieurId === undefined ? sauvageDe(m.etat, t.sauvageId!)?.type : m.etat.exterieurs.find((e) => e.id === t.exterieurId)?.type) : ancienne?.arbre ?? (ancienne && ARBRE_INCONNU);
  if (ancienne) m.sim.marques = m.sim.marques.filter((x) => x !== ancienne);
  // Le pied d'un arbre trop jeune vient avec lui : pas de souche, donc pas de bûche en plus.
  const souche = t.genre === 'abattre' && (age?.fiche.souche ?? true);
  ajouterA(m.sim.marques, { id: nouvelId(m, 'marque'), genre: souche ? 'souche' : 'terre_nue', x: t.x, y: t.y, rayon: t.genre === 'abattre' ? Math.max(0.2, t.rayon) : t.rayon, depuis: m.sim.pas, ...(arbre !== undefined && { arbre }), ...(ancienne?.replante && { replante: true as const }) });
  if (t.genre === 'arracher_souche') return;
  if (t.exterieurId !== undefined) {
    m.etat = { ...m.etat, exterieurs: m.etat.exterieurs.filter((e) => e.id !== t.exterieurId) };
    m.sim.enleves = [...m.sim.enleves, t.exterieurId];
    return;
  }
  const carte = m.etat.carte!;
  const change: SauvageChange = { id: t.sauvageId!, ...(t.vers && { x: t.vers.x, y: t.vers.y }), parTravail: true };
  m.etat = { ...m.etat, carte: { ...carte, sauvages: [...carte.sauvages.filter((s) => s.id !== t.sauvageId), change] } };
}

/** Les endroits où l'on avait ramassé se sont regarnis. */
export function regarnir(m: Monde): void {
  const reste = m.sim.ramasses?.filter((e) => m.sim.pas - e.depuis < REGARNIR.jours[e.ressource as IdGlanage] * MINUTES_JOUR);
  if (reste && reste.length !== m.sim.ramasses!.length) m.sim.ramasses = reste;
}
/** L'herbe recouvre la terre nue. Une souche reste jusqu'à ce qu'on l'arrache. */
export function repousser(m: Monde): void {
  const onReplante = m.sim.personnes.some((p) => p.consignes.some((c) => c.travaux.includes('replanter')));
  const reste = m.sim.marques.filter((x) => x.genre === 'souche' || (onReplante && estCoupe(x)) || m.sim.pas - x.depuis < REPOUSSE.terre_nue * MINUTES_JOUR);
  if (reste.length !== m.sim.marques.length) m.sim.marques = reste;
}
export const nomCulture = (id: keyof typeof CULTURES): string => CULTURES[id].nom;

/** Ce ramassage n'est-il plus de saison ? */
export function horsSaison(m: Pick<Monde, 'sim' | 'climat'>, tacheId: string): boolean {
  const t = m.sim.taches.find((x) => x.id === tacheId);
  return t?.genre === 'glaner' && (GLANAGE[Object.keys(t.produit)[0] as IdGlanage]?.saisons as readonly string[] | undefined)?.includes(m.climat.saison) === false;
}
/** La saison est passée : il n'y a plus rien à ramasser là, on n'y pense plus. */
export function oublierHorsSaison(m: Monde): void {
  const reste = m.sim.taches.filter((t) => !horsSaison(m, t.id));
  if (reste.length !== m.sim.taches.length) m.sim.taches = reste;
}
