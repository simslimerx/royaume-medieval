import type { PlanMaison } from './modele/plan';
import { contoursExterieurs, segmentsMur } from './modele/plan';
import { PLANS, type PlanTout } from './donnees/plans';
import type { ObjetScene, Vec } from './rendu/contrat';
import { envPourHeure } from './rendu/env';
import { aire, boite, decaler } from './rendu/formes';
import { creerMaison } from './rendu/maison';
import { creerMeuble } from './rendu/meubles';
import { creerPersonnage } from './rendu/personnages';
import { rendreScene } from './rendu/pipeline';

/** MAQUETTE SEULEMENT. Les étages d'une maison, peints avec les vrais dessins du jeu, chacun sur son image. Rien ici n'est une règle. */
type Ctx = CanvasRenderingContext2D;
export const PX = 56;
/** Hauteur à l'écran d'un étage vu de face (m). */
export const HAUTEUR = 0.85;
const MARGE = 2;
const ENCRE = '#2a1a16';
const env = { ...envPourHeure(13), pxParM: PX };
type Pose = [type: string, x: number, y: number, angle: number, plus?: { modele?: number; l?: number; h?: number }];
interface Niveau { n: number; nom: string; sol: string; mur: string; meubles: Pose[]; gens?: [x: number, y: number, angle: number, role: 'tisserande' | 'boulanger'][]; grenier?: true; cave?: true }
const [HAUT, DROITE, BAS, GAUCHE] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
interface Fiche { escalier: Vec; niveaux: Niveau[]; lucarnes: [number, number][] }
/** Par plan : ce qu'il y a en haut et en bas. Une maison absente d'ici n'a que son rez-de-chaussée. */
const FICHES: Record<string, Fiche> = {
  maison_artisan: {
    escalier: { x: 4.75, y: 1.1 }, lucarnes: [[5.9, 3.75], [7.6, 3.75], [5.2, 0.75]],
    niveaux: [
      { n: 2, nom: 'Le grenier', sol: 'bois', mur: 'bois', grenier: true, meubles: [['sacs_grain', 1, 1, 0], ['sacs_grain', 2, 0.95, 0.2], ['sacs_grain', 1.1, 1.9, 0.1], ['sechoir_herbes', 2.6, 3, 0], ['caisse', 6.4, 1, 0.1], ['caisse', 7.2, 1.1, 0], ['panier', 8, 2.3, 0], ['coffre', 7, 3.7, BAS], ['paillasse', 1.1, 5.7, 0], ['jarre', 3.1, 5.3, 0], ['panier', 3, 6.6, 0.4]] },
      { n: 1, nom: 'L’étage', sol: 'bois', mur: 'colombages', meubles: [['lit_bois', 1.1, 1.4, HAUT], ['tapis', 2.6, 2.9, 0], ['coffre', 0.55, 3.5, GAUCHE], ['rouet', 3.2, 3.7, 0.1], ['lit_planches', 6.3, 1.25, HAUT], ['lit_planches', 7.6, 1.25, HAUT], ['coffre', 6.9, 4.05, BAS], ['tapis', 7.3, 2.9, 0, { modele: 1 }], ['table_bois', 2, 6, 0], ['chaise', 2, 6.75, BAS], ['bougie', 2.3, 6, 0.3], ['etagere', 0.45, 5.9, GAUCHE]], gens: [[2.5, 2.7, 1.1, 'tisserande']] },
      { n: -1, nom: 'La cave', sol: 'pierre', mur: 'pierre', cave: true, meubles: [['tonneau', 0.8, 0.8, 0], ['tonneau', 1.6, 0.8, 0, { modele: 1 }], ['tonneau', 2.4, 0.8, 0], ['casier_vin', 0.55, 2.6, GAUCHE], ['jarre', 1.8, 3.9, 0], ['jarre', 2.4, 3.95, 0], ['caisse', 6.3, 0.8, 0], ['caisse', 7.1, 0.8, 0], ['cellier', 7.2, 4, BAS], ['lanterne', 3.2, 2.4, 0], ['tonneau', 0.8, 5.4, 0], ['tonneau', 0.8, 6.3, 0], ['lanterne', 2.6, 6, 0]], gens: [[2.6, 1.8, -1.3, 'boulanger']] },
    ],
  },
  tour_octogonale: {
    escalier: { x: 3.9, y: 2.2 }, lucarnes: [[2.6, 4.2]],
    niveaux: [
      { n: 2, nom: 'Le grenier', sol: 'bois', mur: 'bois', grenier: true, meubles: [['sacs_grain', 1.4, 2, 0], ['caisse', 2.4, 3.9, 0]] },
      { n: 1, nom: 'L’étage', sol: 'bois', mur: 'pierre', meubles: [['lit_bois', 1.5, 2.5, HAUT], ['tapis', 2.9, 3.4, 0, { l: 1.6, h: 1.1 }], ['coffre', 2.6, 4.55, BAS]] },
    ],
  },
};
export const nomNiveau = (id: string, n: number): string => (n === 0 ? 'Le bas' : (FICHES[id]?.niveaux.find((x) => x.n === n)?.nom ?? ''));
export interface Image { c: HTMLCanvasElement; x: number; y: number; l: number; h: number }
export interface Batie { id: string; type: string; niveaux: number[]; etages: Map<number, Image>; sols: Map<number, Image>; signes: Record<string, Image>; toit: Image; /** Les murs des étages du dessous, pour `n` étages : l'étage regardé se pose au-dessus. */ relief(n: number): Image; escalier: Image | null; centre: Vec; boite: { x0: number; y0: number; x1: number; y1: number }; contour: Vec[] }

const chemin = (c: Ctx, p: readonly Vec[]): void => { p.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); };
/** Les maisons de la maquette ne sont jamais tournées. */
function image(b: Batie['boite'], m: number, peindre: (c: Ctx) => void): Image {
  const [x, y, l, h] = [b.x0 - m, b.y0 - m, b.x1 - b.x0 + 2 * m, b.y1 - b.y0 + 2 * m];
  const c = document.createElement('canvas');
  c.width = Math.ceil(l * PX); c.height = Math.ceil(h * PX);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(PX, 0, 0, PX, -x * PX, -y * PX);
  ctx.lineJoin = ctx.lineCap = 'round';
  peindre(ctx);
  return { c, x, y, l, h };
}
function echelle(c: Ctx, p: Vec, haut: boolean, bas: boolean): void {
  c.save(); c.translate(p.x, p.y);
  if (bas) { c.fillStyle = '#1b110e'; c.strokeStyle = '#7a4d28'; c.lineWidth = 0.1; c.beginPath(); c.rect(-0.45, -0.6, 0.9, 1.2); c.fill(); c.stroke(); }
  else { c.fillStyle = '#1a103055'; c.fillRect(-0.3, -0.55, 0.85, 1.25); }
  for (const [e, t] of [[0.15, ENCRE], [0.09, haut ? '#d39a58' : '#a8733f']] as const) {
    c.strokeStyle = t; c.lineWidth = e; c.beginPath();
    for (const x of [-0.27, 0.27]) { c.moveTo(x, -0.62); c.lineTo(x, 0.62); }
    for (let y = -0.45; y < 0.6; y += 0.22) { c.moveTo(-0.27, y); c.lineTo(0.27, y); }
    c.stroke();
  }
  c.restore();
}

export function batir(plan: PlanMaison, type: string): Batie | null {
  const f = FICHES[type];
  const base: PlanTout | undefined = PLANS.find((p) => p.id === type);
  if (!f || !base) return null;
  const tours = contoursExterieurs(segmentsMur(plan));
  const local = tours.reduce((a, b) => (Math.abs(aire(b)) > Math.abs(aire(a)) ? b : a));
  const contour = local.map((p) => ({ x: p.x + plan.x, y: p.y + plan.y }));
  const b = boite(contour);
  const dehors = decaler(contour, 0.16);
  const toit = decaler(contour, 0.5);
  // Les ouvertures du vrai plan, sauf l'entrée ; rien en bas dans la cave.
  const esc = { x: f.escalier.x + plan.x, y: f.escalier.y + plan.y };
  const ids = new Map(plan.pieces.map((p, i) => [p, i] as const));
  const dans = (x: number, y: number): string => {
    for (const p of ids.keys()) { let d = false; const q = p.contour; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i]!.y > y !== q[j]!.y > y && x < ((q[j]!.x - q[i]!.x) * (y - q[i]!.y)) / (q[j]!.y - q[i]!.y) + q[i]!.x) d = !d; if (d) return p.id; }
    return plan.pieces[0]!.id;
  };
  const scene = (v: Niveau, seul: boolean): ObjetScene[] => {
    const meubles: Record<string, ObjetScene[]> = {};
    if (!seul) v.meubles.forEach(([t, x, y, a, o], i) => (meubles[dans(x, y)] ??= []).push(...creerMeuble(t, x, y, a, { modele: 0, graine: i * 7 + 3, ...o })));
    const { coins: _c, murs: _m, salles: _s, souvenirs: _v, dalles: _d, ...nu } = plan;
    const p: PlanMaison = {
      ...nu, graine: plan.graine + v.n * 31,
      pieces: plan.pieces.map(({ id, contour: q }) => ({ id, contour: q, sol: v.sol, mur: v.mur })),
      ouvertures: plan.ouvertures.filter((o) => (o.type === 'porte' ? !/porte_cloutee/.test(o.style ?? '') && type !== 'tour_octogonale' : !v.cave && !v.grenier)),
    };
    return [...creerMaison(p, { opaciteToit: 0, piecesEclairees: plan.pieces.map((q) => q.id), meubles }),
      ...(seul ? [] : (v.gens ?? []).map(([x, y, angle, role], i) => creerPersonnage({ graine: 12 + i * 9, role }, { x: x + plan.x, y: y + plan.y, angle, pose: 'attendre' }, 'meuble')))];
  };
  const peindreNiveau = (v: Niveau, seul = false): Image => image(b, MARGE, (c) => {
    c.save(); c.beginPath(); chemin(c, dehors); c.clip();
    const vue = { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, echelle: PX, px: 0, py: 0, largeur: c.canvas.width, hauteur: c.canvas.height };
    rendreScene(c, scene(v, seul), env, vue);
    c.restore();
    c.save(); c.beginPath(); chemin(c, dehors); c.clip();
    if (v.grenier) {
      // La pente du toit : sombre au bord, claire au milieu, et les chevrons par-dessus.
      for (let i = 0; i < 9; i++) { c.beginPath(); c.rect(b.x0 - 1, b.y0 - 1, b.x1 - b.x0 + 2, b.y1 - b.y0 + 2); chemin(c, decaler(contour, -0.14 * i)); c.fillStyle = '#1a0f0a20'; c.fill('evenodd'); }
      c.strokeStyle = '#5a3820cc'; c.lineWidth = 0.1;
      for (let x = b.x0 + 0.7; x < b.x1; x += 1.3) { c.beginPath(); c.moveTo(x, b.y0); c.lineTo(x, b.y0 + 0.75); c.moveTo(x, b.y1); c.lineTo(x, b.y1 - 0.75); c.stroke(); }
    }
    if (v.cave) { c.fillStyle = '#100a1448'; c.fillRect(b.x0 - 1, b.y0 - 1, b.x1 - b.x0 + 2, b.y1 - b.y0 + 2); }
    c.restore();
    if (!seul) echelle(c, esc, f.niveaux.some((x) => x.n === v.n + 1) || v.n < 0, v.n > 0);
  });
  const niveaux = [...f.niveaux.map((x) => x.n), 0].sort((x, y) => y - x);
  const dessus = niveaux.filter((n) => n > 0).length;
  const reliefs = new Map<number, Image>();
  const maison: Batie = {
    id: plan.id, type, niveaux, centre: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, boite: b, contour: dehors,
    etages: new Map(f.niveaux.map((v) => [v.n, peindreNiveau(v)])),
    sols: new Map(),
    escalier: image(b, MARGE, (c) => echelle(c, esc, true, niveaux.includes(-1))),
    signes: {},
    toit: image(b, MARGE, (c) => {
      c.save(); c.beginPath(); chemin(c, toit); c.clip();
      rendreScene(c, creerMaison(plan, { opaciteToit: 1 }), env, { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, echelle: PX, px: 0, py: 0, largeur: c.canvas.width, hauteur: c.canvas.height });
      c.restore();
    }),
    relief: (k) => (reliefs.get(k) ?? reliefs.set(k, image(b, 3.4, (c) => { c.translate(0, -HAUTEUR * k); facade(c, dehors, k, 0); })).get(k)!),
  };
  // Le bas, pour les versions qui le montrent à part : les vrais meubles du plan.
  const bas: Niveau = { n: 0, nom: 'Le bas', sol: plan.pieces[0]!.sol, mur: plan.pieces[0]!.mur, meubles: base.meubles.map((m): Pose => [m.type, m.x, m.y, m.angle, { modele: m.modele, ...(m.l && { l: m.l }), ...(m.h && { h: m.h }) }]) };
  maison.etages.set(0, peindreNiveau(bas));

  // ── Ce qui dit, toit fermé, qu'elle a des étages ──
  const ombre = (c: Ctx): void => {
    const d = Math.hypot(env.ombre.dx, env.ombre.dy) || 1;
    const long = 0.55 + 0.95 * dessus;
    const [dx, dy] = [(env.ombre.dx / d) * long, (env.ombre.dy / d) * long];
    const t = document.createElement('canvas'); t.width = c.canvas.width; t.height = c.canvas.height;
    const k = t.getContext('2d')!; k.setTransform(c.getTransform()); k.fillStyle = '#1a1030';
    for (let i = 0; i <= 40; i++) { k.save(); k.translate((dx * i) / 40, (dy * i) / 40); k.beginPath(); chemin(k, toit); k.fill(); k.restore(); }
    k.globalCompositeOperation = 'destination-out'; k.beginPath(); chemin(k, toit); k.fill();
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.42; c.drawImage(t, 0, 0); c.restore();
  };
  const lucarne = (c: Ctx, x: number, y: number, nord: boolean): void => {
    c.save(); c.translate(x + plan.x, y + plan.y); if (nord) c.scale(1, -1);
    c.fillStyle = '#1a103050'; c.beginPath(); c.rect(-0.35, -0.5, 1.15, 1.25); c.fill();
    c.strokeStyle = ENCRE; c.lineWidth = 0.06;
    const [t1, t2] = type === 'tour_octogonale' ? ['#6f86a3', '#4f6582'] : ['#d5683f', '#a8432a'];
    c.fillStyle = t1; c.beginPath(); chemin(c, [{ x: 0, y: -0.75 }, { x: 0, y: 0.5 }, { x: -0.5, y: 0.5 }, { x: -0.5, y: -0.25 }]); c.fill(); c.stroke();
    c.fillStyle = t2; c.beginPath(); chemin(c, [{ x: 0, y: -0.75 }, { x: 0.5, y: -0.25 }, { x: 0.5, y: 0.5 }, { x: 0, y: 0.5 }]); c.fill(); c.stroke();
    c.fillStyle = '#ead9b0'; c.beginPath(); c.rect(-0.42, 0.5, 0.84, 0.28); c.fill(); c.stroke();
    c.fillStyle = '#ffd873'; c.beginPath(); c.rect(-0.24, 0.55, 0.48, 0.18); c.fill(); c.lineWidth = 0.035; c.stroke();
    c.restore();
  };
  /** Le mur du bas de l'image, vu sous le toit : une bande par étage. */
  const facade = (c: Ctx, bord = toit, bandes = dessus + 1, retrait = 0.35): void => {
    const H = HAUTEUR * bandes;
    const n = bord.length;
    const [gauche, droite] = [Math.min(...bord.map((v) => v.x)), Math.max(...bord.map((v) => v.x))];
    for (let i = 0; i < n; i++) {
      let [p, q] = [bord[i]!, bord[(i + 1) % n]!];
      if (p.x > q.x) [p, q] = [q, p];
      if (q.x - p.x < 0.4) continue;
      const milieu = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + 0.05 };
      let d = false; for (let u = 0, j = n - 1; u < n; j = u++) if (bord[u]!.y > milieu.y !== bord[j]!.y > milieu.y && milieu.x < ((bord[j]!.x - bord[u]!.x) * (milieu.y - bord[u]!.y)) / (bord[j]!.y - bord[u]!.y) + bord[u]!.x) d = !d;
      if (d) continue;
      const [a, z] = [{ x: p.x + (Math.abs(p.x - gauche) < 0.01 ? retrait : 0), y: p.y }, { x: q.x - (Math.abs(q.x - droite) < 0.01 ? retrait : 0), y: q.y }];
      const pan = [a, z, { x: z.x, y: z.y + H }, { x: a.x, y: a.y + H }];
      c.fillStyle = '#1a103055'; c.beginPath(); chemin(c, pan.map((v) => ({ x: v.x + 0.35, y: v.y + 0.25 }))); c.fill();
      for (let e = 0; e < bandes; e++) {
        const [y0, y1] = [(H * e) / bandes, (H * (e + 1)) / bandes];
        c.fillStyle = e === bandes - 1 ? '#b9ad98' : '#ead9b0'; c.strokeStyle = ENCRE; c.lineWidth = 0.05;
        c.beginPath(); chemin(c, [{ x: a.x, y: a.y + y0 }, { x: z.x, y: z.y + y0 }, { x: z.x, y: z.y + y1 }, { x: a.x, y: a.y + y1 }]); c.fill(); c.stroke();
        const nb = Math.max(1, Math.floor((z.x - a.x) / 1.5));
        for (let w = 0; w < nb; w++) {
          const k = (w + 0.5) / nb; const [x, y] = [a.x + (z.x - a.x) * k, a.y + (z.y - a.y) * k + y0];
          if (e < bandes - 1) { c.strokeStyle = '#6b4327'; c.lineWidth = 0.09; c.beginPath(); c.moveTo(x - 0.55, y + 0.04); c.lineTo(x - 0.55, y + (y1 - y0) - 0.04); c.stroke(); }
          c.fillStyle = '#ffd873'; c.strokeStyle = ENCRE; c.lineWidth = 0.045; c.beginPath(); c.rect(x - 0.2, y + 0.2, 0.4, 0.42); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x, y + 0.2); c.lineTo(x, y + 0.62); c.stroke();
        }
      }
    }
  };
  const signe = (...quoi: ((c: Ctx) => void)[]): Image => image(b, 3.4, (c) => quoi.forEach((q) => q(c)));
  const lucarnes = (c: Ctx): void => f.lucarnes.forEach(([x, y]) => lucarne(c, x, y, y < 1));
  maison.signes = { lucarnes: signe(ombre, lucarnes), ombre: signe(ombre), facade: signe((c) => facade(c)), pastille: signe() };
  return maison;
}
