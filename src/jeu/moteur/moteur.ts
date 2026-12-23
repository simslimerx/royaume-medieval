import type { PlanMaison } from '../../modele/plan';
import type { Couche, Env, Lumiere, Vec } from '../../rendu/contrat';
import { texteLibreDe } from '../../donnees/mobilier';
import { ancreTexteTrace } from '../../rendu/mobilier';
import { envPourHeure } from '../../rendu/env';
import { type Boite, boite, tourner } from '../../rendu/formes';
import { REFLET_METAL } from '../../rendu/metaux';
import { PALETTE, lireCouleur, melanger } from '../../rendu/palette';
import { PALEUR_APRES, PALEUR_AVANT, VOILE_NUIT, vacillement } from '../../rendu/pipeline';
import type { Affichage, Camera, EtatJeu, Marque, Moteur } from '../contrat';
import { type Fiche, type Livraison, type OmbreFaite, type Partie, type Variante, cleImage } from './atelier';
import { BLOC, type Bloc, Cadence, Jeu, Reserve, type Soleil, UTILE, retardSoleil, unir } from './blocs';
import { CacheBorne } from './cache';
import { TUILE, choisirPalier, ecranVersMonde, grilleDe, mondeVersEcran, seTouchent, zoneVisible } from './camera';
import { Chantier, PRIORITE } from './chantier';
import { Corbeille } from './corbeille';
import { Chronometre, type Diagnostic, Finesse } from './diagnostic';
import { ATTRIBUTS_LUMIERE, Atelier3D, FLOTTANTS_GUIDE, FLOTTANTS_IMAGE, FLOTTANTS_LUMIERE, Flux, type Image, type Passe, type Programme } from './gl';
import { type Etiquette, type ModeEtiquettes, DESSOUS, HAUTEUR_PIED, LARGEUR_PIED, MARGES_DEFAUT, type Marges, POLICE, mesurerEtiquette, peindreEtiquette, peindrePied, rangerEtiquettes } from './etiquettes';
import { ligne, marquer, peindreTexte, placeTexte } from './guides';
import { FLAMMES_MAX, type LumierePosee, ecrireLumiere, porteeDe, versRvb } from './lumieres-gl';
import { type Repartition, contient, enveloppe, repartir, versMonde } from './placement';
import { CRANS_HEURE, type Pose, type Sujet, angleDe, poseExterieur, poseMaison, poseMeuble, poseSol, poseTrace, posesCheminee, zoneModifiee } from './sujets';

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
  /** Dernier brouillon parti : son heure et sa clé. */
  commande: number;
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
  /** Reflet de métal : s'ajoute à ce qui est dessous. */
  reflet: boolean;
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
  /** Images des silhouettes de feuillage, tenues par la scène tant qu'elle est affichée. */
  silhouettes: Map<string, Image>;
  /** Tampons de feuillage préparés pour le soleil du moment. */
  tampons: { tex: WebGLTexture; premier: number; nombre: number }[];
}

/** Tout ce qui est posé sur le terrain, prêt à peindre dans les blocs. Refait seulement si quelque chose change. */
interface Scene {
  collages: Collage[];
  ombres: OmbrePosee[];
  lumieres: LumierePosee[];
  /** Ce que chaque lumière peut toucher, et les flammes, dans l'ordre de leur numéro. */
  portees: Boite[];
  flammes: Lumiere[];
  /** Résumé des lumières : s'il n'a pas changé, celles de la scène précédente restent en place. */
  cleLumieres: string;
  nbActeurs: number;
  zone: Boite;
  palier: number;
  nuit: number;
  soleil: Soleil;
  solPret: boolean;
  heure: number;
  /** Une horloge est posée : la scène suit l'heure de plus près. */
  horloges: boolean;
  /** Une cheminée est visible : son ombre sur le toit suit le soleil. */
  cheminees: boolean;
  /** 1, ou `GAIN_REFLET` s'il y a des métaux qui brillent. */
  gain: number;
}

/** Un métal peut dépasser le blanc avant d'être assombri par la nuit : les blocs lui gardent cette marge. */
const GAIN_REFLET = 1 + REFLET_METAL;

const COUCHES: readonly Couche[] = ['sol', 'plancher', 'tapis', 'meuble', 'mur', 'exterieurBas', 'exterieurHaut', 'toit'];
const FORCE: Record<Couche, 0 | 1 | 2> = { sol: 2, plancher: 2, tapis: 2, meuble: 1, mur: 0, exterieurBas: 0, exterieurHaut: 0, toit: 0 };
/** Carte d'ensemble : grossière, toujours là, elle bouche les trous quand on file à travers la carte. */
const PX_ENSEMBLE = 20;
/** Les cartes de lumière sont petites : une lueur est floue par nature. */
const REDUCTION_LUMIERE = 4;
/** Carreaux par côté de bloc, pour séparer ce qu'une lampe touche du reste. */
const CARREAUX = 4;
/** Crans de l'heure auxquels vitres et lanternes changent de mélange jour / nuit. */
const CRANS_NUIT = 32;
/** Au-delà du terrain, les couronnes d'arbres et la marge d'herbe dépassent encore un peu, en mètres. */
const DEBORD = 4;
const FONDU_TOIT = 250;
/** Au plus, un toit attend ce temps (ms) que ses meubles soient prêts : mieux vaut un instant fermé qu'une maison qui se remplit. */
const ATTENTE_TOIT = 4000;
const FOND_JOUR = '#2b2420';
const FOND_NUIT = '#15141f';
/** Pendant un geste sur une maison, images plus légères : elles arrivent plus vite derrière le doigt. */
const PALIER_GESTE = 45;
/** Sans aucun geste depuis ce temps (ms), le moteur se met au repos. */
const REPOS_APRES = 1000;
/**
 * Au repos, écart minimal entre deux images, en ms. `vivant` : une fumée, une flamme ou une lampe qui scintille est à
 * l'écran, environ dix images par seconde, sinon le jeu a l'air bloqué. `calme` : rien d'animé, trois au plus.
 * (Un peu moins de 100 : l'écran bat toutes les 16,7 ms, il ne faut pas manquer le sixième battement.)
 */
const CADENCE_REPOS = { vivant: 95, calme: 330 } as const;
/** Écart entre deux images (ms) quand on n'attend que les ouvriers et que l'affichage leur prendrait le processeur. */
const CADENCE_ATTENTE = 200;
/** Au repos, une ombre peut retarder d'un pixel CSS avant qu'on repeigne, et pas plus souvent que `PASSAGE_OMBRES` (ms). */
const RETARD_REPOS = 1;
const PASSAGE_OMBRES = 480;
const CALME = 170;
/** Blocs par image à partir desquels la carte graphique est jugée à l'aise. */
const CADENCE_AISEE = 8;
const ESPACE_BROUILLONS = 85;
/** Blocs gardés à l'échelle du moment (256 Ko chacun). */
const BLOCS_GARDES = 110;
/** Octets envoyés à la carte graphique par image : au-delà, on attend l'image suivante. */
const BUDGET_ENVOI = 1_300_000;

const adoucir = (t: number): number => t * t * (3 - 2 * t);
/** Même terrain, à l'horloge près : le temps qui passe donne un nouvel état à chaque image sans rien changer d'autre. */
const memeEtat = (a: EtatJeu | null, b: EtatJeu): boolean => a === b || (!!a && a.maisons === b.maisons && a.meubles === b.meubles && a.exterieurs === b.exterieurs && a.traces === b.traces && a.terrain === b.terrain);
/** L'interface refait souvent ses marques à chaque image : on compare ce qu'elles disent. */
const memesMarques = (a: readonly Marque[], b: readonly Marque[]): boolean =>
  a === b || (a.length === b.length && a.every((m, i) => {
    const n = b[i]!;
    return m === n || (m.style === n.style && m.texte === n.texte && m.ferme === n.ferme && m.points.length === n.points.length && m.points.every((p, k) => p.x === n.points[k]!.x && p.y === n.points[k]!.y));
  }));
const memesListes = <T>(a: readonly T[], b: readonly T[]): boolean => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

export class MoteurGl implements MoteurJeu {
  private outils: Atelier3D;
  private fluxImages: Flux;
  private fluxTampons: Flux;
  private fluxBlocs: Flux;
  private fluxTextes: Flux;
  private fluxLumieres: Flux;
  private readonly flammes = new Float32Array(FLAMMES_MAX);
  private fluxGuides: Flux;
  private fluxGrille: Flux;

  private readonly images: CacheBorne<Image>;
  private readonly fiches: CacheBorne<FicheGl>;
  private readonly imagesJetees: Corbeille<Image>;
  private readonly fichesJetees: Corbeille<FicheGl>;
  private readonly textes: CacheBorne<Image>;
  private readonly unis = new Map<string, Image>();
  private readonly chantier: Chantier;
  private readonly chrono = new Chronometre();
  private readonly finesse = new Finesse();

  private readonly suivis = new Map<string, Suivi>();
  /** Fiches demandées : pour quel objet, et dans quel ordre. */
  private readonly demandees = new Map<string, { id: string; serie: number; sansAngle: string; brouillon: boolean; debut: number; sujet: Sujet }>();
  private readonly toits = new Map<string, { t: number; attente: number }>();
  private readonly pieces = new WeakMap<PlanMaison, Vec[][]>();

  private largeur = 300;
  private hauteur = 150;
  private densiteVoulue = 1;
  private ratio = 1;
  /** Affiché à pleine densité : toujours le cas au repos, quel que soit l'appareil. */
  private net = true;
  /** Blocs à pleine densité, peints en coulisse dès que le geste s'arrête. */
  private prochain: Jeu | null = null;
  private retaille = true;
  private image = 0;
  private serie = 0;
  private palier = 0;
  private echelleAvant = 0;
  private zoomA = -Infinity;
  private instant = 0;
  private perdu = false;
  private detruit = false;

  private scene: Scene | null = null;
  /** Étiquettes des pancartes, gardées d'une image à l'autre : c'est ce qui les rend stables. */
  private etiquettes: Etiquette[] = [];
  private etiquettesBougent = false;
  private sourcesEtiquettes: { exterieurs: unknown; traces: unknown; toits: string } | null = null;
  private regle: CanvasRenderingContext2D | null = null;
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
  /** État de la dernière scène montée. */
  private vuAvant: EtatJeu | null = null;
  /** La scène ne correspond plus à ce qu'on demande : à remonter dès que possible. */
  private aRefaire = true;
  /** Un toit s'ouvre ou se ferme. */
  private fondu = false;
  private reporte = false;
  /** Grande retouche peinte en coulisse sur plusieurs images, puis montrée d'un coup. */
  private lot: { jeu: Jeu; reste: { j: Jeu; bloc: Bloc }[]; faits: { bloc: Bloc; neuf: Bloc }[]; images: number } | null = null;
  /** Le contenu vient de changer (geste, toit) : tout ce qu'on en voit doit changer dans la même image. */
  private contenuChange = false;
  /** Dernières images reçues : ce qu'elles changent se peint à plein débit, même sans geste (au chargement). */
  private arriveeA = -Infinity;
  /** Un toit attend que l'intérieur soit peint. */
  private toitAttend = false;
  /** Il manquait un morceau de terrain à l'écran dans la scène précédente ; et dans celle qu'on monte. */
  private solTroue = true;
  private trouSol = false;
  /** Scène dont les lumières sont affichées : elles changent en même temps que les blocs. */
  private eclairee: Scene | null = null;
  /** Dernière carte de lumière peinte. Attachée au monde, elle sert plusieurs images de suite si l'appareil peine. */
  private carte: { zone: Boite; px: number; image: number; nuit: number; cle: string } | null = null;
  private toitsAvant: readonly string[] = [];
  private avant: { etat: EtatJeu; cx: number; cy: number; e: number; affichage: Affichage } | null = null;
  /** Quelque chose bouge tout seul à l'écran : fumée, flamme, lampe qui scintille. */
  private vivant = false;
  private remuant = false;
  private manque = false;
  /** Le joueur ne touche à rien : on ne redessine que ce que l'heure ou les flammes changent vraiment. */
  private repos = false;
  private dessineA = -Infinity;
  private activite = 0;
  private envDessine: Env | null = null;
  private ombresEnRetard = false;
  private ombresA = -Infinity;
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
    this.imagesJetees = new Corbeille((i) => gl.deleteTexture(i.tex));
    this.fichesJetees = new Corbeille((f) => {
      for (const o of f.ombres) {
        gl.deleteVertexArray(o.vao);
        gl.deleteVertexArray(o.vaoPochoir);
        gl.deleteBuffer(o.vbo);
        gl.deleteBuffer(o.vboPochoir);
      }
    });
    // La scène affichée peut encore se servir de ce que les caches oublient : rien n'est détruit avant la suivante.
    this.images = new CacheBorne((options.memoireMo ?? (memoireAppareil <= 4 ? 64 : 96)) * 1e6, (i) => {
      i.morte = true;
      this.imagesJetees.jeter(i);
    });
    this.textes = new CacheBorne(16e6, (i) => gl.deleteTexture(i.tex));
    this.fiches = new CacheBorne(500, (f) => this.fichesJetees.jeter(f));
    this.outils = new Atelier3D(gl);
    this.reserve = new Reserve(this.outils);
    ({ fluxImages: this.fluxImages, fluxTampons: this.fluxTampons, fluxBlocs: this.fluxBlocs, fluxTextes: this.fluxTextes, fluxLumieres: this.fluxLumieres, fluxGuides: this.fluxGuides, fluxGrille: this.fluxGrille } = this.creerFlux());
    this.chantier = new Chantier(undefined, options.sansOuvrier);
    canvas.addEventListener('webglcontextlost', this.surPerte);
    canvas.addEventListener('webglcontextrestored', this.surRetour);
  }

  private creerFlux(): Record<'fluxImages' | 'fluxTampons' | 'fluxBlocs' | 'fluxTextes' | 'fluxLumieres' | 'fluxGuides' | 'fluxGrille', Flux> {
    const { gl } = this;
    const images = (): Flux => new Flux(gl, FLOTTANTS_IMAGE, [4]);
    return { fluxImages: images(), fluxTampons: images(), fluxBlocs: images(), fluxTextes: images(), fluxLumieres: new Flux(gl, FLOTTANTS_LUMIERE, ATTRIBUTS_LUMIERE), fluxGuides: new Flux(gl, FLOTTANTS_GUIDE, [4, 3, 4]), fluxGrille: new Flux(gl, 4, [4]) };
  }

  private readonly surPerte = (e: Event): void => {
    e.preventDefault();
    this.perdu = true;
    // Maintenant, et non au retour : ces objets n'appartiendront plus au nouveau contexte.
    this.oublierTout();
  };

  private oublierTout(): void {
    this.images.vider();
    this.textes.vider();
    this.fiches.vider();
    this.imagesJetees.vider(new Set());
    this.fichesJetees.vider(new Set());
  }

  /** Le téléphone a repris la carte graphique (application mise de côté) : tout est recréé, l'état du jeu n'a rien perdu. */
  private readonly surRetour = (): void => {
    if (this.detruit) return;
    this.unis.clear();
    this.suivis.clear();
    this.demandees.clear();
    this.lot = null;
    this.eclairee = this.carte = null;
    this.aRefaire = true;
    this.outils = new Atelier3D(this.gl);
    this.reserve = new Reserve(this.outils);
    this.jeu = this.ancien = this.prochain = this.scene = null;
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
    // Jamais moins d'un pixel de canevas par pixel CSS : en dessous, la carte devient floue.
    this.ratio = this.net ? this.densiteVoulue : Math.max(Math.min(1, this.densiteVoulue), this.densiteVoulue * this.finesse.part);
    const l = Math.max(1, Math.round(this.largeur * this.ratio));
    const h = Math.max(1, Math.round(this.hauteur * this.ratio));
    if (this.canvas.width !== l) this.canvas.width = l;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.retaille = true;
  }

  ecranVersMonde(camera: Camera, p: Vec): Vec {
    return ecranVersMonde(camera, this.largeur, this.hauteur, p);
  }

  mondeVersEcran(camera: Camera, p: Vec): Vec {
    return mondeVersEcran(camera, this.largeur, this.hauteur, p);
  }

  pret(): boolean {
    return !this.manque && !this.remuant && !this.toitAttend && !this.aFinir && !this.etiquettesBougent && this.net && this.chantier.enAttente === 0 && this.chantier.livrees === 0 && this.image > 0;
  }

  diagnostic(): Diagnostic {
    return {
      ...this.chrono.lire(performance.now()),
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
    this.oublierTout();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  rendre(etat: EtatJeu, camera: Camera, affichage: Affichage, tempsS: number): void {
    if (this.detruit || this.perdu) return;
    const t = performance.now();
    const ecart = this.chrono.debut(t);
    const vu = affichage.apercu ?? etat;
    const { heure } = etat.horloge;
    if (!this.aRedessiner(vu, heure, camera, affichage, t)) return;
    this.dessineA = t;
    this.retaille = false;
    // Seuls les gestes disent si l'appareil suit : au repos, on dessine peu et la mesure ne vaudrait rien.
    const actif = t - this.activite < CALME;
    if (this.options.finesseAuto !== false) {
      const change = actif && this.finesse.noter(ecart, t);
      const net = this.finesse.part === 1 || (this.net && !actif);
      if (change || net !== this.net) {
        this.net = net;
        this.ajusterCanevas();
        this.retaille = false;
      }
    }

    this.image++;
    this.cadence.noter(ecart, this.peints);
    const dt = Math.min(100, t - this.instant);
    this.instant = t;
    this.temps = tempsS;
    this.appels = this.peints = 0;
    const nouveauPalier = this.regler(camera, t);
    const env = envPourHeure(heure, { pxParM: this.palier, temps: tempsS });
    this.soleil = env.ombre;
    this.envDessine = env;
    const cran = env.nuit <= 0.004 ? 0 : Math.max(1, Math.round(env.nuit * CRANS_NUIT)) / CRANS_NUIT;

    const s = this.scene;
    const derive = s ? Math.hypot(s.soleil.dx - env.ombre.dx, s.soleil.dy - env.ombre.dy) + Math.abs(s.soleil.force - env.ombre.force) : 0;
    const z = this.zone;
    const sorti = !s || z.x0 < s.zone.x0 || z.y0 < s.zone.y0 || z.x1 > s.zone.x1 || z.y1 > s.zone.y1;
    // Pendant une grande retouche, la scène ne bouge plus : la suivante partira de l'état du moment.
    if (this.lot && (sorti || this.lot.jeu !== this.jeu)) this.finirLot();
    const arrivages = !this.lot && this.recevoir(t);
    this.aRefaire ||= arrivages || nouveauPalier;
    const memeCadre = !sorti && !this.aRefaire && !this.toitAttend && !this.fondu && derive <= 0.04 && cran === s.nuit && memesListes(this.toitsAvant, affichage.toitsOuverts);
    // Ranger de grosses images a déjà pris du temps : la scène attendra l'image suivante.
    const souffler = arrivages && !sorti && !this.reporte && performance.now() - t > 3;
    this.reporte = souffler;
    if (this.lot || souffler || (memeCadre && this.remuant && this.suivreGeste(vu, t))) {
      // Rien à remonter.
    } else if (sorti || this.aRefaire || this.toitAttend || this.remuant || derive > (s.cheminees ? 0.04 : 0.08) || cran !== s.nuit || (s.horloges && Math.floor(env.heure * CRANS_HEURE) !== Math.floor(s.heure * CRANS_HEURE)) || !memeEtat(this.vuAvant, vu) || !memesListes(this.toitsAvant, affichage.toitsOuverts)) {
      this.aRefaire = false;
      this.vuAvant = vu;
      this.toitsAvant = [...affichage.toitsOuverts];
      this.nuit = cran;
      this.variantes = cran === 0 ? ['jour'] : cran === 1 ? ['nuit'] : ['jour', 'nuit'];
      this.monter(vu, affichage, env, dt, t);
    }
    this.animer();
    this.peindreBlocs(t);
    this.afficherEcran(env);
    this.peindreGuides(vu, affichage, env, dt);
    if (this.image % 120 === 0) this.balayer();
    this.chantier.distribuer();
    this.chantier.travaillerIci(4);
    this.chrono.fin(performance.now() - t, t);
  }

  /**
   * Faut-il redessiner ? Rien n'a bougé : non. Seules l'heure ou des flammes avancent : à cadence réduite, et seulement
   * si la différence se voit. C'est ce qui ménage la batterie quand le joueur regarde sans toucher.
   */
  private aRedessiner(etat: EtatJeu, heure: number, c: Camera, a: Affichage, t: number): boolean {
    const v = this.avant;
    const pareil =
      !!v && memeEtat(v.etat, etat) && v.cx === c.cx && v.cy === c.cy && v.e === c.echelle &&
      v.affichage.grille === a.grille && modeEtiquettes(v.affichage) === modeEtiquettes(a) && memesMarges(margesDe(v.affichage), margesDe(a)) && v.affichage.pasGrille === a.pasGrille && memesListes(v.affichage.toitsOuverts, a.toitsOuverts) && memesMarques(v.affichage.marques, a.marques);
    this.avant = { etat, cx: c.cx, cy: c.cy, e: c.echelle, affichage: { ...a } };
    if (!pareil || this.retaille || this.fondu) this.activite = t;
    // Ce qu'un geste a laissé à faire se termine à plein débit : images attendues, blocs à peindre, retour à la pleine densité.
    const reste = this.etiquettesBougent || this.remuant || this.aRefaire || !!this.lot || this.chantier.livrees > 0 || !this.net || !!this.prochain;
    this.repos = !reste && t - this.activite >= REPOS_APRES && !(this.aFinir && t - Math.max(this.activite, this.arriveeA) < 3000);
    // Un toit attend ses meubles et rien d'autre ne bouge : sans carte graphique, chaque image volerait du temps aux ouvriers.
    if (this.toitAttend && !this.fondu && t - this.activite >= CALME) return t - this.dessineA >= CADENCE_ATTENTE;
    if (!this.repos) return true;
    // Au repos : ce qui est animé continue de vivre, horloge en marche ou non ; sinon, à peine plus que les ombres qui avancent.
    const vivant = this.vivant;
    const charge = this.cadence.blocs < CADENCE_AISEE && this.chantier.enAttente > 0;
    if (t - this.dessineA < (vivant ? (charge ? CADENCE_ATTENTE : CADENCE_REPOS.vivant) : CADENCE_REPOS.calme)) return false;
    return vivant || this.aFinir || this.ombresEnRetard || this.heureSeVoit(heure);
  }

  /** L'heure a-t-elle assez avancé pour qu'un œil le remarque : couleur du ciel, ou ombres déplacées d'un pixel ? */
  private heureSeVoit(heure: number): boolean {
    const d = this.envDessine;
    if (!d || !this.jeu) return true;
    if (heure === d.heure) return false;
    const e = envPourHeure(heure);
    if (e.ambiance !== d.ambiance || Math.abs(e.nuit - d.nuit) > 0.004) return true;
    if (this.scene?.horloges && Math.floor(heure * CRANS_HEURE) !== Math.floor(d.heure * CRANS_HEURE)) return true;
    return retardSoleil(this.soleil, e.ombre, this.jeu.px) > RETARD_REPOS * this.ratio;
  }

  /** Suit la caméra ; vrai si la résolution des images doit changer. */
  private regler(c: Camera, t: number): boolean {
    this.cam = c;
    this.zone = zoneVisible(c, this.largeur, this.hauteur);
    const reelle = c.echelle * this.ratio;
    if (Math.abs(c.echelle - this.echelleAvant) > 1e-6) {
      this.echelleAvant = c.echelle;
      this.zoomA = t;
    }
    // Pendant qu'on pince, on étire les blocs en place, sauf si l'écart devient criant.
    const calme = t - this.zoomA > CALME;
    const px = this.jeu?.px ?? 0;
    const peine = this.cadence.blocs < 3;
    // Des blocs à pleine densité restent bons quand le canevas s'allège pour un geste.
    const plein = c.echelle * this.densiteVoulue;
    const juste = Math.abs(px / reelle - 1) < 1e-6 || Math.abs(px / plein - 1) < 1e-6;
    // ... mais dès qu'il faut en peindre beaucoup (la carte glisse, un mur est tiré), des blocs plus légers prennent le relais.
    const lourd = !this.net && px > reelle * 1.3 && t - this.activite < CALME && ((this.remuant && !this.fondu) || !this.complet(this.jeu!, this.zone));
    if (!this.jeu || px < reelle * (peine ? 0.5 : 0.6) || (px > reelle * (peine ? 2.1 : 1.7) && !juste) || (calme && !juste) || lourd) {
      if (this.jeu) {
        this.rendreJeu(this.ancien);
        this.ancien = this.jeu;
      }
      // En reculant, des blocs un peu moins fins suffisent, et il y en a bien moins à peindre avant que les doigts s'arrêtent.
      this.jeu = new Jeu(!calme && px > reelle * 1.5 && !lourd ? reelle * 0.8 : reelle);
    }
    this.preparerNet(plein, t);
    // Tant que les doigts bougent, inutile de commander des images qui seront dépassées à l'arrivée.
    // Si l'écart devient trop fort en plein geste, on se contente d'un palier moyen : le fin viendra au calme.
    // Un appareil dont on ne sait pas encore s'il suit ne commande pas pour la pleine densité : ces images-là pèsent quatre fois plus.
    const vise = this.cadence.blocs >= CADENCE_AISEE ? reelle : c.echelle * Math.min(1, this.ratio);
    const palier = calme || !this.palier ? choisirPalier(this.prochain?.px ?? this.jeu.px, this.palier) : this.palier < vise * 0.45 ? choisirPalier(vise * 0.62) : this.palier;
    if (palier === this.palier) return false;
    this.palier = palier;
    return true;
  }

  /** Le geste est fini : peint la carte à pleine densité en coulisse, puis l'échange d'un coup avec l'ancienne. */
  private preparerNet(plein: number, t: number): void {
    const utile = !this.net && t - this.activite >= CALME;
    if (this.prochain && (!utile || Math.abs(this.prochain.px / plein - 1) > 1e-6)) {
      this.rendreJeu(this.prochain);
      this.prochain = null;
    }
    if (!utile) return;
    const deja = Math.abs(this.jeu!.px / plein - 1) < 1e-6;
    if (!deja) this.prochain ??= new Jeu(plein);
    const j = this.prochain ?? this.jeu!;
    // Une retouche en coulisse doit d'abord se terminer ; et rien ne se montre avec un contenu dépassé.
    if (this.lot || !j.cases(this.zone, this.limite).every((q) => {
      const b = j.lire(q.i, q.j);
      return !!b?.peint && !(b.sale && b.urgent);
    })) return;
    if (this.prochain) {
      this.rendreJeu(this.ancien);
      this.ancien = this.jeu;
      this.jeu = this.prochain;
      this.prochain = null;
    }
    this.net = true;
    this.ajusterCanevas();
    this.retaille = false;
  }

  private rendreJeu(j: Jeu | null): void {
    if (!j) return;
    for (const b of j.blocs.values()) this.reserve.rendre(b.s);
    j.blocs.clear();
  }

  // ---------------------------------------------------------------- Images et fiches

  private recevoir(t: number): boolean {
    let octets = 0;
    let n = 0;
    for (let l; octets < BUDGET_ENVOI && (l = this.chantier.prendre()); n++) octets += this.ranger(l, t);
    if (n) this.arriveeA = t;
    return n > 0;
  }

  /**
   * Range une livraison. La demande peut avoir été oubliée entre-temps (trop vieille, carte graphique perdue) : la
   * livraison se suffit alors à elle-même, et `suivre` l'adoptera s'il la veut toujours.
   */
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
    this.fiches.ecrire(l.cle, this.ficheGl(l.cle, l.fiche), 1, this.image);
    if (d && s && d.serie > s.serie) {
      if (d.brouillon) this.retard += (t - d.debut - this.retard) * 0.2;
      this.adopter(s, l.cle, d.sansAngle, d.serie, d.brouillon, d.sujet);
    }
    return octets;
  }

  private ficheGl(cle: string, fiche: Fiche): FicheGl {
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
    return { cle, fiche, angle: fiche.angle, ombres, boite: b };
  }

  private adopter(s: Suivi, cle: string, sansAngle: string, serie: number, brouillon: boolean, sujet: Sujet): void {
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
    Object.assign(s, { courante: cle, angle: angleDe(sujet), sansAngle, serie, brouillon, sujet, retouche, neuve: true, paliers: [] });
  }

  /** Suit une chose de l'état : rend de quoi la dessiner, et commande ce qui manque. */
  private suivre(pose: Pose, priorite: number, t: number, roles?: Couche[]): { s: Suivi; f: FicheGl | undefined } {
    let s = this.suivis.get(pose.id);
    if (!s) this.suivis.set(pose.id, (s = { voulue: '', change: -Infinity, courante: '', sansAngle: '', angle: 0, serie: 0, brouillon: false, sujet: null, retouche: null, neuve: false, paliers: [], vu: 0, commande: -Infinity }));
    s.vu = this.image;
    let geste = t - s.change < CALME;
    if (s.voulue !== pose.cle) {
      geste = !pose.suitHeure && s.voulue !== '' && (geste || s.courante !== '');
      s.voulue = pose.cle;
      s.change = geste ? t : -Infinity;
    }
    if (geste) this.remuant = true;
    // Le doigt s'est arrêté : le brouillon devient l'image de base, la version fine suivra.
    else if (s.courante === pose.cle) s.brouillon = false;
    const { sujet } = pose;
    if (s.courante !== pose.cle) {
      const prete = this.fiches.lire(pose.cle, this.image);
      if (prete && this.basesPretes(prete)) this.adopter(s, pose.cle, pose.cleSansAngle, ++this.serie, false, sujet);
      // On ne fait que la tourner : l'image en place tourne avec elle, la vraie viendra au calme.
      else if (!(geste && s.courante && s.sansAngle === pose.cleSansAngle)) {
        if (!this.chantier.aRate(pose.cle)) this.manque = true;
        const enVol = geste ? [...this.demandees.values()].filter((d) => d.id === pose.id).length : 0;
        // Appareil à la peine : un seul brouillon à la fois, et espacés. La maison suit le doigt par petits pas,
        // mais la carte et les marques, elles, restent fluides.
        const aise = this.cadence.blocs >= CADENCE_AISEE;
        if (enVol < (aise ? 2 : 1) && (!geste || aise || t - s.commande >= ESPACE_BROUILLONS)) {

          const brouillon = geste && s.courante !== '';
          const palier = brouillon && sujet.genre === 'maison' ? Math.min(PALIER_GESTE, this.palier) : this.palier;
          const variantes = this.variantes;
          this.chantier.vouloir(pose.cle, geste ? PRIORITE.geste : priorite, () => {
            s.commande = performance.now();
            this.demandees.set(pose.cle, { id: pose.id, serie: ++this.serie, sansAngle: pose.cleSansAngle, brouillon, debut: performance.now(), sujet });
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
    // Blocs loin de l'écran depuis deux secondes : on n'en garde qu'une réserve pour revenir en arrière.
    if (this.jeu && !this.lot && this.jeu.blocs.size > BLOCS_GARDES) {
      const vieux = [...this.jeu.blocs].filter(([, b]) => this.image - b.vu > 120).sort((a, b) => a[1].vu - b[1].vu);
      for (const [cle, b] of vieux.slice(0, this.jeu.blocs.size - BLOCS_GARDES)) {
        this.jeu.blocs.delete(cle);
        this.reserve.rendre(b.s);
      }
    }
    this.reserve.alleger();
    for (const [id, s] of this.suivis) if (this.image - s.vu > 240) this.suivis.delete(id);
    for (const [cle, d] of this.demandees) if (this.instant - d.debut > 20000) this.demandees.delete(cle);
  }

  private lireImage(p: Partie, v: Variante, phase: number, palier: number, c: number, l: number, pose: Pose, cleSujet: string, priorite: number): Image | undefined {
    const cle = cleImage(p, v, phase, palier, c, l);
    const i = this.images.lire(cle, this.image);
    if (i) return i;
    if (priorite < PRIORITE.dessous && !this.chantier.aRate(`${cleSujet}§${cle}`)) this.manque = true;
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
  private fondre(id: string, ouvert: boolean, murs: boolean, pret: boolean, dt: number, t: number): number {
    let o = this.toits.get(id);
    if (!o) this.toits.set(id, (o = { t: ouvert ? 0 : 1, attente: 0 }));
    const but = ouvert ? 0 : 1;
    if (o.t !== but) {
      if (ouvert && o.t === 1 && !pret) {
        if (!this.solTroue) o.attente ||= t;
        // Des meubles peuvent arriver en retard ; des murs, non.
        if (this.solTroue || t - o.attente < ATTENTE_TOIT * (murs ? 1 : 4)) {
          this.toitAttend = true;
          return 1;
        }
      }
      this.remuant = this.fondu = true;
      o.attente = 0;
      o.t = ouvert ? Math.max(0, o.t - dt / FONDU_TOIT) : Math.min(1, o.t + dt / FONDU_TOIT);
    }
    return adoucir(o.t);
  }

  /** Refait la scène, puis salit les blocs aux seuls endroits où quelque chose a changé. */
  private monter(etat: EtatJeu, affichage: Affichage, env: Env, dt: number, t: number): void {
    this.chantier.nouvelleListe();
    this.manque = this.remuant = this.fondu = this.toitAttend = false;
    const m = 1 + 0.25 * (this.zone.x1 - this.zone.x0);
    const z = this.zone;
    const { largeur, hauteur } = etat.terrain;
    this.limite = { x0: -DEBORD, y0: -DEBORD, x1: largeur + DEBORD, y1: hauteur + DEBORD };
    const avant = this.scene;
    const s: Scene = { collages: [], ombres: [], lumieres: [], portees: [], flammes: [], cleLumieres: '', nbActeurs: 0, zone: { x0: z.x0 - m, y0: z.y0 - m, x1: z.x1 + m, y1: z.y1 + m }, palier: this.palier, nuit: this.nuit, soleil: env.ombre, solPret: false, heure: env.heure, horloges: false, cheminees: false, gain: 1 };
    this.scene = s;
    const acteurs = this.rassembler(etat, affichage, s, dt, t);
    s.nbActeurs = acteurs.length;
    s.solPret = acteurs.some((a) => a.pose.id === 'sol');
    this.trouSol = false;
    this.composer(acteurs, env, s);
    this.solTroue = this.trouSol || !s.solPret;
    this.releverEtiquettes(etat);
    for (const q of s.lumieres) {
      if (q.l.scintille) s.flammes.push(q.l);
      s.portees.push(porteeDe(q.l));
    }
    if (!avant) this.poserLumieres(s);
    this.comparer(avant, s);
    // Des images lointaines sont parties : la scène suivante se rabattra sur leur image de base.
    if (this.images.evincer(this.image) && s.collages.some((c) => c.a.morte || c.b.morte)) this.aRefaire = true;
    this.fiches.evincer(this.image);
    this.fichesJetees.vider(new Set(s.ombres.map((o) => o.a.f)));
    const montrees = new Set<Image>();
    for (const c of s.collages) {
      montrees.add(c.a).add(c.b);
      for (const i of c.film?.images ?? []) montrees.add(i);
    }
    for (const o of s.ombres) for (const q of o.g.o.tampons) if (o.silhouettes.get(q.cle)) montrees.add(o.silhouettes.get(q.cle)!);
    this.imagesJetees.vider(montrees);
  }

  /** Envoie les lumières d'une scène à la carte graphique. */
  private poserLumieres(s: Scene): void {
    if (this.eclairee === s) return;
    const pareilles = this.eclairee?.cleLumieres === s.cleLumieres;
    this.eclairee = s;
    if (pareilles) return;
    this.fluxLumieres.vider();
    let flamme = 0;
    for (const q of s.lumieres) ecrireLumiere(this.fluxLumieres, q, q.l.scintille ? flamme++ : 0);
    this.fluxLumieres.envoyer();
  }

  /**
   * Un mur qu'on tire change le plan à chaque image, mais rien à l'écran tant que son dessin n'est pas revenu :
   * on se contente de le commander. Faux si autre chose a changé : il faut remonter la scène.
   */
  private suivreGeste(vu: EtatJeu, t: number): boolean {
    const a = this.vuAvant;
    if (!a || a.meubles !== vu.meubles || a.exterieurs !== vu.exterieurs || a.traces !== vu.traces || a.terrain !== vu.terrain || a.maisons.length !== vu.maisons.length) return false;
    const changees = vu.maisons.filter((m, i) => m !== a.maisons[i]);
    if (!changees.length) return false;
    for (const m of changees) {
      const v = a.maisons.find((q) => q.id === m.id);
      if (!v || v.x !== m.x || v.y !== m.y || v.angle !== m.angle) return false;
    }
    this.remuant = false;
    const { puissances } = this.repartirMeubles(vu);
    for (const m of changees) {
      const pose = poseMaison(m, puissances.get(m.id) ?? []);
      const s = this.suivis.get(pose.id);
      if (!s?.courante) return false;
      if (s.voulue !== pose.cle) this.chantier.retirer(s.voulue);
      this.suivre(pose, PRIORITE.geste, t, ['plancher', this.toits.get(m.id)?.t === 1 ? 'toit' : 'mur']);
    }
    // Le doigt s'est arrêté : la vraie scène, avec ses images fines.
    return this.remuant;
  }

  private comparer(avant: Scene | null, s: Scene): void {
    const vieux = new Map<string, { empreinte: string; zone: Boite; pose: Pose }>();
    if (avant) {
      for (const u of avant.collages) vieux.set(u.id, { empreinte: u.empreinte, zone: u.zone, pose: u.acteur.pose });
      for (const u of avant.ombres) vieux.set(u.id, { empreinte: u.empreinte, zone: u.zone, pose: u.a.pose });
    }
    const salir = (zone: Boite): void => {
      this.contenuChange ||= this.remuant;
      for (const j of [this.jeu, this.ancien, this.prochain, this.ensemble]) j?.salir(zone, this.remuant);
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
      if (liste.length) scene.cleLumieres += `${a.f.cle}:${a.pose.x},${a.pose.y},${a.sn},${part},${piece ? piece.map((q) => `${q.x} ${q.y}`).join() : ''};`;
      for (const l of liste) scene.lumieres.push({ l: { ...l, ...poser(l), decoupe: l.decoupe ? l.decoupe.map(poser) : (piece ?? undefined) }, part });
    };
    const ajouter = (pose: Pose, attendu: Boite, options: { toit?: number; interieur?: boolean; roles?: Couche[]; dessous?: number; piece?: Vec[] | null; part?: number } = {}): boolean => {
      const { s, f } = this.suivre(pose, options.dessous ?? (pose.id === 'sol' ? PRIORITE.sol : priorite(attendu)), t, options.roles);
      if (!f) return false;
      if (options.dessous !== undefined) return true;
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
    // L'intérieur d'une maison qu'on ouvre passe devant tout, sauf devant un terrain qui n'est pas encore là.
    const dessous = (id: string): number => (!ouverts.has(id) ? PRIORITE.dessous : this.solTroue ? PRIORITE.sol + 0.5 : PRIORITE.ouverture);
    const prets = new Map<string, boolean>();
    for (const p of places) {
      if (!p.maison) continue;
      const o = this.toits.get(p.maison.id);
      if (!o || o.t < 1) continue;
      if (!ajouter(poseMeuble(p), autour(p, 2), { dessous: dessous(p.maison.id) })) prets.set(p.maison.id, false);
    }
    for (const plan of etat.maisons) {
      const pose = poseMaison(plan, puissances.get(plan.id) ?? []);
      const s = this.suivis.get(pose.id);
      const f = s?.courante ? this.fiches.lire(s.courante, this.image) : undefined;
      const mur = f?.fiche.parties.find((p) => p.couche === 'mur' && !p.avecToit);
      let murs = !!mur;
      let pret = murs && prets.get(plan.id) !== false;
      if (f && mur && this.toits.get(plan.id)?.t === 1) {
        // Prépare les murs et le plancher sous le toit fermé, au calme.
        for (const v of mur.nuit ? this.variantes : (['jour'] as const)) if (!this.lireImage(mur, v, 0, mur.palierBase, 0, 0, pose, f.cle, dessous(plan.id) - 0.1)) pret = murs = false;
      }
      const toit = this.fondre(plan.id, ouverts.has(plan.id), murs, pret, dt, t);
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
    for (const e of etat.exterieurs) {
      const pose = poseExterieur(e, scene.heure);
      scene.horloges ||= !!pose.suitHeure;
      ajouter(pose, autour(e, 3));
    }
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
        const silhouettes = new Map<string, Image>();
        for (const t of g.o.tampons) {
          const image = this.images.lire(t.cle, this.image);
          if (image) {
            silhouettes.set(t.cle, image);
            continue;
          }
          // Silhouette chassée de la mémoire : on refait la fiche entière.
          this.fiches.oublier(a.f.cle);
          a.s.courante = '';
          this.manque = this.remuant = true;
        }
        s.ombres.push({ id: `${a.pose.id}~${i}`, empreinte: `${a.f.cle}|${a.pose.x}|${a.pose.y}|${a.c}|${a.sn}|${force}|${a.interieur}`, zone: { x0: e.x0 - h, y0: e.y0 - h, x1: e.x1 + h, y1: e.y1 + h }, a, g, force, silhouettes, tampons: [] });
      });
    }
    for (const couche of COUCHES) {
      for (const a of acteurs) {
        // La cheminée jette son ombre sur le toit ; les fenêtres luisent au pied du toit fermé.
        if (couche === 'toit' && a.pose.sujet.genre === 'cheminee') this.ombreCheminee(a, env, s);
        if (couche === 'mur' && a.toit > 0.003 && this.nuit > 0) this.pastilles(a, s);
        for (const p of a.f.fiche.parties) {
          if (p.reflet && this.nuit <= 0) continue;
          const opacite = (p.avecToit ? a.toit : 1) * (p.reflet ? this.nuit * REFLET_METAL : 1);
          if (p.couche === couche && opacite > 0.003 && (couche !== 'mur' || p.avecToit || a.interieur)) this.partie(a, p, opacite, s);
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
          return proche ? lire(v, phase, q, cc, ll, phase ? PRIORITE.phases : q === p.palierBase && p.couche !== 'sol' ? PRIORITE.visible : priorite)
            : // Au loin, seule l'image de base est retenue : elle suffit à la carte d'ensemble.
              q === p.palierBase ? this.images.lire(cleImage(p, v, phase, q, cc, ll), this.image) : this.images.voir(cleImage(p, v, phase, q, cc, ll));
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
        if (!ia || !ib) {
          if (proche && p.couche === 'sol') this.trouSol = true;
          continue;
        }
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
        if (p.reflet) s.gain = GAIN_REFLET;
        this.collage(s, a, `${a.pose.id}/${p.rang}/${palier}/${c},${l}`, FORCE[p.couche], ia, ib, melange, opacite, 6, zone, film, p.reflet);
      }
    }
  }

  private collage(s: Scene, acteur: Acteur, id: string, force: 0 | 1 | 2, a: Image, b: Image, melange: number, opacite: number, nombre: number, zone: Boite, film?: Collage['film'], reflet = false): void {
    const f = (v: number): string => v.toFixed(4);
    s.collages.push({ id, acteur, empreinte: `${a.no}|${b.no}|${f(melange)}|${f(opacite)}|${f(zone.x0)}|${f(zone.y0)}|${f(zone.x1)}|${f(zone.y1)}|${film ? 'f' : ''}`, force, a, b, melange, opacite, reflet, zone, premier: this.fluxImages.sommets - nombre, nombre, film });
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
    s.cheminees = true;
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
    this.vivant = false;
    // Une carte graphique à la peine garde des feux vivants, mais les anime moins souvent, et chacun son tour.
    const allure = this.cadence.blocs < 4 ? 0.55 : 1;
    let rang = 0;
    for (const c of this.scene!.collages) {
      const f = c.film;
      if (!f || !seTouchent(c.zone, this.zone)) continue;
      this.vivant = true;
      // Au repos, chaque image dessinée compte : le mouvement suit le temps exact, il ne saute pas de cran.
      const cadence = this.repos ? 1000 : f.cadence * allure;
      const etape = Math.floor((this.temps + (rang++ % 5) * 0.03) * cadence);
      if (etape === f.etape) continue;
      f.etape = etape;
      const nb = f.images.length;
      const t = (((etape / cadence / f.pas) % nb) + nb) % nb;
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
    this.preparerTampons();
    if (this.lot) {
      this.avancerLot();
      if (this.lot) {
        this.aFinir = true;
        return;
      }
    }
    // Sans retouche en coulisse, les lumières de la nouvelle scène valent tout de suite.
    const urgents = this.contenuChange ? this.urgentsVisibles() : [];
    this.contenuChange = false;
    if (urgents.length > this.cadence.blocs * 1.5 && this.eclairee !== s) {
      this.lot = { jeu, reste: urgents, faits: [], images: 0 };
      this.avancerLot();
      this.aFinir = true;
      return;
    }
    for (const { j, bloc } of urgents) if (j !== jeu) this.peindreBloc(j, bloc);
    this.poserLumieres(s);
    const { zone, limite, soleil } = this;
    const file: { j: Jeu; b: Bloc | null; i: number; k: number; urgent: boolean; prio: number }[] = [];
    // Au repos, les ombres avancent d'un pixel à la fois ; un passage commencé va jusqu'au bout.
    // Deux passages par seconde au plus : au soleil couchant elles filent, et chaque passage repeint tout l'écran.
    // Tant que la carte à pleine densité se peint en coulisse, elle seule compte : l'heure qui avance salit des blocs
    // sans fin, et sur un appareil lent elle passait toujours devant.
    const seuil = this.prochain ? Infinity : !this.repos || this.ombresEnRetard ? 0.6 : t - this.ombresA < PASSAGE_OMBRES ? Infinity : RETARD_REPOS * this.ratio;
    let retards = 0;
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
        else if (retard > (j === this.ensemble && this.repos && !this.prochain ? 6 : seuil) || b.gain !== s.gain) {
          retards++;
          file.push({ j, b, i, k, urgent: false, prio: base + 2 + 1 / (1 + retard) });
        }
      }
    };
    examiner(jeu, zone, 1);
    const visibles = file.length;
    // La carte d'ensemble passe devant tant qu'elle n'existe pas. Ensuite, derrière tout pendant un geste ; au calme, avant
    // les ombres que l'heure fait avancer : sinon son tour ne vient jamais, et un recul montre un terrain sans ses maisons.
    examiner(this.ensemble, limite, !this.ensemble.blocs.size ? 0 : this.remuant ? 10 : 1.5);
    if (this.prochain) examiner(this.prochain, zone, 0.4);
    this.ombresEnRetard = retards > 0;
    if (retards) this.ombresA = t;
    this.aFinir = file.length > retards;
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
    // Au repos, personne n'attend : un passage d'ombres tient en une ou deux images au lieu de s'étirer sur dix.
    const max = this.repos ? Math.max(8, this.cadence.blocs) : this.cadence.blocs;
    let effort = 0;
    for (const f of file) {
      if (!f.urgent && effort >= max) break;
      let { b } = f;
      if (!b) {
        b = { i: f.i, j: f.k, s: this.reserve.prendre(), peint: false, sale: null, urgent: false, soleil, gain: s.gain, vu: this.image };
        f.j.blocs.set(Jeu.cle(f.i, f.k), b);
      }
      effort += this.peindreBloc(f.j, b);
    }
    this.peints = Math.ceil(effort);
    this.aFinir = file.some(({ j, i, k }) => {
      const b = j.lire(i, k);
      return !b?.peint || !!b.sale;
    });
    if (!jeu.cases(zone, limite).some((c) => !jeu.lire(c.i, c.j)?.peint)) {
      this.rendreJeu(this.ancien);
      this.ancien = null;
    }
  }

  /**
   * Blocs à repeindre d'urgence parmi ceux qu'on voit : l'échelle du moment et, tant qu'elle a des trous, les échelles
   * qui les bouchent. Sans elles, un toit pourrait s'ouvrir au milieu de l'écran et rester fermé tout autour.
   */
  private urgentsVisibles(): { j: Jeu; bloc: Bloc }[] {
    const res: { j: Jeu; bloc: Bloc }[] = [];
    const trous = !this.complet(this.jeu!, this.zone);
    for (const j of trous ? [this.jeu, this.ancien, this.ensemble] : [this.jeu]) {
      if (!j) continue;
      for (const c of j.cases(this.zone, this.limite)) {
        const bloc = j.lire(c.i, c.j);
        if (bloc?.peint && bloc.sale && bloc.urgent) res.push({ j, bloc });
      }
    }
    return res;
  }

  /** Tous les blocs d'une zone sont peints. */
  private complet(j: Jeu, zone: Boite): boolean {
    return j.cases(zone, this.limite).every((c) => !!j.lire(c.i, c.j)?.peint);
  }

  /** Peint en coulisse la suite de la grande retouche ; la montre quand elle est finie. */
  private avancerLot(tout = false): void {
    const lot = this.lot!;
    const { gl } = this;
    let effort = 0;
    // Huit images au plus : au-delà, mieux vaut un à-coup qu'un doigt sans réponse.
    const max = tout || ++lot.images >= 8 ? Infinity : this.cadence.blocs;
    while (lot.reste.length && effort < max) {
      const { j, bloc } = lot.reste.pop()!;
      const neuf: Bloc = { ...bloc, s: this.reserve.prendre() };
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bloc.s.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, neuf.s.fbo);
      gl.blitFramebuffer(0, 0, BLOC, BLOC, 0, 0, BLOC, BLOC, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      bloc.sale = null;
      bloc.urgent = false;
      effort += this.peindreBloc(j, neuf) + 0.1;
      lot.faits.push({ bloc, neuf });
    }
    this.peints = Math.ceil(Math.min(effort, 40));
    if (lot.reste.length) return;
    for (const { bloc, neuf } of lot.faits) {
      this.reserve.rendre(bloc.s);
      bloc.s = neuf.s;
      bloc.soleil = neuf.soleil;
      bloc.gain = neuf.gain;
    }
    this.lot = null;
    this.poserLumieres(this.scene!);
  }

  private finirLot(): void {
    if (this.lot!.jeu === this.jeu) {
      this.preparerTampons();
      this.avancerLot(true);
      return;
    }
    // L'échelle vient de changer : ces blocs ne servent plus que d'attente.
    for (const { bloc, neuf } of this.lot!.faits) {
      this.reserve.rendre(neuf.s);
      Object.assign(bloc, { sale: TOUT, urgent: true });
    }
    this.contenuChange = true;
    this.lot = null;
    this.poserLumieres(this.scene!);
  }

  /** Peint un bloc, ou seulement sa partie salie. Renvoie la part de bloc peinte. */
  private peindreBloc(jeu: Jeu, bloc: Bloc): number {
    const { gl, outils } = this;
    const s = this.scene!;
    const { soleil } = this;
    const e = jeu.emprise(bloc);
    let r = { x0: 0, y0: 0, x1: BLOC, y1: BLOC };
    // Une retouche ne vaut que si le reste du bloc a (à peu près) le même soleil.
    if (bloc.peint && bloc.sale && bloc.gain === s.gain && retardSoleil(bloc.soleil, soleil, jeu.px) < 1.5) {
      const q = bloc.sale;
      r = { x0: Math.max(0, Math.floor((q.x0 - e.x0) * jeu.px / 2 - 1) * 2), y0: Math.max(0, Math.floor((q.y0 - e.y0) * jeu.px / 2 - 1) * 2), x1: Math.min(BLOC, Math.ceil((q.x1 - e.x0) * jeu.px / 2 + 1) * 2), y1: Math.min(BLOC, Math.ceil((q.y1 - e.y0) * jeu.px / 2 + 1) * 2) };
    } else bloc.soleil = soleil;
    bloc.gain = s.gain;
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
      gl.uniform2f(u.uGain!, 1 / s.gain, c.reflet ? 0 : 1);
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
        const image = o.silhouettes.get(t.cle);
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

  /** Du monde (m) vers le repère de la carte graphique (-1..1, y vers le haut). */
  private repere(): [number, number, number, number] {
    const ax = (2 * this.cam.echelle) / this.largeur;
    const ay = (-2 * this.cam.echelle) / this.hauteur;
    return [ax, ay, -this.cam.cx * ax, -this.cam.cy * ay];
  }

  /** Pose les blocs à l'écran, sous la lumière du moment. */
  private afficherEcran(env: Env): void {
    const { gl, outils, zone } = this;
    const L = this.canvas.width;
    const H = this.canvas.height;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    const ambiance = versRvb(env.ambiance);
    const nuit = env.nuit > 0.004;
    const eclaire = env.nuit > 0.02 && this.fluxLumieres.n > 0;
    if (eclaire) this.peindreLumieres(env, ambiance);

    // Blocs à l'échelle du moment ; là où il en manque, un morceau de l'ancienne échelle, sinon de la carte d'ensemble.
    // Chaque pixel n'est ainsi peint qu'une fois.
    const jeu = this.jeu!;
    this.fluxBlocs.vider();
    const lots: { tex: WebGLTexture; premier: number; nombre: number; eclaire: boolean; gain: number }[] = [];
    const portees = eclaire ? this.eclairee!.portees.filter((p) => seTouchent(p, zone)) : [];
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
        const poser = (q: Boite, clair: boolean): void => {
          const d = lots[lots.length - 1];
          if (d && d.tex === b.s.tex && d.eclaire === clair) d.nombre += 6;
          else lots.push({ tex: b.s.tex, premier: this.fluxBlocs.sommets, nombre: 6, eclaire: clair, gain: b.gain });
          coller(this.fluxBlocs, { x: ox, y: oy }, 1, 0, { x0: q.x0 * reelle, y0: q.y0 * reelle, x1: q.x1 * reelle, y1: q.y1 * reelle }, { x0: u(q.x0, x), y0: u(q.y0, y), x1: u(q.x1, x), y1: u(q.y1, y) });
        };
        const proches = portees.filter((p) => seTouchent(p, r));
        if (!proches.length) {
          poser(r, false);
          continue;
        }
        // Seuls les carreaux touchés par une lampe lisent la carte de lumière ; ailleurs, la nuit est la même partout.
        const n = CARREAUX;
        const clairs = Array.from({ length: n * n }, (_, k): Boite => {
          const [cx, cy] = [k % n, Math.floor(k / n)];
          return { x0: r.x0 + ((r.x1 - r.x0) * cx) / n, y0: r.y0 + ((r.y1 - r.y0) * cy) / n, x1: r.x0 + ((r.x1 - r.x0) * (cx + 1)) / n, y1: r.y0 + ((r.y1 - r.y0) * (cy + 1)) / n };
        }).map((q) => ({ q, clair: proches.some((p) => seTouchent(p, q)) }));
        for (const clair of clairs.every((k) => k.clair) ? [] : [true, false]) for (const k of clairs) if (k.clair === clair) poser(k.q, clair);
        if (clairs.every((k) => k.clair)) poser(r, true);
      }
    };
    remplir({ x0: zone.x0 - 1 / reelle, y0: zone.y0 - 1 / reelle, x1: zone.x1 + 1 / reelle, y1: zone.y1 + 1 / reelle }, [jeu, this.ancien, this.ensemble]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, L, H);
    const fond = versRvb(melanger(FOND_JOUR, FOND_NUIT, Math.round(env.nuit * 64) / 64));
    gl.clearColor(...fond, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    this.fluxBlocs.envoyer();
    const [vr, vv, vb] = versRvb(VOILE_NUIT);
    for (const mode of nuit ? (['sombre', 'eclaire'] as const) : (['jour'] as const)) {
      const siens = lots.filter((q) => q.eclaire === (mode === 'eclaire'));
      if (!siens.length) continue;
      const u = this.utiliser(outils.ecran[mode]);
      gl.uniform4f(u.uCamera!, 2 / L, -2 / H, -1, 1);
      gl.uniform1i(u.uA!, 0);
      gl.uniform3f(u.uFond!, ...fond);
      if (mode === 'eclaire') {
        const { zone: z } = this.carte!;
        const [w, h] = [z.x1 - z.x0, z.y1 - z.y0];
        gl.uniform4f(u.uCarte!, 1 / (reelle * w), 1 / (reelle * h), (-ox / reelle - z.x0) / w, (-oy / reelle - z.y0) / h);
        gl.uniform1i(u.uLumiere!, 1);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, outils.surfaces.lumiere.tex);
      } else gl.uniform3f(u.uAmbiance!, ...ambiance);
      if (mode === 'sombre') gl.uniform2f(u.uPale!, PALEUR_AVANT * env.nuit, PALEUR_APRES * env.nuit);
      if (mode !== 'jour') gl.uniform3f(u.uVoile!, vr * env.nuit, vv * env.nuit, vb * env.nuit);
      gl.activeTexture(gl.TEXTURE0);
      for (const lot of siens) {
        gl.bindTexture(gl.TEXTURE_2D, lot.tex);
        gl.uniform1f(u.uGain!, lot.gain);
        this.dessiner(lot.premier, lot.nombre);
      }
    }
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    if (eclaire) {
      gl.blendFunc(gl.ONE, gl.ONE);
      this.passeLumiere('coeur', this.repere(), reelle, env.nuit);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private passeLumiere(passe: Passe, camera: readonly [number, number, number, number], px: number, nuit: number): void {
    const { gl } = this;
    const u = this.utiliser(this.outils.lumiere[passe]);
    gl.uniform4f(u.uCamera!, ...camera);
    gl.uniform1f(u.uPx!, px);
    gl.uniform1f(u.uNuit!, nuit);
    gl.uniform4fv(u['uFlammes[0]']!, this.flammes);
    gl.bindVertexArray(this.fluxLumieres.vao);
    this.dessiner(0, this.fluxLumieres.sommets);
  }

  /** Peint, s'il le faut, les deux petites cartes de la nuit, côte à côte dans une même image : la lumière, puis la pâleur des couleurs. */
  private peindreLumieres(env: Env, ambiance: readonly [number, number, number]): void {
    const { gl, outils } = this;
    const { flammes, portees, lumieres } = this.eclairee!;
    flammes.forEach((f, i) => {
      if (i < FLAMMES_MAX) this.flammes[i] = vacillement(f, this.temps);
    });
    // Tant que le jour l'emporte, le scintillement des lampes ne se voit pas.
    if (!this.vivant && env.nuit > 0.12) this.vivant = lumieres.some((q, i) => !!q.l.scintille && seTouchent(portees[i]!, this.zone));
    const px = (this.cam.echelle * this.ratio) / REDUCTION_LUMIERE;
    // Beaucoup de lampes sur un appareil lent : les flammes vacillent un peu moins souvent, la carte glisse avec le monde.
    const { zone: vue } = this;
    const c = this.carte;
    const age = this.cadence.blocs < 4 ? 4 : this.cadence.blocs < 10 ? 2 : 1;
    if (c && this.image - c.image < age && c.cle === this.eclairee!.cleLumieres && Math.abs(c.nuit - env.nuit) < 0.01 && px < c.px * 1.35 && px > c.px * 0.6 && vue.x0 >= c.zone.x0 && vue.y0 >= c.zone.y0 && vue.x1 <= c.zone.x1 && vue.y1 <= c.zone.y1) return;
    const marge = 0.12 * Math.max(vue.x1 - vue.x0, vue.y1 - vue.y0) * (age > 1 ? 1 : 0) + 2 / px;
    const zone = { x0: vue.x0 - marge, y0: vue.y0 - marge, x1: vue.x1 + marge, y1: vue.y1 + marge };
    // Par pas de seize : la texture garde sa taille quand le zoom varie.
    const l = Math.ceil(((zone.x1 - zone.x0) * px) / 16) * 16;
    const h = Math.ceil(((zone.y1 - zone.y0) * px) / 16) * 16;
    zone.x1 = zone.x0 + l / px;
    zone.y1 = zone.y0 + h / px;
    this.carte = { zone, px, image: this.image, nuit: env.nuit, cle: this.eclairee!.cleLumieres };
    const camera = [(2 * px) / l, (2 * px) / h, (-2 * zone.x0 * px) / l - 1, (-2 * zone.y0 * px) / h - 1] as const;
    gl.blendEquation(gl.FUNC_ADD);
    outils.viser(outils.surfaces.lumiere, 2 * l, h);
    gl.enable(gl.SCISSOR_TEST);

    gl.viewport(0, 0, l, h);
    gl.scissor(0, 0, l, h);
    gl.clearColor(...ambiance, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, false);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.passeLumiere('lumiere', camera, px, env.nuit);
    gl.colorMask(false, false, false, true);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.passeLumiere('voileRouge', camera, px, env.nuit);
    gl.colorMask(true, true, true, true);

    gl.viewport(l, 0, l, h);
    gl.scissor(l, 0, l, h);
    gl.clearColor(PALEUR_AVANT * env.nuit, PALEUR_APRES * env.nuit, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    this.passeLumiere('paleurPlus', camera, px, env.nuit);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    gl.colorMask(true, true, false, false);
    this.passeLumiere('paleurMoins', camera, px, env.nuit);
    gl.colorMask(false, false, true, true);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.passeLumiere('voileVertBleu', camera, px, env.nuit);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.SCISSOR_TEST);
  }

  // ---------------------------------------------------------------- Guides

  /** Refait la liste des étiquettes quand une pancarte, son texte ou un toit a changé. Celles qui restent gardent leur place. */
  private releverEtiquettes(etat: EtatJeu): void {
    const fermees = etat.maisons.filter((m) => (this.toits.get(m.id)?.t ?? 1) > 0.5);
    const toits = fermees.map((m) => `${m.id}:${m.x},${m.y},${m.angle}`).join();
    const v = this.sourcesEtiquettes;
    if (v && v.exterieurs === etat.exterieurs && v.traces === etat.traces && v.toits === toits) return;
    this.sourcesEtiquettes = { exterieurs: etat.exterieurs, traces: etat.traces, toits };
    const anciennes = new Map(this.etiquettes.map((e) => [e.id, e]));
    this.regle ??= document.createElement('canvas').getContext('2d')!;
    const regle = this.regle;
    regle.font = POLICE;
    const mesurer = (t: string): number => regle.measureText(t).width;
    const res: Etiquette[] = [];
    const ajouter = (id: string, texteBrut: string | undefined, x: number, y: number, haut: number): void => {
      const texte = texteBrut?.trim();
      if (!texte) return;
      // Sous un toit fermé, on ne voit pas la pancarte : pas d'étiquette non plus.
      if (fermees.some((m) => this.piecesMonde(m).some((p) => contient(p, { x, y })))) return;
      const a = anciennes.get(id);
      const mesure = a?.texte === texte ? a.mesure : mesurerEtiquette(texte, mesurer);
      res.push(Object.assign(a ?? { id, choisie: false, active: false, placee: false, etage: 0, presence: 0, opacite: 0, pied: 0, gauche: 0, sommet: 0, px: 0, py: 0, distance: 0 }, { texte, mesure, x, y, haut }) as Etiquette);
    };
    for (const e of etat.exterieurs) {
      if (!e.texte) continue;
      const s = texteLibreDe(e.type, e.modele);
      if (!s) continue;
      const k = e.echelle ?? 1;
      const p = versMonde(e, { x: s.ancre.x * k, y: s.ancre.y * k });
      const a = e.angle + (s.angle ?? 0);
      ajouter(`e:${e.id}`, e.texte, p.x, p.y, ((Math.abs(Math.sin(a)) * s.largeur + Math.abs(Math.cos(a)) * s.hauteur) / 2) * k);
    }
    for (const t of etat.traces) {
      if (!t.texte) continue;
      const p = ancreTexteTrace(t.type, t.trace, t.ferme);
      if (p) ajouter(`t:${t.id}`, t.texte, p.x, p.y, 0.25);
    }
    this.etiquettes = res;
  }

  /** Dessine les étiquettes : après l'éclairage, devant les contours, derrière les poignées. */
  private peindreEtiquettes(affichage: Affichage, env: Env, dt: number): void {
    const liste = this.etiquettes;
    this.etiquettesBougent = false;
    if (!liste.length) return;
    for (const e of liste) {
      e.choisie = false;
      for (const m of affichage.marques) if (m.style === 'selection' && m.points.length > 2 && !e.choisie && contient(m.points, e)) e.choisie = true;
    }
    this.vueEtiquettes.cx = this.cam.cx;
    this.vueEtiquettes.cy = this.cam.cy;
    this.vueEtiquettes.echelle = this.cam.echelle;
    this.vueEtiquettes.largeur = this.largeur;
    this.vueEtiquettes.hauteur = this.hauteur;
    this.vueEtiquettes.marges = margesDe(affichage);
    this.etiquettesBougent = rangerEtiquettes(liste, this.vueEtiquettes, modeEtiquettes(affichage), dt);

    const { gl, outils, ratio: k } = this;
    const f = this.fluxTextes;
    f.vider();
    // Peintes à pleine densité une fois pour toutes, puis réduites si le canevas s'allège pendant un geste.
    const kt = this.densiteVoulue;
    const taille = k / kt;
    const nuit = env.nuit > 0.5;
    // Peindre un texte prend du temps : deux nouveaux au plus par image, les autres suivent.
    let neufs = 0;
    let nb = 0;
    const lire = (cle: string, peindre: () => HTMLCanvasElement): Image | null => {
      const i = this.textes.lire(cle, this.image);
      if (i) return i;
      if (neufs >= 2) {
        this.etiquettesBougent = true;
        return null;
      }
      neufs++;
      const c = peindre();
      const image = this.outils.charger(c, c.width, c.height, 0);
      this.textes.ecrire(cle, image, c.width * c.height * 4, this.image);
      return image;
    };
    // Les fils d'abord, sous toutes les étiquettes ; puis de la moins importante à la première : l'objet choisi passe devant.
    for (let m = 2 * liste.length - 1; m >= 0; m--) {
      const fil = m >= liste.length;
      const e = liste[m % liste.length]!;
      if (fil && e.etage <= 0) continue;
      if (e.opacite <= 0.01) continue;
      const image = lire(`${nuit ? 'n' : 'j'}|${kt}|${e.texte}`, () => peindreEtiquette(e.mesure, kt, nuit));
      const bas = e.etage !== DESSOUS;
      const pied = lire(`pied|${nuit ? 'n' : 'j'}|${kt}|${bas}`, () => peindrePied(kt, nuit, !bas));
      if (!image || !pied) continue;
      const x = Math.round((e.gauche - 1) * k);
      const y = Math.round((e.sommet - 1) * k);
      if (!nb) {
        const v = this.utiliser(outils.image);
        gl.uniform4f(v.uCamera!, 2 / this.canvas.width, -2 / this.canvas.height, -1, 1);
        gl.uniform1i(v.uA!, 0);
        gl.uniform1i(v.uB!, 1);
        gl.uniform1i(v.uOmbres!, 2);
        gl.uniform2f(v.uGain!, 1, 1);
        gl.activeTexture(gl.TEXTURE0);
      }
      // Étiquette montée d'un étage : un fil la relie encore à sa pancarte.
      if (fil) {
        const bout = e.py - e.haut * this.cam.echelle;
coller(f, ORIGINE, 1, 0, { x0: (e.pied - 0.8) * k, y0: (e.sommet + e.mesure.h + 6) * k, x1: (e.pied + 0.8) * k, y1: bout * k }, PLEIN);
        this.aColler[nb++] = { image: this.uni(nuit ? '#b08a4e' : '#2a1a16'), opacite: e.opacite * 0.8 };
        continue;
      }
      coller(f, ORIGINE, 1, 0, { x0: x, y0: y, x1: x + image.l * taille, y1: y + image.h * taille }, PLEIN);
      this.aColler[nb++] = { image, opacite: e.opacite };
      const px = Math.round((e.pied - LARGEUR_PIED / 2) * k);
      const py = bas ? Math.round((e.sommet + e.mesure.h - 1.3) * k) : Math.round((e.sommet + 1.3 - HAUTEUR_PIED) * k);
      coller(f, ORIGINE, 1, 0, { x0: px, y0: py, x1: px + pied.l * taille, y1: py + pied.h * taille }, PLEIN);
      this.aColler[nb++] = { image: pied, opacite: e.opacite };
    }
    if (!nb) return;
    f.envoyer();
    const v = outils.image.u;
    for (let n = 0; n < nb; n++) {
      const { image, opacite } = this.aColler[n]!;
      gl.bindTexture(gl.TEXTURE_2D, image.tex);
      gl.uniform4f(v.uReglage!, 0, opacite, 0, 0);
      this.dessiner(n * 6, 6);
    }
  }

  private readonly vueEtiquettes = { cx: 0, cy: 0, echelle: 1, largeur: 1, hauteur: 1, marges: MARGES_DEFAUT };
  private readonly aColler: { image: Image; opacite: number }[] = [];

  private peindreGuides(etat: EtatJeu, affichage: Affichage, env: Env, dt: number): void {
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
      const [ax, ay, bx, by] = this.repere();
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
    let nbTraits = -1;
    for (const m of ordre) {
      const pts = m.points.map(versPx);
      if (!pts.length) continue;
      if (pts.length === 1 && nbTraits < 0) nbTraits = g.sommets;
      marquer(g, m, pts, k);
      if (m.texte) etiquettes.push({ texte: m.texte, p: placeTexte(m, pts, k) });
    }
    const guider = (premier: number, nombre: number): void => {
      if (!nombre) return;
      const u = this.utiliser(outils.guide);
      gl.uniform2f(u.uTaille!, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.uGlisse!, (this.temps * 9 * k) % (1000 * k));
      gl.uniform1f(u.uRatio!, k);
      gl.bindVertexArray(g.vao);
      this.dessiner(premier, nombre);
    };
    g.envoyer();
    // Les bulles des pancartes passent devant les contours, derrière les poignées.
    if (nbTraits < 0) nbTraits = g.sommets;
    guider(0, nbTraits);
    this.peindreEtiquettes(affichage, env, dt);
    guider(nbTraits, g.sommets - nbTraits);
    this.textes.evincer(this.image);
    if (!etiquettes.length) return;

    this.fluxTextes.vider();
    const lots = etiquettes.map(({ texte, p }) => {
      const kt = this.densiteVoulue;
      const cle = `${texte}|${kt}`;
      let i = this.textes.lire(cle, this.image);
      if (!i) {
        const c = peindreTexte(texte, kt);
        this.textes.ecrire(cle, (i = this.outils.charger(c, c.width, c.height, 0)), c.width * c.height * 4, this.image);
      }
      // Calée sur des pixels entiers et gardée dans l'écran : le texte reste net et lisible.
      const [l, h] = [(i.l * k) / kt, (i.h * k) / kt];
      const x = Math.round(Math.max(4, Math.min(this.canvas.width - l - 4, p.x - l / 2)));
      const y = Math.round(Math.max(4, Math.min(this.canvas.height - h - 4, p.y - h / 2)));
      coller(this.fluxTextes, { x, y }, 1, 0, { x0: 0, y0: 0, x1: l, y1: h }, PLEIN);
      return i.tex;
    });
    const v = this.utiliser(outils.image);
    gl.uniform4f(v.uCamera!, 2 / this.canvas.width, -2 / this.canvas.height, -1, 1);
    gl.uniform1i(v.uA!, 0);
    gl.uniform1i(v.uB!, 1);
    gl.uniform1i(v.uOmbres!, 2);
    gl.uniform4f(v.uReglage!, 0, 1, 0, 0);
    gl.uniform2f(v.uGain!, 1, 1);
    this.fluxTextes.envoyer();
    lots.forEach((tex, i) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      this.dessiner(i * 6, 6);
    });
  }
}

const TOUT: Boite = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
const ORIGINE: Vec = { x: 0, y: 0 };
const PLEIN: Boite = { x0: 0, y0: 0, x1: 1, y1: 1 };

const memesMarges = (a: Marges, b: Marges): boolean => a === b || (a.haut === b.haut && a.droite === b.droite && a.bas === b.bas && a.gauche === b.gauche);
/** La place prise par les barres de l'interface (px CSS). */
const margesDe = (a: Affichage): Marges => a.margesUtiles ?? MARGES_DEFAUT;
const modeEtiquettes = (a: Affichage): ModeEtiquettes => a.etiquettes ?? 'auto';

/** Écrit un rectangle tourné puis posé en `o` ; renvoie la place qu'il occupe. */
function coller(f: Flux, o: Vec, c: number, s: number, r: Boite, u: Boite): Boite {
  const xa = r.x0 * c - r.y0 * s + o.x, ya = r.x0 * s + r.y0 * c + o.y;
  const xb = r.x1 * c - r.y0 * s + o.x, yb = r.x1 * s + r.y0 * c + o.y;
  const xc = r.x1 * c - r.y1 * s + o.x, yc = r.x1 * s + r.y1 * c + o.y;
  const xd = r.x0 * c - r.y1 * s + o.x, yd = r.x0 * s + r.y1 * c + o.y;
  f.ajouter(xa, ya, u.x0, u.y0, xb, yb, u.x1, u.y0, xc, yc, u.x1, u.y1, xa, ya, u.x0, u.y0, xc, yc, u.x1, u.y1, xd, yd, u.x0, u.y1);
  return { x0: Math.min(xa, xb, xc, xd), y0: Math.min(ya, yb, yc, yd), x1: Math.max(xa, xb, xc, xd), y1: Math.max(ya, yb, yc, yd) };
}
