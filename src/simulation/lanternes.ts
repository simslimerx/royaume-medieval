import { MEUBLES } from '../donnees/meubles';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { contoursMonde, poseMonde } from '../modele/etat';
import { niveauDuMeuble, planDuNiveau, vueDuNiveau } from '../modele/etages-maison';
import { contient } from '../modele/geometrie';
import type { PlanMaison } from '../modele/plan';
import { PROPRIETAIRE_JOUEUR, proprietaireDe } from '../modele/portes';
import { COUCHER, LEVER } from '../rendu/env';
import type { Personne } from './contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatDemeures } from './demeures-etat';
import { DANS_LE_NOIR, HEURES_NUIT, LANTERNES, REGARNIR, TORCHE } from './donnees/lanternes';
import { DT, type Monde, mettre, noter, parEtat, quantite } from './monde';
import { prendre, stocksAvec } from './stocks';

/**
 * Les lanternes s'épuisent et se regarnissent ; sous terre, chacun prend une lumière de sa maison, ou va lentement dans le noir. Rien de
 * tout cela tant que `Simulation.demeures` est absent.
 *
 * Une lanterne brûle la nuit ; au sous-sol, tant que quelqu'un y est ; portée, tant qu'on la tient. Vide, on y remet une bougie dès qu'elle
 * doit servir, s'il y en a en réserve. Celles des familles, et celles du jardin, ne s'épuisent pas.
 */
/** Une lanterne (ou une torche que l'on a portée) qui a déjà servi. */
export interface ResteLanterne {
  /** Le meuble. */
  readonly id: string;
  /** Heures qu'il lui reste à brûler ; 0 : vide. */
  readonly reste: number;
}
/** Ce que ce lot ajoute à `Simulation.demeures`. Absente : toutes pleines. À réunir dans `EtatDemeures`, avec le socle corrigé. */
type AvecLanternes = EtatDemeures & { readonly lanternes?: readonly ResteLanterne[] };
/** Relit la liste ; ce qui est illisible est laissé. `relireDemeures` ne l'appelle PAS encore : au chargement, les lanternes sont pleines. */
export function relireLanternes(v: unknown): { lanternes?: readonly ResteLanterne[] } {
  const vus = new Set<string>();
  const lanternes = (Array.isArray(v) ? v : []).flatMap((b: unknown): ResteLanterne[] => {
    const { id, reste } = (typeof b === 'object' && b !== null ? b : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !id || vus.has(id) || typeof reste !== 'number' || !Number.isFinite(reste) || reste < 0) return [];
    vus.add(id);
    return [{ id, reste }];
  });
  return lanternes.length ? { lanternes } : {};
}
type Lumineux = Pick<MeublePose, 'type' | 'richesse'>;
const estLanterne = (m: Lumineux): boolean => m.type === 'lanterne';
const sePorte = (m: Lumineux): boolean => estLanterne(m) || m.type === 'torche';
export const qualiteLanterne = (m: Pick<MeublePose, 'richesse'>): (typeof LANTERNES)[number] => LANTERNES[Math.max(0, Math.min(3, m.richesse ?? 0))]!;
/** Combien d'heures elle brûle, pleine. */
export const dureeDe = (m: Lumineux): number => (estLanterne(m) ? qualiteLanterne(m).nuits : TORCHE.nuits) * HEURES_NUIT;
/** Jusqu'où elle éclaire dans la main (m). */
export const porteeDeLumiere = (m: Lumineux): number => (estLanterne(m) ? qualiteLanterne(m).portee : TORCHE.portee);

const restes = (etat: EtatJeu): readonly ResteLanterne[] => (etat.simulation?.demeures as AvecLanternes | undefined)?.lanternes ?? [];
/** Heures qu'il lui reste : pleine si l'on n'en sait rien. */
export const resteDeLanterne = (etat: EtatJeu, m: MeublePose): number => Math.min(dureeDe(m), restes(etat).find((l) => l.id === m.id)?.reste ?? Infinity);
/** Posées mais sans lumière : vides, ou dans la main de quelqu'un. */
export const lanternesEteintes = parEtat((etat): ReadonlySet<string> => {
  const sim = etat.simulation;
  if (!sim?.demeures) return new Set();
  const vides = new Set(restes(etat).filter((l) => l.reste <= 0).map((l) => l.id));
  const portees = sim.personnes.flatMap((p) => (p.lumiere === undefined ? [] : [p.lumiere]));
  // Une torche usée à la main se rallume une fois reposée.
  return new Set([...etat.meubles.filter((m) => estLanterne(m) && vides.has(m.id)).map((m) => m.id), ...portees]);
});

const sousTerre = (p: Pick<Personne, 'auNiveau'>): boolean => (p.auNiveau ?? 0) < 0;
/** Ce que porte cette personne pour s'éclairer. */
export function lumierePortee(etat: EtatJeu, p: Pick<Personne, 'lumiere'>): { sorte: 'torche' | 'lanterne'; portee: number } | null {
  const m = p.lumiere === undefined ? undefined : etat.meubles.find((x) => x.id === p.lumiere);
  return m && sePorte(m) ? { sorte: estLanterne(m) ? 'lanterne' : 'torche', portee: porteeDeLumiere(m) } : null;
}
/** Part de son allure dans le noir. */
export const pasDansLeNoir = (p: Pick<Personne, 'noir'>): number => (p.noir ? DANS_LE_NOIR.marche : 1);
export const ouvrageDansLeNoir = (p: Pick<Personne, 'noir'>): number => (p.noir ? DANS_LE_NOIR.ouvrage : 1);

/** La maison sous laquelle il est. */
const maisonDessus = (etat: EtatJeu, p: Personne): PlanMaison | undefined => etat.maisons.find((m) => { const q = planDuNiveau(m, p.auNiveau!); return !!q && contoursMonde(q).some((c) => contient(c, p, 0.3)); });

const resteDe = (m: Monde, l: MeublePose): number => Math.min(dureeDe(l), (m.sim.demeures as AvecLanternes).lanternes?.find((x) => x.id === l.id)?.reste ?? Infinity);
function ecrire(m: Monde, l: MeublePose, reste: number): void {
  const d = m.sim.demeures as AvecLanternes;
  const autres = (d.lanternes ?? []).filter((x) => x.id !== l.id);
  const { lanternes: _l, ...sans } = d;
  const liste = reste >= dureeDe(l) ? autres : [...autres, { id: l.id, reste: Math.max(0, reste) }].sort((a, b) => (a.id < b.id ? -1 : 1));
  const suite: AvecLanternes = { ...sans, ...(liste.length && { lanternes: liste }) };
  m.sim.demeures = suite;
}
/** Y remettre de quoi brûler, pris en réserve. Faux : il n'y en a plus, elle reste éteinte. */
function regarnie(m: Monde, l: MeublePose): boolean {
  const [[r, q]] = Object.entries(estLanterne(l) ? REGARNIR.lanterne : REGARNIR.torche) as [[IdRessource, number]];
  const s = stocksAvec(m, r).find((x) => x.genre !== 'foyer' && quantite(x.contenu, r) >= q);
  if (!s) return false;
  prendre(m, s, r, q);
  noter(m, 'brule', r, q);
  ecrire(m, l, dureeDe(l));
  return true;
}
/** Elle doit servir : pleine, ou regarnie. */
const prete = (m: Monde, l: MeublePose): boolean => resteDe(m, l) > 1e-9 || regarnie(m, l);

/** Chaque minute : on prend une lumière en descendant, on la rend en remontant, et elle s'use dans la main. */
export function tenirLumieres(m: Monde): void {
  const { personnes } = m.sim;
  for (const [i, p] of personnes.entries()) {
    if (!sousTerre(p)) {
      if (p.lumiere === undefined && !p.noir) continue;
      const { lumiere: _l, noir: _n, ...libre } = p;
      mettre(personnes, i, libre);
      continue;
    }
    let porte = p.lumiere === undefined ? undefined : m.etat.meubles.find((l) => l.id === p.lumiere && sePorte(l));
    if (porte && !prete(m, porte)) porte = undefined;
    porte ??= aPrendre(m, p);
    if (porte) ecrire(m, porte, resteDe(m, porte) - DT);
    const noir = !porte && !eclaireeIci(m, p);
    if (p.lumiere === porte?.id && !!p.noir === noir) continue;
    const { lumiere: _l, noir: _n, ...libre } = p;
    mettre(personnes, i, { ...libre, ...(porte && { lumiere: porte.id }), ...(noir && { noir: true as const }) });
  }
  if (m.sim.pas % 60 === 0) brulerPosees(m);
}
/** La meilleure lumière de sa maison que personne ne tient : une lanterne d'abord, une torche sinon. Celles du sous-sol restent à leur place. */
function aPrendre(m: Monde, p: Personne): MeublePose | undefined {
  const chez = maisonDessus(m.etat, p);
  if (!chez) return undefined;
  const prises = new Set(m.sim.personnes.flatMap((q) => (q.lumiere !== undefined && q.id !== p.id ? [q.lumiere] : [])));
  return m.etat.meubles.filter((l) => l.maisonId === chez.id && sePorte(l) && niveauDuMeuble(l) >= 0 && !prises.has(l.id)).sort((a, b) => porteeDeLumiere(b) - porteeDeLumiere(a) || (a.id < b.id ? -1 : 1)).find((l) => prete(m, l));
}
/** Une lumière posée éclaire-t-elle la pièce où il est ? */
function eclaireeIci(m: Monde, p: Personne): boolean {
  const n = p.auNiveau!;
  const chez = maisonDessus(m.etat, p);
  const plan = chez && planDuNiveau(chez, n);
  const piece = plan && contoursMonde(plan).find((c) => contient(c, p, 0.3));
  if (!piece) return false;
  const vue = vueDuNiveau(m.etat, n, chez.id);
  return vue.meubles.some((l) => !!MEUBLES[l.type]?.lumiere && contient(piece, poseMonde(vue, l)) && (!estLanterne(l) || resteDe(m, l) > 1e-9) && allumee(m, l));
}
/** Un foyer n'éclaire que s'il a du bois. */
const allumee = (m: Monde, l: MeublePose): boolean => MEUBLES[l.type]!.categorie !== 'cuisson' || m.sim.stocks.some((s) => s.objetId === l.id && quantite(s.contenu, 'bois') > 0);

/** Heures de nuit dans l'heure qui vient de passer. */
const nuitPassee = (heure: number): number => { const h = (Math.round(heure) + 23) % 24; return h >= COUCHER || h < LEVER ? 1 : 0; };
function brulerPosees(m: Monde): void {
  const tenues = new Set(m.sim.personnes.flatMap((p) => (p.lumiere === undefined ? [] : [p.lumiere])));
  const lanternes = m.etat.meubles.filter(estLanterne);
  // Celles qu'on a enlevées s'oublient.
  const la = new Set([...lanternes.map((l) => l.id), ...m.etat.meubles.filter((l) => l.type === 'torche').map((l) => l.id)]);
  if ((m.sim.demeures as AvecLanternes).lanternes?.some((l) => !la.has(l.id))) { const { lanternes: l, ...sans } = m.sim.demeures as AvecLanternes; const reste = l!.filter((x) => la.has(x.id)); const suite: AvecLanternes = { ...sans, ...(reste.length && { lanternes: reste }) }; m.sim.demeures = suite; }
  const occupes = new Set(m.sim.personnes.filter(sousTerre).map((p) => `${maisonDessus(m.etat, p)?.id}/${p.auNiveau}`));
  for (const l of lanternes) {
    if (tenues.has(l.id)) continue;
    const chez = l.maisonId === null ? undefined : m.etat.maisons.find((x) => x.id === l.maisonId);
    if (chez && proprietaireDe(chez) !== PROPRIETAIRE_JOUEUR) continue;
    const n = niveauDuMeuble(l);
    const sert = n < 0 ? (occupes.has(`${l.maisonId}/${n}`) ? 1 : 0) : nuitPassee(m.heure);
    if (sert && prete(m, l)) ecrire(m, l, resteDe(m, l) - sert);
  }
}
