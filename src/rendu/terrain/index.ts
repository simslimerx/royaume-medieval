import type { Carte, OptionsTerrain } from '../../carte/contrat';
import { peindreAplats, peindreSymboles } from './ancien';
import { Champs, pasDuReseau } from './champs';
import { peindreDetails } from './details';
import { type OptionsEauxCreusees, type VueEaux, peindreEauxCreusees } from './eaux-creusees';
import { peindreSol } from './sol';
import { type OptionsRepousse, type ZoneNue, peindreRepousse } from './repousse';
import type { Masque } from '../../jeu/contrat';
import { type Toile, grille, poserImage } from './toile';

/** Ce que les plus grands détails (blocs de roche) débordent de leur point d'ancrage, en mètres. */
const MARGE = 3;

export interface OptionsDessinTerrain extends OptionsTerrain {
  /** Vue de loin sur un écran dense : pixels de canevas par pixel d'écran. Symboles et traits grossissent d'autant (1 par défaut). */
  grossissement?: number;
}

/** Voir `DessinerTerrain` dans le contrat de la carte, que cette fonction respecte. */
export function dessinerTerrain(ctx: Toile, carte: Carte, x: number, y: number, largeur: number, hauteur: number, options: OptionsDessinTerrain): void {
  const { echelle: e, climat } = options;
  const gx = grille(x, largeur, e);
  const gy = grille(y, hauteur, e);
  const loin = options.simplifie === true;
  const gros = options.grossissement ?? 1;
  const vue = e / gros;
  // Les symboles de la vue de loin gardent leur taille à l'écran et montent au-dessus de leur pied.
  const [mx, my0, my1] = loin ? [36 / vue + 1, 24 / vue + 1, 62 / vue + 1] : [MARGE, MARGE, MARGE];
  const champs = new Champs(carte, x - mx, y - my0, x + largeur + mx, y + hauteur + my1, pasDuReseau(e), loin);
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  const image = loin ? peindreAplats(champs, gx.p0, gy.p0, gx.n, gy.n, e, climat, gros) : peindreSol(champs, gx.p0, gy.p0, gx.n, gy.n, e, climat);
  poserImage(ctx, image, gx.n, gy.n, gx.p0, gy.p0, e, x, y);
  ctx.translate(-x, -y);
  if (loin) peindreSymboles(ctx, champs, zone, e, climat, carte.graine, gros);
  else peindreDetails(ctx, champs, zone, e, climat, carte.graine);
  ctx.restore();
}

export { type OptionsBrouillard, dessinerBrouillard } from './brouillard';
export { type OptionsCarriere, type Taille, dessinerCarriere, tailleDepuisMasque } from './carriere';
export { type OptionsGue, crueDe, dessinerGues, empriseGue } from './gue';
export {
  type LampeMine, type OptionsPuitsMine, type PuitsMine, type SorteLampe, PORTEE_LAMPE, aspectEtage, dessinerLampeMine, dessinerPiedEchelle, dessinerPuitsMine, dessinerRochePleine, soutenementsEtage,
} from './etages';
export { type EtatSentier, type OptionsSentiers, type SentierHerbe, SEUILS_SENTIER, creerSentiersHerbe, dessinerSentiersHerbe, etatSentier, foulure } from './sentiers';
export { type OptionsEffondrement, dessinerEntreeEffondree } from './effondrement';
export { type OptionsMine, dessinerDeblais, dessinerEntreeMine, dessinerRails, dessinerWagonnet } from './mine';
export { APPUI_PONT, type MateriauPont, type OptionsPont, dessinerPont } from './pont';
export { type OptionsRepousse, type ZoneNue, zoneDepuisMasque } from './repousse';

/**
 * Terre nue que l'herbe regagne : `repousse` va de 0 (nue) à 1 (prairie). `zone` : cases mises à nu, ou une forme libre.
 * À peindre par-dessus `dessinerTerrain`, dans le même repère. Voir repousse.ts.
 */
export const dessinerRepousse = (ctx: Toile, zone: ZoneNue | Masque, repousse: number, x: number, y: number, largeur: number, hauteur: number, options: OptionsRepousse): void =>
  peindreRepousse(dessinerTerrain, ctx, zone, repousse, x, y, largeur, hauteur, options);
export {
  type EtageVu, type FilonVu, type OptionsPorteRoche, type OptionsRoche, type OptionsSousRoche, clesRoche, contourCases,
  dessinerPorteRoche, dessinerProjetsRoche, dessinerRocheDehors, dessinerSousRoche, lumieresRoche,
} from './roche';
export { type EauxLues, type OptionsEauxCreusees, type VueEaux, carteTerrassee, clesEauxCreusees, vueDesEaux } from './eaux-creusees';

/**
 * Canaux, étangs, fossés, remblais et leurs chantiers. À peindre juste après `dessinerTerrain`, avant `dessinerGues`, dans le même
 * repère et avec les mêmes options. Voir eaux-creusees.ts.
 */
export const dessinerEauxCreusees = (ctx: Toile, carte: Carte, vue: VueEaux, x: number, y: number, largeur: number, hauteur: number, options: OptionsEauxCreusees): void =>
  peindreEauxCreusees(dessinerTerrain, ctx, carte, vue, x, y, largeur, hauteur, options);
