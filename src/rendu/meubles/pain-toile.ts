import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, petitsTraits, remplir, tracer } from '../encre';
import { courbe, ovale, polygoneRegulier, rectangle } from '../formes';
import { type Ctx, bloc, bosse, dans } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, varierDe } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne, ombreVolume, placer } from '../volume';
import { braises, flammes } from './feux';
import { type Plan, brins, etoffe, filet, latte, rondin } from './outils';
import { FER, cercle, mousse } from './tonnellerie';

/**
 * Les ateliers du village qui tiennent dans une pièce (chapitre 5, lot A6), trait pour trait ceux de la planche approuvée (`docs/croquis-chapitre-5/04-ateliers.jpg`) : la meule à
 * bras, la cuve à bière et le métier à tisser. `stock.etape` : 0 rien dedans, 1 on le garnit, 2 au travail, 3 c'est prêt ; `stock.part` : 0..1.
 */
const P = (x: number, y: number): Vec => ({ x, y });
const R = rectangle;
const etapeDe = (p: Plan): number => p.stock?.['etape'] ?? 2;
const partDe = (p: Plan): number => p.stock?.['part'] ?? 1;
const meuble = (pied: readonly Vec[], haut: number, dessiner: (c: Ctx, e: Env) => void): ObjetScene => ({
  couche: 'meuble',
  dessiner(c, e) { ombreContact(c, pied, 0.14, 0.4); dessiner(c, e); },
  dessinerOmbre: (c, e) => ombreVolume(c, pied, haut, e),
});

/** Deux meules de pierre dans leur coffre, la trémie de grain et la poignée : la même que celle du moulin, en petit. */
export function meuleBras(p: Plan): ObjetScene[] {
  const { graine: g } = p;
  const garnie = etapeDe(p) > 0;
  const bois = p.modele === 1 ? '#7c5636' : '#a87a4c';
  const o = meuble(polygoneRegulier(0, 0, 0.95, 8, 0.39), 0.7, (c) => {
    const f = polygoneRegulier(0, 0, 0.95, 8, 0.39);
    remplir(c, f, '#8a5f3a');
    for (let i = 0; i < 8; i++) { const a = 0.39 + ((i + 0.5) / 8) * 6.283; latte(c, Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.72, 0.13, bois, { angle: a + Math.PI / 2, graine: g + i, ep: 0.026, relief: 1 }); } contourEncre(c, f, { ep: 0.04, graine: g });
    remplir(c, ovale(0, 0, 0.77, 0.77, g, 0.02), '#efe5cc');
    brins(c, [], '#fff', g);
    const m = ovale(0, 0, 0.66, 0.66, g, 0.008, 0, 60);
    ombreContact(c, m, 0.08, 0.45);
    remplir(c, m, '#bdb4a4');
    petitsTraits(c, m, { densite: 160, longueur: 0.05, desordre: 3, graine: g, couleur: '#6d655c' });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; filet(c, courbe([P(Math.cos(a) * 0.16, Math.sin(a) * 0.16), P(Math.cos(a + 0.18) * 0.4, Math.sin(a + 0.18) * 0.4), P(Math.cos(a + 0.25) * 0.64, Math.sin(a + 0.25) * 0.64)], 5), alpha('#5d564e', 0.7), 0.02); }
  bomber(c, m, 0.35);
    cercle(c, 0.66, 0.66, 0.0, 0.05, FER, g);
    contourEncre(c, m, { ep: 0.036, graine: g });
    remplir(c, ovale(0, 0, 0.13, 0.13), garnie ? '#e2b950' : '#4a3324');
    ombreInterne(c, ovale(0, 0, 0.13, 0.13), 0.05, 0.6);
    filet(c, ovale(0, 0, 0.13, 0.13), PALETTE.encre, 0.022, true);
    latte(c, 0, 0, 0.36, 0.055, FER, { angle: 0.5, ep: 0.02 });
    // Trémie carrée, pleine de grain, sur ses deux longerons.
  for (const s of [-1, 1]) latte(c, 0, -0.34 + s * 0.2, 1.75, 0.075, '#8a5f3a', { graine: g + s, ep: 0.026, relief: 1 });
    const t = R(0, -0.34, 0.56, 0.56);
    ombreContact(c, t, 0.1, 0.45);
    bloc(c, t, '#b08050', g, { ep: 0.034 });
    const u = R(0, -0.34, 0.4, 0.4);
    remplir(c, u, garnie ? '#e0b550' : '#6d4a30');
    if (garnie) petitsTraits(c, u, { densite: 500, longueur: 0.03, desordre: 3, couleur: '#8a6424', graine: g, opacite: 0.7 });
    ombreInterne(c, u, 0.1, 0.55);
    contourEncre(c, u, { ep: 0.022, graine: g });
    for (const k of [-1, 1]) for (const q of [-1, 1]) filet(c, [P(k * 0.2, -0.34 + q * 0.2), P(k * 0.28, -0.34 + q * 0.28)], PALETTE.encre, 0.02);
    rondin(c, 0.42, 0.3, 0.34, 0.07, '#c79a66', { angle: 1.1, graine: g + 3 });
  });
  return [placer(o, 0, 0, 0, 0.62)];
}

/** La chaudière de cuivre sur son foyer de brique. Au repos, la mousse la couvre. */
export function cuveBiere(p: Plan): ObjetScene[] {
  const { graine: g } = p;
  const [etape, part] = [etapeDe(p), partDe(p)];
  const chauffe = etape === 1 && part >= 1;
  return [meuble(R(0, 0, 1.7, 1.7), 1, (c, e) => {
    const f = R(0, 0, 1.7, 1.7);
    remplir(c, f, '#6d3f30');
    for (let k = 0; k < 8; k++) for (let i = 0; i < 6; i++) { const w = 1.7 / 5; const x = -0.85 + (i + (k % 2 ? 0 : 0.5)) * w - (k % 2 ? 0 : w * 0) ; const x0 = Math.max(-0.85, x - w / 2), x1 = Math.min(0.85, x + w / 2 - 0.02); if (x1 - x0 < 0.05) continue; const y = -0.85 + (k + 0.5) * 0.2125; remplir(c, [P(x0, y - 0.096), P(x1, y - 0.096), P(x1, y + 0.096), P(x0, y + 0.096)], varierDe('#b0604a', hacher(g, k, i), hacher(g, i, k), 0.15)); } biseau(c, f, 0.05, 0.8);
    contourEncre(c, f, { ep: 0.045, graine: g });
    const o = ovale(0, -0.06, 0.7, 0.7, g, 0.006, 0, 60);
    ombreContact(c, o, 0.1, 0.5);
    remplir(c, o, p.modele === 1 ? '#8a8d94' : PALETTE.cuivre);
    bomber(c, o, 0.7);
    filet(c, ovale(0, -0.06, 0.66, 0.66), alpha('#ffd9a8', 0.7), 0.022, true);
    contourEncre(c, o, { ep: 0.036, graine: g });
    const q = ovale(0, -0.06, 0.57, 0.57, g, 0.005, 0, 50);
    remplir(c, q, etape ? (etape === 1 ? '#c79a4e' : '#b9782a') : '#5a3520');
    ombreInterne(c, q, 0.16, 0.5);
    if (etape > 1) mousse(c, -0.14, -0.2, 0.2, g, 12);
    if (etape > 1) mousse(c, 0.2, 0.1, 0.16, g + 3, 10);
    if (etape === 1) petitsTraits(c, ovale(0, -0.06, 0.5, 0.5), { densite: 420, longueur: 0.045, desordre: 3, couleur: '#7c5222', graine: g, opacite: 0.75 });
    filet(c, q, PALETTE.encre, 0.022, true);
    for (const s of [-1, 1]) { filet(c, courbe([P(s * 0.66, -0.16), P(s * 0.8, -0.06), P(s * 0.66, 0.04)], 6), PALETTE.encre, 0.06); filet(c, courbe([P(s * 0.66, -0.16), P(s * 0.8, -0.06), P(s * 0.66, 0.04)], 6), '#d08a54', 0.034); }
  const b = R(0, 0.84, 0.5, 0.2);
    remplir(c, b, '#1c1014');
    if (chauffe) braises(c, b, 0, 0.84, 0.2, 0.07, g, 8);
    if (chauffe) flammes(c, 0, 0.88, 0.14, 0.07, g, e.temps);
    contourEncre(c, b, { ep: 0.026, graine: g });
  })];
}

/** Le métier : la chaîne tendue, et la toile qui descend à mesure. */
export function metierTisser(p: Plan): ObjetScene[] {
  const { graine: g } = p;
  const [t1, t2] = p.modele === 1 ? ['#3f6f9a', '#e6d9b8'] : ['#b0432f', '#e6d9b8'];
  const [etape, part] = [etapeDe(p), partDe(p)];
  const fait = etape === 0 ? 0 : etape === 1 ? 0.25 + 0.75 * part : 1;
  return [meuble(R(0, 0, 1.7, 1.9), 0.9, (c) => dans(c, 0, -0.2, 0, () => {
    // Cadre, ensouples, chaîne tendue, toile déjà tissée.
  const ch = R(0, -0.25, 1.24, 0.85);
    remplir(c, ch, '#8a6a4a');
    c.save();
    tracer(c, ch);
    c.clip();
    for (let i = 0; i < 62; i++) filet(c, [P(-0.61 + i * 0.02, -0.7), P(-0.61 + i * 0.02, 0.2)], i % 2 ? '#f3ead4' : '#cbbd9c', 0.01);
    c.restore();
    if (fait > 0) {
    const toile = R(0, 0.56 - 0.23 * fait, 1.24, 0.46 * fait);
    tissu(c, toile, { teinte: t1, teinte2: t2, motif: 'rayures', graine: g, pas: 0.1 });
    for (let i = 0; i < 5; i++) if (0.16 + i * 0.09 > 0.56 - 0.46 * fait) { filet(c, Array.from({ length: 26 }, (_, k) => P(-0.61 + k * 0.049, 0.16 + i * 0.09 + (k % 2 ? 0.018 : -0.018))), i % 2 ? t2 : assombrir(t1, 0.3), 0.012); } ombreInterne(c, toile, 0.05, 0.4);
    }
    for (const s of [-1, 1]) latte(c, s * 0.76, 0, 1.55, 0.13, '#8a5f3a', { angle: Math.PI / 2, graine: g + s, ep: 0.034, relief: 1 });
    rondin(c, 0, -0.68, 1.62, 0.16, '#a87a4c', { graine: g });
    rondin(c, 0, 0.62, 1.62, 0.17, '#a87a4c', { graine: g + 1 });
    if (etape) etoffe(c, R(0, 0.62, 1.2, 0.18), { teinte: t1, graine: g, ep: 0.02 });
    for (const y of [-0.36, -0.22]) { latte(c, 0, y, 1.5, 0.055, '#c79a66', { graine: g + y * 9, ep: 0.022, relief: 1 }); } latte(c, 0, 0.02, 1.62, 0.1, '#9c6c42', { graine: g + 3, ep: 0.03, relief: 1 });
    filet(c, [P(-0.6, 0.075), P(0.6, 0.075)], alpha(PALETTE.encre, 0.7), 0.016);
    // Navette.
  dans(c, 0.3, 0.2, 0.14, () => { const n = [P(-0.16, 0), P(-0.06, -0.035), P(0.06, -0.035), P(0.16, 0), P(0.06, 0.035), P(-0.06, 0.035)]; bloc(c, n, '#d9b077', g, { ep: 0.02 }); filet(c, [P(-0.05, 0), P(0.05, 0)], t1, 0.032); });
    latte(c, 0, 1.02, 1.2, 0.26, '#8a5f3a', { graine: g + 7, ep: 0.032, relief: 1 });
  }))];
}
