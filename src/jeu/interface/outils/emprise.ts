import { MEUBLES } from '../../../donnees/meubles';
import { ficheMobilier } from '../../../donnees/mobilier';
import { type ResultatDetaille, contourCible, contoursMonde, quoiSous } from '../../../modele';
import { distancePolygone, penetration, rectangle } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import { boite } from '../../../rendu/formes';
import type { Cible, EtatJeu, ExterieurPose } from '../../contrat';

/** Ce que l'interface sait de la place des choses, en plus des règles du modèle. */

/** Posé à plat sur le sol (tapis, peau de bête) : les autres meubles vont dessus. Lu dans sa fiche : sa hauteur. */
export const aPlat = (type: string): boolean => (MEUBLES[type]?.hauteur ?? 1) < 0.05;

/** Meuble sous le doigt. Une table passe avant la peau de bête qui dépasse dessous, même si elle est plus grande. */
export function meubleSous(etat: EtatJeu, p: Vec, options: Parameters<typeof quoiSous>[2]): Extract<Cible, { genre: 'meuble' }> | null {
  const type = (c: Cible): string => (c.genre === 'meuble' && etat.meubles.find((m) => m.id === c.meubleId)?.type) || '';
  const liste = quoiSous(etat, p, { ...options, genres: ['meuble'] });
  const premier = liste[0];
  if (premier?.genre !== 'meuble') return null;
  const { preferer } = options;
  if (!aPlat(type(premier)) || (preferer?.genre === 'meuble' && preferer.meubleId === premier.meubleId)) return premier;
  const dessus = liste.find((c) => !aPlat(type(c)) && distancePolygone(contourCible(etat, c)?.points ?? [], p) === 0);
  return dessus?.genre === 'meuble' ? dessus : premier;
}

/** Le modèle ne connaît d'un objet du dehors qu'un rond à son pied : une serre de 6 m en dépasse. Au-delà de ce jeu (m), elle gêne. */
const JEU = 0.35;

const contourDe = (e: Pick<ExterieurPose, 'type' | 'x' | 'y' | 'angle' | 'echelle'>): Vec[] | null => {
  const f = ficheMobilier(e.type);
  if (f?.mode !== 'pose' || f.contreMur) return null;
  const k = e.echelle ?? 1;
  return rectangle(e.x, e.y, f.l * k, f.h * k, e.angle);
};

/** Ramène un point pour que l'objet entier tienne sur le terrain. */
export function dansLeTerrain(etat: EtatJeu, e: Pick<ExterieurPose, 'type' | 'x' | 'y' | 'angle' | 'echelle'>): Vec {
  const c = contourDe(e);
  if (!c) return { x: e.x, y: e.y };
  const b = boite(c);
  const { largeur, hauteur } = etat.terrain;
  const pousser = (bas: number, haut: number, max: number): number => (bas < 0 ? -bas : haut > max ? max - haut : 0);
  return { x: e.x + pousser(b.x0, b.x1, largeur), y: e.y + pousser(b.y0, b.y1, hauteur) };
}

function faute(etat: EtatJeu, e: ExterieurPose): { raison: string; zone: Vec[] } | null {
  const c = contourDe(e);
  if (!c) return null;
  const b = boite(c);
  if (Math.min(b.x0, b.y0, etat.terrain.largeur - b.x1, etat.terrain.hauteur - b.y1) < -JEU) return { raison: 'Cet objet sort du terrain.', zone: c };
  const heurte = etat.maisons.some((m) => contoursMonde(m).some((k) => penetration(k, c).profondeur > JEU));
  return heurte ? { raison: 'Il y a une maison à cet endroit.', zone: c } : null;
}

/** Refuse le résultat d'une commande si l'objet du dehors qu'elle touche déborde ou entre dans une maison. */
export function verifierEmprise(base: EtatJeu, r: ResultatDetaille): ResultatDetaille {
  const c = r.ok ? r.cible : undefined;
  if (!r.ok || c?.genre !== 'exterieur') return r;
  const e = r.etat.exterieurs.find((x) => x.id === c.exterieurId);
  const f = e && faute(r.etat, e);
  if (!f) return r;
  // Déjà en faute avant le geste (maison bâtie contre lui) : on doit pouvoir l'en sortir.
  const avant = base.exterieurs.find((x) => x.id === c.exterieurId);
  return avant && faute(base, avant) ? r : { ok: false, ...f };
}
