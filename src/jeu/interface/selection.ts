import type { Cible, EtatJeu } from '../contrat';
import { contourCible, estRoute, maisonDe } from '../../modele';
import { estAccroche } from './outils/mural';
import type { Onglet } from './outils/types';

/** Ce que le joueur a choisi. Un coin ou un mur touché est une « partie » de la pièce choisie, pas une sélection à part. */
export type Choisie = Exclude<Cible, { genre: 'sommet' | 'mur' }>;
export type Partielle = Extract<Cible, { genre: 'sommet' | 'mur' }>;

export const enChoisie = (c: Cible): Choisie => (c.genre === 'sommet' || c.genre === 'mur' ? { genre: 'piece', maisonId: c.maisonId, pieceId: c.pieceId } : c);

/** La maison d'une pièce ; toute autre chose telle quelle. */
export const enMaison = (c: Choisie): Choisie => (c.genre === 'piece' ? { genre: 'maison', maisonId: c.maisonId } : c);

export class Selection {
  cible: Choisie | null = null;
  partie: Partielle | null = null;
  version = 0;

  choisir(c: Cible | null): void {
    this.cible = c && enChoisie(c);
    this.partie = c && (c.genre === 'sommet' || c.genre === 'mur') ? c : null;
    this.version++;
  }
  oublierPartie(): void {
    if (!this.partie) return;
    this.partie = null;
    this.version++;
  }

  /** Après un changement d'état : retrouve une pièce passée dans une autre maison, oublie ce qui n'existe plus. */
  revalider(etat: EtatJeu): void {
    const c = this.cible;
    if (!c) return;
    if (this.partie && !contourCible(etat, this.partie)) this.oublierPartie();
    if (contourCible(etat, c)) return;
    if (c.genre === 'piece') {
      const m = etat.maisons.find((x) => x.pieces.some((p) => p.id === c.pieceId));
      return this.choisir(m ? { ...c, maisonId: m.id } : null);
    }
    this.choisir(null);
  }
}

/** Onglet de Construire où cette chose se modifie. En Atelier, une route se modifie au Jardin : il n'y a pas d'onglet Routes. */
export function ongletDe(etat: EtatJeu, c: Cible): Onglet {
  if ('maisonId' in c) return 'batir';
  if (c.genre === 'meuble') return 'meubler';
  const t = c.genre === 'trace' && etat.carte && etat.traces.find((x) => x.id === c.traceId);
  return t && estRoute(t.type) ? 'routes' : 'jardin';
}

/** Maison dont la cible fait partie, ou null. */
export function maisonDeCible(etat: EtatJeu, c: Cible | null): string | null {
  if (!c) return null;
  if ('maisonId' in c) return maisonDe(etat, c.maisonId) ? c.maisonId : null;
  return c.genre === 'meuble' ? (etat.meubles.find((m) => m.id === c.meubleId)?.maisonId ?? null) : null;
}

/** Se tourne-t-elle à deux doigts ? Une pièce seulement si elle est seule dans sa maison, et rien de ce qui est accroché à un mur. */
export function seTourne(etat: EtatJeu, c: Choisie | null): boolean {
  if (!c) return false;
  if (c.genre === 'piece') return maisonDe(etat, c.maisonId)?.pieces.length === 1;
  return c.genre === 'maison' || ((c.genre === 'meuble' || c.genre === 'exterieur') && !estAccroche(etat, c));
}
