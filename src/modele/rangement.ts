import type { EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boite } from '../rendu/formes';
import { meublesDehorsAutour, meublesDeMaison, registre } from './index-spatial';
import { maisonsPres } from './monde';
import { contoursMonde, poseMonde, tailleMeuble } from './etat';
import { contient, distance, rectangle } from './geometrie';
import type { Piece, PlanMaison } from './plan';
import { calerDansPiece, calerDehors, eloignes, enTravers, mordSur, tientDans, verifierPieces } from './regles';
import type { Faute } from './resultat';

/** Meubles et murs : quand un mur se pose ou bouge, les meubles qu'il traverserait sont rangés à la place la plus proche. */

/** Maisons et meubles pendant une commande de construction. */
export interface Projet {
  maisons: readonly PlanMaison[];
  meubles: readonly MeublePose[];
}

export interface Rangement {
  /** Nouvelle position (monde) des meubles à déplacer. */
  poses: Map<string, Vec>;
  /** Un meuble n'a aucune place raisonnable : le mur ne peut pas aller là. */
  faute: Faute | null;
}

/** Phrase de refus quand un meuble n'a nulle part où aller. */
export const MEUBLE_COINCE = 'Un meuble gêne à cet endroit, et il n’y a pas de place pour le ranger.';

/** Pièces dont les murs ont changé de place dans le monde depuis `avant`. */
function pieceNouvelles(avant: EtatJeu, maisons: readonly PlanMaison[]): Map<string, Vec[]> {
  const res = new Map<string, Vec[]>();
  const { ids, refs } = registre(avant.maisons);
  for (const m of maisons) {
    if (refs.has(m)) continue;
    const a = ids.get(m.id);
    const immobile = a && a.x === m.x && a.y === m.y && a.angle === m.angle;
    contoursMonde(m).forEach((c, i) => {
      const p = m.pieces[i]!;
      if (!immobile || !a.pieces.some((q) => q.id === p.id && q.contour === p.contour)) res.set(p.id, c);
    });
  }
  return res;
}

interface Situation {
  original: MeublePose;
  pose: Vec & { angle: number };
  /** Emprise au sol, dans le monde. */
  emprise: Vec[];
  /** Pièce qui le contenait. */
  origine: Piece | undefined;
}
const situations = new WeakMap<EtatJeu, Map<string, Situation>>();

/** Où se trouvait chaque meuble au début du geste (gardé en mémoire : un geste interroge le même état des dizaines de fois). */
function situationsDe(etat: EtatJeu): Map<string, Situation> {
  let res = situations.get(etat);
  if (!res) {
    res = new Map(etat.meubles.map((m) => {
      const pose = poseMonde(etat, m);
      const { l, h } = tailleMeuble(m);
      return [m.id, {
        original: m,
        pose,
        emprise: rectangle(pose.x, pose.y, l, h, pose.angle),
        origine: m.maisonId === null ? undefined : registre(etat.maisons).ids.get(m.maisonId)?.pieces.find((p) => contient(p.contour, m, 1e-6)),
      }];
    }));
    situations.set(etat, res);
  }
  return res;
}

/** `fauteSeule` : on veut seulement savoir si chacun a une place, pas laquelle (recherche d'une limite). */
export function rangerMeubles(avant: EtatJeu, projet: Projet, fauteSeule = false): Rangement {
  const poses = new Map<string, Vec>();
  const nouvelles = pieceNouvelles(avant, projet.maisons);
  if (!nouvelles.size || !projet.meubles.length) return { poses, faute: null };
  const murs = [...nouvelles.values()];
  const { refs } = registre(avant.maisons);
  const changees = projet.maisons.filter((m) => !refs.has(m));
  // Un meuble ne compte que s'il est dans une maison qui change, ou dehors près d'un mur qui bouge.
  const zone = boite(murs.flat());
  const contours = maisonsPres(projet.maisons, zone, 8).flatMap((m) => contoursMonde(m));
  const inchangees = new Set(changees.flatMap((m) => m.pieces));
  const connus = situationsDe(avant);
  const suspects = projet.meubles === avant.meubles
    ? [...changees.flatMap((m) => meublesDeMaison(avant, m.id)), ...meublesDehorsAutour(avant, zone).filter((m) => m.maisonId === null)]
    : projet.meubles;
  let faute: Faute | null = null;
  for (const m of suspects) {
    const s = connus.get(m.id);
    // Meubles d'une copie ou d'un plan qu'on pose : ils arrivent avec leurs murs, déjà bien placés.
    if (!s) continue;
    const { original, origine } = s;
    // Ses murs n'ont pas changé de forme : il les suit.
    if (origine && (inchangees.has(origine) || !nouvelles.has(origine.id))) continue;
    const immobile = m === original && !origine;
    if (immobile && murs.every((c) => eloignes(c, s.emprise))) continue;
    const { l, h } = tailleMeuble(m);
    const pose = immobile ? s.pose : poseMonde(projet, m);
    const emprise = immobile ? s.emprise : rectangle(pose.x, pose.y, l, h, pose.angle);
    if (!origine && !murs.some((c) => !eloignes(c, emprise) && mordSur(c, pose, pose.angle, l, h))) continue;
    const ici = contours.find((c) => contient(c, pose));
    // Un meuble d'intérieur que son mur a dépassé n'est en travers de rien, mais il ne doit pas finir au jardin.
    if (!enTravers(contours, pose, pose.angle, l, h) && (ici || !origine)) continue;
    // Un meuble d'intérieur reste dans la maison ; un meuble de jardin entre ou s'écarte, au plus près.
    const dedans = [origine && nouvelles.get(origine.id), ici].map((c) => (c ? calerDansPiece(c, pose, pose.angle, l, h) : null));
    const choix = [...dedans, origine || (fauteSeule && dedans.some(Boolean)) ? null : calerDehors(avant, contours, pose, pose.angle, l, h)].filter((c): c is Vec => c !== null);
    if (choix.length) {
      poses.set(m.id, choix.reduce((a, b) => (distance(b, pose) < distance(a, pose) - 1e-9 ? b : a)));
      continue;
    }
    // Déjà mal placé avant (vieille sauvegarde) : ce n'est pas la faute de ce geste.
    const bien = (origine ? tientDans(origine.contour, original, original.angle, l, h) : !enTravers(avant.maisons.flatMap((x) => contoursMonde(x)), s.pose, s.pose.angle, l, h));
    if (!bien) continue;
    faute ??= { raison: MEUBLE_COINCE, zone: emprise };
    if (fauteSeule) break;
  }
  return { poses, faute };
}

/** Toutes les limites d'une commande de construction : les murs d'abord, puis les meubles. */
export const verifierProjet = (etat: EtatJeu, projet: Projet, touchees: ReadonlySet<string>, tolerance?: number): Faute | null =>
  verifierPieces(etat, projet.maisons, touchees, tolerance) ?? rangerMeubles(etat, projet, true).faute;
