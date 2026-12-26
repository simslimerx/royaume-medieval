import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, polygoneEncre, remplir, tracer } from '../encre';
import { ovale, rectangle } from '../formes';
import { filet, latte } from '../meubles/outils';
import { flammes } from '../meubles/feux';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { biseau, ombreContact, ombreInterne } from '../volume';
import { dessinerDeblais } from './mine';
import type { Toile } from './toile';

/**
 * Les étages sous la montagne : ce qui change avec la profondeur (`ASPECT_ETAGE`), les puits et leurs échelles, les lumières posées
 * aux parois, la roche noire autour. Étages -1 à -5 ; -1 est la mine du chapitre 3, dessinée comme avant.
 */

type Ctx = CanvasRenderingContext2D;
type Case = { x: number; y: number };
export type SorteLampe = 'torche' | 'lanterne';
export interface LampeMine extends Vec {
  sorte: SorteLampe;
}
export interface PuitsMine extends Vec {
  /** `descend` : le trou, vu de l'étage du haut ; `arrive` : le pied de l'échelle, vu de l'étage du bas. */
  sens: 'descend' | 'arrive';
  /** 0..1 : creusement en cours ; 1 ou absent = fini, avec son échelle. */
  part?: number;
}

interface Aspect {
  /** Ce par quoi on multiplie la roche : rouge, vert, bleu. */
  roche: readonly [number, number, number];
  /** Noir 0..1 loin de toute lampe. */
  sombre: number;
  /** Un cadre d'étai toutes les tant de cases, et une lampe toutes les tant de cases (0 : aucune). */
  etai: number;
  lampe: number;
  sorte: SorteLampe;
  /** Couleur de la roche pleine, tout autour. */
  plein: string;
}
const ASPECTS: readonly Aspect[] = [
  { roche: [1, 1, 1], sombre: 0.4, etai: 2, lampe: 0, sorte: 'torche', plein: '#120d14' },
  { roche: [0.9, 0.87, 0.9], sombre: 0.6, etai: 2, lampe: 4, sorte: 'torche', plein: '#0f0b12' },
  { roche: [0.72, 0.77, 0.9], sombre: 0.66, etai: 1.5, lampe: 3, sorte: 'torche', plein: '#0c0a12' },
  { roche: [0.54, 0.65, 0.88], sombre: 0.7, etai: 1.25, lampe: 3, sorte: 'lanterne', plein: '#090911' },
  { roche: [0.4, 0.53, 0.84], sombre: 0.74, etai: 1, lampe: 3, sorte: 'lanterne', plein: '#07080f' },
];
/** Aspect d'un étage : -1 à -5 ; au-delà, le plus proche. */
export const aspectEtage = (etage = -1): Aspect => ASPECTS[Math.max(1, Math.min(5, -Math.round(etage))) - 1]!;

/** Portée d'une lampe de mine (m). */
export const PORTEE_LAMPE: Readonly<Record<SorteLampe, number>> = { torche: 2.6, lanterne: 2.9 };
/** Portée du rond de lumière au pied d'une échelle. */
export const PORTEE_PUITS = 2;

/**
 * Où vont les étais et les lampes d'un étage, de plus en plus serrés vers le fond. `cases` : les galeries de l'étage, dans l'ordre où
 * on les a creusées ; une case de plus ne déplace rien. Ni cadre ni lampe
 * sur un puits (`puits`). Rien d'obligé : le moteur peut donner ses propres places.
 */
export function soutenementsEtage(cases: readonly Case[], etage: number, puits: readonly Vec[] = []): { etais: { x: number; y: number; angle: number }[]; lampes: LampeMine[] } {
  const a = aspectEtage(etage);
  const la = new Set(cases.map((c) => `${c.x},${c.y}`));
  const etais: { x: number; y: number; angle: number }[] = [];
  const lampes: LampeMine[] = [];
  const trous = new Set(puits.map((p) => `${Math.floor(p.x)},${Math.floor(p.y)}`));
  cases.forEach((c, i) => {
    if (trous.has(`${c.x},${c.y}`)) return;
    const mur = ([[0, -1], [-1, 0], [1, 0], [0, 1]] as const).find(([dx, dy]) => !la.has(`${c.x + dx},${c.y + dy}`));
    const enX = la.has(`${c.x - 1},${c.y}`) || la.has(`${c.x + 1},${c.y}`);
    if (Math.floor(i / a.etai) !== Math.floor((i - 1) / a.etai)) etais.push({ x: c.x + 0.5, y: c.y + 0.5, angle: enX ? 0 : Math.PI / 2 });
    // La lampe pend à la paroi, entre deux cadres.
    if (a.lampe && mur && i % a.lampe === 1) lampes.push({ x: c.x + 0.5 + mur[0] * 0.36 + (mur[0] ? 0 : 0.36), y: c.y + 0.5 + mur[1] * 0.36 + (mur[1] ? 0 : 0.36), sorte: a.sorte });
  });
  return { etais, lampes };
}

/** Torche ou lanterne de mine, toujours allumée. Le halo au sol vient de `dessinerSousRoche`. `temps` anime la flamme de la torche. */
export function dessinerLampeMine(toile: Toile, x: number, y: number, sorte: SorteLampe, temps = 0): void {
  const ctx = toile as Ctx;
  const halo = ctx.createRadialGradient(x, y, 0.04, x, y, 0.5);
  halo.addColorStop(0, alpha('#ffe9a8', 0.7));
  halo.addColorStop(0.45, alpha('#ffcf74', 0.26));
  halo.addColorStop(1, alpha('#ffc05a', 0));
  ctx.fillStyle = halo;
  ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
  if (sorte === 'torche') {
    latte(ctx, x + 0.06, y + 0.07, 0.24, 0.06, PALETTE.bois, { angle: 0.85, graine: 2, ep: 0.02 });
    flammes(ctx, x - 0.02, y - 0.02, 0.125, 0.125, Math.round(x * 7 + y * 13), temps);
    return;
  }
  const corps = ovale(x, y, 0.145, 0.145, 2, 0.02);
  ombreContact(ctx, corps, 0.08, 0.5);
  remplir(ctx, corps, PALETTE.fer);
  biseau(ctx, corps, 0.03, 0.9);
  remplir(ctx, ovale(x, y, 0.095, 0.095, 3, 0.02), '#ffd674');
  remplir(ctx, ovale(x - 0.012, y - 0.015, 0.055, 0.055, 3, 0.02), '#fff6d2');
  contourEncre(ctx, corps, { ep: TRAIT.fin * 1.3 });
}

/** Une échelle vue de dessus, de `a` (loin de l'œil) à `b` (près) : elle s'élargit en venant vers nous. `noir` assombrit le bout éloigné. */
function echelle(ctx: Ctx, a: Vec, b: Vec, la: number, lb: number, n: number, noir: number, graine: number): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [nx, ny] = [-(b.y - a.y) / l, (b.x - a.x) / l];
  const en = (t: number, s: number): Vec => {
    const w = (la + (lb - la) * t) / 2;
    return { x: a.x + (b.x - a.x) * t + nx * w * s, y: a.y + (b.y - a.y) * t + ny * w * s };
  };
  const bois = '#bd8a4e';
  const teinte = (t: number, k = 0): string => assombrir(eclaircir(varierDe(bois, hacher(graine, k), 0.5, 0.1), 0.16 * t), noir * (1 - t));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / n;
    const e = 0.03 + 0.02 * t;
    filet(ctx, [en(t, -1), en(t, 1)], PALETTE.encre, e + 0.028);
    filet(ctx, [en(t, -1), en(t, 1)], eclaircir(teinte(t, i), 0.2), e);
  }
  for (const s of [-1, 1]) {
    const bouts = [en(0, s), en(1, s)] as const;
    filet(ctx, bouts, PALETTE.encre, 0.092);
    // Les montants s'éclaircissent en montant vers la lumière.
    for (let k = 0; k < 6; k++) filet(ctx, [en(k / 6, s), en((k + 1) / 6, s)], teinte((k + 0.5) / 6, 20 + s), 0.058);
    filet(ctx, [en(0.35, s), en(0.98, s)].map((p) => ({ x: p.x - 0.01, y: p.y - 0.01 })), alpha(PALETTE.jour, 0.4 * (1 - noir * 0.5)), 0.014);
  }
}

export interface OptionsPuitsMine {
  /** 0..1 : creusement en cours ; 1 (défaut) = fini, avec sa margelle et son échelle. */
  part?: number;
  graine?: number;
  /** Direction du haut de l'échelle (-π/2 par défaut : vers le haut de l'écran). */
  angle?: number;
  /** Étage où l'on se trouve : la terre remuée en prend la teinte. */
  etage?: number;
}

/** Teinte des déblais à cet étage. */
function deblaisDe(etage: number): string {
  const { roche: [r, v, b] } = aspectEtage(etage);
  return `rgb(${Math.round(150 * r)},${Math.round(126 * v)},${Math.round(108 * b)})`;
}

/** Le puits qui descend, vu de l'étage du haut : un trou noir bordé de madriers, l'échelle qui en sort. Centré sur (x, y), 1 × 1 m. */
export function dessinerPuitsMine(toile: Toile, x: number, y: number, o: OptionsPuitsMine = {}): void {
  const ctx = toile as Ctx;
  const part = Math.max(0, Math.min(1, o.part ?? 1));
  const g = o.graine ?? Math.round(x * 7 + y * 13);
  const terre = deblaisDe(o.etage ?? -1);
  if (part <= 0.004) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((o.angle ?? -Math.PI / 2) + Math.PI / 2);
  if (part < 1) {
    // La fosse s'élargit et s'enfonce ; les deux premiers madriers arrivent à mi-chemin.
    const r = 0.2 + 0.2 * part;
    const bord = ovale(0, 0, r + 0.07, r + 0.05, g, 0.13, 0, 18);
    const fosse = ovale(0, 0, r, r * 0.95, g + 1, 0.12, 0, 18);
    ombreContact(ctx, bord, 0.1, 0.4);
    remplir(ctx, bord, eclaircir(terre, 0.1));
    remplir(ctx, fosse, assombrir(terre, 0.35 + 0.55 * part));
    ctx.save();
    tracer(ctx, fosse);
    ctx.clip();
    for (const k of [0.72, 0.45]) remplir(ctx, ovale(0.02, 0.03, r * k, r * k * 0.95, g + 2, 0.14, 0, 16), alpha('#0d0810', 0.25 + 0.4 * part));
    // Coups de pic dans la paroi.
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + hacher(g, i, 1);
      filet(ctx, [{ x: Math.cos(a) * r * 0.95, y: Math.sin(a) * r * 0.9 }, { x: Math.cos(a) * r * 0.7, y: Math.sin(a) * r * 0.68 }], alpha(eclaircir(terre, 0.3), 0.6), 0.02);
    }
    ombreInterne(ctx, fosse, 0.12, 0.6);
    ctx.restore();
    contourEncre(ctx, fosse, { ep: TRAIT.moyen, graine: g });
    if (part > 0.45) for (const s of part > 0.75 ? [-1, 1] : [-1]) {
      const m = rectangle(s * 0.43, 0, 0.13, 0.98, (hacher(g, s, 3) - 0.5) * 0.08);
      ombreContact(ctx, m, 0.06, 0.5);
      latte(ctx, s * 0.43, 0, 0.98, 0.13, PALETTE.boisClair, { angle: Math.PI / 2 + (hacher(g, s, 3) - 0.5) * 0.08, graine: g + s, ep: 0.03 });
    }
    dessinerDeblais(ctx, 0.27, 0.36, 0.12 + 0.12 * part, terre, g);
    ctx.restore();
    return;
  }
  const trou = rectangle(0, 0, 0.8, 0.8);
  ombreContact(ctx, rectangle(0, 0, 1, 1), 0.12, 0.5);
  remplir(ctx, trou, '#0b0710');
  // Le cuvelage de planches se perd dans le noir, vers une lueur au fond.
  for (const [k, c] of [[1, 0.42], [0.86, 0.6], [0.72, 0.78]] as const) filet(ctx, rectangle(0, 0.02 * (1 - k) * 10 * 0.4, 0.74 * k, 0.74 * k), assombrir('#7d5534', c), 0.05, true);
  const lueur = ctx.createRadialGradient(0, 0.1, 0.02, 0, 0.1, 0.3);
  lueur.addColorStop(0, alpha('#ffb958', 0.42));
  lueur.addColorStop(1, alpha('#ff9a3c', 0));
  ctx.fillStyle = lueur;
  ctx.fillRect(-0.36, -0.36, 0.72, 0.72);
  ombreInterne(ctx, trou, 0.14, 0.8);
  // Quatre madriers à mi-bois.
  for (const s of [-1, 1]) latte(ctx, 0, s * 0.43, 1.02, 0.15, varierDe(PALETTE.boisClair, hacher(g, s, 4), 0.5, 0.1), { graine: g + s, ep: 0.032, usure: 0.3, relief: 1 });
  for (const s of [-1, 1]) {
    ombreContact(ctx, rectangle(s * 0.43, 0, 0.15, 1.02), 0.04, 0.5);
    latte(ctx, s * 0.43, 0, 1.02, 0.15, varierDe(PALETTE.boisClair, hacher(g, s, 5), 0.5, 0.1), { angle: Math.PI / 2, graine: g + 5 + s, ep: 0.032, usure: 0.3, relief: 1 });
    for (const v of [-0.43, 0.43]) polygoneEncre(ctx, ovale(s * 0.43, v, 0.026, 0.026, 1, 0, 0, 9), PALETTE.fer, { ep: TRAIT.detail });
  }
  echelle(ctx, { x: 0, y: 0.27 }, { x: 0, y: -0.56 }, 0.25, 0.39, 6, 0.74, g);
  ctx.restore();
}

/**
 * Le pied de l'échelle, vu de l'étage du bas : un rond de lumière tombe du puits, l'échelle y monte vers nous. Centré sur (x, y).
 * `part` < 1 : on creuse encore au-dessus ; il ne tombe que des gravats et un filet de jour.
 */
export function dessinerPiedEchelle(toile: Toile, x: number, y: number, o: OptionsPuitsMine = {}): void {
  const ctx = toile as Ctx;
  const part = Math.max(0, Math.min(1, o.part ?? 1));
  const g = o.graine ?? Math.round(x * 7 + y * 13);
  if (part <= 0.004) return;
  const terre = deblaisDe(o.etage ?? -2);
  ctx.save();
  ctx.translate(x, y);
  const R = part < 1 ? 0.18 + 0.22 * part : 0.66;
  const rond = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
  const f = part < 1 ? 0.4 : 1;
  rond.addColorStop(0, alpha('#ffeab4', 0.62 * f));
  rond.addColorStop(0.68, alpha('#ffdc96', 0.44 * f));
  rond.addColorStop(1, alpha('#ffd080', 0));
  ctx.fillStyle = rond;
  ctx.fillRect(-R, -R, R * 2, R * 2);
  if (part < 1) {
    dessinerDeblais(ctx, 0.02, 0.05, 0.14 + 0.16 * part, terre, g);
    ctx.restore();
    return;
  }
  ctx.rotate((o.angle ?? -Math.PI / 2) + Math.PI / 2);
  // Son ombre au sol : elle part du pied et s'écarte en montant.
  const L = { x: 0.22, y: 0.16 };
  const a = -((o.angle ?? -Math.PI / 2) + Math.PI / 2);
  const d = { x: L.x * Math.cos(a) - L.y * Math.sin(a), y: L.x * Math.sin(a) + L.y * Math.cos(a) };
  const ombre = alpha('#1a1020', 0.42);
  const [pied, haut] = [{ x: 0, y: 0.43 }, { x: 0, y: -0.54 }];
  for (const s of [-1, 1]) filet(ctx, [{ x: s * 0.15, y: pied.y }, { x: s * 0.23 + d.x, y: haut.y + d.y }], ombre, 0.075);
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const w = 0.15 + 0.08 * t;
    filet(ctx, [{ x: -w + d.x * t, y: pied.y + (haut.y - pied.y) * t + d.y * t }, { x: w + d.x * t, y: pied.y + (haut.y - pied.y) * t + d.y * t }], ombre, 0.05);
  }
  for (const s of [-1, 1]) {
    const cale = ovale(s * 0.16, 0.45, 0.075, 0.055, g + s, 0.16, 0, 9);
    ombreContact(ctx, cale, 0.04, 0.5);
    polygoneEncre(ctx, cale, terre, { ep: TRAIT.fin, graine: g + s });
  }
  echelle(ctx, pied, haut, 0.31, 0.47, 6, 0.2, g);
  ctx.restore();
}

/** Lumière du rond au pied d'une échelle ou d'une lampe, pour le moteur, la nuit. */
export const intensiteLampe = (sorte: SorteLampe | 'puits'): number => (sorte === 'puits' ? 0.6 : sorte === 'torche' ? 0.95 : 1.05);

/**
 * La roche que l'on n'a pas creusée : noire, à peine marquée de fissures. À peindre sur tout l'écran quand on regarde un étage, avant
 * l'étage du dessus estompé et l'étage choisi. Même repère que `dessinerSousRoche`, sans couture d'un rectangle à l'autre.
 */
export function dessinerRochePleine(toile: Toile, x: number, y: number, largeur: number, hauteur: number, o: { echelle: number; etage: number }): void {
  const ctx = toile as Ctx;
  const { plein } = aspectEtage(o.etage);
  ctx.save();
  ctx.fillStyle = plein;
  ctx.fillRect(0, 0, largeur, hauteur);
  if (o.echelle >= 9) {
    ctx.beginPath();
    ctx.rect(0, 0, largeur, hauteur);
    ctx.clip();
    ctx.translate(-x, -y);
    ctx.lineJoin = 'round';
    const PAS = 2.2;
    const [ombre, clair] = [new Path2D(), new Path2D()];
    for (let j = Math.floor(y / PAS) - 1; j * PAS < y + hauteur + PAS; j++) for (let i = Math.floor(x / PAS) - 1; i * PAS < x + largeur + PAS; i++) {
      if (hacher(i, j, 71) > 0.62) continue;
      const [cx, cy] = [(i + hacher(i, j, 72)) * PAS, (j + hacher(i, j, 73)) * PAS];
      const r = 0.25 + 0.6 * hacher(i, j, 74);
      const f = ovale(cx, cy, r, r * 0.7, i * 13 + j * 7, 0.16, hacher(i, j, 75) * 3, 9);
      f.forEach((p, k) => ombre[k ? 'lineTo' : 'moveTo'](p.x, p.y));
      ombre.closePath();
      f.slice(4, 8).forEach((p, k) => clair[k ? 'lineTo' : 'moveTo'](p.x, p.y));
    }
    ctx.fillStyle = alpha(melanger(plein, '#8a7aa0', 0.5), 0.09);
    ctx.fill(ombre);
    ctx.strokeStyle = alpha('#9a8ab0', 0.1);
    ctx.lineWidth = 0.05;
    ctx.stroke(clair);
  }
  ctx.restore();
}

