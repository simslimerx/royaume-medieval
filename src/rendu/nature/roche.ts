import type { Climat } from '../../carte/contrat';
import { creerAlea, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre, polyligneEncre, remplir, tracer } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { voilePeint } from '../textures';
import { ombreContact, ombreVolume, versLumiere } from '../volume';
import { type Ctx, type Plaque, lichens, mousser, neigeDe, neiger } from './outils';

/**
 * Une roche est un petit relief à facettes : des anneaux de points, du pied au sommet.
 * Chaque facette reçoit la lumière selon sa vraie pente ; les arêtes vives sont encrées.
 */

interface Point3 extends Vec {
  z: number;
}
interface Facette {
  pts: readonly Point3[];
  /** Normale unitaire, z vers le ciel. */
  n: readonly [number, number, number];
  h: number;
}
interface Arete {
  a: Vec;
  b: Vec;
  /** Écart de lumière entre les deux facettes, 0..1. */
  pli: number;
  g: number;
}

export interface Roche {
  x: number;
  y: number;
  /** Contour au sol adouci, dans le monde de l'objet. */
  pied: Vec[];
  haut: Vec[];
  facettes: Facette[];
  aretes: Arete[];
  sommet: Vec;
  hauteur: number;
  r: number;
  teinte: string;
  graine: number;
  mousse: Plaque[];
  lichen: Plaque[];
  fissures: Vec[][];
}

export interface DemandeRoche {
  x?: number;
  y?: number;
  rx: number;
  ry: number;
  angle?: number;
  hauteur: number;
  graine: number;
  teinte: string;
  /** Contour imposé (sinon un ovale anguleux de demi-axes rx, ry). */
  contour?: readonly Vec[];
  /** 0 = pointu, 1 = large plateau. */
  plat?: number;
  /** Part de mousse et de lichen, 0..1. */
  mousse?: number;
  lichen?: number;
  /** Côté que préfère la mousse (radians) ; par défaut, au hasard. */
  coteMousse?: number;
}

export const TEINTES_ROCHE = [melanger(PALETTE.pierreGrise, PALETTE.pierreClaire, 0.5), PALETTE.pierreClaire, melanger(PALETTE.pierreGrise, '#b4b0c4', 0.55), melanger(PALETTE.pierre, PALETTE.pierreGrise, 0.4)] as const;

function adoucir(poly: readonly Vec[], passes = 2, k = 0.16): Vec[] {
  let p = [...poly];
  for (let i = 0; i < passes; i++) {
    p = p.flatMap((a, j) => {
      const b = p[(j + 1) % p.length]!;
      return [{ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, { x: b.x + (a.x - b.x) * k, y: b.y + (a.y - b.y) * k }];
    });
  }
  return p;
}

function normale(a: Point3, b: Point3, c: Point3): [number, number, number] {
  const [ux, uy, uz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const [vx, vy, vz] = [c.x - a.x, c.y - a.y, c.z - a.z];
  let [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  if (z < 0) [x, y, z] = [-x, -y, -z];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

export function creerRoche(d: DemandeRoche): Roche {
  const { graine, hauteur } = d;
  const alea = creerAlea(graine + 0.71);
  const [X, Y] = [d.x ?? 0, d.y ?? 0];
  const r = d.contour ? Math.min(d.rx, d.ry) : Math.sqrt(d.rx * d.ry);
  const plat = d.plat ?? 0.5;
  const angle = d.angle ?? 0;
  let base: Vec[];
  if (d.contour) base = d.contour.map((p) => ({ x: p.x + X, y: p.y + Y }));
  else {
    const n = Math.max(6, Math.min(14, Math.round(5.5 + r * 2.6 + alea.entre(-0.6, 0.6))));
    const depart = alea.entre(0, 6.283);
    base = Array.from({ length: n }, (_, i) => {
      const t = depart + ((i + alea.entre(-0.28, 0.28)) / n) * 6.283;
      const e = alea.entre(0.9, 1.12);
      const [p, q] = [Math.cos(t) * d.rx * e, Math.sin(t) * d.ry * e];
      return { x: X + p * Math.cos(angle) - q * Math.sin(angle), y: Y + p * Math.sin(angle) + q * Math.cos(angle) };
    });
  }
  const n = base.length;
  const c = { x: base.reduce((s, p) => s + p.x, 0) / n, y: base.reduce((s, p) => s + p.y, 0) / n };
  // Le sommet n'est jamais au centre : une face raide, une face douce.
  const vers = alea.entre(0, 6.283);
  const sommet = { x: c.x + Math.cos(vers) * d.rx * 0.16, y: c.y + Math.sin(vers) * d.ry * 0.16 };
  const niveaux: readonly (readonly [part: number, h: number])[] =
    r < 0.42 ? [[1, 0], [0.5 + plat * 0.24, 0.85]] : r < 1.1 ? [[1, 0], [0.76 + plat * 0.1, 0.6], [0.36 + plat * 0.26, 0.94]] : [[1, 0], [0.84 + plat * 0.07, 0.45], [0.58 + plat * 0.18, 0.8], [0.26 + plat * 0.26, 0.96]];
  const anneaux = niveaux.map(([part, h], k): Point3[] =>
    base.map((p) => {
      const e = k ? part + alea.entre(-0.1, 0.08) : 1;
      const g = k / niveaux.length;
      const o = { x: c.x + (sommet.x - c.x) * g * 1.4, y: c.y + (sommet.y - c.y) * g * 1.4 };
      return { x: o.x + (p.x - c.x) * e, y: o.y + (p.y - c.y) * e, z: hauteur * Math.max(0, h + (k ? alea.entre(-0.13, 0.1) : 0)) };
    }),
  );
  const facettes: Facette[] = [];
  const aretes: Arete[] = [];
  const poser = (pts: readonly Point3[]): Facette => {
    const f = { pts, n: normale(pts[0]!, pts[1]!, pts[2]!), h: alea.suivant() };
    facettes.push(f);
    return f;
  };
  const plier = (a: Vec, b: Vec, f: Facette, q: Facette): void => {
    const pli = 1 - (f.n[0] * q.n[0] + f.n[1] * q.n[1] + f.n[2] * q.n[2]);
    if (pli > 0.03) aretes.push({ a, b, pli: Math.min(1, pli * 2.2), g: alea.entre(1, 9999) });
  };
  let dessous: Facette[] = [];
  for (let k = 0; k < anneaux.length - 1; k++) {
    const [A, B] = [anneaux[k]!, anneaux[k + 1]!];
    const premieres: Facette[] = [];
    const secondes: Facette[] = [];
    const bas: Facette[] = [];
    const haut: Facette[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, p, q] = [A[i]!, A[j]!, B[j]!, B[i]!];
      // Une diagonale sur deux part de l'autre coin.
      if (alea.chance(0.5)) {
        const f = poser([a, b, p]);
        const g = poser([a, p, q]);
        plier(a, p, f, g);
        bas.push(f); haut.push(g); premieres.push(g); secondes.push(f);
      } else {
        const f = poser([a, b, q]);
        const g = poser([b, p, q]);
        plier(b, q, f, g);
        bas.push(f); haut.push(g); premieres.push(f); secondes.push(g);
      }
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      plier(A[j]!, B[j]!, secondes[i]!, premieres[j]!);
      if (dessous.length) plier(A[i]!, A[j]!, dessous[i]!, bas[i]!);
    }
    dessous = haut;
  }
  const dernier = anneaux[anneaux.length - 1]!;
  const pointe: Point3 = { ...sommet, z: hauteur };
  // Le dessus : trois à cinq larges plats autour du point haut, pas un éventail régulier.
  const plats = Math.min(n, r < 0.42 ? 2 : r < 1.1 ? 3 : 4);
  const depart = alea.entier(0, n - 1);
  const coupes = Array.from({ length: plats + 1 }, (_, i) => depart + Math.round((i * n) / plats));
  const eventail = coupes.slice(0, -1).map((c0, i) => {
    const arc = Array.from({ length: coupes[i + 1]! - c0 + 1 }, (_, j) => dernier[(c0 + j) % n]!);
    const milieu = arc[arc.length >> 1]!;
    const f: Facette = { pts: [...arc, pointe], n: normale(arc[0]!, milieu === arc[0] ? arc[arc.length - 1]! : milieu, pointe), h: alea.suivant() };
    facettes.push(f);
    for (let j = 0; j < arc.length - 1; j++) plier(arc[j]!, arc[j + 1]!, dessous[(c0 + j) % n]!, f);
    return f;
  });
  eventail.forEach((f, i) => plier(dernier[coupes[i + 1]! % n]!, pointe, f, eventail[(i + 1) % plats]!));
  const pied = adoucir(base);
  const cote = d.coteMousse ?? alea.entre(0, 6.283);
  const plaques = (nb: number, taille: number, ecart: number): Plaque[] =>
    Array.from({ length: Math.round(nb) }, () => {
      const a = cote + alea.entre(-ecart, ecart);
      const e = alea.entre(0.35, 0.95);
      return { x: c.x + Math.cos(a) * d.rx * e, y: c.y + Math.sin(a) * d.ry * e, r: taille * alea.entre(0.55, 1.3) };
    });
  const mousse = d.mousse ? plaques(d.mousse * (5 + 9 * r), Math.min(0.24, 0.09 + r * 0.08), 0.5 + d.mousse) : [];
  const lichen = plaques((d.lichen ?? 0.4) * (3 + 7 * r), Math.min(0.15, 0.05 + r * 0.05), 3.14);
  const fissures = Array.from({ length: r > 0.45 ? 1 + Math.floor(r) : 0 }, () => {
    let a = alea.entre(0, 6.283);
    let p = { x: c.x + Math.cos(a) * d.rx * 0.8, y: c.y + Math.sin(a) * d.ry * 0.8 };
    a += Math.PI + alea.entre(-0.7, 0.7);
    const res = [p];
    for (let k = 0; k < 5; k++) {
      a += alea.entre(-0.55, 0.55);
      p = { x: p.x + Math.cos(a) * r * 0.17, y: p.y + Math.sin(a) * r * 0.17 };
      res.push(p);
    }
    return res;
  });
  return { x: c.x, y: c.y, pied, haut: adoucir(anneaux[Math.max(1, anneaux.length - 2)]!, 1), facettes, aretes, sommet, hauteur, r, teinte: varierDe(d.teinte, alea.suivant(), alea.suivant(), 0.07), graine, mousse, lichen, fissures };
}

/** Peint une roche ; `ancrer` : ombre de contact au sol. */
export function peindreRoche(ctx: Ctx, env: Env, r: Roche, climat?: Climat, o: { ancrer?: boolean } = {}): void {
  const L = versLumiere(ctx);
  const [lx, ly, lz] = [L.x * 0.72, L.y * 0.72, 0.69];
  const ombre = melanger(assombrir(r.teinte, 0.5), '#5b5478', 0.25);
  const jour = eclaircir(r.teinte, 0.58);
  const fin = env.pxParM > 25;
  if (o.ancrer !== false) ombreContact(ctx, r.pied, Math.min(0.26, 0.1 + r.r * 0.08), 0.42);
  ctx.save();
  tracer(ctx, r.pied);
  ctx.clip();
  remplir(ctx, r.pied, assombrir(r.teinte, 0.3));
  ctx.lineWidth = 0.02;
  ctx.lineJoin = 'round';
  for (const f of r.facettes) {
    const lum = f.n[0] * lx + f.n[1] * ly + f.n[2] * lz + (f.h - 0.5) * 0.09;
    const c = lum < 0.5 ? melanger(ombre, r.teinte, Math.max(0, lum + 0.12) / 0.62) : melanger(r.teinte, jour, Math.min(1, (lum - 0.5) / 0.45));
    // Déborde un peu : le contour adouci ne laisse pas de trou.
    tracer(ctx, f.pts);
    ctx.fillStyle = ctx.strokeStyle = c;
    ctx.fill();
    ctx.stroke();
  }
  voilePeint(ctx, r.pied, { graine: r.graine, force: 0.36, taille: 0.8 + r.r * 0.5, sombre: assombrir(r.teinte, 0.5), clair: eclaircir(r.teinte, 0.6) });
  if (fin) {
    for (const a of r.aretes) {
      const h = hacher(a.g);
      // Filet de lumière d'un côté, encre de l'autre ; les plis légers restent interrompus.
      const e = Math.min(TRAIT.fin * 0.8, r.r * 0.03);
      polyligneEncre(ctx, [{ x: a.a.x - L.x * e, y: a.a.y - L.y * e }, { x: a.b.x - L.x * e, y: a.b.y - L.y * e }], { ep: TRAIT.fin * 0.8, graine: a.g, couleur: alpha(PALETTE.jour, 0.15 + 0.3 * a.pli), effile: true });
      const t0 = a.pli > 0.45 ? 0 : h * 0.4;
      const t1 = a.pli > 0.45 ? 1 : t0 + 0.35 + a.pli;
      const p = (t: number): Vec => ({ x: a.a.x + (a.b.x - a.a.x) * Math.min(1, t), y: a.a.y + (a.b.y - a.a.y) * Math.min(1, t) });
      ligneEncre(ctx, p(t0), p(t1), { ep: TRAIT.detail + TRAIT.detail * a.pli, graine: a.g, tremblement: 0.02, couleur: alpha(PALETTE.encreDouce, 0.4 + 0.5 * a.pli) });
    }
    for (const [i, f] of r.fissures.entries()) {
      polyligneEncre(ctx, f.map((p) => ({ x: p.x - L.x * 0.014, y: p.y - L.y * 0.014 })), { ep: TRAIT.detail, graine: r.graine + i, couleur: alpha(PALETTE.jour, 0.5), effile: true });
      polyligneEncre(ctx, f, { ep: TRAIT.fin, graine: r.graine + i, couleur: alpha(PALETTE.encre, 0.8), effile: true });
    }
    ctx.beginPath();
    for (let i = 0; i < 22 * r.r * r.r + 8; i++) {
      const a = hacher(i, r.graine, 5) * 6.283;
      const d = Math.sqrt(hacher(i, r.graine, 6)) * r.r * 1.2;
      const g = 0.008 + 0.014 * hacher(i, r.graine, 7);
      ctx.moveTo(r.x + Math.cos(a) * d + g, r.y + Math.sin(a) * d);
      ctx.arc(r.x + Math.cos(a) * d, r.y + Math.sin(a) * d, g, 0, 7);
    }
    ctx.fillStyle = alpha(assombrir(r.teinte, 0.6), 0.45);
    ctx.fill();
    lichens(ctx, r.lichen, r.graine);
  }
  mousser(ctx, r.mousse, r.graine, climat);
  const R = r.r * 1.15;
  const neige = neigeDe(climat);
  neiger(ctx, r.pied, neige, r.graine, {
    // Le sommet blanchit d'abord ; le flanc à l'ombre, raide, reste nu le plus longtemps.
    retard: (p) => {
      const [u, v] = [(p.x - r.sommet.x) / R, (p.y - r.sommet.y) / R];
      return Math.max(0, Math.hypot(u, v) * 0.9 + Math.max(-0.2, -(u * L.x + v * L.y)) * 1.5 - 0.15);
    },
  });
  // Sous la neige, les pans se devinent encore.
  if (neige > 0.002) {
    for (const f of r.facettes) {
      const lum = f.n[0] * lx + f.n[1] * ly + f.n[2] * lz;
      tracer(ctx, f.pts);
      ctx.fillStyle = alpha('#6f7fb0', Math.max(0, Math.min(0.42, (0.8 - lum) * 0.6)) * neige);
      ctx.fill();
    }
  }
  ctx.restore();
  contourEncre(ctx, r.pied, { ep: r.r > 1 ? TRAIT.fort : r.r > 0.3 ? TRAIT.moyen * 1.2 : TRAIT.fin * 1.2, graine: r.graine });
}

/** Le sommet est plus étroit que le pied : l'ombre s'amincit. */
export function ombreRoche(ctx: Ctx, env: Env, r: Roche): void {
  ombreVolume(ctx, r.pied, r.hauteur * 0.4, env);
  ombreVolume(ctx, r.haut, r.hauteur * 0.9, env);
}
