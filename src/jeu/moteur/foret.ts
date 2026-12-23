import { COTE_BLOC_SAUVAGES, type Sauvage } from '../../carte/contrat';
import type { Boite } from '../../rendu/formes';
import type { Masque } from '../contrat';
import type { Fiche, Partie } from './atelier';
import type { Cran } from './climat';
import type { Atelier3D, Image, Surface } from './gl';
import { poseForet, saisonner } from './sujets';

/**
 * Vue d'un peu haut, une forêt compte des milliers d'arbres. Ils partagent quelques dizaines de dessins : on les range
 * dans une seule grande image (l'atlas), et chaque bloc de 32 m devient un paquet de sommets que la carte graphique
 * pose d'un seul geste, ombres comprises. De près, les arbres redeviennent des objets comme les autres.
 */

/** Au-delà de ce palier (pixels par mètre), les arbres sont dessinés un par un, à leur pleine finesse. */
export const PALIER_FORET = 32;
const LARGEUR = 2048;
/** Sommet : x, y, u, v, hauteur. */
const PAS = 5;
/** Tranches de silhouette empilées pour faire l'ombre d'un arbre. */
const TRANCHES = 5;

interface Morceau {
  b: Boite;
  u: Boite;
  haut: boolean;
}
interface Espece {
  morceaux: Morceau[];
  /** `plein` : taille de la silhouette dans l'ombre ; des branches nues n'en font qu'une mince. */
  ombre: { bas: number; haut: number; pointe: number; plein: number };
}

/** Rayon d'un maillage d'ombre en haut et en bas : un sapin finit en pointe, un rocher non. */
export function pointeDe(sommets: ArrayLike<number>, haut: number): number {
  let [bas, sommet] = [0, 0];
  for (let i = 0; i < sommets.length; i += 3) {
    const r = Math.hypot(sommets[i]!, sommets[i + 1]!);
    const h = sommets[i + 2]!;
    if (h < haut * 0.45) bas = Math.max(bas, r);
    if (h > haut * 0.85) sommet = Math.max(sommet, r);
  }
  return bas > 0 ? Math.max(0, Math.min(0.92, 1 - sommet / bas)) : 0.3;
}

/** Part du disque d'un arbre que son ombre remplit, ramenée à une taille : 1 pour un sapin, bien moins pour un chêne nu. */
export function densiteOmbre(sommets: ArrayLike<number>): number {
  let [aire, r] = [0, 0];
  for (let i = 0; i + 8 < sommets.length; i += 9) {
    const [ax, ay, bx, by, cx, cy] = [sommets[i]!, sommets[i + 1]!, sommets[i + 3]!, sommets[i + 4]!, sommets[i + 6]!, sommets[i + 7]!];
    aire += Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    r = Math.max(r, Math.hypot(ax, ay), Math.hypot(bx, by), Math.hypot(cx, cy));
  }
  const part = r > 0 ? aire / (Math.PI * r * r) : 1;
  return part > 0.55 ? 1 : Math.max(0.3, Math.sqrt(part));
}

function ombreDe(f: Fiche): Espece['ombre'] {
  const o = { bas: 0, haut: 0, pointe: 0, plein: 1 };
  for (const { maillage, tampons } of f.ombres) {
    for (const t of tampons) if (t.haut > o.haut) Object.assign(o, { bas: t.bas, haut: t.haut, pointe: t.pointe, plein: 1 });
    if (maillage && maillage.hauteurMax > o.haut) Object.assign(o, { bas: maillage.hauteurMax > 1.5 ? maillage.hauteurMax * 0.15 : 0, haut: maillage.hauteurMax, pointe: pointeDe(maillage.sommets, maillage.hauteurMax), plein: densiteOmbre(maillage.sommets) });
  }
  return o;
}

/** De quoi lire un dessin : sa fiche et ses images, ou null (il est alors demandé). */
export type Obtenir = (cle: string, sauvage: Sauvage, palier: number, climat: Cran) => { fiche: Fiche; images: Map<Partie, Image> } | null;

class Atlas {
  readonly especes = new Map<string, Espece>();
  readonly surface: Surface;
  plein = false;
  private x = 2;
  private y = 2;
  private ligne = 0;

  constructor(
    private readonly outils: Atelier3D,
    readonly cle: string,
    readonly palier: number,
    readonly climat: Cran,
    readonly hauteur: number,
  ) {
    this.surface = outils.surface(false);
    outils.viser(this.surface, LARGEUR, hauteur);
    const { gl } = outils;
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Recopie un dessin dans l'atlas. */
  ajouter(nom: string, d: { fiche: Fiche; images: Map<Partie, Image> }): void {
    const { gl } = this.outils;
    const morceaux: Morceau[] = [];
    for (const [p, i] of d.images) {
      if (this.x + i.l + 2 > LARGEUR) {
        this.x = 2;
        this.y += this.ligne + 2;
        this.ligne = 0;
      }
      if (this.y + i.h + 2 > this.hauteur || i.l + 4 > LARGEUR) {
        this.plein = true;
        return;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.outils.copieur);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, i.tex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.surface.tex);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, 0, 0, i.l, i.h);
      const { b, k } = { b: p.boite, k: p.palierBase };
      morceaux.push({
        b: { x0: b.x0, y0: b.y0, x1: b.x0 + i.l / k, y1: b.y0 + i.h / k },
        u: { x0: this.x / LARGEUR, y0: this.y / this.hauteur, x1: (this.x + i.l) / LARGEUR, y1: (this.y + i.h) / this.hauteur },
        haut: p.couche === 'exterieurHaut',
      });
      this.x += i.l + 2;
      this.ligne = Math.max(this.ligne, i.h);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.especes.set(nom, { morceaux, ombre: ombreDe(d.fiche) });
  }
}

export interface BlocForet {
  cle: number;
  /** Emprise des feuillages, puis hauteur du plus grand arbre (pour l'ombre). */
  boite: Boite;
  hauteur: number;
  /** Change dès que son dessin change. */
  version: number;
  vao: WebGLVertexArrayObject;
  tampon: WebGLBuffer;
  ombres: number;
  bas: number;
  hauts: number;
  tex: WebGLTexture;
  liste: readonly Sauvage[];
  /** De quoi savoir s'il faut le refaire. */
  de: readonly Sauvage[];
  decouvert: Masque;
  atlas: Atlas | null;
  especes: number;
  manque: boolean;
  vu: number;
}

export class Foret {
  private courant: Atlas | null = null;
  private futur: Atlas | null = null;
  /** Atlas du prochain climat, prêt à prendre la place de l'actuel. */
  private saison: Atlas | null = null;
  readonly blocs = new Map<number, BlocForet>();
  private versions = 0;
  private image = 0;

  constructor(
    private readonly outils: Atelier3D,
    private readonly obtenir: Obtenir,
  ) {}

  get octets(): number {
    return [this.courant, this.futur, this.saison].reduce((s, a) => s + (a ? LARGEUR * a.hauteur * 4 : 0), 0);
  }

  private liberer(a: Atlas | null): void {
    if (a) this.outils.liberer(a.surface);
  }

  private neuf(palier: number, climat: Cran, hauteur?: number): Atlas {
    return new Atlas(this.outils, `${palier}|${climat.cle}`, palier, climat, hauteur ?? (palier <= 11 ? 512 : palier <= 16 ? 1024 : 2048));
  }

  /** Range dans l'atlas ce qui est arrivé. Vrai si rien ne manque. */
  private remplir(a: Atlas, besoins: ReadonlyMap<string, Sauvage>): boolean {
    let complet = true;
    for (const [nom, s] of besoins) {
      if (a.especes.has(nom)) continue;
      const d = this.obtenir(nom, s, a.palier, a.climat);
      if (d && !a.plein) a.ajouter(nom, d);
      if (!a.especes.has(nom)) complet = false;
    }
    return complet;
  }

  /** Dessins nécessaires à des blocs, au nom sans climat ni palier. */
  private besoins(listes: Iterable<readonly Sauvage[]>): Map<string, Sauvage> {
    const m = new Map<string, Sauvage>();
    for (const l of listes) for (const s of l) {
      const { cle } = poseForet(s);
      if (!m.has(cle)) m.set(cle, s);
    }
    return m;
  }

  /** Prépare les dessins du climat suivant sans rien montrer. Vrai quand tout est là. */
  preparerSaison(climat: Cran): boolean {
    const a = this.courant;
    if (!a) return true;
    const cle = `${a.palier}|${climat.cle}`;
    if (this.saison?.cle !== cle) {
      this.liberer(this.saison);
      this.saison = this.neuf(a.palier, climat, a.hauteur);
    }
    const besoins = this.besoins([...this.blocs.values()].filter((b) => b.vu === this.image).map((b) => b.liste));
    const complet = this.remplir(this.saison, besoins);
    if (this.saison.plein) {
      const h = Math.min(4096, this.saison.hauteur * 2);
      if (h > this.saison.hauteur) {
        this.liberer(this.saison);
        this.saison = this.neuf(a.palier, climat, h);
      }
      return h === this.saison.hauteur && complet;
    }
    return complet;
  }

  /** Le climat préparé devient celui qu'on montre. */
  adopterSaison(): void {
    if (!this.saison) return;
    this.liberer(this.courant);
    this.courant = this.saison;
    this.saison = null;
  }

  /** Met à jour les blocs de la scène. Renvoie vrai si tous les dessins voulus sont en place. */
  monter(voulus: readonly { bx: number; by: number; sauvages: readonly Sauvage[] }[], decouvert: Masque, estVu: (s: Sauvage) => boolean, palier: number, climat: Cran): boolean {
    this.image++;
    const listes = voulus.map(({ bx, by, sauvages }) => {
      const cle = by * 4096 + bx;
      let b = this.blocs.get(cle);
      if (!b) this.blocs.set(cle, (b = this.creer(cle, bx, by, decouvert)));
      if (b.de !== sauvages || b.decouvert !== decouvert) {
        const liste = sauvages.filter(estVu);
        if (liste.length !== b.liste.length || b.de !== sauvages) {
          b.liste = liste;
          b.atlas = null;
        }
        b.de = sauvages;
        b.decouvert = decouvert;
      }
      b.vu = this.image;
      return b;
    });
    const besoins = this.besoins(listes.map((b) => b.liste));
    const cle = `${palier}|${climat.cle}`;
    this.courant ??= this.neuf(palier, climat);
    let complet = this.courant.cle === cle && this.remplir(this.courant, besoins);
    if (this.courant.cle !== cle || this.courant.plein) {
      const hauteur = this.courant.cle === cle ? Math.min(4096, this.courant.hauteur * 2) : undefined;
      if (this.futur && (this.futur.cle !== cle || this.futur.plein)) {
        const h = this.futur.cle === cle ? Math.min(4096, this.futur.hauteur * 2) : hauteur;
        this.liberer(this.futur);
        this.futur = this.neuf(palier, climat, h);
      }
      this.futur ??= this.neuf(palier, climat, hauteur);
      if (this.remplir(this.futur, besoins)) {
        this.liberer(this.courant);
        this.courant = this.futur;
        this.futur = null;
        complet = true;
      }
    } else if (this.futur) {
      this.liberer(this.futur);
      this.futur = null;
    }
    for (const b of listes) if (b.atlas !== this.courant || (b.manque && b.especes !== this.courant.especes.size)) this.composer(b, this.courant);
    return complet;
  }

  private creer(cle: number, bx: number, by: number, decouvert: Masque): BlocForet {
    const { gl } = this.outils;
    const c = COTE_BLOC_SAUVAGES;
    const vao = gl.createVertexArray();
    const tampon = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, PAS * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, PAS * 4, 16);
    gl.bindVertexArray(null);
    return { cle, boite: { x0: bx * c, y0: by * c, x1: (bx + 1) * c, y1: (by + 1) * c }, hauteur: 0, version: 0, vao, tampon, ombres: 0, bas: 0, hauts: 0, tex: 0 as unknown as WebGLTexture, liste: [], de: [], decouvert, atlas: null, especes: 0, manque: false, vu: 0 };
  }

  private composer(b: BlocForet, a: Atlas): void {
    const { gl } = this.outils;
    const [ombres, bas, hauts]: [number[], number[], number[]] = [[], [], []];
    const coller = (v: number[], x: number, y: number, k: number, m: Morceau, h: number): void => {
      const { b: q, u } = m;
      const [x0, y0, x1, y1] = [x + q.x0 * k, y + q.y0 * k, x + q.x1 * k, y + q.y1 * k];
      v.push(x0, y0, u.x0, u.y0, h, x1, y0, u.x1, u.y0, h, x1, y1, u.x1, u.y1, h, x0, y0, u.x0, u.y0, h, x1, y1, u.x1, u.y1, h, x0, y1, u.x0, u.y1, h);
    };
    const boite = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    b.manque = false;
    b.hauteur = 0;
    for (const s of [...b.liste].sort((p, q) => p.y - q.y)) {
      const pose = poseForet(s);
      const e = a.especes.get(pose.cle);
      if (!e) {
        b.manque = true;
        continue;
      }
      const k = pose.taille!;
      const arbre = e.morceaux.some((m) => m.haut);
      for (const m of e.morceaux) {
        coller(m.haut ? hauts : bas, s.x, s.y, k, m, 0);
        boite.x0 = Math.min(boite.x0, s.x + m.b.x0 * k);
        boite.y0 = Math.min(boite.y0, s.y + m.b.y0 * k);
        boite.x1 = Math.max(boite.x1, s.x + m.b.x1 * k);
        boite.y1 = Math.max(boite.y1, s.y + m.b.y1 * k);
        const o = e.ombre;
        if (!o.haut) continue;
        const tronc = arbre && !m.haut;
        const [de, vers] = tronc ? [0, o.bas] : [o.bas, o.haut];
        const n = tronc ? 1 : o.haut * k > 1.2 ? TRANCHES : 2;
        for (let i = tronc ? 1 : 0; i <= n; i++) {
          const q = i / n;
          coller(ombres, s.x, s.y, k * (tronc ? 1 : (m.haut ? o.plein : 1) * (1 - o.pointe * q * q)), m, (de + (vers - de) * q) * k);
        }
        b.hauteur = Math.max(b.hauteur, o.haut * k);
      }
    }
    if (boite.x1 > boite.x0) b.boite = boite;
    [b.ombres, b.bas, b.hauts] = [ombres.length / PAS, bas.length / PAS, hauts.length / PAS];
    gl.bindBuffer(gl.ARRAY_BUFFER, b.tampon);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...ombres, ...bas, ...hauts]), gl.STATIC_DRAW);
    b.tex = a.surface.tex;
    b.atlas = a;
    b.especes = a.especes.size;
    b.version = ++this.versions;
  }

  /** Oublie les blocs que `garder` ne retient pas. */
  balayer(garder: ReadonlySet<number>): void {
    const { gl } = this.outils;
    for (const [cle, b] of this.blocs) {
      if (garder.has(cle) || this.image - b.vu < 40) continue;
      gl.deleteVertexArray(b.vao);
      gl.deleteBuffer(b.tampon);
      this.blocs.delete(cle);
    }
  }
}

export const cleForet = (s: Sauvage, palier: number, climat: Cran): string => `${saisonner(poseForet(s), climat).cle}@${palier}`;
