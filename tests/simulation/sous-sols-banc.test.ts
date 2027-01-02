import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { hameauSouterrain } from '../../src/jeu/banc/sous-sols';
import { casesCreusees } from '../../src/simulation/trous';
import * as S from '../../src/simulation';
import { brancher } from './joueur';

brancher();
it('le hameau des essais : deux sous-sols finis, un chantier à trois moments, et tout se relit', { timeout: 120_000 }, () => {
  const h = hameauSouterrain();
  expect([h.debut, h.moitie, h.murs].map((e) => casesCreusees(e, -1).size)).toEqual([...[h.debut, h.moitie, h.murs].map((e) => casesCreusees(e, -1).size)].sort((a, b) => a - b));
  // Le vin d'une cave prend ses années deux fois plus vite ; sans les règles du sous-sol, comme en haut.
  const ans = (e: EtatJeu): number => {
    const tonneau = e.meubles.find((m) => m.type === 'tonneau' && m.auNiveau === -1)!.id;
    const sim = { ...e.simulation!, vin: { depuis: e.simulation!.pas, millesimes: [], verres: {} }, stocks: e.simulation!.stocks.map((s) => (s.objetId === tonneau ? { ...s, contenu: { vin: 20 } } : s)) };
    const l = S.avancer({ ...e, simulation: sim } as EtatJeu, 5).simulation!.vin!.millesimes;
    return l.reduce((t, x) => t + x.age * x.quantite, 0) / l.reduce((t, x) => t + x.quantite, 0);
  };
  const { creusements: _c, ...sans } = h.e.simulation!.demeures!;
  const enHaut = ans({ ...h.e, simulation: { ...h.e.simulation!, demeures: sans } } as EtatJeu);
  expect(enHaut).toBeGreaterThan(0);
  expect(ans(h.e) / enHaut).toBeCloseTo(2, 5);
  for (const e of [h.e, h.debut, h.moitie, h.murs]) { const r = M.deserialiser(M.serialiser(e)); expect(r.ok && r.reparations).toEqual([]); if (r.ok) expect(JSON.parse(M.serialiser(r.etat))).toEqual(JSON.parse(M.serialiser(e))); }
});
