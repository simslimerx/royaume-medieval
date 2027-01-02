import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { carreaux } from '../textures';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { type Ctx, type EtatFeu, type Plan, eclairage, ferrure, filet, moellon, objetMeuble, onduler, patine, rondin } from './outils';

/** Foyers : le feu brûle et éclaire la nuit, sauf dans une pièce où personne ne veille (`env.eteint`) : il ne reste que cendres et bûches.
 * `Plan.feu` le tient éteint à toute heure, garni de bûches neuves ou réduit à ses cendres. */

/** Langues de feu vues du dessus ; elles ondulent avec le temps. */
export function flammes(ctx: Ctx, x: number, y: number, rx: number, ry: number, graine: number, temps: number): void {
  // Plusieurs touffes de langues qui tournent toutes dans le même sens, comme un feu qui tourbillonne.
  const touffes = [
    { x: -0.42, y: 0.12, r: 0.62, g: 1 },
    { x: 0.44, y: 0.02, r: 0.58, g: 2 },
    { x: 0.02, y: -0.05, r: 0.86, g: 3 },
  ];
  const n = 6;
  const pas = (Math.PI * 2) / n;
  ctx.save();
  ctx.translate(x, y);
  const couche = (k: number, couleur: string, contour?: string): void => {
    ctx.beginPath();
    for (const f of touffes) {
      const p = (a: number, r: number): [number, number] => [(f.x + Math.cos(a) * r * k * f.r) * rx, (f.y + Math.sin(a) * r * k * f.r) * ry];
      const base = graine + f.g;
      ctx.moveTo(...p(base - pas / 2, 0.56));
      for (let i = 0; i < n; i++) {
        const a = base + i * pas;
        const t = 0.84 + 0.4 * hacher(graine, i, f.g) + 0.1 * bruit1(temps * 5 + i * 3, base);
        const boucle = pas * (0.55 + 0.35 * hacher(graine, i, f.g, 2)) + 0.12 * bruit1(temps * 4 + i, base + 1);
        ctx.bezierCurveTo(...p(a - pas * 0.3, t * 0.85), ...p(a + pas * 0.1, t * 0.95), ...p(a + boucle, t));
        ctx.bezierCurveTo(...p(a + pas * 0.42, t * 0.8), ...p(a + pas * 0.36, 0.6), ...p(a + pas / 2, 0.56));
      }
      ctx.closePath();
    }
    if (contour) {
      ctx.strokeStyle = contour;
      ctx.lineWidth = 0.03;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.fillStyle = couleur;
    ctx.fill();
  };
  couche(1, '#d64a1f', '#5a1c18');
  couche(0.8, '#f27c2c');
  couche(0.58, PALETTE.flamme);
  couche(0.32, '#fff0b8');
  ctx.restore();
}

/** Cendres et charbons rougeoyants. */
export function braises(ctx: Ctx, zone: readonly Vec[], x: number, y: number, rx: number, ry: number, graine: number, n: number, eteint = false): void {
  ctx.save();
  tracer(ctx, zone);
  ctx.clip();
  if (!eteint) for (const [k, a] of [[1, 0.3], [0.75, 0.35], [0.5, 0.4]] as const) remplir(ctx, ovale(x, y, rx * k, ry * k, graine, 0.12), alpha(PALETTE.braise, a));
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 1) * 6.283;
    const d = Math.sqrt(hacher(graine, i, 2));
    const t = 0.018 + 0.018 * hacher(graine, i, 3);
    const chaud = !eteint && hacher(graine, i, 4) > d * 0.8;
    const charbon = ovale(x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, t, t * 0.8, graine + i, 0.25, a, 8);
    remplir(ctx, charbon, chaud ? (i % 3 ? '#f08a3a' : '#ffd070') : '#3c2a2c');
    filet(ctx, charbon, alpha(chaud ? '#8a2614' : PALETTE.encre, 0.8), 0.01, true);
  }
  ctx.restore();
}

/** Bûche entamée par le feu. */
export const buche = (ctx: Ctx, x: number, y: number, L: number, angle: number, graine: number, W = 0.085): void => rondin(ctx, x, y, L, W, '#6b4329', { angle, graine, brule: true });

/** Cendres froides : un lit gris clair aux bords flous, quelques charbons morts. */
export function cendres(ctx: Ctx, zone: readonly Vec[], x: number, y: number, rx: number, ry: number, graine: number, n: number): void {
  ctx.save();
  tracer(ctx, zone);
  ctx.clip();
  for (const [k, c, a] of [[1.02, '#8d8580', 0.55], [0.84, '#a9a19a', 0.6], [0.58, '#c3bcb3', 0.6], [0.3, '#d8d2c8', 0.55]] as const) remplir(ctx, ovale(x + rx * 0.05 * k, y - ry * 0.04, rx * k, ry * k, graine + k * 10, 0.16, 0, 26), alpha(c, a));
  // Poudre en petits tas, puis des restes de charbon sur les bords.
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 11) * 6.283;
    const d = Math.sqrt(hacher(graine, i, 12)) * 0.95;
    const t = 0.012 + 0.02 * hacher(graine, i, 13);
    const f = ovale(x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, t * 1.3, t * 0.8, graine + i, 0.25, a, 8);
    if (i % 5) remplir(ctx, f, alpha(i % 2 ? '#e6e0d6' : '#7a716d', 0.45));
    else {
      remplir(ctx, f, '#3c2f31');
      filet(ctx, f, alpha(PALETTE.encre, 0.75), 0.009, true);
    }
  }
  ctx.restore();
}

/** Lit du feu selon son état : braises (ou charbons éteints) sous les bûches, ou cendres froides. */
export function litDeFeu(ctx: Ctx, etat: EtatFeu | undefined, zone: readonly Vec[], x: number, y: number, rx: number, ry: number, graine: number, n: number, eteint = false): void {
  if (etat === 'vide') cendres(ctx, zone, x, y, rx, ry, graine, n);
  else braises(ctx, zone, x, y, rx, ry, graine, etat ? Math.round(n / 3) : n, eteint || !!etat);
}

/** Bûche du foyer : entamée d'ordinaire, neuve quand le feu est seulement garni, absente quand il est vide. */
export function buchePour(ctx: Ctx, etat: EtatFeu | undefined, x: number, y: number, L: number, angle: number, graine: number, W = 0.085): void {
  if (etat === 'garni') rondin(ctx, x, y, L, W * 1.08, ['#a07045', '#8f6340', '#b08153'][Math.floor(hacher(graine, 14) * 3)]!, { angle, graine });
  else if (!etat) buche(ctx, x, y, L, angle, graine, W);
}

/** Petit bois croisé, là où le feu brûle d'ordinaire sans bûche visible. */
export function petitBois(ctx: Ctx, x: number, y: number, rx: number, ry: number, graine: number, n = 3): void {
  for (let i = 0; i < n; i++) buchePour(ctx, 'garni', x + (hacher(graine, i, 15) - 0.5) * rx * 0.3, y + ((i + 0.5) / n - 0.5) * ry * 1.1, rx * 1.7, (hacher(graine, i, 16) - 0.5) * 0.7, graine + i, Math.min(0.075, (ry * 1.5) / n));
}

/** Marmite de fonte pleine de soupe. */
export function chaudron(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.015);
  ombreContact(ctx, forme, 0.05, 0.6);
  for (const s of [-1, 1]) {
    const anse = [{ x: x + s * r * 0.9, y: y - 0.035 }, { x: x + s * (r + 0.035), y: y - 0.025 }, { x: x + s * (r + 0.035), y: y + 0.025 }, { x: x + s * r * 0.9, y: y + 0.035 }];
    filet(ctx, anse, PALETTE.encre, 0.03);
    filet(ctx, anse, eclaircir(PALETTE.fer, 0.3), 0.011);
  }
  remplir(ctx, forme, '#46454d');
  bomber(ctx, forme, 0.7);
  contourEncre(ctx, forme, { ep: 0.024, graine });
  const soupe = ovale(x, y, r * 0.76, r * 0.76, graine + 1, 0.015);
  remplir(ctx, soupe, '#b0702c');
  for (let i = 0; i < 9; i++) {
    const a = hacher(graine, i, 7) * 6.28;
    const d = r * 0.58 * Math.sqrt(hacher(graine, i, 8));
    remplir(ctx, ovale(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.016, 0.013, i, 0.2), ['#d9572c', '#8fa046', '#ecd08a'][i % 3]!);
  }
  ombreInterne(ctx, soupe, 0.04, 0.6);
  contourEncre(ctx, soupe, { ep: 0.018, graine: graine + 1 });
}

/** Rangée de blocs dans une bande horizontale. `g` : numéro de la rangée, pour qu'elles soient toutes différentes. */
export function rangee(ctx: Ctx, graine: number, x0: number, x1: number, y0: number, y1: number, n: number, g: number, teinte: string, suie = 0): void {
  const jeu = 0.005;
  const parts = Array.from({ length: n }, (_, i) => 1 + (hacher(graine, i, g) - 0.5) * 0.5);
  const somme = parts.reduce((a, b) => a + b);
  let u = x0;
  parts.forEach((q, i) => {
    const w = (q / somme) * (x1 - x0);
    moellon(ctx, onduler(rectangleArrondi(u + w / 2, (y0 + y1) / 2, w - 2 * jeu, y1 - y0 - 2 * jeu, 0.022), 0.006, graine + i + g), teinte, graine * 3 + i + g * 10, { suie });
    u += w;
  });
}

export function atrePierre(p: Plan) {
  const { l, h, modele, graine } = p;
  const x = l / 2;
  const y = h / 2;
  const pierre = p.nuance(p.teinte ?? (modele ? '#b3a48e' : PALETTE.pierre), 1, 0.07);
  const contour = rectangleArrondi(0, 0, l, h, 0.02);
  const feuY = modele ? 0.02 : 0.03;
  const feuX = modele ? -0.13 : 0;

  if (modele === 1) {
    // Margelle en demi-cercle vers la pièce, chaudron posé près du feu.
    const n = 9;
    const cy = -0.12;
    const arc = (a: number, k: number): Vec => ({ x: Math.cos(a) * (x - k), y: cy + Math.sin(a) * (y - cy - k) });
    const ep = 0.15;
    const forme: Vec[] = [{ x: -x, y: -y }, { x, y: -y }, ...Array.from({ length: 21 }, (_, i) => arc((i / 20) * Math.PI, 0))];
    return [
      objetMeuble(
        p,
        forme,
        (ctx, env) => {
          remplir(ctx, forme, assombrir(pierre, 0.65));
          const sol: Vec[] = [{ x: -x + ep, y: -y + 0.12 }, { x: x - ep, y: -y + 0.12 }, ...Array.from({ length: 21 }, (_, i) => arc((i / 20) * Math.PI, ep - 0.01))];
          carreaux(ctx, sol, { teinte: '#7f4a3a', taille: 0.09, decale: true, graine });
          remplir(ctx, ovale(feuX, feuY, 0.34, 0.24, graine, 0.2), alpha('#241a1e', 0.65));
          ombreInterne(ctx, sol, 0.16, 0.7);
          litDeFeu(ctx, p.feu, sol, feuX, feuY, 0.27, 0.17, graine, 34, env.eteint);
          buchePour(ctx, p.feu, feuX - 0.02, feuY - 0.08, 0.46, 0.12, graine + 1);
          buchePour(ctx, p.feu, feuX + 0.03, feuY + 0.09, 0.44, -0.16, graine + 2);
          buchePour(ctx, p.feu, feuX, feuY, 0.42, 0.75, graine + 3, 0.075);
          if (!env.eteint && !p.feu) flammes(ctx, feuX, feuY, 0.19, 0.155, graine, env.temps);
          chaudron(ctx, 0.33, 0.015, 0.145, graine + 4);
          for (let i = 0; i < n; i++) {
            const g = 0.012;
            const a0 = (i / n) * Math.PI + g;
            const a1 = ((i + 1) / n) * Math.PI - g;
            const am = (a0 + a1) / 2;
            moellon(ctx, onduler([arc(a0, 0.005), arc(am, 0), arc(a1, 0.005), arc(a1, ep), arc(am, ep), arc(a0, ep)], 0.007, graine + i), pierre, graine * 5 + i, {});
          }
          rangee(ctx, graine, -x, x, -y, -y + 0.2, 6, 3, eclaircir(pierre, 0.08));
          suieDuFond(ctx, feuX, -y + 0.2, 0.3);
          patine(ctx, forme, p, 0.1);
          contourEncre(ctx, forme, { ep: 0.042, graine });
        },
        () => [eclairage(p, feuX, feuY)],
      ),
    ];
  }

  // Âtre droit : fond épais, deux piliers carrés, dalles de seuil.
  const pilier = 0.24;
  const seuil = y - 0.15;
  const fond = -y + 0.17;
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        remplir(ctx, contour, assombrir(pierre, 0.65));
        const ame = rectangle(0, (fond + seuil) / 2, l - 2 * pilier + 0.04, seuil - fond + 0.04);
        remplir(ctx, ame, '#4d3a36');
        remplir(ctx, ovale(0, feuY, 0.42, 0.22, graine, 0.15), alpha('#8a7b74', 0.5));
        ombreInterne(ctx, ame, 0.16, 0.8);
        litDeFeu(ctx, p.feu, ame, 0, feuY, 0.4, 0.17, graine, 44, env.eteint);
        buchePour(ctx, p.feu, 0.01, feuY - 0.08, 0.66, 0.05, graine + 1, 0.095);
        buchePour(ctx, p.feu, -0.02, feuY + 0.09, 0.64, -0.07, graine + 2, 0.095);
        buchePour(ctx, p.feu, 0.02, feuY + 0.01, 0.52, 0.42, graine + 3, 0.08);
        if (!env.eteint && !p.feu) flammes(ctx, 0, feuY, 0.23, 0.15, graine, env.temps);
        rangee(ctx, graine, -x, x, seuil, y, 4, 5, assombrir(eclaircir(pierre, 0.1), 0.06));
        ombreInterne(ctx, rectangle(0, seuil + 0.03, l - 2 * pilier, 0.06), 0.03, 0.3);
        rangee(ctx, graine, -x, x, -y, fond, 5, 6, eclaircir(pierre, 0.06));
        for (const s of [-1, 1]) {
          const cx = s * (x - pilier / 2);
          const haut = rectangleArrondi(cx, (fond + seuil + 0.05) / 2, pilier + 0.02, seuil + 0.05 - fond, 0.02);
          ombreContact(ctx, haut, 0.05, 0.55);
          moellon(ctx, onduler(haut, 0.006, graine + s), eclaircir(pierre, 0.18), graine + 30 + s, { ep: 0.032 });
          filet(ctx, decaler(haut, -0.045), alpha(PALETTE.encreDouce, 0.55), 0.013, true);
        }
        suieDuFond(ctx, 0, fond, 0.36);
        patine(ctx, contour, p, 0.1);
        contourEncre(ctx, contour, { ep: 0.042, graine });
      },
      () => [eclairage(p, 0, 0.06)],
    ),
  ];
}

/** Traces noires sur les pierres du fond. */
export function suieDuFond(ctx: Ctx, x: number, y: number, r: number): void {
  for (const k of [1, 0.7, 0.4]) {
    ctx.fillStyle = alpha('#1d1418', 0.2);
    ctx.beginPath();
    ctx.ellipse(x, y, r * k, 0.13 * k, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
}

export function foyer(p: Plan) {
  const { l, h, modele, graine } = p;
  const r = Math.min(l, h) / 2;
  const n = modele ? 8 : 10;
  const taille = modele ? 0.115 : 0.1;
  const contour = ovale(0, 0, l / 2 - 0.01, h / 2 - 0.01, graine, 0.02);
  const pierre = p.teinte ?? (modele ? '#a99a86' : '#988f86');
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        const lit = ovale(0, 0, r - 0.07, r - 0.07, graine, 0.06);
        remplir(ctx, lit, '#6d5f5a');
        for (const k of [0.85, 0.65, 0.45]) remplir(ctx, ovale(0, 0, r * k, r * k, graine + 1, 0.14), alpha('#231820', 0.3));
        litDeFeu(ctx, p.feu, lit, 0, 0, r * 0.62, r * 0.62, graine, modele ? 75 : 40, env.eteint);
        ombreInterne(ctx, lit, 0.09, 0.55);
        if (modele === 0) {
          for (let i = 0; i < 4; i++) {
            const a = 0.4 + p.tirage(3) + i * 1.57 + (p.tirage(10 + i) - 0.5) * 0.4;
            buchePour(ctx, p.feu, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.72, a, graine + i, 0.08);
          }
          if (!env.eteint && !p.feu) flammes(ctx, 0, 0, r * 0.38, r * 0.38, graine, env.temps);
        }
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + (p.tirage(20 + i) - 0.5) * 0.14 + graine;
          const t = taille * (0.92 + 0.22 * p.tirage(30 + i));
          const d = r - taille * 0.9;
          const forme = modele
            ? rectangleArrondi(Math.cos(a) * d, Math.sin(a) * d, t * 1.55, t * 2.35, 0.035, a)
            : ovale(Math.cos(a) * d, Math.sin(a) * d, t * 0.88, t * 1.08, graine + i, 0.11, a);
          ombreContact(ctx, forme, 0.03, 0.5);
          moellon(ctx, modele ? onduler(forme, 0.012, graine + i) : forme, p.nuance(pierre, 40 + i, 0.12), graine * 3 + i, { rond: !modele, ep: 0.028 });
          // Face interne noircie par le feu.
          ctx.save();
          tracer(ctx, forme);
          ctx.clip();
          remplir(ctx, ovale(0, 0, r - taille * 1.45, r - taille * 1.45, graine, 0.04), alpha('#1d1418', 0.4));
          ctx.restore();
        }
        if (modele) {
          // Sous la grille, il ne reste que les braises : garnie, elle attend trois bûches.
          if (p.feu === 'garni') petitBois(ctx, 0, 0, r * 0.48, r * 0.46, graine, 4);
          if (!env.eteint && !p.feu) flammes(ctx, -0.09, 0.1, 0.1, 0.1, graine, env.temps);
          if (!env.eteint && !p.feu) flammes(ctx, 0.11, -0.07, 0.085, 0.085, graine + 1, env.temps + 2);
          // Grille de fer posée en travers.
          const gl = r * 1.3;
          for (const k of [-1, 1]) ferrure(ctx, 0, k * r * 0.4, gl, 0.03, { graine: graine + k });
          for (let k = 0; k < 6; k++) ferrure(ctx, (k / 5 - 0.5) * gl * 0.86, 0, r * 0.95, 0.019, { angle: Math.PI / 2, graine: graine + k });
        }
      },
      () => [eclairage(p, 0, 0, modele ? 0.87 : 1)],
    ),
  ];
}
