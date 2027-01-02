import type { Matiere } from './vieillir-dessin';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, remplir, TRAIT } from './rendu/encre';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { filet } from './rendu/meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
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
/** Une herbe vue d'en haut : des feuilles en étoile autour de son cœur. */
export function rosette(c: Ctx, x: number, y: number, r: number, g: number, fleur = false): void {
  c.fillStyle = alpha('#1a1030', 0.25); c.beginPath(); c.ellipse(x + r * 0.15, y + r * 0.2, r * 0.8, r * 0.7, 0, 0, 7); c.fill();
  const n = 7 + Math.floor(hacher(g, 1) * 4);
  for (let t = 0; t < 2; t++) for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + g + t * 0.4; const l = r * (t ? 0.6 : 1) * (0.75 + 0.45 * hacher(g, i, t)); const w = l * 0.16; const [b, h] = [rayonne(a, l), rayonne(a + 1.57, w)]; const m = rayonne(a + 0.12, l * 0.55);
    polygoneEncre(c, [{ x, y }, { x: x + m.x + h.x, y: y + m.y + h.y }, { x: x + b.x, y: y + b.y }, { x: x + m.x - h.x, y: y + m.y - h.y }], [PALETTE.herbeFoncee, '#6d9a3c', '#8cb54a'][(i + t) % 3]!, { ep: TRAIT.detail, graine: i });
  }
  if (fleur) { for (let i = 0; i < 6; i++) { const p = rayonne(i * 1.047, r * 0.17); remplir(c, ovale(x + p.x, y + p.y, r * 0.12, r * 0.12, 1, 0, 0, 10), g % 2 ? '#f6f0dc' : '#e9c23c'); } remplir(c, ovale(x, y, r * 0.09, r * 0.09, 1, 0, 0, 10), '#c97f22'); }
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
    for (let i = 0; i < [0, 9, 15, 20, 22][age]!; i++) { const p = i % 2 ? la(i, 80) : mouille(i, 80); lichen(c, p.x, p.y, 0.08 + 0.03 * age + 0.06 * hacher(i, 82), i); }
    if (age > 2) for (let i = 0; i < age * 3; i++) { const p = mouille(i, 84); fente(c, p.x, p.y, 0.8, hacher(i, 86) * 6.28, i, 0.024); }
    for (let i = 0; i < [0, 0, 22, 44, 90][age]!; i++) { const p = i % 3 ? mouille(i, 90) : la(i, 90); mousse(c, p.x, p.y, 0.05 + 0.022 * age, i); }
    if (age > 2) for (let i = 0; i < age - 1; i++) { const p = mouille(i, 94); const q = ovale(p.x, p.y, 0.33, 0.25, i + 4, 0.14, 0.4, 9); ombreContact(c, q, 0.09, 0.6); polygoneEncre(c, q, '#a59c90', { ep: TRAIT.moyen, graine: i }); lichen(c, p.x + 0.06, p.y, 0.09, i); }
    for (let i = 0; i < [0, 0, 5, 14, 34][age]!; i++) { const p = mouille(i, 96); rosette(c, p.x, p.y, 0.1 + 0.03 * age, i, age > 3 && i % 6 === 0); }
  } else {
    c.fillStyle = alpha('#a08a52', 0.09 * age); c.fillRect(x0, y0, L, H); c.fillStyle = alpha('#6a655c', 0.05 * age); c.fillRect(x0, y0, L, H);
    for (let i = 0; i < age * 3; i++) { const p = mouille(i, 100); voile(c, p.x, p.y, 0.3, age > 1 && i % 2 ? '#1c1816' : '#8a6a2c', 0.22 + 0.07 * age); }
    if (age > 1) for (let i = 0; i < [0, 0, 8, 18, 26][age]!; i++) { const p = i % 3 ? mouille(i, 104) : la(i, 104); fente(c, p.x, p.y, 0.5 + 0.22 * age, hacher(i, 106) * 6.28, i, 0.01 + 0.005 * age, '#3a2f2e'); }
    if (age > 2) for (let i = 0; i < (age === 3 ? 4 : 9); i++) { const p = mouille(i, 110); const trou = ovale(p.x, p.y, 0.24, 0.2, i, 0.3, 0, 8); remplir(c, trou, '#6b563c'); ombreInterne(c, trou, 0.05, 0.6); contourEncre(c, trou, { ep: TRAIT.fin, graine: i }); for (let j = 0; j < 5; j++) { const d = rayonne(hacher(i, j, 112) * 6.283, 0.3 * hacher(i, j, 113)); const q = ovale(p.x + d.x, p.y + d.y, 0.05 + 0.07 * hacher(i, j, 114), 0.05 + 0.04 * hacher(i, j, 115), i * 7 + j, 0.35, 0, 6); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, j % 2 ? '#ece6da' : '#d8cfbd', { ep: TRAIT.fin, graine: j }); } }
    for (let i = 0; i < [0, 0, 0, 7, 24][age]!; i++) { const p = mouille(i, 118); rosette(c, p.x, p.y, 0.12 + 0.08 * hacher(i, 119), i, i % 6 === 0); }
  }
  c.restore();
}

/** Une plaie du mur, vue d'en haut, dans son propre repère : `l` le long du mur, l'épaisseur en travers. `degre` : 1 la peau tombe, 2 le cœur se voit, 3 il n'y a plus rien. */
export function plaie(c: Ctx, m: Matiere, l: number, degre: number, g: number, teinte: string): void {
  const E = 0.2; const bord = (s: number): Vec[] => Array.from({ length: 6 }, (_, i) => ({ x: s * (l / 2 - 0.14 * hacher(g, i, s + 3)), y: -E + (i * 2 * E) / 5 }));
  const q = [...bord(-1), ...bord(1).reverse()];
  c.save(); c.beginPath(); q.forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.save(); c.clip();
  if (degre === 3) { terreBattue(c, rectangle(0, 0, l + 0.2, 0.6), { teinte: '#7d6a3f', graine: g }); }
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
  // Au pied : ce qui est tombé. Le torchis fond en coulées de terre ; le reste fait des débris.
  if (m === 'torchis' || (m === 'colombages' && degre > 1)) for (const s of [-1, 1]) for (let i = 0; i < 2 + degre * 2; i++) { const x = (hacher(g, i, s + 21) - 0.5) * l; const r = 0.07 + 0.05 * degre * hacher(g, i, s + 23); remplir(c, ovale(x, s * (E + 0.03 + 0.1 * hacher(g, i, s + 25)), r * 1.5, r, i, 0.22, 0, 16), alpha(assombrir(teinte, 0.12 * (i % 3)), 0.85)); }
}
/** Le dessus du mur, avant qu'il perce : taches d'eau, joints creux, lichen, croûtes noires. `tour` : un point du mur, `u` de 0 à 1. */
export function ternirMur(c: Ctx, m: Matiere, age: number, tour: (u: number, d?: number) => Vec & { h: boolean }): void {
  const tache = m === 'marbre' ? '#8a6a2c' : m === 'pierre' ? '#3b3a2c' : '#33241a';
  for (let i = 0; i < age * 14; i++) { const p = tour(hacher(i, 41), (hacher(i, 42) - 0.5) * 0.24); voile(c, p.x, p.y, 0.28, tache, 0.15 + 0.06 * age); }
  if (m === 'bois' || m === 'colombages') for (let i = 0; i < age * 22; i++) { const p = tour(hacher(i, 43), (hacher(i, 44) - 0.5) * 0.3); const l = 0.12 + 0.2 * hacher(i, 45); filet(c, p.h ? [{ x: p.x - l, y: p.y }, { x: p.x + l, y: p.y + 0.01 }] : [{ x: p.x, y: p.y - l }, { x: p.x + 0.01, y: p.y + l }], alpha(i % 3 ? '#b9b0a2' : '#1d120c', i % 3 ? 0.35 : 0.7), 0.012); }
  if (m === 'pierre') for (let i = 0; i < age * 11; i++) { const p = tour(hacher(i, 46), (hacher(i, 47) - 0.5) * 0.26); if (i % 2) lichen(c, p.x, p.y, 0.05 + 0.02 * age, i); else if (age > 1) mousse(c, p.x, p.y, 0.05 + 0.015 * age, i); }
  if (m === 'marbre' && age > 1) for (let i = 0; i < age * 7; i++) { const p = tour(hacher(i, 48), (hacher(i, 49) - 0.5) * 0.28); voile(c, p.x, p.y, 0.17, '#141010', 0.6); }
  if (age > 1) for (let i = 0; i < age * (m === 'bois' ? 3 : 8); i++) { const p = tour(hacher(i, 51), 0.16); fente(c, p.x, p.y, 0.3, p.h ? (p.y < tour(0.5).y ? 1.57 : -1.57) : hacher(i, 52) * 6.28, i, 0.016 + 0.004 * age); }
}

/** La table aux vivres : un pain, des pommes, un fromage, un jambon. */
export function vivres(c: Ctx, x: number, y: number, age: number): void {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  const q = rectangleArrondi(0, 0, 1.3, 0.78, 0.04); ombreContact(c, q, 0.14, 0.55); planches(c, q, { teinte: ['#a5703f', '#98714b', '#8a7258', '#7c6c5a', '#6f6356'][age]!, largeur: 0.2, longueur: 3, graine: 6, usure: 0.2 * age }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 4 });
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
