import type { Vec } from '../rendu/contrat';
import { TRAIT, contourEncre } from '../rendu/encre';
import { contourDentele, rectangle } from '../rendu/formes';
import { PALETTE } from '../rendu/palette';
import * as T from '../rendu/textures';
import { ombreContact } from '../rendu/volume';
import type { Vignette } from './vignette';

/** Échantillons du kit de textures : un nuancier pour juger le style. */
type Peindre = (ctx: CanvasRenderingContext2D, p: readonly Vec[]) => void;
const bas = Math.PI / 2;

const ECHANTILLONS: [string, Peindre][] = [
  ['Plancher doré', (c, p) => T.planches(c, p, { graine: 1 })],
  ['Plancher brun usé', (c, p) => T.planches(c, p, { graine: 2, teinte: PALETTE.bois, angle: 0.6, usure: 0.9 })],
  ['Pierre taillée', (c, p) => T.blocsPierre(c, p, { graine: 3 })],
  ['Dalles de place', (c, p) => T.dallesIrregulieres(c, p, { graine: 4 })],
  ['Petits pavés gris', (c, p) => T.dallesIrregulieres(c, p, { graine: 5, taille: 0.34, teinte: PALETTE.pierreGrise })],
  ['Carreaux rouges', (c, p) => T.carreaux(c, p, { graine: 6 })],
  ['Damier', (c, p) => T.carreaux(c, p, { graine: 6, angle: Math.PI / 4, taille: 0.5, teinte: PALETTE.marbre, teinte2: '#77756f' })],
  ['Terre battue', (c, p) => T.terreBattue(c, p, { graine: 7 })],
  ['Herbe', (c, p) => T.herbe(c, p, { graine: 8, fleurs: 0.8 })],
  ['Tuiles', (c, p) => T.tuiles(c, p, { graine: 9, angle: bas })],
  ['Ardoises', (c, p) => T.ardoises(c, p, { graine: 10, angle: bas })],
  ['Bardeaux', (c, p) => T.bardeaux(c, p, { graine: 11, angle: bas })],
  ['Chaume', (c, p) => T.chaume(c, p, { graine: 12, angle: bas })],
  ['Paille', (c, p) => T.paille(c, p, { graine: 13 })],
  ['Tissu', (c, p) => T.tissu(c, p, { graine: 14 })],
  ['Tissu rayé', (c, p) => T.tissu(c, p, { graine: 15, teinte: PALETTE.tissuBleu, teinte2: PALETTE.tissuCreme, motif: 'rayures' })],
];

export const vignettes: Vignette[] = ECHANTILLONS.map(([titre, peindre], i) => {
  const forme = contourDentele(rectangle(1.6, 1.5, 2.9, 2.6), 0.03, i, 0.3);
  return {
    titre,
    largeurM: 3.2,
    hauteurM: 3,
    echelle: 1.5,
    construire: () => [
      {
        couche: 'plancher',
        dessiner(ctx) {
          ombreContact(ctx, forme, 0.2, 0.35);
          peindre(ctx, forme);
          contourEncre(ctx, forme, { ep: TRAIT.moyen, graine: i });
        },
      },
    ],
  };
});
