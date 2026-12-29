import { CHASSE_BRANCHEE } from './ajouts';
import { type EntreeCatalogue } from '../../catalogue/index';
import type { EtatJeu } from '../contrat';
import { PLANS, type PlanTout } from '../../modele';
import { type IdCulture, cultures, culturesActives, terrassementActif } from './lectures';
import { sortesOffertes, versionsOffertes } from './meubler/donnees';
import { RUBRIQUES, RUBRIQUES_BATIR, RUBRIQUES_JARDIN, type Rubrique, type Sorte, prixNeuf, utiliteBatir } from './meubler/rubriques';
import type { NomIcone } from './icones';
import type { Travail } from './outils/pinceau';
import type { Session } from './session';
import { offre, planOffert } from './tiroirs/offre';
import { utiliteDe, utiliteDehors } from './utilite';

/** Chercher dans tout ce que propose un mode de Construire, par le nom ou par l'utilité. Sans DOM. */

export type Trouvaille =
  | { quoi: 'entree'; e: EntreeCatalogue }
  | { quoi: 'sorte'; sorte: Sorte; /** La version à montrer : on l'a déjà, sans pouvoir en prendre une neuve. */ e?: EntreeCatalogue }
  | { quoi: 'culture'; id: IdCulture }
  | { quoi: 'plan'; plan: PlanTout }
  | { quoi: 'travail'; travail: Travail }
  /** Un bouton de la barre : « Mur », « Champ ». */
  | { quoi: 'outil'; icone: NomIcone; faire(s: Session): void };
export interface Trouvable {
  cle: string;
  nom: string;
  /** Où cela se range d'habitude, écrit en petit sur la carte. */
  rubrique: string;
  /** « À quoi ça sert ». */
  utilite: string;
  niveau: number;
  /** En pièces ; à rang égal, le moins cher d'abord. */
  prix: number;
  /** La carte où ce modèle est rangé : une même carte ne sort qu'une fois. */
  sorte?: Sorte;
  quoi: Trouvaille;
}

/** Sans accents, sans majuscules : « Épouvantail » se trouve avec « epou ». */
export const aplatir = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’'-]/g, ' ').replace(/\s+/g, ' ').trim();
/** Deux lettres au milieu d'un mot ne disent rien : il en faut trois. */
const AU_MILIEU = 3;
const RIEN = Infinity;
/** Les mots que l'on tape, quand la phrase dit la même chose autrement : « On y dort » répond à « dormir ». */
const PROCHES: readonly [RegExp, string][] = [
  [/\bdort\b/, 'dormir'], [/\bmange\b/, 'manger'], [/\bassoit\b/, 'asseoir assis'], [/\brange\b|\bgarde\b|\babri\b/, 'ranger'], [/\beclaire\b|\blumiere\b/, 'eclairer lumiere'], [/\bchauffe\b/, 'chauffer chaleur'],
  [/\bcuit\b/, 'cuire cuisiner'], [/\blave\b/, 'laver'], [/\becrit\b/, 'ecrire'],
];
const plate = (x: Trouvable): { nom: string; rubrique: string; utilite: string } => {
  const utilite = aplatir(x.utilite);
  return { nom: aplatir(x.nom), rubrique: aplatir(x.rubrique), utilite: [utilite, ...PROCHES.filter(([m]) => m.test(utilite)).map(([, mots]) => mots)].join(' ') };
};
/** 0 : le nom commence ainsi ; 1 : un de ses mots ; 2 : l'utilité a ce mot entier ; puis la rubrique, un mot commencé dans l'utilité, et en dernier le milieu d'un mot. */
function rang(x: { nom: string; rubrique: string; utilite: string }, mot: string): number {
  const debut = (t: string): boolean => t.startsWith(mot) || t.includes(` ${mot}`);
  const long = mot.length >= AU_MILIEU;
  return x.nom.startsWith(mot) ? 0 : debut(x.nom) ? 1 : ` ${x.utilite.replace(/[.,:;!?()]/g, ' ')} `.includes(` ${mot} `) ? 2 : debut(x.rubrique) ? 3 : debut(x.utilite) ? 4 : long && x.nom.includes(mot) ? 5 : long && x.utilite.includes(mot) ? 6 : RIEN;
}
interface Classe { x: Trouvable; r: number; exact: boolean }
const ordre = (a: Classe, b: Classe): number => a.r - b.r || a.x.prix - b.x.prix || a.x.niveau - b.x.niveau || a.x.nom.localeCompare(b.x.nom, 'fr');
/**
 * Une carte et ses versions ne font qu'un résultat : la carte si elle répond aussi bien ; sinon la version écrite en entier, ou la seule qui
 * réponde ; sinon la meilleure, qui ouvre le petit menu où sont les autres.
 */
function resumer(l: Classe[]): Classe {
  const [premier] = l;
  const carte = l.find((c) => c.x.quoi.quoi === 'sorte' && !c.x.quoi.e);
  const exact = l.find((c) => c.exact);
  if (carte && (carte.exact || (!exact && Math.floor(carte.r) <= Math.floor(premier!.r)))) return carte;
  if (exact) return exact;
  const meilleurs = l.filter((c) => c.x.quoi.quoi !== 'sorte' && Math.floor(c.r) === Math.floor(premier!.r));
  const { x } = premier!;
  return meilleurs.length > 1 && x.sorte && x.quoi.quoi === 'entree' ? { ...premier!, x: { ...x, quoi: { quoi: 'sorte', sorte: x.sorte, e: x.quoi.e } } } : premier!;
}
/** Les plus proches d'abord, puis les moins chers ; chaque mot écrit doit se retrouver. */
export function chercher(liste: readonly Trouvable[], texte: string): Trouvable[] {
  const cherche = aplatir(texte);
  if (!cherche) return [];
  const mots = cherche.split(' ');
  const trouves = liste.map((x): Classe => {
    const plat = plate(x);
    const entier = rang(plat, cherche);
    // « lit bois » : le pire des mots décide, mais la phrase entière dans le nom passe devant.
    return { x, exact: plat.nom === cherche, r: entier <= 1 ? entier : Math.max(...mots.map((m) => rang(plat, m))) + (mots.length > 1 ? 0.5 : 0) };
  }).filter((y) => y.r < RIEN).sort(ordre);
  const parCarte = new Map<string, Classe[]>();
  for (const c of trouves) {
    const cle = c.x.sorte?.id ?? c.x.cle;
    parCarte.set(cle, [...(parCarte.get(cle) ?? []), c]);
  }
  return [...parCarte.values()].map(resumer).sort(ordre).map((c) => c.x);
}

const deEntree = (e: EntreeCatalogue, rubrique: string, utilite: string): Trouvable => ({ cle: `${e.source}/${e.id}`, nom: e.nom, rubrique, utilite, niveau: e.niveau ?? 0, prix: 0, quoi: { quoi: 'entree', e } });
const deOutil = (cle: string, nom: string, rubrique: string, utilite: string, icone: NomIcone, faire: (s: Session) => void): Trouvable => ({ cle: `outil/${cle}`, nom, rubrique, utilite, niveau: 0, prix: 0, quoi: { quoi: 'outil', icone, faire } });
/** La sorte ouvre ses versions, comme sa carte ; une version cherchée par son nom se prend tout de suite. */
const parSortes = (etat: EtatJeu, rubriques: readonly Rubrique[], utilite: (id: string) => string): Trouvable[] => rubriques.flatMap((r) => sortesOffertes(etat, r).flatMap((x): Trouvable[] => {
  const versions = versionsOffertes(etat, x);
  const prix = (e: EntreeCatalogue | undefined): number => (e ? prixNeuf(e.id, x.dehors, x.batir) : 0);
  return [
    ...(versions.length === 1 ? [] : [{ cle: `sorte/${x.id}`, nom: x.nom, rubrique: r.nom, utilite: versions[0] && !x.melange ? utilite(versions[0].id) : '', niveau: -1, prix: prix(versions[0]), sorte: x, quoi: { quoi: 'sorte' as const, sorte: x } }]),
    ...versions.map((e) => ({ ...deEntree(e, r.nom, utilite(e.id)), prix: prix(e), sorte: x, ...(!offre(etat, e).permis && { quoi: { quoi: 'sorte' as const, sorte: x, e } }) })),
  ];
}));
const TRAVAUX: readonly [Travail, string, string][] = [
  ['agrandir', 'Agrandir', 'Acheter de la terre à côté de la tienne.'], ['rendre', 'Rendre de la terre', 'Enlever des cases de ton terrain.'], ['debroussailler', 'Défricher', 'Couper les buissons de toute une zone.'],
  ['creuser', 'Creuser', 'Faire un canal, un fossé, une douve, un étang.'], ['remblayer', 'Combler', 'Remettre de la terre dans un canal, un fossé ou au bord de l’eau.'],
  ['pre', 'Pré à foin', 'Garder de l’herbe pour le foin des bêtes : deux coupes par an.'],
  ['galerie', 'Mine', 'Creuser une galerie dans la montagne, pour le fer, le charbon et la pierre.'], ['carriere', 'Carrière', 'Tailler la montagne à ciel ouvert, pour la pierre.'], ['salle', 'Demeure', 'Creuser une maison dans la roche.'],
];
const CHAMP = (rubrique: string): Trouvable => deOutil('champ', 'Champ', rubrique, 'Tracer un champ, et choisir ce que l’on y sème.', 'ble', (x) => x.choisirChamp());
/** Ni l'un ni l'autre ne se pose : un entrepôt est un bâtiment où l'on range, un transporteur est quelqu'un. Mais on les cherche ici. */
const ENTREPOTS_ICI: readonly Trouvable[] = [
  deOutil('entrepot', 'Entrepôt', 'Royaume', 'Garder une quantité de chaque chose dans une maison, une halle ou un rangement.', 'reserve', (x) => x.ouvrirRoyaume('Réserves')),
  deOutil('transporteur', 'Transporteur', 'Royaume', 'Il porte et remplit tes entrepôts. Change le métier d’un ouvrier pour en avoir un.', 'moi', (x) => x.ouvrirRoyaume('Gens')),
  ...(CHASSE_BRANCHEE ? [deOutil('chasse', 'Chasse', 'Royaume', 'Ton équipement, les bêtes du pays, et ce qu’il faut pour chacune.', 'arc', (x) => x.ouvrirRoyaume('Chasse'))] : []),
  // Elle ne se pose pas non plus : elle se fabrique, dans la fiche d'un transporteur.
  deOutil('brouette', 'Brouette', 'Royaume', 'Un transporteur y porte trois fois plus. Elle se fabrique dans sa fiche : Avec quoi porter.', 'brouette', (x) => {
    const p = x.partie.etat.simulation?.personnes.find((q) => q.statut === 'solde' && q.vocation === 'transporteur');
    if (!p) return x.ouvrirRoyaume('Gens');
    x.changerOutil('agir');
    x.recolte.ouvrirMenu({ confier: p.id });
  }),
];
/**
 * Tout ce que ce mode propose aujourd'hui. Cela passe par les mêmes listes que les tiroirs (`sortesOffertes`, `versionsOffertes`) : ce qu'ils
 * cachent ne se trouve pas non plus.
 */
export function aChercher(s: Session): Trouvable[] {
  const { etat } = s.partie;
  switch (s.outil) {
    case 'meubler': return [...parSortes(etat, RUBRIQUES, utiliteDe), ...(s.vit ? ENTREPOTS_ICI : [])];
    case 'jardin': return [
      ...parSortes(etat, RUBRIQUES_JARDIN, utiliteDehors),
      ...(s.vit ? [CHAMP('Champs'), ...ENTREPOTS_ICI] : []),
      ...(s.vit && culturesActives(etat) ? cultures(etat).filter((c) => !c.refus).map((c): Trouvable => ({ cle: `culture/${c.id}`, nom: c.nom, rubrique: 'Champs', utilite: `Champ à semer. ${c.phrase}`, niveau: c.plusTard ? 2 : 1, prix: 0, quoi: { quoi: 'culture', id: c.id } })) : []),
    ];
    case 'batir': return [
      ...(s.vit ? ENTREPOTS_ICI : []),
      deOutil('mur', 'Mur', 'Bâtir', 'Tracer les murs d’une maison, de coin en coin.', 'mur', (x) => x.prendreMur()),
      deOutil('sol', 'Sol', 'Bâtir', 'Peindre un sol, un chemin, une cour.', 'sol', (x) => x.prendreSol()),
      deOutil('plans', 'Plans', 'Bâtir', 'Maisons toutes faites, à poser d’un coup.', 'plans', (x) => x.ouvrir('plans')),
      ...Object.values(RUBRIQUES_BATIR).flatMap((r) => parSortes(etat, [r], (id) => utiliteBatir(r.sortes[0]!.batir!, id))),
      ...[...s.partie.plans.map((p) => [p, 'Mes plans'] as const), ...PLANS.filter((p) => planOffert(etat, p.id)).map((p) => [p, 'Plans tout faits'] as const)].map(([plan, rubrique]): Trouvable => ({ cle: `plan/${plan.id}`, nom: plan.nom, rubrique, utilite: 'Maison toute faite, à poser d’un coup.', niveau: 9, prix: 0, quoi: { quoi: 'plan', plan } })),
    ];
    case 'terrain': return [...(s.vit ? [CHAMP('Terrain')] : []), ...TRAVAUX.filter(([t]) => (t === 'creuser' || t === 'remblayer' ? terrassementActif(etat) : t === 'galerie' || t === 'carriere' || t === 'salle' ? !!etat.simulation?.montagne : t === 'pre' ? !!etat.simulation?.elevage : true))
      .map(([travail, nom, utilite], i): Trouvable => ({ cle: `travail/${travail}`, nom, rubrique: 'Terrain', utilite, niveau: i, prix: 0, quoi: { quoi: 'travail', travail } }))];
    default: return [];
  }
}
