import type { Vec } from '../rendu/contrat';
import { graineTexte } from '../rendu/alea';
import type { EtatJeu } from '../jeu/contrat';
import { lieuSous } from '../modele';
import { etatDebout } from './agrandir';
import type { Personne, PisteGens, TrajetFoule } from './contrat';
import { PISTES } from './donnees/besoins';
import { voieLibre } from './grille';
import { MINUTES_JOUR, type Monde } from './monde';
import { type BatiDessine, batiDessine, sous } from './sentiers';

/**
 * Ce que les gens laissent derrière eux : les pas dans la neige et les trajets répétés, qui y font des sentiers. Rien ne se marque sans neige (décision du créateur).
 * Tout tient dans l'état, donc une partie relue garde ses traces. Au dessin de les peindre (`src/rendu/nature/traces.ts`).
 */

/** La personne vient d'avancer : prolonge sa piste s'il y a de la neige. */
export function marquerPas(m: Monde, p: Personne, avant: Vec): void {
  if (m.climat.neige < PISTES.neige || (p.x === avant.x && p.y === avant.y) || lieuSous(etatDebout(m.etat), p) !== 'dehors') return;
  let pistes = [...(m.sim.pistes ?? [])];
  const i = pistes.reduce((k, q, n) => (q.qui === p.id ? n : k), -1);
  const ici = { x: p.x, y: p.y, pas: m.sim.pas };
  const q = pistes[i];
  const n = q?.points.length ?? 0;
  const fin = q?.points[n - 1];
  // Ailleurs que là où la piste s'arrêtait (il est sorti d'une maison, d'une route) : une piste neuve.
  if (!q || !fin || Math.hypot(fin.x - avant.x, fin.y - avant.y) > 0.6) {
    const neuve: PisteGens = { id: `${p.id}/${m.sim.pas}`, qui: p.id, graine: graineTexte(`${p.id}/${m.sim.pas}`), depart: 0, points: [{ x: avant.x, y: avant.y, pas: m.sim.pas }, ici] };
    // Les anciennes restent, jusqu'à ce que la neige les recouvre.
    pistes = [...pistes.filter((x) => x.id !== neuve.id), neuve];
    const siennes = pistes.filter((x) => x.qui === p.id);
    m.sim.pistes = siennes.length > PISTES.parPersonne ? pistes.filter((x) => x !== siennes[0]) : pistes;
    return;
  }
  const veille = q.points[n - 2];
  // Tout droit : on allonge le dernier trait, au lieu d'ajouter un point par minute.
  const droit = !!veille && Math.hypot(fin.x - veille.x, fin.y - veille.y) < PISTES.trait && Math.abs((fin.x - veille.x) * (ici.y - veille.y) - (fin.y - veille.y) * (ici.x - veille.x)) < 0.02 * Math.hypot(ici.x - veille.x, ici.y - veille.y) && (fin.x - veille.x) * (ici.x - fin.x) + (fin.y - veille.y) * (ici.y - fin.y) >= 0;
  let points = droit ? [...q.points.slice(0, -1), ici] : [...q.points, ici];
  let { depart } = q;
  if (points.length > PISTES.points) {
    depart += Math.hypot(points[1]!.x - points[0]!.x, points[1]!.y - points[0]!.y);
    points = points.slice(1);
  }
  pistes[i] = { ...q, depart, points };
  m.sim.pistes = pistes;
}

/** Quelqu'un a fait ce trajet dans la neige : un passage de plus. L'aller et le retour comptent pour le même sentier. */
export function compterTrajet(m: Monde, depart: Vec, points: readonly Vec[]): void {
  const fin = points[points.length - 1];
  if (m.climat.neige < PISTES.neige || !fin || Math.hypot(fin.x - depart.x, fin.y - depart.y) < PISTES.trajet) return;
  const bout = (p: Vec): string => `${Math.round(p.x / PISTES.maille)},${Math.round(p.y / PISTES.maille)}`;
  const [a, b] = [bout(depart), bout(fin)];
  const cle = a < b ? `${a}/${b}` : `${b}/${a}`;
  const trajets = [...(m.sim.trajets ?? [])];
  const i = trajets.findIndex((t) => t.id === cle);
  if (i >= 0) trajets[i] = { ...trajets[i]!, passages: trajets[i]!.passages + 1, pas: m.sim.pas };
  else trajets.push({ id: cle, chemin: [{ x: depart.x, y: depart.y }, ...points.map((p) => ({ x: p.x, y: p.y }))], passages: 1, pas: m.sim.pas });
  // Les moins foulés s'oublient d'abord.
  if (trajets.length > PISTES.trajets) trajets.splice(trajets.reduce((k, t, j) => (j < trajets.length - 1 && (t.passages < trajets[k]!.passages || (t.passages === trajets[k]!.passages && t.pas < trajets[k]!.pas)) ? j : k), 0), 1);
  m.sim.trajets = trajets;
}

/** Il vient de marcher, en passant par `passes` : allonge son sillage, et compte le passage quand il s'arrête ou qu'il a changé de but. */
export function tracerSillage(m: Monde, avant: Personne, apres: Personne, passes: readonly Vec[]): Personne {
  const { sillage: vieux, ...libre } = apres;
  if (m.climat.neige < PISTES.neige) return vieux ? libre : apres;
  const fin = avant.chemin[avant.chemin.length - 1]!;
  let s = vieux;
  if (s && (s.fin.x !== fin.x || s.fin.y !== fin.y)) {
    compterTrajet(m, s.depart, [...s.points, { x: avant.x, y: avant.y }]);
    s = undefined;
  }
  const { depart, points } = s ?? { depart: { x: avant.x, y: avant.y }, points: [] };
  const marches = passes.length ? [...points, ...passes] : points;
  if (apres.chemin.length) return { ...libre, sillage: { depart, points: marches, fin: { x: fin.x, y: fin.y } } };
  compterTrajet(m, depart, [...marches, { x: apres.x, y: apres.y }]);
  return libre;
}
/** Une fois par heure : la neige recouvre les vieux pas, et le dégel les efface. */
export function vieillirPistes(m: Monde): void {
  if (m.climat.neige < PISTES.neige) {
    if (m.sim.pistes?.length) m.sim.pistes = [];
    if (m.sim.trajets?.length) m.sim.trajets = [];
    return;
  }
  if (m.sim.pistes?.length) {
    const limite = m.sim.pas - PISTES.duree * 60;
    const reste = m.sim.pistes.flatMap((q): PisteGens[] => {
      const k = q.points.findIndex((p) => p.pas >= limite);
      if (k < 0) return [];
      if (k === 0) return [q];
      let depart = q.depart;
      for (let i = 0; i < k; i++) depart += Math.hypot(q.points[i + 1]!.x - q.points[i]!.x, q.points[i + 1]!.y - q.points[i]!.y);
      return q.points.length - k < 2 ? [] : [{ ...q, depart, points: q.points.slice(k) }];
    });
    if (reste.length !== m.sim.pistes.length || reste.some((q, i) => q !== m.sim.pistes![i])) m.sim.pistes = reste;
  }
  if (m.sim.pas % MINUTES_JOUR || !m.sim.trajets?.length) return;
  m.sim.trajets = m.sim.trajets.map((t) => ({ ...t, passages: t.passages * PISTES.oubli })).filter((t) => t.passages >= 0.5);
}

/** Une piste, telle que l'attend `dessinerTraces`. */
export interface PisteDessin {
  graine: number;
  qui: 'personne';
  chemin: readonly Vec[];
  /** Par point : 0 toute fraîche, 1 recouverte. */
  age: readonly number[];
  allure: 'marche';
  taille: number;
  depart: number;
}
/** Un trajet répété. Pour `Sentier.passages`, donner `tassement(nombre)`. */
export interface SentierDessin {
  graine: number;
  chemin: readonly Vec[];
  /** Passages récents : ils s'oublient d'un quart par jour. */
  nombre: number;
  age: number;
}
const vieux = (etat: EtatJeu, pas: number): number => Math.min(1, (etat.simulation!.pas - pas) / (PISTES.duree * 60));
/** Un point tous les tant de mètres pour voir ce qu'un trait traverse. */
const FIN = 0.5;
interface Morceau { chemin: readonly Vec[]; /** Pour chacun de ses points, où il est sur la trace entière : 2,5, à mi-chemin du troisième au quatrième. */ ou: readonly number[] }
const coupes = new WeakMap<readonly Vec[], { bati: BatiDessine; l: readonly Morceau[] | null }>();
/** Ce qui se voit d'une trace : rien sous une maison bâtie depuis, ni en travers d'un mur ou d'une clôture, hors portes et portails. Null : rien ne la couvre. */
function visible(chemin: readonly Vec[], bati: BatiDessine): readonly Morceau[] | null {
  const connu = coupes.get(chemin);
  if (connu?.bati === bati) return connu.l;
  const { toits, g } = bati;
  const l: { chemin: Vec[]; ou: number[] }[] = [];
  let m: { chemin: Vec[]; ou: number[] } | null = null;
  let entier = true;
  let avant: Vec | null = null;
  chemin.forEach((b, i) => {
    const a = chemin[Math.max(0, i - 1)]!;
    const n = i ? Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / FIN)) : 1;
    for (let k = 1; k <= n; k++) {
      const p = k === n ? b : { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n };
      const ici = i ? i - 1 + k / n : 0;
      const libre = !sous(toits, p);
      const passe = libre && (!avant || !m || voieLibre(g, avant, p, true));
      if (!passe) {
        entier = false;
        // Le trait s'arrête au dernier point que l'on voyait.
        if (m && avant && m.chemin[m.chemin.length - 1] !== avant) { m.chemin.push(avant); m.ou.push(ici - (i ? 1 / n : 0)); }
        m = null;
      }
      if (libre && !m) l.push((m = { chemin: [p], ou: [ici] }));
      else if (libre && k === n) { m!.chemin.push(p); m!.ou.push(ici); }
      avant = p;
    }
  });
  const r = entier ? null : l.filter((x) => x.chemin.length > 1);
  coupes.set(chemin, { bati, l: r });
  return r;
}
const longueur = (l: readonly Vec[], jusqua: number): number => { let d = 0; for (let i = 1; i <= Math.floor(jusqua); i++) d += Math.hypot(l[i]!.x - l[i - 1]!.x, l[i]!.y - l[i - 1]!.y); return d; };
/** Pas récents dans la neige et sentiers. Sans neige, il n'y a ni l'un ni l'autre. */
export function traces(etat: EtatJeu): { pistes: PisteDessin[]; sentiers: SentierDessin[] } {
  const sim = etat.simulation;
  const foules = (sim?.trajets ?? []).filter((t: TrajetFoule) => t.passages >= 2);
  if (!sim?.pistes?.length && !foules.length) return { pistes: [], sentiers: [] };
  const bati = batiDessine(etat);
  return {
    pistes: (sim!.pistes ?? []).flatMap((q): PisteDessin[] => {
      const entiere: PisteDessin = { graine: q.graine, qui: 'personne', chemin: q.points, age: q.points.map((p) => vieux(etat, p.pas)), allure: 'marche', taille: 1, depart: q.depart };
      return visible(q.points, bati)?.map(({ chemin, ou }) => ({ ...entiere, chemin, age: ou.map((k) => entiere.age[Math.round(k)]!), depart: q.depart + longueur(q.points, ou[0]!) + (ou[0]! % 1) * Math.hypot((q.points[Math.ceil(ou[0]!)]!.x - q.points[Math.floor(ou[0]!)]!.x), (q.points[Math.ceil(ou[0]!)]!.y - q.points[Math.floor(ou[0]!)]!.y)) })) ?? [entiere];
    }),
    sentiers: foules.flatMap((t): SentierDessin[] => {
      const entier: SentierDessin = { graine: graineTexte(t.id), chemin: t.chemin, nombre: t.passages, age: vieux(etat, t.pas) };
      return visible(t.chemin, bati)?.map(({ chemin }, i) => ({ ...entier, graine: entier.graine + i, chemin })) ?? [entier];
    }),
  };
}
