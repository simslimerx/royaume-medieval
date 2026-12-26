import { expect } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { CaseCreusee, Personne } from '../../src/simulation/contrat';
import { lieuClos } from '../../src/simulation/chemin';
import { coutCase, coutEn, coutSurPlace, grilleDe } from '../../src/simulation/grille';
import { estRoche } from '../../src/simulation/roche';
import { avec, ok } from './joueur';

/** Pour les essais des étages : un joueur au pied de la montagne, et des galeries toutes faites. */
export type Pt = { x: number; y: number };
export const joueur = (e: EtatJeu): Personne => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
export const retouche = (e: EtatJeu, o: Partial<NonNullable<EtatJeu['simulation']>>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...o } });
export const mine = (e: EtatJeu) => e.simulation!.montagne!;
/** Le champ `montagne`, retouché. */
export const miner = (e: EtatJeu, o: Partial<ReturnType<typeof mine>>): EtatJeu => retouche(e, { montagne: { ...mine(e), ...o } });
export const metier = (e: EtatJeu, m: Record<string, number>): EtatJeu => retouche(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, ...m } })) });
export const repos = (e: EtatJeu): EtatJeu => retouche(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, ordres: [], chemin: [], activite: { genre: 'oisif', etape: 'faire' } })) });
export const relue = (e: EtatJeu): EtatJeu => ok(S.placerJoueur(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat)).etat;
export const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 30, pas = 1): EtatJeu => {
  for (let h = 0; h < max * 24 && !fini(e); h += pas) e = S.avancer(e, pas);
  expect(fini(e), 'fini à temps').toBe(true);
  return e;
};
export const riche = (e: EtatJeu, c: Record<string, number>): EtatJeu => {
  const s = e.simulation!;
  const somme = (a: object, b: object): Record<string, number> => Object.entries(b).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return retouche(e, { stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu, c) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart, c) } });
};
export interface AuPied { e: EtatJeu; pied: Pt; case_: (k: number, cote?: number) => Pt }
let connu: AuPied | null = null;
/** La montagne lui appartient presque ; `case_(k, n)` : k mètres dans la roche, n de côté. */
export function auPied(): AuPied {
  if (connu) return connu;
  const fond = 14;
  const { e: e0, d } = avec(1);
  const c = M.carteDe(e0)!;
  const o = { x: d.x + 20, y: d.y + 20 };
  const g = grilleDe(e0);
  // De plain-pied avec le reste du pays : il doit pouvoir manger et dormir dehors.
  const ouvert = (x: number, y: number): boolean => coutCase(g, x, y) > 0 && lieuClos(g, y * g.cote + x, () => true) === null;
  let mieux: { p: Pt; a: Pt; d: number } | null = null;
  for (let y = 6; y < c.cote - 6; y++) for (let x = 6; x < c.cote - 6; x++) {
    if (!M.constructible(c, x, y) || Math.hypot(x - o.x, y - o.y) > (mieux?.d ?? 95)) continue;
    for (const a of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (Array.from({ length: fond }, (_, k) => k + 1).every((k) => [-3, -2, -1, 0, 1, 2, 3].every((n) => estRoche(e0, x + a.x * k + a.y * n, y + a.y * k + a.x * n) && !c.lieux.some((l) => Math.hypot(l.x - x - a.x * k, l.y - y - a.y * k) < l.rayon + 4))) && [0, 1, 2].every((k) => ouvert(x - a.x * k, y - a.y * k))) mieux = { p: { x, y }, a, d: Math.hypot(x - o.x, y - o.y) };
    }
  }
  const { p, a } = mieux!;
  let e = ok(M.agrandirTerrain(e0, M.casesDuPinceau(e0, [o, { x: p.x + 0.5, y: p.y + 0.5 }], 3))).etat;
  e = ok(S.activerMontagne(e)).etat;
  const plein = { ...e.carte!.decouvert, lignes: e.carte!.decouvert.lignes.map(() => [0, e.carte!.decouvert.largeur]) };
  const s = e.simulation!;
  e = { ...e, carte: { ...e.carte!, decouvert: plein } };
  e = retouche(e, { personnes: [{ ...s.personnes[0]!, x: p.x + 0.5, y: p.y + 0.5 }], stocks: [{ ...s.stocks[0]!, x: p.x + 0.5 - a.x * 2, y: p.y + 0.5 - a.y * 2 }] });
  return (connu = { e: riche(e, { bois: 400, pain: 400, planches: 60, paille: 60, outils: 9, fer: 20, bougies: 20 }), pied: p, case_: (k, n = 0) => ({ x: p.x + a.x * k + a.y * n, y: p.y + a.y * k + a.x * n }) });
}
export const allume = (e: EtatJeu): EtatJeu => ok(S.activerEtages(e)).etat;
/** Une galerie toute faite de `de` à `a` mètres, à cet étage. */
export const galerie = (l: AuPied, de: number, a: number, etage = -1): CaseCreusee[] => Array.from({ length: a - de + 1 }, (_, i) => ({ ...l.case_(de + i), forme: 'galerie' as const, depuis: 0, ...(etage < -1 && { etage }) }));
/** Une mine à cinq étages : six mètres de galerie au premier, quatre à chacun des autres, un puits au bout de chacun. */
export function profonde(fond = -5): AuPied {
  const l = auPied();
  const e = allume(l.e);
  const creusees = [...galerie(l, 1, 6)];
  const puits = [];
  for (let n = -1; n > fond; n--) {
    // Le puits de −1 est à 6 m, celui de −2 à 9 m, puis on revient.
    const k = n % 2 ? 6 : 9;
    puits.push({ ...l.case_(k), de: n });
    creusees.push(...galerie(l, 6, 9, n - 1));
  }
  return { ...l, e: miner(e, { creusees, puits }) };
}
/** Chacun est debout là où l'on peut être, à son étage. */
export function chacunASaPlace(e: EtatJeu, contexte = ''): void {
  for (const p of e.simulation!.personnes) expect(coutSurPlace(grilleDe(e, undefined, p.etage), p), `${p.nom} tient debout à ${p.etage ?? 'la surface'} ${contexte}`).toBeGreaterThan(0);
  for (const s of e.simulation!.stocks) if (s.etage !== undefined) expect(coutEn(grilleDe(e, undefined, s.etage), s), `tas à ${s.etage} ${contexte}`).toBeGreaterThan(0);
}
