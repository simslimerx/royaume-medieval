import type { ExterieurPose, Masque } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { ouverturesDuGraphe, segmentsDuGraphe } from './segments-graphe';

/** Coin de mur, dans le repère de la maison (m). */
export interface Coin {
  id: string;
  x: number;
  y: number;
  /** Posé exprès par le joueur : il reste même s'il est aligné avec ses voisins. */
  voulu?: true;
}

/** Absent : mur plein. Un muret ne ferme pas de salle. Une rangée de poteaux en ferme une, couverte, où l'on entre de partout (voir `halles.ts`). */
export type GenreMur = 'muret' | 'poteaux';

/** Mur droit entre deux coins. Deux murs ne se touchent qu'à un coin commun. */
export interface Mur {
  id: string;
  /** Identifiants de ses coins. */
  a: string;
  b: string;
  materiau: string;
  genre?: GenreMur;
}

/** Forme fermée par des murs. Son contour se retrouve en suivant `murs` à partir de `depart`. */
export interface Salle {
  id: string;
  /** Matériau de sol, ou `SANS_SOL` : une halle montre alors le terrain, ou le sol peint dehors. */
  sol: string;
  /** Fermée, mais à ciel ouvert : ni sol ni toit. */
  cour?: true;
  /** Coin où commence le contour : le dessin reste le même d'une fois à l'autre. */
  depart: string;
  /** Contour parcouru dans l'autre sens (vieilles maisons seulement). */
  envers?: true;
  /** Ses murs dans l'ordre, l'intérieur toujours à droite. Un mur qui avance dans la salle y est deux fois. Calculé. */
  murs: readonly string[];
}
export const SANS_SOL = '';

/** Salle d'une maison rouverte : elle attend, sol compris, que ses murs se referment. À dessiner à ciel ouvert et grisée. */
export interface SalleOuverte {
  id: string;
  sol: string;
  /** Dans le repère de la maison ; pas forcément convexe. */
  contour: readonly Vec[];
}

/**
 * Plan d'une maison : données et géométrie pures, aucun dessin.
 * Le contour d'une pièce passe par l'AXE de ses murs : deux pièces accolées ont donc
 * une arête (ou un morceau d'arête) en commun, qui devient leur cloison.
 */
export interface Piece {
  id: string;
  /** Polygone CONVEXE en mètres, dans le repère local de la maison. */
  contour: Vec[];
  /** Identifiant de matériau de sol. */
  sol: string;
  /** Identifiant de matériau de mur. */
  mur: string;
  /** Salle dont elle est un morceau, quand la salle n'est pas convexe. Absent : elle est la salle entière. */
  salle?: string;
}

export interface Ouverture {
  id: string;
  type: 'porte' | 'fenetre';
  pieceId: string;
  /** Index d'arête du contour (de contour[cote] à contour[cote + 1]). */
  cote: number;
  /** 0..1 le long de l'arête. */
  position: number;
  /** En mètres. */
  largeur: number;
  /** Id d'un style de `src/donnees/ouvertures.ts`, du même type que l'ouverture. Absent : dessin par défaut. */
  style?: string;
  /** Passage sans battant (type « porte ») : toujours ouvert, il laisse passer les gens et la lumière. */
  libre?: true;
  /** Mur qui la porte, dans une maison faite de murs ; `pieceId`, `cote` et `position` sont alors calculés. */
  murId?: string;
  /** 0..1 le long de ce mur, de son coin `a` à son coin `b`. */
  surMur?: number;
}

/**
 * Un sol peint dans une maison, par-dessus celui des pièces : toutes les cases d'un même matériau, dans le repère de la maison.
 * La case (i, j) de `cases` va de ((x + i) ; (y + j)) × COTE_DALLE à une case plus loin ; `x` et `y` peuvent être négatifs.
 */
export interface SolPeint {
  sol: string;
  x: number;
  y: number;
  cases: Masque;
}

/** Un niveau de maison : 1 et 2 les étages, `GRENIER` sous le toit, −1 et −2 les sous-sols. 0, le bas, n'est jamais écrit : c'est la maison elle-même. */
export type Niveau = -2 | -1 | 1 | 2 | 3;
/**
 * Les murs d'un étage, d'un grenier ou d'un sous-sol, dans le repère de SA maison. Mêmes champs qu'une maison faite de murs : pour le lire,
 * le peindre ou le changer comme un rez-de-chaussée, passer par `etages-maison.ts` (`planDuNiveau`, `vueDuNiveau`, `rendreNiveau`).
 */
export interface EtageMaison {
  readonly n: Niveau;
  readonly coins: readonly Coin[];
  readonly murs: readonly Mur[];
  readonly salles: readonly Salle[];
  readonly pieces: Piece[];
  readonly ouvertures: Ouverture[];
  readonly souvenirs?: readonly SalleOuverte[];
  /** Sols peints. Hors des pièces et au-dessus de poteaux : le plancher d'un balcon. */
  readonly dalles?: readonly SolPeint[];
  /** Ce qui est posé sur son balcon (banc, pot de fleurs, linge), dans le repère de la maison ; `vueDuNiveau` le montre dans `exterieurs`. Absent : rien. */
  readonly dehors?: readonly ExterieurPose[];
  /** La balustrade de son balcon. Absente : bois simple, tout autour. */
  readonly balustrade?: Balustrade;
  /** Commencé par un escalier, aucune pièce encore fermée : rien n'y compte. Sous un grenier déjà
   *  là, il le reste tant qu'il ne le porte pas tout entier. Absent : un niveau ordinaire. */
  readonly commence?: Commence;
}
export const COMMENCES = ['etage', 'grenier', 'soussol'] as const;
export type Commence = (typeof COMMENCES)[number];
export const MODELES_BALUSTRADE = ['sculpte', 'pierre', 'fer'] as const;
export type ModeleBalustrade = (typeof MODELES_BALUSTRADE)[number];
export interface Balustrade {
  /** Absent : bois simple. */
  readonly modele?: ModeleBalustrade;
  /** Le milieu de chaque pan ôté, dans le repère de la maison. */
  readonly otes?: readonly Vec[];
}
export const FORMES_LIAISON = ['echelle', 'droit', 'tournant', 'rond'] as const;
/** Une échelle ou un escalier, dans le repère de la maison. Une échelle traverse tous les niveaux de `de` à `vers` au même endroit. */
export interface Liaison {
  readonly id: string;
  readonly forme: (typeof FORMES_LIAISON)[number];
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  /** Du niveau le plus bas au plus haut ; 0 : le bas. */
  readonly de: number;
  readonly vers: number;
  /** Richesse, de 1 à 9. */
  readonly richesse: number;
  /** Deux personnes s'y croisent sans attendre (escaliers seulement). */
  readonly double?: true;
  /** Contre le mur du dehors, jusqu'à un balcon ou une porte de l'étage ; ou la trappe du dehors d'un sous-sol. */
  readonly dehors?: true;
  /** Bâti quand il menait plus haut, avant qu'un étage ne se glisse dessous : c'est à ce niveau-là qu'il est payé. */
  readonly bati?: number;
  /** Ses richesses d'avant : tant que la neuve n'est pas bâtie, on passe encore par l'ancienne. */
  readonly anciens?: readonly number[];
}
/** Une lucarne posée par le joueur, dans le repère de la maison. S'il n'en met aucune, le jeu en dessine. */
export interface Lucarne {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly modele: number;
}

/** Quand on barre (verrouille) ses portes : dès qu'on sort (et la nuit), la nuit seulement, ou jamais. */
export type Habitude = 'sortie' | 'nuit' | 'jamais';
/** Quand on ferme ses volets : quand on dort, dès la nuit, ou jamais. */
export type HabitudeVolets = 'dormir' | 'nuit' | 'ouverts';

export interface PlanMaison {
  id: string;
  x: number;
  y: number;
  angle: number;
  pieces: Piece[];
  ouvertures: Ouverture[];
  /** Identifiant de matériau de toit. */
  toit: string;
  graine: number;
  /** Quand ses habitants barrent les portes du dehors. Absent : dès qu'on sort. */
  habitude?: Habitude;
  /** Quand ils ferment les volets. Absent : quand on dort. */
  habitudeVolets?: HabitudeVolets;
  /** Identifiant de son propriétaire. Absent : le joueur. */
  proprietaire?: string;
  /** Maison faite de murs : `coins` et `murs` font foi ; `salles`, `pieces` et `ouvertures` en sont déduits par `accorder`. */
  coins?: readonly Coin[];
  murs?: readonly Mur[];
  salles?: readonly Salle[];
  /** Salles dont un mur a été retiré, tant qu'elles ne sont pas refermées. */
  souvenirs?: readonly SalleOuverte[];
  /** Sols peints dedans, un par matériau. Une case n'a jamais qu'un seul sol. À lire par `solsDedans`. Absent : aucun. */
  dalles?: readonly SolPeint[];
  /** Étages, grenier et sous-sols, un par niveau, du plus bas au plus haut. Absent : rien que le bas. */
  etages?: readonly EtageMaison[];
  /** Échelles et escaliers. Absent : aucun. */
  liaisons?: readonly Liaison[];
  /** Lucarnes posées par le joueur. Absent : aucune. */
  lucarnes?: readonly Lucarne[];
}
/** Une maison faite de murs. */
export type PlanMurs = PlanMaison & Required<Pick<PlanMaison, 'coins' | 'murs' | 'salles'>>;
export const estEnMurs = (plan: Partial<PlanMaison>): plan is PlanMurs => !!plan.murs && !!plan.coins && !!plan.salles;

export interface SegmentMur {
  /** Extrémités, sur l'axe du mur. La pièce `piece` est toujours à droite quand on va de a vers b (repère écran). */
  a: Vec;
  b: Vec;
  /** `libre` : il ne borde aucune salle couverte (enclos, mur seul). */
  type: 'exterieur' | 'cloison' | 'libre';
  /** Salle (sa première pièce porte le même identifiant) ; vide pour un mur libre. */
  piece: string;
  cote: number;
  /** Pièce de l'autre côté d'une cloison (une halle : voir `facade`) ; la même que `piece` pour un mur qui avance dans une salle sans la couper. */
  autre?: string;
  /** Vecteur unitaire qui sort de `piece`. */
  normale: Vec;
  /** Identifiant de matériau de mur. */
  mur: string;
  /** Dans une maison faite de murs. */
  murId?: string;
  genre?: GenreMur;
}

/** Écart accepté entre deux murs « communs », en mètres. */
export const TOLERANCE = 0.05;

const aireSignee = (p: readonly Vec[]): number =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length]!;
    return s + (a.x * b.y - b.x * a.y) / 2;
  }, 0);

/** Arête d'une pièce, toujours parcourue avec l'intérieur à droite. */
export function arete(piece: Piece, cote: number): { a: Vec; b: Vec; u: Vec; normale: Vec; longueur: number } {
  const n = piece.contour.length;
  let a = piece.contour[cote % n]!;
  let b = piece.contour[(cote + 1) % n]!;
  if (aireSignee(piece.contour) < 0) [a, b] = [b, a];
  const longueur = Math.hypot(b.x - a.x, b.y - a.y);
  const u = longueur > 0 ? { x: (b.x - a.x) / longueur, y: (b.y - a.y) / longueur } : { x: 1, y: 0 };
  return { a, b, u, normale: { x: u.y, y: -u.x }, longueur };
}

/** Vrai si le polygone est convexe et d'aire non nulle. */
export function estConvexe(contour: readonly Vec[]): boolean {
  const s = Math.sign(aireSignee(contour));
  if (contour.length < 3 || !s) return false;
  return contour.every((p, i) => {
    const q = contour[(i + 1) % contour.length]!;
    const r = contour[(i + 2) % contour.length]!;
    return ((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x)) * s >= -1e-9;
  });
}

/** Découpe toutes les arêtes en murs extérieurs et cloisons. Une cloison n'apparaît qu'une fois. */
export function segmentsMur(plan: Pick<PlanMaison, 'pieces' | 'coins' | 'murs' | 'salles'>, tolerance = TOLERANCE): SegmentMur[] {
  if (estEnMurs(plan)) return segmentsDuGraphe(plan);
  const res: SegmentMur[] = [];
  plan.pieces.forEach((piece, i) => {
    piece.contour.forEach((_, cote) => {
      const { a, u, normale, longueur } = arete(piece, cote);
      if (longueur <= tolerance) return;
      const communs: { t0: number; t1: number; j: number }[] = [];
      plan.pieces.forEach((voisine, j) => {
        if (j === i) return;
        voisine.contour.forEach((_p, k) => {
          const e = arete(voisine, k);
          if (e.longueur <= tolerance) return;
          // Même droite, parcourue en sens inverse : les deux pièces sont dos à dos.
          const ecart = (p: Vec): number => Math.abs((p.x - a.x) * normale.x + (p.y - a.y) * normale.y);
          if (e.u.x * u.x + e.u.y * u.y > -0.9 || ecart(e.a) > tolerance || ecart(e.b) > tolerance) return;
          const t = (p: Vec): number => (p.x - a.x) * u.x + (p.y - a.y) * u.y;
          let t0 = Math.max(0, t(e.b));
          let t1 = Math.min(longueur, t(e.a));
          if (t0 < tolerance) t0 = 0;
          if (longueur - t1 < tolerance) t1 = longueur;
          if (t1 - t0 > tolerance) communs.push({ t0, t1, j });
        });
      });
      communs.sort((x, y) => x.t0 - y.t0);
      const point = (t: number): Vec => ({ x: a.x + u.x * t, y: a.y + u.y * t });
      const base = { piece: piece.id, cote, normale, mur: piece.mur };
      let t = 0;
      for (const c of communs) {
        const debut = Math.max(t, c.t0);
        if (c.t0 - t > tolerance) res.push({ ...base, a: point(t), b: point(c.t0), type: 'exterieur' });
        if (i < c.j && c.t1 - debut > tolerance) res.push({ ...base, a: point(debut), b: point(c.t1), type: 'cloison', autre: plan.pieces[c.j]!.id });
        t = Math.max(t, c.t1);
      }
      if (longueur - t > tolerance) res.push({ ...base, a: point(t), b: point(longueur), type: 'exterieur' });
    });
  });
  return res;
}

const proches = (p: Vec, q: Vec, d: number): boolean => Math.hypot(p.x - q.x, p.y - q.y) <= d;

export interface Noeud {
  p: Vec;
  /** Murs qui touchent ce point ; `vers` est la direction qui s'éloigne du nœud. */
  murs: { segment: SegmentMur; vers: Vec }[];
}

/** Angles et jonctions des murs : c'est là que se dressent les poteaux. */
export function noeudsMur(segments: readonly SegmentMur[], tolerance = TOLERANCE * 1.5): Noeud[] {
  const res: Noeud[] = [];
  for (const segment of segments) {
    const l = Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y);
    const u = { x: (segment.b.x - segment.a.x) / l, y: (segment.b.y - segment.a.y) / l };
    for (const [p, s] of [[segment.a, 1], [segment.b, -1]] as const) {
      let n = res.find((q) => proches(q.p, p, tolerance));
      if (!n) res.push((n = { p, murs: [] }));
      n.murs.push({ segment, vers: { x: u.x * s, y: u.y * s } });
    }
  }
  return res;
}

/** Contours fermés formés par les murs extérieurs (un par bâtiment, plus un par cour intérieure). */
export function contoursExterieurs(segments: readonly SegmentMur[], tolerance = TOLERANCE * 1.5): Vec[][] {
  const reste = segments.filter((s) => s.type === 'exterieur');
  const res: Vec[][] = [];
  while (reste.length) {
    const premier = reste.shift()!;
    const boucle = [premier.a];
    let bout = premier.b;
    while (!proches(bout, premier.a, tolerance)) {
      const k = reste.findIndex((s) => proches(s.a, bout, tolerance));
      if (k < 0) break;
      const s = reste.splice(k, 1)[0]!;
      boucle.push(s.a);
      bout = s.b;
    }
    // Un point aligné avec ses voisins n'est pas un angle.
    const net = boucle.filter((p, i) => {
      const a = boucle[(i - 1 + boucle.length) % boucle.length]!;
      const b = boucle[(i + 1) % boucle.length]!;
      return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 1e-3;
    });
    if (net.length >= 3) res.push(net);
  }
  return res;
}

export interface OuverturePlacee {
  ouverture: Ouverture;
  segment: SegmentMur;
  /** Milieu, sur l'axe du mur. */
  centre: Vec;
  /** Distance du début du segment au milieu de l'ouverture. */
  s: number;
  /** Largeur réelle, réduite si le mur est trop court. */
  largeur: number;
}

/** Retrouve le mur de chaque ouverture et la garde à l'écart des angles. Ignore celles qui n'ont pas de mur. */
export function placerOuvertures(plan: PlanMaison, segments = segmentsMur(plan), marge = 0.32): OuverturePlacee[] {
  if (estEnMurs(plan)) return ouverturesDuGraphe(plan, segments, marge);
  const res: OuverturePlacee[] = [];
  for (const o of plan.ouvertures) {
    const piece = plan.pieces.find((p) => p.id === o.pieceId);
    const debut = piece?.contour[o.cote];
    if (!piece || !debut) continue;
    const fin = piece.contour[(o.cote + 1) % piece.contour.length]!;
    const vise = { x: debut.x + (fin.x - debut.x) * o.position, y: debut.y + (fin.y - debut.y) * o.position };
    let meilleur: { segment: SegmentMur; s: number; l: number; ecart: number } | null = null;
    for (const segment of segments) {
      const l = Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y);
      const ux = (segment.b.x - segment.a.x) / l;
      const uy = (segment.b.y - segment.a.y) / l;
      const s = (vise.x - segment.a.x) * ux + (vise.y - segment.a.y) * uy;
      const borne = Math.max(0, Math.min(l, s));
      const ecart = Math.hypot(segment.a.x + ux * borne - vise.x, segment.a.y + uy * borne - vise.y);
      if ((segment.piece === piece.id || segment.autre === piece.id) && ecart <= TOLERANCE && (!meilleur || ecart < meilleur.ecart - 1e-6)) meilleur = { segment, s: borne, l, ecart };
    }
    if (!meilleur) continue;
    const { segment, l } = meilleur;
    const largeur = Math.min(o.largeur, l - 2 * marge);
    if (largeur < 0.2) continue;
    const s = Math.max(marge + largeur / 2, Math.min(l - marge - largeur / 2, meilleur.s));
    const k = s / l;
    res.push({ ouverture: o, segment, s, largeur, centre: { x: segment.a.x + (segment.b.x - segment.a.x) * k, y: segment.a.y + (segment.b.y - segment.a.y) * k } });
  }
  return res;
}
