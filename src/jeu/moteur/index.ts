import { MoteurGl, type MoteurJeu, type OptionsMoteur } from './moteur';
import { MoteurSecours } from './secours';

export type { Diagnostic } from './diagnostic';
export type { MoteurJeu, OptionsMoteur } from './moteur';
export { cadrer, echelleCarteEntiere, seuilsVueLointaine, trajet } from './camera';
export { cartePrete, chargerCarte, generateurPret, preparerOuvriers } from './chargement';

/** Crée le moteur du jeu sur un canevas vierge (aucun contexte déjà demandé). Voir GUIDE.md. */
export function creerMoteur(canvas: HTMLCanvasElement, options: OptionsMoteur = {}): MoteurJeu {
  // L'image reste d'une fois sur l'autre : quand seul un personnage bouge, on ne recompose que sa place (voir `composerAutour`).
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (gl) return new MoteurGl(canvas, gl, options);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Ce navigateur ne sait pas dessiner sur un canevas.');
  return new MoteurSecours(canvas, ctx);
}
