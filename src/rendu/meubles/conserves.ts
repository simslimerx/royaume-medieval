import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, ombreSuspendue } from '../volume';
import { boiseries, decorTraverse, metalBati } from './finir';
import { provision } from './objets';
import { type Ctx, type Plan, boule, combien, ferrure, filet, latte, moellon, objetMeuble, patine, plateau, rivet, rondin } from './outils';
import { fromage, poisson } from './reserves';
import { FER } from './tonnellerie';
import { bouteille, panier, tasDeFruits } from './vaisselle';

/** Conserver la nourriture : sécher, fumer, pendre, tenir au frais. `plein` règle ce que l'on voit ; huit pièces au plus, une par huitième. */

const CORDE = '#cbb07a';
const PIECES = 8;

/** Pose un dessin dans son repère. */
function dans(ctx: Ctx, x: number, y: number, angle: number, dessin: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  dessin();
  ctx.restore();
}

const HERBES = ['#7f9b4e', '#8d7fb0', '#a3a558', '#5f8a55', '#c0954a', '#7f9b4e', '#a97a9c', '#8ca35e'];
/** Botte pendue tête en bas : tiges liées à la perche (en haut), feuillage étalé vers +y. */
function botte(ctx: Ctx, x: number, y: number, L: number, angle: number, teinte: string, graine: number): void {
  dans(ctx, x, y, angle, () => {
    const W = L * 0.42;
    const tete = ovale(0, L * 0.66, W * 0.62, L * 0.36, graine, 0.1, 0, 26);
    ombreContact(ctx, tete, 0.035, 0.5);
    for (let i = -2; i <= 2; i++) {
      const t = [{ x: i * 0.007, y: -L * 0.1 }, { x: i * 0.004, y: L * 0.06 }, { x: i * W * 0.16, y: L * 0.45 }];
      filet(ctx, t, PALETTE.encre, 0.022);
      filet(ctx, t, eclaircir('#9a9a55', 0.1 + 0.1 * (i & 1)), 0.011);
    }
    remplir(ctx, tete, assombrir(teinte, 0.35));
    contourEncre(ctx, tete, { ep: 0.024, graine });
    // Feuilles séchées, en écailles, du bout vers le lien.
    for (let i = 0; i < 17; i++) {
      const v = 1 - i / 17;
      const u = (hacher(graine, i, 1) - 0.5) * 1.5 * Math.sqrt(Math.max(0.05, 1 - (2 * v - 1) ** 2));
      const f = ovale(u * W * 0.6, L * (0.36 + 0.6 * v), L * 0.052, L * 0.1, graine + i, 0.08, -u * 0.6, 10);
      remplir(ctx, f, varierDe(teinte, hacher(graine, i, 2), hacher(graine, i, 3), 0.28));
      filet(ctx, f, alpha(PALETTE.encreDouce, 0.55), 0.007, true);
    }
    for (const [c, ep] of [[PALETTE.encre, 0.034], [CORDE, 0.019]] as const) filet(ctx, [{ x: -0.022, y: L * 0.09 }, { x: 0.022, y: L * 0.11 }], c, ep);
  });
}

export function sechoirHerbes(p: Plan): ObjetScene[] {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? '#a57a4b', 1, 0.12);
  const n = combien(p, PIECES);
  const teinte = (i: number): string => HERBES[(i + graine) % HERBES.length]!;
  const contour = rectangleArrondi(0, 0, l - 0.04, h - 0.04, 0.04);
  if (modele === 1) return [
    // Claie d'osier à plat sur quatre pieds : les bottes y sèchent couchées.
    objetMeuble(p, contour, (ctx) => {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) boule(ctx, sx * (l / 2 - 0.045), sy * (h / 2 - 0.045), 0.045, assombrir(bois, 0.1), graine);
      const fond = rectangle(0, 0, l - 0.12, h - 0.12);
      remplir(ctx, fond, '#5d4431');
      const osier = p.nuance('#cda463', 3, 0.08);
      for (let i = 0; i < 9; i++) {
        const y = ((i + 0.5) / 9 - 0.5) * (h - 0.14);
        filet(ctx, [{ x: -l / 2 + 0.06, y }, { x: l / 2 - 0.06, y: y + 0.006 }], PALETTE.encre, 0.034);
        filet(ctx, [{ x: -l / 2 + 0.06, y }, { x: l / 2 - 0.06, y: y + 0.006 }], i % 2 ? osier : eclaircir(osier, 0.2), 0.021);
      }
      for (let k = -3; k <= 3; k++) for (let i = 0; i < 9; i++) if ((i + k) & 1) {
        const [x, y] = [k * (l - 0.2) * 0.155, ((i + 0.5) / 9 - 0.5) * (h - 0.14)];
        filet(ctx, [{ x, y: y - 0.022 }, { x, y: y + 0.022 }], PALETTE.encre, 0.036);
        filet(ctx, [{ x, y: y - 0.022 }, { x, y: y + 0.022 }], assombrir(osier, 0.12), 0.022);
      }
      for (const s of [-1, 1]) rondin(ctx, 0, s * (h / 2 - 0.045), l, 0.06, bois, { graine: graine + s });
      for (const s of [-1, 1]) rondin(ctx, s * (l / 2 - 0.045), 0, h, 0.06, bois, { graine: graine + 4 + s, angle: Math.PI / 2 });
      for (let i = 0; i < n; i++) {
        const [c, r] = [i % 4, Math.floor(i / 4)];
        botte(ctx, (c - 1.5) * l * 0.215 + (r ? 0.05 : -0.03), r ? 0.0 : -h * 0.42, h * 0.46, (hacher(graine, i, 21) - 0.5) * 0.5, teinte(i), graine + i * 3);
      }
    }),
  ];
  return [
    // Deux chevalets, deux perches : les bottes pendent, étalées vers le devant.
    objetMeuble(p, contour, (ctx) => {
      for (const s of [-1, 1]) for (const d of [-1, 1]) rondin(ctx, s * (l / 2 - 0.06) , d * h * 0.02, h - 0.02, 0.055, assombrir(bois, 0.12), { graine: graine + s * 3 + d, angle: Math.PI / 2 + d * 0.13 });
      const perche = (y: number, g: number): void => {
        ombreContact(ctx, rectangle(0, y, l, 0.05), 0.05, 0.4);
        rondin(ctx, 0, y, l, 0.052, bois, { graine: graine + g });
        for (const s of [-1, 1]) for (const k of [-0.012, 0.012]) {
          filet(ctx, [{ x: s * (l / 2 - 0.06) - 0.03, y: y + k * 2.4 }, { x: s * (l / 2 - 0.06) + 0.03, y: y - k * 2.4 }], PALETTE.encre, 0.03);
          filet(ctx, [{ x: s * (l / 2 - 0.06) - 0.03, y: y + k * 2.4 }, { x: s * (l / 2 - 0.06) + 0.03, y: y - k * 2.4 }], CORDE, 0.015);
        }
      };
      const rang = (r: number, y: number): void => {
        for (let i = r * 4; i < Math.min(n, r * 4 + 4); i++) botte(ctx, ((i % 4) - 1.5) * l * 0.21 + (r ? 0.05 : -0.05), y, h * 0.5, (hacher(graine, i, 21) - 0.5) * 0.3, teinte(i), graine + i * 3);
      };
      perche(-h * 0.36, 11);
      rang(0, -h * 0.36);
      perche(h * 0.02, 12);
      rang(1, h * 0.02);
    }),
  ];
}

export type Pendu = 'jambon' | 'poisson' | 'saucisses' | 'lard';
/** Pièce pendue, vue couchée vers +y, accrochée en (x, y). `fume` : brune et dorée. */
export function pendre(ctx: Ctx, x: number, y: number, L: number, genre: Pendu, graine: number, angle = 0): void {
  dans(ctx, x, y, angle, () => {
    if (genre === 'jambon') dans(ctx, 0, L * 0.6, -Math.PI / 2, () => provision(ctx, 0, 0, L * 0.86, 'jambon', graine));
    else if (genre === 'poisson') dans(ctx, 0, L * 0.5, -Math.PI / 2, () => poisson(ctx, 0, 0, L, 0, hacher(graine, 5) < 0.5 ? '#c08a45' : '#a9763f', graine));
    else if (genre === 'saucisses') {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const f = ovale(s * L * 0.1 + (i & 1 ? 0.004 : 0), L * (0.22 + i * 0.27), L * 0.075, L * 0.135, graine + i, 0.04, 0, 16);
        ombreContact(ctx, f, 0.02, 0.45);
        remplir(ctx, f, s < 0 ? '#a24a34' : '#b45a3a');
        bomber(ctx, f, 0.6);
        contourEncre(ctx, f, { ep: 0.016, graine: graine + i });
      }
      filet(ctx, [{ x: -L * 0.1, y: L * 0.1 }, { x: 0, y: 0 }, { x: L * 0.1, y: L * 0.1 }], PALETTE.encre, 0.018);
    } else {
      const f = rectangleArrondi(0, L * 0.52, L * 0.36, L * 0.78, 0.025);
      ombreContact(ctx, f, 0.03, 0.5);
      remplir(ctx, f, '#e6bfa0');
      for (const u of [-0.09, 0.04, 0.13]) filet(ctx, courbe([{ x: u * L, y: L * 0.18 }, { x: u * L + 0.008, y: L * 0.5 }, { x: u * L, y: L * 0.86 }], 4), '#a8492f', L * 0.055);
      biseau(ctx, f, 0.015, 0.7);
      contourEncre(ctx, f, { ep: 0.02, graine });
    }
  });
}

/** Crochet de fer en S, sur la barre. */
function crochet(ctx: Ctx, x: number, y: number, fer: string): void {
  const s = courbe([{ x: x - 0.018, y: y - 0.02 }, { x: x + 0.012, y: y - 0.03 }, { x: x + 0.012, y: y + 0.02 }, { x: x - 0.004, y: y + 0.052 }, { x: x - 0.026, y: y + 0.036 }], 5);
  filet(ctx, s, PALETTE.encre, 0.026);
  filet(ctx, s, eclaircir(fer, 0.25), 0.012);
}

const PENDUS: readonly Pendu[] = ['jambon', 'poisson', 'saucisses', 'jambon', 'poisson', 'lard', 'poisson', 'jambon'];

export function crochetsCheminee(p: Plan): ObjetScene[] {
  const { l, h, modele, graine } = p;
  const { bois } = boiseries(p, [1, 2], [0.1, 0.08]);
  const n = combien(p, PIECES);
  const yb = -h / 2 + 0.09;
  const pas = (l - 0.12) / PIECES;
  return [{
    // Suspendu : par-dessus l'âtre, sans gêner le passage.
    couche: 'exterieurHaut',
    dessiner(ctx, env) {
      const fer = p.bati === p.finition ? p.nuance(FER, 2, 0.06) : metalBati(p, env, 2);
      const barre = rectangle(0, yb, l, modele ? 0.03 : 0.075);
      ombreContact(ctx, barre, 0.05, 0.45);
      // Potences scellées au mur.
      for (const s of [-1, 1]) ferrure(ctx, s * (l / 2 - 0.1), yb - 0.03, 0.12, 0.05, { angle: Math.PI / 2, couleur: fer, graine: graine + s });
      if (modele) {
        filet(ctx, [{ x: -l / 2 + 0.02, y: yb }, { x: l / 2 - 0.02, y: yb }], PALETTE.encre, 0.056);
        filet(ctx, [{ x: -l / 2 + 0.02, y: yb }, { x: l / 2 - 0.02, y: yb }], fer, 0.034);
        filet(ctx, [{ x: -l / 2 + 0.03, y: yb - 0.007 }, { x: l / 2 - 0.03, y: yb - 0.007 }], eclaircir(fer, 0.5), 0.008);
        for (const s of [-1, 1]) boule(ctx, s * (l / 2 - 0.02), yb, 0.034, fer, graine);
      } else {
        latte(ctx, 0, yb, l, 0.085, bois, { graine, usure: 0.5, ep: 0.026, relief: 1 });
        if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, yb, l - 0.3, 0.06, fer);
        for (const s of [-1, 1]) for (const d of [0.07, 0.13]) rivet(ctx, s * (l / 2 - d), yb, 0.011, fer);
      }
      const x = (i: number): number => (i - (PIECES - 1) / 2) * pas;
      for (let i = 0; i < PIECES; i++) crochet(ctx, x(i), yb + 0.02, fer);
      // Les pièces paires pendent un peu plus bas : elles se recouvrent sans se cacher.
      for (const pair of [0, 1]) for (let i = pair; i < n; i += 2) pendre(ctx, x(i), yb + 0.045 + (pair ? 0.02 : 0), (h - 0.17) * (pair ? 0.92 : 1), PENDUS[(i + graine) % PIECES]!, graine + i * 3, (hacher(graine, i, 31) - 0.5) * 0.12);
    },
    dessinerOmbre(ctx, env) {
      ombreSuspendue(ctx, rectangle(0, yb, l, 0.08), 0.5, env);
      if (n) ombreSuspendue(ctx, rectangle(-l / 2 + 0.06 + (n * pas) / 2, yb + h * 0.42, n * pas, h * 0.6), 0.4, env);
    },
  }];
}

/** Trappe de cave ouverte : on descend d'un côté, les provisions attendent sous la voûte de l'autre. */
export function caveVoutee(p: Plan): ObjetScene[] {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.08, 0.07]);
  const pierre = modele ? '#b56a4c' : '#c9b48c';
  const s = modele ? -1 : 1;
  const n = combien(p, PIECES);
  const e = 0.13;
  // Le battant relevé contre le mur, puis l'ouverture bordée de pierre.
  const battant = 0.15;
  const y0 = -h / 2 + battant;
  const [cy, H] = [(y0 + h / 2) / 2, h / 2 - y0];
  const contour = rectangle(0, 0, l, h);
  const vide = rectangle(0, cy, l - 2 * e, H - 2 * e);
  const xg = (-s * (l - 2 * e)) / 2;
  const L1 = (l - 2 * e) * 0.42;
  const xs = xg + s * L1;
  const L2 = l - 2 * e - L1;
  const cx = xs + (s * L2) / 2;
  const scene = objetMeuble(p, contour, (ctx, env) => {
    const fer = metalBati(p, env, 3);
    remplir(ctx, contour, assombrir(pierre, 0.6));
    remplir(ctx, vide, '#2b2028');
    ctx.save();
    tracer(ctx, vide);
    ctx.clip();
    // Sol de la cave : dalles fraîches, éclairées par la trappe.
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) moellon(ctx, rectangle(xs + s * ((i + 0.5) * L2) / 4, cy + ((k + 0.5) / 3 - 0.5) * (H - 2 * e), L2 / 4 - 0.01, (H - 2 * e) / 3 - 0.01), '#77696a', graine + i * 3 + k, { ep: 0.012 });
    // Deux tablettes de bois, et ce que l'on garde au frais.
    for (const v of [-1, 1]) latte(ctx, cx, cy + v * (H / 2 - e - 0.15), L2 - 0.04, 0.3, eclaircir(bois, 0.08), { graine: graine + v, usure: 0.3, ep: 0.018 });
    const pieces: readonly ((x: number, y: number, g: number) => void)[] = [
      (x, y, g) => fromage(ctx, x, y, 0.095, '#e6bf5a', g),
      (x, y, g) => panier(ctx, x, y, 0.115, 0.1, '#c79a55', g, () => { for (const d of [-0.05, 0, 0.05]) boule(ctx, x + d, y + (d ? 0.01 : -0.02), 0.036, d ? '#d9702c' : '#8db04e', g); }),
      (x, y, g) => { for (const d of [-0.055, 0.055]) bouteille(ctx, x + d, y + d * 0.6, 0.048, d < 0 ? '#3e6a47' : '#6d2434', g); },
      (x, y, g) => tonneletDebout(ctx, x, y, 0.105, '#a56b3a', g),
      (x, y, g) => panier(ctx, x, y, 0.115, 0.1, '#b5834a', g, () => tasDeFruits(ctx, x, y, 0.078, ['#c23b2c', '#c8542f', '#9aa53c'], g)),
      (x, y, g) => fromage(ctx, x, y, 0.09, '#d9893c', g),
      (x, y, g) => tonneletDebout(ctx, x, y, 0.1, '#8f5a34', g),
      (x, y, g) => { for (const d of [-0.055, 0.055]) bouteille(ctx, x + d, y - d * 0.6, 0.048, d < 0 ? '#6d2434' : '#5c4a1f', g); },
    ];
    for (let i = 0; i < n; i++) {
      const [x, y] = [xs + s * (0.05 + (L2 - 0.1) * (((i % 4) + 0.5) / 4)), cy + (i < 4 ? -1 : 1) * (H / 2 - e - 0.145)];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.22, 1.22);
      pieces[i]!(0, 0, graine + i);
      ctx.restore();
    }
    // La voûte : des arcs de pierre qui passent au-dessus, en laissant voir dessous.
    for (const u of [0.02, 1.0]) {
      const x = xs + s * L2 * u;
      const k = 7;
      for (let i = 0; i < k; i++) moellon(ctx, rectangle(x, cy + ((i + 0.5) / k - 0.5) * (H - 2 * e), 0.075, (H - 2 * e) / k - 0.008), assombrir(pierre, 0.18 + 0.12 * Math.abs(i - 3) / 3), graine + 60 + i, { ep: 0.016 });
    }
    // L'escalier descend vers la cave : chaque marche est plus basse, donc plus sombre et plus étroite.
    const m = 5;
    for (let i = 0; i < m; i++) {
      const w = L1 / m;
      const marche = rectangle(xg + s * w * (i + 0.5), cy, w + 0.004, (H - 2 * e) * (1 - i * 0.035));
      moellon(ctx, marche, assombrir(eclaircir(pierre, 0.12), i * 0.16), graine + 30 + i, { ep: 0.018 });
      const bord = xg + s * w * i + s * 0.012;
      filet(ctx, [{ x: bord, y: cy - (H / 2 - e) }, { x: bord, y: cy + (H / 2 - e) }], alpha(PALETTE.fondOmbre, i ? 0.55 : 0), 0.035);
    }
    const g = ctx.createLinearGradient(xg, 0, -xg, 0);
    g.addColorStop(0, alpha('#241a2a', 0));
    g.addColorStop(0.42, alpha('#241a2a', 0.16));
    g.addColorStop(1, alpha('#241a2a', 0.2));
    remplir(ctx, vide, g);
    ctx.restore();
    ombreInterne(ctx, vide, 0.13, 0.65);
    // Margelle.
    const bande = (a: Vec, b: Vec, k: number, g0: number): void => {
      for (let i = 0; i < k; i++) {
        const [t0, t1] = [i / k, (i + 1) / k];
        const horizontal = a.y === b.y;
        const [x, y] = [a.x + (b.x - a.x) * (t0 + t1) / 2, a.y + (b.y - a.y) * (t0 + t1) / 2];
        const L = Math.hypot(b.x - a.x, b.y - a.y) / k - 0.008;
        moellon(ctx, horizontal ? rectangle(x, y, L, e - 0.004) : rectangle(x, y, e - 0.004, L), pierre, g0 + i, { ep: 0.022 });
      }
    };
    bande({ x: -l / 2, y: y0 + e / 2 }, { x: l / 2, y: y0 + e / 2 }, modele ? 9 : 6, graine + 100);
    bande({ x: -l / 2, y: h / 2 - e / 2 }, { x: l / 2, y: h / 2 - e / 2 }, modele ? 9 : 6, graine + 120);
    for (const q of [-1, 1]) bande({ x: q * (l / 2 - e / 2), y: y0 + e }, { x: q * (l / 2 - e / 2), y: h / 2 - e }, modele ? 5 : 3, graine + 140 + q * 9);
    contourEncre(ctx, vide, { ep: 0.028, graine });
    // Le battant, presque de chant, ses pentures et son anneau.
    const yb = -h / 2 + battant / 2;
    ombreContact(ctx, rectangle(0, yb, l - 0.16, battant), 0.05, 0.5);
    plateau(ctx, 0, yb, l - 0.16, battant - 0.01, 3, bois, { graine: graine + 7, usure: 0.3 });
    for (const u of [-0.32, 0.32]) ferrure(ctx, u * l, yb + 0.01, battant + 0.05, 0.05, { angle: Math.PI / 2, couleur: fer, graine });
    if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, yb, l * 0.5, 0.07, fer);
    contourEncre(ctx, rectangle(0, yb, l - 0.16, battant - 0.01), { ep: 0.03, graine });
    // Rampe, du côté de l'escalier.
    latte(ctx, xg + s * L1 * 0.45, h / 2 - e - 0.03, L1 * 0.95, 0.045, moulure, { graine: graine + 9, usure: 0.2, ep: 0.02 });
    patine(ctx, contour, p, 0.06);
    contourEncre(ctx, contour, { ep: 0.032, graine });
  });
  // Tout est sous le sol, sauf le battant.
  scene.dessinerOmbre = (ctx, env) => ombreSuspendue(ctx, rectangle(0, -h / 2 + battant / 2, l - 0.16, battant), 0.12, env);
  return [scene];
}

/** Tonnelet debout, vu par le fond. */
function tonneletDebout(ctx: Ctx, x: number, y: number, r: number, bois: string, graine: number): void {
  const f = ovale(x, y, r, r, graine, 0.01, 0, 26);
  ombreContact(ctx, f, 0.04, 0.55);
  remplir(ctx, f, bois);
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  for (const u of [-0.5, -0.1, 0.35]) filet(ctx, [{ x: x + u * r, y: y - r }, { x: x + u * r, y: y + r }], alpha(PALETTE.encre, 0.55), 0.01);
  ctx.restore();
  filet(ctx, ovale(x, y, r * 0.86, r * 0.86, graine, 0.01, 0, 26), PALETTE.encre, 0.03, true);
  filet(ctx, ovale(x, y, r * 0.86, r * 0.86, graine, 0.01, 0, 26), '#8a8790', 0.016, true);
  bomber(ctx, f, 0.35);
  contourEncre(ctx, f, { ep: 0.022, graine });
  boule(ctx, x + r * 0.2, y + r * 0.3, 0.018, '#e0b981', graine);
}
