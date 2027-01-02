import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { creerFeuillage, ombreFeuillage, peindreFeuillage } from '../exterieur/feuillage';
import { contourDentele, courbe, ovale, rectangle } from '../formes';
import { filet, latte, moellon } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { dallesIrregulieres } from '../textures';
import { eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { type Mur, type Pierre, blocsTombes, creerMur, neigerPierres, ombreMur, ombrePierres, ourler, peindreMur, peindrePierres, semerBlocs, vieuxDallage } from './maconnerie';
import { type Ctx, eparpiller, fougeres, galets, mousser, neigeDe, neiger, rampe, tacheDeSol, touffes, verdure } from './outils';
import type { DessinLieu } from './registre';
import { type Roche, creerRoche, ombreRoche, peindreRoche } from './roche';

/** Lieux bâtis : ruines, vieux pont, cercle de pierres, tour effondrée. */

const PIERRE = melanger(PALETTE.pierreClaire, PALETTE.pierreGrise, 0.3);
const SOL = '#7f7748';

/** Petit arbuste poussé entre les pierres. */
function arbuste(x: number, y: number, r: number, graine: number, d: Parameters<DessinLieu>[0]): { peindre: ObjetScene['dessiner']; ombre: ObjetScene['dessiner'] } {
  const f = creerFeuillage([{ x: 0, y: 0, r: r * 0.86, h: 0 }], graine, { dent: 0.09 });
  const n = neigeDe(d.climat);
  const v = (c: string): string => melanger(verdure(c, d.climat), PALETTE.neige, 0.55 * n);
  const teintes = { creux: melanger('#17402a', '#6a6f7c', 0.4 * n), base: v('#3f7f2e'), clair: melanger(v('#a2cb4c'), PALETTE.neige, 0.5 * n) };
  const en = (ctx: Ctx, f2: () => void): void => {
    ctx.save();
    ctx.translate(x, y);
    f2();
    ctx.restore();
  };
  return {
    peindre: (ctx, env) => en(ctx, () => peindreFeuillage(ctx, { ...env, saison: 'ete', climat: undefined }, f, teintes, { ep: 0.045 })),
    ombre: (ctx, env) => en(ctx, () => ombreFeuillage(ctx, f, 0, r * 1.3, { ...env, saison: 'ete', climat: undefined })),
  };
}

/** Fût de colonne vu d'en haut : tambour cannelé, cassé net. */
function colonne(ctx: Ctx, x: number, y: number, r: number, graine: number, teinte: string): void {
  const base = rectangle(x, y, r * 2.5, r * 2.5, 0.04 * ((graine % 5) - 2));
  ombreContact(ctx, base, 0.12, 0.45);
  moellon(ctx, base, assombrir(teinte, 0.16), graine, { ep: 0.04 });
  const fut = ovale(x, y, r, r, graine, 0.03, 0, 30);
  ombreContact(ctx, fut, 0.08, 0.5);
  moellon(ctx, fut, eclaircir(teinte, 0.1), graine + 1, { rond: true, ep: 0.035 });
  polyligneEncre(ctx, ovale(x, y, r * 0.68, r * 0.62, graine + 2, 0.18, 0, 14), { ep: 0.016, graine, couleur: alpha(PALETTE.encreDouce, 0.7) }, true);
}

/** Tambour couché, avec ses cannelures. */
function tambour(ctx: Ctx, x: number, y: number, l: number, r: number, a: number, graine: number, teinte: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const f = contourDentele(rectangle(0, 0, l, r * 2), 0.03, graine, 0.16);
  ombreContact(ctx, f, 0.12, 0.45);
  moellon(ctx, f, teinte, graine, { ep: 0.038 });
  for (let i = -2; i <= 2; i++) filet(ctx, [{ x: -l * 0.45, y: i * r * 0.36 }, { x: l * 0.45, y: i * r * 0.36 }], alpha(PALETTE.encreDouce, 0.5), 0.018);
  eclairerPan(ctx, f.map((p) => ({ x: p.x, y: p.y })), Math.PI / 2, 0.4);
  ctx.restore();
}

export const ruines: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const murs: Mur[] = [];
  const mur = (trace: Vec[], hauteur: (t: number) => number, largeur = 0.85): void => void murs.push(creerMur({ trace, largeur, hauteur, graine: graine + murs.length * 17, teinte: PIERRE }));
  const dent = (t: number, k: number): number => 0.35 * Math.sin(t * 9 + k) + 0.2 * Math.sin(t * 23 + k * 2);
  const colonnes: { x: number; y: number; r: number }[] = [];
  const tambours: { x: number; y: number; l: number; a: number }[] = [];
  let sol: Vec[];
  let blocs: Pierre[];
  let arbre: { x: number; y: number; r: number };
  if (modele === 0) {
    // Manoir : un angle encore debout, le reste au ras de l'herbe.
    sol = [{ x: -4.7, y: -3.3 }, { x: 4.6, y: -3.3 }, { x: 4.7, y: 3.2 }, { x: -4.7, y: 3.2 }];
    mur([{ x: 2.4, y: -3.6 }, { x: -5, y: -3.6 }, { x: -5, y: 1.4 }], (t) => 0.25 + 2 * rampe(0, 0.45, t) * (1 - 0.8 * rampe(0.62, 1, t)) + dent(t, 1));
    mur([{ x: -5, y: 2.5 }, { x: -5, y: 3.6 }, { x: -1.7, y: 3.6 }], (t) => 0.9 * (1 - rampe(0.4, 1, t)) + 0.12 + dent(t, 3) * 0.6);
    mur([{ x: 1.2, y: 3.6 }, { x: 5, y: 3.6 }, { x: 5, y: -0.9 }], (t) => 0.2 + 1.3 * rampe(0, 0.4, t) * (1 - 0.95 * rampe(0.6, 1, t)) + dent(t, 5) * 0.8);
    mur([{ x: 0.5, y: -3.1 }, { x: 0.5, y: -0.4 }], (t) => 1.5 * (1 - rampe(0.2, 1, t)) + 0.05, 0.62);
    blocs = blocsTombes(
      semerBlocs(46, graine, (a) => {
        const s = a.entier(0, 3);
        const t = a.entre(0.22, 0.56);
        if (s === 0) return { x: a.entre(2.2, 5.6), y: -3.4 + a.entre(-1, 1.5), t };
        if (s === 1) return { x: a.entre(-1.6, 1.2), y: 3.6 + a.entre(-0.9, 1.2), t };
        if (s === 2) return { x: 5 + a.entre(-1.2, 1.3), y: a.entre(-3.4, -0.6), t };
        return { x: 0.5 + a.entre(-0.8, 0.9), y: a.entre(-0.4, 1.4), t };
      }),
      graine, PIERRE,
    );
    arbre = { x: -2.9, y: 1.6, r: 1.15 };
  } else {
    // Chapelle : nef, deux files de colonnes et chœur en demi-lune.
    const chevet = Array.from({ length: 13 }, (_, i) => ({ x: 3.2 + Math.sin((i / 12) * Math.PI) * 2.7, y: -Math.cos((i / 12) * Math.PI) * 2.9 }));
    sol = [{ x: -5.6, y: -2.7 }, { x: 3.2, y: -2.7 }, ...Array.from({ length: 9 }, (_, i) => ({ x: 3.2 + Math.sin((i / 8) * Math.PI) * 2.4, y: -Math.cos((i / 8) * Math.PI) * 2.6 })), { x: 3.2, y: 2.7 }, { x: -5.6, y: 2.7 }];
    mur([{ x: -0.6, y: -2.9 }, ...chevet, { x: 1.9, y: 2.9 }], (t) => 0.15 + 1.9 * rampe(0.05, 0.4, t) * (1 - 0.85 * rampe(0.55, 1, t)) + dent(t, 2) * 0.7, 0.8);
    mur([{ x: -2.4, y: -2.9 }, { x: -5.8, y: -2.9 }, { x: -5.8, y: -0.95 }], (t) => 0.5 + 0.9 * rampe(0, 0.6, t) + dent(t, 4) * 0.7, 0.8);
    mur([{ x: -5.8, y: 0.95 }, { x: -5.8, y: 2.9 }, { x: -0.3, y: 2.9 }], (t) => 1.3 * (1 - rampe(0.3, 0.95, t)) + 0.12 + dent(t, 6) * 0.6, 0.8);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) if (!(i === 1 && s > 0) && !(i === 2 && s < 0)) colonnes.push({ x: -4 + i * 2.05, y: s * 1.55, r: 0.33 });
    tambours.push({ x: -1.7, y: 1.7, l: 1, a: 0.5 }, { x: -0.6, y: 2.05, l: 0.8, a: 0.9 }, { x: 0.2, y: -1.2, l: 1.1, a: -0.7 });
    blocs = blocsTombes(
      semerBlocs(34, graine, (a) => {
        const t = a.entre(0.2, 0.5);
        const s = a.entier(0, 2);
        if (s === 0) return { x: a.entre(-2.5, -0.4), y: -2.9 + a.entre(-1, 1), t };
        if (s === 1) return { x: a.entre(-0.4, 2.4), y: 2.9 + a.entre(-0.9, 1.1), t };
        return { x: 5 + a.entre(-0.6, 1.3), y: a.entre(1, 3.6), t };
      }),
      graine, PIERRE,
    );
    arbre = { x: -4.7, y: 1.9, r: 0.95 };
  }
  const cailloux = eparpiller(ovale(0.6, 0, 6.2, 4.7, 1), 90, graine + 12).filter((p) => blocs.some((b) => Math.hypot(b.forme[0]!.x - p.x, b.forme[0]!.y - p.y) < 0.9)).map((p, i) => ({ ...p, r: 0.035 + 0.05 * hacher(i, graine) }));
  const pousse = arbuste(arbre.x, arbre.y, arbre.r, graine + 3, d);
  const herbes = [...eparpiller(sol, 14, graine + 30), ...murs.flatMap((m, i) => eparpiller(m.forme.map((p) => ({ x: p.x * 1.05, y: p.y * 1.07 })), 8, graine + 40 + i))];
  const fougere = Array.from({ length: 5 }, () => ({ x: alea.entre(-4, 4), y: (alea.chance(0.5) ? 1 : -1) * alea.entre(3.9, 4.5), r: alea.entre(0.35, 0.55) }));
  const autel = rectangle(4.2, 0, 0.75, 1.7, 0.03);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        tacheDeSol(ctx, ovale(0, 0, 7.1, 5.3, graine, 0.08), SOL, graine, 0.5, climat);
        vieuxDallage(ctx, sol, graine, { climat, trous: 10 });
        if (modele === 1) {
          ombreContact(ctx, autel, 0.2, 0.5);
          moellon(ctx, autel, eclaircir(PIERRE, 0.12), graine, { ep: 0.045 });
          neiger(ctx, autel, neigeDe(climat), graine, { retard: () => 1.1 });
          contourEncre(ctx, autel, { ep: 0.045, graine });
        } else {
          // Âtre noirci contre le mur du nord.
          const foyer = rectangle(-1.9, -2.85, 1.5, 0.7);
          remplir(ctx, foyer, '#3a2a28');
          ombreInterne(ctx, foyer, 0.25, 0.6);
          contourEncre(ctx, foyer, { ep: 0.035, graine });
        }
        galets(ctx, cailloux, graine, PIERRE, climat);
        peindrePierres(ctx, blocs, climat, 0.065);
        neigerPierres(ctx, blocs, climat, graine + 2);
        tambours.forEach((t, i) => tambour(ctx, t.x, t.y, t.l, 0.33, t.a, graine + i, melanger(PIERRE, PALETTE.neige, 0.55 * neigeDe(climat))));
        colonnes.forEach((c, i) => colonne(ctx, c.x, c.y, c.r, graine + i, melanger(PIERRE, PALETTE.neige, 0.55 * neigeDe(climat))));
        for (const m of murs) peindreMur(ctx, m, climat);
        touffes(ctx, herbes, 0.2, graine, climat);
        fougeres(ctx, fougere, graine, climat);
        pousse.peindre(ctx, env);
      },
      dessinerOmbre(ctx, env) {
        for (const m of murs) ombreMur(ctx, env, m);
        ombrePierres(ctx, env, blocs);
        for (const c of colonnes) ombreVolume(ctx, ovale(c.x, c.y, c.r, c.r, 1, 0, 0, 14), 1.3, env);
        for (const t of tambours) ombreVolume(ctx, rectangle(t.x, t.y, t.l, 0.6, t.a), 0.5, env);
        if (modele === 1) ombreVolume(ctx, autel, 0.8, env);
        pousse.ombre(ctx, env);
      },
    },
  ];
};

export const vieuxPont: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const demi = (x: number): number => 1.32 + 0.5 * rampe(3.6, 6.6, Math.abs(x));
  const flanc = (x0: number, x1: number, s: 1 | -1, k = 0): Vec[] => Array.from({ length: 9 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 8, y: s * (demi(x0 + ((x1 - x0) * i) / 8) + k) }));
  const cassure = (x: number, s: 1 | -1): Vec[] => [0.75, 0.35, 0, -0.4, -0.8].map((k, i) => ({ x: x + [0.1, -0.35, 0.3, -0.2, 0.15][i]! * s, y: k * demi(x) }));
  // Entier, ou rompu en son milieu : on voit alors ce qui coule dessous.
  const troncons = modele === 0 ? [[-6.6, 6.6]] : [[-6.6, -1.25], [1.5, 6.6]];
  const tabliers = troncons.map(([a, b], i) => {
    const haut = flanc(a!, b!, -1);
    const bas = flanc(a!, b!, 1).reverse();
    if (modele === 0) return [...haut, ...bas];
    return i === 0 ? [...haut, ...cassure(b!, 1).reverse(), ...bas] : [...haut, ...bas, ...cassure(a!, -1)];
  });
  const parapets = troncons.flatMap(([a, b], i) =>
    ([-1, 1] as const).map((s) => {
      const lacune = alea.entre(0.25, 0.75);
      return creerMur({
        trace: flanc(a!, b!, s, 0.04),
        largeur: 0.42,
        pierre: 0.6,
        hauteur: (t) => (modele === 0 ? 0.75 - (s > 0 ? 0.72 * Math.exp(-(((t - lacune) / 0.055) ** 2)) : 0) : 0.75 * (i === 0 ? 1 - rampe(0.78, 1, t) : rampe(0, 0.22, t))),
        graine: graine + i * 9 + s,
        teinte: PIERRE,
        mousse: 1,
      });
    }),
  );
  // Avant-becs des piles, qui fendaient le courant.
  const becs = [-2.7, 2.7].flatMap((x) => ([-1, 1] as const).map((s) => [{ x: x - 0.8, y: s * 1.2 }, { x: x - 0.76, y: s * 1.62 }, { x: x - 0.42, y: s * 2.02 }, { x, y: s * 2.3 }, { x: x + 0.42, y: s * 2.02 }, { x: x + 0.76, y: s * 1.62 }, { x: x + 0.8, y: s * 1.2 }]));
  const chute = modele === 1 ? blocsTombes(semerBlocs(15, graine, (a) => ({ x: a.entre(-1.5, 1.8), y: a.entre(-1.9, 2.2), t: a.entre(0.28, 0.62) })), graine, assombrir(PIERRE, 0.1)) : [];
  const coins = [[-6.5, -2.3], [-6.4, 2.35], [6.5, -2.3], [6.4, 2.3]] as const;
  const rochers = coins.map(([x, y], i) => creerRoche({ x, y, rx: alea.entre(0.4, 0.62), ry: alea.entre(0.32, 0.45), hauteur: 0.5, graine: graine + 60 + i, teinte: PIERRE, mousse: 0.6 }));
  const mousse = tabliers.flatMap((t, i) => eparpiller(t, 17, graine + i)).filter((p) => Math.abs(p.y) > 0.55 || alea.chance(0.2)).map((p) => ({ ...p, r: alea.entre(0.08, 0.24) }));
  const planches = [-0.42, -0.1, 0.24].map((y) => ({ y, a: alea.entre(-0.05, 0.05), l: alea.entre(3.5, 4) }));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const neige = neigeDe(climat);
        for (const x of [-6.7, 6.7]) tacheDeSol(ctx, ovale(x, 0, 1.3, 1.75, graine, 0.08), '#9c7f50', graine + x, 0.75, climat);
        peindrePierres(ctx, chute, climat);
        neigerPierres(ctx, chute, climat, graine);
        for (const [i, b] of becs.entries()) {
          ombreContact(ctx, b, 0.22, 0.45);
          moellon(ctx, b, assombrir(PIERRE, 0.14), graine + i, { ep: 0.05 });
          filet(ctx, [b[3]!, { x: b[3]!.x, y: b[0]!.y }], alpha(PALETTE.encre, 0.6), 0.025);
          filet(ctx, [b[1]!, { x: b[3]!.x, y: b[1]!.y * 0.98 }, b[5]!], alpha(PALETTE.encre, 0.5), 0.02);
          mousser(ctx, [{ x: b[3]!.x + 0.2, y: b[3]!.y * 0.78, r: 0.2 }, { x: b[3]!.x - 0.25, y: b[3]!.y * 0.72, r: 0.15 }], graine + i, climat);
          neiger(ctx, b, neige, graine + i, { retard: () => 1.1 });
          contourEncre(ctx, b, { ep: 0.05, graine: graine + i });
        }
        for (const t of tabliers) {
          ombreContact(ctx, t, 0.25, 0.4);
          dallesIrregulieres(ctx, t, { graine, taille: 0.46, teinte: melanger(PALETTE.pave, PALETTE.pierreGrise, 0.4), mousse: 1, usure: 1 });
          // Le dos d'âne : le milieu prend la lumière, les rampes s'assombrissent.
          ctx.save();
          tracer(ctx, t);
          ctx.clip();
          const g = ctx.createLinearGradient(-6.6, 0, 6.6, 0);
          for (const [k, c, a] of [[0, PALETTE.fondOmbre, 0.05], [0.24, PALETTE.jour, 0.14], [0.42, PALETTE.jour, 0.3], [0.52, PALETTE.jour, 0], [0.56, PALETTE.fondOmbre, 0.02], [0.8, PALETTE.fondOmbre, 0.26], [1, PALETTE.fondOmbre, 0.12]] as const) g.addColorStop(k, alpha(c, a));
          ctx.fillStyle = g;
          ctx.fillRect(-7, -3, 14, 6);
          ctx.restore();
          ombreInterne(ctx, t, 0.35, 0.45);
          mousser(ctx, mousse, graine, climat);
          ctx.save();
          neiger(ctx, t, neige, graine + 8, { retard: (p) => 1.35 - 0.35 * Math.abs(p.y) });
          ctx.restore();
          contourEncre(ctx, t, { ep: 0.055, graine });
        }
        // Aux deux bouts, l'herbe monte sur les pavés.
        const vert = melanger(verdure(melanger(PALETTE.herbe, PALETTE.herbeFoncee, 0.2), climat), PALETTE.neige, neige * 0.92);
        for (const x of [-6.58, 6.58]) ourler(ctx, [{ x, y: -1.7 }, { x: x * 1.005, y: 0 }, { x, y: 1.7 }], graine, vert, neige, false);
        if (modele === 1) for (const [i, p] of planches.entries()) latte(ctx, 0.12, p.y, p.l, 0.27, melanger('#86694a', PALETTE.neige, neige * 0.75), { angle: p.a, graine: graine + i, usure: 1, ep: 0.035 });
        for (const p of parapets) peindreMur(ctx, p, climat);
        for (const r of rochers) peindreRoche(ctx, env, r, climat);
        touffes(ctx, coins.flatMap(([x, y]) => [{ x: x * 0.93, y: y * 1.05 }, { x: x * 1.03, y: y * 0.86 }, { x: x * 0.99, y: y * 1.22 }]), 0.26, graine, climat);
        fougeres(ctx, [{ x: -5.6, y: 2.5, r: 0.5 }, { x: 5.6, y: -2.55, r: 0.45 }], graine, climat);
      },
      dessinerOmbre(ctx, env) {
        for (const t of tabliers) ombreSuspendue(ctx, t, 0.9, env);
        for (const b of becs) ombreVolume(ctx, b, 0.8, env);
        for (const p of parapets) for (const t of p.troncons) ombreVolume(ctx, t.poly, 0.9 + t.h, env);
        ombrePierres(ctx, env, chute);
        for (const r of rochers) ombreRoche(ctx, env, r);
        if (modele === 1) for (const p of planches) ombreSuspendue(ctx, rectangle(0.12, p.y, p.l, 0.27, p.a), 0.9, env);
      },
    },
  ];
};

export const cerclePierres: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const teinte = melanger(PALETTE.pierreGrise, PALETTE.pierreClaire, 0.45);
  const roches: Roche[] = [];
  const linteaux: { roche: Roche; h: number }[] = [];
  const dressee = (a: number, r: number, l: number, e: number, h: number): void => {
    roches.push(creerRoche({ x: Math.cos(a) * r, y: Math.sin(a) * r, rx: l / 2, ry: e / 2, angle: a + Math.PI / 2 + alea.entre(-0.12, 0.12), hauteur: h, graine: graine + roches.length * 7.3, teinte, plat: 1, mousse: 0.35, lichen: 0.9 }));
  };
  const couchee = (x: number, y: number, a: number, l: number): void => void roches.push(creerRoche({ x, y, rx: l / 2, ry: 0.42, angle: a, hauteur: 0.45, graine: graine + 300 + roches.length, teinte, plat: 0.9, mousse: 1, lichen: 0.8 }));
  const depart = alea.entre(0, 6.283);
  if (modele === 0) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = depart + ((i + alea.entre(-0.1, 0.1)) / n) * 6.283;
      if (i === 3 || i === 8) couchee(Math.cos(a) * 5.35, Math.sin(a) * 5.35, a + alea.entre(-0.4, 0.4), 2.3);
      else dressee(a, 4.95 + alea.entre(-0.15, 0.15), alea.entre(1.3, 1.75), alea.entre(0.75, 0.95), alea.entre(1.8, 2.7));
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = depart + (i / 5) * 6.283;
      const e = 0.285;
      dressee(a - e, 4.6, 0.95, 0.75, 2.4);
      dressee(a + e, 4.6, 0.95, 0.75, 2.4);
      const linteau = { roche: creerRoche({ x: Math.cos(a) * 4.5, y: Math.sin(a) * 4.5, rx: 1.85, ry: 0.47, angle: a + Math.PI / 2, hauteur: 0.5, graine: graine + 90 + i, teinte: eclaircir(teinte, 0.12), plat: 1, mousse: 0.5, lichen: 1 }), h: 2.4 };
      if (i !== 2) linteaux.push(linteau);
      else couchee(Math.cos(a) * 3.2, Math.sin(a) * 3.2, a + 1.1, 2.9);
    }
    for (let i = 0; i < 10; i++) if (i % 4 !== 3) dressee(depart + 0.3 + (i / 10) * 6.283, 2.75, 0.55, 0.4, 0.9);
  }
  const autel = creerRoche({ rx: 1.15, ry: 0.72, angle: alea.entre(-0.4, 0.4), hauteur: 0.45, graine: graine + 77, teinte: eclaircir(teinte, 0.1), plat: 1, lichen: 0.5 });
  const spirale = Array.from({ length: 44 }, (_, i) => ({ x: Math.cos(i * 0.36) * (0.04 + i * 0.0092), y: Math.sin(i * 0.36) * (0.035 + i * 0.0075) }));
  const anneau = (r: number, k: number): Vec[] => ovale(0, 0, r, r, graine + k, 0.03, 0, 40);
  const herbes = roches.flatMap((r) => Array.from({ length: 4 }, () => {
    const p = alea.choix(r.pied);
    return { x: p.x + (p.x - r.x) * 0.08, y: p.y + (p.y - r.y) * 0.08 };
  }));
  const fleurs = Array.from({ length: 46 }, () => {
    const a = alea.entre(0, 6.283);
    const r = alea.entre(5.9, 6.5);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, r: alea.entre(0.035, 0.07), c: alea.choix(['#f0ead8', '#e2d4e8', '#d9b0a0']) };
  });
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        // L'herbe est rase et pâle dans le cercle, usée par d'anciens pas autour de l'autel.
        tacheDeSol(ctx, anneau(6, 1), '#a3a758', graine, 0.42, climat);
        tacheDeSol(ctx, anneau(3.6, 2), '#a08f5a', graine + 1, 0.5, climat);
        tacheDeSol(ctx, anneau(1.9, 3), '#8c7448', graine + 2, 0.5, climat);
        // Ronde de champignons.
        for (const f of fleurs) {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r + 0.016, 0, 7);
          ctx.fillStyle = alpha(PALETTE.encre, 0.8);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, 7);
          ctx.fillStyle = f.c;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(f.x + f.r * 0.25, f.y + f.r * 0.3, f.r * 0.6, 0, 7);
          ctx.fillStyle = alpha('#8a6a5a', 0.28);
          ctx.fill();
        }
        peindreRoche(ctx, env, autel, climat);
        ctx.save();
        ctx.translate(autel.x, autel.y);
        ctx.globalAlpha *= 1 - 0.8 * neigeDe(climat);
        filet(ctx, spirale.map((p) => ({ x: p.x + 0.012, y: p.y + 0.016 })), alpha(PALETTE.jour, 0.7), 0.03);
        filet(ctx, spirale, alpha(PALETTE.encre, 0.75), 0.026);
        ctx.restore();
        for (const r of roches) peindreRoche(ctx, env, r, climat);
        touffes(ctx, herbes, 0.2, graine, climat);
      },
      dessinerOmbre(ctx, env) {
        ombreRoche(ctx, env, autel);
        // Une pierre levée est presque aussi large en haut qu'en bas.
        for (const r of roches) ombreVolume(ctx, r.haut, r.hauteur, env);
      },
    },
    ...(linteaux.length
      ? [{
          couche: 'exterieurHaut' as const,
          dessiner(ctx, env) {
            for (const l of linteaux) peindreRoche(ctx, env, l.roche, climat);
          },
          dessinerOmbre(ctx, env) {
            for (const l of linteaux) {
              const { dx, dy } = env.ombre;
              ombreVolume(ctx, l.roche.pied.map((p) => ({ x: p.x + dx * l.h, y: p.y + dy * l.h })), 0.5, env);
            }
          },
        } satisfies ObjetScene]
      : []),
  ];
};

export const tourEffondree: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const ronde = modele === 0;
  const R = ronde ? 2.75 : 2.6;
  const C = { x: -2.6, y: -1.2 };
  // La brèche regarde le bas à droite : c'est par là que la tour a croulé.
  const breche = 0.5;
  const trace: Vec[] = ronde
    ? Array.from({ length: 41 }, (_, i) => {
        const a = breche + 0.62 + (i / 40) * (6.283 - 1.24);
        return { x: C.x + Math.cos(a) * R, y: C.y + Math.sin(a) * R };
      })
    : [{ x: 1, y: 0.1 }, { x: 1, y: -1 }, { x: -1, y: -1 }, { x: -1, y: 1 }, { x: -0.1, y: 1 }].map((p) => ({ x: C.x + p.x * R, y: C.y + p.y * R }));
  const mur = creerMur({
    trace,
    largeur: 1.15,
    pierre: 0.58,
    hauteur: (t) => 0.4 + 3.9 * rampe(0, 0.5, t) * (1 - 0.92 * rampe(0.6, 1, t)) + 0.3 * Math.sin(t * 31),
    graine,
    teinte: PIERRE,
    mousse: 0.7,
  });
  const sol = ronde ? ovale(C.x, C.y, R, R, graine, 0.01) : rectangle(C.x, C.y, R * 2, R * 2);
  // Marches en colimaçon ou restes de plancher.
  const marches = Array.from({ length: ronde ? 11 : 0 }, (_, i) => {
    const a0 = 2.1 + i * 0.26;
    const q = (a: number, r: number): Vec => ({ x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r });
    return { forme: [q(a0, 1), q(a0 + 0.25, 1), q(a0 + 0.25, R - 0.5), q(a0 + 0.12, R - 0.48), q(a0, R - 0.5)], h: 0.15 + i * 0.18 };
  });
  const poutres = ronde ? [] : [{ x: C.x - 0.5, y: C.y - 0.75, l: 4, a: 0.1 }, { x: C.x + 0.1, y: C.y + 0.2, l: 3.4, a: 0.42 }, { x: C.x - 0.75, y: C.y + 0.6, l: 2.6, a: -0.7 }];
  const blocs = blocsTombes(
    semerBlocs(95, graine, (a) => {
      const t = Math.pow(a.suivant(), 0.8);
      const r = 1 + t * 7.4;
      const b = breche + a.entre(-1, 1) * (0.5 - 0.12 * t);
      return { x: C.x + Math.cos(b) * r, y: C.y + Math.sin(b) * r, t: a.entre(0.22, 0.68) * (1 - 0.3 * t) };
    }),
    graine, PIERRE,
  );
  // Un pan de mur tombé d'une seule pièce.
  const pan = creerMur({ trace: [{ x: C.x + 5.1, y: C.y + 1.75 }, { x: C.x + 6.6, y: C.y + 3.2 }], largeur: 1.35, hauteur: (t) => 0.45 - 0.1 * t, graine: graine + 5, teinte: assombrir(PIERRE, 0.06), mousse: 0.8 });
  const trainee = courbe([{ x: C.x + 1, y: C.y - 0.6 }, { x: C.x + 4.6, y: C.y + 0.2 }, { x: C.x + 8.2, y: C.y + 2.6 }, { x: C.x + 7.4, y: C.y + 5 }, { x: C.x + 3.6, y: C.y + 4.4 }, { x: C.x + 0.2, y: C.y + 2.2 }], 5);
  const cailloux = eparpiller(trainee, 90, graine + 12).map((p, i) => ({ ...p, r: 0.035 + 0.055 * hacher(i, graine) }));
  const pousse = arbuste(C.x + 2.6, C.y + 3.7, 0.95, graine + 3, d);
  const lierre = eparpiller(mur.forme, 26, graine + 6).filter((p) => p.x < C.x).map((p) => ({ ...p, r: alea.entre(0.12, 0.26) }));
  const herbes = [...eparpiller(trainee, 34, graine + 7), ...eparpiller(ovale(C.x, C.y, 3.7, 3.7, 1), 60, graine + 8).filter((p) => Math.hypot(p.x - C.x, p.y - C.y) > 3.3 && Math.max(Math.abs(p.x - C.x), Math.abs(p.y - C.y)) > (ronde ? 0 : 3.2))];
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const neige = neigeDe(climat);
        tacheDeSol(ctx, ovale(C.x, C.y, 4.1, 4, graine, 0.05), SOL, graine, 0.5, climat);
        tacheDeSol(ctx, trainee, '#94876a', graine + 1, 0.6, climat);
        vieuxDallage(ctx, sol, graine, { climat, trous: 4, taille: 0.55 });
        ombreInterne(ctx, sol, 1.5, 0.55 - 0.35 * neige);
        for (const [i, m] of marches.entries()) {
          ombreContact(ctx, m.forme, 0.1, 0.45);
          moellon(ctx, m.forme, melanger(eclaircir(assombrir(PIERRE, 0.3), i * 0.04), PALETTE.neige, neige * 0.75), graine + i, { ep: 0.032 });
        }
        if (ronde) colonne(ctx, C.x, C.y, 0.36, graine, melanger(PIERRE, PALETTE.neige, neige * 0.75));
        for (const [i, p] of poutres.entries()) {
          ombreContact(ctx, rectangle(p.x, p.y, p.l, 0.3, p.a), 0.12, 0.5);
          latte(ctx, p.x, p.y, p.l, 0.3, melanger('#6d5038', PALETTE.neige, neige * 0.7), { angle: p.a, graine: graine + i, usure: 1, ep: 0.04 });
        }
        galets(ctx, cailloux, graine, PIERRE, climat);
        peindrePierres(ctx, blocs, climat, 0.065);
        neigerPierres(ctx, blocs, climat, graine + 2);
        peindreMur(ctx, pan, climat);
        peindreMur(ctx, mur, climat);
        mousser(ctx, lierre, graine + 4, climat, '#3f7a36');
        touffes(ctx, herbes, 0.21, graine, climat);
        fougeres(ctx, [{ x: C.x - 3.3, y: C.y + 2.4, r: 0.55 }, { x: C.x + 3.7, y: C.y - 1, r: 0.45 }], graine, climat);
        pousse.peindre(ctx, env);
      },
      dessinerOmbre(ctx, env) {
        ombreMur(ctx, env, mur);
        ombreMur(ctx, env, pan);
        ombrePierres(ctx, env, blocs);
        for (const p of poutres) ombreVolume(ctx, rectangle(p.x, p.y, p.l, 0.3, p.a), 0.4, env);
        pousse.ombre(ctx, env);
      },
    },
  ];
};
