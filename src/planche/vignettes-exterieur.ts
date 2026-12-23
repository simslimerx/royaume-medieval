import type { ObjetScene, Vec } from '../rendu/contrat';
import { TRAIT, contourEncre } from '../rendu/encre';
import { creerExterieur, creerTrace } from '../rendu/exterieur';
import { contourDentele, courbe, ovale, rectangleArrondi, ruban } from '../rendu/formes';
import { PALETTE } from '../rendu/palette';
import { dallesIrregulieres, herbe, lisiere } from '../rendu/textures';
import { ombreContact } from '../rendu/volume';
import type { Vignette } from './vignette';

/** Rond de petits pavés gris, lisible sur l'herbe comme sur les dalles de la planche. */
function chemin(x: number, y: number, rx: number, ry: number, angle: number, graine: number): ObjetScene {
  const bord = contourDentele(ovale(x, y, rx, ry, graine, 0.1, angle), 0.08, graine, 0.25);
  return {
    couche: 'sol',
    dessiner(ctx) {
      ombreContact(ctx, bord, 0.18, 0.4);
      dallesIrregulieres(ctx, bord, { graine, taille: 0.36, teinte: PALETTE.pierreGrise });
      contourEncre(ctx, bord, { ep: TRAIT.moyen, graine });
    },
  };
}

/** Pré d'herbe traversé d'un sentier dallé : cache l'allée de la planche sous le jardin. */
function sentier(trace: Vec[], largeur: number, l: number, h: number): ObjetScene[] {
  const pre = contourDentele(rectangleArrondi(l / 2, h / 2, l + 0.8, h + 0.2, 2.5), 0.25, 5, 0.25);
  const allee = contourDentele(ruban(courbe(trace, 14), largeur), 0.1, 8, 0.3);
  return [{
    couche: 'sol',
    dessiner(ctx) {
      herbe(ctx, pre, { graine: 9 });
      lisiere(ctx, pre, { graine: 6 });
      dallesIrregulieres(ctx, allee, { graine: 8, taille: 0.6 });
      lisiere(ctx, allee, { graine: 7 });
    },
  }];
}

/** Les modèles d'un objet côte à côte, chacun avec sa graine et sa rotation. */
const rangee = (id: string, nb: number, x: number, y: number, pas: number, graine: number, pasY = 0): ObjetScene[] =>
  Array.from({ length: nb }, (_, i) => creerExterieur(id, x + i * pas, y + i * pasY, ((i % 3) - 1) * 0.08, { graine: graine + i, modele: i })).flat();

export const vignettes: Vignette[] = [
  {
    titre: 'Chêne : 3 modèles',
    largeurM: 14.8,
    hauteurM: 8.4,
    construire: () => [
      ...creerExterieur('chene', 2.7, 3.1, 0, { graine: 12, modele: 0 }),
      ...creerExterieur('chene', 12, 2.9, 0, { graine: 8, modele: 2 }),
      ...creerExterieur('chene', 7.35, 4.9, 0, { graine: 17, modele: 1 }),
    ],
  },
  {
    titre: 'Lampadaire : 6 modèles',
    largeurM: 11,
    hauteurM: 6.6,
    echelle: 1.5,
    construire: () => [
      chemin(5.4, 3.2, 5.1, 1.15, -0.04, 6),
      ...creerExterieur('lampadaire', 1.2, 1.75, 0.5, { graine: 3, modele: 0 }),
      ...creerExterieur('lampadaire', 5.3, 1.55, -0.1, { graine: 9, modele: 1 }),
      ...creerExterieur('lampadaire', 9.3, 1.7, 0.1, { graine: 4, modele: 2 }),
      ...creerExterieur('lampadaire', 1.8, 4.6, -0.2, { graine: 12, modele: 3 }),
      ...creerExterieur('lampadaire', 5.3, 4.7, -0.5, { graine: 7, modele: 4 }),
      ...creerExterieur('lampadaire', 9.2, 4.6, 0.2, { graine: 15, modele: 5 }),
    ],
  },
  {
    titre: 'Arbre bleu et buissons',
    largeurM: 12.6,
    hauteurM: 7,
    construire: () => [
      ...creerExterieur('arbre_bleu', 2.6, 2.7, 0, { graine: 4, modele: 0 }),
      ...creerExterieur('arbre_bleu', 8.4, 3.3, 0, { graine: 21, modele: 1 }),
      ...creerExterieur('buisson', 5.6, 1.2, 0, { graine: 2, modele: 0 }),
      ...creerExterieur('buisson', 5.5, 5.2, 0, { graine: 14, modele: 2 }),
      ...creerExterieur('buisson', 11.6, 2.4, 0, { graine: 6, modele: 1 }),
      ...creerExterieur('buisson', 11.4, 4.6, 0, { graine: 33, modele: 2 }),
    ],
  },
  {
    titre: 'Clôture de piquets : 2 modèles',
    largeurM: 6.4,
    hauteurM: 5,
    echelle: 1.4,
    construire: () => [
      ...creerTrace('cloture_piquets', [{ x: 0.3, y: 2.3 }, { x: 0.7, y: 0.5 }, ...courbe([{ x: 0.7, y: 0.5 }, { x: 2.8, y: 0.6 }, { x: 4.6, y: 1.5 }, { x: 6.1, y: 1.3 }]).slice(1)], { graine: 4, modele: 0 }),
      ...creerTrace('cloture_piquets', [...courbe([{ x: 0.3, y: 4.3 }, { x: 1.7, y: 3.2 }, { x: 3.2, y: 3 }]), { x: 5.7, y: 3.4 }, { x: 5.9, y: 4.6 }], { graine: 11, modele: 1 }),
    ],
  },
  {
    titre: 'Muret et haie : 2 modèles',
    largeurM: 9.6,
    hauteurM: 6.6,
    echelle: 1.2,
    construire: () => [
      ...creerTrace('muret_pierre', [{ x: 0.5, y: 2.6 }, { x: 0.7, y: 0.6 }, ...courbe([{ x: 0.7, y: 0.6 }, { x: 3.4, y: 0.5 }, { x: 6.2, y: 1.3 }, { x: 9.1, y: 0.8 }]).slice(1)], { graine: 3, modele: 0 }),
      ...creerTrace('haie', courbe([{ x: 1.9, y: 1.9 }, { x: 4.2, y: 1.9 }, { x: 6.4, y: 2.6 }, { x: 8.7, y: 2.2 }]), { graine: 5, modele: 0 }),
      ...creerTrace('haie', courbe([{ x: 0.7, y: 4 }, { x: 2.8, y: 3.7 }, { x: 4.6, y: 4.3 }]), { graine: 8, modele: 1 }),
      ...creerTrace('muret_pierre', [...courbe([{ x: 0.7, y: 5.7 }, { x: 3, y: 5.2 }, { x: 5.8, y: 5.6 }]), { x: 6.2, y: 4 }, { x: 9, y: 4 }, { x: 9, y: 5.6 }], { graine: 7, modele: 1 }),
    ],
  },
  {
    titre: 'Massif de fleurs : 2 modèles',
    largeurM: 4.8,
    hauteurM: 3.1,
    echelle: 2,
    construire: () => [
      ...creerExterieur('massif_fleurs', 1.15, 1.2, 0, { graine: 5, modele: 0 }),
      ...creerExterieur('massif_fleurs', 3.55, 1.9, -0.25, { graine: 9, modele: 1 }),
    ],
  },
  {
    titre: 'Arbres des bois : bouleau, sapin, saule',
    largeurM: 22,
    hauteurM: 13.6,
    construire: () => [
      ...rangee('bouleau', 3, 2.3, 2.3, 4.4, 21),
      ...rangee('sapin', 3, 14.9, 2, 2.9, 31),
      ...creerExterieur('sapin', 1.8, 8.2, 0, { graine: 37, modele: 0 }),
      ...creerExterieur('saule', 6.8, 8.9, 0, { graine: 41, modele: 0 }),
      ...creerExterieur('saule', 13.4, 9.2, 0, { graine: 42, modele: 1 }),
      ...creerExterieur('bouleau', 18.6, 8.6, 0, { graine: 57, modele: 0 }),
    ],
  },
  {
    titre: 'Hêtre et pin',
    largeurM: 27,
    hauteurM: 7,
    construire: () => [...rangee('hetre', 3, 3.2, 3.5, 6, 24), ...rangee('pin', 3, 19, 3.5, 2.9, 34)],
  },
  {
    titre: 'Routes : terre, gravier, pavés',
    largeurM: 24,
    hauteurM: 13.5,
    construire: () => (['route_terre', 'route_gravier', 'route_pavee'] as const).flatMap((id, i) => [0, 1].flatMap((modele) => {
      const [x, y] = [modele * 12, 2.2 + i * 4.5];
      return creerTrace(id, courbe([{ x: x + 0.6, y: y + 0.5 }, { x: x + 4, y: y - 0.2 }, { x: x + 8, y: y + 0.4 }, { x: x + 11.4, y: y - 0.1 }]), { graine: 11 + i * 2 + modele, modele });
    })),
  },
  {
    titre: 'Arbres fruitiers : pommier, cerisier, olivier',
    largeurM: 21,
    hauteurM: 9.6,
    construire: () => [
      ...rangee('pommier', 3, 2, 2.1, 3.9, 51),
      ...rangee('olivier', 2, 14, 2.1, 4, 71),
      ...rangee('cerisier', 3, 3.6, 6.6, 4.6, 61),
    ],
  },
  {
    titre: 'Herbes, fougères, roseaux et rochers',
    largeurM: 7.6,
    hauteurM: 6.7,
    echelle: 1.45,
    construire: () => [
      ...rangee('fougere', 3, 0.8, 0.8, 1.7, 81),
      ...rangee('herbes_hautes', 3, 0.9, 2.5, 1.6, 91),
      ...rangee('roseaux', 2, 5.4, 1.6, 0, 101, 1.9),
      ...rangee('rocher', 3, 1.2, 5.3, 2.4, 111),
    ],
  },
  {
    titre: 'Potager et bacs',
    largeurM: 10.6,
    hauteurM: 4.4,
    echelle: 1.3,
    construire: () => [...rangee('potager', 3, 1.7, 1.2, 3.6, 121), ...rangee('bac_fleurs', 3, 1.9, 3.5, 3.2, 131)],
  },
  {
    titre: 'Fleurs : une espèce par massif',
    largeurM: 8.2,
    hauteurM: 6.8,
    echelle: 1.6,
    construire: () =>
      (['marguerites', 'coquelicots', 'roses', 'lavande', 'tulipes', 'tournesols'] as const).flatMap((id, i) =>
        rangee(id, 2, 0.9 + (i % 2) * 4.1, 0.9 + Math.floor(i / 2) * 2.3, 1.9, 141 + i * 7),
      ),
  },
  {
    titre: 'Bordures et vigne',
    largeurM: 9.4,
    hauteurM: 5.8,
    echelle: 1.3,
    construire: () => [
      ...creerTrace('bordure_fleurs', courbe([{ x: 0.4, y: 0.7 }, { x: 2.6, y: 0.4 }, { x: 5, y: 1 }, { x: 8.8, y: 0.6 }]), { graine: 4, modele: 0 }),
      ...creerTrace('bordure_fleurs', courbe([{ x: 0.4, y: 1.7 }, { x: 2.6, y: 1.4 }, { x: 5, y: 2 }, { x: 8.8, y: 1.6 }]), { graine: 6, modele: 1 }),
      ...creerTrace('bordure_fleurs', courbe([{ x: 0.4, y: 2.7 }, { x: 2.6, y: 2.4 }, { x: 5, y: 3 }, { x: 8.8, y: 2.6 }]), { graine: 8, modele: 2 }),
      ...creerTrace('rang_vigne', [{ x: 0.5, y: 4 }, { x: 8.7, y: 3.9 }], { graine: 5, modele: 0 }),
      ...creerTrace('rang_vigne', [{ x: 0.5, y: 5.2 }, { x: 8.7, y: 5.1 }], { graine: 7, modele: 1 }),
    ],
  },
  {
    titre: 'Un coin de jardin',
    largeurM: 22,
    hauteurM: 16,
    construire: () => [
      ...sentier([{ x: 0.2, y: 9 }, { x: 5, y: 8.2 }, { x: 10.5, y: 8.4 }, { x: 15.5, y: 9.3 }, { x: 21.8, y: 8.5 }], 1.7, 22, 16),
      ...creerTrace('muret_pierre', courbe([{ x: 0.6, y: 1.2 }, { x: 5, y: 0.8 }, { x: 13, y: 1 }, { x: 21.2, y: 0.7 }]), { graine: 6, modele: 0 }),
      // Coin frais, sous le saule.
      ...creerExterieur('saule', 3.7, 4.7, 0, { graine: 44, modele: 0 }),
      ...creerExterieur('roseaux', 0.9, 7.3, 0.4, { graine: 5, modele: 0 }),
      ...creerExterieur('roseaux', 2.2, 7.6, -0.3, { graine: 6, modele: 1 }),
      ...creerExterieur('fougere', 7.1, 3.5, 0, { graine: 7, modele: 0 }),
      ...creerExterieur('fougere', 7.7, 2.6, 0.5, { graine: 8, modele: 2 }),
      ...creerExterieur('rocher', 7, 5.3, 0, { graine: 9, modele: 2 }),
      // Potager, avec ses tournesols au fond.
      ...creerExterieur('tournesols', 9.7, 1.95, 0, { graine: 12, modele: 0 }),
      ...creerExterieur('tournesols', 11.1, 2, 0.4, { graine: 13, modele: 0 }),
      ...creerExterieur('tournesols', 12.5, 2, 0.1, { graine: 18, modele: 1 }),
      ...creerExterieur('potager', 10, 3.7, 0.03, { graine: 10, modele: 0 }),
      ...creerExterieur('potager', 13.4, 3.8, -0.03, { graine: 11, modele: 2 }),
      ...creerExterieur('potager', 11.7, 6.1, 0.01, { graine: 14, modele: 1 }),
      // Verger.
      ...creerExterieur('pommier', 17, 3.5, 0, { graine: 14, modele: 0 }),
      ...creerExterieur('pommier', 20.1, 4.6, 0, { graine: 16, modele: 1 }),
      ...creerExterieur('marguerites', 18.6, 6.7, 0, { graine: 24, modele: 0 }),
      ...creerExterieur('marguerites', 17.6, 6.3, 1, { graine: 25, modele: 0 }),
      // Le long du sentier.
      ...creerTrace('bordure_fleurs', courbe([{ x: 5.6, y: 9.5 }, { x: 10.4, y: 9.7 }, { x: 15.3, y: 10.6 }]), { graine: 15, modele: 1 }),
      ...creerExterieur('lampadaire', 4.6, 9.7, -1, { graine: 16, modele: 4 }),
      ...creerExterieur('lampadaire', 15.4, 7.8, 1.6, { graine: 17, modele: 0 }),
      ...creerExterieur('bac_fleurs', 7.6, 7, -0.02, { graine: 18, modele: 0 }),
      // Cerisier et fleurs coupées.
      ...creerExterieur('cerisier', 3.4, 12.6, 0, { graine: 20, modele: 0 }),
      ...creerExterieur('coquelicots', 6.3, 12, 0, { graine: 23, modele: 0 }),
      ...creerExterieur('coquelicots', 6.1, 13, 0.6, { graine: 26, modele: 1 }),
      ...creerExterieur('herbes_hautes', 0.7, 14.2, 0, { graine: 21, modele: 1 }),
      ...creerExterieur('herbes_hautes', 1.4, 14.9, 0, { graine: 22, modele: 0 }),
      ...creerExterieur('herbes_hautes', 5.9, 14.9, 0, { graine: 29, modele: 2 }),
      ...creerExterieur('lavande', 7.1, 11.1, 0.1, { graine: 25, modele: 0 }),
      ...creerExterieur('roses', 8.6, 11.3, 0, { graine: 26, modele: 0 }),
      ...creerExterieur('tulipes', 10, 11.3, -0.1, { graine: 27, modele: 1 }),
      ...creerExterieur('roses', 11.5, 11.6, 0.1, { graine: 28, modele: 1 }),
      ...creerTrace('rang_vigne', [{ x: 7.4, y: 13.2 }, { x: 14, y: 13.2 }], { graine: 28, modele: 0 }),
      ...creerTrace('rang_vigne', [{ x: 7.4, y: 14.7 }, { x: 14, y: 14.7 }], { graine: 29, modele: 1 }),
      // Lisière.
      ...creerExterieur('rocher', 15.8, 12.4, 0.4, { graine: 34, modele: 1 }),
      ...creerExterieur('buisson', 15.7, 14.3, 0, { graine: 33, modele: 2 }),
      ...creerExterieur('fougere', 17, 13.6, 0, { graine: 35, modele: 1 }),
      ...creerExterieur('bouleau', 18.3, 11.7, 0, { graine: 30, modele: 1 }),
      ...creerExterieur('sapin', 20.3, 13.7, 0, { graine: 32, modele: 1 }),
    ],
  },
];
