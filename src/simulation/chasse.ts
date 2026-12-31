import type { AnimalSauvage } from '../carte/contrat';
import { COTE_BLOC_SAUVAGES } from '../carte/contrat';
import { type Gibier, GIBIERS, gibierDe, nombreDe } from '../carte/gibier';
import { MEUBLES } from '../donnees/meubles';
import { finitionNeuve, quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { animauxDuBloc, carteDe, estDecouvert, pieceSous, poseMonde } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { interditParLAge } from './ages';
import { estCouverte, estFait } from './bati';
import { type Affut, CHASSE_VIDE, type EtatChasse, type FaconChasse, type NouvelleChasse, type Sortie } from './chasse-etat';
import type { Contenu, Fonds, Ordre, Personne } from './contrat';
import { AFFUT, BLESSURE, CHASSE, CHASSEUR, CHIEN, DIRE_CHASSE, EQUIPEMENTS_CHASSE, FICHES_GIBIER, FONDS_GIBIER, type IdEquipement, IDS_EQUIPEMENT, MAIN_DU_METIER, type Moyen, REPERER } from './donnees/chasse';
import { ID_JOUEUR } from './donnees/depart';
import { COLLETS } from './donnees/peche';
import { AVEC_ARTICLE } from './donnees/ressources';
import { MALADIES } from './donnees/lignee';
import { AVANCE } from './donnees/richesse';
import { estFemme } from './embauche';
import { chezUneFamille, maisonsDesFamilles, maisonsPrises } from './familles-union';
import { caseLibre, coutEn, grilleDe } from './grille';
import { MINUTES_JOUR, type Monde, changer, coucher, entrees, lever, nouvelId, noter, remplacer } from './monde';
import { entend, estPrete } from './ordres';
import { maForge } from './outils';
import { attenteDuFonds, ouPrendre, prelever, recetteTenue, resteDuFonds } from './peche';
import { niveauDesChoses } from './richesse';
import { poserASol } from './stocks';
import { effetsDuTemps } from './meteo';
import { type ResultatTache, commander, ordonner } from './taches';
import type { Travail } from './travaux';

/**
 * La chasse. Rien n'y est simulé : aucune bête n'existe dans l'état, où elles se promènent ne regarde que l'écran (`src/jeu/moteur/fuite.ts`). Une partie de chasse est
 * un travail comme un autre, au bout duquel UN tirage dit si l'on rapporte quelque chose. Ce tirage vient de la graine du pays et du nombre de parties déjà finies, à part
 * de tous les autres : chasser ne déplace le hasard de rien.
 *
 * `simulation.chasse` EST ABSENT tant que personne n'a chassé ni rien fabriqué pour chasser. Tout le reste du jeu regarde s'il est là avant d'appeler ce fichier : un pays
 * sans chasseur ne calcule rien ici, et s'enregistre au caractère près comme avant.
 *
 * Travaux : « d:chasse/sortie/<id> », « d:chasse/facon/<id> », « d:chasse/dresser/<chien> ». Nombres : `donnees/chasse.ts`.
 */
const CLE = 'd:chasse/';
const PETIT = 1e-6;
const etat = (m: Pick<Monde, 'sim'>): EtatChasse => m.sim.chasse ?? CHASSE_VIDE;
const ecrire = (m: Monde, e: Partial<EtatChasse>): void => void (m.sim.chasse = { ...etat(m), ...e });
const s = (n: number): string => (n > 1 ? 's' : '');
const jours = (n: number): string => `${n} jour${s(n)}`;
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const joueurDe = (m: Pick<Monde, 'sim'>): Personne | undefined => m.sim.personnes.find((p) => p.id === ID_JOUEUR);
const siens = (m: Pick<Monde, 'sim'>): Personne[] => m.sim.personnes.filter((p) => p.statut !== 'libre');

// ───────────── Les bêtes ─────────────

/** Loups et ours fuient aussi les maisons des familles : l'écran les compte (`avecFamilles`), les règles doivent voir la même bête. */
const maisonsVues = (e: EtatJeu): EtatJeu['maisons'] => { const l = maisonsDesFamilles(e); return l.length ? [...e.maisons, ...l] : e.maisons; };
export interface Groupe { animal: AnimalSauvage; gibier: Gibier; /** Combien il en reste. */ nombre: number }
/** Le groupe de la carte qui porte ce nom, s'il est du gibier. */
export function groupeDe(e: EtatJeu, id: string): Groupe | null {
  const [, bx, by] = /^a:(\d+):(\d+):/.exec(id) ?? [];
  const carte = carteDe(e);
  const a = carte && bx !== undefined ? animauxDuBloc(e, Number(bx), Number(by)).find((x) => x.id === id) : undefined;
  const gibier = a && gibierDe(carte!, a, maisonsVues(e));
  return a && gibier ? { animal: a, gibier, nombre: Math.max(0, nombreDe(gibier, a) - (prisesDuGibier(e)[id] ?? 0)) } : null;
}
/** Les groupes découverts autour d'un point, le plus proche d'abord. */
export function groupesAutour(e: EtatJeu, p: Vec, rayon: number): (Groupe & { d: number })[] {
  const carte = carteDe(e);
  if (!carte) return [];
  const B = COTE_BLOC_SAUVAGES;
  const prises = prisesDuGibier(e);
  const maisons = maisonsVues(e);
  const l: (Groupe & { d: number })[] = [];
  for (let by = Math.max(0, Math.floor((p.y - rayon) / B)); by <= (p.y + rayon) / B; by++) for (let bx = Math.max(0, Math.floor((p.x - rayon) / B)); bx <= (p.x + rayon) / B; bx++) for (const a of animauxDuBloc(e, bx, by)) {
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d > rayon || !estDecouvert(e, a.x, a.y)) continue;
    const gibier = gibierDe(carte, a, maisons);
    if (gibier) l.push({ animal: a, gibier, nombre: Math.max(0, nombreDe(gibier, a) - (prises[a.id] ?? 0)), d });
  }
  return l.sort((a, b) => a.d - b.d);
}
/** Bêtes prises il y a peu, par groupe : l'écran en montre autant de moins, collets compris. */
export function prisesDuGibier(e: EtatJeu): Readonly<Record<string, number>> {
  const { simulation: sim } = e;
  const r: Record<string, number> = {};
  const compter = (id: string | undefined, pas: number, n: number): void => { if (id !== undefined && sim!.pas - pas < n * MINUTES_JOUR) r[id] = (r[id] ?? 0) + 1; };
  for (const c of sim?.peche?.coins ?? []) compter(c.groupe, c.pas, COLLETS.decor);
  for (const c of sim?.chasse?.coins ?? []) compter(c.groupe, c.pas, CHASSE.partie);
  return r;
}

// ───────────── Les réserves du pays ─────────────

const fondsDe = (m: Pick<Monde, 'sim'>, g: Gibier): { fonds: Fonds; regle: { plein: number; parJour: number } } => {
  const quel = FICHES_GIBIER[g].fonds;
  // Le lapin des collets et celui de l'arc : la même réserve.
  if (quel === 'lapins') return { fonds: m.sim.peche?.gibier ?? { reste: COLLETS.fonds.plein, pas: m.sim.pas }, regle: COLLETS.fonds };
  const regle = FONDS_GIBIER[quel];
  return { fonds: etat(m).fonds[quel] ?? { reste: regle.plein, pas: m.sim.pas }, regle };
};
/** Jours avant qu'il en revienne ; 0 : il y en a. */
export const rareEncore = (m: Pick<Monde, 'sim'>, g: Gibier): number => { const { fonds, regle } = fondsDe(m, g); return attenteDuFonds(fonds, m.sim.pas, regle); };
function prendre(m: Monde, x: Sortie): void {
  const { fonds, regle } = fondsDe(m, x.gibier);
  const apres: Fonds = { reste: Math.max(0, resteDuFonds(fonds, m.sim.pas, regle) - 1), pas: m.sim.pas };
  const quel = FICHES_GIBIER[x.gibier].fonds;
  if (quel === 'lapins' && m.sim.peche) {
    m.sim.peche = { ...m.sim.peche, gibier: apres, coins: [...m.sim.peche.coins, { id: nouvelId(m, 'coin'), genre: 'gibier', x: x.vers.x, y: x.vers.y, pas: m.sim.pas, groupe: x.groupe }] };
    return ecrire(m, { prises: { ...etat(m).prises, [x.gibier]: (etat(m).prises[x.gibier] ?? 0) + 1 } });
  }
  ecrire(m, { fonds: quel === 'lapins' ? etat(m).fonds : { ...etat(m).fonds, [quel]: apres }, coins: [...etat(m).coins, { id: nouvelId(m, 'coin'), groupe: x.groupe, pas: m.sim.pas }], prises: { ...etat(m).prises, [x.gibier]: (etat(m).prises[x.gibier] ?? 0) + 1 } });
}

// ───────────── L'équipement ─────────────

const pieceDe = (m: Pick<Monde, 'sim'>, type: IdEquipement) => etat(m).equipement.filter((x) => x.type === type).sort((a, b) => b.usure - a.usure)[0];
/** Celles que personne n'emporte en ce moment. */
const libre = (m: Pick<Monde, 'sim'>, type: IdEquipement): boolean => etat(m).equipement.filter((x) => x.type === type).length > etat(m).sorties.filter((x) => x.moyen === type).length;
const niveauDe = (m: Pick<Monde, 'etat'>): number => niveauDesChoses(m.etat) ?? 99;
/** On la montre et on peut la faire jusqu'à trois niveaux d'avance, comme tout le reste. */
export const permis = (niveau: number, type: IdEquipement): boolean => EQUIPEMENTS_CHASSE[type].niveau <= niveau + AVANCE.permis;
const aUnTitre = (m: Pick<Monde, 'sim'>): boolean => (m.sim.richesse?.rang ?? 1) >= CHASSE.titre;
const affutsDe = (m: Pick<Monde, 'sim'>): readonly Affut[] => etat(m).affuts.filter((a) => m.sim.pas - a.depuis < AFFUT.jours * MINUTES_JOUR);
const affutPres = (m: Pick<Monde, 'sim'>, p: Vec): Affut | undefined => affutsDe(m).filter((a) => Math.hypot(a.x - p.x, a.y - p.y) <= AFFUT.rayon).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
function user(m: Monde, type: IdEquipement): void {
  const x = pieceDe(m, type);
  const max = EQUIPEMENTS_CHASSE[type].essais;
  if (!x || max === undefined) return;
  ecrire(m, { equipement: etat(m).equipement.flatMap((q) => (q !== x ? [q] : q.usure + 1 >= max ? [] : [{ ...q, usure: q.usure + 1 }])) });
}
const manque = (m: Pick<Monde, 'sim'>, l: readonly Contenu[]): string => entrees(l[0]!).filter(([r, q]) => !recetteTenue(m, [{ [r]: q }])).map(([r]) => AVEC_ARTICLE[r]).join(', ').replace(/, ([^,]*)$/, ' et $1');
const saitFaire = (p: Personne, type: IdEquipement): boolean => { const { metier } = EQUIPEMENTS_CHASSE[type]; return metier !== undefined && p.metiers[metier] !== undefined; };
const NOMS_METIER: Readonly<Record<string, string>> = { vannier: 'vannier', menuisier: 'menuisier', forgeron: 'forgeron', fondeur: 'fondeur' };
/** Pourquoi on ne peut pas s'y mettre ; `sauf` : cette personne-là. Les matières ne comptent plus une fois prises. */
function refusFacon(m: Monde, f: Pick<FaconChasse, 'type' | 'pris'>, sauf?: string): string | null {
  const x = EQUIPEMENTS_CHASSE[f.type];
  if (x.requis) {
    const la = siens(m).filter((p) => (sauf === undefined || p.id === sauf) && saitFaire(p, f.type));
    if (!la.length) return `Il faut un ${NOMS_METIER[x.metier!]} pour faire ${x.un} : engage-en un, ou paie-lui une leçon.`;
    if (x.forge) {
      const { feu, manque: absents } = maForge(m);
      if (!feu) return 'Il faut un feu pour forger : pose un foyer.';
      if (absents.length && la.every((p) => p.statut === 'joueur')) return `Pour forger toi-même, il te manque ${absents.join(' et ')} près de ton foyer.`;
    }
  }
  return f.pris || recetteTenue(m, x.recettes) ? null : `Pour faire ${x.un}, il manque ${manque(m, x.recettes)}.`;
}
/** Où l'on s'y met : à la forge, ou près de la matière ; un affût, sur place une fois le bois pris. */
function lieuFacon(m: Monde, f: FaconChasse): { x: number; y: number; portee: number; source?: string } | null {
  const x = EQUIPEMENTS_CHASSE[f.type];
  if (f.pris && f.ou) return { ...f.ou, portee: 1.6 };
  const p = joueurDe(m)!;
  if (x.forge) { const { feu } = maForge(m); return feu && { x: feu.x, y: feu.y, portee: 1.8 }; }
  const ou = ouPrendre(m, recetteTenue(m, x.recettes) ?? x.recettes[0]!, f.ou ?? p);
  return ou ?? (f.pris ? { x: p.x, y: p.y, portee: 1.6 } : null);
}
function finirFacon(m: Monde, f: FaconChasse): void {
  const nouvelle: NouvelleChasse = { quoi: 'fini', pas: m.sim.pas, n: m.sim.numero, type: f.type, ...f.ou };
  ecrire(m, {
    facons: etat(m).facons.filter((x) => x.id !== f.id), nouvelle,
    ...(f.type === 'affut' && f.ou ? { affuts: [...affutsDe(m), { id: f.id, ...f.ou, depuis: m.sim.pas }] } : { equipement: [...etat(m).equipement, { id: f.id, type: f.type, usure: 0 }] }),
  });
}

// ───────────── Le chien ─────────────

const chiensDe = (e: EtatJeu) => e.meubles.filter((x) => x.type === 'chien' && estFait(e, x.id));
/** Le chien que l'on a dressé, s'il est toujours là. */
export const chienDresse = (m: Pick<Monde, 'sim' | 'etat'>): boolean => { const c = etat(m).chien; return !!c && c.seances >= CHIEN.seances && chiensDe(m.etat).some((x) => x.id === c.id); };
const jourDe = (m: Pick<Monde, 'sim'>): number => Math.floor(m.sim.pas / MINUTES_JOUR);
function travailDresser(m: Monde, id: string): Travail | null {
  const c = etat(m).chien;
  const x = c?.id === id ? chiensDe(m.etat).find((q) => q.id === id) : undefined;
  if (!c || !x || c.seances >= CHIEN.seances || c.jour === jourDe(m) || m.heure < CHIEN.tot || m.heure >= CHIEN.tard) return null;
  const p = poseMonde(m.etat, x);
  return { cle: `${CLE}dresser/${id}`, genre: 'dresser', priorite: 2, x: p.x, y: p.y, portee: 1.5, heures: CHIEN.heures, fait: Math.min(CHIEN.heures, c.fait ?? 0), ensemble: 1 };
}
function dresser(m: Monde, t: Travail, heures: number): boolean {
  const c = etat(m).chien;
  if (!c) return true;
  const fait = t.fait + heures;
  if (!c.seances && !c.fait && !prelever(m, { viande: CHIEN.viande })) return true;
  if (fait < t.heures - PETIT) return ecrire(m, { chien: { ...c, fait } }), false;
  const seances = c.seances + 1;
  ecrire(m, { chien: { id: c.id, seances, jour: jourDe(m) }, ...(seances >= CHIEN.seances && { nouvelle: { quoi: 'dresse' as const, pas: m.sim.pas, n: m.sim.numero } }) });
  return true;
}

// ───────────── Préparer une partie ─────────────

const presDe = (m: Monde, h: number): boolean => Math.abs(m.heure - h) <= CHASSE.aube.autour;
export const bonneHeure = (m: Monde): boolean => presDe(m, lever(m)) || presDe(m, coucher(m));
const nuitNoire = (m: Monde): boolean => m.heure < lever(m) - CHASSE.aube.autour || m.heure > coucher(m) + CHASSE.aube.autour;
type Partie = Pick<Sortie, 'groupe' | 'gibier' | 'moyen' | 'chien'>;
/** Dans la brume, les canards se laissent approcher. */
const brumeux = (m: Monde): boolean => { const e = effetsDuTemps(m); return e.temps === 'brume' && e.force > 0.1; };
/** Part de réussite de cette partie : l'arme et la bête, l'heure, la main du chasseur, le chien, les compagnons, et la méfiance d'un groupe où l'on vient d'en prendre. */
export function chanceDe(m: Monde, x: Partie, p: Pick<Personne, 'metiers'> | undefined, gens: number, moment = bonneHeure(m)): number {
  const f = FICHES_GIBIER[x.gibier];
  const recentes = etat(m).coins.filter((c) => c.groupe === x.groupe && m.sim.pas - c.pas < CHASSE.mefiance.jours * MINUTES_JOUR).length + (m.sim.peche?.coins.filter((c) => c.groupe === x.groupe && m.sim.pas - c.pas < CHASSE.mefiance.jours * MINUTES_JOUR).length ?? 0);
  const k = Math.min(3, gens) - 1;
  return Math.min(CHASSE.plafond, (f.moyens[x.moyen] ?? 0) * (moment ? CHASSE.aube.part : 1) * (x.gibier === 'canard' && brumeux(m) ? CHASSE.brume : 1) * (1 + CHASSE.metier * Math.min(1, p?.metiers.chasseur ?? 0)) * (x.chien && f.chien ? f.chien : 1)
    * (f.danger ? CHASSE.aPlusieurs[x.gibier === 'ours' ? 'ours' : 'chance'][k]! : 1) * CHASSE.mefiance.part ** recentes);
}
/** Risque que le chasseur soit blessé. Il est toujours dit avant de partir. */
export const risqueDe = (m: Pick<Monde, 'sim'>, g: Gibier, moyen: Moyen, gens: number): number => (FICHES_GIBIER[g].danger?.[moyen] ?? 0) * CHASSE.aPlusieurs.danger[Math.min(3, gens) - 1]! * (pieceDe(m, 'cor') ? CHASSE.cor : 1);
/** Où se tenir : à pied sec, à portée du groupe, du côté d'où l'on vient. */
function placeDeTir(m: Monde, a: AnimalSauvage, de: Vec): Vec | null {
  const g = grilleDe(m.etat);
  const vers = Math.atan2(de.y - a.y, de.x - a.x);
  for (let d = Math.min(CHASSE.portee, Math.max(5, a.domaine * 0.6)); d <= CHASSE.place; d += 4) for (let k = 0; k <= 8; k++) for (const c of k && k < 8 ? [1, -1] : [1]) {
    const angle = vers + (c * k * Math.PI) / 8;
    const p = caseLibre(g, { x: a.x + Math.cos(angle) * d, y: a.y + Math.sin(angle) * d }, 1.5);
    if (p && coutEn(g, p) && !pieceSous(m.etat, p) && !chezUneFamille(m.etat, p.x, p.y)) return p;
  }
  return null;
}
const estBlesse = (m: Pick<Monde, 'sim'>, id: string): boolean => etat(m).blesses.some((b) => b.id === id);
/** Ni un ouvrier prêté à une famille, ni un enfant, ni qui se repose. */
const peutChasser = (m: Monde, p: Personne): boolean => !estPrete(m, p) && !interditParLAge(m, p, { genre: 'chasser' });
/** Ceux qui peuvent venir rabattre : à portée de voix, ou de partout avec un cor. Le plus proche d'abord. */
const compagnons = (m: Monde, p: Personne): Personne[] => m.sim.personnes.filter((q) => q.id !== p.id && q.statut === 'solde' && peutChasser(m, q) && !estBlesse(m, q.id) && q.etage === undefined && !etat(m).sorties.some((x) => x.qui === q.id || x.avec?.includes(q.id)) && (!!pieceDe(m, 'cor') || entend(m, q, ID_JOUEUR)))
  .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
const SAISONS_DITES = { ete: 'en été', automne: 'en automne', hiver: 'en hiver', printemps: 'au printemps' } as const;
/** « en été et en automne ». */
export const direSaisons = (g: Gibier): string => { const l = FICHES_GIBIER[g].saisons; return l.length === 4 ? 'toute l’année' : l.length === 3 ? 'de l’été à l’hiver' : l.map((x) => SAISONS_DITES[x]).join(' et '); };
export const SANS_TITRE = `Le gros gibier est aux nobles : dès Écuyer, niveau ${CHASSE.niveauTitre}. Le chevreuil, lui, est à tous.`;
/** Ce qui empêche de chasser cette bête, quelle que soit l'arme. */
export function refusGibier(m: Monde, g: Gibier): string | null {
  const f = FICHES_GIBIER[g];
  if (f.titre && !aUnTitre(m)) return SANS_TITRE;
  if (!f.saisons.includes(m.climat.saison)) return m.climat.saison === 'printemps' ? 'Au printemps, on laisse les bêtes tranquilles : c’est le temps des petits. Tes collets, eux, restent permis.' : `On chasse ${f.les} ${direSaisons(g)}.`;
  const n = rareEncore(m, g);
  return n ? `${majuscule(f.les)} sont rares en ce moment : il en reviendra dans ${jours(n)}.` : null;
}
function preparer(m: Monde, p: Personne, groupeId: string, moyen: Moyen, gens: number): Omit<Sortie, 'id' | 'fait'> | { raison: string } {
  const x = groupeDe(m.etat, groupeId);
  if (!x) return { raison: 'Il n’y a plus de gibier ici.' };
  const f = FICHES_GIBIER[x.gibier];
  if (!Object.hasOwn(f.moyens, moyen)) return { raison: `On ne prend pas ${f.les} ${EQUIPEMENTS_CHASSE[moyen]?.avec ?? 'ainsi'}.` };
  const raison = refusGibier(m, x.gibier);
  if (raison) return { raison };
  if (!x.nombre) return { raison: 'Tu as pris le dernier de ce groupe : laisse passer quelques jours, ou cherche plus loin.' };
  if (!pieceDe(m, moyen)) return { raison: `Il te faut ${EQUIPEMENTS_CHASSE[moyen].un}.` };
  if (!libre(m, moyen)) return { raison: `${majuscule(EQUIPEMENTS_CHASSE[moyen].ton)} sert déjà : attends son retour, ou fais-en un de plus.` };
  if (x.gibier === 'renard' && !pieceDe(m, 'pointes') && moyen === 'arc') return { raison: 'Il te faut des pointes de fer pour le renard.' };
  const affut = x.gibier === 'chevreuil' ? affutPres(m, x.animal) : undefined;
  if (x.gibier === 'chevreuil' && moyen === 'arc' && !affut) return { raison: 'Il te faut un affût tout près : le chevreuil te verrait venir.' };
  if (estBlesse(m, p.id) && f.danger) return { raison: `${p.statut === 'joueur' ? 'Tu es blessé' : `${p.nom} est blessé${estFemme(p) ? 'e' : ''}`} : attends d’être guéri${estFemme(p) ? 'e' : ''} pour cette bête-là.` };
  if (nuitNoire(m)) return { raison: 'Il fait trop noir : attends l’aube, c’est la meilleure heure.' };
  const avec = f.danger ? compagnons(m, p).slice(0, gens - 1) : [];
  if (f.danger && avec.length < gens - 1) return { raison: pieceDe(m, 'cor') ? `Il te faut ${gens - 1} compagnon${s(gens - 1)} à ta solde.` : `Il te faut ${gens - 1} compagnon${s(gens - 1)} à portée de voix. Avec un cor de chasse, tes gens viennent de partout.` };
  const la = affut ?? placeDeTir(m, x.animal, p);
  if (!la) return { raison: 'On ne peut pas s’en approcher à pied.' };
  return {
    groupe: groupeId, gibier: x.gibier, moyen, x: la.x, y: la.y, vers: { x: x.animal.x, y: x.animal.y }, heures: f.heures, qui: p.id, ...(avec.length && { avec: avec.map((q) => q.id) }),
    ...(f.chien && chienDresse(m) && !etat(m).sorties.some((q) => q.chien) && { chien: true as const }),
  };
}

export type DemandeChasse =
  /** Chasser ce groupe d'animaux, avec cela. `gens` : lui compris, contre une bête dangereuse. */
  | { genre: 'chasser'; groupe: string; moyen: Moyen; gens?: number }
  /** Faire un équipement ; un affût, près de ce groupe. */
  | { genre: 'equiper'; type: IdEquipement; groupe?: string }
  /** Dresser ce chien : dix jours, une demi-heure par jour. */
  | { genre: 'dresser'; chien: string };
/** L'ordre qui en sort (`ordonner`, `taches.ts`), ou pourquoi non. */
export function ordreDeChasse(m: Monde, p: Personne, d: DemandeChasse): Pick<Ordre, 'genre' | 'cle'> | { raison: string } {
  if (m.sim.seulement) return { raison: 'Ce n’est pas encore utile : pour le moment, personne n’a faim.' };
  if (d.genre === 'chasser') {
    if (estPrete(m, p)) return { raison: `${p.nom} travaille chez une famille : attends son retour, ou rappelle-${estFemme(p) ? 'la' : 'le'}.` };
    const jeune = interditParLAge(m, p, { genre: 'chasser' });
    if (jeune) return { raison: jeune };
    const deja = etat(m).sorties.find((x) => x.qui === p.id && x.groupe === d.groupe);
    if (deja) return { genre: 'travailler', cle: `${CLE}sortie/${deja.id}` };
    const x = preparer(m, p, d.groupe, d.moyen, Math.max(1, Math.min(3, d.gens ?? 1)));
    if ('raison' in x) return x;
    const id = nouvelId(m, 'chasse');
    const cle = `${CLE}sortie/${id}`;
    ecrire(m, { sorties: [...etat(m).sorties, { ...x, id, fait: 0 }] });
    for (const q of x.avec ?? []) { const la = m.sim.personnes.find((y) => y.id === q)!; remplacer(m.sim.personnes, { ...la, ordres: [{ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'travailler', cle }, ...la.ordres] }); }
    return { genre: 'travailler', cle };
  }
  if (d.genre === 'equiper') {
    if (!Object.hasOwn(EQUIPEMENTS_CHASSE, d.type)) return { raison: 'On ne sait pas faire cela.' };
    const deja = etat(m).facons.find((x) => x.type === d.type);
    const f = EQUIPEMENTS_CHASSE[d.type];
    if (!deja && !permis(niveauDe(m), d.type)) return { raison: `${majuscule(f.un)}, ce sera à partir du niveau ${f.niveau - AVANCE.permis}.` };
    const raison = refusFacon(m, deja ?? { type: d.type });
    if (raison) return { raison };
    // Un autre que lui sait le faire : la commande attend cet homme-là.
    if (f.requis && !saitFaire(p, d.type)) return { raison: deja ? 'C’est déjà demandé : ton homme du métier s’en charge.' : 'C’est l’ouvrage d’un homme du métier : demande-le-lui dans Royaume, Domaine, Chasse.' };
    if (deja) return { genre: 'travailler', cle: `${CLE}facon/${deja.id}` };
    let ou: Vec | undefined;
    if (d.type === 'affut') {
      const x = d.groupe === undefined ? null : groupeDe(m.etat, d.groupe);
      const la = x && placeDeTir(m, x.animal, p);
      if (!la) return { raison: 'Un affût se bâtit près des chevreuils : tiens le doigt sur l’un d’eux.' };
      ou = la;
    }
    const id = nouvelId(m, 'equipement');
    ecrire(m, { facons: [...etat(m).facons, { id, type: d.type, fait: 0, ...(ou && { ou }) }] });
    return { genre: 'travailler', cle: `${CLE}facon/${id}` };
  }
  const x = chiensDe(m.etat).find((q) => q.id === d.chien);
  if (!x) return { raison: 'Ce chien n’est plus là.' };
  if (!permisChien(niveauDe(m))) return { raison: `Un chien se dresse à partir du niveau ${CHIEN.niveau - AVANCE.permis}.` };
  const c = etat(m).chien;
  if (c?.id === d.chien && c.seances >= CHIEN.seances) return { raison: 'Il est déjà dressé.' };
  if (!(c?.id === d.chien) && !recetteTenue(m, [{ viande: CHIEN.viande }])) return { raison: 'Pour commencer, il lui faut un quartier de viande.' };
  if (c?.id !== d.chien) ecrire(m, { chien: { id: d.chien, seances: 0 } });
  return travailDresser(m, d.chien) ? { genre: 'travailler', cle: `${CLE}dresser/${d.chien}` } : { raison: c?.jour === jourDe(m) ? 'C’est assez pour aujourd’hui : la suite demain.' : 'On le dresse de jour, de 7 h à 19 h.' };
}
const permisChien = (niveau: number): boolean => CHIEN.niveau <= niveau + AVANCE.permis;
/** Demande un équipement. Le personnage du joueur s'y met, à la suite de ses ordres ; ce que seul un homme du métier sait faire l'attend, et il ira de lui-même. */
export const commanderEquipement = (recu: EtatJeu, type: IdEquipement): ResultatTache => {
  const p = recu.simulation?.personnes.find((x) => x.id === ID_JOUEUR);
  if (!p || !Object.hasOwn(EQUIPEMENTS_CHASSE, type) || !EQUIPEMENTS_CHASSE[type].requis || saitFaire(p, type)) return ordonner(recu, ID_JOUEUR, { genre: 'equiper', type });
  return commander(recu, (m) => {
    if (m.sim.seulement) return { raison: 'Ce n’est pas encore utile : pour le moment, personne n’a faim.' };
    if (etat(m).facons.some((x) => x.type === type)) return { raison: 'C’est déjà demandé : ton homme du métier s’en charge.' };
    if (!permis(niveauDe(m), type)) return { raison: `${majuscule(EQUIPEMENTS_CHASSE[type].un)}, ce sera à partir du niveau ${EQUIPEMENTS_CHASSE[type].niveau - AVANCE.permis}.` };
    const raison = refusFacon(m, { type });
    if (raison) return { raison };
    ecrire(m, { facons: [...etat(m).facons, { id: nouvelId(m, 'equipement'), type, fait: 0 }] });
    return undefined;
  });
};
/** Renonce à un équipement pas encore commencé. */
export const annulerEquipement = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = etat(m).facons.find((x) => x.id === id);
    if (!f) return { raison: 'Cette commande n’existe plus.' };
    if (f.pris) return { raison: 'L’ouvrage est commencé : il faut finir.' };
    ecrire(m, { facons: etat(m).facons.filter((x) => x !== f) });
    return undefined;
  });

// ───────────── Le travail ─────────────

const idsDe = (cle: string): [string, string] => { const [quoi = '', id = ''] = cle.slice(CLE.length).split('/'); return [quoi, id]; };
export function travailChasse(m: Monde, reste: string): Travail | null {
  const [quoi, id] = idsDe(CLE + reste);
  if (quoi === 'dresser') return travailDresser(m, id);
  if (quoi === 'facon') {
    const f = etat(m).facons.find((x) => x.id === id);
    const ou = f && lieuFacon(m, f);
    if (!f || !ou) return null;
    const { heures } = EQUIPEMENTS_CHASSE[f.type];
    return { cle: `${CLE}facon/${id}`, genre: 'equiper', priorite: 2, ...ou, heures, fait: Math.min(heures, f.fait), ensemble: 1 };
  }
  const x = quoi === 'sortie' ? etat(m).sorties.find((q) => q.id === id) : undefined;
  const cle = `${CLE}sortie/${id}`;
  // L'ordre oublié, la partie l'est aussi.
  if (!x || (!x.seul && !m.sim.personnes.some((p) => p.ordres.some((o) => o.cle === cle)))) return null;
  return { cle, genre: 'chasser', priorite: 2, x: x.x, y: x.y, portee: 1.2, heures: x.heures, fait: Math.min(x.heures, x.fait), ensemble: 1 + (x.avec?.length ?? 0), pour: x.qui, regard: x.vers };
}
/** Ce que l'on fait sans un ordre : la partie du chasseur, l'équipement commandé, la séance du chien. */
export const travauxChasse = (m: Monde): Travail[] => [...etat(m).sorties.filter((x) => x.seul).map((x) => travailChasse(m, `sortie/${x.id}`)), ...etat(m).facons.map((f) => travailChasse(m, `facon/${f.id}`)), ...(etat(m).chien ? [travailDresser(m, etat(m).chien!.id)] : [])].flatMap((t) => t ?? []);
/** Le personnage du joueur ne part en chasse que sur ordre. */
export const chasseSurOrdre = (t: Pick<Travail, 'cle'>): boolean => t.cle.startsWith(`${CLE}sortie/`);
export function blocageChasse(m: Monde, t: Travail, sauf?: string): string | null {
  const [quoi, id] = idsDe(t.cle);
  if (quoi === 'dresser') return etat(m).chien?.seances || etat(m).chien?.fait || recetteTenue(m, [{ viande: CHIEN.viande }]) ? null : 'Pour commencer, il lui faut un quartier de viande.';
  if (quoi === 'facon') { const f = etat(m).facons.find((x) => x.id === id); return f ? refusFacon(m, f, sauf) : null; }
  const x = etat(m).sorties.find((q) => q.id === id);
  return !x ? null : refusGibier(m, x.gibier) ?? (nuitNoire(m) && !x.fait ? 'Il fait trop noir : attends l’aube, c’est la meilleure heure.' : null);
}
const alaTache = (m: Monde, cle: string): Personne[] => m.sim.personnes.filter((p) => p.activite.cle === cle && p.activite.genre === 'travailler');
/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export function ouvrerChasse(m: Monde, t: Travail, heures: number): boolean {
  const [quoi, id] = idsDe(t.cle);
  if (quoi === 'dresser') return dresser(m, t, heures);
  if (quoi === 'facon') {
    const f = etat(m).facons.find((x) => x.id === id);
    if (!f) return true;
    if (!f.pris && !prelever(m, recetteTenue(m, EQUIPEMENTS_CHASSE[f.type].recettes) ?? EQUIPEMENTS_CHASSE[f.type].recettes[0]!)) return true;
    const p = alaTache(m, t.cle)[0];
    const fait = f.fait + heures * (p && saitFaire(p, f.type) ? MAIN_DU_METIER : 1);
    if (fait >= t.heures - PETIT) return finirFacon(m, f), true;
    ecrire(m, { facons: etat(m).facons.map((x) => (x === f ? { ...f, fait, pris: true as const } : x)) });
    return false;
  }
  const x = etat(m).sorties.find((q) => q.id === id);
  if (!x) return true;
  // À trois, on n'attend pas trois fois moins longtemps.
  const la = alaTache(m, t.cle).filter((p) => Math.hypot(p.x - x.x, p.y - x.y) <= CHASSE.ensemble);
  const fait = x.fait + heures / Math.max(1, la.filter((p) => p.activite.etape === 'faire').length);
  if (fait < x.heures - PETIT) return ecrire(m, { sorties: etat(m).sorties.map((q) => (q === x ? { ...x, fait } : q)) }), false;
  conclure(m, x, la);
  return true;
}
/** Ce que celui qui finit la partie prend dans ses bras : il le reçoit à la fin de sa minute (`emporter`, appelé par `noterOuvrage`). */
let butin: { m: Monde; id: string; contenu: Contenu } | null = null;
/** La bête paraît, ou non. */
function conclure(m: Monde, x: Sortie, la: readonly Personne[]): void {
  const chef = m.sim.personnes.find((p) => p.id === x.qui);
  const n = etat(m).essais;
  const graine = m.etat.carte!.graine;
  const f = FICHES_GIBIER[x.gibier];
  const gens = Math.max(1, la.length);
  const pris = !refusGibier(m, x.gibier) && hacher(graine, n, 7, 617) < chanceDe(m, x, chef, gens);
  const blesse = !!f.danger && !!chef && hacher(graine, n, 11, 617) < risqueDe(m, x.gibier, x.moyen, gens);
  user(m, x.moyen);
  if (x.gibier === 'renard' && x.moyen === 'arc') user(m, 'pointes');
  ecrire(m, { sorties: etat(m).sorties.filter((q) => q.id !== x.id), essais: n + 1, ...(x.seul && { pauses: { ...etat(m).pauses, [x.qui]: m.sim.pas } }) });
  if (blesse) ecrire(m, { blesses: [...etat(m).blesses.filter((b) => b.id !== x.qui), { id: x.qui, soins: 0, par: x.gibier, pas: m.sim.pas }] });
  let trophee = false;
  if (pris) {
    prendre(m, x);
    trophee = rangerTrophee(m, f.trophee, n);
    for (const [r, q] of entrees(f.donne)) noter(m, 'recolte', r, q);
    partager(m, x, la, f.donne);
  }
  ecrire(m, { nouvelle: { quoi: pris ? 'prise' : 'bredouille', pas: m.sim.pas, n, qui: x.qui, gibier: x.gibier, ...(blesse && { blesse: true as const }), ...(trophee && { trophee: true as const }), x: x.vers.x, y: x.vers.y } });
}
/** Ils rentrent chargés, chacun sa part. */
function partager(m: Monde, x: Sortie, la: readonly Personne[], donne: Contenu): void {
  const gens = la.length ? la : m.sim.personnes.filter((p) => p.id === x.qui);
  if (!m.sim.metiersNouveaux || !gens.length) { for (const [r, q] of entrees(donne)) poserASol(m, r, q, x.x, x.y); return; }
  const part: Contenu = Object.fromEntries(entrees(donne).map(([r, q]) => [r, q / gens.length]));
  // Celui dont c'est le tour cette minute : `gens.ts` va récrire sa fiche ; les autres reçoivent la leur tout de suite.
  const dernier = gens.find((p) => p.id === enCours) ?? gens[0]!;
  for (const p of gens) if (p !== dernier) { const q = m.sim.personnes.find((y) => y.id === p.id)!; remplacer(m.sim.personnes, charge(q, part)); }
  butin = { m, id: dernier.id, contenu: part };
}
const charge = ({ vivres: _vivres, ...p }: Personne, c: Contenu): Personne => ({ ...p, porte: entrees(c).reduce((l, [r, q]) => changer(l, r, q), p.porte) });
let enCours = '';
/** Juste avant sa minute d'ouvrage : qui est-ce ? (`aideDuMetier`, `metiers.ts`.) */
export const prendreSonTour = (id: string): void => void (enCours = id);
export function emporter(m: Monde, p: Personne): Personne {
  const b = butin;
  butin = null;
  return b && b.m === m && b.id === p.id ? charge(p, b.contenu) : p;
}
/** Les bois, la hure, la peau : un meuble tout fait, qui attend sous ton toit (Construire, Meubler, En réserve). */
function rangerTrophee(m: Monde, type: string | undefined, n: number): boolean {
  if (!type || !m.sim.ranges || !Object.hasOwn(MEUBLES, type)) return false;
  // Jamais dans une maison à soi où vit une famille.
  const prises = maisonsPrises(m.etat);
  const h = m.etat.maisons.filter((x) => estCouverte(m.etat, x) && !prises.has(x.id)).sort((a, b) => { const p = joueurDe(m)!; return Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y); })[0];
  if (!h) return false;
  m.sim.ranges = [...m.sim.ranges, { id: nouvelId(m, 'trophee'), type, modele: 0, graine: Math.floor(hacher(m.etat.carte!.graine, n, 13, 617) * 1e6), finition: finitionNeuve(type), qualite: 1, offert: true, maisonId: h.id, depuis: m.sim.pas }];
  return true;
}

// ───────────── Une heure de plus ─────────────

/** Une fois par heure (`passerNature`), seulement si quelqu'un a déjà chassé. */
export function tenirChasse(m: Monde): void {
  const e = etat(m);
  const coins = e.coins.filter((c) => m.sim.pas - c.pas < CHASSE.partie * MINUTES_JOUR);
  const affuts = affutsDe(m);
  if (coins.length !== e.coins.length) ecrire(m, { coins });
  if (affuts.length !== e.affuts.length) ecrire(m, { affuts });
  if (e.blesses.length) {
    const soin = siens(m).some((p) => p.metiers.soigneur !== undefined) ? BLESSURE.soigneur : 1;
    ecrire(m, { blesses: e.blesses.map((b) => ({ ...b, soins: b.soins + soin })).filter((b) => b.soins < BLESSURE.heures && m.sim.personnes.some((p) => p.id === b.id)) });
  }
  // Les parties dont personne ne s'occupe plus s'oublient.
  const vives = e.sorties.filter((x) => (x.seul ? m.sim.personnes.some((p) => p.id === x.qui && p.statut === 'solde') && !(nuitNoire(m) && !alaTache(m, `${CLE}sortie/${x.id}`).length) && !refusGibier(m, x.gibier) : travailChasse(m, `sortie/${x.id}`) !== null));
  if (vives.length !== e.sorties.length) ecrire(m, { sorties: vives });
  for (const p of m.sim.personnes) if (p.statut === 'solde' && ((p.vocation === 'chasseur' && p.autonome) || (p.metiers.chasseur !== undefined && p.consignes.some((c) => c.travaux.includes('chasser'))))) partirSeul(m, p);
}
/** Le chasseur à la solde cherche le petit gibier de lui-même, et s'arrête quand il se fait rare. Jamais le chevreuil, ni le renard, ni le gros : pour eux, on le lui demande. */
function partirSeul(m: Monde, p: Personne): void {
  if (nuitNoire(m) || m.climat.saison === 'printemps' || estBlesse(m, p.id) || !peutChasser(m, p) || effetsDuTemps(m).abri || p.ordres.length || etat(m).sorties.some((x) => x.qui === p.id || x.avec?.includes(p.id)) || m.sim.pas - (etat(m).pauses?.[p.id] ?? -Infinity) < CHASSEUR.pause * 60) return;
  const ouverts = CHASSEUR.gibiers.filter((g) => !refusGibier(m, g) && (Object.keys(FICHES_GIBIER[g].moyens) as Moyen[]).some((x) => libre(m, x)));
  if (!ouverts.length) return;
  // Le plus gros d'abord, à distance égale.
  const l = groupesAutour(m.etat, { x: carteDe(m.etat)!.depart.x + 20, y: carteDe(m.etat)!.depart.y + 20 }, CHASSEUR.rayon).filter((x) => x.nombre > 0 && ouverts.includes(x.gibier) && (m.sim.inaccessibles[`${CLE}${x.animal.id}`] ?? 0) <= m.sim.pas)
    .map((x) => ({ x, note: (FICHES_GIBIER[x.gibier].donne.viande ?? 0) / (60 + Math.hypot(x.animal.x - p.x, x.animal.y - p.y)) })).sort((a, b) => b.note - a.note || (a.x.animal.id < b.x.animal.id ? -1 : 1));
  for (const { x } of l.slice(0, 4)) for (const moyen of (Object.keys(FICHES_GIBIER[x.gibier].moyens) as Moyen[]).filter((q) => libre(m, q)).sort((a, b) => FICHES_GIBIER[x.gibier].moyens[b]! - FICHES_GIBIER[x.gibier].moyens[a]!)) {
    const r = preparer(m, p, x.animal.id, moyen, 1);
    if ('raison' in r) continue;
    ecrire(m, { sorties: [...etat(m).sorties, { ...r, id: nouvelId(m, 'chasse'), fait: 0, seul: true }], pauses: { ...etat(m).pauses, [p.id]: m.sim.pas } });
    return;
  }
}
/** Un blessé fait la moitié de l'ouvrage. S'il a aussi pris froid, le plus lourd des deux compte seul : la moitié, comme on le dit, et pas moins. */
export const ardeurDuBlesse = (m: Pick<Monde, 'sim'>, id: string): number => (m.sim.chasse?.blesses.length && estBlesse(m, id) ? BLESSURE.ouvrage / (m.sim.personnes.find((p) => p.id === id)?.vie?.mal ? MALADIES.ouvrage : 1) : 1);

// ───────────── Prévenir ─────────────

const Il = (p: Personne): string => (p.statut === 'joueur' ? 'Ton personnage' : p.nom);
const direDonne = (c: Contenu): string => entrees(c).map(([r, q]) => (q < 1 ? { viande: 'un peu de viande', peaux: 'un bout de peau', plumes: 'quelques plumes', fourrures: 'une fourrure' }[r as 'viande'] ?? quantiteEnClair(r, q) : quantiteEnClair(r, q))).join(', ').replace(/, ([^,]*)$/, ' et $1');
export { direDonne as direButin };
const heuresDeSoins = (m: Pick<Monde, 'sim'>, b: { soins: number }): number => (BLESSURE.heures - b.soins) / (siens(m).some((p) => p.metiers.soigneur !== undefined) ? BLESSURE.soigneur : 1);
export function direNouvelleChasse(m: Monde, n: NouvelleChasse): string {
  const p = m.sim.personnes.find((x) => x.id === n.qui);
  const f = n.gibier && FICHES_GIBIER[n.gibier];
  switch (n.quoi) {
    case 'fini': return `${majuscule(EQUIPEMENTS_CHASSE[n.type!].nom)} : c’est fait. ${EQUIPEMENTS_CHASSE[n.type!].sert}`;
    case 'dresse': return 'Ton chien est dressé : il trouve et rapporte lièvres, faisans et renards.';
    default: {
      const debut = n.quoi === 'prise' ? `${p ? Il(p) : 'On'} rapporte ${f!.un} : ${direDonne(f!.donne)}.` : `Bredouille : ${f!.les} se sont ${f!.fonds === 'oiseaux' || n.gibier === 'faisan' || n.gibier === 'canard' ? 'envolé' : 'sauvé'}${f!.feminin ? 'e' : ''}s.`;
      return `${debut}${n.trophee ? ' Son trophée t’attend parmi tes meubles en réserve.' : ''}${n.blesse && p ? ` ${Il(p)} est blessé${p.statut !== 'joueur' && estFemme(p) ? 'e' : ''}, sans gravité.` : ''}`;
    }
  }
}
export function alertesChasse(m: Monde): Alerte[] {
  const e = etat(m);
  const res: Alerte[] = [];
  const { nouvelle: n } = e;
  // Le chasseur à la solde ne dit pas chacune de ses parties perdues.
  if (n && m.sim.pas - n.pas < DIRE_CHASSE * 60 && !(n.quoi === 'bredouille' && !n.blesse && n.qui !== ID_JOUEUR)) res.push({ id: `chasse:${n.quoi}:${n.n}`, niveau: n.blesse ? 'attention' : 'info', phrase: direNouvelleChasse(m, n), ...(n.x !== undefined && n.y !== undefined && { ou: { x: n.x, y: n.y } }) });
  for (const b of e.blesses) {
    const p = m.sim.personnes.find((x) => x.id === b.id);
    const reste = Math.max(1, Math.ceil(heuresDeSoins(m, b) / 24));
    if (p) res.push({ id: `blesse:${b.id}`, niveau: 'info', phrase: `${Il(p)} est blessé${p.statut !== 'joueur' && estFemme(p) ? 'e' : ''} et fait la moitié de l’ouvrage : encore ${jours(reste)}.${siens(m).some((q) => q.metiers.soigneur !== undefined) ? '' : ' Un soigneur le guérirait deux fois plus vite.'}`, ou: { x: p.x, y: p.y } });
  }
  return res;
}

// ───────────── Lire ─────────────

export interface OffreDeChasse {
  moyen: Moyen;
  nom: string;
  /** Lui compris. */
  gens: number;
  possible: boolean;
  raison?: string;
  chance: number;
  risque: number;
  heures: number;
  /** On n'en a pas : à faire d'abord. */
  aFaire?: IdEquipement;
}
export interface VueGibier {
  id: string;
  gibier: Gibier;
  nom: string;
  nombre: number;
  x: number;
  y: number;
  domaine: number;
  /** Ce qui l'empêche, quelle que soit l'arme. */
  raison?: string;
  /** Il faut un titre, et l'on n'en a pas. */
  titre?: true;
  offres: readonly OffreDeChasse[];
  donne: Contenu;
  chien: boolean;
  /** Pour un chevreuil : un affût tout près. */
  affut?: boolean;
  /** Il y est déjà. */
  sortie?: { cle: string; part: number };
  aube: boolean;
}
/** Un groupe touché : avec quoi le chasser, et combien on a de chances. */
export function vueGibier(m: Monde, groupeId: string): VueGibier | null {
  const x = groupeDe(m.etat, groupeId);
  const p = joueurDe(m);
  if (!x || !p || m.sim.seulement) return null;
  const f = FICHES_GIBIER[x.gibier];
  const raison = refusGibier(m, x.gibier);
  const niveau = niveauDe(m);
  const la = etat(m).sorties.find((q) => q.qui === p.id && q.groupe === groupeId);
  const chien = !!f.chien && chienDresse(m);
  const moyens = (Object.keys(f.moyens) as Moyen[]).filter((y) => pieceDe(m, y) || permis(niveau, y));
  const affut = x.gibier === 'chevreuil' ? !!affutPres(m, x.animal) : undefined;
  const offres = (f.titre && !aUnTitre(m) ? [] : moyens.length ? moyens : (Object.keys(f.moyens) as Moyen[]).slice(0, 1)).flatMap((moyen): OffreDeChasse[] => (f.danger ? [1, 2, 3] : [1]).map((gens) => {
    const r = preparer(m, p, groupeId, moyen, gens);
    const aFaire = !pieceDe(m, moyen) ? moyen : x.gibier === 'renard' && moyen === 'arc' && !pieceDe(m, 'pointes') ? 'pointes' as const : x.gibier === 'chevreuil' && moyen === 'arc' && !affut ? 'affut' as const : undefined;
    return { moyen, nom: majuscule(EQUIPEMENTS_CHASSE[moyen].avec!), gens, possible: !('raison' in r), ...('raison' in r && { raison: r.raison }), chance: chanceDe(m, { groupe: groupeId, gibier: x.gibier, moyen, ...(chien && { chien: true as const }) }, p, gens), risque: risqueDe(m, x.gibier, moyen, gens), heures: f.heures, ...(aFaire && { aFaire }) };
  }));
  return {
    id: groupeId, gibier: x.gibier, nom: majuscule(x.nombre > 1 ? f.noms : f.nom), nombre: x.nombre, x: x.animal.x, y: x.animal.y, domaine: x.animal.domaine, ...(raison && { raison }), ...(f.titre && !aUnTitre(m) && { titre: true as const }), offres, donne: f.donne, chien,
    ...(affut !== undefined && { affut }), ...(la && { sortie: { cle: `${CLE}sortie/${la.id}`, part: la.fait / la.heures } }), aube: bonneHeure(m),
  };
}
export interface VueEquipement {
  type: IdEquipement;
  nom: string;
  sert: string;
  niveau: number;
  /** Combien on en a, et l'état du plus usé, 0..1. */
  nombre: number;
  etat: number;
  /** En train de se faire : 0..1. */
  avancement?: number;
  facon?: string;
  possible: boolean;
  raison?: string;
  materiaux: Contenu;
  heures: number;
}
export interface LigneGibier {
  gibier: Gibier;
  nom: string;
  titre: boolean;
  /** Ce qu'il faut, en deux ou trois mots, et si on l'a. */
  avec: string;
  pret: boolean;
  /** « Rare : 3 jours », « En automne et en hiver », « Il y en a ». */
  etat: string;
  rare: boolean;
  /** Le groupe découvert le plus proche. */
  proche?: { id: string; x: number; y: number; d: number };
  prises: number;
}
export interface VueChasse {
  equipement: readonly VueEquipement[];
  /** Ce que l'on ne peut pas encore faire : montré avec le gibier qui l'attend, jamais proposé. */
  gibiers: readonly LigneGibier[];
  titre: boolean;
  chien: { id: string; seances: number; dresse: boolean; faitDuJour: boolean } | { possible: boolean; raison?: string; id?: string };
  affuts: readonly { id: string; x: number; y: number; jours: number }[];
  blesses: readonly { id: string; nom: string; jours: number }[];
  collets: number;
  prises: number;
}
export function vueChasse(m: Monde): VueChasse | null {
  const p = joueurDe(m);
  if (!p || m.sim.seulement || !m.etat.carte) return null;
  const e = etat(m);
  const niveau = niveauDe(m);
  const autour = groupesAutour(m.etat, p, REPERER).filter((x) => x.nombre > 0);
  const equipement = IDS_EQUIPEMENT.filter((type) => type !== 'affut' && (permis(niveau, type) || pieceDe(m, type))).map((type): VueEquipement => {
    const f = EQUIPEMENTS_CHASSE[type];
    const facon = e.facons.find((x) => x.type === type);
    const x = pieceDe(m, type);
    const raison = facon ? refusFacon(m, facon) : refusFacon(m, { type });
    return { type, nom: f.nom, sert: f.sert, niveau: f.niveau, nombre: e.equipement.filter((q) => q.type === type).length, etat: x ? 1 - x.usure / (f.essais ?? Infinity) : 0, ...(facon && { avancement: facon.fait / f.heures, facon: facon.id }), possible: !raison && !facon, ...(raison && { raison }), materiaux: recetteTenue(m, f.recettes) ?? f.recettes[0]!, heures: f.heures };
  });
  const gibiers = GIBIERS.map((g): LigneGibier => {
    const f = FICHES_GIBIER[g];
    const moyens = Object.keys(f.moyens) as Moyen[];
    const la = moyens.filter((x) => pieceDe(m, x));
    const dabord = moyens.find((x) => permis(niveau, x)) ?? moyens[0]!;
    const pointes = g === 'renard' && la.includes('arc') && !la.includes('arc_long') && !pieceDe(m, 'pointes');
    const affut = g === 'chevreuil' && la.includes('arc') && !la.includes('arc_long') && !e.affuts.length;
    const nom = (x: IdEquipement): string => ({ arc: 'Arc', arc_long: 'Arc long', epieu: 'Épieu ferré', epieu_acier: 'Épieu d’acier', filet: 'Filet', fronde: 'Fronde', affut: 'Affût', pointes: 'Pointes de fer', cor: 'Cor' })[x];
    const trop = (x: IdEquipement): string => (permis(niveau, x) ? nom(x) : `${nom(x)}, niv. ${EQUIPEMENTS_CHASSE[x].niveau}`);
    const n = rareEncore(m, g);
    const saison = f.saisons.includes(m.climat.saison);
    const proche = autour.find((x) => x.gibier === g);
    return {
      gibier: g, nom: majuscule(f.noms), titre: !!f.titre, pret: la.length > 0 && !pointes && !affut, avec: pointes ? trop('pointes') : affut ? trop('affut') : la.length ? la.map(nom).join(', ') : trop(dabord),
      etat: n ? `Rare : ${jours(n)}` : saison ? (proche ? 'Il y en a' : 'Aucun en vue') : `On les chasse ${direSaisons(g)}`, rare: n > 0 || !saison, ...(proche && { proche: { id: proche.animal.id, x: proche.animal.x, y: proche.animal.y, d: proche.d } }), prises: e.prises[g] ?? 0,
    };
  });
  const chien = chiensDe(m.etat);
  return {
    equipement, gibiers, titre: aUnTitre(m), collets: (m.sim.peche?.collets.length ?? 0) + (m.sim.peche?.prets ?? 0), prises: Object.values(e.prises).reduce((n, x) => n + x, 0),
    chien: e.chien && chien.some((x) => x.id === e.chien!.id) ? { id: e.chien.id, seances: e.chien.seances, dresse: chienDresse(m), faitDuJour: e.chien.jour === jourDe(m) } : !permisChien(niveau) ? { possible: false, raison: `À partir du niveau ${CHIEN.niveau - AVANCE.permis}` } : !chien.length ? { possible: false, raison: 'Pose d’abord un chien chez toi.' } : { possible: true, id: chien[0]!.id },
    affuts: e.affuts.map((a) => ({ id: a.id, x: a.x, y: a.y, jours: Math.max(0, Math.ceil(AFFUT.jours - (m.sim.pas - a.depuis) / MINUTES_JOUR)) })),
    blesses: e.blesses.flatMap((b) => { const q = m.sim.personnes.find((y) => y.id === b.id); return q ? [{ id: b.id, nom: q.nom, jours: Math.max(1, Math.ceil(heuresDeSoins(m, b) / 24)) }] : []; }),
  };
}
/** Pour l'image : qui chasse, d'où et vers où, avec quoi ; et les affûts. */
export interface ScenesDeChasse {
  sorties: readonly { id: string; groupe: string; x: number; y: number; vers: Vec; moyen: Moyen; gens: readonly string[]; chien: boolean; part: number; surPlace: boolean }[];
  /** `vers` : la direction où l'on guette. */
  affuts: readonly { id: string; x: number; y: number; part: number; vers: number }[];
  /** Change quand une partie vient de finir : la bête a paru là. */
  essais: number;
  fin?: { x: number; y: number };
}
const guets = new WeakMap<object, number>();
/** Vers le chevreuil le plus proche de l'affût. Cherché une fois : la carte ne bouge pas. */
function guetVers(e: EtatJeu, a: Vec): number {
  let v = guets.get(a);
  if (v === undefined) { const g = groupesAutour(e, a, AFFUT.rayon + 20).find((x) => x.gibier === 'chevreuil'); guets.set(a, (v = g ? Math.atan2(g.animal.y - a.y, g.animal.x - a.x) : 0)); }
  return v;
}
export function scenesDeChasse(e: EtatJeu): ScenesDeChasse | null {
  const c = e.simulation?.chasse;
  if (!c) return null;
  const n = c.nouvelle;
  return {
    sorties: c.sorties.map((x) => { const cle = `${CLE}sortie/${x.id}`; const gens = e.simulation!.personnes.filter((p) => p.activite.cle === cle); return { id: x.id, groupe: x.groupe, x: x.x, y: x.y, vers: x.vers, moyen: x.moyen, gens: gens.map((p) => p.id), chien: !!x.chien, part: x.fait / x.heures, surPlace: gens.some((p) => p.activite.etape === 'faire') }; }),
    affuts: [...c.affuts.map((a) => ({ id: a.id, x: a.x, y: a.y, part: 1, vers: guetVers(e, a) })), ...c.facons.flatMap((f) => (f.ou && f.pris ? [{ id: f.id, ...f.ou, vers: guetVers(e, f.ou), part: f.fait / EQUIPEMENTS_CHASSE[f.type].heures }] : []))],
    essais: c.essais, ...((n?.quoi === 'prise' || n?.quoi === 'bredouille') && n.x !== undefined && n.y !== undefined && { fin: { x: n.x, y: n.y } }),
  };
}
/** La partie de quelqu'un : pour sa pose. */
export const sortieDe = (m: Pick<Monde, 'sim'>, cle: string | undefined): Sortie | undefined => (cle?.startsWith(`${CLE}sortie/`) ? m.sim.chasse?.sorties.find((x) => cle.endsWith(`/${x.id}`)) : undefined);
