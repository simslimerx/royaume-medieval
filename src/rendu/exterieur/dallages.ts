import { type MateriauSol, SOLS } from '../../donnees/materiaux';
import { COTE_DALLE, type Dallage, type Masque } from '../../jeu/contrat';
import { bruit2, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, remplir } from '../encre';
import { type Boite, aire, boite, ovale } from '../formes';
import { dessinerRevetement } from '../maison/sols';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { lisiere } from '../textures';
import { biseau } from '../volume';
import { motifNeige, neigeSur } from './neige';
import { CORDE } from '../chantiers/outils';
import { filet } from '../meubles/outils';
import { fournir, piquet } from './au-metre';
import { type Etat, etatDe, pendant, verdure } from './saisons';

/**
 * Sol peint dehors : terrasse, cour pavée, parvis. Les matières sont celles des pièces, sans leur cadre.
 *
 * Tout est ancré sur le monde : ajouter une case ne fait bouger aucune pierre déjà posée, et la scène peut se peindre par
 * blocs. Les marches laissées par les cases deviennent des biais et des courbes (`adoucir`). La terre et le gravier se perdent dans l'herbe ;
 * les autres sols ont une bordure de pierre, de briques ou de planches.
 */
type Ctx = CanvasRenderingContext2D;

/** Bord d'un sol : `terre` sans bordure, sinon ce dont la bordure est faite. */
type Bord = 'terre' | 'pierre' | 'brique' | 'bois';
const BOIS: ReadonlySet<MateriauSol['texture']> = new Set(['planches', 'parquet', 'panneaux', 'marqueterie', 'marqueterie_doree']);
export const bordDe = (m: MateriauSol): Bord => (m.texture === 'terre' || m.texture === 'gravier' ? 'terre' : m.id === 'brique' ? 'brique' : BOIS.has(m.texture) ? 'bois' : 'pierre');
/** Largeur de la bordure, et longueur d'une de ses pièces (m). */
const RIVE: Record<Exclude<Bord, 'terre'>, { l: number; pas: number }> = { pierre: { l: 0.17, pas: 0.46 }, brique: { l: 0.2, pas: 0.115 }, bois: { l: 0.13, pas: 1.7 } };

const occupe = (m: Masque, x: number, y: number): boolean => {
  const l = m.lignes[y];
  if (!l) return false;
  for (let i = 0; i < l.length; i += 2) if (x >= l[i]! && x < l[i + 1]!) return true;
  return false;
};
const contientPoint = (m: Masque, p: Vec): boolean => occupe(m, Math.floor(p.x / COTE_DALLE), Math.floor(p.y / COTE_DALLE));

/** Case prise dans un carré plein de deux sur deux. Les autres sont le bout ou le corps d'un sentier. */
const epaisse = (m: Masque, x: number, y: number): boolean =>
  occupe(m, x, y) && [-1, 1].some((dx) => occupe(m, x + dx, y) && [-1, 1].some((dy) => occupe(m, x, y + dy) && occupe(m, x + dx, y + dy)));
/** Deux cases qui ne se touchent qu'en ce point : l'une au moins appartient-elle à un sentier ? */
const sentierEn = (m: Masque, { x, y }: Vec): boolean => [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]].some(([a, b]) => occupe(m, a!, b!) && !epaisse(m, a!, b!));

/**
 * Angles du bord, en cases, l'intérieur à droite. Un trou tourne dans l'autre sens. Deux cases qui se touchent par la pointe restent séparées,
 * sauf si `relie` dit que le sol passe de l'une à l'autre en ce point.
 */
export function contoursMasque(m: Pick<Masque, 'lignes'>, relie: (pointe: Vec) => boolean = () => false): Vec[][] {
  const plein = m as Masque;
  type Cote = { de: Vec; vers: Vec };
  const departs = new Map<string, Cote[]>();
  const poser = (x0: number, y0: number, x1: number, y1: number): void => {
    const cle = `${x0},${y0}`;
    const c = { de: { x: x0, y: y0 }, vers: { x: x1, y: y1 } };
    const l = departs.get(cle);
    if (l) l.push(c);
    else departs.set(cle, [c]);
  };
  m.lignes.forEach((ligne, y) => {
    for (let i = 0; i < ligne.length; i += 2) {
      const [a, b] = [ligne[i]!, ligne[i + 1]!];
      poser(a, y + 1, a, y);
      poser(b, y, b, y + 1);
      for (let x = a; x < b; x++) {
        if (!occupe(plein, x, y - 1)) poser(x, y, x + 1, y);
        if (!occupe(plein, x, y + 1)) poser(x + 1, y + 1, x, y + 1);
      }
    }
  });
  const res: Vec[][] = [];
  for (const liste of departs.values()) {
    while (liste.length) {
      const premier = liste.pop()!;
      const tour = [premier];
      for (let c = premier; ; ) {
        const suite = departs.get(`${c.vers.x},${c.vers.y}`);
        if (!suite?.length) break;
        const [dx, dy] = [c.vers.x - c.de.x, c.vers.y - c.de.y];
        // À une pointe commune, on serre à droite : on reste autour de la même case. À gauche, on passe à l'autre.
        const sens = suite.length > 1 && relie(c.vers) ? -1 : 1;
        const k = suite.length === 1 ? 0 : suite.findIndex((s) => (dx * (s.vers.y - s.de.y) - dy * (s.vers.x - s.de.x)) * sens > 0);
        c = suite.splice(Math.max(0, k), 1)[0]!;
        tour.push(c);
      }
      const angles = tour.filter((c, i) => {
        const p = tour[(i - 1 + tour.length) % tour.length]!;
        return (p.vers.x - p.de.x) * (c.vers.y - c.de.y) !== (p.vers.y - p.de.y) * (c.vers.x - c.de.x);
      }).map((c) => c.de);
      // Toujours le même départ, quelle que soit la case ajoutée ailleurs.
      const i0 = angles.reduce((m0, p, i) => (p.y < angles[m0]!.y || (p.y === angles[m0]!.y && p.x < angles[m0]!.x) ? i : m0), 0);
      res.push([...angles.slice(i0), ...angles.slice(0, i0)]);
    }
  }
  return res;
}

/** Marches d'escalier de une ou deux cases : une diagonale à la place. Deux marches seulement restent des marches. */
export function diagonales(angles: readonly Vec[]): Vec[] {
  const n = angles.length;
  const en = (i: number): Vec => angles[(i + n) % n]!;
  const tourne = (i: number): number => {
    const [a, b, c] = [en(i - 1), en(i), en(i + 1)];
    return Math.sign((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x));
  };
  const long = (i: number): number => Math.abs(en(i + 1).x - en(i).x) + Math.abs(en(i + 1).y - en(i).y);
  /** Le côté i est une marche s'il est court et tourne d'un côté puis de l'autre. */
  const marche = angles.map((_, i) => long(i) <= 2 && tourne(i) === -tourne(i + 1));
  const debut = marche.indexOf(false);
  if (debut < 0) return [...angles];
  const res: Vec[] = [];
  for (let k = 0; k < n; ) {
    const i = debut + k;
    if (!marche[i % n]) {
      res.push(en(i));
      k++;
      continue;
    }
    let l = 1;
    while (k + l < n && marche[(i + l) % n]) l++;
    const longs = Array.from({ length: l }, (_, q) => long(i + q));
    if (l < 3 || longs.some((v, q) => q > 0 && v + longs[q - 1]! > 3)) for (let q = 0; q < l; q++) res.push(en(i + q));
    else {
      res.push(en(i));
      for (let q = 1; q < l - 1; q++) res.push({ x: (en(i + q).x + en(i + q + 1).x) / 2, y: (en(i + q).y + en(i + q + 1).y) / 2 });
    }
    k += l;
  }
  return res;
}

/** Bord adouci : `doux` marque les points d'une courbe, les autres sont de vrais angles. */
interface Adouci {
  p: Vec;
  doux: boolean;
}

/**
 * Bord d'un sol dehors, en cases, sans marche visible. Le pinceau est rond : ses bouts, ses virages et ses biais laissent des marches
 * d'une ou deux cases. Le bord passe alors par le milieu des marches et des paliers, donc tout droit le long d'un biais régulier et en
 * rond autour d'un bout. Un angle entre deux vrais côtés reste un angle : une terrasse garde ses coins.
 */
export function adoucir(angles: readonly Vec[]): Adouci[] {
  const n = angles.length;
  const en = (i: number): Vec => angles[((i % n) + n) % n]!;
  const long = (i: number): number => Math.abs(en(i + 1).x - en(i).x) + Math.abs(en(i + 1).y - en(i).y);
  const tourne = (i: number): number => (en(i).x - en(i - 1).x) * (en(i + 1).y - en(i).y) - (en(i).y - en(i - 1).y) * (en(i + 1).x - en(i).x);
  /** Court, et tourne d'un côté puis de l'autre. */
  const court = (i: number): boolean => long(i) <= 2 && tourne(i) * tourne(i + 1) < 0;
  // Un décroché d'un mètre, seul, est voulu : il ne compte que dans un escalier.
  const marche = (i: number): boolean => court(i) && (long(i) === 1 || [i - 1, i + 1].some((k) => court(k) && (long(k) === 1 || court(2 * k - i))) || (court(i - 1) && court(i + 1)));
  const marches = angles.map((_, i) => marche(i));
  const est = (i: number): boolean => marches[((i % n) + n) % n]!;
  const sur = (i: number, d: number): Vec => ({ x: en(i).x + ((en(i + 1).x - en(i).x) * d) / long(i), y: en(i).y + ((en(i + 1).y - en(i).y) * d) / long(i) });
  return angles.flatMap((p, i): Adouci[] => {
    const l = long(i);
    if (est(i)) return [{ p: sur(i, l / 2), doux: true }];
    /** Où quitter un côté droit pour rejoindre la marche : loin si le bord repart dans le même sens, tout près si c'est un coin. */
    const depart = (sens: 1 | -1): number => {
      const [palier, retour] = [i + 2 * sens, i + 3 * sens];
      // Une encoche ou une bosse, qui revient aussitôt, ne creuse pas le bord sur des mètres.
      const revient = long(palier) <= 2 && est(retour) && (en(i + sens).x - en(i + sens + 1).x) * (en(retour).x - en(retour + 1).x) + (en(i + sens).y - en(i + sens + 1).y) * (en(retour).y - en(retour + 1).y) < 0;
      return Math.min(l / 2, revient ? 1 : long(palier) / 2 + 0.5, 4);
    };
    const [a, b] = [est(i - 1) ? depart(-1) : 0, est(i + 1) ? l - depart(1) : l];
    return [a ? { p: sur(i, a), doux: true } : { p, doux: false }, ...(b < l && b > a + 1e-6 ? [{ p: sur(i, b), doux: true }] : [])];
  });
}

/** Points serrés le long du bord, angles arrondis de `r` mètres (ou d'autant pour chacun). */
export function assouplir(poly: readonly Vec[], r: number | readonly number[], pas: number): Vec[] {
  const res: Vec[] = [];
  const n = poly.length;
  const vers = (a: Vec, b: Vec, i: number): Vec => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const d = Math.min(typeof r === 'number' ? r : r[i]!, l * (typeof r === 'number' ? 0.45 : 0.5));
    return { x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l };
  };
  poly.forEach((p, i) => {
    const [a, b] = [vers(p, poly[(i - 1 + n) % n]!, i), vers(p, poly[(i + 1) % n]!, i)];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      res.push({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * p.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * p.y + t * t * b.y });
    }
    const q = vers(poly[(i + 1) % n]!, p, (i + 1) % n);
    const l = Math.hypot(q.x - b.x, q.y - b.y);
    const m = Math.floor(l / pas);
    for (let k = 1; k < m; k++) res.push({ x: b.x + ((q.x - b.x) * k) / m, y: b.y + ((q.y - b.y) * k) / m });
  });
  return res;
}

interface Morceau {
  p: Vec[];
  g: number;
}
/** Un bord : son tracé, sa boîte, ses pièces de bordure, et les bouts de tracé qui donnent sur l'herbe. */
interface Tour {
  trace: Vec[];
  b: Boite;
  pieces: Morceau[];
  /** Morceaux courts, chacun avec sa boîte : on ne peint que ceux qu'on voit. */
  herbe: { p: Vec[]; g: number }[];
  /** Surtout un sentier d'une case de large. */
  sentier: boolean;
}

const touche = (a: Boite, b: Boite, m = 0): boolean => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.y0 - m < b.y1 && a.y1 + m > b.y0;

/** Largeur d'un sentier d'une case (m), bordures comprises : un peu plus que sa case, sinon on n'en voit que les bords. */
const SENTIER = { dur: 0.58, terre: 0.62 } as const;

/** `mince` : ce point du sol est-il sur un sentier d'une case de large ? `sansHerbe` et `sansRive` : ce qui se trouve en ce point, juste au-delà du bord, dispense-t-il d'herbe ou de bordure ? */
function decrireTour(enMetres: readonly Adouci[], bord: Bord, graine: number, sansHerbe: (p: Vec) => boolean, sansRive: (p: Vec) => boolean, mince: (p: Vec) => boolean = () => false): Tour {
  let trace = assouplir(enMetres.map((q) => q.p), enMetres.map((q) => (q.doux ? 1 : bord === 'terre' ? 0.42 : 0.17)), 0.09);
  const n = trace.length;
  // Vers l'intérieur, qui est à droite.
  const versDedans = (): Vec[] => trace.map((_, i) => {
    const [a, b] = [trace[(i - 1 + n) % n]!, trace[(i + 1) % n]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  });
  let normales = versDedans();
  // Sentier : 1 au milieu, 0 là où le sol a plus d'une case de large, en passant doucement de l'un à l'autre.
  const minces = trace.map((p, i) => Number([0.25, 0.45].every((d) => mince({ x: p.x + normales[i]!.x * d, y: p.y + normales[i]!.y * d }))));
  const etroit = minces.some((v) => v) ? minces.map((_, i) => { let t = 0; for (let k = -4; k <= 4; k++) t += minces[(i + k + n) % n]!; return t / 9; }) : minces;
  trace = trace.map((p, i) => {
    const [e, v] = [etroit[i]!, normales[i]!];
    // En biais, des cases en file font un ruban plus étroit qu'elles : on lui rend la même largeur partout.
    const d = e && (e * Math.max(0, SENTIER[bord === 'terre' ? 'terre' : 'dur'] - COTE_DALLE * Math.max(Math.abs(v.x), Math.abs(v.y)))) / 2;
    if (bord !== 'terre') return e ? { x: p.x - v.x * d, y: p.y - v.y * d } : p;
    // Bord mangé : le bruit vient du monde, deux sols voisins ondulent ensemble.
    const f = 1 - 0.65 * e;
    return { x: p.x - v.x * d + f * ((bruit2(p.x * 1.5, p.y * 1.5, 881) - 0.5) * 0.3 + (bruit2(p.x * 5, p.y * 5, 883) - 0.5) * 0.09), y: p.y - v.y * d + f * ((bruit2(p.x * 1.5, p.y * 1.5, 882) - 0.5) * 0.3 + (bruit2(p.x * 5, p.y * 5, 884) - 0.5) * 0.09) };
  });
  normales = versDedans();
  const dehors = trace.map((p, i) => ({ x: p.x - normales[i]!.x * 0.2, y: p.y - normales[i]!.y * 0.2 }));
  const longs = trace.map((p, i) => Math.hypot(trace[(i + 1) % n]!.x - p.x, trace[(i + 1) % n]!.y - p.y));
  const total = longs.reduce((s, l) => s + l, 0);

  const pieces: Morceau[] = [];
  if (bord !== 'terre') {
    const { l, pas } = RIVE[bord];
    const nb = Math.max(3, Math.round(total / pas));
    /** Point du bord à la distance s, avec sa normale. */
    let i = 0;
    let fait = 0;
    const en = (s: number): { i: number; p: Vec; v: Vec } => {
      while (i < n - 1 && fait + longs[i]! < s) fait += longs[i++]!;
      const t = longs[i]! > 0 ? Math.min(1, (s - fait) / longs[i]!) : 0;
      const [a, b, u, v] = [trace[i]!, trace[(i + 1) % n]!, normales[i]!, normales[(i + 1) % n]!];
      return { i, p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, v: { x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t } };
    };
    const jeu = bord === 'brique' ? 0.007 : 0.01;
    const coupes = Array.from({ length: nb + 1 }, (_, k) => ((k + (k % nb ? (hacher(k, graine, 21) - 0.5) * (bord === 'brique' ? 0.1 : 0.4) : 0)) * total) / nb);
    for (let k = 0; k < nb; k++) {
      const a = en(coupes[k]! + jeu);
      const suite = [a];
      const fin = coupes[k + 1]! - jeu;
      for (let q = a.i + 1; q < n && somme(longs, a.i, q, a, trace) < fin - coupes[k]! - jeu; q++) suite.push({ i: q, p: trace[q]!, v: normales[q]! });
      suite.push(en(fin));
      const m = suite[suite.length >> 1]!;
      // Contre un autre sol pavé, une seule bordure suffit : celle du dernier, posé par-dessus.
      if (sansRive({ x: m.p.x - m.v.x * 0.2, y: m.p.y - m.v.y * 0.2 })) continue;
      pieces.push({ p: [...suite.map((q) => q.p), ...suite.reverse().map((q) => { const e = l * (1 - 0.5 * etroit[q.i]!); return { x: q.p.x + q.v.x * e, y: q.p.y + q.v.y * e }; })], g: graine + k });
    }
  }
  const herbe: Tour['herbe'] = [];
  for (let i = 0; i < n; i += 8) {
    const suite = Array.from({ length: Math.min(8, n - i) + 1 }, (_, k) => (i + k) % n);
    let p: Vec[] = [];
    const clore = (): void => {
      if (p.length > 1) herbe.push({ p, g: graine + i });
      p = [];
    };
    for (const k of suite) {
      if (sansHerbe(dehors[k]!)) clore();
      else {
        // Le long d'un sentier, l'herbe pousse à côté plutôt que dessus.
        const d = etroit[k]! * (bord === 'terre' ? 0.1 : 0.05);
        p.push(d ? { x: trace[k]!.x - normales[k]!.x * d, y: trace[k]!.y - normales[k]!.y * d } : trace[k]!);
      }
    }
    clore();
  }
  return { trace, b: boite(trace), pieces, herbe, sentier: etroit.reduce((t, e) => t + e, 0) > n / 2 };
}
/** Longueur du bord entre le point de départ `a` et le sommet `q`. */
function somme(longs: readonly number[], de: number, q: number, a: { p: Vec }, trace: readonly Vec[]): number {
  const s = trace[de + 1];
  let l = s ? Math.hypot(s.x - a.p.x, s.y - a.p.y) : 0;
  for (let k = de + 1; k < q; k++) l += longs[k]!;
  return l;
}

/** Élargit les cases d'un sol sous les sols peints après lui qui le touchent : leurs bords adoucis ne laissent pas d'herbe entre eux. */
function glisserDessous(m: Masque, dessus: readonly Masque[]): Masque {
  if (!dessus.length) return m;
  return {
    ...m,
    lignes: m.lignes.map((_, y) => {
      const res: number[] = [];
      const cases = new Set<number>();
      for (const dy of [-1, 0, 1]) {
        const l = m.lignes[y + dy];
        for (let i = 0; l && i < l.length; i += 2) for (let x = Math.max(0, l[i]! - 1); x < Math.min(m.largeur, l[i + 1]! + 1); x++) if (occupe(m, x, y) || dessus.some((d) => occupe(d, x, y))) cases.add(x);
      }
      for (const x of [...cases].sort((a, b) => a - b)) {
        if (res.length && res[res.length - 1] === x) res[res.length - 1] = x + 1;
        else res.push(x, x + 1);
      }
      return res;
    }),
  };
}

interface Etendue {
  m: MateriauSol;
  bord: Bord;
  graine: number;
  tours: Tour[];
  /** Sous un toit : la neige s'arrête au bord. */
  couvert?: true;
}

function peindre(ctx: Ctx, e: Etendue, env: Env, etat: Etat | null, vue: Boite): void {
  const tours = e.tours.filter((t) => touche(t.b, vue, 0.5));
  if (!tours.length) return;
  const { m, graine } = e;
  const chemin = (): void => {
    ctx.beginPath();
    for (const t of tours) ajouter(ctx, t.trace);
  };
  // Terre nue au bord : le sol est posé dans l'herbe, pas collé dessus.
  chemin();
  ctx.lineJoin = 'round';
  const neige = etat?.neige ?? 0;
  for (const [l, a] of [[0.34, 0.22], [0.2, 0.32]] as const) {
    ctx.strokeStyle = alpha(assombrir(PALETTE.terre, 0.35), a * (1 - neige));
    ctx.lineWidth = l;
    ctx.stroke();
  }
  ctx.save();
  chemin();
  ctx.clip('evenodd');
  const zone = { x0: Math.min(...tours.map((t) => t.b.x0)), y0: Math.min(...tours.map((t) => t.b.y0)), x1: Math.max(...tours.map((t) => t.b.x1)), y1: Math.max(...tours.map((t) => t.b.y1)) };
  dessinerRevetement(ctx, m, zone, graine, env);
  ctx.restore();

  const visibles = (p: readonly Vec[], marge: number): boolean => touche(boite(p), vue, marge);
  if (e.bord === 'terre') {
    // Le bord s'use : un liseré plus sombre, sans trait net.
    ctx.save();
    chemin();
    ctx.clip('evenodd');
    chemin();
    ctx.strokeStyle = alpha(assombrir(m.teinte, 0.45), 0.2);
    for (const l of [0.5, 0.26]) {
      ctx.lineWidth = l;
      ctx.stroke();
    }
    ctx.restore();
  } else {
    const teinte = e.bord === 'bois' ? assombrir(m.teintes?.[m.teintes.length > 2 ? 2 : 0] ?? m.teinte, 0.18) : e.bord === 'brique' ? assombrir(m.teinte, 0.08) : melanger(PALETTE.pierreClaire, m.teinte, 0.35);
    const pieces = tours.flatMap((t) => t.pieces).filter((q) => visibles(q.p, 0.1));
    ctx.beginPath();
    for (const q of pieces) ajouter(ctx, q.p);
    ctx.strokeStyle = PALETTE.encre;
    ctx.lineWidth = TRAIT.moyen;
    ctx.stroke();
    for (const q of pieces) {
      remplir(ctx, q.p, varierDe(teinte, hacher(q.g, 861), hacher(q.g, 862), e.bord === 'brique' ? 0.16 : 0.1));
      biseau(ctx, q.p, e.bord === 'brique' ? 0.02 : 0.035, 0.85);
      if (e.bord === 'bois') for (const k of [0, q.p.length / 2 - 1]) {
        const [a, b] = [q.p[k]!, q.p[q.p.length - 1 - k]!];
        const c = q.p[k ? k - 1 : 1]!;
        const d = Math.hypot(c.x - a.x, c.y - a.y) || 1;
        remplir(ctx, ovale((a.x + b.x) / 2 + ((c.x - a.x) / d) * 0.08, (a.y + b.y) / 2 + ((c.y - a.y) / d) * 0.08, 0.014, 0.014, 1), PALETTE.encreDouce);
      }
    }
  }

  const touffes = tours.flatMap((t) => t.herbe).filter((q) => visibles(q.p, 0.4));
  const verte = verdure(PALETTE.herbe, etat);
  if (e.bord === 'terre') for (const q of touffes) lisiere(ctx, q.p, { graine: q.g, teinte: verte, ferme: false });
  else peindreBrins(ctx, touffes, verte);

  if (neige <= 0.002) return;
  ctx.save();
  // Balayée par les pas, la neige y tient moins que dans le pré : on devine toujours la matière.
  // Sur un sentier, foulé d'un seul pas de large, il n'en reste que des plaques : on le suit des yeux.
  if (!e.couvert) for (const [sentier, part] of [[false, 0.36], [true, 0.17]] as const) {
    const traces = tours.filter((t) => t.sentier === sentier).map((t) => t.trace);
    if (traces.length) for (const [taille, k] of [[0.83, 0], [1.37, 9]] as const) neigeSur(ctx, traces, neige * part, env.nuit, { graine: 41 + k, taille, regle: 'evenodd' });
  }
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = motifNeige(ctx, neige * 0.94, env.nuit, 1, 1.2);
  ctx.lineWidth = e.bord === 'terre' ? 0.44 : 0.3;
  ctx.beginPath();
  for (const q of touffes) ajouter(ctx, q.p, false);
  ctx.stroke();
  ctx.restore();
}

/** Quelques touffes qui débordent sur une bordure : elle reste nette. */
function peindreBrins(ctx: Ctx, bords: readonly { p: Vec[]; g: number }[], verte: string): void {
  const lots = [new Path2D(), new Path2D(), new Path2D()] as const;
  for (const { p, g } of bords) {
    p.forEach((q, i) => {
      if (i && bruit2(q.x * 0.9, q.y * 0.9, 885) + 0.45 * hacher(g, i, 5) < 0.62) return;
      if (!i) return;
      for (let k = 0; k < 3; k++) {
        const r = 0.028 + 0.034 * hacher(g, i, k, 6);
        const x = q.x + (hacher(g, i, k, 7) - 0.5) * 0.13;
        const y = q.y + (hacher(g, i, k, 8) - 0.5) * 0.13;
        lots[k as 0 | 1 | 2].moveTo(x + r, y);
        lots[k as 0 | 1 | 2].arc(x, y, r, 0, 7);
      }
    });
  }
  ctx.strokeStyle = alpha(assombrir(PALETTE.herbeFoncee, 0.45), 0.7);
  ctx.lineWidth = 0.03;
  for (const l of lots) ctx.stroke(l);
  [melanger(verte, PALETTE.herbeFoncee, 0.7), verte, eclaircir(verte, 0.16)].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.fill(lots[k]!);
  });
}

/** Ce que montre le canevas, dans le repère courant. */
function vueDe(ctx: Ctx): Boite {
  const inv = ctx.getTransform().inverse();
  const { width: w, height: h } = ctx.canvas;
  return boite([[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => ({ x: inv.a * x! + inv.c * y! + inv.e, y: inv.b * x! + inv.d * y! + inv.f })));
}

/** Sol d'une halle, sur son contour : celui du dehors, mais au sec. `contre` : ce point est-il sous une maison ou une autre halle ? */
export function solDeHalle(sol: string, contour: readonly Vec[], graine: number, contre: (p: Vec) => boolean): (ctx: Ctx, env: Env) => void {
  const m = SOLS[sol];
  if (!m) throw new Error(`Sol inconnu : ${sol}`);
  const bord = bordDe(m);
  // L'intérieur à droite, comme pour un masque.
  const tour = aire(contour) > 0 ? contour : [...contour].reverse();
  let e: Etendue | null = null;
  return (ctx, env) => {
    const etat = etatDe(env);
    pendant(etat, () => peindre(ctx, (e ??= { m, bord, graine, tours: [decrireTour(tour.map((p) => ({ p, doux: false })), bord, graine, contre, contre)], couvert: true }), env, etat, vueDe(ctx)));
  };
}

/** Un sol à dessiner. `prevu` : ces cases ne sont que tracées (`solsDehors(etat).traces`), elles attendent l'ouvrier. */
export type SolADessiner = Pick<Dallage, 'sol' | 'graine' | 'cases'> & { prevu?: true };

/** Cases de `a` que garde `f`, qui reçoit la case. */
function filtrer(a: Masque, f: (x: number, y: number) => boolean): Masque {
  return { ...a, lignes: a.lignes.map((l, y) => {
    const res: number[] = [];
    for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) if (f(x, y)) {
      if (res.length && res[res.length - 1] === x) res[res.length - 1] = x + 1;
      else res.push(x, x + 1);
    }
    return res;
  }) };
}
function reunir(a: Masque, b: Masque): Masque {
  const lignes = Array.from({ length: Math.max(a.lignes.length, b.lignes.length) }, (_, y) => {
    const paires = [a.lignes[y] ?? [], b.lignes[y] ?? []].flatMap((l) => Array.from({ length: l.length / 2 }, (_x, i) => [l[2 * i]!, l[2 * i + 1]!] as const)).sort((p, q) => p[0] - q[0]);
    const res: number[] = [];
    for (const [de, vers] of paires) {
      if (res.length && de <= res[res.length - 1]!) res[res.length - 1] = Math.max(res[res.length - 1]!, vers);
      else res.push(de, vers);
    }
    return res;
  });
  return { ...a, largeur: Math.max(a.largeur, b.largeur), hauteur: Math.max(a.hauteur, b.hauteur), lignes };
}

/** Un sol qui se pose : la terre préparée, et le contour de ce qui manque encore. */
interface Travaux {
  m: MateriauSol;
  graine: number;
  /** Contours de l'ouvrage entier. */
  tours: Tour[];
  /** Là où rien n'est posé, une case de plus tout autour. */
  vide: Vec[][];
  /** Où poser quelques matériaux. */
  tas: Vec[];
}
/** Hors de `vide` si `dehors`, dedans sinon. */
function decouperVide(ctx: Ctx, vide: readonly Vec[][], dehors: boolean, vue: Boite): void {
  ctx.beginPath();
  if (dehors) ajouter(ctx, [{ x: vue.x0 - 1, y: vue.y0 - 1 }, { x: vue.x1 + 1, y: vue.y0 - 1 }, { x: vue.x1 + 1, y: vue.y1 + 1 }, { x: vue.x0 - 1, y: vue.y1 + 1 }]);
  for (const v of vide) ajouter(ctx, v);
  ctx.clip('evenodd');
}
/** Terre décapée et ratissée, sous le futur sol. */
function peindrePreparation(ctx: Ctx, t: Travaux, env: Env, etat: Etat | null, vue: Boite): void {
  const tours = t.tours.filter((q) => touche(q.b, vue, 0.5));
  if (!tours.length) return;
  const neige = etat?.neige ?? 0;
  const chemin = (): void => {
    ctx.beginPath();
    for (const q of tours) ajouter(ctx, q.trace);
  };
  ctx.save();
  decouperVide(ctx, t.vide, false, vue);
  chemin();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(assombrir(PALETTE.terre, 0.35), 0.35 * (1 - neige));
  ctx.lineWidth = 0.2;
  ctx.stroke();
  ctx.save();
  chemin();
  ctx.clip('evenodd');
  const zone = { x0: Math.min(...tours.map((q) => q.b.x0)), y0: Math.min(...tours.map((q) => q.b.y0)), x1: Math.max(...tours.map((q) => q.b.x1)), y1: Math.max(...tours.map((q) => q.b.y1)) };
  dessinerRevetement(ctx, SOLS['terre_battue']!, zone, t.graine, env);
  ctx.fillStyle = alpha(PALETTE.jour, 0.13);
  ctx.fillRect(zone.x0, zone.y0, zone.x1 - zone.x0, zone.y1 - zone.y0);
  // Traits de râteau, ancrés sur le monde : seulement ceux que l'on voit.
  const [x0, x1, y0, y1] = [Math.max(zone.x0, vue.x0), Math.min(zone.x1, vue.x1), Math.max(zone.y0, vue.y0), Math.min(zone.y1, vue.y1)];
  ctx.beginPath();
  for (let k = Math.floor((x0 - y1) / 0.22); k * 0.22 < x1 - y0; k++) {
    const x = k * 0.22 + (hacher(k, 71) - 0.5) * 0.08;
    ctx.moveTo(x + y0, y0);
    ctx.lineTo(x + y1, y1);
  }
  ctx.strokeStyle = alpha(assombrir(PALETTE.terre, 0.45), 0.3);
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.strokeStyle = alpha(assombrir(PALETTE.terre, 0.5), 0.35);
  ctx.lineWidth = 0.16;
  chemin();
  ctx.stroke();
  ctx.restore();
  if (neige > 0.002) neigeSur(ctx, tours.map((q) => q.trace), neige * 0.3, env.nuit, { graine: 41, taille: 0.83, regle: 'evenodd' });
  ctx.restore();
}
/** Cordeau, piquets et matériaux, par-dessus tous les sols. */
function peindreCordeau(ctx: Ctx, t: Travaux, vue: Boite): void {
  ctx.save();
  decouperVide(ctx, t.vide, false, vue);
  for (const { trace, b } of t.tours) {
    if (!touche(b, vue, 0.5)) continue;
    // Un point sur six suit la courbe ; un piquet tous les mètres et demi environ.
    const ligne = trace.filter((_, i) => i % 6 === 0);
    const boucle = [...ligne, ligne[0]!];
    filet(ctx, boucle.map((p) => ({ x: p.x + 0.03, y: p.y + 0.05 })), alpha(PALETTE.fondOmbre, 0.3), 0.03);
    filet(ctx, boucle, PALETTE.encre, 0.034);
    filet(ctx, boucle, CORDE, 0.018);
    let s = 1.5;
    ligne.forEach((p, i) => {
      const a = ligne[i - 1] ?? p;
      s += Math.hypot(p.x - a.x, p.y - a.y);
      if (s < 1.5) return;
      s = 0;
      if (p.x > vue.x0 - 0.3 && p.x < vue.x1 + 0.3 && p.y > vue.y0 - 0.3 && p.y < vue.y1 + 0.3) piquet(ctx, p, t.graine + i);
    });
  }
  ctx.restore();
  const bord = bordDe(t.m);
  const quoi = bord === 'terre' ? 'terre' : bord === 'bois' ? 'planches' : 'pierres';
  for (const [i, p] of t.tas.entries()) if (p.x > vue.x0 - 0.7 && p.x < vue.x1 + 0.7 && p.y > vue.y0 - 0.7 && p.y < vue.y1 + 0.7) fournir(ctx, quoi, p, hacher(i, t.graine) * 3, t.graine + i);
}

/**
 * Sols peints dehors, tous ensemble : ils se connaissent, pour se rejoindre sans herbe entre eux. Rien si la liste est vide.
 *
 * Avec des sols `prevu`, les cases à venir sont en terre ratissée, au cordeau. Un sol à moitié posé a déjà ses bords définitifs : rien
 * de ce qui est posé ne bouge quand il avance. Donner alors les deux moitiés, posée et prévue, avec la même `graine`.
 */
export function creerDallages(dallages: readonly SolADessiner[]): ObjetScene[] {
  const prevus = dallages.filter((d) => d.prevu && SOLS[d.sol] && d.cases.lignes.some((l) => l.length));
  if (prevus.length) return creerDallagesEnChantier(dallages.filter((d) => !d.prevu), prevus);
  return dallagesPoses(dallages, []);
}

function creerDallagesEnChantier(poses: readonly SolADessiner[], prevus: readonly SolADessiner[]): ObjetScene[] {
  let faits: { travaux: Travaux[]; sols: ObjetScene[] } | null = null;
  const preparer = (): NonNullable<typeof faits> => {
    const vides = new Map<string, Vec[][]>();
    const entiers = new Map<string, Masque>();
    const travaux = prevus.map((d): Travaux => {
      // Un ancien sol reste en place jusqu'à ce que le nouveau le remplace : on ne creuse pas dessous.
      const autres = poses.filter((x) => x.sol !== d.sol).map((x) => x.cases);
      const nu = filtrer(d.cases, (x, y) => !autres.some((m) => occupe(m, x, y)));
      const pose = poses.find((x) => x.sol === d.sol)?.cases;
      const entier = pose ? reunir(pose, nu) : d.cases;
      const manque = pose ? nu : d.cases;
      if (pose) entiers.set(d.sol, entier);
      // Une case de plus autour du vide, sauf sur ce qui est posé : le bord adouci déborde un peu de ses cases.
      const lignes = Array.from({ length: manque.lignes.length + 2 }, (_, k): number[] => {
        const y = k - 1;
        const cases = new Set<number>();
        for (const dy of [-1, 0, 1]) {
          const l = manque.lignes[y + dy] ?? [];
          for (let i = 0; i < l.length; i += 2) for (let x = l[i]! - 1; x < l[i + 1]! + 1; x++) if (!pose || !occupe(pose, x, y)) cases.add(x);
        }
        return [...cases].sort((a, b) => a - b).reduce<number[]>((res, x) => {
          if (res.length && res[res.length - 1] === x) res[res.length - 1] = x + 1;
          else res.push(x, x + 1);
          return res;
        }, []);
      });
      const vide = contoursMasque({ lignes }).map((c) => c.map((p) => ({ x: p.x * COTE_DALLE, y: (p.y - 1) * COTE_DALLE })));
      vides.set(d.sol, vide);
      const tours = contoursMasque(entier, (p) => sentierEn(entier, p)).map((a) => tourDe(entier, a, 'pierre', d.graine));
      return { m: SOLS[d.sol]!, graine: d.graine, tours, vide, tas: placesTas(manque, pose) };
    });
    const dessinables = poses.map((d) => (entiers.has(d.sol) ? { ...d, cases: entiers.get(d.sol)! } : d));
    return { travaux, sols: dallagesPoses(dessinables, [...vides].map(([sol, vide]) => ({ sol, vide }))) };
  };
  return [{
    couche: 'sol',
    dessiner(ctx, env) {
      const { travaux, sols } = (faits ??= preparer());
      const vue = vueDe(ctx);
      const etat = etatDe(env);
      pendant(etat, () => { for (const t of travaux) peindrePreparation(ctx, t, env, etat, vue); });
      for (const o of sols) o.dessiner(ctx, env);
      pendant(etat, () => { for (const t of travaux) peindreCordeau(ctx, t, vue); });
    },
  }];
}
/** Contour adouci d'un masque, sans herbe ni bordure à y trouver. */
const tourDe = (cases: Masque, a: readonly Vec[], bord: Bord, graine: number): Tour =>
  decrireTour(adoucir(a).map(({ p, doux }) => ({ p: { x: p.x * COTE_DALLE, y: p.y * COTE_DALLE }, doux })), bord, graine, () => true, () => true, (p) => !epaisse(cases, Math.floor(p.x / COTE_DALLE), Math.floor(p.y / COTE_DALLE)));
/** Deux tas au plus : au bord de ce qui est posé, ou là où l'on commencera. */
function placesTas(manque: Masque, pose: Masque | undefined): Vec[] {
  const libres: Vec[] = [];
  let premier: Vec | null = null;
  manque.lignes.forEach((l, y) => {
    for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) {
      const c = { x: (x + 0.5) * COTE_DALLE, y: (y + 0.5) * COTE_DALLE };
      premier ??= c;
      // À deux cases du travail, pas dessus.
      if (pose && libres.length < 2 && !libres.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1.2) && !voisine(pose, x, y, 1) && voisine(pose, x, y, 2)) libres.push(c);
    }
  });
  return libres.length ? libres : premier ? [premier] : [];
}
const voisine = (m: Masque, x: number, y: number, d: number): boolean => {
  for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (occupe(m, x + i, y + j)) return true;
  return false;
};

/** `vides` : là où un sol de cette matière est prévu et pas encore posé ; `cases` le comprend déjà. */
function dallagesPoses(dallages: readonly SolADessiner[], vides: readonly { sol: string; vide: Vec[][] }[]): ObjetScene[] {
  const connus = dallages.flatMap((d) => (SOLS[d.sol] ? [{ d, m: SOLS[d.sol]!, bord: bordDe(SOLS[d.sol]!) }] : [])).sort((a, b) => Number(a.bord !== 'terre') - Number(b.bord !== 'terre'));
  if (!connus.length) return [];
  // Calculé au premier dessin : créer l'objet ne coûte rien.
  let etendues: Etendue[] | null = null;
  const decrire = (): Etendue[] => connus.map(({ d, m, bord }, i) => {
    const apres = connus.slice(i + 1).map((x) => x.d.cases);
    const autres = connus.filter((x) => x.d !== d).map((x) => x.d.cases);
    const cases = glisserDessous(d.cases, apres);
    const dans = (x: readonly Masque[], p: Vec): boolean => x.some((q) => contientPoint(q, p));
    return { m, bord, graine: d.graine, tours: contoursMasque(cases, (p) => sentierEn(cases, p)).map((a) => decrireTour(adoucir(a).map(({ p, doux }) => ({ p: { x: p.x * COTE_DALLE, y: p.y * COTE_DALLE }, doux })), bord, d.graine + (a[0]!.x * 7 + a[0]!.y * 131) % 9973,
      (p) => dans(autres, p), (p) => dans(apres, p), (p) => !epaisse(cases, Math.floor(p.x / COTE_DALLE), Math.floor(p.y / COTE_DALLE)))) };
  });
  return [{
    couche: 'sol',
    dessiner(ctx, env) {
      const vue = vueDe(ctx);
      const etat = etatDe(env);
      pendant(etat, () => {
        for (const [i, e] of (etendues ??= decrire()).entries()) {
          const vide = vides.find((v) => v.sol === connus[i]!.d.sol)?.vide;
          if (!vide) peindre(ctx, e, env, etat, vue);
          else {
            ctx.save();
            decouperVide(ctx, vide, true, boite([{ x: vue.x0, y: vue.y0 }, { x: vue.x1, y: vue.y1 }, ...e.tours.map((t) => ({ x: t.b.x0, y: t.b.y0 })), ...e.tours.map((t) => ({ x: t.b.x1, y: t.b.y1 }))]));
            peindre(ctx, e, env, etat, vue);
            ctx.restore();
          }
        }
      });
    },
  }];
}
