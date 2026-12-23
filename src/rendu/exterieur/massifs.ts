import { type Alea, creerAlea } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT } from '../encre';
import { contourDentele, ovale, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varier } from '../palette';
import { terreBattue } from '../textures';
import { ombreContact, ombreInterne, ombreVolume, versLumiere } from '../volume';
import { gerbeLavande, paquerette, tournesol, tulipe } from './corolles';
import { type TeintesFeuillage, ton } from './feuillage';
import { peindreFleur } from './fleurs';
import { PROFIL_FEUILLE, axeCourbe, face, lame, peindreLame, reduireLame, teintesDuMoment } from './pinceaux';
import { type PortSec, cernerPlanche, planterSec } from './plantes-seches';
import type { DessinPose, ObjetDehors } from './registre';
import { FEUILLES, FLORAISON, type Quatre, auMoment, etatDe, etatPropre, faner, fondre, hauteurPlantee, verdure } from './saisons';
import { rosette, semer } from './vegetation';

/** Massifs d'une seule espèce. Chaque espèce a son port : rangs, coussin ou semis naturel dans l'herbe. */

type Ctx = CanvasRenderingContext2D;

interface Pied extends Vec {
  /** Taille de la fleur, m. */
  r: number;
  a: number;
  couleur: string;
  /** Couleur du feuillage au pied. */
  feuille: string;
  g: number;
}

type Port = 'rangs' | 'rond' | 'semis';

interface Massif {
  port: Port;
  couleurs: readonly string[];
  /** Taille d'une fleur et écart entre deux pieds, en fraction du rayon du massif. */
  fleur: number;
  ecart: number;
  /** Nombre de pieds visé (inutile pour des rangs, que l'écart remplit). */
  nb?: number;
  /** Fleurs ouvertes à chaque saison, si l'espèce a la sienne. */
  floraison?: Quatre;
  feuilles: readonly string[];
  /** Ce qui en reste debout l'hiver. */
  sec: PortSec;
  /** Feuillage de tous les pieds d'abord, puis les fleurs par-dessus. */
  feuillage(ctx: Ctx, p: Pied, L: Vec): void;
  corolle(ctx: Ctx, p: Pied, L: Vec): void;
}

const VERTS = ['#3f7f34', '#2f6f42', '#5d9438'] as const;

/** Quelques feuilles longues en étoile autour du pied. */
function feuillesLongues(ctx: Ctx, p: Pied, L: Vec, n: number, l: number, large: number, dents = 0): void {
  for (let i = 0; i < n; i++) {
    const a = p.a + (i / n) * 6.283 + Math.sin(p.g + i) * 0.35;
    const f = lame(axeCourbe(p.x, p.y, a, l * (0.85 + 0.25 * Math.sin(p.g * 3 + i * 2) ** 2), 0.5 * Math.sin(p.g + i * 3), 5), large, PROFIL_FEUILLE, dents);
    const k = face(a, L);
    peindreLame(ctx, f, eclaircir(p.feuille, 0.16 + 0.14 * k), assombrir(p.feuille, 0.2 - 0.12 * k), assombrir(p.feuille, 0.72), TRAIT.detail, L);
  }
}

function positions(alea: Alea, port: Port, R: number, nb: number, ecart: number): Vec[] {
  if (port === 'rangs') {
    const rangs = Math.max(2, Math.round((R * 1.3) / ecart));
    const n = Math.max(2, Math.round((R * 1.62) / (ecart * 0.86)));
    return Array.from({ length: rangs * n }, (_, k) => {
      const i = k % n;
      const j = Math.floor(k / n);
      return { x: ((i + 0.5) / n - 0.5) * R * 1.62 + alea.entre(-0.1, 0.1) * ecart, y: ((j + 0.5) / rangs - 0.5) * R * 1.3 + alea.entre(-0.08, 0.08) * ecart };
    });
  }
  // Semis : plus serré au milieu, quelques pieds échappés au bord.
  const semis = port === 'semis';
  return semer(alea, nb, ecart, () => {
    const a = alea.entre(0, 6.283);
    const d = alea.suivant() ** (semis ? 0.72 : 0.5) * R * (semis ? 0.9 : 0.8);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * (semis ? 0.86 : 1) };
  });
}

/** Tapis d'herbes au pied des fleurs sauvages. */
function gazon(alea: Alea, R: number): { f: ReturnType<typeof lame>; v: number }[] {
  return Array.from({ length: 54 }, () => {
    const a = alea.entre(0, 6.283);
    const d = Math.sqrt(alea.suivant()) * R * 0.76;
    return { f: lame(axeCourbe(Math.cos(a) * d, Math.sin(a) * d * 0.86, a + alea.entre(-0.9, 0.9), R * alea.entre(0.2, 0.34), alea.entre(-0.8, 0.8), 4), R * 0.06, (t) => 1 - t ** 2), v: alea.suivant() };
  });
}
const HERBE_SAUVAGE: TeintesFeuillage = { creux: '#24521f', base: '#4f9130', clair: '#a9d458' };

const massif = (modeles: readonly Massif[]): DessinPose => ({ fiche, graine, modele, teinte }): ObjetDehors[] => {
  const def = modeles[modele]!;
  const alea = creerAlea(graine + modele * 73);
  const R = fiche.rayon;
  const sauvage = def.port === 'semis';
  const sol = def.port === 'rangs' ? rectangleArrondi(0, 0, R * 1.86, R * 1.56, R * 0.2) : ovale(0, 0, R * 0.96, R * (sauvage ? 0.8 : 0.93), graine, 0.07);
  const terre = contourDentele(sol, 0.05, graine, 0.1);
  const pieds = positions(alea, def.port, R, def.nb ?? 0, def.ecart * R).map((p): Pied => ({
    ...p,
    r: def.fleur * R * alea.entre(0.86, 1.12),
    a: alea.entre(0, 6.283),
    couleur: varier(teinte && alea.chance(0.75) ? teinte : alea.choix(def.couleurs), alea, 0.07),
    feuille: varier(alea.choix(def.feuilles), alea, 0.08),
    g: alea.entre(1, 999),
  }));
  const brins = sauvage ? gazon(alea, R) : [];
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx: Ctx, env: Env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        if (sauvage) {
          ombreContact(ctx, ovale(0, 0, R * 0.5, R * 0.42, graine), R * 0.34, 0.4 * (etat ? 1 - 0.85 * etat.h : 1));
          const t = teintesDuMoment(HERBE_SAUVAGE, env, graine);
          for (const b of brins) peindreLame(ctx, etat ? reduireLame(b.f, 0.55 + 0.45 * fondre(etat, FEUILLES)) : b.f, ton(t, 0.3 + b.v * 0.5), ton(t, 0.1 + b.v * 0.4), alpha(assombrir(t.creux, 0.5), 0.8), TRAIT.detail * 0.8, L);
        } else {
          ombreContact(ctx, terre, 0.12, 0.35);
          terreBattue(ctx, terre, { graine, teinte: assombrir(PALETTE.terre, 0.3) });
          ombreInterne(ctx, terre, 0.12, 0.45);
        }
        for (const p of pieds) {
          const q = auMoment(p, etat, FEUILLES, (p.g * 3) % 1, (u, t) => ({ feuille: verdure(u.feuille, t) }));
          if (q) def.feuillage(ctx, q, L);
        }
        for (const p of pieds) {
          const q = auMoment(p, etat, def.floraison ?? FLORAISON, (p.g * 7) % 1, (u, t) => ({ couleur: faner(u.couleur, t) }));
          if (q) def.corolle(ctx, q, L);
        }
        ctx.restore();
      },
      surNeige(ctx, env) {
        if (!sauvage) cernerPlanche(ctx, env, terre, graine);
        planterSec(ctx, env, pieds, def.sec, graine);
      },
      dessinerOmbre(ctx, env) {
        // Des fleurs sauvages fanées ne laissent rien au sol ; une planche garde sa butte de terre.
        const k = hauteurPlantee(env, sauvage ? 0.05 : 0.2);
        ombreVolume(ctx, sauvage ? ovale(0, 0, R * 0.66 * k, R * 0.54 * k, graine) : sol, fiche.hauteur * (sauvage ? 0.75 : 0.6) * k, env);
      },
    },
  ];
};

// ---------------------------------------------------------------- Espèces

const rosier = (port: Port, couleurs: readonly string[], fleur: number): Massif => ({
  port, couleurs, fleur, ecart: 0.31, nb: 24, sec: 'epines', feuilles: ['#2f6238', '#3b7236', '#4a6a34'],
  feuillage: (ctx, p) => rosette(ctx, p.x, p.y, p.r * 1.75, p.feuille, p.g),
  corolle: (ctx, p) => peindreFleur(ctx, 'rose', p.x, p.y, p.r, p.couleur, p.g),
});
export const roses = massif([rosier('rond', ['#c72b3f', '#d8405a', '#b32338'], 0.2), rosier('rangs', ['#f7ead2', '#f2b7bd', '#eda08e'], 0.19)]);

const lavandier = (port: Port, couleurs: readonly string[], ecart: number, fleur: number, nb?: number): Massif => ({
  port, couleurs, ecart, fleur, nb, sec: 'coussins', feuilles: ['#7f9a78', '#6d8f6b'],
  feuillage: (ctx, p, L) => feuillesLongues(ctx, p, L, 9, p.r * 1.45, p.r * 0.17),
  corolle: (ctx, p, L) => gerbeLavande(ctx, p.x, p.y, p.r, p.couleur, p.a, L),
});
export const lavande = massif([lavandier('rangs', ['#7b62c4', '#8a70d0', '#6d5ab8'], 0.4, 0.25), lavandier('rond', ['#6f74cc', '#8c84dc', '#a58fdf'], 0.4, 0.27, 14)]);

const tulipier = (port: Port, couleurs: readonly string[], ecart: number): Massif => ({
  port, couleurs, ecart, fleur: 0.165, nb: 24, sec: 'herbes', floraison: [1, 1, 0.1, 0], feuilles: ['#5b9a6e', '#4a8a5c', '#6fa870'],
  feuillage: (ctx, p, L) => feuillesLongues(ctx, p, L, 3, p.r * 1.8, p.r * 0.6),
  corolle: (ctx, p, L) => tulipe(ctx, p.x, p.y, p.r, p.couleur, p.a, L),
});
export const tulipes = massif([tulipier('rangs', ['#d6322f', '#e2543a'], 0.37), tulipier('rond', ['#f0c23c', '#e87aa0', '#8d4fa6', '#f4e6d2'], 0.29)]);

export const marguerites = massif([
  {
    port: 'semis', couleurs: ['#fffaec', '#fbf3e2'], fleur: 0.135, ecart: 0.215, nb: 30, sec: 'herbes', feuilles: VERTS,
    feuillage: (ctx, p, L) => feuillesLongues(ctx, p, L, 3, p.r * 1.5, p.r * 0.4),
    corolle: (ctx, p, L) => paquerette(ctx, p.x, p.y, p.r, p.couleur, p.a, L),
  },
  {
    // Coussin rond et serré, cœurs plus larges.
    port: 'rond', couleurs: ['#fffaec', '#fdf0e6', '#f9dfe6'], fleur: 0.175, ecart: 0.255, nb: 30, sec: 'tetes', feuilles: VERTS,
    feuillage: (ctx, p) => rosette(ctx, p.x, p.y, p.r * 1.45, p.feuille, p.g),
    corolle: (ctx, p, L) => paquerette(ctx, p.x, p.y, p.r, p.couleur, p.a, L, '#eda62c'),
  },
]);

const soleils = (port: Port, couleurs: readonly string[], ecart: number, fleur: number, nb?: number): Massif => ({
  port, couleurs, ecart, nb, fleur, sec: 'disques', floraison: [0.12, 1, 0.85, 0], feuilles: ['#4c8a34', '#3d7a38', '#669a3a'],
  feuillage: (ctx, p, L) => feuillesLongues(ctx, p, L, 5, p.r * 1.5, p.r * 0.85),
  corolle: (ctx, p, L) => tournesol(ctx, p.x, p.y, p.r, p.couleur, p.a, L),
});
export const tournesols = massif([soleils('rond', ['#f7c325', '#f2b01e'], 0.6, 0.34, 7), soleils('rangs', ['#f5c93a', '#e98f24', '#c9582a'], 0.62, 0.29)]);

const ponceau = (couleurs: readonly string[], bleuets: boolean): Massif => ({
  port: 'semis', couleurs, sec: 'tetes', floraison: [0.7, 1, 0.12, 0], fleur: 0.16, ecart: 0.28, nb: 19, feuilles: ['#5f8f45', '#4d8040'],
  feuillage: (ctx, p, L) => feuillesLongues(ctx, p, L, 4, p.r * 1.45, p.r * 0.5, 4),
  corolle(ctx, p, L) {
    // Un pied sur trois porte un bleuet, dans le second modèle.
    if (bleuets && p.g % 3 < 1) paquerette(ctx, p.x, p.y, p.r * 0.72, '#4f6fd0', p.a, L, '#2f3f8f');
    else peindreFleur(ctx, 'pavot', p.x, p.y, p.r, p.couleur, p.g);
  },
});
export const coquelicots = massif([ponceau(['#dd3422', '#e84a2c', '#cf2a24'], false), ponceau(['#e0402a', '#ee6a44'], true)]);
