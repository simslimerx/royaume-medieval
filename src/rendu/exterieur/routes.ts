import { bruit1, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, remplir } from '../encre';
import { boite, contourDentele, normaleEn } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { dallesIrregulieres, lisiere, terreBattue } from '../textures';
import { biseau, versLumiere } from '../volume';
import { motifNeige, neigeSur } from './neige';
import type { DemandeTrace, DessinTrace } from './registre';
import { type Etat, etatDe, verdure } from './saisons';

/**
 * Routes : terre battue, gravier, pavés.
 *
 * Croisements : chaque route est peinte en deux couches, ses BORDS (`sol`) puis sa CHAUSSÉE (`plancher`, ou `tapis`
 * pour les pavés). Toutes les chaussées passent donc par-dessus tous les bords : là où deux routes se rejoignent, la
 * bordure s'ouvre d'elle-même. Et les pavés passent par-dessus la terre et le gravier, qui viennent mourir contre eux.
 * Les matières sont ancrées sur le monde avec une graine fixe : deux chaussées du même genre se fondent sans couture.
 */

type Ctx = CanvasRenderingContext2D;
const GRAINE = 7;

// ---------------------------------------------------------------- Géométrie

/** Tracé aux angles arrondis, en points serrés. Les bouts et les longues lignes ne bougent pas. */
export function adoucirTrace(trace: readonly Vec[], rayon: number, ferme: boolean): Vec[] {
  const n = trace.length;
  const res: Vec[] = [];
  const vers = (a: Vec, b: Vec, d: number): Vec => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l };
  };
  trace.forEach((p, i) => {
    if (!ferme && (i === 0 || i === n - 1)) return void res.push(p);
    const [a, b] = [trace[(i - 1 + n) % n]!, trace[(i + 1) % n]!];
    const d = Math.min(rayon, Math.hypot(a.x - p.x, a.y - p.y) / 2, Math.hypot(b.x - p.x, b.y - p.y) / 2);
    const [u, v] = [vers(p, a, d), vers(p, b, d)];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      res.push({ x: u.x * (1 - t) ** 2 + 2 * p.x * t * (1 - t) + v.x * t * t, y: u.y * (1 - t) ** 2 + 2 * p.y * t * (1 - t) + v.y * t * t });
    }
  });
  if (ferme) res.push(res[0]!);
  // Pas réguliers : les tronçons, les bordures et les ornières se posent dessus.
  const dense: Vec[] = [];
  for (let i = 0; i < res.length - 1; i++) {
    const [a, b] = [res[i]!, res[i + 1]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-4) continue;
    const k = Math.max(1, Math.round(l / 0.5));
    for (let j = 0; j < k; j++) dense.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k });
  }
  dense.push(res[res.length - 1]!);
  return dense;
}

interface Axe {
  pts: Vec[];
  normales: Vec[];
  ferme: boolean;
}

const axeDe = (d: DemandeTrace): Axe => {
  const pts = adoucirTrace(d.trace, d.fiche.largeur * 0.75, d.ferme);
  const n = pts.length;
  const normales = pts.map((_, i) => {
    // Une boucle finit sur son premier point : même normale aux deux bouts.
    const v = d.ferme && (i === 0 || i === n - 1) ? normaleEn([pts[n - 2]!, pts[0]!, pts[1]!], 1, false) : normaleEn(pts, i, false);
    const l = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / l, y: v.y / l };
  });
  return { pts, normales, ferme: d.ferme };
};

const decale = ({ pts, normales }: Axe, d: (i: number) => number, de = 0, a = pts.length - 1): Vec[] => {
  const res: Vec[] = [];
  for (let i = de; i <= a; i++) res.push({ x: pts[i]!.x + normales[i]!.x * d(i), y: pts[i]!.y + normales[i]!.y * d(i) });
  return res;
};

/** Bout arrondi d'une route ouverte, du bord droit au bord gauche ; il s'enfonce dans la route qu'il rejoint. */
const bout = ({ pts, normales }: Axe, fin: boolean, w: number): Vec[] => {
  const i = fin ? pts.length - 1 : 0;
  const [p, m] = [pts[i]!, normales[i]!];
  const s = fin ? 1 : -1;
  return Array.from({ length: 9 }, (_, k) => {
    const a = ((k + 1) / 10) * Math.PI;
    const [u, v] = [Math.cos(a) * w * s, Math.sin(a) * w * 0.8 * s];
    return { x: p.x + m.x * u + m.y * v, y: p.y + m.y * u - m.x * v };
  });
};

/** Chaussée découpée en morceaux d'une dizaine de mètres : chacun ne coûte que sa propre place. `w0` : demi-largeur. */
function morceaux(axe: Axe, w0: number, ondule = 0): Vec[][] {
  const res: Vec[][] = [];
  const n = axe.pts.length - 1;
  // Un bord de terre ondule ; il se referme sans cran aux deux bouts.
  const bord = (s: number) => (i: number): number => s * (w0 + ondule * bruit1(i * 0.7, s + 2) * Math.min(1, i / 3, (n - i) / 3));
  // La langue de terre s'effiloche là où elle rejoint une autre route.
  const cap = (fin: boolean): Vec[] => bout(axe, fin, w0).flatMap((p, k, t) => {
    if (!ondule) return [p];
    const q = t[Math.min(k + 1, t.length - 1)]!;
    const o = axe.pts[fin ? n : 0]!;
    return [0, 1, 2].map((j) => {
      const [x, y] = [p.x + ((q.x - p.x) * j) / 3, p.y + ((q.y - p.y) * j) / 3];
      const e = 1 - 0.34 * hacher(x, y, 871);
      return { x: o.x + (x - o.x) * e, y: o.y + (y - o.y) * e };
    });
  });
  for (let i = 0; i < n; i += 20) {
    const j = n - i < 30 ? n : i + 20;
    res.push([
      ...decale(axe, bord(1), i, j), ...(j === n && !axe.ferme ? cap(true) : []),
      ...decale(axe, bord(-1), i, j).reverse(), ...(i === 0 && !axe.ferme ? cap(false) : []),
    ]);
    if (j === n) break;
  }
  return res;
}

/** Contour entier, pour les lisières. Une boucle en a deux. */
const contours = (axe: Axe, w: number): Vec[][] =>
  axe.ferme ? [decale(axe, () => w), decale(axe, () => -w)] : [[...decale(axe, () => w), ...bout(axe, true, w), ...decale(axe, () => -w).reverse(), ...bout(axe, false, w)]];

// ---------------------------------------------------------------- Pinceaux

function trainer(ctx: Ctx, lignes: readonly (readonly Vec[])[], couleur: string | CanvasPattern, ep: number, dx = 0, dy = 0): void {
  ctx.beginPath();
  for (const l of lignes) l.forEach((p, i) => (i ? ctx.lineTo(p.x + dx, p.y + dy) : ctx.moveTo(p.x + dx, p.y + dy)));
  ctx.strokeStyle = couleur;
  ctx.lineWidth = ep;
  ctx.stroke();
}

/** Deux ornières, à l'écart des roues d'une charrette, qui serpentent un peu. */
const ornieres = (axe: Axe, graine: number): Vec[][] => [-0.62, 0.62].map((e, k) => decale(axe, (i) => e + 0.09 * bruit1(i * 0.35, graine + k) + 0.05 * bruit1(i * 1.1, graine + 3)));

function creuser(ctx: Ctx, lignes: readonly (readonly Vec[])[], sol: string, force: number): void {
  const L = versLumiere(ctx);
  for (const [ep, a] of [[0.36, 0.13], [0.26, 0.17], [0.16, 0.2]] as const) trainer(ctx, lignes, alpha(assombrir(sol, 0.7), a * force), ep);
  // Lèvre claire du côté opposé à la lumière, ombre du côté de la lumière : c'est un creux.
  trainer(ctx, lignes, alpha(eclaircir(sol, 0.5), 0.5 * force), 0.035, -L.x * 0.17, -L.y * 0.17);
  trainer(ctx, lignes, alpha(assombrir(sol, 0.6), 0.5 * force), 0.03, L.x * 0.13, L.y * 0.13);
}

/** Neige de la chaussée : quelques plaques, et les creux qui se remplissent. Le sol reste toujours visible. */
function enneigerChaussee(ctx: Ctx, polys: readonly (readonly Vec[])[], creux: readonly (readonly Vec[])[], epCreux: number, etat: Etat | null, nuit: number): void {
  const n = etat?.neige ?? 0;
  if (n <= 0.002) return;
  // Deux semis de tailles sans rapport : le long d'une route droite, un seul se répéterait à l'œil.
  for (const [taille, k] of [[0.83, 0], [1.37, 9]] as const) neigeSur(ctx, polys, n * 0.2, nuit, { graine: GRAINE + k, taille });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  trainer(ctx, creux, motifNeige(ctx, n * 0.84, nuit, GRAINE + 1, 0.55), epCreux * (0.4 + 0.6 * n));
  ctx.restore();
}

/** Accotement : terre sombre sous l'herbe qui mord, puis la neige, pleine comme dans le pré. */
function accotement(ctx: Ctx, axe: Axe, w: number, sol: string, graine: number, etat: Etat | null, nuit: number, herbeux = true): void {
  const tours = contours(axe, w).map((c, k) => contourDentele(c, 0.09, graine + k, 0.16));
  ctx.beginPath();
  for (const c of tours) ajouter(ctx, c);
  ctx.fillStyle = assombrir(sol, 0.3);
  ctx.fill('evenodd');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(assombrir(sol, 0.6), 0.22);
  ctx.lineWidth = 0.12;
  ctx.stroke();
  if (herbeux) tours.forEach((c, k) => lisiere(ctx, c, { graine: graine + k, teinte: verdure(PALETTE.herbe, etat) }));
  if (etat && etat.neige > 0.002) {
    ctx.save();
    ctx.lineJoin = 'round';
    trainer(ctx, tours.map((c) => [...c, c[0]!]), motifNeige(ctx, etat.neige * 0.96, nuit, 1, 1.2), 0.42);
    ctx.restore();
  }
}

const route = (bords: (ctx: Ctx, etat: Etat | null, nuit: number) => void, chaussee: (ctx: Ctx, etat: Etat | null, nuit: number) => void, dessus: 'plancher' | 'tapis' = 'plancher'): ObjetScene[] =>
  ([['sol', bords], [dessus, chaussee]] as const).map(([couche, f]) => ({
    couche,
    dessiner(ctx, env) {
      const etat = etatDe(env);
      ctx.save();
      ctx.lineCap = ctx.lineJoin = 'round';
      f(ctx, etat, etat ? env.nuit : 0);
      ctx.restore();
    },
  }));

// ---------------------------------------------------------------- Terre battue

export const routeTerre: DessinTrace = (d) => {
  const axe = axeDe(d);
  const w = d.fiche.largeur / 2;
  const sol = melanger(PALETTE.terre, PALETTE.terreClaire, 0.55);
  const polys = morceaux(axe, w - 0.19, 0.12);
  const traces = ornieres(axe, d.graine);
  // Touffes au milieu, par paquets.
  const milieu = d.modele === 1 ? axe.pts.flatMap((p, i) => Array.from({ length: 11 }, (_, k) => {
    const m = axe.normales[i]!;
    const [e, s] = [(hacher(i, k, d.graine, 1) - 0.5) * 0.42, (hacher(i, k, d.graine, 2) - 0.5) * 0.5];
    return { x: p.x + m.x * e + m.y * s, y: p.y + m.y * e - m.x * s, r: 0.03 + 0.05 * hacher(i, k, d.graine, 3), u: bruit1(i * 0.3, d.graine + 5) };
  })).filter((q) => q.u > -0.55) : [];
  return route(
    (ctx, etat, nuit) => accotement(ctx, axe, w, sol, d.graine, etat, nuit),
    (ctx, etat, nuit) => {
      for (const p of polys) terreBattue(ctx, p, { graine: GRAINE, teinte: sol, usure: 0.3 });
      creuser(ctx, traces, sol, 1);
      if (milieu.length) {
        for (const [k, c] of [[1.35, assombrir(PALETTE.herbeFoncee, 0.35)], [1, PALETTE.herbeFoncee], [0.62, PALETTE.herbe]] as const) {
          ctx.beginPath();
          for (const q of milieu) {
            const [x, y] = [q.x - (1 - k) * 0.03, q.y - (1 - k) * 0.04];
            ctx.moveTo(x + q.r * k, y);
            ctx.arc(x, y, q.r * k, 0, 7);
          }
          ctx.fillStyle = verdure(c, etat);
          ctx.fill();
        }
      }
      enneigerChaussee(ctx, polys, milieu.length ? [...traces, axe.pts] : traces, 0.27, etat, nuit);
    },
  );
};

// ---------------------------------------------------------------- Gravier

/** Cailloux rangés sur une grille du monde : trois tons, un cerne commun. Seuls ceux de la chaussée sont gardés. */
function gravillons(ctx: Ctx, axe: Axe, w: number, teinte: string): void {
  const pas = 0.115;
  const vus = new Set<string>();
  const lots = [new Path2D(), new Path2D(), new Path2D()] as const;
  const eclats = new Path2D();
  axe.pts.forEach((p, i) => {
    const m = axe.normales[i]!;
    const b = boite([-1, 1].flatMap((s) => [-0.3, 0.3].map((t) => ({ x: p.x + m.x * w * s + m.y * t, y: p.y + m.y * w * s - m.x * t }))));
    for (let u = Math.floor(b.x0 / pas); u * pas < b.x1; u++) {
      for (let v = Math.floor(b.y0 / pas); v * pas < b.y1; v++) {
        const [x, y] = [(u + hacher(u, v, 851)) * pas, (v + hacher(u, v, 852)) * pas];
        if (Math.abs((x - p.x) * m.x + (y - p.y) * m.y) > w || Math.abs((x - p.x) * m.y - (y - p.y) * m.x) > 0.3) continue;
        const cle = `${u},${v}`;
        if (vus.has(cle)) continue;
        vus.add(cle);
        const r = 0.034 + 0.04 * hacher(u, v, 853) ** 1.5;
        const a = hacher(u, v, 854) * 3.14;
        const lot = lots[Math.floor(hacher(u, v, 855) * 3)]!;
        lot.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        lot.ellipse(x, y, r, r * 0.72, a, 0, 6.2832);
        eclats.moveTo(x - r * 0.05, y - r * 0.28);
        eclats.arc(x - r * 0.25, y - r * 0.28, r * 0.3, 0, 7);
      }
    }
  });
  ctx.strokeStyle = alpha(assombrir(teinte, 0.72), 0.8);
  ctx.lineWidth = 0.022;
  for (const l of lots) ctx.stroke(l);
  [assombrir(teinte, 0.18), teinte, eclaircir(teinte, 0.35)].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.fill(lots[k]!);
  });
  ctx.fillStyle = alpha(PALETTE.jour, 0.55);
  ctx.fill(eclats);
}

/** Pierres de rive, posées bout à bout le long de la chaussée ; `droites` = bordures taillées. */
function bordure(axe: Axe, d0: number, large: number, pas: number, graine: number, droites: boolean): { p: Vec[]; g: number }[] {
  const res: { p: Vec[]; g: number }[] = [];
  const cumul = [0];
  for (let i = 1; i < axe.pts.length; i++) cumul.push(cumul[i - 1]! + Math.hypot(axe.pts[i]!.x - axe.pts[i - 1]!.x, axe.pts[i]!.y - axe.pts[i - 1]!.y));
  const total = cumul[cumul.length - 1]!;
  for (const cote of [-1, 1]) {
    let i = 0;
    const point = (s: number, d: number): Vec => {
      while (i > 0 && cumul[i]! > s) i--;
      while (i < cumul.length - 2 && cumul[i + 1]! < s) i++;
      const t = (s - cumul[i]!) / (cumul[i + 1]! - cumul[i]! || 1);
      const [a, b, m, n] = [axe.pts[i]!, axe.pts[i + 1]!, axe.normales[i]!, axe.normales[i + 1]!];
      const e = d * cote;
      return { x: a.x + (b.x - a.x) * t + (m.x + (n.x - m.x) * t) * e, y: a.y + (b.y - a.y) * t + (m.y + (n.y - m.y) * t) * e };
    };
    const nb = Math.max(1, Math.round(total / pas));
    for (let k = 0; k < nb; k++) {
      const h = (j: number): number => hacher(k, cote, graine, j) - 0.5;
      const jeu = droites ? 0.02 : 0.05;
      const [s0, s1] = [(k / nb) * total + jeu * (0.5 + h(1)), ((k + 1) / nb) * total - jeu * (0.5 + h(2))];
      const [a, b] = [d0 + (droites ? 0 : h(3) * 0.08), d0 + large * (1 + (droites ? 0 : h(4) * 0.5))];
      const c = droites ? 0.03 : large * 0.3;
      res.push({ g: k * 7 + cote, p: [point(s0 + c, a), point((s0 + s1) / 2, a), point(s1 - c, a), point(s1, a + c), point(s1, b - c), point(s1 - c, b), point((s0 + s1) / 2, b), point(s0 + c, b), point(s0, b - c), point(s0, a + c)] });
    }
  }
  return res;
}

function peindreBordure(ctx: Ctx, pierres: readonly { p: Vec[]; g: number }[], teinte: string, etat: Etat | null, nuit: number): void {
  ctx.beginPath();
  for (const q of pierres) ajouter(ctx, q.p);
  ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.14);
  for (const l of [0.3, 0.18]) {
    ctx.lineWidth = l;
    ctx.stroke();
  }
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = TRAIT.moyen * 1.5;
  ctx.stroke();
  for (const q of pierres) {
    remplir(ctx, q.p, varierDe(teinte, hacher(q.g, 861), hacher(q.g, 862), 0.13));
    biseau(ctx, q.p, 0.045, 0.9);
  }
  // Un peu de pierre reste à nu : la bordure guide l'œil même au cœur de l'hiver.
  if (etat) neigeSur(ctx, pierres.map((q) => q.p), etat.neige * 0.72, nuit, { graine: 3, taille: 0.5 });
}

export const routeGravier: DessinTrace = (d) => {
  const axe = axeDe(d);
  const w = d.fiche.largeur / 2;
  const teinte = d.modele === 0 ? '#c9b48c' : '#aaa69f';
  const polys = morceaux(axe, w - 0.2, 0.05);
  const traces = ornieres(axe, d.graine);
  const rives = bordure(axe, w - 0.26, 0.2, 0.36, d.graine, false);
  return route(
    (ctx, etat, nuit) => {
      accotement(ctx, axe, w, PALETTE.terre, d.graine, etat, nuit);
      peindreBordure(ctx, rives, eclaircir(teinte, 0.12), etat, nuit);
    },
    (ctx, etat, nuit) => {
      for (const p of polys) terreBattue(ctx, p, { graine: GRAINE, teinte: assombrir(teinte, 0.14), usure: 0 });
      gravillons(ctx, axe, w - 0.24, teinte);
      // Passage des roues : le gravier y est tassé et plus clair au milieu.
      creuser(ctx, traces, assombrir(teinte, 0.1), 0.55);
      enneigerChaussee(ctx, polys, traces, 0.24, etat, nuit);
    },
  );
};

// ---------------------------------------------------------------- Pavés

export const routePavee: DessinTrace = (d) => {
  const axe = axeDe(d);
  const w = d.fiche.largeur / 2;
  const [paves, pierre] = d.modele === 0 ? ([PALETTE.pave, PALETTE.pierreClaire] as const) : (['#9d9a9c', '#c3bfba'] as const);
  const polys = morceaux(axe, w - 0.27);
  const caniveaux = [-1, 1].map((s) => decale(axe, () => s * (w - 0.33)));
  const bords = bordure(axe, w - 0.27, 0.25, 0.72, d.graine, true);
  return route(
    (ctx, etat, nuit) => {
      accotement(ctx, axe, w, PALETTE.terre, d.graine, etat, nuit, false);
      peindreBordure(ctx, bords, pierre, etat, nuit);
    },
    (ctx, etat, nuit) => {
      for (const p of polys) dallesIrregulieres(ctx, p, { graine: GRAINE, teinte: paves, taille: 0.42, irregularite: 0.55, mousse: 0, usure: 0.35 });
      // Usure des roues : deux bandes polies, à peine plus claires.
      for (const [ep, a] of [[0.5, 0.07], [0.3, 0.08]] as const) trainer(ctx, ornieres(axe, d.graine), alpha(PALETTE.jour, a), ep);
      enneigerChaussee(ctx, polys, caniveaux, 0.2, etat, nuit);
    },
    'tapis',
  );
};
