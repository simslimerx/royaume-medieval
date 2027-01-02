import { JOURS_ANNEE } from '../carte/contrat';
import { quantiteEnClair } from '../economie';
import type { Vec } from '../rendu/contrat';
import { annees } from './ages';
import type { Alerte } from './alertes';
import { avoirDe } from './avoir';
import { estFait } from './bati';
import type { Personne, Simulation, Stock } from './contrat';
import { libreDe, prendreLibre } from './cote';
import { peutSeServir } from './terres';
import { maisonDe } from './cuisine';
import { CUISINE } from './donnees/besoins';
import { LIEUX_DU_VIN, VIN } from './donnees/vin';
import { vinIci } from './place-de-garde';
import { meublesActifs } from './effets';
import { gardeEnTout } from './entrepots';
import { MINUTES_JOUR, type Monde, RIEN, mettre, noter, quantite, vue } from './monde';
import { niveauPour, rangDuNiveau } from './richesse';
import { conteneursDe, enTout, prendre } from './stocks';
import { aDesRangs, seSoigneDesRangs } from './treilles';
import type { EtatVin, Millesime } from './vin-etat';

/**
 * LE VIN : à table, au tonneau, à la fête, faute d'eau. Rien ne tourne tant que `simulation.vin` est absent : il naît du premier vin pressé ou acheté
 * (`ouvrirVin`). Ensuite, chacun ne réclame que ce à quoi il a goûté. Nombres : `donnees/vin.ts`.
 *
 * MILLÉSIMES. On ne suit pas chaque tonnelet : comme pour les légumes (`garde-manger.ts`), on compare chaque heure ce qu'il y a à ce qu'on avait vu. Ce
 * qui s'ajoute est de l'année ; ce qui manque a été bu, et l'on boit toujours le plus jeune. Le porter d'un tonneau à l'autre ne change donc rien.
 * LES BOUTEILLES (`vin_bouteille`) ont leurs propres années, comptées de la même façon ; elles prennent celles du tonneau au moment où l'on tire (`mettreEnBouteilles`).
 */
type Sim = Pick<Monde, 'sim'>;
const ecrire = (m: Monde, v: Partial<EtatVin>): void => void (m.sim.vin = { ...m.sim.vin!, ...v });
/** Le premier vin du pays. Sans effet s'il y en a déjà eu. Celui que gardait une ancienne partie compte de ce jour. */
export const ouvrirVin = (m: Monde): void => { m.sim.vin ??= { depuis: m.sim.pas, millesimes: [], verres: {} }; };
/**
 * Le marchand apporte-t-il du vin ? Jamais sans vigne plantée, au moins un rang debout (décision du créateur) ; et là où l'on s'y est mis : des rangs plantés ou soignés, un
 * pressoir, ou du vin déjà bu. De vieux rangs auxquels personne n'a touché ne l'attirent pas.
 */
export const seMetAuVin = (m: Monde): boolean => aDesRangs(m) && (!!m.sim.vin || seSoigneDesRangs(m) || m.etat.exterieurs.some((e) => e.type === 'pressoir' && estFait(m.etat, e.id)));

// ───────────── Au tonneau ─────────────

/** Les deux façons de le garder : au tonneau, ou en bouteilles. */
export type IdVin = 'vin' | 'vin_bouteille';
/** Combien de fois sa valeur ordinaire, à cet âge. */
export const qualiteDe = (age: number, x: IdVin = 'vin'): number => 1 + Math.min(x === 'vin' ? VIN.max : VIN.bouteille.max, VIN.parAn * age);
const anneesDe = (v: EtatVin | undefined, x: IdVin): readonly Millesime[] => (x === 'vin' ? v?.millesimes : v?.bouteilles) ?? [];
const ecrireAnnees = (m: Monde, x: IdVin, l: readonly Millesime[]): void => ecrire(m, x === 'vin' ? { millesimes: l } : { bouteilles: l });
const somme = (l: readonly Millesime[]): number => l.reduce((s, x) => s + x.quantite, 0);
/** Combien de fois sa valeur ordinaire vaut le vin du joueur, en moyenne. 1 : rien de vieux. */
export function qualiteDuVin(v: EtatVin | undefined, x: IdVin = 'vin'): number {
  const l = anneesDe(v, x);
  const q = somme(l);
  return q > RIEN ? l.reduce((s, a) => s + a.quantite * qualiteDe(a.age, x), 0) / q : 1;
}
/** Tout le vin que l'on a, dans les réserves, à terre, dans les bras, et au pressoir où il attend d'être mis en bouteilles. */
const toutLeVin = (m: Monde, x: IdVin = 'vin'): number => enTout(m, x) + m.sim.personnes.reduce((s, p) => s + (p.statut === 'libre' ? 0 : quantite(p.porte, x)), 0)
  + (m.sim.fours?.fournees ?? []).reduce((s, f) => s + (f.etape === 'charger' ? quantite(f.apporte, x) : 0), 0);
/** À quelle vitesse se bonifie le vin de ce rangement ; 0 : il n'y gagne rien. */
export const gardeDuVin = (m: Pick<Monde, 'etat'>, s: Pick<Stock, 'id'>): number => (LIEUX_DU_VIN[conteneursDe(m.etat).get(s.id)?.type ?? ''] ?? 0) * vinIci(m, s);
/** On en ôte tant, le plus jeune d'abord. */
function boireLesJeunes(l: readonly Millesime[], q: number): Millesime[] {
  const res = [...l];
  while (q > RIEN && res.length) {
    const x = res.pop()!;
    if (x.quantite > q + RIEN) res.push({ ...x, quantite: x.quantite - q });
    q -= x.quantite;
  }
  return res;
}
/** Deux années qui n'en font plus qu'une, à l'âge moyen. Ce qui dépasse l'âge où l'on ne gagne plus rien ne compte pas : mêler ne crée pas de valeur. */
const meler = (a: Millesime, b: Millesime, x: IdVin): Millesime => { const n = a.quantite + b.quantite; const utile = (y: Millesime): number => Math.min(y.age, (x === 'vin' ? VIN.max : VIN.bouteille.max) / VIN.parAn); return { an: b.an, quantite: n, age: (utile(a) * a.quantite + utile(b) * b.quantite) / n }; };
function mettreEnCave(m: Monde, l: readonly Millesime[], q: number, x: IdVin): Millesime[] {
  const an = Math.floor(m.jour / JOURS_ANNEE);
  const dernier = l.at(-1);
  if (dernier?.an === an) return [...l.slice(0, -1), { an, quantite: dernier.quantite + q, age: (dernier.age * dernier.quantite) / (dernier.quantite + q) }];
  const res = [...l, { an, quantite: q, age: 0 }];
  if (res.length <= VIN.millesimes) return res;
  return [meler(res[0]!, res[1]!, x), ...res.slice(2)];
}
/** Remet les millésimes d'accord avec ce qu'il y a vraiment : au tonneau, et en bouteilles. */
function compterVin(m: Monde): void {
  for (const x of ['vin', 'vin_bouteille'] as const) {
    const l = anneesDe(m.sim.vin, x);
    const ecart = toutLeVin(m, x) - somme(l);
    if (Math.abs(ecart) > 1e-6) ecrireAnnees(m, x, ecart > 0 ? mettreEnCave(m, l, ecart, x) : boireLesJeunes(l, -ecart));
  }
}
/** Vendu au marchand : il prend un peu de chaque année, et paie la moyenne. À appeler avant que le vin ne parte. */
export function vendreVin(m: Monde, q: number, x: IdVin = 'vin'): void {
  if (!m.sim.vin) return;
  compterVin(m);
  const l = anneesDe(m.sim.vin, x);
  const la = somme(l);
  if (la > RIEN) ecrireAnnees(m, x, l.map((a) => ({ ...a, quantite: a.quantite * Math.max(0, 1 - q / la) })).filter((a) => a.quantite > RIEN));
}
/** Les plus vieux d'abord : ce que l'on en ôte, et ce qui reste. */
function oterLesVieux(l: readonly Millesime[], q: number): { pris: Millesime[]; reste: Millesime[] } {
  const [pris, reste]: [Millesime[], Millesime[]] = [[], []];
  for (const a of l) {
    const n = Math.min(q, a.quantite);
    if (n > RIEN) pris.push({ ...a, quantite: n });
    if (a.quantite - n > RIEN) reste.push({ ...a, quantite: a.quantite - n });
    q -= n;
  }
  return { pris, reste };
}
/**
 * Mis en bouteilles au pressoir (`fours.ts`) : tant de tonnelets, qui y attendent encore, en donnent tant. C'est le plus vieux vin du tonneau que l'on choisit, et il garde son âge ;
 * ce qu'il avait pris de trop au tonneau ne compte pas : la bouteille part de la valeur qu'il avait.
 */
export function mettreEnBouteilles(m: Monde, tonnelets: number, bouteilles: number): void {
  ouvrirVin(m);
  compterVin(m);
  const { pris, reste } = oterLesVieux(m.sim.vin!.millesimes, tonnelets);
  const q = somme(pris);
  if (q <= RIEN) return;
  let l = [...anneesDe(m.sim.vin, 'vin_bouteille')];
  for (const a of pris) {
    const [n, age] = [(a.quantite * bouteilles) / q, Math.min(a.age, VIN.max / VIN.parAn)];
    const i = l.findIndex((b) => b.an === a.an);
    if (i < 0) l.push({ an: a.an, quantite: n, age });
    else l[i] = meler(l[i]!, { an: a.an, quantite: n, age }, 'vin_bouteille');
  }
  l = l.sort((a, b) => b.age - a.age);
  while (l.length > VIN.millesimes) l = [meler(l[0]!, l[1]!, 'vin_bouteille'), ...l.slice(2)];
  ecrire(m, { millesimes: reste, bouteilles: l });
}

// ───────────── À table ─────────────

const maison = (p: Personne): boolean => p.statut === 'joueur' || !!p.parente;
/** De 1 à 6 : autant ce que l'on possède que le rang que l'on tient. Un noble ruiné boit moins, un homme riche sans titre boit davantage. */
export const aisanceDe = (m: Sim): number => m.sim.vin?.aisance ?? m.sim.richesse?.rang ?? 1;
const revoirAisance = (m: Monde): void => { const a = Math.round(((m.sim.richesse?.rang ?? 1) + rangDuNiveau(niveauPour(avoirDe(vue(m)).total))) / 2); if (a !== m.sim.vin!.aisance) ecrire(m, { aisance: a }); };
/** Un verre tous les combien de jours : plus la maison est riche, plus on en boit. */
export const joursEntreVerres = (m: Sim, p: Personne): number => { const r = aisanceDe(m) - 1; return maison(p) ? VIN.tousLes[r]! : (VIN.tousLes[r - 1] ?? VIN.ouvrier); };
const enAge = (m: Sim, p: Personne): boolean => p.vie?.ne === undefined || annees(p.vie.ne, m.sim.pas) >= VIN.age;
/** Un verre : un vingtième de tonnelet, ou ce que cela fait de bouteille. */
const VERRE: Readonly<Record<IdVin, number>> = { vin: CUISINE.verre, vin_bouteille: CUISINE.verre * VIN.bouteille.parTonnelet };
/**
 * Ce que l'on boit à table (décision du créateur) : le vin du tonneau tant qu'il en reste un verre entier dans un seul rangement, où qu'il soit (des fonds de tonneau n'en font pas un), puis seulement les bouteilles, jamais sous ce que le joueur a dit de
 * garder (`gardeEnTout`). Ce qui est mis de côté pour un ouvrage n'est à personne d'autre (`cote.ts`).
 */
const vinDeTable = (m: Monde): IdVin | null =>
  m.sim.stocks.some((s) => s.genre !== 'foyer' && quantite(s.contenu, 'vin') >= VERRE.vin - 1e-6) ? (libreDe(m, 'vin') >= VERRE.vin - 1e-6 ? 'vin' : null) : libreDe(m, 'vin_bouteille') - gardeEnTout(m, 'vin_bouteille') >= VERRE.vin_bouteille - 1e-6 ? 'vin_bouteille' : null;
/** Le rangement le plus proche où il en reste un verre. `qui` : à table, ses gens ne boivent que le vin d'une zone commune, ou le leur ; faute d'eau, on ne regarde pas. */
function tonneauPres(m: Monde, p: Vec & { etage?: number | undefined }, x: IdVin, qui?: Personne): Stock | undefined {
  if (p.etage !== undefined) return undefined;
  const d = (s: Stock): number => Math.hypot(s.x - p.x, s.y - p.y);
  return m.sim.stocks.filter((s) => s.genre !== 'foyer' && s.etage === undefined && quantite(s.contenu, x) >= VERRE[x] - 1e-6 && d(s) <= VIN.portee && (!qui || peutSeServir(m, qui, s, x))).sort((a, b) => d(a) - d(b) || (a.id < b.id ? -1 : 1))[0];
}
/** Un verre bu faute d'eau : on le retient, et l'on compte ceux qui se suivent sans une gorgée d'eau. */
const compterVerre = (m: Monde, id: string): void => ecrire(m, { verres: { ...m.sim.vin!.verres, [id]: { pas: m.sim.pas, sec: (m.sim.vin!.verres[id]?.sec ?? 0) + 1 } } });
/** Ce que vaut le verre que l'on tire maintenant : du plus jeune vin. */
const entrainDuVerre = (m: Sim, x: IdVin): number => VIN.entrain * (1 + VIN.meilleur * (qualiteDe(anneesDe(m.sim.vin, x).at(-1)?.age ?? 0, x) - 1));
const moinsSoif = (p: Personne): Personne => (p.besoins.soif === undefined ? p : { ...p, besoins: { ...p.besoins, soif: Math.max(0, p.besoins.soif - VIN.soif) } });
/** À la fin d'un repas (`gens.ts`, `cuisine.ts`), quand c'est son jour : un verre de vin. La personne reçue s'il n'en boit pas. */
export function vinATable(m: Monde, p: Personne): Personne {
  const v = m.sim.vin;
  if (!v || p.statut === 'libre' || !enAge(m, p)) return p;
  const dernier = v.verres[p.id]?.pas;
  // Un quart de jour de marge : on ne mange pas toujours à la même heure.
  if (dernier !== undefined && m.sim.pas - dernier < (joursEntreVerres(m, p) - 0.25) * MINUTES_JOUR) return p;
  const x = vinDeTable(m);
  const s = x && tonneauPres(m, p, x, p);
  if (!x || !s) return p;
  // Tiré d'un beau pichet, il fait un peu plus plaisir.
  const plus = entrainDuVerre(m, x) + (meublesActifs(m.etat, 'entrain_boisson', p, maisonDe(m, p)).find((f) => `k:${f.id}` === s.id || f.id === s.objetId)?.valeur ?? 0);
  prendre(m, s, x, VERRE[x]);
  noter(m, 'mange', x, VERRE[x]);
  // De l'eau l'attend peut-être à côté : seul un verre tiré faute d'eau compte pour la tête lourde.
  ecrire(m, { verres: { ...m.sim.vin!.verres, [p.id]: { ...m.sim.vin!.verres[p.id], pas: m.sim.pas } } });
  return { ...moinsSoif(p), moral: Math.min(1, p.moral + plus) };
}
/** Faute d'eau, il en a tiré un verre au tonneau (`soif.ts`) : sa soif n'est apaisée qu'en partie. */
export function vinFauteDEau(m: Monde, p: Personne): Personne { compterVerre(m, p.id); return moinsSoif(p); }
/** Il a bu de l'eau : la tête redevient claire. */
export function eauBue(m: Monde, id: string): void {
  const x = m.sim.vin?.verres[id];
  if (x?.sec) ecrire(m, { verres: { ...m.sim.vin!.verres, [id]: { pas: x.pas } } });
}
/** Part de son ouvrage que lui laisse le vin : 1, sauf pour qui ne boit que cela. */
export const ardeurAuVin = (sim: Pick<Simulation, 'vin'>, id: string): number => ((sim.vin?.verres[id]?.sec ?? 0) >= VIN.lourd.verres ? 1 - VIN.lourd.ouvrage : 1);
/** Depuis combien de jours il lui manque ; 0 : il n'en réclame pas. */
function manqueA(m: Monde, p: Personne): number {
  const x = m.sim.vin?.verres[p.id];
  if (!x || !maison(p) || aisanceDe(m) < VIN.manque.aisance) return 0;
  const jours = (m.sim.pas - x.pas) / MINUTES_JOUR;
  return jours > Math.max(VIN.manque.jours, VIN.manque.verres * joursEntreVerres(m, p)) && jours <= VIN.oubli ? jours : 0;
}

// ───────────── À la fête ─────────────

/** Ce que le joueur a choisi de servir : rien, le vin du tonneau, ou ses bouteilles, les plus vieilles d'abord. */
export type ChoixVin = 'aucun' | 'ordinaire' | 'meilleur';
export const CHOIX_VIN: readonly ChoixVin[] = ['aucun', 'ordinaire', 'meilleur'];
/** Ce qu'il en faut pour tant de convives. Une bouteille ouverte se boit : on en prend d'entières. */
const pourLaFete = (choix: ChoixVin, convives: number): { x: IdVin; q: number } | null =>
  choix === 'aucun' ? null : choix === 'ordinaire' ? { x: 'vin', q: convives * VIN.fete.parTete } : { x: 'vin_bouteille', q: Math.ceil(convives * VIN.fete.parTete * VIN.bouteille.parTonnelet - 1e-6) };
const enVerres = (tonnelets: number): string => { const n = Math.round(tonnelets / CUISINE.verre); return `${n} verre${n > 1 ? 's' : ''}`; };
/** Ce que coûte ce choix, ce qu'il apporte, et pourquoi on ne peut pas. */
export interface OffreVin { choix: ChoixVin; /** « 12 verres au tonneau », « 3 bouteilles » ; vide : rien. */ cout: string; /** « moitié plus d'entrain ». */ apporte: string; raison?: string }
export function offreVin(m: Monde, choix: ChoixVin, convives: number): OffreVin {
  const l = pourLaFete(choix, convives);
  if (!l) return { choix, cout: '', apporte: 'On trinque à l’eau' };
  const la = m.sim.vin ? Math.max(0, libreDe(m, l.x)) : 0;
  const [cout, apporte] = l.x === 'vin' ? [`${enVerres(l.q)} au tonneau`, 'Moitié plus d’entrain'] : [l.q > 1 ? `${l.q} bouteilles, les plus vieilles` : '1 bouteille, la plus vieille', 'Deux fois plus d’entrain'];
  if (la >= l.q - 1e-6) return { choix, cout, apporte };
  const a = l.x === 'vin' ? Math.floor(la / CUISINE.verre + 1e-6) : Math.floor(la + 1e-6);
  return { choix, cout, apporte, raison: l.x === 'vin' ? `Il faut ${enVerres(l.q)} de vin au tonneau pour tous, et il ${a ? `en reste ${a}` : 'n’en reste pas'}.` : `Il faut ${l.q} bouteille${l.q > 1 ? 's' : ''} de vin pour tous, et il ${a ? `en reste ${a}` : 'n’en reste pas'}.` };
}
export const offresDeVin = (m: Monde, convives: number): OffreVin[] => CHOIX_VIN.map((x) => offreVin(m, x, convives));
/** Le vin que le joueur a choisi, pour tous les convives : combien de fois plus d'entrain. 1 : on trinque à l'eau. À appeler quand `offreVin` n'a rien à redire ; sinon, on n'en sert pas. */
export function vinDeFete(m: Monde, convives: number, choix: ChoixVin): number {
  const l = pourLaFete(choix, convives);
  if (!l || !m.sim.vin || convives <= 0 || offreVin(m, choix, convives).raison) return 1;
  // Les vieilles bouteilles d'abord ; au tonneau, le plus jeune part de lui-même (`compterVin`).
  compterVin(m);
  if (l.x === 'vin_bouteille') ecrire(m, { bouteilles: oterLesVieux(anneesDe(m.sim.vin, l.x), l.q).reste });
  noter(m, 'mange', l.x, prendreLibre(m, l.x, l.q));
  return VIN.fete[choix as Exclude<ChoixVin, 'aucun'>];
}

// ───────────── Le temps ─────────────

const SOIR = 20;
/** Une fois par heure (`temps.ts`) : le vin vieillit ; le soir, qui en avait l'habitude s'en passe mal. */
export function tenirVin(m: Monde): void {
  compterVin(m);
  for (const x of ['vin', 'vin_bouteille'] as const) {
    const l = anneesDe(m.sim.vin, x);
    const tout = somme(l);
    const garde = tout > RIEN ? m.sim.stocks.reduce((s, y) => s + quantite(y.contenu, x) * gardeDuVin(m, y), 0) * (x === 'vin' ? 1 : VIN.bouteille.vitesse) : 0;
    if (garde > RIEN) { const plus = garde / tout / (24 * JOURS_ANNEE); ecrireAnnees(m, x, l.map((y) => ({ ...y, age: y.age + plus }))); }
  }
  if (Math.floor(m.heure) !== SOIR) return;
  revoirAisance(m);
  m.sim.personnes.forEach((p, i) => {
    if (manqueA(m, p) && p.moral > VIN.manque.plancher) mettre(m.sim.personnes, i, { ...p, moral: Math.max(VIN.manque.plancher, p.moral - VIN.manque.entrain) });
  });
  const la = new Set(m.sim.personnes.map((p) => p.id));
  const restent = Object.entries(m.sim.vin!.verres).filter(([id, x]) => la.has(id) && m.sim.pas - x.pas <= VIN.oubli * MINUTES_JOUR);
  if (restent.length !== Object.keys(m.sim.vin!.verres).length) ecrire(m, { verres: Object.fromEntries(restent) });
}

// ───────────── Dire ─────────────

export function alertesVin(m: Monde): Alerte[] {
  const lourds = m.sim.personnes.filter((p) => ardeurAuVin(m.sim, p.id) < 1);
  return [
    ...(m.sim.personnes.some((p) => manqueA(m, p) > 0) ? [{ id: 'vin_manque', niveau: 'info' as const, phrase: 'Il n’y a plus de vin à ta table, et ta maison y avait pris goût : l’humeur baisse un peu.' }] : []),
    ...(lourds.length ? [{ id: 'vin_sans_eau', niveau: 'info' as const, phrase: `${lourds[0]!.statut === 'joueur' ? 'Tu ne bois plus que du vin et tu travailles' : `${lourds[0]!.nom} ne boit plus que du vin et travaille`} un peu moins vite : il faut de l’eau.`, ou: { x: lourds[0]!.x, y: lourds[0]!.y } }] : []),
  ];
}
const enAns = (n: number): string => (n < 1 ? 'moins d’un an' : `${Math.floor(n)} an${n >= 2 ? 's' : ''}`);
const enPlus = (k: number): string => `${Math.round((k - 1) * 100)} % de valeur en plus`;
/** Ce que gagne le vin de ce rangement, en une phrase : au tonneau, puis en bouteilles ; null : il n'y en a pas, ou il n'y gagne rien. */
export function direVin(m: Monde, objetId: string): string | null {
  const s = m.sim.stocks.find((x) => x.objetId === objetId);
  if (!m.sim.vin || !s || !gardeDuVin(m, s)) return null;
  const q = qualiteDuVin(m.sim.vin);
  const b = qualiteDuVin(m.sim.vin, 'vin_bouteille');
  return [
    ...(quantite(s.contenu, 'vin') >= CUISINE.verre ? [q < 1.01 ? 'Le vin s’y bonifie : un dixième de valeur en plus chaque année.' : `Le vin s’y bonifie : déjà ${enPlus(q)}.`] : []),
    ...(quantite(s.contenu, 'vin_bouteille') >= VERRE.vin_bouteille ? [b < 1.01 ? 'En bouteilles, il se bonifie deux fois plus vite : un cinquième de valeur en plus chaque année.' : `En bouteilles, il se bonifie deux fois plus vite : déjà ${enPlus(b)}.`] : []),
  ].join(' ') || null;
}
export interface VueVin {
  /** Tonnelets en tout. */
  quantite: number;
  /** Combien de fois sa valeur ordinaire, en moyenne. */
  qualite: number;
  /** Du plus vieux au plus jeune. */
  millesimes: readonly { an: number; quantite: number; age: number; qualite: number; dit: string }[];
  /** Bouteilles en tout, et leur valeur moyenne ; `millesimes` : les plus vieilles d'abord, « 4 bouteilles de vin, 20 % de valeur en plus ». */
  bouteilles: { quantite: number; qualite: number; millesimes: readonly { an: number; quantite: number; qualite: number; dit: string }[] };
  /** Verres bus en un jour par ceux du domaine. */
  parJour: number;
  /** Il manque à quelqu'un. */
  manque: boolean;
}
export function vueVin(m: Monde): VueVin | null {
  const v = m.sim.vin;
  if (!v) return null;
  const buveurs = m.sim.personnes.filter((p) => p.statut !== 'libre' && enAge(m, p));
  return {
    quantite: toutLeVin(m), qualite: qualiteDuVin(v), parJour: buveurs.reduce((s, p) => s + 1 / joursEntreVerres(m, p), 0), manque: buveurs.some((p) => manqueA(m, p) > 0),
    bouteilles: { quantite: toutLeVin(m, 'vin_bouteille'), qualite: qualiteDuVin(v, 'vin_bouteille'), millesimes: anneesDe(v, 'vin_bouteille').map((x) => { const q = qualiteDe(x.age, 'vin_bouteille'); return { an: x.an, quantite: x.quantite, qualite: q, dit: `${quantiteEnClair('vin_bouteille', Math.max(1, Math.round(x.quantite)))}, ${q < 1.01 ? 'encore jeune' : enPlus(q)}` }; }) },
    millesimes: v.millesimes.map((x) => ({ an: x.an, quantite: x.quantite, age: x.age, qualite: qualiteDe(x.age), dit: `${quantiteEnClair('vin', Math.max(1, Math.round(x.quantite)))}, ${enAns(x.age)} de garde` })),
  };
}
