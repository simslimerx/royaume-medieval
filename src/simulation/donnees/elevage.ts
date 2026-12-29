import type { Saison, Sol } from '../../carte/contrat';
import type { IdRessource } from '../../donnees/ressources';
import type { Contenu } from '../contrat';

/**
 * L'élevage (`activerElevage`) : les bêtes, l'enclos, le renard et le pré à foin. Aucune logique ici.
 * Les volailles dorment au poulailler ; les troupeaux (moutons, chèvres, cochons, vaches), dans une étable : une pièce couverte où l'on a posé un râtelier.
 */
export type EspeceElevage = 'poule' | 'oie' | 'mouton' | 'chevre' | 'cochon' | 'vache';
/** Où elles dorment : l'objet tout fait, ou un bâtiment dessiné par le joueur (`mangeoire` dedans). */
export type AbriElevage = 'poulailler' | 'etable';

export interface FicheElevage {
  /** Présente dans le jeu. Absente : la table est prête, rien ne la montre. */
  allumee?: true;
  /** « poule », « poules » ; le petit : « poussin », « poussins ». */
  nom: string;
  noms: string;
  petit: string;
  petits: string;
  feminin: boolean;
  /** Chez le marchand, en pièces ; un petit, s'il en vend. */
  prix: number;
  prixPetit?: number;
  /** Mètres carrés d'enclos ; un petit en prend la moitié. */
  prairie: number;
  abri: AbriElevage;
  /** Places dans un poulailler, ou mètres carrés d'étable. */
  place: number;
  /** Par jour : gerbes de grain, bottes d'herbe. */
  grain: number;
  herbe: number;
  /** Bottes pour un hiver. */
  hiver: number;
  /** Minutes de soins par jour. */
  soins: number;
  /** Ce qu'elle donne chaque jour, vivante, selon la saison. */
  parJour?: { readonly ressource: IdRessource; readonly quantite: Readonly<Record<Saison, number>> };
  /** Ce qu'elle donne une fois par an, au début de cette saison : la mue de l'oie. `heures` : il faut le lui prendre, bête par bête (la tonte, `TONTE`). */
  parAn?: { readonly ressource: IdRessource; readonly quantite: number; readonly saison: Saison; readonly heures?: number };
  /** Heures chez le boucher. Absent : une volaille, c'est fait en passant. */
  decoupe?: number;
  /** Charges de fumier par jour. */
  fumier?: number;
  /** Ce qu'on en tire à la fin. */
  boucherie: Contenu;
  /** Au printemps : un petit pour tant d'adultes, jamais plus de `max` par mère et père. */
  naissance: { readonly pour: number; readonly jours: number; readonly parCouple?: number };
}
const jamais: Readonly<Record<Saison, number>> = { printemps: 0, ete: 0, automne: 0, hiver: 0 };

export const ELEVAGE: Readonly<Record<EspeceElevage, FicheElevage>> = {
  poule: {
    allumee: true, nom: 'poule', noms: 'poules', petit: 'poussin', petits: 'poussins', feminin: true, prix: 12, prairie: 4, abri: 'poulailler', place: 1, grain: 0.03, herbe: 0, hiver: 0, soins: 2,
    parJour: { ressource: 'oeufs', quantite: { printemps: 0.6, ete: 0.6, automne: 0.4, hiver: 0.15 } }, boucherie: { viande: 0.25, plumes: 0.05 }, naissance: { pour: 2, jours: 12 },
  },
  oie: {
    allumee: true, nom: 'oie', noms: 'oies', petit: 'oison', petits: 'oisons', feminin: true, prix: 25, prairie: 5, abri: 'poulailler', place: 1, grain: 0.03, herbe: 0.1, hiver: 1, soins: 2,
    parJour: { ressource: 'oeufs', quantite: { ...jamais, printemps: 0.5 } }, parAn: { ressource: 'plumes', quantite: 1, saison: 'ete' }, boucherie: { viande: 0.75, plumes: 0.5 }, naissance: { pour: 2, jours: 12 },
  },
  mouton: {
    allumee: true, nom: 'mouton', noms: 'moutons', petit: 'agneau', petits: 'agneaux', feminin: false, prix: 40, prairie: 20, abri: 'etable', place: 1.5, grain: 0, herbe: 0.4, hiver: 6, soins: 5,
    parAn: { ressource: 'laine', quantite: 2, saison: 'printemps', heures: 0.5 }, decoupe: 1.5, fumier: 0.05, boucherie: { viande: 2, peaux: 1, suif: 1 }, naissance: { pour: 2, jours: 24 },
  },
  chevre: {
    allumee: true, nom: 'chèvre', noms: 'chèvres', petit: 'chevreau', petits: 'chevreaux', feminin: true, prix: 50, prairie: 20, abri: 'etable', place: 1.5, grain: 0, herbe: 0.4, hiver: 6, soins: 12,
    parJour: { ressource: 'lait', quantite: { printemps: 0.3, ete: 0.3, automne: 0.3, hiver: 0 } }, decoupe: 1.5, fumier: 0.05, boucherie: { viande: 1.5, peaux: 1, suif: 0.5 }, naissance: { pour: 2, jours: 24 },
  },
  cochon: {
    allumee: true, nom: 'cochon', noms: 'cochons', petit: 'porcelet', petits: 'porcelets', feminin: false, prix: 45, prixPetit: 15, prairie: 15, abri: 'etable', place: 1.5, grain: 0, herbe: 0.3, hiver: 4, soins: 7,
    decoupe: 3, fumier: 0.05, boucherie: { viande: 4, peaux: 1, suif: 2 }, naissance: { pour: 2, jours: 36, parCouple: 4 },
  },
  vache: {
    allumee: true, nom: 'vache', noms: 'vaches', petit: 'veau', petits: 'veaux', feminin: true, prix: 240, prairie: 100, abri: 'etable', place: 4, grain: 0, herbe: 2, hiver: 28, soins: 45,
    parJour: { ressource: 'lait', quantite: { printemps: 1, ete: 1, automne: 1, hiver: 0.4 } }, decoupe: 5, fumier: 0.3, boucherie: { viande: 10, peaux: 3, suif: 3 }, naissance: { pour: 3, jours: 48 },
  },
};
export const ESPECES = Object.keys(ELEVAGE) as readonly EspeceElevage[];
/** Celles qui dorment au poulailler, et celles qui dorment à l'étable. */
export const VOLAILLES = ESPECES.filter((e) => ELEVAGE[e].allumee && ELEVAGE[e].abri === 'poulailler');
export const BETAIL = ESPECES.filter((e) => ELEVAGE[e].allumee && ELEVAGE[e].abri === 'etable');

export const ENCLOS = {
  /** Mètres carrés : au moins, et jusqu'où l'on cherche la clôture. */
  min: 9,
  max: 2500,
  /** Côté des cases qui le mesurent (m). */
  pas: 0.5,
  /** La clôture ouverte, les bêtes restent à tant de mètres de leur abri. */
  autour: 5,
  /** Elles mangent dans les réserves et les tas à tant de mètres de l'enclos. */
  longe: 12,
} as const;
export const POULAILLER = { type: 'poulailler', places: 8 } as const;
/** `garde` : ce que l'on y met d'avance, par sorte de nourriture. */
export const MANGEOIRE = { type: 'mangeoire', garde: { ble: 3, fourrage: 6 }, reste: 1, /** On laisse au moins tant de gerbes aux gens. */ auxGens: 2 } as const;
/** Le râtelier à foin fait d'une pièce couverte une étable. `touche` : la maison tient à l'enclos si l'un de ses murs en est à moins de tant de mètres. */
export const ETABLE = { ratelier: 'ratelier_foin', touche: 1 } as const;
/** On tond du huitième jour du printemps à la fin de l'automne ; tant de jours après, la toison a repoussé à moitié, puis toute. */
export const TONTE = { des: 7, mi: 14, pleine: 28 } as const;
/** Le tas de l'étable : ce qu'il garde, ce qu'une charge couvre (m²), les heures pour l'épandre, ce que la récolte suivante gagne, et jusqu'où l'on va le chercher (m). */
export const FUMIER = { max: 60, couvre: 25, heures: 0.4, recolte: 1.15, loin: 200 } as const;
/** Un cochon se nourrit seul en forêt, à l'automne : il y a des glands. */
export const GLANDEE: Saison = 'automne';
/** L'herbe de l'enclos : bottes par mètre carré et par jour, et ce qui tient debout. */
export const PATURE = { parJour: { printemps: 0.03, ete: 0.024, automne: 0.018, hiver: 0 } satisfies Record<Saison, number>, plein: 0.3, sec: 1 / 3 } as const;

export const SOINS_ELEVAGE = {
  /** Heure à partir de laquelle on s'en occupe, chaque jour. */
  des: 6,
  /** Le ventre, par heure : ce qui le creuse quand il n'y a rien, ce qui le remplit. À 1, la bête s'affaiblit. */
  creuse: 1 / 48,
  remplit: 0.12,
  /** Ni grain ni foin, mais de quoi picorer dehors : elle vit, et donne la moitié. */
  picore: 0.5,
  /** L'état, 0..1, par jour : affamée, dehors par grand froid, et quand tout va bien. Les nombres de l'âne. */
  perte: { faim: 0.12, froid: 0.06 },
  reprise: 0.12,
  plancher: 0.15,
  /** En dessous : elle donne la moitié, puis plus rien et tombe malade. Tant d'heures au chaud et nourrie la guérissent. */
  las: 0.6,
  malade: 0.3,
  guerison: 96,
  gueri: 0.5,
  /** Œufs qui attendent dans les nids : tant de jours de ponte, au moins tant d'œufs. Au-delà, elles couvent et ne pondent plus. */
  attente: { jours: 3, min: 6 },
  /** « S'en occupe » veut dire : il y a moins de tant d'heures. */
  suivi: 48,
} as const;
/** Au printemps, du matin de ce jour au soir de l'autre. `pleines` : du jour de l'hiver où les mères d'un troupeau portent leurs petits, jusqu'aux naissances. */
export const NAISSANCES = { jours: [3, 10] as const, heure: 8, pleines: 3 } as const;
/** On ne descend jamais plus bas de soi-même : une femelle et un mâle. */
export const COUPLE = 2;
/** Les bêtes en trop : ce que le marchand en donne, et le jour d'hiver où l'on n'en garde que le nombre voulu. */
export const SURNOMBRE = { part: 0.5, jourHiver: 1, /** Un départ s'annonce la veille, jusqu'à cette heure-là : passé elle, ce sera pour une autre fois. */ annonce: 20 } as const;
/** Celles qui partent, d'un troupeau : les jeunes mâles nés ici d'abord, puis les plus vieilles. */
export const PARTANTES: Readonly<Partial<Record<EspeceElevage, { readonly jeune: readonly [string, string]; readonly vieille: readonly [string, string] }>>> = {
  mouton: { jeune: ['jeune bélier', 'jeunes béliers'], vieille: ['vieille brebis', 'vieilles brebis'] }, chevre: { jeune: ['jeune bouc', 'jeunes boucs'], vieille: ['vieille chèvre', 'vieilles chèvres'] },
  cochon: { jeune: ['jeune cochon mâle', 'jeunes cochons mâles'], vieille: ['vieille truie', 'vieilles truies'] }, vache: { jeune: ['jeune taureau', 'jeunes taureaux'], vieille: ['vieille vache', 'vieilles vaches'] },
};
/** Ce que le marchand a dans ses cages à chaque passage. */
export const CAGES: Readonly<Partial<Record<EspeceElevage, number>>> = { poule: 8, oie: 4, mouton: 6, chevre: 4, cochon: 4, vache: 2 };

/** Bêtes que l'on dessine au plus, par enclos : chacune cherche sa place parmi les autres, et au-delà le téléphone peine. Les règles les comptent toutes. */
export const MONTREES = { volailles: 70, troupeaux: 120 } as const;

export const RENARD = {
  /** Une chance par saison qu'il rôde, et la nuit de son passage (jours de la saison). */
  chance: 0.7,
  jours: [4, 9] as const,
  heure: 2,
  /** Ses traces se voient tant de jours avant ; les oies l'entendent un jour plus tôt. */
  traces: 2,
  oies: 1,
  /** Un chien à moins de tant de mètres le tient au loin. */
  chien: 40,
} as const;

/** Le pré que l'on garde en foin (`Pre`). */
export const PRE = {
  min: 4,
  max: 400,
  /** Bottes par mètre carré et par coupe, sur la meilleure herbe. */
  botte: 0.2,
  sols: { plaine: 1, coteau: 0.9, humide: 1, rive: 0.8, foret: 0.3, montagne: 0, eau: 0 } satisfies Record<Sol, number>,
  /** Heures par mètre carré : 0,12 en tout. */
  heures: { faucher: 0.09, botteler: 0.03 },
  /** Heures au soleil avant de le rentrer. */
  secher: 48,
  /** Coupes par an. */
  coupes: 2,
  /** Part de la hauteur qui repousse en un jour ; à 1, il est à faucher. */
  pousse: { printemps: 1 / 13, ete: 1 / 12, automne: 1 / 30, hiver: 0 } satisfies Record<Saison, number>,
  /** Hauteur de l'herbe le jour où l'on trace le pré, et après l'hiver. */
  depart: { printemps: 0.3, ete: 0.8, automne: 0.4, hiver: 0.1 } satisfies Record<Saison, number>,
  hiver: 0.1,
} as const;
/** On prévient que l'hiver demande du foin ou du grain à partir de ce jour de l'année. */
export const AVANT_HIVER = 24;
/** Une nouvelle (naissance, renard, vente) se dit pendant tant d'heures. */
export const NOUVELLE = 24;

/**
 * Les ruches : une récolte par an, à la fin de l'été, s'il y a des fleurs tout près. Elles sont des objets du dehors que l'on pose depuis longtemps : rien d'autre à bâtir.
 * `main` : ce qu'en tire un apiculteur ; `sans` : n'importe qui d'autre.
 */
export interface FicheRuche { readonly heures: number; readonly main: Contenu; readonly sans: Contenu }
const PETITE_RUCHE: FicheRuche = { heures: 1, main: { cire: 1, miel: 2 }, sans: { cire: 0.7, miel: 1.5 } };
export const RUCHES: Readonly<Record<string, FicheRuche>> = { ruche_paille: PETITE_RUCHE, ruche_tronc: PETITE_RUCHE, rucher_planches: { heures: 2, main: { cire: 4, miel: 8 }, sans: { cire: 3, miel: 6 } } };
export const RUCHER = {
  /** Elle se récolte de ce jour de l'été à la fin de l'automne. */
  des: 10,
  /** Des fleurs à moins de tant de mètres. */
  fleurs: 30,
  /** Jours avant qu'une ruche neuve ait de quoi donner. */
  neuve: 12,
} as const;
/** Ce que les abeilles visitent : les plantes fleuries que l'on pose, celles que l'on trace, et les cultures en fleur. */
export const FLEURS: ReadonlySet<string> = new Set(['marguerites', 'coquelicots', 'massif_fleurs', 'roses', 'lavande', 'tulipes', 'tournesols', 'bac_fleurs', 'bordure_fleurs', 'pommier', 'cerisier']);
