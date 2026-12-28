import type { IdRessource } from '../../donnees/ressources';
import { creerCanevas } from '../canevas';
import { echelleCtx } from '../encre';
import { PALETTE, alpha } from '../palette';
import { BIENS } from './biens';
import { MATIERES } from './matieres';
import { MINERAIS } from './minerais';
import { type Dessin, creerToile } from './outils';
import { type IdSoif, SOIF } from './soif';
import { VIVRES } from './vivres';

const DESSINEES = { ...MATIERES, ...MINERAIS, ...VIVRES, ...BIENS };
/** En attendant son dessin, une ressource neuve prend ici l'image d'une autre (`nouvelle: 'fer'`). Une image faite : on retire sa ligne. */
export const IMAGES_PROVISOIRES = { fil: 'laine', fourrures: 'peaux' } as const satisfies Partial<Record<IdRessource, keyof typeof DESSINEES>>;
/** Une image par ressource. Le compilateur refuse une ressource oubliée. */
const DESSINS: Readonly<Record<IdRessource, Dessin>> = {
  ...(Object.fromEntries(Object.entries(IMAGES_PROVISOIRES).map(([id, comme]) => [id, DESSINEES[comme]])) as Record<keyof typeof IMAGES_PROVISOIRES, Dessin>), ...DESSINEES,
};

/** Identifiants qui ont une image. */
export const RESSOURCES_DESSINEES = Object.keys(DESSINS) as readonly IdRessource[];

export interface OptionsRessource {
  /** Coin haut-gauche de l'image, dans le repère du contexte. Par défaut (0, 0). */
  x?: number;
  y?: number;
  /** 0 = thème de jour, 1 = thème de nuit : teintes atténuées, liseré clair pour se détacher d'un fond sombre, or et cuivre un peu plus vifs. */
  nuit?: number | boolean;
}

export { type IdSoif } from './soif';

/** Voile posé la nuit sur les couleurs, et liseré qui remplace l'ombre portée. */
const VOILE_NUIT = '#1f2147';
const LISERE_NUIT = '#a3957c';

/** Part du carré qu'occupe le dessin : le reste laisse passer l'ombre et le liseré. */
const MARGE = 0.95;

/**
 * Peint l'image d'une ressource dans un carré de côté `taille`, sur fond transparent.
 * `taille` est dans l'unité du contexte : si celui-ci est mis à l'échelle (écran dense), l'image reste nette.
 */
export function dessinerRessource(ctx: CanvasRenderingContext2D, id: IdRessource, taille: number, options: OptionsRessource = {}): void {
  peindreImage(ctx, DESSINS[id], taille, options);
}
/** De quoi boire, qui n'est pas une ressource : l'outre et la cruche, pleines ou vides, dans le même carré et le même style. */
export const dessinerImageSoif = (ctx: CanvasRenderingContext2D, id: IdSoif, taille: number, options: OptionsRessource = {}): void => peindreImage(ctx, SOIF[id], taille, options);

function peindreImage(ctx: CanvasRenderingContext2D, dessin: Dessin, taille: number, options: OptionsRessource): void {
  const { x = 0, y = 0 } = options;
  const nuit = Math.max(0, Math.min(1, Number(options.nuit ?? 0)));
  const px = Math.max(1, Math.ceil(taille * echelleCtx(ctx)));

  // Dessin seul, à la taille réelle en pixels.
  const calque = creerCanevas(px, px);
  const c = calque.getContext('2d')!;
  c.save();
  c.scale(px * MARGE, px * MARGE);
  c.translate(0.5 / MARGE, 0.5 / MARGE);
  dessin(creerToile(c, px, nuit));
  c.restore();
  if (nuit > 0) {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = alpha(VOILE_NUIT, 0.26 * nuit);
    c.fillRect(0, 0, px, px);
  }

  // Sa silhouette unie sert d'ombre portée le jour, de liseré la nuit.
  const silhouette = (couleur: string): HTMLCanvasElement => {
    const s = creerCanevas(px, px);
    const d = s.getContext('2d')!;
    d.drawImage(calque, 0, 0);
    d.globalCompositeOperation = 'source-in';
    d.fillStyle = couleur;
    d.fillRect(0, 0, px, px);
    return s;
  };
  ctx.save();
  if (nuit < 1) {
    ctx.save();
    ctx.globalAlpha *= 0.26 * (1 - nuit);
    ctx.drawImage(silhouette(PALETTE.fondOmbre), x + taille * 0.022, y + taille * 0.03, taille, taille);
    ctx.restore();
  }
  if (nuit > 0) {
    const s = silhouette(LISERE_NUIT);
    const e = Math.max(taille * 0.012, (0.7 * taille) / px);
    ctx.save();
    ctx.globalAlpha *= 0.55 * nuit;
    for (let i = 0; i < 8; i++) ctx.drawImage(s, x + Math.cos((i * Math.PI) / 4) * e, y + Math.sin((i * Math.PI) / 4) * e, taille, taille);
    ctx.restore();
  }
  ctx.drawImage(calque, x, y, taille, taille);
  ctx.restore();
}
