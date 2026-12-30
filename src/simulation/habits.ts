import type { EtatJeu } from '../jeu/contrat';
import { meubleDe } from './bati';
import { ESTIME_HABITS_MAX, HABITS, type IdHabit, IDS_HABITS } from './donnees/habits';
import { type Monde, noter, quantite } from './monde';
import { logementDe } from './roche';
import { poserASol, prendre } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * LES HABITS (chapitre 6). Cousus à la table de couture (`donnees/fours.ts`), rangés avec les étoffes, donnés à quelqu'un depuis sa fiche, comme le manteau de
 * fourrure, avec lequel ils s'ajoutent. Ils ne s'usent pas. `simulation.roles.habits` n'existe qu'une fois le premier donné : sans lui, rien ne change, au bit près.
 *
 * COMPTES : donné, un habit quitte les réserves (`utilise`) ; repris parce qu'on en met un autre, il revient à terre (`rendu`).
 */
type Sim = Pick<Monde, 'sim'>;
const ecrire = (m: Monde, habits: Readonly<Record<string, IdHabit>>): void => void (m.sim.roles = { ...m.sim.roles!, habits });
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
const sansArticle = (h: IdHabit): string => { const x = HABITS[h].un.replace(/^(?:des|un) /, ''); return /^h/.test(x) ? `d’${x}` : `de ${x}`; };
/** Un habit porté sans que personne l'ait cousu ici : offert à l'entrée de la règle, ou celui d'un conjoint qui arrive (`tenue.ts`). Déclaré au départ, et porté aussitôt. */
export function porterDepuisLeDebut(m: Monde, id: string, habit: IdHabit): void {
  noter(m, 'depart', habit, 1);
  noter(m, 'utilise', habit, 1);
  ecrire(m, { ...m.sim.roles!.habits, [id]: habit });
}
export interface VueHabits {
  /** Celui qu'elle porte ; absent : aucun. */
  porte?: IdHabit;
  /** Les autres sortes que l'on a en réserve, et combien. */
  offres: readonly { habit: IdHabit; la: number }[];
}
const enReserve = (m: Sim, h: IdHabit): number => Math.floor(m.sim.stocks.reduce((n, s) => n + (s.genre === 'foyer' ? 0 : quantite(s.contenu, h)), 0) + 1e-6);
/** Null : ce n'est pas quelqu'un de chez toi, ou il n'y a rien à en dire. */
export function vueHabits(m: Sim, id: string): VueHabits | null {
  const p = m.sim.personnes.find((x) => x.id === id);
  if (!m.sim.roles || !p || p.statut === 'libre') return null;
  const porte = habitDe(m, id);
  const offres = IDS_HABITS.filter((h) => h !== porte).flatMap((h) => { const la = enReserve(m, h); return la ? [{ habit: h, la }] : []; });
  return porte || offres.length ? { ...(porte && { porte }), offres } : null;
}
/** Donner un habit des réserves. Celui d'avant revient à ses pieds, entier : il se range, se donne à un autre ou se vend. */
export const donnerHabit = (recu: EtatJeu, id: string, habit: IdHabit): ResultatTache =>
  commander(recu, (m) => {
    const p = m.sim.personnes.find((x) => x.id === id);
    if (!m.sim.roles || !p || p.statut === 'libre' || !Object.hasOwn(HABITS, habit)) return { raison: 'On ne peut pas lui donner d’habit.' };
    const avant = habitDe(m, id);
    if (avant === habit) return { raison: 'C’est déjà ce qu’on lui voit sur le dos.' };
    if (!enReserve(m, habit)) return { raison: `Tu n’as pas ${sansArticle(habit)} en réserve : on en coud sur une table de couture.` };
    let reste = 1;
    for (const s of [...m.sim.stocks]) {
      const n = s.genre === 'foyer' ? 0 : Math.min(reste, quantite(s.contenu, habit));
      if (n > 0) { prendre(m, s, habit, n); reste -= n; }
    }
    noter(m, 'utilise', habit, 1);
    if (avant) {
      noter(m, 'rendu', avant, 1);
      poserASol(m, avant, 1, p.x, p.y, p.etage);
    }
    ecrire(m, { ...m.sim.roles.habits, [id]: habit });
    const toi = p.statut === 'joueur';
    return { avis: `${toi ? 'Tu portes' : `${p.nom} porte`} maintenant ${HABITS[habit].un}.${avant ? ` L’habit d’avant est à ${toi ? 'tes' : 'ses'} pieds : il se range ou se donne à un autre.` : ''}` };
  });
