import { env } from './etages-dessin';
import type { Vec } from './rendu/contrat';
import { PALETTE, alpha } from './rendu/palette';
import { creerPersonnage } from './rendu/personnages';

/** MAQUETTE SEULEMENT. Le noir du sous-sol : on n'y voit que ce qu'éclaire la lumière que l'on porte, et les lanternes posées si on les allume. */
type Ctx = CanvasRenderingContext2D;
export type Source = 'rien' | 'torche' | 'lanterne';
/** Jusqu'où l'on voit, en mètres. */
export const PORTEE: Record<Source, number> = { rien: 0.9, torche: 2.4, lanterne: 3.4 };
const POSEES: readonly Vec[] = [{ x: 2.4, y: 2.3 }, { x: 7.4, y: 2.6 }, { x: 2.4, y: 6.4 }, { x: 6.5, y: 6.9 }, { x: 6.5, y: 11.6 }];
/** Sa tournée : de l'échelle à la grande salle, puis à côté, puis au fond, et retour. */
const TOURNEE: readonly Vec[] = [{ x: 2.9, y: 2.9 }, { x: 4.75, y: 2.6 }, { x: 5.9, y: 3.15 }, { x: 7.5, y: 3.6 }, { x: 7.75, y: 4.9 }, { x: 7.4, y: 7.6 }];

function marcheur(temps: number): Vec & { angle: number } {
  const pas = TOURNEE.slice(1).map((b, i) => Math.hypot(b.x - TOURNEE[i]!.x, b.y - TOURNEE[i]!.y));
  const long = pas.reduce((a, b) => a + b, 0);
  const u = (temps / (long / 1.1)) % 2;
  let d = (u < 1 ? u : 2 - u) * long;
  let i = 0; while (i < pas.length - 1 && d > pas[i]!) d -= pas[i++]!;
  const [a, b] = [TOURNEE[i]!, TOURNEE[i + 1]!]; const k = Math.min(1, d / pas[i]!);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) + (u < 1 ? 0 : Math.PI) };
}

let nuit: HTMLCanvasElement | null = null;
/** `c` est en mètres, dans le repère de la maison . */
export function assombrirSousSol(c: Ctx, o: Vec, source: Source, allumees: boolean, temps: number): void {
  const p = marcheur(temps);
  const tremble = source === 'torche' ? 1 + 0.035 * Math.sin(temps * 9) + 0.02 * Math.sin(temps * 23) : 1;
  c.save(); c.translate(o.x, o.y);
  creerPersonnage({ graine: 23, role: 'paysan' }, { x: p.x, y: p.y, angle: p.angle, pose: 'marcher', phase: (temps / 1.2) % 1, ...(source !== 'rien' && { objetPorte: source }) }, 'meuble').dessiner(c, env);
  const feux = [{ x: p.x, y: p.y, r: PORTEE[source] * tremble, clair: source === 'rien' ? 0.45 : 1 }, ...(allumees ? POSEES.map((q) => ({ ...q, r: 2.3, clair: 0.9 })) : [])];
  nuit ??= document.createElement('canvas'); nuit.width = c.canvas.width; nuit.height = c.canvas.height;
  const k = nuit.getContext('2d')!; k.fillStyle = '#07040bf2'; k.fillRect(0, 0, nuit.width, nuit.height); k.setTransform(c.getTransform());
  k.globalCompositeOperation = 'destination-out';
  for (const f of feux) { const g = k.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, alpha('#000000', f.clair)); g.addColorStop(0.5, alpha('#000000', f.clair * 0.85)); g.addColorStop(1, alpha('#000000', 0)); k.fillStyle = g; k.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(nuit, 0, 0); c.restore();
  c.globalCompositeOperation = 'soft-light';
  for (const f of feux.slice(source === 'rien' ? 1 : 0)) { const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, alpha(PALETTE.lumiereChaude, 0.8)); g.addColorStop(1, alpha(PALETTE.lumiereChaude, 0)); c.fillStyle = g; c.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
  c.restore();
}
