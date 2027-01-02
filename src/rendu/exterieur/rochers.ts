import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, ligneEncre, remplir, tracer } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varier } from '../palette';
import { voilePeint } from '../textures';
import { ombreContact, ombreVolume, versLumiere } from '../volume';
import { type Feuillage, creerTouffe, peindreFeuillage, varierTeintes } from './feuillage';
import type { DessinPose } from './registre';

/** Rochers clairs à pans doux. */

interface Bloc {
  x: number;
  y: number;
  /** Angles au sol et angles du dessus, mêmes indices ; `pied` est le contour adouci. */
  coins: Vec[];
  haut: Vec[];
  pied: Vec[];
  /** Où l'arête du sommet coupe le dessus. */
  arete: number;
  r: number;
  teinte: string;
  g: number;
}

/** Arrondit les angles d'un polygone en coupant ses coins, sans lui ôter ses pans. */
function adoucir(poly: readonly Vec[], passes = 2): Vec[] {
  let p = [...poly];
  for (let k = 0; k < passes; k++) {
    p = p.flatMap((a, i) => {
      const b = p[(i + 1) % p.length]!;
      return [{ x: a.x * 0.84 + b.x * 0.16, y: a.y * 0.84 + b.y * 0.16 }, { x: a.x * 0.16 + b.x * 0.84, y: a.y * 0.16 + b.y * 0.84 }];
    });
  }
  return p;
}

/** Blocs : position, rayons et orientation, en fraction du rayon. */
const GROUPES: readonly (readonly (readonly [x: number, y: number, rx: number, ry: number, angle: number])[])[] = [
  [[0, 0, 0.98, 0.76, 0.3]],
  [[0.5, 0.38, 0.4, 0.33, 0.6], [-0.6, 0.36, 0.3, 0.25, -0.4], [-0.1, -0.2, 0.7, 0.56, -0.2], [0.7, -0.3, 0.2, 0.17, 0.2]],
  [[0.42, 0.3, 0.5, 0.4, 0.9], [-0.24, -0.08, 0.72, 0.6, 0.1]],
];

export const rocher: DessinPose = ({ fiche, graine, modele, teinte }): ObjetScene[] => {
  const alea = creerAlea(graine + modele * 71);
  const R = fiche.rayon * alea.entre(0.93, 1.03);
  const tour = alea.entre(0, 6.283);
  const base = teinte ?? alea.choix([melanger(PALETTE.pierreGrise, PALETTE.pierreClaire, 0.55), PALETTE.pierreClaire, melanger(PALETTE.pierreGrise, '#b9b4c4', 0.5)]);
  const blocs = GROUPES[modele]!.map(([u, v, rx, ry, a], k): Bloc => {
    const n = rx > 0.45 ? 7 : 5;
    const x = (u * Math.cos(tour) - v * Math.sin(tour)) * R;
    const y = (u * Math.sin(tour) + v * Math.cos(tour)) * R;
    const depart = alea.entre(0, 6.283);
    const b = a + tour;
    const coins = Array.from({ length: n }, (_, i) => {
      const t = depart + ((i + alea.entre(-0.24, 0.24)) / n) * 6.283;
      const d = R * alea.entre(0.96, 1.18);
      const [p, q] = [Math.cos(t) * rx * d, Math.sin(t) * ry * d];
      return { x: p * Math.cos(b) - q * Math.sin(b), y: p * Math.sin(b) + q * Math.cos(b) };
    });
    const haut = coins.map((p) => {
      const e = alea.entre(0.32, 0.72);
      return { x: p.x * e, y: p.y * e };
    });
    return { x, y, coins, haut, pied: adoucir(coins), arete: alea.entier(0, n - 1), r: Math.min(rx, ry) * R, teinte: varier(base, alea, 0.07), g: graine + k * 5 };
  });
  // Mousse et herbe au pied, en petites touffes.
  const mousses: Feuillage[] = [];
  if (modele === 2) {
    for (const [i, b] of blocs.entries()) {
      const a0 = alea.entre(0, 6.283);
      const touffes = Array.from({ length: 13 }, () => {
        const a = a0 + alea.entre(-1.1, 1.1);
        const d = b.r * alea.entre(0.3, 0.98);
        return creerTouffe(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, b.r * alea.entre(0.16, 0.3), alea.suivant() * 0.4, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.05, alea.entre(1, 9999));
      });
      mousses.push({ graine: graine + i, rayon: R, dent: 0.05, fond: [], masses: [{ touffes }], branches: [], festons: [] });
    }
  }
  const teintesMousse = varierTeintes({ creux: '#3d5526', base: '#7d9a37', clair: '#c9d364' }, graine, 0.08);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        blocs.forEach((b, k) => {
          ctx.save();
          ctx.translate(b.x, b.y);
          ombreContact(ctx, b.pied, 0.14, 0.4);
          remplir(ctx, b.pied, assombrir(b.teinte, 0.25));
          ctx.save();
          tracer(ctx, b.pied);
          ctx.clip();
          const s = { x: L.x * b.r * 0.1, y: L.y * b.r * 0.1 };
          const haut = b.haut.map((p) => ({ x: p.x + s.x, y: p.y + s.y }));
          const n = haut.length;
          const pan = (poly: readonly Vec[], c: string): void => {
            tracer(ctx, poly);
            ctx.fillStyle = ctx.strokeStyle = c;
            ctx.lineWidth = 0.01;
            ctx.fill();
            ctx.stroke();
          };
          // Flancs : un pan par côté, clair ou sombre selon son orientation.
          for (let i = 0; i < n; i++) {
            const [p, q] = [b.coins[i]!, b.coins[(i + 1) % n]!];
            const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
            const lum = ((q.y - p.y) / l) * L.x - ((q.x - p.x) / l) * L.y + (hacher(i, b.g, 4) - 0.5) * 0.3;
            const d = 1.12; // déborde sous le contour adouci
            pan([{ x: p.x * d, y: p.y * d }, { x: q.x * d, y: q.y * d }, haut[(i + 1) % n]!, haut[i]!], lum > 0 ? eclaircir(b.teinte, 0.1 + lum * 0.3) : assombrir(b.teinte, 0.1 - lum * 0.42));
          }
          // Le dessus se casse en deux plats de part et d'autre d'une arête.
          const autre = (b.arete + Math.floor(n / 2)) % n;
          const cote = (de: number, a: number): Vec[] => Array.from({ length: ((a - de + n) % n) + 1 }, (_, i) => haut[(de + i) % n]!);
          const moities = [cote(b.arete, autre), cote(autre, b.arete)].map((m) => ({ m, k: m.reduce((t, p) => t + p.x * L.x + p.y * L.y, 0) / m.length })).sort((u, v) => u.k - v.k);
          pan(moities[0]!.m, eclaircir(b.teinte, 0.26));
          pan(moities[1]!.m, eclaircir(b.teinte, 0.52));
          voilePeint(ctx, b.pied, { graine: b.g, force: 0.34, taille: 0.7, sombre: assombrir(b.teinte, 0.5), clair: eclaircir(b.teinte, 0.6) });
          // Arêtes à l'encre, interrompues ; une seule fissure.
          ligneEncre(ctx, haut[b.arete]!, haut[autre]!, { ep: TRAIT.fin, graine: b.g, tremblement: 0.03, couleur: alpha(PALETTE.encreDouce, 0.8) });
          for (let i = 0; i < n; i++) {
            const h = hacher(i, b.g, 3);
            const [p, q, r] = [haut[i]!, b.coins[i]!, haut[(i + 1) % n]!];
            if (h > 0.4) ligneEncre(ctx, p, { x: p.x + (q.x - p.x) * h, y: p.y + (q.y - p.y) * h }, { ep: TRAIT.fin, graine: b.g + i, tremblement: 0.02, couleur: PALETTE.encreDouce });
            if (h < 0.75) ligneEncre(ctx, p, { x: p.x + (r.x - p.x) * (0.55 + h * 0.5), y: p.y + (r.y - p.y) * (0.55 + h * 0.5) }, { ep: TRAIT.detail * 1.2, graine: b.g + i + 9, tremblement: 0.02, couleur: PALETTE.encreDouce });
          }
          ctx.beginPath();
          for (let i = 0; i < 16 * (b.r / 0.5); i++) {
            const a = hacher(i, b.g, 5) * 6.283;
            const d = Math.sqrt(hacher(i, b.g, 6)) * b.r;
            const g = 0.008 + 0.012 * hacher(i, b.g, 7);
            ctx.moveTo(Math.cos(a) * d + g, Math.sin(a) * d);
            ctx.arc(Math.cos(a) * d, Math.sin(a) * d, g, 0, 7);
          }
          ctx.fillStyle = alpha(assombrir(b.teinte, 0.6), 0.45);
          ctx.fill();
          ctx.restore();
          contourEncre(ctx, b.pied, { ep: TRAIT.moyen * 1.2, graine: b.g });
          ctx.restore();
          const m = mousses[k];
          if (m) {
            ctx.save();
            ctx.beginPath();
            ajouter(ctx, b.pied.map((p) => ({ x: p.x * 1.04 + b.x, y: p.y * 1.04 + b.y })));
            ctx.clip();
            peindreFeuillage(ctx, env, m, teintesMousse, { ep: TRAIT.fin });
            ctx.restore();
          }
        });
      },
      dessinerOmbre(ctx, env) {
        for (const b of blocs) {
          // Le sommet est plus étroit que le pied : l'ombre s'amincit.
          const pied = b.pied.map((p) => ({ x: p.x + b.x, y: p.y + b.y }));
          const haut = b.haut.map((p) => ({ x: p.x + b.x, y: p.y + b.y }));
          const h = fiche.hauteur * Math.min(1, b.r / (R * 0.6));
          ombreVolume(ctx, pied, h * 0.45, env);
          ombreVolume(ctx, haut, h, env);
        }
      },
    },
  ];
};

