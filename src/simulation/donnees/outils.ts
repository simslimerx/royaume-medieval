import { type Metal, NOMS_LEGENDE, OUTILS_LEGENDE, deMetal } from '../../donnees/legendes';
import type { Recette } from '../../donnees/recettes';
import type { GenreTravail } from '../contrat';

/** Les vrais outils (`activerOutils`). Aucune logique ici. Cinq outils, et c'est tout (décision du créateur) ; le reste est objet à part. */

export type IdOutil = 'hache' | 'pelle' | 'faux' | 'pioche' | 'marteau';
export interface FicheOutilVrai {
  nom: string;
  feminin: boolean;
  /** « la hache », « les haches ». */
  le: string;
  les: string;
  /** Ce qu'il fait, en une phrase. */
  sert: string;
}
/** Dans l'ordre où l'on s'en refait un quand plusieurs manquent. */
export const OUTILS_VRAIS: Readonly<Record<IdOutil, FicheOutilVrai>> = {
  hache: { nom: 'Hache', feminin: true, le: 'la hache', les: 'les haches', sert: 'Tout le travail du bois : abattre, scier, tailler, faire les meubles.' },
  marteau: { nom: 'Marteau', feminin: false, le: 'le marteau', les: 'les marteaux', sert: 'Construire : monter les murs, clouer, couvrir, réparer.' },
  pelle: { nom: 'Pelle', feminin: true, le: 'la pelle', les: 'les pelles', sert: 'Creuser la terre : bêcher, fondations, fossés, remblais, souches.' },
  faux: { nom: 'Faux', feminin: true, le: 'la faux', les: 'les faux', sert: 'Les terres : moissonner, faucher, débroussailler, désherber.' },
  pioche: { nom: 'Pioche', feminin: true, le: 'la pioche', les: 'les pioches', sert: 'Creuser la roche : rochers, carrière, mine, pierre à tailler.' },
};
export const IDS_OUTILS = Object.keys(OUTILS_VRAIS) as readonly IdOutil[];

export type IdQualite = 'bois' | 'fer' | 'bronze' | 'acier' | Metal;
export interface FicheQualite {
  /** « Hache de bois ». */
  de: string;
  /** 1 : taillé soi-même, 2 : le standard, 3 : le mieux, 4 : de légende. */
  rang: 1 | 2 | 3 | 4;
  /** Heures d'usage avant d'être tout à fait usé. */
  duree: number;
  /** Vitesse, comparée à l'outil de bois du départ : à la roche, et partout ailleurs. */
  roche: number;
  ailleurs: number;
  /** Réparations qu'il supporte. */
  reparations: number;
}
const FER = { duree: 200, vitesse: 1.15 };
const legende = (m: Metal): FicheQualite => ({ de: deMetal(m), rang: 4, duree: FER.duree * OUTILS_LEGENDE[m].duree, roche: FER.vitesse * OUTILS_LEGENDE[m].roche, ailleurs: FER.vitesse * OUTILS_LEGENDE[m].ailleurs, reparations: 6 });
/**
 * On commence avec des outils de bois : ils vont aussi vite que les trois « outils » d'avant, sinon le débutant passif manque sa seconde récolte
 * (mesuré : à 0,9 déjà, il finit l'année avec 6 jours de vivres au lieu de 51). C'est donc le fer qui va plus vite. Mithril et runite : les
 * chiffres de `donnees/legendes.ts`, qui se comparent au fer, éteints avec eux.
 */
export const QUALITES: Readonly<Record<IdQualite, FicheQualite>> = {
  bois: { de: 'de bois', rang: 1, duree: 100, roche: 1, ailleurs: 1, reparations: 2 },
  fer: { de: 'de fer', rang: 2, duree: FER.duree, roche: FER.vitesse, ailleurs: FER.vitesse, reparations: 3 },
  bronze: { de: 'de bronze', rang: 3, duree: 400, roche: 1.25, ailleurs: 1.25, reparations: 4 },
  acier: { de: 'd’acier', rang: 3, duree: 400, roche: 1.25, ailleurs: 1.25, reparations: 4 },
  mithril: legende('mithril'),
  runite: legende('runite'),
};
export const NOM_QUALITE: Readonly<Record<IdQualite, string>> = { bois: 'Bois', fer: 'Fer', bronze: 'Bronze', acier: 'Acier', ...NOMS_LEGENDE };
/** Le mieux d'avant les légendes. L'acier tient le tranchant ; le bronze ne rouille pas dans la terre et ne fait pas d'éclat sous le coup. */
export const MIEUX: Readonly<Record<IdOutil, 'bronze' | 'acier'>> = { hache: 'acier', faux: 'acier', pioche: 'acier', pelle: 'bronze', marteau: 'bronze' };

/** Façon d'un outil. Le bois se taille seul ; tout le reste demande un forgeron et un feu. Le fer coûte ce que coûte la ressource `outils`. */
export const FACONS: Readonly<Record<IdQualite, Recette>> = {
  bois: { materiaux: { bois: 2 }, jours: 0.4, metier: 'paysan' },
  fer: { materiaux: { bois: 1, fer: 1, charbon: 1 }, jours: 0.5, metier: 'forgeron' },
  bronze: { materiaux: { bois: 1, bronze: 1, charbon: 1 }, jours: 0.75, metier: 'forgeron' },
  acier: { materiaux: { bois: 1, acier: 1, charbon: 1 }, jours: 0.75, metier: 'forgeron' },
  mithril: OUTILS_LEGENDE.mithril.recette,
  runite: OUTILS_LEGENDE.runite.recette,
};
export const COMMANDES_OUTILS_MAX = 5;

/** Affûter, remmancher. */
export const REPARER_OUTIL = {
  /** Au-delà de cette part d'usure, on le répare ; et l'on prévient s'il ne se répare plus. */
  seuil: 0.8,
  /** Heures : à la meule à affûter, et sans elle, à la pierre à main. Cela ne coûte aucune matière. */
  meule: 0.5,
  heures: 1,
  /** Part de sa vie rendue par n'importe qui ; un forgeron le remet à neuf. */
  rendu: 0.5,
};
/** Objet du dehors où l'on affûte. Sa recette : `RECETTES_OBJETS`. */
export const MEULE_AFFUTER = 'meule_affuter';
/** La roche use tant de fois plus vite ; les métaux de légende n'en souffrent pas. */
export const USURE_PIOCHE = 2;

/** Pour chaque travail, l'outil. `requis` : on ne s'y met pas sans lui, et il s'use. Sinon on le prend s'il est libre, sans l'user : cela ne se voit qu'au dessin. */
export interface OutilDuGeste {
  outil: IdOutil;
  requis: boolean;
  /** Dans la roche : `QUALITES[…].roche` et `USURE_PIOCHE`. */
  roche?: true;
}
const requis = (outil: IdOutil): OutilDuGeste => ({ outil, requis: true });
const aide = (outil: IdOutil): OutilDuGeste => ({ outil, requis: false });
/** Un travail absent se fait à mains nues. `batir` dépend de l'étape : voir `outilDuTravail`. */
export const OUTIL_DU_GESTE: Readonly<Partial<Record<GenreTravail, OutilDuGeste>>> = {
  abattre: requis('hache'), scier: requis('hache'),
  arracher_souche: requis('pelle'), creuser_terre: requis('pelle'), remblayer: requis('pelle'), becher: requis('pelle'),
  debroussailler: requis('faux'), recolter: requis('faux'), desherber: aide('faux'),
  enlever_rocher: { ...requis('pioche'), roche: true }, creuser: { ...requis('pioche'), roche: true }, tailler: { ...requis('pioche'), roche: true }, prospecter: { ...requis('pioche'), roche: true }, deplacer_rocher: requis('pioche'),
  batir: requis('marteau'), forger: requis('marteau'), reparer: aide('marteau'), afficher: aide('marteau'), forger_outil: aide('marteau'), entretenir_outil: aide('marteau'), fabriquer_outil: aide('hache'),
};
/** Un travail nouveau qui veut un outil sans dire lequel : la terre se creuse et se remblaie à la pelle. */
export const OUTIL_ORDINAIRE: OutilDuGeste = requis('pelle');

/** Objets à part : ni râtelier, ni qualité. `morceau` : le réglage qui les tient. */
export const OBJETS_A_PART = {
  ligne_peche: { nom: 'Ligne de pêche', sert: 'Pêcher au bord de l’eau.', morceau: 'peche', facon: 'Il la fait lui-même : une branche et un brin d’osier.' },
  collet: { nom: 'Collet', sert: 'Prendre lapins et lièvres.', morceau: 'peche', facon: 'Il en fait deux avec un fagot d’osier.' },
  seau: { nom: 'Seau', sert: 'Arroser les champs.', morceau: 'cuisine', facon: 'Il est dans ton baluchon et ne s’use pas.' },
  araire: { nom: 'Araire', sert: 'Labourer avec l’âne ou le cheval.', morceau: 'plus_tard', facon: 'Du bois, et un soc de fer.', recette: { materiaux: { bois: 6, fer: 1 }, jours: 2, metier: 'charpentier' } },
  selle: { nom: 'Selle', sert: 'Monter à cheval, ou bâter l’âne.', morceau: 'plus_tard', facon: 'Du cuir et du bois.', recette: { materiaux: { cuir: 3, bois: 1 }, jours: 2, metier: 'tanneur' } },
  harnais: { nom: 'Harnais', sert: 'Atteler l’âne ou le cheval à la charrette ou à l’araire.', morceau: 'plus_tard', facon: 'Du cuir et un peu de fer.', recette: { materiaux: { cuir: 2, fer: 1 }, jours: 1.5, metier: 'tanneur' } },
} as const satisfies Record<string, { nom: string; sert: string; morceau: 'peche' | 'cuisine' | 'plus_tard'; facon: string; recette?: Recette }>;
export type IdObjetAPart = keyof typeof OBJETS_A_PART;
