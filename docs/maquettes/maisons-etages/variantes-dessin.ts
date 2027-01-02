import { METAUX } from './donnees/finitions';
import { barre, tasDOr } from './coffres-dessin';
import { type Dedans, anneauCrochet, dessinerCrochets, dessinerRobinet, dessinerTonneau, pendu } from './pendu-dessin';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, remplir, TRAIT } from './rendu/encre';
import { envPourHeure } from './rendu/env';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { creerTasAuSol } from './rendu/chantiers';
import { creerMeuble } from './rendu/meubles';
import { metal } from './rendu/meubles/ornements';
import { filet } from './rendu/meubles/outils';
import { creerMobilier } from './rendu/mobilier';
import { PALETTE, alpha, assombrir } from './rendu/palette';
import { planches, tissu } from './rendu/textures';
import { biseau, bomber, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Cinq façons de montrer chaque chose, toutes vues d'en haut, et qui se vident une par une. Repère : la cave, en mètres. */
type Ctx = CanvasRenderingContext2D;
interface Version { nom: string; dit: string; places: number; /** Ce que l'on prend d'un coup. */ pas?: number; dessiner: (c: Ctx, n: number, quoi: Dedans) => void }
const env = { ...envPourHeure(13), pxParM: 110 };
const MILIEU = { x: 2.1, y: 1.72 };
const ici = (c: Ctx, x: number, y: number, k: number, f: () => void, a = 0): void => { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; f(); c.restore(); };
const corde = (c: Ctx, q: readonly Vec[]): void => { filet(c, q, PALETTE.encre, 0.034); filet(c, q, '#c9a873', 0.018); };

export const VIANDE: readonly Version[] = [
  { nom: 'Barre', places: 12, dit: 'Une barre le long du mur, un crochet par quartier.', dessiner: (c, n) => dessinerCrochets(c, 2.1, 0.46, n, 1.4) },
  { nom: 'Couronne', places: 12, dit: 'Un cercle de fer au plafond, la viande tout autour.', dessiner: (c, n) => ici(c, MILIEU.x, MILIEU.y, 1.3, () => {
    const R = 0.66; const q = ovale(0, 0, R, R, 1, 0, 0, 48); const de = (i: number, r = R): Vec => ({ x: Math.cos((i / 12) * Math.PI * 2) * r, y: Math.sin((i / 12) * Math.PI * 2) * r });
    for (let i = 0; i < 12; i++) { const p = de(i); if (i < n) pendu(c, p.x, p.y, i, 1.2); }
    for (let i = 0; i < 4; i++) corde(c, [{ x: 0, y: 0 }, de(i * 3 + 0.5)]);
    filet(c, q, PALETTE.encre, 0.056, true); filet(c, q, '#74727d', 0.034, true); filet(c, ovale(-0.005, -0.006, R, R, 1, 0, 0, 48), '#b4b2bd', 0.008, true);
    for (let i = 0; i < 12; i++) { const p = de(i); anneauCrochet(c, p.x, p.y, (i / 12) * Math.PI * 2 + Math.PI / 2); }
    polygoneEncre(c, ovale(0, 0, 0.06, 0.06, 1, 0, 0, 20), METAUX.fer, { ep: 0.02 });
  }) },
  { nom: 'Cordes', places: 12, dit: 'Deux cordes tendues d’un mur à l’autre, au-dessus de la cave.', dessiner: (c, n) => {
    for (let r = 0; r < 2; r++) { const de = (u: number): Vec => ({ x: 0.16 + u * 3.9, y: 0.95 + r * 1.2 + (u - 0.5) * (r ? -0.3 : 0.3) }); for (let j = 0; j < 6; j++) { const i = r * 6 + j; const p = de((j + 0.8) / 6.6); if (i < n) pendu(c, p.x, p.y, i, 1.6); } corde(c, [de(0), de(1)]); for (let j = 0; j < 6; j++) { const p = de((j + 0.8) / 6.6); anneauCrochet(c, p.x, p.y, 0); } }
  } },
];
export const TONNEAUX: readonly Version[] = [
  { nom: 'Ouvert', places: 40, dit: 'Un gros tonneau pour tout : la nourriture s’empile en quatre couches.', dessiner: (c, n, q) => dessinerTonneau(c, MILIEU.x, MILIEU.y, q, n, 1.45) },
  { nom: 'Robinet', places: 40, dit: 'Pour le vin et la bière : une trappe vitrée et une jauge.', dessiner: (c, n, q) => dessinerRobinet(c, MILIEU.x, MILIEU.y - 0.1, q, n, 1.25) },
  { nom: 'Petit', places: 18, dit: 'Le tonneau du jeu, à sa vraie taille, avec dix-huit places.', dessiner: (c, n, q) => dessinerTonneau(c, MILIEU.x, MILIEU.y - 0.05, q, n, 1, { R: 0.345, places: 18 }) },
];
/** Une bourse vue d'en haut : le cuir rebondi, les plis qui montent vers le nœud. */
const sacDessus = (c: Ctx, x: number, y: number, r: number, t: string, g: number): void => ici(c, x, y, r, () => {
  const q = ovale(0, 0, 1, 0.94, g, 0.05, 0, 40); ombreContact(c, q, 0.22, 0.6); remplir(c, q, t); bomber(c, q, 0.7);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + hacher(g, i) * 0.2; filet(c, [{ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3 }, { x: Math.cos(a + 0.06) * (0.62 + 0.24 * hacher(g, i, 2)), y: Math.sin(a + 0.06) * (0.62 + 0.2 * hacher(g, i, 2)) }], alpha('#2e1710', 0.6), 0.05); }
  contourEncre(c, q, { ep: 0.1, graine: g });
  const col = Array.from({ length: 18 }, (_, i) => ({ x: Math.cos(i * 0.349) * (i % 2 ? 0.25 : 0.38), y: Math.sin(i * 0.349) * (i % 2 ? 0.25 : 0.38) })); polygoneEncre(c, col, assombrir(t, 0.18), { ep: 0.06 });
  filet(c, ovale(0, 0, 0.23, 0.23, 1, 0, 0, 20), PALETTE.encre, 0.15, true); filet(c, ovale(0, 0, 0.23, 0.23, 1, 0, 0, 20), '#e0b04a', 0.08, true); remplir(c, ovale(0, 0, 0.13, 0.13, 1, 0, 0, 14), '#2e1710');
}, hacher(g, 9) * 6);
/** Trente lingots en trois couches croisées, chacune plus étroite : celles du dessous restent visibles. */
const PLACES_LINGOTS = [
  ...Array.from({ length: 15 }, (_, i) => ({ x: (i % 3 - 1) * 0.84, y: (Math.floor(i / 3) - 2) * 0.37, a: 0, h: 0 })),
  ...Array.from({ length: 10 }, (_, i) => ({ x: (i % 5 - 2) * 0.37, y: (Math.floor(i / 5) - 0.5) * 0.83, a: Math.PI / 2, h: 1 })),
  ...Array.from({ length: 5 }, (_, i) => ({ x: 0, y: (i - 2) * 0.35, a: 0, h: 2 })),
];
export const ORS: readonly Version[] = [
  { nom: 'Tas', places: 30000, pas: 500, dit: 'Un monceau de pièces, avec ses sommets et ses crêtes.', dessiner: (c, n) => tasDOr(c, n, MILIEU.x, MILIEU.y) },
  { nom: 'Lingots', places: 30000, pas: 1000, dit: 'Des lingots empilés en croix, 1 000 pièces chacun.', dessiner: (c, n) => { PLACES_LINGOTS.slice(0, Math.ceil(n / 1000)).forEach((p, i) => barre(c, MILIEU.x + p.x - p.h * 0.03, MILIEU.y + p.y - p.h * 0.05, 0.8 + 0.01 * hacher(i, 3), p.a + (hacher(i, 7) - 0.5) * 0.05, 5 + i, 0.07 + p.h * 0.03)); } },
  { nom: 'Sacs', places: 15000, pas: 1500, dit: 'Des bourses de cuir, 1 500 pièces chacune, sur une table du jeu. Elles vont sur tout meuble plat.', dessiner: (c, n) => { duJeu(c, 'table_bois', MILIEU.x, MILIEU.y, 1.9, 1); for (let i = 0; i < Math.ceil(n / 1500); i++) sacDessus(c, MILIEU.x + (i % 5 - 2) * 0.6 + (i === 3 ? 0.07 : i === 2 ? -0.05 : 0) + (hacher(i, 4) - 0.5) * 0.06, MILIEU.y + (i < 5 ? -0.42 : 0.34) + (hacher(i, 5) - 0.5) * 0.06, 0.235, ['#8b5a35', '#7a3f34', '#94683a'][i % 3]!, 4 + i); } },
];
/** Une pépite vue d'en haut : bosselée, avec ses creux et un éclat. */
const pepite = (c: Ctx, x: number, y: number, r: number, g: number): void => {
  const q = ovale(x, y, r, r * 0.8, g, 0.22, hacher(g, 1) * 3, 16); ombreContact(c, q, 0.05, 0.6); remplir(c, q, '#dda636'); bomber(c, q, 0.7);
  for (let i = 0; i < 4; i++) { const a = hacher(g, i, 2) * 6.28; const d = r * 0.45 * hacher(g, i, 3); remplir(c, ovale(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.2, r * 0.13, g + i, 0.2, a, 10), i % 2 ? alpha('#fff3b8', 0.75) : alpha('#8a5416', 0.5)); }
  contourEncre(c, q, { ep: 0.022, graine: g });
};
/** La recette, en quatre étapes : ce qu'on apporte, le four chauffe, l'or coule, le lingot est froid. */
export const ETAPES_FONTE = [
  { nom: '1. Réunir', atelier: 'charger', dit: '1 000 pièces et deux paniers de charbon. Il faut un fondeur.', pepites: 'Huit pépites d’or de la mine et deux paniers de charbon. Il faut un fondeur.' },
  { nom: '2. Fondre', atelier: 'cuire', dit: 'Le fondeur travaille une heure et demie, puis le four chauffe douze heures.' },
  { nom: '3. Couler', atelier: 'coulee', dit: 'L’or liquide sort du four et coule dans le moule.' },
  { nom: '4. Le lingot', atelier: 'vide', dit: 'Un lingot de 1 000 pièces. Pour ravoir l’argent, vends-le à un marchand.' },
] as const;
export function dessinerFonte(c: Ctx, etape: number, avec: 'pieces' | 'pepites'): void {
  const e = ETAPES_FONTE[etape]!; const vif = { ...env, temps: performance.now() / 1000 };
  ici(c, MILIEU.x - 0.35, MILIEU.y - 0.28, 1.15, () => { for (const o of creerMobilier('four_fondeur', 0, 0, 0, { graine: 5, modele: 0, atelier: e.atelier, contenu: 'or' })) o.dessiner(c, vif); });
  if (!etape) {
    if (avec === 'pieces') ici(c, 1.6, 2.92, 0.62, () => tasDOr(c, 1000, 0, 0)); else for (let i = 0; i < 8; i++) pepite(c, 1.35 + (i % 4) * 0.24, 2.86 + Math.floor(i / 4) * 0.23, 0.105, 11 + i);
    for (const x of [2.5, 2.9]) ici(c, x, 2.98, 1, () => { for (const o of creerTasAuSol('charbon', 1, Math.round(x * 10))) o.dessiner(c, env); });
  }
  if (etape === 3) barre(c, 2.3, 2.9, 0.8, -0.08, 8, 0.08);
}
const duJeu = (c: Ctx, type: string, x: number, y: number, k: number, part: number, modele = 0): void => ici(c, x, y, k, () => { for (const o of creerMeuble(type, 0, 0, 0, { modele, graine: 5 + modele, plein: part })) o.dessiner(c, env); });
