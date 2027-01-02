import { MEUBLES } from '../donnees/meubles';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import { niveauPret } from './etages-maisons';
import { maisonsPrises } from './familles-union';
import type { BatiMaison, Fait, IdEtape, MeubleRange } from './contrat';

/**
 * Ce qui est vraiment bâti. L'état du jeu contient tout ce que le joueur a VOULU (maisons tracées, meubles posés) ; la simulation retient
 * ce qui est FAIT. Sans simulation (Atelier) ou sans registre (partie d'avant les chantiers), tout est fait.
 */
const registres = new WeakMap<readonly Fait[], Map<string, Fait>>();
export function faitDe(etat: EtatJeu, id: string): Fait | undefined {
  const { faits } = etat.simulation ?? {};
  if (!faits) return undefined;
  let r = registres.get(faits);
  if (!r) registres.set(faits, (r = new Map(faits.map((f) => [f.id, f]))));
  return r.get(id);
}
/** Ce meuble, cet objet ou ce tracé existe-t-il pour de bon ? */
export const estFait = (etat: EtatJeu, id: string): boolean => !etat.simulation?.faits || faitDe(etat, id) !== undefined;

const lits = new WeakMap<readonly MeublePose[], { faits: unknown; prises: unknown; hors: string; lits: readonly MeublePose[] }>();
/** Les lits bâtis, dans l'ordre où on les a posés, sauf dans une maison que l'on loue à une famille. Gardés tant qu'aucun meuble n'est posé, retiré ni fini. */
export function litsBatis({ etat }: { etat: EtatJeu }): readonly MeublePose[] {
  const faits = etat.simulation?.faits;
  const prises = maisonsPrises(etat);
  // Un lit du grenier, pendant que l'on bâtit l'étage dessous, n'est plus un couchage.
  const loin = etat.meubles.some((f) => f.auNiveau) ? etat.meubles.filter((f) => { const h = f.auNiveau && f.maisonId !== null ? etat.maisons.find((x) => x.id === f.maisonId) : undefined; return !!h && !niveauPret(etat, h, f.auNiveau!); }).map((f) => f.id) : [];
  const hors = loin.join();
  let r = lits.get(etat.meubles);
  if (!r || r.faits !== faits || r.prises !== prises || r.hors !== hors) lits.set(etat.meubles, (r = { faits, prises, hors, lits: etat.meubles.filter((f) => MEUBLES[f.type]?.categorie === 'lit' && !loin.includes(f.id) && estFait(etat, f.id) && !(f.maisonId !== null && prises.has(f.maisonId))) }));
  return r.lits;
}
/** Un meuble posé, d'après son identifiant. */
export const meubleDe = (etat: Pick<EtatJeu, 'meubles'>, id: string | undefined): MeublePose | undefined => (id === undefined ? undefined : parIdentifiant(etat.meubles).get(id));

const batis = new WeakMap<readonly BatiMaison[], Map<string, BatiMaison>>();
export function batiMaisonDe(etat: EtatJeu, id: string): BatiMaison | undefined {
  const liste = etat.simulation?.batis;
  if (!liste) return undefined;
  let r = batis.get(liste);
  if (!r) batis.set(liste, (r = new Map(liste.map((b) => [b.id, b]))));
  return r.get(id);
}
const aUnPoste = (etat: EtatJeu, h: PlanMaison, etape: IdEtape): boolean => !etat.simulation?.batis || Object.keys(batiMaisonDe(etat, h.id)?.postes ?? {}).some((k) => k.startsWith(`${etape}/`));
/** Ses murs sont levés : ils arrêtent. Les murs libres n'ont pas encore de chantier : ils sont debout aussitôt tracés. */
export const estDebout = (etat: EtatJeu, h: PlanMaison): boolean => !h.pieces.length || aUnPoste(etat, h, 'murs') || (!!h.murs && h.murs.every((m) => m.genre === 'poteaux'));
/** Ses portes, ou ses fenêtres, sont posées : avant, il n'y a rien à ouvrir, à fermer ni à barrer. */
export const aSesOuvertures = (etat: EtatJeu, h: PlanMaison, type: 'porte' | 'fenetre'): boolean => aUnPoste(etat, h, type === 'porte' ? 'portes' : 'fenetres');
/** Elle a un toit : on y dort à l'abri. */
export const estCouverte = (etat: EtatJeu, h: PlanMaison): boolean => aUnPoste(etat, h, 'toit');
/** Ce qu'il faut retenir d'un meuble sorti de la réserve pour l'y remettre tel quel. */
export const sortiDe = ({ modele, graine, teinte, l, h, richesse }: Pick<MeubleRange, 'modele' | 'graine' | 'teinte' | 'l' | 'h' | 'richesse'>): NonNullable<Fait['sorti']> => ({ modele, graine, ...(teinte !== undefined && { teinte }), ...(l !== undefined && { l }), ...(h !== undefined && { h }), ...(richesse !== undefined && { richesse }) });
