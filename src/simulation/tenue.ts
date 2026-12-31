import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import { ID_JOUEUR } from './donnees/depart';
import { CHEZ_LE_CRAN, HABITS, HABIT_DU_CRAN, IDS_HABITS, IDS_PORTABLES, type IdHabit, type IdPorte, JAMAIS_REFUSE, PLACES, PORTABLES, type Place, TENUE } from './donnees/habits';
import { villageDe } from './familles-compte';
import type { Famille } from './familles-etat';
import { degreDe, valeurMaison } from './familles-maisons';
import { NIVEAUX_OBJETS } from './donnees/niveaux-objets';
import { AVANCE, RANGS } from './donnees/richesse';
import { enReserve, habitDe, parerDOffice, porte, porterDepuisLeDebut } from './habits';
import { inscrireAuLivre } from './lignee';
import { estBijou } from '../donnees/recettes';
import { MINUTES_JOUR, type Monde } from './monde';
import { estNourriture } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * L'HABIT AU NIVEAU DES GENS (chapitre 6, règle du créateur). Chacun attend de toi un habit de sa catégorie. Un cran trop bas : prix moins bons et un peu moins
 * d'estime. Deux crans ou plus, chez quelqu'un d'un rang au-dessus du tien : il ne te reçoit pas, à chaque fois, et dit quoi mettre et comment l'avoir. Jamais pour des vivres, du bois
 * ou des outils, ni avant de pouvoir coudre (`peutCoudre`), ni pour donner, aider, payer ou rendre un prêt : manquer ralentit, ne tue pas. Le marchand ambulant ne regarde pas l'habit ; le banquier reçoit
 * tout le monde. Rien ne tourne tant que `simulation.roles.tenue` est absent (`activerTenue`). Tous les nombres : `donnees/habits.ts`.
 */
type Lu = Pick<Monde, 'sim' | 'etat'>;
type Sim = Pick<Monde, 'sim'>;
const active = (m: Sim): boolean => !!m.sim.roles?.tenue;
const rangDe = (m: Sim): number => m.sim.richesse?.rang ?? 1;
export const cranDe = (m: Sim, id: string): number => { const h = habitDe(m, id); return h ? HABITS[h].cran : 1; };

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

/** Seul ton personnage est jugé : ni ton conjoint, ni tes gens (décision du créateur). */
const ecartDe = (m: Sim, r: Regard | null): number => (r && active(m) ? Math.max(0, r.attend - cranDe(m, ID_JOUEUR)) : 0);
/** Part ajoutée à ce que l'on paie, ou ôtée de ce que l'on reçoit. */
export const malusDe = (m: Sim, r: Regard | null): number => TENUE.prix[Math.min(TENUE.prix.length - 1, ecartDe(m, r))]!;
const EN_PEU_DE_MOTS = (cran: number): string => HABITS[HABIT_DU_CRAN[cran - 1]!].un;
/** Personne ne refuse avant le niveau `TENUE.des`, où l'on pose une table de couture. Ensuite chacun demande l'habit de son rang, même celui que l'on ne sait pas encore coudre (décision du créateur) : le refus peut durer, et dit jusqu'à quand. */
const peutCoudre = (m: Sim): boolean => !!m.sim.fours && (!m.sim.richesse || m.sim.richesse.niveau >= TENUE.des);
/** Le moins que l'on puisse mettre pour être reçu, et comment l'avoir : déjà en réserve (le meilleur qui convient, même au-dessus), à coudre, ou à partir de quel niveau. Le marchand n'en vend aucun. */
function direRemede(m: Sim, r: Regard): string {
  const habit = HABIT_DU_CRAN[r.attend - TENUE.refus]!;
  const niveau = NIVEAUX_OBJETS.habit[habit]!.niveau - AVANCE.permis;
  const tard = !!m.sim.richesse && m.sim.richesse.niveau < niveau;
  const la = IDS_HABITS.filter((h) => HABITS[h].cran >= HABITS[habit].cran && enReserve(m, h, ID_JOUEUR) > 0).sort((a, b) => HABITS[b].cran - HABITS[a].cran)[0];
  return `Mets au moins ${HABITS[habit].un}${la ? ` : tu ${la === habit ? 'en as un' : `as ${HABITS[la].un}`} en réserve` : tard ? ` : tu pourras en coudre un au niveau ${niveau}` : ', à coudre à la table de couture'}.`;
}
/** Le moins que l'on puisse mettre pour être reçu de lui : « un habit de paysan libre ». */
export const habitDemande = (r: Regard): string => HABITS[HABIT_DU_CRAN[Math.max(1, r.attend - TENUE.refus + 1) - 1]!].un;
/** Pourquoi il ne te reçoit pas, et quoi mettre ; null : il te reçoit. */
export function refusDeTenue(m: Sim, r: Regard | null): string | null {
  if (!r || r.ouvert || r.rang <= rangDe(m) || ecartDe(m, r) < TENUE.refus || !peutCoudre(m)) return null;
  return `${r.nom} ${r.plusieurs ? 'attendent' : 'attend'} ${EN_PEU_DE_MOTS(r.attend)} et ne te reçoi${r.plusieurs ? 'vent' : 't'} pas dans cette tenue. ${direRemede(m, r)}`;
}
/** Ceci se vend à n'importe qui, quel que soit son habit. */
export const seVendAToi = (r: IdRessource): boolean => estNourriture(r) || RESSOURCES[r].groupe === 'nourriture' || JAMAIS_REFUSE.includes(r);
/** Il t'a reçu, mais ton habit n'était pas au niveau : un peu d'estime s'en va. Une fois par personne et par jour, et trois points par saison en tout. */
export function deplaire(m: Monde, r: Regard | null): void {
  if (!r || !ecartDe(m, r) || !m.sim.familles?.village) return;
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
 * RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés, une seule fois : le personnage y porte l'habit de son rang, offert.
 * Un pays neuf commence en tenue de tous les jours.
 */
export const activerTenue = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.roles?.tenue ? { ok: true, etat } : commander(etat, (m) => {
    if (!m.sim.roles || m.sim.seulement) return { raison: 'On ne regarde pas encore les habits ici.' };
    const neuf = !(m.sim.pas > 0 || rangDe(m) > 1);
    m.sim.roles = { ...m.sim.roles, tenue: { depuis: m.sim.pas, ...(!neuf && { offert: true as const }) } };
    if (!neuf && !habitDe(m, ID_JOUEUR)) porterDepuisLeDebut(m, ID_JOUEUR, habitDuCran(rangDe(m)));
    // Seuls comptent maintenant les bijoux portés : les meilleurs se mettent d'eux-mêmes, cette fois-là, pour que l'estime n'en souffre pas.
    const bijoux = neuf ? 0 : parerDOffice(m, ID_JOUEUR);
    if (bijoux) inscrireAuLivre(m, { quoi: 'parure', qui: [ID_JOUEUR], n: bijoux });
    return undefined;
  });
const habitDuCran = (cran: number): IdHabit => HABIT_DU_CRAN[Math.max(1, Math.min(HABIT_DU_CRAN.length, cran)) - 1]!;

// ───────────── La page « Équipement » ─────────────

export interface ObjetPorte { objet: IdPorte; /** « Un habit de bourgeois ». */ nom: string; froid: number; estime: number }
export interface VuePlace {
  place: Place;
  /** « Tête ». */
  nom: string;
  porte?: ObjetPorte;
  /** Ce que l'on a en réserve, ou dans ses bras, et qui irait là. */
  offres: readonly (ObjetPorte & { la: number })[];
}
/** Comment une catégorie de gens reçoit le personnage : bien, plus cher, ou pas du tout (`prix` : part de prix en plus). `remede`, s'il est refusé : quoi mettre et comment l'avoir, mot pour mot comme dans le refus. */
export interface VueAccueil { cran: number; /** « Bourgeoisie ». */ nom: string; accueil: 'bien' | 'cher' | 'refus'; prix: number; remede?: string }
export interface VuePlaces {
  id: string;
  /** Les six places, toujours dans le même ordre. */
  places: readonly VuePlace[];
  /** Part du froid arrêtée en tout, dehors. */
  froid: number;
  /** Points d'estime par jour de ce qu'il porte. Au village, tous les habits ensemble donnent `ESTIME_HABITS_MAX` au plus, et les bijoux avec les chefs-d'œuvre `BIJOUX_CHEZ_SOI.max`. */
  estime: number;
  /** « Reçu partout, jusque chez les bourgeois. » Le personnage seul, et si la règle existe dans ce pays. */
  recu?: string;
  accueil?: readonly VueAccueil[];
  /** Le seigneur, à part : il attend l'habit de TON rang, et refuse deux crans plus bas, là où tes égaux te reçoivent encore. */
  seigneur?: VueAccueil;
}
/** Un bijou ne compte pour l'estime que sur le personnage du joueur. */
const enObjet = (o: IdPorte, id: string): ObjetPorte => { const { un, froid, estime: e } = PORTABLES[o]; const estime = estBijou(o) && id !== ID_JOUEUR ? 0 : e; return { objet: o, nom: un.charAt(0).toUpperCase() + un.slice(1), froid, estime }; };
function enAccueil(m: Sim, r: Regard): VueAccueil {
  const prix = malusDe(m, r);
  const refus = !!refusDeTenue(m, r);
  return { cran: r.attend, nom: r.nom, accueil: refus ? 'refus' : prix ? 'cher' : 'bien', prix, ...(refus && { remede: direRemede(m, r) }) };
}
/** Tout ce qu'il faut à l'écran pour habiller quelqu'un de chez toi. Null : ce n'est pas l'un des tiens. */
export function vuePlaces(m: Sim, id: string): VuePlaces | null {
  if (!m.sim.roles || !m.sim.personnes.some((p) => p.id === id && p.statut !== 'libre')) return null;
  const places = (Object.keys(PLACES) as Place[]).map((place): VuePlace => {
    const o = porte(m, id, place);
    return { place, nom: PLACES[place], ...(o && { porte: enObjet(o, id) }), offres: IDS_PORTABLES.filter((x) => x !== o && PORTABLES[x].place === place).flatMap((x) => { const la = enReserve(m, x, id); return la > 0 ? [{ ...enObjet(x, id), la }] : []; }) };
  });
  const mis = places.flatMap((x) => x.porte ?? []);
  const recu = id === ID_JOUEUR ? direOu(m, cranDe(m, id)) : null;
  return {
    id, places, froid: 1 - mis.reduce((n, x) => n * (1 - x.froid), 1), estime: mis.reduce((n, x) => n + x.estime, 0),
    ...(recu && { recu, accueil: RANGS.map(({ rang, nom }) => enAccueil(m, { id: '', nom, attend: rang, rang })), seigneur: enAccueil(m, leSeigneur(m)) }),
  };
}

// ───────────── Ce que l'on en dit ─────────────

/** Le jour où la règle entre dans une partie déjà commencée. */
export function alertesTenue(m: Monde): Alerte[] {
  const t = m.sim.roles?.tenue;
  const h = habitDe(m, ID_JOUEUR);
  if (!t?.offert || !h || m.sim.pas - t.depuis >= MINUTES_JOUR) return [];
  return [{ id: 'tenue', niveau: 'info', phrase: `Les gens regardent maintenant ton habit. Le tien est offert : ${HABITS[h].un}, à la mesure de ton rang. La page Équipement dit où l’on te reçoit bien.` }];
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
  return refus ? `${attend} : ils ne te reçoivent pas dans cette tenue, sauf pour des vivres, du bois ou des outils. ${direRemede(m, r)}` : malus ? `${attend} : ${f.metier === 'banquier' ? `leur argent te coûte ${Math.round(malus * 100)} % de plus` : `leurs prix sont ${Math.round(malus * 100)} % moins bons pour toi`}.` : `${attend} : le tien convient.`;
}
