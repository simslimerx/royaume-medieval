import type { Matiere } from './vieillir-dessin';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, remplir, TRAIT } from './rendu/encre';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { filet } from './rendu/meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { touffes } from './rendu/nature/outils';
import { herbe, planches, terreBattue } from './rendu/textures';
import { ombreContact, ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. L'usure vue d'en haut : ce que l'eau fait aux murs, aux sols et aux vivres. Les mêmes plaies s'agrandissent d'un âge à l'autre. */
type Ctx = CanvasRenderingContext2D;
export type Sol = 'terre_battue' | 'bois' | 'pierre' | 'marbre';
export const SOLS: Record<Sol, { nom: string; signes: readonly [string, string, string, string, string] }> = {
  terre_battue: { nom: 'Terre', signes: ['La terre est bien tassée.', 'Elle se fendille, de petites pousses sortent.', 'De mauvaises herbes, et une flaque sous le toit percé.', 'L’herbe gagne la moitié du sol.', 'C’est un pré, avec des fleurs.'] },
  bois: { nom: 'Plancher', signes: ['Le plancher est doré.', 'Il grisonne et se tache.', 'Des planches se fendent, des champignons poussent.', 'Des planches ont cédé sous le toit percé.', 'Le plancher est crevé, l’herbe passe à travers.'] },
  pierre: { nom: 'Dalles', signes: ['Les dalles sont nettes.', 'Le lichen fait des taches claires.', 'La mousse remplit les joints.', 'Des dalles se fendent et bougent.', 'Mousse et herbes couvrent les dalles.'] },
  marbre: { nom: 'Marbre', signes: ['Le marbre brille.', 'Il perd son éclat et jaunit.', 'De fines fentes, et des croûtes noires.', 'Il se casse en morceaux.', 'Il est en miettes, l’herbe sort des fentes.'] },
};
export const VIVRES = ['Les vivres sont frais.', 'Le pain et les fruits ont moisi.', 'La viande a noirci.', 'Il ne reste que des miettes.', 'Plus rien : les bêtes ont tout mangé.'] as const;

const rayonne = (a: number, r: number): Vec => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
const voile = (c: Ctx, x: number, y: number, r: number, teinte: string, force: number): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(teinte, force)); g.addColorStop(0.6, alpha(teinte, force * 0.7)); g.addColorStop(1, alpha(teinte, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
/** Une herbe vue d'en haut, avec le pinceau des herbes folles du jeu : de longs brins en éventail. */
export function rosette(c: Ctx, x: number, y: number, r: number, g: number, fleur = false): void {
  c.fillStyle = alpha('#1a1030', 0.22); c.beginPath(); c.ellipse(x + r * 0.15, y + r * 0.2, r * 0.8, r * 0.7, 0, 0, 7); c.fill();
  touffes(c, [{ x, y }, { x: x + r * 0.16, y: y - r * 0.1 }], r * 1.25, g, undefined, g % 4 ? undefined : '#8fa64a');
  if (fleur) { for (let i = 0; i < 6; i++) { const p = rayonne(i * 1.047, r * 0.15); remplir(c, ovale(x + p.x, y + p.y, r * 0.1, r * 0.1, 1, 0, 0, 10), g % 2 ? '#f6f0dc' : '#e9c23c'); } remplir(c, ovale(x, y, r * 0.08, r * 0.08, 1, 0, 0, 10), '#c97f22'); }
}
/** Une croûte de lichen : des lobes serrés, plus clairs au bord. */
export function lichen(c: Ctx, x: number, y: number, r: number, g: number): void {
  const t = ['#b9c08a', '#d2a94e', '#a7b3a0', '#c6cba4'][g % 4]!;
  for (let i = 0; i < 16; i++) { const p = rayonne(hacher(g, i) * 6.283, r * Math.sqrt(hacher(g, i, 2))); remplir(c, ovale(x + p.x, y + p.y, r * 0.3, r * 0.27, i + g, 0.25, 0, 12), alpha(i % 3 ? t : eclaircir(t, 0.2), 0.62)); }
  for (let i = 0; i < 12; i++) { const p = rayonne((i / 12) * 6.283 + g, r * (0.85 + 0.25 * hacher(g, i, 3))); remplir(c, ovale(x + p.x, y + p.y, r * 0.17, r * 0.15, i, 0.2, 0, 10), alpha(eclaircir(t, 0.25), 0.75)); }
  for (let i = 0; i < 5; i++) { const p = rayonne(hacher(g, i, 7) * 6.283, r * 0.5 * hacher(g, i, 8)); remplir(c, ovale(x + p.x, y + p.y, r * 0.06, r * 0.06, 1, 0, 0, 8), alpha(assombrir(t, 0.5), 0.6)); }
}
function mousse(c: Ctx, x: number, y: number, r: number, g: number): void { for (let i = 0; i < 12; i++) { const p = rayonne(hacher(g, i) * 6.283, r * Math.sqrt(hacher(g, i, 2))); remplir(c, ovale(x + p.x, y + p.y, r * 0.34, r * 0.3, i, 0.2, 0, 10), ['#4f7030', '#6c8f3c', '#87a84c'][i % 3]!); } }
/** Des champignons vus d'en haut : des chapeaux ronds. */
function champignons(c: Ctx, x: number, y: number, r: number, g: number): void { for (let i = 0; i < 5; i++) { const p = rayonne(hacher(g, i) * 6.283, r * 1.5 * hacher(g, i, 2)); const s = r * (0.45 + 0.5 * hacher(g, i, 3)); const q = ovale(x + p.x, y + p.y, s, s * 0.94, i, 0.06, 0, 18); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, ['#e2cfa4', '#c99a5e', '#efe3c8'][i % 3]!, { ep: TRAIT.fin, graine: i }); remplir(c, ovale(x + p.x - s * 0.15, y + p.y - s * 0.18, s * 0.45, s * 0.35, 1, 0, 0, 12), alpha('#fff8e4', 0.6)); } }
/** Une fente qui se ramifie. */
function fente(c: Ctx, x: number, y: number, l: number, a: number, g: number, ep: number, teinte = '#2a1c16'): void {
  const q: Vec[] = [{ x, y }]; let b = a;
  for (let i = 1; i < 7; i++) { b += (hacher(g, i) - 0.5) * 0.9; const d = q[i - 1]!; q.push({ x: d.x + (Math.cos(b) * l) / 6, y: d.y + (Math.sin(b) * l) / 6 }); }
  polyligneEncre(c, q, { couleur: teinte, ep, graine: g });
  if (l > 0.35) { fente(c, q[2]!.x, q[2]!.y, l * 0.5, a + 0.9, g + 5, ep * 0.7, teinte); fente(c, q[4]!.x, q[4]!.y, l * 0.42, a - 0.8, g + 9, ep * 0.7, teinte); }
}
function flaque(c: Ctx, x: number, y: number, r: number, g: number): void { remplir(c, ovale(x, y, r * 1.25, r * 0.95, g, 0.14, 0, 34), alpha('#2b2018', 0.35)); const q = ovale(x, y, r, r * 0.7, g, 0.14, 0, 34); remplir(c, q, alpha('#7f9ba6', 0.75)); filet(c, [{ x: x - r * 0.5, y: y - r * 0.3 }, { x: x - r * 0.1, y: y - r * 0.42 }, { x: x + r * 0.3, y: y - r * 0.36 }], alpha('#ffffff', 0.5), 0.02); contourEncre(c, q, { ep: TRAIT.detail, graine: g }); }

/** Où sont les creux (joints, fentes) : on lit l'image déjà peinte, et l'on garde les points plus sombres que leurs deux voisins. */
function creux(c: Ctx, essais: readonly Vec[]): Vec[] {
  const m = c.getTransform(); const k = m.a; const { width, height } = c.canvas; const d = c.getImageData(0, 0, width, height).data; const e = Math.max(2, Math.round(0.055 * k));
  const l = (x: number, y: number): number => { if (x < 0 || y < 0 || x >= width || y >= height) return 0; const i = (y * width + x) * 4; return d[i]! * 0.3 + d[i + 1]! * 0.6 + d[i + 2]! * 0.1; };
  const force = (x: number, y: number): number => { const v = l(x, y); return Math.max(Math.min(l(x - e, y), l(x + e, y)) - v, Math.min(l(x, y - e), l(x, y + e)) - v, Math.min(l(x - e, y - e), l(x + e, y + e)) - v, Math.min(l(x - e, y + e), l(x + e, y - e)) - v); };
  const pas = Math.max(1, Math.round(0.02 * k)); const res: Vec[] = [];
  for (const q of essais) {
    // Du point tiré au hasard, on glisse jusqu'au creux le plus net des environs.
    const [cx, cy] = [Math.round(q.x * k + m.e), Math.round(q.y * k + m.f)]; let mieux = 16; let la: Vec | null = null;
    for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) { const f = force(cx + u * pas, cy + v * pas); if (f > mieux) { mieux = f; la = { x: (cx + u * pas - m.e) / k, y: (cy + v * pas - m.f) / k }; } }
    if (la) res.push(la);
  }
  return res;
}
/** La mousse qui remplit un creux : de petites boules serrées, pas plus larges que le joint. */
const filMousse = (c: Ctx, lieux: readonly Vec[], r: number): void => { lieux.forEach((q, i) => remplir(c, ovale(q.x + 0.006, q.y + 0.01, r * 1.25, r * 1.1, i, 0.2, 0, 9), alpha('#1a1030', 0.3))); lieux.forEach((q, i) => remplir(c, ovale(q.x, q.y, r * (0.7 + 0.5 * hacher(i, 140)), r * (0.65 + 0.4 * hacher(i, 141)), i, 0.2, 0, 9), ['#4f7030', '#66893a', '#82a448'][i % 3]!)); };
/** Une herbe qui sort d'un creux : petite, et toujours plantée dedans. */
const herbes = (c: Ctx, lieux: readonly Vec[], n: number, r: number, fleurs: boolean): void => { for (let i = 0; i < Math.min(n, lieux.length); i++) { const q = lieux[Math.floor((i * lieux.length) / n)]!; rosette(c, q.x, q.y, r * (0.75 + 0.5 * hacher(i, 142)), i, fleurs && i % 6 === 0); } };
/** Le lierre vu d'en haut : il grimpe sur la face du mur, on ne voit donc qu'une bande serrée à son pied, et quelques tiges qui passent sur le dessus. */
export function lierreMur(c: Ctx, tour: (u: number, d?: number) => Vec, u0: number, long: number, age: number, g: number, face = 0.17): void {
  const n = Math.round(long * 300 * (0.6 + 0.2 * age)); const feuille = (p: Vec, s: number, i: number): void => { const a = hacher(g, i, 7) * 6.283; const q = Array.from({ length: 10 }, (_, j) => { const w = a + (j / 10) * 6.283; const k = s * (j % 2 ? 0.72 : 1); return { x: p.x + Math.cos(w) * k, y: p.y + Math.sin(w) * k * 0.9 }; }); polygoneEncre(c, q, ['#3f6a2a', '#54803a', '#6c9a44', '#4a7432'][i % 4]!, { ep: 0.01, graine: i }); };
  for (let i = 0; i < n; i++) { const p = tour(u0 + (hacher(g, i) - 0.5) * long, face + 0.03 + 0.07 * hacher(g, i, 2)); c.fillStyle = alpha('#1a1030', 0.22); c.beginPath(); c.arc(p.x + 0.03, p.y + 0.05, 0.06, 0, 7); c.fill(); }
  for (let i = 0; i < n; i++) { const e = hacher(g, i) - 0.5; const d = face - 0.01 + (0.035 + 0.05 * (1 - 4 * e * e)) * hacher(g, i, 2); feuille(tour(u0 + e * long, d), 0.032 + 0.016 * hacher(g, i, 3), i); }
  // Une tige tous les trente centimètres passe par-dessus.
  for (let t = 0; t < Math.max(1, Math.round(long * 45)); t++) { const u = u0 + (hacher(g, t, 11) - 0.5) * long * 0.85; const haut = 0.1 + 0.16 * hacher(g, t, 12) * Math.min(1, age / 3); const q = Array.from({ length: 6 }, (_, j) => tour(u + (hacher(g, t, j + 13) - 0.5) * 0.004, face - (haut * j) / 5)); filet(c, q, '#4a3a22', 0.014); q.slice(1).forEach((p, j) => feuille({ x: p.x + (hacher(t, j, 15) - 0.5) * 0.03, y: p.y + (hacher(t, j, 16) - 0.5) * 0.03 }, 0.036 - 0.003 * j, t * 9 + j)); }
}

/** Le sol d'une pièce de (x0, y0), `L` sur `H` : tout part des deux endroits où le toit perce. */
export function vieillirSol(c: Ctx, sol: Sol, age: number, x0: number, y0: number, L: number, H: number): void {
  if (!age) return;
  const eaux: readonly Vec[] = [{ x: x0 + L * 0.66, y: y0 + H * 0.36 }, { x: x0 + L * 0.3, y: y0 + H * 0.74 }];
  const la = (i: number, k: number): Vec => ({ x: x0 + 0.25 + hacher(i, k) * (L - 0.5), y: y0 + 0.25 + hacher(i, k + 1) * (H - 0.5) });
  /** Près de l'eau d'abord, partout ensuite. */
  const mouille = (i: number, k: number): Vec => { const e = eaux[i % 2]!; const p = rayonne(hacher(i, k) * 6.283, (0.25 + 0.5 * age) * Math.sqrt(hacher(i, k + 1))); return { x: Math.max(x0 + 0.15, Math.min(x0 + L - 0.15, e.x + p.x)), y: Math.max(y0 + 0.15, Math.min(y0 + H - 0.15, e.y + p.y)) }; };
  c.save(); c.beginPath(); c.rect(x0, y0, L, H); c.clip();
  for (const e of eaux) voile(c, e.x, e.y, 0.5 + 0.35 * age, '#2b1d14', 0.16 + 0.06 * age);
  if (sol === 'terre_battue') {
    for (let i = 0; i < age * 5; i++) { const p = la(i, 10); fente(c, p.x, p.y, 0.5, hacher(i, 12) * 6.28, i, 0.014, alpha('#3a2716', 0.7)); }
    if (age > 2) for (let i = 0; i < (age === 3 ? 7 : 20); i++) { const p = age === 3 ? mouille(i, 20) : la(i, 20); const z = ovale(p.x, p.y, 0.62, 0.48, i, 0.25, 0, 26); c.save(); c.beginPath(); z.forEach((q) => c.lineTo(q.x, q.y)); c.clip(); c.globalAlpha = 0.85; herbe(c, z, { graine: i, teinte: PALETTE.herbe }); c.restore(); }
    if (age > 1) eaux.slice(0, age > 2 ? 2 : 1).forEach((e, i) => flaque(c, e.x, e.y, 0.24 + 0.07 * age, i + 3));
    for (let i = 0; i < [0, 7, 17, 30, 48][age]!; i++) { const p = i % 3 ? mouille(i, 30) : la(i, 30); rosette(c, p.x, p.y, 0.06 + 0.035 * age + 0.05 * hacher(i, 33), i, age > 2 && i % 5 === 0); }
  } else if (sol === 'bois') {
    c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = alpha('#808080', 0.24 * age); c.fillRect(x0, y0, L, H); c.restore();
    c.fillStyle = alpha('#55504a', 0.06 * age); c.fillRect(x0, y0, L, H);
    if (age > 1) for (let i = 0; i < age * 9; i++) { const p = la(i, 40); const l = 0.4 + 0.7 * hacher(i, 42); filet(c, [{ x: p.x, y: p.y }, { x: p.x + l * 0.5, y: p.y + 0.012 }, { x: p.x + l, y: p.y - 0.006 }], alpha('#1d120c', 0.85), 0.014 + 0.005 * age); }
    if (age > 2) eaux.forEach((e, k) => {
      // Là où l'eau tombe, les planches cèdent : on voit la terre et les solives.
      const n = age === 3 ? 4 : 7;
      for (let j = 0; j < n; j++) {
        const y = e.y + (j - (n - 1) / 2) * 0.2; const l = (age === 3 ? 0.5 : 1) * (0.7 + 0.8 * hacher(j, k, 50)) * (1.15 - Math.abs(j - (n - 1) / 2) / n); const x = e.x + (hacher(j, k, 51) - 0.5) * 0.4;
        const q = [{ x: x - l, y: y - 0.1 }, { x: x + l * 0.9, y: y - 0.1 }, { x: x + l * 0.98, y: y - 0.04 }, { x: x + l * 0.84, y }, { x: x + l, y: y + 0.05 }, { x: x + l * 0.88, y: y + 0.1 }, { x: x - l * 0.9, y: y + 0.1 }, { x: x - l * 1.02, y: y + 0.03 }, { x: x - l * 0.86, y: y - 0.03 }];
        remplir(c, q, '#2a1b12'); ombreInterne(c, q, 0.08, 0.6);
      }
      for (const s of [-0.55, 0.15, 0.85]) { const q = rectangle(e.x + s * (age === 3 ? 0.6 : 1), e.y, 0.13, n * 0.2); c.save(); c.globalAlpha = 0.8; planches(c, q, { angle: Math.PI / 2, teinte: '#4a3426', largeur: 0.13, longueur: 2, graine: k }); c.restore(); contourEncre(c, q, { ep: TRAIT.detail, graine: k }); }
      for (let j = 0; j < 3; j++) { const q = rectangle(e.x + (hacher(j, k, 55) - 0.5) * 1.5, e.y + (hacher(j, k, 56) - 0.5) * 1.1, 0.75, 0.16, (hacher(j, k, 57) - 0.5) * 1.8); ombreContact(c, q, 0.07, 0.5); planches(c, q, { angle: (hacher(j, k, 57) - 0.5) * 1.8, teinte: '#8a7a68', largeur: 0.16, longueur: 2, graine: j, usure: 0.9 }); contourEncre(c, q, { ep: TRAIT.fin, graine: j }); }
    });
    for (let i = 0; i < [0, 0, 4, 7, 9][age]!; i++) { const p = mouille(i, 60); champignons(c, p.x, p.y, 0.065, i); }
    for (let i = 0; i < [0, 0, 0, 6, 26][age]!; i++) { const p = mouille(i, 70); rosette(c, p.x, p.y, 0.14 + 0.08 * hacher(i, 72), i, i % 6 === 0); }
  } else if (sol === 'pierre') {
    // Le lichen reste sur la pierre, en petites croûtes discrètes ; tout ce qui est vert pousse dans les joints et les fentes.
    for (let i = 0; i < [0, 4, 6, 7, 7][age]!; i++) { const p = i % 2 ? la(i, 80) : mouille(i, 80); c.save(); c.globalAlpha = 0.55; lichen(c, p.x, p.y, 0.05 + 0.012 * age, i); c.restore(); }
    if (age > 2) for (let i = 0; i < age * 3; i++) { const p = mouille(i, 84); fente(c, p.x, p.y, 0.8, hacher(i, 86) * 6.28, i, 0.026); }
    const joints = creux(c, Array.from({ length: [0, 300, 1400, 2700, 4200][age]! }, (_, i) => (i % 4 ? mouille(i, 90) : la(i, 90))));
    filMousse(c, joints, 0.013 + 0.0035 * age);
    herbes(c, joints, [0, 3, 12, 26, 48][age]!, 0.05 + 0.024 * age, age > 2);
  } else {
    c.fillStyle = alpha('#a08a52', 0.09 * age); c.fillRect(x0, y0, L, H); c.fillStyle = alpha('#6a655c', 0.05 * age); c.fillRect(x0, y0, L, H);
    for (let i = 0; i < age * 3; i++) { const p = mouille(i, 100); voile(c, p.x, p.y, 0.3, age > 1 && i % 2 ? '#1c1816' : '#8a6a2c', 0.22 + 0.07 * age); }
    if (age > 1) for (let i = 0; i < [0, 0, 8, 18, 26][age]!; i++) { const p = i % 3 ? mouille(i, 104) : la(i, 104); fente(c, p.x, p.y, 0.5 + 0.22 * age, hacher(i, 106) * 6.28, i, 0.01 + 0.005 * age, '#3a2f2e'); }
    if (age > 2) for (let i = 0; i < (age === 3 ? 4 : 9); i++) { const p = mouille(i, 110); const trou = ovale(p.x, p.y, 0.24, 0.2, i, 0.3, 0, 8); remplir(c, trou, '#6b563c'); ombreInterne(c, trou, 0.05, 0.6); contourEncre(c, trou, { ep: TRAIT.fin, graine: i }); for (let j = 0; j < 5; j++) { const d = rayonne(hacher(i, j, 112) * 6.283, 0.3 * hacher(i, j, 113)); const q = ovale(p.x + d.x, p.y + d.y, 0.05 + 0.07 * hacher(i, j, 114), 0.05 + 0.04 * hacher(i, j, 115), i * 7 + j, 0.35, 0, 6); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, j % 2 ? '#ece6da' : '#d8cfbd', { ep: TRAIT.fin, graine: j }); } }
    const fentes = creux(c, Array.from({ length: [0, 0, 600, 1500, 3000][age]! }, (_, i) => (i % 4 ? mouille(i, 118) : la(i, 118))));
    filMousse(c, fentes, 0.011 + 0.003 * age);
    herbes(c, fentes, [0, 0, 5, 16, 38][age]!, 0.045 + 0.024 * age, age > 2);
  }
  c.restore();
}

/** Une motte de terre à bâtir : anguleuse, une face au jour, un brin de paille pris dedans. */
export function motte(c: Ctx, x: number, y: number, r: number, g: number, enduit = false): void {
  const n = 7; const q = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + hacher(g, i) * 0.5; const k = r * (0.72 + 0.4 * hacher(g, i, 2)); return { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k * 0.82 }; });
  const t = [TERRE, '#96723f', '#b18c58'][g % 3]!; ombreContact(c, q, 0.045, 0.55); remplir(c, q, t);
  const face = q.map((p) => ({ x: x + (p.x - x) * 0.66 - r * 0.1, y: y + (p.y - y) * 0.62 - r * 0.13 })); remplir(c, face, enduit && g % 2 ? '#e2d3b0' : eclaircir(t, 0.16));
  if (r > 0.05) { const a = hacher(g, 9) * 3.14; for (const d of [-0.2, 0.25]) filet(c, [{ x: x - Math.cos(a) * r * 0.5 + d * r, y: y - Math.sin(a) * r * 0.5 }, { x: x + Math.cos(a) * r * 0.55 + d * r, y: y + Math.sin(a) * r * 0.45 }], '#dcbf7a', 0.008); }
  contourEncre(c, q, { ep: 0.016, graine: g });
}
const TERRE = '#a37d4b';
/** La terre du mur, délavée par la pluie et tombée à son pied : une seule coulée, haute contre le mur et mince au bord, avec ses mottes, sa paille et ses craquelures. */
function eboulis(c: Ctx, l: number, degre: number, s: number, g: number, enduit: boolean): void {
  const E = degre === 3 ? 0.1 : 0.17; const N = Math.max(8, Math.round(l * 11)); const large = 0.07 + 0.085 * degre;
  const bout = (u: number): number => Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 3.2));
  const ligne = (k: number, gr: number): Vec[] => Array.from({ length: N + 1 }, (_, i) => { const u = i / N; const w = large * k * bout(u) * (0.66 + 0.34 * Math.sin(u * 9 + g * 1.7 + s) * Math.sin(u * 4.3 + g) + 0.36 * hacher(g, i, gr + s)); return { x: (u - 0.5) * (l + 0.2), y: s * (E + w) }; });
  const q = [...ligne(1, 21), { x: l / 2 + 0.06, y: s * E }, { x: -l / 2 - 0.06, y: s * E }];
  ombreContact(c, q, 0.08, 0.5); terreBattue(c, q, { teinte: TERRE, graine: g + 3 });
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.clip();
  // Trois paliers, de plus en plus hauts vers le mur : c'est ce qui donne l'épaisseur.
  for (const [k, t, f] of [[0.68, eclaircir(TERRE, 0.1), 0.55], [0.38, eclaircir(TERRE, 0.2), 0.5]] as const) { const z = [...ligne(k, 27), { x: l / 2, y: s * (E - 0.05) }, { x: -l / 2, y: s * (E - 0.05) }]; c.save(); c.translate(0.012, 0.02); remplir(c, z, alpha('#4a3018', 0.3)); c.restore(); remplir(c, z, alpha(t, f)); }
  const d = c.createLinearGradient(0, s * E, 0, s * (E + large * 1.5)); d.addColorStop(0, alpha('#3a2412', 0.34)); d.addColorStop(0.22, alpha('#3a2412', 0)); d.addColorStop(0.65, alpha('#3a2412', 0)); d.addColorStop(1, alpha('#3a2412', 0.42)); c.fillStyle = d; c.fillRect(-l, -1, 2 * l, 2);
  for (let i = 0; i < l * 16; i++) { const [x, y] = [(hacher(g, i, 31) - 0.5) * l, s * (E + large * hacher(g, i, 32 + s))]; const a = hacher(g, i, 33) * 3.14; const k = 0.025 + 0.03 * hacher(g, i, 34); filet(c, [{ x: x - Math.cos(a) * k, y: y - Math.sin(a) * k }, { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k }], i % 3 ? alpha('#e0c582', 0.85) : alpha('#5a3c1e', 0.6), 0.008); }
  for (let i = 0; i < l * 3; i++) fente(c, (hacher(g, i, 35) - 0.5) * l, s * E, 0.16, s * 1.57, i + g, 0.011, alpha('#3a2412', 0.8));
  c.restore();
  contourEncre(c, q.slice(0, N + 1), { ep: 0.018, graine: g });
  // Les mottes : les grosses dans la coulée, les petites qui ont roulé plus loin.
  for (let i = 0; i < l * (2 + degre * 2.5); i++) { const loin = hacher(g, i, 36 + s); motte(c, (hacher(g, i, 37 + s) - 0.5) * (l + 0.1), s * (E + large * (0.25 + 1.25 * loin)), (0.062 - 0.034 * loin) * (0.75 + 0.6 * hacher(g, i, 38)), g * 7 + i, enduit); }
}

/** Une plaie du mur, vue d'en haut, dans son propre repère : `l` le long du mur, l'épaisseur en travers. `degre` : 1 la peau tombe, 2 le cœur se voit, 3 il n'y a plus rien. */
export function plaie(c: Ctx, m: Matiere, l: number, degre: number, g: number, teinte: string): void {
  const E = 0.2; const bord = (s: number): Vec[] => Array.from({ length: 6 }, (_, i) => ({ x: s * (l / 2 - 0.14 * hacher(g, i, s + 3)), y: -E + (i * 2 * E) / 5 }));
  const q = [...bord(-1), ...bord(1).reverse()];
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.save(); c.clip();
  if (degre === 3) { terreBattue(c, rectangle(0, 0, l + 0.2, 0.6), { teinte: m === 'torchis' || m === 'colombages' ? '#8a683c' : '#7d6a3f', graine: g }); }
  else if (m === 'bois') { remplir(c, q, '#1f140e'); }
  else if (m === 'pierre' || m === 'marbre') { remplir(c, q, '#4a4038'); }
  else remplir(c, q, '#5c452b');
  const n = Math.max(1, Math.round(l / 0.17));
  if (m === 'torchis' || m === 'colombages') {
    // Les piquets, et les branches tressées autour : d'en haut, une vague qui passe d'un côté puis de l'autre.
    const pieu = (i: number): Vec => ({ x: (i - (n - 1) / 2) * 0.17, y: 0 });
    if (degre < 3) for (const s of [-1, 1]) filet(c, Array.from({ length: n * 4 + 5 }, (_, i) => { const x = (i / 4 - n / 2 - 0.5) * 0.17; return { x, y: s * 0.065 * Math.cos((x / 0.17 - (n - 1) / 2) * Math.PI) }; }), PALETTE.encre, 0.05);
    if (degre < 3) for (const s of [-1, 1]) filet(c, Array.from({ length: n * 4 + 5 }, (_, i) => { const x = (i / 4 - n / 2 - 0.5) * 0.17; return { x, y: s * 0.065 * Math.cos((x / 0.17 - (n - 1) / 2) * Math.PI) }; }), s > 0 ? '#b08350' : '#94683a', 0.03);
    for (let i = 0; i < n; i++) if (degre < 3 || hacher(g, i, 5) > 0.55) { const p = pieu(i); polygoneEncre(c, ovale(p.x, p.y, 0.042, 0.042, i, 0.06, 0, 14), '#c39a66', { ep: TRAIT.fin, graine: i }); remplir(c, ovale(p.x, p.y, 0.018, 0.018, 1, 0, 0, 10), '#8a5f36'); }
    if (degre === 1) for (let i = 0; i < n; i++) { const x = (hacher(g, i, 6) - 0.5) * l; polygoneEncre(c, ovale(x, (hacher(g, i, 7) - 0.5) * 0.3, 0.11, 0.08, i, 0.25, 0, 9), teinte, { ep: TRAIT.detail, graine: i }); }
  } else if (m === 'bois') {
    if (degre < 3) for (const y of degre === 1 ? [-0.1, 0.1] : [0.07]) { const a = (hacher(g, 8, Math.round(y * 10)) - 0.5) * (degre === 1 ? 0.1 : 0.35); const z = rectangle((hacher(g, 9) - 0.5) * 0.15, y, l * (degre === 1 ? 1.1 : 0.7), 0.13, a); planches(c, z, { angle: a, teinte: '#8a7a68', largeur: 0.13, longueur: 2, graine: g, usure: 0.9 }); contourEncre(c, z, { ep: TRAIT.fin, graine: g }); }
    // Les bouts cassés, en échardes.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = -0.15 + i * 0.1; const x = s * l / 2; polygoneEncre(c, [{ x, y: y - 0.045 }, { x: x - s * (0.1 + 0.14 * hacher(g, i, s + 11)), y }, { x, y: y + 0.045 }], '#b39a78', { ep: TRAIT.detail, graine: i }); }
  } else for (let i = 0; i < n * (degre === 3 ? 1 : 2); i++) {
    const x = (i % n - (n - 1) / 2) * 0.17 + (hacher(g, i, 12) - 0.5) * 0.07; const y = (degre === 3 ? 0 : i < n ? -0.09 : 0.09) + (hacher(g, i, 13) - 0.5) * 0.08;
    const blanc = m === 'marbre' && hacher(g, i, 14) > 0.5; const r = degre === 3 ? 0.06 : 0.075; const z = ovale(x, y, r, r * 0.8, g + i, 0.2, hacher(g, i, 15) * 3, 8); ombreContact(c, z, 0.03, 0.5); polygoneEncre(c, z, blanc ? '#ebe5da' : ['#9a9186', '#857b70', '#aca294'][i % 3]!, { ep: TRAIT.fin, graine: i });
    if (degre > 1 && m === 'pierre' && i % 3 === 0) mousse(c, x, y, 0.045, i);
  }
  c.restore(); contourEncre(c, q, { ep: TRAIT.fin, graine: g }); c.restore();
  if (m === 'torchis' || (m === 'colombages' && degre > 1)) for (const s of [-1, 1]) eboulis(c, l, degre, s, g, m === 'colombages');
}
/** Le dessus du mur, avant qu'il perce : taches d'eau, joints creux, lichen, croûtes noires. `tour` : un point du mur, `u` de 0 à 1. */
export function ternirMur(c: Ctx, m: Matiere, age: number, tour: (u: number, d?: number) => Vec & { h: boolean; n: Vec }): void {
  const tache = m === 'marbre' ? '#8a6a2c' : m === 'pierre' ? '#3b3a2c' : '#33241a';
  for (let i = 0; i < age * 14; i++) { const p = tour(hacher(i, 41), (hacher(i, 42) - 0.5) * 0.24); voile(c, p.x, p.y, 0.28, tache, 0.15 + 0.06 * age); }
  if (m === 'bois' || m === 'colombages') for (let i = 0; i < age * 22; i++) { const p = tour(hacher(i, 43), (hacher(i, 44) - 0.5) * 0.3); const l = 0.12 + 0.2 * hacher(i, 45); filet(c, p.h ? [{ x: p.x - l, y: p.y }, { x: p.x + l, y: p.y + 0.01 }] : [{ x: p.x, y: p.y - l }, { x: p.x + 0.01, y: p.y + l }], alpha(i % 3 ? '#b9b0a2' : '#1d120c', i % 3 ? 0.35 : 0.7), 0.012); }
  if (m === 'pierre') for (let i = 0; i < age * 3; i++) { const p = tour(hacher(i, 46), (hacher(i, 47) - 0.5) * 0.2); c.save(); c.globalAlpha = 0.6; lichen(c, p.x, p.y, 0.035 + 0.01 * age, i); c.restore(); }
  if (m === 'pierre' || m === 'marbre') { const joints = creux(c, Array.from({ length: (m === 'pierre' ? 130 : 70) * (age - 1) }, (_, i) => tour(hacher(i, 46, 2), (hacher(i, 47, 2) - 0.5) * 0.28))); filMousse(c, joints, 0.014 + 0.004 * age); herbes(c, joints, (age - 1) * 4, 0.04 + 0.014 * age, false); }
  if (m === 'marbre' && age > 1) for (let i = 0; i < age * 7; i++) { const p = tour(hacher(i, 48), (hacher(i, 49) - 0.5) * 0.28); voile(c, p.x, p.y, 0.17, '#141010', 0.6); }
  if (age > 1) for (let i = 0; i < age * (m === 'bois' ? 3 : 8); i++) { const p = tour(hacher(i, 51), 0.16); fente(c, p.x, p.y, 0.3, Math.atan2(-p.n.y, -p.n.x) + (hacher(i, 52) - 0.5), i, 0.016 + 0.004 * age); }
}

/** La table aux vivres : un pain, des pommes, un fromage, un jambon. */
export function vivres(c: Ctx, x: number, y: number, age: number): void {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  const q = rectangleArrondi(0, 0, 1.3, 0.78, 0.04); ombreContact(c, q, 0.14, 0.55); planches(c, q, { teinte: age < 3 ? '#a5703f' : age === 3 ? '#7c6c5a' : '#6f6356', largeur: 0.2, longueur: 3, graine: 6, usure: age < 3 ? 0.2 : 0.8 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 4 });
  const moisi = (px: number, py: number, r: number, g: number): void => { for (let i = 0; i < 8; i++) { const p = rayonne(hacher(g, i) * 6.283, r * 0.75 * Math.sqrt(hacher(g, i, 2))); remplir(c, ovale(px + p.x, py + p.y, r * 0.24, r * 0.21, i, 0.2, 0, 10), alpha(['#7f9a7a', '#dfe4da', '#5f7f74'][i % 3]!, 0.85)); } };
  const tacheDe = (px: number, py: number, r: number): void => voile(c, px, py, r, '#1f140e', 0.5);
  const lieux = { pain: [-0.42, -0.14], pommes: [-0.3, 0.2], fromage: [0.13, -0.15], jambon: [0.36, 0.15] } as const;
  if (age >= 2) for (const [px, py] of Object.values(lieux)) tacheDe(px, py, 0.2);
  if (age < 3) {
    const [px, py] = lieux.pain; const p = ovale(px, py, 0.17 - 0.015 * age, 0.125 - 0.012 * age, 2, 0.04, 0.2, 26); ombreContact(c, p, 0.05, 0.5); polygoneEncre(c, p, ['#c98a42', '#a98052', '#5d4a38'][age]!, { ep: TRAIT.fin, graine: 2 }); for (const d of [-0.07, 0, 0.07]) filet(c, [{ x: px + d - 0.025, y: py - 0.06 }, { x: px + d + 0.025, y: py + 0.06 }], alpha(age ? '#4a3a2a' : '#f0cf94', 0.9), 0.018); if (age) moisi(px, py, 0.13, 3);
    const [ax, ay] = lieux.pommes; for (let i = 0; i < 4; i++) { const [ux, uy] = [ax + (i % 2 ? 0.07 : -0.07) + (i > 1 ? 0.1 : 0), ay + (i > 1 ? -0.03 : 0.06)]; const r = 0.066 - 0.009 * age; const a = ovale(ux, uy, r, r * 0.95, i, age ? 0.14 : 0.03, 0, 18); ombreContact(c, a, 0.03, 0.5); polygoneEncre(c, a, [['#c93a2c', '#d9a83a'], ['#8a4a2c', '#8a6a34'], ['#3d2a20', '#47331f']][age]![i % 2]!, { ep: TRAIT.fin, graine: i }); filet(c, [{ x: ux, y: uy }, { x: ux + 0.02, y: uy - 0.025 }], '#3a2416', 0.012); if (age === 1 && i % 2) moisi(ux, uy, 0.05, i + 9); }
    const [fx, fy] = lieux.fromage; const f = ovale(fx, fy, 0.14, 0.13, 4, 0.02, 0, 28); ombreContact(c, f, 0.05, 0.5); polygoneEncre(c, f, ['#ecc968', '#d0b166', '#8d7a4c'][age]!, { ep: TRAIT.fin, graine: 4 }); if (!age) { remplir(c, [{ x: fx, y: fy }, { x: fx + 0.15, y: fy - 0.05 }, { x: fx + 0.14, y: fy + 0.07 }], '#8a5c34'); } else moisi(fx, fy, 0.05 + 0.05 * age, 7);
    const [jx, jy] = lieux.jambon; const j = ovale(jx, jy, 0.17, 0.115, 5, 0.06, -0.3, 26); ombreContact(c, j, 0.05, 0.5); polygoneEncre(c, j, ['#b5533a', '#7c4030', '#2e1d18'][age]!, { ep: TRAIT.fin, graine: 5 }); remplir(c, ovale(jx - 0.01, jy - 0.01, 0.11, 0.07, 6, 0.05, -0.3, 22), ['#d9775a', '#8f5340', '#3d2720'][age]!); polygoneEncre(c, ovale(jx - 0.02, jy, 0.024, 0.022, 1, 0, 0, 12), '#efe2c4', { ep: 0.01 }); if (age === 2) moisi(jx, jy, 0.09, 11);
    if (age) for (let i = 0; i < 6; i++) { const [mx, my] = [(hacher(i, 130) - 0.5) * 1.2, (hacher(i, 131) - 0.5) * 0.7]; remplir(c, ovale(mx, my, 0.014, 0.01, 1, 0, i, 8), '#15100e'); for (const s of [-1, 1]) remplir(c, ovale(mx + s * 0.013, my - 0.008, 0.012, 0.007, 1, 0, s * 0.6, 8), alpha('#dfe6ea', 0.8)); }
  } else if (age === 3) { for (let i = 0; i < 26; i++) remplir(c, ovale((hacher(i, 132) - 0.5) * 1.05, (hacher(i, 133) - 0.5) * 0.58, 0.012 + 0.012 * hacher(i, 134), 0.011, i, 0.2, 0, 8), i % 3 ? '#a98a5c' : '#1d140f'); const [jx, jy] = lieux.jambon; filet(c, [{ x: jx - 0.1, y: jy + 0.03 }, { x: jx + 0.09, y: jy - 0.03 }], PALETTE.encre, 0.045); filet(c, [{ x: jx - 0.1, y: jy + 0.03 }, { x: jx + 0.09, y: jy - 0.03 }], '#e6dcc2', 0.026); for (const s of [-1, 1]) remplir(c, ovale(jx - 0.105, jy + 0.03 + s * 0.018, 0.024, 0.02, 1, 0, 0, 10), '#e6dcc2'); }
  c.restore();
}
