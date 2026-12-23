import type { DessinerTerrain } from '../../carte/contrat';
import { peindreAplats, peindreSymboles } from './ancien';
import { Champs, pasDuReseau } from './champs';
import { peindreDetails } from './details';
import { peindreSol } from './sol';
import { grille, poserImage } from './toile';

/** Ce que les plus grands détails (blocs de roche) débordent de leur point d'ancrage, en mètres. */
const MARGE = 3;

export const dessinerTerrain: DessinerTerrain = (ctx, carte, x, y, largeur, hauteur, options) => {
  const { echelle: e, climat } = options;
  const gx = grille(x, largeur, e);
  const gy = grille(y, hauteur, e);
  const loin = options.simplifie === true;
  // Les symboles de la vue de loin gardent leur taille à l'écran et montent au-dessus de leur pied.
  const [mx, my0, my1] = loin ? [36 / e + 1, 24 / e + 1, 62 / e + 1] : [MARGE, MARGE, MARGE];
  const champs = new Champs(carte, x - mx, y - my0, x + largeur + mx, y + hauteur + my1, pasDuReseau(e), loin);
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  const peindre = loin ? peindreAplats : peindreSol;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  poserImage(ctx, peindre(champs, gx.p0, gy.p0, gx.n, gy.n, e, climat), gx.n, gy.n, gx.p0, gy.p0, e, x, y);
  ctx.translate(-x, -y);
  (loin ? peindreSymboles : peindreDetails)(ctx, champs, zone, e, climat, carte.graine);
  ctx.restore();
};

export { type OptionsBrouillard, dessinerBrouillard } from './brouillard';
export { type OptionsCarriere, type Taille, dessinerCarriere, tailleDepuisMasque } from './carriere';
export { type OptionsMine, dessinerDeblais, dessinerEntreeMine, dessinerRails, dessinerWagonnet } from './mine';
export { APPUI_PONT, type MateriauPont, type OptionsPont, dessinerPont } from './pont';
