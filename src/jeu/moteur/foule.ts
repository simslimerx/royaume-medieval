import type { Env } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import { GRANDEUR, POSES, RAYON, RAYON_AURA, centreAuSol, dansLeMonde, dessinerAuraJoueur, dessinerPersonne, type OptionsPersonne, type Personne } from '../../rendu/personnages';
import { seTouchent } from './camera';
import { type Lit, peindreDormeur } from './dormeurs';
import { type Atelier3D, Flux, type Surface } from './gl';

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
  signe?: { besoin: 'faim' | 'froid' | 'sommeil' | 'repos'; grave: boolean };
  /** À la solde du joueur, il peut avoir à se plaindre. */
  contrat?: { plainte?: string };
  /** Le marchand tient étal : centre de sa halte. */
  halte?: { x: number; y: number };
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
  /** Hutte où elle dort : les branches la cachent. */
  abri?: string;
  /** Lit où elle dort (`coucher`) ; `x`, `y` et l'angle sont alors ceux du lit. */
  lit?: Lit;
}

interface Attitude {
  case: number;
  /** Angle auquel elle est peinte : la lumière vient toujours du même côté. */
  angle: number;
  vu: number;
  serie: Map<number, Attitude>;
  cle: number;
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
  ombre: number;
  /** Hauteur de l'ombre en plus de la sienne (m). */
  chute: number;
  /** Dans un lit : c'est le lit qui fait l'ombre. */
  couche: boolean;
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
/** Temps de peinture accordé par image quand il y a du monde (ms). */
const BUDGET = 2;
/** Poses de travail : le geste est ample, il lui faut deux fois plus d'images qu'à qui attend. */
const GESTES: ReadonlySet<string> = new Set(['bucheronner', 'piocher', 'becher', 'faucher', 'semer', 'cueillir', 'scier', 'marteler', 'enjamber', 'donner', 'recevoir', 'grimper_echelle', 'monter_piece', 'couvrir_toit', 'clouer_charpente', 'tailler_pierre', 'gacher_torchis', 'maconner', 'pecher_ligne', 'creuser_pelle', 'remblayer', 'arroser', 'poser_collet', 'relever_collet']);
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
/** Sommet : x, y, u, v, hauteur, forces de l'ombre. Comme les forêts. */
const PAS = 7;

export type PartGens = 'ombres' | 'ombre' | 'aurasDedans' | 'aurasDehors' | 'dedans' | 'dehors' | 'fantomeAura' | 'fantome' | 'point' | 'directOmbre' | 'direct';

export class Foule {
  readonly flux: Flux;
  readonly parts: Record<PartGens, [debut: number, nombre: number]> = { ombres: [0, 0], ombre: [0, 0], aurasDedans: [0, 0], aurasDehors: [0, 0], dedans: [0, 0], dehors: [0, 0], fantomeAura: [0, 0], fantome: [0, 0], point: [0, 0], directOmbre: [0, 0], direct: [0, 0] };
  /** Ceux qu'on voit, avec la place à repeindre autour d'eux. */
  vus: readonly Vu[] = [];
  /** Quelqu'un se déplace à l'écran ; ou seulement un geste, une respiration. */
  marche = false;
  /** Force de l'aura du joueur, 0..1 : faible sur un chantier, dont elle cacherait l'ouvrage. */
  lueur = 1;
  private cote: number = COTES[0];
  private debut = 0;
  private nombreux = false;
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
  suivre(gens: readonly Passant[], zone: Boite, echelle: number, ratio: number, temps: number, nuit: number, neige: number, soleil: { dx: number; dy: number }, cache: (g: Passant) => boolean, couverture: (g: Passant) => number = () => 0, seul: (g: Passant) => number = () => -1): void {
    this.marche = this.anime = this.travaille = false;
    const tenus = gens.flatMap((g) => (g.passage === undefined ? [] : [g.passage]));
    if (tenus.length !== this.tenus.size || tenus.some((t) => !this.tenus.has(t))) this.tenus = new Set(tenus);
    if (!gens.length) {
      if (this.vus.length) this.vider();
      return;
    }
    this.image++;
    // Un peu d'élan dans les deux sens : on ne change pas d'allure à chaque passant.
    const n = gens.reduce((s, g) => s + Number(g.x > zone.x0 - 2 && g.x < zone.x1 + 2 && g.y > zone.y0 - 2 && g.y < zone.y1 + 2), 0);
    this.nombreux = n > (this.nombreux ? MONDE - 2 : MONDE);
    this.debut = performance.now();
    this.preparer(echelle * ratio * (this.nombreux ? 0.8 : 1), this.nombreux);
    const vus: Vu[] = [];
    let neuves = 0;
    let empreinte = '';
    const souffle = 0.97 + 0.03 * Math.sin((temps / 4) * TOUR);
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
      vus.push({ id: g.id, x: g.x, y: g.y, angle: angle - attitude.angle, attitude, k: kCorps * kLit, couche: !!g.lit, chute: g.chute ?? 0, aura, interieur: g.lieu !== 'dehors', couvert: g.personne.joueur && g.lieu === 'dehors' ? (g.abri !== undefined || g.dessous ? 1 : couverture(g)) : 0, point, zone: boite, ...this.ombrager(g, g.perche && !point ? 0 : g.personne.joueur || g.lieu !== 'dehors' || g.abri !== undefined || g.lit || g.dessous ? -1 : seul(g)) });
      this.rayonPoint = POINT.rayon / echelle;
      empreinte += `${g.id}:${attitude.case}:${Math.round(vus[vus.length - 1]!.couvert * 8)};`;
      const avant = this.vus.find((v) => v.id === g.id);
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

  /** `cible` : 0 au soleil, 1 à l'ombre, -1 si quelque chose passe devant. */
  private ombrager(g: Passant, cible: number): { direct: boolean; ombre: number } {
    if (cible < 0) {
      this.ombrages.delete(g.id);
      return { direct: false, ombre: 0 };
    }
    const avant = this.ombrages.get(g.id) ?? cible;
    const ombre = Math.abs(cible - avant) < 0.12 ? cible : avant + Math.sign(cible - avant) * 0.12;
    if (ombre !== cible) this.anime = true;
    if (this.ombrages.size > 500) this.ombrages.clear();
    this.ombrages.set(g.id, ombre);
    return { direct: true, ombre };
  }

  private vider(): void {
    this.vus = [];
    this.empreinte = '';
    for (const k of Object.keys(this.parts) as PartGens[]) this.parts[k] = [0, 0];
    this.anime = true;
  }

  private preparer(px: number, monde: boolean): void {
    if (this.surface && monde && this.cote === COTES[0]) {
      this.outils.liberer(this.surface);
      this.surface = null;
      this.cote = COTES[1];
      this.attitudes.clear();
      this.series.clear();
      this.aura = '';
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
    this.attitudes.clear();
    this.series.clear();
    this.aura = '';
  }

  private get colonnes(): number {
    return Math.floor(this.cote / this.taille);
  }

  private attitude(g: Passant, angle: number, permis: () => boolean): Attitude | null {
    const { pose = 'debout', phase = 0, x: _x, y: _y, angle: _a, ...reste } = g.dessin;
    const fiche = POSES[pose];
    const simple = this.nombreux && !g.personne.joueur;
    const directions = simple ? DIRECTIONS / 4 : DIRECTIONS;
    const n = fiche.avance ? (simple ? 8 : 16) : Math.max(6, Math.min(24, Math.round(fiche.duree * (GESTES.has(pose) ? (simple ? 7 : 11) : simple ? 3 : 5))));
    const etape = fiche.unique ? Math.min(n - 1, Math.floor(phase * n)) : Math.floor((((phase % 1) + 1) % 1) * n);
    const direction = ((Math.round((angle / TOUR) * directions) % directions) + directions) % directions;
    let qui = this.numeros.get(g.personne);
    if (qui === undefined) this.numeros.set(g.personne, (qui = this.numero++));
    // La nuit n'allume que la lanterne qu'on porte.
    const options = { ...reste, nuit: reste.lumiere ? reste.nuit : 0 };
    const debut = `${qui}|${pose}|${n}|${JSON.stringify(options)}${g.lit ? JSON.stringify(g.lit) : ''}`;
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
      if (place < 0) {
        const q = proche();
        if (q) this.montrer(q);
        return q;
      }
      a = { case: place, angle: (direction * TOUR) / directions, vu: this.image, serie, cle };
      serie.set(cle, a);
      const o = { ...options, phase: (etape + 0.5) / n };
      this.peindre(place, (c) => {
        if (!g.lit) return dessinerPersonne(c, g.personne, { ...o, pose, x: 0, y: 0, angle: a!.angle });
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
    const total = this.colonnes ** 2;
    if (this.attitudes.size < total - 2) return this.attitudes.size + 2;
    for (const [no, a] of this.attitudes) {
      if (a.vu >= this.image) break;
      this.attitudes.delete(no);
      a.serie.delete(a.cle);
      return a.case;
    }
    return -1;
  }

  private peindre(place: number, dessin: (c: CanvasRenderingContext2D) => void): void {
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

  private composer(): void {
    const f = this.flux;
    f.vider();
    const e = this.taille / this.cote;
    const quad = (place: number, x: number, y: number, angle: number, k: number, haut: number): void => {
      const [c, s] = [Math.cos(angle) * DEMI * k, Math.sin(angle) * DEMI * k];
      const [u, v] = [(place % this.colonnes) * e, Math.floor(place / this.colonnes) * e];
      const p = (a: number, b: number): void => f.ajouter(x + a * c - b * s, y + a * s + b * c, u + ((a + 1) / 2) * e, v + ((b + 1) / 2) * e, haut, 1, 1);
      p(-1, -1); p(1, -1); p(1, 1);
      p(-1, -1); p(1, 1); p(-1, 1);
    };
    const lot = (nom: PartGens, poser: () => void): void => {
      const debut = f.sommets;
      poser();
      this.parts[nom] = [debut, f.sommets - debut];
    };
    const bloc = this.vus.filter((v) => !v.direct);
    const direct = this.vus.filter((v) => v.direct);
    lot('ombres', () => { for (const v of bloc) if (!v.couche) for (const h of TRANCHES) quad(v.attitude.case, v.x, v.y, v.angle, v.k, h * v.k); });
    lot('ombre', () => { for (const v of bloc) if (!v.couche) quad(v.attitude.case, v.x, v.y, v.angle, v.k, TRANCHES[2] * v.k); });
    for (const interieur of [true, false]) {
      const siens = bloc.filter((v) => v.interieur === interieur);
      lot(interieur ? 'aurasDedans' : 'aurasDehors', () => { for (const v of siens) if (v.aura) quad(0, v.aura.x, v.aura.y, 0, v.aura.k, 0); });
      lot(interieur ? 'dedans' : 'dehors', () => { for (const v of siens) quad(v.attitude.case, v.x, v.y, v.angle, v.k, 0); });
    }
    // Par-dessus tout le reste : ce qu'on devine de lui sous un feuillage, et son point quand on recule.
    lot('fantomeAura', () => { for (const v of this.vus) if (v.couvert > 0 && v.aura) quad(0, v.aura.x, v.aura.y, 0, v.aura.k, 0); });
    lot('fantome', () => { for (const v of this.vus) if (v.couvert > 0) quad(v.attitude.case, v.x, v.y, v.angle, v.k, 0); });
    lot('point', () => { for (const v of this.vus) if (v.point > 0) quad(1, v.x, v.y, 0, this.rayonPoint / RAYON, 0); });
    lot('directOmbre', () => { for (const v of direct) quad(v.attitude.case, v.x, v.y, v.angle, v.k, TRANCHES[2] * v.k + v.chute); });
    lot('direct', () => { for (const v of direct) quad(v.attitude.case, v.x, v.y, v.angle, v.k, v.ombre); });
    f.envoyer();
  }

  detruire(): void {
    if (this.surface) this.outils.liberer(this.surface);
    this.surface = null;
  }
}

/** Lueur du personnage du joueur, la nuit : la même que `creerAuraJoueur`. */
export const lueurAura = (v: { x: number; y: number }, _env?: Env): { x: number; y: number; rayon: number; couleur: string; intensite: number } => ({ x: v.x, y: v.y, rayon: RAYON_AURA * 1.25, couleur: '#ffc98a', intensite: 0.85 });
