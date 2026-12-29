import { PERIODE_VISEE } from './diagnostic';
import type { Boite } from '../../rendu/formes';
import type { Atelier3D, Surface } from './gl';

/**
 * La carte est découpée en BLOCS carrés, peints une fois (toutes couches et ombres comprises) puis
 * simplement reposés à chaque image. Déplacer la carte ne coûte que les blocs qui entrent à l'écran ;
 * bouger un meuble ne repeint que le petit rectangle touché ; l'heure qui avance repeint quelques
 * blocs par image, à tour de rôle, avec des écarts plus petits qu'un pixel.
 */

/** Côté d'un bloc en pixels, dont un pixel de bord de chaque côté pour des raccords invisibles. */
export const BLOC = 256;
export const UTILE = BLOC - 2;

export interface Soleil {
  dx: number;
  dy: number;
  force: number;
}

export interface Bloc {
  /** Peint alors qu'une tuile de sol manquait, sous la brume : son fond a peut-être un trou. */
  troue?: boolean;
  i: number;
  j: number;
  s: Surface;
  /** Quand il est apparu (ms). */
  ne: number;
  peint: boolean;
  /** Zone du monde à repeindre ; null si le bloc est à jour. */
  sale: Boite | null;
  /** La retouche fait partie d'un geste ou d'une animation : elle passe avant le reste, d'un seul coup. */
  urgent: boolean;
  soleil: Soleil;
  /** Les couleurs y sont divisées par ce nombre : place laissée au reflet des métaux. */
  gain: number;
  vu: number;
  /** Numéro de sa dernière peinture : tant qu'il ne change pas, ses pixels non plus. */
  tour?: number;
  /** Numéro de la dernière fois où il a été peint en entier, et ses retouches depuis (dans le monde) : ailleurs, ses pixels sont restés les mêmes. */
  plein?: number;
  retouches?: { tour: number; r: Boite }[];
}

export const unir = (a: Boite | null, b: Boite): Boite => (a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : { ...b });

/** Tous les blocs peints à une même échelle. */
export class Jeu {
  readonly blocs = new Map<number, Bloc>();
  /** Côté utile d'un bloc, en mètres. */
  readonly cote: number;

  /** `px` : pixels par mètre des blocs. */
  constructor(readonly px: number) {
    this.cote = UTILE / px;
  }

  static cle(i: number, j: number): number {
    return (i + 4096) * 8192 + (j + 4096);
  }

  lire(i: number, j: number): Bloc | undefined {
    return this.blocs.get(Jeu.cle(i, j));
  }

  /** Cases qui recouvrent une zone, sans sortir de `limite`. */
  cases(zone: Boite, limite: Boite): { i: number; j: number }[] {
    const res: { i: number; j: number }[] = [];
    const c = this.cote;
    const x1 = Math.min(zone.x1, limite.x1);
    const y1 = Math.min(zone.y1, limite.y1);
    for (let j = Math.floor(Math.max(zone.y0, limite.y0) / c); j * c < y1; j++) for (let i = Math.floor(Math.max(zone.x0, limite.x0) / c); i * c < x1; i++) res.push({ i, j });
    return res;
  }

  /** Emprise d'un bloc dans le monde, bord compris. */
  emprise(b: { i: number; j: number }): Boite {
    const e = 1 / this.px;
    return { x0: b.i * this.cote - e, y0: b.j * this.cote - e, x1: (b.i + 1) * this.cote + e, y1: (b.j + 1) * this.cote + e };
  }

  salir(zone: Boite, urgent: boolean): void {
    for (const b of this.blocs.values()) {
      if (!b.peint) continue;
      const e = this.emprise(b);
      if (e.x0 >= zone.x1 || e.x1 <= zone.x0 || e.y0 >= zone.y1 || e.y1 <= zone.y0) continue;
      b.sale = unir(b.sale, { x0: Math.max(e.x0, zone.x0), y0: Math.max(e.y0, zone.y0), x1: Math.min(e.x1, zone.x1), y1: Math.min(e.y1, zone.y1) });
      b.urgent ||= urgent;
    }
  }
}

const croise = (a: Boite, b: Boite): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * Le sol manque-t-il sous la partie VISIBLE de ce bloc ? S'il ne manque qu'à côté de l'écran, on peint sans attendre : un bloc
 * retenu laisse voir l'herbe nue, et la maison qui le traverse paraît tranchée.
 */
export const trousSous = (trous: readonly Boite[], bloc: Boite, zone: Boite): boolean =>
  trous.some((q) => croise(q, zone) && croise({ x0: Math.max(q.x0, zone.x0), y0: Math.max(q.y0, zone.y0), x1: Math.min(q.x1, zone.x1), y1: Math.min(q.y1, zone.y1) }, bloc));

/** Tout ce que couvrent les blocs qui touchent cette zone. */
export const autourDesBlocs = (z: Boite, cote: number): Boite => ({ x0: Math.floor(z.x0 / cote) * cote, y0: Math.floor(z.y0 / cote) * cote, x1: Math.ceil(z.x1 / cote) * cote, y1: Math.ceil(z.y1 / cote) * cote });

/** Réserve de blocs : les textures sont réutilisées, jamais recréées pendant un geste. */
export class Reserve {
  private readonly libres: Surface[] = [];
  nombre = 0;

  constructor(private readonly outils: Atelier3D) {}

  prendre(): Surface {
    const s = this.libres.pop();
    if (s) return s;
    this.nombre++;
    const neuf = this.outils.surface(false);
    this.outils.viser(neuf, BLOC, BLOC);
    return neuf;
  }

  rendre(s: Surface): void {
    this.libres.push(s);
  }

  /** Garde quelques textures d'avance, libère le surplus. */
  alleger(avance = 24): void {
    while (this.libres.length > avance) {
      this.outils.liberer(this.libres.pop()!);
      this.nombre--;
    }
  }

  get octets(): number {
    return this.nombre * BLOC * BLOC * 4;
  }
}

/** Décalage d'ombre visible, en pixels, entre le soleil d'un bloc et celui de maintenant (pour une hauteur de 5 m). */
export const retardSoleil = (a: Soleil, b: Soleil, px: number): number => {
  if (a.force < 0.01 && b.force < 0.01) return 0;
  return Math.hypot(a.dx - b.dx, a.dy - b.dy) * 5 * px * Math.max(0.3, b.force) + Math.abs(a.force - b.force) * 50;
};

/**
 * Nombre de blocs à peindre par image. Le temps de la carte graphique ne se mesure pas ; on observe donc
 * l'écart entre images : tant que le débit tient, on en fait plus ; dès qu'il fléchit, on en fait moins.
 */
export class Cadence {
  private valeur = 5;
  private plein = false;

  get blocs(): number {
    return Math.max(1, Math.round(this.valeur));
  }

  /** `ecart` : durée de l'image précédente, ms ; `peints` : blocs peints pendant cette image ; `periode` : entre deux images de l'écran. */
  noter(ecart: number, peints: number, periode = 0): void {
    const p = Math.max(PERIODE_VISEE, periode);
    if (this.plein && ecart > 0) {
      if (ecart > p * 1.26) this.valeur = Math.max(1, this.valeur * 0.72);
      else if (ecart < p * 1.08) this.valeur = Math.min(40, this.valeur * 1.12 + 0.1);
    }
    this.plein = peints >= this.blocs * 0.8;
  }
}
