import { type Alea, creerAlea } from '../alea';
import { melanger, varier } from '../palette';
import { M, type Teinte, teinte } from './pinceaux';
import { type Porte, habiller } from './porte';
import { type Age, type Coiffe, type FicheRole, IDS_ROLES, type Marque, NOUVEAUX_ROLES, type Objet, type Role, type Sexe, fiche } from './roles';
import { VARIANTES } from './variantes';

/** Qui est cette personne, et à quoi elle ressemble. Tout découle de la description : même graine, même apparence. */
export interface Personne {
  readonly graine: number;
  readonly role: Role;
  /** Tenue du rôle : 0, 1 ou 2. Absente = tirée de la graine. */
  readonly variante?: number;
  /** Absents : ceux du rôle, sinon tirés de la graine. */
  readonly sexe?: Sexe;
  readonly age?: Age;
  /** Richesse visible, de 1 (toile rapiécée) à 9 (royal), comme `donnees/niveaux.ts`. Absent = celle du rôle. */
  readonly niveau?: number;
  /** Le personnage du joueur : foulard rouge noué, ruban rouge au chapeau. Personne d'autre n'en porte. */
  readonly joueur?: boolean;
  /** Ne tient compte que du niveau de richesse, pas du costume du rôle : c'est la même personne qui s'enrichit. */
  readonly civil?: boolean;
  /** Un liseré aux couleurs de la maison, en « #rrvvbb ». */
  readonly lisere?: string;
  /** Ce qu'il porte, cousu ou fourré (`porte.ts`). Absent : l'allure de son métier et de sa richesse. */
  readonly porte?: Porte;
  /** Le jour de ses noces : une couronne de fleurs. */
  readonly noces?: boolean;
}

export type Coupe = 'court' | 'mi-long' | 'long' | 'tresse' | 'chignon' | 'degarni' | 'chauve' | 'tonsure';

export interface Apparence {
  role: Role;
  graine: number;
  /** Taille d'ensemble (1 = homme adulte), carrure (largeur seule), grosseur de la tête. */
  taille: number;
  carrure: number;
  tete: number;
  voute: boolean;
  enfant: boolean;
  nourrisson: boolean;
  noces: boolean;
  niveau: number;
  peau: Teinte;
  cheveux: Teinte;
  coupe: Coupe;
  barbe: 0 | 1 | 2;
  coiffe: Coiffe;
  coiffeT: Teinte;
  ruban: Teinte;
  haut: Teinte;
  /** Seconde couleur : moitié d'une livrée, rayures, doublure. */
  second: Teinte;
  bas: Teinte;
  souliers: Teinte;
  robe: boolean;
  gilet: Teinte | null;
  tablier: Teinte | null;
  cape: Teinte | null;
  capuche: Teinte | null;
  galon: Teinte | null;
  fourrure: Teinte | null;
  marques: ReadonlySet<Marque>;
  foulard: boolean;
  pieces: readonly { x: number; y: number; a: number; t: Teinte }[];
  objets: readonly Objet[];
  manteau: Teinte;
  coiffeHiver: Coiffe;
}

const PEAUX = ['#f0c8a0', '#e8b98e', '#dfa97c', '#f3d0b0', '#cf9468', '#b97d53', '#94603f', '#e6b487'];
const CHEVEUX = ['#4a2f20', '#6b4126', '#8a5a30', '#b98240', '#d8ac5c', '#2f2322', '#a34f28', '#5c3a26'];
const GRIS = ['#cfc8bd', '#e6e0d4', '#a9a199'];
/** Toile brute, teintures passées, drap franc, puis étoffes profondes. Jamais le vert vif de l'herbe. */
const ETOFFES: readonly (readonly string[])[] = [
  ['#b8a27a', '#a58c69', '#9a8973', '#ad9c82', '#8f7757'],
  ['#8a7196', '#ab7c55', '#74909f', '#b58a57', '#96705c'],
  ['#42705c', '#45749a', '#a85238', '#bd8a38', '#745a8c', '#8c5a3c'],
  ['#2f6a5a', '#2d659a', '#ae4030', '#c98f2c', '#694690', '#8e3f55'],
  ['#2f6a5a', '#2d659a', '#ae4030', '#694690', '#8e3f55'],
  ['#7d2338', '#24497a', '#255a4c', '#5b2f70', '#7a4520'],
  ['#7d2338', '#24497a', '#255a4c', '#5b2f70'],
  ['#8a1f3c', '#21439a', '#5f2585'],
  ['#a01c2c'],
];
const etoffe = (n: number, a: Alea): string => varier(a.choix(ETOFFES[n - 1]!), a, n <= 3 ? 0.09 : 0.05);

/** Le joueur, du paysan au roi : coiffe, étoffe, plume. */
const COIFFES_JOUEUR: readonly (readonly [Coiffe, Teinte, boolean])[] = [
  ['paille', M.paille, false],
  ['bonnet', M.rouge, false],
  ['feutre', teinte('#8a6238'), false],
  ['feutre', teinte('#33557e'), true],
  ['chaperon', M.rouge, false],
  ['fourree', M.rouge, false],
  ['beret', teinte('#33304a'), true],
  ['beret', M.rouge, true],
  ['couronne', M.rouge, false],
];

/** La tenue que portera cette personne : 0, 1 ou 2. */
export const varianteDe = (p: Personne): number => (p.joueur ? 0 : (((p.variante ?? Math.floor(creerAlea(p.graine * 11 + 3).suivant() * 3)) % 3) + 3) % 3);

/** Fiche du rôle dans la tenue choisie. */
export function tenueDe(p: Personne): FicheRole {
  const v = varianteDe(p);
  return v ? { ...fiche(p.role), ...VARIANTES[p.role][v - 1] } : fiche(p.role);
}

export function creerApparence(p: Personne): Apparence {
  // Une suite de hasards par sujet : changer de rôle ne change ni la peau ni les cheveux.
  const corps = creerAlea(p.graine * 3 + 1);
  const habit = creerAlea(p.graine * 5 + 2);
  const f = tenueDe(p);
  const n = Math.max(1, Math.min(9, Math.round(p.niveau ?? f.niveau)));
  const costume = !p.civil;
  const tireSexe = corps.suivant();
  const tireAge = corps.suivant();
  // Prendre le tablier de la fileuse ne change pas le joueur en femme.
  const sexe = p.sexe ?? (p.joueur && NOUVEAUX_ROLES.has(p.role) ? 'homme' : f.sexe) ?? (tireSexe < 0.5 ? 'femme' : 'homme');
  const age = p.age ?? f.age ?? (tireAge > 0.88 ? 'vieillard' : 'adulte');
  const femme = sexe === 'femme';
  const petit = age === 'petit';
  const enfant = age === 'enfant' || petit || age === 'nourrisson';
  const vieux = age === 'vieillard';
  /** Un adulte plus fin, un peu plus petit, sans barbe (planche 5). */
  const ado = age === 'adolescent';
  const tonsure = p.role === 'moine' || p.role === 'pretre';

  const grandeur = corps.suivant();
  const largeur = corps.suivant();
  const costaud = ['forgeron', 'marechal_ferrant', 'armurier', 'bucheron', 'carrier', 'boucher', 'tonnelier', 'chevalier'].includes(p.role) ? 0.07 : 0;
  const teintPeau = varier(corps.choix(PEAUX), corps, 0.05);
  const teintDAvant = varier(corps.choix(vieux ? GRIS : CHEVEUX), corps, 0.08);
  // La cinquantaine : la même couleur, passée.
  const teintCheveux = age === 'grisonnant' ? melanger(teintDAvant, '#c9c3b8', 0.5) : teintDAvant;
  const [h1, h2, h3] = [corps.suivant(), corps.suivant(), corps.suivant()];
  const parmi = <T>(liste: readonly T[], h: number): T => liste[Math.floor(h * liste.length)]!;
  const coupe: Coupe = tonsure ? 'tonsure'
    : ado ? (femme ? 'tresse' : 'mi-long')
    : femme ? parmi(enfant ? ['tresse', 'long', 'chignon'] : ['long', 'tresse', 'tresse', 'chignon', 'long'], h1)
    : enfant ? parmi(['court', 'mi-long'], h1)
    : vieux ? parmi(['degarni', 'chauve', 'degarni', 'mi-long'], h1)
    : parmi(['court', 'court', 'mi-long', 'mi-long', 'degarni', 'chauve'], h1);
  const barbe = femme || enfant || ado || tonsure || p.joueur ? 0 : vieux ? (h2 < 0.75 ? 2 : 1) : h2 < 0.5 ? (h3 < 0.3 ? 2 : 1) : 0;

  // Couleurs du rôle, nuancées par la graine ; sinon l'étoffe que permet la richesse.
  const du = (c: string | undefined): Teinte | null => (c && costume ? teinte(varier(c, habit, 0.055)) : null);
  const haut = etoffe(n, habit);
  const second = n >= 5 ? varier(habit.choix(['#d8c491', '#a8432f', '#33557e', '#c58f35']), habit, 0.05) : etoffe(Math.max(1, n - 1), habit);
  const chausses = varier(habit.choix(n >= 4 ? ['#5b4a44', '#6d5138', '#3f4658', '#7b3a34'] : ['#7c674d', '#6a5540', '#87745a', '#5f5a55']), habit, 0.09);
  const tireCoiffe = habit.suivant();
  const ordinaire: Coiffe = enfant || ado ? 'aucune'
    : femme ? (n >= 9 ? 'couronne' : n >= 7 ? 'touret' : n >= 5 ? 'voile' : parmi(n >= 3 ? (['coiffe', 'fichu', 'coiffe', 'aucune'] as const) : (['fichu', 'fichu', 'coiffe', 'aucune'] as const), (tireCoiffe + n * 0.27) % 1))
    : n >= 9 ? 'couronne' : n >= 7 ? 'beret' : n >= 5 ? 'chaperon' : n >= 4 ? 'feutre' : n >= 2 ? 'bonnet' : 'aucune';
  const coiffe = (costume ? f.coiffe : undefined) ?? ordinaire;
  const lin = coiffe === 'coiffe' || coiffe === 'voile';
  const marques = new Set<Marque>(costume ? f.marques : []);
  if (n >= 7) marques.add('chaine');
  if (n >= 9) marques.add('hermine');
  if (!costume && n >= 7 && n < 9 && !femme) marques.add('plumet');

  const a: Apparence = {
    role: p.role,
    graine: p.graine,
    taille: ado ? 0.82 + 0.06 * grandeur : (petit ? 0.5 + 0.06 * grandeur : enfant ? 0.66 + 0.12 * grandeur : femme ? 0.91 + 0.07 * grandeur : 0.97 + 0.08 * grandeur) * (vieux ? 0.95 : 1),
    carrure: ado ? 0.86 : (femme ? 0.86 + 0.1 * largeur : 0.95 + 0.14 * largeur) + costaud - (vieux ? 0.04 : 0),
    tete: petit ? 1.32 : enfant ? 1.2 : ado ? 1.08 : 1,
    voute: vieux,
    enfant,
    nourrisson: age === 'nourrisson',
    noces: !!p.noces,
    niveau: n,
    peau: teinte(teintPeau, 0.85),
    cheveux: teinte(teintCheveux, 1.15),
    coupe,
    barbe,
    coiffe,
    coiffeT: coiffe === 'paille' ? M.paille : (du(f.coiffeC) ?? (lin ? M.lin : teinte(etoffe(Math.min(9, n + 1), habit)))),
    ruban: du(f.ruban) ?? (n >= 7 ? M.lin : teinte(habit.choix(['#5b4030', '#3f5f86', '#e2d6b4', '#6d5a80']))),
    haut: du(f.haut) ?? teinte(haut),
    second: du(f.second) ?? teinte(second),
    bas: du(f.bas) ?? teinte(chausses),
    souliers: n >= 4 ? M.cuirNoir : M.cuir,
    robe: (costume ? f.robe : undefined) ?? (femme || n >= 9),
    gilet: du(f.gilet),
    tablier: du(f.tablier) ?? (!costume && femme && !enfant && n <= 3 ? M.lin : null),
    cape: du(f.cape) ?? (n >= 5 && !(costume && (f.haut || f.cape !== undefined)) ? teinte(n >= 6 ? haut : second) : null),
    capuche: du(f.capuche),
    galon: n >= 7 ? M.or : n >= 5 ? teinte('#dcc684') : n === 4 ? M.lin : null,
    fourrure: (costume && f.fourrure ? f.fourrure === 'claire' : n >= 8) ? M.fourrureClaire : (costume && f.fourrure) || n >= 6 ? M.fourrure : null,
    marques,
    foulard: !!p.joueur,
    pieces: n > 2 ? [] : Array.from({ length: n === 1 ? 3 : 1 }, (_, i) => ({
      x: habit.entre(-0.1, -0.04),
      y: [0.13, -0.14, 0.03][i]! + habit.entre(-0.02, 0.02),
      a: habit.entre(-0.5, 0.5),
      t: teinte(varier(habit.choix(['#7d8fa0', '#a5674a', '#8b7a4e', '#d9caa4']), habit, 0.1), 0.6),
    })),
    objets: costume ? (f.objets ?? []) : [],
    // La laine d'hiver garde un air de la tenue, pour qu'on reconnaisse encore le métier.
    manteau: teinte(melanger((costume && f.haut) || haut, varier(habit.choix(['#6f5a49', '#7d6a55', '#5f5f6a', '#77503a']), habit, 0.08), marques.has('livree') || n >= 6 ? 0.12 : 0.5)),
    coiffeHiver: 'capuchon',
  };
  if (p.lisere) a.galon = teinte(p.lisere, 0.8);
  if (p.noces) {
    // Les habits du jour : la robe claire et le voile, ou le pourpoint bleu à galon d'or (planche 5).
    Object.assign(a, { haut: femme ? M.farine : teinte('#2d5490'), second: M.or, tablier: null, gilet: null, cape: null, capuche: null, fourrure: null, pieces: [], galon: M.or, objets: [], marques: new Set<Marque>(), souliers: M.cuirNoir });
    if (!p.joueur) { a.coiffe = femme ? 'voile' : 'aucune'; a.coiffeT = M.farine; }
  }
  if (p.joueur) {
    // Une coiffe par niveau de richesse, et toujours du rouge : le ruban, l'étoffe ou la plume, plus le foulard.
    const [coiffe, coiffeT, plumet] = COIFFES_JOUEUR[n - 1]!;
    a.coiffe = coiffe;
    a.coiffeT = coiffeT;
    a.ruban = coiffeT === M.rouge ? M.lin : M.rouge;
    if (plumet) marques.add('plumet');
    else marques.delete('plumet');
    a.objets = [];
  }
  // L'hiver, on garde la coiffe qui dit qui l'on est ; les autres rabattent leur capuchon.
  if (!['aucune', 'paille', 'coiffe', 'fichu', 'calotte', 'bandeau', 'feutre'].includes(a.coiffe)) a.coiffeHiver = a.coiffe;
  if (p.joueur) a.coiffeHiver = a.coiffe === 'paille' ? 'bonnet' : a.coiffe;
  if (p.porte && !p.noces) habiller(a, p.porte, { femme, garde: !p.joueur && costume && !!f.coiffe && f.coiffe !== 'aucune' });
  return a;
}

/** Un habitant ordinaire tiré d'une graine : les paysans et les enfants sont les plus nombreux, les nobles rares. */
export function habitant(graine: number): Personne {
  const a = creerAlea(graine * 7 + 5);
  const h = a.suivant();
  if (h < 0.15) return { graine, role: 'enfant', niveau: a.entier(1, 4) };
  if (h < 0.42) return { graine, role: a.choix(['paysan', 'paysanne', 'vieillard', 'servante'] as const), niveau: a.entier(1, 4), civil: true };
  return { graine, role: a.choix(IDS_ROLES.filter((r) => r !== 'seigneur' && r !== 'enfant' && !NOUVEAUX_ROLES.has(r))) };
}

/** Sa peau et ses cheveux, par rang dans les tables : les mêmes tirages que `creerApparence`. */
function traits(graine: number): readonly [peau: string, cheveux: string] {
  const corps = creerAlea(graine * 3 + 1);
  for (let i = 0; i < 4; i++) corps.suivant();
  const peau = corps.choix(PEAUX);
  corps.suivant();
  corps.suivant();
  return [peau, corps.choix(CHEVEUX)];
}
/** Une graine de visage qui a la peau de l'un et les cheveux de l'autre : l'enfant leur ressemble. */
export function graineRessemblante(peauDe: number, cheveuxDe: number, depart: number): number {
  const [peau, cheveux] = [traits(peauDe)[0], traits(cheveuxDe)[1]];
  for (let k = 0; k < 2000; k++) { const t = traits(depart + k); if (t[0] === peau && t[1] === cheveux) return depart + k; }
  return depart;
}
