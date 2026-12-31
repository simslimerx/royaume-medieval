import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { Camera, Terrain } from '../contrat';
import { ecranVersMonde, mondeVersEcran, trajet } from '../moteur/camera';

/** Caméra du jeu : zoom autour des doigts, bornes, recadrages animés. Aucun écran ici. */

export const ECHELLE_MAX = 120;
const DUREE_RECADRAGE = 0.28;

export interface Marges {
  haut: number;
  bas: number;
  gauche: number;
  droite: number;
}
const SANS: Marges = { haut: 0, bas: 0, gauche: 0, droite: 0 };
const borne = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

function glissement(depart: Camera, vers: Camera): { duree: number; en(t: number): Camera } {
  const de = { ...depart };
  return {
    duree: DUREE_RECADRAGE,
    en(t) {
      const k = 1 - (1 - t / DUREE_RECADRAGE) ** 3;
      return { cx: de.cx + (vers.cx - de.cx) * k, cy: de.cy + (vers.cy - de.cy) * k, echelle: Math.exp(Math.log(de.echelle) + (Math.log(vers.echelle) - Math.log(de.echelle)) * k) };
    },
  };
}

export class CameraJeu {
  /** La caméra passée au moteur : toujours le même objet, modifié sur place. */
  readonly vue: Camera = { cx: 10, cy: 10, echelle: 20 };
  largeur = 390;
  hauteur = 844;
  /** Place prise par les barres, puis par le tiroir ouvert (px). */
  marges: Marges = SANS;
  masque: Marges = SANS;
  /** Sur ordinateur, la colonne et les panneaux sont posés sur la carte, qui se voit autour : ses bords vont jusqu'à ceux de l'écran. */
  flottant = false;
  private trajet: { duree: number; en(t: number): Camera; t: number } | null = null;

  /** Le milieu de l'écran, ramené chez soi. */
  milieuChezSoi(): Vec {
    const [z, b] = [this.zone, this.chezSoi()];
    const p = this.versMonde({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 });
    return { x: Math.max(b.x0 + 3, Math.min(b.x1 - 3, p.x)), y: Math.max(b.y0 + 3, Math.min(b.y1 - 3, p.y)) };
  }
  /** `chezSoi` : la partie du monde qu'on montre d'abord ; sans elle, tout le terrain. */
  constructor(private terrain: Pick<Terrain, 'largeur' | 'hauteur'>, private chezSoi: () => Boite = () => ({ x0: 0, y0: 0, x1: terrain.largeur, y1: terrain.hauteur })) {}

  /** Échelle à laquelle le terrain entier tient entre les barres. */
  get echelleMin(): number {
    const { marges: m } = this;
    return borne(Math.min((this.largeur - m.gauche - m.droite) / (this.terrain.largeur + 1), (this.hauteur - m.haut - m.bas) / (this.terrain.hauteur + 1)), this.terrain.largeur > 100 ? 0.1 : 8, ECHELLE_MAX);
  }

  /** Partie de la carte que rien ne cache, en pixels. */
  get zone(): Boite {
    const [m, t] = [this.marges, this.masque];
    return { x0: m.gauche + t.gauche, y0: m.haut + t.haut, x1: this.largeur - m.droite - t.droite, y1: this.hauteur - m.bas - t.bas };
  }

  /** Nouvelle taille d'écran : ce qui était au milieu de la zone libre y reste. */
  tailler(largeur: number, hauteur: number, marges: Marges): void {
    const milieu = (): Vec => ({ x: (this.zone.x0 + this.zone.x1) / 2, y: (this.zone.y0 + this.zone.y1) / 2 });
    const centre = this.versMonde(milieu());
    this.largeur = Math.max(1, largeur);
    this.hauteur = Math.max(1, hauteur);
    this.marges = marges;
    this.trajet = null;
    const m = milieu();
    this.vue.cx = centre.x - (m.x - this.largeur / 2) / this.vue.echelle;
    this.vue.cy = centre.y - (m.y - this.hauteur / 2) / this.vue.echelle;
    this.borner();
  }

  versMonde(p: Vec): Vec {
    return ecranVersMonde(this.vue, this.largeur, this.hauteur, p);
  }
  versEcran(p: Vec): Vec {
    return mondeVersEcran(this.vue, this.largeur, this.hauteur, p);
  }
  /** Pixels convertis en mètres. */
  metres(px: number): number {
    return px / this.vue.echelle;
  }

  deplacer(dx: number, dy: number): void {
    this.trajet = null;
    this.vue.cx -= dx / this.vue.echelle;
    this.vue.cy -= dy / this.vue.echelle;
    this.borner();
  }

  /** Zoome de `facteur` en gardant sous `centre` (px) le même point du monde. */
  zoomer(centre: Vec, facteur: number): void {
    this.trajet = null;
    const avant = this.versMonde(centre);
    this.vue.echelle = borne(this.vue.echelle * facteur, this.echelleMin, ECHELLE_MAX);
    const apres = this.versMonde(centre);
    this.vue.cx += avant.x - apres.x;
    this.vue.cy += avant.y - apres.y;
    this.borner();
  }

  pincer(avant: Vec, centre: Vec, facteur: number): void {
    this.deplacer(centre.x - avant.x, centre.y - avant.y);
    this.zoomer(centre, facteur);
  }

  /** Vue qui montre `b` (m) en entier dans la zone libre. */
  private cadre(b: Boite, marge: number, echelleMax: number): Camera {
    const z = this.zone;
    const echelle = borne(Math.min((z.x1 - z.x0) / (b.x1 - b.x0 + 2 * marge), (z.y1 - z.y0) / (b.y1 - b.y0 + 2 * marge)), this.echelleMin, echelleMax);
    return {
      echelle,
      cx: (b.x0 + b.x1) / 2 - ((z.x0 + z.x1) / 2 - this.largeur / 2) / echelle,
      cy: (b.y0 + b.y1) / 2 - ((z.y0 + z.y1) / 2 - this.hauteur / 2) / echelle,
    };
  }

  recadrer(b: Boite, o: { marge?: number; echelleMax?: number; anime?: boolean } = {}): void {
    this.aller(this.cadre(b, o.marge ?? 0.5, o.echelleMax ?? ECHELLE_MAX), o.anime !== false);
  }
  recadrerTerrain(anime = true): void {
    const pays = this.terrain.largeur > 100;
    const b = this.chezSoi();
    const c = this.cadre(b, pays ? 2 : 0.5, ECHELLE_MAX);
    // Un grand domaine montre presque tout le pays : un peu plus près, il remplit l'écran, sans bande vide de chaque côté. Il reste
    // entier : son haut peut seulement passer derrière les boutons du haut, qui flottent sur la carte.
    const z = this.zone;
    const plein = Math.max((z.x1 - z.x0) / this.terrain.largeur, (z.y1 - z.y0) / this.terrain.hauteur);
    const tient = (b.x1 - b.x0) * plein <= z.x1 - z.x0 && (b.y1 - b.y0) * plein <= z.y1 - z.y0 + this.marges.haut * 0.5;
    if (!pays || c.echelle >= plein || !tient) return this.aller(c, anime);
    const [milieuX, bas] = [(z.x0 + z.x1) / 2 - this.largeur / 2, Math.max((z.y0 + z.y1) / 2 + ((b.y1 - b.y0) * plein) / 2 - z.y1, 0)];
    this.aller({ echelle: plein, cx: (b.x0 + b.x1) / 2 - milieuX / plein, cy: (b.y0 + b.y1) / 2 - ((z.y0 + z.y1) / 2 - bas - this.hauteur / 2) / plein }, anime);
  }

  /** Glisse juste assez pour que `b` sorte de derrière un tiroir ; ne fait rien si on la voit déjà. */
  montrer(b: Boite, haut = 0): void {
    const z = { ...this.zone, y0: Math.max(this.zone.y0, Math.min(haut, this.zone.y1 - 60)) };
    const [p, q] = [this.versEcran({ x: b.x0, y: b.y0 }), this.versEcran({ x: b.x1, y: b.y1 })];
    const pas = (bas: number, haut: number, a: number, c: number): number => {
      if (c - a >= haut - bas) return (bas + haut) / 2 - (a + c) / 2;
      return a < bas ? bas - a : c > haut ? haut - c : 0;
    };
    const dx = pas(z.x0 + 12, z.x1 - 12, p.x, q.x);
    const dy = pas(z.y0 + 12, z.y1 - 12, p.y, q.y);
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    const { cx, cy, echelle } = this.vue;
    this.aller({ cx: cx - dx / echelle, cy: cy - dy / echelle, echelle }, true);
  }

  /**
   * Pousse la carte pour que ce point soit au milieu de cette place (px), s'il n'y est pas déjà bien en vue. Le terrain à soi reste dans la
   * zone libre s'il y tient : un grand panneau ne le pousse pas derrière la barre du haut, et le point se contente alors d'être bien en vue.
   */
  degager(p: Vec, place: Boite): void {
    const q = this.versEcran(p);
    if (q.x >= place.x0 + 30 && q.x <= place.x1 - 30 && q.y >= place.y0 + 30 && q.y <= place.y1 - 30) return;
    const [z, b] = [this.zone, this.chezSoi()];
    const [a, c] = [this.versEcran({ x: b.x0, y: b.y0 }), this.versEcran({ x: b.x1, y: b.y1 })];
    const pas = (la: number, p0: number, p1: number, b0: number, b1: number, z0: number, z1: number): number => {
      const voulu = (p0 + p1) / 2 - la;
      const garde = b1 - b0 <= z1 - z0 ? borne(voulu, z0 - b0, z1 - b1) : voulu;
      return p1 - p0 > 60 ? borne(garde, p0 + 30 - la, p1 - 30 - la) : voulu;
    };
    this.deplacer(pas(q.x, place.x0, place.x1, a.x, c.x, z.x0, z.x1), pas(q.y, place.y0, place.y1, a.y, c.y, z.y0, z.y1));
  }

  /** S'approche de `b` jusqu'à `echelle` au moins, au milieu de la zone libre. */
  approcher(b: Boite, echelle: number): void {
    const cadre = this.cadre(b, 0.6, ECHELLE_MAX);
    const voulue = Math.min(Math.max(this.vue.echelle, echelle), cadre.echelle);
    const z = this.zone;
    this.aller({
      echelle: voulue,
      cx: (b.x0 + b.x1) / 2 - ((z.x0 + z.x1) / 2 - this.largeur / 2) / voulue,
      cy: (b.y0 + b.y1) / 2 - ((z.y0 + z.y1) / 2 - this.hauteur / 2) / voulue,
    }, true);
  }
  rejoindre(vue: Camera): void {
    this.aller({ ...vue }, true);
  }

  private aller(vers: Camera, anime: boolean): void {
    if (anime) {
      const loin = (Math.hypot(vers.cx - this.vue.cx, vers.cy - this.vue.cy) * Math.min(vers.echelle, this.vue.echelle)) / Math.min(this.largeur, this.hauteur);
      // D'un bout à l'autre d'un pays, on s'élève, on voyage, on redescend ; ailleurs, un glissement bref suffit.
      this.trajet = { ...(loin > 1.2 ? trajet(this.vue, vers, this.largeur, this.hauteur, this.echelleMin) : glissement(this.vue, vers)), t: 0 };
    } else {
      this.trajet = null;
      Object.assign(this.vue, vers);
      this.borner();
    }
  }

  /** Fait avancer un recadrage ; à appeler à chaque image. */
  avancer(dt: number): void {
    const j = this.trajet;
    if (!j) return;
    j.t = Math.min(j.duree, j.t + dt);
    Object.assign(this.vue, j.en(j.t));
    if (j.t >= j.duree) this.trajet = null;
    this.borner();
  }

  /** Un tiroir s'est fermé ou l'écran a changé : la vue revient en douceur là où aucun bord du pays ne laisse de vide. */
  recaler(): void {
    if (this.trajet) return;
    const avant = { ...this.vue };
    this.borner();
    const apres = { ...this.vue };
    Object.assign(this.vue, avant);
    if (Math.hypot(apres.cx - avant.cx, apres.cy - avant.cy) * avant.echelle > 0.5 || apres.echelle !== avant.echelle) this.aller(apres, true);
  }

  /**
   * Terrain d'Atelier : le milieu de la zone libre reste dessus, on ne peut pas se perdre. Un pays, lui, remplit toujours la zone libre
   * dès qu'il est assez grand à l'écran : son bord s'arrête contre la barre, sans bande vide.
   */
  private borner(): void {
    const v = this.vue;
    v.echelle = borne(v.echelle, this.echelleMin, ECHELLE_MAX);
    const z = this.flottant ? { ...this.zone, x1: this.largeur } : this.zone;
    const [dx, dy] = [((z.x0 + z.x1) / 2 - this.largeur / 2) / v.echelle, ((z.y0 + z.y1) / 2 - this.hauteur / 2) / v.echelle];
    const { largeur, hauteur } = this.terrain;
    const pays = largeur > 100;
    const caler = (c: number, cote: number, place: number, d: number): number => {
      const demi = pays ? place / v.echelle / 2 : 0;
      // Vu en entier dans ce sens, un pays reste au milieu : rien à montrer au-delà de ses bords.
      return pays && cote <= 2 * demi ? cote / 2 - d : borne(c, demi - d, cote - demi - d);
    };
    v.cx = caler(v.cx, largeur, z.x1 - z.x0, dx);
    v.cy = caler(v.cy, hauteur, z.y1 - z.y0, dy);
  }
}
