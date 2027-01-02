import { type Batie, type Image, PX, env } from './etages-dessin';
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
const DUREES = { creuser: 14, murs: 5, sol: 4 };
export const TOTAL = DUREES.creuser + DUREES.murs + DUREES.sol;
export function etapeDe(s: number | null): { nom: 'zone' | 'creuser' | 'murs' | 'sol' | 'fini'; part: number; mot: string } {
  if (s === null) return { nom: 'zone', part: 0, mot: 'La zone est choisie : 20 m², cinq jours à creuser.' };
  if (s < DUREES.creuser) { const p = s / DUREES.creuser; return { nom: 'creuser', part: p, mot: `Jour ${Math.min(JOURS, 1 + Math.floor(p * JOURS))} sur ${JOURS} : il creuse, ${Math.floor(p * 20)} m² sur 20.` }; }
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
    CASES.forEach((q, i) => {
      if (i >= Math.ceil(fait)) return;
      // La case en cours s'éclaircit à mesure qu'elle se vide.
      c.save(); c.globalAlpha = Math.min(1, fait - i); c.drawImage(trou!, q.x * PX, q.y * PX, PX, PX, z.x + q.x, z.y + q.y, 1.01, 1.01); c.restore();
    });
    c.save(); c.beginPath(); for (const [i, q] of CASES.entries()) if (i < fait) c.rect(z.x + q.x, z.y + q.y, 1, 1); c.clip();
    c.strokeStyle = alpha('#120a08', 0.4); c.lineWidth = 0.3; c.beginPath(); for (const [i, q] of CASES.entries()) if (i >= fait) c.rect(z.x + q.x, z.y + q.y, 1, 1); c.stroke(); c.restore();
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
  // Lui, et la terre qu'il sort.
  if (e.nom !== 'fini') {
    let ou = { x: z.x + z.l - 0.9, y: z.y - 1.1, a: Math.PI / 2 };
    if (e.nom === 'creuser') { const k = Math.min(CASES.length - 1, Math.floor(e.part * CASES.length)); const q = CASES[k]!; const sens = q.y % 2 ? -1 : 1; ou = { x: z.x + q.x + 0.5 + sens * 0.62, y: z.y + q.y + 0.5, a: sens > 0 ? Math.PI : 0 }; }
    else if (e.nom === 'murs') { const t = e.part * 3; ou = t < 1 ? { x: z.x + z.l - 1, y: z.y + t * z.h, a: 0 } : t < 2 ? { x: z.x + z.l - 0.5 - (t - 1) * (z.l - 1), y: z.y + z.h - 1, a: Math.PI / 2 } : { x: z.x + 0.9, y: z.y + z.h - 0.5 - (t - 2) * (z.h - 1), a: Math.PI }; }
    else if (e.nom === 'sol') ou = { x: Math.min(z.x + z.l - 0.6, z.x + 0.9 + e.part * (z.l - 1)), y: z.y + 2, a: Math.PI };
    if (e.nom === 'creuser') for (let i = 0; i < 3; i++) { const r = 0.16 + 0.24 * Math.min(1, Math.max(0, e.part * 3 - i * 0.7)); if (r < 0.18) continue; const tas = ovale(1 + i * 0.85, 7.35 - (i % 2) * 0.25, r * 1.25, r, i + 2, 0.18, 0, 20); c.fillStyle = alpha('#1a1030', 0.35); c.beginPath(); c.ellipse(1.1 + i * 0.85, 7.45 - (i % 2) * 0.25, r * 1.3, r, 0, 0, 7); c.fill(); polygoneEncre(c, tas, i === 2 ? '#9a9186' : '#7b5636', { ep: TRAIT.moyen, graine: i }); contourEncre(c, tas, { ep: TRAIT.fin, graine: i }); }
    const g = creerPersonnage({ graine: 4, role: 'paysan' }, { x: ou.x, y: ou.y, angle: ou.a, pose: e.nom === 'creuser' ? 'creuser_pelle' : e.nom === 'zone' ? 'attendre' : 'marteler', phase: (temps / (e.nom === 'creuser' ? 2.6 : 0.8)) % 1 }, 'meuble');
    c.save(); c.fillStyle = alpha('#1a1030', 0.35); c.beginPath(); c.ellipse(ou.x + 0.1, ou.y + 0.12, 0.34, 0.3, 0, 0, 7); c.fill(); g.dessiner(c, env); c.restore();
    const l = c.createRadialGradient(ou.x, ou.y, 0, ou.x, ou.y, 2); l.addColorStop(0, alpha(PALETTE.lumiereChaude, 0.28)); l.addColorStop(1, alpha(PALETTE.lumiereChaude, 0)); c.fillStyle = l; c.fillRect(ou.x - 2, ou.y - 2, 4, 4);
  }
  c.restore();
}
