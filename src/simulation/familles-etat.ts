import { type IdMetier, METIERS } from '../donnees/metiers';
import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { IMPOTS, type IdImpot } from './donnees/impots';
import type { Taux } from './impots';
import type { ExterieurPose, HabitudePortail, MeublePose, Portail, TracePose } from '../jeu/contrat';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { estNiveau } from '../modele/etages-maison';
import { FORMES_LIAISON, COMMENCES, MODELES_BALUSTRADE, type PlanMaison, SANS_SOL } from '../modele/plan';
import { versMurs } from '../modele/pont';
import type { Vec } from '../rendu/contrat';
import { CARACTERES, COULEURS, type Caractere, type Couleur, GOUTS, type Gout } from './donnees/familles';
import { FOIS_BIJOU } from './donnees/village';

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
  /** Marié sous ce toit (lot B6). */
  readonly conjoint?: string;
  /** Enfants qu'elle a eus en tout. */
  readonly nes?: number;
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
  /** Ce que vaut ce qu'ils ont acheté (vente). */
  readonly prix?: number;
  /** Achetée à crédit : ce qu'ils doivent encore, qu'ils rendent sur leur récolte, et la part de chaque versement. */
  readonly du?: number;
  readonly part?: number;
  /** Zone peinte à louer : le loyer d'un an convenu, en pièces. Il remplace le taux de la page Impôts. */
  readonly loyer?: number;
  /** Vendue dans une zone peinte : ce que le joueur en a reçu. Laissée, et même reprise par une autre famille, elle ne lui revient jamais pour moins. */
  readonly convenu?: number;
  /** La saison où ce loyer est monté (année × 4 + saison) : une seule hausse par saison. */
  readonly monte?: number;
  /** La maison du joueur où ils logent est usée : part de loyer qu'ils ne paient pas (`maisons-temps.ts`). Absent : rien. */
  readonly rabais?: number;
  /** Pas où ils ont refusé de revendre leur terre. */
  readonly refus?: number;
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
/** Une année d'un compte, pour la fiche : en pièces, au prix des choses. */
export interface AnneeFamille {
  readonly produit: number;
  readonly mange: number;
  readonly besoins: number;
  /** Loyer et impôts, puis ce qui rembourse une terre achetée. */
  readonly impots: number;
  readonly rendu: number;
  /** Donné par le joueur. */
  readonly recu: number;
  /** En vraies pièces : reçues de ce qu'elle vend, et données pour ce qu'elle achète. */
  readonly gagne: number;
  readonly depense: number;
  /** Mis dans sa maison. */
  readonly maison: number;
}
export const ANNEE_VIDE: AnneeFamille = { produit: 0, mange: 0, besoins: 0, impots: 0, rendu: 0, recu: 0, gagne: 0, depense: 0, maison: 0 };
export type CauseDepart = 'impots' | 'faim' | 'toit' | 'malheur' | 'renvoi' | 'dette' | 'rachat' | 'loyer';
/** Pris dans les réserves communes, quand elle n'avait plus rien : des repas, et ce qu'ils valaient (pièces). */
export interface AuCommun { readonly repas: number; readonly valeur: number }
/** Ce que tient une famille installée. Tout y est compté en pièces, au prix des choses : c'est de la récolte et de l'ouvrage, pas de l'argent. */
export interface CompteFamille {
  /** Pas où elle s'est mise à vivre de son travail. */
  readonly depuis: number;
  /** De quoi manger et vivre ; ce qu'elle met de côté pour sa maison. */
  readonly grenier: number;
  readonly cote: number;
  /** Produit depuis le dernier versement ; dont cuit au four de tous. */
  readonly gagne: number;
  readonly cuit: number;
  /** Son grenier juste après le dernier versement : ce qui s'y est ajouté depuis se partage avec la maison. */
  readonly repere: number;
  /** Part que le joueur a prise au dernier versement, 0 à 100 : on ne se fâche que de ce que l'on a vraiment porté. */
  readonly poids: number;
  /** Moins d'une unité de grain ou d'ouvrage, gardée pour le versement suivant. */
  readonly reste: number;
  readonly bonheur: number;
  /** Jours de suite : à être malheureux, à manger moins qu'à sa faim, sans de quoi entretenir la maison. */
  readonly triste: number;
  readonly faim: number;
  readonly toit: number;
  /** De 0 à 1, contre les impôts : à 1, elle part (`impots.ts`). */
  readonly colere: number;
  /** Jours de cette partie où elle apporte son loyer : le dernier décidé, la nuit d'avant. */
  readonly verse?: number;
  /** Ce qu'elle a apporté la dernière fois. */
  readonly dernier?: { readonly pas: number; readonly ressource: IdRessource; readonly quantite: number; /** Payé en pièces, et non en récolte. */ readonly pieces?: number };
  /** Part de son temps que lui prennent ses clients, 0 à 1. Absent : on ne l'a pas encore compté. */
  readonly clients?: number;
  /** Pas de la dernière chose que le joueur ou un voisin lui a commandée. */
  readonly commande?: number;
  /** Ce qu'elle voudrait acheter et n'a pas encore fait une unité, au prix des choses. */
  readonly envies?: Readonly<Partial<Record<IdRessource, number>>>;
  /** Pas du dernier vin acheté. Absent : ils n'y ont jamais goûté, et n'en réclament pas. */
  readonly vin?: number;
  /** Ce qu'elle doit encore : au joueur s'il est bourgeois, sinon au marchand. */
  readonly dette?: DetteFamille;
  /** Pas de sa dernière demande de prêt. */
  readonly emprunte?: number;
  /** Ses derniers grands achats, pour sa maison. */
  readonly achats?: readonly AchatMaison[];
  /** Ce qu'elle a mangé au commun. Absent : rien. */
  readonly commun?: AuCommun;
  /** Pas du dernier cadeau du joueur. */
  readonly cadeau?: number;
  /** Il était à leur goût : il compte double. */
  readonly aime?: true;
  /** Un bijou : il compte tant de fois. Absent : deux. */
  readonly fois?: number;
  /** « Il nous manque huit jours de pain. » : pas de la demande, et si elle attend encore une réponse. */
  readonly demande?: { readonly pas: number; readonly ouverte: boolean };
  /** Ils ont annoncé leur départ. */
  readonly part?: { readonly pas: number; readonly cause: CauseDepart };
  /** Pas avant lequel on ne lui prend rien : elle s'était installée quand on n'avait pas le droit de lever un loyer. */
  readonly libre?: number;
  readonly an: AnneeFamille;
  readonly avant?: AnneeFamille;
}
/** Une chose de mieux dans sa maison : « un toit de tuiles ». */
export interface AchatMaison { readonly pas: number; readonly quoi: string; readonly prix: number; /** Une fête, des habits, un don : rien de neuf dans la maison. */ readonly fete?: boolean }
export interface DetteFamille { readonly a: 'toi' | 'marchand'; readonly capital: number; readonly prete: number; readonly courus: number; readonly maj: number; readonly depuis: number; /** Elle a déjà vendu un meuble pour rendre. */ readonly vendu?: boolean }
/** Un meuble commandé au village, déjà payé. `attend` : prêt, mais sans place pour le recevoir. */
export interface Commande { readonly id: string; readonly type: string; readonly modele: number; readonly graine: number; readonly famille: string; readonly nom: string; readonly prix: number; readonly pret: number; readonly attend?: boolean }
/** Ce que le joueur vend aux familles : son prix, en part de la valeur, et ce qu'il garde pour lui. */
export interface EtalJoueur { readonly prix: number; readonly garde: number; readonly vendu?: number; readonly recu?: number }
/** Une famille demande un ouvrier du joueur, ou l'a chez elle. */
export interface BrasPretes { readonly famille: string; readonly personne: string; readonly prix: number; readonly depuis: number; readonly etape: 'demande' | 'la' }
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
  /** Une fois installée. */
  readonly compte?: CompteFamille;
  /** L'ouvrier du joueur qui la fonde : tant qu'il attend la réponse, il travaille encore, et on ne le montre pas deux fois. */
  readonly fondateur?: string;
  /** Le dernier numéro donné à quelqu'un de cette famille : un identifiant ne sert qu'une fois. */
  readonly derniers?: number;
  /** Leur nom le jour où ils se sont installés, une fois qu'il a changé : la chronique garde celui-là. */
  readonly arrives?: string;
}
/** Une maison laissée. Le joueur a un an pour la racheter, à son plein prix moins l'usure du toit ; ensuite une autre famille peut la prendre. */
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
  /** Rang d'arrivée de ceux qui y vivaient, et l'entrée de leur terre. */
  readonly numero?: number;
  readonly entree?: Vec;
  /** Chassés, ils l'ont abîmée en partant : ce qu'il en reste, de 0 à 1. */
  readonly abimee?: number;
  /** Elle se rachète à son plein prix : toutes, depuis la décision du 2 janvier. Absent : laissée avant par une famille partie d'elle-même, elle garde la moitié de prix qu'elle affichait. */
  readonly chassee?: true;
  /** Une maison du joueur, vendue à crédit : la part qu'ils en avaient payée. Le reste n'a jamais cessé d'être à lui. */
  readonly payee?: number;
  /** Prise par un prêteur : elle se rachète à son prix, et non à moitié. */
  readonly saisie?: true;
}
export type CleEvenement = 'grace' | 'don' | 'toit' | 'depart' | 'offre' | 'renvoi' | 'loyer' | 'saisie';
/** Un fait qui a fait bouger une jauge, d'un coup. */
export interface FaitVillage { readonly pas: number; readonly quoi: CleEvenement; readonly nom?: string; readonly estime?: number; readonly reputation?: number }
/** Une zone commune : un rectangle de cases entières. */
export interface ZonePosee { readonly id: string; readonly x: number; readonly y: number; readonly l: number; readonly h: number }
/** Ce que vivent ensemble les familles et le joueur. Absent tant que personne n'est installé et que le joueur n'a rien réglé. */
export interface EtatVillage {
  /** Pourcentages choisis (`impots.ts`). Absent : le loyer à dix pour cent. */
  readonly taux?: Taux;
  /** Pas où finit la grâce. */
  readonly grace?: number;
  readonly estime: number;
  readonly reputation: number;
  /** Familles parties depuis que la réputation n'est plus ordinaire. */
  readonly parties: number;
  readonly journal: readonly FaitVillage[];
  readonly zones?: readonly ZonePosee[];
  /** Le numéro du dernier identifiant de zone donné, une fois qu'une zone a été retirée : il ne ressert jamais. */
  readonly derniereZone?: number;
  /** État des lieux communs, de 1 (neuf) à 0 (en panne), par objet. Absent : neuf. */
  readonly communs?: Readonly<Record<string, number>>;
  /** Les derniers partis : de quoi l'annoncer. */
  readonly partis?: readonly { readonly nom: string; readonly pas: number; readonly cause: CauseDepart; /** Chassés : ce qu'ils ont fait de la maison. */ readonly maison?: 'abimee' | 'a_terre' }[];
  /** Prix du jour au village, en part de la valeur du catalogue. */
  readonly prix?: Readonly<Partial<Record<IdRessource, number>>>;
  readonly etal?: Readonly<Partial<Record<IdRessource, EtalJoueur>>>;
  readonly commandes?: readonly Commande[];
  /** Les derniers meubles livrés, pour le dire. */
  readonly livres?: readonly { readonly nom: string; readonly type: string; readonly pas: number }[];
  readonly bras?: BrasPretes;
  /** Une famille demande un prêt au joueur, et attend sa réponse. */
  readonly emprunt?: { readonly famille: string; readonly somme: number; readonly pas: number };
  readonly brasDit?: number;
  /** Part d'un sac de farine que les familles laissent au moulin du joueur. */
  readonly mouture?: number;
  /** Le grand livre, depuis le début, en pièces au prix des choses : tout ce qui est entré chez les familles, et tout ce qui en est sorti. */
  readonly livre: LivreVillage;
}
export interface LivreVillage {
  /** Venu avec eux ; produit ; donné par le joueur. */
  readonly apporte: number;
  readonly produit: number;
  readonly recu: number;
  readonly mange: number;
  readonly besoins: number;
  /** Porté chez le joueur. */
  readonly verse: number;
  /** Parti avec eux ; laissé sur place, perdu. */
  readonly emporte: number;
  readonly perdu: number;
  /** En vraies pièces : arrivées dans leur bourse, reparties avec eux, et payées à ceux qui sont partis pour leur maison. */
  readonly piecesVenues: number;
  readonly piecesParties: number;
  readonly piecesRachat: number;
  /** Vendu au marchand ou au joueur ; acheté au marchand ou au joueur ; mis dans leurs maisons. */
  readonly vendu: number;
  readonly achete: number;
  readonly bati: number;
  /** Pièces données au joueur ; reçues de lui ; passées d'une famille à l'autre. */
  readonly piecesVersees: number;
  readonly piecesRecues: number;
  readonly echange: number;
}
export const LIVRE_VIDE: LivreVillage = { apporte: 0, produit: 0, recu: 0, mange: 0, besoins: 0, verse: 0, emporte: 0, perdu: 0, piecesVenues: 0, piecesParties: 0, piecesRachat: 0, vendu: 0, achete: 0, bati: 0, piecesVersees: 0, piecesRecues: 0, echange: 0 };
export const VILLAGE_NEUF: EtatVillage = { estime: 50, reputation: 50, parties: 0, journal: [], livre: LIVRE_VIDE };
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
  /** Absent : aucune. */
  readonly laissees?: readonly MaisonLaissee[];
  readonly village?: EtatVillage;
  /** Ouvriers à qui l'on a dit non : pas du refus. */
  readonly refusFondateurs?: Readonly<Record<string, number>>;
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
  return [{ id, nom, sexe: b['sexe'] === 'femme' ? 'femme' : 'homme', ne: b['ne'], ...(parents.length && { parents }), ...(metier && { metier }), ...(texte(b['conjoint']) && { conjoint: b['conjoint'] as string }), ...(fini(b['nes']) && { nes: b['nes'] }) }];
}
function terreLue(v: unknown): TerreFamille | null {
  if (!estObjet(v) || !['loue', 'vendue', 'maison'].includes(v['facon'] as string)) return null;
  const p = v['parcelle'];
  const parcelle = estObjet(p) && [p['x'], p['y'], p['l'], p['h']].every((n) => Number.isSafeInteger(n)) && (p['l'] as number) > 0 && (p['h'] as number) > 0 ? { x: p['x'] as number, y: p['y'] as number, l: p['l'] as number, h: p['h'] as number } : null;
  const maisonId = texte(v['maisonId']);
  const facon = v['facon'] as FaconFamille;
  if (facon === 'maison' ? !maisonId : !parcelle) return null;
  return { facon, ...(parcelle && { parcelle }), ...(maisonId && { maisonId }), ...(v['vendue'] === true && { vendue: true as const }), ...(fini(v['prix']) && { prix: Math.max(0, v['prix']) }), ...(fini(v['du']) && v['du'] > 0 && { du: v['du'], part: fini(v['part']) && v['part'] > 0 ? v['part'] : v['du'] / 16 }), ...(fini(v['loyer']) && { loyer: Math.max(0, v['loyer']) }), ...(fini(v['convenu']) && v['convenu'] > 0 && { convenu: v['convenu'] }), ...(fini(v['monte']) && { monte: Math.floor(v['monte']) }), ...(fini(v['rabais']) && v['rabais'] > 0 && { rabais: Math.min(1, v['rabais']) }), ...(fini(v['refus']) && { refus: v['refus'] }), depuis: fini(v['depuis']) ? v['depuis'] : 0 };
}
/** Un plan se dessine sans rien vérifier : on ne garde que ceux qui ont tout ce qu'il faut. */
const estPlan = (v: unknown): v is PlanMaison =>
  estObjet(v) && !!texte(v['id']) && fini(v['x']) && fini(v['y']) && fini(v['angle']) && fini(v['graine']) && !!texte(v['toit']) && Array.isArray(v['pieces']) && v['pieces'].length > 0 &&
  v['pieces'].every((p: unknown) => estObjet(p) && !!texte(p['id']) && !!texte(p['sol']) && !!texte(p['mur']) && Array.isArray(p['contour']) && p['contour'].length > 2 && p['contour'].every(point)) &&
  Array.isArray(v['ouvertures']) && v['ouvertures'].every((o: unknown) => estObjet(o) && !!texte(o['id']) && !!texte(o['pieceId']) && fini(o['cote']) && fini(o['position']) && fini(o['largeur']));
/** Plus loin que cela du milieu de sa maison (m), un point est abîmé : aucune ne fait cette taille. */
const LOIN = 200;
const pres = (v: unknown): boolean => point(v) && Math.abs(v.x) < LOIN && Math.abs(v.y) < LOIN;
const uniques = (l: readonly Brut[]): Set<unknown> => new Set(l.map((x) => x['id']));
const tousLisibles = (v: unknown): v is Brut[] => Array.isArray(v) && v.length > 0 && v.every((x) => estObjet(x) && !!texte(x['id'])) && uniques(v).size === v.length;
/** Ses coins, ses murs et ses salles se répondent : chaque mur a ses deux coins, chaque salle ses murs, chaque porte le sien. */
function mursEntiers(v: Brut): boolean {
  const { coins, murs, salles } = v;
  if (!tousLisibles(coins) || !tousLisibles(murs) || !tousLisibles(salles) || !coins.every(pres)) return false;
  const [idsCoins, idsMurs, idsSalles] = [uniques(coins), uniques(murs), uniques(salles)];
  return murs.every((m) => m['a'] !== m['b'] && idsCoins.has(m['a']) && idsCoins.has(m['b']) && typeof m['materiau'] === 'string' && Object.hasOwn(MURS, m['materiau'])) &&
    salles.every((s) => typeof s['sol'] === 'string' && (s['sol'] === SANS_SOL || Object.hasOwn(SOLS, s['sol'])) && idsCoins.has(s['depart']) && Array.isArray(s['murs']) && s['murs'].length > 2 && s['murs'].every((id) => idsMurs.has(id))) &&
    liste(v['pieces']).every((p) => idsSalles.has(p['id']) || idsSalles.has(p['salle'])) && liste(v['ouvertures']).every((o) => idsMurs.has(o['murId']) && fini(o['surMur']) && o['surMur'] >= 0 && o['surMur'] <= 1);
}
const dalleLisible = (d: Brut): boolean => {
  const c = d['cases'];
  return typeof d['sol'] === 'string' && Object.hasOwn(SOLS, d['sol']) && Number.isSafeInteger(d['x']) && Number.isSafeInteger(d['y']) && estObjet(c) && Array.isArray(c['lignes']) && c['lignes'].length <= LOIN &&
    c['lignes'].every((l: unknown) => Array.isArray(l) && l.length % 2 === 0 && l.every((n, i) => Number.isSafeInteger(n) && n >= 0 && n <= LOIN && (i === 0 || n >= l[i - 1])));
};
const PLACEE = (x: Brut): boolean => !!texte(x['id']) && pres(x) && fini(x['angle']);
/** Ce qui, des étages d'une maison de famille, ne se lit pas. */
function hautsAbimes(b: Brut): readonly string[] {
  const bon: Record<string, (x: Brut) => boolean> = {
    etages: (e) => estNiveau(e['n']) && (e['commence'] === undefined || COMMENCES.includes(e['commence'] as never)) && Array.isArray(e['pieces']) && (!e['pieces'].length || estPlan({ ...b, pieces: e['pieces'], ouvertures: e['ouvertures'] })) && Array.isArray(e['ouvertures']) && mursEntiers(e) && liste(e['pieces']).every((p) => points(p['contour']).every(pres) && typeof p['sol'] === 'string' && (p['sol'] === SANS_SOL || Object.hasOwn(SOLS, p['sol'])) && typeof p['mur'] === 'string' && Object.hasOwn(MURS, p['mur'])) &&
      (e['dalles'] === undefined || (Array.isArray(e['dalles']) && e['dalles'].every((d: unknown) => estObjet(d) && dalleLisible(d)))) && (e['souvenirs'] === undefined || (Array.isArray(e['souvenirs']) && e['souvenirs'].every((s: unknown) => estObjet(s) && !!texte(s['id']) && typeof s['sol'] === 'string' && points(s['contour']).length > 2))) &&
      (e['dehors'] === undefined || (Array.isArray(e['dehors']) && e['dehors'].every((x: unknown) => estObjet(x) && PLACEE(x) && ficheExterieur(String(x['type']))?.mode === 'pose'))) &&
      (e['balustrade'] === undefined || (estObjet(e['balustrade']) && (e['balustrade']['modele'] === undefined || MODELES_BALUSTRADE.includes(e['balustrade']['modele'] as never)) && (e['balustrade']['otes'] === undefined || (Array.isArray(e['balustrade']['otes']) && e['balustrade']['otes'].every((o: unknown) => estObjet(o) && pres(o)))))),
    liaisons: (x) => PLACEE(x) && FORMES_LIAISON.includes(x['forme'] as never) && [x['de'], x['vers']].every((n) => n === 0 || estNiveau(n)) && (x['de'] as number) < (x['vers'] as number) && fini(x['richesse']),
    lucarnes: (x) => PLACEE(x) && Number.isInteger(x['modele']),
  };
  return Object.keys(bon).filter((k) => {
    const l = b[k];
    if (l === undefined) return false;
    return !Array.isArray(l) || !l.length || !l.every((x: unknown) => estObjet(x) && bon[k]!(x)) || (k === 'etages' && new Set(l.map((x: Brut) => x['n'])).size !== l.length);
  });
}
/**
 * La maison d'une famille. Entière : rendue telle quelle. Ses murs abîmés : ils se refont d'après ses pièces, avec les mêmes salles et les mêmes
 * portes. Null si les pièces non plus ne se lisent pas : rien qui ferait planter le jeu une fois la partie ouverte ne passe d'ici.
 */
function maisonLue(v: unknown): PlanMaison | null {
  if (!estPlan(v) || !v.pieces.every((p) => p.contour.every(pres))) return null;
  const b = v as unknown as Brut;
  // Étages, escaliers ou lucarnes illisibles : on les ôte, et le bas se relit comme d'habitude.
  const [hauts, abimes] = [['etages', 'liaisons', 'lucarnes'] as const, hautsAbimes(b)];
  if (abimes.length) { const nu = { ...b }; for (const k of hauts) if (abimes.includes(k)) delete nu[k]; return maisonLue(nu); }
  const accessoires = (['dalles', 'souvenirs'] as const).filter((k) => b[k] !== undefined && !(Array.isArray(b[k]) && (b[k] as unknown[]).every((x) => estObjet(x) && (k === 'dalles' ? dalleLisible(x) : !!texte(x['id']) && typeof x['sol'] === 'string' && points(x['contour']).length > 2))));
  const enMurs = b['murs'] === undefined && b['coins'] === undefined && b['salles'] === undefined;
  const materiaux = Object.hasOwn(TOITS, v.toit) && v.pieces.every((p) => Object.hasOwn(SOLS, p.sol) && Object.hasOwn(MURS, p.mur)) && v.ouvertures.every((o) => o.type === 'porte' || o.type === 'fenetre');
  if (materiaux && !accessoires.length && (enMurs || mursEntiers(b))) return v;
  const plan: PlanMaison = { ...v, toit: Object.hasOwn(TOITS, v.toit) ? v.toit : 'chaume' };
  for (const k of accessoires) delete plan[k];
  plan.pieces = v.pieces.map((p) => ({ ...p, sol: Object.hasOwn(SOLS, p.sol) ? p.sol : 'terre_battue', mur: Object.hasOwn(MURS, p.mur) ? p.mur : 'bois' }));
  plan.ouvertures = v.ouvertures.filter((o) => (o.type === 'porte' || o.type === 'fenetre') && !!plan.pieces.find((p) => p.id === o.pieceId)?.contour[o.cote]);
  delete plan.coins; delete plan.murs; delete plan.salles; delete plan.souvenirs;
  // Ses numéros portent toujours le nom de la famille : au rachat, ils deviennent ceux du joueur.
  const chez = v.id.split('/')[0]!;
  let n = 0;
  try {
    const refaite = versMurs(plan, (genre) => `${chez}/${genre}-refait-${++n}`);
    return refaite && estPlan(refaite) && mursEntiers(refaite as unknown as Brut) ? refaite : null;
  } catch {
    return null;
  }
}
/** `b`, avec ces champs à la place des siens, `undefined` pour ceux qui s'en vont ; le même objet, tel quel, quand il n'y a rien à changer. */
function repare<T>(b: Brut, champs: Brut): T {
  if (Object.entries(champs).every(([k, x]) => b[k] === x)) return b as T;
  return Object.fromEntries(Object.entries({ ...b, ...champs }).filter(([, x]) => x !== undefined)) as T;
}
const modeleLu = (v: unknown, nb: number): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < nb ? (v as number) : 0);
const entre = (v: unknown, min: number, max: number): number | undefined => (fini(v) && v > 0 ? Math.max(min, Math.min(max, v)) : undefined);
const mot = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
/** Un point du monde, pas trop loin de leur maison. */
const chezEux = (h: PlanMaison) => (p: Vec): boolean => Math.abs(p.x - h.x) < LOIN && Math.abs(p.y - h.y) < LOIN;
/** Leurs meubles et leurs ateliers : un inconnu, ou sans place lisible, s'en va ; un détail abîmé reprend sa valeur ordinaire. */
const meublesLus = (v: unknown, h: PlanMaison): MeublePose[] => liste(v).flatMap((m): MeublePose[] => {
  const fiche = typeof m['type'] === 'string' && Object.hasOwn(MEUBLES, m['type']) ? MEUBLES[m['type']]! : null;
  if (!fiche || !texte(m['id']) || !point(m) || !(m['maisonId'] === h.id ? pres(m) : m['maisonId'] === null && chezEux(h)(m))) return [];
  return [repare<MeublePose>(m, { modele: modeleLu(m['modele'], fiche.modeles.length), graine: fini(m['graine']) ? m['graine'] : 1, angle: fini(m['angle']) ? m['angle'] : 0, l: entre(m['l'], 0.2, 10), h: entre(m['h'], 0.2, 10), teinte: mot(m['teinte']) })];
});
/** Leur jardin et ce qui se pose dehors, de même. */
const exterieursLus = (v: unknown, h: PlanMaison): ExterieurPose[] => liste(v).flatMap((e): ExterieurPose[] => {
  const fiche = ficheExterieur(texte(e['type']) ?? '');
  if (fiche?.mode !== 'pose' || !texte(e['id']) || !point(e) || !chezEux(h)(e)) return [];
  return [repare<ExterieurPose>(e, { modele: modeleLu(e['modele'], fiche.modeles.length), graine: fini(e['graine']) ? e['graine'] : 1, angle: fini(e['angle']) ? e['angle'] : 0, echelle: entre(e['echelle'], 0.2, 3), texte: mot(e['texte']) })];
});
const HABITUDES: readonly unknown[] = ['ouvert', 'nuit', 'ferme'] satisfies HabitudePortail[];
/** Leurs portails : un portail abîmé s'en va, et la clôture reste. */
function portailsLus(v: unknown): readonly Portail[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const bons = v.filter((p): p is Brut => estObjet(p) && !!texte(p['id']) && fini(p['ou']) && p['ou'] >= 0 && p['ou'] < LOIN && fini(p['largeur']) && p['largeur'] >= 0.5 && p['largeur'] <= 5)
    .map((p) => repare<Portail>(p, { modele: modeleLu(p['modele'], 3), habitude: HABITUDES.includes(p['habitude']) ? p['habitude'] : undefined }));
  return !bons.length ? undefined : bons.length === v.length && bons.every((p, i) => p === v[i]) ? (v as Portail[]) : bons;
}
/** Leurs clôtures : un point illisible est sauté, le reste du trait se referme ; à moins de deux points, il n'y a plus de clôture. */
const tracesLues = (v: unknown, h: PlanMaison): TracePose[] => liste(v).flatMap((t): TracePose[] => {
  const fiche = ficheExterieur(texte(t['type']) ?? '');
  const trace = points(t['trace']).filter(chezEux(h));
  if (fiche?.mode !== 'trace' || !texte(t['id']) || trace.length < 2) return [];
  const entier = (t['trace'] as unknown[]).length === trace.length;
  return [repare<TracePose>(t, { trace: entier ? t['trace'] : trace, modele: modeleLu(t['modele'], fiche.modeles.length), graine: fini(t['graine']) ? t['graine'] : 1, ferme: t['ferme'] === true && trace.length > 2, texte: mot(t['texte']), ponts: undefined, portails: portailsLus(t['portails']) })];
});

const chantierLu = (c: unknown): ChantierFamille =>
  estObjet(c) && fini(c['fait']) && fini(c['maison']) && c['maison'] > 0
    ? { fait: Math.max(0, c['fait']), debout: fini(c['debout']) ? c['debout'] : c['maison'] * 0.5, couverte: fini(c['couverte']) ? c['couverte'] : c['maison'] * 0.85, maison: c['maison'] }
    : { fait: 0, debout: 45, couverte: 75, maison: 90 };
const nombres = <T extends object>(v: unknown, vide: T): T => (estObjet(v) ? (Object.fromEntries(Object.entries(vide).map(([k, d]) => [k, fini(v[k]) ? Math.max(0, v[k]) : d])) as T) : vide);
const CAUSES: readonly unknown[] = ['impots', 'faim', 'toit', 'malheur', 'renvoi', 'dette', 'rachat', 'loyer'];
const cent = (v: unknown, defaut: number): number => (fini(v) ? Math.min(100, Math.max(0, v)) : defaut);
/** Une table par ressource : ce qui ne se lit pas est laissé. */
const parRessource = <T>(v: Brut, un: (x: unknown) => T | null): Partial<Record<IdRessource, T>> => Object.fromEntries(Object.entries(v).flatMap(([k, x]) => { const y = Object.hasOwn(RESSOURCES, k) ? un(x) : null; return y === null ? [] : [[k, y]]; })) as Partial<Record<IdRessource, T>>;
function marcheLu(v: Brut): Partial<EtatVillage> {
  const b = v['bras'];
  const commandes = liste(v['commandes']).flatMap((x): Commande[] => (texte(x['id']) && typeof x['type'] === 'string' && Object.hasOwn(MEUBLES, x['type']) && texte(x['famille']) && texte(x['nom']) && fini(x['pret']) ? [{ id: x['id'] as string, type: x['type'], modele: fini(x['modele']) ? x['modele'] : 0, graine: fini(x['graine']) ? x['graine'] : 1, famille: x['famille'] as string, nom: x['nom'] as string, prix: fini(x['prix']) ? x['prix'] : 0, pret: x['pret'], ...(x['attend'] === true && { attend: true }) }] : []));
  return {
    ...(estObjet(v['prix']) && { prix: parRessource(v['prix'], (x) => (fini(x) && x > 0 ? x : null)) }),
    ...(estObjet(v['etal']) && { etal: parRessource(v['etal'], (x): EtalJoueur | null => (estObjet(x) && fini(x['prix']) && x['prix'] > 0 ? { prix: x['prix'], garde: fini(x['garde']) ? Math.max(0, x['garde']) : 0, ...(fini(x['vendu']) && { vendu: x['vendu'] }), ...(fini(x['recu']) && { recu: x['recu'] }) } : null)) }),
    ...(Array.isArray(v['commandes']) && { commandes }), ...(Array.isArray(v['livres']) && { livres: liste(v['livres']).flatMap((x) => (texte(x['nom']) && texte(x['type']) && fini(x['pas']) ? [{ nom: x['nom'] as string, type: x['type'] as string, pas: x['pas'] }] : [])) }),
    ...(estObjet(b) && texte(b['famille']) && texte(b['personne']) && fini(b['prix']) && fini(b['depuis']) && { bras: { famille: b['famille'] as string, personne: b['personne'] as string, prix: b['prix'], depuis: b['depuis'], etape: b['etape'] === 'la' ? ('la' as const) : ('demande' as const) } }),
    ...((e) => (estObjet(e) && texte(e['famille']) && fini(e['somme']) && fini(e['pas']) ? { emprunt: { famille: e['famille'] as string, somme: e['somme'], pas: e['pas'] } } : {}))(v['emprunt']),
    ...(fini(v['brasDit']) && { brasDit: v['brasDit'] }), ...(fini(v['mouture']) && { mouture: Math.max(0, v['mouture']) }),
  };
}
/** Illisible : elle repart avec un compte tout neuf, dès le soir. */
function compteLu(v: unknown): CompteFamille | null {
  if (!estObjet(v) || !fini(v['depuis']) || !fini(v['grenier'])) return null;
  const [d, q, p] = [v['dernier'], v['demande'], v['part']];
  const n = nombres(v, { grenier: 0, cote: 0, gagne: 0, cuit: 0, repere: 0, poids: 0, reste: 0, triste: 0, faim: 0, toit: 0, colere: 0 });
  return {
    depuis: v['depuis'], ...n, colere: Math.min(1, n.colere), bonheur: cent(v['bonheur'], 50),
    ...(fini(v['verse']) && { verse: v['verse'] }), ...(estObjet(d) && fini(d['pas']) && fini(d['quantite']) && typeof d['ressource'] === 'string' && Object.hasOwn(RESSOURCES, d['ressource']) && { dernier: { pas: d['pas'], ressource: d['ressource'] as IdRessource, quantite: d['quantite'], ...(fini(d['pieces']) && { pieces: d['pieces'] }) } }),
    ...(fini(v['clients']) && { clients: Math.min(1, Math.max(0, v['clients'])) }), ...(fini(v['commande']) && { commande: v['commande'] }), ...(fini(v['vin']) && { vin: v['vin'] }), ...(estObjet(v['envies']) && { envies: parRessource(v['envies'], (x) => (fini(x) && x >= 0 ? x : null)) }),
    ...(Array.isArray(v['achats']) && { achats: liste(v['achats']).flatMap((x): AchatMaison[] => (fini(x['pas']) && texte(x['quoi']) && fini(x['prix']) ? [{ pas: x['pas'], quoi: x['quoi'] as string, prix: x['prix'], ...(x['fete'] === true && { fete: true }) }] : [])) }),
    ...(fini(v['emprunte']) && { emprunte: v['emprunte'] }), ...((t) => (estObjet(t) && fini(t['capital']) && t['capital'] >= 0 && fini(t['maj']) ? { dette: { a: t['a'] === 'toi' ? ('toi' as const) : ('marchand' as const), capital: t['capital'], prete: fini(t['prete']) ? t['prete'] : t['capital'], courus: fini(t['courus']) ? Math.max(0, t['courus']) : 0, maj: t['maj'], depuis: fini(t['depuis']) ? t['depuis'] : t['maj'], ...(t['vendu'] === true && { vendu: true }) } } : {}))(v['dette']),
    ...(fini(v['cadeau']) && { cadeau: v['cadeau'], ...(v['aime'] === true && { aime: true as const, ...(fini(v['fois']) && v['fois'] > 0 && { fois: Math.min(Math.max(...Object.values(FOIS_BIJOU)), v['fois']) }) }) }), ...(estObjet(q) && fini(q['pas']) && { demande: { pas: q['pas'], ouverte: q['ouverte'] === true } }), ...(estObjet(p) && fini(p['pas']) && CAUSES.includes(p['cause']) && { part: { pas: p['pas'], cause: p['cause'] as CauseDepart } }),
    ...((x) => (estObjet(x) && fini(x['repas']) && fini(x['valeur']) && x['repas'] >= 0 && x['valeur'] >= 0 ? { commun: { repas: x['repas'], valeur: x['valeur'] } } : {}))(v['commun']),
    ...(fini(v['libre']) && { libre: v['libre'] }), an: nombres(v['an'], ANNEE_VIDE), ...(estObjet(v['avant']) && { avant: nombres(v['avant'], ANNEE_VIDE) }),
  };
}
const FAITS: readonly unknown[] = ['grace', 'don', 'toit', 'depart', 'offre', 'renvoi', 'loyer', 'saisie'];
function villageLu(v: unknown): EtatVillage | null {
  if (!estObjet(v)) return null;
  const { taux, communs } = v;
  const zones = liste(v['zones']).flatMap((z): ZonePosee[] => (texte(z['id']) && [z['x'], z['y'], z['l'], z['h']].every((n) => Number.isSafeInteger(n)) && (z['l'] as number) > 0 && (z['h'] as number) > 0 ? [{ id: z['id'] as string, x: z['x'] as number, y: z['y'] as number, l: z['l'] as number, h: z['h'] as number }] : []));
  const partis = liste(v['partis']).flatMap((x) => (texte(x['nom']) && fini(x['pas']) && CAUSES.includes(x['cause']) ? [{ nom: x['nom'] as string, pas: x['pas'], cause: x['cause'] as CauseDepart, ...((x['maison'] === 'abimee' || x['maison'] === 'a_terre') && { maison: x['maison'] as 'abimee' | 'a_terre' }) }] : []));
  return {
    ...(estObjet(taux) && { taux: Object.fromEntries(Object.entries(taux).filter(([k, n]) => Object.hasOwn(IMPOTS, k) && fini(n)).map(([k, n]) => [k as IdImpot, Math.round(cent(n, 0))])) as Taux }), ...(fini(v['grace']) && { grace: v['grace'] }),
    estime: cent(v['estime'], 50), reputation: cent(v['reputation'], 50), parties: Number.isSafeInteger(v['parties']) ? Math.max(0, v['parties'] as number) : 0,
    journal: liste(v['journal']).flatMap((x): FaitVillage[] => (fini(x['pas']) && FAITS.includes(x['quoi']) ? [{ pas: x['pas'], quoi: x['quoi'] as CleEvenement, ...(texte(x['nom']) && { nom: x['nom'] as string }), ...(fini(x['estime']) && { estime: x['estime'] }), ...(fini(x['reputation']) && { reputation: x['reputation'] }) }] : [])),
    ...(zones.length && { zones }), ...(Number.isSafeInteger(v['derniereZone']) && (v['derniereZone'] as number) > 0 && { derniereZone: v['derniereZone'] as number }), ...(estObjet(communs) && { communs: Object.fromEntries(Object.entries(communs).filter((x): x is [string, number] => fini(x[1])).map(([k, n]) => [k, Math.min(1, Math.max(0, n))])) }), ...(partis.length && { partis }), ...marcheLu(v), livre: nombres(v['livre'], LIVRE_VIDE),
  };
}
/** Relit une famille. Null : elle n'est pas lisible, et s'en va sans rien casser. */
function familleLue(b: Brut): Famille | null {
  const [id, nom, metier] = [texte(b['id']), texte(b['nom']), metierLu(b['metier'])];
  const membres = liste(b['membres']).flatMap(membreLu);
  const { sortie, trajet } = b;
  let etape = ETAPES.includes(b['etape']) ? (b['etape'] as EtapeFamille) : null;
  if (!id || !nom || !metier || !membres.length || !etape || !point(sortie) || !Number.isSafeInteger(b['numero'])) return null;
  const terre = terreLue(b['terre']);
  const maison = maisonLue(b['maison']);
  const chez = terre && (terre.facon === 'maison' || maison);
  // Sans terre lisible, on ne peut plus être chez soi : ils se présentent de nouveau.
  if (!chez && (etape === 'emmenage' || etape === 'bati' || etape === 'installee')) etape = 'attend';
  const c = b['chantier'];
  const gouts = estObjet(b['gouts']) ? b['gouts'] : {};
  const t = estObjet(trajet) && points(trajet['points']).length && fini(trajet['depuis']) && fini(trajet['fin']) ? { points: points(trajet['points']), depuis: trajet['depuis'], fin: Math.max(trajet['depuis'], trajet['fin']) }
    // En chemin, mais on ne sait plus par où : ils sont arrivés, là où ils sont entrés dans le pays.
    : etape === 'arrive' || etape === 'repart' || etape === 'emmenage' ? { points: [{ x: sortie.x, y: sortie.y }], depuis: fini(b['depuis']) ? b['depuis'] : 0, fin: fini(b['depuis']) ? b['depuis'] : 0 } : null;
  const compte = compteLu(b['compte']);
  const chemins = estObjet(b['chemins']) ? Object.fromEntries(Object.entries(b['chemins']).map(([k, v]) => [k, points(v)] as const).filter(([, v]) => v.length)) : null;
  return {
    id, numero: b['numero'] as number, nom, metier, caractere: parmi(b['caractere'], CARACTERES, 'econome'), gouts: { couleur: parmi(gouts['couleur'], COULEURS, 'rouge'), aime: parmi(gouts['aime'], GOUTS, 'jardin') },
    bourse: fini(b['bourse']) ? Math.max(0, b['bourse']) : 0, surface: fini(b['surface']) && b['surface'] > 0 ? b['surface'] : 100, membres, etape, depuis: fini(b['depuis']) ? b['depuis'] : 0, sortie: { x: sortie.x, y: sortie.y },
    ...(t && { trajet: t }), ...(chez && { terre: terre! }), ...(chez && maison && { maison }),
    ...(chez && maison && {
      meubles: meublesLus(b['meubles'], maison), exterieurs: exterieursLus(b['exterieurs'], maison), traces: tracesLues(b['traces'], maison),
      chantier: chantierLu(c),
    }),
    ...(chemins && Object.keys(chemins).length && { chemins }), ...(chez && compte && { compte }), ...(texte(b['fondateur']) && { fondateur: b['fondateur'] as string }), ...(texte(b['arrives']) && { arrives: b['arrives'] as string }), ...(fini(b['derniers']) && { derniers: b['derniers'] }),
  };
}
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireFamilles(v: unknown): EtatFamilles | undefined {
  if (!estObjet(v)) return undefined;
  const familles = liste(v['familles']).flatMap((b) => familleLue(b) ?? []);
  const laissees = liste(v['laissees']).flatMap((b): MaisonLaissee[] => {
    const [id, de, terre] = [texte(b['id']), texte(b['de']), terreLue(b['terre'])];
    const maison = maisonLue(b['maison']);
    return id && de && terre && maison ? [{ id, de, ...(b['saisie'] === true && { saisie: true as const }), ...(b['chassee'] === true && { chassee: true as const }), ...(fini(b['payee']) && { payee: Math.min(1, Math.max(0, b['payee'])) }), ...(fini(b['abimee']) && { abimee: Math.min(1, Math.max(0.05, b['abimee'])) }), ...(Number.isSafeInteger(b['numero']) && { numero: b['numero'] as number }), ...(point(b['entree']) && { entree: { x: b['entree'].x, y: b['entree'].y } }), terre, maison, meubles: meublesLus(b['meubles'], maison), exterieurs: exterieursLus(b['exterieurs'], maison), traces: tracesLues(b['traces'], maison), depuis: fini(b['depuis']) ? b['depuis'] : 0 }] : [];
  });
  const [appel, appele] = [v['appel'], estObjet(v['appel']) ? metierLu(v['appel']['metier']) : null];
  const village = villageLu(v['village']);
  const venues = Number.isSafeInteger(v['venues']) ? Math.max(0, v['venues'] as number) : 0;
  const refus = v['refusFondateurs'];
  return { ...(estObjet(refus) && { refusFondateurs: Object.fromEntries(Object.entries(refus).filter((x): x is [string, number] => fini(x[1]))) }), familles, venues: Math.max(venues, ...familles.map((f) => f.numero)), ...(fini(v['prochaine']) && { prochaine: v['prochaine'] }), ...(fini(v['annonce']) && { annonce: v['annonce'] }), ...(appele && estObjet(appel) && fini(appel['prix']) && fini(appel['pas']) && { appel: { metier: appele, prix: Math.max(0, appel['prix']), pas: appel['pas'] } }), ...(laissees.length && { laissees }), ...(village && { village }) };
}
