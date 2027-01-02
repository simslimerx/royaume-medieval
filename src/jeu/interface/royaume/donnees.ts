import { CHAMP } from '../../../simulation/donnees/travaux';
import { moissonDe } from '../moissons';
import { basseCour } from '../elevage';
import { type FileJoueur, lireFile } from '../file';
import { listerRessources } from '../../../catalogue/ressources';
import { ficheExterieur } from '../../../donnees/exterieur';
import { ficheMobilier } from '../../../donnees/mobilier';
import { MEUBLES } from '../../../donnees/meubles';
import { METIERS } from '../../../donnees/metiers';
import { ATTENDUES, COFFRE_RARE } from '../../../simulation/donnees/commerce';
import { MONTURES } from '../../../donnees/recettes';
import { GROUPES, type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../../economie';
import { estHalle, jourDe } from '../../../modele';
import { boiteMaison } from '../../../modele/etat';
import { PHRASE_SANS_DESCENTE, sansMontee, sousSolSansDescente } from '../../../simulation';
import { meublesDeMaison, parIdentifiant } from '../../../modele/index-spatial';
import type { Vec } from '../../../rendu/contrat';
import type { Personne as Apparence } from '../../../rendu/personnages';
import { type VueFilon, type VuePierre, jaugeDeSoif, lireEtages, lireFours, metierPour, nomDuBatiment, nomDuLieu, lieuDe, BRUT_SANS_MINEUR, FILONS_MINE, METIERS_PIERRES, PIERRES, RECETTES_FOUR, ATELIERS, type Alerte, type Champ, type AReparer, type Filon, attelage, detenteur, deblais, filons, terrassements, type VueOutils, type VuePeche, type VueToit, aReparer, etatToit, outils, peche, type LieuReserves, type NiveauAlerte, type SePerd, culturesActives, ordonner, comptesDeLits, familleDansMaison, reserves as lieuxDeReserve, seGate, type VueChantier, type VueStock, ABRIS, ID_JOUEUR, TRAVAUX, alertes, besoinsActifs, champs, chantiers, devisChantier, disponible, estCouverte, estFait, gens, inventaire, joursDeNourriture, lettres, manqueEnTout, pieces, recolteActive, stocks, tachesMarquees } from '../lectures';
import type { EtatJeu } from '../../contrat';
import { phaseDuChamp } from '../fiches';
import { cran, lireFatigue } from '../fatigue';
import { auFeminin } from '../vivres';
import { climatPour } from '../../../carte';
import { texteJour } from '../barre';

/**
 * Ce que montrent la bande et la page Royaume, tiré de la simulation, sans DOM et sans rien changer.
 * Aucun chiffre n'est inventé : ce que la simulation ne sait pas n'est pas rendu.
 */

const MINI = 1e-6;
/** Un pas de simulation vaut une minute de jeu. */
const MINUTES_JOUR = 24 * 60;
/** On ne montre que ce que l'on a en entier : « 3 bûches », jamais « 3,42 ». */
const entier = (q: number): number => Math.floor(q + MINI);
const contenu = (c: Readonly<Partial<Record<IdRessource, number>>>): [IdRessource, number][] => (Object.entries(c) as [IdRessource, number][]).filter(([, q]) => q > MINI);
/** Il manque 2,2 bûches : il faut en trouver 3. */
const plafond = (q: number): number => Math.ceil(q - MINI);

/** « 6 j », « moins d'un jour ». */
export const joursCourts = (j: number): string => (j < MINI ? '0 j' : j < 1 ? '< 1 j' : `${nombre(entier(j))} j`);
export const joursEnMots = (j: number): string => (j < 0.05 ? 'plus rien' : j < 1 ? 'moins d’un jour' : `${nombre(entier(j))} jour${entier(j) > 1 ? 's' : ''}`);

/**
 * Le royaume vit-il ? Non dans l'Atelier, ni tant que la simulation ne fait que marcher le personnage (`seulement`) : il n'y a alors ni
 * réserves, ni besoins, ni travail, et des zéros seraient faux.
 */
export const royaumeVivant = (etat: EtatJeu): boolean => !!etat.carte && recolteActive(etat);

// ── La bande

export interface CaseBande {
  id: 'bois' | 'pierre' | 'nourriture' | 'pieces';
  texte: string;
  /** Dit en entier, pour les lecteurs d'écran. */
  dit: string;
  /** La simulation prévient que cela manque, ou un chantier en attend plus qu'on n'en a. */
  alerte: boolean;
}
/** Les quatre ressources toujours visibles ; null tant qu'il n'y a ni gens ni réserves (`royaumeVivant`). */
/** Une case de la bande tient cinq chiffres : au-delà, « 120 k », puis « 1,2 M ». Le compte entier se lit dans la page. */
export const bref = (n: number): string => (n < 1e5 ? nombre(n) : n < 1e6 ? `${Math.floor(n / 1000)} k` : `${String(Math.floor(n / 1e5) / 10).replace('.', ',')} M`);
export function lireBande(etat: EtatJeu): CaseBande[] | null {
  if (!royaumeVivant(etat)) return null;
  // Le bois posé près des feux n'est plus disponible : il ne se compte pas ici.
  const tout = disponible(etat);
  const inquiets = new Set(alertes(etat).filter((a) => a.niveau !== 'info').map((a) => a.id));
  for (const m of aTrouver(etat)) inquiets.add(m.id);
  const j = joursDeNourriture(etat);
  const or = entier(pieces(etat));
  const case_ = (id: 'bois' | 'pierre'): CaseBande => {
    const q = entier(tout[id] ?? 0);
    return { id, texte: bref(q), dit: quantiteEnClair(id, q), alerte: inquiets.has(id) };
  };
  return [
    case_('bois'), case_('pierre'),
    { id: 'nourriture', texte: joursCourts(j), dit: j < 0.05 ? 'plus rien à manger' : `à manger pour ${joursEnMots(j)}`, alerte: inquiets.has('nourriture') },
    { id: 'pieces', texte: bref(or), dit: `${nombre(or)} pièce${or > 1 ? 's' : ''}`, alerte: false },
  ];
}

/** Une case du tiroir, sous la bande. */
export interface CaseTiroir {
  id: IdRessource | 'nourriture' | 'pieces';
  nom: string;
  texte: string;
  dit: string;
  alerte: boolean;
}
/** Cinq rangées de quatre : le tiroir reste sous la moitié d'un téléphone. */
const CASES_TIROIR = 20;
/** Les noms longs, en un mot, pour tenir sous leur case ; la voix dit le nom entier. */
const NOMS_TIROIR: Partial<Record<IdRessource, string>> = { graines_plants: 'Graines' };
/** Sous la bande : ses quatre cases, même à zéro ; ce qui manque à un chantier, en rouge, même si l'on n'en a aucun ; puis seulement ce que l'on a, dans l'ordre de la page Réserves. */
export function lireTiroir(etat: EtatJeu): CaseTiroir[] | null {
  const bande = lireBande(etat);
  if (!bande) return null;
  const NOMS = { bois: 'Bois', pierre: 'Pierre', nourriture: 'Nourriture', pieces: 'Pièces' } as const;
  const [tout, manquent] = [disponible(etat), new Set(aTrouver(etat).map((m) => m.id))];
  const autres = parRubrique(lignes(tout), true, !!minerauxDe(etat)).flatMap((g) => g.lignes).filter((l) => l.id !== 'bois' && l.id !== 'pierre' && (l.quantite > 0 || manquent.has(l.id)))
    .map((l): CaseTiroir => ({ id: l.id, nom: NOMS_TIROIR[l.id] ?? l.nom, texte: bref(l.quantite), dit: l.quantite ? quantiteEnClair(l.id, l.quantite) : `${l.nom} : rien`, alerte: manquent.has(l.id) }));
  return [...bande.map((c): CaseTiroir => ({ ...c, nom: NOMS[c.id] })), ...autres.filter((c) => c.alerte), ...autres.filter((c) => !c.alerte)].slice(0, CASES_TIROIR);
}

// ── La page

export interface Manque {
  id: string;
  niveau: NiveauAlerte;
  phrase: string;
  ou?: Vec;
  /** Elle s'ouvre sur les quantités à garder de ces lieux. */
  entrepots?: readonly string[];
  /** Elle mène à Ma famille. */
  maFamille?: true;
  /** La famille dont elle parle : sa petite carte s'ouvre. */
  familleId?: string;
  /** À montrer à côté de la phrase. */
  ressource?: IdRessource;
}
/** Ce que l'on garde d'une ressource. */
export interface LigneStock {
  id: IdRessource;
  nom: string;
  quantite: number;
  /** Ce qu'un chantier en réclame encore. */
  manque?: number;
  /** Le premier chantier qui l'attend. */
  pour?: Vec;
  /** « Caravane, tas à terre » ; à zéro, d'où elle vient. */
  ou?: string;
}
export interface Rangement {
  id: string;
  nom: string;
  ou: Vec;
  occupe: number;
  /** Absente : un tas à terre n'a pas de limite. */
  capacite?: number;
  contenu: LigneStock[];
}
export interface Ouvrage {
  id: string;
  nom: string;
  detail: string;
  /** 0..1 ; absent : rien à mesurer. */
  avancement?: number;
  /** « Manque 8 bûches ». */
  manque?: string;
  raison?: string;
  ou: Vec;
}
/** Les champs, à part des travaux : ce qui pousse tranquillement n'attend personne. Celui qui a un travail à y faire, ou que le gel prendra, est dans `ouvrages`. */
export interface ChampsDuJour {
  /** Mûrs, à moissonner ; `alerte` : une alerte de la page parle déjà de celui-ci. */
  murs: (Ouvrage & { alerte?: true })[];
  poussent: Ouvrage[];
  /** « 4 champs poussent : le premier sera mûr dans 5 jours » ; vide si rien ne pousse. */
  phrase: string;
}
export type NomJauge = 'repas' | 'eau' | 'fatigue' | 'chaleur';
export interface Habitant {
  id: string;
  nom: string;
  metier: string;
  /** Ce qu'il fait en ce moment. */
  phrase: string;
  /** « Va bien », « A faim »… */
  etat: string;
  va: 'bien' | 'gene' | 'mal';
  /** 0..1 : plein, tout va bien. Par pas d'un vingtième, pour ne pas redessiner sans raison. */
  jauges: Record<Exclude<NomJauge, 'eau'>, number> & { /** Absente tant que personne ne connaît la soif. */ eau?: number };
  /** Fatigué : lui faut-il dormir, ou souffler ? */
  fatigue?: string;
  sante: number;
  humeur: number;
  ordres: number;
  consignes: string[];
  attend: boolean;
  personne: Apparence;
  ou: Vec;
}
export interface Logement {
  id: string;
  nom: string;
  detail: string;
  /** Une maison, ou un abri de fortune où l'on dort mal. */
  genre: 'maison' | 'abri';
  /** Prêtée ou vendue à cette famille : ses lits ne sont plus pour les gens du joueur. */
  famille?: string;
  /** Places prêtes, pour ceux que l'on loge. */
  couchages: number;
  /** Lits posés, prêts ou non ; dans un abri, ses places. */
  poses: number;
  /** « Murs à mi-hauteur », pendant les travaux. */
  etape?: string;
  /** 0..1 pendant les travaux. */
  avancement?: number;
  /** L'état de son toit, et de quoi le réparer. */
  toit?: VueToit;
  reparer?: AReparer;
  ou: Vec;
}
/** Une lettre reçue, telle que l'écrit la simulation. */
export interface LettreRecue {
  id: string;
  de: string;
  titre: string;
  texte: readonly string[];
  /** « Printemps, jour 2 ». */
  date: string;
  lue: boolean;
  /** Mètres carrés offerts, et ce qu'il en reste à choisir. */
  surface?: number;
  reste?: number;
}
export interface VueRoyaume {
  /** Les gens ont-ils faim, sommeil et froid ? Sinon ni jauges, ni santé, ni lits à compter. */
  vit: boolean;
  habitants: Habitant[];
  /** Ce que fait le personnage du joueur, et ce qui l'attend. */
  file: FileJoueur | null;
  /** Des gens de passage, comme le messager : ni logés, ni nourris. */
  passants: { id: string; nom: string; phrase: string; /** Il cherche du travail : l'onglet Gens le montre déjà à part. */ candidat?: true }[];
  couchages: number;
  nourriture: number;
  /** La simulation s'inquiète de la nourriture. */
  faim: boolean;
  pieces: number;
  manques: Manque[];
  aSavoir: Manque[];
  /** Ce que l'on a, et ce qu'un chantier réclame, même s'il n'y en a plus. */
  reserves: LigneStock[];
  /** Où tout est gardé, lieu par lieu, et ce qui s'abîme ; null avant les cultures. */
  /** Les vrais outils, la pêche ; null tant qu'ils ne sont pas branchés. */
  outils: VueOutils | null;
  peche: VuePeche | null;
  betes: { id: string; nom: string; phrase: string; refus?: string; part: number; ou: Vec; icone?: 'sabot' | 'foin' | 'poule' | 'brouette' }[];
  filons: readonly Filon[];
  terreDeCote: number;
  /** Rangements, pierres et filons du chapitre 4 ; null tant que ni les fours ni les étages ne sont branchés. */
  mineraux: VueMineraux | null;
  garde: { lieux: readonly LieuReserves[]; perd: readonly SePerd[]; ranger: boolean } | null;
  rangements: Rangement[];
  courrier: LettreRecue[];
  /** Venu avec sa caravane : le récit de l'arrivée se relit. */
  arrivee: boolean;
  ouvrages: Ouvrage[];
  champs: ChampsDuJour;
  logements: Logement[];
  /** Les lits qu'il faut à ceux que l'on loge : un couple partage un grand lit. */
  litsVoulus: number;
  /** Les halles dont le toit presse : seul « À faire » de Maisons en parle. */
  halles: Pick<Logement, 'id' | 'nom' | 'toit' | 'reparer'>[];
}

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const lignes = (c: Readonly<Partial<Record<IdRessource, number>>>): LigneStock[] => contenu(c).map(([id, q]) => ({ id, nom: RESSOURCES[id].nom, quantite: entier(q) })).filter((l) => l.quantite > 0).sort((a, b) => b.quantite - a.quantite || a.nom.localeCompare(b.nom, 'fr'));

/** Minerais et pierres bruts, charbon de bois : ils n'existent qu'avec les fours ou les étages de la mine. */
export const MINERAUX_NEUFS: ReadonlySet<IdRessource> = new Set<IdRessource>(['minerai_fer', 'minerai_cuivre', 'minerai_etain', 'minerai_plomb', 'minerai_argent', 'minerai_or', 'lapis_brut', 'emeraude_brute', 'diamant_brut', 'charbon_bois']);
/** Les quatre rangements des minéraux, du plus grossier au plus fin. */
const RANGEMENTS_MINERAUX = ['parc_minerai', 'appentis_charbon', 'ratelier_barres', 'ecrin_gemmes'] as const;
export interface VueMineraux {
  /** Ceux qui sont bâtis, et ce qu'ils gardent, sorte par sorte. */
  rangements: (Rangement & { stockId: string })[];
  /** Les pierres fines que l'on peut tailler, ou que l'on fait tailler. */
  pierres: readonly VuePierre[];
  /** Les filons ouverts dans la mine, étage par étage. */
  etages: { n: number; filons: readonly VueFilon[] }[];
  /** Ce que garde chacun des quatre, bâti ou non. */
  places: { type: string; nom: string; ou: string; place: number; ressources: IdRessource[] }[];
}
function minerauxDe(etat: EtatJeu): VueMineraux | null {
  const [fours, mine] = [lireFours(etat), lireEtages(etat)];
  if (!fours && !mine) return null;
  const types = new Map([...etat.exterieurs, ...etat.meubles].map((x) => [x.id, x.type]));
  const siens = stocks(etat);
  return {
    rangements: RANGEMENTS_MINERAUX.flatMap((t) => siens.filter((x) => x.objetId !== undefined && types.get(x.objetId) === t)
      .map((x) => ({ id: x.objetId!, stockId: x.id, nom: nomDe(etat, x.objetId!), ou: { x: x.x, y: x.y }, occupe: entier(x.occupe), contenu: lignes(x.contenu), ...(x.capacite !== undefined && { capacite: x.capacite }) }))),
    pierres: fours?.pierres ?? [],
    etages: (mine?.etages ?? []).filter((e) => e.filons.length).map((e) => ({ n: e.n, filons: e.filons })),
    // Ils se bâtissent avec les fours : avant, on n'en parle pas.
    places: fours ? RANGEMENTS_MINERAUX.flatMap((type) => {
      const f = MEUBLES[type] ?? ficheMobilier(type);
      const c = f && 'capacite' in f ? f.capacite : undefined;
      return f && c && 'ressources' in c ? [{ type, nom: f.nom, ou: MEUBLES[type] ? 'dans une maison' : 'dehors', place: c.quantite, ressources: [...c.ressources] }] : [];
    }) : [],
  };
}

/** D'où vient ce qui se pioche, se fond, se cuit ou se taille, fours et étages allumés, d'après leurs tables ; rien : comme avant. Les prix gardent leurs ateliers à eux. */
export function origineMinerale(id: IdRessource): string | undefined {
  const filon = FILONS_MINE.find((f) => f.ressource === id);
  if (filon) return [`Mine, ${filon.des === -1 ? 'dès le premier étage' : `dès l’étage −${-filon.des}`}`, !BRUT_SANS_MINEUR.has(id) && 'Mineur'].filter(Boolean).join(' · ');
  const pierre = Object.entries(PIERRES).find(([x]) => x === id)?.[1];
  if (pierre) return `${RESSOURCES[pierre.brute].nom}, à dégrossir · ${majuscule(METIERS[METIERS_PIERRES[0]!].nom)}`;
  if (id === 'cuir') return `${ATELIERS.cuve_tanneur.nom}, ou acheté au marchand ambulant`;
  if (ATTENDUES.has(id) || COFFRE_RARE.some(([r]) => r === id)) return 'Acheté au marchand ambulant';
  const recettes = Object.values(RECETTES_FOUR).filter((r) => !('ancienne' in r && r.ancienne) && r.produit.ressource === id);
  if (!recettes.length) return undefined;
  const minerai = (Object.keys(recettes[0]!.materiaux) as IdRessource[]).find((x) => MINERAUX_NEUFS.has(x));
  const ou = [...new Set(recettes.map((r) => ATELIERS[r.atelier].nom))].join(' ou ');
  return minerai ? `${RESSOURCES[minerai].nom} fondu · ${ou.replace(' ou F', ' ou f')}` : ou;
}

const estMonture = (l: LigneStock): boolean => Object.hasOwn(MONTURES, l.id);
/**
 * Les réserves par rubrique. `mineraux` : ceux du chapitre 4 aussi. `tout` : celles que l'on n'a pas aussi, à zéro, avec d'où elles viennent ; `listerRessources` n'a que ce que le
 * joueur peut connaître (le mithril et la runite n'y sont pas).
 */
export function parRubrique(reserves: readonly LigneStock[], tout: boolean, mineraux = false): { titre: string; lignes: LigneStock[] }[] {
  const la = new Map(reserves.map((l) => [l.id, l]));
  const groupes = listerRessources((id) => la.has(id) || (mineraux && MINERAUX_NEUFS.has(id))).map((g) => ({ titre: g.titre, lignes: g.entrees.flatMap((r): LigneStock[] => {
    const l = la.get(r.id);
    if (l) return [l];
    if (!mineraux && MINERAUX_NEUFS.has(r.id)) return [];
    const dou = (mineraux ? origineMinerale(r.id) : undefined) ?? [r.origine, r.metier].filter(Boolean).join(' · ');
    return tout ? [{ id: r.id, nom: r.nom, quantite: 0, ...(dou && { ou: dou }) }] : [];
  }) }));
  // Les montures de l'orfèvre ont leur famille, après les matériaux.
  return groupes.flatMap((g) => [{ ...g, lignes: g.lignes.filter((l) => !estMonture(l)) }, ...(g.titre === GROUPES.construction ? [{ titre: 'Montures', lignes: groupes.flatMap((x) => x.lignes.filter(estMonture)) }] : [])]).filter((g) => g.lignes.length);
}

/** Nom d'une chose posée ou tracée, d'après son identifiant. */
export function nomDe(etat: EtatJeu, id: string): string {
  const meuble = parIdentifiant(etat.meubles).get(id);
  if (meuble) return MEUBLES[meuble.type]?.nom ?? 'Meuble';
  const type = parIdentifiant(etat.exterieurs).get(id)?.type ?? etat.traces.find((x) => x.id === id)?.type;
  // Un atelier seul dehors a son nom, ou son numéro.
  if (type) return lieuDe(etat, `objet/${id}`) ? nomDuLieu(etat, `objet/${id}`) : (ficheExterieur(type)?.nom ?? 'Ouvrage');
  const h = parIdentifiant(etat.maisons).get(id);
  return !h ? 'Ouvrage' : h.pieces.length ? nomDuBatiment(etat, id) : 'Murs';
}
function nomRangement(etat: EtatJeu, s: VueStock): string {
  if (s.baluchon) return 'Sac du départ';
  if (s.objetId !== undefined && s.objetId === etat.simulation?.caravane?.objetId) return 'Caravane';
  return s.objetId === undefined ? 'Tas à terre' : nomDe(etat, s.objetId);
}

/** Ce qui reste à apporter à une étape. */
const resteAApporter = (c: VueChantier): [IdRessource, number][] => c.materiaux.map((m): [IdRessource, number] => [m.ressource, m.voulu - m.apporte]).filter(([, q]) => q > MINI);
const enumerer = (mots: string[]): string => (mots.length < 2 ? mots.join('') : `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}`);
/** Ce qu'il faut trouver, une fois utilisé tout ce que l'on a : pour un chantier jusqu'au bout, ou pour tous ensemble. */
function aTrouver(etat: EtatJeu, c?: VueChantier): { id: IdRessource; texte: string }[] {
  const lignes = c ? (devisChantier(etat, c.id)?.materiaux ?? []) : manqueEnTout(etat);
  return lignes.filter((l) => l.manque > MINI).map((l) => ({ id: l.ressource, texte: quantiteEnClair(l.ressource, plafond(l.manque)) }));
}

/** Dit d'un mot comment va quelqu'un, d'après ce dont la simulation prévient. La plus grave d'abord : les alertes sont déjà rangées. */
const ETATS: Readonly<Record<string, [etat: string, va: Habitant['va']]>> = {
  enferme: ['Est enfermé', 'mal'], sante: ['S’affaiblit', 'mal'], faim: ['A faim', 'gene'], soif: ['A soif', 'gene'], froid: ['A froid', 'gene'], sommeil: ['Manque de sommeil', 'gene'],
  lit: ['Dort mal', 'gene'], moral: ['Se lasse', 'gene'], ordre: ['N’a pas pu obéir', 'gene'], voix: ['N’a pas entendu ton ordre', 'gene'],
};
const etatDe = (id: string, parPersonne: ReadonlyMap<string, readonly Alerte[]>): [string, Habitant['va']] => {
  // Une alerte peut parler de lui sans dire comment il va (son ouvrage, un ordre…) : on passe à la suivante.
  const siennes = (parPersonne.get(id) ?? []).map((x) => x.id.split(':')[0]!);
  const a = siennes.find((x) => ETATS[x]);
  return a ? ETATS[a]! : siennes.includes('plainte') ? ['Se plaint', 'gene'] : ['Va bien', 'bien'];
};

/** « Paillasse, souche × 2, bougie » */
function enumererNoms(noms: readonly string[]): string {
  const n = new Map<string, number>();
  for (const x of noms) n.set(x, (n.get(x) ?? 0) + 1);
  return majuscule([...n].map(([nom, k]) => (k > 1 ? `${nom.toLowerCase()} × ${k}` : nom.toLowerCase())).join(', '));
}

const estLit = (type: string): boolean => MEUBLES[type]?.categorie === 'lit';
const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${nombre(n)} ${n > 1 ? plusieurs : un}`;

function logementsDe(etat: EtatJeu, enCours: ReadonlyMap<string, VueChantier>): Logement[] {
  const maisons = etat.maisons.flatMap((h): Logement[] => {
    if (!h.pieces.some((p) => !estHalle(h, p.id))) return [];
    const lits = meublesDeMaison(etat, h.id).filter((m) => estLit(m.type));
    const prets = estCouverte(etat, h) ? lits.filter((m) => estFait(etat, m.id)).length : 0;
    const c = enCours.get(h.id);
    const famille = familleDansMaison(etat, h.id)?.nom;
    const detail = c ? `En chantier : ${c.nom.toLowerCase()}` : prets ? pluriel(prets, 'lit') : lits.length ? 'Son lit n’est pas encore fait' : 'Aucun lit';
    const toit = c ? null : etatToit(etat, h.id);
    const reparer = toit && aReparer(etat).find((r) => r.maisonId === h.id);
    return [{ id: h.id, nom: nomDuBatiment(etat, h.id), ...(toit && { toit }), ...(reparer && { reparer }), detail, genre: 'maison', ...(famille && { famille }), couchages: famille ? 0 : prets, poses: famille ? 0 : lits.length, ou: { x: h.x, y: h.y }, ...(c && { etape: c.nom, avancement: cran(c.avancement) }) }];
  });
  const abris = etat.exterieurs.filter((x) => Object.hasOwn(ABRIS, x.type)).map((x): Logement => {
    const c = enCours.get(x.id);
    const couchages = estFait(etat, x.id) ? ABRIS[x.type]!.dormeurs : 0;
    return { id: x.id, nom: nomDe(etat, x.id), detail: c ? 'En chantier' : `${pluriel(couchages, 'place')}, on y dort mal`, genre: 'abri', couchages, poses: couchages, ou: { x: x.x, y: x.y }, ...(c && { etape: 'En chantier', avancement: cran(c.avancement) }) };
  });
  return [...maisons, ...abris];
}

const etouffe = (c: Champ): boolean => c.phase === 'pousse' && c.herbes >= CHAMP.gene;
/** Il pousse, et rien ne le menace ni ne l'étouffe : il n'y a rien à y faire ni à en savoir, que le jour où il sera mûr. */
const tranquille = (c: Champ): boolean => c.phase === 'pousse' && !c.perdu && !etouffe(c);
function ouvrageDuChamp(etat: EtatJeu, c: Champ): Ouvrage {
  const nom = c.exterieurId === undefined ? nomDuLieu(etat, `champ/${c.id}`) : nomDe(etat, c.exterieurId);
  const phase = phaseDuChamp(c).texte;
  const avancement = c.phase === 'pousse' ? c.croissance : c.travail?.avancement;
  return { id: c.id, nom, detail: [etouffe(c) && 'L’herbe l’étouffe : à désherber', phase, moissonDe(etat, c)?.court].filter(Boolean).join('. '), ou: { x: c.x, y: c.y }, ...(avancement !== undefined && { avancement: cran(avancement) }), ...(c.raison && { raison: c.raison }) };
}
/** `dites` : les alertes de la page, qui parlent déjà de certains champs. */
export function champsDuJour(etat: EtatJeu, dites: readonly Pick<Alerte, 'id'>[]): ChampsDuJour {
  const tous = champs(etat);
  const poussent = tous.filter(tranquille).sort((a, b) => (a.mur ?? 0) - (b.mur ?? 0));
  const potagers = poussent.filter((c) => c.exterieurId !== undefined).length;
  const combien = [poussent.length - potagers && pluriel(poussent.length - potagers, 'champ'), potagers && pluriel(potagers, 'potager')].filter(Boolean).join(' et ');
  const jours = Math.ceil((poussent[0]?.mur ?? 0) - MINI);
  const seul = poussent.length === 1;
  const quand = jours > 0 ? `${seul ? 'mûr' : 'le premier sera mûr'} dans ${pluriel(jours, 'jour')}` : seul ? 'presque mûr' : 'le premier est presque mûr';
  return {
    murs: tous.filter((c) => c.phase === 'mure').map((c) => ({ ...ouvrageDuChamp(etat, c), ...(dites.some((a) => a.id.endsWith(`:${c.id}`)) && { alerte: true as const }) })),
    poussent: poussent.map((c) => ouvrageDuChamp(etat, c)),
    phrase: poussent.length ? `${combien} ${seul ? 'pousse' : 'poussent'} : ${quand}` : '',
  };
}
/** Un toit au-dessus de rien où dormir. */
const hallesDe = (etat: EtatJeu): VueRoyaume['halles'] => etat.maisons.flatMap((h) => {
  if (!h.pieces.length || h.pieces.some((p) => !estHalle(h, p.id))) return [];
  const reparer = aReparer(etat).find((r) => r.maisonId === h.id && r.presse);
  const toit = reparer && etatToit(etat, h.id);
  return toit ? [{ id: h.id, nom: nomDuBatiment(etat, h.id), toit, reparer }] : [];
});
const betesDe = (etat: EtatJeu): VueRoyaume['betes'] => [...basseCour(etat), ...attelees(etat)];
function attelees(etat: EtatJeu): VueRoyaume['betes'] {
  const a = attelage(etat);
  const ou = (q: Vec): Vec => ({ x: Math.round(q.x), y: Math.round(q.y) });
  return a ? [
    ...a.betes.map((b) => ({ id: b.id, nom: b.nom, phrase: `${b.phrase}.${((d) => (d ? ` Confié à ${d.nom}.` : ''))(detenteur(etat.simulation!, b.id))}`, ...(b.refus && { refus: b.refus }), part: cran(1 - b.faim), ou: ou(b) })),
    ...a.charrettes.map((c) => ({ id: c.id, nom: 'Charrette', phrase: c.charge.length ? c.charge.map((x) => quantiteEnClair(x.ressource as IdRessource, Math.round(x.quantite))).join(', ') : 'Vide', part: cran(c.part), ou: ou(c) })),
    ...a.brouettes.map((b, i) => ({ id: b.id, nom: a.brouettes.length > 1 ? `Brouette ${i + 1}` : 'Brouette', icone: 'brouette' as const, phrase: b.charge.length ? b.charge.map((x) => quantiteEnClair(x.ressource as IdRessource, Math.round(x.quantite))).join(', ') : 'Vide', part: cran(b.part), ou: ou(b) })),
  ] : [];
}
function ouvragesDe(etat: EtatJeu, cs: readonly VueChantier[]): Ouvrage[] {
  const bras = (n: number): string => (n ? `, ${pluriel(n, 'personne')} dessus` : '');
  // Une maison neuve attend tous ses meubles pour la même raison : une seule ligne.
  const memes = new Map<string, VueChantier[]>();
  for (const c of cs) if (c.genre === 'meuble' && !c.gens && c.raison && !aTrouver(etat, c).length) memes.set(c.raison, [...(memes.get(c.raison) ?? []), c]);
  const groupes = [...memes.values()].filter((l) => l.length > 1);
  const groupe = new Set(groupes.flat());
  const attendre = groupes.map((l): Ouvrage => ({
    id: `meubles:${l[0]!.id}`, nom: pluriel(l.length, 'meuble'), detail: enumererNoms(l.map((c) => nomDe(etat, c.id))), raison: l[0]!.raison!.replace(/^Ce meuble attend /, 'Ils attendent '), ou: { x: l[0]!.x, y: l[0]!.y },
  }));
  const batir = cs.filter((c) => !groupe.has(c)).map((c): Ouvrage => {
    const manque = aTrouver(etat, c);
    const reste = resteAApporter(c).length > 0;
    const etape = c.genre === 'maison' ? `Étape ${c.etapes.findIndex((x) => x.etape === c.etape) + 1} sur ${c.etapes.length} : ${c.nom.toLowerCase()}` : c.genre === 'amelioration' ? 'Amélioration' : c.nom;
    return {
      id: c.id, nom: nomDe(etat, c.id), detail: `${etape}${bras(c.gens)}`, avancement: cran(c.avancement), ou: { x: c.x, y: c.y },
      ...(manque.length ? { manque: `Il manque ${enumerer(manque.map((m) => m.texte))}` } : c.raison ? { raison: c.raison } : reste && !c.gens ? { raison: 'Les matériaux sont là : il reste à les apporter.' } : {}),
    };
  });
  const cultiver = champs(etat).filter((c) => c.phase !== 'mure' && !tranquille(c)).map((c) => ouvrageDuChamp(etat, c));
  const terre = terrassements(etat).map((x): Ouvrage => ({ id: x.id, nom: x.nom, detail: `${x.fait} sur ${x.total} m²${bras(x.gens)}`, avancement: cran(x.fait / Math.max(1, x.total)), ou: x.ou, ...(x.raison && { raison: x.raison }) }));
  // Dix arbres désignés font une seule ligne.
  const parGenre = new Map<string, ReturnType<typeof tachesMarquees>>();
  for (const t of tachesMarquees(etat)) parGenre.set(t.tache.genre, [...(parGenre.get(t.tache.genre) ?? []), t]);
  const designer = [...parGenre].map(([genre, l]): Ouvrage => {
    const active = l.find((t) => t.gens) ?? l[0]!;
    const raison = l.every((t) => t.raison) ? l[0]!.raison : undefined;
    return {
      id: `taches:${genre}`, nom: TRAVAUX[l[0]!.tache.genre].nom, detail: l.length > 1 ? `${nombre(l.length)} à faire${bras(l.reduce((n, t) => n + t.gens, 0))}` : active.gens ? 'En cours' : 'À faire',
      ...(l.length === 1 && { avancement: cran(active.avancement) }), ou: { x: active.tache.x, y: active.tache.y }, ...(raison && { raison }),
    };
  });
  return [...batir, ...attendre, ...cultiver, ...terre, ...designer];
}

/** Les lettres reçues, la plus récente d'abord. */
export function lireCourrier(etat: EtatJeu): LettreRecue[] {
  // Les bons se dépensent ensemble : le reste se compte d'abord sur le plus récent.
  let bon = entier(etat.simulation?.terrainOffert ?? 0);
  return lettres(etat).map((l): LettreRecue => {
    const reste = Math.min(bon, l.surface ?? 0);
    bon -= reste;
    // `l.jour` oublie l'heure qu'il est et tombe un jour trop tôt : on compte depuis le pas où elle a été remise.
    const recue = etat.simulation!.lettres.find((x) => x.id === l.id)!.recue!;
    const jour = Math.floor(jourDe(etat) - (etat.simulation!.pas - recue) / MINUTES_JOUR + MINI);
    return { id: l.id, de: l.de, titre: l.titre, texte: l.texte, date: texteJour(climatPour(jour)), lue: l.lue, ...(l.surface && { surface: l.surface, reste }) };
  });
}

/** Toute la page ; null tant que rien ne vit (`royaumeVivant`). À demander une fois par seconde quand elle est ouverte. */
export function lireRoyaume(etat: EtatJeu): VueRoyaume | null {
  const sim = etat.simulation;
  if (!sim || !royaumeVivant(etat)) return null;
  const vit = besoinsActifs(etat);
  const prevenir = alertes(etat);
  const parPersonne = new Map<string, Alerte[]>();
  for (const a of prevenir) if (a.personneId !== undefined) { const l = parPersonne.get(a.personneId); if (l) l.push(a); else parPersonne.set(a.personneId, [a]); }
  const cs = chantiers(etat);
  const parId = new Map(sim.personnes.map((p) => [p.id, p]));
  const tous = gens(etat);
  const habitants = tous.filter((g) => g.statut !== 'libre').map((g): Habitant => {
    const p = parId.get(g.id)!;
    const [dit, va] = etatDe(g.id, parPersonne);
    const eau = jaugeDeSoif(etat, g.id);
    const fatigue = lireFatigue(p.besoins, auFeminin(etat, g.id));
    return {
      id: g.id, nom: g.id === ID_JOUEUR && g.nom !== 'Toi' ? `${g.nom} (toi)` : g.nom, metier: majuscule(metierPour(g.vocation, p)), phrase: g.phrase, etat: dit, va,
      jauges: { repas: cran(1 - p.besoins.faim), ...(eau && { eau: cran(eau.part) }), fatigue: fatigue.part, chaleur: cran(1 - p.besoins.froid) }, ...(fatigue.dit && { fatigue: fatigue.dit }),
      sante: cran(p.sante), humeur: cran(p.moral), ordres: g.ordres.length, consignes: g.consignes.map((c) => enumerer(c.travaux.map((t, i) => (i ? TRAVAUX[t].nom.toLowerCase() : TRAVAUX[t].nom)))), attend: g.enAttente, personne: g.personne, ou: { x: g.x, y: g.y },
    };
  });
  const logements = logementsDe(etat, new Map(cs.map((c) => [c.id, c])));
  const lits = comptesDeLits(etat);
  const couchages = logements.reduce((n, l) => n + l.couchages, lits.roche);

  const dites = prevenir.map((a): Manque => ({ id: a.id, niveau: a.niveau, phrase: a.phrase, ...(a.ou && { ou: a.ou }), ...(a.entrepots && { entrepots: a.entrepots }), ...(a.maFamille && { maFamille: true as const }), ...(a.familleId !== undefined && { familleId: a.familleId }) }));
  const manques = dites.filter((a) => a.niveau !== 'info');
  const materiaux = aTrouver(etat);
  if (materiaux.length) {
    // Juste après ce que la simulation dit des chantiers arrêtés.
    const apres = manques.reduce((n, a, i) => (/^travail:[ca]:/.test(a.id) ? i + 1 : n), manques.length);
    manques.splice(apres, 0, { id: 'materiaux', niveau: 'attention', phrase: `Pour tes chantiers, il manque en tout ${enumerer(materiaux.map((m) => m.texte))}.`, ressource: materiaux[0]!.id });
  }
  const sansLit = lits.voulus - couchages;
  const prises = new Set(logements.filter((l) => l.famille).map((l) => l.id));
  // Quand quelqu'un dort mal, la simulation le dit déjà.
  if (vit && sansLit > 0 && !prevenir.some((a) => a.id.startsWith('lit:'))) {
    // Un lit posé, que ton personnage n'a pas encore installé, ne manque plus : il attend son tour.
    const poses = etat.meubles.filter((m) => m.maisonId && !prises.has(m.maisonId) && estLit(m.type) && !estFait(etat, m.id)).length;
    manques.push({ id: 'lits', niveau: 'attention', phrase: poses < sansLit ? `Il manque ${pluriel(sansLit - poses, 'lit')} : bâtis une maison et pose un lit dedans.` : poses > 1 ? 'Tes lits sont posés : ils seront installés bientôt.' : 'Ton lit est posé : il sera installé bientôt.' });
  }

  // Le grenier est monté avec le toit, et son escalier s'arrête maintenant à l'étage.
  const coupe = vit ? etat.maisons.find((h) => sansMontee(etat, h)) : undefined;
  if (coupe) { const b = boiteMaison(coupe); manques.push({ id: 'grenier', niveau: 'attention', phrase: 'Rien ne monte plus au grenier : pose un escalier à l’étage.', ou: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } }); }

  const muet = vit ? etat.maisons.find((h) => sousSolSansDescente(etat, h)) : undefined;
  if (muet) { const b = boiteMaison(muet); manques.push({ id: 'soussol', niveau: 'attention', phrase: PHRASE_SANS_DESCENTE, ou: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } }); }

  // Ce que l'on a, où c'est, et ce qu'un chantier réclame : une ressource jamais vue ni demandée ne se montre pas.
  const la = lignes(inventaire(etat));
  const rangees = stocks(etat).map((s): Rangement => ({ id: s.id, nom: nomRangement(etat, s), ou: { x: s.x, y: s.y }, occupe: entier(s.occupe), contenu: lignes(s.contenu), ...(s.capacite !== undefined && !s.baluchon && { capacite: s.capacite }) }));
  const voulues = new Map(manqueEnTout(etat).filter((l) => l.manque > MINI).map((l) => [l.ressource, plafond(l.manque)]));
  /** Le premier chantier à qui elle manque, à montrer. */
  const attendue = (id: IdRessource): Vec | undefined => { const c = cs.find((x) => aTrouver(etat, x).some((q) => q.id === id)); return c && { x: c.x, y: c.y }; };
  const lieux = (id: IdRessource): string => [...new Set(rangees.filter((r) => r.contenu.some((l) => l.id === id)).map((r) => r.nom))].slice(0, 2).join(', ');
  const reserves = [...la, ...[...voulues.keys()].filter((id) => !la.some((l) => l.id === id)).map((id): LigneStock => ({ id, nom: RESSOURCES[id].nom, quantite: 0 }))]
    .map((l): LigneStock => ({ ...l, ...(voulues.has(l.id) && { manque: voulues.get(l.id)!, ...((ou) => ou && { pour: ou })(attendue(l.id)) }), ...(lieux(l.id) && { ou: lieux(l.id) }) }));

  return {
    vit, habitants, file: lireFile(etat), passants: tous.filter((g) => g.statut === 'libre').map((g) => ({ id: g.id, nom: g.nom, phrase: g.phrase, ...((g.venue === 'aller' || g.venue === 'attendre') && { candidat: true as const }) })), couchages,
    nourriture: joursDeNourriture(etat), faim: prevenir.some((a) => a.id === 'nourriture'), pieces: entier(pieces(etat)),
    outils: outils(etat), peche: peche(etat), betes: betesDe(etat), filons: filons(etat), terreDeCote: deblais(etat), mineraux: minerauxDe(etat),
    garde: culturesActives(etat) ? { lieux: lieuxDeReserve(etat), perd: seGate(etat), ranger: ordonner(etat, ID_JOUEUR, { genre: 'ranger' }).ok } : null,
    manques, aSavoir: dites.filter((a) => a.niveau === 'info'), reserves,
    rangements: rangees,
    courrier: lireCourrier(etat), arrivee: !!etat.simulation?.caravane, ouvrages: ouvragesDe(etat, cs), champs: champsDuJour(etat, prevenir), logements, litsVoulus: lits.voulus, halles: hallesDe(etat),
  };
}
