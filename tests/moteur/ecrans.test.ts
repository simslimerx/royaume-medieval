import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { maisonNeuve } from '../../src/jeu/banc/meubles-neufs';
import { ecransDesMeubles } from '../../src/jeu/moteur/ecrans';
import { couper } from '../../src/jeu/moteur/murs-lumiere';
import { contient } from '../../src/jeu/moteur/placement';
import * as M from '../../src/modele';
import { lumiereFlamme } from '../../src/rendu/lumieres';

beforeAll(() => M.brancherCarte(generateur, climatPour));
describe('le paravent posé arrête la lumière', () => {
  const tour = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
  it('ses quatre panneaux, à sa place ; derrière lui, il fait noir ; à côté, non', () => {
    const l = maisonNeuve(); const p = M.poseMonde(l.e, l.e.meubles.find((m) => m.id === l.pose.paravent)!);
    const ecrans = ecransDesMeubles(l.e, tour);
    expect(ecrans).toHaveLength(4);
    const r = couper({ l: lumiereFlamme(p.x, p.y - 1.5, 4), part: 1 }, { plans: [], ouverte: () => 0, toit: () => 0, ecrans });
    const clair = (x: number, y: number): boolean => r.some((q) => !q.l.decoupe || contient(q.l.decoupe, { x, y }));
    // Tout le long de son ombre, charnières comprises : pas un filet de lumière.
    for (let i = -80; i <= 80; i++) expect(clair(p.x + i * 0.0125, p.y + 1), `${i}`).toBe(false);
    expect([clair(p.x, p.y + 1), clair(p.x + 0.5, p.y + 1.5), clair(p.x, p.y - 2.5), clair(p.x - 2, p.y - 0.5)]).toEqual([false, false, true, true]);
  });
  it('pas encore bâti, ou à un autre niveau, ou loin de l’écran : il n’arrête rien', () => {
    const l = maisonNeuve(); const id = l.pose.paravent;
    const meubles = (auNiveau: number) => ({ ...l.e, meubles: l.e.meubles.map((m) => (m.id === id ? { ...m, auNiveau } : m)) });
    expect(ecransDesMeubles(meubles(-1), tour)).toEqual([]);
    expect(ecransDesMeubles({ ...l.e, simulation: { ...l.e.simulation!, faits: l.e.simulation!.faits!.filter((f) => f.id !== id) } }, tour)).toEqual([]);
    expect(ecransDesMeubles(l.e, { x0: 9e3, y0: 9e3, x1: 9.1e3, y1: 9.1e3 })).toEqual([]);
  });
});
