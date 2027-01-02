import type { EtatJeu } from '../jeu/contrat';
import { etageDe } from '../modele/etages-maison';
import type { PlanMaison } from '../modele/plan';
import { casesDuSousSol } from '../modele/sous-sol-terrain';
import { caseDe, cleCase } from '../modele/sols-dedans';
import type { Vec } from '../rendu/contrat';
import type { Creusements, Trou } from './creusements-etat';

/** Ce qui est creusé sous le pays : lecture seule, et sans rien importer du reste (la grille de marche le lit). Ce qui creuse est dans `sous-sols.ts`. */

type Lu = { simulation?: { demeures?: { creusements?: Creusements } } | undefined } | EtatJeu;
export const creusementsDe = (etat: Lu): Creusements | undefined => etat.simulation?.demeures?.creusements;
/** Creuse-t-on dans ce pays ? Dès que les étages y sont ; `creusements` absent : rien n'y est encore creusé. */
export const sousSolsActifs = (etat: Lu): boolean => !!etat.simulation?.demeures;

const AUCUNE: ReadonlySet<number> = new Set();
const lus = new WeakMap<Trou, ReadonlySet<number>>();
/** Les cases creusées à ce niveau (`cleCase`, un demi-mètre, repère du pays). */
export function casesCreusees(etat: Lu, n: number): ReadonlySet<number> {
  const t = creusementsDe(etat)?.trous.find((x) => x.n === n);
  if (!t) return AUCUNE;
  let r = lus.get(t) as Set<number> | undefined;
  if (!r) {
    lus.set(t, (r = new Set()));
    for (const [y, x, l] of t.plages) for (let i = 0; i < l; i++) r.add(cleCase(x + i, y));
  }
  return r;
}
export function enPlages(cases: Iterable<number>): Trou['plages'] {
  const res: [number, number, number][] = [];
  for (const c of [...cases].map(caseDe).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const d = res.at(-1);
    if (d && d[0] === c.y && d[1] + d[2] === c.x) d[2]++;
    else res.push([c.y, c.x, 1]);
  }
  return res;
}

/** Un carré d'un mètre du pays : ce que l'on ouvre d'un coup, et où l'on se tient. Le même objet pour le même carré. */
const carres = new Map<string, Vec>();
export function carre(x: number, y: number): Vec {
  const k = `${x},${y}`;
  let r = carres.get(k);
  if (!r) carres.set(k, (r = { x, y }));
  return r;
}
const RIEN: readonly Vec[] = [];
const ouverts = new WeakMap<PlanMaison, Map<number, { creusees: ReadonlySet<number>; l: readonly Vec[] }>>();
/** Les carrés creusés d'une maison à ce niveau, là où on la veut : on y marche pendant le chantier, avant même les murs. */
export function trouDe(etat: Lu, h: PlanMaison, n: number): readonly Vec[] {
  const creusees = n < 0 && etageDe(h, n) ? casesCreusees(etat, n) : AUCUNE;
  if (!creusees.size) return RIEN;
  let m = ouverts.get(h);
  if (!m) ouverts.set(h, (m = new Map()));
  const vu = m.get(n);
  if (vu?.creusees === creusees) return vu.l;
  const compte = new Map<Vec, { la: number; manque: number }>();
  for (const k of casesDuSousSol(h, n)) {
    const c = caseDe(k);
    const q = carre(Math.floor(c.x / 2), Math.floor(c.y / 2));
    const e = compte.get(q) ?? { la: 0, manque: 0 };
    if (creusees.has(k)) e.la++; else e.manque++;
    compte.set(q, e);
  }
  const l = [...compte].filter(([, e]) => e.la >= 2 && !e.manque).map(([q]) => q);
  m.set(n, { creusees, l });
  return l;
}
