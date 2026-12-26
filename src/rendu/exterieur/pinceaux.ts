import { type Alea, creerAlea } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, remplir } from '../encre';
import { ovale } from '../formes';
import { PALETTE, alpha, assombrir } from '../palette';
import { bomber, ombreContact, ombreVolume } from '../volume';
import { piedDeTronc } from './arbres';
import { type Cycle, type Feuillage, HERBACE, type TeintesFeuillage, type Touffe, creerTouffe, teintesDeNuit, teintesDeSaison, unFeston } from './feuillage';
import { type Quatre, etatDe, etatPropre, fondre } from './saisons';
import { semer } from './vegetation';

/** Outils partagés par les plantes : lames (feuilles longues, tiges, branches), touffes éparses, ombres pointues. */

type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------- Lames

/** Forme allongée autour d'un axe : une moitié prend la lumière, l'autre l'ombre. */
export interface Lame {
  axe: Vec[];
  gauche: Vec[];
  droite: Vec[];
  /** Direction moyenne, pour savoir quel flanc regarde la lumière. */
  angle: number;
}

/** Axe courbe qui part de (x, y) dans la direction `a` et tourne de `courbe` radians en chemin. */
export function axeCourbe(x: number, y: number, a: number, l: number, courbe = 0, n = 6): Vec[] {
  const pts: Vec[] = [{ x, y }];
  for (let i = 0; i < n; i++) {
    const b = a + (courbe * (i + 0.5)) / n;
    const p = pts[i]!;
    pts.push({ x: p.x + (Math.cos(b) * l) / n, y: p.y + (Math.sin(b) * l) / n });
  }
  return pts;
}

/** Profil d'une feuille pointue : étroite au pied, ventrue au milieu, fine au bout. */
export const PROFIL_FEUILLE = (t: number): number => Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14) ** 1.1);
/** Profil d'une tige ou d'une branche : s'affine du pied à la pointe. */
export const PROFIL_TIGE = (t: number): number => 1 - 0.8 * t;

/** `large` : largeur maximale (m). `dents` : folioles ou aiguilles de chaque côté, pointées vers le bout. */
export function lame(axe: Vec[], large: number, profil: (t: number) => number = PROFIL_FEUILLE, dents = 0): Lame {
  const n = axe.length - 1;
  const gauche: Vec[] = [];
  const droite: Vec[] = [];
  const poser = (t: number, k: number): void => {
    const s = Math.min(n - 1e-6, t * n);
    const i = Math.floor(s);
    const p = axe[i]!;
    const q = axe[i + 1]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const x = p.x + (q.x - p.x) * (s - i);
    const y = p.y + (q.y - p.y) * (s - i);
    const e = (profil(t) * large * k) / 2;
    const nx = ((q.y - p.y) / l) * e;
    const ny = (-(q.x - p.x) / l) * e;
    gauche.push({ x: x + nx, y: y + ny });
    droite.push({ x: x - nx, y: y - ny });
  };
  if (dents) {
    for (let i = 0; i < dents; i++) {
      poser(i / dents, 0.42);
      poser((i + 0.82) / dents, 1);
    }
  } else for (let i = 0; i <= n; i++) poser(i / n, 1);
  const bout = axe[n]!;
  gauche.push(bout);
  droite.push(bout);
  return { axe, gauche, droite, angle: Math.atan2(bout.y - axe[0]!.y, bout.x - axe[0]!.x) };
}

export const contourLame = (f: Lame): Vec[] => [...f.gauche, ...f.droite.slice(0, -1).reverse()];

/** Cerne, ton clair, puis flanc sombre à l'opposé de la lumière ; `nervure` : couleur d'une ligne centrale. */
export function peindreLame(ctx: Ctx, f: Lame, clair: string, sombre: string, encre: string, ep: number, L: Vec, nervure?: string): void {
  ctx.beginPath();
  ajouter(ctx, contourLame(f));
  if (ep > 0) {
    ctx.strokeStyle = encre;
    ctx.lineWidth = ep * 2;
    ctx.stroke();
  }
  ctx.fillStyle = clair;
  ctx.fill();
  // Le flanc gauche regarde (sin a, -cos a).
  const flanc = Math.sin(f.angle) * L.x - Math.cos(f.angle) * L.y > 0 ? f.droite : f.gauche;
  ctx.beginPath();
  ajouter(ctx, [...flanc, ...[...f.axe].reverse()]);
  ctx.fillStyle = sombre;
  ctx.fill();
  if (nervure) {
    ctx.beginPath();
    ajouter(ctx, f.axe, false);
    ctx.strokeStyle = nervure;
    ctx.lineWidth = TRAIT.detail;
    ctx.stroke();
  }
}

/** Cerne commun, peint avant toutes les lames : il entoure la plante entière. */
export function cernerLames(ctx: Ctx, lames: readonly Lame[], encre: string, ep: number): void {
  ctx.beginPath();
  for (const f of lames) ajouter(ctx, contourLame(f));
  ctx.strokeStyle = encre;
  ctx.lineWidth = ep * 2;
  ctx.stroke();
}

/** 1 = regarde la lumière, -1 = tourne le dos. */
export const face = (a: number, L: Vec): number => Math.cos(a) * L.x + Math.sin(a) * L.y;

/** Couleurs du moment : saison puis nuit. */
export function teintesDuMoment(t: TeintesFeuillage, env: Env, graine = 1, cycle: Cycle = HERBACE): TeintesFeuillage {
  const etat = etatDe(env);
  return teintesDeNuit(etat ? teintesDeSaison(t, etatPropre(etat, graine), cycle, graine) : t, env.nuit);
}

/** La même lame, réduite autour de son pied : elle pousse ou se dessèche. */
export function reduireLame(f: Lame, k: number): Lame {
  if (k >= 0.999) return f;
  const o = f.axe[0]!;
  const m = (pts: Vec[]): Vec[] => pts.map((p) => ({ x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k }));
  return { axe: m(f.axe), gauche: m(f.gauche), droite: m(f.droite), angle: f.angle };
}

// ---------------------------------------------------------------- Feuillage ajouré

/** Petites touffes éparses dans un rond : on voit le sol et les branches entre elles. */
export function grappe(alea: Alea, x: number, y: number, r: number, o: { nb: number; taille: number; dent: number; h: number; rayonArbre: number; ecart?: number }): Touffe[] {
  return semer(alea, o.nb, o.taille * (o.ecart ?? 0.9), () => {
    const a = alea.entre(0, 6.283);
    const d = Math.sqrt(alea.suivant()) * r;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  }).map((p) => {
    const q = Math.hypot(p.x, p.y) / r;
    const X = x + p.x;
    const Y = y + p.y;
    // Chaque touffe suit la rondeur de sa grappe et celle de l'arbre entier.
    const nx = (p.x / r) * 0.5 + (X / o.rayonArbre) * 0.75;
    const ny = (p.y / r) * 0.5 + (Y / o.rayonArbre) * 0.75;
    return creerTouffe(X, Y, o.taille * alea.entre(0.7, 1.3), o.h + (1 - q) * 0.55, nx, ny, o.dent, alea.entre(1, 9999));
  });
}

/**
 * Touffes basses qui couvrent le cœur d'une couronne ajourée : on n'y voit plus le tronc, seulement une ombre plus
 * dense, comme au milieu d'un vrai houppier. Nombre, place et tailles viennent de la graine, pour ne pas se répéter.
 */
export function coeurSombre(graine: number, rayon: number, dent: number): Touffe[] {
  const alea = creerAlea(graine * 3 + 941);
  const [cx, cy] = [alea.entre(-0.07, 0.07) * rayon, alea.entre(-0.07, 0.07) * rayon];
  const nb = alea.entier(5, 7);
  const depart = alea.entre(0, 6.283);
  return Array.from({ length: nb }, (_, i) => {
    const a = depart + ((i + alea.entre(-0.25, 0.25)) / (nb - 1)) * 6.283;
    const d = i ? rayon * alea.entre(0.14, 0.24) : 0;
    return creerTouffe(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rayon * alea.entre(0.14, 0.2), -0.7 + 0.1 * alea.suivant(), Math.cos(a) * 0.12, Math.sin(a) * 0.12, dent, alea.entre(1, 9999));
  });
}

/** Feuillage sans fond ni boule : les trous restent des trous. */
export function feuillageAjoure(touffes: Touffe[], alea: Alea, graine: number, rayon: number, dent: number, saisons: Pick<Feuillage, 'cycle' | 'ramure'> = {}): Feuillage {
  const festons = touffes.map((t) => unFeston(alea, t.x + alea.entre(-0.5, 0.5) * t.r, t.y + alea.entre(-0.5, 0.5) * t.r, dent));
  return { ...saisons, graine, rayon, dent, fond: [], masses: [{ touffes: touffes.sort((a, b) => a.h - b.h) }], branches: [], festons };
}

// ---------------------------------------------------------------- Troncs, ombres, sol

/** Pied du tronc, sous la couronne : visible quand elle s'efface. */
export function tronc(pied: number, graine: number, hauteur: number, couleur: string = PALETTE.bois, dessous?: ObjetScene['dessiner']): ObjetScene {
  const base = piedDeTronc(pied, graine);
  return {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      dessous?.(ctx, env);
      ombreContact(ctx, base, pied * 1.6, 0.5);
      contourEncre(ctx, base, { ep: TRAIT.moyen, graine });
      remplir(ctx, base, couleur);
      bomber(ctx, base, 0.6);
      contourEncre(ctx, ovale(0, 0, pied * 0.6, pied * 0.6, graine, 0.1), { ep: TRAIT.fin, graine, couleur: PALETTE.encreDouce });
    },
    dessinerOmbre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, pied * 0.7, pied * 0.7, graine), hauteur, env),
  };
}

/** Ombre d'un cône : la base à la hauteur `bas`, la pointe au-dessus de (0, 0) à la hauteur `haut`. */
export function ombreCone(ctx: Ctx, base: readonly Vec[], bas: number, haut: number, env: Env): void {
  const { dx, dy } = env.ombre;
  base.forEach((a, i) => {
    const b = base[(i + 1) % base.length]!;
    ctx.beginPath();
    ajouter(ctx, [{ x: a.x + dx * bas, y: a.y + dy * bas }, { x: b.x + dx * bas, y: b.y + dy * bas }, { x: dx * haut, y: dy * haut }]);
    ctx.fill();
  });
}

/** Pétales, feuilles ou fruits tombés autour du pied, en un seul tracé par couleur. `presence` : part visible à chaque saison. */
export function jonchee(graine: number, rayon: number, nb: number, taille: number, couleurs: readonly string[], aplati = 0.55, presence?: Quatre): ObjetScene {
  const alea = creerAlea(graine + 7);
  const lots = couleurs.map((c) => ({
    c,
    pts: Array.from({ length: Math.round(nb / couleurs.length) }, () => {
      const a = alea.entre(0, 6.283);
      const d = rayon * (0.8 + 0.55 * alea.suivant() ** 1.5);
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, a: alea.entre(0, 6.283), r: taille * alea.entre(0.75, 1.25) };
    }),
  }));
  return {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      const etat = etatDe(env);
      const reste = etat ? (presence ? fondre(etat, presence) : 1) * (1 - etat.neige) : 1;
      if (reste <= 0.004) return;
      ctx.save();
      if (etat) ctx.globalAlpha *= reste;
      for (const { c, pts } of lots) {
        ctx.beginPath();
        for (const p of pts) {
          ctx.moveTo(p.x + Math.cos(p.a) * p.r, p.y + Math.sin(p.a) * p.r);
          ctx.ellipse(p.x, p.y, p.r, p.r * aplati, p.a, 0, 6.2832);
        }
        ctx.strokeStyle = alpha(assombrir(c, 0.65), 0.7);
        ctx.lineWidth = TRAIT.detail * 1.6;
        ctx.stroke();
        ctx.fillStyle = c;
        ctx.fill();
      }
      ctx.restore();
    },
  };
}
