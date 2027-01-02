import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, petitsTraits, remplir, tracer } from '../encre';
import { courbe, ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { braises, flammes } from '../meubles/feux';
import { filet, latte, moellon, poteau, rivet } from '../meubles/outils';
import { FER, cercle } from '../meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bardeaux, blocsPierre, tissu } from '../textures';
import { biseau, bomber, eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { type Ctx, bloc, bosse, dans, glace, objet, seau } from './outils';
import type { DessinPose } from './registre';

/**
 * Les ateliers du village (chapitre 5, lot A6) : trait pour trait ceux de la planche approuvée (`docs/croquis-chapitre-5/04-ateliers.jpg`). Le four à pain, le four du potier avec
 * son tour, et les deux moulins. `atelier` dit où ils en sont ; ce qui bouge (flammes, roue, ailes) est dans une couche à part, qui boucle. Un tour dure `TOUR` secondes.
 */
const P = (x: number, y: number): Vec => ({ x, y });
const R = rectangle;
/** Le tour complet de tout ce qui bouge : celui des fumées (`PERIODE_ATELIER`, `atelier.ts`). */
export const TOUR = 1 / 0.32;
export const auTravail = (e: string | undefined): boolean => e === 'cuire' || e === 'coulee';
/** Fumée douce au-dessus d'un conduit : des boules qui montent, l'une remplace l'autre au bout du tour. */
export function fumee(c: Ctx, x0: number, y0: number, temps: number, g: number): void {
  for (let i = 0; i < 5; i++) {
    const t = (i / 5 + temps / TOUR) % 1;
    const x = x0 + 0.15 * t + 0.6 * t * t + 0.05 * Math.sin(i * 1.7 + g);
    const y = y0 - 0.1 * t - 0.65 * t;
    const r = 0.1 + 0.26 * t;
    const q = c.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(240,236,228,${0.42 * (1 - t) * Math.min(1, t * 6)})`);
    q.addColorStop(1, 'rgba(240,236,228,0)');
    c.fillStyle = q;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}
export const lueur = (x: number, y: number, rayon: number, dessiner: (c: Ctx, e: Env) => void): ObjetScene => ({
  couche: 'exterieurHaut', dessiner, lumieres: () => [{ x, y, rayon, couleur: PALETTE.lumiereChaude, intensite: 1, scintille: true }],
});
export const chantier = (l: number, h: number, g: number, part: number): ObjetScene => objet('exterieurBas', [R(0, 0, l, h)], (c) => {
  // Une assise de pierres, posée une à une ; les poteaux aux coins.
  remplir(c, R(0, 0, l, h), alpha(PALETTE.terreClaire, 0.75));
  const tour = [...Array.from({ length: 10 }, (_, i) => P(-l / 2 + (l * (i + 0.5)) / 10, -h / 2 + 0.12)), ...Array.from({ length: 10 }, (_, i) => P(l / 2 - 0.12, -h / 2 + (h * (i + 0.5)) / 10)), ...Array.from({ length: 10 }, (_, i) => P(l / 2 - (l * (i + 0.5)) / 10, h / 2 - 0.12)), ...Array.from({ length: 10 }, (_, i) => P(-l / 2 + 0.12, h / 2 - (h * (i + 0.5)) / 10))];
  tour.slice(0, Math.max(2, Math.round(part * tour.length))).forEach((q, i) => moellon(c, R(q.x, q.y, Math.min(0.42, l / 10.5), 0.24, i >= 10 && i < 20 || i >= 30 ? Math.PI / 2 : 0), PALETTE.pierre, g + i, { ep: 0.022 }));
  for (const s of [-1, 1]) for (const k of [-1, 1]) poteau(c, (s * l) / 2, (k * h) / 2, 0.11, '#8a5f3a', g + s + k * 2);
}, () => {});

/** Pot de terre vu du dessus : panse, col, bouche sombre, une anse. */
export function pot(c: Ctx, x: number, y: number, r: number, t: string, g: number): void {
  const a = hacher(g, 3) * 6.28;
  filet(c, courbe([P(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7), P(x + Math.cos(a + 0.25) * r * 1.4, y + Math.sin(a + 0.25) * r * 1.4), P(x + Math.cos(a + 0.6) * r * 0.8, y + Math.sin(a + 0.6) * r * 0.8)], 6), PALETTE.encre, r * 0.34);
  filet(c, courbe([P(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7), P(x + Math.cos(a + 0.25) * r * 1.4, y + Math.sin(a + 0.25) * r * 1.4), P(x + Math.cos(a + 0.6) * r * 0.8, y + Math.sin(a + 0.6) * r * 0.8)], 6), t, r * 0.17);
  bosse(c, ovale(x, y, r, r * 0.97, g, 0.012, 0, 30), t, g, { ep: 0.022, volume: 0.7 });
  filet(c, ovale(x, y, r * 0.78, r * 0.75, g, 0.01, 0, 26), alpha('#f0e0bf', hacher(g, 4) < 0.5 ? 0.75 : 0.25), r * 0.08, true);
  const b = ovale(x, y, r * 0.56, r * 0.54, g, 0.01, 0, 26);
  bosse(c, b, eclaircir(t, 0.15), g, { ep: 0.014, ombre: 0.02 });
  const d = ovale(x, y, r * 0.4, r * 0.38);
  remplir(c, d, '#3a1f18');
  ombreInterne(c, d, r * 0.15, 0.6);
}

/** Four du village : gros dôme de brique sur sole de pierre, bouche au sud, pelle à côté. */
export const fourBanal: DessinPose = (d) => {
  const g = d.graine;
  if (d.atelier === 'chantier') return [chantier(3, 2.6, g, d.avance ?? 0.5)];
  const cuit = auTravail(d.atelier);
  const pains = d.atelier === 'prete' ? Math.round(4 * (d.avance ?? 1)) : 0;
  const pied = ovale(0, -0.35, 1.45, 1.4);
  const corps = objet('exterieurBas', [pied], (c) => dans(c, 0, -0.2, 0, () => {
    const s = [...Array.from({ length: 21 }, (_, i) => { const a = Math.PI + (i / 20) * Math.PI; return P(Math.cos(a) * 1.5, -0.15 + Math.sin(a) * 1.45); }), P(1.5, 1.1), P(-1.5, 1.1)];
    blocsPierre(c, s, { graine: g, teinte: PALETTE.pierre, largeur: 0.42, hauteur: 0.28 });
    contourEncre(c, s, { ep: 0.045, graine: g });
    const n = 26;
    for (let i = 0; i < n; i++) { const a = Math.PI * 0.96 + (i / n) * Math.PI * 1.1; if (Math.sin(a) > 0.12) continue; const p = (r: number, q: number): Vec => P(Math.cos(q) * r, -0.15 + Math.sin(q) * r * 0.97); moellon(c, [p(1.26, a + 0.01), p(1.26, a + 0.12), p(1.47, a + 0.12), p(1.47, a + 0.01)], PALETTE.pierre, g + i, { ep: 0.024 }); }
  for (let i = 0; i < 6; i++) moellon(c, R(-1.24 + i * 0.496, 0.94, 0.47, 0.28), PALETTE.pierreClaire, g + 60 + i, { ep: 0.026 });
    // Dôme : anneaux de briques qui montent vers la clé.
  const D = 1.2;
    const o = ovale(0, -0.2, D, D, g, 0.01, 0, 70);
    ombreContact(c, o, 0.14, 0.55);
    remplir(c, o, assombrir(d.modele === 1 ? '#b98a4e' : PALETTE.brique, 0.45));
    for (let k = 0; k < 7; k++) { const r1 = D * Math.cos((k / 7) * 1.45), r0 = D * Math.cos(((k + 1) / 7) * 1.45); const m = Math.max(5, Math.round((r1 * 6.28) / 0.26)); for (let i = 0; i < m; i++) { const a0 = ((i + (k % 2) * 0.5) / m) * 6.283, a1 = ((i + 0.93 + (k % 2) * 0.5) / m) * 6.283; const am = (a0 + a1) / 2; const j = 0.012; remplir(c, [P(Math.cos(a0) * (r1 - j), -0.2 + Math.sin(a0) * (r1 - j)), P(Math.cos(am) * (r1 - j), -0.2 + Math.sin(am) * (r1 - j)), P(Math.cos(a1) * (r1 - j), -0.2 + Math.sin(a1) * (r1 - j)), P(Math.cos(a1) * r0, -0.2 + Math.sin(a1) * r0), P(Math.cos(a0) * r0, -0.2 + Math.sin(a0) * r0)], varierDe(d.modele === 1 ? '#b98a4e' : '#b9654a', hacher(g, k, i), hacher(g, i, k), 0.16)); } } bomber(c, o, 0.7);
    contourEncre(c, o, { ep: 0.05, graine: g });
    // Bouche voûtée et feu.
  const b = R(0, 0.86, 0.82, 0.36);
    remplir(c, b, '#1c1014');
    if (cuit) braises(c, b, 0, 0.84, 0.32, 0.12, g, 14);
    
    for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; moellon(c, R(Math.cos(a) * 0.5, 0.94 + Math.sin(a) * 0.32, 0.18, 0.13, a + Math.PI / 2), '#c4b08c', g + i, { ep: 0.024 }); }
  // Conduit et sa suie.
  const h = R(0, -0.78, 0.46, 0.46);
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; moellon(c, R(Math.cos(a) * 0.17, -0.78 + Math.sin(a) * 0.17, 0.34, 0.12, a + Math.PI / 2), PALETTE.pierre, g + i, { ep: 0.022 }); } remplir(c, R(0, -0.78, 0.22, 0.22), '#1c1014');
    contourEncre(c, h, { ep: 0.028, graine: g });
    dans(c, 0.95, 1.55, 0.35, () => { latte(c, 0, 0, 1.5, 0.06, '#b98a55', { ep: 0.024 }); bloc(c, rectangleArrondi(-0.86, 0, 0.42, 0.34, 0.1), '#c79a66', g, { ep: 0.026 }); bosse(c, ovale(-0.87, 0, 0.14, 0.12, g, 0.05), '#c98a42', g, { ep: 0.022 }); });
    for (let i = 0; i < pains; i++) bosse(c, ovale(-1.15 + (i % 2) * 0.3, 1.3 + Math.floor(i / 2) * 0.2, 0.15, 0.1, g + i, 0.05), '#c98a42', g + i, { ep: 0.022 });
  }), (c, e) => ombreVolume(c, pied, 1.3, e));
  return cuit ? [corps, lueur(0, 0.9, 3.4, (c, e) => { flammes(c, 0, 0.6, 0.2, 0.13, g, e.temps); fumee(c, 0, -0.98, e.temps, g); })] : [corps];
};

/**
 * Le pressoir : un grand cadre de bois, sa vis au milieu et la barre que l'on pousse en tournant autour, la claie ronde pleine de marc, et la cuve où le vin
 * se fait. `charger` : les paniers attendent ; au travail, la cuve est pleine et mousse ; `prete` : les tonnelets sont là.
 */
export const pressoir: DessinPose = (d) => {
  const g = d.graine;
  if (d.atelier === 'chantier') return [chantier(3.4, 2.4, g, d.avance ?? 0.5)];
  const s = d.modele === 1 ? -1 : 1;
  const [px, qx] = [-0.62 * s, 1.08 * s];
  const cuve = auTravail(d.atelier);
  const paniers = d.atelier === 'charger' ? Math.round(3 * (d.avance ?? 1)) : 0;
  const tonnelets = d.atelier === 'prete' ? Math.max(1, Math.round(3 * (d.avance ?? 1))) : 0;
  const [chene, frais] = ['#8a5f3a', '#a8764a'];
  const [sole, tonne] = [R(px, 0, 1.95, 2), ovale(qx, -0.12, 0.62, 0.6, g, 0.008, 0, 50)];
  const JUS = '#8f2744';
  const corps = objet('exterieurBas', [sole, tonne], (c) => {
    dans(c, px, 0, 0, () => {
      // La maie : un plateau de gros madriers à rebord, taché de jus, avec son bec vers la cuve.
      for (let i = 0; i < 6; i++) latte(c, 0, -0.83 + i * 0.332, 1.86, 0.34, i % 2 ? chene : frais, { graine: g + i, ep: 0.026, relief: 0.6 });
      const jus = ovale(0, 0, 0.8, 0.78, g + 3, 0.06, 0, 40);
      remplir(c, jus, alpha(JUS, 0.42));
      for (const k of [-1, 1]) { latte(c, 0, k * 0.95, 2.02, 0.15, chene, { graine: g + 20 + k, ep: 0.034, relief: 1 }); latte(c, k * 0.94, 0, 1.78, 0.15, chene, { angle: Math.PI / 2, graine: g + 23 + k, ep: 0.034, relief: 1 }); }
      const bec = R(1.04 * s, 0.34, 0.42, 0.2);
      bloc(c, bec, frais, g + 7, { ep: 0.026 });
      remplir(c, R(1.04 * s, 0.34, 0.4, 0.08), JUS);
      // La claie ronde : des douelles debout, cerclées de fer, et le marc dedans.
      const o = ovale(0, 0, 0.66, 0.65, g, 0.006, 0, 50);
      ombreContact(c, o, 0.12, 0.5);
      remplir(c, o, assombrir(frais, 0.35));
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; latte(c, Math.cos(a) * 0.6, Math.sin(a) * 0.59, 0.12, 0.1, varierDe(frais, hacher(g, i), 0.5, 0.12), { angle: a, ep: 0.016, graine: g + i }); }
      const marc = ovale(0, 0, 0.53, 0.52, g, 0.02, 0, 40);
      remplir(c, marc, '#4b2440');
      petitsTraits(c, marc, { densite: 260, longueur: 0.045, desordre: 3, graine: g });
      for (let i = 0; i < 46; i++) { const [a, r] = [hacher(g, i, 1) * 6.283, Math.sqrt(hacher(g, i, 2)) * 0.48]; remplir(c, ovale(Math.cos(a) * r, Math.sin(a) * r, 0.026, 0.024), i % 3 ? '#74406f' : '#a06a94'); }
      ombreInterne(c, marc, 0.1, 0.5);
      contourEncre(c, marc, { ep: 0.022, graine: g });
      contourEncre(c, o, { ep: 0.036, graine: g });
      // Le mouton de bois qui écrase, le portique, la vis et sa barre.
      latte(c, 0, 0, 0.94, 0.3, chene, { graine: g + 40, ep: 0.032, relief: 1 });
      for (const k of [-1, 1]) bloc(c, R(0, k * 0.86, 0.32, 0.24), assombrir(chene, 0.1), g + 41 + k, { ep: 0.034 });
      latte(c, 0, 0, 1.86, 0.27, frais, { angle: Math.PI / 2, graine: g + 44, ep: 0.04, relief: 1.2 });
      const a = -0.62 + 0.5 * hacher(g, 45);
      latte(c, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 1.95, 0.085, '#c79a62', { angle: a, graine: g + 46, ep: 0.03, relief: 1 });
      bosse(c, ovale(0, 0, 0.17, 0.165, g, 0.01, 0, 30), '#9a6b42', g + 47, { ep: 0.034, ombre: 0.08 });
      for (const r of [0.115, 0.07]) filet(c, ovale(0, 0, r, r * 0.97), alpha(PALETTE.encre, 0.55), 0.016, true);
      rivet(c, 0, 0, 0.03);
    });
    // La cuve du vin.
    dans(c, qx, -0.12, 0, () => {
      const o = ovale(0, 0, 0.62, 0.6, g, 0.006, 0, 50);
      remplir(c, o, assombrir(frais, 0.3));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; latte(c, Math.cos(a) * 0.55, Math.sin(a) * 0.53, 0.13, 0.13, varierDe(frais, hacher(g, i, 5), 0.5, 0.12), { angle: a, ep: 0.016, graine: g + 60 + i }); }
      const v = ovale(0, 0, 0.47, 0.455, g, 0.006, 0, 40);
      remplir(c, v, cuve ? JUS : '#4a3022');
      if (cuve) {
        // Le chapeau de marc monte, et le jus bouillonne tout autour.
        const chapeau = ovale(0.04, -0.03, 0.31, 0.29, g + 9, 0.09, 0, 30);
        remplir(c, chapeau, '#5a2a4c');
        for (let i = 0; i < 30; i++) { const [a, r] = [hacher(g, i, 7) * 6.283, 0.3 + 0.13 * hacher(g, i, 8)]; remplir(c, ovale(Math.cos(a) * r, Math.sin(a) * r, 0.02 + 0.014 * hacher(g, i, 9), 0.02), alpha('#f0b8c8', 0.75)); }
      }
      ombreInterne(c, v, 0.13, 0.55);
      glace(c, v, g);
      contourEncre(c, v, { ep: 0.024, graine: g });
      filet(c, ovale(0, 0, 0.6, 0.58), FER, 0.03, true);
      contourEncre(c, o, { ep: 0.038, graine: g });
      if (cuve) latte(c, 0.24, 0.02, 0.86, 0.06, '#c79a62', { angle: -0.9, graine: g + 90, ep: 0.024, relief: 1 });
    });
    for (let i = 0; i < paniers; i++) dans(c, qx + (i - 1) * 0.42 * s, 0.84, 0, () => {
      const o = ovale(0, 0, 0.19, 0.18, g + i, 0.02, 0, 26);
      bosse(c, o, '#b98a4e', g + i, { ep: 0.026 });
      for (let k = 0; k < 16; k++) { const [a, r] = [k * 2.4, Math.sqrt((k + 0.3) / 16) * 0.125]; remplir(c, ovale(Math.cos(a) * r, Math.sin(a) * r, 0.032, 0.031), k % 3 ? '#6a3f8c' : '#8a5aa8'); }
    });
    for (let i = 0; i < tonnelets; i++) dans(c, qx + (i - 1) * 0.42 * s, 0.86, 0, () => {
      const o = ovale(0, 0, 0.185, 0.18, g + i, 0.006, 0, 30);
      bosse(c, o, varierDe('#a2703f', hacher(g, i, 12), 0.5, 0.1), g + i, { ep: 0.028 });
      cercle(c, 0.185, 0.18, 0.02, 0.03, FER, g + i);
      remplir(c, ovale(0, 0, 0.034, 0.034), JUS);
    });
  }, (c, e) => { ombreVolume(c, sole, 0.5, e); ombreVolume(c, R(px, 0, 0.3, 1.9), 1.9, e); ombreVolume(c, tonne, 0.85, e); });
  return [corps];
};

/** Le tour du potier à gauche, son four à droite : ouvert quand on le garnit, fermé quand il chauffe. */
export const fourPotier: DessinPose = (d) => {
  const g = d.graine;
  if (d.atelier === 'chantier') return [chantier(4, 2.6, g, d.avance ?? 0.5)];
  const s = d.modele === 1 ? -1 : 1;
  const [tx, fx] = [-1.05 * s, 0.98 * s];
  const cuit = auTravail(d.atelier);
  const ouvert = !cuit;
  const pots = d.atelier === undefined ? 9 : d.atelier === 'prete' || d.atelier === 'charger' ? Math.round(9 * (d.avance ?? 1)) : 0;
  const [tour, four] = [R(tx, 0.05, 1.8, 1.9), ovale(fx, -0.2, 1.05, 1.03)];
  const corps = objet('exterieurBas', [tour, four], (c) => {
    dans(c, tx, 0, 0, () => {
    // Volant de pierre au ras du sol, girelle au-dessus, pot en train de monter.
    const v = ovale(0, 0, 0.7, 0.68, g, 0.012, 0, 60);
      bosse(c, v, '#b7ab98', g, { ep: 0.04, volume: 0.4 });
      petitsTraits(c, v, { densite: 90, longueur: 0.06, desordre: 3, graine: g });
      filet(c, ovale(0, 0, 0.6, 0.58), alpha('#6d655c', 0.6), 0.016, true);
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; latte(c, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.42, 0.08, '#8a5f3a', { angle: a, ep: 0.024, graine: g + i }); }
    for (const s of [-1, 1]) latte(c, s * 0.86, 0, 1.7, 0.13, '#8a5f3a', { angle: Math.PI / 2, graine: g + s, ep: 0.034, relief: 1 });
      latte(c, 0, 0.92, 1.85, 0.34, '#a8764a', { graine: g + 5, ep: 0.034, relief: 1 });
      latte(c, 0, -0.82, 1.85, 0.26, '#a8764a', { graine: g + 6, ep: 0.034, relief: 1 });
      const p = ovale(0, 0, 0.32, 0.31, g, 0.006, 0, 40);
      ombreContact(c, p, 0.12, 0.5);
      bosse(c, p, '#a87a4c', g, { ep: 0.03 });
      remplir(c, ovale(0, 0, 0.27, 0.26, g, 0.06), alpha('#c08a68', 0.8));
      const q = ovale(0, 0, 0.21, 0.2, g, 0.008, 0, 40);
      bosse(c, q, '#bd6f4a', g, { ep: 0.028, ombre: 0.06 });
      for (const r of [0.185, 0.165]) filet(c, ovale(0, 0, r, r * 0.95), alpha('#f0b48e', 0.7), 0.01, true);
      const d = ovale(0, 0, 0.135, 0.128);
      remplir(c, d, '#6d3524');
      ombreInterne(c, d, 0.05, 0.7);
      filet(c, d, PALETTE.encre, 0.018, true);
      // Mains, eau et outils sur la planche.
    seau(c, -0.6, -0.82, 0.13, '#97683f', g);
      pot(c, 0.1, -0.82, 0.11, '#c07a52', g);
      pot(c, 0.4, -0.82, 0.1, '#b8693f', g + 1);
      pot(c, 0.68, -0.82, 0.085, '#c98a60', g + 2);
    });
    dans(c, fx, -0.2, 0, () => {
    const D = 1.15;
      const o = ovale(0, 0, D, D * 0.98, g, 0.01, 0, 70);
      remplir(c, o, assombrir('#a8684a', 0.5));
      for (let k = 0; k < (ouvert ? 2 : 5); k++) { const r1 = D - k * 0.2, r0 = r1 - 0.185; const m = Math.round((r1 * 6.28) / 0.3); for (let i = 0; i < m; i++) { const a0 = ((i + (k % 2) * 0.5) / m) * 6.283, a1 = ((i + 0.94 + (k % 2) * 0.5) / m) * 6.283; moellon(c, [P(Math.cos(a0) * r1, Math.sin(a0) * r1 * 0.98), P(Math.cos((a0 + a1) / 2) * r1, Math.sin((a0 + a1) / 2) * r1 * 0.98), P(Math.cos(a1) * r1, Math.sin(a1) * r1 * 0.98), P(Math.cos(a1) * r0, Math.sin(a1) * r0 * 0.98), P(Math.cos(a0) * r0, Math.sin(a0) * r0 * 0.98)], '#b9785a', g + k * 40 + i, { ep: 0.02 }); } }
    if (ouvert) { const d = ovale(0, 0, 0.77, 0.75); remplir(c, d, '#4a2c24'); c.save(); tracer(c, d); c.clip(); [[-0.4, -0.3, 0.18], [0.02, -0.42, 0.2], [0.42, -0.24, 0.17], [-0.5, 0.14, 0.16], [-0.12, 0.0, 0.21], [0.3, 0.14, 0.2], [-0.22, 0.42, 0.18], [0.16, 0.5, 0.15], [0.58, 0.1, 0.12]].slice(0, pots).forEach(([x, y, r], i) => pot(c, x!, y!, r!, ['#c07a52', '#b8693f', '#c98a60', '#8f5a3c'][i % 4]!, g + i)); c.restore(); ombreInterne(c, d, 0.22, 0.6); contourEncre(c, d, { ep: 0.034, graine: g }); }
    else { bomber(c, o, 0.6); const h = ovale(0, 0, 0.17, 0.17); remplir(c, h, '#1c1014'); braises(c, h, 0, 0, 0.12, 0.12, g, 7); filet(c, h, PALETTE.encre, 0.035, true); }
    contourEncre(c, o, { ep: 0.05, graine: g });
      // Alandier : couloir de feu au sud.
    const b = R(0, 1.28, 0.7, 0.62);
      remplir(c, b, '#8a7a62');
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) moellon(c, R(s * 0.3, 1.08 + i * 0.21, 0.2, 0.19), PALETTE.pierre, g + i + s * 5, { ep: 0.022 });
      const u = R(0, 1.3, 0.4, 0.6);
      remplir(c, u, '#1c1014');
      if (cuit) braises(c, u, 0, 1.25, 0.16, 0.22, g, 12);
      
      contourEncre(c, u, { ep: 0.024, graine: g });
    }, 0.88);
  }, (c, e) => { ombreVolume(c, tour, 0.55, e); ombreVolume(c, four, 1.2, e); });
  return cuit ? [corps, lueur(fx, 0.95, 3, (c, e) => { flammes(c, fx, 0.93, 0.14, 0.18, g, e.temps); fumee(c, fx, -0.2, e.temps, g); })] : [corps];
};

// ───────────── Les moulins ─────────────

const COIN = 2;
/** Moulin à eau : une bâtisse de pierre sous un toit à quatre pans, et la roue du côté de l'eau (x positifs). */
export const moulinEau: DessinPose = (d) => {
  const g = d.graine;
  if (d.atelier === 'chantier') return [chantier(4, 4, g, d.avance ?? 0.5)];
  const tourne = auTravail(d.atelier);
  const X = -0.6;
  const murs = R(X, 0, 4, 4);
  const teinte = d.modele === 1 ? '#7f5c40' : '#9a6a48';
  const corps = objet('exterieurBas', [murs], (c) => dans(c, X, 0, 0, () => {
    const m = R(0, 0, 4, 4);
    blocsPierre(c, m, { graine: g, teinte: PALETTE.pierre, largeur: 0.45, hauteur: 0.28 });
    contourEncre(c, m, { ep: 0.05, graine: g });
    // Seuil et sacs devant la porte, au sud.
    for (const [i, y] of [2.26, 2.12].entries()) bloc(c, R(-0.4, y, 1.3 - i * 0.2, 0.26), '#8d8496', g + i, { ep: 0.03 });
    for (const [i, x] of [0.75, 1.12].entries()) bosse(c, ovale(x, 2.2, 0.2, 0.18, g + i, 0.05), '#d9c08d', g + i, { ep: 0.026 });
    const T = COIN + 0.14;
    const coins = [P(-T, -T), P(T, -T), P(T, T), P(-T, T)];
    for (let i = 0; i < 4; i++) {
      const pan = [coins[i]!, coins[(i + 1) % 4]!, P(0.18, 0), P(-0.18, 0)].filter((_, k) => i % 2 === 0 || k < 3);
      const a = (i - 1) * (Math.PI / 2);
      const f = i % 2 === 0 ? pan : [coins[i]!, coins[(i + 1) % 4]!, P(i === 1 ? 0.18 : -0.18, 0)];
      bardeaux(c, f, { angle: a, teinte, graine: g + i, rang: 0.24, largeur: 0.2 });
      eclairerPan(c, f, a, 0.5);
      contourEncre(c, f, { ep: 0.03, graine: g + i });
    }
    for (let i = 0; i < 4; i++) { const q = coins[i]!; latte(c, q.x / 2, q.y / 2, Math.hypot(q.x, q.y) - 0.1, 0.13, '#b77a50', { angle: Math.atan2(q.y, q.x), graine: g + i, ep: 0.026, relief: 1 }); }
    latte(c, 0, 0, 0.5, 0.18, '#b77a50', { graine: g, ep: 0.028, relief: 1 });
    contourEncre(c, [coins[0]!, coins[1]!, coins[2]!, coins[3]!], { ep: 0.05, graine: g });
  }), (c, e) => ombreVolume(c, murs, 2.8, e));
  const roue: ObjetScene = {
    couche: 'exterieurHaut',
    dessiner(c, e) {
      dans(c, 2.2, 0, 0, () => {
        const [l, h] = [0.86, 3];
        latte(c, -0.62, 0, 0.9, 0.18, '#6f4c32', { graine: g, ep: 0.036, relief: 1 });
        const part = tourne ? (e.temps / TOUR) % 1 : 0;
        for (let i = 0; i < 13; i++) {
          // Les aubes montent puis redescendent : à chaque tour, chacune prend la place de la suivante, deux fois.
          const a = -1.4 + (((i + part * 2) % 13) / 13) * 2.8;
          const y = Math.sin(a) * (h / 2);
          const w = 0.05 + 0.16 * Math.cos(a);
          ombreContact(c, R(0, y, l, w), 0.05, 0.4);
          latte(c, 0, y, l, w, varierDe('#8d6540', 0.5, 0.5, 0.1), { graine: g, ep: 0.024, relief: 1 });
          if (Math.abs(y) < 1.2) remplir(c, R(0, y + w / 2 + 0.03, l - 0.1, 0.035), alpha('#d6f0ee', 0.55));
        }
        for (const s of [-1, 1]) { latte(c, s * (l / 2), 0, h, 0.11, '#7a5438', { angle: Math.PI / 2, graine: g + s, ep: 0.034, relief: 1 }); for (const y of [-1.1, -0.5, 0.5, 1.1]) rivet(c, s * (l / 2), y, 0.024); }
        bosse(c, ovale(l / 2 + 0.1, 0, 0.09, 0.12), '#5f5e68', g, { ep: 0.024 });
        // L'écume sous la roue qui tourne ; la glace l'hiver.
        if (tourne) for (let i = 0; i < 22; i++) { const t = (i * 0.618 + part) % 1; c.fillStyle = `rgba(245,252,252,${0.7 * (1 - t)})`; c.beginPath(); c.ellipse((((i * 0.37) % 1) - 0.5) * 1, h / 2 + t * 0.7, 0.07 + 0.04 * (i % 3), 0.04, i, 0, 7); c.fill(); }
        else glace(c, R(0, 0, l, h), g);
      });
    },
    dessinerOmbre: (c, e) => ombreSuspendue(c, R(2.2, 0, 0.86, 3), 0.9, e),
  };
  return [corps, roue];
};

/** Moulin à vent : la tour ronde et sa coiffe de bardeaux ; les ailes, debout, vues par la tranche. */
export const moulinVent: DessinPose = (d) => {
  const g = d.graine;
  if (d.atelier === 'chantier') return [chantier(4, 4, g, d.avance ?? 0.5)];
  const tourne = auTravail(d.atelier);
  const D = 1.85;
  const mur = ovale(0, 0, D, D, g, 0.004, 0, 72);
  const corps = objet('exterieurBas', [mur], (c) => {
    remplir(c, mur, '#6f6250');
    for (let i = 0; i < 32; i++) { const [a0, a1] = [(i / 32) * 6.283, ((i + 0.95) / 32) * 6.283]; moellon(c, [P(Math.cos(a0) * D, Math.sin(a0) * D), P(Math.cos(a1) * D, Math.sin(a1) * D), P(Math.cos(a1) * (D - 0.4), Math.sin(a1) * (D - 0.4)), P(Math.cos(a0) * (D - 0.4), Math.sin(a0) * (D - 0.4))], PALETTE.pierreClaire, g + i, { ep: 0.026 }); }
    contourEncre(c, mur, { ep: 0.05, graine: g });
    const T = D + 0.12;
    const o = ovale(0, 0, T, T, g, 0.004, 0, 48);
    ombreContact(c, o, 0.2, 0.5);
    const teinte = d.modele === 1 ? '#6d6660' : '#7f5c40';
    for (let i = 0; i < 16; i++) {
      const p = [P(0, 0), ...o.slice(i * 3, i * 3 + 4), ...(i === 15 ? [o[0]!] : [])];
      const a = ((i + 0.5) / 16) * 6.283;
      bardeaux(c, p, { angle: a, teinte, graine: g + i, rang: 0.24, largeur: 0.2 });
      eclairerPan(c, p, a, 0.5);
      filet(c, [P(0, 0), p.at(-1)!], alpha(PALETTE.encre, 0.45), 0.02);
    }
    contourEncre(c, o, { ep: 0.05, graine: g });
    bosse(c, ovale(0, 0, 0.18, 0.18), '#a87a4c', g);
    latte(c, 0, D * 0.62, D * 1.5, 0.22, '#6f4c32', { angle: Math.PI / 2, ep: 0.042, relief: 1 });
  }, (c, e) => ombreVolume(c, ovale(0, 0, D + 0.1, D + 0.1), 3.4, e));
  const [Y, L] = [D * 1.36, 3.7];
  const ailes: ObjetScene = {
    couche: 'exterieurHaut',
    dessiner(c, e) {
      // Un quart de tour par boucle : quatre ailes, chacune prend la place de la suivante.
      const a0 = (tourne ? (e.temps / TOUR) % 1 : 0) * (Math.PI / 2);
      dans(c, 0, Y, 0, () => {
        for (let k = 0; k < 4; k++) {
          const a = a0 + (k * Math.PI) / 2;
          // Debout : on n'en voit que la largeur, et un peu de la hauteur, qui penche vers nous.
          const bout = P(Math.cos(a) * L, Math.sin(a) * 0.95);
          const long = Math.hypot(bout.x, bout.y);
          if (long < 0.3) continue;
          dans(c, 0, 0, Math.atan2(bout.y, bout.x), () => {
            const [de, prof] = [Math.min(0.5, long * 0.3), 0.2 + 0.3 * Math.abs(Math.cos(a))];
            const s = Math.cos(a) >= 0 ? 1 : -1;
            const f = [P(de, 0), P(long, 0), P(long, prof * s), P(de, prof * s)];
            ombreContact(c, f, 0.07, 0.35);
            tissu(c, f, { teinte: '#e9dcbd', graine: g });
            biseau(c, f, 0.04, 0.6);
            for (let i = 1; i <= 7; i++) latte(c, de + ((long - de) * i) / 7.5, (prof * s) / 2, prof, 0.045, '#8a5f3a', { angle: Math.PI / 2, ep: 0.018 });
            contourEncre(c, f, { ep: 0.028, graine: g });
            latte(c, long / 2, 0, long + 0.05, 0.12, '#7a5438', { ep: 0.032, relief: 1, graine: g });
          });
        }
        bosse(c, ovale(0, 0, 0.22, 0.2), '#7a5438', g, { ep: 0.036 });
        bosse(c, ovale(0, 0.04, 0.09, 0.08), '#5f5e68', g, { ep: 0.022 });
      });
    },
    dessinerOmbre: (c, e) => ombreSuspendue(c, R(0, Y + 0.2, 2 * L, 0.5), 1.1, e),
  };
  return [corps, ailes];
};
