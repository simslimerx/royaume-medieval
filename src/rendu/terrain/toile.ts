import { creerCanevas } from '../canevas';

export type Toile = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Grille de pixels du monde : pixels entiers qui couvrent [x, x + largeur[ à l'échelle e. */
export function grille(x: number, largeur: number, e: number): { p0: number; n: number } {
  const p0 = Math.floor(x * e + 1e-4);
  return { p0, n: Math.max(1, Math.ceil((x + largeur) * e - 1e-4) - p0) };
}

let brouillon: CanvasRenderingContext2D | null = null;

/**
 * Pose une image calculée pixel par pixel. `px0`, `py0` : premier pixel dans la grille du monde ; (x, y) : coin
 * du monde placé à l'origine de `ctx`, qui est en mètres.
 */
export function poserImage(ctx: Toile, image: Uint8ClampedArray<ArrayBuffer>, l: number, h: number, px0: number, py0: number, e: number, x: number, y: number): void {
  if (!brouillon || brouillon.canvas.width < l || brouillon.canvas.height < h) {
    const c = creerCanevas(Math.max(l, brouillon?.canvas.width ?? 256), Math.max(h, brouillon?.canvas.height ?? 256));
    brouillon = c.getContext('2d', { willReadFrequently: true })!;
  }
  brouillon.putImageData(new ImageData(image, l, h), 0, 0);
  ctx.drawImage(brouillon.canvas, 0, 0, l, h, px0 / e - x, py0 / e - y, l / e, h / e);
}
