import type { Climat } from '../../carte/contrat';
import type { Boite } from '../formes';
import { PALETTE, lireCouleur } from '../palette';
import { borner01, bruitDoux, palier, tirer } from './bruit';
import { BOIS, C, type Champs, M, ROCHE } from './champs';
import { glaceEn, neigeEn } from './sol';
import { MATIERES, type Rvb, css, dosage, parSaison, plusClair, plusSombre, teinte, vers } from './teintes';
import type { Toile } from './toile';

/**
 * Petits détails posés sur le fond : touffes, fleurs, feuilles mortes, galets, roseaux, éboulis, vaguelettes.
 *
 * Chacun est ancré à une case d'une grille du monde et tiré au sort par cette case. Son apparition ou sa
 * disparition (saison, neige, lisière) passe toujours par sa TAILLE, qui varie en continu : rien ne surgit.
 * Tout est regroupé en quelques grands tracés, une couleur chacun.
 */

const COULEURS_FLEURS = ['#f7e04a', '#f4f0e4', '#d86aa6', '#8a7fd6', '#e2553f'] as const;

/** Contexte commun à tous les semis d'un rectangle. */
interface Semis {
  ctx: Toile;
  ch: Champs;
  z: Boite;
  e: number;
  climat: Climat;
  g: number;
  /** Taille laissée par la neige en un point : 1 à nu, 0 enseveli. */
  nu(x: number, y: number): number;
}

/** Parcourt les cases de côté `pas` dont le contenu, débordant de `marge`, touche le rectangle. */
function semer(s: Semis, pas: number, marge: number, k: number, chance: number, faire: (x: number, y: number, h: number, i: number, j: number) => void): void {
  const { z, g } = s;
  const [i0, i1] = [Math.floor((z.x0 - marge) / pas), Math.floor((z.x1 + marge) / pas)];
  const [j0, j1] = [Math.floor((z.y0 - marge) / pas), Math.floor((z.y1 + marge) / pas)];
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const h = tirer(i, j, g + k);
      if (h >= chance) continue;
      faire((i + tirer(i, j, g + k + 1)) * pas, (j + tirer(i, j, g + k + 2)) * pas, h / chance, i, j);
    }
  }
}

/** Tracés regroupés par couleur. */
class Lots {
  private readonly lots = new Map<string, Path2D>();
  de(couleur: string): Path2D {
    let p = this.lots.get(couleur);
    if (!p) this.lots.set(couleur, (p = new Path2D()));
    return p;
  }
  /** Toujours dans le même ordre, quel que soit le premier détail rencontré : sinon deux blocs voisins se superposeraient à l'envers. */
  private ordonnes(): [string, Path2D][] {
    return [...this.lots].sort(([a], [b]) => (a < b ? -1 : 1));
  }
  remplir(ctx: Toile): void {
    for (const [c, p] of this.ordonnes()) {
      ctx.fillStyle = c;
      ctx.fill(p);
    }
  }
}

export const rond = (p: Path2D, x: number, y: number, rx: number, ry = rx, a = 0): void => {
  p.moveTo(x + Math.cos(a) * rx, y + Math.sin(a) * rx);
  p.ellipse(x, y, rx, ry, a, 0, 6.2832);
};

const encre = (a: number): string => css(lireCouleur(PALETTE.encre), a);

// ───────────── Herbe ─────────────

/** Touffes, mousses et fleurs : les mêmes que la texture `herbe` du kit. */
function herbes(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const pas = 0.24;
  const tons = [M.plaine, M.coteau, M.feuillus].map((m) => {
    const t = MATIERES[m]!;
    const [f, b, c] = [teinte(t, 0, climat), teinte(t, 1, climat), teinte(t, 2, climat)];
    return [css(plusSombre(f, 0.22), 0.7), css(vers(b, f, 0.85), 0.7), css(plusClair(c, 0.25), 0.8), css(f, 0.22), css(c, 0.3)] as const;
  });
  const [mousses, brins] = [new Lots(), new Lots()];
  semer(s, pas, 0.35, 20, 1, (x, y, h, i, j) => {
    const n = bruitDoux(i * 0.13, j * 0.13, g + 20);
    const rase = h < 0.3;
    const h2 = tirer(i, j, g + 24);
    if (!rase && h2 >= 0.4 + n * n * 0.75) return;
    const plaine = ch.lire(M.plaine, x, y);
    const autre = ch.lire(M.coteau, x, y) + ch.lire(M.humide, x, y) + ch.lire(M.bouleaux, x, y) * 0.8;
    const bois = ch.lire(M.vieilleForet, x, y) * 0.5 + ch.lire(M.feuillus, x, y) * 0.3 + ch.lire(M.mixte, x, y) * 0.35;
    const verdure = plaine + autre + bois;
    // Lisière : les touffes se serrent et grossissent là où l'herbe s'arrête.
    const lisiere = 4 * verdure * (1 - verdure);
    const touffe = h2 < 0.1 + n * n * 0.75 + lisiere * 0.3;
    if ((!rase && !touffe) || verdure < 0.08) return;
    const d = ch.lire(C.berge, x, y);
    if (d > -0.4) return;
    const rive = palier(-1.3, -0.7, d);
    const k = palier(0.12, 0.5, verdure) * palier(-0.4, -0.62, d);
    if (k <= 0) return;
    const nu = s.nu(x, y);
    const lot = tons[bois > plaine && bois > autre ? 2 : autre > plaine ? 1 : 0]!;
    if (rase && nu > 0.05) {
      const r = (0.09 + 0.14 * n) * k * nu;
      rond(mousses.de(lot[h < 0.15 ? 3 : 4]), x, y, r, r * 0.6);
    }
    if (!touffe) return;
    const nb = 3 + Math.floor(tirer(i, j, 25) * 4);
    const taille = (0.09 + 0.11 * tirer(i, j, 26)) * k * (0.55 + 0.45 * nu) * (1 + 0.8 * Math.max(lisiere, rive));
    const p = brins.de(lot[h < 0.4 ? 0 : h < 0.75 ? 1 : 2]);
    for (let q = 0; q < nb; q++) {
      const u = q / (nb - 1) - 0.5;
      const a = -Math.PI / 2 + u * 1.9;
      const t = taille * (0.7 + 0.5 * tirer(i, j, 270 + q));
      const pied = x + u * 0.05;
      const [c, si] = [Math.cos(a) * t, Math.sin(a) * t];
      p.moveTo(pied - 0.013, y);
      p.quadraticCurveTo(pied + c * 0.35, y + si * 0.7, x + c, y + si);
      p.quadraticCurveTo(pied + c * 0.5, y + si * 0.45, pied + 0.016, y);
    }
  });
  mousses.remplir(ctx);
  if (e >= 12) brins.remplir(ctx);
}

/** Tiges sèches qui percent la neige : elles grandissent avec elle, et disent où sont l'herbe, le coteau et le marais. */
function tigesSeches(s: Semis): void {
  const { ctx, ch, e, g } = s;
  const [tiges, tetes, pieds] = [new Path2D(), new Path2D(), new Path2D()];
  semer(s, 0.5, 0.6, 210, 0.75, (x, y, h, i, j) => {
    const cov = 1 - s.nu(x, y);
    if (cov < 0.05) return;
    const pre = ch.lire(M.plaine, x, y) * 0.62 + ch.lire(M.coteau, x, y) * 0.95 + ch.lire(M.humide, x, y) + ch.lire(M.bouleaux, x, y) * 0.7 + (ch.lire(M.feuillus, x, y) + ch.lire(M.mixte, x, y) + ch.lire(M.vieilleForet, x, y)) * 0.4;
    // Par bouquets, avec de grandes nappes vides entre eux.
    const amas = bruitDoux(x / 4.2, y / 3.1, g + 214);
    const k = borner01((pre * (amas * 1.7 - 0.45) - h * 0.75) * 4) * cov * palier(-0.35, -0.75, ch.lire(C.berge, x, y));
    if (k < 0.1) return;
    rond(pieds, x + 0.03, y + 0.02, 0.15 * k, 0.07 * k);
    const nb = 2 + Math.floor(tirer(i, j, g + 215) * 3);
    for (let q = 0; q < nb; q++) {
      const a = -1.57 + (q - (nb - 1) / 2) * 0.5 + (tirer(i, j, g + 216 + q) - 0.5) * 0.5;
      const l = (0.16 + 0.22 * tirer(i, j, g + 220 + q)) * k;
      const [fx, fy] = [x + Math.cos(a) * l, y + Math.sin(a) * l];
      tiges.moveTo(x + (q - 1) * 0.02, y);
      tiges.quadraticCurveTo(x + Math.cos(a) * l * 0.3, y + Math.sin(a) * l * 0.7, fx, fy);
      if (q === 0) rond(tetes, fx, fy, 0.032 * k, 0.05 * k, a);
    }
  });
  ctx.fillStyle = 'rgba(110,132,180,0.45)';
  ctx.fill(pieds);
  ctx.lineWidth = Math.max(0.026, 0.6 / e);
  ctx.strokeStyle = 'rgba(104,78,44,0.95)';
  ctx.stroke(tiges);
  ctx.fillStyle = '#8a6335';
  ctx.fill(tetes);
}

function fleurs(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const dose = dosage([0.72, 0.28, 0.04, 0], climat);
  if (dose <= 0.01) return;
  const [petales, coeurs, cernes] = [new Lots(), new Path2D(), new Path2D()];
  semer(s, 0.24, 0.12, 30, 0.45 * dose, (x, y, h, i, j) => {
    const f = bruitDoux(i * 0.1, j * 0.1, g + 30);
    if (f < 0.62) return;
    const pre = ch.lire(M.plaine, x, y) + ch.lire(M.coteau, x, y) + ch.lire(M.bouleaux, x, y) * 0.7 + ch.lire(M.humide, x, y) * 0.6;
    const k = palier(0.4, 0.8, pre) * palier(-0.5, -0.8, ch.lire(C.berge, x, y)) * s.nu(x, y) * borner01((1 - h) * 6) * borner01((f - 0.62) * 9);
    if (k < 0.1) return;
    const r = Math.max(0.026 + 0.014 * tirer(i, j, 33), 0.42 / e) * k;
    const c = COULEURS_FLEURS[Math.floor(tirer(Math.floor(i / 9), Math.floor(j / 9), g + 31) * 5)]!;
    const p = petales.de(c);
    if (e < 22) {
      rond(p, x, y, r * 1.5);
      return;
    }
    for (let q = 0; q < 5; q++) {
      const a = q * 1.2566 + x * 9;
      rond(p, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.7);
    }
    rond(cernes, x, y, r * 1.85);
    rond(coeurs, x, y, r * 0.55);
  });
  if (e >= 22) {
    ctx.fillStyle = encre(0.4);
    ctx.fill(cernes);
  }
  petales.remplir(ctx);
  ctx.fillStyle = PALETTE.or;
  ctx.fill(coeurs);
}

// ───────────── Sous-bois ─────────────

function sousBois(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const part = (m: number, x: number, y: number): number => ch.lire(m, x, y);
  const sec = (x: number, y: number): number => palier(-0.3, -0.7, ch.lire(C.berge, x, y));

  // Coussins de mousse, d'abord : tout le reste tombe dessus.
  {
    const [bas, haut, cerne] = [new Path2D(), new Path2D(), new Path2D()];
    const ton = MATIERES[M.vieilleForet]!;
    semer(s, 0.62, 0.6, 40, 0.62, (x, y, h, i, j) => {
      const p = part(M.vieilleForet, x, y) + part(M.humide, x, y) * 0.45 + (part(M.feuillus, x, y) + part(M.mixte, x, y)) * 0.16 + part(M.coniferes, x, y) * 0.08;
      const k = borner01((p - h * 0.75) * 4) * sec(x, y) * s.nu(x, y);
      if (k < 0.05) return;
      const r = (0.13 + 0.2 * tirer(i, j, g + 43)) * k;
      const nb = 3 + Math.floor(tirer(i, j, g + 44) * 5);
      for (let q = 0; q < nb; q++) {
        const a = q * 2.4 + h * 9;
        const [e1, e2] = [0.35 + 0.6 * tirer(i + q, j, g + 45), 0.4 + 0.4 * tirer(i, j + q, g + 46)];
        const [u, v] = [x + Math.cos(a) * r * e1 * 1.2, y + Math.sin(a) * r * e1 * 0.8];
        rond(cerne, u, v, r * e2 + 0.028 * k, r * e2 * 0.8 + 0.028 * k);
        rond(bas, u, v, r * e2, r * e2 * 0.8);
        rond(haut, u - r * e2 * 0.2, v - r * e2 * 0.24, r * e2 * 0.55, r * e2 * 0.4);
      }
    });
    ctx.fillStyle = css(plusSombre(teinte(ton, 0, climat), 0.35), 0.75);
    ctx.fill(cerne);
    ctx.fillStyle = css(teinte(ton, 1, climat));
    ctx.fill(bas);
    ctx.fillStyle = css(teinte(ton, 2, climat), 0.75);
    ctx.fill(haut);
  }

  // Racines qui affleurent dans la vieille forêt.
  if (ch.contient(M.vieilleForet, 0.2)) {
    const [corps, reflet] = [new Path2D(), new Path2D()];
    semer(s, 2.3, 2.2, 50, 0.6, (x, y, h, i, j) => {
      const k = palier(0.35, 0.8, part(M.vieilleForet, x, y)) * sec(x, y) * (0.35 + 0.65 * s.nu(x, y));
      if (k < 0.1) return;
      // Une racine maîtresse qui serpente et s'effile, et deux qui s'en détachent.
      const a0 = tirer(i, j, g + 53) * 6.28;
      const racine = (x0: number, y0: number, a: number, long: number, w: number, n: number): [number, number, number][] => {
        const axe: [number, number, number][] = [];
        let [u, v, b] = [x0, y0, a];
        for (let q = 0; q <= 6; q++) {
          axe.push([u, v, w * (1 - q / 6.3)]);
          b += (tirer(i * 7 + q, j, g + 54 + n) - 0.5) * 1.1;
          u += (Math.cos(b) * long) / 6;
          v += (Math.sin(b) * long) / 6;
        }
        const cote = (s0: number, q: number): [number, number] => {
          const [p, o] = [axe[Math.max(0, q - 1)]!, axe[Math.min(6, q + 1)]!];
          const l = Math.hypot(o[0] - p[0], o[1] - p[1]) || 1;
          return [axe[q]![0] - ((o[1] - p[1]) / l) * axe[q]![2] * s0, axe[q]![1] + ((o[0] - p[0]) / l) * axe[q]![2] * s0];
        };
        for (let q = 0; q <= 6; q++) corps[q ? 'lineTo' : 'moveTo'](...cote(1, q));
        for (let q = 6; q >= 0; q--) corps.lineTo(...cote(-1, q));
        corps.closePath();
        for (let q = 0; q <= 5; q++) reflet[q ? 'lineTo' : 'moveTo'](...cote(-0.35, q));
        return axe;
      };
      const axe = racine(x, y, a0, (1.3 + 0.8 * h) * k, 0.085 * k, 0);
      for (const [q, c] of [[2, 0.9], [3, -0.8]] as const) racine(axe[q]![0], axe[q]![1], a0 + c, (0.6 + 0.4 * h) * k, 0.05 * k, q);
    });
    ctx.strokeStyle = encre(0.85);
    ctx.lineWidth = Math.max(0.04, 0.7 / e);
    ctx.stroke(corps);
    ctx.fillStyle = '#6a4a30';
    ctx.fill(corps);
    ctx.strokeStyle = 'rgba(196,158,104,0.55)';
    ctx.lineWidth = 0.025;
    ctx.stroke(reflet);
  }
  if (e < 10) return;

  // Aiguilles : un feutre de petits traits croisés.
  if (ch.contient(M.coniferes) || ch.contient(M.mixte)) {
    const [clair, sombre, cones] = [new Path2D(), new Path2D(), new Path2D()];
    semer(s, 0.2, 0.2, 60, 0.75, (x, y, h, i, j) => {
      const c = part(M.coniferes, x, y) + part(M.mixte, x, y) * 0.45;
      const k = borner01((c - h * 0.8) * 4) * s.nu(x, y) * sec(x, y);
      if (k < 0.1) return;
      const a = tirer(i, j, g + 63) * 6.28;
      const l = (0.09 + 0.1 * tirer(i, j, g + 64)) * k;
      const p = tirer(i, j, g + 65) < 0.55 ? clair : sombre;
      for (const b of [a, a + 0.8]) {
        p.moveTo(x, y);
        p.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
      }
      if (h < 0.03) rond(cones, x, y, 0.075 * k, 0.045 * k, a);
    });
    ctx.lineWidth = Math.max(0.014, 0.5 / e);
    ctx.strokeStyle = css(parSaison(['#c08c50', '#c49355', '#ca9452', '#b28f63'], climat), 0.7);
    ctx.stroke(clair);
    ctx.strokeStyle = 'rgba(38,22,18,0.55)';
    ctx.stroke(sombre);
    ctx.fillStyle = '#7a4d2c';
    ctx.fill(cones);
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = encre(0.8);
    ctx.stroke(cones);
  }

  // Feuilles mortes, brindilles, écorces de bouleau, champignons d'automne.
  const feuilles = new Lots();
  const cernes = new Path2D();
  const tons = [parSaison(['#8a6a35', '#8f7038', '#d8862f', '#8d6a42'], climat), parSaison(['#6f7f38', '#7d8a3e', '#c95a2c', '#7b5a3a'], climat), parSaison(['#a58a48', '#ab9148', '#e6b13f', '#a6855a'], climat)].map((c) => css(c));
  const dose = dosage([0.45, 0.38, 1, 0.75], climat);
  semer(s, 0.27, 0.2, 70, 0.8, (x, y, h, i, j) => {
    const c = part(M.feuillus, x, y) + part(M.mixte, x, y) * 0.6 + part(M.vieilleForet, x, y) * 0.4 + part(M.bouleaux, x, y) * 0.45;
    const k = borner01((c * dose - h) * 5) * s.nu(x, y) * sec(x, y);
    if (k < 0.12) return;
    const a = tirer(i, j, g + 73) * 6.28;
    const l = (0.055 + 0.05 * tirer(i, j, g + 74)) * k;
    const [px, py] = [Math.cos(a) * l, Math.sin(a) * l];
    for (const p of [feuilles.de(tons[Math.floor(tirer(i, j, g + 75) * 3)]!), cernes]) {
      p.moveTo(x - px, y - py);
      p.quadraticCurveTo(x - py * 0.95, y + px * 0.95, x + px, y + py);
      p.quadraticCurveTo(x + py * 0.95, y - px * 0.95, x - px, y - py);
    }
  });
  if (e >= 18) {
    ctx.strokeStyle = encre(0.5);
    ctx.lineWidth = 0.022;
    ctx.stroke(cernes);
  }
  feuilles.remplir(ctx);

  const [brindilles, ecorce, traits, chapeaux, points] = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const champignons = dosage([0, 0.05, 1, 0.1], climat);
  semer(s, 0.95, 0.5, 80, 0.75, (x, y, h, i, j) => {
    const foret = ch.lire(C.foret, x, y);
    const k = palier(0.3, 0.8, foret) * s.nu(x, y) * sec(x, y);
    if (k < 0.1) return;
    const a = tirer(i, j, g + 83) * 3.14;
    const [px, py] = [Math.cos(a), Math.sin(a)];
    const bouleau = part(M.bouleaux, x, y) / foret;
    if (h < 0.4 - bouleau * 0.22) {
      const l = (0.16 + 0.24 * tirer(i, j, g + 84)) * k;
      brindilles.moveTo(x - px * l, y - py * l);
      brindilles.quadraticCurveTo(x + py * 0.05, y - px * 0.05, x + px * l, y + py * l);
      brindilles.moveTo(x, y);
      brindilles.lineTo(x + (px * 0.7 - py * 0.6) * l * 0.6, y + (py * 0.7 + px * 0.6) * l * 0.6);
    } else if (h > 0.4 && h < 0.8) {
      const l = (0.12 + 0.13 * tirer(i, j, g + 85)) * borner01(bouleau * 2 - 0.4) * k;
      if (l < 0.02) return;
      const w = 0.05 * k;
      ecorce.moveTo(x - px * l + py * w, y - py * l - px * w);
      ecorce.lineTo(x + px * l + py * w, y + py * l - px * w);
      ecorce.lineTo(x + px * l * 0.9 - py * w, y + py * l * 0.9 + px * w);
      ecorce.lineTo(x - px * l * 0.95 - py * w, y - py * l * 0.95 + px * w);
      ecorce.closePath();
      for (const q of [-0.55 + h * 0.3, 0.45]) {
        traits.moveTo(x + px * l * q + py * w * 0.6, y + py * l * q - px * w * 0.6);
        traits.lineTo(x + px * l * q - py * w * 0.2, y + py * l * q + px * w * 0.2);
      }
    } else if (h > 0.8 && champignons > 0.02) {
      for (let q = 0; q < 3; q++) {
        const [u, v, r] = [x + Math.cos(a + q * 2.3) * 0.13, y + Math.sin(a + q * 2.3) * 0.11, (0.075 - q * 0.014) * champignons * k];
        rond(chapeaux, u, v, r);
        rond(points, u - r * 0.35, v - r * 0.3, r * 0.22);
        rond(points, u + r * 0.4, v + r * 0.1, r * 0.17);
      }
    }
  });
  ctx.lineWidth = Math.max(0.05, 1 / e);
  ctx.strokeStyle = encre(0.8);
  ctx.stroke(brindilles);
  ctx.lineWidth = 0.022;
  ctx.strokeStyle = '#8f6a45';
  ctx.stroke(brindilles);
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = encre(0.8);
  ctx.stroke(ecorce);
  ctx.stroke(chapeaux);
  ctx.fillStyle = '#efe8d8';
  ctx.fill(ecorce);
  ctx.lineWidth = 0.02;
  ctx.stroke(traits);
  ctx.fillStyle = '#c0432e';
  ctx.fill(chapeaux);
  ctx.fillStyle = '#f7ecd8';
  ctx.fill(points);
}

// ───────────── Pierres ─────────────

/** Pierres groupées par teinte : pied sombre, dessus clair tourné vers la lumière, contour d'encre. */
export class Pierres {
  private readonly pied = new Lots();
  private readonly dessus = new Lots();
  private readonly eclat = new Lots();
  private readonly contour = new Path2D();
  private readonly neige = new Path2D();
  private readonly ombre = new Path2D();
  private vide = true;

  constructor(private readonly e: number) {}

  /** `tons` : du sombre au clair. `blanc` : neige 0..1 sur le dessus. */
  poser(x: number, y: number, r: number, plat: number, a: number, g: number, tons: readonly [string, string, string], blanc: number): void {
    this.vide = false;
    const n = r > 0.25 ? 8 : 6;
    const pts: number[] = [];
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    for (let i = 0; i < n; i++) {
      const t = ((i + (tirer(g, i, 3) - 0.5) * 0.6) / n) * 6.2832;
      const d = r * (0.82 + 0.34 * tirer(g, i, 4));
      const [u, v] = [Math.cos(t) * d, Math.sin(t) * d * plat];
      pts.push(u * ca - v * sa, u * sa + v * ca);
    }
    // Angles adoucis : la courbe passe par le milieu des côtés.
    const forme = (p: Path2D, k: number, dx: number, dy: number): void => {
      for (let i = 0; i <= n; i++) {
        const [q, s] = [(i % n) * 2, ((i + 1) % n) * 2];
        const [mx, my] = [x + dx + ((pts[q]! + pts[s]!) / 2) * k, y + dy + ((pts[q + 1]! + pts[s + 1]!) / 2) * k];
        if (i) p.quadraticCurveTo(x + dx + pts[q]! * k, y + dy + pts[q + 1]! * k, mx, my);
        else p.moveTo(mx, my);
      }
    };
    rond(this.ombre, x + r * 0.16, y + r * 0.2, r * 1.12, r * plat * 1.12, a);
    forme(this.pied.de(tons[0]), 1, 0, 0);
    forme(this.contour, 1, 0, 0);
    forme(this.dessus.de(tons[1]), 0.8, -r * 0.09, -r * 0.12);
    if (r * this.e > 2.5) forme(this.eclat.de(tons[2]), 0.42, -r * 0.2, -r * 0.24);
    if (blanc > 0.02) forme(this.neige, 0.86 * Math.sqrt(blanc), -r * 0.1, -r * 0.12);
  }

  peindre(ctx: Toile): void {
    if (this.vide) return;
    ctx.fillStyle = 'rgba(34,20,42,0.3)';
    ctx.fill(this.ombre);
    this.pied.remplir(ctx);
    this.dessus.remplir(ctx);
    this.eclat.remplir(ctx);
    ctx.fillStyle = '#eef2f8';
    ctx.fill(this.neige);
    ctx.strokeStyle = encre(0.85);
    ctx.lineWidth = Math.max(0.032, 0.65 / this.e);
    ctx.stroke(this.contour);
  }
}

export type Trois = readonly [string, string, string];
export const troisTons = (m: number, climat: Climat, clarte = 0): Trois => {
  const t = MATIERES[m]!;
  const c = (v: Rvb): string => css(clarte > 0 ? plusClair(v, clarte) : plusSombre(v, -clarte));
  return [c(plusSombre(teinte(t, 0, climat), 0.12)), c(vers(teinte(t, 1, climat), teinte(t, 2, climat), 0.25)), c(plusClair(teinte(t, 2, climat), 0.2))];
};

/** Galets et coquillages des rives. */
function galets(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const pierres = new Pierres(e);
  const [coquilles, algues] = [new Path2D(), new Path2D()];
  const tons: readonly Trois[] = [troisTons(M.granit, climat), troisTons(M.calcaire, climat), troisTons(M.calcaire, climat, -0.22), troisTons(M.granit, climat, 0.3)];
  semer(s, 0.34, 0.3, 90, 0.8, (x, y, h, i, j) => {
    const d = ch.lire(C.berge, x, y);
    if (d < -4 || d > 0.7) return;
    const rive = ch.lire(M.rive, x, y);
    const oc = ch.lire(C.ocean, x, y);
    // Des nappes de galets, plus serrées près de l'eau douce.
    const nappe = bruitDoux(x / 2.6, y / 2.6, g + 95);
    const c = (rive * 0.55 + palier(-1, -0.2, d) * 0.4) * (0.25 + nappe * 1.1) * (1 - oc * 0.55);
    const k = borner01((c - h * 0.8) * 5) * palier(0.6, 0.1, d) * (0.7 + 0.3 * s.nu(x, y));
    if (k < 0.1) return;
    const r = (0.045 + 0.1 * tirer(i, j, g + 93) ** 2.5 + 0.03 * nappe) * k;
    pierres.poser(x, y, r, 0.72, h * 20, i * 91 + j * 7, tons[Math.floor(tirer(i, j, g + 94) * 4)]!, neigeEn(ch, x, y, climat.neige) * palier(0.1, -0.2, d));
  });
  // Laisse de mer : filaments d'algues et coquilles au plus haut des vagues.
  if (ch.contient(C.ocean, 0.3) && e >= 9) {
    semer(s, 0.42, 0.3, 100, 0.8, (x, y, h, i, j) => {
      const d = ch.lire(C.berge, x, y) + bruitDoux(x / 3, y / 3, g + 104) * 1.2;
      const k = borner01(1 - Math.abs(d + 1.1) / 0.45) * palier(0.4, 0.8, ch.lire(C.ocean, x, y)) * s.nu(x, y);
      if (k < 0.15) return;
      const a = tirer(i, j, g + 103) * 6.28;
      if (h < 0.7) {
        const l = 0.16 * k;
        algues.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l);
        algues.quadraticCurveTo(x + Math.sin(a) * l, y - Math.cos(a) * l, x + Math.cos(a) * l, y + Math.sin(a) * l);
      } else rond(coquilles, x, y, 0.06 * k, 0.045 * k, a);
    });
  }
  ctx.strokeStyle = 'rgba(84,86,44,0.75)';
  ctx.lineWidth = Math.max(0.03, 0.6 / e);
  ctx.stroke(algues);
  pierres.peindre(ctx);
  ctx.fillStyle = '#f8ecd9';
  ctx.fill(coquilles);
  ctx.strokeStyle = encre(0.7);
  ctx.lineWidth = 0.018;
  ctx.stroke(coquilles);
}

/** Éboulis au pied, blocs sur les replats, hachures dans le sens de la pente, touffes d'altitude. */
function montagne(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const pente = (x: number, y: number): [number, number, number] => {
    const [dx, dy] = [ch.lire(C.relief, x + 0.5, y) - ch.lire(C.relief, x - 0.5, y), ch.lire(C.relief, x, y + 0.5) - ch.lire(C.relief, x, y - 0.5)];
    const l = Math.hypot(dx, dy) + 1e-6;
    return [-dx / l, -dy / l, l];
  };
  // Hachures de gravure : elles descendent la paroi, serrées dans l'ombre.
  const [fines, claires] = [new Path2D(), new Path2D()];
  semer(s, e < 14 ? 0.95 : 0.6, 1.2, 110, 0.8, (x, y, h, i, j) => {
    const m = ch.lire(C.montagne, x, y);
    if (m < 0.35) return;
    const [dx, dy, raide] = pente(x, y);
    const jour = ch.lire(C.jour, x, y);
    const k = palier(0.35, 0.8, m) * palier(1, 3, raide) * borner01((jour < 0 ? 0.35 - jour : 0.5 - jour * 0.3) * 2.2 - h) * (1 - 0.6 * neigeEn(ch, x, y, climat.neige) * (jour > 0 ? 1 : 0.6));
    if (k < 0.08) return;
    const l = (0.5 + 0.8 * tirer(i, j, g + 113)) * Math.sqrt(k);
    const c = (tirer(i, j, g + 114) - 0.5) * 0.3 * l;
    const p = jour > 0.25 && h > 0.5 ? claires : fines;
    p.moveTo(x, y);
    p.quadraticCurveTo(x + dx * l * 0.5 - dy * c, y + dy * l * 0.5 + dx * c, x + dx * l, y + dy * l);
  });
  ctx.lineWidth = Math.max(0.026, 0.6 / e);
  ctx.strokeStyle = encre(0.42);
  ctx.stroke(fines);
  ctx.strokeStyle = 'rgba(255,242,204,0.4)';
  ctx.stroke(claires);

  const tons = Array.from({ length: 4 }, (_, q) => [-0.18, 0, 0.16].map((c) => troisTons(ROCHE + q, climat, c)));
  const roche = (x: number, y: number, u: number): number => {
    let r = u * ch.lire(C.montagne, x, y);
    for (let q = 0; q < 3; q++) if ((r -= ch.lire(ROCHE + q, x, y)) < 0) return q;
    // Le dernier type n'est retenu que s'il est là : sinon le premier présent.
    if (ch.lire(ROCHE + 3, x, y) > 0) return 3;
    for (let q = 0; q < 4; q++) if (ch.lire(ROCHE + q, x, y) > 0) return q;
    return 0;
  };
  const touffes = new Path2D();
  // Du gravier aux blocs : chaque taille se peint d'un coup, par-dessus la précédente.
  const tailles = ([[0.44, 0.07, 0.17, 140], [0.95, 0.2, 0.42, 130], [2.1, 0.45, 0.95, 120]] as const).filter(([, , rMax]) => rMax * e >= 1.6).map((t) => ({ t, pierres: new Pierres(e) }));
  for (const { t: [pas, rMin, rMax, k0], pierres } of tailles) {
    semer(s, pas, 1.3, k0, 0.85, (x, y, h, i, j) => {
      const m = ch.lire(C.montagne, x, y);
      if (m < 0.06) return;
      const [, , raide] = pente(x, y);
      // Le pied : 1 à la lisière de la roche. Les replats : là où la pente est faible.
      const pied = palier(0.06, 0.3, m) * palier(0.97, 0.55, m);
      const replat = palier(2.6, 1, raide) * palier(0.6, 0.95, m);
      const amas = bruitDoux(x / 4.5, y / 4.5, g + 125);
      const k = borner01((pied * (0.35 + amas * 0.75) + replat * (amas - 0.3) * 0.95 + 0.09 - h * 0.72) * 5) * palier(-0.1, -0.5, ch.lire(C.berge, x, y));
      if (k > 0.1) {
        const r = (rMin + (rMax - rMin) * tirer(i, j, g + k0 + 3) ** 1.6) * k;
        const q = roche(x, y, tirer(i, j, g + k0 + 4));
        const plat = q === 2 ? 0.45 : q === 1 ? 0.62 : 0.8;
        // Les plaques d'ardoise restent couchées dans le sens des feuillets.
        const a = q === 2 ? -0.43 + h * 0.3 : tirer(i, j, g + k0 + 5) * 6.28;
        pierres.poser(x, y, r, plat, a, i * 131 + j * 17 + k0, tons[q]![Math.floor(tirer(i, j, g + k0 + 6) * 3)]!, neigeEn(ch, x, y, climat.neige));
      } else if (k0 === 140 && replat > 0.2 && amas < 0.55) {
        const t = 0.13 * replat * s.nu(x, y);
        for (const u of [-0.6, -0.2, 0.2, 0.6]) {
          touffes.moveTo(x + u * 0.1, y);
          touffes.lineTo(x + Math.sin(u) * t, y - Math.cos(u) * t);
        }
      }
    });
  }
  ctx.strokeStyle = css(parSaison(['#6f8a3e', '#7d8740', '#94833c', '#7d7a50'], climat), 0.85);
  ctx.lineWidth = Math.max(0.03, 0.6 / e);
  ctx.stroke(touffes);
  for (const { pierres } of tailles) pierres.peindre(ctx);
}

/** Pierres éparses et touradons des coteaux. */
function coteaux(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const pierres = new Pierres(e);
  const [bas, haut] = [new Path2D(), new Path2D()];
  const tons = [troisTons(M.calcaire, climat, -0.12), troisTons(M.granit, climat, 0.15)];
  semer(s, 1.15, 0.6, 150, 0.6, (x, y, h, i, j) => {
    const c = ch.lire(M.coteau, x, y);
    const k = palier(0.35, 0.8, c) * palier(-0.4, -0.8, ch.lire(C.berge, x, y));
    if (k < 0.1) return;
    if (h < 0.24) {
      const r = (0.1 + 0.26 * tirer(i, j, g + 153) ** 2) * k;
      pierres.poser(x, y, r, 0.75, h * 40, i * 57 + j * 13, tons[h < 0.12 ? 0 : 1]!, neigeEn(ch, x, y, climat.neige));
      return;
    }
    const r = (0.1 + 0.12 * tirer(i, j, g + 153)) * k * s.nu(x, y);
    if (r < 0.02) return;
    for (let q = 0; q < 9; q++) {
      const a = q * 0.698 + h * 5;
      const l = r * (0.8 + 0.5 * tirer(i, j, g + 154 + q));
      (q % 3 ? bas : haut).moveTo(x, y);
      (q % 3 ? bas : haut).quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6 - r * 0.3, x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
  });
  ctx.lineWidth = Math.max(0.028, 0.6 / e);
  ctx.strokeStyle = css(plusSombre(teinte(MATIERES[M.coteau]!, 0, climat), 0.25), 0.75);
  ctx.stroke(bas);
  ctx.strokeStyle = css(plusClair(teinte(MATIERES[M.coteau]!, 2, climat), 0.2), 0.9);
  ctx.stroke(haut);
  pierres.peindre(ctx);
}

// ───────────── Eau ─────────────

function eaux(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const [clair, sombre, creux] = [new Path2D(), new Path2D(), new Path2D()];
  const libre = (x: number, y: number): number => 1 - glaceEn(ch, x, y, climat.gel);
  const aCanal = !!ch.canaux[C.canal];
  // Courant des rivières : des filets qui suivent les berges.
  semer(s, e < 12 ? 1.1 : 0.72, 1.6, 160, 0.8, (x, y, h, i, j) => {
    const d = ch.lire(C.berge, x, y);
    if (d < 0.35) return;
    const calme = Math.min(1, ch.lire(C.ocean, x, y) + ch.lire(C.lac, x, y) + palier(0.05, 0.4, ch.lire(M.humide, x, y)));
    const c2 = ch.lire(C.courant2x, x, y);
    const s2 = ch.lire(C.courant2y, x, y);
    // Un canal creusé est étroit : ses filets se serrent au milieu.
    const canal = aCanal ? ch.lire(C.canal, x, y) : 0;
    const k = palier(0.35 - canal * 0.2, 0.8 - canal * 0.38, d) * (1 - calme) * palier(0.15, 0.5, Math.hypot(c2, s2)) * libre(x, y);
    if (k < 0.1) return;
    const a = Math.atan2(s2, c2) / 2;
    const [px, py] = [Math.cos(a), Math.sin(a)];
    const l = (0.35 + 0.75 * tirer(i, j, g + 163)) * k * (1 - canal * 0.35);
    const c = (tirer(i, j, g + 164) - 0.5) * 0.35;
    const p = h < 0.55 ? clair : sombre;
    p.moveTo(x - px * l, y - py * l);
    p.bezierCurveTo(x - px * l * 0.4 - py * c, y - py * l * 0.4 + px * c, x + px * l * 0.4 + py * c, y + py * l * 0.4 - px * c, x + px * l, y + py * l);
  });
  // Rides des lacs, crêtes de l'océan : petits croissants doubles.
  semer(s, 1.5, 1.6, 170, 0.62, (x, y, h, i, j) => {
    const d = ch.lire(C.berge, x, y);
    if (d < 0.7) return;
    const oc = ch.lire(C.ocean, x, y);
    const k = palier(0.7, 1.6, d) * borner01(oc + ch.lire(C.lac, x, y)) * libre(x, y) * palier(0.2, 0.55, bruitDoux(x / 11, y / 7, g + 174) + oc * 0.25);
    if (k < 0.1) return;
    const l = (0.18 + 0.5 * h * h) * (1 + oc * 0.7) * k;
    const b = l * (0.3 + 0.2 * tirer(i, j, g + 173));
    const a = (bruitDoux(x / 25, y / 25, g + 175) - 0.5) * 1.1;
    const [px, py] = [Math.cos(a), Math.sin(a)];
    for (const [p, dy, r] of [[creux, 0.07, 1], [clair, 0, 1]] as const) {
      p.moveTo(x - px * l * r - py * dy, y - py * l * r + px * dy);
      p.quadraticCurveTo(x + py * b - py * dy, y - px * b + px * dy, x + px * l * r - py * dy, y + py * l * r + px * dy);
    }
  });
  ctx.lineWidth = Math.max(0.045, 0.7 / e);
  ctx.strokeStyle = 'rgba(24,52,92,0.34)';
  ctx.stroke(sombre);
  ctx.stroke(creux);
  ctx.strokeStyle = 'rgba(226,241,236,0.5)';
  ctx.stroke(clair);

  if (climat.gel > 0) {
    const [blanches, sombres] = [new Path2D(), new Path2D()];
    semer(s, 2.6, 2.6, 230, 0.7, (x, y, h, i, j) => {
      const k = glaceEn(ch, x, y, climat.gel) * palier(0.5, 1.2, ch.lire(C.berge, x, y));
      if (k < 0.1) return;
      // Une étoile de fêlures qui bifurquent, tant qu'elles restent sur la glace.
      for (let q = 0; q < 3; q++) {
        let a = h * 6.28 + q * 2.1;
        let [u, v] = [x, y];
        blanches.moveTo(u, v);
        sombres.moveTo(u + 0.03, v + 0.04);
        for (let n = 0; n < 5; n++) {
          a += (tirer(i * 5 + n, j * 3 + q, g + 233) - 0.5) * 1.1;
          const l = (0.22 + 0.3 * tirer(i + n, j - q, g + 234)) * k;
          u += Math.cos(a) * l;
          v += Math.sin(a) * l;
          if (ch.lire(C.berge, u, v) < 0.25) break;
          blanches.lineTo(u, v);
          sombres.lineTo(u + 0.03, v + 0.04);
        }
      }
    });
    ctx.lineWidth = Math.max(0.03, 0.6 / e);
    ctx.strokeStyle = 'rgba(32,72,104,0.4)';
    ctx.stroke(sombres);
    ctx.strokeStyle = 'rgba(244,250,252,0.85)';
    ctx.stroke(blanches);
  }

  // Nénuphars des lacs et des mares.
  const pousse = dosage([0.75, 1, 0.55, 0], climat);
  if (pousse <= 0.01) return;
  const [feuilles, cernes, corolles] = [new Path2D(), new Path2D(), new Path2D()];
  semer(s, 0.5, 0.4, 180, 0.7, (x, y, h, i, j) => {
    const d = ch.lire(C.berge, x, y);
    if (d < 0.25 || d > 3) return;
    const dormante = borner01(ch.lire(C.lac, x, y) + ch.lire(M.humide, x, y) * 2);
    const amas = bruitDoux(x / 5, y / 5, g + 184);
    const k = borner01((dormante * palier(0.56, 0.72, amas) - h * 0.9) * 4) * palier(0.25, 0.5, d) * palier(3, 2.2, d) * pousse * libre(x, y);
    if (k < 0.1) return;
    const r = (0.11 + 0.1 * tirer(i, j, g + 183)) * k;
    const a = h * 30;
    for (const [p, q] of [[cernes, r * 1.12], [feuilles, r]] as const) {
      p.moveTo(x, y);
      p.arc(x, y, q, a, a + 5.7);
      p.closePath();
    }
    if (tirer(i, j, g + 185) < 0.25) for (let q = 0; q < 6; q++) rond(corolles, x + Math.cos(q * 1.047) * r * 0.35, y + Math.sin(q * 1.047) * r * 0.35, r * 0.3, r * 0.16, q * 1.047);
  });
  ctx.fillStyle = 'rgba(20,48,44,0.7)';
  ctx.fill(cernes);
  ctx.fillStyle = css(parSaison(['#6fa548', '#7dab48', '#a6963f', '#8a8a50'], climat));
  ctx.fill(feuilles);
  ctx.fillStyle = '#f7dfe4';
  ctx.fill(corolles);
}

/** Roseaux au bord des eaux douces et dans les marais. */
function roseaux(s: Semis): void {
  const { ctx, ch, e, climat, g } = s;
  const [bas, haut, epis] = [new Path2D(), new Path2D(), new Path2D()];
  const ample = dosage([0.85, 1, 0.95, 0.75], climat);
  const aCanal = !!ch.canaux[C.canal];
  semer(s, 0.42, 0.9, 190, 0.85, (x, y, h, i, j) => {
    const d = ch.lire(C.berge, x, y);
    if (d < -1.6 || d > 1.1) return;
    const amas = bruitDoux(x / 5.5, y / 5.5, g + 194);
    const humide = ch.lire(M.humide, x, y);
    const c = palier(0.5, 0.68, amas + humide * 0.12) * (1 - borner01(ch.lire(C.ocean, x, y) * 1.6));
    const k = borner01((c - h * 0.8) * 4) * palier(-1.1 - humide * 0.5, -0.4, d) * palier(0.95 - humide * 0.3, 0.35 - humide * 0.2, d) * ample * (aCanal ? ch.lire(C.herbes, x, y) : 1);
    if (k < 0.12) return;
    const nu = 0.75 + 0.25 * s.nu(x, y);
    for (let q = 0; q < 6; q++) {
      const a = -1.5708 + (q - 2.5) * 0.42 + (tirer(i, j, g + 196 + q) - 0.5) * 0.4;
      const l = (0.3 + 0.38 * tirer(i, j, g + 203 + q)) * k * nu;
      const [u, v] = [x + (q - 2.5) * 0.035, y];
      const [fx, fy] = [u + Math.cos(a) * l, v + Math.sin(a) * l];
      const w = 0.024;
      const p = q % 2 ? haut : bas;
      p.moveTo(u - w, v);
      p.quadraticCurveTo(u + Math.cos(a) * l * 0.4 - w, v + Math.sin(a) * l * 0.65, fx, fy);
      p.quadraticCurveTo(u + Math.cos(a) * l * 0.4 + w, v + Math.sin(a) * l * 0.55, u + w, v);
      if (q === 2 || (q === 4 && h < 0.4)) {
        epis.moveTo(u + Math.cos(a) * l * 0.8, v + Math.sin(a) * l * 0.8);
        epis.lineTo(u + Math.cos(a) * l * 1.08, v + Math.sin(a) * l * 1.08);
      }
    }
  });
  const base = parSaison(['#4f8a3a', '#6b9440', '#b0953f', '#b3a068'], climat);
  ctx.strokeStyle = encre(0.55);
  ctx.lineWidth = Math.max(0.03, 0.6 / e);
  ctx.stroke(bas);
  ctx.stroke(haut);
  ctx.fillStyle = css(plusSombre(base, 0.2));
  ctx.fill(bas);
  ctx.fillStyle = css(plusClair(base, 0.18));
  ctx.fill(haut);
  ctx.strokeStyle = encre(0.9);
  ctx.lineWidth = Math.max(0.085, 1.1 / e);
  ctx.stroke(epis);
  ctx.strokeStyle = '#8a5530';
  ctx.lineWidth = Math.max(0.05, 0.6 / e);
  ctx.stroke(epis);
}

/** Peint tous les détails du rectangle `z` ; `ctx` est en mètres du monde. Rien sous 7 px/m. */
export function peindreDetails(ctx: Toile, ch: Champs, z: Boite, e: number, climat: Climat, graine: number): void {
  if (e < 7) return;
  const g = (graine % 100003) * 7;
  const s: Semis = { ctx, ch, z, e, climat, g, nu: (x, y) => 1 - neigeEn(ch, x, y, climat.neige) };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const verts = ch.presentes.some((m) => m < M.rive || (m >= BOIS && m < ROCHE && m !== M.coniferes));
  if (ch.contient(C.berge, 0.2)) eaux(s);
  if (ch.contient(C.foret) || ch.contient(M.humide)) sousBois(s);
  if (verts && e >= 10) herbes(s);
  if (verts) fleurs(s);
  if (verts && climat.neige > 0) tigesSeches(s);
  if (ch.contient(M.coteau)) coteaux(s);
  if (ch.contient(C.berge, -4.1)) galets(s);
  if (ch.contient(C.montagne)) montagne(s);
  if (ch.contient(C.berge, -1.7)) roseaux(s);
}
