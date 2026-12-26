import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { FONTES } from '../donnees/legendes';
import { METIERS, type IdMetier } from '../donnees/metiers';
import { MEUBLES } from '../donnees/meubles';
import { SOLS } from '../donnees/materiaux';
import { MOBILIER } from '../donnees/mobilier';
import { OUVERTURES } from '../donnees/ouvertures';
import {
  COPRODUCTIONS, CULTURE_SERRE, EN_ATTENTE, OUVERTURES_PAR_DEFAUT, OUVRIERS_HABITUELS, RECETTES_EXTERIEUR, RECETTES_FINITIONS, RECETTES_GARNITURES, RECETTES_GARNITURES_ROYALES, RECETTES_MEUBLES, RECETTES_MURS,
  FACONS_PORTAIL, PART_MURET, PART_POTEAUX, RECETTES_OUVERTURES, RECETTES_PONTS, RECETTES_PORTAILS, RECETTE_PASSAGE, RECETTES_SOLS, RECETTES_TOITS, SORTES_BIJOUX, TAUX_DEMOLITION, TRANSFORMATIONS, type Coproduction, type Quantites,
  type Recette, type RecetteExterieur, type RecetteMeuble, type Transformation,
} from '../donnees/recettes';
import { RESSOURCES, type FicheRessource, type IdDeBase, type IdRessource } from '../donnees/ressources';
import { facade } from '../modele/halles';
import { solsDedans } from '../modele/sols-dedans';
import { type Ouverture, type PlanMaison, SANS_SOL, placerOuvertures, segmentsMur } from '../modele/plan';
import { aire } from '../rendu/formes';

/**
 * Calcul des coûts : coût = matériaux + jours de travail × salaire. Logique pure ; tous les nombres viennent des données.
 * Les valeurs rendues sont exactes : on arrondit seulement pour l'affichage.
 */

/** Prix du marché du moment pour des ressources primaires ou importées ; ce qui manque garde sa valeur de base, ou le coût de sa recette. */
export type PrixPrimaires = Readonly<Partial<Record<IdDeBase, number>>>;

export interface Cout {
  /** Quantité de chaque ressource à fournir. */
  materiaux: Quantites;
  coutMateriaux: number;
  /** Jours de travail sur place (le travail déjà contenu dans les matériaux n'y est pas). */
  jours: number;
  mainDoeuvre: number;
  total: number;
}

/** D'où vient une ressource : son travail, ce qu'on en obtient et la part du coût qu'elle porte (1 si elle sort seule). */
export interface Source {
  recette: Recette;
  quantite: number;
  part: number;
}
type Sources = Readonly<Record<string, Source>>;
type Fiches = Readonly<Record<string, FicheRessource>>;
const entrees = (q: Quantites): [IdRessource, number][] => Object.entries(q) as [IdRessource, number][];

/** Range toutes les recettes de ressources par produit. Refuse deux sources pour une même ressource, ou des parts qui ne font pas 1. */
export function sourcesDe(transformations: Readonly<Record<string, Transformation>>, coproductions: Readonly<Record<string, Coproduction>>): Sources {
  const res: Record<string, Source> = {};
  const ranger = (id: string, source: Source): void => {
    if (Object.hasOwn(res, id)) throw new Error(`Deux recettes pour ${id}`);
    res[id] = source;
  };
  for (const [id, t] of Object.entries(transformations)) ranger(id, { recette: t, quantite: t.produit, part: 1 });
  for (const [id, c] of Object.entries(coproductions)) {
    const produits = Object.entries(c.produits);
    if (Math.abs(produits.reduce((s, [, p]) => s + p.part, 0) - 1) > 1e-9) throw new Error(`Les parts de « ${id} » ne font pas 1`);
    for (const [produit, p] of produits) ranger(produit, { recette: c, ...p });
  }
  return res;
}

const SOURCES = sourcesDe({ ...TRANSFORMATIONS, ...FONTES }, COPRODUCTIONS);

/** Fonction `id → coût d'une unité`, qui retient ses résultats. Les tests lui donnent d'autres données pour vérifier les boucles. */
export function evaluateur(prix: PrixPrimaires = {}, sources: Sources = SOURCES, fiches: Fiches = RESSOURCES): (id: string) => number {
  const connus = new Map<string, number>();
  const enCours = new Set<string>();
  const evaluer = (id: string): number => {
    const connu = connus.get(id);
    if (connu !== undefined) return connu;
    if (!Object.hasOwn(fiches, id)) throw new Error(`Ressource inconnue : ${id}`);
    let cout = prix[id as IdDeBase] ?? fiches[id]!.valeur;
    if (cout !== undefined) {
      if (!Number.isFinite(cout) || cout < 0) throw new Error(`Prix illisible pour ${id} : ${cout}`);
    } else {
      const source = Object.hasOwn(sources, id) ? sources[id]! : undefined;
      if (!source) throw new Error(`Aucune recette pour ${id}`);
      if (enCours.has(id)) throw new Error(`Boucle dans les recettes : ${[...enCours, id].join(' → ')}`);
      enCours.add(id);
      const { recette: r, quantite, part } = source;
      cout = ((entrees(r.materiaux).reduce((s, [e, q]) => s + q * evaluer(e), 0) + r.jours * METIERS[r.metier].salaire) * part) / quantite;
      enCours.delete(id);
    }
    connus.set(id, cout);
    return cout;
  };
  return evaluer;
}

const valeursDeBase = evaluateur();
const selon = (prix?: PrixPrimaires): ((id: string) => number) => (prix ? evaluateur(prix) : valeursDeBase);

/** Coût de revient d'une unité de ressource. */
export const coutRessource = (id: IdRessource, prix?: PrixPrimaires): number => selon(prix)(id);

/** Coût d'une recette exécutée `fois` fois (ou sur `fois` mètres, mètres carrés…). */
export function coutRecette(r: Recette, fois = 1, prix?: PrixPrimaires): Cout {
  const valeur = selon(prix);
  const materiaux = Object.fromEntries(entrees(r.materiaux).map(([id, q]) => [id, q * fois])) as Quantites;
  const coutMateriaux = entrees(materiaux).reduce((s, [id, q]) => s + q * valeur(id), 0);
  const jours = r.jours * fois;
  const mainDoeuvre = jours * METIERS[r.metier].salaire;
  return { materiaux, coutMateriaux, jours, mainDoeuvre, total: coutMateriaux + mainDoeuvre };
}

/** Additionne des coûts : un ameublement, un jardin, une maison. */
export function additionner(couts: readonly Cout[]): Cout {
  const materiaux: Partial<Record<IdRessource, number>> = {};
  const res = { materiaux, coutMateriaux: 0, jours: 0, mainDoeuvre: 0, total: 0 };
  for (const c of couts) {
    for (const [id, q] of entrees(c.materiaux)) materiaux[id] = (materiaux[id] ?? 0) + q;
    res.coutMateriaux += c.coutMateriaux;
    res.jours += c.jours;
    res.mainDoeuvre += c.mainDoeuvre;
    res.total += c.total;
  }
  return res;
}

function chercher<T>(id: string, quoi: string, ...listes: Readonly<Record<string, T>>[]): T {
  const liste = listes.find((l) => Object.hasOwn(l, id));
  if (!liste) throw new Error(`Aucune recette de ${quoi} pour « ${id} »`);
  return liste[id]!;
}

export const recetteMeuble = (id: string): RecetteMeuble => chercher<RecetteMeuble>(id, 'meuble', RECETTES_MEUBLES, EN_ATTENTE.meubles);
export const recetteExterieur = (id: string): RecetteExterieur => chercher<RecetteExterieur>(id, 'extérieur', RECETTES_EXTERIEUR, EN_ATTENTE.exterieur);

export interface OptionsMeuble {
  /** Taille au sol en mètres, si elle n'est pas celle du catalogue. Ne compte que pour ce qui se paie au mètre carré (tapis). */
  l?: number;
  h?: number;
  prix?: PrixPrimaires;
}

/** Coût d'un meuble, le même pour tous ses modèles. Accepte un meuble posé comme options : `coutMeuble(m.type, m)`. */
export function coutMeuble(id: string, { l, h, prix }: OptionsMeuble = {}): Cout {
  const r = recetteMeuble(id);
  if (r.par !== 'metre_carre') return coutRecette(r, 1, prix);
  const fiche = MEUBLES[id];
  const surface = (l ?? fiche?.l ?? 1) * (h ?? fiche?.h ?? 1);
  if (!Number.isFinite(surface) || surface < 0) throw new Error(`Taille illisible pour ${id} : ${l} × ${h}`);
  return coutRecette(r, surface, prix);
}

/** De la plus simple à la plus riche. */
const ordreFinitions = (Object.keys(FINITIONS) as IdFinition[]).sort((a, b) => FINITIONS[a].niveau - FINITIONS[b].niveau);

/** Finition que porte un meuble à l'achat : celle de sa fiche, le bois brut sinon. */
export const finitionNeuve = (id: string): IdFinition => (Object.hasOwn(MEUBLES, id) ? MEUBLES[id]!.finition : undefined) ?? 'brut';

/** Une étape d'amélioration, pour une part d'ouvrage : une finition du bâti, ou une garniture de sa famille pour la pierre et le métal. */
export function recetteEtape(idMeuble: string, vers: IdFinition): Recette {
  const fiche = Object.hasOwn(MEUBLES, idMeuble) ? MEUBLES[idMeuble] : undefined;
  if (fiche?.amelioration !== 'garniture') return chercher<Recette>(vers, 'finition', RECETTES_FINITIONS);
  return chercher<Recette>(vers, `garniture (${idMeuble})`, chercher<Readonly<Record<string, Recette>>>(fiche.categorie, 'garniture', RECETTES_GARNITURES));
}

/**
 * Coût pour amener un meuble d'une finition à une autre, plus riche : la somme des étapes, chacune multipliée par la part d'ouvrage
 * du meuble. Refuse de descendre, ou de partir d'une finition plus simple que celle du meuble neuf.
 */
export function coutAmelioration(idMeuble: string, finitionDe: IdFinition, finitionVers: IdFinition, prix?: PrixPrimaires): Cout {
  const { ouvrage } = recetteMeuble(idMeuble);
  const rang = (f: IdFinition): number => {
    const i = ordreFinitions.indexOf(f);
    if (i < 0) throw new Error(`Finition inconnue : ${f}`);
    return i;
  };
  const [de, vers] = [rang(finitionDe), rang(finitionVers)];
  if (ouvrage === undefined) throw new Error(`« ${idMeuble} » ne s’améliore pas`);
  if (de < rang(finitionNeuve(idMeuble))) throw new Error(`« ${idMeuble} » a déjà mieux que la finition « ${finitionDe} »`);
  if (vers <= de) throw new Error(`Passer de « ${finitionDe} » à « ${finitionVers} » n’améliore rien`);
  return additionner(ordreFinitions.slice(de + 1, vers + 1).map((f) => coutRecette(recetteEtape(idMeuble, f), ouvrage, prix)));
}

/** Coût des embellissements d'un meuble royal, du cran qu'il a déjà (0 : aucun) au cran voulu (1 à 4). Le niveau du meuble ne change pas. */
export function coutGarnitureRoyale(idMeuble: string, cran: number, depuis = 0, prix?: PrixPrimaires): Cout {
  const crans = chercher(idMeuble, 'garniture royale', RECETTES_GARNITURES_ROYALES);
  const entier = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= crans.length;
  if (!entier(cran) || !entier(depuis) || cran <= depuis) throw new Error(`Crans de garniture illisibles : de ${depuis} à ${cran}`);
  return additionner(crans.slice(depuis, cran).map((r) => coutRecette(r, 1, prix)));
}

export type IdSerre = 'petite_serre' | 'grande_serre';

export interface BilanSerre {
  /** Emprise au sol, en mètres carrés. */
  surface: number;
  /** Prix d'achat, une seule fois. */
  construction: number;
  /** Paniers récoltés par an. */
  paniers: number;
  /** Ventes de l'année, moins les graines, le chauffage, l'entretien et le jardinier. */
  gainParAn: number;
  /** Années de jeu pour rembourser l'achat ; infini si la serre ne gagne rien. */
  annees: number;
}

/** Ce que rapporte une serre bien tenue, d'après les hypothèses de `CULTURE_SERRE`. */
export function bilanSerre(id: IdSerre = 'petite_serre', prix?: PrixPrimaires): BilanSerre {
  const { l, h } = MOBILIER[id];
  const surface = l * h;
  const construction = coutExterieur(id, 1, prix).total;
  const [revient, champs] = [coutRessource('legumes_serre', prix), coutRessource('legumes', prix)];
  let [paniers, gainParAn] = [0, 0];
  for (const s of Object.values(CULTURE_SERRE)) {
    const recolte = s.rendement * surface;
    paniers += recolte;
    gainParAn += recolte * (s.prixVente * champs - revient);
  }
  return { surface, construction, paniers, gainParAn, annees: gainParAn > 0 ? construction / gainParAn : Infinity };
}

export type SorteBijou = keyof typeof SORTES_BIJOUX;
/** Coût d'un bijou selon sa pierre. */
export const coutBijou = (sorte: SorteBijou, prix?: PrixPrimaires): Cout => coutRecette(chercher<Recette>(sorte, 'bijou', SORTES_BIJOUX), 1, prix);

/** Le « modèle » d'un passage sans porte, dans un devis. */
export const PASSAGE = 'passage';
/** Modèle dont une porte ou une fenêtre prend le prix. */
export const modeleOuverture = (o: Pick<Ouverture, 'type' | 'style' | 'libre'>): string => (o.libre ? PASSAGE : o.style ?? OUVERTURES_PAR_DEFAUT[o.type]);

/** Coût d'un objet d'extérieur ; `longueurM` ne compte que pour un objet tracé (1 mètre par défaut). */
export function coutExterieur(id: string, longueurM = 1, prix?: PrixPrimaires): Cout {
  const r = recetteExterieur(id);
  if (!Number.isFinite(longueurM) || longueurM < 0) throw new Error(`Longueur illisible : ${longueurM}`);
  return coutRecette(r, r.par === 'metre' ? longueurM : 1, prix);
}

export interface PosteDevis extends Cout {
  poste: 'mur' | 'cloison' | 'sol' | 'toit' | 'porte' | 'fenetre';
  /** Matériau de mur, de sol ou de toit ; modèle de porte ou de fenêtre. */
  materiau: string;
  quantite: number;
  unite: 'm' | 'm²' | 'pièce';
}

export interface Devis extends Cout {
  postes: PosteDevis[];
  /** Surface au sol, en mètres carrés. */
  surface: number;
  ouvriers: number;
  /** Durée du chantier, en jours entiers : plus d'ouvriers vont plus vite, pour le même coût. */
  joursChantier: number;
}

export type PlanAChiffrer = Pick<PlanMaison, 'pieces' | 'ouvertures' | 'toit' | 'coins' | 'murs' | 'salles' | 'dalles'>;

export { PART_MURET, PART_POTEAUX };
/** Une part d'une recette : « le quart d'un mur ». */
const partDe = (r: Recette, part: number): Recette => ({ ...r, materiaux: Object.fromEntries(entrees(r.materiaux).map(([id, q]) => [id, q * part])) as Quantites, jours: r.jours * part });
export type GenreDeMur = 'plein' | 'muret' | 'poteaux';
/** Un mètre de mur dehors, plein ou libre, de muret ou de rangée de poteaux. */
export function recetteMur(materiau: string, genre: GenreDeMur = 'plein'): Recette {
  const r = chercher(materiau, 'mur', RECETTES_MURS).exterieur;
  return genre === 'plein' ? r : partDe(r, genre === 'muret' ? PART_MURET : PART_POTEAUX);
}
/** Ce que coûtent les murs qui ne bordent aucune salle (enclos, murets, bouts de mur). `devisMaison` ne les compte pas ; leurs portillons, si. */
export function devisMursLibres(plan: PlanAChiffrer, prix?: PrixPrimaires): Cout {
  return additionner(segmentsMur(plan).filter((s) => s.type === 'libre').map((s) =>
    coutRecette(recetteMur(s.mur, s.genre === 'muret' || s.genre === 'poteaux' ? s.genre : 'plein'), Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), prix)));
}

/** Ce qui porte ce sol au-dessus de l'eau : le bois pour la terre, le gravier et les planchers, la pierre pour le reste. Comme le dessin. */
export const structureDuPont = (sol: string): 'bois' | 'pierre' =>
  (['terre', 'gravier', 'planches', 'parquet', 'panneaux', 'marqueterie', 'marqueterie_doree'].includes(chercher(sol, 'sol', SOLS).texture) ? 'bois' : 'pierre');
/** Un pont, tablier et sol compris. Mètres de rive à rive, et de large. */
export function coutPont(sol: string, longueurM: number, largeurM: number, prix?: PrixPrimaires): Cout {
  const surface = longueurM * largeurM;
  if (!Number.isFinite(surface) || surface < 0) throw new Error(`Taille de pont illisible : ${longueurM} × ${largeurM}`);
  return additionner([RECETTES_PONTS[structureDuPont(sol)], recettePoste('sol', sol)].map((r) => coutRecette(r, surface, prix)));
}

/** Recette d'un portail : `modele` est son dessin, `modeleCloture` celui de la clôture qui le porte. */
export function recettePortail(cloture: string, modele = 0, modeleCloture = 0): Recette {
  const facons = chercher(cloture, 'portail', FACONS_PORTAIL);
  const tour = <T>(l: readonly T[], i: number): T => l[((Math.floor(i) % l.length) + l.length) % l.length]!;
  return RECETTES_PORTAILS[tour(tour(facons, modeleCloture), modele)];
}
export const coutPortail = (cloture: string, modele = 0, modeleCloture = 0, prix?: PrixPrimaires): Cout => coutRecette(recettePortail(cloture, modele, modeleCloture), 1, prix);

/**
 * Devis d'une maison sans ses meubles. Les longueurs suivent l'axe des murs ; une cloison entre deux pièces compte une fois,
 * et le mur se compte plein. Chaque porte ou fenêtre s'ajoute au prix fixe de son modèle, quelle que soit sa largeur.
 */
export function devisMaison(plan: PlanAChiffrer, options: { ouvriers?: number; prix?: PrixPrimaires } = {}): Devis {
  const ouvriers = options.ouvriers ?? OUVRIERS_HABITUELS;
  if (!Number.isInteger(ouvriers) || ouvriers < 1) throw new Error(`Il faut au moins un ouvrier (reçu : ${ouvriers})`);
  const segments = segmentsMur(plan);
  const mesures = new Map<string, { poste: PosteDevis['poste']; materiau: string; quantite: number }>();
  const mesurer = (poste: PosteDevis['poste'], quantite: number, materiau: string): void => {
    const cle = `${poste}/${materiau}`;
    const m = mesures.get(cle) ?? { poste, materiau, quantite: 0 };
    m.quantite += quantite;
    mesures.set(cle, m);
  };

  // Le mur entre une pièce et une halle est une façade. Des poteaux comptent pour une part du mur qu'ils remplacent, même au milieu d'une salle.
  for (const type of ['exterieur', 'cloison'] as const) {
    for (const s of segments) {
      if (s.type === 'libre' || (s.genre === 'poteaux' || facade(plan, s) ? 'exterieur' : 'cloison') !== type) continue;
      mesurer(type === 'exterieur' ? 'mur' : 'cloison', Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) * (s.genre === 'poteaux' ? PART_POTEAUX : 1), s.mur);
    }
  }
  let surface = 0;
  for (const p of plan.pieces) {
    const a = Math.abs(aire(p.contour));
    surface += a;
    if (!plan.dalles && p.sol !== SANS_SOL) mesurer('sol', a, p.sol);
  }
  // Seul le sol qui se voit se paie : ce qui est peint remplace le fond.
  if (plan.dalles) for (const s of solsDedans({ ...plan, souvenirs: undefined })) for (const [sol, a] of Object.entries(s.surfaces)) mesurer('sol', a, sol);
  if (surface > 0) mesurer('toit', surface, plan.toit);
  const placees = placerOuvertures({ id: '', x: 0, y: 0, angle: 0, graine: 0, ...plan }, segments);
  for (const type of ['porte', 'fenetre'] as const) {
    for (const o of placees) if (o.ouverture.type === type) mesurer(type, 1, modeleOuverture(o.ouverture));
  }

  const postes = [...mesures.values()].map((m): PosteDevis => {
    const unite = m.poste === 'mur' || m.poste === 'cloison' ? 'm' : m.poste === 'sol' || m.poste === 'toit' ? 'm²' : 'pièce';
    return { ...m, unite, ...coutRecette(recettePoste(m.poste, m.materiau), m.quantite, options.prix) };
  });
  const somme = additionner(postes);
  // La marge évite qu'un reste de calcul (12,0000001) ajoute un jour.
  return { ...somme, postes, surface, ouvriers, joursChantier: Math.max(0, Math.ceil(somme.jours / ouvriers - 1e-6)) };
}

/** Recette d'un poste du devis, pour une unité (mètre, mètre carré, pièce). */
export function recettePoste(poste: PosteDevis['poste'], materiau: string): Recette {
  switch (poste) {
    case 'mur': return chercher(materiau, 'mur', RECETTES_MURS).exterieur;
    case 'cloison': return chercher(materiau, 'mur', RECETTES_MURS).cloison;
    case 'sol': return chercher(materiau, 'sol', RECETTES_SOLS);
    case 'toit': return chercher(materiau, 'toit', RECETTES_TOITS);
    default:
      if (poste === 'porte' && materiau === PASSAGE) return RECETTE_PASSAGE;
      if (Object.hasOwn(OUVERTURES, materiau) && OUVERTURES[materiau]!.type !== poste) throw new Error(`« ${materiau} » n’est pas un modèle de ${poste}`);
      return chercher(materiau, poste, RECETTES_OUVERTURES);
  }
}

/** Ce que rend la démolition d'une maison, d'un meuble ou d'un objet : une part des matériaux, jamais le travail. */
export function valeurDemolition(cout: Pick<Cout, 'materiaux'>, options: { taux?: number; prix?: PrixPrimaires } = {}): { materiaux: Quantites; valeur: number } {
  const taux = options.taux ?? TAUX_DEMOLITION;
  if (!(taux >= 0 && taux <= 1)) throw new Error(`Taux de démolition illisible : ${taux}`);
  const valeur = selon(options.prix);
  const rendus = entrees(cout.materiaux).map(([id, q]): [IdRessource, number] => [id, q * taux]);
  return { materiaux: Object.fromEntries(rendus) as Quantites, valeur: rendus.reduce((s, [id, q]) => s + q * valeur(id), 0) };
}

export interface Deplie {
  /** Tout ce qu'il faut récolter, ou acheter aux caravanes. */
  primaires: Partial<Record<IdDeBase, number>>;
  /** Jours de travail des ateliers pour transformer ces récoltes, par métier. */
  travail: Partial<Record<IdMetier, number>>;
}

/**
 * Remonte les chaînes jusqu'aux ressources primaires (le blé, la laine… comptent comme récoltes, sans remonter au fourrage).
 * Un coproduit ne compte que pour sa part du travail commun : c'est une répartition du coût, pas une liste de courses.
 */
export function deplier(materiaux: Quantites): Deplie {
  const res: Deplie = { primaires: {}, travail: {} };
  const suivre = (id: IdRessource, q: number): void => {
    if (RESSOURCES[id].groupe === 'primaire' || RESSOURCES[id].groupe === 'importee') {
      const p = id as IdDeBase;
      res.primaires[p] = (res.primaires[p] ?? 0) + q;
      return;
    }
    const { recette: r, quantite, part } = SOURCES[id]!;
    const fois = (q * part) / quantite;
    res.travail[r.metier] = (res.travail[r.metier] ?? 0) + r.jours * fois;
    for (const [e, n] of entrees(r.materiaux)) suivre(e, n * fois);
  };
  for (const [id, q] of entrees(materiaux)) suivre(id, q);
  return res;
}
