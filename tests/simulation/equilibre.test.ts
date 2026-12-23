import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/donnees/exterieur', async (o) => (await import('./hutte')).avecHutte(await o<typeof import('../../src/donnees/exterieur')>()));

import * as S from '../../src/simulation';
import { bonJoueur, brancher, jouer, nouvelle } from './joueur';
import { verifierComptes } from './verifier';

brancher();
const DEBUT_HIVER = 38;

describe('la première année', () => {
  it.each([1, 2, 3, 6, 9, 12, 17, 20])('seul mais prévoyant, le joueur la passe : une hutte, un toit, un feu, assez à manger (pays %i)', { timeout: 60000 }, (graine) => {
    const a = jouer(nouvelle(graine), 60, bonJoueur());
    verifierComptes(a.etat);
    // Une hutte la première semaine, la cabane et son feu bien avant l'hiver.
    expect(a.jourHutte).not.toBeNull();
    expect(a.jourHutte!).toBeLessThan(7);
    expect(a.jourAbri).not.toBeNull();
    expect(a.jourAbri!).toBeLessThan(DEBUT_HIVER - 5);
    expect(a.jourFoyer).not.toBeNull();
    expect(a.jourFoyer!).toBeLessThan(DEBUT_HIVER - 5);
    expect(a.santeMin).toBeGreaterThan(0.6);
    // Au printemps suivant, il est debout et ses champs sont semés.
    expect(a.etat.simulation!.personnes[0]!.sante).toBeGreaterThan(0.9);
    expect(S.champs(a.etat).some((c) => c.phase === 'pousse')).toBe(true);
  });

  it('celui qui ne fait rien est prévenu à temps, à chaque fois avec la cause', { timeout: 60000 }, () => {
    const a = jouer(nouvelle(1), 44, (e) => e);
    const jour = (id: string): number => a.alertes.get(id)?.jour ?? Infinity;
    expect(jour('oisif')).toBe(0);
    // La nourriture : plusieurs jours avant la faim, elle-même avant l'affaiblissement.
    expect(jour('nourriture')).toBeLessThanOrEqual(jour('faim:joueur') - 5);
    expect(jour('faim:joueur')).toBeLessThanOrEqual(jour('sante:joueur'));
    expect(a.alertes.get('sante:joueur')!.phrase).toMatch(/La cause : la faim\.$/);
    // L'hiver : au moins dix jours avant.
    expect(jour('toit')).toBeLessThanOrEqual(DEBUT_HIVER - 10);
    expect(a.etat.simulation!.personnes).toHaveLength(1);
  });
});
