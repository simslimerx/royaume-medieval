import { SOLS } from '../../donnees/materiaux';
import { hacher } from '../alea';
import { creerCanevas } from '../canevas';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, polygoneEncre, polyligneEncre, remplir } from '../encre';
import { type Boite, aire, boite, ovale, rectangle } from '../formes';
import { filet } from '../meubles/outils';
import { touffes } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { herbe, planches, terreBattue } from '../textures';
import { ombreContact, ombreInterne } from '../volume';
import { materiauMur } from './murs';

/**
 * L'usure d'une maison, vue d'en haut, de patinée (1) à ruine (4) : ce que l'eau fait aux sols et aux murs. Les mêmes plaies s'agrandissent d'un âge à
 * l'autre, chaque matière à sa façon ; la mousse et l'herbe ne poussent que dans les joints et les fentes ; le lierre suit la face du mur. Une maison
 * neuve ne passe jamais par ici. Départ : la maquette acceptée par le créateur (`docs/maquettes/maisons-etages/`).
 */
type Ctx = CanvasRenderingContext2D;
/** 1 patinée, 2 usée, 3 délabrée, 4 en ruine. */
export type AgeMurs = 1 | 2 | 3 | 4;
type Matiere = 'torchis' | 'bois' | 'colombages' | 'pierre' | 'marbre';
type Sol = 'terre_battue' | 'bois' | 'pierre' | 'marbre';
/** La brique et la pierre de taille vieillissent comme la pierre, à leurs teintes. */
const matiereDuMur = (mur: string): Matiere => (mur === 'torchis' || mur === 'bois' || mur === 'colombages' || mur === 'marbre' ? mur : 'pierre');
const PLANCHERS: ReadonlySet<string> = new Set(['planches', 'parquet', 'panneaux', 'marqueterie', 'marqueterie_doree']);
/** Comment s'use ce sol : chaque texture du jeu suit l'une des quatre façons. */
function faconDuSol(sol: string): Sol {
  const t: string = SOLS[sol]?.texture ?? 'terre';
  return t === 'terre' || t === 'gravier' ? 'terre_battue' : PLANCHERS.has(t) ? 'bois' : t === 'marbre' || t === 'marbres' || t === 'mosaique' ? 'marbre' : 'pierre';
}

const rayonne = (a: number, r: number): Vec => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
const voile = (c: Ctx, x: number, y: number, r: number, teinte: string, force: number): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(teinte, force)); g.addColorStop(0.6, alpha(teinte, force * 0.7)); g.addColorStop(1, alpha(teinte, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
/** Une herbe vue d'en haut, avec le pinceau des herbes folles du jeu : de longs brins en éventail. */
export function rosette(c: Ctx, x: number, y: number, r: number, g: number, fleur = false): void {
  c.fillStyle = alpha('#1a1030', 0.22); c.beginPath(); c.ellipse(x + r * 0.15, y + r * 0.2, r * 0.8, r * 0.7, 0, 0, 7); c.fill();
  touffes(c, [{ x, y }, { x: x + r * 0.16, y: y - r * 0.1 }], r * 1.25, g, undefined, g % 4 ? undefined : '#8fa64a');
  if (fleur) { for (let i = 0; i < 6; i++) { const p = rayonne(i * 1.047, r * 0.15); remplir(c, ovale(x + p.x, y + p.y, r * 0.1, r * 0.1, 1, 0, 0, 10), g % 2 ? '#f6f0dc' : '#e9c23c'); } remplir(c, ovale(x, y, r * 0.08, r * 0.08, 1, 0, 0, 10), '#c97f22'); }
}
/** Une croûte de lichen : des lobes serrés, plus clairs au bord. */
export function lichen(c: Ctx, x: number, y: number, r: number, g: number): void {
  const t = ['#b9c08a', '#d2a94e', '#a7b3a0', '#c6cba4'][g % 4]!;
  for (let i = 0; i < 16; i++) { const p = rayonne(hacher(g, i) * 6.283, r * Math.sqrt(hacher(g, i, 2))); remplir(c, ovale(x + p.x, y + p.y, r * 0.3, r * 0.27, i + g, 0.25, 0, 12), alpha(i % 3 ? t : eclaircir(t, 0.2), 0.62)); }
  for (let i = 0; i < 12; i++) { const p = rayonne((i / 12) * 6.283 + g, r * (0.85 + 0.25 * hacher(g, i, 3))); remplir(c, ovale(x + p.x, y + p.y, r * 0.17, r * 0.15, i, 0.2, 0, 10), alpha(eclaircir(t, 0.25), 0.75)); }
  for (let i = 0; i < 5; i++) { const p = rayonne(hacher(g, i, 7) * 6.283, r * 0.5 * hacher(g, i, 8)); remplir(c, ovale(x + p.x, y + p.y, r * 0.06, r * 0.06, 1, 0, 0, 8), alpha(assombrir(t, 0.5), 0.6)); }
}
function mousse(c: Ctx, x: number, y: number, r: number, g: number): void { for (let i = 0; i < 12; i++) { const p = rayonne(hacher(g, i) * 6.283, r * Math.sqrt(hacher(g, i, 2))); remplir(c, ovale(x + p.x, y + p.y, r * 0.34, r * 0.3, i, 0.2, 0, 10), ['#4f7030', '#6c8f3c', '#87a84c'][i % 3]!); } }
/** Des champignons vus d'en haut : des chapeaux ronds. */
function champignons(c: Ctx, x: number, y: number, r: number, g: number): void { for (let i = 0; i < 5; i++) { const p = rayonne(hacher(g, i) * 6.283, r * 1.5 * hacher(g, i, 2)); const s = r * (0.45 + 0.5 * hacher(g, i, 3)); const q = ovale(x + p.x, y + p.y, s, s * 0.94, i, 0.06, 0, 18); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, ['#e2cfa4', '#c99a5e', '#efe3c8'][i % 3]!, { ep: TRAIT.fin, graine: i }); remplir(c, ovale(x + p.x - s * 0.15, y + p.y - s * 0.18, s * 0.45, s * 0.35, 1, 0, 0, 12), alpha('#fff8e4', 0.6)); } }
/** Une fente qui se ramifie. */
function fente(c: Ctx, x: number, y: number, l: number, a: number, g: number, ep: number, teinte = '#2a1c16'): void {
  const q: Vec[] = [{ x, y }]; let b = a;
  for (let i = 1; i < 7; i++) { b += (hacher(g, i) - 0.5) * 0.9; const d = q[i - 1]!; q.push({ x: d.x + (Math.cos(b) * l) / 6, y: d.y + (Math.sin(b) * l) / 6 }); }
  polyligneEncre(c, q, { couleur: teinte, ep, graine: g });
  if (l > 0.35) { fente(c, q[2]!.x, q[2]!.y, l * 0.5, a + 0.9, g + 5, ep * 0.7, teinte); fente(c, q[4]!.x, q[4]!.y, l * 0.42, a - 0.8, g + 9, ep * 0.7, teinte); }
}
function flaque(c: Ctx, x: number, y: number, r: number, g: number): void { remplir(c, ovale(x, y, r * 1.25, r * 0.95, g, 0.14, 0, 34), alpha('#2b2018', 0.35)); const q = ovale(x, y, r, r * 0.7, g, 0.14, 0, 34); remplir(c, q, alpha('#7f9ba6', 0.75)); filet(c, [{ x: x - r * 0.5, y: y - r * 0.3 }, { x: x - r * 0.1, y: y - r * 0.42 }, { x: x + r * 0.3, y: y - r * 0.36 }], alpha('#ffffff', 0.5), 0.02); contourEncre(c, q, { ep: TRAIT.detail, graine: g }); }

/** L'image qu'on relit pour trouver les creux : la même chose peinte à part, une fois, à cette échelle (pixels par mètre). */
const FIN = 48;
const PLANS_GARDES = 24;
const releves = new Map<string, { lit(x: number, y: number): number; b: Boite } | null>();
/**
 * Où sont les creux (joints, fentes) : on relit la même surface peinte à part, et l'on garde les points plus sombres que leurs deux voisins. Le dessin ne
 * dépend ainsi ni de l'heure, ni de l'échelle, ni de la place de la maison. Sans canevas (essais) : aucun creux.
 */
function creux(cle: string, b: Boite, peindre: (c: Ctx) => void, essais: readonly Vec[]): Vec[] {
  let r = releves.get(cle);
  if (r === undefined) {
    try {
      const [l, h] = [Math.ceil((b.x1 - b.x0) * FIN), Math.ceil((b.y1 - b.y0) * FIN)];
      const c = creerCanevas(l, h).getContext('2d', { willReadFrequently: true })!;
      c.setTransform(FIN, 0, 0, FIN, -b.x0 * FIN, -b.y0 * FIN);
      c.lineJoin = c.lineCap = 'round';
      peindre(c);
      const d = c.getImageData(0, 0, l, h).data;
      r = { b, lit: (x, y) => { if (x < 0 || y < 0 || x >= l || y >= h) return 0; const i = (y * l + x) * 4; return d[i]! * 0.3 + d[i + 1]! * 0.6 + d[i + 2]! * 0.1; } };
    } catch { r = null; }
    if (releves.size >= PLANS_GARDES) releves.delete(releves.keys().next().value!);
    releves.set(cle, r);
  }
  if (!r) return [];
  const { lit } = r;
  const e = Math.round(0.055 * FIN);
  const force = (x: number, y: number): number => { const v = lit(x, y); return Math.max(Math.min(lit(x - e, y), lit(x + e, y)) - v, Math.min(lit(x, y - e), lit(x, y + e)) - v, Math.min(lit(x - e, y - e), lit(x + e, y + e)) - v, Math.min(lit(x - e, y + e), lit(x + e, y - e)) - v); };
  const res: Vec[] = [];
  for (const q of essais) {
    // Du point tiré au hasard, on glisse jusqu'au creux le plus net des environs.
    const [cx, cy] = [Math.round((q.x - b.x0) * FIN), Math.round((q.y - b.y0) * FIN)];
    let mieux = 16;
    let la: Vec | null = null;
    for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) { const f = force(cx + u, cy + v); if (f > mieux) { mieux = f; la = { x: (cx + u) / FIN + b.x0, y: (cy + v) / FIN + b.y0 }; } }
    if (la) res.push(la);
  }
  return res;
}
/** La mousse qui remplit un creux : de petites boules serrées, pas plus larges que le joint. */
const filMousse = (c: Ctx, lieux: readonly Vec[], r: number): void => { lieux.forEach((q, i) => remplir(c, ovale(q.x + 0.006, q.y + 0.01, r * 1.25, r * 1.1, i, 0.2, 0, 9), alpha('#1a1030', 0.3))); lieux.forEach((q, i) => remplir(c, ovale(q.x, q.y, r * (0.7 + 0.5 * hacher(i, 140)), r * (0.65 + 0.4 * hacher(i, 141)), i, 0.2, 0, 9), ['#4f7030', '#66893a', '#82a448'][i % 3]!)); };
/** Une herbe qui sort d'un creux : petite, et toujours plantée dedans. */
const herbes = (c: Ctx, lieux: readonly Vec[], n: number, r: number, fleurs: boolean): void => { for (let i = 0; i < Math.min(n, lieux.length); i++) { const q = lieux[Math.floor((i * lieux.length) / n)]!; rosette(c, q.x, q.y, r * (0.75 + 0.5 * hacher(i, 142)), i, fleurs && i % 6 === 0); } };
/** Le lierre vu d'en haut : il grimpe sur la face du mur, on ne voit donc qu'une bande serrée à son pied, et quelques tiges qui passent sur le dessus. */
export function lierreMur(c: Ctx, tour: (u: number, d?: number) => Vec, u0: number, long: number, age: number, g: number, face: number, perimetre: number): void {
  const n = Math.round((long * perimetre * 300) / 18 * (0.6 + 0.2 * age)); const feuille = (p: Vec, s: number, i: number): void => { const a = hacher(g, i, 7) * 6.283; const q = Array.from({ length: 10 }, (_, j) => { const w = a + (j / 10) * 6.283; const k = s * (j % 2 ? 0.72 : 1); return { x: p.x + Math.cos(w) * k, y: p.y + Math.sin(w) * k * 0.9 }; }); polygoneEncre(c, q, ['#3f6a2a', '#54803a', '#6c9a44', '#4a7432'][i % 4]!, { ep: 0.01, graine: i }); };
  for (let i = 0; i < n; i++) { const p = tour(u0 + (hacher(g, i) - 0.5) * long, face + 0.03 + 0.07 * hacher(g, i, 2)); c.fillStyle = alpha('#1a1030', 0.22); c.beginPath(); c.arc(p.x + 0.03, p.y + 0.05, 0.06, 0, 7); c.fill(); }
  for (let i = 0; i < n; i++) { const e = hacher(g, i) - 0.5; const d = face - 0.01 + (0.035 + 0.05 * (1 - 4 * e * e)) * hacher(g, i, 2); feuille(tour(u0 + e * long, d), 0.032 + 0.016 * hacher(g, i, 3), i); }
  // Une tige tous les trente centimètres passe par-dessus.
  for (let t = 0; t < Math.max(1, Math.round((long * perimetre * 45) / 18)); t++) { const u = u0 + (hacher(g, t, 11) - 0.5) * long * 0.85; const haut = 0.1 + 0.16 * hacher(g, t, 12) * Math.min(1, age / 3); const q = Array.from({ length: 6 }, (_, j) => tour(u + (hacher(g, t, j + 13) - 0.5) * (0.072 / perimetre), face - (haut * j) / 5)); filet(c, q, '#4a3a22', 0.014); q.slice(1).forEach((p, j) => feuille({ x: p.x + (hacher(t, j, 15) - 0.5) * 0.03, y: p.y + (hacher(t, j, 16) - 0.5) * 0.03 }, 0.036 - 0.003 * j, t * 9 + j)); }
}

/** Le sol d'une pièce : tout part des deux endroits où le toit perce. `n` : combien de fois plus grande qu'une petite pièce ; `g` : sa graine. */
function userLeSol(c: Ctx, sol: Sol, age: AgeMurs, b: Boite, n: number, g: number, creuser: (essais: readonly Vec[]) => Vec[]): void {
  const [x0, y0, L, H] = [b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0];
  const eaux: readonly Vec[] = [{ x: x0 + L * 0.66, y: y0 + H * 0.36 }, { x: x0 + L * 0.3, y: y0 + H * 0.74 }];
  const la = (i: number, k: number): Vec => ({ x: x0 + 0.25 + hacher(g, i, k) * (L - 0.5), y: y0 + 0.25 + hacher(g, i, k + 1) * (H - 0.5) });
  /** Près de l'eau d'abord, partout ensuite. */
  const mouille = (i: number, k: number): Vec => { const e = eaux[i % 2]!; const p = rayonne(hacher(g, i, k) * 6.283, (0.25 + 0.5 * age) * Math.sqrt(hacher(g, i, k + 1))); return { x: Math.max(x0 + 0.15, Math.min(x0 + L - 0.15, e.x + p.x)), y: Math.max(y0 + 0.15, Math.min(y0 + H - 0.15, e.y + p.y)) }; };
  for (const e of eaux) voile(c, e.x, e.y, 0.5 + 0.35 * age, '#2b1d14', 0.16 + 0.06 * age);
  if (sol === 'terre_battue') {
    for (let i = 0; i < age * 5 * n; i++) { const p = la(i, 10); fente(c, p.x, p.y, 0.5, hacher(i, 12) * 6.28, i, 0.014, alpha('#3a2716', 0.7)); }
    if (age > 2) for (let i = 0; i < (age === 3 ? 7 : 20) * n; i++) { const p = age === 3 ? mouille(i, 20) : la(i, 20); const z = ovale(p.x, p.y, 0.62, 0.48, i, 0.25, 0, 26); c.save(); c.beginPath(); z.forEach((q) => c.lineTo(q.x, q.y)); c.clip(); c.globalAlpha = 0.85; herbe(c, z, { graine: i, teinte: PALETTE.herbe }); c.restore(); }
    if (age > 1) eaux.slice(0, age > 2 ? 2 : 1).forEach((e, i) => flaque(c, e.x, e.y, 0.24 + 0.07 * age, i + 3));
    for (let i = 0; i < [0, 7, 17, 30, 48][age]! * n; i++) { const p = i % 3 ? mouille(i, 30) : la(i, 30); rosette(c, p.x, p.y, 0.06 + 0.035 * age + 0.05 * hacher(i, 33), i, age > 2 && i % 5 === 0); }
  } else if (sol === 'bois') {
    c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = alpha('#808080', 0.24 * age); c.fillRect(x0, y0, L, H); c.restore();
    c.fillStyle = alpha('#55504a', 0.06 * age); c.fillRect(x0, y0, L, H);
    if (age > 1) for (let i = 0; i < age * 9 * n; i++) { const p = la(i, 40); const l = 0.4 + 0.7 * hacher(i, 42); filet(c, [{ x: p.x, y: p.y }, { x: p.x + l * 0.5, y: p.y + 0.012 }, { x: p.x + l, y: p.y - 0.006 }], alpha('#1d120c', 0.85), 0.014 + 0.005 * age); }
    if (age > 2) eaux.forEach((e, k) => {
      // Là où l'eau tombe, les planches cèdent : on voit la terre et les solives.
      const rangs = age === 3 ? 4 : 7;
      for (let j = 0; j < rangs; j++) {
        const y = e.y + (j - (rangs - 1) / 2) * 0.2; const l = (age === 3 ? 0.5 : 1) * (0.7 + 0.8 * hacher(j, k, 50)) * (1.15 - Math.abs(j - (rangs - 1) / 2) / rangs); const x = e.x + (hacher(j, k, 51) - 0.5) * 0.4;
        const q = [{ x: x - l, y: y - 0.1 }, { x: x + l * 0.9, y: y - 0.1 }, { x: x + l * 0.98, y: y - 0.04 }, { x: x + l * 0.84, y }, { x: x + l, y: y + 0.05 }, { x: x + l * 0.88, y: y + 0.1 }, { x: x - l * 0.9, y: y + 0.1 }, { x: x - l * 1.02, y: y + 0.03 }, { x: x - l * 0.86, y: y - 0.03 }];
        remplir(c, q, '#2a1b12'); ombreInterne(c, q, 0.08, 0.6);
      }
      for (const s of [-0.55, 0.15, 0.85]) { const q = rectangle(e.x + s * (age === 3 ? 0.6 : 1), e.y, 0.13, rangs * 0.2); c.save(); c.globalAlpha = 0.8; planches(c, q, { angle: Math.PI / 2, teinte: '#4a3426', largeur: 0.13, longueur: 2, graine: k }); c.restore(); contourEncre(c, q, { ep: TRAIT.detail, graine: k }); }
      for (let j = 0; j < 3; j++) { const q = rectangle(e.x + (hacher(j, k, 55) - 0.5) * 1.5, e.y + (hacher(j, k, 56) - 0.5) * 1.1, 0.75, 0.16, (hacher(j, k, 57) - 0.5) * 1.8); ombreContact(c, q, 0.07, 0.5); planches(c, q, { angle: (hacher(j, k, 57) - 0.5) * 1.8, teinte: '#8a7a68', largeur: 0.16, longueur: 2, graine: j, usure: 0.9 }); contourEncre(c, q, { ep: TRAIT.fin, graine: j }); }
    });
    for (let i = 0; i < [0, 0, 4, 7, 9][age]! * n; i++) { const p = mouille(i, 60); champignons(c, p.x, p.y, 0.065, i); }
    for (let i = 0; i < [0, 0, 0, 6, 26][age]! * n; i++) { const p = mouille(i, 70); rosette(c, p.x, p.y, 0.14 + 0.08 * hacher(i, 72), i, i % 6 === 0); }
  } else if (sol === 'pierre') {
    // Le lichen reste sur la pierre, en petites croûtes discrètes ; tout ce qui est vert pousse dans les joints et les fentes.
    for (let i = 0; i < [0, 4, 6, 7, 7][age]! * n; i++) { const p = i % 2 ? la(i, 80) : mouille(i, 80); c.save(); c.globalAlpha = 0.55; lichen(c, p.x, p.y, 0.05 + 0.012 * age, i); c.restore(); }
    if (age > 2) for (let i = 0; i < age * 3 * n; i++) { const p = mouille(i, 84); fente(c, p.x, p.y, 0.8, hacher(i, 86) * 6.28, i, 0.026); }
    const joints = creuser(Array.from({ length: Math.round([0, 300, 1400, 2700, 4200][age]! * n) }, (_, i) => (i % 4 ? mouille(i, 90) : la(i, 90))));
    filMousse(c, joints, 0.013 + 0.0035 * age);
    herbes(c, joints, Math.round([0, 3, 12, 26, 48][age]! * n), 0.05 + 0.024 * age, age > 2);
  } else {
    c.fillStyle = alpha('#a08a52', 0.09 * age); c.fillRect(x0, y0, L, H); c.fillStyle = alpha('#6a655c', 0.05 * age); c.fillRect(x0, y0, L, H);
    for (let i = 0; i < age * 3 * n; i++) { const p = mouille(i, 100); voile(c, p.x, p.y, 0.3, age > 1 && i % 2 ? '#1c1816' : '#8a6a2c', 0.22 + 0.07 * age); }
    if (age > 1) for (let i = 0; i < [0, 0, 8, 18, 26][age]! * n; i++) { const p = i % 3 ? mouille(i, 104) : la(i, 104); fente(c, p.x, p.y, 0.5 + 0.22 * age, hacher(i, 106) * 6.28, i, 0.01 + 0.005 * age, '#3a2f2e'); }
    if (age > 2) for (let i = 0; i < (age === 3 ? 4 : 9) * n; i++) { const p = mouille(i, 110); const trou = ovale(p.x, p.y, 0.24, 0.2, i, 0.3, 0, 8); remplir(c, trou, '#6b563c'); ombreInterne(c, trou, 0.05, 0.6); contourEncre(c, trou, { ep: TRAIT.fin, graine: i }); for (let j = 0; j < 5; j++) { const d = rayonne(hacher(i, j, 112) * 6.283, 0.3 * hacher(i, j, 113)); const q = ovale(p.x + d.x, p.y + d.y, 0.05 + 0.07 * hacher(i, j, 114), 0.05 + 0.04 * hacher(i, j, 115), i * 7 + j, 0.35, 0, 6); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, j % 2 ? '#ece6da' : '#d8cfbd', { ep: TRAIT.fin, graine: j }); } }
    const fentes = creuser(Array.from({ length: Math.round([0, 0, 600, 1500, 3000][age]! * n) }, (_, i) => (i % 4 ? mouille(i, 118) : la(i, 118))));
    filMousse(c, fentes, 0.011 + 0.003 * age);
    herbes(c, fentes, Math.round([0, 0, 5, 16, 38][age]! * n), 0.045 + 0.024 * age, age > 2);
  }
}

/** Une motte de terre à bâtir : anguleuse, une face au jour, un brin de paille pris dedans. */
export function motte(c: Ctx, x: number, y: number, r: number, g: number, enduit = false): void {
  const n = 7; const q = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + hacher(g, i) * 0.5; const k = r * (0.72 + 0.4 * hacher(g, i, 2)); return { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k * 0.82 }; });
  const t = [TERRE, '#96723f', '#b18c58'][g % 3]!; ombreContact(c, q, 0.045, 0.55); remplir(c, q, t);
  const face = q.map((p) => ({ x: x + (p.x - x) * 0.66 - r * 0.1, y: y + (p.y - y) * 0.62 - r * 0.13 })); remplir(c, face, enduit && g % 2 ? '#e2d3b0' : eclaircir(t, 0.16));
  if (r > 0.05) { const a = hacher(g, 9) * 3.14; for (const d of [-0.2, 0.25]) filet(c, [{ x: x - Math.cos(a) * r * 0.5 + d * r, y: y - Math.sin(a) * r * 0.5 }, { x: x + Math.cos(a) * r * 0.55 + d * r, y: y + Math.sin(a) * r * 0.45 }], '#dcbf7a', 0.008); }
  contourEncre(c, q, { ep: 0.016, graine: g });
}
const TERRE = '#a37d4b';
/** La terre du mur, délavée par la pluie et tombée à son pied : une seule coulée, haute contre le mur et mince au bord, avec ses mottes, sa paille et ses craquelures. */
function eboulis(c: Ctx, l: number, degre: number, s: number, g: number, enduit: boolean): void {
  const E = degre === 3 ? 0.1 : 0.17; const N = Math.max(8, Math.round(l * 11)); const large = 0.07 + 0.085 * degre;
  const bout = (u: number): number => Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 3.2));
  const ligne = (k: number, gr: number): Vec[] => Array.from({ length: N + 1 }, (_, i) => { const u = i / N; const w = large * k * bout(u) * (0.66 + 0.34 * Math.sin(u * 9 + g * 1.7 + s) * Math.sin(u * 4.3 + g) + 0.36 * hacher(g, i, gr + s)); return { x: (u - 0.5) * (l + 0.2), y: s * (E + w) }; });
  const q = [...ligne(1, 21), { x: l / 2 + 0.06, y: s * E }, { x: -l / 2 - 0.06, y: s * E }];
  ombreContact(c, q, 0.08, 0.5); terreBattue(c, q, { teinte: TERRE, graine: g + 3 });
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.clip();
  // Trois paliers, de plus en plus hauts vers le mur : c'est ce qui donne l'épaisseur.
  for (const [k, t, f] of [[0.68, eclaircir(TERRE, 0.1), 0.55], [0.38, eclaircir(TERRE, 0.2), 0.5]] as const) { const z = [...ligne(k, 27), { x: l / 2, y: s * (E - 0.05) }, { x: -l / 2, y: s * (E - 0.05) }]; c.save(); c.translate(0.012, 0.02); remplir(c, z, alpha('#4a3018', 0.3)); c.restore(); remplir(c, z, alpha(t, f)); }
  const d = c.createLinearGradient(0, s * E, 0, s * (E + large * 1.5)); d.addColorStop(0, alpha('#3a2412', 0.34)); d.addColorStop(0.22, alpha('#3a2412', 0)); d.addColorStop(0.65, alpha('#3a2412', 0)); d.addColorStop(1, alpha('#3a2412', 0.42)); c.fillStyle = d; c.fillRect(-l, -1, 2 * l, 2);
  for (let i = 0; i < l * 16; i++) { const [x, y] = [(hacher(g, i, 31) - 0.5) * l, s * (E + large * hacher(g, i, 32 + s))]; const a = hacher(g, i, 33) * 3.14; const k = 0.025 + 0.03 * hacher(g, i, 34); filet(c, [{ x: x - Math.cos(a) * k, y: y - Math.sin(a) * k }, { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k }], i % 3 ? alpha('#e0c582', 0.85) : alpha('#5a3c1e', 0.6), 0.008); }
  for (let i = 0; i < l * 3; i++) fente(c, (hacher(g, i, 35) - 0.5) * l, s * E, 0.16, s * 1.57, i + g, 0.011, alpha('#3a2412', 0.8));
  c.restore();
  contourEncre(c, q.slice(0, N + 1), { ep: 0.018, graine: g });
  // Les mottes : les grosses dans la coulée, les petites qui ont roulé plus loin.
  for (let i = 0; i < l * (2 + degre * 2.5); i++) { const loin = hacher(g, i, 36 + s); motte(c, (hacher(g, i, 37 + s) - 0.5) * (l + 0.1), s * (E + large * (0.25 + 1.25 * loin)), (0.062 - 0.034 * loin) * (0.75 + 0.6 * hacher(g, i, 38)), g * 7 + i, enduit); }
}

/** Une plaie du mur, vue d'en haut, dans son propre repère : `l` le long du mur, l'épaisseur en travers. `degre` : 1 la peau tombe, 2 le cœur se voit, 3 il n'y a plus rien. */
function plaie(c: Ctx, m: Matiere, l: number, degre: number, g: number, teinte: string): void {
  const E = 0.2; const bord = (s: number): Vec[] => Array.from({ length: 6 }, (_, i) => ({ x: s * (l / 2 - 0.14 * hacher(g, i, s + 3)), y: -E + (i * 2 * E) / 5 }));
  const q = [...bord(-1), ...bord(1).reverse()];
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.save(); c.clip();
  if (degre === 3) { terreBattue(c, rectangle(0, 0, l + 0.2, 0.6), { teinte: m === 'torchis' || m === 'colombages' ? '#8a683c' : '#7d6a3f', graine: g }); }
  else if (m === 'bois') { remplir(c, q, '#1f140e'); }
  else if (m === 'pierre' || m === 'marbre') { remplir(c, q, '#4a4038'); }
  else remplir(c, q, '#5c452b');
  const n = Math.max(1, Math.round(l / 0.17));
  if (m === 'torchis' || m === 'colombages') {
    // Les piquets, et les branches tressées autour : d'en haut, une vague qui passe d'un côté puis de l'autre.
    const pieu = (i: number): Vec => ({ x: (i - (n - 1) / 2) * 0.17, y: 0 });
    if (degre < 3) for (const s of [-1, 1]) filet(c, Array.from({ length: n * 4 + 5 }, (_, i) => { const x = (i / 4 - n / 2 - 0.5) * 0.17; return { x, y: s * 0.065 * Math.cos((x / 0.17 - (n - 1) / 2) * Math.PI) }; }), PALETTE.encre, 0.05);
    if (degre < 3) for (const s of [-1, 1]) filet(c, Array.from({ length: n * 4 + 5 }, (_, i) => { const x = (i / 4 - n / 2 - 0.5) * 0.17; return { x, y: s * 0.065 * Math.cos((x / 0.17 - (n - 1) / 2) * Math.PI) }; }), s > 0 ? '#b08350' : '#94683a', 0.03);
    for (let i = 0; i < n; i++) if (degre < 3 || hacher(g, i, 5) > 0.55) { const p = pieu(i); polygoneEncre(c, ovale(p.x, p.y, 0.042, 0.042, i, 0.06, 0, 14), '#c39a66', { ep: TRAIT.fin, graine: i }); remplir(c, ovale(p.x, p.y, 0.018, 0.018, 1, 0, 0, 10), '#8a5f36'); }
    if (degre === 1) for (let i = 0; i < n; i++) { const x = (hacher(g, i, 6) - 0.5) * l; polygoneEncre(c, ovale(x, (hacher(g, i, 7) - 0.5) * 0.3, 0.11, 0.08, i, 0.25, 0, 9), teinte, { ep: TRAIT.detail, graine: i }); }
  } else if (m === 'bois') {
    if (degre < 3) for (const y of degre === 1 ? [-0.1, 0.1] : [0.07]) { const a = (hacher(g, 8, Math.round(y * 10)) - 0.5) * (degre === 1 ? 0.1 : 0.35); const z = rectangle((hacher(g, 9) - 0.5) * 0.15, y, l * (degre === 1 ? 1.1 : 0.7), 0.13, a); planches(c, z, { angle: a, teinte: '#8a7a68', largeur: 0.13, longueur: 2, graine: g, usure: 0.9 }); contourEncre(c, z, { ep: TRAIT.fin, graine: g }); }
    // Les bouts cassés, en échardes.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = -0.15 + i * 0.1; const x = s * l / 2; polygoneEncre(c, [{ x, y: y - 0.045 }, { x: x - s * (0.1 + 0.14 * hacher(g, i, s + 11)), y }, { x, y: y + 0.045 }], '#b39a78', { ep: TRAIT.detail, graine: i }); }
  } else for (let i = 0; i < n * (degre === 3 ? 1 : 2); i++) {
    const x = (i % n - (n - 1) / 2) * 0.17 + (hacher(g, i, 12) - 0.5) * 0.07; const y = (degre === 3 ? 0 : i < n ? -0.09 : 0.09) + (hacher(g, i, 13) - 0.5) * 0.08;
    const blanc = m === 'marbre' && hacher(g, i, 14) > 0.5; const r = degre === 3 ? 0.06 : 0.075; const z = ovale(x, y, r, r * 0.8, g + i, 0.2, hacher(g, i, 15) * 3, 8); ombreContact(c, z, 0.03, 0.5); polygoneEncre(c, z, blanc ? '#ebe5da' : ['#9a9186', '#857b70', '#aca294'][i % 3]!, { ep: TRAIT.fin, graine: i });
    if (degre > 1 && m === 'pierre' && i % 3 === 0) mousse(c, x, y, 0.045, i);
  }
  c.restore(); contourEncre(c, q, { ep: TRAIT.fin, graine: g }); c.restore();
  if (m === 'torchis' || (m === 'colombages' && degre > 1)) for (const s of [-1, 1]) eboulis(c, l, degre, s, g, m === 'colombages');
}
/** Le dessus du mur, avant qu'il perce : taches d'eau, joints creux, lichen, croûtes noires. `tour` : un point du mur, `u` de 0 à 1 ; `k` : combien de fois plus long qu'une petite maison. */
function ternirMur(c: Ctx, m: Matiere, age: AgeMurs, k: number, tour: Tour, creuser: (essais: readonly Vec[]) => Vec[]): void {
  const tache = m === 'marbre' ? '#8a6a2c' : m === 'pierre' ? '#3b3a2c' : '#33241a';
  for (let i = 0; i < age * 14 * k; i++) { const p = tour(hacher(i, 41), (hacher(i, 42) - 0.5) * 0.24); voile(c, p.x, p.y, 0.28, tache, 0.15 + 0.06 * age); }
  if (m === 'bois' || m === 'colombages') for (let i = 0; i < age * 22 * k; i++) { const p = tour(hacher(i, 43), (hacher(i, 44) - 0.5) * 0.3); const l = 0.12 + 0.2 * hacher(i, 45); filet(c, p.h ? [{ x: p.x - l, y: p.y }, { x: p.x + l, y: p.y + 0.01 }] : [{ x: p.x, y: p.y - l }, { x: p.x + 0.01, y: p.y + l }], alpha(i % 3 ? '#b9b0a2' : '#1d120c', i % 3 ? 0.35 : 0.7), 0.012); }
  if (m === 'pierre') for (let i = 0; i < age * 3 * k; i++) { const p = tour(hacher(i, 46), (hacher(i, 47) - 0.5) * 0.2); c.save(); c.globalAlpha = 0.6; lichen(c, p.x, p.y, 0.035 + 0.01 * age, i); c.restore(); }
  if (m === 'pierre' || m === 'marbre') { const joints = creuser(Array.from({ length: Math.round((m === 'pierre' ? 130 : 70) * (age - 1) * k) }, (_, i) => tour(hacher(i, 46, 2), (hacher(i, 47, 2) - 0.5) * 0.28))); filMousse(c, joints, 0.014 + 0.004 * age); herbes(c, joints, Math.round((age - 1) * 4 * k), 0.04 + 0.014 * age, false); }
  if (m === 'marbre' && age > 1) for (let i = 0; i < age * 7 * k; i++) { const p = tour(hacher(i, 48), (hacher(i, 49) - 0.5) * 0.28); voile(c, p.x, p.y, 0.17, '#141010', 0.6); }
  if (age > 1) for (let i = 0; i < age * (m === 'bois' ? 3 : 8) * k; i++) { const p = tour(hacher(i, 51), 0.16); fente(c, p.x, p.y, 0.3, Math.atan2(-p.n.y, -p.n.x) + (hacher(i, 52) - 0.5), i, 0.016 + 0.004 * age); }
}

/** Un débris de la matière des murs. */
export function debris(c: Ctx, mur: string, x: number, y: number, r: number, g: number): void {
  const m = matiereDuMur(mur);
  const { teinte } = materiauMur(mur);
  const a = hacher(g, 1) * 6.28;
  const boisson = m === 'bois' || (m === 'colombages' && g % 3 === 0) || (m === 'torchis' && g % 5 === 0);
  c.fillStyle = alpha('#1a1030', 0.3); c.beginPath(); c.ellipse(x + 0.05, y + 0.06, r * 1.15, r * 0.8, a, 0, 7); c.fill();
  if (boisson) { const q = rectangle(x, y, r * 3.6, r * 0.62, a); planches(c, q, { angle: a, teinte: m === 'bois' ? assombrir(teinte, 0.1) : PALETTE.bois, largeur: 0.2, longueur: 3, graine: g, usure: 0.7 }); contourEncre(c, q, { ep: TRAIT.fin, graine: g }); return; }
  if (m === 'pierre' || m === 'marbre') { polygoneEncre(c, rectangle(x, y, r * 1.9, r * 1.3, a), eclaircir(teinte, 0.16 * hacher(g, 2)), { ep: TRAIT.moyen, graine: g }); polygoneEncre(c, rectangle(x - 0.015, y - 0.02, r * 1.3, r * 0.75, a), eclaircir(teinte, 0.3), { ep: TRAIT.detail, graine: g }); return; }
  motte(c, x, y, r * 0.8, g, m === 'colombages');
}

// ───────────── Une maison entière ─────────────

/** Un pan de mur du dehors : son axe, vers où il regarde, sa matière et son épaisseur ; et les ouvertures qu'il porte, qui restent nettes. */
export interface PanUse { a: Vec; b: Vec; n: Vec; mur: string; epaisseur: number; ouvertures: readonly { s: number; largeur: number }[] }
type PointDuTour = Vec & { h: boolean; n: Vec; a: number; pan: PanUse; s: number };
type Tour = (u: number, d?: number) => PointDuTour;
/** Un point du tour de la maison, quelle que soit sa forme : `u` de 0 à 1 ; `d` : vers le dehors. */
export function tourDe(pans: readonly PanUse[]): { tour: Tour; perimetre: number } {
  const l = pans.map((p) => ({ p, l: Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) }));
  const perimetre = l.reduce((s, x) => s + x.l, 0);
  return {
    perimetre,
    tour: (u, d = 0) => {
      let s = (((u % 1) + 1) % 1) * perimetre;
      let i = 0;
      while (i < l.length - 1 && s > l[i]!.l) s -= l[i++]!.l;
      const { p, l: long } = l[i]!;
      const [x, y] = [(p.b.x - p.a.x) / (long || 1), (p.b.y - p.a.y) / (long || 1)];
      return { x: p.a.x + x * s + p.n.x * d, y: p.a.y + y * s + p.n.y * d, h: Math.abs(x) >= Math.abs(y), n: p.n, a: Math.atan2(y, x), pan: p, s };
    },
  };
}
/** Devant une porte ou une fenêtre, rien ne casse ni ne pousse. */
const degage = (p: PointDuTour, demi: number): boolean => p.pan.ouvertures.every((o) => Math.abs(o.s - p.s) > demi + o.largeur / 2 + 0.12);
const PETITE = 18;
/** Le sol d'une salle, peint par-dessus le neuf. `peindre` : le même sol, à part, pour y trouver les joints. */
export function vieillirSol(c: Ctx, sol: string, contour: readonly Vec[], age: AgeMurs, graine: number, peindre: (c: Ctx) => void): void {
  const b = boite(contour);
  const n = Math.max(0.4, Math.min(4, Math.abs(aire(contour)) / PETITE));
  c.save(); c.beginPath(); ajouter(c, contour); c.clip();
  userLeSol(c, faconDuSol(sol), age, b, n, graine % 997, (essais) => creux(`s${sol}${graine}|${contour.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join()}`, b, peindre, essais));
  c.restore();
}
/** Au pied des murs, dehors : ce qui est tombé, et l'herbe que l'on ne coupe plus. `egout` : où tombe l'eau ; toit fermé, le lierre dépasse du bord. */
export function vieillirLeTour(c: Ctx, pans: readonly PanUse[], age: AgeMurs, graine: number, egout: number): void {
  const { tour, perimetre } = tourDe(pans);
  if (!perimetre) return;
  const k = perimetre / PETITE;
  const g = graine % 991;
  for (let i = 0; i < [0, 0, 7, 20, 34][age]! * k; i++) { const p = tour(hacher(g, i, 21), egout + 0.1 + 0.45 * hacher(g, i, 22)); if (degage(p, 0.1)) debris(c, p.pan.mur, p.x, p.y, 0.1 + 0.1 * hacher(g, i, 23), i); }
  for (let i = 0; i < [0, 3, 9, 16, 22][age]! * k; i++) { const p = tour(hacher(g, i, 31), egout + 0.12 + 0.3 * hacher(g, i, 32)); if (degage(p, 0.1)) rosette(c, p.x, p.y + 0.1, (0.22 + 0.06 * age) * 0.8, i, i % 7 === 0); }
}
const grimpe = (p: PanUse): boolean => { const m = matiereDuMur(p.mur); return m === 'pierre' || m === 'marbre'; };
/** Le lierre des murs de pierre et de marbre. `face` : du milieu du mur à sa face, ou au bord du toit fermé. */
export function lierres(c: Ctx, pans: readonly PanUse[], age: AgeMurs, graine: number, face: number): void {
  const { tour, perimetre } = tourDe(pans);
  if (!perimetre) return;
  const nombre = Math.round(age * 2 * Math.max(0.6, perimetre / PETITE));
  for (let i = 0; i < nombre; i++) {
    const long = ((0.025 + 0.018 * age) * PETITE) / perimetre;
    const u = (i + 0.2 + 0.6 * hacher(graine % 983, i, 71)) / nombre;
    const p = tour(u);
    if (grimpe(p.pan) && degage(p, (long * perimetre) / 2)) lierreMur(c, tour, u, long, age, i + (graine % 89), face, perimetre);
  }
}
/** Les murs : ils ternissent, puis les mêmes plaies s'ouvrent et s'allongent. `peindre` : les mêmes murs, à part, pour y trouver les joints. */
export function vieillirMurs(c: Ctx, pans: readonly PanUse[], age: AgeMurs, graine: number, peindre: (c: Ctx) => void): void {
  const { tour, perimetre } = tourDe(pans);
  if (!perimetre) return;
  const k = perimetre / PETITE;
  const b = boite(pans.flatMap((p) => [p.a, p.b]));
  const large = { x0: b.x0 - 0.5, y0: b.y0 - 0.5, x1: b.x1 + 0.5, y1: b.y1 + 0.5 };
  const cle = `m${graine}|${pans.map((p) => `${p.mur}${p.a.x.toFixed(2)},${p.a.y.toFixed(2)},${p.b.x.toFixed(2)},${p.b.y.toFixed(2)}`).join()}`;
  c.save();
  c.beginPath();
  // Seulement le dessus des murs : ni les portes, ni les fenêtres, ni le sol.
  for (const p of pans) {
    const l = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) || 1;
    const t = { x: (p.b.x - p.a.x) / l, y: (p.b.y - p.a.y) / l };
    const e = p.epaisseur / 2;
    let s = -e;
    for (const o of [...[...p.ouvertures].sort((x, y) => x.s - y.s), { s: l + e + 1, largeur: 2 }]) {
      const fin = Math.min(l + e, o.s - o.largeur / 2 - 0.04);
      if (fin > s) ajouter(c, [[s, -e], [fin, -e], [fin, e], [s, e]].map(([x, y]) => ({ x: p.a.x + t.x * x! + p.n.x * y!, y: p.a.y + t.y * x! + p.n.y * y! })));
      s = o.s + o.largeur / 2 + 0.04;
    }
  }
  c.clip();
  for (const m of new Set(pans.map((p) => matiereDuMur(p.mur)))) {
    const siens = pans.filter((p) => matiereDuMur(p.mur) === m);
    const la = tourDe(siens);
    ternirMur(c, m, age, la.perimetre / PETITE, la.tour, (essais) => creux(cle, large, peindre, essais));
  }
  c.restore();
  if (age < 2) return;
  const nombre = Math.round([0, 0, 4, 6, 8][age]! * k);
  for (let i = 0; i < nombre; i++) {
    const p = tour((i + 0.15 + 0.7 * hacher(graine % 977, i, 73)) / nombre);
    const long = [0, 0, 0.5, 0.95, 1.75][age]! * (0.8 + 0.5 * hacher(graine % 977, i, 53));
    // La plaie reste sur son pan, et laisse les ouvertures entières.
    const pan = Math.hypot(p.pan.b.x - p.pan.a.x, p.pan.b.y - p.pan.a.y);
    const s = Math.max(long / 2 + 0.25, Math.min(pan - long / 2 - 0.25, p.s));
    if (pan < long + 0.5 || !degage({ ...p, s }, long / 2)) continue;
    const m = matiereDuMur(p.pan.mur);
    const ou = { x: p.x + Math.cos(p.a) * (s - p.s), y: p.y + Math.sin(p.a) * (s - p.s) };
    const degre = age === 2 ? 1 : age === 3 ? (i % 3 === 1 ? 3 : 2) : i % 3 ? 3 : 2;
    c.save(); c.translate(ou.x, ou.y); c.rotate(p.a); c.scale(1, p.pan.epaisseur / 0.36); plaie(c, m, long, degre, i + 3, materiauMur(p.pan.mur).teinte); c.restore();
    if (m !== 'torchis') for (let w = 0; w < (age - 1) * 3; w++) { const a = (hacher(i, w, 61) - 0.5) * long * 1.2; const d = (hacher(i, w, 62) < 0.5 ? -1 : 1) * (0.28 + 0.4 * hacher(i, w, 64) * (age / 4)); debris(c, p.pan.mur, ou.x + Math.cos(p.a) * a + p.n.x * d, ou.y + Math.sin(p.a) * a + p.n.y * d, 0.06 + 0.07 * hacher(i, w, 63), i * 11 + w); }
  }
}
