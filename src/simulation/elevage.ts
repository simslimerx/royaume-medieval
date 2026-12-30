import { betesSansBesoins } from './triche-etat';
import { JOURS_ANNEE, SAISONS, type Saison } from '../carte/contrat';
import { solEn } from '../carte/lecture';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { type Case, carteDe, pieceSous, poseMonde } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import { rayonGenant } from '../modele/regles';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { estFait } from './bati';
import { type TriChamp, enRangs, milieuDe, trierChamp } from './champs';
import { type Region, candidat, dansLaRegion, enclosDuRatelier, enclosQuiA, etablesDe, objetsDeLEnclos, regionDe } from './clos';
import { estJourDeMarche, marchandDe } from './commerce';
import type { Contenu, Parcelle, Priorite, Stock } from './contrat';
import { FROIDEUR_FEU } from './donnees/besoins';
import { SOINS } from './donnees/attelage';
import { MARCHAND } from './donnees/commerce';
import { ID_JOUEUR } from './donnees/depart';
import { AVANT_HIVER, BETAIL, CAGES, COUPLE, ELEVAGE, ENCLOS, ESPECES, ETABLE, type EspeceElevage, FUMIER, GLANDEE, MANGEOIRE, NAISSANCES, NOUVELLE, PARTANTES, PATURE, POULAILLER, PRE, RENARD, SOINS_ELEVAGE, SURNOMBRE, TONTE, VOLAILLES } from './donnees/elevage';
import { TRAVAUX } from './donnees/travaux';
import { attendLeBeau, foinAuSoleil, herbeMouillee, partDuFoin, pluieEnVue, rentrerVert } from './meteo';
import { faitSec } from './eau';
import type { Depart, EtatElevage, Enclos, Gardes, Pre, QuoiDeNeuf, Surplus, Troupe } from './elevage-etat';
import { leLieu, nomDuLieu, reunirNoms } from './noms-lieux';
import { MINUTES_JOUR, type Monde, changer, entrees, froideur, nouvelId, noter, quantite, remplacer, saisonLe } from './monde';
import { chargesDeFumier } from './lots';
import { entend } from './ordres';
import { alertesRuches, ouvrerRuche, tenirRuches, travailRuche, travauxRuches } from './ruches';
import { placePour, poserASol, prendre, stockDe } from './stocks';
import { type ResultatTache, commander } from './taches';
import type { Travail } from './travaux';

/**
 * Enclos, basse-cour et foin. Tout se calcule PAR ENCLOS ET PAR SORTE DE BÊTE, une fois par heure de jeu (`tenirElevage`) : jamais bête par bête, jamais à chaque
 * minute. Deux cents volailles coûtent donc le même prix que deux. Une bête ne meurt jamais de négligence (décision du créateur) : elle donne moins, puis plus
 * rien, puis tombe malade ; quatre jours de soins la guérissent. Seul le renard peut prendre une volaille qui dort dehors, et ses traces l'annoncent.
 *
 * COMPTES. Ce qui attend dans les nids n'est pas encore à personne : cela entre dans les comptes (`recolte`) quand quelqu'un le ramasse. Une bête n'est pas une
 * ressource : l'acheter sort des pièces, la vendre en rapporte.
 *
 * Le reste du jeu n'appelle ce fichier que si `simulation.elevage` est là. Travaux : clés « d:elevage/soin/<enclos> », « d:elevage/mangeoire/<objet> »,
 * « d:elevage/pre/<pré> » ; pour les troupeaux, « d:elevage/tonte/<enclos> », « d:elevage/boucherie/<enclos> » et « d:elevage/fumier/<champ> » ; « d:elevage/ruche/<objet> » (`ruches.ts`). Sans enclos, ni pré, ni ruche, rien ici ne change quoi que ce soit au pays.
 */
const PETIT = 1e-6;
const etat = (m: Monde): EtatElevage => m.sim.elevage!;
const ecrire = (m: Monde, e: Partial<EtatElevage>): void => void (m.sim.elevage = { ...etat(m), ...e });
const enclosDe = (m: Monde, id: string | undefined): Enclos | undefined => etat(m).enclos.find((e) => e.id === id);
const preDe = (m: Monde, id: string): Pre | undefined => etat(m).pres.find((p) => p.id === id);
const changerEnclos = (m: Monde, e: Enclos): void => ecrire(m, { enclos: etat(m).enclos.map((x) => (x.id === e.id ? e : x)) });
const changerPre = (m: Monde, p: Pre): void => ecrire(m, { pres: etat(m).pres.map((x) => (x.id === p.id ? p : x)) });
const s = (n: number): string => (n > 1 ? 's' : '');
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
export const nommerBetes = (espece: EspeceElevage, n: number, petits = false): string => { const f = ELEVAGE[espece]; return `${n} ${petits ? (n > 1 ? f.petits : f.petit) : n > 1 ? f.noms : f.nom}`; };
const EN_LETTRES = ['Aucun', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : il n'y change rien tant que le joueur n'a ni enclos ni pré. */
export const activerElevage = (recu: EtatJeu): ResultatTache =>
  recu.simulation?.elevage ? { ok: true, etat: recu } : commander(recu, (m) => {
    if (m.sim.seulement) return { raison: 'On n’élève pas encore de bêtes ici.' };
    m.sim.elevage = { enclos: [], pres: [] };
    return undefined;
  });

// ───────────── Compter ─────────────

const petitsDe = (t: Troupe): number => (t.petits ?? []).reduce((n, p) => n + p.nombre, 0);
const tetes = (t: Troupe): number => t.adultes + petitsDe(t);
export const tetesDe = (e: Enclos): number => e.troupes.reduce((n, t) => n + tetes(t), 0);
const adultesDe = (e: Enclos): number => e.troupes.reduce((n, t) => n + t.adultes, 0);
/** Mâles parmi les grandes : un au moins dès qu'elles sont deux, sans quoi rien ne naîtrait. */
const malesDe = (t: Troupe): number => (t.adultes < COUPLE ? 0 : Math.min(t.adultes - 1, Math.max(1, t.males ?? 1)));
/** Mètres carrés pris : un petit compte pour moitié. */
const pris = (e: Enclos): number => e.troupes.reduce((n, t) => n + ELEVAGE[t.espece].prairie * (t.adultes + petitsDe(t) / 2), 0);
/** Combien de bêtes de plus tiennent dans l'enclos. */
const placeAuSol = (e: Enclos, espece: EspeceElevage): number => Math.max(0, Math.floor((e.surface - pris(e)) / ELEVAGE[espece].prairie + PETIT));
const deLEtable = (t: Pick<Troupe, 'espece'>): boolean => ELEVAGE[t.espece].abri === 'etable';
const aDuBetail = (e: Enclos): boolean => e.troupes.some(deLEtable);
const volaillesDe = (e: Enclos): number => e.troupes.reduce((n, t) => n + (deLEtable(t) ? 0 : tetes(t)), 0);
const betailDe = (e: Enclos): number => tetesDe(e) - volaillesDe(e);
/** Places au poulailler, pour les volailles. */
const lits = (m: Monde, e: Enclos): number => objetsDeLEnclos(m.etat, e, POULAILLER.type).length * POULAILLER.places;
/** Mètres carrés d'étable, pour les troupeaux ; ce qui y reste de libre, un petit comptant pour moitié. */
const etable = (m: Monde, e: Enclos): number => etablesDe(m.etat, e.id, etat(m).enclos).reduce((n, x) => n + x.surface, 0);
const auLarge = (m: Monde, e: Enclos): number => etable(m, e) - e.troupes.reduce((n, t) => n + (deLEtable(t) ? ELEVAGE[t.espece].place * (t.adultes + petitsDe(t) / 2) : 0), 0);
const volaillesDehors = (m: Monde, e: Enclos): number => Math.max(0, volaillesDe(e) - lits(m, e));
/** Les plus petites se serrent d'abord : combien n'ont pas trouvé de place à l'étable. */
function betailDehors(m: Monde, e: Enclos): number {
  if (!aDuBetail(e)) return 0;
  let libre = etable(m, e) + PETIT;
  let n = 0;
  for (const t of e.troupes.filter(deLEtable).sort((a, b) => ELEVAGE[a.espece].place - ELEVAGE[b.espece].place)) for (const [k, place] of [[petitsDe(t), ELEVAGE[t.espece].place / 2], [t.adultes, ELEVAGE[t.espece].place]] as const) {
    const loges = Math.min(k, Math.floor(libre / place));
    libre -= loges * place;
    n += k - loges;
  }
  return n;
}
const dehors = (m: Monde, e: Enclos): number => volaillesDehors(m, e) + betailDehors(m, e);
/** Ce que rend une bête, d'après son état : tout, la moitié, ou rien. */
const rendement = (t: Troupe): number => (t.malade !== undefined || t.etat < SOINS_ELEVAGE.malade ? 0 : t.etat < SOINS_ELEVAGE.las ? 0.5 : 1);
const suivi = (m: Monde, e: Enclos): boolean => e.soigne !== undefined && m.sim.pas - e.soigne <= SOINS_ELEVAGE.suivi * 60;
/** Saisons écoulées depuis le début de la partie. */
const rangDeSaison = (m: Monde): number => (m.climat.annee - 1) * 4 + SAISONS.indexOf(m.climat.saison);

// ───────────── Nourrir ─────────────

/** Distance d'un point à l'enclos ; 0 dedans. */
const loinDe = (r: Region, p: Vec): number => Math.hypot(Math.max(r.boite.x0 - p.x, 0, p.x - r.boite.x1), Math.max(r.boite.y0 - p.y, 0, p.y - r.boite.y1));
/** La clôture ouverte, les bêtes restent près de leur abri, et mangent toujours à la mangeoire, au tas ou à la meule qui les servait. */
const auDela = (r: Region, e: Enclos): number => (r.ferme ? 0 : Math.sqrt(e.surface));
/** Les réserves et les tas où elles mangent : la mangeoire d'abord. Jamais le sac ni la caravane du départ. */
function garnitures(m: Monde, r: Region, mangeoires: ReadonlySet<string>, plus = 0): Stock[] {
  return m.sim.stocks.filter((x) => x.genre !== 'foyer' && !x.baluchon && !x.charrette && x.etage === undefined && x.objetId !== m.sim.caravane?.objetId && loinDe(r, x) <= ENCLOS.longe + plus && (quantite(x.contenu, 'ble') > PETIT || quantite(x.contenu, 'fourrage') > PETIT || quantite(x.contenu, 'paille') > PETIT))
    .sort((a, b) => Number(mangeoires.has(b.id)) - Number(mangeoires.has(a.id)) || loinDe(r, a) - loinDe(r, b));
}
/** Ce que des bêtes mangent à même le tas, faute de mangeoire garnie : par tas à terre, les ressources qu'elles y prennent. On ne le leur range pas sous le nez. */
export function tasDesBetes(m: Monde): ReadonlyMap<string, ReadonlySet<IdRessource>> {
  const res = new Map<string, Set<IdRessource>>();
  for (const e of m.sim.elevage?.enclos ?? []) {
    if (!e.troupes.length) continue;
    const r = regionDe(m.etat, e);
    const quoi: IdRessource[] = [...(e.troupes.some((t) => !ELEVAGE[t.espece].herbe) ? ['ble' as const] : []), ...(e.troupes.some((t) => ELEVAGE[t.espece].herbe) ? ['fourrage' as const, 'paille' as const] : [])];
    for (const s of garnitures(m, r, new Set(), auDela(r, e))) if (s.genre === 'sol') { const x = res.get(s.id) ?? new Set<IdRessource>(); for (const q of quoi) x.add(q); res.set(s.id, x); }
  }
  return res;
}
const mangeoiresDe = (m: Monde, e: Enclos): Set<string> => new Set([...objetsDeLEnclos(m.etat, e, MANGEOIRE.type).map((x) => `k:${x.id}`), ...etablesDe(m.etat, e.id, etat(m).enclos).flatMap((x) => x.rateliers.map((id) => `k:${id}`))]);
/** Bottes par jour pour les troupeaux de l'enclos. */
const appetit = (e: Enclos): number => e.troupes.reduce((n, t) => n + (deLEtable(t) ? ELEVAGE[t.espece].herbe * (t.adultes + petitsDe(t) / 2) : 0), 0);
/** Prend tant de cela dans ces réserves ; rend la part qu'on a trouvée, 0..1. */
function manger(m: Monde, ou: readonly Stock[], r: IdRessource, voulu: number): number {
  let reste = voulu;
  for (const { id } of ou) {
    const x = stockDe(m, id);
    const q = x ? Math.min(reste, quantite(x.contenu, r)) : 0;
    if (!x || q <= 0) continue;
    prendre(m, x, r, q);
    noter(m, 'mange', r, q);
    if ((reste -= q) <= 1e-9) return 1;
  }
  return voulu > 0 ? 1 - reste / voulu : 1;
}
/** Une heure de repas. `pature` : les bottes d'herbe qui restent debout. Rend la part de ce qu'elle voulait, et si elle a au moins de quoi picorer. */
function nourrir(m: Monde, t: Troupe, ou: readonly Stock[], pature: number, partage = 1): { part: number; picore: boolean; pature: number } {
  const f = ELEVAGE[t.espece];
  const n = (t.adultes + petitsDe(t) / 2) / 24;
  let part = 0;
  if (f.herbe) {
    // Plusieurs sortes sur la même herbe trop courte : chacune sa part.
    const broute = Math.min(pature, n * f.herbe * partage);
    pature -= broute;
    part = broute / (n * f.herbe);
    if (part < 1) part += (1 - part) * manger(m, ou, 'fourrage', n * f.herbe * (1 - part));
    if (part < 1) part += (1 - part) * manger(m, ou, 'paille', (n * f.herbe * (1 - part)) / SOINS.paille);
    if (part < 1 && f.grain) part += (1 - part) * manger(m, ou, 'ble', n * f.grain * (1 - part));
  } else if (f.grain) part = manger(m, ou, 'ble', n * f.grain);
  const picore = pature > PETIT;
  // Graines, vers et brins d'herbe : cela creuse un peu l'herbe de l'enclos.
  if (part < 1 && picore) pature = Math.max(0, pature - n * 0.02);
  return { part, picore, pature };
}

// ───────────── Une heure de l'élevage ─────────────

/** Une fois par heure de jeu (`temps.ts`). */
export function tenirElevage(m: Monde): void {
  tenirRuches(m);
  if (!etat(m).enclos.length && !etat(m).pres.length) return;
  reunir(m);
  for (const { id } of etat(m).enclos) tenirEnclos(m, enclosDe(m, id)!);
  tenirPres(m);
}
/** Deux enclos dont on a ôté la clôture commune n'en font plus qu'un : le plus ancien garde tout, et ce qui était voulu ou annoncé de l'autre s'y ajoute. */
function reunir(m: Monde): void {
  const l = etat(m).enclos;
  for (let i = 1; i < l.length; i++) {
    const b = l[i]!;
    const a = l.slice(0, i).find((x) => { const r = regionDe(m.etat, x); return r.ferme && dansLaRegion(r, b); });
    if (!a) continue;
    let troupes = a.troupes;
    for (const t of b.troupes) troupes = ajouter(troupes, deLEtable(t) ? { ...t, males: malesDe(t) } : t);
    const { fumier: _fumier, tonte: _tonte, ...reste } = a;
    const fumier = Math.min(FUMIER.max, (a.fumier ?? 0) + (b.fumier ?? 0));
    changerEnclos(m, { ...reste, ...unAnPourTous(m, a, b, troupes), ...voulusEnsemble(a, b), pature: a.pature + b.pature, ...(fumier > 0 && { fumier }), attente: entrees(b.attente).reduce((c, [r, q]) => changer(c, r, q), a.attente) });
    reunirNoms(m, `enclos/${a.id}`, `enclos/${b.id}`, b.surface > a.surface);
    ecrire(m, { enclos: etat(m).enclos.filter((x) => x.id !== b.id) });
    return reunir(m);
  }
}
const additionner = (x: Gardes = {}, y: Gardes = {}): Gardes => (Object.keys(y) as EspeceElevage[]).reduce((n, k) => ({ ...n, [k]: (n[k] ?? 0) + y[k]! }), x);
/**
 * Les nombres à garder s'ajoutent, sorte par sorte ; là où rien n'était réglé, ou si le surplus de ce côté-là ne se vendait pas, toutes ses bêtes comptent : se réunir n'en
 * fait partir aucune. Ce qui part demain et ce que le boucher attend s'ajoutent aussi. Deux départs différents : le second se redira la veille.
 */
function voulusEnsemble(a: Enclos, b: Enclos): Pick<Enclos, 'gardes' | 'depart' | 'abattre' | 'decoupe'> {
  const voulu = (e: Enclos, espece: EspeceElevage): number => {
    const [n, t] = [e.gardes?.[espece], e.troupes.find((x) => x.espece === espece)];
    const toutes = n === undefined || (e.surplus === 'naissances' && a.surplus !== b.surplus);
    return toutes ? Math.max(n ?? 0, t ? tetes(t) : 0) : n;
  };
  const reglees = ESPECES.filter((x) => a.gardes?.[x] !== undefined || b.gardes?.[x] !== undefined);
  const memeDepart = a.depart && b.depart && a.depart.jour === b.depart.jour && a.depart.quoi === b.depart.quoi;
  const depart = memeDepart ? { ...a.depart, betes: additionner(a.depart.betes, b.depart.betes) } : (a.depart ?? b.depart);
  const decoupe = a.abattre ? a.decoupe : b.decoupe;
  return {
    ...(reglees.length && { gardes: Object.fromEntries(reglees.map((x) => [x, voulu(a, x) + voulu(b, x)])) }), ...(depart && { depart }),
    ...(b.abattre && { abattre: additionner(a.abattre, b.abattre) }), ...(decoupe !== undefined && { decoupe }),
  };
}
/** Réunies, elles ne donnent pas deux fois dans l'année : celles déjà tondues comptent pour des heures de tonte faites, et une sorte qui a eu ses petits n'en a plus d'autres. */
function unAnPourTous(m: Monde, a: Enclos, b: Enclos, l: readonly Troupe[]): Pick<Enclos, 'troupes' | 'tonte'> {
  const { annee } = m.climat;
  let { tonte } = a;
  const troupes = l.map((t) => {
    const [x, y] = [a, b].map((e) => e.troupes.find((q) => q.espece === t.espece));
    if (!y) return t;
    const heures = ELEVAGE[t.espece].parAn?.heures;
    const nees = Math.max(x?.nees ?? 0, y.nees ?? 0);
    const u: Troupe = nees ? { ...t, nees } : t;
    if (!heures) return u;
    const tondues = ([[a, x], [b, y]] as const).reduce((n, [e, q]) => n + (!q ? 0 : q.mue === annee ? q.adultes : Math.min(q.adultes, Math.floor((e.tonte ?? 0) / heures + PETIT))), 0);
    const toutes = tondues >= u.adultes;
    tonte = toutes || !tondues ? undefined : tondues * heures;
    const { mue: _mue, ...sans } = u;
    return toutes ? { ...sans, mue: annee } : sans;
  });
  return { troupes, ...(tonte !== undefined && { tonte }) };
}
function ajouter(l: readonly Troupe[], t: Troupe): readonly Troupe[] {
  const la = l.find((x) => x.espece === t.espece);
  if (!la) return [...l, t];
  const [n, k] = [tetes(la), tetes(t)];
  const moyenne = (a: number, b: number): number => (a * n + b * k) / Math.max(1, n + k);
  const petits = [...(la.petits ?? []), ...(t.petits ?? [])];
  const males = malesDe(la) + (t.males ?? 0);
  return l.map((x) => (x === la ? { ...la, adultes: la.adultes + t.adultes, ...(males > 1 && { males }), ...(petits.length && { petits }), faim: moyenne(la.faim, t.faim), etat: moyenne(la.etat, t.etat) } : x));
}
const debout = (m: Monde, surface: number): number => { const { parJour } = PATURE; return SAISONS.reduce((n, x) => n + m.climat.poids[x] * parJour[x], 0) * surface * (faitSec(m) ? PATURE.sec : herbeMouillee(m)) * (1 - m.climat.neige); };
/** Une maison bâtie sur son repère, l'étable au milieu du pré : le repère passe dehors, du côté où l'herbe est la plus grande. */
function deplacerRepere(m: Monde, e: Enclos): Enclos {
  if (!pieceSous(m.etat, e)) return e;
  let mieux: { p: Vec; surface: number } | null = null;
  for (let r = 1; r <= 14 && !mieux; r++) for (let i = 0; i < 12; i++) {
    const p = { x: e.x + Math.cos((i * Math.PI) / 6) * r, y: e.y + Math.sin((i * Math.PI) / 6) * r };
    if (pieceSous(m.etat, p)) continue;
    const la = regionDe(m.etat, p);
    if (la.ferme && la.surface >= ENCLOS.min && la.surface > (mieux?.surface ?? 0)) mieux = { p, surface: la.surface };
  }
  return mieux ? { ...e, x: (Math.floor(mieux.p.x / ENCLOS.pas) + 0.5) * ENCLOS.pas, y: (Math.floor(mieux.p.y / ENCLOS.pas) + 0.5) * ENCLOS.pas } : e;
}
function tenirEnclos(m: Monde, recu: Enclos): void {
  const e0 = deplacerRepere(m, recu);
  const r = regionDe(m.etat, e0);
  const { ouvert, ...ferme } = e0;
  let e: Enclos = r.ferme ? { ...ferme, surface: r.surface } : { ...ferme, ouvert: ouvert ?? m.sim.pas };
  // Les sabots d'un troupeau finissent en un jour l'herbe que le gel a couchée ; ailleurs, elle tient trois jours.
  let pature = Math.min(e.surface * PATURE.plein, m.climat.saison === 'hiver' ? Math.max(0, e.pature - (e.surface * PATURE.plein) / (aDuBetail(e) ? 24 : 72)) : e.pature + debout(m, e.surface) / 24);
  if (!e.troupes.length) {
    if (e0 !== recu || pature !== e0.pature || e.surface !== e0.surface || e.ouvert !== e0.ouvert) changerEnclos(m, { ...e, pature });
    return;
  }
  const ou = garnitures(m, r, mangeoiresDe(m, e), auDela(r, e));
  const gele = froideur(m) >= FROIDEUR_FEU;
  const froid = gele ? (froideur(m) * volaillesDehors(m, e)) / Math.max(1, volaillesDe(e)) : 0;
  const froidDuBetail = gele && aDuBetail(e) ? (froideur(m) * betailDehors(m, e)) / Math.max(1, betailDe(e)) : 0;
  let { attente } = e;
  const herbivores = e.troupes.filter((t) => ELEVAGE[t.espece].herbe > 0);
  const partage = herbivores.length < 2 ? 1 : Math.min(1, pature / Math.max(PETIT, herbivores.reduce((n, t) => n + ((t.adultes + petitsDe(t) / 2) / 24) * ELEVAGE[t.espece].herbe, 0)));
  // Seul le bétail partage le lait d'un même seau : la place qui reste compte pour toutes les laitières ensemble.
  const laitieres = e.troupes.reduce((n, t) => n + (ELEVAGE[t.espece].parJour?.ressource === 'lait' ? t.adultes * Math.max(...Object.values(ELEVAGE[t.espece].parJour!.quantite)) : 0), 0);
  const glands = m.climat.saison === GLANDEE && solEn(carteDe(m.etat)!, Math.floor(e.x), Math.floor(e.y)) === 'foret';
  const troupes = e.troupes.map((t0): Troupe => {
    const repas = betesSansBesoins(m.sim) ? { part: 1, picore: true, pature } : glands && t0.espece === 'cochon' ? { part: 1, picore: true, pature } : nourrir(m, t0, ou, pature, partage);
    pature = repas.pature;
    let t = vivre(m, t0, repas, betesSansBesoins(m.sim) ? 0 : deLEtable(t0) ? froidDuBetail : froid);
    t = grandir(m, t);
    const don = ELEVAGE[t.espece].parJour;
    if (don) {
      // Mal nourrie mais de quoi picorer : la moitié.
      const vaut = repas.part + (1 - repas.part) * (repas.picore ? SOINS_ELEVAGE.picore : 0);
      const parJour = t.adultes * SAISONS.reduce((n, x) => n + m.climat.poids[x] * don.quantite[x], 0) * rendement(t) * vaut;
      const plein = don.ressource === 'lait' ? laitieres * SOINS_ELEVAGE.attente.jours : Math.max(SOINS_ELEVAGE.attente.min, t.adultes * Math.max(...Object.values(don.quantite)) * SOINS_ELEVAGE.attente.jours);
      const q = Math.min(parJour / 24, Math.max(0, plein - quantite(attente, don.ressource)));
      if (q > 1e-9) attente = changer(attente, don.ressource, q);
    }
    const an = ELEVAGE[t.espece].parAn;
    if (an && !an.heures && t.adultes && m.climat.saison === an.saison && m.climat.jourDeSaison >= 2 && t.mue !== m.climat.annee) {
      attente = changer(attente, an.ressource, t.adultes * an.quantite * Math.max(0.25, rendement(t)));
      t = { ...t, mue: m.climat.annee };
    }
    return t;
  });
  const tas = troupes.reduce((n, t) => n + (ELEVAGE[t.espece].fumier ?? 0) * (t.adultes + petitsDe(t) / 2), 0) / 24;
  e = { ...e, troupes, attente, pature, ...(tas > 0 && { fumier: Math.min(FUMIER.max, (e.fumier ?? 0) + tas) }) };
  e = rentrerLeRenard(m, naitre(m, e));
  changerEnclos(m, e);
  passerLeSurplus(m, e);
}
/** Le ventre et l'état d'une troupe, après cette heure. Les nombres de l'âne : une semaine de disette avant la maladie, quatre jours de soins pour en guérir. */
function vivre(m: Monde, t: Troupe, repas: { part: number; picore: boolean }, froid: number): Troupe {
  const S = SOINS_ELEVAGE;
  const plancher = repas.picore ? 0.35 : 0;
  const faim = repas.part >= 0.999 ? Math.max(0, t.faim - S.remplit) : repas.picore ? (t.faim > plancher ? Math.max(plancher, t.faim - S.remplit / 2) : Math.min(plancher, t.faim + S.creuse)) : Math.max(0, Math.min(1, t.faim + S.creuse * (1 - repas.part) - S.remplit * repas.part * 0.5));
  const perd = (faim >= 1 ? S.perte.faim : 0) + S.perte.froid * froid;
  const sante = Math.max(S.plancher, Math.min(1, t.etat + (perd > PETIT ? -perd : S.reprise) / 24));
  const { malade, ...saine } = t;
  if (malade !== undefined) {
    const soins = malade + (faim < 0.7 && froid < 0.05 ? 1 : 0);
    return soins >= S.guerison ? { ...saine, faim, etat: Math.max(sante, S.gueri) } : { ...t, faim, etat: sante, malade: soins };
  }
  return { ...saine, faim, etat: sante, ...(sante < S.malade && { malade: 0 }) };
}
function grandir(m: Monde, t: Troupe): Troupe {
  const grands = (t.petits ?? []).filter((p) => m.sim.pas - p.depuis >= ELEVAGE[t.espece].naissance.jours * MINUTES_JOUR);
  if (!grands.length) return t;
  const { petits, ...reste } = t;
  const encore = petits!.filter((p) => !grands.includes(p));
  let [adultes, males] = [t.adultes, malesDe(t)];
  // Autant de mâles que de femelles ; le petit en trop, du côté qui en a le moins.
  for (const { nombre: n } of grands) [adultes, males] = [adultes + n, males + Math.floor(n / 2) + (n % 2 && 2 * males < adultes ? 1 : 0)];
  return { ...reste, adultes, ...(deLEtable(t) && males > 1 && { males }), ...(encore.length && { petits: encore }) };
}
/** Au printemps, un matin : une bête de plus pour deux, s'il y a de la place, à manger et un toit. */
function naitre(m: Monde, e: Enclos): Enclos {
  const [de, a] = NAISSANCES.jours;
  const { annee, jourDeSaison, saison } = m.climat;
  if (saison !== 'printemps' || jourDeSaison < de || jourDeSaison > a || Math.floor(m.heure) !== NAISSANCES.heure || e.ouvert !== undefined) return e;
  let ici = e;
  const nes: { espece: EspeceElevage; nombre: number }[] = [];
  for (const t of e.troupes) {
    const f = ELEVAGE[t.espece];
    if (t.nees === annee || t.adultes < 2 || rendement(t) < 1) continue;
    const voulus = f.naissance.parCouple ? Math.floor(t.adultes / 2) * f.naissance.parCouple : Math.max(1, Math.floor(t.adultes / f.naissance.pour));
    const toit = f.abri === 'poulailler' ? lits(m, ici) - volaillesDe(ici) : Math.floor((2 * auLarge(m, ici)) / f.place + PETIT);
    const nombre = Math.min(voulus, 2 * placeAuSol(ici, t.espece), toit, ici.surplus === 'naissances' ? (ici.gardes?.[t.espece] ?? Infinity) - tetes(t) : Infinity);
    if (nombre <= 0) continue;
    ici = { ...ici, troupes: ici.troupes.map((x) => (x.espece === t.espece ? { ...x, nees: annee, petits: [...(x.petits ?? []), { nombre, depuis: m.sim.pas }] } : x)) };
    nes.push({ espece: t.espece, nombre });
  }
  return nes.length ? { ...ici, nouvelle: nouvelle(m, 'naissance', nes) } : ici;
}

// ───────────── Le renard ─────────────

/** Un chien, à la maison ou dehors, près de l'enclos. */
const chienPres = (m: Monde, e: Vec): boolean => m.etat.meubles.some((x) => { if (x.type !== 'chien' || !estFait(m.etat, x.id)) return false; const p = poseMonde(m.etat, x); return Math.hypot(p.x - e.x, p.y - e.y) <= RENARD.chien + 10; });
/** Le jour de la partie où il viendra cette saison, à `RENARD.heure` ; null : pas cette saison, ou déjà venu. Toujours le même pour un pays donné. */
function nuitDuRenard(m: Monde, e: Enclos): number | null {
  const rang = rangDeSaison(m);
  if (e.renard === rang || hacher(m.etat.carte!.graine, rang, 5, 911) >= RENARD.chance) return null;
  const [de, a] = RENARD.jours;
  const jour = de + Math.floor(hacher(m.etat.carte!.graine, rang, 6, 911) * (a - de + 1));
  return Math.floor(m.jour) + jour - m.climat.jourDeSaison;
}
/** Combien de volailles il pourrait prendre : celles qui dorment dehors, sans chien. */
const exposees = (m: Monde, e: Enclos): number => (chienPres(m, e) ? 0 : volaillesDehors(m, e));
/** Nuits avant son passage, quand ses traces se voient ; null : rien à craindre. */
function tracesDuRenard(m: Monde, e: Enclos): number | null {
  const nuit = nuitDuRenard(m, e);
  if (nuit === null || !exposees(m, e)) return null;
  const avant = nuit + RENARD.heure / 24 - m.jour;
  const vues = RENARD.traces + (e.troupes.some((t) => t.espece === 'oie') ? RENARD.oies : 0);
  return avant > 0 && avant <= vues ? avant : null;
}
function rentrerLeRenard(m: Monde, e: Enclos): Enclos {
  if (Math.floor(m.heure) !== RENARD.heure || nuitDuRenard(m, e) !== Math.floor(m.jour)) return e;
  const vu = { ...e, renard: rangDeSaison(m) };
  if (!exposees(m, e)) return vu;
  // La première sorte qu'il trouve ; une seule bête, une grande plutôt qu'un petit.
  const t = e.troupes.find((x) => ELEVAGE[x.espece].abri === 'poulailler' && x.adultes > 0);
  return t ? { ...vu, troupes: oter(e.troupes, t.espece, 1), nouvelle: { quoi: 'renard', espece: t.espece, nombre: 1, pas: m.sim.pas } } : vu;
}
/** Tant de grandes bêtes de moins : les jeunes mâles d'abord. */
function sans(t: Troupe, n: number): Troupe {
  const { males, ...reste } = t;
  return { ...reste, adultes: Math.max(0, t.adultes - n), ...(males !== undefined && males - n > 1 && { males: males - n }) };
}
const oter = (l: readonly Troupe[], espece: EspeceElevage, n: number): Troupe[] => l.map((t) => (t.espece === espece ? sans(t, n) : t)).filter((t) => tetes(t) > 0);

// ───────────── Les bêtes en trop ─────────────

const aAbattre = (e: Enclos): number => Object.values(e.abattre ?? {}).reduce((n, k) => n + k, 0);
/** Combien de grandes bêtes de cette sorte dépassent le nombre voulu, sans celles que le boucher attend déjà. Les petits ne comptent qu'une fois grands. */
const enTrop = (e: Enclos, t: Troupe): number => Math.max(0, libres(e, t) - Math.max(COUPLE, e.gardes?.[t.espece] ?? Infinity));
/** Les mères qui allaitent encore. */
const allaitent = (t: Troupe): number => Math.ceil(petitsDe(t) / (ELEVAGE[t.espece].naissance.parCouple ?? 1));
/** Fin d'hiver et début de printemps : toutes les mères d'un troupeau portent leur petit, jusqu'à ce qu'il soit né. */
const pleines = (m: Monde, t: Troupe): boolean => deLEtable(t) && t.adultes >= COUPLE && (m.climat.saison === 'hiver' ? m.climat.jourDeSaison >= NAISSANCES.pleines : m.climat.saison === 'printemps' && m.climat.jourDeSaison <= NAISSANCES.jours[1] && t.nees !== m.climat.annee);
/** Jeunes mâles qui peuvent partir : jamais le dernier. Le boucher prend les siens parmi eux d'abord. */
const jeunesMales = (e: Enclos, t: Troupe): number => (deLEtable(t) ? Math.max(0, malesDe(t) - 1 - (e.abattre?.[t.espece] ?? 0)) : 0);
/** Combien partiraient d'elles-mêmes : ni la dernière femelle, ni le dernier mâle, ni une mère pleine ou qui allaite. */
function partantes(m: Monde, e: Enclos, t: Troupe): number {
  const trop = enTrop(e, t);
  if (!trop) return 0;
  const jeunes = jeunesMales(e, t);
  const femelles = libres(e, t) - jeunes - 1;
  return Math.min(trop, jeunes + (pleines(m, t) ? 0 : Math.max(0, femelles - Math.max(1, allaitent(t)))));
}
/** Bêtes grandes de cette sorte que rien n'attend. */
const libres = (e: Enclos, t: Troupe): number => t.adultes - (e.abattre?.[t.espece] ?? 0);
const prixDeVente = (espece: EspeceElevage): number => Math.floor(ELEVAGE[espece].prix * SURNOMBRE.part);
/**
 * Celui qui s'occupe de l'enclos les vend au marchand quand il passe ; aux premiers froids, le reste va à la cuisine. Aucune question : c'est le réglage de l'enclos. Mais rien
 * ne part sans avoir été annoncé la veille (`depart`), et jamais plus que ce qui l'a été : le joueur a la nuit pour dire « Garder » (`garderBetes`).
 */
function passerLeSurplus(m: Monde, recu: Enclos): void {
  if (!recu.gardes && !recu.depart) return;
  const jour = Math.floor(m.jour);
  let e = recu;
  if (e.depart && e.depart.jour < jour) changerEnclos(m, (e = sansDepart(e)));
  if (e.depart?.jour === jour && suivi(m, e)) {
    if (e.depart.quoi === 'vente') vendreLeSurplus(m, e, e.depart);
    else if (Math.floor(m.heure) === NAISSANCES.heure) versLaCuisine(m, e, e.depart);
    e = enclosDe(m, e.id)!;
  }
  if (e.depart || e.surplus === 'naissances' || m.heure < NAISSANCES.heure || m.heure >= SURNOMBRE.annonce || !suivi(m, e)) return;
  const depart = departDeDemain(m, e);
  if (depart) changerEnclos(m, { ...e, depart });
}
const sansDepart = (e: Enclos): Enclos => { const { depart: _depart, ...reste } = e; return reste; };
/** Ce qui partira demain, s'il y a une occasion. */
function departDeDemain(m: Monde, e: Enclos): Depart | null {
  const jour = Math.floor(m.jour) + 1;
  const { saison, jourDeSaison } = saisonLe(jour);
  // La cuisine : une bête par jour au plus, la viande a le temps d'être salée ou mangée.
  const quoi = e.surplus === 'cuisine' ? (aAbattre(e) ? null : 'marmite') : estJourDeMarche(jour) ? 'vente' : saison === 'hiver' && jourDeSaison === SURNOMBRE.jourHiver ? 'marmite' : null;
  if (!quoi) return null;
  const l = e.troupes.map((t) => ({ espece: t.espece, nombre: partantes(m, e, t) })).filter((x) => x.nombre > 0).sort((a, b) => b.nombre - a.nombre);
  let bourse: number = MARCHAND.bourse;
  const betes: [EspeceElevage, number][] = (e.surplus === 'cuisine' ? l.slice(0, 1).map((x) => ({ ...x, nombre: 1 })) : l).map(({ espece, nombre }) => {
    // Il ne promet pas plus que sa bourse.
    const n = quoi === 'vente' ? Math.min(nombre, Math.floor(bourse / prixDeVente(espece))) : nombre;
    bourse -= n * prixDeVente(espece);
    return [espece, n];
  });
  const vraies = betes.filter(([, n]) => n > 0);
  return vraies.length ? { jour, quoi, betes: Object.fromEntries(vraies) } : null;
}
/** Ce qui a été annoncé et peut encore partir. */
const annoncees = (m: Monde, e: Enclos, d: Depart): { espece: EspeceElevage; nombre: number }[] => e.troupes.map((t) => ({ espece: t.espece, nombre: Math.min(d.betes[t.espece] ?? 0, partantes(m, e, t)) })).filter((x) => x.nombre > 0);
function vendreLeSurplus(m: Monde, e: Enclos, d: Depart): void {
  const v = marchandDe(m);
  if (v?.etal?.etape !== 'tenir') return;
  let [{ bourse }, { troupes }, recu] = [v.etal, e, 0];
  const l = annoncees(m, e, d).flatMap(({ espece, nombre }) => {
    const n = Math.min(nombre, Math.floor(bourse / prixDeVente(espece)));
    if (n <= 0) return [];
    [bourse, recu, troupes] = [bourse - n * prixDeVente(espece), recu + n * prixDeVente(espece), oter(troupes, espece, n)];
    return [{ espece, nombre: n }];
  });
  if (!l.length) return changerEnclos(m, sansDepart(e));
  m.sim.pieces += recu;
  remplacer(m.sim.personnes, { ...v, etal: { ...v.etal, bourse } });
  changerEnclos(m, { ...sansDepart(e), troupes, nouvelle: nouvelle(m, 'vente', l) });
}
/** Une volaille y va aussitôt ; une plus grosse attend qu'on la mène chez le boucher. */
function versLaCuisine(m: Monde, e: Enclos, d: Depart): void {
  let ici = sansDepart(e);
  const volailles: { espece: EspeceElevage; nombre: number }[] = [];
  for (const x of annoncees(m, e, d)) {
    if (deLEtable(x)) ici = { ...ici, abattre: { ...ici.abattre, [x.espece]: (ici.abattre?.[x.espece] ?? 0) + x.nombre } };
    else [ici] = [{ ...ici, troupes: oter(ici.troupes, x.espece, x.nombre) }, volailles.push(x)];
  }
  changerEnclos(m, volailles.length ? { ...ici, nouvelle: nouvelle(m, 'marmite', volailles) } : ici);
  for (const { espece, nombre } of volailles) abattre(m, ici, espece, nombre);
}
const nouvelle = (m: Monde, quoi: QuoiDeNeuf, l: readonly { espece: EspeceElevage; nombre: number }[]): NonNullable<Enclos['nouvelle']> => ({ quoi, ...l[0]!, pas: m.sim.pas, ...(l.length > 1 && { aussi: l.slice(1) }) });
const dire = (m: Monde, e: Enclos, quoi: QuoiDeNeuf, espece: EspeceElevage, nombre: number): void => changerEnclos(m, { ...e, nouvelle: nouvelle(m, quoi, [{ espece, nombre }]) });
/** Porte fermée : il n'en sort que la viande et les plumes, posées près de l'abri. */
function abattre(m: Monde, e: Enclos, espece: EspeceElevage, n: number): void {
  const p = pres(m, e);
  for (const [r, q] of entrees(ELEVAGE[espece].boucherie)) {
    noter(m, 'recolte', r, q * n);
    poserASol(m, r, q * n, p.x, p.y);
  }
}

// ───────────── Le pré à foin ─────────────

function tenirPres(m: Monde): void {
  accorderPres(m);
  for (const p0 of etat(m).pres) {
    let p = p0;
    const { saison, annee } = m.climat;
    if (m.sim.meteo && p.phase !== 'pousse') { const q = foinAuSoleil(m, p); if (q !== p) changerPre(m, (p = q)); }
    if (p.phase === 'seche') { if (m.sim.pas - p.depuis >= PRE.secher * 60) changerPre(m, { ...p, phase: 'sec', depuis: m.sim.pas }); continue; }
    if (p.phase === 'sec') continue;
    // L'hiver couche ce qu'on n'a pas coupé : au printemps, tout recommence.
    const pousse = SAISONS.reduce((n, x) => n + m.climat.poids[x] * PRE.pousse[x], 0) * (faitSec(m) ? PATURE.sec : herbeMouillee(m));
    const max = p.coupes?.annee === annee && p.coupes.nombre >= PRE.coupes ? 0.9 : 1;
    const herbe = saison === 'hiver' ? Math.max(PRE.hiver, p.herbe - 1 / 72) : Math.max(p.herbe, Math.min(max, p.herbe + pousse / 24));
    const h = herbe > 1 - PETIT ? 1 : herbe;
    if (h !== p.herbe) changerPre(m, { ...p, herbe: h, fait: h < 1 ? 0 : p.fait });
  }
}
let vus: readonly unknown[] = [];
/** Une maison, un champ, un chemin posé dessus prend les cases du pré. */
function accorderPres(m: Monde): void {
  const la = [m.etat.maisons, m.etat.exterieurs, m.etat.dallages, m.sim.terrassement, etat(m).pres.map((p) => p.cases.length).join(), m.sim.parcelles.map((p) => p.cases.length).join()];
  if (la.every((x, i) => x === vus[i])) return;
  vus = la;
  for (const p of etat(m).pres) {
    const bonnes = trierChamp(m.etat, p.cases, 'legumes').bonnes;
    if (bonnes.length === p.cases.length) continue;
    const garde = new Set(bonnes.map((c) => `${c.x},${c.y}`));
    const cases = p.cases.filter((c) => garde.has(`${c.x},${c.y}`));
    if (cases.length < PRE.min) ecrire(m, { pres: etat(m).pres.filter((x) => x.id !== p.id) });
    else changerPre(m, { ...p, ...milieuDe(cases), cases });
  }
}
const aFaucher = (m: Pick<Monde, 'climat'>, p: Pre): boolean => p.phase === 'pousse' && p.herbe >= 1 && m.climat.saison !== 'hiver';
export const recolteDuPre = (p: Pick<Pre, 'cases' | 'sol' | 'mouille' | 'phase'>): number => p.cases.length * PRE.botte * p.sol * partDuFoin(p);
/** Les cases, triées comme pour un champ : sur sa terre, sans rien dessus. */
export function trierPre(e: EtatJeu, cases: Iterable<Case>): TriChamp & { bottes: number } {
  const t = trierChamp(e, cases, 'legumes');
  const carte = carteDe(e);
  const pris = new Set((e.simulation?.elevage?.pres ?? []).flatMap((p) => p.cases.map((c) => `${c.x},${c.y}`)));
  const bonnes = t.bonnes.filter((c) => !pris.has(`${c.x},${c.y}`));
  const deja = t.bonnes.filter((c) => pris.has(`${c.x},${c.y}`)).map((c) => ({ ...c, raison: 'C’est déjà un pré à foin.' }));
  const sol = bonnes.reduce((n, c) => n + PRE.sols[solEn(carte!, c.x, c.y)], 0);
  const n = bonnes.length;
  const refusees = [...t.refusees, ...deja];
  const { tard: _tard, raison: _raison, ...reste } = t;
  const raison = n > PRE.max ? `Ce pré est trop grand : ${PRE.max} mètres carrés au plus.` : n < PRE.min ? (refusees[0]?.raison ?? `Un pré demande au moins ${PRE.min} mètres carrés.`) : refusees[0]?.raison;
  return { ...reste, bonnes, refusees, valide: n >= PRE.min && n <= PRE.max, jours: 0, graines: 0, bottes: sol * PRE.botte, ...(raison && { raison }) };
}
/** « Garder en foin » : l'herbe monte, on la fauche, elle sèche deux jours, on la met en bottes. */
export const creerPre = (recu: EtatJeu, cases: Iterable<Case>): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.elevage) return { raison: PAS_ACTIF };
    const t = trierPre(m.etat, cases);
    if (!t.valide) return { raison: t.raison ?? 'On ne peut pas garder ce pré en foin.' };
    const l = enRangs(t.bonnes);
    const n = l.length;
    ecrire(m, { pres: [...etat(m).pres, { id: nouvelId(m, 'pre'), cases: l, ...milieuDe(l), sol: t.bottes / (n * PRE.botte), phase: 'pousse', depuis: m.sim.pas, herbe: PRE.depart[m.climat.saison], fait: 0, priorite: 2 }] });
    return undefined;
  });
export const supprimerPre = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const p = m.sim.elevage && preDe(m, id);
    if (!p) return { raison: 'Ce pré n’est plus là.' };
    if (p.phase === 'sec' || p.phase === 'seche') return { raison: 'Le foin est coupé : rentre-le d’abord.' };
    ecrire(m, { pres: etat(m).pres.filter((x) => x.id !== id) });
    return undefined;
  });
export const prioriserPre = (recu: EtatJeu, id: string, priorite: Priorite): ResultatTache =>
  commander(recu, (m) => { const p = m.sim.elevage && preDe(m, id); if (!p) return { raison: 'Ce pré n’est plus là.' }; changerPre(m, { ...p, priorite }); return undefined; });

// ───────────── Le travail ─────────────

const CLE = 'd:elevage/';
const idsDe = (cle: string): [string, string] => { const [quoi = '', id = ''] = cle.slice(CLE.length).split('/'); return [quoi, id]; };
/** Où l'on se tient pour s'en occuper : au poulailler, sinon au milieu de l'enclos. */
function pres(m: Monde, e: Enclos): { x: number; y: number; portee: number } {
  const p = objetsDeLEnclos(m.etat, e, POULAILLER.type)[0];
  return p ? { x: p.x, y: p.y, portee: rayonGenant(p) + 0.95 } : { x: e.x, y: e.y, portee: 1.6 };
}
const heuresDeSoins = (e: Enclos): number => Math.max(0.1, e.troupes.reduce((n, t) => n + tetes(t) * ELEVAGE[t.espece].soins, 0) / 60);
/** Rien de fait depuis ce matin. */
const aSoigner = (m: Monde, e: Enclos): boolean => m.heure >= SOINS_ELEVAGE.des && (e.soigne === undefined || Math.floor(e.soigne / MINUTES_JOUR) < Math.floor(m.sim.pas / MINUTES_JOUR));
const aRamasser = (e: Enclos): [IdRessource, number][] => entrees(e.attente).flatMap(([r, q]): [IdRessource, number][] => { const n = r === 'oeufs' ? Math.floor(q + PETIT) : q; return n >= 0.25 ? [[r, n]] : []; });
/** L'enclos que sert cette mangeoire, dehors, ou ce râtelier, dans l'étable ; même la clôture ouverte. */
function mangeoireDe(m: Monde, id: string): Enclos | undefined {
  const o = m.etat.exterieurs.find((q) => q.id === id);
  return o ? enclosQuiA(m.etat, etat(m).enclos, o) : etat(m).enclos.find((q) => etablesDe(m.etat, q.id, etat(m).enclos).some((x) => x.rateliers.includes(id)));
}
/**
 * Place de cette mangeoire que le rangement ne prend pas : ce que les bêtes de l'enclos ne mangent pas n'y va jamais (la paille, pour des poules), et le foin ou la
 * paille des autres laisse toujours de quoi mettre le grain. Hors d'un enclos, c'est une réserve comme une autre.
 */
export function placeGardee(m: Monde, s: Stock, r: IdRessource): number {
  if ((r !== 'paille' && r !== 'fourrage') || !m.sim.elevage?.enclos.length || s.objetId === undefined) return 0;
  const o = parIdentifiant(m.etat.exterieurs).get(s.objetId);
  const e = o?.type === MANGEOIRE.type ? enclosQuiA(m.etat, etat(m).enclos, o) : undefined;
  if (!e) return 0;
  return !e.troupes.some((t) => ELEVAGE[t.espece].herbe) ? Infinity : e.troupes.some((t) => !ELEVAGE[t.espece].herbe) ? MANGEOIRE.garde.ble : 0;
}
/** En soignant des poules, on sort de leur mangeoire la paille et le foin qui y étaient : elles n'en mangent pas. Le tas reste à côté, à ranger. */
function viderLaMangeoire(m: Monde, e: Enclos): void {
  if (!e.troupes.length || e.troupes.some((t) => ELEVAGE[t.espece].herbe)) return;
  for (const o of objetsDeLEnclos(m.etat, e, MANGEOIRE.type)) for (const r of ['paille', 'fourrage'] as const) {
    const s = stockDe(m, `k:${o.id}`);
    const q = s ? quantite(s.contenu, r) : 0;
    if (!s || q <= PETIT || enclosQuiA(m.etat, etat(m).enclos, o)?.id !== e.id) continue;
    prendre(m, s, r, q);
    poserASol(m, r, q, o.x, o.y + rayonGenant(o) + 0.7);
  }
}
/** Ce qui manque à une mangeoire, et où le prendre : jamais dans une autre mangeoire, et pas le dernier grain des gens. */
function garnir(m: Monde, objetId: string): Travail | null {
  const o = m.etat.exterieurs.find((q) => q.id === objetId);
  const mienne = stockDe(m, `k:${objetId}`);
  const x = o ?? mienne;
  const e = x && mangeoireDe(m, objetId);
  if (!x || !mienne || !e?.troupes.length) return null;
  // Du foin déjà à portée de leur bouche, dans une meule voisine : inutile de le porter.
  const jour = appetit(e);
  const servies = jour > 0 && garnitures(m, regionDe(m.etat, e), new Set(), auDela(regionDe(m.etat, e), e)).reduce((n, q) => n + quantite(q.contenu, 'fourrage'), 0) >= jour;
  const seuil = (r: IdRessource): number => (r === 'fourrage' && jour > 0 ? Math.max(MANGEOIRE.reste, Math.min(jour, MANGEOIRE.garde.fourrage)) : MANGEOIRE.reste);
  const voulus = (['ble', 'fourrage'] as const).filter((r) => e.troupes.some((t) => (r === 'ble' ? ELEVAGE[t.espece].grain > 0 && !ELEVAGE[t.espece].herbe : ELEVAGE[t.espece].herbe > 0 && e.pature < Math.max(1, jour) && !servies)) && (o || r === 'fourrage') && quantite(mienne.contenu, r) < seuil(r));
  for (const r of voulus) {
    // Pleine d'autre chose : des allers et retours pour une poignée de grain, et personne ne soignerait plus les bêtes.
    if (placePour(m.etat, mienne, r) < 0.5) continue;
    const autres = m.sim.stocks.filter((q) => q.genre !== 'foyer' && q.etage === undefined && !q.charrette && quantite(q.contenu, r) > 0.05 && parIdentifiant(m.etat.exterieurs).get(q.objetId ?? '')?.type !== MANGEOIRE.type && parIdentifiant(m.etat.meubles).get(q.objetId ?? '')?.type !== ETABLE.ratelier);
    if (autres.reduce((n, q) => n + quantite(q.contenu, r), 0) <= (r === 'ble' ? MANGEOIRE.auxGens : 0)) continue;
    const de = autres.sort((a, b) => Math.hypot(a.x - x.x, a.y - x.y) - Math.hypot(b.x - x.x, b.y - x.y)).find((q) => (m.sim.inaccessibles[q.id] ?? 0) <= m.sim.pas);
    if (de) return { cle: `${CLE}mangeoire/${objetId}`, genre: 'apporter_materiaux', priorite: 2, x: x.x, y: x.y, portee: (o ? rayonGenant(o) : 0.95) + 0.95, heures: 0, fait: 0, ensemble: 1, transport: { ressource: r, de: de.id, vers: mienne.id } };
  }
  return null;
}
function travailPre(m: Monde, id: string): Travail | null {
  const p = preDe(m, id);
  // La pluie vient : à moitié sec, on le rentre déjà.
  const vert = !!p && !!m.sim.meteo && rentrerVert(m, p, PRE.secher);
  if (!p || !(p.phase === 'sec' || vert || aFaucher(m, p))) return null;
  const genre = p.phase !== 'pousse' ? 'botteler' as const : 'faucher_foin' as const;
  const heures = p.cases.length * (genre === 'botteler' ? PRE.heures.botteler : PRE.heures.faucher);
  const c = p.cases[Math.min(p.cases.length - 1, Math.floor((p.fait / heures) * p.cases.length))]!;
  return { cle: `${CLE}pre/${id}`, genre, priorite: p.priorite, x: c.x + 0.5, y: c.y + 0.5, portee: 1, heures, fait: Math.min(heures, p.fait), ensemble: TRAVAUX[genre].ensemble };
}
/** Laine encore à prendre cette année : en saison, une fois l'an. */
const aTondre = (m: Monde, e: Enclos): Troupe | undefined => {
  const { saison, jourDeSaison, annee } = m.climat;
  return saison === 'hiver' || (saison === 'printemps' && jourDeSaison < TONTE.des) ? undefined : e.troupes.find((t) => ELEVAGE[t.espece].parAn?.heures && t.adultes > 0 && t.mue !== annee && rendement(t) > 0);
};
function travailTonte(m: Monde, e: Enclos): Travail | null {
  const t = aTondre(m, e);
  if (!t) return null;
  const heures = t.adultes * ELEVAGE[t.espece].parAn!.heures!;
  return { cle: `${CLE}tonte/${e.id}`, genre: 'tondre', priorite: 2, ...pres(m, e), heures, fait: Math.min(heures, e.tonte ?? 0), ensemble: 1 };
}
/** La première bête que le boucher attend. */
const premiere = (e: Enclos): EspeceElevage | undefined => ESPECES.find((x) => (e.abattre?.[x] ?? 0) > 0 && e.troupes.some((t) => t.espece === x && t.adultes > 0));
function travailBoucherie(m: Monde, e: Enclos): Travail | null {
  const espece = premiere(e);
  if (!espece) return null;
  const heures = ELEVAGE[espece].decoupe ?? 0.5;
  return { cle: `${CLE}boucherie/${e.id}`, genre: 'boucherie', priorite: 2, ...pres(m, e), heures, fait: Math.min(heures, e.decoupe ?? 0), ensemble: 1 };
}
const charges = (p: Pick<Parcelle, 'surface'>): number => chargesDeFumier(p.surface);
/** Le tas le plus proche où il y a de quoi fumer ce champ. */
const tasPour = (m: Monde, p: Parcelle): Enclos | undefined => etat(m).enclos.filter((e) => (e.fumier ?? 0) >= charges(p) && Math.hypot(e.x - p.x, e.y - p.y) <= FUMIER.loin).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
function travailFumier(m: Monde, id: string): Travail | null {
  const p = m.sim.parcelles.find((x) => x.id === id);
  if (!p?.fumer || p.fume || p.phase === 'mure' || m.climat.neige > 0.3 || !tasPour(m, p)) return null;
  const heures = charges(p) * FUMIER.heures;
  const fait = Math.min(heures, p.epandu ?? 0);
  const c = p.cases[Math.min(p.cases.length - 1, Math.floor((fait / heures) * p.cases.length))];
  return { cle: `${CLE}fumier/${id}`, genre: 'fumer_champ', priorite: p.priorite, x: c ? c.x + 0.5 : p.x, y: c ? c.y + 0.5 : p.y, portee: c ? 1 : 2.4, heures, fait, ensemble: 1 };
}
/** Un travail de l'élevage, dans son état du moment ; null : il n'y a rien à y faire. */
export function travailElevage(m: Monde, reste: string): Travail | null {
  const [quoi, id] = idsDe(CLE + reste);
  if (quoi === 'pre') return travailPre(m, id);
  if (quoi === 'ruche') return travailRuche(m, id);
  if (quoi === 'mangeoire') return garnir(m, id);
  if (quoi === 'fumier') return travailFumier(m, id);
  const clos = enclosDe(m, id);
  if (quoi === 'tonte') return clos ? travailTonte(m, clos) : null;
  if (quoi === 'boucherie') return clos ? travailBoucherie(m, clos) : null;
  const e = quoi === 'soin' ? clos : undefined;
  if (!e || !(e.troupes.length || aRamasser(e).length) || (!aSoigner(m, e) && !aRamasser(e).length && !e.fait)) return null;
  const heures = heuresDeSoins(e);
  return { cle: `${CLE}soin/${id}`, genre: 'soigner', priorite: 2, ...pres(m, e), heures, fait: Math.min(heures, e.fait ?? 0), ensemble: 1 };
}
/** Tous ceux du moment. Les soins, une fois par jour : ramasser encore ne se fait que sur ordre. */
export const travauxElevage = (m: Monde): Travail[] => [
  ...etat(m).enclos.flatMap((e) => [...(e.troupes.length && aSoigner(m, e) ? [travailElevage(m, `soin/${e.id}`)] : []), ...(e.troupes.length ? [...[...mangeoiresDe(m, e)].map((k) => garnir(m, k.slice(2))), ...(aDuBetail(e) ? [travailTonte(m, e), travailBoucherie(m, e)] : [])] : [])]),
  ...(etat(m).enclos.some((e) => e.fumier) ? m.sim.parcelles.map((p) => travailFumier(m, p.id)) : []),
  ...etat(m).pres.map((p) => travailPre(m, p.id)), ...travauxRuches(m),
].flatMap((t) => t ?? []);
/** Le personnage du joueur ne soigne les bêtes que sur ordre, ou chaque jour si on le lui a dit. Le foin, lui, se fait comme un champ. */
export function dElevageSurOrdre(m: Monde, t: Pick<Travail, 'cle'>): boolean {
  if (!t.cle.startsWith(CLE)) return false;
  const [quoi, id] = idsDe(t.cle);
  if (quoi === 'pre' || quoi === 'fumier') return false;
  if (quoi === 'ruche') return true;
  const e = quoi === 'mangeoire' ? mangeoireDe(m, id) : enclosDe(m, id);
  return !e?.tousLesJours;
}
/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export function ouvrerElevage(m: Monde, t: Travail, heures: number): boolean {
  const [quoi, id] = idsDe(t.cle);
  const fait = Math.min(t.heures, t.fait + heures);
  const fini = fait >= t.heures - PETIT;
  if (quoi === 'pre') {
    const p = preDe(m, id);
    if (!p) return true;
    if (!fini) return changerPre(m, { ...p, fait }), false;
    if (t.genre === 'faucher_foin') {
      const nombre = p.coupes?.annee === m.climat.annee ? p.coupes.nombre + 1 : 1;
      changerPre(m, { ...p, phase: 'seche', depuis: m.sim.pas, fait: 0, herbe: 0, coupes: { annee: m.climat.annee, nombre } });
      return true;
    }
    const q = recolteDuPre(p);
    const { mouille: _mouille, ...sec } = p;
    changerPre(m, { ...sec, phase: 'pousse', depuis: m.sim.pas, fait: 0 });
    noter(m, 'recolte', 'fourrage', q);
    poserASol(m, 'fourrage', q, p.x, p.y);
    return true;
  }
  if (quoi === 'ruche') return ouvrerRuche(m, t, fait, fini);
  if (quoi === 'fumier') return epandre(m, id, fait, fini);
  if (quoi === 'tonte') return tondre(m, t, id, fait, fini);
  if (quoi === 'boucherie') return decouper(m, t, id, fait, fini);
  const e = quoi === 'soin' ? enclosDe(m, id) : undefined;
  if (!e) return true;
  if (!fini) return changerEnclos(m, { ...e, fait }), false;
  const { fait: _fait, ...reste } = e;
  let { attente } = e;
  for (const [r, q] of aRamasser(e)) {
    attente = changer(attente, r, -Math.min(q, quantite(attente, r)));
    noter(m, 'recolte', r, q);
    poserASol(m, r, q, t.x + 0.9, t.y + 1.3);
  }
  changerEnclos(m, { ...reste, attente, soigne: m.sim.pas });
  viderLaMangeoire(m, e);
  return true;
}
/** Mouton après mouton : ce qui est tondu est déjà à terre si l'on s'arrête. */
function tondre(m: Monde, t: Travail, id: string, fait: number, fini: boolean): boolean {
  const e = enclosDe(m, id);
  const la = e && aTondre(m, e);
  if (!la) return true;
  const { quantite: q, heures, ressource } = ELEVAGE[la.espece].parAn!;
  const n = (h: number): number => Math.min(la.adultes, Math.floor(h / heures! + PETIT));
  const toisons = (n(fait) - n(e.tonte ?? 0)) * q * rendement(la);
  if (toisons > 0) {
    noter(m, 'recolte', ressource, toisons);
    poserASol(m, ressource, toisons, t.x + 0.9, t.y + 1.3);
  }
  const { tonte: _tonte, ...reste } = e;
  changerEnclos(m, fini ? { ...reste, troupes: e.troupes.map((x) => (x === la ? { ...x, mue: m.climat.annee, tondu: m.sim.pas } : x)) } : { ...e, tonte: fait });
  return fini;
}
/** Porte fermée. Une bête affaiblie donne la moitié de sa viande. */
function decouper(m: Monde, t: Travail, id: string, fait: number, fini: boolean): boolean {
  const e = enclosDe(m, id);
  const espece = e && premiere(e);
  if (!espece) return true;
  if (!fini) return changerEnclos(m, { ...e, decoupe: fait }), false;
  const { decoupe: _decoupe, abattre: file, ...reste } = e;
  const encore = Object.fromEntries(Object.entries({ ...file, [espece]: file![espece]! - 1 }).filter(([, n]) => n > 0));
  const maigre = rendement(e.troupes.find((x) => x.espece === espece)!) < 1;
  changerEnclos(m, { ...reste, ...(Object.keys(encore).length && { abattre: encore }), troupes: oter(e.troupes, espece, 1) });
  for (const [r, q] of entrees(ELEVAGE[espece].boucherie)) {
    const n = r === 'viande' && maigre ? q / 2 : q;
    noter(m, 'recolte', r, n);
    poserASol(m, r, n, t.x + 0.9, t.y + 1.3);
  }
  dire(m, enclosDe(m, id)!, 'marmite', espece, 1);
  return true;
}
function epandre(m: Monde, id: string, fait: number, fini: boolean): boolean {
  const p = m.sim.parcelles.find((x) => x.id === id);
  const tas = p && tasPour(m, p);
  if (!p || !tas) return true;
  if (!fini) return remplacer(m.sim.parcelles, { ...p, epandu: fait }), false;
  const { epandu: _epandu, ...reste } = p;
  remplacer(m.sim.parcelles, { ...reste, fume: true });
  changerEnclos(m, { ...tas, fumier: tas.fumier! - charges(p) });
  return true;
}
/** Pourquoi il n'avance pas. Rien ne bloque ces travaux : l'outil est déjà vérifié. */
export const blocageElevage = (_m: Monde, _t: Travail): string | null => null;

// ───────────── Les commandes du joueur ─────────────

const PAS_ACTIF = 'On n’élève pas encore de bêtes ici.';
const PARTI = 'Cet enclos n’est plus là.';
/** « En faire un enclos », depuis l'herbe au milieu d'une clôture fermée. */
export const creerEnclos = (recu: EtatJeu, point: Vec): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.elevage) return { raison: PAS_ACTIF };
    const c = candidat(m.etat, point);
    if (!c) return { raison: 'Il faut une clôture qui se referme, avec un portail.' };
    if (!c.possible) return { raison: c.raison! };
    // Son repère : la case la plus proche du milieu, loin des clôtures.
    const { milieux } = regionDe(m.etat, point);
    const o = { x: milieux.reduce((n, p) => n + p.x, 0) / milieux.length, y: milieux.reduce((n, p) => n + p.y, 0) / milieux.length };
    const la = milieux.reduce((a, b) => (Math.hypot(b.x - o.x, b.y - o.y) < Math.hypot(a.x - o.x, a.y - o.y) - 1e-9 ? b : a));
    ecrire(m, { enclos: [...etat(m).enclos, { id: nouvelId(m, 'enclos'), x: la.x, y: la.y, surface: c.surface, pature: m.climat.saison === 'hiver' ? 0 : c.surface * PATURE.plein * 0.5, troupes: [], surplus: 'eleveur', attente: {} }] });
    return undefined;
  });
export const retirerEnclos = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, id);
    if (!e) return { raison: PARTI };
    if (tetesDe(e)) return { raison: 'Il y a encore des bêtes ici : vends-les d’abord au marchand.' };
    ecrire(m, { enclos: etat(m).enclos.filter((x) => x.id !== id) });
    return undefined;
  });
/** `garder` : combien de grandes bêtes de chaque sorte ; null : autant qu'il y a de place. Un nouveau réglage efface ce qui était annoncé : cela se redira la veille. */
export const reglerEnclos = (recu: EtatJeu, id: string, choix: { garder?: Readonly<Partial<Record<EspeceElevage, number | null>>>; surplus?: Surplus; tousLesJours?: boolean; nom?: string }): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, id);
    if (!e) return { raison: PARTI };
    const { gardes: avant, tousLesJours, nom, ...reste } = choix.garder || choix.surplus ? sansDepart(e) : e;
    const voulus = Object.entries({ ...avant, ...choix.garder }).filter((x): x is [EspeceElevage, number] => typeof x[1] === 'number' && Object.hasOwn(ELEVAGE, x[0]));
    const gardes: Gardes = Object.fromEntries(voulus.map(([x, n]) => [x, Math.max(COUPLE, Math.min(999, Math.floor(n)))]));
    const t = choix.nom === undefined ? nom : choix.nom.trim().slice(0, 40);
    changerEnclos(m, { ...reste, surplus: choix.surplus ?? e.surplus, ...(voulus.length && { gardes }), ...((choix.tousLesJours ?? tousLesJours) && { tousLesJours: true as const }), ...(t && { nom: t }) });
    return undefined;
  });
/** « Garder » celles dont on vient d'annoncer le départ : on en garde désormais autant qu'il y en a. */
export const garderBetes = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, id);
    if (!e) return { raison: PARTI };
    if (!e.depart) return { raison: 'Aucune bête ne doit partir.' };
    changerEnclos(m, { ...sansDepart(e), gardes: { ...e.gardes, ...Object.fromEntries(e.troupes.filter((t) => e.depart!.betes[t.espece]).map((t) => [t.espece, Math.max(COUPLE, t.adultes)])) } });
    return undefined;
  });
const cagesDuJour = (m: Monde): Readonly<Partial<Record<EspeceElevage, number>>> => (etat(m).cages?.jour === Math.floor(m.jour) ? etat(m).cages!.pris : {});
const resteEnCage = (m: Monde, espece: EspeceElevage): number => Math.max(0, (CAGES[espece] ?? 0) - (cagesDuJour(m)[espece] ?? 0));
/** L'enclos où elles iront : celui que l'on dit, sinon le premier fermé qui a la place. */
const accueil = (m: Monde, espece: EspeceElevage, n: number, id?: string): Enclos | undefined => etat(m).enclos.find((e) => (id === undefined || e.id === id) && e.ouvert === undefined && regionDe(m.etat, e).ferme && placeAuSol(e, espece) >= n);
const prixDe = (espece: EspeceElevage, petit: boolean): number => (petit ? ELEVAGE[espece].prixPetit : undefined) ?? ELEVAGE[espece].prix;
const un = (espece: EspeceElevage): string => `${ELEVAGE[espece].feminin ? 'une' : 'un'} ${ELEVAGE[espece].nom}`;
function refusAchat(m: Monde, espece: EspeceElevage, n: number, id?: string, petit = false): string | null {
  if (petit && ELEVAGE[espece].prixPetit === undefined) return 'Il ne vend pas de petits de cette sorte.';
  if (!m.sim.elevage || !ELEVAGE[espece].allumee) return PAS_ACTIF;
  const f = ELEVAGE[espece];
  if (!etat(m).enclos.length) return 'Il te faut d’abord un enclos : une clôture fermée, avec un portail.';
  if (!accueil(m, espece, n, id)) return etat(m).enclos.every((e) => !regionDe(m.etat, e).ferme) ? 'Ta clôture est ouverte : répare-la d’abord.' : `Plus de place : il faut ${f.prairie} m² d’enclos par ${f.nom}.`;
  const v = marchandDe(m);
  if (v?.etal?.etape !== 'tenir') return 'Seul le marchand ambulant en vend : attends son passage.';
  if (resteEnCage(m, espece) < n) return resteEnCage(m, espece) ? `Il n’en a plus que ${resteEnCage(m, espece)}.` : 'Il n’en a plus aujourd’hui.';
  if (!entend(m, v, ID_JOUEUR)) return 'Approche-toi du marchand.';
  const manque = Math.ceil(prixDe(espece, petit) * n - m.sim.pieces);
  return manque > 0 ? `Il te manque ${manque} pièce${s(manque)}.` : null;
}
/** Une poule, quatre oies, une vache : chez le marchand, livrées dans l'enclos. `petit` : un porcelet, à élever. */
export const acheterVolaille = (recu: EtatJeu, espece: EspeceElevage, nombre = 1, enclosId?: string, petit = false): ResultatTache =>
  commander(recu, (m) => {
    const n = Math.max(1, Math.floor(nombre));
    const raison = refusAchat(m, espece, n, enclosId, petit);
    if (raison) return { raison };
    const e = accueil(m, espece, n, enclosId)!;
    const v = marchandDe(m)!;
    const prix = prixDe(espece, petit) * n;
    m.sim.pieces -= prix;
    remplacer(m.sim.personnes, { ...v, etal: { ...v.etal!, bourse: v.etal!.bourse + prix } });
    ecrire(m, { cages: { jour: Math.floor(m.jour), pris: { ...cagesDuJour(m), [espece]: (cagesDuJour(m)[espece] ?? 0) + n } } });
    const la = { ...e, troupes: ajouter(e.troupes, petit ? { espece, adultes: 0, petits: [{ nombre: n, depuis: m.sim.pas }], faim: 0, etat: 1 } : { espece, adultes: n, faim: 0, etat: 1 }) };
    changerEnclos(m, la);
    if (deLEtable({ espece })) return betailDehors(m, la) ? { avis: `${etable(m, la) ? 'Ton étable est pleine' : 'Pas encore d’étable'} : pour l’hiver, pose un râtelier à foin dans une pièce couverte qui touche l’enclos.` } : undefined;
    return dehors(m, la) ? { avis: `${lits(m, la) ? 'Ton poulailler est plein' : 'Elles dormiront dehors'} : bâtis-leur un poulailler, le renard rôde.` } : undefined;
  });
/** Au marchand, à moitié prix. */
export const vendreVolaille = (recu: EtatJeu, enclosId: string, espece: EspeceElevage): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, enclosId);
    if (!e || !e.troupes.some((t) => t.espece === espece && libres(e, t) > 0)) return { raison: 'Il n’y en a plus.' };
    const v = marchandDe(m);
    if (v?.etal?.etape !== 'tenir') return { raison: 'Seul le marchand ambulant en achète : attends son passage.' };
    if (!entend(m, v, ID_JOUEUR)) return { raison: 'Approche-toi du marchand.' };
    const prix = prixDeVente(espece);
    if (v.etal.bourse < prix) return { raison: `Il n’a que ${Math.floor(v.etal.bourse)} pièces dans sa bourse.` };
    m.sim.pieces += prix;
    remplacer(m.sim.personnes, { ...v, etal: { ...v.etal, bourse: v.etal.bourse - prix } });
    changerEnclos(m, { ...e, troupes: oter(e.troupes, espece, 1) });
    return undefined;
  });

/** Une bête de plus, ou de moins, à mener chez le boucher. Les volailles vont à la cuisine d'elles-mêmes, quand elles sont en trop. */
export const menerBoucher = (recu: EtatJeu, enclosId: string, espece: EspeceElevage, n: 1 | -1 = 1): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, enclosId);
    const t = e && e.troupes.find((x) => x.espece === espece);
    if (!e || !t || !deLEtable(t)) return { raison: 'Il n’y en a plus.' };
    const la = e.abattre?.[espece] ?? 0;
    if (n > 0 && libres(e, t) <= 0) return { raison: la ? 'Elles attendent déjà toutes le boucher.' : 'Les petits sont trop jeunes : attends qu’ils soient grands.' };
    if (n < 0 && !la) return { raison: 'Aucune n’attend le boucher.' };
    const { abattre: _abattre, decoupe, ...reste } = e;
    const file = Object.fromEntries(Object.entries({ ...e.abattre, [espece]: la + n }).filter(([, k]) => k > 0));
    changerEnclos(m, { ...reste, ...(Object.keys(file).length && { abattre: file, ...(decoupe !== undefined && { decoupe }) }) });
    return undefined;
  });
/** « Fumer ce champ » : avant chaque récolte, tant qu'on ne dit pas le contraire. */
export const fumerChamp = (recu: EtatJeu, parcelleId: string, oui: boolean): ResultatTache =>
  commander(recu, (m) => {
    const p = m.sim.elevage && m.sim.parcelles.find((x) => x.id === parcelleId);
    if (!p) return { raison: 'Ce champ n’est plus là.' };
    if (oui && !etat(m).enclos.some((e) => e.fumier !== undefined && Math.hypot(e.x - p.x, e.y - p.y) <= FUMIER.loin)) return { raison: 'Le fumier vient des troupeaux : il t’en faut un pas trop loin de ce champ.' };
    const { fumer: _fumer, epandu: _epandu, ...reste } = p;
    remplacer(m.sim.parcelles, oui ? { ...reste, fumer: true } : reste);
    if (!oui) return undefined;
    const la = Math.floor(Math.max(0, ...etat(m).enclos.map((e) => e.fumier ?? 0)));
    return p.fume || la >= charges(p) ? undefined : { avis: `Il faut ${charges(p)} charge${s(charges(p))} de fumier, et il y en a ${la} : on s’y mettra quand le tas sera assez gros.` };
  });

// ───────────── Prévenir ─────────────

/** Le grain et le foin qu'il faudra jusqu'au printemps, et ce que l'on en a à portée des bêtes. */
export interface Hivernage { ressource: 'ble' | 'fourrage'; voulu: number; la: number }
function hivernage(m: Monde, e: Enclos, r: Region): Hivernage[] {
  const jours = JOURS_ANNEE - Math.max(SAISONS_AVANT_HIVER, m.jour % JOURS_ANNEE);
  const ou = garnitures(m, r, new Set(), auDela(r, e));
  const la = (x: IdRessource): number => ou.reduce((n, q) => n + quantite(q.contenu, x), 0);
  const besoin = (f: (t: Troupe) => number): number => e.troupes.reduce((n, t) => n + f(t) * tetes(t), 0) * jours;
  const grain = besoin((t) => (ELEVAGE[t.espece].herbe ? 0 : ELEVAGE[t.espece].grain));
  // Un troupeau : la table compte aussi l'automne qui finit maigre.
  const foin = besoin((t) => (deLEtable(t) ? ELEVAGE[t.espece].hiver / (JOURS_ANNEE - SAISONS_AVANT_HIVER) : ELEVAGE[t.espece].herbe));
  return [...(grain ? [{ ressource: 'ble' as const, voulu: grain, la: la('ble') }] : []), ...(foin ? [{ ressource: 'fourrage' as const, voulu: foin, la: la('fourrage') + la('paille') * SOINS.paille }] : [])];
}
const SAISONS_AVANT_HIVER = JOURS_ANNEE - 10;
const enListe = (l: readonly string[]): string => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const direNouvelle = (e: Enclos): string => {
  const { quoi, espece, nombre, aussi = [] } = e.nouvelle!;
  const l = [{ espece, nombre }, ...aussi];
  const n = l.reduce((k, x) => k + x.nombre, 0);
  const f = ELEVAGE[espece];
  const betes = enListe(l.map((x) => nommerBetes(x.espece, x.nombre)));
  const elles = l.every((x) => ELEVAGE[x.espece].feminin) ? 'e' : '';
  switch (quoi) {
    case 'naissance': return `${majuscule(enListe(l.map((x) => `${(EN_LETTRES[x.nombre] ?? String(x.nombre)).toLowerCase()} ${x.nombre > 1 ? ELEVAGE[x.espece].petits : ELEVAGE[x.espece].petit}`)))} ${n > 1 ? 'sont nés' : 'est né'}.`;
    case 'renard': return `Le renard a pris une ${f.nom} qui dormait dehors. Un poulailler ou un chien l’aurait gardée.`;
    case 'vente': return `${betes} en trop ${n > 1 ? 'ont été vendu' : 'a été vendu'}${elles}${s(n)} au marchand.`;
    case 'marmite': return deLEtable({ espece }) ? `${majuscule(un(espece))} est chez le boucher : la viande, la peau et le suif t’attendent près de l’enclos.` : `${e.surplus === 'cuisine' ? '' : 'Avant l’hiver, '}${betes} en trop ${n > 1 ? 'sont parties' : 'est partie'} pour la cuisine.`;
  }
};
/** « 2 jeunes béliers et 1 vieille brebis » : les jeunes mâles partent d'abord, les plus vieilles ensuite. */
function direPartantes(e: Enclos, d: Depart): string {
  return enListe(e.troupes.flatMap((t) => {
    const n = d.betes[t.espece] ?? 0;
    const mots = PARTANTES[t.espece];
    const jeunes = Math.min(n, jeunesMales(e, t));
    return !n ? [] : !mots ? [nommerBetes(t.espece, n)] : [[jeunes, mots.jeune] as const, [n - jeunes, mots.vieille] as const].flatMap(([k, [un, des]]) => (k ? [`${k} ${k > 1 ? des : un}`] : []));
  }));
}
/** « Demain, 2 jeunes béliers en trop partent avec le marchand, pour 40 pièces. » */
function direDepart(m: Monde, e: Enclos, d: Depart): string {
  const l = Object.entries(d.betes) as [EspeceElevage, number][];
  const n = l.reduce((k, [, x]) => k + x, 0);
  const ou = d.quoi === 'vente' ? `avec le marchand, pour ${l.reduce((k, [x, q]) => k + prixDeVente(x) * q, 0)} pièces` : l.every(([espece]) => deLEtable({ espece })) ? 'chez le boucher' : 'pour la cuisine';
  return `${d.jour > Math.floor(m.jour) ? 'Demain' : 'Aujourd’hui'}, ${direPartantes(e, d)} en trop ${n > 1 ? 'partent' : 'part'} ${ou}.`;
}
const nomDeLEnclos = (m: Monde, e: Enclos): string => leLieu(m.etat, `enclos/${e.id}`);
/** « Tes poules », « Tes bêtes ». */
const tesBetes = (l: readonly Troupe[]): string => (l.length === 1 ? (l[0]!.adultes + petitsDe(l[0]!) > 1 ? `Tes ${ELEVAGE[l[0]!.espece].noms}` : `Ton ${ELEVAGE[l[0]!.espece].nom}`.replace(/^Ton (poule|vache|chèvre)/, 'Ta $1')) : 'Tes bêtes');
/** Peut-on y entrer ? La clôture ouverte, oui. */
const accessible = (r: Region): boolean => !r.ferme || r.portail;
/** « Tes bêtes » : au féminin, comme les poules. */
const feminin = (l: readonly Troupe[]): boolean => l.length > 1 || ELEVAGE[l[0]!.espece].feminin;
const pluriel = (l: readonly Troupe[]): boolean => l.length > 1 || tetes(l[0]!) > 1;

/** Tôt, et avec la cause : la clôture ouverte, le renard qui rôde, la faim, le froid, la maladie, l'hiver qui vient ; et ce qui est à ramasser. */
export function alertesElevage(m: Monde): Alerte[] {
  const ABRI = { etable: 'une étable : un râtelier à foin dans une pièce couverte qui touche l’enclos', poulailler: 'un poulailler' } as const;
  const res: Alerte[] = [];
  for (const e of etat(m).enclos) {
    const ou = { x: e.x, y: e.y };
    const r = regionDe(m.etat, e);
    const alerter = (id: string, niveau: Alerte['niveau'], phrase: string): void => void res.push({ id: `${id}:${e.id}`, niveau, phrase, ou });
    if (e.nouvelle && m.sim.pas - e.nouvelle.pas < NOUVELLE * 60) alerter(`betes_${e.nouvelle.quoi}`, e.nouvelle.quoi === 'renard' ? 'attention' : 'info', direNouvelle(e));
    if (!tetesDe(e)) continue;
    if (e.depart) alerter(`betes_depart:${e.depart.jour}`, 'attention', direDepart(m, e, e.depart));
    if (!r.ferme) alerter('enclos_ouvert', 'attention', `La clôture de ${nomDeLEnclos(m, e)} est ouverte : ${lits(m, e) || etable(m, e) ? 'les bêtes restent près de leur abri' : 'les bêtes restent là, sans s’éloigner'}, et on peut toujours les nourrir. Répare-la : on n’y achète rien, et il n’y naît rien, tant qu’elle est ouverte.`);
    if (!accessible(r)) alerter('enclos_sans_portail', 'attention', `Plus personne ne peut entrer dans ${nomDeLEnclos(m, e)} pour soigner les bêtes : pose un portail dans la clôture.`);
    const traces = tracesDuRenard(m, e);
    if (traces !== null) {
      const oies = e.troupes.some((t) => t.espece === 'oie');
      alerter('renard', 'attention', `${oies ? 'Les oies crient la nuit : un renard rôde' : 'Des traces de renard autour de l’enclos'}. ${volaillesDehors(m, e)} volaille${s(volaillesDehors(m, e))} ${volaillesDehors(m, e) > 1 ? 'dorment' : 'dort'} dehors : il faut un poulailler${lits(m, e) ? ' de plus' : ''}, ou un chien, avant ${traces <= 1 ? 'cette nuit' : `${Math.ceil(traces)} nuits`}.`);
    }
    const malades = e.troupes.filter((t) => t.malade !== undefined);
    const affamees = e.troupes.filter((t) => t.malade === undefined && t.faim > 0.6);
    const faibles = e.troupes.filter((t) => t.malade === undefined && t.etat < SOINS_ELEVAGE.las);
    const de = (l: readonly Troupe[]): string => (l.some((t) => !ELEVAGE[t.espece].herbe) ? 'du grain' : 'du foin');
    const gele = froideur(m) >= FROIDEUR_FEU && dehors(m, e) > 0;
    const abri = betailDehors(m, e) ? 'etable' as const : 'poulailler' as const;
    /** Ce qu'il leur faut, de la cause la plus pressante à la moindre ; une fois nourries et logées, elles se remettent seules. */
    const remede = (l: readonly Troupe[]): string => {
      const [n, leur] = [pluriel(l), pluriel(l) ? 'leur' : 'lui'];
      const sansToit = (l.some(deLEtable) && betailDehors(m, e)) || (l.some((t) => !deLEtable(t)) && volaillesDehors(m, e));
      const toit = `il ${leur} faut ${ABRI[l.some(deLEtable) && betailDehors(m, e) ? 'etable' : 'poulailler']}`;
      const faim = Math.max(...l.map((t) => t.faim));
      if (faim > 0.6) return `mets ${de(l.filter((t) => t.faim > 0.6))} à moins de ${ENCLOS.longe} m de l’enclos`;
      if (sansToit && gele) return toit;
      if (faim > 0.3) return `l’herbe ne ${leur} suffit pas, mets ${de(l.filter((t) => t.faim > 0.3))} à moins de ${ENCLOS.longe} m de l’enclos`;
      return sansToit && m.climat.saison === 'hiver' ? toit : `${feminin(l) ? 'elle' : 'il'}${n ? 's se remettent' : ' se remet'}`;
    };
    if (malades.length) alerter('betes_malades', 'attention', `${tesBetes(malades)} ${pluriel(malades) ? 'sont malades et ne donnent' : 'est malade et ne donne'} plus rien : ${remede(malades)}. Quatre jours de soins suffisent.`);
    else if (affamees.length) alerter('betes_faim', 'attention', `${tesBetes(affamees)} ${pluriel(affamees) ? 'ont' : 'a'} faim : porte ${de(affamees)} dans une mangeoire, ou garde-le à moins de ${ENCLOS.longe} m de l’enclos.`);
    else if (faibles.length) alerter('betes_faibles', 'attention', `${tesBetes(faibles)} ${pluriel(faibles) ? 'sont' : 'est'} affaibli${feminin(faibles) ? 'e' : ''}${pluriel(faibles) ? 's et donnent' : ' et donne'} moins : ${remede(faibles)}.`);
    else if (gele) alerter('betes_froid', 'info', `${dehors(m, e)} bête${s(dehors(m, e))} ${dehors(m, e) > 1 ? 'dorment' : 'dort'} dehors par grand froid : ${abri === 'etable' ? `il leur faut ${etable(m, e) ? 'une étable plus grande' : ABRI.etable}` : `bâtis un poulailler${lits(m, e) ? ' de plus' : ''}`}.`);
    // Avant les froids : on a encore le temps de bâtir.
    const automne = m.climat.saison === 'automne' && betailDehors(m, e);
    if (automne) alerter('betes_etable', 'info', `Avant l’hiver, ${betailDehors(m, e)} bête${s(betailDehors(m, e))} ${betailDehors(m, e) > 1 ? 'n’ont' : 'n’a'} pas de place à l’étable : il faut ${etable(m, e) ? `${Math.ceil(-auLarge(m, e))} m² de plus` : ABRI.etable}.`);
    const laine = aTondre(m, e);
    if (accessible(r) && laine && !e.tonte && !suivi(m, e)) alerter('laine', 'info', `Laine à tondre : ${nommerBetes(laine.espece, laine.adultes)}, ${quantiteEnClair('laine', Math.round(laine.adultes * ELEVAGE[laine.espece].parAn!.quantite * rendement(laine)))}. Touche l’enclos.`);
    const lait = quantite(e.attente, 'lait');
    if (accessible(r) && lait >= 1 && !suivi(m, e)) alerter('lait', 'info', `${quantiteEnClair('lait', Math.floor(lait))} à traire : touche l’enclos, ou engage un éleveur.`);
    const jour = m.jour % JOURS_ANNEE;
    if (jour >= AVANT_HIVER && jour < SAISONS_AVANT_HIVER) {
      const manque = hivernage(m, e, r).find((h) => h.la < h.voulu - 0.5);
      if (manque) alerter('betes_hiver', 'info', `Pour l’hiver, ${nomDeLEnclos(m, e)} demande ${quantiteEnClair(manque.ressource, Math.ceil(manque.voulu))} à moins de ${ENCLOS.longe} m : il y en a ${Math.floor(manque.la)}.${manque.ressource === 'fourrage' ? ' Fauche un pré.' : ''}`);
    }
    const oeufs = Math.floor(quantite(e.attente, 'oeufs') + PETIT);
    if (accessible(r) && oeufs >= Math.max(SOINS_ELEVAGE.attente.min, adultesDe(e))) alerter('oeufs', 'info', `${oeufs} œufs attendent dans les nids : touche l’enclos pour les ramasser.`);
  }
  for (const p of etat(m).pres) {
    const ou = { x: p.x, y: p.y };
    if (aFaucher(m, p) && !p.fait && m.climat.saison === 'automne') res.push({ id: `foin_haut:${p.id}`, niveau: 'info', phrase: `Ton pré est haut : il donnera ${quantiteEnClair('fourrage', Math.floor(recolteDuPre(p)))} si on le fauche avant l’hiver.`, ou });
  }
  res.push(...alertesRuches(m));
  return res;
}

// ───────────── Lire ─────────────

export interface VueTroupe {
  espece: EspeceElevage;
  nom: string;
  adultes: number;
  petits: number;
  /** « 6 poules et 2 poussins ». */
  dit: string;
  /** Jours avant que les petits soient grands. */
  grands?: number;
  /** 0..1, 1 au mieux. */
  ventre: number;
  forme: number;
  malade?: number;
  /** Ce qu'elles donnent aujourd'hui, par jour. */
  parJour?: { ressource: IdRessource; quantite: number };
  /** Bêtes que le boucher attend. */
  abattre?: number;
  /** Combien de grandes on en garde ; absent : autant qu'il y a de place. Et combien dépassent, qui partiront ou non. */
  garder?: number;
  enTrop: number;
  /** Laine : « à tondre », ou déjà prise cette année. */
  laine?: 'a_tondre' | 'tondue';
  /** Ce qu'elles donneront à la prochaine saison de la mue ou de la tonte. */
  parAn?: { ressource: IdRessource; quantite: number; saison: Saison };
  phrase: string;
}
export interface VueEnclos {
  id: string;
  nom: string;
  x: number;
  y: number;
  surface: number;
  ferme: boolean;
  /** On peut y entrer : il a un portail, ou sa clôture est ouverte. */
  acces: boolean;
  /** Mètres carrés pris, et ce qui tiendrait encore. */
  pris: number;
  places: Readonly<Partial<Record<EspeceElevage, number>>>;
  tetes: number;
  /** Places dans les poulaillers. */
  lits: number;
  dehors: number;
  /** Têtes de moutons, chèvres, cochons et vaches, et celles qui n'ont pas de place à l'étable. */
  betail: number;
  betailDehors: number;
  /** Mètres carrés d'étable, et ce qui y reste de libre ; `maisons` : celles qui en ont une. */
  etable: { surface: number; libre: number; maisons: readonly string[] };
  /** Travaux des troupeaux, à donner par leur clé. */
  tonte?: { cle: string; nombre: number; laine: number; part: number };
  boucherie?: { cle: string; nombre: number };
  /** Charges de fumier au tas. */
  fumier: number;
  poulaillers: readonly string[];
  mangeoires: readonly string[];
  /** 0..1 : l'herbe debout. */
  herbe: number;
  troupes: readonly VueTroupe[];
  /** À ramasser, en unités entières pour les œufs. */
  aRamasser: readonly { ressource: IdRessource; quantite: number }[];
  hiver: readonly Hivernage[];
  surplus: Surplus;
  /** Toutes sortes ensemble. */
  enTrop: number;
  /** Ce qui part demain, ou aujourd'hui, prêt à lire. */
  depart?: string;
  tousLesJours: boolean;
  /** Clé du travail à donner (`ordonner`, `reprendre`) ; absente : rien à y faire aujourd'hui. */
  cle?: string;
  heures: number;
  /** Heures depuis les derniers soins. */
  soigne?: number;
  renard?: number;
  chien: boolean;
}
export interface VuePre {
  id: string;
  x: number;
  y: number;
  cases: readonly Vec[];
  phase: Pre['phase'] | 'haut' | 'fauche';
  /** 0..1 : la hauteur, le séchage, ou le travail en cours. */
  avancement: number;
  herbe: number;
  bottes: number;
  coupes: number;
  /** Jours avant de faucher ou de rentrer. */
  jours?: number;
  priorite: Priorite;
  phrase: string;
  cle?: string;
}
export interface OffreVolaille { espece: EspeceElevage; petit?: true; nom: string; prix: number; reste: number; possible: boolean; raison?: string; dit: string }
export interface VueElevage { enclos: readonly VueEnclos[]; pres: readonly VuePre[]; offres: readonly OffreVolaille[] }

function vueTroupe(m: Monde, t: Troupe, a: { tondre: boolean; abattre: number; garder: number | undefined; enTrop: number }): VueTroupe {
  const f = ELEVAGE[t.espece];
  const n = petitsDe(t);
  const [adultes, petits] = [t.adultes ? nommerBetes(t.espece, t.adultes) : '', n ? nommerBetes(t.espece, n, true) : ''];
  const parJour = f.parJour && t.adultes * f.parJour.quantite[m.climat.saison] * rendement(t) * (t.faim > 0.3 ? SOINS_ELEVAGE.picore : 1);
  const seule = t.adultes + n === 1;
  const [elles, e] = f.feminin ? [seule ? 'elle' : 'elles', 'e'] : [seule ? 'il' : 'ils', ''];
  const s1 = seule ? '' : 's';
  const verbe = (un: string, des: string): string => (seule ? un : des);
  const rien = t.espece === 'cochon' ? verbe('ne grossit plus', 'ne grossissent plus') : verbe('ne donne plus rien', 'ne donnent plus rien');
  const moitie = t.espece === 'cochon' ? verbe('maigrit', 'maigrissent') : verbe('donne la moitié', 'donnent la moitié');
  const phrase = t.malade !== undefined ? `Malade${s1} : ${elles} ${rien}.` : t.faim > 0.6 ? `${majuscule(elles)} ${verbe('a', 'ont')} faim.` : t.etat < SOINS_ELEVAGE.las ? `Affaibli${e}${s1} : ${elles} ${moitie}.` : t.faim > 0.3 ? (deLEtable(t) ? `L’herbe ne suffit pas : il ${verbe('lui', 'leur')} faut du foin.` : `Sans grain, ${elles} ${verbe('picore et donne', 'picorent et donnent')} la moitié.`) : 'En pleine forme.';
  const laine = f.parAn?.heures && t.adultes ? (t.mue === m.climat.annee ? 'tondue' as const : a.tondre ? 'a_tondre' as const : undefined) : undefined;
  return {
    espece: t.espece, nom: majuscule(f.noms), adultes: t.adultes, petits: n, dit: [adultes, petits].filter(Boolean).join(' et '), ...(n && { grands: Math.max(1, Math.ceil(f.naissance.jours - (m.sim.pas - t.petits![0]!.depuis) / MINUTES_JOUR)) }),
    ventre: 1 - t.faim, forme: t.etat, ...(t.malade !== undefined && { malade: Math.min(1, t.malade / SOINS_ELEVAGE.guerison) }), ...(f.parJour && parJour! > 0.01 && { parJour: { ressource: f.parJour.ressource, quantite: parJour! } }),
    ...(f.parAn && { parAn: { ressource: f.parAn.ressource, quantite: t.adultes * f.parAn.quantite, saison: f.parAn.saison } }), ...(laine && { laine }), ...(a.abattre && { abattre: a.abattre }), ...(a.garder !== undefined && { garder: a.garder }), enTrop: a.enTrop, phrase,
  };
}
function vueEnclos(m: Monde, e: Enclos): VueEnclos {
  const r = regionDe(m.etat, e);
  const [p, g] = [objetsDeLEnclos(m.etat, e, POULAILLER.type), objetsDeLEnclos(m.etat, e, MANGEOIRE.type)];
  const cle = `${CLE}soin/${e.id}`;
  const traces = tetesDe(e) ? tracesDuRenard(m, e) : null;
  const laine = aTondre(m, e);
  const maisons = etablesDe(m.etat, e.id, etat(m).enclos);
  return {
    id: e.id, nom: nomDuLieu(m.etat, `enclos/${e.id}`), x: e.x, y: e.y, surface: e.surface, ferme: r.ferme, acces: accessible(r), pris: Math.ceil(pris(e) - PETIT), places: Object.fromEntries([...VOLAILLES, ...BETAIL].map((x) => [x, placeAuSol(e, x)])),
    tetes: tetesDe(e), lits: p.length * POULAILLER.places, dehors: volaillesDehors(m, e), betail: betailDe(e), betailDehors: betailDehors(m, e), etable: { surface: Math.floor(etable(m, e) + PETIT), libre: Math.max(0, Math.floor(auLarge(m, e) + PETIT)), maisons: [...new Set(maisons.map((x) => x.maisonId))] },
    ...(laine && { tonte: { cle: `${CLE}tonte/${e.id}`, nombre: laine.adultes, laine: Math.round(laine.adultes * ELEVAGE[laine.espece].parAn!.quantite * rendement(laine)), part: Math.min(1, (e.tonte ?? 0) / (laine.adultes * ELEVAGE[laine.espece].parAn!.heures!)) } }),
    ...(premiere(e) && { boucherie: { cle: `${CLE}boucherie/${e.id}`, nombre: aAbattre(e) } }), fumier: Math.floor((e.fumier ?? 0) + PETIT), poulaillers: p.map((x) => x.id), mangeoires: [...g.map((x) => x.id), ...maisons.flatMap((x) => x.rateliers)], herbe: Math.min(1, e.pature / Math.max(PETIT, e.surface * PATURE.plein)),
    troupes: e.troupes.map((t) => vueTroupe(m, t, { tondre: t === laine, abattre: e.abattre?.[t.espece] ?? 0, garder: e.gardes?.[t.espece], enTrop: enTrop(e, t) })), aRamasser: aRamasser(e).map(([ressource, q]) => ({ ressource, quantite: q })), hiver: e.troupes.length ? hivernage(m, e, r) : [],
    surplus: e.surplus, enTrop: e.troupes.reduce((n, t) => n + enTrop(e, t), 0), ...(e.depart && { depart: direDepart(m, e, e.depart) }), tousLesJours: !!e.tousLesJours, ...(travailElevage(m, `soin/${e.id}`) && { cle }), heures: heuresDeSoins(e),
    ...(e.soigne !== undefined && { soigne: (m.sim.pas - e.soigne) / 60 }), ...(traces !== null && { renard: traces }), chien: chienPres(m, e),
  };
}
function vuePre(m: Monde, p: Pre): VuePre {
  const haut = aFaucher(m, p);
  const t = travailPre(m, p.id);
  const phase = haut ? (p.fait > 0 ? 'fauche' : 'haut') : p.phase;
  const reste = p.phase === 'seche' ? (PRE.secher - (m.sim.pas - p.depuis) / 60) / 24 : p.phase === 'pousse' && !haut && PRE.pousse[m.climat.saison] > 0 && !(p.coupes?.annee === m.climat.annee && p.coupes.nombre >= PRE.coupes) ? (1 - p.herbe) / PRE.pousse[m.climat.saison] : undefined;
  const jours = reste === undefined ? undefined : Math.max(1, Math.ceil(reste - PETIT));
  const pluie = m.sim.meteo ? pluieEnVue(m) : null;
  const quand = !pluie ? '' : pluie.dans <= 0 ? 'Il pleut' : pluie.jour === Math.floor(m.jour) ? 'Pluie aujourd’hui' : 'Pluie demain';
  // Ce que le ciel change au foin passe avant le reste.
  const ciel = p.phase !== 'pousse' && p.mouille ? 'Il a plu dessus : un tiers est perdu. Le reste sera bon.' : p.phase === 'sec' && pluie ? `${quand} : à rentrer sans attendre.` : p.phase === 'seche' && t ? `${quand} : rentre-le déjà, un peu vert.` : p.phase === 'seche' && pluie ? `${quand} : un tiers sera perdu s’il est encore à terre.` : phase === 'haut' && attendLeBeau(m, { genre: 'faucher_foin', fait: p.fait }) ? `${pluie ? quand : 'Le temps va se gâter d’ici deux jours'} : il attend pour faucher.` : null;
  const phrase = ciel ?? (phase === 'haut' ? 'L’herbe est haute : à faucher.' : phase === 'fauche' ? 'On le fauche.' : phase === 'seche' ? `Le foin sèche au soleil : encore ${jours} jour${s(jours!)}.` : phase === 'sec' ? 'Le foin est sec : à mettre en bottes.' : m.climat.saison === 'hiver' ? 'L’herbe attend le printemps.' : jours === undefined ? 'Deux coupes cette année : il se repose jusqu’au printemps.' : `L’herbe monte : à faucher dans ${jours} jour${s(jours)}.`);
  return {
    id: p.id, x: p.x, y: p.y, cases: p.cases, phase, avancement: p.phase === 'seche' ? Math.min(1, 1 - reste! / (PRE.secher / 24)) : t ? t.fait / t.heures : p.herbe, herbe: p.herbe, bottes: recolteDuPre(p.phase === 'seche' && !t ? { ...p, phase: 'sec' } : p), coupes: p.coupes?.annee === m.climat.annee ? p.coupes.nombre : 0,
    ...(jours !== undefined && { jours }), priorite: p.priorite, phrase, ...(t && { cle: t.cle }),
  };
}
/** L'élevage, pour l'écran et le moteur (`lireElevage`, `lectures.ts`). */
export function vueElevage(m: Monde): VueElevage | null {
  if (!m.sim.elevage) return null;
  return {
    enclos: etat(m).enclos.map((e) => vueEnclos(m, e)), pres: etat(m).pres.map((p) => vuePre(m, p)),
    offres: [...VOLAILLES, ...BETAIL].flatMap((espece) => (ELEVAGE[espece].prixPetit === undefined ? [false] : [false, true]).map((petit): OffreVolaille => {
      const f = ELEVAGE[espece];
      const raison = refusAchat(m, espece, 1, undefined, petit);
      return { espece, ...(petit && { petit: true as const }), nom: petit ? `Un ${f.petit}` : majuscule(un(espece)), prix: prixDe(espece, petit), reste: resteEnCage(m, espece), possible: !raison, ...(raison && { raison }), dit: petit ? `Grand dans ${f.naissance.jours} jours.` : DITS[espece] };
    })),
  };
}
const DITS: Readonly<Record<EspeceElevage, string>> = {
  poule: 'Pond à peu près un œuf tous les deux jours.', oie: 'Donne un sac de plumes chaque été, et crie quand le renard rôde.', mouton: 'Donne deux toisons de laine au printemps.',
  chevre: 'Donne un seau de lait tous les trois jours, sauf l’hiver.', cochon: 'Donne quatre quartiers de viande, du suif et une peau.', vache: 'Donne un seau de lait par jour, moins de la moitié l’hiver.',
};
/** Ce qui tiendrait dans un enclos de cette taille : « 20 poules, ou 16 oies » ; un pré plus grand, « 25 poules, ou 5 moutons, ou 1 vache ». */
export const direContenance = (surface: number): string => (surface < 2 * ELEVAGE.mouton.prairie ? VOLAILLES : (['poule', 'mouton', 'vache'] as const)).map((e) => { const n = Math.floor(surface / ELEVAGE[e].prairie); return n > 0 ? nommerBetes(e, n) : ''; }).filter(Boolean).join(', ou ');
/** Ce que valent les bêtes pour l'avoir : le prix qu'en donne le marchand, selon leur état. */
export const valeurElevage = (e: EtatElevage | undefined, selonEtat: (etat: number) => number): number => (e?.enclos ?? []).reduce((n, x) => n + x.troupes.reduce((k, t) => k + ELEVAGE[t.espece].prix * (t.adultes + petitsDe(t) / 2) * selonEtat(t.etat), 0), 0);
/** Ce qu'il reste à dire d'une matière que le pays sait maintenant donner. */
export const produit = (bilan: { readonly recolte: Contenu }, r: IdRessource): boolean => quantite(bilan.recolte, r) > PETIT;
export const nomDeRessource = (r: IdRessource): string => RESSOURCES[r].nom;
