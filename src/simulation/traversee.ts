import type { Vec } from '../rendu/contrat';
import { B, BITS, type Blocs, dansBloc, milieuDe, morceauDe } from './blocs';
import { type Grille, type Lien, PAS, blocsBatis, blocsDe, coutCase, liensDe, pasPossible, tuileNumero } from './grille';

/**
 * La grande ligne d'un long trajet : par quels blocs de 16 m passer, quels gués et quelles portes prendre. Le détail, au mètre, se cherche ensuite d'une
 * étape à l'autre (`chemin.ts`). Presque partout, la carte seule suffit. Là où l'on a bâti, et là où une étape a échoué (un rocher bouche un col), le bloc se
 * regarde case par case. Il n'oublie donc aucun passage, et ne se trompe jamais deux fois au même endroit.
 */

/** Un bloc regardé case par case, avec ses murs et ses rochers. */
interface Precis {
  /** 1 + rang du morceau, 0 si l'on n'y tient pas. */
  cases: Uint8Array;
  milieux: number[];
  couts: number[];
}
/** Ne dépend que de sa tuile de 32 m : gardé tant qu'elle vit. Huit places : quatre blocs, clôtures enjambées ou non. */
const connus = new WeakMap<object, (Precis | undefined)[]>();
function regarder(g: Grille, bx: number, by: number, enjambe: boolean): Precis {
  const [x0, y0] = [bx * B, by * B];
  coutCase(g, x0, y0); // la tuile existe dès lors
  const t = tuileNumero(g, (y0 >> 5) * g.nb + (x0 >> 5)) as object;
  let l = connus.get(t);
  if (!l) connus.set(t, (l = []));
  const place = (by & 1) * 2 + (bx & 1) + (enjambe ? 4 : 0);
  return (l[place] ??= compter(g, x0, y0, enjambe));
}
function compter(g: Grille, x0: number, y0: number, enjambe: boolean): Precis {
  const r: Precis = { cases: new Uint8Array(B * B), milieux: [], couts: [] };
  const pile: number[] = [];
  for (let c = 0; c < B * B; c++) {
    if (r.cases[c] || !coutCase(g, x0 + (c & (B - 1)), y0 + (c >> BITS))) continue;
    const n = r.milieux.length + 1;
    r.cases[c] = n;
    pile.push(c);
    let [compte, somme, sx, sy] = [0, 0, 0, 0];
    while (pile.length) {
      const k = pile.pop()!;
      const [i, j] = [k & (B - 1), k >> BITS];
      compte++;
      somme += coutCase(g, x0 + i, y0 + j);
      sx += i;
      sy += j;
      for (let d = 0; d < 8; d++) {
        const [u, v] = [i + PAS[d]![0], j + PAS[d]![1]];
        if (u < 0 || v < 0 || u >= B || v >= B || r.cases[dansBloc(u, v)] || !pasPossible(g, x0 + i, y0 + j, d, enjambe)) continue;
        r.cases[dansBloc(u, v)] = n;
        pile.push(dansBloc(u, v));
      }
    }
    r.milieux.push(milieuDe(r.cases, n, sx / compte, sy / compte));
    r.couts.push(somme / compte);
  }
  return r;
}

/** Une étape : s'approcher d'un point, ou aller jusqu'à une case et y prendre ce passage. */
export interface Etape {
  p: Vec;
  /** Ce que coûte un mètre, en gros, pour y aller. */
  prix: number;
  lien?: { de: number; lien: Lien };
}
/** Distance entre deux étapes, au plus (m). */
const ETAPE = 80;
/** On coupe tout droit d'une étape à une autre si cela ne coûte pas plus. */
const TOLERANCE = 1.02;
/** Pas de mesure d'un trait droit (m). */
const MESURE = 2;
/** Le tas range des clés : même façon que `chemin.ts`, mais à lui. */
class Tas {
  cles: number[] = [];
  vals: number[] = [];
  mettre(cle: number, v: number): void {
    const { cles, vals } = this;
    let i = cles.length;
    cles.push(cle);
    vals.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cles[p]! <= cle) break;
      cles[i] = cles[p]!;
      vals[i] = vals[p]!;
      i = p;
    }
    cles[i] = cle;
    vals[i] = v;
  }
  prendre(): number {
    const { cles, vals } = this;
    const tete = vals[0]!;
    const cle = cles.pop()!;
    const v = vals.pop()!;
    const n = cles.length;
    if (!n) return tete;
    let i = 0;
    for (;;) {
      let f = 2 * i + 1;
      if (f >= n) break;
      if (f + 1 < n && cles[f + 1]! < cles[f]!) f++;
      if (cles[f]! >= cle) break;
      cles[i] = cles[f]!;
      vals[i] = vals[f]!;
      i = f;
    }
    cles[i] = cle;
    vals[i] = v;
    return tete;
  }
}

export class Traversee {
  private readonly gros: Blocs;
  /** Les blocs regardés case par case, et leurs morceaux, numérotés après ceux de la carte. */
  private readonly precis = new Map<number, { base: number; detail: Precis }>();
  private readonly blocs: number[] = [];
  private readonly milieux: number[] = [];
  private readonly couts: number[] = [];
  /** 1 : ce bloc, ou l'un de ses huit voisins, se regarde case par case. */
  private readonly aCote: Uint8Array;
  /** Morceaux examinés : le travail fourni. */
  travail = 0;

  constructor(private readonly g: Grille, private readonly enjambe: boolean) {
    this.gros = blocsDe(g);
    this.aCote = new Uint8Array(this.gros.nb ** 2);
    for (const b of blocsBatis(g)) this.preciser(b);
  }
  /** Regarde ce bloc case par case. Faux : c'était déjà fait. */
  preciser(b: number): boolean {
    if (this.precis.has(b)) return false;
    const { nb, bloc } = this.gros;
    const [bx, by] = [b % nb, Math.floor(b / nb)];
    const detail = regarder(this.g, bx, by, this.enjambe);
    this.precis.set(b, { base: bloc.length + this.blocs.length, detail });
    detail.milieux.forEach((m, i) => {
      this.blocs.push(b);
      this.milieux.push(m);
      this.couts.push(detail.couts[i]!);
    });
    for (let v = Math.max(0, by - 1); v <= Math.min(nb - 1, by + 1); v++) for (let u = Math.max(0, bx - 1); u <= Math.min(nb - 1, bx + 1); u++) this.aCote[v * nb + u] = 1;
    return true;
  }
  /** Le bloc d'une case. */
  blocDe(x: number, y: number): number {
    return (y >> BITS) * this.gros.nb + (x >> BITS);
  }
  private en(x: number, y: number): number {
    const p = this.precis.get(this.blocDe(x, y));
    if (!p) return morceauDe(this.gros, x, y);
    const c = p.detail.cases[dansBloc(x, y)]!;
    return c ? p.base + c - 1 : -1;
  }
  private deCase(k: number): number {
    const x = k % this.g.cote;
    return this.en(x, (k - x) / this.g.cote);
  }
  private blocDu(m: number): number {
    const n = this.gros.bloc.length;
    return m < n ? this.gros.bloc[m]! : this.blocs[m - n]!;
  }
  private coutDu(m: number): number {
    const n = this.gros.bloc.length;
    return m < n ? this.gros.cout[m]! : this.couts[m - n]!;
  }
  private place(m: number): Vec {
    const n = this.gros.bloc.length;
    if (m < n) return { x: this.gros.x[m]! + 0.5, y: this.gros.y[m]! + 0.5 };
    const [b, c] = [this.blocs[m - n]!, this.milieux[m - n]!];
    return { x: (b % this.gros.nb) * B + (c & (B - 1)) + 0.5, y: Math.floor(b / this.gros.nb) * B + (c >> BITS) + 0.5 };
  }
  /** Les morceaux où l'on passe depuis celui-ci, sans porte ni gué. */
  private autour(m: number, voir: (v: number) => void): void {
    const { gros, precis } = this;
    const b = this.blocDu(m);
    const moi = precis.get(b);
    if (!moi) for (let i = gros.voisins[m]!; i < gros.voisins[m + 1]!; i++) if (!this.aCote[b] || !precis.has(gros.bloc[gros.vers[i]!]!)) voir(gros.vers[i]!);
    if (!this.aCote[b]) return;
    const { nb } = gros;
    const [bx, by] = [b % nb, Math.floor(b / nb)];
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const [ax, ay] = [bx + u, by + v];
      if ((!u && !v) || ax < 0 || ay < 0 || ax >= nb || ay >= nb || (!moi && !precis.has(ay * nb + ax))) continue;
      // Les cases du bord, et les pas qui en sortent de ce côté.
      const [x0, x1] = u ? [u < 0 ? 0 : B - 1, u < 0 ? 0 : B - 1] : [0, B - 1];
      const [y0, y1] = v ? [v < 0 ? 0 : B - 1, v < 0 ? 0 : B - 1] : [0, B - 1];
      let vu = -1;
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const [x, y] = [bx * B + i, by * B + j];
        if (x >= gros.cote || y >= gros.cote || this.en(x, y) !== m) continue;
        for (let d = 0; d < 8; d++) {
          const [q, r] = [x + PAS[d]![0], y + PAS[d]![1]];
          if (q >> BITS !== ax || r >> BITS !== ay || q >= gros.cote || r >= gros.cote) continue;
          const vers = this.en(q, r);
          if (vers < 0 || vers === vu || !pasPossible(this.g, x, y, d, this.enjambe)) continue;
          voir(vers);
          vu = vers;
        }
      }
    }
  }
  /** Les étapes de `departs` (cases, avec ce qu'il en coûte d'y être) à l'une des cases `buts` ; null : on ne passe pas. */
  tracer(departs: ReadonlyMap<number, { cout: number }>, buts: ReadonlySet<number>, but: Vec, emprunte: (l: Lien) => boolean): { depart: number; etapes: Etape[] } | null {
    const fins = new Set<number>();
    for (const k of buts) fins.add(this.deCase(k));
    fins.delete(-1);
    const passages = new Map<number, { de: number; lien: Lien }[]>();
    for (const [de, l] of liensDe(this.g)) for (const lien of l) {
      if (!emprunte(lien)) continue;
      const m = this.deCase(de);
      if (m >= 0 && !passages.get(m)?.push({ de, lien })) passages.set(m, [{ de, lien }]);
    }
    const n = this.gros.bloc.length + this.blocs.length;
    const couts = new Float64Array(n).fill(Infinity);
    const parents = new Int32Array(n).fill(-1);
    const finis = new Uint8Array(n);
    const pris = new Map<number, { de: number; lien: Lien }>();
    const premiers = new Map<number, number>();
    const tas = new Tas();
    const reste = (p: Vec): number => {
      const [dx, dy] = [Math.abs(p.x - but.x), Math.abs(p.y - but.y)];
      return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    };
    for (const [k, { cout }] of departs) {
      const m = this.deCase(k);
      if (m < 0 || couts[m]! <= cout) continue;
      couts[m] = cout;
      premiers.set(m, k);
      tas.mettre(cout + reste(this.place(m)), m);
    }
    while (tas.cles.length) {
      const m = tas.prendre();
      if (finis[m]) continue;
      finis[m] = 1;
      this.travail++;
      if (fins.has(m)) return this.etapes(m, parents, pris, premiers, but);
      const ici = this.place(m);
      const c = this.coutDu(m);
      const relacher = (v: number, cout: number, p: Vec, lien?: { de: number; lien: Lien }): void => {
        if (couts[v]! <= cout + 1e-6) return;
        couts[v] = cout;
        parents[v] = m;
        if (lien) pris.set(v, lien);
        else pris.delete(v);
        tas.mettre(cout + reste(p), v);
      };
      this.autour(m, (v) => {
        if (finis[v]) return;
        const p = this.place(v);
        relacher(v, couts[m]! + (Math.hypot(p.x - ici.x, p.y - ici.y) * (c + this.coutDu(v))) / 2, p);
      });
      for (const l of passages.get(m) ?? []) {
        const v = this.deCase(l.lien.vers);
        if (v < 0 || finis[v]) continue;
        const [a, b, p] = [this.centre(l.de), this.centre(l.lien.vers), this.place(v)];
        relacher(v, couts[m]! + Math.hypot(a.x - ici.x, a.y - ici.y) * c + l.lien.longueur + Math.hypot(p.x - b.x, p.y - b.y) * this.coutDu(v), p, l);
      }
    }
    return null;
  }
  private centre(k: number): Vec {
    const x = k % this.g.cote;
    return { x: x + 0.5, y: (k - x) / this.g.cote + 0.5 };
  }
  private etapes(fin: number, parents: Int32Array, pris: ReadonlyMap<number, { de: number; lien: Lien }>, premiers: ReadonlyMap<number, number>, but: Vec): { depart: number; etapes: Etape[] } {
    const suite: number[] = [];
    for (let m = fin; m >= 0; m = parents[m]!) suite.push(m);
    suite.reverse();
    const depart = premiers.get(suite[0]!)!;
    const etapes: Etape[] = [];
    // Des tronçons sans porte ni gué ; chacun se tend comme un fil.
    let points: Vec[] = [this.centre(depart)];
    for (const m of suite.slice(1)) {
      const l = pris.get(m);
      if (!l) {
        points.push(this.place(m));
        continue;
      }
      points.push(this.centre(l.de));
      this.tendre(points, etapes);
      etapes[etapes.length - 1]!.lien = l;
      points = [this.centre(l.lien.vers)];
    }
    // Le morceau du but est atteint : on finit au but lui-même.
    if (points.length > 1) points.pop();
    points.push(but);
    this.tendre(points, etapes);
    return { depart, etapes };
  }
  private tendre(points: readonly Vec[], etapes: Etape[]): void {
    const cumul = [0];
    const longueurs = [0];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const c = this.droit(a, b);
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      longueurs.push(longueurs[i - 1]! + l);
      cumul.push(cumul[i - 1]! + (c < Infinity ? c : l * 1.5));
    }
    for (let i = 0; i < points.length - 1; ) {
      let j = i + 1;
      while (j + 1 < points.length && this.droit(points[i]!, points[j + 1]!) <= (cumul[j + 1]! - cumul[i]!) * TOLERANCE) j++;
      const [a, b] = [points[i]!, points[j]!];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / ETAPE));
      const prix = (cumul[j]! - cumul[i]!) / (longueurs[j]! - longueurs[i]! || 1);
      for (let s = 1; s <= n; s++) etapes.push({ prix, p: s === n ? b : { x: a.x + ((b.x - a.x) * s) / n, y: a.y + ((b.y - a.y) * s) / n } });
      i = j;
    }
  }
  /** Ce que coûte un trait droit d'après la carte ; Infinity s'il touche l'eau, la montagne ou un bloc regardé case par case. */
  private droit(a: Vec, b: Vec): number {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(l / MESURE));
    let somme = 0;
    for (let i = 0; i <= n; i++) {
      const [x, y] = [Math.floor(a.x + ((b.x - a.x) * i) / n), Math.floor(a.y + ((b.y - a.y) * i) / n)];
      const c = this.precis.has(this.blocDe(x, y)) ? 0 : this.gros.coutDe(y * this.g.cote + x);
      if (!c) return Infinity;
      somme += c;
    }
    return (somme * l) / (n + 1);
  }
}
