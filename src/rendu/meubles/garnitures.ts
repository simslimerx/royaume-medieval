import { METAUX, PIERRES } from '../../donnees/finitions';
import type { IdMeuble } from '../../donnees/meubles';
import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact } from '../volume';
import { candelabre, cire, porteBougie } from './luminaires';
import { flacon, plateauDe, porcelaine } from './objets';
import { bouquet, dorure, etoile, frange, galonner, gemme, gland, lys, metal, perles, rinceau, velours } from './ornements';
import { type Ctx, type Plan, boule, etoffe, filet, fleuron, leLong, onduler, rondin } from './outils';
import { bougie, cuillere, pot } from './vaisselle';

/**
 * Garnitures : ce qu'on AJOUTE aux meubles de pierre et de métal quand on les améliore (`amelioration: 'garniture'`).
 * Le meuble de base est dessiné tel quel ; la garniture se pose dessous (tapis, napperon) et dessus. Quatre crans, chacun
 * gardant les accessoires du précédent dans un métal plus riche. Tout reste dans l'encombrement de la fiche.
 */

interface Garniture {
  dessous?(ctx: Ctx, g: Contexte): void;
  dessus(ctx: Ctx, g: Contexte): void;
}

interface Contexte {
  p: Plan;
  env: Env;
  /** 1 à 4 : finition offerte sculptée, marquetée, dorée ou sertie. */
  cran: number;
  metal: string;
  /** Étoffe principale de la garniture, puis sa teinte d'accompagnement. */
  etoffe: string;
  clair: string;
}

const PIERRERIES = [PIERRES.emeraude, PIERRES.lapis, PIERRES.diamant, PIERRES.rubis] as const;
const tour = (n: number, i: number, r: number, d = 0): Vec => ({ x: Math.cos((i / n) * Math.PI * 2 + d) * r, y: Math.sin((i / n) * Math.PI * 2 + d) * r });
const disque = (r: number, n = 44): Vec[] => ovale(0, 0, r, r, 1, 0.003, 0, n);

// ---------------------------------------------------------------- Pièces communes

/** Tapis à galon et franges, posé sous le meuble : il se voit dans les coins. */
function tapis(ctx: Ctx, g: Contexte, x: number, y: number, l: number, h: number): void {
  const forme = onduler(rectangle(x, y, l - 0.06, h), 0.006, g.p.graine);
  for (const s of [-1, 1]) frange(ctx, { x: x + s * (l / 2 - 0.035), y: y - h / 2 + 0.01 }, { x: x + s * (l / 2 - 0.035), y: y + h / 2 - 0.01 }, 0.03, g.clair, s);
  etoffe(ctx, forme, { graine: g.p.graine, teinte: g.etoffe, plis: 0.2, usure: 0, epaisseur: 0.02 }, () => {
    galonner(ctx, x, y, l - 0.1, h - 0.04, 0.05, assombrir(g.etoffe, 0.35), g.cran >= 3 ? g.metal : g.clair);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) fleuron(ctx, x + sx * (l / 2 - 0.14), y + sy * (h / 2 - 0.12), 0.06, 8, g.clair, g.cran >= 3 ? g.metal : '#b8433a');
  });
}

/** Torchon ou étole pendu à une barre : rayures, puis galon de métal. */
function linge(ctx: Ctx, g: Contexte, x: number, y: number, l: number, h: number, teinte: string): void {
  const forme = onduler(rectangle(x, y + h / 2, l, h), 0.005, g.p.graine + x * 9);
  etoffe(ctx, forme, { graine: g.p.graine, teinte, plis: 0.7, usure: 0, epaisseur: 0.018, ep: 0.018 }, () => {
    for (const v of [0.72, 0.82]) filet(ctx, [{ x: x - l, y: y + h * v }, { x: x + l, y: y + h * v }], g.cran >= 3 ? g.metal : '#b8433a', 0.016);
  });
}

/** Barre à crochets et ses ustensiles, dans l'intervalle [x0, x1]. */
function ratelier(ctx: Ctx, g: Contexte, x0: number, x1: number, y: number, avecLinge: boolean): void {
  if (x1 - x0 < 0.16) return;
  dorure(ctx, [{ x: x0, y }, { x: x1, y }], g.metal, 0.022);
  for (const x of [x0, x1]) boule(ctx, x, y, 0.022, g.metal, g.p.graine);
  const n = Math.max(2, Math.floor((x1 - x0) / 0.115));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * (x1 - x0);
    if (avecLinge && i === (g.p.modele ? n - 1 : 0)) linge(ctx, g, x, y, 0.12, 0.21, g.clair);
    else if (i % 2) cuillere(ctx, x, y + 0.1, 0.15, -Math.PI / 2, g.metal);
    else {
      // Écumoire : manche et disque percé.
      dorure(ctx, [{ x, y }, { x, y: y + 0.09 }], g.metal, 0.012);
      const d = ovale(x, y + 0.12, 0.034, 0.034, 1, 0, 0, 18);
      metal(ctx, d, g.metal, g.p.graine, { ep: 0.014 });
      for (let k = 0; k < 5; k++) remplir(ctx, ovale(x + Math.cos(k * 1.257) * 0.016, y + 0.12 + Math.sin(k * 1.257) * 0.016, 0.005, 0.005, 1, 0, 0, 6), PALETTE.encre);
    }
  }
}

/** Panier de fer plein de bûches fendues. */
function bucher(ctx: Ctx, g: Contexte, x: number, y: number, l: number, h: number): void {
  const forme = rectangleArrondi(x, y, l, h, 0.03);
  ombreContact(ctx, forme, 0.04, 0.5);
  remplir(ctx, forme, '#3a2a2a');
  for (let i = 0; i < 3; i++) rondin(ctx, x, y + (i - 1) * h * 0.29, l * 0.86, h * 0.3, ['#c39560', '#a8774a', '#cfa570'][i]!, { graine: g.p.graine + i });
  dorure(ctx, forme, g.metal, 0.02, true);
  for (const s of [-1, 1]) dorure(ctx, [{ x: x + s * l * 0.24, y: y - h / 2 }, { x: x + s * l * 0.24, y: y + h / 2 }], g.metal, 0.014);
}

/** Garde-feu : galerie basse à balustres devant le foyer. */
function gardeFeu(ctx: Ctx, g: Contexte, x0: number, x1: number, y: number): void {
  const L = x1 - x0;
  const n = Math.round(L / 0.075);
  for (const d of [-0.028, 0.028]) dorure(ctx, [{ x: x0, y: y + d }, { x: x1, y: y + d }], g.metal, 0.02);
  perles(ctx, [{ x: x0 + 0.03, y }, { x: x1 - 0.03, y }], L / n, 0.014, eclaircir(g.metal, 0.15));
  for (const x of [x0, (x0 + x1) / 2, x1]) boule(ctx, x, y, 0.042, g.metal, g.p.graine);
  if (g.cran >= 4) for (const [i, u] of [0, 0.25, 0.5, 0.75, 1].entries()) gemme(ctx, x0 + u * L, y, u === 0.5 ? 0.034 : 0.026, PIERRERIES[i % 4]!, g.metal);
}

/** Lambrequin de velours pendu le long d'une tablette : festons, frange, armes brodées. */
function lambrequin(ctx: Ctx, g: Contexte, l: number, y: number, t: number): void {
  const n = Math.max(3, Math.round(l / 0.32));
  const bord = Array.from({ length: n * 8 + 1 }, (_, i) => ({ x: (0.5 - i / (n * 8)) * l, y: y + t * (0.55 + 0.45 * Math.abs(Math.sin((i / 8) * Math.PI))) }));
  const forme = [{ x: -l / 2, y }, { x: l / 2, y }, ...bord];
  ombreContact(ctx, forme, 0.05, 0.55);
  velours(ctx, forme, g.etoffe, g.p.graine, 0.5);
  contourEncre(ctx, forme, { ep: 0.02, graine: g.p.graine });
  dorure(ctx, bord.map((q) => ({ x: q.x, y: q.y - 0.014 })), g.cran >= 2 ? g.metal : g.clair, 0.014);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * l;
    if (g.cran >= 3) lys(ctx, x, y + t * 0.42, t * 0.28, g.metal, false);
    else fleuron(ctx, x, y + t * 0.42, t * 0.26, 6, g.clair, '#d9a441');
    if (i) gland(ctx, (i / n - 0.5) * l, y + t * 0.5, 0.04, Math.PI / 2, g.metal);
  }
}

// ---------------------------------------------------------------- Par famille

const fourneaux: Garniture = {
  dessus(ctx, g) {
    const { l, h, fiche, modele, graine } = g.p;
    const front = h / 2 - 0.19;
    const milieu = fiche.id === 'fourneau_brique';
    // Emplacements libres entre les bouches du foyer.
    const [m, b] = milieu ? [0, 0.35] : [l * 0.235, 0.31];
    const bas = h / 2 - 0.095;
    const bouts: [number, number][] = milieu ? [[-l / 2 + 0.08, -b], [b, l / 2 - 0.08]] : [[-l / 2 + 0.07, -m - b], [-m + b, m - b], [m + b, l / 2 - 0.07]];
    // Le panier à bûches prend une place ; les ustensiles pendent dans les autres.
    bouts.forEach(([x0, x1], i) => {
      if (i !== 1) ratelier(ctx, g, x0, x1, front - 0.1, i === 0);
    });
    const [bx0, bx1] = bouts[bouts.length - 1]!;
    const cote = milieu ? 1 : 0;
    const place = cote ? { x: (bx0 + bx1) / 2, l: Math.min(0.36, bx1 - bx0) } : { x: 0, l: Math.min(0.36, 2 * (m - b)) };
    bucher(ctx, g, place.x, bas - 0.01, place.l, 0.19);
    if (g.cran >= 2) {
      // Épices : pots alignés de l'autre côté du foyer.
      const teintes = ['#c98f3a', '#9c3428', '#6d8a3c', '#d9b04a', '#7a4a34'];
      const cases = milieu ? [-place.x - 0.12, -place.x, -place.x + 0.12] : [-l / 2 + 0.1, -m - b - 0.02, m + b + 0.02, l / 2 - 0.1];
      cases.forEach((x, i) => pot(ctx, x, bas + 0.02, 0.055, i % 2 ? '#d2b98c' : '#b5683f', graine + i, teintes[(i + modele) % 5]));
    }
    if (g.cran >= 3) {
      // Écu et deux flambeaux au fond, tringle dorée au ras du sol.
      dorure(ctx, [{ x: -l / 2 + 0.03, y: h / 2 - 0.018 }, { x: l / 2 - 0.03, y: h / 2 - 0.018 }], g.metal, 0.024);
      for (const s of [-1, 1]) candelabre(ctx, { ...g.env, eteint: true }, s * (l / 2 - 0.12), -h / 2 + 0.12, 0.11, 3, g.metal, graine + s);
    }
    if (g.cran >= 4) for (let i = 0; i < 9; i++) gemme(ctx, (i / 8 - 0.5) * (l - 0.1), h / 2 - 0.02, 0.022, PIERRERIES[i % 4]!, g.metal);
  },
};

const cheminees: Garniture = {
  dessus(ctx, g) {
    const { l, h, fiche, graine } = g.p;
    const manteau = fiche.id === 'grande_cheminee' ? 0.33 : 0.27;
    const ouverture = l - 0.62;
    lambrequin(ctx, g, l - 0.06, -h / 2 + manteau - 0.02, 0.13);
    // Tisonnier, pincettes et balai couchés sur le seuil.
    const y = h / 2 - 0.062;
    for (const [i, u] of [-0.42, 0.42].entries()) {
      const x = u * ouverture;
      for (const d of [-0.022, 0.022]) dorure(ctx, [{ x: x - 0.17, y: y + d }, { x: x + 0.17, y: y - d * 0.4 }], i ? g.metal : METAUX.ferForge, 0.014);
      boule(ctx, x + (i ? 0.17 : -0.17), y, 0.022, g.metal, graine);
    }
    if (g.cran >= 2) bucher(ctx, g, 0, h / 2 - 0.066, 0.42, 0.115);
    if (g.cran >= 3) gardeFeu(ctx, g, -ouverture / 2 + 0.02, ouverture / 2 - 0.02, h / 2 - 0.17);
    if (g.cran >= 4) {
      for (const s of [-1, 1]) {
        plateauDe(ctx, s * l * 0.345, -h / 2 + 0.14, 0.085, 0.085, g.metal, graine + s, () => gemme(ctx, s * l * 0.345, -h / 2 + 0.14, 0.036, PIERRERIES[s > 0 ? 1 : 0]!, g.metal));
        for (const v of [-0.03, 0.27]) gemme(ctx, s * (l / 2 - 0.045), v * h, 0.026, PIERRERIES[v > 0 ? 3 : 2]!, g.metal);
      }
    }
  },
};

const baignoires: Garniture = {
  dessous(ctx, g) {
    tapis(ctx, g, 0, 0, g.p.l, g.p.h - 0.01);
  },
  dessus(ctx, g) {
    const { l, h, fiche, modele, graine } = g.p;
    const etain = fiche.id === 'baignoire_etain';
    const x0 = etain ? -0.165 : 0;
    const [rx, ry] = [(l - (etain ? 0.33 : 0)) / 2 - 0.045, h / 2 - 0.045];
    if (g.cran >= 2) {
      // Voile brodé jeté sur le bord, et rang de bougies sur l'autre rive.
      const x = x0 + (etain ? 0.02 : -rx * 0.22) * (modele ? -1 : 1);
      const voile = onduler(rectangle(x, ry - 0.09, 0.34, 0.24), 0.01, graine);
      etoffe(ctx, voile, { graine, teinte: g.clair, plis: 0.9, usure: 0, epaisseur: 0.025 }, () => {
        filet(ctx, [{ x: x - 0.3, y: ry - 0.015 }, { x: x + 0.3, y: ry - 0.015 }], g.metal, 0.022);
        for (const d of [-0.1, 0, 0.1]) fleuron(ctx, x + d, ry - 0.07, 0.034, 6, g.etoffe, g.metal);
      });
      for (const u of [-0.55, -0.35, 0.55]) bougie(ctx, x0 + u * rx, -ry + 0.06, graine + u * 10);
    }
    if (g.cran >= 3) {
      // Plateau à parfums en travers de la cuve.
      const x = x0 + rx * (etain ? 0.5 : -0.05);
      const planche = rectangleArrondi(x, 0, 0.17, ry * 1.96, 0.05);
      ombreContact(ctx, planche, 0.05, 0.5);
      metal(ctx, planche, g.metal, graine, { ep: 0.024 });
      for (const [i, c] of ['#7f5fc0', '#c25a86', '#3f9f8a'].entries()) flacon(ctx, x, (i - 1) * 0.12, 0.045, c, eclaircir(g.metal, 0.2), graine + i);
      for (const s of [-1, 1]) bougie(ctx, x, s * ry * 0.72, graine + s);
    }
    if (g.cran >= 4) for (let i = 0; i < 12; i++) {
      const q = tour(12, i + 0.5, 1);
      gemme(ctx, x0 + q.x * (rx - 0.02) * 1.03, q.y * (ry - 0.02) * 1.03, 0.026, PIERRERIES[i % 4]!, g.metal);
    }
  },
};

const bassins: Garniture = {
  dessus(ctx, g) {
    const { l, h, fiche, modele, graine } = g.p;
    const royal = fiche.id === 'bassin_marbre';
    const marge = royal ? 0.29 : 0.23;
    const c = Math.min(l, h) * 0.24;
    const [il, ih] = [l - 2 * marge, h - 2 * marge];
    // Potiches dans les quatre coins laissés libres par l'octogone.
    const r = c * 0.29;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const [x, y] = [sx * (l / 2 - r - 0.005), sy * (h / 2 - r - 0.005)];
      if (g.cran >= 2) bouquet(ctx, x, y, r, sx * sy > 0 ? ['#fbf4e4', '#d8546a', '#f1c14e'] : ['#efa0a8', '#fbf4e4', '#8f5fae'], g.metal, graine + sx + sy * 3);
      else porcelaine(ctx, x, y, r * 0.92, '#f3eee2', modele ? '#2c5aa8' : '#b0322d', graine + sx, g.metal);
    }
    // Nénuphars porteurs de bougies.
    const lotus: readonly (readonly [number, number])[] = [[-0.33, 0.13], [0.33, -0.14], [-0.05, 0.27], [0.2, 0.2], [0, -0.27]];
    for (const [i, [u, v]] of lotus.slice(0, 2 + g.cran).entries()) {
      const [x, y] = [u * il, v * ih];
      remplir(ctx, ovale(x, y + 0.01, 0.105, 0.09, graine + i, 0.05, 0, 24), '#4c8a4a');
      filet(ctx, ovale(x, y + 0.01, 0.105, 0.09, graine + i, 0.05, 0, 24), PALETTE.encre, 0.013, true);
      fleuron(ctx, x, y, 0.085, 9, PALETTE.encre, PALETTE.encre, 0.2);
      fleuron(ctx, x, y, 0.076, 9, i & 1 ? '#fbf0ea' : '#ef9fb0', '#f6d27a', 0.2);
      if (g.cran >= 2) cire(ctx, g.env, x, y, 0.024, graine + i);
    }
    if (g.cran >= 3) {
      // Tapis d'accès brodé sur la margelle de devant.
      // Entre ce qui est déjà posé : au milieu, ou à droite de la coupe du bain de pierre.
      const y = h / 2 - marge / 2;
      const [x, L] = royal ? [0, il * 0.42] : [0.12, 0.34];
      const t = onduler(rectangle(x, y, L, marge * 0.84), 0.005, graine);
      etoffe(ctx, t, { graine, teinte: g.etoffe, plis: 0.3, usure: 0, epaisseur: 0.02 }, () => {
        galonner(ctx, x, y, L - 0.03, marge * 0.84 - 0.03, 0.03, assombrir(g.etoffe, 0.35), g.metal);
        for (const s of [-1, 1]) rinceau(ctx, x + s * 0.05, y, x + s * L * 0.4, y, 0.03, 3, g.metal);
        etoile(ctx, x, y, 0.04, 8, 0.5, g.metal, assombrir(g.metal, 0.4));
      });
    }
    if (g.cran >= 4) {
      // Bord d'or serti, au ras de l'eau ; il s'arrête sous les têtes de lion du fond.
      const k = c * 0.72;
      const [a, b] = [il / 2, ih / 2];
      const bord = ([[a - k, -b], [a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b]] as const).map(([x, y]) => ({ x: x * 1.012, y: y * 1.016 }));
      dorure(ctx, bord, g.metal, 0.034);
      bord.slice(0, -1).forEach((q, i) => {
        const r2 = bord[i + 1]!;
        const nb = Math.max(1, Math.round(Math.hypot(r2.x - q.x, r2.y - q.y) / 0.32));
        for (let j = 0; j < nb; j++) gemme(ctx, q.x + ((r2.x - q.x) * j) / nb, q.y + ((r2.y - q.y) * j) / nb, 0.026, PIERRERIES[(i + j) % 4]!, g.metal);
      });
    }
  },
};

/** Napperon festonné, sous une lampe de table. */
function napperon(ctx: Ctx, g: Contexte, R: number): void {
  const bord = Array.from({ length: 96 }, (_, i) => {
    const r = R * (0.93 + 0.06 * Math.abs(Math.cos((i / 96) * Math.PI * 14)));
    return { x: Math.cos((i / 96) * 6.283) * r, y: Math.sin((i / 96) * 6.283) * r };
  });
  etoffe(ctx, bord, { graine: g.p.graine, teinte: g.clair, plis: 0.2, usure: 0, epaisseur: 0.014, ep: 0.016 }, () => {
    filet(ctx, disque(R * 0.87), g.etoffe, R * 0.11, true);
    if (g.cran >= 3) filet(ctx, disque(R * 0.8), g.metal, 0.012, true);
    leLong(disque(R * 0.74), R * 0.42, (x, y, _a, i) => fleuron(ctx, x, y, R * 0.1, 6, i % 2 ? g.etoffe : '#e8b84a', '#b8433a'));
  });
}

const lampes: Garniture = {
  dessous: (ctx, g) => napperon(ctx, g, Math.min(g.p.l, g.p.h) / 2),
  dessus(ctx, g) {
    const { l, h, modele } = g.p;
    const R = Math.min(l, h) / 2;
    ctx.translate(modele ? 0 : -R * 0.12, 0);
    // Couronne de verres de couleur autour du réservoir.
    const n = 10;
    for (let i = 0; i < n; i++) {
      const q = tour(n, i, R * 0.6);
      boule(ctx, q.x, q.y, R * 0.075, ['#3f86c0', '#c25a86', '#4f9a62'][i % 3]!, i);
    }
    if (g.cran >= 2) dorure(ctx, disque(R * 0.68), g.metal, 0.012, true);
    if (g.cran >= 3) for (let i = 0; i < 12; i++) {
      const [a, b] = [tour(12, i, R * 0.7), tour(12, i, R * 0.84)];
      dorure(ctx, [a, b], g.metal, 0.012);
      boule(ctx, b.x, b.y, 0.012, eclaircir(g.metal, 0.25), i);
    }
    if (g.cran >= 4) {
      for (let i = 0; i < 6; i++) {
        const q = tour(6, i + 0.5, R * 0.84);
        gemme(ctx, q.x, q.y, R * 0.085, PIERRERIES[i % 4]!, g.metal);
      }
      gemme(ctx, 0, 0, R * 0.13, PIERRES.rubis, g.metal);
    }
  },
};

/** Festons de perles d'une branche à l'autre, sur un cercle de rayon r. */
function festons(ctx: Ctx, n: number, r: number, creux: number, teintes: readonly string[], grain: number, tourne = 0, bord = 0): void {
  for (let i = 0; i < n; i++) {
    const arc = Array.from({ length: 9 }, (_, k) => tour(n, i + bord + (k / 8) * (1 - 2 * bord), r - Math.sin((k / 8) * Math.PI) * creux, tourne));
    perles(ctx, [...arc, ...arc.slice(1, -1).reverse()], grain * 2.3, grain, teintes[i % teintes.length]!);
  }
}

const candelabres: Garniture = {
  dessous(ctx, g) {
    const R = Math.min(g.p.l, g.p.h) / 2;
    napperon(ctx, g, R);
  },
  dessus(ctx, g) {
    const { l, h, modele, graine } = g.p;
    const R = Math.min(l, h) / 2 - 0.006;
    const n = modele ? 8 : 6;
    const d = -Math.PI / 2 + Math.PI / 4 + (g.p.tirage(2) - 0.5) * 0.2;
    // Bobèches de verre : une goutte de couleur entre deux bougies.
    for (let i = 0; i < n; i++) {
      const q = tour(n, i + 0.5, R * 0.8, d);
      boule(ctx, q.x, q.y, 0.028, modele ? '#3f86c0' : '#b83a58', graine + i);
    }
    if (g.cran >= 2) festons(ctx, n, R * 0.98, 0.075, [modele ? '#bfe0f2' : '#f3c3cd'], 0.0115, d, 0.24);
    if (g.cran >= 3) for (let i = 0; i < n; i++) {
      const q = tour(n, i + 0.5, R * 0.93, d);
      etoile(ctx, q.x, q.y, 0.036, 6, 0.5, g.metal, assombrir(g.metal, 0.4));
    }
    if (g.cran >= 4) for (let i = 0; i < n; i++) {
      const q = tour(n, i + 0.5, R * 0.93, d);
      gemme(ctx, q.x, q.y, 0.026, PIERRERIES[i % 4]!, g.metal);
    }
  },
};

const torcheres: Garniture = {
  dessus(ctx, g) {
    const { l, h, modele, graine } = g.p;
    const R = Math.min(l, h) / 2;
    const verre = modele ? ['#8fc3e8', '#dcecf4'] : ['#d8605a', '#f3c98a'];
    // Collerette de verre, puis chaînettes, puis quatre bougies entre les pieds.
    for (let i = 0; i < 16; i++) {
      const q = tour(16, i + 0.5, R * 0.68);
      boule(ctx, q.x, q.y, 0.016, verre[i % 2]!, graine + i);
    }
    if (g.cran >= 2) festons(ctx, 8, R * 0.76, -0.05, verre, 0.0105);
    if (g.cran >= 3) for (let i = 0; i < 4; i++) {
      const [a, b] = [tour(4, i, R * 0.7), tour(4, i, R * 0.86)];
      dorure(ctx, [a, b], g.metal, 0.026);
      porteBougie(ctx, g.env, b.x * 0.97, b.y * 0.97, 0.05, g.metal, graine + i);
    }
    if (g.cran >= 4) for (let i = 0; i < 8; i++) {
      const q = tour(8, i + 0.5, R * 0.6);
      gemme(ctx, q.x, q.y, 0.026, PIERRERIES[i % 4]!, g.metal);
    }
  },
};

const lustres: Garniture = {
  dessus(ctx, g) {
    const { l, h, graine } = g.p;
    const R = Math.min(l, h) / 2 - 0.02;
    ctx.rotate((g.p.tirage(3) - 0.5) * 0.3);
    // Guirlande de feuillage et de roses entre les deux couronnes.
    for (let i = 0; i < 24; i++) {
      const q = tour(24, i, R * 0.66);
      fleuron(ctx, q.x, q.y, 0.05, 5, i % 2 ? '#4c8a3a' : '#6fa04a', '#3f7a32', i);
    }
    for (let i = 0; i < 12; i++) {
      const q = tour(12, i, R * 0.66);
      fleuron(ctx, q.x, q.y, 0.042, 6, [g.etoffe, g.clair][i % 2]!, g.metal, i);
    }
    if (g.cran >= 2) festons(ctx, 6, R * 0.44, 0.09, ['#f6eddc'], 0.0115);
    if (g.cran >= 3) for (let i = 0; i < 6; i++) {
      const q = tour(6, i + 0.5, R * 0.3);
      etoile(ctx, q.x, q.y, 0.05, 8, 0.5, g.metal, assombrir(g.metal, 0.4));
    }
    if (g.cran >= 4) {
      for (let i = 0; i < 12; i++) {
        const q = tour(12, i + 0.5, R * 0.8);
        gemme(ctx, q.x, q.y, 0.032, PIERRERIES[(i + graine) % 4]!, g.metal, { cotes: 6 });
      }
      for (let i = 0; i < 6; i++) {
        const q = tour(6, i + 0.5, R * 0.3);
        gemme(ctx, q.x, q.y, 0.026, PIERRES.rubis, g.metal);
      }
    }
  },
};

const trones: Garniture = {
  dessus(ctx, g) {
    const { l, h, modele, graine } = g.p;
    const [a, b] = [l / 2, h / 2];
    const tissu = ['#27549a', '#8e1a3c', '#7c1c5c'][modele]!;
    // Coussin de pied à glands, sur le tapis des degrés.
    const y = b - 0.115;
    const pied = rectangleArrondi(0, y, 0.4, 0.17, 0.05);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) gland(ctx, sx * 0.19, y + sy * 0.075, 0.035, Math.atan2(sy, sx), g.metal);
    ombreContact(ctx, pied, 0.05, 0.55);
    velours(ctx, pied, tissu, graine);
    bomber(ctx, pied, 0.5);
    contourEncre(ctx, pied, { ep: 0.022, graine });
    dorure(ctx, rectangleArrondi(0, y, 0.34, 0.115, 0.03), g.metal, 0.012, true);
    if (g.cran >= 2) for (const s of [-1, 1]) candelabre(ctx, { ...g.env, eteint: true }, s * (a - 0.125), b - 0.125, 0.115, 3, g.metal, graine + s);
    if (g.cran >= 3) {
      // Dais : courtines étroites de part et d'autre, le siège reste à découvert.
      for (const s of [-1, 1]) {
        const x = s * (a - 0.045);
        const pan = onduler(rectangle(x, -0.1, 0.085, h * 0.68), 0.008, graine + s);
        ombreContact(ctx, pan, 0.04, 0.5);
        velours(ctx, pan, tissu, graine + s, 0.9);
        biseau(ctx, pan, 0.02, 0.8);
        contourEncre(ctx, pan, { ep: 0.02, graine });
        for (let i = 0; i < 5; i++) lys(ctx, x, -0.1 + (i - 2) * h * 0.125, 0.03, g.metal, false);
        dorure(ctx, [{ x: x - s * 0.036, y: -0.1 - h * 0.33 }, { x: x - s * 0.036, y: -0.1 + h * 0.33 }], g.metal, 0.013);
      }
    }
    if (g.cran >= 4) {
      // Orbe et sceptre, sur le coussin.
      dorure(ctx, [{ x: -0.13, y: y + 0.02 }, { x: 0.05, y: y - 0.02 }], g.metal, 0.024);
      gemme(ctx, -0.145, y + 0.023, 0.026, PIERRES.emeraude, g.metal);
      boule(ctx, 0.11, y, 0.05, g.metal, graine);
      dorure(ctx, [{ x: 0.062, y }, { x: 0.158, y }], eclaircir(g.metal, 0.2), 0.014);
      gemme(ctx, 0.11, y, 0.02, PIERRES.rubis, g.metal);
    }
  },
};

/** Coffres et armoires de fer : appliques de coin, baguette, lys, puis pierres. Rien ne couvre ni l'or ni les serrures. */
const forts: Garniture = {
  dessus(ctx, g) {
    const { l, h, fiche, modele } = g.p;
    const armoire = fiche.id === 'armoire_forte';
    const marge = fiche.id === 'coffre_fort_scelle' ? 0.115 : armoire ? 0.03 : 0.055;
    const [x, y0, y1] = [l / 2 - marge, -h / 2 + (armoire ? 0.03 : marge * 0.8), h / 2 - (armoire ? 0.23 : marge * 0.8)];
    const coins = [[-1, y0, 1], [1, y0, 1], [1, y1, -1], [-1, y1, -1]] as const;
    // Ouvert, le devant du coffre appartient à l'or : seul le couvercle, au fond, porte les appliques.
    const poses = coins.filter(([, , v]) => armoire || !modele || v > 0);
    for (const [s, y, v] of poses) {
      const t = 0.1;
      const equerre = [{ x: s * x, y }, { x: s * (x - t), y }, { x: s * (x - t * 0.45), y: y + v * t * 0.45 }, { x: s * x, y: y + v * t }];
      ombreContact(ctx, equerre, 0.02, 0.5);
      metal(ctx, equerre, g.metal, g.p.graine, { ep: 0.018 });
    }
    if (g.cran >= 2) {
      dorure(ctx, [{ x: -x + 0.11, y: y0 + 0.012 }, { x: x - 0.11, y: y0 + 0.012 }], g.metal, 0.022);
      for (const s of [-1, 1]) dorure(ctx, [{ x: s * (x - 0.012), y: y0 + 0.11 }, { x: s * (x - 0.012), y: y1 - 0.11 }], g.metal, 0.022);
    }
    if (g.cran >= 3) for (const u of [-0.5, 0, 0.5]) fleuron(ctx, u * x, y0 + 0.03, 0.05, 8, g.metal, assombrir(g.metal, 0.4));
    if (g.cran >= 4) {
      for (const [i, [s, y, v]] of poses.entries()) gemme(ctx, s * (x - 0.03), y + v * 0.03, 0.026, PIERRERIES[i]!, g.metal);
      for (const [i, u] of [-0.5, 0, 0.5].entries()) gemme(ctx, u * x, y0 + 0.03, 0.03, PIERRERIES[(i + 1) % 4]!, g.metal);
    }
  },
};

const GARNITURES: Partial<Record<IdMeuble, Garniture>> = {
  fourneau_brique: fourneaux,
  cuisiniere_pierre: fourneaux,
  cuisine_marbre: fourneaux,
  cheminee_tournebroche: cheminees,
  grande_cheminee: cheminees,
  cheminee_calcaire: cheminees,
  baignoire_cuivre: baignoires,
  baignoire_etain: baignoires,
  bain_pierre: bassins,
  bassin_marbre: bassins,
  lampe_huile: lampes,
  candelabre: candelabres,
  torchere: torcheres,
  lustre_diamants: lustres,
  trone: trones,
  coffre_fort: forts,
  coffre_fort_scelle: forts,
  armoire_forte: forts,
};

/** Ajoute à un meuble la garniture du plan (`p.garniture`), sans rien changer au dessin de base. */
export function garnir(objets: ObjetScene[], p: Plan): ObjetScene[] {
  const garniture = GARNITURES[p.fiche.id as IdMeuble];
  if (!garniture || p.garniture < 1) return objets;
  const contexte = (env: Env): Contexte => {
    const k = Math.floor(hacher(p.graine, p.modele, 881) * 3);
    return {
      p, env, cran: p.garniture,
      metal: eclatMetal(p.garniture >= 3 ? METAUX.or : METAUX.laiton, env, 0.6),
      etoffe: p.nuance((p.garniture >= 3 ? ['#8e1f33', '#27549a', '#5b2c72'] : ['#a8433a', '#3f6a92', '#4f7a52'])[k]!, 880, 0.06),
      clair: p.nuance('#f0dfb4', 881, 0.04),
    };
  };
  return objets.map((o) => {
    const isoler = (ctx: Ctx, f: () => void): void => {
      ctx.save();
      f();
      ctx.restore();
    };
    const garni = Object.create(o) as ObjetScene;
    garni.dessiner = (ctx, env) => {
      const g = contexte(env);
      if (garniture.dessous) isoler(ctx, () => garniture.dessous!(ctx, g));
      isoler(ctx, () => o.dessiner(ctx, env));
      isoler(ctx, () => garniture.dessus(ctx, g));
    };
    return garni;
  });
}
