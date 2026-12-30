import type { Saison, Sol } from '../../carte/contrat';
import type { IdCulture } from '../contrat';
import { CULTURES, type FicheCulture } from './travaux';

/** Les cultures : ce qui se sème, quand, et ce que cela donne. Aucune logique ici. Allumées par `activerCultures`. */

export type Difficulte = 'facile' | 'demande_du_monde' | 'demande_un_metier';
/** Comment en parler : « tes raves », « ces raves », « des raves », « de raves », « elles ne seront pas mûres », « elles seront perdues ». */
export interface MotsCulture { ton: string; ce: string; du: string; de: string; pasMur: string; perdu: string }
export interface FicheCultureComplete extends FicheCulture {
  difficulte: Difficulte;
  /** Pourquoi, en une phrase. */
  phrase: string;
  mots: MotsCulture;
  /** Se mange en légume : de quoi vivre, sans rien d'autre qu'un feu. */
  vivriere?: true;
  /** Rang de facilité quand on est seul : 1, la plus simple. */
  rang?: number;
  /** Gel (0..1) que la plante supporte ; absent : celui de tous les champs. */
  gel?: number;
  /** Pertes dues aux oiseaux, 1 : comme le blé ; 0 : ils n'y touchent pas. */
  oiseaux: number;
  /** Combien une période sèche la fait souffrir, 1 : l'ordinaire. */
  soif: number;
  /** Plantée une fois, elle reste en place des années (`VIGNE`) : le gel ne la tue pas, elle s'endort l'hiver et repart au printemps. */
  vivace?: true;
  /** Mauvaises herbes, 1 : comme partout. */
  herbes?: number;
  /** Laisse une bonne terre à la culture suivante. */
  engraisse?: true;
}

const JAMAIS = { montagne: 0, eau: 0 } as const;
const JARDIN: Readonly<Record<Sol, number>> = CULTURES.legumes.sols;
const mots = (nom: string, genre: 'm' | 'f' | 'mp' | 'fp', elision = false): MotsCulture => {
  const pluriel = genre.length > 1;
  const f = genre[0] === 'f';
  const il = `${f ? 'elle' : 'il'}${pluriel ? 's' : ''}`;
  const accord = `${f ? 'e' : ''}${pluriel ? 's' : ''}`;
  return {
    ton: `${pluriel ? 'tes' : f && !elision ? 'ta' : 'ton'} ${nom}`, ce: `${pluriel ? 'ces' : f ? 'cette' : elision ? 'cet' : 'ce'} ${nom}`,
    du: pluriel ? `des ${nom}` : elision ? `de l’${nom}` : f ? `de la ${nom}` : `du ${nom}`, de: elision ? `d’${nom}` : `de ${nom}`,
    pasMur: `${il} ne ${pluriel ? 'seront' : 'sera'} pas ${f || pluriel ? `mûr${accord}` : 'mûr'}`, perdu: `${il} ${pluriel ? 'seront' : 'sera'} perdu${accord}`,
  };
};

export const TOUTES_CULTURES: Readonly<Record<IdCulture, FicheCultureComplete>> = {
  legumes: { ...CULTURES.legumes, difficulte: 'facile', rang: 4, vivriere: true, oiseaux: 1, soif: 1, mots: mots('légumes', 'mp'), phrase: 'Un mélange simple, qui nourrit cru ou en soupe.' },
  raves: {
    nom: 'Raves', semis: ['printemps', 'ete', 'automne'], jours: 8, vitesse: { printemps: 1, ete: 1, automne: 0.8, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.22, semer: 0.1, desherber: 0.1, recolter: 0.2 }, recolte: { legumes: 0.4, graines_plants: 0.075 }, sols: JARDIN,
    difficulte: 'facile', rang: 1, vivriere: true, gel: 0.3, oiseaux: 0.4, soif: 0.9, mots: mots('raves', 'fp'), phrase: 'Les plus simples : mûres en huit jours, elles craignent peu le froid et les oiseaux.',
  },
  choux: {
    nom: 'Choux', semis: ['printemps', 'ete'], jours: 11, vitesse: { printemps: 1, ete: 1, automne: 0.9, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.25, semer: 0.12, desherber: 0.1, recolter: 0.2 }, recolte: { legumes: 0.55, graines_plants: 0.075 }, sols: { ...JARDIN, humide: 1.2 },
    difficulte: 'facile', rang: 3, vivriere: true, gel: 0.6, oiseaux: 0.5, soif: 1.5, mots: mots('choux', 'mp'), phrase: 'Les plus généreux des légumes simples : ils tiennent au premier gel, mais ont soif quand il fait sec.',
  },
  pois: {
    nom: 'Pois', semis: ['printemps', 'ete'], jours: 9, vitesse: { printemps: 1, ete: 0.95, automne: 0.6, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.22, semer: 0.12, desherber: 0.08, recolter: 0.24 }, recolte: { legumes: 0.42, graines_plants: 0.085 }, sols: { ...JARDIN, coteau: 0.95 },
    difficulte: 'facile', rang: 2, vivriere: true, engraisse: true, oiseaux: 1.3, soif: 0.4, mots: mots('pois', 'mp'), phrase: 'Faciles, ils supportent le sec et laissent une bonne terre : la récolte d’après donne un dixième de plus.',
  },
  oignons: {
    nom: 'Oignons', semis: ['printemps'], jours: 13, vitesse: { printemps: 1, ete: 1, automne: 0.7, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.25, semer: 0.14, desherber: 0.14, recolter: 0.2 }, recolte: { legumes: 0.5, graines_plants: 0.075 }, sols: { ...JARDIN, humide: 0.7 },
    difficulte: 'demande_du_monde', oiseaux: 0, soif: 0.7, mots: mots('oignons', 'mp', true), phrase: 'Ils donnent du goût aux plats, mais demandent treize jours et beaucoup de désherbage : mieux vaut être plusieurs.',
  },
  herbes: {
    nom: 'Herbes', semis: ['printemps', 'ete'], jours: 9, vitesse: { printemps: 1, ete: 1, automne: 0.6, hiver: 0 }, graines: 0.04,
    heures: { becher: 0.22, semer: 0.12, desherber: 0.12, recolter: 0.2 }, recolte: { legumes: 0.15, graines_plants: 0.06 }, sols: { ...JARDIN, coteau: 1, humide: 0.7 },
    difficulte: 'demande_du_monde', oiseaux: 0, soif: 0.6, mots: mots('herbes', 'fp', true), phrase: 'Persil, thym et sauge : elles nourrissent peu, et servent surtout aux plats d’un cuisinier.',
  },
  ble: { ...CULTURES.ble, difficulte: 'demande_du_monde', oiseaux: 1, soif: 1, mots: mots('blé', 'm'), phrase: 'Le grain du pain blanc : il lui faut de la place, dix-huit jours et un four pour en tirer le meilleur.' },
  seigle: {
    nom: 'Seigle', semis: ['printemps', 'ete'], jours: 16, vitesse: { printemps: 1, ete: 1, automne: 0.8, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.13, semer: 0.07, desherber: 0.02, recolter: 0.16 }, recolte: { ble: 0.22, paille: 0.25, graines_plants: 0.075 }, sols: { plaine: 0.95, coteau: 0.95, humide: 0.7, foret: 0.9, rive: 0.8, ...JAMAIS },
    difficulte: 'demande_du_monde', gel: 0.5, oiseaux: 0.8, soif: 0.4, mots: mots('seigle', 'm'), phrase: 'Il pousse même en terre pauvre et par temps sec, et donne le pain noir : utile dès qu’on est plusieurs à table.',
  },
  orge: {
    nom: 'Orge', semis: ['printemps'], jours: 15, vitesse: { printemps: 1, ete: 1, automne: 0.6, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.14, semer: 0.07, desherber: 0.03, recolter: 0.16 }, recolte: { ble: 0.24, paille: 0.18, graines_plants: 0.075 }, sols: { plaine: 1, coteau: 0.9, humide: 0.5, foret: 0.6, rive: 0.6, ...JAMAIS },
    difficulte: 'demande_du_monde', oiseaux: 1, soif: 0.8, mots: mots('orge', 'f', true), phrase: 'Bonne en bouillie, elle servira surtout à la bière, quand tu auras un brasseur.',
  },
  avoine: {
    nom: 'Avoine', semis: ['printemps'], jours: 14, vitesse: { printemps: 1, ete: 1, automne: 0.7, hiver: 0 }, graines: 0.05,
    heures: { becher: 0.13, semer: 0.07, desherber: 0.02, recolter: 0.15 }, recolte: { ble: 0.18, fourrage: 0.2, paille: 0.1, graines_plants: 0.075 }, sols: { plaine: 1, coteau: 0.9, humide: 0.9, foret: 0.8, rive: 0.6, ...JAMAIS },
    difficulte: 'demande_du_monde', oiseaux: 1, soif: 1.1, mots: mots('avoine', 'f', true), phrase: 'De la bouillie pour toi et du fourrage pour les chevaux : à semer quand tu auras des bêtes.',
  },
  lin: {
    nom: 'Lin', semis: ['printemps'], jours: 14, vitesse: { printemps: 1, ete: 1, automne: 0.5, hiver: 0 }, graines: 0.06,
    // La moisson comprend le rouissage et le filage.
    heures: { becher: 0.2, semer: 0.08, desherber: 0.1, recolter: 0.4 }, recolte: { tissu: 0.06, graines_plants: 0.08 }, sols: { plaine: 1, coteau: 0.6, humide: 1, foret: 0.4, rive: 0.6, ...JAMAIS },
    difficulte: 'demande_un_metier', oiseaux: 0.4, soif: 1.5, mots: mots('lin', 'm'), phrase: 'Il ne se mange pas : il donne du tissu, et il faut un tisserand pour le travailler.',
  },
  vigne: {
    // Vingt-cinq jours de printemps et d'été : mûre aux premiers jours de l'automne.
    nom: 'Vigne', semis: ['printemps', 'ete'], jours: 25, vitesse: { printemps: 1, ete: 1, automne: 0.8, hiver: 0 }, graines: 0.15, vivace: true, herbes: 0.35,
    heures: { becher: 0.25, semer: 0.25, desherber: 0.08, recolter: 0.2, tailler: 0.12 }, recolte: { raisin: 0.4 }, sols: { plaine: 0.8, coteau: 1.2, humide: 0.4, foret: 0.6, rive: 0.6, ...JAMAIS },
    difficulte: 'demande_du_monde', gel: 0.5, oiseaux: 1, soif: 0.4, mots: mots('vigne', 'f'), phrase: 'On la plante pour des années : rien la première, puis du raisin chaque automne. On la taille l’hiver. Elle aime les coteaux.',
  },
};
/** Dans l'ordre où les montrer : du plus simple au plus savant. */
export const ORDRE_CULTURES: readonly IdCulture[] = ['raves', 'pois', 'choux', 'legumes', 'oignons', 'herbes', 'seigle', 'ble', 'avoine', 'orge', 'lin', 'vigne'];
/** Noté pour plus tard : il ne se sème pas, il se plante pour des années. */
export const CULTURES_PLUS_TARD = ['Verger'] as const;
/** La vie d'une vigne (`vigne.ts`). Une campagne va du premier jour de l'hiver au dernier de l'automne. */
export const VIGNE = {
  /** On peut encore tailler les premiers jours du printemps. */
  tailleAuPrintemps: 4,
  /** Pas taillée, elle ne donne que cette part. Elle n'en meurt jamais. */
  sansTaille: 0.6,
  /** Rangs du jardin : qui n'a rien d'autre à faire y va jusqu'à cette distance (m). */
  auRepos: 60,
};
/** Les métiers sans lesquels une culture ne sert à rien. */
/** Bottes de lin à filer moissonnées à la place d'un coupon, quand on a un métier à tisser : un tiers de toile en plus, une fois tissées par un tisserand. */
export const LIN_A_FILER = 4 / 3;
export const METIER_CULTURE = { lin: 'tisserand' } as const;
export const NOMS_SAISONS: Readonly<Record<Saison, string>> = { printemps: 'printemps', ete: 'été', automne: 'automne', hiver: 'hiver' };
/** Ce que rend en plus une culture qui n'est pas la même que la fois d'avant ; et après des pois. Une aide, jamais une obligation. */
export const ALTERNANCE = { autre: 1.05, engraissee: 1.1 };
/** Seul, une même culture au-delà de cette part des légumes semés : on en conseille une autre, pour varier la soupe. */
export const ASSEZ_DE_LA_MEME = 0.6;
/** À plusieurs, jours de vivres assurés avant de conseiller une céréale. */
export const VIVRES_ASSURES = 20;
