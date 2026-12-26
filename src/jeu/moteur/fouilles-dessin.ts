import type { Carte, OptionsTerrain } from '../../carte/contrat';
import type { Gue } from '../../carte/gues';
import type { VueRoche } from '../../simulation';
import {
  type FilonVu, type VueEaux, carteTerrassee, clesEauxCreusees, clesRoche, dessinerEauxCreusees, dessinerGues, dessinerProjetsRoche,
  dessinerRocheDehors, dessinerSousRoche, dessinerTerrain,
} from '../../rendu/terrain';
import { graineTexte } from '../../rendu/alea';
import type { Boite } from '../../rendu/formes';

/** Le sol que l'on a creusé (voir `fouilles.ts`), peint dans les tuiles du terrain. À part : l'ouvrier n'a pas besoin de la simulation. */

export interface Fouilles {
  /** Change avec le contenu : l'ouvrier reconnaît ce qu'il a déjà reçu. */
  no: number;
  /** Canaux, fossés, remblais et leurs chantiers. */
  eaux: VueEaux | null;
  /** Carrières, mines et demeures. */
  roche: VueRoche | null;
  filons: readonly FilonVu[];
  /** La montagne est ouverte, comme un toit : on voit les galeries et les demeures. */
  ouvert: boolean;
}

/** Ce qui décide du dessin dans une tuile ; vide : rien n'y est creusé, c'est la tuile d'origine. */
export function cleFouilles(carte: Carte, f: Fouilles, r: Boite, simplifie: boolean): string {
  // De loin, les traits sont épaissis : ils débordent chez les voisines.
  const m = simplifie ? 6 : 1;
  const z = [r.x0 - m, r.y0 - m, r.x1 - r.x0 + 2 * m, r.y1 - r.y0 + 2 * m] as const;
  const eaux = f.eaux ? clesEauxCreusees(carte, f.eaux, ...z) : '';
  const roche = f.roche ? clesRoche(carte, f.roche, f.filons, ...z) : null;
  const dessous = roche && f.ouvert && !simplifie ? roche.dessous : '';
  if (!eaux && !roche?.dehors && !roche?.projets && !dessous) return '';
  const cle = `${eaux}|${roche?.dehors ?? ''}|${roche?.projets ?? ''}|${dessous}`;
  return `|F${graineTexte(cle)}.${cle.length}`;
}

/** Le terrain d'un rectangle, avec ses gués et ce qu'on y a creusé. Origine du contexte au coin (x, y), en mètres. */
export function peindreTerrain(ctx: CanvasRenderingContext2D, carte: Carte, gues: readonly Gue[], x: number, y: number, l: number, h: number, options: OptionsTerrain, f: Fouilles | null = null): void {
  const { eaux, roche } = f ?? { eaux: null, roche: null };
  // De près, la carte elle-même est retouchée : le canal a l'eau et les berges des rivières. De loin, des traits par-dessus.
  dessinerTerrain(ctx, eaux && !options.simplifie ? carteTerrassee(carte, eaux) : carte, x, y, l, h, options);
  if (eaux) dessinerEauxCreusees(ctx, carte, eaux, x, y, l, h, { ...options, ...(!options.simplifie && { terrain: false }) });
  // La carte d'origine : un gué reste où il était.
  dessinerGues(ctx, carte, gues, x, y, l, h, options);
  if (!roche) return;
  const o = { ...options, filons: f!.filons };
  dessinerRocheDehors(ctx, carte, roche, x, y, l, h, o);
  if (f!.ouvert && !options.simplifie) dessinerSousRoche(ctx, carte, roche, x, y, l, h, o);
  dessinerProjetsRoche(ctx, roche, x, y, l, h, o);
}
