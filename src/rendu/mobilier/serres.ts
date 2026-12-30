import { hacher } from '../alea';
import type { Env, Lumiere, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourFeuillu, courbe, ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { type Ctx, filet, latte, moellon } from '../meubles/outils';
import { braises } from '../meubles/feux';
import { fruit, panier } from '../meubles/vaisselle';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { dallesIrregulieres, terreBattue } from '../textures';
import { ombreContact, ombreInterne, ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import { chou, courge } from './marchandises';
import { bloc, bosse, dans, herbes, objet, ombreEntre } from './outils';
import type { DemandePose, DessinPose } from './registre';

/**
 * Serres : on voit d'en haut les plates-bandes à travers les vitres. Le faîte suit x, la porte est au
 * milieu du bord y positif.
 */

const P = (x: number, y: number): Vec => ({ x, y });

// ---------------------------------------------------------------- Plantations

/** Petit pied feuillu, avec ou sans fruits. */
function pied(ctx: Ctx, x: number, y: number, r: number, vert: string, fruits: string | null, graine: number): void {
  const c = varierDe(vert, hacher(graine, 1), hacher(graine, 2), 0.12);
  const dehors = contourFeuillu(x, y, r, graine, 8, 0.24);
  remplir(ctx, dehors, assombrir(c, 0.2));
  filet(ctx, dehors, assombrir(c, 0.75), 0.022, true);
  remplir(ctx, contourFeuillu(x - r * 0.1, y - r * 0.12, r * 0.66, graine + 3, 7, 0.26), c);
  remplir(ctx, contourFeuillu(x - r * 0.2, y - r * 0.24, r * 0.36, graine + 5, 5, 0.3), eclaircir(c, 0.32));
  if (fruits) for (let i = 0; i < 4; i++) {
    const a = hacher(graine, i, 3) * 6.283;
    const d = r * (0.35 + 0.35 * hacher(graine, i, 4));
    fruit(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.24, fruits, graine + i);
  }
}

const CULTURES = [
  (ctx: Ctx, x: number, y: number, r: number, g: number): void => chou(ctx, x, y, r * 0.95, g),
  (ctx: Ctx, x: number, y: number, r: number, g: number): void => pied(ctx, x, y, r, '#5a9a3c', '#d23a2a', g),
  (ctx: Ctx, x: number, y: number, r: number, g: number): void => chou(ctx, x, y, r * 0.85, g, '#a7c85a'),
  (ctx: Ctx, x: number, y: number, r: number, g: number): void => {
    pied(ctx, x, y, r, '#4c8440', null, g);
    if (hacher(g, 7) < 0.55) courge(ctx, x + r * 0.2, y + r * 0.2, r * 0.45, g, '#e0a63a');
  },
  (ctx: Ctx, x: number, y: number, r: number, g: number): void => pied(ctx, x, y, r, '#7aa84a', '#7a3b78', g),
];

/** Ce qui pousse sous cette serre. `taille` 0..1 : 0, la terre nue ; `herbes` : rien que des aromates. Sans `atelier` (catalogue, mode Atelier), le jardin fourni de toujours. */
interface Pousse { taille: number; herbes: boolean }
const pousseDe = (d: DemandePose): Pousse => ({ taille: d.atelier === 'vide' || d.atelier === 'charger' ? 0 : d.atelier === 'cuire' ? 0.5 + 0.4 * (d.avance ?? 1) : 1, herbes: d.contenu === 'legumes' });
const AROMATES = ['#7aa860', '#4f9a34', '#9fb59a', '#5fa650', '#8a7fc0'];
/** Chauffée, elle luit la nuit : un brasero au milieu de l'allée. */
const chauffee = (d: DemandePose): boolean => d.atelier === 'cuire' && d.contenu === 'feu';
const lueurs = (d: DemandePose, points: readonly Vec[], rayon: number): { lumieres?: () => Lumiere[] } =>
  (chauffee(d) ? { lumieres: () => points.map((q) => ({ ...q, rayon, couleur: PALETTE.lumiereChaude, intensite: 0.75 })) } : {});
function braseroDeSerre(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  bosse(ctx, ovale(x, y, r, r * 0.96, graine, 0.01), '#4a4a52', graine, { ep: 0.026, volume: 0.5 });
  const f = ovale(x, y, r * 0.74, r * 0.7);
  remplir(ctx, f, '#2a1410');
  braises(ctx, f, x, y, r * 0.6, r * 0.55, graine, 10);
}
/** La récolte, en paniers dans l'allée. */
function paniers(ctx: Ctx, d: DemandePose, places: readonly Vec[], r: number): void {
  if (d.atelier !== 'prete') return;
  places.slice(0, Math.max(1, Math.round(places.length * (d.avance ?? 1)))).forEach((q, i) => panier(ctx, q.x, q.y, r, r * 0.86, '#c2985a', d.graine + i, () => {
    for (let k = 0; k < 5; k++) { const a = k * 1.4 + i; pied(ctx, q.x + Math.cos(a) * r * 0.42, q.y + Math.sin(a) * r * 0.36, r * 0.36, d.contenu === 'legumes' ? AROMATES[k % 5]! : ['#5a9a3c', '#a7c85a'][k % 2]!, d.contenu === 'legumes' || k % 2 ? null : '#d23a2a', d.graine + k + i * 9); }
  }));
}

/** Plate-bande bordée de planches, une culture par planche. */
function plateBande(ctx: Ctx, x: number, y: number, l: number, h: number, culture: number, bois: string, graine: number, pousse: Pousse): void {
  const f = rectangle(x, y, l, h);
  ombreContact(ctx, f, 0.04, 0.4);
  terreBattue(ctx, f, { graine, teinte: '#6b4630' });
  ombreInterne(ctx, f, 0.06, 0.4);
  const pas = 0.36;
  const [nx, ny] = [Math.max(1, Math.round(l / pas)), Math.max(1, Math.round(h / pas))];
  const r = Math.min(l / nx, h / ny) * 0.47 * pousse.taille;
  if (r > 0) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const g = graine + i * 7 + j * 53;
    const [u, w] = [x + ((i + 0.5) / nx - 0.5) * l + (hacher(g, 8) - 0.5) * 0.05, y + ((j + 0.5) / ny - 0.5) * h + (hacher(g, 9) - 0.5) * 0.05];
    if (pousse.herbes) pied(ctx, u, w, r, AROMATES[(culture + j) % AROMATES.length]!, null, g);
    else CULTURES[culture % CULTURES.length]!(ctx, u, w, r, g);
  }
  filet(ctx, f, PALETTE.encre, 0.075, true);
  filet(ctx, f, bois, 0.042, true);
}

/** Oranger en pot de terre. */
function oranger(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  bosse(ctx, ovale(x, y, r * 0.72, r * 0.72, graine, 0.02), '#b9683f', graine, { ep: 0.024 });
  pied(ctx, x, y, r, '#3f7d3a', '#ee9a2c', graine);
}

// ---------------------------------------------------------------- Verrière

interface Verriere {
  /** Pans de verre, chacun avec la direction de sa descente. */
  pans: { forme: Vec[]; angle: number }[];
  /** Petits fers entre les vitres. */
  fins: Vec[][];
  /** Ossature : faîte, arêtiers, fermes. */
  gros: Vec[][];
}

/** Coupe un quadrilatère (a-b en haut, d-c en bas) en `nx` × `ny` vitres ; ne garde que les traits intérieurs. */
function quadriller([a, b, c, d]: readonly [Vec, Vec, Vec, Vec], nx: number, ny: number): Vec[][] {
  const m = (p: Vec, q: Vec, t: number): Vec => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const res: Vec[][] = [];
  for (let i = 1; i < nx; i++) res.push([m(a, b, i / nx), m(d, c, i / nx)]);
  for (let j = 1; j < ny; j++) res.push([m(a, d, j / ny), m(b, c, j / ny)]);
  return res;
}

function vitrer(ctx: Ctx, v: Verriere, o: { fer: string; gros: number; fin: number; bois: boolean }, graine: number): void {
  const L = versLumiere(ctx);
  v.pans.forEach(({ forme, angle }, k) => {
    const face = Math.cos(angle) * L.x + Math.sin(angle) * L.y;
    ctx.save();
    tracer(ctx, forme);
    ctx.clip();
    remplir(ctx, forme, alpha(face > 0 ? '#e4f3e6' : '#7fa9ae', 0.1 + Math.abs(face) * 0.08));
    // Reflets de ciel : longues bandes en biais, plus vives sur le pan au soleil.
    const xs = forme.map((p) => p.x);
    const ys = forme.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const n = Math.max(1, Math.round((x1 - x0) / 1.1));
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + hacher(graine, k, i)) / n) * (x1 - x0);
      const w = 0.07 + 0.16 * hacher(graine, k, i, 1);
      const b = (y1 - y0) * 0.55;
      for (const [dx, ww, a] of [[0, w, 1], [w + 0.07, 0.035, 0.8]] as const) remplir(ctx, [{ x: x + dx + b, y: y0 }, { x: x + dx + ww + b, y: y0 }, { x: x + dx + ww, y: y1 }, { x: x + dx, y: y1 }], alpha('#fbfff6', (face > 0 ? 0.38 : 0.17) * a));
    }
    ctx.restore();
  });
  const trait = (pts: readonly Vec[], ep: number): void => {
    filet(ctx, pts, PALETTE.encre, ep + 0.02);
    filet(ctx, pts, o.fer, ep);
    if (ep > 0.03) filet(ctx, pts.map((p) => ({ x: p.x + L.x * ep * 0.22, y: p.y + L.y * ep * 0.22 })), alpha(PALETTE.jour, o.bois ? 0.45 : 0.55), ep * 0.25);
  };
  for (const p of v.fins) trait(p, o.fin);
  for (const p of v.gros) trait(p, o.gros);
}

/** Ombre d'une charpente vitrée : l'ossature seule, posée entre l'égout et le faîte. */
function ombreOssature(ctx: Ctx, v: Verriere, ep: number, h: number, env: Env): void {
  for (const p of v.gros) for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1]!, p[i]!];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const [nx, ny] = [(-(b.y - a.y) / L) * ep, ((b.x - a.x) / L) * ep];
    ombreSuspendue(ctx, [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }], h, env);
  }
}

/** Muret bas, sol, allée et porte communs à toutes les serres. */
function socle(ctx: Ctx, d: DemandePose, l: number, h: number, ep: number, pierre: string): void {
  const { graine } = d;
  const plein = rectangle(0, 0, l, h);
  herbes(ctx, plein, graine, 0.35);
  dallesIrregulieres(ctx, plein, { graine, taille: 0.34, teinte: PALETTE.pave });
  // Assises du muret : une rangée de pierres de chaque côté.
  const cote = (x: number, y: number, L: number, angle: number, g: number): void => dans(ctx, x, y, angle, () => {
    const n = Math.max(2, Math.round(L / 0.42));
    for (let i = 0; i < n; i++) {
      const [a, b] = [(-L / 2 + (L * i) / n) + 0.006, -L / 2 + (L * (i + 1)) / n - 0.006];
      moellon(ctx, rectangleArrondi((a + b) / 2, 0, b - a, ep, 0.02), pierre, graine + g + i, { ep: 0.022 });
    }
  });
  cote(0, -h / 2 + ep / 2, l, 0, 1);
  cote(0, h / 2 - ep / 2, l, 0, 40);
  cote(-l / 2 + ep / 2, 0, h - ep * 2, Math.PI / 2, 80);
  cote(l / 2 - ep / 2, 0, h - ep * 2, Math.PI / 2, 120);
  contourEncre(ctx, plein, { ep: 0.04, graine });
}

/** Porte entrouverte et marche, sur le bord y positif. */
function porte(ctx: Ctx, y: number, large: number, bois: string, graine: number): void {
  bloc(ctx, rectangleArrondi(0, y + 0.03, large + 0.16, 0.2, 0.025), eclaircir(PALETTE.pierre, 0.15), graine, { ep: 0.028, biseau: 0.035 });
  for (const s of [-1, 1]) bloc(ctx, rectangle(s * (large / 2 + 0.03), y - 0.05, 0.09, 0.15), bois, graine + s, { ep: 0.024, biseau: 0.025 });
  latte(ctx, 0, y - 0.05, large, 0.06, eclaircir(bois, 0.2), { graine, ep: 0.022 });
}

export const petiteSerre: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? ['#b98a55', '#a8743f', '#e3d6b2'][modele]!, 1, 0.09);
  const pierre = d.nuance(PALETTE.pierre, 2, 0.08);
  const m = 0.14;
  const [x, y] = [l / 2 - 0.05, h / 2 - 0.05];
  const c0 = Math.floor(d.tirage(3) * 5);
  const pousse = pousseDe(d);
  const mur = 0.3; // épaisseur du mur du modèle adossé
  const p = (px: number, py: number): Vec => ({ x: px, y: py });
  let v: Verriere;
  if (modele === 1) {
    const haut = -h / 2 + mur - 0.04;
    const quad = [p(-x, haut), p(x, haut), p(x, y), p(-x, y)] as const;
    v = { pans: [{ forme: [...quad], angle: Math.PI / 2 }], fins: quadriller(quad, 8, 4), gros: [[...quad, quad[0]], [p(-x / 2, haut), p(-x / 2, y)], [p(0, haut), p(0, y)], [p(x / 2, haut), p(x / 2, y)]] };
  } else {
    const f = modele === 2 ? x - y * 0.95 : x;
    const nord = [p(-f, 0), p(f, 0), p(x, -y), p(-x, -y)] as const;
    const sud = [p(-f, 0), p(f, 0), p(x, y), p(-x, y)] as const;
    v = {
      pans: [{ forme: [...nord], angle: -Math.PI / 2 }, { forme: [...sud], angle: Math.PI / 2 }],
      fins: [...quadriller(nord, 8, 3), ...quadriller(sud, 8, 3)],
      gros: [[p(-x, -y), p(x, -y), p(x, y), p(-x, y), p(-x, -y)], [p(-f, 0), p(f, 0)]],
    };
    if (modele === 2) {
      for (const s of [-1, 1]) {
        const cote = [p(s * f, 0), p(s * f, 0), p(s * x, y), p(s * x, -y)] as const;
        v.pans.push({ forme: [p(s * f, 0), p(s * x, y), p(s * x, -y)], angle: s > 0 ? 0 : Math.PI });
        v.fins.push(...quadriller(cote, 5, 3));
        for (const t of [-1, 1]) v.gros.push([p(s * f, 0), p(s * x, t * y)]);
      }
    } else for (const k of [-0.5, 0, 0.5]) v.gros.push([p(k * 2 * x * 0.5, -y), p(k * 2 * x * 0.5, y)]);
  }
  return [
    objet('exterieurBas', [rectangle(0, 0, l, h)], (ctx) => {
      socle(ctx, d, l, h, m, pierre);
      const [il, ih] = [l - m * 2, h - m * 2];
      if (modele === 1) {
        // Banquettes contre le mur et devant, allée au milieu.
        plateBande(ctx, 0, -0.28, il - 0.1, 0.62, c0, bois, graine, pousse);
        for (const s of [-1, 1]) plateBande(ctx, s * (il / 4 + 0.14), 0.62, il / 2 - 0.38, 0.56, c0 + 1 + (s > 0 ? 1 : 0), bois, graine + 5 + s, pousse);
      } else {
        for (const s of [-1, 1]) {
          plateBande(ctx, s * (il / 4 + 0.15), -ih / 4 - 0.1, il / 2 - 0.4, ih / 2 - 0.3, c0 + (s > 0 ? 1 : 0), bois, graine + s, pousse);
          plateBande(ctx, s * (il / 4 + 0.15), ih / 4 + 0.08, il / 2 - 0.4, ih / 2 - 0.26, c0 + (s > 0 ? 3 : 2), bois, graine + 9 + s, pousse);
        }
        oranger(ctx, 0, -ih / 2 + 0.28, 0.2, graine);
      }
      if (chauffee(d)) braseroDeSerre(ctx, 0, modele === 1 ? 0.18 : 0.05, 0.13, graine);
      paniers(ctx, d, [P(0, 0.72), P(0, 0.4), P(0, 0.08)], 0.15);
      porte(ctx, h / 2 - 0.02, 0.56, bois, graine);
    }, (ctx, env) => ombreVolume(ctx, rectangle(0, 0, l, h), 0.5, env)),
    { ...lueurs(d, [P(0, 0.1)], 3), ...objet('exterieurHaut', [], (ctx) => {
      vitrer(ctx, v, { fer: bois, gros: 0.065, fin: 0.024, bois: true }, graine);
      if (modele === 1) {
        // Mur de pierre qui garde la chaleur, tout le long du dos.
        const n = 8;
        ombreContact(ctx, rectangle(0, -h / 2 + mur / 2, l, mur), 0.1, 0.5);
        for (let i = 0; i < n; i++) moellon(ctx, rectangleArrondi(-l / 2 + (l * (i + 0.5)) / n, -h / 2 + mur / 2, l / n - 0.012, mur, 0.03), eclaircir(pierre, 0.12), graine + i * 3, { ep: 0.028 });
        contourEncre(ctx, rectangle(0, -h / 2 + mur / 2, l, mur), { ep: 0.04, graine });
      } else {
        const f = modele === 2 ? x - y * 0.95 : x;
        latte(ctx, 0, 0, f * 2 + 0.12, 0.1, eclaircir(bois, 0.15), { graine, ep: 0.026, relief: 1 });
        if (modele === 2) for (const s of [-1, 1]) bosse(ctx, ovale(s * f, 0, 0.075, 0.075), PALETTE.or, graine, { ep: 0.022, volume: 0.7 });
        else {
          // Châssis entrouvert pour aérer.
          const s = d.tirage(6) < 0.5 ? -1 : 1;
          const q = rectangle(s * x * 0.62, y * 0.42, x * 0.24, y * 0.5, 0.05);
          ombreContact(ctx, q, 0.08, 0.5);
          remplir(ctx, q, alpha('#e6f6f0', 0.55));
          filet(ctx, q, PALETTE.encre, 0.06, true);
          filet(ctx, q, bois, 0.032, true);
        }
      }
    }, (ctx, env) => {
      if (modele === 1) ombreVolume(ctx, rectangle(0, -h / 2 + mur / 2, l, mur), H, env);
      ombreOssature(ctx, v, 0.04, H * 0.8, env);
    }) },
  ];
};

export const grandeSerre: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const fer = d.nuance(d.teinte ?? ['#4d5a56', '#e6e0cc', '#7d8590'][modele]!, 1, 0.07);
  const pierre = d.nuance(PALETTE.pierreClaire, 2, 0.06);
  const m = 0.2;
  const [x, y] = [l / 2 - 0.08, h / 2 - 0.08];
  const p = (px: number, py: number): Vec => ({ x: px, y: py });
  const c0 = Math.floor(d.tirage(3) * 5);
  const pousse = pousseDe(d);
  const nord = [p(-x, 0), p(x, 0), p(x, -y), p(-x, -y)] as const;
  const sud = [p(-x, 0), p(x, 0), p(x, y), p(-x, y)] as const;
  const v: Verriere = { pans: [], fins: [], gros: [[p(-x, -y), p(x, -y), p(x, y), p(-x, y), p(-x, -y)]] };
  const R = 1.12;
  const oct = (r: number): Vec[] => polygoneRegulier(0, 0, r, 8, Math.PI / 8);
  if (modele === 2) {
    // Voûte : les pannes se serrent vers les bords, comme un cylindre vu d'en haut.
    const rang = [0, 0.38, 0.7, 0.92, 1];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      v.pans.push({ forme: [p(-x, s * y * rang[i]!), p(x, s * y * rang[i]!), p(x, s * y * rang[i + 1]!), p(-x, s * y * rang[i + 1]!)], angle: (s * Math.PI) / 2 });
      if (i) v.fins.push([p(-x, s * y * rang[i]!), p(x, s * y * rang[i]!)]);
    }
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const u = -x + (2 * x * i) / n;
      // Cercles de plomb légèrement cintrés à l'œil.
      if (i > 0 && i < n) v.gros.push(courbe([p(u, -y), p(u + 0.05, -y * 0.5), p(u + 0.07, 0), p(u + 0.05, y * 0.5), p(u, y)], 4));
      if (i < n) v.fins.push([p(u + x / n, -y), p(u + x / n, y)]);
    }
    v.gros.push([p(-x, 0), p(x, 0)]);
  } else {
    v.pans.push({ forme: [...nord], angle: -Math.PI / 2 }, { forme: [...sud], angle: Math.PI / 2 });
    v.fins.push(...quadriller(nord, 12, 3), ...quadriller(sud, 12, 3));
    for (let i = 1; i < 6; i++) if (modele === 0 || i !== 3) v.gros.push([p(-x + (2 * x * i) / 6, -y), p(-x + (2 * x * i) / 6, y)]);
    v.gros.push([p(-x, 0), p(x, 0)]);
  }
  return [
    objet('exterieurBas', [rectangle(0, 0, l, h)], (ctx) => {
      socle(ctx, d, l, h, m, pierre);
      // Allée en croix : quatre carrés de cultures, eau et orangers au centre.
      const bois = '#8f623d';
      const [il, ih] = [l / 2 - m - 0.12, h / 2 - m - 0.1];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const k of [0, 1]) {
        const large = (il - 0.75) / 2 - 0.05;
        plateBande(ctx, sx * (0.72 + large / 2 + k * (large + 0.14)), sy * (0.32 + (ih - 0.32) / 2), large, ih - 0.34, c0 + (sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + k * 2, bois, graine + k * 9 + sx * 3 + sy, pousse);
      }
      const bassin = ovale(0, 0, 0.32, 0.32, graine, 0.01, 0, 30);
      bosse(ctx, ovale(0, 0, 0.42, 0.42, graine, 0.01, 0, 32), pierre, graine, { ep: 0.03, volume: 0.3 });
      remplir(ctx, bassin, '#3f8aa6');
      ombreInterne(ctx, bassin, 0.08, 0.5);
      for (const r of [0.12, 0.21]) filet(ctx, ovale(0.01, 0.01, r, r, 1, 0.02).slice(0, 9), alpha('#e2f6f0', 0.8), 0.014);
      contourEncre(ctx, bassin, { ep: 0.022, graine });
      for (const [i, [ox, oy]] of ([[0, -1.28], [-0.36, -0.78], [0.36, -0.78], [-0.42, 0.78], [0.42, 0.78]] as const).entries()) oranger(ctx, ox, oy, 0.23, graine + i * 5);
      if (chauffee(d)) for (const s of [-1, 1]) braseroDeSerre(ctx, s * 1.7, 0, 0.15, graine + s);
      paniers(ctx, d, [P(0, 1.2), P(0.62, 0), P(-0.62, 0), P(1.1, 0), P(-1.1, 0), P(1.6, 0)], 0.17);
      porte(ctx, h / 2 - 0.02, 0.9, fer, graine);
    }, (ctx, env) => ombreVolume(ctx, rectangle(0, 0, l, h), 0.6, env)),
    { ...lueurs(d, [P(-1.7, 0), P(1.7, 0)], 3.4), ...objet('exterieurHaut', [], (ctx) => {
      vitrer(ctx, v, { fer, gros: 0.07, fin: 0.022, bois: false }, graine);
      if (modele === 0) {
        // Crête ajourée de fers de lance le long du faîte.
        for (let i = 0; i <= 24; i++) {
          const u = -x + (2 * x * i) / 24;
          remplir(ctx, [p(u, -0.085), p(u + 0.03, 0), p(u, 0.085), p(u - 0.03, 0)], i % 2 ? PALETTE.or : fer);
          filet(ctx, [p(u, -0.085), p(u + 0.03, 0), p(u, 0.085), p(u - 0.03, 0)], PALETTE.encre, 0.012, true);
        }
        for (const s of [-1, 1]) bosse(ctx, ovale(s * x, 0, 0.09, 0.09), PALETTE.or, graine, { ep: 0.024, volume: 0.7 });
      } else if (modele === 1) {
        // Lanternon octogonal, plus haut que la nef.
        const [bas, haut] = [oct(R), oct(0.2)];
        ombreContact(ctx, bas, 0.16, 0.45);
        const lan: Verriere = { pans: [], fins: [], gros: [[...bas, bas[0]!]] };
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          const q = [haut[i]!, haut[j]!, bas[j]!, bas[i]!] as const;
          lan.pans.push({ forme: [...q], angle: Math.PI / 8 + ((i + 0.5) / 8) * 6.283 });
          lan.fins.push(...quadriller(q, 3, 3));
          lan.gros.push([haut[i]!, bas[i]!]);
        }
        vitrer(ctx, lan, { fer, gros: 0.075, fin: 0.022, bois: false }, graine + 5);
        bloc(ctx, oct(0.22), fer, graine, { ep: 0.028, biseau: 0.05 });
        bosse(ctx, ovale(0, 0, 0.11, 0.11), PALETTE.or, graine, { ep: 0.024, volume: 0.75 });
        for (const s of [-1, 1]) bosse(ctx, ovale(s * x, 0, 0.08, 0.08), PALETTE.or, graine, { ep: 0.022, volume: 0.7 });
      }
      // Dés de pierre aux angles, coiffés d'une boule.
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        bloc(ctx, rectangle(sx * (l / 2 - 0.1), sy * (h / 2 - 0.1), 0.3, 0.3), eclaircir(pierre, 0.1), graine, { ep: 0.034, biseau: 0.06 });
        bosse(ctx, ovale(sx * (l / 2 - 0.1), sy * (h / 2 - 0.1), 0.085, 0.085), eclaircir(pierre, 0.25), graine, { ep: 0.022, volume: 0.7 });
      }
    }, (ctx, env) => {
      ombreOssature(ctx, v, 0.045, H * 0.75, env);
      if (modele === 1) ombreEntre(ctx, oct(0.22), H * 0.8, H, env);
    }) },
  ];
};
