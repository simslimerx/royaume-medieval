import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import { de } from '../economie/elision';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import { ID_JOUEUR } from './donnees/depart';
import { CHEZ_LE_CRAN, HABITS, HABIT_DU_CRAN, type IdHabit, JAMAIS_REFUSE, TENUE } from './donnees/habits';
import { villageDe } from './familles-compte';
import type { Famille } from './familles-etat';
import { degreDe, valeurMaison } from './familles-maisons';
import { habitDe, porterDepuisLeDebut } from './habits';
import { MINUTES_JOUR, type Monde } from './monde';
import { achetableAuNiveau } from './richesse';
import { estNourriture } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * L'HABIT AU NIVEAU DES GENS (chapitre 6, règle du créateur). Chacun attend de toi un habit de sa catégorie. Un cran trop bas : prix moins bons et un peu moins
 * d'estime. Deux crans ou plus, chez quelqu'un d'un rang au-dessus du tien : il ne te reçoit pas, à chaque fois, et dit quoi mettre. Jamais pour des vivres, du bois
 * ou des outils, ni avant de pouvoir coudre (`peutCoudre`), ni pour donner, aider, payer ou rendre un prêt : manquer ralentit, ne tue pas. Le marchand ambulant ne regarde pas l'habit ; le banquier reçoit
 * tout le monde. Rien ne tourne tant que `simulation.roles.tenue` est absent (`activerTenue`). Tous les nombres : `donnees/habits.ts`.
 */
type Lu = Pick<Monde, 'sim' | 'etat'>;
type Sim = Pick<Monde, 'sim'>;
const active = (m: Sim): boolean => !!m.sim.roles?.tenue;
const rangDe = (m: Sim): number => m.sim.richesse?.rang ?? 1;
export const cranDe = (m: Sim, id: string): number => { const h = habitDe(m, id); return h ? HABITS[h].cran : 1; };
const personne = (m: Sim, id: string | undefined): Monde['sim']['personnes'][number] | undefined => (id === undefined ? undefined : m.sim.personnes.find((p) => p.id === id));
const conjointDe = (m: Sim): Monde['sim']['personnes'][number] | undefined => personne(m, personne(m, ID_JOUEUR)?.parente?.conjoint);

// ───────────── Qui regarde, et ce qu'il attend ─────────────

export interface Regard {
  id: string;
  /** « Les Caron », « Le banquier ». */
  nom: string;
  plusieurs?: true;
  /** La catégorie d'habit qu'il attend, et son rang à lui : de 1 à 6. */
  attend: number;
  rang: number;
  /** Il reçoit tout le monde. */
  ouvert?: true;
}
/** La catégorie d'une famille : celle de sa maison. Sans maison à elle : gens de peu. */
export const cranDeFamille = (m: Lu, f: Famille): number => Math.min(6, Math.max(1, Math.ceil(degreDe(valeurMaison(m.etat, f)) / TENUE.parCran)));
export function regardDeFamille(m: Lu, f: Famille): Regard {
  const nom = { id: f.id, nom: `Les ${f.nom}`, plusieurs: true as const };
  if (f.metier === 'banquier') return { ...nom, attend: TENUE.banquier, rang: TENUE.banquier, ouvert: true };
  const cran = f.metier === 'boutiquier' ? TENUE.boutiquier : cranDeFamille(m, f);
  return { ...nom, attend: cran, rang: cran };
}
export const LE_BANQUIER: Regard = { id: 'banquier', nom: 'Le banquier', attend: TENUE.banquier, rang: TENUE.banquier, ouvert: true };
/** Il attend l'habit de TON rang : sinon, personne ne pourrait accepter son premier. */
export const leSeigneur = (m: Sim): Regard => ({ id: 'suzerain', nom: 'Le seigneur', attend: rangDe(m), rang: TENUE.seigneur });
/** Quelqu'un qui vient chez toi parce qu'il te croit de son monde. */
export const egal = (m: Sim, id: string, nom: string): Regard => ({ id, nom, attend: rangDe(m), rang: rangDe(m) });

// ───────────── Ce qu'il en pense ─────────────

/** `couple` : le moins bien vêtu des deux compte, pour ce que l'on reçoit ou décide à deux. */
const vus = (m: Sim, couple: boolean): string[] => { const c = couple ? conjointDe(m) : undefined; return c ? [ID_JOUEUR, c.id] : [ID_JOUEUR]; };
const ecartDe = (m: Sim, r: Regard | null, couple: boolean): number => (r && active(m) ? Math.max(0, r.attend - Math.min(...vus(m, couple).map((id) => cranDe(m, id)))) : 0);
/** Part ajoutée à ce que l'on paie, ou ôtée de ce que l'on reçoit. */
export const malusDe = (m: Sim, r: Regard | null, couple = false): number => TENUE.prix[Math.min(TENUE.prix.length - 1, ecartDe(m, r, couple))]!;
const EN_PEU_DE_MOTS = (cran: number): string => HABITS[HABIT_DU_CRAN[cran - 1]!].un;
/**
 * Un refus a toujours un remède : personne ne refuse tant que l'on ne peut pas poser de table de couture (niveau 7). Au même niveau, le marchand apporte la laine,
 * et l'on tanne le cuir. Le niveau tenu, sans compter l'avoir : `niveauDesChoses` n'est jamais plus bas.
 */
const peutCoudre = (m: Sim): boolean => !!m.sim.fours && (!m.sim.richesse || achetableAuNiveau('meuble/table_couture', m.sim.richesse.niveau));
/** Pourquoi il ne te reçoit pas, et quoi mettre ; null : il te reçoit. */
export function refusDeTenue(m: Sim, r: Regard | null, couple = false): string | null {
  if (!r || r.ouvert || r.rang <= rangDe(m) || ecartDe(m, r, couple) < TENUE.refus || !peutCoudre(m)) return null;
  const ilFaut = r.attend - TENUE.refus + 1;
  const mal = vus(m, couple).filter((id) => cranDe(m, id) < ilFaut);
  const autre = mal.find((id) => id !== ID_JOUEUR);
  const quoi = EN_PEU_DE_MOTS(ilFaut);
  const mets = !autre ? `mets au moins ${quoi}` : mal.length > 1 ? `mettez tous les deux au moins ${quoi}` : `${personne(m, autre)!.nom} doit mettre au moins ${quoi}`;
  return `${r.nom} ne ${mal.length > 1 ? 'vous' : autre ? 'vous' : 'te'} reçoi${r.plusieurs ? 'vent' : 't'} pas dans cette tenue : ${mets}.`;
}
/** Ceci se vend à n'importe qui, quel que soit son habit. */
export const seVendAToi = (r: IdRessource): boolean => estNourriture(r) || RESSOURCES[r].groupe === 'nourriture' || JAMAIS_REFUSE.includes(r);
/** Il t'a reçu, mais ton habit n'était pas au niveau : un peu d'estime s'en va. Une fois par personne et par jour, et trois points par saison en tout. */
export function deplaire(m: Monde, r: Regard | null, couple = false): void {
  if (!r || !ecartDe(m, r, couple) || !m.sim.familles?.village) return;
  const t = m.sim.roles!.tenue!;
  const [jour, saison] = [Math.floor(m.sim.pas / MINUTES_JOUR), Math.floor(m.sim.pas / (MINUTES_JOUR * TENUE.joursSaison))];
  const perdu = t.saison === saison ? (t.perdu ?? 0) : 0;
  if (t.vus?.[r.id] === jour || perdu >= TENUE.saison) return;
  const v = villageDe(m.sim.familles);
  const moins = Math.min(TENUE.estime, TENUE.saison - perdu, v.estime);
  m.sim.familles = { ...m.sim.familles, village: { ...v, estime: v.estime - moins } };
  m.sim.roles = { ...m.sim.roles!, tenue: { ...t, saison, perdu: perdu + moins, dernier: m.sim.pas, vus: { ...Object.fromEntries(Object.entries(t.vus ?? {}).filter(([, j]) => j === jour)), [r.id]: jour } } };
}

// ───────────── Entrer dans la règle ─────────────

/**
 * RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés, une seule fois : le personnage et son conjoint y portent l'habit du rang du joueur, offert.
 * Un pays neuf commence en tenue de tous les jours.
 */
export const activerTenue = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.roles?.tenue ? { ok: true, etat } : commander(etat, (m) => {
    if (!m.sim.roles || m.sim.seulement) return { raison: 'On ne regarde pas encore les habits ici.' };
    const neuf = !(m.sim.pas > 0 || rangDe(m) > 1);
    m.sim.roles = { ...m.sim.roles, tenue: { depuis: m.sim.pas, ...(!neuf && { offert: true as const }) } };
    if (!neuf) for (const id of vus(m, true)) if (personne(m, id) && !habitDe(m, id)) porterDepuisLeDebut(m, id, habitDuCran(rangDe(m)));
    return undefined;
  });
const habitDuCran = (cran: number): IdHabit => HABIT_DU_CRAN[Math.max(1, Math.min(HABIT_DU_CRAN.length, cran)) - 1]!;
/** Qui se marie avec toi arrive dans l'habit des siens. */
export function arriverVetu(m: Monde, id: string, cran: number): void { if (active(m) && !habitDe(m, id)) porterDepuisLeDebut(m, id, habitDuCran(cran)); }

// ───────────── Ce que l'on en dit ─────────────

/** Le jour où la règle entre dans une partie déjà commencée. */
export function alertesTenue(m: Monde): Alerte[] {
  const t = m.sim.roles?.tenue;
  const h = habitDe(m, ID_JOUEUR);
  if (!t?.offert || !h || m.sim.pas - t.depuis >= MINUTES_JOUR) return [];
  const c = conjointDe(m);
  const offerts = c && habitDe(m, c.id) ? `Le tien et celui ${de(c.nom)} sont offerts` : 'Le tien est offert';
  return [{ id: 'tenue', niveau: 'info', phrase: `Les gens regardent maintenant ton habit. ${offerts} : ${HABITS[h].un}, à la mesure de ton rang. Ta fiche dit où l’on te reçoit bien.` }];
}
/** Où l'on reçoit bien celui qui porte ceci : « Reçu partout, jusque chez les bourgeois. » Null : la règle n'existe pas dans ce pays. */
export const direOu = (m: Sim, cran: number): string | null => (active(m) ? (cran >= HABIT_DU_CRAN.length ? 'Reçu partout.' : cran > 1 ? `Reçu partout, jusque ${CHEZ_LE_CRAN[cran - 1]!}.` : `Bien reçu ${CHEZ_LE_CRAN[0]!}.`) : null);
/** Sur la fiche d'une famille : ce qu'elle attend, et ce qu'il en est. Vide : elle n'attend rien de particulier. */
export function direAttente(m: Lu, f: Famille): string {
  if (!active(m)) return '';
  const r = regardDeFamille(m, f);
  if (r.attend <= 1) return '';
  const [refus, malus] = [refusDeTenue(m, r), malusDe(m, r)];
  const attend = `Ils attendent ${EN_PEU_DE_MOTS(r.attend)}`;
  return refus ? `${attend} : ils ne te reçoivent pas dans cette tenue, sauf pour des vivres, du bois ou des outils.` : malus ? `${attend} : ${f.metier === 'banquier' ? `leur argent te coûte ${Math.round(malus * 100)} % de plus` : `leurs prix sont ${Math.round(malus * 100)} % moins bons pour toi`}.` : `${attend} : le tien convient.`;
}
