import type { IdCulture } from './contrat';
import { TOUTES_CULTURES } from './donnees/cultures';
import { type IdRecette, RECETTES_CUISINE } from './donnees/cuisine';

/** Ce que l'état retient des cultures, de la cuisine et de l'arrosage, d'un seul bloc (`Simulation.cuisine`). Types, et relecture d'une sauvegarde. */

/** Le dernier vrai repas de quelqu'un : ses atouts durent jusqu'à `jusqua`. */
export interface RepasPris {
  recette: IdRecette;
  depuis: number;
  jusqua: number;
}
/** Un plat prêt, gardé au chaud près du feu : chacun vient y manger. */
export interface Plat {
  id: string;
  recette: IdRecette;
  rations: number;
  /** Stock du feu (`k:<meuble>`) où il attend. */
  feu: string;
  x: number;
  y: number;
  /** Pas auquel il a été prêt. */
  depuis: number;
}
/** Un plat à préparer. */
export interface Commande {
  id: string;
  recette: IdRecette;
  rations: number;
  /** Qui cuisine, et à quel feu. */
  pour: string;
  feu: string;
  heures: number;
  fait: number;
  /** Menu du jour : si un ingrédient vient à manquer, on change de plat. */
  menu?: true;
  /** Décidé par le cuisinier lui-même. */
  auto?: true;
}
/** Ce que l'on pend au fumoir ou au séchoir. */
export type Conserve = 'poisson' | 'viande' | 'herbes';
export const CONSERVES: readonly Conserve[] = ['poisson', 'viande', 'herbes'];
/** Une ligne de la file d'un fumoir ou d'un séchoir : ce que le joueur y a commandé, et combien de fois encore. */
export interface OrdreConserve {
  id: string;
  /** Le stock du fumoir ou du séchoir. */
  stockId: string;
  quoi: Conserve;
  combien: number;
  /** Qui le fera, si le joueur l'a choisi. */
  pour?: string;
  /** Avant ses autres travaux. */
  presse?: true;
}
export interface Cuisine {
  /** Pas auquel le réglage a été allumé. */
  depuis: number;
  /**
   * Ce que les réserves de légumes et de grain doivent à chaque culture nouvelle, en unités de `legumes` ou de `ble`. Le reste est du mélange
   * ordinaire. `vu` : le total en réserve la dernière fois qu'on a compté ; ce qui est parti depuis est parti à proportion.
   */
  garde: Readonly<Partial<Record<IdCulture, number>>>;
  vu: Readonly<{ ble: number; legumes: number }>;
  repas: Readonly<Record<string, RepasPris>>;
  plats: readonly Plat[];
  commandes: readonly Commande[];
  /** Cuisiniers nommés, et leur habileté. */
  cuisiniers: Readonly<Record<string, number>>;
  /** La dernière culture choisie : celle que l'écran met en valeur. */
  derniere?: IdCulture;
  /** Le plat que le joueur impose au cuisinier ; absent : il choisit. */
  impose?: IdRecette;
  /** Heures déjà faites à fumer ou à sécher, par stock du fumoir ou du séchoir. */
  fournees?: Readonly<Record<string, number>>;
  /** Ce que le joueur a commandé au fumoir et au séchoir, dans l'ordre. Absent : rien, et tout se passe comme avant. */
  conserves?: readonly OrdreConserve[];
  /** Meubles et objets que le joueur déclare communs. Sans effet avant les familles (chapitre 4). */
  communs?: readonly string[];
  /** Mètres carrés déjà arrosés, par champ, tant que l'arrosage n'est pas fini. */
  arrosages: Readonly<Record<string, number>>;
}
export const CUISINE_VIDE = (pas: number): Cuisine => ({ depuis: pas, garde: {}, vu: { ble: 0, legumes: 0 }, repas: {}, plats: [], commandes: [], cuisiniers: {}, arrosages: {} });

type Brut = Record<string, unknown>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown, defaut = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : defaut);
const estRecette = (v: unknown): v is IdRecette => typeof v === 'string' && Object.hasOwn(RECETTES_CUISINE, v);
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
const table = (v: unknown, bon: (k: string) => boolean = () => true): Record<string, number> => (estObjet(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, number] => bon(x[0]) && nombre(x[1], -1) > 0)) : {});
const uniques = <T extends { id: string }>(l: readonly T[]): T[] => [...new Map(l.map((x) => [x.id, x])).values()];

/** Ce qui est illisible est laissé, jamais d'erreur. */
export function lireCuisine(v: unknown): Cuisine | null {
  if (!estObjet(v)) return null;
  const liste = (x: unknown): Brut[] => (Array.isArray(x) ? x.filter(estObjet) : []);
  const vu = estObjet(v['vu']) ? v['vu'] : {};
  return {
    depuis: nombre(v['depuis']),
    garde: table(v['garde'], (k) => Object.hasOwn(TOUTES_CULTURES, k)) as Cuisine['garde'],
    vu: { ble: nombre(vu['ble']), legumes: nombre(vu['legumes']) },
    repas: estObjet(v['repas']) ? Object.fromEntries(Object.entries(v['repas']).flatMap(([id, r]) => (estObjet(r) && estRecette(r['recette']) ? [[id, { recette: r['recette'], depuis: nombre(r['depuis']), jusqua: nombre(r['jusqua']) }]] : []))) : {},
    plats: uniques(liste(v['plats']).flatMap((b): Plat[] => (texte(b['id']) && texte(b['feu']) && estRecette(b['recette']) && nombre(b['rations']) > 0 ? [{ id: b['id'], recette: b['recette'], rations: nombre(b['rations']), feu: b['feu'], x: nombre(b['x']), y: nombre(b['y']), depuis: nombre(b['depuis']) }] : []))),
    commandes: uniques(liste(v['commandes']).flatMap((b): Commande[] => (texte(b['id']) && texte(b['feu']) && texte(b['pour']) && estRecette(b['recette']) && nombre(b['heures']) > 0 && nombre(b['rations']) > 0
      ? [{ id: b['id'], recette: b['recette'], rations: nombre(b['rations']), pour: b['pour'], feu: b['feu'], heures: nombre(b['heures']), fait: nombre(b['fait']), ...(b['menu'] === true && { menu: true as const }), ...(b['auto'] === true && { auto: true as const }) }]
      : []))),
    cuisiniers: table(v['cuisiniers']),
    arrosages: table(v['arrosages']),
    ...(typeof v['derniere'] === 'string' && Object.hasOwn(TOUTES_CULTURES, v['derniere']) && { derniere: v['derniere'] as IdCulture }), ...(estRecette(v['impose']) && { impose: v['impose'] }),
    ...(estObjet(v['fournees']) && { fournees: table(v['fournees']) }), ...((l) => l.length && { conserves: l })(uniques(liste(v['conserves']).flatMap((b): OrdreConserve[] => { const [id, stockId, quoi, pour, n] = [b['id'], b['stockId'], b['quoi'] as Conserve, b['pour'], Math.floor(nombre(b['combien']))]; return texte(id) && texte(stockId) && CONSERVES.includes(quoi) && n > 0 ? [{ id, stockId, quoi, combien: Math.min(9, n), ...(texte(pour) && { pour }), ...(b['presse'] === true && { presse: true as const }) }] : []; }))), ...(Array.isArray(v['communs']) && { communs: v['communs'].filter(texte) }),
  };
}
