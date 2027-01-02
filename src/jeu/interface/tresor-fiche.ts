import { estBijou } from '../../donnees/recettes';
import type { IdRessource } from '../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../economie';
import { coutRessource } from '../../economie';
import { type Demande, type VueTresor, lireCoffre, lireOr, ouvrirCoffre, stocks } from '../../simulation';
import type { EtatJeu } from '../contrat';
import type { Fiche, InfoFiche, LigneFiche } from './fiches';

/** La carte d'un coffre, d'un sac de pièces ou d'un tas d'or (mise à jour des maisons) : combien d'or on y voit, ses bijoux, et « Ouvrir » ou « Fermer ». Sans DOM. */
const pieces = (n: number): string => `${nombre(n)} pièce${n > 1 ? 's' : ''}`;
type Proposer = (etat: EtatJeu, base: Omit<LigneFiche, 'sorte'>, d: Demande) => LigneFiche;

function ligneOuvrir(id: string, v: VueTresor): LigneFiche {
  return {
    id: 'ouvrir-coffre', nom: v.ouvert ? 'Fermer le coffre' : 'Ouvrir le coffre', bouton: v.ouvert ? 'Fermer' : 'Ouvrir',
    detail: v.abri ? 'Il reste comme tu le laisses. Ouvert ou fermé, le prêteur n’y touche pas.' : 'Il reste comme tu le laisses : ouvert, on voit ce qu’il garde.',
    sous: v.ouvert ? 'On ne verra plus dedans' : 'On verra ce qu’il garde', sorte: 'proposee', ordre: (e) => ouvrirCoffre(e, id, !v.ouvert), dit: () => (v.ouvert ? 'Il est fermé.' : 'Il est ouvert.'),
  };
}
const estJoyau = (r: string): boolean => estBijou(r) || ['lapis_lazuli', 'emeraude', 'diamant', 'lingot_or'].includes(r);
/** Les plus beaux bijoux gardés ailleurs que dans un coffre d'argent, tant qu'il reste une place : on les y porte un par un. */
function lignesBijoux(etat: EtatJeu, id: string, v: VueTresor, proposer: Proposer): LigneFiche[] {
  if (!v.abri || (v.prises ?? 0) >= (v.places ?? 0)) return [];
  const ici = stocks(etat).find((s) => s.objetId === id);
  if (!ici) return [];
  const vus = new Map<IdRessource, string>();
  for (const s of stocks(etat)) if (s.genre !== 'foyer' && !(s.objetId !== undefined && lireCoffre(etat, s.objetId)?.abri)) for (const [r, q] of Object.entries(s.contenu) as [IdRessource, number][]) if (estJoyau(r) && q >= 1 && !vus.has(r)) vus.set(r, s.id);
  return [...vus].sort(([a], [b]) => coutRessource(b) - coutRessource(a)).slice(0, 2).map(([ressource, de]) => proposer(etat, { id: `bijou/${ressource}`, nom: `Ranger ${quantiteEnClair(ressource, 1)}`, bouton: 'Ranger', detail: estBijou(ressource) ? 'Il ira chercher ce bijou, et le posera dans le coffre.' : 'Il ira chercher cette pierre, et la posera dans le coffre.', donne: ressource }, { genre: 'porter', ressource, de, vers: ici.id, quantite: 1 } as Demande));
}
/** `fiche` : ce que dit déjà la réserve, pour un coffre à vêtements. Rend `fiche` telle quelle si ce n'est rien de tout cela. */
export function avecTresor(etat: EtatJeu, id: string, nom: string, fiche: Fiche | null, proposer: Proposer): Fiche | null {
  const v = lireCoffre(etat, id);
  if (!v) return fiche;
  const ouvrir = v.ouvrable ? [ligneOuvrir(id, v)] : [];
  if (v.pieces === undefined || v.garde === undefined) return fiche && { ...fiche, lignes: [...ouvrir, ...fiche.lignes] };
  const sien = stocks(etat).find((s) => s.objetId === id);
  const siens = (Object.entries(sien?.contenu ?? {}) as [IdRessource, number][]).filter(([, q]) => q >= 1).sort((a, b) => coutRessource(b[0]) - coutRessource(a[0]));
  const infos: InfoFiche[] = [
    ...(v.abri ? [{ texte: 'À l’abri du prêteur', ton: 'bon' as const }] : [{ texte: 'Pas à l’abri du prêteur', ton: 'attente' as const }]),
    ...siens.slice(0, 5).map(([ressource, q]) => ({ ressource, texte: quantiteEnClair(ressource, Math.floor(q)) })),
    ...(siens.length > 5 ? [{ texte: siens.length === 6 ? 'Et une autre sorte' : `Et ${nombre(siens.length - 5)} autres sortes` }] : []),
    ...(v.places ? [{ texte: 'Bijoux, pierres et lingots', etat: `${nombre(v.prises ?? 0)} sur ${nombre(v.places)}` }] : []),
    ...(!v.abri && !v.pieces ? [{ texte: lireOr(etat).par.size > 1 ? 'Ton or va d’abord dans tes coffres.' : 'Tu n’as pas de pièces.' }] : []),
  ];
  return {
    titre: nom, avance: { texte: `${pieces(v.pieces)} sur ${nombre(v.garde)}`, part: v.pieces / v.garde }, infos,
    lignes: [...ouvrir, ...lignesBijoux(etat, id, v, proposer), ...(fiche?.lignes.filter((l) => l.id === 'aller') ?? [])],
  };
}
