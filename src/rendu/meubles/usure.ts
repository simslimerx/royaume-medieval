import type { Env, ObjetScene, Vec } from '../contrat';
import { creerCanevas } from '../canevas';
import { hacher } from '../alea';
import { TRAIT, contourEncre, polygoneEncre, polyligneEncre, remplir } from '../encre';
import { ovale, rectangle } from '../formes';
import { alpha } from '../palette';
import { ombreContact } from '../volume';
import { lichen } from '../maison/decrepit';

/**
 * Un meuble ABÎMÉ, celui d'une maison délabrée, vieilli selon sa matière et sans le redessiner : on peint le meuble à part, puis on l'abîme. Il sert encore,
 * un peu moins bien. Dans une maison neuve, patinée ou usée, les meubles restent intacts et rien de ceci ne tourne.
 */
type Ctx = CanvasRenderingContext2D;
type Etoffe = 'bois' | 'tissu' | 'fer' | 'cuivre' | 'pierre';
const AGE = 3;
/** De quoi il est fait, du plus visible au moins. */
const faitDe = (type: string): readonly Etoffe[] => (/^(tapis|paillasse|peau|tapisserie|tenture)/.test(type) ? ['tissu'] : /cuivre|baignoire/.test(type) ? ['cuivre'] : /foyer|atre|four|pierre|marbre|cheminee|poele|evier/.test(type) ? ['pierre'] : /enclume|lanterne|candelabre|chandelier|fer/.test(type) ? ['fer'] : /^(lit|berceau|fauteuil|banquette)/.test(type) ? ['bois', 'tissu'] : /coffre|malle/.test(type) ? ['bois', 'fer'] : ['bois']);
const MARGE = 0.9;

export function abimer(objets: readonly ObjetScene[], type: string, l: number, h: number, graine: number): ObjetScene[] {
  const i = objets.findIndex((o) => o.couche === 'meuble' || o.couche === 'tapis');
  return objets.map((o, k) => (k === i ? { ...o, dessiner: (ctx: Ctx, env: Env) => dessinerAbime(ctx, env, o, faitDe(type), l, h, graine % 991) } : o));
}
function dessinerAbime(ctx: Ctx, env: Env, o: ObjetScene, de: readonly Etoffe[], l: number, h: number, g: number): void {
  const K = Math.max(40, Math.min(200, env.pxParM ?? 100));
  const [L, H] = [l + MARGE, h + MARGE];
  const toile = (): [HTMLCanvasElement, Ctx] => { const q = creerCanevas(Math.ceil(L * K), Math.ceil(H * K)); const c = q.getContext('2d', { willReadFrequently: true })!; c.setTransform(K, 0, 0, K, q.width / 2, q.height / 2); c.lineJoin = c.lineCap = 'round'; return [q, c]; };
  let q: HTMLCanvasElement;
  try { q = abime(toile, env, o, de, l, h, L, H, g); } catch { o.dessiner(ctx, env); return; }
  ctx.save();
  if (de[0] !== 'bois' && de[0] !== 'fer') { ctx.drawImage(q, -L / 2, -H / 2, L, H); if (de[0] === 'pierre') miettes(ctx, l, h, 9, g, '#9a9186'); ctx.restore(); return; }
  // Une cassure en dents de scie, en travers du plus long côté ; chaque morceau glisse et tourne un peu.
  const long = l >= h;
  const [A, B] = long ? [l, h] : [h, l];
  const droit = (x: number): Vec[] => [0, 1].map((i) => ({ x, y: (i - 0.5) * (B + MARGE) }));
  const bords = [droit(-A), Array.from({ length: 9 }, (_, i) => ({ x: 0.27 * A + (hacher(g, i, 80) - 0.5) * 0.14 * Math.min(1, A), y: (i / 8 - 0.5) * (B + MARGE) })), droit(A)];
  miettes(ctx, l, h, 12, g, '#a08a6c');
  for (let i = 0; i < 2; i++) {
    const s = i - 0.5;
    const a = (hacher(g, i, 90) - 0.5) * 0.25 + s * 0.045;
    ctx.save();
    if (!long) ctx.rotate(Math.PI / 2);
    ctx.translate(s * 0.027 * A, (hacher(g, i, 91) - 0.5) * 0.09);
    ctx.rotate(a);
    ctx.beginPath(); [...bords[i]!, ...[...bords[i + 1]!].reverse()].forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.clip();
    if (!long) ctx.rotate(-Math.PI / 2);
    ctx.drawImage(q, -L / 2, -H / 2, L, H);
    ctx.restore();
  }
  ctx.restore();
}
/** Le meuble abîmé, entier, sur sa propre toile, avec de la marge tout autour. */
function abime(toile: () => [HTMLCanvasElement, Ctx], env: Env, o: ObjetScene, de: readonly Etoffe[], l: number, h: number, L: number, H: number, g: number): HTMLCanvasElement {
  const [q, c0] = toile();
  o.dessiner(c0, env);
  const principal = de[0]!;
  const au = (i: number, k: number): Vec => ({ x: (hacher(g, i, k) - 0.5) * l * 0.94, y: (hacher(g, i, k + 1) - 0.5) * h * 0.94 });
  const n = (x: number): number => Math.max(1, Math.round(x * l * h * AGE));
  const poser = (ctx: Ctx, img: HTMLCanvasElement): void => ctx.drawImage(img, -L / 2, -H / 2, L, H);
  // Tout se peint sur un calque, puis on ne garde que ce qui tombe sur le meuble lui-même : jamais sur son ombre.
  const plein = creerCanevas(q.width, q.height);
  const px = c0.getImageData(0, 0, q.width, q.height);
  for (let i = 3; i < px.data.length; i += 4) px.data[i] = px.data[i]! > 205 ? 255 : 0;
  plein.getContext('2d')!.putImageData(px, 0, 0);
  const [calque, c] = toile();
  const literie = de.includes('tissu') && principal === 'bois';
  if (principal === 'bois' || principal === 'tissu') {
    const [v, w] = toile();
    poser(w, plein);
    w.globalCompositeOperation = 'saturation'; w.fillStyle = '#808080'; w.fillRect(-L, -H, 2 * L, 2 * H);
    c.globalAlpha = principal === 'bois' ? 0.5 : 0.3; poser(c, v); c.globalAlpha = 1;
    c.fillStyle = alpha(principal === 'bois' ? '#3a2c20' : '#4a3f26', 0.05 * AGE); c.fillRect(-L, -H, 2 * L, 2 * H);
  }
  const tache = (p: Vec, r: number, t: string, f: number): void => { const d = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); d.addColorStop(0, alpha(t, f)); d.addColorStop(0.65, alpha(t, f * 0.75)); d.addColorStop(1, alpha(t, 0)); c.fillStyle = d; c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r); };
  for (const m of de) {
    if (m === 'bois') {
      for (let i = 0; i < n(1.6); i++) tache(au(i, 10), 0.17, '#2a1b12', 0.28);
      const long = l >= h;
      const nb = literie ? 8 : Math.round(4 + l * h * 5);
      for (let i = 0; i < nb; i++) {
        const p = au(i, 20);
        if (literie) p.x = (i % 2 ? 1 : -1) * (l / 2 - 0.05);
        const w = (0.08 + 0.16 * hacher(g, i, 22)) * Math.max(l, h);
        const k = 0.018 * (hacher(g, i, 23) - 0.5);
        polyligneEncre(c, long && !literie ? [{ x: p.x - w, y: p.y }, { x: p.x, y: p.y + k }, { x: p.x + w, y: p.y - k }] : [{ x: p.x, y: p.y - w }, { x: p.x + k, y: p.y }, { x: p.x - k, y: p.y + w }], { couleur: '#1a100b', ep: 0.013, graine: i });
      }
    } else if (m === 'tissu') for (let i = 0; i < n(1.7); i++) tache(au(i, 30), 0.17, i % 3 ? '#4d3f22' : '#5f7250', 0.42);
    else if (m === 'fer') for (let i = 0; i < (principal === 'fer' ? 60 : 16); i++) { const p = au(i, 40); if (principal !== 'fer') p.x = [-0.34, 0, 0.34][i % 3]! * l + (hacher(g, i, 43) - 0.5) * 0.05; tache(p, 0.08, i % 2 ? '#a4511f' : '#7a3514', 0.75); }
    else if (m === 'cuivre') { c.fillStyle = alpha('#4f8f7c', 0.42); c.fillRect(-L, -H, 2 * L, 2 * H); for (let i = 0; i < 26; i++) tache(au(i, 50), 0.05 + 0.03 * hacher(g, i, 52), i % 3 ? '#6fb39c' : '#3d5f4e', 0.7); }
    else {
      for (let i = 0; i < n(3); i++) tache(au(i, 60), 0.15, '#1d1814', 0.3);
      for (let i = 0; i < AGE; i++) { const p = au(i, 62); c.globalAlpha = 0.7; lichen(c, p.x, p.y, 0.06, i); c.globalAlpha = 1; }
      for (let i = 0; i < AGE; i++) { const p = au(i, 64); const a = hacher(g, i, 66) * 6.28; polyligneEncre(c, [0, 1, 2, 3].map((j) => ({ x: p.x + Math.cos(a + (j % 2) * 0.5) * j * 0.07, y: p.y + Math.sin(a + (j % 2) * 0.5) * j * 0.07 })), { couleur: '#1a100b', ep: 0.014, graine: i }); }
    }
  }
  c.globalCompositeOperation = 'destination-in'; poser(c, plein);
  poser(c0, calque);
  // Les trous de mites, puis les lambeaux du bord.
  const trous = de.includes('tissu') ? 10 * Math.max(0.7, l * h * 0.6) : 0;
  for (let i = 0; i < trous; i++) {
    const p = au(i, 70);
    if (principal === 'bois') p.y = Math.abs(p.y) * 0.9 - h * 0.05;
    const r = 0.057 * (0.6 + hacher(g, i, 72));
    const z = ovale(p.x, p.y, r, r * 0.85, i, 0.3, hacher(g, i, 73) * 3, 11);
    c0.save(); c0.globalCompositeOperation = principal === 'bois' ? 'source-atop' : 'destination-out'; remplir(c0, z, principal === 'bois' ? '#3b2c20' : '#000'); c0.restore();
    c0.save(); c0.globalCompositeOperation = 'source-atop'; contourEncre(c0, z, { ep: 0.012, graine: i }); c0.restore();
  }
  if (principal === 'tissu') {
    c0.save(); c0.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      const s = i % 4; const u = hacher(g, i, 75) - 0.5; const d = (0.07 + 0.09 * hacher(g, i, 76)) * 2; const w = 0.03 + 0.05 * hacher(g, i, 77);
      const signe = s % 2 ? 1 : -1;
      remplir(c0, s < 2 ? [{ x: u * l - w, y: signe * (h / 2 + 0.05) }, { x: u * l, y: signe * (h / 2 - d) }, { x: u * l + w, y: signe * (h / 2 + 0.05) }] : [{ x: signe * (l / 2 + 0.05), y: u * h - w }, { x: signe * (l / 2 - d), y: u * h }, { x: signe * (l / 2 + 0.05), y: u * h + w }], '#000');
    }
    c0.restore();
  }
  return q;
}
function miettes(c: Ctx, l: number, h: number, n: number, g: number, t: string): void { for (let i = 0; i < n; i++) { const a = hacher(g, i, 95) * 6.283; const d = 0.42 + 0.22 * hacher(g, i, 96); const z = rectangle(Math.cos(a) * (l * d + 0.05), Math.sin(a) * (h * d + 0.05), 0.05 + 0.09 * hacher(g, i, 97), 0.03, hacher(g, i, 98) * 3); ombreContact(c, z, 0.02, 0.4); polygoneEncre(c, z, t, { ep: TRAIT.detail, graine: i }); } }
