import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Case } from '../modele';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { detacher } from './attelage';
import { rendre } from './chantiers';
import type { But, Motif } from './chemin';
import type { CaseCreusee, Chantier, Contenu, Personne } from './contrat';
import { EFFONDRER, EBOULIS_JOURS, ETAGES_MINE, HEURES_ECHELLE, PUITS_MINE, ROCHE } from './donnees/montagne';
import { ID_JOUEUR } from './donnees/depart';
import { TRAVAUX } from './donnees/travaux';
import { ORDRES_MAX } from './donnees/vocations';
import { ETAGE_FOND, type PuitsMine } from './etages-etat';
import { cleFilon, devantLeFilon, filonDeLaCle, filonsDejaOuverts, frapper, morceaux, noterMine, quiFrappe, saitFrapper, tailleDuFilon } from './filons';
import { OISIF, rejoindre } from './gens';
import { DT, type Monde, changer, entrees, nouvelId, remplacer, retirer, mettre } from './monde';
import { ecrire, galerieDe, mineQuiTombe, posteRoche, roche, trierPuits } from './montagne';
import { entend } from './ordres';
import { blocDe, cleRoche, creuseDe, creuseEn, creuseesA, estRoche, facadesDe, resteDeRoche, voisines } from './roche';
import { poserASol, stockDe } from './stocks';
import { attendsLaFin, pasEntendu, type ResultatTache, commander } from './taches';
import type { Travail } from './travaux';

/**
 * Les étages sous la montagne : puits, échelles, filons qui durent, effondrement. Le reste du jeu n'appelle ces fonctions que si
 * `simulation.montagne.filons` est là. État et relecture : `etages-etat.ts` ; minerais : `filons.ts` ; chiffres : `donnees/montagne.ts`.
 *
 * L'étage −1 est la mine de plain-pied du chapitre 3 : elle partage la grille de la surface, et rien n'y est écrit (`etage` absent). De −2 à −5,
 * chaque étage a sa grille (`grilleDe(etat, labours, etage)`), et l'on n'y vient que par les puits. Travaux : « d:etage/filon/<étage>/<bloc> » et
 * « d:etage/effondrer » ; creuser une galerie ou un puits reste un chantier de roche (`montagne.ts`).
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Demande la montagne. Va aux pays déjà créés : pose `filons`, et `gardes` d'après `connus`. */
export const activerEtages = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.montagne?.filons ? { ok: true, etat } : commander(etat, (m) => {
    const mt = m.sim.montagne;
    if (!mt) return { raison: 'Il faut d’abord savoir creuser la montagne.' };
    const gardes = [...mt.connus];
    ecrire(m, { filons: [], gardes });
    // Ce qui était entamé redevient une poche pleine : le joueur y gagne.
    ecrire(m, { filons: filonsDejaOuverts(m.etat, gardes) });
    return undefined;
  });

// ───────────── Passer d'un étage à l'autre ─────────────

const MOTIF_ETAGE = /^etage\/(-[2-5])$/;
/** Dans une occupation ou un ordre, l'étage où l'on va s'écrit dans `vers` : « etage/-3 ». Rien : la surface, ou −1. */
export const allerAEtage = (etage: number | undefined): { vers?: string } => (etage !== undefined && etage < -1 ? { vers: `etage/${etage}` } : {});
export const etageVise = (a: { vers?: string | undefined }): number | undefined => { const n = a.vers === undefined ? null : MOTIF_ETAGE.exec(a.vers); return n ? Number(n[1]) : undefined; };

/** La surface et −1 ne font qu'un lieu ; plus bas, chaque ensemble de galeries d'un seul tenant en est un. */
const DEHORS = '0';
interface Reseau {
  creusees: unknown;
  puits: unknown;
  /** Le lieu de chaque case des étages profonds : « étage/x,y ». */
  lieux: ReadonlyMap<string, string>;
  liens: ReadonlyMap<string, readonly { puits: PuitsMine; vers: string }[]>;
}
let reseau: Reseau | null = null;
function reseauDe(m: Pick<Monde, 'sim' | 'etat'>): Reseau {
  const { creusees, puits = [] } = m.sim.montagne!;
  if (reseau?.creusees === creusees && reseau.puits === m.sim.montagne!.puits) return reseau;
  const lieux = new Map<string, string>();
  for (let e = -2; e >= ETAGE_FOND; e--) for (const c of creuseesA(m.etat, e)) {
    if (lieux.has(`${e}/${cleRoche(c.x, c.y)}`)) continue;
    const nom = `${e}/${cleRoche(c.x, c.y)}`;
    for (const k of galerieDe(m.etat, c, e)) lieux.set(`${e}/${k}`, nom);
  }
  const liens = new Map<string, { puits: PuitsMine; vers: string }[]>();
  const lier = (a: string, vers: string, p: PuitsMine): void => void (liens.get(a)?.push({ puits: p, vers }) ?? liens.set(a, [{ puits: p, vers }]));
  for (const p of puits) {
    const haut = p.de === -1 ? DEHORS : lieux.get(`${p.de}/${cleRoche(p.x, p.y)}`);
    const bas = lieux.get(`${p.de - 1}/${cleRoche(p.x, p.y)}`);
    if (haut === undefined || bas === undefined) continue;
    lier(haut, bas, p);
    lier(bas, haut, p);
  }
  return (reseau = { creusees, puits: m.sim.montagne!.puits, lieux, liens });
}
/** Le lieu d'un point ; un tas ou un chantier peut être au bord de sa case. */
function lieuDe(r: Reseau, p: Vec & { etage?: number }): string | undefined {
  if (p.etage === undefined || p.etage >= -1) return DEHORS;
  const c = { x: Math.floor(p.x), y: Math.floor(p.y) };
  return [c, ...voisines(c)].map((q) => r.lieux.get(`${p.etage}/${cleRoche(q.x, q.y)}`)).find((x) => x !== undefined);
}
/** Le prochain puits à prendre pour aller d'un endroit à un autre, et l'étage où il mène ; null : aucune échelle n'y va. */
function prochainPuits(m: Pick<Monde, 'sim' | 'etat'>, de: Vec & { etage?: number }, but: Vec & { etage?: number }): { puits: PuitsMine; vers: number } | null {
  const r = reseauDe(m);
  const [a, b] = [lieuDe(r, de), lieuDe(r, but)];
  if (a === undefined || b === undefined) return null;
  // À rebours, depuis le but : combien d'échelles de chaque lieu.
  const loin = new Map([[b, 0]]);
  for (const [k, n] of loin) for (const l of r.liens.get(k) ?? []) if (!loin.has(l.vers)) loin.set(l.vers, n + 1);
  const n = loin.get(a);
  if (!n) return null;
  let mieux: PuitsMine | null = null;
  let d = Infinity;
  for (const l of r.liens.get(a) ?? []) {
    const e = Math.hypot(l.puits.x + 0.5 - de.x, l.puits.y + 0.5 - de.y);
    if (loin.get(l.vers) === n - 1 && e < d) [mieux, d] = [l.puits, e];
  }
  // On descend si l'on est à l'étage d'où part le puits.
  return mieux && { puits: mieux, vers: mieux.de === (de.etage ?? -1) ? mieux.de - 1 : mieux.de };
}
/**
 * Au début de `rejoindre` (`gens.ts`), le SEUL endroit où l'on choisit son chemin. Le but est à un autre étage : va au puits, monte ou descend,
 * et rend la suite. Null : même étage, on continue comme d'habitude.
 */
export function changerDEtage(m: Monde, p: Personne, but: But): { ou: 'route' | 'impossible'; p: Personne; motif?: Motif } | null {
  // À l'échelle, il finit d'abord : `tenirEtages` compte les minutes.
  if (p.echelle) return { ou: 'route', p };
  const la = but.etage !== undefined && but.etage < -1 ? but.etage : undefined;
  // Deux mines sans lien au même étage : il faut remonter entre les deux.
  if (la === p.etage && (la === undefined || ((r) => lieuDe(r, p) === lieuDe(r, but))(reseauDe(m)))) return null;
  const v = prochainPuits(m, p, but);
  if (!v) return { ou: 'impossible', p, motif: p.etage === undefined ? 'place' : 'enferme' };
  const r = rejoindre(m, p, { x: v.puits.x + 0.5, y: v.puits.y + 0.5, portee: 0.3, ...(p.etage !== undefined && { etage: p.etage }) });
  if (r.ou !== 'la') return { ...r, ou: r.ou };
  // Aucune bête ne descend une échelle : il la laisse en haut.
  if (r.p.mene) return { ou: 'route', p: detacher(m, r.p) };
  return { ou: 'route', p: { ...r.p, chemin: [], echelle: { vers: v.vers, reste: HEURES_ECHELLE } } };
}
/** Une minute à l'échelle. */
function grimper(p: Personne): Personne {
  const { echelle, etage: _etage, ...libre } = p;
  if (echelle!.reste - DT > 1e-9) return { ...p, echelle: { ...echelle!, reste: echelle!.reste - DT } };
  return { ...libre, ...(echelle!.vers < -1 && { etage: echelle!.vers }) };
}

/** Le monde a changé (`accorder`, `temps.ts`), juste avant que l'on dégage les gens pris dans un mur. Une partie abîmée : personne ne reste dans une galerie sans échelle. */
export function accorderEtages(m: Monde): void {
  if (!m.sim.personnes.some((p) => p.etage !== undefined || p.echelle)) return;
  const { puits = [] } = m.sim.montagne!;
  m.sim.personnes.forEach((p, i) => {
    if (p.echelle && !puits.some((q) => q.x === Math.floor(p.x) && q.y === Math.floor(p.y) && (q.de === p.echelle!.vers || q.de - 1 === p.echelle!.vers))) {
      const { echelle: _echelle, ...libre } = p;
      mettre(m.sim.personnes, i, p = libre);
    }
    if (p.etage === undefined || prochainPuits(m, p, { x: p.x, y: p.y })) return;
    const { etage: _etage, echelle: _echelle, ...dehors } = p;
    mettre(m.sim.personnes, i, { ...dehors, chemin: [] });
  });
}
/** À chaque minute, après que chacun a vécu (`temps.ts`) : les échelles, et une mine qui s'effondre attend que tout le monde soit sorti. */
export function tenirEtages(m: Monde): void {
  m.sim.personnes.forEach((p, i) => { if (p.echelle) mettre(m.sim.personnes, i, grimper(p)); });
  // Un chantier profond avance avec sa galerie : là où l'on se tient, à son étage (`ouvrages.ts` ne connaît que la surface).
  for (const c of m.sim.chantiers) if (c.genre === 'roche') {
    const la = etageDuChantier(m, c);
    if ('x' in la && (la.x !== c.x || la.y !== c.y)) remplacer(m.sim.chantiers, { ...c, x: la.x, y: la.y });
  }
  if (m.sim.montagne!.effondrement) attendreEtEffondrer(m);
}
/** L'étage d'un chantier de roche (`travaux.ts`), et où l'on s'y tient ; rien : la surface ou −1. */
export function etageDuChantier(m: Pick<Monde, 'sim' | 'etat'>, c: Chantier): { etage?: undefined } | { etage: number; x: number; y: number } {
  const p = c.genre === 'roche' ? m.sim.montagne!.projets.find((x) => x.id === c.id) : undefined;
  if (p?.etage === undefined) return {};
  const front = resteDeRoche(m.etat, p.id)?.[0]?.cases![0] ?? p.cases[0]!;
  return { ...posteRoche(m.etat, front, p.etage), etage: p.etage };
}
/** L'étage où l'on voit cette personne : 0 dehors ou dans une carrière, −1 dans la mine ou une demeure, −2 à −5. */
export function etageDe(etat: EtatJeu, p: Vec & { etage?: number }): number {
  if (p.etage !== undefined && p.etage < -1) return p.etage;
  const c = creuseEn(etat, p);
  return c && c.forme !== 'carriere' ? -1 : 0;
}

// ───────────── Les travaux ─────────────

const EFFONDREMENT = 'effondrer';
/** « Exploiter ce filon », « Faire effondrer »… dans leur état du moment ; null : plus rien à y faire. */
export function travailEtage(m: Monde, id: string): Travail | null {
  const mt = m.sim.montagne!;
  if (id === EFFONDREMENT) {
    const e = mt.effondrement;
    const la = e && e.fait < EFFONDRER.heures - 1e-9 ? devantLaBouche(m.etat, e) : null;
    return la && { cle: `d:etage/${id}`, genre: 'effondrer', priorite: 3, x: la.x, y: la.y, portee: 1.2, heures: EFFONDRER.heures, fait: e!.fait, ensemble: TRAVAUX.effondrer.ensemble, regard: { x: e!.x + 0.5, y: e!.y + 0.5 } };
  }
  const f = filonDeLaCle(mt.filons, id);
  // La mine va tomber : on n'y frappe plus, sinon elle attendrait que le filon soit vide.
  if (f && filonQuiTombe(m, f)) return null;
  const la = f && f.reste > 0 ? devantLeFilon(m.etat, f) : null;
  if (!f || !la) return null;
  const taille = tailleDuFilon(f);
  return { cle: `d:etage/${id}`, genre: 'extraire', priorite: 2, x: la.ou.x, y: la.ou.y, portee: 1.2, heures: taille, fait: taille - f.reste, ensemble: TRAVAUX.extraire.ensemble, ...(la.regard && { regard: la.regard }), ...(f.etage < -1 && { etage: f.etage }) };
}
/** Tous ceux du moment, y compris ceux qui sont bloqués. */
export const travauxEtages = (m: Monde): Travail[] => {
  const mt = m.sim.montagne!;
  return [...(mt.effondrement ? [EFFONDREMENT] : []), ...mt.filons!.filter((f) => f.reste > 0).map(cleFilon)].flatMap((id) => travailEtage(m, id) ?? []);
};
/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export function ouvrerEtage(m: Monde, t: Travail, heures: number, _soin: number): boolean {
  const id = t.cle.slice('d:etage/'.length);
  const e = m.sim.montagne!.effondrement;
  if (id === EFFONDREMENT) {
    if (!e) return true;
    const fait = Math.min(EFFONDRER.heures, e.fait + heures);
    noterMine(m, { effondrement: { ...e, fait } });
    return fait >= EFFONDRER.heures;
  }
  const f = filonDeLaCle(m.sim.montagne!.filons, id);
  return !f || f.reste <= 0 || frapper(m, f, heures);
}
/** Pourquoi il n'avance pas, en une phrase ; null : il peut se faire. `sauf` : la personne qui demande. L'outil est déjà vérifié. */
export function blocageEtage(m: Monde, t: Travail, sauf?: string): string | null {
  const f = filonDeLaCle(m.sim.montagne!.filons, t.cle.slice('d:etage/'.length));
  return f && !m.sim.personnes.some((p) => (sauf === undefined || p.id === sauf) && saitFrapper(p, f.ressource)) ? quiFrappe(f.ressource) : null;
}
const morceauxDits = (n: number, r: IdRessource): string => `${n} ${RESSOURCES[r].compte[n > 1 ? 1 : 0]}`;
export function alertesEtages(m: Monde): Alerte[] {
  const res: Alerte[] = [];
  const mt = m.sim.montagne!;
  for (const f of mt.filons!) {
    const la = f.reste > 0 && !filonQuiTombe(m, f) ? devantLeFilon(m.etat, f) : null;
    if (!la) continue;
    if (!m.sim.personnes.some((p) => saitFrapper(p, f.ressource))) res.push({ id: `filon:${f.etage}/${f.bloc}`, niveau: 'info', phrase: quiFrappe(f.ressource), ou: la.ou });
    else if (f.reste >= tailleDuFilon(f)) res.push({ id: `filon:${f.etage}/${f.bloc}`, niveau: 'info', phrase: `La galerie touche un filon : ${morceauxDits(morceaux(f.reste), f.ressource)}.`, ou: la.ou });
  }
  const e = mt.effondrement;
  if (e && e.fait >= EFFONDRER.heures) {
    const dedans = quiEstDedans(m, zoneDe(m.etat, e));
    if (dedans.length) res.push({ id: 'effondrement', niveau: 'info', phrase: `La mine attend, pour tomber, que tout le monde soit sorti : ${dedans.map((p) => p.nom).join(', ')}.`, ou: { x: e.x + 0.5, y: e.y + 0.5 }, personneId: dedans[0]!.id });
  }
  return res;
}

// ───────────── Donner un ordre au fond ─────────────

/** Un ordre direct, comme `ordonner` : à la suite de ses autres ouvrages, ou tout de suite pour un déplacement. */
const commanderA = (etat: EtatJeu, personneId: string, quoi: (m: Monde, p: Personne) => { raison: string } | { genre: 'aller'; lieu: Vec; vers?: string } | { genre: 'travailler'; cle: string }): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.personnes.find((x) => x.id === personneId);
    if (!p) return { raison: 'Cette personne n’est plus là.' };
    if (p.statut === 'libre') return { raison: `${p.nom} n’est pas à ton service et mène sa propre vie.` };
    if (!m.sim.montagne?.filons) return { raison: 'On ne sait pas encore descendre sous la montagne.' };
    const o = quoi(m, p);
    if ('raison' in o) return o;
    if (p.ordres.length >= ORDRES_MAX) return { raison: attendsLaFin(p) };
    if (o.genre === 'travailler' && p.ordres.some((x) => x.cle === o.cle)) return undefined;
    const transmis = entend(m, p, ID_JOUEUR);
    const ordre = { ...o, id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis };
    remplacer(m.sim.personnes, { ...p, ordres: o.genre === 'aller' ? [ordre, ...p.ordres.filter((x) => x.genre !== 'aller')] : [...p.ordres, ordre], ...(transmis && p.activite.halte && { activite: OISIF }) });
    return transmis ? undefined : { avis: pasEntendu(p) };
  });
/** « Exploiter ce filon » : `filonId`, celui de `VueFilon.id`. Sans ordre, un mineur sans autre ouvrage y va de lui-même. */
export const exploiterFilon = (etat: EtatJeu, personneId: string, filonId: string): ResultatTache =>
  commanderA(etat, personneId, (m, p) => {
    const t = travailEtage(m, filonId);
    const f = filonDeLaCle(m.sim.montagne!.filons, filonId);
    if (f && filonQuiTombe(m, f)) return { raison: 'Cette mine va s’effondrer : on n’y pioche plus.' };
    if (!t || t.genre !== 'extraire') return { raison: 'Ce filon est épuisé.' };
    const raison = blocageEtage(m, t, p.id);
    return raison !== null ? { raison } : { genre: 'travailler', cle: t.cle };
  });
/** L'envoyer dans une galerie, à cet étage. Pour le personnage du joueur, un simple toucher : `allerA(etat, point, etage)`. */
export const envoyerAEtage = (etat: EtatJeu, personneId: string, point: Vec, etage: number): ResultatTache =>
  commanderA(etat, personneId, (m) => (creuseEn(m.etat, point, etage) ? { genre: 'aller', lieu: { x: point.x, y: point.y }, ...allerAEtage(etage) } : { raison: 'On ne peut pas se tenir à cet endroit.' }));

// ───────────── Faire effondrer ─────────────

/** Une mine d'un seul tenant : ses galeries et ses puits, à tous les étages. */
interface Zone {
  /** Par étage, les cases « x,y ». */
  cases: ReadonlyMap<number, ReadonlySet<string>>;
  puits: readonly PuitsMine[];
}
function zoneDe(etat: EtatJeu, entree: Case): Zone {
  const puits = etat.simulation!.montagne!.puits ?? [];
  const cases = new Map<number, Set<string>>();
  const pris = new Set<PuitsMine>();
  const voir = (c: Case, etage: number): void => {
    let la = cases.get(etage);
    if (la?.has(cleRoche(c.x, c.y))) return;
    if (!la) cases.set(etage, (la = new Set()));
    const suite = galerieDe(etat, c, etage);
    for (const k of suite) la.add(k);
    for (const p of puits) if (!pris.has(p) && (p.de === etage || p.de - 1 === etage) && suite.has(cleRoche(p.x, p.y))) {
      pris.add(p);
      voir(p, p.de === etage ? etage - 1 : p.de);
    }
  };
  voir(entree, -1);
  return { cases, puits: [...pris] };
}
let tombante: { creusees: unknown; puits: unknown; x: number; y: number; blocs: ReadonlySet<string> } | null = null;
/** Ce filon est-il dans la mine que l'on fait effondrer ? */
function filonQuiTombe(m: Pick<Monde, 'sim' | 'etat'>, f: { etage: number; bloc: string }): boolean {
  const { effondrement: e, creusees, puits } = m.sim.montagne!;
  if (!e) return false;
  if (tombante?.creusees !== creusees || tombante.puits !== puits || tombante.x !== e.x || tombante.y !== e.y) tombante = { creusees, puits, x: e.x, y: e.y, blocs: blocsDe(zoneDe(m.etat, e)) };
  return tombante.blocs.has(`${f.etage}/${f.bloc}`);
}
const dansLaZone = (z: Zone, p: Vec & { etage?: number }): boolean => !!z.cases.get(p.etage ?? -1)?.has(cleRoche(Math.floor(p.x), Math.floor(p.y)));
const quiEstDedans = (m: Pick<Monde, 'sim'>, z: Zone): Personne[] => m.sim.personnes.filter((p) => dansLaZone(z, p));
/** L'entrée d'une mine et l'endroit où l'on se tient devant ; null : ce n'en est pas une. */
function boucheDe(etat: EtatJeu, c: Case): { entree: Case; dehors: Vec } | null {
  const zone = galerieDe(etat, c);
  let mieux: { entree: Case; dehors: Vec } | null = null;
  let d = Infinity;
  for (const b of roche(etat)?.bouches ?? []) {
    const entree = { x: Math.floor(b.x - Math.cos(b.angle) / 2), y: Math.floor(b.y - Math.sin(b.angle) / 2) };
    const e = Math.hypot(entree.x - c.x, entree.y - c.y);
    if (b.de === 'galerie' && zone.has(cleRoche(entree.x, entree.y)) && e < d) [mieux, d] = [{ entree, dehors: { x: b.x + Math.cos(b.angle) / 2, y: b.y + Math.sin(b.angle) / 2 } }, e];
  }
  return mieux;
}
/** L'entrée d'une mine telle qu'on la voit : le milieu de son seuil, vers où elle s'ouvre, et sa largeur en cases. Pour l'éboulis, ici et dans le moteur. */
export function seuilDeMine(etat: EtatJeu, e: Vec): { x: number; y: number; angle: number; largeur: number } {
  const loin = (b: Vec): number => Math.hypot(b.x - Math.floor(e.x) - 0.5, b.y - Math.floor(e.y) - 0.5);
  const b = [...(roche(etat)?.bouches ?? [])].filter((q) => q.de === 'galerie').sort((p, q) => loin(p) - loin(q))[0] ?? { x: Math.floor(e.x) + 0.5, y: Math.floor(e.y) + 0.5, angle: 0 };
  const { cases } = creuseDe(etat);
  const sous = (x: number, y: number): boolean => { const c = cases.get(cleRoche(x, y)); return !!c && c.forme !== 'carriere'; };
  const [ax, ay] = [Math.round(Math.cos(b.angle)), Math.round(Math.sin(b.angle))];
  const c = { x: Math.floor(b.x - ax * 0.5), y: Math.floor(b.y - ay * 0.5) };
  const ici = (k: number): boolean => sous(c.x - ay * k, c.y + ax * k) && !sous(c.x - ay * k + ax, c.y + ax * k + ay);
  let [k0, k1] = [0, 0];
  while (k0 > -4 && ici(k0 - 1)) k0--;
  while (k1 < 4 && ici(k1 + 1)) k1++;
  const m = (k0 + k1) / 2;
  return { x: b.x - ay * m, y: b.y + ax * m, angle: b.angle, largeur: k1 - k0 + 1 };
}
/** Où attendre quelqu'un qui est au fond (−2 à −5) : devant l'entrée par où il remontera. Null : il est en haut, ou rien ne l'y ramène. */
export function devantSaMine(m: Pick<Monde, 'sim' | 'etat'>, p: Vec & { etage?: number }): Vec | null {
  if (p.etage === undefined || p.etage >= -1 || !m.sim.montagne?.puits) return null;
  let ici: Vec & { etage?: number } = p;
  for (let n = 0; n < 60; n++) {
    const v = prochainPuits(m, ici, { x: ici.x, y: ici.y });
    if (!v) return null;
    if (v.vers >= -1) return devantLaBouche(m.etat, { x: v.puits.x, y: v.puits.y });
    ici = { x: v.puits.x + 0.5, y: v.puits.y + 0.5, etage: v.vers };
  }
  return null;
}
const devantLaBouche = (etat: EtatJeu, e: Case): Vec | null => boucheDe(etat, e)?.dehors ?? null;

export interface ApercuEffondrement {
  possible: boolean;
  /** Pourquoi c'est refusé. */
  raison?: string;
  /** Ce que l'on récupère : la moitié des étais, des échelles et des lanternes, et les tas encore dedans, posés devant l'entrée. */
  rendu: Contenu;
  tas: Contenu;
  /** Le minerai encore dans la roche : il sera perdu. Ce n'est pas un refus : `avertit` est la phrase à montrer avant de demander si l'on est sûr. */
  restes: Contenu;
  avertit?: string;
  /** Ce que l'on perd : cases refermées et échelles, étage par étage. */
  galeries: readonly { etage: number; cases: number }[];
  puits: number;
  /** Elle traverse la montagne : le passage se ferme. */
  traverse: boolean;
  /** Qui est encore dedans : on attendra qu'ils sortent. */
  dedans: readonly string[];
}
const somme = (l: readonly Contenu[]): Contenu => l.reduce((s, c) => entrees(c).reduce((r, [k, q]) => changer(r, k, q), s), {} as Contenu);
/** La moitié de ce qu'il a fallu, en choses entières ; une torche a brûlé, une lanterne se reprend. */
function rendu(z: Zone): Contenu {
  let r: Contenu = {};
  const ajouter = (k: IdRessource, q: number): void => { if (q >= 1) r = changer(r, k, Math.floor(q)); };
  let bois = z.puits.length * PUITS_MINE.echelle;
  let lanternes = 0;
  for (const [etage, cases] of z.cases) {
    const f = ETAGES_MINE[etage]!;
    bois += Math.floor(cases.size / ROCHE.galerie.tous) * f.etais;
    if (f.lumiere?.sorte === 'lanterne') lanternes += Math.floor(cases.size / f.lumiere.tous);
  }
  ajouter('bois', bois * EFFONDRER.rendu);
  for (const k of ['fer', 'bougies'] as const) ajouter(k, lanternes * EFFONDRER.rendu);
  return r;
}
const RIEN_A_TOMBER: Omit<ApercuEffondrement, 'raison'> = { possible: false, rendu: {}, tas: {}, restes: {}, galeries: [], puits: 0, traverse: false, dedans: [] };
/** Une demeure ou une carrière garderait-elle une sortie si l'on refermait cette mine ? Personne ne doit y rester enfermé. */
function enfermerait(etat: EtatJeu, z: Zone): boolean {
  const ote = z.cases.get(-1)!;
  const mt = etat.simulation!.montagne!;
  const apres: EtatJeu = { ...etat, simulation: { ...etat.simulation!, montagne: { ...mt, creusees: creuseesA(etat).filter((c) => !ote.has(cleRoche(c.x, c.y))) } } };
  const { cases } = creuseDe(apres);
  const portes = facadesDe(apres).portes.map((p) => cleRoche(Math.floor(p.x - Math.cos(p.angle) / 2), Math.floor(p.y - Math.sin(p.angle) / 2)));
  const ouvertes = new Set(portes);
  for (const [k, c] of cases) if (c.forme !== 'salle' && voisines(c).some((v) => !estRoche(etat, v.x, v.y))) ouvertes.add(k);
  for (const k of ouvertes) { const c = cases.get(k)!; for (const v of voisines(c)) { const n = cleRoche(v.x, v.y); if (cases.has(n)) ouvertes.add(n); } }
  return [...cases.keys()].some((k) => !ouvertes.has(k));
}
/** Ce que l'on récupère et ce que l'on perd à faire tomber la mine où est ce point (son entrée, ou une de ses galeries du premier étage). À montrer avant de demander si l'on est sûr. */
export function apercuEffondrement(etat: EtatJeu, point: Vec): ApercuEffondrement {
  const mt = etat.simulation?.montagne;
  const c = { x: Math.floor(point.x), y: Math.floor(point.y) };
  const non = (raison: string): ApercuEffondrement => ({ ...RIEN_A_TOMBER, raison });
  if (!mt?.filons) return non('On ne sait pas encore faire effondrer une mine.');
  // On touche l'entrée d'un peu à côté.
  const la = [c, ...voisines(c)].map((q) => boucheDe(etat, q)).find((x) => x !== null);
  if (!la) return non('Touche l’entrée d’une mine.');
  const s = etat.simulation!;
  const z = zoneDe(etat, la.entree);
  const premier = z.cases.get(-1)!;
  const blocs = blocsDe(z);
  const restes = somme(mt.filons.filter((f) => f.reste > 0 && blocs.has(`${f.etage}/${f.bloc}`)).map((f) => ({ [f.ressource]: morceaux(f.reste) })));
  const n = entrees(restes).reduce((t, [, q]) => t + q, 0);
  const enCours = mt.projets.some((p) => p.cases.some((q) => [q, ...voisines(q)].some((v) => z.cases.get(p.etage ?? -1)?.has(cleRoche(v.x, v.y)))));
  const attele = s.attelage && [...s.attelage.betes, ...s.attelage.charrettes].some((b) => dansLaZone(z, { x: b.x, y: b.y }));
  const raison = mt.effondrement ? 'Une mine est déjà en train de tomber : attends qu’elle soit refermée.'
    : enCours ? 'On y creuse encore : arrête d’abord ce chantier.'
    : attele ? 'Fais d’abord sortir la bête ou la charrette.'
    : enfermerait(etat, z) ? 'Cette mine est la seule sortie d’une demeure ou d’une carrière.' : undefined;
  return {
    possible: raison === undefined, ...(raison !== undefined && { raison }), restes,
    ...(n > 0 && { avertit: `Il reste ${entrees(restes).map(([r, q]) => morceauxDits(q, r)).join(', ')} dans cette mine : ${n > 1 ? 'ils seront perdus' : 'il sera perdu'}.` }),
    rendu: rendu(z), tas: somme(s.stocks.filter((x) => x.genre === 'sol' && dansLaZone(z, x)).map((x) => x.contenu)),
    galeries: [...z.cases].map(([etage, l]) => ({ etage, cases: l.size })).sort((a, b) => b.etage - a.etage), puits: z.puits.length,
    traverse: (roche(etat)?.bouches ?? []).filter((b) => b.de === 'galerie' && premier.has(cleRoche(Math.floor(b.x - Math.cos(b.angle) / 2), Math.floor(b.y - Math.sin(b.angle) / 2)))).length > 1,
    dedans: quiEstDedans({ sim: s as Monde['sim'] }, z).map((p) => p.nom),
  };
}
/** Les blocs de roche touchés, « étage/bloc ». */
const blocsDe = (z: Zone): Set<string> => new Set([...z.cases].flatMap(([e, l]) => [...l].map((k) => `${e}/${blocDeCle(k)}`)));
const blocDeCle = (k: string): string => { const [x, y] = k.split(',').map(Number) as [number, number]; return blocDe({ x, y }); };
/** « Faire effondrer », une fois la question confirmée. Quatre heures d'ouvrage à l'entrée, puis elle tombe dès que tout le monde est sorti. */
export const faireEffondrer = (etat: EtatJeu, point: Vec): ResultatTache =>
  commander(etat, (m) => {
    const a = apercuEffondrement(m.etat, point);
    if (!a.possible) return { raison: a.raison! };
    const c = { x: Math.floor(point.x), y: Math.floor(point.y) };
    const { entree } = [c, ...voisines(c)].map((q) => boucheDe(m.etat, q)).find((x) => x !== null)!;
    ecrire(m, { effondrement: { x: entree.x, y: entree.y, fait: 0 } });
    return undefined;
  });
/** Tant qu'elle n'est pas tombée, on peut encore y renoncer. */
export const annulerEffondrement = (etat: EtatJeu): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.montagne?.effondrement) return { raison: 'Aucune mine ne va s’effondrer.' };
    oublierEffondrement(m, {});
    return undefined;
  });
function oublierEffondrement(m: Monde, o: Parameters<typeof ecrire>[1]): void {
  const { effondrement: _effondrement, ...reste } = m.sim.montagne!;
  m.sim.montagne = reste;
  ecrire(m, o);
}
/** L'entrée est prête à tomber : on fait sortir ceux qui n'ont rien à y faire, et l'on attend les autres. */
function attendreEtEffondrer(m: Monde): void {
  const e = m.sim.montagne!.effondrement!;
  const la = boucheDe(m.etat, e);
  if (!la) return oublierEffondrement(m, {});
  if (e.fait < EFFONDRER.heures - 1e-9) return;
  const z = zoneDe(m.etat, e);
  const dedans = quiEstDedans(m, z);
  for (const p of dedans) if (!p.echelle && (p.activite.genre === 'oisif' || p.activite.genre === 'vaquer')) remplacer(m.sim.personnes, { ...p, chemin: [], activite: { genre: 'se_deplacer', etape: 'aller', lieu: { ...la.dehors, portee: 0.75 }, reste: 20 } });
  const attele = m.sim.attelage && [...m.sim.attelage.betes, ...m.sim.attelage.charrettes].some((b) => dansLaZone(z, { x: b.x, y: b.y }));
  if (!dedans.length && !attele) effondrer(m, z, la.dehors);
}
/** La roche se referme : tout ce qui était dedans est devant l'entrée, et chaque bloc touché se tirera au sort de nouveau. */
function effondrer(m: Monde, z: Zone, dehors: Vec): void {
  const mt = m.sim.montagne!;
  const tirages: Record<string, number> = { ...mt.tirages };
  const blocs = blocsDe(z);
  for (const b of blocs) tirages[b] = (tirages[b] ?? 0) + 1;
  const tas = m.sim.stocks.filter((s) => s.genre === 'sol' && dansLaZone(z, s));
  const puits = (mt.puits ?? []).filter((p) => !z.puits.includes(p));
  const tombees = (mt.eboulis ?? []).filter((q) => m.jour - q.jour < EBOULIS_JOURS);
  oublierEffondrement(m, {
    creusees: mt.creusees.filter((c) => !z.cases.get(c.etage ?? -1)?.has(cleRoche(c.x, c.y)) || c.forme !== 'galerie'), puits,
    filons: mt.filons!.filter((f) => !blocs.has(`${f.etage}/${f.bloc}`)), tirages, revision: (mt.revision ?? 0) + 1,
    eboulis: [...tombees, { ...seuilDeMine(m.etat, mt.effondrement!), jour: m.jour }],
  });
  for (const { id } of tas) {
    // Ce que l'on vient de sortir a pu rejoindre ce tas-ci, au seuil : on le relit, sinon on le perdrait avec lui.
    const s = stockDe(m, id)!;
    const { etage: _etage, ...libre } = s;
    // Un sac bien emballé ou un chargement sortent tels quels.
    if (s.baluchon || s.charrette) remplacer(m.sim.stocks, { ...libre, x: dehors.x, y: dehors.y });
    else {
      retirer(m.sim.stocks, s.id);
      for (const [r, q] of entrees(s.contenu)) poserASol(m, r, q, dehors.x, dehors.y);
    }
  }
  rendre(m, rendu(z), 1, dehors.x, dehors.y);
}

// ───────────── L'écran ─────────────

/** Un niveau d'un lieu qui en a plusieurs : la mine aujourd'hui, les étages et les sous-sols d'une maison plus tard. 0 : dehors, ou le rez-de-chaussée. */
export interface NiveauDeLieu {
  n: number;
  nom: string;
  /** Combien de gens y sont. */
  gens: number;
  /** On y creuse, ou l'on y bâtit, en ce moment. */
  ouvrage?: true;
}
/** Ce qu'il faut à un sélecteur d'étage, quel que soit le lieu : `lieu` et `n` vont tels quels dans `Affichage.etage`. */
export interface SelecteurDEtage {
  lieu: string;
  /** De haut en bas. */
  niveaux: readonly NiveauDeLieu[];
}
/** Les flèches : l'étage d'au-dessus et celui d'en dessous, ou null au bout. */
export function fleches(s: SelecteurDEtage, n: number): { haut: number | null; bas: number | null } {
  const [dessus, dessous] = [s.niveaux.filter((x) => x.n > n), s.niveaux.filter((x) => x.n < n)];
  return { haut: dessus.length ? Math.min(...dessus.map((x) => x.n)) : null, bas: dessous.length ? Math.max(...dessous.map((x) => x.n)) : null };
}
export interface VueFilon {
  /** À donner à `exploiterFilon`. */
  id: string;
  ressource: IdRessource;
  /** Où l'on se tient, et le mur que l'on frappe. */
  x: number;
  y: number;
  mur?: Vec;
  /** Morceaux qui restent, et morceaux quand il était neuf. */
  reste: number;
  taille: number;
  /** Personne ici ne sait l'exploiter : la phrase à montrer. */
  raison?: string;
}
export interface VueEtage {
  n: number;
  galeries: readonly Case[];
  etais: readonly { x: number; y: number; angle: number }[];
  lumieres: readonly { x: number; y: number; sorte: 'torche' | 'lanterne' }[];
  /** Percés dans ce plancher, pour descendre ; et le pied des échelles qui remontent. */
  puits: readonly Case[];
  echelles: readonly Case[];
  /** Ouverts et pas encore vides. */
  filons: readonly VueFilon[];
  /** Tas à terre de cet étage : leurs identifiants dans `stocks`. */
  tas: readonly string[];
  /** Galeries et puits en chantier. `part` : ce qui est fait de tout l'ouvrage, 0..1 ; `front` : la case attaquée. */
  chantiers: readonly { id: string; genre: 'galerie' | 'puits'; reste: readonly Case[]; front?: Case; part: number }[];
}
/** Les étages, pour l'écran et le moteur. */
export interface VueEtages {
  /** Étages où quelque chose est creusé, de −1 au plus profond. */
  creuses: readonly number[];
  selecteur: SelecteurDEtage;
  /** De −1 au plus profond, un par étage creusé. La surface (0) n'y est pas ; les demeures et les bouches sont dans `roche(etat)`. */
  etages: readonly VueEtage[];
  /** L'étage où est chacun, par identifiant : 0 dehors. Ceux qui grimpent sont à l'étage qu'ils quittent. */
  ou: Readonly<Record<string, number>>;
  /** Une mine que l'on fait tomber : son entrée, la part de l'ouvrage faite, et qui l'on attend. */
  effondrement?: { x: number; y: number; part: number; attend: readonly string[] };
}
type Fixe = Pick<VueEtage, 'galeries' | 'etais' | 'lumieres'>;
const fixes = new WeakMap<readonly CaseCreusee[], Fixe>();
/** Ce qui ne change qu'en creusant : le même objet d'une image à l'autre. */
function fixeDe(etat: EtatJeu, n: number): Fixe {
  const l = creuseesA(etat, n);
  let f = fixes.get(l);
  if (f) return f;
  const { cases } = creuseDe(etat, n);
  const galeries = l.filter((c) => c.forme === 'galerie');
  const lum = ETAGES_MINE[n]!.lumiere;
  const long = (c: Case): number => (cases.has(cleRoche(c.x + 1, c.y)) || cases.has(cleRoche(c.x - 1, c.y)) ? 0 : Math.PI / 2);
  f = {
    galeries: galeries.map(({ x, y }) => ({ x, y })), etais: galeries.filter((_, i) => i % ROCHE.galerie.tous === 0).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5, angle: long(c) })),
    lumieres: lum ? galeries.filter((_, i) => i % lum.tous === 0).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5, sorte: lum.sorte })) : [],
  };
  if (l.length) fixes.set(l, f);
  return f;
}
/** Lue par `lireEtages` (`lectures.ts`) ; null : réglage éteint. */
export function vueEtages(m: Monde): VueEtages | null {
  const mt = m.sim.montagne;
  if (!mt?.filons) return null;
  const { etat } = m;
  const creuses = [...new Set(mt.creusees.map((c) => c.etage ?? -1))].sort((a, b) => b - a);
  const ou = Object.fromEntries(m.sim.personnes.map((p) => [p.id, etageDe(etat, p)]));
  const etages = creuses.map((n): VueEtage => ({
    n, ...fixeDe(etat, n),
    puits: (mt.puits ?? []).filter((p) => p.de === n).map(({ x, y }) => ({ x, y })), echelles: (mt.puits ?? []).filter((p) => p.de - 1 === n).map(({ x, y }) => ({ x, y })),
    filons: mt.filons!.filter((f) => f.etage === n && f.reste > 0).flatMap((f): VueFilon[] => {
      const la = devantLeFilon(etat, f);
      return la ? [{ id: cleFilon(f), ressource: f.ressource, ...la.ou, ...(la.regard && { mur: la.regard }), reste: morceaux(f.reste), taille: tailleDuFilon(f), ...(!m.sim.personnes.some((p) => saitFrapper(p, f.ressource)) && { raison: quiFrappe(f.ressource) }) }] : [];
    }),
    tas: m.sim.stocks.filter((s) => s.genre === 'sol' && etageDe(etat, s) === n).map((s) => s.id),
    chantiers: mt.projets.filter((p) => (p.etage ?? -1) === n && p.forme === 'galerie').map((p) => {
      const reste = resteDeRoche(etat, p.id) ?? [];
      const fait = p.cases.length - reste.length + (reste[0] ? (m.sim.chantiers.find((c) => c.id === p.id)?.fait ?? 0) / reste[0].heures : 0);
      return { id: p.id, genre: p.puits ? 'puits' as const : 'galerie' as const, reste: reste.map((x) => x.cases![0]!), ...(reste[0] && { front: reste[0].cases![0]! }), part: Math.min(1, fait / p.cases.length) };
    }),
  }));
  const e = mt.effondrement;
  return {
    creuses, etages, ou,
    selecteur: { lieu: 'montagne', niveaux: [0, ...creuses].map((n) => ({ n, nom: n === 0 ? 'Dehors' : `Étage −${-n}`, gens: Object.values(ou).filter((x) => x === n).length, ...(etages.find((x) => x.n === n)?.chantiers.length && { ouvrage: true as const }) })) },
    ...(e && { effondrement: { x: e.x, y: e.y, part: Math.min(1, e.fait / EFFONDRER.heures), attend: e.fait >= EFFONDRER.heures ? quiEstDedans(m, zoneDe(etat, e)).map((p) => p.nom) : [] } }),
  };
}
export interface ActionEtage {
  id: 'puits' | 'galerie' | 'effondrer';
  /** « Creuser vers le bas ». */
  nom: string;
  possible: boolean;
  raison?: string;
  /** Heures d'une personne du métier : pour le puits, pour une case, ou à l'entrée. */
  heures: number;
}
/** Ce qu'on propose en touchant une galerie, à l'étage que l'on montre. `puits` : `creuserPuits` ; `galerie` : un pinceau (`trierRoche`, `creuser`, avec l'étage) ; `effondrer` : montrer `apercuEffondrement`, puis `faireEffondrer`. */
export function actionsEtage(etat: EtatJeu, point: Vec, etage: number): ActionEtage[] {
  if (!etat.simulation?.montagne?.filons || !ETAGES_MINE[etage] || creuseEn(etat, point, etage)?.forme !== 'galerie') return [];
  const p = trierPuits(etat, point, etage);
  const e = etage === -1 ? apercuEffondrement(etat, point) : null;
  const tombe = etage === -1 && mineQuiTombe(etat).has(cleRoche(Math.floor(point.x), Math.floor(point.y)));
  return [
    { id: 'puits', nom: 'Creuser vers le bas', possible: p.possible, ...(p.raison !== undefined && { raison: p.raison }), heures: p.devis.heures },
    { id: 'galerie', nom: 'Prolonger la galerie', possible: !tombe, ...(tombe && { raison: 'Cette mine va s’effondrer : on n’y creuse plus.' }), heures: ETAGES_MINE[etage]!.heures },
    ...(e ? [{ id: 'effondrer' as const, nom: 'Faire effondrer', possible: e.possible, ...(e.raison !== undefined && { raison: e.raison }), heures: EFFONDRER.heures }] : []),
  ];
}
