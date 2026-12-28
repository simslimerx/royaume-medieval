import { JOURS_ANNEE, SAISONS, type Saison } from '../carte/contrat';
import { solEn } from '../carte/lecture';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { quantiteEnClair } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { type Case, carteDe, poseMonde } from '../modele';
import { rayonGenant } from '../modele/regles';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { estFait } from './bati';
import { type TriChamp, enRangs, milieuDe, trierChamp } from './champs';
import { type Region, candidat, dansLaRegion, objetsDeLEnclos, regionDe } from './clos';
import { marchandDe } from './commerce';
import type { Contenu, Priorite, Stock } from './contrat';
import { FROIDEUR_FEU } from './donnees/besoins';
import { SOINS } from './donnees/attelage';
import { ID_JOUEUR } from './donnees/depart';
import { AVANT_HIVER, CAGES, ELEVAGE, ENCLOS, type EspeceElevage, MANGEOIRE, NAISSANCES, NOUVELLE, PATURE, POULAILLER, PRE, RENARD, SOINS_ELEVAGE, SURNOMBRE, VOLAILLES } from './donnees/elevage';
import { TRAVAUX } from './donnees/travaux';
import { faitSec } from './eau';
import type { EtatElevage, Enclos, Pre, QuoiDeNeuf, Surplus, Troupe } from './elevage-etat';
import { MINUTES_JOUR, type Monde, changer, entrees, froideur, nouvelId, noter, quantite, remplacer } from './monde';
import { entend } from './ordres';
import { poserASol, prendre, stockDe } from './stocks';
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
 * « d:elevage/pre/<pré> ». Sans enclos ni pré, rien ici ne change quoi que ce soit au pays.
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
/** Mètres carrés pris : un petit compte pour moitié. */
const pris = (e: Enclos): number => e.troupes.reduce((n, t) => n + ELEVAGE[t.espece].prairie * (t.adultes + petitsDe(t) / 2), 0);
/** Combien de bêtes de plus tiennent dans l'enclos. */
const placeAuSol = (e: Enclos, espece: EspeceElevage): number => Math.max(0, Math.floor((e.surface - pris(e)) / ELEVAGE[espece].prairie + PETIT));
/** Places sous un toit. Les volailles ont le poulailler ; les autres bêtes auront l'étable. */
const lits = (m: Monde, e: Enclos): number => objetsDeLEnclos(m.etat, e, POULAILLER.type).length * POULAILLER.places;
const dehors = (m: Monde, e: Enclos): number => Math.max(0, tetesDe(e) - lits(m, e));
/** Ce que rend une bête, d'après son état : tout, la moitié, ou rien. */
const rendement = (t: Troupe): number => (t.malade !== undefined || t.etat < SOINS_ELEVAGE.malade ? 0 : t.etat < SOINS_ELEVAGE.las ? 0.5 : 1);
const suivi = (m: Monde, e: Enclos): boolean => e.soigne !== undefined && m.sim.pas - e.soigne <= SOINS_ELEVAGE.suivi * 60;
/** Saisons écoulées depuis le début de la partie. */
const rangDeSaison = (m: Monde): number => (m.climat.annee - 1) * 4 + SAISONS.indexOf(m.climat.saison);

// ───────────── Nourrir ─────────────

/** Distance d'un point à l'enclos ; 0 dedans. */
const loinDe = (r: Region, p: Vec): number => Math.hypot(Math.max(r.boite.x0 - p.x, 0, p.x - r.boite.x1), Math.max(r.boite.y0 - p.y, 0, p.y - r.boite.y1));
/** Les réserves et les tas où elles mangent : la mangeoire d'abord. Jamais le sac ni la caravane du départ. */
function garnitures(m: Monde, r: Region, mangeoires: ReadonlySet<string>): Stock[] {
  return m.sim.stocks.filter((x) => x.genre !== 'foyer' && !x.baluchon && !x.charrette && x.etage === undefined && x.objetId !== m.sim.caravane?.objetId && loinDe(r, x) <= ENCLOS.longe && (quantite(x.contenu, 'ble') > PETIT || quantite(x.contenu, 'fourrage') > PETIT || quantite(x.contenu, 'paille') > PETIT))
    .sort((a, b) => Number(mangeoires.has(b.id)) - Number(mangeoires.has(a.id)) || loinDe(r, a) - loinDe(r, b));
}
const mangeoiresDe = (m: Monde, e: Enclos): Set<string> => new Set(objetsDeLEnclos(m.etat, e, MANGEOIRE.type).map((x) => `k:${x.id}`));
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
function nourrir(m: Monde, t: Troupe, ou: readonly Stock[], pature: number): { part: number; picore: boolean; pature: number } {
  const f = ELEVAGE[t.espece];
  const n = (t.adultes + petitsDe(t) / 2) / 24;
  let part = 0;
  if (f.herbe) {
    const broute = Math.min(pature, n * f.herbe);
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
  if (!etat(m).enclos.length && !etat(m).pres.length) return;
  reunir(m);
  for (const { id } of etat(m).enclos) tenirEnclos(m, enclosDe(m, id)!);
  tenirPres(m);
}
/** Deux enclos dont on a ôté la clôture commune n'en font plus qu'un : le plus ancien garde tout. */
function reunir(m: Monde): void {
  const l = etat(m).enclos;
  for (let i = 1; i < l.length; i++) {
    const b = l[i]!;
    const a = l.slice(0, i).find((x) => { const r = regionDe(m.etat, x); return r.ferme && dansLaRegion(r, b); });
    if (!a) continue;
    let troupes = a.troupes;
    for (const t of b.troupes) troupes = ajouter(troupes, t);
    changerEnclos(m, { ...a, troupes, pature: a.pature + b.pature, attente: entrees(b.attente).reduce((c, [r, q]) => changer(c, r, q), a.attente) });
    ecrire(m, { enclos: etat(m).enclos.filter((x) => x.id !== b.id) });
    return reunir(m);
  }
}
function ajouter(l: readonly Troupe[], t: Troupe): readonly Troupe[] {
  const la = l.find((x) => x.espece === t.espece);
  if (!la) return [...l, t];
  const [n, k] = [tetes(la), tetes(t)];
  const moyenne = (a: number, b: number): number => (a * n + b * k) / Math.max(1, n + k);
  const petits = [...(la.petits ?? []), ...(t.petits ?? [])];
  return l.map((x) => (x === la ? { ...la, adultes: la.adultes + t.adultes, ...(petits.length && { petits }), faim: moyenne(la.faim, t.faim), etat: moyenne(la.etat, t.etat) } : x));
}
const debout = (m: Monde, surface: number): number => { const { parJour } = PATURE; return SAISONS.reduce((n, x) => n + m.climat.poids[x] * parJour[x], 0) * surface * (faitSec(m) ? PATURE.sec : 1) * (1 - m.climat.neige); };
function tenirEnclos(m: Monde, e0: Enclos): void {
  const r = regionDe(m.etat, e0);
  const { ouvert, ...ferme } = e0;
  let e: Enclos = r.ferme ? { ...ferme, surface: r.surface } : { ...ferme, ouvert: ouvert ?? m.sim.pas };
  let pature = Math.min(e.surface * PATURE.plein, m.climat.saison === 'hiver' ? Math.max(0, e.pature - (e.surface * PATURE.plein) / 72) : e.pature + debout(m, e.surface) / 24);
  if (!e.troupes.length) {
    if (pature !== e0.pature || e.surface !== e0.surface || e.ouvert !== e0.ouvert) changerEnclos(m, { ...e, pature });
    return;
  }
  const ou = garnitures(m, r, mangeoiresDe(m, e));
  const froid = froideur(m) >= FROIDEUR_FEU ? (froideur(m) * dehors(m, e)) / Math.max(1, tetesDe(e)) : 0;
  let { attente } = e;
  const troupes = e.troupes.map((t0): Troupe => {
    const repas = nourrir(m, t0, ou, pature);
    pature = repas.pature;
    let t = vivre(m, t0, repas, froid);
    t = grandir(m, t);
    const don = ELEVAGE[t.espece].parJour;
    if (don) {
      // Mal nourrie mais de quoi picorer : la moitié.
      const vaut = repas.part + (1 - repas.part) * (repas.picore ? SOINS_ELEVAGE.picore : 0);
      const parJour = t.adultes * SAISONS.reduce((n, x) => n + m.climat.poids[x] * don.quantite[x], 0) * rendement(t) * vaut;
      const plein = Math.max(SOINS_ELEVAGE.attente.min, t.adultes * Math.max(...Object.values(don.quantite)) * SOINS_ELEVAGE.attente.jours);
      const q = Math.min(parJour / 24, Math.max(0, plein - quantite(attente, don.ressource)));
      if (q > 1e-9) attente = changer(attente, don.ressource, q);
    }
    const an = ELEVAGE[t.espece].parAn;
    if (an && t.adultes && m.climat.saison === an.saison && m.climat.jourDeSaison >= 2 && t.mue !== m.climat.annee) {
      attente = changer(attente, an.ressource, t.adultes * an.quantite * Math.max(0.25, rendement(t)));
      t = { ...t, mue: m.climat.annee };
    }
    return t;
  });
  e = { ...e, troupes, attente, pature };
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
  return { ...reste, adultes: t.adultes + grands.reduce((n, p) => n + p.nombre, 0), ...(encore.length && { petits: encore }) };
}
/** Au printemps, un matin : une bête de plus pour deux, s'il y a de la place, à manger et un toit. */
function naitre(m: Monde, e: Enclos): Enclos {
  const [de, a] = NAISSANCES.jours;
  const { annee, jourDeSaison, saison } = m.climat;
  if (saison !== 'printemps' || jourDeSaison < de || jourDeSaison > a || Math.floor(m.heure) !== NAISSANCES.heure || e.ouvert !== undefined) return e;
  let ici = e;
  for (const t of e.troupes) {
    const f = ELEVAGE[t.espece];
    if (t.nees === annee || t.adultes < 2 || rendement(t) < 1) continue;
    const voulus = f.naissance.parCouple ? Math.floor(t.adultes / 2) * f.naissance.parCouple : Math.max(1, Math.floor(t.adultes / f.naissance.pour));
    const toit = f.abri === 'poulailler' ? lits(m, ici) - tetesDe(ici) : 0;
    const nombre = Math.min(voulus, 2 * placeAuSol(ici, t.espece), toit, ici.surplus === 'naissances' ? (ici.garder ?? Infinity) - tetesDe(ici) : Infinity);
    if (nombre <= 0) continue;
    ici = { ...ici, troupes: ici.troupes.map((x) => (x.espece === t.espece ? { ...x, nees: annee, petits: [...(x.petits ?? []), { nombre, depuis: m.sim.pas }] } : x)), nouvelle: { quoi: 'naissance', espece: t.espece, nombre, pas: m.sim.pas } };
  }
  return ici;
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
const exposees = (m: Monde, e: Enclos): number => (chienPres(m, e) ? 0 : Math.min(dehors(m, e), e.troupes.filter((t) => ELEVAGE[t.espece].abri === 'poulailler').reduce((n, t) => n + tetes(t), 0)));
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
const oter = (l: readonly Troupe[], espece: EspeceElevage, n: number): Troupe[] => l.map((t) => (t.espece === espece ? { ...t, adultes: Math.max(0, t.adultes - n) } : t)).filter((t) => tetes(t) > 0);

// ───────────── Les bêtes en trop ─────────────

/** Combien dépassent le nombre voulu, jamais les petits. */
const enTrop = (e: Enclos): number => (e.garder === undefined ? 0 : Math.min(adultesDe(e), Math.max(0, tetesDe(e) - e.garder)));
const prixDeVente = (espece: EspeceElevage): number => Math.floor(ELEVAGE[espece].prix * SURNOMBRE.part);
/** Celui qui s'occupe de l'enclos les vend au marchand quand il passe ; aux premiers froids, le reste va à la cuisine. Rien n'est demandé au joueur : c'est le réglage de l'enclos. */
function passerLeSurplus(m: Monde, e: Enclos): void {
  if (e.surplus !== 'eleveur' || !enTrop(e) || !suivi(m, e)) return;
  const v = marchandDe(m);
  let bourse = v?.etal?.etape === 'tenir' ? v.etal.bourse : 0;
  const hiver = m.climat.saison === 'hiver' && m.climat.jourDeSaison === SURNOMBRE.jourHiver && Math.floor(m.heure) === NAISSANCES.heure;
  let [ici, n, recu] = [e, 0, 0];
  let espece: EspeceElevage | null = null;
  while (enTrop(ici) > 0) {
    // La plus nombreuse d'abord.
    const t = [...ici.troupes].filter((x) => x.adultes > 0).sort((a, b) => b.adultes - a.adultes)[0]!;
    const prix = prixDeVente(t.espece);
    if (espece !== null && t.espece !== espece) break;
    if (!hiver && prix > bourse) break;
    if (!hiver) [bourse, recu] = [bourse - prix, recu + prix];
    [espece, n, ici] = [t.espece, n + 1, { ...ici, troupes: oter(ici.troupes, t.espece, 1) }];
  }
  if (!espece || !n) return;
  if (hiver) abattre(m, ici, espece, n);
  else {
    m.sim.pieces += recu;
    remplacer(m.sim.personnes, { ...v!, etal: { ...v!.etal!, bourse } });
  }
  dire(m, ici, hiver ? 'marmite' : 'vente', espece, n);
}
const dire = (m: Monde, e: Enclos, quoi: QuoiDeNeuf, espece: EspeceElevage, nombre: number): void => changerEnclos(m, { ...e, nouvelle: { quoi, espece, nombre, pas: m.sim.pas } });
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
  for (const p of etat(m).pres) {
    const { saison, annee } = m.climat;
    if (p.phase === 'seche') { if (m.sim.pas - p.depuis >= PRE.secher * 60) changerPre(m, { ...p, phase: 'sec', depuis: m.sim.pas }); continue; }
    if (p.phase === 'sec') continue;
    // L'hiver couche ce qu'on n'a pas coupé : au printemps, tout recommence.
    const pousse = SAISONS.reduce((n, x) => n + m.climat.poids[x] * PRE.pousse[x], 0) * (faitSec(m) ? PATURE.sec : 1);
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
export const recolteDuPre = (p: Pick<Pre, 'cases' | 'sol'>): number => p.cases.length * PRE.botte * p.sol;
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
/** Ce qui manque à une mangeoire, et où le prendre : jamais dans une autre mangeoire, et pas le dernier grain des gens. */
function garnir(m: Monde, objetId: string): Travail | null {
  const x = m.etat.exterieurs.find((o) => o.id === objetId);
  const mienne = x && stockDe(m, `k:${x.id}`);
  const e = x && etat(m).enclos.find((q) => dansLaRegion(regionDe(m.etat, q), x));
  if (!x || !mienne || !e?.troupes.length) return null;
  const voulus = (['ble', 'fourrage'] as const).filter((r) => e.troupes.some((t) => (r === 'ble' ? ELEVAGE[t.espece].grain > 0 && !ELEVAGE[t.espece].herbe : ELEVAGE[t.espece].herbe > 0 && e.pature < 1)) && quantite(mienne.contenu, r) < MANGEOIRE.reste);
  for (const r of voulus) {
    const autres = m.sim.stocks.filter((q) => q.genre !== 'foyer' && q.etage === undefined && !q.charrette && quantite(q.contenu, r) > 0.05 && m.etat.exterieurs.find((o) => o.id === q.objetId)?.type !== MANGEOIRE.type);
    if (autres.reduce((n, q) => n + quantite(q.contenu, r), 0) <= (r === 'ble' ? MANGEOIRE.auxGens : 0)) continue;
    const de = autres.sort((a, b) => Math.hypot(a.x - x.x, a.y - x.y) - Math.hypot(b.x - x.x, b.y - x.y)).find((q) => (m.sim.inaccessibles[q.id] ?? 0) <= m.sim.pas);
    if (de) return { cle: `${CLE}mangeoire/${objetId}`, genre: 'apporter_materiaux', priorite: 2, x: x.x, y: x.y, portee: rayonGenant(x) + 0.95, heures: 0, fait: 0, ensemble: 1, transport: { ressource: r, de: de.id, vers: mienne.id } };
  }
  return null;
}
function travailPre(m: Monde, id: string): Travail | null {
  const p = preDe(m, id);
  if (!p || !(p.phase === 'sec' || aFaucher(m, p))) return null;
  const genre = p.phase === 'sec' ? 'botteler' as const : 'faucher_foin' as const;
  const heures = p.cases.length * (genre === 'botteler' ? PRE.heures.botteler : PRE.heures.faucher);
  const c = p.cases[Math.min(p.cases.length - 1, Math.floor((p.fait / heures) * p.cases.length))]!;
  return { cle: `${CLE}pre/${id}`, genre, priorite: p.priorite, x: c.x + 0.5, y: c.y + 0.5, portee: 1, heures, fait: Math.min(heures, p.fait), ensemble: TRAVAUX[genre].ensemble };
}
/** Un travail de l'élevage, dans son état du moment ; null : il n'y a rien à y faire. */
export function travailElevage(m: Monde, reste: string): Travail | null {
  const [quoi, id] = idsDe(CLE + reste);
  if (quoi === 'pre') return travailPre(m, id);
  if (quoi === 'mangeoire') return garnir(m, id);
  const e = quoi === 'soin' ? enclosDe(m, id) : undefined;
  if (!e || !(e.troupes.length || aRamasser(e).length) || (!aSoigner(m, e) && !aRamasser(e).length && !e.fait)) return null;
  const heures = heuresDeSoins(e);
  return { cle: `${CLE}soin/${id}`, genre: 'soigner', priorite: 2, ...pres(m, e), heures, fait: Math.min(heures, e.fait ?? 0), ensemble: 1 };
}
/** Tous ceux du moment. Les soins, une fois par jour : ramasser encore ne se fait que sur ordre. */
export const travauxElevage = (m: Monde): Travail[] => [
  ...etat(m).enclos.flatMap((e) => [...(e.troupes.length && aSoigner(m, e) ? [travailElevage(m, `soin/${e.id}`)] : []), ...(e.troupes.length ? [...mangeoiresDe(m, e)].map((k) => garnir(m, k.slice(2))) : [])]),
  ...etat(m).pres.map((p) => travailPre(m, p.id)),
].flatMap((t) => t ?? []);
/** Le personnage du joueur ne soigne les bêtes que sur ordre, ou chaque jour si on le lui a dit. Le foin, lui, se fait comme un champ. */
export function dElevageSurOrdre(m: Monde, t: Pick<Travail, 'cle'>): boolean {
  if (!t.cle.startsWith(CLE)) return false;
  const [quoi, id] = idsDe(t.cle);
  if (quoi === 'pre') return false;
  const x = quoi === 'mangeoire' ? m.etat.exterieurs.find((o) => o.id === id) : undefined;
  const e = x ? etat(m).enclos.find((q) => dansLaRegion(regionDe(m.etat, q), x)) : enclosDe(m, id);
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
    changerPre(m, { ...p, phase: 'pousse', depuis: m.sim.pas, fait: 0 });
    noter(m, 'recolte', 'fourrage', q);
    poserASol(m, 'fourrage', q, p.x, p.y);
    return true;
  }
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
export const reglerEnclos = (recu: EtatJeu, id: string, choix: { garder?: number | null; surplus?: Surplus; tousLesJours?: boolean; nom?: string }): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, id);
    if (!e) return { raison: PARTI };
    const { garder, tousLesJours, nom, ...reste } = e;
    const g = choix.garder === undefined ? garder : choix.garder === null ? undefined : Math.max(1, Math.min(999, Math.floor(choix.garder)));
    const t = choix.nom === undefined ? nom : choix.nom.trim().slice(0, 40);
    changerEnclos(m, { ...reste, surplus: choix.surplus ?? e.surplus, ...(g !== undefined && { garder: g }), ...((choix.tousLesJours ?? tousLesJours) && { tousLesJours: true as const }), ...(t && { nom: t }) });
    return undefined;
  });
const cagesDuJour = (m: Monde): Readonly<Partial<Record<EspeceElevage, number>>> => (etat(m).cages?.jour === Math.floor(m.jour) ? etat(m).cages!.pris : {});
const resteEnCage = (m: Monde, espece: EspeceElevage): number => Math.max(0, (CAGES[espece] ?? 0) - (cagesDuJour(m)[espece] ?? 0));
/** L'enclos où elles iront : celui que l'on dit, sinon le premier fermé qui a la place. */
const accueil = (m: Monde, espece: EspeceElevage, n: number, id?: string): Enclos | undefined => etat(m).enclos.find((e) => (id === undefined || e.id === id) && e.ouvert === undefined && regionDe(m.etat, e).ferme && placeAuSol(e, espece) >= n);
function refusAchat(m: Monde, espece: EspeceElevage, n: number, id?: string): string | null {
  if (!m.sim.elevage || !ELEVAGE[espece].allumee) return PAS_ACTIF;
  const f = ELEVAGE[espece];
  if (!etat(m).enclos.length) return 'Il te faut d’abord un enclos : une clôture fermée, avec un portail.';
  if (!accueil(m, espece, n, id)) return etat(m).enclos.every((e) => !regionDe(m.etat, e).ferme) ? 'Ta clôture est ouverte : répare-la d’abord.' : `Plus de place : il faut ${f.prairie} m² d’enclos par ${f.nom}.`;
  const v = marchandDe(m);
  if (v?.etal?.etape !== 'tenir') return 'Seul le marchand ambulant en vend : attends son passage.';
  if (resteEnCage(m, espece) < n) return resteEnCage(m, espece) ? `Il n’en a plus que ${resteEnCage(m, espece)}.` : 'Il n’en a plus aujourd’hui.';
  if (!entend(m, v, ID_JOUEUR)) return 'Approche-toi du marchand.';
  const manque = Math.ceil(f.prix * n - m.sim.pieces);
  return manque > 0 ? `Il te manque ${manque} pièce${s(manque)}.` : null;
}
/** Une poule, quatre oies : chez le marchand, livrées dans l'enclos. */
export const acheterVolaille = (recu: EtatJeu, espece: EspeceElevage, nombre = 1, enclosId?: string): ResultatTache =>
  commander(recu, (m) => {
    const n = Math.max(1, Math.floor(nombre));
    const raison = refusAchat(m, espece, n, enclosId);
    if (raison) return { raison };
    const e = accueil(m, espece, n, enclosId)!;
    const v = marchandDe(m)!;
    m.sim.pieces -= ELEVAGE[espece].prix * n;
    remplacer(m.sim.personnes, { ...v, etal: { ...v.etal!, bourse: v.etal!.bourse + ELEVAGE[espece].prix * n } });
    ecrire(m, { cages: { jour: Math.floor(m.jour), pris: { ...cagesDuJour(m), [espece]: (cagesDuJour(m)[espece] ?? 0) + n } } });
    const la = { ...e, troupes: ajouter(e.troupes, { espece, adultes: n, faim: 0, etat: 1 }) };
    changerEnclos(m, la);
    return dehors(m, la) ? { avis: `${lits(m, la) ? 'Ton poulailler est plein' : 'Elles dormiront dehors'} : bâtis-leur un poulailler, le renard rôde.` } : undefined;
  });
/** Au marchand, à moitié prix. */
export const vendreVolaille = (recu: EtatJeu, enclosId: string, espece: EspeceElevage): ResultatTache =>
  commander(recu, (m) => {
    const e = m.sim.elevage && enclosDe(m, enclosId);
    if (!e || !e.troupes.some((t) => t.espece === espece && t.adultes > 0)) return { raison: 'Il n’y en a plus.' };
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

// ───────────── Prévenir ─────────────

/** Le grain et le foin qu'il faudra jusqu'au printemps, et ce que l'on en a à portée des bêtes. */
export interface Hivernage { ressource: 'ble' | 'fourrage'; voulu: number; la: number }
function hivernage(m: Monde, e: Enclos, r: Region): Hivernage[] {
  const jours = JOURS_ANNEE - Math.max(SAISONS_AVANT_HIVER, m.jour % JOURS_ANNEE);
  const ou = garnitures(m, r, new Set());
  const la = (x: IdRessource): number => ou.reduce((n, q) => n + quantite(q.contenu, x), 0);
  const besoin = (f: (t: Troupe) => number): number => e.troupes.reduce((n, t) => n + f(t) * tetes(t), 0) * jours;
  const grain = besoin((t) => (ELEVAGE[t.espece].herbe ? 0 : ELEVAGE[t.espece].grain));
  const foin = besoin((t) => ELEVAGE[t.espece].herbe);
  return [...(grain ? [{ ressource: 'ble' as const, voulu: grain, la: la('ble') }] : []), ...(foin ? [{ ressource: 'fourrage' as const, voulu: foin, la: la('fourrage') + la('paille') * SOINS.paille }] : [])];
}
const SAISONS_AVANT_HIVER = JOURS_ANNEE - 10;
const direNouvelle = (e: Enclos): string => {
  const { quoi, espece, nombre: n } = e.nouvelle!;
  const f = ELEVAGE[espece];
  switch (quoi) {
    case 'naissance': return `${EN_LETTRES[n] ?? n} ${n > 1 ? f.petits : f.petit} ${n > 1 ? 'sont nés' : 'est né'}.`;
    case 'renard': return `Le renard a pris une ${f.nom} qui dormait dehors. Un poulailler ou un chien l’aurait gardée.`;
    case 'vente': return `${nommerBetes(espece, n)} en trop ${n > 1 ? 'ont été vendues' : 'a été vendue'} au marchand.`;
    case 'marmite': return `Avant l’hiver, ${nommerBetes(espece, n)} en trop ${n > 1 ? 'sont parties' : 'est partie'} pour la cuisine : il reste ${e.garder} bêtes, comme tu l’as voulu.`;
  }
};
const nomDeLEnclos = (e: Enclos): string => e.nom ?? (e.troupes.length === 1 ? `l’enclos des ${ELEVAGE[e.troupes[0]!.espece].noms}` : 'l’enclos');
/** « Tes poules », « Tes bêtes ». */
const tesBetes = (l: readonly Troupe[]): string => (l.length === 1 ? (l[0]!.adultes + petitsDe(l[0]!) > 1 ? `Tes ${ELEVAGE[l[0]!.espece].noms}` : `Ton ${ELEVAGE[l[0]!.espece].nom}`.replace(/^Ton (poule|vache|chèvre)/, 'Ta $1')) : 'Tes bêtes');
const pluriel = (l: readonly Troupe[]): boolean => l.length > 1 || tetes(l[0]!) > 1;

/** Tôt, et avec la cause : la clôture ouverte, le renard qui rôde, la faim, le froid, la maladie, l'hiver qui vient ; et ce qui est à ramasser. */
export function alertesElevage(m: Monde): Alerte[] {
  const res: Alerte[] = [];
  for (const e of etat(m).enclos) {
    const ou = { x: e.x, y: e.y };
    const r = regionDe(m.etat, e);
    const alerter = (id: string, niveau: Alerte['niveau'], phrase: string): void => void res.push({ id: `${id}:${e.id}`, niveau, phrase, ou });
    if (e.nouvelle && m.sim.pas - e.nouvelle.pas < NOUVELLE * 60) alerter(`betes_${e.nouvelle.quoi}`, e.nouvelle.quoi === 'renard' ? 'attention' : 'info', direNouvelle(e));
    if (!tetesDe(e)) continue;
    if (!r.ferme) alerter('enclos_ouvert', 'attention', `La clôture de ${nomDeLEnclos(e)} est ouverte : ${lits(m, e) ? 'les bêtes restent près de leur abri' : 'les bêtes restent là, sans s’éloigner'}. Répare-la : on n’y achète rien, et il n’y naît rien, tant qu’elle est ouverte.`);
    const traces = tracesDuRenard(m, e);
    if (traces !== null) {
      const oies = e.troupes.some((t) => t.espece === 'oie');
      alerter('renard', 'attention', `${oies ? 'Les oies crient la nuit : un renard rôde' : 'Des traces de renard autour de l’enclos'}. ${dehors(m, e)} volaille${s(dehors(m, e))} ${dehors(m, e) > 1 ? 'dorment' : 'dort'} dehors : il faut un poulailler${lits(m, e) ? ' de plus' : ''}, ou un chien, avant ${traces <= 1 ? 'cette nuit' : `${Math.ceil(traces)} nuits`}.`);
    }
    const malades = e.troupes.filter((t) => t.malade !== undefined);
    const affamees = e.troupes.filter((t) => t.malade === undefined && t.faim > 0.6);
    const faibles = e.troupes.filter((t) => t.malade === undefined && t.etat < SOINS_ELEVAGE.las);
    const de = (l: readonly Troupe[]): string => (l.some((t) => !ELEVAGE[t.espece].herbe) ? 'du grain' : 'du foin');
    const gele = froideur(m) >= FROIDEUR_FEU && dehors(m, e) > 0;
    if (malades.length) alerter('betes_malades', 'attention', `${tesBetes(malades)} ${pluriel(malades) ? 'sont malades et ne donnent' : 'est malade et ne donne'} plus rien : ${malades.some((t) => t.faim > 0.6) ? `mets ${de(malades)} à moins de ${ENCLOS.longe} m de l’enclos` : 'il leur faut un poulailler'}. Quatre jours de soins suffisent.`);
    else if (affamees.length) alerter('betes_faim', 'attention', `${tesBetes(affamees)} ${pluriel(affamees) ? 'ont' : 'a'} faim : porte ${de(affamees)} dans une mangeoire, ou garde-le à moins de ${ENCLOS.longe} m de l’enclos.`);
    else if (faibles.length) alerter('betes_faibles', 'attention', `${tesBetes(faibles)} ${pluriel(faibles) ? 's’affaiblissent et donnent' : 's’affaiblit et donne'} moins : ${gele ? 'il fait trop froid dehors, bâtis un poulailler' : `il ${pluriel(faibles) ? 'leur' : 'lui'} faut ${de(faibles)}`}.`);
    else if (gele) alerter('betes_froid', 'info', `${dehors(m, e)} bête${s(dehors(m, e))} ${dehors(m, e) > 1 ? 'dorment' : 'dort'} dehors par grand froid : bâtis un poulailler${lits(m, e) ? ' de plus' : ''}.`);
    const jour = m.jour % JOURS_ANNEE;
    if (jour >= AVANT_HIVER && jour < SAISONS_AVANT_HIVER) {
      const manque = hivernage(m, e, r).find((h) => h.la < h.voulu - 0.5);
      if (manque) alerter('betes_hiver', 'info', `Pour l’hiver, ${nomDeLEnclos(e)} demande ${quantiteEnClair(manque.ressource, Math.ceil(manque.voulu))} à moins de ${ENCLOS.longe} m : il y en a ${Math.floor(manque.la)}.${manque.ressource === 'fourrage' ? ' Fauche un pré.' : ''}`);
    }
    const oeufs = Math.floor(quantite(e.attente, 'oeufs') + PETIT);
    if (oeufs >= Math.max(SOINS_ELEVAGE.attente.min, adultesDe(e))) alerter('oeufs', 'info', `${oeufs} œufs attendent dans les nids : touche l’enclos pour les ramasser.`);
  }
  for (const p of etat(m).pres) {
    const ou = { x: p.x, y: p.y };
    if (aFaucher(m, p) && !p.fait && m.climat.saison === 'automne') res.push({ id: `foin_haut:${p.id}`, niveau: 'info', phrase: `Ton pré est haut : il donnera ${quantiteEnClair('fourrage', Math.floor(recolteDuPre(p)))} si on le fauche avant l’hiver.`, ou });
  }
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
  /** Ce qu'elles donneront à la prochaine saison de la mue. */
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
  /** Mètres carrés pris, et ce qui tiendrait encore. */
  pris: number;
  places: Readonly<Partial<Record<EspeceElevage, number>>>;
  tetes: number;
  /** Places dans les poulaillers. */
  lits: number;
  dehors: number;
  poulaillers: readonly string[];
  mangeoires: readonly string[];
  /** 0..1 : l'herbe debout. */
  herbe: number;
  troupes: readonly VueTroupe[];
  /** À ramasser, en unités entières pour les œufs. */
  aRamasser: readonly { ressource: IdRessource; quantite: number }[];
  hiver: readonly Hivernage[];
  garder?: number;
  surplus: Surplus;
  enTrop: number;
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
export interface OffreVolaille { espece: EspeceElevage; nom: string; prix: number; reste: number; possible: boolean; raison?: string; dit: string }
export interface VueElevage { enclos: readonly VueEnclos[]; pres: readonly VuePre[]; offres: readonly OffreVolaille[] }

function vueTroupe(m: Monde, t: Troupe): VueTroupe {
  const f = ELEVAGE[t.espece];
  const n = petitsDe(t);
  const [adultes, petits] = [t.adultes ? nommerBetes(t.espece, t.adultes) : '', n ? nommerBetes(t.espece, n, true) : ''];
  const parJour = f.parJour && t.adultes * f.parJour.quantite[m.climat.saison] * rendement(t) * (t.faim > 0.3 ? SOINS_ELEVAGE.picore : 1);
  const phrase = t.malade !== undefined ? 'Malades : elles ne donnent plus rien.' : t.faim > 0.6 ? 'Elles ont faim.' : t.etat < SOINS_ELEVAGE.las ? 'Affaiblies : elles donnent la moitié.' : t.faim > 0.3 ? 'Sans grain, elles picorent et donnent la moitié.' : 'En pleine forme.';
  return {
    espece: t.espece, nom: majuscule(f.noms), adultes: t.adultes, petits: n, dit: [adultes, petits].filter(Boolean).join(' et '), ...(n && { grands: Math.max(1, Math.ceil(f.naissance.jours - (m.sim.pas - t.petits![0]!.depuis) / MINUTES_JOUR)) }),
    ventre: 1 - t.faim, forme: t.etat, ...(t.malade !== undefined && { malade: Math.min(1, t.malade / SOINS_ELEVAGE.guerison) }), ...(f.parJour && parJour! > 0.01 && { parJour: { ressource: f.parJour.ressource, quantite: parJour! } }),
    ...(f.parAn && { parAn: { ressource: f.parAn.ressource, quantite: t.adultes * f.parAn.quantite, saison: f.parAn.saison } }), phrase,
  };
}
function vueEnclos(m: Monde, e: Enclos): VueEnclos {
  const r = regionDe(m.etat, e);
  const [p, g] = [objetsDeLEnclos(m.etat, e, POULAILLER.type), objetsDeLEnclos(m.etat, e, MANGEOIRE.type)];
  const cle = `${CLE}soin/${e.id}`;
  const traces = tetesDe(e) ? tracesDuRenard(m, e) : null;
  return {
    id: e.id, nom: e.nom ?? (e.troupes.length ? majuscule(nomDeLEnclos(e).replace(/^l’/, '')) : 'Enclos'), x: e.x, y: e.y, surface: e.surface, ferme: r.ferme, pris: Math.ceil(pris(e) - PETIT), places: Object.fromEntries(VOLAILLES.map((x) => [x, placeAuSol(e, x)])),
    tetes: tetesDe(e), lits: p.length * POULAILLER.places, dehors: dehors(m, e), poulaillers: p.map((x) => x.id), mangeoires: g.map((x) => x.id), herbe: Math.min(1, e.pature / Math.max(PETIT, e.surface * PATURE.plein)),
    troupes: e.troupes.map((t) => vueTroupe(m, t)), aRamasser: aRamasser(e).map(([ressource, q]) => ({ ressource, quantite: q })), hiver: e.troupes.length ? hivernage(m, e, r) : [],
    ...(e.garder !== undefined && { garder: e.garder }), surplus: e.surplus, enTrop: enTrop(e), tousLesJours: !!e.tousLesJours, ...(travailElevage(m, `soin/${e.id}`) && { cle }), heures: heuresDeSoins(e),
    ...(e.soigne !== undefined && { soigne: (m.sim.pas - e.soigne) / 60 }), ...(traces !== null && { renard: traces }), chien: chienPres(m, e),
  };
}
function vuePre(m: Monde, p: Pre): VuePre {
  const haut = aFaucher(m, p);
  const t = travailPre(m, p.id);
  const phase = haut ? (p.fait > 0 ? 'fauche' : 'haut') : p.phase;
  const reste = p.phase === 'seche' ? (PRE.secher - (m.sim.pas - p.depuis) / 60) / 24 : p.phase === 'pousse' && !haut && PRE.pousse[m.climat.saison] > 0 && !(p.coupes?.annee === m.climat.annee && p.coupes.nombre >= PRE.coupes) ? (1 - p.herbe) / PRE.pousse[m.climat.saison] : undefined;
  const jours = reste === undefined ? undefined : Math.max(1, Math.ceil(reste - PETIT));
  const phrase = phase === 'haut' ? 'L’herbe est haute : à faucher.' : phase === 'fauche' ? 'On le fauche.' : phase === 'seche' ? `Le foin sèche au soleil : encore ${jours} jour${s(jours!)}.` : phase === 'sec' ? 'Le foin est sec : à mettre en bottes.' : m.climat.saison === 'hiver' ? 'L’herbe attend le printemps.' : jours === undefined ? 'Deux coupes cette année : il se repose jusqu’au printemps.' : `L’herbe monte : à faucher dans ${jours} jour${s(jours)}.`;
  return {
    id: p.id, x: p.x, y: p.y, cases: p.cases, phase, avancement: t ? t.fait / t.heures : p.phase === 'seche' ? 1 - reste! / (PRE.secher / 24) : p.herbe, herbe: p.herbe, bottes: recolteDuPre(p), coupes: p.coupes?.annee === m.climat.annee ? p.coupes.nombre : 0,
    ...(jours !== undefined && { jours }), priorite: p.priorite, phrase, ...(t && { cle: t.cle }),
  };
}
/** L'élevage, pour l'écran et le moteur (`lireElevage`, `lectures.ts`). */
export function vueElevage(m: Monde): VueElevage | null {
  if (!m.sim.elevage) return null;
  return {
    enclos: etat(m).enclos.map((e) => vueEnclos(m, e)), pres: etat(m).pres.map((p) => vuePre(m, p)),
    offres: VOLAILLES.map((espece): OffreVolaille => {
      const f = ELEVAGE[espece];
      const raison = refusAchat(m, espece, 1);
      return { espece, nom: `Une ${f.nom}`, prix: f.prix, reste: resteEnCage(m, espece), possible: !raison, ...(raison && { raison }), dit: espece === 'poule' ? 'Pond à peu près un œuf tous les deux jours.' : 'Donne un sac de plumes chaque été, et crie quand le renard rôde.' };
    }),
  };
}
/** Ce qui tiendrait dans un enclos de cette taille : « six poules, ou cinq oies ». */
export const direContenance = (surface: number): string => VOLAILLES.map((e) => { const n = Math.floor(surface / ELEVAGE[e].prairie); return n > 0 ? nommerBetes(e, n) : ''; }).filter(Boolean).join(', ou ');
/** Ce que valent les bêtes pour l'avoir : le prix qu'en donne le marchand, selon leur état. */
export const valeurElevage = (e: EtatElevage | undefined, selonEtat: (etat: number) => number): number => (e?.enclos ?? []).reduce((n, x) => n + x.troupes.reduce((k, t) => k + ELEVAGE[t.espece].prix * (t.adultes + petitsDe(t) / 2) * selonEtat(t.etat), 0), 0);
/** Ce qu'il reste à dire d'une matière que le pays sait maintenant donner. */
export const produit = (bilan: { readonly recolte: Contenu }, r: IdRessource): boolean => quantite(bilan.recolte, r) > PETIT;
export const nomDeRessource = (r: IdRessource): string => RESSOURCES[r].nom;
