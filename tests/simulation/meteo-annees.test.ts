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
 * La preuve que la météo ne gâche rien : les mêmes pays, le même joueur, avec et sans elle. `TRACE=<fichier>` écrit le tableau ; `PAYS=20` en joue davantage.
 */
brancher();
vi.setConfig({ testTimeout: 1_800_000 });
const TRACE = !!process.env.TRACE;
const dire = (...x: unknown[]): void => { if (TRACE) appendFileSync(process.env.TRACE!, `${x.join(' ')}\n`); };
const sansMeteo = (e: EtatJeu): EtatJeu => { const { meteo: _meteo, ...s } = e.simulation!; return { ...e, simulation: s }; };
const moyenne = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
const recolte = (e: EtatJeu, r: 'legumes' | 'ble' | 'fourrage' | 'bois'): number => e.simulation!.bilan.recolte[r] ?? 0;

it('la première année d’un débutant qui suit les alertes, dans le jeu entier : ni la santé, ni la maison, ni les récoltes n’y perdent', () => {
  const n = Number(process.env.PAYS ?? 6);
  const pays = Array.from({ length: n }, (_, i) => 1 + i * 7);
  const lignes = pays.map((graine) => {
    const neuf = peupler(M.nouvellePartieCarte({ taille: 'petite', graine }));
    const un = (e: EtatJeu) => {
      const a = jouer(e, 62, suiveur([10, CHAMP.parPersonne / 10]));
      verifierComptes(a.etat);
      return { sante: a.santeMin, abri: a.jourAbri ?? 99, legumes: recolte(a.etat, 'legumes'), ble: recolte(a.etat, 'ble'), vivres: S.joursDeNourriture(a.etat) };
    };
    const r = { sans: un(sansMeteo(neuf)), avec: un(neuf) };
    dire(`pays ${graine}`, JSON.stringify(r, (_k, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x)));
    return r;
  });
  const m = (q: 'sans' | 'avec', k: 'sante' | 'abri' | 'legumes' | 'vivres'): number => moyenne(lignes.map((l) => l[q][k]));
  dire('moyennes', (['sans', 'avec'] as const).map((q) => `${q} : santé la plus basse ${m(q, 'sante').toFixed(2)}, toit jour ${m(q, 'abri').toFixed(1)}, légumes ${m(q, 'legumes').toFixed(1)}, vivres ${m(q, 'vivres').toFixed(1)}`));
  for (const l of lignes) {
    expect(l.avec.sante).toBeGreaterThan(Math.min(0.85, l.sans.sante - 0.05));
    expect(l.avec.abri).toBeLessThanOrEqual(l.sans.abri + 2);
  }
  expect(m('avec', 'legumes')).toBeGreaterThan(0.95 * m('sans', 'legumes'));
});

it('trois ans d’une ferme déjà lancée, avec ses champs, son foin et ses vaches : de quelques pour cent au plus', () => {
  const ANS = Number(process.env.ANS ?? 3);
  // Les pays où la ferme d'essai tient sans gêne.
  const fermes: { graine: number; f: Ferme }[] = [];
  for (let graine = 1; fermes.length < Number(process.env.FERMES ?? 3); graine++) { try { fermes.push({ graine, f: ferme({ l: 20, h: 20, etable: 10, graine }) }); } catch { /* un rocher, de l'eau : au suivant */ } }
  const lignes = fermes.map(({ graine, f }) => {
    let e = engager(engager(regler(f.e, { troupes: [troupe('vache', 2)], gardes: { vache: 2 }, surplus: 'naissances' }), 'eleveur', f.milieu), 'paysan', { x: f.o.x + f.l + 9, y: f.o.y + 3 });
    // De la terre au sud : deux champs et un pré.
    const [x, y] = [f.o.x, f.o.y + f.h + 3];
    const cases = rect(x - 2, y - 2, 36, 16).filter((c) => !M.estAMoi(e, c.x, c.y));
    if (cases.length) e = ok(M.agrandirTerrain(e, cases)).etat;
    for (const { bx, by } of M.blocsVisibles(e, { x0: x - 2, y0: y - 2, x1: x + 34, y1: y + 14 })) for (const s of M.sauvagesDuBloc(e, bx, by)) if (s.x > x - 2 && s.x < x + 34 && s.y > y - 2 && s.y < y + 14) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
    const champs = [S.creerChamp(e, rect(x, y, 10, 10), 'legumes')].map((r) => (e = ok(r).etat));
    expect(champs).toHaveLength(1);
    e = ok(S.creerChamp(e, rect(x + 11, y, 10, 10), 'pois')).etat;
    e = ok(S.creerPre(e, rect(x + 22, y, 10, 10))).etat;
    e = batiTout(ok(M.poserExterieur(e, { type: 'puits', point: { x: f.o.x + f.l + 9, y: f.o.y + 12 } })).etat);
    const la = { x: f.o.x + f.l + 9.5, y: f.o.y + 4.6 };
    e = donner(donner(donner(donner(e, 'pain', 30, la), 'bois', 40, la), 'graines_plants', 80, la), 'paille', 60, la);
    const un = (e0: EtatJeu) => {
      const depart = e0.simulation!.bilan.recolte;
      let e1 = avecSim(e0, { visiteurs: undefined as never });
      let sante = 1; let malades = 0;
      for (let j = 0; j < ANS * 48; j++) {
        // De quoi manger et se chauffer : l'essai ne porte que sur le temps.
        if (j % 6 === 0) e1 = donner(donner(e1, 'pain', 30, la), 'bois', 12, la);
        const av = e1.simulation!.elevage!.pres[0]!;
        e1 = S.avancer(e1, 24);
        const ap = e1.simulation!.elevage!.pres[0]!;
        if (process.env.PRE && (av.phase !== ap.phase || ap.mouille !== av.mouille || j % 48 === 12 || j % 48 === 26)) dire(e0.simulation!.meteo ? 'avec' : 'sans', j, av.phase, '>', ap.phase, ap.mouille ?? '', ap.herbe.toFixed(2), 'fait', ap.fait.toFixed(1), JSON.stringify(ap.coupes), recolte(e1, 'fourrage').toFixed(1), e1.simulation!.personnes.map((p) => `${p.id.slice(0, 12)} ${p.sante.toFixed(2)} ${JSON.stringify(Object.values(p.besoins).map((b) => +b.toFixed(1)))}`).join(' '));
        sante = Math.min(sante, ...e1.simulation!.personnes.filter((p) => p.statut !== 'libre').map((p) => p.sante));
        if (e1.simulation!.elevage!.enclos[0]!.troupes.some((t) => t.malade !== undefined)) malades++;
      }
      const s = e1.simulation!;
      expect(s.elevage!.enclos[0]!.troupes[0]!.adultes).toBeGreaterThanOrEqual(2);
      return { legumes: recolte(e1, 'legumes'), foin: recolte(e1, 'fourrage') - (depart.fourrage ?? 0), lait: s.bilan.recolte.lait ?? 0, sante, malades };
    };
    const r = { sans: un(sansMeteo(e)), avec: un(e) };
    dire(`ferme ${graine}`, JSON.stringify(r, (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
    return r;
  });
  const part = (k: 'legumes' | 'foin' | 'lait'): number => moyenne(lignes.map((l) => l.avec[k])) / moyenne(lignes.map((l) => l.sans[k]));
  dire(`avec météo, sur ${ANS} ans : légumes ${(100 * part('legumes')).toFixed(1)} %, foin ${(100 * part('foin')).toFixed(1)} %, lait ${(100 * part('lait')).toFixed(1)} %`);
  expect(part('legumes')).toBeGreaterThan(0.9);
  expect(part('foin')).toBeGreaterThan(0.85);
  expect(part('lait')).toBeGreaterThan(0.95);
  for (const l of lignes) {
    expect(l.avec.sante).toBeGreaterThan(l.sans.sante - 0.05);
    expect(l.avec.malades).toBeLessThanOrEqual(l.sans.malades + 2);
  }
});
