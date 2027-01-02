import { type Recette } from '../donnees/recettes';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { joursEnClair, nombre, quantiteEnClair, recetteEnClair } from '../economie';

/** Mise en mots pour le visiteur : accords des ressources et quantités faciles à lire. Les calculs, eux, restent exacts. */

/** Genre et nombre du nom d'une ressource. */
type Genre = 'm' | 'f' | 'mp' | 'fp';
const GENRES: Readonly<Partial<Record<IdRessource, Genre>>> = {
  bois: 'm', pierre: 'f', argile: 'f', sable: 'm', charbon: 'm', fer: 'm', cuivre: 'm', or: 'm', lingot_or: 'mp', argent: 'm', marbre: 'm', lapis_lazuli: 'm', emeraude: 'f', diamant: 'm',
  ble: 'm', riz: 'm', legumes: 'mp', fruits: 'mp', laine: 'f', lait: 'm', poisson: 'm', peaux: 'fp', fourrage: 'm', graines_plants: 'mp', paille: 'f', osier: 'm', plomb: 'm',
  etain: 'm', gres: 'm', calcaire: 'm', bronze: 'm', acier: 'm', mithril: 'm', runite: 'f', minerai_mithril: 'm', minerai_runite: 'm', ardoise: 'f', teinture: 'f', plumes: 'fp', sel: 'm', bois_precieux: 'm',
  planches: 'fp', briques: 'fp', tuiles: 'fp', verre: 'm', pierre_taillee: 'f', marbre_poli: 'm', clous: 'mp', chaux: 'f',
  farine: 'f', pain: 'm', fromage: 'm', biere: 'f', vin: 'm', vin_bouteille: 'm', viande: 'f', poisson_fume: 'm', legumes_serre: 'mp', miel: 'm',
  outils: 'mp', tissu: 'm', vetements: 'mp', habits_paysan: 'mp', habits_chauds: 'mp', habits_metier: 'mp', beaux_habits: 'mp', habits_noblesse: 'mp', habits_cour: 'mp', manteaux: 'mp', capuchons: 'mp', chapeaux: 'mp', chaperons: 'mp', cuir: 'm', tapis: 'm', meubles: 'mp', poterie: 'f', bouteilles: 'fp', bougies: 'fp', livres: 'mp', bijoux_anneau_cuivre: 'mp', bijoux_bracelet_cuivre: 'mp', bijoux_argent: 'mp', bijoux_bracelet_argent: 'mp', bijoux_anneau_or: 'mp', bijoux_collier_argent: 'mp', bijoux: 'mp', bijoux_bracelet_or: 'mp', bijoux_diademe_lapis: 'mp', bijoux_emeraude: 'mp', bijoux_collier_lapis: 'mp', bijoux_bracelet_emeraude: 'mp', bijoux_diamant: 'mp', bijoux_couronne: 'fp', monture_cercle_argent: 'mp', monture_anneau: 'fp', monture_chaine: 'fp', monture_cercle_or: 'mp', suif: 'm', cire: 'f', oeufs: 'mp', fil: 'm', lin: 'm', raisin: 'm', fourrures: 'fp',
  minerai_fer: 'm', minerai_cuivre: 'm', minerai_etain: 'm', minerai_plomb: 'm', minerai_argent: 'm', minerai_or: 'm', lapis_brut: 'm', emeraude_brute: 'f', diamant_brut: 'm', charbon_bois: 'm',
};
export const genreConnu = (id: IdRessource): boolean => id in GENRES;

export interface Accords {
  /** « il », « elles »… */
  sujet: string;
  /** « le », « la », « les » */
  objet: string;
  /** « l’utilise », « les utilise » */
  utilise: string;
  pluriel: boolean;
  /** Accorde un participe : « débloqué » donne « débloquées ». */
  accorder(participe: string): string;
}

/** Une ressource sans genre connu s'accorde avec le mot « ressource ». */
export function accordsDe(id: IdRessource): Accords {
  const g = GENRES[id] ?? 'f';
  const [feminin, pluriel] = [g[0] === 'f', g.length > 1];
  return {
    sujet: `${feminin ? 'elle' : 'il'}${pluriel ? 's' : ''}`, objet: pluriel ? 'les' : feminin ? 'la' : 'le', utilise: pluriel ? 'les utilise' : 'l’utilise', pluriel,
    accorder: (p) => `${p}${feminin ? 'e' : ''}${pluriel ? 's' : ''}`,
  };
}

const de = (nom: string): string => (/^[aeiouyéèêœ]/i.test(nom) ? `d’${nom}` : `de ${nom}`);
const PARTS: readonly (readonly [valeur: number, nom: string, signe: string])[] = [
  [0.25, 'un quart', '¼ de jour'], [1 / 3, 'un tiers', '⅓ de jour'], [0.5, 'une moitié', '½ jour'], [2 / 3, 'deux tiers', '⅔ de jour'], [0.75, 'trois quarts', '¾ de jour'], [1, '', '1 jour'],
];
const plusProche = (q: number): (typeof PARTS)[number] => PARTS.reduce((a, b) => (Math.abs(b[0] - q) < Math.abs(a[0] - q) ? b : a));
const environ = (exact: number, affiche: number): string => (Math.abs(exact - affiche) > 0.01 ? 'environ ' : '');

/** « 4 planches », « 2,5 bûches », « environ une moitié de diamant », « un peu de verre » */
export function quantiteLisible(id: IdRessource, q: number): string {
  if (q >= 1) {
    const arrondi = Number.isInteger(q * 2) ? q : Math.round(q);
    return `${environ(q, arrondi)}${quantiteEnClair(id, arrondi)}`;
  }
  if (q < 0.2) return `un peu ${de(RESSOURCES[id].nom.toLowerCase())}`;
  const [part, nom] = plusProche(q);
  return `${environ(q, part)}${part === 1 ? quantiteEnClair(id, 1) : `${nom} ${de(RESSOURCES[id].compte[0])}`}`;
}

/** « 5,5 jours », « environ 8 jours », « quelques heures » */
export function joursLisibles(jours: number): string {
  if (jours < 0.2) return 'quelques heures';
  if (jours < 1) {
    const [part, , signe] = plusProche(jours);
    return `${environ(jours, part)}${signe}`;
  }
  const arrondi = jours < 10 ? Math.round(jours * 2) / 2 : Math.round(jours);
  return `${environ(jours, arrondi)}${nombre(arrondi)} ${arrondi >= 2 ? 'jours' : 'jour'}`;
}

/** « environ 8 jours d’ébéniste » */
export function travailLisible(r: Recette): string {
  const metier = recetteEnClair({ ...r, materiaux: {} }).slice(joursEnClair(r.jours).length);
  return joursLisibles(r.jours) + metier;
}

export const recetteLisible = (r: Recette): string =>
  [...(Object.entries(r.materiaux) as [IdRessource, number][]).map(([id, q]) => quantiteLisible(id, q)), travailLisible(r)].join(', ');
