import { METIERS, type IdMetier } from '../donnees/metiers';
import {
  EN_ATTENTE, OUVRIERS_HABITUELS, RECETTES_EXTERIEUR, RECETTES_MEUBLES, RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_SOLS, RECETTES_TOITS,
  TAUX_DEMOLITION, TRANSFORMATIONS, type Quantites, type Recette, type RecetteExterieur, type Transformation,
} from '../donnees/recettes';
import { RESSOURCES, type FicheRessource, type IdPrimaire, type IdRessource } from '../donnees/ressources';
import { type PlanMaison, placerOuvertures, segmentsMur } from '../modele/plan';
import { aire } from '../rendu/formes';

/**
 * Calcul des coûts : coût = matériaux + jours de travail × salaire. Logique pure ; tous les nombres viennent des données.
 * Les valeurs rendues sont exactes : on arrondit seulement pour l'affichage.
 */

/** Prix du marché du moment pour des ressources primaires ; ce qui manque garde sa valeur de base. */
export type PrixPrimaires = Readonly<Partial<Record<IdPrimaire, number>>>;

export interface Cout {
  /** Quantité de chaque ressource à fournir. */
  materiaux: Quantites;
  coutMateriaux: number;
  /** Jours de travail sur place (le travail déjà contenu dans les matériaux n'y est pas). */
  jours: number;
  mainDoeuvre: number;
  total: number;
}

type Chaines = Readonly<Record<string, Transformation>>;
type Fiches = Readonly<Record<string, FicheRessource>>;
const entrees = (q: Quantites): [IdRessource, number][] => Object.entries(q) as [IdRessource, number][];

/** Fonction `id → coût d'une unité`, qui retient ses résultats. Les tests lui donnent d'autres données pour vérifier les boucles. */
export function evaluateur(prix: PrixPrimaires = {}, chaines: Chaines = TRANSFORMATIONS, fiches: Fiches = RESSOURCES): (id: string) => number {
  const connus = new Map<string, number>();
  const enCours = new Set<string>();
  const evaluer = (id: string): number => {
    const connu = connus.get(id);
    if (connu !== undefined) return connu;
    if (!Object.hasOwn(fiches, id)) throw new Error(`Ressource inconnue : ${id}`);
    const base = fiches[id]!.valeur;
    let cout: number;
    if (base !== undefined) {
      cout = prix[id as IdPrimaire] ?? base;
      if (!Number.isFinite(cout) || cout < 0) throw new Error(`Prix illisible pour ${id} : ${cout}`);
    } else {
      const r = chaines[id];
      if (!r) throw new Error(`Aucune recette pour ${id}`);
      if (enCours.has(id)) throw new Error(`Boucle dans les recettes : ${[...enCours, id].join(' → ')}`);
      enCours.add(id);
      cout = (entrees(r.materiaux).reduce((s, [e, q]) => s + q * evaluer(e), 0) + r.jours * METIERS[r.metier].salaire) / r.produit;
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

export const recetteMeuble = (id: string): Recette => chercher<Recette>(id, 'meuble', RECETTES_MEUBLES, EN_ATTENTE.meubles);
export const recetteExterieur = (id: string): RecetteExterieur => chercher<RecetteExterieur>(id, 'extérieur', RECETTES_EXTERIEUR, EN_ATTENTE.exterieur);

/** Coût d'un meuble, le même pour tous ses modèles. */
export const coutMeuble = (id: string, prix?: PrixPrimaires): Cout => coutRecette(recetteMeuble(id), 1, prix);

/** Coût d'un objet d'extérieur ; `longueurM` ne compte que pour un objet tracé (1 mètre par défaut). */
export function coutExterieur(id: string, longueurM = 1, prix?: PrixPrimaires): Cout {
  const r = recetteExterieur(id);
  if (!Number.isFinite(longueurM) || longueurM < 0) throw new Error(`Longueur illisible : ${longueurM}`);
  return coutRecette(r, r.par === 'metre' ? longueurM : 1, prix);
}

export interface PosteDevis extends Cout {
  poste: 'mur' | 'cloison' | 'sol' | 'toit' | 'porte' | 'fenetre';
  /** Matériau de mur, de sol ou de toit ; absent pour les portes et fenêtres. */
  materiau?: string;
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

export type PlanAChiffrer = Pick<PlanMaison, 'pieces' | 'ouvertures' | 'toit'>;

/**
 * Devis d'une maison sans ses meubles. Les longueurs suivent l'axe des murs ; une cloison entre deux pièces compte une fois,
 * et le mur se compte plein (portes et fenêtres s'ajoutent à la pièce).
 */
export function devisMaison(plan: PlanAChiffrer, options: { ouvriers?: number; prix?: PrixPrimaires } = {}): Devis {
  const ouvriers = options.ouvriers ?? OUVRIERS_HABITUELS;
  if (!Number.isInteger(ouvriers) || ouvriers < 1) throw new Error(`Il faut au moins un ouvrier (reçu : ${ouvriers})`);
  const segments = segmentsMur(plan);
  const mesures = new Map<string, { poste: PosteDevis['poste']; materiau?: string; quantite: number }>();
  const mesurer = (poste: PosteDevis['poste'], quantite: number, materiau?: string): void => {
    const cle = `${poste}/${materiau ?? ''}`;
    const m = mesures.get(cle) ?? { poste, ...(materiau !== undefined && { materiau }), quantite: 0 };
    m.quantite += quantite;
    mesures.set(cle, m);
  };

  for (const type of ['exterieur', 'cloison'] as const) {
    for (const s of segments) if (s.type === type) mesurer(type === 'exterieur' ? 'mur' : 'cloison', Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), s.mur);
  }
  let surface = 0;
  for (const p of plan.pieces) {
    const a = Math.abs(aire(p.contour));
    surface += a;
    mesurer('sol', a, p.sol);
  }
  if (surface > 0) mesurer('toit', surface, plan.toit);
  const placees = placerOuvertures({ id: '', x: 0, y: 0, angle: 0, graine: 0, ...plan }, segments);
  for (const type of ['porte', 'fenetre'] as const) {
    const n = placees.filter((o) => o.ouverture.type === type).length;
    if (n) mesurer(type, n);
  }

  const postes = [...mesures.values()].map((m): PosteDevis => {
    const unite = m.poste === 'mur' || m.poste === 'cloison' ? 'm' : m.poste === 'sol' || m.poste === 'toit' ? 'm²' : 'pièce';
    return { ...m, unite, ...coutRecette(recettePoste(m.poste, m.materiau ?? ''), m.quantite, options.prix) };
  });
  const somme = additionner(postes);
  // La marge évite qu'un reste de calcul (12,0000001) ajoute un jour.
  return { ...somme, postes, surface, ouvriers, joursChantier: Math.max(0, Math.ceil(somme.jours / ouvriers - 1e-6)) };
}

function recettePoste(poste: PosteDevis['poste'], materiau: string): Recette {
  switch (poste) {
    case 'mur': return chercher(materiau, 'mur', RECETTES_MURS).exterieur;
    case 'cloison': return chercher(materiau, 'mur', RECETTES_MURS).cloison;
    case 'sol': return chercher(materiau, 'sol', RECETTES_SOLS);
    case 'toit': return chercher(materiau, 'toit', RECETTES_TOITS);
    default: return RECETTES_OUVERTURES[poste];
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
  /** Tout ce qu'il faut récolter. */
  primaires: Partial<Record<IdPrimaire, number>>;
  /** Jours de travail des ateliers pour transformer ces récoltes, par métier. */
  travail: Partial<Record<IdMetier, number>>;
}

/** Remonte les chaînes jusqu'aux ressources primaires, pour n'importe quelle liste de matériaux. */
export function deplier(materiaux: Quantites): Deplie {
  const res: Deplie = { primaires: {}, travail: {} };
  const suivre = (id: IdRessource, q: number): void => {
    if (RESSOURCES[id].valeur !== undefined) {
      const p = id as IdPrimaire;
      res.primaires[p] = (res.primaires[p] ?? 0) + q;
      return;
    }
    const r = (TRANSFORMATIONS as Chaines)[id]!;
    const fois = q / r.produit;
    res.travail[r.metier] = (res.travail[r.metier] ?? 0) + r.jours * fois;
    for (const [e, n] of entrees(r.materiaux)) suivre(e, n * fois);
  };
  for (const [id, q] of entrees(materiaux)) suivre(id, q);
  return res;
}
