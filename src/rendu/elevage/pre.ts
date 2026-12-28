import type { ObjetScene, Vec } from '../contrat';
import { hacher } from '../alea';
import type { Boite } from '../formes';
import { ovale, rectangle } from '../formes';
import { petitsTraits, remplir } from '../encre';
import { PALETTE, alpha, melanger } from '../palette';
import { ombreContact } from '../volume';

/**
 * Le pré que l'on garde en foin, par carreaux de 8 m comme un champ : l'herbe monte et fleurit, on la fauche en andains, elle blondit au soleil, puis on la met
 * en meulons. `coupees` : les premières cases du pré, dans l'ordre où l'on travaille. Une case vaut un mètre ; tout est donné dans le monde.
 */
export type PhaseDuPre = 'pousse' | 'seche' | 'sec';
export interface SujetPre {
  cases: readonly Vec[];
  /** Cases déjà faites : fauchées pendant qu'on fauche, en meulons pendant qu'on bottelle. */
  faites: readonly Vec[];
  phase: PhaseDuPre;
  /** 0..1, par crans : hauteur de l'herbe, ou séchage. */
  part: number;
  /** Place exacte du carreau, débordant seulement là où le pré s'arrête : deux carreaux voisins ne se recouvrent jamais. */
  place: Boite;
}
export interface CarreauDePre { cle: string; nom: string; boite: Boite; sujet: SujetPre }
const COTE = 8;
const CRANS = 6;
export function carreauxDuPre(cases: readonly Vec[], phase: PhaseDuPre, part: number, avance: number): CarreauDePre[] {
  const n = Math.round(avance * cases.length);
  const cran = Math.round(Math.max(0, Math.min(1, part)) * CRANS) / CRANS;
  const par = new Map<string, { cases: Vec[]; faites: Vec[] }>();
  cases.forEach((c, i) => {
    const nom = `${Math.floor(c.x / COTE)},${Math.floor(c.y / COTE)}`;
    let g = par.get(nom);
    if (!g) par.set(nom, (g = { cases: [], faites: [] }));
    (i < n ? g.faites : g.cases).push({ x: c.x, y: c.y });
  });
  return [...par].map(([nom, g]) => {
    const [i, j] = nom.split(',').map(Number) as [number, number];
    const m = (di: number, dj: number): number => (par.has(`${i + di},${j + dj}`) ? 0 : 0.6);
    const place = { x0: i * COTE - m(-1, 0), y0: j * COTE - m(0, -1), x1: (i + 1) * COTE + m(1, 0), y1: (j + 1) * COTE + m(0, 1) };
    return { nom, cle: `pre|${nom}|${phase}|${cran}|${g.cases.length}|${g.faites.length}`, boite: { x0: i * COTE - 0.6, y0: j * COTE - 0.6, x1: (i + 1) * COTE + 0.6, y1: (j + 1) * COTE + 0.6 }, sujet: { ...g, phase, part: cran, place } };
  });
}
type Ctx = CanvasRenderingContext2D;
const VERT = '#7f9c3c';
const BLOND = '#d2b45e';
/** Fond rasé, au bord mou : la case, et un ovale qui en déborde. */
function chaumes(c: Ctx, cases: readonly Vec[], teinte: string, force: number): void {
  c.fillStyle = alpha(teinte, force);
  c.beginPath();
  for (const { x, y } of cases) {
    const g = x * 31 + y * 57;
    c.rect(x, y, 1, 1);
    const f = ovale(x + 0.5, y + 0.5, 0.72, 0.66, g, 0.16, 0, 12);
    f.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  }
  c.fill();
}
/** Hautes tiges qui penchent ensemble, leurs épis, et quelques fleurs. */
function hautes(c: Ctx, cases: readonly Vec[], h: number): void {
  const long = 0.1 + 0.26 * h;
  const n = Math.round(6 + 14 * h);
  const teintes = [melanger(VERT, '#4f7426', 0.55), VERT, melanger(VERT, '#c9b457', 0.25 + 0.45 * h)];
  c.lineCap = 'round';
  teintes.forEach((t, k) => {
    c.strokeStyle = alpha(t, 0.9);
    c.lineWidth = 0.026;
    c.beginPath();
    for (const { x, y } of cases) for (let i = k; i < n; i += 3) {
      const g = x * 131 + y * 7919;
      const [px, py] = [x + hacher(g, i, 1), y + hacher(g, i, 2)];
      const l = long * (0.6 + 0.8 * hacher(g, i, 3));
      const e = 0.35 + 0.3 * Math.sin((px + py * 0.6) * 0.8) + 0.4 * (hacher(g, i, 4) - 0.5);
      c.moveTo(px, py);
      c.quadraticCurveTo(px + l * 0.2, py - l * 0.55, px + l * e, py - l);
    }
    c.stroke();
  });
  if (h < 0.7) return;
  // L'épi, clair, au bout d'une tige sur trois ; et les fleurs des prés.
  c.fillStyle = alpha('#d8c77a', 0.95);
  c.beginPath();
  for (const { x, y } of cases) for (let i = 0; i < 5; i++) {
    const g = x * 131 + y * 7919;
    const [px, py] = [x + hacher(g, i, 11) + 0.1, y + hacher(g, i, 12) - long * 0.9];
    c.moveTo(px + 0.022, py);
    c.ellipse(px, py, 0.022, 0.055, 0.4, 0, 7);
  }
  c.fill();
  for (const { x, y } of cases) {
    const g = x * 131 + y * 7919;
    if (hacher(g, 1, 21) < 0.45) remplir(c, ovale(x + hacher(g, 2, 21), y + hacher(g, 3, 21), 0.04, 0.04, g, 0.1, 0, 8), ['#f6efe0', '#d982a8', '#e8c64a', '#8f7fc0'][Math.floor(hacher(g, 4, 21) * 4)]!);
  }
}
/** L'herbe coupée, couchée en longs andains : du vert au blond. Un rang d'une seule pièce, qui ondule. */
function andains(c: Ctx, s: SujetPre, cases: readonly Vec[], sec: number): void {
  const t = melanger('#93a94a', BLOND, sec);
  const la = new Set(cases.map((p) => `${p.x},${p.y}`));
  for (const { x: x0, y } of cases) {
    if (la.has(`${x0 - 1},${y}`)) continue;
    let x1 = x0 + 1;
    while (la.has(`${x1},${y}`)) x1++;
    // Au bord du carreau, le rang continue chez le voisin.
    const [bout0, bout1] = [x0 > s.place.x0, x1 < s.place.x1];
    const bord = (x: number, sens: number): number => y + 0.5 + 0.05 * Math.sin(x * 0.9 + y) + sens * (0.25 + 0.05 * Math.sin(x * 2.3 + y * 5 + sens));
    const [d0, d1] = [bout0 ? 0 : 2, bout1 ? 0 : 2];
    const pas = Array.from({ length: (x1 - x0) * 4 + 1 + d0 + d1 }, (_, k) => x0 + (k - d0) / 4);
    const serre = (x: number): number => Math.min(1, bout0 ? Math.sqrt(Math.max(0, (x - x0) / 0.4)) : 1, bout1 ? Math.sqrt(Math.max(0, (x1 - x) / 0.4)) : 1);
    const cote = (sens: number): Vec[] => pas.map((x) => ({ x, y: y + 0.5 + (bord(x, sens) - y - 0.5) * serre(x) }));
    const f = [...cote(-1), ...cote(1).reverse()];
    const g = Math.floor(s.place.x0) * 37 + y * 101;
    ombreContact(c, f, 0.06, 0.3);
    remplir(c, f, alpha(t, 0.95));
    petitsTraits(c, f, { densite: 95, longueur: 0.22, angle: 0.1, desordre: 0.7, couleur: melanger(t, '#5f5420', 0.5), graine: g, opacite: 0.65 });
    petitsTraits(c, f, { densite: 85, longueur: 0.2, angle: -0.08, desordre: 0.8, couleur: melanger(t, '#fff3c8', 0.6), graine: g + 1, opacite: 0.8 });
  }
}
/** Un meulon toutes les quelques cases : le foin ramassé, prêt à partir. */
function meulons(c: Ctx, cases: readonly Vec[]): void {
  for (const { x, y } of cases) {
    if ((x + 2 * y) % 5) continue;
    const g = x * 53 + y * 11;
    const f = ovale(x + 0.5, y + 0.5, 0.42, 0.4, g, 0.08, 0, 22);
    ombreContact(c, f, 0.12, 0.42);
    remplir(c, f, BLOND);
    petitsTraits(c, f, { densite: 260, longueur: 0.14, desordre: 2.6, couleur: '#8a6f2c', graine: g, opacite: 0.6 });
    petitsTraits(c, f, { densite: 200, longueur: 0.13, desordre: 2.6, couleur: '#f6e6a8', graine: g + 1, opacite: 0.85 });
    c.strokeStyle = alpha(PALETTE.encre, 0.7);
    c.lineWidth = 0.022;
    c.beginPath();
    f.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.stroke();
  }
}
/** Un carreau, dans le monde. Sous tout ce qui est posé, comme un champ. */
export function creerPre(s: SujetPre): ObjetScene[] {
  return [{
    couche: 'sol',
    dessiner(c) {
      c.save();
      c.beginPath();
      c.rect(s.place.x0, s.place.y0, s.place.x1 - s.place.x0, s.place.y1 - s.place.y0);
      c.clip();
      peindre(c, s);
      c.restore();
    },
  }];
}
function peindre(c: Ctx, s: SujetPre): void {
  const toutes = [...s.cases, ...s.faites];
  if (s.phase === 'pousse') {
    chaumes(c, s.cases, melanger('#6f9a34', '#a3a445', 0.2 + 0.4 * s.part), 0.28 + 0.2 * s.part);
    hautes(c, s.cases, s.part);
    chaumes(c, s.faites, '#a9b356', 0.5);
    andains(c, s, s.faites, 0);
    return;
  }
  chaumes(c, toutes, '#b3b45c', 0.5);
  andains(c, s, s.cases, s.phase === 'sec' ? 1 : s.part);
  meulons(c, s.faites);
}
