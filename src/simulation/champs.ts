import { JOURS_ANNEE, type Saison } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import { solEn } from '../carte/lecture';
import type { EtatJeu } from '../jeu/contrat';
import { etatDebout } from './agrandir';
import { chezUneFamille } from './familles-union';
import { type Case, carteDe, climatDe, contoursMonde, coutMarche, estAMoi, jourDe, lieuSous, pieceSous } from '../modele';
import { distancePolygone } from '../modele/geometrie';
import { climatBranche, gene, rayonSauvage, sauvagesPres } from '../modele/monde';
import { maisonsAutour, objetsAutour } from '../modele/index-spatial';
import { rayonGenant } from '../modele/regles';
import { faitNuit } from '../modele/portes';
import { estDebout, estFait } from './bati';
import { estCreusee } from './terre';
import type { Vec } from '../rendu/contrat';
import type { GenreTravail, IdCulture, OrigineFriche, Parcelle } from './contrat';
import type { Boite } from '../rendu/formes';
import { ALTERNANCE, LIN_A_FILER, TOUTES_CULTURES as CULTURES } from './donnees/cultures';
import { depotDeLaMoisson } from './depot';
import { assoiffer, faitSec, vitesseAssoiffee } from './eau';
import { entrer } from './garde-manger';
import { accorderLots } from './lots';
import { CHAMP, EPOUVANTAIL, OISEAUX, aUnAge } from './donnees/travaux';
import { FUMIER } from './donnees/elevage';
import { ARAIRE } from './donnees/attelage';
import { type Monde, MINUTES_JOUR, memoire, nouvelId, noter, remplacer, retirer, saisonLe, selonSaison, ajouterA, mettre } from './monde';
import { poserASol, rationsDe } from './stocks';
import { epouvantailCouche } from './usure';
import { aTailler, apresLaTaille, auRepos, campagne, endormir, estVivace, joursAvantCampagne } from './vigne';

/** La vie des champs : pousser, mûrir, geler ; et ce qu'il y a à y faire. */

const vitesse = (culture: IdCulture, jour: number): number => selonSaison(saisonLe(jour), (s) => CULTURES[culture].vitesse[s]);

/** Jours qu'il faut encore à ce champ pour mûrir, sans compter le gel ; l'infini s'il ne mûrira pas cette année. */
export function resteAMurir(p: Pick<Parcelle, 'culture' | 'croissance' | 'jeune' | 'finie'>, jour: number): number {
  // Une vigne toute jeune, ou déjà vendangée, ne repartira qu'après l'hiver.
  if (auRepos(p, jour)) { const d = joursAvantCampagne(jour); return Math.ceil(d) + resteAMurir({ culture: p.culture, croissance: 0 }, jour + d); }
  let c = p.croissance;
  for (let d = 0; d < JOURS_ANNEE; d++) {
    c += vitesse(p.culture, jour + d + 0.5) / CULTURES[p.culture].jours;
    if (c >= 1) return d + 1;
  }
  return Infinity;
}
/** Ce qui pousse là sera-t-il encore vert quand le gel arrivera ? */
export const perduAuGel = (p: Pick<Parcelle, 'culture' | 'croissance'>, jour: number): boolean => !estVivace(p.culture) && resteAMurir(p, jour) - 1 >= joursAvantGel(jour, p.culture);
/** Est-ce la saison de le semer ? */
export const enSaison = (culture: IdCulture, jour: number): boolean => CULTURES[culture].semis.includes(saisonLe(jour).saison);
/** Peut-on semer ce jour-là, et récolter avant le gel ? `ouvrage` : heures qu'il faut encore avant que tout soit en terre. On garde une marge : on ne sème pas un champ que le gel prendrait. */
export function peutSemer(culture: IdCulture, jour: number, ouvrage = 0): boolean {
  if (!enSaison(culture, jour)) return false;
  const quand = jour + CHAMP.marge + ouvrage / CHAMP.heuresParJour;
  const de = climatBranche();
  if (aTemps.de !== de || aTemps.par.size > 4000) aTemps = { de, par: new Map() };
  const cle = `${culture},${quand}`;
  let oui = aTemps.par.get(cle);
  if (oui === undefined) aTemps.par.set(cle, (oui = !perduAuGel({ culture, croissance: 0 }, quand)));
  return oui;
}
/** Déjà calculé : chaque champ se le demande plusieurs fois par minute. */
let aTemps: { de: unknown; par: Map<string, boolean> } = { de: null, par: new Map() };
/** Heures d'ouvrage avant que ce champ soit tout semé. */
export const heuresAvantSemis = (p: Pick<Parcelle, 'culture' | 'surface' | 'phase' | 'fait'>): number => {
  const h = CULTURES[p.culture].heures;
  return Math.max(0, ((p.phase === 'friche' ? h.becher : 0) + h.semer) * p.surface - p.fait);
};
const gelDe = (culture?: IdCulture): number => (culture && CULTURES[culture].gel) ?? CHAMP.gel;
/** Jours avant que le gel ne tue les cultures, ou celle-ci, si elle est plus rustique ; 0 s'il gèle déjà. */
export function joursAvantGel(jour: number, culture?: IdCulture): number {
  for (let d = 0; d <= JOURS_ANNEE; d++) if (saisonLe(jour + d).gel > gelDe(culture)) return d;
  return Infinity;
}
/** Jours à attendre avant de pouvoir semer (0 : tout de suite). */
export function attenteSemis(culture: IdCulture, jour: number, ouvrage = 0): number {
  for (let d = 0; d <= JOURS_ANNEE; d++) if (peutSemer(culture, jour + d, d ? 0 : ouvrage)) return d;
  return JOURS_ANNEE;
}

/** Va-t-il semer ce champ de lui-même ? Une fois commencé, il finit, sauf si le gel devait tout prendre. */
export const semable = (p: Parcelle, jour: number): boolean =>
  !!p.risque && enSaison(p.culture, jour) ? true : p.phase === 'bechee' && p.fait > 0 ? enSaison(p.culture, jour) && !perduAuGel({ culture: p.culture, croissance: 0 }, jour) : peutSemer(p.culture, jour, heuresAvantSemis(p));
/** Ce qui attend un champ qu'on ne sèmera pas tout de suite, en une phrase ; null s'il va l'être. */
export function attenteDuChamp(p: Pick<Parcelle, 'culture' | 'surface' | 'phase' | 'fait'>, jour: number): string | null {
  const heures = heuresAvantSemis(p);
  if (peutSemer(p.culture, jour, heures)) return null;
  const d = attenteSemis(p.culture, jour, heures);
  const quand = `il ira le bêcher et le semer au printemps, dans ${d} jour${d > 1 ? 's' : ''}.`;
  return enSaison(p.culture, jour) ? `Trop tard cette année, le gel prendrait ${CULTURES[p.culture].mots.ce} : ${quand}` : `Ce n’est pas la saison : ${quand}`;
}

/** Ce que l'on fait dans un champ : les quatre travaux de toujours, et les deux de la vigne. */
export type TravailDeChamp = GenreTravail & ('becher' | 'semer' | 'desherber' | 'recolter' | 'tailler_vigne' | 'vendanger');
/** Travail à faire maintenant sur une parcelle, et heures qu'il demande en tout. */
export function travailParcelle(p: Parcelle, jour: number): { genre: TravailDeChamp; heures: number } | null {
  const h = CULTURES[p.culture].heures;
  if (p.phase === 'friche') return attenteSemis(p.culture, jour, heuresAvantSemis(p)) <= CHAMP.avance || (p.risque && enSaison(p.culture, jour)) ? { genre: 'becher', heures: h.becher * p.surface } : null;
  if (p.phase === 'bechee') return { genre: 'semer', heures: h.semer * p.surface };
  if (p.phase === 'mure') return { genre: estVivace(p.culture) ? 'vendanger' : 'recolter', heures: h.recolter * p.surface };
  if (aTailler(p, jour)) return { genre: 'tailler_vigne', heures: (h.tailler ?? 0) * p.surface };
  return p.herbes >= CHAMP.desherber || p.fait > 0 ? { genre: 'desherber', heures: h.desherber * p.surface } : null;
}
export const grainesVoulues = (p: Parcelle): number => CULTURES[p.culture].graines * p.surface;
/** Ce que rapporte en plus d'avoir alterné : 1, rien. */
export const bonusAlternance = (p: Pick<Parcelle, 'culture' | 'avant'>): number => (!p.avant || p.avant === p.culture ? 1 : CULTURES[p.avant].engraisse ? ALTERNANCE.engraissee : ALTERNANCE.autre);
/** Ce que la parcelle donnerait, récoltée en l'état. */
export const recolteDe = (p: Parcelle): [IdRessource, number][] => (p.jeune ? [] : Object.entries(CULTURES[p.culture].recolte) as [IdRessource, number][]).map(([r, q]) => [r, q * p.surface * p.sol * p.soin * bonusAlternance(p) * ((p.araire ?? 0) >= 0.5 ? ARAIRE.recolte : 1) * (p.fume ? FUMIER.recolte : 1)]);

const passer = (m: Monde, p: Parcelle, phase: Parcelle['phase']): Parcelle => {
  const { origine: _origine, risque, pille, soif: _soif, arrose: _arrose, ...reste } = p;
  // Les trous du semis se voient jusqu'à la moisson.
  return { ...reste, ...(pille !== undefined && phase === 'mure' && { pille }), ...(risque && phase === 'bechee' && { risque }), phase, depuis: m.sim.pas, fait: 0 };
};
/** Le champ est vide : l'herbe va y revenir. */
function enFriche(m: Monde, { ensuite, araire: _araire, fume, jeune: _jeune, taillee: _taillee, finie: _finie, ...p }: Parcelle, origine: OrigineFriche): Parcelle {
  // Le fumier sert à une récolte : perdue avant d'être rentrée, il reste dans la terre.
  const vide: Parcelle = { ...passer(m, p, 'friche'), ...(fume && origine !== 'moisson' && { fume }), origine, croissance: 0, herbes: 0, soin: 1, ...(origine === 'moisson' && m.sim.cuisine && { avant: p.culture }) };
  return ensuite ? autreCulture(m, vide, ensuite) : vide;
}
/** La même terre, pour une autre culture. */
export const autreCulture = (m: Monde, { aReunir: _aReunir, ...p }: Parcelle, culture: IdCulture): Parcelle => ({ ...p, culture, sol: p.cases.length ? solMoyen(m.etat, culture, p.cases) : p.sol, fait: 0 });
/** On retourne ce qui poussait, pas encore mûr : tout est perdu. */
export const retourner = (m: Monde, p: Parcelle, culture: IdCulture): Parcelle => enFriche(m, { ...p, ensuite: culture }, 'perdue');

/** Un métier à tisser bâti : le lin se moissonne à filer, et donnera un tiers de toile en plus. */
export const aFiler = (m: Pick<Monde, 'etat'>): boolean => m.etat.meubles.some((x) => x.type === 'metier_tisser' && estFait(m.etat, x.id));
/** On récolte cette part du champ : elle est aussitôt là, à côté (`depot.ts`), à manger ou à ranger. Un champ à moitié fait nourrit déjà. */
export function moissonner(m: Monde, p: Parcelle, part: number): void {
  const tout = p.culture === 'lin' && aFiler(m) ? recolteDe(p).map(([r, q]): [IdRessource, number] => (r === 'tissu' ? ['lin', q * LIN_A_FILER] : [r, q])) : recolteDe(p);
  // Tout au même endroit : là où l'on portera le premier de ces produits.
  const ou = tout[0] ? depotDeLaMoisson(m, p, tout[0][0], tout[0][1] * part) : p;
  for (const [r, q] of tout) {
    poserASol(m, r, q * part, ou.x, ou.y);
    noter(m, 'recolte', r, q * part);
    entrer(m, p.culture, r, q * part);
  }
}
/** Le travail en cours est fini : la parcelle change. */
export function acheverParcelle(m: Monde, p: Parcelle, genre: TravailDeChamp): void {
  switch (genre) {
    case 'becher': return remplacer(m.sim.parcelles, passer(m, p, 'bechee'));
    case 'semer':
      noter(m, 'utilise', 'graines_plants', p.graines);
      return remplacer(m.sim.parcelles, { ...passer(m, p, 'pousse'), graines: 0, croissance: 0, herbes: 0, soin: Math.min(1, p.graines / Math.max(1e-6, grainesVoulues(p))), ...(estVivace(p.culture) && { jeune: true as const, taillee: campagne(m.jour) }) });
    case 'desherber': return remplacer(m.sim.parcelles, { ...p, herbes: 0, fait: 0 });
    case 'tailler_vigne': return remplacer(m.sim.parcelles, { ...p, taillee: campagne(m.jour), fait: 0 });
    case 'vendanger':
      // Les ceps restent, sauf si le joueur veut autre chose là.
      return remplacer(m.sim.parcelles, p.ensuite ? enFriche(m, p, 'moisson') : endormir(p, m.sim.pas, m.jour));
    case 'recolter':
      m.sim.moissonne = true;
      // Elle a déjà été rapportée à mesure : voir `moissonner`.
      return remplacer(m.sim.parcelles, enFriche(m, p, 'moisson'));
  }
}

// ───────────── Les oiseaux ─────────────

const epouvantailsDe = (etat: EtatJeu, sim: Parameters<typeof epouvantailCouche>[0] = etat.simulation): Vec[] => etat.exterieurs.filter((e) => e.type === EPOUVANTAIL.type && estFait(etat, e.id) && !epouvantailCouche(sim, e.id));
const garde = (e: Vec, p: Vec): boolean => Math.hypot(e.x - p.x, e.y - p.y) <= EPOUVANTAIL.rayon;
/** Ce que les oiseaux viennent chercher dans ce champ en cette saison : le semis tout frais, ou la récolte mûre. */
const proie = (pas: number, saison: Saison, p: Parcelle): 'semis' | 'mure' | null =>
  saison === 'hiver' || !CULTURES[p.culture].oiseaux ? null : p.phase === 'mure' ? 'mure' : p.phase === 'pousse' && !estVivace(p.culture) && pas - p.depuis < OISEAUX.joursSemis * MINUTES_JOUR ? 'semis' : null;
const exposees = (p: Parcelle, epouvantails: readonly Vec[]): Vec[] => (p.cases.length ? p.cases.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })) : [{ x: p.x, y: p.y }]).filter((c) => !epouvantails.some((e) => garde(e, c)));
/** Part de la récolte perdue en une heure. */
function pillage(pas: number, saison: Saison, heure: number, p: Parcelle, epouvantails: readonly Vec[]): number {
  const quoi = proie(pas, saison, p);
  if (!quoi || faitNuit(heure)) return 0;
  const nues = exposees(p, epouvantails).length / Math.max(1, p.cases.length);
  return ((quoi === 'semis' ? OISEAUX.semis / OISEAUX.joursSemis : OISEAUX.mure) / OISEAUX.heuresParJour) * CULTURES[p.culture].oiseaux * (nues + (1 - nues) * (1 - EPOUVANTAIL.efficace));
}
/** Un champ que les oiseaux pillent. */
export interface Pillage {
  parcelleId: string;
  /** Le semis tout frais, ou la récolte mûre. */
  quoi: 'semis' | 'mure';
  /** Vrai de jour : c'est là qu'on voit les oiseaux. La nuit, ils dorment, mais reviendront demain. */
  present: boolean;
  /** Milieu des cases sans épouvantail, où montrer les oiseaux : au bord du champ comme au milieu. */
  ou: readonly Vec[];
  /** Part du champ sans épouvantail, 0..1. */
  part: number;
}
/** Les champs que les oiseaux visitent en cette saison. Un champ bien gardé n'y est pas. */
export function pillages(etat: EtatJeu): Pillage[] {
  const { simulation: sim } = etat;
  if (!sim || !etat.carte || !sim.parcelles.length) return [];
  const epouvantails = epouvantailsDe(etat);
  const { saison } = climatDe(etat);
  return sim.parcelles.flatMap((p): Pillage[] => {
    const quoi = proie(sim.pas, saison, p);
    const ou = quoi ? exposees(p, epouvantails) : [];
    return quoi && ou.length ? [{ parcelleId: p.id, quoi, present: !faitNuit(etat.horloge.heure), ou, part: ou.length / Math.max(1, p.cases.length) }] : [];
  });
}
/** Les cases de champ qu'un épouvantail posé là protégerait, pour l'aperçu à la pose. Le rond a `EPOUVANTAIL.rayon` mètres. */
export const casesProtegees = (etat: EtatJeu, point: Vec): Case[] => (etat.simulation?.parcelles ?? []).flatMap((p) => p.cases.filter((c) => garde(point, { x: c.x + 0.5, y: c.y + 0.5 }))).map((c) => ({ x: c.x, y: c.y }));

/** Une heure de plus pour une vigne plantée : elle pousse du printemps à l'automne, attend la vendange, et s'endort au gel. */
function pousserVigne(m: Monde, i: number, p: Parcelle, epouvantails: readonly Vec[], change: boolean): void {
  const garder = (q: Parcelle): void => { if (q !== p || change) mettre(m.sim.parcelles, i, q); };
  if (p.phase !== 'pousse' && p.phase !== 'mure') return garder(p);
  const f = CULTURES[p.culture];
  // Le raisin oublié est perdu, jamais les ceps.
  if (m.climat.gel > gelDe(p.culture)) return garder(p.phase === 'mure' || p.croissance > 0 ? (p.ensuite ? enFriche(m, p, 'gel') : endormir(p, m.sim.pas, m.jour)) : p);
  if (p.phase === 'mure') { const perte = pillage(m.sim.pas, m.climat.saison, m.heure, p, epouvantails); return garder(perte > 0 ? { ...p, soin: p.soin * (1 - perte) } : p); }
  const v = vitesse(p.culture, m.jour) * vitesseAssoiffee(p);
  if (v <= 0 || (!p.jeune && auRepos(p, m.jour))) return garder(p);
  const herbes = Math.min(1, p.herbes + (CHAMP.herbes * (f.herbes ?? 1) * v) / 24);
  const soin = herbes > CHAMP.gene ? Math.max(0, p.soin - (CHAMP.perte * v * (herbes - CHAMP.gene)) / (1 - CHAMP.gene) / 24) : p.soin;
  // Toute jeune, elle fait des feuilles et des racines : elle ne mûrit pas.
  const croissance = Math.min(p.jeune ? 0.55 : 1, p.croissance + v / 24 / f.jours);
  const q: Parcelle = { ...p, croissance, herbes, soin };
  garder(croissance >= 1 ? { ...passer(m, q, 'mure'), taillee: p.taillee! } : q);
}
/** Une heure de plus pour tous les champs. */
export function pousser(m: Monde): void {
  const dt = 1 / 24;
  const epouvantails = epouvantailsDe(m.etat, m.sim);
  const sec = faitSec(m);
  m.sim.parcelles.forEach((brute, i) => {
    const f = CULTURES[brute.culture];
    const p = f.vivace ? apresLaTaille(m.sim.cuisine && !auRepos(brute, m.jour) ? assoiffer(m, brute, sec, 1) : brute, m.jour) : m.sim.cuisine ? assoiffer(m, brute, sec, 1) : brute;
    if (f.vivace) return pousserVigne(m, i, p, epouvantails, p !== brute);
    if ((p.phase === 'pousse' || p.phase === 'mure') && m.climat.gel > gelDe(p.culture)) mettre(m.sim.parcelles, i, enFriche(m, p, 'gel'));
    else if (p.phase === 'mure' && m.sim.pas - p.depuis > CHAMP.attente * MINUTES_JOUR) mettre(m.sim.parcelles, i, enFriche(m, p, 'perdue'));
    else if (p.phase === 'pousse') {
      const v = vitesse(p.culture, m.jour) * vitesseAssoiffee(p);
      const croissance = Math.min(1, p.croissance + (v * dt) / f.jours);
      const herbes = Math.min(1, p.herbes + CHAMP.herbes * v * dt);
      const perte = pillage(m.sim.pas, m.climat.saison, m.heure, p, epouvantails);
      const soin = (herbes > CHAMP.gene ? Math.max(0, p.soin - (CHAMP.perte * v * dt * (herbes - CHAMP.gene)) / (1 - CHAMP.gene)) : p.soin) * (1 - perte);
      const q = { ...p, croissance, herbes, soin, ...(perte > 0 && { pille: Math.min(1, (p.pille ?? 0) + perte / OISEAUX.semis) }) };
      mettre(m.sim.parcelles, i, croissance >= 1 ? passer(m, q, 'mure') : v > 0 || soin !== p.soin ? q : p);
    } else if (p.phase === 'mure') {
      const perte = pillage(m.sim.pas, m.climat.saison, m.heure, p, epouvantails);
      if (perte > 0) mettre(m.sim.parcelles, i, { ...p, soin: p.soin * (1 - perte) });
    }
  });
}

/** Quelque chose a-t-il pris la place de cette case : maison dont les murs sont levés (une halle, non), chemin peint, objet posé ? Une clôture, un arbre ou une maison encore en projet n'ôtent rien. */
function couverte(etat: EtatJeu, c: Vec): boolean {
  if (estCreusee(etat, c)) return true;
  const p = { x: c.x + 0.5, y: c.y + 0.5 };
  if (coutMarche(etat, p) !== null) return true;
  const debout = etatDebout(etat);
  const ici = pieceSous(debout, p);
  if (ici && lieuSous(debout, p) === 'dedans' && estDebout(etat, ici.maison)) return true;
  return objetsAutour(etat, { x0: c.x, y0: c.y, x1: c.x + 1, y1: c.y + 1 }).some((e) => e.type !== EPOUVANTAIL.type && Math.hypot(e.x - p.x, e.y - p.y) < rayonGenant(e) && estFait(etat, e.id));
}
/** Ce champ touche-t-il ce rectangle ? Un potager n'a pas de cases : il compte par le carré de sa surface, autour de son milieu. */
export function champDans(p: Pick<Parcelle, 'cases' | 'x' | 'y' | 'surface'>, b: Boite): boolean {
  const c = Math.sqrt(p.surface) / 2;
  return p.cases.length ? p.cases.some((a) => a.x + 1 > b.x0 && a.x < b.x1 && a.y + 1 > b.y0 && a.y < b.y1) : p.x + c > b.x0 && p.x - c < b.x1 && p.y + c > b.y0 && p.y - c < b.y1;
}
const couvertures = memoire<WeakMap<readonly Vec[], ReadonlySet<Vec>>>();
/** Celles de ces cases dont quelque chose a pris la place. Gardées, champ par champ, tant que rien n'est posé, bâti, peint ni creusé. */
function couvertesDe({ etat }: Monde, cases: readonly Vec[]): ReadonlySet<Vec> {
  const { simulation, carte } = etat;
  const par = couvertures([simulation!.faits, simulation!.batis, etat.dallages, etat.ponts, etat.maisons, etat.exterieurs, simulation!.terrassement?.canaux, simulation!.terrassement?.fosses, simulation!.terrassement?.remblais, carte?.graine, carte?.taille], () => new WeakMap());
  let r = par.get(cases);
  if (!r) par.set(cases, (r = new Set(cases.filter((c) => couverte(etat, c)))));
  return r;
}
/** On travaille rang par rang, en revenant sur ses pas : un aller, un retour. */
export function enRangs(cases: readonly Vec[]): Vec[] {
  const y0 = Math.min(...cases.map((c) => c.y));
  return [...cases].sort((a, b) => a.y - b.y || ((a.y - y0) % 2 ? b.x - a.x : a.x - b.x));
}
/** La case du milieu : c'est là qu'on apporte les graines, et que tombe la récolte. */
export function milieuDe(cases: readonly Vec[]): Vec {
  const m = { x: cases.reduce((s, c) => s + c.x, 0) / cases.length, y: cases.reduce((s, c) => s + c.y, 0) / cases.length };
  const c = cases.reduce((a, b) => (Math.hypot(b.x - m.x, b.y - m.y) < Math.hypot(a.x - m.x, a.y - m.y) - 1e-9 ? b : a));
  return { x: c.x + 0.5, y: c.y + 0.5 };
}
export const solMoyen = (etat: EtatJeu, culture: IdCulture, cases: readonly Vec[]): number => cases.reduce((s, c) => s + CULTURES[culture].sols[solEn(carteDe(etat)!, c.x, c.y)], 0) / cases.length;
const SANS_PLACE = {
  a_toi: 'Cette terre n’est pas à toi.', famille: 'C’est la terre d’une famille.', champ: 'Un autre champ est déjà là.', sterile: 'Rien ne pousse dans l’eau ni sur la roche.', chemin: 'Un chemin ou un pont passe ici.', fosse: 'Un canal ou un fossé passe ici.', mur: 'C’est trop près d’un mur.',
  sauvage: 'Un arbre ou un rocher gêne : enlève-le d’abord.', objet: 'Un objet est posé ici.', lieu: 'Cet endroit ne se cultive pas.',
} as const;
/** Ce qu'un tracé donnerait, sans rien changer. */
export interface TriChamp {
  /** Cases qui deviendraient un champ, et les autres avec leur raison. */
  bonnes: Case[];
  refusees: (Case & { raison: string })[];
  /** Le champ peut-il être créé ainsi ? */
  valide: boolean;
  /** Jours de nourriture que donnerait une récolte à une personne (le blé demande un feu), et graines à semer. */
  jours: number;
  graines: number;
  /** Il ne serait pas semé tout de suite : la phrase à montrer pendant le tracé. */
  tard?: string;
  /** Une phrase : pourquoi il ne peut pas l'être ; ou, s'il le peut, ce qui en écarte le plus de cases. */
  raison?: string;
}
/** Trie les cases peintes, pendant que le doigt trace : la même règle que `creerChamp`. */
export function trierChamp(etat: EtatJeu, cases: Iterable<Case>, culture: IdCulture = 'ble'): TriChamp {
  const res: TriChamp = { bonnes: [], refusees: [], valide: false, jours: 0, graines: 0 };
  const carte = carteDe(etat);
  if (!carte) return res;
  const cle = (c: Vec): number => c.y * carte.cote + c.x;
  const toutes = [...new Map([...cases].map((c) => [cle(c), c])).values()];
  if (!toutes.length) return res;
  const pris = new Set((etat.simulation?.parcelles ?? []).flatMap((p) => [...p.cases, ...(p.cachees ?? [])].map(cle)));
  const zone = { x0: Math.min(...toutes.map((c) => c.x)), y0: Math.min(...toutes.map((c) => c.y)), x1: Math.max(...toutes.map((c) => c.x)) + 1, y1: Math.max(...toutes.map((c) => c.y)) + 1 };
  // Cherchés une fois pour tout le tracé : on relit cette fonction à chaque mouvement du doigt.
  const murs = maisonsAutour(etat, zone, 1).flatMap((h) => contoursMonde(h));
  const sauvages = sauvagesPres(etat, zone).filter(gene);
  const objets = objetsAutour(etat, zone).filter((e) => e.type !== EPOUVANTAIL.type);
  const lieux = carte.lieux.filter((l) => l.x + l.rayon > zone.x0 && l.x - l.rayon < zone.x1 && l.y + l.rayon > zone.y0 && l.y - l.rayon < zone.y1);
  const faute = (c: Case): string | null => {
    const p = { x: c.x + 0.5, y: c.y + 0.5 };
    if (!estAMoi(etat, c.x, c.y)) return SANS_PLACE.a_toi;
    if (chezUneFamille(etat, c.x, c.y)) return SANS_PLACE.famille;
    if (pris.has(cle(c))) return SANS_PLACE.champ;
    if (estCreusee(etat, c)) return SANS_PLACE.fosse;
    if (coutMarche(etat, p) !== null) return SANS_PLACE.chemin;
    if (CULTURES[culture].sols[solEn(carte, c.x, c.y)] <= 0) return SANS_PLACE.sterile;
    if (murs.some((k) => distancePolygone(k, p) < 0.5)) return SANS_PLACE.mur;
    if (sauvages.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < rayonSauvage(s) + 0.5)) return SANS_PLACE.sauvage;
    if (objets.some((e) => Math.hypot(e.x - p.x, e.y - p.y) < rayonGenant(e) + 0.5)) return SANS_PLACE.objet;
    return lieux.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < l.rayon) ? SANS_PLACE.lieu : null;
  };
  const compte = new Map<string, number>();
  for (const c of toutes) {
    const raison = faute(c);
    if (raison === null) res.bonnes.push({ x: c.x, y: c.y });
    else {
      res.refusees.push({ x: c.x, y: c.y, raison });
      compte.set(raison, (compte.get(raison) ?? 0) + 1);
    }
  }
  const n = res.bonnes.length;
  res.graines = n * CULTURES[culture].graines;
  if (n) res.jours = rationsDe(Object.fromEntries(Object.entries(CULTURES[culture].recolte).map(([r, q]) => [r, q * n * solMoyen(etat, culture, res.bonnes)])), true);
  res.valide = n >= CHAMP.min && n <= CHAMP.max;
  const tard = n ? attenteDuChamp({ culture, surface: n, phase: 'friche', fait: 0 }, jourDe(etat)) : null;
  if (tard) res.tard = tard;
  const principale = [...compte].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (n > CHAMP.max) res.raison = `Ce champ est trop grand : ${CHAMP.max} mètres carrés au plus.`;
  else if (n < CHAMP.min && !res.refusees.length) res.raison = `Un champ demande au moins ${CHAMP.min} mètres carrés.`;
  else if (principale) res.raison = principale;
  return res;
}

/** Le champ a perdu ou retrouvé des cases : ce qui y était fait compte à proportion, les graines en trop restent à terre. */
function ajuster(m: Monde, p: Parcelle, cases: readonly Vec[], cachees: readonly Vec[], relie: boolean): void {
  const { cachees: _avant, ...reste } = p;
  const q: Parcelle = { ...reste, ...milieuDe(cases), cases, surface: cases.length, sol: solMoyen(m.etat, p.culture, cases), fait: (p.fait * cases.length) / p.surface, ...(cachees.length && { cachees }), ...(relie && { aReunir: true as const }) };
  const graines = Math.min(p.graines, grainesVoulues(q));
  remplacer(m.sim.parcelles, { ...q, graines });
  poserASol(m, 'graines_plants', p.graines - graines, q.x, q.y);
}
/** Combien de mètres carrés de champ un sol peint là prendrait : à dire au joueur. `cases` : celles du pinceau du sol (`casesPinceauSol`), d'un demi-mètre. */
export function champsSous(etat: EtatJeu, cases: Iterable<Vec>): number {
  const la = new Set([...cases].map((c) => `${Math.floor(c.x)},${Math.floor(c.y)}`));
  // Une case est prise quand son milieu est peint : la même règle que `couverte`.
  return (etat.simulation?.parcelles ?? []).reduce((n, p) => n + p.cases.filter((c) => la.has(`${2 * c.x + 1},${2 * c.y + 1}`)).length, 0);
}

/** Les potagers et les arbres fruitiers posés par le joueur entrent dans la simulation, et en sortent avec leur objet. */
let vus: { faits: unknown; batis: unknown; dallages: unknown; ponts: unknown; maisons: unknown; exterieurs: unknown; parcelles: unknown; fruitiers: unknown; canaux: unknown; fosses: unknown } | null = null;
export function accorderPlantations(m: Monde): void {
  const { maisons, exterieurs, simulation } = m.etat;
  if (vus && vus.faits === simulation!.faits && vus.batis === simulation!.batis && vus.dallages === m.etat.dallages && vus.ponts === m.etat.ponts && vus.maisons === maisons && vus.exterieurs === exterieurs && vus.parcelles === simulation!.parcelles && vus.fruitiers === simulation!.fruitiers && vus.canaux === simulation!.terrassement?.canaux && vus.fosses === simulation!.terrassement?.fosses) return;
  const objets = new Map(exterieurs.filter((e) => estFait(m.etat, e.id)).map((e) => [e.id, e]));
  let change = false;
  for (const p of [...m.sim.parcelles]) {
    if (p.exterieurId === undefined) {
      const perdues = couvertesDe(m, p.cases);
      // Le chemin gommé, l'objet enlevé, la maison démolie : ses cases lui reviennent.
      const encore = p.cachees && couvertesDe(m, p.cachees);
      const rendues = p.cachees && encore!.size < p.cachees.length ? p.cachees.filter((c) => !encore!.has(c)) : [];
      if (!perdues.size && !rendues.length) continue;
      const cachees = p.cases.filter((c) => perdues.has(c));
      const cases = p.cases.filter((c) => !perdues.has(c));
      const toutes = [...(p.cachees ?? []).filter((c) => !rendues.includes(c)), ...cachees];
      const visibles = rendues.length ? enRangs([...cases, ...rendues]) : cases;
      if (visibles.length >= CHAMP.min) [change] = [true, ajuster(m, p, visibles, toutes, rendues.length > 0)];
      else [change] = [true, supprimerParcelle(m, p)];
      continue;
    }
    const e = objets.get(p.exterieurId);
    if (e && (e.x !== p.x || e.y !== p.y)) [change] = [true, remplacer(m.sim.parcelles, { ...p, x: e.x, y: e.y })];
    if (!e) [change] = [true, supprimerParcelle(m, p)];
  }
  // Coupé en deux, c'est deux champs ; relié, un seul.
  if (accorderLots(m)) change = true;
  const potagers = new Set(m.sim.parcelles.map((p) => p.exterieurId));
  const arbres = new Set(m.sim.fruitiers.map((f) => f.id));
  for (const e of objets.values()) {
    if (e.type === 'potager' && !potagers.has(e.id)) {
      change = true;
      ajouterA(m.sim.parcelles, nouvelleParcelle(m, 'legumes', { x: e.x, y: e.y }, [], CHAMP.potager, 1, e.id));
    }
    if (aUnAge(e.type) && !arbres.has(e.id)) {
      change = true;
      ajouterA(m.sim.fruitiers, { id: e.id, depuis: m.sim.pas, cueilli: 0, fait: 0 });
    }
  }
  const reste = m.sim.fruitiers.filter((f) => objets.has(f.id));
  if (reste.length !== m.sim.fruitiers.length) [change, m.sim.fruitiers] = [true, reste];
  if (!change) vus = { faits: simulation!.faits, batis: simulation!.batis, dallages: m.etat.dallages, ponts: m.etat.ponts, maisons, exterieurs, parcelles: simulation!.parcelles, fruitiers: simulation!.fruitiers, canaux: simulation!.terrassement?.canaux, fosses: simulation!.terrassement?.fosses };
}
export function nouvelleParcelle(m: Monde, culture: IdCulture, centre: Vec, cases: readonly Vec[], surface: number, sol: number, exterieurId?: string): Parcelle {
  return {
    id: nouvelId(m, 'parcelle'), culture, priorite: 2, ...(exterieurId !== undefined && { exterieurId }), cases, x: centre.x, y: centre.y, surface, sol,
    phase: 'friche', depuis: m.sim.pas, fait: 0, graines: 0, croissance: 0, herbes: 0, soin: 1,
  };
}
/** Abandonne une parcelle : ses graines pas encore semées restent à terre, l'herbe reprendra la terre nue. */
export function supprimerParcelle(m: Monde, p: Parcelle): void {
  retirer(m.sim.parcelles, p.id);
  poserASol(m, 'graines_plants', p.graines, p.x, p.y);
  ajouterA(m.sim.marques, { id: nouvelId(m, 'marque'), genre: 'terre_nue', x: p.x, y: p.y, rayon: Math.sqrt(p.surface / Math.PI), depuis: m.sim.pas });
}
