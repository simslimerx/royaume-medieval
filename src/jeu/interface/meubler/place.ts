/** Où poser le petit menu, sans cacher ce que l'on a touché. Sans DOM. */
export interface Boite { x0: number; y0: number; x1: number; y1: number }
export interface PlaceMenu { x: number; y: number; hauteur: number }

const MARGE = 8;
/** En dessous, mieux vaut recouvrir ce que l'on a touché que montrer un menu rabougri (px). */
const UTILE = 240;
const borner = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * `ancre` : ce que l'on a touché. `libre` : l'endroit de l'écran où le menu peut aller. `l`, `h` : la taille qu'il voudrait. D'abord à
 * côté s'il tient sans rien couvrir, sinon au-dessus ou au-dessous, là où il y a le plus de place. `hauteur` : celle qu'on lui accorde.
 */
export function placer(ancre: Boite, libre: Boite, l: number, h: number, ecart = MARGE): PlaceMenu {
  const zone = { x0: libre.x0 + MARGE, y0: libre.y0 + MARGE, x1: libre.x1 - MARGE, y1: libre.y1 - MARGE };
  const total = Math.max(0, zone.y1 - zone.y0);
  const [cx, cy] = [(ancre.x0 + ancre.x1) / 2, (ancre.y0 + ancre.y1) / 2];
  const tient = Math.min(h, total);
  const [dessus, dessous] = [ancre.y0 - ecart - zone.y0, zone.y1 - ancre.y1 - ecart];
  const x = borner(cx - l / 2, zone.x0, Math.max(zone.x0, zone.x1 - l));
  if (dessus >= h) return { x, y: ancre.y0 - ecart - h, hauteur: h };
  if (dessous >= h) return { x, y: ancre.y1 + ecart, hauteur: h };
  const y = borner(cy - tient / 2, zone.y0, zone.y1 - tient);
  if (zone.x1 - ancre.x1 - ecart >= l) return { x: ancre.x1 + ecart, y, hauteur: tient };
  if (ancre.x0 - ecart - zone.x0 >= l) return { x: ancre.x0 - ecart - l, y, hauteur: tient };
  const place = Math.max(dessus, dessous);
  if (place >= Math.min(UTILE, h)) return dessus >= dessous ? { x, y: zone.y0, hauteur: dessus } : { x, y: ancre.y1 + ecart, hauteur: dessous };
  return { x, y: dessus >= dessous ? zone.y0 : zone.y1 - tient, hauteur: tient };
}
