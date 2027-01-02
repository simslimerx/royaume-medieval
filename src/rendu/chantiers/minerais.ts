import { hacher } from '../alea';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, polygoneRegulier, rectangleArrondi } from '../formes';
import { filet } from '../meubles/outils';
import { alpha, assombrir, eclaircir, varierDe } from '../palette';
import { type IdBrut, TEINTES_BRUTES } from '../ressources/minerais';
import { biseau, bomber, ombreContact } from '../volume';
import { type Ctx, v } from './outils';

/** Ce qui sort de la mine et de la meule, en tas à terre, vu de dessus : mêmes teintes et mêmes signes que les images de ressources. */

export const estBrut = (r: string): r is IdBrut => Object.hasOwn(TEINTES_BRUTES, r);

/** Un caillou de gangue et son minerai. Le minerai couvre près de la moitié : de haut, c'est lui qu'on reconnaît. */
function caillou(ctx: Ctx, id: IdBrut, x: number, y: number, r: number, g: number): void {
  const [gangue, minerai, eclat] = TEINTES_BRUTES[id];
  const f = ovale(x, y, r, r * (0.76 + 0.18 * hacher(g, 1)), g, 0.17, hacher(g, 2) * 3, 9);
  const h = (k: number): number => hacher(g, k) - 0.5;
  ombreContact(ctx, f, 0.05, 0.5);
  remplir(ctx, f, varierDe(gangue, hacher(g, 3), hacher(g, 4), 0.14));
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  const [cx, cy] = [x + h(5) * r * 0.5, y + h(6) * r * 0.4];
  if (id === 'minerai_argent' || id === 'minerai_cuivre') {
    if (id === 'minerai_cuivre') remplir(ctx, ovale(cx + r * 0.4, cy + r * 0.45, r * 0.55, r * 0.42, g, 0.15, 0, 9), eclat);
    const a = hacher(g, 7) * 3;
    const ligne = (b: number, d: number) => v([cx - Math.cos(b) * r * 1.2, cy - Math.sin(b) * r * 1.2], [cx + h(8) * r * 0.4, cy + h(9) * r * 0.4], [cx + Math.cos(b) * r * d, cy + Math.sin(b) * r * d]);
    for (const [l, w] of [[ligne(a, 1.2), 0.42], [ligne(a + 1.3, 0.1), 0.26]] as const) {
      filet(ctx, l, assombrir(minerai, 0.6), r * w + 0.012);
      filet(ctx, l, minerai, r * w);
      filet(ctx, l.map((p) => ({ x: p.x - r * 0.05, y: p.y - r * 0.06 })), eclaircir(minerai, 0.55), r * w * 0.35);
    }
  } else if (id === 'minerai_plomb' || id === 'minerai_etain' || id === 'emeraude_brute' || id === 'diamant_brut') {
    // Cristaux : cubes, prismes, octaèdres, tous vus par le bout.
    const cotes = id === 'emeraude_brute' ? 6 : 4;
    const nb = id === 'diamant_brut' ? 1 : id === 'emeraude_brute' ? 2 : 3;
    for (let k = 0; k < nb; k++) {
      const d = nb === 1 ? 0 : r * 0.42;
      const t = r * (nb === 1 ? 0.62 : nb === 2 ? 0.52 : 0.4);
      const [px, py] = [x + Math.cos(k * (6.283 / nb) + g) * d, y + Math.sin(k * (6.283 / nb) + g) * d];
      const c = polygoneRegulier(px, py, t, cotes, hacher(g, k, 10) * 3);
      remplir(ctx, c, varierDe(minerai, hacher(g, k, 11), 0.5, 0.12));
      remplir(ctx, [c[0]!, c[1]!, { x: px, y: py }], eclat);
      remplir(ctx, [c[2]!, c[3]!, { x: px, y: py }], assombrir(minerai, 0.35));
      filet(ctx, c, alpha('#2a1a16', 0.85), 0.012, true);
    }
  } else {
    // Plaques et paillettes.
    const nb = id === 'lapis_brut' ? 2 : id === 'minerai_fer' ? 2 : 4;
    for (let k = 0; k < nb; k++) {
      const d = r * 0.5;
      const t = r * (nb === 2 ? 0.56 : 0.3);
      const [px, py] = [x + Math.cos(k * (6.283 / nb) + g) * d, y + Math.sin(k * (6.283 / nb) + g) * d];
      const c = ovale(px, py, t, t * 0.8, g + k, nb === 2 ? 0.24 : 0.12, g, nb === 2 ? 7 : 9);
      remplir(ctx, c, minerai);
      remplir(ctx, ovale(px - t * 0.28, py - t * 0.3, t * 0.4, t * 0.28, k, 0.1, 0, 7), eclat);
      filet(ctx, c, alpha(assombrir(minerai, 0.7), 0.85), 0.011, true);
    }
  }
  ctx.restore();
  bomber(ctx, f, 0.35);
  contourEncre(ctx, f, { ep: 0.026, graine: g });
}

/** Une charge de minerai ou de pierres brutes : quatre cailloux autour, un au sommet. */
export function cailloux(ctx: Ctx, id: IdBrut, g: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const a = k * 1.571 + (hacher(g, k, 1) - 0.5) * 0.9;
    const d = k < 4 ? 0.11 + 0.05 * hacher(g, k, 3) : 0.03;
    caillou(ctx, id, Math.cos(a) * d, Math.sin(a) * d, 0.1 + 0.055 * hacher(g, k, 2), g + k * 5);
  }
}

/** Charbon de bois : des bûchettes noires et mates, en vrac, un peu de cendre au bout. */
export function buchettes(ctx: Ctx, g: number, n: number): void {
  const [corps, dos, bout] = TEINTES_BRUTES.charbon_bois;
  for (let k = 0; k < n; k++) {
    const a = (k < 4 ? 0.15 : 1.1) + (hacher(g, k, 1) - 0.5) * 0.7;
    const [l, w] = [0.36 + 0.08 * hacher(g, k, 2), 0.088];
    ctx.save();
    ctx.translate((hacher(g, k, 3) - 0.5) * 0.1, k < 4 ? (k - 1.5) * 0.1 : (k - 4.5) * 0.13);
    ctx.rotate(a);
    const f = rectangleArrondi(0, 0, l, w, 0.014);
    ombreContact(ctx, f, 0.04, 0.5);
    remplir(ctx, f, varierDe(corps, hacher(g, k, 4), 0.5, 0.2));
    remplir(ctx, rectangleArrondi(0, -w * 0.2, l * 0.96, w * 0.36, 0.01), dos);
    for (const u of [-0.3, -0.08, 0.13, 0.32]) filet(ctx, v([u * l, -w / 2], [(u + 0.04) * l, w / 2]), '#120d0f', 0.011);
    remplir(ctx, ovale(l / 2 - 0.012, 0, 0.022, w * 0.42, k, 0.05, 0, 10), bout);
    contourEncre(ctx, f, { ep: 0.022, graine: g + k });
    ctx.restore();
  }
}

/** Charbon de mine : des blocs à cassure nette, luisants. */
export function houille(ctx: Ctx, g: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const a = k * 1.571 + (hacher(g, k, 1) - 0.5) * 0.5;
    const d = k < 4 ? 0.13 : 0.02;
    const r = 0.115 + 0.035 * hacher(g, k, 2);
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
    const f = ovale(x, y, r, r * 0.82, g + k, 0.2, hacher(g, k, 3) * 3, 7);
    ombreContact(ctx, f, 0.05, 0.5);
    remplir(ctx, f, '#34323c');
    biseau(ctx, f, 0.045, 1);
    remplir(ctx, v([x - r * 0.55, y - r * 0.05], [x - r * 0.1, y - r * 0.5], [x + r * 0.25, y - r * 0.4], [x - r * 0.15, y + r * 0.08]), alpha('#aeb8d6', 0.85));
    filet(ctx, v([x + r * 0.35, y - r * 0.25], [x + r * 0.05, y + r * 0.2], [x + r * 0.2, y + r * 0.6]), alpha('#7f88a6', 0.8), 0.014);
    contourEncre(ctx, f, { ep: 0.026, graine: g + k });
  }
}
