import { hacher } from '../alea';
import type { ObjetScene } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { ovale, rectangleArrondi } from '../formes';
import { filet } from '../meubles/outils';
import { neigeDe, verdure } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ombreContact, ombreVolume } from '../volume';
import { bout, brinsCouches, objet, perche, v } from './outils';

/**
 * Ce que pose un chasseur : l'affût, un écran de branches en demi-lune derrière lequel on s'accroupit (l'ouverture vers -x, les bêtes vers +x), et le filet tendu en
 * travers. Tout est centré sur (0, 0) et se pose avec `placer`.
 */
const RAYON = 0.92;
/** `part` : ce qui en est monté, 0..1 ; les piquets d'abord, puis les branches une à une. */
export function creerAffut(graine: number, part = 1): ObjetScene[] {
  const n = 15;
  const a = (i: number): number => -1.75 + (3.5 * i) / (n - 1);
  const piquets = Array.from({ length: 6 }, (_, i) => { const q = -1.7 + (3.4 * i) / 5; return { x: Math.cos(q) * RAYON, y: Math.sin(q) * RAYON }; });
  const faites = Math.round(n * Math.max(0, Math.min(1, (part - 0.12) / 0.88)));
  const branches = Array.from({ length: faites }, (_, k) => {
    const i = (k * 7) % n; const q = a(i) + (hacher(graine, i, 1) - 0.5) * 0.12; const r = RAYON + (hacher(graine, i, 2) - 0.5) * 0.16;
    return { x: Math.cos(q) * r, y: Math.sin(q) * r, a: q + Math.PI / 2 + (hacher(graine, i, 3) - 0.5) * 0.9, l: 0.3 + 0.1 * hacher(graine, i, 4), i };
  });
  return [
    objet('exterieurBas', (ctx, env) => {
      // Les feuilles sèches où il s'assied.
      const f = ovale(0.05, 0, 0.62, 0.66, graine, 0.08, 0, 26);
      ombreContact(ctx, f, 0.03, 0.25);
      remplir(ctx, f, neigeDe(env.climat) > 0.5 ? '#cdb99a' : '#a98a58');
      brinsCouches(ctx, Array.from({ length: 70 }, (_, i) => { const [q, r] = [hacher(graine, i, 11) * 6.28, Math.sqrt(hacher(graine, i, 12)) * 0.6]; return { x: 0.05 + Math.cos(q) * r, y: Math.sin(q) * r }; }), 0.15, 0.6, 2.6, '#b8965c', graine, 0.018);
      for (const [i, p] of piquets.entries()) bout(ctx, p.x, p.y, 0.045, '#8d6a45', graine + i);
    }, { emprise: 1.4, graine, neige: false }),
    objet('meuble', (ctx, env) => {
      const neige = neigeDe(env.climat);
      const vert = verdure('#5d7f3f', env.climat);
      // Deux perches pliées, puis les branches feuillues posées contre.
      if (faites > 2) perche(ctx, Array.from({ length: 13 }, (_, i) => { const q = -1.7 + (3.4 * i) / 12; return { x: Math.cos(q) * RAYON, y: Math.sin(q) * RAYON }; }), 0.05, '#8d6a45');
      for (const b of branches) {
        const f = ovale(b.x, b.y, b.l, 0.17, graine + b.i, 0.16, b.a, 22);
        const t = varierDe(vert, hacher(graine, b.i, 5), hacher(graine, b.i, 6), 0.1);
        ombreContact(ctx, f, 0.05, 0.35);
        remplir(ctx, f, t);
        const [c, s] = [Math.cos(b.a), Math.sin(b.a)];
        for (let j = -4; j <= 4; j++) for (const d of [-1, 1]) { const [x, y] = [b.x + c * j * b.l * 0.21, b.y + s * j * b.l * 0.21]; filet(ctx, v([x, y], [x + (c * 0.06 - s * d * 0.11), y + (s * 0.06 + c * d * 0.11)]), j % 2 ? alpha(eclaircir(t, 0.4), 0.8) : alpha(assombrir(t, 0.4), 0.7), 0.026); }
        filet(ctx, v([b.x - c * b.l, b.y - s * b.l], [b.x + c * b.l * 0.9, b.y + s * b.l * 0.9]), alpha('#5b4028', 0.8), 0.018);
        if (neige > 0.2) remplir(ctx, ovale(b.x - 0.03, b.y - 0.03, b.l * 0.75, 0.1, graine + b.i + 40, 0.2, b.a, 18), alpha('#f4f8ff', 0.85 * neige));
        contourEncre(ctx, f, { ep: 0.022, graine: graine + b.i });
      }
    }, { emprise: 1.4, graine, ombre: (ctx, env) => { for (const b of branches) ombreVolume(ctx, ovale(b.x, b.y, b.l, 0.16, graine + b.i, 0.12, b.a, 14), 0.8, env); }, neige: false }),
  ];
}
/** Un filet tendu entre deux perches, en travers du chemin des bêtes (il barre l'axe des x). */
export function creerFilet(graine: number): ObjetScene[] {
  const L = 1.35;
  return [objet('exterieurBas', (ctx) => {
    const bord = rectangleArrondi(0.08, 0, 0.62, 2 * L, 0.12);
    remplir(ctx, bord, alpha('#e8dcc0', 0.14));
    for (let i = -9; i <= 9; i++) for (const s of [-1, 1]) {
      const y = (i / 9) * L * 0.97;
      const pli = 0.05 * Math.sin(i * 1.7 + graine);
      const b = Math.max(-L, Math.min(L, y + s * 0.42));
      filet(ctx, v([-0.2, y], [0.08 + pli, (y + b) / 2], [0.36, b]), alpha('#6b5638', 0.85), 0.026);
      filet(ctx, v([-0.2, y], [0.08 + pli, (y + b) / 2], [0.36, b]), '#efe3c4', 0.011);
    }
    perche(ctx, v([-0.22, -L], [-0.2, L]), 0.026, '#c9a86a');
    for (const s of [-1, 1]) {
      perche(ctx, v([-0.24, s * L], [0.4, s * L * 1.02]), 0.05, '#8d6a45');
      bout(ctx, -0.24, s * L, 0.05, '#8d6a45', graine + s);
      const chiffon = ovale(-0.3, s * L, 0.07, 0.045, graine + s, 0.12, 0.6, 12);
      remplir(ctx, chiffon, '#f0b93a');
      contourEncre(ctx, chiffon, { ep: 0.014, graine });
    }
    filet(ctx, v([0.38, -L], [0.36, L]), alpha(PALETTE.encre, 0.5), 0.02);
  }, { emprise: 1.6, graine, neige: false, ombre: (ctx, env) => ombreVolume(ctx, rectangleArrondi(-0.2, 0, 0.08, 2 * L, 0.03), 0.6, env) })];
}
