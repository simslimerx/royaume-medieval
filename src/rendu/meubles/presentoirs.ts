import { METAUX } from '../../donnees/finitions';
import { estBijou } from '../../donnees/recettes';
import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, polygoneEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi, ruban } from '../formes';
import { type QualiteOutil, type TypeOutil, creerOutil } from '../outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { tissu } from '../textures';
import { bomber, ombreContact, ombreInterne } from '../volume';
import { joyau } from './coffres-pleins';
import { provision } from './objets';
import { metal } from './ornements';
import { type Ctx, type Plan, boule, ferrure, filet, latte, objetMeuble, plateau, rivet } from './outils';
import { fromage, poisson, rouleau, sac } from './reserves';
import { ETOFFES, type Stock, poser, uneParUne, vivre } from './reserves-pleines';
import { bouteille, lingePlie, pot } from './vaisselle';

/** Les quatre présentoirs, vus d'en haut : ce qu'ils montrent est ce qu'ils gardent, une chose par place. Les armes et les armures de la maquette attendent les commerçants. */
const FER = METAUX.fer; const ACIER = '#b9c1cc'; const HAUT = -Math.PI / 2;
const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));

// ───────────── Les outils ─────────────

export interface OutilVu { type: TypeOutil; qualite: QualiteOutil }
/** Un outil ordinaire, dont on ne sait que le nombre (`outils`) : tour à tour l'un des cinq. */
const TOUR: readonly TypeOutil[] = ['hache', 'pelle', 'pioche', 'marteau', 'faux', 'marteau'];
const PETITS: ReadonlySet<string> = new Set(['marteau', 'collet', 'harnais', 'seau', 'ligne_peche']);
/** Trop gros pour un présentoir : ils restent à terre, comme au râtelier. */
const TROP_GROS: ReadonlySet<string> = new Set(['araire', 'selle']);
/** `stock` : « hache/fer » pour les outils que l'on connaît, `outils` pour les autres. */
export function outilsVus(stock: Stock, places: number): OutilVu[] {
  let tour = 0;
  return uneParUne(Object.fromEntries(Object.entries(stock).filter(([k]) => k === 'outils' || (k.includes('/') && !TROP_GROS.has(k.split('/')[0]!)))), places).map((k): OutilVu => {
    const [type, qualite] = k.split('/') as [TypeOutil, QualiteOutil | undefined];
    return qualite ? { type, qualite } : { type: TOUR[tour++ % TOUR.length]!, qualite: 'fer' };
  });
}
/** Sur le comptoir : les grands au fond, les petits devant ; quand un côté est plein, l'autre prend la suite. */
export function auComptoir(liste: readonly OutilVu[]): (OutilVu | null)[] {
  const r: (OutilVu | null)[] = Array.from({ length: 12 }, () => null);
  for (const o of liste) { const d = PETITS.has(o.type) ? 6 : 0; const i = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => (k + d) % 12).find((k) => !r[k]); if (i !== undefined) r[i] = o; }
  return r;
}
const GRAND: Readonly<Partial<Record<TypeOutil, number>>> = { hache: 0.72, pelle: 0.56, pioche: 0.64, faux: 0.47, marteau: 0.9, ligne_peche: 0.4 };
const PETIT: Readonly<Partial<Record<TypeOutil, number>>> = { marteau: 0.66, collet: 0.46, hache: 0.3, pelle: 0.25, pioche: 0.28, faux: 0.2, ligne_peche: 0.2 };
const outil = (c: Ctx, env: Env, o: OutilVu, g: number): void => { for (const x of creerOutil(o.type, o.qualite, { couche: 'meuble', graine: g, usure: 0.1 })) x.dessiner(c, env); };
/** Le comptoir à outils : un panneau en pente, et un bac pour les petits. */
function comptoir(c: Ctx, env: Env, liste: readonly (OutilVu | null)[]): void {
  const q = rectangle(0, 0, 2.1, 1.04); ombreContact(c, q, 0.15, 0.6); plateau(c, 0, -0.14, 2.1, 0.76, 5, '#8a5630', { graine: 5, usure: 0.3 }); const g0 = c.createLinearGradient(0, -0.52, 0, 0.24); g0.addColorStop(0, alpha('#ffe9b8', 0.2)); g0.addColorStop(1, alpha('#1a0f14', 0.3)); remplir(c, rectangle(0, -0.14, 2.1, 0.76), g0);
  const bac = rectangle(0, 0.36, 2.1, 0.3); plateau(c, 0, 0.36, 2.1, 0.3, 2, '#6f4426', { graine: 8 }); ombreInterne(c, bac, 0.06, 0.55);
  liste.slice(0, 6).forEach((o, i) => { if (o) poser(c, (i - 2.5) * 0.335 - (o.type === 'faux' ? 0.09 * Math.sign(i - 2.5) : 0), -0.16, HAUT, GRAND[o.type] ?? 0.5, () => outil(c, env, o, i)); });
  latte(c, 0, -0.5, 2.1, 0.08, '#c89552', { graine: 3, ep: 0.018, relief: 1 }); latte(c, 0, 0.22, 2.1, 0.05, '#c89552', { graine: 4, ep: 0.015, relief: 1 });
  liste.slice(6).forEach((o, i) => { if (o) poser(c, (i - 2.5) * 0.335, 0.36, (i % 2 ? 0 : Math.PI) + 0.06 * (i % 3), PETIT[o.type] ?? 0.25, () => outil(c, env, o, i + 6)); });
  latte(c, 0, 0.5, 2.1, 0.07, '#c89552', { graine: 6, ep: 0.018, relief: 1 }); for (const s of [-1, 1]) { latte(c, s * 1.02, 0, 1.04, 0.08, '#b07a44', { angle: Math.PI / 2, graine: 7 + s, ep: 0.018, relief: 1 }); for (const y of [-0.47, 0.22, 0.47]) ferrure(c, s * 1.02, y, 0.09, 0.08, { couleur: FER, graine: 4 }); } contourEncre(c, q, { ep: 0.024, graine: 3 });
}
/** Une longueur qui descend vers le sol : vue du dessus elle est très courte, claire en haut, sombre en bas. */
const descend = (c: Ctx, x: number, y0: number, y1: number, l0: number, l1: number, t: string, g: number, pointe = false): void => {
  const q = pointe ? v([x - l0 / 2, y0], [x + l0 / 2, y0], [x + l1 / 2, y1 - 0.03 * Math.sign(y1 - y0)], [x, y1], [x - l1 / 2, y1 - 0.03 * Math.sign(y1 - y0)]) : v([x - l0 / 2, y0], [x + l0 / 2, y0], [x + l1 / 2, y1], [x - l1 / 2, y1]);
  ombreContact(c, q, 0.03, 0.5); const d = c.createLinearGradient(0, y0, 0, y1); d.addColorStop(0, eclaircir(t, 0.12)); d.addColorStop(0.35, t); d.addColorStop(1, assombrir(t, 0.62)); remplir(c, q, d); contourEncre(c, q, { ep: 0.011, graine: g });
};
const METAL: Readonly<Record<string, string>> = { fer: '#8b94a2', acier: ACIER, bronze: '#d09a48', mithril: '#9fc4d8', runite: '#5f9f97' };
/** Le dessus d'un outil dressé : sa tête, vue par la tranche. `s` : de quel côté de la poutre. */
function dessus(c: Ctx, { type, qualite }: OutilVu, x: number, s: number, g: number): void {
  const y = s * 0.088; const fer = METAL[qualite] ?? METAL['fer']!;
  const plat = (q: Vec[]): void => { ombreContact(c, q, 0.035, 0.6); metal(c, q, fer, g, { ep: 0.011, relief: 0.006 }); };
  const manche = (): void => polygoneEncre(c, ovale(x, y, 0.02, 0.016, 1, 0, 0, 14), '#c99a5c', { ep: 0.008 });
  if (type === 'hache') { plat(v([x - 0.04, y - 0.022], [x + 0.03, y - 0.022], [x + 0.115, y - 0.004], [x + 0.115, y + 0.004], [x + 0.03, y + 0.022], [x - 0.04, y + 0.022])); filet(c, v([x + 0.1, y - 0.004], [x + 0.116, y]), '#ffffff', 0.007); manche(); }
  else if (type === 'pioche') { plat(v([x - 0.14, y + s * 0.016], [x - 0.04, y - 0.022], [x + 0.04, y - 0.022], [x + 0.14, y + s * 0.016], [x + 0.04, y + 0.022], [x - 0.04, y + 0.022])); manche(); }
  else if (type === 'marteau') { plat(rectangleArrondi(x, y, 0.15, 0.058, 0.008)); for (const e of [-1, 1]) polygoneEncre(c, rectangleArrondi(x + e * 0.065, y, 0.03, 0.07, 0.006), fer, { ep: 0.009 }); manche(); }
  else if (type === 'faux') { plat(ruban(courbe(v([x - 0.02, y], [x + 0.06, y + s * 0.012], [x + 0.13, y + s * 0.05]), 6), 0.02)); manche(); }
  else { plat(ruban(courbe(v([x - 0.075, y + s * 0.022], [x, y - s * 0.008], [x + 0.075, y + s * 0.022]), 6), 0.024)); boule(c, x, y + s * 0.012, 0.018, '#c99a5c', g); }
}
/** Le râtelier double, en chevalet, vu du dessus : la poutre cache presque tout, les manches descendent de chaque côté. */
function ratelier(c: Ctx, liste: readonly (OutilVu | null)[]): void {
  const n = liste.length;
  const de = (j: number): number => ((j % 4) - 1.5) * 0.225 + (j < 4 ? -0.5 : 0.5);
  // L'ombre portée du chevalet et des armes, loin sur le sol : il est haut d'un mètre.
  for (const e of [0, 0.03, 0.06]) { c.fillStyle = alpha('#1a1030', 0.11); tracer(c, v([-1.04 + e, 0.05], [1.04 + e, 0.05], [1.1 - e, 0.36 - e * 0.6], [-0.94 + e, 0.36 - e * 0.6])); c.fill(); }
  for (const s of [-1, 1]) { latte(c, 0, s * 0.27, 2.02, 0.05, '#6f4a2a', { graine: 4 + s, ep: 0.014 }); filet(c, v([-1, s * 0.27], [1, s * 0.27]), alpha('#1a0f14', 0.35), 0.05); }
  for (const x of [-1, 0, 1]) for (const s of [-1, 1]) descend(c, x, s * 0.05, s * 0.33, 0.115, 0.095, '#c89552', 3);
  for (let i = 0; i < n; i++) {
    const o = liste[i]!; if (!o) continue;
    const s = i % 2 ? -1 : 1; const x = de(Math.floor(i / 2)); descend(c, x, s * 0.09, s * (o.type === 'marteau' ? 0.19 : 0.29), 0.032, 0.024, ['#a5703f', '#8a5a34', '#b07a44'][i % 3]!, 5 + i);
  }
  const p = rectangle(0, 0, 2.16, 0.12); ombreContact(c, p, 0.11, 0.65); latte(c, 0, 0, 2.16, 0.125, '#d0a058', { graine: 5, ep: 0.022, relief: 1, usure: 0.3 });
  // Les encoches de la poutre, vides ou prises.
  for (let j = 0; j < 8; j++) for (const s of [-1, 1]) { const q = ovale(de(j), s * 0.055, 0.03, 0.017, 1, 0, 0, 16); remplir(c, q, '#3a2012'); filet(c, q, PALETTE.encre, 0.008, true); }
  for (let i = 0; i < n; i++) { const o = liste[i]; if (o) dessus(c, o, de(Math.floor(i / 2)), i % 2 ? -1 : 1, 7 + i); }
  for (const x of [-1, 0, 1]) { const q = rectangleArrondi(x, 0, 0.14, 0.17, 0.015); ombreContact(c, q, 0.05, 0.6); polygoneEncre(c, q, '#e0b670', { ep: 0.016, graine: 4 }); filet(c, rectangleArrondi(x, 0, 0.1, 0.13, 0.01), alpha('#8a5630', 0.5), 0.007, true); rivet(c, x, 0, 0.022, '#5f8f9a'); }
}

// ───────────── La table ─────────────

function plateauDeTable(c: Ctx): void {
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const q = rectangle(s * 0.82, e * 0.47, 0.12, 0.1); ombreContact(c, q, 0.07, 0.55); latte(c, s * 0.82, e * 0.47, 0.13, 0.1, '#8a5630', { graine: 3, ep: 0.015 }); }
  const q = rectangle(0, 0, 2, 0.94); ombreContact(c, q, 0.15, 0.6); plateau(c, 0, 0, 2, 0.94, 5, '#b9834a', { graine: 9, usure: 0.35 });
  for (const s of [-1, 1]) { latte(c, s * 0.955, 0, 0.94, 0.09, '#d0a058', { angle: Math.PI / 2, graine: 5 + s, ep: 0.017, relief: 1 }); for (const y of [-0.34, 0, 0.34]) rivet(c, s * 0.955, y, 0.014, '#5f8f9a'); } contourEncre(c, q, { ep: 0.024, graine: 4 });
}
const VINS: Readonly<Record<string, string>> = { vin: '#6d2434', biere: '#b87a2c', vin_bouteille: '#3e6a47' };
/** Une chose posée à plat, à sa vraie taille ou presque. */
function posee(c: Ctx, quoi: string, i: number): void {
  if (estBijou(quoi)) { const q = rectangleArrondi(0, 0, 0.27, 0.24, 0.05); ombreContact(c, q, 0.03, 0.55); tissu(c, q, { teinte: ['#5b2352', '#27406e', '#7a2434'][i % 3]!, graine: i, plis: 0.15 }); bomber(c, q, 0.5); contourEncre(c, q, { ep: 0.012, graine: i }); return joyau(c, quoi, 0, 0, 1.3, i); }
  if (quoi === 'tissu') { for (const k of [0, 1]) rouleau(c, (k - 0.5) * 0.12, 0, 0.34, 0.105, ['#7a2f3a', '#3f6a8a', '#5d7a45', '#b08a3a'][(i + k) % 4]!, '#d9a93f', true, 3 + i + k); return; }
  if (quoi === 'fromage') return fromage(c, 0, 0, 0.13, ['#e8c468', '#f2e4b8', '#d9a24a'][i % 3]!, i, i % 2 === 0);
  if (quoi === 'viande') return provision(c, 0, 0, 0.34, 'jambon', i);
  if (quoi === 'poisson' || quoi === 'poisson_fume') { for (const e of [-0.05, 0.05]) poisson(c, 0, e, 0.3, e > 0 ? 0.1 : 3.24, quoi === 'poisson' ? '#8fa3b0' : '#a5713c', i); return; }
  if (quoi === 'vin' || quoi === 'biere' || quoi === 'vin_bouteille') { for (const [x, y] of [[-0.07, 0.04], [0.07, 0.05], [0, -0.07]] as const) bouteille(c, x, y, 0.055, VINS[quoi]!, i); return; }
  if (quoi === 'miel' || quoi === 'lait') return pot(c, 0, 0, 0.095, '#b8643f', i, quoi === 'miel' ? '#e0a530' : '#f4efe2');
  if (quoi === 'farine' || quoi === 'ble' || quoi === 'riz') return sac(c, 0, 0, 0.13, '#d8c08c', i, quoi === 'farine' ? '#f2ead8' : '#dcb45c');
  for (const [x, y, k] of [[-0.075, 0.04, 1], [0.075, 0.05, 0.95], [0, -0.065, 1.05]] as const) poser(c, x, y, hacher(i, k * 9) * 2, k, () => vivre(c, quoi, i * 3));
}
/** Cinq par rang, sur deux rangs, du fond vers le bord. */
export const placesTable = (stock: Stock): { x: number; y: number; quoi: string }[] => uneParUne(stock, 10).map((quoi, i) => ({ x: ((i % 5) - 2) * 0.355, y: i < 5 ? -0.22 : 0.22, quoi }));

// ───────────── L'armurier ─────────────

type Porte = 'corps' | 'manteau' | 'tete' | 'cou';
/** Porté par un mannequin, ou plié (0, 1, 2) sur le tapis devant lui. */
export interface PlaceHabit { quoi: string; mannequin: number; place: Porte | 0 | 1 | 2 }
const surQuoi = (r: string): Porte => (r === 'manteaux' ? 'manteau' : r === 'capuchons' || r === 'chapeaux' || r === 'chaperons' ? 'tete' : estBijou(r) ? 'cou' : 'corps');
/** Un mannequin libre le porte ; s'il n'y en a plus, il est plié devant eux. Douze au plus, chacun à sa place. */
export function placesArmurier(stock: Stock): PlaceHabit[] {
  const r: PlaceHabit[] = [];
  const pris = (m: number, p: PlaceHabit['place']): boolean => r.some((q) => q.mannequin === m && q.place === p);
  for (const quoi of uneParUne(stock, 12)) {
    const porte = surQuoi(quoi); const m = [0, 1, 2].find((k) => !pris(k, porte));
    if (m !== undefined) { r.push({ quoi, mannequin: m, place: porte }); continue; }
    const libre = ([0, 1, 2] as const).flatMap((p) => [0, 1, 2].map((k) => [k, p] as const)).find(([k, p]) => !pris(k, p));
    if (libre) r.push({ quoi, mannequin: libre[0], place: libre[1] });
  }
  return r;
}
const TEINTES: Readonly<Record<string, string>> = { capuchons: '#6b5a3c', chapeaux: '#3d4a3a', chaperons: '#8e2436', manteaux: '#7a5a3c' };
const teinteDe = (r: string): string => TEINTES[r] ?? ETOFFES[r] ?? '#8a6a48';
function plie(c: Ctx, quoi: string, x: number, y: number, i: number): void {
  if (estBijou(quoi)) { const q = rectangleArrondi(x, y, 0.16, 0.14, 0.035); ombreContact(c, q, 0.02, 0.5); tissu(c, q, { teinte: '#4a2350', graine: i, plis: 0.1 }); contourEncre(c, q, { ep: 0.01, graine: i }); joyau(c, quoi, x, y, 0.8, i); return; }
  lingePlie(c, x, y, 0.165, 0.14, teinteDe(quoi), i, (hacher(i, 3) - 0.5) * 0.12);
}
/** Vu du dessus : les épaules et l'ourlet de l'habit, le manteau autour, la tête de bois ou sa coiffe. */
function mannequin(c: Ctx, corps: string | undefined, manteau: string | undefined, tete: string | undefined, cou: string | undefined, m: number): void {
  const etoffe = (q: Vec[], t: string, g: number): void => { ombreContact(c, q, 0.06, 0.55); tissu(c, q, { teinte: t, graine: g, plis: 0.5 }); bomber(c, q, 0.45); contourEncre(c, q, { ep: 0.014, graine: g }); };
  if (corps) {
    const t = teinteDe(corps); const or = corps === 'habits_cour' || corps === 'habits_noblesse' ? '#e0b64a' : corps === 'beaux_habits' ? '#c9ccd6' : assombrir(t, 0.35);
    const bas = ovale(0, 0.02, 0.235, 0.19, 2 + m, 0.03, 0, 40); etoffe(bas, t, 3 + m); filet(c, ovale(0, 0.02, 0.215, 0.17, 2 + m, 0.03, 0, 40), or, 0.012, true);
    for (const s of [-1, 1]) { const manche = ruban(courbe(v([s * 0.13, -0.02], [s * 0.225, 0.02], [s * 0.225, 0.14]), 6), 0.085); etoffe(manche, eclaircir(t, 0.05), 5 + s); }
    const epaules = ovale(0, -0.005, 0.17, 0.105, 1, 0, 0, 34); etoffe(epaules, eclaircir(t, 0.08), 7 + m); filet(c, v([0, 0.05], [0, 0.1]), or, 0.014);
  }
  if (manteau) {
    const t = teinteDe(manteau); const q = courbe([...v([-0.2, 0.1], [-0.25, -0.02], [-0.18, -0.14], [0, -0.185], [0.18, -0.14], [0.25, -0.02], [0.2, 0.1], [0.1, 0.03], [0, -0.01], [-0.1, 0.03], [-0.2, 0.1])], 5); etoffe(q, t, 11 + m);
    // La fourrure du col.
    for (let i = 0; i < 15; i++) { const a = Math.PI * (0.95 + (i / 14) * 1.1); polygoneEncre(c, ovale(Math.cos(a) * 0.115, 0.01 + Math.sin(a) * 0.1, 0.026, 0.022, i, 0.1, a, 12), i % 2 ? '#e6d9c2' : '#d6c6a8', { ep: 0.006 }); }
  }
  if (!tete) boule(c, 0, 0, 0.055, '#c08a52', 3);
  else if (tete === 'chapeaux') { const t = teinteDe(tete); etoffe(ovale(0, 0, 0.135, 0.125, 3, 0.02, 0, 34), t, 4); const fond = ovale(0, -0.004, 0.07, 0.065, 2, 0.02, 0, 26); etoffe(fond, eclaircir(t, 0.1), 5); filet(c, ovale(0, -0.003, 0.076, 0.07, 2, 0.02, 0, 28), '#c9973f', 0.012, true); }
  else { const t = teinteDe(tete); const long = tete === 'chaperons' ? 0.17 : 0.09; etoffe(courbe(v([-0.075, 0.03], [-0.07, -0.05], [-0.02, -0.08], [0.02, -0.06 - long], [0.05, -0.07], [0.078, -0.01], [0.06, 0.06], [0, 0.082], [-0.075, 0.03]), 5), t, 6); remplir(c, ovale(0, 0.035, 0.042, 0.03, 1, 0, 0, 18), assombrir(t, 0.55)); }
  if (cou) joyau(c, cou, 0, tete || manteau ? 0.115 : 0.095, 0.95, m);
}
/** Trois mannequins sur leur estrade. */
function estrade(c: Ctx, liste: readonly PlaceHabit[]): void {
  const q = rectangle(0, 0.06, 2.1, 0.86); ombreContact(c, q, 0.14, 0.6); plateau(c, 0, 0.06, 2.1, 0.86, 5, '#b07a44', { graine: 4, usure: 0.3 });
  for (const s of [-1, 1]) { latte(c, s * 1.03, 0.06, 0.9, 0.08, '#8a5630', { angle: Math.PI / 2, graine: 6 + s, ep: 0.016, relief: 1 }); ferrure(c, s * 1.03, 0.43, 0.12, 0.09, { couleur: FER, graine: 2 }); ferrure(c, s * 1.03, -0.31, 0.12, 0.09, { couleur: FER, graine: 3 }); } contourEncre(c, q, { ep: 0.022, graine: 4 });
  for (let m = 0; m < 3; m++) poser(c, (m - 1) * 0.66, 0, 0, 1, () => {
    const a = (p: PlaceHabit['place']): PlaceHabit | undefined => liste.find((q) => q.mannequin === m && q.place === p);
    const tapis = rectangleArrondi(0, 0.06, 0.58, 0.74, 0.02); remplir(c, tapis, alpha(['#4c6b3a', '#7a2f3a', '#27549a'][m]!, 0.55)); filet(c, rectangleArrondi(0, 0.06, 0.54, 0.7, 0.02), '#d9b25a', 0.01, true);
    liste.forEach((q, i) => { if (q.mannequin === m && typeof q.place === 'number') plie(c, q.quoi, (q.place - 1) * 0.185, 0.335, i); });
    for (const b of [0, Math.PI / 2]) latte(c, 0, -0.09, 0.3, 0.05, '#7a4a2a', { angle: b + 0.785, graine: 3, ep: 0.012 });
    latte(c, 0, -0.09, 0.44, 0.06, '#9a6638', { graine: 7, ep: 0.014, arrondi: 0.025, relief: 1 });
    poser(c, 0, -0.09, 0, 1, () => { mannequin(c, a('corps')?.quoi, a('manteau')?.quoi, a('tete')?.quoi, a('cou')?.quoi, m); });
  });
}

/** Ce que montre une image du catalogue, sans vraie réserve derrière. */
const EXEMPLES = {
  outils: { 'hache/fer': 2, 'pelle/fer': 2, 'pioche/acier': 1, 'faux/fer': 1, 'marteau/fer': 3, 'marteau/acier': 3 },
  ratelier: { 'hache/acier': 4, 'pelle/fer': 4, 'pioche/fer': 3, 'faux/fer': 2, 'marteau/bronze': 3 },
  table: { fromage: 2, tissu: 2, fruits: 1, pain: 1, miel: 1, viande: 1, bijoux_collier_lapis: 1, bijoux_couronne: 1 },
  armurier: { habits_cour: 1, habits_metier: 1, beaux_habits: 1, manteaux: 2, chapeaux: 1, chaperons: 1, capuchons: 1, bijoux_collier_argent: 2, bijoux: 1, bijoux_collier_lapis: 1 },
} as const satisfies Readonly<Record<string, Stock>>;
/** Le vrai contenu ; sinon l'exemple, plus ou moins garni (`plein`), une chose après l'autre. */
const montres = (p: Plan, exemple: Stock): Stock => {
  if (p.stock || p.plein === undefined) return p.stock ?? exemple;
  const tout = uneParUne(exemple, 99); const r: Record<string, number> = {};
  for (const k of tout.slice(0, Math.ceil(tout.length * p.plein - 1e-6))) r[k] = (r[k] ?? 0) + 1;
  return r;
};
const enPlace = (p: Plan, k: number, dy: number, dessiner: (c: Ctx, env: Env) => void): ObjetScene[] => [objetMeuble(p, rectangle(0, 0, p.l, p.h), (c, env) => poser(c, 0, dy, 0, k, () => dessiner(c, env)))];
export const presentoirOutils = (p: Plan): ObjetScene[] => enPlace(p, 1, 0, (c, env) => comptoir(c, env, auComptoir(outilsVus(montres(p, EXEMPLES.outils), 12))));
export const presentoirRatelier = (p: Plan): ObjetScene[] => enPlace(p, 1, 0, (c) => ratelier(c, outilsVus(montres(p, EXEMPLES.ratelier), 16)));
export const presentoirTable = (p: Plan): ObjetScene[] => enPlace(p, 1, 0, (c) => { plateauDeTable(c); placesTable(montres(p, EXEMPLES.table)).forEach((q, i) => poser(c, q.x, q.y, (hacher(i, 31) - 0.5) * 0.16, 1, () => posee(c, q.quoi, i))); });
export const presentoirArmurier = (p: Plan): ObjetScene[] => enPlace(p, 1, -0.06, (c) => estrade(c, placesArmurier(montres(p, EXEMPLES.armurier))));
