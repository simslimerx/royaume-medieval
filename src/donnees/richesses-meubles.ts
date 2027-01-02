import { LANTERNES } from '../simulation/donnees/lanternes';
import type { IdFinition } from './finitions';
import type { CategorieMeuble, CapaciteReserve, EffetMeuble, FicheMeuble } from './meubles';
import type { RecetteMeuble } from './recettes';
import type { IdRessource } from './ressources';

/**
 * Les sept meubles neufs de la mise à jour des maisons, en quatre richesses chacun, et les quatre présentoirs. Aucune logique ici.
 * CHAQUE RICHESSE EST UNE FICHE : prix, niveau, place, repos, vente, réserve et saisie se lisent partout d'après la sorte du meuble, et aucune ne peut donc se perdre en route.
 * Une richesse de plus demande un meuble NEUF : aucune de ces fiches ne s'améliore sur place.
 */
export const RICHESSES = ['simple', 'bon', 'beau', 'superbe'] as const;
export type Richesse = 0 | 1 | 2 | 3;
/** Choix du créateur, 2 janvier. `fois` : prix et temps, par rapport au simple ; `mieux` : repos, place ou chaleur en plus. */
export const FOIS = [1, 2, 4, 8] as const;
export const MIEUX = [0, 0.05, 0.1, 0.15] as const;
/** « Il embellit la pièce » : prestige du domaine. */
const PRESTIGE = [0, 0.01, 0.02, 0.03] as const;

export const FAMILLES_RICHES = ['lits_superposes', 'malle_basse', 'banc_coffre', 'poele', 'paravent', 'panier_chat', 'poulie'] as const;
export type FamilleRiche = (typeof FAMILLES_RICHES)[number];
type Rang = 'bon' | 'beau' | 'superbe';
export type IdMeubleRiche = FamilleRiche | `${FamilleRiche}_${Rang}`;
/** Les lanternes d'une meilleure qualité : même façon. La lanterne d'avant est la simple, et rien n'y change. */
export type IdLanterneRiche = `lanterne_${Rang}`;
type Famille = FamilleRiche | 'lanterne';
/** Le niveau demandé à chaque richesse (« tous différents pour les sept meubles »). */
export const NIVEAUX_RICHES: Readonly<Record<FamilleRiche, readonly [number, number, number, number]>> = {
  panier_chat: [3, 6, 10, 14], lits_superposes: [4, 7, 11, 15], malle_basse: [5, 8, 12, 16], banc_coffre: [6, 9, 13, 17], poulie: [7, 10, 14, 18], paravent: [8, 11, 15, 19], poele: [9, 12, 16, 20],
};
export const idRiche = (f: FamilleRiche, r: Richesse): IdMeubleRiche => (r ? `${f}_${RICHESSES[r] as 'bon' | 'beau' | 'superbe'}` : f);
const SORTES: ReadonlyMap<string, { famille: FamilleRiche; richesse: Richesse }> = new Map(FAMILLES_RICHES.flatMap((famille) => ([0, 1, 2, 3] as const).map((richesse) => [idRiche(famille, richesse), { famille, richesse }] as const)));
const LANTERNES_RICHES: ReadonlyMap<string, Richesse> = new Map([['lanterne_bon', 1], ['lanterne_beau', 2], ['lanterne_superbe', 3]]);
export const estUneLanterne = (type: string | undefined): boolean => type === 'lanterne' || LANTERNES_RICHES.has(type ?? '');
/** De quel meuble neuf il s'agit, et de quelle richesse ; absent : ce n'en est pas un. */
export const sorteRiche = (type: string | undefined): { famille: Famille; richesse: Richesse } | undefined => { const l = LANTERNES_RICHES.get(type ?? ''); return l ? { famille: 'lanterne', richesse: l } : SORTES.get(type ?? ''); };
/** Les quatre richesses d'un même meuble sont une seule sorte, pour ce qui compte les sortes ; les autres meubles, eux-mêmes. */
export const familleDe = (type: string): string => sorteRiche(type)?.famille ?? type;

interface Base {
  nom: readonly [string, string, string, string];
  categorie: CategorieMeuble;
  l: number;
  h: number;
  hauteur: number;
  contreMur?: true;
  suspendu?: true;
  utilite: string;
  dit: readonly [string, string, string, string];
  capacite?: CapaciteReserve;
  eclairage?: { rayon: number; intensite: number };
  chauffe?: true;
  recette: RecetteMeuble;
}
const HABITS: readonly IdRessource[] = ['tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons'];
const BASES: Readonly<Record<FamilleRiche, Base>> = {
  lits_superposes: {
    nom: ['Lits superposés', 'Bons lits superposés', 'Beaux lits superposés', 'Superbes lits superposés'], categorie: 'lit', l: 1.35, h: 2.12, hauteur: 1.7,
    utilite: 'Deux personnes dorment dans la place d’un seul lit.', dit: ['Planches brutes, paille et couvertures de bure', 'Bois ciré, vrais draps et couvertures de laine', 'Poteaux tournés, courtepointes à carreaux et laiton', 'Bois précieux, velours galonné d’or et fleurons dorés'],
    recette: { materiaux: { planches: 16, paille: 10, tissu: 2 }, jours: 3, metier: 'menuisier' },
  },
  malle_basse: {
    nom: ['Malle basse', 'Bonne malle basse', 'Belle malle basse', 'Malle basse superbe'], categorie: 'rangement', l: 1.5, h: 0.66, hauteur: 0.45,
    utilite: 'Garde les habits et les étoffes. Assez basse pour aller sous la pente du toit.', dit: ['Planches brutes, poignées de corde', 'Bois ciré et trois bandes de fer', 'Gainée de cuir, cloutée de laiton', 'Marqueterie, coins d’or et serrure ornée d’un rubis'],
    capacite: { quantite: 40, ressources: HABITS }, recette: { materiaux: { planches: 9, fer: 1 }, jours: 1.75, metier: 'menuisier' },
  },
  banc_coffre: {
    nom: ['Banc-coffre', 'Bon banc-coffre', 'Beau banc-coffre', 'Banc-coffre superbe'], categorie: 'siege', l: 1.84, h: 0.7, hauteur: 0.9,
    utilite: 'On s’assoit dessus, on range dedans : des habits et des étoffes.', dit: ['Des planches brutes et une corde pour lever le siège', 'Bois ciré, accoudoirs et coussins de laine', 'Dossier sculpté, velours capitonné et laiton', 'Marqueterie, velours galonné d’or et glands'],
    capacite: { quantite: 20, ressources: HABITS }, recette: { materiaux: { planches: 10, fer: 1 }, jours: 2, metier: 'menuisier' },
  },
  poele: {
    nom: ['Poêle', 'Bon poêle', 'Beau poêle', 'Poêle superbe'], categorie: 'cuisson', l: 1.62, h: 1.66, hauteur: 1.5,
    utilite: 'Chauffe tout un étage avec moitié moins de bois. On n’y cuisine pas.', dit: ['En brique et en terre, sur une dalle de pierre', 'Carreaux vernis verts, tout unis', 'Faïence bleue et blanche, peinte à la main', 'Faïence de couleurs, moulure dorée et dalle de marbre'],
    eclairage: { rayon: 3.4, intensite: 1 }, chauffe: true, recette: { materiaux: { briques: 20, argile: 6, pierre: 3, fer: 1 }, jours: 3.5, metier: 'macon' },
  },
  paravent: {
    nom: ['Paravent', 'Bon paravent', 'Beau paravent', 'Paravent superbe'], categorie: 'decor', l: 2.4, h: 0.5, hauteur: 1.7,
    utilite: 'Sépare une chambre en deux et arrête la lumière, comme un mur.', dit: ['Un cadre de bois brut et de la toile de jute', 'Bois ciré et toile de lin', 'Toile verte brodée et charnières de laiton', 'Laque noire, soie rouge et or'],
    recette: { materiaux: { planches: 5, tissu: 3, fer: 1 }, jours: 1.5, metier: 'menuisier' },
  },
  panier_chat: {
    nom: ['Panier du chat', 'Bon panier du chat', 'Beau panier du chat', 'Panier du chat superbe'], categorie: 'decor', l: 0.84, h: 0.7, hauteur: 0.3,
    utilite: 'Le chat y dort, et les souris restent loin du grain de la maison.', dit: ['Une caissette et un peu de paille', 'Un panier d’osier garni de paille', 'Osier fin et coussin de laine', 'Bois doré, velours et glands : un vrai trône'],
    recette: { materiaux: { osier: 4, paille: 2 }, jours: 0.6, metier: 'vannier' },
  },
  poulie: {
    nom: ['Poulie', 'Bonne poulie', 'Belle poulie', 'Poulie superbe'], categorie: 'decor', l: 1.4, h: 1.6, hauteur: 2.4, contreMur: true, suspendu: true,
    utilite: 'S’accroche dehors, à un mur : elle monte les grosses charges au grenier.', dit: ['Deux bras, une roue et une corde tirée à la main', 'Un treuil et sa manivelle : c’est moins dur', 'Chêne, ferrures et corde de réserve', 'Chêne sombre, ferrures de laiton : la plus solide'],
    recette: { materiaux: { planches: 6, bois: 4, fer: 2 }, jours: 2, metier: 'charpentier' },
  },
};
/** L'ancien niveau des fiches, de 1 à 9 : le métier qu'il faut, et ce qui est « beau ». Le vrai niveau demandé est celui de `NIVEAUX_RICHES`. */
const DE_FICHE = [3, 4, 5, 6] as const;
const FINITIONS_RICHES: readonly (IdFinition | undefined)[] = [undefined, undefined, 'cire', 'sculpte'];
type Fiche = Omit<FicheMeuble, 'id' | 'contreMur' | 'lumiere'> & { contreMur?: boolean; lumiere?: boolean };

function ficheRiche(f: FamilleRiche, r: Richesse): Fiche {
  const b = BASES[f];
  const effets: EffetMeuble[] = [...(b.chauffe && r ? [{ genre: 'chaleur' as const, valeur: MIEUX[r] }] : []), ...(r ? [{ genre: 'prestige' as const, valeur: PRESTIGE[r] }] : [])];
  const finition = FINITIONS_RICHES[r];
  return {
    nom: b.nom[r], categorie: b.categorie, niveau: DE_FICHE[r], ...(finition && { finition }), l: b.l, h: b.h, hauteur: b.hauteur, modeles: [b.dit[r]], finitionVisible: false, utilite: b.utilite,
    ...(b.contreMur && { contreMur: true }), ...(b.suspendu && { suspendu: true }), ...(b.eclairage && { lumiere: true, eclairage: b.eclairage }),
    ...(b.capacite && { capacite: { ...b.capacite, quantite: Math.round(b.capacite.quantite * (1 + MIEUX[r])) } }), ...(effets.length && { effets }),
  };
}
const multiplier = ({ materiaux, jours, metier }: RecetteMeuble, r: Richesse): RecetteMeuble => ({ materiaux: Object.fromEntries(Object.entries(materiaux).map(([k, q]) => [k, q * FOIS[r]])), jours: jours * FOIS[r], metier });
const recetteRiche = (f: FamilleRiche, r: Richesse): RecetteMeuble => multiplier(BASES[f].recette, r);
const toutes = <T>(dire: (f: FamilleRiche, r: Richesse) => T): Record<IdMeubleRiche, T> => Object.fromEntries([...SORTES].map(([id, { famille, richesse }]) => [id, dire(famille, richesse)])) as Record<IdMeubleRiche, T>;
export const MEUBLES_RICHES = toutes(ficheRiche);

// ───────────── Les lanternes ─────────────

const NOMS_LANTERNES = ['', 'Bonne lanterne', 'Belle lanterne', 'Lanterne superbe'] as const;
/** PROPOSÉ : le même écart que les sept meubles, à partir du niveau 8 de la simple. */
const NIVEAUX_LANTERNES = [8, 11, 15, 19] as const;
const lanternes = <T>(dire: (r: Richesse) => T): Record<IdLanterneRiche, T> => Object.fromEntries([...LANTERNES_RICHES].map(([id, r]) => [id, dire(r)])) as Record<IdLanterneRiche, T>;
export const MEUBLES_LANTERNES = lanternes((r): Fiche => {
  const finition = FINITIONS_RICHES[r];
  return {
    nom: NOMS_LANTERNES[r], categorie: 'lumiere', niveau: DE_FICHE[r], ...(finition && { finition }), l: 0.3 + 0.02 * r, h: 0.3 + 0.02 * r, hauteur: 0.35, modeles: ['Carrée', 'Octogonale'], finitionVisible: false,
    lumiere: true, eclairage: { rayon: Math.round((300 * LANTERNES[r]!.portee) / LANTERNES[0]!.portee) / 100, intensite: 0.9 },
    utilite: 'Éclaire la maison et le jardin ; au sous-sol, on la prend avec soi. Vide, on y remet une bougie.', ...(r && { effets: [{ genre: 'prestige', valeur: PRESTIGE[r] }] }),
  };
});
/** La recette de la simple (`RECETTES_MEUBLES.lanterne`), deux, quatre et huit fois. */
const LANTERNE_SIMPLE: RecetteMeuble = { materiaux: { fer: 1, verre: 1, bougies: 1 }, jours: 0.75, metier: 'forgeron' };

// ───────────── Les présentoirs ─────────────

const BIJOUX: readonly IdRessource[] = ['bijoux_anneau_cuivre', 'bijoux_bracelet_cuivre', 'bijoux_argent', 'bijoux_bracelet_argent', 'bijoux_anneau_or', 'bijoux_collier_argent', 'bijoux', 'bijoux_bracelet_or', 'bijoux_diademe_lapis', 'bijoux_emeraude', 'bijoux_collier_lapis', 'bijoux_bracelet_emeraude', 'bijoux_diamant', 'bijoux_couronne'];
/** Ils reçoivent ce qui existe déjà. Les armes et les armures attendent le chapitre des commerçants. */
export const PRESENTOIRS = {
  presentoir_outils: { nom: 'Comptoir à outils', categorie: 'reserve', niveau: 3, l: 2.1, h: 1.04, hauteur: 0.95, modeles: ['Panneau en pente et bac'], finitionVisible: false, capacite: { quantite: 12, ressources: ['outils'] }, utilite: 'Douze outils couchés, bien en vue : les grands au fond, les petits devant.' },
  presentoir_armurier: { nom: 'Armurier', categorie: 'reserve', niveau: 4, l: 2.1, h: 0.86, hauteur: 1.7, modeles: ['Trois mannequins sur leur estrade'], finitionVisible: false, capacite: { quantite: 12, ressources: [...HABITS.filter((r) => r !== 'tissu'), ...BIJOUX] }, utilite: 'Trois mannequins pour montrer douze habits, manteaux, chapeaux et bijoux. Les armures viendront plus tard.' },
  presentoir_table: { nom: 'Table de présentation', categorie: 'reserve', niveau: 3, l: 2, h: 1.04, hauteur: 0.8, modeles: ['Chêne et laiton'], finitionVisible: false, capacite: { quantite: 10, ressources: ['tissu', 'oeufs', ...BIJOUX], groupes: ['nourriture'] }, utilite: 'Dix choses posées à plat : des vivres, des étoffes, des bijoux.' },
  presentoir_ratelier: { nom: 'Râtelier double', categorie: 'reserve', niveau: 4, l: 2.16, h: 0.72, hauteur: 1.1, modeles: ['Poutre de chêne'], finitionVisible: false, capacite: { quantite: 16, ressources: ['outils'] }, utilite: 'Seize outils debout, huit de chaque côté de la poutre.' },
} as const satisfies Readonly<Record<string, Fiche>>;
export type IdPresentoir = keyof typeof PRESENTOIRS;
/** PROPOSÉ : le créateur n'a pas dit de niveau pour les présentoirs. */
const NIVEAUX_PRESENTOIRS: Readonly<Record<IdPresentoir, number>> = { presentoir_outils: 8, presentoir_table: 9, presentoir_ratelier: 12, presentoir_armurier: 13 };

export const RECETTES_RICHES: Readonly<Record<string, RecetteMeuble>> = {
  ...toutes(recetteRiche), ...lanternes((r) => multiplier(LANTERNE_SIMPLE, r)),
  presentoir_outils: { materiaux: { planches: 14, clous: 3, fer: 1 }, jours: 2.5, metier: 'menuisier' },
  presentoir_armurier: { materiaux: { planches: 18, clous: 4, tissu: 3, fer: 2 }, jours: 4, metier: 'menuisier' },
  presentoir_table: { materiaux: { planches: 12, clous: 3, cuivre: 1 }, jours: 2.5, metier: 'menuisier' },
  presentoir_ratelier: { materiaux: { planches: 12, clous: 4, cuivre: 1 }, jours: 2.5, metier: 'menuisier' },
};
/** Le niveau de chacun, pour `NIVEAUX_OBJETS` : proposés seulement quand les maisons sont allumées. */
export const NIVEAUX_DES_RICHES: Readonly<Record<string, { nom: string; niveau: number; maisons: true }>> = {
  ...toutes((f, r) => ({ nom: BASES[f].nom[r], niveau: NIVEAUX_RICHES[f][r], maisons: true as const })),
  ...lanternes((r) => ({ nom: NOMS_LANTERNES[r], niveau: NIVEAUX_LANTERNES[r], maisons: true as const })),
  ...Object.fromEntries(Object.entries(PRESENTOIRS).map(([id, f]) => [id, { nom: f.nom, niveau: NIVEAUX_PRESENTOIRS[id as IdPresentoir], maisons: true as const }])),
};
export const IDS_DU_LOT: readonly string[] = [...SORTES.keys(), ...LANTERNES_RICHES.keys(), ...Object.keys(PRESENTOIRS)];

// ───────────── Ce qu'ils font ─────────────

/** Combien de personnes dorment dans ce meuble, chacune dans son lit. */
export const PLACES_DU_LIT = { lits_superposes: 2 } as const;
/** Part du bois qu'un poêle brûle, par rapport à un autre feu. */
export const BOIS_DU_POELE = 0.5;
/** Le chat tient les souris loin du grain à tant de mètres autour de son panier, dans sa maison ; un plus beau panier, un peu plus loin. */
export const RAYON_DU_CHAT = 8;
/** La poulie monte une charge tant de fois plus vite qu'à l'échelle ; une plus riche, un peu plus vite encore. Elle sert la maison dont elle touche le mur. */
export const MONTEE_POULIE = 2;
/** Les plis du paravent, d'un bout à l'autre, dans son repère (m) : ils arrêtent la lumière comme un mur. */
export const PLIS_PARAVENT: readonly { readonly x: number; readonly y: number }[] = [{ x: -1.15, y: 0.17 }, { x: -0.58, y: -0.17 }, { x: 0, y: 0.15 }, { x: 0.58, y: -0.17 }, { x: 1.15, y: 0.17 }];
