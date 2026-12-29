import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, rectangle as R } from '../formes';
import { filet, latte } from '../meubles/outils';
import { bosse, herbes } from '../mobilier/outils';
import { PALETTE, alpha } from '../palette';
import { tissu } from '../textures';
import { biseau, ombreContact, ombreSuspendue, ombreVolume, placer } from '../volume';

/** Les huit blasons et le fanion planté, tels que la planche 8 les montre (docs/croquis-chapitre-5/08). */
type Ctx = CanvasRenderingContext2D;
const P = (x: number, y: number): Vec => ({ x, y });
export const C = { gueules: '#a8322a', azur: '#2d5490', sinople: '#3a7048', or: '#dfae3e', argent: '#efe6d0', sable: '#352c34', pourpre: '#693f78', tenne: '#b8662e' } as const;
/** Un blason se peint dans un carré de 1 × 1.2 (x de -0.5 à 0.5, y de 0 à 1.2). */
export interface Blason { nom: string; sous: string; fond: string; second: string; peindre: (c: Ctx) => void }
const f = (c: Ctx, p: Vec[], t: string): void => { remplir(c, p, t); filet(c, p, alpha(PALETTE.encre, 0.55), 0.018, true); };
const etoile = (x: number, y: number, r: number): Vec[] => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? r * 0.42 : r; return P(x + Math.cos(a) * k, y + Math.sin(a) * k); });
export const BLASONS: Blason[] = [
  { nom: 'La Bande', sous: 'bleu, bande or', fond: C.azur, second: C.or, peindre: (c) => f(c, [P(-0.5, 0), P(-0.5, 0.34), P(0.5, 1.2), P(0.5, 0.86)], C.or) },
  { nom: 'Le Pal', sous: 'vert et crème', fond: C.sinople, second: C.argent, peindre: (c) => f(c, R(0, 0.6, 0.32, 1.3), C.argent) },
  { nom: 'Le Chevron', sous: 'rouge, chevron or', fond: C.gueules, second: C.or, peindre: (c) => f(c, [P(-0.52, 0.86), P(0, 0.3), P(0.52, 0.86), P(0.52, 1.14), P(0, 0.58), P(-0.52, 1.14)], C.or) },
  { nom: 'L’Écartelé', sous: 'noir et crème', fond: C.argent, second: C.sable, peindre: (c) => { f(c, R(-0.25, 0.28, 0.5, 0.56), C.sable); f(c, R(0.25, 0.86, 0.5, 0.6), C.sable); } },
  { nom: 'Les Trois Besants', sous: 'violet, disques or', fond: C.pourpre, second: C.or, peindre: (c) => { for (const [x, y] of [[-0.23, 0.3], [0.23, 0.3], [0, 0.72]] as const) f(c, ovale(x, y, 0.145, 0.145, 1, 0, 0, 26), C.or); } },
  { nom: 'L’Étoile', sous: 'orangé, étoile crème', fond: C.tenne, second: C.argent, peindre: (c) => f(c, etoile(0, 0.5, 0.36), C.argent) },
  { nom: 'La Tour', sous: 'crème, tour rouge', fond: C.argent, second: C.gueules, peindre: (c) => { f(c, [P(-0.24, 0.94), P(-0.24, 0.42), P(-0.31, 0.42), P(-0.31, 0.2), P(-0.18, 0.2), P(-0.18, 0.3), P(-0.07, 0.3), P(-0.07, 0.2), P(0.07, 0.2), P(0.07, 0.3), P(0.18, 0.3), P(0.18, 0.2), P(0.31, 0.2), P(0.31, 0.42), P(0.24, 0.42), P(0.24, 0.94)], C.gueules); remplir(c, [P(-0.08, 0.94), P(-0.08, 0.72), P(0, 0.62), P(0.08, 0.72), P(0.08, 0.94)], C.sable); } },
  { nom: 'La Gerbe', sous: 'vert, gerbe or', fond: C.sinople, second: C.or, peindre: (c) => { for (let i = 0; i < 7; i++) { const k = (i - 3) / 3; const q = courbe([P(k * 0.16, 1.0), P(k * 0.05, 0.68), P(k * 0.2, 0.42), P(k * 0.34, 0.24)], 6); filet(c, q, PALETTE.encre, 0.062); filet(c, q, C.or, 0.04); f(c, ovale(k * 0.35, 0.21, 0.052, 0.095, 1, 0, k * 0.6, 14), '#f0c65c'); } f(c, R(0, 0.68, 0.24, 0.085), C.gueules); } },
];
/** Étoffe aux armes : `forme` en coordonnées de blason. */
function toile(c: Ctx, b: Blason, forme: Vec[], g: number, galon = true): void {
  ombreContact(c, forme, 0.06, 0.4); tissu(c, forme, { teinte: b.fond, graine: g }); c.save(); tracer(c, forme); c.clip(); b.peindre(c);
  for (const [x, w, a] of [[-0.28, 0.07, 0.16], [0.02, 0.09, 0.13], [0.34, 0.07, 0.18]] as const) filet(c, courbe([P(x, 0), P(x + 0.04, 0.5), P(x - 0.02, 1.2)], 6), alpha(PALETTE.fondOmbre, a), w); filet(c, courbe([P(-0.15, 0), P(-0.12, 0.6), P(-0.16, 1.2)], 6), alpha(PALETTE.jour, 0.2), 0.06); c.restore();
  if (galon) filet(c, forme.map((p) => P(p.x * 0.93, 0.6 + (p.y - 0.6) * 0.95)), alpha('#f3dfa0', 0.75), 0.022, true); biseau(c, forme, 0.03, 0.6); contourEncre(c, forme, { ep: 0.034, graine: g });
}
const QUEUE = [P(-0.5, 0), P(0.5, 0), P(0.49, 0.6), P(0.5, 1.2), P(0.02, 0.95), P(-0.5, 1.2), P(-0.49, 0.6)];
/** Fanion planté : hampe au centre, traverse, étoffe qui tombe vers le bas de l'écran. */
export const fanion = (b: Blason, x: number, y: number, e = 1, g = 1): ObjetScene[] => [
  placer({ couche: 'exterieurBas', dessiner(c) { herbes(c, ovale(0, 1.42, 0.12, 0.08), g, 0.9); for (let i = 0; i < 6; i++) bosse(c, ovale(Math.cos(i * 1.05) * 0.11, 1.42 + Math.sin(i * 1.05) * 0.07, 0.05, 0.04, i, 0.1), PALETTE.pierre, g + i, { ep: 0.018 }); latte(c, 0, 0.62, 1.6, 0.075, '#8a5f3a', { angle: Math.PI / 2, ep: 0.026, relief: 1 }); }, dessinerOmbre(c, v) { ombreVolume(c, ovale(0, 1.4, 0.05, 0.05), 1.4, v); ombreSuspendue(c, QUEUE, 0.6, v); } }, x, y, 0, e),
  placer({ couche: 'exterieurHaut', dessiner(c) { toile(c, b, QUEUE, g); latte(c, 0, -0.02, 1.18, 0.075, '#8a5f3a', { graine: g, ep: 0.026, relief: 1 }); for (const s of [-1, 1]) bosse(c, ovale(s * 0.6, -0.02, 0.05, 0.05), '#e2b03c', g, { ep: 0.018 }); bosse(c, ovale(0, -0.2, 0.07, 0.085), '#e2b03c', g, { ep: 0.02 }); } }, x, y, 0, e)];

/** Les couleurs du joueur : deux teintes, quatre dessins. */
export const fanionDe = (a: string, b: string, dessin: string): Blason => ({
  nom: 'Tes couleurs', sous: '', fond: a, second: b,
  peindre: (c) => {
    if (dessin === 'moities') f(c, R(0.26, 0.6, 0.52, 1.3), b);
    else if (dessin === 'bandes') for (const y of [0.3, 0.78]) f(c, R(0, y, 1.1, 0.22), b);
    else if (dessin === 'croix') { f(c, R(0, 0.6, 0.2, 1.3), b); f(c, R(0, 0.44, 1.1, 0.2), b); }
  },
});
