/**
 * Canevas hors écran pour le kit de dessin. Dans la page : un <canvas> ordinaire, comme avant.
 * Dans un ouvrier (Web Worker), où `document` n'existe pas : un OffscreenCanvas, qui sait dessiner la même chose.
 */
export function creerCanevas(largeur: number, hauteur: number): HTMLCanvasElement {
  if (typeof document === 'undefined') return new OffscreenCanvas(largeur, hauteur) as unknown as HTMLCanvasElement;
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  return c;
}
