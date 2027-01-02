import { METAUX } from './donnees/finitions';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, remplir, TRAIT } from './rendu/encre';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { dorure, velours } from './rendu/meubles/ornements';
import { boule, cylindre, filet, rivet } from './rendu/meubles/outils';
import { alpha, assombrir, eclaircir } from './rendu/palette';
import { blocsPierre, planches } from './rendu/textures';
import { biseau, bomber, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Cinq casiers à vin, où chaque bouteille a sa place : on en prend une, il reste un trou. */
type Ctx = CanvasRenderingContext2D;
export const CASIERS = [
  { nom: 'Croisillons', places: 24, h: 0.84, dit: 'Six losanges de bois, quatre bouteilles dans chacun.' },
  { nom: 'Mur', places: 24, h: 0.5, dit: 'Un panneau percé : on ne voit que les fonds de bouteille.' },
  { nom: 'Étages', places: 24, h: 1, dit: 'Deux rangs de bouteilles couchées, et les tonnelets dessous.' },
  { nom: 'Voûte', places: 24, h: 0.9, dit: 'Une niche de pierre dans le mur de la cave.' },
  { nom: 'Présentoir', places: 8, h: 0.62, dit: 'Huit places seulement, pour tes meilleurs vins.' },
] as const;
const VERRES = ['#3e6a47', '#6d2434', '#3e6a47', '#7a5a2c', '#6d2434', '#3e6a47', '#6d2434'];
const verre = (i: number): string => VERRES[(i * 3 + 2) % 7]!;
const [BOIS, CLAIR, FER] = ['#7a4327', '#a8683f', METAUX.fer];
/** Bouteille et tonnelet du jeu, tels quels (`reserves.ts`, qui ne les partage pas). */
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
function tonnelet(ctx: Ctx, x: number, y: number, L: number, W: number, bois: string, fer: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  const flanc = (s: number): Vec[] => Array.from({ length: 11 }, (_, i) => ({ x: (i / 10 - 0.5) * L, y: (s * W * (0.8 + 0.2 * Math.sin((i / 10) * Math.PI))) / 2 }));
  const forme = [...flanc(-1), ...flanc(1).reverse()];
  ombreContact(ctx, forme, 0.045, 0.6);
  remplir(ctx, forme, bois);
  for (let k = -2; k <= 2; k++) filet(ctx, flanc(1).map((q) => ({ x: q.x, y: q.y * k * 0.38 })), alpha(assombrir(bois, 0.65), 0.75), 0.01);
  for (const u of [-0.38, -0.2, 0.2, 0.38]) {
    const w = (W * (0.8 + 0.2 * Math.sin((u + 0.5) * Math.PI))) / 2;
    dorure(ctx, [{ x: u * L, y: -w }, { x: u * L, y: w }], fer, 0.018);
  }
  cylindre(ctx, forme, 0.7);
  contourEncre(ctx, forme, { ep: 0.024, graine });
  boule(ctx, 0, 0, 0.022, '#d9ab70', graine);
  ctx.restore();
}

/** Le fond d'une bouteille couchée, vu de face : le verre, son creux, un éclat. */
function fond(c: Ctx, x: number, y: number, r: number, i: number): void {
  const t = verre(i); const q = ovale(x, y, r, r, 1, 0, 0, 22);
  ombreContact(c, q, 0.03, 0.6); remplir(c, q, t); bomber(c, q, 0.5);
  polygoneEncre(c, ovale(x, y, r * 0.55, r * 0.55, 1, 0, 0, 18), assombrir(t, 0.35), { ep: 0.008 });
  remplir(c, ovale(x, y, r * 0.24, r * 0.24, 1, 0, 0, 12), eclaircir(t, 0.18));
  remplir(c, ovale(x - r * 0.42, y - r * 0.5, r * 0.24, r * 0.13, 1, 0, -0.7, 12), '#fff6d8b0');
  contourEncre(c, q, { ep: 0.016, graine: i });
}
/** Un meuble de bois : le cadre, et son creux sombre. */
function caisse(c: Ctx, l: number, h: number): void {
  const q = rectangleArrondi(0, 0, l, h, 0.03);
  ombreContact(c, q, 0.14, 0.55); planches(c, q, { teinte: BOIS, largeur: 0.2, longueur: 3, graine: 4 }); biseau(c, q, 0.03, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 });
  const d = rectangle(0, 0, l - 0.14, h - 0.14);
  remplir(c, d, '#27160f'); ombreInterne(c, d, 0.1, 0.7); contourEncre(c, d, { ep: 0.016, graine: 2 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) rivet(c, sx * (l / 2 - 0.035), sy * (h / 2 - 0.035), 0.016, METAUX.laiton);
}
const barre = (c: Ctx, a: Vec, b: Vec, ep = 0.03): void => { filet(c, [a, b], '#2a1710', ep + 0.018); filet(c, [a, b], CLAIR, ep); filet(c, [{ x: a.x, y: a.y - ep * 0.22 }, { x: b.x, y: b.y - ep * 0.22 }], eclaircir(CLAIR, 0.25), ep * 0.25); };
const DESSINS: readonly ((c: Ctx, n: number) => void)[] = [
  (c, n) => {
    const [l, h, d] = [2.14, 0.84, 1 / 3]; caisse(c, l, h);
    const [y, x0] = [h / 2 - 0.07, -1];
    for (let i = 0; i < n; i++) { const x = x0 + d * (Math.floor(i / 4) + 0.5); const [u, v] = ([[0, 0.17], [-0.066, 0.045], [0.066, 0.045], [0, -0.08]] as const)[i % 4]!; fond(c, x + u, v, 0.061, i); }
    for (let i = 0; i < 6; i++) { const x = x0 + i * d; barre(c, { x, y: 0 }, { x: x + d / 2, y: -y }); barre(c, { x: x + d / 2, y: -y }, { x: x + d, y: 0 }); barre(c, { x, y: 0 }, { x: x + d / 2, y }); barre(c, { x: x + d / 2, y }, { x: x + d, y: 0 }); }
  },
  (c, n) => {
    const [l, h] = [2.2, 0.5]; const q = rectangleArrondi(0, 0, l, h, 0.02);
    ombreContact(c, q, 0.12, 0.55); planches(c, q, { teinte: CLAIR, largeur: 0.25, longueur: 3, graine: 6 }); biseau(c, q, 0.03, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 });
    for (let i = 0; i < 24; i++) { const [x, y] = [(i % 12 - 5.5) * 0.176, i < 12 ? 0.108 : -0.108]; const t = ovale(x, y, 0.08, 0.08, 1, 0, 0, 24); remplir(c, t, '#1d100b'); ombreInterne(c, t, 0.04, 0.7); contourEncre(c, t, { ep: 0.012, graine: i }); if (i < n) fond(c, x, y, 0.066, i); }
  },
  (c, n) => {
    const [l, h] = [2, 1]; caisse(c, l, h);
    for (let i = 0; i < n; i++) couchee(c, (i % 12 - 5.5) * 0.155, i < 12 ? -0.02 : -0.29, 0.24, 0.1, verre(i), i, i % 3 ? '#a5342b' : '#d9a441');
    for (let i = 1; i < 12; i++) barre(c, { x: (i - 6) * 0.155, y: -0.42 }, { x: (i - 6) * 0.155, y: 0.11 }, 0.01);
    for (const y of [-0.155, 0.125]) barre(c, { x: -0.93, y }, { x: 0.93, y });
    for (let i = 0; i < 4; i++) tonnelet(c, (i - 1.5) * 0.45, 0.285, 0.27, 0.3, '#a56b3a', FER, i);
  },
  (c, n) => {
    const arc = (r: number, bas: number, k = 1): Vec[] => [{ x: r, y: bas }, { x: -r, y: bas }, ...Array.from({ length: 25 }, (_, i) => ({ x: -Math.cos((i / 24) * Math.PI) * r, y: 0.12 - Math.sin((i / 24) * Math.PI) * 0.57 * k }))];
    const dehors = arc(1.06, 0.45); const dedans = arc(0.9, 0.37, 0.8);
    ombreContact(c, dehors, 0.12, 0.5); blocsPierre(c, dehors, { teinte: '#a79d8e', largeur: 0.3, hauteur: 0.16, graine: 5 }); biseau(c, dehors, 0.04, 1); contourEncre(c, dehors, { ep: TRAIT.moyen, graine: 3 });
    remplir(c, dedans, '#1c1413'); ombreInterne(c, dedans, 0.14, 0.8);
    // Les bouteilles s'empilent : chacune se pose entre deux autres.
    const rangs = [9, 8, 7]; let i = 0;
    rangs.forEach((m, k) => { for (let j = 0; j < m && i < n; j++, i++) fond(c, (j - (m - 1) / 2) * 0.178, 0.285 - k * 0.156, 0.084, i); });
    contourEncre(c, dedans, { ep: 0.022, graine: 4 });
  },
  (c, n) => {
    const [l, h] = [1.9, 0.62]; caisse(c, l, h);
    const q = rectangle(0, 0, l - 0.16, h - 0.16); velours(c, q, '#7c2335', 4); ombreInterne(c, q, 0.06, 0.5); contourEncre(c, q, { ep: 0.014, graine: 2 });
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.212; for (const y of [-0.1, 0.11]) filet(c, [{ x: x - 0.07, y }, { x: x - 0.045, y: y + 0.018 }, { x: x + 0.045, y: y + 0.018 }, { x: x + 0.07, y }], METAUX.laiton, 0.02); if (i < n) couchee(c, x, -0.005, 0.4, 0.125, verre(i), i, '#d9a441'); }
  },
];
/** `x`, `y` : le milieu de son bord contre le mur. */
export function dessinerCasier(c: Ctx, x: number, y: number, modele: number, bouteilles: number, k: number): void {
  c.save(); c.translate(x, y + (CASIERS[modele]!.h / 2) * k); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  DESSINS[modele]!(c, Math.min(bouteilles, CASIERS[modele]!.places)); c.restore();
}
