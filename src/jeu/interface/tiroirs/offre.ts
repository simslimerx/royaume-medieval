import type { Catalogue, EntreeCatalogue } from '../../../catalogue/index';
import type { EtatJeu } from '../../contrat';
import { HORS_ECHELLE } from '../../../simulation/mobilier';
import { estOffert, niveauDesChoses, niveauObjet, sure } from '../lectures';

/**
 * Ce que l'on propose au joueur, selon son niveau : la seule porte entre `estOffert` des règles et les tiroirs, la loupe et le catalogue
 * (le marchand, lui, trie dans les règles). Tant que les niveaux sont éteints, tout passe et rien ne change de place. Sans DOM.
 */
export interface Offre {
  /** Faut-il le montrer ? */
  visible: boolean;
  /** Peut-on en prendre un neuf ? Faux et visible : on l'a déjà, mais il est bien au-dessus de son niveau. */
  permis: boolean;
}
const TOUT: Offre = { visible: true, permis: true };
const lire = sure('estOffert', estOffert, TOUT);

/** Les niveaux comptent-ils dans cette partie ? Jamais en Atelier. */
export const auxNiveaux = (etat: EtatJeu): boolean => !!etat.simulation?.richesse;
/** Le nom sous lequel les règles connaissent cette fiche : `mur/marbre`, `dehors/fontaine`. */
export function cleOffre({ source, id }: Pick<EntreeCatalogue, 'source' | 'id'>): string {
  if (source !== 'exterieur' && source !== 'mobilier') return `${source}/${id}`;
  return `${['cloture', 'nature'].find((f) => niveauObjet(`${f}/${id}`) !== null) ?? 'dehors'}/${id}`;
}
export const offreCle = (etat: EtatJeu, cle: string): Offre => (auxNiveaux(etat) ? lire(etat, cle) : TOUT);
export const offre = (etat: EtatJeu, e: Pick<EntreeCatalogue, 'source' | 'id'>): Offre => {
  if (!auxNiveaux(etat)) return TOUT;
  // Absent de l'échelle, les règles le croiraient libre : on ne le montre qu'à qui l'a déjà.
  if (e.source === 'meuble' && HORS_ECHELLE.includes(e.id)) return { visible: etat.meubles.some((m) => m.type === e.id) || !!etat.simulation!.ranges?.some((r) => r.type === e.id), permis: false };
  return lire(etat, cleOffre(e));
};
/** Un plan tout fait ; ceux du joueur sont à lui, on ne les filtre pas. */
export const planOffert = (etat: EtatJeu, id: string): boolean => offreCle(etat, `structure/${id}`).visible;

/** Le niveau du joueur, et celui d'une fiche, sur la même échelle ; null si les niveaux sont éteints. Pour ouvrir une liste au bon endroit, jamais pour l'écrire. */
const lireNiveau = sure('niveauDesChoses', niveauDesChoses, null);
export const niveauDuJoueur = (etat: EtatJeu): number | null => (auxNiveaux(etat) ? lireNiveau(etat) : null);
export const niveauDeFiche = (e: Pick<EntreeCatalogue, 'source' | 'id'>): number => niveauObjet(cleOffre(e)) ?? 1;

/** Le catalogue sans ce que `garde` refuse ; une section d'où rien ne part reste la même, un groupe vide disparaît. */
export function tamiser(c: Catalogue, garde: (e: EntreeCatalogue) => boolean): Catalogue {
  return { ...c, sections: c.sections.map((s) => (s.groupes.every((g) => [...g.entrees, ...(g.rappels ?? [])].every(garde)) ? s
    : { ...s, groupes: s.groupes.map((g) => ({ ...g, entrees: g.entrees.filter(garde), ...(g.rappels && { rappels: g.rappels.filter(garde) }) })).filter((g) => g.entrees.length || g.rappels?.length) })) };
}
