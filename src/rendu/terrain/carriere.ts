import { type Carte, type Climat, SOLS } from '../../carte/contrat';
import type { Masque } from '../../jeu/contrat';
import { PALETTE, lireCouleur } from '../palette';
import { TABLE, borner01, palier, tablesDeBruit, tirer } from './bruit';
import { C, Champs, ROCHE, pasDuReseau } from './champs';
import { couverture } from './sol';
import { BERGE, DEMI, MATIERES, NEIGE, css, gammeAnnee, gammeFixe, plusClair, plusSombre, teinte } from './teintes';
import { type Toile, grille, poserImage } from './toile';

/**
 * Carrière à ciel ouvert : la roche taillée en gradins, puis un sol plat dégagé. Se peint par-dessus
 * `dessinerTerrain`, sur les cases creusées ; ses bords se perdent dans la roche ou l'herbe voisine.
 */

/** Forme d'une zone taillée, en mètres. À fournir directement, ou à tirer d'un masque avec `tailleDepuisMasque`. */
export interface Taille {
  /** Distance au front de taille : > 0 dans la zone creusée, à partir de la roche encore debout ; < 0 dans la roche. */
  front(x: number, y: number): number;
  /** Part dégagée, 0 (intact) à 1 (creusé). Vaut 1 sur tout le front ; décroît vers l'herbe, où il n'y a pas de paroi. */
  part(x: number, y: number): number;
}

export interface OptionsCarriere {
  echelle: number;
  climat: Climat;
  /** Nombre de gradins entre le sommet du front et le sol plat (3 par défaut). */
  gradins?: number;
  /** Largeur d'un gradin, en mètres (1,6 par défaut). */
  largeurGradin?: number;
}

const RAYON = 14;
const SOL_MONTAGNE = SOLS.indexOf('montagne');

/** Taille d'un ensemble de cases creusées. Ne lit que les cases à moins de 14 m du rectangle : même résultat d'un bloc au voisin. */
export function tailleDepuisMasque(carte: Carte, creusees: Masque, x: number, y: number, largeur: number, hauteur: number): Taille {
  const m = RAYON + 4;
  const [i0, j0] = [Math.floor(x) - m, Math.floor(y) - m];
  const [nx, ny] = [Math.ceil(x + largeur) + m - i0, Math.ceil(y + hauteur) + m - j0];
  const creux = new Uint8Array(nx * ny);
  const part = new Float32Array(nx * ny);
  const loin = new Float32Array(nx * ny).fill(99);
  const dedans = new Float32Array(nx * ny).fill(99);
  for (let j = 0; j < ny; j++) {
    const Y = j0 + j;
    const plages = creusees.lignes[Y] ?? [];
    for (let k = 0; k < plages.length; k += 2) for (let X = Math.max(i0, plages[k]!); X < Math.min(i0 + nx, plages[k + 1]!); X++) creux[j * nx + X - i0] = 1;
    for (let i = 0; i < nx; i++) {
      const X = i0 + i;
      const n = j * nx + i;
      const dansCarte = X >= 0 && Y >= 0 && X < carte.cote && Y < carte.cote;
      if (creux[n]) part[n] = 1;
      if (creux[n]) dedans[n] = 0;
      else if (dansCarte && carte.sols[Y * carte.cote + X] === SOL_MONTAGNE) loin[n] = 0;
    }
  }
  // Distance à la roche debout (et, dans la roche, à la zone creusée), en deux balayages.
  const propager = (d: Float32Array): void => {
    const D = Math.SQRT2;
    const voir = (n: number, q: number, c: number): void => {
      if (d[q]! + c < d[n]!) d[n] = d[q]! + c;
    };
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = j * nx + i;
      voir(n, n - 1, 1); voir(n, n - nx, 1); voir(n, n - nx - 1, D); voir(n, n - nx + 1, D);
    }
    for (let j = ny - 2; j > 0; j--) for (let i = nx - 2; i > 0; i--) {
      const n = j * nx + i;
      voir(n, n + 1, 1); voir(n, n + nx, 1); voir(n, n + nx + 1, D); voir(n, n + nx - 1, D);
    }
  };
  propager(loin);
  propager(dedans);
  const signe = new Float32Array(nx * ny);
  for (let n = 0; n < signe.length; n++) {
    signe[n] = loin[n]! > 0 ? Math.min(RAYON, loin[n]! - 0.5) : -Math.min(RAYON, dedans[n]! - 0.5);
    // Le front lui-même est toujours plein : la part ne s'efface que vers le sol ouvert.
    if (loin[n] === 0) part[n] = 1;
  }
  const lire = (a: Float32Array, X: number, Y: number): number => {
    const [u, v] = [X - 0.5 - i0, Y - 0.5 - j0];
    const [i, j] = [Math.max(1, Math.min(nx - 3, Math.floor(u))), Math.max(1, Math.min(ny - 3, Math.floor(v)))];
    const poids = (t: number): number[] => [((1 - t) ** 3) / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (3 * (1 - t) ** 3 - 6 * (1 - t) ** 2 + 4) / 6, t ** 3 / 6];
    const [p, q] = [poids(borner01(u - i)), poids(borner01(v - j))];
    let s = 0;
    for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) s += p[c]! * q[b]! * a[(j - 1 + b) * nx + i - 1 + c]!;
    return s;
  };
  return { front: (X, Y) => lire(signe, X, Y), part: (X, Y) => lire(part, X, Y) };
}

const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;

/** Peint la zone taillée du rectangle [x, x+largeur[ × [y, y+hauteur[, origine du contexte au coin (x, y), en mètres. */
export function dessinerCarriere(ctx: Toile, carte: Carte, taille: Taille | Masque, x: number, y: number, largeur: number, hauteur: number, options: OptionsCarriere): void {
  const { echelle: e, climat, gradins = 3, largeurGradin: G = 1.6 } = options;
  const t: Taille = 'lignes' in taille ? tailleDepuisMasque(carte, taille, x - 1, y - 1, largeur + 2, hauteur + 2) : taille;
  const [gx, gy] = [grille(x, largeur, e), grille(y, hauteur, e)];
  const pas = pasDuReseau(e);
  const ch = new Champs(carte, x - 1, y - 1, x + largeur + 1, y + hauteur + 1, pas, true);
  const { nx, ny } = ch;
  const front = new Float32Array(nx * ny);
  const part = new Float32Array(nx * ny);
  const face = new Float32Array(nx * ny);
  let vide = true;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const [wx, wy] = [(ch.i0 + i) * pas, (ch.j0 + j) * pas];
      const n = j * nx + i;
      const f = (front[n] = t.front(wx, wy));
      part[n] = t.part(wx, wy);
      if (f < -0.8 || part[n]! < 0.02) continue;
      vide = false;
      // Orientation de la paroi : elle regarde vers l'intérieur du chantier. 1 = éclairée, -1 = à l'ombre.
      const [dx, dy] = [t.front(wx + 0.4, wy) - t.front(wx - 0.4, wy), t.front(wx, wy + 0.4) - t.front(wx, wy - 0.4)];
      face[n] = -(dx * 0.6 + dy * 0.8) / (Math.hypot(dx, dy) + 0.05);
    }
  }
  if (vide) return;

  const { taches } = tablesDeBruit();
  const image = new Uint8ClampedArray(gx.n * gy.n * 4);
  const roches = [0, 1, 2, 3].map((q) => gammeAnnee(MATIERES[ROCHE + q]!, climat));
  const terre = gammeAnnee(BERGE, climat);
  const gNeige = gammeFixe(NEIGE);
  const [encre, ombre, clarte] = [lireCouleur(PALETTE.encre), lireCouleur(PALETTE.fondOmbre), lireCouleur(PALETTE.jour)];
  const trait = Math.max(0.024, 0.5 / e);
  const fond = gradins * G;
  for (let j = 0; j < gy.n; j++) {
    const wy = (gy.p0 + j + 0.5) / e;
    const v = wy / pas - ch.j0;
    const b0 = Math.floor(v);
    for (let i = 0; i < gx.n; i++) {
      const wx = (gx.p0 + i + 0.5) / e;
      const u = wx / pas - ch.i0;
      const a0 = Math.floor(u);
      const k = b0 * nx + a0;
      const lire = (a: Float32Array): number => {
        const p = a[k]! + (a[k + 1]! - a[k]!) * (u - a0);
        return p + (a[k + nx]! + (a[k + nx + 1]! - a[k + nx]!) * (u - a0) - p) * (v - b0);
      };
      const p0 = lire(part);
      if (p0 < 0.02) continue;
      const n = (f: number, d: number): number => taches[(((wy * f + d + RECUL) & MASQUE) << 9) | ((wx * f + d * 1.7 + RECUL) & MASQUE)]!;
      const [A, B, B2] = [n(40, 7), n(98, 55), n(300, 21)];
      // Front cassé en facettes plutôt que rond : la pierre éclate droit.
      const s = lire(front) + A * 0.22 + B * 0.07;
      const couvre = borner01(0.5 + (s + 0.04) * e) * palier(0.36, 0.6, p0 + B * 0.09);
      if (couvre <= 0) continue;
      const f = lire(face);
      let r = 0;
      let g = 0;
      let b = 0;
      let total = 0;
      const auSol = palier(fond - 0.1, fond + 0.5, s);
      const rang = Math.min(gradins, Math.max(0, Math.floor(s / G)));
      const dansGradin = s - rang * G;
      const mur = rang < gradins || dansGradin < 1.4 ? dansGradin : 9;
      let ton = 0.45 - rang * 0.12 - A * 0.12 - B * 0.2 - B2 * 0.12;
      ton = ton < -1 ? -1 : ton > 1 ? 1 : ton;
      const q = ((ton + 1) * DEMI) | 0;
      for (let m = 0; m < 4; m++) {
        const w = lire(ch.canaux[ROCHE + m]!);
        if (w < 0.01) continue;
        total += w;
        r += roches[m]![q * 3]! * w;
        g += roches[m]![q * 3 + 1]! * w;
        b += roches[m]![q * 3 + 2]! * w;
      }
      if (total > 0) {
        r /= total;
        g /= total;
        b /= total;
      }
      // Sol dégagé : poussière de pierre et terre tassée, propre et plat.
      const dehors = 1 - borner01(total * 1.5);
      const terreux = auSol * 0.72 + (1 - auSol * 0.72) * dehors;
      const qt = ((borner01(0.62 - A * 0.13 - B * 0.13 - B2 * 0.07) * 2 * DEMI) | 0) * 3;
      r += (terre[qt]! - r) * terreux;
      g += (terre[qt + 1]! - g) * terreux;
      b += (terre[qt + 2]! - b) * terreux;
      // Paroi vue d'en haut, puis l'ombre qu'elle jette sur le gradin d'en dessous.
      const EP = 0.36;
      let lum = 0;
      if (mur < EP) lum = f > 0 ? 0.34 * f + 0.1 : f * 0.62 - 0.16;
      else if (f < 0) lum = -0.62 * -f * palier(EP + 0.95 * -f, EP, mur);
      else if (mur > G - 0.22 && rang < gradins) lum = 0.16;
      lum *= 1 - dehors;
      if (lum !== 0) {
        const c = lum > 0 ? clarte : ombre;
        const w = Math.abs(lum) * 0.85;
        r += (c[0] - r) * w;
        g += (c[1] - g) * w;
        b += (c[2] - b) * w;
      }
      if (climat.neige > 0) {
        const cov = couverture(climat.neige, borner01(0.5 + A * 0.26 + B * 0.1)) * (mur < EP ? 0.25 + 0.69 * dehors : 0.94);
        const tn = 0.25 - B * 0.2 + (lum < 0 ? lum * 1.2 : 0);
        const qn = (((tn < -1 ? 0 : tn > 1 ? 2 : tn + 1) * DEMI) | 0) * 3;
        r += (gNeige[qn]! - r) * cov;
        g += (gNeige[qn + 1]! - g) * cov;
        b += (gNeige[qn + 2]! - b) * cov;
      }
      // Hors de la roche d'origine, il n'y avait rien à tailler : les parois s'y éteignent.
      // Encre : l'arête de chaque paroi, et un filet à son pied.
      const arete = rang <= gradins ? borner01(0.5 + (trait * (rang === 0 ? 1.5 : 1.05) - Math.abs(dansGradin)) * e) * (rang === gradins && dansGradin > 1 ? 0 : 0.85) : 0;
      const pied = borner01(0.5 + (trait * 0.6 - Math.abs(mur - EP)) * e) * 0.5;
      const w = Math.max(arete, pied) * borner01(1.1 - B2 * 0.5) * (1 - dehors);
      r += (encre[0] - r) * w;
      g += (encre[1] - g) * w;
      b += (encre[2] - b) * w;
      const o = (j * gx.n + i) * 4;
      image[o] = r;
      image[o + 1] = g;
      image[o + 2] = b;
      image[o + 3] = 255 * couvre;
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  poserImage(ctx, image, gx.n, gy.n, gx.p0, gy.p0, e, x, y);
  if (e >= 9) {
    ctx.translate(-x, -y);
    chantier(ctx, ch, t, { x0: x, y0: y, x1: x + largeur, y1: y + hauteur }, e, climat, carte.graine, fond, G);
  }
  ctx.restore();
}

/** Coups de pic sur les parois, éclats au pied, blocs équarris prêts à partir. */
function chantier(ctx: Toile, ch: Champs, t: Taille, z: { x0: number; y0: number; x1: number; y1: number }, e: number, climat: Climat, graine: number, fond: number, G: number): void {
  const g = graine * 7 + 900;
  const nu = 1 - climat.neige * 0.7;
  const roche = (x: number, y: number): number => [0, 1, 2, 3].reduce((m, q) => (ch.lire(ROCHE + q, x, y) > ch.lire(ROCHE + m, x, y) ? q : m), 0);
  const lire = (x: number, y: number): [number, number, number, number] => {
    const s = t.front(x, y);
    const [dx, dy] = [t.front(x + 0.3, y) - t.front(x - 0.3, y), t.front(x, y + 0.3) - t.front(x, y - 0.3)];
    const l = Math.hypot(dx, dy) + 1e-6;
    return [s, dx / l, dy / l, l / 0.6];
  };
  const semer = (pas: number, marge: number, k: number, faire: (x: number, y: number, h: number, i: number, j: number) => void): void => {
    for (let j = Math.floor((z.y0 - marge) / pas); j * pas < z.y1 + marge; j++) {
      for (let i = Math.floor((z.x0 - marge) / pas); i * pas < z.x1 + marge; i++) faire((i + tirer(i, j, g + k)) * pas, (j + tirer(i, j, g + k + 1)) * pas, tirer(i, j, g + k + 2), i, j);
    }
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pics = new Path2D();
  semer(0.3, 0.6, 0, (x, y, h) => {
    const [s, dx, dy, raide] = lire(x, y);
    if (s < 0 || s > fond + 0.6 || raide < 0.5 || t.part(x, y) < 0.6 || ch.lire(C.montagne, x, y) < 0.5) return;
    const u = s % G;
    if (u > 0.42) return;
    const l = 0.12 + 0.12 * h;
    pics.moveTo(x - dx * u, y - dy * u);
    pics.lineTo(x - dx * u + dx * l, y - dy * u + dy * l);
  });
  ctx.strokeStyle = css(lireCouleur(PALETTE.encre), 0.38);
  ctx.lineWidth = Math.max(0.024, 0.5 / e);
  ctx.stroke(pics);

  const encre = css(lireCouleur(PALETTE.encre), 0.85);
  const tons = [0, 1, 2, 3].map((q) => MATIERES[ROCHE + q]!);
  semer(0.55, 0.4, 10, (x, y, h, i, j) => {
    const [s] = lire(x, y);
    const k = palier(0.3, 0.6, s) * palier(0.75, 0.95, t.part(x, y)) * borner01((0.55 - h - (s > fond + 1.5 ? 0.38 : 0)) * 6) * nu;
    if (k < 0.12) return;
    const r = (0.05 + 0.1 * tirer(i, j, g + 13) ** 2) * k;
    const c = tons[roche(x, y)]!;
    ctx.beginPath();
    for (let q = 0; q < 5; q++) {
      const a = q * 1.2566 + h * 9;
      const d = r * (0.8 + 0.4 * tirer(i, q, j));
      ctx[q ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
    }
    ctx.closePath();
    ctx.fillStyle = css(plusClair(teinte(c, 2, climat), 0.25 - h * 0.3));
    ctx.fill();
    ctx.strokeStyle = encre;
    ctx.lineWidth = Math.max(0.024, 0.55 / e);
    ctx.stroke();
  });
  // Blocs taillés, alignés au pied du dernier gradin.
  semer(2.6, 1.2, 20, (x, y, h, i, j) => {
    const [s, dx, dy] = lire(x, y);
    const k = palier(fond + 1, fond + 1.5, s) * palier(fond + 4.2, fond + 3.4, s) * palier(0.8, 0.97, t.part(x, y)) * (h < 0.5 ? 1 : 0);
    if (k < 0.2) return;
    const c = tons[roche(x, y)]!;
    const angle = Math.atan2(dy, dx) + (h - 0.25) * 0.3;
    const nb = 1 + Math.floor(tirer(i, j, g + 23) * 3);
    for (let q = 0; q < nb; q++) {
      const [l, w] = [0.62 * k, 0.4 * k];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + (tirer(i, j, g + 24 + q) - 0.5) * 0.16);
      ctx.translate(q === 2 ? 0.1 : (q - 0.5) * 0.52, q === 2 ? -0.02 : 0);
      ctx.beginPath();
      ctx.rect(-w / 2 + 0.05, -l / 2 + 0.07, w, l);
      ctx.fillStyle = 'rgba(34,20,42,0.32)';
      ctx.fill();
      ctx.beginPath();
      ctx.rect(-w / 2, -l / 2, w, l);
      ctx.fillStyle = css(plusSombre(teinte(c, 1, climat), 0.08));
      ctx.fill();
      ctx.strokeStyle = encre;
      ctx.lineWidth = Math.max(0.035, 0.7 / e);
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(-w / 2 + 0.05, -l / 2 + 0.05, w - 0.12, l - 0.12);
      ctx.fillStyle = climat.neige > 0 ? css([238 * climat.neige + teinte(c, 2, climat)[0] * (1 - climat.neige), 242 * climat.neige + teinte(c, 2, climat)[1] * (1 - climat.neige), 248 * climat.neige + teinte(c, 2, climat)[2] * (1 - climat.neige)]) : css(plusClair(teinte(c, 2, climat), 0.3));
      ctx.fill();
      ctx.restore();
    }
  });


}
