import { jeuneDe } from '../../modele/croissance';
import { climatPour } from '../../carte/saisons';
import { COTE_BLOC_SAUVAGES, COTE_CELLULE_BROUILLARD, type AnimalSauvage, type Sauvage } from '../../carte/contrat';
import { TOITS } from '../../donnees/materiaux';
import { MEUBLES } from '../../donnees/meubles';
import { animauxDuBloc, carteDe, constructible, estDecouvert, etatsOuvertures, etatsPortails, lieuxDecouverts, portailsPlaces, objetsDecroches, sauvageDe, sauvagesDuBloc } from '../../modele';
import { batis, boiteMaison } from '../../modele/etat';
import { contientCase } from '../../modele/masque';
import { maisonsPres } from '../../modele/monde';
import type { PortailPlace } from '../../modele/portails';
import { espaceDe, estHalle } from '../../modele/halles';
import { type PlanMaison, contoursExterieurs, estEnMurs, placerOuvertures, segmentsMur } from '../../modele/plan';
import { contourSalle } from '../../modele/segments-graphe';
import { demeuresActives, apercuPourDessin, avecFamilles, pourDessin, charrettesDesFamilles, commeSauvage, portesTenues, type Gens, attelage, gens, groupeDe, lignesTendues, prisesDuGibier, scenesDeChasse, traces } from '../../simulation';
import { type Gibier, gibierDe, nombreDe } from '../../carte/gibier';
import { aspectGibier, positionAnimal } from '../../rendu/nature';
import type { Couche, Env, Lumiere, Vec } from '../../rendu/contrat';
import { texteLibreDe } from '../../donnees/mobilier';
import { ancreTexteTrace } from '../../rendu/mobilier';
import { type Boite, aire, boite, decaler, tourner } from '../../rendu/formes';
import { REFLET_METAL } from '../../rendu/metaux';
import { PALETTE, lireCouleur, melanger } from '../../rendu/palette';
import { PALEUR_APRES, PALEUR_AVANT, estDedans, vacillement } from '../../rendu/pipeline';
import type { Affichage, Camera, EtatJeu, Marque, Masque, Moteur, TracePose } from '../contrat';
import { type Fiche, type Livraison, type OmbreFaite, type Partie, type Variante, cleImage } from './atelier';
import { BLOC, type Bloc, Cadence, Jeu, Reserve, type Soleil, UTILE, autourDesBlocs, retardSoleil, trousSous, unir } from './blocs';
import { CacheBorne } from './cache';
import { PALIERS_CARTE, TUILE, choisirPalier, ecranVersMonde, grilleDe, mondeVersEcran, seTouchent, seuilsVueLointaine, zoneVisible } from './camera';
import { Chantier, PRIORITE } from './chantier';
import { Corbeille } from './corbeille';
import { aplatsDe } from './dallages';
import { Empreintes, solFoule } from './empreintes';
import { ETAPES, type Etape, situer } from './etapes';
import type { Bete, GroupeVu } from './animaux';
import type { ContexteFuite, Passager } from './fuite';
import { BasseCour } from './basse-cour';
import { graineTexte } from '../../rendu/alea';
import { PILLEURS, dessinerPilleur } from '../../rendu/nature/animaux';
import { positionPilleur } from '../../rendu/chantiers';
import { figuresAttelage, figuresCharretteFamille, lancer } from './attelages';
import { aneDeCaravane, boiteChariot } from './caravane-dessin';
import { coucher } from './dormeurs';
import { type Halte, aneDuMarchand, poseHalte } from './halte';
import { type Eboulis, Fouille } from './fouilles';
import { enRoche } from './fouilles-dessin';
import { HEURES_ECHELLE } from '../../simulation/donnees/montagne';
import { PORTEE_LAMPE, lumieresRoche } from '../../rendu/terrain';
import { Ciel, assombrir } from './ciel';
import { type Murs, couper, voir } from './murs-lumiere';
import { ecransDesMeubles } from './ecrans';
import { Foule, OMBRE_MAX, type PartGens, type Passant, lueurAura } from './foule';
import { envDuFond, envDuJeu } from './heure';
import { Chronometre, type Diagnostic, Finesse, PERIODE_VISEE, heureImage } from './diagnostic';
import { OmbreAuSol } from './ombre-au-sol';
import { ATTRIBUTS_GENS, ATTRIBUTS_LUMIERE, Atelier3D, FLOTTANTS_GENS, FLOTTANTS_GUIDE, FLOTTANTS_IMAGE, FLOTTANTS_LUMIERE, Flux, type Image, type Passe, type Programme, type Surface } from './gl';
import { type Etiquette, type ModeEtiquettes, DESSOUS, HAUTEUR_PIED, LARGEUR_PIED, MARGES_DEFAUT, type Marges, POLICE, mesurerEtiquette, peindreEtiquette, peindrePied, rangerEtiquettes } from './etiquettes';
import { type BlocForet, PALIER_FORET, cleForet } from './foret';
import { type BesoinMontre, ligne, couleursDuFanion, marquer, peindreFanion, peindreSigne, peindreTexte, peindreZone, placeTexte, remplirForme, signeMontre } from './guides';
import { contourMasque, traitsVus } from './limites';
import { FLAMMES_MAX, type LumierePosee, distanceAuBord, ecrireLumiere, porteeDe, versRvb } from './lumieres-gl';
import { ENCRE_MUR, mursLibres, teinteDeLoin } from './loin';
import { MiniCarte } from './mini-carte';
import { ATTENTE_VUE, FONDU_VUE, Monde, PATIENCE, PATIENCE_VUE } from './monde';
import { type Noir, dansLeNoir, envDuNoir, fondDe, grandeurDe, lueurDehors, lueurSousTerre, noirDe, vifDe, voileDe } from './noir';
import { blocsNature } from './nature';
import { type TuilePosee, niveauPour } from './pavage';
import { Recolte } from './recolte';
import { DUREE_VOL, Vie } from './vie';
import { A_CONDUIT, type Repartition, contient, enveloppe, repartir, versMonde } from './placement';
import { distancePolygone } from '../../modele/geometrie';
import { CRANS_BATTANT, CRANS_HEURE, FERME, type Garde, type Pose, type Stocke, type Sujet, angleDe, poseExterieur, poseFeuDeToit, poseLieu, poseBattant, poseCaravane, poseChantier, poseEboulis, poseMaison, poseMeuble, poseRallonge, poseMurs, posePont, posePortail, poseRecolte, poseSauvage, poseSol, posesCheminee, posesTraces, saisonner, zoneModifiee } from './sujets';

export interface OptionsMoteur {
  /** Plafond de mémoire des images en cache, en Mo. Par défaut 96, ou 64 sur un appareil modeste. */
  memoireMo?: number;
  /** Densité de pixels utile au plus (2 par défaut). */
  densiteMax?: number;
  /** Baisse et remonte la finesse selon le débit d'images (oui par défaut). */
  finesseAuto?: boolean;
  /** Fabrique les images dans la page, sans ouvrier (essais, vieux navigateurs). */
  sansOuvrier?: boolean;
  /** Nombre d'ouvriers ; par défaut selon les cœurs de l'appareil (1 à 3). */
  ouvriers?: number;
}

/** Le moteur du contrat, avec de quoi le surveiller. */
export interface MoteurJeu extends Moteur {
  diagnostic(): Diagnostic;
  /** Vrai quand tout ce qui est visible est affiché à sa pleine finesse (captures, écran de chargement). */
  pret(): boolean;
  /** Vrai quand la carte est montrée de loin, en dessin simplifié : on n'y touche pas les objets. */
  readonly vueLointaine: boolean;
  /** Étage de la mine que l'écran montre : 0 dehors. Il suit `Affichage.etage` dès que l'image est prête, d'un seul coup. */
  readonly etageMontre: number;
  /** Maisons dont on a demandé d'effacer le toit, et qui attendent encore que leur intérieur soit peint. */
  toitsEnAttente(): readonly string[];
  /**
   * Image carrée de toute la carte, brouillard compris, pour la mini-carte ; null en Atelier. Toujours le même canevas,
   * remis à jour à l'appel si le terrain, les maisons ou les découvertes ont changé (1 m = `cote / côté de la carte` px).
   */
  miniCarte(etat: EtatJeu, cote?: number): HTMLCanvasElement | null;
  /** Le groupe de bêtes sauvages sous ce point (m), à `tolerance` près ; et où l'on voit celles d'un groupe. Absents : on dessine sans carte graphique, les bêtes ne se montrent pas. */
  gibierSous?(p: { x: number; y: number }, tolerance: number): string | null;
  gibierVu?(etat: EtatJeu, groupeId: string): readonly { x: number; y: number; r: number }[];
}

/** Une chose suivie d'une image à l'autre, par son identifiant dans l'état. */
interface Suivi {
  /** Clé que l'état demande, et depuis quand. */
  voulue: string;
  change: number;
  /** Clé affichée : la même, ou la précédente en attendant. */
  courante: string;
  sansAngle: string;
  /** Clé demandée, sans le climat : d'un pas de saison à l'autre, c'est la même chose. */
  nue: string;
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
  ombres: { o: OmbreFaite; hauteur: number; vao: WebGLVertexArrayObject | null; vbo: WebGLBuffer | null; vaoPochoir: WebGLVertexArrayObject | null; vboPochoir: WebGLBuffer | null; pied: Boite | null }[];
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
  /** La même chose à l'étape de climat voisine, à mêler à celle-ci. */
  f2: FicheGl | null;
  /** Agrandissement de l'image, déjà compris dans `c` et `sn`. */
  taille: number;
  /** Opacité des parties « toit ». */
  toit: number;
  /** Opacité de l'ensemble : ce qu'on n'a pas encore bâti se devine, sans ombre ni lueur. */
  voile: number;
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

/** Un paquet d'arbres sauvages, avec la place que prend son ombre. */
interface ForetPosee {
  b: BlocForet;
  version: number;
  zone: Boite;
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
  // Partie sur la carte :
  acteurs: Acteur[];
  /** Climat montré : étapes et mélange. */
  saison: string;
  part: number;
  forets: ForetPosee[];
  animaux: GroupeVu[];
  /** Tuiles du sol, et places où il n'y en a encore aucune. */
  sol: TuilePosee[];
  trous: Boite[];
  /** Rang du premier collage au-dessus de l'eau, des buissons, des couronnes d'arbres. */
  rangs: { sol: number; meubles: number; murs: number; bas: number; gens: number; haut: number };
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
/** Un toit attend ce temps (ms) après la dernière chose de son intérieur qui soit arrivée : mieux vaut un instant fermé qu'une maison qui se remplit. */
const ATTENTE_TOIT = 4000;
/** Et jamais plus que ce temps en tout (ms), même si l'intérieur avance encore : un appareil à la peine montre alors ce qu'il a. */
const ATTENTE_TOIT_MAX = 20000;
/** Une porte ou un volet va d'un bout à l'autre en ce temps (ms). */
const DUREE_BATTANT = 420;
const FOND_JOUR = '#2b2420';
const FOND_NUIT = '#15141f';
/** Sous la montagne, là où rien n'est encore peint. */
const FOND_ROCHE = '#0f0b12';
/** Pendant un geste sur une maison, images plus légères : elles arrivent plus vite derrière le doigt. */
const PALIER_GESTE = 45;
/** Sans aucun geste depuis ce temps (ms), le moteur se met au repos. */
const REPOS_APRES = 1000;
/**
 * Au repos, écart minimal entre deux images, en ms. `vivant` : une fumée, une flamme ou une lampe qui scintille est à
 * l'écran, environ dix images par seconde, sinon le jeu a l'air bloqué. `calme` : rien d'animé, trois au plus.
 * (Un peu moins de 100 : l'écran bat toutes les 16,7 ms, il ne faut pas manquer le sixième battement.)
 */
const CADENCE_REPOS = { geste: 42, vivant: 95, calme: 330 } as const;
/** Écart entre deux images (ms) quand on n'attend que les ouvriers et que l'affichage leur prendrait le processeur. */
const CADENCE_ATTENTE = 200;
/** Au repos, une ombre peut retarder d'un pixel CSS avant qu'on repeigne, et pas plus souvent que `PASSAGE_OMBRES` (ms). */
const RETARD_REPOS = 1;
/** Au-delà de cet écart d'une image à l'autre (heures de jeu), le joueur a changé l'heure : le temps qui passe n'en fait jamais autant. */
const SAUT_HEURE = 0.25;
/** Blocs repeints par image, au moins, quand l'heure a sauté : quelques images plus longues, plutôt que d'anciennes ombres qui traînent. */
const BLOCS_SAUT = 6;
/** Attente la plus longue (ms) pour montrer ensemble des images commandées ensemble. */
const ATTENTE_GROUPE = 300;
/** Au-delà (ms), les retouches reprennent même si ce passage n'est pas fini. */
const ATTENTE_SAUT = 1500;
/** Part de la mémoire d'images que l'écran peut prendre sans que l'on renonce à préparer les étages voisins. */
const PART_ECRAN = 0.55;
/** On change d'étage : au plus, l'ancien reste à l'écran ce temps-là en attendant que le neuf soit net, puis complet (ms). */
const PATIENCE_ETAGE = { net: 800, complet: 4000 } as const;
/** Et au plus, dans une vue fixe où rien ne presse : une image longue s'y remarque plus qu'un détail mis à jour un peu plus tard. */
const BLOCS_CALME = 5;
/** Battants dont on garde toutes les positions prêtes : les plus proches du centre de l'écran. */
const BATTANTS_PRETS = 14;
/** Portée de la lanterne d'une halle au-delà de son toit fermé (m). */
const LUEUR_HALLE = 3.4;
/** Rayon de la lueur qui respire autour d'une lampe de mine (m). */
const LUEUR_LAMPE = 0.9;
/** Un arbre et son ombre débordent au plus d'autant (m). */
const PORTEE_ARBRE = 9;
const elargir = (b: Boite, d: number): Boite => ({ x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d });
const unir2 = (a: Boite | null, b: Boite | null): Boite | null => (b ? unir(a, b) : a);
const PASSAGE_OMBRES = 480;
const contientBoite = (b: Boite, p: Vec): boolean => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
/** Opacité de la charpente et du chaume pendant qu'on les pose : on voit la pièce dessous, donc que l'ouvrage est en l'air. */
export const TOIT_EN_COURS = 0.62;
/** Priorité de ce qu'on lit s'il est là, sans jamais le demander. */
const HORS_LISTE = 100;
/** Entre deux images quand quelqu'un marche sous la pluie (ms) : trente par seconde suffisent. */
const PAS_PLUIE = 32;
/** Quand quelqu'un marche dans une vue fixe, écart minimal entre deux images (ms). */
const PAS_MARCHE = 14;
/** Sans passage d'ombres depuis ce temps-là (ms), préparer des blocs hors de l'écran en vaut la peine. */
const SOLEIL_LENT = 2500;
const CALME = 170;
/** Blocs par image à partir desquels la carte graphique est jugée à l'aise. */
const CADENCE_AISEE = 8;
const ESPACE_BROUILLONS = 85;
/** Blocs gardés à l'échelle du moment (256 Ko chacun). */
const BLOCS_GARDES = 110;
/** Octets envoyés à la carte graphique par image : au-delà, on attend l'image suivante. */
const BUDGET_ENVOI = 1_300_000;
/** Ce qu'on voit du joueur à travers un feuillage. */
const DEVINE = 0.78;
/** La brume se lève en ce temps (ms), et attend au plus celui-ci que les arbres aussi soient prêts. */
const LEVEE_BRUME = 420;
const PATIENCE_BRUME = 900;
/** Appareil dépassé : passé ce délai (ms), un sol grossier suffit pour lever la brume. Elle ne recouvre jamais le joueur. */
const PATIENCE_MAX_BRUME = 2500;

/** Demi-taille d'un signe au-dessus d'une tête (px CSS). */
export const SIGNE = 13;
interface Signe { besoin: BesoinMontre; grave: boolean; p: Vec; /** Sous le toit fermé de cette maison. */ chez: string | null }
export const hauteurFanion = (echelle: number): number => Math.max(24, Math.min(46, 1.25 * echelle));

const adoucir = (t: number): number => t * t * (3 - 2 * t);
/** Ni la brume qui se lève en marchant, ni un arbre qui tombe ne comptent ici : voir `zoneDecouverte` et `sauvagesChanges`. */
const memeCarte = (a: EtatJeu['carte'], b: EtatJeu['carte']): boolean => a === b || (!!a && !!b && a.possede === b.possede && a.graine === b.graine && a.taille === b.taille);
/** Place (m) des cellules découvertes entre deux masques ; null s'ils disent pareil. */
function zoneDecouverte(a: Masque | undefined, b: Masque | undefined): Boite | null {
  if (a === b || !a || !b) return null;
  let z: Boite | null = null;
  b.lignes.forEach((l, y) => {
    const v = a.lignes[y];
    if (l === v) return;
    for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) if (!contientCase(a, x, y)) z = unir(z, { x0: x, y0: y, x1: x + 1, y1: y + 1 });
  });
  const c = COTE_CELLULE_BROUILLARD;
  return z && { x0: (z as Boite).x0 * c, y0: (z as Boite).y0 * c, x1: (z as Boite).x1 * c, y1: (z as Boite).y1 * c };
}
/** Places des arbres, rochers et buissons enlevés, remis ou déplacés entre deux états de la même carte. */
function sauvagesChanges(a: EtatJeu, b: EtatJeu): Boite[] {
  const avant = new Map(a.carte!.sauvages.map((s) => [s.id, s]));
  const ids = new Set(b.carte!.sauvages.filter((s) => avant.get(s.id) !== s).map((s) => s.id));
  const apres = new Set(b.carte!.sauvages.map((s) => s.id));
  for (const id of avant.keys()) if (!apres.has(id)) ids.add(id);
  return [...ids].flatMap((id) => [sauvageDe(a, id), sauvageDe(b, id)]).flatMap((s) => (s ? [{ x0: s.x, y0: s.y, x1: s.x, y1: s.y }] : []));
}
/** Même terrain, à l'horloge près : le temps qui passe donne un nouvel état à chaque image sans rien changer d'autre. */
const memeEtat = (a: EtatJeu | null, b: EtatJeu): boolean => a === b || (!!a && memeCarte(a.carte, b.carte) && a.maisons === b.maisons && a.enceintes === b.enceintes && a.meubles === b.meubles && a.exterieurs === b.exterieurs && a.traces === b.traces && a.dallages === b.dallages && a.ponts === b.ponts && a.terrain === b.terrain);
/** Portes et volets touchés. À part de `memeEtat` : les gens en ouvrent sans cesse, ce n'est pas construire. */
const memesBattants = (a: EtatJeu | null, b: EtatJeu): boolean => a === b || (!!a && a.portes === b.portes && a.volets === b.volets);
/** L'interface refait souvent ses marques à chaque image : on compare ce qu'elles disent. */
const memesMarques = (a: readonly Marque[], b: readonly Marque[]): boolean =>
  a === b || (a.length === b.length && a.every((m, i) => {
    const n = b[i]!;
    return m === n || (m.style === n.style && m.texte === n.texte && m.ferme === n.ferme && m.points.length === n.points.length && m.points.every((p, k) => p.x === n.points[k]!.x && p.y === n.points[k]!.y));
  }));
const memesListes = <T>(a: readonly T[], b: readonly T[]): boolean => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

/** Les deux mêmes images de quelqu'un, au même endroit, sous la même lumière. */
const memeAllure = (a: Foule['vus'][number], b: Foule['vus'][number]): boolean =>
  a.attitude === b.attitude && a.x === b.x && a.y === b.y && a.angle === b.angle && a.k === b.k && a.ombre === b.ombre && a.direct === b.direct && a.derriere === b.derriere && a.couvert === b.couvert && a.point === b.point && a.chute === b.chute && a.couche === b.couche && a.interieur === b.interieur && a.figure?.demi === b.figure?.demi &&
  a.aura?.k === b.aura?.k && a.aura?.x === b.aura?.x && a.aura?.y === b.aura?.y && a.zone.x0 === b.zone.x0 && a.zone.y0 === b.zone.y0 && a.zone.x1 === b.zone.x1 && a.zone.y1 === b.zone.y1;
/** Ce qu'un bloc montre au-dessus des gens (feuillages, toits, oiseaux), et à côté ses ombres : deux carrés d'un bloc, l'un contre l'autre. */
interface Devant {
  /** Sa case dans l'atlas. */
  no: number;
  /** Le bloc, et la peinture de lui que l'on suit. */
  de: Surface;
  tour: number | undefined;
  gain: number;
  /** Force du soleil quand il a été peint. */
  force: number;
  /** Ce qui n'est plus à jour ; et si cela se verrait. */
  presse: boolean;
  sale: Boite | null;
  vu: number;
}
/** Rectangle de l'écran, en pixels de canevas depuis le bas. */
interface Coin { x: number; y: number; l: number; h: number }
/**
 * Réunit les boîtes quand leur réunion ne couvre pas plus que leur somme. Deux qui se touchent à peine restent deux : là où elles se recouvrent, on
 * peint deux fois les mêmes pixels, mais une file de gens ne fait plus un seul grand morceau à refaire dès que l'un d'eux bouge.
 */
function regrouperBoites(boites: readonly Boite[]): Boite[] {
  const surface = (b: Boite): number => (b.x1 - b.x0) * (b.y1 - b.y0);
  const res: Boite[] = [];
  for (const b of boites) {
    let q = b;
    for (let i = 0; i < res.length; i++) {
      const u = unir(res[i]!, q);
      if (surface(u) > surface(res[i]!) + surface(q)) continue;
      res.splice(i, 1);
      q = u;
      i = -1;
    }
    res.push(q);
  }
  return res;
}

export class MoteurGl implements MoteurJeu {
  private outils: Atelier3D;
  private fluxImages: Flux;
  private fluxTampons: Flux;
  private fluxBlocs: Flux;
  private fluxTextes: Flux;
  private fluxLumieres: Flux;
  /** Lumières qui bougent : la lueur du personnage du joueur. */
  private fluxMobiles: Flux;
  private readonly flammes = new Float32Array(FLAMMES_MAX);
  private fluxGuides: Flux;
  private fluxGrille: Flux;
  private fluxGens: Flux;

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
  /** `attente` : depuis quand rien de neuf n'est arrivé dessous ; `demande` : depuis quand on attend ; `manquent` : choses de l'intérieur pas encore peintes. */
  private readonly toits = new Map<string, { t: number; attente: number; attend: boolean; demande: number; manquent: number }>();
  private readonly pieces = new WeakMap<PlanMaison, Vec[][]>();
  /** Partie sur la carte ; null en Atelier. */
  private monde: Monde | null = null;
  private mini: MiniCarte | null = null;
  /** Ce qui suit l'heure est demandé d'avance : le soir venu, il n'y a plus rien à peindre. */
  private avantNuit = false;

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
  private sourcesEtiquettes: { exterieurs: unknown; traces: unknown; toits: string; noms: unknown; pancartesDeLieu: unknown } | null = null;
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
  /** De même, mais seulement pour ce qui est à l'écran. */
  private aFinirIci = false;

  private repartition: { eteints: string; maisons: unknown; enceintes: unknown; meubles: unknown; r: Repartition } | null = null;
  /** État de la dernière scène montée. */
  private vuAvant: EtatJeu | null = null;
  /** La scène ne correspond plus à ce qu'on demande : à remonter dès que possible. */
  private aRefaire = true;
  /** Un toit s'ouvre ou se ferme. */
  private fondu = false;
  private reporte = false;
  /** Des images sont arrivées, d'autres sont attendues d'un instant à l'autre : depuis quand. */
  private groupeA: number | null = null;
  /** Grande retouche peinte en coulisse sur plusieurs images, puis montrée d'un coup. */
  private lot: { jeu: Jeu; reste: { j: Jeu; bloc: Bloc }[]; faits: { bloc: Bloc; neuf: Bloc; /** Ce qui y change, tant que l'échange n'est pas fait. */ sale: Boite | null }[]; images: number } | null = null;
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
  private carte: { zone: Boite; px: number; image: number; nuit: number; cle: string; mobiles: string; /** Instant des flammes, et places des lueurs qui bougent. */ temps: number; places: Boite[] } | null = null;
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
    ({ fluxImages: this.fluxImages, fluxTampons: this.fluxTampons, fluxBlocs: this.fluxBlocs, fluxTextes: this.fluxTextes, fluxLumieres: this.fluxLumieres, fluxMobiles: this.fluxMobiles, fluxGuides: this.fluxGuides, fluxGrille: this.fluxGrille, fluxGens: this.fluxGens } = this.creerFlux());
    this.chantier = new Chantier(options.ouvriers, options.sansOuvrier);
    canvas.addEventListener('webglcontextlost', this.surPerte);
    canvas.addEventListener('webglcontextrestored', this.surRetour);
  }

  private creerFlux(): Record<'fluxImages' | 'fluxTampons' | 'fluxBlocs' | 'fluxTextes' | 'fluxLumieres' | 'fluxMobiles' | 'fluxGuides' | 'fluxGrille' | 'fluxGens', Flux> {
    const { gl } = this;
    const images = (): Flux => new Flux(gl, FLOTTANTS_IMAGE, [4]);
    return { fluxImages: images(), fluxTampons: images(), fluxBlocs: images(), fluxTextes: images(), fluxLumieres: new Flux(gl, FLOTTANTS_LUMIERE, ATTRIBUTS_LUMIERE), fluxMobiles: new Flux(gl, FLOTTANTS_LUMIERE, ATTRIBUTS_LUMIERE), fluxGuides: new Flux(gl, FLOTTANTS_GUIDE, [4, 3, 4]), fluxGrille: new Flux(gl, 4, [4]), fluxGens: new Flux(gl, FLOTTANTS_GENS, ATTRIBUTS_GENS) };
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
    this.reperes = [];
    this.lot = this.passe = this.compose = null;
    this.foule = this.empreintes = null;
    this.rodage = null;
    this.doubles = [];
    this.copies.clear();
    this.devants.clear();
    this.atlas = this.grilleCarreaux = null;
    this.poses = 0;
    this.eclairee = this.carte = null;
    this.aRefaire = true;
    this.outils = new Atelier3D(this.gl);
    this.reserve = new Reserve(this.outils);
    this.jeu = this.ancien = this.prochain = this.scene = null;
    this.changement = null;
    this.etageMontre = this.etageVise;
    this.monde = null;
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
    const m = this.monde;
    if (m && (m.bouge || !m.voilePret || m.saisons.presse || (m.saisons.part > 0 && !m.voisinePrete) || (m.cible === 'loin' && !m.loinPret))) return false;
    // Le jeu de blocs complet n'a pas encore remplacé l'ancien : ce qu'on voit n'est pas fini.
    if (m && m.cible !== 'loin' && (this.ancien || (this.jeu && !this.complet(this.jeu, this.zone)))) return false;
    return !this.manque && !this.remuant && !this.toitAttend && !(m ? this.aFinirIci : this.aFinir) && !this.etiquettesBougent && this.net && !(m ? this.chantier.attend(PRIORITE.nettete + 0.3) : this.chantier.enAttente) && (m ? this.chantier.attendues : this.chantier.livrees) === 0 && this.image > 0;
  }

  diagnostic(): Diagnostic {
    return {
      ...this.chrono.lire(performance.now()),
      images: this.images.taille,
      memoireMo: (this.images.poids + this.textes.poids + this.outils.octetsSurfaces + this.reserve.octets + (this.atlas ? this.atlas.rangs * COLONNES_DEVANT * BLOC * BLOC * 8 : 0) + (this.monde ? this.monde.foret.octets + this.monde.animaux.octets : 0) + this.canvas.width * this.canvas.height * 8) / 1e6,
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

  toitsEnAttente(): readonly string[] {
    return [...this.toits].flatMap(([id, o]) => (o.attend ? [id] : []));
  }

  get vueLointaine(): boolean {
    return this.monde?.cible === 'loin';
  }

  miniCarte(etat: EtatJeu, cote = 200): HTMLCanvasElement | null {
    const carte = carteDe(etat);
    if (!carte) return null;
    if (this.mini?.carte !== carte || this.mini.cote !== cote) this.mini = new MiniCarte(carte, cote);
    return this.mini.lire(avecFamilles(pourDessin(etat)), climatPour(joursDe(etat)));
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

  rendre(recu: EtatJeu, camera: Camera, voulu: Affichage, tempsS: number): void {
    if (this.detruit || this.perdu) return;
    // Ce que les familles ont bâti se dessine avec le reste ; les règles, elles, ne lisent que l'état reçu (`familles-union.ts`).
    const tenus = portesTenues(recu);
    const etat = avecFamilles(pourDessin(recu), tenus);
    const affichage = voulu.apercu ? { ...voulu, apercu: avecFamilles(apercuPourDessin(voulu.apercu, recu), tenus) } : voulu;
    const t = performance.now();
    const ecart = this.chrono.debut(heureImage());
    const vu = affichage.apercu ?? etat;
    const { heure } = etat.horloge;
    this.suivreMonde(vu, etat, camera);
    this.suivreGens(etat, camera, tempsS);
    let { foule } = this;
    // La brume se lève autour de qui marche : la scène suit, sans compter comme un geste du joueur.
    const decouvert = vu.carte?.decouvert;
    if (this.decouvert && decouvert !== this.decouvert) {
      this.levee = unir2(this.levee, zoneDecouverte(this.decouvert, decouvert));
      this.aRefaire = true;
    }
    this.decouvert = decouvert;
    this.suivrePrises(vu);
    this.suivreRecolte(vu, t);
    if (this.monde) {
      if (this.fouille.suivre(vu, affichage.toitsOuverts, this.passants.find((g) => g.personne.joueur), affichage.etage, t)) this.aRefaire = true;
      this.monde.pavage.poserFouilles(this.fouille.vue);
      this.changerEtage(this.fouille.etage ?? 0, t);
    }
    this.braises = demeuresActives(etat);
    const noir = this.braises ? noirDe(affichage.etage) : 0;
    if (noir !== this.noir) this.aRefaire = true;
    this.noir = noir;
    this.etatVu = etat;
    this.ciel.suivre(vu, t, this.monde ? climatPour(joursDe(etat)).neige : 0, affichage.ciel);
    // Il pleut, il neige : l'image se recompose, mais rien du pays n'est repeint. Au repos, vingt fois par seconde ; trente si quelqu'un marche.
    const tombe = this.ciel.bouge && !this.noir && this.etageMontre > -2 && this.monde?.cible !== 'loin';
    // Une image de plus quand cela cesse, pour ne rien laisser à l'écran.
    const pleut = tombe || this.tombait;
    if (tombe) this.ciel.allegement.noter(ecart, this.chrono.periode, t);
    const tout = this.aRedessiner(vu, heure, camera, affichage, t);
    if (!tout && !(pleut && t - this.dessineA >= this.ciel.pas) && !(foule?.marche && t - this.dessineA >= (pleut ? PAS_PLUIE : PAS_MARCHE)) && !(foule?.anime && t - this.dessineA >= (foule.travaille ? CADENCE_REPOS.geste : CADENCE_REPOS.vivant)) && !(this.rodage?.length && t - this.dessineA >= 30) && !(this.sentiersNeufs(etat) && t - this.dessineA >= CADENCE_REPOS.vivant)) {
      if (this.rangeSeul) this.rangerDAvance(t);
      this.ombresAuCalme(t);
      return;
    }
    this.dessineA = t;
    [this.tombait, this.voileVu] = [tombe, this.ciel.voile];
    this.retaille = false;
    // Seuls les gestes disent si l'appareil suit : au repos, on dessine peu et la mesure ne vaudrait rien.
    const actif = t - this.activite < CALME;
    if (this.options.finesseAuto !== false) {
      // Tant qu'on ignore la cadence de l'écran, un rythme lent ne prouve rien.
      // Peindre des blocs ou ranger des images ralentit aussi, mais une image moins fine n'y changerait rien.
      const change = actif && this.sobre && (this.chrono.periode > 0 || this.image > 600) && this.finesse.noter(ecart, t, this.chrono.periode);
      const net = this.finesse.part === 1 || (this.net && !actif);
      if (change || net !== this.net) {
        this.net = net;
        this.ajusterCanevas();
        this.retaille = false;
      }
    }

    this.image++;
    this.cadence.noter(ecart, this.peints, this.chrono.periode);
    const dt = Math.min(100, t - this.instant);
    this.instant = t;
    this.temps = tempsS;
    this.appels = this.peints = 0;
    const monde = this.monde;
    if (monde) this.basculer(monde, t, dt);
    if (monde?.cible === 'loin') return this.rendreLoin(monde, vu, camera, affichage, heure, dt, t);
    const nouveauPalier = this.regler(camera, t);
    const env = this.envDe(heure, { pxParM: this.palier, temps: tempsS });
    // Au fond de la mine, il est toujours la même heure.
    const heures = Math.abs(env.heure - (this.envDessine?.heure ?? env.heure));
    if (Math.min(heures, 24 - heures) > SAUT_HEURE) [this.sautSoleil, this.sautA] = [true, t];
    this.astre = env.ombre;
    // Rien n'est encore peint : autant commencer au bon soleil.
    if ((!this.ancien || this.changement) && !this.jeu?.blocs.size) this.soleil = env.ombre;
    this.envDessine = env;
    const cran = env.nuit <= 0.004 ? 0 : Math.max(1, Math.round(env.nuit * CRANS_NUIT)) / CRANS_NUIT;

    const s = this.scene;
    const derive = s ? Math.hypot(s.soleil.dx - env.ombre.dx, s.soleil.dy - env.ombre.dy) + Math.abs(s.soleil.force - env.ombre.force) : 0;
    const z = this.zone;
    // Sur la carte, la scène ne contient que les environs : un bloc visible doit y tenir tout entier.
    const bord = monde ? this.jeu!.cote : 0;
    const sorti = !s || z.x0 - bord < s.zone.x0 || z.y0 - bord < s.zone.y0 || z.x1 + bord > s.zone.x1 || z.y1 + bord > s.zone.y1;
    // Pendant une grande retouche, la scène ne bouge plus : la suivante partira de l'état du moment.
    if (this.lot && (sorti || this.lot.jeu !== this.jeu)) this.finirLot();
    let arrivages = !this.lot && this.recevoir(t);
    // Vue fixe : on attend un peu que toutes les images commandées soient là, pour ne repeindre leur place qu'une fois.
    if (arrivages) this.groupeA ??= t;
    if (this.groupeA !== null) {
      arrivages = !monde || sorti || !!this.lot || this.enCoulisse || this.toitAttend || this.fondu || this.remuant || t - this.activite < CALME || !this.chantier.attendues || t - this.groupeA > ATTENTE_GROUPE;
      if (arrivages) this.groupeA = null;
    }
    this.blocsMontres = (tout && !this.gensSeuls) || arrivages || !!this.lot || this.aRefaire || sorti;
    this.aRefaire ||= arrivages || nouveauPalier;
    const memeCadre = !sorti && !this.aRefaire && !this.toitAttend && !this.fondu && derive <= 0.04 && cran === s.nuit && memesListes(this.toitsAvant, affichage.toitsOuverts);
    // Ranger de grosses images a déjà pris du temps : la scène attendra l'image suivante.
    const souffler = arrivages && !sorti && !this.reporte && performance.now() - t > 3;
    this.reporte = souffler;
    if (this.lot || souffler || (memeCadre && this.remuant && this.suivreGeste(vu, t))) {
      // Rien à remonter.
    } else if (sorti || this.aRefaire || this.toitAttend || this.remuant || derive > (s.cheminees ? 0.04 : 0.08) || cran !== s.nuit || (s.horloges && Math.floor(env.heure * CRANS_HEURE) !== Math.floor(s.heure * CRANS_HEURE)) || !memeEtat(this.vuAvant, vu) || !memesBattants(this.vuAvant, vu) || !memesListes(this.toitsAvant, affichage.toitsOuverts)) {
      this.aRefaire = false;
      this.vuAvant = vu;
      this.toitsAvant = [...affichage.toitsOuverts];
      this.nuit = cran;
      this.avantNuit = !!monde && (cran === 0 ? heure > 12 : cran === 1);
      this.variantes = cran === 0 ? ['jour'] : cran === 1 ? ['nuit'] : ['jour', 'nuit'];
      this.monter(vu, affichage, env, dt, t);
    }
    this.animer(vu, env, t);
    this.suivreTraces(etat, t);
    this.peindreBlocs(t);
    this.suivreOmbres(t);
    if (monde) {
      if (this.peints) this.poserRepere();
      // Un autre étage : ses gens sont ceux que l'on voit, dès cette image.
      if (this.changement ? this.montrerEtage(t) : void this.echanger(t)) {
        this.suivreGens(etat, camera, tempsS);
        foule = this.foule;
      }
    }
    // Tant que l'on voit encore l'étage d'avant, sa lumière ne change pas.
    const envVu = this.changement ? this.envDe(heure, { pxParM: this.palier, temps: tempsS }, this.etageMontre) : env;
    // Le doigt est levé et tout se prépare derrière l'image en place : la recomposer ne montrerait rien de neuf.
    const inchange = !pleut && !foule?.marche && !monde?.brume.a && this.enCoulisse && monde!.loin === 0 && !monde!.bouge && !this.fondu && t - this.activite >= CALME && this.composeL === this.canvas.width && t - this.composeA < 250;
    if (!inchange) {
      this.rodage ??= this.preparerRodage();
      this.rodage.shift()?.();
      const coin = pleut || this.blocsMontres || this.ombresPretes ? null : this.coinDesGens(camera, (this.flammesNeuves = this.vivant && (this.nuit > 0 || this.lampesVues().length > 0) && t - this.flammesA >= CADENCE_REPOS.vivant - 8));
      this.peindreGens(coin && this.versMonde(coin, camera));
      this.preparerDevants();
      if (coin && !coin.length) {
        if (this.flammesNeuves) this.flammesA = t;
        this.flammesNeuves = false;
      }
      else if (coin) this.composerAutour(coin, vu, affichage, t);
      else this.afficherEcran(envVu, vu, t);
      this.rendreDoubles();
      if (foule) foule.anime = false;
      this.composeA = t;
      this.ombresPretes = false;
      this.composeL = this.canvas.width;
      if (pleut) this.pleuvoir(vu, envVu, tempsS);
      if (!coin) {
        this.peindreGuides(vu, affichage, envVu, dt);
        this.entierA = this.flammesA = t;
        this.compose = { l: this.canvas.width, h: this.canvas.height, cx: camera.cx, cy: camera.cy, e: camera.echelle, env: envVu, temps: tempsS };
      }
      this.zonesMontrees = [];
      this.gensPoses = new Map((foule?.vus ?? []).map((v) => [v.id, v]));
      this.placesPosees = this.placesSignes(camera);
    }
    if (this.image % 120 === 0) this.balayer();
    this.chantier.distribuer();
    this.chantier.travaillerIci(4);
    const cout = performance.now() - t;
    this.sobre = this.peints <= 2 && !arrivages && cout < PERIODE_VISEE * 0.7;
    this.chrono.fin(cout, t);
  }
  /** L'image précédente n'a fait qu'afficher : si elle a tardé, c'est la taille de l'écran qui coûte. */
  private sobre = false;

  // ---------------------------------------------------------------- La carte

  /** Tient à jour ce qu'on sait de la carte : au changement de partie, tout repart de zéro. */
  private suivreMonde(etat: EtatJeu, vrai: EtatJeu, camera: Camera): void {
    const carte = carteDe(etat);
    if ((this.monde?.carte ?? null) !== carte) {
      this.abandonnerPasse();
      for (const j of [this.jeu, this.ancien, this.prochain, this.ensemble]) this.rendreJeu(j);
      if (this.lot) for (const { neuf } of this.lot.faits) this.reserve.rendre(neuf.s);
      this.lot = null;
      this.jeu = this.ancien = this.prochain = this.scene = null;
      this.changement = null;
      this.suivis.clear();
      this.toits.clear();
      this.aRefaire = true;
      this.palier = 0;
      this.monde = null;
      if (carte) {
        this.chantier.poserCarte(carte);
        // Un village déjà vu reste en mémoire : on y revient sans attendre.
        this.images.plafond = Math.max(this.images.plafond, (this.options.memoireMo ?? memoireCarte()) * 1e6);
        // Un village meublé et sa forêt, sur deux étapes de l'année, dépassent les 500 fiches de l'Atelier ; elles sont légères.
        this.fiches.plafond = 1200;
        this.monde = new Monde(
          carte,
          this.outils,
          { lire: (c) => this.images.lire(c, this.image), voir: (c) => this.images.voir(c), vouloir: (c, p, creer) => this.chantier.vouloir(c, p, creer) },
          (sauvage, palier, etape, visible) => this.lireSauvage(sauvage, palier, etape, visible),
          joursDe(vrai),
        );
        this.zone = zoneVisible(camera, this.largeur, this.hauteur);
      }
    }
    const m = this.monde;
    if (!m) return;
    m.pavage.poserDallages(etat.dallages);
    // L'écran suit la date : le mélange des deux étapes avance avec elle, ou la rattrape si on a sauté des jours.
    const avant = m.cleSaison;
    const [a, b] = [m.saisons.a, m.saisons.b];
    m.saisons.avancer(situer(joursDe(vrai)), Math.min(100, performance.now() - this.saisonA), m.voisinePrete);
    this.saisonA = performance.now();
    if (m.saisons.a !== a || m.saisons.b !== b) m.voisinePrete = m.saisons.a === b && m.saisons.b === a;
    if (m.cleSaison !== avant || m.saisons.b !== b) this.aRefaire = true;
  }
  private saisonA = 0;

  /** Passe de la vue détaillée à la carte ancienne, et retour, selon le zoom. */
  private basculer(m: Monde, t: number, dt: number): void {
    const { loin, pres } = seuilsVueLointaine(this.largeur, this.hauteur);
    const e = this.avant!.e;
    // Entre les deux seuils, les deux dessins se fondent selon le zoom ; le doigt arrêté, le plus proche l'emporte.
    const u = Math.max(0, Math.min(1, (pres - e) / (pres - loin)));
    const zoome = t - this.zoomA < 260;
    const voulu = zoome || m.cible === null ? u : u > 0.5 || (u === 0.5 && m.loin > 0.5) ? 1 : 0;
    const cible = voulu >= 1 ? 'loin' : 'pres';
    if (m.cible === null) m.loin = u > 0.5 ? 1 : 0;
    if (cible !== m.cible) {
      this.aRefaire = cible === 'pres';
      m.cible = cible;
      m.basculeA = t;
    }
    const pas = dt / FONDU_VUE;
    if (voulu > m.loin) {
      // Pas de trou : on attend au moins des tuiles grossières.
      if (m.loinCouvert || t - m.basculeA > ATTENTE_VUE) m.loin = Math.min(voulu, m.loin + pas * (zoome ? 2 : 1));
    } else if (voulu < m.loin) {
      // On ne quitte la carte ancienne que lorsque la vue détaillée est prête derrière elle.
      const prete = !!this.jeu && !!this.scene && !this.scene.trous.some((q) => seTouchent(q, this.zone)) && this.complet(this.jeu, this.zone);
      if (m.loin < 1 || prete || t - m.basculeA > ATTENTE_VUE) m.loin = Math.max(voulu, m.loin - pas * (zoome ? 2 : 1));
    }
  }

  /** Vue de loin : des tuiles, des symboles, et rien d'autre. Ni ombres ni animaux : glisser et pincer ne coûtent presque rien. */
  private rendreLoin(m: Monde, etat: EtatJeu, camera: Camera, affichage: Affichage, heure: number, dt: number, t: number): void {
    if (this.lot) this.finirLot();
    if (this.changement) this.montrerEtage(t, true);
    this.compose = null;
    this.entierA = t;
    if (this.foule) this.foule.anime = false;
    this.cam = camera;
    this.zone = zoneVisible(camera, this.largeur, this.hauteur);
    if (Math.abs(camera.echelle - this.echelleAvant) > 1e-6) {
      this.echelleAvant = camera.echelle;
      this.zoomA = t;
    }
    if (!this.net && t - this.activite >= CALME) {
      this.net = true;
      this.ajusterCanevas();
      this.retaille = false;
    }
    this.recevoir(t);
    this.chantier.nouvelleListe();
    this.aRefaire = this.manque = this.remuant = this.fondu = this.toitAttend = this.vivant = this.aFinir = this.aFinirIci = this.contenuChange = false;
    const env = this.envDe(heure, { temps: this.temps });
    this.astre = env.ombre;
    this.envDessine = env;
    if (m.loin >= 1 && this.scene) {
      // La vue détaillée n'est plus à l'écran : on rend sa mémoire.
      this.abandonnerPasse();
      for (const j of [this.jeu, this.ancien, this.prochain]) this.rendreJeu(j);
      this.jeu = this.ancien = this.prochain = this.scene = this.eclairee = null;
      m.animaux.oublier();
      this.fluxLumieres.vider();
      this.images.evincer(this.image);
      this.fichesJetees.vider(new Set());
    }
    if (!this.scene) {
      this.images.evincer(this.image);
      this.imagesJetees.vider(new Set());
    }
    this.afficherEcran(env, etat, t);
    // On sème d'avance les environs du centre : c'est là qu'on se rapprochera.
    const pres = seuilsVueLointaine(this.largeur, this.hauteur).pres;
    const [dx, dy] = [this.largeur / 2 / pres, this.hauteur / 2 / pres];
    this.blocsConnus(m, etat, { x0: camera.cx - dx, y0: camera.cy - dy, x1: camera.cx + dx, y1: camera.cy + dy }, 1.5);
    this.aRefaire = this.manque = false;
    this.releverEtiquettes(etat, affichage);
    this.peindreGuides(etat, affichage, env, dt);
    if (this.image % 120 === 0) this.balayer();
    this.chantier.distribuer();
    this.chantier.travaillerIci(4);
    this.chrono.fin(performance.now() - t, t);
  }

  /** Dessin partagé d'un arbre ou d'un rocher, pour l'atlas des forêts ; demandé s'il manque. */
  private lireSauvage(s: Sauvage, palier: number, etape: Etape, visible: boolean, avance: number = PRIORITE.dessous): { fiche: Fiche; images: Map<Partie, Image> } | null {
    const cle = cleForet(s, palier, etape);
    const m = this.monde!;
    const f = this.fiches.lire(cle, this.image);
    const images = new Map<Partie, Image>();
    if (f) {
      for (const p of f.fiche.parties) {
        const i = this.images.lire(cleImage(p, 'jour', 0, p.palierBase, 0, 0), this.image);
        if (i) images.set(p, i);
      }
      if (images.size === f.fiche.parties.length) return { fiche: f.fiche, images };
      this.fiches.oublier(cle);
    }
    const priorite = etape === m.etape ? (visible ? PRIORITE.visible + 0.1 : avance) : this.urgenceVoisine(m) + (visible ? 0 : 0.5);
    this.chantier.vouloir(cle, priorite, () => ({ type: 'fiche', nue: `${poseSauvage(s).cle}@${palier}`, cle, sujet: saisonner(poseSauvage(s), etape).sujet, palier, variantes: ['jour'], deja: [] }));
    return null;
  }

  /** L'étape voisine se peint au calme ; si l'on a sauté des jours, elle passe devant la mise au net. */
  private urgenceVoisine(m: Monde): number {
    return m.saisons.presse || m.saisons.bascule || m.saisons.part > 0 ? PRIORITE.nettete : PRIORITE.avance;
  }

  /** Demande tout ce qu'il faut pour mêler l'étape voisine à celle qu'on montre. Vrai quand tout est là. */
  private preparerVoisine(m: Monde, etat: EtatJeu, s: Scene): boolean {
    // Rien ne presse et la mémoire est pleine : ces images chasseraient celles d'aujourd'hui, qu'il faudrait refaire, sans fin.
    if (this.memoirePleine && this.urgenceVoisine(m) >= PRIORITE.avance) return false;
    const { voisine } = m;
    const urgence = this.urgenceVoisine(m);
    let pret = true;
    for (const a of s.acteurs) {
      const nue = a.pose.nue;
      if (!nue || !seTouchent(a.emprise, this.zone)) continue;
      const pose = saisonner(nue, voisine);
      const f = this.fiches.lire(pose.cle, this.image);
      if (!f) {
        pret = false;
        const { courante } = a.s;
        const { variantes, palier } = this;
        this.chantier.vouloir(pose.cle, urgence, () => ({ type: 'fiche', rapide: !!this.monde, nue: nue.cle, cle: pose.cle, sujet: pose.sujet, palier, variantes, deja: this.clesPresentes(courante) }));
        continue;
      }
      const zone = this.versImage(a, this.zone);
      for (const p of f.fiche.parties) {
        if (p.reflet && this.nuit <= 0) continue;
        if (a.pose.sujet.genre === 'maison' && (p.couche === 'mur' && !p.avecToit ? !a.interieur : p.avecToit && a.toit <= 0.003)) continue;
        const palier = Math.max(p.palierBase, a.s.paliers[p.rang] ?? p.palierBase);
        const g = grilleDe(p.boite, palier);
        const seule = g.colonnes * g.lignes === 1;
        const borne = (v: number, max: number): number => (seule ? 0 : Math.max(0, Math.min(max, Math.floor((v * palier) / TUILE))));
        for (let l = borne(zone.y0 - p.boite.y0, g.lignes - 1); l <= borne(zone.y1 - p.boite.y0, g.lignes - 1); l++) {
          for (let c = borne(zone.x0 - p.boite.x0, g.colonnes - 1); c <= borne(zone.x1 - p.boite.x0, g.colonnes - 1); c++) {
            for (const v of p.nuit ? this.variantes : (['jour'] as const)) if (!this.lireImage(p, v, 0, palier, c, l, pose, pose.cle, urgence, false)) pret = false;
          }
        }
      }
    }
    const { decouvert } = etat.carte!;
    const sol = m.pavage.couvrir('sol', this.zone, this.niveauSol(), voisine, urgence, (r) => m.pavage.cachee(decouvert, r));
    // Pressé, un sol encore grossier suffit : le fin suivra.
    const solPret = m.saisons.presse ? !sol.manquent.length : !sol.inexactes;
    return m.foret.preparer(voisine) && pret && solPret;
  }

  private niveauSol(): number {
    return niveauPour('sol', (this.prochain ?? this.jeu)!.px);
  }

  /**
   * Faut-il redessiner ? Rien n'a bougé : non. Seules l'heure ou des flammes avancent : à cadence réduite, et seulement
   * si la différence se voit. C'est ce qui ménage la batterie quand le joueur regarde sans toucher.
   */
  private aRedessiner(etat: EtatJeu, heure: number, c: Camera, a: Affichage, t: number): boolean {
    const v = this.avant;
    const pareil =
      !!v && memeEtat(v.etat, etat) && memesBattants(v.etat, etat) && v.cx === c.cx && v.cy === c.cy && v.e === c.echelle &&
      v.affichage.grille === a.grille && modeEtiquettes(v.affichage) === modeEtiquettes(a) && memesMarges(margesDe(v.affichage), margesDe(a)) && v.affichage.pasGrille === a.pasGrille && memesListes(v.affichage.toitsOuverts, a.toitsOuverts) && v.affichage.etage?.n === a.etage?.n && v.affichage.etage?.lieu === a.etage?.lieu && v.affichage.zonePeinte === a.zonePeinte && v.affichage.zonesDeTous === a.zonesDeTous && memesMarques(v.affichage.marques, a.marques);
    if (this.heureDesVolets(etat, t)) this.aRefaire = true;
    this.avant = { etat, cx: c.cx, cy: c.cy, e: c.echelle, affichage: { ...a } };
    if (!pareil || this.retaille || this.fondu) this.activite = t;
    // Ce qu'un geste a laissé à faire se termine à plein débit : images attendues, blocs à peindre, retour à la pleine densité.
    // Ce qui est livré d'avance (un étage voisin, les environs) ne change rien à l'écran : on le range sans recomposer l'image.
    const livre = this.chantier.livrees > 0;
    const dAvance = livre && !!this.monde && !this.chantier.proches;
    this.rangeSeul = false;
    const reste = this.groupeA !== null || this.etiquettesBougent || this.remuant || this.aRefaire || !!this.lot || (livre && !dAvance) || !this.net || !!this.prochain || !!this.monde?.bouge || !!this.monde?.brume.a || (!!this.monde && (!!this.ancien || this.naissent(t) || t - this.monde.ancienne.a < FONDU_BLOC));
    // Un pas de climat se fond dans le suivant : une vingtaine d'images par seconde suffisent, sans réveiller le reste.
    // Rien ne bouge, on attend des images : redessiner sans cesse volerait du temps à ceux qui les peignent.
    const m = this.monde;
    if (m && t - this.activite >= CALME && !this.aFinirIci && !this.fondu && !this.lot && this.net && this.echangeA === null && !m.bouge && !this.naissent(t) && (this.manque || m.attenteDepuis !== null)) {
      if ((m.attenteDepuis !== null && t - m.attenteDepuis > PATIENCE_VUE) || (this.chantier.attendues > 0 && this.groupeA === null)) this.aRefaire = true;
      return t - this.dessineA >= 70;
    }
    this.repos = !reste && t - this.activite >= REPOS_APRES && !(this.aFinir && t - Math.max(this.activite, this.arriveeA) < 3000);
    // Un toit attend ses meubles et rien d'autre ne bouge : sans carte graphique, chaque image volerait du temps aux ouvriers.
    if (this.toitAttend && !this.fondu && t - this.activite >= CALME) return t - this.dessineA >= CADENCE_ATTENTE;
    // Juste après un geste, on dessine à plein débit au cas où ; si rien n'a changé, la place des gens suffit entre deux écrans entiers.
    // Au fond de la mine, jeu en pause : ni ciel ni ombres. Une fois l'image entière refaite au calme, après le dernier geste, elle n'a plus
    // à revenir : la place des lampes suffit.
    const recent = t - this.entierA < CADENCE_REPOS.calme || (this.etageVise < -1 && this.etageMontre < -1 && v?.etat === etat && this.entierA - this.activite >= REPOS_APRES);
    this.gensSeuls = pareil && !reste && !this.retaille && !this.fondu && recent;
    if (!this.repos || this.ombresPretes) return true;
    // L'heure a sauté : tant que les ombres d'avant sont à l'écran, on dessine à plein débit, même si rien d'autre ne bouge.
    if (this.sautSoleil && this.scene) return true;
    // La brume attend le paysage qu'elle cache pour se lever.
    if (this.monde?.brume.suivante) return t - this.dessineA >= 50;
    // Au repos : ce qui est animé continue de vivre, horloge en marche ou non ; sinon, à peine plus que les ombres qui avancent.
    const vivant = this.vivant;
    const charge = this.cadence.blocs < CADENCE_AISEE && this.chantier.enAttente > 0;
    // La nuit, compté depuis le dernier vacillement : quelqu'un qui marche, recomposé seul, n'arrête pas la lueur des flammes.
    const trop = recent && t - (vivant && this.nuit > 0 ? this.flammesA : this.dessineA) < (vivant ? (charge ? CADENCE_ATTENTE : CADENCE_REPOS.vivant) : CADENCE_REPOS.calme);
    if (!trop && (vivant || this.aFinir || this.heureSeVoit(heure, t))) return true;
    this.rangeSeul = dAvance;
    return false;
  }

  /** Rien à redessiner, mais une livraison d'avance attend sa place en mémoire. */
  private rangeSeul = false;
  /** La range, et donne la suite aux ouvriers, sans toucher à l'écran. Après la dernière, la scène est revue une fois. */
  private rangerDAvance(t: number): void {
    this.image++;
    if (this.recevoir(t)) this.aRefaire = true;
    if (this.image % 120 === 0) this.balayer();
    this.chantier.distribuer();
    this.chantier.travaillerIci(4);
  }

  /** Portails des clôtures, à leur place, et s'ils sont ouverts. */
  private portailsDe(etat: EtatJeu): readonly { t: TracePose; q: PortailPlace; but: { ouverture: number; barree: boolean } }[] {
    if (this.portails?.traces !== etat.traces) this.portails = { traces: etat.traces, liste: etat.traces.flatMap((t) => portailsPlaces(t).map((q) => ({ t, q }))) };
    if (!this.portails.liste.length) return [];
    const etats = etatsPortails(etat);
    return this.portails.liste.map((x) => ({ ...x, but: this.foule?.tenus.has(x.q.portail.id) ? { ouverture: 1, barree: false } : (etats[x.q.portail.id] ?? FERME) }));
  }
  private portails: { traces: EtatJeu['traces']; liste: { t: TracePose; q: PortailPlace }[] } | null = null;
  private portailsVus = '';

  private voletsA = 0;
  private voletsVus: { plan: PlanMaison; etats: unknown }[] = [];
  /** Sans que personne n'y touche, les volets se ferment au coucher et les portes se barrent : on regarde deux fois par seconde. */
  private heureDesVolets(etat: EtatJeu, t: number): boolean {
    if (!this.scene || t - this.voletsA < 500) return false;
    this.voletsA = t;
    const avant = this.voletsVus;
    const tous = batis(etat);
    this.voletsVus = (this.monde ? maisonsPres(tous, this.scene.zone, 2) : tous).map((plan) => ({ plan, etats: etatsOuvertures(etat, plan) }));
    const portails = this.portailsDe(etat).map(({ q, but }) => `${q.portail.id}${but.ouverture}${but.barree}`).join();
    const autres = portails !== this.portailsVus;
    this.portailsVus = portails;
    return autres || this.voletsVus.some((q) => avant.some((v) => v.plan === q.plan && v.etats !== q.etats));
  }

  /** Le temps qu'il fait, si le pays en a un : le ciel de l'heure, plus gris. */
  readonly ciel = new Ciel();
  private tombait = false;
  private voileVu = this.ciel.voile;
  private envDe(heure: number, options?: Parameters<typeof envDuJeu>[1], etage = this.etageVise): Env {
    if (etage < -1 && this.monde?.cible !== 'loin') return envDuFond(options);
    if (this.noir) return envDuNoir(this.noir, options);
    return assombrir(envDuJeu(heure, options), this.ciel.voile);
  }

  /** L'heure a-t-elle assez avancé pour qu'un œil le remarque : couleur du ciel, ou ombres déplacées d'un pixel ? */
  private heureSeVoit(heure: number, t: number): boolean {
    const d = this.envDessine;
    if (!d || !this.jeu) return true;
    if ((heure === d.heure && this.ciel.voile === this.voileVu) || this.etageVise < -1) return false;
    const e = this.envDe(heure);
    if (e.ambiance !== d.ambiance || Math.abs(e.nuit - d.nuit) > 0.004) return true;
    if (this.scene?.horloges && Math.floor(heure * CRANS_HEURE) !== Math.floor(d.heure * CRANS_HEURE)) return true;
    return !this.passe && t - this.passeA >= PASSAGE_OMBRES && retardSoleil(this.soleil, e.ombre, this.jeu.px) > RETARD_REPOS * this.ratio;
  }

  /** Suit la caméra ; vrai si la résolution des images doit changer. */
  private regler(c: Camera, t: number): boolean {
    const z = this.zone;
    this.zone = zoneVisible(c, this.largeur, this.hauteur);
    const saut = this.saut = Math.abs(z.x0 + z.x1 - 2 * c.cx) > 0.8 * (z.x1 - z.x0) || Math.abs(z.y0 + z.y1 - 2 * c.cy) > 0.8 * (z.y1 - z.y0);
    this.cam = c;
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
      // En reculant, des blocs un peu moins fins suffisent, et il y en a bien moins à peindre avant que les doigts s'arrêtent.
      // Sur la carte, le doigt arrêté, on passe tout de suite à la pleine densité.
      this.nouveauJeu(!calme && px > reelle * 1.5 && !lourd ? reelle * 0.8 : calme && this.monde ? plein : reelle);
    }
    if (this.monde && !this.ancien && this.jeu) {
      // Presque rien de ce qu'on voit n'est peint : on vient d'arriver ici.
      const cases = this.jeu.cases(this.zone, this.limite);
      const peintes = cases.filter((q) => this.jeu!.lire(q.i, q.j)?.peint).length;
      // Un saut (mini-carte, bouton maison) : la vue neuve paraît d'un coup, plutôt que des maisons coupées au bord de l'ancienne.
      if (peintes * 3 < cases.length || (saut && peintes < cases.length * 0.75)) {
        this.ancien = new Jeu(plein);
        this.jeuA = t;
        this.echangeA = null;
        this.monde.arrivee = true;
        this.monde.attenteDepuis = t;
      }
    }
    this.preparerNet(plein, t);
    // Tant que les doigts bougent, inutile de commander des images qui seront dépassées à l'arrivée.
    // Si l'écart devient trop fort en plein geste, on se contente d'un palier moyen : le fin viendra au calme.
    // Un appareil dont on ne sait pas encore s'il suit ne commande pas pour la pleine densité : ces images-là pèsent quatre fois plus.
    const vise = this.cadence.blocs >= CADENCE_AISEE ? reelle : c.echelle * Math.min(1, this.ratio);
    const paliers = this.monde ? PALIERS_CARTE : undefined;
    const palier = calme || !this.palier ? choisirPalier(this.prochain?.px ?? this.jeu!.px, this.palier, paliers) : this.palier < vise * 0.45 ? choisirPalier(vise * 0.62, 0, paliers) : this.palier;
    if (palier === this.palier) return false;
    this.palier = palier;
    return true;
  }

  /** Commence un nouveau jeu de blocs. L'ancien reste à l'écran jusqu'à ce que le nouveau le couvre. */
  private nouveauJeu(px: number): void {
    // Pas encore complet, le jeu en cours n'a jamais remplacé celui qu'on montre : c'est lui qu'on abandonne.
    if (this.monde && this.jeu && this.ancien && (this.changement || !this.complet(this.jeu, this.zone))) this.rendreJeu(this.jeu);
    else if (this.jeu) {
      this.rendreJeu(this.ancien);
      this.ancien = this.jeu;
    }
    this.jeu = new Jeu(px);
    this.jeuA = this.instant;
    this.echangeA = null;
  }

  /** Sur la carte : le nouveau jeu est complet, il se fond d'un bloc dans l'image, puis l'ancien est rendu. */
  private echanger(t: number): void {
    if (!this.ancien) return;
    if (this.echangeA === null) {
      const m = this.monde!;
      // Le contenu manque encore : inutile de montrer un sol vide si l'on a mieux derrière.
      const retenu = m.attenteDepuis !== null && t - m.attenteDepuis < PATIENCE && m.arrivee;
      const part = this.couverture(this.jeu!);
      // La carte file sans s'arrêter, ou le reste tarde : dès que le nouveau jeu en montre nettement plus, il prend la place.
      const mieux = part > 0.5 && part > this.couverture(this.ancien) + 0.15 && (t - this.activite < CALME || t - this.jeuA > 2 * PATIENCE);
      if (part >= 1 ? !retenu : mieux) {
        this.echangeA = t;
        m.arrivee = false;
      }
    } else if (t - this.echangeA >= FONDU_BLOC) {
      this.rendreJeu(this.ancien);
      this.ancien = null;
      this.echangeA = null;
    }
  }
  /** Part de l'écran que ce jeu couvre (0 à 1). */
  private couverture(j: Jeu): number {
    const cases = j.cases(this.zone, this.limite);
    return cases.length ? cases.filter((q) => {
      const b = j.lire(q.i, q.j);
      return b?.peint && !(b.sale && b.urgent);
    }).length / cases.length : 1;
  }
  /** Le jeu en cours se peint derrière l'ancien, sans qu'on voie rien. */
  private get enCoulisse(): boolean {
    return !!this.monde && !!this.ancien && this.echangeA === null;
  }
  /** La caméra vient de sauter ailleurs d'un coup. */
  private saut = false;
  private jeuA = 0;
  /** Dernière composition de l'écran, et la taille du canevas ce jour-là. */
  private composeA = -Infinity;
  private composeL = 0;
  /** Début du fondu entre l'ancien jeu de blocs et le nouveau. */
  private echangeA: number | null = null;

  /** Le geste est fini : peint la carte à pleine densité en coulisse, puis l'échange d'un coup avec l'ancienne. */
  private preparerNet(plein: number, t: number): void {
    const utile = !this.net && t - this.activite >= CALME && !this.changement;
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
    const { lot } = this;
    if (lot) {
      // Une retouche en coulisse touchait ces blocs : elle ne doit ni les relire, ni les rendre une seconde fois.
      const siens = new Set(j.blocs.values());
      lot.reste = lot.reste.filter((q) => !siens.has(q.bloc));
      lot.faits = lot.faits.filter((q) => {
        if (siens.has(q.bloc)) this.reserve.rendre(q.neuf.s);
        return !siens.has(q.bloc);
      });
    }
    for (const b of j.blocs.values()) this.reserve.rendre(b.s);
    j.blocs.clear();
  }

  // ---------------------------------------------------------------- Images et fiches

  private recevoir(t: number): boolean {
    let octets = 0;
    let n = 0;
    const debut = performance.now();
    let utile = !this.monde;
    while (octets < BUDGET_ENVOI && (!this.monde || !n || performance.now() - debut < 5)) {
      const { proches } = this.chantier;
      const l = this.chantier.prendre();
      if (!l) break;
      n++;
      utile ||= this.chantier.proches < proches;
      octets += this.ranger(l, t);
    }
    if (n) this.arriveeA = t;
    // Ce qu'on prépare d'avance ne change rien à l'écran : la scène n'est revue qu'une fois tout arrivé.
    return n > 0 && (utile || !this.chantier.enAttente);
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
      const image = this.outils.charger(i.image, i.l, i.h, i.bord, !!this.monde && i.cle.includes('@16:'));
      if (i.pleins) image.pleins = i.pleins;
      this.images.ecrire(i.cle, image, i.l * i.h * 4, this.image + 1);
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
      // Ce qui porte l'ombre peut dépasser de l'image (un carreau de champ connaît ses voisins).
      let pied: Boite | null = null;
      const v = o.maillage?.sommets ?? [];
      for (let i = 0; i < v.length; i += 3) pied = unir(pied, { x0: v[i]!, y0: v[i + 1]!, x1: v[i]!, y1: v[i + 1]! });
      return { o, hauteur, vao, vbo, vaoPochoir, vboPochoir, pied };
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
    if (!s) this.suivis.set(pose.id, (s = { voulue: '', change: -Infinity, courante: '', sansAngle: '', nue: '', angle: 0, serie: 0, brouillon: false, sujet: null, retouche: null, neuve: false, paliers: [], vu: 0, commande: -Infinity }));
    s.vu = this.image;
    let geste = t - s.change < CALME;
    const nue = pose.fixe ?? pose.nue?.cle ?? pose.cle;
    // Seul le climat a changé : ce n'est pas un geste, et l'image garde sa finesse.
    const saison = s.nue === nue && s.voulue !== pose.cle;
    const { paliers } = s;
    if (s.voulue !== pose.cle) {
      geste = !saison && !pose.suitHeure && s.voulue !== '' && (geste || s.courante !== '');
      s.voulue = pose.cle;
      s.nue = nue;
      s.change = geste ? t : -Infinity;
    }
    if (geste) this.remuant = true;
    // Le doigt s'est arrêté : le brouillon devient l'image de base, la version fine suivra.
    else if (s.courante === pose.cle) s.brouillon = false;
    const { sujet } = pose;
    if (s.courante !== pose.cle) {
      const prete = this.fiches.lire(pose.cle, this.image);
      if (prete && this.basesPretes(prete)) {
        this.adopter(s, pose.cle, pose.cleSansAngle, ++this.serie, false, sujet);
        if (saison) s.paliers = paliers;
      }
      // On ne fait que la tourner : l'image en place tourne avec elle, la vraie viendra au calme.
      else if (!(geste && s.courante && s.sansAngle === pose.cleSansAngle)) {
        if (!this.chantier.aRate(pose.cle) && (!this.monde || priorite < PRIORITE.nettete)) this.manque = true;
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
            return { type: 'fiche', rapide: !!this.monde, nue: pose.nue?.cle, cle: pose.cle, sujet, palier, variantes, deja, roles };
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

  /** Toutes les cases visibles de l'image de base sont-elles là ? (Une longue clôture en a plusieurs.) */
  private basesVues(a: Acteur): boolean {
    let vues = true;
    for (const p of a.f.fiche.parties) {
      const g = grilleDe(p.boite, p.palierBase);
      if (p.reflet) continue;
      if (g.colonnes * g.lignes === 1) {
        // On revient sur une maison ouverte dont les images ont été jetées entre-temps : ses meubles s'attendent, comme à l'ouverture.
        const v = this.variantes[0]!;
        if (this.logis.has(a.pose.id) && !p.avecToit && !this.images.a(cleImage(p, 'jour', 0, p.palierBase, 0, 0)) && !this.images.a(cleImage(p, 'nuit', 0, p.palierBase, 0, 0)) && !this.chantier.aRate(`${a.f.cle}§${cleImage(p, v, 0, p.palierBase, 0, 0)}`)) {
          this.lireImage(p, v, 0, p.palierBase, 0, 0, a.pose, a.f.cle, PRIORITE.visible);
          vues = false;
        }
        continue;
      }
      const z = this.versImage(a, this.zone);
      const borne = (v: number, max: number): number => Math.max(0, Math.min(max, Math.floor((v * p.palierBase) / TUILE)));
      for (let l = borne(z.y0 - p.boite.y0, g.lignes - 1); l <= borne(z.y1 - p.boite.y0, g.lignes - 1); l++) {
        for (let c = borne(z.x0 - p.boite.x0, g.colonnes - 1); c <= borne(z.x1 - p.boite.x0, g.colonnes - 1); c++) {
          if (!this.lireImage(p, 'jour', 0, p.palierBase, c, l, a.pose, a.f.cle, PRIORITE.visible)) vues = false;
        }
      }
    }
    return vues;
  }

  /**
   * Tout ce que cette chose montrera toit ouvert est-il là, image par image ? Sa fiche ne suffit pas : quand la mémoire déborde, les images peintes d'avance
   * sous un toit fermé, que rien ne montre, sont les premières jetées, et la fiche reste. Les lire ici les garde jusqu'à l'ouverture ; ce qui manque est
   * redemandé. Un dessin raté ne retient rien : il ne viendra jamais.
   */
  private interieurPeint(pose: Pose, s: Suivi, f: FicheGl | undefined, priorite: number): boolean {
    if (this.chantier.aRate(pose.cle)) return true;
    if (!f || f.cle !== pose.cle) return false;
    // La silhouette d'un feuillage (son ombre) ne se redemande pas seule : `composer` jetterait la fiche, et la plante avec, toit déjà effacé.
    if (f.ombres.some((g) => g.o.tampons.filter((q) => !this.images.lire(q.cle, this.image)).length)) {
      this.fiches.oublier(f.cle);
      s.courante = '';
      this.manque = true;
      return false;
    }
    let pret = true;
    for (const p of f.fiche.parties) {
      if (p.avecToit || p.couche === 'toit' || (p.reflet && this.nuit <= 0)) continue;
      const g = grilleDe(p.boite, p.palierBase);
      for (const v of p.nuit ? this.variantes : (['jour'] as const)) for (let l = 0; l < g.lignes; l++) for (let c = 0; c < g.colonnes; c++) {
        if (!this.lireImage(p, v, 0, p.palierBase, c, l, pose, f.cle, priorite) && !this.chantier.aRate(`${f.cle}§${cleImage(p, v, 0, p.palierBase, c, l)}`)) pret = false;
      }
    }
    return pret;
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

  private lireImage(p: Partie, v: Variante, phase: number, palier: number, c: number, l: number, pose: Pose, cleSujet: string, priorite: number, compte = true): Image | undefined {
    const cle = cleImage(p, v, phase, palier, c, l);
    const i = this.images.lire(cle, this.image);
    if (i) return i;
    if (compte && priorite < (this.monde ? PRIORITE.nettete + 0.3 : PRIORITE.dessous) && !this.chantier.aRate(`${cleSujet}§${cle}`)) this.manque = true;
    // L'image demandée est celle de la fiche AFFICHÉE ; si l'état a changé entre-temps, la nouvelle fiche arrive déjà.
    if (cleSujet !== pose.cle) return undefined;
    // Un long tracé se peint par carrés de cases : le dessiner en entier pour chacune coûterait trop cher.
    const lot = this.monde && pose.sujet.genre === 'trace' ? 3 : 1;
    const demande = lot > 1 ? `${cleSujet}§${cleImage(p, v, phase, palier, Math.floor(c / lot) * lot, Math.floor(l / lot) * lot)}` : `${cleSujet}§${cle}`;
    this.chantier.vouloir(demande, priorite, () => ({ type: 'image', cle: demande, sujet: pose.sujet, partie: p, variante: v, phase, palier, colonne: c, ligne: l, lot }));
    return undefined;
  }

  // ---------------------------------------------------------------- Mise en scène

  private repartirMeubles(etat: EtatJeu): Repartition {
    if (this.repartition?.eteints !== this.vie.cleEteints || this.repartition.maisons !== etat.maisons || this.repartition.enceintes !== etat.enceintes || this.repartition.meubles !== etat.meubles) this.repartition = { eteints: this.vie.cleEteints, maisons: etat.maisons, enceintes: etat.enceintes, meubles: etat.meubles, r: repartir(etat, objetsDecroches(etat), new Set(this.vie.eteints.keys())) };
    return this.repartition.r;
  }

  /** Pièces d'une maison, dans le monde. */
  private piecesMonde(plan: PlanMaison): Vec[][] {
    let p = this.pieces.get(plan);
    if (!p) this.pieces.set(plan, (p = plan.pieces.map((q) => q.contour.map((v) => versMonde(plan, v)))));
    return p;
  }

  /** Contours, dans le monde, de la salle d'une pièce et de celles dont seuls des poteaux la séparent. */
  private sallesMonde(plan: PlanMaison, pieceId: string): readonly Vec[][] {
    let par = this.salles.get(plan);
    if (!par) this.salles.set(plan, (par = new Map()));
    let r = par.get(pieceId);
    if (!r) {
      const i = plan.pieces.findIndex((q) => q.id === pieceId);
      const salleId = plan.pieces[i]!.salle ?? pieceId;
      const espace = estEnMurs(plan) ? espaceDe(plan, salleId) : null;
      const salles = espace && estEnMurs(plan) ? plan.salles.filter((s) => !s.cour && espace.has(s.id)) : [];
      r = salles.length && estEnMurs(plan) ? salles.map((s) => contourSalle(plan, s).map((q) => versMonde(plan, q))) : [this.piecesMonde(plan)[i]!];
      par.set(pieceId, r);
    }
    return r;
  }
  private readonly salles = new WeakMap<PlanMaison, Map<string, readonly Vec[][]>>();

  /** Ce que couvre le toit d'une maison, dans le monde. */
  private toitMonde(plan: PlanMaison): readonly Vec[][] {
    let r = this.toitures.get(plan);
    if (!r) {
      this.toitures.set(plan, (r = toitDe(plan)));
    }
    return r;
  }
  private readonly toitures = new WeakMap<PlanMaison, readonly Vec[][]>();

  private acteur(pose: Pose, s: Suivi, f: FicheGl, toit = 1, interieur = true, voile = 1): Acteur {
    let d = pose.angle - f.angle;
    d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    const tourne = Math.abs(d) > 0.0045;
    // Un arbre sauvage agrandit une image partagée : la taille se glisse dans la rotation.
    const k = pose.taille ?? 1;
    const c = (tourne ? Math.cos(d) : 1) * k;
    const sn = (tourne ? Math.sin(d) : 0) * k;
    const b = f.boite;
    let emprise = { x0: b.x0 + pose.x, y0: b.y0 + pose.y, x1: b.x1 + pose.x, y1: b.y1 + pose.y };
    if (tourne || k !== 1) {
      const r = k * Math.max(Math.hypot(b.x0, b.y0), Math.hypot(b.x1, b.y0), Math.hypot(b.x0, b.y1), Math.hypot(b.x1, b.y1));
      emprise = { x0: pose.x - r, y0: pose.y - r, x1: pose.x + r, y1: pose.y + r };
    }
    return { pose, s, f, c, sn, tourne: tourne || k !== 1, taille: k, f2: null, toit, voile, interieur, emprise };
  }

  /** Fait avancer le fondu d'un toit ; renvoie son opacité. L'ouverture attend que l'intérieur soit prêt à montrer. */
  private fondre(id: string, ouvert: boolean, murs: boolean, manquent: number, dt: number, t: number): number {
    let o = this.toits.get(id);
    if (!o) this.toits.set(id, (o = { t: ouvert ? 0 : 1, attente: 0, attend: false, demande: 0, manquent: 0 }));
    const but = ouvert ? 0 : 1;
    o.attend = false;
    // Refermé avant de s'être ouvert : la prochaine attente repart de zéro.
    if (!ouvert) o.attente = o.demande = 0;
    if (o.t !== but) {
      if (ouvert && o.t === 1 && manquent) {
        o.demande ||= t;
        if (!this.solTroue) o.attente ||= t;
        // Un appareil chargé peint lentement, mais il avance : tant qu'il arrive quelque chose, on lui laisse le temps de finir.
        if (o.attente && manquent < o.manquent) o.attente = t;
        o.manquent = manquent;
        // Des meubles peuvent arriver en retard ; des murs, non.
        const patience = ATTENTE_TOIT * (murs ? 1 : 4) * (this.monde ? 2 : 1);
        if ((this.solTroue || t - o.attente < patience) && (!murs || t - o.demande < ATTENTE_TOIT_MAX)) {
          this.toitAttend = o.attend = true;
          return 1;
        }
        // Assez attendu : le toit s'ouvre sur ce qui est là ; ce qui manque viendra ensuite d'un seul coup.
        this.forcees.add(id);
      }
      this.remuant = this.fondu = true;
      o.attente = o.demande = 0;
      o.t = ouvert ? Math.max(0, o.t - dt / FONDU_TOIT) : Math.min(1, o.t + dt / FONDU_TOIT);
    }
    return adoucir(o.t);
  }

  /** Position de chaque battant (0 fermé, 1 ouvert) pendant qu'il bouge. */
  private readonly battants = new Map<string, { v: number; vu: boolean }>();
  /** Fait avancer un battant vers sa place ; rend le cran à montrer. Un battant qu'on découvre y est déjà. */
  private pousser(id: string, but: number, dt: number): number {
    let b = this.battants.get(id);
    if (!b) this.battants.set(id, (b = { v: but, vu: true }));
    b.vu = true;
    if (dt === Infinity) b.v = but;
    if (b.v !== but) {
      b.v = but > b.v ? Math.min(but, b.v + dt / DUREE_BATTANT) : Math.max(but, b.v - dt / DUREE_BATTANT);
      this.remuant = this.fondu = true;
    }
    return b.v === but ? but : Math.round(adoucir(b.v) * CRANS_BATTANT) / CRANS_BATTANT;
  }

  /**
   * Mémoire à l'étroit. De près sur un écran dense, l'écran, ses environs et l'anneau préparé autour ne tiennent pas ensemble sous le
   * plafond : chaque tuile qui arrivait en chassait une autre, aussitôt redemandée, sans fin. 1 : on renonce au sol fin de l'anneau ;
   * 2 : à tout ce qui se prépare hors de l'écran. L'écran et les blocs de son bord, eux, sont toujours demandés. On réessaie au zoom suivant, ou un écran plus loin.
   */
  private etroit: { cran: 0 | 1 | 2; px: number; x: number; y: number } = { cran: 0, px: 0, x: 0, y: 0 };
  private jaugerMemoire(): void {
    const e = this.etroit;
    const { px } = this.jeu!;
    const { cx, cy } = this.cam;
    const ailleurs = Math.abs(cx - e.x) > this.zone.x1 - this.zone.x0 || Math.abs(cy - e.y) > this.zone.y1 - this.zone.y0;
    if (e.px !== px || (e.cran && ailleurs)) Object.assign(e, { cran: 0, px, x: cx, y: cy });
    if (e.cran === 2 || !this.memoirePleine) return;
    const part = this.images.poidsServi(this.image) / this.images.plafond;
    if (part > (e.cran ? 0.98 : 0.9)) Object.assign(e, { cran: e.cran + 1, x: cx, y: cy });
  }

  /** Refait la scène, puis salit les blocs aux seuls endroits où quelque chose a changé. */
  /**
   * Dernière image composée. La brume et la carte ancienne ne sont relues qu'en composant l'écran, après la scène : sans cela, la mémoire trop pleine jetait
   * leurs tuiles encore à l'écran, les redemandait aussitôt, et chaque retour faisait tout redessiner.
   */
  private affichee = 0;
  private monter(etat: EtatJeu, affichage: Affichage, env: Env, dt: number, t: number): void {
    this.chantier.nouvelleListe();
    this.manque = this.remuant = this.fondu = this.toitAttend = false;
    const { monde } = this;
    // Changement de saison en attente et mémoire pleine : les préparatifs lointains chasseraient sans fin ce qu'il faut pour passer.
    this.chantier.seuil = (monde?.saisons.presse || monde?.saisons.bascule) && this.memoirePleine ? PRIORITE.nettete + 0.6 : HORS_LISTE - 1;
    const m = monde ? this.jeu!.cote * 1.75 : 1 + 0.25 * (this.zone.x1 - this.zone.x0);
    const z = this.zone;
    const { largeur, hauteur } = etat.terrain;
    this.limite = { x0: -DEBORD, y0: -DEBORD, x1: largeur + DEBORD, y1: hauteur + DEBORD };
    const neuf = !!this.changement && !this.changement.scene;
    if (neuf) this.changement!.scene = true;
    const avant = neuf ? null : this.scene;
    const s: Scene = { collages: [], ombres: [], lumieres: [], portees: [], flammes: [], cleLumieres: '', nbActeurs: 0, zone: { x0: z.x0 - m, y0: z.y0 - m, x1: z.x1 + m, y1: z.y1 + m }, palier: this.palier, nuit: this.nuit, soleil: env.ombre, solPret: false, heure: env.heure, horloges: false, cheminees: false, gain: 1, saison: monde?.cleSaison ?? '', part: monde?.saisons.part ?? 0, acteurs: [], forets: [], animaux: [], sol: [], trous: [], rangs: { sol: 0, meubles: 0, murs: 0, bas: 0, gens: 0, haut: 0 } };
    this.scene = s;
    if (monde) this.suivreChangements(monde, etat, affichage, t);
    let acteurs = this.rassembler(etat, affichage, s, dt, t);
    if (monde) acteurs = this.accueillir(monde, acteurs, t);
    s.nbActeurs = acteurs.length;
    s.solPret = !!monde || acteurs.some((a) => a.pose.id === 'sol');
    s.acteurs = acteurs;
    if (monde) this.poserSol(monde, etat, s);
    this.trouSol = false;
    if (monde) monde.retards = 0;
    this.composer(acteurs, env, s);
    if (monde && monde.palierMontre !== this.palier && !monde.retards) {
      const avant = monde.palierMontre;
      monde.palierMontre = this.palier;
      this.aRefaire = true;
      if (avant && avant < this.palier) this.affiner();
    }
    this.solTroue = this.trouSol || !s.solPret || s.trous.some((q) => seTouchent(q, this.zone));
    this.releverEtiquettes(etat, affichage);
    this.arreterAuxMurs(s, etat);
    for (const q of s.lumieres) {
      if (q.l.scintille) s.flammes.push(q.l);
      s.portees.push(porteeDe(q.l));
    }
    if (!avant && !neuf) this.poserLumieres(s);
    this.comparer(avant, s, etat);
    // Des images lointaines sont parties : la scène suivante se rabattra sur leur image de base.
    // Le temps de passer à une autre saison, il faut les images des deux : on dépasse un peu, sinon les unes chassent les autres sans fin.
    if ((!(monde?.saisons.presse || monde?.saisons.bascule) || this.images.poids > this.images.plafond * 1.35) && this.images.evincer(Math.min(this.image, this.affichee)) && s.collages.some((c) => c.a.morte || c.b.morte)) this.aRefaire = true;
    this.fiches.evincer(this.image);
    this.fichesJetees.vider(new Set(s.ombres.flatMap((o) => (o.a.f2 ? [o.a.f, o.a.f2] : [o.a.f]))));
    const montrees = new Set<Image>();
    for (const c of s.collages) {
      montrees.add(c.a).add(c.b);
      for (const i of c.film?.images ?? []) montrees.add(i);
    }
    for (const o of s.ombres) for (const q of o.g.o.tampons) if (o.silhouettes.get(q.cle)) montrees.add(o.silhouettes.get(q.cle)!);
    for (const q of s.sol) montrees.add(q.image).add(q.seconde);
    this.imagesJetees.vider(montrees);
    this.preparerBattants();
    if (monde) {
      // L'étape voisine, pour toute la durée du passage : la caméra bouge, de nouvelles choses entrent en scène.
      monde.voisinePrete = this.preparerVoisine(monde, etat, s);
      this.prevoir(monde, etat, s, t);
      this.jaugerMemoire();
    }
  }

  /** Battants montrés par la scène, et leur dessin à une position donnée. */
  private mobiles: { place: Boite; a: (etat: { ouverture: number; barree: boolean }) => Pose }[] = [];
  /**
   * Toutes les positions des battants qu'on voit, peintes d'avance : sous le doigt, le mouvement part alors tout de suite.
   * Sinon chaque position attendrait un ouvrier, un à trois dixièmes de seconde. Du centre vers les bords, et pas de trop haut.
   */
  private preparerBattants(): void {
    if (this.manque || this.remuant || this.memoirePleine || this.palier < 32) return;
    const loin = (b: Boite): number => Math.hypot((b.x0 + b.x1) / 2 - this.cam.cx, (b.y0 + b.y1) / 2 - this.cam.cy);
    const vus = this.mobiles.filter((m) => seTouchent(m.place, this.zone)).sort((a, b) => loin(a.place) - loin(b.place)).slice(0, BATTANTS_PRETS);
    const { palier, variantes } = this;
    for (const m of vus) for (let k = 0; k <= CRANS_BATTANT; k++) {
      const pose = m.a({ ouverture: k / CRANS_BATTANT, barree: false });
      if (this.fiches.lire(pose.cle, this.image)) continue;
      this.chantier.vouloir(pose.cle, PRIORITE.phases + 0.1, () => ({ type: 'fiche', rapide: !!this.monde, nue: pose.nue?.cle, cle: pose.cle, sujet: pose.sujet, palier, variantes, deja: [] }));
    }
  }

  /** Le joueur vient de poser ou de changer quelque chose : cela se montre tout de suite. */
  private suivreChangements(m: Monde, etat: EtatJeu, affichage: Affichage, t: number): void {
    if (this.etatCompare && !memeEtat(this.etatCompare, etat)) this.changeA = t;
    if (affichage.apercu) this.changeA = t;
    this.absents.clear();
    this.pontsAbsents = false;
    this.logis.clear();
    // Vitesse du glissement, lissée : elle dit de quel côté préparer.
    const e = m.elan;
    const dt = Math.max(1, t - e.a);
    if (dt < 1000) {
      const k = Math.min(1, dt / 200);
      e.x += (((this.cam.cx - e.cx) * 1000) / dt - e.x) * k;
      e.y += (((this.cam.cy - e.cy) * 1000) / dt - e.y) * k;
    } else e.x = e.y = 0;
    Object.assign(e, { cx: this.cam.cx, cy: this.cam.cy, a: t });
  }
  private changeA = -Infinity;
  /** Familles de choses à l'écran dont un morceau n'est pas encore peint. */
  private readonly absents = new Set<string>();
  private pontsAbsents = false;
  /** Maison de chaque meuble visible (par identifiant de pose) : l'intérieur paraît d'un bloc. */
  private readonly logis = new Map<string, string>();
  /** Toits ouverts avant que l'intérieur soit complet. */
  private readonly forcees = new Set<string>();

  private familleDe(id: string): string {
    const logis = this.logis.get(id);
    return logis ? `h:${logis}/meubles` : familleDe(id);
  }

  /** Presque plus de place : un préparatif lointain chasserait ce qu'on vient de voir, et il faudrait tout repeindre en revenant. */
  private get memoirePleine(): boolean {
    return this.images.poids > this.images.plafond * 0.8;
  }

  /**
   * Faut-il montrer ce qui est prêt sans attendre le reste ? Oui après un geste du joueur, ou si l'attente s'éternise. Oui aussi
   * pendant que la carte glisse : chaque chose entre alors par le bord, entière, dès qu'elle est prête.
   */
  private presse(m: Monde): boolean {
    const t = this.instant;
    return t - this.changeA < 1500 || (!m.arrivee && t - this.activite < CALME) || (m.attenteDepuis !== null && t - m.attenteDepuis > PATIENCE_VUE);
  }

  /**
   * Retient les nouvelles venues jusqu'à ce que toute la vue soit prête, puis les montre d'un seul coup. Les ponts, eux,
   * viennent avec le sol, chemins compris : ils sont demandés en premier.
   */
  private accueillir(m: Monde, acteurs: Acteur[], t: number): Acteur[] {
    // De près, un arbre prend la place de son image d'atlas, déjà à l'écran : le retenir le ferait disparaître.
    // Un arbre abattu tient de même la place de l'arbre debout.
    for (const a of acteurs) if (a.pose.sujet.genre === 'sauvage' || a.pose.sujet.genre === 'recolte' || !seTouchent(a.emprise, this.zone)) m.montrees.add(a.pose.id);
    if (m.montrees.size > 6000) m.montrees.clear();
    const neuves = acteurs.filter((a) => a.pose.sujet.genre !== 'sauvage' && a.pose.sujet.genre !== 'recolte' && !m.montrees.has(a.pose.id) && seTouchent(a.emprise, this.zone));
    const attend = this.manque || this.absents.size > 0;
    if (!attend) m.attenteDepuis = null;
    else m.attenteDepuis ??= t;
    if (!neuves.length) return acteurs;
    const presse = !attend || this.presse(m);
    const pontsPrets = !this.pontsAbsents;
    // Une chose en plusieurs morceaux (clôture et battants) paraît entière ou pas du tout.
    let montre = false;
    for (const a of neuves) {
      const logis = this.logis.get(a.pose.id);
      if (logis) {
        // Un meuble n'attend que les autres meubles de sa maison, jamais le reste de la vue.
        if (this.absents.has(`h:${logis}/meubles`) && !this.forcees.has(logis) && t - this.changeA > 1500) continue;
        m.montrees.add(a.pose.id);
        continue;
      }
      if (this.absents.has(this.familleDe(a.pose.id)) || !(presse || (pontsPrets && avecLeSol(a.pose.sujet)))) continue;
      m.montrees.add(a.pose.id);
      montre ||= !avecLeSol(a.pose.sujet);
    }
    this.forcees.clear();
    if (attend && montre) m.attenteDepuis = t;
    return acteurs.filter((a) => m.montrees.has(a.pose.id));
  }

  /** Au repos : les tuiles du zoom voisin, dans les deux sens, pour que le prochain pincement soit net tout de suite. */
  private prevoir(m: Monde, etat: EtatJeu, s: Scene, t: number): void {
    if (this.manque || t - this.activite < REPOS_APRES / 2 || this.etroit.cran === 2) return;
    const { decouvert } = etat.carte!;
    const cacher = (r: Boite): boolean => m.pavage.cachee(decouvert, r);
    const { zone } = this;
    const [l, h] = [(zone.x1 - zone.x0) / 4, (zone.y1 - zone.y0) / 4];
    const n = this.niveauSol();
    if (n < 256 && !this.memoirePleine) m.pavage.couvrir('sol', { x0: zone.x0 + l, y0: zone.y0 + h, x1: zone.x1 - l, y1: zone.y1 - h }, n * 2, m.etape, PRIORITE.avance + 0.5, cacher);
    const anneaux = !this.etroit.cran;
    if (n > 2 && anneaux) m.pavage.couvrir('sol', s.zone, n / 2, m.etape, PRIORITE.avance + 0.4, cacher);
    // Un écran de plus de chaque côté : le sol à demi-finesse, et les objets du joueur.
    const anneau = { x0: zone.x0 - 4 * l, y0: zone.y0 - 4 * h, x1: zone.x1 + 4 * l, y1: zone.y1 + 4 * h };
    // D'abord un sol grossier, qui coûte seize fois moins et évite tout trou ; puis les arbres, et le sol à demi-finesse.
    // L'étage du dessus et celui d'en dessous, prêts à paraître au toucher : avant l'anneau. Ils prennent la place de ce qu'on ne voit plus,
    // jamais celle de l'écran : s'il occupe déjà plus de la moitié de la mémoire, on s'en passe. (Compté avant de les demander : ils n'y sont pas.)
    const voisines = this.fouille.voisines();
    if (voisines.length && this.images.poidsServi(this.image) < this.images.plafond * PART_ECRAN) for (const f of voisines) m.pavage.avec(f, () => void m.pavage.couvrir('sol', this.zone, n, m.etape, PRIORITE.dessous - 0.27, cacher));
    if (n > 4) m.pavage.couvrir('sol', anneau, n / 4, m.etape, PRIORITE.dessous - 0.25, cacher);
    if (n > 2 && anneaux) m.pavage.couvrir('sol', anneau, n / 2, m.etape, PRIORITE.dessous - 0.1, cacher);
    if (this.etageVise < -1) return;
    this.preparerObjets(m, etat, anneau, PRIORITE.dessous - 0.2);
    const refaire = this.aRefaire;
    if (this.palier === PALIER_FORET) this.preparerForet(m, etat, anneau, PALIER_FORET, PRIORITE.dessous - 0.15);
    // Ce qui n'a pas pu être semé à temps attendra le prochain passage.
    this.aRefaire = refaire;
    this.manque = false;
    if (this.memoirePleine) return;
    // De quoi reculer jusqu'à la carte ancienne sans jamais montrer de trou.
    const { pres } = seuilsVueLointaine(this.largeur, this.hauteur);
    const [dx, dy] = [(0.6 * this.largeur) / pres, (0.6 * this.hauteur) / pres];
    m.pavage.couvrir('sol', { x0: this.cam.cx - dx, y0: this.cam.cy - dy, x1: this.cam.cx + dx, y1: this.cam.cy + dy }, 4, m.etape, PRIORITE.avance + 0.45, cacher);
    // Arbres et toits qu'on découvrira en reculant.
    const large = { x0: this.cam.cx - dx, y0: this.cam.cy - dy, x1: this.cam.cx + dx, y1: this.cam.cy + dy };
    this.preparerForet(m, etat, large, PALIERS_CARTE[0], PRIORITE.avance);
    this.aRefaire = refaire;
    this.manque = false;
    const { puissances } = this.repartirMeubles(etat);
    for (const plan of maisonsPres(etat.maisons, large, 0)) {
      if (this.vie.maisons.has(plan.id)) continue;
      const pose = saisonner(poseMaison(plan, puissances.get(plan.id) ?? [], etatsOuvertures(etat, plan), this.vie.toits.get(plan.id)), m.etape);
      if (this.fiches.voir(pose.cle)) continue;
      const { variantes } = this;
      this.chantier.vouloir(pose.cle, PRIORITE.avance, () => ({ type: 'fiche', rapide: !!this.monde, nue: pose.nue?.cle, cle: pose.cle, sujet: pose.sujet, palier: 32, variantes, deja: [], roles: ['plancher', 'toit'] }));
    }
  }

  /** Demande d'avance les essences qui poussent dans une zone : une forêt neuve paraît alors tout de suite. */
  private preparerForet(m: Monde, etat: EtatJeu, zone: Boite, palier: number, priorite: number): void {
    const vus = new Set<string>();
    for (const b of this.blocsConnus(m, etat, zone, 2)) {
      for (const q of b.sauvages) {
        const { cle } = poseSauvage(q);
        if (vus.has(cle) || !estDecouvert(etat, q.x, q.y)) continue;
        vus.add(cle);
        this.lireSauvage(q, palier, m.etape, false, priorite);
      }
    }
  }

  /** Demande d'avance les objets du joueur (tracés, plantes, maisons fermées) d'une zone où l'on ira peut-être. */
  private preparerObjets(m: Monde, etat: EtatJeu, zone: Boite, priorite: number): void {
    if (this.cam.echelle <= 5 || this.etageVise < -1) return;
    const { variantes, palier } = this;
    const preparer = (nue: Pose, roles?: Couche[]): void => {
      const pose = saisonner(nue, m.etape);
      if (!this.fiches.lire(pose.cle, this.image)) this.chantier.vouloir(pose.cle, priorite, () => ({ type: 'fiche', rapide: !!this.monde, nue: pose.nue?.cle, cle: pose.cle, sujet: pose.sujet, palier, variantes, deja: [], roles }));
    };
    const { puissances } = this.repartirMeubles(etat);
    for (const plan of maisonsPres(etat.maisons, zone, 0)) if (!this.vie.maisons.has(plan.id)) preparer(poseMaison(plan, puissances.get(plan.id) ?? [], etatsOuvertures(etat, plan), this.vie.toits.get(plan.id)), ['plancher', 'toit']);
    for (const plan of maisonsPres(etat.enceintes ?? [], zone, 0)) preparer(poseMurs(plan, etatsOuvertures(etat, plan)));
    for (const p of etat.ponts ?? []) {
      const { pose, place } = posePont(p, etat.dallages);
      if (seTouchent(place, zone)) preparer(pose);
    }
    for (const { pose, place } of posesTraces(etat.traces, this.vie.clotures)) if (seTouchent(place, zone)) preparer(pose);
    const decroches = objetsDecroches(etat);
    for (const l of lieuxDecouverts(etat)) if (seTouchent({ x0: l.x - l.rayon, y0: l.y - l.rayon, x1: l.x + l.rayon, y1: l.y + l.rayon }, zone)) preparer(poseLieu(l));
    for (const e of etat.exterieurs) if (e.x > zone.x0 && e.x < zone.x1 && e.y > zone.y0 && e.y < zone.y1) preparer(poseExterieur(e, undefined, decroches.has(e.id), this.recolte.pleins.get(e.id), this.vie.feuilles.get(e.id), this.vie.couches.has(e.id), this.vie.ouvrages.get(e.id), this.stockVu(etat, e), jeuneDe(etat, e)));
  }

  /** Tuiles du sol autour de la vue, de la plus fine qu'on ait à la plus grossière ; rien sous le brouillard. */
  private poserSol(m: Monde, etat: EtatJeu, s: Scene): void {
    const { decouvert } = etat.carte!;
    const niveau = this.niveauSol();
    const cacher = (r: Boite): boolean => m.pavage.cachee(decouvert, r);
    const voisine = s.part ? m.voisine : null;
    // Ce qui se voit passe avant les environs.
    const vues = m.pavage.couvrir('sol', this.zone, niveau, m.etape, PRIORITE.visible + 0.2, cacher);
    // Les blocs du bord dépassent de l'écran : leur sol passe avant tout préparatif.
    if (this.jeu) m.pavage.couvrir('sol', autourDesBlocs(this.zone, this.jeu.cote), niveau, m.etape, PRIORITE.nettete + 0.31, cacher);
    if (vues.inexactes) this.manque = true;
    // Jamais de damier : tout l'écran garde la même finesse, et change de finesse d'un seul geste.
    const deja = m.sol.voulu === niveau ? m.sol.montre : 0;
    const montre = Math.max(m.pavage.niveauUni('sol', this.zone, niveau, deja, m.etape, cacher), Math.min(deja, niveau));
    if (montre > m.sol.montre && m.sol.montre && m.sol.voulu === niveau) this.affiner();
    Object.assign(m.sol, { voulu: niveau, montre });
    // À l'étroit, on garde au moins de quoi ne jamais découvrir un trou en glissant : un sol très grossier, qui ne pèse presque rien.
    // Lu ici, avant qu'on fasse de la place : lu après, il serait chassé à chaque scène, puis redemandé.
    if (this.etroit.cran === 2 && niveau > 8) {
      const [l, h] = [this.zone.x1 - this.zone.x0, this.zone.y1 - this.zone.y0];
      m.pavage.couvrir('sol', { x0: this.zone.x0 - l, y0: this.zone.y0 - h, x1: this.zone.x1 + l, y1: this.zone.y1 + h }, niveau / 8, m.etape, PRIORITE.nettete + 0.5, cacher);
    }
    const environs = m.pavage.couvrir('sol', s.zone, niveau, m.etape, this.etroit.cran === 2 ? HORS_LISTE : PRIORITE.dessous, cacher, montre === niveau ? voisine : null);
    // La carte glisse : le sol des deux prochaines secondes, de ce côté-là.
    const { x: vx, y: vy } = m.elan;
    if (Math.hypot(vx, vy) * this.cam.echelle > 30) {
      const { zone } = this;
      const [dx, dy] = [Math.sign(vx) * Math.min(Math.abs(vx) * 2, zone.x1 - zone.x0), Math.sign(vy) * Math.min(Math.abs(vy) * 2, zone.y1 - zone.y0)];
      m.pavage.couvrir('sol', { x0: zone.x0 + dx, y0: zone.y0 + dy, x1: zone.x1 + dx, y1: zone.y1 + dy }, Math.max(2, niveau / 2), m.etape, PRIORITE.nettete + 0.32, cacher);
      this.preparerObjets(m, etat, { x0: zone.x0 + dx, y0: zone.y0 + dy, x1: zone.x1 + dx, y1: zone.y1 + dy }, PRIORITE.nettete + 0.5);
    }
    const { poses, manquent } = montre === niveau ? environs : m.pavage.couvrir('sol', s.zone, montre, m.etape, PRIORITE.dessous, cacher, voisine);
    s.sol = poses;
    s.trous = manquent;
  }

  /** Une finesse de plus pour tout l'écran : il se peint derrière l'ancien, puis le remplace d'un seul fondu. */
  private affiner(): void {
    // Rien de complet à l'écran (on arrive) : on continue avec ce qui vient.
    if (!this.jeu || this.lot || this.changement || (!this.ancien && !this.complet(this.jeu, this.zone))) return;
    this.nouveauJeu(this.jeu.px);
    this.rendreJeu(this.prochain);
    this.prochain = null;
  }

  /** Les murs debout, et leurs portes comme on les voit : voir `murs-lumiere.ts`. Refaits avec la scène. */
  private murs: Murs = { plans: [], ouverte: () => 0, toit: () => 1 };
  /** Ce qui brûle danse ; une belle lanterne éclaire plus loin. */
  private attiser(s: Scene, de: number, a: Acteur): void {
    const { sujet, id } = a.pose;
    const type = sujet.genre === 'meuble' || sujet.genre === 'exterieur' ? sujet.type : undefined;
    const k = type === 'lanterne' ? grandeurDe(this.etatVu?.meubles.find((m) => `m:${m.id}` === id)) : 1;
    if (k !== 1) s.cleLumieres += `x${k}`;
    for (let i = de; i < s.lumieres.length; i++) {
      const q = s.lumieres[i]!;
      s.lumieres[i] = { ...q, vif: vifDe(type, q.l), ...(k !== 1 && { l: { ...q.l, rayon: q.l.rayon * k } }) };
    }
  }
  /** Aucune lumière ne traverse un mur. Celles d'une pièce en ont déjà le contour. */
  /** La mise à jour des maisons est là : les flammes dansent, passent par les portes du dedans, et les sous-sols sont noirs. */
  private braises = false;
  private noir: Noir = 0;
  private etatVu: EtatJeu | null = null;
  private arreterAuxMurs(s: Scene, etat: EtatJeu): void {
    // Sans la mise à jour des maisons, les lumières du dehors restent comme avant.
    if (!this.braises) { this.murs = { plans: [], ouverte: () => 0, toit: () => 1 }; if (this.foule) this.foule.murer = () => null; return; }
    const plans = this.etageVise < -1 ? [] : maisonsPres(batis(etat), s.zone, 9).filter((m) => (this.vie.maisons.get(m.id)?.dessin.murs ?? 1) >= 1);
    const etats = new Map<string, ReturnType<typeof etatsOuvertures>>();
    const lire = (m: string): ReturnType<typeof etatsOuvertures> => { let e = etats.get(m); if (!e) etats.set(m, (e = etatsOuvertures(etat, plans.find((p) => p.id === m)!))); return e; };
    const ouverte = (m: string, porte: string): number => { const v = this.battants.get(`${m}/${porte}`)?.v ?? lire(m)[porte]?.ouverture ?? 0; return Math.round(v * CRANS_BATTANT) / CRANS_BATTANT; };
    if (this.noir) s.lumieres = dansLeNoir(s.lumieres);
    if (this.braises) s.cleLumieres += `N${this.noir}`;
    this.murs = { plans, ouverte, toit: (m) => this.toits.get(m)?.t ?? 0, egouts: (m) => (this.toits.has(m.id) ? this.toitMonde(m) : []), ecrans: ecransDesMeubles(etat, s.zone) };
    if (this.foule) this.foule.murer = (p, r) => voir(p, r, this.murs);
    if (!s.lumieres.length) return;
    s.lumieres = s.lumieres.flatMap((q) => {
      if ((estDedans(q.l) && !q.piece) || this.lueurs.liste.includes(q.l)) return [q];
      const r = couper(q, this.murs);
      if (r[0] !== q) s.cleLumieres += `M${r.map((x) => `${x.part.toFixed(2)}${[...x.l.decoupe!, ...(x.trous?.[0] ?? [])].map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join()}`).join('/')};`;
      return r;
    });
  }
  /** La lueur de son personnage, arrêtée par les murs elle aussi. */
  private lueursDesGens(): LumierePosee[] {
    const vus = this.foule?.vus ?? [];
    const { portees: c } = this;
    if (c && c.vus === vus && c.murs === this.murs && c.etat === this.etatVu) return c.l;
    const l = vus.flatMap((v) => {
      const ou = v.aura ? { id: v.id, x: v.aura.x, y: v.aura.y } : v;
      const aura: LumierePosee | null = v.aura && { l: lueurAura(v.aura), part: 1 };
      const q = this.noir ? lueurSousTerre(this.etatVu!, ou, !!v.aura) : (this.braises && !v.figure && lueurDehors(this.etatVu!, ou)) || aura;
      return q ? couper(q, this.murs) : [];
    });
    this.portees = { vus, murs: this.murs, etat: this.etatVu, l };
    return l;
  }
  private portees: { vus: unknown; murs: Murs; etat: unknown; l: LumierePosee[] } | null = null;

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
    if (!a || !memesBattants(a, vu) || a.enceintes !== vu.enceintes || a.meubles !== vu.meubles || a.exterieurs !== vu.exterieurs || a.traces !== vu.traces || a.dallages !== vu.dallages || a.ponts !== vu.ponts || a.terrain !== vu.terrain || a.carte !== vu.carte || a.maisons.length !== vu.maisons.length) return false;
    const changees = vu.maisons.filter((m, i) => m !== a.maisons[i]);
    if (!changees.length) return false;
    for (const m of changees) {
      const v = a.maisons.find((q) => q.id === m.id);
      if (!v || v.x !== m.x || v.y !== m.y || v.angle !== m.angle) return false;
    }
    this.remuant = false;
    const { puissances } = this.repartirMeubles(vu);
    for (const m of changees) {
      if (this.vie.maisons.has(m.id)) return false;
      const pose = poseMaison(m, puissances.get(m.id) ?? [], etatsOuvertures(vu, m), this.vie.toits.get(m.id));
      const s = this.suivis.get(pose.id);
      if (!s?.courante) return false;
      if (s.voulue !== pose.cle) this.chantier.retirer(s.voulue);
      this.suivre(pose, PRIORITE.geste, t, ['plancher', this.toits.get(m.id)?.t === 1 ? 'toit' : 'mur']);
    }
    // Le doigt s'est arrêté : la vraie scène, avec ses images fines.
    return this.remuant;
  }

  /** État que montraient les blocs à la dernière comparaison. */
  private etatCompare: EtatJeu | null = null;

  private comparer(avant: Scene | null, s: Scene, etat: EtatJeu): void {
    const { monde } = this;
    // Un autre étage : rien n'en est encore peint, et ce qui reste à l'écran n'a pas à changer.
    if (!avant && this.changement) {
      this.etatCompare = etat;
      this.levee = null;
      for (const a of s.acteurs) Object.assign(a.s, { retouche: null, neuve: false });
      return;
    }
    // Les blocs hors de la scène ne sauront pas ce qui a changé chez eux : on les repeindra en y revenant.
    if (monde && avant && (!memeEtat(this.etatCompare, etat) || avant.nuit !== s.nuit || avant.saison !== s.saison)) {
      for (const j of [this.jeu, this.ancien, this.prochain]) {
        if (!j) continue;
        for (const [cle, b] of j.blocs) {
          if (dansBoite(j.emprise(b), s.zone)) continue;
          j.blocs.delete(cle);
          this.reserve.rendre(b.s);
        }
      }
    }
    else if (monde && this.etatCompare && !memesBattants(this.etatCompare, etat)) {
      const touches = batis(etat).filter((m) => m.ouvertures.some((o) => this.etatCompare!.portes?.[o.id] !== etat.portes?.[o.id] || this.etatCompare!.volets?.[o.id] !== etat.volets?.[o.id])).map(boiteMaison)
        .concat(this.portailsDe(etat).filter(({ q }) => this.etatCompare!.portes?.[q.portail.id] !== etat.portes?.[q.portail.id]).map(({ q }) => boite([q.a, q.b])));
      for (const j of touches.length ? [this.jeu, this.ancien, this.prochain] : []) {
        for (const [cle, b] of j?.blocs ?? []) {
          const e = j!.emprise(b);
          if (dansBoite(e, s.zone) || !touches.some((q) => seTouchent({ x0: q.x0 - 2, y0: q.y0 - 2, x1: q.x1 + 2, y1: q.y1 + 2 }, e))) continue;
          j!.blocs.delete(cle);
          this.reserve.rendre(b.s);
        }
      }
    }
    // La brume s'est levée là : les blocs hors de la scène y montreraient encore un pays vide.
    if (monde && this.levee) {
      const z = elargir(this.levee, PORTEE_ARBRE);
      for (const j of [this.jeu, this.ancien, this.prochain]) {
        for (const [cle, b] of j?.blocs ?? []) {
          const e = j!.emprise(b);
          if (dansBoite(e, s.zone) || !seTouchent(z, e)) continue;
          j!.blocs.delete(cle);
          this.reserve.rendre(b.s);
        }
      }
      this.levee = null;
    }
    this.etatCompare = etat;
    const vieux = new Map<string, { empreinte: string; zone: Boite; pose: Pose }>();
    if (avant) {
      for (const u of avant.collages) vieux.set(u.id, { empreinte: u.empreinte, zone: u.zone, pose: u.acteur.pose });
      for (const u of avant.ombres) vieux.set(u.id, { empreinte: u.empreinte, zone: u.zone, pose: u.a.pose });
    }
    // Sur la carte, ce qui entre ou change se montre d'un coup sur tous ses blocs : jamais un toit à moitié. Seuls la nuit qui
    // tombe et le climat avancent bloc après bloc.
    const entier = this.remuant || (!!monde && !!avant && avant.nuit === s.nuit && avant.saison === s.saison);
    const salir = (zone: Boite): void => {
      this.contenuChange ||= entier;
      for (const j of [this.jeu, this.ancien, this.prochain, this.ensemble, this.passe?.jeu]) j?.salir(zone, entier);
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
    // Sur la carte, ce qui sort de la scène n'a pas disparu : ses blocs restent bons.
    for (const v of vieux.values()) if (!monde || seTouchent(v.zone, s.zone)) salir(v.zone);
    if (!monde) return;
    const forets = new Map(avant?.forets.map((f) => [f.b.cle, f]));
    for (const f of s.forets) {
      const v = forets.get(f.b.cle);
      forets.delete(f.b.cle);
      if (v?.version === f.version) continue;
      // Quelques arbres sortis de la brume : on ne repeint que ce coin-là, et rien ne presse.
      if (v && f.b.brume && avant?.saison === s.saison) {
        const z = elargir(f.b.brume, PORTEE_ARBRE);
        f.b.brume = null;
        for (const j of [this.jeu, this.ancien, this.prochain, this.passe?.jeu]) j?.salir(z, false);
        continue;
      }
      salir(f.zone);
      if (v) salir(v.zone);
    }
    for (const v of forets.values()) if (seTouchent(v.zone, s.zone)) salir(v.zone);
  }

  private rassembler(etat: EtatJeu, affichage: Affichage, scene: Scene, dt: number, t: number): Acteur[] {
    this.mobiles = [];
    const acteurs: Acteur[] = [];
    const { monde } = this;
    const nuit = this.nuit > 0;
    /** Hors de l'écran, on prépare tranquillement. */
    const priorite = (e: Boite): number => (seTouchent(e, monde ? this.zone : scene.zone) ? PRIORITE.visible : monde ? PRIORITE.dessous - 0.6 : PRIORITE.avance);
    const allumer = (a: Acteur, liste: Fiche['lumieres'], part: number, salles: readonly Vec[][] | null, trous?: readonly Vec[][]): void => {
      if (!nuit || part <= 0.004) return;
      const poser = (p: Vec): Vec => {
        const q = a.tourne ? { x: p.x * a.c - p.y * a.sn, y: p.x * a.sn + p.y * a.c } : p;
        return { x: q.x + a.pose.x, y: q.y + a.pose.y };
      };
      if (liste.length) scene.cleLumieres += `${a.f.cle}:${a.pose.x},${a.pose.y},${a.sn},${part},${[...(salles ?? []), ...(trous ?? [])].map((c) => c.map((q) => `${q.x} ${q.y}`).join()).join('/')}${trous ? '!' : ''};`;
      const de = scene.lumieres.length;
      for (const l of liste) {
        if (trous) {
          // Suspendue sous le toit, elle porte au-delà de l'égout, comme une fenêtre éclaire son perron.
          const q = poser(l);
          const bord = Math.max(0, ...trous.map((c) => distanceAuBord(c, q)));
          const rayon = Math.max(l.rayon, bord + LUEUR_HALLE);
          // Même décroissance que la carte graphique : au pied du toit, il en reste la même part, que la halle soit petite ou grande.
          const u = (bord / rayon) ** 2;
          const reste = (1 - u) ** 2 / (1 + 5 * u);
          scene.lumieres.push({ l: { ...l, ...q, decoupe: undefined, rayon, intensite: Math.min(1.9, Math.max(l.intensite, (0.75 * l.intensite) / reste)) }, part, trous });
          continue;
        }
        // Une flamme du dedans : les murs la coupent plus loin, et elle passe par les portes ouvertes.
        const libre = this.braises && !!salles && (!l.decoupe || (!!l.scintille && !l.remplit));
        const decoupes = l.decoupe ? [l.decoupe.map(poser)] : libre ? [undefined] : (salles ?? [undefined]);
        for (const decoupe of decoupes) scene.lumieres.push({ l: { ...l, ...poser(l), decoupe }, part, ...(libre && { piece: true as const }) });
      }
      if (this.braises) this.attiser(scene, de, a);
    };
    const ajouter = (pose: Pose, attendu: Boite, options: { toit?: number; interieur?: boolean; roles?: Couche[]; dessous?: number; salles?: readonly Vec[][] | null; part?: number; /** Pas encore bâti : on le devine. */ voile?: number; /** Un détail : il vient quand il peut, sans rien retenir. */ detail?: boolean; /** Sous un toit que l'on ouvre : vrai seulement quand toutes ses images sont là. */ peint?: boolean; /** Sous un toit fermé : rien que sa lumière, hors de ces toits. */ toits?: readonly Vec[][] } = {}): boolean => {
      const pont = !!monde && avecLeSol(pose.sujet);
      const { s, f } = this.suivre(pose, options.dessous ?? (options.detail ? PRIORITE.nettete + (seTouchent(attendu, this.zone) ? 0.2 : 0.9) : pose.id === 'sol' ? PRIORITE.sol : priorite(attendu) - (pont ? 0.05 : 0)), t, options.roles);
      if (options.peint) return this.interieurPeint(pose, s, f, options.dessous!);
      if (!f) {
        if (monde && options.dessous === undefined && !options.detail && !this.chantier.aRate(pose.cle) && seTouchent(attendu, this.zone)) {
          this.absents.add(this.familleDe(pose.id));
          this.pontsAbsents ||= pont;
        }
        return false;
      }
      if (options.dessous !== undefined) return true;
      const a = this.acteur(pose, s, f, options.toit, options.interieur, options.voile);
      if (options.voile !== undefined && options.voile < 1) {
        acteurs.push(a);
        return true;
      }
      if (options.toits) {
        allumer(a, f.fiche.lumieres, options.part ?? 1, null, options.toits);
        return true;
      }
      if (monde && !options.detail && !this.basesVues(a) && seTouchent(a.emprise, this.zone)) this.absents.add(this.familleDe(pose.id));
      if (pose.sujet.genre === 'maison') {
        allumer(a, f.fiche.lumieres, 1 - a.toit, null);
        allumer(a, f.fiche.lumieresFermees, a.toit, null);
      } else allumer(a, f.fiche.lumieres, options.part ?? 1, options.salles ?? null);
      acteurs.push(a);
      return true;
    };
    const autour = (p: { x: number; y: number }, r: number): Boite => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });
    /** La place d'un meuble : la même pour tous, sauf les plus longs (une rangée de casiers fait cinq mètres). */
    const duMeuble = (p: { x: number; y: number; meuble: { type: string } }, r: number): Boite => { const f = MEUBLES[p.meuble.type]; return autour(p, Math.max(r, f ? Math.hypot(f.l, f.h) / 2 : 0)); };

    const sous = (p: Pose): Pose => (monde ? saisonner(p, monde.etape) : p);
    /** Marge pour les couronnes et les ombres qui entrent dans la scène. */
    const LARGE = 9;
    const envue = (x0: number, y0: number, x1 = x0, y1 = y0): boolean => !monde || seTouchent({ x0: x0 - LARGE, y0: y0 - LARGE, x1: x1 + LARGE, y1: y1 + LARGE }, scene.zone);
    if (!monde) ajouter(poseSol(etat.terrain, etat.dallages), this.zone);
    // Au fond, rien du pays : la roche, peinte avec le sol, et les tas de cet étage.
    if (monde && this.etageVise < -1) {
      for (const q of this.recolte.liste) if (q.etage === this.etageVise && envue(q.pose.x, q.pose.y)) ajouter(sous(q.pose), autour(q.pose, q.rayon));
      return acteurs;
    }
    if (monde && nuit && this.etageVise === -1) {
      const { liste, cle } = this.lueursDeRoche();
      scene.cleLumieres += cle;
      for (const l of liste) scene.lumieres.push({ l, part: 1 });
    }
    const maisons = monde ? maisonsPres(etat.maisons, scene.zone, LARGE) : etat.maisons;
    /** Murs libres, et maisons rouvertes : leurs meubles restent en place, à ciel ouvert. */
    const enceintes = monde ? maisonsPres(etat.enceintes ?? [], scene.zone, LARGE) : (etat.enceintes ?? []);
    const proches = monde && new Set([...maisons, ...enceintes].map((m) => m.id));
    /** De haut, on n'ouvrira pas ces maisons : inutile de peindre leurs meubles d'avance. */
    const haut = !!monde && this.cam.echelle < 10;
    const { places, puissances } = this.repartirMeubles(etat);
    const ouverts = new Set(affichage.toitsOuverts);
    this.poulaillersOuverts = new Set(etat.simulation?.elevage ? [...etat.exterieurs.filter((e) => e.type === 'poulailler' && ouverts.has(e.id)).map((e) => e.id), ...(etat.simulation.elevage.enclos.length ? etat.maisons.filter((h) => ouverts.has(h.id)).map((h) => h.id) : [])] : []);
    const vusToits = new Set<string>();
    const opacites = new Map<string, number>();

    // Intérieurs d'abord : on saura si le toit peut s'ouvrir.
    // L'intérieur d'une maison qu'on ouvre passe devant tout, sauf devant un terrain qui n'est pas encore là.
    /** Une maison qu'on voit peut être touchée d'un instant à l'autre : ses meubles se préparent avant les lointains. */
    const enVue = new Set(monde ? maisonsPres(maisons, this.zone, 0).map((m) => m.id) : []);
    const dessous = (id: string): number => (!ouverts.has(id) ? (!monde ? PRIORITE.dessous : enVue.has(id) ? PRIORITE.dessous - 0.17 : PRIORITE.phases + 0.3) : this.solTroue ? PRIORITE.sol + 0.5 : PRIORITE.ouverture);
    /** Combien de choses de chaque intérieur ne sont pas encore peintes. */
    const manquent = new Map<string, number>();
    const manquer = (id: string): void => void manquent.set(id, (manquent.get(id) ?? 0) + 1);
    for (const p of places) {
      if (!p.maison || (proches && !proches.has(p.maison.id)) || (haut && !affichage.toitsOuverts.includes(p.maison.id))) continue;
      const o = this.toits.get(p.maison.id);
      if (!o || o.t < 1 || this.vie.objets.has(p.meuble.id) || (monde && !ouverts.has(p.maison.id) && this.memoirePleine)) continue;
      if (!ajouter(poseMeuble(p, this.vie.eteints.get(p.meuble.id), this.gardeVue(p.meuble.id)), duMeuble(p, 2), { dessous: dessous(p.maison.id), peint: ouverts.has(p.maison.id) })) manquer(p.maison.id);
    }
    /** Portes et volets d'un bâti, à leur place du moment. `prevoir` : seulement les commander, sous un toit fermé. */
    const battants = (plan: PlanMaison, prevoir?: number): void => {
      const etats = etatsOuvertures(etat, plan);
      const ferme = (opacites.get(plan.id) ?? 1) >= 0.997;
      for (const { id, ou, largeur, libre } of ouverturesDe(plan)) {
        const but = etats[id];
        // Un mur libre se voit toit fermé ; les murs de la maison, non.
        if (!but || (prevoir !== undefined && libre)) continue;
        // Sous un toit fermé, rien ne bouge pour personne : le battant est déjà à sa place.
        const cache = !libre && ferme;
        const ouverture = this.pousser(`${plan.id}/${id}`, but.ouverture, cache ? Infinity : dt);
        if (prevoir === undefined && cache) continue;
        const place = autour(ou, largeur + 0.7);
        const pose = poseBattant(plan, id, { ouverture, barree: but.barree && ouverture === 0 });
        if (!libre) this.logis.set(pose.id, plan.id);
        if (!ajouter(pose, place, prevoir === undefined ? {} : { dessous: prevoir, peint: ouverts.has(plan.id) }) && prevoir !== undefined) manquer(plan.id);
        if (prevoir === undefined) this.mobiles.push({ place, a: (v) => poseBattant(plan, id, v) });
      }
    };
    for (const plan of maisons) {
      if ((haut && !ouverts.has(plan.id)) || this.vie.maisons.has(plan.id)) continue;
      const o = this.toits.get(plan.id);
      if (!o || o.t < 1 || (monde && !ouverts.has(plan.id) && this.memoirePleine)) continue;
      battants(plan, dessous(plan.id));
    }
    for (const plan of maisons) {
      const enTravaux = this.vie.maisons.get(plan.id);
      if (enTravaux) {
        vusToits.add(plan.id);
        let toit = 0;
        // Tant qu'il n'y a pas de couverture, rien n'est caché ; ensuite son toit s'ouvre comme un autre.
        if (enTravaux.couverte) toit = this.fondre(plan.id, ouverts.has(plan.id), true, manquent.get(plan.id) ?? 0, dt, t);
        // Le toit qu'on monte laisse voir dessous ; une fois couvert, il part de là pour se fermer.
        else this.toits.set(plan.id, { t: enTravaux.dessin.charpente > 0 ? TOIT_EN_COURS : 0, attente: 0, attend: false, demande: 0, manquent: 0 });
        opacites.set(plan.id, toit);
        const portee = Math.max(0, ...plan.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y)))) + 4;
        ajouter(sous(poseChantier(plan, enTravaux.dessin)), autour(plan, portee), { toit: enTravaux.couverte ? toit : TOIT_EN_COURS, interieur: true });
        continue;
      }
      const pose = sous(poseMaison(plan, puissances.get(plan.id) ?? [], etatsOuvertures(etat, plan), this.vie.toits.get(plan.id)));
      const s = this.suivis.get(pose.id);
      const f = s?.courante ? this.fiches.lire(s.courante, this.image) : undefined;
      const mur = f?.fiche.parties.find((p) => p.couche === 'mur' && !p.avecToit);
      let murs = !!mur;
      if (f && mur && this.toits.get(plan.id)?.t === 1) {
        // Prépare les murs et le plancher sous le toit fermé, au calme.
        if (ouverts.has(plan.id)) murs = this.interieurPeint(pose, s!, f, dessous(plan.id) - 0.1);
        else for (const v of mur.nuit ? this.variantes : (['jour'] as const)) if (!this.lireImage(mur, v, 0, mur.palierBase, 0, 0, pose, f.cle, dessous(plan.id) - 0.1)) murs = false;
      }
      if (!murs) manquer(plan.id);
      const toit = this.fondre(plan.id, ouverts.has(plan.id), murs, manquent.get(plan.id) ?? 0, dt, t);
      vusToits.add(plan.id);
      opacites.set(plan.id, toit);
      const portee = Math.max(0, ...plan.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x, q.y))));
      ajouter(pose, autour(plan, portee), { toit, interieur: toit < 0.997, roles: toit < 0.5 ? ['plancher', 'mur'] : ['plancher', 'toit'] });
      battants(plan);
      const { feu } = this.vie;
      if (feu?.maisonId === plan.id && toit > 0.003) ajouter(poseFeuDeToit(plan, feu.force), autour(plan, portee + 4), { toit });
    }
    // Ce qu'on ajoute à une maison : un chantier à ciel ouvert, à côté de ce qui tient debout.
    for (const { plan, debout, dessin } of this.vie.rallonges.values()) {
      const b = boiteMaison(plan);
      if (envue(b.x0, b.y0, b.x1, b.y1)) ajouter(sous(poseRallonge(plan, dessin, debout)), elargir(b, 4), { toit: TOIT_EN_COURS, interieur: true });
    }
    for (const id of this.toits.keys()) if (!vusToits.has(id)) this.toits.delete(id);

    const rangs = new Map<string, number>();
    for (const p of places) {
      if (proches && (p.maison ? !proches.has(p.maison.id) : !envue(p.x, p.y))) continue;
      // Meublé dans la roche : la montagne fermée le cache.
      if (!p.maison && this.fouille.absente(p)) continue;
      const toit = p.maison ? (opacites.get(p.maison.id) ?? 0) : 0;
      const chantier = this.vie.objets.get(p.meuble.id);
      if (chantier) {
        // Pas encore là : on devine sa place ; fini, il attend d'être porté, là où on l'a fait.
        if (toit < 0.997 || !p.pieceId) ajouter(poseMeuble(p, 'garni'), duMeuble(p, 1.5), { voile: 0.4 * (1 - toit) });
        if (chantier.pret) ajouter({ ...poseMeuble(p, 'garni'), id: `r:pret/${p.meuble.id}`, x: chantier.x, y: chantier.y }, autour(chantier, 1.5));
        continue;
      }
      const halle = !!p.pieceId && estHalle(p.maison!, p.pieceId);
      // La lanterne d'une halle éclaire l'herbe autour, même quand le toit la cache.
      if (halle && toit > 0.003 && nuit && !p.decroche && MEUBLES[p.meuble.type]?.lumiere) ajouter(poseMeuble(p, this.vie.eteints.get(p.meuble.id), this.gardeVue(p.meuble.id)), duMeuble(p, 1.5), { toits: this.toitMonde(p.maison!), part: toit });
      if (toit < 0.997 || !p.pieceId) {
        const pose = poseMeuble(p, this.vie.eteints.get(p.meuble.id), this.gardeVue(p.meuble.id));
        if (p.pieceId) this.logis.set(pose.id, p.maison!.id);
        ajouter(pose, duMeuble(p, 1.5), { salles: p.pieceId && !halle ? this.sallesMonde(p.maison!, p.pieceId) : null, part: 1 - toit });
      }
      if (A_CONDUIT.has(p.meuble.type) && p.maison && p.pieceId) {
        const rang = rangs.get(p.maison.id) ?? 0;
        rangs.set(p.maison.id, rang + 1);
        // De haut, une fumée ne se voit plus : on garde la cheminée, sans l'animer.
        if (toit > 0.003) for (const pose of posesCheminee(p, p.maison, rang)) if (pose.sujet.genre !== 'fumee' || (!haut && !this.vie.eteints.has(p.meuble.id))) ajouter(pose, autour(p, 2.5), { toit });
      }
    }
    for (const plan of enceintes) {
      ajouter(poseMurs(plan, etatsOuvertures(etat, plan)), boiteMaison(plan));
      battants(plan);
    }
    this.remplaces.clear();
    for (const { pose, cache, rayon, suite, etage } of this.recolte.liste) {
      if (this.fouille.allumee && this.fouille.absente({ x: pose.x, y: pose.y, ...(etage !== undefined && { etage }) })) continue;
      if (!monde || !envue(pose.x, pose.y) || !estDecouvert(etat, pose.x, pose.y)) continue;
      const place = autour(pose, rayon);
      // L'arbre reste debout tant que son dessin entaillé n'est pas prêt.
      if (ajouter(sous(pose), place) && cache !== undefined) this.remplaces.add(cache);
      for (const q of suite) ajouter(sous({ ...q, id: `${q.id}/${q.cle}` }), place, { dessous: PRIORITE.dessous - 0.17 });
    }
    if (monde) for (const { pose, place } of [...this.vie.carreaux, ...this.vie.pres, ...this.vie.abords]) if (envue(place.x0, place.y0, place.x1, place.y1)) ajouter(sous(pose), place);
    if (monde && !this.etageVise) for (const e of this.fouille.eboulis) if (envue(e.x, e.y) && estDecouvert(etat, e.x, e.y)) this.poserEboulis(e, (p, voile) => void ajouter(sous(p), autour(e, 4), voile === undefined ? {} : { voile }));
    const bientot = monde && this.fouille.imminente;
    if (bientot && envue(bientot.x, bientot.y)) for (const nuage of [false, true]) {
      const pose = sous(poseEboulis(bientot, nuage));
      if (!ajouter(pose, autour(bientot, 4), { dessous: PRIORITE.dessous })) continue;
      for (const p of nuage ? this.fiches.lire(pose.cle, this.image)!.fiche.parties : []) for (let k = 1; k < p.phases.jour; k++) this.lireImage(p, 'jour', k, p.palierBase, 0, 0, pose, pose.cle, PRIORITE.dessous, false);
    }
    for (const h of this.haltes) if (envue(h.x, h.y)) ajouter(sous(poseHalte(h)), autour(h, 4));
    const decroches = objetsDecroches(etat);
    for (const id of this.battants.keys()) if (!this.battants.get(id)!.vu) this.battants.delete(id);
    for (const b of this.battants.values()) b.vu = false;
    for (const e of etat.exterieurs) {
      if (!envue(e.x, e.y)) continue;
      if (this.remplaces.has(e.id)) continue;
      if (this.vie.caravane?.objetId === e.id) {
        ajouter(sous(poseCaravane(e, this.vie.caravane.charge)), autour(e, 4.5));
        continue;
      }
      const chantier = this.vie.objets.get(e.id);
      const ouvrage = this.vie.ouvrages.get(e.id);
      if (chantier && ouvrage?.atelier !== 'chantier') {
        if (e.type === 'hutte_branches') ajouter(sous(poseRecolte(`e:${e.id}`, e, { quoi: 'hutte', type: e.type, modele: e.modele, graine: e.graine, angle: e.angle, echelle: e.echelle ?? 1, vers: 0, part: chantier.part, fin: 0 })), autour(e, 3));
        // Les autres se devinent, de plus en plus nets à mesure que l'ouvrage avance.
        if (e.type !== 'hutte_branches' || !chantier.part) ajouter({ ...sous(poseExterieur(e, scene.heure, false, this.recolte.pleins.get(e.id) ?? (chantier.pret ? undefined : 0), undefined, false, undefined, undefined, jeuneDe(etat, e))), ...(e.type === 'hutte_branches' && { id: `r:plan/${e.id}` }) }, autour(e, 3), { voile: 0.35 + 0.5 * chantier.part });
        continue;
      }
      const pose = sous(poseExterieur(e, scene.heure, decroches.has(e.id), this.recolte.pleins.get(e.id), this.vie.feuilles.get(e.id), this.vie.couches.has(e.id), ouvrage, this.stockVu(etat, e), jeuneDe(etat, e)));
      scene.horloges ||= !!pose.suitHeure;
      ajouter(pose, autour(e, 3));
      // Un arbre ou un rocher posé : les mêmes branches, les mêmes pierres à son pied, de près seulement.
      const pied = monde && this.palier > PALIER_FORET ? commeSauvage(etat, e) : null;
      const auSol = pied && this.recolte.auSol(etat, pied);
      if (auSol) ajouter(sous(auSol), autour(auSol, 5), { detail: true });
    }
    for (const { pose, place } of posesTraces(etat.traces, this.vie.clotures)) if (envue(place.x0, place.y0, place.x1, place.y1)) ajouter(sous(pose), place);
    for (const p of etat.ponts ?? []) {
      const { pose, place } = posePont(p, etat.dallages);
      if (envue(place.x0, place.y0, place.x1, place.y1)) ajouter(sous(pose), place);
    }
    const portails = this.portailsDe(etat);
    for (const { t, q, but } of portails) {
      // Quelqu'un arrive : le battant s'écarte plus vite qu'il ne se referme.
      const ouverture = this.pousser(`g/${q.portail.id}`, but.ouverture, this.foule?.tenus.has(q.portail.id) ? dt * 2.2 : dt);
      const { pose, place } = posePortail(t, q, { ouverture, barree: but.barree && ouverture === 0 });
      if (!envue(place.x0, place.y0, place.x1, place.y1)) continue;
      ajouter(sous(pose), place);
      this.mobiles.push({ place, a: (v) => sous(posePortail(t, q, v).pose) });
    }
    if (monde) this.rassemblerNature(monde, etat, scene, acteurs, (p, r, detail) => ajouter(sous(p), autour(p, r), detail ? { detail } : {}));
    return acteurs;
  }

  /** Les pierres, et tant qu'elle n'est pas retombée, la poussière par-dessus. */
  private poserEboulis(e: Eboulis, poser: (p: Pose, voile?: number) => void): void {
    poser(poseEboulis(e));
    if (e.poussiere > 0) poser(poseEboulis(e, true), Math.min(0.99, e.poussiere * 1.3));
  }

  /**
   * Blocs de nature d'une zone, du centre vers les bords. Semer un bloc prend un à trois millièmes de seconde la première
   * fois : quand il en manque beaucoup (on arrive de loin), quelques-uns par image suffisent, les autres suivent.
   */
  private blocsConnus(m: Monde, etat: EtatJeu, zone: Boite, budget = 5): { bx: number; by: number; sauvages: readonly Sauvage[] }[] {
    const debut = performance.now();
    const [cx, cy] = [(zone.x0 + zone.x1) / 2 / COTE_BLOC_SAUVAGES - 0.5, (zone.y0 + zone.y1) / 2 / COTE_BLOC_SAUVAGES - 0.5];
    const res = [];
    for (const b of blocsNature(zone, m.cote).sort((p, q) => Math.hypot(p.bx - cx, p.by - cy) - Math.hypot(q.bx - cx, q.by - cy))) {
      const cle = b.by * 4096 + b.bx;
      if (!m.semes.has(cle)) {
        if (performance.now() - debut > budget) {
          this.aRefaire = this.manque = true;
          continue;
        }
        m.semes.add(cle);
      }
      res.push({ ...b, sauvages: sauvagesDuBloc(etat, b.bx, b.by) });
    }
    // Toujours empilés dans le même ordre, du fond vers le devant : selon la vue, deux couronnes qui se croisent changeraient de dessus,
    // et un bloc peint plus tôt montrerait un arbre tranché à côté du neuf.
    return res.sort((p, q) => p.by - q.by || p.bx - q.bx);
  }

  /** Les bêtes prises, groupe par groupe, telles que la scène les a retirées ; et les deux listes d'où ce compte vient. */
  private prises: { peche: unknown; chasse: unknown; cle: string } = { peche: undefined, chasse: undefined, cle: '{}' };
  /** Une bête prise, ou un groupe qui se refait : la scène se remonte, même quand rien d'autre ne bouge. Ne se recompte que si l'une des listes a changé. */
  private suivrePrises(etat: EtatJeu): void {
    const [peche, chasse] = [etat.simulation?.peche?.coins, etat.simulation?.chasse?.coins];
    if (peche === this.prises.peche && chasse === this.prises.chasse) return;
    const cle = JSON.stringify(prisesDuGibier(etat));
    if (cle !== this.prises.cle) this.aRefaire = true;
    this.prises = { peche, chasse, cle };
  }

  private readonly restes = new Map<number, { de: readonly Sauvage[]; cle: string; reste: readonly Sauvage[] }>();
  /** Les sauvages d'un bloc, sans ceux que le travail remplace. Même liste tant que rien n'y change. */
  private sansRemplaces<B extends { bx: number; by: number; sauvages: readonly Sauvage[] }>(b: B): B {
    const no = b.by * 4096 + b.bx;
    const otes = this.remplaces.size ? b.sauvages.filter((s) => this.remplaces.has(s.id)) : [];
    if (!otes.length) {
      this.restes.delete(no);
      return b;
    }
    const cle = otes.map((s) => s.id).join();
    let r = this.restes.get(no);
    if (r?.de !== b.sauvages || r.cle !== cle) this.restes.set(no, (r = { de: b.sauvages, cle, reste: b.sauvages.filter((s) => !otes.includes(s)) }));
    return { ...b, sauvages: r.reste };
  }

  /** Arbres, rochers, lieux et animaux des environs. Rien de ce que le brouillard cache n'est ni demandé, ni dessiné. */
  private rassemblerNature(m: Monde, etat: EtatJeu, scene: Scene, acteurs: Acteur[], ajouter: (p: Pose, r: number, detail?: boolean) => boolean): void {
    const { zone } = scene;
    const LARGE = 9;
    const large = { x0: zone.x0 - LARGE, y0: zone.y0 - LARGE, x1: zone.x1 + LARGE, y1: zone.y1 + LARGE };
    for (const l of lieuxDecouverts(etat)) if (seTouchent({ x0: l.x - l.rayon, y0: l.y - l.rayon, x1: l.x + l.rayon, y1: l.y + l.rayon }, large) && !(this.etageVise === -1 && enRoche(m.carte, this.fouille.vue!, Math.floor(l.x), Math.floor(l.y)))) ajouter(poseLieu(l), l.rayon);
    const blocs = this.blocsConnus(m, etat, large).map((b) => this.sansRoche(m, this.sansRemplaces(b)));
    const estVu = (s: { x: number; y: number }): boolean => estDecouvert(etat, s.x, s.y);
    // Une bête prise, au collet ou à la chasse, manque quelque temps à son groupe.
    const pris = etat.simulation?.peche || etat.simulation?.chasse ? prisesDuGibier(etat) : null;
    if (this.especes.maisons !== etat.maisons || this.especes.carte !== m.carte) this.especes = { maisons: etat.maisons, carte: m.carte, par: new Map() };
    const espece = (a: AnimalSauvage): Gibier | null => { let g = this.especes.par.get(a.id); if (g === undefined) this.especes.par.set(a.id, (g = gibierDe(m.carte, a, etat.maisons))); return g; };
    scene.animaux = this.etageVise ? [] : blocs.flatMap((b) => animauxDuBloc(etat, b.bx, b.by)).filter(estVu).map((a): GroupeVu => { const g = espece(a); return { ...a, gibier: g, nombre: Math.max(0, (g ? nombreDe(g, a) : a.nombre) - (pris?.[a.id] ?? 0)) }; });
    const pres = this.palier > PALIER_FORET;
    // De près, un petit atlas reste prêt : il bouche les trous, et sert dès qu'on recule.
    if (!m.foret.monter(blocs, etat.carte!.decouvert, estVu, this.zone, pres ? 16 : this.palier, m.etape, m.voisine, () => this.presse(m), this.levee) && !pres) this.manque = true;
    if (m.foret.reste) this.aRefaire = true;
    const allonge = Math.hypot(scene.soleil.dx, scene.soleil.dy) * 1.1;
    for (const { bx, by } of blocs) {
      const b = m.foret.blocs.get(by * 4096 + bx)!;
      if (!b.liste.length) continue;
      if (pres) {
        const debut = acteurs.length;
        let complet = true;
        // Un arbre hors de l'écran peut manquer : il ne doit pas retenir la netteté de ceux qu'on voit.
        for (const s of b.liste) if (s.x > large.x0 && s.x < large.x1 && s.y > large.y0 && s.y < large.y1 && !ajouter(poseSauvage(s), 3) && s.x > this.zone.x0 - 6 && s.x < this.zone.x1 + 6 && s.y > this.zone.y0 - 6 && s.y < this.zone.y1 + 6) complet = false;
        if (complet) {
          // Branches, pierres et baies à ramasser : de près seulement, jamais dans la forêt vue de haut.
          for (const s of b.liste) {
            if (s.x < large.x0 || s.x > large.x1 || s.y < large.y0 || s.y > large.y1) continue;
            const p = this.recolte.auSol(etat, s);
            if (p) ajouter(p, 5, true);
          }
          continue;
        }
        acteurs.length = debut;
      }
      const h = b.hauteur * allonge + 0.5;
      scene.forets.push({ b, version: b.version, zone: { x0: b.boite.x0 - h, y0: b.boite.y0 - h, x1: b.boite.x1 + h, y1: b.boite.y1 + h } });
    }
    if (m.foret.palier !== m.palierForet) {
      if (m.palierForet && m.foret.palier > m.palierForet) this.affiner();
      m.palierForet = m.foret.palier;
    }
    m.foret.balayer(new Set(blocs.map((b) => b.by * 4096 + b.bx)));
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
    const { monde } = this;
    if (monde && s.part > 0) {
      for (const a of acteurs) {
        const nue = a.pose.nue;
        const f2 = nue && this.fiches.lire(saisonner(nue, monde.voisine).cle, this.image);
        // Mêmes parties, mêmes places : les deux dessins se superposent.
        if (f2 && f2.fiche.parties.length === a.f.fiche.parties.length && f2.angle === a.f.angle && f2.fiche.parties.every((p, i) => memePlace(p, a.f.fiche.parties[i]!))) a.f2 = f2;
      }
    }
    for (const a of acteurs) {
      // Au milieu d'un passage de saison, l'ombre est celle des deux étapes réunies.
      if (a.voile < 1) continue;
      const [de1, de2] = a.f2 ? [Math.min(1, 2 * (1 - s.part)), Math.min(1, 2 * s.part)] : [1, 0];
      [...a.f.ombres, ...(a.f2?.ombres ?? [])].forEach((g, i) => {
        const force = (g.o.role === 'toit' && a.pose.sujet.genre !== 'chantier' ? a.toit : 1) * (i < a.f.ombres.length ? de1 : de2);
        if (force <= 0.003) return;
        const h = g.hauteur * allonge * a.taille;
        const { x, y } = a.pose;
        const e = g.pied && !a.tourne ? unir(a.emprise, { x0: g.pied.x0 + x, y0: g.pied.y0 + y, x1: g.pied.x1 + x, y1: g.pied.y1 + y }) : a.emprise;
        const silhouettes = new Map<string, Image>();
        for (const t of g.o.tampons) {
          const image = this.images.lire(t.cle, this.image);
          if (image) {
            silhouettes.set(t.cle, image);
            continue;
          }
          // Silhouette chassée de la mémoire : on refait la fiche entière, celle de l'étape à qui elle appartient. Refaire
          // l'autre ne la ramènerait jamais, et l'on recommencerait sans fin.
          if (i >= a.f.ombres.length) {
            this.fiches.oublier(a.f2!.cle);
            continue;
          }
          this.fiches.oublier(a.f.cle);
          a.s.courante = '';
          this.manque = this.remuant = true;
        }
        s.ombres.push({ id: `${a.pose.id}~${i}`, empreinte: `${a.f.cle}|${a.pose.x}|${a.pose.y}|${a.c}|${a.sn}|${force}|${a.interieur}`, zone: { x0: e.x0 - h, y0: e.y0 - h, x1: e.x1 + h, y1: e.y1 + h }, a, g, force, silhouettes, tampons: [] });
      });
    }
    for (const q of s.sol) {
      coller(this.fluxImages, ORIGINE, 1, 0, q.r, q.u);
      this.collage(s, SOL, `sol/${q.id}`, 2, q.image, q.seconde, q.melee ? s.part : 0, 1, 6, q.r);
    }
    for (const couche of COUCHES) {
      if (couche === 'plancher') s.rangs.sol = s.collages.length;
      if (couche === 'meuble') s.rangs.meubles = s.collages.length;
      if (couche === 'mur') s.rangs.murs = s.collages.length;
      if (couche === 'exterieurBas') s.rangs.bas = s.collages.length;
      if (couche === 'exterieurHaut') s.rangs.gens = s.collages.length;
      if (couche === 'toit') s.rangs.haut = s.collages.length;
      for (const a of acteurs) {
        // La cheminée jette son ombre sur le toit ; les fenêtres luisent au pied du toit fermé.
        if (couche === 'toit' && a.pose.sujet.genre === 'cheminee') this.ombreCheminee(a, env, s);
        if (couche === 'mur' && a.toit > 0.003 && this.nuit > 0) this.pastilles(a, s);
        for (const p of a.f.fiche.parties) {
          if (p.reflet && this.nuit <= 0) continue;
          const opacite = a.voile * (p.avecToit ? a.toit : 1) * (p.reflet ? this.nuit * REFLET_METAL : 1);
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
    // Le soir approche : ce qui s'allumera est peint d'avance, à la finesse du moment.
    const autre: Variante | null = this.avantNuit && visible && p.nuit && voulues.length === 1 ? (voulues[0] === 'jour' ? 'nuit' : 'jour') : null;
    const priorite = p.couche === 'sol' ? PRIORITE.sol : PRIORITE.nettete;
    // Sur la carte, ce qui n'est pas à l'écran attend que l'écran soit net.
    const recul = this.monde && !seTouchent(a.emprise, this.zone) ? 3 : 0;
    /** Hors de l'écran, on se sert de ce qui est là sans rien commander ni retenir. */
    const lire = (v: Variante, phase: number, q: number, c: number, l: number, prio: number): Image | undefined =>
      visible ? this.lireImage(p, v, phase, q, c, l, a.pose, cle, prio + recul) : this.images.voir(cleImage(p, v, phase, q, c, l));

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
      const { monde } = this;
      if (monde && !recul && monde.palierMontre !== this.palier) {
        // Les objets s'affinent tous ensemble, quand le dernier est prêt.
        if (!pretes) monde.retards++;
      } else if (pretes) palier = a.s.paliers[p.rang] = voulu;
    }

    const g = grilleDe(b, palier);
    const seule = g.colonnes * g.lignes === 1;
    for (let l = 0; l < g.lignes; l++) {
      for (let c = 0; c < g.colonnes; c++) {
        const r: Boite = seule ? { x0: 0, y0: 0, x1: g.l / palier, y1: g.h / palier } : { x0: (c * TUILE) / palier, y0: (l * TUILE) / palier, x1: Math.min(g.l, (c + 1) * TUILE) / palier, y1: Math.min(g.h, (l + 1) * TUILE) / palier };
        const proche = visible && (seule || seTouchent({ x0: r.x0 + b.x0, y0: r.y0 + b.y0, x1: r.x1 + b.x0, y1: r.y1 + b.y0 }, zoneLocale));
        const prendre = (v: Variante, phase = 0, q = palier): Image | undefined => {
          const [cc, ll] = q === palier ? [c, l] : [0, 0];
          return proche ? lire(v, phase, q, cc, ll, phase ? (a.pose.sujet.genre === 'feu_toit' || a.pose.id.startsWith('r:poussiere/') ? PRIORITE.nettete + 0.35 : PRIORITE.phases) : q === p.palierBase && p.couche !== 'sol' ? PRIORITE.visible : priorite)
            : // Au loin, seule l'image de base est retenue : elle suffit à la carte d'ensemble.
              q === p.palierBase ? this.images.lire(cleImage(p, v, phase, q, cc, ll), this.image) : this.images.voir(cleImage(p, v, phase, q, cc, ll));
        };
        let q = palier;
        let ia = prendre(voulues[0]!);
        // Passage de saison : la même case à l'étape voisine. Ce qui se mêle déjà entre jour et nuit garde son étape.
        const p2 = voulues.length === 1 && ia ? a.f2?.fiche.parties[p.rang] : undefined;
        const voisine = p2 && p2.cles[voulues[0]!] !== p.cles[voulues[0]!] ? this.images.lire(cleImage(p2, voulues[0]!, 0, palier, c, l), this.image) : undefined;
        let ib = voulues[1] && prendre(voulues[1]);
        if (!ia && !ib && palier !== p.palierBase) ia = prendre(voulues[0]!, 0, (q = p.palierBase));
        // Une variante manque encore : l'autre la remplace.
        if (!ia && !ib) ia = this.images.voir(cleImage(p, voulues[0] === 'jour' ? 'nuit' : 'jour', 0, (q = p.palierBase), 0, 0));
        const melange = voisine ? s.part : ia && ib ? n : 0;
        if (voisine) ib = voisine;
        ia ??= ib;
        ib = melange ? ib : ia;
        if (!ia || !ib) {
          if (proche && p.couche === 'sol') this.trouSol = true;
          continue;
        }
        if (autre && proche && !(this.monde && this.memoirePleine)) for (let k = 0; k < (seule ? p.phases[autre] : 1); k++) this.lireImage(p, autre, k, palier, c, l, a.pose, cle, PRIORITE.avance);
        let film: Collage['film'];
        const nb = p.phases[voulues[0]!];
        if (nb > 1 && seule && voulues.length === 1 && proche && !voisine) {
          const images = Array.from({ length: nb }, (_, i) => prendre(voulues[0]!, i));
          if (images.every((i): i is Image => !!i)) film = { images, pas: p.pas, cadence: p.couche === 'toit' ? 10 : a.pose.sujet.genre === 'exterieur' && a.pose.sujet.ouvrage ? 8 : 15, etape: -1 };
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
    const k2 = a.taille === 1 ? 1 : a.taille * a.taille;
    return boite([[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1]].map(([px, py]) => {
      const [dx, dy] = [px! - x, py! - y];
      return { x: (dx * a.c + dy * a.sn) / k2, y: (-dx * a.sn + dy * a.c) / k2 };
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

  // ---------------------------------------------------------------- Étages de la mine

  /** Étage demandé, et celui que l'écran montre encore : 0 dehors. */
  private etageVise = 0;
  etageMontre = 0;
  /** On passe de l'un à l'autre : le neuf se peint en coulisse, l'ancien reste tel quel, avec sa lumière et ses gens. */
  private changement: { a: number; soleil: Soleil; /** La première scène du nouvel étage est montée. */ scene: boolean } | null = null;

  private changerEtage(n: number, t: number): void {
    if (n === this.etageVise) return;
    const soleil = this.changement?.soleil ?? this.soleil;
    this.etageVise = n;
    this.aRefaire = true;
    this.abandonnerPasse();
    // Une retouche en cours ne se verra jamais : ses blocs partent.
    for (const { neuf } of this.lot?.faits ?? []) this.reserve.rendre(neuf.s);
    this.lot = null;
    this.contenuChange = false;
    this.caches = [];
    this.rendreJeu(this.prochain);
    this.prochain = null;
    this.envDessine = null;
    this.sautSoleil = false;
    if (!this.jeu || !this.scene || !this.monde || this.monde.loin >= 1) {
      this.rendreJeu(this.jeu);
      this.rendreJeu(this.ancien);
      this.jeu = this.ancien = this.scene = null;
      this.changement = null;
      this.etageMontre = n;
      return;
    }
    // Ce que l'on voit reste devant ; ce qui se préparait derrière est déjà dépassé.
    if (this.enCoulisse) this.rendreJeu(this.jeu);
    else {
      this.rendreJeu(this.ancien);
      this.ancien = this.jeu;
    }
    this.jeu = new Jeu(this.jeu.px);
    this.jeuA = t;
    this.echangeA = null;
    this.changement = { a: t, soleil, scene: false };
  }

  /** Le nouvel étage est peint : il remplace l'autre dans la même image, avec sa lumière et ses gens. Vrai si c'est fait. */
  private montrerEtage(t: number, force = false): boolean {
    const depuis = t - this.changement!.a;
    const pret = this.changement!.scene && this.couverture(this.jeu!) >= 1 && (!this.manque || depuis > PATIENCE_ETAGE.net);
    if (!pret && !force && depuis < PATIENCE_ETAGE.complet) return false;
    this.rendreJeu(this.ancien);
    this.ancien = this.echangeA = this.compose = null;
    this.caches = [];
    for (const b of this.jeu!.blocs.values()) b.ne = -Infinity;
    this.changement = null;
    this.etageMontre = this.etageVise;
    this.monde!.arrivee = false;
    if (this.scene) this.poserLumieres(this.scene);
    this.carte = null;
    this.blocsMontres = true;
    this.aRefaire = true;
    return true;
  }

  /** Qui monte ou descend une échelle : sur le trou, puis au pied, plus petit quand il s'enfonce, plus grand quand il vient vers nous. */
  private surLesEchelles(etat: EtatJeu, gens: readonly Passant[]): readonly Passant[] {
    if (!this.fouille.allumee) return gens;
    const la = new Map(etat.simulation!.personnes.flatMap((p) => (p.echelle ? [[p.id, p] as const] : [])));
    if (!la.size) return gens;
    return gens.map((g) => {
      const p = la.get(g.id);
      if (!p) return g;
      const t = Math.max(0, Math.min(1, 1 - p.echelle!.reste / HEURES_ECHELLE));
      const de = Math.min(-1, p.etage ?? -1);
      const { vers } = p.echelle!;
      const loin = 0.22 * (vers < de ? -1 : 1);
      const { etage: _etage, ...reste } = g;
      const ici = t < 0.5 ? de : vers;
      return {
        ...reste, ...(ici < -1 && { etage: ici }), x: Math.floor(g.x) + 0.5, y: Math.floor(g.y) + 0.5, grandeur: 1 + loin * 2 * (t < 0.5 ? t : t - 1),
        dessin: { ...g.dessin, pose: 'grimper_echelle', phase: (t * 4) % 1, angle: -Math.PI / 2 },
      };
    });
  }

  /** Au fond, ce que les lampes n'éclairent pas de lui : 0 en pleine lumière. */
  private noirAuFond(p: Vec): number {
    const { etage } = this.fouille.vue ?? {};
    let clair = 0;
    for (const q of [...(etage?.lampes ?? []).map((l) => ({ ...l, r: PORTEE_LAMPE[l.sorte] })), ...(etage?.puits ?? []).filter((l) => l.sens === 'arrive').map((l) => ({ ...l, r: 2 }))]) {
      const d = Math.hypot(q.x - p.x, q.y - p.y) / q.r;
      if (d < 1) clair = 1 - (1 - clair) * (1 - (1 - d) ** 1.2);
    }
    return 0.72 * (1 - clair);
  }

  /** Lampes de mine à l'écran. */
  private lampesVues(): readonly Vec[] {
    const z = elargir(this.zone, LUEUR_LAMPE);
    return this.etageMontre < 0 && !this.changement ? (this.fouille.vue?.etage?.lampes ?? []).filter((l) => contientBoite(z, l)) : [];
  }
  /**
   * Leur flamme est peinte avec la roche, une fois pour toutes. Ici, elle respire : une lueur de plus ou de moins, posée sur l'écran
   * composé. Rien n'est repeint dans les blocs, quel que soit le nombre de lampes.
   */
  private respirer(o: { ox: number; oy: number; reelle: number }): void {
    const lampes = this.lampesVues();
    if (!lampes.length) return;
    const { gl, outils, temps } = this;
    const cle = 'lueur de mine';
    let image = this.textes.lire(cle, this.image);
    if (!image) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,226,158,1)');
      g.addColorStop(0.35, 'rgba(255,196,104,0.42)');
      g.addColorStop(1, 'rgba(255,170,70,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      this.textes.ecrire(cle, (image = outils.charger(c, 64, 64, 0)), 64 * 64 * 4, this.image);
    }
    const r = LUEUR_LAMPE * o.reelle;
    this.fluxTextes.vider();
    const places = lampes.map((l) => coller(this.fluxTextes, { x: o.ox + l.x * o.reelle, y: o.oy + l.y * o.reelle }, 1, 0, { x0: -r, y0: -r, x1: r, y1: r }, PLEIN));
    this.fluxTextes.envoyer();
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.utiliser(outils.image);
    gl.uniform4f(u.uCamera!, 2 / this.canvas.width, -2 / this.canvas.height, -1, 1);
    gl.uniform1i(u.uA!, 0);
    gl.uniform1i(u.uB!, 1);
    gl.uniform1i(u.uOmbres!, 2);
    gl.uniform2f(u.uGain!, 1, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image.tex);
    lampes.forEach((l, i) => {
      const force = 0.13 + 0.09 * Math.sin(temps * 6.3 + l.x * 5) + 0.06 * Math.sin(temps * 14.1 + l.y * 7);
      gl.uniform4f(u.uReglage!, 0, Math.max(0, force), 0, 0);
      this.dessiner(i * 6, 6, places[i]);
    });
  }

  /** Lumières de la montagne ouverte, au premier étage : la lanterne de ceux qui creusent, le jour au pied des échelles. */
  private lueurs: { de: unknown; liste: Lumiere[]; cle: string } = { de: null, liste: [], cle: '' };
  private lueursDeRoche(): { liste: Lumiere[]; cle: string } {
    const etage = this.fouille.vue?.etage;
    if (this.lueurs.de !== etage) {
      const liste = etage && this.monde ? lumieresRoche(this.monde.carte, etage.roche, [], { etage: etage.n, lampes: etage.lampes, puits: etage.puits }) : [];
      this.lueurs = { de: etage, liste, cle: liste.map((l) => `R${l.x},${l.y},${l.rayon}`).join() };
    }
    return this.lueurs;
  }

  /** Au premier étage, la roche est noire : les arbres et les rochers qu'elle porte n'y sont pas. */
  private horsRoche: { de: unknown; listes: WeakMap<readonly Sauvage[], readonly Sauvage[]> } = { de: null, listes: new WeakMap() };
  private sansRoche<B extends { sauvages: readonly Sauvage[] }>(m: Monde, b: B): B {
    const { vue, etage } = this.fouille;
    if (etage !== -1 || !vue) return b;
    if (this.horsRoche.de !== vue.roche) this.horsRoche = { de: vue.roche, listes: new WeakMap() };
    let l = this.horsRoche.listes.get(b.sauvages);
    if (!l) this.horsRoche.listes.set(b.sauvages, (l = b.sauvages.filter((s) => !enRoche(m.carte, vue, Math.floor(s.x), Math.floor(s.y)))));
    return l.length === b.sauvages.length ? b : { ...b, sauvages: l };
  }

  /** Fait avancer flammes et fumées : seul leur petit rectangle est repeint. */
  /** L'âne de la caravane, celui du marchand, et les oiseaux des champs : ils se posent, picorent, et s'envolent quand la récolte est gardée ou que quelqu'un approche. */
  private pilleurs(etat: EtatJeu): Bete[] {
    return [...this.oiseaux(etat), ...this.basseCour.betes(etat, this.temps, this.poulaillersOuverts, (b) => seTouchent(b, this.zone))];
  }
  private readonly basseCour = new BasseCour();
  /** Poulaillers et étables dont on a ôté le toit. */
  private poulaillersOuverts: ReadonlySet<string> = new Set();
  /** Ce que montre l'objet de ce qu'il garde ; un poulailler ouvert, les œufs de ses nids. */
  /** Ce que garde un meuble, et le palier suivant qui monte sur lui si on l'améliore. */
  private gardeVue(id: string): Garde | undefined {
    const [garde, travaux] = [this.recolte.gardes.get(id), this.vie.travaux.get(id)];
    return travaux ? { ...garde, travaux } : garde;
  }
  private stockVu(etat: EtatJeu, e: EtatJeu['exterieurs'][number]): Stocke | undefined {
    if (e.type !== 'poulailler' || !this.poulaillersOuverts.has(e.id)) return this.recolte.sortes.get(e.id);
    const enclos = etat.simulation?.elevage?.enclos.find((x) => Math.hypot(x.x - e.x, x.y - e.y) < 40);
    return { ouvert: 1, oeufs: Math.min(12, Math.floor(enclos?.attente.oeufs ?? 0)) };
  }
  private oiseaux(etat: EtatJeu): Bete[] {
    const chariot = this.vie.caravane && etat.exterieurs.find((e) => e.id === this.vie.caravane!.objetId);
    const res: Bete[] = chariot && !this.betes ? [aneDeCaravane(chariot, this.temps)] : [];
    res.push(...this.haltes.filter((h) => !h.reduite).map((h) => aneDuMarchand(h, this.temps)));
    for (const b of this.vie.bandes) {
      const graine = graineTexte(b.id);
      const nombre = Math.max(3, Math.min(9, Math.round(b.ou.length / 14) + 3));
      // Quelqu'un tout près d'eux : toute la bande part, et ne revient qu'une fois le calme retrouvé.
      const milieu = Array.from({ length: nombre }, (_, i) => positionPilleur(b.ou, graine, i, this.temps, { espece: 'corneille' }));
      if (b.parti === null && this.passants.some((g) => milieu.some((o) => Math.hypot(o.x - g.x, o.y - g.y) < 3))) b.effroi = this.temps;
      const fuite = b.effroi === undefined ? 0 : this.temps - b.effroi < 6 ? Math.min(1, (this.temps - (b.debutEffroi ??= this.temps)) / DUREE_VOL) : 0;
      if (b.effroi !== undefined && this.temps - b.effroi >= 6) Object.assign(b, { effroi: undefined, debutEffroi: undefined, arrive: this.temps });
      const envol = b.parti === null ? fuite : Math.min(1, (this.temps - b.parti) / DUREE_VOL);
      const arrivee = Math.max(0, Math.min(1, (this.temps - b.arrive) / DUREE_VOL));
      if (envol >= 1 || arrivee <= 0) continue;
      const { longueur } = PILLEURS.corneille;
      for (let i = 0; i < nombre; i++) {
        const ou = positionPilleur(b.ou, graine, i, this.temps, { espece: 'corneille', quoi: b.quoi, envol, arrivee });
        if (!estDecouvert(etat, ou.x, ou.y)) continue;
        res.push({ cle: `pilleur/${b.id}#${i}`, ou, longueur, hauteur: longueur * 0.4, marcheur: false, couche: b.quoi === 'mure' || ou.pose.altitude > 0.6 ? 'air' : 'sol', peindre: (ctx, pose, jour) => dessinerPilleur(ctx, 'corneille', pose, jour, graine + i * 7) });
      }
    }
    return res;
  }

  /** Quelle bête est chaque groupe déjà vu : une maison bâtie près de lui peut le changer. */
  private especes: { maisons: unknown; carte: unknown; par: Map<string, Gibier | null> } = { maisons: null, carte: null, par: new Map() };
  /** Parties de chasse déjà vues finir : la suivante fait fuir tout ce qui est autour. */
  private essaisVus: { graine: number; n: number } | null = null;
  /** Ce dont les bêtes sauvages ont peur en ce moment. */
  private peurs(etat: EtatJeu, m: Monde): ContexteFuite {
    const c = scenesDeChasse(etat);
    const graine = etat.carte!.graine;
    const avant = this.essaisVus;
    this.essaisVus = { graine, n: c?.essais ?? 0 };
    const tir = c?.fin && avant?.graine === graine && c.essais > avant.n ? c.fin : null;
    // Celui qui guette un groupe ne l'effraie pas : il est venu pour cela, à pas de loup.
    const guetteurs = new Map((c?.sorties ?? []).map((s) => [s.groupe, new Set(s.gens)] as const));
    const { carte } = m;
    return {
      tir,
      gens: (id): readonly Passager[] => { const g = guetteurs.get(id); return g ? this.passants.filter((p) => !g.has(p.id)) : this.passants; },
      sol: (x, y) => x > 2 && y > 2 && x < carte.cote - 2 && y < carte.cote - 2 && constructible(carte, x, y),
    };
  }
  /** Le groupe de gibier sous ce point, tel qu'on le voit : `AnimalSauvage.id`. */
  gibierSous(p: { x: number; y: number }, tolerance: number): string | null {
    return this.monde && !this.etageVise && this.monde.loin < 1 ? this.monde.animaux.gibierSous(p, tolerance) : null;
  }

  gibierVu(etat: EtatJeu, groupeId: string): readonly { x: number; y: number; r: number }[] {
    const vus = this.monde?.animaux.gibierVu(groupeId) ?? [];
    if (vus.length || !this.monde) return vus;
    // Hors de l'écran : on sait quand même où elles en sont de leur promenade.
    const g = groupeDe(etat, groupeId);
    if (!g) return [];
    const aspect = aspectGibier(g.animal, g.gibier);
    const e = this.monde.animaux.ecartDe(groupeId, this.temps);
    return Array.from({ length: g.nombre }, (_, k) => { const p = positionAnimal(g.animal, k, this.temps, aspect.fiche); return { x: p.x + e.x, y: p.y + e.y, r: aspect.longueur * 0.62 }; });
  }

  private animer(etat: EtatJeu, env: Env, t: number): void {
    this.vivant = false;
    const { monde } = this;
    const posees = this.repos && t - this.animeA < CADENCE_REPOS.vivant - 8;
    if (!posees) this.animeA = t;
    if (monde) {
      const zones = monde.animaux.avancer(this.scene!.animaux, (x, y) => estDecouvert(etat, x, y), this.zone, this.cam.echelle, this.ratio, this.temps, t, { ...env, ombre: this.soleil }, monde.dominante, this.cadence.blocs < 4 && !this.repos, this.etageVise ? undefined : () => this.pilleurs(etat), this.etageVise ? undefined : () => this.peurs(etat, monde));
      for (const z of zones ?? []) for (const j of [this.jeu, this.prochain, this.passe?.jeu]) j?.salir(z, true);
      this.vivant = monde.animaux.nombre > 0;
    }
    // Une carte graphique à la peine garde des feux vivants, mais les anime moins souvent, et chacun son tour.
    const allure = this.cadence.blocs < 4 ? 0.55 : 1;
    if (this.lampesVues().length) this.vivant = true;
    let rang = 0;
    for (const c of this.scene!.collages) {
      const f = c.film;
      if (!f || !seTouchent(c.zone, this.zone)) continue;
      this.vivant = true;
      // Quelqu'un marche dans une vue au repos : les flammes gardent leur propre rythme, elles.
      if (posees) continue;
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
      this.passe?.jeu.salir(c.zone, true);
    }
  }

  // ---------------------------------------------------------------- Peinture des blocs

  private utiliser(p: Programme): Programme['u'] {
    this.gl.useProgram(p.p);
    return p.u;
  }

  /** `place` : ce que cela couvre (px de canevas, depuis le haut), pour ne pas le redessiner dans des rectangles qu'il ne touche pas. */
  private dessiner(premier: number, n: number, place?: Boite): void {
    const { gl, coins } = this;
    if (!coins) {
      gl.drawArrays(gl.TRIANGLES, premier, n);
      this.appels++;
      return;
    }
    // Seuls quelques rectangles de l'écran sont à refaire. Ce qui y tient tout entier se dessine d'un coup ; le reste, rogné à chacun.
    const H = this.canvas.height;
    const part = place ? this.partRefaite(place) : 1;
    if (!part) return;
    if (part === 2) {
      gl.scissor(0, 0, this.canvas.width, H);
      gl.drawArrays(gl.TRIANGLES, premier, n);
      this.appels++;
      return;
    }
    for (const c of coins) {
      if (place && (place.x1 <= c.x || place.x0 >= c.x + c.l || place.y1 <= H - c.y - c.h || place.y0 >= H - c.y)) continue;
      gl.scissor(c.x, c.y, c.l, c.h);
      gl.drawArrays(gl.TRIANGLES, premier, n);
      this.appels++;
    }
  }

  /** Les carreaux de l'écran à refaire (rangées depuis le bas) : ceux dont `coins` est fait. */
  private carreaux: { nx: number; pleines: Uint8Array } = { nx: 0, pleines: new Uint8Array(0) };
  /** Cette place (px de canevas, depuis le haut) est-elle à refaire : 0, pas du tout ; 1, en partie ; 2, entièrement ? */
  private partRefaite(z: Boite): 0 | 1 | 2 {
    const { nx, pleines } = this.carreaux;
    const { width: L, height: H } = this.canvas;
    const [x0, x1, y0, y1] = [Math.max(0, z.x0), Math.min(L, z.x1), Math.max(0, H - z.y1), Math.min(H, H - z.y0)];
    if (x1 <= x0 || y1 <= y0) return 0;
    let [oui, non] = [false, false];
    for (let j = Math.floor(y0 / CARREAU_GENS); j * CARREAU_GENS < y1; j++) for (let i = Math.floor(x0 / CARREAU_GENS); i * CARREAU_GENS < x1; i++) {
      if (pleines[j * nx + i]) oui = true;
      else non = true;
      if (oui && non) return 1;
    }
    return oui ? 2 : 0;
  }

  /** Repères posés dans la file de la carte graphique : elle les atteint quand elle a fini ce qui précède. */
  private reperes: WebGLSync[] = [];
  /**
   * La carte graphique a-t-elle encore une image de retard ? Lui confier d'autres blocs ne ferait que remplir sa file : l'écran
   * se figerait au moment de montrer le résultat.
   */
  private get gpuEnRetard(): boolean {
    const { gl } = this;
    while (this.reperes.length && gl.getSyncParameter(this.reperes[0]!, gl.SYNC_STATUS) !== gl.UNSIGNALED) gl.deleteSync(this.reperes.shift()!);
    return this.reperes.length > 0;
  }
  private poserRepere(): void {
    const r = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (r) this.reperes.push(r);
    this.gl.flush();
  }

  /** Choisit les blocs à peindre pendant cette image, les plus utiles d'abord, sans dépasser la cadence. */
  private peindreBlocs(t: number): void {
    const jeu = this.jeu!;
    const s = this.scene!;
    const { monde } = this;
    this.aFinir = this.aFinirIci = false;
    if (!s.solPret) return;
    // Hors d'un geste, rien ne presse au point de figer l'écran : on laisse la carte graphique finir.
    if (monde && this.gpuEnRetard && (this.lot || this.enCoulisse || t - this.activite >= CALME)) {
      this.aFinir = this.aFinirIci = true;
      return;
    }
    // On arrive : peindre un contenu qui change encore à chaque livraison ne servirait qu'à occuper la machine.
    if (monde?.arrivee && this.enCoulisse && monde.attenteDepuis !== null && t - this.jeuA < PATIENCE / 2) {
      this.aFinir = this.aFinirIci = true;
      return;
    }
    // Un autre étage se prépare : tant que ses tuiles arrivent, le peindre serait à refaire. On laisse la machine aux ouvriers.
    if (this.changement && this.manque && t - this.changement.a < PATIENCE_ETAGE.net) {
      this.aFinir = true;
      return;
    }
    this.preparerTampons();
    /** Vue fixe et rien de pressé : le travail s'étale, aucune image ne s'allonge. */
    const calme = !!monde && !this.sautSoleil && !this.enCoulisse && t - this.activite >= CALME;
    if (this.lot) {
      this.avancerLot();
      if (this.lot) {
        this.aFinir = this.aFinirIci = true;
        // La carte glisse : les blocs qui entrent à l'écran n'attendent pas la fin de la retouche.
        if (!monde || t - this.activite >= CALME) return;
      } else if (calme) {
        // Cette image a eu sa part ; ce qui s'est ajouté entre-temps passera à la suivante.
        this.aFinir = this.aFinirIci = true;
        return;
      }
    }
    // L'heure a sauté : le passage d'ombres repeint déjà tout l'écran, contenu neuf compris. Une retouche de plus ne ferait que le retarder.
    if (monde && this.sautSoleil && !this.lot && !this.enCoulisse && t - this.sautA < ATTENTE_SAUT && this.complet(jeu, this.zone)) {
      this.aFinir = this.aFinirIci = true;
      return;
    }
    const enLot = !!this.lot;
    // Sans retouche en coulisse, les lumières de la nouvelle scène valent tout de suite.
    const urgents = this.contenuChange && !enLot ? this.urgentsVisibles() : [];
    if (!enLot) this.contenuChange = false;
    if (urgents.length > this.cadence.blocs * 1.5 && this.eclairee !== s) {
      this.lot = { jeu, reste: urgents, faits: [], images: 0 };
      this.avancerLot();
      this.aFinir = this.aFinirIci = true;
      return;
    }
    for (const { j, bloc } of urgents) if (j !== jeu) this.peindreBloc(j, bloc);
    if (!enLot && !this.changement) this.poserLumieres(s);
    const { zone, limite, soleil } = this;
    // Ce que la brume montrée cache encore ne retient pas un bloc : le marcheur en découvre sans cesse un peu plus loin.
    const voile = monde && (monde.brume.suivante?.masque ?? monde.brume.montree);
    const trous = voile ? s.trous.filter((q) => !monde.pavage.cachee(voile, q)) : s.trous;
    const file: { j: Jeu; b: Bloc | null; i: number; k: number; urgent: boolean; prio: number }[] = [];
    const examiner = (j: Jeu, z: Boite, base: number): void => {
      const cx = (zone.x0 + zone.x1) / 2 / j.cote - 0.5;
      const cy = (zone.y0 + zone.y1) / 2 / j.cote - 0.5;
      for (const { i, j: k } of j.cases(z, limite)) {
        const b = j.lire(i, k) ?? null;
        if (b) b.vu = this.image;
        if (enLot && b?.peint) continue;
        if (monde && !b?.peint) {
          // Pas de bloc sans son sol, ni à cheval sur le bord de la scène.
          const e = j.emprise({ i, j: k });
          // Un trou hors de l'écran, lui, peut attendre : sa tuile, en arrivant, fera repeindre ce coin.
          if (!dansBoite(e, s.zone) || trousSous(trous, e, zone)) continue;
        }
        const retard = b?.peint ? retardSoleil(b.soleil, soleil, j.px) : 0;
        const distance = Math.hypot(i - cx, k - cy) * 0.01;
        if (!b?.peint) file.push({ j, b, i, k, urgent: false, prio: base + distance });
        else if (b.sale) file.push({ j, b, i, k, urgent: b.urgent, prio: base + 1 + distance });
        else if (retard > (j === this.ensemble ? 6 : 0.6) || b.gain !== s.gain) {
          file.push({ j, b, i, k, urgent: false, prio: base + 2 + 1 / (1 + retard) });
        }
      }
    };
    examiner(jeu, zone, 1);
    const visibles = file.length;
    // La carte d'ensemble passe devant tant qu'elle n'existe pas. Ensuite, derrière tout pendant un geste ; au calme, avant
    // les ombres que l'heure fait avancer : sinon son tour ne vient jamais, et un recul montre un terrain sans ses maisons.
    if (!monde) examiner(this.ensemble, limite, !this.ensemble.blocs.size ? 0 : this.remuant ? 10 : 1.5);
    if (this.prochain) examiner(this.prochain, zone, 0.4);
    this.aFinir = this.aFinirIci = enLot || file.length > 0;
    // Une marge autour de l'écran, au calme. Le soir, elle serait dépassée avant de servir : on attend que les ombres ralentissent.
    const marge = !visibles && t - this.zoomA > CALME && file.length < 3 && !this.passe && t - this.passeA > SOLEIL_LENT;
    if (marge) {
      const m = jeu.cote * 0.9;
      examiner(jeu, { x0: Math.max(s.zone.x0, zone.x0 - m), y0: Math.max(s.zone.y0, zone.y0 - m), x1: Math.min(s.zone.x1, zone.x1 + m), y1: Math.min(s.zone.y1, zone.y1 + m) }, 20);
    }
    if (!file.length) {
      this.devoiler(t);
      if (!monde) {
        this.rendreJeu(this.ancien);
        this.ancien = null;
      }
      return;
    }
    file.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.prio - b.prio);
    const coulisse = this.enCoulisse;
    if (calme && !enLot) {
      // Beaucoup à refaire d'un seul contenu : en coulisse, quelques blocs par image, puis tout d'un coup.
      const reste = file.flatMap((f) => (f.urgent && f.j === jeu && f.b?.peint ? [{ j: jeu, bloc: f.b }] : []));
      if (reste.reduce((q, { bloc }) => { const e = this.effortDe(jeu, bloc); return e < 0.5 ? q : q + e; }, 0) > BLOCS_CALME) {
        this.lot = { jeu, reste, faits: [], images: 0 };
        this.avancerLot();
        this.aFinir = this.aFinirIci = true;
        return;
      }
    }
    const max = calme && file.every((f) => f.b?.peint) ? Math.min(BLOCS_CALME, this.cadence.blocs) : marge && t - this.activite >= CALME ? 2 : coulisse && t - this.activite >= CALME ? Math.max(3, this.cadence.blocs) : this.cadence.blocs;
    let effort = 0;
    for (const f of file) {
      if ((!f.urgent || coulisse) && effort >= max) break;
      let { b } = f;
      if (!b) {
        const vu = !!monde && !coulisse && f.j === jeu && f.prio < 20;
        b = { i: f.i, j: f.k, ne: vu ? Infinity : t, s: this.reserve.prendre(), peint: false, sale: null, urgent: false, soleil, gain: s.gain, vu: this.image };
        f.j.blocs.set(Jeu.cle(f.i, f.k), b);
        if (vu) this.caches.push(b);
        if (this.caches.length === 1) this.cachesA = t;
      }
      effort += this.peindreBloc(f.j, b);
    }
    this.peints = Math.ceil(effort);
    this.aFinir = enLot || file.some(({ j, i, k }) => {
      const b = j.lire(i, k);
      return !b?.peint || !!b.sale;
    });
    this.aFinirIci = enLot || file.some(({ j, i, k, prio }) => {
      const b = j.lire(i, k);
      return prio < 20 && (!b?.peint || !!b.sale);
    });
    if (this.caches.length && (coulisse || t - this.cachesA > PATIENCE_BLOCS || !file.some(({ j, i, k, prio }) => prio < 20 && !j.lire(i, k)?.peint))) this.devoiler(t);
    if (!monde && !jeu.cases(zone, limite).some((c) => !jeu.lire(c.i, c.j)?.peint)) {
      this.rendreJeu(this.ancien);
      this.ancien = null;
    }
  }

  /** Les gens, et leurs pas dans la neige. Sur la carte seulement. */
  private foule: Foule | null = null;
  private empreintes: Empreintes | null = null;
  private passants: readonly Passant[] = [];
  /** Copies des morceaux de blocs où se trouve quelqu'un, le temps d'une image. */
  private doubles: { j: Jeu; b: Bloc; x: number; y: number; r: Boite }[] = [];
  /** L'âne et le cheval vivent leur vie (`attelage`) : la caravane se montre sans le sien. */
  private betes = false;
  private graineChariot = 5;
  private animeA = -Infinity;
  private tracesA = -Infinity;

  private decouvert: Masque | undefined;
  /** Ce que la brume a découvert depuis la dernière scène (m). */
  private levee: Boite | null = null;

  /** À part, pour que les essais puissent peupler l'écran. */
  /** Toits et caravane près des bêtes à l'attache : ils les cacheraient. */
  private cachesPres(etat: EtatJeu, betes: readonly Vec[]): Vec[][] {
    const pres = (p: Vec, r: number): boolean => betes.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < r);
    const chariot = this.vie.caravane && etat.exterieurs.find((e) => e.id === this.vie.caravane!.objetId);
    const b = chariot && pres(chariot, 8) ? boiteChariot(chariot.angle) : null;
    return [
      ...(b ? [[[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(([x, y]) => ({ x: chariot!.x + x!, y: chariot!.y + y! }))] : []),
      ...etat.maisons.filter((m) => pres(m, 25)).flatMap((m) => this.toitMonde(m).map((c) => [...c])),
    ];
  }
  private lireGens(etat: EtatJeu, _temps: number): readonly Passant[] {
    return coucher(etat, gens(etat));
  }
  /**
   * Tant qu'une maison en travaux n'a pas de toit, on y est dehors : qui bâtit à cheval sur un mur passe devant la poutre qu'il pose, au
   * lieu de disparaître dessous. Et sa lueur baisse : posée sur les pierres et la tranchée, elle les effacerait à moitié.
   */
  private surLesChantiers(etat: EtatJeu, gens: readonly Passant[]): readonly Passant[] {
    const ouverts = [...this.vie.maisons].flatMap(([id, c]) => (c.couverte ? [] : etat.maisons.filter((m) => m.id === id)));
    if (!ouverts.length && !gens.some((g) => g.perche)) return gens;
    return gens.map((g) => {
      if (g.perche) return { ...g, lieu: 'dehors' as const, chute: this.chuteDe(etat, g) };
      const dans = ouverts.some((m) => m.id === g.maisonId);
      if (!dans && !ouverts.some((m) => { const b = boiteMaison(m); return g.x > b.x0 - 0.8 && g.x < b.x1 + 0.8 && g.y > b.y0 - 0.8 && g.y < b.y1 + 0.8; })) return g;
      // Sous les chevrons ou le chaume qu'on pose, le joueur se devine, comme sous un arbre.
      const dessous = ouverts.some((m) => this.vie.maisons.get(m.id)!.dessin.charpente > 0.05 && this.toitMonde(m).some((c) => contient(c, g)));
      return { ...g, chantier: true, ...(dessous && { dessous }), ...(dans && { lieu: 'dehors' as const, maisonId: undefined }) };
    });
  }
  /**
   * Son ombre tombe jusqu'au sol de la pièce tant que rien ne couvre la charpente ; sur un pan déjà couvert, moins loin, mais toujours
   * détachée de lui. Sur l'échelle ou l'échafaudage, jusqu'au sol, sauf si c'est la maison qui la reçoit.
   */
  private chuteDe(etat: EtatJeu, g: Passant): number {
    if (!g.hauteur) return 0;
    // Le soir, au plus à deux pas de lui : plus loin, on ne saurait plus à qui elle est.
    const h = Math.min(g.hauteur, OMBRE_MAX.personne / (Math.hypot(this.soleil.dx, this.soleil.dy) + 1e-6));
    if (g.perche === 'toit') {
      const chez = etat.maisons.find((m) => this.vie.maisons.has(m.id) && contientBoite(boiteMaison(m), g));
      return h * (chez && this.vie.maisons.get(chez.id)!.dessin.toit < 0.5 ? 1 : 0.5);
    }
    const p = { x: g.x + this.soleil.dx * h, y: g.y + this.soleil.dy * h };
    return etat.maisons.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < 40 && this.toitMonde(m).some((c) => contient(c, p))) ? 0 : h;
  }
  private readonly recolte = new Recolte();
  private readonly vie = new Vie();
  /** Canaux, carrières et mines. */
  private readonly fouille = new Fouille();
  private sauvages: { liste: NonNullable<EtatJeu['carte']>['sauvages']; carte: EtatJeu } | null = null;
  /** Sauvages et objets plantés dont un dessin de travail (arbre entaillé, couché) tient la place. */
  private readonly remplaces = new Set<string>();
  /** Arbres abattus, souches, tas, réserves : on ne refait que la place de ce qui a changé. */
  private suivreRecolte(etat: EtatJeu, t: number): void {
    const { carte } = etat;
    const zones = [...this.recolte.suivre(etat, t), ...this.vie.suivre(etat, t, this.temps)];
    const { sauvages } = this;
    if (sauvages && carte && sauvages.liste !== carte.sauvages) zones.push(...sauvagesChanges(sauvages.carte, etat));
    if (sauvages?.liste !== carte?.sauvages) this.sauvages = carte ? { liste: carte.sauvages, carte: etat } : null;
    for (const z of zones) this.levee = unir2(this.levee, z);
    if (zones.length) this.aRefaire = true;
  }

  /**
   * Programmes qui ne servent que plus tard (nuit, brume, gens, quadrillage…). Une carte graphique ne les prépare vraiment qu'à leur
   * premier dessin : à la tombée du soir, sept d'un coup figeaient l'écran un quart de seconde. Chacun dessine donc une fois, un
   * par image, dès l'ouverture, avec les réglages qu'il aura. Ce qu'ils laissent à l'écran est aussitôt recouvert.
   */
  private rodage: (() => void)[] | null = null;
  private preparerRodage(): (() => void)[] {
    const { gl, outils } = this;
    const [images, guides, grilles, lampes, silhouettes, gens] = [new Flux(gl, FLOTTANTS_IMAGE, [4]), new Flux(gl, FLOTTANTS_GUIDE, [4, 3, 4]), new Flux(gl, 4, [4]), new Flux(gl, FLOTTANTS_LUMIERE, ATTRIBUTS_LUMIERE), new Flux(gl, 7, [4, 3]), new Flux(gl, FLOTTANTS_GENS, ATTRIBUTS_GENS)];
    for (const [x, y] of [[-1, -1], [3, -1], [-1, 3]] as const) gens.ajouter(x, y, 0, 0, 0, ...SANS_DEVANT);
    images.ajouter(-1, -1, 0, 0, 3, -1, 1, 0, -1, 3, 0, 1);
    grilles.ajouter(-1, -1, 0, 0, 3, -1, 1, 0, -1, 3, 0, 1);
    silhouettes.ajouter(-1, -1, 0, 0, 0, 1, 1, 3, -1, 1, 0, 0, 1, 1, -1, 3, 0, 1, 0, 1, 1);
    for (const [x, y] of [[0, 0], [9, 0], [0, 9]] as const) guides.ajouter(x, y, 0, 0, 0, 1, 0, 1, 1, 1, 1);
    ecrireLumiere(lampes, { l: { x: 0, y: 0, rayon: 1, couleur: '#fff', intensite: 1 }, part: 1 }, 0);
    for (const f of [images, guides, grilles, lampes, silhouettes, gens]) f.envoyer();
    const textures = (): void => {
      for (const n of [2, 1, 0]) {
        gl.activeTexture(gl.TEXTURE0 + n);
        gl.bindTexture(gl.TEXTURE_2D, this.uni('#ffffff').tex);
      }
    };
    /** Un seul pixel, sur la même sorte de surface qu'en vrai. */
    const ecran = (): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, 1, 1);
    };
    const dessiner = (p: Programme, f: Flux, regler: (u: Programme['u']) => void): void => {
      textures();
      const u = this.utiliser(p);
      if (u.uCamera) gl.uniform4f(u.uCamera, 1, 1, 0, 0);
      if (u.uA) gl.uniform1i(u.uA, 0);
      if (u.uB) gl.uniform1i(u.uB, 1);
      regler(u);
      gl.bindVertexArray(f.vao);
      gl.drawArrays(gl.TRIANGLES, 0, f.sommets);
      gl.disable(gl.SCISSOR_TEST);
      gl.colorMask(true, true, true, true);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };
    const lampe = (passe: Passe, melange: () => void, surEcran = false) => (): void => {
      if (surEcran) ecran();
      else outils.viser(outils.surfaces.lumiere, 32, 16);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      melange();
      dessiner(outils.lumiere[passe], lampes, (u) => {
        gl.uniform1f(u.uPx!, 8);
        gl.uniform1f(u.uNuit!, 1);
        if (u['uFlammes[0]']) gl.uniform4fv(u['uFlammes[0]'], this.flammes);
      });
    };
    const poserEcran = (mode: 'sombre' | 'eclaire', fondu: boolean) => (): void => {
      ecran();
      if (fondu) {
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, 0.5);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      } else gl.disable(gl.BLEND);
      dessiner(outils.ecran[mode], images, (u) => {
        gl.uniform3f(u.uFond!, 0, 0, 0);
        gl.uniform1f(u.uGain!, 1);
        if (u.uLumiere) gl.uniform1i(u.uLumiere, 1);
        if (u.uCarte) gl.uniform4f(u.uCarte, 1, 1, 0, 0);
      });
    };
    const ombre = (p: Programme, f: Flux, regler: (u: Programme['u']) => void) => (): void => {
      outils.viser(outils.surfaces.ombres, BLOC / 2, BLOC / 2);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      dessiner(p, f, regler);
    };
    const parDessus = (p: Programme, f: Flux, regler: (u: Programme['u']) => void = () => {}) => (): void => {
      ecran();
      dessiner(p, f, regler);
    };
    return [
      lampe('lumiere', () => { gl.colorMask(true, true, true, false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }),
      lampe('voileRouge', () => { gl.colorMask(false, false, false, true); gl.blendFunc(gl.ONE, gl.ONE); }),
      lampe('paleurPlus', () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)),
      lampe('paleurMoins', () => { gl.colorMask(true, true, false, false); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); }),
      lampe('voileVertBleu', () => { gl.colorMask(false, false, true, true); gl.blendFunc(gl.ONE, gl.ONE); }),
      lampe('coeur', () => gl.blendFunc(gl.ONE, gl.ONE), true),
      poserEcran('sombre', false), poserEcran('eclaire', false), poserEcran('sombre', true), poserEcran('eclaire', true),
      ombre(outils.silhouette, silhouettes, (u) => { gl.uniform4f(u.uCanal!, 1, 1, 0, 1); gl.uniform1f(u.uMelange!, 0); }),
      ...(['ombre', 'jour', 'sombre', 'eclaire'] as const).map((m) => parDessus(outils.gens[m], gens, (u) => {
        gl.uniform1i(u.uDevant!, 2);
        gl.uniform1i(u.uCarreaux!, 3);
        gl.uniform1i(u.uRogne!, 0);
        if (u.uGain) gl.uniform1f(u.uGain, 1);
        if (u.uLumiere) gl.uniform1i(u.uLumiere, 1);
        if (u.uCarte) gl.uniform4f(u.uCarte, 1, 1, 0, 0);
      })),
      ombre(outils.tampon, images, (u) => gl.uniform4f(u.uCouleur!, 1, 0, 0, 1)),
      parDessus(outils.voile, images, (u) => {
        gl.uniform3f(u.uAmbiance!, 1, 1, 1);
        gl.uniform1f(u.uPart!, 1);
      }),
      parDessus(outils.guide, guides, (u) => { gl.uniform2f(u.uTaille!, this.canvas.width, this.canvas.height); gl.uniform1f(u.uRatio!, 1); }),
      parDessus(outils.grille, grilles, (u) => { gl.uniform1f(u.uPas!, 1); gl.uniform1f(u.uPx!, 1); gl.uniform1f(u.uRatio!, 1); }),
      parDessus(outils.image, images, (u) => { gl.uniform1i(u.uOmbres!, 2); gl.uniform2f(u.uGain!, 1, 1); gl.uniform4f(u.uReglage!, 0, 1, 0, 0); }),
      () => { for (const f of [images, guides, grilles, lampes, silhouettes, gens]) { gl.deleteBuffer(f.tampon); gl.deleteVertexArray(f.vao); } },
    ];
  }

  /** Lit où sont les gens. Avant de décider s'il faut redessiner : une vue fixe se réveille quand quelqu'un y marche. */
  private suivreGens(etat: EtatJeu, camera: Camera, tempsS: number): void {
    const { monde } = this;
    if (!monde || !etat.simulation) {
      if (this.foule?.vus.length) this.foule.suivre([], this.zone, 1, 1, 0, 0, 0, this.soleil, () => true);
      this.passants = [];
      this.haltes = [];
      return;
    }
    const lus = this.lireGens(etat, tempsS);
    const { gens: vus, fils } = lancer(lus, etat.simulation.peche ? lignesTendues(etat) : [], tempsS);
    this.passants = this.surLesEchelles(etat, this.surLesChantiers(etat, vus));
    // Null tant que le réglage est éteint : l'âne reste alors celui de la caravane.
    // Tant que l'écran montre l'étage d'avant, ce sont ses gens que l'on voit.
    const vu = this.fouille.etage === null && !this.changement ? null : this.etageMontre;
    const train = etat.simulation.attelage ? attelage(etat, lus as unknown as Gens[]) : null;
    if ((train !== null) !== this.betes) [this.betes, this.aRefaire] = [train !== null, true];
    const caravane = etat.simulation.caravane;
    this.graineChariot = (caravane && etat.exterieurs.find((e) => e.id === caravane.objetId)?.graine) ?? this.graineChariot;
    const figures = [...(train ? figuresAttelage(train, this.graineChariot, tempsS, monde.dominante, this.cachesPres(etat, train.betes), this.passants) : []), ...this.vie.appuis, ...fils, ...charrettesDesFamilles(etat).flatMap((c) => figuresCharretteFamille(c, tempsS, monde.dominante))].filter((q) => estDecouvert(etat, q.x, q.y) && (!this.fouille.allumee || !this.fouille.cache(q, vu)));
    this.foule ??= new Foule(this.outils);
    const avant = this.foule.tenus;
    const zone = zoneVisible(camera, this.largeur, this.hauteur);
    this.foule.suivre(monde.loin >= 1 ? [] : this.passants, zone, camera.echelle, this.ratio, tempsS, this.etageMontre < -1 ? 0 : envDuJeu(etat.horloge.heure).nuit, monde.dominante.climat.neige, this.changement?.soleil ?? this.soleil,
      // Sous leur toile, on ne les voit pas.
      (g) => !!g.abri?.startsWith('famille-') || (g.lieu !== 'dehors' && g.maisonId !== undefined && (this.toits.get(g.maisonId)?.t ?? 1) >= 0.997) || ((g.lieu === 'dehors' || this.etageMontre < 0) && this.fouille.cache(g, vu)),
      (g) => Math.max(monde.foret.couverture(g.x, g.y), this.sousFeuillage(g)), (g) => this.ombrageVu(g),
      monde.loin >= 1 ? [] : figures, figures.length ? envDuJeu(12, { climat: monde.dominante.climat }) : null);
    // Caché par un toit fermé, le joueur y laisse un fanion : on sait dans quelle maison il est, pas où.
    const lui = this.passants.find((g) => g.personne.joueur);
    const sous = lui && this.etageMontre > -1 && lui.lieu !== 'dehors' && lui.maisonId !== undefined && (this.toits.get(lui.maisonId)?.t ?? 1) >= 0.997 ? lui.maisonId : null;
    if (sous !== this.fanion) {
      this.fanion = sous;
      this.aRefaire = true;
    }
    const haltes = this.passants.flatMap((g) => { const h = g.halte ?? g.halteReduite; return h ? [{ id: g.id, x: h.x, y: h.y, ...(!g.halte && { reduite: true }) }] : []; });
    if (haltes.map((h) => `${h.id}${h.x},${h.y}${h.reduite ?? ''}`).join() !== this.haltes.map((h) => `${h.id}${h.x},${h.y}${h.reduite ?? ''}`).join()) {
      this.haltes = haltes;
      this.aRefaire = true;
    }
    // Faim, froid, sommeil, fatigue : un signe au-dessus de la tête ; sous un toit fermé, au-dessus du fanion.
    this.signes = this.passants.flatMap((g): Signe[] => {
      const signe = signeMontre(g);
      if (!signe) return [];
      if (this.foule!.vus.some((v) => v.id === g.id)) return [{ ...signe, p: { x: g.x, y: g.y }, chez: null }];
      const plan = g === lui && sous !== null ? etat.maisons.find((m) => m.id === sous) : undefined;
      return plan ? [{ ...signe, p: faiteDe(plan, () => this.toitMonde(plan)), chez: sous }] : [];
    });
    const cle = this.signes.map((q) => q.besoin + q.grave).join();
    if (cle !== this.cleSignes) {
      this.cleSignes = cle;
      this.aRefaire = true;
    }
    // Quelqu'un prend ou lâche un portail : son battant bouge.
    if (this.foule.tenus !== avant) this.aRefaire = true;
  }

  /** Ce qu'on voit des blocs a changé depuis la dernière image : tout l'écran est à recomposer. */
  private blocsMontres = true;
  /** Morceaux de blocs repeints depuis la dernière image : bêtes, flammes, retouches. */
  private zonesMontrees: Boite[] = [];
  /** Dernière image composée en entier, encore à l'écran ; null si on ne peut pas s'appuyer dessus. */
  private compose: { l: number; h: number; cx: number; cy: number; e: number; env: Env; temps: number } | null = null;
  private entierA = -Infinity;
  /** Dernier vacillement des lumières, et s'il a lieu dans cette image : seules les places qu'elles éclairent sont alors recomposées. */
  private flammesA = -Infinity;
  private flammesNeuves = false;
  private signes: Signe[] = [];
  /** Étal du marchand ambulant : sa toile et sa charrette sont des dessins comme les autres, son âne est une bête. */
  private haltes: readonly Halte[] = [];
  private cleSignes = '';
  /** Place d'un signe à l'écran : son milieu, à partir du point du monde qu'il accompagne (px CSS). */
  private hauteurSigne(q: Signe): number {
    return q.chez === null ? Math.max(15, 0.85 * this.cam.echelle) + SIGNE : hauteurFanion(this.cam.echelle) * 1.12 + SIGNE;
  }
  private placesSignes(camera: Camera): Boite[] {
    const e = camera.echelle;
    return this.signes.map((q) => {
      const y = q.p.y - this.hauteurSigne(q) / e;
      const r = (SIGNE + 3) / e;
      return { x0: q.p.x - r, y0: y - r, x1: q.p.x + r, y1: y + r + 4 / e };
    });
  }
  /** Maison dont le toit fermé cache le joueur. */
  private fanion: string | null = null;
  private gensSeuls = false;
  /** Les gens tels que la dernière image les montre, et la place de leurs signes. */
  private gensPoses: ReadonlyMap<string, Foule['vus'][number]> = new Map();
  private placesPosees: Boite[] = [];
  /** Les signes qui ont bougé, paru ou disparu : leur place d'avant et celle de maintenant. */
  private signesChanges(camera: Camera): Boite[] {
    const cle = (b: Boite): string => `${b.x0}/${b.y0}`;
    const neufs = this.placesSignes(camera);
    const [avant, apres] = [this.placesPosees, neufs].map((l) => new Set(l.map(cle)));
    return [...this.placesPosees.filter((b) => !apres!.has(cle(b))), ...neufs.filter((b) => !avant!.has(cle(b)))];
  }
  /** Où quelqu'un a bougé, changé de geste, paru ou disparu : sa place d'avant et celle de maintenant. Qui n'a pas changé d'un pixel garde les siens à l'écran. */
  private placesChangees(vus: Foule['vus']): Boite[] {
    const res: Boite[] = [];
    let restes = 0;
    for (const v of vus) {
      const a = this.gensPoses.get(v.id);
      if (a) restes++;
      if (a && memeAllure(a, v)) continue;
      res.push(v.zone);
      if (a) res.push(a.zone);
    }
    if (restes < this.gensPoses.size) {
      const la = new Set(vus.map((v) => v.id));
      for (const [id, a] of this.gensPoses) if (!la.has(id)) res.push(a.zone);
    }
    return res;
  }
  /** Des rectangles de l'écran (px, depuis le bas), en mètres du monde. */
  private versMonde(coins: readonly Coin[], c: Camera): Boite[] {
    const k = c.echelle * this.ratio;
    const [x0, y0] = [c.cx - this.canvas.width / 2 / k, c.cy + this.canvas.height / 2 / k];
    return coins.map((q) => ({ x0: x0 + q.x / k, y0: y0 - (q.y + q.h) / k, x1: x0 + (q.x + q.l) / k, y1: y0 - q.y / k }));
  }

  /**
   * Quand seuls des gens ont bougé, les rectangles de l'écran (px, depuis le bas) où recomposer : leurs places d'avant et de
   * maintenant. Null s'il faut tout refaire, vide s'il n'y a rien à refaire. La nuit, leur lueur s'y ajoute, là où la carte de lumière la montre encore et là où elle sera.
   */
  private coinDesGens(camera: Camera, flammes = false): Coin[] | null {
    const { compose: c, monde, foule, canvas } = this;
    if (!c || !monde || c.l !== canvas.width || c.h !== canvas.height || c.cx !== camera.cx || c.cy !== camera.cy || c.e !== camera.echelle) return null;
    if (monde.loin > 0 || monde.brume.suivante || this.ancien || this.lot || this.fondu) return null;
    const nuit = c.env.nuit > 0.02 && this.eclairee;
    if (nuit && !this.carte) return null;
    const brillent = nuit && flammes ? this.eclairee!.portees.filter((_, i) => this.eclairee!.lumieres[i]!.l.scintille) : [];
    const lampes = flammes ? this.lampesVues().map((l) => ({ x0: l.x - LUEUR_LAMPE, y0: l.y - LUEUR_LAMPE, x1: l.x + LUEUR_LAMPE, y1: l.y + LUEUR_LAMPE })) : [];
    const zones = [...brillent, ...lampes, ...this.zonesMontrees, ...this.signesChanges(camera), ...this.placesChangees(foule?.vus ?? []), ...(nuit ? [...this.carte!.places, ...this.lueursDesGens().map((q) => porteeDe(q.l))] : [])];
    // Personne n'a bougé d'un point : l'image en place est encore la bonne.
    if (!zones.length) return [];
    const k = camera.echelle * this.ratio;
    const borner = (v: number, max: number): number => Math.max(0, Math.min(max, v));
    // Sur une grille de l'écran : des rectangles serrés autour de chacun, qui ne se recouvrent jamais.
    const G = CARREAU_GENS;
    const [nx, ny] = [Math.ceil(c.l / G), Math.ceil(c.h / G)];
    const pleines = new Uint8Array(nx * ny);
    this.carreaux = { nx, pleines };
    let n = 0;
    for (const z of zones) {
      const [x0, x1] = [borner(Math.floor((z.x0 - camera.cx) * k + c.l / 2) - 3, c.l), borner(Math.ceil((z.x1 - camera.cx) * k + c.l / 2) + 3, c.l)];
      // La carte graphique compte depuis le bas.
      const [y0, y1] = [c.h - borner(Math.ceil((z.y1 - camera.cy) * k + c.h / 2) + 3, c.h), c.h - borner(Math.floor((z.y0 - camera.cy) * k + c.h / 2) - 3, c.h)];
      if (x1 <= x0 || y1 <= y0) continue;
      for (let j = Math.floor(y0 / G); j * G < y1; j++) for (let i = Math.floor(x0 / G); i * G < x1; i++) if (!pleines[j * nx + i]) {
        pleines[j * nx + i] = 1;
        n++;
      }
    }
    // Des gens partout : le découpage n'apporterait plus rien.
    if (n > 0.65 * nx * ny) return null;
    const coins: Coin[] = [];
    let dessus = new Map<string, Coin>();
    for (let j = 0; j < ny; j++) {
      const ligne = new Map<string, Coin>();
      for (let i = 0; i < nx; i++) {
        if (!pleines[j * nx + i]) continue;
        const debut = i;
        while (i + 1 < nx && pleines[j * nx + i + 1]) i++;
        const cle = `${debut}-${i}`;
        const q = dessus.get(cle);
        if (q) q.h = Math.min(c.h, (j + 1) * G) - q.y;
        else coins.push({ x: debut * G, y: j * G, l: Math.min(c.l, (i + 1) * G) - debut * G, h: Math.min(c.h, (j + 1) * G) - j * G });
        ligne.set(cle, q ?? coins[coins.length - 1]!);
      }
      dessus = ligne;
    }
    return coins.length <= COINS_MAX ? coins : null;
  }

  /** Recompose ces seuls rectangles, à la lumière et à l'instant de l'image restée autour : aucun bord ne se voit. */
  private composerAutour(coins: readonly Coin[], etat: EtatJeu, affichage: Affichage, t: number): void {
    const { gl, temps } = this;
    const { env, temps: alors } = this.compose!;
    // Les lumières vacillent : tout ce qu'elles touchent est dans ces rectangles, le reste n'en dépend pas.
    if (this.flammesNeuves) {
      this.compose!.temps = temps;
      this.flammesA = t;
    } else this.temps = alors;
    this.coins = coins;
    gl.enable(gl.SCISSOR_TEST);
    this.afficherEcran(env, etat, t);
    this.peindreGuides(etat, affichage, env, 0);
    gl.disable(gl.SCISSOR_TEST);
    this.coins = null;
    this.flammesNeuves = false;
    this.temps = temps;
  }
  /** Rectangles en cours de recomposition, ou null pour tout l'écran. */
  private coins: readonly Coin[] | null = null;

  /** Qui n'a pas bougé (dans une foule : à moins de vingt centimètres), sous le même soleil et dans la même scène, garde sa réponse : chercher chaque triangle d'ombre autour de lui coûte cher. */
  private ombrageVu(g: Passant): number {
    const vu = this.ombragesVus.get(g.id);
    const foule = !!this.foule?.dense && !g.personne.joueur;
    if (vu && vu.etage === this.etageMontre && vu.pret === !!this.scene?.solPret && (foule ? Math.abs(vu.x - g.x) + Math.abs(vu.y - g.y) < 0.2 : vu.x === g.x && vu.y === g.y)) {
      if (vu.scene === this.scene && vu.soleil === this.soleil) return vu.ombre;
      // La scène a été remontée ou le soleil a tourné d'un rien : dans une foule, quelques-uns par image se renseignent, les autres attendent leur tour.
      if (this.renseignes.image !== this.image) this.renseignes = { image: this.image, n: 0 };
      if (foule && this.renseignes.n++ >= RENSEIGNES) return vu.ombre;
    }
    const ombre = this.ombrageDe(g);
    if (this.ombragesVus.size > 500) this.ombragesVus.clear();
    this.ombragesVus.set(g.id, { x: g.x, y: g.y, scene: this.scene, soleil: this.soleil, etage: this.etageMontre, pret: !!this.scene?.solPret, ombre });
    return ombre;
  }
  private renseignes = { image: 0, n: 0 };
  private readonly ombragesVus = new Map<string, { x: number; y: number; scene: Scene | null; soleil: unknown; etage: number; pret: boolean; ombre: number }>();
  /**
   * Peut-on poser quelqu'un tel quel sur l'écran ? -1 : non, quelque chose passe devant lui (feuillage, toit) ; sinon sa part d'ombre,
   * 0 ou 1.
   */
  private ombrageDe(p: Vec): number {
    const s = this.scene;
    if (!s?.solPret) return -1;
    if (this.etageMontre < -1) return this.noirAuFond(p);
    const { dx, dy, force } = this.soleil;
    let ombre = s.forets.length ? this.monde!.foret.ombrage(p.x, p.y, dx, dy) : 0;
    if (ombre < 0) return -1;
    // Dans une foule, ils sont petits : un bras au bord d'un toit ou d'un fanion ne vaut pas un morceau de carte repeint pour chacun.
    const r = this.foule?.dense ? 0.45 : 0.7;
    const z = { x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r };
    const la = this.voisinage(s, p);
    for (const i of la.dessus) if (seTouchent(s.collages[i]!.zone, z) && (i < s.rangs.haut ? !this.aCoteDuFanion(s.collages[i]!.acteur, p, r) : this.toitAuDessus(s.collages[i]!.acteur, p, r))) return -1;
    if (force <= 0.01) return 0;
    for (const n of la.ombres) {
      const { a, g, zone } = s.ombres[n]!;
      if (ombre || p.x < zone.x0 || p.x > zone.x1 || p.y < zone.y0 || p.y > zone.y1) continue;
      // Dans le repère de l'objet, chaque triangle de son ombre glisse selon sa hauteur.
      const k = a.taille * a.taille;
      const tourner = (x: number, y: number): [number, number] => (a.tourne ? [(x * a.c + y * a.sn) / k, (y * a.c - x * a.sn) / k] : [x, y]);
      const [px, py] = tourner(p.x - a.pose.x, p.y - a.pose.y);
      const [ux, uy] = tourner(dx * a.taille, dy * a.taille);
      for (const t of g.o.tampons) {
        const h = (t.bas + t.haut) / 2;
        const [cx, cy] = [(t.boite.x0 + t.boite.x1) / 2 + ux * h, (t.boite.y0 + t.boite.y1) / 2 + uy * h];
        if (Math.hypot(px - cx, py - cy) < 0.42 * Math.min(t.boite.x1 - t.boite.x0, t.boite.y1 - t.boite.y0)) ombre = 1;
      }
      const v = g.o.maillage?.sommets;
      if (!v || ombre) continue;
      let grille = this.ombresAuSol.get(v);
      if (!grille) this.ombresAuSol.set(v, (grille = new OmbreAuSol(v)));
      if (grille.couvre(px, py, ux, uy)) ombre = 1;
    }
    return ombre * force;
  }

  private readonly ombresAuSol = new WeakMap<object, OmbreAuSol>();
  /** Ce qui peut couvrir ou ombrager quelqu'un, rangé par cases de terrain : dans une ville, chacun n'a affaire qu'à ses voisins. Refait avec la scène. */
  private voisinages: { scene: Scene; cases: Map<number, { dessus: number[]; ombres: number[] }> } | null = null;
  private voisinage(s: Scene, p: Vec): { dessus: readonly number[]; ombres: readonly number[] } {
    if (this.voisinages?.scene !== s) {
      const cases = new Map<number, { dessus: number[]; ombres: number[] }>();
      const ranger = (z: Boite, quoi: 'dessus' | 'ombres', n: number): void => {
        // Un mètre de marge : on cherche autour de quelqu'un, pas sous un point. Rien hors de la scène.
        const [x0, y0, x1, y1] = [Math.max(z.x0, s.zone.x0) - 1, Math.max(z.y0, s.zone.y0) - 1, Math.min(z.x1, s.zone.x1) + 1, Math.min(z.y1, s.zone.y1) + 1];
        for (let j = Math.floor(y0 / CASE_VOISINS); j * CASE_VOISINS <= y1; j++) for (let i = Math.floor(x0 / CASE_VOISINS); i * CASE_VOISINS <= x1; i++) {
          let c = cases.get(j * 65536 + i);
          if (!c) cases.set(j * 65536 + i, (c = { dessus: [], ombres: [] }));
          c[quoi].push(n);
        }
      };
      for (let i = s.rangs.gens; i < s.collages.length; i++) ranger(s.collages[i]!.zone, 'dessus', i);
      s.ombres.forEach((o, n) => ranger(o.zone, 'ombres', n));
      this.voisinages = { scene: s, cases };
    }
    return this.voisinages.cases.get(Math.floor(p.y / CASE_VOISINS) * 65536 + Math.floor(p.x / CASE_VOISINS)) ?? SANS_VOISIN;
  }

  /** Un fanion n'est que son étoffe, bien plus étroite que son image. */
  private aCoteDuFanion(a: Acteur, p: Vec, r: number): boolean {
    const { sujet, x, y } = a.pose;
    if (sujet.genre !== 'recolte' || sujet.quoi !== 'fanion' || !this.foule?.dense) return false;
    return Math.hypot(Math.max(0, Math.abs(p.x - x) - 0.45), Math.max(0, y - 0.03 - p.y, p.y - y - 1.02)) > r;
  }
  /** L'image d'un toit est un rectangle, plus large que lui : on regarde ses vrais bords. Qui travaille devant chez soi n'est pas dessous. Autre chose que le toit d'une maison : on s'en tient au rectangle. */
  private toitAuDessus(a: Acteur, p: Vec, r: number): boolean {
    const { sujet, x, y } = a.pose;
    if (sujet.genre !== 'maison') return true;
    let bords = this.bordsDesToits.get(a.pose);
    if (!bords) this.bordsDesToits.set(a.pose, (bords = toitDe({ ...sujet.plan, x, y })));
    return bords.some((c) => contient(c, p) || distancePolygone(c, p) < r + 0.1);
  }
  private readonly bordsDesToits = new WeakMap<Pose, readonly Vec[][]>();

  /** De combien un point est sous une couronne de la scène (arbres vus de près, arbres plantés), 0..1. */
  private sousFeuillage(p: Vec): number {
    const s = this.scene;
    let mieux = 0;
    for (const { zone: z } of s?.collages.slice(s.rangs.gens, s.rangs.haut) ?? []) {
      if (p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1) mieux = Math.max(mieux, ((z.x1 - z.x0 + z.y1 - z.y0) / 4) * 0.92 - Math.hypot((z.x0 + z.x1) / 2 - p.x, (z.y0 + z.y1) / 2 - p.y));
    }
    return Math.min(1, mieux);
  }

  /**
   * Ajoute les gens, sans toucher aux blocs : le petit morceau de bloc qu'ils occupent est repeint dans une copie, par le même
   * peintre et sur les mêmes pixels, avec eux à leur place entre les couches. `dans` : les seuls endroits de l'écran que l'on recompose.
   */
  private peindreGens(dans: readonly Boite[] | null): void {
    const foule = this.foule;
    const j = this.enCoulisse ? this.ancien : this.jeu;
    if (!foule?.vus.length || !j || !this.scene?.solPret) return;
    this.preparerTampons();
    // Des gens serrés les uns contre les autres se repeignent d'un seul coup ; un bloc n'a qu'une copie, quel que soit leur nombre.
    const siens = foule.vus.filter((v) => !v.direct && !v.derriere);
    const lumiere = [foule.lueur, foule.couvert, foule.point] as const;
    const zones = regrouperBoites(siens.filter((v) => !dans || dans.some((q) => seTouchent(q, v.zone))).map((v) => v.zone));
    const demandes = new Set(zones.flatMap((zone) => j.cases(zone, this.limite).map((c) => `${Math.max(zone.x0, c.i * j.cote)}/${Math.max(zone.y0, c.j * j.cote)}/${Math.min(zone.x1, c.i * j.cote + j.cote)}/${Math.min(zone.y1, c.j * j.cote + j.cote)}`)));
    for (const zone of zones) {
      const la = siens.filter((v) => seTouchent(v.zone, zone));
      for (const c of j.cases(zone, this.limite)) {
        const b = j.lire(c.i, c.j);
        if (!b?.peint || b.ne === Infinity) continue;
        const [x, y] = [c.i * j.cote, c.j * j.cote];
        const r = { x0: Math.max(zone.x0, x), y0: Math.max(zone.y0, y), x1: Math.min(zone.x1, x + j.cote), y1: Math.min(zone.y1, y + j.cote) };
        const copie = this.copieDe(j, b, c);
        const double: Bloc = { ...b, s: copie.s, sale: r, gain: this.scene.gain, soleil: this.soleil };
        this.doubles.push({ j, b: double, x, y, r });
        // Ce bloc montre encore l'ancien contenu à cet endroit (il attend son tour, ou se prépare en coulisse) : on garde ses
        // pixels tels quels sous la personne, au lieu de découvrir le nouveau dans un petit carré autour d'elle.
        const attendu = unir2(b.sale && seTouchent(b.sale, r) ? b.sale : null, this.lot?.faits.find((q) => q.bloc === b)?.sale ?? null);
        const ancienne = !!attendu && seTouchent(attendu, r);
        // Les mêmes gens, dans la même attitude, sur les mêmes pixels : le morceau de la dernière fois est encore bon. Même quand le bloc attend
        // d'être repeint : tant qu'il ne l'est pas, ses pixels sont les mêmes ; dès qu'il l'est, `copieDe` oublie les morceaux touchés.
        const deja = copie.places.find((q) => q.r.x0 === r.x0 && q.r.y0 === r.y0 && q.r.x1 === r.x1 && q.r.y1 === r.y1);
        if (deja && deja.la.length === la.length && deja.la.every((v, k) => v.id === la[k]!.id && memeAllure(v, la[k]!)) && deja.lumiere.every((v, k) => v === lumiere[k])) { deja.vu = this.image; continue; }
        this.peindreBloc(j, double, foule, ancienne ? b.s : null);
        // Un morceau que l'on ne montre plus, et dont on vient de repeindre un bout, n'est plus sûr.
        copie.places = copie.places.filter((q) => q !== deja && (q.vu === this.image || demandes.has(`${q.r.x0}/${q.r.y0}/${q.r.x1}/${q.r.y1}`) || !seTouchent(q.r, r)));
        copie.places.push({ r, la, lumiere, vu: this.image });
      }
    }
  }
  /** Les morceaux de blocs où quelqu'un passe entre deux couches, gardés d'une image à l'autre : on ne repeint que ceux où quelqu'un a bougé. */
  private readonly copies = new Map<string, { s: Surface; de: Surface; tour: number | undefined; gain: number; soleil: unknown; vu: number; places: { r: Boite; la: readonly Foule['vus'][number][]; lumiere: readonly number[]; vu: number }[] }>();
  private tours = 0;
  private copieDe(j: Jeu, b: Bloc, c: { i: number; j: number }): { s: Surface; places: { r: Boite; la: readonly Foule['vus'][number][]; lumiere: readonly number[]; vu: number }[] } {
    const cle = `${j.px}/${c.i}/${c.j}`;
    let q = this.copies.get(cle);
    if (!q) this.copies.set(cle, (q = { s: this.reserve.prendre(), de: b.s, tour: b.tour, gain: this.scene!.gain, soleil: this.soleil, vu: this.image, places: [] }));
    if (q.de === b.s && q.tour !== undefined && b.tour !== undefined && q.tour !== b.tour && q.tour >= (b.plein ?? Infinity)) {
      const neuves = (b.retouches ?? []).filter((x) => x.tour > q!.tour!);
      q.places = q.places.filter((p) => !neuves.some((x) => seTouchent(x.r, p.r)));
      q.tour = b.tour;
    }
    if (q.de !== b.s || q.tour !== b.tour || q.gain !== this.scene!.gain || q.soleil !== this.soleil) Object.assign(q, { de: b.s, tour: b.tour, gain: this.scene!.gain, soleil: this.soleil, places: [] });
    q.vu = this.image;
    return q;
  }
  /** Ce qui passe devant les gens, bloc par bloc. Repeint quand le bloc l'est, là où il l'est, et seulement si quelqu'un s'y trouve. */
  private readonly devants = new Map<string, Devant>();
  /** Une seule image les tient tous : les gens de tout l'écran se dessinent alors d'un trait. Elle grandit quand il le faut. */
  private atlas: { s: Surface; rangs: number; libres: number[] } | null = null;
  /** Pour cette image : combien de sommets dans `fluxGens` pour les ombres, puis autant pour les gens. */
  private poses = 0;
  private preparerDevants(): void {
    const { foule, fluxGens: f } = this;
    this.poses = 0;
    f.vider();
    const j = this.enCoulisse ? this.ancien : this.jeu;
    if (!foule?.poses.length || !this.scene) return;
    const par = new Map<number, { b: Bloc; zones: Boite[] }>();
    const siens = foule.poses.map((v): Bloc[] | null => {
      if (!v.derriere) return null;
      return !j ? [] : j.cases(v.zone, this.limite).flatMap((c) => {
        const b = j.lire(c.i, c.j);
        if (!b?.peint || b.ne === Infinity) return [];
        const q = par.get(Jeu.cle(c.i, c.j));
        if (q) q.zones.push(v.zone);
        else par.set(Jeu.cle(c.i, c.j), { b, zones: [v.zone] });
        return [b];
      });
    });
    const devants = new Map<Bloc, readonly number[]>();
    if (par.size) {
      this.agrandirAtlas(par.size);
      for (const { b, zones } of par.values()) {
        const d = this.devantDe(j!, b, zones);
        if (d) devants.set(b, [d.gain, d.force > 0.01 ? d.force : 0, b.i, b.j, d.no % COLONNES_DEVANT, Math.floor(d.no / COLONNES_DEVANT)]);
      }
    }
    for (const ombre of [true, false]) {
      foule.poses.forEach((v, n) => {
        const l = siens[n];
        if (!l) foule.ecrire(f, v, ombre, SANS_DEVANT);
        else for (const b of l) { const d = devants.get(b); if (d) foule.ecrire(f, v, ombre, d); }
      });
      if (ombre) this.poses = f.sommets;
    }
    f.envoyer();
  }
  /** De la place pour tant de blocs à la fois ; ceux qui n'ont pas servi depuis longtemps rendent la leur. */
  private agrandirAtlas(n: number): void {
    const max = Math.floor((this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number) / BLOC);
    const rangs = Math.min(max, Math.max(this.atlas?.rangs ?? 4, 4 * Math.ceil((n * 1.25) / COLONNES_DEVANT / 4)));
    if (this.atlas?.rangs === rangs) return;
    if (this.atlas) this.outils.liberer(this.atlas.s);
    this.devants.clear();
    this.atlas = { s: this.outils.surface(false), rangs, libres: Array.from({ length: rangs * COLONNES_DEVANT }, (_, i) => i).reverse() };
  }
  /** Dernière image où l'on en a rafraîchi un sans hâte : un seul à la fois. */
  private devantCalme = -1;
  /** L'image à jour, là où il y a quelqu'un ; null si on ne peut pas encore la peindre. */
  private devantDe(j: Jeu, b: Bloc, zones: readonly Boite[]): Devant | null {
    const s = this.scene!;
    const { libres } = this.atlas!;
    const cle = `${j.px}/${b.i}/${b.j}`;
    let q = this.devants.get(cle);
    const tout = j.emprise(b);
    if (!q) {
      if (!s.solPret) return null;
      if (!libres.length) {
        // La plus anciennement servie, jamais une de cette image.
        const [vieille] = [...this.devants].filter(([, d]) => d.vu < this.image).sort((x, y) => x[1].vu - y[1].vu);
        if (!vieille) return null;
        this.devants.delete(vieille[0]);
        libres.push(vieille[1].no);
      }
      this.devants.set(cle, (q = { no: libres.pop()!, de: b.s, tour: b.tour, gain: s.gain, force: this.soleil.force, sale: tout, presse: true, vu: 0 }));
    }
    q.vu = this.image;
    if (q.de !== b.s || q.tour !== b.tour) {
      const suivi = q.de === b.s && q.tour !== undefined && b.tour !== undefined && q.tour >= (b.plein ?? Infinity);
      for (const x of suivi ? (b.retouches ?? []) : []) if (x.tour > q.tour!) [q.sale, q.presse] = [unir(q.sale, x.r), true];
      // Le même bloc repeint en entier : les ombres ont un peu tourné. Un toit, lui, n'a pas bougé ; rien ne presse.
      if (!suivi) [q.sale, q.presse] = [tout, q.presse && !!q.sale || q.de !== b.s];
      [q.de, q.tour] = [b.s, b.tour];
    }
    if (q.sale && s.solPret && (q.presse || this.devantCalme !== this.image) && zones.some((z) => seTouchent(z, q.sale!))) {
      if (!q.presse) this.devantCalme = this.image;
      q.presse = false;
      this.preparerTampons();
      if (q.gain !== s.gain) q.sale = tout;
      this.peindreBloc(j, { ...b, s: this.atlas!.s, sale: q.sale, gain: s.gain, soleil: this.soleil }, null, null, q);
      [q.sale, q.gain, q.force] = [null, s.gain, this.soleil.force];
    }
    return q;
  }
  private rendreDoubles(): void {
    this.doubles = [];
    for (const [cle, q] of this.copies) if (this.image - q.vu > 40) { this.reserve.rendre(q.s); this.copies.delete(cle); }
  }

  /** Sentiers dans l'herbe et pas dans la neige : leurs tuiles, puis les seuls coins de blocs où une trace a changé. */
  /** Les sentiers de la dernière image. En pause, si rien ne vit à l'écran, eux seuls peuvent demander de redessiner : ils ont changé, ou leurs tuiles ne sont pas toutes peintes. */
  private sentiersVus: unknown;
  private sentiersNeufs(etat: EtatJeu): boolean {
    return etat.horloge.vitesse === 0 && this.monde?.cible !== 'loin' && (etat.simulation?.sentiers !== this.sentiersVus || !!this.empreintes?.reste);
  }
  private suivreTraces(etat: EtatJeu, t: number): void {
    const { monde, jeu } = this;
    if (!monde || !jeu || !etat.simulation || t - this.tracesA < (this.empreintes?.reste ? 30 : 120)) return;
    this.sentiersVus = etat.simulation.sentiers;
    const { climat, cle } = monde.dominante;
    // Sous la montagne, on ne voit pas l'herbe.
    const sol = this.etageMontre < -1 ? null : solFoule(etat);
    if (climat.neige <= 0 && !sol && !this.empreintes?.poses.length) return;
    this.tracesA = t;
    this.empreintes ??= new Empreintes(this.outils);
    for (const z of this.empreintes.suivre(traces(etat), autourDesBlocs(this.zone, jeu.cote), jeu.px, monde.carte, climat, cle, t, sol)) for (const j of [jeu, this.ancien, this.prochain, this.passe?.jeu]) j?.salir(z, false);
  }

  /** Soleil du moment. `soleil` est celui des ombres à l'écran : il le rattrape par passages entiers. */
  private astre: Soleil = { dx: 0, dy: 0, force: 0 };
  /**
   * Passage d'ombres en cours : tout l'écran repeint en coulisse au même soleil, un ou deux blocs par image, puis échangé d'un
   * coup. Peindre tout l'écran dans la même image la faisait durer 80 ms ; bloc après bloc à l'écran, on voyait un damier.
   */
  private passe: { jeu: Jeu; soleil: Soleil } | null = null;
  private passeA = -Infinity;
  /** L'heure vient de sauter (`SAUT_HEURE`) : le passage se fait à plein débit. */
  private sautSoleil = false;
  private sautA = -Infinity;
  /** Un passage vient d'être échangé : il reste à le montrer. */
  private ombresPretes = false;

  private abandonnerPasse(): void {
    this.rendreJeu(this.passe?.jeu ?? null);
    this.passe = null;
  }

  /** À chaque image dessinée : commence un passage si les ombres ont assez bougé, et l'avance. */
  private suivreOmbres(t: number): void {
    const jeu = this.jeu!;
    if (this.ancien || this.prochain || (this.passe && this.passe.jeu.px !== jeu.px)) return this.abandonnerPasse();
    if (this.lot || !this.scene!.solPret) return;
    if (!this.passe) {
      const retard = retardSoleil(this.soleil, this.astre, jeu.px);
      // Sous le doigt, la carte passe d'abord : les ombres attendent un peu plus.
      const calme = this.sautSoleil || t - this.activite >= CALME;
      // Les ombres sont déjà celles de l'heure : plus rien à rattraper, le passage suivant ira à son pas.
      if (retard <= RETARD_REPOS * this.ratio && this.astre === this.envDessine?.ombre) this.sautSoleil = false;
      if (retard <= RETARD_REPOS * this.ratio * (calme ? 1 : 3) || (!this.sautSoleil && t - this.passeA < PASSAGE_OMBRES)) return;
      this.passe = { jeu: new Jeu(jeu.px), soleil: this.astre };
    }
    if (this.monde && this.gpuEnRetard && t - this.activite >= CALME && !this.sautSoleil) return;
    // Cette image a déjà eu sa part : les ombres, elles, peuvent attendre la suivante.
    if (this.peints >= BLOCS_CALME && !this.sautSoleil) return;
    const reste = this.cadence.blocs - this.peints;
    this.avancerPasse(t, this.sautSoleil ? Math.max(BLOCS_SAUT, reste) : reste >= 12 ? 2 : 1);
  }

  /** Au repos, entre deux images dessinées : un bloc de plus en coulisse, sans rien recomposer. */
  private ombresAuCalme(t: number): void {
    if (!this.passe || !this.scene || this.lot || this.ancien || this.prochain || (this.monde && (this.monde.loin > 0 || this.gpuEnRetard))) return;
    // Deux quand la carte graphique suit : le passage est plus court, donc le pas des ombres plus fin.
    this.avancerPasse(t, this.cadence.blocs >= CADENCE_AISEE ? 2 : 1);
    if (this.monde) this.poserRepere();
  }

  private avancerPasse(t: number, max: number): void {
    const { jeu, soleil } = this.passe!;
    const vus = this.jeu!.cases(this.zone, this.limite);
    const affiche = this.soleil;
    this.soleil = soleil;
    this.preparerTampons();
    let effort = 0;
    let complet = true;
    for (const { i, j } of vus) {
      let b = jeu.lire(i, j);
      if (b?.peint) continue;
      // Un bloc encore vide à l'écran se peint d'abord devant, avec les autres.
      if (!this.jeu!.lire(i, j)?.peint || effort >= max) {
        complet = false;
        continue;
      }
      b = { i, j, ne: -Infinity, s: this.reserve.prendre(), peint: false, sale: null, urgent: false, soleil, gain: this.scene!.gain, vu: this.image };
      jeu.blocs.set(Jeu.cle(i, j), b);
      effort += this.peindreBloc(jeu, b);
    }
    // Ce qui a bougé entre-temps (animaux, fumées, flammes) se rattrape à la fin, juste avant l'échange.
    if (complet && effort < max) {
      const sales = vus.map((c) => jeu.lire(c.i, c.j)!).filter((b) => b.sale);
      if (sales.length > max + 4) complet = false;
      for (const b of complet ? sales : sales.slice(0, max)) effort += this.peindreBloc(jeu, b);
    } else complet = false;
    this.soleil = affiche;
    this.peints += Math.ceil(effort);
    // Des blocs neufs s'attendent encore pour paraître ensemble : l'échange les montrerait trop tôt.
    if (!complet || this.caches.length) return;
    // Hors de l'écran, rien n'a été repeint : ces blocs-là le seront en entrant, au bon soleil.
    const dedans = new Set(vus.map((c) => Jeu.cle(c.i, c.j)));
    for (const [cle, b] of jeu.blocs) if (!dedans.has(cle)) {
      jeu.blocs.delete(cle);
      this.reserve.rendre(b.s);
    }
    this.rendreJeu(this.jeu);
    this.jeu = jeu;
    this.soleil = soleil;
    this.passe = null;
    this.passeA = t;
    this.sautSoleil = false;
    this.ombresPretes = true;
  }
  /** Blocs peints à l'instant, encore cachés : ceux d'une même arrivée se montrent ensemble, sinon une maison paraîtrait coupée. */
  private caches: Bloc[] = [];
  private cachesA = 0;
  private devoiler(t: number): void {
    for (const b of this.caches) b.ne = t;
    this.caches = [];
  }

  /**
   * Blocs à repeindre d'urgence parmi ceux qu'on voit : l'échelle du moment et, tant qu'elle a des trous, les échelles
   * qui les bouchent. Sans elles, un toit pourrait s'ouvrir au milieu de l'écran et rester fermé tout autour.
   */
  private urgentsVisibles(): { j: Jeu; bloc: Bloc }[] {
    const res: { j: Jeu; bloc: Bloc }[] = [];
    // En coulisse, rien ne presse : le nouveau jeu ne se montre qu'une fois net, et l'ancien va partir.
    if (this.enCoulisse) return res;
    const trous = !this.complet(this.jeu!, this.zone);
    for (const j of trous ? [this.jeu, this.ancien, this.monde ? null : this.ensemble] : [this.jeu]) {
      if (!j) continue;
      for (const c of j.cases(this.zone, this.limite)) {
        const bloc = j.lire(c.i, c.j);
        if (bloc?.peint && bloc.sale && bloc.urgent) res.push({ j, bloc });
      }
    }
    return res;
  }

  /** Des blocs visibles sont encore en train d'apparaître. */
  private naissent(t: number): boolean {
    return !!this.jeu && this.jeu.cases(this.zone, this.limite).some((c) => t - (this.jeu!.lire(c.i, c.j)?.ne ?? -Infinity) < FONDU_BLOC);
  }

  /** Tous les blocs d'une zone sont peints. */
  private complet(j: Jeu, zone: Boite): boolean {
    return j.cases(zone, this.monde ? { x0: 0, y0: 0, x1: this.monde.cote, y1: this.monde.cote } : this.limite).every((c) => !!j.lire(c.i, c.j)?.peint);
  }

  /** Peint en coulisse la suite de la grande retouche ; la montre quand elle est finie. */
  private avancerLot(tout = false, t = this.instant): void {
    const lot = this.lot!;
    const { gl } = this;
    let effort = 0;
    // Huit images au plus pour l'Atelier : au-delà, mieux vaut un à-coup qu'un doigt sans réponse. La carte, elle, n'attend pas le
    // doigt : passé un moment elle presse un peu le pas, sans jamais tout peindre dans la même image.
    lot.images++;
    const rythme = this.sautSoleil ? Math.max(BLOCS_SAUT, this.cadence.blocs) : lot.images >= 24 ? Math.max(3, this.cadence.blocs) : this.cadence.blocs;
    const max = tout || (!this.monde && lot.images >= 8) ? Infinity : t - this.activite >= CALME && !this.sautSoleil ? Math.min(BLOCS_CALME, rythme) : rythme;
    while (lot.reste.length && effort < max) {
      const { j, bloc } = lot.reste.pop()!;
      const neuf: Bloc = { ...bloc, s: this.reserve.prendre() };
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bloc.s.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, neuf.s.fbo);
      gl.blitFramebuffer(0, 0, BLOC, BLOC, 0, 0, BLOC, BLOC, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      const { sale } = bloc;
      bloc.sale = null;
      bloc.urgent = false;
      effort += this.peindreBloc(j, neuf) + 0.1;
      lot.faits.push({ bloc, neuf, sale });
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
    if (this.lot!.jeu === this.jeu && !(this.monde && this.saut)) {
      this.preparerTampons();
      this.avancerLot(true);
      return;
    }
    // L'échelle vient de changer, ou l'on a sauté ailleurs : ces blocs ne servent plus que d'attente.
    for (const { bloc, neuf } of this.lot!.faits) {
      this.reserve.rendre(neuf.s);
      Object.assign(bloc, { sale: TOUT, urgent: true });
    }
    this.contenuChange = true;
    this.lot = null;
    this.poserLumieres(this.scene!);
  }

  /** Part du bloc qu'il faudra repeindre, comme la compte `peindreBloc`. */
  private effortDe(j: Jeu, b: Bloc): number {
    if (!b.peint || !b.sale || b.gain !== this.scene!.gain || retardSoleil(b.soleil, this.soleil, j.px) >= 1.5) return 1;
    return Math.max(0.15, ((b.sale.x1 - b.sale.x0) * (b.sale.y1 - b.sale.y0)) / j.cote ** 2);
  }

  /** Peint un bloc, ou seulement sa partie salie. Renvoie la part de bloc peinte. `devant` : seulement ce qui passe devant les gens, et les ombres à côté. */
  private peindreBloc(jeu: Jeu, bloc: Bloc, foule: Foule | null = null, copie: Surface | null = null, devant: Devant | null = null): number {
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
    const aPart = !!foule || !!devant;
    if (!aPart) {
      bloc.tour = ++this.tours;
      // Une retouche ne touche qu'un coin : les gens posés ailleurs dans ce bloc gardent leur morceau.
      if (r.x1 - r.x0 < BLOC || r.y1 - r.y0 < BLOC) {
        bloc.retouches = [...(bloc.retouches ?? []), { tour: bloc.tour, r: { x0: e.x0 + r.x0 / jeu.px, y0: e.y0 + r.y0 / jeu.px, x1: e.x0 + r.x1 / jeu.px, y1: e.y0 + r.y1 / jeu.px } }];
        if (bloc.retouches.length > 12) bloc.plein = bloc.retouches.shift()!.tour;
      } else [bloc.plein, bloc.retouches] = [bloc.tour, []];
    }
    if (!aPart && this.monde) bloc.troue = s.trous.some((q) => seTouchent(q, e));
    bloc.gain = s.gain;
    bloc.peint = true;
    bloc.sale = null;
    bloc.urgent = false;
    if (r.x1 <= r.x0 || r.y1 <= r.y0) return 0;
    const zone: Boite = { x0: e.x0 + r.x0 / jeu.px, y0: e.y0 + r.y0 / jeu.px, x1: e.x0 + r.x1 / jeu.px, y1: e.y0 + r.y1 / jeu.px };
    // Seule cette place de l'écran sera à recomposer.
    if (!aPart && jeu === this.jeu) this.zonesMontrees.push(zone);
    const ax = (2 * jeu.px) / BLOC;
    const camera = [ax, ax, -e.x0 * ax - 1, -e.y0 * ax - 1] as const;

    gl.enable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    const ombres = soleil.force > 0.01 ? s.ombres.filter((o) => seTouchent(o.zone, { x0: zone.x0 - 2 / jeu.px, y0: zone.y0 - 2 / jeu.px, x1: zone.x1 + 2 / jeu.px, y1: zone.y1 + 2 / jeu.px })) : [];
    const forets = s.forets.filter((f) => seTouchent(f.zone, zone));
    const betes = this.monde && this.monde.animaux.parts.ombres[1] > 0 ? this.monde.animaux : null;
    const ombragees = soleil.force > 0.01 && (ombres.length > 0 || forets.length > 0 || !!betes || !!foule);
    if (copie) return this.poserSurCopie(bloc, copie, r, camera, foule!);
    if (ombragees) {
      outils.viser(outils.surfaces.ombres, BLOC / 2, BLOC / 2);
      // Un point de plus tout autour : le lissage lit aussi les voisins, qui dateraient sinon du bloc précédent.
      gl.scissor(r.x0 / 2 - 1, r.y0 / 2 - 1, (r.x1 - r.x0) / 2 + 2, (r.y1 - r.y0) / 2 + 2);
      this.peindreOmbres(ombres, camera, forets, betes, foule);
      outils.resoudre(outils.surfaces.ombres);
    }

    // Une case de l'atlas : ce qui passe devant à gauche, les ombres à droite.
    const [cx, cy] = devant ? [(devant.no % COLONNES_DEVANT) * 2 * BLOC, Math.floor(devant.no / COLONNES_DEVANT) * BLOC] : [0, 0];
    if (devant) outils.viser(bloc.s, COLONNES_DEVANT * 2 * BLOC, this.atlas!.rangs * BLOC);
    else outils.viser(bloc.s, BLOC, BLOC);
    gl.clearColor(0, 0, 0, 0);
    if (devant) {
      gl.scissor(cx + BLOC + r.x0, cy + r.y0, r.x1 - r.x0, r.y1 - r.y0);
      if (ombragees) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, outils.surfaces.ombres.fbo);
        gl.blitFramebuffer(0, 0, BLOC / 2, BLOC / 2, cx + BLOC, cy, cx + 2 * BLOC, cy + BLOC, gl.COLOR_BUFFER_BIT, gl.LINEAR);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bloc.s.fbo);
      } else gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(cx, cy, BLOC, BLOC);
    }
    gl.scissor(cx + r.x0, cy + r.y0, r.x1 - r.x0, r.y1 - r.y0);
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
    const f = ombragees ? soleil.force : 0;
    let b: Image | null = null;
    /** Intercale forêts et animaux entre deux couches. */
    const nature = (quoi: 'eau' | 'bas' | 'haut'): void => {
      const lots: [WebGLVertexArrayObject, WebGLTexture, number, number][] = [];
      const atlas = this.monde!.foret.textures(this.monde!.etape, this.monde!.voisine);
      if (quoi !== 'eau' && atlas) for (const { b: q } of forets) lots.push(quoi === 'bas' ? [q.vao, atlas.a, q.ombres, q.bas] : [q.vao, atlas.a, q.ombres + q.bas, q.hauts]);
      const betes2 = this.monde!.animaux;
      const [debut, nb] = betes2.parts[quoi === 'eau' ? 'eau' : quoi === 'bas' ? 'sol' : 'air'];
      lots.push([betes2.flux.vao, betes2.tex, debut, nb]);
      if (!lots.some((q) => q[3])) return;
      gl.uniform2f(u.uGain!, 1 / s.gain, 1);
      if (atlas && s.part > 0) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, atlas.b);
        b = null;
      }
      gl.activeTexture(gl.TEXTURE0);
      for (const [vao, tex, premier, n] of lots) {
        if (!n) continue;
        gl.bindVertexArray(vao);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform4f(u.uReglage!, tex === atlas?.a ? s.part : 0, 1, 0, quoi === 'eau' ? f : 0);
        this.dessiner(premier, n);
      }
      gl.bindVertexArray(this.fluxImages.vao);
    };
    /** Une part des gens. Le corps reçoit l'ombre des murs et des arbres, pas la sienne. */
    const passer = (nom: PartGens, opacite = 1): void => {
      const [debut, nb] = foule!.parts[nom];
      if (!nb) return;
      gl.bindVertexArray(foule!.flux.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, foule!.tex);
      gl.uniform2f(u.uGain!, 1 / s.gain, 1);
      gl.uniform4f(u.uReglage!, 0, opacite, nom.startsWith('auras') ? f : 0, opacite < 1 ? 0 : f);
      this.dessiner(debut, nb);
      gl.bindVertexArray(this.fluxImages.vao);
    };
    const traces = this.empreintes;
    const { rangs } = s;
    if (devant && rangs.haut <= rangs.gens) nature('haut');
    for (let n = devant ? rangs.gens : 0; n <= s.collages.length; n++) {
      if (devant) {
        if (n === rangs.haut && n > rangs.gens) nature('haut');
      } else if (this.monde) {
        if (n === rangs.sol && traces) for (const q of traces.poses) {
          if (!seTouchent(q.r, zone)) continue;
          gl.bindVertexArray(traces.flux.vao);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, q.tex);
          gl.uniform2f(u.uGain!, 1 / s.gain, 1);
          gl.uniform4f(u.uReglage!, 0, 1, f, f);
          this.dessiner(q.premier, 6);
          gl.bindVertexArray(this.fluxImages.vao);
        }
        if (n === rangs.sol) nature('eau');
        if (n === rangs.meubles && foule) passer('aurasDedans', foule.lueur);
        if (n === rangs.murs && foule) passer('dedans');
        if (n === rangs.bas) {
          if (foule) passer('aurasDehors', foule.lueur);
          nature('bas');
        }
        if (n === rangs.gens && foule) passer('dehors');
        if (n === rangs.haut) nature('haut');
      }
      const c = s.collages[n];
      if (!c || !seTouchent(c.zone, zone)) continue;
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
    if (foule) {
      // Sous un feuillage, le joueur se devine à travers ; de haut, un point rouge et or le remplace peu à peu.
      passer('fantomeAura', DEVINE * foule.couvert * foule.lueur);
      passer('fantome', DEVINE * foule.couvert);
      passer('point', foule.point);
    }
    gl.disable(gl.SCISSOR_TEST);
    return Math.max(0.15, ((r.x1 - r.x0) * (r.y1 - r.y0)) / (BLOC * BLOC));
  }

  /** Pose seulement les gens et leur ombre sur les pixels d'un bloc encore ancien. */
  private poserSurCopie(bloc: Bloc, source: Surface, r: Boite, camera: readonly [number, number, number, number], foule: Foule): number {
    const { gl, outils } = this;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, bloc.s.fbo);
    gl.blitFramebuffer(r.x0, r.y0, r.x1, r.y1, r.x0, r.y0, r.x1, r.y1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    outils.viser(bloc.s, BLOC, BLOC);
    // Ce bloc a pu servir d'image juste avant et être resté branché : on ne lit jamais la surface où l'on peint.
    for (const unite of [gl.TEXTURE1, gl.TEXTURE2]) {
      gl.activeTexture(unite);
      gl.bindTexture(gl.TEXTURE_2D, this.uni('#ffffff').tex);
    }
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(foule.flux.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, foule.tex);
    const poser = (nom: PartGens): void => {
      const [debut, nb] = foule.parts[nom];
      if (nb) this.dessiner(debut, nb);
    };
    const image = (): void => {
      const u = this.utiliser(outils.image);
      gl.uniform4f(u.uCamera!, ...camera);
      gl.uniform1i(u.uA!, 0);
      gl.uniform1i(u.uB!, 1);
      gl.uniform1i(u.uOmbres!, 2);
      gl.uniform2f(u.uGain!, 1 / this.scene!.gain, 1);
      gl.uniform4f(u.uReglage!, 0, 1, 0, 0);
    };
    image();
    gl.uniform4f(this.utiliser(outils.image).uReglage!, 0, foule.lueur, 0, 0);
    poser('aurasDedans');
    poser('aurasDehors');
    gl.uniform4f(this.utiliser(outils.image).uReglage!, 0, 1, 0, 0);
    if (this.soleil.force > 0.01) {
      const w = this.utiliser(outils.silhouette);
      gl.uniform1i(w.uA!, 0);
      gl.uniform1i(w.uB!, 1);
      gl.uniform4f(w.uCamera!, ...camera);
      gl.uniform2f(w.uSoleil!, this.soleil.dx, this.soleil.dy);
      gl.uniform1f(w.uMelange!, 0);
      // Un seul étage de silhouette : deux se cumuleraient.
      gl.uniform4f(w.uCanal!, 0, 0, 0, 0.45 * this.soleil.force);
      poser('ombre');
      image();
    }
    poser('dedans');
    poser('dehors');
    gl.uniform4f(this.utiliser(outils.image).uReglage!, 0, foule.point, 0, 0);
    poser('point');
    gl.disable(gl.SCISSOR_TEST);
    return 0.1;
  }

  private peindreOmbres(ombres: readonly OmbrePosee[], camera: readonly [number, number, number, number], forets: readonly ForetPosee[] = [], betes: Monde['animaux'] | null = null, foule: Foule | null = null): void {
    const { gl, outils, soleil } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    // Deux ombres qui se croisent n'assombrissent pas deux fois : on garde la plus forte.
    gl.blendEquation(gl.MAX);
    const u = this.utiliser(outils.ombre);
    gl.uniform4f(u.uCamera!, ...camera);
    gl.uniform2f(u.uSoleil!, soleil.dx, soleil.dy);
    const { monde } = this;
    let tampons = false;
    // Des centaines d'ombres par image : un réglage déjà en place n'est pas renvoyé.
    let [taille, groupe, part] = [1, '', -1];
    for (const { a, g, force, tampons: t } of ombres) {
      tampons ||= t.length > 0;
      const m = g.o.maillage;
      if (!m) continue;
      gl.uniform4f(u.uPose!, a.c, a.sn, a.pose.x, a.pose.y);
      if (monde && a.taille !== taille) {
        taille = a.taille;
        gl.uniform2f(u.uSoleil!, soleil.dx * taille, soleil.dy * taille);
      }
      if (g.o.groupe !== groupe || force !== part) {
        [groupe, part] = [g.o.groupe, force];
        gl.uniform4f(u.uCouleur!, groupe === 'A' ? force : 0, groupe === 'B' ? force : 0, 0, 1);
      }
      if (!g.vaoPochoir) {
        gl.bindVertexArray(g.vao);
        this.dessiner(0, m.libres + m.hors + m.dedans);
        continue;
      }
      // Sous un toit plein et fermé, personne ne voit où l'ombre s'arrête dans les pièces : un seul dessin, sans pochoir. À ×10, les ombres d'une ville
      // entière se repeignent sans cesse, et c'étaient les trois quarts de leurs dessins.
      const { sujet } = a.pose;
      if (!a.interieur && a.toit === 1 && sujet.genre === 'maison' && !sujet.toitUse) {
        gl.bindVertexArray(g.vao);
        this.dessiner(0, m.libres + m.hors);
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
    if (forets.length || betes || foule) {
      const w = this.utiliser(outils.silhouette);
      gl.uniform1i(w.uA!, 0);
      gl.uniform4f(w.uCamera!, ...camera);
      gl.uniform2f(w.uSoleil!, soleil.dx, soleil.dy);
      gl.uniform1i(w.uB!, 1);
      gl.uniform4f(w.uCanal!, 0, 1, 0, 1);
      const tex = monde!.foret.textures(monde!.etape, monde!.voisine);
      const part = this.scene!.part;
      gl.uniform1f(w.uMelange!, tex ? part : 0);
      if (tex) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tex.b);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex.a);
      }
      gl.activeTexture(gl.TEXTURE0);
      for (const { b } of forets) {
        if (!b.ombres || !tex) continue;
        gl.bindVertexArray(b.vao);
        this.dessiner(0, b.ombres);
      }
      if (betes) {
        gl.uniform1f(w.uMelange!, 0);
        gl.bindVertexArray(betes.flux.vao);
        gl.bindTexture(gl.TEXTURE_2D, betes.tex);
        this.dessiner(...betes.parts.ombres);
      }
      if (foule?.tex) {
        gl.uniform1f(w.uMelange!, 0);
        gl.uniform4f(w.uCanal!, 1, 0, 0, 1);
        gl.bindVertexArray(foule.flux.vao);
        gl.bindTexture(gl.TEXTURE_2D, foule.tex);
        this.dessiner(...foule.parts.ombres);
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
        const k = a.taille;
        const [c, sn] = [Math.cos(d) * k, Math.sin(d) * k];
        const x = t.x * a.c - t.y * a.sn + a.pose.x;
        const y = t.x * a.sn + t.y * a.c + a.pose.y;
        const n = Math.max(1, Math.ceil((longueur * (t.haut - t.bas)) / t.pas));
        const premier = this.fluxTampons.sommets;
        for (let i = 0; i <= n; i++) {
          const q = i / n;
          const h = (t.bas + (t.haut - t.bas) * q) * k;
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
  private afficherEcran(env: Env, etat: EtatJeu, t: number): void {
    this.affichee = this.image;
    const { gl, outils, zone } = this;
    const L = this.canvas.width;
    const H = this.canvas.height;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    const ambiance = versRvb(env.ambiance);
    const nuit = env.nuit > 0.004;
    const { monde } = this;
    const lueurs = env.nuit > 0.02 && this.eclairee ? this.lueursDesGens() : [];
    this.fluxMobiles.vider();
    for (const q of lueurs) ecrireLumiere(this.fluxMobiles, q, 0);
    this.fluxMobiles.envoyer();
    const mobiles = lueurs.map(({ l, part }) => `${l.x.toFixed(2)},${l.y.toFixed(2)}${l.decoupe ? `,${part.toFixed(2)},${distanceAuBord(l.decoupe, l).toFixed(3)},${l.decoupe.length}` : ''}`).join();
    const eclaire = env.nuit > 0.02 && (this.fluxLumieres.n > 0 || lueurs.length > 0) && !!this.eclairee && (!monde || monde.loin < 1);
    if (eclaire) {
      this.peindreLumieres(env, ambiance, mobiles, lueurs.map((q) => porteeDe(q.l)));
      if (this.coins) gl.enable(gl.SCISSOR_TEST);
    }

    // Blocs à l'échelle du moment ; là où il en manque, un morceau de l'ancienne échelle, sinon de la carte d'ensemble.
    // Chaque pixel n'est ainsi peint qu'une fois.
    const { jeu } = this;
    const pres = jeu && (!monde || monde.loin < 1);
    this.fluxBlocs.vider();
    let lots: { tex: WebGLTexture; premier: number; nombre: number; eclaire: boolean; gain: number; /** Déjà rogné aux seuls rectangles à refaire. */ rogne?: boolean; place: Boite }[] = [];
    const portees = eclaire ? [...this.eclairee!.portees, ...lueurs.map((q) => porteeDe(q.l))].filter((p) => seTouchent(p, zone)) : [];
    const reelle = this.cam.echelle * this.ratio;
    let ox = L / 2 - this.cam.cx * reelle;
    let oy = H / 2 - this.cam.cy * reelle;
    // À l'échelle exacte, on se cale sur les pixels : l'image est recopiée telle quelle, parfaitement nette.
    if (jeu && Math.abs(jeu.px / reelle - 1) < 1e-4) [ox, oy] = [Math.round(ox), Math.round(oy)];
    /** Places qu'aucun bloc ne couvre encore. */
    const vides: Boite[] = [];
    const neufs: { age: number; poser: () => void }[] = [];
    let enFondu = false;
    /** Prépare un bloc, ou la partie `r` d'un bloc dont le coin est en (x, y). */
    const poserBloc = (j: Jeu, b: Bloc, x: number, y: number, r: Boite): void => {
      const u = (v: number, o: number): number => ((v - o) * j.px + 1) / BLOC;
      const poser = (q: Boite, clair: boolean): void => {
        const d = lots[lots.length - 1];
        const place = { x0: ox + q.x0 * reelle, y0: oy + q.y0 * reelle, x1: ox + q.x1 * reelle, y1: oy + q.y1 * reelle };
        if (this.coins) {
          // Un seul dessin par bloc, quel que soit le nombre de rectangles : c'est lui que l'on découpe.
          let n = 0;
          const premier = this.fluxBlocs.sommets;
          const uv = (v: number, o: number, c: number): number => (((v - o) / reelle - c) * j.px + 1) / BLOC;
          for (const c of this.coins) {
            const r = { x0: Math.max(place.x0, c.x), y0: Math.max(place.y0, H - c.y - c.h), x1: Math.min(place.x1, c.x + c.l), y1: Math.min(place.y1, H - c.y) };
            if (r.x1 <= r.x0 || r.y1 <= r.y0) continue;
            coller(this.fluxBlocs, ORIGINE, 1, 0, r, { x0: uv(r.x0, ox, x), y0: uv(r.y0, oy, y), x1: uv(r.x1, ox, x), y1: uv(r.y1, oy, y) });
            n += 6;
          }
          if (!n) return;
          if (d?.rogne && d.tex === b.s.tex && d.eclaire === clair) d.nombre += n;
          else lots.push({ tex: b.s.tex, premier, nombre: n, eclaire: clair, gain: b.gain, rogne: true, place });
          return;
        }
        if (d && d.tex === b.s.tex && d.eclaire === clair) {
          d.nombre += 6;
          d.place = unir(d.place, place);
        } else lots.push({ tex: b.s.tex, premier: this.fluxBlocs.sommets, nombre: 6, eclaire: clair, gain: b.gain, place });
        coller(this.fluxBlocs, { x: ox, y: oy }, 1, 0, { x0: q.x0 * reelle, y0: q.y0 * reelle, x1: q.x1 * reelle, y1: q.y1 * reelle }, { x0: u(q.x0, x), y0: u(q.y0, y), x1: u(q.x1, x), y1: u(q.y1, y) });
      };
      const proches = portees.filter((p) => seTouchent(p, r));
      if (!proches.length) {
        poser(r, false);
        return;
      }
      // Seuls les carreaux touchés par une lampe lisent la carte de lumière ; ailleurs, la nuit est la même partout.
      const n = CARREAUX;
      const clairs = Array.from({ length: n * n }, (_, k): Boite => {
        const [cx, cy] = [k % n, Math.floor(k / n)];
        return { x0: r.x0 + ((r.x1 - r.x0) * cx) / n, y0: r.y0 + ((r.y1 - r.y0) * cy) / n, x1: r.x0 + ((r.x1 - r.x0) * (cx + 1)) / n, y1: r.y0 + ((r.y1 - r.y0) * (cy + 1)) / n };
      }).map((q) => ({ q, clair: proches.some((p) => seTouchent(p, q)) }));
      for (const clair of clairs.every((k) => k.clair) ? [] : [true, false]) for (const k of clairs) if (k.clair === clair) poser(k.q, clair);
      if (clairs.every((k) => k.clair)) poser(r, true);
    };
    const remplir = (z: Boite, niveaux: readonly (Jeu | null)[]): void => {
      const [j, ...suite] = niveaux;
      if (j === undefined) {
        if (monde) vides.push(z);
        return;
      }
      if (j === null) return remplir(z, suite);
      for (const c of j.cases(z, this.limite)) {
        const [x, y] = [c.i * j.cote, c.j * j.cote];
        const r: Boite = { x0: Math.max(z.x0, x), y0: Math.max(z.y0, y), x1: Math.min(z.x1, x + j.cote), y1: Math.min(z.y1, y + j.cote) };
        if (r.x1 - r.x0 < 1e-6 || r.y1 - r.y0 < 1e-6) continue;
        const b = j.lire(c.i, c.j);
        if (!b?.peint || (b.ne === Infinity && j === jeu && !this.ancien) || (b.troue && j === this.ancien)) {
          remplir(r, suite);
          continue;
        }
        // Un bloc neuf laisse voir l'ancien dessous, le temps d'un court fondu.
        const age = monde && j === jeu && !this.ancien && !enFondu ? (t - b.ne) / FONDU_BLOC : 1;
        if (age < 1) {
          remplir(r, suite);
          neufs.push({ age: Math.max(0.05, age), poser: () => {
            enFondu = true;
            remplir(r, [j]);
            enFondu = false;
          } });
          continue;
        }
        poserBloc(j, b, x, y, r);
      }
    };
    const vue = { x0: zone.x0 - 1 / reelle, y0: zone.y0 - 1 / reelle, x1: zone.x1 + 1 / reelle, y1: zone.y1 + 1 / reelle };
    const fond = this.noir ? versRvb(fondDe(this.noir)) : this.etageMontre < 0 ? versRvb(FOND_ROCHE) : versRvb(melanger(FOND_JOUR, FOND_NUIT, Math.round(env.nuit * 64) / 64));
    const [vr, vv, vb] = versRvb(voileDe(this.noir));
    /** Dessine les lots préparés, puis repart d'une liste vide. `part` : opacité, par-dessus ce qui est déjà là. */
    const dessiner = (part = 1): void => {
      this.fluxBlocs.envoyer();
      if (part >= 1) gl.disable(gl.BLEND);
      else {
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendColor(0, 0, 0, part);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      }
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
          if (lot.rogne) {
            gl.scissor(0, 0, L, H);
            gl.drawArrays(gl.TRIANGLES, lot.premier, lot.nombre);
            this.appels++;
          } else this.dessiner(lot.premier, lot.nombre, lot.place);
        }
      }
      this.fluxBlocs.vider();
      lots = [];
    };
    /** Prépare une tuile, ou le morceau de cette tuile qui tombe dans `dans`. */
    const poserTuile = (q: TuilePosee, dans?: Boite): void => {
      const { r: a } = q;
      const z = dans ? { x0: Math.max(a.x0, dans.x0), y0: Math.max(a.y0, dans.y0), x1: Math.min(a.x1, dans.x1), y1: Math.min(a.y1, dans.y1) } : a;
      const kx = (q.u.x1 - q.u.x0) / (a.x1 - a.x0);
      const ky = (q.u.y1 - q.u.y0) / (a.y1 - a.y0);
      const uv = { x0: q.u.x0 + (z.x0 - a.x0) * kx, y0: q.u.y0 + (z.y0 - a.y0) * ky, x1: q.u.x0 + (z.x1 - a.x0) * kx, y1: q.u.y0 + (z.y1 - a.y0) * ky };
      lots.push({ tex: q.image.tex, premier: this.fluxBlocs.sommets, nombre: 6, eclaire: false, gain: 1, place: { x0: ox + z.x0 * reelle, y0: oy + z.y0 * reelle, x1: ox + z.x1 * reelle, y1: oy + z.y1 * reelle } });
      coller(this.fluxBlocs, { x: ox, y: oy }, 1, 0, { x0: z.x0 * reelle, y0: z.y0 * reelle, x1: z.x1 * reelle, y1: z.y1 * reelle }, uv);
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, L, H);
    gl.clearColor(...fond, 1);
    const effacer = (): void => {
      for (const c of this.coins ?? [null]) {
        if (c) gl.scissor(c.x, c.y, c.l, c.h);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    };
    // Quand rien ne manque, les blocs recouvrent tout : inutile d'effacer dessous.
    if (!this.coins || !pres) effacer();
    if (pres) {
      const { ancien } = this;
      if (monde && ancien) {
        // Tant que le nouveau jeu n'est pas complet, l'ancien reste devant : l'écran garde une seule finesse.
        remplir(vue, [ancien]);
      } else remplir(vue, [jeu, ancien, monde ? null : this.ensemble]);
      if (this.coins && (vides.length || neufs.length)) effacer();
      // Un bloc manque : son sol nu, s'il est déjà là, vaut mieux qu'un trou.
      if (vides.length && monde) {
        const { decouvert } = etat.carte!;
        // Le sol détaillé, même grossier ; à défaut, la carte ancienne, dont quelques tuiles couvrent tout le pays.
        const cacher = (r: Boite): boolean => monde.pavage.cachee(decouvert, r);
        for (const [famille, n] of this.etageMontre < 0 ? ([['sol', 4]] as const) : ([['ancien', 0.5], ['sol', 4]] as const)) for (const q of monde.pavage.couvrir(famille, zone, n, monde.etape, PRIORITE.nettete, cacher).poses) for (const v of vides) if (seTouchent(q.r, v)) poserTuile(q, v);
      }
      if (vides.length) for (const q of this.scene?.sol ?? []) for (const v of vides) if (seTouchent(q.r, v)) poserTuile(q, v);
      dessiner();
      if (monde && ancien && this.echangeA !== null) {
        remplir(vue, [jeu]);
        dessiner(adoucir(Math.min(1, (t - this.echangeA) / FONDU_BLOC)));
      }
      // Blocs arrivés à l'instant : ils se posent en fondu sur ce qu'ils remplacent.
      for (const { age, blocs } of naissants(neufs)) {
        for (const q of blocs) q.poser();
        dessiner(adoucir(age));
      }
      if (this.etageMontre < 0) this.respirer({ ox, oy, reelle });
      if (this.doubles.length) {
        for (const d of this.doubles) poserBloc(d.j, d.b, d.x, d.y, d.r);
        dessiner();
      }
      if (this.poses || this.foule?.parts.directFigures[1]) this.poserGens({ ox, oy, reelle }, nuit ? (eclaire ? 'eclaire' : 'sombre') : 'jour', env, ambiance);
    }
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    if (eclaire) {
      gl.blendFunc(gl.ONE, gl.ONE);
      this.passeLumiere('coeur', this.repere(), reelle, env.nuit);
    }
    if (monde) this.afficherCarte(monde, etat, env, t, poserTuile, dessiner, { ox, oy, reelle });
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /**
   * Ceux que rien ne couvre ni n'ombrage, posés d'un seul coup sur l'écran composé, dans la même lumière que les blocs. Repeindre
   * un morceau de bloc pour chacun coûtait l'essentiel d'une foule.
   */
  private poserGens(o: { ox: number; oy: number; reelle: number }, mode: 'jour' | 'sombre' | 'eclaire', env: Env, ambiance: readonly [number, number, number]): void {
    const { gl, outils, poses } = this;
    const foule = this.foule!;
    const { width: L, height: H } = this.canvas;
    const camera = [(2 * o.reelle) / L, (-2 * o.reelle) / H, (2 * o.ox) / L - 1, 1 - (2 * o.oy) / H] as const;
    const soleil = this.changement?.soleil ?? this.soleil;
    const [r, v, b] = versRvb(PALETTE.ombre).map((x) => (1 - x) * soleil.force) as [number, number, number];
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    // Leur ombre multiplie ce qui est à l'écran, comme elle le ferait du sol.
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, foule.tex);
    if (soleil.force > 0.01 && foule.parts.directFigures[1]) {
      const w = this.utiliser(outils.silhouette);
      gl.bindVertexArray(foule.flux.vao);
      gl.uniform1i(w.uA!, 0);
      gl.uniform1i(w.uB!, 1);
      gl.uniform4f(w.uCamera!, ...camera);
      gl.uniform2f(w.uSoleil!, soleil.dx, soleil.dy);
      gl.uniform1f(w.uMelange!, 0);
      gl.uniform4f(w.uCanal!, r, v, b, 0);
      this.dessiner(...foule.parts.directFigures);
    }
    if (!poses) return;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas?.s.tex ?? this.uni('#ffffff').tex);
    if (this.coins) this.montrerCarreaux();
    gl.bindVertexArray(this.fluxGens.vao);
    const cote = (this.enCoulisse ? this.ancien : this.jeu)!.cote;
    const commun = (u: Programme['u']): void => {
      gl.uniform1i(u.uDevant!, 2);
      gl.uniform1i(u.uCarreaux!, 3);
      gl.uniform1i(u.uRogne!, this.coins ? CARREAU_GENS : 0);
      gl.uniform1f(u.uBloc!, 1 / cote);
      if (this.coins) gl.scissor(0, 0, L, H);
    };
    if (soleil.force > 0.01) {
      const w = this.utiliser(outils.gens.ombre);
      commun(w);
      gl.uniform1i(w.uA!, 0);
      gl.uniform4f(w.uCamera!, ...camera);
      gl.uniform2f(w.uSoleil!, soleil.dx, soleil.dy);
      gl.uniform4f(w.uCanal!, r, v, b, 0);
      gl.drawArrays(gl.TRIANGLES, 0, poses);
      this.appels++;
    }
    commun(this.utiliserSurEcran(outils.gens[mode], mode, camera, env, ambiance));
    gl.drawArrays(gl.TRIANGLES, poses, poses);
    this.appels++;
    gl.activeTexture(gl.TEXTURE0);
  }
  private grilleCarreaux: { tex: WebGLTexture; nx: number; ny: number } | null = null;
  /** Donne à la carte graphique les carreaux à refaire : elle laisse le reste tel quel, sans qu'on dessine carreau par carreau. */
  private montrerCarreaux(): void {
    const { gl } = this;
    const { nx, pleines } = this.carreaux;
    const ny = pleines.length / nx;
    gl.activeTexture(gl.TEXTURE3);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (this.grilleCarreaux?.nx !== nx || this.grilleCarreaux.ny !== ny) {
      if (this.grilleCarreaux) gl.deleteTexture(this.grilleCarreaux.tex);
      this.grilleCarreaux = { tex: gl.createTexture(), nx, ny };
      gl.bindTexture(gl.TEXTURE_2D, this.grilleCarreaux.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, nx, ny, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.grilleCarreaux.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RED, gl.UNSIGNED_BYTE, pleines);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  /** Prépare le programme qui pose des gens sur l'écran composé, dans la lumière du moment. */
  private utiliserSurEcran(p: Programme, mode: 'jour' | 'sombre' | 'eclaire', camera: readonly [number, number, number, number], env: Env, ambiance: readonly [number, number, number]): Programme['u'] {
    const { gl, outils } = this;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.utiliser(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.foule!.tex);
    gl.uniform4f(u.uCamera!, ...camera);
    gl.uniform1i(u.uA!, 0);
    gl.uniform1f(u.uGain!, 1);
    gl.uniform3fv(u.uTeinteOmbre!, versRvb(PALETTE.ombre));
    if (mode === 'eclaire') {
      const { zone: z } = this.carte!;
      const [w, h] = [z.x1 - z.x0, z.y1 - z.y0];
      gl.uniform4f(u.uCarte!, 1 / w, 1 / h, -z.x0 / w, -z.y0 / h);
      gl.uniform1i(u.uLumiere!, 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, outils.surfaces.lumiere.tex);
      gl.activeTexture(gl.TEXTURE0);
    } else gl.uniform3f(u.uAmbiance!, ...ambiance);
    if (mode === 'sombre') gl.uniform2f(u.uPale!, PALEUR_AVANT * env.nuit, PALEUR_APRES * env.nuit);
    if (mode !== 'jour') {
      const [r, v, b] = versRvb(voileDe(this.noir));
      gl.uniform3f(u.uVoile!, r * env.nuit, v * env.nuit, b * env.nuit);
    }
    return u;
  }

  /** La carte ancienne quand on regarde de loin, puis le brouillard par-dessus tout le reste. */
  private afficherCarte(m: Monde, etat: EtatJeu, env: Env, t: number, poser: (q: TuilePosee) => void, dessiner: (part?: number) => void, o: { ox: number; oy: number; reelle: number }): void {
    const { gl, outils, zone } = this;
    const { decouvert } = etat.carte!;
    const cacher = (r: Boite): boolean => m.pavage.cachee(decouvert, r);
    const seuils = seuilsVueLointaine(this.largeur, this.hauteur);
    // Quelques tuiles très grossières couvrent toute la carte et restent en mémoire : on peut reculer d'un coup, sans trou.
    m.pavage.couvrir('ancien', { x0: 0, y0: 0, x1: m.cote, y1: m.cote }, 0.5, m.etape, PRIORITE.nettete + 0.35, cacher);
    // Les tuiles lointaines se préparent dès qu'on s'en approche .
    if (m.loin > 0 || this.cam.echelle < seuils.pres * 2.2) {
      const niveau = niveauPour('ancien', Math.min(o.reelle, seuils.pres * this.densiteVoulue));
      const visible = m.loin > 0;
      const prio = m.cible === 'loin' ? PRIORITE.sol : PRIORITE.dessous;
      const { part } = m.saisons;
      const { inexactes, manquent } = m.pavage.couvrir('ancien', zone, niveau, m.etape, prio, cacher);
      m.loinPret = !inexactes;
      m.loinCouvert = !manquent.length;
      const g = m.ancienne;
      const montre = m.pavage.niveauUni('ancien', zone, niveau, 0, m.etape, cacher);
      if (montre !== g.montre) Object.assign(g, { avant: g.montre, montre, a: t });
      const a = Math.min(1, (t - g.a) / FONDU_BLOC);
      const { poses } = m.pavage.couvrir('ancien', zone, montre, m.etape, prio, cacher, part ? m.voisine : null);
      if (visible) {
        // Une finesse remplace l'autre sur tout l'écran à la fois, en fondu.
        if (a < 1 && g.avant && m.loin >= 1) {
          for (const q of m.pavage.couvrir('ancien', zone, g.avant, m.etape, prio, cacher).poses) poser(q);
          dessiner();
        }
        for (const q of poses) poser(q);
        dessiner(adoucir(m.loin) * (g.avant && m.loin >= 1 ? adoucir(a) : 1));
        if (part) {
          for (const q of poses) if (q.melee) poser({ ...q, image: q.seconde });
          dessiner(adoucir(m.loin) * part);
        }
      }
      // Vue de loin seule : l'étape voisine n'a que des tuiles à peindre.
      if (m.loin >= 1) {
        const v = m.pavage.couvrir('ancien', zone, niveau, m.voisine, this.urgenceVoisine(m), cacher);
        m.voisinePrete = m.saisons.presse ? !v.manquent.length : !v.inexactes;
        // Toute la carte d'avance, un cran plus fin que l'écran : glisser ou se rapprocher ne montre jamais de flou.
        if (!inexactes && t - this.activite > REPOS_APRES) m.pavage.couvrir('ancien', { x0: 0, y0: 0, x1: m.cote, y1: m.cote }, Math.min(1, niveau), m.etape, PRIORITE.avance + 0.5, cacher);
      }
    }

    const niveauVoile = niveauPour('voile', o.reelle / 2);
    const part = this.leverBrume(m, decouvert, niveauVoile, t);
    const { montree, suivante } = m.brume;
    // Un voile grossier de tout le pays, toujours prêt : glisser vite ne montre jamais de carrés de parchemin.
    for (const q of [montree!, suivante?.masque]) if (q) m.pavage.voiler(q, { x0: 0, y0: 0, x1: m.cote, y1: m.cote }, 0.5, q === montree ? PRIORITE.nettete + 0.35 : PRIORITE.visible);
    const { poses, manquent, net } = m.pavage.voiler(montree!, zone, niveauVoile, PRIORITE.visible);
    m.voilePret = net && !suivante;
    this.fluxBlocs.vider();
    const lots: WebGLTexture[] = [];
    /** Pour chaque tuile de brume, où elle n'est pas transparente (px de canevas, depuis le haut) ; absent : partout. */
    const places: (Boite[] | undefined)[] = [];
    // La brume neuve dessous, l'ancienne qui s'efface par-dessus : ce que les deux cachent ne bouge pas.
    let neufs = 0;
    const coin = { x: o.ox, y: o.oy };
    const enPx = (r: Boite): Boite => ({ x0: r.x0 * o.reelle, y0: r.y0 * o.reelle, x1: r.x1 * o.reelle, y1: r.y1 * o.reelle });
    const tuiles = part !== null ? m.pavage.voiler(suivante!.masque, zone, niveauVoile, PRIORITE.visible).poses : [];
    neufs = tuiles.length;
    for (const q of [...tuiles, ...poses]) {
      coller(this.fluxBlocs, coin, 1, 0, enPx(q.r), q.u);
      lots.push(q.image.tex);
      places.push(q.image.pleins && this.placesDeTuile(q, q.image.pleins, enPx(q.r), coin));
    }
    // Le voile n'est pas encore peint : un parchemin uni cache ce qui ne doit pas se voir.
    const parchemin = this.uni('#e4d4b0').tex;
    const c = COTE_CELLULE_BROUILLARD;
    for (const r of manquent) {
      for (let y = Math.floor(Math.max(r.y0, zone.y0) / c); y * c < Math.min(r.y1, zone.y1); y++) {
        for (let x = Math.floor(Math.max(r.x0, zone.x0) / c); x * c < Math.min(r.x1, zone.x1); x++) {
          if (contientCase(montree!, x, y)) continue;
          coller(this.fluxBlocs, coin, 1, 0, enPx({ x0: Math.max(r.x0, x * c), y0: Math.max(r.y0, y * c), x1: Math.min(r.x1, (x + 1) * c), y1: Math.min(r.y1, (y + 1) * c) }), MILIEU);
          lots.push(parchemin);
        }
      }
    }
    if (!lots.length) return;
    this.fluxBlocs.envoyer();
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.utiliser(outils.voile);
    gl.uniform4f(u.uCamera!, 2 / this.canvas.width, -2 / this.canvas.height, -1, 1);
    gl.uniform1i(u.uA!, 0);
    gl.uniform3f(u.uAmbiance!, ...versRvb(env.ambiance));
    gl.activeTexture(gl.TEXTURE0);
    for (let i = 0; i < lots.length; ) {
      let n = i;
      while (n < lots.length && lots[n] === lots[i] && n < neufs === i < neufs) n++;
      gl.uniform1f(u.uPart!, i < neufs || part === null ? 1 : 1 - adoucir(part));
      gl.bindTexture(gl.TEXTURE_2D, lots[i]!);
      const pleins = n === i + 1 ? places[i] : undefined;
      if (pleins && !this.coins) {
        // Le même dessin, rogné aux seules places où il reste du voile : ailleurs il est transparent, et ne rien y faire ne change aucun point.
        gl.enable(gl.SCISSOR_TEST);
        for (const p of pleins) {
          gl.scissor(p.x0, this.canvas.height - p.y1, p.x1 - p.x0, p.y1 - p.y0);
          gl.drawArrays(gl.TRIANGLES, i * 6, 6);
          this.appels++;
        }
        gl.disable(gl.SCISSOR_TEST);
      } else if (!pleins || pleins.length) this.dessiner(i * 6, (n - i) * 6, this.fluxBlocs.place(i * 6, (n - i) * 6));
      i = n;
    }
  }

  /** Les places pleines d'une tuile de brume, à l'écran. Deux voisines partagent leur bord, arrondi de la même façon : aucun point n'est oublié, ni mélangé deux fois. */
  private placesDeTuile(q: TuilePosee, pleins: readonly Boite[], a: Boite, o: Vec): Boite[] {
    const { width: L, height: H } = this.canvas;
    const { l, h } = q.image;
    const x = (v: number): number => v <= 1 ? 0 : v >= l - 1 ? L : Math.max(0, Math.min(L, Math.round(o.x + a.x0 + ((v / l - q.u.x0) / (q.u.x1 - q.u.x0)) * (a.x1 - a.x0))));
    const y = (v: number): number => v <= 1 ? 0 : v >= h - 1 ? H : Math.max(0, Math.min(H, Math.round(o.y + a.y0 + ((v / h - q.u.y0) / (q.u.y1 - q.u.y0)) * (a.y1 - a.y0))));
    return pleins.map((p) => ({ x0: x(p.x0), y0: y(p.y0), x1: x(p.x1), y1: y(p.y1) })).filter((p) => p.x1 > p.x0 && p.y1 > p.y0);
  }

  /** Pas de pluie dans une maison dont on a ouvert le toit, ni sous la roche. */
  private pleuvoir(etat: EtatJeu, env: Env, temps: number): void {
    const { cam, canvas: { width: l, height: h } } = this;
    const k = cam.echelle * this.ratio;
    const abris = etat.maisons.flatMap((m) => ((this.toits.get(m.id)?.t ?? 1) < 0.6 && !(this.vie.maisons.get(m.id)?.couverte === false) ? this.toitMonde(m) : []));
    const roche = !!this.fouille.vue?.ouvert;
    this.ciel.peindre(this.outils, { l, h, ratio: this.ratio, ox: l / 2 - cam.cx * k, oy: h / 2 - cam.cy * k, k }, env, temps, 1 - (this.monde?.loin ?? 0), abris.length || roche ? (p) => abris.some((c) => contient(c, p)) || (roche && this.fouille.sous(p)) : null);
  }

  /** Avance la brume montrée vers celle du jeu ; rend la part du fondu en cours, ou null. */
  private leverBrume(m: Monde, decouvert: Masque, niveau: number, t: number): number | null {
    const b = m.brume;
    if (!b.suivante && b.montree !== decouvert) {
      const zone = zoneDecouverte(b.montree ?? undefined, decouvert);
      // Rien ne se lève, ou la brume est revenue (partie relue, retour en arrière) : rien à attendre.
      if (zone && !zoneDecouverte(decouvert, b.montree!)) b.suivante = { masque: decouvert, zone: elargir(zone, COTE_CELLULE_BROUILLARD), depuis: t };
      else b.montree = decouvert;
    }
    if (!b.suivante) return null;
    const { masque, zone, depuis } = b.suivante;
    const finir = (): null => {
      Object.assign(b, { montree: masque, suivante: null, a: null });
      return null;
    };
    if (b.a === null) {
      const voile = m.pavage.voiler(masque, this.zone, niveau, PRIORITE.visible);
      const presse = t - depuis > PATIENCE_BRUME;
      // Une tuile de voile déborde de l'écran : elle change même quand la brume se lève à côté. On attend donc toujours le neuf, et
      // le voile grossier de tout le pays, qui dépanne quand la carte glisse.
      const large = m.pavage.voiler(masque, { x0: 0, y0: 0, x1: m.cote, y1: m.cote }, 0.5, PRIORITE.visible);
      if (large.manquent.length || voile.manquent.length) return null;
      if (!seTouchent(zone, this.zone)) return voile.net ? finir() : null;
      const c = COTE_CELLULE_BROUILLARD;
      const dessous = this.passants.some((p) => p.personne.joueur && !contientCase(b.montree!, Math.floor(p.x / c), Math.floor(p.y / c)));
      const z = { x0: Math.max(zone.x0, this.zone.x0), y0: Math.max(zone.y0, this.zone.y0), x1: Math.min(zone.x1, this.zone.x1), y1: Math.min(zone.y1, this.zone.y1) };
      const grossier = (dessous || t - depuis > PATIENCE_MAX_BRUME) && m.pavage.complet('sol', z, 4, m.etape, (r) => m.pavage.cachee(masque, r));
      if (!(presse || dessous || voile.net) || !(grossier || this.paysagePret(m, masque, z, presse))) return null;
      b.a = t;
    }
    const part = (t - b.a) / LEVEE_BRUME;
    return part >= 1 ? finir() : part;
  }

  /** Ce coin de l'écran montre-t-il déjà son paysage ? `presse` : le sol suffit, les arbres suivront. */
  private paysagePret(m: Monde, decouvert: Masque, z: Boite, presse: boolean): boolean {
    if (m.loin > 0 && !m.loinCouvert) return false;
    if (m.loin >= 1) return true;
    const j = this.enCoulisse ? this.ancien : this.jeu;
    if (!j || !this.scene || this.reporte || (!presse && (this.aRefaire || this.manque))) return false;
    if (!m.pavage.complet('sol', z, m.sol.montre, m.etape, (r) => m.pavage.cachee(decouvert, r))) return false;
    const touche = (q: Boite | null | undefined): boolean => !!q && seTouchent(q, z);
    return j.cases(z, this.limite).every((c) => {
      const q = j.lire(c.i, c.j);
      return !!q?.peint && !touche(q.sale);
    }) && (presse || !this.lot?.faits.some((q) => touche(q.sale)) && !this.lot?.reste.some(({ bloc }) => touche(bloc.sale)));
  }

  /** Maisons, chemins et ponts vus de loin : de petits toits et des chemins, toujours assez grands pour qu'on les retrouve. */
  private symboles(g: Flux, etat: EtatJeu, versPx: (p: Vec) => Vec, part: number, ambiance: readonly [number, number, number]): void {
    const k = this.ratio;
    const c = (h: string, a: number): [number, number, number, number] => {
      const [x, y, z] = versRvb(h);
      return [x * ambiance[0], y * ambiance[1], z * ambiance[2], a * part];
    };
    // Sols peints : un cerne sombre, puis la couleur ; jamais plus étroits que deux pixels, pour qu'un sentier se suive.
    const vus = aplatsDe(etat.dallages ?? []).filter(({ r }) => seTouchent(r, this.zone));
    for (const cerne of [true, false]) {
      for (const { sol, r } of vus) {
        const [a, b] = [versPx({ x: r.x0, y: r.y0 }), versPx({ x: r.x1, y: r.y1 })];
        const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        const [l, h] = [Math.max(2 * k, b.x - a.x) / 2 + (cerne ? k : 0), Math.max(2 * k, b.y - a.y) / 2 + (cerne ? k : 0)];
        remplirForme(g, [{ x: x - l, y: y - h }, { x: x + l, y: y - h }, { x: x + l, y: y + h }, { x: x - l, y: y + h }], cerne ? c('#6b5236', 1) : c(teinteDeLoin(sol), 1));
      }
    }
    // Un pont garde sa largeur de chemin : on voit où l'on passe l'eau.
    for (const cerne of [true, false]) for (const p of etat.ponts ?? []) ligne(g, versPx(p.a), versPx(p.b), Math.max(1.4 * k, (p.largeur * this.cam.echelle * k) / 2) + (cerne ? k : 0), cerne ? c('#4a3524', 1) : c(teinteDeLoin(p.sol), 1));
    const encreMur = c(ENCRE_MUR, 0.9);
    for (const [a, b] of mursLibres(etat)) if (seTouchent(boite([a, b]), { x0: this.zone.x0 - 1, y0: this.zone.y0 - 1, x1: this.zone.x1 + 1, y1: this.zone.y1 + 1 })) ligne(g, versPx(a), versPx(b), 0.75 * k, encreMur);
    for (const m of maisonsPres(etat.maisons, this.zone, 20)) {
      const pieces = this.piecesMonde(m);
      const tous = pieces.flat();
      const b = boite(tous);
      const [x, y] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      // Un toit ne descend pas sous dix pixels.
      const grand = Math.max(1, 10 / (Math.max(b.x1 - b.x0, b.y1 - b.y0) * this.cam.echelle));
      const forme = (p: readonly Vec[], d = 0): Vec[] => p.map((q) => versPx({ x: x + (q.x - x) * grand, y: y + (q.y - y) * grand })).map((q) => ({ x: q.x + d, y: q.y + d }));
      const teinte = TOITS[m.toit]?.teinte ?? '#8a4b32';
      const encre = c('#2e1f18', 0.95);
      const cerne = enveloppe(tous);
      remplirForme(g, forme(cerne, 1.6 * k), c('#2e1f18', 0.28));
      for (const p of pieces) {
        const q = forme(p);
        q.forEach((a, i) => ligne(g, a, q[(i + 1) % q.length]!, 1.5 * k, encre));
      }
      for (const p of pieces) {
        const q = forme(p);
        remplirForme(g, q, c(teinte, 1));
        // Versant éclairé, du côté du haut-gauche.
        const o = { x: q.reduce((v, a) => v + a.x, 0) / q.length, y: q.reduce((v, a) => v + a.y, 0) / q.length };
        q.forEach((a, i) => {
          const e = q[(i + 1) % q.length]!;
          const clair = (a.x + e.x) / 2 - o.x + ((a.y + e.y) / 2 - o.y) * 1.4 < 0;
          remplirForme(g, [a, e, o], clair ? c('#fff2d0', 0.2) : c('#2e1f18', 0.16));
        });
      }
    }
    // Le personnage du joueur se retrouve toujours ; les autres ne sont que de petits points.
    for (const p of [...this.passants].sort((a, b) => Number(!!a.personne.joueur) - Number(!!b.personne.joueur))) {
      if (!seTouchent({ x0: p.x - 3, y0: p.y - 3, x1: p.x + 3, y1: p.y + 3 }, this.zone)) continue;
      const o = versPx(p);
      const rond = (r: number): Vec[] => Array.from({ length: 14 }, (_, i) => ({ x: o.x + Math.cos((i / 7) * Math.PI) * r * k, y: o.y + Math.sin((i / 7) * Math.PI) * r * k }));
      if (p.personne.joueur) {
        remplirForme(g, rond(10), c('#ffb347', 0.4));
        remplirForme(g, rond(7), c('#fff0b8', 1));
        remplirForme(g, rond(5), c('#c8342b', 1));
      } else {
        remplirForme(g, rond(3), c('#2e1f18', 0.9));
        remplirForme(g, rond(2), c('#f0dcae', 1));
      }
    }
  }

  /** Faim, froid, sommeil et fatigue : une petite bulle au-dessus de chacun, de la même taille à tous les zooms. */
  private peindreSignes(versPx: (p: Vec) => Vec): void {
    const vus = this.signes.filter((q) => q.p.x > this.zone.x0 - 1 && q.p.x < this.zone.x1 + 1 && q.p.y > this.zone.y0 - 1 && q.p.y < this.zone.y1 + 4);
    if (!vus.length) return;
    const { gl, outils, ratio: k } = this;
    this.fluxTextes.vider();
    const lots = vus.map((q) => {
      const kt = this.densiteVoulue;
      const cle = `signe|${q.besoin}|${q.grave}|${kt}`;
      let i = this.textes.lire(cle, this.image);
      if (!i) {
        const c = peindreSigne(q.besoin, q.grave, SIGNE, kt);
        this.textes.ecrire(cle, (i = outils.charger(c, c.width, c.height, 0)), c.width * c.height * 4, this.image);
      }
      const p = versPx(q.p);
      const [l, h] = [(i.l * k) / kt, (i.h * k) / kt];
      coller(this.fluxTextes, { x: Math.round(p.x - l / 2), y: Math.round(p.y - this.hauteurSigne(q) * k - l / 2) }, 1, 0, { x0: 0, y0: 0, x1: l, y1: h }, PLEIN);
      return i.tex;
    });
    this.fluxTextes.envoyer();
    const u = this.utiliser(outils.image);
    gl.uniform4f(u.uCamera!, 2 / this.canvas.width, -2 / this.canvas.height, -1, 1);
    gl.uniform1i(u.uA!, 0);
    gl.uniform1i(u.uB!, 1);
    gl.uniform1i(u.uOmbres!, 2);
    gl.uniform2f(u.uGain!, 1, 1);
    gl.uniform4f(u.uReglage!, 0, 1, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    for (let i = 0; i < lots.length; ) {
      // Écran entier : ceux qui se suivent et ont la même image partent d'un seul trait. Par morceaux, chacun n'est refait que là où il le faut.
      let n = i + 1;
      while (!this.coins && lots[n] === lots[i]) n++;
      gl.bindTexture(gl.TEXTURE_2D, lots[i]!);
      this.dessiner(i * 6, (n - i) * 6, this.fluxTextes.place(i * 6, (n - i) * 6));
      i = n;
    }
  }

  private passeLumiere(passe: Passe, camera: readonly [number, number, number, number], px: number, nuit: number): void {
    const { gl } = this;
    // Dehors, seule la carte de lumière danse ; sous terre, chaque passage suit la même portée franche.
    const { outils: o } = this;
    const u = this.utiliser((!this.braises ? o.lumiere : this.noir || passe === 'lumiere' ? o.lumiereVive : o.lumiereCoupee)[passe]);
    gl.uniform4f(u.uCamera!, ...camera);
    gl.uniform1f(u.uPx!, px);
    gl.uniform1f(u.uNuit!, nuit);
    if (this.braises) gl.uniform1f(u.uTemps!, (this.carte?.temps ?? this.temps) % 600);
    gl.uniform4fv(u['uFlammes[0]']!, this.flammes);
    for (const f of [this.fluxLumieres, this.fluxMobiles]) {
      if (!f.n) continue;
      gl.bindVertexArray(f.vao);
      this.dessiner(0, f.sommets);
    }
  }

  /** Peint, s'il le faut, les deux petites cartes de la nuit, côte à côte dans une même image : la lumière, puis la pâleur des couleurs. */
  private peindreLumieres(env: Env, ambiance: readonly [number, number, number], mobiles = '', places: Boite[] = []): void {
    const { gl, outils } = this;
    const { flammes, portees, lumieres } = this.eclairee!;
    const allumer = (temps: number): void => flammes.forEach((f, i) => {
      if (i < FLAMMES_MAX) this.flammes[i] = vacillement(f, temps);
    });
    allumer(this.temps);
    // Tant que le jour l'emporte, le scintillement des lampes ne se voit pas.
    if (!this.vivant && env.nuit > 0.12) this.vivant = lumieres.some((q, i) => !!q.l.scintille && seTouchent(portees[i]!, this.zone)) || (this.braises && this.lueursDesGens().some((q) => q.vif));
    const coin = this.coins;
    let px = (this.cam.echelle * this.ratio) / REDUCTION_LUMIERE;
    // Beaucoup de lampes sur un appareil lent : les flammes vacillent un peu moins souvent, la carte glisse avec le monde.
    const { zone: vue } = this;
    const c = this.carte;
    const age = this.cadence.blocs < 4 ? 4 : this.cadence.blocs < 10 ? 2 : 1;
    if (c && !(coin && this.flammesNeuves) && (coin || this.image - c.image < age) && c.cle === this.eclairee!.cleLumieres && ((age > 1 && !coin) || c.mobiles === mobiles) && Math.abs(c.nuit - env.nuit) < 0.01 && px < c.px * 1.35 && px > c.px * 0.6 && vue.x0 >= c.zone.x0 && vue.y0 >= c.zone.y0 && vue.x1 <= c.zone.x1 && vue.y1 <= c.zone.y1) return;
    const marge = 0.12 * Math.max(vue.x1 - vue.x0, vue.y1 - vue.y0) * (age > 1 ? 1 : 0) + 2 / px;
    const zone = { x0: vue.x0 - marge, y0: vue.y0 - marge, x1: vue.x1 + marge, y1: vue.y1 + marge };
    // Un seul coin de l'écran sera recomposé : la carte garde sa place et ses flammes, pour s'accorder au reste.
    const instant = coin && c && !this.flammesNeuves ? c.temps : this.temps;
    if (coin && c) {
      Object.assign(zone, c.zone);
      px = c.px;
      allumer(instant);
    }
    // Par pas de seize : la texture garde sa taille quand le zoom varie.
    const l = Math.ceil(((zone.x1 - zone.x0) * px) / 16) * 16;
    const h = Math.ceil(((zone.y1 - zone.y0) * px) / 16) * 16;
    zone.x1 = zone.x0 + l / px;
    zone.y1 = zone.y0 + h / px;
    this.carte = { zone, px, image: this.image, nuit: env.nuit, cle: this.eclairee!.cleLumieres, mobiles, temps: instant, places };
    const camera = [(2 * px) / l, (2 * px) / h, (-2 * zone.x0 * px) / l - 1, (-2 * zone.y0 * px) / h - 1] as const;
    // La carte de lumière se peint en entier, à part.
    this.coins = null;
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
    if (instant !== this.temps) allumer(this.temps);
    this.coins = coin;
    gl.disable(gl.SCISSOR_TEST);
  }

  // ---------------------------------------------------------------- Guides

  /** Refait la liste des étiquettes quand une pancarte, son texte ou un toit a changé. Celles qui restent gardent leur place. */
  private releverEtiquettes(etat: EtatJeu, { noms, pancartesDeLieu }: Pick<Affichage, 'noms' | 'pancartesDeLieu'>): void {
    const fermees = etat.maisons.filter((m) => (this.toits.get(m.id)?.t ?? 1) > 0.5);
    const auFond = this.etageVise < -1;
    const toits = fermees.map((m) => `${m.id}:${m.x},${m.y},${m.angle}`).join() + (auFond ? '|fond' : '');
    const v = this.sourcesEtiquettes;
    if (v && v.exterieurs === etat.exterieurs && v.traces === etat.traces && v.toits === toits && v.noms === noms && v.pancartesDeLieu === pancartesDeLieu) return;
    this.sourcesEtiquettes = { exterieurs: etat.exterieurs, traces: etat.traces, toits, noms, pancartesDeLieu };
    const anciennes = new Map(this.etiquettes.map((e) => [e.id, e]));
    this.regle ??= document.createElement('canvas').getContext('2d')!;
    const regle = this.regle;
    regle.font = POLICE;
    const mesurer = (t: string): number => regle.measureText(t).width;
    const res: Etiquette[] = [];
    const ajouter = (id: string, texteBrut: string | undefined, x: number, y: number, haut: number): void => {
      const texte = texteBrut?.trim();
      if (!texte || auFond) return;
      // Sous un toit fermé, on ne voit pas la pancarte : pas d'étiquette non plus.
      if (fermees.some((m) => this.piecesMonde(m).some((p) => contient(p, { x, y })))) return;
      const a = anciennes.get(id);
      const mesure = a?.texte === texte ? a.mesure : mesurerEtiquette(texte, mesurer);
      res.push(Object.assign(a ?? { id, choisie: false, active: false, placee: false, etage: 0, presence: 0, opacite: 0, pied: 0, gauche: 0, sommet: 0, px: 0, py: 0, distance: 0 }, { texte, mesure, x, y, haut }) as Etiquette);
    };
    for (const e of etat.exterieurs) {
      if (!e.texte || pancartesDeLieu?.has(e.id)) continue;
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
    for (const n of noms ?? []) {
      const avant = res.length;
      ajouter(`n:${n.id}`, n.texte, n.x, n.y, n.haut);
      if (res.length > avant) res.at(-1)!.nom = true;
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
      this.dessiner(n * 6, 6, f.place(n * 6, 6));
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
    const { monde } = this;
    if (affichage.grille && !(monde && monde.loin > 0.5)) {
      const pas = Math.max(0.05, affichage.pasGrille ?? 0.5);
      const fondu = (m: number, a: number, b: number): number => adoucir(Math.max(0, Math.min(1, (m * this.cam.echelle - a) / (b - a))));
      const [ax, ay, bx, by] = this.repere();
      this.fluxGrille.vider();
      const bande = (x0: number, y0: number, x1: number, y1: number): void => {
        for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]] as const) this.fluxGrille.ajouter(x * ax + bx, y * ay + by, x, y);
      };
      if (!etat.carte) bande(0, 0, largeur, hauteur);
      else {
        // Seulement chez soi : c'est là qu'on bâtit. Les lignes de cases pareilles ne font qu'une bande.
        const { lignes } = etat.carte.possede;
        const fin = Math.min(lignes.length, Math.ceil(this.zone.y1));
        for (let y = Math.max(0, Math.floor(this.zone.y0)); y < fin; ) {
          let n = y + 1;
          while (n < fin && (lignes[n] === lignes[y] || lignes[n]!.join() === lignes[y]!.join())) n++;
          const l = lignes[y]!;
          for (let i = 0; i < l.length; i += 2) bande(l[i]!, y, l[i + 1]!, n);
          y = n;
        }
      }
      const u = this.utiliser(outils.grille);
      gl.uniform1f(u.uPas!, pas);
      gl.uniform1f(u.uPx!, px);
      gl.uniform1f(u.uRatio!, k);
      const [r, v, b] = versRvb(melanger(PALETTE.encre, '#cfc6ee', env.nuit > 0.5 ? 1 : 0));
      gl.uniform3f(u.uCouleur!, r, v, b);
      gl.uniform3f(u.uForces!, 0.17 * fondu(pas, 9, 18), 0.3 * fondu(1, 8, 16), 0.42);
      this.fluxGrille.envoyer();
      if (this.fluxGrille.n) this.dessiner(0, this.fluxGrille.sommets);
    }

    const g = this.fluxGuides;
    g.vider();
    const bord = [{ x: 0, y: 0 }, { x: largeur, y: 0 }, { x: largeur, y: hauteur }, { x: 0, y: hauteur }].map(versPx);
    if (!etat.carte) for (const [demi, c] of [[1.7, [0.1, 0.06, 0.07, 0.6]], [0.6, [1, 0.93, 0.76, 0.5]]] as const) bord.forEach((p, i) => ligne(g, p, bord[(i + 1) % 4]!, demi * k, c));
    if (etat.carte) {
      if (monde && monde.loin > 0) this.symboles(g, etat, versPx, adoucir(monde.loin), versRvb(env.ambiance));
      // Limite de chez soi : un liseré clair sur un trait sombre, qui suit les cases.
      const traits = [...traitsVus(contourMasque(etat.carte.possede), this.zone)].map(([x0, y0, x1, y1]) => [versPx({ x: x0, y: y0 }), versPx({ x: x1, y: y1 })] as const);
      for (const [demi, c] of [[1.9, [0.13, 0.08, 0.06, 0.5]], [0.8, [1, 0.9, 0.62, 0.92]]] as const) {
        // Chaque trait déborde de sa demi-largeur : les coins des escaliers sont pleins.
        for (const [a, b] of traits) {
          const [dx, dy] = a.x === b.x ? [0, demi * k] : [demi * k, 0];
          ligne(g, { x: a.x - dx, y: a.y - dy }, { x: b.x + dx, y: b.y + dy }, demi * k, c);
        }
      }
      // Travaux demandés, pas encore commencés : un rond pointillé au pied de l'arbre ou du rocher.
      if ((!monde || monde.loin < 0.5) && this.etageMontre > -2) for (const q of this.recolte.designes) {
        if (!seTouchent({ x0: q.x - q.r, y0: q.y - q.r, x1: q.x + q.r, y1: q.y + q.r }, this.zone) || !estDecouvert(etat, q.x, q.y)) continue;
        const r = Math.max(q.r, 7 / this.cam.echelle);
        for (let i = 0; i < 24; i += 2) {
          const [a, b] = [i, i + 1.2].map((n) => versPx({ x: q.x + Math.cos((n / 12) * Math.PI) * r, y: q.y + Math.sin((n / 12) * Math.PI) * r })) as [Vec, Vec];
          ligne(g, a, b, 2.2 * k, [0.13, 0.08, 0.06, 0.6]);
          ligne(g, a, b, 1.1 * k, [1, 0.8, 0.35, 1]);
        }
      }
      const chez = this.fanion !== null && (!monde || monde.loin < 0.5) ? etat.maisons.find((m) => m.id === this.fanion) : undefined;
      if (chez) peindreFanion(g, versPx(faiteDe(chez, () => this.toitMonde(chez))), hauteurFanion(this.cam.echelle) * k, versRvb(env.ambiance), couleursDuFanion(etat));
      for (const z of affichage.zonesDeTous ?? []) peindreZone(g, z, this.zone, versPx, k);
      if (affichage.zonePeinte) peindreZone(g, affichage.zonePeinte, this.zone, versPx, k);
    }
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
      if (!this.coins) return this.dessiner(premier, nombre);
      // Trait par trait : la plupart ne passent pas par ce que l'on refait.
      for (let i = premier; i < premier + nombre; i += 6) this.dessiner(i, Math.min(6, premier + nombre - i), g.place(i, Math.min(6, premier + nombre - i)));
    };
    g.envoyer();
    if (!monde || monde.loin < 0.5) this.peindreSignes(versPx);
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
      this.dessiner(i * 6, 6, this.fluxTextes.place(i * 6, 6));
    });
  }
}

const joursDe = (etat: EtatJeu): number => (etat.horloge.jour ?? 0) + etat.horloge.heure / 24;
const dansBoite = (a: Boite, b: Boite): boolean => a.x0 >= b.x0 && a.y0 >= b.y0 && a.x1 <= b.x1 && a.y1 <= b.y1;
const MILIEU: Boite = { x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5 };
/** Les tuiles du sol n'appartiennent à aucun objet : cet acteur factice les porte dans la scène. */
const SOL = {
  pose: { id: 'sol', cle: 'sol', cleSansAngle: 'sol', sujet: { genre: 'sol', largeur: 0, hauteur: 0, graine: 0 }, x: 0, y: 0, angle: 0 },
  s: { retouche: null, neuve: false },
  c: 1, sn: 0, tourne: false, taille: 1, toit: 1, interieur: true,
} as unknown as Acteur;
/** Côté (px) des carreaux de l'écran que l'on refait autour de ce qui bouge. */
const CARREAU_GENS = 16;
/** L'atlas des `Devant` : tant de blocs par rangée. */
const COLONNES_DEVANT = 4;
/** Dans une foule, tant de gens par image redemandent s'ils sont à l'ombre quand seul le décor a changé. */
const RENSEIGNES = 12;
/** Côté (m) des cases où l'on range ce qui couvre ou ombrage les gens. */
const CASE_VOISINS = 4;
const SANS_VOISIN: { dessus: readonly number[]; ombres: readonly number[] } = { dessus: [], ombres: [] };
/** Quelqu'un que rien ne couvre. */
const SANS_DEVANT = [-1, 0, 0, 0, 0, 0] as const;
/** Au-delà de tant de rectangles, tout l'écran revient moins cher. */
const COINS_MAX = 400;
/** Un bloc neuf se pose en ce temps (ms). */
const FONDU_BLOC = 170;
/** Au plus, un bloc peint attend ses voisins ce temps-là avant de se montrer (ms). */
const PATIENCE_BLOCS = 300;
/** Regroupe les blocs neufs par âge voisin : quelques passes suffisent. */
function naissants(l: readonly { age: number; poser: () => void }[]): { age: number; blocs: { poser: () => void }[] }[] {
  const res = new Map<number, { age: number; blocs: { poser: () => void }[] }>();
  for (const q of l) {
    const k = Math.ceil(q.age * 5);
    const g = res.get(k);
    if (g) g.blocs.push(q);
    else res.set(k, { age: k / 5.001, blocs: [q] });
  }
  return [...res.values()];
}
/** `t:rue/120` et `t:rue/130` sont deux tronçons de la même rue. */
const memoireCarte = (): number => {
  const go = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  return go <= 2 ? 64 : go <= 4 ? 96 : 120;
};
/** Ce qui paraît avec le sol, sans attendre le reste : un chemin ne se montre jamais sans son pont. */
const avecLeSol = (s: Sujet): boolean => s.genre === 'pont';
const faites = new WeakMap<PlanMaison, Vec>();
/** Contours du toit fermé dans le monde, égout compris. */
export function toitDe(plan: PlanMaison): readonly Vec[][] {
  const debord = TOITS[plan.toit]?.debord ?? 0.44;
  // Une cour intérieure tourne dans l'autre sens : elle reste sombre.
  const tours = contoursExterieurs(segmentsMur(plan));
  const sens = Math.sign(aire(tours.reduce((a, b) => (Math.abs(aire(b)) > Math.abs(aire(a)) ? b : a), tours[0] ?? [])));
  return tours.filter((c) => Math.sign(aire(c)) === sens).map((c) => decaler(c, debord).map((q) => versMonde(plan, q)));
}
/** Le faîte d'un toit : le point le plus loin de ses bords, et le plus près du milieu s'il y en a plusieurs. */
export function faiteDe(plan: PlanMaison, toit: () => readonly Vec[][]): Vec {
  let p = faites.get(plan);
  if (!p) {
    const contours = toit();
    const b = boite(contours.flat());
    const m = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    const pas = Math.max(0.25, Math.max(b.x1 - b.x0, b.y1 - b.y0) / 40);
    p = m;
    let mieux = -Infinity;
    for (let y = m.y - Math.floor((m.y - b.y0) / pas) * pas; y <= b.y1; y += pas) for (let x = m.x - Math.floor((m.x - b.x0) / pas) * pas; x <= b.x1; x += pas) {
      const note = Math.max(...contours.map((c) => distanceAuBord(c, { x, y }))) - 0.02 * Math.hypot(x - m.x, y - m.y);
      if (note > mieux) [mieux, p] = [note, { x, y }];
    }
    faites.set(plan, p);
  }
  return p;
}
const placees = new WeakMap<PlanMaison, readonly { id: string; ou: Vec; largeur: number; libre: boolean }[]>();
/** Portes et fenêtres d'un bâti, dans le monde. Gardé : les placer demande de suivre tous les murs. */
function ouverturesDe(plan: PlanMaison): readonly { id: string; ou: Vec; largeur: number; libre: boolean }[] {
  let l = placees.get(plan);
  if (!l) placees.set(plan, (l = placerOuvertures(plan).map(({ ouverture, centre, largeur, segment }) => ({ id: ouverture.id, ou: versMonde(plan, centre), largeur, libre: segment.type === 'libre' || !plan.pieces.length }))));
  return l;
}
const familleDe = (id: string): string => (id.startsWith('t:') ? id.split('/')[0]! : id);
const memePlace = (a: Partie, b: Partie): boolean => a.couche === b.couche && a.boite.x0 === b.boite.x0 && a.boite.y0 === b.boite.y0 && a.boite.x1 === b.boite.x1 && a.boite.y1 === b.boite.y1;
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
