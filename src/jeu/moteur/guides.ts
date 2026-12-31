import type { Vec } from '../../rendu/contrat';
import { lireCouleur } from '../../rendu/palette';
import type { Boite } from '../../rendu/formes';
import { TEINTES } from '../../simulation/donnees/lignee';
import type { EtatJeu, Marque, StyleMarque, ZonePeinte } from '../contrat';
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
  const pris = z.couleur ? teinte(z.couleur, 1) : z.sens === 'ajout' ? OR : teinte('#9fc4d8', 1);
  for (const [cases, c, refus] of [[z.acceptees, pris, false], [z.refusees, ROUGE, true]] as const) {
    if (!cases.length) continue;
    const { plages, contour } = zoneDe(cases);
    for (const q of plages) {
      if (q.y > vue.y1 || q.y + 1 < vue.y0 || q.x0 > vue.x1 || q.x1 < vue.x0) continue;
      const a = versPx({ x: q.x0, y: q.y });
      const b = versPx({ x: q.x1, y: q.y + 1 });
      for (const [forme, force] of refus ? ([[PLEIN, 0.24], [HACHURE, 0.7]] as const) : z.hachures ? ([[HACHURE, 0.75]] as const) : ([[PLEIN, 0.38]] as const)) {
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

const ROUGE_ET_OR = ['#c8322a', '#f2bf49'] as const;
/** Les couleurs du joueur, s'il les a choisies : l'étoffe, puis son bord. */
export const couleursDuFanion = (etat: EtatJeu): readonly [string, string] => { const c = etat.simulation?.lignee?.couleurs; return c ? [TEINTES[c.a].teinte, TEINTES[c.b].teinte] : ROUGE_ET_OR; };
/** Petit fanion rouge et or planté en `p` (pixels de canevas), de hauteur `h` : le joueur est sous ce toit. */
export function peindreFanion(f: Plume, p: Vec, h: number, ambiance: readonly [number, number, number], couleurs: readonly [string, string] = ROUGE_ET_OR): void {
  // La nuit l'assombrit, sans jamais l'éteindre.
  const c = (hex: string, a = 1): Rvba => {
    const [r, v, b, o] = teinte(hex, a);
    return [r * Math.max(0.55, ambiance[0]), v * Math.max(0.55, ambiance[1]), b * Math.max(0.55, ambiance[2]), o];
  };
  const en = (x: number, y: number): Vec => ({ x: p.x + x * h, y: p.y + y * h });
  const forme = (d: number): Vec[] => etoffeFanion(en, d);
  // Ombre sur le toit, hampe, étoffe bordée d'or, pomme dorée.
  ligne(f, en(0, 0), en(0.42, 0.2), 0.05 * h, [0.08, 0.05, 0.08, 0.35]);
  ligne(f, en(0, 0.03), en(0, -1.02), 0.065 * h, c('#24160f'));
  ligne(f, en(0, 0), en(0, -1), 0.035 * h, c('#a8743c'));
  const [bord, or, rouge] = [forme(0.06), forme(0.025), forme(-0.045)];
  for (const [q, teinteQ] of [[bord, c('#24160f')], [or, c(couleurs[1])], [rouge, c(couleurs[0])]] as const) {
    // Deux moitiés convexes : la queue du fanion est fendue.
    remplirForme(f, [q[0]!, q[1]!, q[2]!, q[3]!], teinteQ);
    remplirForme(f, [q[0]!, q[3]!, q[4]!, q[5]!, q[6]!], teinteQ);
  }
  disque(f, en(0, -1.05), 0.085 * h, c('#24160f'));
  disque(f, en(0, -1.05), 0.055 * h, c('#ffd76a'));
}

/** Contour de l'étoffe, élargi de `d`. */
const etoffeFanion = (en: (x: number, y: number) => Vec, d: number): Vec[] => [en(0.02 - d, -0.95 - d), en(0.42, -0.9 - d), en(0.8 + d * 2.4, -0.98 - d), en(0.62 + d, -0.72), en(0.8 + d * 2.4, -0.46 + d), en(0.42, -0.42 + d), en(0.02 - d, -0.44 + d)];

/** Le même fanion sur un canevas ordinaire, pour le mode de secours. */
export function dessinerFanion(ctx: CanvasRenderingContext2D, p: Vec, h: number, couleurs: readonly [string, string] = ROUGE_ET_OR): void {
  const en = (x: number, y: number): Vec => ({ x: p.x + x * h, y: p.y + y * h });
  const trait = (a: Vec, b: Vec, ep: number, couleur: string): void => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = ep;
    ctx.strokeStyle = couleur;
    ctx.stroke();
  };
  const plein = (pts: readonly Vec[], couleur: string): void => {
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.fillStyle = couleur;
    ctx.fill();
  };
  const pomme = (r: number, couleur: string): void => {
    const c = en(0, -1.05);
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * h, 0, 7);
    ctx.fillStyle = couleur;
    ctx.fill();
  };
  trait(en(0, 0), en(0.42, 0.2), 0.1 * h, 'rgba(20,13,20,0.35)');
  trait(en(0, 0.03), en(0, -1.02), 0.13 * h, '#24160f');
  trait(en(0, 0), en(0, -1), 0.07 * h, '#a8743c');
  for (const [d, couleur] of [[0.06, '#24160f'], [0.025, couleurs[1]], [-0.045, couleurs[0]]] as const) plein(etoffeFanion(en, d), couleur);
  pomme(0.085, '#24160f');
  pomme(0.055, '#ffd76a');
}

/** Un besoin, ou une plainte (salaire, logis) d'une personne à la solde du joueur. */
export type BesoinMontre = 'faim' | 'soif' | 'froid' | 'sommeil' | 'repos' | 'plainte';
/** Ce qu'il faut montrer au-dessus de quelqu'un : son besoin d'abord, sa plainte ensuite. */
export const signeMontre = (g: { signe?: { besoin: BesoinMontre; grave: boolean }; contrat?: { plainte?: string } }): { besoin: BesoinMontre; grave: boolean } | undefined => g.signe ?? (g.contrat?.plainte ? { besoin: 'plainte', grave: false } : undefined);

/** Signe d'un besoin : une bulle de parchemin (vermillon si c'est grave) et son dessin. `r` : demi-taille (px CSS), `k` : densité. */
export function peindreSigne(besoin: BesoinMontre, grave: boolean, r: number, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(2 * r * k);
  c.height = Math.ceil((2 * r + 4) * k);
  const x = c.getContext('2d')!;
  x.scale(k, k);
  x.translate(r, r);
  x.lineJoin = x.lineCap = 'round';
  // La bulle et sa pointe.
  const R = r - 2;
  x.beginPath();
  x.arc(0, 0, R, 0.5 * Math.PI + 0.35, 2.5 * Math.PI - 0.35);
  x.lineTo(0, R + 4.5);
  x.closePath();
  x.fillStyle = grave ? '#d8452f' : '#f6e8c3';
  x.strokeStyle = '#2b1a12';
  x.lineWidth = 2.4;
  x.stroke();
  x.fill();
  x.beginPath();
  x.arc(0, 0, R - 1.6, 0, 7);
  x.strokeStyle = grave ? '#ffd9a0' : '#d9b979';
  x.lineWidth = 0.9;
  x.stroke();
  const encre = grave ? '#fff4d8' : '#4a2f1f';
  x.strokeStyle = x.fillStyle = encre;
  x.lineWidth = 1.7;
  switch (besoin) {
    case 'plainte':
      x.lineWidth = 2.8;
      x.beginPath();
      x.moveTo(0, -5.6);
      x.lineTo(0, 1.4);
      x.moveTo(0, 5.4);
      x.lineTo(0, 5.5);
      x.stroke();
      break;
    case 'faim': {
      // Une écuelle et sa cuillère.
      x.beginPath();
      x.arc(0, 0.5, 6, 0, Math.PI);
      x.closePath();
      x.fill();
      x.beginPath();
      x.moveTo(-7, 0.5);
      x.lineTo(7, 0.5);
      x.moveTo(1.5, -0.5);
      x.lineTo(5.2, -6);
      x.moveTo(-2.6, -2.2);
      x.quadraticCurveTo(-4.2, -4, -2.6, -6);
      x.stroke();
      break;
    }
    case 'soif':
      // Un gobelet, et la goutte qui y tombe.
      x.beginPath();
      x.moveTo(-5.6, -0.8);
      x.lineTo(5.6, -0.8);
      x.lineTo(4, 7);
      x.lineTo(-4, 7);
      x.closePath();
      x.fill();
      x.beginPath();
      x.moveTo(0, -9);
      x.bezierCurveTo(1.2, -6.8, 2.7, -6, 2.7, -4.6);
      x.arc(0, -4.6, 2.7, 0, Math.PI);
      x.bezierCurveTo(-2.7, -6, -1.2, -6.8, 0, -9);
      x.fillStyle = grave ? '#ffffff' : '#2f7fb8';
      x.fill();
      break;
    case 'froid':
      x.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 2 * Math.PI + Math.PI / 6;
        const [u, v] = [Math.cos(a), Math.sin(a)];
        x.moveTo(0, 0);
        x.lineTo(u * 7, v * 7);
        for (const s of [-0.75, 0.75]) {
          x.moveTo(u * 4.2, v * 4.2);
          x.lineTo(u * 4.2 + Math.cos(a + s) * 2.8, v * 4.2 + Math.sin(a + s) * 2.8);
        }
      }
      x.lineWidth = 1.4;
      x.strokeStyle = grave ? '#ffffff' : '#2f6f9c';
      x.stroke();
      break;
    case 'sommeil':
      // Un croissant de lune.
      x.beginPath();
      x.arc(-0.6, 0, 6.2, 0.75, 5.1);
      x.quadraticCurveTo(-3.6, 0.6, 3.9, 4.2);
      x.closePath();
      x.fillStyle = grave ? '#fff4d8' : '#4d4a86';
      x.fill();
      x.beginPath();
      x.arc(4.6, -2.6, 1.1, 0, 7);
      x.fill();
      break;
    case 'repos':
      // Une goutte de sueur.
      x.beginPath();
      x.moveTo(0, -7);
      x.bezierCurveTo(1.8, -3.2, 5, -0.6, 5, 2.2);
      x.arc(0, 2.2, 5, 0, Math.PI);
      x.bezierCurveTo(-5, -0.6, -1.8, -3.2, 0, -7);
      x.fillStyle = grave ? '#ffffff' : '#3f86b8';
      x.fill();
      break;
  }
  return c;
}
