import { contourEncre, remplir } from '../encre';
import { courbe, ovale, polygoneRegulier, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ombreContact, ombreInterne } from '../volume';
import type { Vec } from '../contrat';
import { gemme, metal, perles, velours } from './ornements';
import { type Ctx, type Plan, boule, filet, objetMeuble, patine, plateau, poteau, rivet } from './outils';
import { bougie } from './vaisselle';

const ACIER = '#8f979c';
/** Un petit outil couché : manche de bois et fer. */
function outil(ctx: Ctx, x: number, y: number, L: number, a: number, fer: number, manche: string): void {
  const p = (d: number): { x: number; y: number } => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  for (const [de, vers, c, e] of [[-L / 2, 0, manche, 0.026], [0, L / 2, ACIER, fer]] as const) {
    filet(ctx, [p(de), p(vers)], PALETTE.encre, e + 0.018);
    filet(ctx, [p(de), p(vers)], c, e);
  }
}
/** Un anneau posé à plat, avec ou sans pierre. */
function anneau(ctx: Ctx, x: number, y: number, r: number, metal: string, pierre?: string): void {
  const tour = ovale(x, y, r, r, 1, 0, 0, 18);
  filet(ctx, tour, PALETTE.encre, r * 0.8, true);
  filet(ctx, tour, metal, r * 0.42, true);
  if (pierre) gemme(ctx, x, y - r, r * 0.72, pierre, metal);
}

/**
 * L'établi d'orfèvre : le plateau échancré où il s'assied, et le tablier de cuir qui recueille la limaille. `stock.etape` : 0 rien dessus, 1 on y apporte ou l'on y travaille ;
 * `stock.part` : où l'on en est, 0..1. Sans cela (catalogue, Construire), on le montre au travail.
 */
export function etabliOrfevre(p: Plan) {
  const { l, h, modele, graine } = p;
  const etape = p.stock?.['etape'] ?? 2;
  const part = p.stock?.['part'] ?? 0.7;
  const bois = p.nuance(p.teinte ?? ['#9a6536', '#74482c'][modele]!, 1, 0.08);
  const cuir = p.nuance(['#a8642f', '#3d3532'][modele]!, 4, 0.06);
  const or = PALETTE.or;
  // Une demi-lune mordue dans le bord du devant.
  const [r, bas] = [0.3, h / 2];
  const arc = Array.from({ length: 13 }, (_, i) => { const a = Math.PI - (i / 12) * Math.PI; return { x: Math.cos(a) * r, y: bas - Math.sin(a) * r * 0.9 }; });
  const contour = [{ x: -l / 2, y: -h / 2 }, { x: l / 2, y: -h / 2 }, { x: l / 2, y: bas }, ...[...arc].reverse(), { x: -l / 2, y: bas }];
  return [
    objetMeuble(p, rectangleArrondi(0, 0, l, h, 0.02), (ctx) => {
      for (const x of [-1, 1]) for (const y of [-1, 1]) poteau(ctx, x * (l / 2 - 0.06), y * (h / 2 - 0.06), 0.1, assombrir(bois, 0.3), graine + x * 3 + y);
      // Le cuir pend sous l'échancrure : la poudre d'or y brille.
      const poche = [...arc, { x: r, y: bas }, { x: -r, y: bas }];
      remplir(ctx, poche, cuir);
      ombreInterne(ctx, poche, 0.12, 0.6);
      filet(ctx, courbe([{ x: -r * 0.8, y: bas - 0.03 }, { x: 0, y: bas - 0.075 }, { x: r * 0.8, y: bas - 0.03 }], 8), alpha(eclaircir(cuir, 0.5), 0.7), 0.012);
      if (etape) for (let i = 0; i < 16; i++) remplir(ctx, ovale((p.tirage(20 + i) - 0.5) * 0.34, bas - 0.06 - p.tirage(50 + i) * 0.13, 0.008, 0.008, i, 0, 0, 6), eclaircir(or, 0.35));
      ctx.save();
      ctx.beginPath();
      contour.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      ctx.clip();
      plateau(ctx, 0, 0, l, h, 4, bois, { graine, usure: p.usure * 0.5 });
      ctx.restore();
      contourEncre(ctx, contour, { ep: 0.034, graine });
      // Les clous qui tiennent le tablier.
      for (let i = 1; i < 12; i += 2) rivet(ctx, arc[i]!.x * 1.09, bas + (arc[i]!.y - bas) * 1.1, 0.013, or);
      // La cheville de bois où l'on appuie l'ouvrage.
      const cheville = rectangleArrondi(0, bas - r * 0.9 + 0.03, 0.13, 0.13, 0.02);
      ombreContact(ctx, cheville, 0.04, 0.6);
      remplir(ctx, cheville, eclaircir(bois, 0.3));
      contourEncre(ctx, cheville, { ep: 0.02, graine });
      // À gauche : les limes, la pince et le petit marteau, chacun à sa place.
      for (const [i, x] of [-0.6, -0.53, -0.46].entries()) outil(ctx, x, 0.13, 0.3, -Math.PI / 2 + (i - 1) * 0.05, 0.014 + i * 0.006, ['#a5442b', '#c9a468', '#3f5f7a'][i]!);
      outil(ctx, -0.5, -0.19, 0.27, -0.12, 0.016, '#c9a468');
      const tete = rectangleArrondi(-0.37, -0.206, 0.055, 0.11, 0.012, -0.12);
      remplir(ctx, tete, ACIER);
      contourEncre(ctx, tete, { ep: 0.018, graine });
      // Au fond : le creuset et l'or fondu, la petite enclume, la chandelle.
      const creuset = ovale(-0.1, -0.24, 0.085, 0.08, graine, 0.03);
      ombreContact(ctx, creuset, 0.05, 0.6);
      remplir(ctx, creuset, '#6d5a50');
      contourEncre(ctx, creuset, { ep: 0.022, graine });
      remplir(ctx, ovale(-0.1, -0.24, 0.056, 0.052, graine, 0.03), etape ? '#ffb52e' : '#33291f');
      if (etape) remplir(ctx, ovale(-0.112, -0.252, 0.026, 0.02, graine, 0.03), '#fff0a8');
      const enclume = [{ x: 0.06, y: -0.28 }, { x: 0.24, y: -0.28 }, { x: 0.34, y: -0.24 }, { x: 0.24, y: -0.2 }, { x: 0.06, y: -0.2 }];
      ombreContact(ctx, enclume, 0.05, 0.6);
      remplir(ctx, enclume, ACIER);
      remplir(ctx, [{ x: 0.07, y: -0.27 }, { x: 0.24, y: -0.27 }, { x: 0.3, y: -0.245 }, { x: 0.07, y: -0.25 }], eclaircir(ACIER, 0.5));
      contourEncre(ctx, enclume, { ep: 0.022, graine });
      bougie(ctx, 0.56, -0.26, graine);
      // À droite : un carré de velours, les pierres qui attendent, et les anneaux finis.
      const drap = rectangleArrondi(0.51, 0.08, 0.27, 0.33, 0.02, 0.05);
      ombreContact(ctx, drap, 0.04, 0.5);
      remplir(ctx, drap, p.nuance(['#5a2f6b', '#7d2436'][modele]!, 6, 0.05));
      contourEncre(ctx, drap, { ep: 0.02, graine });
      if (etape) {
        for (const [i, x, y] of [[0, 0.45, 0.0], [1, 0.52, 0.0], [2, 0.59, 0.01]] as const) gemme(ctx, x, y, 0.03, ['#2f6fd0', '#22a05a', '#dff3fb'][i]!, or);
        for (let i = 0; i < Math.floor(part * 3); i++) anneau(ctx, 0.45 + i * 0.1, 0.16, 0.034, i % 2 ? '#dfe5ea' : or, ['#2f6fd0', undefined, '#22a05a'][i]);
        // L'ouvrage en cours, sur sa cheville.
        anneau(ctx, 0, bas - r * 0.9 + 0.035, 0.042, eclaircir(or, 0.1), part > 0.6 ? '#2f6fd0' : undefined);
      }
      for (const x of [-1, 1]) boule(ctx, x * (l / 2 - 0.045), -h / 2 + 0.045, 0.02, or, graine);
      patine(ctx, contour, p, 0.1);
    }),
  ];
}

const OR = PALETTE.or;
const ARGENT = '#d5dce2';
/** Le présentoir des chefs-d'œuvre : une colonne de bois sombre cerclée de métal, et son velours. L'ombre longue dit qu'il est haut. */
function presentoir(p: Plan, contour: readonly Vec[], bord: string, drap: string, dessus: (ctx: Ctx) => void) {
  return [{ ...objetMeuble(p, contour, (ctx) => {
    remplir(ctx, contour, p.nuance('#4a2d20', 1, 0.05));
    ombreInterne(ctx, contour, 0.05, 0.4);
    contourEncre(ctx, contour, { ep: 0.034, graine: p.graine });
    const reduit = (k: number): Vec[] => contour.map((q) => ({ x: q.x * k, y: q.y * k }));
    metal(ctx, reduit(0.87), bord, p.graine, { ep: 0.018, relief: 0.012 });
    velours(ctx, reduit(0.77), p.nuance(drap, 5, 0.04), p.graine, 0.15);
    filet(ctx, reduit(0.77), PALETTE.encre, 0.012, true);
    dessus(ctx);
  }), brille: true }];
}
const octogone = (l: number): Vec[] => polygoneRegulier(0, 0, l / 2 / Math.cos(Math.PI / 8), 8, Math.PI / 8);
/** Un coffret d'argent dont le couvercle est un ciel de lapis, avec ses étoiles d'or et sa lune. */
export function coffretEtoiles(p: Plan) {
  const { l, h, graine, modele } = p;
  return presentoir(p, rectangleArrondi(0, 0, l, h, 0.05), ARGENT, '#6b2338', (ctx) => {
    const boite = rectangleArrondi(0, 0, l * 0.66, h * 0.62, 0.03);
    ombreContact(ctx, boite, 0.07, 0.65);
    metal(ctx, boite, ARGENT, graine + 1, { ep: 0.022, relief: 0.016 });
    const ciel = rectangleArrondi(0, 0, l * 0.54, h * 0.46, 0.02);
    remplir(ctx, ciel, ['#1f3f9c', '#3f78c8'][modele]!);
    ombreInterne(ctx, ciel, 0.05, 0.4);
    filet(ctx, ciel, PALETTE.encre, 0.012, true);
    remplir(ctx, ovale(0.1, -0.02, 0.062, 0.062, 1, 0), eclaircir(OR, 0.4));
    remplir(ctx, ovale(0.128, -0.034, 0.052, 0.052, 1, 0), ['#1f3f9c', '#3f78c8'][modele]!);
    for (const [x, y, r] of [[-0.15, -0.07, 0.026], [-0.05, 0.05, 0.02], [-0.16, 0.06, 0.016], [-0.02, -0.08, 0.016], [0.17, 0.07, 0.018], [0.03, 0.09, 0.012]] as const) {
      const etoile = Array.from({ length: 10 }, (_, i) => { const [a, q] = [(i / 10) * Math.PI * 2 - Math.PI / 2, i % 2 ? r * 0.45 : r]; return { x: x + Math.cos(a) * q, y: y + Math.sin(a) * q }; });
      remplir(ctx, etoile, eclaircir(OR, 0.45));
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) boule(ctx, x * l * 0.31, y * h * 0.28, 0.024, OR, graine);
    boule(ctx, 0, h * 0.31, 0.028, OR, graine);
  });
}
/** Un petit arbre d'or vu d'en haut : ses branches, ses feuilles d'émeraude, et quatre oiseaux qui s'y posent. */
export function arbreOiseaux(p: Plan) {
  const { l, graine, modele } = p;
  return presentoir(p, octogone(l), OR, '#27468a', (ctx) => {
    const pied = ovale(0, 0, 0.13, 0.13, 1, 0);
    ombreContact(ctx, ovale(0, 0, 0.29, 0.29, graine, 0.06), 0.06, 0.5);
    metal(ctx, pied, OR, graine, { ep: 0.018, relief: 0.012 });
    const bouts = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2 + 0.2; const r = 0.23 + 0.07 * p.tirage(60 + i); return { a, x: Math.cos(a) * r, y: Math.sin(a) * r }; });
    for (const b of bouts) {
      const branche = courbe([{ x: 0, y: 0 }, { x: Math.cos(b.a + 0.3) * 0.13, y: Math.sin(b.a + 0.3) * 0.13 }, b], 6);
      filet(ctx, branche, PALETTE.encre, 0.046);
      filet(ctx, branche, eclaircir(OR, 0.12), 0.026);
    }
    const feuille = (x: number, y: number, a: number): void => {
      const f = [[0.045, 0], [0, 0.022], [-0.045, 0], [0, -0.022]].map(([u, w]) => ({ x: x + Math.cos(a) * u! - Math.sin(a) * w!, y: y + Math.sin(a) * u! + Math.cos(a) * w! }));
      remplir(ctx, f, p.nuance('#1f9a55', Math.round(a * 10), 0.12));
      contourEncre(ctx, f, { ep: 0.011, graine });
      remplir(ctx, ovale(x - 0.008, y - 0.008, 0.012, 0.006, 1, 0, a, 6), '#a8f0c4');
    };
    for (const [i, b] of bouts.entries()) for (const d of [-0.5, 0, 0.5]) { const k = d ? 0.78 : 1.06; feuille(b.x * k + Math.cos(b.a + 1.57) * d * 0.12, b.y * k + Math.sin(b.a + 1.57) * d * 0.12, b.a + d * 1.4 + i * 0.1); }
    // Les oiseaux : un corps rond, la queue, le bec d'or.
    const plume = ['#f7f3e6', '#5f9bdc'][modele]!;
    for (const [x, y, a] of [[-0.13, -0.12, 2.4], [0.15, -0.08, -0.5], [0.05, 0.17, 1.2], [-0.16, 0.12, -2.6]] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      filet(ctx, [{ x: x - c * 0.03, y: y - s * 0.03 }, { x: x - c * 0.085, y: y - s * 0.085 }], PALETTE.encre, 0.042);
      filet(ctx, [{ x: x - c * 0.03, y: y - s * 0.03 }, { x: x - c * 0.08, y: y - s * 0.08 }], assombrir(plume, 0.12), 0.024);
      const corps = ovale(x, y, 0.047, 0.036, 1, 0, a);
      remplir(ctx, corps, plume);
      contourEncre(ctx, corps, { ep: 0.014, graine });
      boule(ctx, x + c * 0.04, y + s * 0.04, 0.022, plume, graine);
      filet(ctx, [{ x: x + c * 0.058, y: y + s * 0.058 }, { x: x + c * 0.08, y: y + s * 0.08 }], '#e08a2e', 0.016);
    }
    boule(ctx, 0, 0, 0.034, eclaircir(OR, 0.25), graine);
  });
}
/** Un œuf de pierre bleue, couché dans un nid de brins d'or, semé de diamants. */
export function oeufNid(p: Plan) {
  const { l, graine, modele } = p;
  return presentoir(p, octogone(l), OR, '#1f5a45', (ctx) => {
    ombreContact(ctx, ovale(0, 0, 0.25, 0.23, graine, 0.05), 0.06, 0.6);
    remplir(ctx, ovale(0, 0, 0.24, 0.22, graine, 0.05), assombrir(OR, 0.5));
    for (let i = 0; i < 46; i++) {
      const [a, r, d] = [p.tirage(100 + i) * Math.PI * 2, 0.17 + 0.075 * p.tirage(150 + i), 0.35 + 0.3 * p.tirage(200 + i)];
      const brin = [-1, 0, 1].map((k) => ({ x: Math.cos(a + k * d) * (r + (k ? 0.015 : 0)), y: Math.sin(a + k * d) * (r + (k ? 0.015 : 0)) * 0.93 }));
      filet(ctx, courbe(brin, 5), alpha(PALETTE.encre, 0.8), 0.022);
      filet(ctx, courbe(brin, 5), p.tirage(250 + i) > 0.5 ? eclaircir(OR, 0.25) : OR, 0.013);
    }
    const oeuf = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return { x: Math.cos(a) * 0.105 * (1 + 0.13 * Math.sin(a)), y: -0.01 + Math.sin(a) * 0.14 }; });
    ombreContact(ctx, oeuf, 0.04, 0.6);
    const g = ctx.createRadialGradient(-0.035, -0.07, 0.01, 0, 0, 0.17);
    g.addColorStop(0, '#a9c8ff');
    g.addColorStop(0.4, '#3a68cf');
    g.addColorStop(1, '#17307f');
    remplir(ctx, oeuf, g);
    contourEncre(ctx, oeuf, { ep: 0.02, graine });
    for (const y of [-0.055, 0.045]) filet(ctx, courbe([{ x: -0.095, y: y - 0.012 }, { x: 0, y: y + 0.018 }, { x: 0.095, y: y - 0.012 }], 6), eclaircir(OR, 0.2), 0.013);
    for (const [x, y] of [[0, -0.1], [-0.05, -0.005], [0, 0.005], [0.05, -0.005], [-0.03, 0.09], [0.03, 0.09]] as const) gemme(ctx, x, y, 0.017, '#eafaff', '#f4f7fa');
    if (modele) for (const a of [0.4, 1.3, 2.2, 3.5, 4.6, 5.6]) { const [x, y] = [Math.cos(a) * 0.215, Math.sin(a) * 0.2]; for (let i = 0; i < 5; i++) boule(ctx, x + Math.cos(i * 1.257) * 0.017, y + Math.sin(i * 1.257) * 0.017, 0.011, '#f6b8c8', graine); boule(ctx, x, y, 0.009, OR, graine); }
  });
}
/** Une couronne légère, de feuilles d'or et de pierres, posée sur son coussin à glands. */
export function couronneFete(p: Plan) {
  const { l, graine, modele } = p;
  return presentoir(p, octogone(l), OR, '#3b2a22', (ctx) => {
    const teinte = ['#7d2436', '#27468a'][modele]!;
    const carre = rectangleArrondi(0, 0, 0.46, 0.46, 0.06, Math.PI / 4);
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; boule(ctx, Math.cos(a) * 0.305, Math.sin(a) * 0.305, 0.026, OR, graine); }
    ombreContact(ctx, carre, 0.05, 0.55);
    velours(ctx, carre, teinte, graine, 0.3);
    contourEncre(ctx, carre, { ep: 0.02, graine });
    const n = 12;
    const cercle = ovale(0, 0, 0.165, 0.165, 1, 0, 0, 36);
    ombreContact(ctx, cercle, 0.05, 0.6);
    // Les feuilles se dressent autour du cercle : on les voit d'en haut, ouvertes comme une fleur.
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const R = i % 3 ? 0.225 : 0.255;
      const f = [[0.15, 0.028], [(0.15 + R) / 2, 0.034], [R, 0], [(0.15 + R) / 2, -0.034], [0.15, -0.028]].map(([u, w]) => ({ x: c * u! - s * w!, y: s * u! + c * w! }));
      remplir(ctx, f, eclaircir(OR, i % 2 ? 0.08 : 0.24));
      contourEncre(ctx, f, { ep: 0.013, graine });
    }
    filet(ctx, cercle, PALETTE.encre, 0.064, true);
    filet(ctx, cercle, OR, 0.042, true);
    filet(ctx, ovale(-0.004, -0.006, 0.17, 0.17, 1, 0, 0, 36), eclaircir(OR, 0.5), 0.01, true);
    perles(ctx, ovale(0, 0, 0.132, 0.132, 1, 0, 0, 36), 0.036, 0.011, '#f7efdf');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.26; gemme(ctx, Math.cos(a) * 0.165, Math.sin(a) * 0.165, i % 2 ? 0.02 : 0.026, i % 2 ? '#1f9a55' : '#e6f8ff', OR); }
  });
}
