import type { PlanMaison } from '../modele/plan';
import type { Contenu } from './contrat';
import { type Creusements, relireCreusements } from './creusements-etat';
import { type Incidents, relireIncidents } from './incidents-etat';
import { type Lanternes, relireLanternes } from './lanternes-etat';

/**
 * Ce que l'état retient des maisons qui vieillissent (`Simulation.demeures`), et sa relecture. Une maison sans entrée est NEUVE : une
 * ancienne partie qui reçoit ce réglage ne trouve donc aucune maison abîmée. Ses étages, eux, sont dans son plan (`modele/etages-maison.ts`).
 */
export interface SoinMaison {
  /** La maison. */
  readonly id: string;
  /** Part de sa vie déjà passée : 0 neuve, 1 en ruine (`etatSelon`). */
  readonly usure: number;
  /** Jour (avec sa fraction) du dernier entretien ou de la dernière réparation. */
  readonly soin: number;
  /** Jour depuis lequel il manque des gens pour l'entretenir : elle attend un an avant de recommencer à vieillir. */
  readonly attend?: number;
  /** Le joueur l'entretient lui-même. Absent : ses gens. */
  readonly moi?: true;
  /** Rang du dernier état annoncé (`ETATS_MAISON`) : chaque avertissement ne se dit qu'une fois. */
  readonly dit?: number;
  /** Ses pièces du bas : elles la font reconnaître si elle change de numéro (`accorderSoins`). */
  readonly pieces?: readonly string[];
}
export interface Ruine {
  /** L'identifiant de la maison tombée. */
  readonly id: string;
  /** Son plan, pour garder le tracé de ses murs ; de ses niveaux, seuls les sous-sols restent. */
  readonly plan: PlanMaison;
  /** Jour de sa chute. */
  readonly jour: number;
  /** Ce qu'on peut encore ramasser dans les débris. Absent : plus rien. */
  readonly reste?: Contenu;
}
export interface EtatDemeures {
  /** Jour où le pays a reçu ce réglage : rien ne vieillit d'avant. */
  readonly depuis: number;
  /** Absent d'ici : neuve, jamais encore regardée. */
  readonly soins: readonly SoinMaison[];
  readonly ruines: readonly Ruine[];
  /**
   * Un champ par lot, facultatif, avec son type et sa relecture dans SON fichier ; ce fichier-ci n'est plus à toucher. Une relecture rend
   * `undefined` quand il n'y a rien, et ne lève jamais d'erreur.
   */
  readonly creusements?: Creusements;
  readonly lanternes?: Lanternes;
  readonly incidents?: Incidents;
}

type Brut = Record<string, unknown>;
const objet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const jour = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. `plan` : null s'il est abîmé. */
export function relireDemeures(v: unknown, plan: (v: unknown) => PlanMaison | null, contenu: (v: unknown) => Contenu): EtatDemeures | undefined {
  if (!objet(v) || !jour(v['depuis'])) return undefined;
  const vus = new Set<string>();
  const nom = (b: Brut): string | null => { const { id } = b; return typeof id === 'string' && id && !vus.has(id) ? (vus.add(id), id) : null; };
  const liste = (l: unknown): Brut[] => (Array.isArray(l) ? l.filter(objet) : []);
  const soins = liste(v['soins']).flatMap((b): SoinMaison[] => {
    const { usure, soin, attend, dit, pieces } = b;
    const id = typeof usure === 'number' && Number.isFinite(usure) && jour(soin) ? nom(b) : null;
    return id === null ? [] : [{ id, usure: Math.max(0, Math.min(1, usure as number)), soin: soin as number, ...(jour(attend) && { attend }), ...(b['moi'] === true && { moi: true as const }), ...(Number.isInteger(dit) && (dit as number) >= 0 && (dit as number) <= 4 && { dit: dit as number }), ...(Array.isArray(pieces) && pieces.every((p) => typeof p === 'string') && { pieces: pieces as string[] }) }];
  });
  vus.clear();
  const ruines = liste(v['ruines']).flatMap((b): Ruine[] => {
    const p = jour(b['jour']) ? plan(b['plan']) : null;
    const id = p && nom(b);
    return p && id ? [{ id, plan: p, jour: b['jour'] as number, ...(objet(b['reste']) && { reste: contenu(b['reste']) }) }] : [];
  });
  const [creusements, lanternes, incidents] = [relireCreusements(v['creusements']), relireLanternes(v['lanternes']), relireIncidents(v['incidents'])];
  return { depuis: v['depuis'], soins, ruines, ...(creusements && { creusements }), ...(lanternes && { lanternes }), ...(incidents && { incidents }) };
}
