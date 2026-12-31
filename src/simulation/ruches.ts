import type { IdMetier } from '../donnees/metiers';
import { quantiteEnClair } from '../economie';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { croissanceDe } from '../modele/croissance';
import { rayonGenant } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { estFait } from './bati';
import type { Contenu, Personne } from './contrat';
import { FLEURS, RUCHER, RUCHES } from './donnees/elevage';
import type { EtatRuche } from './elevage-etat';
import { MINUTES_JOUR, type Monde, entrees, noter, quantite } from './monde';
import { poserASol } from './stocks';
import type { Travail } from './travaux';

/**
 * Les ruches, que l'on pose depuis longtemps, donnent enfin leur cire et leur miel : une fois l'an, à la fin de l'été, s'il y a des fleurs tout près. On ne retient de chacune
 * que le jour où on l'a vue la première fois et l'année de sa dernière récolte. Un pays sans ruche ne retient rien, et rien n'y change.
 *
 * COMPTES. Ce que garde la ruche n'est encore à personne : cela entre dans les comptes (`recolte`) quand quelqu'un le prend, comme les œufs du nid.
 * Travaux : « d:elevage/ruche/<objet> » (`elevage.ts` les reçoit et les passe ici).
 */
const CLE = 'd:elevage/ruche/';
const METIER: IdMetier = 'apiculteur';
export const estRuche = (type: string): boolean => Object.hasOwn(RUCHES, type);
const poseesDe = (etat: EtatJeu): ExterieurPose[] => etat.exterieurs.filter((e) => estRuche(e.type) && estFait(etat, e.id));
const suivies = (m: Monde): readonly EtatRuche[] => m.sim.elevage?.ruches ?? [];
const suivie = (m: Monde, id: string): EtatRuche | undefined => suivies(m).find((r) => r.id === id);
const ecrire = (m: Monde, ruches: readonly EtatRuche[]): void => { const { ruches: _avant, ...reste } = m.sim.elevage!; m.sim.elevage = { ...reste, ...(ruches.length && { ruches }) }; };
const changer = (m: Monde, r: EtatRuche): void => ecrire(m, suivies(m).map((x) => (x.id === r.id ? r : x)));

/** Des fleurs assez près pour les abeilles ? */
export const fleuriAutour = (etat: EtatJeu, p: Vec): boolean =>
  etat.exterieurs.some((e) => FLEURS.has(e.type) && Math.hypot(e.x - p.x, e.y - p.y) <= RUCHER.fleurs && estFait(etat, e.id) && croissanceDe(etat, e.id)?.fiche.fruits !== 0) || etat.traces.some((t) => FLEURS.has(t.type) && t.trace.some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= RUCHER.fleurs) && estFait(etat, t.id));

/** Une fois par heure (`tenirElevage`) : les ruches neuves entrent dans la liste, celles qu'on a enlevées en sortent. */
export function tenirRuches(m: Monde): void {
  const la = poseesDe(m.etat);
  if (!la.length && !suivies(m).length) return;
  if (la.length === suivies(m).length && la.every((e) => suivie(m, e.id))) return;
  ecrire(m, la.map((e) => suivie(m, e.id) ?? { id: e.id, depuis: m.sim.pas }));
}
const enSaison = (m: Monde): boolean => (m.climat.saison === 'ete' && m.climat.jourDeSaison >= RUCHER.des) || m.climat.saison === 'automne';
/** Pleine : c'est la saison, elle n'a pas encore donné cette année, elle est là depuis assez longtemps, et elle a eu des fleurs. */
const pleine = (m: Monde, e: ExterieurPose): boolean => { const r = suivie(m, e.id); return !!r && enSaison(m) && r.annee !== m.climat.annee && m.sim.pas - r.depuis >= RUCHER.neuve * MINUTES_JOUR && fleuriAutour(m.etat, e); };

/** S'il y a un apiculteur, c'est son affaire : lui seul en tire tout. Un ordre du joueur passe avant. */
function reserve(m: Monde, cle: string): Pick<Travail, 'pour'> {
  const qui = m.sim.personnes.some((p) => p.ordres.some((o) => o.cle === cle)) ? undefined : m.sim.personnes.find((p) => p.statut === 'solde' && p.vocation === METIER && saitFaire(p));
  return qui ? { pour: qui.id } : {};
}
export function travailRuche(m: Monde, id: string): Travail | null {
  const e = m.etat.exterieurs.find((x) => x.id === id);
  if (!e || !estRuche(e.type) || !estFait(m.etat, id) || !pleine(m, e)) return null;
  const { heures } = RUCHES[e.type]!;
  return { cle: CLE + id, genre: 'recolter_ruche', priorite: 2, x: e.x, y: e.y, portee: rayonGenant(e) + 0.95, heures, fait: Math.min(heures, suivie(m, id)!.fait ?? 0), ensemble: 1, ...reserve(m, CLE + id) };
}
export const travauxRuches = (m: Monde): Travail[] => suivies(m).flatMap((r) => travailRuche(m, r.id) ?? []);
const saitFaire = (p: Personne | undefined): boolean => p?.metiers[METIER] !== undefined;
export function ouvrerRuche(m: Monde, t: Travail, fait: number, fini: boolean): boolean {
  const id = t.cle.slice(CLE.length);
  const [e, r] = [m.etat.exterieurs.find((x) => x.id === id), suivie(m, id)];
  if (!e || !r) return true;
  if (!fini) return changer(m, { ...r, fait }), false;
  const { fait: _fait, ...reste } = r;
  const qui = m.sim.personnes.find((p) => p.activite.cle === t.cle && p.activite.genre === 'travailler');
  for (const [x, q] of entrees(saitFaire(qui) ? RUCHES[e.type]!.main : RUCHES[e.type]!.sans)) {
    noter(m, 'recolte', x, q);
    poserASol(m, x, q, e.x, e.y + rayonGenant(e) + 0.6);
  }
  changer(m, { ...reste, annee: m.climat.annee });
  return true;
}
/** Pains de cire que donnent en un an les ruches qui ont déjà donné, l'an dernier ou cette année, et qui sont toujours là. */
export function cireParAn(m: Pick<Monde, 'sim' | 'etat' | 'climat'>): number {
  const sait = m.sim.personnes.some((p) => p.statut !== 'libre' && saitFaire(p));
  return (m.sim.elevage?.ruches ?? []).reduce((n, r) => {
    const e = r.annee !== undefined && r.annee >= m.climat.annee - 1 ? m.etat.exterieurs.find((x) => x.id === r.id) : undefined;
    const f = e && RUCHES[e.type];
    return n + (f ? quantite(sait ? f.main : f.sans, 'cire') : 0);
  }, 0);
}

const dire = (c: Contenu): string => entrees(c).map(([r, q]) => quantiteEnClair(r, q)).join(' et ');
/** À la fin de l'été, une seule fois pour toutes ; et la ruche sans fleurs, au printemps, quand on peut encore en planter. */
export function alertesRuches(m: Monde): Alerte[] {
  const la = poseesDe(m.etat).filter((e) => suivie(m, e.id));
  if (!la.length) return [];
  const seul = !m.sim.personnes.some((p) => p.statut === 'solde');
  const pleines = la.filter((e) => pleine(m, e));
  if (pleines.length && seul) return [{ id: 'ruches', niveau: 'info', phrase: `${pleines.length > 1 ? `Tes ${pleines.length} ruches sont pleines` : 'Ta ruche est pleine'} de cire et de miel : touche-${pleines.length > 1 ? 'les' : 'la'} avant l’hiver.`, ou: { x: pleines[0]!.x, y: pleines[0]!.y } }];
  const nues = m.climat.saison === 'printemps' ? la.filter((e) => !fleuriAutour(m.etat, e)) : [];
  return nues.length ? [{ id: 'ruches_fleurs', niveau: 'info', phrase: `${nues.length > 1 ? `${nues.length} ruches n’ont` : 'Une ruche n’a'} pas de fleurs à moins de ${RUCHER.fleurs} m : plantes-en, et elle${nues.length > 1 ? 's donneront' : ' donnera'} de la cire et du miel à la fin de l’été.`, ou: { x: nues[0]!.x, y: nues[0]!.y } }] : [];
}

export interface VueRuche {
  id: string;
  x: number;
  y: number;
  /** `pleine` : à récolter ; `faite` : déjà récoltée cette année ; `nue` : pas de fleurs assez près ; `neuve` : les abeilles s'installent ; `attend` : la saison n'est pas là. */
  etat: 'pleine' | 'faite' | 'nue' | 'neuve' | 'attend';
  /** Ce qu'elle donnera à qui s'en occupe chez soi ; et à un apiculteur, si c'est mieux. */
  donne: Contenu;
  avecLeMetier?: Contenu;
  heures: number;
  /** « d:elevage/ruche/… », à donner en ordre, quand elle est pleine. */
  cle?: string;
  /** Où en est la récolte commencée, 0..1. */
  part: number;
  phrase: string;
}
export function vueRuche(m: Monde, id: string): VueRuche | null {
  const e = m.etat.exterieurs.find((x) => x.id === id);
  if (!e || !estRuche(e.type) || !estFait(m.etat, id)) return null;
  const f = RUCHES[e.type]!;
  const r = suivie(m, id);
  const sait = m.sim.personnes.some((p) => p.statut !== 'libre' && saitFaire(p));
  const fleurs = fleuriAutour(m.etat, e);
  const t = travailRuche(m, id);
  const etat = t ? 'pleine' : !fleurs ? 'nue' : r?.annee === m.climat.annee ? 'faite' : !r || m.sim.pas - r.depuis < RUCHER.neuve * MINUTES_JOUR ? 'neuve' : 'attend';
  const donne = sait ? f.main : f.sans;
  return {
    id, x: e.x, y: e.y, etat, donne, ...(!sait && { avecLeMetier: f.main }), heures: f.heures, ...(t && { cle: t.cle }), part: t ? t.fait / t.heures : 0,
    phrase: { pleine: `Elle est pleine : ${dire(donne)}.`, faite: 'Récoltée cette année : elle se remplit jusqu’à la fin de l’été prochain.', nue: `Pas de fleurs à moins de ${RUCHER.fleurs} m : plantes-en. Un pommier n’en porte qu’après deux ans et demi.`, neuve: 'Les abeilles s’y installent.', attend: `Les abeilles travaillent : ${dire(donne)} à la fin de l’été.` }[etat],
  };
}
