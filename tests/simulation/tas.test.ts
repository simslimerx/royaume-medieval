import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { retenirDebout } from '../../src/simulation/agrandir';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { poserASol } from '../../src/simulation/stocks';
import { surUnOuvrage, tasAtteignable } from '../../src/simulation/tas';
import { brancher, ok, phrases } from './joueur';

/** Un tas de surplus pris sous le mur que l'on monte arrêtait tout le chantier, dès qu'il y avait un ouvrier (v3.038). */
brancher();
S.lecturesSeveres(true);
const lire = (nom: string): EtatJeu => JSON.parse(readFileSync(new URL(`./pays/${nom}.json`, import.meta.url), 'utf8')) as EtatJeu;
const neuf = { besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, activite: { genre: 'oisif' as const, etape: 'faire' as const }, chemin: [], porte: {} };
/** Le départ exact du vérificateur : `n` ouvriers, la chaumière simple sans meubles, à cette heure et à cet endroit. */
function depart(n: number, heure: number, pos: { x: number; y: number }): EtatJeu {
  const e = lire('maison-equipe');
  const s = e.simulation!;
  const { poste: _p, perche: _q, ...joueur } = s.personnes[0]!;
  const { poste: _r, perche: _t, ...ouvrier } = s.personnes[1]!;
  const plein = { ...s.stocks[0]!.contenu, bois: 400, pierre: 200, planches: 60, paille: 400, pain: 600 };
  const simulation: S.Simulation = {
    ...s, pas: Math.floor(s.pas / 1440) * 1440 + heure * 60, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: plein })),
    personnes: [{ ...joueur, ...neuf, x: 104.5, y: 100.5 }, ...Array.from({ length: n }, (_, i) => ({ ...ouvrier, ...neuf, id: `j-${i}`, nom: `J${i}`, x: 104.5 + (i % 3), y: 105.5 }))],
  };
  const plan = M.PLANS.find((p) => p.id === 'chaumiere_simple')!;
  return ok(M.poserPlan({ ...e, horloge: { ...e.horloge, heure }, simulation }, { ...plan, meubles: [] }, pos)).etat;
}
/** Finie en combien d'heures ? Null : rien n'a bougé pendant deux jours. */
function batir(e: EtatJeu): { heures: number | null; e: EtatJeu } {
  const id = e.maisons.at(-1)!.id;
  let [signe, dernier] = ['', 0];
  for (let t = 0; t < 24 * 12 * 2; t++) {
    e = S.avancer(e, 0.5);
    const c = e.simulation!.chantiers.find((x) => x.id === id);
    if (!c) return { heures: (t + 1) / 2, e };
    const s = c.etape + c.fait.toFixed(2) + JSON.stringify(c.apporte);
    if (s !== signe) [signe, dernier] = [s, t];
    if (t - dernier > 96) return { heures: null, e };
  }
  return { heures: null, e };
}

describe('aucune maison ne s’arrête pour un tas', { timeout: 600_000 }, () => {
  it.each([0, 1, 2, 4])('avec %i ouvriers : seize départs, seize maisons finies', (n) => {
    const arretees: string[] = [];
    for (const heure of [6, 8, 11, 14]) for (const pos of [{ x: 112, y: 100 }, { x: 113, y: 104 }, { x: 110, y: 91 }, { x: 98, y: 92 }]) {
      const r = batir(depart(n, heure, pos));
      if (r.heures === null) arretees.push(`${heure} h, ${pos.x},${pos.y} : ${r.e.simulation!.chantiers[0]?.etape} ${JSON.stringify(r.e.simulation!.motifs)}`);
      const m = ouvrir(r.e);
      for (const s of m.sim.stocks) if (s.genre === 'sol') expect(tasAtteignable(m, s), `tas ${s.id} hors d’atteinte`).toBe(true);
    }
    expect(arretees).toEqual([]);
  });
  it('une partie déjà arrêtée repart à l’ouverture, le dit, et la maison se finit', () => {
    const e = lire('tas-dans-un-mur');
    const avant = e.simulation!.stocks.filter((s) => s.genre === 'sol' && !tasAtteignable(ouvrir(e), s));
    expect(avant.length).toBeGreaterThan(0);
    const ouvert = ok(S.placerJoueur(e)).etat;
    const m = ouvrir(ouvert);
    for (const s of ouvert.simulation!.stocks) if (s.genre === 'sol') expect(tasAtteignable(m, s)).toBe(true);
    expect(phrases(ouvert)).toContain('Un tas s’était trouvé pris sous un mur : le voilà remis à côté, à portée de main.');
    const relue = ok(M.deserialiser(M.serialiser(ouvert)) as { ok: true; etat: EtatJeu }).etat;
    // Cet état brut n'est pas passé par l'ouverture, qui retient aussi la maison debout (`agrandir.ts`).
    expect(relue.simulation).toEqual(retenirDebout(ouvert).simulation);
    expect(batir(ouvert).heures).not.toBeNull();
    // Sans passer par l'ouverture, la première minute suffit.
    expect(batir(e).heures).not.toBeNull();
  });
  it('un surplus ne se pose ni sur un mur à venir, ni dans une maison en chantier', () => {
    const e = depart(1, 8, { x: 112, y: 100 });
    const m = ouvrir(e);
    const c = M.contoursMonde(e.maisons.at(-1)!)[0]!;
    const milieu = { x: c.reduce((n, p) => n + p.x, 0) / c.length, y: c.reduce((n, p) => n + p.y, 0) / c.length };
    const la = new Set(m.sim.stocks.map((s) => s.id));
    for (const p of [milieu, ...c, { x: (c[0]!.x + c[1]!.x) / 2, y: (c[0]!.y + c[1]!.y) / 2 }]) poserASol(m, 'argile', 3, p.x, p.y);
    const neufs = fermer(m).simulation!.stocks.filter((s) => !la.has(s.id));
    expect(neufs.length).toBeGreaterThan(0);
    for (const s of neufs) expect(surUnOuvrage(e, s), `${s.x},${s.y}`).toBe(false);
  });
  it('un chantier arrêté un jour entier alors qu’on a de quoi le dit', () => {
    let e = depart(1, 8, { x: 112, y: 100 });
    const id = e.maisons.at(-1)!.id;
    e = S.avancer(e, 3);
    const s = e.simulation!;
    const bloquee: EtatJeu = { ...e, simulation: { ...s, avancees: { [id]: { ou: 'x', pas: s.pas - 1500 } }, inaccessibles: { [`a:${id}`]: s.pas + 60 }, motifs: { [`a:${id}`]: 'place' } } };
    expect(phrases(bloquee).some((p) => /^Ce chantier n’avance plus depuis un jour, et tu as pourtant de quoi\. Aucun chemin/.test(p))).toBe(true);
    expect(phrases(e).some((p) => /n’avance plus/.test(p))).toBe(false);
  });
});
