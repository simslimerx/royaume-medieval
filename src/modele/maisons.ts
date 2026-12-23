import { TOITS } from '../donnees/materiaux';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { tourner } from '../rendu/formes';
import { conclure } from './assemblage';
import { contoursMonde, maisonDe, numeros } from './etat';
import { centreDeGravite, estPoint, normaliserAngle } from './geometrie';
import { type OptionsGeste, STRICT, bornerDeplacement, cibleMaisonDe, ciblePiece, poserCopie, remplacerMaison } from './pieces';
import type { PlanMaison } from './plan';
import { verifierPieces } from './regles';
import { INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, limiter, refuser } from './resultat';

/** Commandes sur une maison entière. */

/** Centre d'une maison dans le monde : elle tourne autour de lui. */
export const centreMaison = (maison: PlanMaison): Vec => centreDeGravite(contoursMonde(maison));

/** Déplace une maison de `d` (monde), meubles compris. Si elle vient toucher une autre maison mur contre mur, elles n'en font plus qu'une. */
export function deplacerMaison(etat: EtatJeu, maisonId: string, d: Vec, options: OptionsGeste = {}): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  if (!estPoint(d)) return echec(POSITION_ILLISIBLE);
  const avec = (v: Vec): PlanMaison[] => remplacerMaison(etat, { ...maison, x: maison.x + v.x, y: maison.y + v.y });
  const r = bornerDeplacement(etat, avec, new Set(maison.pieces.map((p) => p.id)), d, options);
  if ('raison' in r) return refuser(r);
  return conclure(etat, { maisons: avec(r.d), meubles: etat.meubles, n: numeros(etat) }, new Set([maisonId]), { cible: cibleMaisonDe(maison.pieces[0]!.id), ...r.options });
}

/** Tourne une maison de `delta` radians autour de son centre (ou de `pivot`, dans le monde), meubles compris. */
export function tournerMaison(etat: EtatJeu, maisonId: string, delta: number, options: OptionsGeste & { pivot?: Vec } = {}): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  if (!Number.isFinite(delta) || (options.pivot && !estPoint(options.pivot))) return echec(POSITION_ILLISIBLE);
  const c = options.pivot ?? centreMaison(maison);
  const voulu = normaliserAngle(delta);
  const avec = (a: number): PlanMaison[] => {
    const o = tourner({ x: maison.x - c.x, y: maison.y - c.y }, a);
    return remplacerMaison(etat, { ...maison, x: c.x + o.x, y: c.y + o.y, angle: normaliserAngle(maison.angle + a) });
  };
  const ids = new Set(maison.pieces.map((p) => p.id));
  const faute = verifierPieces(etat, avec(voulu), ids);
  let a = voulu;
  if (faute) {
    if (options.bloquer === false) return refuser(faute);
    const strict = verifierPieces(etat, etat.maisons, ids, STRICT) ? undefined : STRICT;
    a = voulu * limiter((t) => !verifierPieces(etat, avec(voulu * t), ids, strict));
    if (Math.abs(a) < 1e-3) return refuser(faute);
  }
  return conclure(etat, { maisons: avec(a), meubles: etat.meubles, n: numeros(etat) }, new Set([maisonId]), {
    cible: cibleMaisonDe(maison.pieces[0]!.id),
    ...(faute && { avis: faute.raison, zone: faute.zone, bloque: true }),
  });
}

/** Tourne une pièce seule. Refusé si elle est accolée à d'autres : c'est alors toute la maison qu'il faut tourner. */
export function tournerPiece(etat: EtatJeu, maisonId: string, pieceId: string, delta: number, options: OptionsGeste = {}): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  const i = maison?.pieces.findIndex((p) => p.id === pieceId) ?? -1;
  if (!maison || i < 0) return echec(INTROUVABLE.piece);
  if (maison.pieces.length > 1) return echec('Cette pièce partage un mur avec une autre : tourne plutôt toute la maison.', contoursMonde(maison)[i]);
  const r = tournerMaison(etat, maisonId, delta, options);
  return r.ok ? { ...r, cible: ciblePiece(pieceId)((p) => r.etat.maisons.find((m) => m.pieces.some((q) => q.id === p))!.id) } : r;
}

/** Change le toit d'une maison (id de `donnees/materiaux.ts`). */
export function changerToit(etat: EtatJeu, maisonId: string, toit: string): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  if (!Object.hasOwn(TOITS, toit)) return echec('Ce toit n’existe pas.');
  return { ok: true, etat: maison.toit === toit ? etat : { ...etat, maisons: remplacerMaison(etat, { ...maison, toit }) }, cible: { genre: 'maison', maisonId } };
}

/** Supprime une maison et tout ce qu'elle contient. */
export function supprimerMaison(etat: EtatJeu, maisonId: string): ResultatDetaille {
  if (!maisonDe(etat, maisonId)) return echec(INTROUVABLE.maison);
  const meubles = etat.meubles.some((m) => m.maisonId === maisonId) ? etat.meubles.filter((m) => m.maisonId !== maisonId) : etat.meubles;
  return { ok: true, etat: { ...etat, maisons: etat.maisons.filter((m) => m.id !== maisonId), meubles } };
}

/** Duplique une maison avec ses meubles. Sans décalage : au premier endroit libre à côté. */
export function dupliquerMaison(etat: EtatJeu, maisonId: string, decalage?: Vec): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  return poserCopie(etat, maison, maison.pieces, etat.meubles.filter((m) => m.maisonId === maisonId), decalage, 'maison');
}
