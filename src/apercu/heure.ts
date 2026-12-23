import type { Lumiere } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { lireCouleur } from '../rendu/palette';
import { PALEUR_APRES, VOILE_NUIT } from '../rendu/pipeline';

type Ctx = CanvasRenderingContext2D;
const calques = new Map<string, Ctx>();
const calque = (nom: string, l: number, h: number): Ctx => {
  let c = calques.get(nom);
  if (!c) calques.set(nom, (c = document.createElement('canvas').getContext('2d')!));
  if (c.canvas.width !== l || c.canvas.height !== h) {
    c.canvas.width = l;
    c.canvas.height = h;
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  return c;
};

const lampes = new Map<string, HTMLCanvasElement>();
/** En pleine nuit, plus rien ne change avec l'heure : la nuit est peinte dans les tuiles, et la page n'a rien à ajouter. */
export const pleineNuit = (heure: number): boolean => heure < 5 || heure >= 21.5;
/** Heure des tuiles de nuit. */
export const NUIT = 23;

/** Disque de lumière préparé une fois par couleur, puis étiré : le même que celui du jeu. */
function lampe(couleur: string): HTMLCanvasElement {
  let c = lampes.get(couleur);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  const [a, d, f] = lireCouleur(couleur);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    g.addColorStop(t, `rgba(${a},${d},${f},${(1 - t * t) ** 2 / (1 + 5 * t * t)})`);
  }
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  lampes.set(couleur, c);
  return c;
}

/**
 * Couleur de l'heure, posée sur toute l'image comme dans le jeu : la nuit bleue, percée par les fenêtres éclairées et,
 * toits ouverts, par la clarté de chaque pièce. `REDUIT` : finesse de la carte de lumière (1 pour une tuile, qui doit se raccorder).
 */
export function poserHeure(ctx: Ctx, heure: number, lumieres: readonly Lumiere[], X: (x: number) => number, Y: (y: number) => number, s: number, REDUIT = 4): void {
  const env = envPourHeure(heure, { pxParM: s });
  const [r, v, b] = lireCouleur(env.ambiance);
  if (r + v + b >= 762) return;
  const { width: l, height: h } = ctx.canvas;
  const [ml, mh] = [Math.ceil(l / REDUIT), Math.ceil(h / REDUIT)];
  const m = calque('lumiere', ml, mh);
  m.fillStyle = env.ambiance;
  m.fillRect(0, 0, ml, mh);
  const vues = env.nuit > 0.02 && s > 4 ? lumieres.filter((q) => {
    const R = Math.max(q.rayon, q.decoupe ? 8 : 0) * s;
    return X(q.x) > -R && X(q.x) < l + R && Y(q.y) > -R && Y(q.y) < h + R;
  }) : [];
  const chemin = (c: Ctx, k: number, q: Lumiere): void => {
    c.beginPath();
    q.decoupe!.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](X(p.x) / k, Y(p.y) / k));
    c.closePath();
  };
  const poser = (c: Ctx, k: number, rayon: number, force: number, q: Lumiere): void => {
    if (rayon <= 0 || force <= 0.004) return;
    if (q.decoupe) {
      c.save();
      chemin(c, k, q);
      c.clip();
    }
    const R = (rayon * s) / k;
    for (let reste = force; reste > 0.004; reste -= 1) {
      c.globalAlpha = Math.min(1, reste);
      c.drawImage(lampe(q.couleur), X(q.x) / k - R, Y(q.y) / k - R, R * 2, R * 2);
    }
    if (q.decoupe) c.restore();
  };
  for (const q of vues) {
    const force = q.intensite * env.nuit;
    if (q.decoupe && q.remplit) {
      m.globalAlpha = Math.min(1, force * q.remplit);
      m.fillStyle = q.couleur;
      chemin(m, REDUIT, q);
      m.fill();
    }
    poser(m, REDUIT, q.rayon, force, q);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(m.canvas, 0, 0, l, h);
  if (env.nuit > 0.02) {
    // Les couleurs pâlissent la nuit, sauf dans la clarté d'une pièce.
    const p = calque('paleur', ml, mh);
    p.clearRect(0, 0, ml, mh);
    p.globalAlpha = PALEUR_APRES * env.nuit;
    p.fillStyle = '#808080';
    p.fillRect(0, 0, ml, mh);
    p.globalCompositeOperation = 'destination-out';
    for (const q of vues) {
      if (!q.decoupe || !q.remplit) continue;
      p.globalAlpha = Math.min(1, q.intensite * env.nuit * q.remplit * 1.2);
      chemin(p, REDUIT, q);
      p.fill();
    }
    ctx.globalCompositeOperation = 'saturation';
    ctx.drawImage(p.canvas, 0, 0, l, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = env.nuit;
    ctx.fillStyle = VOILE_NUIT;
    ctx.fillRect(0, 0, l, h);
    for (const q of vues) poser(ctx, 1, Math.min(q.rayon * 0.18, 0.55), q.intensite * env.nuit * 0.42, q);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
