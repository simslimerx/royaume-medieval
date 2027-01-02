import { IDS_BIJOUX, estBijou } from '../donnees/recettes';
import { de } from '../economie/elision';
import type { EtatJeu } from '../jeu/contrat';
import { gardeEnGage } from './bijoux';
import { rendreSesBougies } from './bougies';
import { meubleDe } from './bati';
import { ESTIME_HABITS_MAX, HABITS, type IdHabit, type IdPorte, IDS_HABITS, PLACES, PORTABLES, type Place } from './donnees/habits';
import type { Personne } from './contrat';
import type { Sexe } from './familles-etat';
import { type Monde, changer, noter, quantite, remplacer } from './monde';
import { logementDe } from './roche';
import { deposer, placePour, poserASol, prendre } from './stocks';
import { type ResultatTache, commander } from './taches';
import { reserveFermee, reservePour } from './travaux';

/**
 * LES HABITS (chapitre 6). Cousus à la table de couture (`donnees/fours.ts`), rangés avec les étoffes, donnés à quelqu'un depuis sa fiche. Le manteau de
 * fourrure se met par-dessus : les deux s'ajoutent. Ils ne s'usent pas. `simulation.roles.habits` n'existe qu'une fois le premier donné : sans lui, rien ne change, au bit près.
 *
 * COMPTES : mis, il quitte les réserves (`utilise`) ; enlevé, il y retourne ou reste dans les bras (`rendu`).
 */
type Sim = Pick<Monde, 'sim'>;
export const placeDe = (o: IdPorte): Place => PORTABLES[o].place;
const unDe = (o: IdPorte): string => PORTABLES[o].un;
/** Ce que quelqu'un porte à cette place. */
export function porte(m: Sim, id: string, place: Place): IdPorte | undefined {
  const r = m.sim.roles;
  return place === 'habit' ? r?.habits?.[id] : place === 'manteau' ? r?.fourres?.[id] : r?.parures?.[id]?.[place];
}
/** Écrit ce qu'il porte ; null : plus rien. Aucun compte ici. */
function vetir(m: Monde, id: string, place: Place, o: IdPorte | null): void {
  const r = m.sim.roles!;
  const sauf = <T>(l: Readonly<Record<string, T>> | undefined): Record<string, T> => { const { [id]: _avant, ...autres } = l ?? {}; return autres; };
  if (place === 'habit') m.sim.roles = { ...r, habits: { ...sauf(r.habits), ...(o && { [id]: o as IdHabit }) } };
  else if (place === 'manteau') m.sim.roles = { ...r, fourres: { ...sauf(r.fourres), ...(o && { [id]: 'manteaux' as const }) } };
  else {
    const { [place]: _avant, ...reste } = r.parures?.[id] ?? {};
    const siennes = { ...reste, ...(o && { [place]: o }) };
    m.sim.roles = { ...r, parures: { ...sauf(r.parures), ...(Object.keys(siennes).length && { [id]: siennes }) } };
  }
}
const froidDe = (m: Sim, id: string, place: Place): number => { const o = porte(m, id, place); return o ? PORTABLES[o].froid : 0; };
/** Part du froid qu'arrêtent, dehors, son manteau et ce qu'il a sur la tête. */
export const abriDehors = (m: Sim, id: string): number => (m.sim.roles ? 1 - (1 - froidDe(m, id, 'manteau')) * (1 - froidDe(m, id, 'tete')) : 0);
export const habitDe = (m: Sim, id: string): IdHabit | undefined => m.sim.roles?.habits?.[id];
/** Part du froid qu'arrête son habit. */
export const abriDeLHabit = (m: Sim, id: string): number => { const h = habitDe(m, id); return h ? HABITS[h].froid : 0; };
/** Combien de fois plus longtemps elle peut geler avant un rhume. */
export const santeDeLHabit = (m: Sim, id: string): number => { const h = habitDe(m, id); return h ? HABITS[h].sain : 1; };
/** Part du bois que le feu de ce logement épargne : la moyenne de ceux qui y dorment. */
export function boisDesHabits(m: Pick<Monde, 'etat' | 'sim'>, logement: string): number {
  if (!m.sim.roles?.habits) return 0;
  let [n, somme] = [0, 0];
  for (const p of m.sim.personnes) {
    const lit = p.statut === 'libre' ? undefined : meubleDe(m.etat, p.lit);
    if (!lit || logementDe(m.etat, lit) !== logement) continue;
    n++;
    const h = habitDe(m, p.id);
    if (h) somme += HABITS[h].bois;
  }
  return n ? somme / n : 0;
}
/** Estime gagnée par jour grâce aux beaux habits des gens du joueur. */
export function estimeDesHabits(m: Sim): number {
  const l = m.sim.roles?.habits;
  return l ? Math.min(ESTIME_HABITS_MAX, m.sim.personnes.reduce((n, p) => { const h = p.statut === 'libre' ? undefined : l[p.id]; return n + (h ? HABITS[h].estime : 0); }, 0)) : 0;
}
/** « d’habit chaud », « de vêtements ». */
const sansArticle = (o: IdPorte): string => de(unDe(o).replace(/^(?:des|une?) /, ''));
/** Un habit porté sans que personne l'ait cousu ici : offert à l'entrée de la règle (`tenue.ts`). Déclaré au départ, porté aussitôt, et hors de l'avoir (`dons`). */
export function porterDepuisLeDebut(m: Monde, id: string, o: IdPorte): void {
  noter(m, 'depart', o, 1);
  noter(m, 'utilise', o, 1);
  vetir(m, id, placeDe(o), o);
  const { dons } = m.sim.roles!;
  m.sim.roles = { ...m.sim.roles!, dons: { ...dons, [o]: (dons?.[o] ?? 0) + 1 } };
}
export interface VueHabits {
  /** Celui qu'elle porte ; absent : aucun. */
  porte?: IdHabit;
  /** Les autres sortes que l'on a en réserve, et combien. */
  offres: readonly { habit: IdHabit; la: number }[];
}
/** Combien l'on en a à lui mettre : dans les réserves, et dans ses propres bras. Un bijou en gage ne se met pas. */
export const enReserve = (m: Sim, o: IdPorte, id?: string): number => Math.floor(m.sim.stocks.reduce((n, s) => n + (s.genre === 'foyer' ? 0 : quantite(s.contenu, o)), quantite(m.sim.personnes.find((p) => p.id === id)?.porte ?? {}, o)) + 1e-6) - gardeEnGage(m, o);
/** Null : ce n'est pas quelqu'un de chez toi, ou il n'y a rien à en dire. */
export function vueHabits(m: Sim, id: string): VueHabits | null {
  const p = m.sim.personnes.find((x) => x.id === id);
  if (!m.sim.roles || !p || p.statut === 'libre') return null;
  const porte = habitDe(m, id);
  const offres = IDS_HABITS.filter((h) => h !== porte).flatMap((h) => { const la = enReserve(m, h, id); return la ? [{ habit: h, la }] : []; });
  return porte || offres.length ? { ...(porte && { porte }), offres } : null;
}
/** Ce qu'on enlève retourne là où il se range ; sans place, il reste dans les bras de celui qui le portait, qui le rangera. Vrai : c'est rangé. */
function rendre(m: Monde, id: string, o: IdPorte): boolean {
  const p = m.sim.personnes.find((x) => x.id === id)!;
  noter(m, 'rendu', o, 1);
  const s = reservePour(m, o, 1, p);
  if (s && placePour(m.etat, s, o) >= 1 - 1e-6) { deposer(m, s, o, 1); return true; }
  remplacer(m.sim.personnes, { ...p, porte: changer(p.porte, o, 1) });
  return false;
}
/** « tes bras : il n’y a plus de place pour le ranger » ; ou ce qui ferme l'armoire où il irait. */
function dansLesBras(m: Monde, id: string, o: IdPorte): string {
  const p = m.sim.personnes.find((q) => q.id === id)!;
  const ferme = reserveFermee(m, o, p);
  return `${p.statut === 'joueur' ? 'tes' : 'ses'} bras : ${ferme ? `${ferme.charAt(0).toLowerCase()}${ferme.slice(1).replace(/\.$/, '').replace(' : ', ', ')}` : 'il n’y a plus de place pour le ranger'}`;
}
/** Prend cette chose des réserves, sinon dans ses propres bras, et la lui met. À n'appeler que si `enReserve` en compte une. Rend celle d'avant. */
function enfiler(m: Monde, id: string, o: IdPorte): { avant?: IdPorte; range?: boolean } {
  let reste = 1;
  for (const s of [...m.sim.stocks]) {
    const n = s.genre === 'foyer' ? 0 : Math.min(reste, quantite(s.contenu, o));
    if (n > 0) { prendre(m, s, o, n); reste -= n; }
  }
  const p = m.sim.personnes.find((x) => x.id === id)!;
  if (reste > 0) remplacer(m.sim.personnes, { ...p, porte: changer(p.porte, o, -reste) });
  noter(m, 'utilise', o, 1);
  const place = placeDe(o);
  const avant = porte(m, id, place);
  const range = avant && rendre(m, id, avant);
  vetir(m, id, place, o);
  return avant ? { avant, range: !!range } : {};
}
/** Une seule fois, dans une partie d'avant : les meilleurs bijoux que l'on possède vont aux places libres du personnage. Combien il en a mis. */
export function parerDOffice(m: Monde, id: string): number {
  let n = 0;
  for (const place of ['tete', 'cou', 'poignet', 'doigt'] as const) {
    if (porte(m, id, place)) continue;
    const b = IDS_BIJOUX.filter((x) => placeDe(x) === place && enReserve(m, x, id) >= 1).sort((x, y) => PORTABLES[y].estime - PORTABLES[x].estime)[0];
    if (b) { enfiler(m, id, b); n++; }
  }
  return n;
}
/** Tout ce qu'il porte, dans l'ordre des places. */
const surLui = (m: Sim, id: string): IdPorte[] => (Object.keys(PLACES) as Place[]).flatMap((place) => porte(m, id, place) ?? []);
/** Qui s'éteint, est renvoyé ou s'en va laisse tout ce qu'il portait, habit, manteau, coiffe et bijoux : en réserve, ou à terre près de `ou` si rien n'a de place. */
export function toutRendre(m: Monde, id: string, ou: Pick<Personne, 'x' | 'y' | 'etage'>): void {
  rendreSesBougies(m, id, ou);
  for (const o of surLui(m, id)) {
    noter(m, 'rendu', o, 1);
    const s = reservePour(m, o, 1, ou);
    if (s && placePour(m.etat, s, o) >= 1 - 1e-6) deposer(m, s, o, 1); else poserASol(m, o, 1, ou.x, ou.y, ou.etage);
    vetir(m, id, placeDe(o), null);
  }
}
/** Un enfant qui fonde sa famille garde ce qu'il porte, sauf ses bougies : cela sort de chez toi avec lui, et reste compté comme `utilise`. Rend ce qu'il emporte. */
export function toutEmporter(m: Monde, id: string): readonly IdPorte[] {
  const p = m.sim.personnes.find((x) => x.id === id);
  if (p) rendreSesBougies(m, id, p);
  const l = surLui(m, id);
  for (const o of l) vetir(m, id, placeDe(o), null);
  return l;
}
/** « un habit chaud, un chapeau de feutre et un anneau d’argent ». */
const direPortes = (l: readonly IdPorte[]): string => l.map(unDe).join(', ').replace(/, ([^,]*)$/, ' et $1');
/** « Elle garde ce qu’elle porte : un habit chaud. » ; vide s'il ne porte rien de toi. */
export const direEmporte = (l: readonly IdPorte[], sexe: Sexe): string => (l.length ? ` ${sexe === 'femme' ? 'Elle garde ce qu’elle' : 'Il garde ce qu’il'} porte : ${direPortes(l)}.` : '');
const chezToi = (m: Monde, id: string): Personne | undefined => (m.sim.roles ? m.sim.personnes.find((x) => x.id === id && x.statut !== 'libre') : undefined);
/** Mettre une chose des réserves, à sa place. Celle d'avant se range (`rendre`). */
export const mettreSurLui = (recu: EtatJeu, id: string, o: IdPorte): ResultatTache =>
  commander(recu, (m) => {
    const p = chezToi(m, id);
    if (!p || !Object.hasOwn(PORTABLES, o)) return { raison: 'Cela ne peut pas se mettre.' };
    const place = placeDe(o);
    const avant = porte(m, id, place);
    if (avant === o) return { raison: 'C’est déjà ce qu’on lui voit porter.' };
    if (enReserve(m, o, id) < 1) return { raison: `Tu n’as pas ${sansArticle(o)} ${estBijou(o) ? 'que l’on puisse mettre : l’orfèvre en fait' : 'en réserve : on en coud sur une table de couture'}.` };
    const { range } = enfiler(m, id, o);
    const toi = p.statut === 'joueur';
    return { avis: `${toi ? 'Tu portes' : `${p.nom} porte`} maintenant ${unDe(o)}.${avant ? ` Ce qu’il y avait avant ${range ? 'est retourné en réserve' : `est dans ${dansLesBras(m, id, avant)}`}.` : ''}` };
  });
/** Enlever ce qu'il porte à cette place. */
export const enlever = (recu: EtatJeu, id: string, place: Place): ResultatTache =>
  commander(recu, (m) => {
    const p = chezToi(m, id);
    const o = p && porte(m, id, place);
    if (!p || !o) return { raison: 'Il n’y a rien à enlever.' };
    const range = rendre(m, id, o);
    vetir(m, id, place, null);
    const toi = p.statut === 'joueur';
    return { avis: `${toi ? 'Tu enlèves' : `${p.nom} enlève`} ${unDe(o)}. ${range ? 'C’est retourné en réserve' : `C’est dans ${dansLesBras(m, id, o)}`}.` };
  });
