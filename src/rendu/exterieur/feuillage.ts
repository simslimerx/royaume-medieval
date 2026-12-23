import { type Alea, bruit1, creerAlea, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT } from '../encre';
import { ovale } from '../formes';
import { PALETTE, alpha, assombrir, lireCouleur, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { bomber, versLumiere } from '../volume';
import { blanc } from './neige';
import { type Ramure, creerRamure, ombreRamure, peindreRamure } from './ramure';
import { type Etat, type Quatre, etatDe, etatPropre, fondre, pousse } from './saisons';

/**
 * Moteur de feuillage commun aux arbres, buissons et haies.
 *
 * Un feuillage est un empilement de touffes à bord de petites feuilles, peintes de la plus basse
 * à la plus haute. Chacune projette une ombre franche sur celles du dessous et porte deux
 * aplats plus clairs du côté de la lumière. Le contour d'encre est celui de leur réunion.
 */

type Ctx = CanvasRenderingContext2D;

export interface Touffe {
  x: number;
  y: number;
  r: number;
  /** 0 = bas du feuillage, 1 = sommet. */
  h: number;
  /** Orientation de la touffe sur la masse (-1..1) : sert à savoir si elle regarde la lumière. */
  nx: number;
  ny: number;
  /** Valeur propre 0..1, pour varier la teinte. */
  v: number;
  /** Formes centrées sur (0, 0) : corps, aplat clair, reflet. */
  corps: Vec[];
  clair: Vec[];
  reflet: Vec[];
}

/** Grosse boule de feuillage ; un arbre en a une ou plusieurs. */
export interface Dome {
  x: number;
  y: number;
  r: number;
  h: number;
}

export interface Masse {
  touffes: Touffe[];
  /** Boule à ombrer d'un bloc (absente pour une haie) : `jour` limite l'ombre propre, `sommet` porte le reflet. */
  volume?: { dome: Dome; jour: Vec[]; sommet: Vec[] };
}

export interface Feuillage {
  graine: number;
  /** Rayon englobant autour de (0, 0). */
  rayon: number;
  /** Fond sombre qui bouche les trous et relie les masses. */
  fond: Touffe[];
  /** Masses, de la plus basse à la plus haute. */
  masses: Masse[];
  /** Branches entrevues entre les masses. */
  branches: Vec[][];
  /** Petits festons de feuilles dessinés à l'encre. */
  festons: Vec[][];
  dent: number;
  /** Ce que les saisons lui font. Absent : feuillage persistant. */
  cycle?: Cycle;
  /** Couleur des branches nues. */
  ecorce?: string;
  /** Charpente fournie par l'arbre ; sinon elle pousse toute seule sous les touffes, à la première feuille tombée. */
  ramure?: () => Ramure;
}

/** Trois teintes dont on tire toute la gamme. */
export interface TeintesFeuillage {
  creux: string;
  base: string;
  clair: string;
}

/** Vie d'un feuillage au fil de l'année. L'été est toujours la teinte propre de la plante. */
export interface Cycle {
  /** Part du feuillage présente au printemps, en été (1), en automne, en hiver. */
  densite: Quatre;
  printemps: TeintesFeuillage;
  /** Une de ces teintes par plante, tirée de sa graine. */
  automne: readonly TeintesFeuillage[];
  hiver: TeintesFeuillage;
  /** Force du changement de teinte par saison, 0..1. */
  force: Quatre;
}

const TENDRE: TeintesFeuillage = { creux: '#3c6b2c', base: '#8dbd45', clair: '#dcec92' };
const JAUNIE: TeintesFeuillage = { creux: '#5c5a22', base: '#c6b23c', clair: '#f2e67c' };
const PAILLE: TeintesFeuillage = { creux: '#463626', base: '#8d7449', clair: '#cdb582' };
const ROUSSES: readonly TeintesFeuillage[] = [
  { creux: '#5a2417', base: '#b8592a', clair: '#eda648' },
  { creux: '#64301a', base: '#cc7a2c', clair: '#f3c457' },
  { creux: '#511b1c', base: '#a53d2a', clair: '#e0833f' },
  { creux: '#5b3d1a', base: '#b98b32', clair: '#ecd06a' },
];
const DOREES: readonly TeintesFeuillage[] = [
  { creux: '#6b4a17', base: '#d9a62e', clair: '#f8e27a' },
  { creux: '#6a3f18', base: '#d28f2c', clair: '#f4cf62' },
];
const ROUGES: readonly TeintesFeuillage[] = [
  { creux: '#5a1a20', base: '#b8402f', clair: '#ee8f4c' },
  { creux: '#64281c', base: '#cb6430', clair: '#f3b154' },
];

/** Arbres à feuilles caduques. */
export const CADUC: Cycle = { densite: [1, 1, 0.74, 0], printemps: TENDRE, automne: ROUSSES, hiver: PAILLE, force: [0.5, 0, 1, 1] };
export const CADUC_DORE: Cycle = { ...CADUC, automne: DOREES };
export const CADUC_ROUGE: Cycle = { ...CADUC, automne: ROUGES };
/** Conifères, olivier, buis : à peine plus tendres au printemps, plus sourds en hiver. */
export const PERSISTANT: Cycle = {
  densite: [1, 1, 1, 1], printemps: TENDRE, automne: [{ creux: '#2f3420', base: '#6d7438', clair: '#b3a958' }],
  hiver: { creux: '#1a2f33', base: '#46645a', clair: '#8ba693' }, force: [0.2, 0, 0.22, 0.4],
};
/** Haie vive, plantes basses : jaunissent, s'éclaircissent, gardent quelques touffes sèches. */
export const HERBACE: Cycle = { densite: [0.9, 1, 0.82, 0.34], printemps: TENDRE, automne: [{ creux: '#4e3a1c', base: '#a98a3c', clair: '#dccb74' }, { creux: '#53331c', base: '#a8743a', clair: '#dcb364' }], hiver: PAILLE, force: [0.35, 0, 0.75, 0.9] };

// ---------------------------------------------------------------- Formes

/** Transforme un contour lisse en bord de petites feuilles rondes et pointues de taille `dent` (m). */
export function feuiller(poly: readonly Vec[], dent: number, graine: number): Vec[] {
  const res: Vec[] = [];
  const n = poly.length;
  let reste = 0;
  let k = 0;
  // Points régulièrement espacés d'une dent.
  const pas: { p: Vec; nx: number; ny: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) continue;
    for (; reste < l; reste += dent * (0.7 + 0.6 * hacher(k++, graine, 21))) {
      const t = reste / l;
      pas.push({ p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, nx: (b.y - a.y) / l, ny: -(b.x - a.x) / l });
    }
    reste -= l;
  }
  for (let i = 0; i < pas.length; i++) {
    const { p, nx, ny } = pas[i]!;
    const q = pas[(i + 1) % pas.length]!.p;
    const e = dent * (0.35 + 0.75 * hacher(i, graine, 22));
    const sens = hacher(i, graine, 23) < 0.5 ? 0.35 : 0.65;
    for (const [t, s] of [[0, 0], [sens * 0.55, 0.78], [sens, 1], [sens + (1 - sens) * 0.6, 0.62]] as const) {
      res.push({ x: p.x + (q.x - p.x) * t + nx * e * s, y: p.y + (q.y - p.y) * t + ny * e * s });
    }
  }
  return res;
}

/** Touffe ronde et bosselée, centrée en (0, 0), à bord de feuilles. */
function boule(r: number, dent: number, graine: number, bosse = 0.13): Vec[] {
  const lobes = Math.max(4, Math.round(4 + hacher(graine, 31) * 3));
  const depart = hacher(graine, 32) * 6.283;
  const n = 30;
  const lisse = Array.from({ length: n }, (_, i) => {
    const t = i / n;
    const a = t * Math.PI * 2;
    const b = bruit1(t * 4, graine) * (1 - t) + bruit1(t * 4 - 4, graine) * t;
    const d = (r - dent * 0.6) * (1 - bosse * 0.5 + bosse * Math.abs(Math.sin((a * lobes) / 2 + depart)) + b * bosse * 0.8);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  return feuiller(lisse, dent, graine);
}

export function creerTouffe(x: number, y: number, r: number, h: number, nx: number, ny: number, dent: number, graine: number): Touffe {
  dent = Math.min(dent, r * 0.24);
  return {
    x, y, r, h, nx, ny,
    v: hacher(graine, 41),
    corps: boule(r, dent, graine),
    clair: boule(r * 0.74, dent * 0.95, graine + 0.31, 0.3),
    reflet: boule(r * 0.42, dent * 0.85, graine + 0.62, 0.4),
  };
}

/** Couvre un dôme de touffes : une couronne basse, une couronne haute, un sommet. */
function touffesDuDome(d: Dome, alea: Alea, dent: number): Touffe[] {
  const res: Touffe[] = [];
  const anneaux = [
    { n: alea.entier(9, 11), dist: 0.74, taille: 0.31, h: 0 },
    { n: alea.entier(6, 7), dist: 0.5, taille: 0.33, h: 0.4 },
    { n: alea.entier(3, 4), dist: 0.24, taille: 0.31, h: 0.75 },
  ];
  for (const { n, dist, taille, h } of anneaux) {
    const depart = alea.entre(0, 6.283);
    for (let i = 0; i < n; i++) {
      const a = depart + ((i + alea.entre(-0.25, 0.25)) / n) * Math.PI * 2;
      const q = dist * alea.entre(0.86, 1.1);
      const r = d.r * taille * alea.entre(0.8, 1.22);
      const nx = Math.cos(a) * q * 1.2;
      const ny = Math.sin(a) * q * 1.2;
      res.push(creerTouffe(d.x + Math.cos(a) * q * d.r, d.y + Math.sin(a) * q * d.r, r, d.h + h * 0.4 + alea.entre(0, 0.1), nx, ny, dent, alea.entre(1, 9999)));
    }
  }
  return res;
}

export function creerFeuillage(domes: readonly Dome[], graine: number, o: { dent?: number; branches?: number; festons?: number; cycle?: Cycle } = {}): Feuillage {
  const alea = creerAlea(graine + 0.5);
  const dent = o.dent ?? 0.13;
  const fond: Touffe[] = [];
  let rayon = 0;
  for (const d of domes) {
    rayon = Math.max(rayon, Math.hypot(d.x, d.y) + d.r * 1.12);
    // Cœur sombre sous chaque dôme : bouche les trous entre les touffes.
    fond.push(creerTouffe(d.x, d.y, d.r * 0.8, -1, 0, 0, dent, alea.entre(1, 9999)));
  }
  // Le cœur relie aussi les dômes entre eux.
  if (domes.length > 1) fond.push(creerTouffe(0, 0, rayon * 0.55, -1, 0, 0, dent, graine + 3));
  return {
    graine,
    rayon,
    dent,
    ...(o.cycle ? { cycle: o.cycle } : {}),
    fond,
    masses: [...domes]
      .sort((a, b) => a.h - b.h)
      .map((dome, i) => ({
        touffes: touffesDuDome(dome, alea, dent),
        volume: { dome, jour: boule(dome.r * 1.02, dent * 1.15, graine + i * 7 + 1, 0.22), sommet: boule(dome.r * 0.36, dent, graine + i * 7 + 2, 0.45) },
      })),
    branches: Array.from({ length: o.branches ?? 0 }, (_, i) => {
      const a = ((i + alea.entre(-0.2, 0.2)) / (o.branches ?? 1)) * 6.283 + graine;
      const l = rayon * alea.entre(0.6, 0.8);
      return Array.from({ length: 7 }, (_, k) => {
        const t = k / 6;
        const b = a + bruit1(t * 3 + i * 9, graine) * 0.35 * t;
        return { x: Math.cos(b) * l * t, y: Math.sin(b) * l * t };
      });
    }),
    festons: creerFestons(alea, rayon * 0.92, o.festons ?? Math.round(rayon * rayon * 9), dent),
  };
}

function creerFestons(alea: Alea, rayon: number, nb: number, dent: number): Vec[][] {
  return Array.from({ length: nb }, () => {
    const a = alea.entre(0, 6.283);
    const d = Math.sqrt(alea.suivant()) * rayon;
    return unFeston(alea, Math.cos(a) * d, Math.sin(a) * d, dent);
  });
}

/** Deux ou trois petites feuilles arrondies côte à côte, ouvertes vers le haut-gauche. */
export function unFeston(alea: Alea, x: number, y: number, dent: number): Vec[] {
  const n = alea.entier(2, 3);
  const pts: Vec[] = [];
  const o = alea.entre(-0.9, 0.9);
  const c = Math.cos(o);
  const s = Math.sin(o);
  const l = dent * alea.entre(0.75, 1.1);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k <= 4; k++) {
      const u = (i + k / 4 - n / 2) * l;
      const v = Math.sqrt(Math.sin((k / 4) * Math.PI)) * l * 0.55 - Math.abs(i + k / 4 - n / 2) * l * 0.35;
      pts.push({ x: x + u * c - v * s, y: y + u * s + v * c });
    }
  }
  return pts;
}

// ---------------------------------------------------------------- Couleurs

const versTeintes = (t: TeintesFeuillage, v: TeintesFeuillage, k: number): TeintesFeuillage =>
  k <= 0.002 ? t : { creux: melanger(t.creux, v.creux, k), base: melanger(t.base, v.base, k), clair: melanger(t.clair, v.clair, k) };

/** Point unique où la saison agit sur les teintes. `t` null = été : teintes rendues telles quelles. */
export function teintesDeSaison(teintes: TeintesFeuillage, t: Etat | null, cycle: Cycle = PERSISTANT, graine = 1): TeintesFeuillage {
  if (!t) return teintes;
  // Des feuilles qui vont tomber gardent leur couleur d'automne ; celles qui percent ont déjà celle du printemps.
  const [p, e, a, h] = [t.p, t.e, t.a, t.h].map((w, i) => w * Math.max(0.02, cycle.densite[i]!)) as [number, number, number, number];
  const s = p + e + a + h;
  const roux = cycle.automne[Math.floor(hacher(graine, 821) * cycle.automne.length)]!;
  let res = versTeintes(teintes, cycle.printemps, (p / s) * cycle.force[0]);
  const k = a / s;
  res = versTeintes(res, roux, k * cycle.force[2]);
  // Du vert au roux en passant par le jaune : un mélange direct serait brun et terne.
  res = versTeintes(res, JAUNIE, 1.8 * k * (1 - k) * cycle.force[2] ** 2);
  return versTeintes(res, cycle.hiver, (h / s) * cycle.force[3]);
}

/**
 * La nuit multiplie tout par du bleu : un feuillage vert s'y éteint, un feuillage bleu ou violet y brillerait.
 * Plus la teinte est bleue, plus on la rapproche donc d'un ardoise sombre.
 */
export function teintesDeNuit(t: TeintesFeuillage, nuit: number): TeintesFeuillage {
  if (nuit <= 0.004) return t;
  const [r, v, b] = lireCouleur(t.base);
  const bleu = Math.max(0, Math.min(1, (2.6 * (b - Math.max(r, v))) / Math.max(1, b)));
  if (!bleu) return t;
  const eteindre = (c: string): string => melanger(c, '#26414a', 0.5 * bleu * nuit);
  return { creux: eteindre(t.creux), base: eteindre(t.base), clair: eteindre(t.clair) };
}

/** Complète une teinte choisie par le joueur en creux et en clair. */
export function teintesDepuis(base: string): TeintesFeuillage {
  return { base, creux: melanger(base, '#0b2238', 0.62), clair: melanger(base, '#f2ec8a', 0.5) };
}

export function varierTeintes(t: TeintesFeuillage, graine: number, force = 0.09): TeintesFeuillage {
  const v = (c: string): string => varierDe(c, hacher(graine, 51), hacher(graine, 52), force);
  return { creux: v(t.creux), base: v(t.base), clair: v(t.clair) };
}

/** 0 = creux, 0.5 = ton moyen, 1 = pleine lumière. */
export function ton(t: TeintesFeuillage, k: number): string {
  const q = Math.max(0, Math.min(1, k));
  return q < 0.5 ? melanger(t.creux, t.base, q * 2) : melanger(t.base, t.clair, q * 2 - 1);
}

// ---------------------------------------------------------------- Peinture

const chemins = new WeakMap<readonly Vec[], Path2D>();

/** Chemin préparé une seule fois par forme. */
function chemin(pts: readonly Vec[]): Path2D {
  let c = chemins.get(pts);
  if (!c) {
    c = new Path2D();
    pts.forEach((p, i) => (i ? c!.lineTo(p.x, p.y) : c!.moveTo(p.x, p.y)));
    c.closePath();
    chemins.set(pts, c);
  }
  return c;
}

const reunions = new WeakMap<object, Path2D>();

/** Réunion des touffes, préparée une seule fois par `cle`. */
function reunir(cle: object, touffes: () => readonly Touffe[]): Path2D {
  let c = reunions.get(cle);
  if (!c) {
    c = new Path2D();
    for (const t of touffes()) c.addPath(chemin(t.corps), new DOMMatrix([1, 0, 0, 1, t.x, t.y]));
    reunions.set(cle, c);
  }
  return c;
}

const reunion = (f: Feuillage): Path2D => reunir(f, () => [...f.fond, ...f.masses.flatMap((m) => m.touffes)]);

const lignes = (ctx: Ctx, liste: readonly Vec[][]): void => {
  ctx.beginPath();
  for (const pts of liste) pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
};

const a = (ctx: Ctx, x: number, y: number, pts: readonly Vec[], couleur: string): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = couleur;
  ctx.fill(chemin(pts));
  ctx.restore();
};

/** Part du feuillage présente, pour cette plante. */
export const densiteDe = (f: Feuillage, t: Etat | null): number => (t && f.cycle ? fondre(t, f.cycle.densite) : 1);

const allegees = new WeakMap<Feuillage, { part: number; f: Feuillage }>();

/** Le même feuillage dont il ne reste qu'une part : chaque touffe rétrécit à son tour, puis disparaît. */
function clairsemer(f: Feuillage, part: number): Feuillage {
  const q = Math.round(part * 128) / 128;
  if (q >= 1) return f;
  const deja = allegees.get(f);
  if (deja?.part === q) return deja.f;
  const m = (pts: Vec[], k: number): Vec[] => pts.map((p) => ({ x: p.x * k, y: p.y * k }));
  const reduire = (t: Touffe, k: number): Touffe[] => {
    if (k >= 0.999) return [t];
    if (k <= 0.06) return [];
    return [{ ...t, r: t.r * k, corps: m(t.corps, k), clair: m(t.clair, k), reflet: m(t.reflet, k) }];
  };
  // Une touffe ne se rétracte pas en boule : elle se défait en bouquets de quelques feuilles, d'abord cachés sous elle.
  const effeuiller = (t: Touffe, k: number): Touffe[] => {
    if (k >= 0.999 || k <= 0.01) return reduire(t, k);
    const simple = t.reflet.filter((_, i) => i % 4 !== 1); // si petits, un bord allégé suffit
    const bouquets = Array.from({ length: 6 }, (_, i): Touffe[] => {
      const a = t.v * 40 + i * 2.4;
      const d = t.r * (0.18 + 0.5 * hacher(t.v, i, 831));
      const s = pousse(Math.min(1, k * 1.5), hacher(t.v, i, 832), 0.5) * (0.62 + 0.34 * hacher(t.v, i, 833));
      if (s < 0.1) return [];
      return [{ ...t, x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d, r: t.r * 0.42 * s, v: (t.v * 5.3 + i * 0.37) % 1, corps: m(simple, s), clair: m(simple, s * 0.62), reflet: [] }];
    }).flat();
    return [...bouquets, ...reduire(t, Math.max(0, (k - 0.4) / 0.6))];
  };
  // Les hautes branches se dégarnissent un peu avant les basses.
  const garder = (t: Touffe): number => pousse(q, 0.12 + 0.88 * ((t.v * 13.7) % 1), 0.8);
  const coeur = pousse(Math.max(0, (q - 0.45) / 0.55), 0.3, 0.7);
  const res: Feuillage = {
    ...f,
    fond: f.fond.flatMap((t) => reduire(t, coeur)),
    masses: f.masses.map((m) => ({ ...m, touffes: m.touffes.flatMap((t) => effeuiller(t, garder(t))) })),
    festons: f.festons.filter((_, i) => hacher(i, f.graine, 822) < q * q),
    branches: [],
  };
  allegees.set(f, { part: q, f: res });
  return res;
}

const ramures = new WeakMap<Feuillage, Ramure>();

function ramureDe(f: Feuillage): Ramure {
  let r = ramures.get(f);
  if (!r) {
    const tetes = f.masses.flatMap((m) => (m.volume ? [m.volume.dome] : []));
    r = f.ramure ? f.ramure() : creerRamure(f.masses.flatMap((m) => m.touffes), tetes, f.rayon * 0.92, f.graine, f.ecorce ? { couleur: f.ecorce } : {});
    ramures.set(f, r);
  }
  return r;
}

/** Les branches restent cachées tant que la couronne est pleine : elles ne sortent qu'avec la vraie chute des feuilles. */
export const presenceRamure = (part: number): number => Math.max(0, Math.min(1, (0.86 - part) / 0.36));

export function peindreFeuillage(ctx: Ctx, env: Env, entier: Feuillage, teintes: TeintesFeuillage, o: { ep?: number; relief?: number } = {}): void {
  const general = etatDe(env);
  const saison = general && etatPropre(general, entier.graine);
  const part = densiteDe(entier, saison);
  const f = saison ? clairsemer(entier, part) : entier;
  const caduc = saison && entier.cycle && entier.cycle.densite[3] < 0.2;
  if (caduc) peindreRamure(ctx, env, ramureDe(entier), presenceRamure(part), saison.neige, entier.graine);
  if (saison && !f.fond.length && !f.masses.some((m) => m.touffes.length)) return;
  const neige = saison?.neige ?? 0;
  const t = teintesDeNuit(teintesDeSaison(teintes, saison, entier.cycle, entier.graine), env.nuit);
  const L = versLumiere(ctx);
  const ep = Math.max((o.ep ?? TRAIT.fort) * (saison ? 0.45 + 0.55 * part : 1), 1 / env.pxParM);
  const relief = o.relief ?? 1;
  const fin = env.pxParM > 25;
  const encre = assombrir(t.creux, 0.55);
  const tout = reunion(f);
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';

  // Contour d'encre, plus gras du côté de l'ombre.
  ctx.strokeStyle = encre;
  ctx.lineWidth = ep * 1.5;
  ctx.stroke(tout);
  ctx.save();
  ctx.translate(-L.x * ep * 0.45, -L.y * ep * 0.45);
  ctx.stroke(tout);
  ctx.restore();

  ctx.clip(tout);
  ctx.fillStyle = ton(t, 0.02);
  ctx.fill(tout);

  if (f.branches.length) peindreBranches(ctx, f, encre, L);
  else for (const q of f.fond) a(ctx, q.x, q.y, q.corps, ton(t, 0.08));

  for (const m of f.masses) {
    for (const q of m.touffes) {
      const face = q.nx * L.x + q.ny * L.y;
      const k = 0.33 + 0.36 * face + 0.16 * q.h + (q.v - 0.5) * 0.12;
      // Ombre franche sur les touffes du dessous.
      a(ctx, q.x - L.x * q.r * 0.2, q.y - L.y * q.r * 0.2, q.corps, alpha(ton(t, 0), 0.5));
      a(ctx, q.x, q.y, q.corps, ton(t, k));
      if (fin) {
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.strokeStyle = alpha(encre, 0.5);
        ctx.lineWidth = TRAIT.detail * 1.3;
        ctx.stroke(chemin(q.corps));
        ctx.restore();
      }
      a(ctx, q.x + L.x * q.r * 0.17, q.y + L.y * q.r * 0.17, q.clair, ton(t, k + 0.13));
      if (k > 0.36) a(ctx, q.x + L.x * q.r * 0.34, q.y + L.y * q.r * 0.34, q.reflet, ton(t, k + 0.27));
      if (neige > 0.002) enneigerTouffe(ctx, q, neige, k, L, env.nuit);
    }
    if (m.volume) ombrerMasse(ctx, m, m.volume, t, L, relief);
  }

  if (fin) {
    ctx.lineWidth = TRAIT.detail * 1.15;
    ctx.strokeStyle = alpha(encre, 0.4);
    lignes(ctx, f.festons);
  }
  if (f.masses[0]?.volume) {
    const rond = ovale(0, 0, f.rayon * 1.05, f.rayon * 1.05, 1, 0);
    bomber(ctx, rond, 0.26 * relief);
    voilePeint(ctx, rond, { graine: f.graine, force: 0.2, taille: Math.max(1, f.rayon), sombre: t.creux, clair: t.clair });
  }
  ctx.restore();
}

/** Calotte de neige sur une touffe : chacune blanchit à son heure, de son sommet éclairé vers ses bords. */
function enneigerTouffe(ctx: Ctx, q: Touffe, neige: number, k: number, L: Vec, nuit: number): void {
  const s = pousse(neige, (q.v * 7.3) % 1, 0.6);
  if (s <= 0.02) return;
  const calotte = (forme: readonly Vec[], e: number, d: number, couleur: string): void => {
    ctx.save();
    ctx.translate(q.x + L.x * q.r * d, q.y + L.y * q.r * d);
    ctx.scale(e, e);
    ctx.fillStyle = couleur;
    ctx.fill(chemin(forme));
    ctx.restore();
  };
  calotte(q.clair, 1.2 * s, 0.13, blanc(0.12 + k * 0.7, nuit));
  calotte(q.clair, 0.92 * s, 0.24, blanc(0.42 + k * 0.75, nuit));
}

/** Une seule limite d'ombre nette, découpée en feuilles, sur toute une boule ; puis un reflet au sommet. */
function ombrerMasse(ctx: Ctx, m: Masse, v: NonNullable<Masse['volume']>, t: TeintesFeuillage, L: Vec, relief: number): void {
  const { dome, jour, sommet } = v;
  const { x, y, r } = dome;
  ctx.save();
  ctx.clip(reunir(m, () => m.touffes));
  const ombre = new Path2D();
  ombre.rect(x - r * 2, y - r * 2, r * 4, r * 4);
  ombre.addPath(chemin(jour), new DOMMatrix([1, 0, 0, 1, x + L.x * r * 0.42, y + L.y * r * 0.42]));
  ctx.fillStyle = alpha(ton(t, 0), 0.4 * relief);
  ctx.fill(ombre, 'evenodd');
  a(ctx, x + L.x * r * 0.36, y + L.y * r * 0.36, sommet, alpha(ton(t, 1), 0.32 * relief));
  ctx.restore();
}

/** Branches dans la pénombre, visibles entre les masses. Elles s'affinent en s'éloignant du tronc. */
function peindreBranches(ctx: Ctx, f: Feuillage, encre: string, L: Vec): void {
  const R = f.rayon;
  const passe = (ep: number, couleur: string, dx = 0, dy = 0): void => {
    ctx.strokeStyle = ctx.fillStyle = couleur;
    for (const b of f.branches) {
      for (let i = 1; i < b.length; i++) {
        ctx.lineWidth = Math.max(R * 0.012, ep * (1 - (i / b.length) * 0.75));
        ctx.beginPath();
        ctx.moveTo(b[i - 1]!.x + dx, b[i - 1]!.y + dy);
        ctx.lineTo(b[i]!.x + dx, b[i]!.y + dy);
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(dx, dy, ep * 0.85, 0, 7);
    ctx.fill();
  };
  passe(R * 0.12, encre);
  passe(R * 0.085, assombrir(PALETTE.bois, 0.55));
  // Au fond de l'ombre, le bois ne prend presque pas la lumière : claires, les branches feraient une étoile.
  passe(R * 0.035, assombrir(PALETTE.bois, 0.36), L.x * R * 0.018, L.y * R * 0.018);
}

/**
 * Contexte qui ENREGISTRE les ombres au lieu de les peindre (le moteur du jeu les rejoue sur la carte graphique) :
 * il reçoit la silhouette à balayer d'un bloc. Un contexte de canevas ordinaire n'a pas cette méthode.
 */
export interface BalayeurFeuillage {
  balayerFeuillage(b: { feuillage: Feuillage; bas: number; haut: number; pointe: number; pas: number }): void;
}

/** Silhouette du feuillage entier, autour de (0, 0). */
export const silhouetteFeuillage = (f: Feuillage): Path2D => reunion(f);

/** Ombre au sol découpée en feuilles, du bas au haut de la couronne. `pointe` : rétrécissement au sommet (0 pour une haie). */
export function ombreFeuillage(ctx: Ctx, entier: Feuillage, bas: number, haut: number, env: Env, pointe = 0.3): void {
  const general = etatDe(env);
  const saison = general && etatPropre(general, entier.graine);
  const part = densiteDe(entier, saison);
  const f = saison ? clairsemer(entier, part) : entier;
  if (part < 0.86 && entier.cycle && entier.cycle.densite[3] < 0.2) ombreRamure(ctx, ramureDe(entier), bas, haut, env);
  if (saison && !f.fond.length && !f.masses.some((m) => m.touffes.length)) return;
  const balayeur = ctx as Partial<BalayeurFeuillage>;
  if (balayeur.balayerFeuillage) {
    balayeur.balayerFeuillage({ feuillage: f, bas, haut, pointe, pas: f.dent * 2.5 });
    return;
  }
  const tout = reunion(f);
  const l = Math.hypot(env.ombre.dx, env.ombre.dy) * (haut - bas);
  const n = Math.max(1, Math.ceil(l / (f.dent * 2.5)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const h = bas + (haut - bas) * t;
    // Le sommet est plus étroit que le ventre de la couronne.
    const e = 1 - pointe * t * t;
    ctx.save();
    ctx.translate(env.ombre.dx * h, env.ombre.dy * h);
    ctx.scale(e, e);
    ctx.fill(tout);
    ctx.restore();
  }
}
