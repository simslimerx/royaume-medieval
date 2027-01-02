import type { Env, ObjetScene, Vec } from '../../rendu/contrat';
import type { BalayeurFeuillage, Feuillage } from '../../rendu/exterieur/feuillage';
import { aire } from '../../rendu/formes';

/**
 * Les ombres portées glissent avec l'heure : les repeindre serait la dépense la plus lourde du jeu.
 * Or chaque point d'une ombre vaut toujours « point au sol + hauteur × direction du soleil ».
 * On fait donc dessiner l'ombre UNE fois dans un faux contexte qui note les polygones, pour trois
 * soleils différents ; on en déduit la hauteur de chaque point, et la carte graphique déplace
 * ensuite les sommets elle-même, à chaque image, pour presque rien.
 */

export interface Decoupe {
  /** Vrai : on dessine HORS des polygones ; faux : seulement dedans. */
  hors: boolean;
  polys: Vec[][];
}

interface Tache {
  poly: Vec[];
  decoupe: Decoupe | null;
  /** Largeur du trait, si la forme est une ligne (corde, câble) et non une surface. */
  trait?: number;
}

/** Silhouette de feuillage à tamponner du bas au haut de la couronne, dans le repère du monde. */
export interface Tampon {
  x: number;
  y: number;
  angle: number;
  echelle: number;
  bas: number;
  haut: number;
  pointe: number;
  /** Écart entre deux tampons, en mètres. */
  pas: number;
  feuillage: Feuillage;
}

type Matrice = [number, number, number, number, number, number];

/** Ce que les dessins lisent d'une DOMMatrix. */
export interface Repere {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  inverse(): Repere;
  multiply(n: Pick<Repere, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>): Repere;
  transformPoint(p: { x?: number; y?: number }): Vec;
}

const produit = ([a, b, c, d, e, f]: Matrice, n: Matrice): Matrice => [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f];

/** Une matrice écrasée n'a pas d'inverse : des NaN, comme DOMMatrix. */
export function repere(m: Matrice): Repere {
  const [a, b, c, d, e, f] = m;
  return {
    a, b, c, d, e, f,
    inverse() {
      const det = a * d - b * c;
      return repere(det ? [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det] : [NaN, NaN, NaN, NaN, NaN, NaN]);
    },
    multiply: (n) => repere(produit(m, [n.a, n.b, n.c, n.d, n.e, n.f])),
    transformPoint: ({ x = 0, y = 0 }) => ({ x: a * x + c * y + e, y: b * x + d * y + f }),
  };
}

/**
 * Le grand rectangle est d'ordinaire hors d'atteinte. S'il serre les trous (un carreau de champ, dont l'ombre s'arrête à ses voisins),
 * ce qui l'entoure devient un trou de plus : quatre bandes.
 */
function autour(cadre: readonly Vec[], trous: readonly Vec[][]): Vec[][] {
  const bornes = (pts: readonly Vec[]): [number, number, number, number] => [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))];
  if (!cadre.length || !trous.some((t) => t.length)) return [];
  const [x0, y0, x1, y1] = bornes(cadre);
  const [a0, b0, a1, b1] = bornes(trous.flat());
  if (Math.min(a0 - x0, b0 - y0, x1 - a1, y1 - b1) > 3) return [];
  const L = 9;
  const bande = (p: number, q: number, r: number, s: number): Vec[] => [{ x: p, y: q }, { x: r, y: q }, { x: r, y: s }, { x: p, y: s }];
  return [bande(x0 - L, y0 - L, x1 + L, y0), bande(x0 - L, y1, x1 + L, y1 + L), bande(x0 - L, y0, x0, y1), bande(x1, y0, x1 + L, y1)];
}

/** Faux contexte de canevas : comprend juste ce dont les fonctions d'ombre se servent, et refuse le reste. */
class Carnet implements BalayeurFeuillage {
  fillStyle = '#000';
  strokeStyle = '#000';
  globalAlpha = 1;
  lineWidth = 0.02;
  lineCap = 'butt';
  lineJoin = 'miter';
  readonly taches: Tache[] = [];
  readonly tampons: Tampon[] = [];
  /** Rectangles colorés (fenêtres qui luisent sous le toit). */
  readonly pastilles: { poly: Vec[]; couleur: string }[] = [];
  private m: Matrice = [1, 0, 0, 1, 0, 0];
  private decoupe: Decoupe | null = null;
  private readonly pile: { m: Matrice; decoupe: Decoupe | null }[] = [];
  private chemin: Vec[][] = [];

  private pt(x: number, y: number): Vec {
    const [a, b, c, d, e, f] = this.m;
    return { x: a * x + c * y + e, y: b * x + d * y + f };
  }
  save(): void {
    this.pile.push({ m: this.m, decoupe: this.decoupe });
  }
  restore(): void {
    const p = this.pile.pop();
    if (p) ({ m: this.m, decoupe: this.decoupe } = p);
  }
  private multiplier(n: Matrice): void {
    this.m = produit(this.m, n);
  }
  translate(x: number, y: number): void {
    this.multiplier([1, 0, 0, 1, x, y]);
  }
  rotate(t: number): void {
    this.multiplier([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]);
  }
  scale(x: number, y: number): void {
    this.multiplier([x, 0, 0, y, 0, 0]);
  }
  getTransform(): Repere {
    return repere(this.m);
  }
  beginPath(): void {
    this.chemin = [];
  }
  moveTo(x: number, y: number): void {
    this.chemin.push([this.pt(x, y)]);
  }
  lineTo(x: number, y: number): void {
    if (!this.chemin.length) this.chemin.push([]);
    this.chemin[this.chemin.length - 1]!.push(this.pt(x, y));
  }
  closePath(): void {}
  rect(x: number, y: number, l: number, h: number): void {
    this.chemin.push([this.pt(x, y), this.pt(x + l, y), this.pt(x + l, y + h), this.pt(x, y + h)]);
  }
  ellipse(x: number, y: number, rx: number, ry: number, tour: number, a0: number, a1: number): void {
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (Math.max(-6.2832, Math.min(6.2832, a1 - a0)) * i) / n;
      const [u, v] = [Math.cos(a) * rx, Math.sin(a) * ry];
      this.lineTo(x + u * Math.cos(tour) - v * Math.sin(tour), y + u * Math.sin(tour) + v * Math.cos(tour));
    }
  }
  arc(x: number, y: number, r: number, a0: number, a1: number): void {
    this.ellipse(x, y, r, r, 0, a0, a1);
  }
  stroke(): void {
    const [a, b] = this.m;
    for (const poly of this.chemin) if (poly.length >= 2) this.taches.push({ poly, decoupe: this.decoupe, trait: this.lineWidth * Math.hypot(a, b) });
  }
  fill(): void {
    for (const poly of this.chemin) if (poly.length >= 3) this.taches.push({ poly, decoupe: this.decoupe });
  }
  clip(regle?: unknown): void {
    if (this.decoupe) throw new Error('Ombre : une seule découpe à la fois.');
    // « Partout sauf ces pièces » s'écrit : un grand rectangle, puis des trous, en règle « evenodd ».
    this.decoupe = regle === 'evenodd' ? { hors: true, polys: [...this.chemin.slice(1), ...autour(this.chemin[0] ?? [], this.chemin.slice(1))] } : { hors: false, polys: this.chemin };
  }
  fillRect(x: number, y: number, l: number, h: number): void {
    this.pastilles.push({ poly: [this.pt(x, y), this.pt(x + l, y), this.pt(x + l, y + h), this.pt(x, y + h)], couleur: this.fillStyle });
  }
  balayerFeuillage(b: { feuillage: Feuillage; bas: number; haut: number; pointe: number; pas: number }): void {
    const [a, c, , , x, y] = this.m;
    const echelle = Math.hypot(a, c);
    this.tampons.push({ feuillage: b.feuillage, pointe: b.pointe, bas: b.bas * echelle, haut: b.haut * echelle, pas: b.pas * echelle, x, y, angle: Math.atan2(c, a), echelle });
  }
}

const enContexte = (c: Carnet): CanvasRenderingContext2D => c as unknown as CanvasRenderingContext2D;

/** Triangles d'ombre : x, y (au sol) et hauteur, trois nombres par sommet. */
export interface Maillage {
  /** Sommets dessinés sans découpe, puis hors des pièces, puis dans les pièces. */
  sommets: Float32Array;
  libres: number;
  hors: number;
  dedans: number;
  /** Triangles des pièces (même format, hauteur 0), qui servent de pochoir. */
  pochoir: Float32Array;
  hauteurMax: number;
}

/** Indices des triangles d'un polygone simple (découpe des oreilles). */
export function trianguler(poly: readonly Vec[]): number[] {
  const n = poly.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];
  const s = Math.sign(aire(poly)) || 1;
  const reste = Array.from({ length: n }, (_, i) => i);
  const tour = (a: Vec, b: Vec, c: Vec): number => ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * s;
  const res: number[] = [];
  while (reste.length > 3) {
    let coupe = -1;
    for (let i = 0; i < reste.length && coupe < 0; i++) {
      const ia = reste[(i - 1 + reste.length) % reste.length]!;
      const ib = reste[i]!;
      const ic = reste[(i + 1) % reste.length]!;
      const [a, b, c] = [poly[ia]!, poly[ib]!, poly[ic]!];
      if (tour(a, b, c) < -1e-12) continue;
      if (reste.some((k) => k !== ia && k !== ib && k !== ic && tour(a, b, poly[k]!) > 1e-9 && tour(b, c, poly[k]!) > 1e-9 && tour(c, a, poly[k]!) > 1e-9)) continue;
      coupe = i;
    }
    // Polygone croisé ou plat : on prend le premier angle, le résultat reste acceptable.
    const i = Math.max(0, coupe);
    res.push(reste[(i - 1 + reste.length) % reste.length]!, reste[i]!, reste[(i + 1) % reste.length]!);
    reste.splice(i, 1);
  }
  res.push(reste[0]!, reste[1]!, reste[2]!);
  return res;
}

const envSoleil = (env: Env, dx: number, dy: number): Env => ({ ...env, ombre: { dx, dy, force: 1 } });

/** Fait dessiner l'ombre d'un objet dans le carnet et en tire triangles et tampons. */
export function enregistrerOmbre(objets: readonly ObjetScene[], env: Env): { maillage: Maillage | null; tampons: Tampon[] } {
  const [zero, versX, versY] = ([[0, 0], [1, 0], [0, 1]] as const).map(([dx, dy]) => {
    const c = new Carnet();
    for (const o of objets) {
      c.save();
      o.dessinerOmbre?.(enContexte(c), envSoleil(env, dx, dy));
      c.restore();
    }
    return c;
  }) as [Carnet, Carnet, Carnet];
  if (zero.taches.length !== versX.taches.length || zero.taches.length !== versY.taches.length) throw new Error("Ombre : le nombre de formes dépend de l'heure.");

  const libres: number[] = [];
  const hors: number[] = [];
  const dedans: number[] = [];
  const pochoir: number[] = [];
  let hauteurMax = 0;
  /** Les mêmes formes, découpées par une autre pièce : inutile de les garder deux fois. */
  const vus = new Set<string>();
  const decoupes = new Set<Decoupe>();
  zero.taches.forEach(({ poly, decoupe, trait }, k) => {
    const px = versX.taches[k]!.poly;
    const py = versY.taches[k]!.poly;
    if (px.length !== poly.length) throw new Error("Ombre : une forme dépend de l'heure.");
    const pts = poly.map((p, i) => {
      const h = px[i]!.x - p.x;
      if (Math.abs(px[i]!.y - p.y) > 1e-4 || Math.abs(py[i]!.x - p.x) > 1e-4 || Math.abs(py[i]!.y - p.y - h) > 1e-4) throw new Error('Ombre : un point ne suit pas le soleil.');
      hauteurMax = Math.max(hauteurMax, h);
      return { x: p.x, y: p.y, h };
    });
    const cible = !decoupe ? libres : decoupe.hors ? hors : dedans;
    if (decoupe) decoupes.add(decoupe);
    if (cible === dedans) {
      const cle = pts.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.h.toFixed(3)}`).join(';');
      if (vus.has(cle)) return;
      vus.add(cle);
    }
    if (trait) {
      // Chaque tronçon devient un ruban, dont les deux bouts gardent leur propre hauteur.
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!];
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        if (l < 1e-6) continue;
        const nx = (-(b.y - a.y) / l) * trait * 0.5;
        const ny = ((b.x - a.x) / l) * trait * 0.5;
        for (const [p, c] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]] as const) cible.push(p.x + nx * c, p.y + ny * c, p.h);
      }
      return;
    }
    // Un parallélogramme balayé est plat quand le soleil est nul : deux triangles suffisent toujours.
    const t = pts.length === 4 ? [0, 1, 2, 0, 2, 3] : trianguler(pts);
    for (const i of t) cible.push(pts[i]!.x, pts[i]!.y, pts[i]!.h);
  });
  const pieces = [...decoupes].filter((d) => !d.hors).flatMap((d) => d.polys);
  const trous = pieces.length ? pieces : [...decoupes].flatMap((d) => d.polys);
  for (const p of trous) for (const i of trianguler(p)) pochoir.push(p[i]!.x, p[i]!.y, 0);
  const nb = libres.length + hors.length + dedans.length;
  return {
    maillage: nb
      ? { sommets: new Float32Array([...libres, ...hors, ...dedans]), libres: libres.length / 3, hors: hors.length / 3, dedans: dedans.length / 3, pochoir: new Float32Array(pochoir), hauteurMax }
      : null,
    tampons: zero.tampons,
  };
}

/** Rectangles colorés peints par un objet qui ne fait que cela (lueur des fenêtres au pied du toit). */
export function enregistrerPastilles(objet: ObjetScene, env: Env): { poly: Vec[]; couleur: string }[] {
  const c = new Carnet();
  objet.dessiner(enContexte(c), env);
  return c.pastilles;
}
