import type { Env, Vec } from '../contrat';
import { contourEncre, ligneEncre, polygoneEncre, TRAIT } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { rectangle } from '../formes';
import { PALETTE } from '../palette';
import { ardoises, chaume, planches, tuiles } from '../textures';
import { biseau, eclairerPan } from '../volume';
import { ombrer } from './balcon';
import { materiauToit } from './toit';

type Ctx = CanvasRenderingContext2D;
const v = (...l: readonly (readonly [number, number])[]): Vec[] => l.map(([x, y]) => ({ x, y }));

/** Une lucarne vue d'en haut, sa fenêtre tournée vers le bas de l'image : deux petits pans de la même couverture que le toit, et leur ombre. */
export function dessinerLucarne(c: Ctx, env: Env, toit: string, graine: number): void {
  const m = materiauToit(toit);
  const pan: typeof tuiles = m.texture === 'ardoise' ? ardoises : m.texture === 'chaume' ? chaume : tuiles;
  c.save();
  c.lineJoin = c.lineCap = 'round';
  ombrer(c, v([0, -0.95], [0.62, -0.35], [0.62, 0.5], [-0.62, 0.5], [-0.62, -0.35]), 0.75, env);
  const face = v([-0.48, 0.42], [0.48, 0.42], [0.48, 0.78], [-0.48, 0.78]);
  planches(c, face, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.18, longueur: 2, graine });
  contourEncre(c, face, { ep: TRAIT.moyen, graine });
  polygoneEncre(c, v([-0.27, 0.54], [0.27, 0.54], [0.27, 0.71], [-0.27, 0.71]), PALETTE.vitreEclairee, { ep: TRAIT.moyen, graine: graine + 1 });
  ligneEncre(c, { x: 0, y: 0.54 }, { x: 0, y: 0.71 }, { ep: TRAIT.fin, graine });
  const neige = env.climat?.neige ?? 0;
  for (const [p, a] of [[v([0, -0.95], [0, 0.5], [-0.62, 0.5], [-0.62, -0.35]), Math.PI], [v([0, -0.95], [0.62, -0.35], [0.62, 0.5], [0, 0.5]), 0]] as const) {
    pan(c, p, { angle: a, teinte: m.teinte, graine: graine + Math.round(a), rang: 0.17, largeur: 0.16, usure: m.usure });
    eclairerPan(c, p, a, 0.5);
    // La neige du jeu, moins épaisse au bord : on devine les tuiles.
    neigeSur(c, [p], neige * 0.75, env.nuit, { graine: graine + Math.round(a), taille: 0.5 });
    contourEncre(c, p, { ep: TRAIT.moyen, graine: graine + 2 });
  }
  const faite = rectangle(0, -0.2, 0.13, 1.45);
  planches(c, faite, { angle: Math.PI / 2, teinte: m.texture === 'ardoise' ? PALETTE.pierreClaire : m.teinteClaire, largeur: 0.14, longueur: 0.3, graine });
  biseau(c, faite, 0.04, 0.9);
  contourEncre(c, faite, { ep: TRAIT.fin, graine });
  c.restore();
}
