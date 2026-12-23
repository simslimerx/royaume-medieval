import type { Vec } from '../../rendu/contrat';
import { lireCouleur } from '../../rendu/palette';
import type { Boite } from '../../rendu/formes';
import type { Marque, StyleMarque, ZonePeinte } from '../contrat';
import { trianguler } from './enregistreur';
import { traitsVus, zoneDe } from './limites';

/**
 * Guides posés par-dessus la scène, après l'éclairage. Tout est en pixels de canevas :
 * leur taille ne change pas avec le zoom. Chaque trait clair est doublé d'un trait sombre
 * plus large, pour rester lisible sur l'herbe de midi comme dans une pièce à minuit.
 */

export interface Plume {
  ajouter(...v: number[]): void;
}

type Rvba = readonly [number, number, number, number];
const teinte = (c: string, a: number): Rvba => {
  const [r, v, b] = lireCouleur(c);
  return [r / 255, v / 255, b / 255, a];
};

const LIGNE = 0;
const DISQUE = 1;
const PLEIN = 2;
const HACHURE = 3;

const SOMBRE = teinte('#1a1012', 0.62);
const CREME = teinte('#fff3d2', 1);
const OR = teinte('#f0c04a', 1);
const ROUGE = teinte('#e2452f', 1);

interface Allure {
  trait: Rvba;
  ep: number;
  /** Longueur des tirets en pixels CSS ; 0 = trait plein. */
  tiret: number;
  fond?: Rvba;
  hachure?: Rvba;
  /** Rayon du point, en pixels CSS. */
  point: number;
}

const ALLURES: Record<StyleMarque, Allure> = {
  selection: { trait: OR, ep: 2, tiret: 14, point: 7 },
  poignee: { trait: CREME, ep: 2, tiret: 0, point: 8 },
  poigneeActive: { trait: OR, ep: 2.5, tiret: 0, point: 11 },
  fantome: { trait: CREME, ep: 1.6, tiret: 9, fond: teinte('#fff0c4', 0.3), point: 7 },
  erreur: { trait: ROUGE, ep: 2.4, tiret: 0, fond: teinte('#d8392a', 0.26), hachure: teinte('#e8452f', 0.8), point: 9 },
  aimant: { trait: OR, ep: 1.1, tiret: 0, point: 3.5 },
};

export function ligne(f: Plume, a: Vec, b: Vec, demi: number, c: Rvba, tiret = 0, depart = 0): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 1e-6) return;
  const m = demi + 1;
  const ux = (b.x - a.x) / l;
  const uy = (b.y - a.y) / l;
  const p = (s: number, u: number): void => f.ajouter(a.x + ux * s - uy * u, a.y + uy * s + ux * u, u, depart + s, LIGNE, demi, tiret, ...c);
  p(0, -m); p(l, -m); p(l, m);
  p(0, -m); p(l, m); p(0, m);
}

export function disque(f: Plume, c: Vec, r: number, couleur: Rvba): void {
  const m = r + 1;
  const p = (u: number, v: number): void => f.ajouter(c.x + u, c.y + v, u, v, DISQUE, r, 0, ...couleur);
  p(-m, -m); p(m, -m); p(m, m);
  p(-m, -m); p(m, m); p(-m, m);
}

function surface(f: Plume, poly: readonly Vec[], c: Rvba, forme: number): void {
  for (const i of trianguler(poly)) f.ajouter(poly[i]!.x, poly[i]!.y, 0, 0, forme, 0, 0, ...c);
}

export function remplirForme(f: Plume, poly: readonly Vec[], c: Rvba): void {
  surface(f, poly, c, PLEIN);
}

/** Cases peintes au doigt : dorées si elles rejoindront le terrain, bleutées si on les rend, rouges et hachurées si c'est refusé. */
export function peindreZone(f: Plume, z: ZonePeinte, vue: Boite, versPx: (p: Vec) => Vec, k: number): void {
  const pris = z.sens === 'ajout' ? OR : teinte('#9fc4d8', 1);
  for (const [cases, c, refus] of [[z.acceptees, pris, false], [z.refusees, ROUGE, true]] as const) {
    if (!cases.length) continue;
    const { plages, contour } = zoneDe(cases);
    for (const q of plages) {
      if (q.y > vue.y1 || q.y + 1 < vue.y0 || q.x0 > vue.x1 || q.x1 < vue.x0) continue;
      const a = versPx({ x: q.x0, y: q.y });
      const b = versPx({ x: q.x1, y: q.y + 1 });
      for (const [forme, force] of refus ? ([[PLEIN, 0.24], [HACHURE, 0.7]] as const) : ([[PLEIN, 0.38]] as const)) {
        const p = (x: number, y: number): void => f.ajouter(x, y, 0, 0, forme, 0, 0, c[0], c[1], c[2], force);
        p(a.x, a.y); p(b.x, a.y); p(b.x, b.y);
        p(a.x, a.y); p(b.x, b.y); p(a.x, b.y);
      }
    }
    const traits = [...traitsVus(contour, vue)];
    for (const [demi, q] of [[1.6 * k, SOMBRE], [0.8 * k, c]] as const) {
      for (const [x0, y0, x1, y1] of traits) {
        const [a, b] = [versPx({ x: x0, y: y0 }), versPx({ x: x1, y: y1 })];
        const [dx, dy] = x0 === x1 ? [0, demi] : [demi, 0];
        ligne(f, { x: a.x - dx, y: a.y - dy }, { x: b.x + dx, y: b.y + dy }, demi, q);
      }
    }
  }
}

function trajet(f: Plume, pts: readonly Vec[], ferme: boolean, demi: number, c: Rvba, tiret = 0): void {
  let s = 0;
  const n = ferme ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    ligne(f, a, b, demi, c, tiret, s);
    s += Math.hypot(b.x - a.x, b.y - a.y);
    // Coude arrondi ; inutile sur des tirets fins.
    if (!tiret && demi > 1 && (ferme || i < n - 1)) disque(f, b, demi, c);
  }
}

/** Dessine une marque ; `pts` sont ses points en pixels de canevas, `k` la densité. */
export function marquer(f: Plume, m: Marque, pts: readonly Vec[], k: number): void {
  const a = ALLURES[m.style];
  if (!pts.length) return;
  if (pts.length === 1) {
    const r = a.point * k;
    if (m.style === 'poigneeActive') disque(f, pts[0]!, r * 1.9, teinte('#f0c04a', 0.28));
    disque(f, pts[0]!, r + 2 * k, SOMBRE);
    disque(f, pts[0]!, r, a.trait);
    if (m.style === 'poignee') disque(f, pts[0]!, r * 0.42, teinte('#8f5a1e', 1));
    if (m.style === 'poigneeActive') disque(f, pts[0]!, r * 0.42, CREME);
    return;
  }
  const ferme = !!m.ferme && pts.length > 2;
  if (ferme && a.fond) surface(f, pts, a.fond, PLEIN);
  if (ferme && a.hachure) surface(f, pts, a.hachure, HACHURE);
  const demi = (a.ep * k) / 2;
  trajet(f, pts, ferme, demi + (m.style === 'aimant' ? 0.7 : 1.3) * k, m.style === 'aimant' ? teinte('#1a1012', 0.4) : SOMBRE);
  // La sélection garde un filet continu sous ses tirets qui glissent lentement.
  if (m.style === 'selection') trajet(f, pts, ferme, demi, teinte('#fff3d2', 0.55));
  trajet(f, pts, ferme, demi, a.trait, a.tiret * k);
}

/** Centre de l'étiquette d'une marque, en pixels : au-dessus d'un point ou d'une forme, à côté d'une ligne. */
export function placeTexte(m: Marque, pts: readonly Vec[], k: number): Vec {
  if (pts.length === 2 || (pts.length > 2 && !m.ferme)) {
    const i = Math.floor((pts.length - 1) / 2);
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // Toujours du côté haut de la ligne, ou à droite si elle est verticale.
    let n = { x: (b.y - a.y) / l, y: -(b.x - a.x) / l };
    if (n.y > 0.05 || (Math.abs(n.y) <= 0.05 && n.x < 0)) n = { x: -n.x, y: -n.y };
    const d = (16 + 14 * Math.abs(n.x)) * k;
    return { x: (a.x + b.x) / 2 + n.x * d, y: (a.y + b.y) / 2 + n.y * d };
  }
  const x = (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2;
  return { x, y: Math.min(...pts.map((p) => p.y)) - (pts.length === 1 ? 28 : 18) * k };
}

/** Étiquette de mesure prête à coller : crème sur encre, lisible à toute heure. */
export function peindreTexte(texte: string, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const police = `600 ${13 * k}px "Palatino Linotype", Palatino, Georgia, serif`;
  ctx.font = police;
  c.width = Math.ceil(ctx.measureText(texte).width + 16 * k);
  c.height = Math.ceil(23 * k);
  ctx.font = police;
  ctx.beginPath();
  ctx.roundRect(0.5 * k, 0.5 * k, c.width - k, c.height - k, 6 * k);
  ctx.fillStyle = 'rgba(31,22,20,0.86)';
  ctx.fill();
  ctx.lineWidth = k;
  ctx.strokeStyle = 'rgba(240,192,74,0.55)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3d2';
  ctx.fillText(texte, c.width / 2, c.height / 2 + k);
  return c;
}
