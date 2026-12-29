import { GIBIERS, type Gibier } from '../carte/gibier';
import type { Vec } from '../rendu/contrat';
import type { Fonds } from './contrat';
import { EQUIPEMENTS_CHASSE, FICHES_GIBIER, FONDS_GIBIER, type FondsGibier, type IdEquipement, type Moyen } from './donnees/chasse';

/**
 * Ce que l'état retient de la chasse, et sa relecture. AUCUNE bête n'y est : on garde les réserves du pays (une dizaine de nombres), l'équipement et les parties de
 * chasse en cours. ABSENT tant que personne n'a chassé ni rien fabriqué pour cela : un tel pays s'enregistre exactement comme avant.
 */
export interface Equipement { readonly id: string; readonly type: IdEquipement; /** Essais déjà faits. */ readonly usure: number }
/** Un objet que l'on est en train de faire. `ou` : là où l'affût se bâtit. */
export interface FaconChasse { readonly id: string; readonly type: IdEquipement; readonly fait: number; readonly ou?: Vec; /** Heures faites après que les matières ont été prises. */ readonly pris?: true }
export interface Affut { readonly id: string; readonly x: number; readonly y: number; readonly depuis: number }
/** Une partie de chasse. */
export interface Sortie {
  readonly id: string;
  /** Groupe d'animaux de la carte (`AnimalSauvage.id`). */
  readonly groupe: string;
  readonly gibier: Gibier;
  readonly moyen: Moyen;
  /** Où l'on se tient, et vers où l'on regarde. */
  readonly x: number;
  readonly y: number;
  readonly vers: Vec;
  readonly heures: number;
  readonly fait: number;
  readonly qui: string;
  /** Ceux qui rabattent. */
  readonly avec?: readonly string[];
  readonly chien?: true;
  /** Le chasseur y va de lui-même : aucun ordre ne la porte. */
  readonly seul?: true;
}
export interface CoinDeChasse { readonly id: string; readonly groupe: string; readonly pas: number }
export interface Blesse { readonly id: string; /** Heures déjà guéries. */ readonly soins: number; readonly par: Gibier; readonly pas: number }
export interface NouvelleChasse { readonly quoi: 'prise' | 'bredouille' | 'fini' | 'dresse'; readonly pas: number; readonly n: number; readonly qui?: string; readonly gibier?: Gibier; readonly type?: IdEquipement; readonly blesse?: true; readonly trophee?: true; readonly x?: number; readonly y?: number }
export interface EtatChasse {
  /** Absent : pleine. */
  readonly fonds: Readonly<Partial<Record<FondsGibier, Fonds>>>;
  readonly equipement: readonly Equipement[];
  readonly facons: readonly FaconChasse[];
  readonly affuts: readonly Affut[];
  readonly sorties: readonly Sortie[];
  readonly coins: readonly CoinDeChasse[];
  readonly blesses: readonly Blesse[];
  /** Le chien que l'on dresse, ou qui l'est : son meuble, les séances faites, le jour de la dernière, et ce qui est fait de celle du jour. */
  readonly chien?: { readonly id: string; readonly seances: number; readonly jour?: number; readonly fait?: number };
  /** Tout ce qu'on a pris depuis le début, pour la page La chasse. */
  readonly prises: Readonly<Partial<Record<Gibier, number>>>;
  /** Parties finies : c'est d'elles, et de la graine du pays, que vient chaque tirage. */
  readonly essais: number;
  readonly nouvelle?: NouvelleChasse;
  /** Dernière partie du chasseur à la solde, par personne : il souffle entre deux. */
  readonly pauses?: Readonly<Record<string, number>>;
}
export const CHASSE_VIDE: EtatChasse = { fonds: {}, equipement: [], facons: [], affuts: [], sorties: [], coins: [], blesses: [], prises: {}, essais: 0 };

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positif = (v: unknown): number => (nombre(v) && v > 0 ? v : 0);
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const point = (v: unknown): Vec | null => (estObjet(v) && nombre(v['x']) && nombre(v['y']) ? { x: v['x'], y: v['y'] } : null);
const estGibier = (v: unknown): v is Gibier => (GIBIERS as readonly unknown[]).includes(v);
const estType = (v: unknown): v is IdEquipement => typeof v === 'string' && Object.hasOwn(EQUIPEMENTS_CHASSE, v);
const NOUVELLES: readonly unknown[] = ['prise', 'bredouille', 'fini', 'dresse'];

/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireChasse(v: unknown): EtatChasse | undefined {
  if (!estObjet(v)) return undefined;
  const vus = new Set<string>();
  const neuf = (b: Brut): b is Brut & { id: string } => { const { id } = b; if (!texte(id) || vus.has(id)) return false; vus.add(id); return true; };
  const { fonds, chien, prises, nouvelle: n, pauses } = v;
  return {
    fonds: estObjet(fonds) ? Object.fromEntries(Object.entries(fonds).flatMap(([k, f]) => (k !== 'lapins' && Object.hasOwn(FONDS_GIBIER, k) && estObjet(f) && nombre(f['reste']) && nombre(f['pas']) ? [[k, { reste: Math.max(0, f['reste']), pas: positif(f['pas']) }]] : []))) : {},
    equipement: liste(v['equipement']).flatMap((b): Equipement[] => (neuf(b) && estType(b['type']) && b['type'] !== 'affut' ? [{ id: b.id, type: b['type'], usure: positif(b['usure']) }] : [])),
    facons: liste(v['facons']).flatMap((b): FaconChasse[] => { const ou = point(b['ou']); return neuf(b) && estType(b['type']) && (b['type'] !== 'affut' || ou) ? [{ id: b.id, type: b['type'], fait: positif(b['fait']), ...(ou && { ou }), ...(b['pris'] === true && { pris: true as const }) }] : []; }),
    affuts: liste(v['affuts']).flatMap((b): Affut[] => { const p = point(b); return p && neuf(b) ? [{ id: b.id, ...p, depuis: positif(b['depuis']) }] : []; }),
    sorties: liste(v['sorties']).flatMap((b): Sortie[] => {
      const [p, vers] = [point(b), point(b['vers'])];
      const { groupe, gibier, moyen, qui } = b;
      if (!p || !vers || !neuf(b) || !texte(groupe) || !estGibier(gibier) || !texte(qui) || typeof moyen !== 'string' || !Object.hasOwn(FICHES_GIBIER[gibier].moyens, moyen)) return [];
      const avec = Array.isArray(b['avec']) ? b['avec'].filter(texte) : [];
      return [{ id: b.id, groupe, gibier, moyen: moyen as Moyen, ...p, vers, heures: positif(b['heures']) || FICHES_GIBIER[gibier].heures, fait: positif(b['fait']), qui, ...(avec.length && { avec }), ...(b['chien'] === true && { chien: true as const }), ...(b['seul'] === true && { seul: true as const }) }];
    }),
    coins: liste(v['coins']).flatMap((b): CoinDeChasse[] => (neuf(b) && texte(b['groupe']) ? [{ id: b.id, groupe: b['groupe'], pas: positif(b['pas']) }] : [])),
    blesses: liste(v['blesses']).flatMap((b): Blesse[] => (texte(b['id']) && estGibier(b['par']) ? [{ id: b['id'], soins: positif(b['soins']), par: b['par'], pas: positif(b['pas']) }] : [])),
    ...(estObjet(chien) && texte(chien['id']) && { chien: { id: chien['id'], seances: Math.floor(positif(chien['seances'])), ...(nombre(chien['jour']) && { jour: chien['jour'] }), ...(positif(chien['fait']) > 0 && { fait: positif(chien['fait']) }) } }),
    prises: estObjet(prises) ? Object.fromEntries(Object.entries(prises).filter(([k, x]) => estGibier(k) && positif(x) > 0).map(([k, x]) => [k, Math.floor(positif(x))])) : {},
    essais: Math.floor(positif(v['essais'])),
    ...(estObjet(n) && NOUVELLES.includes(n['quoi']) && { nouvelle: { quoi: n['quoi'] as NouvelleChasse['quoi'], pas: positif(n['pas']), n: positif(n['n']), ...(texte(n['qui']) && { qui: n['qui'] }), ...(estGibier(n['gibier']) && { gibier: n['gibier'] }), ...(estType(n['type']) && { type: n['type'] }), ...(n['blesse'] === true && { blesse: true as const }), ...(n['trophee'] === true && { trophee: true as const }), ...point(n) } }),
    ...(estObjet(pauses) && { pauses: Object.fromEntries(Object.entries(pauses).filter((x): x is [string, number] => nombre(x[1]))) }),
  };
}
