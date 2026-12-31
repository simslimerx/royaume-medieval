import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, garnir, quiProduisent, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { IdOutil } from '../../src/simulation/donnees/outils';
import { brancher, ok, rallier } from './joueur';
import { verifierComptes } from './verifier';

/** Un ordre attend son outil sans se perdre (`outils-attente.ts`). Personne ne rend le sien pour qu'un autre s'en serve : c'est la décision du créateur. */
brancher();
const D = domaine();
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const TOUS: readonly IdOutil[] = ['hache', 'pelle', 'faux', 'pioche', 'marteau'];
const outiller = (e: EtatJeu, l: readonly IdOutil[]): EtatJeu => avecSim(e, { outils: { ...e.simulation!.outils!, liste: l.map((outil, i) => ({ id: `essai-${i}`, outil, qualite: 'fer' as const, usure: 0, reparations: 0 })) } });
const qui = (e: EtatJeu, id: string): S.Personne => e.simulation!.personnes.find((q) => q.id === id)!;
const tot = (e: EtatJeu, r: 'bois' | 'planches'): number => e.simulation!.stocks.reduce((n, s) => n + (s.contenu[r] ?? 0), 0) + e.simulation!.personnes.reduce((n, q) => n + (q.porte[r] ?? 0), 0);
const coupe = (e: EtatJeu, id: string): boolean => qui(e, id).activite.cle?.[0] === 't';
/** Deux ouvriers, un seul outil de chaque sorte, une aire couverte garnie ; le personnage du joueur ne fait rien. */
function depart(outils: readonly IdOutil[] = TOUS): { e: EtatJeu; aire: string; arbres: string[]; pied: { x: number; y: number } } {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } }));
  e = engagerA(engagerA(e, 'paysan', p(18, 16), 0), 'cuisinier', p(20, 16), 1);
  // Logés pour de bon : l'essai ne porte que sur l'outil.
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  e = batiTout(ok(M.poserExterieur(e, { type: 'aire_couverte', point: p(24, 22) })).etat);
  const id = e.exterieurs.at(-1)!.id;
  e = outiller(ok(S.activerOutils(e)).etat, outils);
  for (const [r, q] of [['bois', 12], ['planches', 4]] as const) e = garnir(e, id, r, q);
  if (outils.length) e = garnir(e, D.caisse, 'outils', outils.length);
  const c = p(24, 22);
  const loin = (s: { x: number; y: number }): number => Math.hypot(s.x - c.x, s.y - c.y);
  const arbres = M.blocsVisibles(e, { x0: c.x - 45, y0: c.y - 45, x1: c.x + 45, y1: c.y + 45 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y))).sort((a, b) => loin(a) - loin(b)).slice(0, 6);
  for (const a of arbres) e = rallier(e, a);
  // Tout le bosquet autour du premier est à toi.
  const [x0, y0] = [Math.floor(arbres[0]!.x) - 16, Math.floor(arbres[0]!.y) - 16];
  const bosquet = M.agrandirTerrain(e, Array.from({ length: 33 * 33 }, (_, i) => ({ x: x0 + (i % 33), y: y0 + Math.floor(i / 33) })).filter((c) => !M.estAMoi(e, c.x, c.y)));
  if (bosquet.ok) e = bosquet.etat;
  e = quiProduisent(e);
  return { e, aire: `objet/${id}`, arbres: arbres.map((a) => a.id), pied: arbres[0]! };
}
const garder = (e: EtatJeu, aire: string, n = 60): EtatJeu => ok(S.reglerEntrepot(e, aire, 'planches', n)).etat;
const couper = (e: EtatJeu, id: string, arbres: readonly string[]): EtatJeu => arbres.reduce((x, sauvageId) => ok(S.ordonner(x, id, { genre: 'abattre', sauvageId }, { file: true })).etat, e);
/** Colin seul fabrique : il scie, la hache en main. */
const quiScie = (e: EtatJeu): EtatJeu => { const f = S.avancer(ok(S.reglerFabrication(e, AUBIN, false)).etat, 1); expect(qui(f, COLIN).activite.cle).toBe('q:2'); return f; };
function suivre(e: EtatJeu, heures: number, voir: (e: EtatJeu) => void | boolean): EtatJeu {
  for (let k = 0; k < heures * 6; k++) { e = S.avancer(e, 1 / 6); if (voir(e) === true) break; }
  return e;
}

describe('un ordre attend son outil', () => {
  it.each([true, false])('la hache prise : la file reste entière, et il coupe dès que l’autre la pose (de lui-même : %s)', (autonome) => {
    const d = depart();
    let e = quiScie(garder(d.e, d.aire));
    e = S.avancer(couper(ok(S.reglerAutonomie(e, AUBIN, autonome)).etat, AUBIN, d.arbres.slice(0, 4)), 0.2);
    expect(qui(e, AUBIN).ordres).toHaveLength(4);
    expect(qui(e, AUBIN).refus?.phrase).toBe('La hache est déjà prise.');
    // Colin garde la hache jusqu'au bout de sa planche.
    expect(qui(e, COLIN).activite.cle).toBe('q:2');
    e = suivre(e, 6, (x) => coupe(x, AUBIN));
    expect(coupe(e, AUBIN)).toBe(true);
    // Le refus ne se lit plus : il s'y est mis.
    expect(qui(e, AUBIN).refus).toBeUndefined();
    verifierComptes(e);
  });
  it('en attendant, il fait autre chose, et reprend l’ordre ensuite', () => {
    const d = depart();
    let e = couper(quiScie(garder(d.e, d.aire)), AUBIN, d.arbres.slice(0, 2));
    e = epandre(e, 'paille', 12, p(30, 20));
    let range = false;
    e = S.avancer(e, 0.2);
    range = qui(e, AUBIN).activite.genre === 'porter';
    e = suivre(e, 8, (x) => { range ||= qui(x, AUBIN).activite.genre === 'porter'; return coupe(x, AUBIN); });
    expect([range, coupe(e, AUBIN), qui(e, AUBIN).ordres.length]).toEqual([true, true, 2]);
  });
  it('un ordre sans outil, donné après, n’attend pas derrière', () => {
    const d = depart();
    let e = epandre(couper(quiScie(garder(d.e, d.aire)), AUBIN, d.arbres.slice(0, 1)), 'paille', 6, p(30, 20));
    e = ok(S.ordonner(e, AUBIN, { genre: 'ranger' }, { file: true })).etat;
    e = S.avancer(e, 0.1);
    const la = qui(e, AUBIN);
    expect(la.ordres).toHaveLength(2);
    expect([la.activite.genre, la.activite.ordre]).toEqual(['porter', la.ordres[1]!.id]);
  });
  it('plus une seule hache : l’ordre reste, le jeu dit quoi faire ; une hache revient, il s’y met', () => {
    const d = depart(TOUS.slice(1));
    let e = S.avancer(couper(d.e, AUBIN, d.arbres.slice(0, 2)), 3);
    expect(qui(e, AUBIN).ordres).toHaveLength(2);
    expect(S.alertes(e).find((a) => a.id === 'outil:hache')).toMatchObject({ niveau: 'attention', action: { genre: 'tailler_outil', outil: 'hache' } });
    e = S.avancer(outiller(garnir(e, D.caisse, 'outils', 1), TOUS), 0.5);
    expect(coupe(e, AUBIN)).toBe(true);
  });
  it('une raison qui n’est pas l’outil l’efface comme avant, et se dit', () => {
    const d = depart();
    let e = couper(d.e, AUBIN, d.arbres.slice(0, 1));
    e = S.avancer(ok(S.reglerImportance(e, 'abattre', 0)).etat, 0.2);
    expect(qui(e, AUBIN).ordres).toHaveLength(0);
    expect(qui(e, AUBIN).refus?.phrase).toContain('est arrêté');
  });
  it('l’arbre n’est plus là : l’ordre qui attendait s’oublie', () => {
    const d = depart();
    let e = S.avancer(couper(quiScie(garder(d.e, d.aire)), AUBIN, d.arbres.slice(0, 1)), 0.2);
    e = S.avancer(ok(S.annulerTache(e, e.simulation!.taches[0]!.id)).etat, 0.2);
    expect([qui(e, AUBIN).ordres.length, qui(e, AUBIN).refus]).toEqual([0, undefined]);
  });
  it('« Oublier tes ordres » oublie aussi ce qu’il attendait', () => {
    const d = depart();
    const e = ok(S.annulerOrdres(S.avancer(couper(quiScie(garder(d.e, d.aire)), S.ID_JOUEUR, d.arbres.slice(0, 1)), 0.2), S.ID_JOUEUR)).etat;
    expect([qui(e, S.ID_JOUEUR).ordres.length, qui(e, S.ID_JOUEUR).refus]).toEqual([0, undefined]);
  });
  it('la sauvegarde garde l’attente', () => {
    const d = depart();
    const e = S.avancer(couper(quiScie(garder(d.e, d.aire)), AUBIN, d.arbres.slice(0, 2)), 0.2);
    const lu = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(qui(lu, AUBIN).ordres).toHaveLength(2);
    expect(qui(lu, AUBIN).ordres).toEqual(qui(e, AUBIN).ordres);
    expect(qui(lu, AUBIN).ordres.every((o) => o.attend !== undefined)).toBe(true);
    expect(qui(lu, AUBIN).refus).toEqual(qui(e, AUBIN).refus);
  });
});

describe('les cinq outils', () => {
  it('pioche, faux, pelle : le second attend son tour et l’obtient', () => {
    const d = depart();
    const c = p(20, 20);
    for (const [genre, sorte] of [['enlever_rocher', 'rocher'], ['debroussailler', 'buisson']] as const) {
      const l = M.blocsVisibles(d.e, { x0: c.x - 90, y0: c.y - 90, x1: c.x + 90, y1: c.y + 90 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(d.e, bx, by)).filter((s) => s.sorte === sorte && (sorte === 'rocher' || M.estBuisson(s)) && M.constructible(M.carteDe(d.e)!, Math.floor(s.x), Math.floor(s.y))).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, 2);
      let e = l.reduce((x, s) => rallier(x, s), d.e);
      [COLIN, AUBIN].forEach((id, i) => { e = ok(S.ordonner(e, id, { genre, sauvageId: l[i]!.id })).etat; });
      e = S.avancer(e, 0.2);
      expect([COLIN, AUBIN].map((id) => [qui(e, id).ordres.length, qui(e, id).ordres[0]!.attend !== undefined])).toEqual([[1, false], [1, true]]);
      e = suivre(e, 24 * 4, (x) => qui(x, AUBIN).ordres.length === 0);
      expect(e.simulation!.taches).toHaveLength(0);
    }
    // Deux champs à bêcher, une pelle : le second ordre n'est pas refusé.
    let e: EtatJeu = { ...d.e, horloge: { ...d.e.horloge } };
    const champs = [30, 40].map((x) => { const r = ok(S.creerChamp(e, Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(p(x, 30).x) + (i % 6), y: Math.floor(p(x, 30).y) + Math.floor(i / 6) })), 'ble')); e = r.etat; return r.parcelleId!; });
    e = S.avancer(ok(S.ordonner(e, COLIN, { genre: 'champ', parcelleId: champs[0]!, risque: true })).etat, 0.2);
    const r = S.ordonner(e, AUBIN, { genre: 'champ', parcelleId: champs[1]!, risque: true });
    expect(r.ok).toBe(true);
    if (r.ok) expect(qui(S.avancer(r.etat, 0.2), AUBIN).ordres[0]!.attend).toBeDefined();
  });
  it('marteau : deux chantiers, un seul marteau, le second attend et se bâtit', () => {
    const d = depart();
    let e = d.e;
    const pose = [30, 36].map((x) => { e = ok(M.poserExterieur(e, { type: 'aire_couverte', point: p(x, 30) })).etat; return e.exterieurs.at(-1)!.id; });
    for (const [r, q] of [['bois', 150], ['planches', 80], ['paille', 60], ['clous', 60], ['pierre', 60]] as const) e = epandre(e, r, q, p(26, 26));
    [COLIN, AUBIN].forEach((id, i) => { e = ok(S.ordonner(e, id, { genre: 'chantier', chantierId: pose[i]! })).etat; });
    let attendu = false;
    e = suivre(e, 24 * 12, (x) => { attendu ||= [COLIN, AUBIN].some((id) => qui(x, id).ordres.some((o) => o.attend !== undefined)); return pose.every((id) => S.estFait(x, id)); });
    expect([attendu, pose.map((id) => S.estFait(e, id))]).toEqual([true, [true, true]]);
  });
  it('trois files données à la même minute, une hache : l’un après l’autre, et rien ne tourne en rond', () => {
    const d = depart();
    let e = engagerA(d.e, 'paysan', p(22, 16), 2);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
    const eux = [COLIN, AUBIN, 'ouvrier-2'];
    eux.forEach((id, i) => { e = couper(e, id, d.arbres.slice(i * 2, i * 2 + 2)); });
    let ensemble = 0;
    e = suivre(e, 24 * 9, (x) => { ensemble = Math.max(ensemble, eux.filter((id) => coupe(x, id) && qui(x, id).activite.etape === 'faire').length); return eux.every((id) => !qui(x, id).ordres.length); });
    expect([ensemble, eux.map((id) => qui(e, id).ordres.length), e.simulation!.taches.length]).toEqual([1, [0, 0, 0], 0]);
    verifierComptes(e);
  });
  it('deux ordres de scier « tant qu’il y a du bois », et un de couper : tous finissent', () => {
    const d = depart();
    let e = d.e;
    for (const id of [COLIN, S.ID_JOUEUR]) e = ok(S.ordonner(e, id, { genre: 'scier' })).etat;
    e = suivre(couper(e, AUBIN, d.arbres.slice(0, 1)), 24 * 6, (x) => [COLIN, AUBIN, S.ID_JOUEUR].every((id) => !qui(x, id).ordres.length));
    expect([COLIN, AUBIN, S.ID_JOUEUR].map((id) => qui(e, id).ordres.length)).toEqual([0, 0, 0]);
    expect(e.simulation!.taches).toHaveLength(0);
    verifierComptes(e);
  });
});
