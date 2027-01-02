import type { Env } from './contrat';
import { eclaircir, lireCouleur, melanger } from './palette';

/**
 * Métaux brillants (or, cuivre, laiton) la nuit.
 *
 * Le pipeline bleuit et pâlit tout ce que rien n'éclaire : un or y devient gris. Pour qu'il garde un léger éclat :
 *   1. le dessin passe la couleur de ses métaux par `eclatMetal(couleur, env)` ;
 *   2. l'objet porte `brille: true`.
 *
 * La nuit, la couleur devient plus vive, et un reflet discret s'ajoute. Ce reflet n'a pas de masque à tracer :
 * l'objet est dessiné deux fois, métaux vifs puis métaux noirs, et la DIFFÉRENCE des deux est exactement ce que
 * ses métaux apportent à l'image, avec leurs contours, leur patine et leurs ombres peintes. Voir `peindreReflet`.
 * Le jour, `eclatMetal` rend la couleur reçue, à l'identique.
 */

/** Force du reflet, en part de la couleur vive. Léger : le métal se reconnaît, il n'éclaire pas. */
export const REFLET_METAL = 0.34;

export function eclatMetal(couleur: string, env: Pick<Env, 'nuit' | 'metal'>, force = 1): string {
  if (env.metal === 'noir') return '#000000';
  if (env.metal === 'vif') return melanger('#000000', vive(couleur), force);
  return env.nuit <= 0.004 || force <= 0 ? couleur : melanger(couleur, vive(couleur), Math.min(1, env.nuit) * force);
}

const vives = new Map<string, string>();

/** Même teinte, saturation poussée, puis valeur montée au plus haut sans changer de couleur. */
function vive(couleur: string): string {
  let v = vives.get(couleur);
  if (!v) {
    const [r, g, b] = lireCouleur(couleur);
    const gris = 0.3 * r + 0.59 * g + 0.11 * b;
    const pousse = [r, g, b].map((c) => Math.max(0, gris + (c - gris) * 1.75));
    const k = Math.min(1.5, 255 / Math.max(1, ...pousse));
    const [x, y, z] = pousse.map((c) => c * k) as [number, number, number];
    if (vives.size > 2000) vives.clear();
    vives.set(couleur, (v = eclaircir(`rgb(${x},${y},${z})`, 0.04)));
  }
  return v;
}

/**
 * Peint dans `a` le seul apport des métaux d'un dessin, sur fond noir. `b` est un brouillon de même taille ;
 * `dessiner` reçoit chaque contexte et le mode à mettre dans `env.metal`.
 */
export function peindreReflet(a: CanvasRenderingContext2D, b: CanvasRenderingContext2D, dessiner: (ctx: CanvasRenderingContext2D, metal: 'vif' | 'noir') => void): void {
  for (const [ctx, metal] of [[a, 'vif'], [b, 'noir']] as const) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    ctx.save();
    dessiner(ctx, metal);
    ctx.restore();
  }
  a.save();
  a.setTransform(1, 0, 0, 1, 0, 0);
  a.globalAlpha = 1;
  a.globalCompositeOperation = 'difference';
  a.drawImage(b.canvas, 0, 0);
  a.restore();
}
