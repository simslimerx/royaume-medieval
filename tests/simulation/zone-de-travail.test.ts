import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, rallier } from './joueur';

/** Une zone peinte au doigt, pour un travail d'un employé (`zone-peinte.ts`). */
brancher();
const D = domaine();
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
const carre = (x: number, y: number, l: number, h: number): S.CasePeinte[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));

describe('la peindre', () => {
  it('le rond qui la contient, et ses cases, même en deux morceaux', () => {
    const z = S.zonePeinte([...carre(10, 20, 3, 2), ...carre(16, 20, 2, 1), { x: 10, y: 20 }])!;
    expect(z.cases).toEqual([[20, 10, 13, 16, 18], [21, 10, 13]]);
    expect(S.nombreDeCases(z)).toBe(8);
    expect(S.casesPeintes(z)).toHaveLength(8);
    expect([[12.9, 21.5], [13.1, 20.5], [16, 20], [17, 21.5]].map(([x, y]) => S.dansLaZone(z, { x: x!, y: y! }))).toEqual([true, false, true, false]);
  });
  it('rien, ou beaucoup trop : pas de zone', () => {
    expect(S.zonePeinte([])).toBeNull();
    expect(S.zonePeinte(carre(0, 0, 100, 100))).toBeNull();
    expect(S.zonePeinte([{ x: 1.5, y: 2 }])).toBeNull();
  });
});

/** Quatre arbres à lui ; la zone ne couvre que le premier. */
function depart(): { e: EtatJeu; arbres: { id: string; x: number; y: number }[] } {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(donner(e, 'outils', 8, p(10, 13)), 'bucheron', p(18, 16), 0);
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  const c = p(24, 22);
  const loin = (s: { x: number; y: number }): number => Math.hypot(s.x - c.x, s.y - c.y);
  const arbres = M.blocsVisibles(e, { x0: c.x - 45, y0: c.y - 45, x1: c.x + 45, y1: c.y + 45 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y))).sort((a, b) => loin(a) - loin(b)).slice(0, 4);
  for (const a of arbres) e = rallier(e, a);
  return { e, arbres };
}
const autour = (a: { x: number; y: number }): S.ZoneDeTravail => S.zonePeinte(carre(Math.floor(a.x) - 1, Math.floor(a.y) - 1, 3, 3))!;

describe('y travailler', () => {
  it('il ne coupe que là, et la sauvegarde la garde', () => {
    const d = depart();
    const zone = autour(d.arbres[0]!);
    let e = ok(S.donnerConsignes(d.e, 'ouvrier-0', [{ travaux: ['abattre'], zone }])).etat;
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.personnes.find((q) => q.id === 'ouvrier-0')!.consignes).toEqual([{ travaux: ['abattre'], zone }]);
    const vus = new Set<string>();
    for (let i = 0; i < 60; i++) { e = S.avancer(e, 1); for (const t of e.simulation!.taches) if (t.genre === 'abattre') vus.add(t.sauvageId!); }
    expect([...vus]).toContain(d.arbres[0]!.id);
    const tous = new Map(d.arbres.map((a) => [a.id, a]));
    for (const id of vus) expect(!tous.has(id) || S.dansLaZone(zone, tous.get(id)!)).toBe(true);
  });
  it('seules les tâches possibles à cet endroit se proposent', () => {
    const d = depart();
    expect(S.travauxIci(d.e, autour(d.arbres[0]!))).toEqual(expect.arrayContaining(['abattre', 'glaner']));
    expect(S.travauxIci(d.e, autour(d.arbres[0]!))).not.toContain('becher');
    const tas = epandre(d.e, 'bois', 6, p(30, 30), 24);
    const s = tas.simulation!.stocks.find((x) => x.genre === 'sol' && x.contenu.bois)!;
    expect(S.travauxIci(tas, autour(s))).toEqual(expect.arrayContaining(['ranger', 'scier']));
  });
});
