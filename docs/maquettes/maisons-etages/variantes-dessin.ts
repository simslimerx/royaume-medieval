import { METAUX, PIERRES } from './donnees/finitions';
import { anneau, calice, collier, couronne, pierre, tasDOr } from './coffres-dessin';
import { type Dedans, anneauCrochet, dessinerCrochets, dessinerCuve, dessinerTonneau, pendu } from './pendu-dessin';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, remplir, TRAIT } from './rendu/encre';
import { envPourHeure } from './rendu/env';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { creerMeuble } from './rendu/meubles';
import { metal } from './rendu/meubles/ornements';
import { filet } from './rendu/meubles/outils';
import { PALETTE, alpha, assombrir } from './rendu/palette';
import { planches, tissu } from './rendu/textures';
import { biseau, bomber, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Cinq façons de montrer chaque chose, toutes vues d'en haut, et qui se vident une par une. Repère : la cave, en mètres. */
type Ctx = CanvasRenderingContext2D;
interface Version { nom: string; dit: string; places: number; /** Ce que l'on prend d'un coup. */ pas?: number; dessiner: (c: Ctx, n: number, quoi: Dedans) => void }
const env = { ...envPourHeure(13), pxParM: 110 };
const MILIEU = { x: 2.1, y: 1.72 };
const OR = '#e2ae3a';
const ici = (c: Ctx, x: number, y: number, k: number, f: () => void, a = 0): void => { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; f(); c.restore(); };
const poutre = (c: Ctx, a: Vec, b: Vec, ep: number, g: number): void => { const L = Math.hypot(b.x - a.x, b.y - a.y); const q = rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, L, ep, Math.atan2(b.y - a.y, b.x - a.x)); ombreContact(c, q, 0.07, 0.5); planches(c, q, { teinte: '#8a5230', largeur: ep, longueur: 3, graine: g, angle: Math.atan2(b.y - a.y, b.x - a.x) }); biseau(c, q, 0.014, 1); contourEncre(c, q, { ep: 0.022, graine: g }); };
const corde = (c: Ctx, q: readonly Vec[]): void => { filet(c, q, PALETTE.encre, 0.034); filet(c, q, '#c9a873', 0.018); };
const voileDe = (c: Ctx, x: number, y: number, r: number): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha('#1a1030', 0.45)); g.addColorStop(1, alpha('#1a1030', 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };

export const VIANDE: readonly Version[] = [
  { nom: 'Barre', places: 12, dit: 'Une barre le long du mur, un crochet par quartier.', dessiner: (c, n) => dessinerCrochets(c, 2.1, 0.46, n, 1.4) },
  { nom: 'Séchoir', places: 12, dit: 'Une table à claire-voie sur quatre pieds : la viande pend dessous.', dessiner: (c, n) => ici(c, MILIEU.x - 0.25, MILIEU.y - 0.15, 1.08, () => {
    const [X, Y] = [0.92, 0.72]; const barres = [-0.55, 0, 0.55]; const places = [-0.51, -0.17, 0.17, 0.51];
    const coins = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]] as const;
    const cadre = (): void => { coins.forEach(([x, y], i) => { const [u, v] = coins[(i + 1) % 4]!; filet(c, [{ x, y }, { x: u, y: v }], alpha('#1a1030', 0.3), 0.1); }); for (const x of barres) filet(c, [{ x, y: -Y }, { x, y: Y }], alpha('#1a1030', 0.3), 0.06); };
    // Son ombre, loin dessous : il est plus haut que nos têtes.
    c.save(); c.translate(0.17, 0.25); c.filter = 'blur(3px)'; cadre(); c.restore();
    // Les pieds, écartés vers le dehors ; on ne voit que leur épaisseur qui descend.
    for (const [x, y] of coins) { const [sx, sy] = [Math.sign(x), Math.sign(y)]; poutre(c, { x: x - sx * 0.03, y: y - sy * 0.03 }, { x: x + sx * 0.2, y: y + sy * 0.18 }, 0.1, 9); voileDe(c, x + sx * 0.2, y + sy * 0.18, 0.14); }
    barres.forEach((x, b) => places.forEach((y, j) => { if (b * 4 + j < n) pendu(c, x, y, b * 4 + j, 1.3); }));
    barres.forEach((x, b) => { poutre(c, { x, y: -Y }, { x, y: Y }, 0.05, b + 6); places.forEach((y) => anneauCrochet(c, x, y, Math.PI / 2)); });
    for (const s of [-1, 1]) poutre(c, { x: s * X, y: -Y - 0.05 }, { x: s * X, y: Y + 0.05 }, 0.09, 4);
    for (const s of [-1, 1]) poutre(c, { x: -X - 0.05, y: s * Y }, { x: X + 0.05, y: s * Y }, 0.09, 5);
    for (const [x, y] of coins) { polygoneEncre(c, ovale(x, y, 0.028, 0.028, 1, 0, 0, 14), '#a9a7b0', { ep: 0.012 }); }
  }) },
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
  { nom: 'De coin', places: 12, dit: 'Une perche courbe dans un coin : elle libère la cave.', dessiner: (c, n) => ici(c, 0.16, 0.16, 1, () => {
    const R = 1.75; const de = (u: number): Vec => ({ x: Math.cos(u * Math.PI / 2) * R, y: Math.sin(u * Math.PI / 2) * R }); const q = Array.from({ length: 30 }, (_, i) => de(i / 29));
    for (let i = 0; i < n; i++) { const p = de((i + 0.5) / 12); pendu(c, p.x, p.y, i, 0.95); }
    for (const u of [0.25, 0.75]) poutre(c, { x: 0, y: 0 }, de(u), 0.06, 5);
    filet(c, q, PALETTE.encre, 0.08); filet(c, q, '#8a5230', 0.054); filet(c, q, '#b07a4c', 0.016);
    for (let i = 0; i < 12; i++) { const u = (i + 0.5) / 12; const p = de(u); anneauCrochet(c, p.x, p.y, u * Math.PI / 2); }
  }) },
];
export const TONNEAUX: readonly Version[] = [
  { nom: 'Ouvert', places: 16, dit: 'Le couvercle posé à côté : on voit le niveau baisser.', dessiner: (c, n, q) => dessinerTonneau(c, MILIEU.x, MILIEU.y - 0.1, q, n, 2.3) },
  { nom: 'Robinet', places: 16, dit: 'Couché, avec une fente vitrée sur le dessus pour le niveau.', dessiner: (c, n, q) => ici(c, MILIEU.x, MILIEU.y - 0.2, 2.7, () => {
    for (const o of creerMeuble('tonneau', 0, 0, 0, { modele: 2, graine: 4 })) o.dessiner(c, env);
    const f = rectangleArrondi(0, -0.06, 0.07, 0.34, 0.03); ombreContact(c, f, 0.02, 0.4); remplir(c, f, '#2a1a16');
    const h = 0.32 * (n / 16); if (n) { const t = { vin: '#8e2540', biere: '#d2922f', viande: '#b4543c', poisson: '#8fa3ad' }[q]; remplir(c, rectangleArrondi(0, -0.06 + 0.16 - h / 2, 0.055, h, Math.min(0.02, h / 2)), t); }
    for (let i = 1; i < 4; i++) filet(c, [{ x: -0.035, y: -0.22 + i * 0.08 }, { x: -0.012, y: -0.22 + i * 0.08 }], alpha('#fff3d2', 0.8), 0.006);
    filet(c, [{ x: -0.018, y: -0.2 }, { x: -0.018, y: 0.07 }], alpha('#ffffff', 0.5), 0.008); contourEncre(c, f, { ep: 0.018, graine: 2 });
  }) },
  { nom: 'Trois petits', places: 18, dit: 'Ils se vident l’un après l’autre : six mesures chacun.', dessiner: (c, n, q) => { for (let i = 0; i < 3; i++) dessinerTonneau(c, MILIEU.x + (i - 1) * 1.05, MILIEU.y - 0.1 + (i === 1 ? 0.25 : 0), q, Math.max(0, Math.min(6, n - i * 6)), 1.5, { rx: 0.3, ry: 0.3, couvercle: false, places: 6 }); } },
  { nom: 'Foudre', places: 16, dit: 'Une très grande cuve de bois, pour un grand domaine.', dessiner: (c, n, q) => dessinerTonneau(c, MILIEU.x, MILIEU.y - 0.05, q, n, 1.75, { rx: 0.84, ry: 0.56, couvercle: false }) },
  { nom: 'Cuve de pierre', places: 16, dit: 'Scellée au sol de la cave : elle garde bien le frais.', dessiner: (c, n, q) => dessinerCuve(c, MILIEU.x, MILIEU.y - 0.1, q, n, 1.9) },
];
/** Une bourse vue d'en haut : le cuir rebondi, les plis qui montent vers le nœud. */
const sacDessus = (c: Ctx, x: number, y: number, r: number, t: string, g: number): void => ici(c, x, y, r, () => {
  const q = ovale(0, 0, 1, 0.94, g, 0.05, 0, 40); ombreContact(c, q, 0.22, 0.6); remplir(c, q, t); bomber(c, q, 0.7);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + hacher(g, i) * 0.2; filet(c, [{ x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3 }, { x: Math.cos(a + 0.06) * (0.62 + 0.24 * hacher(g, i, 2)), y: Math.sin(a + 0.06) * (0.62 + 0.2 * hacher(g, i, 2)) }], alpha('#2e1710', 0.6), 0.05); }
  contourEncre(c, q, { ep: 0.1, graine: g });
  const col = Array.from({ length: 18 }, (_, i) => ({ x: Math.cos(i * 0.349) * (i % 2 ? 0.25 : 0.38), y: Math.sin(i * 0.349) * (i % 2 ? 0.25 : 0.38) })); polygoneEncre(c, col, assombrir(t, 0.18), { ep: 0.06 });
  filet(c, ovale(0, 0, 0.23, 0.23, 1, 0, 0, 20), PALETTE.encre, 0.15, true); filet(c, ovale(0, 0, 0.23, 0.23, 1, 0, 0, 20), '#e0b04a', 0.08, true); remplir(c, ovale(0, 0, 0.13, 0.13, 1, 0, 0, 14), '#2e1710');
}, hacher(g, 9) * 6);
const pile = (c: Ctx, x: number, y: number, r: number, hauteur: number): void => { for (let i = 0; i <= hauteur; i++) { const q = ovale(x - i * 0.004, y - i * 0.005, r, r, 1, 0, 0, 20); if (!i) ombreContact(c, q, 0.05, 0.6); polygoneEncre(c, q, i === hauteur ? OR : assombrir(OR, 0.22), { ep: 0.01 }); } filet(c, ovale(x - hauteur * 0.004, y - hauteur * 0.005, r * 0.64, r * 0.64, 1, 0, 0, 18), assombrir(OR, 0.3), 0.01, true); };
export const ORS: readonly Version[] = [
  { nom: 'Tas', places: 30000, pas: 500, dit: 'Un monceau de pièces qui s’étale.', dessiner: (c, n) => tasDOr(c, n, MILIEU.x, MILIEU.y) },
  { nom: 'Piles', places: 30000, pas: 500, dit: 'Des piles bien rangées, 500 pièces chacune.', dessiner: (c, n) => { for (let i = 0; i < Math.ceil(n / 500); i++) pile(c, MILIEU.x + (i % 10 - 4.5) * 0.3, MILIEU.y - 0.75 + Math.floor(i / 10) * 0.33, 0.115, i < Math.ceil(n / 500) - 1 ? 7 : 3 + (i % 4)); } },
  { nom: 'Sacs', places: 30000, pas: 1500, dit: 'Des bourses de cuir, 1 500 pièces chacune.', dessiner: (c, n) => { const m = Math.ceil(n / 1500); for (let i = 0; i < m; i++) { const r = Math.floor(i / 5); sacDessus(c, MILIEU.x + (i % 5 - 2) * 0.5 + (r % 2 ? 0.2 : -0.06), MILIEU.y - 0.72 + r * 0.44, 0.2, ['#8b5a35', '#7a3f34', '#94683a'][i % 3]!, 4 + i); } } },
  { nom: 'Lingots', places: 30000, pas: 1000, dit: 'Des lingots croisés, 1 000 pièces chacun.', dessiner: (c, n) => { for (let i = 0; i < Math.ceil(n / 1000); i++) { const couche = Math.floor(i / 10); const [u, v] = [i % 5, Math.floor((i % 10) / 5)]; const debout = couche % 2 === 1; const q = rectangleArrondi(MILIEU.x + (debout ? (u - 2) * 0.34 : (v - 0.5) * 0.9) - couche * 0.04, MILIEU.y + (debout ? (v - 0.5) * 0.84 : (u - 2) * 0.34) - couche * 0.07, 0.82, 0.3, 0.04, debout ? Math.PI / 2 : 0); ombreContact(c, q, 0.07, 0.6); metal(c, q, '#eab93e', 5 + i, { ep: 0.026, relief: 0.05 }); } } },
  { nom: 'Sur un tapis', places: 30000, pas: 500, dit: 'Un tapis pourpre, l’or au milieu, et les bijoux autour.', dessiner: (c, n) => {
    const q = rectangleArrondi(MILIEU.x, MILIEU.y, 3.3, 2.3, 0.05); ombreContact(c, q, 0.05, 0.4); tissu(c, q, { teinte: '#7c2335', graine: 4, plis: 0.15 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 });
    for (const e of [0.12, 0.2]) filet(c, rectangleArrondi(MILIEU.x, MILIEU.y, 3.3 - e * 2, 2.3 - e * 2, 0.04), '#e0b04a', e === 0.12 ? 0.03 : 0.012, true);
    tasDOr(c, n * 0.62, MILIEU.x, MILIEU.y);
    const bijoux: readonly [number, number, number, (c: Ctx, x: number, y: number) => void][] = [[2000, -0.42, -0.24, anneau(PIERRES.rubis)], [5000, 0.44, -0.2, collier], [8000, -0.46, 0.17, calice], [11000, 0.42, 0.22, pierre(PIERRES.diamant)], [14000, 0.12, -0.3, pierre(PIERRES.emeraude)], [17000, -0.15, 0.31, anneau(PIERRES.lapis)], [20000, 0.15, 0.3, pierre(PIERRES.lapis)], [23000, -0.16, -0.31, pierre(PIERRES.rubis)], [26000, 0, -0.03, couronne]];
    for (const [des, x, y, f] of bijoux) if (n >= des) ici(c, MILIEU.x + x * 3, MILIEU.y + y * 3, 2.5, () => f(c, 0, 0));
  } },
];
const duJeu = (c: Ctx, type: string, x: number, y: number, k: number, part: number, modele = 0): void => ici(c, x, y, k, () => { for (const o of creerMeuble(type, 0, 0, 0, { modele, graine: 5 + modele, plein: part })) o.dessiner(c, env); });
const caisson = (c: Ctx, l: number, h: number): void => { const q = rectangleArrondi(0, 0, l, h, 0.03); ombreContact(c, q, 0.13, 0.55); planches(c, q, { teinte: '#7a4327', largeur: 0.2, longueur: 3, graine: 4 }); biseau(c, q, 0.03, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 }); const d = rectangle(0, 0, l - 0.14, h - 0.14); remplir(c, d, '#27160f'); ombreInterne(c, d, 0.08, 0.7); contourEncre(c, d, { ep: 0.016, graine: 2 }); };
const HABITS = ['#7a2f3a', '#3f6a8a', '#d9c9a0', '#5d7a45', '#8a5a7a', '#c08a3e'];
export const RANGEMENTS: readonly Version[] = [
  { nom: 'Grain', places: 24, dit: 'Les sacs et la maie du jeu, qui baissent ensemble.', dessiner: (c, n) => { duJeu(c, 'coffre_grain', MILIEU.x, 0.72, 1.5, n / 24, 1); for (let i = 0; i < 3; i++) duJeu(c, 'sacs_grain', MILIEU.x + (i - 1) * 1.15, 2.1, 1.35, n / 24, i); } },
  { nom: 'Nourriture', places: 20, dit: 'Les caisses, la jarre et la huche à pain du jeu.', dessiner: (c, n) => { duJeu(c, 'caisse', 1.05, 1.05, 1.6, n / 20, 1); duJeu(c, 'caisse', 2.75, 1.05, 1.6, n / 20, 2); duJeu(c, 'jarre', 1.3, 2.4, 1.6, n / 20, 2); duJeu(c, 'huche_pain', 2.8, 2.45, 1.2, n / 20, 0); } },
  { nom: 'Fromages', places: 12, dit: 'Un casier à claies : une meule par place.', dessiner: (c, n) => ici(c, MILIEU.x, MILIEU.y - 0.2, 1.35, () => {
    caisson(c, 2.1, 1.3);
    for (let i = 0; i < 9; i++) { const y = -0.52 + i * 0.13; filet(c, [{ x: -0.96, y }, { x: 0.96, y }], '#6b4326', 0.05); }
    for (let i = 0; i < n; i++) { const [x, y] = [(i % 4 - 1.5) * 0.47, (Math.floor(i / 4) - 1) * 0.39]; const q = ovale(x, y, 0.172, 0.172, i, 0.02, 0, 30); const t = ['#e8c468', '#f0dfae', '#d9a24a'][i % 3]!; ombreContact(c, q, 0.06, 0.6); remplir(c, q, assombrir(t, 0.18)); const d = ovale(x - 0.008, y - 0.014, 0.15, 0.15, i, 0.02, 0, 28); remplir(c, d, t); bomber(c, d, 0.35); for (let j = 0; j < 5; j++) { const a = hacher(i, j) * 6.283; remplir(c, ovale(x + Math.cos(a) * 0.09, y + Math.sin(a) * 0.09, 0.013, 0.011, 1, 0, 0, 8), alpha('#8a5a20', 0.5)); } contourEncre(c, q, { ep: 0.022, graine: i }); }
  }) },
  { nom: 'Vêtements', places: 24, dit: 'Un coffre ouvert : les habits pliés s’empilent.', dessiner: (c, n) => ici(c, MILIEU.x, MILIEU.y - 0.2, 1.5, () => {
    const q = rectangleArrondi(0, -0.56, 1.72, 0.3, 0.04); ombreContact(c, q, 0.08, 0.5); planches(c, q, { teinte: assombrir('#7a4327', 0.25), largeur: 0.15, longueur: 3, graine: 7 }); contourEncre(c, q, { ep: 0.026, graine: 6 });
    caisson(c, 1.8, 0.92);
    for (let i = 0; i < n; i++) { const [p, e] = [i % 6, Math.floor(i / 6)]; const [x, y] = [(p % 3 - 1) * 0.54 + 0.03 - e * 0.02, (Math.floor(p / 3) - 0.5) * 0.37 + 0.055 - e * 0.036]; const f = rectangleArrondi(x, y, 0.44, 0.235, 0.05); ombreContact(c, f, 0.04, 0.55); tissu(c, f, { teinte: HABITS[(p + e * 2) % 6]!, graine: i, plis: 0.15 }); filet(c, [{ x: x - 0.2, y: y + 0.05 }, { x: x + 0.2, y: y + 0.045 }], alpha(PALETTE.encre, 0.35), 0.012); filet(c, [{ x: x - 0.2, y: y - 0.1 }, { x: x + 0.1, y: y - 0.105 }], alpha('#ffffff', 0.25), 0.012); contourEncre(c, f, { ep: 0.02, graine: i }); }
  }) },
  { nom: 'Outils', places: 12, dit: 'Les deux râteliers du jeu, qui se dégarnissent.', dessiner: (c, n) => { duJeu(c, 'ratelier_outils', MILIEU.x, 0.55, 1.9, n / 12, 0); duJeu(c, 'ratelier_outils', MILIEU.x, 1.85, 1.9, n / 12, 1); } },
];
