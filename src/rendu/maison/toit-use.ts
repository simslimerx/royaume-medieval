import type { MateriauToit } from '../../donnees/materiaux';
import { bruit1, hacher } from '../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, ligneEncre, petitsTraits, remplir, tracer } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { etatDe } from '../exterieur/saisons';
import { aire, ovale, rectangle, tourner } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bardeaux, chaume } from '../textures';
import { ombreContact, versLumiere } from '../volume';
import type { Ennui } from './ennuis';
import type { Pan, Toit } from './geometrie-toit';

/**
 * L'usure douce d'un toit : il ternit, se creuse, puis montre des trous ; une tempête en arrache des bottes, un petit feu en
 * noircit un pan, et l'on répare. Tout est placé par la graine : le même état donne toujours le même dessin, et le premier trou
 * reste à sa place quand un deuxième s'ouvre. Rien ici ne tourne pour un toit neuf.
 */

type Ctx = CanvasRenderingContext2D;

export type PalierToit = 'neuf' | 'patine' | 'vieilli' | 'troue';
/** Ce que l'âge, les tempêtes et le feu ont fait d'un toit. Tout ce qui manque vaut « rien ». */
export interface EtatDuToit {
  palier: PalierToit;
  /** Trous à montrer, trois au plus. Avant le palier `troue`, ce sont des bottes arrachées par une tempête. */
  trous?: number;
  /** Une tache de brûlé reste sur un pan : vrai (sa place vient de la graine), ou un point du toit dans le repère de la maison. */
  brule?: boolean | Vec;
  /** Force ou interdit les bottes arrachées et la paille au pied du mur. Absent : trous sur un toit qui n'est pas encore percé par l'âge. */
  tempete?: boolean;
  /** 0..1 : réparation en cours. Les trous et le brûlé se couvrent l'un après l'autre de matière neuve. */
  reparation?: number;
  /** 0..1 : fraîcheur de la partie refaite (1 par défaut) ; à 0, elle s'est fondue dans le reste. */
  frais?: number;
  /** L'âge des murs et des sols (`decrepit.ts`) : 1 patinés, 2 usés, 3 délabrés, 4 en ruine. Absent : neufs. */
  murs?: 1 | 2 | 3 | 4;
  /** Ses petits ennuis du moment (`ennuis.ts`). Absent : aucun. */
  ennuis?: readonly Ennui[];
}

/** Paille et bardeaux s'usent pour de bon ; tuile et ardoise à peine ; pierre et métal jamais. */
type Famille = 'chaume' | 'bardeaux' | 'tuiles';
export const familleUsee = (m: Pick<MateriauToit, 'texture'>): Famille | null => {
  if (m.texture === 'chaume' || m.texture === 'bardeaux') return m.texture;
  return m.texture === 'tuiles' || m.texture === 'tuiles_plates' || m.texture === 'vernissees' || m.texture === 'ardoise' ? 'tuiles' : null;
};

const TROUS_MAX = 3;
const NIVEAUX: Readonly<Record<PalierToit, number>> = { neuf: 0, patine: 1, vieilli: 2, troue: 3 };
const borne = (x: number): number => Math.max(0, Math.min(1, x));

/** Un défaut du toit, au centre `c` d'un pan ; `r` : son rayon (m). */
interface Lieu {
  c: Vec;
  r: number;
  pan: Pan;
  genre: 'trou' | 'arrache' | 'brule';
  graine: number;
  /** 0..1 : part déjà refaite. */
  refait: number;
}
export interface ToitUse {
  famille: Famille;
  /** 0 neuf, 1 terni, 2 fatigué, 3 percé, 4 très mal en point. */
  niveau: number;
  lieux: Lieu[];
  frais: number;
}

const distance = (p: Vec, a: Vec, b: Vec): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = borne(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
};
const auBord = (toit: Toit, p: Vec): number => Math.min(...toit.lignes.map((l) => distance(p, l.a, l.b)));
const dans = (poly: readonly Vec[], p: Vec): boolean => {
  const s = Math.sign(aire(poly));
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    return ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) * s >= 0;
  });
};

/** Morceaux visibles, avec leur part cumulée de la surface du toit. */
interface Surface { pan: Pan; poly: Vec[]; jusqua: number }
function surfaces(toit: Toit): { liste: Surface[]; total: number } {
  let total = 0;
  const liste = toit.pans.flatMap((pan) => pan.visibles.map((poly) => ({ pan, poly, jusqua: (total += Math.abs(aire(poly))) })));
  return { liste, total };
}
/** Le `i`-ème point du toit pour cette graine, réparti selon la surface. */
function pointDuToit({ liste, total }: ReturnType<typeof surfaces>, i: number, graine: number): { c: Vec; pan: Pan } | null {
  const vise = hacher(i, graine, 1, 77) * total;
  const s = liste.find((x) => x.jusqua >= vise) ?? liste[liste.length - 1];
  if (!s) return null;
  // Dans un triangle du morceau, choisi lui aussi selon sa surface.
  let reste = hacher(i, graine, 2, 77) * Math.abs(aire(s.poly));
  const [a] = s.poly as [Vec];
  for (let k = 1; k + 1 < s.poly.length; k++) {
    const [b, c] = [s.poly[k]!, s.poly[k + 1]!];
    const t = Math.abs(aire([a, b, c]));
    if (reste > t && k + 2 < s.poly.length) {
      reste -= t;
      continue;
    }
    let [u, v] = [hacher(i, graine, 3, 77), hacher(i, graine, 4, 77)];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    return { c: { x: a.x + (b.x - a.x) * u + (c.x - a.x) * v, y: a.y + (b.y - a.y) * u + (c.y - a.y) * v }, pan: s.pan };
  }
  return null;
}

/** Un endroit à `r` au moins de toute arête (jamais sur le faîte) et loin des autres ; à défaut le meilleur qu'on trouve, en plus petit. */
function placer(toit: Toit, ou: ReturnType<typeof surfaces>, pris: readonly Lieu[], r: number, graine: number): { c: Vec; pan: Pan; r: number } | null {
  let mieux: { c: Vec; pan: Pan; r: number } | null = null;
  for (let i = 0; i < 90; i++) {
    const p = pointDuToit(ou, i, graine);
    if (!p) return null;
    const loin = Math.min(99, ...pris.map((x) => Math.hypot(x.c.x - p.c.x, x.c.y - p.c.y) - x.r));
    const place = Math.min(auBord(toit, p.c) - 0.24, loin - 0.6);
    if (place >= r) return { ...p, r };
    if (!mieux || place > mieux.r) mieux = { ...p, r: place };
  }
  return mieux && mieux.r >= 0.16 ? mieux : null;
}

/** Le pan au-dessus de ce point, ramené assez loin des arêtes pour qu'on voie la tache. */
function versLePan(toit: Toit, p: Vec, r: number): { c: Vec; pan: Pan; r: number } | null {
  let mieux: { c: Vec; pan: Pan; r: number; note: number } | null = null;
  for (let i = 0; i < 160; i++) {
    const d = 0.13 * Math.sqrt(i) * 1.6;
    const c = { x: p.x + Math.cos(i * 2.4) * d, y: p.y + Math.sin(i * 2.4) * d };
    const pan = toit.pans.find((q) => q.visibles.some((v) => dans(v, c)));
    if (!pan) continue;
    const place = Math.min(r, auBord(toit, c) - 0.24);
    const note = place - d * 0.25;
    if (!mieux || note > mieux.note) mieux = { c, pan, r: place, note };
  }
  return mieux && mieux.r >= 0.16 ? mieux : null;
}

const RAYON: Readonly<Record<Famille, number>> = { chaume: 0.5, bardeaux: 0.5, tuiles: 0.3 };

/** Où brûle, ou a brûlé, le toit. */
function lieuDuFeu(toit: Toit, ou: ReturnType<typeof surfaces>, brule: true | Vec, graine: number): { c: Vec; pan: Pan; r: number } | null {
  return (brule !== true && versLePan(toit, brule, 0.42)) || placer(toit, ou, [], 0.42, graine + 907);
}

/** Ce qu'il y a à dessiner ; null : le toit d'aujourd'hui, sans rien de plus. */
export function lireUsure(etat: EtatDuToit | null | undefined, m: MateriauToit, toit: Toit, graine: number): ToitUse | null {
  const famille = etat ? familleUsee(m) : null;
  if (!etat || !famille) return null;
  const voulus = Math.max(0, Math.min(TROUS_MAX, Math.round(etat.trous ?? 0)));
  const frais = borne(etat.frais ?? 1);
  if (etat.palier === 'neuf' && !((voulus || etat.brule) && frais > 0)) return null;
  const ou = surfaces(toit);
  const lieux: Lieu[] = [];
  const feu = etat.brule && famille !== 'tuiles' ? lieuDuFeu(toit, ou, etat.brule, graine) : null;
  if (feu) lieux.push({ ...feu, genre: 'brule', graine: graine + 907, refait: 0 });
  const arrache = famille !== 'tuiles' && (etat.tempete ?? (etat.palier !== 'troue' && !feu));
  // Le feu a déjà percé son trou : il compte pour un.
  for (let k = feu ? 1 : 0; k < voulus; k++) {
    const g = graine + 311 * (k + 1);
    const l = placer(toit, ou, lieux, RAYON[famille] * (0.85 + 0.4 * hacher(g, 5)), g);
    if (l) lieux.push({ ...l, genre: arrache ? 'arrache' : 'trou', graine: g, refait: 0 });
  }
  const part = borne(etat.reparation ?? 0) * lieux.length;
  lieux.forEach((l, i) => { l.refait = borne(part - i); });
  const niveau = etat.palier === 'troue' && voulus >= 2 ? 4 : NIVEAUX[etat.palier];
  return { famille, niveau, lieux, frais };
}

/** Partie de clé d'image pour cet état : deux états de même clé ont le même dessin. À garder tel quel pour un toit neuf : vide. */
export function cleDuToit(e: EtatDuToit | null | undefined): string {
  if (!e) return '';
  const v = (x: Vec): string => `${x.x.toFixed(1)},${x.y.toFixed(1)}`;
  return `u${e.palier}${e.trous ?? 0}${e.brule ? `b${e.brule === true ? '' : v(e.brule)}` : ''}${e.tempete === undefined ? '' : e.tempete ? 't' : 'n'}${e.reparation ? `r${e.reparation.toFixed(3)}` : ''}${e.frais === undefined ? '' : `f${e.frais.toFixed(2)}`}${e.murs ? `w${e.murs}` : ''}${e.ennuis?.length ? `i${e.ennuis.join()}` : ''}`;
}

// ───────────── La matière qui vieillit ─────────────

const TERNE: Readonly<Record<Famille, { vers: string; part: readonly number[]; mousse: readonly number[] }>> = {
  chaume: { vers: '#8f8260', part: [0, 0.34, 0.6, 0.74, 0.86], mousse: [1, 2, 3, 3.8, 5] },
  bardeaux: { vers: '#948c78', part: [0, 0.42, 0.66, 0.76, 0.84], mousse: [1, 1.7, 2.6, 3.4, 4.4] },
  tuiles: { vers: '#73694f', part: [0, 0.1, 0.18, 0.25, 0.3], mousse: [1, 1.4, 2, 2.5, 3] },
};
/** Part de vieux dans une botte de rechange déjà en place : elle passe avec le reste du toit. */
export const vieuxDe = (u: ToitUse | null): number => (u ? TERNE[u.famille].part[u.niveau]! : 0);
/** Le même matériau, passé par la pluie et le soleil : gris, éteint, moussu. */
export function ternir<T extends MateriauToit>(m: T, { famille, niveau }: ToitUse): T {
  if (!niveau) return m;
  const t = TERNE[famille];
  const p = t.part[niveau]!;
  // Vers un brun de terre, pas vers le violet de l'ombre : du vieux bois, pas une maison à la nuit tombée.
  const c = (x: string): string => melanger(melanger(x, t.vers, p), '#4b4130', 0.075 * niveau * (famille === 'tuiles' ? 0.4 : 1));
  return { ...m, teinte: c(m.teinte), teinteClaire: c(m.teinteClaire), ...(m.teinteFaitage && { teinteFaitage: c(m.teinteFaitage) }), mousse: m.mousse * t.mousse[niveau]! };
}

/** `f` dans le repère d'un pan : l'origine en `c`, x vers l'égout, y le long de la pente. */
function surLePan(ctx: Ctx, pan: Pan, c: Vec, f: () => void): void {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(pan.angle);
  f();
  ctx.restore();
}
/** Un polygone du repère du pan, dans celui de la maison. */
const versMaison = (pan: Pan, c: Vec, poly: readonly Vec[]): Vec[] => poly.map((p) => {
  const q = tourner(p, pan.angle);
  return { x: c.x + q.x, y: c.y + q.y };
});
function rogner(ctx: Ctx, polys: readonly (readonly Vec[])[], f: () => void): void {
  ctx.save();
  ctx.beginPath();
  for (const p of polys) ajouter(ctx, p);
  ctx.clip();
  f();
  ctx.restore();
}

/** Couvre un polygone de la maison avec la matière du toit, dans cette teinte, éclairé comme son pan. */
export type Couvrir = (pan: Pan, poly: readonly Vec[], teinte: string) => void;

/** Pas du rang et largeur d'une pièce. */
const PIECE: Readonly<Partial<Record<string, readonly [number, number]>>> = { bardeaux: [0.38, 0.19], tuiles: [0.27, 0.22], ardoise: [0.26, 0.28] };
const pieceDe = (m: MateriauToit): readonly [number, number] => m.pose ?? PIECE[m.texture] ?? [0.27, 0.22];

/** Bout de chaume carré aux bords effrangés, l'égout du côté des x positifs. */
function botte(l: number, h: number, graine: number): Vec[] {
  const res: Vec[] = [];
  const n = Math.max(6, Math.round(h / 0.05));
  const r = (i: number, k: number): number => hacher(i, graine, k) - 0.5;
  for (let i = 0; i <= n; i++) res.push({ x: -l / 2 + 0.08 * r(i, 1), y: h / 2 - (h * i) / n });
  for (let i = 0; i <= n * 2; i++) res.push({ x: l / 2 + 0.15 * r(i, 2), y: -h / 2 + (h * i) / (n * 2) });
  return res;
}

/** Coulures, creux, bottes qui glissent, pièces manquantes : à peindre sur les pans, avant la neige. */
export function vieillir(ctx: Ctx, toit: Toit, u: ToitUse, m: MateriauToit, couvrir: Couvrir, graine: number): void {
  if (!u.niveau) return;
  const ou = surfaces(toit);
  const paille = u.famille === 'chaume';
  const combien = (parMetre: readonly number[]): number => Math.round(ou.total * parMetre[u.niveau]!);
  /** Les `n` premiers endroits assez loin des arêtes : d'un palier au suivant, les anciens restent. */
  const semer = (n: number, marge: number, sel: number, f: (c: Vec, pan: Pan, g: number) => void): void => {
    for (let i = 0, k = 0; k < n && i < n * 5 + 10; i++) {
      const p = pointDuToit(ou, i, graine + sel);
      if (!p || auBord(toit, p.c) < marge) continue;
      f(p.c, p.pan, graine * 3 + sel + i * 17);
      k++;
    }
  };
  // Coulures : la pluie laisse des traînées dans la pente, sombres ou lavées.
  for (const s of ou.liste) rogner(ctx, [s.poly], () => {
    const nb = Math.round(Math.abs(aire(s.poly)) * [0, 1.6, 2.4, 3, 3.6][u.niveau]! * (u.famille === 'tuiles' ? 0.45 : 1));
    ctx.lineCap = 'round';
    for (const [k, couleur] of [[0, alpha(PALETTE.fondOmbre, 0.055)], [1, alpha('#d9d2c2', 0.06)]] as const) {
      ctx.strokeStyle = couleur;
      for (const w of [0.3, 0.17, 0.08]) {
        ctx.lineWidth = w;
        ctx.beginPath();
        for (let i = k; i < nb; i += 2) {
          const p = pointDuToit({ liste: [s], total: 0 }, i, graine + 41);
          if (!p) continue;
          const l = 0.5 + 1.1 * hacher(i, graine, 42);
          const d = tourner({ x: l, y: 0.1 * (hacher(i, graine, 43) - 0.5) }, s.pan.angle);
          ctx.moveTo(p.c.x - d.x / 2, p.c.y - d.y / 2);
          ctx.lineTo(p.c.x + d.x / 2, p.c.y + d.y / 2);
        }
        ctx.stroke();
      }
    }
  });
  if (paille) {
    // Brins qui se relèvent.
    semer(combien([0, 0.5, 0.8, 1, 1.3]), 0.25, 51, (c, pan, g) => surLePan(ctx, pan, c, () => {
      for (const [k, t] of [[0, assombrir(m.teinte, 0.5)], [1, eclaircir(m.teinteClaire, 0.22)]] as const) {
        ctx.strokeStyle = t;
        ctx.lineWidth = 0.02;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (hacher(i, g, k) - 0.5) * 1.9;
          const l = 0.12 + 0.2 * hacher(i, g, k + 2);
          const y = (hacher(i, g, k + 4) - 0.5) * 0.24;
          ctx.moveTo(k * 0.02, y);
          ctx.quadraticCurveTo(l * 0.5, y, Math.cos(a) * l, y + Math.sin(a) * l);
        }
        ctx.stroke();
      }
    }));
    // Creux : la couverture s'affaisse entre deux chevrons.
    semer(combien([0, 0, 0.09, 0.12, 0.17]), 0.5, 61, (c, pan, g) => surLePan(ctx, pan, c, () => {
      const [rx, ry] = [0.5 + 0.35 * hacher(g, 1), 0.3 + 0.2 * hacher(g, 2)];
      const L = versLumiere(ctx);
      for (let i = 0; i < 7; i++) remplir(ctx, ovale(L.x * 0.05, L.y * 0.05, rx * (1 - i * 0.12), ry * (1 - i * 0.12), g, 0.14), alpha(PALETTE.fondOmbre, 0.075));
      ctx.strokeStyle = alpha(eclaircir(m.teinteClaire, 0.3), 0.5);
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.atan2(-L.y, -L.x) - 0.9, Math.atan2(-L.y, -L.x) + 0.9);
      ctx.stroke();
    }));
    // Bottes qui glissent : une fente au-dessus, où le lattis affleure.
    semer(combien([0, 0.018, 0.075, 0.1, 0.14]), 0.62, 71, (c, pan, g) => {
      const [l, h] = [0.55 + 0.2 * hacher(g, 1), 0.42 + 0.3 * hacher(g, 2)];
      const glisse = (u.niveau > 1 ? 0.13 : 0.06) + 0.12 * hacher(g, 3);
      const biais = (hacher(g, 4) - 0.5) * 0.3;
      surLePan(ctx, pan, c, () => fond(ctx, rectangle(-l / 2 + 0.02, 0, glisse + 0.12, h * 0.94), m, g, 'bois', 0.09));
      const forme = botte(l, h, g).map((p) => tourner({ x: p.x + glisse, y: p.y }, biais));
      const monde = versMaison(pan, c, forme);
      ombreContact(ctx, monde, 0.1, 0.5);
      couvrir(pan, monde, varierDe(melanger(m.teinte, m.teinteClaire, hacher(g, 6)), hacher(g, 7), hacher(g, 8), 0.12));
      contourEncre(ctx, monde, { ep: TRAIT.fin, graine: g, couleur: assombrir(m.teinte, 0.68) });
    });
    return;
  }
  // Pièces tombées, et celles qui pendent de travers juste en dessous.
  const [rang, large] = pieceDe(m);
  semer(combien(u.famille === 'bardeaux' ? [0, 0.05, 0.22, 0.3, 0.42] : [0, 0, 0.04, 0.06, 0.09]), 0.42, 81, (c, pan, g) => surLePan(ctx, pan, c, () => {
    const vide = rectangle(0, 0, rang * 0.92, large * 0.96, 0.03 * (hacher(g, 1) - 0.5));
    remplir(ctx, vide, '#2c1f1a');
    ligneEncre(ctx, { x: rang * 0.12, y: -large * 0.46 }, { x: rang * 0.12, y: large * 0.46 }, { ep: 0.05, graine: g, effile: false, couleur: '#5a4433' });
    contourEncre(ctx, vide, { ep: TRAIT.detail * 1.6, graine: g });
    if (hacher(g, 2) < 0.45) return;
    const p = rectangle(rang * (0.75 + 0.3 * hacher(g, 3)), large * (hacher(g, 4) - 0.5), rang * 0.95, large * 0.92, (hacher(g, 5) - 0.5) * 1.1);
    ombreContact(ctx, p, 0.07, 0.5);
    remplir(ctx, p, varierDe(m.teinteClaire, hacher(g, 6), hacher(g, 7), 0.14));
    contourEncre(ctx, p, { ep: TRAIT.fin * 0.9, graine: g + 1, couleur: assombrir(m.teinte, 0.75) });
  }));
}

/** Ce qu'on voit par un trou : l'ombre de la pièce, les chevrons dans la pente, les lattes en travers. `forme` est dans le repère du pan. */
function fond(ctx: Ctx, forme: readonly Vec[], m: MateriauToit, graine: number, bois: 'bois' | 'brule', pas = 0.23): void {
  const latte = bois === 'brule' ? '#2f2322' : melanger(PALETTE.boisClair, m.teinte, 0.25);
  ctx.save();
  tracer(ctx, forme);
  ctx.fillStyle = '#1b1119';
  ctx.fill();
  ctx.clip();
  const L = versLumiere(ctx);
  const d = hacher(graine, 21) * 0.5;
  for (let y = -1.5 + d; y < 1.6; y += 0.52) {
    remplir(ctx, rectangle(0, y, 3.4, 0.1), assombrir(latte, 0.52));
    remplir(ctx, rectangle(0, y + L.y * 0.028, 3.4, 0.03), assombrir(latte, 0.3));
  }
  for (let i = -7; i < 8; i++) {
    const x = (i + 0.3 * hacher(graine, 22)) * pas;
    const biais = (hacher(i, graine, 23) - 0.5) * 0.05;
    // Une latte sur cinq a cassé.
    const casse = pas > 0.1 && hacher(i, graine, 24) < 0.2 ? hacher(i, graine, 25) - 0.5 : null;
    for (const [y0, y1] of casse === null ? [[-1.7, 1.7]] : [[-1.7, casse - 0.07], [casse + 0.09, 1.7]]) {
      const p = [{ x: x - 0.025, y: y0! }, { x: x - 0.025 + biais, y: y1! }, { x: x + 0.028 + biais, y: y1! }, { x: x + 0.028, y: y0! }];
      remplir(ctx, p.map((q) => ({ x: q.x - L.x * 0.03, y: q.y - L.y * 0.03 })), alpha('#0d070c', 0.7));
      remplir(ctx, p, varierDe(assombrir(latte, 0.14), hacher(i, graine, 26), 0.5, 0.12));
      ligneEncre(ctx, { x: x + 0.028, y: y0! }, { x: x + 0.028 + biais, y: y1! }, { ep: 0.012, graine: graine + i, effile: false });
    }
  }
  // L'épaisseur du toit fait de l'ombre sur le bord d'où vient la lumière.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha('#0d070c', 0.24);
  ctx.translate(L.x * 0.05, L.y * 0.05);
  for (const w of [0.34, 0.22, 0.12]) {
    ctx.lineWidth = w;
    tracer(ctx, forme);
    ctx.stroke();
  }
  ctx.restore();
}

/** Contour déchiré, plus long dans la pente. `t` : rugosité. */
function dechirure(rx: number, ry: number, graine: number, t = 0.3): Vec[] {
  const n = Math.max(26, Math.round((rx + ry) * 40));
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 1 - t * 0.5 + t * (0.7 * bruit1(Math.cos(a) * 1.7 + Math.sin(a) * 2.3 + 9, graine) + 0.5 * hacher(i, graine, 31));
    return { x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k };
  });
}
/** Trou d'un toit de bois ou de terre : des pièces entières manquent, rang par rang. */
function cellules(r: number, [rang, large]: readonly [number, number], graine: number): Vec[] {
  const rangs = Math.max(2, Math.round((r * 2.1) / rang));
  const gauche: Vec[] = [];
  const droite: Vec[] = [];
  for (let i = 0; i < rangs; i++) {
    const u = ((i + 0.5) / rangs) * 2 - 1;
    const l = Math.max(large, r * Math.sqrt(1 - u * u * 0.75));
    const pas = (v: number): number => (Math.round(v / large) + (i & 1) * 0.5) * large;
    const [y0, y1] = [pas(-l * (0.75 + 0.5 * hacher(i, graine, 1))), pas(l * (0.6 + 0.5 * hacher(i, graine, 2)))];
    const [x0, x1] = [(i - rangs / 2) * rang, (i + 1 - rangs / 2) * rang];
    const e = 0.03 * (hacher(i, graine, 3) - 0.5);
    gauche.push({ x: x0 + e, y: y0 }, { x: x1 - e, y: y0 });
    droite.push({ x: x0 - e, y: Math.max(y1, y0 + large) }, { x: x1 + e, y: Math.max(y1, y0 + large) });
  }
  return [...gauche, ...droite.reverse()];
}

/** Brins qui pendent sur le bord d'un trou, tous dans le sens de la pente. */
function franges(ctx: Ctx, bord: readonly Vec[], graine: number, teintes: readonly string[], long: number, dehors = 0.5): void {
  ctx.lineCap = 'round';
  teintes.forEach((c, k) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = k ? 0.021 : 0.034;
    ctx.beginPath();
    bord.forEach((p, i) => {
      const q = bord[(i + 1) % bord.length]!;
      for (let j = 0; j < 3; j++) {
        const h = hacher(i, j, graine, k);
        if (h < 0.25) continue;
        const t = (j + hacher(i, j, graine, k + 5)) / 3;
        const o = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
        // En haut, les brins tombent dans le vide ; ailleurs, ils s'écartent un peu du trou.
        const l = long * (0.4 + h) * (o.x < 0 ? 1 : dehors);
        const e = (hacher(i, j, graine, k + 9) - 0.5) * 0.16 + Math.sign(o.y) * (o.x < 0 ? 0 : 0.03);
        ctx.moveTo(o.x - l * 0.45, o.y - e * 0.3);
        ctx.quadraticCurveTo(o.x, o.y, o.x + l * 0.6, o.y + e);
      }
    });
    ctx.stroke();
  });
}

/** Paille ou pièce neuve de la réparation. */
const NEUVE: Readonly<Partial<Record<string, string>>> = { chaume: eclaircir(PALETTE.paille, 0.14), bardeaux: '#c08f5e' };

/** Trous, bottes arrachées, brûlé et reprises : par-dessus la neige, qui n'y tient guère. */
export function trouer(ctx: Ctx, u: ToitUse, m: MateriauToit, couvrir: Couvrir, hiver: { neige: number; nuit: number } | null): void {
  const paille = u.famille === 'chaume';
  const ombre = assombrir(m.teinte, 0.62);
  for (const l of u.lieux) {
    const { pan, c, r, graine: g } = l;
    /** Un peu de neige sur ce qui n'est pas le vide. */
    const poudrer = (formes: readonly (readonly Vec[])[], part: number): void => {
      if (hiver) neigeSur(ctx, formes, hiver.neige * part, hiver.nuit, { graine: g, taille: 0.7, regle: 'evenodd' });
    };
    if (l.refait < 1) rogner(ctx, pan.visibles, () => surLePan(ctx, pan, c, () => {
      const trou = paille ? dechirure(r * 1.2, r * 0.9, g) : cellules(r, pieceDe(m), g);
      if (l.genre === 'brule') {
        const [rx, ry] = [Math.min(1.5, r * 3), Math.min(1.15, r * 2.4)];
        // Le feu monte : la tache est plus haute que son foyer.
        const tache = (k: number, sel: number): Vec[] => dechirure(rx * k, ry * k, g + sel, 0.42).map((p) => ({ x: p.x - rx * 0.16 * k, y: p.y }));
        for (let i = 0; i < 8; i++) remplir(ctx, tache(1.3 - i * 0.08, i), alpha(i < 4 ? '#5f3a1f' : '#33211e', i < 4 ? 0.17 : 0.26));
        const noir = tache(0.72, 20);
        remplir(ctx, noir, alpha('#1f1618', 0.86));
        // Paille carbonisée, encore peignée dans la pente.
        for (const [k, t, o] of [[0, '#120b0e', 0.8], [1, '#4c3a36', 0.7], [2, '#7d6e68', 0.4]] as const) petitsTraits(ctx, tache(0.98, 30), { graine: g + k, densite: paille ? 110 : 45, longueur: 0.24, angle: 0, desordre: 0.22, ep: 0.02, couleur: t, opacite: o });
        // Cendre au bord.
        for (let i = 0; i < 26; i++) {
          const a = hacher(i, g, 51) * 6.283;
          const d = 0.55 + 0.4 * hacher(i, g, 52);
          remplir(ctx, ovale(Math.cos(a) * rx * d - rx * 0.14, Math.sin(a) * ry * d, 0.02 + 0.03 * hacher(i, g, 53), 0.018, i, 0.3), alpha(i % 3 ? '#a59a92' : '#d2cac0', 0.5));
        }
        poudrer([tache(1.05, 1), trou], 0.55);
        fond(ctx, trou, m, g, 'brule');
        franges(ctx, trou, g, ['#120b0e', '#3a2a28', '#6a5650'], 0.2, 0.3);
        contourEncre(ctx, trou, { ep: TRAIT.fin, graine: g, couleur: '#120b0e' });
        return;
      }
      if (l.genre === 'arrache') {
        // La couche du dessus est partie : dessous, une paille sombre et tassée, et au milieu le lattis.
        const plaie = paille ? dechirure(r * 2, r * 1.55, g + 3, 0.36) : cellules(r * 1.6, pieceDe(m), g + 3);
        ombreContact(ctx, plaie, 0.1, 0.35);
        remplir(ctx, plaie, assombrir(m.teinte, 0.36));
        if (paille) {
          for (const [k, t] of [[0, assombrir(m.teinte, 0.6)], [1, m.teinte], [2, assombrir(m.teinte, 0.22)]] as const) petitsTraits(ctx, plaie, { graine: g + k, densite: 95, longueur: 0.3, angle: 0, desordre: 0.3, ep: 0.022, couleur: t, opacite: 0.75 });
        } else for (let i = -3; i < 4; i++) ligneEncre(ctx, { x: i * 0.23, y: -r * 2 }, { x: i * 0.23, y: r * 2 }, { ep: 0.02, graine: g + i, effile: false, couleur: alpha(PALETTE.encre, 0.35) });
        poudrer([plaie, trou], 0.6);
        // Cassure fraîche : des brins clairs, pas encore passés par la pluie.
        const clair = melanger(m.teinteClaire, NEUVE[m.texture] ?? m.teinteClaire, 0.65);
        if (paille) franges(ctx, plaie, g + 5, [ombre, m.teinte, clair, eclaircir(clair, 0.2)], 0.34, 0.8);
        else contourEncre(ctx, plaie, { ep: TRAIT.moyen, graine: g + 4, couleur: clair });
        contourEncre(ctx, plaie, { ep: TRAIT.fin * 0.8, graine: g + 4, couleur: ombre });
      } else if (paille) {
        for (let i = 0; i < 6; i++) remplir(ctx, dechirure(r * (1.9 - i * 0.12), r * (1.5 - i * 0.1), g + 2, 0.2), alpha(PALETTE.fondOmbre, 0.07));
      } else ombreContact(ctx, trou, 0.09, 0.45);
      fond(ctx, trou, m, g, 'bois');
      if (paille) franges(ctx, trou, g, [ombre, assombrir(m.teinte, 0.3), m.teinteClaire], l.genre === 'arrache' ? 0.2 : 0.28);
      contourEncre(ctx, trou, { ep: TRAIT.fin * 1.3, graine: g, couleur: paille ? assombrir(m.teinte, 0.75) : PALETTE.encre });
    }));
    if (l.refait > 0 && u.frais > 0) refaire(ctx, l, u, m, couvrir, hiver);
  }
}

/** La reprise monte de l'égout vers le faîte, rang après rang, comme on couvre un toit. */
function refaire(ctx: Ctx, l: Lieu, u: ToitUse, m: MateriauToit, couvrir: Couvrir, hiver: { neige: number; nuit: number } | null): void {
  const { pan, c, r, graine: g } = l;
  const k = l.genre === 'brule' ? 3 : l.genre === 'arrache' ? 2.15 : 1.5;
  const [rx, ry] = [Math.min(1.6, r * k) + 0.12, Math.min(1.25, r * k * 0.82) + 0.14];
  const teinte = melanger(m.teinte, NEUVE[m.texture] ?? eclaircir(m.teinteClaire, 0.12), 0.88 * u.frais);
  const paille = u.famille === 'chaume';
  const haut = rx - 2 * rx * l.refait;
  const [rang, large] = pieceDe(m);
  const forme: Vec[] = [];
  if (paille) forme.push(...botte(rx - haut, ry * 2, g + 8).map((p) => ({ x: p.x + (rx + haut) / 2, y: p.y })));
  else {
    // Des pièces entières : le bord avance d'un demi-joint à chaque rang.
    const n = Math.max(1, Math.round((rx - haut) / rang));
    const dent = (i: number): number => (i & 1 ? 0.5 : 0) * large;
    for (let i = 0; i < n; i++) forme.push({ x: rx - i * rang, y: ry - dent(i) }, { x: rx - (i + 1) * rang, y: ry - dent(i) });
    for (let i = n - 1; i >= 0; i--) forme.push({ x: rx - (i + 1) * rang, y: -ry - dent(i) }, { x: rx - i * rang, y: -ry - dent(i) });
  }
  const monde = versMaison(pan, c, forme);
  rogner(ctx, pan.visibles, () => {
    ombreContact(ctx, monde, 0.1, 0.4 * u.frais);
    couvrir(pan, monde, teinte);
    if (u.frais > 0.25) contourEncre(ctx, monde, { ep: TRAIT.fin * (paille ? 0.9 : 1.1), graine: g, couleur: alpha(assombrir(m.teinte, 0.7), u.frais) });
    if (hiver) neigeSur(ctx, [monde], hiver.neige * 0.45, hiver.nuit, { graine: g, taille: 0.8 });
    if (!paille || u.frais < 0.25) return;
    surLePan(ctx, pan, c, () => {
      // Baguettes de noisetier qui tiennent la paille neuve.
      for (const x of [rx - 0.24, 0, -rx + 0.3]) {
        if (x < haut + 0.12) continue;
        for (const [ep, couleur] of [[0.058, PALETTE.encre], [0.032, PALETTE.boisClair]] as const) ligneEncre(ctx, { x, y: -ry + 0.05 }, { x, y: ry - 0.05 }, { ep, graine: g + Math.round(x * 9), effile: false, tremblement: 0.02, couleur: alpha(couleur, u.frais) });
      }
    });
  });
}

// ───────────── Au pied du mur ─────────────

/** Ce que la tempête a jeté au sol, sous le pan touché. `debord` : celui du toit. */
export function joncher(ctx: Ctx, toit: Toit, u: ToitUse, m: MateriauToit, env: Env): void {
  const neige = etatDe(env)?.neige ?? 0;
  for (const l of u.lieux) {
    // Réparé : on a ramassé.
    if (l.genre !== 'arrache' || l.refait > 0.5) continue;
    const f = l.pan.altitude;
    const pente = Math.hypot(f.a, f.b);
    const chute = (f.a * l.c.x + f.b * l.c.y + f.c) / (pente * pente);
    const egout = { x: l.c.x - f.a * chute, y: l.c.y - f.b * chute };
    const { graine: g, pan } = l;
    const pied = (d: number, t: number): Vec => {
      const q = tourner({ x: d, y: t }, pan.angle);
      return { x: egout.x + q.x, y: egout.y + q.y };
    };
    // Une aile est dessous : tout est resté sur son toit.
    if (toit.altitude(pied(0.4, 0)) > 0) continue;
    const clair = melanger(m.teinteClaire, NEUVE[m.texture] ?? m.teinteClaire, 0.5);
    ctx.save();
    ctx.lineCap = 'round';
    if (u.famille === 'chaume') {
      for (const [k, c] of [[0, alpha(PALETTE.fondOmbre, 0.4)], [1, assombrir(clair, 0.3)], [2, clair], [3, eclaircir(clair, 0.3)]] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = k ? 0.022 : 0.045;
        ctx.beginPath();
        for (let i = 0; i < 46; i++) {
          const j = k ? i + k * 46 : i + 92;
          const p = pied(0.12 + 0.8 * hacher(j, g, 61) ** 1.3, (hacher(j, g, 62) + hacher(j, g, 63) - 1) * 1.25);
          const a = hacher(j, g, 64) * 6.283;
          const d = 0.07 + 0.11 * hacher(j, g, 65);
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
        }
        ctx.stroke();
      }
    }
    const n = u.famille === 'chaume' ? 2 : 5;
    for (let i = 0; i < n; i++) {
      const p = pied(0.32 + 0.4 * hacher(i, g, 66), ((i + 0.5) / n - 0.5) * 1.5 + 0.3 * (hacher(i, g, 67) - 0.5));
      const a = hacher(i, g, 68) * 3.14;
      const forme = u.famille === 'chaume' ? botte(0.5, 0.26, g + i).map((q) => ({ x: p.x + tourner(q, a).x, y: p.y + tourner(q, a).y })) : rectangle(p.x, p.y, 0.34, 0.16, a);
      ombreContact(ctx, forme, 0.08, 0.5);
      if (u.famille === 'chaume') {
        chaume(ctx, forme, { graine: g + i, angle: a, teinte: clair, usure: 0.4 });
        const lien = [-0.12, 0.12].map((y) => { const q = tourner({ x: -0.03, y }, a); return { x: p.x + q.x, y: p.y + q.y }; }) as [Vec, Vec];
        ligneEncre(ctx, lien[0], lien[1], { ep: 0.035, graine: g, effile: false, couleur: PALETTE.boisFonce });
      } else bardeaux(ctx, forme, { graine: g + i, angle: a, teinte: m.teinteClaire, rang: 0.5, largeur: 0.2, usure: 0.6 });
      contourEncre(ctx, forme, { ep: TRAIT.fin, graine: g + i, couleur: assombrir(m.teinte, 0.72) });
      if (neige > 0.002) neigeSur(ctx, [forme], neige * 0.7, env.nuit, { graine: g + i, taille: 0.6 });
    }
    ctx.restore();
  }
}

// ───────────── Le petit feu ─────────────

/** Le feu et sa fumée reviennent à l'identique après ce temps (s) : de quoi en faire un film sans couture. */
export const PERIODE_FEU = 1 / 0.35;

export interface FeuDeToit {
  /** 0..1 : force des flammes. 0 : elles sont éteintes, il ne reste qu'un filet de fumée. */
  force: number;
  /** Même point que `EtatDuToit.brule`, dans le repère de la maison. Absent : la même place tirée de la graine. */
  ou?: Vec;
}
/** Flammes, lueur et fumée au-dessus de la tache noire, dans le repère de la maison. */
export function feuSurLeToit(toit: Toit, { force, ou }: FeuDeToit, graine: number): { objet: ObjetScene; ou: Vec } | null {
  const l = lieuDuFeu(toit, surfaces(toit), ou ?? true, graine);
  if (!l) return null;
  const { c, r } = l;
  const f = borne(force);
  const objet: ObjetScene = {
    couche: 'toit',
    dessiner(ctx, env) {
      const tau = ((env.temps / PERIODE_FEU) % 1) * Math.PI * 2;
      if (f > 0.01) {
        const R = 1.1 + 0.9 * f;
        const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, R);
        const bat = 1 + 0.1 * Math.sin(tau * 3) + 0.06 * Math.sin(tau * 7 + 1);
        g.addColorStop(0, alpha(PALETTE.flamme, 0.6 * f * bat));
        g.addColorStop(0.4, alpha(PALETTE.braise, 0.34 * f * bat));
        g.addColorStop(1, alpha(PALETTE.braise, 0));
        ctx.fillStyle = g;
        ctx.fillRect(c.x - R, c.y - R, R * 2, R * 2);
        // Quatre foyers qui se rejoignent, chacun bordé de langues : elles se couchent toutes un peu dans le vent, vers le haut à droite.
        const T = (0.2 + 0.48 * f) * (r / 0.42);
        const foyers = [[0, 0, 1], [-0.75, 0.42, 0.72], [0.72, 0.5, 0.66], [0.2, -0.78, 0.78], [-0.62, -0.55, 0.55]] as const;
        const n = 7;
        const pas = 6.283 / n;
        ctx.lineJoin = 'round';
        for (const [k, couleur, contour] of [[1, '#d64a1f', '#5a1c18'], [0.8, '#f27c2c', null], [0.57, PALETTE.flamme, null], [0.31, '#fff0b8', null]] as const) {
          ctx.beginPath();
          foyers.forEach(([fx, fy, t], j) => {
            const [x0, y0] = [c.x + fx * T, c.y + fy * T * 0.85];
            const R = T * t * k;
            const p = (a: number, d: number): [number, number] => [x0 + Math.cos(a) * d * R + 0.3 * T * t * (1 - k) + 0.16 * R * d * d, y0 + Math.sin(a) * d * R - 0.3 * T * t * (1 - k) - 0.16 * R * d * d];
            const base = graine + j * 1.3;
            ctx.moveTo(...p(base - pas / 2, 0.56));
            for (let i = 0; i < n; i++) {
              const a = base + i * pas;
              const l = 0.9 + 0.35 * hacher(graine, i, j) + 0.13 * Math.sin(tau * (3 + (i % 3)) + i * 2.1 + j);
              const boucle = pas * (0.5 + 0.35 * hacher(graine, i, j, 2)) + 0.16 * Math.sin(tau * (2 + (i % 2)) + i * 1.7);
              ctx.bezierCurveTo(...p(a - pas * 0.3, l * 0.85), ...p(a + pas * 0.1, l * 0.95), ...p(a + boucle, l));
              ctx.bezierCurveTo(...p(a + pas * 0.42, l * 0.8), ...p(a + pas * 0.36, 0.6), ...p(a + pas / 2, 0.56));
            }
            ctx.closePath();
          });
          if (contour) {
            ctx.strokeStyle = contour;
            ctx.lineWidth = 0.05;
            ctx.stroke();
          }
          ctx.fillStyle = couleur;
          ctx.fill();
        }
        for (let i = 0; i < 10; i++) {
          const t = (hacher(i, graine, 95) + env.temps / PERIODE_FEU) % 1;
          const a = hacher(i, graine, 96) * 6.283;
          remplir(ctx, ovale(c.x + Math.cos(a) * 0.4 + t * 1.3, c.y + Math.sin(a) * 0.35 - t * 1.2, 0.024 * (1 - t) + 0.008, 0.018, i, 0), alpha(i % 2 ? PALETTE.flamme : PALETTE.braise, f * (1 - t)));
        }
      }
      // Fumée sombre du chaume ; un mince filet gris une fois le feu éteint.
      const n = f > 0.01 ? 15 : 9;
      const epais = 0.62 + 0.75 * f;
      const ton = melanger('#cfc6bd', '#5c5152', f);
      for (let i = 0; i < n; i++) {
        const t = (i + ((env.temps / PERIODE_FEU) % 1)) / n;
        const x = c.x + 0.1 + t * (1.3 + 0.9 * f) + Math.sin(t * 7 + graine) * 0.2 * (0.3 + t);
        const y = c.y - 0.1 - t * (1.2 + 0.8 * f) + Math.cos(t * 6 + graine) * 0.14 * t;
        const q = (0.14 + t * 0.55) * epais;
        const a = 0.62 * (1 - t) ** 1.1 * Math.min(1, t * 3.5 + 0.05);
        for (const k of [1, 0.72, 0.44]) remplir(ctx, ovale(x - q * (1 - k) * 0.3, y - q * (1 - k) * 0.3, q * k, q * k * 0.86, graine + i, 0.12), alpha(k < 0.5 ? eclaircir(ton, 0.18) : ton, a * 0.62));
      }
    },
    lumieres: (): Lumiere[] => (f > 0.01 ? [lumiereFlamme(c.x, c.y, 3 + 3 * f, 0.6 + 0.8 * f)] : []),
  };
  return { objet, ou: c };
}
