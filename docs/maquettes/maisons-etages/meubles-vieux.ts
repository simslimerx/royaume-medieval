import { lichen } from './decrepit-dessin';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, remplir, TRAIT } from './rendu/encre';
import { envPourHeure } from './rendu/env';
import { ovale, rectangle } from './rendu/formes';
import { creerMeuble } from './rendu/meubles';
import { alpha } from './rendu/palette';
import { ombreContact } from './rendu/volume';

/** MAQUETTE SEULEMENT. N'importe quel meuble du jeu, vieilli selon sa matière, sans le redessiner : on peint le meuble à part, puis on l'abîme. */
type Ctx = CanvasRenderingContext2D;
export type Etoffe = 'bois' | 'tissu' | 'fer' | 'cuivre' | 'pierre';
/** Un meuble suit la maison : intact tant qu'elle n'est que patinée ou usée, abîmé quand elle est délabrée, brisé quand elle est en ruine. */
export const ETATS = [{ nom: 'Intact', maison: 'Maison neuve, patinée ou usée', age: 0 }, { nom: 'Abîmé', maison: 'Maison délabrée', age: 3 }, { nom: 'Brisé', maison: 'Maison en ruine', age: 4 }] as const;
export const ageMeuble = (maison: number): number => (maison < 3 ? 0 : maison);
export const SIGNES: Record<Etoffe, readonly [string, string, string]> = {
  bois: ['Le bois est net.', 'Le bois est gris, fendu, et un morceau a cassé.', 'Il est en morceaux.'],
  tissu: ['Le tissu a ses couleurs.', 'Le tissu est taché et troué par les mites.', 'Il ne reste que des loques.'],
  fer: ['Le fer brille.', 'Le fer rouille.', 'Le fer est mangé par la rouille.'],
  cuivre: ['Le cuivre brille.', 'Le cuivre a verdi.', 'Il est vert et percé.'],
  pierre: ['La pierre est propre.', 'La pierre se fend et prend du lichen.', 'Fendue, mais encore debout.'],
};
export const MEUBLES_VIEUX: readonly { type: string; nom: string; de: readonly Etoffe[]; l: number; h: number; modele?: number }[] = [
  { type: 'lit_planches', nom: 'Lit', de: ['bois', 'tissu'], l: 1.1, h: 2.05 }, { type: 'armoire', nom: 'Armoire', de: ['bois'], l: 1.3, h: 0.6 }, { type: 'table_bois', nom: 'Table', de: ['bois'], l: 1.6, h: 0.9 }, { type: 'chaise', nom: 'Chaise', de: ['bois'], l: 0.5, h: 0.5 },
  { type: 'tapis_noue', nom: 'Tapis', de: ['tissu'], l: 1.9, h: 1.3 }, { type: 'coffre', nom: 'Coffre', de: ['bois', 'fer'], l: 0.9, h: 0.5 }, { type: 'chaudron_cuivre', nom: 'Chaudron', de: ['cuivre'], l: 0.6, h: 0.6 }, { type: 'atre_pierre', nom: 'Âtre', de: ['pierre'], l: 1.4, h: 0.7 },
];
const K = 120; const env = { ...envPourHeure(13), pxParM: K };
const toile = (l: number, h: number): [HTMLCanvasElement, Ctx] => { const q = document.createElement('canvas'); q.width = Math.ceil(l * K); q.height = Math.ceil(h * K); const c = q.getContext('2d')!; c.setTransform(K, 0, 0, K, q.width / 2, q.height / 2); c.lineJoin = c.lineCap = 'round'; return [q, c]; };
const images = new Map<string, HTMLCanvasElement>();

/** Le meuble abîmé, entier, sur sa propre toile, avec de la marge tout autour. */
function abime(type: string, modele: number, graine: number, de: readonly Etoffe[], age: number, l: number, h: number, eteint: boolean): HTMLCanvasElement {
  const cle = [type, modele, graine, de, age, eteint].join(); const vu = images.get(cle); if (vu) return vu;
  const [L, H] = [l + 0.9, h + 0.9]; const [q, c] = toile(L, H); const g = graine;
  for (const o of creerMeuble(type, 0, 0, 0, { modele, graine, ...((age || eteint) && { feu: 'vide' as const }) })) o.dessiner(c, env);
  const au = (i: number, k: number): Vec => ({ x: (hacher(g, i, k) - 0.5) * l * 0.94, y: (hacher(g, i, k + 1) - 0.5) * h * 0.94 });
  const n = (x: number): number => Math.max(1, Math.round(x * l * h * age)); const principal = de[0]!;
  if (age) {
    // Tout se peint sur un calque, puis on ne garde que ce qui tombe sur le meuble lui-même : jamais sur son ombre.
    const plein = document.createElement('canvas'); plein.width = q.width; plein.height = q.height; const m0 = plein.getContext('2d')!; const px = c.getImageData(0, 0, q.width, q.height); for (let i = 3; i < px.data.length; i += 4) px.data[i] = px.data[i]! > 205 ? 255 : 0; m0.putImageData(px, 0, 0);
    const [calque, e] = toile(L, H); const c0 = c; const poser = (ctx: Ctx, img: HTMLCanvasElement): void => ctx.drawImage(img, -L / 2, -H / 2, L, H);
    const literie = de.includes('tissu') && principal === 'bois';
    if (principal === 'bois' || principal === 'tissu') { const [v, w] = toile(L, H); poser(w, plein); w.globalCompositeOperation = 'saturation'; w.fillStyle = '#808080'; w.fillRect(-L, -H, 2 * L, 2 * H); e.globalAlpha = principal === 'bois' ? [0, 0, 0, 0.5, 0.62][age]! : [0, 0, 0, 0.3, 0.42][age]!; poser(e, v); e.globalAlpha = 1; e.fillStyle = alpha(principal === 'bois' ? '#3a2c20' : '#4a3f26', 0.05 * age); e.fillRect(-L, -H, 2 * L, 2 * H); }
    { const c = e; const tache = (p: Vec, r: number, t: string, f: number): void => { const d = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); d.addColorStop(0, alpha(t, f)); d.addColorStop(0.65, alpha(t, f * 0.75)); d.addColorStop(1, alpha(t, 0)); c.fillStyle = d; c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r); };
    for (const m of de) {
      if (m === 'bois') {
        for (let i = 0; i < n(1.6); i++) tache(au(i, 10), 0.17, '#2a1b12', 0.28);
        const long = l >= h; const nb = literie ? 8 : Math.round(4 + l * h * 5);
        for (let i = 0; i < nb; i++) { const p = au(i, 20); if (literie) { const s = i % 2 ? 1 : -1; p.x = s * (l / 2 - 0.05); } const w = (0.08 + 0.16 * hacher(g, i, 22)) * Math.max(l, h); const k = 0.018 * (hacher(g, i, 23) - 0.5); const z = long && !literie ? [{ x: p.x - w, y: p.y }, { x: p.x, y: p.y + k }, { x: p.x + w, y: p.y - k }] : [{ x: p.x, y: p.y - w }, { x: p.x + k, y: p.y }, { x: p.x - k, y: p.y + w }]; polyligneEncre(c, z, { couleur: '#1a100b', ep: 0.009 + 0.004 * (age - 2), graine: i }); }
      } else if (m === 'tissu') { for (let i = 0; i < n(1.7); i++) tache(au(i, 30), 0.17, i % 3 ? '#4d3f22' : '#5f7250', 0.42); }
      else if (m === 'fer') { const nb = principal === 'fer' ? 60 : 16; for (let i = 0; i < nb; i++) { const p = au(i, 40); if (principal !== 'fer') p.x = [-0.34, 0, 0.34][i % 3]! * l + (hacher(g, i, 43) - 0.5) * 0.05; tache(p, 0.05 + 0.01 * age, i % 2 ? '#a4511f' : '#7a3514', 0.75); } }
      else if (m === 'cuivre') { c.fillStyle = alpha('#4f8f7c', age === 3 ? 0.42 : 0.55); c.fillRect(-L, -H, 2 * L, 2 * H); for (let i = 0; i < 26 * (age - 2); i++) tache(au(i, 50), 0.05 + 0.03 * hacher(g, i, 52), i % 3 ? '#6fb39c' : '#3d5f4e', 0.7); }
      else { for (let i = 0; i < n(3); i++) tache(au(i, 60), 0.15, '#1d1814', 0.3); for (let i = 0; i < age; i++) { const p = au(i, 62); c.globalAlpha = 0.7; lichen(c, p.x, p.y, 0.06, i); c.globalAlpha = 1; } for (let i = 0; i < age; i++) { const p = au(i, 64); const a = hacher(g, i, 66) * 6.28; polyligneEncre(c, [0, 1, 2, 3].map((j) => ({ x: p.x + Math.cos(a + (j % 2) * 0.5) * j * 0.07, y: p.y + Math.sin(a + (j % 2) * 0.5) * j * 0.07 })), { couleur: '#1a100b', ep: 0.014, graine: i }); } }
    } }
    e.globalCompositeOperation = 'destination-in'; e.globalAlpha = 1; poser(e, plein); poser(c0, calque);
    // Ce qui manque : les trous de mites, puis les lambeaux ; le coin qui a cassé.
    const trous = de.includes('tissu') ? [0, 0, 0, 10, 24][age]! * Math.max(0.7, l * h * 0.6) : principal === 'cuivre' && age === 4 ? 4 : 0;
    for (let i = 0; i < trous; i++) { const p = au(i, 70); if (principal === 'bois') p.y = Math.abs(p.y) * 0.9 - h * 0.05; const r = (0.018 + 0.013 * age) * (0.6 + hacher(g, i, 72)); const z = ovale(p.x, p.y, r, r * 0.85, i, 0.3, hacher(g, i, 73) * 3, 11); c.save(); c.globalCompositeOperation = principal === 'bois' ? 'source-atop' : 'destination-out'; remplir(c, z, principal === 'bois' ? '#3b2c20' : '#000'); c.restore(); c.save(); c.globalCompositeOperation = 'source-atop'; contourEncre(c, z, { ep: 0.012, graine: i }); c.restore(); }
    if (principal === 'tissu' && age > 2) { c.save(); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < (age - 2) * 9; i++) { const s = i % 4; const u = hacher(g, i, 75) - 0.5; const d = (0.07 + 0.09 * hacher(g, i, 76)) * (age - 1); const w = 0.03 + 0.05 * hacher(g, i, 77); const z: Vec[] = s < 2 ? [{ x: u * l - w, y: (s ? 1 : -1) * (h / 2 + 0.05) }, { x: u * l, y: (s ? 1 : -1) * (h / 2 - d) }, { x: u * l + w, y: (s ? 1 : -1) * (h / 2 + 0.05) }] : [{ x: (s === 2 ? 1 : -1) * (l / 2 + 0.05), y: u * h - w }, { x: (s === 2 ? 1 : -1) * (l / 2 - d), y: u * h }, { x: (s === 2 ? 1 : -1) * (l / 2 + 0.05), y: u * h + w }]; remplir(c, z, '#000'); } c.restore(); }
  }
  images.set(cle, q); return q;
}
/** `l`, `h` : la taille du meuble. Le bois brisé se sépare en morceaux ; les autres matières s'usent sur place. */
export function dessinerVieux(c: Ctx, type: string, x: number, y: number, angle: number, age: number, de: readonly Etoffe[], l: number, h: number, o: { modele?: number; graine?: number; k?: number; eteint?: boolean } = {}): void {
  const g = o.graine ?? 5; const q = abime(type, o.modele ?? 0, g, de, age, l, h, !!o.eteint); const [L, H] = [l + 0.9, h + 0.9];
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(o.k ?? 1, o.k ?? 1);
  const casse = de[0] === 'bois' || de[0] === 'fer';
  if (!casse || age < 3) { c.drawImage(q, -L / 2, -H / 2, L, H); if (de[0] === 'pierre' && age > 2) miettes(c, l, h, age * 3, g, '#9a9186'); c.restore(); return; }
  // Des cassures en dents de scie, en travers du plus long côté ; chaque morceau glisse et tourne un peu.
  const long = l >= h; const [A, B] = long ? [l, h] : [h, l]; const coupes = age === 3 ? [0.27] : [-0.2, 0.19];
  const dents = (u: number, s: number): Vec[] => Array.from({ length: 9 }, (_, i) => ({ x: u * A + (hacher(g, i, s) - 0.5) * 0.14 * Math.min(1, A), y: (i / 8 - 0.5) * (B + 0.9) }));
  const bords = [Array.from({ length: 2 }, (_, i) => ({ x: -A, y: (i - 0.5) * (B + 0.9) })), ...coupes.map((u, i) => dents(u, 80 + i)), Array.from({ length: 2 }, (_, i) => ({ x: A, y: (i - 0.5) * (B + 0.9) }))];
  miettes(c, l, h, age * 4, g, '#a08a6c');
  for (let i = 0; i < bords.length - 1; i++) {
    const s = i - (bords.length - 2) / 2; const f = age === 3 ? 0.45 : 1; const a = (hacher(g, i, 90) - 0.5) * 0.55 * f + s * 0.1 * f; const [dx, dy] = [s * 0.1 * f * A * 0.6, (hacher(g, i, 91) - 0.5) * 0.2 * f];
    c.save(); if (!long) c.rotate(Math.PI / 2); c.translate(dx, dy); c.rotate(a); c.beginPath(); [...bords[i]!, ...[...bords[i + 1]!].reverse()].forEach((p) => c.lineTo(p.x, p.y)); c.closePath(); c.clip(); if (!long) c.rotate(-Math.PI / 2); c.drawImage(q, -L / 2, -H / 2, L, H); c.restore();
  }
  c.restore();
}
function miettes(c: Ctx, l: number, h: number, n: number, g: number, t: string): void { for (let i = 0; i < n; i++) { const a = hacher(g, i, 95) * 6.283; const d = 0.42 + 0.22 * hacher(g, i, 96); const z = rectangle(Math.cos(a) * (l * d + 0.05), Math.sin(a) * (h * d + 0.05), 0.05 + 0.09 * hacher(g, i, 97), 0.03, hacher(g, i, 98) * 3); ombreContact(c, z, 0.02, 0.4); polygoneEncre(c, z, t, { ep: TRAIT.detail, graine: i }); } }
/** Les huit meubles en rang, ou un seul de près. */
export function dessinerUsure(c: Ctx, x: number, y: number, seul: number, age: number): void {
  const mettre = (i: number, px: number, py: number, k: number): void => { const m = MEUBLES_VIEUX[i]!; dessinerVieux(c, m.type, x + px, y + py, 0, age, m.de, m.l, m.h, { k, graine: 5 + i }); };
  if (seul >= 0) { const m = MEUBLES_VIEUX[seul]!; mettre(seul, 2.75, 2.3, Math.min(2.6, 3.2 / m.l, 2.9 / m.h)); return; }
  for (let i = 0; i < 8; i++) { const m = MEUBLES_VIEUX[i]!; mettre(i, 0.95 + (i % 4) * 1.25, i < 4 ? 1.3 : 3.3, Math.min(1.25, 1.1 / m.l, 1.65 / m.h)); }
}
