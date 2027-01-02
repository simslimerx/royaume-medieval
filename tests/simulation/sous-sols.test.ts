import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, fini, garnirChantier, logis, monter } from '../../src/jeu/banc/etages';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { casesDuSousSol } from '../../src/modele/sous-sol-terrain';
import * as C from '../../src/modele/chantier-etages';
import { dupliquerBati } from '../../src/modele/retouches';
import * as S from '../../src/simulation';
import { liaisonDebout, niveauxBatis, voleeFaite } from '../../src/simulation/etages-maisons';
import type { Personne } from '../../src/simulation/contrat';
import { relireCreusements } from '../../src/simulation/creusements-etat';
import { heuresAuMetre } from '../../src/simulation/donnees/sous-sols';
import { ID_JOUEUR } from '../../src/simulation/donnees/depart';
import { batiMaisonDe } from '../../src/simulation/bati';
import { nouvellePersonne } from '../../src/simulation/gens';
import { ouvrir } from '../../src/simulation/monde';
import { gardeDeLaPlace, piocher, sortieDesCases, trouvailles, vinALaPlace } from '../../src/simulation/sous-sols';
import { casesCreusees } from '../../src/simulation/trous';
import { comparer, ecarts } from './comptes';
import { brancher, ok } from './joueur';

brancher();
type P = { x: number; y: number };
const cases = (o: P, x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h * 4 }, (_, i) => ({ x: Math.round((o.x + x) * 2) + (i % (l * 2)), y: Math.round((o.y + y) * 2) + Math.floor(i / (l * 2)) }));
const zone = (L: Logis, n: M.Niveau, x: number, y: number, l: number, h: number): Logis => ({ ...L, e: aNiveau(L.e, n, (v) => M.peindreSol(v, cases(L.o, x, y, l, h), 'bois')) });
const descendre = (L: Logis, n = 0, p = { x: 2, y: 2 }): Logis => monter(L, { point: { x: L.o.x + p.x, y: L.o.y + p.y }, mene: 'soussol' }, n);
/** Un sous-sol de `l` × `h` commandé, et de quoi le bâtir. */
const commande = (l = 4, h = 4): Logis => garnirChantier(zone(descendre(logis({ mur: 'bois' })), -1, 0, 0, l, h));
const lui = (e: EtatJeu, id = ID_JOUEUR): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const avecGens = (L: Logis, n: number): Logis => ({ ...L, e: avecSim(L.e, { personnes: [...L.e.simulation!.personnes, ...Array.from({ length: n }, (_, i) => nouvellePersonne({ id: `aide-${i}`, nom: `Aide ${i}`, statut: 'solde', vocation: 'paysan', metiers: {}, x: L.o.x + 3 + i, y: L.o.y + 9 }))] }) });
/** Chacun retourne au chantier dès qu'il ne fait plus rien. */
const auTravail = (e: EtatJeu): EtatJeu => { for (const p of e.simulation!.personnes) if (p.statut !== 'libre' && !p.ordres.length) for (const c of e.simulation!.chantiers) { const r = S.ordonner(e, p.id, { genre: 'chantier', chantierId: c.id }); if (r.ok) { e = r.etat; break; } } return e; };
const minute = (e: EtatJeu): EtatJeu => S.avancer(e.simulation!.pas % 15 ? e : auTravail(e), 1 / 60);
function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, max = 6000, chaque: (e: EtatJeu) => void = () => {}): EtatJeu {
  for (let i = 0; i < max; i++) { if (vrai(e)) return e; e = minute(e); chaque(e); }
  throw new Error(`jamais arrivé : ${JSON.stringify([e.simulation!.stocks.filter((s) => s.etage), e.simulation!.chantiers.map((c) => [c.id, c.etape, c.fait, c.total]), e.simulation!.personnes.map((p) => [p.id, p.x, p.y, p.auNiveau, p.escalier, p.activite, p.refus])])}`);
}
const creusees = (e: EtatJeu, n = -1): number => casesCreusees(e, n).size;
const id1 = (L: Logis, n = -1): string => `${L.id}^${n}`;
/** Toute la pierre du pays, celle que les maçons ont déjà reprise pour les murs comprise. */
const pierre = (e: EtatJeu): number => e.simulation!.chantiers.reduce((s, c) => s + (c.apporte.pierre ?? 0), 0) + e.simulation!.stocks.reduce((s, x) => s + (x.contenu.pierre ?? 0), 0) + e.simulation!.personnes.reduce((s, p) => s + (p.porte.pierre ?? 0), 0);

describe('creuser', () => {
  it('on descend, le trou s’ouvre peu à peu, puis murs, plancher et échelle ; la pièce est prête', { timeout: 120_000 }, () => {
    const L = commande();
    const avant = pierre(L.e);
    const attendu = sortieDesCases(L.e, casesDuSousSol(L.e.maisons.find((h) => h.id === L.id)!, -1), -1);
    let enBas = false;
    let pris = -1;
    let e = jusqua(L.e, (x) => creusees(x) === 64, 6000, (x) => { expect(creusees(x)).toBeGreaterThanOrEqual(pris); pris = creusees(x); enBas ||= lui(x).auNiveau === -1; });
    expect(enBas).toBe(true);
    expect(attendu.pierre).toBeGreaterThanOrEqual(8);
    expect(pierre(e) - avant).toBeCloseTo(attendu.pierre!, 6);
    expect(S.niveauPret(e, e.maisons.find((h) => h.id === L.id)!, -1)).toBe(false);
    e = jusqua(e, (x) => S.niveauPret(x, x.maisons.find((h) => h.id === L.id)!, -1), 12000);
    expect(e.simulation!.chantiers.some((c) => c.id === id1(L))).toBe(false);
    expect(batiMaisonDe(e, id1(L))!.postes['fondations/creuser/terre']).toBe(16);
  });
  it('le devis dit cinq jours pour vingt mètres carrés ; à quatre, quatre fois plus vite ; le deuxième, deux fois plus long', { timeout: 120_000 }, () => {
    expect((20 * heuresAuMetre(-1)) / 0.7 / 9.5).toBeCloseTo(5, 9);
    expect(heuresAuMetre(-2)).toBe(2 * heuresAuMetre(-1));
    const temps = (n: number): number => { const L = avecGens(commande(6, 5), n); return jusqua(L.e, (x) => creusees(x) === 120, 30000).simulation!.pas - L.e.simulation!.pas; };
    const [un, quatre, six] = [temps(0), temps(3), temps(5)];
    expect(un / quatre).toBeGreaterThan(2.5);
    expect(un / quatre).toBeLessThan(5);
    expect(six).toBeGreaterThan(quatre * 0.85);
  });
  it('au milieu du chantier, la partie se relit à l’identique, et la suite est la même', { timeout: 120_000 }, () => {
    const L = commande(5, 4);
    const e = jusqua(L.e, (x) => creusees(x) >= 30);
    const lu = M.deserialiser(M.serialiser(e));
    if (!lu.ok) throw new Error('illisible');
    expect(lu.etat.simulation!.demeures).toEqual(e.simulation!.demeures);
    expect(lu.etat.simulation!.stocks).toEqual(e.simulation!.stocks);
    expect(lu.etat.maisons).toEqual(e.maisons);
    let [a, b] = [e, lu.etat];
    for (let i = 0; i < 300; i++) [a, b] = [minute(a), minute(b)];
    expect(b.simulation!.demeures).toEqual(a.simulation!.demeures);
    expect(b.simulation!.personnes.map((p) => [p.x, p.y, p.auNiveau])).toEqual(a.simulation!.personnes.map((p) => [p.x, p.y, p.auNiveau]));
  });
  it('ce qui est creusé l’est pour de bon : la pièce ôtée puis retracée ne se recreuse pas, et ne rend rien de plus', { timeout: 120_000 }, () => {
    const L = commande();
    let e = jusqua(L.e, (x) => creusees(x) === 64);
    const la = pierre(e);
    const r = M.supprimerMaison(M.vueDuNiveau(e, -1, L.id), L.id);
    expect(r.ok).toBe(true);
    const vide = ok(M.rendreNiveau(e, -1, ok(r).etat, L.id)).etat;
    e = S.avancer(vide, 8);
    const B = zone(descendre({ ...L, e }), -1, 0, 0, 4, 4);
    e = S.avancer(B.e, 1);
    expect(e.simulation!.chantiers.find((c) => c.id === id1(L))?.etape).not.toBe('fondations');
    expect(pierre(e)).toBeCloseTo(la, 6);
  });
  it('on agrandit : on passe du sous-sol fini au trou d’à côté', { timeout: 120_000 }, () => {
    let L = fini(commande(4, 4));
    expect(creusees(L.e)).toBe(64);
    L = garnirChantier(zone(L, -1, 4, 0, 4, 4));
    const e = jusqua(L.e, (x) => creusees(x) === 128);
    expect(S.niveauPret(e, e.maisons.find((h) => h.id === L.id)!, -1)).toBe(true);
    const f = jusqua(e, (x) => !x.simulation!.chantiers.some((c) => c.id === id1(L)), 12000);
    expect(batiMaisonDe(f, id1(L))!.debout!.pieces).toHaveLength(2);
  });
  it('un deuxième sous-sol, sous le premier', { timeout: 120_000 }, () => {
    let L = fini(commande(7, 4));
    L = garnirChantier(zone(descendre(L, -1, { x: 5, y: 2 }), -2, 3, 0, 4, 4));
    let plusBas = false;
    const e = jusqua(L.e, (x) => creusees(x, -2) === 64, 20000, (x) => { plusBas ||= lui(x).auNiveau === -2; });
    expect(plusBas).toBe(true);
    jusqua(e, (x) => S.niveauPret(x, x.maisons.find((h) => h.id === L.id)!, -2), 12000);
  });
});

describe('choisir la zone en plusieurs traits', () => {
  it('tant que rien n’est creusé, un trait de plus agrandit la même pièce ; ensuite, c’est une pièce de plus', () => {
    let L = zone(descendre(logis()), -1, 0, 0, 4, 3);
    L = zone(L, -1, 0, 3, 4, 2);
    expect(M.planDuNiveau(L.e.maisons.find((h) => h.id === L.id)!, -1)!.pieces).toHaveLength(1);
    expect(casesDuSousSol(L.e.maisons.find((h) => h.id === L.id)!, -1).size).toBe(80);
    L = zone(fini(L), -1, 4, 0, 3, 5);
    const p = M.planDuNiveau(L.e.maisons.find((h) => h.id === L.id)!, -1)!;
    expect([p.pieces.length, p.ouvertures.length]).toEqual([2, 1]);
  });
});
describe('la pierre qui sort', () => {
  const sortir = (L: Logis): EtatJeu => {
    let compte = ecarts(L.e);
    let i = 0;
    return jusqua(L.e, (x) => creusees(x) === 64 && !x.simulation!.stocks.some((s) => s.etage === 9) && !x.simulation!.personnes.some((p) => p.porte.pierre || p.porte.argile || p.porte.sable), 20000, (x) => { if (++i % 20 === 0) compte = comparer(compte, x, `minute ${i}`); });
  };
  const transporteur = (L: Logis): Logis => ({ ...L, e: avecSim(L.e, { personnes: [...L.e.simulation!.personnes, nouvellePersonne({ id: 'porteur', nom: 'Porteur', statut: 'solde', vocation: 'transporteur', metiers: {}, x: L.o.x + 3, y: L.o.y + 9 })] }) });
  it('sans entrepôt : en tas devant la maison, tout y est, et le chantier n’a pas attendu', { timeout: 120_000 }, () => {
    const L = transporteur(garnirChantier(zone(descendre(logis({ mur: 'bois' })), -1, 0, 0, 4, 4), { outils: 12 }));
    const avant = pierre(L.e);
    const e = sortir(L);
    const attendu = sortieDesCases(e, casesDuSousSol(e.maisons.find((h) => h.id === L.id)!, -1), -1).pierre!;
    expect(pierre(e) - avant).toBeCloseTo(attendu, 6);
    const tas = e.simulation!.stocks.filter((s) => (s.contenu.pierre || s.contenu.argile || s.contenu.sable) && !L.e.simulation!.stocks.some((x) => x.id === s.id));
    expect(tas.length).toBeGreaterThan(0);
    for (const t of tas) { expect(t.genre).toBe('sol'); expect(M.pieceSous(e, t)).toBeNull(); }
  });
  it('avec un entrepôt qui en veut : elle y va', { timeout: 120_000 }, () => {
    let L = garnirChantier(zone(descendre(logis({ mur: 'bois' })), -1, 0, 0, 4, 4), { outils: 12 });
    L = transporteur(fini({ ...L, e: ok(M.poserExterieur(L.e, { type: 'aire_depot', point: { x: L.o.x + 14, y: L.o.y + 4 } })).etat }));
    L = { ...L, e: avecSim(L.e, { demeures: { ...L.e.simulation!.demeures!, creusements: { trous: [] } }, batis: L.e.simulation!.batis!.filter((b) => b.id !== id1(L)), importances: { ...L.e.simulation!.importances, apporter_materiaux: 0 } }) };
    const e = sortir(L);
    const attendu = sortieDesCases(e, casesDuSousSol(e.maisons.find((h) => h.id === L.id)!, -1), -1).pierre!;
    expect(pierre(e)).toBeCloseTo(attendu, 6);
    expect(e.simulation!.stocks.filter((s) => s.genre === 'sol' && s.contenu.pierre)).toEqual([]);
    expect(e.simulation!.stocks.some((s) => s.genre === 'reserve' && (s.contenu.pierre || s.contenu.argile || s.contenu.sable))).toBe(true);
  });
  it('de la pierre à coup sûr, parfois autre chose, jamais de terre ; toujours la même au même endroit', () => {
    const { e } = logis();
    const carre = (x: number, y: number, l: number): number[] => { const r: number[] = []; for (let j = 0; j < 2 * l; j++) for (let i = 0; i < 2 * l; i++) r.push((2 * x + i + 8192) * 16384 + 2 * y + j + 8192); return r; };
    for (let i = 0; i < 40; i++) expect(sortieDesCases(e, carre(20 + i, 30 + 3 * i, 2), -1).pierre).toBeGreaterThanOrEqual(2);
    const grand = sortieDesCases(e, carre(100, 100, 100), -1);
    expect(grand).toEqual(sortieDesCases(e, carre(100, 100, 100), -1));
    expect(grand.pierre).toBe(6000);
    expect(Object.keys(grand).sort()).toEqual(['argile', 'charbon', 'minerai_fer', 'pierre', 'sable'].filter((r) => grand[r as 'pierre']));
    expect(grand.argile! + grand.sable!).toBeLessThan(1500);
    expect((grand.charbon ?? 0) + (grand.minerai_fer ?? 0)).toBeLessThan(250);
  });
});

describe('ce que l’on trouve en creusant', () => {
  it('l’argile, le sable… se disent une seule fois par sorte, une journée, et la pierre jamais', () => {
    const L = zone(descendre(logis({ mur: 'bois' })), -1, 0, 0, 14, 12);
    const m = ouvrir(S.avancer(L.e, 1 / 60));
    const v = niveauxBatis(m.etat.maisons.find((h) => h.id === L.id)!)[0]!;
    const sorti: Record<string, number> = {};
    const dites: string[] = [];
    for (let i = 0; i < 200; i++) {
      piocher(m, v, heuresAuMetre(-1), (r, q) => { sorti[r] = (sorti[r] ?? 0) + q; });
      for (const t of m.sim.demeures!.creusements!.trouve ?? []) if (!dites.includes(`${t.ressource}/${t.x},${t.y}`)) dites.push(`${t.ressource}/${t.x},${t.y}`);
    }
    const autres = Object.keys(sorti).filter((r) => r !== 'pierre');
    expect(sorti['argile'] ?? 0).toBeGreaterThan(1);
    expect(dites.map((d) => d.split('/')[0]).sort()).toEqual(autres.sort());
    const phrases = (): string[] => trouvailles(m).map((t) => t.phrase);
    expect(phrases()).toContain('En creusant, tu as trouvé de l’argile.');
    expect(relireCreusements(JSON.parse(JSON.stringify(m.sim.demeures!.creusements)))).toEqual(m.sim.demeures!.creusements);
    m.sim.pas += 24 * 60 + 1;
    expect(phrases()).toEqual([]);
  });
});

describe('personne ne reste enfermé', () => {
  it('l’échelle ôtée en plein chantier : tout le monde ressort, et l’on attend une autre échelle', { timeout: 120_000 }, () => {
    const L = commande(5, 4);
    let e = jusqua(L.e, (x) => creusees(x) >= 30 && lui(x).auNiveau === -1);
    const h = e.maisons.find((x) => x.id === L.id)!;
    e = S.avancer({ ...e, maisons: e.maisons.map((x) => { if (x !== h) return x; const { liaisons: _l, ...nu } = x; return nu; }) }, 1);
    expect(lui(e).auNiveau).toBeUndefined();
    const la = creusees(e);
    e = S.avancer(auTravail(e), 12);
    expect(creusees(e)).toBe(la);
    expect(lui(e).auNiveau).toBeUndefined();
    const B = descendre({ ...L, e });
    expect(creusees(jusqua(B.e, (x) => creusees(x) === 80))).toBe(80);
  });
});

describe('la maison change, le trou reste', () => {
  const finie = (): Logis => { const L = zone(descendre(logis({ mur: 'bois' })), -1, 0, 0, 4, 4); return { ...L, e: batiTout(L.e) }; };
  it('une maison copiée ne vient pas avec son trou', () => {
    const L = finie();
    expect(creusees(L.e)).toBe(64);
    const r = dupliquerBati(L.e, L.id, { x: 0, y: 14 });
    if (!r.ok) throw new Error(r.raison);
    const copie = r.etat.maisons.find((h) => !L.e.maisons.some((x) => x.id === h.id))!;
    expect(M.niveauxDe(copie)).toContain(-1);
    const e = S.avancer(r.etat, 1 / 60);
    expect(creusees(e)).toBe(64);
    expect(batiMaisonDe(e, `${copie.id}^-1`)?.postes['fondations/creuser/terre'] ?? 0).toBe(0);
  });
  it('deux maisons réunies par un mur : le sous-sol suit, et rien ne se recreuse', () => {
    const L = finie();
    const h0 = L.e.maisons.find((h) => h.id === L.id)!;
    const droite = Math.max(...h0.pieces.flatMap((p) => p.contour.map((c) => c.x + h0.x)));
    let e = L.e;
    const coins = [[droite, 0], [droite + 5, 0], [droite + 5, 4], [droite, 4]].map(([x, y]) => ({ x: x!, y: L.o.y + y! }));
    for (const i of [0, 1, 2]) { const r = M.poserMur(e, coins[i]!, coins[i + 1]!, { mur: 'bois', sol: 'bois' }); if (!r.ok) throw new Error(r.raison); e = r.etat; }
    const h = e.maisons.find((x) => x.etages)!;
    expect(h.salles!.length).toBeGreaterThan(h0.salles!.length);
    e = S.avancer(e, 1 / 60);
    expect(casesDuSousSol(h, -1).size).toBe(64);
    expect(batiMaisonDe(e, `${h.id}^-1`)?.postes['fondations/creuser/terre']).toBe(16);
    expect(creusees(e)).toBe(64);
  });
  it('une maison coupée en deux : le sous-sol reste à la moitié qui est dessus', () => {
    const L = finie();
    const h0 = L.e.maisons.find((h) => h.id === L.id)!;
    const droite = Math.max(...h0.pieces.flatMap((p) => p.contour.map((c) => c.x + h0.x)));
    const mur = (e: EtatJeu, l: [number, number][]): EtatJeu => { for (let i = 1; i < l.length; i++) { const r = M.poserMur(e, { x: droite + l[i - 1]![0], y: L.o.y + l[i - 1]![1] }, { x: droite + l[i]![0], y: L.o.y + l[i]![1] }, { mur: 'bois', sol: 'bois' }); if (!r.ok) throw new Error(r.raison); e = r.etat; } return e; };
    let e = mur(mur(L.e, [[0, 1], [4, 1], [4, 3], [0, 3]]), [[4, 1], [4, 0], [8, 0], [8, 4], [4, 4], [4, 3]]);
    expect(e.maisons.filter((h) => h.id === L.id)[0]!.salles).toHaveLength(3);
    // Les deux murs du milieu s'en vont : il reste deux maisons.
    for (const y of [1, 3]) { const h = e.maisons.find((x) => x.etages)!; const m = h.murs!.find((w) => { const [a, b] = [w.a, w.b].map((c) => h.coins!.find((q) => q.id === c)!); return Math.abs((a!.x + b!.x) / 2 + h.x - droite - 2) < 0.1 && Math.abs(a!.y + h.y - L.o.y - y) < 0.1; })!; const r = M.supprimerMur(e, h.id, m.id); if (!r.ok) throw new Error(r.raison); e = r.etat; }
    const dessus = e.maisons.filter((h) => h.etages);
    expect(e.maisons.length).toBe(L.e.maisons.length + 1);
    expect(dessus).toHaveLength(1);
    e = S.avancer(e, 1 / 60);
    expect(casesDuSousSol(dessus[0]!, -1).size).toBe(64);
    expect(batiMaisonDe(e, `${dessus[0]!.id}^-1`)?.postes['fondations/creuser/terre']).toBe(16);
    expect(creusees(e)).toBe(64);
  });
  it('une échelle plus riche vers le sous-sol : l’ancienne sert jusqu’à ce que la neuve soit bâtie', () => {
    const L = finie();
    const h0 = L.e.maisons.find((h) => h.id === L.id)!;
    const r = C.enrichirLiaison(L.e, L.id, h0.liaisons![0]!.id, 4);
    if (!r.ok) throw new Error(r.raison);
    const voir = (e: EtatJeu): unknown => { const h = e.maisons.find((x) => x.id === L.id)!; const x = h.liaisons![0]!; return [x.richesse, voleeFaite(e, h, x, -1), liaisonDebout(e, h, x).richesse]; };
    const e = S.avancer(r.etat, 1);
    expect(voir(e)).toEqual([4, true, h0.liaisons![0]!.richesse]);
    expect(voir(batiTout(e))).toEqual([4, true, 4]);
  });
  it('la maison démolie : ce qui était en bas remonte, meubles vidés et tas compris ; personne n’y reste', { timeout: 60_000 }, () => {
    const L0 = finie();
    const L = { ...L0, e: batiTout(aNiveau(L0.e, -1, (v) => M.poserMeuble(v, { type: 'tonneau', point: { x: L0.o.x + 3, y: L0.o.y + 3 }, angle: 0 }))) };
    const tonneau = L.e.meubles.find((m) => m.type === 'tonneau' && m.auNiveau === -1)!.id;
    const sim = L.e.simulation!;
    const e0 = avecSim(L.e, {
      stocks: [...sim.stocks.map((s) => (s.objetId === tonneau ? { ...s, contenu: { vin: 7 } } : s)), { id: 'sol-essai', genre: 'sol', x: L.o.x + 1.5, y: L.o.y + 3.5, etage: 9, contenu: { pierre: 5 } } as never],
      personnes: sim.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, x: L.o.x + 2.5, y: L.o.y + 3.5, auNiveau: -1 } : p)),
    });
    const total = (e: EtatJeu, r: 'vin' | 'pierre'): number => e.simulation!.stocks.reduce((s, x) => s + (x.contenu[r] ?? 0), 0) + e.simulation!.personnes.reduce((s, p) => s + (p.porte[r] ?? 0), 0);
    const avant = { vin: total(e0, 'vin'), pierre: total(e0, 'pierre') };
    expect(avant.vin).toBe(7);
    const r = M.supprimerMaison(e0, L.id);
    if (!r.ok) throw new Error(r.raison);
    let e = r.etat;
    for (let i = 0; i < 120; i++) e = S.avancer(e, 1 / 60);
    expect(total(e, 'vin')).toBeCloseTo(avant.vin, 1);
    expect(total(e, 'pierre')).toBeGreaterThanOrEqual(avant.pierre);
    expect(e.simulation!.stocks.filter((s) => (s.etage ?? 0) > 0)).toEqual([]);
    expect(lui(e).auNiveau ?? 0).toBe(0);
    expect(creusees(e)).toBe(64);
  });
});

describe('chaque réserve à sa place', () => {
  it('les nombres acceptés par le créateur', () => {
    const an = 48;
    expect([M.GRENIER, 0, -1].map((n) => (2 * an * gardeDeLaPlace('legumes', n)) / an)).toEqual([1, 2, 4]);
    expect([M.GRENIER, 0, -1].map((n) => (14 * gardeDeLaPlace('viande', n)))).toEqual([7, 14, 28]);
    expect([M.GRENIER, 0, -1].map((n) => (8 * gardeDeLaPlace('ble', n)))).toEqual([12, 8, 4]);
    expect([M.GRENIER, 2, 1, 0, -1, -2].map((n) => vinALaPlace(n))).toEqual([0, 1, 1, 1, 2, 2]);
    expect(gardeDeLaPlace('legumes', -1, 'jarre', true)).toBe(1);
    expect(gardeDeLaPlace('bois', -1)).toBe(1);
  });
});

describe('relire', () => {
  it('n’importe quoi ne casse rien ; absent reste absent', () => {
    expect(relireCreusements(undefined)).toBeUndefined();
    expect(relireCreusements('x')).toBeUndefined();
    expect(relireCreusements({ trous: [{ n: 4, plages: [[1, 1, 1]] }, { n: -1, plages: [[1, 2, 3], ['a'], [1, 2, -3], null] }, { n: -1, plages: [[9, 9, 9]] }] })).toEqual({ trous: [{ n: -1, plages: [[1, 2, 3]] }] });
  });
  it('une partie déjà à étages, d’avant les sous-sols : le champ n’y est pas, et l’on y creuse', { timeout: 60_000 }, () => {
    const L = logis({ mur: 'bois' });
    expect(L.e.simulation!.demeures).not.toHaveProperty('creusements');
    const lue = M.deserialiser(M.serialiser(S.avancer(L.e, 5)));
    if (!lue.ok) throw new Error(lue.raison);
    expect(lue.etat.simulation!.demeures).not.toHaveProperty('creusements');
    const T = garnirChantier(zone(descendre({ ...L, e: lue.etat }), -1, 0, 0, 4, 4));
    expect(casesCreusees(T.e, -1).size).toBe(0);
    expect(casesCreusees(jusqua(T.e, (e) => creusees(e) >= 8), -1).size).toBeGreaterThanOrEqual(8);
  });
  it('éteint : aucun champ de plus, et rien ne se creuse', () => {
    const { demeures: _d, ...sim } = logis().e.simulation!;
    const e = { ...logis().e, simulation: sim } as EtatJeu;
    expect(S.sousSolsActifs(S.avancer(e, 5))).toBe(false);
    expect(S.avancer(e, 5).simulation).not.toHaveProperty('demeures');
  });
});
