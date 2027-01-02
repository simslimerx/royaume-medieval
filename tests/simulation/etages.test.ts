import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ETAGES_MINE, ROCHE } from '../../src/simulation/donnees/montagne';
import { poche } from '../../src/simulation/filons';
import { coutEn, grilleDe } from '../../src/simulation/grille';
import { ouvrir } from '../../src/simulation/monde';
import { poserASol, stockDe } from '../../src/simulation/stocks';
import { accorder } from '../../src/simulation/temps';
import { blocDe } from '../../src/simulation/roche';
import { sourceDe } from '../../src/simulation/travaux';
import { brancher, ok, refus } from './joueur';
import { type AuPied, allume, auPied, chacunASaPlace, galerie, joueur, jusqua, metier, mine, miner, profonde, relue, repos, retouche } from './mine-outils';
import { verifierComptes } from './verifier';

brancher();
const milieu = (c: { x: number; y: number }): { x: number; y: number } => ({ x: c.x + 0.5, y: c.y + 0.5 });
/** Minute par minute : chacun tient debout, et ne change d'étage que d'un à la fois, au pied d'une échelle. */
function vivre(e: EtatJeu, minutes: number, fini: (e: EtatJeu) => boolean = () => false): EtatJeu {
  for (let i = 0; i < minutes && !fini(e); i++) {
    const n = S.avancer(e, 1 / 60);
    chacunASaPlace(n, `minute ${i}`);
    for (const p of n.simulation!.personnes) {
      const q = e.simulation!.personnes.find((x) => x.id === p.id);
      if (!q || p.etage === q.etage) { if (q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(1.6); continue; }
      expect(Math.abs((p.etage ?? -1) - (q.etage ?? -1)), 'un étage à la fois').toBe(1);
      const haut = Math.max(p.etage ?? -1, q.etage ?? -1);
      expect(mine(n).puits!.some((x) => x.de === haut && x.x === Math.floor(p.x) && x.y === Math.floor(p.y)), 'par une échelle').toBe(true);
    }
    e = n;
  }
  return e;
}

describe('le réglage', () => {
  it('demande la montagne ; éteint, il n’écrit rien et ne montre rien', () => {
    const l = auPied();
    expect(S.activerEtages(retouche(l.e, { montagne: undefined as never }))).toMatchObject({ ok: false });
    expect(S.lireEtages(l.e)).toBeNull();
    expect(S.actionsEtage(l.e, milieu(l.case_(1)), -1)).toEqual([]);
    expect(refus(S.creuserPuits(l.e, l.case_(1)))).toBeTruthy();
    expect(refus(S.creuser(l.e, 'galerie', [l.case_(1)], 2, -2))).toMatch(/plus bas/);
    const e = S.avancer(ok(S.creuser(l.e, 'galerie', galerie(l, 1, 5))).etat, 60);
    expect(Object.keys(mine(e)).sort()).toEqual(['connus', 'creusees', 'projets']);
    expect(M.serialiser(e)).not.toMatch(/etage|puits|filons|tirages|revision/);
  }, 60_000);
  it('allumé deux fois, c’est le même pays', () => {
    const e = allume(auPied().e);
    expect(allume(e)).toBe(e);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
  it('la surface ne change pas d’une case quand on creuse dessous', () => {
    const l = auPied();
    const un = allume(miner(l.e, { creusees: galerie(l, 1, 6) }));
    const g = grilleDe(un);
    const cinq = miner(un, { creusees: [...mine(un).creusees, ...galerie(l, 6, 14, -2), ...galerie(l, 6, 14, -5)] });
    const h = grilleDe(cinq);
    for (let k = -2; k <= 14; k++) for (let n = -3; n <= 3; n++) expect(coutEn(h, milieu(l.case_(k, n)))).toBe(coutEn(g, milieu(l.case_(k, n))));
    expect(coutEn(grilleDe(cinq, undefined, -2), milieu(l.case_(14)))).toBeGreaterThan(0);
    expect(coutEn(grilleDe(cinq, undefined, -3), milieu(l.case_(6)))).toBe(0);
    expect(S.roche(cinq)!.galeries).toHaveLength(6);
  });
});

describe('creuser vers le bas', () => {
  it('un puits, puis une galerie dessous : étais et lumière au prix de l’étage, et personne ne se perd', () => {
    const l = auPied();
    let e = allume(miner(l.e, { creusees: galerie(l, 1, 6) }));
    e = ok(S.reglerImportance(e, 'extraire', 0)).etat;
    expect(refus(S.creuserPuits(e, l.case_(8)))).toMatch(/galerie/);
    expect(S.actionsEtage(e, milieu(l.case_(5)), -1).map((a) => [a.id, a.possible])).toEqual([['puits', true], ['galerie', true], ['effondrer', true]]);
    const t = S.trierPuits(e, l.case_(5));
    expect(t).toMatchObject({ possible: true, vers: -2 });
    expect(t.devis.heures).toBe(ETAGES_MINE[-2]!.heures * 2);
    const p = ok(S.creuserPuits(e, l.case_(5)));
    e = p.etat;
    expect(refus(S.creuserPuits(e, l.case_(5)))).toMatch(/déjà un puits/);
    expect(S.lireEtages(e)!.etages[0]!.chantiers).toMatchObject([{ id: p.chantierId, genre: 'puits', part: 0 }]);
    expect(S.chantierDe(e, p.chantierId!)!.ouvrage).toMatchObject({ nom: 'Puits et son échelle', total: 1 });
    expect(S.roche(e)!.projets).toEqual([]);
    e = jusqua(e, (x) => !!mine(x).puits?.length);
    expect(mine(e)).toMatchObject({ projets: [], puits: [{ ...l.case_(5), de: -1 }] });
    expect(mine(e).creusees.filter((c) => c.etage === -2)).toHaveLength(1);
    // Étais (3), échelle (4) et torche (1).
    expect(e.simulation!.bilan.utilise).toMatchObject({ bois: 8, paille: 1 });
    expect(refus(S.creuserPuits(e, l.case_(5), -2))).toMatch(/échelle arrive déjà/);
    expect(refus(S.creuser(e, 'galerie', galerie(l, 10, 12), 2, -2))).toMatch(/échelle/);
    expect(refus(S.creuser(e, 'salle', galerie(l, 6, 9), 2, -2))).toMatch(/que des galeries/);
    e = ok(S.creuser(e, 'galerie', galerie(l, 6, 9), 2, -2)).etat;
    e = vivre(e, 60 * 24 * 6, (x) => !x.simulation!.chantiers.length);
    expect(e.simulation!.chantiers).toEqual([]);
    expect(mine(e).creusees.filter((c) => c.etage === -2)).toHaveLength(5);
    // Quatre cases : deux cadres de trois bûches et une torche.
    expect(e.simulation!.bilan.utilise).toMatchObject({ bois: 15, paille: 2 });
    expect(e.simulation!.bilan.recolte.pierre).toBe(4 + 4 * ROCHE.galerie.pierre);
    expect(e.simulation!.stocks.filter((s) => s.etage === -2).length).toBeGreaterThan(0);
    expect(relue(e).simulation).toEqual(e.simulation);
    verifierComptes(e);
  }, 120_000);
  it('jamais plus bas que −5, et arrêter un chantier profond rend tout', () => {
    const l = profonde();
    expect(S.trierPuits(l.e, l.case_(7), -5)).toMatchObject({ possible: false, raison: 'On ne descend pas plus bas.' });
    const r = ok(S.creuser(l.e, 'galerie', galerie(l, 10, 14), 2, -4));
    let e = jusqua(r.etat, (x) => mine(x).creusees.length > mine(l.e).creusees.length, 6);
    e = ok(S.annulerCreusement(e, r.chantierId!)).etat;
    expect(e.simulation!.chantiers).toEqual([]);
    verifierComptes(e);
    chacunASaPlace(e);
  }, 60_000);
});

describe('vivre au fond', () => {
  it('descendre à −5, revenir manger et dormir dehors, sans jamais être poussé à la surface', () => {
    const l = profonde();
    let e = ok(S.envoyerAEtage(l.e, S.ID_JOUEUR, milieu(l.case_(8)), -5)).etat;
    e = vivre(e, 180, (x) => joueur(x).etage === -5 && !joueur(x).chemin.length && !joueur(x).ordres.length);
    expect(joueur(e).etage).toBe(-5);
    expect(S.lireEtages(e)!.ou[S.ID_JOUEUR]).toBe(-5);
    expect(S.gens(e)[0]).toMatchObject({ etage: -5 });
    // Enregistré au fond, il y est encore ; et dégager ne le fait pas remonter.
    const r = relue(e);
    expect(joueur(r)).toEqual(joueur(e));
    const m = ouvrir(e);
    accorder(m, true);
    expect(m.sim.personnes[0]).toMatchObject({ etage: -5 });
    // Il a faim : il remonte manger.
    e = retouche(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, faim: 0.8 } })) });
    e = vivre(e, 240, (x) => (x.simulation!.bilan.mange.pain ?? 0) > 0);
    expect(e.simulation!.bilan.mange.pain).toBeGreaterThan(0);
    expect(joueur(e).etage).toBeUndefined();
    verifierComptes(e);
  }, 60_000);
  it('il dort dans son lit, dehors, après une journée au fond', () => {
    const l = profonde(-3);
    const hutte = { x: l.pied.x + 0.5 - (l.case_(1).x - l.pied.x) * 2, y: l.pied.y + 0.5 - (l.case_(1).y - l.pied.y) * 2 };
    let e: EtatJeu = { ...l.e, exterieurs: [...l.e.exterieurs, { id: 'hutte-1', type: 'hutte_branches', x: hutte.x + 6 * (l.case_(1).y - l.pied.y), y: hutte.y + 6 * (l.case_(1).x - l.pied.x), angle: 0 } as never] };
    e = retouche(e, { faits: [...e.simulation!.faits!, { id: 'hutte-1', genre: 'exterieur', type: 'hutte_branches' } as never] });
    e = retouche(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, ...milieu(l.case_(7)), etage: -3, besoins: { ...p.besoins, sommeil: 0.95 } })) });
    e = vivre(e, 240, (x) => joueur(x).activite.genre === 'dormir' && joueur(x).activite.etape === 'faire');
    expect(joueur(e).activite).toMatchObject({ genre: 'dormir', etape: 'faire' });
    if (joueur(e).activite.meubleId) expect(joueur(e).etage).toBeUndefined();
  }, 60_000);
  it('toucher une galerie à l’étage montré y envoie le joueur ; toucher dehors le fait remonter', () => {
    const l = profonde();
    const r = S.allerA(repos(l.e), milieu(l.case_(8)), -3);
    expect(r).toMatchObject({ ok: true, cherche: true });
    const e = vivre(ok(r as { ok: true; etat: EtatJeu }).etat, 120, (x) => joueur(x).etage === -3 && joueur(x).activite.genre === 'oisif');
    expect(joueur(e)).toMatchObject({ etage: -3 });
    expect(Math.hypot(joueur(e).x - milieu(l.case_(8)).x, joueur(e).y - milieu(l.case_(8)).y)).toBeLessThan(1);
    const milieuDuTrajet = relue(vivre(ok(S.allerA(e, milieu(l.case_(8)), -5) as { ok: true; etat: EtatJeu }).etat, 12));
    expect(joueur(vivre(milieuDuTrajet, 120, (x) => joueur(x).etage === -5))).toMatchObject({ etage: -5 });
    const haut = vivre(ok(S.allerA(e, milieu(l.pied)) as { ok: true; etat: EtatJeu }).etat, 120, (x) => joueur(x).etage === undefined && joueur(x).activite.genre === 'oisif');
    expect(joueur(haut).etage).toBeUndefined();
    expect(S.lireEtages(haut)!.ou[S.ID_JOUEUR]).toBe(0);
  }, 60_000);
  it('on ne s’entend pas d’un étage à l’autre, et un tas du dessous ne se mêle pas à celui du dessus', () => {
    const l = profonde();
    const m = ouvrir(l.e);
    const c = milieu(l.case_(6));
    poserASol(m, 'pierre', 3, c.x, c.y);
    poserASol(m, 'pierre', 4, c.x, c.y, -2);
    const la = m.sim.stocks.filter((s) => s.genre === 'sol' && s.contenu.pierre && Math.hypot(s.x - c.x, s.y - c.y) < 2);
    expect(la.map((s) => [s.etage, s.contenu.pierre])).toEqual([[undefined, 3], [-2, 4]]);
    // Sans étage dit, sous de la roche pleine : à l'étage creusé, jamais perdu.
    const fond = milieu(l.case_(8));
    poserASol(m, 'bois', 2, fond.x, fond.y);
    expect(m.sim.stocks.find((s) => s.contenu.bois === 2)).toMatchObject({ etage: -2 });
    expect(stockDe(m, 'rien')).toBeUndefined();
  });
  it('une équipe, avec les cultures, l’usure, la terre et les bêtes : on creuse, on pioche, on remonte le minerai à la réserve ; rien ne se perd', () => {
    const l = profonde(-3);
    let e = l.e;
    for (const f of [S.activerCultures, S.activerUsure, S.activerTerrassement, S.activerAttelage]) e = ok(f(e)).etat;
    const cote = { x: l.pied.x + 0.5 - 2 * (l.case_(1).x - l.pied.x), y: l.pied.y + 0.5 - 2 * (l.case_(1).y - l.pied.y) };
    e = { ...e, exterieurs: [...e.exterieurs, { id: 'pierres-1', type: 'tas_pierres', x: cote.x + 3 * (l.case_(1).y - l.pied.y), y: cote.y + 3 * (l.case_(1).x - l.pied.x), angle: 0, modele: 0, graine: 1 } as never] };
    e = retouche(e, {
      faits: [...e.simulation!.faits!, { id: 'pierres-1', genre: 'exterieur', type: 'tas_pierres', qualite: 1 } as never],
      personnes: [...e.simulation!.personnes, ...['aubin', 'colin', 'mahaut'].map((id) => ({ ...joueur(e), id, nom: id, statut: 'solde' as const, metiers: { mineur: 1 } }))],
    });
    e = miner(e, { filons: [{ bloc: blocDe(l.case_(7)), etage: -2, ressource: 'minerai_fer', reste: 120 }, { bloc: blocDe(l.case_(8)), etage: -3, ressource: 'minerai_argent', reste: 300 }] });
    e = ok(S.creuser(e, 'galerie', galerie(l, 10, 14), 2, -3)).etat;
    for (let i = 0; i < 20 * 24; i++) {
      e = S.avancer(e, 1);
      chacunASaPlace(e, `heure ${i}`);
      if (i % 24 === 0) verifierComptes(e, `jour ${i / 24}`);
    }
    const r = e.simulation!.bilan.recolte as Record<string, number>;
    expect(r['minerai_fer']! + r['minerai_argent']!).toBeGreaterThan(60);
    expect(mine(e).creusees.filter((c) => c.etage === -3).length).toBe(9);
    const reserve = e.simulation!.stocks.find((s) => s.objetId === 'pierres-1')!.contenu as Record<string, number>;
    // Le tas est plein : le joueur y remonte aussi la pierre des galeries.
    expect(Object.values(reserve).reduce((n, q) => n + q, 0)).toBeCloseTo(40, 5);
    expect((reserve['minerai_fer'] ?? 0) + (reserve['minerai_argent'] ?? 0)).toBeGreaterThan(10);
    expect(relue(e).simulation).toEqual(e.simulation);
  }, 120_000);
  it('une galerie sans échelle, dans une partie abîmée : on se retrouve dehors', () => {
    const l = profonde();
    const seul = miner(retouche(l.e, { personnes: l.e.simulation!.personnes.map((p) => ({ ...p, ...milieu(l.case_(8)), etage: -4 })) }), { puits: [] });
    const e = S.avancer(relue(seul), 1);
    expect(joueur(e).etage).toBeUndefined();
    chacunASaPlace(e);
  });
});

describe('une partie d’avant', () => {
  const vieille = (JSON.parse(readFileSync('tests/interface/parties-v3-042.json', 'utf8')) as { parties: Record<string, string> }).parties['mine, demeure et cuisinier']!;
  const ouverte = (): EtatJeu => ok(S.placerJoueur(ok(M.deserialiser(vieille) as { ok: true; etat: EtatJeu }).etat)).etat;
  it('sa mine, sa demeure meublée et son chantier restent ; elle s’enregistre et se relit', () => {
    const avant = ouverte();
    const e = allume(avant);
    expect(mine(e)).toMatchObject({ creusees: mine(avant).creusees, projets: mine(avant).projets, connus: mine(avant).connus, gardes: mine(avant).connus, filons: [] });
    expect(e.meubles).toEqual(avant.meubles);
    expect(e.simulation!.chantiers).toEqual(avant.simulation!.chantiers);
    expect(S.roche(e)).toEqual(S.roche(avant));
    const r = relue(e);
    expect(r.simulation).toEqual(e.simulation);
    let apres = r;
    for (let i = 0; i < 6; i++) { apres = S.avancer(apres, 12); chacunASaPlace(apres); }
    expect(mine(apres).creusees.length).toBeGreaterThan(mine(avant).creusees.length);
    expect(apres.meubles.map((f) => f.id)).toEqual(avant.meubles.map((f) => f.id));
    verifierComptes(apres);
    // Sa demeure n'a de sortie que par la mine : on ne la fait pas tomber.
    const sans = miner(retouche(e, { chantiers: [] }), { projets: [] });
    expect(S.apercuEffondrement(sans, { x: 154.5, y: 88.5 })).toMatchObject({ possible: false, raison: expect.stringMatching(/seule sortie/) });
  }, 60_000);
});

describe('faire effondrer', () => {
  const vide = (l: AuPied): EtatJeu => miner(l.e, { filons: mine(l.e).filons!.map((f) => ({ ...f, reste: 0 })) });
  it('ce que l’on récupère et ce que l’on perd ; refusé pour un chantier, une bête ou une demeure, mais pas pour du minerai', () => {
    const l = profonde();
    const e = vide(l);
    const a = S.apercuEffondrement(e, milieu(l.case_(1)));
    expect(a).toMatchObject({ possible: true, puits: 4, traverse: false, tas: {}, dedans: [] });
    expect(a.galeries).toEqual([{ etage: -1, cases: 6 }, { etage: -2, cases: 4 }, { etage: -3, cases: 4 }, { etage: -4, cases: 4 }, { etage: -5, cases: 4 }]);
    // Quatre échelles, et deux ou trois cadres par étage, à moitié ; deux lanternes, une rendue.
    expect(a.rendu).toEqual({ bois: Math.floor((4 * 4 + 3 * 2 + 2 * (3 + 4 + 5 + 6)) / 2), fer: 1, bougies: 1 });
    // On touche aussi l'entrée d'un pas à côté ; plus loin, non.
    expect(S.apercuEffondrement(e, milieu(l.pied))).toEqual(a);
    expect(refus(S.faireEffondrer(e, l.case_(-2)))).toBe('Touche l’entrée d’une mine.');
    const plein = miner(e, { filons: [{ bloc: blocDe(l.case_(7)), etage: -4, ressource: 'minerai_or', reste: 11.4 }] });
    expect(a).toMatchObject({ restes: {} });
    expect(a.avertit).toBeUndefined();
    expect(S.apercuEffondrement(plein, l.case_(1))).toMatchObject({ possible: true, restes: { minerai_or: 12 }, avertit: 'Il reste 12 morceaux de minerai d’or dans cette mine : ils seront perdus.' });
    const ane = ok(S.activerAttelage(e)).etat;
    const b = { id: 'bete-900', espece: 'ane', nom: 'Grison', ...milieu(l.case_(3)), angle: 0, faim: 0, fatigue: 0, etat: 1, piquet: milieu(l.case_(3)) } as never;
    expect(refus(S.faireEffondrer(retouche(ane, { attelage: { ...ane.simulation!.attelage!, betes: [b] } }), l.case_(1)))).toMatch(/bête ou la charrette/);
    expect(refus(S.faireEffondrer(ok(S.creuser(e, 'galerie', galerie(l, 10, 11), 2, -3)).etat, l.case_(1)))).toMatch(/creuse encore/);
    const salle = miner(e, { creusees: [...mine(e).creusees, ...[1, 2].flatMap((n) => [4, 5].map((k) => ({ ...l.case_(k, n), forme: 'salle' as const, depuis: 1 })))] });
    expect(refus(S.faireEffondrer(salle, l.case_(1)))).toMatch(/seule sortie/);
    expect(S.apercuEffondrement(e, { x: 1, y: 1 }).possible).toBe(false);
  });
  it('les mineurs sortent, les tas et le bois sont devant l’entrée, la roche est neuve, et l’on rouvre à côté', () => {
    const l = profonde();
    let e = vide(l);
    const m = ouvrir(e);
    for (const [n, q] of [[-2, 5], [-5, 7]] as const) poserASol(m, 'minerai_fer', q, milieu(l.case_(7)).x, milieu(l.case_(7)).y, n);
    e = { ...e, simulation: { ...m.sim, bilan: { ...m.sim.bilan, recolte: { minerai_fer: 12 } } } as never };
    e = ok(S.reglerImportance(e, 'ranger', 0)).etat;
    // Un compagnon dort au fond ; le joueur est à l'entrée.
    const aubin = { ...joueur(e), id: 'aubin', nom: 'Aubin', statut: 'solde' as const, autonome: false, ...milieu(l.case_(8)), etage: -5, besoins: { ...joueur(e).besoins, sommeil: 0.9 }, activite: { genre: 'dormir' as const, etape: 'faire' as const } };
    e = retouche(e, { personnes: [...e.simulation!.personnes, aubin] });
    expect(S.apercuEffondrement(e, l.case_(1))).toMatchObject({ possible: true, tas: { minerai_fer: 12 }, dedans: ['Aubin'] });
    const { rendu } = S.apercuEffondrement(e, l.case_(1));
    e = ok(S.faireEffondrer(e, l.case_(1))).etat;
    expect(refus(S.faireEffondrer(e, l.case_(1)))).toMatch(/déjà en train/);
    expect(refus(S.creuser(e, 'galerie', galerie(l, 7, 9)))).toMatch(/s’effondrer/);
    expect(refus(S.creuserPuits(e, l.case_(3)))).toMatch(/s’effondrer/);
    expect(S.lireEtages(ok(S.annulerEffondrement(e)).etat)!.effondrement).toBeUndefined();
    const avant = mine(e);
    let attendu = false;
    e = vivre(e, 60 * 48, (x) => { attendu ||= S.alertes(x).some((a) => /tout le monde soit sorti : Aubin/.test(a.phrase)); return !mine(x).effondrement; });
    expect(attendu).toBe(true);
    expect(mine(e)).toMatchObject({ creusees: [], puits: [], filons: [], revision: 1 });
    for (const p of e.simulation!.personnes) expect(p.etage).toBeUndefined();
    const dehors = e.simulation!.stocks.filter((s) => s.genre === 'sol' && !s.baluchon && Math.hypot(s.x - milieu(l.pied).x, s.y - milieu(l.pied).y) < 6).map((s) => s.contenu);
    const la = (r: string): number => dehors.reduce((s, c) => s + ((c as Record<string, number>)[r] ?? 0), 0);
    expect(la('minerai_fer')).toBe(12);
    expect(la('bois')).toBe(rendu.bois);
    expect(e.simulation!.stocks.every((s) => s.etage === undefined)).toBe(true);
    verifierComptes(e);
    expect(relue(e).simulation).toEqual(e.simulation);
    // L'entrée tombée se retient, pour le dessin : devant la première case, tournée vers dehors.
    expect(mine(e).eboulis).toHaveLength(1);
    const [tombee] = mine(e).eboulis!;
    expect(Math.hypot(tombee!.x - (milieu(l.case_(1)).x + milieu(l.pied).x) / 2, tombee!.y - (milieu(l.case_(1)).y + milieu(l.pied).y) / 2)).toBeLessThan(0.01);
    expect(tombee!.jour).toBeGreaterThan(0);
    // De nouveaux minerais, dans tous les blocs touchés et eux seuls.
    const touches = new Set(avant.creusees.map((c) => `${c.etage ?? -1}/${blocDe(c)}`));
    expect(new Set(Object.keys(mine(e).tirages!))).toEqual(touches);
    const lire = (x: EtatJeu): string => Array.from({ length: 40 }, (_, i) => poche(miner(x, { tirages: { ...Object.fromEntries(Array.from({ length: 40 }, (_v, k) => [`-2/${k},30`, mine(x).revision ?? 0])) } }), -2, `${i},30`)?.ressource ?? '-').join();
    expect(lire(e)).not.toBe(lire(l.e));
    expect(coutEn(grilleDe(e), milieu(l.case_(3)))).toBe(0);
    // Au même endroit, puis à côté.
    expect(S.trierRoche(e, 'galerie', galerie(l, 1, 6)).valide).toBe(true);
    e = ok(S.creuser(e, 'galerie', galerie(l, 1, 3))).etat;
    e = jusqua(e, (x) => mine(x).creusees.length === 3);
    expect(S.roche(e)!.bouches).toHaveLength(1);
    verifierComptes(e);
  }, 120_000);
  it('à moitié pleine, elle tombe quand même : le mineur lâche son filon, ce qu’il a extrait sort, le reste est perdu', () => {
    const l = profonde(-2);
    let e = ok(S.reglerImportance(metier(l.e, { mineur: 1 }), 'ranger', 0)).etat;
    e = miner(e, { filons: [{ bloc: blocDe(l.case_(8)), etage: -2, ressource: 'minerai_fer', reste: 120 }] });
    e = jusqua(e, (x) => (x.simulation!.bilan.recolte.minerai_fer ?? 0) >= 5 && joueur(x).etage === -2, 5);
    const extrait = e.simulation!.bilan.recolte.minerai_fer!;
    expect(S.apercuEffondrement(e, l.case_(1))).toMatchObject({ possible: true, tas: { minerai_fer: extrait }, restes: { minerai_fer: 120 - extrait } });
    const avant = mine(e);
    e = ok(S.faireEffondrer(e, l.case_(1))).etat;
    expect(refus(S.exploiterFilon(e, S.ID_JOUEUR, S.lireEtages(e)!.etages[1]!.filons[0]!.id))).toMatch(/s’effondrer/);
    e = vivre(e, 60 * 48, (x) => !mine(x).effondrement);
    expect(mine(e)).toMatchObject({ creusees: [], puits: [], filons: [], revision: 1 });
    expect(joueur(e).etage).toBeUndefined();
    // Rien de plus n'a été tiré, rien d'extrait n'est perdu.
    expect(e.simulation!.bilan.recolte.minerai_fer).toBe(extrait);
    expect(e.simulation!.stocks.reduce((s, x) => s + (x.etage === undefined ? (x.contenu.minerai_fer ?? 0) : 0), 0)).toBe(extrait);
    verifierComptes(e);
    for (const c of avant.creusees) expect(mine(e).tirages![`${c.etage ?? -1}/${blocDe(c)}`]).toBe(1);
    // Le nouveau tirage, sur toute la roche du même étage : ce ne sont plus les mêmes poches.
    const tout = Array.from({ length: 400 }, (_, i) => `${i % 20},${Math.floor(i / 20)}`);
    const lire = (n: number): string => tout.map((b) => poche(miner(e, { tirages: Object.fromEntries(tout.map((x) => [`-2/${x}`, n])) }), -2, b)?.ressource ?? '-').join();
    expect(lire(1)).not.toBe(lire(0));
  }, 60_000);
  it('un tas de bois resté au fond : on ne va pas y scier ni y tailler un outil, mais on peut encore l’y prendre', () => {
    const l = profonde(-2);
    const m = ouvrir(retouche(l.e, { stocks: [] }));
    const c = milieu(l.case_(8));
    poserASol(m, 'bois', 9, c.x, c.y, -2);
    expect(sourceDe(m, 'bois', c, 2)).toBeNull();
    expect(sourceDe(m, 'bois', c)).toMatchObject({ etage: -2 });
    poserASol(m, 'bois', 4, l.pied.x + 0.5, l.pied.y + 0.5);
    expect(sourceDe(m, 'bois', c, 2)?.etage).toBeUndefined();
    expect(sourceDe(m, 'bois', c, 2)).not.toBeNull();
  });
  it('dix cases tombées puis dix recreusées ailleurs ne laissent aucun vieux trajet', () => {
    const l = auPied();
    const base = allume(l.e);
    const un = miner(base, { creusees: galerie(l, 1, 6) });
    const deux = miner(base, { creusees: Array.from({ length: 6 }, (_, k) => ({ ...l.case_(k + 1, 2), forme: 'galerie' as const, depuis: 0 })), revision: 1 });
    expect(grilleDe(un).ponts).not.toBe(grilleDe(deux).ponts);
  });
});

describe('ce que voient l’écran et le moteur', () => {
  it('le sélecteur, ses flèches, et le même dessin tant que rien n’est creusé', () => {
    const l = profonde();
    const v = S.lireEtages(l.e)!;
    expect(v.creuses).toEqual([-1, -2, -3, -4, -5]);
    expect(v.selecteur).toMatchObject({ lieu: 'montagne', niveaux: [{ n: 0, nom: 'Dehors' }, { n: -1, nom: 'Étage −1' }, { n: -2 }, { n: -3 }, { n: -4 }, { n: -5 }] });
    expect(S.fleches(v.selecteur, 0)).toEqual({ haut: null, bas: -1 });
    expect(S.fleches(v.selecteur, -3)).toEqual({ haut: -2, bas: -4 });
    expect(S.fleches(v.selecteur, -5)).toEqual({ haut: -4, bas: null });
    expect(v.etages[1]).toMatchObject({ n: -2, puits: [l.case_(9)], echelles: [l.case_(6)] });
    expect(v.etages[1]!.lumieres).toMatchObject([{ sorte: 'torche' }]);
    expect(v.etages[4]!.lumieres).toMatchObject([{ sorte: 'lanterne' }, { sorte: 'lanterne' }]);
    expect(S.lireEtages(S.avancer(metier(l.e, { mineur: 1 }), 1))!.etages[2]!.galeries).toBe(v.etages[2]!.galeries);
  });
});
