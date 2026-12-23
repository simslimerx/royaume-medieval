import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre } from '../encre';
import { ovale } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { bomber, ombreContact, ombreVolume } from '../volume';
import { feuillesMortes } from './feuilles-mortes';
import { CADUC, type Cycle, type Dome, type TeintesFeuillage, creerFeuillage, ombreFeuillage, peindreFeuillage, teintesDeNuit, teintesDepuis, varierTeintes } from './feuillage';
import type { DemandePose, DessinPose } from './registre';
import { etatDe, fondre } from './saisons';

/** Silhouettes : dômes en fraction du rayon de la couronne. Tournées et déformées par la graine. */
type Silhouette = readonly (readonly [x: number, y: number, r: number, h: number])[];

export interface Espece {
  silhouettes: readonly Silhouette[];
  teintes: readonly TeintesFeuillage[];
  /** Branches visibles entre les masses, par modèle. */
  branches: readonly number[];
  /** Teinte vers laquelle le feuillage s'éteint la nuit, s'il est assez pâle pour y briller. */
  nuit?: string;
  /** Ce que les saisons font à son feuillage ; caduc et roux si rien n'est dit. */
  cycle?: Cycle;
  /** Couleur du tronc et des branches nues (bois brun si absente). */
  ecorce?: string;
  /** Finesse des feuilles, 1 = celles du chêne. */
  grain?: number;
}

/** Éteint un feuillage pâle à la tombée du jour. */
export function eteindre(t: TeintesFeuillage, vers: string, nuit: number): TeintesFeuillage {
  if (nuit <= 0.004) return t;
  const c = (x: string): string => melanger(x, vers, 0.5 * nuit);
  return { creux: c(t.creux), base: c(t.base), clair: c(t.clair) };
}

const CHENE: Espece = {
  silhouettes: [
    [[0, 0, 0.86, 0], [0.3, 0.34, 0.5, 0.35], [-0.2, -0.12, 0.56, 0.7]],
    [[0.46, 0.3, 0.5, 0], [-0.5, 0.26, 0.47, 0.1], [0.02, -0.5, 0.5, 0.2], [0.02, 0.6, 0.36, 0.05], [-0.1, 0.02, 0.4, 0.7]],
    [[-0.42, -0.3, 0.52, 0.3], [0.47, -0.22, 0.45, 0], [0.12, 0.5, 0.47, 0.12], [-0.56, 0.36, 0.3, 0]],
  ],
  teintes: [
    { creux: '#0f3a33', base: '#2c7a3a', clair: '#8fc24a' },
    { creux: '#0d353a', base: '#227048', clair: '#74b75a' },
    { creux: '#20422a', base: '#4d8430', clair: '#b9cf55' },
  ],
  branches: [0, 0, 5],
};

const ARBRE_BLEU: Espece = {
  silhouettes: [
    [[0.3, 0.24, 0.62, 0], [-0.44, 0.3, 0.46, 0.1], [0.24, -0.46, 0.45, 0.15], [-0.26, -0.24, 0.55, 0.6]],
    [[0, 0.02, 0.62, 0.4], [0.56, 0.1, 0.36, 0], [-0.54, 0.22, 0.37, 0.05], [0.1, 0.6, 0.35, 0], [-0.3, -0.52, 0.38, 0.1], [0.32, -0.48, 0.35, 0.02]],
  ],
  teintes: [
    { creux: '#1f2c57', base: '#4a69a6', clair: '#aabfe6' },
    { creux: '#322a5c', base: '#7269aa', clair: '#cbc0e6' },
  ],
  branches: [0, 0],
  // Arbre de conte : il vire au prune et au rose avant de tomber.
  cycle: {
    ...CADUC, printemps: { creux: '#3f5f8a', base: '#86aed0', clair: '#dcebf0' }, force: [0.4, 0, 0.9, 1],
    automne: [{ creux: '#4a2450', base: '#96528f', clair: '#e3a3b8' }, { creux: '#54263f', base: '#ab5278', clair: '#efb09a' }],
  },
};

export function arbre(d: DemandePose, espece: Espece): { objets: ObjetScene[]; teintes: TeintesFeuillage; rayon: number; domes: Dome[] } {
  const { fiche, graine, modele } = d;
  const alea = creerAlea(graine + modele * 101);
  const cycle = espece.cycle ?? CADUC;
  const rayon = fiche.rayon * alea.entre(0.93, 1.07);
  const tour = alea.entre(0, 6.283);
  const miroir = alea.chance(0.5) ? -1 : 1;
  const domes: Dome[] = espece.silhouettes[modele]!.map(([x, y, r, h]) => {
    const u = (x + alea.entre(-0.07, 0.07)) * miroir * rayon;
    const v = (y + alea.entre(-0.07, 0.07)) * rayon;
    return { x: u * Math.cos(tour) - v * Math.sin(tour), y: u * Math.sin(tour) + v * Math.cos(tour), r: r * alea.entre(0.92, 1.08) * rayon, h };
  });
  const teintes = varierTeintes(d.teinte ? teintesDepuis(d.teinte) : espece.teintes[modele]!, graine);
  const f = creerFeuillage(domes, graine, { dent: rayon * 0.054 * (espece.grain ?? 1), branches: espece.branches[modele], cycle });
  if (espece.ecorce) f.ecorce = espece.ecorce;
  const tapis = feuillesMortes(rayon, graine, cycle, teintes);
  const pied = fiche.rayonPied ?? rayon * 0.15;
  const tronc = piedDeTronc(pied, graine);
  return {
    teintes,
    rayon,
    domes,
    objets: [
      {
        couche: 'exterieurBas',
        dessiner(ctx, env) {
          tapis(ctx, env);
          // L'herbe s'assombrit sous la couronne ; racines et tronc apparaissent si elle s'efface.
          ombreContact(ctx, tronc, pied * 1.6, 0.5);
          ctx.fillStyle = espece.ecorce ?? PALETTE.bois;
          contourEncre(ctx, tronc, { ep: TRAIT.moyen, graine });
          ctx.beginPath();
          tronc.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.fill();
          bomber(ctx, tronc, 0.6);
          const coeur = ovale(0, 0, pied * 0.6, pied * 0.6, graine, 0.1);
          contourEncre(ctx, coeur, { ep: TRAIT.fin, graine, couleur: PALETTE.encreDouce });
        },
        dessinerOmbre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, pied * 0.7, pied * 0.7, graine), fiche.hauteur * 0.6, env),
      },
      {
        couche: 'exterieurHaut',
        dessiner: (ctx, env) => peindreFeuillage(ctx, env, f, espece.nuit ? eteindre(teintes, espece.nuit, env.nuit) : teintes),
        dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, fiche.hauteur * 0.25, fiche.hauteur * 0.72, env),
      },
    ],
  };
}

/** Base du tronc avec ses racines en étoile. */
export function piedDeTronc(r: number, graine: number): Vec[] {
  const nb = 5 + Math.floor(hacher(graine, 61) * 3);
  return Array.from({ length: nb * 6 }, (_, i) => {
    const u = (i % 6) / 6;
    const a = (i / (nb * 6)) * 6.283 + graine;
    const racine = hacher(Math.floor(i / 6), graine, 62);
    const d = r * (0.72 + Math.max(0, Math.cos(u * 6.283)) ** 3 * (0.5 + racine * 0.8));
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
}

/** Hêtre : couronne ample et serrée, petites feuilles tendres, écorce grise et lisse ; l'hiver, quelques feuilles cuivrées tiennent. */
const HETRE: Espece = {
  silhouettes: [
    [[0, 0, 0.8, 0], [0.42, 0.3, 0.52, 0.2], [-0.46, 0.28, 0.5, 0.15], [0.3, -0.46, 0.5, 0.25], [-0.34, -0.38, 0.54, 0.4], [0, -0.02, 0.5, 0.75]],
    [[0.5, 0.12, 0.5, 0], [-0.52, -0.06, 0.48, 0.05], [0.12, -0.54, 0.46, 0.12], [-0.12, 0.54, 0.46, 0.1], [0.42, 0.52, 0.32, 0.02], [-0.46, -0.52, 0.32, 0.03], [0, 0, 0.52, 0.6]],
    [[-0.4, 0.02, 0.6, 0.1], [0.46, -0.1, 0.54, 0.3], [0.06, 0.48, 0.46, 0], [0.04, -0.5, 0.42, 0.05]],
  ],
  teintes: [
    { creux: '#2d6636', base: '#6fae45', clair: '#cfe67c' },
    { creux: '#2a6240', base: '#62a552', clair: '#bfe08a' },
    { creux: '#3a6c2e', base: '#80b53f', clair: '#dcea82' },
  ],
  branches: [0, 0, 0],
  cycle: {
    ...CADUC, densite: [0.95, 1, 0.82, 0.07],
    automne: [{ creux: '#58280f', base: '#b9652c', clair: '#f0ab5c' }, { creux: '#5e2a18', base: '#a9532a', clair: '#e2924e' }],
    hiver: { creux: '#4c2a1a', base: '#9a6238', clair: '#d49c66' },
  },
  ecorce: '#8f8a80',
  grain: 0.74,
};

export const chene: DessinPose = (d) => arbre(d, CHENE).objets;
export const hetre: DessinPose = (d) => arbre(d, HETRE).objets;

export const arbreBleu: DessinPose = (d) => {
  const { objets, teintes, rayon } = arbre(d, ARBRE_BLEU);
  // Feuilles bleues tombées dans l'herbe, tout autour.
  const alea = creerAlea(d.graine + 7);
  const feuilles = Array.from({ length: 46 }, () => ({
    a: alea.entre(0, 6.283),
    d: rayon * (0.85 + 0.65 * alea.suivant() ** 1.6),
    tour: alea.entre(0, 6.283),
    r: rayon * alea.entre(0.02, 0.036),
    k: alea.suivant(),
  }));
  objets.unshift({
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      const etat = etatDe(env);
      // Ces feuilles d'ornement laissent la place aux vraies feuilles mortes, puis à la neige.
      const garde = etat ? fondre(etat, [0.6, 1, 0.4, 0]) * (1 - etat.neige) : 1;
      if (garde <= 0.004) return;
      const t = teintesDeNuit(teintes, env.nuit);
      ctx.save();
      if (etat) ctx.globalAlpha *= garde;
      ctx.strokeStyle = alpha(assombrir(teintes.creux, 0.4), 0.7);
      ctx.lineWidth = TRAIT.detail;
      for (const f of feuilles) {
        const x = Math.cos(f.a) * f.d;
        const y = Math.sin(f.a) * f.d;
        ctx.beginPath();
        ctx.ellipse(x, y, f.r * 1.5, f.r * 0.8, f.tour, 0, 7);
        ctx.fillStyle = melanger(t.base, eclaircir(t.clair, 0.2), f.k);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    },
  });
  return objets;
};
