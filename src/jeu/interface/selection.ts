import type { Cible, CibleMur, EtatJeu } from '../contrat';
import type { Vec } from '../../rendu/contrat';
import { type PortailPlace, batiDe, batis, contourCible, estHalle, murExiste, portailsPlaces } from '../../modele';
import { estAccroche } from './outils/mural';
import type { Onglet } from './outils/types';

/** Ce qu'on touche : une chose, ou un coin ou un mur d'une maison ou d'un enclos. */
export type Touchee = Cible;
/** Ce que le joueur a choisi. Un coin ou un mur est une « partie » de la maison choisie, pas une sélection à part. */
export type Choisie = Exclude<Cible, CibleMur>;

export const estPartieDeMur = (c: Cible | CibleMur): c is CibleMur => c.genre === 'coin' || c.genre === 'pan';
/** Un coin ou un mur vaut sa maison. */
export const enChoisie = (c: Cible): Choisie => (estPartieDeMur(c) ? { genre: 'maison', maisonId: c.maisonId } : c);

/** La maison d'une pièce ; toute autre chose telle quelle. */
export const enMaison = (c: Choisie): Choisie => (c.genre === 'piece' ? { genre: 'maison', maisonId: c.maisonId } : c);

/** Pièces couvertes d'une maison ; 0 pour des murs libres. */
export const nombrePieces = (etat: EtatJeu, maisonId: string): number => {
  const m = batiDe(etat, maisonId);
  return m?.salles?.filter((x) => !x.cour).length ?? m?.pieces.length ?? 0;
};

/** Parmi elles, celles qui n'ont pas de murs de tous les côtés : halles, galeries, porches. */
export const nombreHalles = (etat: EtatJeu, maisonId: string | undefined): number => {
  const m = maisonId === undefined ? undefined : batiDe(etat, maisonId);
  return m?.salles?.filter((x) => !x.cour && estHalle(m, x.id)).length ?? 0;
};

/** Un portail et ses deux poteaux, par son identifiant. */
export function portailDe(etat: EtatJeu, id: string | null): PortailPlace | null {
  const t = id && etat.traces.find((x) => x.portails?.some((p) => p.id === id));
  return t ? (portailsPlaces(t).find((x) => x.portail.id === id) ?? null) : null;
}

export class Selection {
  cible: Choisie | null = null;
  partie: CibleMur | null = null;
  /** Portail choisi dans la clôture choisie. */
  portail: string | null = null;
  /** Où le joueur a touché ce qu'il a choisi. */
  ici: Vec | null = null;
  version = 0;

  choisir(c: Cible | CibleMur | null): void {
    this.cible = c && enChoisie(c);
    this.partie = c && estPartieDeMur(c) ? c : null;
    this.portail = null;
    this.ici = null;
    this.version++;
  }

  choisirPortail(p: { traceId: string; portailId: string }): void {
    this.choisir({ genre: 'trace', traceId: p.traceId });
    this.portail = p.portailId;
  }

  /** Après un changement d'état : retrouve un mur ou une pièce passés dans une autre maison, oublie ce qui n'existe plus. */
  revalider(etat: EtatJeu): void {
    const c = this.cible;
    if (!c) return;
    const { partie } = this;
    if (this.portail && !portailDe(etat, this.portail)) {
      this.portail = null;
      this.version++;
    }
    if (partie && !murExiste(etat, partie)) {
      const m = batis(etat).find((x) => (partie.genre === 'coin' ? x.coins?.some((y) => y.id === partie.coinId) : x.murs?.some((y) => y.id === partie.murId)));
      return this.choisir(m ? { ...partie, maisonId: m.id } : contourCible(etat, c) ? c : null);
    }
    if (contourCible(etat, c)) return;
    if (c.genre === 'piece') {
      const m = etat.maisons.find((x) => x.pieces.some((p) => p.id === c.pieceId));
      // La pièce s'est ouverte : il reste ses murs.
      return this.choisir(m ? { ...c, maisonId: m.id } : batiDe(etat, c.maisonId) ? enMaison(c) : null);
    }
    this.choisir(null);
  }
}

/** Onglet de Construire où cette chose se modifie. */
export function ongletDe(c: Cible | CibleMur): Onglet {
  if ('maisonId' in c) return 'batir';
  return c.genre === 'meuble' ? 'meubler' : 'jardin';
}

/** Maison ou enclos dont la cible fait partie, ou null. */
export function maisonDeCible(etat: EtatJeu, c: Cible | null): string | null {
  if (!c) return null;
  if ('maisonId' in c) return batiDe(etat, c.maisonId) ? c.maisonId : null;
  return c.genre === 'meuble' ? (etat.meubles.find((m) => m.id === c.meubleId)?.maisonId ?? null) : null;
}

/** Se tourne-t-elle à deux doigts ? Une pièce seulement si elle est seule dans sa maison, et rien de ce qui est accroché à un mur. */
export function seTourne(etat: EtatJeu, c: Choisie | null): boolean {
  if (!c) return false;
  if (c.genre === 'piece') return nombrePieces(etat, c.maisonId) === 1;
  return c.genre === 'maison' || ((c.genre === 'meuble' || c.genre === 'exterieur') && !estAccroche(etat, c));
}
