import type { IdMetier } from '../../donnees/metiers';
import { METIERS } from '../../donnees/metiers';
import { MONTURES, TRANSFORMATIONS } from '../../donnees/recettes';
import { type IdRessource, PIECES_DU_LINGOT, RESSOURCES } from '../../donnees/ressources';
import { coutRessource, nombre, quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import { type IdAtelier, type LigneFour, type OffreFour, type VueFour, BABILLARD, ID_JOUEUR, RECETTES_FOUR, FILE_FOUR, annulerFournee, attrait, avancerConserve, avancerOuvrage, commanderAvecDabord, commanderConserve, commanderOuvrage, estFait, finirAvecCelleCi, inventaire, lireDabord, lireEntrepot, lireEntrepots, lireFours, menerFournee, metierPour, ouTrouver, oublierConserve, oublierOuvrage, presserConserve, reglerEntrepot, reglerFournee, rendementDe, veutFabriquer } from './lectures';
import { CLE as CLE_CONSERVE, estConserve, lireConservoir, menerConserve, ordreDe, quoiDe } from './conserves';
import { gesteDe } from '../../simulation/fours';
import { seFabrique } from '../../simulation/production';
import { heuresPour } from './temps';
import { offreCle } from './tiroirs/offre';

/**
 * La fenêtre d'un atelier (décisions du créateur, 30 décembre) : tout ce qu'elle dit, et ce que l'on peut y demander. Tout vient des règles (`lireFours`).
 * Sans élément de page : `tiroirs/atelier.ts` la dessine.
 */

type VueFournee = NonNullable<VueFour['fournee']>;
const PETIT = 1e-6;
/** Neuf de chaque, l'ouvrage en cours compris. */
export const PAR_CHOSE = FILE_FOUR;
export const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const VOYELLE = /^[aeiouyéèêœh]/i;
/** « d'orfèvre », « de tisserand ». */
export const deNu = (nom: string): string => (VOYELLE.test(nom) ? `d’${nom}` : `de ${nom}`);
export const un = (metier: IdMetier): string => `${metier === 'fileuse' ? 'une' : 'un'} ${METIERS[metier].nom}`;
type Resultat = { ok: true; etat: EtatJeu; avis?: string } | { ok: false; raison: string };

// ───────────── Les durées ─────────────

/** Des heures d'ouvrage : en heures jusqu'à vingt, puis en jours de dix heures, « 2 jours et demi ». */
export function dureeTravail(h: number): string {
  const r = Math.max(1, Math.round(h * 2) / 2);
  if (r < 20) return `${Math.ceil(r)} h`;
  const j = Math.round(r / 5) / 2;
  return `${Math.floor(j)} jours${j % 1 ? ' et demi' : ''}`;
}
/** Le temps qui passe, au feu ou dans la cuve : l'horloge, jour et nuit. */
export const dureeAttente = (h: number): string => { const n = Math.max(1, Math.ceil(h - PETIT)); return n < 24 ? `${n} h` : n < 36 ? 'un jour' : `${Math.round(n / 24)} jours`; };
/** Tout compris, de la première matière à la sortie : « 15 h », « un jour et demi », « 6 jours ». Une seule écriture pour tous les ateliers : dix heures d'ouvrage font un jour, vingt-quatre heures d'attente aussi. */
export function dureeTotale(travail: number, attente: number): string {
  if (travail < 20 && travail + attente < 24) return `${Math.max(1, Math.ceil(travail + attente - PETIT))} h`;
  const demis = Math.max(2, Math.round((travail / 10 + attente / 24) * 2));
  const j = Math.floor(demis / 2);
  return `${j === 1 ? 'un jour' : `${j} jours`}${demis % 2 ? ' et demi' : ''}`;
}
/** « 3 h de travail, puis 12 h d'attente ». */
export const direDuree = (travail: number, attente: number): string => attente ? `${dureeTravail(travail)} de travail, puis ${dureeAttente(attente)} d’attente` : `${dureeTotale(travail, 0)} de travail`;

// ───────────── Qui ─────────────

export interface QuiVue { id: string; /** « Toi », « Aubin ». */ nom: string; /** « orfèvre », « tailleuse ». */ titre: string; toi: boolean; /** Il est du métier. */ sait: boolean; metier: IdMetier }
type Gens = NonNullable<EtatJeu['simulation']>['personnes'][number];
const connait = (p: Gens, metiers: readonly IdMetier[]): IdMetier | undefined => metiers.filter((x) => p.metiers[x] !== undefined).sort((a, b) => p.metiers[b]! - p.metiers[a]!)[0];
/** Ceux qui peuvent le faire : un ouvrier dont c'est le métier, puis le plus habile de ceux qui le connaissent, enfin le joueur s'il peut. Vide : personne ne saurait. */
export function ceuxQuiPeuvent(etat: EtatJeu, metiers: readonly IdMetier[], oblige: boolean): QuiVue[] {
  const gens = etat.simulation?.personnes ?? [];
  const vue = (p: Gens, metier: IdMetier, sait: boolean): QuiVue => ({ id: p.id, nom: p.id === ID_JOUEUR ? 'Toi' : p.nom, titre: metierPour(metier, p), toi: p.id === ID_JOUEUR, sait, metier });
  const l = gens.flatMap((p) => { const metier = p.statut === 'libre' ? undefined : connait(p, metiers); return metier ? [{ p, metier, note: (p.statut === 'solde' && metiers.includes(p.vocation) ? 10 : 0) + p.metiers[metier]! }] : []; }).sort((a, b) => b.note - a.note);
  const toi = oblige || l.some((x) => x.p.id === ID_JOUEUR) ? undefined : gens.find((p) => p.id === ID_JOUEUR);
  return [...l.map((x) => vue(x.p, x.metier, true)), ...(toi ? [vue(toi, metiers[0]!, false)] : [])];
}
/** Celui qui ira, si le joueur n'en dit rien ; null : personne ne saurait. */
export const quiFera = (etat: EtatJeu, metiers: readonly IdMetier[], oblige: boolean): QuiVue | null => ceuxQuiPeuvent(etat, metiers, oblige)[0] ?? null;

// ───────────── Les choses à faire ─────────────

/** `pieces` : elles sortent de la bourse à la commande ; rien à porter. */
export interface MatiereVue { ressource: IdRessource | 'pieces'; nom: string; /** Pour une seule. */ faut: number; a: number }
/** `dit` : comment on la compte, quand sa matière ne le dit pas (des herbes sont des légumes, dans les réserves). */
export type Sortie = OffreFour['sort'] & { dit?: string };
export interface ChoseVue {
  recette: string;
  nom: string;
  /** Ce que cela donne, et son image. */
  sort: Sortie;
  matieres: readonly MatiereVue[];
  qui: QuiVue | null;
  /** Ceux que l'on peut choisir, celui qui ira d'abord ; ce qu'il en tire, et en combien de temps. Trois au plus. */
  mains: readonly (QuiVue & { temps: string; detail: string; quantite: number })[];
  /** En tout : « 15 h ». */
  temps: string;
  /** « 7 h de travail, puis 8 h d'attente ». */
  detail: string;
  /** « Toi », « Aubin », « un fondeur » : qui le fera, ou qui il faudrait. */
  par: string;
  /** Pièces de matières, pour une. */
  valeur: number;
  /** Ce qui sort de la bourse à la commande, pour une ; et ce que le marchand en rendra, si c'est de l'argent fondu. */
  pieces?: number;
  rend?: number;
  /** Ce qui empêche de commander, en court ; absent : on peut. */
  empeche?: string;
  /** Dépliée : ce qu'il faut savoir ici, et nulle part ailleurs. */
  dit?: string;
  /** Pour une seule : ce qui lui manque se fait ici même. */
  dabord?: DabordVu;
}
/** « Il faut 2 coupons de tissu : les faire d'abord ». */
export interface DabordVu { phrase: string; /** Le composant : « Tissu de laine, 2 fois ». */ nom: string; /** « d'abord cercle d'or et émeraude ». */ court: string; /** « 20 h de plus ». */ temps: string; /** Pièces de matières en plus de l'ouvrage, pour l'ensemble : celles du composant, moins ce qu'il remplace. */ valeur: number; /** « les deux », ou « le tout » quand il y en a plusieurs. */ tous: 'les deux' | 'le tout' }
/** Combien on peut en faire avec ce que l'on a. */
export const assezPour = (c: Pick<ChoseVue, 'matieres'>, n: number): boolean => c.matieres.every((m) => m.a >= m.faut * n - PETIT);
export interface OuvrageVue {
  id: string;
  recette: string;
  nom: string;
  sort: Sortie;
  /** Combien de tours, celui-ci compris. */
  fois: number;
  /** Où il en est : les mêmes mots pour tous les ateliers. */
  etat: string;
  /** Quelqu'un y est ; sinon, il attend. */
  avance: boolean;
  /** Ce qu'il reste, en tout : « 6 h ». */
  temps: string;
  /** Qui s'en occupe, ou s'en occupera. */
  par: string;
  /** Rien n'avance : `etat` se lit en rouge. */
  mal: boolean;
  part: number;
  /** Ce qu'on y a déjà porté, tant qu'il en manque : `a` est dedans. */
  matieres: readonly MatiereVue[];
  mener: boolean;
  /** Un composant : pour quel ouvrage. */
  afin?: string;
  presse: boolean;
  annulable: boolean;
  /** Pièces que lui et ses autres tours rendent, si l'on y renonce. */
  pieces?: number;
}
/** Ce qui attend. `par` : qui le fera, si le joueur l'a choisi. */
export interface SuiteVue { id: string; recette: string; nom: string; sort: Sortie; fois: number; etat: string; /** Il lui manque quelque chose, ou quelqu'un. */ attend: boolean; par?: string; /** Un composant : pour quel ouvrage. */ afin?: string; /** Pièces que l'oublier rend. */ pieces?: number }
/** Ce que l'on peut faire pour en avoir un : écrire l'avis, le retirer, ou poser d'abord un babillard. `sur` : il en faut un, rien ne se fera sans lui. */
export interface SansVu { titre: string; sous: string; metier: IdMetier; sur: boolean; geste: 'clouer' | 'retirer' | 'poser' | null; avisId?: string }
export interface VueAtelier {
  objetId: string;
  /** Pour son image. */
  type: string;
  nom: string;
  ou: { x: number; y: number };
  qui: QuiVue | null;
  /** Sous le nom de l'atelier : « Aubin, orfèvre ». */
  dit: string;
  /** Il n'y a personne du métier. */
  sans: SansVu | null;
  /** Trop près d'un toit, trop loin de l'eau : une seule fois, en haut. */
  probleme: string | null;
  /** Ce que l'on attend, sans que rien n'aille mal : le lait du fromager. */
  note: string | null;
  ouvrage: OuvrageVue | null;
  suite: readonly SuiteVue[];
  /** « À fondre » : le titre de l'atelier, au-dessus de ses lignes. Celles que `SECTIONS` range ont leur sous-titre. */
  titre: string;
  sections: readonly { titre: string; choses: readonly ChoseVue[] }[];
  /** Son interrupteur « travaille sans ordre » ; null : il n'en a pas, ou personne pour cela. */
  seul: { nom: string; actif: boolean } | null;
  /** Sans interrupteur : pourquoi. */
  pasSeul: string;
  /** On y vient toujours de soi-même : l'interrupteur est allumé, et ne s'éteint pas. */
  toujours?: true;
}

/** Le titre de chaque atelier, au-dessus de ses lignes (choix du créateur) : toujours « À » et un verbe. Un atelier sans le sien ne se construit pas. */
export const TITRES: Readonly<Record<IdAtelier, string> & Record<string, string>> = {
  meule_charbon: 'À cuire', meule_briques: 'À cuire', bas_fourneau: 'À fondre', four_fondeur: 'À fondre', cuve_tanneur: 'À tanner', rouet: 'À filer', egouttoir: 'À égoutter', moule_chandelles: 'À couler', meule_bras: 'À moudre', moulin_eau: 'À moudre', moulin_vent: 'À moudre',
  four_banal: 'À cuire', cuve_biere: 'À brasser', metier_tisser: 'À tisser', four_potier: 'À cuire', enclume: 'À forger', metier_tapisserie: 'À tapisser', banc_polisseur: 'À polir',
  // Ceux du chapitre 6, prêts pour leur arrivée.
  fumoir: 'À fumer', sechoir_herbes: 'À sécher', table_couture: 'À coudre', pupitre_copiste: 'À copier', etabli_orfevre: 'À ciseler', four_verrier: 'À souffler', pressoir: 'À presser', petite_serre: 'À cultiver', grande_serre: 'À cultiver',
};
/** L'ordre des sections, et ce qu'elles rangent. Une recette que ce jeu n'a pas encore ne gêne pas. */
const SECTIONS: readonly (readonly [string, readonly string[]])[] = [
  ['Alliages', ['bronze', 'acier']], ['Lingots d’or', ['lingot_pieces', 'lingot_pepites']], ['Tapis', ['tapis', 'tapis_laine']], ['Bouteilles', ['vin_bouteille']],
  ['Contre le froid', ['habits_chauds', 'manteaux', 'capuchons']], ['Coiffes', ['chapeaux', 'chaperons']],
  ['Tête', []], ['Cou', []], ['Poignet', []], ['Doigt', []],
  ['Montures', Object.keys(MONTURES)], ['Pierres à tailler', ['taille_lapis', 'taille_emeraude', 'taille_diamant']],
  ['Chefs-d’œuvre', ['coffret_etoiles', 'arbre_oiseaux', 'oeuf_nid', 'couronne_fete']],
];
/** Un bijou se range selon l'endroit où il se porte : sa forme est dans les données, jamais devinée d'après son nom. */
const OU_SE_PORTE: Readonly<Record<string, string>> = { diademe: 'Tête', couronne: 'Tête', collier: 'Cou', bracelet: 'Poignet', anneau: 'Doigt' };
export function sectionDe(recette: string, ressource: IdRessource): string {
  const forme = (TRANSFORMATIONS as Readonly<Partial<Record<IdRessource, { forme?: string }>>>)[ressource]?.forme;
  return (forme !== undefined && OU_SE_PORTE[forme]) || (SECTIONS.find(([, x]) => x.includes(recette))?.[0] ?? '');
}
type Recette = (typeof RECETTES_FOUR)[keyof typeof RECETTES_FOUR] & { metiers: readonly IdMetier[]; metierObligatoire?: true; surOrdre?: true; meuble?: string; ouvre?: string; ancienne?: true; ensemble?: true; pieces?: number };
const recetteDe = (id: string): Recette | undefined => (Object.hasOwn(RECETTES_FOUR, id) ? (RECETTES_FOUR[id as keyof typeof RECETTES_FOUR] as Recette) : undefined);
/** Au-dessus du niveau : la ligne n'existe pas. */
const auDessus = (etat: EtatJeu, r: Recette): boolean => r.ouvre !== undefined && !offreCle(etat, r.ouvre).permis;

const matiere = (m: Pick<LigneFour, 'ressource' | 'nom' | 'voulu'>, a: number): MatiereVue => ({ ressource: m.ressource, nom: m.nom, faut: m.voulu, a: Math.floor(a + PETIT) });
/** Le combustible se compte en paniers de charbon de bois : celui de la mine en vaut deux. */
const matieresDe = (o: Pick<OffreFour, 'matieres' | 'combustible'>, dedans = false): MatiereVue[] => [
  ...o.matieres.map((m) => matiere(m, dedans ? m.dedans : m.enReserve)),
  ...(o.combustible ? [{ ressource: 'charbon_bois' as const, nom: RESSOURCES.charbon_bois.nom, faut: o.combustible.voulu, a: Math.floor((dedans ? o.combustible.dedans : o.combustible.enReserve) + PETIT) }] : []),
];
/** Ce que vaut une unité : une pièce vaut une pièce. */
const vautDe = (r: MatiereVue['ressource']): number => (r === 'pieces' ? 1 : coutRessource(r));
/** « 1 000 pièces », « 8 pépites d'or ». */
export const direMatieres = (r: MatiereVue['ressource'], n: number): string => (r === 'pieces' ? `${nombre(n)} pièce${n > 1 ? 's' : ''}` : quantiteEnClair(r, n));
const genre = (f: VueFour): 'ouvrager' | 'fondre' => (f.mots ? 'ouvrager' : 'fondre');
/** « 4 coupons de tissu », « une tapisserie » : ce qui en sort. */
export const direSortie = (s: Sortie, n = 1): string => (s.dit !== undefined ? s.dit : s.meuble ? `${s.quantite * n} ${s.nom.toLowerCase()}` : quantiteEnClair(s.ressource, s.quantite * n));

function choseDe(etat: EtatJeu, f: VueFour, o: OffreFour, r: Recette): ChoseVue {
  const heures = (q?: QuiVue): number => heuresPour(etat, { genre: genre(f), metier: q?.metier ?? r.metiers[0]! }, o.ouvrage, q?.id ?? '');
  const l = ceuxQuiPeuvent(etat, r.metiers, !!r.metierObligatoire);
  // Trois au plus, et le joueur toujours parmi eux s'il peut.
  const mains = l.filter((q, i) => i < 2 || q.toi || (i === 2 && !l.some((x) => x.toi))).slice(0, 3).map((q) => ({ ...q, temps: dureeTotale(heures(q), o.cuisson), detail: direDuree(heures(q), o.cuisson), quantite: rendementDe(o.recette, q.sait) }));
  const qui = l[0] ?? null;
  const pieces: MatiereVue[] = o.pieces ? [{ ressource: 'pieces', nom: 'Pièces', faut: o.pieces, a: Math.floor((etat.simulation?.pieces ?? 0) + PETIT) }] : [];
  const matieres = [...pieces, ...matieresDe(o)];
  const rend = o.sort.ressource === 'lingot_or' ? PIECES_DU_LINGOT * o.sort.quantite : undefined;
  // Les pièces se donnent à la commande : sans elles, elle ne part pas. Le reste peut s'attendre.
  const pauvre = pieces.find((m) => m.a < m.faut);
  const empeche = f.mal ?? (pauvre && `Il te manque ${direMatieres('pieces', pauvre.faut - pauvre.a)}`);
  return {
    recette: o.recette, nom: o.nom, sort: o.sort, matieres, qui, mains, temps: dureeTotale(heures(l[0]), o.cuisson), detail: direDuree(heures(l[0]), o.cuisson), par: qui?.nom ?? un(r.metiers[0]!),
    valeur: Math.round(matieres.reduce((n, m) => n + vautDe(m.ressource) * m.faut, 0)), ...(o.pieces && { pieces: o.pieces }), ...(rend && { rend, dit: `Un lingot ne paie rien tant qu’il n’est pas vendu. Le marchand t’en rend ${direMatieres('pieces', rend)}, et en prend un à chaque passage.` }), ...(empeche && { empeche }), ...((d) => d && { dabord: d })(!f.mal && (r.ensemble || matieres.filter((m) => m.a < m.faut).length === 1) && !assezPour({ matieres }, 1) ? dabordVu(etat, f.objetId, o.recette, 1) : null),
  };
}
const FEMININ = /^\d+ (barre|pièce|pelote|botte|pépite|peau|toison|monture|chaîne|pierre|émeraude)/;
const enumerer = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
/** Ce qui manque à cet ouvrage, et que l'atelier sait faire ; null : rien à proposer. `pour` : qui le fera. */
export function dabordVu(etat: EtatJeu, objetId: string, recette: string, n: number, pour?: string): DabordVu | null {
  const d = lireDabord(etat, { recette, combien: n, ...(pour !== undefined && { pour }) });
  const f = d && lireFours(etat)?.fours.find((x) => x.objetId === objetId);
  const l = (d ? [d, ...(d.aussi ?? [])] : []).flatMap((c) => { const [o, r] = [f && f.offres.find((x) => x.recette === c.recette), recetteDe(c.recette)]; return o && r ? [{ c, o, r }] : []; });
  if (!d || !f || l.length !== 1 + (d.aussi?.length ?? 0)) return null;
  const quoi = enumerer(l.map(({ c }) => quantiteEnClair(c.ressource, c.manque)));
  const travail = l.reduce((h, { c, r }) => {
    const gens = ceuxQuiPeuvent(etat, r.metiers, !!r.metierObligatoire);
    const qui = gens.find((q) => q.id === pour) ?? gens[0];
    return h + c.fois * heuresPour(etat, { genre: genre(f), metier: qui?.metier ?? r.metiers[0]! }, c.ouvrage, qui?.id ?? '');
  }, 0);
  const matieres = (o: OffreFour): number => matieresDe(o).reduce((k, m) => k + vautDe(m.ressource) * m.faut, 0);
  return {
    phrase: `Il faut ${quoi} : ${l.length > 1 || d.manque > 1 ? 'les' : FEMININ.test(quoi) ? 'la' : 'le'} faire d’abord`, nom: enumerer(l.map(({ c }) => `${c.nom}${c.fois > 1 ? `, ${c.fois} fois` : ''}`)), court: l.length > 1 ? enumerer(l.map(({ c }) => petit(c.nom))) : petit(`${d.nom}${d.fois > 1 ? `, ${d.fois} fois` : ''}`),
    temps: `${dureeTotale(travail, l.reduce((h, { c, o }) => h + c.fois * o.cuisson, 0))} de plus`, valeur: Math.round(l.reduce((k, { c, o }) => k + c.fois * matieres(o) - c.manque * coutRessource(c.ressource), 0)), tous: l.length > 1 ? 'le tout' : 'les deux',
  };
}
/** « Les deux » : le composant, puis l'ouvrage. */
export const commanderLesDeux = (etat: EtatJeu, objetId: string, recette: string, n: number, pour?: string): Resultat => commanderAvecDabord(etat, { objetId, recette, combien: n, ...(pour !== undefined && { pour }) });
const PERSONNE = /personne/;
const attendVendange = (q: VueFournee): boolean => /la prochaine vendange/.test(q.raison ?? '');
function ouvrageDe(etat: EtatJeu, f: VueFour, q: VueFournee): OuvrageVue {
  const r = recetteDe(q.recette)!;
  const reste = matieresDe(q, true).filter((m) => m.a < m.faut);
  const lui = quiFera(etat, r.metiers, false);
  const travail = (h: number): number => heuresPour(etat, { genre: genre(f), metier: lui?.metier ?? r.metiers[0]! }, h, q.personneId ?? lui?.id);
  const fait = 1 - q.avancement;
  const temps = q.etape === 'charger' ? dureeTotale(travail(r.ouvrage * fait + r.visites * r.visite + r.sortir), r.cuisson) : q.etape === 'cuire' ? dureeTotale(0, q.heures ?? 0) : dureeTotale(travail(r.sortir * fait), 0);
  const seulAuFeu = q.etape === 'cuire' && PERSONNE.test(q.phrase);
  const par = q.personneId === undefined ? lui?.nom ?? 'Personne' : q.personneId === ID_JOUEUR ? 'Toi' : etat.simulation!.personnes.find((p) => p.id === q.personneId)?.nom ?? 'Quelqu’un';
  // Au pressoir, le raisin attend l'année suivante : la phrase entière est en haut de la fenêtre (`note`), et rien ne va mal.
  const vendange = attendVendange(q);
  const etatDit = vendange ? 'Attend la prochaine vendange' : q.raison ? q.raison.replace(/\.$/, '')
    : seulAuFeu ? 'Personne ne le surveille'
    : q.etape === 'charger' && reste.length ? 'On apporte les matières'
    : q.personneId !== undefined ? 'Au travail'
    : q.etape === 'charger' ? 'Tout est là, à son tour'
    : q.etape === 'cuire' ? 'Se fait tout seul' : 'Fini, il reste à le sortir';
  return {
    id: q.id, recette: q.recette, nom: q.nom, sort: q.sort, fois: q.fois, etat: etatDit, avance: q.personneId !== undefined, temps, par, mal: (!!q.raison && !vendange) || seulAuFeu, part: q.avancement, ...(q.afin && { afin: q.afin }), matieres: q.etape === 'charger' && reste.length ? [...(q.pieces && r.pieces ? [{ ressource: 'pieces' as const, nom: 'Pièces', faut: r.pieces, a: r.pieces }] : []), ...matieresDe(q, true)] : [], ...(q.pieces && { pieces: q.pieces }),
    mener: q.personneId !== ID_JOUEUR && menerFournee(etat, q.id).ok, presse: q.priorite === 3, annulable: q.annulable,
  };
}
const estPanneau = (e: EtatJeu['exterieurs'][number]): boolean => e.type === BABILLARD.type;
/** Personne du métier : où en est l'avis qui en cherche un, et ce que l'on y peut. */
export function sansLui(etat: EtatJeu, f: Pick<VueFour, 'offres'>, metier: IdMetier, sur: boolean): SansVu {
  const { nom } = METIERS[metier];
  const base = { titre: sur ? `Pas ${deNu(nom)} chez toi` : `${majuscule(un(metier))} ferait mieux`, metier, sur };
  const sim = etat.simulation!;
  if (!sim.visiteurs) return { ...base, sous: sur ? 'Prends une leçon auprès de quelqu’un qui sait' : mieuxAvec(f), geste: null };
  const la = sim.personnes.find((p) => p.venue && p.venue.etape !== 'repartir' && p.metiers[metier] !== undefined);
  if (la) return { ...base, titre: `${la.nom}, ${nom}, cherche du travail`, sous: 'Va lui parler pour l’engager', geste: null };
  const avis = sim.avis?.find((a) => a.cherche === metier && a.etat !== 'a_retirer');
  if (avis) {
    const pret = attrait(etat);
    const tient = sim.personnes.find((p) => p.id === sim.intendants?.[avis.babillardId] && p.statut === 'solde')?.nom ?? 'Ton personnage';
    return { ...base, titre: avis.etat === 'affiche' ? 'L’avis est cloué' : 'L’avis est écrit', sous: avis.etat !== 'affiche' ? `${tient} va le clouer au babillard` : pret && !pret.pret ? pret.phrase.replace(/\.$/, '') : `${majuscule(un(metier))} viendra`, geste: 'retirer', avisId: avis.id };
  }
  const panneaux = etat.exterieurs.filter(estPanneau);
  if (!panneaux.length) return { ...base, sous: sur ? 'Pose un babillard pour le faire venir' : mieuxAvec(f), geste: 'poser' };
  if (!panneaux.some((e) => estFait(etat, e.id))) return { ...base, sous: 'Ton babillard n’est pas encore bâti', geste: null };
  return { ...base, sous: sur ? `Cloue un avis au babillard pour ${metier === 'fileuse' ? 'la' : 'le'} faire venir` : mieuxAvec(f), geste: 'clouer' };
}
/** Ce que gagnerait un homme du métier : « 20 miches de pain au lieu de 16, et plus vite ». */
function mieuxAvec(f: Pick<VueFour, 'offres'>): string {
  const o = f.offres.find((x) => x.avecLeMetier);
  return o ? `${quantiteEnClair(o.sort.ressource, o.avecLeMetier!.quantite)} au lieu de ${nombre(o.sort.quantite)}, et plus vite` : 'Il irait plus vite que toi';
}

export const atelierVu = (etat: EtatJeu, id: string): VueFour | null => (etat.simulation?.fours ? (lireFours(etat)?.fours.find((f) => f.objetId === id && f.bati) ?? null) : null);
/** Tout ce que montre la fenêtre ; null : ce n'est pas un atelier, ou il n'est pas encore bâti. */
export function lireAtelier(etat: EtatJeu, id: string): VueAtelier | null {
  const f = atelierVu(etat, id);
  if (!f) return lireConservoir(etat, id);
  const l = f.offres.flatMap((o) => { const r = recetteDe(o.recette); return r && !auDessus(etat, r) ? [{ o, r }] : []; });
  // Tout ce que l'atelier saura faire un jour : le métier se dit même quand rien n'est encore à notre niveau.
  const recettes = (Object.values(RECETTES_FOUR) as Recette[]).filter((r) => r.atelier === f.type);
  const metiers = [...new Set(recettes.flatMap((r) => r.metiers))];
  const metier = metiers[0]!;
  const oblige = recettes.every((r) => r.metierObligatoire);
  const qui = quiFera(etat, metiers, oblige);
  const choses = l.map(({ o, r }) => choseDe(etat, f, o, r));
  const rangees = new Map<string, ChoseVue[]>();
  for (const c of choses) { const titre = sectionDe(c.recette, c.sort.ressource); rangees.set(titre, [...(rangees.get(titre) ?? []), c]); }
  const gensDuMetier = etat.simulation!.personnes.filter((p) => p.statut === 'solde' && metiers.includes(p.vocation) && p.metiers[p.vocation] !== undefined);
  // On ne transforme plus sans qu'on le demande : dans sa liste, ou « Produire tout seul ».
  const ouvrier = gensDuMetier.find((p) => veutFabriquer(etat, p.id) || p.consignes.some((c) => c.travaux.includes('ouvrager') || c.travaux.includes('fondre')));
  const { fournee: q } = f;
  return {
    objetId: f.objetId, type: f.type, titre: TITRES[f.type]!, nom: f.nom, ou: { x: f.x, y: f.y }, qui,
    dit: !qui ? 'Personne' : qui.toi ? (qui.sait ? `Toi, ${qui.titre}` : `Toi, à défaut d’${un(metier)}`) : `${qui.nom}, ${qui.titre}`,
    sans: qui?.sait ? null : sansLui(etat, f, metier, oblige),
    probleme: f.mal ?? null, note: f.attend ?? (f.fournee && attendVendange(f.fournee) ? f.fournee.raison! : null),
    ouvrage: q && recetteDe(q.recette) ? ouvrageDe(etat, f, q) : null,
    suite: f.file.map((o): SuiteVue => ({ id: o.id, recette: o.recette, nom: o.nom, sort: o.sort, fois: o.combien, etat: o.phrase, attend: o.attend !== 'tour', ...(o.pieces && { pieces: o.pieces }), ...(o.afin && { afin: o.afin }), ...(o.pour !== undefined && { par: o.pour === ID_JOUEUR ? 'toi' : etat.simulation!.personnes.find((p) => p.id === o.pour)!.nom }) })),
    sections: ['', ...SECTIONS.map(([titre]) => titre)].flatMap((titre) => { const x = rangees.get(titre); return x ? [{ titre: titre || TITRES[f.type]!, choses: x }] : []; }),
    seul: f.seul && ouvrier ? { nom: ouvrier.nom, actif: f.seul !== 'non' } : null, pasSeul: f.seul && gensDuMetier[0] ? `Ajoute-le aux travaux ${VOYELLE.test(gensDuMetier[0].nom) ? 'd’' : 'de '}${gensDuMetier[0].nom}, dans Gens` : f.seul ? `Il faut ${un(metier)} à ta solde` : 'Ici, toujours sur ton ordre',
  };
}

// ───────────── Commander ─────────────

/** Combien on peut encore en demander : neuf de chaque, celui qui est en cours compris. */
export const encorePossible = (v: Pick<VueAtelier, 'ouvrage' | 'suite'>, recette: string): number => PAR_CHOSE - (v.ouvrage?.recette === recette ? v.ouvrage.fois : 0) - v.suite.reduce((n, s) => n + (s.recette === recette ? s.fois : 0), 0);
/** Combien d'un coup : sans pièce d'avance, l'établi ne fait que neuf montures, et ne taille que neuf pierres, à la fois ; donc trois couronnes ou quatre colliers. `limite` : la pièce qui arrête, pour le dire. Une pièce que l'on n'a pas de quoi faire n'arrête rien : la commande l'attendra. */
export function dUnCoup(v: Pick<VueAtelier, 'ouvrage' | 'suite' | 'sections'>, c: ChoseVue): { max: number; limite?: IdRessource } {
  const bourse = c.matieres.find((m) => m.ressource === 'pieces');
  const max = Math.max(1, Math.min(PAR_CHOSE, encorePossible(v, c.recette), bourse ? Math.floor(bourse.a / bourse.faut) : Infinity));
  if (!recetteDe(c.recette)?.ensemble) return { max };
  const pieces = c.matieres.flatMap((m) => { const p = v.sections.flatMap((s) => s.choses).find((x) => x.sort.ressource === m.ressource); return p && assezPour(p, 1) ? [{ m, n: Math.floor((m.a + encorePossible(v, p.recette)) / m.faut + PETIT) }] : []; }).sort((a, b) => a.n - b.n)[0];
  return pieces && pieces.n < max ? { max: Math.max(1, pieces.n), limite: pieces.m.ressource as IdRessource } : { max };
}
/** `pour` : qui le joueur a choisi ; absent, quelqu'un du métier. */
export const commander = (etat: EtatJeu, objetId: string, recette: string, n: number, pour?: string): Resultat => estConserve(recette) ? commanderConserve(etat, { objetId, quoi: quoiDe(recette), combien: n, ...(pour !== undefined && { pour }) }) : commanderOuvrage(etat, { objetId, recette, combien: n, ...(pour !== undefined && { pour }) });
/** Ce que l'on répond, une fois commandé : où en est l'atelier après cet ordre. */
export function direCommande(avant: VueAtelier, apres: VueAtelier, c: ChoseVue, n: number, pour?: string): string {
  if (!c.qui) return `C’est noté : ${c.par} s’y mettra en arrivant.`;
  // À côté d'une cuve pleine, il commence aussi tout de suite.
  const parti = avant.ouvrage?.recette !== c.recette && apres.ouvrage?.recette === c.recette;
  const reste = apres.suite.filter((x) => x.recette === c.recette).at(-1);
  if (!parti) return reste?.attend ? 'C’est noté : il attendra ce qui manque.' : (avant.ouvrage?.fois ?? 0) < (apres.ouvrage?.fois ?? 0) ? `Ce sera fait ${apres.ouvrage!.fois} fois en tout.` : 'C’est ajouté à la suite.';
  const lui = c.mains.find((q) => q.id === pour) ?? c.qui;
  return `${lui.toi ? 'Tu t’y mets' : `${lui.nom} s’y met`}${n > 1 ? `, ${n} fois` : ''}.`;
}
/** Au fumoir et au séchoir, l'ouvrage en cours est un ordre (`conserves.ts`). */
export const renoncer = (etat: EtatJeu, id: string): Resultat => { const c = ordreDe(id); return c ? oublierConserve(etat, c.ordre) : annulerFournee(etat, id); };
export const mener = (etat: EtatJeu, id: string): Resultat => { const c = ordreDe(id); return c ? menerConserve(etat, c.objetId) : menerFournee(etat, id); };
export const presser = (etat: EtatJeu, o: Pick<OuvrageVue, 'id' | 'presse'>): Resultat => { const c = ordreDe(o.id); return c ? presserConserve(etat, c.ordre, !o.presse) : reglerFournee(etat, o.id, { priorite: o.presse ? 2 : 3 }); };
export const oublier = (etat: EtatJeu, x: Pick<SuiteVue, 'id' | 'recette'>): Resultat => (estConserve(x.recette) ? oublierConserve(etat, x.id) : oublierOuvrage(etat, x.id));
export const plusTot = (etat: EtatJeu, x: Pick<SuiteVue, 'id' | 'recette'>): Resultat => (estConserve(x.recette) ? avancerConserve(etat, x.id) : avancerOuvrage(etat, x.id));
export const derniere = (etat: EtatJeu, o: Pick<OuvrageVue, 'id'>): Resultat => finirAvecCelleCi(etat, o.id);
/** D'où vient une matière, en une phrase : « Tissu : tisse de la laine sur un métier à tisser. » */
export function dOuVient(etat: EtatJeu, r: MatiereVue['ressource']): string {
  if (r === 'pieces') return 'Elles sortent de ta bourse à la commande. Y renoncer te les rend.';
  const ou = ouTrouver(etat, r);
  return ou ? `${RESSOURCES[r].nom} : ${ou.replace(/\.$/, '')}.` : '';
}

// ───────────── « Toujours en garder » ─────────────

/** Le même réglage que « Quantités à garder », dans Réserves. */
export interface VueGarde {
  ressource: IdRessource;
  /** Ce qu'on en a, et ce qu'on en garde en tout. */
  la: number;
  garder: number;
  /** Combien de rangements en gardent. */
  lieux: number;
  /** Celui que l'on règle d'ici, ce qu'il garde, et ce qu'il peut garder au plus ; null : aucun ne convient. */
  ici: { cle: string; nom: string; garder: number; auPlus: number } | null;
  /** Un tour de plus, ou de moins. */
  pas: number;
  /** Pourquoi rien ne se fera, ou pas encore. */
  empeche?: string;
}
/** Null : cela ne se garde pas (un meuble tout fait, ce qui ne se fait que sur ordre). */
export function lireGarde(etat: EtatJeu, v: Pick<VueAtelier, 'objetId' | 'ou' | 'seul'>, c: ChoseVue): VueGarde | null {
  // Au fumoir, le poisson se garde ; la viande y est seulement pendue, et les herbes se comptent parmi les légumes : sur ordre.
  const fume = estConserve(c.recette);
  const r: Pick<Recette, 'metiers' | 'metierObligatoire' | 'surOrdre' | 'meuble'> | undefined = fume ? (c.recette === `${CLE_CONSERVE}poisson` ? { metiers: ['saunier'] } : undefined) : recetteDe(c.recette);
  const sim = etat.simulation;
  if (!r || !sim || r.surOrdre || r.meuble) return null;
  const { ressource } = c.sort;
  if (!seFabrique(ressource)) return null;
  const maison = etat.meubles.find((m) => m.id === v.objetId)?.maisonId;
  const loin = (l: { x: number; y: number; maisonId?: string }): number => (l.maisonId !== undefined && l.maisonId === maison ? 0 : Math.hypot(l.x - v.ou.x, l.y - v.ou.y));
  const lieux = [...lireEntrepots(etat)].sort((a, b) => loin(a) - loin(b));
  const garde = (id: string | undefined): number => sim.entrepots?.find((e) => e.id === id)?.regles[ressource]?.garder ?? 0;
  const regles = lieux.filter((l) => l.id !== undefined && garde(l.id) > 0);
  let ici: VueGarde['ici'] = null;
  let phrase: string | undefined;
  for (const l of regles.length ? regles.slice(0, 1) : lieux) {
    const fiche = lireEntrepot(etat, l.cle);
    const ligne = fiche?.lignes.find((x) => x.ressource === ressource);
    const auPlus = ligne?.auPlus ?? fiche?.autres.find((x) => x.ressource === ressource)?.auPlus ?? 0;
    if (!regles.length && auPlus < 1) continue;
    ici = { cle: l.cle, nom: l.nom, garder: ligne?.garder ?? 0, auPlus };
    if (ligne?.phrase && !ligne.attente && !ligne.enRoute && !ligne.tenue) phrase = ligne.phrase;
    break;
  }
  const bras = sim.personnes.filter((p) => ((p.autonome && veutFabriquer(etat, p.id)) || p.consignes.some((q) => q.travaux.includes(fume ? 'conserver' : gesteDe(r as Recette)))) && (fume || connait(p, r.metiers) || (p.id === ID_JOUEUR && !r.metierObligatoire)));
  const empeche = v.seul && !v.seul.actif ? `Rien ne s’en fera tant ${VOYELLE.test(v.seul.nom) ? 'qu’' : 'que '}${v.seul.nom} attend tes ordres`
    : !bras.length ? (!c.qui ? `Il faudra ${un(r.metiers[0]!)}` : c.qui.toi ? 'Pour t’y mettre de toi-même, allume « Fabriquer ce qui manque » dans « Ce que je fais »' : `Ce travail n’est pas dans la liste ${deNu(c.qui.nom)} : ajoute-le dans Gens`) : phrase?.replace(/\.$/, '');
  return { ressource, la: Math.floor((inventaire(etat)[ressource] ?? 0) + PETIT), garder: lieux.reduce((n, l) => n + garde(l.id), 0), lieux: regles.length, ici, pas: Math.max(1, Math.round(c.sort.quantite)), ...(empeche && { empeche }) };
}
/** Un cran de plus ou de moins, dans le rangement le plus proche : les autres ne bougent pas. */
export const reglerGarde = (etat: EtatJeu, g: VueGarde, n: number): Resultat => (g.ici ? reglerEntrepot(etat, g.ici.cle, g.ressource, Math.max(0, Math.min(g.ici.auPlus, n))) : { ok: false, raison: 'Aucun rangement ne garde cela.' });
