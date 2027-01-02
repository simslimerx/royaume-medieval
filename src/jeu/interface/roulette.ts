import type { Vec } from '../../rendu/contrat';
import type { Boite } from '../../rendu/formes';
import type { IdRessource } from '../../donnees/ressources';
import { ICONE_EQUIPEMENT } from './chasse';
import { lesPremieres, sousLigne } from './deuxLignes';
import { type Fiche, type LigneFiche, PAUSE } from './fiches';
import type { IdEquipement } from './lectures';
import type { NomIcone } from './icones';
import type { Materiau } from './materiaux';
import { autourDe, poserACote } from './bureau';
import { nouer } from './mode';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';
import { sansMarque } from './tas';

/**
 * Le petit menu d'Agir : on tient le doigt sur une chose, ses actions paraissent à côté. Glisser jusqu'à l'une et lever la lance ; lever
 * sans avoir glissé laisse le menu ouvert, et l'on touche ce que l'on veut. Chaque action dit dessous ce qu'elle donne et combien de temps
 * (`deuxLignes.ts`) ; au-delà de cinq, les quatre plus utiles, puis « Le reste » à déplier. Les gestes simples (aller, modifier) partagent
 * une rangée ; lire et revenir sont dans le titre. Ni croix ni mot de pause : on touche à côté, et le temps arrêté se lit en haut de l'écran.
 * Sans élément de page : `rouleau.ts` le dessine, aux hauteurs calculées ici.
 */

export interface Cran {
  id: string;
  /** Le nom entier, pour la voix et les messages : « Ramasser des branches ». */
  nom: string;
  /** Un ou deux mots : « Branches ». */
  bref: string;
  detail: string;
  /** La deuxième ligne : « 7 bûches, 12 h », « Dans 3 j ». */
  sous: string;
  /** Au bout de la ligne : où en est ce qui est dessous, ou combien il y a d'actions dans « Le reste ». */
  note: string;
  sorte: LigneFiche['sorte'];
  /** Ce que cela rapporte : son image sert d'icône. */
  donne?: IdRessource;
  icone: NomIcone;
  avancement?: number;
  /** Une culture : sa vignette remplace l'icône ; `saisons` : quand elle se sème. */
  culture?: LigneFiche['culture'];
  saisons?: LigneFiche['saisons'];
  dessin?: LigneFiche['dessin'];
  choisie?: true;
  pale?: true;
  /** Ouvre un autre petit menu ; `suite` : mène ailleurs. Une petite flèche dans les deux cas. */
  vers?: LigneFiche['vers'];
  suite?: true;
  /** Le titre de ce qui est dessous. */
  section?: true;
  /** La question avant un geste sans retour, sous l'action touchée : `bref` et `sous`, puis « Oui ». */
  question?: true;
  /** Sur un chantier : l'image et le nom, sans deuxième ligne, dans une ligne plus basse. */
  fine?: true;
  /** Un mot en pastille, à côté du nom. */
  pastille?: string;
  /** Dans une liste de choix : les plus difficiles commencent ici, sous un trait. */
  trait?: true;
  /** « Le reste » : replié ou non. */
  reste?: 'ferme' | 'ouvert';
  /** Grisé pour de bon : il ne répond pas au doigt. */
  muet?: true;
  /** Où il est : une ligne à lui, la rangée des gestes simples, ou le titre. */
  ou: 'ligne' | 'geste' | 'titre';
}
type Fixe = Omit<Cran, 'bref' | 'note' | 'sous' | 'sorte' | 'detail'>;
const fixe = (c: Fixe): Cran => ({ ...c, bref: c.nom, note: '', sous: '', detail: '', sorte: 'proposee' });
/** Ce que l'on peut faire sans donner d'ordre : lire, modifier, revenir. */
const DETAILS = fixe({ id: '+details', nom: 'Détails', icone: 'loupe', ou: 'titre' });
const MODIFIER = fixe({ id: '+modifier', nom: 'Modifier', icone: 'construire', ou: 'geste' });
const RETOUR = fixe({ id: '+retour', nom: 'Revenir', icone: 'retour', ou: 'titre' });
export const RESTE = '+reste';
export const OUI = '+oui';
const ICONES: Readonly<Record<string, NomIcone>> = {
  'gibier-observer': 'regarder', 'gibier-titre': 'royaume', 'gibier-attendre': 'heure', 'gibier-arreter': 'croix', 'chien-dresser': 'sabot', 'chien-dresse': 'valider',
  pancarte: 'pancarte', abandonner: 'supprimer', battant: 'porte', barrer: 'barrer', afficher: 'plume', aller: 'lieux', arreter: 'croix', voyage: 'croix', avis: 'plume', batir: 'construire', champ: 'jardin', chauffer: 'soleil', commerce: 'commerce', conditions: 'commerce', couper: 'agir', culture: 'ble', debroussailler: 'serpe', devant: 'vite',
  scier: 'couper', 'scier-3': 'couper', 'scier-6': 'couper', 'scier-12': 'couper', 'scier-tout': 'couper', 'scier-fin': 'croix', 'tas-ranger': 'reserve', 'sac-deplacer': 'reserve', 'sac-retirer': 'croix', donner: 'reserve', araire: 'charrue', 'attelage-seul': 'lien', 'bete-abri': 'toit', 'bete-attacher': 'lien', 'bete-foin': 'foin', charger: 'monter', 'charger-la': 'monter', conduire: 'charrette', 'conduire-ici': 'charrette', creuser: 'pelle', decharger: 'reserve', 'decharger-ici': 'descendre', effacer: 'gomme', forces: 'eclair', guerison: 'ajouter',
  'pinceau-creuser': 'pelle', 'pinceau-remblayer': 'combler', remblayer: 'combler', 'roche-carriere': 'carriere', 'roche-galerie': 'galerie', 'roche-prospecter': 'pioche', 'roche-salle': 'maison', ventre: 'foin', 'pinceau-pre': 'foin', 'semer-pre': 'foin', 'pre-faire': 'foin', 'pre-enlever': 'supprimer', herbe: 'foin', mangeoire: 'ble', 'enclos-faire': 'enclos', 'enclos-voir': 'enclos', 'enclos-soin': 'poule', 'enclos-retirer': 'supprimer', 'tous-les-jours': 'heure', 'garder-plus': 'ajouter', 'garder-moins': 'descendre', 'garder-tout': 'poule', surplus: 'commerce', 'vendre-poule': 'commerce', 'vendre-oie': 'commerce', 'enclos-tonte': 'couper', 'enclos-boucher': 'sabot', fumer: 'pelle',
  cases: 'reserve', ameliorer: 'monter', 'arreter-ameliorer': 'croix', feu: 'soleil', 'etat-toit': 'toit', reparer: 'marteau', trousse: 'marteau',
  arroser: 'arrosoir', changer: 'jardin', chef: 'moi', conserver: 'soleil', cuisiner: 'marmite', cuisinier: 'toque', eau: 'goutte', mijote: 'marmite', plat: 'marmite', pret: 'marmite', ranger: 'reserve',
  'allumage-auto': 'regarder', 'allumage-nuit': 'lune', 'allumage-eteinte': 'croix',
  dormir: 'lune', engager: 'valider', garnir: 'ajouter', ici: 'lieux', lit: 'meubler', maison: 'maison', manger: 'ble', marchand: 'commerce', montrer: 'agir', payer: 'commerce', prevenir: 'lieux', 'aller-voir': 'lieux', priorite: 'vite', renvoyer: 'accueil', risque: 'jardin',
  'a-qui': 'meubler', 'son-lit': 'meubler', 'a-qui-premier': 'aide',
  boire: 'goutte', soif: 'goutte', outre: 'goutte', 'remplir-outre': 'goutte', 'faire-outre': 'goutte', 'faire-cruche': 'goutte', 'reste-eau': 'goutte', 'remplir-eau': 'goutte', 'puits-fortune': 'pelle',
  'roche-suite': 'galerie', descendre: 'descendre', monter: 'monter', effondrer: 'supprimer', effondrement: 'heure', renoncer: 'croix',
  confier: 'charrette', brouette: 'brouette', reprendre: 'refaire',
  apport: 'aide', carriere: 'marteau', charrette: 'charrette', intendant: 'plume', lecons: 'plume', metier: 'refaire', metiers: 'marteau', 'metiers-tous': 'marteau', attente: 'heure', seul: 'marteau', encore: 'ajouter', ruche: 'agir', specialite: 'valider', tenue: 'moi',
  salaire: 'commerce', 'sol-reste': 'sol', supprimer: 'supprimer', toit: 'toit', travaux: 'heure', venir: 'moi', 'voir-avis': 'catalogue',
};
const POSTES: Readonly<Record<string, NomIcone>> = { sol: 'sol', mur: 'mur', cloison: 'mur', toit: 'toit', porte: 'porte', fenetre: 'fenetre' };
export const iconeDe = (id: string): NomIcone => ICONES[id] ?? (id.startsWith('a-qui-') ? 'moi' : undefined) ?? (id.startsWith('gibier-') ? (ICONE_EQUIPEMENT[id.replace(/^gibier-(faire-)?/, '').replace(/-\d$/, '') as IdEquipement] ?? 'arc') : undefined) ?? (/^(confier|reprendre)-/.test(id) ? (id.includes('charrette') ? 'charrette' : id.startsWith('confier') ? 'lien' : 'refaire') : id.startsWith('vendre-') ? 'commerce' : id.startsWith('boucher-') ? 'sabot' : /^garder-(poule|oie)$/.test(id) ? 'poule' : id.startsWith('garder-') ? 'sabot' : id.startsWith('lecon-') ? 'plume' : /^(metier|savoir)-/.test(id) ? 'marteau' : undefined) ?? (/^(plat|chef)-/.test(id) ? (id === 'plat-libre' ? 'toque' : id === 'chef-personne' ? 'croix' : ICONES[id.split('-')[0]!]) : undefined) ?? (id.startsWith('autre-') ? POSTES[id.split('-')[1]!] : undefined) ?? 'agir';
/** Les gestes sans travail : ils tiennent côte à côte. */
const GESTES: Readonly<Record<string, string>> = { ici: 'Aller', aller: 'Aller', venir: 'Viens', toit: '' };
const BREFS: Readonly<Record<string, string>> = {
  pancarte: 'Poser une pancarte', abandonner: 'Abandonner', battant: 'Ouvrir, fermer',
  scier: 'Scier des planches', 'scier-3': '3 planches', 'scier-6': '6 planches', 'scier-12': '12 planches', 'scier-tout': 'Tant qu’il y a du bois', 'scier-fin': 'Arrêter', 'tas-ranger': 'Ranger', 'sac-deplacer': 'Déplacer', 'sac-retirer': 'Replier', donner: 'Donner tout', 'attelage-seul': 'Au piquet', araire: 'Un araire', 'bete-abri': 'À l’abri', 'bete-attacher': 'Attacher ailleurs', 'bete-foin': 'Mener au foin', charger: 'Charger ici', 'charger-la': 'Aller charger', conduire: 'Conduire', 'conduire-ici': 'La charrette ici', decharger: 'Tout rentrer', 'decharger-ici': 'Décharger ici',
  effacer: 'Effacer', 'roche-carriere': 'Carrière', 'roche-galerie': 'Mine', 'roche-prospecter': 'Sonder', 'roche-salle': 'Demeure',
  cases: 'Les cases', ameliorer: 'Améliorer', 'arreter-ameliorer': 'Arrêter', reparer: 'Réparer', 'etat-toit': 'Le toit', trousse: 'La trousse',
  arroser: 'Arroser', changer: 'Changer', cuisiner: 'Cuisiner', cuisinier: 'Cuisinier', plat: 'Plat du jour', ranger: 'Tout ranger',
  priorite: 'Priorité', garnir: 'Du bois', chauffer: 'Se chauffer', maison: 'Ma maison', lit: 'Le lit', conditions: 'Salaire', montrer: 'Un travail', travaux: 'Chaque jour', 'travailler-seul': 'De lui-même', salaire: 'Salaire', renvoyer: 'Renvoyer', prevenir: 'Le prévenir', 'aller-voir': 'Aller le voir', payer: 'Le payer',
  engager: 'L’engager', avis: 'Un avis', afficher: 'Clouer', devant: 'D’abord', risque: 'Semer', supprimer: 'Enlever', marchand: 'Échanger', commerce: 'Échanger', 'sol-reste': 'Sol mêlé', batir: 'Y travailler',
};
/** Les mêmes, pour une femme. */
const BREFS_ELLE: Readonly<Record<string, string>> = { prevenir: 'La prévenir', 'aller-voir': 'Aller la voir', payer: 'La payer', 'travailler-seul': 'D’elle-même' };
/** « Ramasser des branches » → « Branches » ; « Bêcher ce champ » → « Bêcher ». */
function abreger(id: string, nom: string): string {
  if (BREFS[id]) return BREFS[id];
  if (/^(a-qui|son-lit)/.test(id)) return nom;
  if (/^(allumage|gibier|chien|plat|chef|semer|outil|la|forger|lecon|collet|charge|metier|savoir|enclos|garder|vendre|boucher|pre|confier|reprendre)-|^(fumer|surplus|tous-les-jours|mangeoire|pinceau-pre|herbe|collet|tailler|pecher|boire|soif|outre|remplir-outre|faire-outre|faire-cruche|reste-eau|remplir-eau|puits-fortune|carriere|charrette|confier|brouette|reprendre|metier|metiers|metiers-tous|specialite|tenue|apport|intendant|lecons|attente|seul)$/.test(id)) return nom;
  const n = nom.replace(/^(?:Ramasser|Déterrer|Prendre|Y mettre|Mettre) (?:des |du |de la |de l’|de l'|les |le |la |un |une )?/, '').replace(/ (?:pour|ce|cette|la|le|les) .*/, '');
  return n.charAt(0).toUpperCase() + n.slice(1);
}
/** Où en est ce qui est sous un tas, au bout de son titre : « Étape 3/10 », « Mûr : 6 j », « 24 % ». */
function avancer({ texte, part }: { texte: string; part: number }): string {
  const etape = /^Étape (\d+) sur (\d+)/.exec(texte);
  const mur = /^Mûr dans (\d+) jour/.exec(texte);
  return etape ? `Étape ${etape[1]}/${etape[2]}` : mur ? `Mûr : ${mur[1]} j` : /^(Mûr|Presque mûr|À )/.test(texte) ? texte.split(' :')[0]! : `${Math.floor(part * 100 + 1e-6)} %`;
}

/** Le doigt parti plus loin que cela du menu et de son départ (px) : il renonce, lever ne fait rien. */
const DEHORS = 90;
/** Autour d'une action (px) : au moins `mini` de haut, l'air au-dessus et au-dessous, une ligne du nom, une ligne de dessous, la jauge. */
const ACTION = { mini: 44, fine: 38, air: 8, nom: 17, sous: 16, jauge: 7 };
const SECTION = { mini: 36, air: 14 };
const HAUT_RESTE = 44;
const QUESTION = { air: 16, bouton: 42 };
const HAUT_GESTES = 52;
/** « Son nom » et « Garder », puis ce que le jeu en dit (px). La plume et l'air à côté du titre d'un lieu, qui se touche sur 44 px. */
const CHAMP = { haut: 62, air: 10, marge: 24, plume: 30, titre: 46 };
/** Le titre : au moins `mini`, l'air, une ligne du nom, une ligne de ce qu'il faut savoir. */
const TETE = { mini: 42, air: 15, titre: 18, sous: 16 };
/** Un bouton du titre (px), et la hauteur où il répond. */
export const BOUTON_TITRE = 38;
/** Ce qui répond au doigt : la zone déborde sur le titre, qui ne se touche pas. */
export const ZONE_TITRE = 44;
const HAUT_BOUTON = 44;
/** Le menu a toujours la même largeur, sauf sur un écran plus étroit que lui. */
export const LARGEUR = 236;
/** Une liste où l'on choisit : un peu plus large, chaque chose tient sur deux lignes. */
const LARGEUR_CHOIX = 264;
/** Une fenêtre qui défile ne prend pas plus que cette part de l'écran (`royaume/GUIDE.md`). Un téléphone couché fait exception : la moitié d'un écran si bas ne montrerait que deux lignes ; elle prend alors ce que laissent les barres. */
export const PART = 0.49;
/** « P printemps, É été, A automne », sous le titre (px). */
const HAUT_LEGENDE = 27;
/** Ce que le nom d'une action laisse à l'image, aux marges et au bord ; ce que prennent le chevron, les saisons, une grande image ; ce que laisse le titre, avec un bouton à sa droite ou sans. */
const AUTOUR = { ligne: 57, chevron: 20, pastille: 18, saisons: 61, image: 4, note: 34, titre: 18, titreNu: 28 };
/** Sous le titre d'un chantier (px) : des cases de matériaux, trois par rangée ; une ligne de ce qui le retient (entière, jamais coupée), l'air autour, les marges. `serre` : un écran bas et plus d'une rangée. */
export const CASES = { par: 3, haut: 58, serre: 34, ecart: 5, bas: 8 };
const SUITE = { ligne: 16, air: 7, marge: 24 };
/** Ses actions n'ont pas de deuxième ligne, sauf un refus. */
const SANS_SOUS = new Set(['batir', 'priorite', 'abandonner', 'effacer']);
/** Entre le doigt, ou la souris, et le menu : la main ne le couvre pas ; `serre` : faute de mieux. */
const ECART = { doigt: 34, souris: 10, serre: 10 };
/** Doigt au bord d'un menu plus haut que l'écran : il défile (px/s). */
const DEFILE = 190;
const RELIRE = 0.5;
/** Le doigt s'arrête sur « Le reste » : il s'ouvre (s). Puis il faut bouger d'autant (px) pour viser une ligne : lever sur place ne lance rien. */
const ARRET = 0.4;
const REPART = 12;
/** Au plus tant de choses à savoir sous le titre : le reste se lit dans « Détails ». */
const DITS = 4;

export interface Place {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Hauteur du titre et de ce qui le suit, dont celle des matériaux ; de ce que l'on voit de la liste ; de la rangée des gestes. */
  tete: number;
  suite: number;
  vue: number;
  gestes: number;
  /** Le champ « Son nom » ; 0 : on n'écrit pas. */
  champ: number;
}
export type Ecrit = 'titre' | 'nom' | 'sous';

/** Ce qu'il faut savoir de la chose, une ligne chacun. */
function direTete(f: Fiche): string[] {
  const l = f.dits ?? (f.resume !== undefined ? f.resume.split(/ · |(?<=\.) (?=\p{Lu})/u)
    // Pour quelqu'un, ce qu'il fait ; pour un tas, ce qu'il contient.
    : f.details !== undefined && f.infos?.[0] ? f.infos.map((i) => [i.texte, i.etat].filter(Boolean).join(' : '))
    : f.note && f.note !== PAUSE && !f.materiaux ? [f.note] : []);
  // Un chantier de maison : « Étape 3 sur 10 », sans le nom de l'étape, qui est dans « Détails ».
  const etape = f.materiaux && /^Étape \d+ sur \d+/.exec(f.avance?.texte ?? '')?.[0];
  const ou = etape ? [etape] : f.materiaux && f.avance ? [`${f.avance.texte}, ${avancer({ texte: '', part: f.avance.part })}`] : f.avance && f.resume === undefined ? [/\d/.test(f.avance.texte) || !f.avance.part ? f.avance.texte : `${f.avance.texte}, ${avancer({ texte: '', part: f.avance.part })}`] : [];
  const tout = [...(f.dessus ?? []), ...ou, ...(f.dit ? [f.dit] : []), ...l].map((x) => x.replace(/(?<!\.)\.$/, '')).filter(Boolean);
  return tout.length > DITS + 1 ? [...tout.slice(0, DITS), `et ${tout.length - DITS} autres`] : tout;
}

export class Roulette {
  /** Où le doigt s'est posé (px) ; null : fermée. */
  private ancre: Vec | null = null;
  /** Ce que l'on voit, dans l'ordre ; `tous` : avec ce que cache « Le reste ». */
  private crans_: Cran[] = [];
  private tous_: Cran[] = [];
  private hauts: number[] = [];
  titre = '';
  /** Sous le titre, une chose par ligne : son métier et son âge, ce qu'il fait, où elle en est, ce qui presse. */
  dits: readonly string[] = [];
  /** Un lieu que l'on nomme : son titre se touche (la plume) ; sans pancarte, le menu n'a pas d'en-tête du tout, ni « Détails » (« Rien sans pancarte », décision 22). */
  lieu: Fiche['lieu'] | null = null;
  get sansTete(): boolean {
    return !!this.lieu?.sans;
  }
  /** On écrit son nom : le champ a pris la place des actions. `depose` : sa pancarte vient d'être posée. */
  get edition(): { cle: string; depose: boolean } | null {
    const e = this.s.nommer.edition;
    return e && !this.sansTete && e.cle === this.lieu?.cle ? e : null;
  }
  /** Ce que le jeu dit du nom que l'on écrit : la carte s'agrandit d'autant. */
  dire(avis: string): void {
    if (avis === this.avis) return;
    this.avis = avis;
    if (this.ancre) this.placer(true);
    this.version++;
  }
  avis = '';
  /** Les cases des matériaux sont plus basses : l'écran l'est aussi. */
  serre = false;
  /** Un chantier : ses matériaux, et ce qui le retient en dehors d'eux. */
  materiaux: readonly Materiau[] = [];
  retient = '';
  /** Les actions que l'on voit d'abord : décidé à l'ouverture, pour que rien ne passe d'un côté à l'autre sous le doigt. */
  private premieres: Set<string> | null = null;
  private deplie = false;
  /** On y choisit : rien n'est replié. */
  private choix = false;
  private question: { id: string; titre: string; texte: string; oui(): void } | null = null;
  /** Ligne visée ; -1 : aucune. */
  index = 0;
  /** Ce qui est passé au-dessus, dans un menu plus haut que l'écran (px). */
  defil = 0;
  /** Le doigt est sorti : lever n'aura aucun effet. */
  dehors = false;
  /** Le doigt est encore posé. */
  tenue = false;
  place: Place = { x: 0, y: 0, l: LARGEUR, h: 0, tete: TETE.mini, suite: 0, vue: 0, gestes: 0, champ: 0 };
  version = 0;
  /** Largeur d'un texte à l'écran (px) ; la page donne la vraie mesure. */
  mesurer: (texte: string, ecrit: Ecrit) => number = (texte, ecrit) => texte.length * (ecrit === 'sous' ? 6 : ecrit === 'nom' ? 7.4 : 8);
  private modifiable = false;
  private attente = 0;
  private bord: -1 | 0 | 1 = 0;
  private doigt: Vec = { x: 0, y: 0 };
  /** D'où le doigt doit repartir avant de viser quoi que ce soit ; null : il vise. */
  private retenu: Vec | null = null;
  private arret = 0;

  constructor(private readonly s: Session) {}

  get ouverte(): boolean {
    return !!this.ancre;
  }
  get crans(): readonly Cran[] {
    return this.crans_;
  }
  /** Toutes les actions, même derrière « Le reste » replié. */
  get tous(): readonly Cran[] {
    return this.tous_;
  }
  get visee(): Cran | null {
    return this.crans_[this.index] ?? null;
  }
  /** La hauteur de cette ligne (px). */
  haut(i: number): number {
    return this.hauts[i] ?? 0;
  }
  /** Où commence cette ligne dans la liste (px). */
  debut(i: number): number {
    return this.hauts.slice(0, i).reduce((n, x) => n + x, 0);
  }

  /** `modifiable` : Construire saurait changer la chose qui est là. Faux s'il n'y a rien à y faire. */
  ouvrir(ecran: Vec, modifiable: boolean, tenue = true): boolean {
    this.modifiable = modifiable;
    this.ancre = null;
    this.index = 0;
    this.premieres = null;
    this.deplie = false;
    this.question = null;
    if (!this.lire()) return false;
    // Un seul panneau à la fois.
    this.s.fileOuverte = false;
    this.s.familles.fermer();
    this.s.maFamille.fermer();
    this.index = Math.max(0, this.crans_.findIndex((c) => c.choisie));
    this.ancre = ecran;
    this.defil = 0;
    this.bord = 0;
    this.dehors = false;
    this.tenue = tenue;
    this.retenu = null;
    this.arret = 0;
    this.attente = RELIRE;
    this.placer();
    this.s.vibrer(12);
    this.s.version++;
    return true;
  }
  private lire(): boolean {
    const f = this.s.recolte.lire();
    if (!f) return false;
    const garde = this.visee?.id;
    const lire = f.details !== null && (!!f.avance || !!f.jauges?.length || !!f.infos?.length);
    // « En chantier » se voit à son avancement.
    this.titre = f.avance ? f.titre.replace(/ en chantier$/, '') : f.titre;
    this.dits = direTete(f);
    this.choix = !!f.choix;
    [this.materiaux, this.retient] = [f.materiaux?.liste ?? [], f.materiaux?.attente ?? ''];
    this.lieu = f.lieu ?? null;
    if (this.edition) return this.lireEdition();
    const liste = [...f.lignes].sort((a, b) => Number(b.id === 'pancarte') - Number(a.id === 'pancarte'));
    const lignes = liste.map((l): Cran => {
      const { id, nom, detail, sorte, bouton, donne, avancement, culture, saisons, pastille, choisie, pale, vers, suite, dessin, muet, feminin, section } = l;
      const cle = sansMarque(id);
      const arret = sorte === 'demandee' && bouton === 'Arrêter';
      const geste = GESTES[cle];
      const quoi = arret ? nom.replace(/ (pour|quand|ce|cette) .*/, '') : nom;
      const fine = !!f.materiaux && SANS_SOUS.has(cle) && sorte !== 'refusee';
      return {
        id, detail, sorte, ...(fine && { fine }), ...(culture && { culture }), ...(dessin && { dessin }), ...(saisons && { saisons }), ...(pastille && { pastille }), ...(choisie && { choisie }), ...(pale && { pale }), ...(vers && { vers }), ...(suite && { suite }), ...(muet && { muet }), ...(section && { section: true as const }), icone: iconeDe(cle), ...(donne && { donne }), ...(avancement !== undefined && { avancement }), ou: geste === undefined ? 'ligne' : 'geste',
        nom: arret ? `Arrêter : ${quoi.charAt(0).toLowerCase()}${quoi.slice(1)}` : nom,
        bref: section ? nom : fine && arret ? 'Arrêter d’y travailler' : fine && sorte === 'demandee' ? nom : arret ? 'Arrêter' : cle === 'toit' ? (/^Refermer/.test(nom) ? 'Fermer' : 'Dedans') : geste || (feminin ? BREFS_ELLE[cle] : undefined) || abreger(cle, nom),
        sous: fine ? '' : arret ? `${quoi} : ${sousLigne(l, cle).replace(/^\p{Lu}(?=[\p{Ll}’ ])/u, (x) => x.toLowerCase())}` : sousLigne(l, cle),
        note: section && section !== true ? avancer(section) : '',
      };
    });
    // La même raison sous l'action impossible : elle ne se dit qu'une fois.
    const nu = (x: string): string => x.replace(/\.$/, '');
    if (this.retient && lignes.some((c) => c.sorte === 'refusee' && nu(c.sous) === nu(this.retient))) this.retient = '';
    const actions = liste.filter((_, i) => lignes[i]!.ou === 'ligne');
    // « Poser une pancarte » est toujours là, en plus des quatre.
    if (!this.premieres) this.premieres = new Set([...actions.filter((l) => l.id === 'pancarte').map((l) => l.id), ...lesPremieres(actions.filter((l) => l.id !== 'pancarte'), sansMarque)]);
    const { premieres } = this;
    const connues = new Set(this.tous_.map((c) => c.id));
    // Une action de plus pendant que le menu est ouvert : elle va avec « Le reste », ou à la suite s'il n'y en a pas.
    const replie = actions.some((l) => !l.section && !premieres.has(l.id));
    if (this.ancre && !replie) for (const l of actions) if (!connues.has(l.id)) premieres.add(l.id);
    const titres = lignes.filter((c) => c.section);
    for (const t of titres) if (lignes.slice(lignes.indexOf(t)).some((c) => premieres.has(c.id))) premieres.add(t.id);
    const enLigne = lignes.filter((c) => c.ou === 'ligne');
    const [avant, apres] = [enLigne.filter((c) => premieres.has(c.id)), enLigne.filter((c) => !premieres.has(c.id))];
    const combien = apres.filter((c) => !c.section).length;
    // La question se pose juste sous l'action touchée ; l'action partie, elle n'a plus lieu d'être.
    const { question: q } = this;
    const chez = q && [avant, apres].find((l) => l.some((c) => c.id === q.id));
    if (q && chez) chez.splice(chez.findIndex((c) => c.id === q.id) + 1, 0, { ...fixe({ id: OUI, nom: 'Oui', icone: 'valider', ou: 'ligne' }), bref: q.titre, sous: q.texte, question: true });
    else this.question = null;
    if (chez === apres) this.deplie = true;
    const reste: Cran[] = combien && !this.choix ? [{ ...fixe({ id: RESTE, nom: 'Le reste', icone: 'plus', ou: 'ligne' }), note: String(combien), detail: `${combien} autre${combien > 1 ? 's' : ''} action${combien > 1 ? 's' : ''}`, reste: this.deplie ? 'ouvert' : 'ferme' }] : [];
    const fin = [...lignes.filter((c) => c.ou === 'geste'), ...(this.modifiable ? [MODIFIER] : []), ...(this.sansTete ? (this.s.recolte.peutReculer ? [{ ...RETOUR, ou: 'geste' as const }] : []) : [...(this.s.recolte.peutReculer ? [RETOUR] : []), ...(lire ? [DETAILS] : [])])];
    this.tous_ = [...avant, ...reste, ...apres, ...fin];
    if (this.choix) {
      // Sous le trait : tout ce qui, jusqu'au bout de la liste, est plus difficile ou ne se peut pas encore.
      const choses = this.tous_.filter((c) => c.ou === 'ligne' && !c.question && c.id !== OUI);
      let i = choses.length;
      while (i && (choses[i - 1]!.pale || choses[i - 1]!.sorte === 'refusee')) i--;
      const t = choses[i];
      if (t && i) t.trait = true;
    }
    // Plusieurs choses en cours : chacune dit ce que l'on arrête.
    const arrets = this.tous_.filter((c) => c.bref === 'Arrêter');
    if (arrets.length > 1) for (const c of arrets) [c.bref, c.sous] = [c.nom, c.sous.slice(c.sous.indexOf(' : ') + 3).replace(/^./, (x) => x.toUpperCase())];
    this.crans_ = this.deplie || !reste.length ? this.tous_ : [...avant, ...reste, ...fin];
    this.hauts = this.crans_.filter((c) => c.ou === 'ligne').map((c) => this.hautDe(c));
    // La même ligne reste visée quand la liste change.
    const i = this.crans_.findIndex((c) => c.id === garde);
    if (this.ancre && garde && i >= 0) this.index = i;
    this.index = Math.min(this.index, this.crans_.length - 1);
    this.version++;
    return true;
  }
  /** Le champ seul : ni action, ni geste ; on touche à côté pour y renoncer. */
  private lireEdition(): boolean {
    this.question = null;
    if (this.edition!.depose) this.dits = ['Sa pancarte est posée : moins d’un jour'];
    [this.crans_, this.tous_, this.hauts, this.index] = [[], [], [], -1];
    [this.materiaux, this.retient] = [[], ''];
    this.version++;
    return true;
  }
  /** Le titre touché : on écrit le nom de ce lieu, ou l'on y renonce. */
  nommer(): void {
    if (!this.ancre || !this.lieu || this.sansTete) return;
    this.s.nommer.basculer(this.lieu.cle);
    this.tenue = false;
    this.premieres = null;
    this.avis = '';
    this.relire();
  }
  /** Le menu a changé tout entier : il se refait sur place. */
  relire(): void {
    if (!this.ancre) return;
    if (!this.lire()) return this.fermer();
    if (!this.edition) this.index = 0;
    this.placer(true);
    this.version++;
  }
  private get large(): number {
    const z = this.s.camera.zone;
    return Math.min(this.choix ? LARGEUR_CHOIX : LARGEUR, z.x1 - z.x0 - 12);
  }
  /** Combien de lignes prend ce texte dans cette largeur, sans couper un mot (sauf s'il est à lui seul plus long). */
  private plier(texte: string, large: number, ecrit: Ecrit): number {
    let [n, ligne] = [0, ''];
    for (const mot of nouer(texte).split(' ').filter(Boolean)) {
      const plus = ligne ? `${ligne} ${mot}` : mot;
      if (n && this.mesurer(plus, ecrit) <= large) ligne = plus;
      else [n, ligne] = [n + Math.max(1, Math.ceil(this.mesurer(mot, ecrit) / large)), mot];
    }
    return n;
  }
  private hautDe(c: Cran): number {
    if (c.reste) return HAUT_RESTE;
    if (c.section) return Math.max(SECTION.mini, SECTION.air + this.plier(c.bref, this.large - 24 - (c.note ? this.mesurer(c.note, 'sous') + 10 : 0), 'titre') * TETE.titre);
    if (c.question) return QUESTION.air + this.plier(c.bref, this.large - 24, 'nom') * ACTION.nom + this.plier(c.sous, this.large - 24, 'sous') * ACTION.sous + QUESTION.bouton;
    const large = this.large - AUTOUR.ligne - (c.vers || c.suite ? AUTOUR.chevron : 0) - (c.culture || c.dessin ? AUTOUR.image : 0);
    return Math.max(c.fine ? ACTION.fine : ACTION.mini, ACTION.air + this.plier(c.bref, large - (c.saisons ? AUTOUR.saisons : 0) - (c.pastille ? this.mesurer(c.pastille, 'sous') + AUTOUR.pastille : 0), 'nom') * ACTION.nom + this.plier(c.sous, large, 'sous') * ACTION.sous + (c.avancement === undefined || c.fine ? 0 : ACTION.jauge));
  }
  /** Des saisons en pastilles : leur légende est sous le titre, toujours en vue. */
  get legende(): boolean {
    return this.crans_.some((c) => c.saisons);
  }
  /** Ce que prennent les matériaux et leur phrase, ou la légende (px). */
  private get hautSuite(): number {
    const rangs = Math.ceil(this.materiaux.length / CASES.par);
    const cases = rangs && rangs * (this.serre ? CASES.serre : CASES.haut) + (rangs - 1) * CASES.ecart + CASES.bas;
    return (this.legende ? HAUT_LEGENDE : 0) + cases + (this.retient ? this.plier(this.retient, this.large - SUITE.marge, 'sous') * SUITE.ligne + SUITE.air : 0);
  }
  private get hautTete(): number {
    if (this.sansTete) return 0;
    const titres = this.crans_.filter((c) => c.ou === 'titre');
    const large = this.large - (titres.some((c) => c.id !== RETOUR.id) ? AUTOUR.titre : AUTOUR.titreNu) - titres.length * BOUTON_TITRE - (this.lieu ? CHAMP.plume : 0);
    return Math.max(this.lieu ? CHAMP.titre + 2 : TETE.mini, TETE.air + this.plier(this.titre, large, 'titre') * TETE.titre + this.dits.reduce((n, d) => n + this.plier(d, large, 'sous'), 0) * TETE.sous) + this.hautSuite;
  }
  /**
   * À côté du doigt s'il y a la place, sinon au-dessus ou au-dessous ; toujours entier à l'écran. Trop haut pour cela, il couvre le point
   * touché, le moins possible : lever le doigt sans avoir glissé ne lance rien. `reste` : le menu était déjà là, il bouge le moins possible.
   */
  private placer(reste = false): void {
    const a = this.ancre!;
    const z = this.s.camera.zone;
    const borner = (v: number, bas: number, haut: number): number => Math.max(bas, Math.min(Math.max(bas, haut), v));
    const gestes = this.crans_.some((c) => c.ou === 'geste') ? HAUT_GESTES : 0;
    const total = this.debut(this.hauts.length);
    this.serre = false;
    // Couché, deux rangées de cases ne laisseraient pas de place aux actions.
    this.serre = this.materiaux.length > CASES.par && this.hautTete + gestes + 2 + total > z.y1 - z.y0 - 12;
    const [l, suite, tete] = [this.large, this.hautSuite, this.hautTete];
    const champ = this.edition ? CHAMP.haut + (this.avis ? this.plier(this.avis, l - CHAMP.marge, 'sous') * TETE.sous + CHAMP.air : 0) : 0;
    const bati = tete + gestes + champ + 2;
    // Elle ne recouvre ni la barre du haut ni celle des modes, et laisse voir la carte : au-delà, sa liste défile (`royaume/GUIDE.md`).
    const libre = z.y1 - z.y0 - 12;
    const { largeur, hauteur } = this.s.camera;
    const permis = largeur > hauteur && !this.s.bureau ? libre : Math.min(libre, PART * hauteur);
    // Un titre très long sur un écran très bas : deux actions se voient quand même, au besoin par-dessus la barre du haut.
    const vue = Math.min(total, Math.max(permis - bati, 2 * ACTION.mini));
    const y0 = bati + vue > libre ? Math.min(z.y0, -2) : z.y0;
    const h = bati + vue;
    const [bas, haut] = [y0 + 6, z.y1 - 6 - h];
    const ecart = this.s.souris ? ECART.souris : ECART.doigt;
    const cote = [ecart, ECART.serre].flatMap((e) => [a.x + e, a.x - e - l]).find((x) => x >= z.x0 + 6 && x + l <= z.x1 - 6);
    const [dessus, dessous] = [a.y - ecart - h, a.y + ecart];
    const y = reste ? this.place.y : cote !== undefined ? a.y - h / 2 : dessus >= bas ? dessus : dessous <= haut ? dessous : a.y - y0 >= z.y1 - a.y ? bas : haut;
    if (this.s.bureau && !reste) {
      // Sur ordinateur : à côté de la chose elle-même, jamais dessus ni hors de l'écran.
      const p = poserACote(autourDe(a, this.chose()), l, h, { ...z, y0 });
      this.place = { ...p, l, h, tete, suite, vue, gestes, champ };
      return this.montrerVisee();
    }
    this.place = { x: reste ? this.place.x : (cote ?? borner(a.x - l / 2, z.x0 + 6, z.x1 - 6 - l)), y: borner(y, bas, haut), l, h, tete, suite, vue, gestes, champ };
    this.montrerVisee();
  }

  /** La chose dont on parle, à l'écran (px). */
  private chose(): Boite | null {
    const l = this.s.recolte.contoursDe().flat().map((p) => this.s.camera.versEcran(p));
    return l.length ? { x0: Math.min(...l.map((p) => p.x)), y0: Math.min(...l.map((p) => p.y)), x1: Math.max(...l.map((p) => p.x)), y1: Math.max(...l.map((p) => p.y)) } : null;
  }
  private get defilMax(): number {
    return Math.max(0, this.debut(this.hauts.length) - this.place.vue);
  }
  private montrerVisee(): void {
    this.defil = Math.min(this.defilMax, this.defil);
    if (this.index >= this.hauts.length || this.index < 0) return;
    const haut = this.debut(this.index);
    this.defil = Math.max(0, Math.min(this.defilMax, Math.min(haut, Math.max(this.defil, haut + this.haut(this.index) - this.place.vue))));
  }
  private viser(i: number): void {
    if (i === this.index) return;
    this.index = i;
    this.arret = 0;
    if (i >= 0) this.s.vibrer(6);
    this.version++;
  }
  /** Molette, flèches : une ligne de plus ou de moins. */
  tourner(lignes: number): void {
    this.viser(Math.max(0, Math.min(this.crans_.length - 1, this.index + lignes)));
    this.montrerVisee();
  }
  /** La souris passe dessus : elle se vise, et la liste ne bouge pas. Une ligne à demi cachée faisait défiler le menu sous le pointeur, et l'on cliquait sur la voisine. */
  survoler(id: string): void {
    const i = this.crans_.findIndex((c) => c.id === id);
    if (i >= 0) this.viser(i);
  }
  /** Vise cette action ; derrière « Le reste », elle l'ouvre. */
  viserId(id: string): void {
    if (!this.crans_.some((c) => c.id === id) && this.tous_.some((c) => c.id === id)) this.deplier(true);
    const i = this.crans_.findIndex((c) => c.id === id);
    if (i < 0) return;
    this.viser(i);
    this.montrerVisee();
    this.version++;
  }
  /** Ouvre ou replie « Le reste », sur place. */
  private deplier(oui: boolean): void {
    if (!this.ancre || oui === this.deplie) return;
    this.deplie = oui;
    this.lire();
    this.index = this.crans_.findIndex((c) => c.id === RESTE);
    this.placer(true);
    // Trop haut pour l'écran : ce que l'on vient d'ouvrir se voit, et le reste défile.
    if (oui) this.defil = Math.min(this.defilMax, this.debut(this.index));
    this.version++;
  }
  /** Le doigt fait défiler un menu plus haut que l'écran resté ouvert, comme toute liste. */
  tirer(depuis: number, dy: number): void {
    this.defil = Math.max(0, Math.min(this.defilMax, depuis - dy));
    this.version++;
  }
  /** Reste-t-il quelque chose au-dessus, au-dessous ? */
  get suites(): { avant: boolean; apres: boolean } {
    return { avant: this.defil > 1, apres: this.defil < this.defilMax - 1 };
  }

  /** Ce qui est sous ce point (px) : une ligne, un geste, un bouton du titre ; -1 : rien de tout cela, null : hors du menu. */
  private sousLeDoigt(p: Vec): number | null {
    const { x, y, l, h, tete, suite, vue, gestes } = this.place;
    if (p.x < x || p.x > x + l || p.y < y || p.y > y + h) return null;
    const n = this.hauts.length;
    const titres = this.crans_.filter((c) => c.ou === 'titre');
    // Les matériaux se lisent : rien à y toucher.
    if (p.y < y + tete && (p.y >= y + tete - suite || p.y > y + HAUT_BOUTON)) return -1;
    if (p.y < y + tete) {
      const premier = this.crans_.length - titres.length;
      const retour = Number(titres[0]?.id === RETOUR.id);
      if (retour && p.x < x + ZONE_TITRE) return premier;
      const k = Math.floor((x + l - p.x) / ZONE_TITRE);
      return k < titres.length - retour ? this.crans_.length - 1 - k : -1;
    }
    const nbGestes = this.crans_.length - n - titres.length;
    if (gestes && p.y > y + tete + vue) return n + Math.max(0, Math.min(nbGestes - 1, Math.floor(((p.x - x) / l) * nbGestes)));
    if (!n) return -1;
    let [i, bas] = [0, y + tete - this.defil + this.haut(0)];
    while (i < n - 1 && p.y >= bas) bas += this.haut(++i);
    return i;
  }
  private suivreDoigt(depart: Vec): void {
    const p = this.doigt;
    const { x, y, l, h, tete, vue } = this.place;
    const i = this.sousLeDoigt(p);
    const bas = y + tete + vue;
    this.bord = i === null || p.y < y + tete || p.y > bas ? 0 : p.y > bas - 16 ? 1 : p.y < y + tete + 16 ? -1 : 0;
    const loin = Math.hypot(Math.max(x - p.x, 0, p.x - x - l), Math.max(y - p.y, 0, p.y - y - h));
    const dehors = i === null && loin > 30 && Math.hypot(p.x - depart.x, p.y - depart.y) > DEHORS;
    if (dehors !== this.dehors) {
      this.dehors = dehors;
      this.version++;
    }
    this.viser(i ?? -1);
  }
  /** Le doigt qui a ouvert le menu glisse sans s'être levé. */
  geste(depart: Vec): GesteOutil {
    // Le menu couvre le point touché : il faut d'abord glisser pour viser.
    this.retenu = this.sousLeDoigt(depart) === null ? null : { ...depart };
    this.doigt = { ...depart };
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (p) => {
        this.doigt = p;
        if (this.retenu && Math.hypot(p.x - this.retenu.x, p.y - this.retenu.y) < REPART) return;
        this.retenu = null;
        this.suivreDoigt(depart);
      },
      finir: () => {
        if (this.dehors) return this.fermer();
        if (!this.retenu && this.index >= 0 && (this.sousLeDoigt(this.doigt) ?? -1) >= 0) return this.lancer();
        // Pas encore sur le menu : il reste ouvert, à toucher.
        this.tenue = false;
        this.bord = 0;
        if (!this.retenu) this.viser(0);
        this.retenu = null;
      },
      annuler: () => this.fermer(),
    };
  }

  /** Entrée : l'action visée ; si elle vient de poser une question, c'est « Oui ». */
  valider(): void {
    const { question: q, visee } = this;
    this.lancer(q && visee?.id === q.id ? OUI : visee?.id);
  }
  /** Lance l'action visée, ou celle-ci. */
  lancer(id = this.visee?.id): void {
    const c = this.tous_.find((x) => x.id === id);
    if (c?.muet) return;
    if (c?.reste) {
      this.tenue = false;
      return this.deplier(!this.deplie);
    }
    const { ancre, s, question } = this;
    // Toucher encore l'action annule la question.
    if (question && c?.id === question.id) return this.demander(null);
    this.fermer();
    if (question && c?.question) return question.oui();
    if (!c || !ancre) return;
    if (c.id === RETOUR.id || c.vers) {
      if (c.vers) s.recolte.entrer(c.vers);
      else s.recolte.reculer();
      return void this.ouvrir(ancre, false, false);
    }
    if (c.sorte === 'etat') return s.avis(c.detail, 'info', true);
    if (c.id === DETAILS.id) return s.recolte.detailler();
    if (c.id === MODIFIER.id) return void s.modifier(ancre);
    if (c.sorte === 'refusee') {
      s.nouvelleAction();
      return s.avis(c.detail, 'limite', true);
    }
    let q: Roulette['question'] = null;
    s.surPlace = (titre, texte, _oui, suite) => { q = { id: c.id, titre, texte, oui: suite }; };
    try { s.recolte.faire(c.id); } finally { s.surPlace = null; }
    s.vibrer(10);
    if (q) {
      this.ancre = ancre;
      return this.demander(q);
    }
    if (!s.message && !s.recolte.muette(c.id)) s.avis(c.sorte === 'demandee' ? 'C’est arrêté.' : `${c.nom} : c’est noté.`);
  }
  /** Pose la question sur place, ou la retire. */
  private demander(q: Roulette['question']): void {
    this.question = q;
    this.tenue = false;
    this.lire();
    this.placer(true);
    if (!q) return;
    // Entière sous les yeux, même dans une longue liste ; l'action reste visée : « Oui » se touche exprès.
    const bas = this.debut(this.index + 2);
    this.defil = Math.max(this.defil, Math.min(this.defilMax, bas - this.place.vue));
    this.version++;
  }
  fermer(): void {
    if (!this.ancre) return;
    this.ancre = null;
    this.tenue = false;
    this.s.nommer.edition = null;
    this.avis = '';
    this.version++;
    this.s.version++;
  }
  suivre(dt: number): void {
    if (!this.ancre) return;
    if (this.bord && this.tenue && this.defilMax) {
      this.tirer(this.defil, -this.bord * DEFILE * dt);
      const i = this.sousLeDoigt(this.doigt);
      if (i !== null) this.viser(i);
    }
    // Le doigt glissé s'arrête sur « Le reste » : il s'ouvre sans qu'on lève.
    if (this.tenue && !this.retenu && this.visee?.reste === 'ferme' && (this.arret += dt) > ARRET) {
      this.deplier(true);
      this.bord = 0;
      this.retenu = { ...this.doigt };
    }
    if ((this.attente -= dt) > 0) return;
    this.attente = RELIRE;
    const avant = this.empreinte();
    const { version } = this;
    const taille = JSON.stringify([this.hauts, this.hautTete]);
    if (!this.lire()) return this.fermer();
    if (this.empreinte() === avant) this.version = version;
    // Une ligne de plus ou de moins : jamais de vide, ni de ligne coupée. Sous un doigt posé, rien ne bouge.
    else if (!this.tenue && taille !== JSON.stringify([this.hauts, this.hautTete])) this.placer(true);
  }
  private empreinte(): string {
    return JSON.stringify([this.crans_, this.titre, this.dits, this.materiaux, this.retient, this.lieu, this.edition]);
  }
}
