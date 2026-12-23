import type { PlanMaison } from '../../modele/plan';
import type { Couche, Env, Lumiere, Vec } from '../../rendu/contrat';
import { envPourHeure } from '../../rendu/env';
import { type Boite, boite, tourner } from '../../rendu/formes';
import { PALETTE, lireCouleur, melanger } from '../../rendu/palette';
import { PALEUR_APRES, PALEUR_AVANT, VOILE_NUIT, vacillement } from '../../rendu/pipeline';
import type { Affichage, Camera, EtatJeu, Moteur } from '../contrat';
import { type Fiche, type Livraison, type OmbreFaite, type Partie, type Variante, cleImage } from './atelier';
import { BLOC, type Bloc, Cadence, Jeu, Reserve, type Soleil, UTILE, retardSoleil, unir } from './blocs';
import { CacheBorne } from './cache';
import { TUILE, choisirPalier, ecranVersMonde, grilleDe, mondeVersEcran, seTouchent, zoneVisible } from './camera';
import { Chantier, PRIORITE } from './chantier';
import { Chronometre, type Diagnostic, Finesse } from './diagnostic';
import { Atelier3D, FLOTTANTS_GUIDE, FLOTTANTS_IMAGE, FLOTTANTS_LUMIERE, Flux, type Image, type Programme } from './gl';
import { ligne, marquer, peindreTexte, placeTexte } from './guides';
import { type LumierePosee, type Repere, ecrireHalos, ecrireLumieres, versRvb } from './lumieres-gl';
import { type Repartition, enveloppe, repartir, versMonde } from './placement';
import { type Pose, type Sujet, poseExterieur, poseMaison, poseMeuble, poseSol, poseTrace, posesCheminee, zoneModifiee } from './sujets';

export interface OptionsMoteur {
  /** Plafond de mémoire des images en cache, en Mo. Par défaut 96, ou 64 sur un appareil modeste. */
  memoireMo?: number;
  /** Densité de pixels utile au plus (2 par défaut). */
  densiteMax?: number;
  /** Baisse et remonte la finesse selon le débit d'images (oui par défaut). */
  finesseAuto?: boolean;
  /** Fabrique les images dans la page, sans ouvrier (essais, vieux navigateurs). */
  sansOuvrier?: boolean;
}

/** Le moteur du contrat, avec de quoi le surveiller. */
export interface MoteurJeu extends Moteur {
  diagnostic(): Diagnostic;
  /** Vrai quand tout ce qui est visible est affiché à sa pleine finesse (captures, écran de chargement). */
  pret(): boolean;
}

/** Une chose suivie d'une image à l'autre, par son identifiant dans l'état. */
interface Suivi {
  /** Clé que l'état demande, et depuis quand. */
  voulue: string;
  change: number;
  /** Clé affichée : la même, ou la précédente en attendant. */
  courante: string;
  sansAngle: string;
  /** Angle auquel l'image courante a été peinte. */
  angle: number;
  serie: number;
  /** Image courante faite pendant un geste : jetée dès qu'elle est remplacée. */
  brouillon: boolean;
  /** Ce que montre l'image courante. */
  sujet: Sujet | null;
  /** Partie d'une maison modifiée depuis l'image précédente, autour de son origine : le reste n'est pas à repeindre. */
  retouche: Boite | null;
  /** L'image a changé depuis la dernière scène. */
  neuve: boolean;
  paliers: number[];
  vu: number;
}

interface FicheGl {
  cle: string;
  fiche: Fiche;
  angle: number;
  ombres: { o: OmbreFaite; hauteur: number; vao: WebGLVertexArrayObject | null; vbo: WebGLBuffer | null; vaoPochoir: WebGLVertexArrayObject | null; vboPochoir: WebGLBuffer | null }[];
  /** Emprise peinte de toutes les parties. */
  boite: Boite;
}

/** Une chose visible, prête à dessiner. */
interface Acteur {
  pose: Pose;
  s: Suivi;
  f: FicheGl;
  /** Écart d'angle entre l'image et la pose voulue. */
  c: number;
  sn: number;
  tourne: boolean;
  /** Opacité des parties « toit ». */
  toit: number;
  /** Intérieur visible. */
  interieur: boolean;
  emprise: Boite;
}

/** Un morceau d'image posé dans le monde. */
interface Collage {
  id: string;
  acteur: Acteur;
  /** Change dès que son aspect change. */
  empreinte: string;
  zone: Boite;
  force: 0 | 1 | 2; // 0 : sans ombre ; 1 : ombres B seules ; 2 : ombres A et B
  a: Image;
  b: Image;
  melange: number;
  opacite: number;
  premier: number;
  nombre: number;
  /** Chose qui bouge toute seule : ses dessins successifs. */
  film?: { images: Image[]; pas: number; cadence: number; etape: number };
}

interface OmbrePosee {
  id: string;
  empreinte: string;
  zone: Boite;
  a: Acteur;
  g: FicheGl['ombres'][number];
  force: number;
  /** Tampons de feuillage préparés pour le soleil du moment. */
  tampons: { tex: WebGLTexture; premier: number; nombre: number }[];
}

/** Tout ce qui est posé sur le terrain, prêt à peindre dans les blocs. Refait seulement si quelque chose change. */
interface Scene {
  collages: Collage[];
  ombres: OmbrePosee[];
  lumieres: { l: Lumiere; part: number }[];
  nbActeurs: number;
  zone: Boite;
  palier: number;
  nuit: number;
  soleil: Soleil;
  solPret: boolean;
}

const COUCHES: readonly Couche[] = ['sol', 'plancher', 'tapis', 'meuble', 'mur', 'exterieurBas', 'exterieurHaut', 'toit'];
const FORCE: Record<Couche, 0 | 1 | 2> = { sol: 2, plancher: 2, tapis: 2, meuble: 1, mur: 0, exterieurBas: 0, exterieurHaut: 0, toit: 0 };
/** Carte d'ensemble : grossière, toujours là, elle bouche les trous quand on file à travers la carte. */
const PX_ENSEMBLE = 20;
/** Les cartes de lumière sont petites : une lueur est floue par nature. */
const REDUCTION_LUMIERE = 4;
/** Crans de l'heure auxquels vitres et lanternes changent de mélange jour / nuit. */
const CRANS_NUIT = 32;
/** Au-delà du terrain, les couronnes d'arbres et la marge d'herbe dépassent encore un peu, en mètres. */
const DEBORD = 4;
const FONDU_TOIT = 250;
const FOND_JOUR = '#2b2420';
const FOND_NUIT = '#15141f';
/** Pendant un geste sur une maison, images plus légères : elles arrivent plus vite derrière le doigt. */
const PALIER_GESTE = 45;
const CALME = 170;
/** Octets envoyés à la carte graphique par image : au-delà, on attend l'image suivante. */
const BUDGET_ENVOI = 1_300_000;

const adoucir = (t: number): number => t * t * (3 - 2 * t);
const memesListes = <T>(a: readonly T[], b: readonly T[]): boolean => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

export class MoteurGl implements MoteurJeu {
  private outils: Atelier3D;
  private fluxImages: Flux;
  private fluxTampons: Flux;
  private fluxBlocs: Flux;
  private fluxTextes: Flux;
  private fluxCarte: Flux;
  private fluxPlus: Flux;
  private fluxMoins: Flux;
  private fluxHalos: Flux;
  private fluxGuides: Flux;
  private fluxGrille: Flux;

  private readonly images: CacheBorne<Image>;
  private readonly fiches: CacheBorne<FicheGl>;
  private readonly textes: CacheBorne<Image>;
  private readonly unis = new Map<string, Image>();
  private readonly chantier: Chantier;
  private readonly chrono = new Chronometre();
  private readonly finesse = new Finesse();

  private readonly suivis = new Map<string, Suivi>();
  /** Fiches demandées : pour quel objet, et dans quel ordre. */
  private readonly demandees = new Map<string, { id: string; serie: number; angle: number; sansAngle: string; brouillon: boolean; debut: number; sujet: Sujet }>();
  private readonly toits = new Map<string, { t: number; attente: number }>();
  private readonly pieces = new WeakMap<PlanMaison, Vec[][]>();

  private largeur = 300;
  private hauteur = 150;
  private densiteVoulue = 1;
  private ratio = 1;
  private image = 0;
  private serie = 0;
  private palier = 0;
  private echelleAvant = 0;
  private zoomA = -Infinity;
  private instant = 0;
  private perdu = false;
  private detruit = false;

  private scene: Scene | null = null;
  private reserve: Reserve;
  /** Blocs à l'échelle de l'écran, ceux de l'échelle précédente en attendant, et la carte d'ensemble en secours. */
  private jeu: Jeu | null = null;
  private ancien: Jeu | null = null;
  private ensemble = new Jeu(PX_ENSEMBLE);
  private readonly cadence = new Cadence();
  private limite: Boite = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private soleil: Soleil = { dx: 0, dy: 0, force: 0 };
  private peints = 0;
  private aFinir = false;

  private repartition: { maisons: unknown; meubles: unknown; r: Repartition } | null = null;
  private vuAvant: EtatJeu | null = null;
  private toitsAvant: readonly string[] = [];
  private avant: { etat: EtatJeu; heure: number; cx: number; cy: number; e: number; affichage: Affichage } | null = null;
  private anime = false;
  private remuant = false;
  private manque = false;
  private sauter = false;
  private retard = 0;
  private appels = 0;
  /** Part de nuit de la scène en place, arrondie au cran. */
  private nuit = 0;
  private variantes: Variante[] = ['jour'];
  private temps = 0;
  private zone: Boite = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private cam: Camera = { cx: 0, cy: 0, echelle: 1 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    private readonly options: OptionsMoteur,
  ) {
    const memoireAppareil = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    const supprimer = (i: Image): void => gl.deleteTexture(i.tex);
    this.images = new CacheBorne((options.memoireMo ?? (memoireAppareil <= 4 ? 64 : 96)) * 1e6, supprimer);
    this.textes = new CacheBorne(2e6, supprimer);
    this.fiches = new CacheBorne(500, (f) => {
      for (const o of f.ombres) {
        gl.deleteVertexArray(o.vao);
        gl.deleteVertexArray(o.vaoPochoir);
        gl.deleteBuffer(o.vbo);
        gl.deleteBuffer(o.vboPochoir);
      }
    });
    this.outils = new Atelier3D(gl);
    this.reserve = new Reserve(this.outils);
    ({ fluxImages: this.fluxImages, fluxTampons: this.fluxTampons, fluxBlocs: this.fluxBlocs, fluxTextes: this.fluxTextes, fluxCarte: this.fluxCarte, fluxPlus: this.fluxPlus, fluxMoins: this.fluxMoins, fluxHalos: this.fluxHalos, fluxGuides: this.fluxGuides, fluxGrille: this.fluxGrille } = this.creerFlux());
    this.chantier = new Chantier(undefined, options.sansOuvrier);
    canvas.addEventListener('webglcontextlost', this.surPerte);
    canvas.addEventListener('webglcontextrestored', this.surRetour);
  }

  private creerFlux(): Record<'fluxImages' | 'fluxTampons' | 'fluxBlocs' | 'fluxTextes' | 'fluxCarte' | 'fluxPlus' | 'fluxMoins' | 'fluxHalos' | 'fluxGuides' | 'fluxGrille', Flux> {
    const { gl } = this;
    const images = (): Flux => new Flux(gl, FLOTTANTS_IMAGE, [4]);
    const lumieres = (): Flux => new Flux(gl, FLOTTANTS_LUMIERE, [3, 2, 4, 3]);
    return { fluxImages: images(), fluxTampons: images(), fluxBlocs: images(), fluxTextes: images(), fluxCarte: lumieres(), fluxPlus: lumieres(), fluxMoins: lumieres(), fluxHalos: lumieres(), fluxGuides: new Flux(gl, FLOTTANTS_GUIDE, [4, 3, 4]), fluxGrille: new Flux(gl, 4, [4]) };
  }

  private readonly surPerte = (e: Event): void => {
    e.preventDefault();
    this.perdu = true;
  };

  /** Le téléphone a repris la carte graphique (application mise de côté) : tout est recréé, l'état du jeu n'a rien perdu. */
  private readonly surRetour = (): void => {
    if (this.detruit) return;
    this.images.vider();
    this.textes.vider();
    this.fiches.vider();
    this.unis.clear();
    this.suivis.clear();
    this.demandees.clear();
    this.outils = new Atelier3D(this.gl);
    this.reserve = new Reserve(this.outils);
    this.jeu = this.ancien = this.scene = null;
    this.ensemble = new Jeu(PX_ENSEMBLE);
    Object.assign(this, this.creerFlux());
    this.avant = null;
    this.perdu = false;
  };

  // ---------------------------------------------------------------- Contrat

  redimensionner(largeurCss: number, hauteurCss: number, densite: number): void {
    this.largeur = Math.max(1, largeurCss);
    this.hauteur = Math.max(1, hauteurCss);
    this.densiteVoulue = Math.min(this.options.densiteMax ?? 2, Math.max(0.5, densite || 1));
    this.canvas.style.width = `${this.largeur}px`;
    this.canvas.style.height = `${this.hauteur}px`;
    this.ajusterCanevas();
  }

  private ajusterCanevas(): void {
    this.ratio = this.densiteVoulue * this.finesse.part;
    const l = Math.max(1, Math.round(this.largeur * this.ratio));
    const h = Math.max(1, Math.round(this.hauteur * this.ratio));
    if (this.canvas.width !== l) this.canvas.width = l;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.avant = null;
  }

  ecranVersMonde(camera: Camera, p: Vec): Vec {
    return ecranVersMonde(camera, this.largeur, this.hauteur, p);
  }

  mondeVersEcran(camera: Camera, p: Vec): Vec {
    return mondeVersEcran(camera, this.largeur, this.hauteur, p);
  }

  pret(): boolean {
    return !this.manque && !this.remuant && !this.aFinir && this.chantier.enAttente === 0 && this.chantier.arrivees.length === 0 && this.image > 0;
  }

  diagnostic(): Diagnostic {
    return {
      ...this.chrono.lire(),
      images: this.images.taille,
      memoireMo: (this.images.poids + this.textes.poids + this.outils.octetsSurfaces + this.reserve.octets + this.canvas.width * this.canvas.height * 8) / 1e6,
      enAttente: this.chantier.enAttente,
      ouvriers: this.chantier.nombreOuvriers,
      fabricationMs: this.chantier.msMoyen,
      retardGesteMs: this.retard,
      densite: this.ratio,
      objets: this.scene?.nbActeurs ?? 0,
      blocs: this.reserve.nombre,
      blocsParImage: this.cadence.blocs,
      appels: this.appels,
      mode: 'webgl2',
      erreurs: this.chantier.erreurs,
    };
  }

  detruire(): void {
    if (this.detruit) return;
    this.detruit = true;
    this.canvas.removeEventListener('webglcontextlost', this.surPerte);
    this.canvas.removeEventListener('webglcontextrestored', this.surRetour);
    this.chantier.detruire();
    this.images.vider();
    this.textes.vider();
    this.fiches.vider();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  rendre(etat: EtatJeu, camera: Camera, affichage: Affichage, tempsS: number): void {
    if (this.detruit || this.perdu) return;
    const t = performance.now();
    const ecart = this.chrono.debut(t);
    if (this.options.finesseAuto !== false && this.finesse.noter(ecart, t)) this.ajusterCanevas();
    const vu = affichage.apercu ?? etat;
    const { heure } = etat.horloge;
    if (!this.aRedessiner(vu, heure, camera, affichage)) return;

    this.image++;
    this.cadence.noter(ecart, this.peints);
    const dt = Math.min(100, t - this.instant);
    this.instant = t;
    this.temps = tempsS;
    this.appels = this.peints = 0;
    const arrivages = this.recevoir(t);
    const nouveauPalier = this.regler(camera, t);
    const env = envPourHeure(heure, { pxParM: this.palier, temps: tempsS });
    this.soleil = env.ombre;
    const cran = env.nuit <= 0.004 ? 0 : Math.max(1, Math.round(env.nuit * CRANS_NUIT)) / CRANS_NUIT;

    const s = this.scene;
    const derive = s ? Math.hypot(s.soleil.dx - env.ombre.dx, s.soleil.dy - env.ombre.dy) + Math.abs(s.soleil.force - env.ombre.force) : 0;
    const z = this.zone;
    const sorti = !s || z.x0 < s.zone.x0 || z.y0 < s.zone.y0 || z.x1 > s.zone.x1 || z.y1 > s.zone.y1;
    if (sorti || arrivages || nouveauPalier || this.remuant || derive > 0.03 || cran !== s.nuit || this.vuAvant !== vu || !memesListes(this.toitsAvant, affichage.toitsOuverts)) {
      this.vuAvant = vu;
      this.toitsAvant = [...affichage.toitsOuverts];
      this.nuit = cran;
      this.variantes = cran === 0 ? ['jour'] : cran === 1 ? ['nuit'] : ['jour', 'nuit'];
      this.monter(vu, affichage, env, dt, t);
    }
    this.animer();
    this.peindreBlocs(t);
    this.afficherEcran(env);
    this.peindreGuides(vu, affichage, env);
    if (this.image % 120 === 0) this.balayer();
    this.chantier.distribuer();
    this.chantier.travaillerIci(4);
    this.chrono.fin(performance.now() - t);
  }

  /** Rien n'a bougé : inutile de repeindre. Seules des flammes bougent : une image sur deux suffit. */
  private aRedessiner(etat: EtatJeu, heure: number, c: Camera, a: Affichage): boolean {
    const v = this.avant;
    const pareil =
      !!v && v.etat === etat && v.heure === heure && v.cx === c.cx && v.cy === c.cy && v.e === c.echelle &&
      v.affichage.grille === a.grille && v.affichage.pasGrille === a.pasGrille && memesListes(v.affichage.toitsOuverts, a.toitsOuverts) && memesListes(v.affichage.marques, a.marques);
    this.avant = { etat, heure, cx: c.cx, cy: c.cy, e: c.echelle, affichage: { ...a } };
    if (!pareil || this.remuant || this.aFinir || this.chantier.arrivees.length) return true;
    if (performance.now() - this.zoomA < 400) return true;
    if (!this.anime) return false;
    this.sauter = !this.sauter;
    return !this.sauter;
  }

  /** Suit la caméra ; vrai si la résolution des images doit changer. */
  private regler(c: Camera, t: number): boolean {
    this.cam = c;
    this.zone = zoneVisible(c, this.largeur, this.hauteur);
    const reelle = c.echelle * this.ratio;
    if (Math.abs(reelle - this.echelleAvant) > 1e-6) {
      this.echelleAvant = reelle;
      this.zoomA = t;
    }
    // Pendant qu'on pince, on étire les blocs en place, sauf si l'écart devient criant.
    const calme = t - this.zoomA > CALME;
    const px = this.jeu?.px ?? 0;
    if (!this.jeu || px < reelle * 0.6 || px > reelle * 1.7 || (calme && Math.abs(px / reelle - 1) > 1e-6)) {
      if (this.jeu) {
        this.rendreJeu(this.ancien);
        this.ancien = this.jeu;
      }
      // En reculant, des blocs un peu moins fins suffisent, et il y en a bien moins à peindre avant que les doigts s'arrêtent.
      this.jeu = new Jeu(!calme && px > reelle * 1.5 ? reelle * 0.8 : reelle);
    }
    // Tant que les doigts bougent, inutile de commander des images qui seront dépassées à l'arrivée.
    const palier = calme || !this.palier || this.palier < reelle * 0.5 ? choisirPalier(this.jeu.px, this.palier) : this.palier;
    if (palier === this.palier) return false;
    this.palier = palier;
    return true;
  }

  private rendreJeu(j: Jeu | null): void {
    if (!j) return;
    for (const b of j.blocs.values()) this.reserve.rendre(b.s);
    j.blocs.clear();
  }

  // ---------------------------------------------------------------- Images et fiches

  private recevoir(t: number): boolean {
    const { arrivees } = this.chantier;
    let octets = 0;
    let n = 0;
    while (n < arrivees.length && octets < BUDGET_ENVOI) octets += this.ranger(arrivees[n++]!, t);
    if (n) arrivees.splice(0, n);
    return n > 0;
  }

  private ranger(l: Livraison, t: number): number {
    let octets = 0;
    const d = this.demandees.get(l.cle);
    const s = d && this.suivis.get(d.id);
    this.demandees.delete(l.cle);
    // Un brouillon doublé par un plus récent ne sert plus à rien.
    const perime = !!d?.brouillon && !!s && d.serie < s.serie && s.voulue !== l.cle;
    for (const i of l.images) {
      if (perime || this.images.a(i.cle)) {
        if ('close' in i.image) i.image.close();
        continue;
      }
      this.images.ecrire(i.cle, this.outils.charger(i.image, i.l, i.h, i.bord), i.l * i.h * 4, this.image + 1);
      octets += i.l * i.h * 4;
    }
    if (!l.fiche || perime) return octets;
    this.fiches.ecrire(l.cle, this.ficheGl(l.cle, l.fiche, d?.angle ?? 0), 1, this.image);
    if (d && s && d.serie > s.serie) {
      if (d.brouillon) this.retard += (t - d.debut - this.retard) * 0.2;
      this.adopter(s, l.cle, d.angle, d.sansAngle, d.serie, d.brouillon, d.sujet);
    }
    return octets;
  }

  private ficheGl(cle: string, fiche: Fiche, angle: number): FicheGl {
    const { gl } = this;
    const vaoDe = (donnees: Float32Array): [WebGLVertexArrayObject, WebGLBuffer] => {
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, donnees, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
      gl.bindVertexArray(null);
      return [vao, vbo];
    };
    const ombres = fiche.ombres.map((o) => {
      const hauteur = Math.max(o.maillage?.hauteurMax ?? 0, ...o.tampons.map((q) => q.haut));
      const [vao, vbo] = o.maillage ? vaoDe(o.maillage.sommets) : [null, null];
      const [vaoPochoir, vboPochoir] = o.maillage?.pochoir.length ? vaoDe(o.maillage.pochoir) : [null, null];
      return { o, hauteur, vao, vbo, vaoPochoir, vboPochoir };
    });
    const b = fiche.parties.reduce<Boite>((q, p) => ({ x0: Math.min(q.x0, p.boite.x0), y0: Math.min(q.y0, p.boite.y0), x1: Math.max(q.x1, p.boite.x1), y1: Math.max(q.y1, p.boite.y1) }), { x0: 0, y0: 0, x1: 0, y1: 0 });
    return { cle, fiche, angle, ombres, boite: b };
  }

  private adopter(s: Suivi, cle: string, angle: number, sansAngle: string, serie: number, brouillon: boolean, sujet: Sujet): void {
    if (s.brouillon && s.courante !== cle) {
      const vieille = this.fiches.lire(s.courante, this.image);
      const garder = new Set(this.fiches.lire(cle, this.image)?.fiche.parties.flatMap((p) => Object.values(p.cles)) ?? []);
      if (vieille) {
        for (const p of vieille.fiche.parties) {
          for (const v of ['jour', 'nuit'] as const) if (!garder.has(p.cles[v])) this.images.oublier(cleImage(p, v, 0, p.palierBase, 0, 0));
        }
        this.fiches.oublier(s.courante);
      }
    }
    let retouche = brouillon && s.courante && s.sujet?.genre === 'maison' && sujet.genre === 'maison' ? zoneModifiee(s.sujet.plan, sujet.plan) : null;
    // Deux images arrivées coup sur coup : leurs retouches s'ajoutent.
    if (s.neuve) retouche = retouche && s.retouche ? unir(retouche, s.retouche) : null;
    Object.assign(s, { courante: cle, angle, sansAngle, serie, brouillon, sujet, retouche, neuve: true, paliers: [] });
  }

  /** Suit une chose de l'état : rend de quoi la dessiner, et commande ce qui manque. */
  private suivre(pose: Pose, priorite: number, t: number, roles?: Couche[]): { s: Suivi; f: FicheGl | undefined } {
    let s = this.suivis.get(pose.id);
    if (!s) this.suivis.set(pose.id, (s = { voulue: '', change: -Infinity, courante: '', sansAngle: '', angle: 0, serie: 0, brouillon: false, sujet: null, retouche: null, neuve: false, paliers: [], vu: 0 }));
    s.vu = this.image;
    let geste = t - s.change < CALME;
    if (s.voulue !== pose.cle) {
      geste = s.voulue !== '' && (geste || s.courante !== '');
      s.voulue = pose.cle;
      s.change = geste ? t : -Infinity;
    }
    if (geste) this.remuant = true;
    // Le doigt s'est arrêté : le brouillon devient l'image de base, la version fine suivra.
    else if (s.courante === pose.cle) s.brouillon = false;
    const { sujet } = pose;
    const angle = 'angle' in sujet ? sujet.angle : sujet.genre === 'maison' ? sujet.plan.angle : 0;
    if (s.courante !== pose.cle) {
      const prete = this.fiches.lire(pose.cle, this.image);
      if (prete && this.basesPretes(prete)) this.adopter(s, pose.cle, angle, pose.cleSansAngle, ++this.serie, false, sujet);
      // On ne fait que la tourner : l'image en place tourne avec elle, la vraie viendra au calme.
      else if (!(geste && s.courante && s.sansAngle === pose.cleSansAngle)) {
        this.manque = true;
        const enVol = geste ? [...this.demandees.values()].filter((d) => d.id === pose.id).length : 0;
        // Appareil à la peine : un seul brouillon à la fois, il arrive plus vite et fait moins repeindre.
        if (enVol < (this.cadence.blocs < 3 ? 1 : 2)) {
          const brouillon = geste && s.courante !== '';
          const palier = brouillon && sujet.genre === 'maison' ? Math.min(PALIER_GESTE, this.palier) : this.palier;
          const variantes = this.variantes;
          this.chantier.vouloir(pose.cle, geste ? PRIORITE.geste : priorite, () => {
            this.demandees.set(pose.cle, { id: pose.id, serie: ++this.serie, angle, sansAngle: pose.cleSansAngle, brouillon, debut: performance.now(), sujet });
            const deja = sujet.genre === 'maison' && s.courante ? this.clesPresentes(s.courante) : [];
            return { type: 'fiche', cle: pose.cle, sujet, palier, variantes, deja, roles };
          });
        }
      }
    }
    return { s, f: s.courante ? this.fiches.lire(s.courante, this.image) : undefined };
  }

  /** Images d'un seul morceau déjà là : une maison dont seule la lumière change garde ses murs et son toit. */
  private clesPresentes(cle: string): string[] {
    const f = this.fiches.lire(cle, this.image);
    return f ? f.fiche.parties.flatMap((p) => (['jour', 'nuit'] as const).map((v) => cleImage(p, v, 0, p.palierBase, 0, 0))).filter((c) => this.images.a(c)) : [];
  }

  private basesPretes(f: FicheGl): boolean {
    return f.fiche.parties.some((p) => this.images.a(cleImage(p, 'jour', 0, p.palierBase, 0, 0)) || this.images.a(cleImage(p, 'nuit', 0, p.palierBase, 0, 0)));
  }

  /** Oublie ce qui a quitté l'état depuis longtemps. */
  private balayer(): void {
    for (const [id, s] of this.suivis) if (this.image - s.vu > 240) this.suivis.delete(id);
    for (const [cle, d] of this.demandees) if (this.instant - d.debut > 20000) this.demandees.delete(cle);
  }

  private lireImage(p: Partie, v: Variante, phase: number, palier: number, c: number, l: number, pose: Pose, cleSujet: string, priorite: number): Image | undefined {
    const cle = cleImage(p, v, phase, palier, c, l);
    const i = this.images.lire(cle, this.image);
    if (i) return i;
    if (priorite < PRIORITE.phases) this.manque = true;
    // L'image demandée est celle de la fiche AFFICHÉE ; si l'état a changé entre-temps, la nouvelle fiche arrive déjà.
    if (cleSujet === pose.cle) this.chantier.vouloir(`${cleSujet}§${cle}`, priorite, () => ({ type: 'image', cle: `${cleSujet}§${cle}`, sujet: pose.sujet, partie: p, variante: v, phase, palier, colonne: c, ligne: l }));
    return undefined;
  }

  // ---------------------------------------------------------------- Mise en scène

  private repartirMeubles(etat: EtatJeu): Repartition {
    if (this.repartition?.maisons !== etat.maisons || this.repartition.meubles !== etat.meubles) this.repartition = { maisons: etat.maisons, meubles: etat.meubles, r: repartir(etat) };
    return this.repartition.r;
  }

  /** Pièces d'une maison, dans le monde. */
  private piecesMonde(plan: PlanMaison): Vec[][] {
    let p = this.pieces.get(plan);
    if (!p) this.pieces.set(plan, (p = plan.pieces.map((q) => q.contour.map((v) => versMonde(plan, v)))));
    return p;
  }

  private acteur(pose: Pose, s: Suivi, f: FicheGl, toit = 1, interieur = true): Acteur {
    let d = pose.angle - f.angle;
    d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    const tourne = Math.abs(d) > 0.0045;
    const c = tourne ? Math.cos(d) : 1;
    const sn = tourne ? Math.sin(d) : 0;
    const b = f.boite;
    let emprise = { x0: b.x0 + pose.x, y0: b.y0 + pose.y, x1: b.x1 + pose.x, y1: b.y1 + pose.y };
    if (tourne) {
      const r = Math.max(Math.hypot(b.x0, b.y0), Math.hypot(b.x1, b.y0), Math.hypot(b.x0, b.y1), Math.hypot(b.x1, b.y1));
      emprise = { x0: pose.x - r, y0: pose.y - r, x1: pose.x + r, y1: pose.y + r };
    }
    return { pose, s, f, c, sn, tourne, toit, interieur, emprise };
  }

  /** Fait avancer le fondu d'un toit ; renvoie son opacité. L'ouverture attend que l'intérieur soit prêt à montrer. */
  private fondre(id: string, ouvert: boolean, pret: boolean, dt: number, t: number): number {
    let o = this.toits.get(id);
    if (!o) this.toits.set(id, (o = { t: ouvert ? 0 : 1, attente: 0 }));
    const but = ouvert ? 0 : 1;
    if (o.t !== but) {
      this.remuant = true;
      if (ouvert && o.t === 1 && !pret) {
        o.attente ||= t;
        if (t - o.attente < 700) return 1;
      }
      o.attente = 0;
      o.t = ouvert ? Math.max(0, o.t - dt / FONDU_TOIT) : Math.min(1, o.t + dt / FONDU_TOIT);
    }
    return adoucir(o.t);
  }

  /** Refait la scène, puis salit les blocs aux seuls endroits où quelque chose a changé. */
  private monter(etat: EtatJeu, affichage: Affichage, env: Env, dt: number, t: number): void {
    this.chantier.nouvelleListe();
    this.manque = this.remuant = false;
    const m = 1 + 0.12 * (this.zone.x1 - this.zone.x0);
    const z = this.zone;
    const { largeur, hauteur } = etat.terrain;
    this.limite = { x0: -DEBORD, y0: -DEBORD, x1: largeur + DEBORD, y1: hauteur + DEBORD };
    const avant = this.scene;
    const s: Scene = { collages: [], ombres: [], lumieres: [], nbActeurs: 0, zone: { x0: z.x0 - m, y0: z.y0 - m, x1: z.x1 + m, y1: z.y1 + m }, palier: this.palier, nuit: this.nuit, soleil: env.ombre, solPret: false };
    this.scene = s;
    const acteurs = this.rassembler(etat, affichage, s, dt, t);
    s.nbActeurs = acteurs.length;
    s.solPret = acteurs.some((a) => a.pose.id === 'sol');
    this.composer(acteurs, env, s);
    this.comparer(avant, s);
    this.images.evincer(this.image);
    this.fiches.evincer(this.image);
  }

  private comparer(avant: Scene | null, s: Scene): void {
    const vieux = new Map<string, { empreinte: string; zone: Boite; pose: Pose }>();
    if (avant) {
      for (const u of avant.collages) vieux.set(u.id, { empreinte: u.empreinte, zone: u.zone, pose: u.acteur.pose });
      for (const u of avant.ombres) vieux.set(u.id, { empreinte: u.empreinte, zone: u.zone, pose: u.a.pose });
    }
    const salir = (zone: Boite): void => {
      this.jeu?.salir(zone, this.remuant);
      this.ancien?.salir(zone, false);
      this.ensemble.salir(zone, false);
    };
    const examiner = (u: Collage | OmbrePosee, a: Acteur, allonge: number): void => {
      const v = vieux.get(u.id);
      vieux.delete(u.id);
      if (v?.empreinte === u.empreinte) return;
      const r = a.s.retouche;
      const { x, y, angle } = a.pose;
      if (r && v && v.pose.x === x && v.pose.y === y && v.pose.angle === angle) {
        salir({ x0: x + r.x0 - allonge, y0: y + r.y0 - allonge, x1: x + r.x1 + allonge, y1: y + r.y1 + allonge });
        return;
      }
      salir(u.zone);
      if (v) salir(v.zone);
    };
    for (const u of s.collages) examiner(u, u.acteur, 0);
    const allonge = Math.hypot(s.soleil.dx, s.soleil.dy) * 1.1;
    for (const u of s.ombres) examiner(u, u.a, u.g.hauteur * allonge);
    for (const a of new Set(s.collages.map((c) => c.acteur))) Object.assign(a.s, { retouche: null, neuve: false });
    for (const v of vieux.values()) salir(v.zone);
  }

  private rassembler(etat: EtatJeu, affichage: Affichage, scene: Scene, dt: number, t: number): Acteur[] {
    const acteurs: Acteur[] = [];
    const nuit = this.nuit > 0;
    /** Hors de l'écran, on prépare tranquillement. */
    const priorite = (e: Boite): number => (seTouchent(e, scene.zone) ? PRIORITE.visible : PRIORITE.avance);
    const allumer = (a: Acteur, liste: Fiche['lumieres'], part: number, piece: Vec[] | null): void => {
      if (!nuit || part <= 0.004) return;
      const poser = (p: Vec): Vec => {
        const q = a.tourne ? { x: p.x * a.c - p.y * a.sn, y: p.x * a.sn + p.y * a.c } : p;
        return { x: q.x + a.pose.x, y: q.y + a.pose.y };
      };
      for (const l of liste) scene.lumieres.push({ l: { ...l, ...poser(l), decoupe: l.decoupe ? l.decoupe.map(poser) : (piece ?? undefined) }, part });
    };
    const ajouter = (pose: Pose, attendu: Boite, options: { toit?: number; interieur?: boolean; roles?: Couche[]; seulementPreparer?: boolean; piece?: Vec[] | null; part?: number } = {}): boolean => {
      const { s, f } = this.suivre(pose, options.seulementPreparer ? PRIORITE.avance : pose.id === 'sol' ? PRIORITE.sol : priorite(attendu), t, options.roles);
      if (!f) return false;
      if (options.seulementPreparer) return true;
      const a = this.acteur(pose, s, f, options.toit, options.interieur);
      if (pose.sujet.genre === 'maison') {
        allumer(a, f.fiche.lumieres, 1 - a.toit, null);
        allumer(a, f.fiche.lumieresFermees, a.toit, null);
      } else allumer(a, f.fiche.lumieres, options.part ?? 1, options.piece ?? null);
      acteurs.push(a);
      return true;
    };
    const autour = (p: { x: number; y: number }, r: number): Boite => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });

    ajouter(poseSol(etat.terrain), this.zone);
    const { places, puissances } = this.repartirMeubles(etat);
    const ouverts = new Set(affichage.toitsOuverts);
    const vusToits = new Set<string>();
    const opacites = new Map<string, number>();

    // Intérieurs d'abord : on saura si le toit peut s'ouvrir.
    const prets = new Map<string, boolean>();
    for (const p of places) {
      if (!p.maison) continue;
      const o = this.toits.get(p.maison.id);
      if (!o || o.t < 1) continue;
      if (!ajouter(poseMeuble(p), autour(p, 2), { seulementPreparer: true })) prets.set(p.maison.id, false);
    }
    for (const plan of etat.maisons) {
      const pose = poseMaison(plan, puissances.get(plan.id) ?? []);
      const s = this.suivis.get(pose.id);
      const f = s?.courante ? this.fiches.lire(s.courante, this.image) : undefined;
      const mur = f?.fiche.parties.find((p) => p.couche === 'mur');
      let pret = prets.get(plan.id) !== false && !!mur;
      if (f && mur && this.toits.get(plan.id)?.t === 1) {
        // Prépare les murs et le plancher sous le toit fermé, au calme.
        for (const v of mur.nuit ? this.variantes : (['jour'] as const)) if (!this.lireImage(mur, v, 0, mur.palierBase, 0, 0, pose, f.cle, ouverts.has(plan.id) ? PRIORITE.visible : PRIORITE.avance)) pret = false;
      }
      const toit = this.fondre(plan.id, ouverts.has(plan.id), pret, dt, t);
      vusToits.add(plan.id);
      opacites.set(plan.id, toit);
      const portee = Math.max(0, ...plan.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y))));
      ajouter(pose, autour(plan, portee), { toit, interieur: toit < 0.997, roles: toit < 0.5 ? ['plancher', 'mur'] : ['plancher', 'toit'] });
    }
    for (const id of this.toits.keys()) if (!vusToits.has(id)) this.toits.delete(id);

    const rangs = new Map<string, number>();
    for (const p of places) {
      const toit = p.maison ? opacites.get(p.maison.id)! : 0;
      if (toit < 0.997 || !p.pieceId) {
        const i = p.pieceId ? p.maison!.pieces.findIndex((q) => q.id === p.pieceId) : -1;
        ajouter(poseMeuble(p), autour(p, 1.5), { piece: i >= 0 ? this.piecesMonde(p.maison!)[i]! : null, part: 1 - toit });
      }
      if (p.meuble.type === 'atre_pierre' && p.maison && p.pieceId) {
        const rang = rangs.get(p.maison.id) ?? 0;
        rangs.set(p.maison.id, rang + 1);
        if (toit > 0.003) for (const pose of posesCheminee(p, p.maison, rang)) ajouter(pose, autour(p, 2.5), { toit });
      }
    }
    for (const e of etat.exterieurs) ajouter(poseExterieur(e), autour(e, 3));
    for (const tr of etat.traces) {
      const b = tr.trace.reduce<Boite>((q, p) => ({ x0: Math.min(q.x0, p.x), y0: Math.min(q.y0, p.y), x1: Math.max(q.x1, p.x), y1: Math.max(q.y1, p.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
      ajouter(poseTrace(tr), b);
    }
    return acteurs;
  }

  // ---------------------------------------------------------------- Images à coller

  /** Image d'un seul pixel, pour les aplats de couleur. */
  private uni(couleur: string): Image {
    let t = this.unis.get(couleur);
    if (!t) {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const x = c.getContext('2d')!;
      x.fillStyle = couleur;
      x.fillRect(0, 0, 1, 1);
      this.unis.set(couleur, (t = this.outils.charger(c, 1, 1, 0)));
    }
    return t;
  }

  private composer(acteurs: readonly Acteur[], env: Env, s: Scene): void {
    this.fluxImages.vider();
    const allonge = Math.hypot(env.ombre.dx, env.ombre.dy) * 1.1 + 0.05;
    for (const a of acteurs) {
      a.f.ombres.forEach((g, i) => {
        const force = g.o.role === 'toit' ? a.toit : 1;
        if (force <= 0.003) return;
        const h = g.hauteur * allonge;
        const e = a.emprise;
        for (const t of g.o.tampons) {
          if (this.images.lire(t.cle, this.image)) continue;
          // Silhouette chassée de la mémoire : on refait la fiche entière.
          this.fiches.oublier(a.f.cle);
          a.s.courante = '';
          this.manque = this.remuant = true;
        }
        s.ombres.push({ id: `${a.pose.id}~${i}`, empreinte: `${a.f.cle}|${a.pose.x}|${a.pose.y}|${a.c}|${a.sn}|${force}|${a.interieur}`, zone: { x0: e.x0 - h, y0: e.y0 - h, x1: e.x1 + h, y1: e.y1 + h }, a, g, force, tampons: [] });
      });
    }
    for (const couche of COUCHES) {
      for (const a of acteurs) {
        // La cheminée jette son ombre sur le toit ; les fenêtres luisent au pied du toit fermé.
        if (couche === 'toit' && a.pose.sujet.genre === 'cheminee') this.ombreCheminee(a, env, s);
        if (couche === 'mur' && a.toit > 0.003 && this.nuit > 0) this.pastilles(a, s);
        for (const p of a.f.fiche.parties) {
          const opacite = couche === 'toit' ? a.toit : 1;
          if (p.couche === couche && opacite > 0.003 && (couche !== 'mur' || a.interieur)) this.partie(a, p, opacite, s);
        }
      }
    }
    this.fluxImages.envoyer();
  }

  private partie(a: Acteur, p: Partie, opacite: number, s: Scene): void {
    const b = p.boite;
    const zoneLocale = this.versImage(a, s.zone);
    const visible = seTouchent(b, zoneLocale);
    const n = p.nuit ? Math.min(1, this.nuit * p.facteurNuit) : 0;
    const voulues: Variante[] = n <= 0.004 ? ['jour'] : n >= 0.996 ? ['nuit'] : ['jour', 'nuit'];
    const cle = a.f.cle;
    const priorite = p.couche === 'sol' ? PRIORITE.sol : PRIORITE.nettete;
    /** Hors de l'écran, on se sert de ce qui est là sans rien commander ni retenir. */
    const lire = (v: Variante, phase: number, q: number, c: number, l: number, prio: number): Image | undefined =>
      visible ? this.lireImage(p, v, phase, q, c, l, a.pose, cle, prio) : this.images.voir(cleImage(p, v, phase, q, c, l));

    // Le palier affiché ne change que lorsque TOUTES les cases visibles du nouveau sont prêtes.
    const voulu = a.s.brouillon ? p.palierBase : Math.max(p.palierBase, Math.min(this.palier, p.palierMax));
    let palier = a.s.paliers[p.rang] ?? p.palierBase;
    if (palier !== voulu && visible) {
      let pretes = true;
      const g = grilleDe(b, voulu);
      const seule = g.colonnes * g.lignes === 1;
      const borne = (v: number, max: number): number => (seule ? 0 : Math.max(0, Math.min(max, Math.floor((v * voulu) / TUILE))));
      for (let l = borne(zoneLocale.y0 - b.y0, g.lignes - 1); l <= borne(zoneLocale.y1 - b.y0, g.lignes - 1); l++) {
        for (let c = borne(zoneLocale.x0 - b.x0, g.colonnes - 1); c <= borne(zoneLocale.x1 - b.x0, g.colonnes - 1); c++) for (const v of voulues) if (!lire(v, 0, voulu, c, l, priorite)) pretes = false;
      }
      if (pretes) palier = a.s.paliers[p.rang] = voulu;
    }

    const g = grilleDe(b, palier);
    const seule = g.colonnes * g.lignes === 1;
    for (let l = 0; l < g.lignes; l++) {
      for (let c = 0; c < g.colonnes; c++) {
        const r: Boite = seule ? { x0: 0, y0: 0, x1: g.l / palier, y1: g.h / palier } : { x0: (c * TUILE) / palier, y0: (l * TUILE) / palier, x1: Math.min(g.l, (c + 1) * TUILE) / palier, y1: Math.min(g.h, (l + 1) * TUILE) / palier };
        const proche = visible && (seule || seTouchent({ x0: r.x0 + b.x0, y0: r.y0 + b.y0, x1: r.x1 + b.x0, y1: r.y1 + b.y0 }, zoneLocale));
        const prendre = (v: Variante, phase = 0, q = palier): Image | undefined => {
          const [cc, ll] = q === palier ? [c, l] : [0, 0];
          return proche ? lire(v, phase, q, cc, ll, phase ? PRIORITE.phases : q === p.palierBase && p.couche !== 'sol' ? PRIORITE.visible : priorite) : this.images.voir(cleImage(p, v, phase, q, cc, ll));
        };
        let q = palier;
        let ia = prendre(voulues[0]!);
        let ib = voulues[1] && prendre(voulues[1]);
        if (!ia && !ib && palier !== p.palierBase) ia = prendre(voulues[0]!, 0, (q = p.palierBase));
        // Une variante manque encore : l'autre la remplace.
        if (!ia && !ib) ia = this.images.voir(cleImage(p, voulues[0] === 'jour' ? 'nuit' : 'jour', 0, (q = p.palierBase), 0, 0));
        const melange = ia && ib ? n : 0;
        ia ??= ib;
        ib = melange ? ib : ia;
        if (!ia || !ib) continue;
        let film: Collage['film'];
        const nb = p.phases[voulues[0]!];
        if (nb > 1 && seule && voulues.length === 1 && proche) {
          const images = Array.from({ length: nb }, (_, i) => prendre(voulues[0]!, i));
          if (images.every((i): i is Image => !!i)) film = { images, pas: p.pas, cadence: p.couche === 'toit' ? 10 : 15, etape: -1 };
        }
        const u: Boite = ia.bord
          ? { x0: ia.bord / ia.l, y0: ia.bord / ia.h, x1: 1 - ia.bord / ia.l, y1: 1 - ia.bord / ia.h }
          : { x0: (r.x0 * q) / ia.l, y0: (r.y0 * q) / ia.h, x1: Math.min(1, (r.x1 * q) / ia.l), y1: Math.min(1, (r.y1 * q) / ia.h) };
        const zone = coller(this.fluxImages, a.pose, a.c, a.sn, { x0: b.x0 + r.x0, y0: b.y0 + r.y0, x1: b.x0 + r.x1, y1: b.y0 + r.y1 }, u);
        this.collage(s, a, `${a.pose.id}/${p.rang}/${palier}/${c},${l}`, FORCE[p.couche], ia, ib, melange, opacite, 6, zone, film);
      }
    }
  }

  private collage(s: Scene, acteur: Acteur, id: string, force: 0 | 1 | 2, a: Image, b: Image, melange: number, opacite: number, nombre: number, zone: Boite, film?: Collage['film']): void {
    const f = (v: number): string => v.toFixed(4);
    s.collages.push({ id, acteur, empreinte: `${a.no}|${b.no}|${f(melange)}|${f(opacite)}|${f(zone.x0)}|${f(zone.y0)}|${f(zone.x1)}|${f(zone.y1)}|${film ? 'f' : ''}`, force, a, b, melange, opacite, zone, premier: this.fluxImages.sommets - nombre, nombre, film });
  }

  /** Zone du monde, dans le repère de l'image d'un acteur. */
  private versImage(a: Acteur, z: Boite): Boite {
    const { x, y } = a.pose;
    if (!a.tourne) return { x0: z.x0 - x, y0: z.y0 - y, x1: z.x1 - x, y1: z.y1 - y };
    return boite([[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1]].map(([px, py]) => {
      const [dx, dy] = [px! - x, py! - y];
      return { x: dx * a.c + dy * a.sn, y: -dx * a.sn + dy * a.c };
    }));
  }

  private eventail(s: Scene, acteur: Acteur, id: string, pts: readonly Vec[], image: Image, opacite: number): void {
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0]!, pts[i]!, pts[i + 1]!]) this.fluxImages.ajouter(p.x, p.y, 0.5, 0.5);
    this.collage(s, acteur, id, 0, image, image, 0, opacite, (pts.length - 2) * 3, boite(pts));
  }

  private ombreCheminee(a: Acteur, env: Env, s: Scene): void {
    const h = 0.95;
    const coins = [[-0.43, -0.33], [0.43, -0.33], [0.43, 0.33], [-0.43, 0.33]].map(([x, y]) => {
      const q = tourner({ x: x!, y: y! }, a.pose.angle);
      return { x: q.x + a.pose.x, y: q.y + a.pose.y };
    });
    const tous = [...coins, ...coins.map((p) => ({ x: p.x + env.ombre.dx * h, y: p.y + env.ombre.dy * h }))];
    this.eventail(s, a, `${a.pose.id}/ombre`, enveloppe(tous), this.uni(PALETTE.fondOmbre), 0.42 * env.ombre.force * a.toit);
  }

  private pastilles(a: Acteur, s: Scene): void {
    a.f.fiche.pastilles.forEach((p, i) => {
      const pts = p.poly.map((q) => ({ x: q.x * a.c - q.y * a.sn + a.pose.x, y: q.x * a.sn + q.y * a.c + a.pose.y }));
      const [r, v, b] = lireCouleur(p.couleur);
      this.eventail(s, a, `${a.pose.id}/lueur${i}`, pts, this.uni(`rgb(${r},${v},${b})`), p.force * this.nuit * a.toit);
    });
  }

  /** Fait avancer flammes et fumées : seul leur petit rectangle est repeint. */
  private animer(): void {
    this.anime = false;
    for (const c of this.scene!.collages) {
      const f = c.film;
      if (!f || !seTouchent(c.zone, this.zone)) continue;
      this.anime = true;
      const etape = Math.floor(this.temps * f.cadence);
      if (etape === f.etape) continue;
      f.etape = etape;
      const nb = f.images.length;
      const t = (((etape / f.cadence / f.pas) % nb) + nb) % nb;
      const i = Math.floor(t);
      c.a = f.images[i]!;
      c.b = f.images[(i + 1) % nb]!;
      c.melange = t - i;
      this.jeu!.salir(c.zone, true);
    }
  }

  // ---------------------------------------------------------------- Peinture des blocs

  private utiliser(p: Programme): Programme['u'] {
    this.gl.useProgram(p.p);
    return p.u;
  }

  private dessiner(premier: number, n: number): void {
    this.gl.drawArrays(this.gl.TRIANGLES, premier, n);
    this.appels++;
  }

  /** Choisit les blocs à peindre pendant cette image, les plus utiles d'abord, sans dépasser la cadence. */
  private peindreBlocs(t: number): void {
    const jeu = this.jeu!;
    const s = this.scene!;
    this.aFinir = false;
    if (!s.solPret) return;
    const { zone, limite, soleil } = this;
    const file: { j: Jeu; b: Bloc | null; i: number; k: number; urgent: boolean; prio: number }[] = [];
    const examiner = (j: Jeu, z: Boite, base: number): void => {
      const cx = (zone.x0 + zone.x1) / 2 / j.cote - 0.5;
      const cy = (zone.y0 + zone.y1) / 2 / j.cote - 0.5;
      for (const { i, j: k } of j.cases(z, limite)) {
        const b = j.lire(i, k) ?? null;
        if (b) b.vu = this.image;
        const retard = b?.peint ? retardSoleil(b.soleil, soleil, j.px) : 0;
        const distance = Math.hypot(i - cx, k - cy) * 0.01;
        if (!b?.peint) file.push({ j, b, i, k, urgent: false, prio: base + distance });
        else if (b.sale) file.push({ j, b, i, k, urgent: b.urgent, prio: base + 1 + distance });
        else if (retard > 0.6) file.push({ j, b, i, k, urgent: false, prio: base + 2 + 1 / (1 + retard) });
      }
    };
    examiner(jeu, zone, 1);
    const visibles = file.length;
    // La carte d'ensemble passe devant tant qu'elle n'existe pas, derrière ensuite.
    examiner(this.ensemble, limite, this.ensemble.blocs.size ? 10 : 0);
    this.aFinir = file.length > 0;
    if (!visibles && t - this.zoomA > CALME && file.length < 3) {
      const m = jeu.cote * 0.9;
      examiner(jeu, { x0: Math.max(s.zone.x0, zone.x0 - m), y0: Math.max(s.zone.y0, zone.y0 - m), x1: Math.min(s.zone.x1, zone.x1 + m), y1: Math.min(s.zone.y1, zone.y1 + m) }, 20);
    }
    if (!file.length) {
      this.rendreJeu(this.ancien);
      this.ancien = null;
      return;
    }
    file.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.prio - b.prio);
    const max = this.cadence.blocs;
    let effort = 0;
    this.preparerTampons();
    for (const f of file) {
      if (!f.urgent && effort >= max) break;
      let { b } = f;
      if (!b) {
        b = { i: f.i, j: f.k, s: this.reserve.prendre(), peint: false, sale: null, urgent: false, soleil, vu: this.image };
        f.j.blocs.set(Jeu.cle(f.i, f.k), b);
      }
      effort += this.peindreBloc(f.j, b);
    }
    this.peints = Math.ceil(effort);
    if (!jeu.cases(zone, limite).some((c) => !jeu.lire(c.i, c.j)?.peint)) {
      this.rendreJeu(this.ancien);
      this.ancien = null;
    }
  }

  /** Peint un bloc, ou seulement sa partie salie. Renvoie la part de bloc peinte. */
  private peindreBloc(jeu: Jeu, bloc: Bloc): number {
    const { gl, outils } = this;
    const s = this.scene!;
    const { soleil } = this;
    const e = jeu.emprise(bloc);
    let r = { x0: 0, y0: 0, x1: BLOC, y1: BLOC };
    // Une retouche ne vaut que si le reste du bloc a (à peu près) le même soleil.
    if (bloc.peint && bloc.sale && retardSoleil(bloc.soleil, soleil, jeu.px) < 1.5) {
      const q = bloc.sale;
      r = { x0: Math.max(0, Math.floor((q.x0 - e.x0) * jeu.px / 2 - 1) * 2), y0: Math.max(0, Math.floor((q.y0 - e.y0) * jeu.px / 2 - 1) * 2), x1: Math.min(BLOC, Math.ceil((q.x1 - e.x0) * jeu.px / 2 + 1) * 2), y1: Math.min(BLOC, Math.ceil((q.y1 - e.y0) * jeu.px / 2 + 1) * 2) };
    } else bloc.soleil = soleil;
    bloc.peint = true;
    bloc.sale = null;
    bloc.urgent = false;
    if (r.x1 <= r.x0 || r.y1 <= r.y0) return 0;
    const zone: Boite = { x0: e.x0 + r.x0 / jeu.px, y0: e.y0 + r.y0 / jeu.px, x1: e.x0 + r.x1 / jeu.px, y1: e.y0 + r.y1 / jeu.px };
    const ax = (2 * jeu.px) / BLOC;
    const camera = [ax, ax, -e.x0 * ax - 1, -e.y0 * ax - 1] as const;

    gl.enable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    const ombres = soleil.force > 0.01 ? s.ombres.filter((o) => seTouchent(o.zone, { x0: zone.x0 - 2 / jeu.px, y0: zone.y0 - 2 / jeu.px, x1: zone.x1 + 2 / jeu.px, y1: zone.y1 + 2 / jeu.px })) : [];
    if (ombres.length) {
      outils.viser(outils.surfaces.ombres, BLOC / 2, BLOC / 2);
      // Un point de plus tout autour : le lissage lit aussi les voisins, qui dateraient sinon du bloc précédent.
      gl.scissor(r.x0 / 2 - 1, r.y0 / 2 - 1, (r.x1 - r.x0) / 2 + 2, (r.y1 - r.y0) / 2 + 2);
      this.peindreOmbres(ombres, camera);
      outils.resoudre(outils.surfaces.ombres);
    }

    outils.viser(bloc.s, BLOC, BLOC);
    gl.scissor(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.utiliser(outils.image);
    gl.uniform4f(u.uCamera!, ...camera);
    gl.uniform1i(u.uA!, 0);
    gl.uniform1i(u.uB!, 1);
    gl.uniform1i(u.uOmbres!, 2);
    gl.uniform3fv(u.uTeinteOmbre!, versRvb(PALETTE.ombre));
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, outils.surfaces.ombres.tex);
    gl.bindVertexArray(this.fluxImages.vao);
    const f = ombres.length ? soleil.force : 0;
    let b: Image | null = null;
    for (const c of s.collages) {
      if (!seTouchent(c.zone, zone)) continue;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, c.a.tex);
      if (c.melange > 0 ? c.b !== b : !b) {
        b = c.b;
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, b.tex);
      }
      gl.uniform4f(u.uReglage!, c.melange, c.opacite, c.force === 2 ? f : 0, c.force ? f : 0);
      this.dessiner(c.premier, c.nombre);
    }
    gl.disable(gl.SCISSOR_TEST);
    return Math.max(0.15, ((r.x1 - r.x0) * (r.y1 - r.y0)) / (BLOC * BLOC));
  }

  private peindreOmbres(ombres: readonly OmbrePosee[], camera: readonly [number, number, number, number]): void {
    const { gl, outils, soleil } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    // Deux ombres qui se croisent n'assombrissent pas deux fois : on garde la plus forte.
    gl.blendEquation(gl.MAX);
    const u = this.utiliser(outils.ombre);
    gl.uniform4f(u.uCamera!, ...camera);
    gl.uniform2f(u.uSoleil!, soleil.dx, soleil.dy);
    let tampons = false;
    for (const { a, g, force, tampons: t } of ombres) {
      tampons ||= t.length > 0;
      const m = g.o.maillage;
      if (!m) continue;
      gl.uniform4f(u.uPose!, a.c, a.sn, a.pose.x, a.pose.y);
      gl.uniform4f(u.uCouleur!, g.o.groupe === 'A' ? force : 0, g.o.groupe === 'B' ? force : 0, 0, 1);
      if (!g.vaoPochoir) {
        gl.bindVertexArray(g.vao);
        this.dessiner(0, m.libres + m.hors + m.dedans);
        continue;
      }
      // Pochoir des pièces : l'ombre des murs est longue dehors, courte dedans.
      const pochoir = (): void => {
        gl.colorMask(false, false, false, false);
        gl.stencilFunc(gl.ALWAYS, 0, 1);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT);
        gl.bindVertexArray(g.vaoPochoir);
        this.dessiner(0, m.pochoir.length / 3);
        gl.colorMask(true, true, true, true);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      };
      gl.enable(gl.STENCIL_TEST);
      gl.stencilMask(1);
      pochoir();
      gl.bindVertexArray(g.vao);
      gl.stencilFunc(gl.EQUAL, 0, 1);
      if (m.hors) this.dessiner(m.libres, m.hors);
      gl.stencilFunc(gl.EQUAL, 1, 1);
      if (m.dedans && a.interieur) this.dessiner(m.libres + m.hors, m.dedans);
      pochoir();
      gl.disable(gl.STENCIL_TEST);
      if (m.libres) {
        gl.bindVertexArray(g.vao);
        this.dessiner(0, m.libres);
      }
    }
    if (!tampons) return;
    const v = this.utiliser(outils.tampon);
    gl.uniform1i(v.uA!, 0);
    gl.uniform4f(v.uCamera!, ...camera);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.fluxTampons.vao);
    for (const { g, force, tampons: liste } of ombres) {
      for (const t of liste) {
        gl.uniform4f(v.uCouleur!, g.o.groupe === 'A' ? force : 0, g.o.groupe === 'B' ? force : 0, 0, 1);
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        this.dessiner(t.premier, t.nombre);
      }
    }
  }

  private tamponsPour: { scene: Scene; soleil: Soleil } | null = null;

  /** Place les silhouettes de feuillage pour le soleil du moment. */
  private preparerTampons(): void {
    const { soleil } = this;
    const s = this.scene!;
    const p = this.tamponsPour;
    if (p?.scene === s && p.soleil.dx === soleil.dx && p.soleil.dy === soleil.dy) return;
    this.tamponsPour = { scene: s, soleil };
    this.fluxTampons.vider();
    const longueur = Math.hypot(soleil.dx, soleil.dy);
    for (const o of s.ombres) {
      const { a } = o;
      o.tampons = [];
      for (const t of o.g.o.tampons) {
        const image = this.images.voir(t.cle);
        if (!image) continue;
        const d = (a.tourne ? Math.atan2(a.sn, a.c) : 0) + t.angle;
        const [c, sn] = [Math.cos(d), Math.sin(d)];
        const x = t.x * a.c - t.y * a.sn + a.pose.x;
        const y = t.x * a.sn + t.y * a.c + a.pose.y;
        const n = Math.max(1, Math.ceil((longueur * (t.haut - t.bas)) / t.pas));
        const premier = this.fluxTampons.sommets;
        for (let k = 0; k <= n; k++) {
          const q = k / n;
          const h = t.bas + (t.haut - t.bas) * q;
          const e = t.echelle * (1 - t.pointe * q * q);
          const b = t.boite;
          coller(this.fluxTampons, { x: x + soleil.dx * h, y: y + soleil.dy * h }, c, sn, { x0: b.x0 * e, y0: b.y0 * e, x1: b.x1 * e, y1: b.y1 * e }, { x0: 0, y0: 0, x1: 1, y1: 1 });
        }
        o.tampons.push({ tex: image.tex, premier, nombre: this.fluxTampons.sommets - premier });
      }
    }
    this.fluxTampons.envoyer();
  }

  // ---------------------------------------------------------------- Écran

  private repereDe(px: number): Repere {
    const ax = (2 * this.cam.echelle) / this.largeur;
    const ay = (-2 * this.cam.echelle) / this.hauteur;
    return { ax, ay, bx: -this.cam.cx * ax, by: -this.cam.cy * ay, px };
  }

  /** Pose les blocs à l'écran, sous la lumière du moment. */
  private afficherEcran(env: Env): void {
    const { gl, outils, zone } = this;
    const L = this.canvas.width;
    const H = this.canvas.height;
    const plein = this.repereDe(this.cam.echelle * this.ratio);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    const ambiance = versRvb(env.ambiance);
    const nuit = env.nuit > 0.004;
    this.fluxHalos.vider();
    if (nuit) this.peindreLumieres(env, ambiance, plein, Math.ceil(L / REDUCTION_LUMIERE), Math.ceil(H / REDUCTION_LUMIERE));

    // Blocs à l'échelle du moment ; là où il en manque, un morceau de l'ancienne échelle, sinon de la carte d'ensemble.
    // Chaque pixel n'est ainsi peint qu'une fois.
    const jeu = this.jeu!;
    this.fluxBlocs.vider();
    const lots: { tex: WebGLTexture; premier: number }[] = [];
    const reelle = this.cam.echelle * this.ratio;
    let ox = L / 2 - this.cam.cx * reelle;
    let oy = H / 2 - this.cam.cy * reelle;
    // À l'échelle exacte, on se cale sur les pixels : l'image est recopiée telle quelle, parfaitement nette.
    if (Math.abs(jeu.px / reelle - 1) < 1e-4) [ox, oy] = [Math.round(ox), Math.round(oy)];
    const remplir = (z: Boite, niveaux: readonly (Jeu | null)[]): void => {
      const [j, ...suite] = niveaux;
      if (j === undefined) return;
      if (j === null) return remplir(z, suite);
      for (const c of j.cases(z, this.limite)) {
        const [x, y] = [c.i * j.cote, c.j * j.cote];
        const r: Boite = { x0: Math.max(z.x0, x), y0: Math.max(z.y0, y), x1: Math.min(z.x1, x + j.cote), y1: Math.min(z.y1, y + j.cote) };
        if (r.x1 - r.x0 < 1e-6 || r.y1 - r.y0 < 1e-6) continue;
        const b = j.lire(c.i, c.j);
        if (!b?.peint) {
          remplir(r, suite);
          continue;
        }
        const u = (v: number, o: number): number => ((v - o) * j.px + 1) / BLOC;
        lots.push({ tex: b.s.tex, premier: this.fluxBlocs.sommets });
        coller(this.fluxBlocs, { x: ox, y: oy }, 1, 0, { x0: r.x0 * reelle, y0: r.y0 * reelle, x1: r.x1 * reelle, y1: r.y1 * reelle }, { x0: u(r.x0, x), y0: u(r.y0, y), x1: u(r.x1, x), y1: u(r.y1, y) });
      }
    };
    remplir({ x0: zone.x0 - 1 / reelle, y0: zone.y0 - 1 / reelle, x1: zone.x1 + 1 / reelle, y1: zone.y1 + 1 / reelle }, [jeu, this.ancien, this.ensemble]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, L, H);
    const fond = versRvb(melanger(FOND_JOUR, FOND_NUIT, Math.round(env.nuit * 64) / 64));
    gl.clearColor(...fond, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const u = this.utiliser(nuit ? outils.ecran.nuit : outils.ecran.jour);
    gl.uniform4f(u.uCamera!, 2 / L, -2 / H, -1, 1);
    gl.uniform1i(u.uA!, 0);
    gl.uniform3f(u.uFond!, ...fond);
    if (nuit) {
      gl.uniform1i(u.uLumiere!, 3);
      gl.uniform1i(u.uPaleur!, 4);
      const [vr, vv, vb] = versRvb(VOILE_NUIT);
      gl.uniform3f(u.uVoile!, vr * env.nuit, vv * env.nuit, vb * env.nuit);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, outils.surfaces.lumiere.tex);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, outils.surfaces.paleur.tex);
    } else gl.uniform3f(u.uAmbiance!, ...ambiance);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    this.fluxBlocs.envoyer();
    for (const lot of lots) {
      gl.bindTexture(gl.TEXTURE_2D, lot.tex);
      this.dessiner(lot.premier, 6);
    }
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    if (this.fluxHalos.n) {
      gl.blendFunc(gl.ONE, gl.ONE);
      this.utiliser(outils.lumiere.halo);
      this.fluxHalos.envoyer();
      this.dessiner(0, this.fluxHalos.sommets);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private peindreLumieres(env: Env, ambiance: readonly [number, number, number], plein: Repere, l: number, h: number): void {
    const { gl, outils } = this;
    const visibles: LumierePosee[] = [];
    if (env.nuit > 0.02) {
      for (const { l: lum, part } of this.scene!.lumieres) {
        const v = vacillement(lum, this.temps);
        const rayon = lum.rayon * (0.5 + 0.5 * v);
        if (rayon > 0 && !seTouchent({ x0: lum.x - rayon * 1.2, y0: lum.y - rayon * 1.2, x1: lum.x + rayon * 1.2, y1: lum.y + rayon * 1.2 }, this.zone)) continue;
        if (lum.scintille) this.anime = true;
        visibles.push({ l: lum, rayon, force: lum.intensite * env.nuit * v * part });
      }
    }
    this.fluxCarte.vider();
    this.fluxPlus.vider();
    this.fluxMoins.vider();
    ecrireLumieres(visibles, { ...plein, px: plein.px / REDUCTION_LUMIERE }, this.fluxCarte, this.fluxPlus, this.fluxMoins);
    ecrireHalos(visibles, plein, this.fluxHalos);
    const passe = (flux: Flux, p: Programme): void => {
      if (!flux.n) return;
      this.utiliser(p);
      flux.envoyer();
      this.dessiner(0, flux.sommets);
    };
    gl.blendEquation(gl.FUNC_ADD);
    outils.viser(outils.surfaces.lumiere, l, h);
    gl.clearColor(...ambiance, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    passe(this.fluxCarte, outils.lumiere.lumiere);

    outils.viser(outils.surfaces.paleur, l, h);
    gl.clearColor(PALEUR_AVANT * env.nuit, PALEUR_APRES * env.nuit, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    passe(this.fluxPlus, outils.lumiere.paleurPlus);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    passe(this.fluxMoins, outils.lumiere.paleurMoins);
  }

  // ---------------------------------------------------------------- Guides

  private peindreGuides(etat: EtatJeu, affichage: Affichage, env: Env): void {
    const { gl, outils } = this;
    const { largeur, hauteur } = etat.terrain;
    const px = this.cam.echelle * this.ratio;
    const k = this.ratio;
    const versPx = (p: Vec): Vec => {
      const q = mondeVersEcran(this.cam, this.largeur, this.hauteur, p);
      return { x: q.x * k, y: q.y * k };
    };
    if (affichage.grille) {
      const pas = Math.max(0.05, affichage.pasGrille ?? 0.5);
      const fondu = (m: number, a: number, b: number): number => adoucir(Math.max(0, Math.min(1, (m * this.cam.echelle - a) / (b - a))));
      const { ax, ay, bx, by } = this.repereDe(px);
      this.fluxGrille.vider();
      for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) this.fluxGrille.ajouter(x * largeur * ax + bx, y * hauteur * ay + by, x * largeur, y * hauteur);
      const u = this.utiliser(outils.grille);
      gl.uniform1f(u.uPas!, pas);
      gl.uniform1f(u.uPx!, px);
      gl.uniform1f(u.uRatio!, k);
      const [r, v, b] = versRvb(melanger(PALETTE.encre, '#cfc6ee', env.nuit > 0.5 ? 1 : 0));
      gl.uniform3f(u.uCouleur!, r, v, b);
      gl.uniform3f(u.uForces!, 0.17 * fondu(pas, 9, 18), 0.3 * fondu(1, 8, 16), 0.42);
      this.fluxGrille.envoyer();
      this.dessiner(0, 6);
    }

    const g = this.fluxGuides;
    g.vider();
    const bord = [{ x: 0, y: 0 }, { x: largeur, y: 0 }, { x: largeur, y: hauteur }, { x: 0, y: hauteur }].map(versPx);
    for (const [demi, c] of [[1.7, [0.1, 0.06, 0.07, 0.6]], [0.6, [1, 0.93, 0.76, 0.5]]] as const) bord.forEach((p, i) => ligne(g, p, bord[(i + 1) % 4]!, demi * k, c));
    // Les poignées passent toujours devant les traits.
    const etiquettes: { texte: string; p: Vec }[] = [];
    const ordre = [...affichage.marques].sort((a, b) => Number(a.points.length === 1) - Number(b.points.length === 1));
    for (const m of ordre) {
      const pts = m.points.map(versPx);
      if (!pts.length) continue;
      marquer(g, m, pts, k);
      if (m.style === 'selection') this.anime = true;
      if (m.texte) etiquettes.push({ texte: m.texte, p: placeTexte(m, pts, k) });
    }
    const u = this.utiliser(outils.guide);
    gl.uniform2f(u.uTaille!, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uGlisse!, (this.temps * 9 * k) % (1000 * k));
    gl.uniform1f(u.uRatio!, k);
    g.envoyer();
    this.dessiner(0, g.sommets);
    if (!etiquettes.length) return;

    this.fluxTextes.vider();
    const lots = etiquettes.map(({ texte, p }) => {
      const cle = `${texte}|${k}`;
      let i = this.textes.lire(cle, this.image);
      if (!i) {
        const c = peindreTexte(texte, k);
        this.textes.ecrire(cle, (i = this.outils.charger(c, c.width, c.height, 0)), c.width * c.height * 4, this.image);
      }
      // Calée sur des pixels entiers et gardée dans l'écran : le texte reste net et lisible.
      const x = Math.round(Math.max(4, Math.min(this.canvas.width - i.l - 4, p.x - i.l / 2)));
      const y = Math.round(Math.max(4, Math.min(this.canvas.height - i.h - 4, p.y - i.h / 2)));
      coller(this.fluxTextes, { x, y }, 1, 0, { x0: 0, y0: 0, x1: i.l, y1: i.h }, { x0: 0, y0: 0, x1: 1, y1: 1 });
      return i.tex;
    });
    this.textes.evincer(this.image);
    const v = this.utiliser(outils.image);
    gl.uniform4f(v.uCamera!, 2 / this.canvas.width, -2 / this.canvas.height, -1, 1);
    gl.uniform1i(v.uA!, 0);
    gl.uniform1i(v.uB!, 1);
    gl.uniform1i(v.uOmbres!, 2);
    gl.uniform4f(v.uReglage!, 0, 1, 0, 0);
    this.fluxTextes.envoyer();
    lots.forEach((tex, i) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      this.dessiner(i * 6, 6);
    });
  }
}

/** Écrit un rectangle tourné puis posé en `o` ; renvoie la place qu'il occupe. */
function coller(f: Flux, o: Vec, c: number, s: number, r: Boite, u: Boite): Boite {
  const xa = r.x0 * c - r.y0 * s + o.x, ya = r.x0 * s + r.y0 * c + o.y;
  const xb = r.x1 * c - r.y0 * s + o.x, yb = r.x1 * s + r.y0 * c + o.y;
  const xc = r.x1 * c - r.y1 * s + o.x, yc = r.x1 * s + r.y1 * c + o.y;
  const xd = r.x0 * c - r.y1 * s + o.x, yd = r.x0 * s + r.y1 * c + o.y;
  f.ajouter(xa, ya, u.x0, u.y0, xb, yb, u.x1, u.y0, xc, yc, u.x1, u.y1, xa, ya, u.x0, u.y0, xc, yc, u.x1, u.y1, xd, yd, u.x0, u.y1);
  return { x0: Math.min(xa, xb, xc, xd), y0: Math.min(ya, yb, yc, yd), x1: Math.max(xa, xb, xc, xd), y1: Math.max(ya, yb, yc, yd) };
}
