import { JOURS_ANNEE } from '../carte/contrat';
import { quantiteEnClair } from '../economie';
import type { Vec } from '../rendu/contrat';
import { annees } from './ages';
import type { Alerte } from './alertes';
import { avoirDe } from './avoir';
import { estFait } from './bati';
import type { Personne, Simulation, Stock } from './contrat';
import { maisonDe } from './cuisine';
import { CUISINE } from './donnees/besoins';
import { LIEUX_DU_VIN, VIN } from './donnees/vin';
import { meublesActifs } from './effets';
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
 */
type Sim = Pick<Monde, 'sim'>;
const JOUR = MINUTES_JOUR;
const ecrire = (m: Monde, v: Partial<EtatVin>): void => void (m.sim.vin = { ...m.sim.vin!, ...v });
/** Le premier vin du pays. Sans effet s'il y en a déjà eu. Celui que gardait une ancienne partie compte de ce jour. */
export const ouvrirVin = (m: Monde): void => { m.sim.vin ??= { depuis: m.sim.pas, millesimes: [], verres: {} }; };
/**
 * Le marchand apporte-t-il du vin ? Jamais sans vigne plantée, au moins un rang debout (décision du créateur) ; et là où l'on s'y est mis : des rangs plantés ou soignés, un
 * pressoir, ou du vin déjà bu. De vieux rangs auxquels personne n'a touché ne l'attirent pas.
 */
export const seMetAuVin = (m: Monde): boolean => aDesRangs(m) && (!!m.sim.vin || seSoigneDesRangs(m) || m.etat.exterieurs.some((e) => e.type === 'pressoir' && estFait(m.etat, e.id)));

// ───────────── Au tonneau ─────────────

/** Combien de fois sa valeur ordinaire, à cet âge. */
export const qualiteDe = (age: number): number => 1 + Math.min(VIN.max, VIN.parAn * age);
/** Combien de fois sa valeur ordinaire vaut le vin du joueur, en moyenne. 1 : rien de vieux. */
export function qualiteDuVin(v: EtatVin | undefined): number {
  const q = v?.millesimes.reduce((s, x) => s + x.quantite, 0) ?? 0;
  return q > RIEN ? v!.millesimes.reduce((s, x) => s + x.quantite * qualiteDe(x.age), 0) / q : 1;
}
/** Tout le vin que l'on a, dans les réserves, à terre et dans les bras. */
const toutLeVin = (m: Monde): number => enTout(m, 'vin') + m.sim.personnes.reduce((s, p) => s + (p.statut === 'libre' ? 0 : quantite(p.porte, 'vin')), 0);
/** À quelle vitesse se bonifie le vin de ce rangement ; 0 : il n'y gagne rien. */
export const gardeDuVin = (m: Pick<Monde, 'etat'>, s: Pick<Stock, 'id'>): number => LIEUX_DU_VIN[conteneursDe(m.etat).get(s.id)?.type ?? ''] ?? 0;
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
function mettreEnCave(m: Monde, l: readonly Millesime[], q: number): Millesime[] {
  const an = Math.floor(m.jour / JOURS_ANNEE);
  const dernier = l.at(-1);
  if (dernier?.an === an) return [...l.slice(0, -1), { an, quantite: dernier.quantite + q, age: (dernier.age * dernier.quantite) / (dernier.quantite + q) }];
  const res = [...l, { an, quantite: q, age: 0 }];
  if (res.length <= VIN.millesimes) return res;
  const [a, b, ...reste] = res as [Millesime, Millesime, ...Millesime[]];
  const n = a.quantite + b.quantite;
  return [{ an: b.an, quantite: n, age: (a.age * a.quantite + b.age * b.quantite) / n }, ...reste];
}
/** Remet les millésimes d'accord avec ce qu'il y a vraiment. */
function compterVin(m: Monde): void {
  const v = m.sim.vin!;
  const ecart = toutLeVin(m) - v.millesimes.reduce((s, x) => s + x.quantite, 0);
  if (Math.abs(ecart) > 1e-6) ecrire(m, { millesimes: ecart > 0 ? mettreEnCave(m, v.millesimes, ecart) : boireLesJeunes(v.millesimes, -ecart) });
}
/** Vendu au marchand : il prend un peu de chaque année, et paie la moyenne. À appeler avant que le vin ne parte. */
export function vendreVin(m: Monde, q: number): void {
  if (!m.sim.vin) return;
  compterVin(m);
  const la = m.sim.vin.millesimes.reduce((s, x) => s + x.quantite, 0);
  if (la > RIEN) ecrire(m, { millesimes: m.sim.vin.millesimes.map((x) => ({ ...x, quantite: x.quantite * Math.max(0, 1 - q / la) })).filter((x) => x.quantite > RIEN) });
}

// ───────────── À table ─────────────

const maison = (p: Personne): boolean => p.statut === 'joueur' || !!p.parente;
/** De 1 à 6 : autant ce que l'on possède que le rang que l'on tient. Un noble ruiné boit moins, un homme riche sans titre boit davantage. */
export const aisanceDe = (m: Sim): number => m.sim.vin?.aisance ?? m.sim.richesse?.rang ?? 1;
const revoirAisance = (m: Monde): void => { const a = Math.round(((m.sim.richesse?.rang ?? 1) + rangDuNiveau(niveauPour(avoirDe(vue(m)).total))) / 2); if (a !== m.sim.vin!.aisance) ecrire(m, { aisance: a }); };
/** Un verre tous les combien de jours : plus la maison est riche, plus on en boit. */
export const joursEntreVerres = (m: Sim, p: Personne): number => { const r = aisanceDe(m) - 1; return maison(p) ? VIN.tousLes[r]! : (VIN.tousLes[r - 1] ?? VIN.ouvrier); };
const enAge = (m: Sim, p: Personne): boolean => p.vie?.ne === undefined || annees(p.vie.ne, m.sim.pas) >= VIN.age;
/** Le tonneau le plus proche où il en reste un verre. */
function tonneauPres(m: Monde, p: Vec & { etage?: number | undefined }): Stock | undefined {
  if (p.etage !== undefined) return undefined;
  const d = (s: Stock): number => Math.hypot(s.x - p.x, s.y - p.y);
  return m.sim.stocks.filter((s) => s.genre !== 'foyer' && s.etage === undefined && quantite(s.contenu, 'vin') >= CUISINE.verre - 1e-6 && d(s) <= VIN.portee).sort((a, b) => d(a) - d(b) || (a.id < b.id ? -1 : 1))[0];
}
/** Un verre bu faute d'eau : on le retient, et l'on compte ceux qui se suivent sans une gorgée d'eau. */
const compterVerre = (m: Monde, id: string): void => ecrire(m, { verres: { ...m.sim.vin!.verres, [id]: { pas: m.sim.pas, sec: (m.sim.vin!.verres[id]?.sec ?? 0) + 1 } } });
/** Ce que vaut le verre que l'on tire maintenant : du plus jeune vin. */
const entrainDuVerre = (m: Sim): number => VIN.entrain * (1 + VIN.meilleur * (qualiteDe(m.sim.vin!.millesimes.at(-1)?.age ?? 0) - 1));
const moinsSoif = (p: Personne): Personne => (p.besoins.soif === undefined ? p : { ...p, besoins: { ...p.besoins, soif: Math.max(0, p.besoins.soif - VIN.soif) } });
/** À la fin d'un repas (`gens.ts`, `cuisine.ts`), quand c'est son jour : un verre de vin. La personne reçue s'il n'en boit pas. */
export function vinATable(m: Monde, p: Personne): Personne {
  const v = m.sim.vin;
  if (!v || p.statut === 'libre' || !enAge(m, p)) return p;
  const dernier = v.verres[p.id]?.pas;
  // Un quart de jour de marge : on ne mange pas toujours à la même heure.
  if (dernier !== undefined && m.sim.pas - dernier < (joursEntreVerres(m, p) - 0.25) * JOUR) return p;
  const s = tonneauPres(m, p);
  if (!s) return p;
  // Tiré d'un beau pichet, il fait un peu plus plaisir.
  const plus = entrainDuVerre(m) + (meublesActifs(m.etat, 'entrain_boisson', p, maisonDe(m, p)).find((f) => `k:${f.id}` === s.id || f.id === s.objetId)?.valeur ?? 0);
  prendre(m, s, 'vin', CUISINE.verre);
  noter(m, 'mange', 'vin', CUISINE.verre);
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
  const jours = (m.sim.pas - x.pas) / JOUR;
  return jours > Math.max(VIN.manque.jours, VIN.manque.verres * joursEntreVerres(m, p)) && jours <= VIN.oubli ? jours : 0;
}

// ───────────── À la fête ─────────────

/** Du vin pour tous les convives, s'il y en a assez : combien de fois plus d'entrain. 1 : on trinque à l'eau. */
export function vinDeFete(m: Monde, convives: number): number {
  if (!m.sim.vin || convives <= 0) return 1;
  let reste = convives * VIN.fete.parTete;
  if (enTout(m, 'vin') < reste - 1e-6) return 1;
  noter(m, 'mange', 'vin', reste);
  for (const s of [...m.sim.stocks]) {
    const q = s.genre === 'foyer' ? 0 : Math.min(reste, quantite(s.contenu, 'vin'));
    if (q > RIEN) { prendre(m, s, 'vin', q); reste -= q; }
  }
  return VIN.fete.entrain;
}

// ───────────── Le temps ─────────────

const SOIR = 20;
/** Une fois par heure (`temps.ts`) : le vin vieillit ; le soir, qui en avait l'habitude s'en passe mal. */
export function tenirVin(m: Monde): void {
  compterVin(m);
  const { millesimes } = m.sim.vin!;
  const tout = millesimes.reduce((s, x) => s + x.quantite, 0);
  const garde = m.sim.stocks.reduce((s, x) => s + quantite(x.contenu, 'vin') * gardeDuVin(m, x), 0);
  if (tout > RIEN && garde > RIEN) { const plus = garde / tout / (24 * JOURS_ANNEE); ecrire(m, { millesimes: millesimes.map((x) => ({ ...x, age: x.age + plus })) }); }
  if (Math.floor(m.heure) !== SOIR) return;
  revoirAisance(m);
  m.sim.personnes.forEach((p, i) => {
    if (manqueA(m, p) && p.moral > VIN.manque.plancher) mettre(m.sim.personnes, i, { ...p, moral: Math.max(VIN.manque.plancher, p.moral - VIN.manque.entrain) });
  });
  const la = new Set(m.sim.personnes.map((p) => p.id));
  const restent = Object.entries(m.sim.vin!.verres).filter(([id, x]) => la.has(id) && m.sim.pas - x.pas <= VIN.oubli * JOUR);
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
/** Ce que gagne le vin de ce tonneau, en une phrase ; null : il n'y en a pas, ou il n'y gagne rien. */
export function direVin(m: Monde, objetId: string): string | null {
  const s = m.sim.stocks.find((x) => x.objetId === objetId);
  if (!m.sim.vin || !s || quantite(s.contenu, 'vin') < CUISINE.verre || !gardeDuVin(m, s)) return null;
  const q = qualiteDuVin(m.sim.vin);
  return q < 1.01 ? 'Le vin s’y bonifie : un dixième de valeur en plus chaque année.' : `Le vin s’y bonifie : déjà ${enPlus(q)}.`;
}
export interface VueVin {
  /** Tonnelets en tout. */
  quantite: number;
  /** Combien de fois sa valeur ordinaire, en moyenne. */
  qualite: number;
  /** Du plus vieux au plus jeune. */
  millesimes: readonly { an: number; quantite: number; age: number; qualite: number; dit: string }[];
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
    millesimes: v.millesimes.map((x) => ({ an: x.an, quantite: x.quantite, age: x.age, qualite: qualiteDe(x.age), dit: `${quantiteEnClair('vin', Math.max(1, Math.round(x.quantite)))}, ${enAns(x.age)} de garde` })),
  };
}
