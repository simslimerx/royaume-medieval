import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim } from '../../src/jeu/banc/ferme';
import { domaine, garnir, vider } from '../../src/jeu/banc/entrepots';
import * as S from '../../src/simulation';
import { LAISSE_AUX_GENS, mangerAuCommun } from '../../src/simulation/au-commun';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { rationsDe } from '../../src/simulation/stocks';
import { brancher, ok } from './joueur';

/** Une famille qui n'a plus rien mange au commun, mais laisse deux jours de vivres aux gens du joueur (décision du créateur). */
brancher();
const D = domaine();
const depart = (q: number): EtatJeu => { const e = garnir(vider(D.e), D.caisse, 'pain', q); return ok(S.activerTerres(avecSim(e, { pas: Math.max(1, e.simulation!.pas) }))).etat; };
const rations = (e: EtatJeu): number => e.simulation!.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + rationsDe(s.contenu, true), 0);

describe('au commun', () => {
  it('beaucoup de vivres : elle prend ce qui lui manque ; peu : elle s’arrête à deux jours', () => {
    const gens = depart(40).simulation!.personnes.filter((p) => p.statut !== 'libre').length;
    const m = ouvrir(depart(40));
    expect(mangerAuCommun(m, 9)).toBeGreaterThanOrEqual(9);
    const n = ouvrir(depart(40));
    mangerAuCommun(n, 1e6);
    const reste = rations(fermer(n));
    expect(reste).toBeGreaterThanOrEqual(LAISSE_AUX_GENS * gens - 1e-6);
    expect(reste).toBeLessThan(LAISSE_AUX_GENS * gens + 2);
    expect(mangerAuCommun(ouvrir(fermer(n)), 5)).toBe(0);
  });
});
