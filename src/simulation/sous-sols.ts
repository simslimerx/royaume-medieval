import type { EtatJeu } from '../jeu/contrat';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import { boutLiaison, niveauxDeLiaison } from '../modele/chantier-etages';
import { GRENIER, etageDe, estCommence, planDuNiveau } from '../modele/etages-maison';
import { centreDeGravite, versMonde } from '../modele/geometrie';
import { poserOuvertureAuPoint } from '../modele/ouvertures-murs';
import { type PlanMaison, placerOuvertures, segmentsMur } from '../modele/plan';
import { brancherTerresDeFamille, casesDuPlan, casesDuSousSol } from '../modele/sous-sol-terrain';
import { caseDe, cleCase } from '../modele/sols-dedans';
import { hacher } from '../rendu/alea';
import { decaler } from '../rendu/formes';
import type { Vec } from '../rendu/contrat';
import type { But } from './chemin';
import type { BatiMaison, Chantier, Contenu, Stock } from './contrat';
import type { Creusements } from './creusements-etat';
import { AU_FRAIS, AU_SEC, GARDE_A_SA_PLACE, HERBES_AU_SEC, SORTIE, VIN_SOUS_TERRE, heuresAuMetre } from './donnees/sous-sols';
import { estAcheve } from './etages-acheve';
import { niveauxBatis, origineDe } from './etages-maisons';
import { batiMaisonDe } from './bati';
import { chezUneFamille } from './familles-union';
import { coutEn, grilleDe } from './grille';
import { type Monde, entrees, memoireDe, noter } from './monde';
import { niveauDuSol, solDuNiveau } from './niveaux-grille';
import { PASSAGE_DE_CHANTIER } from './portes';
import { poserASol } from './stocks';
import { carre, casesCreusees, creusementsDe, enPlages, sousSolsActifs, trouDe } from './trous';

/**
 * Creuser sous une maison. Le chantier est celui du niveau (`m^-1`, `etages-maisons.ts`) ; ses « fondations » sont la fouille : on ouvre la terre mètre
 * carré par mètre carré, depuis le pied de l'escalier, et l'on descend par une échelle de chantier tant que la vraie n'est pas bâtie. Puis viennent les
 * murs, le plancher, les portes et l'escalier. La pierre reste en bas jusqu'à ce que quelqu'un la porte à l'entrepôt, ou dehors s'il n'y en a pas.
 */
brancherTerresDeFamille((etat, x, y) => chezUneFamille(etat, x, y));

/** La partie et le plan de travail le savent aussitôt : la marche lit le trou. */
function ecrire(m: Monde, creusements: Creusements): void {
  m.sim.demeures = { ...m.sim.demeures!, creusements };
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, demeures: m.sim.demeures } };
}
function ouvrir(m: Monde, n: number, cases: Iterable<number>): void {
  const la = new Set([...casesCreusees(m.etat, n), ...cases]);
  const { trous = [], ...reste } = creusementsDe(m.etat) ?? {};
  ecrire(m, { ...reste, trous: [...trous.filter((t) => t.n !== n), { n, plages: enPlages(la) }].sort((a, b) => b.n - a.n) });
}

// ───────────── Le poste « creuser » ─────────────

/** Sa clé dans le registre du niveau : des mètres carrés ouverts. */
export const CLE_CREUSER = 'fondations/creuser/terre';
/** Un quart de mètre carré : une case. */
const CASE = 0.25;
export const posteCreuser = (h: PlanMaison): { cle: string; quantite: number; heures: number } | null => {
  const o = origineDe(h);
  return o && o.n < 0 ? { cle: CLE_CREUSER, quantite: casesDuPlan(h).size * CASE, heures: heuresAuMetre(o.n) } : null;
};
/** Ce chantier en est-il à creuser ? */
export const enFouille = (c: Pick<Chantier, 'etape'>, h: PlanMaison | undefined): boolean => c.etape === 'fondations' && (h ? (origineDe(h)?.n ?? 0) : 0) < 0;
/** Accorde le registre de chaque sous-sol au terrain : ce qui est déjà creusé là n'est plus à creuser. Sans ce réglage, tout l'est. */
export function accorderFouilles(m: Monde, neuf: (h: PlanMaison) => BatiMaison): void {
  const vus = m.etat.maisons.flatMap((h) => niveauxBatis(h).filter((v) => origineDe(v)!.n < 0));
  if (!vus.length) return;
  for (const v of vus) {
    const { n } = origineDe(v)!;
    const cases = casesDuPlan(v);
    const la = casesCreusees(m.etat, n);
    const q = (sousSolsActifs(m.etat) ? [...cases].filter((k) => la.has(k)).length : cases.size) * CASE;
    const b = m.sim.batis!.find((x) => x.id === v.id);
    if (Math.abs((b?.postes[CLE_CREUSER] ?? 0) - q) < 1e-6) continue;
    const { [CLE_CREUSER]: _avant, ...postes } = b?.postes ?? {};
    const suivant = { ...(b ?? neuf(v)), postes: { ...postes, ...(q > 0 && { [CLE_CREUSER]: q }) } };
    m.sim.batis = b ? m.sim.batis!.map((x) => (x === b ? suivant : x)) : [...m.sim.batis!, suivant];
  }
}
/** Le sous-sol n'est plus là, démoli ou ôté : ce qui y était par terre remonte, au même endroit. Rien ne se perd sous la terre. */
export function remonterLesTas(m: Monde): void {
  const perdus = m.sim.stocks.filter((s) => { const n = s.genre === 'sol' && (s.etage ?? 0) > 0 ? niveauDuSol(s.etage) : 0; return n < 0 && !m.etat.maisons.some((h) => casesDuSousSol(h, n).has(cleCase(Math.floor(s.x * 2), Math.floor(s.y * 2)))); });
  if (!perdus.length) return;
  const sans = ({ etage: _e, ...s }: Stock): Stock => s;
  m.sim.stocks = m.sim.stocks.flatMap((s) => (perdus.includes(s) ? (s.baluchon ? [sans(s)] : []) : [s]));
  for (const s of perdus) if (!s.baluchon) for (const [r, q] of entrees(s.contenu)) poserASol(m, r, q, s.x, s.y);
}
/** Une maison déjà faite l'est jusqu'au fond : son trou est au terrain. */
export function creuserDAvance(m: Monde, maisons: readonly PlanMaison[]): void {
  if (!sousSolsActifs(m.etat)) return;
  for (const n of [-1, -2]) {
    const cases = maisons.flatMap((h) => (estCommence(h, n) ? [] : [...casesDuSousSol(h, n)]));
    if (cases.length) ouvrir(m, n, cases);
  }
}

// ───────────── Par où, et dans quel ordre ─────────────

/** L'échelle, l'escalier ou la trappe qui descend à ce niveau, le premier posé d'abord ; null : rien n'y mène. */
export const descenteDe = (bas: PlanMaison, n: number): { pied: Vec; tete: Vec; au: number } | null => {
  for (const x of bas.liaisons ?? []) {
    const l = niveauxDeLiaison(bas, x);
    const i = l.indexOf(n);
    if (i >= 0 && i < l.length - 1) return { pied: versMonde(bas, boutLiaison(x, 'pied')), tete: versMonde(bas, boutLiaison(x, 'tete')), au: l[i + 1]! };
  }
  return null;
};
interface Carre { ou: Vec; cases: readonly number[] }
const COTES = [[0, 1], [-1, 0], [1, 0], [0, -1]] as const;
const ordres = memoireDe<PlanMaison, readonly Carre[]>();
/** Ce qu'il reste à ouvrir, carré par carré, de proche en proche depuis ce qui est ouvert, ou depuis le pied de l'escalier. */
export function resteACreuser(etat: EtatJeu, v: PlanMaison): readonly Carre[] {
  const { bas, n } = origineDe(v)!;
  const creusees = casesCreusees(etat, n);
  return ordres(v, [bas, creusees], () => {
    const reste = new Map<Vec, number[]>();
    for (const k of casesDuPlan(v)) if (!creusees.has(k)) { const c = caseDe(k); const q = carre(Math.floor(c.x / 2), Math.floor(c.y / 2)); reste.set(q, [...(reste.get(q) ?? []), k]); }
    const voisins = (q: Vec): Vec[] => COTES.map(([dx, dy]) => carre(q.x + dx, q.y + dy));
    const res: Carre[] = [];
    const pris = new Set<Vec>();
    const suivre = (depart: readonly Vec[]): void => {
      const file = depart.filter((q) => reste.has(q) && !pris.has(q));
      for (const q of file) pris.add(q);
      for (const q of file) { res.push({ ou: q, cases: reste.get(q)! }); for (const w of voisins(q)) if (reste.has(w) && !pris.has(w)) { pris.add(w); file.push(w); } }
    };
    const d = descenteDe(bas, n);
    const pied = d && carre(Math.floor(d.pied.x), Math.floor(d.pied.y));
    const ouvert = trouDe(etat, bas, n);
    if (ouvert.length) suivre(ouvert.flatMap(voisins)); else if (pied) suivre([pied]);
    // Une pièce à part, ou un pied juste au bord : ce qui est le plus près ensuite.
    const loin = (q: Vec): number => (pied ? Math.hypot(q.x - pied.x, q.y - pied.y) : 0);
    while (res.length < reste.size) suivre([[...reste.keys()].filter((q) => !pris.has(q)).sort((a, b) => loin(a) - loin(b) || a.y - b.y || a.x - b.x)[0]!]);
    return res;
  });
}
const seuls = new WeakMap<PlanMaison, Map<string, PlanMaison>>();
/** Ce plan, réduit à une pièce. Le même à chaque appel : ses cases restent en mémoire. */
function seule(v: PlanMaison, id: string): PlanMaison {
  let m = seuls.get(v);
  if (!m) seuls.set(v, (m = new Map()));
  let r = m.get(id);
  if (!r) m.set(id, (r = { ...v, pieces: v.pieces.filter((p) => p.id === id) }));
  return r;
}
const au = (niveau: number): { etage?: number } => { const e = solDuNiveau(niveau); return e === undefined ? {} : { etage: e }; };
/** Où se tenir pour ce chantier de sous-sol ; null : personne n'y descend, faute d'escalier. `part` : ce qui est fait de l'étape. */
export function posteAuSousSol(etat: EtatJeu, c: Pick<Chantier, 'etape'>, v: PlanMaison, part: number): (Vec & { portee: number; etage?: number }) | null {
  const { bas, n } = origineDe(v)!;
  const d = descenteDe(bas, n);
  if (!d) return null;
  const g = grilleDe(etat, undefined, solDuNiveau(n)!);
  const la = (p: Vec): boolean => coutEn(g, p) > 0;
  const q = enFouille(c, v) ? resteACreuser(etat, v)[0]?.ou : undefined;
  if (q) {
    const m = { x: q.x + 0.5, y: q.y + 0.5 };
    // Rien n'est encore ouvert à côté : on entame d'en haut, du bord de l'escalier.
    const cote = COTES.map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })).find(la);
    return cote ? { ...cote, portee: 1.1, ...au(n) } : { ...d.tete, portee: 1.2, ...au(d.au) };
  }
  // Les murs et les portes le long du bord des pièces neuves, en faisant le tour ; le plancher, pièce par pièce. Toujours au milieu d'un mètre carré.
  const debout = batiMaisonDe(etat, v.id)?.debout;
  const la_ = debout?.pieces.length ? casesDuPlan(debout) : null;
  const neuves = la_ ? v.pieces.filter((x) => { const l = [...casesDuPlan(seule(v, x.id))]; return l.filter((k) => la_.has(k)).length < l.length / 2; }) : v.pieces;
  const points = (neuves.length ? neuves : v.pieces).flatMap((x) => (c.etape === 'sols' ? [centreDeGravite([x.contour])] : decaler(x.contour, -0.8).flatMap((a, i, t) => { const b = t[(i + 1) % t.length]!; return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]; })));
  const bons = points.map((p) => versMonde(v, p)).map((p) => ({ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 })).filter(la);
  const p = bons[Math.min(bons.length - 1, Math.floor(part * bons.length))] ?? d.pied;
  return { x: p.x, y: p.y, portee: 1.3, ...au(n) };
}
/** Personne ne peut y travailler : il manque de quoi descendre. */
export const sansDescente = (v: PlanMaison): boolean => { const o = origineDe(v); return !!o && o.n < 0 && !descenteDe(o.bas, o.n); };
export const PHRASE_SANS_DESCENTE = 'Rien ne descend à ce sous-sol : pose un escalier ou une échelle.';
/** Cette maison a-t-elle un sous-sol en travaux où rien ne descend ? */
export const sousSolSansDescente = (etat: EtatJeu, h: PlanMaison): boolean => sousSolsActifs(etat) && niveauxBatis(h).some((v) => sansDescente(v) && enTravaux(etat, h, origineDe(v)!.n));
/** Ce niveau de sous-sol est-il en travaux ? On y marche alors dans le trou, et l'on y descend par l'échelle de chantier. */
export function enTravaux(etat: EtatJeu, h: PlanMaison, n: number): boolean {
  if (n >= 0 || !sousSolsActifs(etat) || !etageDe(h, n) || estCommence(h, n)) return false;
  const v = niveauxBatis(h).find((x) => origineDe(x)!.n === n);
  const b = v && batiMaisonDe(etat, v.id);
  return !!v && (!b || !estAcheve(v, b.postes));
}

// ───────────── La terre s'ouvre ─────────────

const graineDe = (etat: EtatJeu): number => etat.carte?.graine ?? 0;
/** Ce qui sort d'un mètre carré du pays : toujours pareil au même endroit. `quart` : la case, de 0 à 3, où cela se trouve. */
export function sortieDe(etat: EtatJeu, q: Vec, n: number): { ressource: IdRessource; quart: number }[] {
  const g = graineDe(etat);
  const { pierre, autres } = SORTIE;
  const res: { ressource: IdRessource; quart: number }[] = [];
  const quart = (sel: number): number => Math.floor(hacher(g, q.x, q.y, sel - n) * 4);
  if ((((q.x + 2 * q.y + g - n) % pierre.sur) + pierre.sur) % pierre.sur < pierre.blocs) res.push({ ressource: 'pierre', quart: quart(811) });
  let tire = hacher(g, q.x, q.y, 821 - n);
  for (const { ressource, chance } of autres) {
    if (tire >= 0 && tire < chance && (ressource !== 'minerai_fer' || !!(etat.simulation?.fours ?? etat.simulation?.montagne?.filons))) res.push({ ressource, quart: quart(831) });
    tire -= chance;
  }
  return res;
}
/** Ce que donneraient ces cases, sans rien creuser. */
export function sortieDesCases(etat: EtatJeu, cases: Iterable<number>, n: number): Contenu {
  const res: Partial<Record<IdRessource, number>> = {};
  for (const k of cases) {
    const c = caseDe(k);
    const q = { x: Math.floor(c.x / 2), y: Math.floor(c.y / 2) };
    const ici = (c.x - 2 * q.x) + 2 * (c.y - 2 * q.y);
    for (const { ressource, quart } of sortieDe(etat, q, n)) if (quart === ici) res[ressource] = (res[ressource] ?? 0) + 1;
  }
  return res;
}
/** Une journée (en minutes de jeu) : le temps que la phrase reste. */
const DIRE = 24 * 60;
/** De l'argile, du sable, du charbon, du fer : on le dit, une seule fois par sorte sous une même maison. Pour s'en passer : ôter cet appel et `trouvailles`. */
function annoncer(m: Monde, v: PlanMaison, n: number, sort: Contenu, ou: Vec): void {
  const neuves = entrees(sort).map(([r]) => r).filter((r) => r !== 'pierre');
  if (!neuves.length) return;
  const la = casesCreusees(m.etat, n);
  const deja = sortieDesCases(m.etat, [...casesDuPlan(v)].filter((k) => la.has(k)), n);
  const dites = neuves.filter((r) => !deja[r]).map((ressource) => ({ pas: m.sim.pas, ressource, x: ou.x + 0.5, y: ou.y + 0.5 }));
  if (dites.length) { const c = creusementsDe(m.etat); ecrire(m, { trous: c?.trous ?? [], trouve: [...(c?.trouve ?? []).filter((t) => m.sim.pas - t.pas <= DIRE), ...dites] }); }
}
/** Ce que l'on vient de trouver en creusant. */
export const trouvailles = (m: Pick<Monde, 'etat' | 'sim'>): { ressource: IdRessource; phrase: string; ou: Vec }[] =>
  (m.sim.demeures?.creusements?.trouve ?? []).filter((t) => m.sim.pas - t.pas <= DIRE).map(({ ressource, x, y }) => ({ ressource, phrase: `En creusant, tu as trouvé ${TROUVE[ressource] ?? RESSOURCES[ressource].nom.toLowerCase()}.`, ou: { x, y } }));
const TROUVE: Partial<Record<IdRessource, string>> = { argile: 'de l’argile', sable: 'du sable', charbon: 'du charbon', minerai_fer: 'du minerai de fer' };
/**
 * Des heures de pioche. Chaque carré fini s'ouvre, et ce qu'il contenait est à terre, en bas. Rend les heures qui restent sur le carré entamé.
 * `poser` : `poserASol` (`stocks.ts`).
 */
export function piocher(m: Monde, v: PlanMaison, heures: number, poser: (r: IdRessource, q: number, p: Vec, etage: number) => void): number {
  const { n } = origineDe(v)!;
  for (let q = resteACreuser(m.etat, v)[0]; q; q = resteACreuser(m.etat, v)[0]) {
    const faut = q.cases.length * CASE * heuresAuMetre(n);
    if (heures < faut - 1e-9) return heures;
    heures -= faut;
    const sort = sortieDesCases(m.etat, q.cases, n);
    annoncer(m, v, n, sort, q.ou);
    ouvrir(m, n, q.cases);
    for (const [r, k] of entrees(sort)) { noter(m, 'recolte', r, k); poser(r, k, { x: q.ou.x + 0.5, y: q.ou.y + 0.5 }, solDuNiveau(n)!); }
  }
  return 0;
}

// ───────────── Sortir la pierre ─────────────

const DEHORS = 'dehors/';
/** Une destination qui n'est pas une réserve : le tas dehors, devant cette maison. */
export const estDehors = (vers: string | undefined): boolean => !!vers?.startsWith(DEHORS);
/** Ce tas est au sous-sol, et aucune réserve n'en veut : on le porte devant la maison. */
export function versDehors(m: Pick<Monde, 'etat'>, s: Stock): string | null {
  const n = (s.etage ?? 0) > 0 ? s.etage! - solDuNiveau(GRENIER)! + GRENIER : 0;
  if (n >= 0 || !m.etat.maisons.length) return null;
  const loin = (h: PlanMaison): number => { const p = planDuNiveau(h, n); const d = p ? trouDe(m.etat, h, n).map((q) => Math.hypot(q.x + 0.5 - s.x, q.y + 0.5 - s.y)) : []; return d.length ? Math.min(...d) : Infinity; };
  const h = m.etat.maisons.map((x) => ({ x, d: loin(x) })).sort((a, b) => a.d - b.d)[0]!;
  return h.d < Infinity ? `${DEHORS}${h.x.id}` : null;
}
/** Où est ce tas dehors ; null : la maison n'est plus là. `tour` : les places devant ses murs (`tourDe`). */
export function lieuDehors(etat: EtatJeu, vers: string, tour: (h: PlanMaison) => readonly Vec[]): But | null {
  const h = etat.maisons.find((x) => x.id === vers.slice(DEHORS.length));
  const d = h && (descenteDe(h, -1)?.tete ?? versMonde(h, centreDeGravite(h.pieces.map((p) => p.contour))));
  const p = h && [...tour(h)].sort((a, b) => Math.hypot(a.x - d!.x, a.y - d!.y) - Math.hypot(b.x - d!.x, b.y - d!.y))[0];
  return p ? { x: p.x, y: p.y, portee: 1.2 } : null;
}

// ───────────── Chaque réserve à sa place ─────────────

/** Combien de fois plus longtemps cette denrée se garde à ce niveau : 1 partout où rien ne change. `type` : le meuble. `chaud` : un feu brûle dans sa pièce. */
export function gardeDeLaPlace(r: IdRessource, n: number, type?: string, chaud = false): number {
  if (n >= 0 && n !== GRENIER) return 1;
  const sec = AU_SEC.has(r) || type === HERBES_AU_SEC;
  if (!sec && !AU_FRAIS.has(r)) return 1;
  if (chaud && n < 0 && !sec) return 1;
  return sec === (n === GRENIER) ? GARDE_A_SA_PLACE.bonne[sec ? 'sec' : 'frais'] : GARDE_A_SA_PLACE.mauvaise;
}
/** À quelle vitesse le vin se bonifie ici, par rapport au bas. */
export const vinALaPlace = (n: number, chaud = false): number => (n === GRENIER ? 0 : n < 0 && !chaud ? VIN_SOUS_TERRE : 1);

/** Le niveau de maison d'un plan en chantier, pour l'écran ; 0 : ce n'est pas un sous-sol. */
export const sousSolDuChantier = (id: string, maisons: readonly PlanMaison[]): { h: PlanMaison; n: number; v: PlanMaison } | null => {
  for (const h of maisons) for (const v of niveauxBatis(h)) { const { n } = origineDe(v)!; if (n < 0 && v.id === id) return { h, n, v }; }
  return null;
};

// ───────────── Agrandir un sous-sol où l'on vit déjà ─────────────

const perces = memoireDe<PlanMaison, PlanMaison>();
/**
 * Pendant que l'on creuse à côté d'une pièce finie, son mur est percé d'un passage de chantier, là où la porte viendra, sinon au milieu : sans lui, personne
 * n'irait dans le trou. `la` : ce qui tient debout ; `h` : la maison telle qu'on la veut.
 */
export const avecPassages = (la: PlanMaison, h: PlanMaison, n: number, trou: readonly Vec[]): PlanMaison => perces(la, [h, trou], () => {
  const voulu = planDuNiveau(h, n)!;
  const ouvert = new Set(trou);
  const debout = casesDuPlan(la);
  const portes = placerOuvertures(voulu).filter((o) => o.ouverture.type === 'porte').map((o) => versMonde(voulu, o.centre));
  let r = la;
  for (const piece of voulu.pieces) {
    const cases = casesDuPlan(seule(voulu, piece.id));
    if ([...cases].filter((k) => debout.has(k)).length > cases.size / 2) continue;
    const ici = new Set([...cases].map((k) => { const c = caseDe(k); return carre(Math.floor(c.x / 2), Math.floor(c.y / 2)); }).filter((q) => ouvert.has(q)));
    const points = segmentsMur(la).filter((s) => s.type === 'exterieur').flatMap((s) => [0.15, 0.3, 0.5, 0.7, 0.85].flatMap((t) => {
      const m = { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
      const q = versMonde(la, { x: m.x + s.normale.x * 0.6, y: m.y + s.normale.y * 0.6 });
      return ici.has(carre(Math.floor(q.x), Math.floor(q.y))) ? [versMonde(la, m)] : [];
    }));
    const note = (p: Vec): number => Math.min(...portes.map((q) => Math.hypot(q.x - p.x, q.y - p.y)), 50);
    const milieu = points[Math.floor(points.length / 2)];
    const p = [...points].sort((a, b) => note(a) - note(b) || Math.hypot(a.x - milieu!.x, a.y - milieu!.y) - Math.hypot(b.x - milieu!.x, b.y - milieu!.y))[0];
    if (!p) continue;
    const e = poserOuvertureAuPoint({ version: 0, terrain: { largeur: 1024, hauteur: 1024 }, maisons: [r], meubles: [], exterieurs: [], traces: [] } as unknown as EtatJeu, 'porte', p, 1, 1, undefined, true);
    // Un nom à lui : les vraies portes ont les leurs, et l'on y met la barre.
    const la_ = new Set(r.ouvertures.map((o) => o.id));
    const percee = e.ok ? e.etat.maisons[0] : undefined;
    if (percee) r = { ...percee, ouvertures: percee.ouvertures.map((o) => (la_.has(o.id) ? o : { ...o, id: `${PASSAGE_DE_CHANTIER}${piece.id}` })) };
  }
  return r;
});
