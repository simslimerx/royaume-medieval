import type { Lumiere, Vec } from './contrat';
import { PALETTE } from './palette';

/** Lumières toutes prêtes. Contraste recherché la nuit : dedans doré, dehors bleu lavande. */

/** Pièce habitée : dorée jusque dans les coins, plus vive près de la source (x, y). Ne pas en mettre = pièce sombre et bleutée. */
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
    couleur: PALETTE.lumierePiece,
    intensite: 0.85,
    decoupe: [p(0, -largeur / 2), p(portee, -evase), p(portee, evase), p(0, largeur / 2)],
  };
}

/** Flamme libre : torche, lanterne, lampadaire, foyer. */
export function lumiereFlamme(x: number, y: number, rayon = 4, intensite = 1): Lumiere {
  return { x, y, rayon, couleur: PALETTE.lumiereChaude, intensite, scintille: true };
}
