import { relireTerres } from './terres';
import { METIERS, type IdMetier } from '../donnees/metiers';
import { TOITS } from '../donnees/materiaux';
import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import { RESSOURCES } from '../donnees/ressources';
import type { Masque, MeublePose } from '../jeu/contrat';
import { estNiveau } from '../modele/etages-maison';
import { lireMurs } from '../modele/lecture-murs';
import { lireNom } from './etages-maisons';
import type { PlanMaison } from '../modele/plan';
import { lireHabitudes } from '../modele/portes';
import type { Vec } from '../rendu/contrat';
import { porteUnSac } from './tas';
import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { relireLegendes } from './legendes';
import { relireOutils } from './outils-etat';
import { relireLecons } from './lecons';
import { relireTerrassement } from './terrassement-etat';
import { relireRichesse } from './richesse-etat';
import { relireSoif } from './soif-etat';
import { relireChasse } from './chasse-etat';
import { relireElevage } from './elevage-etat';
import { relireFamilles } from './familles-etat';
import { relireLignee, relireVie } from './lignee-etat';
import { relirePrets } from './prets-etat';
import { relireFours } from './fours-etat';
import { etageDePersonne, etageLu, relireEtages } from './etages-etat';
import { relireDemeures } from './demeures-etat';
import { relireMeteo } from './meteo-etat';
import { relireRoles } from './roles-etat';
import { relireSentiers } from './sentiers-etat';
import { PALIERS } from '../donnees/cases';
import { relireCases } from './cases';
import { relireTriche } from './triche-etat';
import { relireCases as relireZone } from './zone-peinte';
import { relireListes } from './listes-laissees';
import { lieuLu, relireCollecte, relireEntrepots, relireFabrication } from './entrepots-etat';
import { relireLieux } from './noms-lieux-etat';
import { ETAPES_CHANTIER } from './donnees/chantiers';
import type { Motif } from './chemin';
import type { ArbreEntame, JeuneEau, Attelage, Bete, Charrette, Mene, ContratOuvrier, Plainte, EndroitRamasse, PisteGens, TrajetFoule, Activite, Avis, BatiMaison, Bout, Caravane, MaisonMontee, CaseCreusee, FormeRoche, MeubleEtal, ProjetRoche, MeubleRange, SolBati, Cause, Chantier, Fait, IdEtape, Lettre, Consigne, Contenu, Fruitier, GenreActivite, GenreTache, GenreTravail, IdCulture, MarqueSol, Ordre, OrigineFriche, Parcelle, Personne, PhaseParcelle, Priorite, Simulation, Stock, Tache } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { relireNature } from './sauvegarde-nature';
import { LOT_VIDE } from './donnees/caravane';
import { lireCuisine } from './cuisine-etat';
import { relireTreilles } from './treilles-etat';
import { relireVin } from './vin-etat';
import { TOUTES_CULTURES as CULTURES } from './donnees/cultures';
import { GLANAGE, TRAVAUX } from './donnees/travaux';
import { ROLES_CHANTIER } from './donnees/postes';

/**
 * Relire la simulation d'une sauvegarde. Appelé par `src/modele/sauvegarde.ts` : ce fichier ne lit donc rien du modèle.
 * Tout champ ajouté au contrat doit être lu ici. Ce qui est illisible est laissé, jamais d'erreur ; ce qui dépend du monde
 * (réserve disparue, arbre déjà coupé) s'accorde tout seul au premier pas.
 */
type Brut = Record<string, unknown>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const texte = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const positif = (v: unknown, defaut = 0): number => (fini(v) && v >= 0 ? v : defaut);
const part = (v: unknown, defaut = 0): number => (fini(v) ? Math.max(0, Math.min(1, v)) : defaut);
const parmi = <T extends string | number>(v: unknown, valeurs: readonly T[], defaut: T): T => (valeurs.includes(v as T) ? (v as T) : defaut);
const point = (v: unknown): v is Vec => estObjet(v) && fini(v['x']) && fini(v['y']);
const points = (v: unknown): Vec[] => (Array.isArray(v) ? v.filter(point).map((p) => ({ x: p.x, y: p.y })) : []);
const table = (v: unknown, connus: object, bon: (n: unknown) => boolean): Record<string, number> => (estObjet(v) ? (Object.fromEntries(Object.entries(v).filter(([k, n]) => Object.hasOwn(connus, k) && bon(n))) as Record<string, number>) : {});
const contenu = (v: unknown): Contenu => table(v, RESSOURCES, (n) => fini(n) && n > 0);
const MOTIFS: readonly Motif[] = ['eau', 'barree', 'murs', 'cloture', 'enferme', 'place', 'loin', 'gue', 'brume'];
const priorite = (v: unknown): Priorite => parmi(v, [1, 2, 3] as const, 2);

/** Une grille de cases : ses lignes sont des débuts et des fins qui croissent. */
function masque(v: unknown): Masque | null {
  if (!estObjet(v)) return null;
  const { largeur, hauteur, lignes } = v;
  if (!Number.isSafeInteger(largeur) || !Number.isSafeInteger(hauteur) || !Array.isArray(lignes) || lignes.length !== hauteur) return null;
  const bonne = (l: unknown): boolean => Array.isArray(l) && l.length % 2 === 0 && l.every((x, i) => Number.isSafeInteger(x) && x >= 0 && x <= (largeur as number) && (!i || x > l[i - 1]));
  return lignes.every(bonne) ? { largeur: largeur as number, hauteur: hauteur as number, lignes: lignes as number[][] } : null;
}
const PAR_OU = ['fenetre', 'mur', 'haie'] as const;
const GENRES: readonly GenreActivite[] = ['oisif', 'travailler', 'porter', 'manger', 'dormir', 'se_chauffer', 'souffler', 'se_deplacer', 'vaquer', 'conduire', 'boire', 's_abriter', 'se_laver', 'se_frayer', 'veiller'];
const TACHES: readonly GenreTache[] = ['arracher_souche', 'abattre', 'enlever_rocher', 'deplacer_rocher', 'debroussailler', 'glaner', 'prospecter', 'pecher', 'poser_collet', 'relever_collet', 'reparer'];
/** Celles qui visent un point ou un `objetId`, et non une chose sauvage. */
const DE_NATURE: readonly GenreTache[] = ['pecher', 'poser_collet', 'relever_collet', 'reparer'];
const PHASES: readonly PhaseParcelle[] = ['friche', 'bechee', 'pousse', 'mure'];
const ORIGINES: readonly OrigineFriche[] = ['moisson', 'gel', 'perdue'];
const CAUSES: readonly Cause[] = ['depart', 'recolte', 'fabrique', 'rendu', 'mange', 'brule', 'utilise', 'use', 'perdu', 'vendu', 'achete'];
const ETAPES: readonly IdEtape[] = [...ETAPES_CHANTIER.map((e) => e.id), 'ouvrage', 'pose'];
const PREMIERE_MOITIE: Readonly<Record<string, string>> = { fondations: 'piquets', murs: 'murs_bas', toit: 'toit_bas' };
/** Un chantier comptait d'abord six étapes : ce qui est bâti dans une partie d'alors l'est aussi pour les dix. */
function postesLus(v: unknown): Record<string, number> {
  const lus = estObjet(v) ? (Object.entries(v).filter(([, n]) => fini(n) && n > 0) as [string, number][]) : [];
  const res: Record<string, number> = Object.fromEntries(lus.filter(([k]) => !k.startsWith('ouvertures/')));
  for (const [cle, q] of lus) {
    const [etape, genre, materiau] = cle.split('/');
    if (etape === 'ouvertures') res[`${genre === 'porte' ? 'portes' : 'fenetres'}/${genre}/${materiau}`] = q;
    const debut = PREMIERE_MOITIE[etape!];
    // Creuser un sous-sol n'a pas deux moitiés.
    if (debut && genre !== 'creuser') res[`${debut}/${genre}/${materiau}`] ??= q;
  }
  return res;
}
const finition = (v: unknown): IdFinition | null => (typeof v === 'string' && Object.hasOwn(FINITIONS, v) ? (v as IdFinition) : null);

const CONDUITES = ['conduire', 'charger', 'decharger'] as const;
function atteleLu(v: unknown): Pick<Activite, 'attele'> {
  const m = meneLu(v);
  if (!m) return {};
  const q = (v as Brut)['quai'];
  return { attele: { bete: m.bete, avec: m.avec, ...(m.charrette && { charrette: m.charrette }), ...(m.brouette && { brouette: m.brouette }), ...(point(q) && { quai: { x: q.x, y: q.y, portee: positif((q as unknown as Brut)['portee'], 2.5), reste: positif((q as unknown as Brut)['reste']) } }) } };
}
function activite(v: unknown): Activite {
  const rien: Activite = { genre: 'oisif', etape: 'faire' };
  if (!estObjet(v) || !GENRES.includes(v['genre'] as GenreActivite)) return rien;
  const t = (k: string): string | null => texte(v[k]);
  const lieu = v['lieu'];
  const ressource = t('ressource');
  const a = {
    genre: v['genre'] as GenreActivite,
    etape: parmi(v['etape'], ['aller', 'faire', 'livrer'] as const, 'faire'),
    ...(t('cle') && { cle: t('cle')! }), ...(t('de') && { de: t('de')! }), ...(t('vers') && { vers: t('vers')! }),
    ...(ressource && Object.hasOwn(RESSOURCES, ressource) && { ressource: ressource as keyof typeof RESSOURCES }),
    ...(t('meubleId') && { meubleId: t('meubleId')! }),
    ...(v['genre'] === 'veiller' && { soin: parmi(v['soin'], ['manger', 'boire'] as const, 'manger') }),
    ...(point(v['sortie']) && { sortie: { x: v['sortie'].x, y: v['sortie'].y }, par: parmi(v['par'], PAR_OU, 'mur') }),
    ...(point(lieu) && { lieu: { x: lieu.x, y: lieu.y, portee: positif((lieu as unknown as Brut)['portee'], 1) } }),
    ...(fini(v['reste']) && { reste: Math.max(0, v['reste']) }), ...(v['halte'] === true && { halte: true as const }), ...(v['dit'] === true && { dit: true as const }), ...(v['genre'] === 'porter' && fini(v['arrets']) && v['arrets'] >= 1 && { arrets: Math.floor(v['arrets']) }), ...(v['genre'] === 'porter' && estObjet(v['puis']) && texte(v['puis']['de']) && Object.hasOwn(RESSOURCES, String(v['puis']['ressource'])) && { puis: { de: texte(v['puis']['de'])!, ressource: v['puis']['ressource'] as keyof typeof RESSOURCES } }), ...(t('ordre') && { ordre: t('ordre')! }), ...(v['genre'] === 'conduire' && { quoi: parmi(v['quoi'], CONDUITES, 'conduire') }), ...(v['attele'] === 'non' ? { attele: 'non' as const } : atteleLu(v['attele'])), ...(estObjet(v['repas']) && { repas: contenu(v['repas']) }), ...(v['cuit'] === true && { cuit: true as const }), ...(v['genre'] === 'manger' && t('siege') && { siege: t('siege')! }),
  } satisfies Activite;
  // Une occupation à laquelle il manque l'essentiel : la personne en choisira une autre.
  const bonne = (a.genre !== 'porter' || (a.cle?.[0] === 'c' && (a.etape !== 'faire' || a.reste !== undefined)) || (a.vers && a.ressource && (a.etape === 'livrer' || a.de)) || porteUnSac(a)) && (a.genre !== 'manger' || a.etape !== 'faire' || a.reste !== undefined) && ((a.genre !== 'dormir' && a.genre !== 'se_chauffer') || a.etape === 'faire' || a.lieu) && (a.genre !== 'se_chauffer' || a.de) && (a.genre !== 'se_laver' || (a.lieu && a.meubleId)) && (a.genre !== 'veiller' || (a.vers && a.de)) && (a.genre !== 'se_frayer' || (a.lieu && a.sortie && a.reste !== undefined)) && (a.genre !== 'se_deplacer' || a.lieu) && (a.genre !== 'vaquer' || (a.lieu && a.reste !== undefined));
  return bonne ? a : rien;
}

function ordre(b: Brut, id: string): Ordre | null {
  const genre = parmi(b['genre'], ['aller', 'travailler', 'porter', 'manger', 'dormir', 'prevenir'] as const, 'aller');
  const [lieu, cle, ressource, de, vers, donnePar, personneId] = [b['lieu'], texte(b['cle']), texte(b['ressource']), texte(b['de']), texte(b['vers']), texte(b['donnePar']), texte(b['personneId'])];
  if (!donnePar || (genre === 'aller' && !point(lieu)) || (genre === 'travailler' && !cle) || (genre === 'prevenir' && !personneId) || (genre === 'porter' && (!de || (ressource ? !Object.hasOwn(RESSOURCES, ressource) : !point(lieu))))) return null;
  return {
    id, donnePar, transmis: b['transmis'] !== false, ...(b['remplace'] === true && { remplace: true as const }), ...(b['presse'] === true && { presse: true as const }), ...(fini(b['attend']) && { attend: positif(b['attend']) }), genre, ...(point(lieu) && { lieu: { x: lieu.x, y: lieu.y } }), ...(b['quoi'] !== undefined && { quoi: parmi(b['quoi'], CONDUITES, 'conduire') }), ...(texte(b['charrette']) && { charrette: texte(b['charrette'])! }), ...(cle && { cle }),
    ...(PHASES.includes(b['phase'] as PhaseParcelle) && { phase: b['phase'] as PhaseParcelle }), ...(ressource && { ressource: ressource as keyof typeof RESSOURCES }), ...(de && { de }), ...(vers && { vers }), ...(personneId && { personneId }),
    ...(b['entame'] === true && { entame: true as const }), ...(b['commande'] === true && { commande: true as const }), ...(b['vivres'] === true && { vivres: true as const }), ...(estObjet(b['embauche']) && { embauche: { salaire: positif(b['embauche']['salaire']) } }),
  };
}
const consignes = (v: unknown): Consigne[] =>
  liste(v).flatMap((b): Consigne[] => {
    const travaux = Array.isArray(b['travaux']) ? b['travaux'].filter((g): g is GenreTravail => typeof g === 'string' && Object.hasOwn(TRAVAUX, g)) : [];
    const [zone, parcelleId, depot] = [b['zone'], texte(b['parcelleId']), lieuLu(b['depot'])];
    return travaux.length ? [{ travaux, ...(point(zone) && { zone: relireZone((zone as unknown as Brut)['cases']) ?? { x: zone.x, y: zone.y, rayon: positif((zone as unknown as Brut)['rayon'], 1) } }), ...(parcelleId && { parcelleId }), ...(depot && { depot }) }] : [];
  });
const PLAINTES_LUES: readonly Plainte['raison'][] = ['impaye', 'faim', 'froid', 'sans_toit', 'epuise'];
function contratLu(c: Brut): ContratOuvrier {
  const { plainte } = c;
  return {
    salaire: positif(c['salaire']), payeJusqua: positif(c['payeJusqua']), depuis: positif(c['depuis']), abrite: positif(c['abrite']),
    ...(estObjet(plainte) && PLAINTES_LUES.includes(plainte['raison'] as Plainte['raison']) && { plainte: { raison: plainte['raison'] as Plainte['raison'], depuis: positif(plainte['depuis']) } }),
  };
}
const posteLu = (b: unknown): Pick<Personne, 'poste'> => (estObjet(b) && texte(b['cle']) && texte(b['role']) && Object.hasOwn(ROLES_CHANTIER, b['role'] as string) ? { poste: { cle: texte(b['cle'])!, role: texte(b['role'])!, ...(fini(b['tour']) && { tour: positif(b['tour']) }) } } : estObjet(b) && texte(b['cle']) && /^\d+$/.test(texte(b['role']) ?? '') ? { poste: { cle: texte(b['cle'])!, role: texte(b['role'])! } } : {});
const AVEC = ['bat', 'charrette', 'araire', 'selle'] as const;
const meneLu = (v: unknown): Mene | null => (estObjet(v) && v['avec'] === 'brouette' ? (texte(v['brouette']) ? { bete: '', avec: 'brouette', brouette: texte(v['brouette'])! } : null) : estObjet(v) && texte(v['bete']) ? { bete: texte(v['bete'])!, avec: parmi(v['avec'], AVEC, 'bat'), ...(texte(v['charrette']) && { charrette: texte(v['charrette'])! }), ...(positif(v['geste']) > 0 && { geste: positif(v['geste']) }), ...(v['descend'] === true && { descend: true as const }), ...(v['longe'] === true && { longe: true as const }), ...(v['bois'] === true && { bois: true as const }) } : null);
const poseLue = (v: unknown): { x: number; y: number; angle: number } | null => (point(v) ? { x: v.x, y: v.y, angle: fini((v as unknown as Brut)['angle']) ? ((v as unknown as Brut)['angle'] as number) : 0 } : null);
const PERCHES = ['echelle', 'toit', 'echafaudage'] as const;
const percheLue = (b: unknown): Pick<Personne, 'perche'> =>
  estObjet(b) && point(b) && point(b['pied']) && point(b['tete']) && (b['vers'] === null || point(b['vers']))
    ? { perche: { ou: parmi(b['ou'], PERCHES, 'echelle'), but: parmi(b['but'], PERCHES, 'toit'), x: (b as unknown as Vec).x, y: (b as unknown as Vec).y, t: part(b['t']), h: positif(b['h']), pied: { x: b['pied'].x, y: b['pied'].y }, tete: { x: b['tete'].x, y: b['tete'].y }, vers: b['vers'] === null ? null : { x: (b['vers'] as Vec).x, y: (b['vers'] as Vec).y } } }
    : {};
/** Un niveau de maison, autre que le bas. */
const niveauLu = (v: unknown): { auNiveau?: number } => (estNiveau(v) ? { auNiveau: v } : {});
/** Dans l'escalier. Illisible : oublié, et il reste où il est. */
const escalierLu = (v: unknown): { escalier?: NonNullable<Personne['escalier']> } => (estObjet(v) && texte(v['liaison']) && (v['vers'] === 0 || estNiveau(v['vers'])) && fini(v['reste']) && v['reste'] > 0 ? { escalier: { liaison: texte(v['liaison'])!, vers: v['vers'] as number, reste: v['reste'] } } : {});
/** Champs facultatifs d'une personne. */
function facultatifs(b: Brut): Pick<Personne, 'eveil' | 'refus' | 'passage' | 'aDeux' | 'entame' | 'cherche' | 'sillage' | 'voyage' | 'cheval' | 'vivres' | 'enjambe' | 'poste' | 'mene' | 'confie' | 'monture' | 'plante' | 'perche' | 'file' | 'metres' | 'visite' | 'venue' | 'etal' | 'lit' | 'contrat' | 'parente' | 'consignesEnAttente' | 'etage' | 'auNiveau' | 'escalier' | 'echelle' | 'heures' | 'tenue' | 'sorti' | 'alite'> {
  const [refus, attente, contrat, parente, visite, venue, etal] = [b['refus'], b['consignesEnAttente'], b['contrat'], b['parente'], b['visite'], b['venue'], b['etal']];
  const parents = estObjet(parente) && Array.isArray(parente['parents']) ? parente['parents'].filter((x): x is string => typeof x === 'string') : null;
  return {
    ...(estObjet(attente) && texte(attente['donnePar']) && { consignesEnAttente: { donnePar: texte(attente['donnePar'])!, liste: consignes(attente['liste']) } }),
    ...(estObjet(refus) && texte(refus['phrase']) && { refus: { phrase: texte(refus['phrase'])!, pas: positif(refus['pas']), ...(texte(refus['ordre']) && { ordre: texte(refus['ordre'])! }) } }),
    ...(point(b['voyage']) && { voyage: { x: b['voyage'].x, y: b['voyage'].y, ...etageLu((b['voyage'] as unknown as Brut)['etage']), depuis: positif((b['voyage'] as unknown as Brut)['depuis']), ...((b['voyage'] as unknown as Brut)['dit'] === true && { dit: true as const }), ...((b['voyage'] as unknown as Brut)['vivres'] === true && { vivres: true as const }), ...((b['voyage'] as unknown as Brut)['neuf'] === true && { neuf: true as const }) } }),
    ...(texte(b['cheval']) && { cheval: texte(b['cheval'])! }), ...(b['vivres'] === true && { vivres: true as const }),
    ...(texte(b['passage']) && { passage: texte(b['passage'])! }), ...(texte(b['aDeux']) && { aDeux: texte(b['aDeux'])! }), ...(fini(b['entame']) && { entame: part(b['entame']) }), ...(fini(b['cherche']) && { cherche: positif(b['cherche']) }), ...(estObjet(b['sillage']) && point(b['sillage']['depart']) && point(b['sillage']['fin']) && { sillage: { depart: { x: b['sillage']['depart'].x, y: b['sillage']['depart'].y }, points: points(b['sillage']['points']), fin: { x: b['sillage']['fin'].x, y: b['sillage']['fin'].y } } }), ...(b['enjambe'] === true && { enjambe: true as const }), ...posteLu(b['poste']), ...(meneLu(b['mene']) && { mene: meneLu(b['mene'])! }), ...(estObjet(b['confie']) && texte(b['confie']['bete']) && { confie: { bete: texte(b['confie']['bete'])!, ...(texte(b['confie']['charrette']) && { charrette: texte(b['confie']['charrette'])! }) } }), ...(positif(b['plante']) > 0 && { plante: positif(b['plante']) }), ...(texte(b['monture']) && { monture: texte(b['monture'])! }), ...percheLue(b['perche']), ...(fini(b['file']) && { file: positif(b['file']) }), ...(fini(b['metres']) && { metres: positif(b['metres']) }),
    ...(estObjet(visite) && texte(visite['lettreId']) && point(visite['sortie']) && { visite: { lettreId: texte(visite['lettreId'])!, etape: parmi(visite['etape'], ['aller', 'remettre', 'repartir'] as const, 'repartir'), sortie: { x: visite['sortie'].x, y: visite['sortie'].y }, depuis: positif(visite['depuis']) } }),
    ...(estObjet(contrat) && { contrat: contratLu(contrat) }),
    ...etageDePersonne(b), ...niveauLu(b['auNiveau']), ...escalierLu(b['escalier']), ...(estObjet(b['heures']) && { heures: table(b['heures'], METIERS, (h) => fini(h) && h > 0) }), ...(typeof b['tenue'] === 'string' && Object.hasOwn(METIERS, b['tenue']) && { tenue: b['tenue'] as IdMetier }),
    ...(estObjet(etal) && point(etal['sortie']) && { etal: { etape: parmi(etal['etape'], ['aller', 'tenir', 'repartir'] as const, 'repartir'), sortie: { x: etal['sortie'].x, y: etal['sortie'].y }, depuis: positif(etal['depuis']), ...(point(etal['halte']) && { halte: { x: etal['halte'].x, y: etal['halte'].y } }), ...(etal['reduite'] === true && { reduite: true as const }), bourse: positif(etal['bourse']), ...(positif(etal['rendu']) > 0 && { rendu: positif(etal['rendu']) }), coffre: contenu(etal['coffre']), achetes: contenu(etal['achetes']) } }),
    ...(texte(b['lit']) && { lit: texte(b['lit'])! }), ...(texte(b['litReserve']) && { litReserve: texte(b['litReserve'])! }),
    ...((h) => (estObjet(h) && fini(h['heures']) && fini(h['rien']) ? { eveil: { heures: positif(h['heures']), rien: Math.min(positif(h['rien']), positif(h['heures'])) } } : {}))(b['eveil']),
    ...(fini(b['alite']) && { alite: positif(b['alite']) }),
    ...(point(b['sorti']) && { sorti: { x: b['sorti'].x, y: b['sorti'].y, par: parmi((b['sorti'] as unknown as Brut)['par'], PAR_OU, 'mur') } }),
    ...(estObjet(venue) && point(venue['sortie']) && { venue: { etape: parmi(venue['etape'], ['aller', 'attendre', 'repartir'] as const, 'repartir'), sortie: { x: venue['sortie'].x, y: venue['sortie'].y }, depuis: positif(venue['depuis']), ...(point(venue['attente']) && { attente: { x: venue['attente'].x, y: venue['attente'].y } }), ...(texte(venue['motif']) && { motif: texte(venue['motif'])! }) } }),
    ...(estObjet(parente) && { parente: { ...(texte(parente['conjoint']) && { conjoint: texte(parente['conjoint'])! }), ...(parents && { parents }) } }),
  };
}

/** Null si rien n'est récupérable : la partie se relit alors sans personne (voir `commencer`). */
export function lireSimulation(v: unknown): Simulation | null {
  if (!estObjet(v)) return null;
  const ids = new Set<string>();
  /** Identifiant présent et jamais vu, ou null. */
  const neuf = (b: Brut): string | null => {
    const id = texte(b['id']);
    if (!id || ids.has(id)) return null;
    ids.add(id);
    return id;
  };
  const lire = <T>(brut: unknown, f: (b: Brut, id: string) => T | null): T[] =>
    liste(brut).flatMap((b) => {
      const id = neuf(b);
      const r = id && f(b, id);
      return r ? [r] : [];
    });
  const personnes = lire<Personne>(v['personnes'], (b, id) => {
    if (!point(b)) return null;
    const n = estObjet(b['besoins']) ? b['besoins'] : {};
    const statut = parmi(b['statut'], ['joueur', 'solde', 'libre'] as const, id === ID_JOUEUR ? 'joueur' : 'solde');
    return {
      id, nom: texte(b['nom']) ?? 'Quelqu’un', statut, vocation: parmi(b['vocation'], Object.keys(METIERS) as IdMetier[], 'paysan'), ordres: lire(b['ordres'], ordre), consignes: consignes(b['consignes']),
      autonome: statut !== 'libre' && b['autonome'] !== false, ...facultatifs(b), x: b.x, y: b.y, metiers: table(b['metiers'], METIERS, (h) => fini(h) && h > 0 && h <= 3), porte: contenu(b['porte']),
      ...((x) => x && { vie: x })(relireVie(b['vie'])), besoins: { faim: part(n['faim']), sommeil: part(n['sommeil']), froid: part(n['froid']), repos: part(n['repos']), ...(fini(n['soif']) && { soif: part(n['soif']) }) }, moral: part(b['moral'], 0.6), regime: Array.isArray(b['regime']) ? b['regime'].filter((r): r is keyof typeof RESSOURCES => typeof r === 'string' && Object.hasOwn(RESSOURCES, r)) : [], sante: part(b['sante'], 1), activite: activite(b['activite']), chemin: points(b['chemin']),
    };
  });
  if (!personnes.length) return null;
  const stocks = lire<Stock>(v['stocks'], (b, id) => {
    const genre = parmi(b['genre'], ['reserve', 'foyer', 'sol'] as const, 'sol');
    const objetId = texte(b['objetId']);
    if (!point(b) || (genre !== 'sol' && !objetId)) return null;
    return { id, genre, ...(objetId && { objetId }), x: b.x, y: b.y, contenu: contenu(b['contenu']), ...(b['baluchon'] === true && { baluchon: true as const, ...(positif(b['place']) > 0 && { place: positif(b['place']) }) }), ...(texte(b['charrette']) && { charrette: texte(b['charrette'])! }), ...etageLu(b['etage'], true), ...niveauLu(b['auNiveau']) };
  });
  const taches = lire<Tache>(v['taches'], (b, id) => {
    const genre = b['genre'] as GenreTache;
    const [sauvageId, exterieurId, marqueId, vers] = [texte(b['sauvageId']), texte(b['exterieurId']), texte(b['marqueId']), b['vers']];
    if (!point(b) || !TACHES.includes(genre) || !(positif(b['heures']) > 0) || (genre !== 'glaner' && genre !== 'prospecter' && !DE_NATURE.includes(genre) && !sauvageId && !exterieurId && !marqueId) || (genre === 'arracher_souche' && !marqueId) || (genre === 'deplacer_rocher' && !point(vers)) || (genre === 'glaner' && !Object.keys(contenu(b['produit'])).some((r) => Object.hasOwn(GLANAGE, r)))) return null;
    return {
      id, genre, priorite: priorite(b['priorite']), ...(sauvageId && { sauvageId }), ...(exterieurId && { exterieurId }), ...(marqueId && { marqueId }), x: b.x, y: b.y, rayon: positif(b['rayon'], 0.5), ...(texte(b['pour']) && { pour: texte(b['pour'])! }), ...(point(vers) && { vers: { x: vers.x, y: vers.y } }),
      heures: positif(b['heures']), fait: Math.min(positif(b['fait']), positif(b['heures'])), produit: contenu(b['produit']),
      ...(texte(b['objetId']) && { objetId: texte(b['objetId'])! }), ...(estObjet(b['besoin']) && { besoin: contenu(b['besoin']) }), ...(fini(b['voyages']) && { voyages: positif(b['voyages']) }),
    };
  });
  const parcelles = lire<Parcelle>(v['parcelles'], (b, id) => {
    const exterieurId = texte(b['exterieurId']);
    const cases = points(b['cases']);
    const surface = cases.length || positif(b['surface']);
    if (!point(b) || !(surface > 0) || typeof b['culture'] !== 'string' || !Object.hasOwn(CULTURES, b['culture'])) return null;
    return {
      id, culture: b['culture'] as IdCulture, priorite: priorite(b['priorite']), ...(exterieurId && { exterieurId }), cases, x: b.x, y: b.y, surface, sol: positif(b['sol'], 1), phase: parmi(b['phase'], PHASES, 'friche'), ...(ORIGINES.includes(b['origine'] as OrigineFriche) && { origine: b['origine'] as OrigineFriche }),
      ...(points(b['cachees']).length > 0 && { cachees: points(b['cachees']) }), ...(fini(b['pille']) && { pille: part(b['pille']) }), ...(b['risque'] === true && { risque: true as const }), ...(b['aReunir'] === true && { aReunir: true as const }),
      depuis: positif(b['depuis']), fait: positif(b['fait']), graines: positif(b['graines']), croissance: part(b['croissance']), herbes: part(b['herbes']), soin: part(b['soin'], 1), ...(part(b['araire']) > 0 && { araire: part(b['araire']) }), ...(b['fumer'] === true && { fumer: true as const }), ...(positif(b['epandu']) > 0 && { epandu: positif(b['epandu']) }), ...(b['fume'] === true && { fume: true as const }), ...(part(b['soif']) > 0 && { soif: part(b['soif']) }), ...(positif(b['arrose']) > 0 && { arrose: positif(b['arrose']) }), ...(['avant', 'ensuite'] as const).reduce((o, k) => (typeof b[k] === 'string' && Object.hasOwn(CULTURES, b[k]) ? { ...o, [k]: b[k] as IdCulture } : o), {} as Pick<Parcelle, 'avant' | 'ensuite'>),
    };
  });
  const avis = lire<Avis>(v['avis'], (b, id) => {
    const [babillardId, metier, voulu] = [texte(b['babillardId']), texte(b['metier']), texte(b['cherche'])];
    const cherche = voulu && Object.hasOwn(METIERS, voulu) ? (voulu as IdMetier) : undefined;
    const travail = cherche ? { travaux: [] } : consignes([b['travail']])[0];
    if (!babillardId || !travail) return null;
    return {
      id, babillardId, etat: parmi(b['etat'], ['a_afficher', 'affiche', 'a_retirer'] as const, 'a_afficher'), travail, permanent: b['permanent'] === true, priorite: priorite(b['priorite']), ...(metier && Object.hasOwn(METIERS, metier) && { metier: metier as IdMetier }), ...(cherche && { cherche }), bras: Math.max(1, positif(b['bras'], 1)),
      ...(b['entame'] === true && { entame: true as const }), pris: Array.isArray(b['pris']) ? b['pris'].filter((x): x is string => typeof x === 'string') : [], ...(fini(b['salaire']) && { salaire: positif(b['salaire']) }),
    };
  });
  // Leurs identifiants sont ceux des objets de l'état : ils ne comptent pas parmi ceux de la simulation.
  const uniques = <T extends { id: string }>(liste: T[]): T[] => [...new Map(liste.map((x) => [x.id, x])).values()];
  const chantiers = uniques(liste(v['chantiers']).flatMap((b): Chantier[] => {
    const [id, vers, type] = [texte(b['id']), finition(b['vers']), texte(b['type'])];
    const genre = parmi(b['genre'], ['maison', 'meuble', 'exterieur', 'trace', 'amelioration', 'mur', 'pont', 'sol', 'roche'] as const, 'meuble');
    if (!id || !point(b) || (genre === 'amelioration' && !vers && !(type && Object.values(PALIERS).includes(type)))) return [];
    return [{
      id, genre, etape: parmi(b['etape'], ETAPES, genre === 'maison' ? 'piquets' : 'ouvrage'), fait: positif(b['fait']), total: positif(b['total']), ...(type && { type }), ...(fini(b['mesure']) && { mesure: positif(b['mesure']) }),
      apporte: contenu(b['apporte']), priorite: priorite(b['priorite']), x: b.x, y: b.y, soin: positif(b['soin']), heures: positif(b['heures']), ...(vers && { vers }), ...(b['transforme'] === true && { transforme: true as const }), ...(b['tarif'] === 2 && { tarif: 2 as const }), ...(fini(b['absent']) && { absent: positif(b['absent']) }),
    }];
  }));
  const tailleDuRange = (s: Brut): NonNullable<Fait['sorti']> => ({ modele: positif(s['modele']), graine: positif(s['graine']), ...(texte(s['teinte']) && { teinte: texte(s['teinte'])! }), ...(fini(s['l']) && { l: positif(s['l']) }), ...(fini(s['h']) && { h: positif(s['h']) }), ...((s['richesse'] === 1 || s['richesse'] === 2 || s['richesse'] === 3) && { richesse: s['richesse'] }) });
  const faits = uniques(liste(v['faits']).flatMap((b): Fait[] => {
    const [id, type, f] = [texte(b['id']), texte(b['type']), finition(b['finition'])];
    if (!id || !type || !point(b)) return [];
    return [{ id, genre: parmi(b['genre'], ['meuble', 'exterieur', 'trace'] as const, 'meuble'), type, x: b.x, y: b.y, ...(fini(b['mesure']) && { mesure: positif(b['mesure']) }), qualite: part(b['qualite'], 1), ...(f && { finition: f }), ...(b['tarif'] === 2 && { tarif: 2 as const }), ...(b['offert'] === true && { offert: true as const }), ...(fini(b['enTrop']) && { enTrop: positif(b['enTrop']) }), ...(fini(b['plante']) && { plante: positif(b['plante']) }), ...(estObjet(b['sorti']) && { sorti: tailleDuRange(b['sorti']) }) }];
  }));
  /** La maison qui tient debout pendant qu'on l'agrandit. Illisible : on l'oublie, et la maison se montre entière. */
  const debout = (x: unknown): PlanMaison | null => {
    if (!estObjet(x) || !point(x) || !fini(x['angle'])) return null;
    const { id, toit, graine, x: px, y: py, angle } = x as Brut & Vec;
    if (typeof id !== 'string' || typeof toit !== 'string' || !Object.hasOwn(TOITS, toit) || !fini(graine)) return null;
    let abime = false;
    const jamais = (): never => { throw new Error('plan abîmé'); };
    try {
      const plan = lireMurs({ id, x: px, y: py, angle: angle as number, toit, graine, ...lireHabitudes(x as Brut), ...(texte(x['proprietaire']) && { proprietaire: texte(x['proprietaire'])! }) }, x, { ...(lireNom(id) && { balcons: true as const }), identifier: (brut) => brut as string, neuf: jamais, reparer: () => { abime = true; } });
      return abime ? null : plan;
    } catch {
      return null;
    }
  };
  const batis = uniques(liste(v['batis']).flatMap((b): BatiMaison[] => {
    const id = texte(b['id']);
    if (!id || !point(b)) return [];
    const avant = debout(b['debout']);
    return [{ id, pieces: Array.isArray(b['pieces']) ? b['pieces'].filter((x): x is string => typeof x === 'string') : [], x: b.x, y: b.y, ...(texte(b['de']) && { de: texte(b['de'])! }), ...(Array.isArray(b['ote']) && { ote: b['ote'].filter(point).map((p) => ({ x: p.x, y: p.y })) }), ...(estObjet(b['reperes']) && { reperes: Object.fromEntries(Object.entries(b['reperes']).flatMap(([k, p]) => (point(p) ? [[k, { x: p.x, y: p.y }]] : []))) }), ...(avant && { debout: avant }), postes: postesLus(b['postes']), ...(estObjet(b['offerts']) && { offerts: postesLus(b['offerts']) }), ...(fini(b['enTrop']) && { enTrop: positif(b['enTrop']) }) }];
  }));
  const finVec = (v: Vec): Vec => ({ x: v.x, y: v.y });
  const bouts = (o: Brut): Bout[] => liste(o['bouts']).flatMap((b): Bout[] => {
    const [cle, a, z] = [texte(b['cle']), b['a'], b['b']];
    return cle && /^(mur|porte|fenetre|trace|portail|pont|tablier)\//.test(cle) && point(a) && point(z) ? [{ cle, a: finVec(a), b: finVec(z), ...(b['offert'] === true && { offert: true as const }), ...(fini(b['enTrop']) && { enTrop: positif(b['enTrop']) }), ...(fini(b['plante']) && { plante: Math.floor(b['plante'] as number) }) }] : [];
  });
  const sols = (o: Brut): SolBati[] => uniques(liste(o['sols']).flatMap((b): SolBati[] => {
    const [id, cases, offerts] = [texte(b['id']), masque(b['cases']), masque(b['offerts'])];
    return id && cases ? [{ id, cases, ...(offerts && { offerts }), ...(fini(b['enTrop']) && { enTrop: positif(b['enTrop']) }) }] : [];
  }));
  /** Ce que partagent un meuble rangé et un meuble sur l'étal. */
  const objet = (b: Brut) => {
    const [id, type, f, teinte] = [texte(b['id']), texte(b['type']), finition(b['finition']), texte(b['teinte'])];
    return id && type && Object.hasOwn(MEUBLES, type) && f ? { id, type, modele: positif(b['modele']), graine: positif(b['graine']), finition: f, qualite: part(b['qualite'], 1), ...(teinte && { teinte }), ...(fini(b['l']) && { l: positif(b['l']) }), ...(fini(b['h']) && { h: positif(b['h']) }) } : null;
  };
  const forme = (x: unknown): FormeRoche | null => (x === 'carriere' || x === 'galerie' || x === 'salle' ? x : null);
  const coin = (x: Brut): { x: number; y: number } | null => (Number.isSafeInteger(x['x']) && Number.isSafeInteger(x['y']) ? { x: x['x'] as number, y: x['y'] as number } : null);
  const meublesRoche = (x: unknown): Pick<NonNullable<Simulation['montagne']>, 'meubles' | 'aRendre'> => {
    const l = liste(x).flatMap((b): MeublePose[] => {
      const [id, type, teinte] = [texte(b['id']), texte(b['type']), texte(b['teinte'])];
      return id && type && Object.hasOwn(MEUBLES, type) && point(b) ? [{ id, type, modele: positif(b['modele']), graine: positif(b['graine']), maisonId: null, x: (b as Vec).x, y: (b as Vec).y, angle: fini(b['angle']) ? b['angle'] : 0, ...(fini(b['l']) && { l: positif(b['l']) }), ...(fini(b['h']) && { h: positif(b['h']) }), ...(teinte && { teinte }) }] : [];
    });
    return l.length ? { meubles: l, aRendre: true } : {};
  };
  const montagne = (o: Brut): Simulation['montagne'] => {
    const vues = new Set<string>();
    const [trouve, taille] = [o['trouve'], o['taille']];
    const rangs = (x: unknown): number[] => (Array.isArray(x) ? [...new Set(x.filter((n): n is number => Number.isSafeInteger(n) && n >= 0))] : []);
    return {
      creusees: liste(o['creusees']).flatMap((b): CaseCreusee[] => {
        const [c, f] = [coin(b), forme(b['forme'])];
        const la = etageLu(b['etage']);
        // La même case, à deux étages, en fait deux.
        const cle = `${c?.x},${c?.y},${la.etage ?? -1}`;
        if (!c || !f || vues.has(cle)) return [];
        vues.add(cle);
        return [{ ...c, forme: f, depuis: positif(b['depuis']), ...la }];
      }),
      projets: lire<ProjetRoche>(o['projets'], (b, id) => {
        const [f, cases] = [forme(b['forme']), liste(b['cases']).flatMap((c) => coin(c) ?? [])];
        return f && cases.length ? { id, forme: f, cases, ...(b['porte'] === true && { porte: true as const }), ...etageLu(b['etage']), ...(b['puits'] === true && { puits: true as const }) } : null;
      }),
      connus: rangs(o['connus']),
      ...(estObjet(trouve) && point(trouve) && { trouve: { pas: positif((trouve as Brut)['pas']), gisements: rangs((trouve as Brut)['gisements']), x: trouve.x, y: trouve.y } }),
      ...(estObjet(taille) && (positif(taille['voulus']) > 0 || positif(taille['fait']) > 0) && { taille: { voulus: positif(taille['voulus']), fait: positif(taille['fait']) } }),
      ...(meublesRoche(o['meubles'])),
      ...relireEtages(o),
    };
  };
  const creuse = estObjet(v['montagne']) ? montagne(v['montagne']) : undefined;
  const nombres = (x: unknown): Record<string, number> => (estObjet(x) ? (Object.fromEntries(Object.entries(x).filter(([, n]) => fini(n) && n > 0)) as Record<string, number>) : {});
  const chariot = (o: Brut): Caravane | null => {
    const lot = { ...LOT_VIDE, ...table(o['lot'], LOT_VIDE, (n) => fini(n) && n >= 0) };
    const objetId = texte(o['objetId']);
    if (!objetId || !point(o)) return null;
    return {
      objetId, x: o.x, y: o.y, lot, lits: Array.isArray(o['lits']) ? o['lits'].filter((x): x is string => typeof x === 'string') : [],
      maisons: liste(o['maisons']).flatMap((b): MaisonMontee[] => { const id = texte(b['id']); return id ? [{ id, salles: Array.isArray(b['salles']) ? b['salles'].filter((x): x is string => typeof x === 'string') : [], pris: table(b['pris'], LOT_VIDE, (n) => fini(n) && n > 0), montes: nombres(b['montes']) }] : []; }),
    };
  };
  const caravane = estObjet(v['caravane']) ? chariot(v['caravane']) : null;
  const ranges = lire<MeubleRange>(v['ranges'], (b) => {
    const [o, avant] = [objet(b), b['avant']];
    return o && { ...o, ...(b['offert'] === true && { offert: true as const }), maisonId: texte(b['maisonId']) ?? '', depuis: positif(b['depuis']), ...(point(avant) && { avant: { x: avant.x, y: avant.y, angle: fini((avant as unknown as Brut)['angle']) ? ((avant as unknown as Brut)['angle'] as number) : 0 } }), ...(b['revenu'] === true && { revenu: true as const }), ...((b['richesse'] === 1 || b['richesse'] === 2 || b['richesse'] === 3) && { richesse: b['richesse'] }) };
  });
  // Les meubles de l'étal, lus ici car leurs identifiants comptent avec les autres.
  personnes.forEach((p, i) => {
    const brut = liste(v['personnes']).find((b) => b['id'] === p.id)?.['etal'];
    if (p.etal && estObjet(brut) && Array.isArray(brut['meubles'])) personnes[i] = { ...p, etal: { ...p.etal, meubles: lire<MeubleEtal>(brut['meubles'], (b) => { const o = objet(b); return o && { ...o, prix: positif(b['prix']) }; }) } };
  });
  const pistes = uniques(liste(v['pistes']).flatMap((b): PisteGens[] => {
    const id = texte(b['id']);
    const pts = liste(b['points']).flatMap((p) => (fini(p['x']) && fini(p['y']) ? [{ x: p['x'], y: p['y'], pas: positif(p['pas']) }] : []));
    return id && pts.length > 1 ? [{ id, qui: texte(b['qui']) ?? id, graine: positif(b['graine']), depart: positif(b['depart']), points: pts }] : [];
  }));
  const trajets = uniques(liste(v['trajets']).flatMap((b): TrajetFoule[] => {
    const [id, chemin] = [texte(b['id']), points(b['chemin'])];
    return id && chemin.length > 1 ? [{ id, chemin, passages: positif(b['passages']), pas: positif(b['pas']) }] : [];
  }));
  const ramasses = lire<EndroitRamasse>(v['ramasses'], (b, id) => {
    const [ressource, sauvageId, exterieurId] = [texte(b['ressource']), texte(b['sauvageId']), texte(b['exterieurId'])];
    return point(b) && ressource && Object.hasOwn(GLANAGE, ressource) ? { id, ressource: ressource as keyof typeof RESSOURCES, ...(sauvageId && { sauvageId }), ...(exterieurId && { exterieurId }), x: b.x, y: b.y, pris: positif(b['pris']), depuis: positif(b['depuis']) } : null;
  });
  // Leur identifiant est celui de l'arbre.
  const entames = uniques(liste(v['entames']).flatMap((b): ArbreEntame[] => {
    const [id, heures, bois] = [texte(b['id']), positif(b['heures']), positif(b['bois'])];
    return id && heures > 0 && bois > 0 ? [{ id, heures, fait: Math.min(positif(b['fait']), heures), bois, donne: Math.min(positif(b['donne']), bois), ...(fini(b['tombe']) && { tombe: positif(b['tombe']) }) }] : [];
  }));
  const jeunes = uniques(liste(v['jeunes']).flatMap((b): JeuneEau[] => {
    const id = texte(b['id']);
    return id && fini(b['mouille']) ? [{ id, mouille: positif(b['mouille']), retard: positif(b['retard']), ...(fini(b['sec']) && { sec: Math.floor(positif(b['sec'])) }) }] : [];
  }));
  const lettres = lire<Lettre>(v['lettres'], (b, id) => ({ id, genre: parmi(b['genre'], ['bon_terrain', 'moisson', 'maison', 'rang'] as const, 'bon_terrain'), surface: positif(b['surface']), ...(b['genre'] === 'rang' && { rang: Math.max(2, Math.min(6, Math.floor(positif(b['rang'])))) }), ...(fini(b['recue']) && { recue: positif(b['recue']) }), ...(b['lue'] === true && { lue: true as const }) }));
  const outillage = estObjet(v['outillage']) ? v['outillage'] : {};
  const objets = new Set<string>();
  const fruitiers = liste(v['fruitiers']).flatMap((b): Fruitier[] => {
    const id = texte(b['id']);
    if (!id || objets.has(id)) return [];
    objets.add(id);
    return [{ id, depuis: positif(b['depuis']), cueilli: positif(b['cueilli']), fait: positif(b['fait']) }];
  });
  const marques = lire<MarqueSol>(v['marques'], (b, id) => (point(b) ? { id, genre: parmi(b['genre'], ['souche', 'terre_nue'] as const, 'terre_nue'), x: b.x, y: b.y, rayon: positif(b['rayon'], 0.5), depuis: positif(b['depuis']), ...(texte(b['arbre']) && (b['arbre'] === '?' || ficheExterieur(texte(b['arbre'])!)?.categorie === 'arbre') && { arbre: texte(b['arbre'])! }), ...(positif(b['fait']) > 0 && { fait: positif(b['fait']) }), ...(b['replante'] === true && { replante: true as const }) } : null));
  const bilan = estObjet(v['bilan']) ? v['bilan'] : {};
  // Seulement ceux que donne `nouvelId` : une réserve porte le numéro de son meuble, compté par le modèle.
  const numeros = [...ids].map((id) => Number(/^(?:avis|bete|bache|enclos|pre|charge|charrette|brouette|endroit|journalier|marchand|marque|occasion|ordre|roche|parcelle|lettre|messager|tache|sol)-(\d+)$/.exec(id)?.[1] ?? 0)).filter(Number.isSafeInteger);
  const at = v['attelage'];
  const betes = estObjet(at) ? lire<Bete>(at['betes'], (b, id) => (point(b) && point(b['piquet']) ? {
    id, espece: parmi(b['espece'], ['ane', 'cheval'] as const, 'ane'), nom: texte(b['nom']) ?? 'Grisou', ...poseLue(b)!, faim: part(b['faim']), fatigue: part(b['fatigue']), etat: part(b['etat'], 1), piquet: { x: b['piquet'].x, y: b['piquet'].y },
    ...(b['choisi'] === true && { choisi: true as const }), ...(texte(b['meneur']) && { meneur: texte(b['meneur'])! }), ...(b['demande'] === true && { demande: true as const }), ...(fini(b['malade']) && { malade: positif(b['malade']) }),
    ...((va) => va.length && { va })(liste(b['va']).flatMap((q) => (point(q) ? [{ x: q.x, y: q.y }] : []))),
  } : null)) : [];
  const attelage: Attelage | null = estObjet(at) ? {
    betes, charrettes: lire<Charrette>(at['charrettes'], (b, id) => (poseLue(b) ? { id, ...poseLue(b)! } : null)), ...(poseLue(at['araire']) && { araire: poseLue(at['araire'])! }), ...((at['confie'] === true || personnes.some((p) => p.confie)) && { confie: true as const }), ...(Array.isArray(at['brouettes']) && { brouettes: lire<Charrette>(at['brouettes'], (b, id) => (poseLue(b) ? { id, ...poseLue(b)! } : null)) }),
    ...(estObjet(at['ouvrage']) && { ouvrage: { quoi: parmi(at['ouvrage']['quoi'], ['araire', 'charrette', 'brouette'] as const, 'araire'), fait: positif(at['ouvrage']['fait']) } }), ...(typeof at['seul'] === 'boolean' && { seul: at['seul'] }),
  } : null;
  const entier = (n: unknown): number => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0);
  return {
    ...((v['seulement'] === 'deplacements' || v['seulement'] === 'recolte') && { seulement: v['seulement'] as 'deplacements' | 'recolte' }), pas: entier(v['pas']), personnes, stocks, pieces: positif(v['pieces']), taches, parcelles, fruitiers, marques,
    ...(Array.isArray(v['avis']) && { avis }),
    ...(fini(v['marche']) && { marche: entier(v['marche']) }), ...((d) => (estObjet(d) && positif(d['reste']) > 0 ? { marchandDoit: { reste: positif(d['reste']), part: positif(d['part']) || positif(d['reste']) } } : {}))(v['marchandDoit']),
    ...(v['visiteurs'] === true && { visiteurs: true as const }),
    ...(estObjet(v['venus']) && { venus: { nombre: entier(v['venus']['nombre']), pas: entier(v['venus']['pas']), ...(fini(v['venus']['refus']) && { refus: entier(v['venus']['refus']) }) } }),
    ...(estObjet(v['intendants']) && { intendants: Object.fromEntries(Object.entries(v['intendants']).filter((x): x is [string, string] => typeof x[1] === 'string')) }),
    ...(Array.isArray(v['faits']) && Array.isArray(v['batis']) && { faits, batis }), ...(estObjet(v['ouvrages']) && { ouvrages: { bouts: bouts(v['ouvrages']), sols: sols(v['ouvrages']) } }), ...(caravane && { caravane }), ...(attelage && { attelage }), ...(creuse && { montagne: creuse }), ...(estObjet(v['terrassement']) && { terrassement: relireTerrassement(v['terrassement']) }), ...(creuse && estObjet(v['legendes']) && { legendes: relireLegendes(v['legendes']) }), ...(Array.isArray(v['ranges']) && { ranges }), ...relireNature(v), ...((o) => o && { outils: o })(relireOutils(v['outils'])), ...((l) => l && { lecons: l })(relireLecons(v['lecons'])), ...((c) => c && { cuisine: c })(lireCuisine(v['cuisine'])),
    ...((r) => r && { richesse: r })(relireRichesse(v['richesse'])), ...((s) => s && { soif: s })(relireSoif(v['soif'])), ...((f) => f && { fours: f })(relireFours(v['fours'])), ...((t) => t && { triche: t })(relireTriche(v['triche'])), ...((s) => s && { sentiers: s })(relireSentiers(v['sentiers'])), ...((l) => l && { entrepots: l })(relireEntrepots(v['entrepots'], RESSOURCES)), ...((l) => l && { lieux: l })(relireLieux(v['lieux'])), ...(v['metiersNouveaux'] === true && { metiersNouveaux: true as const }),
    ...((d) => d && { demeures: d })(relireDemeures(v['demeures'], (x) => debout(x), contenu)),
    ...((e) => e && { elevage: e })(relireElevage(v['elevage'], contenu)), ...((f) => f && { familles: f })(relireFamilles(v['familles'])), ...((l) => l && { lignee: l })(relireLignee(v['lignee'])), ...((p) => p && { prets: p })(relirePrets(v['prets'])), ...((c) => c && { chasse: c })(relireChasse(v['chasse'])), ...((t) => t && { meteo: t })(relireMeteo(v['meteo'])), ...((r) => r && { roles: r })(relireRoles(v['roles'])), ...((x) => x && { vin: x })(relireVin(v['vin'])), ...((t) => t && { treilles: t })(relireTreilles(v['treilles'])),
    chantiers, ...(estObjet(v['installe']) && fini(v['installe']['jour']) && { installe: { jour: entier(v['installe']['jour']), ...(texte(v['installe']['maisonId']) && { maisonId: texte(v['installe']['maisonId'])! }) } }), lettres, terrainOffert: positif(v['terrainOffert']),
    outillage: { fortune: positif(outillage['fortune']), usureFer: positif(outillage['usureFer']), usureFortune: positif(outillage['usureFortune']), taille: positif(outillage['taille']), ...(fini(outillage['sciage']) && { sciage: positif(outillage['sciage']) }) },
    importances: table(v['importances'], TRAVAUX, (n) => n === 0 || n === 1 || n === 2 || n === 3) as Simulation['importances'],
    inaccessibles: estObjet(v['inaccessibles']) ? (Object.fromEntries(Object.entries(v['inaccessibles']).filter(([, n]) => fini(n))) as Record<string, number>) : {},
    ...((c) => c && { cases: c })(relireCases(v['cases'], RESSOURCES)), ...((c) => c && { collecte: c })(relireCollecte(v['collecte'])), ...((c) => c && { terres: c })(relireTerres(v['terres'], (x) => relireZone(x, Infinity))), ...((c) => c && { listesLaissees: c })(relireListes(v['listesLaissees'], consignes)), ...(v['rangeSeul'] === false && { rangeSeul: false as const }), ...(v['travailSeul'] === false && { travailSeul: false as const }), ...((x) => x && { fabrication: x })(relireFabrication(v['fabrication'])), ...(v['moissonne'] === true && { moissonne: true as const }), ...(fini(v['grace']) && { grace: positif(v['grace']) }),
    ...(point(v['tasDegage']) && { tasDegage: { pas: positif((v['tasDegage'] as unknown as Brut)['pas']), x: v['tasDegage'].x, y: v['tasDegage'].y } }),
    ...(estObjet(v['avancees']) && { avancees: Object.fromEntries(Object.entries(v['avancees']).flatMap(([k, x]) => (estObjet(x) && typeof x['ou'] === 'string' ? [[k, { ou: x['ou'], pas: positif(x['pas']) }]] : []))) }),
    ...(estObjet(v['motifs']) && { motifs: Object.fromEntries(Object.entries(v['motifs']).filter((x): x is [string, Motif] => MOTIFS.includes(x[1] as Motif))) }),
    ...(entames.length > 0 && { entames }), ...(jeunes.length > 0 && { jeunes }), ...(Array.isArray(v['ramasses']) && { ramasses }), ...(Array.isArray(v['pistes']) && { pistes }), ...(Array.isArray(v['trajets']) && { trajets }),
    enleves: Array.isArray(v['enleves']) ? v['enleves'].filter((x): x is string => typeof x === 'string') : [],
    bilan: Object.fromEntries(CAUSES.map((c) => [c, contenu(bilan[c])])) as Record<Cause, Contenu>,
    numero: Math.max(entier(v['numero']), ...numeros, ...(relireEntrepots(v['entrepots'], RESSOURCES) ?? []).map((e) => entier(Number(/^entrepot-(\d+)$/.exec(e.id)?.[1] ?? 0)))),
  };
}
