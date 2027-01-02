import { expect } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import type { Contenu } from '../../src/simulation';
import type { Vec } from '../../src/rendu/contrat';
import { estDebout } from '../../src/simulation/bati';
import { batiDe, coutSurPlace, grilleDe } from '../../src/simulation/grille';

const somme = (cs: readonly Contenu[]): Record<string, number> => {
  const r: Record<string, number> = {};
  for (const c of cs) for (const [k, q] of Object.entries(c)) r[k] = (r[k] ?? 0) + q!;
  return r;
};
/** Rien ne se crée ni ne disparaît : ce qui est entré est là, ou en est sorti pour une raison dite. Et rien n'est négatif. */
export function verifierComptes(e: EtatJeu, contexte = ''): void {
  const s = e.simulation!;
  for (const c of [...s.stocks.map((x) => x.contenu), ...s.personnes.map((p) => p.porte), ...Object.values(s.bilan)]) for (const [k, q] of Object.entries(c)) expect(q, `${k} ${contexte}`).toBeGreaterThan(0);
  for (const p of s.parcelles) expect(p.graines, contexte).toBeGreaterThanOrEqual(0);
  const la = somme([...s.stocks.map((x) => x.contenu), ...s.personnes.map((p) => p.porte), { graines_plants: s.parcelles.reduce((t, p) => t + p.graines, 0) }, ...s.chantiers.map((c) => c.apporte), ...(s.fours?.fournees ?? []).map((f) => f.apporte), s.bilan.mange, s.bilan.brule, s.bilan.utilise, s.bilan.use, s.bilan.perdu, s.bilan.vendu]);
  const entre = somme([s.bilan.depart, s.bilan.recolte, s.bilan.fabrique, s.bilan.rendu, s.bilan.achete]);
  for (const k of new Set([...Object.keys(la), ...Object.keys(entre)])) expect(la[k] ?? 0, `conservation de ${k} ${contexte}`).toBeCloseTo(entre[k] ?? 0, 5);
}
export const croise = (a: Vec, b: Vec, c: Vec, d: Vec): boolean => {
  const s = (p: Vec, q: Vec, r: Vec): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return s(a, b, c) * s(a, b, d) < -1e-12 && s(c, d, a) * s(c, d, b) < -1e-12;
};
/** Entre deux instants d'une minute : ni mur traversé, ni eau, ni montagne. */
export function verifierPas(avant: EtatJeu, e: EtatJeu, contexte = ''): void {
  const g = grilleDe(e);
  for (const p of e.simulation!.personnes) {
    if (!avant.simulation!.personnes.some((x) => x.id === p.id)) continue; // il vient d'entrer dans le pays
    // À gué, on a le droit d'être dans l'eau.
    expect(coutSurPlace(g, p), `${p.nom} marche où il peut ${contexte}`).toBeGreaterThan(0);
    for (const v of [...Object.values(p.besoins), p.sante]) expect(v >= 0 && v <= 1, `besoins bornés ${contexte}`).toBe(true);
    const q = avant.simulation!.personnes.find((x) => x.id === p.id)!;
    expect(Math.hypot(p.x - q.x, p.y - q.y), `pas trop grand ${contexte}`).toBeLessThan(1);
    // Un pas qui tourne à un point du chemin n'est pas un trait droit : on ne juge que les autres.
    if (p.chemin.length !== q.chemin.length || (p.x === q.x && p.y === q.y)) continue;
    for (const h of e.maisons) if (estDebout(avant, h) && estDebout(e, h)) for (const [c, d] of batiDe(h).murs) expect(croise(q, p, c, d), `mur traversé ${contexte}`).toBe(false);
  }
}
