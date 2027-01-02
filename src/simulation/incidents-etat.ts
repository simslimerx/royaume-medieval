import type { Contenu, MeubleRange } from './contrat';

/**
 * Ce que le lot 5 ajoute à l'état des maisons (`EtatDemeures.incidents`) : les visites commencées, les incidents, et ce qui attend sous les
 * ruines. L'âge des maisons, lui, est dans `EtatDemeures.soins`. ABSENT : le pays n'a encore jamais vu ce lot, et toutes ses maisons sont neuves.
 */
export const GENRES_INCIDENT = ['souris', 'eau', 'neige', 'fumee', 'vitre'] as const;
export type GenreIncident = (typeof GENRES_INCIDENT)[number];
export interface IncidentMaison {
  readonly id: string;
  readonly quoi: GenreIncident;
  readonly maisonId: string;
  /** Jour où il est arrivé. */
  readonly jour: number;
  /** Heures d'ouvrage déjà faites pour le régler. */
  readonly fait: number;
}
/** Ce qui attend sous une ruine, en plus de `Ruine.reste`. */
export interface Debris {
  /** La maison tombée. */
  readonly id: string;
  /** Les meubles que l'on peut encore reprendre. */
  readonly meubles: readonly MeubleRange[];
  /** Ce que rend la ruine une fois déblayée : un tiers de ses matériaux. */
  readonly materiaux: Contenu;
  /** Ce que la chute a détruit : réserves perdues, meubles brisés. */
  readonly perdu: Contenu;
  readonly brises: number;
  /** Ce que l'on a demandé d'y faire. Absent : rien, on la laisse. */
  readonly demande?: 'ramasser' | 'deblayer';
  readonly fait?: number;
  /** Le joueur la laisse à la nature : le jeu n'en parle plus. */
  readonly laissee?: true;
  /** La maison avait des étages : ils sont tombés les uns sur les autres. */
  readonly hauts?: true;
}
export interface Incidents {
  /** Jour où le pays a reçu ce lot. */
  readonly depuis: number;
  /** Heures déjà faites des visites commencées, par maison. */
  readonly visites: Readonly<Record<string, number>>;
  readonly liste: readonly IncidentMaison[];
  readonly debris: readonly Debris[];
  /** Le dernier jour de l'année où un incident a été tiré au sort : il n'arrive qu'une fois. */
  readonly tire?: number;
}

type Brut = Record<string, unknown>;
const objet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(objet) : []);
const contenu = (v: unknown): Contenu => (objet(v) ? (Object.fromEntries(Object.entries(v).filter(([, q]) => nombre(q) && q > 0)) as Contenu) : {});
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
/** Un meuble repris des débris : ce qui est illisible est laissé. */
function meuble(b: Brut): MeubleRange[] {
  const { id, type, modele, graine, finition, qualite, teinte, l, h, richesse } = b;
  if (!texte(id) || !texte(type) || !texte(finition) || !nombre(modele) || typeof graine !== 'number' || !nombre(qualite)) return [];
  return [{
    id, type, modele, graine, finition: finition as MeubleRange['finition'], qualite, maisonId: '', depuis: nombre(b['depuis']) ? b['depuis'] : 0, ...(texte(teinte) && { teinte }), ...(nombre(l) && { l }), ...(nombre(h) && { h }),
    ...((richesse === 1 || richesse === 2 || richesse === 3) && { richesse }), ...(b['offert'] === true && { offert: true as const }),
  }];
}
export function relireIncidents(v: unknown): Incidents | undefined {
  if (!objet(v) || !nombre(v['depuis'])) return undefined;
  const vus = new Set<string>();
  const neuf = (id: unknown): id is string => texte(id) && !vus.has(id) && !!vus.add(id);
  const incidents = liste(v['liste']).flatMap((b): IncidentMaison[] => {
    const { id, quoi, maisonId, jour, fait } = b;
    return GENRES_INCIDENT.includes(quoi as GenreIncident) && texte(maisonId) && nombre(jour) && neuf(id) ? [{ id, quoi: quoi as GenreIncident, maisonId, jour, fait: nombre(fait) ? fait : 0 }] : [];
  });
  vus.clear();
  const debris = liste(v['debris']).flatMap((b): Debris[] => {
    const { id, demande, fait, brises } = b;
    return neuf(id) ? [{
      id, meubles: liste(b['meubles']).flatMap(meuble), materiaux: contenu(b['materiaux']), perdu: contenu(b['perdu']), brises: nombre(brises) ? brises : 0,
      ...((demande === 'ramasser' || demande === 'deblayer') && { demande }), ...(nombre(fait) && { fait }), ...(b['laissee'] === true && { laissee: true as const }), ...(b['hauts'] === true && { hauts: true as const }),
    }] : [];
  });
  const visites = objet(v['visites']) ? Object.fromEntries(Object.entries(v['visites']).filter((x): x is [string, number] => nombre(x[1]))) : {};
  return { depuis: v['depuis'], visites, liste: incidents, debris, ...(nombre(v['tire']) && { tire: v['tire'] }) };
}
