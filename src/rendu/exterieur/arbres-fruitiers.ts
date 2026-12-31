import { type Alea, creerAlea, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { TRAIT } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varier } from '../palette';
import { fleurette } from '../textures';
import { versLumiere } from '../volume';
import { type Espece, arbre, eteindre } from './arbres';
import { CADUC_ROUGE, PERSISTANT, type Dome, type TeintesFeuillage, ombreFeuillage, peindreFeuillage, teintesDepuis, varierTeintes } from './feuillage';
import { type Lame, PROFIL_TIGE, axeCourbe, cernerLames, coeurSombre, feuillageAjoure, grappe, jonchee, lame, peindreLame, teintesDuMoment, tronc } from './pinceaux';
import type { DemandePose, DessinPose } from './registre';
import { partDeFruits } from './jeunes';
import { type Quatre, etatDe, etatPropre, fondre, pousse } from './saisons';
import { semer } from './vegetation';

/** Arbres du verger : pommier, cerisier, olivier. */

type Ctx = CanvasRenderingContext2D;

/** Ajoute un dessin par-dessus la couronne, dans le même objet : les fruits s'effacent avec elle. */
function garnir(objets: ObjetScene[], dessus: ObjetScene['dessiner']): ObjetScene[] {
  return objets.map((o) => (o.couche === 'exterieurHaut' ? { ...o, dessiner: (ctx, env) => { o.dessiner(ctx, env); dessus(ctx, env); } } : o));
}

/**
 * Ce qu'une chose portée par la couronne (fleur, fruit) devient au fil de l'année. L'été, `s` vaut 1 pour toutes.
 * `presence` : part visible à chaque saison ; `u` : rang de la chose, pour qu'elles ne paraissent pas ensemble.
 */
function portees<T extends { x: number; y: number; r: number; c: string }>(env: Env, graine: number, presence: Quatre, liste: readonly T[]): readonly T[] {
  const general = etatDe(env);
  if (!general) return liste;
  const t = etatPropre(general, graine);
  const part = fondre(t, presence) * (1 - t.neige);
  return liste.flatMap((q, i) => {
    const s = pousse(part, hacher(i, graine, 825));
    return s < 0.08 ? [] : [{ ...q, r: q.r * s }];
  });
}

/** Floraison du printemps sur un arbre qui n'en porte pas l'été : tirée à la première demande. */
function floraison(graine: number, domes: readonly Dome[], rayon: number, couleurs: readonly [string, string]): ObjetScene['dessiner'] {
  let fleurs: { x: number; y: number; r: number; c: string }[] | null = null;
  return (ctx, env) => {
    if (!etatDe(env)?.p) return;
    if (!fleurs) {
      const alea = creerAlea(graine + 826);
      fleurs = dansCouronne(alea, domes, 58, rayon * 0.14).flatMap((p) =>
        Array.from({ length: alea.entier(2, 3) }, () => ({ x: p.x + alea.entre(-1, 1) * rayon * 0.07, y: p.y + alea.entre(-1, 1) * rayon * 0.07, r: rayon * alea.entre(0.028, 0.042), c: melanger(couleurs[0], couleurs[1], alea.suivant() ** 1.6) })),
      );
    }
    for (const f of portees(env, graine, [1, 0, 0, 0], fleurs)) fleurette(ctx, f.x, f.y, f.r, f.c);
  };
}

/** Points sur les masses de la couronne, un peu en retrait du bord. */
const dansCouronne = (alea: Alea, domes: readonly Dome[], nb: number, ecart: number): Vec[] => {
  const total = domes.reduce((t, d) => t + d.r ** 2, 0);
  return semer(alea, nb, ecart, () => {
    let tirage = alea.suivant() * total;
    const dome = domes.find((d) => (tirage -= d.r ** 2) <= 0) ?? domes[0]!;
    const a = alea.entre(0, 6.283);
    const q = Math.sqrt(alea.suivant()) * dome.r * 0.86;
    return { x: dome.x + Math.cos(a) * q, y: dome.y + Math.sin(a) * q };
  });
};

/** Fruit rond : cerne, chair, flanc à l'ombre, reflet. */
export function fruit(ctx: Ctx, x: number, y: number, r: number, couleur: string, L: Vec): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.strokeStyle = assombrir(couleur, 0.78);
  ctx.lineWidth = TRAIT.fin * 1.7;
  ctx.stroke();
  ctx.fillStyle = assombrir(couleur, 0.3);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + L.x * r * 0.2, y + L.y * r * 0.2, r * 0.76, 0, 7);
  ctx.fillStyle = couleur;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + L.x * r * 0.42, y + L.y * r * 0.42, r * 0.27, 0, 7);
  ctx.fillStyle = eclaircir(couleur, 0.7);
  ctx.fill();
}

// ---------------------------------------------------------------- Pommier

const POMMIER: Espece = {
  silhouettes: [
    [[0, 0, 0.88, 0], [-0.16, -0.18, 0.55, 0.6]],
    [[0.26, 0.2, 0.66, 0], [-0.32, 0.2, 0.6, 0.1], [0, -0.3, 0.64, 0.4]],
    [[0.44, -0.1, 0.52, 0], [-0.4, -0.3, 0.52, 0.15], [-0.08, 0.44, 0.54, 0.3]],
  ],
  teintes: [
    { creux: '#24481f', base: '#5c9434', clair: '#c3da5c' },
    { creux: '#2c5030', base: '#6c9f4c', clair: '#cfe08c' },
    { creux: '#2f4a1e', base: '#748f33', clair: '#d3d25c' },
  ],
  branches: [0, 0, 4],
};

export const pommier: DessinPose = (d) => {
  const { objets, rayon, domes } = arbre(d, POMMIER);
  const part = partDeFruits(d.jeune);
  if (!part) return objets;
  const alea = creerAlea(d.graine + 311);
  if (d.modele === 1) {
    // En fleurs : bouquets de corolles blanches à peine rosées.
    const fleurs = dansCouronne(alea, domes, Math.round(34 * part), rayon * 0.2).flatMap((p) =>
      Array.from({ length: alea.entier(2, 3) }, () => ({ x: p.x + alea.entre(-1, 1) * rayon * 0.085, y: p.y + alea.entre(-1, 1) * rayon * 0.085, r: rayon * alea.entre(0.028, 0.038), c: melanger('#fffaf0', '#f7c9d3', alea.suivant() ** 2) })),
    );
    return [jonchee(d.graine, rayon, 42, 0.05, ['#fff6ea', '#f8d8dc'], 0.55, [1, 1, 0, 0]), ...garnir(objets, (ctx, env) => portees(env, d.graine, [1, 1, 0, 0], fleurs).forEach((f) => fleurette(ctx, f.x, f.y, f.r, f.c)))];
  }
  const base = d.modele === 0 ? '#d23324' : '#efbd3a';
  const pommes = dansCouronne(alea, domes, Math.round(24 * part), rayon * 0.24).map((p) => ({ ...p, r: rayon * alea.entre(0.058, 0.074), c: varier(base, alea, 0.12) }));
  const tombees = Array.from({ length: 5 }, () => {
    const a = alea.entre(0, 6.283);
    const l = rayon * alea.entre(1.02, 1.22);
    return { x: Math.cos(a) * l, y: Math.sin(a) * l, r: rayon * 0.052, c: varier(base, alea, 0.12) };
  });
  const peindre = (liste: typeof pommes, presence: Quatre) => (ctx: Ctx, env: Env): void => {
    const L = versLumiere(ctx);
    for (const p of portees(env, d.graine, presence, liste)) fruit(ctx, p.x, p.y, p.r, p.c, L);
  };
  const surArbre = peindre(pommes, [0, 1, 0.55, 0]);
  const fleurs = floraison(d.graine, domes, rayon, ['#fffaf0', '#f7c9d3']);
  return [
    { couche: 'exterieurBas', dessiner: peindre(tombees, [0, 1, 1, 0]) },
    ...garnir(objets, (ctx, env) => {
      fleurs(ctx, env);
      surArbre(ctx, env);
    }),
  ];
};

// ---------------------------------------------------------------- Cerisier

const CERISIER: Espece = {
  silhouettes: [
    [[0.36, 0.26, 0.56, 0], [-0.42, 0.3, 0.5, 0.08], [0.24, -0.46, 0.48, 0.12], [-0.3, -0.3, 0.52, 0.5]],
    [[0.32, 0.26, 0.6, 0], [-0.4, 0.14, 0.54, 0.12], [0.08, -0.4, 0.56, 0.36]],
    [[0.5, 0.02, 0.44, 0.1], [0.06, 0.54, 0.43, 0], [-0.5, 0.18, 0.44, 0.15], [-0.14, -0.5, 0.48, 0.3]],
  ],
  teintes: [
    { creux: '#8a3c66', base: '#e795b2', clair: '#ffe6e6' },
    { creux: '#173f2c', base: '#377a3c', clair: '#93c455' },
    { creux: '#7a2450', base: '#d5638f', clair: '#fbbfcb' },
  ],
  branches: [0, 0, 5],
  nuit: '#3f2d3c',
  cycle: { ...CADUC_ROUGE, printemps: { creux: '#8a4a68', base: '#f0b3c6', clair: '#fff0ee' }, force: [0.7, 0, 1, 1] },
};

export const cerisier: DessinPose = (d) => {
  const { objets, teintes, rayon, domes } = arbre(d, d.modele === 1 ? { ...CERISIER, nuit: undefined, cycle: CADUC_ROUGE } : CERISIER);
  const part = partDeFruits(d.jeune);
  if (!part) return objets;
  const alea = creerAlea(d.graine + 313);
  if (d.modele !== 1) {
    const fleurs = dansCouronne(alea, domes, Math.round(46 * part), rayon * 0.15).map((p) => ({ ...p, r: rayon * alea.entre(0.024, 0.036), c: melanger('#fff4ee', eclaircir(teintes.base, 0.35), alea.suivant()) }));
    return [jonchee(d.graine, rayon, 90, 0.055, [eclaircir(teintes.base, 0.5), teintes.base, '#ffe9e6'], 0.55, [1, 1, 0, 0]), ...garnir(objets, (ctx, env) => portees(env, d.graine, [1, 1, 0, 0], fleurs).forEach((f) => fleurette(ctx, f.x, f.y, f.r, f.c)))];
  }
  // Cerises par deux, au bout de queues en fourche.
  const toutes = dansCouronne(alea, domes, Math.round(26 * part), rayon * 0.23).map((p) => ({ ...p, a: alea.entre(0.7, 2.4), r: rayon * alea.entre(0.036, 0.044), c: varier('#c71f33', alea, 0.12) }));
  const bouquets = floraison(d.graine, domes, rayon, ['#fff6f2', '#f4b9ca']);
  return garnir(objets, (ctx, env) => {
    const L = versLumiere(ctx);
    bouquets(ctx, env);
    const paires = portees(env, d.graine, [0, 1, 0, 0], toutes);
    ctx.beginPath();
    for (const p of paires) {
      for (const s of [-0.45, 0.45]) {
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(p.a + s) * p.r * 2.7, p.y + Math.sin(p.a + s) * p.r * 2.7);
      }
    }
    ctx.strokeStyle = '#d6dc86';
    ctx.lineWidth = TRAIT.fin;
    ctx.stroke();
    for (const p of paires) for (const s of [-0.45, 0.45]) fruit(ctx, p.x + Math.cos(p.a + s) * p.r * 2.7, p.y + Math.sin(p.a + s) * p.r * 2.7, p.r, p.c, L);
  });
};

// ---------------------------------------------------------------- Olivier

const OLIVIERS: readonly TeintesFeuillage[] = [
  { creux: '#35473f', base: '#7f957a', clair: '#d3dcc0' },
  { creux: '#3d4a3a', base: '#8b9a72', clair: '#dcdfba' },
];
const TETES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0.5, 0.18, 0.44], [-0.3, 0.52, 0.4], [-0.5, -0.24, 0.42], [0.18, -0.54, 0.42]],
  [[0.54, -0.28, 0.4], [0.32, 0.5, 0.42], [-0.36, 0.44, 0.36], [-0.56, -0.12, 0.38], [-0.1, -0.6, 0.36]],
];

export const olivier: DessinPose = ({ fiche, graine, modele, teinte, jeune }: DemandePose) => {
  const alea = creerAlea(graine + modele * 47);
  const R = fiche.rayon * alea.entre(0.95, 1.05);
  const pied = fiche.rayonPied ?? R * 0.16;
  const tour = alea.entre(0, 6.283);
  const dent = R * 0.042;
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : OLIVIERS[modele]!, graine, 0.05);
  const ecorce = varier('#94836d', alea, 0.08);
  const bras: Lame[] = [];
  const touffes = TETES[modele]!.flatMap(([u, v, r], i) => {
    const a = Math.atan2(v, u) + tour + alea.entre(-0.1, 0.1);
    const d = Math.hypot(u, v) * R;
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
    const s = alea.chance(0.5) ? 1 : -1;
    // Bras noueux : il part de travers puis se redresse.
    bras.push(lame(axeCourbe(Math.cos(a + s) * pied * 0.35, Math.sin(a + s) * pied * 0.35, a - s * 0.6, d * 1.12, s * 1.2, 8), pied * alea.entre(1.15, 1.5), (t) => PROFIL_TIGE(t) * (1 + 0.22 * Math.sin(t * 17 + i * 2))));
    return grappe(alea, x, y, r * R, { nb: 15, taille: R * 0.13, dent, h: i * 0.06, rayonArbre: R, ecart: 0.95 });
  });
  const f = feuillageAjoure([...coeurSombre(graine + modele, R, dent), ...touffes], alea, graine, R, dent, { cycle: PERSISTANT });
  // Feuilles étroites, argentées dessus : le grain fin qui distingue l'olivier.
  const feuilles = [0, 1, 2].map((k) => touffes.flatMap((t) => Array.from({ length: k === 1 ? 2 : 3 }, () => ({ x: t.x + alea.entre(-0.75, 0.75) * t.r, y: t.y + alea.entre(-0.75, 0.75) * t.r, a: alea.entre(0, 6.283), l: R * alea.entre(0.035, 0.055) }))));
  const olives = modele === 1 && partDeFruits(jeune) ? touffes.filter((_, i) => i % 3 === 0).map((t) => ({ x: t.x + t.r * 0.3, y: t.y - t.r * 0.2 })) : [];
  return [
    tronc(pied, graine, fiche.hauteur * 0.5, ecorce),
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        const nocturnes = eteindre(teintes, '#5a6238', env.nuit);
        cernerLames(ctx, bras, PALETTE.encre, TRAIT.moyen * 0.8);
        for (const b of bras) peindreLame(ctx, b, assombrir(ecorce, 0.22), assombrir(ecorce, 0.45), '', 0, L);
        // Fibres torses du bois.
        ctx.beginPath();
        for (const b of bras) {
          for (const k of [0.3, 0.68]) b.gauche.forEach((p, i) => {
            const q = b.droite[i]!;
            const [x, y] = [p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k];
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          });
        }
        ctx.strokeStyle = alpha(PALETTE.encre, 0.55);
        ctx.lineWidth = TRAIT.detail;
        ctx.stroke();
        peindreFeuillage(ctx, env, f, nocturnes, { ep: TRAIT.fort * 0.75 });
        const t = teintesDuMoment(nocturnes, env, graine, PERSISTANT);
        const etat = etatDe(env);
        // Le grain argenté se perd sous la neige.
        if (etat) ctx.globalAlpha *= 1 - 0.85 * etat.neige;
        if (env.pxParM > 25) {
          const tons = [assombrir(t.creux, 0.1), t.clair, eclaircir(t.clair, 0.45)];
          feuilles.forEach((lot, k) => {
            ctx.beginPath();
            for (const q of lot) {
              ctx.moveTo(q.x, q.y);
              ctx.lineTo(q.x + Math.cos(q.a) * q.l, q.y + Math.sin(q.a) * q.l);
            }
            ctx.strokeStyle = alpha(tons[k]!, k ? 0.6 : 0.45);
            ctx.lineWidth = TRAIT.fin * 1.2;
            ctx.stroke();
          });
        }
        for (const o of olives) if (!etat || etat.neige < 1) fruit(ctx, o.x, o.y, R * 0.028, '#4b3f55', L);
        ctx.restore();
      },
      dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, fiche.hauteur * 0.3, fiche.hauteur * 0.7, env),
    },
  ];
};
