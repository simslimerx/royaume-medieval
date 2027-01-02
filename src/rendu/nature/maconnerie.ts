import type { Climat } from '../../carte/contrat';
import { creerAlea, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { ajouter, ajouterArrondi, tracer } from '../encre';
import { contourDentele, decaler, normaleEn, ovale, rectangle, ruban } from '../formes';
import { moellon } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { dallesIrregulieres, lisiere } from '../textures';
import { ombreInterne, ombreVolume, versLumiere } from '../volume';
import { type Ctx, type Plaque, eparpiller, mousser, neigeDe, neiger, touffes, verdure } from './outils';

/** Vieilles maçonneries : murs écroulés pierre à pierre, blocs tombés, dallages que l'herbe reprend. */

export interface Pierre {
  forme: Vec[];
  /** Hauteur du lit où elle repose, en mètres. */
  h: number;
  teinte: string;
  graine: number;
}

export interface Mur {
  pierres: Pierre[];
  forme: Vec[];
  /** Tronçons pour l'ombre portée. */
  troncons: { poly: Vec[]; h: number }[];
  mousse: Plaque[];
  graine: number;
}

export interface DemandeMur {
  trace: readonly Vec[];
  largeur: number;
  /** Hauteur (m) le long du mur, t de 0 à 1. Sous 0,12 m, il ne reste que des pierres éparses. */
  hauteur: (t: number) => number;
  graine: number;
  teinte?: string;
  mousse?: number;
  /** Longueur moyenne des pierres (m). */
  pierre?: number;
}

/** Point et tangente à l'abscisse s d'une ligne brisée. */
function parcours(trace: readonly Vec[]): { longueur: number; en: (s: number, cote: number) => Vec } {
  const cumul = [0];
  for (let i = 1; i < trace.length; i++) cumul.push(cumul[i - 1]! + Math.hypot(trace[i]!.x - trace[i - 1]!.x, trace[i]!.y - trace[i - 1]!.y));
  const longueur = cumul[cumul.length - 1]!;
  return {
    longueur,
    en(s, cote) {
      const u = Math.max(0, Math.min(longueur, s));
      let i = 0;
      while (i < trace.length - 2 && u > cumul[i + 1]!) i++;
      const t = (u - cumul[i]!) / (cumul[i + 1]! - cumul[i]! || 1);
      const [a, b] = [trace[i]!, trace[i + 1]!];
      const [na, nb] = [normaleEn(trace, i, false), normaleEn(trace, i + 1, false)];
      return { x: a.x + (b.x - a.x) * t + (na.x + (nb.x - na.x) * t) * cote, y: a.y + (b.y - a.y) * t + (na.y + (nb.y - na.y) * t) * cote };
    },
  };
}

/** Ajoute des points près des angles : l'onglet reste dans le coin, les pierres courantes restent d'équerre. */
function preciser(trace: readonly Vec[], largeur: number): Vec[] {
  return trace.flatMap((a, i) => {
    const b = trace[i + 1];
    if (!b) return [a];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const k = Math.min(0.3, (largeur * 0.62) / l);
    const p = (t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    return l < largeur ? [a] : [a, p(k), p(1 - k)];
  });
}

export function creerMur(d: DemandeMur): Mur {
  const { graine, largeur } = d;
  const alea = creerAlea(graine + 0.29);
  const teinte = d.teinte ?? PALETTE.pierreClaire;
  const p = parcours(preciser(d.trace, largeur));
  const H = Math.max(0.3, ...Array.from({ length: 21 }, (_, i) => d.hauteur(i / 20)));
  const rangs = Math.max(1, Math.round(largeur / 0.34));
  const l0 = d.pierre ?? 0.52;
  const pierres: Pierre[] = [];
  for (let r = 0; r < rangs; r++) {
    // Les parements sont en belles pierres, le cœur du mur en blocage plus menu.
    const coeur = rangs > 2 && r > 0 && r < rangs - 1;
    const c0 = (r / rangs - 0.5) * largeur;
    const c1 = ((r + 1) / rangs - 0.5) * largeur;
    let s = -alea.entre(0, l0 * 0.5);
    while (s < p.longueur - 0.04) {
      const l = l0 * alea.entre(0.7, 1.35) * (coeur ? 0.7 : 1);
      const [a, b] = [Math.max(0, s), Math.min(p.longueur, s + l)];
      s += l;
      if (b - a < 0.1) continue;
      const h = d.hauteur((a + b) / 2 / p.longueur) * (coeur ? 0.9 : 1) + alea.entre(-0.14, 0.14);
      if (alea.chance(h < 0.14 ? 0.62 : h < 0.6 ? 0.3 : h < 1.1 ? 0.09 : 0.02)) continue;
      const j = 0.012;
      // Plus le mur est bas, plus ses pierres ont bougé.
      const e = (): number => alea.entre(-1, 1) * (0.024 + 0.05 * Math.max(0, 0.7 - h));
      const q = 0.5 * (a + b);
      const forme = [p.en(a + j, c0 + j + e()), p.en(q, c0 + j + e()), p.en(b - j, c0 + j + e()), p.en(b - j, c1 - j + e()), p.en(q, c1 - j + e()), p.en(a + j, c1 - j + e())];
      const c = melanger(assombrir(teinte, 0.34), eclaircir(teinte, 0.12), Math.min(1, Math.max(0, h / H)));
      pierres.push({ forme, h: Math.max(0.08, h), teinte: hacher(graine, pierres.length, 31) < 0.2 ? melanger(c, PALETTE.mousse, 0.32) : c, graine: graine * 3 + pierres.length });
    }
  }
  pierres.sort((a, b) => a.h - b.h);
  const n = Math.max(2, Math.round(p.longueur / 0.8));
  const troncons = Array.from({ length: n }, (_, i) => {
    const [a, b] = [(i / n) * p.longueur, ((i + 1) / n) * p.longueur];
    const k = largeur / 2 - 0.02;
    return { poly: [p.en(a, -k), p.en(b, -k), p.en(b, k), p.en(a, k)], h: d.hauteur((i + 0.5) / n) };
  }).filter((t) => t.h > 0.1);
  const mousse = Array.from({ length: Math.round(p.longueur * 1.5 * (d.mousse ?? 0.6)) }, () => {
    const q = p.en(alea.suivant() * p.longueur, alea.entre(-0.55, 0.55) * largeur);
    return { ...q, r: alea.entre(0.06, 0.2) };
  });
  return { pierres, forme: ruban(d.trace, largeur), troncons, mousse, graine };
}

/** Pierres posées les unes sur les autres : contour commun épais, ombre franche des plus hautes sur les plus basses. */
export function peindrePierres(ctx: Ctx, pierres: readonly Pierre[], climat?: Climat, trait = 0.085): void {
  const L = versLumiere(ctx);
  const neige = neigeDe(climat);
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [ep, c] of [[0.34, alpha(PALETTE.fondOmbre, 0.13)], [0.2, alpha(PALETTE.fondOmbre, 0.2)], [trait, PALETTE.encre]] as const) {
    ctx.beginPath();
    for (const p of pierres) ajouterArrondi(ctx, p.forme, 0.05);
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke();
  }
  ctx.fillStyle = assombrir(PALETTE.joint, 0.5);
  ctx.fill();
  for (const p of pierres) {
    const e = Math.min(0.13, 0.02 + p.h * 0.035);
    ctx.beginPath();
    ajouterArrondi(ctx, p.forme.map((q) => ({ x: q.x - L.x * e, y: q.y - L.y * e })), 0.05);
    ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.42);
    ctx.fill();
    moellon(ctx, p.forme, melanger(p.teinte, PALETTE.neige, neige * 0.25), p.graine, { ep: 0.024 });
  }
  ctx.restore();
}

export function peindreMur(ctx: Ctx, m: Mur, climat?: Climat): void {
  peindrePierres(ctx, m.pierres, climat);
  mousser(ctx, m.mousse, m.graine, climat);
  neigerPierres(ctx, m.pierres, climat, m.graine);
}

/** Neige sur les pierres elles-mêmes, jamais dans les vides. */
export function neigerPierres(ctx: Ctx, pierres: readonly Pierre[], climat: Climat | undefined, graine: number): void {
  const neige = neigeDe(climat);
  if (neige <= 0.002 || !pierres.length) return;
  ctx.save();
  ctx.beginPath();
  for (const p of pierres) ajouterArrondi(ctx, decaler(p.forme, -0.012), 0.05);
  ctx.clip();
  const tous = pierres.flatMap((p) => p.forme);
  const [x0, x1] = [Math.min(...tous.map((p) => p.x)), Math.max(...tous.map((p) => p.x))];
  const [y0, y1] = [Math.min(...tous.map((p) => p.y)), Math.max(...tous.map((p) => p.y))];
  neiger(ctx, [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], neige, graine, { grain: 1.7, retard: (p) => 1.05 + 0.75 * hacher(Math.floor(p.x * 2), Math.floor(p.y * 2), graine) });
  ctx.restore();
}

export const ombreMur = (ctx: Ctx, env: Env, m: Mur): void => m.troncons.forEach((t) => ombreVolume(ctx, t.poly, t.h, env));

/** Blocs taillés tombés au sol. */
export function blocsTombes(places: readonly (Vec & { t: number; a?: number })[], graine: number, teinte: string = PALETTE.pierreClaire): Pierre[] {
  return places
    .map((p, i) => {
      const l = p.t * (0.8 + 0.45 * hacher(i, graine, 51));
      const h = p.t * (0.58 + 0.3 * hacher(i, graine, 52));
      const forme = rectangle(p.x, p.y, l, h, p.a ?? hacher(i, graine, 53) * 6.283).map((q, k) => ({ x: q.x + (hacher(i, k, graine, 54) - 0.5) * p.t * 0.3, y: q.y + (hacher(i, k, graine, 55) - 0.5) * p.t * 0.3 }));
      const c = varierDe(teinte, hacher(i, graine, 56), hacher(i, graine, 57), 0.13);
      return { forme, h: p.t * 0.5, teinte: hacher(i, graine, 58) < 0.22 ? melanger(c, PALETTE.mousse, 0.35) : assombrir(c, 0.1), graine: graine + i * 7 };
    })
    .sort((a, b) => a.h - b.h);
}

/** Semis de blocs qui ne se chevauchent presque pas. `tirer` propose des places, `t` leur taille. */
export function semerBlocs(nb: number, graine: number, tirer: (alea: ReturnType<typeof creerAlea>) => Vec & { t: number }): (Vec & { t: number })[] {
  const alea = creerAlea(graine + 0.53);
  const res: (Vec & { t: number })[] = [];
  for (let i = 0; i < nb * 8 && res.length < nb; i++) {
    const p = tirer(alea);
    if (res.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > (p.t + q.t) * 0.42)) res.push(p);
  }
  return res;
}

export const ombrePierres = (ctx: Ctx, env: Env, pierres: readonly Pierre[]): void => pierres.forEach((p) => ombreVolume(ctx, p.forme, p.h, env));

/** Lisière d'herbe qui disparaît sous la neige. */
export function ourler(ctx: Ctx, contour: readonly Vec[], graine: number, teinte: string, neige: number, ferme = true): void {
  if (neige > 0.995) return;
  ctx.save();
  ctx.globalAlpha *= 1 - neige;
  lisiere(ctx, contour, { graine, teinte, ferme });
  ctx.restore();
}

/** Dallage ancien que l'herbe reprend par plaques. `trous` : là où il a disparu. */
export function vieuxDallage(ctx: Ctx, forme: readonly Vec[], graine: number, o: { climat?: Climat; teinte?: string; taille?: number; trous?: number } = {}): void {
  const neige = neigeDe(o.climat);
  const vert = melanger(verdure(melanger(PALETTE.herbe, PALETTE.herbeFoncee, 0.38), o.climat), PALETTE.neige, neige * 0.92);
  const bord = contourDentele(forme, 0.16, graine, 0.24);
  dallesIrregulieres(ctx, bord, { graine, taille: o.taille ?? 0.62, teinte: o.teinte ?? melanger(PALETTE.pave, PALETTE.pierreGrise, 0.35), mousse: 1, usure: 1 });
  ombreInterne(ctx, bord, 0.4, 0.3);
  const points = eparpiller(bord, o.trous ?? 7, graine);
  ctx.save();
  tracer(ctx, bord);
  ctx.clip();
  points.forEach((p, i) => {
    const r = 0.3 + 0.6 * hacher(i, graine, 61);
    const tache = contourDentele(ovale(p.x, p.y, r * 0.95, r * 0.62, graine + i, 0.28, hacher(i, graine, 62) * 3), 0.12, graine + i, 0.16);
    ctx.beginPath();
    ajouter(ctx, tache);
    ctx.fillStyle = vert;
    ctx.fill();
    ourler(ctx, tache, graine + i, vert, neige);
  });
  touffes(ctx, eparpiller(bord, (o.trous ?? 7) * 4, graine + 9), 0.17, graine, o.climat);
  neiger(ctx, bord, neige, graine + 4, { retard: () => 1.1 });
  ctx.restore();
  ourler(ctx, bord, graine, vert, neige);
}
