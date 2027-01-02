import { PORTILLONS, type ModelePorte } from '../../donnees/ouvertures';
import { creerAlea, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, polyligneEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi, tourner } from '../formes';
import { battantPortillon } from '../maison/portillons';
import type { EtatOuverture } from '../maison/vantaux';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { planches } from '../textures';
import { biseau, bomber, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { type MorceauBati, cran, longueur } from './au-metre';
import { enneiger } from './neige';

/**
 * Portails des clôtures et des haies. Même découpage que les portes : la clôture, percée et munie de ses poteaux, ne
 * bouge pas (`creerTrace` avec `portails`) ; le battant est un objet à part (`creerBattant`), à refaire à chaque cran.
 *
 * Le dessin 0 est celui de la clôture elle-même ; les deux autres lui vont aussi. Au-delà de 1,5 m, deux battants.
 */
type Ctx = CanvasRenderingContext2D;

/** Ce que le dessin lit d'un portail (`Portail` du modèle). */
export interface PortailADessiner {
  /** Son milieu, en mètres le long du tracé. */
  ou: number;
  largeur: number;
  modele: number;
}
/** La clôture qui porte le portail. */
export interface CloturePortee {
  type: string;
  modele: number;
  graine: number;
}

type Decor = 'perches' | 'lattes' | 'planches' | 'barreaux' | 'grille' | 'pieux' | 'claie';
type Poteau = 'piquet' | 'rondin' | 'pieu' | 'pierre' | 'montant';
interface Famille {
  poteau: Poteau;
  /** Côté du poteau, en part de la largeur de la clôture, et bornes (m). */
  taille: [part: number, min: number, max: number];
  /** Où s'arrête la clôture avant le milieu du poteau (m) : les haies sont rondes au bout. */
  recul: number;
  /** Les trois dessins, selon le modèle de la clôture. */
  decors: readonly (readonly [Decor, Decor, Decor])[];
  bois: string;
}

const FAMILLES: Record<string, Famille> = {
  cloture_piquets: { poteau: 'piquet', taille: [1.15, 0.2, 0.26], recul: 0, decors: [['perches', 'lattes', 'planches'], ['lattes', 'perches', 'planches']], bois: PALETTE.boisClair },
  muret_pierre: { poteau: 'pierre', taille: [1.32, 0.4, 0.7], recul: 0, decors: [['lattes', 'barreaux', 'grille']], bois: PALETTE.boisClair },
  haie: { poteau: 'montant', taille: [0, 0.17, 0.17], recul: 0.3, decors: [['lattes', 'barreaux', 'grille']], bois: PALETTE.boisClair },
  palissade: { poteau: 'rondin', taille: [1.15, 0.38, 0.46], recul: 0, decors: [['pieux', 'planches', 'perches'], ['planches', 'pieux', 'perches']], bois: '#a87345' },
  cloture_tressee: { poteau: 'pieu', taille: [0.8, 0.2, 0.26], recul: 0, decors: [['claie', 'lattes', 'perches']], bois: '#a97a4c' },
  grille_fer: { poteau: 'pierre', taille: [1.42, 0.54, 0.7], recul: 0, decors: [['grille', 'barreaux', 'planches']], bois: '#a8703a' },
};
const famille = (type: string): Famille => FAMILLES[type] ?? FAMILLES['cloture_piquets']!;
const entier = (x: number, n: number): number => ((Math.floor(x) % n) + n) % n;
const decorDe = (c: CloturePortee, modele: number): Decor => {
  const d = famille(c.type).decors;
  return d[entier(c.modele, d.length)]![entier(modele, 3)]!;
};
/** Haies : les dessins 1 et 2 passent sous une arche taillée. */
const arche = (type: string, modele: number): boolean => type === 'haie' && entier(modele, 3) > 0;
export const coteePoteau = (type: string, largeurCloture: number): number => {
  const [k, min, max] = famille(type).taille;
  return Math.max(min, Math.min(max, k * largeurCloture));
};

// ---------------------------------------------------------------- Ouverture dans la clôture

interface Portion {
  de: number;
  a: number;
}

/** Point d'une ligne à `s` mètres de son départ. */
function pointEn(pts: readonly Vec[], s: number): Vec {
  let reste = Math.max(0, s);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i]!, pts[i + 1]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (reste <= l || i === pts.length - 2) {
      const k = l ? Math.min(1, reste / l) : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    reste -= l;
  }
  return { ...pts[0]! };
}
export function entre(pts: readonly Vec[], { de, a }: Portion): Vec[] {
  const res = [pointEn(pts, de)];
  let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    s += Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.y - pts[i]!.y);
    if (s > de + 1e-4 && s < a - 1e-4) res.push(pts[i + 1]!);
  }
  return [...res, pointEn(pts, a)];
}

export interface CloturePercee {
  /** Ce qui reste plein, raccourci pour finir au milieu des poteaux. Une boucle percée garde son départ sans coupure. */
  morceaux: Vec[][];
  /** Bords de chaque passage, dans le sens du tracé : les faces intérieures des deux poteaux. */
  passages: { a: Vec; b: Vec; portail: PortailADessiner }[];
}

export function percer(type: string, largeurCloture: number, trace: readonly Vec[], ferme: boolean, portails: readonly PortailADessiner[]): CloturePercee {
  const pts = ferme ? [...trace, trace[0]!] : [...trace];
  const total = pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1]!.x, p.y - pts[i - 1]!.y) : 0), 0);
  const bons = portails.filter((p) => p.largeur > 0 && p.ou - p.largeur / 2 > -0.01 && p.ou + p.largeur / 2 < total + 0.01).sort((p, q) => p.ou - q.ou);
  const recul = coteePoteau(type, largeurCloture) / 2 + famille(type).recul;
  const portions: Portion[] = [];
  let debut = 0;
  bons.forEach((p, i) => {
    portions.push({ de: i ? debut : 0, a: p.ou - p.largeur / 2 - recul });
    debut = p.ou + p.largeur / 2 + recul;
  });
  portions.push({ de: debut, a: total });
  const lignes = portions.map((p) => (p.a - p.de > 0.12 ? entre(pts, p) : null));
  // Boucle : le dernier morceau continue dans le premier, sans couture au point de départ.
  if (ferme && bons.length) {
    const [premier, dernier] = [lignes[0], lignes[lignes.length - 1]];
    if (premier && dernier) {
      lignes[0] = null;
      lignes[lignes.length - 1] = [...dernier, ...premier.slice(1)];
    }
  }
  return {
    morceaux: lignes.filter((l) => l !== null),
    passages: bons.map((portail) => ({ portail, a: pointEn(pts, portail.ou - portail.largeur / 2), b: pointEn(pts, portail.ou + portail.largeur / 2) })),
  };
}

// ---------------------------------------------------------------- Poteaux et arche

export function peindrePoteau(ctx: Ctx, c: CloturePortee, x: number, t: number, cote: number, grille: boolean): void {
  const f = famille(c.type);
  const g = c.graine * 7 + cote * 3 + 40;
  const [h1, h2] = [hacher(g, 1), hacher(g, 2)];
  if (f.poteau === 'pierre') {
    const ton = c.type === 'grille_fer' ? eclaircir(PALETTE.pierreClaire, 0.1) : eclaircir(PALETTE.pierreClaire, 0.16);
    const rond = c.type === 'grille_fer' && c.modele === 1;
    const forme = rond ? ovale(x, 0, t / 2, t / 2, 3, 0.006, 0, 32) : rectangleArrondi(x, 0, t, t, 0.02);
    ombreContact(ctx, forme, 0.1, 0.5);
    remplir(ctx, forme, varierDe(ton, h1, 0.5, 0.07));
    biseau(ctx, forme, t * 0.13, 1);
    contourEncre(ctx, forme, { ep: TRAIT.moyen * 1.1, graine: g });
    const dessus = rond ? ovale(x, 0, t * 0.33, t * 0.33, 3, 0.006, 0, 28) : rectangleArrondi(x, 0, t * 0.66, t * 0.66, 0.02);
    remplir(ctx, dessus, eclaircir(ton, 0.24));
    biseau(ctx, dessus, t * 0.07, 0.9);
    contourEncre(ctx, dessus, { ep: TRAIT.fin, graine: g });
    // Une boule sur les piliers ouvragés, une pierre plate sur ceux d'un muret rustique.
    if (grille || c.type === 'grille_fer' || c.modele === 1) {
      const boule = ovale(x, 0, t * 0.23, t * 0.23, g, 0.02);
      ombreContact(ctx, boule, 0.04, 0.45);
      remplir(ctx, boule, c.type === 'grille_fer' && c.modele !== 1 ? PALETTE.or : eclaircir(ton, 0.34));
      bomber(ctx, boule, 0.65);
      contourEncre(ctx, boule, { ep: TRAIT.fin, graine: g });
    }
    return;
  }
  const carre = f.poteau === 'montant' || (f.poteau === 'piquet' && c.modele === 0) || (f.poteau === 'rondin' && c.modele === 1);
  const forme = carre ? rectangleArrondi(x, 0, t, t, 0.018) : ovale(x, 0, t / 2, t * 0.48, g, 0.05, 0, 20);
  ombreContact(ctx, forme, 0.09, 0.5);
  remplir(ctx, forme, varierDe(assombrir(f.bois, 0.16), h1, h2, 0.12));
  biseau(ctx, forme, t * 0.17, 1);
  contourEncre(ctx, forme, { ep: TRAIT.moyen, graine: g });
  if (f.poteau === 'rondin') {
    // Collier de fer, puis la pointe taillée.
    contourEncre(ctx, carre ? rectangle(x, 0, t * 0.82, t * 0.82) : ovale(x, 0, t * 0.41, t * 0.4, g, 0.03, 0, 20), { ep: 0.04, graine: g, couleur: assombrir(PALETTE.fer, 0.1) });
  }
  const coupe = carre ? rectangle(x, 0, t * 0.54, t * 0.54) : ovale(x, 0, t * 0.29, t * 0.27, g + 1, 0.06, 0, 16);
  remplir(ctx, coupe, eclaircir(f.bois, 0.36));
  contourEncre(ctx, ovale(x, 0, t * 0.13, t * 0.12, g, 0.1), { ep: TRAIT.detail, graine: g, couleur: alpha(PALETTE.encreDouce, 0.7) });
  contourEncre(ctx, coupe, { ep: TRAIT.detail, graine: g });
}

interface Repere {
  milieu: Vec;
  angle: number;
  /** Largeur du passage. */
  l: number;
}
const repere = (a: Vec, b: Vec): Repere => ({ milieu: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: Math.atan2(b.y - a.y, b.x - a.x), l: Math.hypot(b.x - a.x, b.y - a.y) });
const auPassage = (ctx: Ctx, r: Repere, f: () => void): void => {
  ctx.save();
  ctx.translate(r.milieu.x, r.milieu.y);
  ctx.rotate(r.angle);
  f();
  ctx.restore();
};
const versDehors = (r: Repere, poly: readonly Vec[]): Vec[] => poly.map((p) => {
  const q = tourner(p, r.angle);
  return { x: q.x + r.milieu.x, y: q.y + r.milieu.y };
});

/** Les deux poteaux d'un passage, neige comprise. */
export function creerPoteaux(c: CloturePortee, largeurCloture: number, hauteur: number, modele: number, a: Vec, b: Vec): ObjetScene {
  const r = repere(a, b);
  const t = coteePoteau(c.type, largeurCloture);
  const x = r.l / 2 + t / 2;
  const grille = decorDe(c, modele) === 'grille';
  const m = x + t + 0.3;
  const objet: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx) {
      auPassage(ctx, r, () => {
        for (const cote of [-1, 1]) peindrePoteau(ctx, c, cote * x, t, cote, grille);
      });
    },
    dessinerOmbre(ctx, env) {
      const h = arche(c.type, modele) ? 2 : hauteur * 1.1 + 0.08;
      for (const cote of [-1, 1]) ombreVolume(ctx, versDehors(r, rectangle(cote * x, 0, t * 0.86, t * 0.86)), h, env);
    },
  };
  return enneiger(objet, { boite: { x0: r.milieu.x - m, y0: r.milieu.y - m, x1: r.milieu.x + m, y1: r.milieu.y + m }, graine: 1 });
}

/** Arche d'une haie : deux cordons taillés passent au-dessus du chemin, avec un jour entre eux où l'on voit le battant. */
export function creerArche(modele: number, a: Vec, b: Vec, largeurHaie: number, cordon: (trace: Vec[], largeur: number, graine: number) => ObjetScene[], graine: number): ObjetScene[] {
  if (!arche('haie', modele)) return [];
  const r = repere(a, b);
  const W = largeurHaie * 0.36;
  const y = largeurHaie * 0.36;
  return [-1, 1].flatMap((s) => {
    const bout = r.l / 2 + 0.16;
    const trace = versDehors(r, Array.from({ length: 7 }, (_, i) => ({ x: -bout + (2 * bout * i) / 6, y: s * y })));
    return cordon(trace, W, graine + 60 + s).map((o): ObjetScene => ({
      couche: 'exterieurHaut',
      dessiner: (ctx, env) => o.dessiner(ctx, env),
      dessinerOmbre: (ctx, env) => {
        for (const h of [1.95, 2.25]) ombreSuspendue(ctx, versDehors(r, rectangle(0, s * y, bout * 2, W)), h, env);
      },
    }));
  });
}

// ---------------------------------------------------------------- Battants

const OUVERT = (102 * Math.PI) / 180;
const EPAISSEUR: Record<Decor, number> = { perches: 0.12, lattes: 0.1, planches: 0.11, barreaux: 0.13, grille: 0.07, pieux: 0.2, claie: 0.15 };

/** Portillon de muret du même dessin, au goût de la clôture. */
function portillon(decor: 'lattes' | 'barreaux' | 'grille', c: CloturePortee): ModelePorte {
  const s = PORTILLONS[decor === 'lattes' ? 'portillon_lattes' : decor === 'barreaux' ? 'portillon_barreaux' : 'grille_forgee']!;
  if (decor === 'lattes') return { ...s, teinte: c.type === 'cloture_piquets' ? eclaircir(PALETTE.boisClair, 0.2) : c.type === 'cloture_tressee' ? '#b98a58' : s.teinte };
  return s;
}

/** Bois rond ou fendu, d'un bout à l'autre. */
function perche(ctx: Ctx, a: Vec, b: Vec, ep: number, teinte: string, graine: number): void {
  polyligneEncre(ctx, [a, b], { ep: ep + TRAIT.fin * 1.8, graine, tremblement: 0.006 });
  polyligneEncre(ctx, [a, b], { ep, graine, couleur: teinte, tremblement: 0.006 });
  polyligneEncre(ctx, [{ x: a.x, y: a.y - ep * 0.22 }, { x: b.x, y: b.y - ep * 0.22 }], { ep: ep * 0.24, graine, couleur: alpha(PALETTE.jour, 0.55), tremblement: 0 });
}

/** Battant le long de l'axe x, gonds en (0, 0), le bout libre à `L`. */
function peindreBattant(ctx: Ctx, c: CloturePortee, decor: Decor, L: number, graine: number): void {
  const e = EPAISSEUR[decor];
  const bois = famille(c.type).bois;
  if (decor === 'lattes' || decor === 'barreaux' || decor === 'grille') return battantPortillon(ctx, L, portillon(decor, c), graine);
  ombreContact(ctx, rectangle(L / 2, 0.04, L, e * 0.7), 0.08, 0.36);
  const alea = creerAlea(graine + 17);
  if (decor === 'perches') {
    // Barrière de pré : trois perches l'une sous l'autre, une écharpe, deux montants.
    const t = varierDe(bois, alea.suivant(), alea.suivant(), 0.12);
    perche(ctx, { x: 0.02, y: e * 0.62 }, { x: L - 0.03, y: e * 0.7 }, 0.055, assombrir(t, 0.24), graine);
    perche(ctx, { x: 0.05, y: e * 0.66 }, { x: L * 0.94, y: -e * 0.12 }, 0.05, assombrir(t, 0.14), graine + 1);
    for (const x of [0.05, L * 0.5, L - 0.06]) {
      const p = rectangle(x, e * 0.1, 0.075, e * 1.5, (alea.suivant() - 0.5) * 0.1);
      remplir(ctx, p, assombrir(t, 0.06));
      biseau(ctx, p, 0.02, 0.9);
      contourEncre(ctx, p, { ep: TRAIT.fin, graine: graine + x });
    }
    perche(ctx, { x: -0.03, y: -e * 0.22 }, { x: L, y: -e * 0.16 }, 0.085, eclaircir(t, 0.12), graine + 2);
  } else if (decor === 'pieux') {
    // Rondins en pointe, comme la palissade, tenus par une traverse ferrée.
    perche(ctx, { x: 0.02, y: e * 0.66 }, { x: L - 0.02, y: e * 0.66 }, 0.075, assombrir(bois, 0.12), graine);
    const n = Math.max(3, Math.round(L / 0.21));
    for (let i = 0; i < n; i++) {
      const [x, d] = [((i + 0.5) * L) / n, L / n];
      const p = c.modele === 1 ? rectangle(x, 0, d * 0.96, e * 0.92, (hacher(i, graine, 3) - 0.5) * 0.08) : ovale(x, 0, d * 0.5, e * 0.52, graine + i, 0.05, 0, 18);
      const t = varierDe(bois, hacher(i, graine, 1), hacher(i, graine, 2), 0.16);
      remplir(ctx, p, t);
      biseau(ctx, p, 0.03, 0.8);
      remplir(ctx, p.map((q) => ({ x: x + (q.x - x) * 0.5, y: q.y * 0.5 })), eclaircir(t, 0.3));
      contourEncre(ctx, p, { ep: TRAIT.fin * 1.3, graine: graine + i });
      remplir(ctx, ovale(x, 0, 0.018, 0.016, 1), eclaircir(t, 0.7));
    }
  } else if (decor === 'claie') {
    // Panneau d'osier : trois brins qui se croisent autour de petits montants.
    const n = Math.max(3, Math.round(L / 0.24));
    for (const [k, t] of [[1, assombrir(bois, 0.24)], [-1, varierDe(bois, alea.suivant(), 0.5, 0.1)], [1, eclaircir(bois, 0.16)]].entries()) {
      const [sens, couleur] = t as [number, string];
      const pts = Array.from({ length: n * 6 + 1 }, (_, i) => ({ x: 0.03 + ((L - 0.05) * i) / (n * 6), y: Math.cos((i / 6) * Math.PI) * e * 0.3 * sens + (k - 1) * -0.016 }));
      polyligneEncre(ctx, pts, { ep: 0.075, graine: graine + k, tremblement: 0.004 });
      polyligneEncre(ctx, pts, { ep: 0.046, graine: graine + k, couleur, tremblement: 0.004 });
    }
    for (let i = 0; i <= n; i++) {
      const p = ovale(0.03 + ((L - 0.05) * i) / n, 0, 0.042, 0.042, graine + i, 0.06);
      remplir(ctx, p, assombrir(bois, 0.12));
      bomber(ctx, p, 0.5);
      contourEncre(ctx, p, { ep: TRAIT.fin, graine: graine + i });
    }
  } else {
    // Vantail plein : planches debout, vues par la tranche, sous un chaperon et deux pentures de fer.
    const p = rectangle(L / 2, 0, L, e);
    planches(ctx, p, { graine, angle: Math.PI / 2, teinte: bois, largeur: 0.17, longueur: 2, usure: 0.45 });
    biseau(ctx, p, 0.026, 0.9);
    contourEncre(ctx, p, { ep: TRAIT.fin * 1.4, graine });
    const chaperon = rectangle(L / 2, -0.004, L * 0.985, e * 0.44);
    remplir(ctx, chaperon, eclaircir(bois, 0.2));
    biseau(ctx, chaperon, 0.014, 0.8);
    contourEncre(ctx, chaperon, { ep: TRAIT.detail, graine });
    for (const x of [L * 0.17, L * 0.8]) {
      const q = rectangle(x, 0, 0.05, e + 0.05);
      remplir(ctx, q, PALETTE.fer);
      biseau(ctx, q, 0.014, 1);
      contourEncre(ctx, q, { ep: TRAIT.detail, graine });
    }
    // Anneau de tirage, côté jardin.
    contourEncre(ctx, ovale(L * 0.91, e / 2 + 0.035, 0.036, 0.036, 2), { ep: 0.02, graine, couleur: assombrir(PALETTE.fer, 0.2) });
  }
  const gond = ovale(0.005, 0, 0.032, 0.032, 2);
  remplir(ctx, gond, assombrir(PALETTE.fer, 0.05));
  contourEncre(ctx, gond, { ep: TRAIT.detail, graine });
}

const HAUTEURS: Record<string, number> = { palissade: 1.8, grille_fer: 1.55, haie: 1.1, muret_pierre: 0.85 };

/**
 * Battant d'un portail, entre les bords `a` et `b` de son passage (`percer`, ou `portailsPlaces` du modèle), seul et avec son ombre : à
 * refaire à chaque cran. `etat.ouverture` va de 0 (fermé) à 1 (grand ouvert, un peu au-delà de l'équerre), du côté droit du tracé.
 * Sans état, il est ouvert, comme un portail neuf. `barree` : une barre en travers, portail fermé.
 * `part` : portail en train de se monter (`partPortail`). Les poteaux d'abord, puis un vantail à la moitié, l'autre aux trois quarts.
 */
export function creerBattant(c: CloturePortee, modele: number, a: Vec, b: Vec, etat: EtatOuverture = {}, part = 1): ObjetScene {
  const r = repere(a, b);
  const decor = decorDe(c, modele);
  const v = Math.max(0, Math.min(1, etat.ouverture ?? 1));
  const deux = r.l > 1.5 || (decor === 'grille' && r.l > 1.05);
  const g = c.graine + 211;
  const toutes = deux ? [-1, 1] : [hacher(g, 5) < 0.5 ? -1 : 1];
  const cotes = toutes.slice(0, part >= 1 ? 2 : cran(part) < 0.5 ? 0 : cran(part) < 0.75 ? 1 : 2);
  const L = deux ? r.l / 2 - 0.02 : r.l - 0.03;
  const e = EPAISSEUR[decor];
  const pose = cotes.map((cote, k) => ({ cote, angle: OUVERT * v * (deux && k ? 1 - 0.05 * Math.sin(v * Math.PI) : 1), x: cote * (r.l / 2 - 0.01) }));
  const forme = (p: (typeof pose)[number]): Vec[] => {
    const q = rectangle(L / 2, 0, L, e * 0.8).map((u) => tourner(u, p.angle)).map((u) => ({ x: p.x + (p.cote > 0 ? -u.x : u.x), y: u.y }));
    return versDehors(r, p.cote > 0 ? q.reverse() : q);
  };
  const barre = !!etat.barree && v < 0.01 && part >= 1;
  const objet: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx) {
      auPassage(ctx, r, () => {
        for (const [k, p] of pose.entries()) {
          ctx.save();
          ctx.translate(p.x, 0);
          if (p.cote > 0) ctx.scale(-1, 1);
          ctx.rotate(p.angle);
          peindreBattant(ctx, c, decor, L, g + k * 31);
          ctx.restore();
        }
        if (barre) {
          const p = rectangle(0, e / 2 + 0.05, r.l + 0.1, 0.075, 0.012 * (hacher(g, 9) - 0.5));
          ombreContact(ctx, p, 0.06, 0.45);
          if (decor === 'grille') remplir(ctx, p, eclaircir(PALETTE.fer, 0.35));
          else planches(ctx, p, { graine: g, teinte: eclaircir(PALETTE.boisClair, 0.2), largeur: 0.08, longueur: 4, usure: 0.4 });
          biseau(ctx, p, 0.022, 0.9);
          contourEncre(ctx, p, { ep: TRAIT.fin * 1.3, graine: g });
        }
      });
    },
    dessinerOmbre(ctx: Ctx, env: Env) {
      const h = HAUTEURS[c.type] ?? 0.95;
      for (const p of pose) ombreVolume(ctx, forme(p), h, env);
    },
  };
  const m = r.l + 0.5;
  // Un battant qui bouge secoue sa neige : il en garde moins que la clôture.
  return enneiger(objet, { boite: { x0: r.milieu.x - m, y0: r.milieu.y - m, x1: r.milieu.x + m, y1: r.milieu.y + m }, graine: 1, force: 0.8 });
}

/** Part montée d'un portail : 1 s'il est fait (ou si rien ne se bâtit), 0 s'il n'est que prévu : pas de battant alors. */
export function partPortail(bati: readonly MorceauBati[] | null | undefined, portail: Pick<PortailADessiner, 'ou'>): number {
  const m = bati?.find((x) => x.famille === 'portail' && Math.abs(x.de + longueur(x) / 2 - portail.ou) < 0.75);
  return !m || m.etat === 'fait' ? 1 : m.etat === 'en_cours' ? Math.min(0.99, m.part) : 0;
}
