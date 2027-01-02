import { MEUBLES } from '../donnees/meubles';
import { estUneLanterne } from '../donnees/richesses-meubles';
import { richesseDuMeuble } from './meubles-riches';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { contoursMonde, poseMonde } from '../modele/etat';
import { niveauDuMeuble, planDuNiveau, vueDuNiveau } from '../modele/etages-maison';
import { contient, versMonde } from '../modele/geometrie';
import type { PlanMaison } from '../modele/plan';
import { PROPRIETAIRE_JOUEUR, faitNuit, proprietaireDe } from '../modele/portes';
import type { IdFinition } from '../donnees/finitions';
import type { Alerte } from './alertes';
import type { Activite, MeubleRange, Personne, Stock } from './contrat';
import { estFait } from './bati';
import { allerAuPlein, bougiesPour, rendreSesBougies } from './bougies';
import { libreLa, prendreLibre } from './cote';
import type { IdRessource } from '../donnees/ressources';
import type { EtatDemeures } from './demeures-etat';
import type { Allumage, ResteLanterne } from './lanternes-etat';
import { BOUGIES_SUR_SOI, DANS_LE_NOIR, HEURES_NUIT, LANTERNES, REGARNIR, TORCHE } from './donnees/lanternes';
import { DT, type Monde, mettre, noter, parEtat, quantite, remplacer, vue } from './monde';
import { finitionDe } from './chantiers';
import { maisonOu } from './gens';
import { creuseEn, demeureEn, logementDe } from './roche';
import { estFemme } from './embauche';
import { nomDuStock } from './atteindre';
import { meubleDeFamille } from './familles-union';
import { enGage, rangerMeuble } from './mobilier';
import { type ResultatTache, commander } from './taches';
import { estPrise, peutSeServir } from './terres';

/**
 * Les lanternes s'épuisent et se regarnissent ; sous terre, chacun s'éclaire avec la lumière qu'il a à sa place « Lumière », ou va lentement
 * dans le noir. Rien de tout cela tant que `Simulation.demeures` est absent.
 *
 * Une lanterne posée dehors brûle toute la nuit. Dans une maison, seulement quand quelqu'un est éveillé dans sa pièce et qu'il y fait noir, à moins que
 * le joueur ait choisi « Toute la nuit » ou « Éteinte ». Personne ne l'emprunte. Une lumière ÉQUIPÉE vient de la réserve de
 * meubles et y RESTE inscrite (`Simulation.ranges`) ; la personne n'en garde que l'identifiant (`Personne.lumiere`). Qui part ou meurt la rend
 * donc sans rien faire, et l'avoir, le prêteur et la place sous le toit la comptent une fois. Elle s'allume toute seule sous terre, et dehors la
 * nuit ; elle ne s'use qu'allumée. Vide, on y remet
 * une bougie dès qu'elle doit servir, s'il y en a. Celles des familles, et celles du jardin, ne s'épuisent pas.
 */
type Lumineux = Pick<MeublePose, 'type' | 'richesse'>;
/** Posée ou rangée. */
type Lampe = Lumineux & { readonly id: string };
const estLanterne = (m: Lumineux): boolean => estUneLanterne(m.type);
const sePorte = (m: Lumineux): boolean => estLanterne(m) || m.type === 'torche';
export const qualiteLanterne = (m: Lumineux): (typeof LANTERNES)[number] => LANTERNES[richesseDuMeuble(m)]!;
/** Combien d'heures elle brûle, pleine. */
export const dureeDe = (m: Lumineux): number => (estLanterne(m) ? qualiteLanterne(m).nuits : TORCHE.nuits) * HEURES_NUIT;
/** Jusqu'où elle éclaire dans la main (m). */
export const porteeDeLumiere = (m: Lumineux): number => (estLanterne(m) ? qualiteLanterne(m).portee : TORCHE.portee);

const restes = (etat: EtatJeu): readonly ResteLanterne[] => etat.simulation?.demeures?.lanternes ?? [];
/** Heures qu'il lui reste : pleine si l'on n'en sait rien. */
export const resteDeLanterne = (etat: EtatJeu, m: Lampe): number => Math.min(dureeDe(m), restes(etat).find((l) => l.id === m.id)?.reste ?? Infinity);
const quandDe = (sim: Pick<Monde['sim'], 'demeures'>, id: string): Allumage | undefined => sim.demeures?.lanternes?.find((l) => l.id === id)?.quand;
const eveille = (p: Personne): boolean => !(p.activite.genre === 'dormir' && p.activite.etape === 'faire');
/** Quelqu'un est éveillé dans sa pièce ; dans la montagne, dans sa demeure. */
function quelquUn(etat: EtatJeu, l: MeublePose, chez: string): boolean {
  const gens = etat.simulation!.personnes.filter((p) => eveille(p) && p.etage === undefined);
  const maison = etat.maisons.find((x) => x.id === chez);
  if (!maison) return gens.some((p) => demeureEn(etat, p)?.id === chez);
  const n = niveauDuMeuble(l);
  const la = gens.filter((p) => (p.auNiveau ?? 0) === n);
  const plan = la.length ? planDuNiveau(maison, n) : null;
  if (!plan) return false;
  const ou = versMonde(maison, l);
  const piece = contoursMonde(plan).find((c) => contient(c, ou)) ?? contoursMonde(plan).find((c) => contient(c, ou, 0.3));
  return !!piece && la.some((p) => contient(piece, p));
}
/** Posée : doit-elle brûler en ce moment, s'il lui reste de quoi ? */
function sert(etat: EtatJeu, l: MeublePose, heure: number): boolean {
  const nuit = faitNuit(heure);
  const chez = logementDe(etat, l);
  const quand = quandDe(etat.simulation!, l.id);
  if (chez === null) return nuit;
  if (quand === 'eteinte') return false;
  return nuit && quand === 'nuit' ? true : (nuit || niveauDuMeuble(l) < 0) && quelquUn(etat, l, chez);
}
/** Posées chez le joueur, et que l'on voit éteintes : vides, éteintes par choix, ou sans personne d'éveillé autour quand il fait noir. */
export const lanternesEteintes = parEtat((etat): ReadonlySet<string> => {
  const res = new Set<string>();
  if (!etat.simulation?.demeures) return res;
  const { heure } = etat.horloge;
  for (const l of etat.meubles) {
    if (!estLanterne(l) || !estFait(etat, l.id) || !aMoi(etat, l)) continue;
    const noir = faitNuit(heure) || niveauDuMeuble(l) < 0;
    if (resteDeLanterne(etat, l) <= 0 || quandDe(etat.simulation!, l.id) === 'eteinte' || (noir && !sert(etat, l, heure))) res.add(l.id);
  }
  return res;
});

const sousTerre = (p: Pick<Personne, 'auNiveau'>): boolean => (p.auNiveau ?? 0) < 0;
type Lu = Pick<Monde, 'etat' | 'sim'>;
/** Ce qu'il a à sa place « Lumière » : une lumière rangée, que l'on n'a pas ressortie entre-temps. */
const equipee = ({ etat, sim }: Lu, p: Pick<Personne, 'lumiere'>): MeubleRange | undefined => (p.lumiere === undefined || etat.meubles.some((x) => x.id === p.lumiere) ? undefined : sim.ranges?.find((r) => r.id === p.lumiere && sePorte(r)));
/** Ce qui l'éclaire en ce moment : sa lumière, si elle est allumée. */
export function lumierePortee(etat: EtatJeu, p: Pick<Personne, 'lumiere' | 'eclaire'>): { sorte: 'torche' | 'lanterne'; portee: number } | null {
  const sim = etat.simulation;
  const l = sim?.demeures && p.eclaire ? equipee({ etat, sim }, p) : undefined;
  return l && resteDeLanterne(etat, l) > 0 ? { sorte: estLanterne(l) ? 'lanterne' : 'torche', portee: porteeDeLumiere(l) } : null;
}
/** Part de son allure dans le noir. */
export const pasDansLeNoir = (p: Pick<Personne, 'noir'>): number => (p.noir ? DANS_LE_NOIR.marche : 1);
export const ouvrageDansLeNoir = (p: Pick<Personne, 'noir'>): number => (p.noir ? DANS_LE_NOIR.ouvrage : 1);

/** La maison sous laquelle il est : celle qui le contient vraiment ; à défaut, contre son mur. Deux maisons peuvent se toucher. */
function maisonDessus(etat: EtatJeu, p: Personne): PlanMaison | undefined {
  const sous = (marge: number): PlanMaison | undefined => etat.maisons.find((m) => { const q = planDuNiveau(m, p.auNiveau!); return !!q && contoursMonde(q).some((c) => contient(c, p, marge)); });
  return sous(0) ?? sous(0.3);
}

const resteDe = (m: Monde, l: Lampe): number => Math.min(dureeDe(l), m.sim.demeures!.lanternes?.find((x) => x.id === l.id)?.reste ?? Infinity);
function ecrire(m: Monde, l: Lampe, reste: number, quand: Allumage | undefined = quandDe(m.sim, l.id)): void {
  const d = m.sim.demeures!;
  const autres = (d.lanternes ?? []).filter((x) => x.id !== l.id);
  const { lanternes: _l, ...sans } = d;
  // Un arrondi de calcul ne laisse pas une lanterne ni vide ni allumée.
  if (reste < 1e-6) reste = 0;
  const liste = reste >= dureeDe(l) && !quand ? autres : [...autres, { id: l.id, reste: Math.min(reste, dureeDe(l)), ...(quand && { quand }) }].sort((a, b) => (a.id < b.id ? -1 : 1));
  const suite: EtatDemeures = { ...sans, ...(liste.length && { lanternes: liste }) };
  m.sim.demeures = suite;
}
/**
 * Y remettre de quoi brûler. Faux : il n'y en a plus, elle reste éteinte. `p` : qui la tient ; pour sa lanterne, une des bougies qu'il a sur lui,
 * pour sa torche, une paille de là où il a le droit ; personne : c'est celle du joueur, posée chez lui, et ses réserves à lui servent, jamais celles d'une famille.
 */
function regarnie(m: Monde, l: Lampe, p?: Personne): boolean {
  if (p && estLanterne(l)) {
    // La sienne : une bougie qu'il a sur lui, déjà comptée quand il l'a prise.
    if (!p.bougies) return false;
    const { bougies, ...sans } = p;
    remplacer(m.sim.personnes, { ...sans, ...(bougies > 1 && { bougies: bougies - 1 }) });
    ecrire(m, l, dureeDe(l));
    return true;
  }
  const [[r, q]] = Object.entries(estLanterne(l) ? REGARNIR.lanterne : REGARNIR.torche) as [[IdRessource, number]];
  // Ce qui est mis de côté pour un atelier n'est pas à nous.
  const la = (s: Stock): boolean => (p ? peutSeServir(m, p, s, r) : !estPrise(m, s));
  if (libreLa(m, r, la) < q) return false;
  noter(m, 'brule', r, prendreLibre(m, r, q, undefined, la));
  ecrire(m, l, dureeDe(l));
  return true;
}
/** Elle doit servir : pleine, ou regarnie. */
const prete = (m: Monde, l: Lampe, p?: Personne): boolean => resteDe(m, l) > 0 || regarnie(m, l, p);
/** Encore en chantier, elle n'éclaire pas, ne brûle rien et ne se prend pas. */
const faite = (m: Lu, l: Lampe): boolean => estFait(vue(m), l.id);

/** Dehors, la nuit, debout : là où les lanternes posées brûlent aussi. Ni sous un toit, ni dans la montagne, ni couché. */
const dehorsLaNuit = (m: Monde, p: Personne): boolean =>
  faitNuit(m.heure) && !p.auNiveau && p.etage === undefined && !(p.activite.genre === 'dormir' && p.activite.etape === 'faire') && !maisonOu(m, p) && !(m.sim.montagne && creuseEn(m.etat, p));
/** Chaque minute : chacun s'éclaire avec la sienne, là où elle sert, et elle s'use ; ses gens qui n'en ont pas en prennent une avant de descendre. */
export function tenirLumieres(m: Monde): void {
  const { personnes } = m.sim;
  for (const [i, p] of personnes.entries()) {
    const bas = sousTerre(p);
    if (p.lumiere === undefined && !p.noir && !p.eclaire && !bas) continue;
    let sienne = equipee(m, p);
    let noir = false;
    let prise: MeubleRange | undefined;
    if (bas || (sienne && dehorsLaNuit(m, p))) {
      prise = sienne && prete(m, sienne, p) ? sienne : undefined;
      // Le joueur choisit la sienne ; ses gens se servent, pour descendre seulement, si ce qu'il leur a donné manque ou est vide.
      if (!prise && bas && p.statut === 'solde') {
        prise = libres(m).sort(meilleure).find((l) => prete(m, l, p));
        if (prise) sienne = prise;
      }
      if (prise) ecrire(m, prise, resteDe(m, prise) - DT);
      noir = bas && !prise && !eclaireeIci(m, p);
    }
    if (p.lumiere !== sienne?.id || !!p.noir !== noir || !!p.eclaire !== !!prise) ecrireSur(m, i, p, { lumiere: sienne?.id, noir, eclaire: !!prise });
  }
  if (m.sim.pas % PAS_POSEES === 0) brulerPosees(m);
}
function ecrireSur(m: Monde, i: number, qui: Personne, { lumiere, noir, eclaire }: { lumiere: string | undefined; noir?: boolean; eclaire?: boolean }): void {
  // Une bougie vient peut-être de quitter sa poche : on repart de ce qu'il est maintenant.
  const { lumiere: _l, noir: _n, eclaire: _e, ...libre } = m.sim.personnes[i]!;
  mettre(m.sim.personnes, i, { ...libre, ...(lumiere !== undefined && { lumiere }), ...(noir && { noir: true as const }), ...(eclaire && lumiere !== undefined && { eclaire: true as const }) });
  // Sans lanterne, il ne garde pas de bougies.
  const l = equipee(m, { lumiere });
  if (!l || !estLanterne(l)) rendreSesBougies(m, qui.id, qui);
}
/** Entre deux ouvrages : plus qu'une bougie pour sa lanterne, il va faire le plein. Null : rien à faire. */
export function pleinAFaire(m: Monde, p: Personne): Activite | null {
  if (!m.sim.demeures || p.lumiere === undefined || p.statut === 'libre') return null;
  const l = equipee(m, p);
  return l && estLanterne(l) ? allerAuPlein(m, p) : null;
}
const meilleure = (a: Lampe, b: Lampe): number => porteeDeLumiere(b) - porteeDeLumiere(a) || (a.id < b.id ? -1 : 1);
/** En réserve, que personne n'a et que l'on n'a ni ressorties ni mises en gage. */
function libres(m: Lu): MeubleRange[] {
  const prises = new Set(m.sim.personnes.map((p) => p.lumiere));
  return (m.sim.ranges ?? []).filter((r) => sePorte(r) && !prises.has(r.id) && !m.etat.meubles.some((x) => x.id === r.id) && !enGage(m, r.id));
}

// ───────────── La place « Lumière » ─────────────

export interface LumiereVue { id: string; type: string; modele: number; finition: IdFinition; /** « Lanterne ». */ nom: string; /** Mètres. */ portee: number; /** Nuits, pleine. */ nuits: number; /** Ce qu'il lui reste, 0..1. */ part: number }
export interface VueLumiere {
  /** À qui est la place. */
  id: string;
  porte?: LumiereVue;
  /** Les bougies qu'il a sur lui ; absent : il n'a pas de lanterne. */
  surLui?: { n: number; plein: number };
  /** Pour dire « Sur elle ». */
  elle: boolean;
  /** Ce qu'il peut prendre en réserve, et où cela se trouve. */
  bougies: { n: number; ou: readonly { nom: string; n: number }[] };
  /** Avec une torche : la paille qu'il peut prendre. */
  paille?: number;
  /** Libres, en réserve, la meilleure d'abord ; `la` : combien de pareilles. */
  offres: readonly (LumiereVue & { la: number })[];
  /** Posées dans ses maisons ou dehors, jamais chez une famille : le joueur peut en prendre une (`prendrePosee`). */
  posees: readonly LumiereVue[];
}
/** Null : pas de mise à jour des maisons, ou ce n'est pas quelqu'un de chez toi. */
export function placeLumiere(etat: EtatJeu, id: string): VueLumiere | null {
  const sim = etat.simulation;
  const p = sim?.personnes.find((x) => x.id === id);
  if (!sim?.demeures || !sim.ranges || !p || p.statut === 'libre') return null;
  const m = { etat, sim: sim as Monde['sim'] };
  const voir = (r: MeubleRange | (MeublePose & { finition: IdFinition })): LumiereVue => ({ id: r.id, type: r.type, modele: r.modele, finition: r.finition, nom: MEUBLES[r.type]!.nom, portee: porteeDeLumiere(r), nuits: dureeDe(r) / HEURES_NUIT, part: resteDeLanterne(etat, r) / dureeDe(r) });
  const la = new Map<string, LumiereVue & { la: number }>();
  for (const v of libres(m).sort(meilleure).map(voir)) {
    const cle = [v.type, v.modele, v.finition, v.portee, v.part.toFixed(2)].join('/');
    const x = la.get(cle);
    if (x) x.la++; else la.set(cle, { ...v, la: 1 });
  }
  const sienne = equipee(m, p);
  const ou = sim.stocks.flatMap((s) => { const n = s.genre === 'foyer' || !peutSeServir(m as Monde, p, s, 'bougies') ? 0 : Math.floor(quantite(s.contenu, 'bougies') + 1e-6); return n ? [{ nom: s.genre === 'sol' ? 'un tas à terre' : nomDuStock(m as Monde, s).nom, n }] : []; }).sort((a, b) => b.n - a.n);
  return {
    ...(sienne && (estLanterne(sienne) ? { surLui: { n: p.bougies ?? 0, plein: BOUGIES_SUR_SOI.plein } } : { paille: Math.floor(libreLa(m, 'paille', (s) => peutSeServir(m as Monde, p, s, 'paille')) + 1e-6) })), elle: p.statut !== 'joueur' && estFemme(p), bougies: { n: bougiesPour(m, p), ou },
    id, ...(sienne && { porte: voir(sienne) }), offres: [...la.values()], posees: posees(m).sort(meilleure).map((l) => voir({ ...l, finition: finitionDe(etat, l) })),
  };
}
/** Une lumière bâtie, à toi : ni chez une famille, ni en garantie chez le prêteur. */
const posees = (m: Lu): MeublePose[] => m.etat.meubles.filter((l) => sePorte(l) && faite(m, l) && !enGage(m, l.id) && aMoi(m.etat, l));
const aMoi = (etat: EtatJeu, l: MeublePose): boolean => {
  const chez = l.maisonId === null ? undefined : etat.maisons.find((x) => x.id === l.maisonId);
  return !meubleDeFamille(etat, l) && !(chez && proprietaireDe(chez) !== PROPRIETAIRE_JOUEUR);
};
const quiEst = (m: Monde, id: string): number => (m.sim.demeures ? m.sim.personnes.findIndex((p) => p.id === id && p.statut !== 'libre') : -1);
/** Met cette lumière de la réserve à sa place. Celle d'avant est de nouveau libre. */
export const equiperLumiere = (recu: EtatJeu, id: string, meubleId: string): ResultatTache =>
  commander(recu, (m) => {
    const i = quiEst(m, id);
    const l = libres(m).find((r) => r.id === meubleId);
    if (i < 0) return { raison: 'Cela ne peut pas se mettre.' };
    if (!l) return { raison: m.sim.personnes.some((p) => p.lumiere === meubleId) ? 'Quelqu’un la porte déjà.' : 'Elle n’est plus en réserve.' };
    const p = m.sim.personnes[i]!;
    ecrireSur(m, i, p, { lumiere: meubleId, noir: !!p.noir });
    return { avis: `${MEUBLES[l.type]!.nom} : ${p.statut === 'joueur' ? 'tu l’allumes' : `${p.nom} l’allume`} dehors la nuit, et au sous-sol.` };
  });
/** Prend une lumière posée chez toi et la lui met, d'un seul geste : c'est toujours le joueur qui le décide. */
export function prendrePosee(recu: EtatJeu, id: string, meubleId: string): ResultatTache {
  if (!placeLumiere(recu, id)?.posees.some((l) => l.id === meubleId)) return { ok: false, raison: 'Elle n’est plus là.' };
  const r = rangerMeuble(recu, meubleId);
  return r.ok ? equiperLumiere(r.etat, id, meubleId) : r;
}
/** Ôte sa lumière : elle est de nouveau libre, en réserve. */
export const oterLumiere = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const i = quiEst(m, id);
    const p = m.sim.personnes[i];
    if (!p || p.lumiere === undefined) return { raison: 'Il n’y a rien à enlever.' };
    ecrireSur(m, i, p, { lumiere: undefined, noir: !!p.noir });
    return { avis: 'Elle est retournée en réserve.' };
  });
/** Ce qu'il y a à dire d'une lanterne posée dans une maison du joueur ; null : ce n'en est pas une, ou elle est dehors, où elle brûle toute la nuit. */
export function lireLanterne(etat: EtatJeu, id: string): { quand: Allumage | 'auto'; reste: number; duree: number } | null {
  const l = etat.meubles.find((x) => x.id === id);
  return etat.simulation?.demeures && l && estLanterne(l) && estFait(etat, id) && aMoi(etat, l) && logementDe(etat, l) !== null ? { quand: quandDe(etat.simulation!, id) ?? 'auto', reste: resteDeLanterne(etat, l), duree: dureeDe(l) } : null;
}
/** Quand cette lanterne s'allume : toute seule, toute la nuit, ou jamais. */
export const reglerLanterne = (recu: EtatJeu, id: string, quand: Allumage | 'auto'): ResultatTache =>
  commander(recu, (m) => {
    if (!lireLanterne(vue(m), id)) return { raison: 'Cette lanterne ne se règle pas.' };
    const l = m.etat.meubles.find((x) => x.id === id)!;
    const d = m.sim.demeures!;
    const reste = resteDe(m, l);
    m.sim.demeures = { ...d, lanternes: (d.lanternes ?? []).filter((x) => x.id !== id) };
    ecrire(m, l, reste, quand === 'auto' ? undefined : quand);
    return { avis: quand === 'auto' ? 'Elle s’allumera toute seule, quand quelqu’un en a besoin.' : quand === 'nuit' ? 'Elle restera allumée toute la nuit.' : 'Elle restera éteinte.' };
  });
/** Une seule à la fois : il est dans le noir, en bas ; sinon, une lanterne s'est éteinte faute de bougies. */
export function alertesLumiere(m: Monde): Alerte[] {
  const p = m.sim.personnes.find((x) => x.statut === 'joueur');
  if (!p?.noir) {
    const portees = m.sim.personnes.flatMap((x) => (x.statut === 'libre' ? [] : equipee(m, x) ?? []));
    const vide = [...posees(m).filter((l) => quandDe(m.sim, l.id) !== 'eteinte'), ...portees].some((l) => estLanterne(l) && resteDe(m, l) <= 0) && libreLa(m, 'bougies', (s) => !estPrise(m, s)) < REGARNIR.lanterne.bougies;
    return vide ? [{ id: 'lanterne_vide', niveau: 'info', phrase: 'Une lanterne s’est éteinte : tu n’as plus de bougies. Le marchand en vend, ou fais-en dans un moule à chandelles.' }] : [];
  }
  const l = equipee(m, p);
  const manque = l && estLanterne(l) ? (bougiesPour(m, p) ? 'bougies sur toi. Il y en a en réserve' : 'bougies') : 'paille';
  return [{ id: 'noir', niveau: 'info', personneId: p.id, cause: l ? 'vide' : 'rien', phrase: l ? `Ta lumière est vide : tu n’as plus de ${manque}. Tu avances lentement dans le noir.` : 'Tu es dans le noir et tu avances lentement. Mets-toi une lumière dans Royaume, Équipement.' }];
}
/** Une lumière posée éclaire-t-elle la pièce où il est ? */
function eclaireeIci(m: Monde, p: Personne): boolean {
  const n = p.auNiveau!;
  const chez = maisonDessus(m.etat, p);
  const plan = chez && planDuNiveau(chez, n);
  const piece = plan && contoursMonde(plan).find((c) => contient(c, p, 0.3));
  if (!piece) return false;
  const ici = vueDuNiveau(m.etat, n, chez.id);
  return ici.meubles.some((l) => !!MEUBLES[l.type]?.lumiere && faite(m, l) && contient(piece, poseMonde(ici, l)) && (!estLanterne(l) || (resteDe(m, l) > 0 && quandDe(m.sim, l.id) !== 'eteinte')) && allumee(m, l));
}
/** Un foyer n'éclaire que s'il a du bois. */
const allumee = (m: Monde, l: MeublePose): boolean => MEUBLES[l.type]!.categorie !== 'cuisson' || m.sim.stocks.some((s) => s.objetId === l.id && quantite(s.contenu, 'bois') > 0);

/** On regarde les lanternes posées toutes les dix minutes : seul le temps allumé brûle une bougie. */
const PAS_POSEES = 10;
function brulerPosees(m: Monde): void {
  const lanternes = m.etat.meubles.filter((l) => estLanterne(l) && faite(m, l));
  // Celles qu'on a enlevées s'oublient ; rangée en réserve, ou portée à sa place, elle garde ce qui lui reste.
  const la = new Set([...m.etat.meubles.filter(sePorte), ...(m.sim.ranges ?? []), ...(m.sim.faits ?? []).filter((f) => f.sorti)].map((l) => l.id));
  if (m.sim.demeures!.lanternes?.some((l) => !la.has(l.id))) { const { lanternes: l, ...sans } = m.sim.demeures!; const reste = l!.filter((x) => la.has(x.id)); const suite: EtatDemeures = { ...sans, ...(reste.length && { lanternes: reste }) }; m.sim.demeures = suite; }
  const etat = vue(m);
  for (const l of lanternes) if (aMoi(etat, l) && sert(etat, l, m.heure) && prete(m, l)) ecrire(m, l, resteDe(m, l) - PAS_POSEES * DT);
}
