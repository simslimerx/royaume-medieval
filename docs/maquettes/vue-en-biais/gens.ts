/**
 * Quatrième tour : des gens tout en courbes. Chaque partie du corps (cuisse, main, tête…) est une forme faite une seule fois ;
 * à chaque image, on ne calcule que sa place. C'est ce qui permet beaucoup de détails sans ralentir.
 * Repère d'une partie : x devant, y sur le côté, z en haut, en mètres ; un membre pend vers le bas depuis son articulation.
 */
import { apparenceDe } from '../../../src/rendu/personnages';
import { assombrir, eclaircir, lireCouleur } from '../../../src/rendu/palette';
import { FLOTTANTS_VIVANT, PAYSAN, PAYSANNE, places, type Place } from './vivants';

type V3 = [number, number, number];
/** Trois axes puis l'origine, en colonnes. */
export type Matrice = Float32Array;
export interface Partie { debut: number; nb: number }

const rgb = new Map<string, V3>();
const teinte = (c: string): V3 => { let v = rgb.get(c); if (!v) rgb.set(c, (v = lireCouleur(c).map((x) => x / 255) as unknown as V3)); return v; };
const moins = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pied = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unite = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** Courbe douce qui passe par toutes ces valeurs (Catmull-Rom). */
function lisse(l: readonly (readonly number[])[], t: number): number[] {
  const q = Math.min(l.length - 1.0001, Math.max(0, t * (l.length - 1))), i = Math.floor(q), f = q - i, p = (k: number): readonly number[] => l[Math.max(0, Math.min(l.length - 1, k))]!;
  return p(i).map((b, k) => { const [a, c, d] = [p(i - 1)[k]!, p(i + 1)[k]!, p(i + 2)[k]!]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); });
}
type Peinture = string | ((angle: number, t: number) => string);

/** Modeleur : il ajoute des formes à la partie en cours. */
class Modeleur {
  s: number[] = [];
  /** Peau tendue sur une grille de points. `coeur` : un point du dedans, pour savoir où est le dehors. */
  peau(I: number, J: number, f: (t: number, u: number) => V3, coeur: (t: number) => V3, peinture: Peinture, angles: [number, number], trait: number): void {
    const p: V3[][] = [], [a0, a1] = angles;
    for (let i = 0; i <= I; i++) { p.push([]); for (let j = 0; j <= J; j++) p[i]!.push(f(i / I, a0 + ((a1 - a0) * j) / J)); }
    const tour = a1 - a0 > 6.28, n = p.map((l, i) => l.map((v, j): V3 => {
      const h = p[Math.max(0, i - 1)]![j]!, b = p[Math.min(I, i + 1)]![j]!, g = l[j ? j - 1 : tour ? J - 1 : 0]!, d = l[j < J ? j + 1 : tour ? 1 : J]!, dehors = moins(v, coeur(i / I));
      let r = croix(moins(d, g), moins(b, h));
      if (Math.hypot(...r) < 1e-9) r = dehors;
      return unite(pied(r, dehors) < 0 ? [-r[0], -r[1], -r[2]] : r);
    }));
    const c = p.map((l, i) => l.map((_, j) => teinte(typeof peinture === 'string' ? peinture : peinture(a0 + ((a1 - a0) * j) / J, i / I))));
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (const t of [[[i, j], [i, j + 1], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i + 1, j]]] as const) {
      const [a, b, d] = t.map(([x, y]) => p[x]![y]!) as [V3, V3, V3], m = t.map(([x, y]) => n[x]![y]!) as [V3, V3, V3], r = croix(moins(b, a), moins(d, a));
      if (Math.hypot(...r) < 1e-10) continue;
      const o = pied(r, [m[0][0] + m[1][0] + m[2][0], m[0][1] + m[1][1] + m[2][1], m[0][2] + m[1][2] + m[2][2]]) > 0 ? [0, 1, 2] : [0, 2, 1];
      for (const k of o) { const [x, y] = t[k]!, v = p[x]![y]!, q = n[x]![y]!, e = c[x]![y]!; this.s.push(v[0], v[1], v[2], q[0], q[1], q[2], e[0], e[1], e[2], v[0] + v[1] * 0.7, v[2] + v[1] * 0.4, trait); }
    }
  }
  /** Corps debout : anneaux [hauteur, x, y, rayon avant, rayon de côté], adoucis entre eux. `plis` élargit ou creuse selon l'angle. */
  colonne(a: readonly (readonly [number, number, number, number, number])[], peinture: Peinture, o: { I?: number; J?: number; plis?: (angle: number, t: number) => number; angles?: [number, number]; trait?: number; bouts?: boolean } = {}): void {
    const bouts = o.bouts ?? !o.angles, l = bouts ? [[a[0]![0], a[0]![1], a[0]![2], 0.001, 0.001], ...a, [a.at(-1)![0], a.at(-1)![1], a.at(-1)![2], 0.001, 0.001]] : a, e = 0.035;
    const en = (t: number): number[] => !bouts ? lisse(l, t) : t < e ? a[0]!.map((v, k) => (k > 2 ? v * Math.sqrt(t / e) : v)) : t > 1 - e ? a.at(-1)!.map((v, k) => (k > 2 ? v * Math.sqrt((1 - t) / e) : v)) : lisse(a, (t - e) / (1 - 2 * e));
    this.peau(o.I ?? 18, o.J ?? 18, (t, g) => { const [z, x, y, r, w] = en(t) as [number, number, number, number, number], k = 1 + (o.plis?.(g, t) ?? 0); return [x + Math.cos(g) * r * k, y + Math.sin(g) * w * k, z]; }, (t) => { const [z, x, y] = en(t); return [x!, y!, z!]; }, peinture, o.angles ?? [0, 2 * Math.PI], o.trait ?? 1);
  }
  /** Fil : doigts, mèches, manches d'outil, rubans. Points, puis rayons, adoucis tous les deux. */
  fil(points: readonly V3[], rayons: readonly number[], couleur: string, o: { I?: number; J?: number; plat?: number; trait?: number } = {}): void {
    const r = rayons.map((x) => [x]), en = (t: number): V3 => lisse(points, t) as V3, e = 0.08, J = o.J ?? 7;
    const repere = (t: number): [V3, V3] => { const d = unite(moins(en(Math.min(1, t + 0.02)), en(Math.max(0, t - 0.02)))), u = unite(croix(d, Math.abs(d[2]) < 0.85 ? [0, 0, 1] : [1, 0, 0])); return [u, croix(d, u)]; };
    this.peau(o.I ?? 7, J, (t, g) => { const c = en(t), [u, w] = repere(t), k = lisse(r, t)[0]! * (t < e ? Math.sqrt(t / e) : t > 1 - e ? Math.sqrt((1 - t) / e) : 1), a = Math.cos(g) * k, b = Math.sin(g) * k * (o.plat ?? 1); return [c[0] + u[0] * a + w[0] * b, c[1] + u[1] * a + w[1] * b, c[2] + u[2] * a + w[2] * b]; }, en, couleur, [0, 2 * Math.PI], o.trait ?? 0.8);
  }
  /** Boule que l'on peut pétrir : `forme` reçoit la direction et rend le facteur de chaque axe. */
  boule(c: V3, r: V3, peinture: Peinture, o: { forme?: (d: V3) => V3; trait?: number; n?: number } = {}): void {
    const n = o.n ?? (Math.max(...r) > 0.07 ? 14 : 7);
    this.peau(n, n + 4, (t, g) => { const a = t * Math.PI, d: V3 = [Math.sin(a) * Math.cos(g), Math.sin(a) * Math.sin(g), Math.cos(a)], k = o.forme?.(d) ?? [1, 1, 1]; return [c[0] + d[0] * r[0] * k[0], c[1] + d[1] * r[1] * k[1], c[2] + d[2] * r[2] * k[2]]; }, () => c, peinture, [0, 2 * Math.PI], o.trait ?? 1);
  }
}

const COTES = [-1, 1] as const;
const ENCRE = '#2b1c1c';

function visage(m: Modeleur, peau: string, femme: boolean, poils: string): void {
  const ombre = assombrir(peau, 0.22);
  m.boule([0, 0, 0], [0.137, 0.128, 0.165], peau, { n: 20, forme: ([x, , z]) => { const bas = Math.max(0, -z); return [1 + (x > 0 ? 0.06 * bas : -0.1 * bas), 1 - (femme ? 0.34 : 0.24) * bas ** 1.6 + 0.05 * Math.max(0, 1 - Math.abs(z + 0.25) * 3), 1]; } });
  m.boule([0.1, 0, -0.118], [0.04, 0.045, 0.032], peau, { trait: 0.3 });
  // Nez : une arête fine, un bout rond, deux ailes.
  m.fil([[0.126, 0, 0.035], [0.146, 0, 0], [0.163, 0, -0.03]], [0.012, 0.015, 0.02], peau, { trait: 0.5 });
  m.boule([0.16, 0, -0.033], [0.022, 0.022, 0.018], eclaircir(peau, 0.05), { trait: 0.6 });
  for (const c of COTES) {
    m.boule([0.145, c * 0.018, -0.037], [0.014, 0.012, 0.012], peau, { trait: 0.3 });
    // Œil : blanc, iris, pupille, éclat, paupière ; puis le sourcil.
    m.boule([0.116, c * 0.05, 0.02], [0.021, 0.027, 0.021], '#fbf5ea', { trait: 0.45, n: 9 });
    m.boule([0.131, c * 0.048, 0.019], [0.01, 0.0135, 0.0155], femme ? '#4b7a96' : '#6b4a2a', { trait: 0 }); m.boule([0.137, c * 0.048, 0.019], [0.007, 0.0075, 0.009], ENCRE, { trait: 0 }); m.boule([0.143, c * 0.048 + 0.004, 0.026], [0.003, 0.004, 0.004], '#ffffff', { trait: 0 });
    m.fil([[0.124, c * 0.022, 0.027], [0.137, c * 0.046, 0.041], [0.118, c * 0.077, 0.028]], [0.004, femme ? 0.0075 : 0.006, 0.004], femme ? ENCRE : ombre, { trait: 0 });
    m.fil([[0.137, c * 0.02, 0.055], [0.137, c * 0.05, 0.069], [0.113, c * 0.085, 0.057]], femme ? [0.004, 0.006, 0.003] : [0.007, 0.0105, 0.005], assombrir(poils, 0.25), { trait: 0 });
    m.boule([0.1, c * 0.074, -0.035], [0.032, 0.026, 0.022], femme ? '#ea9c84' : '#cf7f60', { trait: 0 });
    m.boule([-0.005, c * 0.128, -0.005], [0.024, 0.015, 0.036], peau, { trait: 0.8 }); m.boule([0.002, c * 0.14, -0.003], [0.013, 0.006, 0.021], ombre, { trait: 0 });
  }
  const levre = femme ? '#c2544f' : assombrir(peau, 0.4);
  m.fil([[0.117, -0.036, -0.071], [0.138, -0.014, -0.08], [0.138, 0.014, -0.08], [0.117, 0.036, -0.071]], femme ? [0.003, 0.009, 0.009, 0.003] : [0.003, 0.0055, 0.0055, 0.003], levre, { trait: 0 });
}
/** Main à demi fermée : paume, quatre doigts et pouce. Elle pend du poignet. */
function main(m: Modeleur, peau: string, c: number): void {
  m.boule([0.004, 0, -0.045], [0.026, 0.04, 0.05], peau, { n: 10 });
  for (let i = 0; i < 4; i++) { const y = -0.028 + i * 0.0187, l = [0.9, 1.05, 1, 0.8][i]!; m.fil([[0.004, y, -0.075], [0.022, y, -0.105 * l], [0.05, y * 0.95, -0.1 * l], [0.055, y * 0.9, -0.072]], [0.0125, 0.0125, 0.0115, 0.01], peau, { trait: 0.5, I: 8 }); }
  m.fil([[0.008, -c * 0.032, -0.03], [0.034, -c * 0.046, -0.052], [0.055, -c * 0.03, -0.075]], [0.015, 0.0145, 0.011], peau, { trait: 0.6 });
}
function soulier(m: Modeleur, cuir: string, k = 1): void {
  m.boule([0.055 * k, 0, -0.028], [0.135 * k, 0.056 * k, 0.05], cuir, { n: 14, forme: ([x, , z]) => [1, 1 - 0.16 * Math.max(0, -x) + 0.1 * Math.max(0, x), z > 0 ? 1.25 - 0.75 * Math.max(0, x) : 0.75] });
  m.boule([0.058 * k, 0, -0.064], [0.142 * k, 0.06 * k, 0.014], assombrir(cuir, 0.5), { n: 12, trait: 0.7 });
}

const ORDRE = ['torse', 'tete', 'cuisseG', 'cuisseD', 'jambe', 'pied', 'brasG', 'brasD', 'avantG', 'avantD', 'mainG', 'mainD', 'objet', 'jupe'] as const;
type Nom = (typeof ORDRE)[number];
type Corps = Partial<Record<Nom, Partie>>;

function paysan(faire: (n: Nom, f: (m: Modeleur) => void) => void): void {
  const a = apparenceDe(PAYSAN), chemise = a.haut.m, creux = a.haut.o, gilet = a.gilet?.m ?? a.second.m, drap = a.bas.m, cuir = a.souliers.m, peau = a.peau.m, poil = a.cheveux;
  faire('torse', (m) => {
    m.colonne([[-0.1, 0, 0, 0.112, 0.152], [0, 0, 0, 0.12, 0.155], [0.08, 0, 0, 0.112, 0.146]], drap);
    // Le bas de la chemise sort de la ceinture, en plis.
    m.colonne([[-0.13, 0, 0, 0.15, 0.19], [-0.05, 0, 0, 0.14, 0.178], [0.04, 0, 0, 0.122, 0.157]], (g) => (Math.cos(g * 11) < -0.55 ? creux : chemise), { J: 44, I: 10, plis: (g, t) => 0.045 * (1 - t) * Math.cos(g * 11) });
    m.colonne([[0.02, 0, 0, 0.118, 0.152], [0.14, 0.004, 0, 0.12, 0.158], [0.28, 0.012, 0, 0.136, 0.186], [0.38, 0.004, 0, 0.126, 0.196], [0.44, -0.008, 0, 0.096, 0.158], [0.485, -0.012, 0, 0.062, 0.078], [0.52, -0.008, 0, 0.052, 0.055]], chemise, { I: 24, J: 26, plis: (g, t) => 0.012 * Math.cos(g * 9 + t * 5) });
    // Gilet ouvert devant, plus long derrière.
    m.colonne([[-0.035, 0, 0, 0.146, 0.184], [0.03, 0, 0, 0.134, 0.17], [0.14, 0.003, 0, 0.134, 0.172], [0.27, 0.01, 0, 0.15, 0.199], [0.37, 0.002, 0, 0.139, 0.2], [0.43, -0.01, 0, 0.108, 0.162], [0.465, -0.016, 0, 0.082, 0.112]], (g, t) => (t < 0.05 || g < 0.56 || g > 5.72 ? assombrir(gilet, 0.3) : gilet), { I: 22, J: 34, angles: [0.47, 2 * Math.PI - 0.47], plis: (g, t) => 0.012 * (1 - t) * Math.cos(g * 7) });
    for (const z of [0.08, 0.16, 0.24, 0.32]) { const r = 0.147 + (z > 0.2 ? 0.014 : 0) ; m.boule([r * Math.cos(0.6) + 0.008, r * 1.27 * Math.sin(0.6), z], [0.011, 0.011, 0.011], '#d9a441', { trait: 0.5 }); m.fil([[r * Math.cos(0.6) + 0.004, -r * 1.27 * Math.sin(0.6), z], [r * 0.99 + 0.006, -0.03, z - 0.004]], [0.0035, 0.0035], assombrir(gilet, 0.45), { trait: 0, I: 2 }); }
    m.colonne([[-0.012, 0, 0, 0.148, 0.186], [0.012, 0, 0, 0.151, 0.19], [0.036, 0, 0, 0.146, 0.183]], '#5f3a26', { I: 7, J: 26 });
    m.boule([0.15, 0, 0.012], [0.012, 0.034, 0.029], '#d9a441', { trait: 0.7 }); m.boule([0.16, 0, 0.012], [0.006, 0.019, 0.015], '#5f3a26', { trait: 0 });
    // Bourse à la ceinture, avec son lacet.
    m.boule([0.055, -0.19, -0.055], [0.043, 0.03, 0.05], '#8a5730', { forme: ([, , z]) => [1 - 0.35 * Math.max(0, z), 1 - 0.3 * Math.max(0, z), 1] }); m.fil([[0.075, -0.217, -0.02], [0.095, -0.218, -0.05]], [0.005, 0.004], '#d9a441', { trait: 0.3 });
    // Col ouvert et cou.
    m.fil([[-0.01, 0, 0.44], [-0.004, 0, 0.5], [0.006, 0, 0.58]], [0.062, 0.054, 0.056], peau, { J: 12 });
    m.boule([0.062, 0, 0.44], [0.035, 0.034, 0.05], peau, { trait: 0 });
    for (const c of COTES) m.fil([[-0.075, c * 0.03, 0.505], [-0.01, c * 0.088, 0.5], [0.066, c * 0.058, 0.47], [0.1, c * 0.022, 0.405]], [0.014, 0.019, 0.019, 0.008], eclaircir(chemise, 0.2), { plat: 0.55, I: 10 });
    for (const [x, y, z, t] of [[-0.118, 0.07, 0.12, '#948050'], [-0.126, -0.06, 0.26, '#a66748']] as const) m.boule([x - 0.02, y, z], [0.008, 0.036, 0.036], t, { trait: 0.4, forme: ([, v, w]) => { const k = 1 / Math.max(Math.abs(v), Math.abs(w), 0.72); return [1, k, k]; } });
  });
  faire('tete', (m) => {
    visage(m, peau, false, poil.m);
    m.boule([-0.022, 0, 0.022], [0.137, 0.139, 0.158], poil.o, { trait: 0.5, forme: ([x, , z]) => { const k = x > 0.25 && z < 0.55 ? 0.86 : 1; return [k, 1, 1]; } });
    // Des mèches qui partent de l'épi, à l'arrière, et tombent tout autour.
    for (let i = 0; i < 34; i++) {
      const g = (i / 34) * 2 * Math.PI, avant = Math.cos(g), bas = avant > 0.55 ? 0.082 - 0.02 * Math.cos(i * 2.3) : avant > 0 ? -0.01 - 0.03 * ((i * 7) % 3) / 2 : -0.1 - 0.035 * (((i * 5) % 4) / 3), v = 0.16 * Math.sin(i * 2.7);
      const q = (r: number, z: number, d = 0): V3 => [-0.022 + Math.cos(g + v * r + d) * r * 0.152, Math.sin(g + v * r + d) * r * 0.152, z];
      m.fil([q(0.1, 0.182), q(0.62, 0.155), q(0.98, 0.085), q(1.03, (0.085 + bas) / 2), q(avant > 0.55 ? 1.04 : 1.02, bas, 0.06)], [0.016, 0.024, 0.024, 0.021, 0.004], [poil.m, poil.c, poil.m, eclaircir(poil.c, 0.12)][i % 4]!, { I: 10, J: 6, trait: 0.35, plat: 0.7 });
    }
    for (let i = 0; i < 7; i++) m.fil([[-0.05, 0.02 - i * 0.008, 0.175], [0.04, -0.01 + i * 0.01, 0.2], [0.115, -0.07 + i * 0.026, 0.155], [0.143, -0.098 + i * 0.031, 0.098 - (i % 3) * 0.007]], [0.012, 0.024, 0.023, 0.004], i % 2 ? poil.c : poil.m, { I: 9, J: 6, trait: 0.4, plat: 0.75 });
  });
  for (const [n, c] of [['cuisseG', -1], ['cuisseD', 1]] as const) faire(n, (m) => {
    m.colonne([[0.05, 0, 0, 0.088, 0.078], [-0.06, 0.006, 0, 0.099, 0.088], [-0.2, 0.01, 0, 0.088, 0.079], [-0.33, 0.006, 0, 0.073, 0.067], [-0.43, 0, 0, 0.068, 0.063]], (g, t) => (t < 0.3 && Math.sin(t * 90 + g * 2) > 0.75 ? a.bas.o : drap), { I: 22, J: 20, plis: (g, t) => 0.025 * (1 - t) * Math.sin(t * 42 + g * 2) });
    if (c > 0) m.boule([0.07, 0.008, -0.33], [0.014, 0.036, 0.04], a.bas.c, { trait: 0.4 });
  });
  faire('jambe', (m) => {
    m.colonne([[0.045, 0, 0, 0.066, 0.061], [-0.02, 0, 0, 0.069, 0.064], [-0.1, -0.012, 0, 0.071, 0.064], [-0.2, -0.01, 0, 0.062, 0.057]], drap, { J: 18, plis: (g, t) => 0.02 * Math.sin(t * 26 + g) });
    // Botte souple, son revers et ses lacets.
    m.colonne([[-0.15, -0.011, 0, 0.073, 0.067], [-0.22, -0.01, 0, 0.065, 0.059], [-0.3, 0, 0, 0.052, 0.049], [-0.375, 0.004, 0, 0.056, 0.051]], cuir, { J: 18, plis: (g, t) => 0.02 * Math.sin(t * 20 + g * 2) });
    m.colonne([[-0.128, -0.011, 0, 0.075, 0.069], [-0.15, -0.011, 0, 0.083, 0.077], [-0.185, -0.011, 0, 0.081, 0.075]], eclaircir(cuir, 0.18), { I: 8, J: 18 });
    for (const z of [-0.22, -0.26, -0.3]) m.fil([[0.047, -0.026, z], [0.06, 0, z - 0.014], [0.047, 0.026, z]], [0.005, 0.005, 0.005], '#d8b98a', { trait: 0, I: 5, J: 5 });
  });
  faire('pied', (m) => soulier(m, cuir));
  for (const [b, v, d, c] of [['brasG', 'avantG', 'mainG', -1], ['brasD', 'avantD', 'mainD', 1]] as const) {
    faire(b, (m) => m.colonne([[0.06, 0, -c * 0.02, 0.04, 0.036], [0.025, 0, 0, 0.066, 0.06], [-0.05, 0, c * 0.006, 0.072, 0.067], [-0.16, 0, c * 0.004, 0.069, 0.065], [-0.25, 0, 0, 0.056, 0.053], [-0.28, 0, 0, 0.048, 0.046]], (g, t) => (Math.sin(t * 40 + g * 2) > 0.86 ? creux : chemise), { I: 22, J: 18, plis: (g, t) => 0.03 * Math.sin(t * 40 + g * 2) }));
    faire(v, (m) => {
      m.colonne([[0.03, 0, 0, 0.05, 0.048], [-0.04, 0, 0, 0.053, 0.05], [-0.075, 0, 0, 0.05, 0.047]], chemise, { I: 10 });
      m.colonne([[-0.055, 0, 0, 0.056, 0.053], [-0.075, 0, 0, 0.062, 0.059], [-0.105, 0, 0, 0.058, 0.055]], eclaircir(chemise, 0.15), { I: 9, J: 16 });
      m.colonne([[-0.08, 0, 0, 0.045, 0.043], [-0.13, 0.004, 0, 0.044, 0.041], [-0.2, 0.002, 0, 0.033, 0.033], [-0.25, 0, 0, 0.027, 0.032]], peau, { I: 12 });
    });
    faire(d, (m) => main(m, peau, c));
  }
  faire('objet', (m) => {
    // La fourche, tenue droite : manche noueux, douille de fer, trois dents courbes.
    m.fil([[-0.03, 0, -0.95], [-0.008, 0.004, -0.5], [0, 0, 0], [0.006, -0.004, 0.4], [0.016, 0, 0.66]], [0.0175, 0.019, 0.0175, 0.019, 0.016], '#b98a55', { I: 16, J: 9 });
    for (const z of [-0.6, -0.28, 0.25]) m.boule([0.012, 0.006, z], [0.011, 0.01, 0.016], '#8f6538', { trait: 0 });
    m.fil([[0.012, 0, 0.58], [0.018, 0, 0.7]], [0.025, 0.021], '#5b5a63', { J: 9 });
    for (const y of [-0.1, 0, 0.1]) m.fil([[0.018, 0, 0.67], [0.022, y * 0.85, 0.72], [0.034, y, 0.82], [0.075, y * 0.96, 1]], [0.012, 0.0125, 0.011, 0.003], '#8b8a94', { I: 11 });
  });
}

function paysanne(faire: (n: Nom, f: (m: Modeleur) => void) => void): void {
  const a = apparenceDe(PAYSANNE), robe = a.haut.m, fonce = a.haut.o, clair = a.haut.c, lin = '#efe5cc', peau = a.peau.m, poil = a.cheveux, cuir = a.souliers.m, large: [number, number] = [-0.82, 0.82];
  const jupe: [number, number, number, number, number][] = [[-0.76, 0.01, 0, 0.255, 0.275], [-0.6, 0.006, 0, 0.238, 0.258], [-0.4, 0, 0, 0.208, 0.228], [-0.2, 0, 0, 0.168, 0.19], [-0.05, 0, 0, 0.125, 0.145], [0.04, 0, 0, 0.108, 0.126]];
  const plis = (g: number, t: number): number => 0.07 * (1 - t) ** 0.8 * Math.cos(g * 10) + 0.02 * (1 - t) * Math.cos(g * 3 + 1);
  faire('jupe', (m) => {
    m.colonne(jupe, (g, t) => (t < 0.085 ? '#d9c8a0' : Math.cos(g * 10) < -0.5 ? fonce : Math.cos(g * 10) > 0.8 ? clair : robe), { I: 22, J: 80, plis });
    // Le tablier, par-dessus, avec son ourlet et sa poche.
    m.colonne(jupe.slice(0).map(([z, x, y, r, w]) => [z + (z < -0.7 ? 0.09 : 0.005), x + 0.012, y, r + 0.008, w + 0.008]), (g, t) => (t < 0.07 || Math.abs(g) > 0.76 ? '#d8c6a0' : lin), { I: 20, J: 34, angles: large, plis });
    m.boule([0.198, -0.075, -0.33], [0.022, 0.045, 0.05], '#d9c69c', { trait: 0.5, forme: ([, v, w]) => { const k = 1 / Math.max(Math.abs(v), Math.abs(w), 0.72); return [1, k, k]; } });
  });
  faire('torse', (m) => {
    m.colonne([[-0.02, 0, 0, 0.112, 0.13], [0.05, 0, 0, 0.105, 0.122], [0.14, 0.008, 0, 0.112, 0.134], [0.245, 0.026, 0, 0.137, 0.155], [0.33, 0.012, 0, 0.122, 0.162], [0.395, -0.006, 0, 0.088, 0.132], [0.44, -0.01, 0, 0.058, 0.068]], robe, { I: 24, J: 28, plis: (g, t) => 0.008 * Math.cos(g * 8 + t * 4) });
    // Corsage lacé.
    m.colonne([[0.045, 0.002, 0, 0.112, 0.128], [0.14, 0.01, 0, 0.118, 0.139], [0.235, 0.028, 0, 0.143, 0.16], [0.28, 0.026, 0, 0.14, 0.163]], (g, t) => (t > 0.93 || t < 0.06 || Math.abs(g) < 0.2 ? '#6d3b33' : '#8f4b3f'), { I: 14, J: 40, angles: [-Math.PI, Math.PI] });
    for (let i = 0; i < 4; i++) for (const c of COTES) { const z = 0.085 + i * 0.045, x = 0.117 + [0.002, 0.01, 0.03, 0.05][i]!; m.fil([[x, -c * 0.026, z], [x + 0.007, 0, z + 0.016], [x + 0.004, c * 0.026, z + 0.032]], [0.0045, 0.0045, 0.0045], '#f0dca8', { trait: 0, I: 4, J: 5 }); }
    // Ceinture du tablier et nœud dans le dos.
    m.colonne([[0, 0, 0, 0.118, 0.137], [0.022, 0, 0, 0.12, 0.139], [0.044, 0, 0, 0.116, 0.134]], lin, { I: 7, J: 26 });
    for (const c of COTES) { m.boule([-0.14, c * 0.052, 0.034], [0.024, 0.048, 0.03], lin, { trait: 0.7 }); m.fil([[-0.135, c * 0.01, 0.02], [-0.16, c * 0.035, -0.08], [-0.185, c * 0.03, -0.19]], [0.011, 0.019, 0.021], lin, { plat: 0.4 }); }
    m.boule([-0.145, 0, 0.03], [0.02, 0.02, 0.022], '#dccba4', { trait: 0.6 });
    m.fil([[-0.01, 0, 0.38], [-0.004, 0, 0.44], [0.004, 0, 0.53]], [0.05, 0.043, 0.046], peau, { J: 12 });
    // Fichu blanc croisé sur les épaules.
    for (const c of COTES) m.fil([[-0.1, c * 0.01, 0.375], [-0.06, c * 0.095, 0.41], [0.045, c * 0.1, 0.385], [0.125, c * 0.03, 0.3]], [0.03, 0.034, 0.033, 0.01], lin, { plat: 0.6, I: 12, J: 9 });
  });
  faire('tete', (m) => {
    visage(m, peau, true, poil.m);
    for (const c of COTES) for (let i = 0; i < 5; i++) m.fil([[0.02 - i * 0.01, c * 0.02, 0.162], [0.112 - i * 0.012, c * (0.045 + i * 0.008), 0.125 - i * 0.004], [0.096 - i * 0.016, c * (0.104 + i * 0.006), 0.06 - i * 0.01], [0.05 - i * 0.012, c * (0.128 + i * 0.003), -0.03 - i * 0.006]], [0.014, 0.019, 0.018, 0.006], i % 2 ? poil.c : poil.m, { trait: 0.35, I: 9, J: 6, plat: 0.75 });
    // Bonnet froncé, volant ondulé, rubans noués sous le menton.
    m.boule([-0.045, 0, 0.04], [0.15, 0.156, 0.158], (g) => (Math.cos(g * 12) < -0.75 ? '#dccfb2' : '#f6efdd'), { n: 28, trait: 0.5, forme: ([x, y, z]) => { const k = 1 + 0.025 * Math.cos(Math.atan2(y, x) * 12) * (1 - Math.abs(z)); const f = Math.max(0, Math.min(1, (x - 0.3) / 0.4)), e = f * f * (3 - 2 * f); return [k * 1.05 - 0.42 * e, k * (1 - 0.1 * e), 1 - 0.1 * e]; } });
    const bord = (t: number, r: number): V3 => { const g = (-0.5 + t) * 4.5; return [0.064 - 0.05 * Math.abs(g / 2.25) ** 2, Math.sin(g) * 0.142 * r, 0.025 + Math.cos(g) * 0.147 * r]; };
    for (let i = 0; i < 26; i++) { const t = (i + 0.5) / 26, p = bord(t, 1), q = bord(t, 1.13 + 0.03 * (i % 2)); m.fil([p, [(p[0] + q[0]) / 2 + 0.018, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [q[0] + 0.03, q[1], q[2]]], [0.017, 0.022, 0.016], i % 2 ? '#fffaf0' : '#ece1c8', { trait: 0, I: 5, J: 7 }); }
    for (const c of COTES) { m.fil([[0.02, c * 0.125, -0.05], [0.055, c * 0.088, -0.13], [0.075, c * 0.015, -0.178]], [0.009, 0.01, 0.009], '#7f9fbd', { plat: 0.45, trait: 0.5 }); m.boule([0.082, c * 0.027, -0.18], [0.012, 0.025, 0.015], '#7f9fbd', { trait: 0.6 }); m.fil([[0.08, c * 0.008, -0.182], [0.098, c * 0.022, -0.22], [0.094, c * 0.03, -0.262]], [0.007, 0.011, 0.01], '#7f9fbd', { plat: 0.4, trait: 0.5 }); }
  });
  faire('pied', (m) => soulier(m, cuir, 0.86));
  for (const [b, v, d, c] of [['brasG', 'avantG', 'mainG', -1], ['brasD', 'avantD', 'mainD', 1]] as const) {
    faire(b, (m) => m.colonne([[0.05, 0, -c * 0.02, 0.034, 0.03], [0.02, 0, 0, 0.064, 0.06], [-0.05, 0, c * 0.008, 0.073, 0.07], [-0.12, 0, c * 0.004, 0.058, 0.055], [-0.2, 0, 0, 0.046, 0.044], [-0.25, 0, 0, 0.042, 0.04]], (g, t) => (Math.cos(g * 8) < -0.8 && t > 0.45 ? fonce : robe), { I: 20, J: 32, plis: (g, t) => 0.045 * Math.sin(t * Math.PI) * Math.cos(g * 8) * (t > 0.45 ? 1 : 0.3) }));
    faire(v, (m) => {
      m.colonne([[0.03, 0, 0, 0.043, 0.041], [-0.05, 0, 0, 0.042, 0.039], [-0.14, 0, 0, 0.036, 0.034]], robe, { I: 12 });
      m.colonne([[-0.125, 0, 0, 0.038, 0.036], [-0.145, 0, 0, 0.046, 0.044], [-0.165, 0, 0, 0.05, 0.048]], lin, { I: 7, J: 30, plis: (g, t) => 0.09 * t * Math.cos(g * 8) });
      m.colonne([[-0.13, 0, 0, 0.03, 0.029], [-0.18, 0, 0, 0.027, 0.027], [-0.23, 0, 0, 0.022, 0.026]], peau, { I: 9 });
    });
    faire(d, (m) => main(m, peau, c));
  }
  faire('objet', (m) => {
    const tresse = (g: number, t: number): string => ((Math.floor((g / (2 * Math.PI)) * 18) + Math.floor(t * 7)) % 2 ? '#8f5d2e' : '#c08a4b');
    m.colonne([[-0.085, 0, 0, 0.092, 0.118], [-0.03, 0, 0, 0.122, 0.155], [0.045, 0, 0, 0.137, 0.175]], tresse, { I: 14, J: 54, plis: (g, t) => 0.018 * Math.cos(g * 18) * (Math.floor(t * 7) % 2 ? 1 : -1) });
    for (let i = 0; i < 22; i++) { const g = (i / 22) * 2 * Math.PI, e = 0.24; m.fil([[Math.cos(g) * 0.136, Math.sin(g) * 0.174, 0.038], [Math.cos(g + e / 2) * 0.146, Math.sin(g + e / 2) * 0.185, 0.058], [Math.cos(g + e * 1.5) * 0.136, Math.sin(g + e * 1.5) * 0.174, 0.044]], [0.012, 0.0135, 0.012], i % 2 ? '#d9a662' : '#b37e42', { trait: 0.45, I: 5, J: 6 }); }
    m.fil([[0, -0.172, 0.05], [0, -0.16, 0.16], [0, -0.07, 0.225], [0, 0.07, 0.225], [0, 0.16, 0.16], [0, 0.172, 0.05]], [0.012, 0.013, 0.0135, 0.0135, 0.013, 0.012], '#a8713c', { I: 22, J: 8 });
    // Un linge, puis des pommes avec leur queue et leur feuille.
    m.boule([0.01, 0, 0.03], [0.125, 0.16, 0.035], lin, { trait: 0.3, n: 12 });
    for (const [x, y, z, c] of [[-0.05, -0.08, 0.075, '#c8402f'], [-0.045, 0.045, 0.078, '#e0b03c'], [0.06, -0.06, 0.075, '#e0b03c'], [0.055, 0.075, 0.073, '#c8402f'], [0.005, -0.005, 0.1, '#8fb13f'], [-0.01, 0.12, 0.066, '#c8402f']] as const) {
      m.boule([x, y, z], [0.05, 0.05, 0.045], (g, t) => (Math.cos(g - 2.2) > 0.72 && t > 0.2 && t < 0.6 ? eclaircir(c, 0.35) : c), { n: 11, forme: ([p, q, r]) => [1, 1, r > 0.8 ? 0.86 - 0.25 * (r - 0.8) : 1 - 0 * (p + q)], trait: 0.8 });
      m.fil([[x, y, z + 0.032], [x + 0.008, y + 0.005, z + 0.062]], [0.004, 0.0035], '#5a3a22', { trait: 0, I: 3, J: 5 }); m.fil([[x + 0.005, y, z + 0.048], [x + 0.028, y + 0.016, z + 0.056], [x + 0.046, y + 0.026, z + 0.045]], [0.002, 0.012, 0.001], '#5f8f33', { plat: 0.3, trait: 0.3, I: 5, J: 6 });
    }
  });
}

/** Toutes les formes, une fois pour toutes : un seul paquet de sommets, et où commence chaque partie. */
export function modelerGens(): { sommets: Float32Array; homme: Corps; femme: Corps } {
  const tout: number[] = [];
  const corps = (f: typeof paysan): Corps => { const c: Corps = {}; f((n, faire) => { const m = new Modeleur(); faire(m); c[n] = { debut: tout.length / FLOTTANTS_VIVANT, nb: m.s.length / FLOTTANTS_VIVANT }; for (const v of m.s) tout.push(v); }); return c; };
  const homme = corps(paysan), femme = corps(paysanne);
  return { sommets: new Float32Array(tout), homme, femme };
}

// ------------------------------------------------ Poses

/** Une place dans une autre : avancer de (x, y, z), puis tourner (lacet autour de z, tangage autour de y, roulis autour de x). */
function dans(m: readonly number[], x: number, y: number, z: number, lacet = 0, tangage = 0, roulis = 0, k = 1): number[] {
  const [cl, sl, ct, st, cr, sr] = [Math.cos(lacet), Math.sin(lacet), Math.cos(tangage), Math.sin(tangage), Math.cos(roulis), Math.sin(roulis)];
  // Tangage positif : ce qui pend part vers l'avant.
  const r = [cl * ct, sl * ct, st, -sl * cr + cl * st * sr, cl * cr + sl * st * sr, -ct * sr, -sl * sr - cl * st * cr, cl * sr - sl * st * cr, ct * cr], s: number[] = [];
  for (let c = 0; c < 3; c++) for (let l = 0; l < 3; l++) s.push(k * (m[l]! * r[c * 3]! + m[3 + l]! * r[c * 3 + 1]! + m[6 + l]! * r[c * 3 + 2]!));
  for (let l = 0; l < 3; l++) s.push(m[9 + l]! + m[l]! * x + m[3 + l]! * y + m[6 + l]! * z);
  return s;
}
const monde = (p: Place, k: number): number[] => dans([1, 0, 0, 0, 1, 0, 0, 0, 1, p.x, p.y, 0.012], 0, 0, 0, p.angle, 0, 0, k);

export type Poser = (p: Partie, m: readonly number[]) => void;
/** Place chaque partie à l'instant `t`. */
export function poserGens({ homme, femme }: { homme: Corps; femme: Corps }, t: number, mettre: Poser): void {
  const q = places(t), met = (c: Corps, n: Nom, m: readonly number[]): void => { const p = c[n]; if (p) mettre(p, m); };
  {
    const f = q.paysan.phase * 2 * Math.PI, base = monde(q.paysan, 1);
    const pas = COTES.map((c) => { const e = f + (c > 0 ? 0 : Math.PI), cuisse = 0.46 * Math.sin(e) + 0.1, genou = 0.12 + 0.85 * Math.max(0, Math.cos(e - 0.25)) ** 1.5; return { c, cuisse, genou, bas: 0.4 * Math.cos(cuisse) + 0.36 * Math.cos(cuisse - genou) }; });
    // Le bassin suit la jambe qui porte : le pied posé touche toujours l'herbe.
    const bassin = dans(base, 0, 0, Math.max(...pas.map((p) => p.bas)) + 0.078, 0.07 * Math.sin(f), 0, 0.025 * Math.cos(f));
    for (const { c, cuisse, genou } of pas) {
      const a = dans(bassin, 0, c * 0.082, 0, 0, cuisse), b = dans(a, 0, 0, -0.4, 0, -genou);
      met(homme, c > 0 ? 'cuisseD' : 'cuisseG', a); met(homme, 'jambe', b); met(homme, 'pied', dans(b, 0.004, 0, -0.36, c * 0.1, -(cuisse - genou) * 0.8 + 0.22 * Math.max(0, Math.sin(f + (c > 0 ? 0 : Math.PI)))));
    }
    const torse = dans(bassin, 0, 0, 0, -0.15 * Math.sin(f), -0.05, 0);
    met(homme, 'torse', torse);
    met(homme, 'tete', dans(torse, 0.012, 0, 0.665, 0.1 * Math.sin(t * 0.7), 0.05 + 0.02 * Math.sin(f * 2), 0));
    const g = dans(torse, -0.005, -0.196, 0.4, 0, -0.42 * Math.sin(f) + 0.05, -0.16), h = dans(g, 0, 0, -0.27, 0, 0.35 + 0.22 * Math.max(0, -Math.sin(f)));
    met(homme, 'brasG', g); met(homme, 'avantG', h); met(homme, 'mainG', dans(h, 0, 0, -0.245, 0, 0.15));
    const d = dans(torse, -0.005, 0.196, 0.4, 0, 0.2 + 0.05 * Math.sin(f), 0.2), e = dans(d, 0, 0, -0.27, 0, 1.25), main = dans(e, 0, 0, -0.245, 0, 0.1);
    met(homme, 'brasD', d); met(homme, 'avantD', e); met(homme, 'mainD', main);
    // La fourche passe dans la main et reste droite.
    met(homme, 'objet', [...base.slice(0, 9), ...dans(main, 0.03, 0, -0.07).slice(9)]);
  }
  {
    const base = monde(q.paysanne, 0.97), s = Math.sin(t * 1.8), b = Math.sin(t * 0.8), bassin = dans(base, 0, 0, 0.79, 0.04 * b, 0, 0.02 * b);
    for (const c of COTES) met(femme, 'pied', dans(base, 0.07, c * 0.075, 0.078, c * 0.16));
    met(femme, 'jupe', dans(bassin, 0, 0, 0, 0, 0.012 * b, 0.014 * Math.sin(t * 1.1)));
    const torse = dans(bassin, 0, 0, 0.005 + 0.004 * s, 0.03 * b, -0.03 + 0.008 * s);
    met(femme, 'torse', torse);
    met(femme, 'tete', dans(torse, 0.012, 0, 0.6, 0.35 * Math.sin(t * 0.45), 0.02 - 0.05 * Math.sin(t * 0.9), 0.05 * Math.sin(t * 0.6)));
    for (const c of COTES) {
      const a = dans(torse, -0.005, c * 0.158, 0.355, 0, 0.3, c * 0.2), d = dans(a, 0, 0, -0.235, -c * 0.32, 1.1, 0);
      met(femme, c > 0 ? 'brasD' : 'brasG', a); met(femme, c > 0 ? 'avantD' : 'avantG', d); met(femme, c > 0 ? 'mainD' : 'mainG', dans(d, 0, 0, -0.225, 0, 0.1));
    }
    met(femme, 'objet', dans(torse, 0.335, 0, 0.145, 0, 0.03, 0.01 * s));
  }
}
