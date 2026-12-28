import type { Climat } from '../../carte/contrat';
import { hacher } from '../alea';
import { type Ctx, cerner, effile, pelage, pois, symetrique, trait, v } from '../attelage/pinceaux';
import type { Env, ObjetScene, Vec } from '../contrat';
import { tracer } from '../encre';
import { boite, courbe, ovale } from '../formes';
import { type PoseAnimal, POSE_REPOS } from '../nature/deplacement';
import { dans } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreSuspendue, ombreVolume, placer } from '../volume';

/**
 * Les volailles, vues du dessus, à leur vraie taille : poules de trois robes, coq, poussins, oies et oisons. Ce sont, trait pour trait, celles de la planche
 * que le créateur a approuvée (`docs/croquis-chapitre-5/01-betes-elevage.jpg`). Même trait et même lumière que l'âne et le cerf.
 * Dessinées dans un carré d'un mètre, le bec vers la droite ; `longueur` les met à l'échelle.
 */
type Dessin = (c: Ctx, env: Env, p: PoseAnimal, g: number, ep: number, robe: string | undefined) => void;

const plein = (c: Ctx, f: readonly Vec[], t: string): void => { tracer(c, f); c.fillStyle = t; c.fill(); };
const dedansDe = (c: Ctx, f: readonly Vec[], q: () => void): void => { c.save(); tracer(c, f); c.clip(); q(); c.restore(); };
const mir = (f: readonly (readonly [number, number])[], s: number): Vec[] => f.map(([x, y]) => ({ x, y: y * s }));
/** Poil fin et serré, couché de la tête vers la croupe, de plusieurs couleurs mêlées : le vrai pelage « agouti ». */
function poils(c: Ctx, f: readonly Vec[], n: number, long: number, ep: number, teintes: readonly (readonly [string, number])[], g: number, ouvre = 1.1): void {
  const b = boite(f); const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  dedansDe(c, f, () => { c.lineCap = 'round'; teintes.forEach(([t, a], k) => { c.strokeStyle = alpha(t, a); c.lineWidth = ep; c.beginPath();
    for (let i = 0; i < n; i++) { const x = b.x0 + hacher(g, i, k * 7 + 200) * l; const y = b.y0 + hacher(g, i, k * 7 + 201) * h; const e = ((y - (b.y0 + b.y1) / 2) / h) * ouvre; const q = long * (0.6 + 0.8 * hacher(g, i, k * 7 + 202)); c.moveTo(x, y); c.quadraticCurveTo(x - q * 0.5, y + e * q * 0.25, x - q, y + e * q); } c.stroke(); }); });
}
/** Écailles de plumes en rangs, pointes vers la queue. */
function plumes(c: Ctx, f: readonly Vec[], pas: number, r: number, t: string, a: number, ep: number, clair?: string): void {
  const b = boite(f);
  dedansDe(c, f, () => { for (const [q, k, d] of [[t, a, 0], ...(clair ? [[clair, a * 0.7, 0.18] as const] : [])] as const) { c.beginPath(); let i = 0;
    for (let x = b.x0; x < b.x1 + r; x += pas, i++) for (let y = b.y0 + (i % 2 ? pas * 0.55 : 0); y < b.y1; y += pas * 1.1) { const X = x + d * r; c.moveTo(X + r * 0.5, y - r * 0.62); c.quadraticCurveTo(X - r * 1.05, y, X + r * 0.5, y + r * 0.62); }
    c.strokeStyle = alpha(q, k); c.lineWidth = ep; c.stroke(); } });
}

interface Vol { dos: string; cou: string; aile: string; plume: string; crete: number; coq?: boolean; queue: string; camail?: string }
const volaille = (robes: Readonly<Record<string, Vol>>): Dessin => (c, env, p, g, ep, robe) => {
  const R = robes[robe ?? ''] ?? Object.values(robes)[0]!; const dos = varierDe(R.dos, hacher(g, 1), hacher(g, 2), 0.07); const somb = assombrir(R.plume, 0.4);
  const a = p.regard; const av = 0.05 * p.broute; const base = { x: 0.14, y: 0 }; const tt = { x: 0.27 + av * 1.6, y: 0.14 * Math.sin(a) };
  // Pattes jaunes : trois doigts devant, un derrière.
  for (const s of [-1, 1]) { const x = 0.06 + s * 0.07 * (p.marche || 0.35) , y = s * 0.12; for (const [w, t] of [[0.028 + ep * 1.6, PALETTE.encre], [0.026, '#e0a53c']] as const) { for (const d of [-0.55, 0, 0.55]) trait(c, [{ x, y }, { x: x + 0.12 * Math.cos(d), y: y + 0.12 * Math.sin(d) }], t, w); trait(c, [{ x, y }, { x: x - 0.06, y }], t, w); } }
  if (R.coq) {
    // Grandes faucilles vertes qui retombent de part et d'autre.
    const f = [-3, 3, -2, 2, -1, 1, 0].map((k) => effile([{ x: -0.26, y: k * 0.012 }, { x: -0.46, y: k * 0.05 }, { x: -0.6 + Math.abs(k) * 0.035, y: k * 0.085 }, { x: -0.66 + Math.abs(k) * 0.07, y: k * 0.125 + 0.02 }], 0.06, 0.018, 5));
    cerner(c, f, ep); f.forEach((q, i) => { plein(c, q, melanger(R.queue, '#3f8f7a', 0.1 * i)); trait(c, q.slice(2, 15), alpha('#9fe0c4', 0.55), 0.009); trait(c, q.slice(0, 16), alpha('#0f1a1c', 0.6), 0.006); });
  } else {
    // Queue en toit : dressée, on n'en voit que la tranche ouverte.
    const f = [-2, 2, -1, 1, 0].map((k) => v([[-0.24, k * 0.02 - 0.03], [-0.44 - 0.02 * (2 - Math.abs(k)), k * 0.052 - 0.03], [-0.5 - 0.012 * (2 - Math.abs(k)), k * 0.056], [-0.44 - 0.02 * (2 - Math.abs(k)), k * 0.052 + 0.03], [-0.24, k * 0.02 + 0.03]])).map((q) => courbe(q, 4));
    cerner(c, f, ep); f.forEach((q, i) => { plein(c, q, i === 4 ? eclaircir(R.queue, 0.12) : R.queue); trait(c, [q[2]!, q[8]!], alpha(eclaircir(R.queue, 0.5), 0.4), 0.008); });
  }
  const corps = symetrique([[-0.36, 0.05], [-0.3, 0.12], [-0.17, 0.188], [-0.02, 0.205], [0.1, 0.175], [0.18, 0.115], [0.22, 0.05]]);
  pelage(c, corps, dos, g, { ep, meches: 0, force: 0.8 }); plumes(c, corps, 0.052, 0.05, somb, 0.5, 0.009, eclaircir(dos, 0.55));
  for (const s of [-1, 1]) {
    const aile = courbe([...mir([[0.13, 0.115], [0.08, 0.185], [-0.05, 0.215], [-0.2, 0.18], [-0.34, 0.085], [-0.28, 0.075], [-0.1, 0.095], [0.06, 0.08], [0.13, 0.115]], s)], 5);
    cerner(c, [aile], ep * 0.8); pelage(c, aile, varierDe(R.aile, hacher(g, 5), 0.5, 0.06), g + s, { meches: 0, force: 0.7 }); plumes(c, aile, 0.05, 0.045, somb, 0.55, 0.008, eclaircir(R.aile, 0.5));
    for (const k of [0, 1, 2, 3]) trait(c, courbe(mir([[-0.02 - k * 0.03, 0.12 + k * 0.02], [-0.16, 0.12 + k * 0.018], [-0.31, 0.087 + k * 0.006]], s), 4), alpha(somb, 0.6), 0.0085);
  }
  // Camail : le cou fait un cône de plumes fines, plus clair chez le coq.
  const cou = effile([{ x: 0.06, y: 0 }, base, { x: (base.x + tt.x) / 2 + 0.01, y: tt.y * 0.45 }, tt], R.coq ? 0.24 : 0.2, 0.1, 4);
  const ct = R.camail ?? R.cou; const W = R.coq ? 0.125 : 0.1; const bas = R.coq ? -0.07 : -0.02;
  const frange = [...Array.from({ length: 11 }, (_, i) => { const k = (i - 5) / 5; return effile([{ x: base.x + 0.03, y: k * W * 0.75 }, { x: (base.x + bas) / 2, y: k * W * 1.05 }, { x: bas + 0.07 * k * k + 0.02 * hacher(g, i, 33), y: k * W * 1.1 }], 0.05, 0.012, 4); })];
  cerner(c, [...frange, cou.slice(4, -4)], ep); frange.forEach((f, i) => { plein(c, f, varierDe(ct, hacher(g, i, 34), 0.5, 0.12)); trait(c, f.slice(1, 11), alpha(assombrir(ct, 0.5), 0.45), 0.007); });
  pelage(c, cou, ct, g + 3, { meches: 0, force: 0.45 });
  poils(c, cou, R.coq ? 70 : 40, 0.07, 0.009, [[assombrir(R.camail ?? R.cou, 0.45), 0.6], [eclaircir(R.camail ?? R.cou, 0.5), 0.7]], g);
  dans(c, tt.x, tt.y, a, () => {
    const k = R.coq ? 1.12 : 1; c.scale(k, k);
    const bec = v([[0.055, -0.03], [0.135, 0], [0.055, 0.03]]); cerner(c, [bec], ep); plein(c, bec, '#e3ac45'); trait(c, v([[0.06, 0], [0.12, 0]]), alpha('#8a5a20', 0.7), 0.006);
    for (const s of [-1, 1]) { const b = ovale(0.075, s * 0.036, 0.026, 0.017, 1, 0, 0, 12); cerner(c, [b], ep * 0.7); plein(c, b, '#c5352c'); }
    const t = ovale(0.01, 0, 0.068, 0.058, 1, 0, 0, 20); pelage(c, t, R.cou, g + 9, { ep, meches: 0, force: 0.5 });
    // Crête : une lame dentelée posée sur le crâne, un peu couchée.
    const h = 0.02 * R.crete; const cr = [{ x: 0.07, y: -h * 0.5 }, ...Array.from({ length: 9 }, (_, i) => ({ x: 0.062 - i * 0.016, y: h * (i % 2 ? 0.55 : 1.55) })), { x: -0.085, y: h * 0.3 }, { x: -0.06, y: -h * 0.7 }]; cerner(c, [cr], ep * 0.8); plein(c, cr, '#cf3a2e'); trait(c, v([[0.055, -h * 0.1], [-0.065, -h * 0.05]]), alpha('#ff9a80', 0.8), 0.007);
    for (const s of [-1, 1]) { pois(c, [{ x: 0.03, y: s * 0.045 }], 0.0125, '#e08a2c'); pois(c, [{ x: 0.032, y: s * 0.046 }], 0.008, '#1c1413'); }
  });
};
const POULES: Record<string, Vol> = {
  rousse: { dos: '#b8682f', cou: '#c97a38', aile: '#a55a2a', plume: '#6d3418', crete: 1, queue: '#5a3524' },
  blanche: { dos: '#f1e8d6', cou: '#faf3e4', aile: '#e6dac4', plume: '#a8967a', crete: 1.1, queue: '#e0d3ba' },
  noire: { dos: '#46414b', cou: '#8c6a3a', aile: '#38343e', plume: '#1f1c24', crete: 1, queue: '#2b2831' },
};
const COQS: Record<string, Vol> = { roux: { dos: '#a4411f', cou: '#d8962f', camail: '#e0a43a', aile: '#7c3320', plume: '#3e1a12', crete: 1.7, coq: true, queue: '#1f4a45' } };

const oie: Dessin = (c, env, p, g, ep, robe) => {
  const gris = robe === 'grise'; const petit = robe === 'jaune'; const dos = petit ? '#ecd06a' : gris ? '#a99a88' : '#f6f0e2'; const trame = petit ? '#a8842c' : gris ? '#5f5247' : '#a99c8a';
  for (const s of [-1, 1]) { const x = 0.02 + s * 0.05, y = s * 0.1; const f = v([[x - 0.02, y], [x + 0.08, y - 0.045], [x + 0.095, y], [x + 0.08, y + 0.045]]); cerner(c, [f], ep); plein(c, f, '#e08a35'); }
  const queue = v([[-0.36, -0.07], [-0.5, -0.045], [-0.52, 0], [-0.5, 0.045], [-0.36, 0.07]]); cerner(c, [queue], ep); plein(c, queue, petit ? '#e6bf48' : gris ? '#e9e0d0' : '#fffaf0'); for (const k of [-0.03, 0, 0.03]) trait(c, v([[-0.38, k], [-0.5, k * 0.9]]), alpha(trame, 0.6), 0.006);
  const ra = p.regard; const n = [{ x: 0.08, y: 0 }, { x: 0.22, y: 0.02 + 0.05 * Math.sin(ra) }, { x: 0.33, y: 0.015 + 0.11 * Math.sin(ra) }, { x: 0.41, y: 0.16 * Math.sin(ra) }]; const cou = effile(n, 0.17, 0.05, 5); const corps = symetrique([[-0.42, 0.04], [-0.36, 0.1], [-0.22, 0.155], [-0.06, 0.168], [0.07, 0.14], [0.15, 0.085], [0.2, 0.04]]); cerner(c, [corps, cou], ep); pelage(c, corps, dos, g, { meches: 0, force: gris ? 0.8 : 0.65 }); plumes(c, corps, 0.045, 0.04, trame, 0.5, 0.006);
  for (const s of [-1, 1]) { const a = courbe(mir([[0.09, 0.09], [0.04, 0.155], [-0.1, 0.178], [-0.28, 0.14], [-0.47, 0.03], [-0.3, 0.045], [-0.08, 0.06], [0.05, 0.055], [0.09, 0.09]], s), 5); cerner(c, [a], ep * 0.8); pelage(c, a, petit ? '#e3bd4c' : gris ? '#8f8070' : '#fbf6ea', g + s, { meches: 0, force: gris ? 0.7 : 0.55 }); plumes(c, a, 0.043, 0.038, trame, 0.6, 0.006, '#fff'); for (const k of [0, 1, 2, 3]) trait(c, courbe(mir([[-0.1, 0.08 + k * 0.022], [-0.26, 0.075 + k * 0.016], [-0.42, 0.04 + k * 0.006]], s), 4), alpha(trame, 0.75), 0.006); }
  const a = ra; pelage(c, cou, petit ? '#f0d676' : gris ? '#9a8b79' : '#fdf8ec', g + 2, { meches: 0, force: 0.6 });
  for (let i = 0; i < 5; i++) { const o = n[1]!, q = n[2]!; const t = i / 4; const x = o.x + (q.x - o.x) * t, y = o.y + (q.y - o.y) * t; trait(c, courbe(v([[x - 0.012, y - 0.03], [x, y], [x - 0.012, y + 0.03]]), 3), alpha(trame, 0.35), 0.005); }
  dans(c, n[3]!.x, n[3]!.y, a, () => { const b = symetrique([[0.03, 0.026], [0.07, 0.024], [0.105, 0.016], [0.12, 0.006]]); cerner(c, [b], ep); plein(c, b, '#e58c33'); pois(c, v([[0.075, -0.01], [0.075, 0.01]]), 0.0035, '#8a4a18'); pelage(c, ovale(0, 0, 0.052, 0.041, 1, 0, 0, 20), petit ? '#f0d676' : gris ? '#9a8b79' : '#fdf8ec', g, { ep, meches: 0, force: 0.5 }); for (const s of [-1, 1]) { pois(c, v([[0.012, s * 0.031]]), 0.009, '#e58c33'); pois(c, v([[0.013, s * 0.031]]), 0.006, '#1c1413'); } });
};

const JAUNE: Vol = { dos: '#f0cf5a', cou: '#f5d86a', aile: '#e6bf48', plume: '#b98a2a', crete: 0, queue: '#e6bf48' };
export type Volaille = 'poule' | 'coq' | 'poussin' | 'oie' | 'oison';
interface FicheVolaille {
  /** Mètres, du bec à la queue ; hauteur, et demi-largeur du corps, pour l'ombre. */
  longueur: number;
  hauteur: number;
  large: number;
  robes: readonly string[];
  dessin: Dessin;
}
export const FICHES_VOLAILLES: Readonly<Record<Volaille, FicheVolaille>> = {
  poule: { longueur: 0.42, hauteur: 0.35, large: 0.2, robes: Object.keys(POULES), dessin: volaille(POULES) },
  coq: { longueur: 0.52, hauteur: 0.5, large: 0.2, robes: Object.keys(COQS), dessin: volaille(COQS) },
  poussin: { longueur: 0.14, hauteur: 0.1, large: 0.2, robes: ['jaune'], dessin: volaille({ jaune: JAUNE }) },
  oie: { longueur: 0.85, hauteur: 0.6, large: 0.17, robes: ['blanche', 'grise'], dessin: oie },
  oison: { longueur: 0.3, hauteur: 0.18, large: 0.17, robes: ['jaune'], dessin: oie },
};
/** Sa robe, toujours la même pour la même bête. */
export const robeDe = (nom: Volaille, graine: number): string => { const { robes } = FICHES_VOLAILLES[nom]; return robes[Math.floor(hacher(graine, 71) * robes.length)]!; };

/** Peint une volaille centrée en (0, 0), le bec vers la droite, en mètres. Sans ombre : le moteur la fait. */
export function dessinerVolaille(c: Ctx, nom: Volaille, pose: PoseAnimal, env: Env, options: { graine?: number; robe?: string; climat?: Climat | undefined } = {}): void {
  const f = FICHES_VOLAILLES[nom];
  const g = options.graine ?? 1;
  const l = f.longueur * (0.96 + 0.08 * hacher(g, 9));
  c.save();
  c.scale(l, l);
  f.dessin(c, env, pose, g, Math.max(0.0055, 0.4 / env.pxParM) / l, options.robe ?? robeDe(nom, g));
  c.restore();
}
/** La même, avec son ombre, pour une planche ou un nid. */
export function creerVolaille(nom: Volaille, x: number, y: number, angle: number, options: { graine?: number; robe?: string; pose?: Partial<PoseAnimal>; couche?: ObjetScene['couche'] } = {}): ObjetScene {
  const f = FICHES_VOLAILLES[nom];
  const g = options.graine ?? 1;
  const p: PoseAnimal = { ...POSE_REPOS, t: g * 1.7, regard: 0.35 * (hacher(g, 8) - 0.5), ...options.pose };
  const en = (q: readonly Vec[]): Vec[] => q.map((r) => ({ x: r.x * f.longueur, y: r.y * f.longueur }));
  return placer({
    couche: options.couche ?? 'exterieurBas',
    dessiner: (c, env) => dessinerVolaille(c, nom, p, env, options),
    dessinerOmbre(c, env) { ombreVolume(c, en(ovale(-0.1, 0, 0.32, f.large * 0.95, 1, 0, 0, 20)), f.hauteur * 0.55, env); ombreSuspendue(c, en(ovale(0.27, 0.1 * Math.sin(p.regard), 0.17, 0.055, 1, 0, p.regard * 0.5, 14)), f.hauteur * 0.6, env); },
  }, x, y, angle);
}
