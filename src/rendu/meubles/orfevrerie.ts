import { contourEncre, remplir } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ombreContact, ombreInterne } from '../volume';
import { gemme } from './ornements';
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
