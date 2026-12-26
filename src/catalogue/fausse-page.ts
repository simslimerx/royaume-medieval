/**
 * À importer en premier dans un ouvrier : le kit de dessin crée ses brouillons avec `document.createElement('canvas')`,
 * qui n'existe pas ici. On lui donne des canevas hors écran, peints par le processeur pour ne pas gêner l'affichage de la page.
 */
export function canevasOuvrier(l: number, h: number): HTMLCanvasElement {
  const c = new OffscreenCanvas(l, h);
  c.getContext('2d', { willReadFrequently: true });
  return c as unknown as HTMLCanvasElement;
}
if (typeof document === 'undefined') (globalThis as { document?: unknown }).document = { createElement: () => canevasOuvrier(1, 1) };
