import { type ExterieurTrace, ficheExterieur } from '../donnees/exterieur';
import type { Cible, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { decaler, polygoneRegulier, ruban } from '../rendu/formes';
import { contoursMonde, maisonDe, poseMonde, tailleMeuble } from './etat';
import { aire, boite, contient, cote, distance, distancePolygone, fois, milieu, plus, projeter, rectangle, versMonde } from './geometrie';
import { centreMaison } from './maisons';
import { type PlanMaison, contoursExterieurs, placerOuvertures, segmentsMur } from './plan';
import { rayonPied, rayonTotal, segmentsTrace } from './regles';

/** Trouver ce qu'on touche, et de quoi dessiner la sélection. */

export interface OptionsRecherche {
  /** Tolérance du doigt en mètres (par exemple 22 px / échelle). */
  tolerance: number;
  /** Tolérances particulières ; à défaut, `tolerance` pour les coins et les ouvertures, sa moitié pour le reste. */
  toleranceSommet?: number;
  toleranceMur?: number;
  toleranceObjet?: number;
  /** Ne chercher que ces genres. */
  genres?: readonly Cible['genre'][];
  /** Maisons au toit ouvert : pour toutes les autres, seul le genre « maison » répond. Absent : tous les toits sont ouverts. */
  toitsOuverts?: readonly string[];
  /** Ne chercher que dans cette maison. */
  maisonId?: string;
}

/** Tout ce qui se trouve sous un point du monde, du plus précis au plus large. */
export function quoiSous(etat: EtatJeu, point: Vec, options: OptionsRecherche): Cible[] {
  const tol = options.tolerance;
  const tSommet = options.toleranceSommet ?? tol;
  const tMur = options.toleranceMur ?? tol / 2;
  const tObjet = options.toleranceObjet ?? tol / 2;
  const trouvees: { cible: Cible; rang: number; ecart: number }[] = [];
  const ajouter = (rang: number, ecart: number, cible: Cible): void => {
    if (!options.genres || options.genres.includes(cible.genre)) trouvees.push({ cible, rang, ecart });
  };
  const ouvert = (id: string): boolean => !options.toitsOuverts || options.toitsOuverts.includes(id);
  let sousToit = false;

  for (const maison of etat.maisons) {
    const contours = contoursMonde(maison);
    const b = boite(contours.flat());
    const marge = Math.max(tol, tSommet, tMur, tObjet);
    if (point.x < b.x0 - marge || point.y < b.y0 - marge || point.x > b.x1 + marge || point.y > b.y1 + marge) continue;
    const dedans = contours.some((c) => contient(c, point));
    if (dedans && !ouvert(maison.id)) sousToit = true;
    if (options.maisonId && maison.id !== options.maisonId) continue;
    const maisonId = maison.id;
    const loin = Math.min(...contours.map((c) => distancePolygone(c, point)));
    if (loin <= tMur) ajouter(ouvert(maisonId) ? 9 : 6, loin, { genre: 'maison', maisonId });
    if (!ouvert(maisonId)) continue;
    contours.forEach((c, i) => {
      const pieceId = maison.pieces[i]!.id;
      c.forEach((p, index) => {
        const d = distance(p, point);
        if (d <= tSommet) ajouter(0, d, { genre: 'sommet', maisonId, pieceId, index });
        const m = projeter(point, p, c[(index + 1) % c.length]!).d;
        // À égale distance (mur commun), la pièce du côté du doigt passe devant.
        if (m <= tMur) ajouter(4, m + (contient(c, point) ? 0 : 1e-3), { genre: 'mur', maisonId, pieceId, cote: index });
      });
      if (contient(c, point)) ajouter(8, 0, { genre: 'piece', maisonId, pieceId });
    });
    for (const o of placerOuvertures(maison)) {
      const demi = o.largeur / 2;
      const { a, b: fin } = o.segment;
      const u = fois({ x: fin.x - a.x, y: fin.y - a.y }, 1 / distance(a, fin));
      const d = projeter(point, versMonde(maison, plus(o.centre, fois(u, -demi))), versMonde(maison, plus(o.centre, fois(u, demi)))).d;
      if (d <= Math.max(tMur, 0.15)) ajouter(1, d, { genre: 'ouverture', maisonId, ouvertureId: o.ouverture.id });
    }
  }

  etat.meubles.forEach((m, i) => {
    if (options.maisonId && m.maisonId !== options.maisonId) return;
    if (m.maisonId !== null ? !ouvert(m.maisonId) : sousToit) return;
    const p = poseMonde(etat, m);
    const { l, h } = tailleMeuble(m);
    const d = distancePolygone(rectangle(p.x, p.y, l, h, p.angle), point);
    // Dedans : le plus petit d'abord (la bougie avant la table, la table avant le tapis) ; à taille égale, le dernier posé.
    if (d <= tObjet) ajouter(d === 0 ? 2 : 5, d === 0 ? l * h - i * 1e-6 : d, { genre: 'meuble', meubleId: m.id });
  });
  if (!options.maisonId) {
    for (const e of etat.exterieurs) {
      const d = distance(e, point);
      // Un toit fermé cache la couronne d'un arbre, mais pas son tronc à côté de la maison.
      if (d <= Math.max(rayonPied(e), 0.3) + tObjet && !sousToit) ajouter(3, d, { genre: 'exterieur', exterieurId: e.id });
      else if (d <= rayonTotal(e)) ajouter(7, d, { genre: 'exterieur', exterieurId: e.id });
    }
    for (const t of etat.traces) {
      const demi = largeurTrace(t.type) / 2;
      const d = Math.min(...segmentsTrace(t).map(([a, b]) => projeter(point, a, b).d)) - demi;
      if (d <= tObjet && !sousToit) ajouter(d <= 0 ? 3 : 5, Math.max(0, d), { genre: 'trace', traceId: t.id });
    }
  }
  return trouvees.sort((a, b) => a.rang - b.rang || a.ecart - b.ecart).map((t) => t.cible);
}

const largeurTrace = (type: string): number => (ficheExterieur(type) as ExterieurTrace).largeur;

/** Contours extérieurs d'une maison dans le monde (un par bâtiment, plus un par cour). */
export const contourMaison = (maison: PlanMaison): Vec[][] => contoursExterieurs(segmentsMur(maison)).map((c) => c.map((p) => versMonde(maison, p)));

/** Contour à dessiner autour d'une cible (polygone, trait pour un mur, point pour un coin), dans le monde ; null si elle n'existe plus. */
export function contourCible(etat: EtatJeu, cible: Cible): { points: Vec[]; ferme: boolean } | null {
  const ferme = (points: Vec[]): { points: Vec[]; ferme: boolean } => ({ points, ferme: true });
  if (cible.genre === 'meuble') {
    const m = etat.meubles.find((x) => x.id === cible.meubleId);
    if (!m) return null;
    const p = poseMonde(etat, m);
    const t = tailleMeuble(m);
    return ferme(rectangle(p.x, p.y, t.l, t.h, p.angle));
  }
  if (cible.genre === 'exterieur') {
    const e = etat.exterieurs.find((x) => x.id === cible.exterieurId);
    return e ? ferme(polygoneRegulier(e.x, e.y, rayonTotal(e), 28)) : null;
  }
  if (cible.genre === 'trace') {
    const t = etat.traces.find((x) => x.id === cible.traceId);
    if (!t) return null;
    const l = largeurTrace(t.type) + 0.15;
    return ferme(t.ferme ? decaler(t.trace, l / 2) : ruban(t.trace, l));
  }
  const maison = maisonDe(etat, cible.maisonId);
  if (!maison) return null;
  if (cible.genre === 'maison') {
    const c = contourMaison(maison).sort((a, b) => Math.abs(aire(b)) - Math.abs(aire(a)))[0];
    return c ? ferme(c) : null;
  }
  if (cible.genre === 'ouverture') {
    const o = placerOuvertures(maison).find((x) => x.ouverture.id === cible.ouvertureId);
    if (!o) return null;
    const { a, b } = o.segment;
    const c = versMonde(maison, o.centre);
    return ferme(rectangle(c.x, c.y, o.largeur, 0.45, Math.atan2(b.y - a.y, b.x - a.x) + maison.angle));
  }
  const contour = contoursMonde(maison)[maison.pieces.findIndex((p) => p.id === cible.pieceId)];
  if (!contour) return null;
  if (cible.genre === 'piece') return ferme(contour);
  if (cible.genre === 'sommet') return contour[cible.index] ? { points: [contour[cible.index]!], ferme: false } : null;
  return contour[cible.cote] ? { points: [contour[cible.cote]!, contour[(cible.cote + 1) % contour.length]!], ferme: false } : null;
}

/** Centre d'une cible dans le monde : pivot de rotation, ou point où accrocher un menu. */
export function centreCible(etat: EtatJeu, cible: Cible): Vec | null {
  if (cible.genre === 'maison') {
    const m = maisonDe(etat, cible.maisonId);
    return m ? centreMaison(m) : null;
  }
  if (cible.genre === 'exterieur') {
    const e = etat.exterieurs.find((x) => x.id === cible.exterieurId);
    return e ? { x: e.x, y: e.y } : null;
  }
  const c = contourCible(etat, cible);
  if (!c) return null;
  const b = boite(c.points);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}

export type Poignee =
  | { genre: 'sommet'; point: Vec; cible: Extract<Cible, { genre: 'sommet' }> }
  | { genre: 'arete'; point: Vec; longueur: number; cible: Extract<Cible, { genre: 'mur' }> }
  | { genre: 'rotation'; point: Vec; pivot: Vec; cible: Cible };

/**
 * Poignées utiles d'une cible. Pièce (ou un de ses coins ou murs) : coins et milieux de murs, plus la rotation si elle est seule.
 * Maison, meuble, objet : rotation. `recul` : distance entre la poignée de rotation et le contour (m).
 */
export function poignees(etat: EtatJeu, cible: Cible, recul = 0.8): Poignee[] {
  const res: Poignee[] = [];
  if (cible.genre === 'ouverture' || cible.genre === 'trace') return res;
  const pieceId = 'pieceId' in cible ? cible.pieceId : null;
  if (pieceId && 'maisonId' in cible) {
    const { maisonId } = cible;
    const maison = maisonDe(etat, maisonId);
    const contour = maison && contoursMonde(maison)[maison.pieces.findIndex((p) => p.id === pieceId)];
    if (!contour) return res;
    contour.forEach((point, index) => res.push({ genre: 'sommet', point, cible: { genre: 'sommet', maisonId, pieceId, index } }));
    contour.forEach((_, i) => {
      const c = cote(contour, i);
      res.push({ genre: 'arete', point: milieu(c.a, c.b), longueur: c.l, cible: { genre: 'mur', maisonId, pieceId, cote: i } });
    });
    if (cible.genre !== 'piece' || maison.pieces.length > 1) return res;
  }
  const pivot = centreCible(etat, cible);
  const contour = contourCible(etat, cible);
  if (!pivot || !contour) return res;
  // Au-dessus de la chose à l'écran ; en dessous si le haut du terrain est trop près.
  const b = boite(contour.points);
  const y = b.y0 - recul < 0 ? b.y1 + recul : b.y0 - recul;
  res.push({ genre: 'rotation', point: { x: pivot.x, y }, pivot, cible });
  return res;
}

/** Longueurs et surface d'une pièce, à afficher pendant qu'on la dessine. */
export function mesuresPiece(etat: EtatJeu, maisonId: string, pieceId: string): { surface: number; cotes: { milieu: Vec; longueur: number }[] } | null {
  const piece = maisonDe(etat, maisonId);
  const contour = piece && contoursMonde(piece)[piece.pieces.findIndex((p) => p.id === pieceId)];
  if (!contour) return null;
  return { surface: Math.abs(aire(contour)), cotes: contour.map((_, i) => { const c = cote(contour, i); return { milieu: milieu(c.a, c.b), longueur: c.l }; }) };
}
