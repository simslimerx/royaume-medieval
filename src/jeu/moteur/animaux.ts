import type { AnimalSauvage } from '../../carte/contrat';
import type { Gibier } from '../../carte/gibier';
import { ANIMAUX } from '../../donnees/nature';
import { graineTexte } from '../../rendu/alea';
import type { Env } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import { type PoseAnimal, type PositionAnimal, aspectGibier, positionAnimal } from '../../rendu/nature';
import { seTouchent } from './camera';
import type { Etape } from './etapes';
import { type ContexteFuite, FUITE, Fuites } from './fuite';
import { type Atelier3D, Flux } from './gl';
import { unir } from './blocs';

/**
 * Les animaux bougent sans cesse : ils ne passent pas par les ouvriers. Chacun a sa case dans une petite image, repeinte
 * seulement quand son attitude change ; entre deux, la case glisse et tourne avec lui. Dix pas par seconde au plus,
 * et rien du tout pour ceux qu'on ne voit pas ou qui seraient trop petits.
 */

/** Plus petit qu'un doigt de fourmi (px CSS), un animal n'est pas dessiné. */
const LISIBLE = 6;
/** Les volailles d'un enclos se voient de plus loin, comme des points clairs : sans elles, il paraît vide. */
const LISIBLE_PETITE = 1.5;
/** Cette bête se voit-elle encore, à tant de points d'écran par mètre ? */
export const assezGrande = (b: Pick<Bete, 'longueur' | 'petite'>, echelle: number): boolean => b.longueur * echelle >= (b.petite ? LISIBLE_PETITE : LISIBLE);
const COTE = 1024;
/** Temps de peinture accordé par pas, ms. */
const BUDGET = 3;
const PAS_MS = 95;

/** Un groupe de la carte, et la bête que c'est vraiment (`gibierDe`). */
export interface GroupeVu extends AnimalSauvage { gibier: Gibier | null }

export type CoucheAnimal = 'eau' | 'sol' | 'air';

/** Mètres que doit tenir une case : la plus longue des bêtes de cette bande, tournée. */
const BANDES = { moyenne: { rang: 2, metres: 1.92 }, grosse: { rang: 3, metres: 3.14 } } as const;
export type NomBande = keyof typeof BANDES;
/** `t` : côté d'une case ; `n` : combien par rangée. */
interface Bande { t: number; n: number; libres: number[] }

/** Une bête à montrer à cet instant, d'où qu'elle vienne. */
export interface Bete {
  cle: string;
  /** Le groupe de la carte dont elle est : du gibier, que l'on peut toucher. */
  groupe?: string;
  ou: PositionAnimal;
  longueur: number;
  hauteur: number;
  couche: CoucheAnimal;
  /** Son pas suit la distance parcourue. */
  marcheur: boolean;
  /** Toute petite, et nombreuse : une volaille. Elle a sa case à elle, bien plus petite, dans la moitié basse de l'image. */
  petite?: true;
  /** Bête d'un troupeau : nombreuse et grande. Sa bande de l'image a des cases à sa taille, plus petites s'il en faut beaucoup à la fois. `marge` : côté de la case, en longueurs de bête. */
  bande?: NomBande;
  marge?: number;
  peindre: (ctx: CanvasRenderingContext2D, pose: PoseAnimal, env: Env, climat: Etape) => void;
}

interface Individu {
  bete: Bete;
  rang: number;
  ou: PositionAnimal;
  /** Case de l'image, ou -1 s'il n'en a pas encore. */
  case: number;
  /** Attitude et angle peints dans la case. */
  peint: string;
  angle: number;
  zone: Boite;
  vu: number;
}

/** Ce qui change l'aspect d'un animal, à gros grains : sans changement ici, on ne repeint pas. */
const allure = (p: PoseAnimal, marcheur: boolean): string =>
  [Math.round(p.marche * 4), p.marche > 0.06 || p.vol > 0.05 ? Math.floor((((marcheur ? p.phase : p.t * 4) % 1) + 1) * 8) : 0, Math.round(p.broute * 4), Math.round(p.regard * 5), Math.round(p.vol * 5), Math.round(p.altitude * 2)].join();

export class Animaux {
  readonly flux: Flux;
  private readonly surface;
  private readonly toile: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  private taille = 0;
  private libres: number[] = [];
  /** Les petites cases : leur côté, et celles qui restent. Rien tant qu'on n'a pas vu de volaille. */
  private petite = 0;
  private petites: number[] = [];
  private haut = COTE;
  private readonly bandes: Record<NomBande, Bande> = { moyenne: { t: 0, n: 0, libres: [] }, grosse: { t: 0, n: 0, libres: [] } };
  private readonly individus = new Map<string, Individu>();
  private pas = 0;
  private dernier = -Infinity;
  private climat = '';
  /** Sommets : d'abord les ombres, puis les animaux de l'eau, du sol et de l'air. */
  readonly parts: Record<'ombres' | CoucheAnimal, [number, number]> = { ombres: [0, 0], eau: [0, 0], sol: [0, 0], air: [0, 0] };
  zones: Boite[] = [];
  private readonly fuites = new Fuites();

  ecartDe(groupeId: string, temps: number): { x: number; y: number } {
    return this.fuites.ecartDe(groupeId, temps);
  }
  gibierVu(groupeId: string): { x: number; y: number; r: number }[] {
    return [...this.individus.values()].filter((i) => i.bete.groupe === groupeId).map((i) => ({ x: i.ou.x, y: i.ou.y, r: i.bete.longueur * 0.62 }));
  }
  /** Le groupe de gibier sous ce point (m), là où l'écran le montre vraiment. `tolerance` : la place d'un doigt. */
  gibierSous(p: { x: number; y: number }, tolerance: number): string | null {
    let mieux: string | null = null;
    let d = Infinity;
    for (const i of this.individus.values()) {
      if (!i.bete.groupe || i.case < 0) continue;
      const q = Math.hypot(i.ou.x - p.x, i.ou.y - p.y);
      if (q < Math.max(tolerance, i.bete.longueur * 0.6) && q < d) [mieux, d] = [i.bete.groupe, q];
    }
    return mieux;
  }

  constructor(private readonly outils: Atelier3D) {
    this.flux = new Flux(outils.gl, 7, [4, 3]);
    this.surface = outils.surface(false);
    outils.viser(this.surface, COTE, COTE);
    const c = document.createElement('canvas');
    this.toile = c.getContext('2d', { willReadFrequently: true })!;
  }

  get tex(): WebGLTexture {
    return this.surface.tex;
  }
  get nombre(): number {
    return this.individus.size;
  }
  get octets(): number {
    return COTE * this.haut * 4;
  }

  /**
   * Fait un pas s'il est temps. `groupes` : ceux des blocs visibles ; `lesAutres` : bêtes de l'élevage, pilleurs, âne de la caravane. Renvoie les zones à repeindre, ou null si rien n'a bougé.
   */
  avancer(groupes: readonly GroupeVu[], estVu: (x: number, y: number) => boolean, zone: Boite, echelle: number, ratio: number, temps: number, t: number, env: Env, climat: Etape, lent: boolean, lesAutres?: () => readonly Bete[], lesPeurs?: () => ContexteFuite): Boite[] | null {
    if (t - this.dernier < (lent ? PAS_MS * 2 : PAS_MS)) return null;
    // Demandées seulement quand on fait un pas : entre deux, personne ne bouge, et un grand troupeau ne coûte rien.
    const autres = lesAutres?.() ?? [];
    const peurs = groupes.length ? lesPeurs?.() : undefined;
    this.dernier = t;
    this.pas++;
    const salies: Boite[] = [];
    const px = Math.min(96, echelle * ratio);
    // Une case tient le plus grand animal lisible, bois et ailes compris.
    const taille = Math.max(16, Math.ceil((2.9 * px) / 16) * 16);
    if (taille !== this.taille || climat.cle !== this.climat) {
      const climatChange = climat.cle !== this.climat;
      this.taille = taille;
      this.climat = climat.cle;
      const n = Math.floor(COTE / taille);
      this.libres = Array.from({ length: Math.min(160, n * n) }, (_, i) => Math.min(160, n * n) - 1 - i);
      for (const i of this.individus.values()) { const aPart = !!i.bete.petite || !!i.bete.bande; if (!aPart || climatChange) Object.assign(i, { case: aPart ? i.case : -1, peint: '' }); }
    }
    const menue = Math.max(16, Math.ceil(px / 8) * 8);
    const troupeaux = autres.some((b) => b.bande);
    const haut = Math.max(this.haut, troupeaux ? 4 * COTE : autres.some((b) => b.petite) ? 2 * COTE : COTE);
    if (haut !== this.haut) {
      // La première volaille : l'image double de hauteur ; la première bête d'un troupeau : elle double encore. Tout s'y repeint.
      this.haut = haut;
      this.outils.viser(this.surface, COTE, haut);
      for (const i of this.individus.values()) if (i.case >= 0) i.peint = '';
    }
    if (troupeaux) for (const nom of Object.keys(BANDES) as NomBande[]) this.accorderBande(nom, autres, zone, px);
    if (autres.some((b) => b.petite) && menue !== this.petite) {
      this.petite = menue;
      const n = Math.min(200, Math.floor(COTE / menue) ** 2);
      this.petites = Array.from({ length: n }, (_, i) => n - 1 - i);
      for (const i of this.individus.values()) if (i.bete.petite) Object.assign(i, { case: -1, peint: '' });
    }
    const betes: Bete[] = [...autres];
    for (const animal of groupes) {
      const aspect = aspectGibier(animal, animal.gibier);
      const f = aspect.fiche ?? ANIMAUX[animal.espece];
      // Trop petit pour être dessiné, un groupe prend peur quand même : vu de haut, le marcheur ne doit pas le retrouver sous ses pieds en se rapprochant.
      const invisible = aspect.longueur * echelle < LISIBLE;
      if (invisible && (!peurs || f.allure === 'poisson' || this.fuites.tranquille(animal, peurs))) continue;
      // Un groupe effrayé s'éloigne de chez lui : on le cherche un peu plus loin.
      const d = animal.domaine + 3 + (peurs && this.fuites.ailleurs(animal.id) ? FUITE.laisse : 0);
      if (!seTouchent({ x0: animal.x - d, y0: animal.y - d, x1: animal.x + d, y1: animal.y + d }, zone)) continue;
      const promenade = Array.from({ length: animal.nombre }, (_, k) => positionAnimal(animal, k, temps, aspect.fiche));
      const places = (peurs && promenade.length && f.allure !== 'poisson' && this.fuites.suivre(animal, f, promenade, temps, peurs)) || promenade;
      if (invisible) continue;
      for (const [k, ou] of places.entries()) {
        betes.push({
          cle: `${animal.id}#${k}`, ...(animal.gibier && { groupe: animal.id }), ou, longueur: aspect.longueur, hauteur: aspect.hauteur, marcheur: f.allure === 'marcheur' || f.allure === 'bondissant', couche: animal.espece === 'poisson' ? 'eau' : ou.pose.altitude > 0.6 ? 'air' : 'sol',
          peindre: (ctx, pose, jour, etape) => aspect.dessiner(ctx, pose, jour, { graine: graineTexte(animal.id) + k * 7, climat: etape.climat }),
        });
      }
    }
    this.fuites.oublierLesAbsents(temps);
    {
      for (const [k, bete] of betes.entries()) {
        const { ou, cle } = bete;
        if (!assezGrande(bete, echelle)) continue;
        // Toute sa case, un peu tournée : les ailes ouvertes d'un oiseau dépassent de loin sa longueur, et leur bout resterait à l'écran.
        const r = Math.max(bete.longueur * 1.04, 0.79) + ou.pose.altitude * 0.1;
        const place = { x0: ou.x - r, y0: ou.y - r, x1: ou.x + r, y1: ou.y + r };
        if (!seTouchent(place, zone) || !estVu(ou.x, ou.y)) continue;
        let i = this.individus.get(cle);
        const monte = !!i && (i.bete.couche !== bete.couche || Math.abs(ou.pose.altitude - i.ou.pose.altitude) * px > 0.35);
        if (!i) this.individus.set(cle, (i = { bete, rang: k, ou, case: -1, peint: '', angle: 0, zone: place, vu: 0 }));
        i.bete = bete;
        // L'ombre est comprise dans la zone à repeindre.
        const h = ou.pose.altitude + bete.hauteur * 0.5;
        const [sx, sy] = [env.ombre.dx * h, env.ombre.dy * h];
        const z = { x0: place.x0 + Math.min(0, sx), y0: place.y0 + Math.min(0, sy), x1: place.x1 + Math.max(0, sx), y1: place.y1 + Math.max(0, sy) };
        // Tourner sur place ou s'élever est aussi un mouvement : sans quoi sa place à l'écran garderait l'ancienne direction, ou l'ancienne ombre.
        const bouge = monte || Math.hypot(ou.x - i.ou.x, ou.y - i.ou.y) * px > 0.35 || Math.abs(Math.sin((ou.angle - i.ou.angle) / 2)) > 0.03;
        const neuf = i.vu < this.pas - 1 || i.vu === 0;
        if (bouge || neuf) salies.push(neuf ? z : unir(i.zone, z));
        if (bouge || neuf) i.ou = ou;
        else i.ou = { pose: { ...ou.pose, altitude: i.ou.pose.altitude }, x: i.ou.x, y: i.ou.y, angle: i.ou.angle };
        i.zone = z;
        i.vu = this.pas;
      }
    }
    for (const [cle, i] of this.individus) {
      if (i.vu === this.pas) continue;
      salies.push(i.zone);
      if (i.case >= 0) this.libresDe(i.bete).push(i.case);
      this.individus.delete(cle);
    }
    this.repeindre(env, climat, salies);
    if (salies.length) this.composer();
    this.zones = salies;
    return salies.length ? salies : null;
  }

  private libresDe(b: Bete): number[] {
    return b.bande ? this.bandes[b.bande].libres : b.petite ? this.petites : this.libres;
  }
  /** Des cases pour toutes celles que l'on voit : aussi fines que l'écran s'il y en a peu, plus petites s'il y en a beaucoup. */
  private accorderBande(nom: NomBande, autres: readonly Bete[], zone: Boite, px: number): void {
    const d = 2;
    const vues = autres.reduce((n, b) => n + Number(b.bande === nom && b.ou.x > zone.x0 - d && b.ou.x < zone.x1 + d && b.ou.y > zone.y0 - d && b.ou.y < zone.y1 + d), 0);
    if (!vues) return;
    const b = this.bandes[nom];
    const fine = Math.max(16, Math.ceil((BANDES[nom].metres * px) / 8) * 8);
    // Tant qu'elles tiennent, et tant qu'il n'y a pas beaucoup de place perdue, on garde les cases que l'on a.
    const voulu = Math.max(Math.floor(COTE / fine), Math.ceil(Math.sqrt(vues * 1.1)));
    if (b.n && vues <= b.n * b.n && b.t <= fine && (b.n <= voulu + 1)) return;
    b.n = voulu;
    b.t = Math.min(fine, Math.floor(COTE / voulu));
    b.libres = Array.from({ length: voulu * voulu }, (_, i) => voulu * voulu - 1 - i);
    for (const i of this.individus.values()) if (i.bete.bande === nom) Object.assign(i, { case: -1, peint: '' });
  }

  private repeindre(env: Env, climat: Etape, salies: Boite[]): void {
    const { gl } = this.outils;
    const debut = performance.now();
    const jour: Env = { ...env, nuit: 0, climat: climat.climat };
    // Les moins récemment peints d'abord : sur un appareil lent, chacun a son tour.
    for (const i of [...this.individus.values()].sort((a, b) => Number(a.case >= 0) - Number(b.case >= 0) || ((a.rang + this.pas) % 7) - ((b.rang + this.pas) % 7))) {
      const attitude = allure(i.ou.pose, i.bete.marcheur);
      let ecart = i.ou.angle - i.angle;
      ecart -= Math.round(ecart / (2 * Math.PI)) * 2 * Math.PI;
      if (i.case >= 0 && attitude === i.peint && Math.abs(ecart) < 0.2) continue;
      if (performance.now() - debut > BUDGET) break;
      if (i.case < 0) {
        const c = this.libresDe(i.bete).pop();
        if (c === undefined) continue;
        i.case = c;
      }
      const { t, x, y } = this.place(i);
      const c = this.toile.canvas;
      if (c.width !== t) c.width = c.height = t;
      this.toile.setTransform(1, 0, 0, 1, 0, 0);
      this.toile.clearRect(0, 0, t, t);
      const k = this.echelleCase(i.bete);
      this.toile.setTransform(k * Math.cos(i.ou.angle), k * Math.sin(i.ou.angle), -k * Math.sin(i.ou.angle), k * Math.cos(i.ou.angle), t / 2, t / 2);
      i.bete.peindre(this.toile as CanvasRenderingContext2D, i.ou.pose, jour, climat);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.surface.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, c as HTMLCanvasElement);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      i.peint = attitude;
      i.angle = i.ou.angle;
      salies.push(i.zone);
    }
  }

  /** Pixels par mètre dans la case : un lapin y est peint aussi grand qu'un cerf, il n'en est que plus net. */
  private echelleCase(b: Bete): number {
    if (b.bande) return this.bandes[b.bande].t / (b.longueur * (b.marge ?? 1.75));
    if (b.petite) return this.petite / (b.longueur * 1.75);
    return Math.min(this.taille / (b.longueur * 1.75), 2.2 * (this.taille / 2.9));
  }
  /** La case de cette bête dans l'image, en pixels. */
  private place(i: Individu): { t: number; x: number; y: number } {
    if (i.bete.bande) { const { t, n } = this.bandes[i.bete.bande]; return { t, x: (i.case % n) * t, y: BANDES[i.bete.bande].rang * COTE + Math.floor(i.case / n) * t }; }
    const t = i.bete.petite ? this.petite : this.taille;
    const n = Math.floor(COTE / t);
    return { t, x: (i.case % n) * t, y: (i.bete.petite ? COTE : 0) + Math.floor(i.case / n) * t };
  }

  private composer(): void {
    const f = this.flux;
    f.vider();
    const quad = (i: Individu, haut: number): void => {
      const { t, x, y } = this.place(i);
      const demi = t / 2 / this.echelleCase(i.bete);
      const d = i.ou.angle - i.angle;
      const [c, s] = [Math.cos(d) * demi, Math.sin(d) * demi];
      const [u, v, e, ev] = [x / COTE, y / this.haut, t / COTE, t / this.haut];
      const p = (a: number, b: number): void => f.ajouter(i.ou.x + a * c - b * s, i.ou.y + a * s + b * c, u + ((a + 1) / 2) * e, v + ((b + 1) / 2) * ev, haut, 1, 1);
      p(-1, -1); p(1, -1); p(1, 1);
      p(-1, -1); p(1, 1); p(-1, 1);
    };
    const peints = [...this.individus.values()].filter((i) => i.case >= 0 && i.peint);
    const couche = (i: Individu): CoucheAnimal => i.bete.couche;
    for (const i of peints) if (couche(i) !== 'eau') quad(i, i.ou.pose.altitude + i.bete.hauteur * 0.5);
    this.parts.ombres = [0, f.sommets];
    for (const q of ['eau', 'sol', 'air'] as const) {
      const debut = f.sommets;
      for (const i of peints) if (couche(i) === q) quad(i, 0);
      this.parts[q] = [debut, f.sommets - debut];
    }
    f.envoyer();
  }

  /** Plus rien à montrer (vue lointaine). */
  oublier(): void {
    this.individus.clear();
    this.taille = this.petite = this.bandes.moyenne.n = this.bandes.grosse.n = 0;
    for (const k of Object.keys(this.parts) as (keyof typeof this.parts)[]) this.parts[k] = [0, 0];
  }
}
