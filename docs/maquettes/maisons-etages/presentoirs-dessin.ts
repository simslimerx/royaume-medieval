import { METAUX } from './donnees/finitions';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, remplir, tracer } from './rendu/encre';
import { envPourHeure } from './rendu/env';
import { courbe, ovale, rectangle, rectangleArrondi, ruban } from './rendu/formes';
import { flacon, porcelaine } from './rendu/meubles/objets';
import { lys, metal } from './rendu/meubles/ornements';
import { boule, ferrure, filet, latte, onduler, plateau, rivet } from './rendu/meubles/outils';
import { fromage, grain, rouleau } from './rendu/meubles/reserves';
import { type QualiteOutil, type TypeOutil, creerOutil } from './rendu/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from './rendu/palette';
import { paille } from './rendu/textures';
import { bomber, ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Les rangements et les présentoirs, à leur vraie taille en mètres, vus d'en haut, et qui se vident un par un. */
type Ctx = CanvasRenderingContext2D;
const env = { ...envPourHeure(13), pxParM: 160 };
const FER = METAUX.fer; const ACIER = '#b9c1cc'; const CHENE = '#a5703f'; const CUIR = '#7a4a2c';
const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));
const poser = (c: Ctx, x: number, y: number, a: number, k: number, f: () => void, ky = k): void => { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, ky); c.lineJoin = c.lineCap = 'round'; f(); c.restore(); };
const HAUT = -Math.PI / 2;

// ---------- Les armes, couchées selon x, la pointe vers +x, centrées. ----------
function epee(c: Ctx, L: number, g: number, garde = '#d9a93f', cuir = CUIR): void {
  const W = Math.min(0.056, L * 0.075); const [p, m] = [-L / 2, -L / 2 + Math.min(0.17, L * 0.28)];
  const l = v([m, -W / 2], [L / 2 - W * 1.5, -W * 0.4], [L / 2, 0], [L / 2 - W * 1.5, W * 0.4], [m, W / 2]);
  ombreContact(c, l, 0.03, 0.55); remplir(c, l, ACIER);
  remplir(c, v([m, 0], [L / 2, 0], [L / 2 - W * 1.5, W * 0.4], [m, W / 2]), '#7f8896'); remplir(c, v([m, -W / 2], [L / 2 - W * 1.5, -W * 0.4], [L / 2 - W * 1.6, -W * 0.15], [m, -W * 0.2]), '#eef2f7');
  filet(c, v([m, 0], [m + (L / 2 - m) * 0.62, 0]), '#5f6775', W * 0.16); contourEncre(c, l, { ep: 0.012, graine: g });
  const q = rectangleArrondi((p + m) / 2, 0, m - p, W * 0.62, 0.01); ombreContact(c, q, 0.02, 0.5); remplir(c, q, cuir); for (let i = 1; i < 6; i++) { const x = p + ((m - p) * i) / 6; filet(c, v([x - 0.008, -W * 0.3], [x + 0.008, W * 0.3]), alpha('#1e100a', 0.65), 0.006); } contourEncre(c, q, { ep: 0.01, graine: g });
  const t = [...courbe(v([m + 0.02, -W * 1.9], [m, -W * 0.8], [m, W * 0.8], [m + 0.02, W * 1.9]), 5), ...courbe(v([m - 0.006, W * 1.9], [m - 0.024, W * 0.8], [m - 0.024, -W * 0.8], [m - 0.006, -W * 1.9]), 5)]; ombreContact(c, t, 0.02, 0.5); polygoneEncre(c, t, garde, { ep: 0.01, graine: g });
  boule(c, p, 0, W * 0.5, garde, g);
}
function arc(c: Ctx, L: number, g: number, bois = '#9a5a30'): void {
  const d = L * 0.16; const q = courbe(v([-L / 2, -d * 0.35], [-L * 0.44, -d * 0.1], [-L * 0.25, d * 0.8], [0, d * 0.62], [L * 0.25, d * 0.8], [L * 0.44, -d * 0.1], [L / 2, -d * 0.35]), 8);
  filet(c, v([-L * 0.47, -d * 0.16], [L * 0.47, -d * 0.16]), alpha('#1a1030', 0.3), 0.014); filet(c, v([-L * 0.47, -d * 0.2], [L * 0.47, -d * 0.2]), '#efe4c8', 0.007);
  const r = ruban(q, 0.036); ombreContact(c, r, 0.035, 0.55); remplir(c, r, bois); filet(c, q.map((p) => ({ x: p.x, y: p.y - 0.007 })), eclaircir(bois, 0.35), 0.008); contourEncre(c, r, { ep: 0.012, graine: g });
  const p = rectangleArrondi(0, d * 0.63, 0.13, 0.046, 0.012); polygoneEncre(c, p, CUIR, { ep: 0.011, graine: g }); for (let i = -2; i < 3; i++) filet(c, v([i * 0.024 - 0.006, d * 0.63 - 0.02], [i * 0.024 + 0.006, d * 0.63 + 0.02]), '#d9a93f', 0.006);
  for (const s of [-1, 1]) remplir(c, ovale(s * L * 0.475, -d * 0.22, 0.014, 0.014, 1, 0, 0, 10), '#efe0bd');
}
function arbalete(c: Ctx, L: number, g: number): void {
  const e = L / 2 - 0.07; const f = L * 0.37; const q = courbe(v([e - 0.13, -f], [e - 0.03, -f * 0.6], [e, 0], [e - 0.03, f * 0.6], [e - 0.13, f]), 7);
  filet(c, v([e - 0.13, -f], [-0.02, 0], [e - 0.13, f]), alpha('#1a1030', 0.35), 0.016); filet(c, v([e - 0.13, -f], [-0.02, 0], [e - 0.13, f]), '#efe4c8', 0.008);
  const r = ruban(q, 0.036); ombreContact(c, r, 0.035, 0.55); remplir(c, r, '#8b94a2'); filet(c, q.map((p) => ({ x: p.x - 0.006, y: p.y })), '#eef2f7', 0.008); contourEncre(c, r, { ep: 0.012, graine: g });
  const a = [...v([-L / 2, -0.036], [-L * 0.3, -0.042], [-L * 0.16, -0.024], [e, -0.026]), ...v([e, 0.026], [-L * 0.16, 0.024], [-L * 0.3, 0.042], [-L / 2, 0.036])]; ombreContact(c, a, 0.04, 0.55); remplir(c, a, CHENE); filet(c, v([-L * 0.44, -0.018], [e, -0.014]), eclaircir(CHENE, 0.4), 0.007); filet(c, v([0, 0], [e, 0]), '#3a2012', 0.01); contourEncre(c, a, { ep: 0.012, graine: g });
  filet(c, ovale(e + 0.04, 0, 0.034, 0.03, 1, 0, 0, 16), PALETTE.encre, 0.02, true); filet(c, ovale(e + 0.04, 0, 0.034, 0.03, 1, 0, 0, 16), '#8b94a2', 0.01, true); boule(c, -0.02, 0, 0.02, '#d9a93f', g); filet(c, v([e - 0.02, -0.028], [e + 0.014, 0.028]), '#d8c08a', 0.01); filet(c, v([e + 0.014, -0.028], [e - 0.02, 0.028]), '#d8c08a', 0.01);
}
function fleches(c: Ctx, L: number, g: number): void {
  for (let i = 0; i < 7; i++) { const y = (i - 3) * 0.015 + 0.004 * hacher(g, i); const d = 0.02 * hacher(g, i, 2); filet(c, v([-L / 2 + d, y], [L / 2 - 0.04, y]), PALETTE.encre, 0.014); filet(c, v([-L / 2 + d, y], [L / 2 - 0.04, y]), '#c99a5c', 0.008); polygoneEncre(c, v([L / 2 - 0.05 + d, y - 0.011], [L / 2 + d, y], [L / 2 - 0.05 + d, y + 0.011]), ACIER, { ep: 0.006 }); const p = v([-L / 2 + d, y - 0.016], [-L / 2 + d + 0.08, y - 0.005], [-L / 2 + d + 0.08, y + 0.005], [-L / 2 + d, y + 0.016]); polygoneEncre(c, p, i % 2 ? '#b8432f' : '#f0e8d4', { ep: 0.006 }); }
  const q = rectangleArrondi(0.02, 0, 0.05, 0.13, 0.012); ombreContact(c, q, 0.02, 0.5); polygoneEncre(c, q, CUIR, { ep: 0.01, graine: g });
}
function bouclier(c: Ctx, r: number, g: number): void {
  const t = ['#7a2f3a', '#2f5a86', '#4c6b3a', '#8a5a24'][g % 4]!; const q = ovale(0, 0, r, r, 1, 0, 0, 40); ombreContact(c, q, 0.05, 0.6); remplir(c, q, t);
  c.save(); tracer(c, q); c.clip(); for (const s of [0, 1]) remplir(c, [{ x: 0, y: 0 }, ...Array.from({ length: 9 }, (_, i) => ({ x: Math.cos(s * Math.PI + i * 0.1963) * r * 1.05, y: Math.sin(s * Math.PI + i * 0.1963) * r * 1.05 }))], '#e6d6ae'); for (let i = -3; i < 4; i++) filet(c, v([i * r * 0.28, -r], [i * r * 0.28, r]), alpha(PALETTE.encre, 0.28), 0.006); c.restore();
  bomber(c, q, 0.5); filet(c, ovale(0, 0, r * 0.93, r * 0.93, 1, 0, 0, 40), '#6d7280', r * 0.13, true); filet(c, ovale(-0.003, -0.004, r * 0.93, r * 0.93, 1, 0, 0, 40), '#c4cad4', r * 0.035, true); contourEncre(c, q, { ep: 0.013, graine: g });
  for (let i = 0; i < 10; i++) rivet(c, Math.cos(i * 0.628) * r * 0.93, Math.sin(i * 0.628) * r * 0.93, r * 0.045, '#e8ebf0'); boule(c, 0, 0, r * 0.26, ACIER, g);
}
function casque(c: Ctx, genre: number, g: number, k = 1): void {
  c.save(); c.scale(k, k); const t = ['#8a5a34', ACIER, '#dcb045'][genre]!;
  const bord = ovale(0, 0.006, 0.122, 0.134, g, 0.005, 0, 36); ombreContact(c, bord, 0.05, 0.6); if (genre) metal(c, bord, assombrir(t, 0.12), g, { ep: 0.014 }); else { remplir(c, bord, assombrir(t, 0.15)); contourEncre(c, bord, { ep: 0.014 }); }
  const d = ovale(0, -0.006, 0.096, 0.108, g, 0.005, 0, 34); ombreContact(c, d, 0.02, 0.5); if (genre) metal(c, d, t, g, { ep: 0.012 }); else { remplir(c, d, t); contourEncre(c, d, { ep: 0.012 }); } bomber(c, d, 0.6);
  for (const s of genre ? [0] : [-0.05, 0, 0.05]) { filet(c, v([s * 1.2, -0.1 + Math.abs(s) * 0.5], [s, 0.088 - Math.abs(s) * 0.5]), PALETTE.encre, 0.022); filet(c, v([s * 1.2, -0.1 + Math.abs(s) * 0.5], [s, 0.088 - Math.abs(s) * 0.5]), genre === 1 ? '#8b94a2' : genre ? '#fbe08a' : '#5f3a20', 0.012); }
  for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; rivet(c, Math.cos(a) * 0.109, 0.003 + Math.sin(a) * 0.121, 0.007, genre === 2 ? '#fff0b8' : '#d9dde4'); }
  if (genre === 2) for (let i = 0; i < 9; i++) { const q = ovale(0.012 * Math.sin(i * 2), -0.13 + i * 0.022, 0.032 - Math.abs(i - 4) * 0.003, 0.02, g + i, 0.12, 0.3 * Math.sin(i), 14); remplir(c, q, i % 2 ? '#b3242f' : '#d04a46'); filet(c, q, alpha(PALETTE.encre, 0.55), 0.006, true); }
  c.restore();
}
const TENUES = [{ corps: '#8a5a34', sombre: '#5f3a20', bord: '#c99a5c' }, { corps: ACIER, sombre: '#8b94a2', bord: '#7a2f3a' }, { corps: '#dcb045', sombre: '#a87a22', bord: '#27549a' }] as const;
function plastron(c: Ctx, genre: number): void {
  const t = TENUES[genre]!; const q = ovale(0, 0, 0.2, 0.132, 4, 0.01, 0, 36); ombreContact(c, q, 0.07, 0.6); if (genre) metal(c, q, t.corps, 3, { ep: 0.016 }); else { remplir(c, q, t.corps); contourEncre(c, q, { ep: 0.016 }); } bomber(c, q, 0.5);
  // Le dos et la poitrine se rejoignent par deux sangles ; le col est ouvert au milieu.
  for (const s of [-1, 1]) { const b = rectangleArrondi(s * 0.125, 0, 0.036, 0.19, 0.008, s * 0.1); polygoneEncre(c, b, t.sombre, { ep: 0.009 }); rivet(c, s * 0.125, 0.07, 0.008, '#f0d68a'); rivet(c, s * 0.125, -0.07, 0.008, '#f0d68a'); }
  filet(c, ovale(0, 0, 0.18, 0.113, 1, 0, 0, 34), t.bord, 0.012, true); if (!genre) for (let i = 0; i < 20; i++) rivet(c, Math.cos(i * 0.314) * 0.155, Math.sin(i * 0.314) * 0.092, 0.006, '#e6c98e'); else filet(c, v([0, 0.07], [0, 0.128]), alpha(PALETTE.encre, 0.55), 0.008);
  const col = ovale(0, 0, 0.068, 0.056, 1, 0, 0, 24); remplir(c, col, '#2a1a14'); ombreInterne(c, col, 0.03, 0.7); contourEncre(c, col, { ep: 0.011 }); if (genre === 2) lys(c, 0, 0.094, 0.032, '#fff0b8');
}
function bras(c: Ctx, genre: number): void {
  const t = TENUES[genre]!;
  for (const s of [-1, 1]) {
    const a = courbe(v([s * 0.235, 0.02], [s * 0.262, 0.11], [s * 0.225, 0.2]), 6); const r = ruban(a, 0.078); ombreContact(c, r, 0.05, 0.55); remplir(c, r, t.sombre); contourEncre(c, r, { ep: 0.013 }); filet(c, a.map((p) => ({ x: p.x - 0.014, y: p.y - 0.006 })), alpha('#ffffff', genre ? 0.5 : 0.22), 0.014);
    const main = ovale(s * 0.222, 0.215, 0.042, 0.046, 3, 0.04, 0, 18); polygoneEncre(c, main, genre ? t.corps : CUIR, { ep: 0.012 }); for (let i = -1; i < 2; i++) filet(c, v([s * 0.222 + i * 0.016, 0.222], [s * 0.222 + i * 0.018, 0.252]), alpha(PALETTE.encre, 0.7), 0.006);
    for (const [k, e] of [[1, 0], [0.72, -0.01], [0.44, -0.02]] as const) { const q = ovale(s * (0.215 + e), -0.01, 0.094 * k, 0.108 * k, 5, 0.01, s * 0.2, 28); ombreContact(c, q, 0.02, 0.5); if (genre) metal(c, q, eclaircir(t.corps, (1 - k) * 0.2), 4, { ep: 0.011 }); else { remplir(c, q, eclaircir(t.corps, (1 - k) * 0.25)); contourEncre(c, q, { ep: 0.011 }); } } rivet(c, s * 0.205, -0.01, 0.011, '#fbe6a6');
  }
}
function bottes(c: Ctx, genre: number): void {
  const t = TENUES[genre]!;
  for (const s of [-1, 1]) { const q = courbe([...v([s * 0.064 - 0.036, -0.1], [s * 0.064 - 0.04, 0.02], [s * 0.07 - 0.036, 0.1], [s * 0.074, 0.14], [s * 0.07 + 0.038, 0.1], [s * 0.064 + 0.04, 0.02], [s * 0.064 + 0.036, -0.1], [s * 0.064, -0.118], [s * 0.064 - 0.036, -0.1])], 5); ombreContact(c, q, 0.04, 0.6); remplir(c, q, t.corps); bomber(c, q, 0.6);
    for (const y of [0.03, 0.062, 0.094]) filet(c, v([s * 0.066 - 0.035, y + 0.006], [s * 0.068, y + 0.016], [s * 0.066 + 0.036, y + 0.006]), alpha(PALETTE.encre, genre ? 0.6 : 0.4), 0.007); contourEncre(c, q, { ep: 0.012 });
    const tige = ovale(s * 0.064, -0.062, 0.038, 0.044, 2, 0, 0, 22); polygoneEncre(c, tige, t.sombre, { ep: 0.011 }); const trou = ovale(s * 0.064, -0.062, 0.025, 0.03, 2, 0, 0, 20); remplir(c, trou, '#1c110c'); ombreInterne(c, trou, 0.012, 0.6); }
}
const outil = (c: Ctx, t: TypeOutil, q: QualiteOutil, g: number): void => { for (const o of creerOutil(t, q, { couche: 'meuble', graine: g, usure: 0.1 })) o.dessiner(c, env); };

// ---------- Les quatre présentoirs. ----------
/** L'armurier : trois mannequins sur leur estrade, les bottes devant. Quatre pièces chacun. */
function armurier(c: Ctx, n: number): void {
  const q = rectangle(0, 0.06, 2.1, 0.86); ombreContact(c, q, 0.14, 0.6); plateau(c, 0, 0.06, 2.1, 0.86, 5, '#b07a44', { graine: 4, usure: 0.3 });
  for (const s of [-1, 1]) { latte(c, s * 1.03, 0.06, 0.9, 0.08, '#8a5630', { angle: Math.PI / 2, graine: 6 + s, ep: 0.016, relief: 1 }); ferrure(c, s * 1.03, 0.43, 0.12, 0.09, { couleur: FER, graine: 2 }); ferrure(c, s * 1.03, -0.31, 0.12, 0.09, { couleur: FER, graine: 3 }); } contourEncre(c, q, { ep: 0.022, graine: 4 });
  for (let m = 0; m < 3; m++) poser(c, (m - 1) * 0.66, 0, 0, 1, () => {
    // La pièce se pose dans cet ordre : bottes, plastron, bras, casque.
    const k = Math.min(4, Math.max(0, n - m * 4));
    const tapis = rectangleArrondi(0, 0.06, 0.58, 0.74, 0.02); remplir(c, tapis, alpha(['#4c6b3a', '#7a2f3a', '#27549a'][m]!, 0.55)); filet(c, rectangleArrondi(0, 0.06, 0.54, 0.7, 0.02), '#d9b25a', 0.01, true);
    if (k > 0) poser(c, 0, 0.3, 0, 0.94, () => bottes(c, m));
    for (const a of [0, Math.PI / 2]) latte(c, 0, -0.09, 0.3, 0.05, '#7a4a2a', { angle: a + 0.785, graine: 3, ep: 0.012 });
    latte(c, 0, -0.09, 0.44, 0.06, '#9a6638', { graine: 7, ep: 0.014, arrondi: 0.025, relief: 1 });
    poser(c, 0, -0.09, 0, 1, () => { if (k > 1) plastron(c, m); if (k > 2) bras(c, m); boule(c, 0, 0, 0.05, '#c08a52', 3); if (k > 3) poser(c, 0, -0.004, 0, 1, () => casque(c, m, 3 + m)); });
  });
}
/** Une longueur qui descend vers le sol : vue du dessus elle est très courte, claire en haut, sombre en bas. */
const descend = (c: Ctx, x: number, y0: number, y1: number, l0: number, l1: number, t: string, g: number, pointe = false): void => {
  const q = pointe ? v([x - l0 / 2, y0], [x + l0 / 2, y0], [x + l1 / 2, y1 - 0.03 * Math.sign(y1 - y0)], [x, y1], [x - l1 / 2, y1 - 0.03 * Math.sign(y1 - y0)]) : v([x - l0 / 2, y0], [x + l0 / 2, y0], [x + l1 / 2, y1], [x - l1 / 2, y1]);
  ombreContact(c, q, 0.03, 0.5); const d = c.createLinearGradient(0, y0, 0, y1); d.addColorStop(0, eclaircir(t, 0.12)); d.addColorStop(0.35, t); d.addColorStop(1, assombrir(t, 0.62)); remplir(c, q, d); contourEncre(c, q, { ep: 0.011, graine: g });
};
/** Le dessus d'une arme ou d'un outil dressé : sa tête, vue par la tranche. `s` : de quel côté de la poutre. */
function dessus(c: Ctx, genre: string, x: number, s: number, g: number): void {
  const y = s * 0.088; const fer = [ACIER, '#8b94a2', '#d09a48'][g % 3]!;
  const plat = (q: Vec[], t = fer): void => { ombreContact(c, q, 0.035, 0.6); metal(c, q, t, g, { ep: 0.011, relief: 0.006 }); };
  if (genre === 'epee') { const or = g % 3 ? '#d9a93f' : '#8b94a2'; const q = rectangleArrondi(x, s * 0.135, 0.15, 0.026, 0.01); ombreContact(c, q, 0.03, 0.6); polygoneEncre(c, q, or, { ep: 0.01, graine: g }); for (const e of [-1, 1]) boule(c, x + e * 0.073, s * 0.135, 0.015, or, g); const m = rectangleArrondi(x, s * 0.108, 0.03, 0.05, 0.01); polygoneEncre(c, m, ['#27549a', CUIR, '#7a2f3a'][g % 3]!, { ep: 0.009 }); boule(c, x, s * 0.082, 0.027, or, g); boule(c, x, s * 0.082, 0.012, '#b3242f', g); }
  else if (genre === 'lance') { const q = v([x, y - 0.045], [x + 0.022, y], [x, y + 0.045], [x - 0.022, y]); ombreContact(c, q, 0.04, 0.6); remplir(c, q, '#7f8896'); remplir(c, v([x, y - 0.045], [x, y + 0.045], [x - 0.022, y]), '#f2f5f9'); filet(c, v([x, y - 0.045], [x, y + 0.045]), '#5f6775', 0.006); contourEncre(c, q, { ep: 0.011, graine: g }); }
  else if (genre === 'masse') { for (let i = 0; i < 8; i++) { const a = i * 0.785; polygoneEncre(c, v([x + Math.cos(a - 0.3) * 0.042, y + Math.sin(a - 0.3) * 0.042], [x + Math.cos(a) * 0.078, y + Math.sin(a) * 0.078], [x + Math.cos(a + 0.3) * 0.042, y + Math.sin(a + 0.3) * 0.042]), '#8b94a2', { ep: 0.008 }); } boule(c, x, y, 0.048, ACIER, g); }
  else if (genre === 'hache') { plat(v([x - 0.04, y - 0.022], [x + 0.03, y - 0.022], [x + 0.115, y - 0.004], [x + 0.115, y + 0.004], [x + 0.03, y + 0.022], [x - 0.04, y + 0.022])); filet(c, v([x + 0.1, y - 0.004], [x + 0.116, y]), '#ffffff', 0.007); polygoneEncre(c, ovale(x - 0.004, y, 0.018, 0.014, 1, 0, 0, 14), '#c99a5c', { ep: 0.008 }); }
  else if (genre === 'pioche') { const q = v([x - 0.14, y + s * 0.016], [x - 0.04, y - 0.022], [x + 0.04, y - 0.022], [x + 0.14, y + s * 0.016], [x + 0.04, y + 0.022], [x - 0.04, y + 0.022]); plat(q); polygoneEncre(c, ovale(x, y, 0.02, 0.016, 1, 0, 0, 14), '#c99a5c', { ep: 0.008 }); }
  else if (genre === 'marteau') { plat(rectangleArrondi(x, y, 0.15, 0.058, 0.008)); for (const e of [-1, 1]) polygoneEncre(c, rectangleArrondi(x + e * 0.065, y, 0.03, 0.07, 0.006), fer, { ep: 0.009 }); polygoneEncre(c, ovale(x, y, 0.02, 0.016, 1, 0, 0, 14), '#c99a5c', { ep: 0.008 }); }
  else { const q = ruban(courbe(v([x - 0.075, y + s * 0.022], [x, y - s * 0.008], [x + 0.075, y + s * 0.022]), 6), 0.024); plat(q); boule(c, x, y + s * 0.012, 0.018, '#c99a5c', g); }
}
/** Le râtelier double, en chevalet, vu du dessus : la poutre cache presque tout, les armes descendent de chaque côté, et l'ombre dit la hauteur. */
function ratelier(c: Ctx, n: number, quoi: string): void {
  const ARMES = ['epee', 'epee', 'hache', 'lance', 'lance', 'masse', 'epee', 'hache']; const OUTILS = ['pelle', 'hache', 'pelle', 'marteau', 'pioche', 'pelle', 'hache', 'marteau']; const de = (j: number): number => ((j % 4) - 1.5) * 0.225 + (j < 4 ? -0.5 : 0.5);
  // L'ombre portée du chevalet et des armes, loin sur le sol : il est haut d'un mètre.
  c.save(); c.filter = 'blur(3px)'; c.fillStyle = alpha('#1a1030', 0.34); tracer(c, v([-1.04, 0.05], [1.04, 0.05], [1.3, 0.56], [-0.78, 0.56])); c.fill(); c.restore();
  for (const s of [-1, 1]) { latte(c, 0, s * 0.27, 2.02, 0.05, '#6f4a2a', { graine: 4 + s, ep: 0.014 }); filet(c, v([-1, s * 0.27], [1, s * 0.27]), alpha('#1a0f14', 0.35), 0.05); }
  for (const x of [-1, 0, 1]) for (const s of [-1, 1]) descend(c, x, s * 0.05, s * 0.33, 0.115, 0.095, '#c89552', 3);
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? -1 : 1; const j = Math.floor(i / 2); const x = de(j); const genre = (quoi === 'outils' ? OUTILS : ARMES)[(j + (s < 0 ? 3 : 0)) % 8]!;
    if (genre === 'epee') { descend(c, x, s * 0.13, s * 0.285, 0.046, 0.03, '#aab2be', 5 + i, true); filet(c, v([x, s * 0.14], [x, s * 0.25]), '#5f6775', 0.007); } else descend(c, x, s * 0.09, s * (genre === 'marteau' ? 0.19 : 0.29), 0.032, 0.024, ['#a5703f', '#8a5a34', '#b07a44'][i % 3]!, 5 + i);
  }
  const p = rectangle(0, 0, 2.16, 0.12); ombreContact(c, p, 0.11, 0.65); latte(c, 0, 0, 2.16, 0.125, '#d0a058', { graine: 5, ep: 0.022, relief: 1, usure: 0.3 });
  // Les encoches de la poutre, vides ou prises.
  for (let j = 0; j < 8; j++) for (const s of [-1, 1]) { const q = ovale(de(j), s * 0.055, 0.03, 0.017, 1, 0, 0, 16); remplir(c, q, '#3a2012'); filet(c, q, PALETTE.encre, 0.008, true); }
  for (let i = 0; i < n; i++) { const s = i % 2 ? -1 : 1; const j = Math.floor(i / 2); dessus(c, (quoi === 'outils' ? OUTILS : ARMES)[(j + (s < 0 ? 3 : 0)) % 8]!, de(j), s, 7 + i); }
  for (const x of [-1, 0, 1]) { const q = rectangleArrondi(x, 0, 0.14, 0.17, 0.015); ombreContact(c, q, 0.05, 0.6); polygoneEncre(c, q, '#e0b670', { ep: 0.016, graine: 4 }); filet(c, rectangleArrondi(x, 0, 0.1, 0.13, 0.01), alpha('#8a5630', 0.5), 0.007, true); rivet(c, x, 0, 0.022, '#5f8f9a'); }
}
/** La table de présentation. Dix objets, des armes ou des marchandises. */
function table(c: Ctx, n: number, quoi: string): void {
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const q = rectangle(s * 0.82, e * 0.47, 0.12, 0.1); ombreContact(c, q, 0.07, 0.55); latte(c, s * 0.82, e * 0.47, 0.13, 0.1, '#8a5630', { graine: 3, ep: 0.015 }); }
  const q = rectangle(0, 0, 2, 0.94); ombreContact(c, q, 0.15, 0.6); plateau(c, 0, 0, 2, 0.94, 5, '#b9834a', { graine: 9, usure: 0.35 });
  for (const s of [-1, 1]) { latte(c, s * 0.955, 0, 0.94, 0.09, '#d0a058', { angle: Math.PI / 2, graine: 5 + s, ep: 0.017, relief: 1 }); for (const y of [-0.34, 0, 0.34]) rivet(c, s * 0.955, y, 0.014, '#5f8f9a'); } contourEncre(c, q, { ep: 0.024, graine: 4 });
  if (quoi === 'armes') {
    const A: (() => void)[] = [
      () => poser(c, -0.4, -0.37, 0.02, 1, () => arc(c, 0.96, 3)), () => poser(c, -0.4, -0.15, -0.02, 1, () => arc(c, 0.96, 5, '#6f4a2a')),
      () => poser(c, 0.32, -0.1, HAUT + 0.04, 1, () => arbalete(c, 0.6, 3)), () => poser(c, 0.72, -0.1, HAUT - 0.03, 1, () => arbalete(c, 0.6, 7)),
      () => poser(c, -0.42, 0.14, 0.01, 1, () => epee(c, 0.92, 3)), () => poser(c, -0.42, 0.26, Math.PI - 0.01, 1, () => epee(c, 0.92, 5, '#8b94a2', '#27549a')),
      () => poser(c, -0.68, 0.385, 0.04, 1, () => epee(c, 0.38, 3, '#d9a93f', '#7a2f3a')), () => poser(c, -0.2, 0.385, -0.03, 1, () => epee(c, 0.38, 6, '#8b94a2')),
      () => poser(c, 0.3, 0.33, 0.03, 1, () => fleches(c, 0.46, 3)), () => poser(c, 0.72, 0.33, 0, 1, () => bouclier(c, 0.118, 4)),
    ]; for (const f of A.slice(0, n)) f();
  } else {
    const M: (() => void)[] = [
      () => poser(c, -0.68, -0.22, 0, 1, () => fromage(c, 0, 0, 0.14, '#e8c468', 3, true)), () => { for (const i of [0, 1, 2]) rouleau(c, -0.38 + i * 0.11, -0.22, 0.34, 0.1, ['#7a2f3a', '#3f6a8a', '#5d7a45'][i]!, '#d9a93f', true, 3 + i); },
      () => { for (const [x, y, r] of [[0.1, -0.26, 0.095], [0.24, -0.13, 0.07]] as const) porcelaine(c, x, y, r, '#f0ebdc', '#3f6a9a', 4); }, () => { for (let i = 0; i < 6; i++) flacon(c, 0.44 + (i % 3) * 0.1, -0.28 + Math.floor(i / 3) * 0.13, 0.04, ['#7ab0a0', '#b86a7a', '#c9a24a'][i % 3]!, '#d9a93f', i); },
      () => poser(c, 0.82, -0.2, HAUT, 0.9, () => epee(c, 0.42, 4)), () => { for (const [x, y] of [[-0.76, 0.16], [-0.58, 0.2], [-0.68, 0.33]] as const) { const p = ovale(x, y, 0.09, 0.08, 4, 0.05, 0, 24); ombreContact(c, p, 0.04, 0.6); remplir(c, p, '#b87a3a'); bomber(c, p, 0.7); for (const e of [-0.03, 0, 0.03]) filet(c, v([x - 0.035, y + e - 0.01], [x + 0.035, y + e + 0.01]), '#f0d8a4', 0.012); contourEncre(c, p, { ep: 0.012 }); } },
      () => poser(c, -0.26, 0.24, 0, 1, () => bottes(c, 0)), () => poser(c, 0.13, 0.24, 0, 0.9, () => casque(c, 1, 4)),
      () => poser(c, 0.46, 0.24, 0, 1, () => bouclier(c, 0.14, 1)), () => poser(c, 0.79, 0.24, 0.2, 1, () => fleches(c, 0.24, 2)),
    ]; for (const f of M.slice(0, n)) f();
  }
}
/** Le présentoir à outils : un panneau en pente, des chevilles, et un rebord pour les petits. */
function presentoir(c: Ctx, n: number): void {
  const q = rectangle(0, 0, 2.1, 1.04); ombreContact(c, q, 0.15, 0.6); plateau(c, 0, -0.14, 2.1, 0.76, 5, '#8a5630', { graine: 5, usure: 0.3 }); const g0 = c.createLinearGradient(0, -0.52, 0, 0.24); g0.addColorStop(0, alpha('#ffe9b8', 0.2)); g0.addColorStop(1, alpha('#1a0f14', 0.3)); remplir(c, rectangle(0, -0.14, 2.1, 0.76), g0);
  const bac = rectangle(0, 0.36, 2.1, 0.3); plateau(c, 0, 0.36, 2.1, 0.3, 2, '#6f4426', { graine: 8 }); ombreInterne(c, bac, 0.06, 0.55);
  const GRANDS: readonly (readonly [TypeOutil, QualiteOutil, number])[] = [['hache', 'fer', 0.72], ['pelle', 'fer', 0.56], ['pioche', 'acier', 0.64], ['hache', 'bronze', 0.72], ['pelle', 'acier', 0.56], ['faux', 'fer', 0.47]];
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.335 - (i === 5 ? 0.09 : 0); if (i < n) { const [t, k, e] = GRANDS[i]!; poser(c, x + 0.03, -0.14, HAUT, e, () => { c.globalAlpha = 0.25; c.filter = 'brightness(0)'; outil(c, t, k, i); }); poser(c, x, -0.16, HAUT, e, () => outil(c, t, k, i)); } }
  latte(c, 0, -0.5, 2.1, 0.08, '#c89552', { graine: 3, ep: 0.018, relief: 1 }); latte(c, 0, 0.22, 2.1, 0.05, '#c89552', { graine: 4, ep: 0.015, relief: 1 });
  for (let i = 6; i < n; i++) { const x = (i - 8.5) * 0.335; poser(c, x, 0.36, (i % 2 ? 0 : Math.PI) + 0.06 * (i % 3), i % 3 === 2 ? 0.46 : 0.66, () => outil(c, i % 3 === 2 ? 'collet' : 'marteau', i % 3 ? 'acier' : 'fer', i)); }
  latte(c, 0, 0.5, 2.1, 0.07, '#c89552', { graine: 6, ep: 0.018, relief: 1 }); for (const s of [-1, 1]) { latte(c, s * 1.02, 0, 1.04, 0.08, '#b07a44', { angle: Math.PI / 2, graine: 7 + s, ep: 0.018, relief: 1 }); for (const y of [-0.47, 0.22, 0.47]) ferrure(c, s * 1.02, y, 0.09, 0.08, { couleur: FER, graine: 4 }); } contourEncre(c, q, { ep: 0.024, graine: 3 });
}

// ---------- Les rangements pleins : la maie, la caisse, la table à fromages. ----------
/** La maie ouverte : le grain monte, en dunes, et laisse sa marque sur le bois. */
function maie(c: Ctx, n: number, quoi: string): void {
  const part = n / 80; const t = quoi === 'riz' ? '#ece2c6' : quoi === 'farine' ? '#f3ecdc' : '#f0c566'; const q = rectangle(0, 0, 1.6, 0.7);
  const dos = rectangle(0, -0.43, 1.56, 0.13); ombreContact(c, dos, 0.1, 0.5); plateau(c, 0, -0.43, 1.56, 0.13, 2, '#8a5630', { graine: 8 }); for (const x of [-0.55, 0.55]) ferrure(c, x, -0.39, 0.2, 0.045, { angle: Math.PI / 2, couleur: FER, graine: 4 });
  ombreContact(c, q, 0.14, 0.6); const d = rectangle(0, 0, 1.44, 0.54); remplir(c, q, assombrir(CHENE, 0.3)); remplir(c, d, assombrir(CHENE, 0.55));
  // Quatre parois qui descendent vers un fond plus petit.
  const F = rectangle(0, 0, 1.2, 0.34); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; remplir(c, [d[i]!, d[k]!, F[k]!, F[i]!], assombrir(CHENE, [0.62, 0.4, 0.3, 0.52][i]!)); filet(c, [d[i]!, F[i]!], alpha(PALETTE.encre, 0.7), 0.01); } plateau(c, 0, 0, 1.2, 0.34, 3, assombrir(CHENE, 0.45), { graine: 3 }); ombreInterne(c, F, 0.06, 0.6);
  for (let i = 1; i < 4; i++) { const z = rectangle(0, 0, 1.2 + 0.06 * i, 0.34 + 0.05 * i); filet(c, z, alpha('#d9a870', 0.35), 0.007, true); }
  if (n) {
    const [l, h] = [0.5 + 0.9 * Math.min(1, part * 1.6) * (0.78 + 0.22 * part) + 0.03, 0.2 + 0.31 * Math.min(1, part * 1.6) * (0.75 + 0.25 * part)]; const z = onduler(rectangleArrondi(0, 0, l, h, 0.08), 0.02 * (1.2 - part), 5); c.save(); tracer(c, d); c.clip(); ombreContact(c, z, 0.03, 0.5);
    if (quoi === 'farine') { remplir(c, z, t); for (let i = 0; i < 90; i++) remplir(c, ovale((hacher(i, 1) - 0.5) * l * 1.1, (hacher(i, 2) - 0.5) * h * 1.1, 0.006, 0.005, 1, 0, 0, 6), alpha('#fffaf0', 0.7)); } else grain(c, z, t, 5);
    // Trois dunes, éclairées d'en haut à gauche, creusées à droite par la pelle.
    c.save(); tracer(c, z); c.clip();
    for (const [x, y, r, e] of [[-0.3, -0.02, 0.34, 0.9], [0.08, 0.05, 0.28, 0.7], [0.36, -0.05, 0.22, 0.6]] as const) { const [X, Y, R] = [x * l * 0.75, y * h * 2, r * (0.45 + 0.55 * part)]; const g = c.createRadialGradient(X - R * 0.4, Y - R * 0.35, 0, X, Y, R); g.addColorStop(0, alpha('#fffbe0', 0.62 * e)); g.addColorStop(0.5, alpha(t, 0)); g.addColorStop(0.85, alpha('#4a2c10', 0.4 * e)); g.addColorStop(1, alpha('#4a2c10', 0)); c.fillStyle = g; c.fillRect(X - R, Y - R, 2 * R, 2 * R); }
    c.restore(); filet(c, z, alpha(assombrir(t, 0.55), 0.8), 0.009, true);
    poser(c, 0.38 * l, 0.01, -0.5, 1, () => { const p = courbe(v([-0.1, -0.06], [0.04, -0.06], [0.1, 0], [0.04, 0.06], [-0.1, 0.06], [-0.1, -0.06]), 4); ombreContact(c, p, 0.04, 0.6); remplir(c, p, '#c89552'); const i = ovale(-0.03, 0, 0.055, 0.04, 2, 0.05, 0, 18); if (quoi === 'farine') remplir(c, i, '#fbf6ea'); else grain(c, i, eclaircir(t, 0.1), 3); contourEncre(c, p, { ep: 0.012 }); latte(c, 0.17, 0, 0.15, 0.032, '#a5703f', { graine: 2, ep: 0.01, arrondi: 0.014 }); });
    c.restore();
  }
  ombreInterne(c, d, 0.07 + 0.05 * (1 - part), 0.6); contourEncre(c, d, { ep: 0.013, graine: 2 });
  for (const s of [-1, 1]) { latte(c, 0, s * 0.31, 1.6, 0.085, '#b9834a', { graine: 4 + s, ep: 0.018, relief: 1, usure: 0.3 }); latte(c, s * 0.76, 0, 0.7, 0.085, '#c89552', { angle: Math.PI / 2, graine: 7 + s, ep: 0.018, relief: 1 }); for (const e of [-1, 1]) ferrure(c, s * 0.755, e * 0.305, 0.13, 0.08, { couleur: FER, graine: 3 }); } contourEncre(c, q, { ep: 0.025, graine: 3 });
  // Quelques grains tombés devant.
  if (quoi !== 'farine') for (let i = 0; i < 16; i++) remplir(c, ovale((hacher(i, 11) - 0.3) * 0.9, 0.38 + 0.09 * hacher(i, 12), 0.011, 0.006, 1, 0, hacher(i, 13) * 3, 8), i % 2 ? t : assombrir(t, 0.2));
}
function vivre(c: Ctx, quoi: string, i: number): void {
  if (quoi === 'pains') { const q = i % 2 ? ovale(0, 0, 0.075, 0.072, i, 0.05, 0, 24) : rectangleArrondi(0, 0, 0.19, 0.085, 0.04); ombreContact(c, q, 0.03, 0.6); remplir(c, q, ['#b87a3a', '#c88c48', '#a5672e'][i % 3]!); bomber(c, q, 0.7); for (const e of [-0.04, 0, 0.04]) filet(c, v([e - 0.014, -0.024], [e + 0.014, 0.024]), '#f3ddb0', 0.011); contourEncre(c, q, { ep: 0.012, graine: i }); return; }
  if (quoi === 'oeufs') { const q = ovale(0, 0, 0.042, 0.031, i, 0.02, 0, 20); ombreContact(c, q, 0.022, 0.6); remplir(c, q, ['#f3e4cc', '#e2bd92', '#faf3e6'][i % 3]!); bomber(c, q, 0.65); remplir(c, ovale(-0.013, -0.01, 0.01, 0.006, 1, 0, 0, 8), alpha('#ffffff', 0.7)); contourEncre(c, q, { ep: 0.009, graine: i }); return; }
  if (i % 3 === 0) { const q = ovale(0, 0, 0.078, 0.076, i, 0.06, 0, 28); ombreContact(c, q, 0.035, 0.6); remplir(c, q, '#6f9a45'); for (const k of [0.84, 0.62, 0.4]) { const f = ovale(0, 0, 0.076 * k, 0.074 * k, i + k * 10, 0.13, k * 4, 22); remplir(c, f, melanger('#d2e29a', '#7fa850', k)); filet(c, f, alpha('#35561f', 0.7), 0.006, true); } for (let j = 0; j < 6; j++) filet(c, v([0, 0], [Math.cos(j * 1.05) * 0.066, Math.sin(j * 1.05) * 0.066]), alpha('#eaf3cb', 0.55), 0.005); contourEncre(c, q, { ep: 0.011, graine: i }); }
  else if (i % 3 === 1) { for (const s of [-1, 1, 0]) { const a = courbe(v([-0.1, s * 0.03 - 0.022], [0.02, s * 0.03 - 0.016], [0.11, s * 0.036], [0.02, s * 0.03 + 0.016], [-0.1, s * 0.03 + 0.022], [-0.1, s * 0.03 - 0.022]), 4); ombreContact(c, a, 0.02, 0.55); remplir(c, a, s ? '#d9742a' : '#e8873a'); for (let j = 0; j < 4; j++) filet(c, v([-0.07 + j * 0.035, s * 0.03 - 0.012], [-0.065 + j * 0.035, s * 0.03 - 0.002]), alpha('#8a3f10', 0.6), 0.005); contourEncre(c, a, { ep: 0.009, graine: i }); for (const e of [-0.014, 0, 0.014]) filet(c, v([-0.1, s * 0.03], [-0.15, s * 0.034 + e]), '#4f7f35', 0.01); } }
  else { const q = ovale(0, 0, 0.058, 0.056, i, 0.05, 0, 24); ombreContact(c, q, 0.03, 0.6); remplir(c, q, '#e9dccb'); remplir(c, ovale(-0.012, 0, 0.04, 0.045, i, 0.06, 0, 18), alpha('#a3406e', 0.75)); bomber(c, q, 0.6); contourEncre(c, q, { ep: 0.011, graine: i }); for (const e of [-0.5, 0, 0.5]) { const f = ruban(courbe(v([-0.04, 0], [-0.085, e * 0.06], [-0.13, e * 0.12]), 4), 0.02); polygoneEncre(c, f, '#5f9040', { ep: 0.006 }); } }
}
/** La caisse : quarante places, en quatre couches qui montent vers le bord. */
function caisse(c: Ctx, n: number, quoi: string): void {
  const q = rectangle(0, 0, 0.9, 0.7); ombreContact(c, q, 0.13, 0.6); const d = rectangle(0, 0, 0.78, 0.58); plateau(c, 0, 0, 0.78, 0.58, 5, assombrir(CHENE, 0.45), { graine: 6 }); ombreInterne(c, d, 0.1, 0.6); c.save(); tracer(c, d); c.clip();
  if (n) paille(c, onduler(rectangleArrondi(0, 0, 0.5 + 0.28 * Math.min(1, n / 10), 0.36 + 0.22 * Math.min(1, n / 10), 0.08), 0.03, 3), { graine: 3, teinte: '#d8b45a', desordre: 0.9 });
  const k = quoi === 'oeufs' ? 1.45 : 1.1;
  for (let e = 0; e * 10 < n; e++) { if (e) remplir(c, d, alpha('#1a0f0c', 0.2)); for (let j = 0; j < 10 && e * 10 + j < n; j++) { const i = e * 10 + j; const [u, w] = [j < 7 ? j % 4 : j - 7, j < 4 ? 0 : j < 7 ? 1 : 2]; const x = (w === 1 ? (u - 1) * 0.215 : j >= 7 ? (u - 1) * 0.235 : (u - 1.5) * 0.19) + (e % 2 ? 0.05 : -0.04) + (hacher(i, 5) - 0.5) * 0.03; const y = (w - 1) * 0.18 + (e % 2 ? -0.03 : 0.02) + (hacher(i, 6) - 0.5) * 0.03; poser(c, Math.max(-0.3, Math.min(0.31, x)), y, (hacher(i, 8) - 0.5) * 2, k * (0.88 + 0.06 * e), () => vivre(c, quoi, i * 7 + e)); } }
  ombreInterne(c, d, 0.05 + 0.05 * (1 - n / 40), 0.55); c.restore(); contourEncre(c, d, { ep: 0.013, graine: 2 });
  for (const s of [-1, 1]) { latte(c, 0, s * 0.32, 0.9, 0.065, '#b9834a', { graine: 4 + s, ep: 0.017, relief: 1, usure: 0.4 }); latte(c, s * 0.42, 0, 0.7, 0.065, '#c89552', { angle: Math.PI / 2, graine: 7 + s, ep: 0.017, relief: 1 }); for (const e of [-1, 1]) { ferrure(c, s * 0.41, e * 0.318, 0.1, 0.062, { couleur: FER, graine: 3 }); } const a = courbe(v([s * 0.45, -0.1], [s * 0.5, -0.06], [s * 0.5, 0.06], [s * 0.45, 0.1]), 5); filet(c, a, PALETTE.encre, 0.032); filet(c, a, '#c9a873', 0.018); } contourEncre(c, q, { ep: 0.024, graine: 3 });
}
/** La table à claies : trente meules en trois étages, chacune avec sa croûte. */
function fromages(c: Ctx, n: number): void {
  const q = rectangle(0, 0, 1.64, 0.72); ombreContact(c, q, 0.14, 0.6); remplir(c, q, '#3a2012'); for (let i = 0; i < 17; i++) latte(c, -0.72 + i * 0.09, 0, 0.66, 0.05, i % 2 ? '#a5703f' : '#b07a44', { angle: Math.PI / 2, graine: i, ep: 0.011 });
  for (const s of [-1, 1]) { latte(c, 0, s * 0.33, 1.64, 0.06, '#c89552', { graine: 4 + s, ep: 0.016, relief: 1 }); latte(c, s * 0.79, 0, 0.72, 0.06, '#c89552', { angle: Math.PI / 2, graine: 7 + s, ep: 0.016, relief: 1 }); for (const e of [-1, 1]) ferrure(c, s * 0.78, e * 0.328, 0.09, 0.058, { couleur: FER, graine: 3 }); } contourEncre(c, q, { ep: 0.024, graine: 3 });
  const P = [[6, 0], [5, 1], [4, 2]].flatMap(([m, e]) => Array.from({ length: m! * 2 }, (_, i) => ({ x: ((i % m!) - (m! - 1) / 2) * 0.245, y: (i < m! ? -0.135 : 0.135) - e! * 0.018, e: e! })));
  P.slice(0, n).forEach((p, i) => { const t = ['#e8c468', '#f2e4b8', '#d9a24a', '#c96a3a', '#efe9dc'][Math.floor(hacher(i, 21) * 5)]!; const r = 0.112 + 0.008 * hacher(i, 22); const tour = ovale(p.x, p.y, r, r, i, 0.02, 0, 32); ombreContact(c, tour, 0.05 + p.e * 0.02, 0.6); remplir(c, tour, assombrir(t, 0.28)); poser(c, p.x - 0.005, p.y - 0.009, hacher(i, 23) * 6, 1, () => { fromage(c, 0, 0, r * 0.9, t, i, i % 7 === 3); if (t === '#efe9dc') for (let j = 0; j < 12; j++) remplir(c, ovale((hacher(i, j, 1) - 0.5) * r * 1.2, (hacher(i, j, 2) - 0.5) * r * 1.2, 0.01, 0.007, j, 0.1, j, 8), alpha('#5f7a8a', 0.6)); else { for (let j = -2; j < 3; j++) filet(c, v([-r * 0.55, j * r * 0.22], [r * 0.55, j * r * 0.22 + 0.006]), alpha(assombrir(t, 0.4), 0.3), 0.006); } }); contourEncre(c, tour, { ep: 0.013, graine: i }); });
}

export interface Garni { nom: string; dit: string; places: number; pas?: number; de: string; choix?: readonly (readonly [string, string])[]; dessiner: (c: Ctx, n: number, quoi: string) => void }
export const RANGES: readonly Garni[] = [
  { nom: 'Maie', places: 80, pas: 4, de: 'mesures', dit: 'La maie à grain du jeu, ouverte : 1,60 m de long.', choix: [['ble', 'Blé'], ['riz', 'Riz'], ['farine', 'Farine']], dessiner: maie },
  { nom: 'Caisse', places: 40, de: 'morceaux', dit: 'Une caisse de 90 cm, remplie en quatre couches.', choix: [['legumes', 'Légumes'], ['pains', 'Pains'], ['oeufs', 'Œufs']], dessiner: caisse },
  { nom: 'Fromages', places: 30, de: 'meules', dit: 'Une table à claies de 1,60 m, trois étages de meules.', dessiner: (c, n) => fromages(c, n) },
];
export const PRESENTOIRS: readonly Garni[] = [
  { nom: 'Outils', places: 12, de: 'outils', dit: 'Un comptoir de 2,10 m : les outils y sont couchés, les petits devant.', dessiner: (c, n) => presentoir(c, n) },
  { nom: 'Armurier', places: 12, de: 'pièces', dit: 'Trois mannequins : cuir, acier et doré. Bottes, plastron, bras, casque.', dessiner: (c, n) => armurier(c, n) },
  { nom: 'Table', places: 10, de: 'objets', dit: 'Une table de 2 m pour tout poser à plat.', choix: [['armes', 'Armes'], ['marchandises', 'Marchandises']], dessiner: table },
  { nom: 'Râtelier', places: 16, de: 'places prises', dit: 'Un chevalet de 2,10 m, garni des deux côtés, vu du dessus.', choix: [['armes', 'Armes'], ['outils', 'Outils']], dessiner: ratelier },
];
