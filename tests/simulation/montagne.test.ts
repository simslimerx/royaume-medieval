import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ROCHES } from '../../src/carte/contrat';
import { DEMEURE, PAR_PROFONDEUR, PORTE_ROCHE, PROFONDEUR, ROCHE } from '../../src/simulation/donnees/montagne';
import { chercherChemin } from '../../src/simulation/chemin';
import { coutEn, grilleDe, voieLibre } from '../../src/simulation/grille';
import { demeureEn, estRoche, extrait, gisementEn, profondeursDe } from '../../src/simulation/roche';
import { avec, brancher, ok, refus } from './joueur';
import { verifierComptes, verifierPas } from './verifier';

brancher();
type Pt = { x: number; y: number };
const riche = (e: EtatJeu, c: Record<string, number>): EtatJeu => {
  const s = e.simulation!;
  const somme = (a: object, b: object): Record<string, number> => Object.entries(b).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu, c) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart, c) } } };
};
const metier = (e: EtatJeu, m: Record<string, number>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, ...m } })) } });
const relue = (e: EtatJeu): EtatJeu => ok(S.placerJoueur(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat)).etat;
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 30): EtatJeu => {
  for (let i = 0; i < max * 8 && !fini(e); i++) e = S.avancer(e, 3);
  return e;
};
/** Le joueur au pied de la montagne, qui lui appartient ; `a` : la direction où elle s'enfonce sur au moins `fond` m. */
function auPied(graine = 1, fond = 12): { e: EtatJeu; pied: Pt; a: Pt; case_: (k: number, cote?: number) => Pt } {
  const { e: e0, d } = avec(graine);
  const c = M.carteDe(e0)!;
  const o = { x: d.x + 20, y: d.y + 20 };
  let mieux: { p: Pt; a: Pt; d: number } | null = null;
  for (let y = 6; y < c.cote - 6; y++) for (let x = 6; x < c.cote - 6; x++) {
    if (!M.constructible(c, x, y) || Math.hypot(x - o.x, y - o.y) > (mieux?.d ?? 95)) continue;
    for (const a of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const ok1 = Array.from({ length: fond }, (_, k) => k + 1).every((k) => [-3, -2, -1, 0, 1, 2, 3].every((n) => estRoche(e0, x + a.x * k + a.y * n, y + a.y * k + a.x * n) && !c.lieux.some((l) => Math.hypot(l.x - x - a.x * k, l.y - y - a.y * k) < l.rayon + 4)) && x + a.x * k > 3 && y + a.y * k > 3 && x + a.x * k < c.cote - 3 && y + a.y * k < c.cote - 3);
      if (ok1) mieux = { p: { x, y }, a, d: Math.hypot(x - o.x, y - o.y) };
    }
  }
  const { p, a } = mieux!;
  const r = M.agrandirTerrain(e0, M.casesDuPinceau(e0, [o, { x: p.x + 0.5, y: p.y + 0.5 }], 3));
  let e = ok(r).etat;
  e = ok(S.activerMontagne(e)).etat;
  const s = e.simulation!;
  const plein = { ...e.carte!.decouvert, lignes: e.carte!.decouvert.lignes.map(() => [0, e.carte!.decouvert.largeur]) };
  e = { ...e, carte: { ...e.carte!, decouvert: plein }, simulation: { ...s, personnes: [{ ...s.personnes[0]!, x: p.x + 0.5, y: p.y + 0.5 }], stocks: [{ ...s.stocks[0]!, x: p.x + 0.5 - a.x * 2, y: p.y + 0.5 - a.y * 2 }] } };
  return { e: riche(e, { bois: 200, pain: 200, planches: 60, paille: 60, outils: 5 }), pied: p, a, case_: (k, n = 0) => ({ x: p.x + a.x * k + a.y * n, y: p.y + a.y * k + a.x * n }) };
}
const rang = (f: (k: number, n?: number) => Pt, de: number, a: number, n = 0): Pt[] => Array.from({ length: a - de + 1 }, (_, i) => f(de + i, n));

describe('le réglage', () => {
  it('sans lui, la montagne ne se touche pas', () => {
    const { e } = avec();
    expect(S.roche(e)).toBeNull();
    expect(S.filons(e)).toEqual([]);
    refus(S.creuser(e, 'galerie', [{ x: 1, y: 1 }]));
    expect(S.actionsRoche(e, { x: 1, y: 1 })).toEqual([]);
  });
});

describe('ouvrir la roche', () => {
  it('une galerie avance case par case, étayée ; on y marche, et elle rend de la pierre', () => {
    const { e: e0, case_ } = auPied();
    const cases = rang(case_, 1, 5);
    const t = S.trierRoche(e0, 'galerie', cases);
    expect(t).toMatchObject({ valide: true, bonnes: cases, refusees: [] });
    expect(t.devis.materiaux.find((m) => m.ressource === 'bois')!.voulu).toBe(3 * ROCHE.galerie.bois);
    const r = ok(S.creuser(e0, 'galerie', cases));
    let e = r.etat;
    const fond = { x: cases[4]!.x + 0.5, y: cases[4]!.y + 0.5 };
    expect(coutEn(grilleDe(e), fond)).toBe(0);
    let avant = 0;
    for (let i = 0; i < 24 * 12 && e.simulation!.chantiers.length; i++) {
      const suite = S.avancer(e, 1);
      if (i % 11 === 0) for (let k = 0, q = e; k < 60; k++) { const n = S.avancer(q, 1 / 60); verifierPas(q, n); q = n; }
      e = suite;
      const v = S.chantierDe(e, r.chantierId!);
      if (v) { expect(v.avancement).toBeGreaterThanOrEqual(avant - 1e-9); avant = v.avancement; expect(v.ouvrage).toMatchObject({ nom: 'Galerie de mine', total: 5 }); }
    }
    expect(e.simulation!.montagne!.creusees.map(({ x, y }) => ({ x, y }))).toEqual(cases);
    expect(e.simulation!.montagne!.projets).toEqual([]);
    expect(coutEn(grilleDe(e), fond)).toBeGreaterThan(0);
    const voulu = cases.reduce((s, c) => s + extrait(e, 'galerie', c).pierre!, 0);
    expect(e.simulation!.bilan.recolte.pierre).toBe(voulu);
    expect(e.simulation!.bilan.utilise.bois).toBe(6);
    const vue = S.roche(e)!;
    expect(vue.galeries).toHaveLength(5);
    expect(vue.bouches).toHaveLength(1);
    expect(vue.etais).toHaveLength(3);
    const j = S.avancer(ok(S.allerA(e, fond) as { ok: true; etat: EtatJeu }).etat, 1).simulation!.personnes[0]!;
    expect(Math.hypot(j.x - fond.x, j.y - fond.y)).toBeLessThan(1.2);
    verifierComptes(e);
  }, 60_000);

  it('une carrière recule sur tout son front et donne trois fois la pierre d’une galerie', () => {
    const { e: e0, case_ } = auPied();
    const cases = [1, 2].flatMap((k) => [-1, 0, 1].map((n) => case_(k, n)));
    let e = ok(S.creuser(e0, 'carriere', cases)).etat;
    e = jusqua(e, (x) => x.simulation!.montagne!.creusees.length >= 3);
    // Le premier rang d'abord : on attaque toujours depuis une case ouverte.
    for (const c of e.simulation!.montagne!.creusees) expect(estRoche(e, c.x, c.y)).toBe(true);
    e = jusqua(e, (x) => !x.simulation!.chantiers.length);
    expect(M.nombreCases(S.roche(e)!.carriere!)).toBe(6);
    expect(ROCHE.carriere.heures).toBeGreaterThan(ROCHE.galerie.heures);
    expect(e.simulation!.bilan.recolte.pierre).toBeGreaterThanOrEqual(6 * 3);
    verifierComptes(e);
  }, 60_000);

  it('refuse ce qui n’est pas la montagne, ce qui est loin, et ce qui ne part pas du pied', () => {
    const { e, pied, case_ } = auPied();
    expect(refus(S.creuser(e, 'galerie', [pied]))).toBe('On ne creuse que la montagne.');
    expect(refus(S.creuser(e, 'galerie', rang(case_, 4, 6)))).toMatch(/Commence au pied/);
    expect(refus(S.creuser(e, 'salle', rang(case_, 1, 2)))).toMatch(/au moins 4/);
    const vide = { ...e, carte: { ...e.carte!, possede: { ...e.carte!.possede, lignes: e.carte!.possede.lignes.map((l, y) => (Math.abs(y - pied.y) < PROFONDEUR + 3 ? [] : l)) } } };
    expect(refus(S.creuser(vide, 'galerie', rang(case_, 1, 3)))).toMatch(/Trop loin/);
    const deux = ok(S.creuser(e, 'galerie', rang(case_, 1, 3))).etat;
    expect(refus(S.creuser(deux, 'galerie', rang(case_, 1, 3)))).toMatch(/déjà/);
    expect(S.casesGalerie([{ x: 1.5, y: 1.5 }, { x: 4.5, y: 3.5 }]).every((c, i, l) => !i || Math.abs(c.x - l[i - 1]!.x) + Math.abs(c.y - l[i - 1]!.y) === 1)).toBe(true);
  });
  it('arrêter rend ce qui n’est pas employé, et garde ce qui est creusé', () => {
    const { e: e0, case_ } = auPied();
    const r = ok(S.creuser(e0, 'galerie', rang(case_, 1, 6)));
    let e = jusqua(r.etat, (x) => x.simulation!.montagne!.creusees.length >= 2);
    const n = e.simulation!.montagne!.creusees.length;
    e = ok(S.annulerCreusement(e, r.chantierId!)).etat;
    e = S.avancer(e, 12);
    expect(e.simulation!.montagne!.creusees).toHaveLength(n);
    expect(e.simulation!.chantiers).toEqual([]);
    verifierComptes(e);
  }, 60_000);
  it('la roche use les outils plus vite qu’un autre ouvrage', () => {
    const { e: e0, case_ } = auPied();
    const e = jusqua(ok(S.creuser(e0, 'galerie', rang(case_, 1, 6))).etat, (x) => !x.simulation!.chantiers.length);
    expect(e.simulation!.outillage.usureFer).toBeGreaterThan(6 * ROCHE.galerie.heures * 2);
  }, 60_000);
});

describe('sonder et exploiter un filon', () => {
  it('sonder montre les filons communs ; les rares demandent un mineur', () => {
    const { e, case_ } = auPied();
    const c = M.carteDe(e)!;
    const p = { x: case_(3).x + 0.5, y: case_(3).y + 0.5 };
    // Un filon d'or et un de fer sous les pieds, pour l'essai.
    const faux = (r: string) => ({ ressource: r, x: p.x, y: p.y, rayon: 4, richesse: 0.8 });
    const vrais = c.gisements;
    try {
      (c as { gisements: unknown }).gisements = [faux('fer'), faux('or')];
      expect(S.actionsRoche(e, p).map((a) => a.id)).toEqual(['prospecter', 'galerie', 'carriere', 'salle']);
      const d = (x: EtatJeu): EtatJeu => jusqua(ok(S.ordonner(x, S.ID_JOUEUR, { genre: 'prospecter', point: p })).etat, (y) => !y.simulation!.taches.length);
      const seul = d(e);
      expect(S.filons(seul).map((f) => f.ressource)).toEqual(['fer']);
      expect(S.alertes(seul).map((a) => a.phrase)).toContain('Tu as trouvé dans la roche : fer.');
      const mineur = d(metier(e, { mineur: 1 }));
      expect(S.filons(mineur).map((f) => f.ressource)).toEqual(['fer', 'or']);
      expect(relue(mineur).simulation).toEqual(mineur.simulation);
    } finally { (c as { gisements: unknown }).gisements = vrais; }
  }, 60_000);
  it('sans métier on tire le fer, le cuivre et l’étain ; pour le plomb, il faut un mineur', () => {
    for (const [r, seul] of [['fer', true], ['cuivre', true], ['etain', true], ['plomb', false]] as const) {
      const { e: e0, case_ } = auPied();
      const c = M.carteDe(e0)!;
      const vrais = c.gisements;
      try {
        (c as { gisements: unknown }).gisements = [{ ressource: r, x: case_(2).x + 0.5, y: case_(2).y + 0.5, rayon: 5, richesse: 0.9 }];
        const cases = rang(case_, 1, 4);
        expect(gisementEn(e0, cases[1]!)!.g.ressource).toBe(r);
        const pose = ok(S.creuser(e0, 'galerie', cases));
        let e = S.avancer(pose.etat, 24 * 8);
        if (seul) expect(e.simulation!.bilan.recolte[r] ?? 0).toBeGreaterThanOrEqual(r === 'fer' ? 3 : 1);
        else {
          expect(e.simulation!.montagne!.creusees).toEqual([]);
          expect(S.chantierDe(e, pose.chantierId!)!.raison).toMatch(/il faut un mineur/);
          e = S.avancer(metier(e, { mineur: 1 }), 24 * 8);
          expect(e.simulation!.bilan.recolte[r] ?? 0).toBeGreaterThanOrEqual(1);
        }
        verifierComptes(e);
      } finally { (c as { gisements: unknown }).gisements = vrais; }
    }
  }, 60_000);
  it('plus la galerie s’enfonce, plus ses poches sont rares et précieuses', () => {
    const { e } = avec(2);
    const c = M.carteDe(e)!;
    const d = profondeursDe(c);
    const vus: Record<string, number[]> = {};
    d.forEach((p, i) => {
      const q = { x: i % c.cote, y: Math.floor(i / c.cote) };
      if (p && p < 45 && !gisementEn(e, q)) for (const [r, n] of Object.entries(extrait(e, 'galerie', q))) if (r !== 'pierre' && n) (vus[r] ??= []).push(p);
    });
    for (const { ressource, de } of PAR_PROFONDEUR) for (const p of vus[ressource] ?? []) expect(p, ressource).toBeGreaterThanOrEqual(de);
    expect(vus.cuivre!.length).toBeGreaterThan(vus.or!.length);
    expect(vus.argent!.length).toBeGreaterThan(vus.or!.length);
  }, 60_000);
  it('une carrière de grès ou de calcaire rend de la belle pierre, sans en rendre plus en tout', () => {
    const { e } = avec(1);
    const c = M.carteDe(e)!;
    const vus = new Set<string>();
    c.sols.forEach((_, i) => {
      const q = { x: i % c.cote, y: Math.floor(i / c.cote) };
      if (!estRoche(e, q.x, q.y) || gisementEn(e, q)) return;
      const massif = ROCHES[c.varietes[i]!]!;
      const { pierre, ...reste } = extrait(e, 'carriere', q);
      const belle = Object.entries(reste);
      vus.add(massif);
      expect(belle.map(([r]) => r)).toEqual(massif === 'gres_rouge' ? ['gres'] : massif === 'calcaire' ? ['calcaire'] : []);
      expect(pierre! + belle.reduce((s, [, n]) => s + n, 0)).toBe(ROCHE.carriere.pierre);
    });
    expect(vus.size).toBeGreaterThan(0);
  });
  it('un tailleur de pierre garde la réserve voulue ; sans lui, rien', () => {
    const { e: e0 } = auPied();
    const e = ok(S.reglerTaille(riche(e0, { pierre: 30 }), 6)).etat;
    expect(S.avancer(e, 24 * 3).simulation!.bilan.fabrique.pierre_taillee).toBeUndefined();
    const f = S.avancer(metier(e, { tailleur_pierre: 1 }), 24 * 4);
    expect(f.simulation!.bilan.fabrique.pierre_taillee).toBe(6);
    expect(f.simulation!.montagne!.taille!.voulus).toBe(6);
    verifierComptes(f);
  });
});

describe('habiter la roche', () => {
  const reparations = (e: EtatJeu): readonly string[] => (M.deserialiser(M.serialiser(e)) as { reparations: readonly string[] }).reparations;
  const demeure = (): { e: EtatJeu; centre: Pt; case_: (k: number, n?: number) => Pt } => {
    const { e: e0, case_ } = auPied();
    const cases = [1, 2, 3, 4].flatMap((k) => [0, 1, 2].map((n) => case_(k, n)));
    const t = S.trierRoche(e0, 'salle', cases);
    expect(t.devis.materiaux.find((m) => m.ressource === 'bois')!.voulu).toBe(PORTE_ROCHE.bois);
    const e = jusqua(ok(S.creuser(e0, 'salle', cases)).etat, (x) => !x.simulation!.chantiers.length, 40);
    return { e, centre: { x: case_(3, 1).x + 0.5, y: case_(3, 1).y + 0.5 }, case_ };
  };
  it('une salle abrite : on y dort, on y pose un lit et un foyer, et un lit de plus loge quelqu’un', () => {
    const { e: e0, centre, case_ } = demeure();
    let e = e0;
    const d = S.roche(e)!.demeures[0]!;
    expect(d.surface).toBe(12);
    expect(d.surface).toBeGreaterThanOrEqual(DEMEURE.min);
    expect(S.couchages(e)).toBe(1);
    expect(demeureEn(e, centre)!.id).toBe(d.id);
    const nuit = jusqua(e, (x) => x.simulation!.personnes[0]!.activite.genre === 'dormir' && x.simulation!.personnes[0]!.activite.etape === 'faire', 2);
    expect(demeureEn(nuit, nuit.simulation!.personnes[0]!)?.id).toBe(d.id);
    const angle = Math.abs(case_(2).x - case_(1).x) > 0 ? Math.PI / 2 : 0;
    e = ok(S.meublerDemeure(e, { type: 'paillasse', point: { x: case_(4, 1).x + 0.5 - (case_(2).x - case_(1).x) * 0.5, y: case_(4, 1).y + 0.5 - (case_(2).y - case_(1).y) * 0.5 }, angle })).etat;
    refus(S.meublerDemeure(e, { type: 'paillasse', point: e.meubles[0]!, angle }) as S.ResultatTache);
    // Un meuble déjà fait sort de la réserve jusque dans la roche, sans une bûche, et y retourne si on l'enlève.
    {
      const point = { x: case_(1, 2).x + 0.5, y: case_(1, 2).y + 0.5 };
      const r = { id: 'range-1', type: 'tabouret', modele: 0, graine: 9, finition: 'brut' as const, qualite: 0.7, maisonId: '', depuis: 0 };
      const avec = { ...e, simulation: { ...e.simulation!, ranges: [r] } };
      refus(S.meublerDemeure(avec, { type: 'tabouret', point, reserve: 'autre' }) as S.ResultatTache);
      let q = ok(S.meublerDemeure(avec, { type: 'tabouret', point, reserve: 'range-1' })).etat;
      refus(S.meublerDemeure(q, { type: 'tabouret', point, reserve: 'range-1' }) as S.ResultatTache);
      q = jusqua(q, (x) => S.estFait(x, 'range-1'), 5);
      expect([S.faitDe(q, 'range-1')?.qualite, q.simulation!.ranges]).toEqual([0.7, []]);
      expect(relue(q).simulation).toEqual(q.simulation);
      q = S.avancer(ok(M.supprimerMeuble(q, 'range-1')).etat, 12);
      expect([...q.simulation!.ranges!, ...q.simulation!.faits!].filter((x) => x.id === 'range-1')).toHaveLength(1);
      expect(S.aPlacer(q).map((x) => [x.id, x.qualite])).toEqual([['range-1', 0.7]]);
    }
    refus(S.meublerDemeure(e, { type: 'foyer', point: { x: case_(6).x, y: case_(6).y } }) as S.ResultatTache);
    e = ok(S.meublerDemeure(e, { type: 'foyer', point: { x: case_(1, 2).x + 0.5, y: case_(1, 2).y + 0.5 } })).etat;
    e = jusqua(riche(e, { pierre: 60, argile: 20 }), (x) => x.meubles.every((f) => S.estFait(x, f.id)), 10);
    expect(e.meubles.every((f) => S.estFait(e, f.id))).toBe(true);
    expect(S.roche(e)!.demeures[0]!.meubles).toHaveLength(2);
    // La partie enregistrée garde ses meubles dans la roche.
    const lue = relue(e);
    expect(lue.meubles).toEqual(e.meubles);
    expect(lue.simulation).toEqual(e.simulation);
    // Sans fausse annonce ; un meuble vraiment en travers d'un mur, lui, se dit toujours.
    expect(reparations(e)).toEqual([]);
    const d0 = M.carteDe(e)!.depart;
    const mure = ok(M.poserMur(e, { x: d0.x + 20, y: d0.y + 20 }, { x: d0.x + 26, y: d0.y + 20 })).etat;
    const travers = { ...mure, meubles: [...mure.meubles, { ...mure.meubles[0]!, id: 'meuble-9999', type: 'table_bois', x: d0.x + 23, y: d0.y + 20 }] };
    expect(reparations(travers).filter((r) => /en travers d’un mur/.test(r))).toHaveLength(1);
    e = S.avancer(e, 24);
    expect(e.simulation!.personnes[0]!.lit ?? e.meubles[0]!.id).toBe(e.meubles[0]!.id);
    verifierComptes(e);
  }, 90_000);
  it('en plein hiver, on y a moins froid que dehors, et l’alerte du toit se tait', () => {
    const { e: e0 } = demeure();
    const hiver = { ...riche(e0, { pain: 300 }), horloge: { ...e0.horloge, jour: 42, heure: 1 } };
    const e = S.avancer(hiver, 0.2);
    expect(S.alertes(e).some((a) => /pas de toit/.test(a.phrase))).toBe(false);
    const endormi = (x: EtatJeu, ou: Pt): number => {
      const y = { ...x, simulation: { ...x.simulation!, personnes: x.simulation!.personnes.map((p) => ({ ...p, ...ou, chemin: [], besoins: { ...p.besoins, froid: 0.1, sommeil: 0.9 }, activite: { genre: 'dormir' as const, etape: 'faire' as const } })) } };
      return S.avancer(y, 2).simulation!.personnes[0]!.besoins.froid;
    };
    const dedans = S.roche(e)!.demeures[0]!.cases[5]!;
    const d = M.carteDe(e)!.depart;
    expect(endormi(e, { x: dedans.x + 0.5, y: dedans.y + 0.5 })).toBeLessThan(endormi(e, { x: d.x + 20.5, y: d.y + 20.5 }));
  }, 90_000);
});

describe('la façade d’une demeure', () => {
  it('dès la première case, elle se voit ; on n’y passe que par la porte, et la vue reste le même objet', () => {
    const { e: e0, case_ } = auPied(1, 6);
    const cases = [1, 2, 3].flatMap((k) => [0, -1, 1].map((n) => case_(k, n)));
    let e = ok(S.creuser(e0, 'salle', cases)).etat;
    e = jusqua(e, (x) => x.simulation!.montagne!.creusees.length > 0, 10);
    const debut = S.roche(e)!;
    expect(debut.demeures[0]).toMatchObject({ enCours: true, surface: e.simulation!.montagne!.creusees.length });
    expect(debut.demeures[0]!.surface).toBeLessThan(DEMEURE.min);
    expect(S.roche(e)).toBe(debut);
    e = jusqua(e, (x) => x.simulation!.montagne!.creusees.length === cases.length, 30);
    const vue = S.roche(e)!;
    expect(vue.demeures).toHaveLength(1);
    expect(vue.demeures[0]!.enCours).toBeUndefined();
    const portes = vue.bouches.filter((b) => b.de === 'salle');
    expect(portes).toHaveLength(1);
    expect(vue.murs!.length).toBeGreaterThan(0);
    const g = grilleDe(e);
    const deCote = (b: { x: number; y: number; angle: number }, d: number): Pt => ({ x: b.x + Math.cos(b.angle) * d, y: b.y + Math.sin(b.angle) * d });
    for (const m of vue.murs!) expect(voieLibre(g, deCote(m, -0.4), deCote(m, 0.4), true, true)).toBe(false);
    expect(voieLibre(g, deCote(portes[0]!, -0.4), deCote(portes[0]!, 0.4))).toBe(true);
    // Du dehors, devant une case murée, jusqu'à cette case : on fait le tour par la porte.
    for (const m of vue.murs!) {
      const r = chercherChemin(g, deCote(m, 0.5), { ...deCote(m, -0.5), portee: 0.5 });
      if (!coutEn(g, deCote(m, 0.5))) continue;
      expect(r.points).not.toBeNull();
      let a = deCote(m, 0.5);
      let porte = false;
      for (const b of r.points!) { porte ||= Math.hypot((a.x + b.x) / 2 - portes[0]!.x, (a.y + b.y) / 2 - portes[0]!.y) < 3; a = b; }
      expect(porte).toBe(true);
    }
    // Une minute de plus, relue : rien de neuf à dessiner.
    expect(S.roche(S.avancer(e, 1 / 60))).toBe(vue);
    expect(S.roche(relue(e))).toEqual(vue);
  }, 90_000);
});

describe('le temps', () => {
  it('se découpe et se relit sans rien changer', () => {
    const { e: e0, case_ } = auPied(2, 6);
    const e = ok(S.creuser(e0, 'carriere', [1, 2].flatMap((k) => [-1, 0, 1].map((n) => case_(k, n))))).etat;
    const grand = S.avancer(e, 60);
    let petit = e;
    for (let i = 0; i < 120; i++) petit = S.avancer(i % 25 === 9 ? relue(petit) : petit, 0.5);
    expect(petit.simulation).toEqual(grand.simulation);
    expect(relue(grand).simulation).toEqual(grand.simulation);
  }, 60_000);
});
