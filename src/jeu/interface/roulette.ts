import type { Vec } from '../../rendu/contrat';
import type { IdRessource } from '../../donnees/ressources';
import { ICONE_EQUIPEMENT } from './chasse';
import { type LigneFiche, PAUSE } from './fiches';
import type { IdEquipement } from './lectures';
import type { NomIcone } from './icones';
import { type Materiau, compte } from './materiaux';
import { insecables } from './mode';
import type { GesteOutil } from './outils/types';
import type { Session } from './session';
import { sansMarque } from './tas';

/**
 * Le petit menu d'Agir : on tient le doigt sur une chose, ses actions paraissent à côté, toutes d'un coup. Glisser jusqu'à l'une et lever
 * la lance ; lever sans avoir glissé laisse le menu ouvert, et l'on touche ce que l'on veut. Les travaux ont chacun leur ligne ; les gestes
 * simples (aller, modifier) partagent une rangée ; lire et fermer sont dans le titre. Sans élément de page : `rouleau.ts` le dessine.
 */

export interface Cran {
  id: string;
  /** Le nom entier, pour la voix et les messages : « Ramasser des branches ». */
  nom: string;
  /** Un ou deux mots : « Branches ». */
  bref: string;
  detail: string;
  /** En petit, à droite : « 9 · 15 h », « Hors saison ». */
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
  petit?: string;
  choisie?: true;
  pale?: true;
  /** Ouvre un autre petit menu. */
  vers?: LigneFiche['vers'];
  /** Le titre de ce qui est dessous. */
  section?: true;
  /** Grisé pour de bon : il ne répond pas au doigt. */
  muet?: true;
  /** Où il est : une ligne à lui, la rangée des gestes simples, ou le titre. */
  ou: 'ligne' | 'geste' | 'titre';
}
type Fixe = Omit<Cran, 'bref' | 'note' | 'sorte' | 'detail'>;
const fixe = (c: Fixe): Cran => ({ ...c, bref: c.nom, note: '', detail: '', sorte: 'proposee' });
/** Ce que l'on peut faire sans donner d'ordre : lire, modifier, renoncer. */
const DETAILS = fixe({ id: '+details', nom: 'Détails', icone: 'loupe', ou: 'titre' });
const MODIFIER = fixe({ id: '+modifier', nom: 'Modifier', icone: 'construire', ou: 'geste' });
const RETOUR = fixe({ id: '+retour', nom: 'Revenir', icone: 'retour', ou: 'titre' });
const ANNULER = fixe({ id: '+annuler', nom: 'Fermer', icone: 'croix', ou: 'titre' });
const ICONES: Readonly<Record<string, NomIcone>> = {
  'gibier-observer': 'regarder', 'gibier-titre': 'royaume', 'gibier-attendre': 'heure', 'gibier-arreter': 'croix', 'chien-dresser': 'sabot', 'chien-dresse': 'valider',
  abandonner: 'supprimer', battant: 'porte', barrer: 'barrer', afficher: 'plume', aller: 'lieux', arreter: 'croix', voyage: 'croix', avis: 'plume', batir: 'construire', champ: 'jardin', chauffer: 'soleil', commerce: 'commerce', conditions: 'commerce', couper: 'agir', culture: 'ble', debroussailler: 'serpe', devant: 'vite',
  scier: 'couper', 'scier-3': 'couper', 'scier-6': 'couper', 'scier-12': 'couper', 'scier-tout': 'couper', 'scier-fin': 'croix', 'tas-ranger': 'reserve', 'sac-deplacer': 'reserve', 'sac-retirer': 'croix', donner: 'reserve', araire: 'charrue', 'attelage-seul': 'lien', 'bete-abri': 'toit', 'bete-attacher': 'lien', 'bete-foin': 'foin', charger: 'monter', 'charger-la': 'monter', conduire: 'charrette', 'conduire-ici': 'charrette', creuser: 'pelle', decharger: 'reserve', 'decharger-ici': 'descendre', effacer: 'gomme', forces: 'eclair', guerison: 'ajouter',
  'pinceau-creuser': 'pelle', 'pinceau-remblayer': 'combler', remblayer: 'combler', 'roche-carriere': 'carriere', 'roche-galerie': 'galerie', 'roche-prospecter': 'pioche', 'roche-salle': 'maison', ventre: 'foin', 'pinceau-pre': 'foin', 'semer-pre': 'foin', 'pre-faire': 'foin', 'pre-enlever': 'supprimer', herbe: 'foin', mangeoire: 'ble', 'enclos-faire': 'enclos', 'enclos-voir': 'enclos', 'enclos-soin': 'poule', 'enclos-retirer': 'supprimer', 'tous-les-jours': 'heure', 'garder-plus': 'ajouter', 'garder-moins': 'descendre', 'garder-tout': 'poule', surplus: 'commerce', 'vendre-poule': 'commerce', 'vendre-oie': 'commerce', 'enclos-tonte': 'couper', 'enclos-boucher': 'sabot', fumer: 'pelle',
  cases: 'reserve', ameliorer: 'monter', 'arreter-ameliorer': 'croix', feu: 'soleil', 'etat-toit': 'toit', reparer: 'marteau', trousse: 'marteau',
  arroser: 'arrosoir', changer: 'jardin', chef: 'moi', conserver: 'soleil', cuisiner: 'marmite', cuisinier: 'toque', eau: 'goutte', mijote: 'marmite', plat: 'marmite', pret: 'marmite', ranger: 'reserve',
  dormir: 'lune', engager: 'valider', garnir: 'ajouter', ici: 'lieux', lit: 'meubler', maison: 'maison', manger: 'ble', marchand: 'commerce', montrer: 'agir', payer: 'commerce', prevenir: 'lieux', priorite: 'vite', renvoyer: 'accueil', risque: 'jardin',
  boire: 'goutte', soif: 'goutte', outre: 'goutte', 'remplir-outre': 'goutte', 'faire-outre': 'goutte', 'faire-cruche': 'goutte', 'reste-eau': 'goutte', 'remplir-eau': 'goutte', 'puits-fortune': 'pelle',
  'roche-suite': 'galerie', descendre: 'descendre', monter: 'monter', effondrer: 'supprimer', effondrement: 'heure', renoncer: 'croix',
  confier: 'charrette', brouette: 'brouette', reprendre: 'refaire',
  apport: 'aide', carriere: 'marteau', charrette: 'charrette', intendant: 'plume', lecons: 'plume', metier: 'refaire', metiers: 'marteau', 'metiers-tous': 'marteau', attente: 'heure', seul: 'marteau', encore: 'ajouter', ruche: 'agir', specialite: 'valider', tenue: 'moi',
  salaire: 'commerce', 'sol-reste': 'sol', supprimer: 'supprimer', toit: 'toit', travaux: 'heure', venir: 'moi', 'voir-avis': 'catalogue',
};
const POSTES: Readonly<Record<string, NomIcone>> = { sol: 'sol', mur: 'mur', cloison: 'mur', toit: 'toit', porte: 'porte', fenetre: 'fenetre' };
export const iconeDe = (id: string): NomIcone => ICONES[id] ?? (id.startsWith('gibier-') ? (ICONE_EQUIPEMENT[id.replace(/^gibier-(faire-)?/, '').replace(/-\d$/, '') as IdEquipement] ?? 'arc') : undefined) ?? (/^(confier|reprendre)-/.test(id) ? (id.includes('charrette') ? 'charrette' : id.startsWith('confier') ? 'lien' : 'refaire') : id.startsWith('vendre-') ? 'commerce' : id.startsWith('boucher-') ? 'sabot' : /^garder-(poule|oie)$/.test(id) ? 'poule' : id.startsWith('garder-') ? 'sabot' : id.startsWith('lecon-') ? 'plume' : /^(metier|savoir)-/.test(id) ? 'marteau' : undefined) ?? (/^(plat|chef)-/.test(id) ? (id === 'plat-libre' ? 'toque' : id === 'chef-personne' ? 'croix' : ICONES[id.split('-')[0]!]) : undefined) ?? (id.startsWith('autre-') ? POSTES[id.split('-')[1]!] : undefined) ?? 'agir';
/** Les gestes sans travail : ils tiennent côte à côte. */
const GESTES: Readonly<Record<string, string>> = { ici: 'Aller', aller: 'Aller', venir: 'Viens', toit: '' };
const BREFS: Readonly<Record<string, string>> = {
  abandonner: 'Abandonner', battant: 'Ouvrir, fermer',
  scier: 'Scier des planches', 'scier-3': '3 planches', 'scier-6': '6 planches', 'scier-12': '12 planches', 'scier-tout': 'Tant qu’il y a du bois', 'scier-fin': 'Arrêter', 'tas-ranger': 'Ranger', 'sac-deplacer': 'Déplacer', 'sac-retirer': 'Replier', donner: 'Donner tout', 'attelage-seul': 'Au piquet', araire: 'Un araire', 'bete-abri': 'À l’abri', 'bete-attacher': 'Attacher ailleurs', 'bete-foin': 'Mener au foin', charger: 'Charger ici', 'charger-la': 'Aller charger', conduire: 'Conduire', 'conduire-ici': 'La charrette ici', decharger: 'Tout rentrer', 'decharger-ici': 'Décharger ici',
  effacer: 'Effacer', 'roche-carriere': 'Carrière', 'roche-galerie': 'Mine', 'roche-prospecter': 'Sonder', 'roche-salle': 'Demeure',
  cases: 'Les cases', ameliorer: 'Améliorer', 'arreter-ameliorer': 'Arrêter', reparer: 'Réparer', 'etat-toit': 'Le toit', trousse: 'La trousse',
  arroser: 'Arroser', changer: 'Changer', cuisiner: 'Cuisiner', cuisinier: 'Cuisinier', plat: 'Plat du jour', ranger: 'Tout ranger',
  priorite: 'Priorité', garnir: 'Du bois', chauffer: 'Se chauffer', maison: 'Ma maison', lit: 'Le lit', conditions: 'Salaire', montrer: 'Un travail', travaux: 'Chaque jour', salaire: 'Salaire', renvoyer: 'Renvoyer', prevenir: 'Le prévenir', payer: 'Le payer',
  engager: 'L’engager', avis: 'Un avis', afficher: 'Clouer', devant: 'D’abord', risque: 'Semer', supprimer: 'Enlever', marchand: 'Aller le voir', commerce: 'Échanger', 'sol-reste': 'Sol mêlé', batir: 'Y travailler',
};
/** Les mêmes, pour une femme. */
const BREFS_ELLE: Readonly<Record<string, string>> = { prevenir: 'La prévenir', payer: 'La payer' };
/** « Ramasser des branches » → « Branches » ; « Bêcher ce champ » → « Bêcher ». */
function abreger(id: string, nom: string): string {
  if (BREFS[id]) return BREFS[id];
  if (/^(gibier|chien|plat|chef|semer|outil|la|forger|lecon|collet|charge|metier|savoir|enclos|garder|vendre|boucher|pre|confier|reprendre)-|^(fumer|surplus|tous-les-jours|mangeoire|pinceau-pre|herbe|collet|tailler|pecher|boire|soif|outre|remplir-outre|faire-outre|faire-cruche|reste-eau|remplir-eau|puits-fortune|carriere|charrette|confier|brouette|reprendre|metier|metiers|metiers-tous|specialite|tenue|apport|intendant|lecons|attente|seul)$/.test(id)) return nom;
  const n = nom.replace(/^(?:Ramasser|Déterrer|Prendre|Y mettre|Mettre) (?:des |du |de la |de l’|de l'|les |le |la |un |une )?/, '').replace(/ (?:pour|ce|cette|la|le|les) .*/, '');
  return n.charAt(0).toUpperCase() + n.slice(1);
}
/** Pourquoi c'est refusé, en un mot ou deux ; la phrase entière se dit quand on le touche. */
const REFUS: readonly [RegExp, string][] = [
  [/pas de poisson/, 'Sans poisson'], [/osier/, 'Sans osier'], [/dans (\d+) jours?/, 'Dans $1 j'], [/saison/, 'Hors saison'], [/pas faim/, 'Pas faim'], [/pas sommeil|besoin de dormir/, 'Pas sommeil'], [/déjà tout le bois/, 'Plein'], [/plus de bois/, 'Sans bois'], [/faut une? ([\p{L}]+)/u, 'Faut $1'], [/outil/, 'Sans outil'], [/[Tt]rop tard/, 'Trop tard'], [/\b(?:loger|toit|lit)\b/, 'Sans lit'],
];
function dirRefus(raison: string): string {
  for (const [r, mot] of REFUS) {
    const m = r.exec(raison);
    if (m) return mot.replace('$1', m[1] ?? '');
  }
  return 'Pas possible';
}

/** Où en est la chose, au bout du titre : « Étape 3/10 », « Mûr : 6 j », « 24 % ». */
function avancer({ texte, part }: { texte: string; part: number }): string {
  const etape = /^Étape (\d+) sur (\d+)/.exec(texte);
  const mur = /^Mûr dans (\d+) jour/.exec(texte);
  return etape ? `Étape ${etape[1]}/${etape[2]}` : mur ? `Mûr : ${mur[1]} j` : /^(Mûr|Presque mûr|À )/.test(texte) ? texte.split(' :')[0]! : `${Math.floor(part * 100 + 1e-6)} %`;
}

/** Le doigt parti plus loin que cela du menu et de son départ (px) : il renonce, lever ne fait rien. */
const DEHORS = 90;
/** Hauteurs (px) : une ligne, la rangée des gestes, le titre, et ce qui l'accompagne. */
export const LIGNE = 40;
const GESTE = 42;
const TETE = { titre: 36, sous: 13, rang: 16 };
/** Un bouton du titre (px). */
export const BOUTON_TITRE = 38;
const LARGEUR = { min: 148, max: 226 };
/** Sous le titre d'un chantier : une rangée de matériaux, une ligne de la phrase (entière, jamais coupée), l'air autour ; l'image et l'écart d'un matériau, les marges du bloc (px). */
const SUITE = { rang: 19, ligne: 13, air: 6, image: 19, ecart: 9, marge: 21 };
/** Autour du mot : l'icône, les marges et le bord du menu ; entre lui et ce qui est à droite (px). */
const AUTOUR = 48;
const ENTRE = 10;
/** Au-delà, le menu défile. */
const LIGNES_MAX = 5;
/** Entre le doigt, ou la souris, et le menu : la main ne le couvre pas. */
const ECART = { doigt: 34, souris: 10 };
/** Doigt au bord d'un menu trop long : il défile (px/s). */
const DEFILE = 190;
const RELIRE = 0.5;

export interface Place {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Hauteur du titre et de ce qui le suit, dont celle des matériaux ; nombre de lignes montrées, hauteur de la rangée des gestes. */
  tete: number;
  suite: number;
  lignes: number;
  gestes: number;
}

export class Roulette {
  /** Où le doigt s'est posé (px) ; null : fermée. */
  private ancre: Vec | null = null;
  private crans_: Cran[] = [];
  titre = '';
  /** Sous le titre : où en est la chose, ou ce qui presse. */
  sous = '';
  /** Un chantier : ses matériaux, et ce qui le retient ; un champ : ce qu'il donnera. */
  materiaux: readonly Materiau[] = [];
  retient = '';
  /** Lignes que prend le titre : deux tiennent dans sa hauteur. */
  private rangsTitre = 1;
  /** Lignes que prend `sous` : plusieurs seulement pour une fiche qui a son `resume`. */
  plis = 0;
  /** Ligne visée ; -1 : aucune. */
  index = 0;
  /** Ce qui est passé au-dessus, dans un menu trop long (px). */
  defil = 0;
  /** Le doigt est sorti : lever n'aura aucun effet. */
  dehors = false;
  /** Le doigt est encore posé. */
  tenue = false;
  place: Place = { x: 0, y: 0, l: LARGEUR.min, h: 0, tete: TETE.titre, suite: 0, lignes: 0, gestes: 0 };
  /** En petit au bout du titre : « 24 % », « En pause ». */
  marque = '';
  version = 0;
  /** Largeur d'un texte à l'écran (px) ; la page donne la vraie mesure. */
  mesurer: (texte: string, petit?: boolean) => number = (texte, petit) => texte.length * (petit ? 5.6 : 7.4);
  private modifiable = false;
  private attente = 0;
  private bord: -1 | 0 | 1 = 0;
  private doigt: Vec = { x: 0, y: 0 };

  constructor(private readonly s: Session) {}

  get ouverte(): boolean {
    return !!this.ancre;
  }
  get crans(): readonly Cran[] {
    return this.crans_;
  }
  get visee(): Cran | null {
    return this.crans_[this.index] ?? null;
  }

  /** `modifiable` : Construire saurait changer la chose qui est là. Faux s'il n'y a rien à y faire. */
  ouvrir(ecran: Vec, modifiable: boolean, tenue = true): boolean {
    this.modifiable = modifiable;
    this.ancre = null;
    this.index = 0;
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
    // « En chantier » se voit à son avancement ; un titre court se lit en entier.
    this.titre = f.avance ? f.titre.replace(/ en chantier$/, '') : f.titre;
    // Pour quelqu'un, ce qu'il fait ; pour une chose, où elle en est, en un nombre : le reste se lit dans « Détails ».
    this.sous = f.resume ?? (f.details !== undefined && f.infos?.[0] ? f.infos.map((i) => [i.texte, i.etat].filter(Boolean).join(' : ')).join(' · ').replace(/^(?:Paysan|Paysanne)\. /, '') : f.note && f.note !== PAUSE && !f.materiaux ? f.note : '');
    [this.materiaux, this.retient] = [f.materiaux?.liste ?? [], f.materiaux?.attente ?? f.dit ?? ''];
    // Un chantier dit toujours où il en est, même quand le temps est arrêté.
    this.marque = f.resume !== undefined ? '' : f.note === PAUSE && !f.materiaux ? 'En pause' : f.avance ? avancer(f.avance) : '';
    const crans = f.lignes.map(({ id, nom, court, detail, sorte, bouton, donne, avancement, culture, saisons, petit, choisie, pale, vers, dessin, muet, feminin, section }): Cran => {
      const cle = sansMarque(id);
      const arret = sorte === 'demandee' && bouton === 'Arrêter';
      const geste = GESTES[cle];
      return {
        id, detail, sorte, ...(culture && { culture }), ...(dessin && { dessin }), ...(saisons && { saisons }), ...(petit && { petit }), ...(choisie && { choisie }), ...(pale && { pale }), ...(vers && { vers }), ...(muet && { muet }), ...(section && { section: true as const }), icone: iconeDe(cle), ...(donne && { donne }), ...(avancement !== undefined && { avancement }), ou: geste === undefined ? 'ligne' : 'geste',
        nom: arret ? `Arrêter : ${nom.charAt(0).toLowerCase()}${nom.slice(1).replace(/ (pour|quand|ce|cette) .*/, '')}` : nom,
        bref: section ? nom : arret ? 'Arrêter' : cle === 'toit' ? (/^Refermer/.test(nom) ? 'Fermer' : 'Dedans') : geste || (feminin ? BREFS_ELLE[cle] : undefined) || abreger(cle, nom),
        note: section ? (section === true ? '' : avancer(section)) : arret ? (avancement === undefined ? '' : `${Math.floor(avancement * 100 + 1e-6)} %`) : sorte === 'refusee' ? (court ?? dirRefus(detail)) : (court ?? ''),
      };
    });
    // Plusieurs choses en cours : chacune dit ce que l'on arrête.
    const arrets = crans.filter((c) => c.bref === 'Arrêter');
    if (arrets.length > 1) for (const c of arrets) c.bref = c.nom;
    this.crans_ = [...crans.filter((c) => c.ou === 'ligne'), ...crans.filter((c) => c.ou === 'geste'), ...(this.modifiable ? [MODIFIER] : []), ...(lire ? [DETAILS] : []), ...(this.s.recolte.peutReculer ? [RETOUR] : []), ANNULER];
    // Pas la place au bout du titre : cela passe dessous, plutôt que de couper le nom.
    const libre = LARGEUR.max - ENTRE - this.mesurer(this.marque, true) - 14 - this.crans_.filter((c) => c.ou === 'titre').length * BOUTON_TITRE;
    // Un titre long passe à la ligne, et ce qui le suit reste au bout.
    const serre = this.plier(this.titre, libre / 1.14, false) > 2;
    if (serre && this.marque && !this.sous) [this.sous, this.marque] = [this.marque, ''];
    this.plis = f.resume === undefined ? Number(!!this.sous) : this.plier(this.sous, LARGEUR.max - 14 - this.crans_.filter((c) => c.ou === 'titre').length * BOUTON_TITRE);
    const marque = this.marque ? ENTRE + this.mesurer(this.marque, true) : 0;
    this.rangsTitre = Math.min(3, this.plier(this.titre, (LARGEUR.max - 14 - marque - this.crans_.filter((c) => c.ou === 'titre').length * BOUTON_TITRE) / 1.14, false));
    // La même ligne reste visée quand la liste change.
    const i = this.crans_.findIndex((c) => c.id === garde);
    if (this.ancre && garde && i >= 0) this.index = i;
    this.index = Math.min(this.index, this.crans_.length - 1);
    this.version++;
    return true;
  }
  /** Combien de lignes prend ce texte dans cette largeur, sans couper un mot. */
  private plier(texte: string, large: number, petit = true): number {
    let [n, ligne] = [0, ''];
    for (const mot of insecables(texte).split(' ').filter(Boolean)) {
      const plus = ligne ? `${ligne} ${mot}` : mot;
      if (n && this.mesurer(plus, petit) <= large) ligne = plus;
      else [n, ligne] = [n + 1, mot];
    }
    return n;
  }
  /** Ce que prennent les matériaux et leur phrase dans un menu de cette largeur (px). */
  private hautSuite(l: number): number {
    if (!this.materiaux.length && !this.retient) return 0;
    const large = l - SUITE.marge;
    let [rangs, x] = [this.materiaux.length ? 1 : 0, 0];
    for (const m of this.materiaux) {
      const w = this.largeMateriau(m);
      if (x && x + w > large) [rangs, x] = [rangs + 1, 0];
      x += w + SUITE.ecart;
    }
    return rangs * SUITE.rang + this.plier(this.retient, large) * SUITE.ligne + SUITE.air;
  }
  private largeMateriau(m: Materiau): number {
    return SUITE.image + this.mesurer(`${compte(m)}${m.sorte === 'route' ? ' en route' : ''}`, true) * 1.1;
  }
  /** À côté du doigt s'il y a la place, sinon au-dessus ; jamais dessous lui, jamais hors de la partie libre de l'écran. */
  private placer(): void {
    const a = this.ancre!;
    const z = this.s.camera.zone;
    const borner = (v: number, bas: number, haut: number): number => Math.max(bas, Math.min(Math.max(bas, haut), v));
    const [lignes_, gestes_, titre_] = (['ligne', 'geste', 'titre'] as const).map((ou) => this.crans_.filter((c) => c.ou === ou)) as [Cran[], Cran[], Cran[]];
    const voulue = Math.max(this.retient ? LARGEUR.max : 0, this.materiaux.reduce((n, m) => n + this.largeMateriau(m) + SUITE.ecart, 0) + SUITE.marge, this.sous ? this.mesurer(this.sous, true) + 16 + titre_.length * BOUTON_TITRE : 0, this.mesurer(this.titre) * 1.14 + (this.marque ? this.mesurer(this.marque, true) + ENTRE : 0) + 14 + titre_.length * BOUTON_TITRE, gestes_.length * 58, ...lignes_.map((c) => Math.max(this.mesurer(c.bref), c.petit ? this.mesurer(c.petit, true) : 0) + AUTOUR + (c.saisons ? 62 : 0) + (c.culture || c.dessin ? 8 : 0) + (c.vers ? 10 : 0) + (c.note ? ENTRE + this.mesurer(c.note, true) : 0)));
    const l = Math.min(Math.ceil(borner(voulue, LARGEUR.min, LARGEUR.max)), z.x1 - z.x0 - 12);
    const suite = this.hautSuite(l);
    const tete = TETE.titre + Math.max(0, this.rangsTitre - 2) * TETE.rang + this.plis * TETE.sous + suite;
    const gestes = gestes_.length ? GESTE : 0;
    const haute = (n: number): number => tete + n * LIGNE + gestes + 2;
    const tenir = (libre: number): number => Math.max(Math.min(1, lignes_.length), Math.min(lignes_.length, LIGNES_MAX, Math.floor((libre - tete - gestes - 2) / LIGNE)));
    const ecart = this.s.souris ? ECART.souris : ECART.doigt;
    const cotes = [a.x + ecart, a.x - ecart - l].filter((x) => x >= z.x0 + 6 && x + l <= z.x1 - 6);
    const enHauteur = tenir(z.y1 - z.y0 - 12);
    if (cotes.length) {
      const h = haute(enHauteur);
      this.place = { x: cotes[0]!, y: borner(a.y - h / 2, z.y0 + 6, z.y1 - 6 - h), l, h, tete, suite, lignes: enHauteur, gestes };
    } else {
      const [dessus, dessous] = [a.y - ecart - z.y0 - 6, z.y1 - 6 - a.y - ecart];
      const enHaut = haute(Math.min(lignes_.length, LIGNES_MAX)) <= dessus || dessus >= dessous;
      const lignes = tenir(enHaut ? dessus : dessous);
      const h = haute(lignes);
      this.place = { x: borner(a.x - l / 2, z.x0 + 6, z.x1 - 6 - l), y: borner(enHaut ? a.y - ecart - h : a.y + ecart, z.y0 + 6, z.y1 - 6 - h), l, h, tete, suite, lignes, gestes };
    }
    this.montrerVisee();
  }

  private get defilMax(): number {
    return Math.max(0, (this.nbLignes - this.place.lignes) * LIGNE);
  }
  private get nbLignes(): number {
    return this.crans_.filter((c) => c.ou === 'ligne').length;
  }
  private montrerVisee(): void {
    if (this.index >= this.nbLignes) return;
    const haut = Math.max(0, this.index) * LIGNE;
    this.defil = Math.max(0, Math.min(this.defilMax, Math.min(haut, Math.max(this.defil, haut - (this.place.lignes - 1) * LIGNE))));
  }
  private viser(i: number): void {
    if (i === this.index) return;
    this.index = i;
    if (i >= 0) this.s.vibrer(6);
    this.version++;
  }
  /** Molette, flèches : une ligne de plus ou de moins. */
  tourner(lignes: number): void {
    this.viser(Math.max(0, Math.min(this.crans_.length - 1, this.index + lignes)));
    this.montrerVisee();
  }
  viserId(id: string): void {
    const i = this.crans_.findIndex((c) => c.id === id);
    if (i < 0) return;
    this.viser(i);
    this.montrerVisee();
    this.version++;
  }
  /** Le doigt fait défiler un menu trop long resté ouvert, comme toute liste. */
  tirer(depuis: number, dy: number): void {
    this.defil = Math.max(0, Math.min(this.defilMax, depuis - dy));
    this.version++;
  }

  /** Ce qui est sous ce point (px) : une ligne, un geste, un bouton du titre ; -1 : rien de tout cela, null : hors du menu. */
  private sousLeDoigt(p: Vec): number | null {
    const { x, y, l, h, tete, suite, lignes, gestes } = this.place;
    if (p.x < x || p.x > x + l || p.y < y || p.y > y + h) return null;
    const n = this.nbLignes;
    const titres = this.crans_.filter((c) => c.ou === 'titre').length;
    // Les matériaux se lisent : rien à y toucher.
    if (p.y < y + tete && p.y >= y + tete - suite) return -1;
    if (p.y < y + tete) {
      const k = Math.floor((x + l - p.x) / BOUTON_TITRE);
      return k < titres ? this.crans_.length - 1 - k : -1;
    }
    const nbGestes = this.crans_.length - n - titres;
    if (gestes && p.y > y + tete + lignes * LIGNE) return n + Math.max(0, Math.min(nbGestes - 1, Math.floor(((p.x - x) / l) * nbGestes)));
    return Math.max(0, Math.min(n - 1, Math.floor((p.y - y - tete + this.defil) / LIGNE)));
  }
  private suivreDoigt(depart: Vec): void {
    const p = this.doigt;
    const { x, y, l, h, tete, lignes } = this.place;
    const i = this.sousLeDoigt(p);
    const bas = y + tete + lignes * LIGNE;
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
    return {
      auDeuxieme: 'annuler',
      defile: false,
      bouger: (p) => {
        this.doigt = p;
        this.suivreDoigt(depart);
      },
      finir: () => {
        if (this.dehors) return this.fermer();
        if (this.index >= 0 && (this.sousLeDoigt(this.doigt) ?? -1) >= 0) return this.lancer();
        // Pas encore sur le menu : il reste ouvert, à toucher.
        this.tenue = false;
        this.bord = 0;
        this.viser(0);
      },
      annuler: () => this.fermer(),
    };
  }

  /** Lance l'action visée, ou celle-ci. */
  lancer(id = this.visee?.id): void {
    const c = this.crans_.find((x) => x.id === id);
    if (c?.muet) return;
    const { ancre, s } = this;
    this.fermer();
    if (!c || !ancre || c.id === ANNULER.id) return;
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
    s.recolte.faire(c.id);
    s.vibrer(10);
    if (!s.message && !s.recolte.muette(c.id)) s.avis(c.sorte === 'demandee' ? 'C’est arrêté.' : `${c.nom} : c’est noté.`);
  }
  fermer(): void {
    if (!this.ancre) return;
    this.ancre = null;
    this.tenue = false;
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
    if ((this.attente -= dt) > 0) return;
    this.attente = RELIRE;
    const avant = this.empreinte();
    const { version } = this;
    const [n, plis] = [this.crans_.length, this.plis];
    if (!this.lire()) return this.fermer();
    if (this.empreinte() === avant) this.version = version;
    // Une ligne de plus ou de moins : jamais de vide, ni de ligne coupée. Sous un doigt posé, rien ne bouge.
    else if (!this.tenue && (n !== this.crans_.length || plis !== this.plis || this.hautSuite(this.place.l) !== this.place.suite)) this.placer();
  }
  private empreinte(): string {
    return JSON.stringify([this.crans_, this.titre, this.sous, this.marque, this.materiaux, this.retient]);
  }
}
