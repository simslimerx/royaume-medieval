import { CORDE, bout, objet } from '../chantiers/outils';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { courbe, ovale, rectangle } from '../formes';
import { filet } from '../meubles/outils';
import type { PositionAnimal } from '../nature/deplacement';
import { rampe } from '../nature/outils';
import { PALETTE, alpha } from '../palette';
import { ombreContact, ombreVolume } from '../volume';
import { type EspeceBete, FICHES_BETES, REPERES, poseBete } from './betes';
import { TOUR } from './pinceaux';

/** La longe et son piquet, et la bête qui broute autour. */

/** Longueur de la corde (m). */
export const LONGE = 3.2;

/** Corde du licol `a` au piquet `b` : elle traîne dans l'herbe quand elle a du mou. Un coup de pinceau : à refaire quand la bête bouge. */
export function creerLonge(a: Vec, b: Vec, o: { longueur?: number; graine?: number; piquet?: boolean } = {}): ObjetScene[] {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
  const mou = Math.sqrt(Math.max(0, (o.longueur ?? LONGE) ** 2 - d * d)) * 0.3;
  const sens = hacher(o.graine ?? 1, 3) < 0.5 ? -1 : 1;
  const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d];
  const en = (t: number, w: number): Vec => ({ x: a.x + ux * d * t - uy * w * sens, y: a.y + uy * d * t + ux * w * sens });
  const ligne = courbe([a, en(0.25, mou * 0.55), en(0.55, mou * 0.8), en(0.8, mou * 0.1), b], 7);
  const x = [Math.min(a.x, b.x) - 1.2, Math.max(a.x, b.x) + 1.2];
  const y = [Math.min(a.y, b.y) - 1.2, Math.max(a.y, b.y) + 1.2];
  return [objet('exterieurBas', (ctx) => {
    filet(ctx, ligne.map((p) => ({ x: p.x + 0.02, y: p.y + 0.035 })), alpha(PALETTE.fondOmbre, 0.28), 0.045);
    filet(ctx, ligne, PALETTE.encre, 0.036);
    filet(ctx, ligne, CORDE, 0.02);
    if (o.piquet === false) return;
    ombreContact(ctx, ovale(b.x, b.y, 0.07, 0.07, 1, 0, 0, 10), 0.08, 0.5);
    filet(ctx, ovale(b.x, b.y, 0.075, 0.07, 2, 0.05, 0, 14), PALETTE.encre, 0.04, true);
    filet(ctx, ovale(b.x, b.y, 0.075, 0.07, 2, 0.05, 0, 14), CORDE, 0.022, true);
    bout(ctx, b.x, b.y, 0.06, '#9b7448', o.graine ?? 1);
  }, { emprise: { x0: x[0]!, y0: y[0]!, x1: x[1]!, y1: y[1]! }, graine: o.graine ?? 1, neige: false, ...(o.piquet !== false && { ombre: (ctx, env) => ombreVolume(ctx, rectangle(b.x, b.y, 0.08, 0.08), 0.75, env) }) })];
}

/** Corde d'une bête que l'on mène : lâche en deçà de cette longueur (m), tendue au-delà. */
const MOU_MENEE = 1.25;
/** De la main qui la tient, en (0, 0), à l'anneau du licol, en (d, 0) : un seul trait, un peu courbe tant qu'il est lâche. */
export function dessinerCordeMenee(ctx: CanvasRenderingContext2D, d: number, graine = 1): void {
  const creux = Math.sqrt(Math.max(0, MOU_MENEE ** 2 - d * d)) * 0.24 * Math.min(1, d / 0.4) * (hacher(graine, 3) < 0.5 ? -1 : 1);
  const ligne = courbe([{ x: 0, y: 0 }, { x: d * 0.3, y: creux * 0.8 }, { x: d * 0.62, y: creux }, { x: d, y: 0 }], 8);
  filet(ctx, ligne, PALETTE.encre, 0.058);
  filet(ctx, ligne, CORDE, 0.034);
}

/** Où s'attache la longe : l'anneau du licol, dans le monde. */
export function licolDe(espece: EspeceBete, ou: PositionAnimal): Vec {
  const l = REPERES[espece].licol * (1 + 0.055 * ou.pose.broute);
  const cou = l * 0.45;
  const a = ou.angle + ou.pose.regard * 0.75;
  return { x: ou.x + Math.cos(ou.angle) * cou + Math.cos(a) * (l - cou), y: ou.y + Math.sin(ou.angle) * cou + Math.sin(a) * (l - cou) };
}

/** Durée d'un arrêt et d'un déplacement (s), nombre de places autour du piquet. */
const [HALTE, TRAJET, PLACES] = [11, 4.5, 7];
/**
 * La bête à l'attache : elle broute, avance de quelques pas, broute encore, et fait ainsi le tour de son piquet. Fonction pure du temps,
 * continue, comme `positionAnimal`. Le licol reste toujours à portée de corde.
 */
export function positionAuPiquet(espece: EspeceBete, piquet: Vec, temps: number, graine = 1, longueur = LONGE): PositionAnimal {
  const cycle = HALTE + TRAJET;
  const T = temps + hacher(graine, 71) * cycle * PLACES;
  const k = Math.floor(T / cycle);
  const s = T - k * cycle;
  const u = rampe(HALTE, cycle, s);
  const sens = hacher(graine, 72) < 0.5 ? -1 : 1;
  // Elle avance le long d'un cercle : assez près pour que la tête, devant, ne tende jamais la corde.
  const bras = FICHES_BETES[espece].longueur * 0.62;
  const rayon = (i: number): number => Math.max(1.1, Math.sqrt(Math.max(0.3, (longueur * 0.92) ** 2 - bras * bras)) * (0.8 + 0.2 * hacher(graine, ((i % PLACES) + PLACES) % PLACES, 73)));
  const r = rayon(k) + (rayon(k + 1) - rayon(k)) * u;
  const a = sens * ((k + u) / PLACES) * TOUR;
  const avance = (r * TOUR) / PLACES;
  const pose = poseBete(espece, 'broute', { temps, graine });
  const marche = Math.min(rampe(HALTE, HALTE + 0.7, s), rampe(0, 0.7, cycle - s));
  // Cumul des pas : la patte ne glisse pas.
  const phase = ((k + u) * avance) / FICHES_BETES[espece].foulee.marche;
  return {
    x: piquet.x + Math.cos(a) * r, y: piquet.y + Math.sin(a) * r, angle: a + (sens * Math.PI) / 2,
    pose: { ...pose, marche, phase, broute: pose.broute * (1 - 0.65 * marche), regard: pose.regard * (1 - marche) + sens * 0.12 },
  };
}
