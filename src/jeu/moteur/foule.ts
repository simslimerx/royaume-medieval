import type { Env, Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import { GRANDEUR, POSES, RAYON, RAYON_AURA, centreAuSol, dansLeMonde, dessinerAuraJoueur, dessinerPersonne, type OptionsPersonne, type Personne } from '../../rendu/personnages';
import { seTouchent } from './camera';
import { type Lit, peindreDormeur } from './dormeurs';
import { type Atelier3D, Flux, type Surface } from './gl';
import { sommetsEntoures, trianguler } from './triangles';

/**
 * Les gens. Ils bougent à chaque image et ne passent ni par les ouvriers, ni par les blocs : chaque attitude est peinte une fois
 * dans une grande image, à la demande, puis la carte graphique la glisse et la tourne. Le moteur les ajoute à une copie des
 * quelques morceaux de blocs qu'ils traversent (`peindreGens`) : ombres, feuillages, toits et murs passent donc devant eux.
 */

/** Ce que le moteur lit d'une personne (`gens`, src/simulation). */
export interface Passant {
  id: string;
  x: number;
  y: number;
  personne: Personne;
  dessin: OptionsPersonne;
  lieu: 'dehors' | 'halle' | 'dedans';
  maisonId?: string;
  passage?: string;
  signe?: { besoin: 'faim' | 'soif' | 'froid' | 'sommeil' | 'repos'; grave: boolean };
  /** À la solde du joueur, il peut avoir à se plaindre. */
  contrat?: { plainte?: string };
  /** Le marchand tient étal : centre de sa halte. */
  halte?: { x: number; y: number };
  /** Le même centre, sans charrette ni âne : ils ne tenaient nulle part. */
  halteReduite?: { x: number; y: number };
  meubleId?: string;
  /** Au milieu d'un chantier sans toit. */
  chantier?: boolean;
  /** Sur l'échelle, l'échafaudage ou le toit : par-dessus les murs, la charpente et la couverture. */
  perche?: 'echelle' | 'toit' | 'echafaudage';
  hauteur?: number;
  /** De combien son ombre tombe en plus (m) : jusqu'au sol, sauf s'il est debout sur le toit. */
  chute?: number;
  /** Sous sa charpente. */
  dessous?: boolean;
  /** Au fond de la mine : −2 à −5. */
  etage?: number;
  /** À l'échelle d'un puits, plus grande en venant vers nous, plus petite en s'enfonçant (1 par défaut). */
  grandeur?: number;
  /** Hutte où elle dort : les branches la cachent. */
  abri?: string;
  /** Lit où elle dort (`coucher`) ; `x`, `y` et l'angle sont alors ceux du lit. */
  lit?: Lit;
}

/** Une chose animée qui suit les gens : bête, charrette, araire, fil de pêche. Peinte comme eux, sur autant de cases qu'il lui faut. */
export interface Figure {
  id: string;
  x: number;
  y: number;
  angle: number;
  /** Demi-côté (m) du carré, tourné avec elle, où tient tout ce qu'elle peint. */
  demi: number;
  /** Longueur (m) de ce qui s'étire, une corde. Son image d'avant, montrée faute de temps, est alors mise à cette longueur : ses deux bouts restent en place. */
  long?: number;
  /** Cases par côté ; à défaut, assez pour rester nette. */
  cases?: number;
  /** Tout ce qui change son image, sauf sa direction. */
  cle: string;
  /** Hauteurs (m) où l'on répète sa silhouette pour faire l'ombre. */
  hauts: readonly number[];
  /**
   * Rien que son ombre, posée par-dessus l'écran, même dans une autre ombre : hauteur (m) à l'arrière, puis à l'avant. Pour ce qui est
   * déjà dessiné avec sa maison (échelle). L'arrière est contre un mur : si le soleil la jette de ce côté, rien.
   */
  ombre?: readonly [number, number];
  /** Peint autour de (0, 0), avant vers +x. */
  peindre: (ctx: CanvasRenderingContext2D, env: Env) => void;
}

interface Attitude {
  case: number;
  /** Les autres cases d'une figure plus grande qu'une personne. */
  suite?: readonly number[];
  nom: string;
  /** Angle auquel elle est peinte : la lumière vient toujours du même côté. */
  angle: number;
  vu: number;
  serie: Map<number, Attitude>;
  cle: number;
  /** Ce qu'elle peint vraiment de sa case, de -1 à 1 : le reste est vide, et le poser pour rien coûterait trois fois plus que la personne. */
  utile: Boite;
  /** D'une figure : son demi-côté, ses cases par côté et sa longueur quand on l'a peinte. */
  de?: { demi: number; n: number; long?: number };
}
interface Vu {
  id: string;
  x: number;
  y: number;
  angle: number;
  attitude: Attitude;
  /** Agrandi de loin, pour qu'on le retrouve. */
  k: number;
  aura: { x: number; y: number; k: number } | null;
  interieur: boolean;
  /** Part de lui cachée par un feuillage, 0..1 : il se devine alors à travers. */
  couvert: number;
  /** Part du point rouge et or qui le remplace quand on recule, 0..1. */
  point: number;
  zone: Boite;
  /** Rien ne passe devant lui et aucune ombre ne le touche : on le pose tel quel sur l'écran, sans repeindre ce qui l'entoure. */
  direct: boolean;
  /** Dehors, sous un feuillage ou au bord d'un toit : posé sur l'écran lui aussi, mais derrière ce que son bloc montre au-dessus de lui (`Devant`, moteur.ts). */
  derriere: boolean;
  /** Quand il a été placé (ms). */
  le?: number;
  ombre: number;
  /** Hauteur de l'ombre en plus de la sienne (m). */
  chute: number;
  /** Dans un lit : c'est le lit qui fait l'ombre. */
  couche: boolean;
  /** Hauteurs de l'ombre, si ce ne sont pas celles de quelqu'un debout. */
  hauts?: readonly number[];
  /** Figure : demi-côté (m), et cases par côté. */
  figure?: { demi: number; n: number; ombre?: readonly [number, number] };
}

/** Finesses des attitudes (pixels par mètre) : zoomer un peu ne repeint rien. */
const FINESSES = [16, 24, 34, 48, 68, 96, 136] as const;
/** Directions peintes : entre deux, l'image tourne d'un rien. */
const DIRECTIONS = 24;
const TOUR = Math.PI * 2;
/** Un lit déborde de la case d'une personne : il y est peint plus petit, puis agrandi d'autant. */
const agrandiLit = (lit: Lit | undefined): number => (lit ? Math.max(1, Math.hypot(lit.l, lit.h) / 2 / DEMI) : 1);
/** Côté de l'image des attitudes ; elle grandit quand il y a du monde. */
const COTES = [1024, 2048] as const;
/** Au-delà de ce nombre à l'écran, chacun a moins d'attitudes : l'image tourne davantage entre deux directions peintes. */
const MONDE = 5;
/** Une foule : à partir de tant de gens à l'écran, ceux qu'il faut repeindre entre deux couches (dedans, au lit) avancent par petits pas de tant
 * de millisecondes ; qui n'a pas bougé d'un demi-point garde son image un instant ; de loin, tout le monde un peu, chacun à son tour. */
const FOULE = { gens: 30, pas: 90, immobile: 60, loin: 40 } as const;
/** Temps de peinture accordé par image quand il y a du monde (ms). */
const BUDGET = 2;
/** Poses de travail : le geste est ample, il lui faut deux fois plus d'images qu'à qui attend. */
const GESTES: ReadonlySet<string> = new Set(['bucheronner', 'piocher', 'becher', 'faucher', 'semer', 'cueillir', 'scier', 'marteler', 'enjamber', 'donner', 'recevoir', 'grimper_echelle', 'monter_piece', 'couvrir_toit', 'clouer_charpente', 'tailler_pierre', 'gacher_torchis', 'maconner', 'pecher_ligne', 'creuser_pelle', 'remblayer', 'arroser', 'poser_collet', 'relever_collet', 'monter_en_selle', 'cuisiner', 'puiser_riviere']);
/** Demi-côté d'une case (m), et vide autour. */
const DEMI = RAYON * 1.04;
/** Demi-largeur de quelqu'un qui ne manie pas d'outil, charge comprise (m). */
const SERRE = 0.84;
/** Attitudes neuves peintes par image : la première d'une personne passe toujours. */
const NEUVES = 2;
/** De loin, une personne et son aura gardent au moins ces tailles (px CSS, en rayon). */
const CORPS_MIN = 5;
const AURA_MIN = 9;
/** Le point rouge et or du joueur, celui de la vue de très loin : rayon (px CSS), et échelles entre lesquelles il apparaît (px par mètre). */
export const POINT = { rayon: 10, seul: 11, debut: 22 } as const;
/** Peint un point de rayon 1 : lueur, anneau crème, cœur rouge. Les mêmes couleurs que de très loin. */
export const COULEURS_POINT = [[1, '#ffb347', 0.4], [0.7, '#fff0b8', 1], [0.5, '#c8342b', 1]] as const;
/** Hauteurs où l'on répète la silhouette pour faire l'ombre (m) : la même que `ombrePersonne`, sans la repeindre à chaque heure. */
const TRANCHES = [0.12, 0.3, 0.48, 0.6] as const;
/** Opacité de qui travaille sur un toit : assez pâle pour qu'on le sente en l'air, assez net pour qu'on le suive. */
const EN_L_AIR = 0.75;
/** Au plus loin que tombe l'ombre d'une échelle, ou de quelqu'un en hauteur (m). */
export const OMBRE_MAX = { chose: 1.35, personne: 2.2 } as const;
/** Couché par terre, on ne dépasse guère de l'herbe. */
const AU_SOL = [0.06, 0.12, 0.18] as const;
/** Cases par côté d'une figure, au plus ; bord (px) que deux cases voisines se partagent. */
const CASES_FIGURE = 3;
const BORD = 1;
/** Sommet : x, y, u, v, hauteur, forces de l'ombre. Comme les forêts. */
const PAS = 7;

const casesDe = (q: Pick<Figure, 'demi' | 'cases'>): number => q.cases ?? Math.max(1, Math.min(CASES_FIGURE, Math.ceil(q.demi / DEMI - 0.45)));

const TOUTE: Boite = { x0: -1, y0: -1, x1: 1, y1: 1 };
/** Le plus petit rectangle qui contient tout ce qui est peint, plus un point tout autour pour le lissage ; de -1 à 1. */
export function utileDe(pixels: ArrayLike<number>, t: number): Boite {
  let [x0, y0, x1, y1] = [t, t, -1, -1];
  for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) if (pixels[(y * t + x) * 4 + 3]) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    y1 = y;
  }
  if (x1 < 0) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  const borner = (v: number): number => Math.max(-1, Math.min(1, (v / t) * 2 - 1));
  return { x0: borner(x0 - 1), y0: borner(y0 - 1), x1: borner(x1 + 2), y1: borner(y1 + 2) };
}
/** Entre deux couches d'un bloc, ou deviné à travers : lui seul demande encore qu'on repeigne son morceau de carte. */
const entre = (g: Passant): boolean => !!g.personne.joueur || g.lieu !== 'dehors' || g.abri !== undefined || !!g.lit || !!g.dessous;

export type PartGens = 'ombres' | 'ombre' | 'aurasDedans' | 'aurasDehors' | 'dedans' | 'dehors' | 'fantomeAura' | 'fantome' | 'point' | 'directFigures';

export class Foule {
  readonly flux: Flux;
  readonly parts: Record<PartGens, [debut: number, nombre: number]> = { ombres: [0, 0], ombre: [0, 0], aurasDedans: [0, 0], aurasDehors: [0, 0], dedans: [0, 0], dehors: [0, 0], fantomeAura: [0, 0], fantome: [0, 0], point: [0, 0], directFigures: [0, 0] };
  /** Ceux que le moteur pose lui-même sur l'écran, d'un seul trait (`ecrire`) : d'abord ceux qui passent derrière quelque chose, puis les autres. */
  poses: readonly Vu[] = [];
  /** Ceux qu'on voit, avec la place à repeindre autour d'eux. */
  vus: readonly Vu[] = [];
  /** Quelqu'un se déplace à l'écran ; ou seulement un geste, une respiration. */
  marche = false;
  /** Force de l'aura du joueur, 0..1 : faible sur un chantier, dont elle cacherait l'ouvrage. */
  lueur = 1;
  private cote: number = COTES[0];
  private debut = 0;
  private nombreux = false;
  /** Beaucoup de monde à l’écran : voir `FOULE`. */
  dense = false;
  anime = false;
  /** Quelqu'un travaille à l'écran : son geste se suit de plus près. */
  travaille = false;
  /** Portes et portails tenus ouverts en ce moment. */
  tenus: ReadonlySet<string> = new Set();
  /** Change dès que l'image d'une personne change. */
  private empreinte = '';
  private surface: Surface | null = null;
  private readonly toile: CanvasRenderingContext2D;
  private taille = 0;
  private finesse = 0;
  /** Par case, de la plus anciennement montrée à la plus récente. */
  private readonly attitudes = new Map<number, Attitude>();
  /** Les mêmes, par personne, pose et tenue. */
  private readonly series = new Map<string, Map<number, Attitude>>();
  /** Part d'ombre de ceux qu'on pose tels quels : elle passe en douceur de la lumière à l'ombre. */
  private readonly ombrages = new Map<string, number>();
  private readonly numeros = new WeakMap<Personne, number>();
  private numero = 0;
  private image = 0;
  private aura = '';
  /** Ce que les murs laissent voir de son aura, autour de ce point : des tours dans un carré de demi-côté `r`. Null : tout. */
  murer: (p: { x: number; y: number }, r: number) => readonly Vec[][] | null = () => null;
  private rayonPoint = 1;

  constructor(private readonly outils: Atelier3D) {
    this.flux = new Flux(outils.gl, PAS, [4, 3]);
    this.toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  }

  get tex(): WebGLTexture | null {
    return this.surface?.tex ?? null;
  }
  get octets(): number {
    return this.surface ? this.cote ** 2 * 4 : 0;
  }

  /**
   * À chaque image, avant de décider s'il faut redessiner. `cache` : cette personne est-elle sous un toit fermé ?
   * `phase` de l'aura : elle respire en quatre secondes.
   */
  suivre(gens: readonly Passant[], zone: Boite, echelle: number, ratio: number, temps: number, nuit: number, neige: number, soleil: { dx: number; dy: number }, cache: (g: Passant) => boolean, couverture: (g: Passant) => number = () => 0, seul: (g: Passant) => number = () => -1, figures: readonly Figure[] = [], env: Env | null = null): void {
    // `anime` reste levé jusqu'à ce que le moteur ait vraiment montré le changement : l'image où il se produit est parfois sautée.
    this.marche = this.travaille = false;
    const tenus = gens.flatMap((g) => (g.passage === undefined ? [] : [g.passage]));
    if (tenus.length !== this.tenus.size || tenus.some((t) => !this.tenus.has(t))) this.tenus = new Set(tenus);
    if (!gens.length && !figures.length) {
      if (this.vus.length) this.vider();
      return;
    }
    this.image++;
    // Un peu d'élan dans les deux sens : on ne change pas d'allure à chaque passant.
    const n = gens.reduce((s, g) => s + Number(g.x > zone.x0 - 2 && g.x < zone.x1 + 2 && g.y > zone.y0 - 2 && g.y < zone.y1 + 2), 0);
    this.nombreux = n > (this.nombreux ? MONDE - 2 : MONDE);
    this.dense = n > FOULE.gens - (this.dense ? 6 : 0);
    const avants = new Map(this.vus.map((v) => [v.id, v]));
    this.debut = performance.now();
    this.preparer(echelle * ratio * (this.nombreux ? 0.8 : 1), this.nombreux || figures.length > 0);
    const vus: Vu[] = [];
    let neuves = 0;
    let empreinte = '';
    const souffle = 0.97 + 0.03 * Math.sin((temps / 4) * TOUR);
    // Les bêtes d'abord : le cavalier est par-dessus son cheval.
    if (env) for (const q of figures) {
      const r = q.demi * (Math.abs(Math.cos(q.angle)) + Math.abs(Math.sin(q.angle))) + 0.05;
      // Au soir, son ombre s'étirerait en fils : on la garde assez courte pour qu'on la relie à elle.
      const ras = q.ombre ? Math.min(1, OMBRE_MAX.chose / (Math.hypot(soleil.dx, soleil.dy) * Math.max(...q.ombre) + 1e-6)) : 1;
      const haut = Math.max(...(q.ombre ?? [0]), q.hauts[q.hauts.length - 1] ?? 0);
      const [sx, sy] = [soleil.dx * haut, soleil.dy * haut];
      const boite = { x0: q.x - r + Math.min(0, sx), y0: q.y - r + Math.min(0, sy), x1: q.x + r + Math.max(0, sx), y1: q.y + r + Math.max(0, sy) };
      if (q.ombre && soleil.dx * Math.cos(q.angle) + soleil.dy * Math.sin(q.angle) < 0) continue;
      if (q.demi * echelle < CORPS_MIN || !seTouchent(boite, zone)) continue;
      const attitude = this.attitudeDe(q, env, () => performance.now() - this.debut < BUDGET);
      if (!attitude) {
        this.anime = true;
        continue;
      }
      vus.push({ id: q.id, x: q.x, y: q.y, angle: q.angle - attitude.angle, attitude, k: 1, chute: 0, aura: null, interieur: false, couvert: 0, point: 0, zone: boite, direct: !!q.ombre, derriere: false, ombre: 0, couche: false, hauts: q.hauts, figure: { demi: attitude.de!.demi * (q.long && attitude.de!.long ? q.long / attitude.de!.long : 1), n: attitude.de!.n, ...(q.ombre && { ombre: [q.ombre[0] * ras, q.ombre[1] * ras] as const }) } });
      empreinte += `${q.id}:${attitude.case};`;
      const avant = avants.get(q.id);
      if (avant && Math.hypot(avant.x - q.x, avant.y - q.y) * echelle > 0.05) this.marche = true;
      if (!avant) this.anime = true;
    }
    for (const g of gens) {
      const kCorps = Math.max(1, CORPS_MIN / (0.42 * GRANDEUR * echelle));
      const kAura = g.personne.joueur ? Math.max(1, AURA_MIN / (RAYON_AURA * echelle)) : 0;
      const u = Math.max(0, Math.min(1, (POINT.debut - echelle) / (POINT.debut - POINT.seul)));
      const point = g.personne.joueur ? u * u * (3 - 2 * u) : 0;
      const kLit = agrandiLit(g.lit);
      const r = Math.max(g.lit ? DEMI * kLit * kCorps : 0, (g.personne.joueur || GESTES.has(g.dessin.pose ?? '') ? DEMI : SERRE) * kCorps, RAYON_AURA * 1.1 * kAura, point > 0 ? (POINT.rayon * 1.05) / echelle : 0) + 0.05;
      const haut = TRANCHES[3] * kCorps + (g.chute ?? 0);
      const [sx, sy] = [soleil.dx * haut, soleil.dy * haut];
      const boite = { x0: g.x - r + Math.min(0, sx), y0: g.y - r + Math.min(0, sy), x1: g.x + r + Math.max(0, sx), y1: g.y + r + Math.max(0, sy) };
      if (!seTouchent(boite, zone) || cache(g)) continue;
      const angle = g.dessin.angle ?? 0;
      const vuAvant = avants.get(g.id);
      if (this.dense && vuAvant?.le !== undefined && !g.personne.joueur && seTouchent(vuAvant.zone, zone) && this.debut - vuAvant.le < (!vuAvant.direct && !vuAvant.derriere ? FOULE.pas
        : Math.hypot(vuAvant.x - g.x, vuAvant.y - g.y) * echelle * ratio < 0.5 ? FOULE.immobile : this.finesse === FINESSES[0] ? FOULE.loin : 0)) {
        // Chacun son tour : il garde sa place un instant, et son morceau de carte avec lui.
        this.montrer(vuAvant.attitude);
        vus.push(vuAvant);
        empreinte += `${g.id}:${vuAvant.attitude.case}:${Math.round(vuAvant.couvert * 8)};`;
        if (vuAvant.x !== g.x || vuAvant.y !== g.y) this.marche = true;
        continue;
      }
      const attitude = this.attitude(g, angle, () => (this.nombreux ? performance.now() - this.debut < BUDGET : neuves++ < NEUVES));
      if (!attitude) {
        // Trop d'attitudes neuves à la fois : elle paraîtra à l'image suivante.
        this.anime = true;
        continue;
      }
      let aura: Vu['aura'] = null;
      if (kAura) {
        const c = centreAuSol(g.personne, { ...g.dessin, ...(g.lit ? dansLeMonde(g.lit, { x: g.x, y: g.y, angle }) : { x: g.x, y: g.y }) });
        aura = { x: c.x, y: c.y, k: kAura * souffle };
      }
      vus.push({ id: g.id, x: g.x, y: g.y, angle: angle - attitude.angle, attitude, k: kCorps * kLit * (g.grandeur ?? 1), couche: !!g.lit, ...(g.dessin.pose === 'dormir' && { hauts: AU_SOL }), chute: g.chute ?? 0, aura, interieur: g.lieu !== 'dehors', couvert: g.personne.joueur && g.lieu === 'dehors' ? (g.abri !== undefined || g.dessous ? 1 : couverture(g)) : 0, point, zone: g.personne.joueur || g.lit ? boite : this.serrer(boite, g.x, g.y, angle - attitude.angle, kCorps * (g.grandeur ?? 1), attitude.utile, sx, sy), ...this.ombrager(g, g.perche && !point ? 0 : entre(g) ? -1 : seul(g)) });
      this.rayonPoint = POINT.rayon / echelle;
      empreinte += `${g.id}:${attitude.case}:${Math.round(vus[vus.length - 1]!.couvert * 8)};`;
      vus[vus.length - 1]!.le = this.debut;
      const avant = avants.get(g.id);
      if (avant && Math.hypot(avant.x - g.x, avant.y - g.y) * echelle > 0.05) this.marche = true;
      if (!avant) this.anime = true;
      if (GESTES.has(g.dessin.pose ?? '')) this.travaille = true;
    }
    if (empreinte !== this.empreinte) this.anime = true;
    this.empreinte = empreinte;
    this.vus = vus;
    this.lueur = gens.some((g) => g.personne.joueur && g.chantier) ? 0.35 : 1;
    if (vus.some((v) => v.aura)) this.peindreAura(nuit, neige);
    this.composer();
  }

  /** La place que prend vraiment quelqu'un, et son ombre : c'est elle que l'on recompose à chaque pas. */
  private serrer(b: Boite, x: number, y: number, angle: number, k: number, u: Boite, sx: number, sy: number): Boite {
    const [c, s] = [Math.cos(angle) * DEMI * k, Math.sin(angle) * DEMI * k];
    const xs = [u.x0 * c - u.y0 * s, u.x1 * c - u.y0 * s, u.x1 * c - u.y1 * s, u.x0 * c - u.y1 * s];
    const ys = [u.x0 * s + u.y0 * c, u.x1 * s + u.y0 * c, u.x1 * s + u.y1 * c, u.x0 * s + u.y1 * c];
    return { x0: Math.max(b.x0, x + Math.min(...xs) + Math.min(0, sx)), y0: Math.max(b.y0, y + Math.min(...ys) + Math.min(0, sy)), x1: Math.min(b.x1, x + Math.max(...xs) + Math.max(0, sx)), y1: Math.min(b.y1, y + Math.max(...ys) + Math.max(0, sy)) };
  }

  /** `cible` : 0 au soleil, 1 à l'ombre, -1 si quelque chose passe devant. */
  private ombrager(g: Passant, cible: number): { direct: boolean; derriere: boolean; ombre: number } {
    if (cible < 0) {
      this.ombrages.delete(g.id);
      return { direct: false, derriere: !entre(g), ombre: 0 };
    }
    const avant = this.ombrages.get(g.id) ?? cible;
    const ombre = Math.abs(cible - avant) < 0.12 ? cible : avant + Math.sign(cible - avant) * 0.12;
    if (ombre !== cible) this.anime = true;
    if (this.ombrages.size > 500) this.ombrages.clear();
    this.ombrages.set(g.id, ombre);
    return { direct: true, derriere: false, ombre };
  }

  private vider(): void {
    this.vus = this.poses = [];
    this.empreinte = '';
    for (const k of Object.keys(this.parts) as PartGens[]) this.parts[k] = [0, 0];
    this.anime = true;
  }

  private preparer(px: number, monde: boolean): void {
    if (this.surface && monde && this.cote === COTES[0]) {
      this.outils.liberer(this.surface);
      this.surface = null;
      this.cote = COTES[1];
      this.oublier();
    }
    const finesse = FINESSES.find((f) => f >= px * 0.9) ?? FINESSES[FINESSES.length - 1]!;
    if (!this.surface) {
      this.surface = this.outils.surface(false);
      this.outils.viser(this.surface, this.cote, this.cote);
      this.outils.gl.bindFramebuffer(this.outils.gl.FRAMEBUFFER, null);
    }
    if (finesse === this.finesse) return;
    this.finesse = finesse;
    this.taille = Math.ceil((2 * DEMI * finesse) / 8) * 8;
    this.oublier();
  }

  private oublier(): void {
    this.attitudes.clear();
    this.series.clear();
    this.dernieres.clear();
    this.libres = [];
    this.suivante = 2;
    this.aura = '';
  }

  /** L'image d'une figure, peinte d'un seul geste puis coupée en cases ; à défaut de temps, la dernière qu'on ait eue d'elle. */
  private attitudeDe(q: Figure, env: Env, permis: () => boolean): Attitude | null {
    const direction = ((Math.round((q.angle / TOUR) * DIRECTIONS) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
    const nom = `F${q.cle}`;
    let serie = this.series.get(nom);
    let a = serie?.get(direction);
    if (!a) {
      const avant = this.dernieres.get(q.id);
      const reste = avant && this.attitudes.get(avant.case) === avant ? avant : null;
      if (reste && !permis()) {
        this.montrer(reste);
        return reste;
      }
      const n = casesDe(q);
      const cases: number[] = [];
      while (cases.length < n * n) {
        const c = this.place();
        if (c < 0) break;
        cases.push(c);
      }
      if (cases.length < n * n) {
        this.libres.push(...cases);
        if (reste) this.montrer(reste);
        return reste;
      }
      serie = this.series.get(nom);
      if (!serie) this.series.set(nom, (serie = new Map()));
      a = { case: cases[0]!, suite: cases.slice(1), nom, angle: (direction * TOUR) / DIRECTIONS, vu: this.image, serie, cle: direction, utile: TOUTE, de: { demi: q.demi, n, long: q.long } };
      serie.set(direction, a);
      const utile = this.taille - 2 * BORD;
      const cote = n * utile + 2 * BORD;
      const grande = (this.grande ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!);
      if (grande.canvas.width !== cote) grande.canvas.width = grande.canvas.height = cote;
      grande.setTransform(1, 0, 0, 1, 0, 0);
      grande.clearRect(0, 0, cote, cote);
      const k = (n * utile) / 2 / q.demi;
      grande.setTransform(k * Math.cos(a.angle), k * Math.sin(a.angle), -k * Math.sin(a.angle), k * Math.cos(a.angle), cote / 2, cote / 2);
      q.peindre(grande, { ...env, pxParM: k });
      cases.forEach((c, i) => this.peindre(c, (ctx) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(grande.canvas, -(i % n) * utile, -Math.floor(i / n) * utile);
      }));
    }
    this.montrer(a);
    this.dernieres.set(q.id, a);
    return a;
  }
  private grande: CanvasRenderingContext2D | null = null;
  private readonly dernieres = new Map<string, Attitude>();

  private get colonnes(): number {
    return Math.floor(this.cote / this.taille);
  }

  private attitude(g: Passant, angle: number, permis: () => boolean): Attitude | null {
    const { pose = 'debout', phase = 0, x: _x, y: _y, angle: _a, ...reste } = g.dessin;
    const fiche = POSES[pose];
    const simple = this.nombreux && !g.personne.joueur;
    // De loin, chacun ne fait que quelques pixels : la moitié des attitudes suffit, et une ville entière tient en mémoire.
    const loin = simple && this.finesse === FINESSES[0];
    const directions = simple ? DIRECTIONS / 4 : DIRECTIONS;
    const n = fiche.avance ? (loin ? 4 : simple ? 8 : 16) : Math.max(loin ? 4 : 6, Math.min(24, Math.round(fiche.duree * (GESTES.has(pose) ? (loin ? 4 : simple ? 7 : 11) : loin ? 2 : simple ? 3 : 5))));
    const etape = fiche.unique ? Math.min(n - 1, Math.floor(phase * n)) : Math.floor((((phase % 1) + 1) % 1) * n);
    const direction = ((Math.round((angle / TOUR) * directions) % directions) + directions) % directions;
    let qui = this.numeros.get(g.personne);
    if (qui === undefined) this.numeros.set(g.personne, (qui = this.numero++));
    // La nuit n'allume que la lanterne qu'on porte.
    const options = { ...reste, nuit: reste.lumiere ? reste.nuit : 0 };
    const debut = `${qui}|${pose}|${n}|${JSON.stringify(options)}${g.perche === 'toit' ? '|pale' : ''}${g.lit ? JSON.stringify(g.lit) : ''}`;
    let serie = this.series.get(debut);
    if (!serie) this.series.set(debut, (serie = new Map()));
    const cle = etape * 100 + direction;
    let a = serie.get(cle);
    if (!a) {
      // Pas le temps de la peindre maintenant : le même geste vu d'une autre direction, sinon la dernière attitude montrée.
      const proche = (): Attitude | null => {
        for (let k = 1; k < directions; k++) {
          const q = serie.get(etape * 100 + ((direction + (k % 2 ? 1 : -1) * Math.ceil(k / 2) + directions) % directions));
          if (q) return q;
        }
        let mieux: Attitude | null = null;
        for (const q of serie.values()) if (!mieux || q.vu > mieux.vu) mieux = q;
        return mieux;
      };
      const place = permis() || !serie.size ? this.place() : -1;
      // Faire de la place a pu emporter la dernière attitude de cette série.
      if (serie.size === 0) this.series.set(debut, serie);
      if (place < 0) {
        const q = proche();
        if (q) this.montrer(q);
        return q;
      }
      a = { case: place, nom: debut, angle: (direction * TOUR) / directions, vu: this.image, serie, cle, utile: TOUTE };
      serie.set(cle, a);
      const o = { ...options, phase: (etape + 0.5) / n };
      a.utile = this.peindre(place, (c) => {
        if (!g.lit) {
          dessinerPersonne(c, g.personne, { ...o, pose, x: 0, y: 0, angle: a!.angle });
          if (g.perche !== 'toit') return;
          // D'un seul tenant : sinon ses bras se verraient à travers lui.
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.globalCompositeOperation = 'destination-in';
          c.fillStyle = `rgba(0,0,0,${EN_L_AIR})`;
          c.fillRect(0, 0, c.canvas.width, c.canvas.height);
          c.globalCompositeOperation = 'source-over';
          return;
        }
        const k = 1 / agrandiLit(g.lit);
        c.scale(k, k);
        c.rotate(a!.angle);
        peindreDormeur(c, g.personne, g.lit, o);
      });
    }
    this.montrer(a);
    return a;
  }
  /** Remise en queue : les plus anciennes laissent leur place les premières. */
  private montrer(a: Attitude): void {
    a.vu = this.image;
    this.attitudes.delete(a.case);
    this.attitudes.set(a.case, a);
  }

  /** Opacités du joueur deviné sous un feuillage, et de son point. */
  get couvert(): number {
    return Math.max(0, ...this.vus.map((v) => v.couvert));
  }
  get point(): number {
    return Math.max(0, ...this.vus.map((v) => v.point));
  }

  /** Une case libre, au besoin celle de l'attitude oubliée depuis le plus longtemps ; -1 si toutes servent en ce moment. Les deux premières sont à l'aura et au point. */
  private place(): number {
    const libre = this.libres.pop();
    if (libre !== undefined) return libre;
    if (this.suivante < this.colonnes ** 2) return this.suivante++;
    for (const [no, a] of this.attitudes) {
      if (a.vu >= this.image) break;
      this.attitudes.delete(no);
      a.serie.delete(a.cle);
      if (!a.serie.size) this.series.delete(a.nom);
      if (a.suite) this.libres.push(...a.suite);
      return a.case;
    }
    return -1;
  }

  private libres: number[] = [];
  /** Première case jamais servie. */
  private suivante = 2;

  /** Peint une case ; rend ce qui n'y est pas vide. */
  private peindre(place: number, dessin: (c: CanvasRenderingContext2D) => void): Boite {
    const { gl } = this.outils;
    const t = this.taille;
    const c = this.toile.canvas;
    if (c.width !== t) c.width = c.height = t;
    this.toile.setTransform(1, 0, 0, 1, 0, 0);
    this.toile.clearRect(0, 0, t, t);
    const k = t / 2 / DEMI;
    this.toile.setTransform(k, 0, 0, k, t / 2, t / 2);
    dessin(this.toile);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.surface!.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (place % this.colonnes) * t, Math.floor(place / this.colonnes) * t, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    return utileDe(this.toile.getImageData(0, 0, t, t).data, t);
  }

  private peindreAura(nuit: number, neige: number): void {
    const [n, g] = [Math.round(nuit * 8) / 8, Math.round(neige * 4) / 4];
    const cle = `${n}|${g}`;
    if (cle === this.aura) return;
    this.aura = cle;
    this.peindre(0, (c) => dessinerAuraJoueur(c, { nuit: n, neige: g }));
    this.peindre(1, (c) => {
      for (const [r, couleur, a] of COULEURS_POINT) {
        c.globalAlpha = a;
        c.fillStyle = couleur;
        c.beginPath();
        c.arc(0, 0, r * RAYON, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    });
  }

  /** Écrit l'image de quelqu'un, ou la silhouette dont on fait son ombre ; `suite` : ce que porte chaque sommet après sa place et sa hauteur. */
  ecrire(f: Flux, v: Vu, ombre: boolean, suite: readonly number[]): void {
    this.quad(f, v.attitude.case, v.x, v.y, v.angle, v.k, ombre ? (v.hauts ?? TRANCHES)[2]! * v.k + v.chute : v.ombre, suite, v.attitude.utile);
  }
  private quad(f: Flux, place: number, x: number, y: number, angle: number, k: number, haut: number, suite: readonly number[], z: Boite = TOUTE): void {
      const e = this.taille / this.cote;
      const bord = 1 - 1 / this.taille;
      // Un demi-pixel de moins tout autour : la case voisine peut être peinte jusqu'au bord.
      const [c, s] = [Math.cos(angle) * DEMI * k * bord, Math.sin(angle) * DEMI * k * bord];
      const [u, v] = [(place % this.colonnes) * e, Math.floor(place / this.colonnes) * e];
      const p = (a: number, b: number): void => f.ajouter(x + a * c - b * s, y + a * s + b * c, u + ((a * bord + 1) / 2) * e, v + ((b * bord + 1) / 2) * e, haut, ...suite);
      p(z.x0, z.y0); p(z.x1, z.y0); p(z.x1, z.y1);
      p(z.x0, z.y0); p(z.x1, z.y1); p(z.x0, z.y1);
  }

  private composer(): void {
    const f = this.flux;
    f.vider();
    const e = this.taille / this.cote;
    const quad = (place: number, x: number, y: number, angle: number, k: number, haut: number): void => this.quad(f, place, x, y, angle, k, haut, [1, 1]);
    /** Toutes les cases d'une figure, ou l'image d'une personne. `haut` : force de l'ombre portée. */
    const poser = (v: Vu, haut: number): void => {
      if (!v.figure) return quad(v.attitude.case, v.x, v.y, v.angle, v.k, haut);
      const { demi, n, ombre } = v.figure;
      // L'image est déjà tournée : la pente suit l'axe de la chose, pas celui de l'image.
      const [ca, sa] = [Math.cos(v.attitude.angle), Math.sin(v.attitude.angle)];
      const pente = (x: number, y: number): number => (ombre ? ombre[0] + ((ombre[1] - ombre[0]) * (x * ca + y * sa + demi)) / 2 / demi : haut);
      const [c, s] = [Math.cos(v.angle), Math.sin(v.angle)];
      const d = (2 * demi) / n;
      const b = BORD / this.cote;
      [v.attitude.case, ...v.attitude.suite!].forEach((place, i) => {
        const [x0, y0] = [(i % n) * d - demi, Math.floor(i / n) * d - demi];
        const [u, w] = [(place % this.colonnes) * e, Math.floor(place / this.colonnes) * e];
        const p = (a: number, q: number): void => f.ajouter(v.x + (x0 + a * d) * c - (y0 + q * d) * s, v.y + (x0 + a * d) * s + (y0 + q * d) * c, u + b + a * (e - 2 * b), w + b + q * (e - 2 * b), pente(x0 + a * d, y0 + q * d), 1, 1);
        p(0, 0); p(1, 0); p(1, 1);
        p(0, 0); p(1, 1); p(0, 1);
      });
    };
    /** Son aura s'arrête aux murs, comme toute lumière. */
    const aura = ({ x, y, k }: NonNullable<Vu['aura']>): void => {
      const r = DEMI * k * (1 - 1 / this.taille);
      const tours = this.murer({ x, y }, r);
      if (!tours) return quad(0, x, y, 0, k, 0);
      const bord = 1 - 1 / this.taille;
      const u = (v: number): number => ((v * bord + 1) / 2) * e;
      for (const t of tours) {
        const tour = sommetsEntoures(t, [])[0]!.map((q) => q.p);
        for (const abc of trianguler([tour])) for (const [, i] of abc) {
          const q = tour[i]!;
          f.ajouter(q.x, q.y, u((q.x - x) / r), u((q.y - y) / r), 0, 1, 1);
        }
      }
    };
    const lot = (nom: PartGens, poser: () => void): void => {
      const debut = f.sommets;
      poser();
      this.parts[nom] = [debut, f.sommets - debut];
    };
    const bloc = this.vus.filter((v) => !v.direct && !v.derriere);
    this.poses = [...this.vus.filter((v) => v.derriere), ...this.vus.filter((v) => v.direct && !v.figure)];
    lot('ombres', () => { for (const v of bloc) if (!v.couche) for (const h of v.hauts ?? TRANCHES) poser(v, h * v.k); });
    lot('ombre', () => { for (const v of bloc) if (!v.couche) poser(v, (v.hauts ?? TRANCHES)[2]! * v.k); });
    for (const interieur of [true, false]) {
      const siens = bloc.filter((v) => v.interieur === interieur);
      lot(interieur ? 'aurasDedans' : 'aurasDehors', () => { for (const v of siens) if (v.aura) aura(v.aura); });
      lot(interieur ? 'dedans' : 'dehors', () => { for (const v of siens) poser(v, 0); });
    }
    // Par-dessus tout le reste : ce qu'on devine de lui sous un feuillage, et son point quand on recule.
    lot('fantomeAura', () => { for (const v of this.vus) if (v.couvert > 0 && v.aura) quad(0, v.aura.x, v.aura.y, 0, v.aura.k, 0); });
    lot('fantome', () => { for (const v of this.vus) if (v.couvert > 0) quad(v.attitude.case, v.x, v.y, v.angle, v.k, 0); });
    lot('point', () => { for (const v of this.vus) if (v.point > 0) quad(1, v.x, v.y, 0, this.rayonPoint / RAYON, 0); });
    lot('directFigures', () => { for (const v of this.vus) if (v.direct && v.figure) poser(v, 0); });
    f.envoyer();
  }

  detruire(): void {
    if (this.surface) this.outils.liberer(this.surface);
    this.surface = null;
  }
}

/** Lueur du personnage du joueur, la nuit : la même que `creerAuraJoueur`. */
export const lueurAura = (v: { x: number; y: number }, _env?: Env): { x: number; y: number; rayon: number; couleur: string; intensite: number } => ({ x: v.x, y: v.y, rayon: RAYON_AURA * 1.25, couleur: '#ffc98a', intensite: 0.85 });
