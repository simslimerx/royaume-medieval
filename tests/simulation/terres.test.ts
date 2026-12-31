import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** À qui sont les choses, dans un vrai pays (`terres.ts`). */
brancher();
const D = domaine();
const HALLE = `maison/${D.halle}`;
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
const carre = (x: number, y: number, l: number, h: number): S.CasePeinte[] => Array.from({ length: l * h }, (_, i) => ({ x: Math.floor(D.o.x) + x + (i % l), y: Math.floor(D.o.y) + y + Math.floor(i / l) }));
/** Le domaine, avant qu'on ne lui dise à qui sont les choses. */
const NU = ((): EtatJeu => { const { terres: _t, ...sim } = D.e.simulation!; return { ...D.e, simulation: sim }; })();
function depart(): EtatJeu {
  let e = sansSouci(vider({ ...NU, horloge: { ...NU.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(engagerA(donner(e, 'outils', 8, p(10, 13)), 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1);
  return avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
}
/** Une ancienne partie : du temps y est déjà passé. */
const ouvrir = (e: EtatJeu): EtatJeu => ok(S.activerTerres(avecSim(e, { pas: Math.max(1, e.simulation!.pas) }))).etat;
const zones = (e: EtatJeu): readonly S.Zone[] => S.lesZones(e)!;
const cases = (z: S.Zone): number => z.masque.lignes.reduce((n, l) => { for (let i = 0; i < l.length; i += 2) n += l[i + 1]! - l[i]!; return n; }, 0);
const confier = (e: EtatJeu, id: string, travaux: readonly S.GenreTravail[]): EtatJeu => ok(S.donnerConsignes(e, id, [{ travaux }])).etat;

describe('à l’ouverture', () => {
  it('une ancienne partie : tout le terrain est commun, sa maison comprise, et rien ne change', () => {
    const e = ouvrir(depart());
    expect(zones(e).map((z) => z.sorte)).toEqual(['commune']);
    const f = S.avancer(e, 3);
    expect(zones(f)).toHaveLength(1);
    expect(ok(S.activerTerres(e)).etat).toBe(e);
  });
  it('se garde dans la sauvegarde ; illisible, on recommence', () => {
    const e = ok(S.peindreTerre(ouvrir(depart()), { sorte: 'personnelle', a: COLIN, cases: carre(20, 20, 4, 3) })).etat;
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.terres).toEqual(e.simulation!.terres);
  });
  it('un pays neuf : la première maison bâtie sort du commun et devient à lui', () => {
    const e = ouvrir(depart());
    const neuf = avecSim(e, { terres: { liste: e.simulation!.terres!.liste } });
    const f = S.avancer(neuf, 2);
    expect(zones(f).map((z) => [z.sorte, z.a]).sort()).toEqual([['commune', undefined], ['personnelle', S.ID_JOUEUR]]);
    // Une seule fois.
    expect(zones(S.avancer(f, 3))).toHaveLength(2);
  });
});

describe('qui se sert où', () => {
  /** Des bûches rangées dans la halle ; la halle n'est plus qu'au joueur. */
  const prive = (): EtatJeu => {
    let e = ok(S.reglerEntrepot(epandre(depart(), 'bois', 40, p(16, 14), 24), HALLE, 'bois', 40)).etat;
    for (let i = 0; i < 72 && e.simulation!.stocks.some((s) => s.genre === 'sol' && (s.contenu.bois ?? 0) > 0); i++) e = S.avancer(e, 1);
    e = ok(S.reglerEntrepot(ok(S.reglerEntrepot(e, HALLE, 'bois', 0)).etat, HALLE, 'planches', 8)).etat;
    return ouvrir(e);
  };
  const scie = (e: EtatJeu, heures: number): number => { for (let i = 0; i < heures; i++) e = S.avancer(e, 1); verifierComptes(e); return e.simulation!.bilan.fabrique.planches ?? 0; };
  it('commun : il se sert ; à lui seul : l’employé n’y touche pas', () => {
    const e = confier(prive(), AUBIN, ['scier']);
    const id = zones(e)[0]!.id;
    expect(e.simulation!.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.bois ?? 0), 0)).toBeGreaterThan(20);
    expect(scie(e, 30)).toBeGreaterThan(0);
    expect(scie(ok(S.effacerTerre(e, id)).etat, 30)).toBe(0);
  });
});

describe('peindre', () => {
  const e = ouvrir(depart());
  it('une zone personnelle sort du commun, se repeint, et s’en va avec la personne', () => {
    const n = cases(zones(e)[0]!);
    const f = ok(S.peindreTerre(e, { sorte: 'personnelle', a: COLIN, cases: carre(20, 20, 5, 4) })).etat;
    expect(zones(f).map((z) => [z.sorte, z.a, cases(z)])).toEqual([['commune', undefined, n - 20], ['personnelle', COLIN, 20]]);
    const id = zones(f)[1]!.id;
    const g = ok(S.peindreTerre(f, { id, sorte: 'personnelle', cases: carre(20, 20, 2, 2) })).etat;
    expect(zones(g).find((z) => z.id === id)).toMatchObject({ a: COLIN });
    expect(cases(zones(g).find((z) => z.id === id)!)).toBe(4);
    const parti = S.avancer(avecSim(f, { personnes: f.simulation!.personnes.filter((q) => q.id !== COLIN) }), 1.1);
    expect(zones(parti).map((z) => z.sorte)).toEqual(['commune']);
  });
  it('pas chez les autres, pas sans case, pas à un inconnu', () => {
    expect(refus(S.peindreTerre(e, { sorte: 'commune', cases: [{ x: 0, y: 0 }] }))).toMatch(/pas à toi/);
    expect(refus(S.peindreTerre(e, { sorte: 'commune', cases: [] }))).toMatch(/au moins une case/);
    expect(refus(S.peindreTerre(e, { sorte: 'personnelle', a: 'personne', cases: carre(20, 20, 2, 2) }))).toMatch(/ne travaille pas/);
    expect(ok(S.peindreTerre(e, { sorte: 'louer', prix: 12.4, cases: carre(20, 20, 8, 8) })).etat.simulation!.terres!.liste.at(-1)).toMatchObject({ sorte: 'louer', prix: 12 });
  });
});
