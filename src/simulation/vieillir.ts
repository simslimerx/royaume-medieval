import { JOURS_ANNEE } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { type PlanMaison, contoursMonde } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import { parIdentifiant } from '../modele/index-spatial';
import { recetteMeuble } from '../economie';
import { estCouverte } from './bati';
import { planDe, tourDe } from './chantiers';
import type { Contenu, Personne } from './contrat';
import type { SoinMaison } from './demeures-etat';
import { matiereDe } from './demeures';
import { ANS_AVANT_RUINE, DEBUTS_ETAT, ETATS_MAISON, type EtatMaison, REPARATION, etatSelon } from './donnees/demeures';
import { HEURES_JOURNEE } from './donnees/travaux';
import { ENTRETIEN } from './donnees/usure';
import { INCIDENTS, MEUBLES_ABIMES, NE_S_USE_PAS, NOMS_ETAT, PART_DES_MURS, PERTES, TOIT_TROUE, VISITE } from './donnees/vieillir';
import { niveauxBatis } from './etages-maisons';
import { occupants } from './familles-union';
import type { Incidents } from './incidents-etat';
import { ouvrerIncident, travailIncident } from './incidents-maison';
import { type Monde, entrees } from './monde';
import { nomDuBatiment } from './noms-lieux';
import { ouvrerRuine, travailRuine } from './ruines';
import { type ResultatTache, commander } from './taches';
import type { Travail } from './travaux';

/**
 * LES MAISONS QUI VIEILLISSENT (lot 5) : leur âge, la visite de l'année, ce que coûte une réparation et ce qu'une maison usée fait perdre. Une maison
 * neuve ou entretenue ne coûte rien et ne change rien. Les ruines sont dans `ruines.ts`, les petits ennuis dans `incidents-maison.ts` ; l'horloge de
 * tout cela, dans `maisons-temps.ts`.
 *
 * `SoinMaison.attend` : le jour depuis lequel la visite manque ; un an plus tard, la maison recommence à vieillir. ÉGAL à `soin` : personne ne l'a
 * jamais entretenue depuis qu'elle est là, et elle vieillit dès le premier jour.
 */
type Lu = Pick<Monde, 'etat' | 'sim'>;
export const incidentsDe = (m: Pick<Monde, 'sim' | 'jour'>): Incidents => m.sim.demeures!.incidents ?? { depuis: Math.floor(m.jour), visites: {}, liste: [], debris: [] };
export const ecrireIncidents = (m: Pick<Monde, 'sim' | 'jour'>, v: Partial<Incidents>): void => void (m.sim.demeures = { ...m.sim.demeures!, incidents: { ...incidentsDe(m), ...v } });
export const soinDe = (sim: Monde['sim'], id: string): SoinMaison | undefined => sim.demeures?.soins.find((s) => s.id === id);
const etatDe = (sim: Monde['sim'], id: string): EtatMaison => etatSelon(soinDe(sim, id)?.usure ?? 0);
/** L'état des murs, tel que le lisent les autres règles. Sans ce lot, ou chez une famille : neuve. */
export const pertesDe = (sim: Pick<Monde['sim'], 'demeures'>, id: string): (typeof PERTES)[EtatMaison] => (sim.demeures?.soins.length ? PERTES[etatDe(sim as Monde['sim'], id)] : PERTES.neuve);
/** Froid en plus, compté comme une part de porte ouverte : les murs usés, la cheminée bouchée, la fenêtre cassée. */
export function froidDesMurs(sim: Pick<Monde['sim'], 'demeures'>, id: string): number {
  const d = sim.demeures;
  return d ? pertesDe(sim, id).froid + (d.incidents?.liste ?? []).reduce((n, x) => n + (x.maisonId === id ? (INCIDENTS.froid[x.quoi] ?? 0) : 0), 0) : 0;
}

// ───────────── Qui s'en occupe ─────────────

/** À qui de l'entretenir : au joueur et à ses gens, à la famille qui l'a achetée ou bâtie, ou à personne (ceux qui y vivaient sont partis). */
export function gardienDe(m: Lu, id: string): 'joueur' | 'famille' | 'personne' {
  const f = occupants({ simulation: m.sim as never }).find((x) => x.terre?.maisonId === id || x.maison?.id === id);
  if (!f) return 'joueur';
  if (f.terre?.maisonId === id && !f.terre.vendue) return 'joueur';
  return m.sim.familles?.familles.some((x) => x.id === f.id) ? 'famille' : 'personne';
}
/** Les maisons debout qui vieillissent : celles du joueur, louées ou non, et celles que des familles ont laissées. Celles des familles qui y vivent sont à elles de tenir. */
export const maisonsATenir = (m: Lu): readonly { plan: PlanMaison; gardien: 'joueur' | 'famille' | 'personne' }[] => [
  ...m.etat.maisons.filter((h) => estCouverte(m.etat, h)).map((plan) => ({ plan, gardien: gardienDe(m, plan.id) })),
  ...(m.sim.familles?.laissees ?? []).flatMap((l) => (l.terre.facon !== 'maison' && l.maison ? [{ plan: l.maison, gardien: 'personne' as const }] : [])),
];

// ───────────── Vieillir ─────────────

const toitTroue = (sim: Monde['sim'], id: string): boolean => { const t = sim.usure?.toits.find((x) => x.id === id); return !!t && (t.trous > 0 || !!t.brule || t.etat < ENTRETIEN.gene); };
/** Ce qu'un jour lui ajoute, quand elle vieillit. */
const parJour = (sim: Monde['sim'], h: PlanMaison): number => (toitTroue(sim, h.id) ? TOIT_TROUE : 1) / (ANS_AVANT_RUINE[matiereDe(h)] * JOURS_ANNEE);
/** Jours avant qu'elle recommence à vieillir ; 0 : elle vieillit. */
export function joursDeRepit(s: SoinMaison, jour: number): number {
  if (s.attend === undefined) return Math.max(0, s.soin + 2 * JOURS_ANNEE - jour);
  return s.attend <= s.soin ? 0 : Math.max(0, s.attend + JOURS_ANNEE - jour);
}
export const visiteDue = (s: SoinMaison, jour: number): boolean => jour >= s.soin + JOURS_ANNEE;
/** Une journée de plus pour toutes, à minuit. Rend celles qui tombent. */
export function passerUnJour(m: Monde): PlanMaison[] {
  const jour = Math.floor(m.jour);
  const d = m.sim.demeures!;
  const connus = new Map(d.soins.map((s) => [s.id, s]));
  const tombent: PlanMaison[] = [];
  let change = false;
  const garder = (s: SoinMaison): void => { if (connus.get(s.id) !== s) { change = true; connus.set(s.id, s); } };
  for (const { plan: h, gardien } of maisonsATenir(m)) {
    const s = connus.get(h.id);
    // Jamais vue : elle est neuve aujourd'hui, si vieille que soit la partie.
    if (!s) { garder({ id: h.id, usure: 0, soin: jour, attend: jour, pieces: h.pieces.map((p) => p.id) }); continue; }
    if (gardien === 'famille') {
      // Chaque famille tient la sienne, et remet peu à peu en état celle qu'elle reprend.
      if (s.usure > 0 || jour - s.soin >= JOURS_ANNEE) garder({ ...sansAttente(s), usure: Math.max(0, s.usure - 1 / 24), soin: jour });
      continue;
    }
    // La journée qui vient de passer compte-t-elle encore dans ce que la visite, puis l'attente, couvrent ?
    if (joursDeRepit(s, jour - 1) > 0) {
      if (s.attend === undefined && visiteDue(s, jour)) garder({ ...s, attend: s.soin + JOURS_ANNEE });
      continue;
    }
    const usure = Math.min(1, s.usure + parJour(m.sim, h));
    garder({ ...s, usure: usure > 1 - 1e-9 ? 1 : usure });
    if (usure > 1 - 1e-9) tombent.push(h);
  }
  if (change) m.sim.demeures = { ...m.sim.demeures!, soins: [...connus.values()] };
  return tombent;
}
const sansAttente = ({ attend: _attend, ...s }: SoinMaison): SoinMaison => s;
const ecrireSoin = (m: Monde, s: SoinMaison): void => void (m.sim.demeures = { ...m.sim.demeures!, soins: [...m.sim.demeures!.soins.filter((x) => x.id !== s.id), s] });
/** La visite est faite : elle garde la maison dans l'état où elle est, et reprend ce que l'année lui avait ôté. Elle ne répare pas une maison déjà abîmée. */
export function soigner(m: Monde, id: string): void {
  const [s, h] = [soinDe(m.sim, id), parIdentifiant(m.etat.maisons).get(id)];
  const { [id]: _faite, ...visites } = incidentsDe(m).visites;
  ecrireIncidents(m, { visites });
  if (!s || !h) return;
  const debut = DEBUTS_ETAT[ETATS_MAISON.indexOf(etatSelon(s.usure))]!;
  ecrireSoin(m, { ...sansAttente(s), usure: Math.max(debut, s.usure - 1 / ANS_AVANT_RUINE[matiereDe(h)]), soin: Math.floor(m.jour) });
}
/** Réparée : comme neuve, et entretenue de ce jour. */
export function remettreANeuf(m: Monde, id: string): void {
  if (!m.sim.demeures) return;
  const { [id]: _faite, ...visites } = incidentsDe(m).visites;
  ecrireIncidents(m, { visites });
  const s = soinDe(m.sim, id);
  if (s) ecrireSoin(m, { ...sansAttente(s), usure: 0, soin: Math.floor(m.jour) });
}

// ───────────── Réparer : les murs, avec le toit ─────────────

const plusUn = (c: Contenu): Contenu => Object.fromEntries(entrees(c).flatMap(([r, q]) => (q > 0.05 ? [[r, Math.max(1, Math.ceil(q - 1e-6))]] : [])));
const pleinsPrix = new WeakMap<PlanMaison, Contenu>();
/** Ce que les murs demandent quand ils sont délabrés, étages compris. */
function pleinPrix(h: PlanMaison): Contenu {
  let r = pleinsPrix.get(h);
  if (r) return r;
  const tout: Record<string, number> = {};
  for (const n of [h, ...niveauxBatis(h)]) for (const p of planDe(n).values()) {
    if (!/^[^/]+\/(mur|cloison)\//.test(p.cle)) continue;
    for (const [res, q] of entrees(p.materiaux)) if (!NE_S_USE_PAS.includes(res)) tout[res] = (tout[res] ?? 0) + q * p.quantite * PART_DES_MURS[matiereDe(h)];
  }
  pleinsPrix.set(h, (r = tout as Contenu));
  return r;
}
const meublesAbimes = (etat: EtatJeu, id: string): Contenu => {
  const tout: Record<string, number> = {};
  for (const f of etat.meubles) if (f.maisonId === id) { try { for (const [r, q] of entrees(recetteMeuble(f.type).materiaux)) if (MEUBLES_ABIMES.ressources.includes(r)) tout[r] = (tout[r] ?? 0) + q * MEUBLES_ABIMES.part; } catch { /* un meuble sans recette ne demande rien */ } }
  return tout as Contenu;
};
export interface Murs {
  etat: EtatMaison;
  besoin: Contenu;
  heures: number;
}
/** Ce que les murs ajoutent à la réparation du toit ; null : ils sont comme neufs, ou ce n'est pas au joueur de les tenir. */
export function mursAReparer(m: Lu, h: PlanMaison): Murs | null {
  const etat = etatDe(m.sim, h.id);
  if (!m.sim.demeures || etat === 'neuve' || etat === 'ruine' || gardienDe(m, h.id) !== 'joueur') return null;
  const { part, jours } = REPARATION[etat];
  const tout: Record<string, number> = {};
  for (const [r, q] of entrees(pleinPrix(h))) tout[r] = q * part;
  if (etat === 'delabree') for (const [r, q] of entrees(meublesAbimes(m.etat, h.id))) tout[r] = (tout[r] ?? 0) + q;
  return { etat, besoin: plusUn(tout as Contenu), heures: jours * HEURES_JOURNEE };
}
export const ensemble = (a: Contenu, b: Contenu): Contenu => entrees(b).reduce<Contenu>((s, [r, q]) => ({ ...s, [r]: (s[r] ?? 0) + q }), a);

const pluriel = (n: number, un: string): string => `${n} ${un}${n > 1 ? 's' : ''}`;
/** « 2 ans », « 30 jours ». */
export const enAnnees = (jours: number): string => (jours >= JOURS_ANNEE ? pluriel(Math.round(jours / JOURS_ANNEE), 'an') : pluriel(Math.max(1, Math.ceil(jours - 1e-6)), 'jour'));
/** Où en est une maison : son état, et ce qui l'attend si personne ne fait rien. Null : ce lot n'est pas là, ou la maison n'est pas au joueur. */
export interface VueVieillir {
  etat: EtatMaison;
  /** 0 neuve, 1 en ruine. */
  usure: number;
  /** L'état d'après, et les jours avant d'y arriver sans aucun soin. */
  suite: EtatMaison;
  jours: number;
  /** Elle vieillit en ce moment. */
  vieillit: boolean;
  /** Jours avant la prochaine visite de l'année ; 0 : elle est à faire. */
  visite: number;
  /** La visite manque depuis tant de jours. */
  manque?: number;
  /** Le joueur l'entretient lui-même. */
  moi: boolean;
  /** Il y a des gens pour le faire. */
  gens: boolean;
  phrase: string;
}
export function vieillirDe(m: Monde, id: string): VueVieillir | null {
  const h = parIdentifiant(m.etat.maisons).get(id);
  if (!m.sim.demeures || !h || !estCouverte(m.etat, h) || gardienDe(m, id) !== 'joueur') return null;
  const s = soinDe(m.sim, id);
  const usure = s?.usure ?? 0;
  const etat = etatSelon(usure);
  const rang = Math.min(ETATS_MAISON.length - 1, ETATS_MAISON.indexOf(etat) + 1);
  const repit = s ? joursDeRepit(s, m.jour) : 0;
  const jours = repit + Math.max(0, DEBUTS_ETAT[rang]! - usure) / parJour(m.sim, h);
  const suite = ETATS_MAISON[rang]!;
  return {
    etat, usure, suite, jours, vieillit: repit <= 0, visite: s ? Math.max(0, s.soin + JOURS_ANNEE - m.jour) : JOURS_ANNEE, ...(s?.attend !== undefined && s.attend > s.soin && { manque: m.jour - s.attend }), moi: !!s?.moi,
    gens: m.sim.personnes.some((p) => p.statut === 'solde'),
    phrase: `${nomDuBatiment(m.etat, id)} est ${NOMS_ETAT[etat]} : ${NOMS_ETAT[suite]} dans ${enAnnees(jours)} sans soin.`,
  };
}

// ───────────── La visite de l'année, et tous les travaux des maisons ─────────────

/** « d:maison/visite/<maison> », « d:maison/incident/<id> », « d:maison/ruine/<maison> ». */
export const CLE_MAISON = 'd:maison/';
/** Où se tenir : au pied du mur, dehors. */
export function auPied(m: Monde, h: PlanMaison): Pick<Travail, 'x' | 'y' | 'portee' | 'regard'> {
  const ou = tourDe(m.etat, h)[0] ?? { x: h.x, y: h.y };
  return { x: ou.x, y: ou.y, portee: 1.4, regard: centreDeGravite(contoursMonde(h)) };
}
function visite(m: Monde, id: string): Travail | null {
  const [s, h] = [soinDe(m.sim, id), parIdentifiant(m.etat.maisons).get(id)];
  if (!s || !h || !visiteDue(s, m.jour) || etatSelon(s.usure) === 'ruine' || !estCouverte(m.etat, h) || gardienDe(m, id) !== 'joueur') return null;
  // On répare déjà : la visite se fait avec.
  if (m.sim.taches.some((t) => t.genre === 'reparer' && t.objetId === `toit:${id}`)) return null;
  return { cle: `${CLE_MAISON}visite/${id}`, genre: 'entretenir_maison', priorite: 2, ...auPied(m, h), heures: VISITE.heures, fait: incidentsDe(m).visites[id] ?? 0, ensemble: VISITE.ensemble };
}
const lireCle = (reste: string): [quoi: string, id: string] => { const i = reste.indexOf('/'); return [reste.slice(0, i), reste.slice(i + 1)]; };
export function travailMaison(m: Monde, reste: string): Travail | null {
  const [quoi, id] = lireCle(reste);
  return quoi === 'visite' ? visite(m, id) : quoi === 'incident' ? travailIncident(m, id) : quoi === 'ruine' ? travailRuine(m, id) : null;
}
export function travauxMaisons(m: Monde): Travail[] {
  const d = m.sim.demeures!;
  return [
    ...d.soins.flatMap((s) => (visiteDue(s, m.jour) ? visite(m, s.id) ?? [] : [])), ...(d.incidents?.liste ?? []).flatMap((x) => travailIncident(m, x.id) ?? []),
    ...(d.incidents?.debris ?? []).flatMap((x) => (x.demande ? travailRuine(m, x.id) ?? [] : [])),
  ];
}
export function ouvrerMaison(m: Monde, t: Travail, heures: number): boolean {
  const [quoi, id] = lireCle(t.cle.slice(CLE_MAISON.length));
  if (quoi === 'incident') return ouvrerIncident(m, t, id, heures);
  if (quoi === 'ruine') return ouvrerRuine(m, t, id, heures);
  const fait = t.fait + heures;
  if (fait < t.heures - 1e-9) { ecrireIncidents(m, { visites: { ...incidentsDe(m).visites, [id]: fait } }); return false; }
  soigner(m, id);
  return true;
}

/** Ce travail est-il celui de « Entretenir les maisons » ? Les réparations demandées en font partie. */
export const estEntretien = (t: Pick<Travail, 'genre' | 'ouvrage'>): boolean => t.genre === 'entretenir_maison' || t.ouvrage === 'entretenir_maison';
/**
 * Qui s'y met de lui-même : celui qui l'a dans sa liste d'abord ; si personne ne l'a, ceux qui sont libres. Le personnage du joueur, seulement pour une
 * maison dont il a dit qu'il s'occupait, ou pour ce qu'on lui a demandé. `confie` : ce travail est-il dans la liste de cette personne ?
 */
export function sEnCharge(m: Monde, p: Personne, t: Travail, confie: (q: Personne) => boolean): boolean {
  const moi = t.cle.startsWith(`${CLE_MAISON}visite/`) && !!soinDe(m.sim, t.cle.slice(`${CLE_MAISON}visite/`.length))?.moi;
  if (p.statut === 'joueur') return moi || t.genre !== 'entretenir_maison' || confie(p);
  return !moi && (confie(p) || !m.sim.personnes.some((q) => q.id !== p.id && q.statut === 'solde' && q.alite === undefined && confie(q)));
}
/** « Je m'en occupe » : le joueur fait lui-même les visites de cette maison, ou les rend à ses gens. */
export const entretenirMoiMeme = (etat: EtatJeu, maisonId: string, oui = true): ResultatTache =>
  commander(etat, (m) => {
    const h = parIdentifiant(m.etat.maisons).get(maisonId);
    if (!m.sim.demeures || !h || gardienDe(m, maisonId) !== 'joueur') return { raison: 'Cette maison n’est pas à toi d’entretenir.' };
    const s: SoinMaison = soinDe(m.sim, maisonId) ?? { id: maisonId, usure: 0, soin: Math.floor(m.jour), attend: Math.floor(m.jour), pieces: h.pieces.map((p) => p.id) };
    if (!!s.moi === oui) return undefined;
    const { moi: _moi, ...reste } = s;
    ecrireSoin(m, oui ? { ...reste, moi: true } : reste);
    return undefined;
  });
