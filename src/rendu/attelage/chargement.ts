import { BOIS_COUPE, BOIS_NEUF, CORDE, type Ctx, bille, bout, brinsCouches, objet, semis } from '../chantiers/outils';
import { fagot } from '../chantiers/abattage';
import { botte, pile } from '../chantiers/materiaux';
import { gerbe } from '../chantiers/champs';
import { chargeDUnVoyage, creerTasAuSol, sorteDeTas } from '../chantiers/recoltes';
import { hacher } from '../alea';
import type { Env, ObjetScene } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { courbe, ovale, rectangle } from '../formes';
import { filet, latte, moellon } from '../meubles/outils';
import { panier } from '../meubles/vaisselle';
import { caisse, chou, jarre, tasDeFoin } from '../mobilier/marchandises';
import { accessoire, corde, sac } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bomber, ombreContact, ombreVolume } from '../volume';

/**
 * Ce que porte le chariot : un vrai chargement, tassé, empilé, sanglé. Repère de la caravane : avant vers -y, on charge par l'arrière.
 *
 * Le dessin ne compte pas les unités : il a six paliers (`PALIERS`), pour chacune des quatre sortes au plus. Chaque sorte a sa place sur le
 * plateau et la remplit du fond de l'emplacement (l'arrière) vers l'avant, puis en hauteur, sur trois rangs.
 */
export interface Charge {
  ressource: string;
  quantite: number;
}
export const PALIERS = ['vide', 'quart', 'moitie', 'trois_quarts', 'plein', 'comble'] as const;
/** Sortes transportées à la fois (décision du créateur). */
export const SORTES_MAX = 4;
/** Voyages d'une personne que porte la charrette, si l'on ne dit pas ce qu'est une charrette pleine. */
export const VOYAGES_PLEINS = 12;

interface Zone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** Le plateau, entre les ridelles, derrière la bâche roulée. */
const PLATEAU: Zone = { x0: -0.83, y0: -1.55, x1: 0.83, y1: 1.7 };

export interface Emplacement {
  ressource: string;
  /** 1 à 5 : rang dans `PALIERS`. */
  palier: number;
  zone: Zone;
}

/** Part du plateau que prend chaque sorte : tout ; deux moitiés ; une moitié et deux quarts ; quatre quarts. */
function zones(n: number): { zone: Zone; part: number }[] {
  const { x0, y0, x1, y1 } = PLATEAU;
  const ym = (y0 + y1) / 2;
  const [arriere, avant] = [{ x0, x1, y0: ym, y1 }, { x0, x1, y0, y1: ym }];
  const couper = (z: Zone): Zone[] => [{ ...z, x1: 0 }, { ...z, x0: 0 }];
  if (n <= 1) return [{ zone: PLATEAU, part: 1 }];
  if (n === 2) return [avant, arriere].map((zone) => ({ zone, part: 0.5 }));
  const quarts = (n === 3 ? couper(avant) : [...couper(avant), ...couper(arriere)]).map((zone) => ({ zone, part: 0.25 }));
  return n === 3 ? [{ zone: arriere, part: 0.5 }, ...quarts] : quarts;
}

/** Où va chaque sorte, et jusqu'où elle monte. À trois, la plus grosse prend tout l'arrière. */
export function repartirCharge(charge: Charge | readonly Charge[] | null | undefined, plein?: number): Emplacement[] {
  const liste = (!charge ? [] : 'ressource' in charge ? [charge] : charge).filter((c) => c.quantite > 0).slice(0, SORTES_MAX);
  if (!liste.length) return [];
  const voyages = (c: Charge): number => c.quantite / chargeDUnVoyage(c.ressource);
  const part = (c: Charge): number => (plein ? c.quantite / plein : voyages(c) / VOYAGES_PLEINS);
  const parts = liste.map(part);
  const total = parts.reduce((s, x) => s + x, 0);
  if (liste.length === 3) {
    const k = parts.indexOf(Math.max(...parts));
    liste.unshift(...liste.splice(k, 1));
    parts.unshift(...parts.splice(k, 1));
  }
  return zones(liste.length).map(({ zone, part: p }, i) => {
    const r = parts[i]! / p;
    let palier = r > 0.97 ? 5 : r > 0.76 ? 4 : r > 0.51 ? 3 : r > 0.26 ? 2 : 1;
    // La charrette est pleine : même la plus petite sorte se tasse contre les autres, sans trou au milieu.
    if (total > 0.97) palier = Math.max(4, palier);
    return { ressource: liste[i]!.ressource, palier, zone };
  });
}

// ───────────── Les empilages ─────────────

/** Peint un rang de cette ressource sur toute la zone. `rang` 0 : sur le plateau ; 2 : tout en haut. */
type Empilage = (ctx: Ctx, env: Env, z: Zone, rang: number, g: number) => void;
const larg = (z: Zone): number => z.x1 - z.x0;
const long = (z: Zone): number => z.y1 - z.y0;

/** Rangées serrées, de l'avant vers l'arrière ; en `quinconce`, elles se calent dans les creux l'une de l'autre. */
function ranger(z: Zone, dx: number, dy: number, quinconce: boolean, poser: (x: number, y: number, i: number, w: number, h: number) => void): void {
  const nx = Math.max(1, Math.round(larg(z) / dx));
  const ny = Math.max(1, Math.round(long(z) / dy));
  const [w, h] = [larg(z) / nx, long(z) / ny];
  for (let j = 0; j < ny; j++) {
    const decale = quinconce ? (j % 2 ? 0.2 : -0.2) * w : 0;
    for (let i = 0; i < nx; i++) poser(z.x0 + (i + 0.5) * w + decale, z.y0 + (j + 0.5) * h, j * 31 + i, w, h);
  }
}
const ici = (ctx: Ctx, x: number, y: number, a: number, f: () => void, k = 1): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  if (k !== 1) ctx.scale(k, k);
  f();
  ctx.restore();
};
const ecart = (g: number, i: number, k: number, a: number): number => (hacher(g, i, k) - 0.5) * a;

const buches: Empilage = (ctx, _, z, rang, g) => ranger(z, 0.168, 1.06, false, (x, y, i, w, h) => {
  const c = varierDe(PALETTE.bois, hacher(g, i, 1), hacher(g, i, 2), 0.2);
  bille(ctx, x + ecart(g, i, 3, 0.02), y + ecart(g, i, 4, 0.1), h * 0.97, w * (0.96 + 0.1 * hacher(g, i, 5)), rang ? eclaircir(c, 0.06 * rang) : c, BOIS_COUPE, g + i, Math.PI / 2 + ecart(g, i, 6, 0.05 + 0.04 * rang));
});
const lattes = (teinte: string, w0: number, l0: number): Empilage => (ctx, _, z, rang, g) => ranger(z, w0, l0, false, (x, y, i, w, h) => {
  ombreContact(ctx, rectangle(x, y, w, h * 0.98), 0.03, 0.4);
  latte(ctx, x, y + ecart(g, i, 1, 0.1), h * 1.02, w * 0.98, varierDe(eclaircir(teinte, 0.05 * rang), hacher(g, i, 2), 0.5, 0.16), { angle: Math.PI / 2 + ecart(g, i, 3, 0.012 + 0.02 * rang), graine: g + i, ep: 0.02, usure: 0.2 });
});
const roches = (a: string, b: string, r0: number): Empilage => (ctx, _, z, rang, g) => {
  if (!rang) remplir(ctx, rectangle((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, larg(z), long(z)), alpha(assombrir(b, 0.6), 0.75));
  ranger(z, r0 * 1.62, r0 * 1.45, true, (x, y, i) => {
    const r = r0 * (0.86 + 0.34 * hacher(g, i, 1));
    const f = ovale(x + ecart(g, i, 2, r0 * 0.5), y + ecart(g, i, 3, r0 * 0.5), r, r * (0.74 + 0.2 * hacher(g, i, 4)), g + i, 0.16, hacher(g, i, 5) * 3, 9);
    ombreContact(ctx, f, 0.05, 0.5);
    moellon(ctx, f, melanger(a, b, hacher(g, i, 6)), g + i, { rond: true, ep: 0.024 });
  });
};
const blocs = (teinte: string): Empilage => (ctx, _, z, rang, g) => ranger(z, 0.41, 0.3, rang % 2 === 1, (x, y, i, w, h) => {
  const f = rectangle(x, y, w * 0.95, h * 0.94, ecart(g, i, 1, 0.05));
  ombreContact(ctx, f, 0.05, 0.5);
  moellon(ctx, f, varierDe(teinte, hacher(g, i, 2), hacher(g, i, 3), 0.1), g + i, { ep: 0.026 });
});
/** Une botte debout, vue par le bout : les brins coupés et ses deux liens. */
function botteDebout(ctx: Ctx, x: number, y: number, r: number, g: number): void {
  const f = ovale(x, y, r, r * 0.94, g, 0.07, 0, 20);
  ombreContact(ctx, f, 0.08, 0.55);
  remplir(ctx, f, '#d8b45c');
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const [d, a] = [Math.sqrt(hacher(g, i, 1)) * r * 0.95, i * 2.4];
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a) * 0.022, py + Math.sin(a) * 0.022);
  }
  ctx.strokeStyle = '#7d5a24';
  ctx.lineWidth = 0.015;
  ctx.stroke();
  bomber(ctx, f, 0.6);
  filet(ctx, ovale(x, y, r * 0.86, r * 0.8, g, 0.05, 0, 20), CORDE, 0.018, true);
  contourEncre(ctx, f, { ep: 0.03, graine: g });
}
const paille: Empilage = (ctx, _, z, rang, g) => {
  if (rang === 1) return ranger(z, 0.4, 0.82, false, (x, y, i, w, h) => botte(ctx, x, y, h * 0.98, w * 0.93, Math.PI / 2 + ecart(g, i, 1, 0.1), g + i));
  ranger(z, 0.8, 0.34, false, (x, y, i, w, h) => {
    // Tout en haut, quelques-unes sont debout, calées dans les creux.
    if (rang === 2 && i % 3 === 1) for (const s of [-1, 1]) botteDebout(ctx, x + s * w * 0.24, y, 0.17, g + i + s);
    else botte(ctx, x, y, w * 0.98, h * 1.02, ecart(g, i, 1, 0.09), g + i);
  });
};
const gerbes = (teinte: string): Empilage => (ctx, _, z, rang, g) => {
  // Couchées en travers, les épis vers le milieu ; un rang sur deux dans la longueur, par-dessus.
  const une = (x: number, y: number, a: number, r: number, i: number): void => gerbe(ctx, x, y, r, a, g + i, varierDe(teinte, hacher(g, i, 8), hacher(g, i, 9), 0.12));
  if (rang === 1) return ranger(z, 0.3, 0.72, false, (x, y, i) => une(x, y, (i % 2 ? 1 : -1) * Math.PI * 0.5 + ecart(g, i, 1, 0.25), 0.36, i));
  ranger(z, 0.72, 0.25, false, (x, y, i) => une(x, y, (x < (z.x0 + z.x1) / 2 ? 0 : Math.PI) + ecart(g, i, 1, 0.2), 0.36, i));
};
const foin: Empilage = (ctx, _, z, rang, g) => {
  if (!rang) {
    const [cx, cy] = [(z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2];
    return tasDeFoin(ctx, rectangle(cx, cy, larg(z) + 0.08, long(z) + 0.05).flatMap((p, i, l) => {
      const q = l[(i + 1) % l.length]!;
      return Array.from({ length: 7 }, (_x, k) => ({ x: p.x + ((q.x - p.x) * k) / 7 + ecart(g, i * 9 + k, 1, 0.09), y: p.y + ((q.y - p.y) * k) / 7 + ecart(g, i * 9 + k, 2, 0.09) }));
    }), '#b9ac5a', g);
  }
  ranger(z, 0.55, 0.46, true, (x, y, i) => tasDeFoin(ctx, ovale(x, y, 0.4, 0.34, g + i, 0.1, hacher(g, i) * 3, 26), eclaircir('#b9ac5a', 0.08 * rang + 0.06 * hacher(g, i, 1)), g + i));
};
const CONTENU: Readonly<Record<string, string>> = { riz: '#f0e6cc', farine: '#f4ecdc', sel: '#eef0f0', graines_plants: '#b98a45', chaux: '#ece9e2', charbon: '#2a282c' };
const sacs = (ressource: string): Empilage => (ctx, _, z, rang, g) => ranger(z, 0.42, 0.37, true, (x, y, i) => {
  const ouvert = rang > 0 && i % 5 === 1 ? CONTENU[ressource] : undefined;
  sac(ctx, x + ecart(g, i, 1, 0.04), y + ecart(g, i, 2, 0.04), 0.245, hacher(g, i, 3) * 6.28, g + i, ouvert);
});
const tonneaux: Empilage = (ctx, env, z, rang, g) => ranger(z, 0.52, 0.47, true, (x, y, i, w, h) => accessoire(ctx, { ...env, climat: undefined }, 'tonneau', x, y, hacher(g, i) * 6, Math.min(w, h) / 0.64, g + i, 0));
const murets = (teinte: string, n: number): Empilage => (ctx, _, z, rang, g) => ranger(z, rang === 1 ? 0.4 : 0.8, rang === 1 ? 0.8 : 0.36, false, (x, y, i, w, h) => ici(ctx, x, y, rang === 1 ? Math.PI / 2 : ecart(g, i, 1, 0.03), () => {
  const [l, e] = rang === 1 ? [h, w] : [w, h];
  pile(ctx, l * 0.96, e * 0.94, n, 0.18, teinte, g + i, 1);
}));
/** Terre et sable se portent en paniers, bombés par-dessus bord. */
const vrac = (teinte: string): Empilage => (ctx, _, z, rang, g) => ranger(z, 0.5, 0.44, true, (x, y, i, w) => {
  const r = w * 0.5;
  panier(ctx, x, y, r, r * 0.92, varierDe('#a87c44', hacher(g, i, 1), hacher(g, i, 2), 0.12), g + i, () => {
    const f = ovale(x, y, r * 0.86, r * 0.79, g + i, 0.09, 0, 18);
    remplir(ctx, f, varierDe(eclaircir(teinte, 0.05 * rang), hacher(g, i, 3), 0.5, 0.1));
    bomber(ctx, f, 0.85);
    for (let k = 0; k < 6; k++) remplir(ctx, ovale(x + ecart(g, i * 7 + k, 4, r), y + ecart(g, i * 7 + k, 5, r), 0.022, 0.018, k, 0.1, 0, 7), alpha(k % 2 ? eclaircir(teinte, 0.3) : assombrir(teinte, 0.35), 0.8));
  });
});
const osier: Empilage = (ctx, _, z, rang, g) => ranger(z, 0.34, 0.92, false, (x, y, i, w, h) => ici(ctx, x, y, Math.PI / 2 + ecart(g, i, 1, 0.12), () => {
  ctx.scale(h / 1.15, w / 0.36);
  fagot(ctx, g + i + rang * 40, 0, '#a98a4a');
}));
/** Une charge telle qu'elle est à terre, ramenée au centre : paniers, choux, bouquets… */
export function chargeSeule(ressource: string, graine: number): (ctx: Ctx, env: Env) => void {
  const objets = creerTasAuSol(ressource, chargeDUnVoyage(ressource), graine);
  return (ctx, env) => { for (const o of objets) o.dessiner(ctx, { ...env, climat: undefined }); };
}
const paniers = (ressource: string): Empilage => (ctx, env, z, rang, g) => ranger(z, 0.5, 0.43, true, (x, y, i, w, h) => ici(ctx, x, y, 0, () => {
  if (ressource.startsWith('legumes') && i % 3 === 2) for (const [cx, cy, r] of [[-0.12, -0.09, 0.145], [0.14, -0.06, 0.14], [0, 0.13, 0.15]] as const) chou(ctx, cx, cy, r, g + i + cx * 9);
  else chargeSeule(ressource, g + i * 7)(ctx, env);
}, Math.min(1.2, Math.max(w, h) / (sorteDeTas(ressource) === 'herbes' ? 0.42 : 0.49))));
/** Caisses, sacs, jarres et tonnelets : ce que l'on ne range pas autrement. */
const divers: Empilage = (ctx, env, z, rang, g) => ranger(z, 0.52, 0.46, rang === 1, (x, y, i, w, h) => {
  const k = Math.floor(hacher(g, i, 7) * 6);
  if (k < 3) caisse(ctx, x, y, w * 0.94, h * 0.9, ecart(g, i, 1, 0.06), varierDe('#a9793f', hacher(g, i, 2), hacher(g, i, 3), 0.16), g + i);
  else if (k === 3) jarre(ctx, x, y, 0.21, '#b5683f', g + i, hacher(g, i) * 6);
  else if (k === 4) accessoire(ctx, { ...env, climat: undefined }, 'tonneau', x, y, i, 0.68, g + i, 0);
  else sac(ctx, x, y, 0.245, i, g + i);
});

const PROPRES: Readonly<Record<string, Empilage>> = {
  bois: buches, planches: lattes(BOIS_NEUF, 0.19, 1.6), bois_precieux: lattes('#8a4a2e', 0.19, 1.6),
  lingot_or: lattes('#e2ae3a', 0.17, 0.45), fer: lattes('#77757c', 0.11, 0.8), acier: lattes('#8f97a3', 0.11, 0.8), cuivre: lattes('#b56a3c', 0.11, 0.8), bronze: lattes('#a5803f', 0.11, 0.8), plomb: lattes('#6b6d78', 0.13, 0.5), etain: lattes('#a9adb3', 0.13, 0.5),
  pierre: roches(PALETTE.pierreClaire, PALETTE.pierreGrise, 0.14), gres: roches('#c99a6a', '#a87a50', 0.14), calcaire: roches('#e6ddc4', '#c4b898', 0.14), charbon: roches('#4a484f', '#26242a', 0.105),
  pierre_taillee: blocs(PALETTE.pierreClaire), marbre: blocs('#e4e0da'), marbre_poli: blocs('#f0ece6'),
  paille, fourrage: foin, osier, biere: tonneaux, vin: tonneaux, miel: tonneaux, poisson_fume: tonneaux,
  tuiles: murets(PALETTE.toitRouge, 14), ardoise: murets(PALETTE.toitArdoise, 17), briques: murets(PALETTE.brique, 6), argile: vrac('#a97650'), sable: vrac('#dcc188'),
};
function empilageDe(ressource: string): Empilage {
  if (Object.hasOwn(PROPRES, ressource)) return PROPRES[ressource]!;
  switch (sorteDeTas(ressource)) {
    case 'gerbes': return gerbes('#d9aa45');
    case 'lin': return gerbes('#a9a06a');
    case 'sacs': return sacs(ressource);
    case 'divers': return divers;
    default: return paniers(ressource);
  }
}

/** Part de la longueur couverte par chacun des trois rangs, à chaque palier : le tas monte en gradins vers l'arrière. */
const RANGS: Readonly<Record<number, readonly [number, number, number]>> = { 1: [0.34, 0.16, 0], 2: [0.58, 0.36, 0], 3: [0.82, 0.62, 0.2], 4: [1, 0.86, 0.45], 5: [1, 1, 0.86] };

function empiler(ctx: Ctx, env: Env, e: Emplacement, g: number): void {
  const peindre = empilageDe(e.ressource);
  const bas = PLATEAU.y1 - e.zone.y1 < 0.01;
  RANGS[e.palier]!.forEach((part, rang) => {
    if (part * long(e.zone) < 0.2) return;
    // Un rang se retire un peu sous le suivant ; comble, il déborde des ridelles.
    const deborde = e.palier === 5 && rang === 1;
    const rentre = (x: number): number => (Math.abs(x) < 0.01 ? 0.05 * Math.min(1, rang) : deborde ? -0.07 : 0.035 + 0.075 * rang);
    const fond = e.zone.y1 + (bas && e.palier > 3 ? 0.1 : 0) - 0.05 * rang;
    const z = { x0: e.zone.x0 + rentre(e.zone.x0), x1: e.zone.x1 - rentre(e.zone.x1), y1: fond, y0: Math.max(e.zone.y0 + 0.05 * rang, fond - long(e.zone) * part) };
    if (rang) {
      // Le rang du dessous s'enfonce dans l'ombre.
      const r = rectangle((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, larg(z), long(z));
      ombreContact(ctx, r, 0.16, 0.65);
      remplir(ctx, r, alpha(PALETTE.fondOmbre, 0.27));
    }
    ctx.save();
    peindre(ctx, env, z, rang, g + rang * 97);
    ctx.restore();
  });
}

/** Cordes d'une ridelle à l'autre, bombées par ce qu'elles serrent. */
function arrimer(ctx: Ctx, l: readonly Emplacement[], g: number): void {
  const plein = Math.max(...l.map((e) => e.palier));
  for (const [i, y] of [-1.18, -0.62, -0.08, 0.5, 1.02, 1.5].entries()) {
    const dessous = l.filter((e) => y > e.zone.y1 - (e.zone.y1 - e.zone.y0) * RANGS[e.palier]![0] + 0.1 && y < e.zone.y1);
    if (!dessous.length || (i % 2 === 0 && plein > 1)) continue;
    const c = 0.03 * Math.max(...dessous.map((e) => e.palier));
    corde(ctx, courbe([{ x: -0.93, y: y + 0.03 }, { x: -0.5, y: y - c + ecart(g, i, 1, 0.04) }, { x: 0, y: y - c * 1.25 }, { x: 0.5, y: y - c + ecart(g, i, 2, 0.04) }, { x: 0.93, y: y + 0.03 }], 5), 0.034, CORDE);
    for (const s of [-1, 1]) bout(ctx, s * 0.92, y + 0.03, 0.037, CORDE, g + i + s);
  }
  if (plein < 5) return;
  // Comble : une corde croisée par-dessus le tout.
  for (const s of [-1, 1]) corde(ctx, courbe([{ x: -s * 0.92, y: -1.38 }, { x: -s * 0.36, y: -0.35 }, { x: s * 0.36, y: 0.5 }, { x: s * 0.92, y: 1.56 }], 6), 0.03, eclaircir(CORDE, 0.08));
}

/** Pendus aux ridelles entre les roues, comme les volets de la caravane : un rouleau de corde, un seau, un sac, une fourche. */
function pendre(ctx: Ctx, g: number, n: number): void {
  if (n > 0) {
    sac(ctx, 1.1, 0.34, 0.2, 1, g);
    for (let k = 0; k < 3; k++) corde(ctx, ovale(1.08, -0.3, 0.19 - 0.045 * k, 0.21 - 0.05 * k, g + k, 0.05, k, 18), 0.032, CORDE);
  }
  if (n > 1) {
    const seau = ovale(-1.1, 0.36, 0.17, 0.17, g, 0.02, 0, 22);
    ombreContact(ctx, seau, 0.07, 0.5);
    remplir(ctx, seau, '#9a6b3e');
    bomber(ctx, seau, 0.3);
    remplir(ctx, ovale(-1.1, 0.36, 0.125, 0.125, g, 0.02, 0, 18), '#3a2a22');
    filet(ctx, ovale(-1.1, 0.36, 0.15, 0.15, g, 0.02, 0, 20), '#6d6a72', 0.018, true);
    contourEncre(ctx, seau, { ep: 0.028, graine: g });
    latte(ctx, -1.03, -0.28, 0.86, 0.055, '#b98a52', { angle: Math.PI / 2, graine: g, ep: 0.022 });
  }
}

/** Clé d'image d'un chargement : ce qui se voit, rien d'autre. */
export const cleCharge = (l: readonly Emplacement[]): string => l.map((e) => `${e.ressource}${e.palier}`).join('+') || 'vide';

/** La caisse d'une brouette, dans ce repère (avant vers -y). */
const CAISSE: Zone = { x0: -0.2, x1: 0.2, y0: -0.35, y1: 0.36 };
/** Hauteur du tas dans la brouette : un, deux ou trois rangs. */
const rangsDe = (charge: readonly Charge[], plein?: number): number => { const n = charge.reduce((s, c) => s + c.quantite, 0) / (plein ?? 12); return n > 0.7 ? 3 : n > 0.36 ? 2 : 1; };
/** Clé d'image de ce que porte une brouette. */
export const cleBrouettee = (charge: readonly Charge[] = [], plein?: number): string => (charge.length ? `${charge.slice(0, SORTES_MAX).map((c) => c.ressource).join('+')}|${rangsDe(charge, plein)}` : 'vide');
/** Ce que porte une brouette : les mêmes bûches, pierres, sacs et paniers que sur le chariot, chaque sorte derrière la précédente. À peindre dans le repère de la brouette (avant vers +x). */
export function peindreBrouettee(ctx: Ctx, env: Env, charge: readonly Charge[] = [], plein: number | undefined, g: number): void {
  const l = charge.filter((c) => c.quantite > 0).slice(0, SORTES_MAX);
  if (!l.length) return;
  const n = rangsDe(l, plein);
  const h = long(CAISSE) / l.length;
  ici(ctx, 0, 0, Math.PI / 2, () => {
    for (let rang = 0; rang < n; rang++) l.forEach((c, i) => {
      const r = 0.035 * rang;
      ctx.save();
      empilageDe(c.ressource)(ctx, env, { x0: CAISSE.x0 + r, x1: CAISSE.x1 - r, y0: CAISSE.y0 + i * h + r, y1: CAISSE.y0 + (i + 1) * h - r }, rang, g + i * 13 + rang * 97);
      ctx.restore();
    });
  });
}

/** Le chargement entier, à peindre sur le chariot vide. */
export function creerChargement(l: readonly Emplacement[], graine: number): ObjetScene[] {
  if (!l.length) return [];
  const haut = (e: Emplacement): number => 0.95 + 0.17 * e.palier;
  const plein = l.reduce((s, e) => s + e.palier * long(e.zone) * larg(e.zone), 0) / (long(PLATEAU) * larg(PLATEAU));
  return [objet('exterieurHaut', (ctx, env) => {
    if (plein > 3.4) pendre(ctx, graine + 5, plein > 4.4 ? 2 : 1);
    // De l'avant vers l'arrière : chaque tas recouvre un peu celui qui le précède.
    for (const [i, e] of [...l].sort((a, b) => a.zone.y0 - b.zone.y0 || a.zone.x0 - b.zone.x0).entries()) empiler(ctx, env, e, graine + 200 + i * 40);
    if (l.some((e) => ['paille', 'ble', 'fourrage'].includes(e.ressource))) brinsCouches(ctx, semis(40, 1.9, 3.3, graine), 0.13, 1, 1.6, PALETTE.paille, graine);
    arrimer(ctx, l, graine);
  }, {
    emprise: { x0: -1.45, y0: -1.9, x1: 1.45, y1: 2.15 }, graine: graine + 9, neige: { force: 0.55 },
    ombre(ctx, env) {
      for (const e of l) {
        const h = long(e.zone) * RANGS[e.palier]![1];
        if (h > 0.1) ombreVolume(ctx, rectangle((e.zone.x0 + e.zone.x1) / 2, e.zone.y1 - h / 2, larg(e.zone) * 0.96, h), haut(e), env);
      }
    },
  })];
}
