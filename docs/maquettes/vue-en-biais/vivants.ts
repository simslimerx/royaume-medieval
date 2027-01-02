/**
 * Troisième tour : des gens et des bêtes en volume, aux couleurs et aux habits que le jeu leur donne déjà, avec le même trait d'encre.
 * Tout est refait à chaque image : des boules, des membres et des corps, posés selon le temps.
 * Repère d'un sujet : x devant lui, y sur le côté, z vers le haut, en mètres.
 */
import type { Env } from '../../../src/rendu/contrat';
import { creerBeteDuTroupeau } from '../../../src/rendu/elevage/troupeaux';
import { creerVolaille } from '../../../src/rendu/elevage/volailles';
import { apparenceDe, creerPersonnage, type Personne } from '../../../src/rendu/personnages';
import { lireCouleur } from '../../../src/rendu/palette';

type V3 = [number, number, number];
/** Place (3), normale (3), couleur (3), grain (2), trait d'encre (1). */
export const FLOTTANTS_VIVANT = 12;
const PAYSAN: Personne = { graine: 4, role: 'paysan' }, PAYSANNE: Personne = { graine: 7, role: 'paysanne' };

interface Place { x: number; y: number; angle: number; phase: number }
const BOUCLE = { x: 13.5, y: 11.8, rx: 0.8, ry: 1, tour: 7.5 };
/** Où est chacun à cet instant ; le même pour les deux téléphones. */
export function places(t: number): { paysan: Place; paysanne: Place; vache: Place & { broute: number }; poule: Place & { broute: number } } {
  const a = (t / BOUCLE.tour) * 2 * Math.PI, p = { x: BOUCLE.x + Math.cos(a) * BOUCLE.rx, y: BOUCLE.y + Math.sin(a) * BOUCLE.ry };
  const b = t * 0.35, pic = Math.max(0, Math.sin(t * 5)) * (Math.sin(t * 0.9) > -0.2 ? 1 : 0);
  return {
    paysan: { ...p, angle: Math.atan2(Math.cos(a) * BOUCLE.ry, -Math.sin(a) * BOUCLE.rx), phase: (t / 1.1) % 1 },
    paysanne: { x: 14.3, y: 9.1, angle: 1.9 + 0.12 * Math.sin(t * 0.6), phase: (t / 3.4) % 1 },
    vache: { x: 16.9, y: 11.6, angle: 2.5, phase: t, broute: 0.5 + 0.5 * Math.max(-1, Math.min(1, 2.2 * Math.sin(t * 0.42))) },
    poule: { x: 15 + Math.cos(b) * 0.35, y: 10.8 + Math.sin(b) * 0.3, angle: b + Math.PI / 2, phase: (t * 1.2) % 1, broute: pic },
  };
}

/** Les dessins du jeu d'aujourd'hui, vus du dessus, aux mêmes places. */
export function peindreDuDessus(c: CanvasRenderingContext2D, env: Env, t: number): void {
  const q = places(t);
  const objets = [
    creerPersonnage(PAYSAN, { ...q.paysan, pose: 'marcher' }), creerPersonnage(PAYSANNE, { ...q.paysanne, pose: 'attendre' }),
    creerBeteDuTroupeau('vache', q.vache.x, q.vache.y, q.vache.angle, { graine: 3, pose: { broute: q.vache.broute, t } }),
    creerVolaille('poule', q.poule.x, q.poule.y, q.poule.angle, { graine: 3, pose: { marche: 0.6, phase: q.poule.phase, broute: q.poule.broute, t } }),
  ].flat();
  c.save(); c.globalAlpha = env.ombre.force * 0.5; c.fillStyle = c.strokeStyle = '#2c2440';
  for (const o of objets) { c.save(); o.dessinerOmbre?.(c, env); c.restore(); }
  c.restore();
  for (const o of objets) { c.save(); o.dessiner(c, env); c.restore(); }
}

const teinte = (c: string): V3 => lireCouleur(c).map((v) => v / 255) as unknown as V3;
type Couleur = string | ((angle: number) => string);

/** Refait les sommets de tout le monde à l'instant `t`. */
export function animer(t: number): Float32Array {
  const s: number[] = [], q = places(t);
  const sujet = (p: Place, k: number): Sculpteur => sculpter(s, p, k);
  homme(sujet(q.paysan, 1.02), q.paysan.phase);
  femme(sujet(q.paysanne, 0.96), t);
  vache(sujet(q.vache, 1.05), t, q.vache.broute);
  poule(sujet(q.poule, 1.35), q.poule.phase, q.poule.broute);
  return new Float32Array(s);
}

interface Sculpteur {
  /** Boule : centre, rayons. `trait` : 0 sans contour d'encre (yeux, taches). */
  boule(c: V3, r: V3, couleur: string, trait?: number, /** Tache sur un corps couché : elle prend la lumière de ce corps, à cette hauteur d'axe. */ axe?: number): void;
  membre(a: V3, b: V3, r0: number, r1: number, couleur: string, trait?: number): void;
  /** Corps le long d'un axe : anneaux [place sur l'axe, rayon 1, rayon 2, décalage du centre]. */
  corps(axe: 'x' | 'z', anneaux: readonly (readonly [number, number, number, number])[], couleur: Couleur, trait?: number): void;
}
function sculpter(s: number[], p: Place, k: number): Sculpteur {
  const [co, si] = [Math.cos(p.angle), Math.sin(p.angle)];
  const sommet = (v: V3, n: V3, c: V3, trait: number): void => { s.push(p.x + (v[0] * co - v[1] * si) * k, p.y + (v[0] * si + v[1] * co) * k, v[2] * k + 0.015, n[0] * co - n[1] * si, n[0] * si + n[1] * co, n[2], c[0], c[1], c[2], v[0] + v[1] * 0.7, v[2] + v[1] * 0.4, trait); };
  /** Une peau tendue sur des anneaux de points ; tous les triangles tournent du même côté. */
  const tendre = (anneaux: readonly { v: V3; n: V3; c: V3 }[][], trait: number): void => {
    for (let i = 0; i < anneaux.length - 1; i++) for (let j = 0; j < anneaux[i]!.length - 1; j++) {
      const [a, b, c, d] = [anneaux[i]![j]!, anneaux[i]![j + 1]!, anneaux[i + 1]![j + 1]!, anneaux[i + 1]![j]!];
      for (const t of [[a, b, c], [a, c, d]] as const) {
        const [e, f] = [t[1], t[2]].map((w) => w.v.map((x, m) => x - t[0].v[m]!)) as [V3, V3], n = t[0].n.map((x, m) => x + t[1].n[m]! + t[2].n[m]!);
        const sens = (e[1] * f[2] - e[2] * f[1]) * n[0]! + (e[2] * f[0] - e[0] * f[2]) * n[1]! + (e[0] * f[1] - e[1] * f[0]) * n[2]!;
        for (const w of sens > 0 ? t : [t[0], t[2], t[1]]) sommet(w.v, w.n, w.c, trait);
      }
    }
  };
  const unite = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  return {
    boule(c, r, couleur, trait = 1, axe) {
      const q = teinte(couleur), gros = Math.max(...r) > 0.08, [I, J] = gros ? [8, 12] : [4, 7];
      tendre(Array.from({ length: I + 1 }, (_, i) => Array.from({ length: J + 1 }, (_, j) => { const a = (i / I) * Math.PI, b = (j / J) * 2 * Math.PI, u: V3 = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; return { v: [c[0] + u[0] * r[0], c[1] + u[1] * r[1], c[2] + u[2] * r[2]] as V3, n: axe === undefined ? unite([u[0] / r[0], u[1] / r[1], u[2] / r[2]]) : unite([0, c[1] + u[1] * r[1], c[2] + u[2] * r[2] - axe]), c: q }; })), trait);
    },
    membre(a, b, r0, r1, couleur, trait = 1) {
      const q = teinte(couleur), d = unite([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), h: V3 = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const u = unite([d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]]), w: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      const coupes = [[a, r0, -1], [a, r0, -0.7], [a, r0, 0], [b, r1, 0], [b, r1, 0.7], [b, r1, 1]] as const;
      tendre(coupes.map(([c, r, e]) => Array.from({ length: 9 }, (_, j) => { const g = (j / 8) * 2 * Math.PI, f = Math.sqrt(1 - e * e), n = [0, 1, 2].map((m) => (u[m]! * Math.cos(g) + w[m]! * Math.sin(g)) * f + d[m]! * e) as V3; return { v: [0, 1, 2].map((m) => c[m]! + n[m]! * r) as V3, n, c: q }; })), trait);
    },
    corps(axe, anneaux, couleur, trait = 1) {
      const J = 16, ferme = [[anneaux[0]![0], 0.001, 0.001, anneaux[0]![3]] as const, ...anneaux, [anneaux.at(-1)![0], 0.001, 0.001, anneaux.at(-1)![3]] as const];
      tendre(ferme.map(([x, r1, r2, d], i) => Array.from({ length: J + 1 }, (_, j) => {
        const g = (j / J) * 2 * Math.PI, [c, e] = [Math.cos(g), Math.sin(g)], bout = i === 0 || i === 1 ? -0.5 : i >= ferme.length - 2 ? 0.5 : 0, q = teinte(typeof couleur === 'string' ? couleur : couleur(g > Math.PI ? g - 2 * Math.PI : g));
        return axe === 'z' ? { v: [d + c * r1, e * r2, x] as V3, n: unite([c / (r1 + 0.02), e / (r2 + 0.02), bout * 14]), c: q } : { v: [x, c * r1, d + e * r2] as V3, n: unite([bout * 8, c / (r1 + 0.02), e / (r2 + 0.02)]), c: q };
      })), trait);
    },
  };
}

function tete(p: Sculpteur, peau: string, z: number, x = 0): void {
  p.membre([x - 0.01, 0, z - 0.24], [x, 0, z - 0.1], 0.06, 0.06, peau);
  p.boule([x + 0.01, 0, z], [0.15, 0.14, 0.17], peau);
  p.boule([x + 0.16, 0, z - 0.03], [0.035, 0.028, 0.032], peau);
  for (const a of [-1, 1]) { p.boule([x + 0.137, a * 0.056, z + 0.028], [0.018, 0.02, 0.026], '#2b1c1c', 0); p.boule([x + 0.12, a * 0.085, z - 0.045], [0.03, 0.03, 0.022], '#d9836a', 0); }
}

function homme(p: Sculpteur, phase: number): void {
  const a = apparenceDe(PAYSAN), f = phase * 2 * Math.PI, rebond = Math.abs(Math.cos(f)) * 0.025, gilet = a.gilet?.m ?? a.second.m;
  for (const c of [-1, 1]) {
    const e = Math.sin(f) * c, x = e * 0.27, z = Math.max(0, Math.cos(f) * c) * 0.13;
    p.membre([0, c * 0.085, 0.74 + rebond], [x * 0.45 + 0.05 + z * 0.5, c * 0.09, 0.42 + z * 0.5], 0.085, 0.07, a.bas.m); p.membre([x * 0.45 + 0.05 + z * 0.5, c * 0.09, 0.42 + z * 0.5], [x - 0.02, c * 0.09, 0.12 + z], 0.068, 0.055, a.bas.m);
    p.boule([x + 0.04, c * 0.095, 0.06 + z], [0.13, 0.062, 0.062], a.souliers.m);
  }
  const h = rebond, devant = (g: number): string => (Math.abs(g) < 0.42 ? a.haut.m : gilet);
  p.corps('z', [[0.66 + h, 0.13, 0.17, 0], [0.8 + h, 0.125, 0.165, 0]], a.haut.m);
  p.corps('z', [[0.76 + h, 0.135, 0.175, 0], [0.95 + h, 0.135, 0.18, 0.005], [1.16 + h, 0.145, 0.21, 0], [1.28 + h, 0.1, 0.16, -0.01], [1.32 + h, 0.05, 0.08, -0.01]], devant);
  p.corps('z', [[0.77 + h, 0.143, 0.182, 0], [0.83 + h, 0.143, 0.182, 0]], '#5f3a26');
  // Le bras libre balance ; l'autre tient la fourche.
  const g = -Math.sin(f) * 0.24;
  p.membre([0, -0.2, 1.22 + h], [g * 0.4 - 0.02, -0.265, 0.99 + h], 0.065, 0.058, a.haut.m); p.membre([g * 0.4 - 0.02, -0.265, 0.99 + h], [g + 0.06, -0.26, 0.8 + h], 0.056, 0.05, a.haut.m); p.boule([g + 0.08, -0.26, 0.75 + h], [0.05, 0.045, 0.055], a.peau.m);
  p.membre([0, 0.2, 1.22 + h], [0.04, 0.29, 1 + h], 0.065, 0.058, a.haut.m); p.membre([0.04, 0.29, 1 + h], [0.21, 0.27, 1.03 + h], 0.056, 0.05, a.haut.m); p.boule([0.25, 0.27, 1.04 + h], [0.05, 0.055, 0.055], a.peau.m);
  const [x, y] = [0.26, 0.28];
  p.membre([x - 0.04, y, 0.2 + h], [x + 0.03, y, 1.68 + h], 0.019, 0.019, '#b98a55'); p.membre([x + 0.03, y - 0.1, 1.7 + h], [x + 0.03, y + 0.1, 1.7 + h], 0.016, 0.016, '#b98a55');
  for (const d of [-0.1, 0, 0.1]) p.membre([x + 0.03, y + d, 1.7 + h], [x + 0.07, y + d, 1.98 + h], 0.014, 0.008, '#b98a55');
  tete(p, a.peau.m, 1.5 + h);
  p.boule([-0.045, 0, 1.55 + h], [0.155, 0.163, 0.155], a.cheveux.m); p.boule([-0.085, 0, 1.45 + h], [0.11, 0.15, 0.14], a.cheveux.m); p.boule([0.07, 0, 1.655 + h], [0.07, 0.1, 0.035], a.cheveux.m);
}

function femme(p: Sculpteur, t: number): void {
  const a = apparenceDe(PAYSANNE), h = Math.sin(t * 1.8) * 0.006, robe = a.haut.m, tablier = a.tablier?.m ?? '#e6d9b8';
  for (const c of [-1, 1]) p.boule([0.1, c * 0.08, 0.05], [0.11, 0.06, 0.05], a.souliers.m);
  const devant = (g: number): string => (Math.abs(g) < 0.75 ? tablier : robe);
  p.corps('z', [[0.06, 0.25, 0.27, 0], [0.3, 0.225, 0.245, 0], [0.6, 0.17, 0.195, 0], [0.82 + h, 0.125, 0.15, 0]], devant);
  p.corps('z', [[0.8 + h, 0.128, 0.15, 0], [1 + h, 0.135, 0.17, 0.01], [1.16 + h, 0.135, 0.19, 0], [1.27 + h, 0.09, 0.14, -0.01], [1.31 + h, 0.05, 0.07, -0.01]], robe);
  p.corps('z', [[0.8 + h, 0.137, 0.162, 0], [0.85 + h, 0.137, 0.162, 0]], tablier);
  for (const c of [-1, 1]) { p.membre([0, c * 0.18, 1.2 + h], [0.06, c * 0.25, 0.99 + h], 0.06, 0.055, robe); p.membre([0.06, c * 0.25, 0.99 + h], [0.25, c * 0.17, 0.96 + h], 0.053, 0.047, robe); p.boule([0.3, c * 0.155, 0.965 + h], [0.05, 0.045, 0.045], a.peau.m); }
  p.corps('z', [[0.82 + h, 0.1, 0.13, 0.33], [0.96 + h, 0.135, 0.175, 0.33]], '#a8713c'); p.corps('z', [[0.94 + h, 0.145, 0.185, 0.33], [0.975 + h, 0.145, 0.185, 0.33]], '#c8924f');
  for (const [x, y, c] of [[0.27, -0.08, '#c8402f'], [0.28, 0.07, '#e0b03c'], [0.4, -0.06, '#e0b03c'], [0.4, 0.07, '#c8402f'], [0.34, 0, '#7ba03a']] as const) p.boule([x, y, 1 + h], [0.058, 0.058, 0.052], c);
  tete(p, a.peau.m, 1.47 + h);
  // Le bonnet blanc et son volant.
  p.boule([-0.045, 0, 1.52 + h], [0.165, 0.17, 0.17], '#f2ead6'); p.boule([-0.1, 0, 1.42 + h], [0.1, 0.14, 0.12], '#e8dcc0');
  for (let i = 0; i < 9; i++) { const g = ((i / 8) * 2 - 1) * 2.0; p.boule([0.075 - Math.abs(g) * 0.02, Math.sin(g) * 0.155, 1.53 + h + Math.cos(g) * 0.125], [0.035, 0.036, 0.036], '#fbf6e8', 0.6); }
}

function vache(p: Sculpteur, t: number, broute: number): void {
  const brun = '#9c4f2c', blanc = '#efe2c6', corne = '#efe3c4', sabot = '#33261f';
  for (const [x, y, e] of [[0.46, 0.17, 0.03], [0.4, -0.17, -0.05], [-0.68, 0.19, -0.04], [-0.62, -0.19, 0.05]] as const) { p.membre([x, y, 0.78], [x + e * 0.5 - (x < 0 ? 0.05 : 0), y, 0.42], 0.13, 0.075, brun); p.membre([x + e * 0.5 - (x < 0 ? 0.05 : 0), y, 0.42], [x + e, y, 0.1], 0.065, 0.055, blanc); p.boule([x + e + 0.01, y, 0.06], [0.08, 0.07, 0.065], sabot); }
  p.boule([-0.42, 0, 0.58], [0.19, 0.14, 0.13], '#e0a695');
  p.corps('x', [[-0.94, 0.12, 0.14, 0.98], [-0.86, 0.25, 0.26, 0.96], [-0.62, 0.32, 0.33, 0.93], [-0.2, 0.36, 0.37, 0.89], [0.2, 0.33, 0.36, 0.9], [0.48, 0.27, 0.32, 0.93], [0.66, 0.17, 0.23, 0.97], [0.72, 0.08, 0.12, 0.99]], brun);
  for (const [x, y, z, a, b, c] of [[-0.25, 0.19, 1.13, 0.22, 0.14, 0.13], [-0.62, -0.17, 1.12, 0.17, 0.14, 0.12], [0.3, -0.2, 1.08, 0.2, 0.12, 0.14], [-0.15, -0.31, 0.83, 0.2, 0.075, 0.15], [0.28, 0.27, 0.82, 0.15, 0.075, 0.16], [-0.68, 0.27, 0.85, 0.14, 0.065, 0.14]] as const) p.boule([x, y * 0.965, 0.92 + (z - 0.92) * 0.965], [a, b, c], blanc, 0, 0.92);
  // Le cou descend vers l'herbe, la tête suit ; elle mâche.
  const b = broute, o: V3 = [1.0 + 0.1 * b, 0.06 * Math.sin(t * 0.5) * (1 - b), 1.28 - 0.88 * b], m = Math.sin(t * 7) * 0.008;
  p.membre([0.5, 0, 1.0], [o[0] - 0.05, o[1], o[2] - 0.02], 0.235, 0.13, brun);
  const nez: V3 = [o[0] + 0.3 - 0.12 * b, o[1], o[2] - 0.17 - 0.1 * b + m];
  p.boule(o, [0.15, 0.135, 0.14], brun); p.membre(o, [nez[0] - 0.03, nez[1], nez[2] + 0.02], 0.125, 0.085, brun); p.boule(nez, [0.085, 0.095, 0.075], '#dba994');
  p.membre([o[0] + 0.08, o[1], o[2] + 0.075], [nez[0] - 0.05, nez[1], nez[2] + 0.075], 0.055, 0.045, blanc, 0);
  for (const c of [-1, 1]) {
    p.boule([nez[0] + 0.06, nez[1] + c * 0.04, nez[2] + 0.025], [0.02, 0.016, 0.018], '#5a2c28', 0); p.boule([o[0] + 0.1, o[1] + c * 0.112, o[2] + 0.02], [0.024, 0.022, 0.03], '#20161a', 0);
    p.boule([o[0] - 0.05, o[1] + c * 0.2, o[2] + 0.02], [0.045, 0.1, 0.04], brun);
    const u: V3 = [o[0] - 0.01, o[1] + c * 0.2, o[2] + 0.14]; p.membre([o[0] - 0.02, o[1] + c * 0.08, o[2] + 0.1], u, 0.036, 0.03, corne); p.membre(u, [u[0] + 0.06, u[1] + c * 0.02, u[2] + 0.13], 0.029, 0.01, corne);
  }
  const d = Math.sin(t * 1.7) * 0.14; p.membre([-0.93, 0, 1.08], [-1.02, d * 0.5, 0.72], 0.03, 0.02, brun); p.membre([-1.02, d * 0.5, 0.72], [-1.02, d, 0.5], 0.03, 0.05, blanc);
}

function poule(p: Sculpteur, phase: number, broute: number): void {
  const roux = '#b5682f', f = phase * 2 * Math.PI, o: V3 = [0.15 + 0.05 * broute, 0, 0.36 - 0.27 * broute];
  for (const c of [-1, 1]) { const x = Math.sin(f) * c * 0.045; p.membre([0, c * 0.04, 0.14], [x, c * 0.04, 0.02], 0.013, 0.011, '#dc9a35', 0.6); p.membre([x - 0.02, c * 0.04, 0.01], [x + 0.05, c * 0.04, 0.01], 0.012, 0.01, '#dc9a35', 0.6); }
  p.boule([0, 0, 0.2], [0.14, 0.095, 0.1], roux); for (const c of [-1, 1]) p.boule([-0.02, c * 0.078, 0.21], [0.095, 0.03, 0.062], '#8a4a22', 0.7);
  for (const c of [-0.5, 0, 0.5]) p.membre([-0.1, c * 0.04, 0.24], [-0.19, c * 0.08, 0.35], 0.04, 0.022, '#6d3a1e', 0.8);
  p.membre([0.08, 0, 0.24], [o[0] - 0.01, 0, o[2] - 0.02], 0.06, 0.04, '#cf8440'); p.boule(o, [0.048, 0.042, 0.045], '#cf8440');
  p.membre([o[0] + 0.035, 0, o[2] - 0.005], [o[0] + 0.08, 0, o[2] - 0.02], 0.016, 0.005, '#e7b23e', 0.5); for (const x of [-0.02, 0.005, 0.03]) p.boule([o[0] + x, 0, o[2] + 0.05], [0.016, 0.01, 0.022], '#c93a2c', 0.5); p.boule([o[0] + 0.035, 0, o[2] - 0.05], [0.012, 0.014, 0.022], '#c93a2c', 0);
  for (const c of [-1, 1]) p.boule([o[0] + 0.022, c * 0.036, o[2] + 0.01], [0.009, 0.008, 0.01], '#20161a', 0);
}
