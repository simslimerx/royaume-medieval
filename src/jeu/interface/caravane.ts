import type { PlanMaison, PlanTout } from '../../modele';
import { type PlanAChiffrer, devisMaison } from '../../economie';
import { LIT_CARAVANE, PIECES } from '../../simulation/donnees/caravane';
import type { EtatJeu } from '../contrat';
import type { NomIcone } from './icones';
import { type VueCaravane, caravane, demandeDeCaravane } from './lectures';

/** La maison en pièces que l'on apporte dans sa caravane : ce qu'il en reste, et ce qu'un tracé en prendrait. Sans DOM. */

export type NomPiece = keyof VueCaravane['reste'];
export interface Piece {
  id: NomPiece;
  /** Son nom dans les règles, pour la maison qui la prend ; absent : elle se pose seule (le lit). */
  cle?: keyof typeof PIECES;
  icone: NomIcone;
  /** « Murs ». */
  nom: string;
  unite: '' | ' m' | ' m²';
}
export const PIECES_CARAVANE: readonly Piece[] = [
  { id: 'murs', cle: 'mur', icone: 'mur', nom: 'Murs', unite: ' m' }, { id: 'plancher', cle: 'plancher', icone: 'sol', nom: 'Plancher', unite: ' m²' }, { id: 'toit', cle: 'toit', icone: 'toit', nom: 'Toit', unite: ' m²' },
  { id: 'portes', cle: 'porte', icone: 'porte', nom: 'Porte', unite: '' }, { id: 'fenetres', cle: 'fenetre', icone: 'fenetre', nom: 'Fenêtres', unite: '' }, { id: 'lits', icone: 'meubler', nom: 'Lit', unite: '' },
];
const nombre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const MINI = 1e-6;

/** Ce qu'elle porte encore ; null si ce pays n'en a pas, ou s'il n'y a plus rien dedans. */
export function resteCaravane(etat: EtatJeu): VueCaravane | null {
  const c = caravane(etat);
  return c && Object.values(c.reste).some((q) => q > MINI) ? c : null;
}
/** Porte-t-elle encore une maison entière ? */
export const maisonEnPieces = (etat: EtatJeu): boolean => { const c = resteCaravane(etat); return !!c && c.reste.murs >= 10 && c.reste.portes > 0; };

export interface Compteur {
  id: NomPiece;
  icone: NomIcone;
  /** « 9 sur 16 m ». */
  texte: string;
  /** Pour la voix : « Murs : 9 sur 16 m ». */
  dit: string;
  /** Ce qu'elle en a pour cette maison. */
  la: number;
  /** Il en faut plus qu'elle n'en porte : le surplus se paie en matériaux. */
  depasse: boolean;
}
const compteur = (p: Piece, pris: number, la: number): Compteur => {
  const texte = `${nombre(Math.round(pris * 10) / 10)} sur ${nombre(la)}${p.unite.replace(' ', '\u00a0')}`;
  return { id: p.id, icone: p.icone, texte, la, dit: `${p.nom} : ${texte}`, depasse: pris > la + 0.05 };
};
/** Ce que demande ce plan, face à ce que porte la caravane. `id` : une maison déjà tracée, dont les pièces sont déjà réservées. */
export function compterPieces(etat: EtatJeu, plan: PlanAChiffrer | PlanTout['maison'], id?: string): Compteur[] {
  const connue = etat.simulation?.caravane?.maisons.find((m) => m.id === id);
  // Un simple aperçu ne doit pas se réserver à lui-même ce qu'on compte ici.
  const c = caravane(connue ? etat : { ...etat, maisons: etat.maisons.filter((m) => m.id !== id) });
  if (!c) return [];
  const siens = connue?.pris ?? {};
  // Une maison que l'on agrandit : ce qui en tient déjà debout ne se demande plus à la caravane.
  const debout = id !== undefined && !!etat.simulation?.batis?.find((b) => b.id === id)?.debout;
  let postes: ReturnType<typeof devisMaison>['postes'];
  try {
    postes = devisMaison(plan as PlanAChiffrer).postes;
  } catch {
    return [];
  }
  return PIECES_CARAVANE.flatMap((p): Compteur[] => {
    if (!p.cle) return [];
    const la = c.reste[p.id] + (siens[p.cle] ?? 0);
    const { poste, materiaux } = PIECES[p.cle];
    const q = debout ? demandeDeCaravane(etat, plan as PlanMaison, p.cle) : postes.filter((x) => x.poste === poste && materiaux.includes(x.materiau)).reduce((n, x) => n + x.quantite, 0);
    return q > MINI && la > MINI ? [compteur(p, q, la)] : [];
  });
}
/** Des murs seulement, pendant qu'on trace. */
export function compterMurs(etat: EtatJeu, materiau: string, metres: number): Compteur[] {
  const la = caravane(etat)?.reste.murs ?? 0;
  return la > MINI && PIECES.mur.materiaux.includes(materiau) ? [compteur(PIECES_CARAVANE[0]!, metres, la)] : [];
}
/** « 16 m », « 2 ». */
export const direReste = (p: Piece, q: number): string => `${nombre(Math.floor(q * 10 + MINI) / 10)}${p.unite.replace(' ', '\u00a0')}`;
/** Ce poste de la maison vient-il tout entier de la caravane ? Il ne demande alors ni matériau ni métier. */
export const fourni = (pieces: readonly Compteur[], poste: string): boolean => pieces.some((c) => !c.depasse && PIECES_CARAVANE.some((p) => p.id === c.id && p.cle && PIECES[p.cle].poste === poste));
/** La pièce toute faite de la caravane qui remplace ce matériau ou ce modèle ; null s'il n'y en a plus. */
export function pieceToutePrete(etat: EtatJeu, genre: string, type: string): { piece: Piece; reste: number } | null {
  const piece = PIECES_CARAVANE.find((p) => (p.cle ? PIECES[p.cle].poste === genre && PIECES[p.cle].materiaux.includes(type) : genre === 'meuble' && type === LIT_CARAVANE));
  const reste = piece ? (caravane(etat)?.reste[piece.id] ?? 0) : 0;
  return piece && reste >= (piece.unite ? MINI_UTILE : 1) ? { piece, reste } : null;
}
/** Moins d'un mètre de mur ou de plancher : ce n'est plus la peine d'en parler. */
const MINI_UTILE = 1;
/** Ce lit sort-il tout monté de la caravane ? Une fois posé, elle ne l'a plus, mais il reste gratuit. */
export const litDuDepart = (etat: EtatJeu, meubleId: string): boolean => !!etat.simulation?.caravane?.lits.includes(meubleId);
