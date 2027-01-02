import { type Carte, type OptionsTerrain, SOLS } from '../../carte/contrat';
import type { Gue } from '../../carte/gues';
import type { VueRoche } from '../../simulation';
import {
  type FilonVu, type LampeMine, type PuitsMine, type VueEaux, carteTerrassee, clesEauxCreusees, clesRoche, dessinerEauxCreusees, dessinerGues,
  dessinerProjetsRoche, dessinerRocheDehors, dessinerRochePleine, dessinerSousRoche, dessinerTerrain,
} from '../../rendu/terrain';
import { graineTexte, hacher } from '../../rendu/alea';
import { creerCanevas } from '../../rendu/canevas';
import type { Boite } from '../../rendu/formes';

/** Le sol que l'on a creusé (voir `fouilles.ts`), peint dans les tuiles du terrain. À part : l'ouvrier n'a pas besoin de la simulation. */

/** Un étage de la mine, de −1 à −5, tel qu'on le regarde. */
export interface EtageMontre {
  n: number;
  roche: VueRoche;
  filons: readonly FilonVu[];
  lampes: readonly LampeMine[];
  puits: readonly PuitsMine[];
  /** Celui d'au-dessus, deviné en très pâle ; aucun à −1. */
  dessus: { n: number; roche: VueRoche; puits: readonly PuitsMine[] } | null;
}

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
  /** Étage regardé. Absent : la surface. */
  etage?: EtageMontre;
}

const MONTAGNE = SOLS.indexOf('montagne');
/** Au plus profond de l'année ou au cœur de l'été, une tuile entourée d'autant de roche est la même. */
const LOIN_DU_JOUR = 3;
/** Ce qui reste du pays, dehors, quand on regarde au fond : 0 rien, 1 tout. */
const DEHORS_AU_FOND = 0.26;

/** Cases que la roche couvre à cet étage. Au premier, une carrière est à ciel ouvert ; plus bas, on passe dessous. */
export const enRoche = (carte: Carte, f: Fouilles, x: number, y: number): boolean => {
  if (x < 0 || y < 0 || x >= carte.cote || y >= carte.cote || carte.sols[y * carte.cote + x] !== MONTAGNE) return false;
  const l = f.etage?.n === -1 ? f.roche?.carriere?.lignes[y] : undefined;
  if (l) for (let k = 0; k < l.length; k += 2) if (x >= l[k]! && x < l[k + 1]!) return false;
  return true;
};
/** Ce rectangle est-il tout entier sous la montagne, tout entier dehors, ou à cheval ? */
function natureDe(carte: Carte, f: Fouilles, r: Boite, marge: number): 'roche' | 'dehors' | 'bord' {
  let [roche, dehors] = [false, false];
  for (let y = Math.floor(r.y0 - marge); y < r.y1 + marge; y++) for (let x = Math.floor(r.x0 - marge); x < r.x1 + marge; x++) {
    if (enRoche(carte, f, x, y)) roche = true;
    else dehors = true;
    if (roche && dehors) return 'bord';
  }
  return roche ? 'roche' : 'dehors';
}
/** Une tuile dont la clé commence ainsi ne montre que la roche et ses galeries : la même toute l'année. */
export const SANS_SAISON = '|S';

/** Ce qui décide du dessin dans une tuile ; vide : rien n'y est creusé, c'est la tuile d'origine. */
export function cleFouilles(carte: Carte, f: Fouilles, r: Boite, simplifie: boolean): string {
  // De loin, les traits sont épaissis : ils débordent chez les voisines.
  const m = simplifie ? 6 : 1;
  const et = simplifie ? undefined : f.etage;
  const z = [r.x0 - m, r.y0 - m, r.x1 - r.x0 + 2 * m, r.y1 - r.y0 + 2 * m] as const;
  let etage = '';
  if (et) {
    const nature = natureDe(carte, f, r, LOIN_DU_JOUR);
    const c = clesRoche(carte, et.roche, et.filons, ...z, { etage: et.n, lampes: et.lampes, puits: et.puits });
    const dessus = et.dessus && clesRoche(carte, et.dessus.roche, [], ...z, { etage: et.dessus.n, puits: et.dessus.puits, estompe: true }).dessous;
    // Loin de la montagne, le premier étage ne change rien au pays, et tous ceux du fond le cachent de même.
    etage = nature === 'dehors' ? (et.n === -1 ? '' : '|N') : `|N${et.n}|${c.dessous}|${c.projets}|${dessus ?? ''}`;
    if (nature === 'roche') return `${SANS_SAISON}${graineTexte(etage)}.${etage.length}`;
  }
  const eaux = f.eaux ? clesEauxCreusees(carte, f.eaux, ...z) : '';
  const roche = f.roche ? clesRoche(carte, f.roche, f.filons, ...z) : null;
  const dessous = roche && f.ouvert && !simplifie && !et ? roche.dessous : '';
  const projets = et ? '' : (roche?.projets ?? '');
  if (!eaux && !roche?.dehors && !projets && !dessous && !etage) return '';
  const cle = `${eaux}|${roche?.dehors ?? ''}|${projets}|${dessous}${etage}`;
  return `|F${graineTexte(cle)}.${cle.length}`;
}

/**
 * Le terrain d'un rectangle, avec ses gués et ce qu'on y a creusé. Origine du contexte au coin (x, y), en mètres. Si l'on regarde un
 * étage de la mine, `peindreEtage` vient ensuite, par-dessus les sols peints.
 */
export function peindreTerrain(ctx: CanvasRenderingContext2D, carte: Carte, gues: readonly Gue[], x: number, y: number, l: number, h: number, options: OptionsTerrain, f: Fouilles | null = null): void {
  const { eaux, roche } = f ?? { eaux: null, roche: null };
  const etage = !!f?.etage && !options.simplifie;
  // La roche cachera tout.
  if (etage && natureDe(carte, f!, { x0: x, y0: y, x1: x + l, y1: y + h }, 1) === 'roche') return;
  // De près, la carte elle-même est retouchée : le canal a l'eau et les berges des rivières. De loin, des traits par-dessus.
  dessinerTerrain(ctx, eaux && !options.simplifie ? carteTerrassee(carte, eaux) : carte, x, y, l, h, options);
  if (eaux) dessinerEauxCreusees(ctx, carte, eaux, x, y, l, h, { ...options, ...(!options.simplifie && { terrain: false }) });
  // La carte d'origine : un gué reste où il était.
  dessinerGues(ctx, carte, gues, x, y, l, h, options);
  if (!roche) return;
  const o = { ...options, filons: f!.filons };
  dessinerRocheDehors(ctx, carte, roche, x, y, l, h, o);
  if (etage) return;
  if (f!.ouvert && !options.simplifie) dessinerSousRoche(ctx, carte, roche, x, y, l, h, o);
  dessinerProjetsRoche(ctx, roche, x, y, l, h, o);
}

/** Le contour de la roche : un éboulis de cases rondes, fixé au monde, donc sans couture d'une tuile à l'autre. */
function contourDeRoche(carte: Carte, f: Fouilles, x: number, y: number, l: number, h: number): Path2D {
  const c = new Path2D();
  for (let j = Math.floor(y) - 2; j < y + h + 2; j++) for (let i = Math.floor(x) - 2; i < x + l + 2; i++) {
    if (!enRoche(carte, f, i, j)) continue;
    if ([-1, 0, 1].every((b) => [-1, 0, 1].every((a) => enRoche(carte, f, i + a, j + b)))) {
      c.rect(i - 0.02, j - 0.02, 1.04, 1.04);
      continue;
    }
    // Vers les cases voisines, plein : aucun jour entre deux.
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const [u, v] = [enRoche(carte, f, i + a, j), enRoche(carte, f, i, j + b)];
      if (u) c.rect(i + Math.min(0.5, 0.5 + a * 0.52), j + Math.min(0.5, 0.5 + b * 0.4), 0.52, 0.4);
      if (v) c.rect(i + Math.min(0.5, 0.5 + a * 0.4), j + Math.min(0.5, 0.5 + b * 0.52), 0.4, 0.52);
      if (u && v) c.rect(i + Math.min(0.5, 0.5 + a * 0.52), j + Math.min(0.5, 0.5 + b * 0.52), 0.52, 0.52);
    }
    const n = 11;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + hacher(i, j, 5);
      const r = 0.62 + 0.24 * hacher(i, j, k);
      c[k ? 'lineTo' : 'moveTo'](i + 0.5 + Math.cos(a) * r, j + 0.5 + Math.sin(a) * r);
    }
    c.closePath();
  }
  return c;
}

/** L'étage d'au-dessus, à peine visible. De près, il se peint deux fois moins fin puis s'agrandit : si pâle, on ne le voit pas, et il coûte quatre fois moins. */
function estomper(ctx: CanvasRenderingContext2D, carte: Carte, et: NonNullable<EtageMontre['dessus']>, x: number, y: number, l: number, h: number, options: OptionsTerrain): void {
  const pres = (c: { x: number; y: number }): boolean => c.x > x - 3 && c.x < x + l + 2 && c.y > y - 3 && c.y < y + h + 2;
  if (!et.roche.galeries.some(pres) && !et.roche.demeures.some((d) => d.cases.some(pres))) return;
  const peindre = (c: CanvasRenderingContext2D, a: number, b: number, w: number, k: number, echelle: number): void =>
    dessinerSousRoche(c, carte, et.roche, a, b, w, k, { ...options, echelle, filons: [], etage: et.n, puits: et.puits, estompe: true });
  if (options.echelle < 32) return peindre(ctx, x, y, l, h, options.echelle);
  const e = options.echelle / 2;
  // Un peu plus large que la place, car agrandie son bord manquerait ; et calée sur ses propres pixels, sinon `poserImage` ramasse, au bord
  // du creux, une ligne de l'image précédente.
  const [X, Y] = [(Math.floor(x * e) - 2) / e, (Math.floor(y * e) - 2) / e];
  const [L, H] = [Math.ceil((x + l - X) * e) + 2, Math.ceil((y + h - Y) * e) + 2];
  const petit = creerCanevas(L, H).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  petit.setTransform(e, 0, 0, e, 0, 0);
  peindre(petit, X, Y, L / e, H / e, e);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(petit.canvas, X - x, Y - y, L / e, H / e);
  ctx.restore();
}

/**
 * L'étage regardé : la roche pleine, noire ; celui d'au-dessus, à peine visible ; puis le sien. Dehors, le premier étage laisse voir le
 * pays, où débouche la mine ; plus bas, on ne fait plus que le deviner, pour s'y retrouver. Même repère que `peindreTerrain`.
 */
export function peindreEtage(ctx: CanvasRenderingContext2D, carte: Carte, f: Fouilles, x: number, y: number, l: number, h: number, options: OptionsTerrain): void {
  const et = f.etage;
  if (!et || options.simplifie) return;
  const { echelle } = options;
  const nature = natureDe(carte, f, { x0: x, y0: y, x1: x + l, y1: y + h }, 1);
  if (nature !== 'roche' && et.n < -1) {
    ctx.fillStyle = `rgba(9,8,16,${1 - DEHORS_AU_FOND})`;
    ctx.fillRect(0, 0, l, h);
  }
  if (nature === 'dehors') return;
  ctx.save();
  if (nature === 'bord') {
    ctx.translate(-x, -y);
    const contour = contourDeRoche(carte, f, x, y, l, h);
    // Le pied de la montagne, dans l'ombre ; puis sa tranche, comme une croûte.
    ctx.lineJoin = 'round';
    for (const [couleur, e] of [['rgba(16,11,18,0.3)', 1.1], ['#1c1214', 0.44], ['#3b2a28', 0.3]] as const) {
      ctx.strokeStyle = couleur;
      ctx.lineWidth = e;
      ctx.stroke(contour);
    }
    ctx.clip(contour);
    ctx.translate(x, y);
  }
  dessinerRochePleine(ctx, x, y, l, h, { echelle, etage: et.n });
  ctx.restore();
  if (et.dessus) estomper(ctx, carte, et.dessus, x, y, l, h, options);
  // Seules les lampes proches : chacune cherche les cases qu'elle éclaire.
  const pres = (p: { x: number; y: number }): boolean => p.x > x - 4 && p.x < x + l + 4 && p.y > y - 4 && p.y < y + h + 4;
  dessinerSousRoche(ctx, carte, et.roche, x, y, l, h, { ...options, filons: et.filons, etage: et.n, lampes: et.lampes.filter(pres), puits: et.puits.filter(pres) });
  dessinerProjetsRoche(ctx, et.roche, x, y, l, h, options);
}
