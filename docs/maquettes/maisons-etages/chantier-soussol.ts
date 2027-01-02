import { type Batie, type Image, PX, env } from './etages-dessin';
import { hacher } from './rendu/alea';
import type { Vec } from './rendu/contrat';
import { contourEncre, polygoneEncre, TRAIT } from './rendu/encre';
import { ovale, rectangle } from './rendu/formes';
import { PALETTE, alpha } from './rendu/palette';
import { creerPersonnage } from './rendu/personnages';
import { terreBattue } from './rendu/textures';
import { ombreInterne } from './rendu/volume';

/** MAQUETTE SEULEMENT. Le chantier d'une pièce de sous-sol, joué en accéléré : on choisit la zone, il creuse case par case, puis monte les murs et pose le plancher. */
type Ctx = CanvasRenderingContext2D;
export const ZONE = { x: 4.15, y: 4.65, l: 5, h: 4 };
const JOURS = 5;
/** Secondes de chaque étape, en accéléré. */
const DUREES = { creuser: 20, murs: 5, sol: 4 };
export const TOTAL = DUREES.creuser + DUREES.murs + DUREES.sol;
export function etapeDe(s: number | null): { nom: 'zone' | 'creuser' | 'murs' | 'sol' | 'fini'; part: number; mot: string } {
  if (s === null) return { nom: 'zone', part: 0, mot: 'La zone est choisie : 20 m², cinq jours à creuser.' };
  if (s < DUREES.creuser) { const p = s / DUREES.creuser; return { nom: 'creuser', part: p, mot: `Jour ${Math.min(JOURS, 1 + Math.floor(p * JOURS))} sur ${JOURS} : ${Math.floor(p * 20)} m² sur 20. Sorties : ${Math.floor(p * 12)} pierres.` }; }
  if (s < DUREES.creuser + DUREES.murs) return { nom: 'murs', part: (s - DUREES.creuser) / DUREES.murs, mot: 'Le trou est fini : il monte les murs.' };
  if (s < TOTAL) return { nom: 'sol', part: (s - DUREES.creuser - DUREES.murs) / DUREES.sol, mot: 'Les murs sont finis : il pose le plancher.' };
  return { nom: 'fini', part: 1, mot: 'La pièce est prête : tu peux la meubler.' };
}
/** Les cases, en serpentin depuis la porte, pour qu'il n'ait jamais à sauter. */
const CASES: Vec[] = Array.from({ length: ZONE.h }, (_, j) => Array.from({ length: ZONE.l }, (_x, i) => ({ x: j % 2 ? i : ZONE.l - 1 - i, y: j }))).flat();

const toile = (l: number, h: number, f: (c: Ctx) => void): HTMLCanvasElement => { const t = document.createElement('canvas'); t.width = l * PX; t.height = h * PX; const c = t.getContext('2d')!; c.scale(PX, PX); c.lineJoin = c.lineCap = 'round'; f(c); return t; };
let terre: HTMLCanvasElement | null = null;
let trou: HTMLCanvasElement | null = null;
function preparer(): void {
  terre ??= toile(ZONE.l, ZONE.h, (c) => {
    terreBattue(c, rectangle(ZONE.l / 2, ZONE.h / 2, ZONE.l, ZONE.h), { teinte: '#4a3222', graine: 9 });
    for (let i = 0; i < 34; i++) { const [a, b] = [Math.sin(i * 12.9) * 0.5 + 0.5, Math.sin(i * 78.2 + 1) * 0.5 + 0.5]; const r = 0.07 + 0.09 * (Math.sin(i * 3.1) * 0.5 + 0.5); polygoneEncre(c, ovale(a * ZONE.l, b * ZONE.h, r * 1.2, r, i, 0.2, 0, 12), i % 3 ? '#77634f' : '#8d8478', { ep: TRAIT.fin, graine: i }); }
  });
  trou ??= toile(ZONE.l, ZONE.h, (c) => terreBattue(c, rectangle(ZONE.l / 2, ZONE.h / 2, ZONE.l, ZONE.h), { teinte: '#a07a4e', graine: 4 }));
}

/** Le trou : chaque case cède sous la pioche, et les bords restent irréguliers, comme de la vraie terre. */
const COUP = 1.6;
let masque: HTMLCanvasElement | null = null;
let fond: HTMLCanvasElement | null = null;
function creuser(c: Ctx, fait: number, temps: number): void {
  if (fait <= 0) return;
  const z = ZONE;
  masque ??= toile(z.l, z.h, () => {}); fond ??= toile(z.l, z.h, () => {});
  const m = masque.getContext('2d')!; const f = fond.getContext('2d')!;
  for (const k of [m, f]) { k.save(); k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, masque.width, masque.height); k.restore(); }
  const n = Math.min(CASES.length - 1, Math.floor(fait));
  const bord = (k: Ctx, r: number): void => CASES.forEach((q, i) => {
    if (i > n) return;
    // Elle s'ouvre par à-coups : un peu plus à chaque coup de pioche.
    const p = i < n || fait >= CASES.length ? 1 : Math.ceil((fait - i) * 5) / 5;
    const g = ovale(q.x + 0.5, q.y + 0.5, (0.12 + 0.6 * p) + r, (0.12 + 0.6 * p) + r, i + 3, 0.2, 0, 22);
    k.beginPath(); g.forEach((a, u) => (u ? k.lineTo(a.x, a.y) : k.moveTo(a.x, a.y))); k.closePath(); k.fill();
  });
  m.fillStyle = '#000'; bord(m, 0);
  // Le bord de la terre, clair d'un côté ; puis le fond, et l'ombre de la paroi qui y tombe.
  f.fillStyle = PALETTE.encre; bord(f, 0.075); f.fillStyle = '#7a5736'; bord(f, 0.045);
  c.drawImage(fond, z.x, z.y, z.l, z.h);
  f.save(); f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, fond.width, fond.height);
  f.drawImage(trou!, 0, 0);
  f.fillStyle = '#1a0e08'; f.globalAlpha = 0.72;
  const nuit = document.createElement('canvas'); nuit.width = fond.width; nuit.height = fond.height;
  const k = nuit.getContext('2d')!; k.fillStyle = '#1a0e08'; k.fillRect(0, 0, nuit.width, nuit.height); k.globalCompositeOperation = 'destination-out'; k.filter = 'blur(9px)'; k.drawImage(masque, 8, 11);
  f.drawImage(nuit, 0, 0); f.globalAlpha = 1; f.globalCompositeOperation = 'destination-in'; f.drawImage(masque, 0, 0); f.restore();
  c.drawImage(fond, z.x, z.y, z.l, z.h);
  if (fait >= CASES.length) return;
  // La case d'après se fendille, et chaque coup fait sauter des mottes.
  const ici = CASES[n]!; const [X, Y] = [z.x + ici.x + 0.5, z.y + ici.y + 0.5];
  const p = fait - n;
  c.strokeStyle = alpha('#150b07', 0.75); c.lineWidth = 0.035;
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + n; const r0 = 0.12 + 0.6 * p; const r1 = r0 + 0.28 * (0.5 + 0.5 * Math.sin(i * 5 + n)); c.beginPath(); c.moveTo(X + Math.cos(a) * r0, Y + Math.sin(a) * r0); c.lineTo(X + Math.cos(a + 0.2) * (r0 + r1) * 0.5, Y + Math.sin(a + 0.2) * (r0 + r1) * 0.5); c.lineTo(X + Math.cos(a) * r1, Y + Math.sin(a) * r1); c.stroke(); }
  const t = ((temps / COUP) % 1 + 1 - 0.5) % 1;
  if (t < 0.42) for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + Math.floor(temps / COUP) * 1.3; const d = (0.25 + 0.5 * ((i * 37) % 10) / 10) * Math.sqrt(t / 0.42); const r = 0.035 + 0.04 * ((i * 53) % 7) / 7;
    c.globalAlpha = 1 - t / 0.5; polygoneEncre(c, ovale(X + Math.cos(a) * d, Y + Math.sin(a) * d - Math.sin((t / 0.42) * Math.PI) * 0.16, r * 1.2, r, i, 0.25, 0, 8), i % 3 ? '#8a623c' : '#9a9186', { ep: TRAIT.detail, graine: i }); c.globalAlpha = 1;
  }
}

/** Celui qui sort la pierre : chargé à l'aller, les mains vides au retour. */
function porteur(c: Ctx, chemin: readonly Vec[], temps: number): void {
  const pas = chemin.slice(1).map((b, i) => Math.hypot(b.x - chemin[i]!.x, b.y - chemin[i]!.y));
  const long = pas.reduce((a, b) => a + b, 0);
  const duree = long / 1.5;
  const u = (temps / duree) % 2;
  const aller = u < 1;
  let d = (aller ? u : 2 - u) * long;
  let i = 0; while (i < pas.length - 1 && d > pas[i]!) d -= pas[i++]!;
  const [a, b] = [chemin[i]!, chemin[i + 1]!]; const k = Math.min(1, d / (pas[i] || 1));
  const [x, y] = [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k];
  const angle = Math.atan2(b.y - a.y, b.x - a.x) + (aller ? 0 : Math.PI);
  c.save(); c.fillStyle = alpha('#1a1030', 0.35); c.beginPath(); c.ellipse(x + 0.1, y + 0.12, 0.34, 0.3, 0, 0, 7); c.fill();
  creerPersonnage({ graine: 23, role: 'paysan' }, { x, y, angle, pose: aller ? 'porter' : 'marcher', phase: (temps / 1.2) % 1, ...(aller && { objetPorte: 'pierre' }) }, 'meuble').dessiner(c, env); c.restore();
}
/** Le même chantier, vu d'en haut : ce qui sort par l'échelle se range dehors. */
export function dessinerDehors(c: Ctx, o: Vec, s: number | null, temps: number): void {
  const e = etapeDe(s);
  const p = e.nom === 'creuser' ? e.part : s === null ? 0 : 1;
  c.save(); c.translate(o.x, o.y);
  // Le tas de pierre grossit à chaque voyage.
  for (const [x, y, teinte, n] of [[7.3, 8.3, '#9a9186', 12]] as const) for (let i = 0; i < Math.ceil(p * n); i++) { const [a, d] = [hacher(i, 3) * 6.28, 0.62 * Math.sqrt(hacher(i, 4))]; const q = ovale(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, 0.24, 0.19, i + 2, 0.22, 0, 14); c.fillStyle = alpha('#1a1030', 0.28); c.beginPath(); c.ellipse(x + Math.cos(a) * d + 0.07, y + Math.sin(a) * d * 0.75 + 0.1, 0.26, 0.2, 0, 0, 7); c.fill(); polygoneEncre(c, q, teinte, { ep: TRAIT.moyen, graine: i }); }
  if (e.nom === 'creuser' && p > 0.06) porteur(c, [{ x: 4.75, y: 2 }, { x: 4.8, y: 4.3 }, { x: 4.9, y: 5.9 }, { x: 7.4, y: 7.5 }], temps);
  c.restore();
}

/** `c` est en mètres, dans le repère de la maison ; `s` : secondes depuis le départ, null tant qu'on n'a pas lancé. */
export function dessinerChantier(c: Ctx, o: Vec, s: number | null, finie: Batie, temps: number): void {
  preparer();
  const e = etapeDe(s);
  const z = ZONE;
  c.save(); c.translate(o.x, o.y);
  const fin = finie.vues.get(-1)!;
  const poser = (i: Image): void => c.drawImage(i.c, i.x - o.x, i.y - o.y, i.l, i.h);
  const bloc = rectangle(z.x + z.l / 2, z.y + z.h / 2, z.l, z.h);
  if (e.nom === 'zone' || e.nom === 'creuser') {
    const fait = e.nom === 'creuser' ? e.part * CASES.length : 0;
    c.drawImage(terre!, z.x, z.y, z.l, z.h);
    creuser(c, fait, temps);
    ombreInterne(c, bloc, 0.3, 0.5);
    if (e.nom === 'zone') { c.fillStyle = alpha('#fff3d6', 0.14 + 0.06 * Math.sin(temps * 3)); c.fillRect(z.x, z.y, z.l, z.h); }
    c.strokeStyle = '#fff3d6'; c.lineWidth = 0.07; c.setLineDash([0.28, 0.2]); c.lineDashOffset = -temps * 0.3; c.strokeRect(z.x, z.y, z.l, z.h); c.setLineDash([]);
  } else {
    c.drawImage(trou!, z.x, z.y, z.l, z.h);
    ombreInterne(c, bloc, 0.35, 0.6);
    const murs = e.nom === 'murs' ? e.part : 1;
    const sol = e.nom === 'sol' ? e.part : e.nom === 'murs' ? 0 : 1;
    if (e.nom === 'fini') poser(fin);
    else {
      // Les murs, l'un après l'autre en faisant le tour ; puis le plancher, planche par planche.
      const [X, Y, L, H, m] = [z.x - 0.35, z.y - 0.1, z.l + 0.45, z.h + 0.5, 0.42];
      const tour: [number, number, number, number][] = [[X + L - m, Y, m, H], [X, Y + H - m, L, m], [X, Y, m, H]];
      c.save(); c.beginPath();
      tour.forEach(([x, y, l, h], i) => { const t = Math.max(0, Math.min(1, murs * 3 - i)); if (i === 0) c.rect(x, y, l, h * t); else if (i === 1) c.rect(x + l * (1 - t), y, l * t, h); else c.rect(x, y + h * (1 - t), l, h * t); });
      if (sol > 0) c.rect(X + m, Y, (L - 2 * m) * sol, H - m);
      c.clip(); poser(fin); c.restore();
    }
  }
  // Celui qui pioche.
  if (e.nom !== 'fini') {
    let ou = { x: z.x + z.l - 0.9, y: z.y - 1.1, a: Math.PI / 2 };
    if (e.nom === 'creuser') { const k = Math.min(CASES.length - 1, Math.floor(e.part * CASES.length)); const q = CASES[k]!; const sens = q.y % 2 ? -1 : 1; ou = { x: z.x + q.x + 0.5 + sens * 0.62, y: z.y + q.y + 0.5, a: sens > 0 ? Math.PI : 0 };
      // Au bout d'une rangée, il est resté dans la case du dessus : c'est de là qu'il attaque la suivante.
      if (k % z.l === 0) ou = { x: z.x + q.x + 0.5, y: z.y + q.y - 0.12, a: Math.PI / 2 }; }
    else if (e.nom === 'murs') { const t = e.part * 3; ou = t < 1 ? { x: z.x + z.l - 1, y: z.y + t * z.h, a: 0 } : t < 2 ? { x: z.x + z.l - 0.5 - (t - 1) * (z.l - 1), y: z.y + z.h - 1, a: Math.PI / 2 } : { x: z.x + 0.9, y: z.y + z.h - 0.5 - (t - 2) * (z.h - 1), a: Math.PI }; }
    else if (e.nom === 'sol') ou = { x: Math.min(z.x + z.l - 0.6, z.x + 0.9 + e.part * (z.l - 1)), y: z.y + 2, a: Math.PI };
if (e.nom === 'creuser' && e.part > 0.06) porteur(c, [{ x: ou.x, y: ou.y }, { x: 7.75, y: 4.9 }, { x: 7.5, y: 3.6 }, { x: 5.9, y: 3.15 }, { x: 4.8, y: 2.6 }, { x: 4.75, y: 1.95 }], temps);
    const g = creerPersonnage({ graine: 4, role: 'paysan' }, { x: ou.x, y: ou.y, angle: ou.a, pose: e.nom === 'creuser' ? 'piocher' : e.nom === 'zone' ? 'attendre' : 'marteler', phase: (temps / (e.nom === 'creuser' ? COUP : 0.8)) % 1 }, 'meuble');
    c.save(); c.fillStyle = alpha('#1a1030', 0.35); c.beginPath(); c.ellipse(ou.x + 0.1, ou.y + 0.12, 0.34, 0.3, 0, 0, 7); c.fill(); g.dessiner(c, env); c.restore();
    const l = c.createRadialGradient(ou.x, ou.y, 0, ou.x, ou.y, 2); l.addColorStop(0, alpha(PALETTE.lumiereChaude, 0.28)); l.addColorStop(1, alpha(PALETTE.lumiereChaude, 0)); c.fillStyle = l; c.fillRect(ou.x - 2, ou.y - 2, 4, 4);
  }
  c.restore();
}
