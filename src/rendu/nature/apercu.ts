import { type AnimalSauvage, type Climat, ESPECES, TYPES_LIEU } from '../../carte/contrat';
import type { ObjetScene, Vec } from '../contrat';
import { creerExterieur } from '../exterieur';
import { envPourHeure } from '../env';
import { ovale, rectangle } from '../formes';
import { rendreScene } from '../pipeline';
import { herbe } from '../textures';
import { placer } from '../volume';
import { ANIMAUX, LIEUX } from '../../donnees/nature';
import { dessinerAnimal, ombreAnimal } from './animaux';
import { POSE_REPOS, type PoseAnimal, creerAnimaux, creerLieu, creerRocherSauvage } from '.';
import { nappeEau } from './outils';
import { dessinRocher } from './rochers';

/** Planches de contrôle, chargées par scripts/apercu-nature.mjs ; absent de la page du jeu. */

const ETE: Climat = { saison: 'ete', jourDeSaison: 7, annee: 1, poids: { printemps: 0, ete: 1, automne: 0, hiver: 0 }, neige: 0, gel: 0 };
export const CLIMATS: Record<string, Climat> = {
  ete: ETE,
  automne: { ...ETE, saison: 'automne', poids: { printemps: 0, ete: 0, automne: 1, hiver: 0 } },
  redoux: { ...ETE, saison: 'hiver', poids: { printemps: 0, ete: 0, automne: 0.4, hiver: 0.6 }, neige: 0.4, gel: 0.4 },
  hiver: { ...ETE, saison: 'hiver', poids: { printemps: 0, ete: 0, automne: 0, hiver: 1 }, neige: 1, gel: 1 },
};

const sol = (l: number, h: number, c: Climat): ObjetScene => ({
  couche: 'sol',
  dessiner(ctx) {
    herbe(ctx, rectangle(l / 2, h / 2, l, h), { graine: 2 });
    if (!c.neige) return;
    ctx.fillStyle = `rgba(236,241,248,${c.neige * 0.88})`;
    ctx.fillRect(0, 0, l, h);
  },
});

interface Planche {
  l: number;
  h: number;
  objets(c: Climat): ObjetScene[];
}

/** Les 8 lieux, 2 modèles chacun : quatre colonnes de deux types, par rangées. */
const LIEUX_PLANCHE: Planche = {
  l: 60,
  h: 60,
  objets: (climat) => TYPES_LIEU.flatMap((type, i) => [0, 1].flatMap((modele) => creerLieu({ id: `l:${i}:${modele}`, type, modele, x: 7.5 + (i % 4) * 15, y: 7.5 + (Math.floor(i / 4) * 2 + modele) * 15, angle: 0, rayon: LIEUX[type].rayon }, { climat }))),
};

const POSES: readonly Partial<PoseAnimal>[] = [
  { t: 1 },
  { t: 2, regard: 0.7 },
  { t: 3, broute: 1 },
  { t: 1, marche: 1, phase: 0.25 },
  { t: 1.2, marche: 1, phase: 0.5, altitude: 0 },
  { t: 1.32, marche: 1, phase: 0.75 },
];
const VOLS: readonly Partial<PoseAnimal>[] = [{ t: 1 }, { t: 2, broute: 1 }, { t: 1, vol: 0.45, altitude: 0.3 }, { t: 0.12, vol: 1, altitude: 1.6 }, { t: 0.36, vol: 1, altitude: 1.6 }, { t: 0.6, vol: 1, altitude: 2 }];

const mare = (forme: Vec[], c: Climat): ObjetScene => ({ couche: 'sol', dessiner: (ctx, env) => nappeEau(ctx, env, { forme, graine: 4 }, c) });

const groupe = (espece: AnimalSauvage['espece'], x: number, y: number, domaine: number, nombre: number, n = 0): AnimalSauvage => ({ id: `a:1:2:${espece}${n}`, espece, x, y, domaine, nombre });

/** Clairière : arbres, rochers, une source et ses visiteurs, à l'instant t. */
function clairiere(c: Climat, t: number): ObjetScene[] {
  const arbres: [string, number, number, number][] = [['chene', 2.2, 2, 0], ['sapin', 6, 1.4, 1], ['bouleau', 23.4, 2.2, 0], ['chene', 27, 5, 2], ['sapin', 25.8, 10.6, 0], ['chene', 2, 9, 1], ['sapin', 1.6, 14.5, 2], ['chene', 6.4, 18.2, 2], ['bouleau', 12.8, 18.7, 1], ['chene', 26.4, 17, 0], ['sapin', 20.5, 18.6, 1], ['buisson', 9.3, 2.2, 0], ['buisson', 22.4, 14.6, 1], ['fougere', 5.4, 12.5, 0], ['fougere', 20, 3.4, 1], ['herbes_hautes', 10, 15.7, 0]];
  return [
    mare(ovale(19.2, 9.4, 3.6, 2.5, 5, 0.1), c),
    ...arbres.flatMap(([type, x, y, modele], i) => creerExterieur(type, x, y, i, { graine: 20 + i * 3, modele })),
    ...creerRocherSauvage({ id: 's:1:1:1', type: 'affleurement', modele: 1, x: 12.4, y: 2.8, angle: 0.4, echelle: 0.9 }, { climat: c }),
    ...creerRocherSauvage({ id: 's:1:1:2', type: 'rocher_sauvage', modele: 2, x: 23.6, y: 8, angle: 1, echelle: 1 }, { climat: c }),
    ...creerRocherSauvage({ id: 's:1:1:3', type: 'rocher_sauvage', modele: 1, x: 15.7, y: 12.4, angle: 2, echelle: 0.8 }, { climat: c }),
    ...creerRocherSauvage({ id: 's:1:1:4', type: 'rocher_sauvage', modele: 0, x: 4.2, y: 6, angle: 0, echelle: 1.3 }, { climat: c }),
    ...creerLieu({ id: 'l1', type: 'source', modele: 0, x: 17.2, y: 4.6, angle: -0.3, rayon: 3 }, { climat: c }),
    ...[groupe('biche', 9.5, 8.5, 4, 3), groupe('cerf', 12, 11, 3, 1), groupe('lapin', 13.5, 15.5, 2.5, 3), groupe('renard', 5.5, 15, 1.5, 1), groupe('sanglier', 21.6, 15.6, 1.8, 2), groupe('oiseau', 9, 5, 5, 5), groupe('canard', 19.2, 9.2, 2.2, 3), groupe('poisson', 19.3, 9.6, 2, 5)].flatMap((a) => creerAnimaux(a, t, { climat: c })),
  ];
}

export const PLANCHES: Record<string, Planche> = {
  lieux: LIEUX_PLANCHE,
  animaux: {
    l: 16,
    h: 15.4,
    objets(c) {
      const res: ObjetScene[] = [mare(ovale(8, 12.4, 9.5, 3.1, 2, 0.05), c)];
      let y = 0;
      for (const espece of ESPECES) {
        const k = ANIMAUX[espece].longueur;
        // Les petits sont grossis sur la planche, pour les juger de près.
        const zoom = k < 0.3 ? 5.5 : k < 0.6 ? 2.7 : k < 1.2 ? 1.7 : 1;
        const pas = Math.max(1.5, k * zoom * 0.95);
        y += pas / 2;
        (espece === 'oiseau' ? VOLS : POSES).forEach((p, i) => {
          const pose = { ...POSE_REPOS, ...p };
          const options = { graine: 3 + i * 5, climat: c };
          const o: ObjetScene = { couche: 'exterieurBas', dessiner: (ctx, env) => dessinerAnimal(ctx, espece, pose, env, options), dessinerOmbre: (ctx, env) => ombreAnimal(ctx, espece, pose, env, options) };
          res.push(placer(o, 1.5 + i * 2.6, y, -0.35 + (i % 3) * 0.3, zoom));
        });
        y += pas / 2;
      }
      return res;
    },
  },
  clairiere: { l: 28, h: 20, objets: (c) => clairiere(c, 100) },
  clairiere2: { l: 28, h: 20, objets: (c) => clairiere(c, 113) },
  rochers: {
    l: 24,
    h: 15,
    objets: (c) => {
      const res: ObjetScene[] = [];
      for (let m = 0; m < 4; m++) for (let g = 0; g < 2; g++) res.push(...dessinRocher('rocher_sauvage', m, 5 + g * 31 + m, c).map((o) => placer(o, 2 + m * 4.4 + (m === 3 ? 0.6 : 0), 2 + g * 3.6, 0)));
      for (let m = 0; m < 3; m++) res.push(...dessinRocher('affleurement', m, 9 + m, c).map((o) => placer(o, 3 + m * 6, 11.5, 0)), ...dessinRocher('affleurement', m, 40 + m, c).map((o) => placer(o, 21, 2.5 + m * 4.8, 0)));
      return res;
    },
  },
};

export function peindre(canevas: HTMLCanvasElement, nom: string, o: { heure: number; climat: string; echelle: number }): void {
  const p = PLANCHES[nom]!;
  const c = CLIMATS[o.climat]!;
  canevas.width = p.l * o.echelle;
  canevas.height = p.h * o.echelle;
  rendreScene(canevas.getContext('2d')!, [sol(p.l, p.h, c), ...p.objets(c)], envPourHeure(o.heure, { pxParM: o.echelle, temps: 1.3 }), { cx: p.l / 2, cy: p.h / 2, echelle: o.echelle, px: 0, py: 0, largeur: canevas.width, hauteur: canevas.height });
}
