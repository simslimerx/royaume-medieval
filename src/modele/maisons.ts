import { TOITS } from '../donnees/materiaux';
import type { Cible, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { tourner } from '../rendu/formes';
import { conclure } from './assemblage';
import { contoursMonde, maisonDe, numeros, oublierBattants } from './etat';
import { centreDeGravite, estPoint, normaliserAngle } from './geometrie';
import { type OptionsGeste, STRICT, bornerDeplacement, cibleMaisonDe, ciblePiece, poserCopie, remplacerMaison } from './pieces';
import type { PlanMaison } from './plan';
import { type Projet, verifierProjet } from './rangement';
import { IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, limiter, refuser, surPlace } from './resultat';

/** Commandes sur une maison entière. */

/** Centre d'une maison dans le monde : elle tourne autour de lui. */
export const centreMaison = (maison: PlanMaison): Vec => centreDeGravite(contoursMonde(maison));

/** Déplace une maison de `d` (monde), meubles compris. Si elle vient toucher une autre maison mur contre mur, elles n'en font plus qu'une. */
export function deplacerMaison(etat: EtatJeu, maisonId: string, d: Vec, options: OptionsGeste = {}): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  if (!estPoint(d)) return echec(POSITION_ILLISIBLE);
  const avec = (v: Vec): Projet => ({ maisons: remplacerMaison(etat, { ...maison, x: maison.x + v.x, y: maison.y + v.y }), meubles: etat.meubles });
  const r = bornerDeplacement(etat, avec, new Set(maison.pieces.map((p) => p.id)), d, options);
  if (r.refus) return refuser(r.refus);
  if (!r.d) return surPlace(etat, { genre: 'maison', maisonId }, r.faute);
  return conclure(etat, { ...avec(r.d), n: numeros(etat) }, new Set([maisonId]), { cible: cibleMaisonDe(maison.pieces[0]!.id), ...r.options });
}

/** Tourne une maison de `delta` radians autour de son centre (ou de `pivot`, dans le monde), meubles compris. */
export function tournerMaison(etat: EtatJeu, maisonId: string, delta: number, options: OptionsGeste & { pivot?: Vec } = {}): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  if (!Number.isFinite(delta) || (options.pivot && !estPoint(options.pivot))) return echec(POSITION_ILLISIBLE);
  const c = options.pivot ?? centreMaison(maison);
  const voulu = normaliserAngle(delta);
  const cible: Cible = { genre: 'maison', maisonId };
  if (Math.abs(voulu) < IMMOBILE) return surPlace(etat, cible);
  const avec = (a: number): Projet => {
    const o = tourner({ x: maison.x - c.x, y: maison.y - c.y }, a);
    return { maisons: remplacerMaison(etat, { ...maison, x: c.x + o.x, y: c.y + o.y, angle: normaliserAngle(maison.angle + a) }), meubles: etat.meubles };
  };
  const ids = new Set(maison.pieces.map((p) => p.id));
  const faute = verifierProjet(etat, avec(voulu), ids);
  let a = voulu;
  if (faute) {
    if (options.bloquer === false) return refuser(faute);
    const strict = verifierProjet(etat, etat, ids, STRICT) ? undefined : STRICT;
    a = voulu * limiter((t) => !verifierProjet(etat, avec(voulu * t), ids, strict));
    if (Math.abs(a) < 1e-3) return surPlace(etat, cible, faute);
  }
  return conclure(etat, { ...avec(a), n: numeros(etat) }, new Set([maisonId]), {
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
  const libre = etat.enceintes?.find((m) => m.id === maisonId);
  // Une maison rouverte retient le toit qu'elle aura.
  if (libre && Object.hasOwn(TOITS, toit)) return { ok: true, etat: libre.toit === toit ? etat : { ...etat, enceintes: etat.enceintes!.map((m) => (m === libre ? { ...m, toit } : m)) } };
  const maison = maisonDe(etat, maisonId);
  if (!maison && !libre) return echec(INTROUVABLE.maison);
  if (!maison || !Object.hasOwn(TOITS, toit)) return echec('Ce toit n’existe pas.');
  return { ok: true, etat: maison.toit === toit ? etat : { ...etat, maisons: remplacerMaison(etat, { ...maison, toit }) }, cible: { genre: 'maison', maisonId } };
}

/** Supprime une maison et tout ce qu'elle contient, ou une enceinte. */
export function supprimerMaison(etat: EtatJeu, maisonId: string): ResultatDetaille {
  if (etat.enceintes?.some((m) => m.id === maisonId)) {
    const { enceintes, ...reste } = etat;
    const autres = enceintes!.filter((m) => m.id !== maisonId);
    return { ok: true, etat: oublierBattants({ ...reste, ...(autres.length && { enceintes: autres }) }) };
  }
  if (!maisonDe(etat, maisonId)) return echec(INTROUVABLE.maison);
  const meubles = etat.meubles.some((m) => m.maisonId === maisonId) ? etat.meubles.filter((m) => m.maisonId !== maisonId) : etat.meubles;
  return { ok: true, etat: oublierBattants({ ...etat, maisons: etat.maisons.filter((m) => m.id !== maisonId), meubles }) };
}

/** Duplique une maison avec ses meubles. Sans décalage : au premier endroit libre à côté. */
export function dupliquerMaison(etat: EtatJeu, maisonId: string, decalage?: Vec): ResultatDetaille {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return echec(INTROUVABLE.maison);
  return poserCopie(etat, maison, maison.pieces, etat.meubles.filter((m) => m.maisonId === maisonId), decalage, 'maison');
}
