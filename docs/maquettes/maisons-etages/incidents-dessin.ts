import { env } from './etages-dessin';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, polyligneEncre, TRAIT } from './rendu/encre';
import { hacher } from './rendu/alea';
import { cerner, masse, pelage, symetrique, trait, yeux } from './rendu/attelage/pinceaux';
import { courbe, ovale, rectangle } from './rendu/formes';
import { creerMeuble } from './rendu/meubles';
import { PALETTE, alpha, eclaircir } from './rendu/palette';
import { creerPersonnage } from './rendu/personnages';
import { planches } from './rendu/textures';

/** MAQUETTE SEULEMENT. Cinq incidents d'une maison : ce que l'on voit, d'où cela vient, et ce qu'on y fait. Rien ici n'est une règle. */
type Ctx = CanvasRenderingContext2D;
export type Incident = 'toit' | 'souris' | 'eau' | 'neige' | 'fumee' | 'vitre';
export const INCIDENTS: Record<Incident, { nom: string; n: number | null; mal: string; /** Dit autrement sous la neige. */ malHiver?: string; remede: string; fait: string }> = {
  toit: { nom: 'Toit', n: 2, mal: 'Le toit est troué : tout le grenier est humide, et le grain s’abîme peu à peu.', malHiver: 'Le toit est troué : la neige entre, et tout le grenier est humide et froid.', remede: 'Réparer le toit', fait: 'Le toit est refait : tout sèche, rien de plus ne s’abîme.' },
  souris: { nom: 'Souris', n: 2, mal: 'Des souris mangent un peu de grain chaque jour.', remede: 'Faire venir un chat', fait: 'Le chat veille : les souris sont parties.' },
  eau: { nom: 'Eau', n: -1, mal: 'Gros orage : l’eau entre au sous-sol. On y travaille lentement.', malHiver: 'La neige fond : l’eau entre au sous-sol. On y travaille lentement.', remede: 'Écoper au seau', fait: 'Le sol est sec. Un muret dehors l’évitera.' },
  neige: { nom: 'Neige', n: null, mal: 'La neige pèse sur le toit. Il s’use plus vite.', remede: 'Déneiger le toit', fait: 'Le toit est dégagé. Il tient bon.' },
  fumee: { nom: 'Fumée', n: 0, mal: 'La cheminée est bouchée : la fumée reste en bas.', remede: 'Ramoner', fait: 'La fumée monte de nouveau par la cheminée.' },
  vitre: { nom: 'Vitre', n: 1, mal: 'La tempête a cassé une fenêtre : la pluie et le vent entrent.', malHiver: 'La tempête a cassé une fenêtre : la neige et le froid entrent.', remede: 'Poser un volet', fait: 'Le volet ferme bien la fenêtre.' },
};
/** Une souris grise, du même pinceau que les lapins du jeu : pelage en mèches, ventre clair, oreilles rondes, yeux noirs. Museau vers +x. */
const souris = (c: Ctx, x: number, y: number, a: number, t: number, graine: number): void => {
  const robe = ['#8d8177', '#9a7f66', '#7c746f'][graine % 3]!;
  const bat = Math.sin(t * 5);
  c.save(); c.translate(x, y); c.rotate(a); c.scale(0.46, 0.46); c.lineJoin = c.lineCap = 'round';
  const corps = symetrique([[-0.5, 0.03], [-0.47, 0.13], [-0.34, 0.205], [-0.14, 0.215], [0.04, 0.17], [0.13, 0.14]]);
  c.fillStyle = alpha('#1a1030', 0.32); c.beginPath(); corps.forEach((q, i) => (i ? c.lineTo(q.x + 0.05, q.y + 0.08) : c.moveTo(q.x + 0.05, q.y + 0.08))); c.fill();
  const queue = courbe([{ x: -0.46, y: 0 }, { x: -0.68, y: 0.07 * bat }, { x: -0.9, y: -0.06 * bat }, { x: -1.1, y: 0.1 * bat }], 6);
  trait(c, queue, PALETTE.encre, 0.062); trait(c, queue, '#cf9f95', 0.036);
  for (const s of [-1, 1]) { for (const [px, d] of [[-0.36, 0.2], [0.06, 0.16]] as const) { const q = ovale(px + 0.05 * bat * s, s * (d + 0.02), 0.07, 0.035, 1, 0, 0, 14); cerner(c, [q], 0.014); c.fillStyle = '#dcb0a6'; c.beginPath(); q.forEach((m, i) => (i ? c.lineTo(m.x, m.y) : c.moveTo(m.x, m.y))); c.fill(); } }
  pelage(c, corps, robe, graine, { ep: 0.018, meches: 46, long: 0.07 });
  for (const s of [-1, 1]) masse(c, -0.28, s * 0.1, 0.15, 0.085, s * 0.12, eclaircir(robe, 0.08), graine + s, '#3a2e28');
  const tete = symetrique([[0.06, 0.1], [0.14, 0.135], [0.25, 0.125], [0.36, 0.08], [0.44, 0.04], [0.475, 0.012]]);
  for (const s of [-1, 1]) { const o = ovale(0.12, s * 0.135, 0.088, 0.082, graine, 0.02, 0, 20); cerner(c, [o], 0.016); pelage(c, o, robe, graine + 4, { meches: 0 }); polygoneEncre(c, ovale(0.125, s * 0.137, 0.052, 0.048, 2, 0, 0, 16), '#dba99e', { ep: TRAIT.detail }); }
  pelage(c, tete, eclaircir(robe, 0.06), graine + 7, { ep: 0.018, meches: 22, long: 0.045 });
  yeux(c, 0.27, 0.075, 0.021);
  c.fillStyle = '#c97f7a'; c.beginPath(); c.arc(0.47, 0, 0.022, 0, 7); c.fill();
  for (const s of [-1, 1]) for (const b of [0.5, 0.9]) trait(c, [{ x: 0.42, y: s * 0.035 }, { x: 0.45 + 0.04 * Math.cos(b * 3), y: s * (0.11 + b * 0.07) }], alpha('#f4ece0', 0.9), 0.009);
  c.restore();
};
const blob = (c: Ctx, x: number, y: number, r: number, t: string, a: number): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(t, a)); g.addColorStop(1, alpha(t, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
const P = 40;
let epaisse: HTMLCanvasElement | null = null;
/** Une neige si épaisse qu'on ne voit plus les tuiles : un manteau lisse, l'arête à peine devinée, un bourrelet bleu au bord. */
function manteau(): HTMLCanvasElement {
  const t = document.createElement('canvas'); t.width = 11.6 * P; t.height = 11 * P;
  const c = t.getContext('2d')!; c.setTransform(P, 0, 0, P, P, P); c.lineJoin = 'round';
  const haut: Vec[] = [[-0.55, -0.55], [8.2, -0.55], [9.55, 0.8], [9.55, 5.05], [-0.55, 5.05]].map(([x, y]) => ({ x: x!, y: y! }));
  const aile: Vec[] = [[-0.5, 5], [4.5, 5], [4.5, 7.2], [3.2, 8.5], [0.8, 8.5], [-0.5, 7.2]].map(([x, y]) => ({ x: x!, y: y! }));
  const pan = (q: readonly (readonly [number, number])[], teinte: string): void => { c.fillStyle = teinte; c.beginPath(); q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); };
  const forme = (z: readonly Vec[], dedans: () => void): void => {
    c.save(); c.beginPath(); z.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath();
    c.strokeStyle = '#7183ab'; c.lineWidth = 0.34; c.stroke(); c.strokeStyle = '#eaf0fa'; c.lineWidth = 0.27; c.stroke(); c.clip(); dedans();
    for (let i = 0; i < 90; i++) { const [x, y] = [hacher(i, 11) * 10 - 0.5, hacher(i, 12) * 9 - 0.5]; const r = 0.35 + 0.5 * hacher(i, 13); blob(c, x, y, r, i % 3 ? '#ffffff' : '#a8badf', i % 3 ? 0.4 : 0.26); }
    c.restore();
  };
  forme(aile, () => { pan([[-1, 4], [2, 5.8], [2, 9], [-1, 9]], '#eef3fc'); pan([[2, 5.8], [5, 4], [5, 9], [2, 9]], '#ccd8ef'); });
  c.save(); c.globalAlpha = 0.4; pan([[-0.4, 5], [4.6, 5], [4.6, 5.55], [-0.4, 5.55]], '#4f62a0'); c.restore();
  forme(haut, () => { pan([[-1, -1], [10, -1], [6.9, 2.25], [2.2, 2.25]], '#fafcff'); pan([[-1, -1], [2.2, 2.25], [-1, 5.6]], '#eef3fc'); pan([[-1, 5.6], [2.2, 2.25], [6.9, 2.25], [10, 5.6]], '#d3def3'); pan([[10, -1], [10, 5.6], [6.9, 2.25]], '#c3d0ea');
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.3; c.lineCap = 'round'; c.beginPath(); c.moveTo(2.2, 2.2); c.lineTo(6.9, 2.2); c.stroke();
    // Les lucarnes ne font plus que des bosses.
    for (const [x, y] of [[5.1, 3.5], [7.2, 3.5], [4.6, 0.9]] as const) { blob(c, x + 0.2, y + 0.15, 0.95, '#7f93c4', 0.5); blob(c, x - 0.08, y - 0.08, 0.75, '#ffffff', 1); } });
  return t;
}
/** Par-dessus la maison, dans son repère, en mètres. `k` : 1 tant que l'incident dure, puis descend à 0. */
export function dessinerIncident(c: Ctx, quoi: Incident, k: number, t: number, hiver: boolean): void {
  const fini = 1 - k;
  const qui = (x: number, y: number, angle: number, pose: 'attendre' | 'marteler' | 'creuser_pelle'): void => creerPersonnage({ graine: 4, role: 'paysan' }, { x, y, angle, pose, phase: (t / 1.1) % 1 }, 'meuble').dessiner(c, env);
  if (quoi === 'toit') {
    // Sous chaque trou : ce qui tombe du ciel, et le jour. L'eau par terre est peinte avec le grenier.
    for (const [x, y, R] of [[1.55, 1.5, 0.95], [7.1, 2.5, 0.8]] as const) {
      if (k <= 0) continue;
      if (hiver) { c.save(); c.globalAlpha = k; for (let i = 0; i < 9; i++) { const q = ovale(x + (hacher(i, 1) - 0.5) * R * 1.1, y + (hacher(i, 2) - 0.5) * R * 0.9, R * (0.24 + 0.16 * hacher(i, 3)), R * (0.2 + 0.12 * hacher(i, 4)), i, 0.2, 0, 16); c.fillStyle = i % 3 ? '#f4f8fe' : '#d5e0f4'; c.beginPath(); q.forEach((m, w) => (w ? c.lineTo(m.x, m.y) : c.moveTo(m.x, m.y))); c.fill(); } c.restore(); }
      for (let i = 0; i < 12; i++) { const u = (t * (hiver ? 0.45 : 1.5) + hacher(i, 6)) % 1; const [X, Y] = [x + (hacher(i, 7) - 0.5) * R * 1.3, y + (hacher(i, 8) - 0.5) * R]; if (hiver) { c.fillStyle = alpha('#ffffff', 0.95 * k * (1 - u)); c.beginPath(); c.arc(X + Math.sin(t + i) * 0.1, Y, 0.06 - 0.03 * u, 0, 7); c.fill(); } else { c.strokeStyle = alpha('#dff0f7', 0.8 * k * (1 - u)); c.lineWidth = 0.025; c.beginPath(); c.ellipse(X, Y, 0.04 + 0.2 * u, 0.02 + 0.11 * u, 0, 0, 7); c.stroke(); } }
    }
    if (fini > 0 && k > 0) qui(2.6, 2.1, -2.3, 'marteler');
  } else if (quoi === 'souris') {
    for (let i = 0; i < 26; i++) { c.globalAlpha = Math.min(1, k * 2); polygoneEncre(c, ovale(1.4 + Math.sin(i * 7.3) * 0.75, 1.75 + Math.cos(i * 4.1) * 0.4, 0.035, 0.022, i, 0, 0, 8), '#dfb75a', { ep: TRAIT.detail }); } c.globalAlpha = 1;
    if (k > 0.02) for (const [x, y, a, u] of [[1.9, 1.95, 2.4, 0], [1.2, 2.55, 5.3, 1], [2.9, 1.85, 3, 2], [3.7, 3.4, 0.4, 3]] as const) { const f = fini * 4; const pas = 0.05 * Math.sin(t * 5 + u * 2); souris(c, x + Math.cos(a + 2.2) * f + pas, y + Math.sin(a + 2.2) * f, f > 0.01 ? a + 2.2 : a, t + u, u + 3); }
    if (fini > 0) { c.save(); c.globalAlpha = Math.min(1, fini * 2); for (const o of creerMeuble('chat', 2.2, 2.35, 0.5, { graine: 4 })) o.dessiner(c, env); c.restore(); }
  } else if (quoi === 'eau') {
    c.save(); c.beginPath(); for (const [x, y, l, h] of [[0.2, 0.2, 5.2, 4.2], [5.6, 0.2, 3.2, 4.2], [0.2, 4.65, 3.65, 3.2], [4.15, 4.65, 4.7, 4.7], [4.15, 9.65, 4.7, 4.2]] as const) c.rect(x, y, l, h); c.clip();
    c.fillStyle = alpha('#3f6f8c', 0.62 * k); c.fillRect(0, 0, 9, 14);
    c.lineWidth = 0.03; for (let i = 0; i < 46; i++) { const [x, y] = [((i * 2.37) % 9), ((i * 3.91) % 14)]; const u = (t * 0.35 + i * 0.37) % 1; c.strokeStyle = alpha('#d8ecf4', 0.55 * k * (1 - u)); c.beginPath(); c.ellipse(x, y, 0.1 + u * 0.5, 0.05 + u * 0.26, 0, 0, 7); c.stroke(); }
    c.restore();
    if (fini > 0 && k > 0) qui(4.4, 2.6, 2.4, 'creuser_pelle');
  } else if (quoi === 'neige') {
    epaisse ??= manteau();
    // Le manteau s'ôte par plaques ; ce qui tombe fait des tas au pied des murs.
    const u = document.createElement('canvas'); u.width = epaisse.width; u.height = epaisse.height;
    const q = u.getContext('2d')!; q.drawImage(epaisse, 0, 0);
    if (fini > 0) { q.setTransform(P, 0, 0, P, P, P); q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; for (let i = 0; i < 150; i++) { const o = Math.max(0, fini * 1.9 - 0.9 * hacher(i, 5)); if (!o) continue; const z = ovale(hacher(i, 1) * 10.4 - 0.7, hacher(i, 2) * 9.6 - 0.7, 1.15 * Math.min(1, o), 0.95 * Math.min(1, o), i, 0.2, 0, 16); q.beginPath(); z.forEach((a, w) => (w ? q.lineTo(a.x, a.y) : q.moveTo(a.x, a.y))); q.fill(); } }
    c.drawImage(u, -1, -1, u.width / P, u.height / P);
    if (fini > 0.15) for (let i = 0; i < 9; i++) { const g = Math.min(1, (fini - 0.15) * 1.5); const [x, y] = i < 5 ? [0.6 + i * 1.95, -1.05 - 0.12 * hacher(i, 4)] : [9.95 + 0.1 * hacher(i, 4), 0.6 + (i - 5) * 1.15]; const [a, b] = i < 5 ? [0.95, 0.34] : [0.36, 0.66]; for (const [d, tt] of [[0.1, '#7f92c0'], [0, '#f4f8fe']] as const) { const z = ovale(x + d, y + d, a * g, b * g, i + 2, 0.16, 0, 26); if (d) { c.save(); c.globalAlpha = 0.5; c.fillStyle = tt; c.beginPath(); z.forEach((m, w) => (w ? c.lineTo(m.x, m.y) : c.moveTo(m.x, m.y))); c.fill(); c.restore(); } else polygoneEncre(c, z, tt, { ep: TRAIT.fin, graine: i, couleur: '#8b9cc6' }); } blob(c, x + a * 0.3 * g, y + b * 0.35 * g, 0.4 * g, '#a9bbe2', 0.55); }
  } else if (quoi === 'fumee') {
    c.save(); c.beginPath(); c.rect(0.15, 0.15, 5.25, 4.25); c.clip();
    for (let i = 0; i < 34; i++) { const u = (t * 0.09 + i / 34) % 1; const x = 2.8 + Math.sin(i * 2.4 + t * 0.3) * 2.5 * u; const y = 0.8 + u * 3.3 + Math.cos(i * 1.7) * 0.3; blob(c, x, y, 0.45 + u * 0.95, i % 2 ? '#a5a19b' : '#77726c', 0.95 * k * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.08))); }
    c.restore();
  } else {
    // La fenêtre du haut, à gauche : des éclats, un peu de neige, puis le volet.
    const f: Vec = { x: 0.95, y: 0 };
    if (k > 0) { c.globalAlpha = k; for (let i = 0; i < 4; i++) blob(c, f.x + Math.sin(i * 3) * 0.3, 0.35 + i * 0.18, 0.55, hiver ? '#f2f7ff' : '#3f6f8c', hiver ? 0.75 : 0.4); for (let i = 0; i < 11; i++) { const [x, y, a] = [f.x + Math.sin(i * 5.1) * 0.55, 0.42 + ((i * 0.37) % 1) * 0.75, i * 1.3]; const q = [0, 2.3, 4.1].map((b) => ({ x: x + Math.cos(a + b) * 0.08, y: y + Math.sin(a + b) * 0.08 })); polygoneEncre(c, q, '#cfe6ee', { ep: TRAIT.detail, graine: i }); }
      for (let i = 0; i < 16; i++) { const u = (t * 0.5 + i / 16) % 1; c.fillStyle = alpha('#ffffff', 0.9 * (1 - u) * k); c.beginPath(); c.arc(f.x + Math.sin(i * 4.3) * 0.5 + u * 0.4, 0.1 + u * 2.1, 0.035, 0, 7); c.fill(); } c.globalAlpha = 1; }
    if (fini > 0) { const q = rectangle(f.x, 0.02, 1.05 * Math.min(1, fini * 1.5), 0.3); planches(c, q, { angle: 0, teinte: eclaircir(PALETTE.bois, 0.1), largeur: 0.15, longueur: 2, graine: 4 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 }); if (k > 0) qui(f.x + 0.1, 0.95, -Math.PI / 2, 'marteler'); }
  }
}
