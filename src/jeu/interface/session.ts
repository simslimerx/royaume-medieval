import { ficheExterieur } from '../../donnees/exterieur';
import { ficheTas } from './tas';
import { effetsCiel } from './ciel';
import { type GenreMur, type ResultatDetaille, basculerBattant, battantDe, boiteTerrain, changerTexte, contourCible, contourMaison, batiDe, contourMur, contourNature, debroussailler, lieuxDecouverts, maisonDe, maisonDePancarte, memeCible, memeTouche, mursSous, natureSous, pancartesDe, pieceSous, poseMonde, barrerPorte, debarrerPorte, deplacerMeuble, poserMeuble, supprimerExterieur, supprimerMaison, supprimerMeuble, texteDe, casesPinceauSol, pontSous, porteUnNom, poigneesMurs, quoiSous, segmentsMur, portailSous, versMonde } from '../../modele';
import { projeter } from '../../modele/geometrie';
import type { Vec } from '../../rendu/contrat';
import { type Boite, boite } from '../../rendu/formes';
import type { Affichage, Cible, CibleNature, EtatJeu, Marque, ZonePeinte } from '../contrat';
import { seuilsVueLointaine } from '../moteur/camera';
import { Familles } from './familles';
import { AttenteToits } from './attenteToits';
import { CameraJeu } from './camera';
import { LIT_CARAVANE, PIECES } from '../../simulation/donnees/caravane';
import { premiereMaison } from './devis';
import { type ChoixSol, avecPlancher } from './plancher';
import { nomsSurLaCarte } from './lieux';
import { Nommer } from './nommer';
import { Roulette } from './roulette';
import { Dictee } from './dictee';
import type { DeuxDoigts, EcouteurGestes } from './gestes';
import { Partie, garderVu } from './magasin';
import { Promeneur } from './promeneur';
import { direDecouverte, direNature } from './nature';
import type { SujetGens } from './royaume/outils';
import type { EcranRoyaume } from './royaume/rubriques';
import { refuserCreux } from './creux';
import { CREUSER, type Travail } from './outils/pinceau';
import { actionsNature } from './actions';
import { Construire } from './construire/etat';
import { retenirStyle } from './construire/changer';
import { CHAMP, type Case, type IdSection, caseDeMain, caseDuTravail, outilDe } from './construire/sections';
import { aPlat, meubleSous } from './outils/emprise';
import { Placement } from './outils/placement';
import { PontTire } from './outils/pont';
import type { Posable } from './outils/poser';
import { gommerSol, nappeDeSol, solDehorsEn } from './nappe';
import { lieuMine } from './mine';
import { RecolteMinerale } from './minerai';
import { batir } from './outils/batir';
import { type CibleAgir } from './fiches';
import { RegardEtages } from './etages';
import { type Pan, panSous } from '../../modele/balustrade';
import { liaisonSous, lucarneSous } from '../../modele/chantier-etages';
import { ECHELLE_NIVEAUX, RegardNiveaux } from './niveaux-maison';
import { MA_FAMILLE_BRANCHEE } from './ajouts';
import { MaFamille } from './maFamille';
import { creerChamp, nomsReunis, type IdCulture, allerA, envoyerAEtage, acheterTerrain, devisAchat, besoinsActifs, culturesActives, peutDeplacerMaison, caravane, estCouverte, estFait, empieteChezEux, toucheAuGage, maisonsDesFamilles } from './lectures';
import { direCout, fautDemander } from './demander';
import type { QuestionCarte } from './questionCarte';
import { Brosse, type ModeSol } from './outils/brosse';
import { deplacer, essaiDeplacer } from './outils/deplacer';
import { jardin } from './outils/jardin';
import { meubler } from './outils/meubler';
import { attraper, prises, tirer, vuePrise } from './outils/poignees';
import { attraperPoteau, rondsDesPoteaux, tirerPoteau } from './outils/poteaux';
import { Pinceau, rondPinceau } from './outils/pinceau';
import { gestePoser, toucherAvec } from './outils/poser';
import { collectionDeReperes, rondsDesCollets } from './reperes';
import { battantEn, portailEn, regarder } from './outils/regarder';
import { terrain } from './outils/terrain';
import { RotationDeux } from './outils/tourner';
import { Traceur, enChaine } from './outils/tracer';
import { type GesteOutil, type Main, type NomOutil, type Onglet, type Outil, enSerie } from './outils/types';
import { type Choisie, Selection, type Touchee, enChoisie, enMaison, estPartieDeMur, maisonDeCible, nombreHalles, nombrePieces, ongletDe, portailDe, seTourne } from './selection';

export type NomTiroir = 'construire' | 'teinte' | 'menu' | 'meuble' | 'carte' | 'battants' | 'portail' | 'recolte';

export interface Guides {
  marques: readonly Marque[];
  /** État provisoire montré pendant un geste. */
  apercu?: EtatJeu;
  /** Chose entourée pendant le geste ; absente : la sélection ; null : rien. */
  cible?: Cible | null;
}

/** Ce que l'on dit la première fois qu'en Construire on touche ce qui n'y répond pas. */
const SOURDS = {
  gens: 'En Construire, on ne parle à personne : passe en Agir pour lui parler.',
  choses: 'En Construire, cela ne répond pas : passe en Agir pour t’en occuper.',
} as const;

export interface Avis {
  texte: string;
  ton: 'info' | 'limite';
  /** Secondes restantes. */
  reste: number;
  /** Se voit même quand un petit menu est ouvert. */
  devant?: true;
}

/** Première phrase d'un message qui en colle plusieurs. */
export const unePhrase = (texte: string): string => /^.*?[.!?](?=\s+\p{Lu})/u.exec(texte)?.[0] ?? texte;

const OUTILS: Record<NomOutil, Outil> = { regarder, agir: regarder, batir, meubler, jardin, terrain };
/** En deçà (px par mètre), un arbre est trop petit pour être touché. */
const ECHELLE_NATURE = 6;
/** En visite, un arbre se touche de plus près (px) : entre deux troncs, c'est le sol que l'on vise, pour y aller. */
const PORTEE_VISITE = 6;
/** Une pancarte en cours d'écriture. Le texte n'est enregistré qu'à la validation : un seul pas. */
export interface Ecriture {
  cible: Choisie;
  base: EtatJeu;
  retenu: EtatJeu | null;
}

/** Une plante n'attend pas six heures : elle s'en va tout de suite, et ne rend rien. */
const PLANTES: ReadonlySet<string> = new Set(['arbre', 'vegetation', 'fleurs']);
/** Une chose déjà bâtie vient-elle de disparaître du plan ? */
function ote(avant: EtatJeu, apres: EtatJeu): boolean {
  const parti = (a: readonly { id: string }[], b: readonly { id: string }[]): string[] => (a === b ? [] : a.filter((x) => !b.some((y) => y.id === x.id)).map((x) => x.id));
  return parti(avant.maisons, apres.maisons).some((id) => estCouverte(avant, avant.maisons.find((m) => m.id === id)!)) || [...parti(avant.meubles, apres.meubles), ...parti(avant.exterieurs, apres.exterieurs).filter((id) => !PLANTES.has(ficheExterieur(avant.exterieurs.find((e) => e.id === id)!.type)?.categorie ?? ''))].some((id) => estFait(avant, id));
}

/** Tout ce que l'on vient d'enlever sort de la réserve, et y retourne. */
function ranges(avant: EtatJeu, apres: EtatJeu): boolean {
  if (avant.meubles === apres.meubles || avant.maisons !== apres.maisons || avant.exterieurs !== apres.exterieurs) return false;
  const partis = avant.meubles.filter((x) => !apres.meubles.some((y) => y.id === x.id));
  return partis.length > 0 && partis.every((x) => avant.simulation?.faits?.some((f) => f.id === x.id && f.sorti) || avant.simulation?.ranges?.some((q) => q.id === x.id));
}

/** Le doigt à moins de 40 px du bord de la zone libre fait défiler la carte. */
const BORD = 40;
const DUREE_REBOND = 0.3;
/** Un objet en main : le bas de son bandeau et d'Annuler (px), et la place de la petite carte, téléphone debout. */
const EN_MAIN = { haut: 126, bas: 78 };
/** Pixels par mètre où l'on pose un meuble sans se tromper ; une grande maison se montre de plus loin, entière. */
const ECHELLE_POSER = 64;
/** Deux doigts : à partir d'où l'on est sûr qu'ils tournent (rad), s'écartent (logarithme du rapport) ou glissent ensemble (px). */
const TOURNER = (13 * Math.PI) / 180;
const PINCER = 0.1;
/** Au-delà (×0,85 ou ×1,18), ce n'est plus une rotation. */
const ECART_TOURNER = 0.165;
const GLISSER_DEUX = 26;

const ROCHE = 'Rien que de la roche ici. Tiens le doigt sur une galerie.';
/**
 * Le chef de l'interface, sans aucun élément de page : reçoit les gestes, les confie à l'outil en cours,
 * et dit au moteur quoi afficher. Les barres et tiroirs lisent son état et appellent ses commandes.
 */
/** Annuler ou Refaire, trop tard pour rendre l'ouvrage tel quel. */
const A_REBATIR = 'Ce n’est plus là : touche Bâtir pour le remettre.';
/** Une vigne, et rien d'autre. */
const VIGNE_PERDUE = 'Cette vigne est arrachée depuis trop longtemps : touche Bâtir pour la replanter.';

export class Session implements EcouteurGestes {
  outil: NomOutil = 'regarder';
  /** Le tiroir de Construire, et l'ouvrage en cours. */
  readonly construire = new Construire(this);
  /** « Placer » : la chose se montre, et attend « Bâtir ». */
  placement: Placement | null = null;
  /** Un pont que l'on tire d'une rive à l'autre. */
  pont: PontTire | null = null;
  /** La chose en main sort du tiroir sous le doigt : elle le suit d'où qu'il parte. */
  duTiroirAuDoigt = false;
  /** Bâtir : on bouge et on tourne la maison d'un bloc. */
  maisonEntiere = false;
  /** Prendre un autre outil abandonne la chaîne de coins en cours ; changer de modèle, non. */
  private enMain: Main | null = null;
  get main(): Main | null {
    return this.enMain;
  }
  set main(m: Main | null) {
    const avant = this.enMain;
    this.enMain = m;
    if (!m || (this.placement && m.genre !== this.placement.main.genre)) this.placement = null;
    else if (this.placement && m !== this.placement.main) this.placement.revoir(m as Posable);
    if (m?.genre !== 'pont') this.pont = null;
    if (m?.genre !== 'sol' && avant?.genre === 'sol') this.brosse.survoler(null);
    if (m?.genre !== avant?.genre || (m?.genre === 'trace' && avant?.genre === 'trace' && m.type !== avant.type)) this.trace.recommencer(m);
  }
  /** Outil Mur : muret ou poteaux ; null, mur plein. */
  hauteur: GenreMur | null = null;
  tiroir: NomTiroir | null = null;
  aimant = true;
  /** Derniers matériaux choisis : les prochaines pièces les reprennent. */
  materiaux: { sol?: string; mur?: string; toit?: string } = {};
  /** Le sol d'une maison tracée quand le joueur n'en a pas choisi : le plancher de la caravane tant qu'il y en a, sinon celui du modèle. */
  get solTrace(): string | undefined {
    return this.materiaux.sol ?? (this.partie.niveau ? 'bois' : undefined) ?? (this.vit && (caravane(this.partie.etat)?.reste.plancher ?? 0) >= 1 ? 'bois' : undefined);
  }
  /** Derniers modèles de porte et de fenêtre choisis : les prochaines les reprennent. */
  readonly styles: { porte: string; fenetre: string } = { porte: 'porte_planches', fenetre: 'volet_bois' };
  /** Dernier portillon choisi : lui ne va que dans un muret. */
  portillon = 'portillon_lattes';
  readonly selection = new Selection();
  readonly camera: CameraJeu;
  readonly pinceau = new Pinceau();
  /** Outil Sol : peindre une terrasse, une cour, ou changer le sol d'une pièce. */
  readonly brosse = new Brosse();
  /** Tracés de coin en coin : murs, murets, clôtures, haies, chemins peints. */
  readonly trace = new Traceur(this);
  /** Sur la carte : le personnage du joueur, qui va où l'on touche. */
  readonly promeneur: Promeneur;
  /** Sur la carte : ce qu'on récolte, et la petite carte d'un arbre ou d'un rocher. */
  readonly recolte = new RecolteMinerale(this);
  /** L'étage que l'on regarde, dans un lieu qui en a plusieurs. */
  readonly familles = new Familles(this);
  readonly maFamille = new MaFamille(this);
  readonly etages = new RegardEtages(this, lieuMine);
  /** Le niveau des maisons que l'on regarde : le même partout. */
  readonly niveaux = new RegardNiveaux(this);
  /** Agir : le petit menu qui paraît quand on tient le doigt sur une chose. */
  readonly roulette = new Roulette(this);
  /** Un meuble à la place d'un autre : la page demande que faire de l'ancien. */
  demanderAncien: (x: { meubleId: string; type: string; modele?: number }) => void = (x) => this.remplacerMeuble(x.meubleId, x);
  /** Dernière porte, fenêtre ou portillon choisis : les prochains les reprennent. */
  retenirStyle(id: string): void {
    retenirStyle(this, id);
  }
  /**
   * Un meuble plus riche à la place de celui-ci, en un seul pas d'annulation. `garder` : l'ancien se pousse à côté, choisi, prêt à être tiré
   * ailleurs ; sinon il est démonté et rend la moitié de ses matériaux.
   */
  remplacerMeuble(meubleId: string, x: { type: string; modele?: number }, garder = false): void {
    const { etat } = this.partie;
    const m = etat.meubles.find((q) => q.id === meubleId);
    if (!m) return;
    const { x: px, y: py, angle } = poseMonde(etat, m);
    const neuf = { type: x.type, modele: x.modele ?? 0, point: { x: px, y: py }, angle };
    const pousse = garder ? this.pousserACote(etat, meubleId, neuf) : null;
    if (garder && !pousse) return this.avis('Pas la place de garder l’ancien à côté : fais de la place, ou démonte-le.', 'limite', true);
    const sans = supprimerMeuble(etat, meubleId);
    const r = pousse ?? (sans.ok ? poserMeuble(sans.etat, neuf) : sans);
    if (r.ok) {
      this.appliquer(r);
      if (garder) this.selection.choisir({ genre: 'meuble', meubleId });
      return this.avis(garder ? 'Le nouveau est en place. Tire l’ancien où tu veux.' : this.vit ? 'Le nouveau prend sa place ; l’ancien rend la moitié de ses matériaux.' : 'C’est changé.', 'info', true);
    }
    // Plus grand que l'ancien : il ne tient pas là.
    this.selection.choisir(null);
    this.placer({ genre: 'meuble', type: x.type, modele: x.modele ?? 0, ...(x.modele !== undefined && { fixe: true }) });
    this.avis('Il ne tient pas à la place de l’ancien : pose-le ailleurs, puis enlève l’ancien.', 'info', true);
  }
  /** L'ancien au plus près de sa place, et le nouveau exactement là où il était ; null s'il n'y a pas la place des deux. */
  private pousserACote(etat: EtatJeu, meubleId: string, neuf: Parameters<typeof poserMeuble>[1]): ResultatDetaille | null {
    const { x, y } = neuf.point;
    for (let d = 0.6; d <= 6; d += 0.4) for (let k = 0; k < 12; k++) {
      const p = { x: x + Math.cos((k * Math.PI) / 6) * d, y: y + Math.sin((k * Math.PI) / 6) * d };
      const loin = deplacerMeuble(etat, meubleId, p);
      const la = loin.ok && loin.etat !== etat ? loin.etat.meubles.find((q) => q.id === meubleId) : undefined;
      // Un meuble repoussé contre le nouveau ne serait pas « à côté » : on veut vraiment l'endroit visé.
      if (!loin.ok || !la || Math.hypot(poseMonde(loin.etat, la).x - p.x, poseMonde(loin.etat, la).y - p.y) > 0.5) continue;
      const r = poserMeuble(loin.etat, neuf);
      const mis = r.ok ? r.etat.meubles[r.etat.meubles.length - 1]! : null;
      if (r.ok && Math.hypot(poseMonde(r.etat, mis!).x - x, poseMonde(r.etat, mis!).y - y) < 0.4) return r;
    }
    return null;
  }
  /** Bâtir : un sol peint ou un pont que l'on vient de toucher, pour le changer ou l'enlever. */
  solChoisi: { sol: string; ici: Vec; pont?: string } | null = null;
  /** Une échelle, un escalier ou une lucarne que l'on vient de toucher dans Construire. */
  hautChoisi: { maisonId: string; liaisonId?: string; lucarneId?: string; /** Un pan de balustrade du niveau montré. */ pan?: Pan; ici: Vec } | null = null;
  /** Où l'on a touché le champ choisi. */
  ouChamp: Vec | null = null;
  /** Un champ que l'on vient de toucher dans Construire. */
  champChoisi: { parcelleId: string } | { preId: string } | null = null;
  private solEn(p: Vec): Session['solChoisi'] {
    const { etat } = this.partie;
    const pont = pontSous(etat, p);
    const sol = pont?.sol ?? solDehorsEn(etat, p);
    return sol ? { sol, ici: p, ...(pont && { pont: pont.id }) } : null;
  }
  /** Enlève le pont choisi, ou toute la nappe de ce sol-là, d'un seul pas. */
  enleverSol(): void {
    const q = this.solChoisi;
    const { etat } = this.partie;
    if (!q) return;
    this.solChoisi = null;
    const pont = etat.ponts?.find((x) => x.id === q.pont);
    this.appliquer(gommerSol(etat, pont ? casesPinceauSol(etat, [pont.a, pont.b], pont.largeur) : nappeDeSol(etat, q.ici, q.sol)), false);
  }
  /** Barre ou débarre une porte, un portail : un ordre, sans pas d'annulation. */
  barrer(id: string): void {
    const { etat } = this.partie;
    const barree = !!battantDe(etat, id)?.barree;
    const r = (barree ? debarrerPorte : barrerPorte)(etat, id);
    if (!r.ok) return this.avis(r.raison, 'limite');
    this.partie.vivre(r.etat);
    this.vibrer(8);
    this.version++;
    this.avis(barree ? 'Débarré.' : 'Barré : personne ne l’ouvre plus.');
  }
  /** Un chantier que l'on ne veut plus : la chose s'enlève, et Annuler la fait revenir. */
  /** Le gibier sous ce point (m), et où l'écran en montre les bêtes. Fournis par la page : seul le dessin sait où elles sont. */
  gibierSous: (p: Vec, tolerance: number) => string | null = () => null;
  gibierVu: (groupeId: string) => readonly { x: number; y: number; r: number }[] = () => [];
  abandonner(c: CibleAgir): void {
    const { etat } = this.partie;
    const r = 'meubleId' in c ? supprimerMeuble(etat, c.meubleId) : 'exterieurId' in c ? supprimerExterieur(etat, c.exterieurId) : 'maisonId' in c ? supprimerMaison(etat, c.maisonId) : null;
    if (r && this.appliquer(r, false)) this.avis('Chantier abandonné.');
  }
  /** Une question avant ce qui ne s'annule pas ; posée par la page. */
  annoncer: (titre: string, texte: string, oui: string, suite: () => void) => void = (_titre, _texte, _oui, suite) => suite();
  /** Le petit menu ouvert pose lui-même sa question, sous l'action touchée, plutôt que dans une fenêtre. */
  surPlace: Session['confirmer'] | null = null;
  confirmer: (titre: string, texte: string, oui: string, suite: () => void) => void = (_t, _x, _o, suite) => suite();
  /** La carte « Ce que je fais » du personnage est ouverte. */
  fileOuverte = false;
  /** La loupe d'un tiroir de Construire est ouverte : son champ remplace les onglets. */
  cherche = false;
  /** Un panneau flotte sur la carte : les annonces se replient, et rien ne passe dessous. */
  get panneau(): boolean {
    return this.roulette.ouverte || this.fileOuverte;
  }
  montrerFile(oui: boolean): void {
    if (oui) {
      this.familles.fermer();
      this.maFamille.fermer();
      this.roulette.fermer();
      this.tiroir = null;
    }
    this.fileOuverte = oui;
    this.version++;
  }
  /** Dire ses ordres sur la carte : un coin choisi au doigt, ou montrer à quelqu'un quoi faire. */
  readonly dictee = new Dictee(this);
  /** Ouvre la page Royaume sur un onglet, et sur ce qui concerne quelqu'un ; fourni par la page. */
  ouvrirRoyaume: (ecran: EcranRoyaume, sujet?: SujetGens) => void = () => {};
  /** Une page de Royaume est à l'écran. */
  pageOuverte: () => boolean = () => false;
  /** Et c'est Commerce qu'elle montre. */
  commerceOuvert: () => boolean = () => false;
  /** Une réponse donnée hors de la carte, sur un parchemin : la vie des gens, sans pas d'annulation. `dit` : la phrase quand c'est fait. */
  repondre<R extends { ok: true; etat: EtatJeu; avis?: string } | { ok: false; raison: string }>(commande: (etat: EtatJeu) => R, dit = ''): R {
    const r = this.partie.ordonner(commande);
    this.nouvelleAction();
    this.avis(r.ok ? (r.avis ?? dit) : r.raison, r.ok ? 'info' : 'limite', true);
    this.version++;
    return r;
  }
  /** Arbre, rocher, buisson sauvage ou lieu touché : on le montre et on l'explique, rien de plus. */
  nature: CibleNature | null = null;
  guides: Guides = { marques: [] };
  message: Avis | null = null;
  vibrer: (ms: number) => void = () => {};
  /** Regarder : maisons que le joueur a ouvertes. Il les retrouve en revenant de Construire. */
  readonly toits = new Set<string>();
  /** Toits qui tardent à s'ouvrir, l'intérieur n'étant pas prêt. */
  readonly attente = new AttenteToits();
  /** Les toits ouverts ont changé ; `premier` : la première maison ouverte. Fourni par la page, qui s'en souvient. */
  toitsChanges: (premier: boolean) => void = () => {};
  /** Le joueur vient de toucher une porte ou des volets : plus besoin de le lui apprendre. */
  porteTouchee: () => void = () => {};
  /** Regarder : pancarte dont on lit le texte, même de loin. */
  lue: Cible | null = null;
  /** Le joueur se sert d'une souris : elle a le double-clic, là où le doigt a l'appui long. */
  souris = false;
  /** Présentation de l'ordinateur (`bureau.ts`) : colonne à droite, panneaux à côté, fenêtres au clic. */
  bureau = false;
  /** Où l'on a cliqué quelqu'un ou quelque chose (m) : sa petite carte se pose à côté. */
  ancre: Vec | null = null;
  /** Garde une maison dans les plans du joueur : demande son nom, donc fourni par la page. */
  garderPlan: (maisonId: string) => void = () => {};
  /** Augmente quand un bouton ou un tiroir doit être revu. */
  version = 0;
  geste: GesteOutil | null = null;
  ecriture: Ecriture | null = null;
  private doigt: Vec = { x: 0, y: 0 };
  private carteAuDoigt = false;
  /** Un objet tiré d'un tiroir ne compte qu'une fois arrivé sur la carte. */
  private surCarte = false;
  /** Le défilement au bord attend que le doigt soit d'abord passé au large du bord. */
  private auLarge = false;
  private deuxDoigts: { mode: 'attente' | 'carte'; facteur: number; centre: Vec } | { mode: 'tourner'; r: RotationDeux; angle: number; retard: number; centre: Vec } | null = null;
  private dernierDeux: 'carte' | 'tourner' = 'carte';
  private longue: Choisie | null = null;
  /** L'appui long vient d'ouvrir Construire : le reste du geste ne bouge que la carte. */
  private muette = false;
  /** Remet comme avant le toit ou la porte que le toucher précédent a basculés : un double-clic voulait autre chose. */
  private rebasculer: (() => void) | null = null;
  private rebond = 0;
  private memoMarques: { cle: string; apercu: EtatJeu; marques: readonly Marque[] } | null = null;

  /** Les pancartes des lieux, leurs noms, et la question avant d'en effacer un. */
  readonly nommer = new Nommer(this);

  constructor(readonly partie: Partie = new Partie()) {
    this.camera = new CameraJeu(partie.etat.terrain, () => boiteTerrain(partie.etat));
    this.connus = new Set(partie.neuve ? [] : lieuxDecouverts(partie.etat).map((l) => l.id));
    this.promeneur = new Promeneur(this);
    // Un geste qui prend son nom à un lieu attend « Oui ».
    // Un tracé, lui, ne prend rien tant qu'il n'est pas bâti : la question vient à « Bâtir » (`Construire.terminer`).
    partie.permis = (avant, apres) => !(this.nommer.retenu = false) && this.permis(avant, apres) && ((partie.enBrouillon && !partie.engage(avant, apres)) || !this.nommer.perdrait(avant, apres));
    partie.depasse = () => { this.avis('La place vient d’être prise. Recommence.', 'limite', true); this.vibrer(22); };
    this.guetter();
    partie.ecouter(() => {
      this.guetter();
      if (this.nature && !contourNature(partie.etat, this.nature)) this.nature = null;
      this.selection.revalider(partie.etat);
      this.trace.revoir();
      this.nommer.revoir();
      this.version++;
    });
  }

  /** On se promène sans rien bâtir : Regarder, qui ne donne aucun ordre, ou Agir, qui commande le personnage. */
  get visite(): boolean {
    return this.outil === 'regarder' || this.outil === 'agir';
  }
  /** Les gens ont faim, bâtir demande des matériaux et du travail : tout sauf l'Atelier. */
  get vit(): boolean {
    return besoinsActifs(this.partie.etat);
  }
  /** Partie sur la carte, et non dans l'Atelier. */
  get surLaCarte(): boolean {
    return !!this.partie.etat.carte;
  }
  /** Lieux déjà annoncés au joueur. */
  private readonly connus: Set<string>;
  private brume: unknown = null;
  /** Annonce les lieux que le brouillard vient de rendre. */
  private guetter(): void {
    const { etat } = this.partie;
    if (!etat.carte || etat.carte.decouvert === this.brume) return;
    this.brume = etat.carte.decouvert;
    const neufs = lieuxDecouverts(etat).filter((l) => !this.connus.has(l.id));
    if (!neufs.length) return;
    neufs.forEach((l) => this.connus.add(l.id));
    this.version++;
    this.aDire.push(direDecouverte(neufs.map((l) => l.type)));
  }
  /** Un achat de terrain qui attend « Oui » : il ne vaut que pour la zone peinte quand on l'a demandé. */
  private achat: { zone: unknown; pieces: number; faire(): void } | null = null;
  /** À partir de cent pièces, la question d'abord ; la redemander la retire. Rend vrai si elle est posée ou retirée. */
  private demanderAchat(cases: Parameters<typeof devisAchat>[1], faire: () => void): boolean {
    const { etat } = this.partie;
    if (!besoinsActifs(etat)) return false;
    const { pieces, assez } = devisAchat(etat, cases);
    if (!assez || !fautDemander({ cout: pieces })) return false;
    const posee = !!this.lireAchat();
    this.achat = posee ? null : { zone: this.pinceau.apercu, pieces, faire };
    this.version++;
    return true;
  }
  /** La question au-dessus des boutons : acheter, ou retirer un gros tracé. Tant que l'on n'a rien repeint ni changé d'outil. */
  lireAchat(): QuestionCarte | null {
    const retrait = this.construire.lireRetrait();
    if (retrait) return retrait;
    const { achat } = this;
    return achat && this.outil === 'terrain' && achat.zone === this.pinceau.apercu ? { titre: 'Acheter ce terrain ?', texte: direCout(achat.pieces) } : null;
  }
  repondreAchat(oui: boolean): void {
    if (this.construire.lireRetrait()) return this.construire.repondreRetrait(oui);
    const achat = this.lireAchat() && this.achat;
    this.achat = null;
    this.version++;
    if (oui && achat) achat.faire();
  }

  /** Ce qui sera dit quand la bulle sera libre. */
  private readonly aDire: string[] = [];

  /** Applique ce qui est peint : un seul pas d'annulation. */
  validerPinceau(paye = false): void {
    const { pinceau } = this;
    if (pinceau.vide) return this.avis('Peins d’abord une zone sur la carte.');
    const { etat } = this.partie;
    if (!paye && pinceau.travail === 'agrandir' && this.demanderAchat(pinceau.zone(etat), () => this.validerPinceau(true))) return;
    // Deux champs nommés qui n'en feraient plus qu'un : le plus petit perdrait son nom.
    if (pinceau.travail === 'champ') {
      const r = creerChamp(etat, pinceau.zone(etat), pinceau.culture);
      if (r.ok && this.nommer.reunirait(nomsReunis(etat, r.etat), () => this.validerPinceau(paye))) return;
    }
    // Un buisson se coupe à la main : on désigne, le personnage y va.
    const fait = CREUSER.has(pinceau.travail) && pinceau.travail !== 'champ' ? this.recolte.creuser(pinceau.travail, pinceau.zone(etat)) : pinceau.travail === 'champ' ? this.recolte.semer(pinceau.zone(etat), pinceau.culture)
      : pinceau.travail === 'debroussailler' && this.recolte.active ? this.recolte.marquerBuissons(pinceau.zone(etat)) : this.appliquer(pinceau.resultat(etat), false);
    if (!fait) return;
    pinceau.vider();
    // Cela venait du tiroir : on y revient, prêt pour la suite.
    if (this.construire.caseEnCours) {
      this.construire.noter(this.construire.caseEnCours);
      // Sous terre, on reste à l'étage où l'on vient de tracer : on y envoie quelqu'un.
      if (this.etages.n < 0) {
        const { message } = this;
        this.changerOutil('agir');
        this.message ??= message;
        return;
      }
      return this.construire.terminer();
    }
    // Le champ suivant redemandera ce qu'on y sème.
    if (pinceau.travail === 'champ' && culturesActives(this.partie.etat)) pinceau.choisirTravail('agrandir');
    pinceau.suivre(this.partie.etat);
  }
  couperBuisson(): void {
    if (this.nature?.genre !== 'sauvage') return;
    const { sauvageId } = this.nature;
    this.nature = null;
    if (this.recolte.active) return this.recolte.marquerBuisson(sauvageId);
    this.appliquer(debroussailler(this.partie.etat, sauvageId), false);
  }
  get peutAnnuler(): boolean {
    return this.partie.peutAnnuler || this.trace.peutAnnuler || (this.outil === 'terrain' && this.pinceau.peutReculer);
  }
  get peutRefaire(): boolean {
    return (this.partie.peutRefaire || this.trace.peutRefaire) && !(this.outil === 'terrain' && this.pinceau.peutReculer);
  }

  // ───────────────────────────── Commandes des boutons ─────────────────────────────

  /** Le temps s'arrête pendant la construction, et reprend quand on la quitte. */
  private entrerDans(o: NomOutil): void {
    this.outil = o;
    // On bâtit dehors. Le pinceau du terrain, lui, trace une galerie là où l'on regarde.
    if (o !== 'terrain' && !this.visite) this.etages.fermer();
    this.toitsFermes.clear();
    this.niveaux.accorder();
    if (o === 'batir') this.partie.suspendre();
    else this.partie.reprendre();
  }
  changerOutil(o: NomOutil): void {
    this.nouvelleAction();
    this.nommer.oublier();
    // On va ailleurs : la liste n'a plus à revenir.
    this.construire.apresTexte = null;
    this.finirEcriture(true);
    this.arreterGeste();
    this.familles.oublierTrace();
    this.familles.fermer();
    this.maFamille.fermer();
    this.familles.lacher();
    this.entrerDans(o);
    this.dictee.oublier();
    this.solChoisi = null;
    this.champChoisi = null;
    this.hautChoisi = null;
    this.roulette.fermer();
    this.fileOuverte = false;
    this.main = null;
    this.construire.finir();
    this.construire.liste = null;
    this.construire.infos = null;
    this.nature = null;
    this.lue = null;
    this.maisonEntiere = false;
    // Meubler et Jardin montrent le tiroir, sur une section à eux.
    if (o === 'meubler' || o === 'jardin' || o === 'batir') { if (outilDe(this.construire.section) !== o) this.construire.section = o === 'batir' ? 'maison' : o === 'meubler' ? 'dormir' : 'ateliers'; }
    this.tiroir = o === 'meubler' || o === 'jardin' ? 'construire' : null;
    const c = this.selection.cible;
    const garder = !!c && (o === 'regarder' || o === 'agir' ? false : o === 'batir' ? 'maisonId' in c : o === 'terrain' ? false : o === 'meubler' ? c.genre === 'meuble' : c.genre === 'exterieur' || c.genre === 'trace');
    if (!garder) this.selection.choisir(null);
    this.version++;
  }
  /** Prend l'outil d'une famille de choses : la maison, les meubles, le dehors ou le terrain. */
  changerOnglet(o: Onglet): void {
    this.changerOutil(o);
    const c = this.selection.cible;
    if (c && ongletDe(c) !== o) this.selection.choisir(null);
  }
  /** Construire : le tiroir, sur cette section ; sans précision, la dernière. */
  ouvrirConstruire(id?: IdSection): void {
    this.construire.ouvrir(id);
  }
  /** Le tiroir, sur la liste d'une case. */
  ouvrirCase(c: Case, vise?: string): void {
    this.construire.ouvrir(c.section);
    this.construire.ouvrirCase(c, vise);
  }
  /** Toucher l'herbe, ou retoucher Construire : on retourne commander son personnage. */
  quitterConstruire(): void {
    this.changerOutil(this.surLaCarte ? 'agir' : 'regarder');
  }
  /**
   * Passe de la visite à la construction, sur la chose qui est là : le bon onglet s'ouvre, elle est choisie. Appui long,
   * double-clic, ou Entrée. Faux s'il n'y a rien à modifier.
   */
  modifier(ecran: Vec): boolean {
    if (this.main || this.ecriture || this.outil === 'terrain') return false;
    const p = this.camera.versMonde(ecran);
    if (this.etages.sous(p)) return false;
    // Là-haut, on choisit dans le niveau que l'on voit.
    const haut = this.visite && !!this.niveaux.n;
    if (haut) this.partie.niveau = this.niveaux.haut;
    // Une porte se choisit elle-même, y compris sous un toit fermé.
    const battant = this.visite && !haut ? battantEn(this, p) : null;
    const portail = battant || !this.visite || haut ? null : portailEn(this, p);
    const c: Choisie | null = battant ?? (portail ? { genre: 'trace', traceId: portail.traceId } : this.choseEn(p));
    if (!c) { this.niveaux.accorder(); return this.debroussaillerEn(p); }
    const onglet = ongletDe(c);
    this.changerOnglet(onglet);
    // La chose et ses actions, sans tiroir par-dessus.
    this.tiroir = null;
    // De simples piquets se glissent aussitôt ; une maison bâtie, non : on arrive sur la pièce touchée, avec ses murs à retoucher.
    const mobile = 'maisonId' in c && c.genre !== 'ouverture' && (!this.vit || peutDeplacerMaison(this.partie.etat, c.maisonId).possible);
    if (mobile) this.passerEnMaison();
    this.selection.choisir(mobile && 'maisonId' in c ? { genre: 'maison', maisonId: c.maisonId } : c.genre === 'piece' ? { ...c, pieceId: c.pieceId.split('~')[0]! } : c);
    if (portail) this.selection.choisirPortail(portail);
    this.selection.ici = p;
    this.rebondir();
    this.version++;
    return true;
  }
  private choseEn(p: Vec): Choisie | null {
    const [c] = quoiSous(this.partie.etat, p, {
      tolerance: this.camera.metres(20), genres: ['meuble', 'exterieur', 'trace', 'ouverture', 'piece', 'maison'], toitsOuverts: this.toitsOuverts(), preferer: this.selection.cible,
    });
    if (c) return enChoisie(c);
    // Des murs libres, sans pièce dedans.
    const [t] = mursSous(this.partie.etat, p, { tolerance: this.camera.metres(20), toitsOuverts: this.toitsOuverts() });
    return t ? (t.genre === 'ouverture' ? t : { genre: 'maison', maisonId: t.maisonId }) : null;
  }
  /** Un buisson de chez soi : la section Terrain s'ouvre, prête à couper. */
  private debroussaillerEn(p: Vec): boolean {
    // En Agir, un buisson a sa petite carte.
    if (this.outil === 'agir') return false;
    const n = this.natureEn(p);
    if (!n || !direNature(this.partie.etat, n)?.buisson) return false;
    this.prendreTerre('debroussailler');
    return true;
  }

  // ───────────────────────────── Toits, en Regarder ─────────────────────────────

  basculerToitDe(id: string): void {
    // Dans un pays où des maisons ont des étages, elles s'ouvrent toutes ensemble, au même niveau.
    if (this.niveaux.liste.length && this.partie.reel.maisons.some((m) => m.id === id) && this.camera.vue.echelle >= ECHELLE_NIVEAUX) {
      const ouvre = this.niveaux.n === null && !this.toits.has(id);
      this.niveaux.ouvrirTout(ouvre);
      this.rebasculer = () => this.basculerToitDe(id);
      return this.toitsChanges(ouvre);
    }
    const ouvre = !this.toits.delete(id);
    if (ouvre) this.toits.add(id);
    this.rebasculer = () => this.basculerToitDe(id);
    this.toitsChanges(ouvre);
    this.version++;
  }
  /** Ouvre ou ferme une porte ou des volets ; une porte barrée de chez soi se débarre du même geste. */
  basculerPorte(ouvertureId: string): void {
    const { etat } = this.partie;
    const battant = battantDe(etat, ouvertureId);
    const r = basculerBattant(etat, ouvertureId);
    if (!r.ok) return this.avis(r.raison, 'limite');
    this.partie.vivre(r.etat);
    const { portes, volets } = etat;
    this.rebasculer = () => {
      const { portes: _portes, volets: _volets, ...reste } = this.partie.etat;
      this.partie.vivre({ ...reste, ...(portes && { portes }), ...(volets && { volets }) });
    };
    this.vibrer(8);
    if (battant?.barree) this.avis(battant.genre === 'portail' ? 'Portail débarré et ouvert.' : 'Porte débarrée et ouverte.');
    this.porteTouchee();
  }
  get tousOuverts(): boolean {
    const { maisons } = this.partie.etat;
    return maisons.length > 0 && maisons.every((m) => this.toits.has(m.id));
  }
  basculerTousToits(): void {
    if (this.niveaux.n !== null) return this.niveaux.montrer(null);
    const { maisons } = this.partie.etat;
    if (!maisons.length) return this.avis('Il n’y a pas encore de maison.');
    const ouvrir = !this.tousOuverts;
    this.toits.clear();
    if (ouvrir) for (const m of maisons) this.toits.add(m.id);
    this.toitsChanges(false);
    this.version++;
  }
  passerEnMaison(): void {
    this.entrerDans('batir');
    this.maisonEntiere = true;
    this.version++;
  }
  prendre(m: Main | null): void {
    this.nouvelleAction();
    this.main = m;
    this.nature = null;
    if (m) {
      this.selection.choisir(null);
      this.solChoisi = this.champChoisi = this.hautChoisi = null;
      this.construire.commencer(caseDeMain(this.partie.etat, m, this.materiaux.mur ?? 'bois', this.brosse.sol));
    } else this.construire.finir();
    this.version++;
  }
  /** Une chose à bâtir : elle se montre sur la carte, se glisse, et « Bâtir » la pose. `pres` : autour de quel endroit la proposer. */
  placer(m: Main, pres?: Vec): void {
    const retire = this.partie.enTrace;
    const o: NomOutil = m.genre === 'copie' ? this.outil : m.genre === 'meuble' ? 'meubler' : m.genre === 'exterieur' || m.genre === 'trace' ? 'jardin' : 'batir';
    if (this.outil !== o) this.changerOutil(o);
    this.prendre(m);
    this.tiroir = null;
    if (m.genre === 'meuble' || m.genre === 'exterieur' || m.genre === 'ouverture' || m.genre === 'plan' || m.genre === 'copie' || m.genre === 'haut') {
      this.placement = new Placement(this, m);
      this.placement.attendre(pres);
    }
    if (retire) this.construire.direRetire();
  }
  /** « Bâtir » : ce qui se montre est commandé. */
  batirIci(): void {
    if (this.pont) {
      if (!this.pont.batir()) return;
      this.construire.noter(this.construire.caseEnCours);
      return this.construire.terminer();
    }
    const { placement } = this;
    if (placement?.ou) this.construire.poser(() => placement.batir());
    this.version++;
  }
  /** Faire quelque chose sans rien dire ni vibrer : on essaie. */
  sansDire(f: () => void): void {
    const { vibrer } = this;
    this.vibrer = () => {};
    this.muetPour = true;
    try {
      f();
    } finally {
      this.muetPour = false;
      this.vibrer = vibrer;
    }
  }
  private muetPour = false;
  /** Bouton « Terminer » : arrête d'abord la chaîne de coins en cours, puis lâche ce qu'on a en main. */
  terminer(): void {
    this.nouvelleAction();
    if (this.nommer.renoncer()) return;
    if (enChaine(this.main) && this.trace.terminer()) return;
    if (this.nommer.perdraitTrace(() => this.terminer())) return;
    this.partie.confirmer();
    this.prendre(null);
  }
  /** Prend l'outil Sol ; `sol` : la matière. Sinon, la dernière. */
  prendreSol(sol?: string): void {
    if (this.outil !== 'batir') this.changerOnglet('batir');
    this.maisonEntiere = false;
    if (sol) this.brosse.sol = sol;
    this.prendre({ genre: 'sol' });
    this.choisirTravailSol('peindre');
    this.tiroir = null;
  }
  /** Un pont : on le tire d'une rive à l'autre. */
  prendrePont(sol: string): void {
    if (this.outil !== 'batir') this.changerOnglet('batir');
    this.maisonEntiere = false;
    this.prendre({ genre: 'pont', sol });
    this.pont = new PontTire(this, sol);
    this.tiroir = null;
  }
  /** Peindre, gommer ou remplir : la chaîne de points en cours s'arrête là. */
  choisirTravailSol(m: ModeSol): void {
    if (this.brosse.mode === m) return;
    this.brosse.mode = m;
    this.trace.recommencer(this.main);
    this.version++;
  }
  /** Un champ à tracer : on choisit d'abord ce qu'on y sème, à chaque fois. */
  choisirChamp(): void {
    this.ouvrirCase(CHAMP);
  }
  /** Peindre un champ, la culture déjà choisie. */
  prendreChamp(culture: IdCulture): void {
    this.changerOnglet('terrain');
    this.pinceau.choisirCulture(culture);
    this.pinceau.neuf();
    this.construire.commencer(CHAMP);
    this.version++;
  }
  /** Agrandir, défricher, creuser, ouvrir une mine : le pinceau, sur ce geste. */
  prendreTerre(t: Travail): void {
    this.changerOnglet('terrain');
    this.pinceau.choisirTravail(t);
    this.pinceau.neuf();
    this.construire.commencer(caseDuTravail(t));
    this.version++;
  }
  /** Les cases que le pinceau ne peut creuser, car elles ne sont pas à soi : les acheter, puis le tracé se refait. */
  acheterPourCreuser(paye = false): void {
    const cases = this.pinceau.apercu.aAcheter ?? [];
    if (!paye && cases.length && this.demanderAchat(cases, () => this.acheterPourCreuser(true))) return;
    if (cases.length && this.appliquer(acheterTerrain(this.partie.etat, cases), false)) {
      this.construire.garder();
      this.pinceau.suivre(this.partie.etat);
    }
  }
  /** Prend la première maison : celle que porte la caravane, ou celle que le jeu conseille. */
  prendreMaison(): void {
    const m = premiereMaison(this.partie.etat);
    if (!m) return;
    // Le bandeau dit déjà tout : la taille, le prix et ce qui manque.
    this.placer({ genre: 'plan', plan: m.plan });
  }
  /** Un sol que l'on peut avoir, pour cette maison. */
  changerPlancher(choix: ChoixSol, maisonId: string): void {
    if (this.appliquer({ ok: true, etat: avecPlancher(this.partie.etat, maisonId, choix) }, false)) {
      this.trace.noter();
      this.avis(choix === 'tout' ? 'Toute la maison sera en terre battue.' : 'Le plancher de ta caravane, puis de la terre battue.');
    }
  }
  /** La maison où va ce que l'on sort de la caravane se met sous les yeux. */
  private montrerMaMaison(id?: string): Vec | undefined {
    const { maisons } = this.partie.etat;
    const m = maisons.find((x) => x.id === id) ?? maisons.find((x) => estCouverte(this.partie.etat, x)) ?? maisons[0];
    const b = m && this.boiteDe({ genre: 'maison', maisonId: m.id });
    if (b) this.cadrerPourPoser(b);
    return b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : undefined;
  }
  /**
   * Met ceci au milieu de ce qui reste de l'écran avec un objet en main : sous le bandeau et Annuler, au-dessus de la petite carte ; et assez
   * près pour y poser quelque chose. En douceur, d'où que l'on regarde.
   */
  private cadrerPourPoser(b: Boite): void {
    const { camera } = this;
    const { largeur, hauteur, zone: z } = camera;
    const debout = hauteur > largeur;
    const place = { x0: z.x0 + 16, y0: Math.max(z.y0, EN_MAIN.haut) + 12, x1: z.x1 - 16, y1: z.y1 - (debout ? EN_MAIN.bas : 0) - 12 };
    const echelle = Math.max(camera.echelleMin, Math.min(ECHELLE_POSER, Math.max(1, place.x1 - place.x0) / (b.x1 - b.x0 + 1), Math.max(1, place.y1 - place.y0) / (b.y1 - b.y0 + 1)));
    camera.rejoindre({ echelle, cx: (b.x0 + b.x1) / 2 - ((place.x0 + place.x1) / 2 - largeur / 2) / echelle, cy: (b.y0 + b.y1) / 2 - ((place.y0 + place.y1) / 2 - hauteur / 2) / echelle });
  }
  /** Une porte ou une fenêtre de la caravane : reste à la glisser sur un mur. */
  prendreOuverture(type: 'porte' | 'fenetre'): void {
    this.changerOnglet('batir');
    this.placer({ genre: 'ouverture', type, style: PIECES[type].materiaux[0]! }, this.montrerMaMaison());
  }
  /** Le lit tout monté de la caravane : il n'y a qu'à le poser. */
  prendreLit(): void {
    this.changerOnglet('meubler');
    this.placer({ genre: 'meuble', type: LIT_CARAVANE, modele: 0, fixe: true }, this.montrerMaMaison());
  }
  /** Un foyer (ou ce que demande l'alerte) en main, la maison sous les yeux : il ne reste qu'à choisir l'endroit. */
  prendreFoyer(type = 'foyer', maisonId?: string): void {
    this.changerOnglet('meubler');
    this.placer({ genre: 'meuble', type, modele: 0 }, this.montrerMaMaison(maisonId));
  }
  /** Prend l'outil Mur ; le toucher suivant pose le premier coin. */
  prendreMur(): void {
    if (this.outil !== 'batir') this.changerOnglet('batir');
    this.maisonEntiere = false;
    this.prendre({ genre: 'mur' });
    this.tiroir = null;
  }
  ouvrir(t: NomTiroir | null): void {
    this.tiroir = t;
    // Une page, un tiroir, une lettre : le petit menu ne reste jamais par-dessus.
    this.roulette.fermer();
    if (t) this.fileOuverte = false;
    this.version++;
  }
  /** Toucher la carte, ou retoucher Menu : on revient à la carte, en Agir. Au milieu d'autre chose (on construit, on dicte des ordres), le Menu se referme seulement. */
  quitterMenu(): void {
    if (this.surLaCarte && this.visite && !this.dictee.enCours && !this.familles.trace) this.changerOutil('agir');
    else this.ouvrir(null);
  }
  /** Montre la chose choisie au-dessus du tiroir ; appelé quand la place des barres et du tiroir est connue. `haut` : ce que des messages cachent (px). */
  montrerSelection(haut = 0): void {
    const maison = this.voitLeToit ? maisonDeCible(this.partie.etat, this.selection.cible) : null;
    const chose = this.recolte.contours().flat();
    const b = chose.length ? boite(chose) : this.boiteDe(maison ? { genre: 'maison', maisonId: maison } : this.selection.cible);
    if (b) this.camera.montrer(b, haut);
  }

  /** Ce qui n'attend pas (boire, rentrer, poser un foyer, répondre à une annonce) passe toujours : un tracé pas encore bâti s'en va d'abord, et on le dit après la réponse. */
  sansTrace(f: () => void): void {
    const { enTrace } = this.partie;
    if (enTrace) this.changerOutil('agir');
    this.nouvelleAction();
    f();
    if (!enTrace) return;
    const dit = this.message?.texte;
    this.construire.direRetire();
    if (dit) this.avis(`${dit.replace(/([^.!?…])$/, '$1.')} ${this.message?.texte ?? ''}`, 'info', true, true);
  }
  /** Un ordre, un achat, un réglage pendant qu'un tracé attend « Bâtir » : la simulation le prendrait pour bâti. Vrai si c'est refusé, et c'est dit. */
  traceDabord(): boolean {
    if (!this.partie.enTrace) return false;
    this.avis('Ton tracé attend d’abord : touche Bâtir, ou Effacer le tracé, puis recommence.', 'limite', true);
    this.vibrer(22);
    return true;
  }
  /** À un étage, ce qu'un outil a bâti doit tenir sur ce qui est dessous : sinon, c'est refusé, et l'on dit pourquoi. */
  surLePlancher<R extends ResultatDetaille>(r: R, base?: EtatJeu): R | Extract<ResultatDetaille, { ok: false }> {
    if (!r.ok || !this.partie.niveau) return r;
    const e = this.partie.entier(r.etat, base);
    return e.ok ? r : e;
  }
  /** Applique le résultat d'une commande de bouton : un pas d'annulation, une phrase si besoin. */
  appliquer(r0: ResultatDetaille & { maisonId?: string }, choisir = true): boolean {
    this.nouvelleAction();
    const avant = this.partie.etat;
    const r: ResultatDetaille & { maisonId?: string } = this.surLePlancher(refuserCreux(avant, r0));
    if (!r.ok) {
      this.avis(r.raison, 'limite');
      this.vibrer(22);
      return false;
    }
    if (!this.permis(avant, r.etat)) return false;
    // Une page ouverte par-dessus un tracé, ou ce qui se paie : ce serait pour de bon, et le tracé ne l'est pas encore.
    if (((this.tiroir && this.tiroir !== 'construire') || this.partie.engage(avant, r.etat)) && this.traceDabord()) return false;
    this.partie.noterAchat(r.etat);
    if (!this.partie.valider(r.etat) && this.nommer.aRetenu()) return false;
    // Des murs libres n'ont pas de cible dans le contrat : le modèle rend leur identifiant.
    if (choisir) this.selection.choisir(r.cible ?? (r.maisonId && batiDe(r.etat, r.maisonId) ? { genre: 'maison', maisonId: r.maisonId } : null));
    this.selection.revalider(this.partie.etat);
    if (r.avis) this.avis(r.avis, r.bloque ? 'limite' : 'info');
    else if (this.vit && ranges(avant, r.etat)) this.avis('Il retourne en réserve : tu peux le replacer quand tu veux.');
    else if (this.vit && ote(avant, r.etat)) this.avis('Démoli dans six heures de jeu : d’ici là, Annuler ne coûte rien. Ensuite, la moitié des matériaux te revient.');
    this.trace.demander(r);
    this.rebondir();
    this.version++;
    return true;
  }

  // ───────────────────────────── Écrire sur une pancarte ─────────────────────────────

  ecrire(cible: Choisie): void {
    // La pancarte d'un lieu : on écrit son nom, dans son petit menu. Un texte libre, ou une banderole : le panneau.
    if (!this.nommer.ecrire(cible, this.main !== null)) this.ecrirePanneau(cible);
  }
  ecrirePanneau(cible: Choisie): void {
    this.arreterGeste();
    this.main = null;
    this.tiroir = null;
    this.selection.choisir(cible);
    this.ecriture = { cible, base: this.partie.etat, retenu: null };
    this.guides = { marques: [], cible: null };
    this.version++;
  }
  /** Le texte change sous les yeux du joueur ; la partie, elle, attend la validation. */
  apercuTexte(texte: string): void {
    const e = this.ecriture;
    if (!e) return;
    const r = changerTexte(e.base, e.cible, texte);
    if (!r.ok) return this.avis(r.raison, 'limite');
    if (r.avis) this.avis(r.avis, 'limite');
    e.retenu = r.etat;
    // Pas de contour pendant l'écriture : il barrerait la bulle, qui est l'aperçu.
    this.guides = { marques: [], cible: null, ...(r.etat !== e.base && { apercu: r.etat }) };
  }
  finirEcriture(garder: boolean): void {
    const e = this.ecriture;
    if (!e) return;
    this.ecriture = null;
    this.guides = { marques: [] };
    if (garder && e.retenu && e.retenu !== e.base) {
      this.partie.valider(e.retenu, e.base);
      this.partie.finir();
    }
    this.nommer.finirPanneau(garder, e.cible.genre === 'exterieur' ? texteDe(this.partie.etat, e.cible) ?? '' : '');
    this.construire.texteFini();
    this.version++;
  }

  /** La page se cache ou se ferme : ce qui était en cours est gardé et enregistré. */
  quitterPage(): void {
    this.arreterGeste();
    this.finirEcriture(true);
    this.partie.finir();
  }

  annuler(): void {
    this.finirEcriture(false);
    this.arreterGeste();
    this.nouvelleAction();
    if (this.outil === 'terrain' && this.pinceau.reculer()) {
      this.pinceau.suivre(this.partie.etat);
      return void this.version++;
    }
    if (enChaine(this.main) && this.trace.annuler()) return void this.version++;
    if (this.pont?.effacer()) return void this.version++;
    // Rien avant : au clavier comme au bouton, qui est gris, il ne se passe rien. Le tracé rendu reste.
    if (!this.partie.peutAnnuler) return;
    const du = this.partie.annuleAPayer;
    if (du) this.construire.rebatir(du);
    const avant = this.partie.etat;
    this.partie.annuler();
    // Ce qui reviendrait est maintenant chez une famille : on ne le remet pas.
    if (!this.permis(avant, this.partie.etat)) return du ? this.construire.renoncer() : this.partie.refaire();
    if (!du) return this.construire.rebati();
    this.construire.aRebatir = this.partie.prixDuRendu() ?? du;
    this.avis(this.partie.rendUneVigne ? VIGNE_PERDUE : A_REBATIR, 'info', true);
  }
  /** Chez une famille, on ne bâtit ni ne change rien. Faux : c'est refusé, et c'est dit. */
  permis(avant: EtatJeu, apres: EtatJeu): boolean {
    const refus = empieteChezEux(avant, apres) ?? toucheAuGage(avant, apres);
    if (!refus) return true;
    this.avis(refus, 'limite', true);
    this.vibrer(22);
    return false;
  }
  refaire(): void {
    this.finirEcriture(false);
    this.arreterGeste();
    this.nouvelleAction();
    if (enChaine(this.main) && this.trace.refaire()) return void this.version++;
    if (!this.peutRefaire) return;
    const du = this.partie.refaitAPayer;
    if (du) this.construire.rebatir(du);
    else if (this.partie.refaitUnTrace) this.construire.reprendre();
    const avant = this.partie.etat;
    this.partie.refaire();
    if (!this.permis(avant, this.partie.etat)) return du ? this.construire.renoncer() : this.partie.annuler();
    if (!du) return this.construire.rebati();
    this.construire.aRebatir = this.partie.prixDuRendu() ?? du;
    this.avis(this.partie.rendUneVigne ? VIGNE_PERDUE : A_REBATIR, 'info', true);
  }

  private dejaDit = '';
  /** Une seule phrase à la fois, sauf `entier` : un avis court qui dit aussi quoi faire ; la même ne revient pas tant que le joueur n'a rien fait d'autre. */
  avis(tout: string, ton: Avis['ton'] = 'info', entier = false, devant = false): void {
    if (this.muetPour) return;
    const texte = entier ? tout : unePhrase(tout);
    if (!texte || texte === this.dejaDit) return;
    this.dejaDit = texte;
    this.message = { texte, ton, reste: Math.min(6, 2 + texte.length * 0.035), ...(devant && { devant: true as const }) };
  }
  /** Le joueur passe à autre chose : la phrase d'avant n'a plus lieu d'être. */
  nouvelleAction(): void {
    this.message = null;
    this.dejaDit = '';
  }
  rebondir(): void {
    this.rebond = DUREE_REBOND;
  }

  optionsAimant(): { aimant: boolean; distance: number } {
    return { aimant: this.aimant, distance: Math.min(0.35, this.camera.metres(14)) };
  }

  // ───────────────────────────── Gestes ─────────────────────────────

  toucher(ecran: Vec, { double }: { double: boolean }): void {
    this.nouvelleAction();
    this.version++;
    // Pendant l'écriture, la carte ne sert qu'à valider.
    if (this.ecriture) return this.finirEcriture(true);
    // Le Menu ouvert : ce toucher ne fait que le refermer.
    if (this.tiroir === 'menu' && this.surLaCarte) return this.quitterMenu();
    this.familles.lacher();
    if (this.nommer.question) return this.nommer.repondre(null);
    if (this.familles.trace) return this.familles.toucher(ecran);
    if (this.main) {
      if (toucherAvec(this, this.main, ecran)) return;
      // Loin d'un mur, une porte ou une fenêtre reste en main, et l'on dit où elle va.
      if (this.main.genre === 'ouverture' && !this.batiEn(this.camera.versMonde(ecran))) return this.avis('Elle va sur un mur : touche un mur.', 'limite', true);
      this.main = null;
    }
    // Toucher à côté du petit menu le referme, et rien d'autre.
    if (this.roulette.ouverte) {
      this.roulette.fermer();
      // Sur ordinateur, le premier clic d'un double clic a ouvert la fenêtre : le second modifie la chose, comme avant.
      if (double && this.bureau && this.visite) this.modifier(ecran);
      return;
    }
    if (this.fileOuverte) return this.montrerFile(false);
    if (this.recolte.pointage) return this.recolte.pointer(this.camera.versMonde(ecran));
    if (this.dictee.zone) return this.dictee.toucher(ecran);
    // La carte des zones se regarde, c'est tout.
    if (this.dictee.carteOuverte) return;
    const p = this.camera.versMonde(ecran);
    this.ancre = p;
    if (this.toucherACote(p)) return;
    if (this.visite && (this.toucherEtage(p) || this.toucherNiveau(p, ecran))) return;
    if (this.visite && (!this.tiroir || this.tiroir === 'recolte') && !this.familles.carte && this.maFamille.carte === null && this.ouvrirRepere(ecran, false)) return;
    if (this.visite && !this.dictee.qui) {
      // Quelqu'un d'une famille, ou sa terre : sa petite carte.
      const invite = this.tiroir || !MA_FAMILLE_BRANCHEE ? null : this.maFamille.sous(p);
      if (invite) return this.maFamille.ouvrir(invite);
      const f = this.tiroir ? null : this.familles.sous(p);
      if (f) return this.familles.ouvrir(f);
      const chezEux = this.tiroir ? null : this.familles.maisonSous(p);
      if (chezEux) return this.basculerToitDe(chezEux);
    }
    if (double && this.outil !== 'terrain') {
      const [c] = quoiSous(this.partie.etat, p, { tolerance: this.camera.metres(22) });
      if (!c && !this.choseEn(p) && !this.natureEn(p) && !this.aRecolter(p, ecran)) {
        this.rebasculer?.();
        this.rebasculer = null;
        return this.camera.recadrerTerrain();
      }
      if (this.visite && this.souris) {
        this.rebasculer?.();
        this.rebasculer = null;
        if (this.modifier(ecran)) return;
      }
    }
    this.rebasculer = null;
    this.trace.oublierQuestions();
    if (!this.visite && this.outil !== 'terrain') return this.toucherBati(p, ecran);
    if (this.visite) {
      this.nature = null;
      const chose = this.aRecolter(p, ecran);
      if (chose && (!this.tiroir || this.tiroir === 'recolte')) {
        this.lue = null;
        this.tiroir = null;
        // Sur ordinateur, un clic simple ouvre sa fenêtre ; un four garde sa fiche entière, dans le panneau.
        if (this.bureau && !this.recolte.aSaFiche(chose) && this.derouler(ecran)) return;
        return this.recolte.nommer(chose, p);
      }
      // Un tiroir ouvert : ce toucher ne fait que le refermer.
      if (this.tiroir) {
        this.tiroir = null;
        return;
      }
      if (this.deLoin && regarder.viser(this, ecran)) return this.avis('Approche-toi pour ouvrir un toit.');
    }
    // Toucher la carte referme le tiroir ; l'outil peut en rouvrir un.
    this.tiroir = null;
    this.solChoisi = this.hautChoisi = null;
    const { visite } = this;
    const agit = this.outil === 'agir';
    // Ce qui répond au toucher se lit avant lui : une maison qui vient de s'ouvrir montre un sol, mais ce toucher n'était pas pour lui.
    const visee = visite && regarder.viser(this, ecran);
    OUTILS[this.outil].toucher(this, ecran);
    this.selection.ici = this.selection.cible && p;
    const rien = agit && this.recolte.active && this.natureEn(p, PORTEE_VISITE)?.genre === 'sauvage';
    this.nature = rien || this.selection.cible || this.lue || visee || this.outil === 'terrain' ? null : this.natureEn(p, agit ? PORTEE_VISITE : undefined);
    const dit = this.nature && direNature(this.partie.etat, this.nature, visite);
    if (dit) this.avis(dit.phrase);
    // En Regarder, un tas dit ce qu'il est.
    const tas = visite && !agit && !visee && !this.lue && !dit ? this.recolte.tasSous(p) : null;
    const f = tas && ficheTas(this.partie.etat, tas.tasId);
    if (f) this.avis(`${f.titre} : ${f.infos!.map((i) => i.texte).join(', ')}.`);
    // Rien ici ne répond : c'est le sol, le personnage s'y rend.
    if (agit && !visee && !this.lue && !this.nature && this.promeneur.present) this.dictee.qui ? this.recolte.envoyer(this.dictee.qui, p) : (this.rebasculer = this.promeneur.toucher(p));
  }
  /** Dans Construire, rien en main : une chose bâtie s'entoure et ouvre son petit menu ; l'herbe le referme, puis ramène en Agir. */
  private toucherBati(p: Vec, ecran: Vec): void {
    const { construire } = this;
    construire.question = null;
    // Un petit menu est ouvert : toucher à côté ne fait que le refermer.
    const menu = !this.tiroir && !!(this.selection.cible || this.nature || this.solChoisi || this.champChoisi || this.hautChoisi);
    if (construire.retouche) return this.toucherRetouche(p);
    // Un réglage ouvert par-dessus un petit menu : ce toucher ne fait que le refermer.
    if (this.tiroir && this.tiroir !== 'construire') return void (this.tiroir = null);
    const haut = this.hautEn(p);
    const c = haut ? null : this.batiEn(p);
    this.nature = this.solChoisi = this.champChoisi = null;
    this.hautChoisi = haut;
    if (haut) {
      this.maisonEntiere = false;
      this.selection.choisir(null);
      construire.liste = null;
      this.tiroir = null;
      return this.vibrer(8);
    }
    if (c) return this.choisirBati(c, p);
    // Un collet se relève en Agir : on y passe, et son menu s'ouvre du même toucher.
    if (this.recolte.repere(ecran, true)) {
      this.changerOutil('agir');
      return void this.ouvrirRepere(ecran, false);
    }
    const sourd = this.neRepondPas(p);
    this.maisonEntiere = false;
    this.selection.choisir(null);
    const nature = this.natureEn(p);
    if (nature && actionsNature(this, nature).length) {
      this.nature = nature;
      const dit = direNature(this.partie.etat, nature, false);
      if (dit) this.avis(dit.phrase);
    } else if (!(this.solChoisi = this.solEn(p))) [this.champChoisi, this.ouChamp] = [this.vit ? this.recolte.champSous(p) : null, p];
    if (!this.nature && !this.solChoisi && !this.champChoisi) {
      if (menu) this.ouvrirConstruire();
      if (!sourd) return menu ? undefined : this.quitterConstruire();
      if (this.premiereFois(`construire-${sourd}`)) this.avis(SOURDS[sourd], 'info', true);
      return;
    }
    construire.liste = null;
    this.tiroir = null;
  }
  /** Vrai une seule fois par appareil ; fourni par la page. */
  premiereFois: (cle: string) => boolean = () => true;
  /** En Construire, on ne parle à personne, et ce qui n'est pas à bâtir ne répond pas : ni menu, ni passage en Agir. Ce qui est posé dessous répond, lui. */
  private neRepondPas(p: Vec): keyof typeof SOURDS | null {
    if (this.familles.passantSous(p)) return 'gens';
    const c = this.recolte.sous(p, PORTEE_VISITE);
    if (!c) return null;
    if ('personneId' in c || 'gibierId' in c || 'beteId' in c) return 'gens';
    // Les bêtes d'un enclos y vont où elles veulent : tout l'enclos est à elles.
    if ('enclosId' in c) {
      const { enclosId } = c;
      return this.partie.etat.simulation?.elevage?.enclos.find((x) => x.id === enclosId)?.troupes.length ? 'gens' : null;
    }
    return 'sauvageId' in c || 'marqueId' in c || 'tasId' in c || 'sacId' in c || 'charretteId' in c ? 'choses' : null;
  }
  /** Une échelle ou un escalier sous le doigt ; une lucarne, quand on voit les toits. */
  private hautEn(p: Vec): Session['hautChoisi'] {
    const { reel } = this.partie;
    if (!this.niveaux.liste.length) return null;
    const x = liaisonSous(reel, p, this.niveaux.haut, this.camera.metres(6));
    if (x) return { maisonId: x.maison.id, liaisonId: x.liaison.id, ici: p };
    const b = this.niveaux.n ? panSous(reel, this.niveaux.n, p, Math.max(0.3, this.camera.metres(16))) : null;
    if (b) return { maisonId: b.maison.id, pan: b.pan, ici: p };
    const l = lucarneSous(reel, p);
    return l && !this.toitsOuverts().includes(l.maison.id) ? { maisonId: l.maison.id, lucarneId: l.lucarne.id, ici: p } : null;
  }
  /** Ce qui est bâti sous ce point : ce que le doigt touche vraiment, puis un mur ou une porte tout près, puis la maison. */
  private batiEn(p: Vec): Touchee | { portail: { traceId: string; portailId: string } } | null {
    const { etat } = this.partie;
    const toitsOuverts = this.toitsOuverts();
    const portail = portailSous(etat, p, this.camera.metres(16));
    if (portail) return { portail };
    const meuble = meubleSous(etat, p, { tolerance: 0, toitsOuverts, preferer: this.selection.cible });
    if (meuble && !aPlat(etat.meubles.find((m) => m.id === meuble.meubleId)?.type ?? '')) return meuble;
    const [objet] = quoiSous(etat, p, { tolerance: 0, genres: ['exterieur'], toitsOuverts, preferer: this.selection.cible });
    if (objet) return objet;
    const { cible, partie } = this.selection;
    for (const t of mursSous(etat, p, { tolerance: this.camera.metres(18), toitsOuverts, preferer: partie ?? (cible?.genre === 'ouverture' ? cible : null) })) return t.genre === 'bord' ? { genre: 'ouverture', maisonId: t.maisonId, ouvertureId: t.ouvertureId } : t;
    return meuble ?? this.choseEn(p);
  }
  private choisirBati(c0: NonNullable<ReturnType<Session['batiEn']>>, p: Vec): void {
    const c = 'portail' in c0 ? ({ genre: 'trace', traceId: c0.portail.traceId } as const) : c0;
    const o = ongletDe(c);
    if (this.outil !== o) this.entrerDans(o);
    this.maisonEntiere = false;
    this.construire.liste = null;
    this.construire.infos = null;
    // Une maison touchée dedans : c'est de cette pièce-là que l'on parle.
    const dedans = c.genre === 'maison' ? pieceSous(this.partie.etat, p) : null;
    if ('portail' in c0) this.selection.choisirPortail(c0.portail);
    else if (c.genre === 'piece') this.selection.choisir({ ...c, pieceId: c.pieceId.split('~')[0]! });
    else this.selection.choisir(dedans && c.genre === 'maison' && dedans.maison.id === c.maisonId ? { genre: 'piece', maisonId: c.maisonId, pieceId: dedans.piece.id.split('~')[0]! } : c);
    this.selection.ici = p;
    this.tiroir = null;
    this.vibrer(8);
    this.rebondir();
  }
  /** Pendant qu'on déplace : toucher un endroit y amène la chose. Pendant qu'on agrandit : un autre coin, un autre mur. */
  private toucherRetouche(p: Vec): void {
    const { cible } = this.selection;
    const { etat } = this.partie;
    if (!cible) return;
    if (this.construire.retouche === 'agrandir' || this.construire.retouche === 'plier') {
      const [t] = mursSous(etat, p, { tolerance: this.camera.metres(22), toitsOuverts: this.toitsOuverts() });
      if (t && (t.genre === 'coin' || t.genre === 'pan') && 'maisonId' in cible && t.maisonId === cible.maisonId) this.selection.choisir(t);
      return;
    }
    const b = this.boiteDe(cible);
    const e = b && essaiDeplacer(this, etat, cible, { x: p.x - (b.x0 + b.x1) / 2, y: p.y - (b.y0 + b.y1) / 2 }, this.aimant);
    if (!e) return;
    const { maisonEntiere } = this;
    if (e.r.ok && e.r.bloque) this.avis(e.r.avis ?? '', 'limite');
    else this.appliquer(e.r);
    this.maisonEntiere = maisonEntiere;
  }
  /** Une entrée, une échelle, ou le sol d'un autre étage que celui du pays. Faux : ce toucher est pour le pays. */
  private toucherEtage(p: Vec): boolean {
    const { etages: r, recolte } = this;
    if (!r.lieu) return false;
    const chose = this.outil === 'agir' && !this.deLoin ? recolte.sous(p, PORTEE_VISITE) : null;
    const quelquUn = !!chose && 'personneId' in chose;
    const vers = quelquUn || this.deLoin ? null : r.passage(p);
    const dessous = r.sous(p);
    if (vers === null && !dessous) return false;
    this.nature = this.lue = null;
    this.rebasculer = null;
    // Un tiroir ouvert : ce toucher ne fait que le refermer.
    if (this.tiroir) {
      this.tiroir = null;
      return true;
    }
    if (vers !== null) {
      r.choisir(vers);
      this.vibrer(8);
    } else if (chose && recolte.aNommer(chose)) { if (!this.bureau || !recolte.derouler(chose, p, this.camera.versEcran(p), false)) recolte.nommer(chose, p); }
    else if (this.outil === 'agir') this.allerDessous(p);
    return true;
  }
  /** Le personnage, ou celui à qui l'on parle, va à cet endroit de l'étage montré ; il prend les échelles qu'il faut. */
  private allerDessous(p: Vec): void {
    const { qui } = this.dictee;
    const { n } = this.etages;
    // Le doigt tenu n'y ferait rien non plus : on ne le propose pas.
    if (!qui && this.promeneur.occupe) return this.recolte.sous(p, PORTEE_VISITE) ? void this.promeneur.toucher(p) : this.avis(ROCHE);
    if (this.recolte.appliquer(qui ? envoyerAEtage(this.partie.etat, qui, p, n) : allerA(this.partie.etat, p, n)) && qui && !this.message) this.avis('Il y va.');
  }
  /** Un autre niveau des maisons va paraître : ce qui était ouvert ou choisi parlait de celui d'avant. */
  changerNiveau(passer: () => void): void {
    this.arreterGeste();
    this.roulette.fermer();
    if (this.tiroir === 'recolte') this.tiroir = null;
    this.selection.choisir(null);
    this.nature = this.solChoisi = this.champChoisi = this.hautChoisi = null;
    this.guides = { marques: [] };
    passer();
    this.construire.garder();
    this.placement?.revoir();
    this.memoMarques = null;
    this.version++;
  }
  /** Le doigt touche le plancher de là-haut, en visite. Faux : ce toucher est pour le pays. */
  private toucherNiveau(p: Vec, ecran: Vec): boolean {
    const { niveaux: r, recolte } = this;
    if (!r.n || !this.visite) return false;
    if (!r.sous(p)) {
      // Toucher une maison referme tout, comme son toit.
      const visee = regarder.viser(this, ecran);
      if (visee?.genre !== 'maison' || this.tiroir) return false;
      r.montrer(null);
      return true;
    }
    this.nature = this.lue = null;
    this.rebasculer = null;
    if (this.tiroir) {
      this.tiroir = null;
      return true;
    }
    if (this.outil !== 'agir') return true;
    const chose = this.choseLaHaut(p);
    if (chose) { if (!this.bureau || !recolte.derouler(chose, p, ecran, false)) recolte.nommer(chose, p); }
    else if (this.dictee.qui) { if (recolte.appliquer(envoyerAEtage(this.partie.etat, this.dictee.qui, p, r.sol!)) && !this.message) this.avis('Il y va.'); }
    else this.rebasculer = this.promeneur.toucher(p, r.sol);
    return true;
  }
  /** Quelqu'un, ou un meuble, au niveau montré. */
  private choseLaHaut(p: Vec): CibleAgir | null {
    const c = this.recolte.active && !this.deLoin ? this.recolte.sous(p, PORTEE_VISITE) : null;
    return c && 'personneId' in c ? c : this.recolte.active ? this.niveaux.meuble(p) : null;
  }
  /** Un autre étage vient de paraître. */
  changerEtage(n: number): void {
    this.pinceau.etage = n < 0 ? n : -1;
    if (n < -1 && (this.pinceau.travail === 'carriere' || this.pinceau.travail === 'salle')) this.pinceau.choisirTravail('galerie');
  }
  /** On trace une galerie ou une demeure : la mine se regarde aussi en construisant. */
  get traceDessous(): boolean {
    return this.outil === 'terrain' && (this.pinceau.travail === 'galerie' || this.pinceau.travail === 'salle');
  }
  /** On peut regarder sous terre : en visite, ou en y traçant. */
  get etagesPermis(): boolean {
    return (this.visite && !this.ecriture) || this.traceDessous;
  }
  /** Agir : ce qui a une petite carte sous le doigt, si ni porte, ni toit, ni pancarte ne répond à cet endroit. */
  private aRecolter(p: Vec, ecran: Vec): CibleAgir | null {
    if (this.outil !== 'agir' || this.camera.vue.echelle < ECHELLE_NATURE) return null;
    const nue = this.recolte.maisonNue(p);
    // Un tas laissé dans une maison sans toit se touche aussi.
    const tas = nue && this.recolte.tasSous(p);
    if (nue) return tas ? { tasId: tas.tasId, dessous: nue } : nue;
    const v = regarder.viser(this, ecran);
    return v ? (v.genre === 'maison' ? this.recolte.maison(v.maisonId) : null) : this.recolte.sous(p, PORTEE_VISITE);
  }
  /** Un objet du dehors, un tracé ou un mur libre juste sous le doigt. */
  private objetEn(p: Vec): Extract<Choisie, { genre: 'exterieur' | 'trace' | 'maison' }> | null {
    const { etat } = this.partie;
    const tolerance = this.camera.metres(8);
    const [c] = quoiSous(etat, p, { tolerance, genres: ['exterieur', 'trace'] });
    if (c?.genre === 'exterieur' || c?.genre === 'trace') return c;
    const [t] = mursSous(etat, p, { tolerance });
    return t && !maisonDe(etat, t.maisonId) ? { genre: 'maison', maisonId: t.maisonId } : null;
  }
  /** Vue de loin : les maisons ne sont plus que des dessins, leur toit ne s'ouvre pas. */
  get deLoin(): boolean {
    return this.surLaCarte && this.camera.vue.echelle < seuilsVueLointaine(this.camera.largeur, this.camera.hauteur).loin;
  }
  private natureEn(p: Vec, portee = 22): CibleNature | null {
    return this.surLaCarte && this.camera.vue.echelle >= ECHELLE_NATURE ? (natureSous(this.partie.etat, p, { tolerance: this.camera.metres(portee) })[0] ?? null) : null;
  }

  /** Le doigt vient de se poser : quelqu'un qui marche ne lui échappera pas. */
  poseDoigt(ecran: Vec): void {
    this.duTiroirAuDoigt = false;
    this.recolte.retenir(this.camera.versMonde(ecran));
  }
  /** Le repère d'un collet : son petit menu, d'un simple toucher, en Regarder comme en Agir ; on reste dans le même mode. */
  private ouvrirRepere(ecran: Vec, tenue: boolean): boolean {
    const c = this.recolte.repere(ecran);
    if (!c || !('point' in c)) return false;
    this.nature = this.lue = null;
    this.rebasculer = null;
    return this.recolte.derouler(c, c.point, ecran, false, tenue);
  }
  /** Agir : ce qu'on peut faire de la chose, ou du sol, à cet endroit. Appui long, clic droit, ou Entrée. Faux s'il n'y a rien. */
  derouler(ecran: Vec): boolean {
    this.nouvelleAction();
    const p = this.camera.versMonde(ecran);
    this.ancre = p;
    // Sur ordinateur, quelqu'un d'une famille : la même petite carte qu'au clic simple.
    const voisin = this.bureau && !this.tiroir && !this.dictee.qui ? this.familles.passantSous(p) : null;
    if (voisin) {
      this.familles.ouvrir(voisin.famille!);
      return true;
    }
    if (this.etages.sous(p)) {
      const c = this.recolte.active ? this.recolte.sous(p, PORTEE_VISITE) : null;
      if (c && this.recolte.derouler(c, p, ecran, false)) return true;
      this.avis(ROCHE);
      return false;
    }
    if (this.niveaux.sous(p)) {
      const c = this.choseLaHaut(p);
      if (c) return this.recolte.derouler(c, p, ecran, false);
      this.promeneur.aller(p, this.niveaux.sol);
      return true;
    }
    if (this.ouvrirRepere(ecran, true)) return true;
    const visee = regarder.viser(this, ecran);
    // La chose sous le doigt, une maison finie, ou le sol nu.
    const dedans = visee || this.camera.vue.echelle < ECHELLE_NATURE ? null : pieceSous(this.partie.etat, p)?.maison.id;
    const lu = this.aRecolter(p, ecran);
    // Un tas sur le plancher : la maison suit dans le même menu.
    const premier = lu && 'tasId' in lu && !lu.dessous && dedans ? { ...lu, dessous: { maisonId: dedans } } : lu;
    const battant = this.recolte.active ? (battantEn(this, p)?.ouvertureId ?? portailEn(this, p)?.portailId) : undefined;
    // Un banc, une clôture, un mur libre : c'est d'eux que l'on parle, pas de l'herbe dessous.
    // Une pancarte passe aussi avant le champ, l'enclos ou la maison où elle est plantée.
    const objet = this.recolte.active ? this.objetEn(p) : null;
    const pancarte = objet?.genre === 'exterieur' && porteUnNom(this.partie.etat.exterieurs.find((x) => x.id === objet.exterieurId)?.type ?? '');
    const chose = pancarte || !premier || 'sauvageId' in premier || 'point' in premier ? objet : null;
    const c = (battant !== undefined ? { battantId: battant } : null) ?? (chose ? { chose } : premier) ?? (visee?.genre === 'maison' && this.recolte.active ? { maisonId: visee.maisonId } : null) ?? (dedans !== undefined && dedans !== null && this.recolte.active ? { maisonId: dedans } : null) ?? (this.camera.vue.echelle >= ECHELLE_NATURE && !visee ? this.recolte.sol(p) : null);
    if (c && this.recolte.derouler(c, p, ecran, !('sauvageId' in c || 'marqueId' in c || 'personneId' in c || 'point' in c || 'parcelleId' in c || 'tasId' in c) && !!this.choseEn(p))) return true;
    // Une porte, une clôture, un objet sans usage : le même geste les modifie, comme en Regarder.
    this.muette = this.modifier(ecran);
    if (this.muette) this.vibrer(12);
    else if (this.camera.vue.echelle < ECHELLE_NATURE) this.avis('Approche-toi pour agir.');
    else if (this.promeneur.present && !visee) {
      // Le sol nu : le doigt tenu l'y envoie, même en plein travail.
      this.vibrer(12);
      if (this.dictee.qui) this.recolte.envoyer(this.dictee.qui, p);
      else this.promeneur.aller(p);
      return true;
    } else this.avis('Rien à faire ici.');
    return this.muette;
  }
  /** Doigt maintenu : ouvre Construire sur la chose qui est dessous ; si on y est déjà, la prend, quel que soit l'onglet. */
  toucherLong(ecran: Vec): void {
    this.muette = false;
    if (this.main || this.ecriture || this.outil === 'terrain' || this.dictee.zone) return;
    if (this.visite) {
      if (this.outil === 'agir') return void this.derouler(ecran);
      if (this.ouvrirRepere(ecran, true)) return;
      this.muette = this.modifier(ecran);
      if (this.muette) this.vibrer(12);
      else if (this.etages.sous(this.camera.versMonde(ecran))) this.avis('Touche Agir pour commander ton personnage.');
      return;
    }
    // Un doigt qui hésite sur une poignée la tire quand même : il ne prend pas toute la maison.
    if (attraper(this, ecran)) return;
    const choisie = this.choseEn(this.camera.versMonde(ecran));
    if (!choisie) return;
    const onglet = ongletDe(choisie);
    if (onglet !== this.outil) this.entrerDans(onglet);
    this.nature = this.solChoisi = this.champChoisi = this.hautChoisi = null;
    this.construire.liste = null;
    this.tiroir = null;
    this.longue = enMaison(choisie);
    this.selection.choisir(this.longue);
    this.vibrer(12);
    this.rebondir();
    this.version++;
  }

  glisserDebut(depart: Vec, p: Vec, { long, suite }: { long: boolean; suite: boolean }): void {
    this.nouvelleAction();
    this.doigt = p;
    this.geste = null;
    this.carteAuDoigt = false;
    this.surCarte = this.dansZone(depart);
    this.auLarge = this.dansZone(depart, BORD);
    if (this.ecriture) return;
    if (suite) {
      this.carteAuDoigt = this.dernierDeux === 'carte';
      return;
    }
    if (long && this.muette) {
      this.carteAuDoigt = true;
      this.doigt = depart;
      return;
    }
    this.familles.lacher();
    if (this.familles.trace) this.geste = this.familles.saisir(depart, p);
    else if (this.dictee.zone) this.geste = this.dictee.geste(depart);
    else if (this.roulette.ouverte) {
      // Le même doigt la fait défiler ; un autre, à côté, la referme et bouge la carte.
      if (long && this.roulette.tenue) this.geste = this.roulette.geste(depart);
      else this.roulette.fermer();
    }
    else if (long && this.longue) this.geste = deplacer(this, this.longue, depart);
    else if (this.main) this.geste = gestePoser(this, this.main, depart);
    else {
      const poteau = attraperPoteau(this, depart);
      const prise = poteau ? null : attraper(this, depart);
      this.geste = poteau ? tirerPoteau(this, poteau, depart) : prise ? tirer(this, prise, depart) : OUTILS[this.outil].saisir(this, depart, p);
    }
    this.longue = null;
    this.carteAuDoigt = !this.geste;
    if (this.carteAuDoigt) this.doigt = depart;
    this.version++;
  }
  glisser(p: Vec): void {
    if (this.carteAuDoigt) this.camera.deplacer(p.x - this.doigt.x, p.y - this.doigt.y);
    this.doigt = p;
    this.surCarte ||= this.dansZone(p);
    this.auLarge ||= this.dansZone(p, BORD);
    if (this.surCarte) this.geste?.bouger(p);
  }
  private dansZone(p: Vec, retrait = 0): boolean {
    const z = this.camera.zone;
    return p.x >= z.x0 + retrait && p.x <= z.x1 - retrait && p.y >= z.y0 + retrait && p.y <= z.y1 - retrait;
  }
  glisserFin(): void {
    const { geste } = this;
    this.geste = null;
    this.carteAuDoigt = false;
    // Lâché sur le tiroir ou une barre après en être sorti : le joueur renonce.
    if (this.main && geste && !this.dansZone(geste.lieu?.() ?? this.doigt)) geste.annuler();
    else geste?.finir();
    if (geste) this.version++;
  }
  glisserCoupe(cause: 'deuxieme' | 'systeme' | 'abandon'): void {
    const { geste } = this;
    this.geste = null;
    this.carteAuDoigt = false;
    if (!geste) return;
    if (cause === 'abandon' || (cause === 'deuxieme' && geste.auDeuxieme === 'annuler')) geste.annuler();
    else geste.finir();
    this.version++;
  }
  /** Termine proprement ce qui est en cours avant une commande venue d'ailleurs. */
  arreterGeste(): void {
    this.glisserCoupe('systeme');
    this.deuxFin();
  }

  deuxDebut(centre: Vec, doigts: readonly Vec[]): void {
    this.longue = null;
    if (this.ecriture) return;
    this.nouvelleAction();
    this.deuxDoigts = { mode: this.peutTourner(doigts) ? 'attente' : 'carte', facteur: 1, centre };
  }

  /**
   * Avec une chose choisie, tourner franchement les doigts sans les écarter la fait tourner ; tout le reste zoome
   * et déplace la carte. L'intention se décide une fois, dès qu'elle est nette, et vaut jusqu'au lever des doigts.
   */
  deux(g: DeuxDoigts): void {
    let d = this.deuxDoigts;
    if (!d) return;
    if (d.mode === 'attente') {
      d.facteur *= g.facteur;
      const [tourne, ecarte, glisse] = [Math.abs(g.angle), Math.abs(Math.log(d.facteur)), Math.hypot(g.centre.x - d.centre.x, g.centre.y - d.centre.y)];
      if (tourne >= TOURNER && ecarte <= ECART_TOURNER) {
        this.deuxDoigts = d = { mode: 'tourner', r: new RotationDeux(this, this.selection.cible!), angle: g.angle, retard: g.angle, centre: g.centre };
        this.vibrer(10);
      } else if (ecarte > ECART_TOURNER || (ecarte > PINCER && ecarte > tourne * 0.6) || (glisse > GLISSER_DEUX && tourne < TOURNER / 2)) {
        this.camera.pincer(d.centre, g.avant, d.facteur / g.facteur);
        this.deuxDoigts = d = { ...d, mode: 'carte' };
      } else return;
    }
    if (d.mode === 'tourner') {
      [d.angle, d.centre] = [g.angle, g.centre];
      d.r.tourner(d.angle - d.retard, d.centre);
    } else this.camera.pincer(g.avant, g.centre, g.facteur);
  }
  deuxFin(): void {
    const d = this.deuxDoigts;
    if (!d) return;
    this.deuxDoigts = null;
    this.dernierDeux = d.mode === 'tourner' ? 'tourner' : 'carte';
    if (d.mode === 'tourner') {
      if (d.retard) d.r.tourner(d.angle, d.centre);
      d.r.finir();
    }
    this.version++;
  }
  private peutTourner(doigts: readonly Vec[]): boolean {
    const c = this.selection.cible;
    if (this.main || !seTourne(this.partie.etat, c)) return false;
    // Chose sortie de l'écran : on ne la tournerait pas sans le voir.
    const b = this.boiteDe(c);
    const z = this.camera.zone;
    if (!b) return false;
    const [p, q] = [this.camera.versEcran({ x: b.x0, y: b.y0 }), this.camera.versEcran({ x: b.x1, y: b.y1 })];
    if (q.x <= z.x0 || p.x >= z.x1 || q.y <= z.y0 || p.y >= z.y1) return false;
    // Des doigts posés loin de la chose s'adressent à la carte.
    const portee = Math.max(80, 1.5 * Math.max(q.x - p.x, q.y - p.y));
    return doigts.some((v) => Math.hypot(v.x - (p.x + q.x) / 2, v.y - (p.y + q.y) / 2) <= portee);
  }

  // ───────────────────────────── Clavier et souris ─────────────────────────────

  /** Touches de déplacement tenues ; la carte prend de la vitesse et s'arrête en douceur. */
  private readonly poussees = new Map<string, Vec>();
  private elan: Vec = { x: 0, y: 0 };
  private zoomReste = 0;
  private zoomCentre: Vec | null = null;
  espaceTenue = false;
  /** Espace a servi à bouger la carte : la relâcher ne met pas en pause. */
  espaceServie = false;
  /** Ce que la souris survole et choisirait d'un clic. */
  private survol: Touchee | null = null;
  /** Maisons dont le joueur a refermé le toit à la main. */
  private readonly toitsFermes = new Set<string>();

  pousser(cle: string, sens: Vec | null): void {
    if (sens) this.poussees.set(cle, sens);
    else this.poussees.delete(cle);
  }
  /** Zoome peu à peu (`force` : logarithme du rapport), autour d'un point ou du milieu de la carte. */
  zoomerDoux(force: number, centre?: Vec): void {
    this.zoomReste = Math.max(-1.6, Math.min(1.6, this.zoomReste + force));
    this.zoomCentre = centre ?? null;
  }
  private deriver(dt: number): void {
    let [x, y] = [0, 0];
    for (const p of this.poussees.values()) [x, y] = [x + p.x, y + p.y];
    const l = Math.hypot(x, y) || 1;
    const k = Math.min(1, dt * 9);
    this.elan = { x: this.elan.x + ((x / l) * 760 - this.elan.x) * k, y: this.elan.y + ((y / l) * 760 - this.elan.y) * k };
    if (!this.poussees.size && Math.hypot(this.elan.x, this.elan.y) < 6) this.elan = { x: 0, y: 0 };
    if (this.elan.x || this.elan.y) this.camera.deplacer(-this.elan.x * dt, -this.elan.y * dt);
    if (!this.zoomReste) return;
    const pas = Math.abs(this.zoomReste) < 0.004 ? this.zoomReste : this.zoomReste * Math.min(1, dt * 16);
    this.zoomReste -= pas;
    const z = this.camera.zone;
    this.camera.zoomer(this.zoomCentre ?? { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }, Math.exp(pas));
  }

  /** Espace : tenue, la souris déplace la carte ; simplement frappée, pause ou reprise. */
  tenirEspace(appui: boolean): void {
    if (appui) this.espaceServie = false;
    else if (this.espaceTenue && !this.espaceServie) this.partie.basculerPause();
    this.espaceTenue = appui;
  }
  oublierEspace(): void {
    this.espaceServie = true;
    this.espaceTenue = false;
  }

  /** Une petite carte de quelqu'un est ouverte : toucher à côté la referme, et rien d'autre, même sur leur propre terre. Une autre famille, ou l'invité, prend sa place d'un seul toucher. Elle n'a pas de croix. */
  private toucherACote(p: Vec): boolean {
    if (!this.familles.carte && this.maFamille.carte === null) return false;
    if (!this.tiroir) {
      const invite = MA_FAMILLE_BRANCHEE ? this.maFamille.sous(p) : null;
      const autre = invite ?? this.familles.sous(p);
      if (autre && autre !== (this.familles.carte?.id ?? this.maFamille.carte)) {
        (invite ? this.maFamille : this.familles).ouvrir(autre);
        return true;
      }
    }
    this.familles.fermer();
    this.maFamille.fermer();
    // Sous un tiroir, on ne la voyait pas : ce toucher est pour lui.
    return !this.tiroir;
  }
  /** Y a-t-il quelque chose à quitter ? Sinon la barre principale est là, et la carte seule. */
  get peutRevenir(): boolean {
    return !!this.familles.trace || !!this.familles.carte || this.maFamille.carte !== null || this.roulette.ouverte || this.fileOuverte || !!this.dictee.enCours || !!this.main || !!this.tiroir || !!this.nature || !!this.selection.cible || this.outil !== 'regarder';
  }
  /** Le bouton Retour, Échap et le retour du téléphone : un cran en arrière. Faux s'il n'y a rien à quitter. */
  revenir(): boolean {
    if (this.nommer.question) {
      this.nommer.repondre(null);
      return true;
    }
    if (!this.peutRevenir) return false;
    this.nouvelleAction();
    if (this.familles.trace) {
      this.familles.annulerTrace();
      return true;
    }
    if (this.familles.carte) {
      this.familles.fermer();
      return true;
    }
    if (this.maFamille.carte !== null) {
      this.maFamille.fermer();
      return true;
    }
    if (this.roulette.ouverte) {
      this.roulette.fermer();
      return true;
    }
    if (this.fileOuverte) {
      this.montrerFile(false);
      return true;
    }
    if (this.recolte.pointage) {
      this.recolte.pointage = null;
      this.version++;
      return true;
    }
    if (this.cherche) {
      this.cherche = false;
      this.version++;
      return true;
    }
    if (!this.tiroir && this.dictee.quitter()) return true;
    const { construire } = this;
    if (this.trace.questions.length) this.trace.repondre(false);
    // Le même effet que le bouton de gauche, en bas : « Effacer le tracé » ou « Retour ». Ce qui est déjà posé en série, lui, est bâti : c'est « Terminer ».
    else if (this.main || this.outil === 'terrain' || construire.retouche) {
      if (enSerie(this.main) && construire.entame) {
        // Déjà bâti : on revient aux sections, pas à la liste d'où cela vient.
        construire.terminer();
        this.ouvrirConstruire();
      }
      else construire.demanderRetrait();
    } else if (this.visite) {
      if (this.tiroir) this.tiroir = null;
      else if (this.nature || this.selection.cible) {
        this.nature = null;
        this.selection.choisir(null);
      } else this.changerOutil('regarder');
    } else if (construire.reculer()) return true;
    else if (this.tiroir && this.tiroir !== 'construire' && this.tiroir !== 'menu') this.tiroir = null;
    else if (this.nature || this.solChoisi || this.champChoisi || this.hautChoisi || this.selection.cible) this.ouvrirConstruire();
    else this.quitterConstruire();
    this.version++;
    return true;
  }

  /** Touche T : en Regarder, tous les toits ; en Construire, celui de la maison choisie. */
  basculerToit(): void {
    if (this.visite) return this.basculerTousToits();
    const id = maisonDeCible(this.partie.etat, this.selection.cible) ?? (this.partie.etat.maisons.length === 1 ? this.partie.etat.maisons[0]!.id : null);
    if (!id) return this.avis('Choisis d’abord une maison.');
    if (!this.toitsFermes.delete(id)) this.toitsFermes.add(id);
    this.version++;
  }

  /** La souris passe ici (px), ou s'en va : retient ce qu'un clic choisirait, et rend le pointeur à montrer. */
  survoler(p: Vec | null): string {
    if (this.outil === 'terrain' && !this.geste) {
      this.pinceau.ici = p && this.camera.versMonde(p);
      this.memoMarques = null;
      return p ? 'crosshair' : '';
    }
    if (enChaine(this.main) && !this.geste && !this.ecriture) this.trace.survoler(p);
    if (this.main?.genre === 'sol' && !this.geste && !this.ecriture) this.brosse.survoler(p && this.camera.versMonde(p));
    const avant = this.survol;
    const { curseur, cible } = this.viser(p);
    this.survol = cible && !this.estChoisie(cible) ? cible : null;
    if (avant !== this.survol && !(avant && this.survol && JSON.stringify(avant) === JSON.stringify(this.survol))) this.memoMarques = null;
    return curseur;
  }
  private estChoisie(c: Touchee): boolean {
    const { cible, partie } = this.selection;
    return estPartieDeMur(c) ? !!partie && memeTouche(this.partie.etat, c, partie) : !!cible && !partie && memeCible(c, cible);
  }
  private viser(p: Vec | null): { curseur: string; cible: Touchee | null } {
    if (!p || this.ecriture) return { curseur: '', cible: null };
    if (this.dictee.zone) return { curseur: 'crosshair', cible: null };
    if (this.geste) return { curseur: enChaine(this.main) ? 'crosshair' : 'grabbing', cible: null };
    if (this.main) return { curseur: enChaine(this.main) ? 'crosshair' : 'copy', cible: null };
    const prise = attraper(this, p);
    if (prise) {
      if (prise.genre === 'rotation') return { curseur: 'tourner', cible: null };
      if (prise.genre === 'coin' || prise.genre === 'ouverture' || prise.genre === 'portail') return { curseur: 'move', cible: null };
      if (prise.genre === 'pan' || prise.genre === 'bord') {
        const mur = contourMur(this.partie.etat, prise.cible)?.points;
        const couche = !!mur && Math.abs(mur[1]!.x - mur[0]!.x) > Math.abs(mur[1]!.y - mur[0]!.y);
        return { curseur: couche === (prise.genre === 'bord') ? 'ew-resize' : 'ns-resize', cible: null };
      }
      const c = this.boiteDe(this.selection.cible)!;
      const [dx, dy] = [prise.point.x - (c.x0 + c.x1) / 2, prise.point.y - (c.y0 + c.y1) / 2];
      return { curseur: dx * dy > 0 ? 'nwse-resize' : 'nesw-resize', cible: null };
    }
    if (this.visite && this.recolte.repere(p)) return { curseur: 'pointer', cible: null };
    const la = this.visite || this.outil === 'terrain' || this.construire.retouche ? OUTILS[this.outil].viser(this, p) : this.batiEn(this.camera.versMonde(p));
    const cible: Touchee | null = la && 'portail' in la ? { genre: 'trace', traceId: la.portail.traceId } : la;
    if (cible) return { curseur: this.estChoisie(cible) && !this.visite ? 'move' : 'pointer', cible };
    return { curseur: 'grab', cible: null };
  }

  // ───────────────────────────── À chaque image ─────────────────────────────

  /** Fait avancer le temps, les animations et le défilement au bord. */
  avancer(dt: number): void {
    this.partie.avancer(dt);
    this.construire.suivrePrix();
    // En marchant, on découvre : la brume se lève sans aucune commande.
    this.guetter();
    this.promeneur.suivre(dt);
    this.recolte.suivre(dt);
    this.familles.avancer(dt);
    if (MA_FAMILLE_BRANCHEE) this.maFamille.avancer(dt);
    this.dictee.suivre();
    this.roulette.suivre(dt);
    this.camera.avancer(dt);
    this.etages.avancer(dt);
    this.niveaux.avancer(dt);
    // La chose rattrape en douceur l'angle qu'il a fallu pour reconnaître le geste.
    const d = this.deuxDoigts;
    if (d?.mode === 'tourner' && d.retard) {
      d.retard = Math.abs(d.retard) < 0.004 ? 0 : d.retard * Math.exp(-dt * 16);
      d.r.tourner(d.angle - d.retard, d.centre);
    }
    this.deriver(dt);
    this.rebond = Math.max(0, this.rebond - dt);
    if (this.message && (this.message.reste -= dt) <= 0) this.message = null;
    this.trace.suivre();
    this.brosse.suivre(dt);
    this.placement?.suivre(dt);
    if (!this.message && this.aDire.length) this.avis(this.aDire.shift()!);
    if (this.outil === 'terrain') {
      const { version } = this.pinceau;
      this.pinceau.suivre(this.partie.etat, dt);
      if (version !== this.pinceau.version && !this.geste) this.version++;
    }
    if (this.geste?.defile && this.auLarge) this.defiler(dt);
  }
  private defiler(dt: number): void {
    const z = this.camera.zone;
    const pousse = (v: number, bas: number, haut: number): number => (v < bas + BORD ? Math.min(1, (bas + BORD - v) / BORD) : v > haut - BORD ? -Math.min(1, (v - haut + BORD) / BORD) : 0);
    const d = this.geste?.lieu?.() ?? this.doigt;
    const [dx, dy] = [pousse(d.x, z.x0, z.x1), pousse(d.y, z.y0, z.y1)];
    if (!dx && !dy) return;
    const { cx, cy } = this.camera.vue;
    this.camera.deplacer(dx * 320 * dt, dy * 320 * dt);
    if (cx !== this.camera.vue.cx || cy !== this.camera.vue.cy) this.geste?.bouger(this.doigt);
  }

  /** On choisit un toit : il se voit fermé. */
  private get voitLeToit(): boolean {
    return this.tiroir === 'construire' && this.construire.liste?.change?.titre === 'Toit';
  }
  /** Maisons dont on voit l'intérieur. */
  toitsOuverts(): string[] {
    const etat = this.guides.apercu ?? this.partie.etat;
    const toit = this.voitLeToit || (this.main?.genre === 'materiau' && this.main.source === 'toit') || (this.main?.genre === 'haut' && this.main.quoi === 'lucarne');
    if (toit) return [];
    if (this.niveaux.n !== null && this.outil !== 'batir' && this.outil !== 'meubler') return [...new Set([...etat.maisons.map((x) => x.id), ...this.toits])];
    // Bâtir et Meubler travaillent dans les maisons : toutes ouvertes. Ailleurs, ce que le joueur a choisi en visitant.
    const dedans = this.outil === 'batir' || this.outil === 'meubler';
    // Au Jardin, une halle seule s'ouvre aussi : on y pose des étals et des bancs.
    const halle = (id: string): boolean => this.outil === 'jardin' && nombreHalles(etat, id) > 0 && nombreHalles(etat, id) === nombrePieces(etat, id);
    return etat.maisons.map((x) => x.id).filter((id) => (dedans || halle(id) ? !this.toitsFermes.has(id) : this.toits.has(id)))
      // Un poulailler s'ouvre aussi, quand on le demande.
      .concat(this.toits.size ? etat.exterieurs.filter((x) => x.type === 'poulailler' && this.toits.has(x.id)).map((x) => x.id) : [])
      .concat(this.toits.size ? maisonsDesFamilles(etat).map((x) => x.id).filter((id) => this.toits.has(id)) : []);
  }

  /** Place prise par les barres et le tiroir : les bulles de pancarte restent à côté. */
  private margesUtiles = { haut: 0, droite: 0, bas: 0, gauche: 0 };
  /** La bulle qu'on écrit se voit à tous les zooms. */
  affichage(): Affichage {
    // Le moteur peint la partie entière ; les outils, eux, n'ont que le niveau montré.
    const entier = this.guides.apercu && this.partie.entier(this.guides.apercu);
    const apercu = entier?.ok ? entier.etat : undefined;
    // Pendant un geste, les gens continuent leur vie.
    const { horloge, simulation, portes } = this.partie.etat;
    const grille = this.outil === 'batir' || (!!this.geste && !this.carteAuDoigt);
    // Une maison ou une pièce choisie a ses ronds tout autour : les bulles de pancarte leur laissent la place.
    const choix = this.selection.cible?.genre;
    const etiquettes = this.ecriture ? 'toujours' : !this.main && (choix === 'maison' || choix === 'piece') ? 'jamais' : null;
    const z = this.camera.zone;
    const m = { haut: z.y0, gauche: z.x0, bas: this.camera.hauteur - z.y1, droite: this.camera.largeur - z.x1 };
    if (JSON.stringify(m) !== JSON.stringify(this.margesUtiles)) this.margesUtiles = m;
    const etage = this.etages.affichage;
    // Le nom d'un lieu ne se lit qu'en Regarder ; sa pancarte n'a pas de bulle ailleurs.
    const { noms, pancartes } = nomsSurLaCarte(apercu ?? this.partie.etat);
    return { ...((this.niveaux.liste.length || this.main?.genre === 'haut') && { niveau: { n: this.niveaux.haut, ...(!this.visite && this.outil !== 'terrain' && { voulu: true as const }) } }), ...(noms.length && { pancartesDeLieu: pancartes, ...(this.outil === 'regarder' && !this.main && !this.familles.trace && { noms }) }), margesUtiles: this.margesUtiles, ...(etage && { etage }), ...(effetsCiel() !== 'completes' && { ciel: effetsCiel() }), grille, toitsOuverts: this.toitsOuverts(), marques: this.marques(), ...(etiquettes && { etiquettes }), ...((z) => z && { zonesDeTous: z })(this.dictee.zonesDeTous ?? this.familles.zoneDemandee), ...(this.dictee.cases?.acceptees.length ? { zonePeinte: this.dictee.cases } : this.outil === 'terrain' && !this.pinceau.vide && this.pinceau.travail !== 'champ' ? { zonePeinte: this.zonePeinte() } : {}), ...(apercu && { apercu: { ...apercu, horloge, ...(simulation && { simulation }), ...(portes && { portes }), ...(this.vuPendant(apercu) && { carte: this.vuPendant(apercu)! }) } }) };
  }

  private memoVu: { apercu: unknown; present: unknown; carte: EtatJeu['carte'] } | null = null;
  /** La carte d'un aperçu, avec la brume levée pendant le geste ; la même tant que rien ne change. */
  private vuPendant(apercu: EtatJeu): EtatJeu['carte'] {
    const present = this.partie.etat;
    if (!this.memoVu || this.memoVu.apercu !== apercu.carte || this.memoVu.present !== present.carte) this.memoVu = { apercu: apercu.carte, present: present.carte, carte: garderVu(apercu, present) };
    return this.memoVu.carte;
  }

  private zone: ZonePeinte | null = null;
  /** Les cases du pinceau ; le même objet tant que le devis n'a pas changé. */
  private zonePeinte(): ZonePeinte {
    const { apercu: a, travail } = this.pinceau;
    if (this.zone?.acceptees !== a.acceptees || this.zone.refusees !== a.refusees) this.zone = { sens: travail === 'rendre' ? 'retrait' : 'ajout', acceptees: a.acceptees, refusees: a.refusees };
    return this.zone;
  }

  private marques(): readonly Marque[] {
    const etat = this.guides.apercu ?? this.partie.etat;
    const { vue } = this.camera;
    const cle = [collectionDeReperes(this).map((c) => c.id).join('+'), this.partie.version, this.selection.version, this.version, vue.echelle, vue.cx, vue.cy, this.rebond, this.outil, this.pinceau.version].join();
    if (this.memoMarques?.cle === cle && !this.guides.marques.length && !this.guides.apercu) return this.memoMarques.marques;
    const marques = this.composer(etat);
    this.memoMarques = { cle, apercu: etat, marques };
    return marques;
  }

  private composer(etat: EtatJeu): Marque[] {
    const res: Marque[] = [];
    const enGeste = this.guides.cible !== undefined || this.guides.marques.length > 0;
    const cible = this.guides.cible !== undefined ? this.guides.cible : this.selection.cible;
    if (cible) {
      const c = enChoisie(cible);
      const partie = enGeste ? null : this.selection.partie;
      const trait = partie && contourMur(etat, partie)?.points;
      // Un mur d'enclos choisi se montre lui-même, sans le cadre de tout l'enclos.
      const portail = enGeste ? null : portailDe(etat, this.selection.portail);
      // Un portail choisi se montre lui-même, sans le cadre de toute sa clôture.
      if (portail) res.push({ style: 'selection', points: [portail.a, portail.b] });
      else if (!this.selection.partie || !('maisonId' in c) || maisonDe(etat, c.maisonId)) for (const points of this.contours(etat, c)) res.push({ style: 'selection', points: this.rebondi(points), ferme: true });
      if (!enGeste && !this.main) {
        if (trait && trait.length > 1) res.push({ style: 'selection', points: trait });
        for (const q of prises(this, etat, c)) {
          if (q.genre === 'rotation') res.push({ style: 'aimant', points: [this.pied(etat, c, q.point), q.point] });
          const active = !!partie && (q.genre === 'coin' || q.genre === 'pan') && memeTouche(etat, q.cible, partie);
          res.push({ style: active ? 'poigneeActive' : 'poignee', points: [vuePrise(q)] });
        }
      }
    }
    // À l'étage, la balustrade choisie montre les ronds de ses poteaux : on les tire d'ici.
    if (!enGeste && !this.visite) for (const p of rondsDesPoteaux(this)) res.push({ style: 'poignee', points: [p] });
    if (cible && !this.main) res.push(...this.liens(etat, cible));
    if (this.lue) {
      const lue = this.lueEn(etat);
      if (lue) res.push(lue);
    }
    // En visite, le pointeur suffit à dire qu'on peut toucher : rien ne s'entoure.
    if (this.survol && !enGeste && !this.visite) {
      const c = this.survol;
      const mur = estPartieDeMur(c) ? contourMur(etat, c)?.points : null;
      if (mur) res.push({ style: 'fantome', points: mur });
      else if (!estPartieDeMur(c)) for (const points of this.contours(etat, enChoisie(c))) res.push({ style: 'fantome', points, ferme: true });
    }
    const nature = !cible && this.nature && contourNature(etat, this.nature);
    if (nature) res.push({ style: 'selection', points: this.rebondi(nature.points), ferme: true });
    res.push(...this.dictee.marques(), ...this.familles.marques());
    for (const points of rondsDesCollets(this)) res.push({ style: 'fantome', points, ferme: true });
    for (const points of this.recolte.contours()) res.push({ style: 'selection', points, ferme: true });
    for (const points of this.nommer.contours()) res.push({ style: 'selection', points: [...points], ferme: true });
    if (this.bureau) for (const points of this.entoures(etat)) res.push({ style: 'selection', points, ferme: true });
    if (this.outil === 'terrain' && this.pinceau.ici) res.push({ style: 'aimant', points: rondPinceau(this.pinceau), ferme: true });
    res.push(...this.guides.marques);
    return res;
  }

  /** Sur ordinateur, tout ce qui a une fenêtre ouverte reste entouré : ici, ce que `recolte.contours` ne couvre pas (un voisin, sa maison, une porte). */
  private entoures(etat: EtatJeu): Vec[][] {
    const { ancre, familles, maFamille, recolte } = this;
    const rond = (p: Vec | null, r: number): Vec[][] => (p ? [Array.from({ length: 24 }, (_, i) => ({ x: p.x + Math.cos((i * Math.PI) / 12) * r, y: p.y + Math.sin((i * Math.PI) / 12) * r }))] : []);
    const qui = maFamille.carte ?? (familles.carte && familles.clique);
    if (qui) return rond(recolte.ouEst(qui) ?? ancre, 0.6);
    if (familles.carte) {
      const m = ancre && pieceSous(etat, ancre)?.maison;
      return m ? contourMaison(m) : rond(ancre, 0.8);
    }
    const c = this.roulette.ouverte ? recolte.ouverte : null;
    return c && ('battantId' in c || 'chose' in c) && !recolte.contours().length ? rond(ancre, 0.7) : [];
  }
  /** Une pancarte choisie montre d'un petit trait le mur de sa maison ; une maison choisie éclaire ses pancartes : elles bougent ensemble. */
  private liens(etat: EtatJeu, cible: Cible): Marque[] {
    if (cible.genre === 'maison' || cible.genre === 'piece') {
      return pancartesDe(etat, cible.maisonId).map((e) => ({ style: 'fantome', points: contourCible(etat, { genre: 'exterieur', exterieurId: e.id })?.points ?? [], ferme: true }));
    }
    const e = cible.genre === 'exterieur' && etat.exterieurs.find((x) => x.id === cible.exterieurId);
    const id = e && maisonDePancarte(etat, e.id);
    const m = id && batiDe(etat, id);
    if (!e || !m) return [];
    const pied = segmentsMur(m).map((x) => projeter(e, versMonde(m, x.a), versMonde(m, x.b))).reduce((x, y) => (y.d < x.d ? y : x));
    // Une enseigne ou une lanterne tient au mur même : le point suffit.
    return [...(pied.d > 0.1 ? [{ style: 'aimant' as const, points: [{ x: e.x, y: e.y }, pied.point] }] : []), { style: 'aimant', points: [pied.point] }];
  }

  /** Le moteur montre à tous les zooms la bulle d'une pancarte entourée : un contour d'un centimètre à son pied suffit, invisible. */
  private lueEn(etat: EtatJeu): Marque | null {
    const c = this.lue!;
    const e = c.genre === 'exterieur' && etat.exterieurs.find((x) => x.id === c.exterieurId);
    if (e) return { style: 'selection', points: [{ x: e.x - 0.01, y: e.y - 0.01 }, { x: e.x + 0.01, y: e.y - 0.01 }, { x: e.x, y: e.y + 0.01 }], ferme: true };
    const points = contourCible(etat, c)?.points;
    return points ? { style: 'selection', points, ferme: true } : null;
  }
  private contours(etat: EtatJeu, c: Choisie): Vec[][] {
    const m = c.genre === 'maison' ? maisonDe(etat, c.maisonId) : null;
    // Des murs libres : chacun est souligné, plutôt qu'un cadre qui passerait dans le vide.
    if (c.genre === 'maison' && !m) return poigneesMurs(etat, c.maisonId).flatMap((p) => (p.cible.genre === 'pan' ? [contourMur(etat, p.cible)!.points] : []));
    return m ? contourMaison(m) : [contourCible(etat, c)?.points ?? []].filter((k) => k.length > 1);
  }
  /** Petit rebond du contour à la pose : il part un peu plus grand et se serre. */
  private rebondi(points: Vec[]): Vec[] {
    if (!this.rebond || !points.length) return points;
    const t = 1 - this.rebond / DUREE_REBOND;
    const ecart = this.camera.metres(16) * (1 - t) * Math.cos(t * 7);
    const b = boite(points);
    const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    return points.map((p) => {
      const l = Math.hypot(p.x - c.x, p.y - c.y) || 1;
      return { x: p.x + ((p.x - c.x) / l) * ecart, y: p.y + ((p.y - c.y) / l) * ecart };
    });
  }
  /** Où la tige de la poignée ronde touche la chose. */
  private pied(etat: EtatJeu, c: Choisie, tete: Vec): Vec {
    const b = this.boiteDe(c, etat)!;
    return { x: tete.x, y: tete.y < b.y0 ? b.y0 : b.y1 };
  }

  boiteDe(c: Cible | null, etat = this.partie.etat): Boite | null {
    const points = c && contourCible(etat, c)?.points;
    return points?.length ? boite(points) : null;
  }
}
