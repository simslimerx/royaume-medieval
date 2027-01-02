import type { Climat } from '../carte/contrat';
import type { Vue } from './camera';
import type { Equipe, ImageTuile } from './equipe';
import { NUIT } from './heure';
import { DERNIER_SIMPLE, NIVEAUX, TUILE } from './messages';
import { cleClimat } from './tuiles';

type Ctx = CanvasRenderingContext2D;

interface Tuile {
  image: ImageTuile;
  /** Climat et heure de l'image. */
  etat: string;
  arrivee: number;
  /** Image précédente, le temps du fondu. */
  avant: ImageTuile | null;
  vue: number;
}

/** Fondu d'une image à la suivante, en ms : rien n'apparaît d'un coup. */
const FONDU = 260;
/** Tuiles gardées : quelques écrans de téléphone, environ 80 Mo. */
const GARDE = 320;

const fermer = (i: ImageTuile | null): void => {
  if (i && 'close' in i) i.close();
};

export interface Moment {
  climat: Climat;
  /** Heure des ombres, déjà arrondie. */
  heure: number;
  ouverts: boolean;
}

/** Cercle du village : hors de lui, ouvrir les toits ne change aucune tuile. */
export interface Cercle {
  centre: { x: number; y: number };
  rayon: number;
}

/** Les tuiles : ce qu'il faut peindre, dans quel ordre, et comment montrer au mieux ce qu'on a déjà. */
export class Mosaique {
  private readonly tuiles = new Map<string, Tuile>();
  private readonly enCours = new Set<string>();
  private moment: Moment;
  private saison = '';
  private horloge = 0;
  private jetee = false;
  private relancer: () => void = () => undefined;

  constructor(
    private readonly equipe: Equipe,
    private readonly cote: number,
    private readonly village: Cercle,
    private readonly ratio: number,
    moment: Moment,
    private readonly signaler: (message: string) => void,
    private readonly reveiller: () => void,
  ) {
    this.moment = moment;
    this.saison = cleClimat(moment.climat);
  }

  changer(moment: Moment): void {
    this.moment = moment;
    this.saison = cleClimat(moment.climat);
  }
  /** On change de pays : tout rendre, et ignorer ce qui arrive encore. */
  jeter(): void {
    this.jetee = true;
    for (const t of this.tuiles.values()) {
      fermer(t.image);
      fermer(t.avant);
    }
    this.tuiles.clear();
  }

  private etat(n: number, i: number, j: number): string {
    if (NIVEAUX[n]! <= DERNIER_SIMPLE) return this.moment.heure === NUIT ? `${this.saison}|nuit` : this.saison;
    const c = TUILE / NIVEAUX[n]!;
    const { centre, rayon } = this.village;
    const pres = Math.hypot((i + 0.5) * c - centre.x, (j + 0.5) * c - centre.y) < rayon + c * 0.71 + 8;
    return `${this.saison}|${this.moment.heure}|${pres && this.moment.ouverts ? 'o' : ''}`;
  }
  private niveau(z: number): number {
    const s = z * this.ratio * 0.8;
    const n = NIVEAUX.findIndex((e) => e >= s);
    return n < 0 ? NIVEAUX.length - 1 : n;
  }
  private lire(n: number, i: number, j: number): Tuile | undefined {
    return this.tuiles.get(`${n}/${i}/${j}`);
  }
  private fraiche(n: number, i: number, j: number): boolean {
    return this.lire(n, i, j)?.etat === this.etat(n, i, j);
  }

  /** Cases d'un niveau qui couvrent la vue, agrandie de `marge` cases, du centre vers les bords. */
  private cases(n: number, v: Vue, l: number, h: number, marge = 0): [number, number][] {
    const c = TUILE / NIVEAUX[n]!;
    const max = Math.ceil(this.cote / c) - 1;
    const borne = (k: number): number => Math.max(0, Math.min(max, k));
    const [i0, i1] = [borne(Math.floor((v.x - l / 2 / v.z) / c) - marge), borne(Math.floor((v.x + l / 2 / v.z) / c) + marge)];
    const [j0, j1] = [borne(Math.floor((v.y - h / 2 / v.z) / c) - marge), borne(Math.floor((v.y + h / 2 / v.z) / c) + marge)];
    const r: [number, number][] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) r.push([i, j]);
    const d = ([i, j]: [number, number]): number => Math.hypot((i + 0.5) * c - v.x, (j + 0.5) * c - v.y);
    return r.sort((a, b) => d(a) - d(b));
  }

  /** Tout ce qui est à l'écran est-il peint, au bon moment et à la bonne finesse ? */
  nette(v: Vue, l: number, h: number): boolean {
    const n = this.niveau(v.z);
    return this.cases(n, v, l, h).every(([i, j]) => this.fraiche(n, i, j));
  }

  /** A-t-on au moins une image, même grossière, à montrer partout ? */
  couverte(v: Vue, l: number, h: number): boolean {
    const n = this.niveau(v.z);
    return this.cases(n, v, l, h).every(([i, j]) => Array.from({ length: n + 1 }, (_, d) => this.lire(n - d, i >> d, j >> d)).some(Boolean));
  }

  /** Commande les tuiles qui manquent. `esquisse` : pendant qu'une réglette glisse, un dessin deux fois moins fin suffit. */
  commander(v: Vue, l: number, h: number, esquisse: boolean, repos: boolean): void {
    // Un ouvrier qui finit reçoit la suite aussitôt, sans attendre la prochaine image.
    this.relancer = () => this.commander(v, l, h, esquisse, repos);
    if (this.equipe.surPlace && !repos) return;
    let libres = this.equipe.libres;
    const n = this.niveau(v.z);
    const prendre = (niveau: number, marge: number): void => {
      if (libres <= 0 || niveau < 0 || niveau >= NIVEAUX.length) return;
      for (const [i, j] of this.cases(niveau, v, l, h, marge)) {
        if (libres <= 0) return;
        const cle = `${niveau}/${i}/${j}`;
        if (this.fraiche(niveau, i, j) || this.enCours.has(cle)) continue;
        libres--;
        this.demander(cle, niveau, i, j);
      }
    };
    // D'abord de quoi ne jamais montrer de vide : une vue grossière, très vite faite.
    prendre(Math.max(0, n - 3), 0);
    if (esquisse) return prendre(Math.max(0, n - 1), 0);
    prendre(n, 0);
    if (!repos) return;
    prendre(n, 1);
    prendre(n - 1, 1);
  }

  private demander(cle: string, n: number, i: number, j: number): void {
    const etat = this.etat(n, i, j);
    this.enCours.add(cle);
    this.equipe.peindre({ e: NIVEAUX[n]!, i, j, climat: this.moment.climat, heure: this.moment.heure, gros: this.ratio, ouverts: this.moment.ouverts }).then((image) => {
      this.enCours.delete(cle);
      if (this.jetee) return fermer(image);
      const ancienne = this.tuiles.get(cle);
      fermer(ancienne?.avant ?? null);
      this.tuiles.set(cle, { image, etat, arrivee: performance.now(), avant: ancienne?.image ?? null, vue: this.horloge });
      if (!this.equipe.surPlace) this.relancer();
      this.reveiller();
    }, (e: Error) => {
      this.enCours.delete(cle);
      if (!this.jetee) this.signaler(e.message);
    });
  }

  /**
   * Montre la carte. Chaque case prend la meilleure image disponible : la sienne, sinon un morceau agrandi d'une tuile
   * plus grossière, sinon l'image d'une autre saison. Rend vrai tant qu'un fondu est en cours.
   */
  dessiner(ctx: Ctx, v: Vue, l: number, h: number, t: number): boolean {
    this.horloge++;
    const n = this.niveau(v.z);
    const s = v.z * this.ratio;
    const [ox, oy] = [(l * this.ratio) / 2 - v.x * s, (h * this.ratio) / 2 - v.y * s];
    const c = TUILE / NIVEAUX[n]!;
    let fondu = false;
    // Bords calés sur des pixels entiers, communs aux deux voisines : aucun filet entre deux tuiles.
    const cadre = (cc: number, i: number, j: number): [number, number, number, number] => {
      const [x0, y0] = [Math.round(ox + i * cc * s), Math.round(oy + j * cc * s)];
      return [x0, y0, Math.round(ox + (i + 1) * cc * s) - x0, Math.round(oy + (j + 1) * cc * s) - y0];
    };
    const poser = (de: Tuile, r: readonly [number, number, number, number], sx = 0, sy = 0, sl = TUILE): void => {
      de.vue = this.horloge;
      ctx.drawImage(de.image, sx, sy, sl, sl, r[0], r[1], r[2], r[3]);
    };
    /** Ce qu'on montre en attendant la tuile (i, j). */
    const secours = (i: number, j: number, apparait = false): void => {
      const r = cadre(c, i, j);
      const ancetre = (seulementFraiche: boolean, jusqua: number): boolean => {
        for (let m = n - 1; m >= Math.max(0, n - jusqua); m--) {
          const d = n - m;
          const a = this.lire(m, i >> d, j >> d);
          if (!a || (seulementFraiche && !this.fraiche(m, i >> d, j >> d))) continue;
          const p = TUILE >> d;
          poser(a, r, (i & ((1 << d) - 1)) * p, (j & ((1 << d) - 1)) * p, p);
          return true;
        }
        return false;
      };
      const mienne = apparait ? undefined : this.lire(n, i, j);
      if (!ancetre(true, 2)) {
        if (mienne) return poser(mienne, r);
        if (!ancetre(true, 8) && !ancetre(false, 8)) {
          ctx.fillStyle = (i + j) % 2 ? '#dfcca2' : '#e3d1a9';
          ctx.fillRect(...r);
        }
      }
      // Quand on recule, les tuiles plus fines sont déjà là : elles se posent par-dessus.
      if (n + 1 < NIVEAUX.length) {
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
          const f = this.lire(n + 1, i * 2 + a, j * 2 + b);
          if (f && this.fraiche(n + 1, i * 2 + a, j * 2 + b)) poser(f, cadre(c / 2, i * 2 + a, j * 2 + b));
        }
      }
    };
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    for (const [i, j] of this.cases(n, v, l, h)) {
      const tuile = this.lire(n, i, j);
      if (!tuile || !this.fraiche(n, i, j)) {
        secours(i, j);
        continue;
      }
      const r = cadre(c, i, j);
      const a = Math.max(0, Math.min(1, (t - tuile.arrivee) / FONDU));
      if (a < 1) {
        fondu = true;
        if (tuile.avant) ctx.drawImage(tuile.avant, r[0], r[1], r[2], r[3]);
        else secours(i, j, true);
        ctx.globalAlpha = a;
        poser(tuile, r);
        ctx.globalAlpha = 1;
      } else {
        fermer(tuile.avant);
        tuile.avant = null;
        poser(tuile, r);
      }
    }
    this.oublier();
    return fondu;
  }

  private oublier(): void {
    if (this.tuiles.size <= GARDE) return;
    const vieilles = [...this.tuiles].filter(([, t]) => t.vue < this.horloge).sort((a, b) => a[1].vue - b[1].vue);
    for (const [cle, t] of vieilles.slice(0, this.tuiles.size - GARDE + 20)) {
      fermer(t.image);
      fermer(t.avant);
      this.tuiles.delete(cle);
    }
  }
}
