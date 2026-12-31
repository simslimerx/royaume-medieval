import { BIJOUX, estBijou } from '../../../donnees/recettes';
import { BIJOUX_CHEZ_SOI } from '../../../simulation/donnees/roles';
import { ESTIME_HABITS_MAX, HABITS, HABIT_DU_CRAN, IDS_PORTABLES, type IdHabit, type IdPorte, PORTABLES } from '../../../simulation/donnees/habits';
import { malusDe, refusDeTenue, regardDeFamille } from '../../../simulation/tenue';
import type { EtatJeu } from '../../contrat';
import { ID_JOUEUR, type VuePlaces, inventaire, lireBijoux, lirePlaces, sure } from '../lectures';

/** Ce que l'écran dit des habits et des bijoux, sans élément de page. Les règles sont dans `simulation/tenue.ts` et `habits.ts` : ici, on ne fait que les lire. */

/** Y a-t-il un habit, une coiffe, un manteau ou un bijou dans cette partie, porté ou rangé ? Sinon, la page Équipement ne montre que les outils, sauf si l'on te refuse (`lireTenue`). */
export const aDeQuoiSHabiller = sure('aDeQuoiSHabiller', (etat: EtatJeu): boolean => {
  const r = etat.simulation?.roles;
  if (!r) return false;
  if ([r.habits, r.fourres, r.parures].some((l) => l && Object.keys(l).length)) return true;
  const la = inventaire(etat);
  // Dans les bras de quelqu'un, faute de place où le ranger.
  return IDS_PORTABLES.some((o) => (la[o] ?? 0) > 0 || etat.simulation!.personnes.some((p) => p.statut !== 'libre' && (p.porte[o] ?? 0) > 0));
}, false);

/** Les bijoux que l'on a, mais mis en gage : on ne peut pas les porter avant d'avoir remboursé. */
export const bijouxEnGage = (etat: EtatJeu): readonly IdPorte[] => lireBijoux(etat).filter((b) => b.engages > 0).map((b) => b.ressource);

/** Quelqu'un qui attend un meilleur habit. */
export interface Attente {
  /** « Les Huet », « Le seigneur ». */
  nom: string;
  plusieurs: boolean;
  /** L'habit qu'il attend : celui de son rang. */
  habit: IdHabit;
  /** Part de prix en plus, en attendant. */
  prix: number;
  /** Il refuse de parler au personnage : quoi mettre, et comment l'avoir, mot pour mot comme la règle le dit. Absent : il le reçoit quand même. */
  remede?: string;
}
/** Les familles installées qui attendent mieux que l'habit du personnage, et le seigneur s'il refuse. Vide : tout va, ou personne n'y regarde encore. */
export const quiAttend = sure('quiAttend', (etat: EtatJeu): Attente[] => {
  const sim = etat.simulation;
  if (!sim?.roles?.tenue) return [];
  const m = { sim, etat };
  const { accueil = [], seigneur } = lirePlaces(etat, ID_JOUEUR) ?? {};
  const familles = (sim.familles?.familles ?? []).filter((f) => f.etape === 'installee' && f.membres.length);
  const lesFamilles = familles.map((f) => regardDeFamille(m, f)).flatMap((r): Attente[] => {
    const [refus, prix] = [refusDeTenue(m, r), malusDe(m, r)];
    if (!prix) return [];
    const remede = refus === null ? undefined : accueil.find((a) => a.cran === r.attend)?.remede ?? refus.slice(refus.indexOf('. ') + 2);
    return [{ nom: r.nom, plusieurs: !!r.plusieurs, habit: HABIT_DU_CRAN[r.attend - 1]!, prix, ...(remede !== undefined && { remede }) }];
  });
  // Le seigneur a sa propre ligne : il attend l'habit de TON rang. Tant qu'il te reçoit, il n'en dit rien.
  return [...lesFamilles, ...(seigneur?.accueil === 'refus' ? [{ nom: seigneur.nom, plusieurs: false, habit: HABIT_DU_CRAN[seigneur.cran - 1]!, prix: seigneur.prix, ...(seigneur.remede !== undefined && { remede: seigneur.remede }) }] : [])];
}, []);

/** Un seul mot pour tous : ceux qui refusent d'abord, sinon ceux qui attendent mieux. */
export interface DitAttente { refuse: boolean; titre: string; /** Quoi mettre, et comment l'avoir. Absent : on te reçoit quand même. */ sous?: string; /** Le tout, sur la page Équipement. */ phrase: string }
export function direAttente(l: readonly Attente[]): DitAttente | null {
  const refus = l.filter((a) => a.remede !== undefined);
  const ceux = refus.length ? refus : l;
  const [un, deux] = ceux;
  if (!un) return null;
  const petit = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
  const reste = ceux.length - 2;
  const noms = !deux ? un.nom : reste ? `${un.nom}, ${petit(deux.nom)} et ${reste} autre${reste > 1 ? 's' : ''}` : `${un.nom} et ${petit(deux.nom)}`;
  const n = ceux.length > 1 || un.plusieurs;
  // Le plus exigeant : ce qui lui convient convient à tous.
  const pire = ceux.reduce((a, b) => (HABITS[b.habit].cran > HABITS[a.habit].cran ? b : a));
  if (pire.remede !== undefined) { const titre = `${noms} refuse${n ? 'nt' : ''} de te parler`; const sous = pire.remede.replace(/\.$/, ''); return { refuse: true, titre, sous, phrase: `${titre}. ${sous}` }; }
  const titre = `${noms} attend${n ? 'ent' : ''} ${HABITS[pire.habit].un}`;
  return { refuse: false, titre, phrase: `${titre} : en attendant, ${Math.round(Math.max(...ceux.map((a) => a.prix)) * 100)} % plus cher` };
}
/** Ce que dit la page Équipement au-delà des outils : qui attend un meilleur habit, et s'il faut montrer les six places. Un refus s'explique toujours, même sans rien à mettre. */
export function lireTenue(etat: EtatJeu): { montrer: boolean; attente: DitAttente | null } {
  const attente = direAttente(quiAttend(etat));
  const montrer = aDeQuoiSHabiller(etat) || !!attente?.refuse;
  return { montrer, attente: montrer ? attente : null };
}

/** Points d'estime par jour de ce qu'il porte, sans dépasser ce que les règles comptent au plus pour les habits, et pour les bijoux. */
export function estimePortee(v: VuePlaces): number {
  const somme = (bijou: boolean): number => v.places.reduce((n, p) => n + (p.porte && estBijou(p.porte.objet) === bijou ? p.porte.estime : 0), 0);
  return Math.min(ESTIME_HABITS_MAX, somme(false)) + Math.min(BIJOUX_CHEZ_SOI.max, somme(true));
}

const HABITS_COURTS: Readonly<Record<Exclude<IdPorte, keyof typeof BIJOUX>, string>> = {
  vetements: 'Vêtements', habits_paysan: 'Paysan libre', habits_chauds: 'Habit chaud', habits_metier: 'Gens de métier', beaux_habits: 'Bourgeois', habits_noblesse: 'Petite noblesse', habits_cour: 'Haute noblesse',
  manteaux: 'Fourrure', capuchons: 'Capuchon', chapeaux: 'Chapeau', chaperons: 'Chaperon',
};
/** Son nom dans une petite case ; `matiere` : ce qui distingue deux bijoux de la même forme. */
export function nomCourt(o: IdPorte): { nom: string; matiere?: string } {
  if (!estBijou(o)) return { nom: HABITS_COURTS[o] };
  const [, forme, matiere] = /^(\S+) (?:au |à l’|de |d’)(.+)$/.exec(BIJOUX[o].nom)!;
  const m = matiere!.charAt(0).toUpperCase() + matiere!.slice(1);
  // Sur la tête, il y a aussi des coiffes : le bijou garde le nom de sa forme.
  return PORTABLES[o].place === 'tete' ? { nom: forme!, matiere: matiere! } : { nom: m };
}
const rang = new Map(IDS_PORTABLES.map((o, i) => [o, i]));
/** Toujours dans le même ordre, porté ou rangé : du plus simple au plus riche. */
export const dansLOrdre = (a: IdPorte, b: IdPorte): number => PORTABLES[a].estime - PORTABLES[b].estime || rang.get(a)! - rang.get(b)!;
