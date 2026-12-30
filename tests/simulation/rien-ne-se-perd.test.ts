import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim } from '../../src/jeu/banc/ferme';
import { allumer } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { OUTILS } from '../../src/simulation/donnees/chantiers';
import { QUALITES } from '../../src/simulation/donnees/outils';
import { ouvrir } from '../../src/simulation/monde';
import { poserASol } from '../../src/simulation/stocks';
import { avec, brancher, designerProche, ok, pret } from './joueur';
import { galerie, jusqua as jusquaMine, mine, miner, profonde } from './mine-outils';
import { verifierComptes } from './verifier';

/** Rien ne disparaît quand on pose, prend ou range : un tas, une réserve ou une personne lus trop tôt ne sont jamais réécrits par-dessus. Les parties au hasard sont dans `conservation.test.ts`. */
brancher();
type Contenu = Partial<Record<IdRessource, number>>;
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes[0]!;
/** Tout ce qu'il y a dans le pays : par terre, rangé, dans les bras. */
function toutCompter(e: EtatJeu): Record<string, number> {
  const n: Record<string, number> = {};
  for (const c of [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte)]) for (const [r, q] of Object.entries(c)) n[r] = (n[r] ?? 0) + q!;
  return n;
}
/** Exactement ces choses-là, par terre et dans ses bras, et rien d'autre dans le pays. */
function pays(e: EtatJeu, tas: readonly { x: number; y: number; contenu: Contenu }[], porte: Contenu, sac: Contenu = {}): EtatJeu {
  const s = e.simulation!;
  const stocks = [...s.stocks.map((x) => ({ ...x, contenu: x.baluchon ? sac : {} })), ...tas.map((t, i) => ({ id: `tas-${900 + i}`, genre: 'sol' as const, ...t }))];
  const r = avecSim(e, { stocks: stocks as never, personnes: s.personnes.map((p, i) => ({ ...p, porte: i ? {} : porte })) });
  return avecSim(r, { bilan: { ...s.bilan, depart: toutCompter(r) } });
}

describe('prendre des bûches pour le chevalet, les bras déjà pleins', () => {
  const CHARGES: readonly (readonly [IdRessource, number])[] = [['pain', 15], ['planches', 6], ['ble', 12], ['laine', 10], ['paille', 10]];
  it.each(CHARGES)('%s : ce que l’on pose rejoint le tas de bûches, et y reste', (r, q) => {
    const { e, d } = avec();
    const pose = pret(ok(M.poserExterieur(e, { type: 'chevalet_sciage', point: { x: d.x + 14, y: d.y + 20 }, angle: 0 })).etat);
    const ici = { x: d.x + 24, y: d.y + 20 };
    // Il est au bord du tas : sa charge y va, et non sur un tas à côté.
    let depart = pays(pose, [{ ...ici, contenu: { bois: 30 } }], { [r]: q }, { outils: 2 });
    depart = avecSim(depart, { personnes: depart.simulation!.personnes.map((p, i) => (i ? p : { ...p, x: ici.x + 0.6, y: ici.y, chemin: [] })) });
    const avant = toutCompter(depart);
    let e1 = ok(S.ordonner(depart, S.ID_JOUEUR, { genre: 'scier', quantite: 3 })).etat;
    let rejoint = false;
    for (let i = 0; i < 60 * 24 && moi(e1).ordres.length; i++) {
      e1 = S.avancer(e1, 1 / 60);
      rejoint ||= e1.simulation!.stocks.some((s) => (s.contenu.bois ?? 0) > 0 && (s.contenu[r] ?? 0) > 0);
      verifierComptes(e1, `${r}, minute ${i}`);
    }
    expect(rejoint, 'la charge a rejoint le tas de bûches').toBe(true);
    expect([moi(e1).ordres, moi(e1).refus]).toEqual([[], undefined]);
    // Deux bûches sont devenues trois planches ; de tout le reste, il ne manque que ce qui s'est mangé ou gâté, et c'est écrit.
    const { mange, perdu } = e1.simulation!.bilan;
    const apres = toutCompter(e1);
    for (const k of new Set([...Object.keys(avant), ...Object.keys(apres)]) as Set<IdRessource>) {
      const change = k === 'bois' ? -2 : k === 'planches' ? 3 : 0;
      expect((apres[k] ?? 0) + (mange[k] ?? 0) + (perdu[k] ?? 0), k).toBeCloseTo((avant[k] ?? 0) + change, 6);
    }
    expect(apres[r] ?? 0).toBeGreaterThan(q * 0.8);
  }, 60_000);
});

describe('le même défaut, ailleurs', () => {
  it('une mine qui s’effondre : le tas du fond sorti devant l’entrée ne se perd pas dans celui qui y était déjà', () => {
    const l = profonde(-2);
    const milieu = (c: { x: number; y: number }): { x: number; y: number } => ({ x: c.x + 0.5, y: c.y + 0.5 });
    let e = miner(l.e, { filons: mine(l.e).filons!.map((f) => ({ ...f, reste: 0 })) });
    const m = ouvrir(e);
    const [fond, seuil] = [milieu(l.case_(7)), milieu(galerie(l, 1, 2)[0]!)];
    poserASol(m, 'minerai_fer', 7, fond.x, fond.y, -2);
    poserASol(m, 'charbon', 5, seuil.x, seuil.y);
    e = { ...e, simulation: { ...m.sim, bilan: { ...m.sim.bilan, recolte: { minerai_fer: 7, charbon: 5 } } } as never };
    e = ok(S.reglerImportance(e, 'ranger', 0)).etat;
    expect(S.apercuEffondrement(e, l.case_(1))).toMatchObject({ possible: true, tas: { minerai_fer: 7, charbon: 5 } });
    e = jusquaMine(ok(S.faireEffondrer(e, l.case_(1))).etat, (x) => !mine(x).effondrement);
    expect(toutCompter(e)).toMatchObject({ minerai_fer: 7, charbon: 5 });
    verifierComptes(e);
  }, 60_000);

  it.each([['compté', false], ['tenu en main', true]] as const)('l’outil %s qui casse pendant que l’on en porte un : il quitte vraiment ses bras', (_nom, vrais) => {
    const { e: e0 } = avec();
    const d = designerProche(vrais ? ok(S.activerOutils(e0)).etat : e0, 'arbre', 'abattre');
    // Le seul outil du pays est dans ses bras, presque usé, et trop souvent réparé pour l'être encore.
    let e = pays(d.e, [], { outils: 1 });
    const s = e.simulation!;
    e = avecSim(e, vrais
      ? { outils: { ...s.outils!, liste: s.outils!.liste.filter((o) => o.outil === 'hache').slice(0, 1).map((o) => ({ ...o, reparations: 99, usure: QUALITES[o.qualite].duree - 0.02 })) } }
      : { outillage: { ...s.outillage, fortune: 0, usureFer: OUTILS.fer.duree - 0.02 } });
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'abattre', sauvageId: d.s.id })).etat;
    for (let i = 0; i < 60 * 12 && !e.simulation!.bilan.use.outils; i++) { e = S.avancer(e, 1 / 60); verifierComptes(e, `minute ${i}`); }
    expect(e.simulation!.bilan.use.outils).toBe(1);
    expect(toutCompter(e).outils ?? 0).toBe(0);
  }, 60_000);

  /** Une partie d'avant : le dernier outil du pays, en deux morceaux. */
  function coupe(vrais: boolean): { e: EtatJeu; arbre: string } {
    const { e: e0 } = avec();
    const d = designerProche(vrais ? ok(S.activerOutils(e0)).etat : e0, 'arbre', 'abattre');
    const l = M.carteDe(d.e)!.depart;
    const e = pays(d.e, [{ x: l.x + 20, y: l.y + 20, contenu: { outils: 0.49 } }], {}, { outils: 0.51 });
    const s = e.simulation!;
    return { arbre: d.s.id, e: avecSim(e, vrais
      ? { outils: { ...s.outils!, liste: s.outils!.liste.filter((o) => o.outil === 'hache').slice(0, 1).map((o) => ({ ...o, reparations: 99, usure: QUALITES[o.qualite].duree - 0.02 })) } }
      : { outillage: { ...s.outillage, fortune: 0, usureFer: OUTILS.fer.duree - 0.02 } }) };
  }
  it.each([['compté', false], ['tenu en main', true]] as const)('le dernier outil, %s et coupé en deux tas, casse : il s’en va tout entier, et aucun autre n’apparaît', (_nom, vrais) => {
    const { e: e0, arbre } = coupe(vrais);
    let e = ok(S.ordonner(avecSim(e0, { rangeSeul: false }), S.ID_JOUEUR, { genre: 'abattre', sauvageId: arbre })).etat;
    for (let i = 0; i < 60 * 12 && !e.simulation!.bilan.use.outils; i++) { e = S.avancer(e, 1 / 60); verifierComptes(e, `minute ${i}`); }
    expect(e.simulation!.bilan.use.outils).toBeCloseTo(1, 6);
    expect(toutCompter(e).outils ?? 0).toBe(0);
    if (vrais) expect(e.simulation!.outils!.liste).toEqual([]);
  }, 60_000);

  it('à l’ouverture, un outil coupé se recolle : le même nombre, des tas entiers, et le reste du pays inchangé', () => {
    const { e } = coupe(true);
    const lue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    const r = ok(S.recollerOutils(lue)).etat;
    const outils = [...r.simulation!.stocks.map((s) => s.contenu), ...r.simulation!.personnes.map((q) => q.porte)].flatMap((c) => c.outils ?? []);
    expect(outils).toEqual([1]);
    const { outils: _a, ...avant } = toutCompter(lue);
    const { outils: _b, ...apres } = toutCompter(r);
    expect(apres).toEqual(avant);
    expect(r.simulation!.outils).toEqual(lue.simulation!.outils);
    verifierComptes(r);
    // Tout est entier : l'état lui-même. Et l'ouverture du jeu le fait.
    expect(ok(S.recollerOutils(r)).etat).toBe(r);
    expect([...allumer(lue).simulation!.stocks.map((s) => s.contenu)].every((c) => Number.isInteger(c.outils ?? 0))).toBe(true);
  });
});
