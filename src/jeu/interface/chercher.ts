import { sousSolsActifs } from '../../simulation/trous';
import type { EntreeCatalogue } from '../../catalogue/index';
import { gardesDe } from './construire/enReserve';
import { PLANS } from '../../modele';
import type { EtatJeu } from '../contrat';
import { CHASSE_BRANCHEE } from './ajouts';
import { type Case, sectionsDe } from './construire/sections';
import type { NomIcone } from './icones';
import { cultures, culturesActives } from './lectures';
import { versionsOffertes } from './meubler/donnees';
import { type Sorte, prixNeuf, sorteBatir, utiliteBatir } from './meubler/rubriques';
import type { Travail } from './outils/pinceau';
import type { Session } from './session';
import { planOffert } from './tiroirs/offre';
import { utiliteDe, utiliteDehors } from './utilite';

/** Chercher dans tout ce que propose Construire, par le nom ou par l'utilité. Sans DOM. */

export type Trouvaille =
  /** Un modèle : sa liste s'ouvre sur lui. */
  | { quoi: 'entree'; e: EntreeCatalogue; case: Case }
  /** Une case, comme dans le tiroir ; `vise` : la ligne à montrer, si l'on a cherché un plan ou une culture. */
  | { quoi: 'case'; case: Case; vise?: string; /** Le modèle à dessiner sur la case. */ e?: EntreeCatalogue }
  /** Ce qui ne se pose pas : une page de Royaume, un petit menu. */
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
const ordre = (a: Classe, b: Classe): number => a.r - b.r || Number(b.exact) - Number(a.exact) || a.x.prix - b.x.prix || a.x.niveau - b.x.niveau || a.x.nom.localeCompare(b.x.nom, 'fr');
/**
 * Une carte et ses versions ne font qu'un résultat : la carte si elle répond aussi bien ; sinon la version écrite en entier, ou la seule qui
 * réponde ; sinon la meilleure, qui ouvre la liste où sont les autres.
 */
function resumer(l: Classe[]): Classe {
  const [premier] = l;
  const carte = l.find((c) => c.x.quoi.quoi === 'case' && !c.x.quoi.e);
  const exact = l.find((c) => c.exact);
  if (carte && (carte.exact || (!exact && Math.floor(carte.r) <= Math.floor(premier!.r)))) return carte;
  if (exact) return exact;
  const meilleurs = l.filter((c) => c.x.quoi.quoi !== 'case' && Math.floor(c.r) === Math.floor(premier!.r));
  const { x } = premier!;
  return meilleurs.length > 1 && x.sorte && x.quoi.quoi === 'entree' ? { ...premier!, x: { ...x, quoi: { quoi: 'case', case: x.quoi.case, e: x.quoi.e } } } : premier!;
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

const deOutil = (cle: string, nom: string, rubrique: string, utilite: string, icone: NomIcone, faire: (s: Session) => void): Trouvable => ({ cle: `outil/${cle}`, nom, rubrique, utilite, niveau: 0, prix: 0, quoi: { quoi: 'outil', icone, faire } });
const deCase = (c: Case, rubrique: string, utilite: string, plus: Partial<Trouvable> = {}): Trouvable => ({ cle: `case/${c.id}`, nom: c.nom, rubrique, utilite, niveau: -1, prix: 0, quoi: { quoi: 'case', case: c }, ...plus });
const HAUTS = { lucarne: 'Une petite fenêtre dans le toit.', echelle: 'Monter, et bâtir un étage ou un grenier.', escalier: 'Monter, et bâtir un étage ou un grenier ; ou du dehors, jusqu’au balcon.' } as const;
/** Une matière répond aussi au nom de sa famille : « pierre » trouve l'ardoise. */
const utiliteDeSorte = (s: Sorte, id: string): string => (s.batir ? `${utiliteBatir(s.batir, id)} ${sorteBatir(s.batir, id)?.nom ?? ''}` : s.dehors ? utiliteDehors(id) : utiliteDe(id));
/** Une case ouvre ses modèles ; un modèle cherché par son nom ouvre la même liste, sur sa ligne. */
function parSorte(etat: EtatJeu, c: Case, x: Sorte, rubrique: string): Trouvable[] {
  const versions = versionsOffertes(etat, x);
  const prix = (e: EntreeCatalogue | undefined): number => (e ? prixNeuf(e.id, x.dehors, x.batir) : 0);
  const seule = versions.length === 1;
  return [
    ...(seule && versions[0]!.nom === c.nom ? [] : [deCase(c, rubrique, versions[0] && !x.melange ? utiliteDeSorte(x, versions[0].id) : '', { prix: prix(versions[0]), sorte: x })]),
    // En réserve, alors que l'on ne sait pas encore en faire.
    ...(x.dehors || x.batir ? [] : gardesDe(etat, x.types).filter((g) => !versions.some((e) => e.id === g.type))).map((g): Trouvable => ({ cle: `reserve/${g.id}`, nom: g.nom, rubrique, utilite: utiliteDeSorte(x, g.type), niveau: 0, prix: 0, sorte: x, quoi: { quoi: 'case', case: c, vise: `reserve/${g.id}` } })),
    ...versions.map((e): Trouvable => ({ cle: `${e.source}/${e.id}`, nom: e.nom, rubrique, utilite: utiliteDeSorte(x, e.id), niveau: e.niveau ?? 0, prix: prix(e), sorte: x, quoi: { quoi: 'entree', e, case: c } })),
  ];
}
export const TRAVAUX: readonly [Travail, string, string][] = [
  ['agrandir', 'Agrandir', 'Acheter de la terre à côté de la tienne.'], ['rendre', 'Rendre de la terre', 'Enlever des cases de ton terrain.'], ['debroussailler', 'Défricher', 'Couper les buissons de toute une zone.'],
  ['creuser', 'Creuser', 'Faire un canal, un fossé, une douve, un étang.'], ['remblayer', 'Combler', 'Remettre de la terre dans un canal, un fossé ou au bord de l’eau.'],
  ['pre', 'Pré à foin', 'Garder de l’herbe pour le foin des bêtes : deux coupes par an.'],
  ['galerie', 'Mine', 'Creuser une galerie dans la montagne, pour le fer, le charbon et la pierre.'], ['carriere', 'Carrière', 'Tailler la montagne à ciel ouvert, pour la pierre.'], ['salle', 'Demeure', 'Creuser une maison dans la roche.'],
];
const DIT = (t: Travail): string => TRAVAUX.find(([id]) => id === t)![2];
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
 * Tout ce que Construire propose aujourd'hui. Cela passe par les mêmes sections que le tiroir : ce qu'elles cachent ne se trouve pas non plus.
 */
export function aChercher(s: Session): Trouvable[] {
  const { etat } = s.partie;
  return [...sectionsDe(etat).flatMap((r) => r.cases.flatMap((c): Trouvable[] => {
    const q = c.quoi;
    switch (q.genre) {
      case 'maison': return [
        deCase(c, r.nom, 'Maisons toutes faites, et les plans que tu as gardés, à poser d’un coup.'),
        ...[...s.partie.plans.map((p) => [p, 'Mes plans'] as const), ...PLANS.filter((p) => planOffert(etat, p.id)).map((p) => [p, r.nom] as const)].map(([plan, rubrique]): Trouvable => ({ cle: `plan/${plan.id}`, nom: plan.nom, rubrique, utilite: 'Maison toute faite, à poser d’un coup.', niveau: 9, prix: 0, quoi: { quoi: 'case', case: c, vise: `plan/${plan.id}` } })),
      ];
      case 'champ': return [
        deCase(c, r.nom, 'Tracer un champ, et choisir ce que l’on y sème.'),
        ...(culturesActives(etat) ? cultures(etat).filter((x) => !x.refus).map((x): Trouvable => ({ cle: `culture/${x.id}`, nom: x.nom, rubrique: r.nom, utilite: `Champ à semer. ${x.phrase}`, niveau: x.plusTard ? 2 : 1, prix: 0, quoi: { quoi: 'case', case: c, vise: `culture/${x.id}` } })) : []),
        ...(etat.simulation?.elevage ? [{ cle: 'travail/pre', nom: 'Pré à foin', rubrique: r.nom, utilite: DIT('pre'), niveau: 1, prix: 0, quoi: { quoi: 'case' as const, case: c, vise: 'travail/pre' } }] : []),
      ];
      case 'mon-terrain': return [deCase(c, r.nom, 'La terre qui est à toi : en acheter, en rendre.'), ...(['agrandir', 'rendre'] as const).map((t, i): Trouvable => ({ cle: `travail/${t}`, nom: t === 'agrandir' ? 'Agrandir' : 'Rendre de la terre', rubrique: r.nom, utilite: DIT(t), niveau: i, prix: 0, quoi: { quoi: 'case', case: c, vise: `travail/${t}` } }))];
      case 'commun': return [deCase(c, r.nom, 'Un puits, un four ou un moulin pour toutes les familles.')];
      case 'perso': return [deCase(c, r.nom, 'Ce qui est à une seule personne : les autres n’y touchent pas.')];
      case 'a-prendre': return [deCase(c, r.nom, q.zone === 'louer' ? 'Une famille s’y installe et te paie un loyer.' : 'Une famille l’achète, et ce n’est plus à toi.')];
      case 'haut': return [deCase(c, r.nom, `${HAUTS[q.quoi]}${q.quoi !== 'lucarne' && sousSolsActifs(s.partie.reel) ? ' Ou descendre, et creuser un sous-sol.' : ''}`)];
      case 'pont': return [deCase(c, r.nom, 'Passer au-dessus de l’eau, d’une rive à l’autre.')];
      case 'travail': return [deCase(c, r.nom, DIT(q.travail), { niveau: -1 + TRAVAUX.findIndex(([t]) => t === q.travail) / 10 })];
      default: return parSorte(etat, c, q.sorte, r.nom);
    }
  })), ...(s.vit ? ENTREPOTS_ICI : [])];
}
