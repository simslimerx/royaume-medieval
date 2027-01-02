import { estDehors } from './sous-sols';
import { SOMMEIL_SOUS_TERRE } from './donnees/sous-sols';
import { peutSeServir } from './terres';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { MEUBLES } from '../donnees/meubles';
import { contoursMonde, estHalle, lieuSous, pieceSous, poseMonde, type PlanMaison } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import { faitNuit, ouvrirPour, refermerApres } from '../modele/portes';
import { rayonGenant } from '../modele/regles';
import { parIdentifiant } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import { etatDebout } from './agrandir';
import { type But, COUT_RECHERCHE, type Motif, PART, PHRASES_MOTIF, type ParTranches, type Trajet, arrive, avecPart, chercherChemin, chercherParTranches, longueurChemin, praticable, toutDroit } from './chemin';
import { marquerPas, tracerSillage } from './pistes';
import { grainesVoulues } from './champs';
import type { Activite, Besoin, Contenu, Ordre, Personne, Stock } from './contrat';
import {
  A_BOUT, ALLURE, APPRENTISSAGE, CAPACITE_PORTAGE, CUISINE, DISTANCE_REPAS, DUREE_REPAS, FAIM_PAR_RATION, FEU, FEU_DEHORS, FOULE, FROID, FROIDEUR_FEU, GENE, MORAL, PLAFOND_REPIT, RALENTI_CHARGE, RALENTI_NEIGE, RATIONS_MAX_REPAS, RATIONS_MIN_REPAS, REPAS, REPOS, ROUTE, EVASION, SANTE, SEUILS, SOMMEIL, VIGUEUR_MIN, VUE_EN_MARCHE,
} from './donnees/besoins';
import { NOURRITURE, REPAS_VARIE } from './donnees/ressources';
import { ABRIS, HEURES_POSE, OUTILS, SANS_METIER, SCIAGE } from './donnees/chantiers';
import { estCouverte, estFait, faitDe } from './bati';
import { DEMEURE, USURE_ROCHE } from './donnees/montagne';
import { maisonsPrises } from './familles-union';
import { creuseDe, demeureEn, logementDe } from './roche';
import { interditParLAge, petitAide } from './ages';
import { LIT_POUR_DEUX } from './donnees/lignee';
import { besoinDe, materiauxAttendus, ouvrerChantier, posteDeTravail } from './chantiers';
import { ID_JOUEUR } from './donnees/depart';
import { RAISONS_PROMENADE, avancerPromenade, repartir, sansEntame } from './promenade';
import { aCote, aDesVivres, chevalAttendu, enRoute, garderCheval, lieuDeLOrdre, horsDePortee, mainsLibres, passeSonTour, promene, rentreManger, tempsDeRentrer, vaAuLoin, retenir, sansCheval, sansVoyage, vautLeRetour, vivresAuDepart, vivresDeRoute } from './voyage';
import { finirDevant } from './avis';
import { ajouterTache, memeObjet, preparer } from './designation';
import { trouverOu } from './lieux';
import { GLANAGE } from './donnees/travaux';
import { aBout, dernierRecours, destination, stockHorsDAtteinte } from './atteindre';
import { avecLui, issue, murOuvert, prison } from './evasion';
import { ardeurAuVin, vinATable } from './vin';
import { apresRepas, atoutsDe, boire, boisDuFeuIci, estPlat, goutDeLaTable, feuDeCuisine, mangerAuPlat, platPour } from './cuisine';
import { arroseDesArbres, arroserLesArbres } from './arbres-eau';
import { arroser } from './eau';
import { herbesPendues } from './rangement';
import { effetDuMeuble, effetIci } from './effets';
import { CONTRAT } from './donnees/embauche';
import { tenirEtal } from './commerce';
import { passer, seLasse } from './embauche';
import { couchePourLaNuit, finirSonLit, litPourLeJoueur, litsPris, reservesAuxAutres } from './lits';
import { type PosteDeChantier, avancerPerche, passeurEnHaut, posteAuChantier, posteEnEquipe, poserPerche } from './postes';
import { appelAuFeu, fuiteDuToit } from './usure';
import { ATTELAGE } from './donnees/attelage';
import { aBras, aReprendre, chargeARentrer, aSaMonture, aSonCheval, chevalPret, cheminMonte, conduire, detacher, enSelle, finirSonPas, gardeLaBete, gesteDeSelle, lenteur, monterOuMener, quitterCheval, oublierMonture, passeAvec, portage, pourLabourer, pourPorter, prendSorte, prendreBete, ramener, rendementAraire, suiteDuVoyage, suivreEnSelle, trainDe, trainer } from './attelage';
import { attendLettre, remiseEnCours, visiter } from './visites';
import { ETAL, HALTE_ORDRE, HALTE_TOUCHER, SEUILS_ORDRE } from './donnees/vocations';
import { MARCHE, TRAVAUX } from './donnees/travaux';
import { placeDuTas, porteUnSac } from './tas';
import { placeOuverte, horsDeLaGarde } from './entrepots';
import { aLAller, arrivee, auPassage, charger, chargesDeTournee, enTournee, estPorteur, livraison, resteAPrendre } from './ramassage';
import { comble, elanDe, foulee, sansBesoins } from './triche-etat';
import { type Grille, aUnePorte, caseLibre, coince, coutEn, coutSurPlace, ecartAuMur, gainDuSentier, grilleDe, placeLibre, porteFranchie, porteProche, surGlaceFondue, voieLibre } from './grille';
import { LENTEUR_ENJAMBER, depasse, enjamberDroit } from './enjamber';
import { auPresDe, debuter, etapeOrdre, ordreActif, prochainTravail, transmettre } from './ordres';
import { COTE_CELLULE_BROUILLARD } from '../carte/contrat';
import { guesOuverts } from '../carte/gues';
import { ajouterPlages, contientPlage } from '../modele/masque';
import { SOIF } from './donnees/soif';
import { type Porte, passantDe, portes } from './portes';
import { intention } from './vocation';
import { DT, MINUTES_JOUR, type Monde, RIEN, changer, entrees, heureDeRepos, estVide, froideur, grille, noter, quantite, remplacer, total, vue, mettre } from './monde';
import { abordStock, chargeDe, conteneursDe, deposer, estNourriture, placePour, poidsDe, poserASol, prendre, rationsDe, rationsUnite, sansCouper, stockDe, tasVoisin, tientDansLeSac, solDuStock } from './stocks';
import { outilLegende, userLegende } from './legendes';
import { ardeurDApprenti, attendSonEleve } from './lecons';
import { vitesseOutil, outilDuTravail, outilPour, prendrePourSoi, sansSonOutil, userVraiOutil } from './outils';
import { attendSonOutil } from './outils-attente';
import { type Travail, avantLeFilon, buchesAPrendre, cleLongue, condamne, estInaccessible, estTransport, estUnFeu, raisonBlocage, champAArroser, tousLesTravaux, foyersUtiles, habilete, metierDe, outilDe, ouvrer, reservePour, travailDe, userOutil, cedeAuChamp, champDAbord, choisirTravail, laisseLeChamp, cleDeSciage, lireSciage } from './travaux';

import { etageDuChantier } from './etages';
import { changerDeLieu, lieuVise } from './niveaux-marche';
import { memeSol, solDe, solDuNiveau, versLeNiveau } from './niveaux-grille';
import { laissePour } from './cote';
import { abordDuFour, livrerAuFour, partDuLait, placeAuFour, sansLait, seLanceSeule } from './fours';
import { aideDuMetier, noterOuvrage } from './metiers';
import { fouler } from './sentiers';
import { abordDuSiege, allerAuBain, clarteDuMatin, etudeDe, feuSousVitres, froidSousVitres, passerATable, reveilDuLit, sAttabler, sommeilDuLit, sortirDuBain, tapisDe } from './roles';
import { BAIN } from './donnees/roles';
import { abriDeLHabit, abriDehors, boisDesHabits } from './habits';
import { aFaireDedans, attendreDedans, coutBoueux, effetsDuTemps, effetsVus, froidMouille, fuirLOrage, ouvrageDehors } from './meteo';
import { allerBoire, boireATable, abreuver, boireAuPlusPres, boireLEau, eauPourUnAutre, puiserPourUnAutre, estCruche, geneDeSoif, monterLaSoif, puitsAuPlusVite, remplirLaCruche, santeDeLaSoif, vaPuiser, versLaBoisson } from './soif';

/** Une minute de la vie de chacun : ses besoins, ce qu'il décide, ce qu'il fait. */

export const OISIF: Activite = { genre: 'oisif', etape: 'faire' };
/** Quelqu'un de reposé et nourri. */
export const nouvellePersonne = (q: Pick<Personne, 'id' | 'nom' | 'statut' | 'vocation' | 'metiers' | 'x' | 'y'>): Personne => ({
  id: q.id, nom: q.nom, statut: q.statut, vocation: q.vocation, ordres: [], consignes: [], autonome: q.statut !== 'libre', x: q.x, y: q.y, metiers: q.metiers, porte: {},
  besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, moral: MORAL.depart, regime: [], sante: 1, activite: OISIF, chemin: [],
});

/** Un oisif cherche du travail toutes les cinq minutes. */
const ATTENTE = 5 / 60;
/** On réessaie d'atteindre un endroit inaccessible au bout d'une heure. */
const PAS_AVANT_ESSAI = 60;
/** Un tas ou une réserve hors d'atteinte : on prend ailleurs, et l'on n'y revient que quelques heures plus tard. */
const PAS_AVANT_SOURCE = 300;
/** Dans un champ, on continue d'ouvrer en avançant jusqu'à cette distance de l'endroit exact (m). */
const PORTEE_CHAMP = 6;

const gene = (p: Personne, b: Exclude<Besoin, 'soif'>): number => {
  const { seuil, reste } = GENE[b];
  return 1 - (1 - reste) * Math.max(0, (p.besoins[b] - seuil) / (1 - seuil));
};
/** Part de ses moyens dont dispose une personne, selon ses besoins et sa santé. */
export const vigueur = (p: Personne): number => Math.max(VIGUEUR_MIN, gene(p, 'faim') * gene(p, 'sommeil') * gene(p, 'froid') * gene(p, 'repos') * (p.besoins.soif === undefined ? 1 : geneDeSoif(p)) * (0.4 + 0.6 * p.sante) * (MORAL.effet[0] + (MORAL.effet[1] - MORAL.effet[0]) * p.moral));
/** Mètres d'herbe parcourus par heure. La fatigue pèse moins sur la marche que sur l'ouvrage. L'âge aussi, une fois qu'il compte (`ages.ts`). */
export const allure = (p: Personne): number => (p.alite !== undefined ? A_BOUT.allure : 1) * ALLURE * (p.vie?.marche ?? 1) * Math.sqrt(vigueur(p)) * (1 - (p.mene ? 0 : 1) * (RALENTI_CHARGE * Math.min(CAPACITE_PORTAGE, chargeDe(p.porte) / (p.aDeux ? 2 : 1))) / CAPACITE_PORTAGE);
export const ralentiNeige = (neige: number, cout: number): number => 1 + neige * (cout <= MARCHE.pave ? RALENTI_NEIGE.route : RALENTI_NEIGE.herbe);

export const maisonOu = (m: Pick<Monde, 'etat'>, p: { x: number; y: number }): PlanMaison | null => {
  // Sous une halle, on est dehors : ni chaleur, ni bon sommeil.
  const la = m.etat.maisons.length ? etatDebout(m.etat) : null;
  const h = la && lieuSous(la, p) === 'dedans' ? pieceSous(la, p)?.maison : undefined;
  // Un chantier sans toit n'abrite personne.
  return h && estCouverte(m.etat, h) ? h : null;
};

function bruler(m: Monde, s: Stock, bois: number): void {
  const q = Math.min(bois * boisDuFeuIci(m, s), quantite(s.contenu, 'bois'));
  if (q <= 0) return;
  prendre(m, s, 'bois', q);
  noter(m, 'brule', 'bois', q);
}
const foyers = (m: Monde, maisonId: string): Stock[] => m.sim.stocks.filter((s) => s.genre === 'foyer' && conteneursDe(m.etat).get(s.id)?.maisonId === maisonId);
/** Y a-t-il du feu dans cette maison ? Il ne brûle que s'il fait froid et que quelqu'un est là. */
function chauffer(m: Monde, maisonId: string): number {
  let feu = m.feux.get(maisonId);
  if (feu !== undefined) return feu;
  const s = foyers(m, maisonId).find((x) => quantite(x.contenu, 'bois') > 0);
  // 0 : pas de feu ; 1 : un feu ordinaire ; plus, pour une belle cheminée.
  feu = s ? 1 + effetDuMeuble(conteneursDe(m.etat).get(s.id)?.type, 'chaleur') : 0;
  if (s) bruler(m, s, FEU.bois * (1 - boisDesHabits(m, maisonId)) * (1 - (tapisDe(m, maisonId)?.bois ?? 0)) * DT);
  m.feux.set(maisonId, feu);
  return feu;
}

/** Un feu posé, tel qu'il faut le dessiner. */
export interface Feu {
  /** Meuble qui le porte. */
  objetId: string;
  /** Il flambe ; il a du bois mais ne brûle pas ; il est vide et froid. */
  etat: 'allume' | 'garni' | 'vide';
  /** Bûches gardées près de lui, 0..1. */
  plein: number;
}
/** Les feux bâtis. La même règle que `chauffer` : on ne brûle du bois que par temps froid et si quelqu'un est là, ou s'il s'y chauffe ou y cuit son repas. */
export function feuxDe(m: Monde): Feu[] {
  if (m.sim.seulement) return [];
  const habitees = new Set(froideur(m) >= FROIDEUR_FEU ? m.sim.personnes.flatMap((p) => (p.etage === undefined ? (maisonOu(m, p)?.id ?? demeureEn(m.etat, p)?.id) : undefined) ?? []) : []);
  const chauffees = new Set([...habitees].flatMap((id) => foyers(m, id).find((s) => quantite(s.contenu, 'bois') > 0)?.id ?? []));
  return m.sim.stocks.filter((s) => s.genre === 'foyer').map((s): Feu => {
    const bois = quantite(s.contenu, 'bois');
    const sert = m.sim.personnes.some(({ activite: a }) => a.etape === 'faire' && ((a.genre === 'se_chauffer' && a.de === s.id) || (a.genre === 'manger' && a.meubleId === s.objetId) || feuDeCuisine(m, a.cle) === s.id));
    return { objetId: s.objetId!, etat: sert || (bois > 0 && chauffees.has(s.id)) ? 'allume' : bois > 0 ? 'garni' : 'vide', plein: Math.min(1, bois / FEU.capacite) };
  });
}

/** Sous un toit : le feu réchauffe, les ouvertures restées ouvertes refroidissent, les vitres gardent la chaleur. */
function froidDedans(m: Monde, p: Personne, f: number, feu: number): number {
  const maison = maisonOu(m, p)?.id;
  const n = portes().ouvertesDehors(vue(m), p) + fuiteDuToit(m.sim, maison ?? '') + (murOuvert(m, maison ?? '') ? 1 : 0);
  return feu ? FROID.feu * feu * feuSousVitres(m, maison) * Math.max(0, 1 - n * FROID.perte) + f * n * FROID.ouverture : f * (FROID.toit * froidSousVitres(m, maison) + n * FROID.ouverture);
}

/** La grille où elle marche : la surface et la mine de plain-pied, ou son étage. */
const saGrille = (m: Monde, p: Pick<Personne, 'etage' | 'auNiveau'>): Grille => ((e) => (e === undefined ? grille(m) : grilleDe(m.etat, m.labours, e)))(solDe(p));
const borner = (v: number): number => Math.max(0, Math.min(1, v));
/** Ce que la minute passée a changé pour le corps. */
function subir(m: Monde, p: Personne): Personne {
  if (sansBesoins(m.sim, p)) return comble(p);
  const { genre, etape } = p.activite;
  const dort = genre === 'dormir' && etape === 'faire';
  // Au fond de la mine, on n'est ni dans une maison ni dans une demeure, même s'il y en a une au-dessus.
  const dessous = p.etage !== undefined;
  const maison = dessous ? null : maisonOu(m, p);
  // La roche tient lieu de murs, de toit et de porte.
  const roche = maison || dessous ? undefined : demeureEn(m.etat, p);
  const f = froideur(m);
  const nuit = faitNuit(m.heure);
  // Une hutte : à peine mieux que dehors.
  const abri = dort && !maison && !roche && p.activite.meubleId ? ABRIS[faitDe(m.etat, p.activite.meubleId)?.type ?? ''] : undefined;
  const sommeil = !dort ? SOMMEIL.eveil : !maison && !roche ? -(abri?.sommeil ?? SOMMEIL.dehors) : p.activite.meubleId ? -SOMMEIL.lit * sommeilDuLit(m, p.activite.meubleId) : -SOMMEIL.toit;
  // Le feu de camp : on s'y chauffe un peu.
  const camp = !maison && !roche && genre === 'se_chauffer' && etape === 'faire' ? stockDe(m, p.activite.de) : undefined;
  if (camp) bruler(m, camp, FEU.bois * DT);
  const repos = dort ? REPOS.sommeil : p.chemin.length ? REPOS.marche : etape !== 'faire' ? REPOS.calme : genre === 'travailler' || genre === 'vaquer' ? REPOS.travail : genre === 'souffler' || genre === 'se_laver' || p.activite.siege !== undefined ? REPOS.pause : REPOS.calme;
  const doux = f < FROIDEUR_FEU && (!!maison || !!roche || dessous || !nuit || f < FROID.saisons.printemps + 0.01);
  const froid = doux ? FROID.doux : maison ? froidDedans(m, p, f, f >= FROIDEUR_FEU ? chauffer(m, maison.id) : 0) : roche ? ((c) => (c ? FROID.feu * c : f * FROID.toit * DEMEURE.froid))(f >= FROIDEUR_FEU ? chauffer(m, roche.id) : 0) : dessous ? f * FROID.toit * DEMEURE.froid : camp ? FROID.feu * FEU_DEHORS : f * (nuit ? FROID.nuit : FROID.jour) * (abri?.froid ?? 1);
  // Rien ne brûle là où elle est : un tapis garde un peu de chaleur.
  const tapis = froid > 0 && (maison ?? roche) ? tapisDe(m, (maison ?? roche)!.id)?.froid ?? 0 : 0;
  const b = p.besoins;
  const bien = atoutsDe(m.sim, p.id);
  const besoins = {
    faim: borner(b.faim + (FAIM_PAR_RATION / 24) * (p.vie?.faim ?? 1) * DT),
    sommeil: borner(b.sommeil + sommeil * DT),
    froid: borner(b.froid + (m.sim.meteo ? froidMouille(m, p, froid) : froid) * (froid > 0 ? 1 - bien.abrite : 1) * (froid > 0 && !maison ? 1 - abriDehors(m, p.id) : 1) * (froid > 0 ? (1 - abriDeLHabit(m, p.id)) * (1 - tapis) : 1) * DT),
    repos: borner(b.repos + repos * (repos > 0 ? 1 - bien.endurance : 1) * DT),
    ...(m.sim.soif && { soif: borner(monterLaSoif(m, p)) }),
  };
  // Le répit de qui arrive d'une partie sans besoins.
  if ((m.sim.grace ?? 0) > m.sim.pas) for (const k of ['faim', 'froid'] as const) besoins[k] = Math.min(besoins[k], PLAFOND_REPIT);
  let sante = 0;
  for (const k of ['faim', 'froid', 'sommeil'] as const) if (besoins[k] >= SANTE.bout) sante -= 1 / SANTE.jours[k];
  if (m.sim.soif) sante -= santeDeLaSoif(m, besoins);
  if (sante === 0) sante = (1 + bien.sante + (p.sante < 1 ? effetIci(m.etat, 'sante', p, maison?.id ?? roche?.id ?? null) : 0)) / SANTE.guerison;
  const reste = Math.max(A_BOUT.plancher, borner(p.sante + (sante * DT) / 24));
  const aBoutDeForces = sante < 0 && reste <= A_BOUT.plancher;
  if (p.alite === undefined) return { ...p, besoins, sante: reste, ...(aBoutDeForces && p.statut !== 'libre' && { alite: m.sim.pas }) };
  const { alite, ...debout } = p;
  const remis = reste >= A_BOUT.releve && Math.max(besoins.faim, besoins.froid, besoins.soif ?? 0) < A_BOUT.comble;
  return { ...debout, besoins, sante: reste, ...(!remis && { alite }) };
}

// ───────────── Décider ─────────────

/** Un couple partage tout lit d'au moins un mètre quarante. */
export const litPourDeux = (etat: EtatJeu, id: string): boolean => (MEUBLES[parIdentifiant(etat.meubles).get(id)?.type ?? '']?.l ?? 0) >= LIT_POUR_DEUX;
function lieuDeSommeil(m: Monde, p: Personne): Activite {
  // Les lits sont à la maisonnée : un passant dort dehors.
  if (p.statut === 'libre') return { genre: 'dormir', etape: 'faire' };
  const pris = new Set(m.sim.personnes.filter((q) => q.id !== p.id && q.statut !== 'libre').flatMap(litsPris));
  // Un lit large se partage avec son conjoint.
  const moitie = p.parente?.conjoint !== undefined ? m.sim.personnes.find((q) => q.id === p.parente!.conjoint) : undefined;
  const partage = [moitie?.litReserve, moitie?.lit].find((id) => id !== undefined && litPourDeux(m.etat, id));
  if (partage !== undefined) pris.delete(partage);
  const proche = <T>(liste: readonly T[], ou: (t: T) => { x: number; y: number }): T | undefined => {
    let mieux: T | undefined;
    let d = Infinity;
    for (const t of liste) {
      const q = ou(t);
      const e = Math.hypot(q.x - p.x, q.y - p.y);
      if (e < d) [mieux, d] = [t, e];
    }
    return mieux;
  };
  // Une maison louée à une famille n'offre plus ni lit ni toit.
  const prises = maisonsPrises(m.etat);
  const libre = m.etat.meubles.filter((f) => !(f.maisonId !== null && prises.has(f.maisonId)) && estFait(m.etat, f.id) && MEUBLES[f.type]!.categorie === 'lit' && logementDe(m.etat, f) !== null && !pris.has(f.id) && !estInaccessible(m, `l:${f.id}`));
  // S'il fait froid, un lit près d'un feu garni plutôt que le plus proche.
  const chaudes = froideur(m) >= FROIDEUR_FEU ? new Set(foyersUtiles(m).filter((x) => quantite(x.contenu, 'bois') > 0).map((x) => conteneursDe(m.etat).get(x.id)?.maisonId)) : new Set();
  const estChaud = (f: MeublePose): boolean => chaudes.has(logementDe(m.etat, f)!);
  // Le personnage du joueur n'a pas encore de lit : on lui en laisse un. Celui où l'on dort déjà reste à soi.
  const auJoueur = litPourLeJoueur(m, p, libre, chaudes.size ? estChaud : undefined);
  const lits = auJoueur === undefined ? libre : libre.filter((f) => f.id !== auJoueur);
  const auChaud = lits.filter(estChaud);
  const sien = lits.find((f) => f.id === p.litReserve) ?? lits.find((f) => f.id === (partage ?? p.lit)) ?? lits.find((f) => f.id === p.lit) ?? (moitie ? lits.find((f) => litPourDeux(m.etat, f.id)) : undefined);
  const lit = sien && (!auChaud.length || auChaud.includes(sien)) ? sien : proche(auChaud.length ? auChaud : lits, (f: MeublePose) => poseMonde(m.etat, f));
  if (lit) {
    const { x, y } = poseMonde(m.etat, lit);
    return { genre: 'dormir', etape: 'aller', meubleId: lit.id, lieu: { x, y, portee: 1.4 }, ...versLeNiveau(solDuNiveau(lit.auNiveau)) };
  }
  // À plusieurs, une hutte à soi plutôt que le sol d'une maison ; par grand froid, on préfère quand même un toit et son feu.
  const libres = m.etat.exterieurs.filter((e) => Object.hasOwn(ABRIS, e.type) && estFait(m.etat, e.id) && !pris.has(e.id) && !estInaccessible(m, `l:${e.id}`));
  const hutte = libres.find((e) => e.id === p.lit) ?? proche(libres, (e) => e);
  const enHutte: Activite | null = hutte ? { genre: 'dormir', etape: 'aller', meubleId: hutte.id, lieu: { x: hutte.x, y: hutte.y, portee: rayonGenant(hutte) + 1 } } : null;
  // Seul, sa maison est à lui, même sans lit.
  if (enHutte && froideur(m) < FROIDEUR_FEU && m.sim.personnes.some((q) => q.id !== p.id && q.statut !== 'libre')) return enHutte;
  const toits = m.etat.maisons.filter((h) => !prises.has(h.id) && estCouverte(m.etat, h) && aUnePorte(h) && !estInaccessible(m, `m:${h.id}`));
  const centre = (h: PlanMaison): { x: number; y: number } => centreDeGravite([contoursMonde(h)[Math.max(0, h.pieces.findIndex((q) => !estHalle(h, q.id)))]!]);
  // Par terre aussi, on dort près d'un feu garni plutôt que sous le toit le plus proche : l'étable est à deux pas, mais on y gèle.
  const duFeu = <T extends { id: string }>(l: readonly T[]): readonly T[] => l.filter((x) => chaudes.has(x.id));
  const salles = creuseDe(m.etat).demeures.filter((d) => !estInaccessible(m, `m:${d.id}`));
  const auFeu = duFeu(toits).length + duFeu(salles).length > 0;
  const toit = proche(auFeu ? duFeu(toits) : toits, centre);
  const salle = proche(auFeu ? duFeu(salles) : salles, (d) => d.centre);
  if (salle && (!toit || Math.hypot(salle.centre.x - p.x, salle.centre.y - p.y) < Math.hypot(centre(toit).x - p.x, centre(toit).y - p.y))) return { genre: 'dormir', etape: 'aller', vers: salle.id, lieu: { ...salle.centre, portee: 1 } };
  return toit ? { genre: 'dormir', etape: 'aller', vers: toit.id, lieu: { ...centre(toit), portee: 1 } } : enHutte ?? { genre: 'dormir', etape: 'faire' };
}
/**
 * L'hiver, en route, il lui reste tout juste la santé de rejoindre un feu : il renonce et rentre, il en repartirait plus faible chaque fois. Pas s'il va lui-même vers un feu, ni si aucun
 * ne peut brûler. On compte ce que le froid, la faim et le manque de sommeil lui prendront d'ici là : en attendant qu'il gèle, il serait déjà trop loin.
 */
function renoncerAuFroid(m: Monde, p: Personne): Personne {
  if (m.sim.pas % 5 || p.statut === 'libre' || p.etage !== undefined || froideur(m) < FROIDEUR_FEU || p.activite.genre === 'dormir' || sansBesoins(m.sim, p)) return p;
  const but = enRoute(m, p);
  if (!but) return p;
  const feux: { s: Stock; e: number }[] = [];
  for (const s of m.sim.stocks) {
    const e = Math.hypot(s.x - p.x, s.y - p.y);
    if (s.genre !== 'foyer' || condamne(m, s.id) || (quantite(s.contenu, 'bois') <= RIEN && !travailDe(m, `b:${s.id}`)?.transport)) continue;
    if (aCote(but, s) && Math.hypot(but.x - p.x, but.y - p.y) <= e + ROUTE.pres) return p;
    feux.push({ s, e });
  }
  const proche = feux.sort((a, b) => a.e - b.e)[0];
  if (!proche) return p;
  const tient = (metres: number): boolean => p.sante - coutDuRetour(p, metres) > ROUTE.tenir;
  // À vol d'oiseau, il peut n'en être qu'à cent mètres quand la rivière lui en fait faire trois cents. Chercher le vrai chemin est long : seulement s'il y a de quoi douter.
  if (tient(proche.e * ROUTE.detours) && (m.sim.pas % ROUTE.verifier || tient(proche.e * ROUTE.doute) || tient(retourReel(m, p, proche.s)))) return p;
  const o = ordreActif(p);
  // Parti boire loin de là, il y renonce aussi : il boira chez lui.
  const ailleurs = p.activite.genre === 'boire' && p.activite.etape !== 'faire' && p.besoins.soif! < SOIF_PRESSANTE;
  const q = sansVoyage(promene(p) || ailleurs ? { ...couper(m, p), activite: OISIF } : p);
  return { ...(o ? sansOrdre(q, o.id) : q), refus: { phrase: TROP_FROID, pas: m.sim.pas } };
}
/** Mètres de vrai chemin jusqu'à ce feu, par le gué s'il n'y a que lui ; à vol d'oiseau s'il n'y en a aucun. */
function retourReel(m: Monde, p: Personne, s: Stock): number {
  const r = chercherChemin(grille(m), p, { x: s.x, y: s.y, portee: 1.8 }, (porte) => portes().peutPasser(vue(m), p.id, porte, m.heure), m.climat.neige, { gues: true, loin: true, presse: true });
  m.budget -= r.cases + COUT_RECHERCHE;
  return r.points ? longueurChemin(p, r.points) : Math.hypot(s.x - p.x, s.y - p.y) * ROUTE.detours;
}
/** Ce que `d` mètres de marche dans la neige prendront à sa santé, à partir de ce qu'il a déjà de froid, de faim et de sommeil. En selle, c'est l'affaire de quelques heures. */
function coutDuRetour(p: Personne, d: number): number {
  const jours = d / (ROUTE.neige * (p.mene?.avec === 'selle' ? ROUTE.selle : 1));
  const froid = (SANTE.bout - p.besoins.froid) / (12 * (FROID.jour + FROID.nuit));
  const faim = (SANTE.bout - p.besoins.faim) / FAIM_PAR_RATION + rationsDe(p.porte, false);
  const sommeil = (SANTE.bout - p.besoins.sommeil) / (24 * SOMMEIL.eveil);
  return Math.max(0, jours - froid) / SANTE.jours.froid + Math.max(0, jours - faim) / SANTE.jours.faim + Math.max(0, jours - sommeil) / SANTE.jours.sommeil;
}
const TROP_FROID = 'Trop froid pour aller si loin : retour près du feu.';
/** Où dormir : un lit ou un toit à portée, sinon sur place, plutôt que de rentrer à l'autre bout du pays. */
function coucher(m: Monde, p: Personne): Activite {
  const la = lieuDeSommeil(m, p);
  // L'hiver, hors de tout voyage, dormir dehors l'achèverait : il rentre, tant qu'il tient debout.
  // En route, s'il en est encore assez près pour repartir au matin sans rien y perdre : une nuit dans la neige lui coûtait sa santé, à deux pas de son lit.
  const rentre = froideur(m) >= FROIDEUR_FEU && p.besoins.sommeil < SEUILS.sommeil && !!la.lieu && (!enRoute(m, p) || Math.hypot(la.lieu.x - p.x, la.lieu.y - p.y) <= ROUTE.soir);
  return la.lieu && !rentre && horsDePortee(m, p, la.lieu) ? { genre: 'dormir', etape: 'faire' } : la;
}
/** Il a déjà froid et va dormir près d'un foyer vide, avec du bois à portée : il le garnit d'abord. Il repartait sinon au matin plus transi que la veille. */
function garnirAvantDeDormir(m: Monde, p: Personne): Activite | null {
  if (froideur(m) < FROIDEUR_FEU || p.statut === 'libre' || p.besoins.froid < SEUILS.froidPasse || p.besoins.sommeil >= SANTE.bout || !mainsLibres(p) || (p.vie && petitAide(m, p))) return null;
  const { lieu } = coucher(m, p);
  if (!lieu || !aCote(p, lieu)) return null;
  const la = { ...p, x: lieu.x, y: lieu.y };
  const siens = foyers(m, maisonOu(m, la)?.id ?? demeureEn(m.etat, la)?.id ?? '');
  if (siens.some((s) => quantite(s.contenu, 'bois') > RIEN)) return null;
  for (const s of siens) {
    const t = estInaccessible(m, s.id) ? null : travailDe(m, `b:${s.id}`);
    if (t?.transport) return debuter(t);
  }
  return null;
}
/** Il est en train de le faire : ni son lit, ni sa route, ni un ordre ne l'en détourne. */
const garnitPourLaNuit = (m: Monde, p: Personne): boolean => {
  const foyer = p.activite.genre === 'porter' && p.activite.cle?.startsWith('b:') ? stockDe(m, p.activite.cle.slice(2)) : undefined;
  return !!foyer && aCote(p, foyer) && p.besoins.froid >= SEUILS.froidPasse && p.besoins.sommeil < SANTE.bout && p.besoins.sommeil >= SEUILS_ORDRE.nuit;
};
/**
 * Enfermé, avec un besoin qui presse et rien dedans pour y répondre, ou un ordre qui l'attend dehors : il se fraie une sortie. On n'y regarde que tous les quarts d'heure.
 * Avec tout ce qu'il lui faut dans son enclos, il y reste.
 */
function seFrayer(m: Monde, p: Personne): Activite | null {
  if (m.sim.pas % 15 || p.statut === 'libre' || p.etage !== undefined || p.perche || p.echelle || p.visite || p.mene || p.activite.genre === 'se_frayer' || sansBesoins(m.sim, p) && !ordreActif(p) && !p.voyage) return null;
  const { faim, froid, soif = 0, sommeil } = p.besoins;
  const but = enRoute(m, p) ?? ((o) => (o ? lieuDeLOrdre(m, p, o) : null))(ordreActif(p));
  const refuse = p.refus !== undefined && m.sim.pas - p.refus.pas < 60 && (p.refus.phrase === PHRASES_MOTIF.enferme || p.refus.phrase === RAISONS_PROMENADE.enferme);
  if (Math.max(faim, froid, soif) < EVASION.presse && !but && !refuse) return null;
  if (p.activite.genre === 'dormir' && p.activite.etape === 'faire' && Math.max(faim, froid, soif) < 0.9 && sommeil > SEUILS.reveil) return null;
  const clos = prison(m, p);
  if (!clos) return null;
  const dedans = (la: { x: number; y: number } | null | undefined): boolean => !!la && avecLui(m, clos, la);
  const manque = (faim >= EVASION.presse && !aDesVivres(p) && !dedans(stockDe(m, repas(m, p)?.de))) || (froid >= EVASION.presse && froideur(m) >= FROIDEUR_FEU && !dedans(lieuChaud(m, p)?.lieu)) || (soif >= EVASION.presse && !dedans(versLaBoisson(m, p)));
  if (!manque && !refuse && (!but || dedans(but))) return null;
  const par = issue(m, p, clos);
  return par && { genre: 'se_frayer', etape: 'aller', par: par.par, sortie: par.dehors, reste: par.heures, lieu: { ...par.dedans, portee: 0.75 } };
}
/** Une minute de plus à la fenêtre ou au mur. Le mur est refait quand il sort : il n'a jamais quitté les comptes. */
function passerAuTravers(m: Monde, p: Personne): Personne {
  const a = p.activite;
  if (a.etape !== 'faire') return seRendre(m, p, 'se_frayer');
  if (a.reste! > DT) return { ...p, activite: { ...a, reste: a.reste! - DT } };
  // Chargé pour deux, il ne passerait pas : le lourd reste à ses pieds.
  let { porte } = p;
  for (const [r, q] of entrees(porte)) if (!estNourriture(r)) { poserASol(m, r, q, p.x, p.y); porte = changer(porte, r, -q); }
  const { refus: _refus, ...reste } = p;
  return sansEntame({ ...reste, porte, x: a.sortie!.x, y: a.sortie!.y, chemin: [], activite: OISIF, sorti: { x: p.x, y: p.y, par: a.par! } });
}
function lieuChaud(m: Monde, p: Personne): Activite | null {
  let mieux: Stock | null = null;
  let d = Infinity;
  for (const s of m.sim.stocks) {
    if (s.genre !== 'foyer' || !quantite(s.contenu, 'bois') || condamne(m, s.id)) continue;
    const e = Math.hypot(s.x - p.x, s.y - p.y);
    if (e < d) [mieux, d] = [s, e];
  }
  return mieux && { genre: 'se_chauffer', etape: 'aller', meubleId: mieux.objetId!, de: mieux.id, lieu: { x: mieux.x, y: mieux.y, portee: 1.8 } };
}
/** Il a froid et tous les feux sont vides, mais il y a du bois : en porter à un feu passe avant l'ouvrage. */
function rallumer(m: Monde, p: Personne): Activite | null {
  // Des bûches plein les bras, il les y porte : il gelait sinon devant son foyer vide, son bois sur l'épaule.
  const charge = quantite(p.porte, 'bois') > RIEN;
  if (p.statut === 'libre' || (!charge && !mainsLibres(p))) return null;
  for (const s of m.sim.stocks) {
    const t = s.genre === 'foyer' && !estInaccessible(m, s.id) && !stockHorsDAtteinte(m, s, p) ? travailDe(m, `b:${s.id}`) : null;
    if (t && charge) return { genre: 'porter', etape: 'livrer', cle: t.cle, vers: s.id, ressource: 'bois' };
    if (t?.transport) return debuter(t);
  }
  return null;
}
/** Il a froid et n'a pas de feu, mais un foyer est commandé : le bâtir passe avant l'ouvrage, et même avant un ordre. */
function batirUnFeu(m: Monde, p: Personne): Activite | null {
  if (p.statut === 'libre' || !mainsLibres(p) || (p.vie && petitAide(m, p))) return null;
  for (const c of m.sim.chantiers.filter(estUnFeu)) {
    for (const cle of [`c:${c.id}`, `a:${c.id}`]) {
      const t = travailDe(m, cle);
      if (t && !raisonBlocage(m, t, p.id)) return debuter(t);
    }
  }
  return null;
}
/** Il est déjà en train de se faire du feu. */
const porteAuFeu = (m: Monde, p: Personne): boolean => {
  const { genre, cle } = p.activite;
  if ((genre !== 'porter' && genre !== 'travailler') || !cle) return false;
  return cle.startsWith('b:') || ((cle[0] === 'c' || cle[0] === 'a') && m.sim.chantiers.some((c) => c.id === cle.slice(2) && estUnFeu(c)));
};
/** L'eau va manquer : le puits commandé d'abord (`soif.ts`), et les pierres qu'il demande. */
function creuserLePuits(m: Monde, p: Personne): Activite | null {
  if (p.vie && interditParLAge(m, p, { genre: 'batir' })) return null;
  for (const cle of mainsLibres(p) && m.sim.pas % 5 === 0 ? puitsAuPlusVite(m, p) : []) {
    const t = travailDe(m, cle);
    if (t && !raisonBlocage(m, t, p.id)) return debuter(t);
  }
  return null;
}
/** Il est déjà à ce puits. */
const vaAuPuits = (m: Monde, p: Personne): boolean => {
  const { genre, cle } = p.activite;
  return (genre === 'porter' || genre === 'travailler') && cle !== undefined && puitsAuPlusVite(m, p).includes(cle);
};
/** Un feu où cuisiner, pas trop loin de la réserve. */
function feuPour(m: Monde, de: { x: number; y: number }): Stock | null {
  let mieux: Stock | null = null;
  let d: number = CUISINE.distance;
  for (const s of m.sim.stocks) {
    if (s.genre !== 'foyer' || quantite(s.contenu, 'bois') < CUISINE.bois || estInaccessible(m, s.id)) continue;
    const e = Math.hypot(s.x - de.x, s.y - de.y);
    if (e < d) [mieux, d] = [s, e];
  }
  return mieux;
}
const aCuire = (s: Stock): boolean => entrees(s.contenu).some(([r]) => rationsUnite(r, true) > rationsUnite(r, false));
const PAS_A_LUI = 1e6;
/** Où manger : ce qu'on porte, sinon la réserve de nourriture la plus proche ; et le feu où cuisiner, s'il y en a un. */
const repas = (m: Monde, p: Personne, voyage = false): Activite | null => choisirRepas(m, p, voyage).a;
/** `a` : le repas. `pres` : ce qui se mange le plus près de lui, choisi ou non ; c'est lui qui dit QUAND manger, pour qu'un meilleur choix ne reporte jamais le repas. */
function choisirRepas(m: Monde, p: Personne, voyage: boolean): { a: Activite | null; pres?: Stock } {
  // Les réserves sont au joueur : les autres familles auront les leurs (étape 4).
  if (p.statut === 'libre') return { a: null };
  const plat = platPour(m, p);
  // En route, ou au loin avec ses vivres, on ne rentre pas pour un plat : seulement pour de quoi repartir.
  if (plat && !horsDePortee(m, p, plat) && (!(voyage || (p.vivres && aDesVivres(p))) || aCote(p, plat))) return { a: { genre: 'manger', etape: 'aller', de: plat.id } };
  if (rationsDe(p.porte, false) >= RATIONS_MIN_REPAS) return { a: { genre: 'manger', etape: 'aller' } };
  let mieux: Stock | null = null;
  let feu: Stock | null = null;
  let pres: Stock | undefined;
  let [d, dPres] = [Infinity, Infinity];
  const part = partDuLait(m, p);
  for (const s of m.sim.stocks) {
    // Ce qui n'est pas à lui compte comme très loin : il n'y mange que s'il n'a rien d'autre. Un besoin ne tue personne parce qu'une zone est mal peinte.
    const e = Math.hypot(s.x - p.x, s.y - p.y) + (m.sim.terres && !peutSeServir(m, p, s) ? PAS_A_LUI : 0);
    // La distance d'abord : c'est ce qui se lit le plus vite.
    if (!(e < d) || s.genre === 'foyer' || !entrees(s.contenu).some(([r]) => estNourriture(r)) || passeSonTour(m, p, s) || herbesPendues(m, s)) continue;
    const f = aCuire(s) ? feuPour(m, s) : null;
    // La marche jusqu'au feu compte : sans elle, de la farine un pas plus près que le pain envoyait cuire à l'autre bout de la cour.
    const total = f ? e + Math.hypot(f.x - s.x, f.y - s.y) : e;
    if (!(total < d || e < dPres) || rationsDe(sansLait(s.contenu, part), !!f) < RATIONS_MIN_REPAS) continue;
    if (e < dPres) [pres, dPres] = [s, e];
    if (total < d) [mieux, feu, d] = [s, f, total];
  }
  return { a: mieux && { genre: 'manger', etape: 'aller', de: mieux.id, ...(feu && { vers: feu.id }) }, ...(pres && { pres }) };
}
/** Compose un repas : plusieurs aliments si possible, d'abord ceux que l'on n'a pas mangés dernièrement. */
export function composer(contenu: Contenu, rations: number, feu: boolean, regime: readonly IdRessource[]): Contenu {
  const recents = new Set(regime.slice(-REPAS_VARIE.melange));
  const choix = (Object.keys(NOURRITURE) as IdRessource[]).filter((r) => quantite(contenu, r) > RIEN && rationsUnite(r, feu) > 0);
  choix.sort((a, b) => Number(recents.has(a)) - Number(recents.has(b)));
  let pris: Contenu = {};
  let reste = rations;
  // Le lait sert surtout à peindre, et s'achète cher : on n'en boit que s'il n'y a pas assez d'autre chose.
  const varies = choix.filter((r) => r !== 'lait');
  for (const [i, r] of varies.entries()) {
    if (reste <= RIEN) break;
    const parts = Math.max(1, Math.min(REPAS_VARIE.melange, varies.length) - i);
    const q = Math.min(quantite(contenu, r), reste / parts / rationsUnite(r, feu));
    pris = changer(pris, r, q);
    reste -= q * rationsUnite(r, feu);
  }
  // Un aliment manquait : les autres complètent.
  for (const r of [...varies, ...choix.filter((x) => x === 'lait')]) {
    const q = Math.min(quantite(contenu, r) - quantite(pris, r), reste / rationsUnite(r, feu));
    if (reste <= RIEN || q <= RIEN) continue;
    pris = changer(pris, r, q);
    reste -= q * rationsUnite(r, feu);
  }
  return pris;
}

/**
 * Loin de chez lui et sans ouvrage, ou presque à court des vivres qu'on lui a fait prendre, il rentre à temps. Pas en plein voyage, ni pendant qu'il
 * s'arrête là où on l'a envoyé ; celui qui travaille au loin sans vivres rentre comme avant, quand il a faim.
 */
function rentrerATemps(m: Monde, p: Personne): Activite | null {
  if (m.sim.pas % 5 || p.statut === 'libre' || p.activite.halte || p.etage !== undefined || ((p.activite.cle ?? p.activite.ordre) !== undefined && !p.vivres) || enRoute(m, p)) return null;
  const { vivres: _vivres, ...q } = p;
  const r = repas(m, { ...q, porte: {} });
  const s = r && stockDe(m, r.de);
  return s && tempsDeRentrer(m, p, s) ? r : null;
}
/** La faim ne réveille que s'il y a de quoi manger à portée : de loin, on ne rentre pas en pleine nuit, on se rendormirait aussitôt. */
function mangeraitIci(m: Monde, p: Personne): boolean {
  const r = repas(m, p);
  const ou = r && stockDe(m, r.de);
  return !!r && (!ou || aDesVivres(p) || !horsDePortee(m, p, ou));
}
/** À ce point, la soif ne peut plus attendre que l'on soit au chaud. */
const SOIF_PRESSANTE = 0.9;
/** Peut-il s'occuper des autres, et être auprès de lui à temps ? */
function peutVeiller(m: Monde, q: Personne, p: Personne): boolean {
  if (q.id === p.id || q.statut === 'libre' || q.alite !== undefined || q.etage !== undefined || p.etage !== undefined || q.visite || q.venue || q.etal || (q.vie && petitAide(m, q))) return false;
  return (Math.hypot(q.x - p.x, q.y - p.y) * ROUTE.detours * ralentiNeige(m.climat.neige, 1)) / allure(q) <= A_BOUT.secours;
}
const leVeille = (q: Personne, p: Personne): boolean => q.activite.genre === 'veiller' && q.activite.vers === p.id;
/** Quelqu'un s'occupe-t-il de lui ? Alors il reste couché, et on lui apporte tout. Trois heures à bout d'un besoin sans voir venir personne : il se débrouille. */
function estSoigne(m: Monde, p: Personne): boolean {
  if (m.sim.personnes.some((q) => leVeille(q, p) || (q.alite === undefined && garnitPourUnAlite(m, q)))) return true;
  const aides = m.sim.personnes.filter((q) => peutVeiller(m, q, p));
  if (!aides.length) return false;
  // Quelqu'un de réveillé a de quoi l'aider à cet instant : il vient.
  if (aides.some((q) => q.activite.genre !== 'dormir' && secourir(m, q))) return true;
  const { faim, froid, soif = 0 } = p.besoins;
  return m.sim.pas - p.alite! < A_BOUT.secours * 60 || Math.max(faim, froid, soif) < A_BOUT.urgent;
}
/** Le foyer vide de la maison où quelqu'un garde le lit : le garnir passe avant l'ouvrage. */
const foyersDesAlites = (m: Monde): Stock[] => (froideur(m) < FROIDEUR_FEU ? [] : m.sim.personnes.flatMap((p) => {
  const chez = p.alite === undefined ? undefined : maisonOu(m, p)?.id ?? demeureEn(m.etat, p)?.id;
  const l = chez === undefined ? [] : foyers(m, chez);
  return l.some((s) => quantite(s.contenu, 'bois') > RIEN) ? [] : l;
}));
const garnitPourUnAlite = (m: Monde, p: Personne): boolean => p.activite.genre === 'porter' && !!p.activite.cle?.startsWith('b:') && foyersDesAlites(m).some((s) => `b:${s.id}` === p.activite.cle);
/** Quelqu'un garde le lit : lui porter à boire, à manger, et garnir son feu passent avant l'ouvrage et avant les ordres. Un seul à la fois pour chaque chose. */
function secourir(m: Monde, p: Personne): Activite | null {
  if (p.activite.genre === 'veiller' || p.statut === 'libre' || p.mene) return null;
  for (const q of m.sim.personnes) {
    if (q.alite === undefined || !peutVeiller(m, p, q)) continue;
    const pris = (soin: 'manger' | 'boire'): boolean => m.sim.personnes.some((x) => leVeille(x, q) && x.activite.soin === soin);
    if ((q.besoins.soif ?? 0) >= A_BOUT.comble && !pris('boire')) {
      const a = eauPourUnAutre(m, p);
      if (a) return { genre: 'veiller', etape: 'aller', soin: 'boire', vers: q.id, de: a.de!, lieu: a.lieu! };
    }
    if (!mainsLibres(p)) continue;
    for (const s of foyersDesAlites(m)) {
      const cle = `b:${s.id}`;
      const t = estInaccessible(m, s.id) || stockHorsDAtteinte(m, s, p) || m.sim.personnes.some((x) => x.id !== p.id && x.activite.cle === cle) ? null : travailDe(m, cle);
      if (t?.transport) return debuter(t);
    }
    if (q.besoins.faim >= A_BOUT.comble && !pris('manger')) {
      const r = repas(m, { ...p, porte: {} });
      const s = r && stockDe(m, r.de);
      if (s && !estInaccessible(m, s.id)) return { genre: 'veiller', etape: 'aller', soin: 'manger', vers: q.id, de: s.id };
    }
  }
  return null;
}
/** Une minute auprès de quelqu'un : aller prendre, puis lui porter. Ce qu'il porte est compté dans ses mains, jusqu'à ce que l'autre l'avale. */
function veiller(m: Monde, p: Personne): Personne {
  const a = p.activite;
  const rien: Personne = { ...p, activite: OISIF, chemin: [] };
  const q = m.sim.personnes.find((x) => x.id === a.vers);
  if (q?.alite === undefined) return rien;
  if (a.etape === 'aller') {
    const s = a.soin === 'manger' ? stockDe(m, a.de) : undefined;
    if (a.soin === 'manger' ? !s : !a.lieu) return rien;
    const r = rejoindre(m, p, s ? abordStock(m.etat, s) : a.lieu!);
    if (r.ou === 'impossible') return renoncer(m, p, s ? s.id : `eau:${a.lieu!.x},${a.lieu!.y}`, r.motif);
    if (r.ou === 'route') return r.p;
    if (!s) return puiserPourUnAutre(m, a.de!) ? { ...p, activite: { ...a, etape: 'livrer' } } : rien;
    const pris = composer(sansLait(s.contenu, partDuLait(m, q)), Math.min(RATIONS_MAX_REPAS, q.besoins.faim / FAIM_PAR_RATION), false, q.regime);
    if (!entrees(pris).length) return rien;
    let { porte } = p;
    for (const [x, n] of entrees(pris)) { prendre(m, stockDe(m, s.id)!, x, n); porte = changer(porte, x, n); }
    return { ...p, porte, activite: { ...a, etape: 'livrer', repas: pris } };
  }
  const r = rejoindre(m, p, { x: q.x, y: q.y, portee: 1.6 });
  if (r.ou === 'impossible') return renoncer(m, p, `p:${q.id}`, r.motif);
  if (r.ou === 'route') return r.p;
  if (a.soin === 'boire') { remplacer(m.sim.personnes, abreuver(q)); return rien; }
  let [porte, sienne] = [p.porte, q.porte];
  for (const [x, n] of entrees(a.repas ?? {})) { const v = Math.min(n, quantite(porte, x)); porte = changer(porte, x, -v); sienne = changer(sienne, x, v); }
  const { activite, chemin } = q;
  remplacer(m.sim.personnes, { ...avaler(m, { ...q, porte: sienne }, a.repas ?? {}, false), activite, chemin });
  return { ...rien, porte };
}
/** Rien en réserve : à bout et seul, il va ramasser lui-même, au plus près et en saison, de quoi manger ou un peu de bois. Juste de quoi tenir : quelques poignées. */
function ramasserPourVivre(m: Monde, quoi: 'faim' | 'froid', p: Personne): Activite | null {
  if (!mainsLibres(p)) return null;
  const etat = vue(m);
  const bons = (Object.keys(GLANAGE) as (keyof typeof GLANAGE)[]).filter((r) => (quoi === 'froid' ? r === 'bois' : estNourriture(r) && rationsUnite(r, false) > 0));
  const commencee = m.sim.taches.find((t) => t.genre === 'glaner' && t.pour === p.id && bons.some((r) => quantite(t.produit, r) > 0));
  const aller = (id: string): Activite | null => { const t = travailDe(m, `t:${id}`); return t && !estInaccessible(m, t.cle) ? debuter(t) : null; };
  if (commencee) return aller(commencee.id);
  if (m.sim.pas % 30) return null;
  // Un autre à bout y est déjà : chacun le sien, on ne se prend pas la place.
  const pris = new Set(m.sim.taches.flatMap((t) => (t.genre === 'glaner' && t.pour !== undefined && t.pour !== p.id ? [t.sauvageId ?? `${t.x},${t.y}`] : [])));
  const endroits = bons.flatMap((r) => { const ou = trouverOu(etat, r, pris); return ou ? [{ r, ou, d: Math.hypot(ou.x - p.x, ou.y - p.y) }] : []; }).sort((a, b) => a.d - b.d);
  for (const { r, ou } of endroits) {
    const n = preparer(etat, { genre: 'glaner', ressource: r, point: { x: ou.x, y: ou.y }, quantite: A_BOUT.poignees, ...('sauvageId' in ou.cible && { sauvageId: ou.cible.sauvageId }) });
    if ('raison' in n || m.sim.taches.some((t) => memeObjet(t, n) && t.pour !== undefined && t.pour !== p.id)) continue;
    // Le premier venu, à portée de main : il ne trie ni ne remplit de panier.
    return aller(ajouterTache(m, { ...n, heures: n.heures * A_BOUT.hate }, 3, p.id));
  }
  return null;
}
const ramassePourVivre = (m: Monde, p: Personne): boolean => p.activite.genre === 'travailler' && m.sim.taches.some((t) => t.genre === 'glaner' && t.pour === p.id && p.activite.cle === `t:${t.id}`);
/**
 * À bout, il garde le lit. Seul, il se traîne au plus près pour ce qui presse le plus, manger, boire ou se chauffer, puis se recouche : ni ordre ni ouvrage. Null : il continue ce qu'il fait.
 * `undefined` : ce qui lui manque n'est nulle part à portée ; il vit alors comme avant, au quart de ses moyens, car rester couché ne l'en sortirait jamais.
 */
function garderLeLit(m: Monde, p: Personne): Activite | null | undefined {
  const { genre, etape } = p.activite;
  // Ce qu'il a commencé, il le finit : à hésiter d'une minute à l'autre, il n'arriverait jamais.
  if (genre === 'manger' || genre === 'boire' || genre === 'se_frayer' || (genre === 'dormir' && etape === 'aller') || (ramassePourVivre(m, p) && (p.besoins.soif ?? 0) < SANTE.bout)) return null;
  const { faim, froid, soif = 0 } = p.besoins;
  const couche = genre === 'dormir' && etape === 'faire';
  if (porteAuFeu(m, p) && froid >= SEUILS.froidPasse) return null;
  const affame = Math.max(faim, soif) >= SANTE.bout;
  if (genre === 'se_chauffer' && froid >= (affame ? A_BOUT.urgent : SEUILS.froidPasse) && quantite(stockDe(m, p.activite.de)?.contenu ?? {}, 'bois') > RIEN) return null;
  if (!estSoigne(m, p)) {
    // Bientôt remis, il se lève plus volontiers.
    const seuil = couche && p.sante < A_BOUT.releve ? A_BOUT.urgent : A_BOUT.comble;
    const chez = maisonOu(m, p)?.id ?? demeureEn(m.etat, p)?.id;
    // Un feu garni dans sa maison le réchauffe jusque dans son lit.
    const auChaud = froideur(m) < FROIDEUR_FEU || (chez !== undefined && foyers(m, chez).some((s) => quantite(s.contenu, 'bois') > RIEN));
    const presse = ([['soif', soif], ['faim', faim], ['froid', auChaud ? 0 : froid]] as const).filter(([, v]) => v >= seuil).sort((a, b) => b[1] - a[1]);
    for (const [quoi] of presse) {
      const a = quoi === 'soif' ? boireAuPlusPres(m, p) : quoi === 'faim' ? repas(m, p) ?? ramasserPourVivre(m, quoi, p) : lieuChaud(m, p) ?? rallumer(m, p) ?? batirUnFeu(m, p) ?? (m.sim.stocks.some((s) => s.genre === 'foyer') ? ramasserPourVivre(m, quoi, p) : null);
      if (a) return a.cle !== undefined && a.cle === p.activite.cle ? null : a;
    }
    if (presse.length) return undefined;
  }
  if (genre === 'dormir') return null;
  const lit = garnirAvantDeDormir(m, p) ?? coucher(m, p);
  // Son lit est dans une autre maison, sans feu ou loin : là où il fait chaud, il se couche par terre.
  const ici = maisonOu(m, p);
  return ici && lit.lieu && froideur(m) >= FROIDEUR_FEU && maisonOu(m, lit.lieu)?.id !== ici.id && foyers(m, ici.id).some((s) => quantite(s.contenu, 'bois') > RIEN) ? { genre: 'dormir', etape: 'faire', vers: ici.id } : lit;
}
/** Un besoin qui passe avant l'ouvrage. Null : continuer ce qu'on fait. */
function decider(m: Monde, p: Personne): Activite | null {
  const ordre = ordreActif(p);
  // Le joueur traite avec le marchand : comme sous un ordre, un petit creux attend.
  const traite = p.id === ID_JOUEUR && p.activite.halte === true && (p.activite.reste ?? 0) > HALTE_ORDRE;
  const s = ordre || traite ? SEUILS_ORDRE : SEUILS;
  const { genre } = p.activite;
  const { faim, sommeil, froid, repos } = p.besoins;
  // Le feu au toit : on lâche tout, même le sommeil. Sauf un joueur que l'on mène ailleurs du doigt.
  const alarme = promene(p) || (p.vie && petitAide(m, p)) ? null : appelAuFeu(m, p);
  if (alarme && !estInaccessible(m, alarme.cle)) return p.activite.cle === alarme.cle ? null : { genre: 'travailler', etape: 'aller', cle: alarme.cle };
  const nuit = heureDeRepos(m);
  const tard = sommeil >= s.sommeil || (nuit && sommeil >= (ordre || traite ? SEUILS_ORDRE.nuit : SEUILS.sommeilNuit));
  // L'hiver, loin de son feu et sa route finie, il n'attend pas d'être transi : il y rentre, de nuit s'il le faut.
  const feuLointain = froideur(m) >= FROIDEUR_FEU && !p.activite.halte && p.activite.cle === undefined && !enRoute(m, p) ? lieuChaud(m, p) : null;
  // Il vient de renoncer à sa route : ce n'est pas le moment de s'attarder.
  const renonce = p.refus?.phrase === TROP_FROID && m.sim.pas - p.refus.pas < 3 * MINUTES_JOUR;
  // Une heure au plus et son lit est prêt : il finit avant de se coucher, plutôt que de dormir par terre à côté.
  const sonLit = tard ? finirSonLit(m, p) : undefined;
  const versSonFeu = feuLointain && (renonce ? !aCote(p, feuLointain.lieu!) : horsDePortee(m, p, feuLointain.lieu!)) && !porteAuFeu(m, p) ? feuLointain : null;
  const dormirIci = tard && sonLit === undefined && (!versSonFeu || sommeil >= SEUILS.sommeil);
  // Il rentre manger de très loin : il dort et boit en chemin.
  if (genre === 'manger' && rentreManger(m, p)) return dormirIci ? coucher(m, p) : faim >= SEUILS.faim && aDesVivres(p) ? { genre: 'manger', etape: 'aller' } : m.sim.soif ? allerBoire(m, p, true, SOIF.retour) : null;
  // À bout de soif, aller remplir la cruche, c'est aller boire : le froid ne le ramène pas en chemin, il n'y arriverait jamais.
  if (genre === 'manger' || genre === 'boire' || genre === 'se_laver' || genre === 'se_frayer' || (vaPuiser(m, p) && p.besoins.soif! >= SOIF_PRESSANTE)) return null;
  const heureDeRepas = REPAS.some(([a, b]) => m.heure >= a && m.heure < b);
  if (genre === 'dormir') {
    const force = !!ordre && p.activite.ordre === ordre.id;
    const appele = !!ordre && !force && sommeil < (nuit ? SEUILS_ORDRE.reveilNuit : SEUILS_ORDRE.reveil);
    const reveil = sommeil <= 0.02 || appele || (!nuit && !force && sommeil < SEUILS.reveil) || (faim >= 0.9 && sommeil < 0.6 && mangeraitIci(m, p));
    return reveil ? OISIF : null;
  }
  const garnit = garnitPourLaNuit(m, p);
  if (sommeil >= s.sommeil && !garnit) return garnirAvantDeDormir(m, p) ?? coucher(m, p);
  if (faim >= s.faim || (!ordre && !traite && heureDeRepas && faim >= SEUILS.repas)) {
    const route = enRoute(m, p);
    const { a: r, pres: ou }: ReturnType<typeof choisirRepas> = route && aDesVivres(p) ? { a: { genre: 'manger', etape: 'aller' } } : choisirRepas(m, p, !!route);
    if (r && (!route || !ou || aCote(p, ou) || vautLeRetour(p, route, ou)) && (faim >= s.faim || !ou || faim >= SEUILS.repas + Math.hypot(ou.x - p.x, ou.y - p.y) / DISTANCE_REPAS)) return r;
  }
  const envoye = promene(p) || p.voyage !== undefined;
  const eau = m.sim.soif && !(traite && (p.besoins.soif ?? 0) < SOIF_PRESSANTE) ? allerBoire(m, p, envoye) : null;
  // Il gèle : il boira chez lui, ou tout près d'ici, plutôt que de s'éloigner encore de son feu pour une rive.
  const gele = froideur(m) >= FROIDEUR_FEU && froid >= SANTE.bout && p.besoins.soif! < SOIF_PRESSANTE && !enRoute(m, p) && lieuChaud(m, p) !== null;
  // Et il finit de se chauffer avant de ressortir : sans quoi il irait du feu à l'eau sans fin, toujours aussi transi et assoiffé.
  const seChauffe = genre === 'se_chauffer' && p.activite.etape === 'faire' && froid >= SEUILS.froidPasse && p.besoins.soif! < SOIF_PRESSANTE && quantite(stockDe(m, p.activite.de)?.contenu ?? {}, 'bois') > RIEN;
  if (eau && !seChauffe && !(gele && eau.lieu && !aCote(p, eau.lieu))) return eau;
  // Quelqu'un est à bout : on s'en occupe avant de se coucher et avant tout ouvrage.
  if (genre === 'veiller' || garnitPourUnAlite(m, p)) return null;
  const secours = froid < s.froid ? secourir(m, p) : null;
  if (secours) return secours;
  if (dormirIci && !garnit) return (nuit && !ordre && !envoye && m.sim.roles ? allerAuBain(m, p) : null) ?? garnirAvantDeDormir(m, p) ?? coucher(m, p);
  const chez = sansBesoins(m.sim, p) ? null : rentrerATemps(m, p);
  if (chez) return chez;
  if (versSonFeu && genre !== 'se_chauffer' && (tard || froid >= SEUILS.froidPasse)) return versSonFeu;
  if (genre === 'se_chauffer') return froid < SEUILS.froidPasse || !quantite(stockDe(m, p.activite.de)?.contenu ?? {}, 'bois') ? OISIF : null;
  if (froid >= s.froid && !porteAuFeu(m, p)) {
    const feu = lieuChaud(m, p);
    // En route : le feu d'à côté, ou il continue ; il ne fait pas demi-tour pour bâtir ni garnir un foyer.
    const r = feu && !aCote(p, feu.lieu!) && enRoute(m, p) ? null : feu ?? (envoye ? null : rallumer(m, p) ?? batirUnFeu(m, p));
    if (r) return r;
  }
  if (genre === 'souffler') return repos < SEUILS.reposPasse ? OISIF : null;
  if (repos >= s.repos) return { genre: 'souffler', etape: 'faire' };
  if (sonLit !== undefined) return sonLit;
  // L'eau va manquer et un puits est commandé : le creuser passe avant l'ouvrage, et même avant un ordre ; pas avant le sommeil ni le feu.
  return m.sim.soif && !envoye && !porteAuFeu(m, p) && !vaAuPuits(m, p) ? creuserLePuits(m, p) : null;
}

// ───────────── Marcher ─────────────

/** Porte que quelqu'un d'autre est en train de franchir, là devant : on attend son tour. */
function doitAttendre(m: Monde, p: Personne): boolean {
  if ((p.file ?? 0) >= FOULE.attente) return false;
  let passe: Personne | undefined;
  for (const q of m.sim.personnes) if (q.passage !== undefined && q.passage !== p.passage && q.chemin.length > 0 && q.id !== p.id && Math.hypot(q.x - p.x, q.y - p.y) < 2.5) { passe = q; break; }
  if (!passe) return false;
  const la = porteProche(grille(m), p, 1.6);
  return la?.porte.ouvertureId === passe.passage && p.chemin.some((q) => Math.hypot(q.x - la!.centre.x, q.y - la!.centre.y) < 0.05);
}
/** Le personnage du joueur découvre la carte autour de lui. Ce qui est découvert le reste. */
function leverLaBrume(m: Monde, p: Vec): void {
  const carte = m.etat.carte!;
  const c = COTE_CELLULE_BROUILLARD;
  const { decouvert } = carte;
  const plages = new Map<number, readonly number[]>();
  for (let y = Math.max(0, Math.floor((p.y - VUE_EN_MARCHE) / c)); y < decouvert.hauteur && y * c < p.y + VUE_EN_MARCHE; y++) {
    const dx = Math.sqrt(Math.max(0, VUE_EN_MARCHE ** 2 - ((y + 0.5) * c - p.y) ** 2));
    const [x0, x1] = [Math.max(0, Math.ceil((p.x - dx) / c - 0.5)), Math.min(decouvert.largeur, Math.floor((p.x + dx) / c - 0.5) + 1)];
    if (dx && x1 > x0 && !contientPlage(decouvert, y, x0, x1)) plages.set(y, [x0, x1]);
  }
  if (plages.size) m.etat = { ...m.etat, carte: { ...carte, decouvert: ajouterPlages(decouvert, plages) } };
}
/** Le mètre où il marche, quand la terre colle. */
const embourber = (g: Grille, p: Personne, ici: Vec, cout: number): number => coutBoueux(cout, gainDuSentier(g, ici), trainDe(p) === 'roues', MARCHE.pave);
/** Avance d'une minute le long de son chemin. Un obstacle tout neuf efface le chemin : on en cherchera un autre. */
export function marcher(m: Monde, p: Personne): Personne {
  if (doitAttendre(m, p)) return { ...p, file: (p.file ?? 0) + 1 };
  const g = saGrille(m, p);
  const dessous = p.etage !== undefined;
  const neige = dessous ? 0 : m.climat.neige;
  const boue = !dessous && effetsDuTemps(m).boue;
  // Parti en cours de minute, il n'a que ce qu'il en restait.
  let reste = allure(p) * foulee(m.sim, p) * DT * (1 - (p.entame ?? 0));
  let ici = { x: p.x, y: p.y };
  let n = 0;
  let metres = p.metres ?? 0;
  const { file: _file, entame: _entame, ...libre } = p;
  const finir = (chemin: readonly Vec[]): Personne => dessous ? { ...libre, ...ici, metres: metres % 1000, chemin } : tracerSillage(m, p, { ...libre, ...ici, metres: metres % 1000, chemin }, p.chemin.slice(0, n));
  const arreter = (): Personne => finir([]);
  while (reste > RIEN && n < p.chemin.length) {
    const q = p.chemin[n]!;
    const d = Math.hypot(q.x - ici.x, q.y - ici.y);
    const cout0 = coutSurPlace(g, ici) || 1;
    const cout = boue ? embourber(g, p, ici, cout0) : cout0;
    const portee = reste / (cout * ralentiNeige(neige, cout) * (p.enjambe && depasse(g, ici, q, p.chemin[n + 1]) !== null ? LENTEUR_ENJAMBER : 1) * (p.mene ? lenteur(m.sim, p, cout) : 1));
    const la = d <= portee;
    const suivant = la ? { x: q.x, y: q.y } : { x: ici.x + ((q.x - ici.x) * portee) / d, y: ici.y + ((q.y - ici.y) * portee) / d };
    // Le trait entier est libre : son début l'est aussi, même s'il effleure le bout d'un mur.
    if (!coutSurPlace(g, suivant) || (!voieLibre(g, ici, suivant, true, p.enjambe) && !voieLibre(g, ici, q, true, p.enjambe))) return arreter();
    // Une porte barrée depuis qu'il a choisi son chemin.
    const porte = porteFranchie(g, ici, suivant);
    if (porte && !portes().peutPasser(vue(m), p.id, porte, m.heure)) return arreter();
    if (!dessous) marquerPas(m, { ...p, ...suivant }, ici);
    if (m.sim.sentiers && !dessous) fouler(m, p, ici, suivant);
    metres += Math.hypot(suivant.x - ici.x, suivant.y - ici.y);
    ici = suivant;
    if (!la) break;
    reste -= (d * reste) / Math.max(portee, 1e-12);
    n++;
  }
  if (p.statut === 'joueur' && !dessous) leverLaBrume(m, ici);
  return finir(n ? p.chemin.slice(n) : p.chemin);
}
/** Où elle en est à cet instant, entre deux minutes ; le reste de son chemin ; et les mètres faits depuis la dernière minute. */
export function avancee(etat: EtatJeu, m: Pick<Monde, 'climat'>, p: Personne): { ou: Vec; reste: readonly Vec[]; metres: number } {
  const minute = etat.horloge.heure * 60;
  // Elle attend devant une porte : elle ne glisse pas.
  let reste = (p.file ?? 0) > 0 || p.perche || (p.id === ID_JOUEUR && remiseEnCours(etat.simulation?.personnes ?? [])) ? 0 : allure(p) * foulee(etat.simulation, p) * DT * Math.max(0, minute - Math.floor(minute + 1e-6) - (p.entame ?? 0));
  let ou: Vec = { x: p.x, y: p.y };
  let metres = 0;
  const ici = solDe(p);
  const g = p.chemin.length ? grilleDe(etat, undefined, ici) : null;
  const boue = !!g && ici === undefined && effetsVus(etat).boue;
  for (const [i, q] of p.chemin.entries()) {
    const d = Math.hypot(q.x - ou.x, q.y - ou.y);
    const cout0 = coutSurPlace(g!, ou) || 1;
    const cout = boue ? embourber(g!, p, ou, cout0) : cout0;
    const portee = reste / (cout * ralentiNeige(ici === undefined ? m.climat.neige : 0, cout) * (p.enjambe && depasse(g!, ou, q, p.chemin[i + 1]) !== null ? LENTEUR_ENJAMBER : 1) * (p.mene ? lenteur(etat.simulation!, p, cout) : 1));
    if (d > portee) return { ou: { x: ou.x + ((q.x - ou.x) * portee) / d, y: ou.y + ((q.y - ou.y) * portee) / d }, reste: p.chemin.slice(i), metres: metres + portee };
    ou = q;
    metres += d;
    reste -= portee > 0 ? (d * reste) / portee : 0;
  }
  return { ou, reste: [], metres };
}

/** Ouvre la porte devant soi et la referme derrière : elle suit alors de nouveau l'habitude de la maison. */
export function tenirPorte(m: Monde, p: Personne): Personne {
  if (!m.etat.maisons.length && !m.etat.enceintes?.length && !m.etat.traces.length && p.passage === undefined) return p;
  // On ne l'ouvre que pour la franchir : son milieu est sur le chemin. Un peu à l'avance, car un pas fait plus d'un demi-mètre. On la lâche une fois assez loin.
  const g = saGrille(m, p);
  const la = porteProche(g, p, 1.3, (_id, centre) => p.chemin.some((q) => Math.hypot(q.x - centre.x, q.y - centre.y) < 0.05)) ?? porteProche(g, p, 0.75, (id) => id === p.passage);
  const devant = la?.porte.ouvertureId;
  if (devant === p.passage) return p;
  if (p.passage !== undefined && !m.sim.personnes.some((q) => q.id !== p.id && q.passage === p.passage)) m.etat = refermerApres(m.etat, p.passage);
  const { passage: _avant, ...reste } = p;
  // Quelqu'un y passe déjà : à lui d'abord.
  if (devant === undefined || ((p.file ?? 0) < FOULE.attente && m.sim.personnes.some((q) => q.id !== p.id && q.passage === devant && q.chemin.length > 0))) return reste;
  m.etat = ouvrirPour(m.etat, devant, { id: passantDe(vue(m), p.id, { maisonId: la!.porte.maisonId, ouvertureId: devant }), dedans: maisonOu(m, p)?.id === la!.porte.maisonId }, { heure: m.heure });
  return { ...reste, passage: devant };
}
/** Le tas, la réserve ou le chantier devant lequel il doit se tenir en ce moment pour manger, boire ou porter ; null : on ne sait pas, qu'il ne bouge pas. */
function ouSeServir(m: Monde, p: Personne): But | null {
  const { genre, etape, de, vers } = p.activite;
  if (genre === 'boire') return p.activite.lieu ?? null;
  if (genre !== 'manger' && genre !== 'porter') return null;
  if (p.activite.siege !== undefined) return abordDuSiege(m, p.activite.siege);
  const s = stockDe(m, etape === 'livrer' ? vers : de);
  if (s) return genre === 'manger' && etape === 'livrer' ? { x: s.x, y: s.y, portee: 1.8 } : abordStock(m.etat, s);
  const c = genre === 'porter' && etape === 'livrer' ? m.sim.chantiers.find((x) => x.id === vers) : undefined;
  return c ? { x: c.x, y: c.y, portee: 2, ...(m.sim.montagne?.filons && etageDuChantier(m, c)) } : null;
}
/** Deux personnes arrêtées au même endroit : la dernière venue fait un pas de côté, sans s'éloigner de ce qu'elle fait. */
function sePlacer(m: Monde, p: Personne, i: number): Personne {
  if (p.perche || p.echelle || p.escalier || p.chemin.length || p.visite || p.etal || (p.venue && p.venue.etape !== 'attendre')) return p;
  const autres: Personne[] = [];
  let serre = false;
  for (const [k, q] of m.sim.personnes.entries()) {
    if (k === i || Math.abs(q.x - p.x) >= 2 || Math.abs(q.y - p.y) >= 2 || q.perche || q.chemin.length || !memeSol(q, p)) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d >= 2) continue;
    autres.push(q);
    if (k < i && d < FOULE.place) serre = true;
  }
  if (!serre) return p;
  const gene = (x: Vec): boolean => autres.some((q) => Math.hypot(q.x - x.x, q.y - x.y) < FOULE.place);
  const g = saGrille(m, p);
  // Il vient prendre ou poser quelque chose : il reste à portée, sans quoi il reviendrait sans fin ; pas de place à côté, il se sert d'où il est.
  // Un transport de chantier, lui, se tient près de l'ouvrage (`travailDe`).
  const sert = p.activite.etape !== 'faire' && (p.activite.genre === 'manger' || p.activite.genre === 'boire' || (p.activite.genre === 'porter' && !p.activite.cle && !(porteUnSac(p.activite) && p.activite.etape === 'livrer')) || p.activite.cle?.[0] === 'w' || (p.activite.cle !== undefined && estCruche(p.activite.cle)));
  const but = sert ? ouSeServir(m, p) : p.activite.cle ? travailDe(m, p.activite.cle) : p.activite.lieu;
  if (sert && !but) return p;
  for (let k = 0; k < 16; k++) {
    const r = FOULE.pas * (k < 8 ? 1 : 1.7);
    const x = { x: p.x + Math.cos((k * Math.PI) / 4) * r, y: p.y + Math.sin((k * Math.PI) / 4) * r };
    if (gene(x) || !coutEn(g, x) || !toutDroit(g, p, x) || (but && (sert ? !arrive(g, x, but) : Math.hypot(but.x - x.x, but.y - x.y) > but.portee))) continue;
    return { ...p, chemin: [x] };
  }
  return p;
}
const sansRecherche = ({ cherche: _cherche, enjambe: _enjambe, ...p }: Personne): Personne => p;
/** Tous prennent le chemin s'il existe, à pied comme avec une bête (décision du créateur). Seul un besoin qui n'attend pas coupe au plus court. */
const PRESSANTS: ReadonlySet<string> = new Set(['manger', 'boire', 'se_chauffer', 's_abriter', 'se_frayer', 'veiller']);
const presse = (p: Personne): boolean => PRESSANTS.has(p.activite.genre) || aBout(p) || p.alite !== undefined;
export function rejoindre(m: Monde, p: Personne, but: But): { ou: 'la' | 'route' | 'impossible'; p: Personne; motif?: Motif } {
  if (p.chemin.length) return { ou: 'route', p: marcher(m, p) };
  const etage = changerDeLieu(m, p, but);
  if (etage) return etage;
  // Il était allé jusqu'à son cheval.
  if (p.monture !== undefined) return { ou: 'route', p: aSaMonture(m, p) };
  const g = saGrille(m, p);
  if (aSonCheval(p)) {
    const monte = arrive(g, p, but) ? null : cheminMonte(m, p, but);
    return { ou: 'route', p: monte ? suivreEnSelle(p, monte) : quitterCheval(m, p) };
  }
  if (arrive(g, p, but)) return { ou: 'la', p };
  // Sa bête l'attend un peu plus loin : il va d'abord la reprendre.
  const elle = p.mene && aReprendre(m, p);
  if (elle && (but.x !== elle.x || but.y !== elle.y)) {
    const r = rejoindre(m, p, elle);
    return r.ou === 'route' ? r : { ou: 'route', p: { ...detacher(m, r.p), ...(p.activite.attele && { activite: { ...p.activite, attele: 'non' as const } }) } };
  }
  if (m.budget <= 0) return { ou: 'route', p };
  const etat = vue(m);
  const gues = guesOuverts(m.climat);
  const train = trainDe(p);
  const passe = (porte: Porte): boolean => (p.mene ? passeAvec(m, p, train, porte) : portes().peutPasser(etat, p.id, porte, m.heure));
  // Aussi loin que ce soit, mais seulement sur un ordre, ou pour un besoin : chacun sait rentrer manger et se chauffer chez soi.
  const loin = p.activite.ordre !== undefined || vaAuLoin(m, p) || p.activite.cle?.[0] === 'z' || (porteAuFeu(m, p) && !enRoute(m, p));
  const chercher = function* (): ParTranches<Trajet & { enjambe?: true }> {
    const t = yield* chercherParTranches(g, p, but, passe, solDe(p) === undefined ? m.climat.neige : 0, { gues: gues && train !== 'roues', ...(train && { train }), ...(presse(p) && { presse: true }), ...(loin && { loin }) });
    const autre = t.points ? null : dernierRecours(p, t.motif, gues);
    if (!autre) return t;
    const e = yield* chercherParTranches(g, p, but, passe, m.climat.neige, { ...autre, ...(presse(p) && { presse: true }), ...(loin && { loin }) });
    if (!autre.enjambe) return e;
    return e.points ? { ...e, points: enjamberDroit(g, p, e.points), enjambe: true } : t;
  };
  // Les longues recherches du joueur se font par morceaux, une part par minute : l'image ne gèle pas.
  const minutes = p.cherche ?? 0;
  const r = avecPart(`rejoindre,${p.id},${p.x},${p.y},${but.x},${but.y},${but.portee},${m.climat.neige},${gues || aBout(p)}${p.mene?.avec ?? ''}${presse(p) ? '!' : ''}`, [g], chercher, p.id === ID_JOUEUR ? PART.toucher + minutes * PART.minute : Infinity);
  if (!r) {
    m.budget -= PART.minute;
    return { ou: 'route', p: { ...p, cherche: minutes + 1 } };
  }
  if (p.cherche !== undefined || p.enjambe) p = sansRecherche(p);
  m.budget -= r.cases + COUT_RECHERCHE;
  if (!r.points && p.mene) {
    // La bête ne passe pas : il l'attache là et continue à pied.
    const a = p.activite;
    return { ou: 'route', p: { ...detacher(m, p), ...(a.attele && { activite: { ...a, attele: 'non' as const } }) } };
  }
  if (!r.points) return { ou: 'impossible', p, ...(r.motif && { motif: r.motif }) };
  const monte = m.sim.attelage && solDe(p) === undefined && r.points.length && longueurChemin(p, r.points) >= ATTELAGE.trajet ? enSelle(m, p, but) : null;
  if (monte) return { ou: 'route', p: monte };
  // Le premier pas est pour la minute suivante : l'affichage, qui devance d'une fraction de minute, part alors sans saut.
  return r.points.length ? { ou: 'route', p: { ...p, chemin: r.points, ...(r.enjambe && { enjambe: true as const }) } } : { ou: 'la', p };
}
/** Renonce pour une heure à un endroit qu'on ne peut pas atteindre, et retient pourquoi. */
const noterInaccessible = (m: Monde, cle: string, motif: Motif = 'murs', minutes = PAS_AVANT_ESSAI, long = false): void => {
  if (long && motif === 'loin') m.sim.inaccessibles = { ...m.sim.inaccessibles, [cleLongue(cle)]: m.sim.pas + minutes };
  m.sim.inaccessibles = { ...m.sim.inaccessibles, [cle]: m.sim.pas + minutes };
  m.sim.motifs = { ...m.sim.motifs, [cle]: motif };
};
const renoncer = (m: Monde, p: Personne, cle: string, motif: Motif = 'murs'): Personne => {
  noterInaccessible(m, cle, motif, PAS_AVANT_ESSAI, p.activite.ordre !== undefined || vaAuLoin(m, p));
  // Un ordre impossible ne se répète pas sans fin : on l'oublie, et on dit pourquoi.
  const { ordre } = p.activite;
  return { ...p, activite: OISIF, chemin: [], ...(ordre !== undefined && { ordres: p.ordres.filter((o) => o.id !== ordre), refus: { phrase: PHRASES_MOTIF[motif], pas: m.sim.pas } }) };
};

// ───────────── Faire ─────────────

function manger(m: Monde, p: Personne): Personne {
  const a = p.activite;
  if (a.siege !== undefined && a.etape !== 'faire') return sAttabler(m, p, rejoindre);
  if (a.etape === 'faire') return a.reste! > DT ? { ...p, activite: { ...a, reste: a.reste! - DT } } : { ...p, activite: OISIF };
  if (estPlat(a.de)) {
    const q = mangerAuPlat(m, p, (x, but) => rejoindre(m, x, but));
    return q === 'impossible' ? renoncer(m, p, a.de!) : q ? passerATable(m, q) : { ...p, activite: OISIF, chemin: [] };
  }
  // Venu prendre des vivres avant de partir, il ne se met à table que s'il a un peu faim.
  const besoin = p.voyage?.vivres && p.besoins.faim < SEUILS.repas ? 0 : Math.min(RATIONS_MAX_REPAS, p.besoins.faim / FAIM_PAR_RATION);
  if (a.etape === 'livrer') {
    // Jusqu'au feu, le repas dans les mains.
    const feu = stockDe(m, a.vers);
    if (!feu || quantite(feu.contenu, 'bois') < CUISINE.bois) return avaler(m, p, a.repas ?? {}, false);
    const r = rejoindre(m, p, { x: feu.x, y: feu.y, portee: 1.8, ...solDuStock(m.etat, feu) });
    if (r.ou === 'impossible') {
      noterInaccessible(m, feu.id, r.motif);
      return avaler(m, p, a.repas ?? {}, false);
    }
    if (r.ou === 'route') return r.p;
    bruler(m, feu, CUISINE.bois);
    return avaler(m, { ...p, activite: { ...a, meubleId: feu.objetId! } }, a.repas ?? {}, true);
  }
  if (!a.de) return avaler(m, p, composer(p.porte, besoin, false, p.regime), false);
  const s = stockDe(m, a.de);
  const cuit = !!a.vers;
  const contenu = s ? sansLait(s.contenu, partDuLait(m, p)) : {};
  if (!s || !(rationsDe(contenu, cuit) > 0)) return { ...p, activite: OISIF, chemin: [] };
  const r = rejoindre(m, p, abordStock(m.etat, s));
  if (r.ou === 'impossible') return renoncer(m, p, s.id, r.motif);
  if (r.ou === 'route') return r.p;
  const pris = composer(contenu, besoin, cuit, p.regime);
  let { porte } = p;
  for (const [x, q] of entrees(pris)) {
    prendre(m, stockDe(m, s.id)!, x, q);
    porte = changer(porte, x, q);
  }
  // Il a la route à finir : il emporte de quoi manger, sans quoi il reviendrait sans fin.
  const reste = stockDe(m, s.id);
  const route = reste ? entrees(vivresDeRoute(m, p, reste)) : [];
  for (const [x, q] of route) {
    prendre(m, stockDe(m, s.id)!, x, q);
    porte = changer(porte, x, q);
  }
  const q: Personne = { ...p, porte, chemin: [], ...(route.length && { vivres: true as const }) };
  if (q.voyage?.vivres) { const { vivres: _vivres, ...voyage } = q.voyage; q.voyage = voyage; }
  return cuit ? { ...q, activite: { ...a, etape: 'livrer', repas: pris } } : avaler(m, q, pris, false);
}
/** Mange ce qu'on a en main. Le plaisir du repas règle l'entrain : bon, cuit et varié, il monte. */
function avaler(m: Monde, p: Personne, plat: Contenu, cuit: boolean): Personne {
  let { porte } = p;
  let [rations, plaisir] = [0, 0];
  const manges: IdRessource[] = [];
  let mange: Contenu = {};
  for (const [r, voulu] of entrees(plat)) {
    const u = rationsUnite(r, cuit);
    const q = Math.min(voulu, quantite(porte, r));
    if (u <= 0 || q <= RIEN) continue;
    const n = NOURRITURE[r]!;
    porte = changer(porte, r, -q);
    noter(m, 'mange', r, q);
    rations += q * u;
    plaisir += q * u * (cuit && n.cuit > 0 ? n.bon.cuit : n.bon.cru);
    manges.push(r);
    mange = changer(mange, r, q);
  }
  if (!manges.length) return { ...p, activite: OISIF, chemin: [] };
  const regime = [...p.regime, ...manges].slice(-REPAS_VARIE.memoire);
  const gout = Math.min(1, (plaisir / rations + Math.min(REPAS_VARIE.plafond, REPAS_VARIE.variete * (new Set(regime).size - 1))) * (1 + goutDeLaTable(m, p)));
  const { repas: _repas, ...a } = p.activite;
  const verre = boire(m, p);
  const mangeur: Personne = {
    ...p, porte, chemin: [], regime, moral: borner(p.moral + (gout - p.moral) * MORAL.pas + verre), besoins: { ...p.besoins, faim: borner(p.besoins.faim - rations * FAIM_PAR_RATION) },
    activite: { ...a, etape: 'faire', ...(cuit && { cuit: true as const }), reste: DUREE_REPAS + (cuit ? CUISINE.duree : 0) },
  };
  const servi = verre > 0 ? mangeur : vinATable(m, mangeur);
  const nourri = m.sim.soif ? boireATable(m, servi, verre > 0) : servi;
  return passerATable(m, m.sim.cuisine ? apresRepas(m, nourri, mange, cuit, a.vers) : nourri);
}

function seRendre(m: Monde, p: Personne, cle: string): Personne {
  const a = p.activite;
  if (a.etape === 'faire') return p;
  const vise = lieuVise(a);
  const r = rejoindre(m, p, vise === undefined ? a.lieu! : { ...a.lieu!, etage: vise });
  if (r.ou === 'impossible') return renoncer(m, p, cle, r.motif);
  return r.ou === 'la' ? { ...p, activite: { ...a, etape: 'faire' } } : r.p;
}

/** Clouer une feuille, ou en lire une. */
function devantLePanneau(m: Monde, p: Personne, t: Travail): Personne {
  const a = p.activite;
  const r = rejoindre(m, p, t);
  if (r.ou === 'impossible') return renoncer(m, p, t.cle, r.motif);
  if (r.ou === 'route') return r.p;
  if (a.etape !== 'faire') return { ...r.p, activite: { ...a, etape: 'faire', reste: t.heures } };
  if (a.reste! > DT) return { ...p, activite: { ...a, reste: a.reste! - DT } };
  return finirDevant(m, p, t.cle) ? { ...p, activite: { ...a, reste: t.heures } } : { ...p, activite: OISIF };
}
/** Une minute de descente. La première finit le pas que l'on voyait déjà à l'écran. */
function redescendre(p: Personne): Personne {
  const { perche, ...sol } = p;
  const q = avancerPerche(perche!, 1);
  return q ? { ...sol, perche: { ...q, vers: null } } : sol;
}
const enPlace = (q: Personne['perche']): boolean => !!q?.vers && q.t >= 1 && Math.hypot(q.vers.x - q.x, q.vers.y - q.y) < 1.5;
/** L'échelle est-elle prise ? On y monte l'un derrière l'autre, à bonne distance ; le passeur, qui s'y arrête, attend qu'elle soit libre. */
const echellePrise = (m: Monde, p: Personne, la: PosteDeChantier): boolean =>
  !p.perche && m.sim.personnes.some(({ id, perche: q }) => id !== p.id && !!q && q.t < (la.role === 'passeur' ? 1 : 0.45) && Math.hypot(q.pied.x - la.place!.sol.x, q.pied.y - la.place!.sol.y) < 0.3);
/** Une minute là-haut, ou à l'échelle ; et les allées et venues de la navette. */
function enHauteur(m: Monde, p: Personne, la: PosteDeChantier, arrive: boolean): Personne {
  if (la.role === 'navette' && arrive && m.sim.pas % 4 === 0) p = { ...p, poste: { ...la.poste, tour: ((la.poste.tour ?? 0) + 1) % 2 } };
  const haut = la.place?.haut;
  const monte = haut && (la.role !== 'passeur' || passeurEnHaut(m.sim.pas));
  if (!p.perche) return monte && arrive && !echellePrise(m, p, la) ? { ...p, perche: poserPerche(la.place!) } : p;
  const { perche, ...sol } = p;
  const q = avancerPerche(perche, 1);
  return q ? { ...sol, perche: { ...q, vers: monte ? haut.p : null, ...(monte && { but: haut.ou, h: haut.h }) } } : sol;
}
/** Prend dans les bras les bûches à scier. Dérangé en route, il les range ou les repose comme toute autre charge. */
function prendreDesBuches(m: Monde, p: Personne, t: Travail): Personne {
  const a: Activite = { ...p.activite, etape: 'aller' };
  const s = stockDe(m, t.chevalet!.bois);
  if (!s) return { ...couper(m, p), activite: OISIF };
  if (p.mene) p = detacher(m, p);
  const r = rejoindre(m, p, abordStock(m.etat, s));
  if (r.ou === 'impossible') {
    noterInaccessible(m, s.id, r.motif, PAS_AVANT_SOURCE);
    return travailDe(m, t.cle) ? { ...p, chemin: [], activite: a } : renoncer(m, p, t.cle, r.motif);
  }
  if (r.ou === 'route') return { ...r.p, activite: a };
  let { porte } = p;
  for (const [x, q] of entrees(porte)) {
    if (x === 'bois' || (p.vivres && estNourriture(x))) continue;
    poserASol(m, x, q, p.x, p.y, p.etage);
    porte = changer(porte, x, -q);
  }
  const deja = quantite(porte, 'bois');
  // Ce que l'on vient de poser a pu rejoindre ce même tas : on le relit avant d'y prendre, sinon on réécrirait l'ancien et la charge serait perdue.
  const tas = stockDe(m, s.id);
  if (!tas) return { ...p, porte, chemin: [], activite: a };
  const q = Math.max(0, Math.min(quantite(tas.contenu, 'bois'), buchesAPrendre(m, t, quantite(tas.contenu, 'bois') + deja, portage(m, p) / poidsDe('bois')) - deja));
  if (q > 0) prendre(m, tas, 'bois', q);
  return { ...p, porte: changer(porte, 'bois', q), chemin: [], activite: a };
}
function travailler(m: Monde, p: Personne): Personne {
  const a = p.activite;
  const t = travailDe(m, a.cle);
  if (!t || estTransport(t.genre) || m.sim.importances[t.genre] === 0) return { ...couper(m, p), activite: OISIF };
  // Il frappait un filon de lui-même, et le joueur vient de demander un puits : il lâche le filon sans attendre le repas.
  if (t.genre === 'extraire' && a.ordre === undefined && m.sim.pas % 30 === 0 && (m.sim.chantiers.length || m.sim.taches.length)) {
    const mieux = prochainTravail(m, p);
    if (mieux && avantLeFilon(m, p, mieux, t)) return { ...couper(m, p), activite: OISIF };
  }
  // Ses gens arrivent à ce champ : il le leur laisse, sans attendre d'avoir fini.
  if (a.ordre === undefined && laisseLeChamp(m, p, t)) return { ...couper(m, p), activite: OISIF };
  if (t.cle[0] === 'v' || t.cle[0] === 'l') return devantLePanneau(m, p, t);
  // Au feu : il jette ses seaux jusqu'à ce qu'il soit éteint (`usure.ts` compte les minutes).
  if (t.cle[0] === 'r') {
    const r = rejoindre(m, p, t);
    return r.ou === 'impossible' ? renoncer(m, p, t.cle, r.motif) : { ...r.p, activite: { ...a, etape: r.ou === 'la' ? 'faire' : 'aller' } };
  }
  if (arroseDesArbres(t.cle)) {
    // Son seau est vide, et un champ a soif : le champ passe d'abord.
    if (a.ordre === undefined && !a.reste && tousLesTravaux(m).some(champAArroser)) {
      const mieux = prochainTravail(m, p);
      if (mieux && champAArroser(mieux)) return { ...couper(m, p), activite: OISIF };
    }
    const force = elanDe(m.sim, p) * habilete(p, t) * vigueur(p);
    let motif: Motif | undefined;
    const q = arroserLesArbres(m, p, force, (x, but) => rejoindre(m, x, but), (cle, x) => { motif = x; noterInaccessible(m, cle, x); });
    return q === 'impossible' ? renoncer(m, p, t.cle, motif) : (q ?? { ...p, activite: OISIF, chemin: [] });
  }
  if (t.cle[0] === 'w') {
    const q = arroser(m, p, t.cle.slice(2), t, elanDe(m.sim, p) * habilete(p, t) * vigueur(p), (x, but) => rejoindre(m, x, but));
    return q === 'impossible' ? renoncer(m, p, t.cle) : (q ?? { ...p, activite: OISIF, chemin: [] });
  }
  if (estCruche(t.cle)) {
    const q = remplirLaCruche(m, p, t.cle, rejoindre);
    return q === 'impossible' ? renoncer(m, p, t.cle) : (q ?? { ...p, activite: OISIF, chemin: [] });
  }
  if (t.cle[0] === 'z') return ramener(m, p, t.cle.slice(2), rejoindre) ?? { ...detacher(m, p), activite: OISIF, chemin: [] };
  // À l'araire, il va chercher la bête d'abord.
  if (m.sim.attelage && t.genre === 'becher') {
    if (a.attele === undefined) return { ...p, activite: { ...a, attele: pourLabourer(m, p, t.heures - t.fait) } };
    if (a.attele !== 'non') { const r = prendreBete(m, p, a.attele, rejoindre); if (!r.pret) return r.p; p = r.p; }
  }
  // Au chevalet, on scie ce que l'on y a porté.
  if (t.chevalet && quantite(p.porte, 'bois') < SCIAGE.bois - 1e-6) return prendreDesBuches(m, p, t);
  // Sa place à lui, parmi ceux du même ouvrage.
  const la = posteAuChantier(m, p, t.cle);
  const equipe = la ? null : posteEnEquipe(m, p, t);
  if (la && la.poste !== p.poste) p = { ...p, poste: la.poste };
  else if (equipe && equipe.poste !== p.poste) p = { ...p, poste: equipe.poste };
  // Son poste a changé pendant qu'il était là-haut : il redescend avant d'y aller.
  if (p.perche && !la?.place?.haut) {
    return redescendre(p);
  }
  // Quelqu'un y est déjà : il se met juste à côté, au lieu d'attendre la place.
  const pris = la?.place && !la.place.haut && m.sim.personnes.some((q) => q.id !== p.id && !q.perche && !q.chemin.length && Math.hypot(q.x - la.place!.sol.x, q.y - la.place!.sol.y) < FOULE.place);
  const but: But = la?.place ? { ...la.place.sol, portee: pris ? 1.2 : 0.3 } : equipe?.but ?? t;
  const loin = Math.hypot(but.x - p.x, but.y - p.y);
  // Porter les pièces, c'est son ouvrage : lui travaille en marchant.
  const surPlace = a.etape === 'faire' && (la?.place ? la.role === 'navette' : t.cle[0] === 'p' && loin <= PORTEE_CHAMP * (equipe?.but ? 2 : 1));
  const r = rejoindre(m, p, but);
  // On n'arrive pas à cette place : il se contente de celle où l'ouvrage avance.
  if (r.ou === 'impossible' && la?.place && la.poste.role !== 'base') return { ...p, chemin: [], poste: { ...la.poste, role: 'base' }, activite: { ...a, etape: 'aller' } };
  if (r.ou === 'impossible' && equipe?.but && !surPlace) return { ...p, chemin: [], poste: { ...equipe.poste, role: '0' }, activite: { ...a, etape: 'aller' } };
  // Cette réserve-là est hors d'atteinte : on prend ailleurs, s'il y en a une autre.
  if (r.ou === 'impossible' && t.source !== undefined && !estInaccessible(m, t.source)) {
    noterInaccessible(m, t.source, r.motif, PAS_AVANT_SOURCE);
    if (travailDe(m, t.cle)?.source !== t.source) return { ...p, chemin: [], activite: { ...a, etape: 'aller' } };
  }
  if (r.ou === 'impossible' && !surPlace) return renoncer(m, p, t.cle, r.motif);
  if (r.ou === 'route' && !surPlace) return { ...r.p, activite: { ...a, etape: 'aller' } };
  // Le trou est plein de monde : il attend son tour, sa pioche à la main.
  if (t.auPlus !== undefined && m.sim.personnes.filter((q) => q.id !== p.id && q.activite.cle === t.cle && q.activite.etape === 'faire').length >= t.auPlus) return { ...r.p, activite: { ...a, etape: 'aller' } };
  // Arrivé à la case d'à côté, un dernier pas : la bûche est sur le chevalet, pas dans l'herbe.
  if (t.chevalet && loin > 0.1) return { ...r.p, chemin: [{ x: t.x, y: t.y }], activite: { ...a, etape: 'aller' } };
  // Le temps de se placer là-haut, l'ouvrage n'avance pas ; à l'échelle, si : il monte ses pièces.
  if (la?.place?.haut && la.role !== 'passeur' && echellePrise(m, r.p, la)) return { ...r.p, activite: { ...a, etape: 'aller' } };
  if (la?.place?.haut && la.role !== 'passeur' && !enPlace(r.p.perche) && !(r.p.perche?.vers && r.p.perche.t < 1)) return { ...enHauteur(m, r.p, la, true), activite: { ...a, etape: 'faire' } };
  const sorti = m.sim.outils ? outilPour(m, p, t) : null;
  const vrai = sorti && outilDuTravail(m, t)?.requis ? prendrePourSoi(m, p, sorti) : sorti;
  const compte = !m.sim.outils && TRAVAUX[t.genre].outil;
  const sorte = compte ? outilDe(m, p) : null;
  if ((compte && !sorte) || (m.sim.outils && sansSonOutil(m, t, vrai))) return { ...p, activite: OISIF, chemin: [] };
  const metier = metierDe(t);
  const connu = p.metiers[metier] !== undefined;
  const h = habilete(p, t);
  // On ne devient pas menuisier en clouant une planche : seul un métier déjà connu, ou un travail de la terre, s'apprend ainsi.
  const metiers = h < APPRENTISSAGE.max && (connu || !['batir', 'creuser', 'tailler', 'prospecter', 'scier', 'cuisiner', 'extraire', 'effondrer', 'fondre', 'trier', 'ouvrager', 'recolter_ruche'].includes(t.genre)) ? { ...p.metiers, [metier]: Math.min(APPRENTISSAGE.max, h + APPRENTISSAGE.heure * DT * ardeurDApprenti(m, p, metier) * (1 + etudeDe(m, p))) } : p.metiers;
  const legende = sorte && m.sim.legendes ? outilLegende(m, p, t.genre) : null;
  const efficacite = m.sim.outils ? vitesseOutil(m, vrai, t) : legende ? OUTILS.fer.efficacite * legende.vitesse : sorte ? OUTILS[sorte].efficacite : 1;
  // L'outil qui casse est parfois celui qu'il a dans les bras : on l'en ôte à lui aussi, sinon il y reviendrait.
  const enMain = (): number => quantite(m.sim.personnes.find((q) => q.id === p.id)?.porte ?? {}, 'outils');
  const tenus = enMain();
  const sansLeCasse = (q: Personne): Personne => { const n = tenus - enMain(); return n > 0 ? { ...q, porte: changer(q.porte, 'outils', -n) } : q; };
  if (vrai) {
    // Il casse : l'ouvrage s'arrête là, et l'alerte le dit.
    if (userVraiOutil(m, vrai, t, DT)) return { ...sansLeCasse(p), activite: OISIF, chemin: [] };
  }
  else if (legende) userLegende(m, legende.metal, DT);
  else if (sorte) userOutil(m, sorte, DT * (t.genre === 'creuser' || t.genre === 'tailler' ? USURE_ROCHE : 1));
  p = sansLeCasse(p);
  r.p = sansLeCasse(r.p);
  const avant = m.sim.personnes.find((q) => q.id === p.id);
  const [planches, sciees] = [lireSciage(t.cle), quantite(m.sim.bilan.fabrique, 'planches')];
  const ouvre = p.mene?.avec === 'araire' ? m.sim.parcelles.find((x) => x.id === t.cle.slice(2)) : undefined;
  const fini = ouvrer(m, t, elanDe(m.sim, p) * h * (p.vie?.ouvrage ?? 1) * vigueur(p) * efficacite * DT * (1 + atoutsDe(m.sim, p.id).ouvrage) * (p.contrat?.plainte ? CONTRAT.ouvrage : 1) * (m.sim.meteo ? ouvrageDehors(m, r.p) : 1) * (la?.rendement ?? 1) * (p.mene ? rendementAraire(m, p) : 1) * (m.sim.metiersNouveaux ? aideDuMetier(m, p, t) : 1) * ardeurAuVin(m.sim, p.id), (connu ? h : SANS_METIER.qualite) * (sorte === 'fortune' ? 0.8 : 1));
  // Ce que l'araire a ouvert compte pour la récolte.
  const champ = ouvre && m.sim.parcelles.find((x) => x.id === ouvre.id);
  if (champ) remplacer(m.sim.parcelles, { ...champ, araire: Math.min(1, (champ.araire ?? 0) + Math.max(0, (fini ? t.heures : champ.fait) - ouvre.fait) / t.heures) });
  // Il a pu poser le dernier pieu d'un enclos de l'autre côté (`ouvrages.ts`).
  const ici = m.sim.personnes.find((q) => q.id === p.id);
  const ou = ici && ici !== avant ? { x: ici.x, y: ici.y } : {};
  // Il lui reste des bûches dans les bras : il les scie avant de partir.
  const encore = fini && !!t.chevalet && !planches && quantite(p.porte, 'bois') >= 2 * SCIAGE.bois - 1e-6;
  // Son ordre de scier compte ses planches.
  const compteDePlanches = planches && fini ? cleDeSciage({ ...planches, faites: planches.faites + Math.round(quantite(m.sim.bilan.fabrique, 'planches') - sciees) }) : null;
  const q: Personne = { ...(la ? enHauteur(m, r.p, la, r.ou === 'la') : r.p), ...ou, metiers, ...(fini && t.chevalet && { porte: changer(p.porte, 'bois', -SCIAGE.bois) }), ...(fini && !encore ? { activite: OISIF, chemin: [] } : { activite: { ...a, etape: 'faire' as const } }), ...(compteDePlanches && { ordres: p.ordres.map((o) => (o.cle === t.cle ? { ...o, cle: compteDePlanches } : o)) }) };
  return m.sim.metiersNouveaux ? noterOuvrage(m, q, t) : q;
}

/** Place à la destination d'un transport. Un ordre direct du joueur (`passeOutre`) ne regarde pas les quantités à garder. */
function placeVers(m: Monde, vers: string, r: IdRessource, passeOutre = false): number {
  const s = stockDe(m, vers);
  if (s) return m.sim.entrepots && !passeOutre ? placeOuverte(m, s, r) : placePour(m.etat, s, r);
  if (estDehors(vers)) return Infinity;
  const k = m.sim.chantiers.find((x) => x.id === vers);
  if (k) return Math.max(0, quantite(materiauxAttendus(m.etat, k), r) - quantite(k.apporte, r));
  const c = m.sim.parcelles.find((x) => x.id === vers);
  if (!c && m.sim.fours) return placeAuFour(m, vers, r);
  return c && r === 'graines_plants' ? Math.max(0, grainesVoulues(c) - c.graines) : 0;
}
/** Tout ce qu'il y a à porter là, et le chemin à faire : faut-il une bête ? */
function sortirUneBete(m: Monde, p: Personne, s: Stock): NonNullable<Activite['attele']> {
  const a = p.activite;
  const v = stockDe(m, a.vers);
  const k = v ? undefined : m.sim.chantiers.find((x) => x.id === a.vers);
  const vers: But | null = v ? abordStock(m.etat, v) : k ? { x: k.x, y: k.y, portee: 2 } : null;
  // Aucune bête ne descend une échelle.
  if (!vers || s.etage !== undefined || (k && etageDuChantier(m, k).etage !== undefined)) return 'non';
  const tas = [s, ...(s.genre === 'sol' && !s.baluchon ? m.sim.stocks.filter((x) => x !== s && x.genre === 'sol' && !x.baluchon && !x.charrette && Math.hypot(x.x - s.x, x.y - s.y) <= 9) : [])];
  let charges = 0;
  for (const r of new Set(tas.flatMap((x) => entrees(x.contenu).map(([q]) => q)))) {
    const q = tas.reduce((n, x) => n + quantite(x.contenu, r), 0);
    const la = placeVers(m, a.vers!, r) > 1 ? placeVers(m, a.vers!, r) : r !== a.ressource && a.cle?.startsWith('g:') && reservePour(m, r, q, p) ? q : 0;
    charges += (Math.min(q, la) * poidsDe(r)) / CAPACITE_PORTAGE;
  }
  return pourPorter(m, p, abordStock(m.etat, s), vers, charges);
}
function porter(m: Monde, p: Personne): Personne {
  const a = p.activite;
  const vide = (): Personne => ({ ...couper(m, p), activite: OISIF });
  if (a.cle?.[0] === 'c') return poserMeuble(m, p);
  if (porteUnSac(a)) return porterLeSac(m, p);
  if (a.etape === 'aller' && enTournee(m, p)) return tournee(m, p);
  const ordonne = a.ordre !== undefined && a.cle === undefined;
  if (a.etape === 'aller') {
    const s = stockDe(m, a.de);
    if (!s || quantite(s.contenu, a.ressource!) <= RIEN || placeVers(m, a.vers!, a.ressource!, ordonne) <= RIEN) return vide();
    // Avec l'âne ou la charrette, s'il y gagne.
    if (m.sim.attelage && a.cle && a.cle[0] !== 'c') {
      if (a.attele === undefined) return { ...p, activite: { ...a, attele: sortirUneBete(m, p, s) } };
      if (a.attele !== 'non') { const r = prendreBete(m, p, a.attele, rejoindre); if (!r.pret) return r.p; p = r.p; if (a.reste !== undefined) return patienter(p); }
      else if (p.mene) p = detacher(m, p);
    }
    const r = rejoindre(m, p, abordStock(m.etat, s));
    if (r.ou === 'impossible') {
      // C'est la source que l'on oublie quelques heures, pas l'ouvrage : on ira prendre ailleurs.
      noterInaccessible(m, s.id, r.motif, PAS_AVANT_SOURCE);
      return a.cle && a.cle !== `g:${s.id}` && a.ordre === undefined ? { ...p, activite: OISIF, chemin: [] } : renoncer(m, p, a.cle ?? s.id, r.motif);
    }
    if (r.ou === 'route') return r.p;
    let { porte } = p;
    // Un ordre l'a pris les bras chargés d'autre chose : il s'en débarrasse, sinon il ferait la route à vide, sans fin.
    if (!p.mene) for (const [res, q] of entrees(porte)) {
      if (placeVers(m, a.vers!, res, ordonne) > RIEN || (p.vivres && estNourriture(res))) continue;
      poserASol(m, res, q, p.x, p.y, p.etage);
      porte = changer(porte, res, -q);
    }
    const avant = chargeDe(porte);
    let libre = portage(m, p) - avant;
    // À l'atelier, on porte d'abord ce qui n'est pas gardé ; ce qui l'est, seulement pour une fournée du joueur.
    const seule = seLanceSeule(m, a.vers) || (!!m.sim.fours && !!abordDuFour(m, a.vers!) && horsDeLaGarde(m, s, a.ressource!) > RIEN);
    for (const [res, q0] of [[a.ressource!, quantite(s.contenu, a.ressource!)] as const, ...entrees(s.contenu).filter(([x]) => x !== a.ressource && !(s.baluchon && tientDansLeSac(x) && stockDe(m, a.vers)))]) {
      const place = placeVers(m, a.vers!, res, ordonne) - (stockDe(m, a.vers) ? total(porte) : quantite(porte, res));
      // Pour un chantier ou un autre atelier : pas ce qui est mis de côté pour un ouvrage.
      const q = sansCouper(res, Math.min(stockDe(m, a.vers) || estDehors(a.vers) ? Infinity : laissePour(m, res, a.vers), seule ? horsDeLaGarde(m, stockDe(m, s.id)!, res) : q0, libre / poidsDe(res), place));
      if (q <= RIEN || !prendSorte(p, porte, res)) continue;
      prendre(m, stockDe(m, s.id)!, res, q);
      porte = changer(porte, res, q);
      libre -= q * poidsDe(res);
    }
    // Il reste de la place dans ses bras : il finit de se charger au tas d'à côté. On vide ainsi un tas après l'autre.
    const r1 = a.ressource!;
    const voisin = s.genre === 'sol' && !s.baluchon && libre / poidsDe(r1) >= 1 ? tasVoisin(m, s, r1) : undefined;
    if (voisin && placeVers(m, a.vers!, r1, ordonne) - (stockDe(m, a.vers) ? total(porte) : quantite(porte, r1)) >= 1 && !estInaccessible(m, `g:${voisin.id}`)) return { ...p, porte, chemin: [], activite: { ...a, de: voisin.id, ...(a.cle?.startsWith('g:') && { cle: `g:${voisin.id}` }) } };
    // Charger la bête ou la charrette prend un moment ; s'il y reste de la place, il y ajoute ce qui traîne à côté et va au même endroit.
    if (p.mene) {
      // Une réserve qui aura encore de la place une fois posé ce qu'il porte déjà : sinon il irait d'un tas à l'autre sans rien prendre, sans fin.
      const pourLe = (r: IdRessource, q: number): string | undefined => [stockDe(m, a.vers)?.id, a.cle?.startsWith('g:') ? reservePour(m, r, q, p)?.id : undefined].find((v) => v !== undefined && placeVers(m, v, r) - total(porte) >= 1);
      const autre = s.genre === 'sol' && !s.baluchon && libre > 0.5 && (estVide(p.porte) || chargeDe(porte) > avant) ? m.sim.stocks.filter((x) => x.genre === 'sol' && !x.baluchon && !x.charrette && x.id !== s.id && Math.hypot(x.x - s.x, x.y - s.y) <= 9 && !estInaccessible(m, `g:${x.id}`)).sort((x, y) => Math.hypot(x.x - s.x, x.y - s.y) - Math.hypot(y.x - s.x, y.y - s.y)).flatMap((x) => entrees(x.contenu).flatMap(([r, q]) => { const vers = prendSorte(p, porte, r) && m.sim.importances.ranger !== 0 ? pourLe(r, q) : undefined; return vers === undefined ? [] : [{ x, r, vers }]; }))[0] : undefined;
      const charges = (chargeDe(porte) - avant) / CAPACITE_PORTAGE;
      const reste = charges * (ATTELAGE.charger / 60) + aBras(m, p, charges);
      return { ...p, porte, chemin: [], activite: autre ? { ...a, de: autre.x.id, ressource: autre.r, vers: autre.vers, reste, ...(a.cle?.startsWith('g:') && { cle: `g:${autre.x.id}` }) } : { ...a, etape: 'livrer', reste } };
    }
    return { ...p, porte, chemin: [], activite: { ...a, etape: 'livrer' } };
  }
  if (estDehors(a.vers)) {
    const la = destination(m, a.vers);
    if (!la || estVide(p.porte)) return vide();
    const r = rejoindre(m, p, la);
    if (r.ou === 'impossible') return renoncer(m, p, a.cle!, r.motif);
    if (r.ou === 'route') return r.p;
    let { porte } = p;
    for (const [res, q] of entrees(porte)) { if (p.vivres && estNourriture(res)) continue; poserASol(m, res, q, la.x, la.y); porte = changer(porte, res, -q); }
    return { ...p, porte, chemin: [], activite: OISIF };
  }
  const s = stockDe(m, a.vers);
  const k = s ? undefined : m.sim.chantiers.find((x) => x.id === a.vers);
  const c = s || k ? undefined : m.sim.parcelles.find((x) => x.id === a.vers);
  const f = !s && !k && !c && m.sim.fours && a.vers !== undefined ? abordDuFour(m, a.vers) : null;
  if ((!s && !c && !k && !f) || estVide(p.porte)) return vide();
  if (p.mene && a.reste !== undefined) return patienter(p);
  // Sa charrette porte encore autre chose, pour une autre réserve.
  if (p.mene && a.attele === undefined && s) return { ...p, activite: { ...a, attele: suiteDuVoyage(m, p, abordStock(m.etat, s)) } };
  const quai = p.mene && a.attele && a.attele !== 'non' ? a.attele.quai : undefined;
  const r = rejoindre(m, p, quai ? { x: quai.x, y: quai.y, portee: quai.portee } : destination(m, a.vers)!);
  if (r.ou === 'impossible') return renoncer(m, p, s ? s.id : a.cle!, r.motif);
  if (r.ou === 'route') return r.p;
  let { porte } = p;
  for (const [res, q0] of entrees(p.porte)) {
    const q = Math.min(q0, placeVers(m, a.vers!, res, ordonne));
    if (q <= RIEN) continue;
    if (s) deposer(m, stockDe(m, s.id)!, res, q);
    else if (k) {
      const ici = m.sim.chantiers.find((x) => x.id === k.id)!;
      remplacer(m.sim.chantiers, { ...ici, apporte: changer(ici.apporte, res, q) });
    } else if (f) livrerAuFour(m, a.vers!, res, q);
    else remplacer(m.sim.parcelles, { ...c!, graines: c!.graines + q });
    porte = changer(porte, res, -q);
  }
  // Décharger prend un moment ; de la porte à la réserve, on finit à bras.
  const charges = (chargeDe(p.porte) - chargeDe(porte)) / CAPACITE_PORTAGE;
  return { ...p, porte, chemin: [], activite: p.mene ? { ...OISIF, reste: (charges * ATTELAGE.charger) / 60 + (quai ? (2 * quai.reste * Math.ceil(charges - 1e-6)) / ALLURE : aBras(m, p, charges)) } : OISIF };
}
/** Une tournée : celui qui remplit un entrepôt, ou dont c'est le métier de ranger (`ramassage.ts`). Il va à un tas ou à une réserve, prend ce qui est demandé, complète à côté, et ne repose rien par terre en route. La livraison est celle de tout le monde (`porter`). */
function tournee(m: Monde, p: Personne): Personne {
  const a = p.activite;
  const partir = (q: Personne): Personne => {
    // La charge principale là où elle va ; le reste suivra (`chercher`).
    const porte = entrees(q.porte).filter(([r]) => !(q.vivres && estNourriture(r)));
    if (!porte.length) return { ...couper(m, q), activite: OISIF };
    const ressource = porte.find(([r]) => placeVers(m, a.vers!, r) > RIEN)?.[0];
    return ressource ? { ...q, chemin: [], activite: { ...q.activite, etape: 'livrer', ressource } } : { ...couper(m, q), activite: OISIF };
  };
  const s = stockDe(m, a.de);
  // Ce qu'il voulait ramasser en passant n'est plus là, ou c'est fait : il va où il allait.
  const continuer = (q: Personne): Personne => { const { puis, ...reste } = q.activite; return { ...q, chemin: [], activite: { ...reste, ...puis } }; };
  if (a.puis && (!s || quantite(s.contenu, a.ressource!) <= RIEN)) return continuer(p);
  // En chemin, un coup d'œil suffit ; au départ et à l'arrivée, on recompte ce qui est libre.
  if (!s || quantite(s.contenu, a.ressource!) <= RIEN || (!p.chemin.length && a.reste === undefined && !a.puis && !resteAPrendre(m, p, s))) return partir(p);
  if (m.sim.attelage) {
    const vers = stockDe(m, a.vers);
    if (a.attele === undefined) return { ...p, activite: { ...a, attele: vers && s.etage === undefined ? pourPorter(m, p, abordStock(m.etat, s), abordStock(m.etat, vers), chargesDeTournee(m, p, s)) : 'non' } };
    if (a.attele !== 'non') { const r = prendreBete(m, p, a.attele, rejoindre); if (!r.pret) return r.p; p = r.p; if (a.reste !== undefined) return patienter(p); }
    else if (p.mene) p = detacher(m, p);
  }
  if (!p.chemin.length && !a.puis && a.arrets === undefined && estVide(p.porte)) {
    const t = aLAller(m, p, s);
    if (t) return { ...p, activite: { ...p.activite, ...t, arrets: 1, puis: { de: s.id, ressource: a.ressource! } } };
  }
  const r = rejoindre(m, p, abordStock(m.etat, s));
  if (r.ou === 'impossible') {
    noterInaccessible(m, s.id, r.motif, PAS_AVANT_SOURCE);
    if (a.puis) return continuer(p);
    return partir({ ...p, chemin: [] });
  }
  if (r.ou === 'route') return r.p;
  if (a.puis) return continuer({ ...p, porte: auPassage(m, p, s) });
  const c = charger(m, p, s);
  if (!c) return partir(p);
  const q: Personne = { ...p, porte: c.porte, chemin: [] };
  // En rangeant, une autre sorte a son propre rangement : c'est là qu'il ira d'abord, et le reste suivra.
  const suite = c.suite ? { ...q, activite: { ...a, ...c.suite, ...(a.cle?.startsWith('g:') && { cle: `g:${c.suite.de}`, ...(c.suite.ressource !== a.ressource && { vers: arrivee(m, c.suite.ressource, 1, stockDe(m, c.suite.de) ?? p, p.id)?.id ?? a.vers! }) }) } } : partir(q);
  if (!p.mene) return suite;
  return { ...suite, activite: { ...suite.activite, reste: ((chargeDe(c.porte) - chargeDe(p.porte)) / CAPACITE_PORTAGE) * (ATTELAGE.charger / 60) + aBras(m, p, (chargeDe(c.porte) - chargeDe(p.porte)) / CAPACITE_PORTAGE) } };
}
/** Une minute à charger. */
const patienter = (p: Personne): Personne => { const { reste, ...a } = p.activite; return reste! > DT ? { ...p, activite: { ...a, reste: reste! - DT } } : { ...p, activite: a }; };
/** Va prendre le sac du départ, le porte sur l'épaule avec tout ce qu'il contient, et le pose où on l'a demandé. Le sac suit celui qui le porte : dérangé en route, il le laisse à ses pieds, et rien ne se perd. */
function porterLeSac(m: Monde, p: Personne): Personne {
  const a = p.activite;
  const s = stockDe(m, a.de);
  if (!s?.baluchon) return { ...sansOrdre(p, a.ordre), activite: OISIF, chemin: [] };
  if (p.mene) p = detacher(m, p);
  if (a.etape === 'aller') {
    const r = rejoindre(m, p, abordStock(m.etat, s));
    if (r.ou === 'impossible') return renoncer(m, p, s.id, r.motif);
    if (r.ou === 'route') return r.p;
    // Ce qu'il avait dans les bras reste à terre ; ses vivres de route vont dans le sac.
    for (const [res, q] of entrees(p.porte)) {
      const n = Math.min(q, placePour(m.etat, stockDe(m, s.id)!, res));
      if (n > RIEN) deposer(m, stockDe(m, s.id)!, res, n);
      poserASol(m, res, q - n, p.x, p.y, p.etage);
    }
    return { ...p, porte: {}, chemin: [], activite: { ...a, etape: 'livrer' } };
  }
  const r = rejoindre(m, p, a.lieu!);
  const la = r.ou === 'la' ? placeDuTas(m, a.lieu!) : { x: r.p.x, y: r.p.y };
  const { etage: _etage, ...sac } = s;
  remplacer(m.sim.stocks, { ...sac, ...la, ...(r.ou !== 'la' && r.p.etage !== undefined && r.p.etage < -1 && { etage: r.p.etage }) });
  if (r.ou === 'impossible') return renoncer(m, p, `${s.id}/pose`, r.motif);
  return r.ou === 'route' ? r.p : { ...sansOrdre(r.p, a.ordre), activite: OISIF, chemin: [] };
}
/** Va chercher un meuble fini à l'atelier, le porte à sa place et l'y met. */
function poserMeuble(m: Monde, p: Personne): Personne {
  const a = p.activite;
  const c = m.sim.chantiers.find((x) => x.id === a.cle!.slice(2));
  if (!c || c.etape !== 'pose') return { ...p, activite: OISIF, chemin: [] };
  const b = besoinDe(m.etat, c);
  if (!b) return { ...p, activite: OISIF, chemin: [] };
  const r = rejoindre(m, p, a.etape === 'aller' ? { x: c.x, y: c.y, portee: 1.6 } : posteDeTravail(m.etat, c, b));
  if (r.ou === 'impossible') return renoncer(m, p, a.cle!, r.motif);
  if (r.ou === 'route') return r.p;
  if (a.etape === 'aller') return { ...p, activite: { ...a, etape: 'livrer' } };
  if (a.etape === 'livrer') return { ...p, activite: { ...a, etape: 'faire', reste: HEURES_POSE } };
  if (a.reste! > DT) return { ...p, activite: { ...a, reste: a.reste! - DT } };
  ouvrerChantier(m, c.id, b.heures, c.heures > 0 ? c.soin / c.heures : 1);
  return { ...p, activite: OISIF };
}
/** Il a fini de dormir, ou presque. */
const seLeve = (m: Monde, q: Personne): boolean => q.alite === undefined && q.activite.genre === 'dormir' && q.activite.etape === 'faire' && q.ordres.length === 0 && q.besoins.sommeil < (heureDeRepos(m) ? 0.03 : SEUILS.reveil + 0.01);
/** Sans occupation : se décharger, puis prendre le travail le plus utile. */
function chercher(m: Monde, p: Personne): Personne {
  const a = p.activite;
  if (a.reste !== undefined && a.reste > DT) return { ...p, activite: { ...a, reste: a.reste - DT } };
  const abri = m.sim.meteo ? attendreDedans(m, p, dedans(m, p)) : null;
  if (abri) return { ...p, activite: abri };
  if (!estVide(p.porte)) {
    // Loin de toute réserve, ses vivres de route restent sur lui : il aura le retour à faire.
    let garde: Contenu = {};
    // Un porteur, ou n'importe qui dès qu'une quantité est réglée : ce qui manque à un entrepôt y va d'abord.
    const l = m.sim.entrepots || estPorteur(m, p) ? livraison(m, p, (r, s) => !!p.vivres && estNourriture(r) && !(s && aCote(p, s))) : null;
    if (l) return { ...p, activite: { genre: 'porter', etape: 'livrer', ...l } };
    for (const [r, q] of entrees(p.porte)) {
      const s = reservePour(m, r, q, p);
      if (p.vivres && estNourriture(r) && !(s && aCote(p, s))) garde = changer(garde, r, q);
      else if (s) return { ...p, activite: { genre: 'porter', etape: 'livrer', vers: s.id, ressource: r } };
    }
    if (!mainsLibres(p) || estVide(garde)) {
      for (const [r, q] of entrees(p.porte)) if (!quantite(garde, r)) poserASol(m, r, q, p.x, p.y, p.etage);
      return { ...p, porte: garde };
    }
  }
  const repos = heureDeRepos(m) && p.besoins.sommeil >= SEUILS.sommeilNuit;
  // Sa charrette confiée est restée chargée (la nuit, un repas) : il la rentre d'abord.
  const reste = repos ? null : chargeARentrer(m, p);
  if (reste) return { ...p, activite: reste };
  // Ses gens se lèvent dans la minute qui vient : le personnage du joueur les laisse choisir d'abord.
  if (!repos && p.statut === 'joueur' && m.sim.personnes.some((q) => q.statut === 'solde' && seLeve(m, q))) return { ...p, activite: { ...OISIF, reste: 2 * DT } };
  const t = repos ? null : prochainTravail(m, p);
  // Une brouette n'a pas de piquet : elle attend là, devant le rangement.
  if (!t && p.mene?.avec === 'brouette') p = detacher(m, p);
  // Plus rien à faire de la bête : il la ramène.
  if (!t && p.mene) return { ...p, activite: { genre: 'travailler', etape: 'aller', cle: `z:${p.mene.bete}` } };
  if (!t) return { ...p, activite: intention(m, p) ?? { ...OISIF, reste: ATTENTE } };
  return { ...p, activite: debuter(t) };
}

/** Occupations dictées par un besoin : un ordre attend qu'elles finissent. */
const VITALES: ReadonlySet<Activite['genre']> = new Set(['manger', 'dormir', 'se_chauffer', 'souffler', 'boire', 's_abriter', 'se_laver', 'se_frayer', 'veiller']);
/** Un ouvrage à faire sous un toit, pendant l'orage ; null : il n'y en a pas pour lui. */
const dedans = (m: Monde, p: Personne) => (): Activite | null => { const t = estVide(p.porte) ? choisirTravail(m, p, aFaireDedans(m)) : null; return t && debuter(t); };

/** L'outil de cet ordre est pris : il attend son tour dans la file, et la personne fait autre chose. */
function attendre(m: Monde, p: Personne, o: Ordre, phrase: string): Personne {
  const q = p.activite.ordre === o.id ? { ...couper(m, p), activite: OISIF } : p;
  // De toute une file qui attend, on ne dit que le premier.
  const dit = q.refus?.ordre !== undefined && q.ordres.some((x) => x.id === q.refus!.ordre && x.attend !== undefined);
  return { ...q, ordres: q.ordres.map((x) => (x.id === o.id ? { ...x, attend: m.sim.pas } : x)), ...(!dit && { refus: { phrase, pas: m.sim.pas, ordre: o.id } }) };
}
/** Un ordre dont l'outil s'est libéré, ou dont l'ouvrage n'est plus là, reprend sa place dans la file. */
const relever = (m: Monde, p: Personne): Personne =>
  p.ordres.some((o) => o.attend !== undefined && !attendSonOutil(m, p, o)) ? { ...p, ordres: p.ordres.map((o) => { if (o.attend === undefined || attendSonOutil(m, p, o)) return o; const { attend: _attend, ...x } = o; return x; }) } : p;
/** Prend, poursuit ou termine l'ordre en tête de file. */
const suivreOrdre = (m: Monde, p: Personne): Personne => suivre(m, relever(m, p));
/** Le premier ordre qui n'attend pas son outil ; s'il doit l'attendre, le suivant. */
function suivre(m: Monde, p: Personne): Personne {
  const o = ordreActif(p);
  if (!o) return p;
  // Une récolte mûre, une semaille à temps : la file attend un peu. Pas ce qu'on lui a dit de faire tout de suite.
  if (cedeAuChamp(p)) {
    const t = champDAbord(m, p);
    if (t) return p.activite.cle === t.cle && p.activite.ordre === undefined ? p : { ...couper(m, p), activite: debuter(t) };
  }
  const e = etapeOrdre(m, p, o, () => repas(m, p), () => lieuDeSommeil(m, p));
  if (e === p.activite) return p;
  // Son outil est pris : l'ordre reste, et l'on regarde le suivant.
  if (e !== 'fini' && 'attend' in e) return suivre(m, attendre(m, p, o, e.attend));
  if (p.refus?.ordre === o.id) { const { refus: _refus, ...q } = p; p = q; }
  const libre = couper(m, p);
  if (e !== 'fini' && !('raison' in e) && !o.vivres && o.quoi === undefined && !p.mene) {
    // Un ouvrage lointain : comme pour un voyage, il prend d'abord des vivres.
    const but = lieuDeLOrdre(m, p, o);
    const s = but && vivresAuDepart(m, p, but);
    const cheval = but && p.statut === 'joueur' && m.sim.attelage?.seul !== false ? chevalPret(m, p, but) : undefined;
    if (s) return { ...libre, ordres: p.ordres.map((x) => (x === o ? { ...o, vivres: true as const } : x)), ...(cheval && { cheval: cheval.id }), activite: { genre: 'manger', etape: 'aller', de: s.id }, chemin: [] };
  }
  // Déjà devant l'étal : il y reste, le temps de traiter.
  if (e === 'fini' && chezLeMarchand(m, p, o)) return arriver(m, { ...libre, chemin: [], activite: { ...OISIF, ordre: o.id } });
  if (e === 'fini' || 'raison' in e) return { ...sansOrdre(libre, o.id), activite: OISIF, chemin: [], ...(e !== 'fini' && { refus: { phrase: e.raison, pas: m.sim.pas } }) };
  const ordres = o.genre === 'manger' || o.genre === 'dormir' ? p.ordres.map((x) => (x === o ? { ...o, entame: true as const } : x)) : p.ordres;
  return { ...libre, ordres, activite: e };
}
/** Quitte son chemin : il finit d'abord la minute entamée, que l'on voit déjà à l'écran. */
function couper(m: Monde, p: Personne): Personne {
  const { cherche: _cherche, enjambe: _enjambe, ...q } = p.chemin.length ? marcher(m, p) : p;
  return q.chemin.length ? { ...q, chemin: [] } : q;
}
const sansOrdre = (p: Personne, id: string | undefined): Personne => ({ ...p, ordres: p.ordres.filter((o) => o.id !== id) });
/** Arrivé où on l'envoyait : il y reste un moment, sauf si un autre ordre l'attend. */
const arriver = (m: Monde, p: Personne): Personne => ({ ...sansOrdre(p, p.activite.ordre), activite: { ...OISIF, ...(chezLeMarchand(m, p, p.ordres.find((o) => o.id === p.activite.ordre)) ? { reste: ETAL.halte, halte: true as const } : { reste: HALTE_ORDRE }) } });
/** Le joueur l'a envoyé voir le marchand, et il est devant son étal. */
function chezLeMarchand(m: Monde, p: Personne, o: Personne['ordres'][number] | undefined): boolean {
  const q = o?.genre === 'prevenir' && p.id === ID_JOUEUR ? m.sim.personnes.find((x) => x.id === o.personneId) : undefined;
  return q?.etal?.etape === 'tenir' && auPresDe(m, p) !== null;
}
/** Il s'arrête là où on l'a envoyé. À la dernière minute, il reprend la file ; pendant une promenade à deux, il finit sa halte. */
const enHalte = (p: Personne): boolean => p.activite.halte === true && ((p.activite.reste ?? 0) > DT + 1e-9 || ordreActif(p)?.genre === 'aller');
/** L'autre est parti : plus de raison de rester là. */
const seRemettre = (m: Monde, p: Personne): Personne => (p.id === ID_JOUEUR && p.activite.halte && (p.activite.reste ?? 0) > HALTE_TOUCHER + 1e-9 && !auPresDe(m, p) ? { ...p, activite: { ...p.activite, reste: HALTE_TOUCHER } } : p);
function vaquer(m: Monde, p: Personne): Personne {
  const a = p.activite;
  // Toutes les cinq minutes, on regarde s'il y a mieux à faire.
  if (m.sim.pas % 5 === 0 && prochainTravail(m, p)) return { ...couper(m, p), activite: OISIF };
  if (a.etape !== 'faire') return seRendre(m, p, `v:${p.id}`);
  return a.reste! > DT ? { ...p, activite: { ...a, reste: a.reste! - DT } } : { ...p, activite: OISIF };
}

/** Triche : charger, décharger, poser, remplir une cruche… ce qui dure un temps donné passe autant de fois plus vite que l'ouvrage. */
function presser(m: Monde, p: Personne): Personne {
  const [{ genre, reste }, n] = [p.activite, elanDe(m.sim, p)];
  return n > 1 && reste !== undefined && reste > DT && (genre === 'travailler' || genre === 'porter' || genre === 'conduire') ? { ...p, activite: { ...p.activite, reste: Math.max(DT, reste - DT * (n - 1)) } } : p;
}
/** Une minute de la vie de la i-ème personne. Rend faux si elle a quitté le pays. */
export function vivre(m: Monde, i: number): boolean {
  // On lui remet une lettre : il s'arrête, le temps de la prendre, puis reprend ce qu'il faisait.
  if (m.sim.personnes[i]!.id === ID_JOUEUR && remiseEnCours(m.sim.personnes)) return true;
  if (m.sim.personnes[i]!.visite) {
    const q = visiter(m, m.sim.personnes[i]!, (x) => marcher(m, x));
    if (q) mettre(m.sim.personnes, i, q);
    return q !== null;
  }
  if (m.sim.personnes[i]!.etal) {
    const q = tenirEtal(m, m.sim.personnes[i]!, (x) => marcher(m, x));
    if (q) mettre(m.sim.personnes, i, q);
    return q !== null;
  }
  if (m.sim.personnes[i]!.venue) {
    const p = m.sim.personnes[i]!;
    if (seLasse(m, p) && !attendSonEleve(m, p)) mettre(m.sim.personnes, i, { ...p, chemin: [], activite: OISIF, venue: { ...p.venue!, etape: 'repartir', depuis: m.sim.pas, motif: `${p.nom} a repris la route.` } });
    if (m.sim.personnes[i]!.venue!.etape !== 'attendre') {
      const q = passer(m, m.sim.personnes[i]!, (x) => marcher(m, x));
      if (q) mettre(m.sim.personnes, i, q);
      return q !== null;
    }
  }
  const depuis = m.sim.personnes[i]!;
  // Tant que ce morceau du jeu n'est pas là, ni faim, ni sommeil, ni froid.
  let p = m.sim.seulement ? m.sim.personnes[i]! : subir(m, m.sim.personnes[i]!);
  if (m.sim.triche) p = presser(m, p);
  p = transmettre(m, p);
  // Besoins vitaux, puis ordre direct ; ensuite seulement, dans `chercher` : ordres permanents, babillard, tâches désignées, vocation.
  // Les bêtes : il finit de monter ou de descendre, et de livrer ce que porte la charrette, avant de songer à lui.
  if (p.mene?.geste) {
    mettre(m.sim.personnes, i, gesteDeSelle(m, p));
    return true;
  }
  const attend = p.mene && p.activite.etape === 'livrer' && chargeDe(p.porte) > CAPACITE_PORTAGE && Math.max(p.besoins.faim, p.besoins.froid, p.besoins.sommeil) < 0.93;
  if (!attend) p = renoncerAuFroid(m, p);
  // Sorti d'un endroit sans issue : on le retient tant qu'il n'en a pas.
  if (p.sorti && m.sim.pas % 60 === 0 && !prison(m, p.sorti)) { const { sorti: _sorti, ...q } = p; p = q; }
  const alite = p.alite !== undefined && p.etage === undefined && !p.perche ? garderLeLit(m, p) : undefined;
  const voulu = attend ? null : seFrayer(m, p) ?? (alite !== undefined ? alite : decider(m, p)) ?? (m.sim.meteo && alite === undefined && !vaPuiser(m, p) ? fuirLOrage(m, p, dedans(m, p)) : null);
  // Le matin, un regard au miroir met de bonne humeur.
  if (voulu && p.activite.genre === 'dormir' && p.activite.etape === 'faire' && voulu.genre !== 'dormir' && m.heure < 12 && p.besoins.sommeil < SEUILS.reveil + 0.05 && p.etage === undefined) p = { ...p, moral: borner(p.moral + reveilDuLit(m, p.activite.meubleId) - ((p.auNiveau ?? 0) < 0 ? SOMMEIL_SOUS_TERRE : 0) + clarteDuMatin(m, maisonOu(m, p)?.id) + effetIci(m.etat, 'entrain_reveil', p, maisonOu(m, p)?.id ?? demeureEn(m.etat, p)?.id ?? null)) };
  if (voulu) p = { ...couper(m, p), ...retenir(m, p), ...garderCheval(m, p), activite: voulu };
  // Le joueur l'a envoyé quelque part : ses ordres attendent.
  else if (alite !== undefined) { /* il garde le lit, ou se traîne : ses ordres attendent */ }
  else if (promene(p) || enHalte((p = seRemettre(m, p)))) p = p.entame !== undefined && !p.chemin.length && !promene(p) ? sansEntame(p) : p;
  else if (garnitPourLaNuit(m, p) || garnitPourUnAlite(m, p)) { /* il continue */ }
  else if (p.voyage && !VITALES.has(p.activite.genre) && p.activite.cle?.[0] !== 'r') p = repartir(m, p);
  else if ((!VITALES.has(p.activite.genre) && !(porteAuFeu(m, p) && p.besoins.froid >= SEUILS_ORDRE.froid) && !vaPuiser(m, p) && !(m.sim.soif && vaAuPuits(m, p))) || p.activite.ordre !== undefined) p = suivreOrdre(m, p);
  if (p.cheval !== undefined && !chevalAttendu(m, p)) p = sansCheval(p);
  if (p.vivres && !entrees(p.porte).some(([r]) => estNourriture(r))) { const { vivres: _vivres, ...q } = p; p = q; }
  // Les choix suivants regardent qui fait quoi : la liste doit être à jour.
  if (p.monture !== undefined && !p.chemin.length && p.activite.etape === 'faire') p = oublierMonture(m, p);
  if (p.mene && !gardeLaBete(p, travailDe(m, p.activite.cle)?.genre === 'becher')) {
    p = p.mene.avec === 'selle' ? quitterCheval(m, p) : detacher(m, p);
    if (p.mene) {
      mettre(m.sim.personnes, i, p);
      return true;
    }
  }
  if (p.mene) p = monterOuMener(m, p);
  mettre(m.sim.personnes, i, p);
  if (p.mene?.geste) return true;
  const a = p.activite;
  // Là-haut, il ne lâche l'échelle que pour un autre ouvrage : il redescend d'abord.
  if (p.perche && !(p.poste?.cle.startsWith(`${a.cle ?? ''}/`) && a.genre === 'travailler' && !attendLettre(m, p)) && !(a.genre === 'oisif' && (a.reste ?? 0) <= DT)) {
    mettre(m.sim.personnes, i, redescendre(p));
    return true;
  }
  switch (a.genre) {
    // En voyage, il repart à la minute suivante : pas d'ouvrage entre-temps.
    case 'oisif': p = p.voyage || alite !== undefined ? p : chercher(m, p); break;
    case 'travailler': p = travailler(m, p); break;
    case 'porter': p = porter(m, p); break;
    case 'manger': p = manger(m, p); break;
    case 's_abriter': p = seRendre(m, p, `m:${a.vers ?? ''}`); break;
    case 'dormir': p = seRendre(m, p, a.meubleId ? `l:${a.meubleId}` : `m:${a.vers ?? ''}`);
      if (p.activite.genre === 'dormir' && p.activite.etape === 'faire' && p.activite.meubleId !== undefined && p.lit !== p.activite.meubleId && p.statut !== 'libre' && !couchePourLaNuit(m, p) && !reservesAuxAutres(m, p).includes(p.activite.meubleId)) p = { ...p, lit: p.activite.meubleId };
      break;
    case 'se_chauffer': p = seRendre(m, p, a.de!); break;
    case 'se_deplacer':
      if (promene(p)) {
        p = avancerPromenade(m, p);
        break;
      }
      p = seRendre(m, p, `o:${a.ordre ?? ''}`);
      if (p.activite.genre === 'se_deplacer' && p.activite.etape === 'faire') p = arriver(m, p);
      break;
    case 'vaquer': p = vaquer(m, p); break;
    case 'conduire': {
      const r = conduire(m, p, rejoindre);
      if (!r.fini) p = r.p;
      else {
        const q = sansOrdre(r.p, a.ordre);
        // D'autres ordres pour la charrette suivent : il reste attelé.
        p = { ...(q.ordres[0]?.quoi !== undefined && !r.refus ? q : detacher(m, q)), chemin: [], activite: OISIF, ...(r.refus && { refus: { phrase: r.refus, pas: m.sim.pas } }) };
      }
      break;
    }
    case 'boire': p = boireLEau(m, p, rejoindre); break;
    case 'se_frayer': p = passerAuTravers(m, p); break;
    case 'veiller': p = veiller(m, p); break;
    case 'se_laver':
      if (a.etape !== 'faire') p = seRendre(m, p, `n:${a.meubleId ?? ''}`);
      else if ((a.reste ?? BAIN.duree) > DT) p = { ...p, activite: { ...a, reste: (a.reste ?? BAIN.duree) - DT } };
      else p = { ...sortirDuBain(m, p), activite: OISIF };
      break;
    case 'souffler': break;
  }
  p = tenirPorte(m, p.mene ? p : sePlacer(m, p, i));
  mettre(m.sim.personnes, i, p = patience(m, p, depuis));
  if (p.mene) trainer(m, m.sim.personnes[i]!, depuis);
  if (depuis.mene?.bete && !p.mene) finirSonPas(m, depuis);
  return true;
}

/** Minutes sans bouger, en route pour son ouvrage, au bout desquelles on y renonce une heure. */
const PATIENCE = 25;
/** Personne ne reste planté là : s'il n'avance plus vers son ouvrage, il le laisse, on dit pourquoi, et il fait autre chose. */
function patience(m: Monde, p: Personne, avant: Personne): Personne {
  const { genre, etape, cle, reste } = p.activite;
  const plante = cle !== undefined && (genre === 'travailler' || genre === 'porter') && etape !== 'faire' && reste === undefined && !p.perche && !p.echelle && !p.mene?.geste && p.cherche === undefined && p.x === avant.x && p.y === avant.y;
  if (!plante) { if (p.plante === undefined) return p; const { plante: _plante, ...q } = p; return q; }
  const n = (p.plante ?? 0) + 1;
  if (n < PATIENCE) return { ...p, plante: n };
  const { plante: _plante, ...q } = renoncer(m, p.mene ? detacher(m, p) : p, cle, 'place');
  return q;
}
/** Ceux que `degager` a déjà regardés sans rien avoir à changer : tant que ni eux, ni le sol, ni les gués ne changent, c'est toujours vrai. */
const bienPlaces = new WeakMap<Personne, { g: number; gues: boolean; degel: boolean }>();
/** À ce point d'un mur (m), même en plein travail, on est dedans. */
const DANS_LE_MUR = 0.05;
/**
 * Quoi qu'on bâtisse, pose ou déplace, personne ne reste dans un mur ni dans une chose : il se range aussitôt à côté. Un trajet que l'on
 * coupe s'efface, et il en cherchera un autre.
 */
export function degager(m: Monde): void {
  const g = grille(m);
  const ouverts = guesOuverts(m.climat);
  const surface = g;
  const degel = m.climat.gel > 0;
  m.sim.personnes.forEach((q, i) => {
    // Dans l'escalier, il finit de monter.
    if (q.escalier) return;
    const vue = bienPlaces.get(q);
    const gues = ouverts || aBout(q);
    if (vue && vue.degel === degel && vue.gues === gues && vue.g === (solDe(q) === undefined ? surface : grilleDe(m.etat, m.labours, solDe(q))).numero) return;
    let p = q;
    let g = surface;
    if (solDe(p) !== undefined) {
      // Chacun se dégage à SON étage : sur la grille de la surface, un mineur serait « dans la roche », et poussé dehors.
      g = grilleDe(m.etat, m.labours, solDe(p));
      if (!coutEn(g, p) && !caseLibre(g, p, 3)) {
        // Sa galerie n'existe plus du tout : il se retrouve dehors, au plus près.
        const { etage: _etage, echelle: _echelle, auNiveau: _niveau, escalier: _escalier, ...dehors } = p;
        [p, g] = [{ ...dehors, chemin: [] }, surface];
      }
    }
    if (p.chemin.length && !(coutSurPlace(g, p) && praticable(g, p, p.chemin, { gues, degel: m.climat.gel > 0, ...(p.enjambe && { enjambe: true }) }))) p = { ...p, chemin: [] };
    if (!p.chemin.length) {
      // Debout sur la rivière au moment du dégel : il regagne la rive la plus proche, à pied.
      const rive = m.climat.gel > 0 && surGlaceFondue(g, p) ? caseLibre(g, p) : null;
      const libre = !p.visite && !p.etal && (!p.venue || p.venue.etape === 'attendre') && (p.activite.genre === 'oisif' || p.activite.genre === 'se_deplacer');
      if (rive) p = { ...p, chemin: [rive] };
      // Au travail, on peut se tenir contre la chose dont on s'occupe ; sans rien faire, non.
      else if (libre ? coince(g, p) : !coutSurPlace(g, p) || surGlaceFondue(g, p) || ecartAuMur(g, p) < DANS_LE_MUR) {
        const la = placeLibre(g, p);
        if (la) p = sansEntame({ ...p, x: la.x, y: la.y });
        // Il voit autour de lui, là où on vient de le pousser.
        if (la && p.statut === 'joueur' && p.etage === undefined) leverLaBrume(m, p);
      }
    }
    if (p !== q) mettre(m.sim.personnes, i, p);
    else bienPlaces.set(q, { g: g.numero, gues, degel });
  });
}
