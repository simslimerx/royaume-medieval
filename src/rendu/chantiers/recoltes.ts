import type { IdRessource } from '../../donnees/ressources';
import { chargeDeLingots } from '../ressources/lingot';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle } from '../formes';
import { fruit } from '../meubles/vaisselle';
import { carotte, chou, navet } from '../meubles/vannerie';
import { filet, latte, moellon } from '../meubles/outils';
import { caisse, jarre, tasDeFoin } from '../mobilier/marchandises';
import { sac } from '../mobilier/outils';
import { neigeDe, tacheDeSol, touffes } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { CAPACITE_PORTAGE } from '../../simulation/donnees/besoins';
import { POIDS } from '../../simulation/donnees/ressources';
import { CHARGES_PAR_TAS } from '../../simulation/donnees/travaux';
import { fagot } from './abattage';
import { type CultureDessinee, gerbe } from './champs';
import { type TypeTas, botte, estTas, pile, tasMeuble } from './materiaux';
import { buchettes, cailloux, estBrut, houille } from './minerais';
import { gibierPose, piecesDeViande, poissonPose } from './prises';
import { BOIS_COUPE, BOIS_NEUF, type Ctx, bille, borner, objet, part, perche, v } from './outils';

/** Ce que la récolte laisse par terre : la terre remuée là où l'on a arraché, et les petits tas qui attendent d'être rangés. */

// ───────────── Terre nue ─────────────

export interface OptionsTerreNue {
  /** Rayon de la marque (m) : celui de `MarqueSol`. 0,5 par défaut. */
  rayon?: number;
  /** `reste` de `marquesAuSol` : 1 = terre fraîche (défaut), 0 = l'herbe a tout repris. */
  reste?: number;
  /** Bouts de racines cassées. Par défaut : seulement sur une petite marque, celle d'une souche. */
  racines?: boolean;
}

/** Terre remuée, centrée sur (0, 0), qui verdit des bords vers le milieu. Rien quand `reste` vaut 0. Au ras du sol, sans ombre. */
export function creerTerreNue(graine: number, o: OptionsTerreNue = {}): ObjetScene[] {
  const reste = borner(o.reste ?? 1);
  if (reste <= 0.004) return [];
  const R = Math.max(0.3, o.rayon ?? 0.5) * 1.25;
  const racines = o.racines ?? R < 1.6;
  const frais = part(0.45, 1, reste);
  // La terre visible se resserre ; elle pâlit dans le dernier quart.
  const r = R * (0.45 + 0.55 * Math.sqrt(reste));
  const force = part(0, 0.3, reste);
  const nb = Math.round(Math.min(90, 16 + 26 * R * R));
  const mottes = Array.from({ length: nb }, (_, i) => {
    const a = i * 2.4 + hacher(graine, i, 1);
    const d = Math.sqrt((i + 0.5) / nb) * 1.04;
    return { x: Math.cos(a) * d * R, y: Math.sin(a) * d * R * 0.94, d, r: (0.035 + 0.06 * hacher(graine, i, 2)) * Math.min(1.3, 0.8 + R * 0.3), i };
  });
  const herbes = Array.from({ length: Math.round(Math.min(80, 14 + 22 * R * R)) }, (_, i) => {
    const a = i * 2.4 + 1 + hacher(graine, i, 11);
    const d = Math.sqrt(hacher(graine, i, 12)) * 1.05;
    return { x: Math.cos(a) * d * R, y: Math.sin(a) * d * R * 0.94, d };
  });
  return [objet('sol', (ctx, env) => {
    // La neige couvre presque tout, mais on devine encore la marque.
    const neige = neigeDe(env.climat);
    const nu = 1 - 0.72 * neige;
    tacheDeSol(ctx, ovale(0, 0, r * 1.22, r * 1.14, graine, 0.1), '#8a6a42', graine, 0.75 * force * nu);
    tacheDeSol(ctx, ovale(0, 0, r * 0.98, r * 0.92, graine + 1, 0.12), '#5d412c', graine + 1, 0.9 * force * nu);
    if (frais > 0) {
      // Le trou mal rebouché, un peu plus sombre au milieu.
      tacheDeSol(ctx, ovale(R * 0.04, R * 0.03, r * 0.5, r * 0.44, graine + 2, 0.14), '#3c2922', graine + 2, 0.65 * frais * nu);
    }
    ctx.save();
    ctx.globalAlpha *= force;
    for (const m of mottes) {
      const k = m.r * (0.35 + 0.65 * part(m.d * 0.55, 0.25 + m.d * 0.6, reste));
      if (m.d * R > r * 1.06 || k < 0.025 || hacher(graine, m.i, 10) < 0.6 * neige) continue;
      const f = ovale(m.x, m.y, k, k * 0.78, graine + m.i, 0.16, hacher(graine, m.i, 3) * 3, 9);
      ombreContact(ctx, f, 0.03, 0.4);
      remplir(ctx, f, varierDe('#7d5a3a', hacher(graine, m.i, 4), hacher(graine, m.i, 5), 0.2));
      filet(ctx, f, alpha(PALETTE.encre, 0.6), 0.013, true);
      filet(ctx, v([m.x - k * 0.5, m.y - k * 0.2], [m.x - k * 0.1, m.y - k * 0.48]), alpha('#d0a878', 0.8), 0.016);
    }
    if (racines) {
      for (let i = 0; i < 6; i++) {
        // Elles pourrissent une à une.
        if (reste < 0.35 + 0.09 * i) continue;
        const a = (i / 6) * 6.283 + hacher(graine, i, 6);
        const l = R * (0.42 + 0.3 * hacher(graine, i, 7));
        const p0 = { x: Math.cos(a) * R * 0.34, y: Math.sin(a) * R * 0.32 };
        const b = a + (hacher(graine, i, 8) - 0.5) * 1.3;
        const p1 = { x: p0.x + Math.cos(a) * l * 0.5, y: p0.y + Math.sin(a) * l * 0.5 };
        const p2 = { x: p1.x + Math.cos(b) * l * 0.5, y: p1.y + Math.sin(b) * l * 0.5 };
        const bois = varierDe('#9a7048', hacher(graine, i, 9), 0.5, 0.14);
        perche(ctx, [p0, p1, p2], 0.045, bois);
        perche(ctx, [p1, { x: p1.x + Math.cos(b - 0.9) * l * 0.3, y: p1.y + Math.sin(b - 0.9) * l * 0.3 }], 0.024, bois);
        // La cassure, claire.
        const bout = ovale(p0.x, p0.y, 0.032, 0.028, graine + i, 0.1, 0, 9);
        remplir(ctx, bout, '#e6c58e');
        contourEncre(ctx, bout, { ep: 0.013, graine: i });
      }
    }
    ctx.restore();
    // L'herbe revient par touffes, du bord vers le milieu.
    const pousses = herbes.filter((h) => 1 - h.d * 0.75 < (1 - reste) * 1.5);
    if (pousses.length) touffes(ctx, pousses, 0.07 + 0.07 * (1 - reste) * part(0, 0.12, reste), graine, env.climat, '#6fa03c');
  }, { emprise: R * 1.5, graine, neige: { trace: 0.4, cerne: false, force: 0.9 } })];
}

/** Le sel que la mer a laissé en séchant : une croûte blanche craquelée, et quelques grains qui brillent. Au ras du sol. */
export function creerCrouteDeSel(graine: number, rayon: number): ObjetScene[] {
  return [objet('sol', (ctx) => {
    tacheDeSol(ctx, ovale(0, 0, rayon * 1.05, rayon * 0.92, graine, 0.16), '#cdbf9c', graine, 0.55);
    tacheDeSol(ctx, ovale(0, 0, rayon * 0.82, rayon * 0.7, graine + 1, 0.18), '#f1f2ee', graine + 1, 0.95);
    for (let i = 0; i < 7; i++) {
      const [a, d] = [hacher(graine, i, 1) * 6.28, rayon * 0.6 * hacher(graine, i, 2)];
      const p = { x: Math.cos(a) * d, y: Math.sin(a) * d };
      filet(ctx, [p, { x: p.x + (hacher(graine, i, 3) - 0.5) * 0.4, y: p.y + (hacher(graine, i, 4) - 0.5) * 0.4 }], alpha('#a9a08a', 0.5), 0.012);
    }
    for (let i = 0; i < 12; i++) {
      const [a, d] = [i * 2.4, rayon * 0.72 * Math.sqrt((i + 0.5) / 12)];
      const g = ovale(Math.cos(a) * d, Math.sin(a) * d * 0.88, 0.03 + 0.03 * hacher(graine, i, 5), 0.028 + 0.02 * hacher(graine, i, 6), graine + i, 0.15, 0, 9);
      remplir(ctx, g, '#ffffff');
      filet(ctx, g, alpha('#8f948f', 0.55), 0.008, true);
    }
  }, { emprise: rayon * 1.1, graine, neige: { trace: 0.3, cerne: false, force: 0.9 } })];
}

// ───────────── Petits tas à terre ─────────────

/** Allures d'un tas que `creerTas` ne connaît pas. `divers` : tout le reste. */
export const SORTES_TAS = ['fruits', 'raisins', 'legumes', 'gerbes', 'paille', 'foin', 'sacs', 'raves', 'choux', 'pois', 'oignons', 'herbes', 'lin', 'poissons', 'viandes', 'mineraux', 'lingots', 'divers'] as const;
export type SorteTas = (typeof SORTES_TAS)[number];

const SORTE_DE: Partial<Record<IdRessource | CultureDessinee, SorteTas>> = {
  lingot_or: 'lingots',
  fruits: 'fruits', raisin: 'raisins', legumes: 'legumes', legumes_serre: 'legumes', ble: 'gerbes', seigle: 'gerbes', orge: 'gerbes', avoine: 'gerbes', raves: 'raves', choux: 'choux', pois: 'pois', oignons: 'oignons', herbes: 'herbes', lin: 'lin', paille: 'paille', fourrage: 'foin',
  riz: 'sacs', farine: 'sacs', sel: 'sacs', graines_plants: 'sacs', pain: 'sacs', fromage: 'sacs', viande: 'viandes', poisson: 'poissons', poisson_fume: 'poissons', plumes: 'sacs', oeufs: 'sacs', chaux: 'sacs', laine: 'sacs', fil: 'sacs',
};
/** Ressources qui s'empilent comme un matériau déjà dessiné. */
const COMME: Partial<Record<IdRessource, TypeTas>> = { bois_precieux: 'planches', marbre: 'pierre_taillee', marbre_poli: 'pierre_taillee' };
/** Ce que montre un sac ouvert. */
const CONTENU: Partial<Record<IdRessource, string>> = { riz: '#f0e6cc', farine: '#f4ecdc', sel: '#eef0f0', graines_plants: '#b98a45', chaux: '#ece9e2' };

export const sorteDeTas = (ressource: string): SorteTas => (estBrut(ressource) || ressource === 'charbon' ? 'mineraux' : Object.hasOwn(SORTE_DE, ressource) ? SORTE_DE[ressource as IdRessource]! : 'divers');
/** Trois tailles grossières, pour une image ou un texte. Le dessin, lui, suit les charges : voir `paliersDeTas`. */
export type TailleTas = 1 | 2 | 3;
export const tailleDeTas = (quantite: number): TailleTas => (quantite < 5 ? 1 : quantite < 15 ? 2 : 3);

/** Unités de cette ressource qu'une personne porte en un voyage, d'après les règles : 4 bûches, 8 gerbes, 10 bottes... */
export const chargeDUnVoyage = (ressource: string): number => CAPACITE_PORTAGE / (Object.hasOwn(POIDS, ressource) ? POIDS[ressource as IdRessource]! : 1);
/** Charges d'un tas plein, selon les règles : sept ou huit à terre, les autres par-dessus. Le dessin a douze places. */
export const CHARGES_MAX = Math.min(12, CHARGES_PAR_TAS);
/** Une charge se remplit en trois crans : entamée, plus qu'à moitié, entière. */
const CRANS = 3;

/**
 * Ce que montre un tas : trois paliers par charge, 0 s'il est vide, `CHARGES_MAX` × 3 au plus. Repeindre quand ce nombre change.
 * Une charge à peine entamée par la pourriture (moins d'un dixième) compte encore pour entière.
 */
export function paliersDeTas(ressource: string, quantite: number): number {
  if (!(quantite > 0)) return 0;
  const c = quantite / chargeDUnVoyage(ressource);
  const pleines = Math.floor(c + 0.1);
  const reste = c - pleines;
  const cran = reste > 0.5 ? 2 : reste > 0.02 || !pleines ? 1 : 0;
  return Math.min(CHARGES_MAX * CRANS, pleines * CRANS + cran);
}
/** Une quantité qui donne exactement ce palier : à passer à `creerTasAuSol` pour que deux tas pareils partagent leur image. */
export const quantiteDuPalier = (ressource: string, palier: number): number => (palier / CRANS) * chargeDUnVoyage(ressource);

/** Panier rond d'osier, plein à ras bord. */
export function panier(ctx: Ctx, r: number, g: number, dedans: () => void): void {
  const osier = varierDe('#b98a4e', hacher(g, 1), hacher(g, 2), 0.12);
  const bord = ovale(0, 0, r, r * 0.94, g, 0.02, 0, 32);
  const creux = ovale(0, 0, r * 0.82, r * 0.77, g, 0.02, 0, 28);
  ombreContact(ctx, bord, 0.08, 0.5);
  remplir(ctx, bord, assombrir(osier, 0.12));
  ctx.beginPath();
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * 6.283;
    ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.77);
    ctx.lineTo(Math.cos(a + 0.13) * r * 0.99, Math.sin(a + 0.13) * r * 0.93);
  }
  ctx.strokeStyle = alpha(assombrir(osier, 0.6), 0.85);
  ctx.lineWidth = 0.013;
  ctx.stroke();
  filet(ctx, ovale(-r * 0.015, -r * 0.02, r * 0.92, r * 0.86, g, 0.02, 0, 30), alpha(eclaircir(osier, 0.5), 0.75), 0.016, true);
  remplir(ctx, creux, assombrir(osier, 0.6));
  ctx.save();
  tracer(ctx, creux);
  ctx.clip();
  dedans();
  ombreInterne(ctx, creux, 0.05, 0.4);
  ctx.restore();
  contourEncre(ctx, creux, { ep: 0.016, graine: g });
  contourEncre(ctx, bord, { ep: 0.03, graine: g });
}
/** Des ronds serrés en spirale. */
const spirale = (nb: number, r: number, g: number, poser: (x: number, y: number, i: number) => void): void => {
  for (let i = nb - 1; i >= 0; i--) {
    const d = Math.sqrt((i + 0.3) / nb) * r;
    const a = i * 2.4 + g;
    poser(Math.cos(a) * d, Math.sin(a) * d * 0.94, i);
  }
};
const POMMES = ['#c8402f', '#d86a35', '#a9b23e', '#c23a3a'];
const pommes = (r: number) => (ctx: Ctx, g: number): void => panier(ctx, r, g, () => spirale(16, r * 0.8, g, (x, y, i) => fruit(ctx, x, y, r * 0.23, POMMES[Math.floor(hacher(g, i, 21) * 4)]!, g + i)));
const baies = (r: number) => (ctx: Ctx, g: number): void => panier(ctx, r, g, () => {
  for (const [k, c] of [[0, '#2a1a35'], [1, '#6a3f86'], [2, '#b0304a']] as const) {
    ctx.beginPath();
    spirale(64, r * 0.82, g, (x, y, i) => {
      if (k && (i % 3 === 0 ? 2 : 1) !== k) return;
      const q = r * (k ? 0.085 : 0.115);
      ctx.moveTo(x + q, y);
      ctx.arc(x, y, q, 0, 7);
    });
    ctx.fillStyle = c;
    ctx.fill();
  }
  ctx.beginPath();
  spirale(64, r * 0.82, g, (x, y) => {
    ctx.moveTo(x - r * 0.015, y - r * 0.035);
    ctx.arc(x - r * 0.03, y - r * 0.035, r * 0.02, 0, 7);
  });
  ctx.fillStyle = alpha('#ffffff', 0.75);
  ctx.fill();
});
/** Grappes serrées dans un panier, une feuille ou deux restées dessus. */
const grappes = (r: number) => (ctx: Ctx, g: number): void => panier(ctx, r, g, () => {
  for (const [k, c] of [[0, '#2b1836'], [1, '#6a3f8c'], [2, '#8a5aa8']] as const) {
    ctx.beginPath();
    spirale(52, r * 0.82, g, (x, y, i) => {
      if (k === 2 && i % 4) return;
      const q = r * (k ? 0.1 : 0.13);
      ctx.moveTo(x + q, y);
      ctx.arc(x, y, q, 0, 7);
    });
    ctx.fillStyle = c;
    ctx.fill();
  }
  ctx.beginPath();
  spirale(52, r * 0.82, g, (x, y) => { ctx.moveTo(x - r * 0.01, y - r * 0.04); ctx.arc(x - r * 0.035, y - r * 0.04, r * 0.024, 0, 7); });
  ctx.fillStyle = alpha('#f3e2ff', 0.8);
  ctx.fill();
  const a = hacher(g, 9) * 6.283;
  const [u, w] = [Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34];
  const f = v([-0.3, 0], [-0.12, -0.24], [0.04, -0.16], [0.24, -0.22], [0.2, -0.02], [0.34, 0.12], [0.08, 0.14], [-0.04, 0.28], [-0.14, 0.12]).map((q) => ({ x: u + q.x * r, y: w + q.y * r }));
  remplir(ctx, f, '#7ba03a');
  contourEncre(ctx, f, { ep: 0.014, graine: g });
});
/** Ballot de toile ficelé en croix. */
function ballot(ctx: Ctx, r: number, g: number): void {
  const f = v([-1, -0.62], [-0.45, -0.72], [0.1, -0.66], [0.6, -0.72], [1, -0.58], [1.06, 0], [0.98, 0.6], [0.5, 0.7], [0, 0.65], [-0.55, 0.72], [-1, 0.58], [-1.06, 0]).map((q) => ({ x: q.x * r, y: q.y * r }));
  ombreContact(ctx, f, 0.07, 0.5);
  remplir(ctx, f, varierDe('#8f7a5c', hacher(g, 1), hacher(g, 2), 0.14));
  bomber(ctx, f, 0.6);
  contourEncre(ctx, f, { ep: 0.03, graine: g });
  for (const c of [v([-r * 0.45, -r * 0.7], [-r * 0.42, r * 0.7]), v([r * 0.45, -r * 0.7], [r * 0.48, r * 0.7]), v([-r * 1.05, 0], [r * 1.05, r * 0.03])]) {
    filet(ctx, c, PALETTE.encre, 0.034);
    filet(ctx, c, '#d9c08a', 0.018);
  }
}

/** Tige et épis des gerbes : la teinte dit la céréale. */
const TEINTES_GERBES: Readonly<Record<string, readonly [tige: string, epis: string]>> = { seigle: ['#a3a68c', '#d2d6bd'], orge: ['#dccb86', '#fbf1c4'], avoine: ['#bfa673', '#f6edd2'], lin: ['#b3a865', '#8a6a34'] };
/** Cosses de pois en vrac. */
const cosses = (ctx: Ctx, g: number): void => spirale(26, 0.19, g, (x, y, k) => {
  const [u, w] = [Math.cos(hacher(g, k, 1) * 3.1), Math.sin(hacher(g, k, 1) * 3.1)];
  const c = v([x - u * 0.055, y - w * 0.055], [x + w * 0.012, y - u * 0.012], [x + u * 0.055, y + w * 0.055]);
  filet(ctx, c, PALETTE.encre, 0.048);
  filet(ctx, c, varierDe(k % 6 ? '#8fbf4e' : '#c2ab5c', hacher(g, k, 2), 0.5, 0.16), 0.032);
  filet(ctx, c, alpha('#e4f0a8', 0.8), 0.008);
});
function oignon(ctx: Ctx, x: number, y: number, r: number, g: number): void {
  const f = ovale(x, y, r, r * 0.94, g, 0.04, 0, 16);
  ombreContact(ctx, f, 0.02, 0.5);
  remplir(ctx, f, varierDe(hacher(g, 3) < 0.25 ? '#a5485a' : '#d9963f', hacher(g, 1), 0.5, 0.12));
  bomber(ctx, f, 0.6);
  for (const d of [-0.5, 0, 0.5]) filet(ctx, v([x - r * 0.75, y + d * r * 0.4], [x, y + d * r * 1.1], [x + r * 0.75, y + d * r * 0.4]), alpha('#7a4416', 0.6), 0.008);
  filet(ctx, f, PALETTE.encre, 0.014, true);
  filet(ctx, v([x + r * 0.7, y], [x + r * 1.25, y + r * 0.2]), '#cdb070', 0.016);
}
/** Rave couchée : le blanc de la pointe, le collet violet, un toupet de fanes. */
function rave(ctx: Ctx, x: number, y: number, r: number, g: number): void {
  const a = hacher(g, 1) * 6.283;
  const [u, w] = [Math.cos(a), Math.sin(a)];
  const f = ovale(x, y, r, r * 0.94, g, 0.04, 0, 16);
  ombreContact(ctx, f, 0.02, 0.5);
  remplir(ctx, f, '#f4e8da');
  remplir(ctx, ovale(x + u * r * 0.3, y + w * r * 0.3, r * 0.7, r * 0.66, g, 0.06, 0, 14), '#b2508a');
  bomber(ctx, f, 0.4);
  for (const d of [-0.5, 0, 0.5]) filet(ctx, v([x + u * r * 0.6, y + w * r * 0.6], [x + Math.cos(a + d) * r * 1.15, y + Math.sin(a + d) * r * 1.15]), '#7fb03e', 0.018);
  filet(ctx, f, PALETTE.encre, 0.014, true);
}
/** Bottillon d'herbes lié : feuilles d'un côté, tiges de l'autre. */
function bouquet(ctx: Ctx, x: number, y: number, a: number, sorte: number, g: number): void {
  const [vert, fleur] = ([['#86a878', '#9a72dc'], ['#4f9a34', '#7cc04e'], ['#86ae4a', '#fbf8ee'], ['#8fb37c', '#c9dcae']] as const)[(sorte % 4) as 0 | 1 | 2 | 3];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const corps = ovale(0.07, 0, 0.13, 0.085, g, 0.1, 0, 16);
  ombreContact(ctx, corps, 0.03, 0.5);
  for (const w of [-0.03, -0.01, 0.01, 0.03]) for (const [c, ep] of [[PALETTE.encre, 0.022], ['#8aa05a', 0.012]] as const) filet(ctx, v([0, w * 0.6], [-0.17, w * 1.5]), c, ep);
  remplir(ctx, corps, assombrir(vert, 0.2));
  for (let i = 0; i < 13; i++) {
    const [u, w] = [0.17 * hacher(g, i, 1), (hacher(g, i, 2) - 0.5) * 0.14];
    filet(ctx, v([-0.02, w * 0.3], [u + 0.02, w]), eclaircir(vert, 0.3 * hacher(g, i)), 0.018);
    if (i % 2) remplir(ctx, ovale(u + 0.02, w, 0.017, 0.013, i, 0, 0, 8), fleur);
  }
  filet(ctx, corps, PALETTE.encre, 0.014, true);
  filet(ctx, v([-0.045, -0.035], [-0.04, 0.035]), PALETTE.encre, 0.038);
  filet(ctx, v([-0.045, -0.035], [-0.04, 0.035]), '#d9c08a', 0.02);
  ctx.restore();
}
const PANIER = (): readonly [number, number] => [0.25, 0.235];
const enPanier = (dedans: (ctx: Ctx, g: number) => void): Charge => ({ demi: PANIER, range: { rond: 0.53 }, pied: [0.24, 0.22], haut: 0.24, tour: 0, dessiner: (ctx, g) => panier(ctx, 0.245, g, () => dedans(ctx, g)) });

/** Comment se montre UNE charge, et comment les charges se rangent. */
interface Charge {
  /** `rond` : serrées autour de la première ; `long` : deux colonnes de rangées, couchées selon x. Écarts en mètres. */
  range: { rond: number } | { long: readonly [dx: number, dy: number] };
  /** Pied au sol (demi-axes) et hauteur, pour l'ombre. */
  pied: readonly [a: number, b: number];
  haut: number;
  /** Un récipient (sac, panier, pot, caisse…) : ce qu'il couvre vraiment, en demi-axes, selon son rang. Dans une case, on les range alors bord à bord (`garnirRecipients`). */
  demi?: (i: number) => readonly [a: number, b: number];
  /** Faite de plusieurs morceaux : une charge entamée en a moins. Sinon, elle est dessinée plus petite. */
  nb?: number;
  /** Tournée au hasard, au plus de cet angle. */
  tour: number;
  /** `i` : rang de la charge dans le tas ; `n` : morceaux présents. */
  dessiner: (ctx: Ctx, g: number, i: number, n: number) => void;
}

const enRangee = (n: number, pas: number, poser: (y: number, k: number) => void): void => {
  for (let k = 0; k < n; k++) poser(k * pas, k);
};
const mur = (teinte: string, rang: number): Charge => ({ range: { long: [0.76, 0.3] }, pied: [0.34, 0.13], haut: 0.26, tour: 0.05, dessiner: (ctx, g) => pile(ctx, 0.7, 0.27, rang, 0.27, teinte, g, 1) });
const mou = (teinte: string): Charge => ({ range: { rond: 0.42 }, pied: [0.26, 0.21], haut: 0.24, tour: 3, dessiner: (ctx, g) => {
  ctx.scale(0.44, 0.44);
  tasMeuble(ctx, g, 1, teinte);
} });

const MATERIAUX: Record<Exclude<TypeTas, 'paille'>, Charge> = {
  // Quatre bûches : trois côte à côte, la dernière par-dessus.
  bois: { range: { long: [0.88, 0.46] }, pied: [0.38, 0.19], haut: 0.24, nb: 4, tour: 0.08, dessiner: (ctx, g, _, n) => enRangee(n, 0.145, (y, k) => {
    const c = varierDe(PALETTE.bois, hacher(g, k, 1), hacher(g, k, 2), 0.18);
    bille(ctx, (hacher(g, k, 3) - 0.5) * 0.07, k < 3 ? y - 0.145 : -0.06, 0.78 + 0.05 * hacher(g, k, 4), 0.145, c, BOIS_COUPE, g + k, (hacher(g, k, 5) - 0.5) * (k < 3 ? 0.05 : 0.2));
  }) },
  planches: { range: { long: [1.04, 0.44] }, pied: [0.46, 0.18], haut: 0.16, nb: 4, tour: 0.05, dessiner: (ctx, g, _, n) => enRangee(n, 0.13, (y, k) => {
    ombreContact(ctx, rectangle(0, k < 3 ? y - 0.13 : 0.02, 0.96, 0.12), 0.04, 0.4);
    latte(ctx, (hacher(g, k, 1) - 0.5) * 0.07, k < 3 ? y - 0.13 : 0.02, 0.94 + 0.06 * hacher(g, k, 2), 0.125, varierDe(BOIS_NEUF, hacher(g, k, 3), hacher(g, k, 4), 0.14), { graine: g + k, ep: 0.022, usure: 0.2, angle: (hacher(g, k, 5) - 0.5) * (k < 3 ? 0.03 : 0.12) });
  }) },
  pierre: { range: { rond: 0.47 }, pied: [0.24, 0.2], haut: 0.24, nb: 5, tour: 3, dessiner(ctx, g, _, n) {
    for (let k = 0; k < n; k++) {
      // Quatre autour, la dernière au sommet.
      const a = k * 1.571 + (hacher(g, k, 1) - 0.5) * 0.5;
      const d = k < 4 ? 0.135 : 0.02;
      const r = 0.115 + 0.035 * hacher(g, k, 2);
      const f = ovale(Math.cos(a) * d, Math.sin(a) * d, r, r * (0.74 + 0.2 * hacher(g, k, 3)), g + k, 0.15, hacher(g, k, 4) * 3, 9);
      ombreContact(ctx, f, 0.06, 0.5);
      moellon(ctx, f, melanger(PALETTE.pierreClaire, PALETTE.pierreGrise, hacher(g, k, 5)), g + k, { rond: true, ep: 0.026 });
    }
  } },
  pierre_taillee: { range: { long: [0.88, 0.32] }, pied: [0.4, 0.13], haut: 0.28, nb: 3, tour: 0.05, dessiner(ctx, g, _, n) {
    for (let k = 0; k < n; k++) {
      const f = rectangle((k - 1) * 0.275, (hacher(g, k, 1) - 0.5) * 0.02, 0.26, 0.27, (hacher(g, k, 2) - 0.5) * 0.08);
      ombreContact(ctx, f, 0.06, 0.5);
      moellon(ctx, f, eclaircir(PALETTE.pierreClaire, 0.12 * hacher(g, k, 3)), g + k, { ep: 0.028 });
    }
  } },
  tuiles: mur(PALETTE.toitRouge, 14), ardoise: mur(PALETTE.toitArdoise, 17), briques: mur(PALETTE.brique, 6),
  argile: mou('#a9825a'), sable: mou('#d8bd85'),
};
const OSIER: Charge = { range: { long: [0.92, 0.36] }, pied: [0.38, 0.13], haut: 0.24, tour: 0.1, dessiner(ctx, g) {
  ctx.scale(0.76, 0.9);
  fagot(ctx, g, 0, '#a98a4a');
} };
const enGerbes = (ressource: string): Charge => ({ range: { long: [0.8, 0.33] }, pied: [0.33, 0.13], haut: 0.2, tour: 0.16, dessiner(ctx, g, i) {
  // Tête-bêche, pour qu'elles se calent.
  if (i % 4 === 1 || i % 4 === 2) ctx.scale(-1, 1);
  const [tige, epis] = Object.hasOwn(TEINTES_GERBES, ressource) ? TEINTES_GERBES[ressource]! : ['#d9aa45'];
  gerbe(ctx, 0, 0, 0.35, 0, g, varierDe(tige, hacher(g, 8), hacher(g, 9), 0.1), epis);
} });
/** Caisse, ballot, jarre, caisse, sac. */
const DIVERS = [[0.235, 0.19], [0.235, 0.17], [0.185, 0.185], [0.235, 0.19], [0.22, 0.21]] as const;
const RECOLTES: Record<SorteTas, (ressource: string, graine: number) => Charge> = {
  raisins: () => ({ demi: PANIER, range: { rond: 0.53 }, pied: [0.24, 0.22], haut: 0.24, tour: 0, dessiner(ctx, g) { grappes(0.245)(ctx, g); } }),
  fruits: (_, graine) => ({ demi: PANIER, range: { rond: 0.53 }, pied: [0.24, 0.22], haut: 0.24, tour: 0, dessiner(ctx, g, i) {
    ((i + Math.floor(hacher(graine, 31) * 2)) % 2 ? baies(0.245) : pommes(0.245))(ctx, g);
    // Une ou deux tombées à côté.
    if (i % 3 === 0) fruit(ctx, 0.2, 0.23, 0.05, POMMES[i % 4]!, g);
  } }),
  legumes: () => ({ demi: PANIER, range: { rond: 0.53 }, pied: [0.24, 0.2], haut: 0.21, tour: 0, dessiner(ctx, g, i) {
    if (i % 3 === 0) return panier(ctx, 0.245, g, () => {
      for (let k = 0; k < 4; k++) carotte(ctx, -0.02 + k * 0.035, -0.12 + k * 0.075, 0.27, 0.25 + 0.2 * hacher(g, k), g + k);
      navet(ctx, -0.12, 0.1, 0.07, g + 7);
    });
    if (i % 3 === 2) return panier(ctx, 0.245, g, () => spirale(8, 0.17, g, (x, y, k) => navet(ctx, x, y, 0.07, g + k)));
    for (const [x, y, r] of [[-0.12, -0.08, 0.135], [0.13, -0.05, 0.13], [0, 0.13, 0.14]] as const) chou(ctx, x, y, r, g + x * 9);
  } }),
  gerbes: enGerbes, lin: enGerbes,
  raves: () => enPanier((ctx, g) => spirale(8, 0.165, g, (x, y, k) => rave(ctx, x, y, 0.074, g + k))),
  choux: () => ({ demi: () => [0.26, 0.25], range: { rond: 0.53 }, pied: [0.24, 0.21], haut: 0.21, tour: 3, dessiner(ctx, g) {
    for (const [x, y, r] of [[-0.12, -0.09, 0.14], [0.14, -0.06, 0.135], [0, 0.13, 0.145]] as const) chou(ctx, x, y, r, g + x * 9);
  } }),
  poissons: (ressource) => enPanier((ctx, g) => {
    for (let k = 0; k < 6; k++) poissonPose(ctx, (hacher(g, k, 3) - 0.5) * 0.08, -0.12 + ((k * 2) % 6) * 0.047 + (k > 2 ? 0.02 : 0), 0.32, (k % 2 ? 3.14 : 0) + (hacher(g, k, 4) - 0.5) * 0.6, g + k * 7, ressource === 'poisson_fume');
  }),
  // Viande découpée ; une charge sur trois est une paire de lapins.
  viandes: () => ({ demi: () => [0.23, 0.2], range: { rond: 0.5 }, pied: [0.22, 0.19], haut: 0.18, tour: 0.4, dessiner(ctx, g, i) {
    if (i % 3 !== 2) return piecesDeViande(ctx, g, 2);
    for (const s of [-1, 1]) gibierPose(ctx, 0.08, s * 0.1, s * 0.08, 'lapin', g + s);
  } }),
  pois: () => enPanier(cosses),
  oignons: () => enPanier((ctx, g) => spirale(10, 0.17, g, (x, y, k) => oignon(ctx, x, y, 0.062, g + k))),
  herbes: () => ({ range: { rond: 0.5 }, pied: [0.22, 0.2], haut: 0.14, tour: 3, dessiner(ctx, g, i) {
    for (const [k, [x, y, a]] of ([[-0.08, -0.12, 0.2], [0.05, 0.02, 2.9], [-0.06, 0.14, -0.3]] as const).entries()) bouquet(ctx, x, y, a, i + k, g + k * 5);
  } }),
  paille: () => ({ range: { long: [0.84, 0.36] }, pied: [0.35, 0.15], haut: 0.3, tour: 0.08, dessiner: (ctx, g) => botte(ctx, 0, 0, 0.76, 0.32, 0, g) }),
  foin: () => ({ range: { rond: 0.4 }, pied: [0.25, 0.21], haut: 0.3, tour: 3, dessiner: (ctx, g, i) => tasDeFoin(ctx, ovale(0, 0, 0.29, 0.25, g, 0.09, 0, 26), eclaircir('#b9ac5a', i < 7 ? 0 : 0.12 + 0.06 * (i - 7)), g) }),
  sacs: (ressource) => ({ demi: () => [0.235, 0.225], range: { rond: 0.47 }, pied: [0.2, 0.18], haut: 0.32, tour: 3, dessiner: (ctx, g, i) => sac(ctx, 0, 0, 0.225, 0, g, i === 0 && Object.hasOwn(CONTENU, ressource) ? CONTENU[ressource as IdRessource] : undefined) }),
  // Cinq morceaux par charge ; les bûchettes du charbon de bois sont plus longues, il leur faut un peu plus de place.
  mineraux: (ressource) => ({ range: { rond: ressource === 'charbon_bois' ? 0.46 : 0.44 }, pied: [0.23, 0.2], haut: 0.24, nb: ressource === 'charbon_bois' ? 6 : 5, tour: ressource === 'charbon_bois' ? 0.9 : 3, dessiner(ctx, g, _, n) {
    if (ressource === 'charbon') houille(ctx, g, n);
    else if (ressource === 'charbon_bois' || !estBrut(ressource)) buchettes(ctx, g, n);
    else cailloux(ctx, ressource, g, n);
  } }),
  lingots: () => ({ range: { rond: 0.62 }, pied: [0.3, 0.22], haut: 0.1, nb: 3, tour: 0.5, dessiner: (ctx, g, _, n) => chargeDeLingots(ctx, g, n) }),
  divers: () => ({ demi: (i) => DIVERS[i % 5]!, range: { rond: 0.52 }, pied: [0.21, 0.18], haut: 0.3, tour: 0.35, dessiner(ctx, g, i) {
    const k = i % 5;
    if (k === 0 || k === 3) caisse(ctx, 0, 0, 0.44, 0.35, 0, varierDe('#a9793f', hacher(g, 1), hacher(g, 2), 0.12), g);
    else if (k === 1) ballot(ctx, 0.22, g);
    else if (k === 2) jarre(ctx, 0, 0, 0.17, '#b5683f', g, 0.4);
    else sac(ctx, 0, 0, 0.21, 0, g);
  } }),
};

function chargeDe(ressource: string, graine: number): Charge {
  const type = estTas(ressource) ? ressource : Object.hasOwn(COMME, ressource) ? COMME[ressource as IdRessource]! : null;
  if (type && type !== 'paille') return MATERIAUX[type];
  return ressource === 'osier' ? OSIER : RECOLTES[sorteDeTas(ressource)](ressource, graine);
}

/** Place de la charge n° `i` : elle ne dépend que de son rang, rien ne bouge donc quand une autre arrive. `lit` 1 = posée sur les premières. */
function placeDe(c: Charge, i: number, graine: number): { x: number; y: number; lit: 0 | 1; travers: number } {
  const tremble = (k: number, a: number): number => (hacher(graine, i, k) - 0.5) * a;
  if ('rond' in c.range) {
    const d = c.range.rond;
    if (!i) return { x: 0, y: 0, lit: 0, travers: 0 };
    const lit = i < 7 ? 0 : 1;
    // Six autour de la première, puis cinq dans les creux du dessus.
    const a = lit ? ((i - 7) * 2 * 6.283) / 5 + 0.9 : 0.35 + ((i - 1) * 6.283) / 6;
    const r = lit ? d * 0.6 : d;
    return { x: Math.cos(a) * r + tremble(41, d * 0.08), y: Math.sin(a) * r * 0.96 + tremble(42, d * 0.08), lit, travers: 0 };
  }
  const [dx, dy] = c.range.long;
  // Huit à terre, puis quatre en travers : on les compte encore, et le tas se tient.
  if (i >= 8) return { x: [-0.5, 0.5, -1.5, 1.5][i - 8]! * dy + tremble(41, 0.02), y: tremble(42, 0.12), lit: 1, travers: Math.PI / 2 };
  return { x: (i % 2 ? 0.5 : -0.5) * dx + tremble(41, 0.05), y: [-0.5, 0.5, -1.5, 1.5][i >> 1]! * dy + tremble(42, 0.02), lit: 0, travers: 0 };
}

/**
 * Petit tas à terre, centré sur (0, 0), pour N'IMPORTE quelle ressource. Il grandit d'un élément à chaque charge déposée
 * (`chargeDUnVoyage`), jusqu'à `CHARGES_MAX` ; une charge incomplète est plus petite. Rien si la quantité est nulle.
 * Le dessin tient dans un carré de 1,2 m de demi-côté ; l'ombre portée le dépasse quand le soleil est bas.
 */
export function creerTasAuSol(ressource: string, quantite: number, graine: number): ObjetScene[] {
  const palier = paliersDeTas(ressource, quantite);
  if (!palier) return [];
  const c = chargeDe(ressource, graine);
  const charges = Array.from({ length: Math.ceil(palier / CRANS) }, (_, i) => {
    const plein = Math.min(CRANS, palier - i * CRANS) / CRANS;
    const p = placeDe(c, i, graine);
    return { ...p, i, g: graine + i * 13, n: c.nb ? Math.max(1, Math.ceil(c.nb * plein - 0.01)) : 1, k: c.nb || plein === 1 ? 1 : 0.42 + 0.5 * plein, plein, angle: p.travers + (hacher(graine, i, 43) - 0.5) * 2 * c.tour };
  });
  return [objet('exterieurBas', (ctx) => {
    for (const q of charges) {
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(q.angle);
      if (q.k !== 1) ctx.scale(q.k, q.k);
      c.dessiner(ctx, q.g, q.i, q.n);
      ctx.restore();
    }
  }, {
    emprise: charges.length > 1 ? 1.35 : 0.95, graine, neige: { force: 0.68 },
    ombre: (ctx, env) => {
      for (const q of charges) {
        const k = q.k * (c.nb ? 0.55 + 0.45 * q.plein : 1);
        const pied: Vec[] = 'long' in c.range ? rectangle(q.x, q.y, c.pied[0] * 2 * q.k, c.pied[1] * 2 * k, q.angle) : ovale(q.x, q.y, c.pied[0] * k, c.pied[1] * k, q.g, 0.04, 0, 14);
        ombreVolume(ctx, pied, c.haut * (1 + 0.8 * q.lit) * k, env);
      }
    },
  })];
}

/** Largeur d'un récipient dans une case, en mètres : trois ou quatre de front, assez gros pour se reconnaître. */
const RECIPIENT = 0.28;
/**
 * Les récipients d'une case, en rangées serrées depuis le fond : la première et la dernière colonne touchent les bords, et la dernière rangée aussi quand
 * la case est pleine. Une rangée entamée s'étale sur toute la largeur, au lieu de rester dans un coin.
 */
function garnirRecipients(ctx: Ctx, c: Charge, demi: NonNullable<Charge['demi']>, part: number, l: number, h: number, graine: number): void {
  const [cols, rangs] = [Math.max(2, Math.round(l / RECIPIENT)), Math.max(2, Math.round(h / (RECIPIENT * 0.97)))];
  // Un peu plus grands que leur place : ils se touchent, sans laisser voir le sol.
  const [w, haut] = [(l / cols) * 1.06, (h / rangs) * 1.1];
  const pleines = Math.max(1, Math.round(part * cols * rangs));
  for (let i = 0; i < pleines; i++) {
    const rang = Math.floor(i / cols);
    const n = Math.min(cols, pleines - rang * cols);
    const g = graine + i * 13;
    const [a, b] = demi(i % 7);
    const k = Math.min(w / (2 * a), (haut / (2 * b)) * 1.06);
    // La rangée entière va d'un bord à l'autre ; entamée, elle se répartit.
    const x = n === cols ? -l / 2 + w / 2 + ((i % cols) * (l - w)) / (cols - 1) : -l / 2 + ((i % cols) + 0.5) * (l / n);
    ctx.save();
    ctx.translate(x + (hacher(g, 41) - 0.5) * 0.012, -h / 2 + haut / 2 + (rang * (h - haut)) / (rangs - 1) + (hacher(g, 42) - 0.5) * 0.012);
    ctx.rotate((hacher(g, 43) - 0.5) * 2 * Math.min(c.tour, 0.12));
    ctx.scale(k, k);
    c.dessiner(ctx, g, i % 7, c.nb ?? 1);
    ctx.restore();
  }
}

/** Combien une charge rapetisse dans une case : on en aligne plusieurs, au lieu d'agrandir un seul tas. */
const DANS_UNE_CASE = 0.52;
/**
 * Garnit une case de `l` sur `h` mètres, centrée sur (0, 0), de charges serrées en rangées, bord à bord quand elle est pleine. `part` : 0..1. Le fond se
 * remplit d'abord, de gauche à droite : on lit d'un coup d'œil ce qu'il y reste. Chaque charge garde sa place quand une autre arrive.
 */
export function garnirCase(ctx: Ctx, ressource: string, part: number, l: number, h: number, graine: number): void {
  if (part <= 0) return;
  const c = chargeDe(ressource, graine);
  if (c.demi) return garnirRecipients(ctx, c, c.demi, Math.min(1, part), l, h, graine);
  // Ce qui s'étale plus large que son écart (l'argile, le sable) garde sa marge contre les traverses.
  const [dx, dy] = 'rond' in c.range ? [Math.max(c.range.rond, c.pied[0] * 2.15), Math.max(c.range.rond * 0.92, c.pied[1] * 2.1)] : c.range.long;
  const [cols, rangs] = [Math.max(2, Math.round(l / (dx * DANS_UNE_CASE))), Math.max(3, Math.round(h / (dy * DANS_UNE_CASE)))];
  const k = Math.min(1.12 * Math.min(l / cols / dx, h / rangs / dy), Math.max(l / cols / dx, h / rangs / dy));
  const n = Math.max(1, Math.round(Math.min(1, part) * cols * rangs));
  for (let i = 0; i < n; i++) {
    const g = graine + i * 13;
    ctx.save();
    ctx.translate(-l / 2 + ((i % cols) + 0.5) * (l / cols) + (hacher(g, 41) - 0.5) * 0.02, -h / 2 + (Math.floor(i / cols) + 0.5) * (h / rangs) + (hacher(g, 42) - 0.5) * 0.02);
    ctx.rotate((hacher(g, 43) - 0.5) * 2 * c.tour);
    ctx.scale(k, k);
    c.dessiner(ctx, g, i % 7, c.nb ?? 1);
    ctx.restore();
  }
}
