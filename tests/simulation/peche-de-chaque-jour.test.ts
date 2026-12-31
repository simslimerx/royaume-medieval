import { expect, it } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as S from '../../src/simulation';
import { trouverBerge } from '../../src/simulation/peche';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Pêcher et piéger chaque jour, pour qui en a le métier (`peche-de-chaque-jour.ts`). */
brancher();
const D = domaine();
function lieu(metier: IdMetier, travaux: readonly S.GenreTravail[]): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 20, heure: 5, vitesse: 1 } }));
  const j = e.simulation!.personnes[0]!;
  e = engagerA(donner(donner(e, 'osier', 6, { x: j.x + 2, y: j.y }), 'bois', 12, { x: j.x + 3, y: j.y }), metier, { x: j.x + 1, y: j.y });
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  return ok(S.donnerConsignes(e, 'ouvrier-0', [{ travaux }])).etat;
}
function genres(e: EtatJeu, heures: number): { e: EtatJeu; vus: ReadonlySet<string> } {
  const vus = new Set<string>();
  for (let i = 0; i < heures * 4; i++) {
    e = S.avancer(e, 1 / 4);
    const q = e.simulation!.personnes.find((x) => x.id === 'ouvrier-0')!;
    const t = e.simulation!.taches.find((x) => q.activite.cle === `t:${x.id}`);
    if (t) vus.add(t.genre);
  }
  verifierComptes(e);
  return { e, vus };
}
it('un paysan pêche dans la zone qu’on lui a peinte, et nulle part ailleurs', () => {
  const e = lieu('paysan', ['ranger']);
  const { pied } = trouverBerge(e)!;
  const zone = S.zonePeinte(Array.from({ length: 49 }, (_, i) => ({ x: Math.floor(pied.x) - 3 + (i % 7), y: Math.floor(pied.y) - 3 + Math.floor(i / 7) })))!;
  const r = genres(ok(S.donnerConsignes(e, 'ouvrier-0', [{ travaux: ['pecher'], zone }])).etat, 48);
  expect([...r.vus]).toContain('pecher');
  expect(S.travauxIci(e, zone)).toContain('pecher');
  // Sans zone, il n'y va pas.
  expect([...genres(lieu('paysan', ['pecher']), 24).vus]).not.toContain('pecher');
});
it('un chasseur tend ses collets, sans dépasser le nombre permis', () => {
  const r = genres(lieu('chasseur', ['poser_collet', 'relever_collet']), 72);
  expect([...r.vus]).toContain('poser_collet');
  expect(r.e.simulation!.peche!.collets.length).toBeGreaterThan(0);
  expect(r.e.simulation!.peche!.collets.length).toBeLessThanOrEqual(6);
});
