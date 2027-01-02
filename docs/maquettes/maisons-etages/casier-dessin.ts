import { METAUX } from './donnees/finitions';
import type { Vec } from './rendu/contrat';
import { contourEncre, remplir, TRAIT } from './rendu/encre';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { filet, rivet } from './rendu/meubles/outils';
import { bouteille } from './rendu/meubles/vaisselle';
import { alpha, eclaircir } from './rendu/palette';
import { paille, planches } from './rendu/textures';
import { biseau, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Cinq casiers à vin VUS D'EN HAUT, comme tous les meubles du jeu. Chaque bouteille a sa place : on en prend une, il reste un trou. */
type Ctx = CanvasRenderingContext2D;
export const CASIERS = [
  { nom: 'Double rang', places: 24, h: 0.96, dit: 'Ouvert sur le dessus : deux rangs de bouteilles couchées.' },
  { nom: 'Goulots', places: 24, h: 0.8, dit: 'Un meuble fermé : seuls les goulots dépassent, sur deux étages.' },
  { nom: 'Caisses', places: 24, h: 0.68, dit: 'Quatre caisses de paille, six bouteilles debout dans chacune.' },
  { nom: 'Rond', places: 24, h: 1.3, dit: 'Au milieu de la cave : les bouteilles en rayons de soleil.' },
  { nom: 'De coin', places: 24, h: 1.5, dit: 'Il se glisse dans un coin, les bouteilles en éventail.' },
] as const;
const VERRES = ['#3e6a47', '#6d2434', '#3e6a47', '#7a5a2c', '#6d2434', '#3e6a47', '#6d2434'];
const verre = (i: number): string => VERRES[(i * 3 + 2) % 7]!;
const cire = (i: number): string => (i % 3 ? '#a5342b' : '#d9a441');
const [BOIS, CLAIR] = ['#7a4327', '#a8683f'];
/** La bouteille du jeu, telle quelle (`reserves.ts`, qui ne la partage pas) : vue d'en haut, goulot vers le bas. */
function couchee(ctx: Ctx, x: number, y: number, L: number, W: number, verre: string, graine: number, cire: string): void {
  const [a, b] = [y - L / 2, y + L / 2];
  const forme = [{ x: x - W / 2, y: a }, { x: x + W / 2, y: a }, { x: x + W / 2, y: b - L * 0.36 }, { x: x + W * 0.17, y: b - L * 0.22 }, { x: x + W * 0.17, y: b }, { x: x - W * 0.17, y: b }, { x: x - W * 0.17, y: b - L * 0.22 }, { x: x - W / 2, y: b - L * 0.36 }];
  ombreContact(ctx, forme, 0.025, 0.55);
  remplir(ctx, forme, verre);
  filet(ctx, [{ x: x - W * 0.22, y: a + 0.02 }, { x: x - W * 0.22, y: b - L * 0.42 }], alpha('#fff6d8', 0.6), W * 0.12);
  remplir(ctx, rectangle(x, y - L * 0.12, W * 0.9, L * 0.2), '#ecdcae');
  remplir(ctx, rectangle(x, b - 0.018, W * 0.4, 0.04), cire);
  contourEncre(ctx, forme, { ep: 0.018, graine });
}
const tournee = (c: Ctx, x: number, y: number, a: number, L: number, W: number, i: number): void => { c.save(); c.translate(x, y); c.rotate(a); couchee(c, 0, 0, L, W, verre(i), i, cire(i)); c.restore(); };
const bois = (c: Ctx, q: readonly Vec[], teinte: string, g: number, ombre = 0.13, angle = 0): void => { if (ombre) ombreContact(c, q, ombre, 0.55); planches(c, q, { teinte, largeur: 0.2, longueur: 3, graine: g, angle }); biseau(c, q, 0.03, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); };
const creux = (c: Ctx, q: readonly Vec[]): void => { remplir(c, q, '#27160f'); ombreInterne(c, q, 0.07, 0.7); contourEncre(c, q, { ep: 0.016, graine: 2 }); };
const barre = (c: Ctx, a: Vec, b: Vec, ep: number): void => { filet(c, [a, b], '#2a1710', ep + 0.016); filet(c, [a, b], CLAIR, ep); filet(c, [{ x: a.x, y: a.y - ep * 0.2 }, { x: b.x, y: b.y - ep * 0.2 }], eclaircir(CLAIR, 0.25), ep * 0.25); };
const clous = (c: Ctx, l: number, h: number, y = 0): void => { for (const sx of [-1, 1]) for (const sy of [-1, 1]) rivet(c, sx * (l / 2 - 0.035), y + sy * (h / 2 - 0.035), 0.016, METAUX.laiton); };
const rayon = (a: number, r: number): Vec => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
const DESSINS: readonly ((c: Ctx, n: number) => void)[] = [
  (c, n) => {
    const [l, h] = [2.06, 0.96]; bois(c, rectangleArrondi(0, 0, l, h, 0.03), BOIS, 4); creux(c, rectangle(0, 0, l - 0.14, h - 0.14));
    for (let i = 0; i < n; i++) tournee(c, (i % 12 - 5.5) * 0.16, i < 12 ? 0.215 : -0.215, 0, 0.37, 0.112, i);
    for (let i = 1; i < 12; i++) barre(c, { x: (i - 6) * 0.16, y: -0.41 }, { x: (i - 6) * 0.16, y: 0.41 }, 0.012);
    barre(c, { x: -0.96, y: 0 }, { x: 0.96, y: 0 }, 0.036); clous(c, l, h);
  },
  (c, n) => {
    // L'étage du bas avance plus que celui du haut : d'en haut, on voit les deux rangs de goulots.
    const l = 2.06; const socle = rectangleArrondi(0, -0.02, l, 0.52, 0.03);
    ombreContact(c, socle, 0.13, 0.55);
    for (let i = 0; i < 12; i++) { const x = (i - 5.5) * 0.16; if (i < n) tournee(c, x, 0.21, 0, 0.4, 0.112, i); }
    bois(c, rectangleArrondi(0, -0.03, l, 0.44, 0.03), BOIS, 4, 0.05);
    for (let i = 12; i < 24; i++) { const x = (i - 17.5) * 0.16; creux(c, rectangle(x, 0.12, 0.12, 0.13)); if (i < n) tournee(c, x, 0.035, 0, 0.36, 0.112, i); }
    bois(c, rectangleArrondi(0, -0.19, l, 0.42, 0.03), CLAIR, 7, 0.07); clous(c, l, 0.42, -0.19);
  },
  (c, n) => {
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * 0.53; const g = (k % 2 ? 1 : -1) * 0.02;
      c.save(); c.translate(x, g); c.rotate(g * 1.4);
      bois(c, rectangleArrondi(0, 0, 0.48, 0.62, 0.02), k % 2 ? CLAIR : BOIS, 4 + k, 0.1, Math.PI / 2);
      const d = rectangle(0, 0, 0.39, 0.53); creux(c, d); c.save(); c.beginPath(); d.forEach((q) => c.lineTo(q.x, q.y)); c.clip(); paille(c, d, { graine: k + 2, teinte: '#d9b662', desordre: 0.9 }); c.restore(); ombreInterne(c, d, 0.05, 0.5);
      for (let j = 0; j < 6; j++) { const i = k * 6 + j; const [px, py] = [(j % 2 - 0.5) * 0.185, (Math.floor(j / 2) - 1) * 0.168]; if (i < n) bouteille(c, px, py, 0.071, verre(i), i); else { const t = ovale(px, py, 0.055, 0.055, i, 0.05, 0, 18); remplir(c, t, alpha('#4a2f14', 0.55)); ombreInterne(c, t, 0.03, 0.6); } }
      c.restore();
    }
  },
  (c, n) => {
    bois(c, ovale(0, 0, 0.64, 0.64, 3, 0, 0, 48), BOIS, 4, 0.16); creux(c, ovale(0, 0, 0.585, 0.585, 3, 0, 0, 48));
    for (let i = 0; i < n; i++) { const a = (i / 24) * Math.PI * 2 - Math.PI / 2; const p = rayon(a, 0.4); tournee(c, p.x, p.y, a + Math.PI / 2, 0.34, 0.096, i); }
    for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * Math.PI * 2 - Math.PI / 2; barre(c, rayon(a, 0.22), rayon(a, 0.58), 0.01); }
    bois(c, ovale(0, 0, 0.225, 0.225, 3, 0, 0, 30), CLAIR, 7, 0.06);
  },
  (c, n) => {
    // Le coin du mur est en haut à gauche ; deux arcs de bouteilles, goulots vers la pièce.
    c.save(); c.translate(-1.35, -0.75);
    const quart = (r0: number, r1: number): Vec[] => [...Array.from({ length: 21 }, (_, i) => rayon((i / 20) * (Math.PI / 2), r1)), ...Array.from({ length: 21 }, (_, i) => rayon((1 - i / 20) * (Math.PI / 2), r0))];
    bois(c, [{ x: 0, y: 0 }, ...quart(0, 1.48).slice(0, 21)], BOIS, 4, 0.14); creux(c, quart(0.36, 0.84)); creux(c, quart(0.92, 1.4));
    const arc = (de: number, m: number, r: number): void => {
      for (let j = 0; j < m; j++) { const a = ((j + 0.5) / m) * (Math.PI / 2); if (de + j < n) { const p = rayon(a, r); tournee(c, p.x, p.y, a - Math.PI / 2, 0.42, 0.118, de + j); } }
      for (let j = 1; j < m; j++) { const a = (j / m) * (Math.PI / 2); barre(c, rayon(a, r - 0.23), rayon(a, r + 0.23), 0.012); }
    };
    arc(0, 8, 0.6); arc(8, 16, 1.16);
    c.restore();
  },
];
/** `x`, `y` : le milieu de son bord contre le mur. */
export function dessinerCasier(c: Ctx, x: number, y: number, modele: number, bouteilles: number, k: number): void {
  c.save(); c.translate(x, y + (CASIERS[modele]!.h / 2) * k); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  DESSINS[modele]!(c, Math.min(bouteilles, CASIERS[modele]!.places)); c.restore();
}
