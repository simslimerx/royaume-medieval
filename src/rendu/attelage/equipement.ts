import { botte } from '../chantiers/materiaux';
import { gerbe } from '../chantiers/champs';
import { BOIS_COUPE, bille } from '../chantiers/outils';
import { chargeDUnVoyage, creerTasAuSol, sorteDeTas } from '../chantiers/recoltes';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle } from '../formes';
import { filet, latte } from '../meubles/outils';
import { panier } from '../meubles/vaisselle';
import { sac } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { ATTACHES } from '../personnages/poses';
import { bomber, ombreContact } from '../volume';
import { type Ctx, cerner, pois, symetrique, trait, v } from './pinceaux';

/**
 * Selle, harnais et bât. Tout se règle sur le dos de la bête (`Dos`) : les étoffes en suivent la courbe, les sangles passent par-dessus et
 * disparaissent sous le ventre. L'échine, la croupe et les épaules restent dégagées. Unité : la longueur de la bête.
 */
/** Demi-largeur du corps à cette abscisse. */
export type Dos = (x: number) => number;

export const CUIR = '#6b4028';
export const CUIR_CLAIR = '#94603a';
const METAL = '#d3cab6';

/** Sangle de cuir : cerne, cuir, reflet. */
export function sangle(ctx: Ctx, pts: readonly Vec[], w: number, c = CUIR): void {
  trait(ctx, pts, PALETTE.encre, w + 0.009);
  trait(ctx, pts, c, w);
  trait(ctx, pts, alpha(eclaircir(c, 0.45), 0.65), w * 0.26);
}
export const anneaux = (ctx: Ctx, pts: readonly (readonly [number, number])[], r = 0.01): void => {
  pois(ctx, v(pts), r + 0.0045, PALETTE.encre);
  pois(ctx, v(pts), r, METAL);
};
/** Sangle qui fait le tour du corps : elle bombe sur le dos et s'enfonce dans l'ombre des flancs. */
function ceindre(ctx: Ctx, dos: Dos, x: number, w: number, c = CUIR, recul = 0.014): void {
  const pts = courbe([-1, -0.62, 0, 0.62, 1].map((k) => ({ x: x - recul * k * k, y: k * dos(x) * 1.005 })), 4);
  sangle(ctx, pts, w, c);
  for (const s of [-1, 1]) trait(ctx, [{ x: x - recul, y: s * dos(x) }, { x: x - recul * 0.7, y: s * dos(x) * 0.8 }], alpha(PALETTE.fondOmbre, 0.45), w);
}
/** Étoffe posée sur le dos entre deux abscisses : elle suit les flancs et les dépasse un peu. */
function drap(dos: Dos, x0: number, x1: number, deborde: number): Vec[] {
  const n = 8;
  const bord = (s: number): Vec[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    // Coins arrondis.
    const coin = 1 - 0.13 * (Math.max(0, 1 - t / 0.16) ** 2 + Math.max(0, 1 - (1 - t) / 0.16) ** 2);
    const x = x0 + (x1 - x0) * t;
    return { x, y: s * (dos(x) + deborde) * coin };
  });
  return [...bord(-1), ...bord(1).reverse()];
}
function etoffer(ctx: Ctx, f: readonly Vec[], teinte: string, galon: string, dos: Dos, x0: number, x1: number): void {
  cerner(ctx, [f], 0.0065);
  tracer(ctx, f);
  ctx.fillStyle = teinte;
  ctx.fill();
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  // Le milieu, sur l'échine, prend le jour ; les pans plongent dans l'ombre.
  for (const [k, a] of [[1, 0.3], [0.8, 0.18]] as const) for (const s of [-1, 1]) trait(ctx, Array.from({ length: 7 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 6; return { x, y: s * dos(x) * (k + 0.12) }; }), alpha(PALETTE.fondOmbre, a), dos(x0) * 0.34);
  trait(ctx, [{ x: x0, y: -0.012 }, { x: x1, y: -0.012 }], alpha(PALETTE.jour, 0.2), 0.05);
  ctx.restore();
  const c = { x: (x0 + x1) / 2, y: 0 };
  trait(ctx, f.map((p) => ({ x: c.x + (p.x - c.x) * 0.9, y: p.y * 0.92 })), galon, 0.0085, true);
}

/** Harnais de trait : sellette, croupière, avaloire et, à l'araire, seulement les traits. */
export function harnais(ctx: Ctx, dos: Dos, araire: boolean): void {
  for (const s of [-1, 1]) {
    // Le trait file du collier vers l'arrière, contre le flanc.
    sangle(ctx, courbe([0.12, 0.04, -0.1, -0.22, -0.32, -0.41].map((x) => ({ x, y: s * (x > 0.1 ? dos(x) * 1.02 : Math.max(dos(x), 0.112) * 0.985) })), 3), 0.014);
  }
  if (!araire) {
    // Avaloire : elle entoure les fesses et retient la charrette dans les descentes.
    sangle(ctx, courbe([[-0.17, -0.99], [-0.28, -0.95], [-0.36, -0.86], [-0.402, -0.45], [-0.408, 0], [-0.402, 0.45], [-0.36, 0.86], [-0.28, 0.95], [-0.17, 0.99]].map(([x, k]) => ({ x: x!, y: k! * dos(Math.max(-0.375, x!)) })), 4), 0.017, CUIR_CLAIR);
    ceindre(ctx, dos, -0.27, 0.0125);
  }
  // Croupière sur l'échine, jusque sous la queue.
  sangle(ctx, v([[-0.39, 0], [-0.24, 0], [-0.06, 0]]), 0.0125);
  ceindre(ctx, dos, -0.05, 0.021);
  const x = -0.05;
  const w = dos(x) * 0.6;
  const sellette = symetrique([[x - 0.042, w * 0.5], [x - 0.036, w], [x, w * 1.12], [x + 0.034, w * 0.96], [x + 0.04, w * 0.4]]);
  cerner(ctx, [sellette], 0.006);
  tracer(ctx, sellette);
  ctx.fillStyle = CUIR;
  ctx.fill();
  bomber(ctx, sellette, 0.75);
  trait(ctx, v([[x, -w * 0.9], [x + 0.004, 0], [x, w * 0.9]]), alpha(eclaircir(CUIR, 0.5), 0.5), 0.007);
  anneaux(ctx, [[x + 0.012, -0.046], [x + 0.012, 0.046], [x, -dos(x) * 0.94], [x, dos(x) * 0.94]]);
}

/** Collier rembourré et ses attelles de bois : un anneau autour de la base de l'encolure, couché sur les épaules. */
export function collier(ctx: Ctx, base: number, w: number, a: number): void {
  ctx.save();
  ctx.translate(base, 0);
  ctx.rotate(a);
  for (const s of [-1, 1]) {
    const c = courbe(v([[0.034, 0], [0.026, s * w * 0.5], [-0.004, s * w * 0.92], [-0.05, s * w * 1.08]]), 5);
    trait(ctx, c, PALETTE.encre, 0.051);
    trait(ctx, c, CUIR, 0.04);
    trait(ctx, c.map((p) => ({ x: p.x + 0.006, y: p.y })), alpha(eclaircir(CUIR, 0.45), 0.6), 0.011);
    const b = courbe(v([[0.062, s * 0.006], [0.047, s * w * 0.55], [0.014, s * w * 1.02], [-0.03, s * w * 1.24]]), 5);
    trait(ctx, b, PALETTE.encre, 0.02);
    trait(ctx, b, '#c08a50', 0.0125);
    pois(ctx, [b[b.length - 1]!], 0.011, PALETTE.encre);
    pois(ctx, [b[b.length - 1]!], 0.0075, METAL);
  }
  anneaux(ctx, [[0.02, -w * 0.82], [0.02, w * 0.82]], 0.0085);
  ctx.restore();
}

/** Selle de monte. En mètres depuis son milieu : elle tombe juste sous le cavalier. `x` : ce milieu, `L` : la longueur de la bête. */
export function selle(ctx: Ctx, L: number, x: number, dos: Dos): void {
  const u = (m: number): number => m / L;
  const [x0, x1] = [u(x - 0.36), u(x + 0.3)];
  etoffer(ctx, drap(dos, x0, x1, 0.012), '#34557f', '#dcb75e', dos, x0, x1);
  ceindre(ctx, dos, u(x + 0.09), 0.02, CUIR);
  ctx.save();
  ctx.scale(1 / L, 1 / L);
  ctx.translate(x, 0);
  const { etriers } = ATTACHES;
  for (const s of [-1, 1]) {
    // Quartier de cuir couché sur le flanc, étrivière, étrier.
    const quartier = courbe(v([[-0.12, s * 0.13], [0.0, s * 0.12], [0.15, s * 0.13], [0.2, s * 0.22], [0.13, s * 0.31], [0, s * 0.32], [-0.1, s * 0.25], [-0.12, s * 0.13]]), 4);
    cerner(ctx, [quartier], 0.012);
    remplir(ctx, quartier, assombrir(CUIR_CLAIR, 0.12));
    bomber(ctx, quartier, 0.5);
    const e = { x: etriers.x, y: s * (etriers.y - 0.055) };
    filet(ctx, [{ x: 0.06, y: s * 0.2 }, e], PALETTE.encre, 0.044);
    filet(ctx, [{ x: 0.06, y: s * 0.2 }, e], '#4e2e1e', 0.024);
    // L'arc de l'étrier et sa semelle.
    const arc = courbe(v([[etriers.x - 0.06, s * (etriers.y + 0.025)], [etriers.x - 0.05, s * (etriers.y - 0.035)], [etriers.x, s * (etriers.y - 0.06)], [etriers.x + 0.05, s * (etriers.y - 0.035)], [etriers.x + 0.06, s * (etriers.y + 0.025)], [etriers.x - 0.06, s * (etriers.y + 0.025)]]), 4);
    filet(ctx, arc, PALETTE.encre, 0.04);
    filet(ctx, arc, METAL, 0.02);
  }
  // Siège creusé : large derrière, étroit au garrot.
  const siege = symetrique([[-0.275, 0.1], [-0.24, 0.165], [-0.14, 0.17], [-0.02, 0.118], [0.1, 0.105], [0.19, 0.1], [0.225, 0.045]]);
  cerner(ctx, [siege], 0.013);
  remplir(ctx, siege, CUIR);
  bomber(ctx, siege, 0.55);
  remplir(ctx, symetrique([[-0.2, 0.06], [-0.13, 0.105], [-0.02, 0.07], [0.08, 0.05], [0.12, 0.02]]), alpha(assombrir(CUIR, 0.4), 0.6));
  for (const [pts, ep] of [[v([[-0.205, -0.15], [-0.255, -0.08], [-0.268, 0], [-0.255, 0.08], [-0.205, 0.15]]), 0.042], [v([[0.17, -0.09], [0.205, -0.04], [0.215, 0], [0.205, 0.04], [0.17, 0.09]]), 0.036]] as const) {
    const c = courbe(pts, 4);
    filet(ctx, c, PALETTE.encre, ep + 0.022);
    filet(ctx, c, CUIR_CLAIR, ep);
    filet(ctx, c.map((p) => ({ x: p.x - 0.008, y: p.y - 0.006 })), alpha(eclaircir(CUIR_CLAIR, 0.5), 0.7), ep * 0.3);
  }
  const pommeau = ovale(0.222, 0, 0.034, 0.03, 1, 0, 0, 14);
  remplir(ctx, pommeau, CUIR_CLAIR);
  bomber(ctx, pommeau, 0.7);
  contourEncre(ctx, pommeau, { ep: 0.018, graine: 1 });
  ctx.restore();
}

/** Une demi-charge, couchée le long du flanc : `l` × `w` mètres autour de l'origine. */
function ballotDe(ressource: string, l: number, w: number, g: number): (ctx: Ctx, env: Env) => void {
  const sorte = ressource === 'bois' ? 'bois' : ['planches', 'bois_precieux', 'fer', 'acier', 'cuivre', 'bronze', 'plomb', 'etain'].includes(ressource) ? 'barres' : ressource === 'osier' ? 'bois' : sorteDeTas(ressource);
  switch (sorte) {
    case 'bois': return (ctx) => {
      // Un fagot : trois bûches et une par-dessus.
      for (const [k, y] of [-0.34, 0.34, 0, -0.12].entries()) bille(ctx, (hacher(g, k) - 0.5) * 0.06, y * w * 0.95, l * (0.94 + 0.08 * hacher(g, k, 1)), w * 0.37, varierDe(ressource === 'osier' ? '#a98a4a' : PALETTE.bois, hacher(g, k, 2), hacher(g, k, 3), 0.18), BOIS_COUPE, g + k, (hacher(g, k, 4) - 0.5) * 0.06);
    };
    case 'barres': return (ctx) => {
      const c = ({ planches: '#d6ac6c', bois_precieux: '#8a4a2e', cuivre: '#b56a3c', bronze: '#a5803f' } as Record<string, string>)[ressource] ?? '#85858d';
      for (let k = 0; k < 4; k++) latte(ctx, (hacher(g, k) - 0.5) * 0.05, (k - 1.5) * w * 0.25, l, w * 0.25, varierDe(c, hacher(g, k, 2), 0.5, 0.14), { graine: g + k, ep: 0.02 });
    };
    case 'gerbes': case 'lin': return (ctx) => { for (const [k, y] of [-0.24, 0.24].entries()) gerbe(ctx, 0, y * w, l * 0.5, k ? Math.PI : 0, g + k, sorte === 'lin' ? '#a9a06a' : '#d9aa45'); };
    case 'paille': return (ctx) => botte(ctx, 0, 0, l, w, 0, g);
    case 'foin': return (ctx) => botte(ctx, 0, 0, l, w * 1.05, 0, g, '#b3aa58');
    case 'sacs': return (ctx) => { for (const k of [-1, 1]) sac(ctx, k * l * 0.24, 0, w * 0.56, hacher(g, k) * 6, g + k); };
    default: {
      // Le reste va dans une hotte d'osier.
      const dedans = creerTasAuSol(ressource, chargeDUnVoyage(ressource), g);
      return (ctx, env) => panier(ctx, 0, 0, l * 0.5, w * 0.56, '#b08648', g, () => {
        for (const k of [-1, 1]) {
          ctx.save();
          ctx.translate(k * l * 0.2, 0);
          ctx.scale(0.62, 0.62);
          for (const o of dedans) o.dessiner(ctx, { ...env, climat: undefined });
          ctx.restore();
        }
      });
    }
  }
}

/**
 * Bât : tapis, deux arçons, et la charge partagée de chaque côté de l'échine, liée par ses cordes. `n` 1 : deux petits ballots ; 2 : deux gros ;
 * 3 : un troisième entre eux, sur les arçons. La croupe et le garrot restent libres.
 */
export function bat(ctx: Ctx, env: Env, L: number, dos: Dos, n: number, ressource: string, graine: number): void {
  const [x0, x1, xm] = [-0.245, 0.02, -0.112];
  etoffer(ctx, drap(dos, x0, x1, 0.014), '#a3473a', '#e2c88f', dos, x0, x1);
  // Poitrail et croupière empêchent le bât de glisser.
  sangle(ctx, v([[-0.39, 0], [-0.3, 0], [x0, 0]]), 0.012);
  for (const x of [x0 + 0.045, x1 - 0.045]) ceindre(ctx, dos, x, 0.015, CUIR_CLAIR, 0.006);
  const arcon = (x: number): void => {
    for (const [c, w] of [[PALETTE.encre, 0.034], ['#b9854c', 0.022], [alpha('#efc98c', 0.6), 0.006]] as const) trait(ctx, courbe(v([[x, -dos(x) * 0.86], [x + 0.012, 0], [x, dos(x) * 0.86]]), 5), c, w);
  };
  const barres = (): void => {
    for (const s of [-1, 1]) for (const [c, w] of [[PALETTE.encre, 0.026], ['#c99a5e', 0.0165]] as const) trait(ctx, v([[x0 + 0.02, s * dos(xm) * 0.4], [x1 - 0.02, s * dos(xm) * 0.4]]), c, w);
  };
  if (!n) {
    barres();
    for (const x of [x0 + 0.05, x1 - 0.05]) arcon(x);
    return;
  }
  const w = dos(xm) * L;
  // Mètres : chaque ballot pend le long du flanc, à cheval sur son bord ; l'échine reste visible entre les deux.
  const [l, e] = n === 1 ? [0.46, 0.21] : [0.56, 0.27];
  const y = w + (n === 1 ? 0.0 : 0.035);
  ctx.save();
  ctx.scale(1 / L, 1 / L);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(xm * L, s * y);
    ombreContact(ctx, rectangle(0, 0, l * 0.9, e * 0.85), 0.07, 0.5);
    ballotDe(ressource, l, e, graine + (s + 1) * 11)(ctx, env);
    ctx.restore();
  }
  ctx.restore();
  barres();
  for (const x of [x0 + 0.05, x1 - 0.05]) arcon(x);
  if (n > 2) {
    ctx.save();
    ctx.scale(1 / L, 1 / L);
    ctx.translate(xm * L, 0);
    ombreContact(ctx, rectangle(0, 0, 0.44, 0.17), 0.06, 0.6);
    ballotDe(ressource, 0.48, 0.2, graine + 41)(ctx, env);
    ctx.restore();
  }
  // Cordes : elles prennent chaque ballot et se nouent sur les arçons.
  const bord = (y + e * 0.52) / L;
  for (const x of [x0 + 0.075, x1 - 0.075]) for (const [c, ep] of [[PALETTE.encre, 0.0165], ['#dcc48a', 0.009]] as const) trait(ctx, courbe(v([[x, -bord], [x + 0.004, -bord * 0.55], [x + 0.008, 0], [x + 0.004, bord * 0.55], [x, bord]]), 4), c, ep);
  for (const s of [-1, 1]) for (const [c, ep] of [[PALETTE.encre, 0.013], ['#dcc48a', 0.007]] as const) trait(ctx, v([[x0 + 0.075, s * 0.03], [x1 - 0.075, s * bord * 0.9]]), c, ep);
}
