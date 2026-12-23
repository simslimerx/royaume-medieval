import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { Camera, Terrain } from '../contrat';
import { ecranVersMonde, mondeVersEcran } from '../moteur/camera';

/** Caméra du jeu : zoom autour des doigts, bornes, recadrages animés. Aucun écran ici. */

export const ECHELLE_MAX = 120;
const DUREE_RECADRAGE = 0.28;
/** Un long trajet : on s'élève, on voyage, on redescend. */
const DUREE_VOYAGE = 1.1;

export interface Marges {
  haut: number;
  bas: number;
  gauche: number;
  droite: number;
}
const SANS: Marges = { haut: 0, bas: 0, gauche: 0, droite: 0 };
const borne = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export class CameraJeu {
  /** La caméra passée au moteur : toujours le même objet, modifié sur place. */
  readonly vue: Camera = { cx: 10, cy: 10, echelle: 20 };
  largeur = 390;
  hauteur = 844;
  /** Place prise par les barres, puis par le tiroir ouvert (px). */
  marges: Marges = SANS;
  masque: Marges = SANS;
  private trajet: { de: Camera; vers: Camera; t: number; duree: number; recul: number } | null = null;

  /** `chezSoi` : la partie du monde qu'on montre d'abord ; sans elle, tout le terrain. */
  constructor(private terrain: Pick<Terrain, 'largeur' | 'hauteur'>, private chezSoi: () => Boite = () => ({ x0: 0, y0: 0, x1: terrain.largeur, y1: terrain.hauteur })) {}

  /** Échelle à laquelle le terrain entier tient entre les barres. */
  get echelleMin(): number {
    const { marges: m } = this;
    return borne(Math.min((this.largeur - m.gauche - m.droite) / (this.terrain.largeur + 1), (this.hauteur - m.haut - m.bas) / (this.terrain.hauteur + 1)), this.terrain.largeur > 100 ? 0.2 : 8, ECHELLE_MAX);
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
    this.recadrer(this.chezSoi(), { anime, marge: this.terrain.largeur > 100 ? 2 : 0.5 });
  }

  /** Glisse juste assez pour que `b` sorte de derrière un tiroir ; ne fait rien si on la voit déjà. */
  montrer(b: Boite): void {
    const z = this.zone;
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
      // Distance en écrans, à la plus éloignée des deux vues.
      const loin = (Math.hypot(vers.cx - this.vue.cx, vers.cy - this.vue.cy) * Math.min(vers.echelle, this.vue.echelle)) / Math.min(this.largeur, this.hauteur);
      const voyage = loin > 1.2;
      this.trajet = { de: { ...this.vue }, vers, t: 0, duree: voyage ? DUREE_VOYAGE : DUREE_RECADRAGE, recul: voyage ? Math.min(1.8, Math.log(loin) + 0.3) : 0 };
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
    j.t = Math.min(1, j.t + dt / j.duree);
    const k = j.recul ? j.t * j.t * (3 - 2 * j.t) : 1 - (1 - j.t) ** 3;
    this.vue.echelle = Math.exp(Math.log(j.de.echelle) + (Math.log(j.vers.echelle) - Math.log(j.de.echelle)) * k - j.recul * 4 * k * (1 - k));
    this.vue.cx = j.de.cx + (j.vers.cx - j.de.cx) * k;
    this.vue.cy = j.de.cy + (j.vers.cy - j.de.cy) * k;
    if (j.t >= 1) this.trajet = null;
    this.borner();
  }

  /** Le milieu de la zone libre reste toujours sur le terrain : on ne peut pas se perdre. */
  private borner(): void {
    const v = this.vue;
    v.echelle = borne(v.echelle, this.echelleMin, ECHELLE_MAX);
    const z = this.zone;
    const [dx, dy] = [((z.x0 + z.x1) / 2 - this.largeur / 2) / v.echelle, ((z.y0 + z.y1) / 2 - this.hauteur / 2) / v.echelle];
    v.cx = borne(v.cx, -dx, this.terrain.largeur - dx);
    v.cy = borne(v.cy, -dy, this.terrain.hauteur - dy);
  }
}
