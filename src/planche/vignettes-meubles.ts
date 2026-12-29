import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { MEUBLES } from '../donnees/meubles';
import type { PlanMaison } from '../modele/plan';
import type { ObjetScene } from '../rendu/contrat';
import { contourEncre } from '../rendu/encre';
import { rectangle } from '../rendu/formes';
import { clarte, lumiereAmbiance } from '../rendu/lumieres';
import { creerMaison } from '../rendu/maison';
import { dessinerSol } from '../rendu/maison/sols';
import { creerMeuble } from '../rendu/meubles';
import { planches, terreBattue } from '../rendu/textures';
import { ombreInterne } from '../rendu/volume';
import type { Vignette } from './vignette';

/** Meubles en gros plan. La nuit, chaque pièce n'a qu'une bougie ou une lanterne ; celle des feux s'éclaire seule. */

function fond(l: number, h: number, sol: 'bois' | 'terre', graine: number): ObjetScene {
  const piece = rectangle(l / 2, h / 2, l, h);
  return {
    couche: 'plancher',
    dessiner(ctx) {
      if (sol === 'terre') terreBattue(ctx, piece, { graine });
      else planches(ctx, piece, { graine });
      ombreInterne(ctx, piece, 0.18, 0.4);
      contourEncre(ctx, piece, { graine });
    },
  };
}

/** La lumière d'un feu s'arrête aux murs de sa pièce. */
function confiner(o: ObjetScene, l: number, h: number): ObjetScene {
  const { lumieres } = o;
  return lumieres ? { ...o, lumieres: (env) => lumieres(env).map((f) => ({ ...f, decoupe: rectangle(l / 2, h / 2, l, h) })) } : o;
}

/** Seule source de la pièce, avec la lueur d'ambiance qu'elle y répand (même règle que dans une maison ; la vignette n'est qu'un coin d'une pièce plus grande). */
function source(type: 'bougie' | 'lanterne', x: number, y: number, l: number, h: number, modele = 0): ObjetScene[] {
  const objets = creerMeuble(type, x, y, 0.3, { modele, graine: 5 }).map((o) => confiner(o, l, h));
  const ambiance: ObjetScene = {
    couche: 'plancher',
    dessiner: () => undefined,
    lumieres: (env) => [lumiereAmbiance(rectangle(l / 2, h / 2, l, h), clarte(objets.flatMap((o) => o.lumieres?.(env) ?? []), l * h * 2.5))],
  };
  return [ambiance, ...objets];
}

type Pose = readonly [id: string, x: number, modele: number];

/** Meubles alignés à la même hauteur `y`, chacun avec sa graine. */
const rang = (y: number, poses: readonly Pose[], graine: number): ObjetScene[] => poses.flatMap(([id, x, modele], i) => creerMeuble(id, x, y, 0, { modele, graine: graine + i }));

/** Les trois modèles d'un même meuble, tous les `pas` mètres. */
const trois = (id: string, x: number, pas: number): Pose[] => [0, 1, 2].map((modele) => [id, x + modele * pas, modele] as const);

/** Sol de la maison, tel qu'on le pose dans le jeu. */
function sol(l: number, h: number, id: string, graine: number): ObjetScene {
  const piece = rectangle(l / 2, h / 2, l, h);
  return {
    couche: 'plancher',
    dessiner(ctx) {
      dessinerSol(ctx, { id: 'v', contour: piece, sol: id, mur: 'pierre' }, piece, graine);
      contourEncre(ctx, piece, { graine });
    },
  };
}

/** Lueur d'ambiance que répandent les sources d'une vignette (même règle que dans une maison). */
function ambiance(objets: readonly ObjetScene[], l: number, h: number, part = 1): ObjetScene {
  return { couche: 'plancher', dessiner: () => undefined, lumieres: (env) => [lumiereAmbiance(rectangle(l / 2, h / 2, l, h), part * clarte(objets.flatMap((o) => o.lumieres?.(env) ?? []), l * h * 1.1))] };
}

/** Une famille entière, du niveau 1 au niveau 9, puis les mêmes ids avec les autres modèles dans une seconde vignette. */
function neufs(titre: string, hauteurM: number, dalles: string, ids: readonly string[], pose: 'dos' | 'milieu', eclaire = true): Vignette[] {
  const jeu = 0.32;
  const largeurs = ids.map((id) => MEUBLES[id]!.l);
  const largeurM = largeurs.reduce((a, b) => a + b + jeu, jeu);
  const vignette = (nom: string, decal: number): Vignette => ({
    titre: nom,
    largeurM,
    hauteurM,
    echelle: 2,
    construire: () => {
      let x = jeu;
      const objets = ids.flatMap((id, i) => {
        const f = MEUBLES[id]!;
        const cx = x + f.l / 2;
        x += f.l + jeu;
        return creerMeuble(id, cx, pose === 'dos' ? 0.2 + f.h / 2 : hauteurM / 2, 0, { modele: decal, graine: 7 + i * 3 + decal }).map((o) => confiner(o, largeurM, hauteurM));
      });
      const lampes = eclaire ? [0.17, 0.5, 0.83].flatMap((u) => creerMeuble('lanterne', u * largeurM, hauteurM - 0.19, 0.3, { graine: 5 }).map((o) => confiner(o, largeurM, hauteurM))) : [];
      return [sol(largeurM, hauteurM, dalles, 3), ambiance([...objets, ...lampes], largeurM, hauteurM), ...objets, ...lampes];
    },
  });
  return [vignette(titre, 0), vignette(`${titre} (autres modèles)`, 1)];
}

type PoseMeuble = readonly [id: string, x: number, y: number, angle: number, modele: number, options?: { l?: number; h?: number; teinte?: string }];

/** Pour chaque meuble des niveaux 4 à 8, une ligne : tel quel, amélioré d'un niveau, puis le neuf du niveau suivant. */
function ameliorerOuAcheter(famille: string, dalles: string, ids: readonly string[], modele = 0): Vignette {
  const jeu = 0.3;
  const fiches = ids.map((id) => MEUBLES[id]!);
  const pas = Math.max(...fiches.map((f) => f.l)) + jeu;
  const largeurM = pas * 3 + jeu;
  const hauteurs = fiches.slice(1).map((f, i) => Math.max(f.h, fiches[i]!.h) + 0.42);
  const hauteurM = hauteurs.reduce((a, b) => a + b, 0.2);
  return {
    titre: `${famille} : tel quel, amélioré, neuf du niveau suivant`,
    largeurM,
    hauteurM,
    echelle: 1.9,
    construire: () => {
      let y = 0.1;
      const objets = hauteurs.flatMap((h, i) => {
        const [a, neuf] = [fiches[i]!, fiches[i + 1]!];
        const finition = Object.values(FINITIONS).find((f) => f.niveau === a.niveau + 1)!.id;
        const cy = y + h / 2;
        y += h;
        return ([[a.id, undefined], [a.id, finition], [neuf.id, undefined]] as const).flatMap(([id, f], k) =>
          creerMeuble(id, jeu / 2 + pas * (k + 0.5), cy, 0, { modele, graine: k === 2 ? 12 : 7, finition: f }).map((o) => confiner(o, largeurM, hauteurM)),
        );
      });
      return [sol(largeurM, hauteurM, dalles, 3), ambiance(objets, largeurM, hauteurM), ...objets];
    },
  };
}

/** Une pièce de maison, murs et fenêtres compris, meublée ; les meubles l'éclairent eux-mêmes la nuit. */
function piece(titre: string, l: number, h: number, dalles: string, mur: string, poses: readonly PoseMeuble[]): Vignette {
  return {
    titre,
    largeurM: l,
    hauteurM: h,
    echelle: 1.9,
    construire: () => {
      const m = 0.18;
      const plan: PlanMaison = {
        id: 'v', x: 0, y: 0, angle: 0, toit: 'tuiles', graine: 4,
        pieces: [{ id: 'p', contour: [{ x: m, y: m }, { x: l - m, y: m }, { x: l - m, y: h - m }, { x: m, y: h - m }], sol: dalles, mur }],
        ouvertures: [0.2, 0.8].map((position, i) => ({ id: `f${i}`, type: 'fenetre', pieceId: 'p', cote: 2, position, largeur: 1.2, style: 'vitrail' })),
      };
      const meubles = poses.flatMap(([id, x, y, angle, modele, o], i) => creerMeuble(id, x, y, angle, { modele, graine: 11 + i * 3, ...o }));
      return creerMaison(plan, { opaciteToit: 0, piecesEclairees: ['p'], meubles: { p: meubles } });
    },
  };
}

export const vignettes: Vignette[] = [
  {
    titre: 'Paillasse : 3 modèles',
    largeurM: 4.1,
    hauteurM: 2.5,
    echelle: 2.1,
    construire: () => [
      fond(4.1, 2.5, 'terre', 11),
      ...[0, 1, 2].flatMap((modele) => creerMeuble('paillasse', 0.8 + modele * 1.25, 1.22, [-0.04, 0.03, 0][modele]!, { modele, graine: 3 + modele })),
      ...source('bougie', 1.42, 2.2, 4.1, 2.5, 2),
    ],
  },
  {
    titre: 'Lit en bois : 3 modèles',
    largeurM: 5,
    hauteurM: 2.5,
    echelle: 2.1,
    construire: () => [fond(5, 2.5, 'bois', 12), ...[0, 1, 2].flatMap((modele) => creerMeuble('lit_bois', 0.95 + modele * 1.55, 1.2, 0, { modele, graine: 5 + modele })), ...source('bougie', 3.28, 0.5, 5, 2.5)],
  },
  {
    titre: 'Table, chaises et souches',
    largeurM: 5.4,
    hauteurM: 3.9,
    echelle: 2,
    construire: () => {
      const place = (x: number, y: number, modele: number): ObjetScene[] => [
        ...[-0.42, 0.42].flatMap((dx, i) => [
          ...creerMeuble('chaise', x + dx, y - 0.56, 0.05 - i * 0.12, { modele, graine: 7 + i + modele * 3 }),
          ...creerMeuble('chaise', x + dx, y + 0.56, Math.PI + 0.1 * i, { modele, graine: 9 + i + modele * 3 }),
        ]),
      ];
      return [
        fond(5.4, 3.9, 'bois', 13),
        ...place(1.4, 1.1, 0),
        ...creerMeuble('table_bois', 1.4, 1.1, 0, { modele: 2, graine: 4 }),
        ...place(4, 1.1, 1),
        ...creerMeuble('table_bois', 4, 1.1, 0, { modele: 1, graine: 5 }),
        ...creerMeuble('table_bois', 1.4, 3, 0, { modele: 0, graine: 6 }),
        ...creerMeuble('souche', 3, 3, 0, { modele: 0, graine: 2 }),
        ...creerMeuble('souche', 3.85, 3, 0, { modele: 1, graine: 3 }),
        ...creerMeuble('chaise', 4.75, 3, 0.35, { modele: 0, graine: 12 }),
        ...source('lanterne', 0.95, 2.95, 5.4, 3.9),
      ];
    },
  },
  {
    titre: 'Coffres et étagères',
    largeurM: 4.4,
    hauteurM: 2.1,
    echelle: 2.3,
    construire: () => [
      fond(4.4, 2.1, 'bois', 14),
      ...[0, 1, 2].flatMap((modele) => [
        ...creerMeuble('etagere', 0.85 + modele * 1.35, 0.35, 0, { modele, graine: 4 + modele }),
        ...creerMeuble('coffre', 0.85 + modele * 1.35, 1.4, [0.05, 0, -0.04][modele]!, { modele, graine: 8 + modele }),
      ]),
      ...source('bougie', 1.53, 1.5, 4.4, 2.1, 1),
    ],
  },
  {
    titre: 'Âtre et foyer',
    largeurM: 4.2,
    hauteurM: 2.5,
    echelle: 2.1,
    construire: () => [
      fond(4.2, 2.5, 'terre', 15),
      ...creerMeuble('atre_pierre', 1.1, 0.45, 0, { modele: 0, graine: 2 }),
      ...creerMeuble('atre_pierre', 3.1, 0.45, 0, { modele: 1, graine: 3 }),
      ...creerMeuble('foyer', 1.1, 1.75, 0, { modele: 0, graine: 4 }),
      ...creerMeuble('foyer', 3.1, 1.75, 0, { modele: 1, graine: 5 }),
    ].map((o) => confiner(o, 4.2, 2.5)),
  },
  {
    titre: 'Tapis : 3 modèles',
    largeurM: 7,
    hauteurM: 1.9,
    echelle: 1.8,
    construire: () => [fond(7, 1.9, 'bois', 16), ...[0, 1, 2].flatMap((modele) => creerMeuble('tapis', 1.25 + modele * 2.25, 0.95, 0, { modele, graine: 6 + modele })), ...source('bougie', 4.63, 1.64, 7, 1.9)],
  },
  {
    titre: 'Tonneaux et bancs',
    largeurM: 6,
    hauteurM: 2.1,
    echelle: 2,
    construire: () => [
      fond(6, 2.1, 'bois', 17),
      ...[0, 1, 2].flatMap((modele) => [
        ...creerMeuble('tonneau', 1.1 + modele * 1.9, 0.62, 0, { modele, graine: 5 + modele }),
        ...creerMeuble('banc', 1.1 + modele * 1.9, 1.6, 0, { modele, graine: 3 + modele }),
      ]),
      ...source('bougie', 1.98, 0.95, 6, 2.1),
    ],
  },
  {
    titre: 'Baquet et plantes',
    largeurM: 4.4,
    hauteurM: 2.3,
    echelle: 2.2,
    construire: () => [
      fond(4.4, 2.3, 'bois', 18),
      ...[0, 1, 2].flatMap((modele) => [
        ...creerMeuble('baquet', 0.85 + modele * 1.35, 0.72, 0, { modele, graine: 4 + modele }),
        ...creerMeuble('plante_pot', 0.85 + modele * 1.35, 1.8, 0, { modele, graine: 6 + modele }),
      ]),
      ...source('lanterne', 2.88, 1.72, 4.4, 2.3, 1),
    ],
  },

  // ---- Une vignette par famille, du niveau 1 au niveau 4.
  {
    titre: 'Lits : de la paillasse au lit sculpté',
    largeurM: 11.6,
    hauteurM: 2.7,
    echelle: 2,
    construire: () => [
      fond(11.6, 2.7, 'bois', 21),
      ...rang(1.32, [['paillasse', 0.75, 0], ...trois('lit_planches', 2.0, 1.28), ['lit_bois', 5.95, 0], ...trois('lit_sculpte', 7.5, 1.62)], 31),
      ...source('bougie', 5.18, 0.42, 11.6, 2.7),
      ...source('bougie', 8.31, 0.42, 11.6, 2.7),
    ],
  },
  {
    titre: 'Rangements : du panier à l’armoire',
    largeurM: 5.2,
    hauteurM: 3.1,
    echelle: 2.1,
    construire: () => [
      fond(5.2, 3.1, 'bois', 22),
      ...rang(0.5, trois('panier', 0.75, 0.85), 47),
      ...rang(1.4, [['coffre', 0.8, 0], ['coffre', 2.15, 1], ['etagere', 3.95, 0]], 44),
      ...rang(2.5, trois('armoire', 0.95, 1.65), 41),
      ...source('lanterne', 3.35, 0.5, 5.2, 3.1, 1),
      ...source('bougie', 2.98, 1.62, 5.2, 3.1),
    ],
  },
  {
    titre: 'Cuisson : du foyer au four double',
    largeurM: 6.4,
    hauteurM: 4.4,
    echelle: 2,
    construire: () => [
      fond(6.4, 4.4, 'terre', 23),
      ...rang(1.0, [['foyer', 0.75, 0], ['atre_pierre', 2.1, 0], ['four_pain', 3.8, 0], ['four_pain', 5.45, 1]], 54),
      ...rang(3.2, [['four_double', 1.7, 0], ['four_double', 4.7, 1]], 51),
    ].map((o) => confiner(o, 6.4, 4.4)),
  },
  {
    titre: 'Tables : de la souche à la table cirée',
    largeurM: 7.2,
    hauteurM: 2.9,
    echelle: 2.05,
    construire: () => [
      fond(7.2, 2.9, 'bois', 24),
      ...rang(0.72, [['souche', 0.55, 0], ...trois('treteaux', 1.85, 2.0)], 61),
      ...rang(2.12, trois('table_ciree', 1.25, 2.35), 64),
      ...source('lanterne', 6.95, 0.75, 7.2, 2.9),
      ...source('bougie', 2.43, 2.3, 7.2, 2.9),
    ],
  },
  {
    titre: 'Sièges : de la bûche au banc à coussins',
    largeurM: 5.8,
    hauteurM: 2.1,
    echelle: 2.4,
    construire: () => [
      fond(5.8, 2.1, 'bois', 25),
      ...rang(0.55, [...trois('buche', 0.6, 0.62), ...trois('tabouret', 2.55, 0.62), ['chaise', 4.55, 0], ['chaise', 5.25, 1]], 71),
      ...rang(1.5, trois('banc_coussins', 1.05, 1.85), 74),
      ...source('bougie', 1.98, 1.02, 5.8, 2.1),
      ...source('bougie', 4.0, 1.02, 5.8, 2.1, 1),
    ],
  },
  {
    titre: 'Bureaux : de la tablette au comptoir',
    largeurM: 6.9,
    hauteurM: 3.1,
    echelle: 2.2,
    construire: () => [
      fond(6.9, 3.1, 'bois', 26),
      ...rang(0.42, [['tablette', 0.65, 0], ['tablette', 1.75, 1], ['ecritoire', 2.95, 0], ['ecritoire', 4.05, 1]], 81),
      ...rang(1.38, trois('bureau_simple', 1.0, 1.7), 84),
      ...rang(2.5, trois('comptoir', 1.2, 2.25), 87),
      ...source('lanterne', 5.4, 0.55, 6.9, 3.1, 1),
      ...source('bougie', 1.86, 1.3, 6.9, 3.1),
    ],
  },
  {
    titre: 'Bains : du seau à la baignoire',
    largeurM: 5.8,
    hauteurM: 2.9,
    echelle: 2.2,
    construire: () => [
      fond(5.8, 2.9, 'bois', 27),
      ...rang(0.75, [...trois('seau', 0.42, 0.52), ...trois('bassine', 2.2, 0.78), ['baquet', 4.95, 0]], 91),
      ...rang(2.05, trois('baignoire_bois', 1.05, 1.85), 94),
      ...source('bougie', 0.94, 1.32, 5.8, 2.9),
      ...source('lanterne', 4.0, 1.38, 5.8, 2.9),
    ],
  },
  {
    titre: 'Lumières : de la bougie au chandelier',
    largeurM: 4.3,
    hauteurM: 1.3,
    echelle: 3.4,
    construire: () =>
      [
        fond(4.3, 1.3, 'bois', 28),
        ...rang(0.72, [['bougie', 0.4, 0], ['torche', 0.95, 0], ['lanterne', 2.05, 1], ['chandelier', 2.8, 0], ['chandelier', 3.65, 1]], 101),
        ...rang(0.145, [['torche', 1.45, 1]], 104),
      ].map((o) => confiner(o, 4.3, 1.3)),
  },

  // ---- Les neuf niveaux d'une famille, côte à côte.
  ...neufs('Lits : du paysan au roi', 2.75, 'parquet', ['paillasse', 'lit_planches', 'lit_bois', 'lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore'], 'dos'),
  ...neufs('Rangements : du panier à l’armoire à joyaux', 1.25, 'parquet', ['panier', 'coffre', 'etagere', 'armoire', 'buffet', 'commode', 'cabinet_tiroirs', 'armoire_marquetee', 'armoire_joyaux'], 'dos'),
  ...neufs('Cuisson : du foyer à la cuisine en marbre', 1.85, 'pierre', ['foyer', 'atre_pierre', 'four_pain', 'four_double', 'fourneau_brique', 'cuisiniere_pierre', 'cheminee_tournebroche', 'grande_cheminee', 'cuisine_marbre'], 'dos', false),
  ...neufs('Tables : de la souche au banquet', 1.95, 'parquet', ['souche', 'treteaux', 'table_bois', 'table_ciree', 'table_ronde', 'table_sculptee', 'table_marquetee', 'table_marbre', 'table_banquet'], 'milieu'),
  ...neufs('Sièges : de la bûche au trône', 1.6, 'parquet', ['buche', 'tabouret', 'chaise', 'banc_coussins', 'chaise_haut_dossier', 'fauteuil', 'canape', 'fauteuil_brode', 'trone'], 'milieu'),
  ...neufs('Bureaux : de la tablette au cabinet royal', 1.7, 'parquet', ['tablette', 'ecritoire', 'bureau_simple', 'comptoir', 'bureau_casiers', 'secretaire', 'table_ecriture', 'bureau_marbre', 'cabinet_royal'], 'dos'),
  ...neufs('Bains : du seau au bassin de marbre', 2.35, 'carreaux', ['seau', 'bassine', 'baquet', 'baignoire_bois', 'cuve_drap', 'baignoire_cuivre', 'baignoire_etain', 'bain_pierre', 'bassin_marbre'], 'milieu'),
  ...neufs('Lumières : de la bougie au lustre à diamants', 1.75, 'parquet', ['bougie', 'torche', 'lanterne', 'chandelier', 'lampe_huile', 'candelabre', 'torchere', 'lustre', 'lustre_diamants'], 'milieu', false),

  // ---- Les mêmes meubles dans les neuf finitions.
  {
    titre: 'Finitions : du bois brut aux pierres serties',
    largeurM: 15,
    hauteurM: 2.1,
    echelle: 2,
    construire: () => {
      const objets = (Object.keys(FINITIONS) as IdFinition[]).flatMap((finition, i) => {
        const x = 0.95 + i * 1.64;
        return [...creerMeuble('buffet', x, 0.55, 0, { finition, graine: 8 }), ...creerMeuble('chaise_haut_dossier', x, 1.55, 0, { finition, modele: 1, graine: 8 })];
      });
      const lampes = [5.05, 11.61].flatMap((x) => creerMeuble('lanterne', x, 1.6, 0.3, { graine: 5 }).map((o) => confiner(o, 15, 2.1)));
      return [sol(15, 2.1, 'pierre', 3), ambiance(lampes, 15, 2.1), ...objets, ...lampes];
    },
  },

  // ---- Améliorer (le même, embelli) ou acheter (un autre meuble).
  ameliorerOuAcheter('Lits', 'parquet', ['lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore']),
  ameliorerOuAcheter('Rangements', 'pierre', ['armoire', 'buffet', 'commode', 'cabinet_tiroirs', 'armoire_marquetee', 'armoire_joyaux']),
  ameliorerOuAcheter('Cuisson', 'pierre', ['four_double', 'fourneau_brique', 'cuisiniere_pierre', 'cheminee_tournebroche', 'grande_cheminee', 'cuisine_marbre']),
  ameliorerOuAcheter('Tables', 'pierre', ['table_ciree', 'table_ronde', 'table_sculptee', 'table_marquetee', 'table_marbre', 'table_banquet']),
  ameliorerOuAcheter('Sièges', 'pierre', ['banc_coussins', 'chaise_haut_dossier', 'fauteuil', 'canape', 'fauteuil_brode', 'trone']),
  ameliorerOuAcheter('Bureaux', 'pierre', ['comptoir', 'bureau_casiers', 'secretaire', 'table_ecriture', 'bureau_marbre', 'cabinet_royal']),
  ameliorerOuAcheter('Bains', 'pierre', ['baignoire_bois', 'cuve_drap', 'baignoire_cuivre', 'baignoire_etain', 'bain_pierre', 'bassin_marbre']),
  ameliorerOuAcheter('Lumières', 'pierre', ['chandelier', 'lampe_huile', 'candelabre', 'torchere', 'lustre', 'lustre_diamants']),

  ...neufs('Trésor : du pot caché au trésor royal', 1.75, 'pierre', ['pot_cache', 'bourse_cuir', 'cassette', 'coffre_serrure', 'coffre_cloute', 'coffre_fort', 'coffre_fort_scelle', 'armoire_forte', 'tresor_royal'], 'dos'),
  ...neufs('Réserves de la maison', 1.3, 'pierre', ['sacs_grain', 'jarre', 'caisse', 'huche_pain', 'saloir', 'ratelier_outils', 'garde_manger', 'casier_vin', 'coffre_grain', 'cellier', 'armoire_etoffes'], 'dos'),
  ameliorerOuAcheter('Trésor', 'pierre', ['coffre_serrure', 'coffre_cloute', 'coffre_fort', 'coffre_fort_scelle', 'armoire_forte', 'tresor_royal']),
  ameliorerOuAcheter('Réserves', 'pierre', ['garde_manger', 'coffre_grain', 'cellier', 'armoire_etoffes']),
  ...neufs('Plans de travail : du billot à l’office royal', 1.35, 'carreaux', ['billot', 'table_cuisine', 'etabli_cuisine', 'comptoir_cuisine', 'plan_carrele', 'pierre_eau', 'comptoir_patissier', 'comptoir_marbre', 'office_royal'], 'dos'),
  ameliorerOuAcheter('Plans de travail', 'carreaux', ['table_cuisine', 'etabli_cuisine', 'comptoir_cuisine', 'plan_carrele', 'pierre_eau', 'comptoir_patissier', 'comptoir_marbre', 'office_royal']),
  // ---- Les quatre crans de garniture des meubles de pierre et de métal du sommet de l'échelle.
  ...(['cuisine_marbre', 'bassin_marbre', 'trone', 'lustre_diamants'] as const).map((id): Vignette => {
    const f = MEUBLES[id]!;
    const pas = f.l + 0.3;
    return {
      titre: `${f.nom} : garniture de plus en plus riche`,
      largeurM: pas * 5,
      hauteurM: f.h + 0.5,
      echelle: 1.9,
      construire: () => [sol(pas * 5, f.h + 0.5, 'pierre', 3), ...[0, 1, 2, 3, 4].flatMap((garniture) => creerMeuble(id, pas * (garniture + 0.5), f.h / 2 + 0.2, 0, { garniture, graine: 7 }).map((o) => confiner(o, pas * 5, f.h + 0.5)))],
    };
  }),

  // ---- Décor : du balai à la harpe, et les animaux de la maison.
  ...neufs('Décor modeste : du balai à la cage à oiseau', 1.5, 'bois', ['balai_seau', 'cruche_bols', 'chat', 'chien', 'peau_bete', 'vase_fleurs', 'trophee_chasse', 'cage_oiseau'], 'milieu'),
  ...neufs('Décor riche : de l’instrument à la harpe', 1.2, 'parquet', ['instrument', 'miroir', 'metier_tapisserie', 'horloge', 'portrait', 'tapisserie', 'armure', 'buste', 'harpe'], 'milieu'),

  ...neufs('Métaux et belles pierres', 1.35, 'parquet', ['garde_feu', 'chaudron_cuivre', 'mortier_bronze', 'pichets_etain', 'vaisselier_etain', 'evier_gres', 'coutellerie_acier', 'miroir_argent', 'gueridon_marbre', 'cheminee_calcaire', 'aiguiere_argent', 'nef_or', 'enclume', 'soufflet_forge'], 'dos', false),

  // ---- Deux pièces entières, pour juger de l'ensemble.
  piece('Une chambre royale', 8.4, 6.6, 'marbre', 'marbre', [
    ['tapis', 4.2, 3.9, 0, 0, { l: 4.4, h: 2.7, teinte: '#7c1c3f' }],
    ['baldaquin_dore', 4.2, 1.65, 0, 0],
    ['torchere', 2.75, 0.85, 0, 0],
    ['torchere', 5.65, 0.85, 0, 0],
    ['armoire_joyaux', 7.0, 0.8, 0, 1],
    ['commode', 1.35, 0.75, 0, 0],
    ['grande_cheminee', 0.93, 3.7, -Math.PI / 2, 0],
    ['canape', 4.2, 5.55, Math.PI, 1],
    ['fauteuil_brode', 2.55, 4.35, Math.PI / 2 - 0.25 + Math.PI, 1],
    ['fauteuil_brode', 5.85, 4.35, Math.PI / 2 + 0.25, 1],
    ['bureau_marbre', 7.45, 3.4, Math.PI / 2, 0],
    ['fauteuil', 6.5, 3.4, -Math.PI / 2, 2],
    ['candelabre', 7.55, 5.75, 0, 0],
    ['lustre_diamants', 4.2, 4.1, 0, 0],
  ]),
  piece('Une salle de banquet', 9, 6.8, 'damier', 'pierre_taille', [
    ['tapis', 4.5, 3.6, 0, 0, { l: 6.4, h: 3.1, teinte: '#8e1f33' }],
    ['table_banquet', 4.7, 3.6, 0, 0],
    ...[0, 1, 2, 3, 4].flatMap((i): PoseMeuble[] => [['chaise_haut_dossier', 4.7 + (i - 2) * 0.64, 2.71, 0, 0], ['chaise_haut_dossier', 4.7 + (i - 2) * 0.64, 4.49, Math.PI, 0]]),
    ['trone', 2.0, 3.6, -Math.PI / 2, 0],
    ['fauteuil_brode', 7.05, 3.6, Math.PI / 2, 0],
    ['grande_cheminee', 4.7, 0.86, 0, 1],
    ['armoire_marquetee', 1.75, 0.76, 0, 1],
    ['buffet', 7.6, 0.72, 0, 1],
    ['torchere', 0.75, 6.0, 0, 0],
    ['torchere', 8.25, 6.0, 0, 0],
    ['table_marbre', 4.7, 5.72, 0, 1],
    ['lustre', 3.25, 3.6, 0, 1],
    ['lustre', 6.15, 3.6, 0, 1],
  ]),
  piece('Un cellier bien rempli', 7.4, 5.2, 'pierre', 'pierre', [
    ['cellier', 1.55, 0.72, 0, 0],
    ['garde_manger', 3.55, 0.72, 0, 0],
    ['casier_vin', 5.15, 0.67, 0, 0],
    ['jarre', 6.35, 0.72, 0, 2],
    ['jarre', 6.75, 1.3, 0, 1],
    ['ratelier_outils', 0.57, 2.35, -Math.PI / 2, 0],
    ['coffre_grain', 6.65, 2.75, Math.PI / 2, 1],
    ['huche_pain', 0.67, 3.75, -Math.PI / 2, 0],
    ['sacs_grain', 6.45, 4.35, 0, 0],
    ['sacs_grain', 5.45, 4.45, 0.1, 1],
    ['caisse', 2.75, 2.7, 0.05, 1],
    ['caisse', 3.6, 2.65, -0.06, 2],
    ['caisse', 3.1, 3.45, 0.12, 0],
    ['saloir', 4.75, 2.75, 0.1, 0],
    ['saloir', 2.0, 4.4, 0, 1],
    ['cassette', 1.1, 4.45, 0.1, 0],
    ['tonneau', 4.45, 4.5, 0, 0],
    ['panier', 3.75, 4.45, 0, 1],
    ['jarre', 3.0, 4.5, 0, 0],
    ['lanterne', 4.15, 3.5, 0.3, 0],
  ]),
  piece('Cuisine de fermier', 5.2, 4.2, 'terre_battue', 'torchis', [
    ['atre_pierre', 1.3, 0.72, 0, 1],
    ['table_cuisine', 2.75, 0.7, 0, 0],
    ['billot', 3.75, 0.7, 0, 0],
    ['jarre', 4.5, 0.75, 0, 0],
    ['sacs_grain', 0.85, 2.0, -Math.PI / 2, 0],
    ['jarre', 0.72, 2.85, 0, 1],
    ['souche', 2.7, 2.5, 0, 0],
    ['buche', 2.0, 2.6, 0, 0],
    ['tabouret', 3.4, 2.45, 0, 0],
    ['panier', 4.5, 2.3, 0, 1],
    ['billot', 4.5, 3.3, Math.PI / 2, 1],
  ]),
  piece('Cuisine de bourgeois', 8.6, 5.4, 'carreaux', 'pierre_taille', [
    // Trois niveaux différents côte à côte (4, 6 et 7), puis un retour d'angle de niveau 5.
    ['comptoir_cuisine', 1.16, 0.7, 0, 0],
    ['pierre_eau', 2.86, 0.7, 0, 0],
    ['comptoir_patissier', 4.76, 0.7, 0, 0],
    ['plan_carrele', 0.685, 1.825, -Math.PI / 2, 0],
    ['cuisiniere_pierre', 6.95, 0.86, 0, 0],
    ['garde_manger', 7.93, 2.6, Math.PI / 2, 0],
    ['casier_vin', 7.98, 4.1, Math.PI / 2, 0],
    ['table_ciree', 4.2, 3.2, 0, 0],
    ['tabouret', 3.6, 4.05, 0, 0],
    ['tabouret', 4.8, 4.05, 0, 1],
    ['huche_pain', 0.62, 3.6, -Math.PI / 2, 0],
    ['lanterne', 5.8, 3.2, 0.3, 0],
  ]),
];
