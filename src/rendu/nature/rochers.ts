import type { Climat } from '../../carte/contrat';
import { ROCHERS, type TypeRocher } from '../../donnees/nature';
import { creerAlea } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { contourDentele, ovale } from '../formes';
import { PALETTE, alpha, assombrir, melanger } from '../palette';
import { ombreContact } from '../volume';
import { type Plaque, galets, mousser, neigeDe, neiger, tacheDeSol, touffes } from './outils';
import { type DemandeRoche, type Roche, TEINTES_ROCHE, creerRoche, ombreRoche, peindreRoche } from './roche';

/** Rochers sauvages et affleurements, dessinés autour de (0, 0). */

/** Assemble des roches (peintes du fond vers l'avant), un sol facultatif et des brins à leur pied. */
export function amas(roches: readonly Roche[], o: { climat?: Climat; graine: number; cailloux?: readonly Plaque[]; herbes?: readonly Vec[]; teinte?: string; sol?: { forme: readonly Vec[]; couleur: string } }): ObjetScene {
  return {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      if (o.sol) tacheDeSol(ctx, o.sol.forme, o.sol.couleur, o.graine, 0.7, o.climat);
      if (o.cailloux) galets(ctx, o.cailloux, o.graine, o.teinte, o.climat);
      for (const r of roches) peindreRoche(ctx, env, r, o.climat);
      if (o.herbes && env.pxParM > 14) touffes(ctx, o.herbes, 0.17, o.graine, o.climat);
    },
    dessinerOmbre: (ctx, env) => roches.forEach((r) => ombreRoche(ctx, env, r)),
  };
}

/** Quelques touffes au pied d'un contour. */
function auPied(pied: readonly Vec[], nb: number, graine: number): Vec[] {
  const alea = creerAlea(graine + 0.13);
  const coeur = { x: pied.reduce((s, p) => s + p.x, 0) / pied.length, y: pied.reduce((s, p) => s + p.y, 0) / pied.length };
  return Array.from({ length: nb }, () => {
    const p = alea.choix(pied);
    const e = alea.entre(0.98, 1.08);
    return { x: coeur.x + (p.x - coeur.x) * e, y: coeur.y + (p.y - coeur.y) * e };
  });
}

/** La teinte que `dessinRocher` tire pour cette roche : ses petites pierres tombées sont de la même. */
export function teinteDeRocher(modele: number, graine: number): string {
  const alea = creerAlea(graine + modele * 71);
  alea.suivant(); // le rayon
  return alea.choix(TEINTES_ROCHE);
}

export function dessinRocher(type: TypeRocher, modele: number, graine: number, climat?: Climat): ObjetScene[] {
  const fiche = ROCHERS[type].modeles[modele]!;
  const alea = creerAlea(graine + modele * 71);
  const R = fiche.rayon * alea.entre(0.92, 1.05);
  const H = fiche.hauteur;
  const teinte = alea.choix(TEINTES_ROCHE);
  const tour = alea.entre(0, 6.283);
  const pose = (u: number, v: number): Vec => ({ x: (u * Math.cos(tour) - v * Math.sin(tour)) * R, y: (u * Math.sin(tour) + v * Math.cos(tour)) * R });
  const cote = alea.entre(0, 6.283);
  let k = 0;
  const bloc = (u: number, v: number, rx: number, ry: number, h: number, o: Partial<DemandeRoche> = {}): Roche =>
    creerRoche({ ...pose(u, v), rx: rx * R, ry: ry * R, angle: tour + alea.entre(-0.5, 0.5), hauteur: h * H, teinte, graine: graine + ++k * 13.7, coteMousse: cote, ...o });
  const poussiere = (nb: number, d0: number, d1: number, r: number): Plaque[] =>
    Array.from({ length: nb }, () => {
      const a = alea.entre(0, 6.283);
      const d = R * alea.entre(d0, d1);
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: r * alea.entre(0.5, 1.3) };
    });

  if (type === 'rocher_sauvage') {
    if (modele === 0) {
      const r = bloc(0, 0, 1.02, 0.8, 1, { mousse: 0.15 });
      return [amas([r], { climat, graine, teinte, cailloux: poussiere(3, 1.05, 1.35, 0.07), herbes: auPied(r.pied, 5, graine) })];
    }
    if (modele === 1) {
      const roches = [bloc(0.62, -0.34, 0.34, 0.26, 0.6), bloc(-0.66, 0.34, 0.36, 0.3, 0.6, { mousse: 0.3 }), bloc(-0.12, -0.2, 0.62, 0.48, 1.1, { mousse: 0.2 }), bloc(0.42, 0.42, 0.42, 0.32, 0.75, { mousse: 0.25 }), bloc(-0.2, 0.74, 0.18, 0.15, 0.35)];
      return [amas(roches, { climat, graine, teinte, cailloux: poussiere(9, 0.8, 1.15, 0.09), herbes: roches.flatMap((r, i) => auPied(r.pied, 3, graine + i)) })];
    }
    if (modele === 2) {
      const roches = [bloc(0.68, 0.36, 0.32, 0.27, 0.5, { mousse: 1 }), bloc(-0.08, -0.04, 0.88, 0.74, 1, { mousse: 1.5, lichen: 0.2 })];
      return [amas(roches, { climat, graine, teinte: melanger(teinte, PALETTE.mousse, 0.2), cailloux: poussiere(4, 0.95, 1.2, 0.08), herbes: roches.flatMap((r, i) => auPied(r.pied, 7, graine + i)) })];
    }
    // Gros rocher fendu : deux moitiés d'un même bloc, une faille noire entre elles.
    const n = 8;
    const faille = [-0.17, 0.06, -0.08, 0.12, 0].map((d, i) => ({ x: (i / 4 - 0.5) * 2.3, y: d }));
    const demi = (s: 1 | -1): Vec[] => {
      const arc = Array.from({ length: n }, (_, i) => {
        const a = (s > 0 ? 0 : Math.PI) + 0.12 + (i / (n - 1)) * (Math.PI - 0.24);
        const e = alea.entre(0.92, 1.1);
        return { x: Math.cos(a) * e * 1.02, y: Math.sin(a) * e * 0.84 + s * 0.05 };
      });
      const milieu = faille.slice(1, 4).map((p) => ({ x: p.x * 0.85, y: p.y + s * (0.075 + 0.02 * alea.suivant()) }));
      return [...arc, ...(s > 0 ? milieu : milieu.reverse())].map((p) => pose(p.x, p.y));
    };
    const roches = ([-1, 1] as const).map((s) => creerRoche({ contour: demi(s), rx: R * 0.95, ry: R * 0.45, hauteur: H * (s > 0 ? 0.85 : 1), teinte, graine: graine + 50 + s, plat: 0.8, mousse: 0.35, coteMousse: tour + Math.PI * (s > 0 ? 1 : 0) + 0.8 }));
    const fond = ovale(0, 0, R * 0.95, R * 0.75, graine, 0.03, tour);
    const petits = [bloc(0.95, 0.62, 0.2, 0.16, 0.3, { mousse: 0.4 }), bloc(-1, 0.5, 0.15, 0.12, 0.25)];
    const masse = amas([...roches, ...petits], { climat, graine, teinte, cailloux: poussiere(9, 1, 1.22, 0.09), herbes: [...roches, ...petits].flatMap((r, i) => auPied(r.pied, 6, graine + i)) });
    return [
      {
        ...masse,
        dessiner(ctx, env) {
          ombreContact(ctx, fond, 0.25, 0.35);
          remplir(ctx, fond, assombrir(teinte, 0.88));
          masse.dessiner(ctx, env);
          // Une fougère a pris racine dans la fente.
          touffes(ctx, [pose(0.3, 0.02), pose(-0.42, 0)], 0.2, graine + 3, climat, '#5b9a3a');
        },
      },
    ];
  }

  if (modele === 0) {
    // Dalle à fleur de terre : larges plaques fendues que l'herbe mange par les bords.
    const bord = contourDentele(ovale(0, 0, R, R * 0.68, graine, 0.16, tour), 0.09, graine, 0.22);
    const joints = Array.from({ length: 4 }, (_, i) => {
      const d = (i - 1.5) * 0.44 + alea.entre(-0.08, 0.08);
      return Array.from({ length: 7 }, (_, j) => pose(d + alea.entre(-0.06, 0.06) + (j / 6 - 0.5) * 0.35, (j / 6 - 0.5) * 1.6));
    });
    const travers = Array.from({ length: 5 }, () => {
      const [u, v] = [alea.entre(-0.75, 0.3), alea.entre(-0.45, 0.45)];
      return Array.from({ length: 4 }, (_, j) => pose(u + j * 0.13, v + alea.entre(-0.05, 0.05)));
    });
    const dalle = creerRoche({ contour: ovale(0, 0, R * 0.98, R * 0.66, graine, 0.16, tour, 15), rx: R, ry: R * 0.66, hauteur: H, teinte, graine: graine + 5, plat: 1, mousse: 0.6, lichen: 1.3, coteMousse: cote });
    const petits = [bloc(0.85, 0.45, 0.16, 0.12, 0.8), bloc(-0.9, -0.4, 0.13, 0.1, 0.7)];
    const herbes = auPied(bord, 30, graine);
    return [
      {
        couche: 'exterieurBas',
        dessiner(ctx, env) {
          tacheDeSol(ctx, ovale(0, 0, R * 1.12, R * 0.82, graine, 0.1, tour), '#7d7a4a', graine, 0.55, climat);
          peindreRoche(ctx, env, { ...dalle, mousse: [] }, undefined);
          ctx.save();
          tracer(ctx, dalle.pied);
          ctx.clip();
          for (const [i, j] of [...joints, ...travers].entries()) {
            polyligneEncre(ctx, j.map((p) => ({ x: p.x + 0.02, y: p.y + 0.025 })), { ep: 0.025, graine: graine + i, couleur: alpha(PALETTE.jour, 0.5), effile: true });
            polyligneEncre(ctx, j, { ep: 0.035, graine: graine + i, couleur: alpha(PALETTE.encre, 0.85), effile: true });
          }
          ctx.restore();
          peindreMousses(ctx, dalle, climat);
          ctx.save();
          tracer(ctx, dalle.pied);
          ctx.clip();
          neiger(ctx, dalle.pied, neigeDe(climat), graine, { retard: () => 1.05 });
          ctx.restore();
          contourEncre(ctx, dalle.pied, { ep: 0.04, graine });
          for (const r of petits) peindreRoche(ctx, env, r, climat);
          touffes(ctx, herbes, 0.18, graine, climat);
        },
        dessinerOmbre: (ctx, env) => [dalle, ...petits].forEach((r) => ombreRoche(ctx, env, r)),
      },
    ];
  }

  if (modele === 1) {
    // Crête : échine de blocs dressés, serrés le long d'une ligne brisée.
    const echine = [[-0.88, 0.1, 0.2, 0.16, 0.4], [-0.62, -0.04, 0.27, 0.24, 0.7], [-0.27, 0.07, 0.34, 0.29, 1.05], [0.12, -0.05, 0.36, 0.31, 1.2], [0.48, 0.05, 0.29, 0.25, 0.85], [0.8, -0.05, 0.22, 0.18, 0.5]] as const;
    const pentes = [[-0.42, 0.32, 0.2, 0.14, 0.35], [0.3, 0.31, 0.22, 0.15, 0.4], [-0.05, -0.36, 0.19, 0.13, 0.35], [0.62, -0.28, 0.14, 0.11, 0.25], [-0.75, -0.24, 0.12, 0.1, 0.25], [0.74, 0.27, 0.11, 0.09, 0.2]] as const;
    const roches = [...pentes, ...echine].map(([u, v, rx, ry, h]) => bloc(u, v, rx, ry, h, { mousse: 0.25, plat: 0.3, angle: tour + alea.entre(-0.4, 0.4) + 0.9 }));
    const cailloux = poussiere(16, 0.3, 1, 0.08).map((p, i) => ({ ...pose((i / 16 - 0.5) * 1.8, (i % 2 ? 1 : -1) * alea.entre(0.3, 0.5)), r: p.r }));
    return [amas(roches, { climat, graine, teinte, cailloux, herbes: roches.flatMap((r, i) => auPied(r.pied, 2, graine + i)), sol: { forme: ovale(0, 0, R * 1.05, R * 0.55, graine, 0.08, tour), couleur: '#857a52' } })];
  }

  // Éboulis : éventail de pierres, grosses en bas, menues en haut.
  const roches: Roche[] = [];
  const places: Plaque[] = [];
  for (let i = 0; i < 260 && places.length < 40; i++) {
    const t = alea.suivant();
    const u = -0.95 + 1.9 * t;
    const v = alea.entre(-1, 1) * (0.16 + 0.52 * t);
    const r = (0.05 + 0.15 * t * alea.entre(0.55, 1.2)) * (alea.chance(0.12) ? 1.35 : 1);
    if (places.some((p) => Math.hypot(p.x - u, p.y - v) < (p.r + r) * 0.86)) continue;
    places.push({ x: u, y: v, r });
  }
  places.sort((a, b) => a.r - b.r).forEach((p) => roches.push(bloc(p.x, p.y, p.r, p.r * 0.8, p.r * 3.4, { angle: alea.entre(0, 6.28), mousse: alea.chance(0.25) ? 0.4 : 0, lichen: 0.25 })));
  const cailloux = Array.from({ length: 44 }, () => {
    const t = alea.suivant();
    return { ...pose(-1 + 2 * t, alea.entre(-1, 1) * (0.2 + 0.52 * t)), r: alea.entre(0.03, 0.08) };
  });
  return [amas(roches, { climat, graine, teinte, cailloux, sol: { forme: ovale(0, 0, R * 1.08, R * 0.72, graine, 0.1, tour), couleur: '#8d8468' }, herbes: roches.filter((_, i) => i % 5 === 0).flatMap((r, i) => auPied(r.pied, 1, graine + i)) })];
}

function peindreMousses(ctx: CanvasRenderingContext2D, r: Roche, climat?: Climat): void {
  ctx.save();
  tracer(ctx, r.pied);
  ctx.clip();
  mousser(ctx, r.mousse, r.graine, climat);
  ctx.restore();
}
