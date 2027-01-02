import type { Env, Vec } from '../contrat';
import { contourEncre, TRAIT } from '../encre';
import { neigeSur, surCalque } from '../exterieur/neige';
import { boite, rectangle } from '../formes';
import { PALETTE } from '../palette';
import { planches } from '../textures';
import { biseau, ombreVolume } from '../volume';
import { dessinerPoteau } from './murs';
import { dessinerSol } from './sols';

type Ctx = CanvasRenderingContext2D;

/** Une ombre portée par-dessus ce qui est déjà peint, d'un seul voile. Repère et soleil sont ceux de `env` : l'appelant a déjà tourné les deux. */
export function ombrer(c: Ctx, poly: readonly Vec[], hauteur: number, env: Env): void {
  const b = boite(poly);
  const d = hauteur * Math.hypot(env.ombre.dx, env.ombre.dy) + 0.2;
  c.save();
  c.globalAlpha *= 0.45 * Math.min(1, 0.35 + env.ombre.force);
  surCalque(c, { x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d }, (k) => { k.fillStyle = (env.climat?.neige ?? 0) > 0.3 ? '#4a5a96' : '#1a1030'; ombreVolume(k, poly, hauteur, env); });
  c.restore();
}

/** Un bout de balustrade : des fuseaux, et une main courante par-dessus. */
function balustrade(c: Ctx, env: Env, a: Vec, b: Vec, graine: number): void {
  const [l, angle] = [Math.hypot(b.x - a.x, b.y - a.y), Math.atan2(b.y - a.y, b.x - a.x)];
  if (l < 0.3) return;
  ombrer(c, rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, l, 0.1, angle), 0.7, env);
  c.save();
  c.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  c.rotate(angle);
  for (let x = -l / 2 + 0.24; x < l / 2 - 0.1; x += 0.24) { const f = rectangle(x, 0, 0.085, 0.24); planches(c, f, { angle: Math.PI / 2, teinte: PALETTE.bois, largeur: 0.1, longueur: 1, graine: graine + Math.round(x * 9) }); contourEncre(c, f, { ep: TRAIT.detail, graine }); }
  const r = rectangle(0, 0, l, 0.13);
  planches(c, r, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.15, longueur: 3, graine });
  biseau(c, r, 0.04, 0.9);
  contourEncre(c, r, { ep: TRAIT.moyen, graine });
  c.restore();
}

export interface FormeBalcon {
  /** Un rectangle par suite de cases, avec son sol. */
  readonly planchers: readonly { readonly sol: string; readonly contour: readonly Vec[] }[];
  /** Les bords ouverts, sans ceux où l'on entre ni ceux où arrive un escalier : là court la balustrade. */
  readonly bords: readonly (readonly [Vec, Vec])[];
  readonly poteaux: readonly Vec[];
}
const DEMI = 0.25;
/** Le contour d'un balcon, à partir de ses cases. `ferme` : contre un mur, pas de balustrade. `passages` : où l'on y monte. */
export function formeDuBalcon(cases: readonly { readonly q: Vec; readonly sol: string }[], ferme: (milieu: Vec) => boolean, passages: readonly Vec[]): FormeBalcon {
  const k = (x: number, y: number): string => `${Math.round(x * 4)},${Math.round(y * 4)}`;
  const la = new Map(cases.map((c) => [k(c.q.x, c.q.y), c.sol]));
  const planchers: { sol: string; contour: Vec[] }[] = [];
  // Par bandes : les planches y courent d'un bout à l'autre.
  const pris = new Set<string>();
  for (const { q, sol } of [...cases].sort((a, b) => a.q.y - b.q.y || a.q.x - b.q.x)) {
    if (pris.has(k(q.x, q.y))) continue;
    let [x1, y1] = [q.x, q.y];
    const libre = (x: number, y: number): boolean => la.get(k(x, y)) === sol && !pris.has(k(x, y));
    while (libre(x1 + 0.5, q.y)) x1 += 0.5;
    const rang = (y: number): boolean => { for (let x = q.x; x <= x1 + 1e-6; x += 0.5) if (!libre(x, y)) return false; return true; };
    while (rang(y1 + 0.5)) y1 += 0.5;
    for (let y = q.y; y <= y1 + 1e-6; y += 0.5) for (let x = q.x; x <= x1 + 1e-6; x += 0.5) pris.add(k(x, y));
    planchers.push({ sol, contour: [{ x: q.x - DEMI, y: q.y - DEMI }, { x: x1 + DEMI, y: q.y - DEMI }, { x: x1 + DEMI, y: y1 + DEMI }, { x: q.x - DEMI, y: y1 + DEMI }] });
  }
  // Chaque côté de case sans voisine, puis les bouts alignés réunis.
  const traits = new Map<string, number[]>();
  for (const { q } of cases) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    if (la.has(k(q.x + dx * 0.5, q.y + dy * 0.5))) continue;
    const m = { x: q.x + dx * DEMI, y: q.y + dy * DEMI };
    if (ferme(m) || passages.some((p) => Math.hypot(p.x - m.x, p.y - m.y) < 0.62)) continue;
    const cle = dx ? `v${m.x.toFixed(3)}` : `h${m.y.toFixed(3)}`;
    traits.set(cle, [...(traits.get(cle) ?? []), dx ? m.y : m.x]);
  }
  const bords: [Vec, Vec][] = [];
  for (const [cle, l] of traits) {
    const fixe = Number(cle.slice(1));
    const en = (t: number): Vec => (cle[0] === 'v' ? { x: fixe, y: t } : { x: t, y: fixe });
    l.sort((a, b) => a - b);
    for (let i = 0; i < l.length;) {
      let j = i;
      while (j + 1 < l.length && l[j + 1]! - l[j]! < 0.51) j++;
      bords.push([en(l[i]! - DEMI), en(l[j]! + DEMI)]);
      i = j + 1;
    }
  }
  const poteaux = new Map<string, Vec>();
  for (const [a, b] of bords) {
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 2.6));
    for (let i = 0; i <= n; i++) { const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }; poteaux.set(`${p.x.toFixed(2)},${p.y.toFixed(2)}`, p); }
  }
  return { planchers, bords, poteaux: [...poteaux.values()] };
}
/** Le balcon vu d'en haut : son plancher, son ombre sur le sol, la balustrade sur ses bords ouverts et la tête des poteaux qui le portent. */
export function dessinerBalcon(c: Ctx, env: Env, f: FormeBalcon, graine: number): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  for (const p of f.planchers) ombrer(c, p.contour, 2.4, env);
  f.planchers.forEach((p, i) => {
    dessinerSol(c, { contour: [...p.contour], sol: p.sol }, p.contour, graine + i, env);
    // Le vent et les pas la balaient : elle laisse voir les planches.
    neigeSur(c, [p.contour], (env.climat?.neige ?? 0) * 0.62, env.nuit, { graine: graine + i });
    contourEncre(c, p.contour, { ep: TRAIT.moyen, graine: 5 + i });
  });
  f.bords.forEach(([a, b], i) => balustrade(c, env, a, b, graine + i * 5));
  for (const p of f.poteaux) dessinerPoteau(c, p, 0, 0.3, PALETTE.bois, Math.round(p.x * 7 + p.y));
  c.restore();
}
/** Vu d'en bas : dessous, on marche à l'ombre. */
export function ombreSousBalcon(c: Ctx, f: FormeBalcon): void {
  c.save();
  c.globalAlpha *= 0.42;
  c.fillStyle = PALETTE.ombre;
  c.beginPath();
  for (const { contour } of f.planchers) { contour.forEach((p, i) => (i ? c.lineTo(p.x + 0.12, p.y + 0.16) : c.moveTo(p.x + 0.12, p.y + 0.16))); c.closePath(); }
  c.fill();
  c.restore();
}
