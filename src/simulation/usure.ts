import { JOURS_ANNEE } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { type PlanMaison, contoursMonde } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import { parIdentifiant } from '../modele/index-spatial';
import { segmentsTrace } from '../modele/regles';
import { graineTexte, hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { estCouverte, estFait } from './bati';
import { planDe, tourDe } from './chantiers';
import type { Contenu, Degat, EtatToit, EtatUsure, FeuPris, Personne, Tache } from './contrat';
import type { Designation, Neuve } from './designation';
import { CAPACITE_PORTAGE } from './donnees/besoins';
import { AVEC_ARTICLE } from './donnees/ressources';
import { EAU } from './donnees/eau';
import { CLOTURES_USEES, ENTRETIEN, FEU_DE_TOIT, TEMPETE, TOITS_USES } from './donnees/usure';
import { meublesActifs } from './effets';
import { feuxDe, maisonOu } from './gens';
import { coutEn, grilleDe } from './grille';
import { MINUTES_JOUR, type Monde, entrees, nouvelId, retirer, vue } from './monde';
import { ouPrendre, prelever, recetteTenue } from './peche';
import { chargeDe, conteneursDe } from './stocks';
import { type ResultatTache, commander } from './taches';
import { eauLaPlusProche } from './terre';
import type { Lieu, Travail } from './travaux';
import { effetsDuTemps } from './meteo';
import type { EtatMaison } from './donnees/demeures';
import { poidsDeLaNeige } from './incidents-maison';
import { ensemble, mursAReparer, remettreANeuf, vieillirDe } from './vieillir';

/**
 * L'usure douce : un toit vieillit, une tempête rare arrache quelques bottes, et l'on répare. Rien n'est jamais détruit : ni maison, ni meuble,
 * ni récolte. Rien ne tourne tant que `simulation.usure` est absent (`activerUsure`).
 */

const PAS_ACTIF = 'Rien ne s’use encore ici.';
/** RÉGLAGE. À partir de là, les toits et les clôtures légères vieillissent, neufs aujourd'hui. L'état lui-même si c'est déjà fait. */
export const activerUsure = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.usure ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    m.sim.usure = { depuis: m.sim.pas, toits: [], clotures: [], degats: [] };
    recenser(m);
    return undefined;
  });

const DEFAUT = TOITS_USES['tuiles']!;
const ficheToit = (type: string): (typeof TOITS_USES)[string] => (Object.hasOwn(TOITS_USES, type) ? TOITS_USES[type]! : DEFAUT);
/** La couverture d'une maison, d'après son devis : matériau et mètres carrés. */
function couverture(etat: EtatJeu, id: string): { type: string; surface: number } | null {
  const h = parIdentifiant(etat.maisons).get(id);
  if (!h) return null;
  let r = couvertures.get(h);
  if (r === undefined) couvertures.set(h, (r = couvertureDuPlan(h)));
  return r;
}
const couvertures = new WeakMap<PlanMaison, { type: string; surface: number } | null>();
function couvertureDuPlan(h: PlanMaison): { type: string; surface: number } | null {
  let mieux: { type: string; surface: number } | null = null;
  for (const p of planDe(h).values()) {
    const [etape, poste, type] = p.cle.split('/');
    if (etape === 'toit' && poste === 'toit' && p.quantite > (mieux?.surface ?? 0)) mieux = { type: type!, surface: p.quantite };
  }
  return mieux;
}
/** Les toits et les clôtures d'aujourd'hui : les nouveaux sont neufs, ceux qui n'existent plus s'oublient. */
function recenser(m: Monde): void {
  const u = m.sim.usure!;
  const toits = m.etat.maisons.flatMap((h): EtatToit[] => {
    const c = estCouverte(m.etat, h) ? couverture(m.etat, h.id) : null;
    if (!c) return [];
    const pieces = h.pieces.map((p) => p.id);
    // Coupée ou réunie, une maison garde l'âge de son toit.
    const avant = u.toits.find((t) => t.id === h.id) ?? u.toits.find((t) => t.pieces.some((p) => pieces.includes(p)));
    if (!avant) return [{ id: h.id, pieces, type: c.type, etat: 1, trous: 0 }];
    const enTravaux = m.sim.chantiers.some((x) => x.id === h.id);
    const neuf = avant.type !== c.type && !enTravaux;
    if (avant.id === h.id && !neuf && avant.pieces.length === pieces.length && avant.pieces.every((p, i) => p === pieces[i])) return [avant];
    return [neuf ? { id: h.id, pieces, type: c.type, etat: 1, trous: 0 } : { ...avant, id: h.id, pieces }];
  });
  const clotures = m.etat.traces.filter((t) => CLOTURES_USEES.types.includes(t.type) && (m.etat.simulation?.ouvrages || estFait(m.etat, t.id))).map((t) => u.clotures.find((c) => c.id === t.id) ?? { id: t.id, etat: 1 });
  const degats = u.degats.filter((d) => (d.genre === 'epouvantail' ? m.etat.exterieurs.some((e) => e.id === d.objetId) : boutsLegers(m).some((b) => b.type === d.type && distance(b.a, b.b, milieu(d)) < 0.5)));
  const memes = <T>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
  if (!memes(toits, u.toits) || !memes(clotures, u.clotures) || !memes(degats, u.degats)) m.sim.usure = { ...u, toits, clotures, degats };
}
/** Une maison reprise après d'autres : son toit a l'âge qu'il a, pas celui d'un toit neuf. */
export function vieillirToit(m: Monde, maisonId: string, etat: number): void {
  if (!m.sim.usure) return;
  recenser(m);
  m.sim.usure = { ...m.sim.usure, toits: m.sim.usure.toits.map((t) => (t.id === maisonId ? { ...t, etat: Math.min(t.etat, etat) } : t)) };
}
const milieu = (d: Pick<Degat, 'a' | 'b'>): Vec => ({ x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 });
function distance(a: Vec, b: Vec, p: Vec): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}
/** Les bouts de clôture légère qui sont vraiment debout. */
function boutsLegers(m: Pick<Monde, 'etat' | 'sim'>): { type: string; a: Vec; b: Vec }[] {
  const o = m.sim.ouvrages;
  if (o) return o.bouts.flatMap((b) => (b.cle.startsWith('trace/') && CLOTURES_USEES.types.includes(b.cle.slice(6)) ? [{ type: b.cle.slice(6), a: b.a, b: b.b }] : []));
  return m.etat.traces.filter((t) => CLOTURES_USEES.types.includes(t.type) && estFait(m.etat, t.id)).flatMap((t) => segmentsTrace(t).map(([a, b]) => ({ type: t.type, a, b })));
}

// ───────────── Vieillir, et la tempête ─────────────

/** Les jours de tempête d'une année du pays (1 : la première, toujours calme), comptés depuis le début de la partie. */
export function tempetesDe(graine: number, annee: number): number[] {
  if (annee < 2) return [];
  const h = (k: number): number => hacher(graine, annee, k, 317);
  const n = h(0) < TEMPETE.aucune ? 0 : h(0) < TEMPETE.aucune + TEMPETE.une ? 1 : 2;
  return TEMPETE.jours.slice(0, n).map(([a, b], i) => (annee - 1) * JOURS_ANNEE + a + Math.floor(h(i + 1) * (b - a + 1))).sort((a, b) => a - b);
}
/** La tempête qui vient ou qui souffle : jour, et heures d'ici son début (négatives : elle est là). Null si rien n'est en vue. */
function prochaineTempete(m: Pick<Monde, 'etat' | 'sim' | 'jour'>): { jour: number; dans: number } | null {
  const u = m.sim.usure;
  if (!u || !m.etat.carte) return null;
  const annee = Math.floor(m.jour / JOURS_ANNEE) + 1;
  // On a toujours une journée pour s'y attendre, même en allumant le réglage la veille.
  const calme = m.jour - (m.sim.pas - u.depuis) / MINUTES_JOUR + 1;
  for (const jour of [annee, annee + 1].flatMap((a) => tempetesDe(m.etat.carte!.graine, a))) {
    const dans = (jour - m.jour) * 24 + TEMPETE.debut;
    if (dans > -TEMPETE.duree && jour + TEMPETE.debut / 24 >= calme) return { jour, dans };
  }
  return null;
}
function souffler(m: Monde, jour: number): void {
  const graine = m.etat.carte!.graine;
  const tirage = (id: string, k: number): number => hacher(graine, jour, graineTexte(id), k);
  const u = m.sim.usure!;
  const exposes = u.toits.filter((t) => Object.hasOwn(TEMPETE.toits, t.type)).sort((a, b) => tirage(a.id, 1) - tirage(b.id, 1));
  const touches = new Set(exposes.slice(0, Math.min(TEMPETE.auPlus, Math.ceil(exposes.length * TEMPETE.part))).map((t) => t.id));
  const toits = u.toits.map((t) => {
    if (!touches.has(t.id)) return t;
    const { ote: [o0, o1], trous: [t0, t1] } = TEMPETE.toits[t.type]!;
    return { ...t, etat: Math.min(t.etat, Math.max(TEMPETE.plancher, t.etat - o0 - (o1 - o0) * tirage(t.id, 2))), trous: Math.max(t.trous, t0 + Math.floor(tirage(t.id, 3) * (t1 - t0 + 1))) };
  });
  const degats: Degat[] = [...u.degats];
  const bouts = boutsLegers(m).filter((b) => !u.degats.some((d) => d.genre === 'cloture' && distance(b.a, b.b, milieu(d)) < TEMPETE.cloture));
  const b = bouts[Math.floor(hacher(graine, jour, 4, 317) * bouts.length)];
  if (b) {
    const l = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y);
    const long = Math.min(l, TEMPETE.cloture);
    const t0 = l > 0 ? (hacher(graine, jour, 5, 317) * (l - long)) / l : 0;
    const a = (t: number): Vec => ({ x: b.a.x + (b.b.x - b.a.x) * t, y: b.a.y + (b.b.y - b.a.y) * t });
    if (l > 0) degats.push({ id: nouvelId(m, 'degat'), genre: 'cloture', type: b.type, a: a(t0), b: a(t0 + long / l), depuis: m.sim.pas });
  }
  const debout = m.etat.exterieurs.filter((e) => e.type === 'epouvantail' && estFait(m.etat, e.id) && !u.degats.some((d) => d.objetId === e.id));
  const e = debout[Math.floor(hacher(graine, jour, 6, 317) * debout.length)];
  if (e && hacher(graine, jour, 7, 317) < TEMPETE.epouvantail) degats.push({ id: nouvelId(m, 'degat'), genre: 'epouvantail', objetId: e.id, a: { x: e.x, y: e.y }, b: { x: e.x, y: e.y }, depuis: m.sim.pas });
  m.sim.usure = { ...m.sim.usure!, toits, degats, tempete: jour };
}
/** Le jour où un feu peut prendre, dans une année du pays (1 : la première, toujours calme) ; null la plupart des années. */
export function feuPrevu(graine: number, annee: number): number | null {
  const { annees: [court, long], longue, jours: [a, b] } = FEU_DE_TOIT;
  const ecart = (n: number): number => (hacher(graine, n, 1, 331) < longue ? long : court);
  let an = ecart(0);
  for (let n = 1; an < annee; n++) an += ecart(n);
  return an === annee ? (annee - 1) * JOURS_ANNEE + a + Math.floor(hacher(graine, annee, 2, 331) * (b - a + 1)) : null;
}
/** Ceux que le feu appelle : qui est dans la maison, et les voisins tout près, même endormis. Ni messager, ni marchand, ni passant sur le départ. */
const accourt = (m: Pick<Monde, 'etat'>, p: Personne, f: Pick<FeuPris, 'maisonId' | 'x' | 'y'>): boolean =>
  !p.visite && !p.etal && (!p.venue || p.venue.etape === 'attendre') && (maisonOu(m, p)?.id === f.maisonId || Math.hypot(p.x - f.x, p.y - f.y) <= FEU_DE_TOIT.appel);
/** Le feu qui brûle encore, comme un ouvrage : on y court de partout, et l'on y reste jusqu'à ce qu'il soit éteint. */
export function feuAEteindre(m: Monde, maisonId: string): Travail | null {
  const f = m.sim.usure?.feu;
  if (!f || f.maisonId !== maisonId || m.sim.pas - f.depuis >= f.minutes || !m.etat.maisons.some((h) => h.id === maisonId)) return null;
  return { cle: `r:${maisonId}`, genre: 'arroser', priorite: 3, x: f.x, y: f.y, portee: 2.2, heures: f.minutes / 60, fait: (m.sim.pas - f.depuis) / 60, ensemble: 99 };
}
/** Le feu que cette personne doit aller éteindre maintenant ; null : rien ne l'appelle. */
export function appelAuFeu(m: Monde, p: Personne): Travail | null {
  const f = m.sim.usure?.feu;
  const t = f ? feuAEteindre(m, f.maisonId) : null;
  return t && (p.activite.cle === t.cle || accourt(m, p, f!)) ? t : null;
}
/** Une étincelle saute d'un foyer allumé, sous un toit qui brûle. Ceux qui sont là et les voisins l'éteignent aussitôt : le feu réveille tout le monde. */
function prendreFeu(m: Monde): void {
  // Sous la pluie, aucune étincelle ne prend dans le chaume.
  if (effetsDuTemps(m).pluie) return;
  const u = m.sim.usure!;
  const graine = m.etat.carte!.graine;
  const prevu = feuPrevu(graine, Math.floor(m.jour / JOURS_ANNEE) + 1);
  if (prevu === null || m.jour < prevu || m.jour >= prevu + FEU_DE_TOIT.fenetre || u.feu?.prevu === prevu || m.sim.pas - u.depuis < FEU_DE_TOIT.repit * MINUTES_JOUR) return;
  const allumes = new Set(feuxDe(m).filter((f) => f.etat === 'allume').map((f) => f.objetId));
  for (const s of m.sim.stocks) {
    const maisonId = s.genre === 'foyer' && allumes.has(s.objetId!) ? conteneursDe(m.etat).get(s.id)?.maisonId : undefined;
    const t = u.toits.find((x) => x.id === maisonId);
    if (!t || !m.sim.personnes.some((p) => maisonOu(m, p)?.id === t.id)) continue;
    const la = Math.max(1, m.sim.personnes.filter((p) => accourt(m, p, { maisonId: t.id, x: s.x, y: s.y })).length);
    const garde = meublesActifs(m.etat, 'epargne_bois', s, t.id).some((x) => x.type === 'garde_feu');
    if (hacher(graine, prevu, graineTexte(s.id), 332) >= (FEU_DE_TOIT.chance[t.type] ?? 0) * (garde ? FEU_DE_TOIT.gardeFeu : 1)) continue;
    const eau = eauLaPlusProche(vue(m), s, FEU_DE_TOIT.eau) !== null || m.etat.exterieurs.some((e) => EAU.puits.includes(e.type) && estFait(m.etat, e.id) && Math.hypot(e.x - s.x, e.y - s.y) <= FEU_DE_TOIT.eau);
    const minutes = Math.max(FEU_DE_TOIT.min, FEU_DE_TOIT.minutes - (eau ? FEU_DE_TOIT.eauProche : 0) - FEU_DE_TOIT.parBras * Math.min(2, la - 1));
    const [peu, trop] = FEU_DE_TOIT.ote;
    const ote = peu + ((trop - peu) * (minutes - FEU_DE_TOIT.min)) / (FEU_DE_TOIT.minutes - FEU_DE_TOIT.min);
    m.sim.usure = { ...u, toits: u.toits.map((x) => (x === t ? { ...t, etat: Math.min(t.etat, Math.max(TEMPETE.plancher, t.etat - ote)), brule: true as const } : x)), feu: { maisonId: t.id, x: s.x, y: s.y, depuis: m.sim.pas, minutes, prevu } };
    return;
  }
}
/** Chaque heure. Un toit perd un vingt-quatrième de jour ; à l'heure du coup de vent, la tempête passe. */
export function passerUsure(m: Monde): void {
  recenser(m);
  const u = m.sim.usure!;
  if (Math.floor(m.heure) === 0 && (u.toits.length || u.clotures.length)) {
    m.sim.usure = { ...u, toits: u.toits.map((t) => ({ ...t, etat: Math.max(0, t.etat - poidsDeLaNeige(m.sim, t.id) / ficheToit(t.type).jours) })), clotures: u.clotures.map((c) => ({ ...c, etat: Math.max(0, c.etat - 1 / CLOTURES_USEES.jours) })) };
  }
  const t = prochaineTempete(m);
  if (t && t.jour === Math.floor(m.jour) && m.heure >= TEMPETE.coup && m.sim.usure!.tempete !== t.jour) souffler(m, t.jour);
  prendreFeu(m);
  // Ce qu'on allait réparer n'est plus là.
  const reste = m.sim.taches.filter((x) => x.genre !== 'reparer' || cible(m, x.objetId) !== null);
  if (reste.length !== m.sim.taches.length) m.sim.taches = reste;
}

// ───────────── Ce que cela change ─────────────

const fuiteDe = (t: Pick<EtatToit, 'etat'>): number => ENTRETIEN.fuite * Math.max(0, Math.min(1, (ENTRETIEN.gene - t.etat) / ENTRETIEN.gene));
/** Froid que laisse passer un toit mal entretenu, compté comme une part de porte ouverte (0..0,5). 0 tant que le réglage est éteint. */
export function fuiteDuToit(sim: { usure?: EtatUsure }, maisonId: string): number {
  const t = sim.usure?.toits.find((x) => x.id === maisonId);
  return t ? fuiteDe(t) : 0;
}
/** Couché par la tempête, un épouvantail ne fait plus peur à personne. */
export const epouvantailCouche = (sim: { usure?: EtatUsure } | undefined, id: string): boolean => !!sim?.usure?.degats.some((d) => d.objetId === id);

// ───────────── Réparer ─────────────

interface Reparation {
  genre: 'toit' | 'cloture' | 'epouvantail';
  /** Où aller, vers quoi se tourner, matériaux et heures pour remettre à neuf. */
  ou: Vec;
  vers: Vec;
  besoin: Contenu;
  heures: number;
  etat: number;
  /** L'état des murs, réparés avec le toit : un seul bouton, un seul prix. Absent : le toit seul. */
  murs?: EtatMaison;
}
/** À côté d'une clôture, du côté où est le joueur : on ne se tient pas dessus. */
function aCote(m: Pick<Monde, 'etat' | 'sim'>, a: Vec, b: Vec): Vec {
  const [c, l] = [milieu({ a, b }), Math.hypot(b.x - a.x, b.y - a.y) || 1];
  const joueur = m.sim.personnes[0] ?? c;
  const g = grilleDe(m.etat);
  const cotes = [0.9, -0.9].map((d) => ({ x: c.x - ((b.y - a.y) / l) * d, y: c.y + ((b.x - a.x) / l) * d })).sort((p, q) => Math.hypot(p.x - joueur.x, p.y - joueur.y) - Math.hypot(q.x - joueur.x, q.y - joueur.y));
  return cotes.find((p) => coutEn(g, p) > 0) ?? cotes[0]!;
}
const entier = (r: IdRessource, q: number): Contenu => ({ [r]: Math.max(1, Math.ceil(q - 1e-6)) });
/** Ce que demande une chose à réparer (« toit:<maison> », « cloture:<tracé> », « degat:<id> ») ; null si elle n'existe plus. */
function cible(m: Pick<Monde, 'etat' | 'sim'>, objetId: string | undefined): Reparation | null {
  const i = objetId?.indexOf(':') ?? -1;
  const [sorte, id] = [objetId?.slice(0, i), objetId?.slice(i + 1)];
  const u = m.sim.usure;
  if (!u) return null;
  if (sorte === 'toit') {
    const t = u.toits.find((x) => x.id === id);
    const h = parIdentifiant(m.etat.maisons).get(id!);
    const c = t && couverture(m.etat, t.id);
    if (!t || !h || !c) return null;
    const f = ficheToit(t.type);
    const use = c.surface * (1 - t.etat);
    const ou = tourDe(m.etat, h)[0] ?? { x: h.x, y: h.y };
    const [vers, heures] = [centreDeGravite(contoursMonde(h)), Math.max(ENTRETIEN.min, use * ENTRETIEN.heures)];
    const murs = m.sim.demeures ? mursAReparer(m, h) : null;
    if (murs) return { genre: 'toit', ou: { x: ou.x, y: ou.y }, vers, besoin: ensemble(murs.besoin, t.etat > ENTRETIEN.reparable ? {} : entier(f.ressource, use * f.parMetre)), heures: Math.max(murs.heures, heures), etat: t.etat, murs: murs.etat };
    return { genre: 'toit', ou: { x: ou.x, y: ou.y }, vers, besoin: entier(f.ressource, use * f.parMetre), heures, etat: t.etat };
  }
  if (sorte === 'cloture') {
    const c = u.clotures.find((x) => x.id === id);
    const t = m.etat.traces.find((x) => x.id === id);
    const s = t && segmentsTrace(t);
    if (!c || !s?.length) return null;
    const use = s.reduce((n, [a, b]) => n + Math.hypot(a.x - b.x, a.y - b.y), 0) * (1 - c.etat);
    return { genre: 'cloture', ou: aCote(m, ...s[0]!), vers: milieu({ a: s[0]![0], b: s[0]![1] }), besoin: entier('bois', use * CLOTURES_USEES.bois), heures: Math.max(CLOTURES_USEES.min, use * CLOTURES_USEES.heures), etat: c.etat };
  }
  const d = sorte === 'degat' ? u.degats.find((x) => x.id === id) : undefined;
  return d ? { genre: d.genre, ou: d.genre === 'cloture' ? aCote(m, d.a, d.b) : milieu(d), vers: milieu(d), besoin: d.genre === 'cloture' ? { bois: TEMPETE.redresser.bois } : {}, heures: TEMPETE.redresser[d.genre], etat: 0 } : null;
}
type Reparer = Extract<Designation, { genre: 'reparer' }>;
export function preparerReparation(etat: EtatJeu, d: Reparer): Neuve | { raison: string; zone?: Vec[] } {
  const sim = etat.simulation;
  if (!sim?.usure) return { raison: PAS_ACTIF };
  const objetId = 'maisonId' in d ? `toit:${d.maisonId}` : 'traceId' in d ? `cloture:${d.traceId}` : `degat:${d.degatId}`;
  const c = cible({ etat, sim: sim as unknown as Monde['sim'] }, objetId);
  if (!c) return { raison: 'Il n’y a rien à réparer ici.' };
  if (c.etat > ENTRETIEN.reparable && !c.murs) return { raison: c.genre === 'toit' ? 'Ce toit est encore presque neuf.' : 'Cette clôture tient encore bien.' };
  return { genre: 'reparer', objetId, x: c.ou.x, y: c.ou.y, vers: c.vers, rayon: c.genre === 'epouvantail' ? 0.6 : 0.2, heures: c.heures, besoin: c.besoin, produit: {} };
}
/** Voyages pour tout apporter : ce qu'on porte en une fois, puis on pose cette part-là. */
const voyages = (t: Tache): number => Math.max(1, Math.ceil(chargeDe(t.besoin ?? {}) / CAPACITE_PORTAGE - 1e-6));
const charge = (t: Tache): Contenu => Object.fromEntries(entrees(t.besoin ?? {}).map(([r, q]) => [r, q / voyages(t)]));
const aChercher = (t: Tache): boolean => entrees(t.besoin ?? {}).length > 0 && (t.voyages ?? 0) < voyages(t) && t.fait >= (t.heures * (t.voyages ?? 0)) / voyages(t) - 1e-6;
/** D'abord prendre une charge à la réserve, puis la poser ; et ainsi de suite. */
export function travailDeReparation(m: Monde, t: Tache): Lieu {
  const ou = aChercher(t) ? ouPrendre(m, charge(t), t) : null;
  return ou ? { ...ou, heures: 0.05, fait: 0 } : { x: t.x, y: t.y, heures: t.heures, fait: t.fait, ...(t.vers && { regard: t.vers }) };
}
/** Ce qui manque, la première matière dont on n'a pas assez. */
const manquante = (m: Pick<Monde, 'sim'>, c: Contenu): IdRessource => (entrees(c).find(([r, q]) => !recetteTenue(m, [{ [r]: q }])) ?? entrees(c)[0]!)[0];
export function blocageDeReparation(m: Monde, t: Tache): string | null {
  if (!aChercher(t) || recetteTenue(m, [charge(t)])) return null;
  const r = manquante(m, charge(t));
  return `Il manque ${AVEC_ARTICLE[r]} pour cette réparation.`;
}
export function reparer(m: Monde, t: Tache, heures: number): boolean {
  if (aChercher(t)) {
    if (!prelever(m, charge(t))) return true;
    m.sim.taches = m.sim.taches.map((x) => (x.id === t.id ? { ...x, voyages: (t.voyages ?? 0) + 1 } : x));
    return false;
  }
  // Pas plus loin que ce que la charge permet.
  const fait = Math.min(t.heures, t.fait + heures, entrees(t.besoin ?? {}).length ? (t.heures * (t.voyages ?? 0)) / voyages(t) : Infinity);
  if (fait < t.heures - 1e-6) {
    m.sim.taches = m.sim.taches.map((x) => (x.id === t.id ? { ...x, fait } : x));
    return false;
  }
  retirer(m.sim.taches, t.id);
  const [sorte, id] = [t.objetId!.slice(0, t.objetId!.indexOf(':')), t.objetId!.slice(t.objetId!.indexOf(':') + 1)];
  const u = m.sim.usure;
  if (!u) return true;
  if (sorte === 'toit' && m.sim.demeures) remettreANeuf(m, id);
  m.sim.usure = sorte === 'toit' ? { ...u, toits: u.toits.map((x) => (x.id === id ? { id: x.id, pieces: x.pieces, type: x.type, etat: 1, trous: 0 } : x)) } : sorte === 'cloture' ? { ...u, clotures: u.clotures.map((x) => (x.id === id ? { ...x, etat: 1 } : x)) } : { ...u, degats: u.degats.filter((x) => x.id !== id) };
  return true;
}

// ───────────── Pour l'écran et le dessin ─────────────

export type PalierToit = 'neuf' | 'patine' | 'vieilli' | 'troue';
const palier = (t: EtatToit): PalierToit => (t.etat < ENTRETIEN.paliers.vieilli ? 'troue' : t.etat < ENTRETIEN.paliers.patine ? 'vieilli' : t.etat < ENTRETIEN.paliers.neuf ? 'patine' : 'neuf');
export interface VueToit {
  /** 1 : neuf, 0 : à refaire. */
  etat: number;
  /** Ce que le dessin montre : il ne change qu'aux paliers. */
  palier: PalierToit;
  /** Trous à montrer : ceux d'une tempête, ou un ou deux quand il est à bout. */
  trous: number;
  type: string;
  /** Part de l'abri qu'il donne encore, 0,5 à 1. */
  abri: number;
  /** Noirci par un petit feu, à réparer. */
  brule?: true;
}
/** L'état d'un toit ; null : réglage éteint, ou maison pas encore couverte. */
export function etatToit(m: Monde, maisonId: string): VueToit | null {
  const t = m.sim.usure?.toits.find((x) => x.id === maisonId);
  return t ? { etat: t.etat, palier: palier(t), trous: Math.max(t.trous, t.brule ? 1 : 0, t.etat < ENTRETIEN.gene / 2 ? 2 : t.etat < ENTRETIEN.gene ? 1 : 0), type: t.type, abri: 1 - fuiteDe(t), ...(t.brule && { brule: true as const }) } : null;
}
export interface AReparer {
  id: string;
  genre: Reparation['genre'];
  /** « Le toit de chaume est vieilli. » */
  phrase: string;
  /** 0..1. */
  etat: number;
  /** Vrai : le jeu en parle déjà ; faux : on peut l'entretenir d'avance. */
  presse: boolean;
  materiaux: readonly (readonly [IdRessource, number])[];
  heures: number;
  ou: Vec;
  maisonId?: string;
  traceId?: string;
  exterieurId?: string;
  /** À passer à `ordonner(etat, qui, demande)`. */
  demande: Reparer;
  possible: boolean;
  raison?: string;
  /** Déjà demandé : la tâche à annuler, et la part faite. */
  tacheId?: string;
  avancement?: number;
  /** Les murs aussi sont abîmés (`vieillir.ts`) : leur état. */
  murs?: EtatMaison;
}
/** Tout ce qui peut se réparer, le plus pressé d'abord. */
export function aReparer(m: Monde): AReparer[] {
  const u = m.sim.usure;
  if (!u) return [];
  const decrire = (id: string, demande: Reparer, phrase: string, presse: boolean, plus: Pick<AReparer, 'maisonId' | 'traceId' | 'exterieurId'>): AReparer[] => {
    const c = cible(m, id);
    if (!c || (c.etat > ENTRETIEN.reparable && !c.murs)) return [];
    const v = c.murs && plus.maisonId !== undefined ? vieillirDe(m, plus.maisonId) : null;
    const tache = m.sim.taches.find((t) => t.genre === 'reparer' && t.objetId === id);
    const besoin = tache?.besoin ?? c.besoin;
    const manque = tache ? blocageDeReparation(m, tache) : recetteTenue(m, [besoin]) ? null : `Il manque ${AVEC_ARTICLE[manquante(m, besoin)]} pour cette réparation.`;
    return [{ id, genre: c.genre, phrase: v?.phrase ?? phrase, etat: c.etat, presse: presse || !!v?.vieillit, ...(c.murs && { murs: c.murs }), materiaux: entrees(besoin), heures: tache?.heures ?? c.heures, ou: c.ou, ...plus, demande, possible: !manque, ...(manque && { raison: manque }), ...(tache && { tacheId: tache.id, avancement: tache.fait / tache.heures }) }];
  };
  const NOMS: Readonly<Record<string, string>> = { chaume: 'de chaume', bardeaux: 'de bardeaux', lauzes: 'de lauzes', ardoise: 'd’ardoise', plomb: 'de plomb', cuivre: 'de cuivre', toit_dore: 'd’ardoise et d’or' };
  return [
    ...u.toits.flatMap((t) => {
      const nom = `Le toit ${NOMS[t.type] ?? 'de tuiles'}`;
      return decrire(`toit:${t.id}`, { genre: 'reparer', maisonId: t.id }, t.brule ? `${nom} a brûlé par endroits.` : t.trous ? `${nom} a perdu quelques ${t.type === 'chaume' ? 'bottes' : 'pièces'} dans la tempête.` : t.etat < ENTRETIEN.gene ? `${nom} est troué et garde moins bien la chaleur.` : t.etat <= ENTRETIEN.alerte ? `${nom} vieillit.` : `${nom} tient encore bien.`, !!t.brule || t.trous > 0 || t.etat <= ENTRETIEN.alerte, { maisonId: t.id });
    }),
    ...u.degats.flatMap((d) => decrire(`degat:${d.id}`, { genre: 'reparer', degatId: d.id }, d.genre === 'cloture' ? 'Un bout de clôture est couché.' : 'Un épouvantail est couché.', true, d.objetId !== undefined ? { exterieurId: d.objetId } : {})),
    ...u.clotures.flatMap((c) => decrire(`cloture:${c.id}`, { genre: 'reparer', traceId: c.id }, c.etat <= CLOTURES_USEES.alerte ? 'Cette clôture penche.' : 'Cette clôture tient encore bien.', c.etat <= CLOTURES_USEES.alerte, { traceId: c.id })),
  ].sort((a, b) => Number(b.presse) - Number(a.presse) || a.etat - b.etat);
}
/** Les bouts de clôture et les épouvantails couchés, à dessiner à terre. Une clôture couchée arrête encore les gens. */
export const degatsDe = (m: Monde): readonly Degat[] => m.sim.usure?.degats ?? [];
export interface VueTempete {
  phase: 'annoncee' | 'en_cours';
  /** Heures avant qu'elle se lève ; en cours : heures qu'elle durera encore. */
  heures: number;
  /** 0..1 : monte, puis retombe. */
  force: number;
  /** D'où vient le vent, en radians. */
  angle: number;
  phrase: string;
}
/** La tempête annoncée (la veille) ou en cours ; null le reste du temps. */
export function tempeteDe(m: Monde): VueTempete | null {
  const t = prochaineTempete(m);
  if (!t || t.dans > 24 + TEMPETE.debut) return null;
  const angle = hacher(m.etat.carte!.graine, t.jour, 9, 317) * Math.PI * 2;
  const exposes = m.sim.usure!.toits.some((x) => Object.hasOwn(TEMPETE.toits, x.type));
  if (t.dans > 0) return { phase: 'annoncee', heures: t.dans, force: 0, angle, phrase: `Une tempête approche : elle sera là ${t.jour === Math.floor(m.jour) ? 'cet après-midi' : 'demain après-midi'}. ${exposes ? 'Elle arrachera peut-être quelques bottes de tes toits, rien de plus.' : 'Tes toits tiendront.'}` };
  return { phase: 'en_cours', heures: TEMPETE.duree + t.dans, force: Math.sin(Math.PI * Math.min(1, -t.dans / TEMPETE.duree)), angle, phrase: 'La tempête souffle : elle sera passée dans la nuit.' };
}
export interface VueFeuDeToit {
  maisonId: string;
  /** Au-dessus du foyer : là où montrer la lueur et la fumée. */
  ou: Vec;
  /** 0..1 : où l'on en est pour l'éteindre ; 1 : c'est fait. */
  part: number;
  /** 0..1 : force des flammes ; elle monte vite, puis retombe. 0 une fois éteint. */
  force: number;
  eteint: boolean;
  /** Ceux qui l'éteignent. */
  gens: readonly string[];
  phrase: string;
}
/** Le petit feu d'un toit, et quelques heures après ; null le reste du temps. */
export function feuDeToitDe(m: Monde, minuteEntamee = 0): VueFeuDeToit | null {
  const f = m.sim.usure?.feu;
  const passe = f ? m.sim.pas - f.depuis + minuteEntamee : 0;
  if (!f || passe >= f.minutes + FEU_DE_TOIT.dit * 60 || !m.etat.maisons.some((h) => h.id === f.maisonId)) return null;
  const part = Math.min(1, passe / Math.max(1, f.minutes));
  const eteint = part >= 1;
  return {
    maisonId: f.maisonId, ou: { x: f.x, y: f.y }, part, eteint, force: eteint ? 0 : Math.min(1, part / 0.25, (1 - part) / 0.5), gens: eteint ? [] : m.sim.personnes.filter((p) => accourt(m, p, f) || p.activite.cle === `r:${f.maisonId}`).map((p) => p.id),
    phrase: eteint ? 'Le feu est éteint : seul le toit a souffert, il faudra le réparer.' : m.sim.personnes.some((p) => p.activite.cle === `r:${f.maisonId}` && p.activite.etape === 'faire') ? 'Une étincelle a pris dans le toit ! On l’éteint déjà, à pleins seaux.' : 'Une étincelle a pris dans le toit ! On accourt avec des seaux.',
  };
}
