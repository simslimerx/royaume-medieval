import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import * as maisons from './maisons';
import * as plans from './plans';
import { batiDe, boiteMaison, numeros } from './etat';
import { batisAutour } from './index-spatial';
import { mursMonde, seCoupent } from './murs-monde';
import { changerMateriauMur, changerSolSalle, deplacerBati, dupliquerBati, tournerBati } from './retouches';
import * as ouvertures from './ouvertures';
import { type DemandeOuvertureMur, emmenerOuverture, oterOuverture, poserPresDe, poserSurMur, transformerOuverture } from './ouvertures-murs';
import { estPoint, fois, moins, plus, projeter, versMonde } from './geometrie';
import * as pieces from './pieces';
import { enPieces, nue } from './en-pieces';
import { type Ouverture, TOLERANCE, estEnMurs, segmentsMur } from './plan';
import { versMurs } from './pont';
import { INTROUVABLE, type ResultatDetaille, echec } from './resultat';

/**
 * Les commandes d'avant les murs, qui ne connaissent que des pièces convexes. Elles restent utilisables jusqu'à ce que l'outil Mur les
 * remplace : une maison faite de murs leur est montrée en pièces, et redevient faite de murs à la sortie. Une partie sans maison
 * faite de murs passe tout droit, rien n'y change.
 */

const REFUS = 'Cette maison se modifie mur par mur.';
/** Y a-t-il dans cette partie des murs que les pièces ne savent pas dire ? */
const melee = (etat: EtatJeu): boolean => !!etat.enceintes?.length || etat.maisons.some((m) => estEnMurs(m) && !enPieces(m));

const traduits = new WeakMap<EtatJeu, EtatJeu>();
/** Le même état, ses maisons simples montrées en pièces. */
function traduire(etat: EtatJeu): EtatJeu {
  let r = traduits.get(etat);
  if (!r) traduits.set(etat, (r = { ...etat, maisons: etat.maisons.map((m) => (estEnMurs(m) && enPieces(m) ? nue(m) : m)) }));
  return r;
}

function parPieces<A extends unknown[]>(commande: (etat: EtatJeu, ...args: A) => ResultatDetaille): (etat: EtatJeu, ...args: A) => ResultatDetaille {
  return (etat, ...args) => {
    const murees = etat.maisons.filter((m) => estEnMurs(m));
    if (!murees.length && !etat.enceintes?.length) return commande(etat, ...args);
    const vu = traduire(etat);
    const r = commande(vu, ...args);
    if (!r.ok) return r;
    if (r.etat === vu) return { ...r, etat };
    const sorties = new Set(r.etat.maisons);
    const vues = new Set(vu.maisons);
    if (murees.some((m) => vues.has(m) && !sorties.has(m))) return echec(REFUS);
    // Une pièce ne traverse pas un mur qu'elle ne voit pas.
    if (melee(etat)) {
      for (const m of r.etat.maisons) {
        if (vues.has(m)) continue;
        for (const x of batisAutour(etat, boiteMaison(m), 1)) {
          if (x.id === m.id) continue;
          const mur = mursMonde(x).find(([a, b]) => mursMonde(m).some(([c, d]) => seCoupent(a, b, c, d)));
          if (mur) return echec('Un mur passe à cet endroit.', [...mur]);
        }
      }
    }
    const originales = new Map(murees.map((m) => [nue(m), m]));
    // Une maison neuve suit les autres ; une maison encore en pièces y reste.
    const enAttente = new Set(etat.maisons.filter((m) => !estEnMurs(m)).map((m) => m.id));
    const n = numeros(r.etat);
    const suite = r.etat.maisons.map((m) => originales.get(m) ?? (!estEnMurs(m) && !enAttente.has(m.id) ? (versMurs(m, (genre) => n.id(genre === 'salle' ? 'piece' : genre)) ?? m) : m));
    return { ...r, etat: { ...r.etat, maisons: suite, compteur: n.compteur } };
  };
}

export const creerPiece = parPieces(pieces.creerPiece);
export const couperCoin = parPieces(pieces.couperCoin);
export const deplacerArete = parPieces(pieces.deplacerArete);
export const deplacerPiece = parPieces(pieces.deplacerPiece);
export const deplacerSommet = parPieces(pieces.deplacerSommet);
export const detacherPiece = parPieces(pieces.detacherPiece);
export const dupliquerPiece = parPieces(pieces.dupliquerPiece);
export const insererSommet = parPieces(pieces.insererSommet);
export const supprimerPiece = parPieces(pieces.supprimerPiece);
export const supprimerSommet = parPieces(pieces.supprimerSommet);
export const tournerPiece = parPieces(maisons.tournerPiece);
export const poserPlan = parPieces(plans.poserPlan);

// ── Celles qui savent aussi bouger des murs : une maison en L, une enceinte, ou n'importe quelle maison qui a de tels voisins.

const [deplacer, tourner, dupliquer, peindre] = [parPieces(maisons.deplacerMaison), parPieces(maisons.tournerMaison), parPieces(maisons.dupliquerMaison), parPieces(pieces.changerPiece)];
/** Déplace une maison ou une enceinte entière de `d` (monde), meubles compris. */
export const deplacerMaison: typeof maisons.deplacerMaison = (etat, maisonId, d, options) => (melee(etat) ? deplacerBati(etat, maisonId, d, options) : deplacer(etat, maisonId, d, options));
/** Tourne une maison ou une enceinte entière autour de son centre (ou de `pivot`), meubles compris. */
export const tournerMaison: typeof maisons.tournerMaison = (etat, maisonId, delta, options) => (melee(etat) ? tournerBati(etat, maisonId, delta, options) : tourner(etat, maisonId, delta, options));
/** Copie une maison ou une enceinte. */
export const dupliquerMaison: typeof maisons.dupliquerMaison = (etat, maisonId, decalage) => (melee(etat) ? dupliquerBati(etat, maisonId, decalage) : dupliquer(etat, maisonId, decalage));
/** Change le sol ou les murs d'une pièce. */
export const changerPiece: typeof pieces.changerPiece = (etat, maisonId, pieceId, choix) => {
  const m = batiDe(etat, maisonId);
  if (!m || !estEnMurs(m) || enPieces(m)) return peindre(etat, maisonId, pieceId, choix);
  const id = pieceId.split('~')[0]!;
  const salle = m.salles.find((s) => s.id === id && !s.cour);
  if (!salle) return echec(INTROUVABLE.piece);
  let r: ResultatDetaille = { ok: true, etat };
  if (choix.sol !== undefined) r = changerSolSalle(etat, maisonId, id, choix.sol);
  for (const mur of choix.mur === undefined ? [] : salle.murs) if (r.ok) r = changerMateriauMur(r.etat, maisonId, choix.mur!, mur);
  return r.ok ? { ok: true, etat: r.etat, cible: { genre: 'piece', maisonId, pieceId: id } } : r;
};
export const changerSol: typeof pieces.changerSol = (etat, maisonId, pieceId, sol) => changerPiece(etat, maisonId, pieceId, { sol });
export const changerMur: typeof pieces.changerMur = (etat, maisonId, pieceId, mur) => changerPiece(etat, maisonId, pieceId, { mur });

// ── Portes et fenêtres : dans une maison faite de murs, ce sont les murs qui les portent.

const parMurs = (etat: EtatJeu, maisonId: string): boolean => {
  const m = batiDe(etat, maisonId);
  return !!m && estEnMurs(m);
};
/** Une porte, une fenêtre ou un passage à poser : sur un mur (`murId`), ou sur le côté d'une pièce (`pieceId`, `cote`). */
export type DemandeOuverture = ouvertures.DemandeOuverture | DemandeOuvertureMur;

/** Pose une porte, une fenêtre ou un passage sur un mur, au plus près de l'endroit demandé (rétréci si la place manque un peu). */
export function poserOuverture(etat: EtatJeu, demande: DemandeOuverture): ResultatDetaille {
  if ('murId' in demande) return poserSurMur(etat, demande);
  if (!parMurs(etat, demande.maisonId)) return ouvertures.poserOuverture(etat, demande);
  const m = batiDe(etat, demande.maisonId)!;
  const piece = m.pieces.find((p) => p.id === demande.pieceId);
  const [a, b] = [piece?.contour[demande.cote], piece?.contour[(demande.cote + 1) % (piece?.contour.length ?? 1)]];
  if (!a || !b) return echec('Il n’y a pas de mur à cet endroit.');
  // Les murs de ce côté : une cloison qui s'y appuie, de l'autre bord, en fait plusieurs.
  const murs = segmentsMur(m).filter((s) => [s.a, s.b].every((p) => projeter(p, a, b).d <= TOLERANCE)).map((s) => s.murId!);
  if (!murs.length) return echec('Il n’y a pas de mur à cet endroit.');
  const { type, maisonId, ou, largeur, style } = demande;
  const point = typeof ou === 'number' ? (Number.isFinite(ou) ? versMonde(m, plus(a, fois(moins(b, a), Math.max(0, Math.min(1, ou))))) : { x: NaN, y: NaN }) : ou;
  return poserSurMur(etat, { type, maisonId, murId: murs[0]!, ou: point, largeur, style }, murs);
}
/** Pose une ouverture sur le mur le plus proche du point touché ; s'il n'y a pas la place, sur le mur voisin le plus proche qui l'a. */
export function poserOuvertureAuPoint(etat: EtatJeu, type: Ouverture['type'], point: Vec, rayon: number, largeur?: number, style?: string, libre?: boolean): ResultatDetaille {
  const vieux = etat.maisons.some((m) => !estEnMurs(m));
  const r = poserPresDe(etat, { type, largeur, style, libre }, point, rayon);
  if (r?.ok || !vieux) return r ?? echec(`Touche un mur pour y poser ${libre ? 'un passage' : type === 'porte' ? 'une porte' : 'une fenêtre'}.`, estPoint(point) ? [point] : undefined);
  const s = ouvertures.poserOuvertureAuPoint({ ...etat, maisons: etat.maisons.filter((m) => !estEnMurs(m)) }, type, point, rayon, largeur, style);
  if (!s.ok) return r ?? s;
  const neuves = new Map(s.etat.maisons.map((m) => [m.id, m]));
  return { ...s, etat: { ...s.etat, maisons: etat.maisons.map((m) => neuves.get(m.id) ?? m) } };
}
/** Fait glisser une ouverture vers un point du monde : le long de son mur, ou sur le mur le plus proche (même d'une autre maison). */
export const deplacerOuverture: typeof ouvertures.deplacerOuverture = (etat, maisonId, ouvertureId, point, rayon) =>
  (parMurs(etat, maisonId) ? emmenerOuverture : ouvertures.deplacerOuverture)(etat, maisonId, ouvertureId, point, rayon);
/** Change la largeur, le type (porte ou fenêtre), ou retire et remet le battant (`libre`, maisons faites de murs). */
export const changerOuverture = (etat: EtatJeu, maisonId: string, ouvertureId: string, choix: { largeur?: number; type?: Ouverture['type']; libre?: boolean }): ResultatDetaille =>
  (parMurs(etat, maisonId) || choix.libre !== undefined ? transformerOuverture : ouvertures.changerOuverture)(etat, maisonId, ouvertureId, choix);
/** Change le modèle d'une porte ou d'une fenêtre ; `null` revient au dessin par défaut. */
export const changerStyleOuverture: typeof ouvertures.changerStyleOuverture = (etat, cible, style) =>
  parMurs(etat, cible.maisonId) ? transformerOuverture(etat, cible.maisonId, cible.ouvertureId, { style }) : ouvertures.changerStyleOuverture(etat, cible, style);
export const supprimerOuverture: typeof ouvertures.supprimerOuverture = (etat, maisonId, ouvertureId) => (parMurs(etat, maisonId) ? oterOuverture : ouvertures.supprimerOuverture)(etat, maisonId, ouvertureId);
