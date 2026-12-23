import { describe, expect, it } from 'vitest';
import { type Piece, segmentsMur } from '../src/modele/plan';
import { creerAlea, hacher } from '../src/rendu/alea';
import type { Vec } from '../src/rendu/contrat';
import { aire, boite } from '../src/rendu/formes';
import { type LigneToit, type Toit, calculerToit } from '../src/rendu/maison/geometrie-toit';

/**
 * Jonction des toits de pièces accolées : la surface est continue, et chaque changement de pente porte un trait.
 * Défaut d'origine : un pan clair s'arrêtait net, en rectangle, au milieu d'un pan sombre.
 */
type Contour = [number, number][];
const rect = (x0: number, y0: number, x1: number, y1: number): Contour => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const pieces = (cs: readonly Contour[]): Piece[] => cs.map((c, i) => ({ id: `p${i}`, sol: 'bois', mur: 'bois', contour: c.map(([x, y]) => ({ x, y })) }));
const toit = (cs: readonly Contour[], forme: 'croupe' | 'pignons' = 'croupe'): Toit => {
  const ps = pieces(cs);
  return calculerToit(ps, segmentsMur({ pieces: ps }), 0.4, forme);
};

const MAISONS: Record<string, Contour[]> = {
  'manoir du testeur, 5 pièces': [rect(0, 0, 5.5, 5), rect(5.5, 0, 11.5, 6), rect(11.5, 0, 16, 5), rect(0, 5, 4, 8.5), rect(11.5, 5, 16, 9)],
  'en L, 2 pièces': [rect(0, 0, 8, 5), rect(0, 5, 3.5, 9)],
  'en L, 3 pièces': [rect(0, 0, 5, 5), rect(5, 0, 10, 4), rect(0, 5, 5, 9)],
  'en T, 4 pièces': [rect(0, 0, 4, 4), rect(4, 0, 9, 5), rect(9, 0.5, 13, 4), rect(4.5, 5, 8, 9)],
  'en U, 5 pièces': [rect(0, 0, 4, 4), rect(4, 0, 9, 4), rect(9, 0, 13, 4), rect(0, 4, 4, 8), rect(9, 4, 13, 8)],
  'en U décalé, 6 pièces': [rect(0, 1, 4, 6), rect(4, 0, 7, 5), rect(7, 0, 11, 6), rect(11, 1, 14, 5), rect(0.5, 6, 3.5, 10), rect(11, 5, 14, 9)],
  'en escalier': [rect(0, 0, 4, 4), rect(4, 1.5, 8, 6), rect(8, 3.5, 12, 8)],
  'bloc de quatre': [rect(0, 0, 5, 4), rect(5, 0, 9, 4), rect(0, 4, 4, 8), rect(4, 4, 9, 8)],
  'cour intérieure': [rect(0, 0, 10, 3), rect(0, 3, 3, 8), rect(7, 3, 10, 8), rect(0, 8, 10, 11)],
  'pans coupés': [rect(0, 0, 5.5, 4.5), [[5.5, 0], [8, 0], [9, 1], [9, 4.5], [5.5, 4.5]], [[0, 4.5], [4, 4.5], [4, 7], [3, 8], [1, 8], [0, 7]]],
  'tour au coin': [rect(0, 0, 7, 4), [[7, 0], [9, -2], [12, -1], [12, 4], [7, 4]], [[1, 4], [5, 4], [4.2, 7.5], [1.8, 7.5]]],
};

/** Maison tirée au sort : des rectangles collés les uns aux autres, sans se recouvrir. */
function auHasard(graine: number): Contour[] {
  const alea = creerAlea(graine);
  const demi = (a: number, b: number): number => Math.round(alea.entre(a, b) * 2) / 2;
  const rs = [[0, 0, demi(3, 6), demi(3, 6)]];
  const n = 2 + (graine % 5);
  for (let essai = 0; essai < 80 && rs.length < n; essai++) {
    const [x0, y0, x1, y1] = alea.choix(rs) as [number, number, number, number];
    const [l, h] = [demi(2, 6), demi(2, 6)];
    const dx = demi(-l + 1, x1 - x0 - 1);
    const dy = demi(-h + 1, y1 - y0 - 1);
    const [x, y] = alea.choix([[x0 + dx, y1], [x0 + dx, y0 - h], [x1, y0 + dy], [x0 - l, y0 + dy]]) as [number, number];
    if (rs.every((r) => x >= r[2]! || x + l <= r[0]! || y >= r[3]! || y + h <= r[1]!)) rs.push([x, y, x + l, y + h]);
  }
  return rs.map(([a, b, c, d]) => rect(a!, b!, c!, d!));
}
for (let g = 1; g <= 25; g++) MAISONS[`au hasard n° ${g}`] = auHasard(g);

const dans = (p: readonly Vec[], v: Vec, marge = 0): boolean => {
  const s = Math.sign(aire(p));
  return p.every((a, i) => {
    const b = p[(i + 1) % p.length]!;
    return (((b.x - a.x) * (v.y - a.y) - (b.y - a.y) * (v.x - a.x)) * s) / Math.hypot(b.x - a.x, b.y - a.y) >= marge;
  });
};
const distance = (l: LigneToit, v: Vec): number => {
  const [dx, dy] = [l.b.x - l.a.x, l.b.y - l.a.y];
  const t = Math.max(0, Math.min(1, ((v.x - l.a.x) * dx + (v.y - l.a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(l.a.x + dx * t - v.x, l.a.y + dy * t - v.y);
};
const texte = (v: Vec): string => `(${v.x.toFixed(2)}, ${v.y.toFixed(2)})`;
const PAS = 0.06;

/** Passe d'un point à son voisin sur une grille serrée ; `voir` reçoit les deux points et le pan visible de chacun. */
function parcourir(t: Toit, voir: (p: Vec, q: Vec, i: number, j: number) => void): void {
  const morceaux = t.pans.flatMap((pan, i) => pan.visibles.map((poly) => ({ poly, i })));
  const b = boite(t.emprises.flat());
  const pan = (v: Vec): number => morceaux.find((m) => dans(m.poly, v))?.i ?? -1;
  let dessus: number[] = [];
  for (let y = b.y0 + 0.017; y < b.y1; y += PAS) {
    const ligne: number[] = [];
    for (let x = b.x0 + 0.013, k = 0; x < b.x1; x += PAS, k++) {
      const i = pan({ x, y });
      if (k && i >= 0 && ligne[k - 1]! >= 0) voir({ x, y }, { x: x - PAS, y }, i, ligne[k - 1]!);
      if (dessus.length && i >= 0 && dessus[k]! >= 0) voir({ x, y }, { x, y: y - PAS }, i, dessus[k]!);
      ligne.push(i);
    }
    dessus = ligne;
  }
}

describe.each(Object.entries(MAISONS))('jonction des toits, %s', (_, cs) => {
  it.each(['croupe', 'pignons'] as const)('%s : ni falaise, ni changement de pan sans trait', (forme) => {
    const t = toit(cs, forme);
    const fautes: string[] = [];
    parcourir(t, (p, q, i, j) => {
      if (i === j) return;
      const [f, g] = [t.pans[i]!.altitude, t.pans[j]!.altitude];
      const h = f.a * p.x + f.b * p.y + f.c;
      const h2 = g.a * q.x + g.b * q.y + g.c;
      // Sur un pas, l'altitude ne varie jamais plus que la pente du pan : 1, ou un peu plus quand deux faîtages voisins sont alignés.
      const pente = Math.max(1, Math.hypot(f.a, f.b), Math.hypot(g.a, g.b));
      expect(pente).toBeLessThan(1.5);
      if (Math.abs(h - h2) > PAS * pente + 1e-3) fautes.push(`falaise ${texte(p)}`);
      if (!t.lignes.some((l) => distance(l, p) < PAS * 1.5)) fautes.push(`pas de trait ${texte(p)}`);
    });
    expect(fautes.slice(0, 5)).toEqual([]);
  });

  it('chaque point couvert une seule fois, jusqu’au bout du débord', () => {
    const t = toit(cs);
    const morceaux = t.pans.flatMap((p) => p.visibles);
    const seules = pieces(cs).map((p) => calculerToit([p], segmentsMur({ pieces: [p] }), 0.4).emprises[0]!);
    const b = boite(seules.flat());
    for (let i = 0; i < 1500; i++) {
      const v = { x: b.x0 + hacher(i, 1) * (b.x1 - b.x0), y: b.y0 + hacher(i, 2) * (b.y1 - b.y0) };
      if (seules.some((e) => dans(e, v, 0.01))) expect(morceaux.filter((m) => dans(m, v)).length, texte(v)).toBe(1);
      else if (!seules.some((e) => dans(e, v, -0.01))) expect(t.altitude(v), texte(v)).toBeLessThan(0.02);
    }
  });

  it('chaque trait dit vrai : creux dans une noue, bosse sur un faîtage ou un arêtier', () => {
    const t = toit(cs);
    for (const l of t.lignes) {
      const long = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
      const n = { x: ((l.b.y - l.a.y) / long) * 0.004, y: (-(l.b.x - l.a.x) / long) * 0.004 };
      for (const k of [0.2, 0.5, 0.8]) {
        const m = { x: l.a.x + (l.b.x - l.a.x) * k, y: l.a.y + (l.b.y - l.a.y) * k };
        const pli = t.altitude({ x: m.x + n.x, y: m.y + n.y }) + t.altitude({ x: m.x - n.x, y: m.y - n.y }) - 2 * t.altitude(m);
        if (l.type === 'noue') expect(pli, texte(m)).toBeGreaterThan(0);
        else if (l.type === 'egout') expect(t.altitude(m)).toBeLessThan(1e-3);
        else expect(pli, texte(m)).toBeLessThan(0);
      }
    }
  });
});

describe('réunion de pièces', () => {
  it('quatre pièces en rectangle portent le toit d’une seule grande pièce', () => {
    const t = toit(MAISONS['bloc de quatre']!);
    expect(t.lignes.map((l) => l.type).sort()).toEqual([...Array(4).fill('aretier'), ...Array(4).fill('egout'), 'faitage']);
    expect(t.pans.filter((p) => p.visibles.length)).toHaveLength(4);
  });
  it('des pièces alignées partagent un seul long faîtage', () => {
    const f = toit([rect(0, 0, 4, 4), rect(4, 0, 9, 4), rect(9, 0, 13, 4)]).lignes.filter((l) => l.type === 'faitage');
    expect(f).toHaveLength(1);
    expect(Math.abs(f[0]!.b.x - f[0]!.a.x)).toBeCloseTo(9);
  });
  it('dix-huit pièces en damier : le calcul reste borné', () => {
    const cs = Array.from({ length: 18 }, (_, i) => rect((i % 6) * 3, Math.floor(i / 6) * 3 + (i % 2) * 0.5, (i % 6) * 3 + 3, Math.floor(i / 6) * 3 + 3 + (i % 2) * 0.5));
    const t = toit(cs);
    expect(t.emprises.length).toBeLessThanOrEqual(120);
    expect(t.lignes.length).toBeGreaterThan(8);
  });
});
