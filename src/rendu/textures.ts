import { bruit2, bruitFractal, hacher } from './alea';
import { creerCanevas } from './canevas';
import type { Vec } from './contrat';
import { TRAIT, ajouter, ajouterArrondi, echelleCtx, tracer } from './encre';
import { type Boite, boite, decaler, ovale, tourner } from './formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from './palette';
import { versLumiere } from './volume';

/**
 * Remplissages peints, découpés dans un polygone quelconque.
 *
 * Les motifs sont ancrés sur l'origine du repère courant, pas sur le polygone : quand on
 * agrandit une pièce, les planches déjà posées ne bougent pas. Le dessin s'allège tout seul
 * quand on dézoome, et rien n'est dessiné hors du canevas.
 */
export interface OptionsTexture {
  graine?: number;
  /** Orientation du motif, en radians. Pour un toit : direction de la DESCENTE (0 = vers la droite). */
  angle?: number;
  /** Couleur de base (prendre dans PALETTE). */
  teinte?: string;
  /** 0 = neuf, 1 = très usé. Par défaut 0.4. */
  usure?: number;
}

type Ctx = CanvasRenderingContext2D;

/** Découpe, tourne le repère, et donne la boîte à couvrir (limitée à ce qui est visible). */
function dansForme(ctx: Ctx, poly: readonly Vec[], angle: number, peindre: (b: Boite, px: number) => void): void {
  if (poly.length < 3) return;
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  ctx.rotate(angle);
  const b = boite(poly.map((p) => tourner(p, -angle)));
  const inv = ctx.getTransform().inverse();
  const { width: w, height: h } = ctx.canvas;
  const v = boite(
    [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => ({ x: inv.a * x! + inv.c * y! + inv.e, y: inv.b * x! + inv.d * y! + inv.f })),
  );
  b.x0 = Math.max(b.x0, v.x0);
  b.y0 = Math.max(b.y0, v.y0);
  b.x1 = Math.min(b.x1, v.x1);
  b.y1 = Math.min(b.y1, v.y1);
  if (b.x1 > b.x0 && b.y1 > b.y0) peindre(b, echelleCtx(ctx));
  ctx.restore();
}

const fond = (ctx: Ctx, b: Boite, couleur: string): void => {
  ctx.fillStyle = couleur;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
};

// ---------------------------------------------------------------- Voile peint

const TUILE = 256;
const voiles = new Map<string, HTMLCanvasElement>();
let champs: { taches: Float32Array; grain: Float32Array } | null = null;

/** Deux champs de bruit répétables, calculés une seule fois. */
function champsDeBruit(): { taches: Float32Array; grain: Float32Array } {
  if (champs) return champs;
  const taches = new Float32Array(TUILE * TUILE);
  const grain = new Float32Array(TUILE * TUILE);
  for (let y = 0; y < TUILE; y++) {
    for (let x = 0; x < TUILE; x++) {
      const i = y * TUILE + x;
      taches[i] = (bruitFractal((x / TUILE) * 5, (y / TUILE) * 5, 3, 5, 5) - 0.5) * 3.2;
      grain[i] = (bruit2((x / TUILE) * 60, (y / TUILE) * 60, 8, 60) * 0.5 + hacher(x, y, 21) * 0.5 - 0.5) * 2.2;
    }
  }
  champs = { taches, grain };
  return champs;
}

function voile(type: 'taches' | 'grain', signe: 1 | -1, couleur: string): HTMLCanvasElement {
  const cle = `${type}${signe}${couleur}`;
  let c = voiles.get(cle);
  if (c) return c;
  c = creerCanevas(TUILE, TUILE);
  const x = c.getContext('2d')!;
  x.fillStyle = couleur;
  x.fillRect(0, 0, TUILE, TUILE);
  const image = x.getImageData(0, 0, TUILE, TUILE);
  const champ = champsDeBruit()[type];
  for (let i = 0; i < champ.length; i++) image.data[i * 4 + 3] = Math.max(0, Math.min(1, champ[i]! * signe)) * 255;
  x.putImageData(image, 0, 0);
  if (voiles.size > 80) voiles.clear();
  voiles.set(cle, c);
  return c;
}

/**
 * Voile de peinture : grandes taches claires et sombres, puis grain fin. À passer sur TOUTE
 * grande surface ; c'est ce qui fait « peint » et relie tous les dessins entre eux.
 */
export function voilePeint(
  ctx: Ctx,
  poly: readonly Vec[],
  o: { graine?: number; force?: number; taille?: number; sombre?: string; clair?: string } = {},
): void {
  const force = o.force ?? 0.3;
  const graine = o.graine ?? 1;
  const taille = o.taille ?? 4;
  const a0 = ctx.globalAlpha;
  const poser = (type: 'taches' | 'grain', signe: 1 | -1, couleur: string, metres: number, a: number, k: number): void => {
    const motif = ctx.createPattern(voile(type, signe, couleur), 'repeat')!;
    motif.setTransform(new DOMMatrix([metres / TUILE, 0, 0, metres / TUILE, hacher(graine, k) * metres, hacher(graine, k, 1) * metres]));
    ctx.fillStyle = motif;
    ctx.globalAlpha = a0 * a;
    ctx.fill();
  };
  ctx.save();
  tracer(ctx, poly);
  poser('taches', 1, o.sombre ?? PALETTE.fondOmbre, taille, force, 1);
  poser('taches', -1, o.clair ?? PALETTE.jour, taille, force * 0.8, 1);
  poser('taches', 1, o.sombre ?? PALETTE.fondOmbre, taille * 0.31, force * 0.45, 2);
  if (echelleCtx(ctx) > 24) {
    poser('grain', 1, PALETTE.fondOmbre, 1.7, force * 0.32, 3);
    poser('grain', -1, PALETTE.jour, 1.7, force * 0.28, 3);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Bois

/** Planches : joints d'encre, veines, nœuds, clous, teintes variées. Elles courent dans le sens de `angle`. */
export function planches(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { largeur?: number; longueur?: number } = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.boisDore, usure = 0.4 } = o;
  const l = o.largeur ?? 0.3;
  const L = o.longueur ?? 2.6;
  dansForme(ctx, poly, angle, (b, px) => {
    const veines: [number, number, number, number][] = [];
    fond(ctx, b, assombrir(teinte, 0.72));
    const j = Math.max(TRAIT.detail, 0.7 / px);
    for (let r = Math.floor(b.y0 / l); r * l < b.y1; r++) {
      const y = r * l;
      const decal = hacher(r, graine, 1) * L;
      const bout = (i: number): number => i * L + decal + (hacher(r, i, graine, 2) - 0.5) * L * 0.5;
      for (let i = Math.floor((b.x0 - decal) / L) - 1; bout(i) < b.x1; i++) {
        const x0 = bout(i);
        const x1 = bout(i + 1);
        if (x1 < b.x0) continue;
        const h = hacher(r, i, graine, 3);
        let c = varierDe(teinte, h, hacher(r, i, graine, 4), 0.13);
        if (h > 0.9) c = assombrir(c, 0.14);
        else if (h < 0.1) c = eclaircir(c, 0.16);
        const e0 = (hacher(r, i, graine, 5) - 0.5) * j;
        ctx.fillStyle = c;
        ctx.fillRect(x0 + j * 0.6, y + j * 0.6 + e0, x1 - x0 - j * 1.2, l - j * 1.2);
        // Arête claire et arête sombre : chaque planche a une épaisseur.
        ctx.fillStyle = alpha(PALETTE.jour, 0.2);
        ctx.fillRect(x0 + j, y + j * 0.6 + e0, x1 - x0 - 2 * j, l * 0.1);
        ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.17);
        ctx.fillRect(x0 + j, y + l * 0.84 + e0, x1 - x0 - 2 * j, l * 0.14);
        veines.push([x0, x1, y, hacher(r, i, graine, 6)]);
      }
    }
    if (px < 14) return;
    // Veines, par lots : un seul tracé pour toutes.
    for (const [part, couleur, a] of [[0, PALETTE.fondOmbre, 0.26], [1, PALETTE.jour, 0.2]] as const) {
      ctx.strokeStyle = alpha(couleur, a);
      ctx.lineWidth = Math.max(0.008, 0.5 / px);
      ctx.beginPath();
      for (const [x0, x1, y, h] of veines) {
        const n = part ? 1 : 3;
        for (let k = 0; k < n; k++) {
          const hk = hacher(h * 91, k, part);
          const yy = y + l * (0.18 + 0.64 * hk);
          const deb = x0 + 0.03 + (x1 - x0) * hacher(h * 17, k, part) * 0.45;
          const fin = Math.min(x1 - 0.03, deb + (x1 - x0) * (0.25 + 0.6 * hk));
          const m = (fin - deb) / 3;
          const o1 = l * 0.12 * (hacher(h, k, 9) - 0.5);
          ctx.moveTo(deb, yy);
          ctx.bezierCurveTo(deb + m, yy + o1, deb + 2 * m, yy - o1, fin, yy + o1 * 0.5);
        }
      }
      ctx.stroke();
    }
    if (px < 28) return;
    for (const [x0, x1, y, h] of veines) {
      // Nœud du bois.
      if (hacher(h, 31) < 0.3) {
        const x = x0 + (x1 - x0) * (0.2 + 0.6 * hacher(h, 32));
        const yy = y + l * (0.35 + 0.3 * hacher(h, 33));
        ctx.strokeStyle = alpha(PALETTE.encre, 0.38);
        ctx.lineWidth = TRAIT.detail * 0.8;
        for (const k of [1, 1.9]) {
          ctx.beginPath();
          ctx.ellipse(x, yy, 0.032 * k, 0.017 * k, 0, 0, 7);
          ctx.stroke();
        }
        ctx.fillStyle = alpha(PALETTE.encre, 0.5);
        ctx.beginPath();
        ctx.ellipse(x, yy, 0.02, 0.012, 0, 0, 7);
        ctx.fill();
      }
      // Clous aux deux bouts.
      ctx.fillStyle = alpha(PALETTE.encre, 0.6);
      for (const x of [x0 + 0.07, x1 - 0.07]) {
        for (const yy of [y + l * 0.26, y + l * 0.74]) {
          ctx.beginPath();
          ctx.arc(x, yy, 0.011, 0, 7);
          ctx.fill();
        }
      }
      // Fente d'usure en bout de planche.
      if (hacher(h, 41) < usure * 0.6) {
        ctx.strokeStyle = alpha(PALETTE.encre, 0.55);
        ctx.lineWidth = TRAIT.detail;
        ctx.beginPath();
        ctx.moveTo(x0 + 0.01, y + l * 0.5);
        ctx.quadraticCurveTo(x0 + 0.1, y + l * 0.42, x0 + 0.16 + 0.25 * h, y + l * 0.52);
        ctx.stroke();
      }
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.2 + usure * 0.15, taille: 5 });
}

// ---------------------------------------------------------------- Pierre

/** Petites mouchetures et éclats, en un seul tracé. */
function mouchetures(ctx: Ctx, b: Boite, graine: number, densite: number, couleur: string, a: number, rMax: number): void {
  const pas = 1 / Math.sqrt(densite);
  ctx.fillStyle = alpha(couleur, a);
  ctx.beginPath();
  for (let i = Math.floor(b.x0 / pas); i * pas < b.x1; i++) {
    for (let j = Math.floor(b.y0 / pas); j * pas < b.y1; j++) {
      const h = hacher(i, j, graine, 61);
      if (h < 0.45) continue;
      const x = (i + hacher(i, j, graine, 62)) * pas;
      const y = (j + hacher(i, j, graine, 63)) * pas;
      const r = rMax * (0.3 + 0.7 * hacher(i, j, graine, 64));
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, 7);
    }
  }
  ctx.fill();
}

/** Une pierre : tranche sombre, arête éclairée, dessus, joint d'encre. */
function pierre(ctx: Ctx, pts: readonly Vec[], r: number, couleur: string, L: Vec, trait: string, ep: number, relief: number): void {
  let cx = 0;
  let cy = 0;
  let a2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    cx += p.x / pts.length;
    cy += p.y / pts.length;
    a2 += p.x * q.y - q.x * p.y;
  }
  const taille = Math.sqrt(Math.abs(a2 / 2)) || 0.01;
  const vers = (k: number, d: number): Vec[] => pts.map((p) => ({ x: cx + (p.x - cx) * k + L.x * d, y: cy + (p.y - cy) * k + L.y * d }));
  const t = Math.min(0.03, taille * 0.05);
  const k = 1 - (2.2 * t) / taille;
  const peau = (forme: readonly Vec[], c: string): void => {
    ctx.beginPath();
    ajouterArrondi(ctx, forme, r);
    ctx.fillStyle = c;
    ctx.fill();
  };
  peau(pts, assombrir(couleur, 0.3 * relief));
  ctx.strokeStyle = trait;
  ctx.lineWidth = ep;
  ctx.stroke();
  peau(vers(k, t * 0.7), eclaircir(couleur, 0.42 * relief));
  peau(vers(k * (1 - (1.1 * t) / taille), t * 0.15), couleur);
}

/** Fissure en zigzag partant de (x, y) dans la direction `cap`. */
function fissure(ctx: Ctx, x: number, y: number, longueur: number, graine: number, cap = 0.9): void {
  ctx.strokeStyle = alpha(PALETTE.encre, 0.5);
  ctx.lineWidth = TRAIT.detail;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let k = 0; k < 4; k++) {
    const a = cap + (hacher(graine, k, 2) - 0.5) * 1.7;
    x += (Math.cos(a) * longueur) / 4;
    y += (Math.sin(a) * longueur) / 4;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * Pierres taillées en rangs (murs, murets, faîtages, margelles). Le rang suit `angle`.
 * Pour un mur : découper le mur en segments et passer l'angle de chacun.
 */
export function blocsPierre(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { largeur?: number; hauteur?: number } = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.pierreClaire, usure = 0.4 } = o;
  const l = o.largeur ?? 0.5;
  const h = o.hauteur ?? 0.28;
  dansForme(ctx, poly, angle, (b, px) => {
    const L = versLumiere(ctx);
    const trait = assombrir(teinte, 0.68);
    fond(ctx, b, assombrir(teinte, 0.5));
    const jeu = 0.012;
    for (let r = Math.floor(b.y0 / h); r * h < b.y1; r++) {
      const bout = (i: number): number => (i + (r & 1) * 0.5 + (hacher(r, i, graine, 1) - 0.5) * 0.36) * l;
      for (let i = Math.floor(b.x0 / l) - 2; bout(i) < b.x1; i++) {
        const x0 = bout(i) + jeu;
        const x1 = bout(i + 1) - jeu;
        if (x1 < b.x0) continue;
        const t = (k: number): number => (hacher(r, i, graine, k) - 0.5) * 0.022;
        const y0 = r * h + jeu;
        const y1 = (r + 1) * h - jeu;
        const v = hacher(r, i, graine, 2);
        const c = v > 0.88 ? assombrir(teinte, 0.16) : varierDe(teinte, v, hacher(r, i, graine, 3), 0.11);
        const pts = [
          { x: x0 + t(4), y: y0 + t(5) },
          { x: x1 + t(6), y: y0 + t(7) },
          { x: x1 + t(8), y: y1 + t(9) },
          { x: x0 + t(10), y: y1 + t(11) },
        ];
        pierre(ctx, pts, 0.04, c, L, trait, Math.max(TRAIT.fin, 0.7 / px), 1);
        if (px > 28 && hacher(r, i, graine, 12) < usure * 0.45) fissure(ctx, x0 + (x1 - x0) * 0.3, y0, (y1 - y0) * 0.8, r * 31 + i + graine);
      }
    }
    if (px > 24) {
      mouchetures(ctx, b, graine, 60, PALETTE.encreDouce, 0.22, 0.013);
      mouchetures(ctx, b, graine + 5, 40, PALETTE.jour, 0.4, 0.014);
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.17 + usure * 0.12, taille: 2.6 });
}

interface Dalle {
  pts: Vec[];
  h: number;
}
const cacheDalles = new Map<string, Dalle | null>();

/** Cellule irrégulière (diagramme de puissance) autour du germe (i, j), en unités de case. */
function dalle(i: number, j: number, graine: number, irregularite: number): Dalle | null {
  const cle = `${i},${j},${graine},${irregularite}`;
  const connue = cacheDalles.get(cle);
  if (connue !== undefined) return connue;
  const germe = (a: number, b: number): { x: number; y: number; p: number } => ({
    x: a + 0.5 + (hacher(a, b, graine, 71) - 0.5) * irregularite,
    y: b + 0.5 + (hacher(a, b, graine, 72) - 0.5) * irregularite,
    // Quelques germes très lourds deviennent de grandes dalles, qui absorbent leurs voisines.
    p: hacher(a, b, graine, 73) ** 3 * 0.75 * irregularite,
  });
  const g = germe(i, j);
  let pts: Vec[] = [{ x: g.x - 2, y: g.y - 2 }, { x: g.x + 2, y: g.y - 2 }, { x: g.x + 2, y: g.y + 2 }, { x: g.x - 2, y: g.y + 2 }];
  for (let a = i - 2; a <= i + 2 && pts.length; a++) {
    for (let b = j - 2; b <= j + 2 && pts.length; b++) {
      if (a === i && b === j) continue;
      const q = germe(a, b);
      const nx = q.x - g.x;
      const ny = q.y - g.y;
      const seuil = (q.x * q.x + q.y * q.y - q.p - (g.x * g.x + g.y * g.y - g.p)) / 2;
      const cote = (p: Vec): number => p.x * nx + p.y * ny - seuil;
      const suite: Vec[] = [];
      for (let k = 0; k < pts.length; k++) {
        const p = pts[k]!;
        const s = pts[(k + 1) % pts.length]!;
        const cp = cote(p);
        const cs = cote(s);
        if (cp <= 0) suite.push(p);
        if (cp * cs < 0) {
          const t = cp / (cp - cs);
          suite.push({ x: p.x + (s.x - p.x) * t, y: p.y + (s.y - p.y) * t });
        }
      }
      pts = suite;
    }
  }
  const b = pts.length >= 3 ? boite(pts) : null;
  const res = b && Math.min(b.x1 - b.x0, b.y1 - b.y0) > 0.16 ? { pts, h: hacher(i, j, graine, 74) } : null;
  if (cacheDalles.size > 20000) cacheDalles.clear();
  cacheDalles.set(cle, res);
  return res;
}

/**
 * Dalles et pavés irréguliers, comme une grande place.
 * `taille` : 0.75 = grandes dalles de place, 0.32 = petits pavés de rue. `irregularite` et `mousse` 0..1.
 */
export function dallesIrregulieres(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { taille?: number; irregularite?: number; mousse?: number } = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.pave, usure = 0.4 } = o;
  const T = o.taille ?? 0.75;
  dansForme(ctx, poly, angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, melanger(teinte, PALETTE.joint, 0.62));
    if (px > 20) mouchetures(ctx, b, graine, 90, PALETTE.jour, 0.16, 0.022);
    const trait = alpha(assombrir(PALETTE.joint, 0.35), 0.8);
    const fissures: [Vec, Vec, number][] = [];
    for (let i = Math.floor(b.x0 / T) - 1; i * T < b.x1 + T; i++) {
      for (let j = Math.floor(b.y0 / T) - 1; j * T < b.y1 + T; j++) {
        const d = dalle(i, j, graine, o.irregularite ?? 0.9);
        if (!d) continue;
        const pts = decaler(d.pts.map((p) => ({ x: p.x * T, y: p.y * T })), -0.012 - 0.014 * d.h);
        // La couleur suit de grandes plages, avec un petit écart par pierre.
        const plage = bruit2(i * 0.28, j * 0.28, graine + 9);
        const c = varierDe(teinte, plage * 0.55 + d.h * 0.45, hacher(i, j, graine, 75), 0.1);
        pierre(ctx, pts, T * 0.16, c, L, trait, Math.max(TRAIT.detail * (0.8 + d.h * 0.9), 0.5 / px), 0.42);
        if (d.h < usure * 0.22) fissures.push([pts[0]!, pts[pts.length >> 1]!, i * 37 + j]);
      }
    }
    if (px < 24) return;
    for (const [p, q, g] of fissures) fissure(ctx, p.x, p.y, Math.hypot(q.x - p.x, q.y - p.y) * 0.65, g + graine, Math.atan2(q.y - p.y, q.x - p.x));
    mouchetures(ctx, b, graine + 1, 22, PALETTE.encreDouce, 0.2, 0.012);
    // Mousse et brins dans les joints.
    const mousse = o.mousse ?? 0.35;
    ctx.fillStyle = alpha(PALETTE.mousse, 0.4);
    ctx.beginPath();
    for (let i = Math.floor(b.x0 / 0.3); i * 0.3 < b.x1; i++) {
      for (let j = Math.floor(b.y0 / 0.3); j * 0.3 < b.y1; j++) {
        if (bruit2(i * 0.12, j * 0.12, graine + 40) + hacher(i, j, graine, 80) * 0.5 < 1.32 - mousse * 0.5) continue;
        ajouter(ctx, ovale((i + 0.5) * 0.3, (j + 0.5) * 0.3, 0.09, 0.05, i * 7 + j, 0.4, hacher(i, j) * 6, 9));
      }
    }
    ctx.fill();
  });
  voilePeint(ctx, poly, { graine, force: 0.2 + usure * 0.15, taille: 6 });
}

/** Carreaux réguliers. `teinte2` donne un damier ; `taille` en mètres ; `decale` donne une pose en brique (2 × 1). */
export function carreaux(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { taille?: number; teinte2?: string; joint?: string; decale?: boolean } = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.brique, usure = 0.4 } = o;
  const T = o.taille ?? 0.42;
  dansForme(ctx, poly, angle, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, o.joint ?? melanger(teinte, PALETTE.joint, 0.55));
    const l = o.decale ? T * 2 : T;
    for (let j = Math.floor(b.y0 / T); j * T < b.y1; j++) {
      const dec = o.decale && j & 1 ? T : 0;
      for (let i = Math.floor((b.x0 - dec) / l); i * l + dec < b.x1; i++) {
        const base = o.teinte2 && (i + j) & 1 ? o.teinte2 : teinte;
        const h = hacher(i, j, graine, 1);
        const c = h > 0.9 ? assombrir(base, 0.15) : varierDe(base, h, hacher(i, j, graine, 2), 0.12);
        const x = i * l + dec + 0.012;
        const y = j * T + 0.012;
        const x2 = x + l - 0.024;
        const y2 = y + T - 0.024;
        pierre(ctx, [{ x, y }, { x: x2, y }, { x: x2, y: y2 }, { x, y: y2 }], 0.025, c, L, assombrir(base, 0.55), Math.max(TRAIT.detail, 0.5 / px), 0.5);
        if (px > 28 && hacher(i, j, graine, 3) < usure * 0.3) fissure(ctx, x, y + T * 0.2, T, i * 13 + j + graine);
      }
    }
    if (px > 24) mouchetures(ctx, b, graine, 40, PALETTE.jour, 0.18, 0.013);
  });
  voilePeint(ctx, poly, { graine, force: 0.2 + usure * 0.15, taille: 3.5 });
}

// ---------------------------------------------------------------- Sols naturels

/** Terre battue : taches, cailloux, traînées, craquelures. */
export function terreBattue(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.terre, usure = 0.4 } = o;
  dansForme(ctx, poly, angle, (b) => fond(ctx, b, teinte));
  voilePeint(ctx, poly, { graine, force: 0.45, taille: 3.4, clair: eclaircir(teinte, 0.55) });
  dansForme(ctx, poly, angle, (b, px) => {
    if (px < 16) return;
    // Traînées tassées par les pas.
    ctx.lineCap = 'round';
    for (const [k, c, a] of [[0, PALETTE.fondOmbre, 0.13], [1, PALETTE.jour, 0.13]] as const) {
      ctx.strokeStyle = alpha(c, a);
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      for (let i = Math.floor(b.x0 / 0.7) - 1; i * 0.7 < b.x1; i++) {
        for (let j = Math.floor(b.y0 / 0.35); j * 0.35 < b.y1; j++) {
          if (hacher(i, j, graine, k) < 0.5) continue;
          const x = (i + hacher(i, j, k, 3)) * 0.7;
          const y = (j + hacher(i, j, k, 4)) * 0.35;
          const d = 0.2 + 0.5 * hacher(i, j, k, 5);
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + d / 2, y + (hacher(i, j, k, 6) - 0.5) * 0.12, x + d, y);
        }
      }
      ctx.stroke();
    }
    mouchetures(ctx, b, graine + 2, 55, PALETTE.encreDouce, 0.32, 0.016);
    mouchetures(ctx, b, graine + 3, 45, PALETTE.jour, 0.32, 0.016);
    if (px < 26) return;
    // Cailloux encrés.
    const L = versLumiere(ctx);
    for (let i = Math.floor(b.x0 / 0.5); i * 0.5 < b.x1; i++) {
      for (let j = Math.floor(b.y0 / 0.5); j * 0.5 < b.y1; j++) {
        const h = hacher(i, j, graine, 9);
        if (h > 0.3) continue;
        const r = 0.022 + 0.04 * hacher(i, j, graine, 10);
        const pts = ovale((i + hacher(i, j, graine, 11)) * 0.5, (j + hacher(i, j, graine, 12)) * 0.5, r, r * 0.75, i * 5 + j, 0.2, h * 20, 9);
        pierre(ctx, pts, r * 0.4, varierDe(eclaircir(teinte, 0.3), h * 3, 0.5, 0.15), L, alpha(PALETTE.encre, 0.65), TRAIT.detail, 0.6);
      }
    }
    for (let i = Math.floor(b.x0); i < b.x1; i++) {
      for (let j = Math.floor(b.y0); j < b.y1; j++) {
        if (hacher(i, j, graine, 13) < usure * 0.7) fissure(ctx, i + hacher(i, j, 14), j + hacher(i, j, 15), 0.6, i * 11 + j + graine);
      }
    }
  });
}

const COULEURS_FLEURS = ['#f7e04a', '#f4f0e4', '#d86aa6', '#8a7fd6', '#e2553f'] as const;

/** Herbe vive : grandes plages de vert, touffes, brins, petites fleurs. `fleurs` 0..1. */
export function herbe(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { fleurs?: number } = {}): void {
  const { graine = 1, teinte = PALETTE.herbe } = o;
  const clair = melanger(teinte, PALETTE.herbeClaire, 0.75);
  const fonce = melanger(teinte, PALETTE.herbeFoncee, 0.85);
  dansForme(ctx, poly, 0, (b) => fond(ctx, b, teinte));
  voilePeint(ctx, poly, { graine, force: 0.9, taille: 9, sombre: fonce, clair });
  voilePeint(ctx, poly, { graine: graine + 1, force: 0.62, taille: 2.6, sombre: fonce, clair });
  dansForme(ctx, poly, 0, (b, px) => {
    if (px < 12) return;
    const pas = 0.24;
    const mousse = [new Path2D(), new Path2D()] as const;
    const brins = [new Path2D(), new Path2D(), new Path2D()] as const;
    const teintes = [assombrir(fonce, 0.22), melanger(teinte, fonce, 0.85), eclaircir(clair, 0.25)] as const;
    const fleurs: [number, number, number][] = [];
    for (let i = Math.floor(b.x0 / pas); i * pas < b.x1; i++) {
      for (let j = Math.floor(b.y0 / pas) - 1; j * pas < b.y1 + pas; j++) {
        const n = bruit2(i * 0.13, j * 0.13, graine + 20);
        const h = hacher(i, j, graine, 21);
        const x = (i + hacher(i, j, graine, 22)) * pas;
        const y = (j + hacher(i, j, graine, 23)) * pas;
        // Petites masses rondes d'herbe rase, ton sur ton.
        if (h < 0.3) {
          const p = mousse[h < 0.15 ? 0 : 1];
          const r = 0.09 + 0.14 * n;
          p.moveTo(x + r, y);
          p.ellipse(x, y, r, r * 0.6, 0, 0, 7);
        }
        // Touffe : 3 à 6 brins en éventail, plus nombreuses là où le bruit est fort.
        if (hacher(i, j, graine, 24) < 0.1 + n * n * 0.75) {
          const nb = 3 + Math.floor(hacher(i, j, 25) * 4);
          const taille = 0.09 + 0.11 * hacher(i, j, 26);
          const p = brins[h < 0.4 ? 0 : h < 0.75 ? 1 : 2];
          for (let k = 0; k < nb; k++) {
            const u = k / (nb - 1) - 0.5;
            const a = -Math.PI / 2 + u * 1.9;
            const t = taille * (0.7 + 0.5 * hacher(i, j, k, 27));
            const pied = x + u * 0.05;
            p.moveTo(pied - 0.013, y);
            p.quadraticCurveTo(pied + Math.cos(a) * t * 0.35, y + Math.sin(a) * t * 0.7, x + Math.cos(a) * t, y + Math.sin(a) * t);
            p.quadraticCurveTo(pied + Math.cos(a) * t * 0.5, y + Math.sin(a) * t * 0.45, pied + 0.016, y);
          }
        }
        const f = bruit2(i * 0.1, j * 0.1, graine + 30);
        if (px > 22 && f > 0.66 && h > 1 - (o.fleurs ?? 0.4) * 0.45) fleurs.push([x, y, hacher(Math.floor(i / 9), Math.floor(j / 9), graine, 31)]);
      }
    }
    ctx.fillStyle = alpha(fonce, 0.22);
    ctx.fill(mousse[0]);
    ctx.fillStyle = alpha(clair, 0.3);
    ctx.fill(mousse[1]);
    teintes.forEach((c, k) => {
      ctx.fillStyle = alpha(c, k === 2 ? 0.8 : 0.7);
      ctx.fill(brins[k]!);
    });
    for (const [x, y, h] of fleurs) fleurette(ctx, x, y, 0.026 + 0.014 * hacher(x, y), COULEURS_FLEURS[Math.floor(h * COULEURS_FLEURS.length)]!);
  });
}

/**
 * Lisière : l'herbe mord sur le sol voisin (allée, cour, champ). À peindre par-dessus le bord
 * d'un sol, le long de son contour (fermé par défaut).
 */
export function lisiere(ctx: Ctx, contour: readonly Vec[], o: { graine?: number; teinte?: string; ferme?: boolean } = {}): void {
  const { graine = 1, teinte = PALETTE.herbe } = o;
  const fonce = melanger(teinte, PALETTE.herbeFoncee, 0.9);
  const lots = [new Path2D(), new Path2D(), new Path2D()] as const;
  const pas = 0.085;
  let reste = 0;
  let n = 0;
  const nb = o.ferme === false ? contour.length - 1 : contour.length;
  for (let i = 0; i < nb; i++) {
    const p = contour[i]!;
    const q = contour[(i + 1) % contour.length]!;
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    for (let s = reste; s < l; s += pas, n++) {
      const t = 0.07 + 0.13 * bruit2(n * 0.12, 0, graine) + 0.05 * hacher(n, graine);
      const x = p.x + ((q.x - p.x) * s) / l;
      const y = p.y + ((q.y - p.y) * s) / l;
      const feuille = lots[n % 3]!;
      // Petites touffes rondes, en trois tons superposés.
      const dx = (hacher(n, graine, 1) - 0.5) * 0.12;
      const dy = (hacher(n, graine, 2) - 0.5) * 0.12;
      const r = n % 3 === 2 ? t * 0.36 : t * 0.52;
      // Trois petites boules d'herbe collées.
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 6.283 + n * 1.7;
        const xx = x + dx + Math.cos(a) * r * 0.6;
        const yy = y + dy + Math.sin(a) * r * 0.6;
        const rr = r * (0.6 + 0.3 * hacher(n, k, graine, 3));
        feuille.moveTo(xx + rr, yy);
        feuille.arc(xx, yy, rr, 0, 7);
      }
    }
    reste = (((reste - l) % pas) + pas) % pas;
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(assombrir(PALETTE.herbeFoncee, 0.45), 0.75);
  ctx.lineWidth = 0.04;
  lots.forEach((f) => ctx.stroke(f));
  [fonce, melanger(teinte, fonce, 0.45), melanger(teinte, PALETTE.herbeClaire, 0.5)].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.fill(lots[k]!);
  });
  ctx.restore();
}

/** Petite fleur des champs à cinq pétales (`r` : rayon d'un pétale, environ 0.03 m). */
export function fleurette(ctx: Ctx, x: number, y: number, r: number, couleur: string): void {
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + x * 9;
    ctx.moveTo(x + Math.cos(a) * r + r * 0.7, y + Math.sin(a) * r);
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.7, 0, 7);
  }
  ctx.strokeStyle = alpha(PALETTE.encre, 0.55);
  ctx.lineWidth = r * 0.5;
  ctx.stroke();
  ctx.fillStyle = couleur;
  ctx.fill();
  ctx.fillStyle = PALETTE.or;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, 7);
  ctx.fill();
}

// ---------------------------------------------------------------- Toitures

type FormeTuile = 'ronde' | 'droite' | 'ebrechee';

/**
 * Couverture en écailles. x = sens de la descente. On peint du bas vers le haut : chaque rang
 * recouvre le précédent et lui fait de l'ombre.
 */
function ecailles(ctx: Ctx, poly: readonly Vec[], o: Required<OptionsTexture>, rang: number, largeur: number, forme: FormeTuile, contraste: number): void {
  const { graine, teinte, usure } = o;
  dansForme(ctx, poly, o.angle, (b, px) => {
    fond(ctx, b, assombrir(teinte, 0.55));
    const trait = alpha(assombrir(teinte, 0.78), 0.9);
    const L = versLumiere(ctx);
    for (let r = Math.ceil(b.x1 / rang) + 1; (r + 2) * rang > b.x0; r--) {
      const x0 = r * rang - rang * 0.35;
      const bas = new Path2D();
      const tuilesDuRang: { p: Path2D; c: string; x1: number; y0: number; y1: number }[] = [];
      const bord = (k: number): number => (k + (r & 1) * 0.5 + (hacher(r, k, graine, 1) - 0.5) * (forme === 'ronde' ? 0.08 : 0.42)) * largeur;
      for (let i = Math.floor(b.y0 / largeur) - 2; i * largeur < b.y1 + largeur; i++) {
        const y0 = bord(i);
        const y1 = bord(i + 1);
        const h = hacher(r, i, graine, 2);
        const x1 = (r + 1) * rang + (hacher(r, i, graine, 3) - 0.5) * rang * (0.1 + usure * 0.2);
        const p = new Path2D();
        p.moveTo(x0, y0);
        if (forme === 'ronde') {
          p.lineTo(x1 - rang * 0.3, y0);
          p.bezierCurveTo(x1 + rang * 0.06, y0, x1 + rang * 0.06, y1, x1 - rang * 0.3, y1);
        } else if (forme === 'ebrechee' && hacher(r, i, graine, 6) < 0.15 + usure * 0.35) {
          const e = largeur * 0.3;
          if (h < 0.5) {
            p.lineTo(x1 - e, y0);
            p.lineTo(x1, y0 + e * 0.8);
            p.lineTo(x1 - 0.01, y1);
          } else {
            p.lineTo(x1, y0);
            p.lineTo(x1 - 0.015, (y0 + y1) / 2);
            p.lineTo(x1 - e, y1);
          }
        } else {
          p.lineTo(x1, y0 + 0.004);
          p.lineTo(x1 + (h - 0.5) * 0.03, y1 - 0.004);
        }
        p.lineTo(x0, y1);
        const plage = bruit2(r * 0.22, i * 0.22, graine + 4);
        let c = varierDe(teinte, plage * 0.6 + h * 0.4, hacher(r, i, graine, 5), contraste);
        if (h > 0.93 - usure * 0.06) c = assombrir(c, 0.22);
        else if (h < 0.05 + usure * 0.05) c = eclaircir(c, 0.2);
        else if (plage > 0.72 && hacher(r, i, graine, 7) < usure * 0.35) c = melanger(c, PALETTE.mousse, 0.4);
        tuilesDuRang.push({ p, c, x1, y0, y1 });
        bas.addPath(p);
      }
      // Ombre du rang sur celui du dessous.
      ctx.save();
      ctx.translate(rang * 0.13 - L.x * 0.008, -L.y * 0.012);
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.42);
      ctx.fill(bas);
      ctx.restore();
      for (const t of tuilesDuRang) {
        ctx.fillStyle = t.c;
        ctx.fill(t.p);
      }
      ctx.strokeStyle = trait;
      ctx.lineWidth = Math.max(TRAIT.detail * 1.2, 0.6 / px);
      ctx.lineJoin = 'round';
      ctx.stroke(bas);
      if (px < 18) continue;
      // Reflet sur le flanc côté lumière.
      ctx.lineWidth = Math.max(0.014, 0.6 / px);
      ctx.strokeStyle = alpha(PALETTE.jour, 0.3);
      ctx.beginPath();
      for (const { x1, y0, y1 } of tuilesDuRang) {
        const y = L.y < 0 ? y0 + 0.03 : y1 - 0.03;
        ctx.moveTo(x0 + rang * 0.5, y);
        ctx.lineTo(x1 - rang * (forme === 'ronde' ? 0.32 : 0.12), y);
      }
      ctx.stroke();
      if (forme === 'ronde') continue;
      // Stries dans le sens de la pente (ardoise, bardeau).
      ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.25);
      ctx.lineWidth = Math.max(0.008, 0.4 / px);
      ctx.beginPath();
      tuilesDuRang.forEach(({ x1, y0, y1 }) => {
        for (let k = 0; k < 2; k++) {
          const y = y0 + (y1 - y0) * (0.25 + 0.55 * hacher(y0, r, k, graine));
          const deb = x0 + rang * (0.4 + 0.4 * hacher(y0, r, k, 8));
          ctx.moveTo(deb, y);
          ctx.lineTo(Math.min(x1 - 0.02, deb + rang * 0.5), y);
        }
      });
      ctx.stroke();
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.24 + usure * 0.2, taille: 4 });
}

const completer = (o: OptionsTexture, teinte: string): Required<OptionsTexture> => ({
  graine: o.graine ?? 1,
  angle: o.angle ?? Math.PI / 2,
  teinte: o.teinte ?? teinte,
  usure: o.usure ?? 0.4,
});

/** Tuiles rondes en terre cuite. `angle` = direction de la descente du pan. */
export function tuiles(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { rang?: number; largeur?: number } = {}): void {
  ecailles(ctx, poly, completer(o, PALETTE.toitRouge), o.rang ?? 0.3, o.largeur ?? 0.25, 'ronde', 0.14);
}

/** Ardoises droites, un peu ébréchées, bleu-gris. `angle` = descente. */
export function ardoises(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { rang?: number; largeur?: number } = {}): void {
  ecailles(ctx, poly, completer(o, PALETTE.toitArdoise), o.rang ?? 0.27, o.largeur ?? 0.3, 'ebrechee', 0.15);
}

/** Bardeaux de bois. `angle` = descente. */
export function bardeaux(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { rang?: number; largeur?: number } = {}): void {
  ecailles(ctx, poly, completer(o, PALETTE.toitBardeau), o.rang ?? 0.42, o.largeur ?? 0.2, 'droite', 0.2);
}

/** Lots de brins courbes, groupés par teinte, du plus sombre au plus clair. */
function lotsDeBrins(teinte: string): { couleur: string; chemin: Path2D }[] {
  return [assombrir(teinte, 0.5), assombrir(teinte, 0.26), teinte, eclaircir(teinte, 0.3), eclaircir(teinte, 0.58)].map((couleur) => ({ couleur, chemin: new Path2D() }));
}

/** Chaume : épaisses couches de paille couchées dans la pente. `angle` = descente. */
export function chaume(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture = {}): void {
  const { graine, angle, teinte, usure } = completer(o, PALETTE.toitChaume);
  const rang = 0.62;
  dansForme(ctx, poly, angle, (b, px) => {
    fond(ctx, b, assombrir(teinte, 0.3));
    const pas = Math.max(0.028, 1.6 / px);
    const y0 = Math.floor(b.y0 / pas) - 1;
    const y1 = Math.ceil(b.y1 / pas) + 1;
    for (let r = Math.ceil(b.x1 / rang); (r + 1) * rang > b.x0 - 0.2; r--) {
      const lots = lotsDeBrins(teinte);
      const nappe = new Path2D();
      const bord = (j: number): number => (r + 1) * rang + (bruit2(j * pas * 2.4, r, graine) - 0.5) * 0.22 + (hacher(j, r, graine) - 0.5) * 0.07;
      nappe.moveTo(r * rang - 0.2, y0 * pas);
      for (let j = y0; j <= y1; j++) nappe.lineTo(bord(j), j * pas);
      nappe.lineTo(r * rang - 0.2, y1 * pas);
      nappe.closePath();
      ctx.save();
      ctx.translate(0.06, 0);
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.45);
      ctx.fill(nappe);
      ctx.restore();
      ctx.fillStyle = varierDe(teinte, hacher(r, graine, 2), 0.5, 0.08);
      ctx.fill(nappe);
      for (let j = y0; j <= y1; j++) {
        for (let k = 0; k < 2; k++) {
          const h = hacher(j, r, graine, k + 3);
          const deb = r * rang - 0.12 + hacher(j, r, k, 5) * rang * 0.7;
          const fin = Math.min(bord(j), deb + 0.2 + 0.35 * hacher(j, r, k, 6));
          const y = (j + hacher(j, r, k, 7)) * pas;
          const p = lots[h < 0.14 + usure * 0.1 ? 0 : h < 0.4 ? 1 : h < 0.62 ? 2 : h < 0.87 ? 3 : 4]!.chemin;
          p.moveTo(deb, y);
          p.quadraticCurveTo((deb + fin) / 2, y + (h - 0.5) * 0.06, fin, y + (hacher(h, 8) - 0.5) * 0.06);
        }
      }
      ctx.lineWidth = Math.max(0.013, 0.7 / px);
      for (const { couleur, chemin } of lots) {
        ctx.strokeStyle = couleur;
        ctx.stroke(chemin);
      }
      // Encre légère au bord de la couche.
      ctx.strokeStyle = alpha(PALETTE.encre, 0.4);
      ctx.beginPath();
      for (let j = y0; j <= y1; j++) ctx.lineTo(bord(j), j * pas);
      ctx.stroke();
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.25 + usure * 0.2, taille: 3 });
}

/** Paille en vrac : brins dans tous les sens. `desordre` 0 = peignée selon `angle`, 1 = en vrac. */
export function paille(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { desordre?: number } = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.paille } = o;
  dansForme(ctx, poly, angle, (b, px) => {
    fond(ctx, b, assombrir(teinte, 0.38));
    const pas = Math.max(0.062, 2.4 / px);
    const lots = lotsDeBrins(teinte);
    for (let passe = 0; passe < 3; passe++) {
      for (let i = Math.floor(b.x0 / pas) - 3; i * pas < b.x1 + 0.2; i++) {
        for (let j = Math.floor(b.y0 / pas) - 3; j * pas < b.y1 + 0.2; j++) {
          const h = hacher(i, j, graine, passe);
          const x = (i + h) * pas;
          const y = (j + hacher(i, j, passe, 1)) * pas;
          const a = (hacher(i, j, passe, 2) - 0.5) * Math.PI * (o.desordre ?? 0.9);
          const t = 0.1 + 0.16 * hacher(i, j, passe, 3);
          const p = lots[Math.min(4, Math.floor(hacher(i, j, passe, 4) * 2.4 + passe))]!.chemin;
          p.moveTo(x - Math.cos(a) * t * 0.5, y - Math.sin(a) * t * 0.5);
          p.quadraticCurveTo(x + (h - 0.5) * 0.05, y + (h - 0.5) * 0.05, x + Math.cos(a) * t * 0.5, y + Math.sin(a) * t * 0.5);
        }
      }
    }
    ctx.lineWidth = Math.max(0.014, 0.8 / px);
    ctx.lineCap = 'round';
    for (const { couleur, chemin } of lots) {
      ctx.strokeStyle = couleur;
      ctx.stroke(chemin);
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.28, taille: 1.6 });
}

// ---------------------------------------------------------------- Tissu

/** Tissu : trame fine, plis doux. `motif` avec `teinte2` et `pas` (m). `plis` 0 = tapis à plat, 1 = couverture froissée. */
export function tissu(ctx: Ctx, poly: readonly Vec[], o: OptionsTexture & { teinte2?: string; motif?: 'uni' | 'rayures' | 'carreaux'; pas?: number; plis?: number } = {}): void {
  const { graine = 1, angle = 0, teinte = PALETTE.tissuRouge, usure = 0.3 } = o;
  const plis = o.plis ?? 0.6;
  dansForme(ctx, poly, angle, (b, px) => {
    fond(ctx, b, teinte);
    const pas = o.pas ?? 0.24;
    const t2 = o.teinte2 ?? eclaircir(teinte, 0.5);
    if (o.motif === 'rayures' || o.motif === 'carreaux') {
      ctx.fillStyle = alpha(t2, o.motif === 'rayures' ? 0.92 : 0.45);
      for (let i = Math.floor(b.x0 / pas / 2); i * pas * 2 < b.x1; i++) ctx.fillRect(i * pas * 2, b.y0, pas, b.y1 - b.y0);
      if (o.motif === 'carreaux') for (let j = Math.floor(b.y0 / pas / 2); j * pas * 2 < b.y1; j++) ctx.fillRect(b.x0, j * pas * 2, b.x1 - b.x0, pas);
    }
    if (px > 30) {
      // Trame croisée.
      const m = 0.028;
      ctx.lineWidth = 0.007;
      ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.2);
      ctx.beginPath();
      for (let j = Math.floor(b.y0 / m); j * m < b.y1; j++) {
        ctx.moveTo(b.x0, j * m);
        ctx.lineTo(b.x1, j * m);
      }
      ctx.stroke();
      ctx.strokeStyle = alpha(PALETTE.jour, 0.13);
      ctx.beginPath();
      for (let i = Math.floor(b.x0 / m); i * m < b.x1; i++) {
        ctx.moveTo(i * m, b.y0);
        ctx.lineTo(i * m, b.y1);
      }
      ctx.stroke();
    }
    if (plis <= 0) return;
    // Plis : longs fuseaux emboîtés, creux sombre d'un côté et crête claire de l'autre.
    const L = versLumiere(ctx);
    const cap = hacher(graine, 91) * 0.7 - 0.35 + 1.1;
    for (let i = Math.floor(b.x0 / 0.55) - 2; i * 0.55 < b.x1 + 1; i++) {
      for (let j = Math.floor(b.y0 / 0.8) - 2; j * 0.8 < b.y1 + 1; j++) {
        if (hacher(i, j, graine, 1) > 0.3 + plis * 0.5) continue;
        const x = (i + hacher(i, j, graine, 2)) * 0.55;
        const y = (j + hacher(i, j, graine, 3)) * 0.8;
        const a = cap + (hacher(i, j, graine, 4) - 0.5) * 0.9;
        const t = 0.6 + 0.8 * hacher(i, j, graine, 5);
        const fleche = (hacher(i, j, graine, 6) - 0.5) * 0.3;
        const fuseau = (d: number, l: number, c: string, op: number): void => {
          const ux = Math.cos(a);
          const uy = Math.sin(a);
          const xx = x + L.x * d;
          const yy = y + L.y * d;
          const mx = xx + ux * t * 0.45 - uy * fleche;
          const my = yy + uy * t * 0.45 + ux * fleche;
          ctx.fillStyle = alpha(c, op * plis);
          ctx.beginPath();
          ctx.moveTo(xx, yy);
          ctx.quadraticCurveTo(mx - uy * l, my + ux * l, xx + ux * t, yy + uy * t);
          ctx.quadraticCurveTo(mx + uy * l, my - ux * l, xx, yy);
          ctx.fill();
        };
        for (const k of [1, 0.65, 0.35]) fuseau(-0.02, 0.1 * k, PALETTE.fondOmbre, 0.13);
        for (const k of [1, 0.55]) fuseau(0.035, 0.07 * k, PALETTE.jour, 0.13);
      }
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.18 + usure * 0.25, taille: 1.8 });
}
