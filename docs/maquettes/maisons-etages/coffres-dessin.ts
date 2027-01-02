import { hacher } from './rendu/alea';
import { envPourHeure } from './rendu/env';
import { contourEncre, polygoneEncre, TRAIT } from './rendu/encre';
import { onduler } from './rendu/meubles/outils';
import { monceau } from './rendu/meubles/coffres';
import { creerMeuble } from './rendu/meubles';
import { dorure, gemme, metal, perles } from './rendu/meubles/ornements';
import { bourse } from './rendu/meubles/papeterie';
import { coupe } from './rendu/meubles/vaisselle';
import { PIERRES } from './donnees/finitions';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Les coffres du jeu, ouverts ou fermés, qui se remplissent ; et l'or que l'on entasse par terre. */
type Ctx = CanvasRenderingContext2D;
const env = { ...envPourHeure(13), pxParM: 56 };
/** Les contenances sont celles du jeu. `l`, `h` : la taille du meuble, en mètres. */
const COFFRES = [{ type: 'coffre_serrure', garde: 1500, l: 0.9, h: 0.55, x: 0.95 }, { type: 'coffre_cloute', garde: 4000, l: 1, h: 0.6, x: 2.7 }, { type: 'coffre_fort', garde: 10000, l: 1, h: 0.7, x: 4.5 }] as const;
const OR = '#e2ae3a';
const K = 1.55;

/** Combien va dans chaque coffre, du plus petit au plus grand, et combien reste par terre. */
export function repartir(or: number, parTerre: boolean): { coffres: number[]; terre: number } {
  let reste = or;
  const coffres = COFFRES.map((q) => { const n = parTerre ? 0 : Math.min(reste, q.garde); reste -= n; return n; });
  return { coffres, terre: reste };
}
/** Ce qui se mêle aux pièces, à partir de quelle part du coffre on le voit. Plus le coffre est riche, plus c'est varié. */
type Tresor = [des: number, x: number, y: number, dessiner: (c: Ctx, x: number, y: number) => void];
export const anneau = (pierre?: string, metal: string = OR) => (c: Ctx, x: number, y: number): void => { ombreContact(c, ovale(x, y, 0.036, 0.036, 1, 0, 0, 18), 0.02, 0.5); dorure(c, ovale(x, y, 0.032, 0.032, 1, 0, 0, 22), metal, 0.013, true); if (pierre) gemme(c, x, y - 0.034, 0.02, pierre, metal); };
export const pierre = (t: string, r = 0.034) => (c: Ctx, x: number, y: number): void => { ombreContact(c, ovale(x, y, r, r, 1, 0, 0, 14), 0.02, 0.6); gemme(c, x, y, r, t); };
export const collier = (c: Ctx, x: number, y: number): void => { const q = Array.from({ length: 22 }, (_, i) => ({ x: x + Math.cos(i * 0.2856) * 0.1, y: y + Math.sin(i * 0.2856) * 0.055 + 0.012 * Math.sin(i) })); ombreContact(c, q, 0.02, 0.4); perles(c, q, 0.026, 0.0125, '#f4ecdc'); };
const chaine = (c: Ctx, x: number, y: number): void => { const q = Array.from({ length: 16 }, (_, i) => ({ x: x - 0.11 + i * 0.0147, y: y + 0.03 * Math.sin(i * 0.8) })); dorure(c, q, '#f0cf6a', 0.014); gemme(c, q[15]!.x, q[15]!.y, 0.024, PIERRES.rubis, OR); };
export const calice = (c: Ctx, x: number, y: number): void => coupe(c, x, y, 0.058, OR, 4);
export const lingot = (a: number) => (c: Ctx, x: number, y: number): void => { const q = rectangleArrondi(x, y, 0.15, 0.055, 0.01, a); ombreContact(c, q, 0.025, 0.55); metal(c, q, '#eab93e', 5, { ep: 0.014, relief: 0.02 }); };
const sac = (c: Ctx, x: number, y: number): void => bourse(c, x, y, 0.07, 0.2, '#8b5a35', 6);
export const couronne = (c: Ctx, x: number, y: number): void => { const q = ovale(x, y, 0.085, 0.07, 2, 0, 0, 30); ombreContact(c, q, 0.03, 0.55); dorure(c, q, OR, 0.03, true); for (let i = 0; i < 6; i++) { const a = i * 1.047; gemme(c, x + Math.cos(a) * 0.085, y + Math.sin(a) * 0.07, 0.019, [PIERRES.rubis, PIERRES.lapis, PIERRES.emeraude][i % 3]!, OR); } };
const ARGENT = '#c9ccd6';
const TRESORS: readonly (readonly Tresor[])[] = [
  [[0.3, 0.16, 0.02, anneau(undefined, ARGENT)], [0.55, -0.2, -0.02, anneau()], [0.8, 0.02, 0.05, sac]],
  [[0.12, -0.05, 0.02, anneau(undefined, ARGENT)], [0.25, 0.14, -0.02, anneau(PIERRES.lapis)], [0.38, -0.24, 0.02, collier], [0.5, 0.29, 0.05, calice], [0.62, 0.03, -0.06, pierre(PIERRES.emeraude, 0.026)], [0.74, 0.12, 0.07, chaine], [0.86, -0.08, 0.07, anneau(PIERRES.rubis)], [0.95, -0.36, -0.06, pierre(PIERRES.lapis, 0.026)]],
  [[0.06, 0.02, 0.03, pierre(PIERRES.diamant)], [0.13, -0.14, 0, anneau(PIERRES.lapis)], [0.2, 0.18, -0.04, pierre(PIERRES.rubis)], [0.28, -0.28, 0.05, lingot(0.3)], [0.36, 0.3, 0.06, collier], [0.44, -0.05, -0.08, pierre(PIERRES.emeraude)], [0.52, -0.27, -0.03, lingot(-0.25)], [0.6, 0.09, 0.08, pierre(PIERRES.diamant, 0.042)], [0.68, 0.32, -0.07, calice], [0.76, -0.14, 0.09, pierre(PIERRES.lapis)], [0.84, 0.05, -0.02, couronne], [0.91, -0.39, -0.08, pierre(PIERRES.rubis, 0.03)], [0.97, 0.2, 0.1, pierre(PIERRES.diamant, 0.036)]],
];
/** Les pièces ne bougent pas d'une image à l'autre : c'est le bord du tas qui avance. */
function contenu(c: Ctx, l: number, h: number, part: number, g: number, tresors: readonly Tresor[]): void {
  const [H, L] = [h - 0.02, l - 0.07];
  const [cy, ch] = [H * 0.155, H * 0.66];
  const dedans = rectangle(0, cy, L - 0.1, ch - 0.1);
  polygoneEncre(c, dedans, '#33231d', { ep: 0.02, graine: g });
  c.save(); c.beginPath(); c.rect(-L / 2 + 0.05, cy - ch / 2 + 0.05, L - 0.1, ch - 0.1); c.clip();
  if (part > 0) {
    const seules = Math.min(34, 1 + Math.floor(part * 160));
    for (let i = 0; i < seules; i++) piece(c, (hacher(i, g, 1) - 0.5) * (L - 0.16), cy + (hacher(i, g, 2) - 0.5) * (ch - 0.16), 0.024);
    const r = Math.sqrt(Math.max(0, part - 0.04)) * 1.14;
    if (r > 0.12) {
      const tas = onduler(rectangleArrondi(0, cy, (L - 0.1) * r, (ch - 0.1) * r, 0.1 * Math.min(1, r)), 0.014, g);
      ombreContact(c, tas, 0.04, 0.6);
      c.save(); c.beginPath(); tas.forEach((q) => c.lineTo(q.x, q.y)); c.closePath(); c.clip(); monceau(c, dedans, g, OR);
      const b = c.createRadialGradient(-L * 0.08, cy - 0.04, 0, 0, cy, L * 0.5 * r + 0.02); b.addColorStop(0, '#fff3b840'); b.addColorStop(0.5, '#fff3b800'); b.addColorStop(1, '#5a34008c'); c.fillStyle = b; c.fillRect(-L, -H, 2 * L, 2 * H); c.restore();
    }
    for (const [des, x, y, dessiner] of tresors) if (part >= des) dessiner(c, x * (L - 0.1) / 0.83, cy + y);
  }
  c.restore();
  ombreInterne(c, dedans, 0.07 * (1.3 - part), 0.55);
  // Plein à ras bord : quelques pièces ont roulé devant.
  for (let i = 0; i < Math.max(0, part - 0.9) * 70; i++) piece(c, (hacher(i, g, 5) - 0.5) * L, H / 2 + 0.05 + hacher(i, g, 6) * 0.1, 0.026);
}
const piece = (c: Ctx, x: number, y: number, r: number): void => { const q = ovale(x, y, r, r, 1, 0, 0, 14); ombreContact(c, q, 0.02, 0.6); polygoneEncre(c, q, OR, { ep: 0.008 }); };
/** Le tas par terre : des pièces éparses, puis un monceau, puis une vraie colline. */
export function tasDOr(c: Ctx, n: number, x: number, y: number): void {
  if (!n) return;
  const R = 0.2 + 1.05 * Math.min(1, Math.sqrt(n / 30000));
  for (let i = 0; i < 8 + R * 34; i++) { const a = hacher(i, 7) * 6.283; const d = R * (0.85 + 0.55 * hacher(i, 8)); piece(c, x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.9, 0.036); }
  if (R < 0.24) return;
  const q = onduler(ovale(x, y, R * 1.3, R * 0.9, 3, 0.1, 0, 44), 0.03, 4);
  ombreContact(c, q, 0.08 * R + 0.04, 0.6);
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.clip(); monceau(c, rectangle(x, y, 3.6, 2.5), 3, OR, 0.036); c.restore();
  // Le bombé du monceau : la lumière en haut à gauche, l'ombre en bas à droite, et des coulées de pièces.
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.clip();
  const g = c.createRadialGradient(x - R * 0.35, y - R * 0.35, 0, x, y, R * 1.35);
  g.addColorStop(0, '#fff3b84d'); g.addColorStop(0.35, '#fff3b800'); g.addColorStop(0.62, '#5a340000'); g.addColorStop(1, '#5a3400a6');
  c.fillStyle = g; c.fillRect(x - R * 2, y - R * 2, R * 4, R * 4);
  for (let i = 0; i < 10 + R * 40; i++) { const a = hacher(i, 21) * 6.283; const d = Math.sqrt(hacher(i, 22)) * 0.9; piece(c, x + Math.cos(a) * d * R * 1.2, y + Math.sin(a) * d * R * 0.8, 0.04); }
  c.restore();
  contourEncre(c, q, { ep: TRAIT.fin, graine: 3 });
}
export function dessinerCoffres(c: Ctx, x: number, y: number, or: number, ouvert: boolean, parTerre: boolean): void {
  const { coffres, terre } = repartir(or, parTerre);
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  COFFRES.forEach((q, i) => {
    c.save(); c.translate(q.x, 0.95); c.scale(K, K);
    for (const o of creerMeuble(q.type, 0, 0, 0, { modele: ouvert ? 2 : 0, graine: 5 + i })) o.dessiner(c, env);
    if (ouvert) contenu(c, q.l, q.h, coffres[i]! / q.garde, 11 + i, TRESORS[i]!);
    c.restore();
  });
  tasDOr(c, terre, 2.55, 3.05);
  c.restore();
}
