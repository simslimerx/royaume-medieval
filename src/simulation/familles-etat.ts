import { type IdMetier, METIERS } from '../donnees/metiers';
import type { ExterieurPose, MeublePose, TracePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import { CARACTERES, COULEURS, type Caractere, type Couleur, GOUTS, type Gout } from './donnees/familles';

/**
 * Ce que l'état retient des familles, et sa relecture (chapitre 5, partie A). Une famille est un COMPTE, pas quatre marcheurs : ses membres ne sont pas
 * dans `simulation.personnes`, et leur place à chaque minute est une formule (`familles-vie.ts`). Leur maison et ce qu'elles bâtissent sont rangés ici, à
 * part de ce qui est au joueur : aucune règle ne peut les prendre pour les siens. Qui dessine ou marche lit les deux ensemble (`familles-union.ts`).
 */
export type Sexe = 'homme' | 'femme';
/** Un membre. `ne` : pas de sa naissance, souvent négatif ; un an de jeu est un an de vie. Partagé avec la partie B (ta famille). */
export interface Membre {
  readonly id: string;
  readonly nom: string;
  readonly sexe: Sexe;
  readonly ne: number;
  /** Identifiants de ses parents. Absent : on ne les connaît pas. */
  readonly parents?: readonly string[];
  /** Son métier. Absent : un enfant. */
  readonly metier?: IdMetier;
}
/**
 * `arrive` : en route vers toi ; `attend` : ils attendent ta réponse ; `repart` : ils s'en vont ; `emmenage` : en route vers leur terre ou leur maison ;
 * `bati` : ils bâtissent ; `installee` : chez eux.
 */
export type EtapeFamille = 'arrive' | 'attend' | 'repart' | 'emmenage' | 'bati' | 'installee';
const ETAPES: readonly unknown[] = ['arrive', 'attend', 'repart', 'emmenage', 'bati', 'installee'];
/** Louer une terre, la vendre, ou loger dans une maison du joueur (louée, ou vendue si `vendue`). */
export type FaconFamille = 'loue' | 'vendue' | 'maison';
export interface TerreFamille {
  readonly facon: FaconFamille;
  /** Rectangle de cases entières, monde ; absent dans une maison du joueur. */
  readonly parcelle?: { readonly x: number; readonly y: number; readonly l: number; readonly h: number };
  /** La maison du joueur où ils logent. */
  readonly maisonId?: string;
  /** Cette maison leur est vendue : elle n'est plus au joueur. */
  readonly vendue?: true;
  /** Ce qu'ils ont payé (vente). */
  readonly prix?: number;
  readonly depuis: number;
}
/** Un trajet marché à pied : ils partent au pas `depuis` et sont arrivés au pas `fin`. */
export interface TrajetFamille {
  readonly points: readonly Vec[];
  readonly depuis: number;
  readonly fin: number;
}
/** Heures de chantier faites ; heures auxquelles les murs sont levés, le toit posé, la maison finie. Le jardin vient ensuite. */
export interface ChantierFamille {
  readonly fait: number;
  readonly debout: number;
  readonly couverte: number;
  readonly maison: number;
}
export interface Famille {
  readonly id: string;
  /** Rang d'arrivée dans ce pays : tout ce qu'elle est en découle. */
  readonly numero: number;
  readonly nom: string;
  readonly metier: IdMetier;
  readonly caractere: Caractere;
  readonly gouts: { readonly couleur: Couleur; readonly aime: Gout };
  /** Pièces. */
  readonly bourse: number;
  /** Mètres carrés demandés. */
  readonly surface: number;
  readonly membres: readonly Membre[];
  readonly etape: EtapeFamille;
  /** Pas où cette étape a commencé. */
  readonly depuis: number;
  /** Par où ils sont entrés dans le pays. */
  readonly sortie: Vec;
  readonly trajet?: TrajetFamille;
  readonly terre?: TerreFamille;
  /** Sur leur terre : le plan de leur maison, et tout ce qui viendra avec, dans l'ordre. Rien de tout cela n'est au joueur. */
  readonly maison?: PlanMaison;
  readonly meubles?: readonly MeublePose[];
  readonly exterieurs?: readonly ExterieurPose[];
  readonly traces?: readonly TracePose[];
  readonly chantier?: ChantierFamille;
  /** Leurs chemins de tous les jours, depuis leur porte : au puits, chez toi, en promenade. Recherchés chaque nuit. */
  readonly chemins?: Readonly<Record<string, readonly Vec[]>>;
}
/** Préparé pour le lot A3 : une maison laissée. Le joueur a un an pour la racheter à moitié prix ; ensuite une autre famille peut la prendre. */
export interface MaisonLaissee {
  readonly id: string;
  /** Le nom de ceux qui y vivaient. */
  readonly de: string;
  readonly terre: TerreFamille;
  readonly maison: PlanMaison;
  readonly meubles: readonly MeublePose[];
  readonly exterieurs: readonly ExterieurPose[];
  readonly traces: readonly TracePose[];
  /** Pas du départ. */
  readonly depuis: number;
}
export interface EtatFamilles {
  readonly familles: readonly Famille[];
  /** Combien se sont déjà présentées dans ce pays. */
  readonly venues: number;
  /** Pas de la prochaine demande, une fois que l'on peut en recevoir une. */
  readonly prochaine?: number;
  /** Pas où l'on a dit que des familles cherchent une terre. */
  readonly annonce?: number;
  /** L'annonce clouée au babillard : le métier appelé, les frais de route payés, et le pas où elle l'a été. */
  readonly appel?: { readonly metier: IdMetier; readonly prix: number; readonly pas: number };
  /** Absent : aucune (lot A3). */
  readonly laissees?: readonly MaisonLaissee[];
}
export const SANS_FAMILLE: EtatFamilles = { familles: [], venues: 0 };

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const texte = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const point = (v: unknown): v is Vec => estObjet(v) && fini(v['x']) && fini(v['y']);
const points = (v: unknown): Vec[] => (Array.isArray(v) ? v.filter(point).map((p) => ({ x: p.x, y: p.y })) : []);
const metierLu = (v: unknown): IdMetier | null => (typeof v === 'string' && Object.hasOwn(METIERS, v) ? (v as IdMetier) : null);
const parmi = <K extends string>(v: unknown, table: Readonly<Record<K, unknown>>, defaut: K): K => (typeof v === 'string' && Object.hasOwn(table, v) ? (v as K) : defaut);

function membreLu(b: Brut): Membre[] {
  const [id, nom, metier] = [texte(b['id']), texte(b['nom']), metierLu(b['metier'])];
  if (!id || !nom || !fini(b['ne'])) return [];
  const parents = Array.isArray(b['parents']) ? b['parents'].filter((x): x is string => typeof x === 'string') : [];
  return [{ id, nom, sexe: b['sexe'] === 'femme' ? 'femme' : 'homme', ne: b['ne'], ...(parents.length && { parents }), ...(metier && { metier }) }];
}
function terreLue(v: unknown): TerreFamille | null {
  if (!estObjet(v) || !['loue', 'vendue', 'maison'].includes(v['facon'] as string)) return null;
  const p = v['parcelle'];
  const parcelle = estObjet(p) && [p['x'], p['y'], p['l'], p['h']].every((n) => Number.isSafeInteger(n)) && (p['l'] as number) > 0 && (p['h'] as number) > 0 ? { x: p['x'] as number, y: p['y'] as number, l: p['l'] as number, h: p['h'] as number } : null;
  const maisonId = texte(v['maisonId']);
  const facon = v['facon'] as FaconFamille;
  if (facon === 'maison' ? !maisonId : !parcelle) return null;
  return { facon, ...(parcelle && { parcelle }), ...(maisonId && { maisonId }), ...(v['vendue'] === true && { vendue: true as const }), ...(fini(v['prix']) && { prix: Math.max(0, v['prix']) }), depuis: fini(v['depuis']) ? v['depuis'] : 0 };
}
/** Un plan se dessine sans rien vérifier : on ne garde que ceux qui ont tout ce qu'il faut. */
const estPlan = (v: unknown): v is PlanMaison =>
  estObjet(v) && !!texte(v['id']) && fini(v['x']) && fini(v['y']) && fini(v['angle']) && fini(v['graine']) && !!texte(v['toit']) && Array.isArray(v['pieces']) && v['pieces'].length > 0 &&
  v['pieces'].every((p: unknown) => estObjet(p) && !!texte(p['id']) && !!texte(p['sol']) && !!texte(p['mur']) && Array.isArray(p['contour']) && p['contour'].length > 2 && p['contour'].every(point)) &&
  Array.isArray(v['ouvertures']) && v['ouvertures'].every((o: unknown) => estObjet(o) && !!texte(o['id']) && !!texte(o['pieceId']) && fini(o['cote']) && fini(o['position']) && fini(o['largeur']));
const estPose = (v: Brut): boolean => !!texte(v['id']) && !!texte(v['type']) && fini(v['x']) && fini(v['y']) && fini(v['angle']) && fini(v['modele']) && fini(v['graine']);
const estTrace = (v: Brut): boolean => !!texte(v['id']) && !!texte(v['type']) && fini(v['modele']) && fini(v['graine']) && points(v['trace']).length > 1;

const chantierLu = (c: unknown): ChantierFamille =>
  estObjet(c) && fini(c['fait']) && fini(c['maison']) && c['maison'] > 0
    ? { fait: Math.max(0, c['fait']), debout: fini(c['debout']) ? c['debout'] : c['maison'] * 0.5, couverte: fini(c['couverte']) ? c['couverte'] : c['maison'] * 0.85, maison: c['maison'] }
    : { fait: 0, debout: 45, couverte: 75, maison: 90 };
/** Relit une famille. Null : elle n'est pas lisible, et s'en va sans rien casser. */
function familleLue(b: Brut): Famille | null {
  const [id, nom, metier] = [texte(b['id']), texte(b['nom']), metierLu(b['metier'])];
  const membres = liste(b['membres']).flatMap(membreLu);
  const { sortie, trajet } = b;
  let etape = ETAPES.includes(b['etape']) ? (b['etape'] as EtapeFamille) : null;
  if (!id || !nom || !metier || !membres.length || !etape || !point(sortie) || !Number.isSafeInteger(b['numero'])) return null;
  const terre = terreLue(b['terre']);
  const maison = estPlan(b['maison']) ? b['maison'] : null;
  const chez = terre && (terre.facon === 'maison' || maison);
  // Sans terre lisible, on ne peut plus être chez soi : ils se présentent de nouveau.
  if (!chez && (etape === 'emmenage' || etape === 'bati' || etape === 'installee')) etape = 'attend';
  const c = b['chantier'];
  const gouts = estObjet(b['gouts']) ? b['gouts'] : {};
  const t = estObjet(trajet) && points(trajet['points']).length && fini(trajet['depuis']) && fini(trajet['fin']) ? { points: points(trajet['points']), depuis: trajet['depuis'], fin: Math.max(trajet['depuis'], trajet['fin']) } : null;
  const chemins = estObjet(b['chemins']) ? Object.fromEntries(Object.entries(b['chemins']).map(([k, v]) => [k, points(v)] as const).filter(([, v]) => v.length)) : null;
  return {
    id, numero: b['numero'] as number, nom, metier, caractere: parmi(b['caractere'], CARACTERES, 'econome'), gouts: { couleur: parmi(gouts['couleur'], COULEURS, 'rouge'), aime: parmi(gouts['aime'], GOUTS, 'jardin') },
    bourse: fini(b['bourse']) ? Math.max(0, b['bourse']) : 0, surface: fini(b['surface']) && b['surface'] > 0 ? b['surface'] : 100, membres, etape, depuis: fini(b['depuis']) ? b['depuis'] : 0, sortie: { x: sortie.x, y: sortie.y },
    ...(t && { trajet: t }), ...(chez && { terre: terre! }), ...(chez && maison && { maison }),
    ...(chez && maison && {
      meubles: liste(b['meubles']).filter(estPose) as unknown as MeublePose[], exterieurs: liste(b['exterieurs']).filter(estPose) as unknown as ExterieurPose[], traces: liste(b['traces']).filter(estTrace) as unknown as TracePose[],
      chantier: chantierLu(c),
    }),
    ...(chemins && Object.keys(chemins).length && { chemins }),
  };
}
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireFamilles(v: unknown): EtatFamilles | undefined {
  if (!estObjet(v)) return undefined;
  const familles = liste(v['familles']).flatMap((b) => familleLue(b) ?? []);
  const laissees = liste(v['laissees']).flatMap((b): MaisonLaissee[] => {
    const [id, de, terre] = [texte(b['id']), texte(b['de']), terreLue(b['terre'])];
    return id && de && terre && estPlan(b['maison']) ? [{ id, de, terre, maison: b['maison'], meubles: liste(b['meubles']).filter(estPose) as unknown as MeublePose[], exterieurs: liste(b['exterieurs']).filter(estPose) as unknown as ExterieurPose[], traces: liste(b['traces']).filter(estTrace) as unknown as TracePose[], depuis: fini(b['depuis']) ? b['depuis'] : 0 }] : [];
  });
  const [appel, appele] = [v['appel'], estObjet(v['appel']) ? metierLu(v['appel']['metier']) : null];
  const venues = Number.isSafeInteger(v['venues']) ? Math.max(0, v['venues'] as number) : 0;
  return { familles, venues: Math.max(venues, ...familles.map((f) => f.numero)), ...(fini(v['prochaine']) && { prochaine: v['prochaine'] }), ...(fini(v['annonce']) && { annonce: v['annonce'] }), ...(appele && estObjet(appel) && fini(appel['prix']) && fini(appel['pas']) && { appel: { metier: appele, prix: Math.max(0, appel['prix']), pas: appel['pas'] } }), ...(laissees.length && { laissees }) };
}
