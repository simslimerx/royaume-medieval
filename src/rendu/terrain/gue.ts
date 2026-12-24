import type { Carte, Climat } from '../../carte/contrat';
import type { Gue } from '../../carte/gues';
import type { Boite } from '../formes';
import { PALETTE, lireCouleur } from '../palette';
import { TABLE, borner01, bruitDoux, palier, tablesDeBruit, tirer } from './bruit';
import { C, Champs, M, pasDuReseau } from './champs';
import { Pierres, type Trois, rond, troisTons } from './details';
import { couverture, glaceEn, neigeEn, rangNeige } from './sol';
import { BERGE, DEMI, EAUX_TONS, MATIERES, NEIGE, css, gammeAnnee, gammeFixe, plusClair, plusSombre, teinte, vers } from './teintes';
import { type Toile, grille, poserImage } from './toile';

/**
 * Un gué, peint par-dessus le terrain : haut-fond clair, lit de galets, pierres qui affleurent, remous en aval,
 * rives couchées en pente douce. Tout est repéré par rapport au gué : `u` de `a` vers `b`, `v` vers l'aval, en mètres.
 * Rien ne surgit : crue, glace et neige passent par des opacités et des tailles continues.
 */

export interface OptionsGue {
  /** Pixels par mètre : le même que pour `dessinerTerrain`. */
  echelle: number;
  climat: Climat;
  /** Vue de loin : un simple passage clair, lisible à toute échelle. */
  simplifie?: boolean;
  /** Voir `OptionsDessinTerrain`. */
  grossissement?: number;
  /** Eau haute, 0..1 : le haut-fond se noie. Par défaut `crueDe(climat)`. */
  crue?: number;
}

/** Eau haute du dégel : au printemps, tant que la glace n'a pas fini de fondre. Elle est retombée quand le gué rouvre (gel < 0,1). */
export const crueDe = (climat: Climat): number => palier(0.1, 0.3, climat.gel) * borner01(climat.poids.printemps * 2.5);

/** Ce que le dessin déborde des têtes et de la largeur praticable. */
const [BOUT, AMONT, AVAL] = [2, 2.6, 4.2] as const;
/** Largeur minimale du signe vu de loin, en pixels d'écran. */
const SIGNE = 5;
const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;
const ECUME = [240, 246, 240] as const;
/** Clarté du ciel sur une eau mince. */
const CLAIR = [206, 236, 222] as const;

export interface Repere {
  g: Gue;
  /** Unitaires : de a vers b, puis vers l'aval. */
  cx: number;
  cy: number;
  /** Demi-longueur et demi-largeur. */
  l: number;
  w: number;
  graine: number;
}

function repere(g: Gue): Repere {
  const l = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y);
  return { g, cx: (g.b.x - g.a.x) / l, cy: (g.b.y - g.a.y) / l, l: l / 2, w: g.largeur / 2, graine: 1 + Math.round(g.x * 31 + g.y * 577) };
}

/** Rectangle du monde que le dessin d'un gué peut toucher. */
export function empriseGue(g: Gue, marge = 0): Boite {
  const { cx, cy, l, w } = repere(g);
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const u of [-l - BOUT, l + BOUT]) {
    for (const v of [-w - AMONT, w + AVAL]) {
      const [x, y] = [g.x + cx * u + cy * v, g.y + cy * u - cx * v];
      b.x0 = Math.min(b.x0, x - marge);
      b.y0 = Math.min(b.y0, y - marge);
      b.x1 = Math.max(b.x1, x + marge);
      b.y1 = Math.max(b.y1, y + marge);
    }
  }
  return b;
}

/**
 * Peint les gués qui touchent le rectangle [x, x+largeur[ × [y, y+hauteur[ (origine du contexte en (x, y), en mètres).
 * À appeler juste après `dessinerTerrain`, dans le même repère. Ne coûte rien là où il n'y a pas de gué.
 */
export function dessinerGues(ctx: Toile, carte: Carte, gues: readonly Gue[], x: number, y: number, largeur: number, hauteur: number, options: OptionsGue): void {
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  const deborde = options.simplifie ? (SIGNE * (options.grossissement ?? 1)) / options.echelle : 0;
  for (const g of gues) {
    // Rejet rapide, sans calcul : presque toujours suffisant.
    if (Math.abs(g.x - x - largeur / 2) > largeur / 2 + 18 + deborde || Math.abs(g.y - y - hauteur / 2) > hauteur / 2 + 18 + deborde) continue;
    const b = empriseGue(g, deborde);
    const vu = { x0: Math.max(b.x0, zone.x0), y0: Math.max(b.y0, zone.y0), x1: Math.min(b.x1, zone.x1), y1: Math.min(b.y1, zone.y1) };
    if (vu.x0 >= vu.x1 || vu.y0 >= vu.y1) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, largeur, hauteur);
    ctx.clip();
    if (options.simplifie) {
      ctx.translate(-x, -y);
      signe(ctx, repere(g), options);
    } else {
      const lit = lireLit(carte, repere(g), vu, options);
      const [gx, gy] = [grille(vu.x0, vu.x1 - vu.x0, options.echelle), grille(vu.y0, vu.y1 - vu.y0, options.echelle)];
      poserImage(ctx, peindreFond(lit, gx.p0, gy.p0, gx.n, gy.n, options.echelle, options.climat), gx.n, gy.n, gx.p0, gy.p0, options.echelle, x, y);
      ctx.translate(-x, -y);
      peindrePierres(ctx, lit, vu, options.echelle, options.climat);
    }
    ctx.restore();
  }
}

/** Le lit autour d'un gué, relevé tous les 25 cm sur un réseau fixé au monde. */
export interface Lit extends Repere {
  ch: Champs;
  crue: number;
  i0: number;
  j0: number;
  nx: number;
  berge: Float32Array;
  glace: Float32Array;
}
const PAS = 0.25;

/** Lit préparé pour le rectangle utile d'un gué. */
export function lireLit(carte: Carte, r: Repere | Gue, vu: Boite, options: OptionsGue): Lit {
  const q = 'g' in r ? r : repere(r);
  const { climat } = options;
  const m = 1.5;
  const ch = new Champs(carte, vu.x0 - m, vu.y0 - m, vu.x1 + m, vu.y1 + m, pasDuReseau(options.echelle), true);
  const [i0, j0] = [Math.floor(vu.x0 / PAS) - 1, Math.floor(vu.y0 / PAS) - 1];
  const [nx, ny] = [Math.ceil(vu.x1 / PAS) - i0 + 3, Math.ceil(vu.y1 / PAS) - j0 + 3];
  const [berge, glace] = [new Float32Array(nx * ny), new Float32Array(nx * ny)];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [x, y] = [(i0 + i) * PAS, (j0 + j) * PAS];
    berge[j * nx + i] = ch.lire(C.berge, x, y);
    glace[j * nx + i] = glaceEn(ch, x, y, climat.gel);
  }
  return { ...q, ch, crue: borner01(options.crue ?? crueDe(climat)), i0, j0, nx, berge, glace };
}

/** Haut-fond et rives, pixel par pixel : couleur et opacité à poser sur le terrain. Fonction pure. */
export function peindreFond(lit: Lit, px0: number, py0: number, l: number, h: number, e: number, climat: Climat): Uint8ClampedArray<ArrayBuffer> {
  const image = new Uint8ClampedArray(l * h * 4);
  const { taches, grain } = tablesDeBruit();
  const { g, cx, cy, w, crue, i0, j0, nx, berge, glace } = lit;
  const [sable, terre, eau, blanc] = [gammeAnnee(MATIERES[M.rive]!, climat), gammeAnnee(BERGE, climat), gammeAnnee(EAUX_TONS.riviere, climat), gammeFixe(NEIGE)];
  const fin = borner01((e - 7) / 12);
  const { neige } = climat;
  for (let j = 0; j < h; j++) {
    const wy = (py0 + j + 0.5) / e;
    const q = wy / PAS - j0;
    const b0 = Math.floor(q);
    for (let i = 0; i < l; i++) {
      const wx = (px0 + i + 0.5) / e;
      const [dx, dy] = [wx - g.x, wy - g.y];
      const u = dx * cx + dy * cy;
      const v = dx * cy - dy * cx;
      const hors = Math.abs(u) - lit.l;
      if (hors > BOUT || v < -w - AMONT || v > w + AVAL) continue;
      const p = wx / PAS - i0;
      const a0 = Math.floor(p);
      const k = b0 * nx + a0;
      const lire = (a: Float32Array): number => {
        const t = a[k]! + (a[k + 1]! - a[k]!) * (p - a0);
        return t + (a[k + nx]! + (a[k + nx + 1]! - a[k + nx]!) * (p - a0) - t) * (q - b0);
      };
      const n = (f: number, d: number): number => taches[(((wy * f + d + RECUL) & MASQUE) << 9) | ((wx * f + d * 1.7 + RECUL) & MASQUE)]!;
      const [A, B] = [n(37, 41), n(118, 77)];
      const d = lire(berge) + A * 0.08 + B * 0.05;
      const large = (v < 0 ? -v : v * 0.8) + A * 0.42 + B * 0.16;
      const mouille = palier(-0.12, 0.3, d);
      const fond = palier(w + 1.9, w * 0.75, large);
      const rive = palier(w + 1, w * 0.55, large) * palier(-1.9, -0.75, d + A * 0.35) * palier(BOUT, BOUT - 0.7, hors);
      const pris = mouille > 0 ? lire(glace) : 0;
      const alpha = rive * (1 - mouille) * 0.96 + fond * mouille * (0.94 - 0.62 * crue) * (1 - 0.88 * pris);
      if (alpha <= 0.004) continue;
      // Sol de la rive : terre sableuse, assombrie là où l'eau la mouille.
      const ts = (borner01(0.52 + A * 0.13 + B * 0.13 - 0.22 * palier(-0.75, -0.05, d)) * 2 * DEMI | 0) * 3;
      // Eau : le sable transparaît, d'autant moins que le gué est profond, surtout au milieu.
      const creux = borner01(0.26 + g.profondeur * 0.42 + crue * 0.4 + 0.16 * palier(0, 1.8, d) - A * 0.1);
      const te = (borner01(0.1 + creux * 0.34 + B * 0.05) * 2 * DEMI | 0) * 3;
      const tf = (borner01(0.44 + A * 0.12 + B * 0.16) * 2 * DEMI | 0) * 3;
      // Reflets du soleil au fond : un filet clair et brisé.
      const maille = fin > 0 ? Math.abs(n(150, 9) + A * 0.3) : 1;
      const onde = maille < 0.13 ? (1 - maille / 0.13) * 0.42 * fin * mouille * (1 - crue) : 0;
      const gr = grain[(((wy * 150 + RECUL) & MASQUE) << 9) | ((wx * 150 + RECUL) & MASQUE)]! * 5 * fin;
      let cov = 0;
      if (neige > 0 && mouille < 1) cov = couverture(neige, rangNeige(A, B, 0)) * 0.8 * (1 - mouille);
      const tb = (borner01(0.62 - B * 0.14) * 2 * DEMI | 0) * 3;
      const o = (j * l + i) * 4;
      for (let c = 0; c < 3; c++) {
        const sec = (sable[ts + c]! * 0.45 + terre[ts + c]! * 0.55) * (1 - cov) + blanc[tb + c]! * cov;
        const nu = sable[tf + c]! * 0.95;
        const bas = (nu + (eau[te + c]! - nu) * creux) * 0.76 + CLAIR[c]! * 0.24;
        const t = sec + (bas - sec) * mouille;
        image[o + c] = t + (ECUME[c]! - t) * onde - gr;
      }
      image[o + 3] = 255 * alpha;
    }
  }
  return image;
}

/** Galets du fond, pierres qui affleurent, gravier des rives et remous. Chaque pierre appartient au gué, pas au bloc. */
function peindrePierres(ctx: Toile, lit: Lit, vu: Boite, e: number, climat: Climat): void {
  const { g, cx, cy, l, w, graine, crue, ch } = lit;
  const semer = (pas: number, k: number, marge: number, chance: number, faire: (x: number, y: number, v: number, h: number, t: (n: number) => number) => void): void => {
    for (let j = Math.floor((-w - AMONT) / pas); j * pas < w + AVAL; j++) {
      for (let i = Math.floor((-l - 1) / pas); i * pas < l + 1; i++) {
        const h = tirer(i, j, graine + k);
        if (h >= chance) continue;
        const [u, v] = [(i + tirer(i, j, graine + k + 1)) * pas, (j + tirer(i, j, graine + k + 2)) * pas];
        const [x, y] = [g.x + cx * u + cy * v, g.y + cy * u - cx * v];
        if (x < vu.x0 - marge || x > vu.x1 + marge || y < vu.y0 - marge || y > vu.y1 + marge) continue;
        faire(x, y, v, h / chance, (n) => tirer(i, j, graine + k + 3 + n));
      }
    }
  };
  const libre = (x: number, y: number): number => 1 - glaceEn(ch, x, y, climat.gel);
  const fond = (x: number, y: number, v: number): number => palier(w + 1.4, w * 0.8, (v < 0 ? -v : v * 0.8) + (bruitDoux(x / 1.6, y / 1.6, graine) - 0.5) * 1.1);

  // ── Lit de galets, vu à travers l'eau : pas de trait d'encre, des tons noyés.
  const eau = teinte(EAUX_TONS.riviere, 1, climat);
  const noyes = [troisTons(M.calcaire, climat), troisTons(M.granit, climat), troisTons(M.granit, climat, 0.28), troisTons(M.gresRouge, climat)];
  const plats = noyes.map(() => new Path2D());
  const [dessous, lueurs] = [new Path2D(), new Path2D()];
  if (e >= 9) {
    semer(e < 16 ? 0.4 : 0.27, 10, 0.3, 0.86, (x, y, v, h, t) => {
      const d = ch.lire(C.berge, x, y);
      const nappe = bruitDoux(x / 1.1, y / 1.1, graine + 5);
      const k = borner01((fond(x, y, v) * (0.35 + nappe * 1.1) - h * 0.62) * 4) * palier(0.02, 0.25, d) * (1 - crue * 0.8) * libre(x, y);
      if (k < 0.12) return;
      const r = (0.055 + 0.12 * t(0) ** 2) * k * (e < 16 ? 1.35 : 1);
      const a = t(1) * 6.28;
      rond(dessous, x + r * 0.18, y + r * 0.26, r * 1.06, r * 0.82, a);
      rond(plats[Math.floor(t(2) * 3.35)]!, x, y, r, r * 0.76, a);
      if (r * e > 2.4) rond(lueurs, x - r * 0.24, y - r * 0.26, r * 0.42, r * 0.28, a);
    });
    ctx.fillStyle = css(plusSombre(eau, 0.42), 0.5);
    ctx.fill(dessous);
    noyes.forEach((n, i) => {
      ctx.fillStyle = css(vers(lireCouleurCss(n[1]), eau, 0.2 + g.profondeur * 0.38), 0.86);
      ctx.fill(plats[i]!);
    });
    ctx.fillStyle = css(plusClair(eau, 0.62), 0.42);
    ctx.fill(lueurs);
  }

  // ── Remous : l'eau file entre les pierres et se plisse en quittant le haut-fond.
  const [clairs, creux, collerettes] = [new Path2D(), new Path2D(), new Path2D()];
  const filet = (p: Path2D, x: number, y: number, long: number, bosse: number): void => {
    // De (x, y) vers l'aval, d'un trait qui ondule.
    p.moveTo(x, y);
    p.bezierCurveTo(x + cy * long * 0.35 + cx * bosse, y - cx * long * 0.35 + cy * bosse, x + cy * long * 0.65 - cx * bosse, y - cx * long * 0.65 - cy * bosse, x + cy * long, y - cx * long);
  };
  semer(e < 14 ? 0.62 : 0.42, 30, 1.2, 0.8, (x, y, v, h, t) => {
    const sortie = palier(w * 0.35, w + 0.5, v) * palier(w + 3.6, w + 1.3, v);
    const k = borner01((sortie * (0.75 + crue * 0.3) + 0.12 * fond(x, y, v) - h * 0.7) * 3) * palier(0.12, 0.6, ch.lire(C.berge, x, y)) * libre(x, y);
    if (k < 0.1) return;
    filet(t(0) < 0.68 ? clairs : creux, x, y, (0.25 + 0.6 * t(1)) * k, (t(2) - 0.5) * 0.16);
  });

  // ── Pierres qui affleurent, sur les deux bords : jamais dans le passage.
  const tons: readonly Trois[] = [troisTons(M.granit, climat), troisTons(M.granit, climat, 0.18), troisTons(M.calcaire, climat, -0.15)];
  const [hautes, gravier] = [new Pierres(e), new Pierres(e)];
  semer(0.72, 50, 1.5, 0.9, (x, y, v, h, t) => {
    const bord = palier(w * 0.86, w + 0.15, Math.abs(v)) * palier(w + 1.35, w + 0.7, Math.abs(v));
    const d = ch.lire(C.berge, x, y);
    const k = borner01((bord * (v > 0 ? 0.62 : 0.4) - h) * 6) * palier(0.15, 0.5, d) * (1 - crue * 0.72);
    if (k < 0.12) return;
    const r = (0.13 + 0.2 * t(0) ** 1.6) * k;
    const lib = libre(x, y);
    hautes.poser(x, y, r, 0.78, t(1) * 6.28, Math.floor(t(2) * 1e6), tons[Math.floor(t(3) * 3)]!, neigeEn(ch, x, y, climat.neige));
    if (lib < 0.1) return;
    // Bourrelet en amont, deux moustaches en aval.
    const R = r * 1.3;
    const amont = Math.atan2(cx, -cy);
    collerettes.moveTo(x + Math.cos(amont - 1.5 * lib) * R, y + Math.sin(amont - 1.5 * lib) * R);
    collerettes.arc(x, y, R, amont - 1.5 * lib, amont + 1.5 * lib);
    for (const c of [-1, 1]) filet(clairs, x + cx * R * c + cy * r * 0.3, y + cy * R * c - cx * r * 0.3, (0.35 + 0.5 * t(4)) * lib * (0.6 + r * 2), c * -0.05);
  });
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.045, 0.7 / e);
  ctx.strokeStyle = css(plusSombre(eau, 0.35), 0.4);
  ctx.stroke(creux);
  ctx.strokeStyle = 'rgba(244,250,244,0.72)';
  ctx.stroke(clairs);
  ctx.lineWidth = Math.max(0.06, 0.8 / e);
  ctx.stroke(collerettes);

  // ── Gravier roulé sur les deux rives.
  if (e >= 9) {
    semer(0.3, 70, 0.3, 0.8, (x, y, v, h, t) => {
      const d = ch.lire(C.berge, x, y);
      const k = borner01((palier(w + 0.9, w * 0.5, Math.abs(v)) * (0.35 + bruitDoux(x / 0.9, y / 0.9, graine + 9) * 0.8) - h * 0.95) * 4) * palier(-1.4, -0.6, d) * palier(0.3, 0, d);
      if (k < 0.12) return;
      gravier.poser(x, y, (0.04 + 0.075 * t(0) ** 2) * k, 0.74, t(1) * 6.28, Math.floor(t(2) * 1e6), tons[Math.floor(t(3) * 3)]!, neigeEn(ch, x, y, climat.neige));
    });
    gravier.peindre(ctx);
  }
  hautes.peindre(ctx);
}

/** `rgba(r,v,b,a)` de `css` → composantes. */
const lireCouleurCss = (c: string): [number, number, number] => c.match(/[\d.]+/g)!.slice(0, 3).map(Number) as [number, number, number];

/** De loin : un passage clair en travers du bleu, semé de quelques pierres. Garde une épaisseur lisible. */
function signe(ctx: Toile, r: Repere, { echelle, climat, grossissement = 1, crue = crueDe(climat) }: OptionsGue): void {
  const { g, cx, cy, l, w } = r;
  const px = grossissement / echelle;
  const demi = Math.max(w, (SIGNE / 2) * px);
  const ouvert = (1 - 0.6 * crue) * (1 - 0.72 * climat.gel);
  // D'une berge à l'autre seulement : posé sur les rives, il ressemblerait à un pont.
  const bout = l - 0.9;
  ctx.strokeStyle = css(vers(teinte(MATIERES[M.rive]!, 2, climat), teinte(EAUX_TONS.riviere, 0, climat), 0.3), 0.9 * ouvert);
  ctx.lineWidth = demi * 2;
  ctx.beginPath();
  ctx.moveTo(g.x - cx * bout, g.y - cy * bout);
  ctx.lineTo(g.x + cx * bout, g.y + cy * bout);
  ctx.stroke();
  // Pierres : autant que la place le permet, toujours séparées.
  const n = Math.max(2, Math.min(6, Math.floor((bout * 2) / (3.2 * px))));
  const [pierres, rayon] = [new Path2D(), Math.max(0.32, 0.8 * px)];
  for (let i = 0; i < n; i++) {
    const u = -bout + ((i + 0.5) * 2 * bout) / n;
    rond(pierres, g.x + cx * u + cy * (i % 2 ? 0.45 : -0.45) * rayon, g.y + cy * u - cx * (i % 2 ? 0.45 : -0.45) * rayon, rayon);
  }
  ctx.fillStyle = css(lireCouleur(PALETTE.encre), 0.62 * ouvert);
  ctx.fill(pierres);
}
