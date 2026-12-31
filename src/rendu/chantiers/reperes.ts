import { FENETRES, type Modele, type ModeleFenetre, type ModelePorte, OUVERTURES, PORTES } from '../../donnees/ouvertures';
import { contient } from '../../modele/geometrie';
import type { OuverturePlacee } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { etatDe } from '../exterieur/saisons';
import { ovale, rectangle, rectangleArrondi, tourner } from '../formes';
import type { MurTrace } from '../maison/murs';
import { filet, latte } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { biseau, bomber, ombreContact, ombreVolume } from '../volume';
import { BOIS_NEUF, CORDE, type Ctx, bout, perche, v } from './outils';

/**
 * Ce que les bâtisseurs laissent devant chaque ouverture à venir (choix du créateur). Dès le tracé, des piquets : deux grands, à chiffon de lin, et un
 * seuil de planches pour une porte ; deux petits et une ficelle pour une fenêtre. Quand les murs commencent, la menuiserie du modèle choisi arrive à
 * terre : la porte couchée à côté de son entrée, la fenêtre au pied du mur. Elle quitte le sol quand on la pose.
 * Tout est peint dans l'image du chantier ; le modèle est dans la clé du plan, donc en changer repeint ce qui est à terre.
 */

/** Une ouverture à venir, dans son mur ; `pose` : 0 baie vide, 0,5 huisserie, 1 finie. */
export interface AVenir {
  o: OuverturePlacee;
  m: MurTrace;
  pose: number;
  graine: number;
}
/** Le modèle de cette ouverture, tel que le décrit `src/donnees/ouvertures.ts` ; absent : le dessin d'origine. */
const modele = (q: AVenir): Modele | undefined => { const id = q.o.ouverture.style ?? ''; return Object.hasOwn(OUVERTURES, id) ? OUVERTURES[id] : undefined; };
const estPorte = (q: AVenir): boolean => q.o.ouverture.type === 'porte';
/** Un muret n'a pas de dedans : seul un mur de cloison en a un des deux côtés. */
const dehors = (q: AVenir): boolean => q.o.segment.type !== 'cloison';
const auVolet = (q: AVenir): boolean => modele(q)?.type === 'fenetre' && (modele(q) as ModeleFenetre).garniture === 'volet';
/** Le vantail et les volets se pendent en dernier, le châssis vient avec l'huisserie : ils quittent alors le sol. */
const aTerre = (q: AVenir): boolean => !q.o.ouverture.libre && q.pose < (estPorte(q) || auVolet(q) ? 0.72 : 0.5);
const plante = (q: AVenir): boolean => q.pose < 0.5;

/** Du mur vers le dehors (m) : les piquets, juste au-delà du bord du toit ; la menuiserie couchée. */
const recul = (q: AVenir): number => q.m.epaisseur / 2 + 0.48;

/** Au milieu de l'ouverture : x le long du mur, y négatif vers le dehors. */
function chez(ctx: Ctx, q: AVenir, f: () => void): void {
  ctx.save();
  ctx.translate(q.o.centre.x, q.o.centre.y);
  ctx.rotate(q.m.angle);
  f();
  ctx.restore();
}
const enPlan = (q: AVenir, p: Vec): Vec => { const r = tourner(p, q.m.angle); return { x: q.o.centre.x + r.x, y: q.o.centre.y + r.y }; };

// ───────────── Les piquets ─────────────

const demi = (q: AVenir): number => q.o.largeur / 2 + 0.06;

/** Un piquet épointé, un peu penché : le pied, puis la tête qui a reçu la masse. */
function piquet(ctx: Ctx, x: number, y: number, r: number, penche: number, graine: number): void {
  const pied = ovale(x, y, r * 1.7, r * 1.5, graine, 0.16);
  remplir(ctx, pied, alpha('#5d4430', 0.75));
  const tete = { x: x + penche * r * 2.6, y: y - r * 1.9 };
  perche(ctx, [{ x, y }, tete], r * 1.5, BOIS_NEUF);
  bout(ctx, tete.x, tete.y, r, BOIS_NEUF, graine);
}
/** Bande de lin nouée, qui pend d'un côté (`vers`). */
function chiffon(ctx: Ctx, x: number, y: number, l: number, vers: number, graine: number): void {
  const a = (hacher(graine, 1) - 0.5) * 0.06;
  const f = v([x - vers * 0.02, y - 0.045], [x + vers * l * 0.5, y - 0.02 + a], [x + vers * l, y + 0.03 + a], [x + vers * l * 0.86, y + 0.08 + a], [x + vers * l, y + 0.13 + a], [x + vers * l * 0.45, y + 0.075], [x - vers * 0.02, y + 0.045]);
  ombreContact(ctx, f, 0.05, 0.4);
  remplir(ctx, f, '#efe4c8');
  filet(ctx, v([x + vers * 0.03, y + 0.02], [x + vers * l * 0.8, y + 0.07 + a]), '#cdbb92', 0.016);
  contourEncre(ctx, f, { ep: 0.024, graine });
}
function piquets(ctx: Ctx, q: AVenir): void {
  const [d, y, g] = [demi(q), -recul(q), q.graine];
  if (estPorte(q)) {
    for (const s of [-1, 1]) {
      piquet(ctx, s * d, y, 0.095, s * 0.35, g + s);
      chiffon(ctx, s * (d + 0.1), y - 0.13, 0.3, s, g + s * 5);
    }
    return;
  }
  // La ficelle, à hauteur d'appui, et son nœud.
  const L = v([-d, y - 0.09], [0, y - 0.05], [d, y - 0.09]);
  filet(ctx, L.map((p) => ({ x: p.x + 0.04, y: p.y + 0.09 })), alpha(PALETTE.fondOmbre, 0.4), 0.04);
  filet(ctx, L, PALETTE.encre, 0.085);
  filet(ctx, L, eclaircir(CORDE, 0.5), 0.05);
  for (const s of [-1, 1]) piquet(ctx, s * d, y, 0.065, s * 0.2, g + s);
  bout(ctx, 0, y - 0.05, 0.045, CORDE, g);
}
/** Le seuil de planche, posé dans la baie et qui dépasse dehors : par-dessus la terre battue, sous le linteau s'il est là. */
export function seuilDePlanche(ctx: Ctx, q: AVenir): void {
  if (!estPorte(q) || !plante(q)) return;
  chez(ctx, q, () => {
    const e = q.m.epaisseur / 2;
    const [y0, y1] = [-(dehors(q) ? recul(q) - 0.08 : e + 0.04), e + 0.04];
    const l = q.o.largeur + 0.02;
    ombreContact(ctx, rectangle(0, (y0 + y1) / 2, l, y1 - y0), 0.07, 0.45);
    const n = 3;
    for (let i = 0; i < n; i++) latte(ctx, 0, y0 + ((i + 0.5) * (y1 - y0)) / n, l + (hacher(q.graine, i) - 0.5) * 0.08, (y1 - y0) / n - 0.012, varierDe(eclaircir(BOIS_NEUF, 0.16), hacher(q.graine, i, 2), 0.5, 0.08), { graine: q.graine + i, ep: 0.032, relief: 1, usure: 0.2 });
  });
}

// ───────────── Où se couche la menuiserie ─────────────

/** Longueur d'une porte de maison et d'un portillon (m) : couchés, ils montrent leur vraie taille. */
const HAUT_PORTE = 1.85;
const HAUT_PORTILLON = 0.95;
const hautPorte = (q: AVenir): number => ((modele(q) as ModelePorte | undefined)?.muret ? HAUT_PORTILLON : HAUT_PORTE);
/** Deux vantaux : le second est jeté sur le premier, en retrait. */
const RETRAIT = 0.3;
const vantaux = (q: AVenir): 1 | 2 => (modele(q) as ModelePorte | undefined)?.vantaux ?? 1;
const hautFenetre = (l: number): number => Math.min(0.82, l * 0.8 + 0.18);

/** Une pièce couchée : son milieu et son angle dans le repère de l'ouverture, sa longueur et sa largeur. */
export interface Couche {
  x: number;
  y: number;
  angle: number;
  l: number;
  h: number;
  /** La porte n'a trouvé sa place que devant son entrée. */
  devant?: true;
}
export const empriseCouchee = (q: AVenir, c: Couche): Vec[] => rectangle(c.x, c.y, c.l, c.h, c.angle).map((p) => enPlan(q, p));

/** Deux rectangles, même tournés, se mordent-ils ? */
function seMordent(a: readonly Vec[], b: readonly Vec[]): boolean {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const [p, q] = [poly[i]!, poly[(i + 1) % poly.length]!];
    const n = { x: q.y - p.y, y: p.x - q.x };
    const de = (l: readonly Vec[]): [number, number] => { const t = l.map((k) => k.x * n.x + k.y * n.y); return [Math.min(...t), Math.max(...t)]; };
    const [[a0, a1], [b0, b1]] = [de(a), de(b)];
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
/** Ce qu'il faut laisser libre devant une ouverture : le passage d'une porte, des deux côtés ; les piquets d'une fenêtre et sa pièce. */
export function devantOuverture(q: AVenir): Vec[] {
  const e = q.m.epaisseur / 2;
  const [y0, y1] = estPorte(q) ? [-(e + 1.3), e + 1] : [-(e + 1.6), 0];
  return rectangle(0, (y0 + y1) / 2, q.o.largeur + (estPorte(q) ? 0.1 : 0), y1 - y0).map((p) => enPlan(q, p));
}

/**
 * Où chaque pièce attend. La porte se couche le long du mur, à côté de l'entrée, du côté libre ; une porte du dedans, dans l'une des deux pièces.
 * `pieces` : les salles. `gene` : l'échelle, l'échafaudage. Rien ne dépend de l'étape : une pièce ne change pas de place pendant les travaux.
 */
export function coucher(liste: readonly AVenir[], pieces: readonly (readonly Vec[])[], gene: readonly (readonly Vec[])[] = []): Map<AVenir, Couche> {
  const res = new Map<AVenir, Couche>();
  for (const q of liste) if (!estPorte(q)) {
    const [l, h] = [q.o.largeur, hautFenetre(q.o.largeur)];
    res.set(q, { x: 0, y: -(q.m.epaisseur / 2 + 0.74 + h / 2), angle: (hacher(q.graine, 77) - 0.5) * 0.09, l, h });
  }
  const posees: Vec[][] = [];
  for (const q of liste) if (estPorte(q) && !q.o.ouverture.libre) {
    const [L, e, auDehors] = [hautPorte(q), q.m.epaisseur / 2, dehors(q)];
    const n = vantaux(q);
    const h = n === 2 ? q.o.largeur / 2 + RETRAIT : q.o.largeur;
    const biais = (hacher(q.graine, 77) - 0.5) * 0.07;
    const choix: { c: Couche; cout: number }[] = [];
    const essayer = (c: Couche, cout: number): void => {
      const f = empriseCouchee(q, c);
      const points = [...f, ...f.map((p, i) => ({ x: (p.x + f[(i + 1) % 4]!.x) / 2, y: (p.y + f[(i + 1) % 4]!.y) / 2 })), enPlan(q, c)];
      // Dehors, hors de toutes les salles ; dedans, tout entière dans une seule.
      const mal = auDehors ? points.some((p) => pieces.some((s) => contient(s, p))) : !pieces.some((s) => points.every((p) => contient(s, p)));
      const bute = liste.filter((o) => (o !== q || !c.devant) && seMordent(f, devantOuverture(o))).length;
      choix.push({ c, cout: cout + (mal ? 20 : 0) + bute * 6 + posees.filter((p) => seMordent(f, p)).length * 8 + gene.filter((p) => seMordent(f, p)).length * 2.4 });
    };
    const tour = hacher(q.graine, 5) < 0.5 ? -1 : 1;
    for (const s of [tour, -tour]) for (const plus of [0, 0.4, 0.8, 1.2, 1.6, 2]) for (const v of auDehors ? [-1] : [1, -1]) {
      const cote = q.o.largeur / 2 + (auDehors ? 0.42 : 0.2) + plus;
      essayer({ x: s * (cote + L / 2), y: v * (e + (auDehors ? 0.42 : 0.16) + h / 2), angle: biais, l: L, h }, plus + (s === tour ? 0 : 0.05) + (v > 0 ? 0 : 0.02));
      // Dans une petite pièce, debout contre le mur d'à côté.
      if (!auDehors) essayer({ x: s * (cote + h / 2), y: v * (e + 0.16 + L / 2), angle: Math.PI / 2 + biais, l: L, h }, 0.6 + plus);
    }
    essayer({ x: 0, y: -(e + (auDehors ? 0.74 : 0.3) + h / 2), angle: biais, l: L, h, devant: true }, 5);
    const { c } = choix.reduce((a, b) => (b.cout < a.cout ? b : a));
    res.set(q, c);
    posees.push(empriseCouchee(q, c));
  }
  return res;
}

// ───────────── La menuiserie, vue de face ─────────────

/** Deux cales sous la pièce, pour qu'elle ne boive pas l'eau du sol. */
function cales(ctx: Ctx, l: number, h: number, graine: number): void {
  for (const s of [-1, 1]) latte(ctx, s * l * 0.32, 0, h + 0.2, 0.09, '#8f6a40', { angle: Math.PI / 2, graine: graine + s, ep: 0.026 });
}
const ORIGINE: Pick<ModelePorte, 'teinte' | 'ferrures' | 'decor'> = { teinte: melanger(PALETTE.bois, PALETTE.boisClair, 0.25), ferrures: PALETTE.fer, decor: 'clous' };

/** Un vantail couché : sa hauteur le long de x ; `cote` : le côté des gonds. Le bois, les ferrures et le décor sont ceux du modèle. */
function vantail(ctx: Ctx, s: Pick<ModelePorte, 'teinte' | 'ferrures' | 'decor'>, L: number, l: number, cote: number, graine: number): void {
  const fer = s.ferrures;
  // Fraîchement raboté : la teinte du modèle, avant la patine. Le vieux gris des planches ferait une dalle de pierre, le soir.
  const bois = s.decor === 'grille' ? s.teinte : eclaircir(s.teinte, s.decor === 'planches' || s.decor === 'lattes' ? 0.34 : 0.16);
  const forme = rectangle(0, 0, L, l);
  const piece = (f: readonly Vec[], teinte: string, relief: number): void => {
    remplir(ctx, f, teinte);
    biseau(ctx, f, 0.022, relief);
    contourEncre(ctx, f, { ep: 0.02, graine });
  };
  const debout = Math.PI / 2;
  if (s.decor === 'lattes' || s.decor === 'barreaux' || s.decor === 'grille') {
    // À claire-voie : on voit le sol au travers.
    const metal = s.decor === 'grille';
    const n = Math.max(4, Math.round(l / (metal ? 0.13 : 0.16)));
    ombreContact(ctx, forme, 0.07, 0.3);
    for (let i = 0; i < n; i++) {
      const y = -l / 2 + ((i + 0.5) * l) / n;
      if (metal) { filet(ctx, v([-L / 2, y], [L / 2, y]), PALETTE.encre, 0.055); filet(ctx, v([-L / 2, y], [L / 2, y]), eclaircir(fer, 0.42), 0.022); }
      else latte(ctx, 0, y, L - (s.decor === 'lattes' ? 0.08 * hacher(graine, i, 4) : 0), s.decor === 'lattes' ? (l / n) * 0.7 : 0.055, varierDe(bois, hacher(graine, i), 0.5, 0.1), { graine: graine + i, ep: 0.022, relief: 1, arrondi: s.decor === 'barreaux' ? 0.02 : 0 });
      if (metal) remplir(ctx, v([L / 2, y - 0.04], [L / 2 + 0.11, y], [L / 2, y + 0.04]), PALETTE.encre);
    }
    for (const x of [-L * 0.36, L * 0.36]) {
      if (metal) piece(rectangle(x, 0, 0.05, l), eclaircir(fer, 0.2), 1);
      else latte(ctx, x, 0, l, s.decor === 'barreaux' ? 0.14 : 0.09, assombrir(bois, 0.08), { angle: debout, graine: graine + x * 9, ep: 0.026, relief: 1 });
    }
    if (metal) for (const y of [-l * 0.22, l * 0.22]) { filet(ctx, ovale(0, y, 0.12, 0.09, 1, 0, 0, 16), PALETTE.encre, 0.05, true); filet(ctx, ovale(0, y, 0.12, 0.09, 1, 0, 0, 16), eclaircir(fer, 0.42), 0.02, true); }
    return;
  }
  ombreContact(ctx, forme.map((p) => ({ x: p.x + 0.03, y: p.y + 0.04 })), 0.13, 0.6);
  const n = Math.max(2, Math.round(l / (s.decor === 'planches' ? 0.21 : 0.17)));
  const rang = (i: number): number => -l / 2 + ((i + 0.5) * l) / n;
  for (let i = 0; i < n; i++) latte(ctx, 0, rang(i), L, l / n - 0.004, varierDe(bois, hacher(graine, i), 0.5, 0.09), { graine: graine + i, ep: 0.02, usure: s.decor === 'planches' ? 0.6 : 0.2 });
  if (s.decor === 'planches') {
    for (const x of [-0.6, 0.6]) {
      latte(ctx, x, 0, l * 0.94, 0.14, eclaircir(bois, 0.16), { angle: debout, graine: graine + x * 10, ep: 0.028, relief: 1.1 });
      for (let i = 0; i < n; i++) for (const d of [-0.03, 0.03]) remplir(ctx, ovale(x + d, rang(i), 0.018, 0.018, 1, 0, 0, 8), '#3a363e');
    }
  } else if (s.decor === 'clous') {
    for (const x of [-0.6, 0.6]) piece(rectangle(x, cote * l * 0.06, 0.085, l * 0.88), fer, 1);
    for (const x of [-0.36, -0.12, 0.12, 0.36]) for (let i = 0; i < n; i++) {
      remplir(ctx, ovale(x, rang(i), 0.026, 0.026, 1, 0, 0, 8), assombrir(fer, 0.5));
      remplir(ctx, ovale(x - 0.007, rang(i) - 0.007, 0.012, 0.012, 1, 0, 0, 8), eclaircir(fer, 0.6));
    }
  } else {
    // Panneaux en creux ; un losange sculpté, puis des ferrures, dans ceux des portes riches.
    for (let i = 0; i < 3; i++) {
      const x = ((i + 0.5) / 3 - 0.5) * L;
      piece(rectangle(x, 0, L / 3 - 0.14, l - 0.2), eclaircir(bois, 0.2), -0.9);
      if (s.decor !== 'panneaux') piece(v([x - 0.15, 0], [x, -l * 0.25], [x + 0.15, 0], [x, l * 0.25]), s.decor === 'ferrures' ? fer : eclaircir(bois, 0.42), 0.9);
    }
    if (s.decor === 'panneaux') for (const x of [-0.62, 0.62]) piece(rectangle(x, cote * l * 0.3, 0.07, l * 0.36), fer, 1);
    else for (const x of [-L / 2 + 0.09, -L / 6, L / 6, L / 2 - 0.09]) piece(rectangle(x, 0, s.decor === 'ferrures' ? 0.08 : 0.05, l * 0.97), fer, 1);
  }
  contourEncre(ctx, forme, { ep: 0.05, graine });
  // L'anneau, du côté qui s'ouvre.
  const anneau = ovale(0.06, -cote * (l / 2 - 0.12), 0.055, 0.055, 1, 0, 0, 14);
  filet(ctx, anneau, PALETTE.encre, 0.045, true);
  filet(ctx, anneau, eclaircir(s.decor === 'planches' ? PALETTE.fer : fer, 0.3), 0.02, true);
}

/** Bois du dormant, celui que `huisserie` met dans la baie. */
const DORMANT = '#d6a45f';
function dormant(ctx: Ctx, x: number, l: number, h: number, graine: number, teinte = DORMANT): void {
  for (const k of [-1, 1]) {
    latte(ctx, x, k * (h / 2 - 0.03), l + 0.06, 0.095, teinte, { graine: graine + k, ep: 0.03, relief: 1.1 });
    latte(ctx, x + k * (l / 2 - 0.03), 0, h - 0.06, 0.095, teinte, { angle: Math.PI / 2, graine: graine + k + 3, ep: 0.03, relief: 1.1 });
  }
}
/** Un panneau de fenêtre et sa garniture ; un modèle à garniture inconnue a des croisillons, sur la couleur de son verre. */
function panneau(ctx: Ctx, s: Pick<ModeleFenetre, 'garniture' | 'verre' | 'verres'>, x: number, l: number, h: number, graine: number): void {
  const forme = rectangle(x, 0, l, h);
  ombreContact(ctx, forme.map((p) => ({ x: p.x + 0.025, y: p.y + 0.035 })), 0.1, 0.6);
  remplir(ctx, forme, s.verre);
  const [plomb, bois] = [assombrir(PALETTE.fer, 0.45), melanger(PALETTE.boisFonce, PALETTE.bois, 0.6)];
  ctx.save();
  ctx.beginPath();
  forme.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.clip();
  if (s.verres?.length) {
    // Pièces de couleur symétriques autour d'un médaillon, chacune avec son losange : le vitrail du mur, en plus haut.
    const [n, m] = [Math.max(3, 2 * Math.round(l / 0.5) + 1), 3];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const [cx, cy, pl, ph] = [x + ((i + 0.5) / n - 0.5) * l, ((j + 0.5) / m - 0.5) * h, l / n, h / m];
      const k = Math.abs(i - (n - 1) / 2) + Math.abs(j - 1);
      remplir(ctx, rectangle(cx, cy, pl, ph), s.verres[k % s.verres.length]!);
      remplir(ctx, v([cx - pl * 0.36, cy], [cx, cy - ph * 0.36], [cx + pl * 0.36, cy], [cx, cy + ph * 0.36]), s.verres[(k + 2) % s.verres.length]!);
      filet(ctx, rectangle(cx, cy, pl, ph), plomb, 0.026, true);
    }
  } else if (s.garniture === 'losanges') {
    for (let k = -12; k <= 12; k++) for (const p of [-1, 1]) filet(ctx, v([x + k * 0.17 - p * h, -h], [x + k * 0.17 + p * h, h]), plomb, 0.02);
  } else if (s.garniture === 'toile') {
    voilePeint(ctx, forme, { graine, force: 0.4, taille: 0.8, sombre: PALETTE.toitChaume });
    latte(ctx, x, 0, h, 0.05, melanger(PALETTE.bois, PALETTE.boisClair, 0.5), { angle: Math.PI / 2, graine, ep: 0.018 });
  } else {
    const n = Math.max(2, Math.round(l / 0.27));
    for (let i = 1; i < n; i++) latte(ctx, x - l / 2 + (l * i) / n, 0, h, 0.045, bois, { angle: Math.PI / 2, graine: graine + i, ep: 0.014 });
    latte(ctx, x, 0, l, 0.045, bois, { graine, ep: 0.014 });
  }
  // Les reflets en biais des vitres du jeu ; la toile n'en a pas.
  if (s.garniture !== 'toile') for (const k of [-0.32, 0.12]) remplir(ctx, v([x + k * l, h / 2], [x + k * l + 0.16, -h / 2], [x + k * l + 0.24, -h / 2], [x + k * l + 0.08, h / 2]), alpha(PALETTE.jour, 0.4));
  ctx.restore();
}

/** La fenêtre de ce modèle, vue de face et couchée. */
function chassis(ctx: Ctx, q: AVenir, l: number, h: number): void {
  const g = q.graine;
  const s = (modele(q) as ModeleFenetre | undefined) ?? FENETRES['fenetre_croisillons']!;
  if (s.garniture === 'volet') {
    // Une baie sans vitre : on voit la terre au travers. Son volet de planches est jeté dessus, de biais.
    ombreContact(ctx, rectangle(0.025, 0.035, l, h), 0.1, 0.6);
    remplir(ctx, rectangle(0, 0, l, h), alpha('#4b3428', 0.75));
    for (const a of [0, Math.PI / 2]) latte(ctx, 0, 0, a ? h : l, 0.05, '#cd9550', { angle: a, graine: g, ep: 0.02 });
    dormant(ctx, 0, l, h, g);
    ctx.save();
    ctx.translate(l * 0.72, 0.03);
    ctx.rotate(0.16);
    const [w, bois] = [l * 0.62, eclaircir(PALETTE.bois, 0.12)];
    ombreContact(ctx, rectangle(0.02, 0.03, w, h * 0.96), 0.1, 0.6);
    for (let i = 0; i < 3; i++) latte(ctx, ((i - 1) * w) / 3, 0, h * 0.96, w / 3 - 0.004, varierDe(bois, hacher(g, i), 0.5, 0.1), { angle: Math.PI / 2, graine: g + i, ep: 0.02, usure: 0.5 });
    for (const u of [-0.27, 0.27]) latte(ctx, 0, u * h, w * 0.94, 0.08, eclaircir(PALETTE.bois, 0.38), { graine: g + u * 10, ep: 0.024, relief: 1 });
    contourEncre(ctx, rectangle(0, 0, w, h * 0.96), { ep: 0.042, graine: g });
    ctx.restore();
    return;
  }
  if (s.saillie) {
    // Trois châssis, celui du milieu plus large, et le coussin de la banquette roulé dessus.
    const [cote, milieu] = [l * 0.24, l * 0.46];
    for (const [x, w, k] of [[-(milieu + cote) / 2 - 0.05, cote, 1], [(milieu + cote) / 2 + 0.05, cote, 2], [0, milieu, 3]] as const) {
      panneau(ctx, s, x, w, h, g + k * 7);
      dormant(ctx, x, w, h, g + k);
    }
    if (s.coussin) {
      const c = rectangleArrondi(l * 0.12, h * 0.42, l * 0.5, 0.2, 0.08, 0.06);
      ombreContact(ctx, c, 0.07, 0.5);
      remplir(ctx, c, s.coussin);
      bomber(ctx, c, 0.45);
      contourEncre(ctx, c, { ep: 0.032, graine: g });
    }
    return;
  }
  panneau(ctx, s, 0, l, h, g);
  const riche = s.garniture === 'losanges' || s.garniture === 'vitrail';
  dormant(ctx, 0, l, h, g, riche ? eclaircir(PALETTE.pierreClaire, 0.1) : s.garniture === 'toile' ? melanger(PALETTE.bois, PALETTE.boisClair, 0.5) : DORMANT);
}

/** La porte ou la fenêtre du modèle choisi, couchée à sa place `c`. Sert aussi à montrer un modèle seul. */
function menuiserie(ctx: Ctx, q: AVenir, env: Env, c: Couche): void {
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  if (estPorte(q)) {
    const s = (modele(q) as ModelePorte | undefined) ?? ORIGINE;
    const n = vantaux(q);
    const l = q.o.largeur / n;
    cales(ctx, c.l, c.h, q.graine);
    const cote = hacher(q.graine, 5) < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.translate(i * 0.08, n === 2 ? (i ? 1 : -1) * (RETRAIT / 2) : 0);
      vantail(ctx, s, c.l, l - 0.02, n === 2 ? (i ? 1 : -1) : cote, q.graine + i * 13);
      ctx.restore();
    }
  } else chassis(ctx, q, c.l, c.h);
  const neige = etatDe(env)?.neige ?? 0;
  if (neige > 0.01) neigeSur(ctx, [rectangle(0, 0, c.l, c.h)], neige * 0.42, env.nuit, { graine: q.graine, taille: 0.5 });
}

// ───────────── L'ensemble ─────────────

/** Ce qui est posé par terre, devant les murs. `murs` : leur avancement, 0..1 ; la menuiserie arrive avec eux. */
export function reperesAuSol(ctx: Ctx, env: Env, places: ReadonlyMap<AVenir, Couche>, liste: readonly AVenir[], murs: number): void {
  if (murs > 0) for (const q of liste) {
    const c = places.get(q);
    if (c && aTerre(q)) chez(ctx, q, () => menuiserie(ctx, q, env, c));
  }
  for (const q of liste) if (plante(q) && dehors(q)) chez(ctx, q, () => piquets(ctx, q));
}
/** Les piquets sont debout : leur ombre tourne avec le soleil. */
export function ombreReperes(ctx: Ctx, env: Env, liste: readonly AVenir[]): void {
  for (const q of liste) if (plante(q) && dehors(q)) for (const s of [-1, 1]) {
    const r = estPorte(q) ? 0.075 : 0.05;
    ombreVolume(ctx, rectangle(s * demi(q), -recul(q), r * 2, r * 2).map((p) => enPlan(q, p)), estPorte(q) ? 1.3 : 0.7, env);
  }
}
