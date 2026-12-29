import type { Vec } from '../rendu/contrat';
import type { IdMetier } from '../donnees/metiers';
import type { Contenu, Priorite } from './contrat';
import { COUPLE, ELEVAGE, type EspeceElevage } from './donnees/elevage';

/**
 * Ce que l'état retient de l'élevage, et sa relecture. Les bêtes ne sont pas des personnes : on ne garde que des nombres, par enclos et par sorte. Où
 * chacune se promène ne regarde que le dessin (`src/jeu/moteur/basse-cour.ts`).
 */
export interface Portee {
  readonly nombre: number;
  /** Pas de leur naissance. */
  readonly depuis: number;
}
export interface Troupe {
  readonly espece: EspeceElevage;
  readonly adultes: number;
  /** Mâles parmi les grandes bêtes d'un troupeau. Absent : un seul, dès qu'elles sont deux. Les jeunes nés ici s'y ajoutent en grandissant, et partent les premiers. */
  readonly males?: number;
  readonly petits?: readonly Portee[];
  /** 0..1, 1 au pire. */
  readonly faim: number;
  /** 0..1, 1 au mieux. */
  readonly etat: number;
  /** Malades : heures de soins déjà reçues. Elles ne meurent jamais (décision du créateur). */
  readonly malade?: number;
  /** Dernière année où il en est né, et dernière année de la mue ou de la tonte. */
  readonly nees?: number;
  readonly mue?: number;
  /** Pas de la dernière tonte : leur toison repousse. */
  readonly tondu?: number;
}
export type QuoiDeNeuf = 'naissance' | 'renard' | 'vente' | 'marmite';
/** Trop de bêtes : celui qui s'en occupe les vend au marchand (et ce qui reste part aux premiers froids), ou les mène à la cuisine, ou bien il n'en naît plus. */
export type Surplus = 'eleveur' | 'cuisine' | 'naissances';
const SURPLUS: readonly unknown[] = ['eleveur', 'cuisine', 'naissances'];
export type Gardes = Readonly<Partial<Record<EspeceElevage, number>>>;
export interface Depart {
  /** Jour de la partie. */
  readonly jour: number;
  /** Au marchand, ou à la cuisine (une grosse bête : chez le boucher). */
  readonly quoi: 'vente' | 'marmite';
  readonly betes: Gardes;
}
export interface Enclos {
  readonly id: string;
  readonly nom?: string;
  /** Un point dedans : la clôture se retrouve à partir de lui. */
  readonly x: number;
  readonly y: number;
  /** Mètres carrés, la dernière fois qu'il était fermé. */
  readonly surface: number;
  /** Pas auquel on a vu la clôture ouverte. Absent : fermée. */
  readonly ouvert?: number;
  /** Bottes d'herbe debout. */
  readonly pature: number;
  readonly troupes: readonly Troupe[];
  /** Combien de grandes bêtes garder, sorte par sorte. Une sorte absente : autant qu'il y a de place. */
  readonly gardes?: Gardes;
  /** Ce qui partira ce jour-là, annoncé la veille : rien ne part sans l'avoir été. */
  readonly depart?: Depart;
  readonly surplus: Surplus;
  /** Le personnage du joueur s'en occupe de lui-même, chaque jour. */
  readonly tousLesJours?: true;
  /** Pas des derniers soins, et heures faites des prochains. */
  readonly soigne?: number;
  readonly fait?: number;
  /** Heures de tonte déjà faites cette année. */
  readonly tonte?: number;
  /** Bêtes à mener chez le boucher, et heures faites sur la première. */
  readonly abattre?: Readonly<Partial<Record<EspeceElevage, number>>>;
  readonly decoupe?: number;
  /** Charges de fumier au tas. Absent : aucun troupeau n'y a vécu. */
  readonly fumier?: number;
  /** Ce qui attend d'être ramassé. N'entre dans les comptes qu'une fois ramassé. */
  readonly attente: Contenu;
  /** Dernière saison (comptée depuis le début) où le renard est venu. */
  readonly renard?: number;
  readonly nouvelle?: { readonly quoi: QuoiDeNeuf; readonly espece: EspeceElevage; readonly nombre: number; readonly pas: number; /** Les autres sortes, le même matin. */ readonly aussi?: readonly { readonly espece: EspeceElevage; readonly nombre: number }[] };
}
/** `pousse` : l'herbe monte ; `seche` : coupée, étalée au soleil ; `sec` : à mettre en bottes. */
export type PhasePre = 'pousse' | 'seche' | 'sec';
export interface Pre {
  readonly id: string;
  /** Cases de 1 m, dans l'ordre où on les travaille. */
  readonly cases: readonly Vec[];
  readonly x: number;
  readonly y: number;
  /** Bonté de l'herbe, 1 : la meilleure. */
  readonly sol: number;
  readonly phase: PhasePre;
  /** Pas auquel cette phase a commencé. */
  readonly depuis: number;
  /** Hauteur de l'herbe, 0..1 ; à 1, elle est à faucher. */
  readonly herbe: number;
  /** Heures faites du travail en cours. */
  readonly fait: number;
  readonly priorite: Priorite;
  /** Coupes de cette année-là. */
  readonly coupes?: { readonly annee: number; readonly nombre: number };
  /** La pluie est tombée sur le foin coupé (`meteo.ts`) : un tiers est perdu. */
  readonly mouille?: true;
}
/** Une ruche posée : le pas où on l'a vue la première fois, l'année de sa dernière récolte, et les heures faites sur celle en cours. */
export interface EtatRuche {
  readonly id: string;
  readonly depuis: number;
  readonly annee?: number;
  readonly fait?: number;
}
export interface EtatElevage {
  readonly enclos: readonly Enclos[];
  readonly pres: readonly Pre[];
  /** Absent : aucune ruche dans ce pays. */
  readonly ruches?: readonly EtatRuche[];
  /** Ce qu'on a déjà acheté dans les cages du marchand, ce jour-là. */
  readonly cages?: { readonly jour: number; readonly pris: Readonly<Partial<Record<EspeceElevage, number>>> };
}

/** Combien de moutons et de chèvres, petits compris : l'affaire du berger. */
export const moutonsEtChevres = (e: Pick<Enclos, 'troupes'>): number => e.troupes.reduce((n, t) => n + (t.espece === 'mouton' || t.espece === 'chevre' ? t.adultes + (t.petits ?? []).reduce((k, p) => k + p.nombre, 0) : 0), 0);
/** Les métiers nouveaux qui aident à ce travail. Le berger va deux fois plus vite là où moutons et chèvres font le plus gros des soins. */
export function ouvragesElevage(l: EtatElevage | undefined, t: { readonly cle: string; readonly genre: string }): readonly IdMetier[] {
  if (t.genre === 'tondre') return ['berger'];
  if (t.genre === 'boucherie') return ['boucher'];
  // Son métier est déjà celui de l'ouvrage (`TRAVAUX`) : rien à y ajouter.
  if (t.genre === 'recolter_ruche') return [];
  const e = t.genre === 'soigner' ? l?.enclos.find((x) => t.cle === `d:elevage/soin/${x.id}`) : undefined;
  if (!e) return [];
  const minutes = (oui: (x: EspeceElevage) => boolean): number => e.troupes.reduce((n, x) => n + (oui(x.espece) ? ELEVAGE[x.espece].soins * x.adultes : 0), 0);
  return minutes((x) => x === 'mouton' || x === 'chevre') > minutes((x) => x !== 'mouton' && x !== 'chevre') ? ['berger'] : [];
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const positif = (v: unknown): number => (estNombre(v) ? v : 0);
const part = (v: unknown, defaut = 0): number => (estNombre(v) ? Math.min(1, v) : defaut);
const entier = (v: unknown): number => Math.floor(positif(v));
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const point = (b: Brut): Vec | null => (typeof b['x'] === 'number' && typeof b['y'] === 'number' && Number.isFinite(b['x']) && Number.isFinite(b['y']) ? { x: b['x'], y: b['y'] } : null);
const espece = (v: unknown): v is EspeceElevage => typeof v === 'string' && Object.hasOwn(ELEVAGE, v);
const NOUVELLES: readonly unknown[] = ['naissance', 'renard', 'vente', 'marmite'];

/** Un nombre de bêtes par sorte ; rien s'il n'y en a aucune. */
function compter<C extends 'abattre' | 'gardes'>(cle: C, v: unknown): { [k in C]?: Partial<Record<EspeceElevage, number>> } {
  const l = estObjet(v) ? Object.entries(v).filter(([e, n]) => espece(e) && entier(n) > 0).map(([e, n]) => [e, entier(n)] as const) : [];
  return (l.length ? { [cle]: Object.fromEntries(l) } : {}) as { [k in C]?: Partial<Record<EspeceElevage, number>> };
}
/**
 * Combien en garder. Avant, un seul nombre valait pour l'enclos entier, toutes sortes mêlées : il passe à chaque sorte, mais jamais sous le nombre de grandes bêtes
 * présentes. Ouvrir une ancienne partie n'en fait donc partir aucune.
 */
function gardes(b: Brut, troupes: readonly Troupe[]): { gardes?: Gardes } {
  if (estObjet(b['gardes'])) return compter('gardes', b['gardes']);
  const { garder } = b;
  return estNombre(garder) && troupes.length ? { gardes: Object.fromEntries(troupes.map((t) => [t.espece, Math.max(COUPLE, entier(garder), t.adultes)])) } : {};
}
function depart(v: unknown): { depart?: Depart } {
  const { gardes: betes } = estObjet(v) ? compter('gardes', v['betes']) : {};
  return estObjet(v) && betes && estNombre(v['jour']) && (v['quoi'] === 'vente' || v['quoi'] === 'marmite') ? { depart: { jour: entier(v['jour']), quoi: v['quoi'], betes } } : {};
}
function troupe(b: Brut): Troupe[] {
  if (!espece(b['espece'])) return [];
  const petits = liste(b['petits']).flatMap((p): Portee[] => (entier(p['nombre']) > 0 ? [{ nombre: entier(p['nombre']), depuis: positif(p['depuis']) }] : []));
  const adultes = entier(b['adultes']);
  if (!adultes && !petits.length) return [];
  return [{
    espece: b['espece'], adultes, ...(entier(b['males']) > 1 && { males: entier(b['males']) }), ...(petits.length && { petits }), faim: part(b['faim']), etat: part(b['etat'], 1),
    ...(estNombre(b['malade']) && { malade: b['malade'] }), ...(estNombre(b['nees']) && { nees: b['nees'] }), ...(estNombre(b['mue']) && { mue: b['mue'] }), ...(estNombre(b['tondu']) && { tondu: b['tondu'] }),
  }];
}
/** Relit une sauvegarde. `contenu` : la lecture des quantités de `sauvegarde.ts`. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireElevage(v: unknown, contenu: (v: unknown) => Contenu): EtatElevage | undefined {
  if (!estObjet(v)) return undefined;
  const vus = new Set<string>();
  const neuf = (b: Brut): b is Brut & { id: string } => { const { id } = b; if (!texte(id) || vus.has(id)) return false; vus.add(id); return true; };
  const { cages } = v;
  const ruches = liste(v['ruches']).flatMap((b): EtatRuche[] => (neuf(b) ? [{ id: b.id, depuis: positif(b['depuis']), ...(estNombre(b['annee']) && { annee: Math.floor(b['annee']) }), ...(positif(b['fait']) > 0 && { fait: positif(b['fait']) }) }] : []));
  return {
    enclos: liste(v['enclos']).flatMap((b): Enclos[] => {
      const p = point(b);
      if (!p || !neuf(b)) return [];
      const n = b['nouvelle'];
      const especes = new Set<string>();
      const troupes = liste(b['troupes']).flatMap(troupe).filter((t) => !especes.has(t.espece) && !!especes.add(t.espece));
      const aussi = estObjet(n) ? liste(n['aussi']).flatMap((x) => (espece(x['espece']) && entier(x['nombre']) > 0 ? [{ espece: x['espece'], nombre: entier(x['nombre']) }] : [])) : [];
      return [{
        id: b.id, ...(texte(b['nom']) && { nom: b['nom'].slice(0, 40) }), x: p.x, y: p.y, surface: positif(b['surface']), ...(estNombre(b['ouvert']) && { ouvert: b['ouvert'] }), pature: positif(b['pature']),
        troupes, ...gardes(b, troupes), ...depart(b['depart']), surplus: SURPLUS.includes(b['surplus']) ? (b['surplus'] as Surplus) : 'eleveur', ...(b['tousLesJours'] === true && { tousLesJours: true as const }),
        ...(estNombre(b['soigne']) && { soigne: b['soigne'] }), ...(positif(b['fait']) > 0 && { fait: positif(b['fait']) }), ...(positif(b['tonte']) > 0 && { tonte: positif(b['tonte']) }), ...compter('abattre', b['abattre']), ...(positif(b['decoupe']) > 0 && { decoupe: positif(b['decoupe']) }), ...(positif(b['fumier']) > 0 && { fumier: positif(b['fumier']) }), attente: contenu(b['attente']), ...(estNombre(b['renard']) && { renard: b['renard'] }),
        ...(estObjet(n) && espece(n['espece']) && NOUVELLES.includes(n['quoi']) && { nouvelle: { quoi: n['quoi'] as QuoiDeNeuf, espece: n['espece'], nombre: entier(n['nombre']), pas: positif(n['pas']), ...(aussi.length && { aussi }) } }),
      }];
    }),
    pres: liste(v['pres']).flatMap((b): Pre[] => {
      const p = point(b);
      const cases = liste(b['cases']).flatMap((c) => { const q = point(c); return q && Number.isInteger(q.x) && Number.isInteger(q.y) ? [q] : []; });
      if (!p || !cases.length || !neuf(b)) return [];
      const c = b['coupes'];
      return [{
        id: b.id, cases, x: p.x, y: p.y, sol: part(b['sol'], 1), phase: b['phase'] === 'seche' || b['phase'] === 'sec' ? b['phase'] : 'pousse', depuis: positif(b['depuis']), herbe: part(b['herbe']), fait: positif(b['fait']),
        priorite: b['priorite'] === 1 || b['priorite'] === 3 ? b['priorite'] : 2, ...(estObjet(c) && { coupes: { annee: entier(c['annee']), nombre: entier(c['nombre']) } }), ...(b['mouille'] === true && { mouille: true as const }),
      }];
    }),
    ...(ruches.length && { ruches }),
    ...(estObjet(cages) && estObjet(cages['pris']) && { cages: { jour: entier(cages['jour']), pris: Object.fromEntries(Object.entries(cages['pris']).filter(([e, n]) => espece(e) && entier(n) > 0).map(([e, n]) => [e, entier(n)])) } }),
  };
}
