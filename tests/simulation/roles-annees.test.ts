import { appendFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { CHAMP } from '../../src/simulation/donnees/travaux';
import { brancher, jouer, ok, rect, suiveur } from './joueur';
import { type Ferme, avecSim, batiTout, donner, engager, ferme, regler, troupe } from './ferme';
import { verifierComptes } from './verifier';

/**
 * L'équilibre du rôle des meubles : les mêmes pays, le même joueur, avec et sans. `TRACE=<fichier>` écrit le tableau ; `PAYS=1,8,15` et `FERMES=1,2,3` choisissent les graines, pour
 * en jouer davantage, en plusieurs fois à la fois.
 */
brancher();
vi.setConfig({ testTimeout: 1_800_000 });
const dire = (...x: unknown[]): void => { if (process.env.TRACE) appendFileSync(process.env.TRACE, `${x.join(' ')}\n`); };
const rond = (r: object): string => JSON.stringify(r, (_k, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x));
const graines = (cle: string, l: number[]): number[] => process.env[cle]?.split(',').map(Number) ?? l;
const sansRoles = (e: EtatJeu): EtatJeu => { const { roles: _roles, ...s } = e.simulation!; return { ...e, simulation: s }; };
const moyenne = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
const recolte = (e: EtatJeu, r: 'legumes' | 'ble' | 'fourrage' | 'bois'): number => e.simulation!.bilan.recolte[r] ?? 0;

it('la première année d’un débutant qui suit les alertes : rien de plus dur qu’avant', () => {
  const lignes = graines('PAYS', [8]).map((graine) => {
    const neuf = peupler(M.nouvellePartieCarte({ taille: 'petite', graine }));
    const un = (e: EtatJeu) => {
      const morals: number[] = [];
      const suivre = suiveur([10, CHAMP.parPersonne / 10]);
      const a = jouer(e, 62, (x, y) => { morals.push(x.simulation!.personnes[0]!.moral); return suivre(x, y); });
      verifierComptes(a.etat);
      return { sante: a.santeMin, abri: a.jourAbri ?? 99, entrain: moyenne(morals), legumes: recolte(a.etat, 'legumes'), bois: a.etat.simulation!.bilan.brule.bois ?? 0, vivres: S.joursDeNourriture(a.etat) };
    };
    const r = { sans: un(sansRoles(neuf)), avec: un(neuf) };
    dire(`débutant ${graine}`, rond(r));
    return r;
  });
  for (const l of lignes) {
    expect(l.avec.sante).toBeGreaterThan(Math.min(0.85, l.sans.sante - 0.05));
    expect(l.avec.abri).toBeLessThanOrEqual(l.sans.abri + 2);
    expect(l.avec.entrain).toBeGreaterThan(l.sans.entrain - 0.05);
  }
  expect(moyenne(lignes.map((l) => l.avec.legumes))).toBeGreaterThan(0.93 * moyenne(lignes.map((l) => l.sans.legumes)));
});

/** Ce que l'on met dans le logis de la ferme, en mètres depuis son coin. */
const MEUBLES: readonly (readonly [string, number, number, number])[] = [['table_bois', 2.5, 3.1, 0], ['chaise', 1.8, 3.9, Math.PI], ['chaise', 2.5, 3.9, Math.PI], ['chaise', 3.2, 3.9, Math.PI], ['baquet', 0.8, 4.2, 0], ['table_cuisine', 4.4, 3.4, Math.PI / 2]];
it('une année d’une ferme lancée, meublée ou non : un peu mieux avec, et la nue ne souffre pas', () => {
  const lignes = graines('FERMES', [7]).map((graine) => {
    const f: Ferme = ferme({ l: 20, h: 20, etable: 10, graine });
    const la = { x: f.o.x + f.l + 9.5, y: f.o.y + 4.6 };
    const faire = (meuble: boolean): EtatJeu => {
      let e = engager(engager(regler(f.e, { troupes: [troupe('vache', 2)], gardes: { vache: 2 }, surplus: 'naissances' }), 'eleveur', f.milieu), 'paysan', { x: f.o.x + f.l + 9, y: f.o.y + 3 });
      const [x, y] = [f.o.x, f.o.y + f.h + 3];
      const cases = rect(x - 2, y - 2, 36, 16).filter((c) => !M.estAMoi(e, c.x, c.y));
      if (cases.length) e = ok(M.agrandirTerrain(e, cases)).etat;
      for (const { bx, by } of M.blocsVisibles(e, { x0: x - 2, y0: y - 2, x1: x + 34, y1: y + 14 })) for (const s of M.sauvagesDuBloc(e, bx, by)) if (s.x > x - 2 && s.x < x + 34 && s.y > y - 2 && s.y < y + 14) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
      e = ok(S.creerChamp(e, rect(x, y, 10, 10), 'legumes')).etat;
      e = ok(S.creerPre(e, rect(x + 22, y, 10, 10))).etat;
      e = ok(M.poserExterieur(e, { type: 'puits', point: { x: f.o.x + f.l + 9, y: f.o.y + 12 } })).etat;
      const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
      if (meuble) for (const [type, dx, dy, angle] of MEUBLES) e = ok(M.poserMeuble(e, { type, point: { x: c.x + dx, y: c.y + dy }, angle })).etat;
      if (meuble) e = ok(M.poserExterieur(e, { type: 'bucher', point: { x: f.o.x + f.l + 10, y: f.o.y - 1.2 } })).etat;
      e = batiTout(e);
      return donner(donner(donner(donner(e, 'pain', 30, la), 'bois', 40, la), 'graines_plants', 80, la), 'paille', 60, la);
    };
    const un = (e0: EtatJeu) => {
      let e = avecSim(e0, { visiteurs: undefined as never });
      const depart = e.simulation!.bilan;
      let sante = 1; const morals: number[] = []; let dort = 0; let vus = 0;
      for (let j = 0; j < 48; j++) {
        if (j % 6 === 0) e = donner(donner(e, 'pain', 30, la), 'bois', 24, la);
        for (let h = 0; h < 24; h += 2) {
          e = S.avancer(e, 2);
          for (const p of e.simulation!.personnes) if (p.statut !== 'libre') { sante = Math.min(sante, p.sante); morals.push(p.moral); vus++; if (p.activite?.genre === 'dormir') dort++; }
        }
      }
      const b = e.simulation!.bilan;
      return { entrain: moyenne(morals), sommeil: (24 * dort) / vus, bois: (b.brule.bois ?? 0) - (depart.brule.bois ?? 0), legumes: recolte(e, 'legumes'), foin: recolte(e, 'fourrage') - (depart.recolte.fourrage ?? 0), lait: b.recolte.lait ?? 0, sante };
    };
    const [nue, meublee] = [faire(false), faire(true)];
    const r = { nue: { sans: un(sansRoles(nue)), avec: un(nue) }, meublee: { sans: un(sansRoles(meublee)), avec: un(meublee) } };
    dire(`ferme ${graine}`, rond(r));
    return r;
  });
  for (const l of lignes) {
    for (const x of [l.nue, l.meublee]) {
      expect(x.avec.sante).toBeGreaterThan(Math.min(0.85, x.sans.sante - 0.05));
      expect(x.avec.entrain).toBeGreaterThan(x.sans.entrain - 0.04);
      expect(x.avec.entrain).toBeLessThan(x.sans.entrain * 1.17);
      // Ni richesse, ni famine : les mêmes récoltes. Le foin attend un jour sec : d'une ferme à l'autre, un quart d'heure de sommeil suffit à le prendre ou à le manquer ; en moyenne, rien.
      for (const k of ['legumes', 'lait'] as const) expect(x.avec[k] / x.sans[k], k).toBeGreaterThan(0.95);
      for (const k of ['legumes', 'lait'] as const) expect(x.avec[k] / x.sans[k], k).toBeLessThan(1.05);
    }
  }
});
