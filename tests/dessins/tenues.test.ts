import { describe, expect, it } from 'vitest';
import { METIERS } from '../../src/donnees/metiers';
import { IDS_ROLES, NOUVEAUX_ROLES, type Role, VARIANTES, creerApparence, dessinerPersonne, habitant, tenueDe } from '../../src/rendu/personnages';
import { relever } from './faux-contexte';

const NEUFS = [...NOUVEAUX_ROLES];
const image = (role: Role, plus: object = {}, o: object = {}): string => relever((c) => dessinerPersonne(c, { role, graine: 6, variante: 0, ...plus }, { pose: 'marcher', phase: 0.2, ...o })).gestes.join();

describe('tenues des vingt métiers des chapitres 4 et 5, transporteur compris', () => {
  it('portent le nom de leur métier', () => {
    expect(NEUFS).toHaveLength(20);
    for (const r of NEUFS) expect(Object.hasOwn(METIERS, r), r).toBe(true);
  });
  it('ont chacune un accessoire à elles, et un tablier dans leurs trois versions', () => {
    const signes = NEUFS.map((r) => creerApparence({ role: r, graine: 6, variante: 0 }).objets);
    const autres = new Set(IDS_ROLES.filter((r) => !NOUVEAUX_ROLES.has(r)).flatMap((r) => [...creerApparence({ role: r, graine: 6, variante: 0 }).objets]));
    signes.forEach((l, i) => expect(l.some((o) => !autres.has(o)), NEUFS[i]).toBe(true));
    for (const r of NEUFS) {
      expect(VARIANTES[r]).toHaveLength(2);
      for (const variante of [0, 1, 2]) expect(tenueDe({ role: r, graine: 1, variante }).tablier, r).toBeTruthy();
    }
  });
  it('le joueur n’en prend que le tablier et l’étoffe : ni accessoire, ni coiffe, ni manteau', () => {
    const paysan = creerApparence({ role: 'paysan', graine: 6, joueur: true, niveau: 1 });
    const vus = new Set<string>();
    for (const role of NEUFS) {
      const a = creerApparence({ role, graine: 6, joueur: true, niveau: 1 });
      expect(a.tablier, role).not.toBeNull();
      vus.add(a.tablier!.m);
      expect(a.objets).toEqual([]);
      expect([a.foulard, a.coiffe, a.ruban.m]).toEqual([true, paysan.coiffe, paysan.ruban.m]);
      expect([a.cape, a.capuche, a.gilet]).toEqual([null, null, null]);
      expect([a.taille, a.coupe]).toEqual([paysan.taille, paysan.coupe]);
      expect(image(role, { joueur: true }, { hiver: true }).length).toBeGreaterThan(100);
    }
    expect(vus.size).toBe(20);
  });
  it('n’entrent pas dans le tirage des habitants d’avant', () => {
    for (let g = 0; g < 400; g++) expect(NOUVEAUX_ROLES.has(habitant(g).role)).toBe(false);
  });
  it('restent différentes au travail, sans accessoire', () => {
    expect(new Set(NEUFS.map((r) => image(r, {}, { pose: 'marteler', phase: 0.3 }))).size).toBe(20);
  });
});
