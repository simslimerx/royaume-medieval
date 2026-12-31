import { describe, expect, it, vi } from 'vitest';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, batirPiece, donner, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { detacher, placeDeBete } from '../../src/simulation/attelage';
import { ouvrir } from '../../src/simulation/monde';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Décision du créateur : une bête menée ou qui attend ne se tient jamais sur un tas, un objet, un champ ni dans un chantier ; elle se range à côté. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 180_000 });

type P = { x: number; y: number };
/** Des tas côte à côte, deux réserves, un champ, une maison, un transporteur et son âne. */
function transport(graine: number): { e: EtatJeu; p: (x: number, y: number) => P } {
  const d = domaine({ graine });
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  let e = ok(S.activerAttelage(d.e)).etat;
  for (const [type, x, y] of [['bucher', 6, 14], ['tas_pierres', 10, 14]] as const) e = ok(M.poserExterieur(e, { type, point: p(x, y) })).etat;
  e = batiTout(e);
  for (const [r, q, x, y] of [['bois', 40, 31, 30], ['bois', 40, 32.4, 30], ['bois', 40, 31, 31.4], ['pierre', 40, 27, 31], ['pierre', 40, 28.4, 31]] as const) e = donner(e, r, q, p(x, y));
  return { e: engager(donner(e, 'pain', 200, p(9, 9)), 'transporteur', p(12, 12)), p };
}
const tasDe = (e: EtatJeu): readonly S.Stock[] => e.simulation!.stocks.filter((s) => s.genre === 'sol' && !s.charrette && Object.values(s.contenu).some((q) => q! > 0));

describe('l’âne et les tas', () => {
  it('dix mille instants de transport : jamais sur un tas, et le bois rentre', () => {
    let [instants, menes] = [0, 0];
    for (const graine of [1, 5, 34]) {
      let { e } = transport(graine);
      const bois = (x: EtatJeu): number => x.simulation!.stocks.filter((s) => s.genre === 'reserve' && !s.baluchon).reduce((n, s) => n + (s.contenu.bois ?? 0), 0);
      for (let i = 0; i < 1700; i++) {
        e = S.avancer(e, 1 / 60);
        // Entre deux minutes aussi : c'est ce que l'on voit.
        for (const t of [0, 0.5]) {
          const x = { ...e, horloge: { ...e.horloge, heure: e.horloge.heure + t / 60 } };
          for (const b of S.attelage(x)!.betes) {
            instants++;
            if (b.meneur) menes++;
            for (const s of tasDe(e)) expect(Math.hypot(s.x - b.x, s.y - b.y), `pays ${graine}, minute ${i}`).toBeGreaterThan(0.85);
            const lui = b.avec === 'bat' && e.simulation!.personnes.find((q) => q.id === b.meneur);
            if (lui && !lui.chemin.length) expect(Math.hypot(lui.x - b.x, lui.y - b.y)).toBeLessThan(2.4);
          }
        }
      }
      expect(bois(e)).toBeGreaterThan(30);
      verifierComptes(e);
    }
    expect(instants).toBeGreaterThan(10_000);
    expect(menes).toBeGreaterThan(500);
  });
  it.each([
    ['un tas', (e: EtatJeu, b: P) => donner(donner(e, 'bois', 40, b), 'bois', 40, { x: b.x + 1.2, y: b.y })],
    ['un champ semé', (e: EtatJeu, b: P) => ok(S.creerChamp(e, Array.from({ length: 25 }, (_, i) => ({ x: Math.floor(b.x) - 2 + (i % 5), y: Math.floor(b.y) - 2 + Math.floor(i / 5) })), 'legumes')).etat],
    ['un chantier', (e: EtatJeu, b: P) => batirPiece(e, { x: Math.floor(b.x) - 2, y: Math.floor(b.y) - 2 }, { x: Math.floor(b.x) + 3, y: Math.floor(b.y) + 3 })],
  ] as const)('lâchée sur %s : elle attend à côté, sur du sol libre', (_nom, dessous) => {
    const { e: e0, p } = transport(1);
    const la = p(20, 28);
    let e = dessous(e0, la);
    const id = e.simulation!.attelage!.betes[0]!.id;
    e = avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((b) => ({ ...b, ...la, meneur: 'joueur' })) }, personnes: e.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, x: la.x + 1.6, y: la.y, chemin: [], mene: { bete: id, avec: 'bat' } } : q)) });
    const m = ouvrir(e);
    expect(placeDeBete(m, la, id)).toBe(false);
    const lui = detacher(m, m.sim.personnes.find((q) => q.id === 'joueur')!);
    const b = m.sim.attelage!.betes[0]!;
    expect(lui.mene).toBeUndefined();
    expect(b.meneur).toBeUndefined();
    expect(placeDeBete(m, b, id)).toBe(true);
    expect(Math.hypot(b.x - la.x, b.y - la.y)).toBeLessThan(6);
  });
  it('sur du sol libre, elle ne bouge pas d’un pas quand on la lâche', () => {
    const { e: e0, p } = transport(1);
    const la = p(20, 28);
    const id = e0.simulation!.attelage!.betes[0]!.id;
    const e = avecSim(e0, { attelage: { ...e0.simulation!.attelage!, betes: e0.simulation!.attelage!.betes.map((b) => ({ ...b, ...la, meneur: 'joueur' })) }, personnes: e0.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, x: la.x + 1.6, y: la.y, chemin: [], mene: { bete: id, avec: 'bat' } } : q)) });
    const m = ouvrir(e);
    detacher(m, m.sim.personnes.find((q) => q.id === 'joueur')!);
    expect(m.sim.attelage!.betes[0]).toMatchObject(la);
  });
});
