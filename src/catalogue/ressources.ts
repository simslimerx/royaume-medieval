import { METIERS } from '../donnees/metiers';
import { type CapaciteReserve, type CapaciteTresor, MEUBLES } from '../donnees/meubles';
import { ficheMobilier } from '../donnees/mobilier';
import { COPRODUCTIONS, RECETTES_FINITIONS, SORTES_BIJOUX, TRANSFORMATIONS, type Transformation } from '../donnees/recettes';
import { type FicheRessource, GROUPES, type GroupeRessource, type IdRessource, RESSOURCES, TERRAINS } from '../donnees/ressources';
import { coutRessource, nombre, quantiteEnClair } from '../economie';
import { type Addition, chiffrer, coutsDe, prixEnClair } from './couts';
import { type EntreeFinition, listerFinitions } from './finitions';
import { type EntreeCatalogue, type SourceCatalogue, estRuche, filtreTexte } from './index';
import { accordsDe } from './mots';

/** Les ressources du catalogue : d'où elles viennent, comment on les fabrique, à quoi elles servent. Tout vient des données. */
export interface EntreeRessource {
  id: IdRessource;
  ancre: string;
  nom: string;
  groupe: GroupeRessource;
  unite: string;
  niveau: number;
  /** « Forêt », « Achetée aux caravanes », ou l'atelier qui la fabrique. */
  origine: string;
  /** Qui la récolte. */
  metier?: string;
  /** Pièces par unité. */
  valeur: number;
  /** Disponible dès le début de la partie. */
  depart: boolean;
}

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const ORDRE: readonly GroupeRessource[] = ['primaire', 'construction', 'nourriture', 'bien', 'importee'];
const transformationDe = (id: IdRessource): Transformation | undefined => (TRANSFORMATIONS as Readonly<Partial<Record<IdRessource, Transformation>>>)[id];
const coproductionDe = (id: IdRessource) => Object.values(COPRODUCTIONS).find((c) => c.produits[id]);

function origine(f: FicheRessource, id: IdRessource): string {
  if (f.groupe === 'importee') return `${majuscule(accordsDe(id).accorder('acheté'))} aux caravanes`;
  if (f.terrain) return majuscule(TERRAINS[f.terrain]);
  return (transformationDe(id) ?? coproductionDe(id))?.atelier ?? '';
}

let toutes: Map<IdRessource, EntreeRessource> | undefined;
function table(): Map<IdRessource, EntreeRessource> {
  return toutes ??= new Map((Object.keys(RESSOURCES) as IdRessource[]).map((id): [IdRessource, EntreeRessource] => {
    const f = RESSOURCES[id];
    return [id, {
      id, ancre: `ressource-${id.replace(/_/g, '-')}`, nom: f.nom, groupe: f.groupe, unite: f.unite, niveau: f.niveau, origine: origine(f, id),
      metier: f.metier && majuscule(METIERS[f.metier].nom), valeur: coutRessource(id), depart: f.niveau === 1,
    }];
  }));
}
export const ressource = (id: IdRessource): EntreeRessource => table().get(id)!;

/** Toutes les ressources par groupe, des plus simples aux plus rares. Celles que rien ne donne encore (`attend`) n'y sont que si `aussi` les veut : un joueur qui en a. */
export function listerRessources(aussi: (id: IdRessource) => boolean = () => false): { id: GroupeRessource; titre: string; entrees: EntreeRessource[] }[] {
  // Un groupe nouveau dans les données se range à la suite.
  const groupes = [...new Set([...ORDRE, ...(Object.keys(GROUPES) as GroupeRessource[])])];
  return groupes.map((id) => ({ id, titre: GROUPES[id], entrees: [...table().values()].filter((r) => r.groupe === id && (!RESSOURCES[r.id].attend || aussi(r.id))).sort((a, b) => a.niveau - b.niveau || a.valeur - b.valeur) }));
}

const enumerer = (mots: string[]): string => (mots.length < 2 ? mots.join('') : `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}`);

/** Une façon d'obtenir une ressource, avec sa recette chiffrée. */
export interface Fabrication extends Addition {
  lieu: string;
  /** Ce que le même travail donne en plus. */
  aussi?: EntreeRessource[];
  /** Objets du dehors dont un au moins doit être posé d'abord, comme une serre. */
  objets?: readonly string[];
}

/** Comment on la fabrique. Vide : elle se récolte ou s'achète. Les bijoux ont une recette par sorte. */
export function fabricationsDe(id: IdRessource): Fabrication[] {
  if (id === 'bijoux') return Object.values(SORTES_BIJOUX).map((b) => ({ ...chiffrer(b, { titre: b.nom }), lieu: b.atelier }));
  const parUnite = `Soit ${prixEnClair(ressource(id).valeur)} par ${RESSOURCES[id].unite}.`;
  const t = transformationDe(id);
  if (t) {
    return [{
      ...chiffrer(t, { titre: `Pour ${quantiteEnClair(id, t.produit)}`, note: t.produit === 1 ? undefined : parUnite }), lieu: t.atelier,
      objets: t.objets,
    }];
  }
  const c = coproductionDe(id);
  if (!c) return [];
  const produits = Object.entries(c.produits) as [IdRessource, { quantite: number; part: number }][];
  return [{
    ...chiffrer(c, { titre: c.nom, note: `${c.nom} donne ${enumerer(produits.map(([p, x]) => quantiteEnClair(p, x.quantite)))}. La dépense se partage entre eux : ${enumerer(produits.map(([p, x]) => `${RESSOURCES[p].nom.toLowerCase()} ${nombre(x.part * 100, 0)}\u00a0%`))}. ${parUnite}` }),
    lieu: c.atelier,
    aussi: produits.filter(([p]) => p !== id).map(([p]) => ressource(p)),
  }];
}

export interface Usages {
  ressources: { r: EntreeRessource; /** Ce qui s'en sert, si ce n'est pas la ressource elle-même : une sorte de bijou. */ nom?: string }[];
  finitions: EntreeFinition[];
  meubles: EntreeCatalogue[];
  construction: EntreeCatalogue[];
  dehors: EntreeCatalogue[];
}
const RAYONS: Readonly<Record<SourceCatalogue, 'meubles' | 'construction' | 'dehors'>> = {
  meuble: 'meubles', mur: 'construction', sol: 'construction', toit: 'construction', ouverture: 'construction', exterieur: 'dehors', mobilier: 'dehors', nature: 'dehors', terrain: 'dehors', structure: 'construction',
};

/** Index inversé des recettes : pour chaque ressource, tout ce qui l'utilise. À construire une seule fois. `couts` : une lecture des prix qui supporte une recette manquante. */
export function indexerUsages(entrees: readonly EntreeCatalogue[], couts: (e: EntreeCatalogue) => readonly Addition[] = coutsDe): (id: IdRessource) => Usages {
  const index = new Map<IdRessource, Usages>();
  const de = (id: IdRessource): Usages => {
    let u = index.get(id);
    if (!u) index.set(id, u = { ressources: [], finitions: [], meubles: [], construction: [], dehors: [] });
    return u;
  };
  const chaque = (materiaux: object, f: (u: Usages) => void): void => (Object.keys(materiaux) as IdRessource[]).forEach((id) => f(de(id)));
  for (const r of listerRessources().flatMap((g) => g.entrees)) {
    if (r.id === 'bijoux') {
      for (const b of Object.values(SORTES_BIJOUX)) chaque(b.materiaux, (u) => u.ressources.push({ r, nom: b.nom }));
      continue;
    }
    const t = transformationDe(r.id);
    chaque((t ?? coproductionDe(r.id))?.materiaux ?? {}, (u) => u.ressources.push({ r }));
  }
  for (const f of listerFinitions()) if (f.id !== 'brut') chaque(RECETTES_FINITIONS[f.id].materiaux, (u) => u.finitions.push(f));
  for (const e of [...entrees].sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0))) {
    chaque(Object.assign({}, ...couts(e).map((a) => a.recette.materiaux)), (u) => u[RAYONS[e.source]].push(e));
  }
  return de;
}

export function chercherRessources(texte: string): EntreeRessource[] {
  const correspond = filtreTexte(texte);
  // « bijou au diamant » trouve les bijoux.
  const autresNoms = (r: EntreeRessource): string[] =>
    r.id === 'bijoux' ? Object.values(SORTES_BIJOUX).map((b) => b.nom) : [];
  return listerRessources().flatMap((g) => g.entrees).filter((r) => correspond(r.nom) || autresNoms(r).some((n) => correspond(r.nom, n)));
}

const GROUPES_ENTIERS: Readonly<Record<GroupeRessource, string>> = {
  primaire: 'toutes les ressources primaires', importee: 'toutes les ressources importées', construction: 'tous les matériaux de construction',
  nourriture: 'toute la nourriture', bien: 'tous les biens et outils',
};

/** Ce qu'un meuble met à l'abri : des pièces d'or, ou des unités de certaines ressources et de groupes entiers. */
export type Capacite = { or: number } | { quantite: number; ressources: EntreeRessource[]; groupes: string[] };

function capaciteBrute(e: EntreeCatalogue): CapaciteTresor | CapaciteReserve | undefined {
  if (e.source === 'meuble') return MEUBLES[e.id]?.capacite;
  const f = e.source === 'mobilier' ? ficheMobilier(e.id) : undefined;
  return f && 'capacite' in f ? f.capacite : undefined;
}

export function capaciteDe(e: EntreeCatalogue): Capacite | undefined {
  const c = capaciteBrute(e);
  if (!c || 'or' in c) return c;
  if (c.cases) return { quantite: c.quantite, ressources: [], groupes: [c.cases > 1 ? `tout ce qui se met en tas, une sorte par case (${c.cases} cases)` : 'une seule sorte, au choix'] };
  const groupes = c.groupes ?? [];
  // Une ressource d'un groupe entier est déjà comprise dedans. Celles que rien ne donne encore (`attend`) n'ont pas de fiche où mener.
  return { quantite: c.quantite, ressources: c.ressources.filter((r) => !RESSOURCES[r].attend).map(ressource).filter((r) => !groupes.includes(r.groupe)), groupes: groupes.map((g) => GROUPES_ENTIERS[g]) };
}

/** Ce qu'un objet fait pousser ou récolter : le miel et la cire des ruches, les légumes des serres. */
export function produitsDe(e: EntreeCatalogue): EntreeRessource[] {
  if (estRuche(e)) return (Object.keys(COPRODUCTIONS.rucher?.produits ?? {}) as IdRessource[]).map(ressource);
  if (e.source === 'mobilier') return (Object.keys(TRANSFORMATIONS) as IdRessource[]).filter((id) => transformationDe(id)?.objets?.includes(e.id)).map(ressource);
  return [];
}

/** « Deux personnes peuvent y cuisiner en même temps. » : pour un plan de travail. */
export function postesEnClair(postes: number): string {
  const mots = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];
  return postes < 2 ? 'Une personne peut y cuisiner.' : `${mots[postes] ?? nombre(postes)} personnes peuvent y cuisiner en même temps.`;
}

/** Combien de personnes travaillent à ce meuble ; rien si sa fiche n'en parle pas. */
export const postesDe = (e: EntreeCatalogue): number | undefined => (e.source === 'meuble' ? MEUBLES[e.id]?.usage?.postes : undefined);

/** Les réserves faites pour une ressource, de la plus modeste à la plus grande. Un rangement à cases prend de tout : il n'y est pas. */
export function rangementsDe(id: IdRessource, entrees: readonly EntreeCatalogue[]): { e: EntreeCatalogue; quantite: number }[] {
  return entrees.flatMap((e) => {
    const c = capaciteBrute(e);
    if (!c || 'or' in c || c.cases || !(c.ressources.includes(id) || c.groupes?.includes(RESSOURCES[id].groupe))) return [];
    return [{ e, quantite: c.quantite }];
  }).sort((a, b) => a.e.niveau! - b.e.niveau! || a.quantite - b.quantite);
}
