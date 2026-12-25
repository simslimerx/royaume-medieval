import { COTE_BLOC_SAUVAGES, type Sauvage } from '../../carte/contrat';
import type { Boite } from '../../rendu/formes';
import type { Masque } from '../contrat';
import type { Fiche, Partie } from './atelier';
import { unir } from './blocs';
import { seTouchent } from './camera';
import type { Etape } from './etapes';
import type { Atelier3D, Image, Surface } from './gl';
import { angleDe, poseSauvage, saisonner } from './sujets';

/**
 * Vue d'un peu haut, une forêt compte des milliers d'arbres. Ils partagent quelques dizaines de dessins : on les range
 * dans une seule grande image (l'atlas), et chaque bloc de 32 m devient un paquet de sommets que la carte graphique
 * pose d'un seul geste, ombres comprises. De près, les arbres redeviennent des objets comme les autres.
 */

/** Au-delà de ce palier (pixels par mètre), les arbres sont dessinés un par un, à leur pleine finesse. */
export const PALIER_FORET = 32;
const LARGEUR = 2048;
/** Vide entre deux dessins : les réductions de l'atlas ne débordent pas sur le voisin. */
const ECART = 8;
/** Réductions gardées : jusqu'au seizième. */
const NIVEAUX = 4;
/** Pixels recopiés au plus d'un coup : le reste attend l'image suivante. */
const BUDGET_COPIE = 1_000_000;
/** Sommet : x, y, u, v, hauteur, force de l'ombre à la première et à la seconde étape. */
const PAS = 7;
/** Tranches de silhouette empilées pour faire l'ombre d'un arbre. */
const TRANCHES = 5;

/** Place d'une partie dans l'atlas : la même à toutes les étapes de l'année. */
interface Morceau {
  b: Boite;
  u: Boite;
  /** En pixels, pour y recopier l'image. */
  x: number;
  y: number;
  l: number;
  h: number;
  haut: boolean;
}
/** `plein` : force de l'ombre ; des branches nues n'en font qu'une légère. */
interface Ombre {
  bas: number;
  haut: number;
  pointe: number;
  plein: number;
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

/** Part du disque d'un arbre que son ombre remplit, 1 pour un sapin, bien moins pour un chêne nu. */
export function densiteOmbre(sommets: ArrayLike<number>): number {
  let [aire, r] = [0, 0];
  for (let i = 0; i + 8 < sommets.length; i += 9) {
    const [ax, ay, bx, by, cx, cy] = [sommets[i]!, sommets[i + 1]!, sommets[i + 3]!, sommets[i + 4]!, sommets[i + 6]!, sommets[i + 7]!];
    aire += Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    r = Math.max(r, Math.hypot(ax, ay), Math.hypot(bx, by), Math.hypot(cx, cy));
  }
  const part = r > 0 ? aire / (Math.PI * r * r) : 1;
  return part > 0.55 ? 1 : Math.max(0.25, part * 1.4);
}

function ombreDe(f: Fiche): Ombre {
  const o = { bas: 0, haut: 0, pointe: 0, plein: 1 };
  for (const { maillage, tampons } of f.ombres) {
    for (const t of tampons) if (t.haut > o.haut) Object.assign(o, { bas: t.bas, haut: t.haut, pointe: t.pointe, plein: 1 });
    if (maillage && maillage.hauteurMax > o.haut) Object.assign(o, { bas: maillage.hauteurMax > 1.5 ? maillage.hauteurMax * 0.15 : 0, haut: maillage.hauteurMax, pointe: pointeDe(maillage.sommets, maillage.hauteurMax), plein: densiteOmbre(maillage.sommets) });
  }
  return o;
}

/** De quoi lire un dessin : sa fiche et ses images, ou null (il est alors demandé). */
export type Obtenir = (sauvage: Sauvage, palier: number, etape: Etape, visible: boolean) => { fiche: Fiche; images: Map<Partie, Image> } | null;

/** Dessins nécessaires aux blocs de la scène, et si l'un au moins est à l'écran. */
type Besoins = Map<string, { s: Sauvage; visible: boolean }>;

/** Rangement des dessins dans l'atlas, pour un palier. Toutes les étapes de l'année partagent le même plan. */
class Plan {
  readonly places = new Map<string, Morceau[]>();
  /** Images de l'atlas, une par étape. */
  readonly etapes = new Map<number, { surface: Surface; faits: Map<string, Ombre>; vu: number }>();
  plein = false;
  /** Des dessins arrivés attendent l'image suivante pour être recopiés. */
  reste = false;
  private x = ECART;
  private y = ECART;
  private ligne = 0;

  constructor(
    private readonly outils: Atelier3D,
    readonly palier: number,
    readonly hauteur: number,
  ) {}

  private etape(rang: number): { surface: Surface; faits: Map<string, Ombre>; vu: number } {
    let e = this.etapes.get(rang);
    if (!e) {
      const { gl } = this.outils;
      const surface = this.outils.surface(false);
      this.outils.viser(surface, LARGEUR, this.hauteur);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, NIVEAUX);
      this.outils.reduire();
      this.etapes.set(rang, (e = { surface, faits: new Map(), vu: 0 }));
    }
    return e;
  }

  private placer(nom: string, images: Map<Partie, Image>): Morceau[] | null {
    const deja = this.places.get(nom);
    if (deja) return deja;
    const res: Morceau[] = [];
    let [x, y, ligne] = [this.x, this.y, this.ligne];
    for (const [p, i] of images) {
      if (x + i.l + ECART > LARGEUR) [x, y, ligne] = [ECART, y + ligne + ECART, 0];
      if (y + i.h + ECART > this.hauteur || i.l + 2 * ECART > LARGEUR) {
        this.plein = true;
        return null;
      }
      const { boite: b, palierBase: k } = p;
      res.push({
        b: { x0: b.x0, y0: b.y0, x1: b.x0 + i.l / k, y1: b.y0 + i.h / k },
        u: { x0: x / LARGEUR, y0: y / this.hauteur, x1: (x + i.l) / LARGEUR, y1: (y + i.h) / this.hauteur },
        x, y, l: i.l, h: i.h, haut: p.couche === 'exterieurHaut',
      });
      x += i.l + ECART;
      ligne = Math.max(ligne, i.h);
    }
    [this.x, this.y, this.ligne] = [x, y, ligne];
    this.places.set(nom, res);
    return res;
  }

  /** Recopie un dessin à sa place. */
  private ajouter(rang: number, nom: string, d: { fiche: Fiche; images: Map<Partie, Image> }): number {
    const { gl } = this.outils;
    const places = this.placer(nom, d.images);
    if (!places) return 0;
    const e = this.etape(rang);
    [...d.images.values()].forEach((i, n) => {
      const m = places[n];
      if (!m) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.outils.copieur);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, i.tex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, e.surface.tex);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, m.x, m.y, 0, 0, Math.min(m.l, i.l), Math.min(m.h, i.h));
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const m of places) this.outils.reduireZone(e.surface.tex, { x0: m.x, y0: m.y, x1: m.x + m.l, y1: m.y + m.h }, LARGEUR, this.hauteur, NIVEAUX);
    e.faits.set(nom, ombreDe(d.fiche));
    return places.reduce((q, m) => q + m.l * m.h, 0);
  }

  /** Range ce qui est arrivé pour une étape. Vrai si rien de visible ne manque. */
  remplir(etape: Etape, besoins: Besoins, obtenir: Obtenir): boolean {
    let complet = true;
    let copies = 0;
    this.reste = false;
    const faits = this.etapes.get(etape.rang)?.faits;
    for (const [nom, { s, visible }] of besoins) {
      if (faits?.has(nom)) continue;
      const d = obtenir(s, this.palier, etape, visible);
      if (d && !this.plein) {
        if (copies < BUDGET_COPIE) copies += this.ajouter(etape.rang, nom, d);
        else this.reste = true;
      }
      if (!this.etapes.get(etape.rang)?.faits.has(nom) && visible) complet = false;
    }
    return complet;
  }

  liberer(garder: (rang: number) => boolean = () => false): void {
    for (const [rang, e] of this.etapes) {
      if (garder(rang)) continue;
      this.outils.liberer(e.surface);
      this.etapes.delete(rang);
    }
  }

  get octets(): number {
    return this.etapes.size * LARGEUR * this.hauteur * 5.3;
  }
}

export interface BlocForet {
  cle: number;
  /** Emprise des feuillages, puis hauteur du plus grand arbre (pour l'ombre). */
  boite: Boite;
  hauteur: number;
  /** Change dès que son dessin change (hors climat). */
  version: number;
  vao: WebGLVertexArrayObject;
  tampon: WebGLBuffer;
  ombres: number;
  bas: number;
  hauts: number;
  liste: readonly Sauvage[];
  /** De quoi savoir s'il faut le refaire. */
  de: readonly Sauvage[];
  decouvert: Masque;
  plan: Plan | null;
  a: number;
  b: number;
  faits: number;
  manque: boolean;
  vu: number;
  /** Si sa dernière version ne diffère de la précédente que là où la brume s'est levée : cette place. Sinon null. */
  brume: Boite | null;
}

/** Sommets en cours d'écriture : gardés d'un bloc à l'autre, pour ne rien allouer. */
interface Plume {
  v: Float32Array;
  n: number;
}
const PLUMES: readonly [Plume, Plume, Plume] = [{ v: new Float32Array(65536), n: 0 }, { v: new Float32Array(16384), n: 0 }, { v: new Float32Array(16384), n: 0 }];

/** Deux triangles pour un morceau d'atlas posé en (x, y), agrandi `k` fois et tourné (cosinus, sinus), à la hauteur `h`. */
function coller(p: Plume, x: number, y: number, k: number, c: number, sn: number, m: Morceau, h: number, fa = 1, fb = 1): void {
  if (p.n + 6 * PAS > p.v.length) {
    const plus = new Float32Array(p.v.length * 2);
    plus.set(p.v);
    p.v = plus;
  }
  const { b: r, u } = m;
  const { v } = p;
  let n = p.n;
  for (let i = 0; i < 6; i++) {
    const droite = i === 1 || i === 2 || i === 4;
    const dessous = i === 2 || i === 4 || i === 5;
    const [px, py] = [(droite ? r.x1 : r.x0) * k, (dessous ? r.y1 : r.y0) * k];
    v[n++] = x + px * c - py * sn;
    v[n++] = y + px * sn + py * c;
    v[n++] = droite ? u.x1 : u.x0;
    v[n++] = dessous ? u.y1 : u.y0;
    v[n++] = h;
    v[n++] = fa;
    v[n++] = fb;
  }
  p.n = n;
}

/** Place des arbres qui ne sont que dans l'une des deux listes ; null s'il y en a trop pour que cela vaille la peine. */
function difference(a: readonly Sauvage[], b: readonly Sauvage[]): Boite | null {
  const [ia, ib] = [new Set(a.map((s) => s.id)), new Set(b.map((s) => s.id))];
  const autres = [...a.filter((s) => !ib.has(s.id)), ...b.filter((s) => !ia.has(s.id))];
  if (!autres.length || autres.length > 12) return null;
  return autres.reduce<Boite | null>((z, s) => unir(z, { x0: s.x, y0: s.y, x1: s.x, y1: s.y }), null);
}

export class Foret {
  private plan: Plan | null = null;
  /** Plan du palier suivant, montré quand il est complet. */
  private futur: Plan | null = null;
  readonly blocs = new Map<number, BlocForet>();
  private besoins: Besoins = new Map();
  private versions = 0;
  private image = 0;

  constructor(
    private readonly outils: Atelier3D,
    private readonly obtenir: Obtenir,
  ) {}

  get octets(): number {
    return (this.plan?.octets ?? 0) + (this.futur?.octets ?? 0);
  }

  /** Reste-t-il des dessins arrivés à recopier ? Il faut alors remonter la scène à l'image suivante. */
  get reste(): boolean {
    return !!this.plan?.reste || !!this.futur?.reste;
  }

  /** Finesse des dessins affichés (pixels par mètre). */
  get palier(): number {
    return this.plan?.palier ?? 0;
  }

  /** Les deux images à mêler ; la seconde vaut la première si elle n'est pas prête. */
  textures(a: Etape, b: Etape): { a: WebGLTexture; b: WebGLTexture } | null {
    const q = this.plan?.etapes.get(a.rang);
    if (!q) return null;
    return { a: q.surface.tex, b: (this.plan!.etapes.get(b.rang) ?? q).surface.tex };
  }

  private neuf(palier: number, hauteur?: number): Plan {
    return new Plan(this.outils, palier, hauteur ?? (palier <= 16 ? 1024 : 2048));
  }

  /** Prépare l'étape voisine sans rien montrer. Vrai quand tout est là. */
  preparer(etape: Etape): boolean {
    return !this.plan || this.plan.remplir(etape, this.besoins, this.obtenir);
  }

  /** Met à jour les blocs de la scène. Renvoie vrai si tous les dessins voulus sont en place. */
  monter(voulus: readonly { bx: number; by: number; sauvages: readonly Sauvage[] }[], decouvert: Masque, estVu: (s: Sauvage) => boolean, vue: Boite, palier: number, a: Etape, b: Etape, tout: () => boolean, levee: Boite | null = null): boolean {
    this.image++;
    const besoins: Besoins = new Map();
    const listes = voulus.map(({ bx, by, sauvages }) => {
      const cle = by * 4096 + bx;
      let q = this.blocs.get(cle);
      if (!q) this.blocs.set(cle, (q = this.creer(cle, bx, by, decouvert)));
      if (q.de !== sauvages || q.decouvert !== decouvert) {
        const liste = sauvages.filter(estVu);
        if (liste.length !== q.liste.length || q.de !== sauvages) {
          // Rien d'autre n'a changé, ou pas encore été montré : on retient seulement la place découverte, ou celle des arbres abattus.
          const place = q.de === sauvages ? levee : difference(q.liste, liste);
          q.brume = place && !q.manque && (q.plan || q.brume) ? unir(q.brume, place) : null;
          // Du fond vers le devant : celui du bas passe devant.
          q.liste = liste.sort((p, r) => p.y - r.y);
          q.plan = null;
        }
        q.de = sauvages;
        q.decouvert = decouvert;
      }
      q.vu = this.image;
      for (const s of q.liste) {
        const nom = poseSauvage(s).cle;
        const b = besoins.get(nom);
        if (b?.visible) continue;
        const visible = s.x > vue.x0 - 5 && s.x < vue.x1 + 5 && s.y > vue.y0 - 5 && s.y < vue.y1 + 5;
        if (b) b.visible = visible;
        else besoins.set(nom, { s, visible });
      }
      return q;
    });
    this.besoins = besoins;
    this.plan ??= this.neuf(palier);
    let complet = this.plan.palier === palier && this.plan.remplir(a, besoins, this.obtenir);
    if (this.plan.palier !== palier || this.plan.plein) {
      const double = (p: Plan): number => Math.min(4096, p.hauteur * 2);
      if (this.futur && (this.futur.palier !== palier || this.futur.plein)) {
        const h = this.futur.palier === palier ? double(this.futur) : undefined;
        this.futur.liberer();
        this.futur = this.neuf(palier, h);
      }
      this.futur ??= this.neuf(palier, this.plan.palier === palier ? double(this.plan) : undefined);
      if (this.futur.remplir(a, besoins, this.obtenir)) {
        this.plan.liberer();
        this.plan = this.futur;
        this.futur = null;
        complet = true;
      }
    } else if (this.futur) {
      this.futur.liberer();
      this.futur = null;
    }
    // Deux étapes suffisent ; celle qu'on vient de quitter reste un moment, au cas où l'on reviendrait.
    if (this.plan.etapes.size > 3) this.plan.liberer((r) => r === a.rang || r === b.rang);
    const faits = this.plan.etapes.get(a.rang)?.faits.size ?? 0;
    // Des arbres manquent encore : on n'ajoute pas les nouveaux un par un, sauf si l'on a assez attendu.
    const montrer = complet || tout();
    for (const q of listes) {
      const change = q.plan !== this.plan || q.a !== a.rang || q.b !== b.rang;
      if (change ? q.plan || montrer || !seTouchent(q.boite, vue) : montrer && q.manque && q.faits !== faits) {
        if (q.plan) q.brume = null;
        this.composer(q, this.plan, a.rang, b.rang);
      }
    }
    return complet;
  }

  /** Ce qu'un arbre fait à ce point : -1 il le couvre, 1 il l'ombrage, 0 rien. `dx`, `dy` : l'ombre d'un mètre de haut. */
  ombrage(x: number, y: number, dx: number, dy: number): number {
    const c = COTE_BLOC_SAUVAGES;
    const R = 5 + 7 * Math.hypot(dx, dy);
    let ombre = 0;
    for (let by = Math.floor((y - R) / c); by <= Math.floor((y + R) / c); by++) for (let bx = Math.floor((x - R) / c); bx <= Math.floor((x + R) / c); bx++) {
      const b = this.blocs.get(by * 4096 + bx);
      if (!b) continue;
      const h = b.hauteur * 0.6;
      for (const s of b.liste) {
        if (Math.abs(s.x - x) > R || Math.abs(s.y - y) > R) continue;
        const m = this.plan?.places.get(poseSauvage(s).cle)?.find((q) => q.haut);
        if (!m) continue;
        const r = ((m.b.x1 - m.b.x0 + m.b.y1 - m.b.y0) / 4) * poseSauvage(s).taille! * 0.92;
        if (Math.hypot(s.x - x, s.y - y) < r + 0.7) return -1;
        if (Math.hypot(s.x + dx * h - x, s.y + dy * h - y) < r * 0.9) ombre = 1;
      }
    }
    return ombre;
  }

  /** De combien un point est sous les feuillages, 0..1 : 1 dès un mètre à l'intérieur d'une couronne. */
  couverture(x: number, y: number): number {
    const c = COTE_BLOC_SAUVAGES;
    let mieux = 0;
    for (let by = Math.floor((y - 8) / c); by <= Math.floor((y + 8) / c); by++) for (let bx = Math.floor((x - 8) / c); bx <= Math.floor((x + 8) / c); bx++) {
      for (const s of this.blocs.get(by * 4096 + bx)?.liste ?? []) {
        if (Math.abs(s.x - x) > 8 || Math.abs(s.y - y) > 8) continue;
        const pose = poseSauvage(s);
        for (const m of this.plan?.places.get(pose.cle) ?? []) {
          if (!m.haut) continue;
          const r = ((m.b.x1 - m.b.x0 + m.b.y1 - m.b.y0) / 4) * pose.taille! * 0.92;
          mieux = Math.max(mieux, Math.min(1, r - Math.hypot(s.x - x, s.y - y)));
        }
      }
    }
    return mieux;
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
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, PAS * 4, 16);
    gl.bindVertexArray(null);
    return { cle, boite: { x0: bx * c, y0: by * c, x1: (bx + 1) * c, y1: (by + 1) * c }, hauteur: 0, version: 0, vao, tampon, ombres: 0, bas: 0, hauts: 0, liste: [], de: [], decouvert, plan: null, a: -1, b: -1, faits: 0, manque: false, vu: 0, brume: null };
  }

  private composer(q: BlocForet, plan: Plan, a: number, b: number): void {
    const { gl } = this.outils;
    const faits = plan.etapes.get(a)?.faits;
    const voisins = plan.etapes.get(b)?.faits;
    for (const p of PLUMES) p.n = 0;
    const [ombres, bas, hauts] = PLUMES;
    const boite = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const meme = q.plan === plan && q.a >= 0 && !q.manque;
    q.manque = false;
    q.hauteur = 0;
    for (const s of q.liste) {
      const pose = poseSauvage(s);
      const places = plan.places.get(pose.cle);
      const o = faits?.get(pose.cle);
      if (!places || !o) {
        q.manque = true;
        continue;
      }
      const o2 = voisins?.get(pose.cle) ?? o;
      const k = pose.taille!;
      const d = pose.angle - angleDe(pose.sujet);
      const [c, sn] = [Math.cos(d), Math.sin(d)];
      const arbre = places.some((m) => m.haut);
      // L'ombre est taillée pour la plus haute des deux étapes ; chacune y met sa force.
      const forme = o2.haut > o.haut ? o2 : o;
      for (const m of places) {
        coller(m.haut ? hauts : bas, s.x, s.y, k, c, sn, m, 0);
        const large = Math.hypot(Math.max(-m.b.x0, m.b.x1), Math.max(-m.b.y0, m.b.y1)) * k;
        boite.x0 = Math.min(boite.x0, s.x - large);
        boite.y0 = Math.min(boite.y0, s.y - large);
        boite.x1 = Math.max(boite.x1, s.x + large);
        boite.y1 = Math.max(boite.y1, s.y + large);
        if (!forme.haut) continue;
        const tronc = arbre && !m.haut;
        const [de, vers] = tronc ? [0, forme.bas] : [forme.bas, forme.haut];
        const n = tronc ? 1 : forme.haut * k > 1.2 ? TRANCHES : 2;
        const [fa, fb] = m.haut ? [o.plein, o2.plein] : [1, 1];
        for (let i = tronc ? 1 : 0; i <= n; i++) {
          const r = i / n;
          coller(ombres, s.x, s.y, k * (tronc ? 1 : 1 - forme.pointe * r * r), c, sn, m, (de + (vers - de) * r) * k, fa, fb);
        }
        q.hauteur = Math.max(q.hauteur, forme.haut * k);
      }
    }
    if (boite.x1 > boite.x0) q.boite = boite;
    [q.ombres, q.bas, q.hauts] = [ombres.n / PAS, bas.n / PAS, hauts.n / PAS];
    gl.bindBuffer(gl.ARRAY_BUFFER, q.tampon);
    gl.bufferData(gl.ARRAY_BUFFER, (ombres.n + bas.n + hauts.n) * 4, gl.STATIC_DRAW);
    let d = 0;
    for (const p of PLUMES) {
      if (p.n) gl.bufferSubData(gl.ARRAY_BUFFER, d * 4, p.v, 0, p.n);
      d += p.n;
    }
    q.plan = plan;
    q.a = a;
    q.b = b;
    q.faits = faits?.size ?? 0;
    if (!meme || q.manque) q.version = ++this.versions;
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

export const cleForet = (s: Sauvage, palier: number, etape: Etape): string => `${saisonner(poseSauvage(s), etape).cle}@${palier}`;
