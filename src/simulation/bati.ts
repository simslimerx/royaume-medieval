import type { EtatJeu } from '../jeu/contrat';
import type { PlanMaison } from '../modele';
import type { BatiMaison, Fait, IdEtape } from './contrat';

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
/** Elle a un toit : on y dort à l'abri. */
export const estCouverte = (etat: EtatJeu, h: PlanMaison): boolean => aUnPoste(etat, h, 'toit');
