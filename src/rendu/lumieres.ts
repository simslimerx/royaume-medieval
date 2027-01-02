import type { Lumiere, Vec } from './contrat';
import { PALETTE } from './palette';

/** Lumières toutes prêtes. Contraste recherché la nuit : dedans doré, dehors bleu lavande. */

/** Ce qu'une source répand dans toute la pièce. Un feu caché sous son bord (un poêle) n'éclaire que par ses ouvertures : il en reste peu pour les coins. */
export const partRepandue = (l: Pick<Lumiere, 'decoupe'>): number => (l.decoupe ? 0.08 : 1);
/**
 * Clarté d'une pièce, 0 à 1, d'après les lumières qu'elle contient : plus il y a de sources, et plus
 * elles sont fortes, plus il fait clair ; plus la pièce est grande, plus il en faut. Repères pour
 * 20 m² : une bougie 0,17 ; une lanterne 0,4 ; un âtre 0,75 ; un âtre et deux lanternes 0,9.
 */
export function clarte(sources: readonly Lumiere[], surface: number): number {
  const puissance = sources.reduce((s, l) => s + l.rayon ** 2 * l.intensite * partRepandue(l), 0);
  return 1 - Math.exp((-1.4 * puissance) / Math.max(4, surface));
}

/** Lueur d'ambiance : répandue également dans toute la pièce, à ajouter aux taches vives des sources. */
export function lumiereAmbiance(piece: Vec[], clair: number): Lumiere {
  const n = piece.length;
  return {
    x: piece.reduce((s, p) => s + p.x, 0) / n, y: piece.reduce((s, p) => s + p.y, 0) / n,
    rayon: 0, couleur: PALETTE.lumierePiece, intensite: clair, scintille: true, decoupe: piece, remplit: 0.95,
  };
}

/** Pièce éclairée sans source visible (échantillons). Dans une maison, la clarté vient des meubles : voir `clarte`. Pièce habitée : dorée jusque dans les coins, plus vive près de la source (x, y). Ne pas en mettre = pièce sombre et bleutée. */
export function lumierePiece(piece: Vec[], x: number, y: number, o: { rayon?: number; intensite?: number; scintille?: boolean } = {}): Lumiere {
  return { x, y, rayon: o.rayon ?? 4, couleur: PALETTE.lumierePiece, intensite: o.intensite ?? 0.9, scintille: o.scintille ?? true, decoupe: piece, remplit: 0.95 };
}

/**
 * Lueur qui déborde au sol, dehors, devant une porte ou une fenêtre éclairée.
 * (x, y) : milieu de l'ouverture, sur la face extérieure du mur. `angle` : direction vers dehors.
 */
export function lumiereOuverture(x: number, y: number, angle: number, largeur = 1, portee = 2.2): Lumiere {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const p = (avant: number, cote: number): Vec => ({ x: x + c * avant - s * cote, y: y + s * avant + c * cote });
  const evase = largeur / 2 + portee * 0.75;
  return {
    ...p(0.15, 0),
    rayon: portee,
    couleur: PALETTE.lumiereDehors,
    intensite: 0.85,
    decoupe: [p(0, -largeur / 2), p(portee, -evase), p(portee, evase), p(0, largeur / 2)],
  };
}

/** Flamme libre : torche, lanterne, lampadaire, foyer. */
export function lumiereFlamme(x: number, y: number, rayon = 4, intensite = 1): Lumiere {
  return { x, y, rayon, couleur: PALETTE.lumiereChaude, intensite, scintille: true };
}
