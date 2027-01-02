import type { Gibier } from '../../carte/gibier';
import { lignesGelee } from './ciel';
import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import type { EspeceElevage } from '../../simulation';
import type { Saison } from '../../carte/contrat';
import type { IdRessource } from '../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../economie';
import { battantDe, estAMoi, estHalle } from '../../modele';
import type { Cible } from '../contrat';
import {
  type ActionRecolte, type CibleRecolte, type CibleSol, ordreDArroser, type Champ, type Demande, type VueChantier, type VueStock, type Gens, type IdCulture, type IdOutil, type IdQualite, ABRIS, collets, BABILLARD, BOUQUETS, ID_JOUEUR, MARCHAND, actionsSur, alertes, alternatives, allerA, arreterJoueur, annulerOrdres, annulerTache, annulerTerrassement, babillard, besoinsActifs, caravane, ceQuOnDoit, cuisineDuJour, culturesActives, lireSel, lireVitres, direLeVin, lireRang, reserveDe, engager, lireCommerce, payer, champs, changerCulture, chantierDe,
  estCouverte, devisChantier, donnerCeQuiManque, etapeMaison, faitOuvrage, feux, gens, inventaire, jaugeDeSoif, joursDeNourriture, ordonner, ouvrageDuJoueur, peutDeplacerMaison, prioriser, stockDeLObjet, stocks, supprimerChamp, trousse, verbeOuvrage, voyageDuJoueur,
  ageAffiche, lireMal, lirePierre, peutPlaire, PIERRE, lireEstime, reglerAutonomie } from './lectures';
import { MA_FAMILLE_BRANCHEE } from './ajouts';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { PlanMaison } from '../../modele/plan';
import type { EtapeDeMaison } from '../../simulation/lecture';
import { PIECES_CARAVANE, direReste, maisonEnPieces } from './caravane';
import { problemeSol } from './plancher';
import { utiliteDe } from './utilite';
import { EMPRISE } from '../../simulation/donnees/caravane';
import { direNature } from './nature';
import { type JaugeFiche, cran, lireFatigue } from './fatigue';
import { direVoyage, oublierOrdre } from './file';
import { vaEngager } from './royaume/donnees-gens';
import type { SujetGens } from './royaume/outils';
import { ficheBete, ficheCharrette, ligneCaravane, ligneConduire } from './betes';
import { ficheSac } from './sac';
import { ficheScier, ligneScier } from './scier';
import { CHEVALET } from '../../simulation/donnees/chantiers';
import { ABATTAGE } from '../../simulation/donnees/travaux';
import { UN_SEAU, direArbre } from './arbres';
import { ficheTas, superposer } from './tas';
import { type LieuFiche, avecSonNom } from './lieux';
import { lieuTouche, enAmelioration, lignesAmelioration, lignesCases, lignesQuantites } from './entrepots';
import { lieuDuStockId } from '../../simulation';
import { creuxSous } from './creux';
import { ficheRoche } from './mine';
import { direPerte, moissonDe } from './moissons';
import { ficheGibier, lignesChien } from './chasse';
import { closAupres, ficheBasseCour, ficheEnclos, ficheGarder, fichePre, ficheRatelier, ficheRuche, infosEtable, lignePre, lignesClos, lignesFumier } from './elevage';
import { direCout, fautDemander } from './demander';
import { type Materiau, abregerPhrase, direAttente, infosMateriaux, materiauxDe } from './materiaux';
import { avecTresor } from './tresor-fiche';
import { ficheLanterne } from './lanterne-fiche';
import { lignesReparation, lignesToit } from './entretien';
import { ficheConfier, lignesConfier } from './confier';
import { ficheAQui, ligneAQui, ligneSonLit } from './lits';
import { ficheCarriere, ficheLecons, ficheMetiers, ficheOutil, ficheTrousse, ligneMetier, lignesLecon, lignesMetiersPanneau } from './outillage';
import { auFeminin, deLa, direRepas, ficheCruche, ficheCuisinier, fichePlat, ficheSemer, ficheSoif, infosEauCaravane, ligneBoire, ligneRanger, ligneManteau, lignesHabit, ligneSoif, nomCulture, lignesAuPuits, lignesCuisine, lignesEau, lignesFournee, lignesPuitsCaravane, lignesReserveDeau } from './vivres';

/**
 * Les petites cartes d'Agir : ce qu'on dit d'une chose touchée, et ce que le personnage peut en faire. Tout vient de la simulation ; chaque
 * bouton porte l'ordre à lui donner, et rien n'est changé ici. Sans DOM.
 */

/** `dessous` : ce qu'il y a sous le tas, un champ par exemple. */
export type CibleAgir = CibleRecolte | CibleSol | { tasId: string; dessous?: CibleAgir } | { meubleId: string } | { maisonId: string } | { parcelleId: string } | { personneId: string } | { caravane: true } | { gibierId: string } | { battantId: string } | { semer: string | null } | { lit: string } | { cuisine: 'plat' | 'qui' } | { trousse: string } | { soif: string } | { carriere: string } | { confier: string } | { lecons: string } | { metier: string | null; tous?: true } | { outil: IdOutil } | { scier: string | null } | { beteId: string } | { charretteId: string } | { sacId: string } | { roche: Vec } | { enclosId: string; /** Combien garder de cette sorte. */ garder?: EspeceElevage } | { preId: string } | { chose: Extract<Cible, { genre: 'exterieur' | 'trace' | 'maison' }> };
/** Où le doigt s'est posé, et si le toit de la maison touchée est ouvert. */
export interface Touche {
  ici?: Vec;
  ouvert?: boolean;
}
type Rendu = { ok: true; etat: EtatJeu; avis?: string } | { ok: false; raison: string };

export interface LigneFiche {
  id: string;
  /** « Ramasser des branches ». */
  nom: string;
  /** Le mot du bouton : « Ramasser », ou « Arrêter ». */
  bouton: string;
  /** Ce que cela donne, ce qui l'empêche, ou où il en est. */
  detail: string;
  /** L'essentiel en deux mots : « Pleine », « Dans 3 j », « 40 % ». */
  court?: string;
  /** La deuxième ligne du petit menu, quand elle a mieux à dire que `detail` : ce que cela donne, combien de temps (`deuxLignes.ts`). */
  sous?: string;
  donne?: IdRessource;
  /** `etat` : cela se lit, et ne se commande pas. */
  sorte: 'proposee' | 'refusee' | 'demandee' | 'etat';
  /** 0..1, une fois demandée. */
  avancement?: number;
  /** Ce que fait le bouton. */
  ordre?(etat: EtatJeu): Rendu;
  /** « Demander Oui » : posée sous la ligne avant l'ordre ; `fait` : ce que l'on dit ensuite. */
  question?: { titre: string; texte: string; fait?: string };
  /** Ce qu'on répond quand c'est fait ; sinon « c'est noté ». */
  dit?(etat: EtatJeu): string;
  /** La demande derrière l'ordre : on peut l'adresser à quelqu'un d'autre que son personnage. */
  demande?: Demande;
  /** Un geste de l'interface, sans ordre à personne. `montrer` : lui montrer un travail sur la carte. */
  geste?: 'toit' | 'montrer' | 'maison' | 'lit' | 'sol' | 'autre' | 'barrer' | 'battant' | 'abandonner' | 'semer' | 'pointer' | 'terre' | 'roche' | 'rencontre' | 'pancarte';
  /** Mène ailleurs : une petite flèche au bout. */
  suite?: true;
  /** La raison d'un refus en quelques mots, sur une ligne : « Il faut un four à pain ». `detail` garde la phrase entière. */
  refus?: string;
  /** Un mot à retenir, en pastille à côté du nom : « Conseillé ». */
  pastille?: string;
  /** Une culture à semer : sa vignette, et les saisons où elle se sème. */
  culture?: IdCulture;
  saisons?: readonly Saison[];
  /** Une image à elle, à la place de l'icône. */
  dessin?: { genre: 'peche'; quoi: 'collet' | 'ligne' | 'poisson' | 'lapin' | 'lievre' } | { genre: 'outil'; outil: IdOutil; qualite: IdQualite; usure: number } | { genre: 'gibier'; quoi: Gibier };
  /** Un mot sous le nom. */
  petit?: string;
  /** Le choix en place, en valeur ; ou possible, mais pour plus tard. */
  choisie?: true;
  pale?: true;
  /** Grisé pour de bon : il ne répond pas au doigt. */
  muet?: true;
  /** On parle d'une femme : les mots courts aussi s'accordent. */
  feminin?: true;
  /** Ouvre un autre petit menu. */
  vers?: CibleAgir;
  /** Un titre au milieu du menu : ce qui suit parle d'une autre chose. Avec où elle en est, si elle avance. */
  section?: true | NonNullable<Fiche['avance']>;
  /** Ouvre la page Royaume. */
  page?: { onglet: 'Gens' | 'Commerce' | 'Réserves' | 'Ma famille' | 'Chasse'; sujet?: SujetGens };
}
export interface InfoFiche {
  texte: string;
  ressource?: IdRessource;
  /** « Il en manque 8 ». */
  etat?: string;
  /** Vert, orange, rouge. */
  ton?: 'bon' | 'attente' | 'manque';
}
export interface Fiche {
  titre: string;
  /** Une barre sous le titre : l'étape d'un chantier, la pousse d'un champ, ce que garde une réserve. */
  avance?: { texte: string; part: number };
  jauges?: JaugeFiche[];
  infos?: InfoFiche[];
  lignes: LigneFiche[];
  note?: string;
  /** Sous le titre du petit menu, sur autant de lignes qu'il faut : l'essentiel, quand les infos sont trop longues pour y tenir. Le reste se lit dans « Détails ». */
  resume?: string;
  /** Un chantier : ses matériaux, et ce qui le retient, en court. Sous le titre du petit menu ; « Détails » a les mêmes en toutes lettres. */
  materiaux?: { liste: Materiau[]; attente: string };
  /** Un lieu que l'on nomme, et s'il a sa pancarte (`lieux.ts`). */
  lieu?: LieuFiche;
  /** Juste sous le titre du petit menu, avant tout le reste : « Halle », « Les Huet y vivent », où est ce puits. */
  dessus?: readonly string[];
  /** Sous le titre du petit menu, une chose par ligne : son métier et son âge, ce qu'il fait. */
  dits?: string[];
  /** Une phrase sous le titre du petit menu, sur trois lignes au plus : ce que donnera un champ, les portes et les fenêtres qui restent à poser. */
  dit?: string;
  /** Une liste où l'on choisit une chose : tout se montre, sans « Le reste » ; ce qui est plus difficile vient sous un trait. */
  choix?: true;
  /** On y choisit plus qu'on n'y ordonne : le temps arrêté n'y est pas rappelé. */
  sansPause?: true;
  /** Où mène « Détails » : une page du Royaume plutôt que la fiche du bas ; null : rien de plus à lire. */
  details?: NonNullable<LigneFiche['page']> | null;
}

export const PAUSE = 'Le temps est en pause : relance-le pour que le travail avance.';
const MINI = 1e-6;
const duree = (h: number): string => (h < 0.75 ? 'moins d’une heure' : `${Math.max(1, Math.round(h))} h de travail`);
/** « 12 h », « moins d’une heure ». */
const dureeCourte = (h: number): string => duree(h).replace(' de travail', '');
/** Abattre se compte en journées : « environ une journée et demie ». */
export function enJournees(h: number): string {
  const n = Math.max(1, Math.round((h / ABATTAGE.heuresParJour) * 2));
  const j = Math.floor(n / 2);
  return n === 1 ? 'environ une demi-journée' : `environ ${j === 1 ? 'une journée' : `${['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six'][j] ?? j} journées`}${n % 2 ? ' et demie' : ''}`;
}
const pourcent = (x: number): string => `${Math.floor(x * 100 + MINI)} %`;
const lui = (etat: EtatJeu) => gens(etat).find((g) => g.id === ID_JOUEUR);
const demander = (d: Demande) => (etat: EtatJeu): Rendu => ordonner(etat, ID_JOUEUR, d);
const arreter = (etat: EtatJeu): Rendu => annulerOrdres(etat, ID_JOUEUR);
/** Suit-il déjà cet ordre ? */
const suit = (etat: EtatJeu, cle: string): boolean => !!lui(etat)?.ordres.some((o) => o.cle === cle);

/** Une chose à demander : on l'essaie sur une copie, pour griser le bouton avec la vraie raison. */
export function proposer(etat: EtatJeu, l: Pick<LigneFiche, 'id' | 'nom' | 'bouton' | 'detail'>, d: Demande, cle?: string): LigneFiche {
  if (cle && suit(etat, cle)) {
    const g = lui(etat)!;
    return { ...l, bouton: 'Arrêter', sorte: 'demandee', demande: d, detail: g.pose === 'travaille' ? 'Il y travaille.' : `${g.phrase}.`, ordre: arreter };
  }
  const r = ordonner(etat, ID_JOUEUR, d);
  return r.ok ? { ...l, sorte: 'proposee', demande: d, ordre: demander(d) } : { ...l, sorte: 'refusee', demande: d, detail: r.raison };
}

// ───────────────────────────── Arbre, rocher, buisson, souche ─────────────────────────────

function ligneRecolte(etat: EtatJeu, a: ActionRecolte): LigneFiche {
  const [mot] = a.nom.split(' ') as [string];
  const donne = a.donne[0]?.[0] ?? ('ressource' in a.demande ? a.demande.ressource : undefined);
  const commun = { id: a.id, nom: a.nom, demande: (a.tacheId === undefined ? a.demande : { genre: 'tache', tacheId: a.tacheId }) as Demande, ...(donne && { donne }) };
  if (a.tacheId === undefined) {
    // Une pousse coupée ne donne rien : on le dit avant.
    const gain = a.donne.map(([r, q]) => quantiteEnClair(r, q)).join(', ') || (a.id === 'couper' ? 'aucune bûche' : '');
    const long = a.id === 'couper' ? enJournees(a.heures) : duree(a.heures);
    return a.possible
      ? { ...commun, bouton: mot, sorte: 'proposee', detail: gain ? `Donne ${gain} · ${long}` : long.replace(/^m/, 'M'), sous: [gain, dureeCourte(a.heures)].filter(Boolean).join(', ').replace(/^m/, 'M'), ordre: demander(a.demande) }
      : { ...commun, bouton: mot, sorte: 'refusee', detail: a.raison ?? '' };
  }
  const { tacheId } = a;
  const fait = a.avancement ?? 0;
  const enCours = ouvrageDuJoueur(etat)?.tacheId === tacheId;
  const dit = `${pourcent(fait)} fait`;
  const detail = !a.possible && a.raison ? a.raison : enCours && lui(etat)?.pose === 'travaille' ? dit : enCours ? (fait ? `En route, ${dit}` : 'Il y va') : fait ? `${dit}, il y reviendra` : 'À faire ensuite';
  return { ...commun, bouton: 'Arrêter', sorte: 'demandee', detail, avancement: fait, ordre: (e) => annulerTache(e, tacheId) };
}
/** Le collet posé à cet endroit. */
const PRES_DU_COLLET = 1.2;
export const colletSous = (etat: EtatJeu, p: Vec) => collets(etat).find((c) => Math.hypot(c.x - p.x, c.y - p.y) < PRES_DU_COLLET);
/** Pêcher et poser un collet ont leur image, et disent leur bon moment plutôt qu'un gain que l'on ne connaît pas. */
function lignesRecolte(etat: EtatJeu, actions: readonly ActionRecolte[], prise?: 'lapin' | 'lievre'): LigneFiche[] {
  let n = 0;
  return actions.map((a): LigneFiche => {
    const l = ligneRecolte(etat, a);
    // Pas un ordre : le pinceau du terrain se rouvre sur ce geste.
    if (a.pinceau) return { id: `pinceau-${a.pinceau}`, nom: a.nom, bouton: 'Peindre', detail: 'Peins la suite sur ta terre.', sorte: 'proposee', geste: 'terre' };
    if (a.id === 'pecher') return { ...l, dessin: { genre: 'peche', quoi: 'ligne' }, petit: 'mieux à l’aube', ...(l.sorte === 'proposee' && { sous: `Mieux à l’aube, ${Math.round(a.heures)} h` }) };
    if (a.id !== 'collet') return l;
    return { ...l, id: n++ ? `collet-${n}` : 'collet', dessin: { genre: 'peche', quoi: prise ?? 'collet' }, ...(l.sorte === 'proposee' && prise && /^Relever/.test(a.nom) && { sous: `${prise === 'lapin' ? 'Un lapin' : 'Un lièvre'}, ${dureeCourte(a.heures)}` }) };
  });
}
/** Comment nommer un coin de terre, d'après ce qu'on y trouve. */
const nomSol = (ids: readonly ActionRecolte['id'][]): string => (ids.includes('argile') || ids.includes('pecher') ? 'Bord de l’eau' : ids.includes('racines') ? 'Sous-bois' : ids.includes('osier') ? 'Marais' : 'Herbe');
function ficheRecolte(etat: EtatJeu, cible: CibleRecolte | CibleSol): Fiche | null {
  const actions = actionsSur(etat, cible);
  const clos = 'point' in cible ? lignesClos(etat, cible.point) : [];
  if (!actions.length && !clos.length) return null;
  if ('point' in cible) {
    const { point } = cible;
    const pose = colletSous(etat, point);
    const creux = creuxSous(etat, point);
    const effacer: LigneFiche[] = creux?.projetId === undefined ? [] : [{ id: 'effacer', nom: 'Effacer ce tracé', bouton: 'Effacer', detail: 'Ce qui est creusé le reste.', sorte: 'proposee', ordre: (e) => annulerTerrassement(e, creux.projetId!) }];
    return { titre: pose ? 'Collet' : creux ? creux.nom : nomSol(actions.map((a) => a.id)), lignes: [...clos, ...(actions.some((a) => a.id === 'argile' || a.id === 'pecher') ? ligneBoire(etat, ID_JOUEUR, 'Boire') : []), ...lignesRecolte(etat, actions, pose?.prise), ...effacer, ...(actions.some((a) => a.id === 'faucher') && !pose && !creux && estAMoi(etat, point.x, point.y) ? lignePre(etat, 'pinceau-pre') : []), ...ligneConduire(etat, point), { id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', ordre: (e) => allerA(e, point) }] };
  }
  const titre = 'marqueId' in cible ? 'Souche' : 'sauvageId' in cible ? (direNature(etat, { genre: 'sauvage', sauvageId: cible.sauvageId })?.titre ?? '') : nomExterieur(etat, cible.exterieurId);
  const dits = 'exterieurId' in cible ? direArbre(etat, cible.exterieurId) : undefined;
  // Assoiffé, l'arroser passe devant le couper ; sinon, la ligne dit pourquoi, à la fin.
  const eau = 'exterieurId' in cible ? ordreDArroser(etat, cible.exterieurId) : null;
  const arroser = eau && 'exterieurId' in cible ? [{ ...proposer(etat, { id: 'arroser', nom: 'Arroser', bouton: 'Arroser', detail: `${UN_SEAU}.` }, { genre: 'arroser_arbre', exterieurId: cible.exterieurId }, eau.cle) }] : [];
  const siennes = [...arroser.map((l): LigneFiche => (l.sorte === 'proposee' ? { ...l, sous: UN_SEAU } : l)), ...lignesRecolte(etat, actions)];
  return { titre, ...(dits && { dits, infos: dits.map((texte) => ({ texte })) }), lignes: eau?.soif === false ? [...siennes.slice(arroser.length), ...siennes.slice(0, arroser.length)] : siennes };
}

const nomExterieur = (etat: EtatJeu, id: string): string => ficheExterieur(etat.exterieurs.find((x) => x.id === id)?.type ?? '')?.nom ?? 'Objet';
const nomMeuble = (etat: EtatJeu, id: string): string => MEUBLES[etat.meubles.find((x) => x.id === id)?.type ?? '']?.nom ?? 'Meuble';

// ───────────────────────────── Un chantier ─────────────────────────────

/** La caravane : ce qu'elle porte encore, et de quoi s'en servir. */
/** Triche allumée : tout ce qui manque à ce chantier, d'un toucher. */
function lignesDon(etat: EtatJeu, c: VueChantier): LigneFiche[] {
  if (!etat.simulation?.triche?.allumee || !devisChantier(etat, c.id)?.materiaux.some((l) => l.manque > MINI)) return [];
  return [{ id: 'donner', nom: 'Donner ce qui manque', bouton: 'Donner', detail: 'Triche : les matériaux arrivent dans tes réserves, ou à tes pieds.', sorte: 'proposee', ordre: (e) => donnerCeQuiManque(e, c.id) }];
}
function ficheCaravane(etat: EtatJeu): Fiche | null {
  const c = caravane(etat);
  if (!c) return null;
  const la = PIECES_CARAVANE.filter((p) => c.reste[p.id] > 0.05);
  const lignes: LigneFiche[] = [
    ...(maisonEnPieces(etat) ? [{ id: 'maison', nom: 'Monter ma maison', bouton: 'Monter', detail: 'Touche ensuite l’endroit où tu la veux.', sorte: 'proposee' as const, geste: 'maison' as const }] : []),
    ...(c.reste.lits >= 1 ? [{ id: 'lit', nom: 'Prendre le lit', bouton: 'Prendre', detail: 'Il est tout monté : pose-le où tu veux.', sorte: 'proposee' as const, geste: 'lit' as const }] : []),
    ...lignesReserveDeau(etat, 'caravane'), ...lignesPuitsCaravane(etat),
    ...ligneCaravane(etat),
    { id: 'ici', nom: 'Aller à côté', bouton: 'Y aller', detail: 'Tes vivres et tes graines y restent au sec.', sorte: 'proposee', ordre: (e) => allerA(e, { x: c.x + EMPRISE.decharge.x, y: c.y + EMPRISE.decharge.y }) },
  ];
  return { titre: 'Ma caravane', infos: [...(la.length ? la.map((p) => ({ texte: p.nom, etat: `${direReste(p, c.reste[p.id])} sur ${direReste(p, c.plein[p.id])}` })) : [{ texte: 'Toute la maison en est sortie. Elle garde encore tes vivres au sec.' }]), ...infosEauCaravane(etat)], lignes };
}

const TOIT = (ouvert = false): LigneFiche => (ouvert ? { id: 'toit', nom: 'Refermer le toit', bouton: 'Fermer', detail: 'On ne voit plus dedans.', sorte: 'proposee', geste: 'toit' } : { id: 'toit', nom: 'Voir dedans', bouton: 'Ouvrir', detail: 'Ouvre son toit.', sorte: 'proposee', geste: 'toit' });
/** Les matériaux d'un chantier et ce qui le retient, pour le petit menu et pour « Détails ». `arret` : une raison qui passe avant. */
export function suiviMateriaux(etat: EtatJeu, c: VueChantier, arret?: string): Pick<Fiche, 'infos' | 'materiaux' | 'note'> {
  const liste = materiauxDe(etat, c);
  const attente = arret ? { phrase: arret, court: abregerPhrase(arret), autre: true } : direAttente(etat, c, liste);
  // Ce qui manque se lit dans les cases ; le petit menu ne garde qu'une autre raison.
  return { infos: infosMateriaux(liste), materiaux: { liste, attente: (attente?.autre && attente.court) || '' }, ...(attente && { note: attente.phrase }) };
}
/** « 1 porte et 2 fenêtres à poser » : ce qui reste, d'après l'étape de la maison ; vide si tout est posé. Un passage sans battant n'a rien à poser. */
export function direAPoser(maison: Pick<PlanMaison, 'ouvertures'>, etape: Pick<EtapeDeMaison, 'dessin' | 'rallonge'>): string {
  // Agrandie : ce qui était déjà là, du même modèle, reste en place.
  const la = new Set((etape.rallonge?.debout.ouvertures ?? []).map((o) => `${o.id}/${o.style ?? ''}`));
  const compter = (type: 'porte' | 'fenetre', fait: number, nom: string): string[] => {
    const voulues = maison.ouvertures.filter((o) => o.type === type && !o.libre && !la.has(`${o.id}/${o.style ?? ''}`)).length;
    const n = voulues - Math.floor(voulues * fait + MINI);
    return n > 0 ? [`${n} ${nom}${n > 1 ? 's' : ''}`] : [];
  };
  const reste = [...compter('porte', etape.dessin.portes, 'porte'), ...compter('fenetre', etape.dessin.fenetres, 'fenêtre')];
  return reste.length ? `${reste.join(' et ')} à\u00a0poser` : '';
}
/** `ici` : l'endroit touché, où l'on peut toujours l'envoyer. */
function ficheChantier(etat: EtatJeu, c: VueChantier, nom: string, { ici, ouvert }: Touche): Fiche {
  const etape = c.genre === 'maison' ? etapeMaison(etat, c.id) : null;
  const maison = c.genre === 'maison' ? etat.maisons.find((m) => m.id === c.id) : undefined;
  const aPoser = maison && etape ? direAPoser(maison, etape) : '';
  const sol = maison ? problemeSol(etat, maison) : null;
  const autres = maison ? alternatives(etat, maison.id) : [];
  const presse = c.priorite === 3;
  const lignes: LigneFiche[] = [
    proposer(etat, { id: 'batir', nom: 'Y travailler', bouton: verbeOuvrage(c), detail: c.gens ? 'Il y est déjà.' : `Il apporte ce qu’il faut, puis il ${faitOuvrage(c)}.` }, { genre: 'chantier', chantierId: c.id }, `c:${c.id}`),
    ...lignesDon(etat, c),
    {
      id: 'priorite', nom: presse ? 'En priorité' : 'Mettre en priorité', bouton: presse ? 'Retirer' : 'Priorité', sorte: presse ? 'demandee' : 'proposee',
      detail: presse ? 'Il s’en occupe avant tout le reste.' : 'Avant les autres chantiers.', ordre: (e) => prioriser(e, c.id, presse ? 2 : 3),
    },
  ];
  if (sol?.choix.includes('reste')) lignes.push({ id: 'sol-reste', nom: 'Terre battue pour le reste', bouton: 'Changer', detail: 'Le plancher de ta caravane d’abord.', sorte: 'proposee', geste: 'sol' });
  // Ce qui se fait plus vite, ou ce qui se fait tout court.
  lignes.push(...autres.map((a): LigneFiche => ({ id: `autre-${a.poste}-${a.de}`, nom: a.bouton, bouton: 'Changer', detail: a.phrase, sorte: 'proposee', geste: 'autre' })));
  // Arrêté pour de bon : la réponse vient en tête.
  if (sol?.bloque || autres.some((a) => a.bloque)) lignes.sort((a, b) => Number(!!b.geste) - Number(!!a.geste));
  if (maison && estCouverte(etat, maison)) lignes.push(TOIT(ouvert));
  if (c.genre === 'meuble' || c.genre === 'exterieur' || (c.genre === 'maison' && peutDeplacerMaison(etat, c.id).possible)) lignes.push({ id: 'abandonner', nom: 'Abandonner ce chantier', bouton: 'Abandonner', detail: 'Il n’y pense plus ; Annuler le fait revenir.', sorte: 'proposee', geste: 'abandonner' });
  lignes.push({ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', ordre: (e) => allerA(e, ici ?? c) });
  return {
    titre: `${nom} en chantier`,
    avance: etape ? { texte: `Étape ${etape.numero} sur 10 : ${etape.nom.toLowerCase()}`, part: c.avancement } : { texte: c.nom, part: c.avancement },
    ...(aPoser && { dit: aPoser }),
    ...suiviMateriaux(etat, c, sol?.bloque ? sol.phrase : undefined), lignes,
  };
}

/** Une maison finie : son toit, et y aller. */
/** Ce que ses vitres apportent à une maison, ou ce qu'elles y apporteraient. */
function infosVitres(etat: EtatJeu, id: string): InfoFiche[] {
  const v = lireVitres(etat, id);
  if (!v) return [];
  const { fenetres: n, vitrees: k } = v;
  return [{ texte: !k ? 'Aucune fenêtre vitrée. Le verre garde la chaleur.' : k < n ? `${k} fenêtre${k > 1 ? 's' : ''} vitrée${k > 1 ? 's' : ''} sur ${n} : un peu moins de froid.` : `${n > 1 ? 'Toutes les fenêtres sont vitrées' : 'Fenêtre vitrée'} : moins de froid, un meilleur réveil, un peu d’estime.` }];
}
function ficheMaison(etat: EtatJeu, id: string, { ici, ouvert }: Touche): Fiche {
  const etable = infosEtable(etat, id);
  const h = etat.maisons.find((m) => m.id === id);
  const infos = [...(etable?.infos ?? []), ...infosVitres(etat, id)];
  return { titre: etable?.titre ?? (h?.pieces.length && h.pieces.every((p) => estHalle(h, p.id)) ? 'Halle' : 'Maison'), details: null, ...(infos.length && { infos, resume: infos.map((i) => i.texte).join(' ') }), lignes: [...lignesToit(etat, id), ...(etable?.lignes ?? []), ...lignesQuantites(lieuTouche(etat, { maisonId: id }, lieuDuStockId)), TOIT(ouvert), ...(ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (e: EtatJeu) => allerA(e, ici) }] : [])] };
}

// ───────────────────────────── Un champ ─────────────────────────────

const NOMS_CULTURE = { ble: ['blé', 'du blé'], legumes: ['légumes', 'des légumes'] } as const;
const TRAVAIL_CHAMP: Readonly<Record<string, [string, string]>> = {
  becher: ['Bêcher', 'Retourner la terre avant de semer.'], semer: ['Semer', 'Mettre les graines en terre.'], desherber: ['Désherber', 'Les mauvaises herbes prennent la place.'],
  recolter: ['Moissonner', 'Rapporter la récolte à la réserve.'], apporter_graines: ['Semer', 'Apporter les graines, puis les semer.'],
};
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
/** « Mûr dans 6 jours environ ». */
export function phaseDuChamp(c: Champ): { texte: string; part: number } {
  switch (c.phase) {
    case 'friche': return { texte: c.friche?.de === 'gel' ? 'Le gel a tout pris : à bêcher' : c.friche?.de === 'perdue' ? 'La récolte s’est perdue : à bêcher' : 'À bêcher', part: c.travail?.avancement ?? 0 };
    case 'bechee': return { texte: 'À semer', part: c.travail?.avancement ?? 0 };
    case 'mure': return { texte: 'Mûr : à moissonner', part: 1 };
    case 'pousse': {
      const n = c.mur === undefined ? 0 : Math.ceil(c.mur - MINI);
      return { texte: c.perdu ? 'Le gel viendra avant qu’il soit mûr' : n > 0 ? `Mûr dans ${jours(n)} environ` : 'Presque mûr', part: c.croissance };
    }
  }
}
/** Pourquoi il ne sèmera pas ce champ de lui-même, alors qu'on peut encore le lui demander : il est trop tard dans l'année. */
export function tropTard(etat: EtatJeu, parcelleId: string): string | null {
  const d: Demande = { genre: 'champ', parcelleId };
  const r = ordonner(etat, ID_JOUEUR, d);
  if (r.ok || !ordonner(etat, ID_JOUEUR, { ...d, risque: true }).ok) return null;
  const c = champs(etat).find((x) => x.id === parcelleId);
  if (c && culturesActives(etat)) return `Trop tard pour semer ce champ ${deLa(c.nom)} : ce ne sera pas mûr avant le gel.`;
  const ble = c?.culture === 'ble';
  return `Trop tard pour semer ${ble ? 'du blé : il ne sera pas mûr' : 'des légumes : ils ne seront pas mûrs'} avant le gel.`;
}
export const semerQuandMeme = (etat: EtatJeu, parcelleId: string): Rendu => ordonner(etat, ID_JOUEUR, { genre: 'champ', parcelleId, risque: true });
/** Ce que l'on perd en enlevant un champ, selon où il en est. */
const PERDU_AVEC: Readonly<Record<Champ['phase'], string>> = { friche: 'Rien n’y pousse : l’herbe reprendra sa place', bechee: 'La terre bêchée est à refaire', pousse: 'Ce qui y pousse est perdu', mure: 'La récolte mûre est perdue' };
function ficheChamp(etat: EtatJeu, c: Champ): Fiche {
  const cle = [`p:${c.id}`, `s:${c.id}`].find((k) => suit(etat, k));
  const genre = c.travail?.genre;
  const [mot, detail] = (genre && TRAVAIL_CHAMP[genre]) || ['S’en occuper', 'Rien ne presse ici.'];
  const d: Demande = { genre: 'champ', parcelleId: c.id };
  const premiere = proposer(etat, { id: 'champ', nom: mot === 'S’en occuper' ? mot : `${mot} ce champ`, bouton: mot === 'S’en occuper' ? 'Y aller' : mot, detail }, d, cle);
  if (premiere.sorte === 'demandee' && c.travail && (c.phase === 'pousse' || c.phase === 'mure')) premiere.avancement = c.travail.avancement;
  const lignes = [premiere];
  // D'autres ordres l'attendent : la terre, elle, n'attend pas la saison.
  const file = lui(etat)?.ordres.filter((o) => o.cle !== undefined) ?? [];
  const suivi = file[0]?.cle;
  if (premiere.sorte !== 'refusee' && file.length && suivi !== `p:${c.id}` && suivi !== `s:${c.id}`) lignes.push({ id: 'devant', nom: 'Avant tout le reste', bouton: 'D’abord', detail: 'Ses autres ordres suivront.', sorte: 'proposee', ordre: (e) => ordonner(e, ID_JOUEUR, d, { devant: true }) });
  if (premiere.sorte === 'refusee') {
    premiere.detail = tropTard(etat, c.id) ?? premiere.detail;
    const quandMeme: Demande = { ...d, risque: true };
    if (ordonner(etat, ID_JOUEUR, quandMeme).ok) lignes.push({ id: 'risque', nom: 'Semer quand même', bouton: 'Semer', detail: 'Le gel peut tout prendre.', sorte: 'proposee', demande: quandMeme, ordre: demander(quandMeme) });
  }
  const nouveau = culturesActives(etat);
  // Rien à y faire pour le moment : on ne montre pas un bouton qui dit non.
  if (nouveau && premiere.sorte === 'refusee' && !genre) lignes.shift();
  if (nouveau) lignes.push(...lignesEau(etat, c.id, c.soif ?? 0, !!c.arrose));
  lignes.push(...lignesGelee(etat, c.id));
  const fumier = lignesFumier(etat, c.id);
  lignes.push(...fumier.lignes);
  if (nouveau && c.exterieurId === undefined) lignes.push({ id: 'changer', nom: 'Changer de culture', bouton: 'Changer', detail: 'Choisir ce qui poussera ici.', sorte: 'proposee', vers: { semer: c.id }, ...(c.ensuite && { sous: `Ensuite : ${nomCulture(etat, c.ensuite).toLowerCase()}` }) });
  if (c.exterieurId === undefined && (nouveau || c.phase === 'friche' || c.phase === 'bechee')) {
    const autre = c.culture === 'ble' ? 'legumes' : 'ble';
    if (!nouveau) lignes.push({ id: 'culture', nom: `Y mettre ${NOMS_CULTURE[autre][1]}`, bouton: 'Changer', detail: autre === 'ble' ? 'Le blé demande un feu pour se manger.' : 'Les légumes poussent en dix jours.', sorte: 'proposee', ordre: (e) => changerCulture(e, c.id, autre) });
    lignes.push({ id: 'supprimer', nom: 'Enlever ce champ', bouton: 'Enlever', detail: 'L’herbe reprend sa place.', sorte: 'proposee', question: { titre: 'Enlever ce champ ?', texte: `${PERDU_AVEC[c.phase]}, et cela ne s’annule pas.${avecSonNom(etat, `champ/${c.id}`)}` }, ordre: (e) => supprimerChamp(e, c.id) });
  }
  const alerte = alertes(etat).find((a) => a.id === `gel:${c.id}` || a.id === `oiseaux:${c.id}` || a.id === `champ:${c.id}`);
  const recolte = (c.phase === 'pousse' && !c.perdu) || c.phase === 'mure' ? c.recolte.filter(([, q]) => q >= 1) : [];
  const moisson = moissonDe(etat, c);
  return {
    titre: c.exterieurId === undefined ? `Champ ${nouveau ? deLa(c.nom) : `de ${NOMS_CULTURE[c.culture][0]}`}` : nomExterieur(etat, c.exterieurId), avance: phaseDuChamp(c), lignes, ...(moisson && { dit: moisson.court }),
    infos: [
      ...(moisson ? [{ texte: moisson.phrase }, ...moisson.pertes.map((x) => ({ texte: `Moins qu’espéré, ${direPerte(x)}`, ton: 'attente' as const }))] : []),
      ...recolte.slice(0, 2).map(([ressource, q]): InfoFiche => ({ ressource, texte: quantiteEnClair(ressource, Math.floor(q)), etat: 'à la récolte' })),
      ...(c.alterne ? [{ texte: 'La terre a changé de culture', etat: `+${Math.round(c.alterne * 100)} %`, ton: 'bon' as const }] : []),
      ...fumier.infos,
      ...(c.ensuite ? [{ texte: `Ensuite : ${nomCulture(etat, c.ensuite).toLowerCase()}` }] : []),
    ], ...(alerte && { note: alerte.phrase }),
  };
}

// ───────────────────────────── Feu, lit, hutte, réserve ─────────────────────────────

const DORMIR = { id: 'dormir', nom: 'Dormir', bouton: 'Dormir', detail: 'Il se couche, et se lève quand il est reposé.' };
/** Il ne se couche ni ne mange pour rien : l'ordre serait fini aussitôt. */
const SANS_BESOIN = 0.1;
const besoin = (etat: EtatJeu, quoi: 'faim' | 'sommeil'): boolean => (etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.besoins[quoi] ?? 0) >= SANS_BESOIN;
const dormir = (etat: EtatJeu): LigneFiche => (besoin(etat, 'sommeil') ? proposer(etat, DORMIR, { genre: 'dormir' }) : { ...DORMIR, sorte: 'refusee', detail: 'Il n’a pas sommeil.' });
const ETATS_FEU = { allume: 'Il brûle', garni: 'Prêt à brûler', vide: 'Froid et vide' } as const;

/** D'où prendre du bois : le tas ou la réserve la plus proche du feu. */
function boisPres(etat: EtatJeu, feu: VueStock): VueStock | undefined {
  const d = (s: VueStock): number => Math.hypot(s.x - feu.x, s.y - feu.y);
  return stocks(etat).filter((s) => s.genre !== 'foyer' && (s.contenu.bois ?? 0) >= 1).sort((a, b) => d(a) - d(b))[0];
}
function ficheFeu(etat: EtatJeu, id: string, nom: string, stock: VueStock): Fiche {
  const feu = feux(etat).find((f) => f.objetId === id);
  const cuisine = !!cuisineDuJour(etat);
  const plein = feu?.plein ?? stock.occupe / (stock.capacite ?? 1);
  const de = boisPres(etat, stock);
  const garnir = { id: 'garnir', nom: 'Y mettre du bois', bouton: 'Garnir', detail: 'Il s’allume tout seul s’il fait froid, ou pour cuire.', donne: 'bois' as const };
  const ligne: LigneFiche = plein > 0.98 ? { ...garnir, sorte: 'refusee', detail: 'Il a déjà tout le bois qu’il peut garder.' }
    : !de ? { ...garnir, sorte: 'refusee', detail: 'Tu n’as plus de bois : coupe un arbre, ou ramasse des branches.' }
    : { ...proposer(etat, garnir, { genre: 'porter', ressource: 'bois', de: de.id, vers: stock.id }), donne: 'bois' };
  return {
    titre: nom, avance: { texte: ETATS_FEU[feu?.etat ?? 'vide'], part: plein },
    lignes: [...(cuisine ? lignesCuisine(etat, id) : []), ligne, { id: 'chauffer', nom: 'Se mettre à côté', bouton: 'Y aller', detail: 'Il s’y chauffe quand il a froid.', sorte: 'proposee', ordre: (e) => allerA(e, stock) }],
  };
}
function ficheReserve(etat: EtatJeu, nom: string, s: VueStock): Fiche {
  const vue = s.objetId === undefined ? null : reserveDe(etat, s.objetId);
  const contenu = (Object.entries(s.contenu) as [IdRessource, number][]).filter(([, q]) => q >= 1).sort((a, b) => b[1] - a[1]);
  const sel = s.objetId === undefined ? null : lireSel(etat, s.objetId);
  const vin = s.objetId === undefined ? null : direLeVin(etat, s.objetId);
  return {
    titre: nom, ...(s.capacite && { avance: { texte: `${Math.floor(s.occupe)} sur ${s.capacite}`, part: s.occupe / s.capacite } }),
    infos: [...(vue?.contenu.length ? vue.contenu.slice(0, 6).map((d) => ({ ressource: d.ressource, texte: d.quantite < 1 ? `${d.nom} : moins de 1` : quantiteEnClair(d.ressource, Math.floor(d.quantite)), etat: d.jours === undefined ? 'Se garde' : `Se garde ${d.garde}`, ...(d.jours !== undefined && d.jours < 6 && { ton: 'manque' as const }) })) : contenu.length ? contenu.slice(0, 4).map(([ressource, q]) => ({ ressource, texte: quantiteEnClair(ressource, Math.floor(q)) })) : [{ texte: 'Rien dedans pour le moment.' }]), ...(sel ? [{ texte: sel }] : []), ...(vin ? [{ texte: vin.replace(/ %/g, '\u00a0%') }] : [])],
    lignes: [...(s.objetId === undefined ? [] : [...lignesFournee(etat, s.objetId), ...lignesCases(etat, s.objetId, lieuTouche(etat, { stockId: s.id }, lieuDuStockId)), ...lignesAmelioration(etat, s.objetId)]), ...lignesQuantites(lieuTouche(etat, { stockId: s.id }, lieuDuStockId)), ...((s.contenu.bois ?? 0) >= 1 ? [ligneScier(s.id)] : []), ...ligneRanger(etat), { id: 'aller', nom: 'Aller à côté', bouton: 'Y aller', detail: 'Il y rapporte de lui-même ce qu’il ramasse.', sorte: 'proposee', ordre: (e) => allerA(e, s) }],
  };
}
/** Un meuble ou un objet bâti : ce qu'il permet. Null s'il ne sert à rien de plus : on va alors à côté. */
function ficheUsage(etat: EtatJeu, id: string, nom: string, abrite: boolean): Fiche | null {
  if (abrite) return { titre: nom, lignes: [...ligneAQui(etat, id), dormir(etat)] };
  const s = stockDeLObjet(etat, id);
  return avecTresor(etat, id, nom, !s ? null : s.genre === 'foyer' ? ficheFeu(etat, id, nom, s) : ficheReserve(etat, nom, s), proposer);
}

// ───────────────────────────── Le personnage ─────────────────────────────

/** Ses jauges, pleines quand tout va bien ; vide tant que personne n'a faim ni froid. */
export function jaugesDuJoueur(etat: EtatJeu): JaugeFiche[] {
  const p = besoinsActifs(etat) ? etat.simulation!.personnes.find((x) => x.id === ID_JOUEUR) : null;
  if (!p) return [];
  const eau = jaugeDeSoif(etat);
  const jauge = (nom: string, icone: JaugeFiche['icone'], x: number): JaugeFiche => ({ nom, icone, part: cran(x) });
  // Ce que pensent de lui ceux qui vivent chez lui ; rien tant qu'aucune famille n'y vit.
  const village = lireEstime(etat);
  return [...(village?.vit ? [{ ...jauge('Estime', 'estime', village.estime / 100), teinte: 'or' as const }] : []), jauge('Humeur', 'humeur', p.moral), jauge('Repas', 'repas', 1 - p.besoins.faim), ...(eau ? [jauge(eau.nom, 'goutte', eau.part)] : []), jauge('Fatigue', 'dodo', lireFatigue(p.besoins).part), jauge('Chaleur', 'chaleur', 1 - p.besoins.froid), jauge('Santé', 'sante', p.sante)];
}
const repas = (etat: EtatJeu, id: string): InfoFiche[] => { const r = direRepas(etat, id); return r ? [r] : []; };
const MANGER = { id: 'manger', nom: 'Manger', bouton: 'Manger' };
function ficheJoueur(etat: EtatJeu): Fiche | null {
  const g = lui(etat);
  if (!g) return null;
  const n = Math.floor(joursDeNourriture(etat));
  const vit = besoinsActifs(etat);
  const besoins = vit ? etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.besoins : undefined;
  const fatigue = besoins && lireFatigue(besoins).dit;
  const lignes: LigneFiche[] = vit ? [
    besoin(etat, 'faim') ? proposer(etat, { ...MANGER, detail: n >= 1 ? `Tu as à manger pour ${jours(n)}.` : 'Tu n’as presque plus rien.' }, { genre: 'manger' }) : { ...MANGER, sorte: 'refusee', detail: 'Il n’a pas faim.' },
    ...ligneBoire(etat, ID_JOUEUR, 'Boire'),
    dormir(etat), ...ligneSonLit(etat, ID_JOUEUR), ...ligneSoif(etat, ID_JOUEUR), ...ligneManteau(etat, ID_JOUEUR), ...lignesHabit(etat, ID_JOUEUR), ...ligneMetier(etat, ID_JOUEUR),
  ] : [];
  if (trousse(etat, ID_JOUEUR).length) lignes.push({ id: 'trousse', nom: 'Ma trousse', bouton: 'Voir', detail: 'Ses outils, et leur état.', sorte: 'proposee', vers: { trousse: ID_JOUEUR } });
  const voyage = voyageDuJoueur(etat);
  if (voyage) lignes.push({ id: 'voyage', nom: 'Arrêter le voyage', bouton: 'Arrêter', detail: 'Il n’ira plus là où tu l’envoyais.', sorte: 'proposee', dit: () => 'Il n’y va plus.', ordre: arreterJoueur });
  if (g.ordres.length) lignes.push({ id: 'arreter', nom: 'Oublier ses ordres', bouton: 'Arrêter', detail: 'Il reprend ce qu’il fait de lui-même.', sorte: 'proposee', ordre: arreter });
  return { titre: 'Toi', jauges: jaugesDuJoueur(etat), infos: [{ texte: `${g.phrase}.` }, ...(fatigue ? [{ texte: fatigue }] : []), ...(voyage ? [{ texte: direVoyage(g, voyage) }] : []), ...repas(etat, ID_JOUEUR)], lignes };
}

const rejoindre = (g: Gens, f = false): LigneFiche => ({ id: 'ici', nom: f ? 'La rejoindre' : 'Le rejoindre', bouton: 'Y aller', detail: `Ton personnage va jusqu’à ${f ? 'elle' : 'lui'}.`, sorte: 'proposee', ordre: (e) => allerA(e, { x: g.x, y: g.y }) });
const pages = (id: string, nom: string, bouton: string, detail: string, page: NonNullable<LigneFiche['page']>): LigneFiche => ({ id, nom, bouton, detail, sorte: 'proposee', page });
const enPieces = (n: number): string => `${n} pièce${n > 1 ? 's' : ''}`;

/** Une pierre du souvenir : de qui elle parle, et sa page dans le livre. */
function fichePierre(etat: EtatJeu, id: string): Fiche {
  const a = lirePierre(etat, id);
  if (!a) return { titre: 'Pierre du souvenir', infos: [{ texte: 'Elle attend un nom.' }], details: null, lignes: [] };
  return { titre: a.nom, infos: [{ texte: a.phrase }, ...a.lignes.map((texte) => ({ texte }))], details: null, lignes: [{ id: 'page', nom: 'Sa page dans le livre', bouton: 'Lire', detail: 'Sa vie, et ce qu’en dit la chronique.', sorte: 'proposee', page: { onglet: 'Ma famille', sujet: { ecran: 'personne', id: a.id } } }] };
}

/** Quelqu'un d'autre : qui il est, ce qu'il fait, et ce que l'on peut lui dire. */
function ficheAutre(etat: EtatJeu, id: string): Fiche | null {
  const g = gens(etat).find((x) => x.id === id);
  if (!g) return null;
  if (g.etal) return ficheMarchand(etat, g);
  const f = auFeminin(etat, id);
  // Un messager porte déjà son métier dans son nom.
  const age = MA_FAMILLE_BRANCHEE && !/messager/.test(id) ? ageAffiche(etat, id) : null;
  const infos: InfoFiche[] = [{ texte: g.venue || g.statut !== 'libre' ? `${g.metier}. ${g.phrase}.` : `${g.phrase}.` }, ...(age === null ? [] : [{ texte: age < 1 ? 'Moins d’un an' : `${age} an${age > 1 ? 's' : ''}` }]), ...((x) => (x ? [{ texte: `${x.phrase}. ${x.conseil}` }] : []))(lireMal(etat, id))];
  const mal = lireMal(etat, id);
  const [annees, metier] = [infos[1] && age !== null ? infos[1].texte : '', g.venue || g.statut !== 'libre' ? g.metier : ''];
  const dits = [[metier, annees].filter(Boolean).join(', '), g.phrase, mal?.phrase ?? ''].filter(Boolean);
  if (g.statut === 'solde') return { titre: g.nom, dits, ...ficheOuvrier(etat, g, infos) };
  if (!g.venue || g.venue === 'repartir') return { titre: g.nom, dits, infos, details: null, lignes: [{ ...rejoindre(g, f), nom: g.venue ? rejoindre(g, f).nom : 'Aller à sa rencontre' }] };
  const essai = engager(etat, id, { aller: true });
  const l = { id: 'engager', nom: 'L’engager', bouton: 'Engager' };
  const premiere: LigneFiche = vaEngager(etat, id) ? { ...l, bouton: 'Arrêter', sorte: 'demandee', detail: 'Ton personnage va lui parler.', ordre: arreter }
    : essai.ok ? { ...l, sorte: 'proposee', detail: `${f ? 'Nourrie et logée' : 'Nourri et logé'}${/^Ton personnage va parler/.test(essai.avis ?? '') ? '. Ton personnage va d’abord lui parler.' : ', sans pièces.'}`, ordre: (e) => engager(e, id, { aller: true }) } : { ...l, sorte: 'refusee', detail: essai.raison };
  return { titre: g.nom, dits, infos, details: { onglet: 'Gens' }, lignes: [premiere, ...ligneMetier(etat, id), ...lignesLecon(etat, id), pages('conditions', 'Lui offrir un salaire', 'Choisir', f ? 'Payée, elle travaille de bon cœur.' : 'Payé, il travaille de bon cœur.', { onglet: 'Gens' }), rejoindre(g, f)] };
}
/** À sa solde : ce qu'il gagne, ce qui ne va pas, et les ordres de vive voix. */
function ficheOuvrier(etat: EtatJeu, g: Gens, infos: InfoFiche[]): Omit<Fiche, 'titre'> {
  const { id } = g;
  const f = auFeminin(etat, id);
  const il = f ? 'Elle' : 'Il';
  const du = ceQuOnDoit(etat, id);
  const { salaire = 0, plainte } = g.contrat ?? {};
  const proche = etat.simulation!.personnes.find((p) => p.id === id)?.parente;
  const parent = proche?.conjoint === ID_JOUEUR ? 'Ton conjoint' : proche?.parents?.includes(ID_JOUEUR) ? 'Ton enfant' : null;
  infos.push(parent ? { texte: parent } : { texte: salaire ? `${enPieces(salaire)} par jour` : f ? 'Nourrie et logée' : 'Nourri et logé', ...(du && { etat: `Tu lui dois ${du}`, ton: 'manque' as const }) }, ...repas(etat, id));
  const lignes: LigneFiche[] = [];
  const aLui = (l: Pick<LigneFiche, 'id' | 'nom' | 'bouton' | 'detail'>, d: Demande): LigneFiche => ({ ...l, sorte: 'proposee', ordre: (e) => ordonner(e, id, d) });
  if (g.enAttente) lignes.push({ id: 'prevenir', nom: 'Aller lui dire ses ordres', bouton: 'Prévenir', detail: `${il} n’a pas entendu : ${il.toLowerCase()} est trop loin.`, sorte: 'proposee', ...(f && { feminin: true as const }), ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'prevenir', personneId: id }) });
  if (du && salaire) {
    const jours = Math.max(1, Math.round(du / salaire));
    const cout = jours * salaire;
    // Pas de quoi payer : le refus vient tout de suite, sans question.
    const demande = fautDemander({ cout }) && payer(etat, id, jours).ok;
    lignes.push({ id: 'payer', nom: 'Lui payer ce que tu dois', bouton: 'Payer', detail: enPieces(du), sorte: 'proposee', ...(f && { feminin: true as const }), ...(demande && { question: { titre: `Payer ${g.nom} ?`, texte: direCout(cout), fait: `${g.nom} est payé${f ? 'e' : ''}.` } }), ordre: (e) => payer(e, id, jours) });
  }
  if (MA_FAMILLE_BRANCHEE && !parent && peutPlaire(etat, id)) lignes.push({ id: 'rencontre', nom: 'Faire connaissance', bouton: 'Parler', detail: 'Se promener, offrir, et peut-être un jour demander sa main.', sorte: 'proposee', geste: 'rencontre' });
  lignes.push({ id: 'montrer', nom: 'Lui montrer un travail', bouton: 'Montrer', detail: 'Tiens ensuite le doigt sur la chose, ou touche le sol.', sorte: 'proposee', geste: 'montrer' });
  const moi = lui(etat);
  // Trop loin pour l'appeler : il reste à y aller, à moins que « Prévenir » ne le propose déjà.
  if (moi && !g.aPortee && !g.enAttente) lignes.push({ id: 'aller-voir', nom: f ? 'Aller la voir' : 'Aller le voir', bouton: 'Y aller', detail: 'Ton personnage va jusqu’à portée de voix.', sorte: 'proposee', ...(f && { feminin: true as const }), ordre: (e) => ordonner(e, ID_JOUEUR, { genre: 'prevenir', personneId: id }) });
  if (moi && !g.aPortee) lignes.push({ id: 'venir', nom: 'Viens ici', bouton: 'Appeler', detail: `${il} est trop loin pour entendre.`, court: 'Trop loin', sorte: 'refusee' });
  else if (moi) lignes.push(aLui({ id: 'venir', nom: 'Viens ici', bouton: 'Appeler', detail: `${il} te rejoint.` }, { genre: 'aller', vers: { x: Math.floor(moi.x) + 0.5, y: Math.floor(moi.y) + 0.5 } }));
  lignes.push(...ligneSonLit(etat, id), ...ligneSoif(etat, id), ...ligneManteau(etat, id), ...lignesHabit(etat, id), ...lignesConfier(etat, id), ...ligneMetier(etat, id), ...lignesLecon(etat, id));
  if (trousse(etat, id).length) lignes.push({ id: 'trousse', nom: 'Sa trousse', bouton: 'Voir', detail: 'Ses outils, et leur état.', sorte: 'proposee', vers: { trousse: id } });
  if (g.ordres.length) lignes.push({ id: 'arreter', nom: 'Oublier tes ordres', bouton: 'Arrêter', detail: `${il} reprend ses travaux de chaque jour.`, sorte: 'proposee', ordre: (e) => annulerOrdres(e, id) });
  // Le même réglage que « Quand c'est fini », dans ses travaux. Prêté à une famille, il est à elle.
  const seul = etat.simulation!.personnes.find((p) => p.id === id)!.autonome;
  if (etat.simulation!.familles?.village?.bras?.personne !== id) lignes.push({ id: 'travailler-seul', nom: 'Prendre le travail qui attend', bouton: seul ? 'Ne plus' : 'Reprendre', detail: seul ? 'Prend le travail qui attend.' : 'Attend tes ordres.', court: seul ? 'Oui' : 'Non', sorte: seul ? 'demandee' : 'proposee', ...(f && { feminin: true as const }), dit: () => (seul ? `${g.nom} attendra tes ordres.` : `${g.nom} prendra le travail qui attend.`), ordre: (e) => reglerAutonomie(e, id, !seul) });
  lignes.push(
    pages('travaux', 'Ses travaux de chaque jour', 'Choisir', g.consignes.length ? `${g.consignes.length} dans sa liste.` : `${il} prend ce qu’il y a à faire.`, { onglet: 'Gens', sujet: { ecran: 'travaux', id } }),
    ...(parent ? [] : [{ ...pages('salaire', 'Son salaire', 'Changer', f ? 'Ou nourrie et logée.' : 'Ou nourri et logé.', { onglet: 'Gens', sujet: { ecran: 'salaire', id } }), sous: salaire ? `${enPieces(salaire)} par jour` : f ? 'Nourrie et logée' : 'Nourri et logé' },
    pages('renvoyer', f ? 'La renvoyer' : 'Le renvoyer', 'Renvoyer', `${il} quitte le pays.`, { onglet: 'Gens', sujet: { ecran: 'renvoyer', id } })]), rejoindre(g, f));
  return { infos, lignes, details: { onglet: 'Gens' }, ...(plainte && { note: plainte }) };
}
/** « 17 », « 17 h 30 » se dit « 17 » : il remballe à peu près à cette heure. */
export const heureRonde = (h: number): number => Math.floor(((h % 24) + 24) % 24);
/** Le marchand ambulant : aller le voir, puis traiter. */
function ficheMarchand(etat: EtatJeu, g: Gens): Fiche {
  const c = lireCommerce(etat);
  if (g.etal !== 'tenir' || !c) return { titre: g.nom, infos: [{ texte: `${g.phrase}.` }], details: { onglet: 'Commerce' }, lignes: [rejoindre(g)], ...(g.etal === 'aller' && { note: `Il s’installe vers ${MARCHAND.heures[0]} h${c?.jusqua === undefined ? '' : `, jusqu’à ${heureRonde(c.jusqua)} h`}.` }) };
  const ouvrir = { id: 'commerce', nom: 'Vendre et acheter', bouton: 'Traiter' };
  const enRoute = etat.simulation!.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.find((o) => o.genre === 'prevenir' && o.personneId === g.id);
  return {
    titre: g.nom, details: { onglet: 'Commerce' }, infos: [{ texte: `Il est là jusqu’à ${heureRonde(c.jusqua ?? MARCHAND.heures[1])} h, avec ${enPieces(c.bourse)}.` }],
    lignes: enRoute ? [{ ...ouvrir, id: 'marchand', bouton: 'Arrêter', detail: 'Il y va…', court: 'Il y va…', sorte: 'demandee', ordre: (e) => oublierOrdre(e, enRoute.id) }]
      : c.raison ? [proposer(etat, { ...ouvrir, id: 'marchand', detail: 'Ton personnage y va, puis la page s’ouvre.' }, { genre: 'prevenir', personneId: g.id })] : [pages(ouvrir.id, ouvrir.nom, ouvrir.bouton, 'Tu es à son étal.', { onglet: 'Commerce' })],
  };
}

// ───────────────────────────── Le babillard ─────────────────────────────

const ETATS_AVIS = { a_afficher: 'À clouer', affiche: 'Affiché', a_retirer: 'À retirer' } as const;
function ficheBabillard(etat: EtatJeu, id: string): Fiche {
  const b = babillard(etat, id);
  const tient = b.intendant !== undefined && gens(etat).find((g) => g.id === b.intendant)?.nom;
  const lignes: LigneFiche[] = [];
  if (b.aClouer && !tient) lignes.push(proposer(etat, { id: 'afficher', nom: b.aClouer > 1 ? `Aller s’occuper de ${b.aClouer} feuilles` : 'Aller s’occuper de la feuille', bouton: 'Afficher', detail: 'Une feuille ne vaut qu’une fois clouée.' }, { genre: 'afficher', babillardId: id }));
  lignes.push(pages('avis', 'Écrire un avis', 'Écrire', 'Un travail à faire, pour tes gens.', { onglet: 'Gens', sujet: { ecran: 'avis', id } }), ...lignesMetiersPanneau(etat));
  return {
    titre: nomExterieur(etat, id), lignes, details: { onglet: 'Gens' },
    infos: b.avis.length ? b.avis.slice(0, 4).map((a) => ({ texte: (!a.cherche && BOUQUETS.find((q) => q.travaux.join() === a.travail.travaux.join())?.nom) || a.travaux, etat: a.pris.length ? a.pris.join(', ') : ETATS_AVIS[a.etat], ...(a.pris.length && { ton: 'bon' as const }) })) : [{ texte: 'Aucun avis pour le moment.' }],
    ...(tient && b.aClouer && { note: `${tient} tient ce panneau : ${auFeminin(etat, b.intendant!) ? 'elle' : 'il'} ira s’en occuper.` }),
  };
}

// ───────────────────────────── Un ordre pour quelqu'un d'autre ─────────────────────────────

/** La même petite carte, mais chaque bouton s'adresse à cette personne. `ici` : l'endroit touché. */
export function fichePour(etat: EtatJeu, f: Fiche, id: string, ici?: Vec): Fiche | null {
  const g = gens(etat).find((x) => x.id === id);
  if (!g) return null;
  const lignes = f.lignes.flatMap((l): LigneFiche[] => {
    const d: Demande | undefined = l.id === 'ici' && ici ? { genre: 'aller', vers: ici } : l.demande;
    // Le petit menu des planches lui parlera, à lui aussi.
    if (l.vers && 'scier' in l.vers) return [l];
    if (!d || d.genre === 'prevenir') return [];
    const { avancement: _a, demande: _d, ordre: _o, ...reste } = l;
    const r = ordonner(etat, id, d);
    if (!r.ok) return [{ ...reste, bouton: l.sorte === 'demandee' ? 'Demander' : l.bouton, sorte: 'refusee', detail: r.raison }];
    const ids = (e: EtatJeu): string => e.simulation!.personnes.find((p) => p.id === id)!.ordres.map((o) => o.id).join();
    // Le demander encore ne changerait rien : c'est déjà dans sa liste.
    if (ids(r.etat) === ids(etat)) return [{ ...reste, bouton: 'Arrêter', sorte: 'demandee', detail: g.enAttente ? 'Il ne l’a pas encore entendu.' : 'Il s’en charge, à son tour.', ordre: (e) => annulerOrdres(e, id) }];
    return [{ ...reste, bouton: l.sorte === 'demandee' ? 'Demander' : l.bouton, sorte: 'proposee', detail: l.sorte === 'proposee' ? l.detail : `À la place de ton personnage.`, ordre: (e) => ordonner(e, id, d) }];
  });
  return lignes.length ? { ...f, titre: `${f.titre}, pour ${g.nom}`, lignes } : null;
}

// ───────────────────────────── Tout ─────────────────────────────

/** La petite carte de cette chose ; null si elle n'est plus là, ou s'il n'y a rien à y faire. */
export function ficheDe(etat: EtatJeu, cible: CibleAgir, touche: Touche = {}): Fiche | null {
  const f = composer(etat, cible, touche);
  if (f && !f.note && !f.sansPause && !etat.horloge.vitesse && f.lignes.some((l) => l.sorte !== 'refusee' && l.ordre)) f.note = PAUSE;
  return f;
}
/** Une porte, un portail : l'ouvrir ou le fermer, et le barrer. */
function ficheBattant(etat: EtatJeu, id: string): Fiche | null {
  const b = battantDe(etat, id);
  if (!b) return null;
  const nom = b.genre === 'portail' ? 'Portail' : b.genre === 'volet' ? 'Volets' : 'Porte';
  // Une fenêtre à vitres n'a pas de battant : c'est la fiche de sa maison qui la compte.
  const sansVitre = b.genre === 'volet' && !!etat.simulation?.roles;
  return { titre: nom, ...(sansVitre && { infos: [{ texte: 'Sans vitre. Pour la vitrer : Construire, touche la fenêtre, puis Modèle.' }] }), lignes: [
    { id: 'battant', nom: 'Ouvrir ou fermer', bouton: 'Ouvrir', detail: '', sorte: 'proposee', geste: 'battant' },
    ...(b.genre === 'volet' ? [] : [{ id: 'barrer', nom: b.barree ? 'Débarrer' : 'Barrer', bouton: b.barree ? 'Débarrer' : 'Barrer', detail: b.barree ? 'On peut de nouveau l’ouvrir.' : 'Personne ne l’ouvre plus.', sorte: 'proposee' as const, geste: 'barrer' as const }]),
  ] };
}
/** Un banc, une clôture, un mur libre : rien à y faire, sinon y aller ou le modifier. */
function ficheChose(etat: EtatJeu, c: Extract<CibleAgir, { chose: unknown }>['chose'], { ici }: Touche): Fiche | null {
  const titre = c.genre === 'exterieur' ? nomExterieur(etat, c.exterieurId) : c.genre === 'trace' ? ficheExterieur(etat.traces.find((t) => t.id === c.traceId)?.type ?? '')?.nom : 'Mur';
  const reparer = c.genre === 'maison' ? [] : lignesReparation(etat, c.genre === 'trace' ? { traceId: c.traceId } : { exterieurId: c.exterieurId });
  const rang = c.genre === 'trace' ? lireRang(etat, c.traceId) : null;
  const [mot, detail] = rang?.travail === 'vendanger' ? ['Vendanger', 'Prendre le raisin avant l’hiver.'] : ['Tailler', 'Taillé l’hiver, il donne tout son raisin.'];
  const vigne = rang?.travail && c.genre === 'trace' ? [proposer(etat, { id: 'vigne', nom: `${mot} ce rang`, bouton: mot, detail }, { genre: 'cueillir', exterieurId: c.traceId }, `f:${c.traceId}`)] : [];
  // Pas encore planté, ou pas en entier : son chantier, et ce que donne déjà le reste.
  const chantier = c.genre === 'trace' ? chantierDe(etat, c.traceId) : null;
  if (titre && chantier && c.genre === 'trace') { const f = ficheChantier(etat, chantier, titre, { ici }); return { ...f, infos: [...(rang ? [{ texte: rang.dit }] : []), ...(f.infos ?? [])], lignes: [...vigne, ...f.lignes] }; }
  return titre ? { titre, ...(rang && { infos: [{ texte: rang.dit }] }), lignes: ici ? [...vigne, ...reparer, ...(c.genre === 'trace' ? closAupres(etat, ici) : []), { id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', ordre: (e) => allerA(e, ici) }] : [] } : null;
}
function composer(etat: EtatJeu, cible: CibleAgir, touche: Touche): Fiche | null {
  if ('gibierId' in cible) return ficheGibier(etat, cible.gibierId);
  if ('beteId' in cible) return ficheBete(etat, cible.beteId);
  if ('charretteId' in cible) return ficheCharrette(etat, cible.charretteId);
  if ('sacId' in cible) return ficheSac(etat, cible.sacId);
  if ('tasId' in cible) {
    const f = ficheTas(etat, cible.tasId);
    return f && cible.dessous ? superposer(f, composer(etat, cible.dessous, touche), cible.dessous) : f;
  }
  if ('scier' in cible) return ficheScier(etat, cible.scier);
  if ('roche' in cible) return ficheRoche(etat, cible.roche);
  if ('enclosId' in cible) return cible.garder ? ficheGarder(etat, cible.enclosId, cible.garder) : ficheEnclos(etat, cible.enclosId, touche);
  if ('preId' in cible) return fichePre(etat, cible.preId, touche);
  if ('trousse' in cible) return ficheTrousse(etat, cible.trousse);
  if ('soif' in cible) return ficheSoif(etat, cible.soif);
  if ('carriere' in cible) return ficheCarriere(etat, cible.carriere);
  if ('lit' in cible) return ficheAQui(etat, cible.lit);
  if ('confier' in cible) return ficheConfier(etat, cible.confier);
  if ('lecons' in cible) return ficheLecons(etat, cible.lecons);
  if ('metier' in cible) return ficheMetiers(etat, cible.metier, cible.tous);
  if ('outil' in cible) return ficheOutil(etat, cible.outil);
  if ('semer' in cible) return ficheSemer(etat, cible.semer ?? undefined);
  if ('cuisine' in cible) return cible.cuisine === 'plat' ? fichePlat(etat) : ficheCuisinier(etat);
  if ('battantId' in cible) return ficheBattant(etat, cible.battantId);
  if ('chose' in cible) return ficheChose(etat, cible.chose, touche);
  if ('caravane' in cible) return ficheCaravane(etat);
  if ('personneId' in cible) return cible.personneId === ID_JOUEUR ? ficheJoueur(etat) : ficheAutre(etat, cible.personneId);
  if ('parcelleId' in cible) {
    const c = champs(etat).find((x) => x.id === cible.parcelleId);
    return c ? ficheChamp(etat, c) : null;
  }
  if ('maisonId' in cible) {
    const c = chantierDe(etat, cible.maisonId);
    const m = etat.maisons.find((x) => x.id === cible.maisonId);
    if (!c && m) return ficheMaison(etat, cible.maisonId, touche);
    return c && m ? ficheChantier(etat, c, m.pieces.every((p) => estHalle(m, p.id)) ? 'Halle' : 'Maison', touche) : null;
  }
  if ('meubleId' in cible) {
    const x = etat.meubles.find((m) => m.id === cible.meubleId);
    if (!x) return null;
    const c = chantierDe(etat, x.id);
    if (c && !enAmelioration(etat, x.id)) { const f = ficheChantier(etat, c, nomMeuble(etat, x.id), touche); return { ...f, lignes: [...ligneAQui(etat, x.id), ...f.lignes] }; }
    const ratelier = ficheRatelier(etat, x, touche);
    if (ratelier) return ratelier;
    const lanterne = ficheLanterne(etat, x.id, nomMeuble(etat, x.id));
    if (lanterne) return lanterne;
    const f = ficheCruche(etat, x.id, nomMeuble(etat, x.id)) ?? ficheUsage(etat, x.id, nomMeuble(etat, x.id), besoinsActifs(etat) && MEUBLES[x.type]?.categorie === 'lit');
    const chien = lignesChien(etat, x);
    if (chien.length) return { titre: nomMeuble(etat, x.id), ...f, lignes: [...chien, ...(f?.lignes ?? [])], infos: [...(f?.infos ?? []), { texte: utiliteDe(x.type) }] };
    return f && { ...f, infos: [...(f.infos ?? []), { texte: utiliteDe(x.type) }] };
  }
  if ('exterieurId' in cible) {
    const x = etat.exterieurs.find((e) => e.id === cible.exterieurId);
    if (!x) return null;
    const c = chantierDe(etat, x.id);
    if (c && !enAmelioration(etat, x.id)) return ficheChantier(etat, c, nomExterieur(etat, x.id), touche);
    const champ = champs(etat).find((p) => p.exterieurId === x.id);
    if (champ) return ficheChamp(etat, champ);
    if (x.type === BABILLARD.type) return ficheBabillard(etat, x.id);
    if (x.type === CHEVALET.type && etat.simulation && !etat.simulation.seulement) return ficheScier(etat, x.id);
    if (x.type === PIERRE && MA_FAMILLE_BRANCHEE) return fichePierre(etat, x.id);
    const basse = ficheBasseCour(etat, x, touche);
    if (basse) return basse;
    const ruche = ficheRuche(etat, x.id, touche);
    if (ruche) return ruche;
    const puits = lignesAuPuits(etat, x.type);
    if (puits.length) return { titre: nomExterieur(etat, x.id), lignes: [...puits, ...(touche.ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (e: EtatJeu) => allerA(e, touche.ici!) }] : [])] };
    return ficheRecolte(etat, cible) ?? ficheUsage(etat, x.id, nomExterieur(etat, x.id), besoinsActifs(etat) && Object.hasOwn(ABRIS, x.type));
  }
  return ficheRecolte(etat, cible);
}
