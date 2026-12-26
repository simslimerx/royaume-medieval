/**
 * Le pays vu en gros : des blocs de 16 m, et dans chacun un numéro par morceau de terre d'un seul tenant. Deux usages : dire si deux cases sont reliées
 * (`peutEtreRelie`), et trouver la grande ligne d'un long trajet (`traversee.ts`). Ne dépend que de la carte, donc calculé une seule fois.
 * Une case n'a pas de numéro à elle : presque tous les blocs sont d'un seul morceau, et seuls les autres gardent leurs 256 cases.
 */

export const BITS = 4;
export const B = 1 << BITS;
/** Le numéro d'une case dans son bloc. */
export const dansBloc = (x: number, y: number): number => ((y & (B - 1)) << BITS) | (x & (B - 1));

export interface Blocs {
  cote: number;
  /** Blocs par côté. */
  nb: number;
  /** Premier morceau de chaque bloc ; ceux d'un bloc se suivent. */
  premier: Int32Array;
  /** Où commencent les cases d'un bloc de plusieurs morceaux dans `cases` ; −1 : un seul morceau, ou aucun. */
  debut: Int32Array;
  /** 0 : on n'y marche pas ; sinon, 1 + rang du morceau dans son bloc. */
  cases: Uint8Array;
  bloc: Int32Array;
  /** Une case du morceau, la plus proche de son milieu. */
  x: Uint16Array;
  y: Uint16Array;
  /** Coût moyen d'un mètre. */
  cout: Float32Array;
  /** Morceaux que l'on peut atteindre à pied : même numéro. À partir de 1. */
  region: Int32Array;
  /** Les voisins du morceau n : `vers`, de `voisins[n]` à `voisins[n + 1]`. */
  voisins: Int32Array;
  vers: Int32Array;
  /** Coût d'une case d'après la carte seule ; 0 : eau ou montagne. */
  coutDe: (k: number) => number;
}

/** Le morceau où se trouve une case, −1 si l'on n'y marche pas. */
export function morceauDe(b: Blocs, x: number, y: number): number {
  const n = (y >> BITS) * b.nb + (x >> BITS);
  const d = b.debut[n]!;
  if (d < 0) return b.coutDe(y * b.cote + x) ? b.premier[n]! : -1;
  const c = b.cases[d + dansBloc(x, y)]!;
  return c ? b.premier[n]! + c - 1 : -1;
}
/** Région d'une case, 0 si l'on n'y marche pas. */
export function regionEn(b: Blocs, k: number): number {
  const x = k % b.cote;
  const m = morceauDe(b, x, (k - x) / b.cote);
  return m < 0 ? 0 : b.region[m]!;
}

/** Une liste d'entiers qui grandit, sans passer par un tableau ordinaire. */
class Liste {
  t = new Int32Array(1 << 14);
  n = 0;
  push(v: number): void {
    if (this.n === this.t.length) {
      const t = new Int32Array(2 * this.n);
      t.set(this.t);
      this.t = t;
    }
    this.t[this.n++] = v;
  }
}

export function decouperEnBlocs(cote: number, coutDe: (k: number) => number): Blocs {
  const nb = Math.ceil(cote / B);
  const premier = new Int32Array(nb * nb + 1);
  const debut = new Int32Array(nb * nb).fill(-1);
  const [blocs, xs, ys, couts] = [new Liste(), new Liste(), new Liste(), [] as number[]];
  let cases = new Uint8Array(1 << 16);
  let pris = 0;
  const ici = new Uint8Array(B * B);
  const prix = new Float32Array(B * B);
  const pile = new Uint8Array(B * B);
  for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
    const b = by * nb + bx;
    premier[b] = blocs.n;
    const [l, h] = [Math.min(B, cote - bx * B), Math.min(B, cote - by * B)];
    if (l < B || h < B) prix.fill(0);
    let [terre, total] = [0, 0];
    for (let y = 0; y < h; y++) for (let x = 0, k = (by * B + y) * cote + bx * B; x < l; x++, k++) {
      const c = coutDe(k);
      prix[(y << BITS) | x] = c;
      if (c) terre++;
      total += c;
    }
    if (!terre) continue;
    // Le cas ordinaire : de la terre partout, donc un seul morceau.
    if (terre === l * h) {
      blocs.push(b);
      couts.push(total / terre);
      xs.push(bx * B + ((l - 1) >> 1));
      ys.push(by * B + ((h - 1) >> 1));
      continue;
    }
    ici.fill(0);
    let n = 0;
    for (let d = 0; d < B * B; d++) {
      if (ici[d] || !prix[d]) continue;
      ici[d] = ++n;
      let haut = 0;
      pile[haut++] = d;
      let [compte, somme, sx, sy] = [0, 0, 0, 0];
      while (haut) {
        const c = pile[--haut]!;
        const [x, y] = [c & (B - 1), c >> BITS];
        compte++;
        somme += prix[c]!;
        sx += x;
        sy += y;
        if (x > 0 && prix[c - 1] && !ici[c - 1]) [ici[c - 1], pile[haut++]] = [n, c - 1];
        if (x < B - 1 && prix[c + 1] && !ici[c + 1]) [ici[c + 1], pile[haut++]] = [n, c + 1];
        if (y > 0 && prix[c - B] && !ici[c - B]) [ici[c - B], pile[haut++]] = [n, c - B];
        if (y < B - 1 && prix[c + B] && !ici[c + B]) [ici[c + B], pile[haut++]] = [n, c + B];
      }
      blocs.push(b);
      couts.push(somme / compte);
      const m = milieuDe(ici, n, sx / compte, sy / compte);
      xs.push(bx * B + (m & (B - 1)));
      ys.push(by * B + (m >> BITS));
    }
    if (n < 2) continue;
    if (pris + B * B > cases.length) {
      const t = new Uint8Array(2 * cases.length);
      t.set(cases);
      cases = t;
    }
    cases.set(ici, pris);
    debut[b] = pris;
    pris += B * B;
  }
  premier[nb * nb] = blocs.n;
  const r: Blocs = {
    cote, nb, premier, debut, cases: cases.slice(0, pris), bloc: blocs.t.slice(0, blocs.n), x: Uint16Array.from(xs.t.subarray(0, blocs.n)), y: Uint16Array.from(ys.t.subarray(0, blocs.n)), cout: Float32Array.from(couts),
    region: new Int32Array(blocs.n), voisins: new Int32Array(blocs.n + 1), vers: new Int32Array(0), coutDe,
  };
  relier(r);
  return r;
}
/** La case du morceau `n` la plus proche de (x, y). */
export function milieuDe(ici: Uint8Array, n: number, x: number, y: number): number {
  const c = (Math.round(y) << BITS) | Math.round(x);
  if (ici[c] === n) return c;
  let [mieux, d] = [0, Infinity];
  for (let k = 0; k < B * B; k++) {
    if (ici[k] !== n) continue;
    const e = ((k & (B - 1)) - x) ** 2 + ((k >> BITS) - y) ** 2;
    if (e < d) [mieux, d] = [k, e];
  }
  return mieux;
}

/** Qui touche qui, d'un bloc à l'autre, par un côté ou par un coin libre ; puis les régions. */
function relier(r: Blocs): void {
  const { cote, nb } = r;
  const n = r.bloc.length;
  const [de, vers] = [new Liste(), new Liste()];
  const joindre = (a: number, b: number, depuis: number): void => {
    if (a < 0 || b < 0) return;
    for (let i = depuis; i < de.n; i++) if (de.t[i] === a && vers.t[i] === b) return;
    de.push(a);
    vers.push(b);
  };
  const racines = Int32Array.from({ length: n }, (_, i) => i);
  const racine = (i: number): number => {
    while (racines[i] !== i) i = racines[i] = racines[racines[i]!]!;
    return i;
  };
  for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
    const [x1, y1] = [bx * B + B, by * B + B];
    const depuis = de.n;
    if (x1 < cote) for (let y = by * B; y < Math.min(cote, y1); y++) joindre(morceauDe(r, x1 - 1, y), morceauDe(r, x1, y), depuis);
    if (y1 < cote) for (let x = bx * B; x < Math.min(cote, x1); x++) joindre(morceauDe(r, x, y1 - 1), morceauDe(r, x, y1), depuis);
    if (x1 >= cote || y1 >= cote) continue;
    const [a, b, c, d] = [morceauDe(r, x1 - 1, y1 - 1), morceauDe(r, x1, y1 - 1), morceauDe(r, x1 - 1, y1), morceauDe(r, x1, y1)];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    joindre(a, d, depuis);
    joindre(b, c, depuis);
  }
  for (let i = 0; i < de.n; i++) {
    r.voisins[de.t[i]! + 1]!++;
    r.voisins[vers.t[i]! + 1]!++;
    racines[racine(de.t[i]!)] = racine(vers.t[i]!);
  }
  for (let i = 0; i < n; i++) r.voisins[i + 1]! += r.voisins[i]!;
  const place = r.voisins.slice();
  r.vers = new Int32Array(2 * de.n);
  for (let i = 0; i < de.n; i++) {
    r.vers[place[de.t[i]!]!++] = vers.t[i]!;
    r.vers[place[vers.t[i]!]!++] = de.t[i]!;
  }
  let numero = 0;
  for (let i = 0; i < n; i++) {
    const q = racine(i);
    r.region[i] = r.region[q] || (r.region[q] = ++numero);
  }
}
