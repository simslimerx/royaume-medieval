import { METIERS, type IdMetier } from '../donnees/metiers';
import { RESSOURCES } from '../donnees/ressources';
import type { Vec } from '../rendu/contrat';
import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { ETAPES_CHANTIER } from './donnees/chantiers';
import type { Motif } from './chemin';
import type { EndroitRamasse, PisteGens, TrajetFoule, Activite, Avis, BatiMaison, Cause, Chantier, Fait, IdEtape, Lettre, Consigne, Contenu, Fruitier, GenreActivite, GenreTache, GenreTravail, IdCulture, MarqueSol, Ordre, OrigineFriche, Parcelle, Personne, PhaseParcelle, Priorite, Simulation, Stock, Tache } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { CULTURES, GLANAGE, TRAVAUX } from './donnees/travaux';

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

const GENRES: readonly GenreActivite[] = ['oisif', 'travailler', 'porter', 'manger', 'dormir', 'se_chauffer', 'souffler', 'se_deplacer', 'vaquer'];
const TACHES: readonly GenreTache[] = ['arracher_souche', 'abattre', 'enlever_rocher', 'deplacer_rocher', 'debroussailler', 'glaner'];
const PHASES: readonly PhaseParcelle[] = ['friche', 'bechee', 'pousse', 'mure'];
const ORIGINES: readonly OrigineFriche[] = ['moisson', 'gel', 'perdue'];
const CAUSES: readonly Cause[] = ['depart', 'recolte', 'fabrique', 'rendu', 'mange', 'brule', 'utilise', 'use', 'perdu'];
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
    if (debut) res[`${debut}/${genre}/${materiau}`] ??= q;
  }
  return res;
}
const finition = (v: unknown): IdFinition | null => (typeof v === 'string' && Object.hasOwn(FINITIONS, v) ? (v as IdFinition) : null);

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
    ...(point(lieu) && { lieu: { x: lieu.x, y: lieu.y, portee: positif((lieu as unknown as Brut)['portee'], 1) } }),
    ...(fini(v['reste']) && { reste: Math.max(0, v['reste']) }), ...(v['halte'] === true && { halte: true as const }), ...(v['dit'] === true && { dit: true as const }), ...(t('ordre') && { ordre: t('ordre')! }), ...(estObjet(v['repas']) && { repas: contenu(v['repas']) }), ...(v['cuit'] === true && { cuit: true as const }),
  } satisfies Activite;
  // Une occupation à laquelle il manque l'essentiel : la personne en choisira une autre.
  const bonne = (a.genre !== 'porter' || (a.cle?.[0] === 'c' && (a.etape !== 'faire' || a.reste !== undefined)) || (a.vers && a.ressource && (a.etape === 'livrer' || a.de))) && (a.genre !== 'manger' || a.etape !== 'faire' || a.reste !== undefined) && ((a.genre !== 'dormir' && a.genre !== 'se_chauffer') || a.etape === 'faire' || a.lieu) && (a.genre !== 'se_chauffer' || a.de) && (a.genre !== 'se_deplacer' || a.lieu) && (a.genre !== 'vaquer' || (a.lieu && a.reste !== undefined));
  return bonne ? a : rien;
}

function ordre(b: Brut, id: string): Ordre | null {
  const genre = parmi(b['genre'], ['aller', 'travailler', 'porter', 'manger', 'dormir', 'prevenir'] as const, 'aller');
  const [lieu, cle, ressource, de, vers, donnePar, personneId] = [b['lieu'], texte(b['cle']), texte(b['ressource']), texte(b['de']), texte(b['vers']), texte(b['donnePar']), texte(b['personneId'])];
  if (!donnePar || (genre === 'aller' && !point(lieu)) || (genre === 'travailler' && !cle) || (genre === 'prevenir' && !personneId) || (genre === 'porter' && (!de || !ressource || !Object.hasOwn(RESSOURCES, ressource)))) return null;
  return {
    id, donnePar, transmis: b['transmis'] !== false, ...(b['remplace'] === true && { remplace: true as const }), genre, ...(point(lieu) && { lieu: { x: lieu.x, y: lieu.y } }), ...(cle && { cle }),
    ...(PHASES.includes(b['phase'] as PhaseParcelle) && { phase: b['phase'] as PhaseParcelle }), ...(ressource && { ressource: ressource as keyof typeof RESSOURCES }), ...(de && { de }), ...(vers && { vers }), ...(personneId && { personneId }),
    ...(b['entame'] === true && { entame: true as const }),
  };
}
const consignes = (v: unknown): Consigne[] =>
  liste(v).flatMap((b): Consigne[] => {
    const travaux = Array.isArray(b['travaux']) ? b['travaux'].filter((g): g is GenreTravail => typeof g === 'string' && Object.hasOwn(TRAVAUX, g)) : [];
    const [zone, parcelleId] = [b['zone'], texte(b['parcelleId'])];
    return travaux.length ? [{ travaux, ...(point(zone) && { zone: { x: zone.x, y: zone.y, rayon: positif((zone as unknown as Brut)['rayon'], 1) } }), ...(parcelleId && { parcelleId }) }] : [];
  });
/** Champs facultatifs d'une personne. */
function facultatifs(b: Brut): Pick<Personne, 'refus' | 'passage' | 'aDeux' | 'entame' | 'cherche' | 'sillage' | 'enjambe' | 'file' | 'metres' | 'visite' | 'contrat' | 'parente' | 'consignesEnAttente'> {
  const [refus, attente, contrat, parente, visite] = [b['refus'], b['consignesEnAttente'], b['contrat'], b['parente'], b['visite']];
  const parents = estObjet(parente) && Array.isArray(parente['parents']) ? parente['parents'].filter((x): x is string => typeof x === 'string') : null;
  return {
    ...(estObjet(attente) && texte(attente['donnePar']) && { consignesEnAttente: { donnePar: texte(attente['donnePar'])!, liste: consignes(attente['liste']) } }),
    ...(estObjet(refus) && texte(refus['phrase']) && { refus: { phrase: texte(refus['phrase'])!, pas: positif(refus['pas']) } }),
    ...(texte(b['passage']) && { passage: texte(b['passage'])! }), ...(texte(b['aDeux']) && { aDeux: texte(b['aDeux'])! }), ...(fini(b['entame']) && { entame: part(b['entame']) }), ...(fini(b['cherche']) && { cherche: positif(b['cherche']) }), ...(estObjet(b['sillage']) && point(b['sillage']['depart']) && point(b['sillage']['fin']) && { sillage: { depart: { x: b['sillage']['depart'].x, y: b['sillage']['depart'].y }, points: points(b['sillage']['points']), fin: { x: b['sillage']['fin'].x, y: b['sillage']['fin'].y } } }), ...(b['enjambe'] === true && { enjambe: true as const }), ...(fini(b['file']) && { file: positif(b['file']) }), ...(fini(b['metres']) && { metres: positif(b['metres']) }),
    ...(estObjet(visite) && texte(visite['lettreId']) && point(visite['sortie']) && { visite: { lettreId: texte(visite['lettreId'])!, etape: parmi(visite['etape'], ['aller', 'repartir'] as const, 'repartir'), sortie: { x: visite['sortie'].x, y: visite['sortie'].y }, depuis: positif(visite['depuis']) } }),
    ...(estObjet(contrat) && { contrat: { salaire: positif(contrat['salaire']), payeJusqua: positif(contrat['payeJusqua']) } }),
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
      besoins: { faim: part(n['faim']), sommeil: part(n['sommeil']), froid: part(n['froid']), repos: part(n['repos']) }, moral: part(b['moral'], 0.6), regime: Array.isArray(b['regime']) ? b['regime'].filter((r): r is keyof typeof RESSOURCES => typeof r === 'string' && Object.hasOwn(RESSOURCES, r)) : [], sante: part(b['sante'], 1), activite: activite(b['activite']), chemin: points(b['chemin']),
    };
  });
  if (!personnes.length) return null;
  const stocks = lire<Stock>(v['stocks'], (b, id) => {
    const genre = parmi(b['genre'], ['reserve', 'foyer', 'sol'] as const, 'sol');
    const objetId = texte(b['objetId']);
    if (!point(b) || (genre !== 'sol' && !objetId)) return null;
    return { id, genre, ...(objetId && { objetId }), x: b.x, y: b.y, contenu: contenu(b['contenu']), ...(b['baluchon'] === true && { baluchon: true as const }) };
  });
  const taches = lire<Tache>(v['taches'], (b, id) => {
    const genre = b['genre'] as GenreTache;
    const [sauvageId, exterieurId, marqueId, vers] = [texte(b['sauvageId']), texte(b['exterieurId']), texte(b['marqueId']), b['vers']];
    if (!point(b) || !TACHES.includes(genre) || !(positif(b['heures']) > 0) || (genre !== 'glaner' && !sauvageId && !exterieurId && !marqueId) || (genre === 'arracher_souche' && !marqueId) || (genre === 'deplacer_rocher' && !point(vers)) || (genre === 'glaner' && !Object.keys(contenu(b['produit'])).some((r) => Object.hasOwn(GLANAGE, r)))) return null;
    return {
      id, genre, priorite: priorite(b['priorite']), ...(sauvageId && { sauvageId }), ...(exterieurId && { exterieurId }), ...(marqueId && { marqueId }), x: b.x, y: b.y, rayon: positif(b['rayon'], 0.5), ...(texte(b['pour']) && { pour: texte(b['pour'])! }), ...(point(vers) && { vers: { x: vers.x, y: vers.y } }),
      heures: positif(b['heures']), fait: Math.min(positif(b['fait']), positif(b['heures'])), produit: contenu(b['produit']),
    };
  });
  const parcelles = lire<Parcelle>(v['parcelles'], (b, id) => {
    const exterieurId = texte(b['exterieurId']);
    const cases = points(b['cases']);
    const surface = cases.length || positif(b['surface']);
    if (!point(b) || !(surface > 0) || typeof b['culture'] !== 'string' || !Object.hasOwn(CULTURES, b['culture'])) return null;
    return {
      id, culture: b['culture'] as IdCulture, priorite: priorite(b['priorite']), ...(exterieurId && { exterieurId }), cases, x: b.x, y: b.y, surface, sol: positif(b['sol'], 1), phase: parmi(b['phase'], PHASES, 'friche'), ...(ORIGINES.includes(b['origine'] as OrigineFriche) && { origine: b['origine'] as OrigineFriche }),
      ...(fini(b['pille']) && { pille: part(b['pille']) }), ...(b['risque'] === true && { risque: true as const }),
      depuis: positif(b['depuis']), fait: positif(b['fait']), graines: positif(b['graines']), croissance: part(b['croissance']), herbes: part(b['herbes']), soin: part(b['soin'], 1),
    };
  });
  const avis = lire<Avis>(v['avis'], (b, id) => {
    const [babillardId, travail, metier] = [texte(b['babillardId']), consignes([b['travail']])[0], texte(b['metier'])];
    if (!babillardId || !travail) return null;
    return {
      id, babillardId, etat: parmi(b['etat'], ['a_afficher', 'affiche', 'a_retirer'] as const, 'a_afficher'), travail, permanent: b['permanent'] === true, priorite: priorite(b['priorite']), ...(metier && Object.hasOwn(METIERS, metier) && { metier: metier as IdMetier }), bras: Math.max(1, positif(b['bras'], 1)),
      pris: Array.isArray(b['pris']) ? b['pris'].filter((x): x is string => typeof x === 'string') : [], ...(fini(b['salaire']) && { salaire: positif(b['salaire']) }),
    };
  });
  // Leurs identifiants sont ceux des objets de l'état : ils ne comptent pas parmi ceux de la simulation.
  const uniques = <T extends { id: string }>(liste: T[]): T[] => [...new Map(liste.map((x) => [x.id, x])).values()];
  const chantiers = uniques(liste(v['chantiers']).flatMap((b): Chantier[] => {
    const [id, vers, type] = [texte(b['id']), finition(b['vers']), texte(b['type'])];
    const genre = parmi(b['genre'], ['maison', 'meuble', 'exterieur', 'trace', 'amelioration'] as const, 'meuble');
    if (!id || !point(b) || (genre === 'amelioration' && !vers)) return [];
    return [{
      id, genre, etape: parmi(b['etape'], ETAPES, genre === 'maison' ? 'piquets' : 'ouvrage'), fait: positif(b['fait']), total: positif(b['total']), ...(type && { type }), ...(fini(b['mesure']) && { mesure: positif(b['mesure']) }),
      apporte: contenu(b['apporte']), priorite: priorite(b['priorite']), x: b.x, y: b.y, soin: positif(b['soin']), heures: positif(b['heures']), ...(vers && { vers }), ...(b['transforme'] === true && { transforme: true as const }), ...(fini(b['absent']) && { absent: positif(b['absent']) }),
    }];
  }));
  const faits = uniques(liste(v['faits']).flatMap((b): Fait[] => {
    const [id, type, f] = [texte(b['id']), texte(b['type']), finition(b['finition'])];
    if (!id || !type || !point(b)) return [];
    return [{ id, genre: parmi(b['genre'], ['meuble', 'exterieur', 'trace'] as const, 'meuble'), type, x: b.x, y: b.y, ...(fini(b['mesure']) && { mesure: positif(b['mesure']) }), qualite: part(b['qualite'], 1), ...(f && { finition: f }), ...(b['offert'] === true && { offert: true as const }), ...(fini(b['enTrop']) && { enTrop: positif(b['enTrop']) }) }];
  }));
  const batis = uniques(liste(v['batis']).flatMap((b): BatiMaison[] => {
    const id = texte(b['id']);
    if (!id || !point(b)) return [];
    return [{ id, pieces: Array.isArray(b['pieces']) ? b['pieces'].filter((x): x is string => typeof x === 'string') : [], x: b.x, y: b.y, postes: postesLus(b['postes']), ...(estObjet(b['offerts']) && { offerts: postesLus(b['offerts']) }), ...(fini(b['enTrop']) && { enTrop: positif(b['enTrop']) }) }];
  }));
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
    const [ressource, sauvageId] = [texte(b['ressource']), texte(b['sauvageId'])];
    return point(b) && ressource && Object.hasOwn(GLANAGE, ressource) ? { id, ressource: ressource as keyof typeof RESSOURCES, ...(sauvageId && { sauvageId }), x: b.x, y: b.y, pris: positif(b['pris']), depuis: positif(b['depuis']) } : null;
  });
  const lettres = lire<Lettre>(v['lettres'], (b, id) => ({ id, genre: parmi(b['genre'], ['bon_terrain', 'moisson', 'maison'] as const, 'bon_terrain'), surface: positif(b['surface']), ...(fini(b['recue']) && { recue: positif(b['recue']) }), ...(b['lue'] === true && { lue: true as const }) }));
  const outillage = estObjet(v['outillage']) ? v['outillage'] : {};
  const objets = new Set<string>();
  const fruitiers = liste(v['fruitiers']).flatMap((b): Fruitier[] => {
    const id = texte(b['id']);
    if (!id || objets.has(id)) return [];
    objets.add(id);
    return [{ id, depuis: positif(b['depuis']), cueilli: positif(b['cueilli']), fait: positif(b['fait']) }];
  });
  const marques = lire<MarqueSol>(v['marques'], (b, id) => (point(b) ? { id, genre: parmi(b['genre'], ['souche', 'terre_nue'] as const, 'terre_nue'), x: b.x, y: b.y, rayon: positif(b['rayon'], 0.5), depuis: positif(b['depuis']) } : null));
  const bilan = estObjet(v['bilan']) ? v['bilan'] : {};
  // Seulement ceux que donne `nouvelId` : une réserve porte le numéro de son meuble, compté par le modèle.
  const numeros = [...ids].map((id) => Number(/^(?:endroit|marque|ordre|parcelle|lettre|messager|tache|sol)-(\d+)$/.exec(id)?.[1] ?? 0)).filter(Number.isSafeInteger);
  const entier = (n: unknown): number => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0);
  return {
    ...((v['seulement'] === 'deplacements' || v['seulement'] === 'recolte') && { seulement: v['seulement'] as 'deplacements' | 'recolte' }), pas: entier(v['pas']), personnes, stocks, pieces: positif(v['pieces']), taches, parcelles, fruitiers, marques,
    ...(Array.isArray(v['avis']) && { avis }),
    ...(estObjet(v['intendants']) && { intendants: Object.fromEntries(Object.entries(v['intendants']).filter((x): x is [string, string] => typeof x[1] === 'string')) }),
    ...(Array.isArray(v['faits']) && Array.isArray(v['batis']) && { faits, batis }), chantiers, lettres, terrainOffert: positif(v['terrainOffert']),
    outillage: { fortune: positif(outillage['fortune']), usureFer: positif(outillage['usureFer']), usureFortune: positif(outillage['usureFortune']), taille: positif(outillage['taille']) },
    importances: table(v['importances'], TRAVAUX, (n) => n === 0 || n === 1 || n === 2 || n === 3) as Simulation['importances'],
    inaccessibles: estObjet(v['inaccessibles']) ? (Object.fromEntries(Object.entries(v['inaccessibles']).filter(([, n]) => fini(n))) as Record<string, number>) : {},
    ...(fini(v['grace']) && { grace: positif(v['grace']) }),
    ...(estObjet(v['motifs']) && { motifs: Object.fromEntries(Object.entries(v['motifs']).filter((x): x is [string, Motif] => MOTIFS.includes(x[1] as Motif))) }),
    ...(Array.isArray(v['ramasses']) && { ramasses }), ...(Array.isArray(v['pistes']) && { pistes }), ...(Array.isArray(v['trajets']) && { trajets }),
    enleves: Array.isArray(v['enleves']) ? v['enleves'].filter((x): x is string => typeof x === 'string') : [],
    bilan: Object.fromEntries(CAUSES.map((c) => [c, contenu(bilan[c])])) as Record<Cause, Contenu>,
    numero: Math.max(entier(v['numero']), ...numeros),
  };
}
