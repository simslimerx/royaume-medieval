import { MURS } from '../../donnees/materiaux';
import { boiteMaison } from '../../modele/etat';
import { type PlanMaison, type SegmentMur, placerOuvertures, segmentsMur } from '../../modele/plan';
import type { Lumiere, Vec } from '../../rendu/contrat';
import { type LumierePosee, distanceAuBord } from './lumieres-gl';
import { contient, versMonde } from './placement';

/**
 * Ce qu'une lumière voit. Un mur l'arrête ; un muret et des poteaux, non ; une porte la laisse passer autant qu'elle est ouverte ; une
 * fenêtre l'arrête (la lueur qui en sort est peinte avec la maison). Le mur touché est éclairé sur toute son épaisseur, jamais ce
 * qu'il cache. Géométrie pure, dans le monde.
 */

/** Un morceau de mur plein, ou une porte. */
export interface Obstacle {
  a: Vec;
  b: Vec;
  /** Demi-épaisseur (m) : la lumière entre dans le mur jusqu'à sa face cachée. */
  e: number;
  /** De combien chaque face dépasse le bout `a`, puis le bout `b` (m) : [du côté de la normale, de l'autre]. À un coin aigu, les faces de dehors se rejoignent plus loin. */
  plus?: readonly [a: readonly [number, number], b: readonly [number, number]];
  /** Porte, et sa maison : ne compte que si elle est fermée, ou pour dire ce qui passe par elle. */
  porte?: { id: string; maison: string; /** Passage sans battant. */ libre?: true };
}
/** De combien une porte est ouverte, 0..1. */
export type Battant = (maison: string, porte: string) => number;

/** Au-delà de sa portée, une flamme qui vacille va un peu plus loin : comme `porteeDe`. */
const DE_PLUS = 1.26;
/** Un angle minuscule de part et d'autre de chaque coin : ce qui passe juste à côté continue. */
const FIN = 1e-5;
const RIEN = 1e-9;

const arrete = (s: SegmentMur): boolean => s.genre !== 'muret' && s.genre !== 'poteaux';
const demiEpaisseur = (s: SegmentMur): number => { const m = MURS[s.mur]; return (m ? (s.type === 'cloison' ? m.epaisseurCloison : m.epaisseur) : 0.2) / 2; };

const connus = new WeakMap<PlanMaison, readonly Obstacle[]>();
/** Les murs d'une maison, ou des murs libres, coupés à chaque porte. Gardés en mémoire : un plan ne change jamais. */
export function obstaclesDe(plan: PlanMaison): readonly Obstacle[] {
  let r = connus.get(plan);
  if (r) return r;
  const segments = segmentsMur(plan);
  const portes = placerOuvertures(plan, segments).filter((o) => o.ouverture.type === 'porte');
  const pleins = segments.filter(arrete);
  /** Au bout `c` du mur `s`, qui part de là vers `u` : de combien prolonger sa face du côté (ux, uy) tourné d'un quart, puis l'autre. */
  const prolonger = (s: SegmentMur, c: Vec, u: Vec): [number, number] => {
    const e = demiEpaisseur(s);
    const res: [number, number] = [e, e];
    for (const q of pleins) for (const [p, loin] of [[q.a, q.b], [q.b, q.a]] as const) {
      if (q === s || Math.hypot(p.x - c.x, p.y - c.y) > 1e-3) continue;
      const l = Math.hypot(loin.x - p.x, loin.y - p.y) || 1;
      const [cos, sin] = [(u.x * (loin.x - p.x) + u.y * (loin.y - p.y)) / l, (u.x * (loin.y - p.y) - u.y * (loin.x - p.x)) / l];
      if (Math.abs(sin) < 0.02) continue;
      // Là où sa face de dehors croise celle de l'autre mur.
      const cote = sin > 0 ? 1 : 0;
      res[cote] = Math.max(res[cote], Math.min(20 * e, (demiEpaisseur(q) + e * cos) / Math.abs(sin)));
    }
    return res;
  };
  r = pleins.flatMap((s): Obstacle[] => {
    const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    if (l < 1e-6) return [];
    const e = demiEpaisseur(s);
    const [ux, uy] = [(s.b.x - s.a.x) / l, (s.b.y - s.a.y) / l];
    const de = (t: number): Vec => versMonde(plan, { x: s.a.x + ux * t, y: s.a.y + uy * t });
    const res: Obstacle[] = [];
    // Un mur dépasse son dernier coin : deux murs qui se rejoignent ne laissent aucun jour.
    const debut = prolonger(s, s.a, { x: ux, y: uy });
    const [f1, f0] = prolonger(s, s.b, { x: -ux, y: -uy });
    const RAS = [0, 0] as const;
    let t = 0;
    for (const o of portes.filter((p) => p.segment === s).sort((p, q) => p.s - q.s)) {
      const [d, f] = [o.s - o.largeur / 2, o.s + o.largeur / 2];
      if (d - t > 1e-3) res.push({ a: de(t), b: de(d), e, ...(t === 0 && { plus: [debut, RAS] as const }) });
      res.push({ a: de(d), b: de(f), e, porte: { id: o.ouverture.id, maison: plan.id, ...(o.ouverture.libre && { libre: true as const }) } });
      t = f;
    }
    res.push({ a: de(t), b: de(l), e, plus: [t === 0 ? debut : RAS, [f0, f1]] });
    return res;
  });
  connus.set(plan, r);
  return r;
}

const boiteLoin = (m: PlanMaison, p: Vec, portee: number): boolean => { const b = boiteMaison(m); return b.x0 > p.x + portee || b.x1 < p.x - portee || b.y0 > p.y + portee || b.y1 < p.y - portee; };
/** Les obstacles à portée de cette lumière. `plans` : ceux qui ont leurs murs debout. */
export function obstaclesPres(plans: readonly PlanMaison[], p: Vec, portee: number): Obstacle[] {
  const touche = (x0: number, y0: number, x1: number, y1: number): boolean => x0 <= p.x + portee && x1 >= p.x - portee && y0 <= p.y + portee && y1 >= p.y - portee;
  return plans.flatMap((m) => {
    return boiteLoin(m, p, portee + 0.5) ? [] : obstaclesDe(m).filter((o) => { const k = Math.max(o.e, ...(o.plus?.flat() ?? [])); return touche(Math.min(o.a.x, o.b.x) - k, Math.min(o.a.y, o.b.y) - k, Math.max(o.a.x, o.b.x) + k, Math.max(o.a.y, o.b.y) + k); });
  });
}

export interface Regard {
  /** Ce qu'elle éclaire sans passer aucune porte : un tour en étoile autour d'elle. */
  vue: Vec[];
  /** Ce qu'elle éclaire au-delà de portes ouvertes, et les maisons dont elle a passé une porte. */
  passages: { tour: Vec[]; maisons: readonly string[] }[];
  /** Ce qu'un toit fermé cache, au-dessus d'elle, dans ce qu'elle voit. */
  trou?: Vec[];
}

const HUIT = Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4; return [Math.cos(a) / Math.cos(Math.PI / 8), Math.sin(a) / Math.cos(Math.PI / 8)] as const; });

type Trait = readonly [ax: number, ay: number, bx: number, by: number, porte: string | null];
/** Le mur vu d'ici : sa face cachée. C'est elle qui arrête. */
const faceCachee = ({ a, b, e, plus }: Obstacle, p: Vec): [Vec, Vec] => {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [nx, ny] = [-(b.y - a.y) / l, (b.x - a.x) / l];
  const cote = (p.x - a.x) * nx + (p.y - a.y) * ny > 0 ? -e : e;
  const k = cote > 0 ? 0 : 1;
  const [pa, pb] = [(plus?.[0][k] ?? 0) / l, (plus?.[1][k] ?? 0) / l];
  return [{ x: a.x + nx * cote - (b.x - a.x) * pa, y: a.y + ny * cote - (b.y - a.y) * pa }, { x: b.x + nx * cote + (b.x - a.x) * pb, y: b.y + ny * cote + (b.y - a.y) * pb }];
};

/** Les deux bouts du mur, de part et d'autre d'une porte : la lumière qui passe la baie ne repart pas dans son épaisseur. */
const jambages = ({ a, b, e }: Obstacle): Trait[] => {
  if (!e) return [];
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [nx, ny] = [(-(b.y - a.y) / l) * e, ((b.x - a.x) / l) * e];
  return [a, b].map((c): Trait => [c.x - nx, c.y - ny, c.x + nx, c.y + ny, null]);
};

/**
 * Ce que voit une lumière. Null : rien ne l'arrête, et elle reste telle quelle. `dans` : elle ne sort pas de cette découpe (une lueur
 * de fenêtre), qui doit la contenir. `toits` : elle pend sous ces toits fermés, et n'éclaire qu'au-delà.
 */
export function regarder(p: Vec, portee: number, obstacles: readonly Obstacle[], ouverte: Battant, dans?: readonly Vec[], toits: readonly (readonly Vec[])[] = []): Regard | null {
  const traits: Trait[] = [];
  for (const o of obstacles) {
    const [a, b] = faceCachee(o, p);
    const k = !o.porte ? 0 : o.porte.libre ? 1 : Math.max(0, Math.min(1, ouverte(o.porte.maison, o.porte.id)));
    if (k <= 0.01) { traits.push([a.x, a.y, b.x, b.y, null]); continue; }
    for (const q of jambages(o)) traits.push(q);
    // Entrouverte, elle ne laisse passer qu'un filet, au milieu.
    const en = (t: number): [number, number] => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
    const j = (1 - k) / 2;
    if (j > 0.01) traits.push([a.x, a.y, ...en(j), null], [...en(1 - j), b.x, b.y, null]);
    traits.push([...en(j), ...en(1 - j), o.porte!.maison]);
  }
  // Huit côtés autour de sa portée : un sixième de moins à peindre qu'un carré.
  const bords = dans ?? HUIT.map(([x, y]) => ({ x: p.x + x * portee, y: p.y + y * portee }));
  // Un mur hors de portée ne compte pas : la plupart des lampes n'en ont aucun, et gardent leur rond entier.
  const pres = traits.filter(([ax, ay, bx, by]) => distanceAuTrait(p, ax, ay, bx, by) < portee);
  if (!pres.length) return null;
  const cadre = bords.map((a, i): Trait => { const b = bords[(i + 1) % bords.length]!; return [a.x, a.y, b.x, b.y, null]; });

  const angles: number[] = [];
  const viser = (x: number, y: number): void => { const a = Math.atan2(y - p.y, x - p.x); angles.push(a - FIN, a, a + FIN); };
  for (const [ax, ay, bx, by] of pres) { viser(ax, ay); viser(bx, by); }
  for (const b of bords) viser(b.x, b.y);
  const egouts = toits.flatMap((t) => t.map((a, i): Trait => { const b = t[(i + 1) % t.length]!; viser(a.x, a.y); return [a.x, a.y, b.x, b.y, null]; }));
  const tous = [...pres, ...cadre];
  for (let i = 0; i < pres.length; i++) for (let j = i + 1; j < tous.length; j++) { const q = croisement(pres[i]!, tous[j]!); if (q) viser(q.x, q.y); }
  const tries = angles.map((a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a)).sort((a, b) => a - b).filter((a, i, l) => !i || a - l[i - 1]! > FIN / 50);

  let arretee = false;
  const rayons = tries.map((angle) => {
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    let bout = Infinity;
    for (const t of cadre) bout = Math.min(bout, atteinte(p, dx, dy, t));
    if (bout === Infinity) bout = 0;
    let mur = bout;
    let porte = bout;
    for (const t of pres) { const d = atteinte(p, dx, dy, t); if (t[4] === null) mur = Math.min(mur, d); else porte = Math.min(porte, d); }
    const sans = Math.min(mur, porte);
    if (sans < bout - 0.01) arretee = true;
    const maisons = mur > porte + 1e-6 ? [...new Set(pres.flatMap((t) => (t[4] !== null && atteinte(p, dx, dy, t) < mur ? [t[4]] : [])))].sort() : [];
    return { dx, dy, sans, avec: mur, maisons, cle: maisons.join() };
  });
  if (!arretee) return null;
  const en = (r: { dx: number; dy: number }, d: number): Vec => ({ x: p.x + r.dx * d, y: p.y + r.dy * d });
  const vue = simplifier(rayons.map((r) => en(r, r.sans)));
  const passages: Regard['passages'] = [];
  // On part d'un rayon qui ne passe aucune porte : aucun faisceau n'est coupé en deux par le tour du cadran.
  const debut = Math.max(0, rayons.findIndex((r, i) => r.cle !== rayons[(i - 1 + rayons.length) % rayons.length]!.cle));
  for (let i = 0; i < rayons.length;) {
    const r = rayons[(debut + i) % rayons.length]!;
    let n = 1;
    while (i + n < rayons.length && rayons[(debut + i + n) % rayons.length]!.cle === r.cle) n++;
    if (r.cle) {
      const l = Array.from({ length: n }, (_, k) => rayons[(debut + i + k) % rayons.length]!);
      const tour = simplifier([...l.map((q) => en(q, q.avec)), ...[...l].reverse().map((q) => en(q, q.sans))]);
      if (tour.length > 2) passages.push({ tour, maisons: r.maisons });
    }
    i += n;
  }
  if (!egouts.length) return { vue, passages };
  // Un rien de moins que ce qu'elle voit : le trou ne touche jamais le tour.
  const sortie = (r: { dx: number; dy: number; sans: number }): number => Math.min(r.sans - 0.01, Math.max(0.01, ...egouts.map((t) => atteinte(p, r.dx, r.dy, t)).filter((d) => d < Infinity)));
  return { vue, passages: [], trou: simplifier(rayons.map((r) => en(r, sortie(r)))) };
}

/** Où ce rayon touche ce trait ; Infinity s'il le manque. */
function atteinte(p: Vec, dx: number, dy: number, [ax, ay, bx, by]: Trait): number {
  const [ex, ey] = [bx - ax, by - ay];
  const det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-12) return Infinity;
  const t = ((ax - p.x) * ey - (ay - p.y) * ex) / det;
  const s = ((ax - p.x) * dy - (ay - p.y) * dx) / det;
  return t < 0 || s < -RIEN || s > 1 + RIEN ? Infinity : t;
}
function distanceAuTrait(p: Vec, ax: number, ay: number, bx: number, by: number): number {
  const [vx, vy] = [bx - ax, by - ay];
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.y - ay) * vy) / l2)) : 0;
  return Math.hypot(ax + vx * t - p.x, ay + vy * t - p.y);
}
function croisement([ax, ay, bx, by]: Trait, [cx, cy, dx, dy]: Trait): Vec | null {
  const [ux, uy, vx, vy] = [bx - ax, by - ay, dx - cx, dy - cy];
  const det = ux * vy - uy * vx;
  if (Math.abs(det) < 1e-12) return null;
  const t = ((cx - ax) * vy - (cy - ay) * vx) / det;
  const s = ((cx - ax) * uy - (cy - ay) * ux) / det;
  return t < 0 || t > 1 || s < 0 || s > 1 ? null : { x: ax + ux * t, y: ay + uy * t };
}
/** Le même tour, sans les points en double ni ceux qui sont sur une ligne droite (au millimètre). */
function simplifier(tour: readonly Vec[]): Vec[] {
  const l: Vec[] = [];
  for (const q of tour) { const d = l[l.length - 1]; if (!d || Math.hypot(d.x - q.x, d.y - q.y) > 1e-3) l.push(q); }
  while (l.length > 1 && Math.hypot(l[0]!.x - l[l.length - 1]!.x, l[0]!.y - l[l.length - 1]!.y) <= 1e-3) l.pop();
  for (let i = 0; i < l.length && l.length > 3;) {
    const [a, b, c] = [l[(i - 1 + l.length) % l.length]!, l[i]!, l[(i + 1) % l.length]!];
    if (distanceAuTrait(b, a.x, a.y, c.x, c.y) < 1e-3) l.splice(i, 1); else i++;
  }
  return l;
}

/** Ce qu'il faut savoir des murs pour couper les lumières d'une scène. */
export interface Murs {
  plans: readonly PlanMaison[];
  ouverte: Battant;
  /** Opacité du toit de cette maison, 0..1 : sous un toit fermé, rien ne se voit de ce qui passe par sa porte. */
  toit: (maison: string) => number;
  /** Ce que couvre son toit : une lampe du dehors éclaire le sol jusqu'à l'égout, elle ne monte pas dessus. */
  egouts?: (plan: PlanMaison) => readonly (readonly Vec[])[];
  /** Ce qui arrête aussi la lumière, sans être un mur. */
  ecrans?: readonly Obstacle[];
}

/** Le bord des toits fermés alentour, sauf ceux sous lesquels elle est : on le passe comme une porte, et rien ne se voit au-delà. */
function egoutsPres(murs: Murs, p: Vec, portee: number): Obstacle[] {
  const { egouts } = murs;
  if (!egouts) return [];
  return murs.plans.flatMap((m) => {
    if (murs.toit(m.id) <= 0.003 || boiteLoin(m, p, portee + 1)) return [];
    return egouts(m).flatMap((t) => (contient(t, p) ? [] : t.map((a, i): Obstacle => ({ a, b: t[(i + 1) % t.length]!, e: 0, porte: { id: '', maison: m.id, libre: true } }))));
  });
}

/**
 * La même lumière, arrêtée par les murs : elle seule si aucun ne la gêne, sinon ce qu'elle voit, et ce qui passe par les portes.
 * `dehors` : une lampe du dehors garde ses couleurs pâles, même découpée.
 */
export function couper(q: LumierePosee, murs: Murs): LumierePosee[] {
  const { l } = q;
  if (l.remplit || !(l.rayon > 0)) return [q];
  const portee = l.rayon * DE_PLUS;
  // Une découpe donnée d'avance (la lueur d'une fenêtre) ne se recoupe que si la lampe est dedans.
  if (l.decoupe && distanceAuBord(l.decoupe, l) < 0) return [q];
  const r = regarder(l, portee, [...obstaclesPres(murs.plans, l, portee), ...(murs.ecrans ?? []), ...(q.trous ? [] : egoutsPres(murs, l, portee))], murs.ouverte, l.decoupe, q.trous);
  if (!r) return [q];
  if (r.trou) return [{ ...q, dehors: true, l: { ...l, decoupe: r.vue }, trous: [r.trou] }];
  const dehors = !q.piece && !(l.decoupe && l.scintille) && { dehors: true as const };
  return [
    { ...q, ...dehors, l: { ...l, decoupe: r.vue }, etoile: true },
    ...r.passages.flatMap(({ tour, maisons }): LumierePosee[] => {
      const part = q.part * (1 - Math.max(0, ...maisons.map(murs.toit)));
      return part > 0.004 ? [{ ...q, ...dehors, part, l: { ...l, decoupe: tour } }] : [];
    }),
  ];
}

/** Ce qu'on voit de ce point à `r` mètres au plus, portes ouvertes comprises : des tours. Null : aucun mur ne gêne. */
export function voir(p: Vec, r: number, murs: Murs): Vec[][] | null {
  const q = regarder(p, r, obstaclesPres(murs.plans, p, r), murs.ouverte);
  return q && [q.vue, ...q.passages.filter((x) => x.maisons.every((m) => murs.toit(m) < 0.5)).map((x) => x.tour)];
}

/** Un meuble qui arrête la lumière (un paravent) : des traits dans son repère, posés à sa place. `e` : demi-épaisseur (m). */
export function ecransDe(pose: { x: number; y: number; angle: number }, traits: readonly (readonly [Vec, Vec])[], e = 0.03): Obstacle[] {
  return traits.map(([a, b]) => ({ a: versMonde(pose, a), b: versMonde(pose, b), e }));
}

/**
 * Un feu enfermé dans un corps, dont la lumière ne sort que par des ouvertures (un poêle) : une lumière par ouverture, coupée par les bords
 * de celle-ci. `demi` : la moitié de sa largeur et de sa profondeur ; `baie` : la moitié de la largeur d'une ouverture (m).
 */
export function feuParOuvertures(pose: { x: number; y: number; angle: number }, feu: Omit<Lumiere, 'x' | 'y' | 'decoupe'>, demi: Vec, baie: number, cotes: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3]): Lumiere[] {
  return cotes.map((c): Lumiere => {
    const [large, loin] = c % 2 ? [demi.y, demi.x] : [demi.x, demi.y];
    const b = Math.min(baie, large);
    const angle = pose.angle + (c * Math.PI) / 2;
    const de = (u: number, w: number): Vec => versMonde({ x: pose.x, y: pose.y, angle }, { x: u, y: w });
    // Le feu est au fond, un peu plus étroit que la baie : sa lumière s'ouvre en éventail dès la sortie.
    const fond = loin * 0.45;
    const portee = feu.rayon * DE_PLUS;
    const evase = b + ((portee - loin) * b) / (loin - fond);
    return { ...feu, ...de(0, loin + 0.01), decoupe: [de(-b, loin), de(-evase, portee), de(evase, portee), de(b, loin)] };
  });
}
