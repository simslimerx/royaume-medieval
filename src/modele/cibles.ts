import { type ExterieurTrace, ficheExterieur } from '../donnees/exterieur';
import type { Cible, CibleNature, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { decaler, polygoneRegulier, ruban } from '../rendu/formes';
import { batisAutour, boitePoint, elargir, meublesDehorsAutour, meublesDeMaison, objetsAutour, tracesAutour } from './index-spatial';
import { estDecouvert, lieuxDe, lieuxDecouverts, rayonCouronne, rayonSauvage, sauvageDe, sauvagesPres, zoneLieu } from './monde';
import { batiDe, boiteMaison, contoursMonde, maisonDe, poseMonde, tailleMeuble } from './etat';
import { aire, boite, contient, cote, distance, distancePolygone, fois, milieu, plus, projeter, rectangle, versMonde } from './geometrie';
import { enPieces } from './en-pieces';
import { mursLibres } from './murs-monde';
import { centreBati } from './retouches';
import { contourSalle } from './segments-graphe';
import { type PlanMaison, type PlanMurs, contoursExterieurs, estEnMurs, placerOuvertures, segmentsMur } from './plan';
import { empriseObjet, estGrand, rayonPied, rayonTotal, segmentsTrace } from './regles';

/** Trouver ce qu'on touche, et de quoi dessiner la sélection. */

export interface OptionsRecherche {
  /** Tolérance du doigt en mètres (par exemple 22 px / échelle). */
  tolerance: number;
  /**
   * Tolérances particulières ; à défaut, `tolerance` pour les coins, sa moitié pour le reste.
   * Celles des coins et des murs ne dépassent jamais `TOLERANCE_MUR_MAX`, même en vue très large.
   */
  toleranceSommet?: number;
  toleranceMur?: number;
  toleranceObjet?: number;
  /** Ne chercher que ces genres. */
  genres?: readonly Cible['genre'][];
  /** Maisons au toit ouvert : pour toutes les autres, seul le genre « maison » répond. Absent : tous les toits sont ouverts. */
  toitsOuverts?: readonly string[];
  /** Ne chercher que dans cette maison. */
  maisonId?: string;
  /**
   * La chose déjà sélectionnée, qui passe devant si elle est sous le doigt. Pour une pièce (ou une maison),
   * ce sont ses coins, ses murs et ses ouvertures qui passent devant ceux des voisines.
   */
  preferer?: Cible | null;
}

/** Portée maximale d'un coin ou d'un mur (m) : au-delà, on ne pourrait plus toucher le milieu d'une pièce. */
export const TOLERANCE_MUR_MAX = 0.4;

/** Marge du doigt autour d'un grand objet du dehors (m) : elle ne doit pas mordre sur l'herbe voisine. */
const MARGE_GRAND = 0.3;

/** Tout ce qui se trouve sous un point du monde, du plus précis au plus large. */
export function quoiSous(etat: EtatJeu, point: Vec, options: OptionsRecherche): Cible[] {
  const tol = options.tolerance;
  const tSommet = Math.min(TOLERANCE_MUR_MAX, options.toleranceSommet ?? tol);
  const tMur = Math.min(TOLERANCE_MUR_MAX, options.toleranceMur ?? tol / 2);
  const tObjet = options.toleranceObjet ?? tol / 2;
  const trouvees: { cible: Cible; rang: number; ecart: number }[] = [];
  const ajouter = (rang: number, ecart: number, cible: Cible): void => {
    if (!options.genres || options.genres.includes(cible.genre)) trouvees.push({ cible, rang, ecart });
  };
  const ouvert = (id: string): boolean => !options.toitsOuverts || options.toitsOuverts.includes(id);
  let sousToit = false;

  // Sur une grande carte, seul ce qui est autour du doigt est examiné.
  const ici = boitePoint(point);
  const marge = Math.max(tol, tSommet, tMur, tObjet);
  const proches = batisAutour(etat, ici, marge + 4);
  for (const maison of proches) {
    const contours = contoursMonde(maison);
    const b = boiteMaison(maison);
    if (point.x < b.x0 - marge || point.y < b.y0 - marge || point.x > b.x1 + marge || point.y > b.y1 + marge) continue;
    const dedans = contours.some((c) => contient(c, point));
    if (dedans && !ouvert(maison.id)) sousToit = true;
    if (options.maisonId && maison.id !== options.maisonId) continue;
    const maisonId = maison.id;
    // En tirant ses murs, on n'a plus de côté de pièce à saisir : voir `mursSous`.
    const enL = estEnMurs(maison) && !enPieces(maison);
    const loin = Math.min(...contours.map((c) => distancePolygone(c, point)), ...mursLibres(maison).map(([p, q]) => projeter(point, p, q).d));
    if (loin <= tMur) ajouter(ouvert(maisonId) ? 9 : 6, loin, { genre: 'maison', maisonId });
    if (!ouvert(maisonId)) continue;
    contours.forEach((c, i) => {
      const pieceId = maison.pieces[i]!.salle ?? maison.pieces[i]!.id;
      // À égale distance (coin ou mur commun), la pièce du côté du doigt passe devant.
      const cote = contient(c, point) ? 0 : 1e-3;
      if (!enL) c.forEach((p, index) => {
        const d = distance(p, point);
        if (d <= tSommet) ajouter(0, d + cote, { genre: 'sommet', maisonId, pieceId, index });
        const m = projeter(point, p, c[(index + 1) % c.length]!).d;
        if (m <= tMur) ajouter(4, m + cote, { genre: 'mur', maisonId, pieceId, cote: index });
      });
      // Juste sur la découpe d'une pièce en L, les deux morceaux répondent : une fois suffit.
      if (contient(c, point) && !trouvees.some(({ cible }) => cible.genre === 'piece' && cible.pieceId === pieceId)) ajouter(8, 0, { genre: 'piece', maisonId, pieceId });
    });
    for (const o of placerOuvertures(maison)) {
      const demi = o.largeur / 2;
      const { a, b: fin } = o.segment;
      const u = fois({ x: fin.x - a.x, y: fin.y - a.y }, 1 / distance(a, fin));
      const d = projeter(point, versMonde(maison, plus(o.centre, fois(u, -demi))), versMonde(maison, plus(o.centre, fois(u, demi)))).d;
      if (d <= Math.max(tMur, 0.15)) ajouter(1, d, { genre: 'ouverture', maisonId, ouvertureId: o.ouverture.id });
    }
  }

  // Un meuble peut dépasser un peu de sa maison : 4 m de marge suffisent largement. L'ordre de pose est gardé.
  const poses = etat.meubles.length <= 64 ? etat.meubles : [...proches.flatMap((m) => meublesDeMaison(etat, m.id)), ...meublesDehorsAutour(etat, elargir(ici, tObjet)).filter((m) => m.maisonId === null)];
  poses.forEach((m, i) => {
    if (options.maisonId && m.maisonId !== options.maisonId) return;
    if (m.maisonId !== null ? !ouvert(m.maisonId) : sousToit) return;
    const p = poseMonde(etat, m);
    const { l, h } = tailleMeuble(m);
    const d = distancePolygone(rectangle(p.x, p.y, l, h, p.angle), point);
    // Dedans : le plus petit d'abord (la bougie avant la table, la table avant le tapis) ; à taille égale, le dernier posé.
    if (d <= tObjet) ajouter(d === 0 ? -1 : 5, d === 0 ? l * h - i * 1e-6 : d, { genre: 'meuble', meubleId: m.id });
  });
  if (!options.maisonId) {
    for (const e of objetsAutour(etat, elargir(ici, tObjet))) {
      if (estGrand(e)) {
        const bord = distancePolygone(empriseObjet(e)!, point);
        if (bord > Math.min(tObjet, MARGE_GRAND)) continue;
        // Après les petites choses posées dessus ou dedans ; sous un toit fermé, après la maison.
        ajouter(sousToit ? 7 : 3.5, bord || distance(e, point) * 1e-3, { genre: 'exterieur', exterieurId: e.id });
        continue;
      }
      const d = distance(e, point);
      // Un toit fermé cache la couronne d'un arbre, mais pas son tronc à côté de la maison.
      if (d <= Math.max(rayonPied(e), 0.3) + tObjet && !sousToit) ajouter(3, d, { genre: 'exterieur', exterieurId: e.id });
      else if (d <= rayonTotal(e)) ajouter(7, d, { genre: 'exterieur', exterieurId: e.id });
    }
    for (const t of tracesAutour(etat, elargir(ici, tObjet))) {
      const demi = largeurTrace(t.type) / 2;
      const d = Math.min(...segmentsTrace(t).map(([a, b]) => projeter(point, a, b).d)) - demi;
      if (d <= tObjet && !sousToit) ajouter(d <= 0 ? 3 : 5, Math.max(0, d), { genre: 'trace', traceId: t.id });
    }
  }
  const { preferer } = options;
  // La chose sélectionnée devant tout ; une partie de la pièce sélectionnée, devant ses pareilles seulement.
  const faveur = (c: Cible): number => (preferer && preferer.genre !== 'piece' && preferer.genre !== 'maison' && memeCible(c, preferer) ? 0 : 1);
  const partie = (c: Cible): number => (preferer && estPartie(c, preferer) ? 0 : 1);
  return trouvees.sort((a, b) => faveur(a.cible) - faveur(b.cible) || a.rang - b.rang || partie(a.cible) - partie(b.cible) || a.ecart - b.ecart).map((t) => t.cible);
}

/** Sauvages et lieux découverts sous un point, du plus petit au plus large. Vide en Atelier. À interroger quand `quoiSous` ne trouve rien. */
export function natureSous(etat: EtatJeu, point: Vec, options: { tolerance: number }): CibleNature[] {
  if (!etat.carte || !estDecouvert(etat, point.x, point.y)) return [];
  const tol = Math.min(1, options.tolerance / 2);
  const res: { cible: CibleNature; rang: number }[] = [];
  for (const s of sauvagesPres(etat, boitePoint(point), 4)) {
    const d = distance(s, point);
    if (d <= Math.max(0.3, rayonSauvage(s)) + tol) res.push({ cible: { genre: 'sauvage', sauvageId: s.id }, rang: d });
    else if (d <= rayonCouronne(s)) res.push({ cible: { genre: 'sauvage', sauvageId: s.id }, rang: 100 + d });
  }
  for (const l of lieuxDecouverts(etat)) if (distance(l, point) <= l.rayon + tol) res.push({ cible: { genre: 'lieu', lieuId: l.id }, rang: 50 + l.rayon });
  return res.sort((a, b) => a.rang - b.rang).map((x) => x.cible);
}

/** Contour d'un sauvage ou d'un lieu, pour l'entourer ; null s'il n'existe plus. */
export function contourNature(etat: EtatJeu, cible: CibleNature): { points: Vec[]; ferme: boolean } | null {
  if (cible.genre === 'lieu') {
    const l = lieuxDe(etat).find((x) => x.id === cible.lieuId);
    return l ? { points: zoneLieu(l), ferme: true } : null;
  }
  const s = sauvageDe(etat, cible.sauvageId);
  return s ? { points: polygoneRegulier(s.x, s.y, rayonCouronne(s), 28), ferme: true } : null;
}

/** Deux cibles désignent-elles la même chose ? */
export function memeCible(a: Cible, b: Cible): boolean {
  const [x, y] = [a, b].map((c) => c as unknown as Record<string, unknown>) as [Record<string, unknown>, Record<string, unknown>];
  return Object.keys({ ...x, ...y }).every((k) => x[k] === y[k]);
}

/** `c` est-elle un morceau de la pièce ou de la maison de `tout` ? */
const estPartie = (c: Cible, tout: Cible): boolean =>
  'maisonId' in c && 'maisonId' in tout && c.maisonId === tout.maisonId && (tout.genre === 'maison' || ('pieceId' in tout && 'pieceId' in c && c.pieceId === tout.pieceId));

const largeurTrace = (type: string): number => (ficheExterieur(type) as ExterieurTrace).largeur;

/** Contour d'une pièce entière dans le monde, même en L. */
function contourPiece(maison: PlanMaison, pieceId: string): readonly Vec[] | undefined {
  const id = pieceId.split('~')[0];
  const salle = estEnMurs(maison) && !enPieces(maison) ? maison.salles.find((s) => s.id === id && !s.cour) : undefined;
  return salle ? contourSalle(maison as PlanMurs, salle).map((p) => versMonde(maison, p)) : contoursMonde(maison)[maison.pieces.findIndex((p) => p.id === pieceId)];
}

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
    if (e && estGrand(e)) return ferme(empriseObjet(e)!);
    return e ? ferme(polygoneRegulier(e.x, e.y, rayonTotal(e), 28)) : null;
  }
  if (cible.genre === 'trace') {
    const t = etat.traces.find((x) => x.id === cible.traceId);
    if (!t) return null;
    const l = largeurTrace(t.type) + 0.15;
    return ferme(t.ferme ? decaler(t.trace, l / 2) : ruban(t.trace, l));
  }
  const maison = batiDe(etat, cible.maisonId);
  if (!maison) return null;
  if (cible.genre === 'maison') {
    if (!maison.pieces.length) {
      // Des murs libres : le cadre qui les contient, dans leur repère.
      const b = boite(maison.coins ?? []);
      return ferme([{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }].map((p) => versMonde(maison, p)));
    }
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
  const contour = contourPiece(maison, cible.pieceId);
  if (!contour) return null;
  if (cible.genre === 'piece') return ferme([...contour]);
  if (cible.genre === 'sommet') return contour[cible.index] ? { points: [contour[cible.index]!], ferme: false } : null;
  return contour[cible.cote] ? { points: [contour[cible.cote]!, contour[(cible.cote + 1) % contour.length]!], ferme: false } : null;
}

/** Centre d'une cible dans le monde : pivot de rotation, ou point où accrocher un menu. */
export function centreCible(etat: EtatJeu, cible: Cible): Vec | null {
  if (cible.genre === 'maison') {
    const m = batiDe(etat, cible.maisonId);
    return m ? centreBati(m) : null;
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
    const contour = maison && contourPiece(maison, pieceId);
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
  const contour = piece && contourPiece(piece, pieceId);
  if (!contour) return null;
  return { surface: Math.abs(aire(contour)), cotes: contour.map((_, i) => { const c = cote(contour, i); return { milieu: milieu(c.a, c.b), longueur: c.l }; }) };
}
