import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import { BIJOUX, CHEFS_D_OEUVRE, type IdBijou, IDS_BIJOUX, IDS_MONTURES, MONTURES } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import { ALIX, unFoyer, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import { auRang, regler, unVillage, village } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { sorteDuGage } from '../../src/simulation/prets-etat';
import { MARCHAND } from '../../src/simulation/donnees/commerce';
import { IDS_RECETTES_FOUR, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { COUR } from '../../src/simulation/donnees/lignee';
import { NIVEAUX_RICHESSE } from '../../src/simulation/donnees/richesse';
import { BIJOUX_CHEZ_SOI } from '../../src/simulation/donnees/roles';
import { BONHEUR, FOIS_BIJOU } from '../../src/simulation/donnees/village';
import { VILLAGE_NEUF } from '../../src/simulation/familles-etat';
import { ouvrir } from '../../src/simulation/monde';
import { estimeDesBijoux, estimeDesMeubles } from '../../src/simulation/roles';
import { avecSim, donner, ferme, nourrir } from './ferme';
import { brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les bijoux (chapitre 6) : l'établi de l'orfèvre, l'estime, les cadeaux, la dot, les garanties, la succession et la vente. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
const f = ferme({ graine: 1 });
const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
const poses = [['etabli_orfevre', 1.4, 3.2], ['coffre', 4, 4], ['foyer', 3, 1.8]] as const;
const base = ok(S.activerRoles(ok(S.activerMobilier(nourrir(f, pret(poses.reduce((e, [type, x, y]) => ok(M.poserMeuble(e, { type, point: { x: c.x + x, y: c.y + y }, angle: 0 })).etat, f.e))))).etat)).etat;
/** Les mêmes, dans un pays sans les trente niveaux : tout y est ouvert. */
const ouvert = ((): EtatJeu => { const { richesse: _r, ...s } = base.simulation!; return { ...base, simulation: s }; })();
const objet = (e: EtatJeu, type: string): string => e.meubles.find((x) => x.type === type)!.id;
const sait = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const parTerre = (e: EtatJeu, r: IdRessource, q: number): EtatJeu => donner(e, r, q, { x: c.x + 7, y: c.y + 3 });
const auCoffre = (e: EtatJeu, contenu: S.Contenu): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === objet(e, 'coffre') ? { ...s, contenu: { ...s.contenu, ...contenu } } : s)) });
/** Près de celui qui joue, dans n'importe quel pays. */
const jai = (e: EtatJeu, r: IdRessource, q: number): EtatJeu => { const p = e.simulation!.personnes[0]!; return donner(e, r, q, { x: Math.round(p.x) + 2, y: Math.round(p.y) + 1 }); };
const enTout = (e: EtatJeu, r: IdRessource): number => [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte)].reduce((n, x) => n + (x[r] ?? 0), 0);
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const RECETTES = Object.fromEntries(IDS_RECETTES_FOUR.flatMap((id) => (!('ancienne' in RECETTES_FOUR[id] && RECETTES_FOUR[id].ancienne) && IDS_BIJOUX.includes(RECETTES_FOUR[id].produit.ressource as IdBijou) ? [[RECETTES_FOUR[id].produit.ressource, id]] : []))) as Record<IdBijou, S.IdRecetteFour>;

describe('faire un bijou', () => {
  it('l’atelier suit la recette qui fixe le prix, à dix heures par jour ; ni mithril ni runite', () => {
    for (const r of IDS_BIJOUX) {
      const [four, prix] = [RECETTES_FOUR[RECETTES[r]], BIJOUX[r]];
      // Ses montures comprises : le métal et les heures de chacune, puis l'assemblage.
      const total: Record<string, number> = {};
      let heures: number = four.ouvrage;
      for (const [x, n] of Object.entries(four.materiaux) as [string, number][]) {
        const m = Object.hasOwn(MONTURES, x) ? MONTURES[x as keyof typeof MONTURES] : undefined;
        for (const [y, q] of m ? Object.entries(m.materiaux) : [[x, 1] as const]) total[y] = (total[y] ?? 0) + q * n;
        if (m) heures += RECETTES_FOUR[x as keyof typeof MONTURES].ouvrage * n;
      }
      expect([total, four.produit, heures]).toEqual([prix.materiaux, { ressource: r, quantite: prix.produit }, prix.jours * 10]);
      expect(four.ouvrage).toBeGreaterThan(0);
      expect(Object.keys(four.materiaux).some((x) => /mithril|runite/.test(x))).toBe(false);
    }
  });
  it.each(IDS_BIJOUX)('sur ordre d’un orfèvre : %s, qui se range au coffre', (r) => {
    const four = RECETTES_FOUR[RECETTES[r]];
    let e = sait(ouvert, 'orfevre');
    for (const [x, q] of Object.entries(four.materiaux)) e = parTerre(e, x as IdRessource, q);
    e = ok(S.lancerFournee(e, { objetId: objet(e, 'etabli_orfevre'), recette: RECETTES[r] })).etat;
    e = ok(S.menerFournee(e, S.lireFours(e)!.fours[0]!.fournee!.id)).etat;
    for (let h = 0; h < 24 * 14 && !S.lireBijoux(e).length; h++) { e = S.avancer(e, 1); verifierComptes(e); }
    expect(e.simulation!.bilan.fabrique[r]).toBe(1);
    for (const [x, q] of Object.entries(four.materiaux)) expect(e.simulation!.bilan.utilise[x as IdRessource]).toBe(q);
    for (let h = 0; h < 72 && !(e.simulation!.stocks.find((s) => s.objetId === objet(e, 'coffre'))?.contenu[r]); h++) e = S.avancer(e, 1);
    expect(e.simulation!.stocks.find((s) => s.objetId === objet(e, 'coffre'))!.contenu[r]).toBe(1);
  });
  it('il faut un orfèvre ; et rien ne commence sans un ordre', () => {
    const e = parTerre(parTerre(ouvert, 'argent', 3), 'or', 3);
    expect(refus(S.lancerFournee(e, { objetId: objet(e, 'etabli_orfevre'), recette: 'anneau_argent' }))).toBe('Il faut un orfèvre pour cet ouvrage : pose un babillard et cloues-y un avis pour en faire venir un, ou prends une leçon.');
    const x = S.avancer(sait(e, 'orfevre'), 24 * 3);
    expect([enTout(x, 'argent'), enTout(x, 'or'), S.lireBijoux(x)]).toEqual([3, 3, []]);
  });
});

describe('l’estime', () => {
  const de = (e: EtatJeu): number => estimeDesBijoux(ouvrir(e));
  const moi = base.simulation!.personnes[0]!.id;
  const met = (e: EtatJeu, r: IdBijou, qui = moi): EtatJeu => ok(S.mettreSurLui(e, qui, r)).etat;
  it('un bijou ne compte que porté, par ton personnage, un par place ; au coffre, plus rien', () => {
    expect([de(base), de(parTerre(base, 'bijoux_diamant', 1)), de(auCoffre(base, { bijoux_diamant: 5 }))]).toEqual([0, 0, 0]);
    for (const r of IDS_BIJOUX) expect(de(met(auCoffre(base, { [r]: 1 }), r))).toBeCloseTo(BIJOUX_CHEZ_SOI.par[r], 9);
    const tout = (['bijoux_diademe_lapis', 'bijoux_collier_argent', 'bijoux_bracelet_argent', 'bijoux_argent'] as const);
    const e = tout.reduce((x, r) => met(x, r), auCoffre(base, Object.fromEntries(tout.map((r) => [r, 1]))));
    expect(de(e)).toBeCloseTo(0.03 + 0.015 + 0.008 + 0.005, 9);
    // Un second anneau prend la place du premier, qui se range.
    const f2 = met(auCoffre(e, { bijoux: 1 }), 'bijoux');
    expect(de(f2)).toBeCloseTo(0.03 + 0.015 + 0.008 + 0.015, 9);
    expect(enTout(f2, 'bijoux_argent')).toBe(1);
    const riche = (['bijoux_couronne', 'bijoux_collier_lapis', 'bijoux_bracelet_emeraude', 'bijoux'] as const).reduce((x, r) => met(x, r), auCoffre(base, { bijoux_couronne: 1, bijoux_collier_lapis: 1, bijoux_bracelet_emeraude: 1, bijoux: 1 }));
    expect(de(riche)).toBe(BIJOUX_CHEZ_SOI.max);
  });
  it('porté ou rangé, un bijou compte autant dans l’avoir : aucune partie ne perd un niveau pour l’avoir mis', () => {
    const e = auCoffre(base, { bijoux_diamant: 1, bijoux_couronne: 1, bijoux_emeraude: 1, bijoux: 1, habits_cour: 1 });
    const x = (['bijoux_diamant', 'bijoux_emeraude', 'bijoux'] as const).reduce((y, r) => met(y, r), e);
    expect(S.avoirDe(x).total).toBeCloseTo(S.avoirDe(e).total, 6);
    expect(S.avoirDe(x).familles.reserves).toBeCloseTo(S.avoirDe(e).familles.reserves, 6);
    // À l'ouverture, où les meilleurs se mettent d'eux-mêmes, non plus.
    const { tenue: _t, habits: _h, ...roles } = uneVieilleFamille().simulation!.roles!;
    const vieux = (['bijoux_diamant', 'bijoux_couronne', 'bijoux_emeraude', 'bijoux_bracelet_emeraude', 'bijoux'] as const).reduce((y, r) => jai(y, r, 1), avecSim(uneVieilleFamille(), { roles }));
    expect(S.avoirDe(peupler(relu(vieux))).total).toBeGreaterThanOrEqual(S.avoirDe(vieux).total - 1e-6);
  });
  it('tes gens peuvent en porter : cela se voit, mais ne compte pas', () => {
    const e = auCoffre(base, { bijoux_diamant: 1 });
    const deux = avecSim(e, { personnes: [...e.simulation!.personnes, { ...e.simulation!.personnes[0]!, id: 'autre', nom: 'Aude', statut: 'solde' }] });
    const x = met(deux, 'bijoux_diamant', 'autre');
    expect([de(x), S.lirePlaces(x, 'autre')!.estime, S.lirePlaces(x, 'autre')!.places[0]!.porte!.nom]).toEqual([0, 0, 'Un diadème au diamant']);
  });
  it('porté, il ne part ni en vente, ni en cadeau, ni en dot, ni en gage ; en gage, il ne se met pas', () => {
    const e = avecSim(jai(uneVieilleFamille(), 'bijoux_emeraude', 1), { pieces: 100 });
    const x = met(e, 'bijoux_emeraude', S.ID_JOUEUR);
    expect(S.lireBijoux(x)).toEqual([]);
    expect(refus(S.doter(x, 'enfant-2', 0, 'bijoux_emeraude'))).toMatch(/^Tu n’as pas/);
    expect(refus(S.offrirA(met(jai(unFoyer(), 'bijoux', 1), 'bijoux', S.ID_JOUEUR), ALIX, 'bijoux'))).toMatch(/^Tu n’as pas/);
    expect(S.lirePrets(x)!.gages.some((g) => g.genre === 'bijou')).toBe(false);
    expect(S.lireCommerce(x)?.vendre.some((o) => o.ressource === 'bijoux_emeraude') ?? false).toBe(false);
    const engage = ok(S.emprunter(auRang(e, 2, 8), 'suzerain', 50, ['bijou/bijoux_emeraude/1'])).etat;
    expect(refus(S.mettreSurLui(engage, S.ID_JOUEUR, 'bijoux_emeraude'))).toBe('Tu n’as pas de collier à l’émeraude que l’on puisse mettre : l’orfèvre en fait.');
    expect(S.lirePlaces(engage, S.ID_JOUEUR)!.places.find((p) => p.place === 'cou')!.offres).toEqual([]);
  });
  it('une ancienne partie : les meilleurs bijoux se mettent d’office, une seule fois, et la chronique le dit', () => {
    const { tenue: _t, habits: _h, ...roles } = uneVieilleFamille().simulation!.roles!;
    const vieux = ([['bijoux_argent', 2], ['bijoux', 1], ['bijoux_diamant', 1], ['bijoux_emeraude', 1]] as const).reduce((x, [r, q]) => jai(x, r, q), avecSim(uneVieilleFamille(), { roles }));
    const e = peupler(relu(vieux));
    const portes = (x: EtatJeu): (string | undefined)[] => S.lirePlaces(x, S.ID_JOUEUR)!.places.map((p) => p.porte?.objet);
    expect(portes(e).filter((o) => o?.startsWith('bijoux'))).toEqual(['bijoux_diamant', 'bijoux_emeraude', 'bijoux']);
    expect([enTout(e, 'bijoux_argent'), enTout(e, 'bijoux'), enTout(e, 'bijoux_diamant')]).toEqual([2, 0, 0]);
    expect(e.simulation!.bilan.utilise.bijoux_diamant).toBe(1);
    expect(JSON.stringify(S.lireChronique(relu(e)))).toContain('Tu mets tes plus beaux bijoux : c’est portés qu’on les remarque.');
    // Rouvrir ne remet rien, même après les avoir enlevés.
    const nu = ok(S.enlever(e, S.ID_JOUEUR, 'tete')).etat;
    expect(portes(peupler(relu(nu)))).toEqual(portes(nu));
    expect(peupler(relu(nu)).simulation!.lignee!.livre).toEqual(nu.simulation!.lignee!.livre);
    // Sans bijou, pas de ligne.
    expect(JSON.stringify(peupler(avecSim(uneVieilleFamille(), { roles })).simulation!.lignee!.livre)).not.toContain('parure');
  });
  it('quand un enfant prend la suite, il met les bijoux et l’habit du maître de maison ; un enfant doté garde les siens', () => {
    const e0 = jai(jai(jai(uneVieilleFamille(), 'bijoux_diamant', 1), 'bijoux', 1), 'bijoux_argent', 1);
    const e = met(met(met(e0, 'bijoux_diamant', S.ID_JOUEUR), 'bijoux', S.ID_JOUEUR), 'bijoux_argent', 'enfant-2');
    const habit = e.simulation!.roles!.habits?.[S.ID_JOUEUR];
    const x = ok(S.passerLaMain(ok(S.choisirHeritier(e, 'enfant-2')).etat)).etat;
    expect(x.simulation!.roles!.parures![S.ID_JOUEUR]).toEqual({ tete: 'bijoux_diamant', doigt: 'bijoux' });
    expect(x.simulation!.roles!.habits?.[S.ID_JOUEUR]).toBe(habit);
    const ancien = x.simulation!.lignee!.generations!.at(-1)!;
    expect(x.simulation!.roles!.parures![ancien]).toEqual({ doigt: 'bijoux_argent' });
    const parti = S.avancer(ok(S.doter(e, 'enfant-2', 0, undefined)).etat, 2);
    expect([enTout(parti, 'bijoux_argent'), parti.simulation!.roles!.parures!['enfant-2'], parti.simulation!.bilan.rendu.bijoux_argent ?? 0]).toEqual([0, undefined, 0]);
  });
});

describe('chaque forme a son usage', () => {
  /** Le meilleur bijou d'une même matière, à chaque usage. */
  const premier = (l: readonly IdBijou[], n: Readonly<Record<IdBijou, number>>): string => BIJOUX[[...l].sort((a, b) => n[b] - n[a])[0]!].forme;
  it.each([[['bijoux_anneau_cuivre', 'bijoux_bracelet_cuivre']], [['bijoux_argent', 'bijoux_bracelet_argent', 'bijoux_collier_argent']], [['bijoux_anneau_or', 'bijoux_bracelet_or']], [['bijoux', 'bijoux_collier_lapis']], [['bijoux_bracelet_emeraude', 'bijoux_emeraude']]] as [IdBijou[]][])('%j : l’anneau à la cour, le bracelet aux familles, le collier chez soi', (l) => {
    const formes = l.map((r) => BIJOUX[r].forme as string);
    if (formes.includes('anneau')) expect(premier(l, COUR.bijoux)).toBe('anneau');
    if (formes.includes('bracelet')) expect(premier(l, FOIS_BIJOU)).toBe('bracelet');
    if (formes.includes('collier')) expect(premier(l, BIJOUX_CHEZ_SOI.par)).toBe('collier');
  });
  it('un collier ou un diadème en dot fait parler de la maison ; pas un anneau', () => {
    const v = uneVieilleFamille();
    const e = avecSim(v, { familles: { ...v.simulation!.familles!, village: { ...VILLAGE_NEUF, reputation: 50 } } });
    const apres = (r: IdBijou): number => village(ok(S.doter(jai(e, r, 1), 'enfant-2', 0, r)).etat).reputation;
    expect([apres('bijoux'), apres('bijoux_emeraude'), apres('bijoux_diamant')]).toEqual([50, 51, 52]);
  });
});

describe('les niveaux', () => {
  const au = (niveau: number): EtatJeu => { const x = ok(S.activerNiveaux(sait(base, 'orfevre'))).etat; const e = avecSim(x, { richesse: { ...x.simulation!.richesse!, rang: Math.ceil(niveau / 5), niveau } }); return avecSim(e, { pieces: e.simulation!.pieces + NIVEAUX_RICHESSE[niveau - 1]!.seuil + 1 - S.avoirDe(e).total }); };
  const offres = (e: EtatJeu): string[] => S.lireFours(e)!.fours.find((x) => x.type === 'etabli_orfevre')!.offres.map((o) => o.nom);
  it('l’établi dès le niveau 10, et chaque bijou au sien, avec les trois niveaux d’avance de tout le jeu', () => {
    expect(S.niveauObjet('meuble/etabli_orfevre')).toBe(10);
    expect(offres(au(8))).toEqual(['Anneau de cuivre']);
    expect(offres(au(16))).toEqual(['Anneau de cuivre', 'Bracelet de cuivre', 'Anneau d’argent', 'Bracelet d’argent', 'Collier d’argent']);
    // Quatorze bijoux, quatre montures, trois pierres : chaque pièce avec le premier bijou qui s'en sert.
    expect(offres(au(28))).toHaveLength(21);
    const montures = (n: number): string[] => offres(au(n)).filter((x) => IDS_MONTURES.some((r) => MONTURES[r].nom === x));
    expect([18, 19, 20, 21, 22, 23, 24].map(montures)).toEqual([[], ['Cercle d’argent'], ['Cercle d’argent', 'Monture d’anneau'], ['Cercle d’argent', 'Monture d’anneau'], ['Cercle d’argent', 'Monture d’anneau', 'Chaîne d’or'], ['Cercle d’argent', 'Monture d’anneau', 'Chaîne d’or'], ['Cercle d’argent', 'Monture d’anneau', 'Chaîne d’or', 'Cercle d’or']]);
    const e = au(16);
    expect(refus(S.lancerFournee(e, { objetId: objet(e, 'etabli_orfevre'), recette: 'bijou_diamant_monte' }))).toBe('Cet ouvrage attend le niveau 27.');
  });
});

describe('les chefs-d’œuvre', () => {
  const expose = (e: EtatJeu, ...types: string[]): EtatJeu => types.reduce((x, type, i) => avecSim({ ...x, meubles: [...x.meubles, { ...e.meubles.find((q) => q.type === 'coffre')!, id: `chef-${i}`, type, x: 0.5, y: 0.5 }] }, { faits: [...(x.simulation!.faits ?? []), { id: `chef-${i}`, type, genre: 'meuble', x: 0, y: 0, qualite: 1 }] as unknown as NonNullable<S.Simulation['faits']> }), e);
  const de = (e: EtatJeu): number => estimeDesBijoux(ouvrir(e));
  it('chacun son estime, le premier de chaque sorte seulement, dans le même plafond que les bijoux', () => {
    for (const t of CHEFS_D_OEUVRE) expect(de(expose(base, t))).toBeCloseTo(BIJOUX_CHEZ_SOI.chefs[t], 9);
    expect(de(expose(base, 'oeuf_nid', 'oeuf_nid'))).toBeCloseTo(BIJOUX_CHEZ_SOI.chefs.oeuf_nid, 9);
    const porte = (r: IdBijou): EtatJeu => ok(S.mettreSurLui(auCoffre(base, { [r]: 1 }), base.simulation!.personnes[0]!.id, r)).etat;
    expect(de(expose(porte('bijoux_emeraude'), 'coffret_etoiles'))).toBeCloseTo(0.055, 9);
    expect(de(expose(porte('bijoux_diamant'), ...CHEFS_D_OEUVRE))).toBe(0.1);
    // Ils ne comptent pas une seconde fois parmi les beaux meubles.
    expect(estimeDesMeubles(ouvrir(expose(base, ...CHEFS_D_OEUVRE)))).toBe(estimeDesMeubles(ouvrir(base)));
  });
  it('pas encore bâti, il ne compte pas ; bâti, il peut servir de garantie', () => {
    const t = expose(base, 'oeuf_nid');
    expect(de(avecSim(t, { faits: base.simulation!.faits! }))).toBe(0);
    expect(S.lirePrets(t)!.gages.find((g) => g.nom === 'Œuf au nid')!.valeur).toBeGreaterThan(1000);
  });
});

describe('offrir à une famille', () => {
  const v = regler(unVillage(1), { bonheur: 20, toit: 0 });
  const id = v.simulation!.familles!.familles.find((x) => x.compte)!.id;
  const compte = (e: EtatJeu): S.CompteFamille => e.simulation!.familles!.familles.find((x) => x.id === id)!.compte!;
  const sans = avecSim(v, { stocks: v.simulation!.stocks.map((s) => ({ ...s, contenu: s.genre === 'foyer' ? s.contenu : {} })) });
  it('sans rien choisir : l’anneau d’argent part quand on n’a pas ce qu’ils aiment ; jamais un bijou plus cher', () => {
    expect(refus(S.offrirCadeau(jai(sans, 'bijoux_diamant', 1), id))).toMatch(/^Il te faut /);
    const e = jai(jai(sans, 'bijoux_argent', 1), 'bijoux_diamant', 1);
    expect(S.lireFamilles(e)!.familles.find((x) => x.id === id)!.compte!.cadeau).toEqual({ quoi: 'un anneau d’argent' });
    const x = ok(S.offrirCadeau(e, id)).etat;
    expect([enTout(x, 'bijoux_argent'), enTout(x, 'bijoux_diamant')]).toEqual([0, 1]);
    expect(compte(x)).toMatchObject({ bonheur: 20 + 2 * BONHEUR.cadeau, aime: true });
    expect(compte(x).fois).toBeUndefined();
  });
  it.each(IDS_BIJOUX.map((r) => [r, FOIS_BIJOU[r]] as const))('au choix, %s compte %i fois, au cœur et au village', (r, fois) => {
    const e = jai(sans, r, 1);
    const offert = ok(S.offrirCadeau(e, id, r));
    const x = offert.etat;
    // La phrase suit la valeur du cadeau : un anneau de cuivre fait moins que deux toisons.
    expect(offert.avis).toContain(fois === 1 ? 'un petit cadeau' : fois === 2 ? 'tout à fait à leur goût' : 'jamais rien reçu d’aussi beau');
    expect(compte(x).bonheur).toBe(20 + fois * BONHEUR.cadeau);
    expect(village(x).estime).toBeGreaterThan(village(e).estime);
    expect(village(x).livre.recu - village(e).livre.recu).toBeCloseTo(coutRessource(r), 6);
    expect(S.lireFamilles(x)!.familles.find((y) => y.id === id)!.compte!.causes.find((y) => y.quoi.startsWith('Ton cadeau'))!.points).toBe(fois * BONHEUR.cadeau);
    expect(relu(x).simulation!.familles).toEqual(x.simulation!.familles);
    expect(refus(S.offrirCadeau(jai(x, r, 1), id, r))).toMatch(/dernier cadeau/);
    expect(refus(S.offrirCadeau(sans, id, r))).toMatch(/^Tu n’as pas d/);
    expect([enTout(x, r), x.simulation!.bilan.vendu[r]]).toEqual([0, 1]);
  });
});

describe('la cour', () => {
  it('sans rien choisir, l’anneau ne part qu’en dernier, après le panier de vivres, et l’on sait d’avance ce qui partira', () => {
    const e = unFoyer();
    const vide = avecSim(e, { stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: s.genre === 'foyer' ? s.contenu : {} })) });
    expect(S.lirePromis(jai(vide, 'bijoux_diamant', 1), ALIX)!.offrir.possible).toBe(false);
    const anneau = jai(vide, 'bijoux_argent', 1);
    expect(S.lirePromis(anneau, ALIX)!.offrir).toEqual({ possible: true, dit: 'un anneau d’argent' });
    const vivres = jai(anneau, 'pain', 30);
    expect(S.lirePromis(vivres, ALIX)!.offrir).toEqual({ possible: true, dit: 'un panier de vivres' });
    expect(enTout(ok(S.offrirA(vivres, ALIX)).etat, 'bijoux_argent')).toBe(1);
  });
  it('un bijou choisi plaît plus que ce qu’elle aime, selon sa sorte, et il n’en part qu’un', () => {
    const e = unFoyer();
    const b = S.lirePromis(e, ALIX)!.barre;
    for (const r of IDS_BIJOUX) {
      const avec = jai(e, r, 2);
      const x = ok(S.offrirA(avec, ALIX, r)).etat;
      expect(S.lirePromis(x, ALIX)!.barre).toBe(Math.min(100, b + COUR.bijoux[r]));
      expect([enTout(x, r), (x.simulation!.bilan.utilise[r] ?? 0)]).toEqual([1, 1]);
      expect(refus(S.offrirA(x, ALIX, r))).toMatch(/dernier cadeau/);
    }
    expect(refus(S.offrirA(e, ALIX, 'bijoux'))).toBe('Tu n’as pas d’anneau au lapis-lazuli à donner.');
    expect(S.lireBijoux(jai(e, 'bijoux_diamant', 2))).toEqual([{ ressource: 'bijoux_diamant', nom: 'un diadème au diamant', libres: 2, engages: 0, valeur: 670, bonheur: 40, cour: 26 }]);
  });
});

describe('la dot et la succession', () => {
  it('un bijou seul, ou avec des pièces ; la chronique s’en souvient', () => {
    const e = jai(uneVieilleFamille(), 'bijoux_emeraude', 1);
    const r = ok(S.doter(e, 'enfant-2', 0, 'bijoux_emeraude'));
    expect(r.avis).toMatch(/part se marier dans un autre pays, avec un collier à l’émeraude\.$/);
    expect([r.etat.simulation!.pieces, enTout(r.etat, 'bijoux_emeraude'), r.etat.simulation!.bilan.utilise.bijoux_emeraude]).toEqual([e.simulation!.pieces, 0, 1]);
    const deux = ok(S.doter(e, 'enfant-2', 50, 'bijoux_emeraude')).etat;
    expect(e.simulation!.pieces - deux.simulation!.pieces).toBe(50);
    expect(JSON.stringify(S.lireChronique(relu(deux)))).toContain('part se marier, avec 50 pièces et un collier à l’émeraude.');
    expect(refus(S.doter(e, 'enfant-2', 0, 'bijoux_diamant'))).toBe('Tu n’as pas de diadème au diamant à donner.');
  });
  it('quand un enfant prend la suite, les bijoux restent à la maison', () => {
    const e = jai(jai(uneVieilleFamille(), 'bijoux', 2), 'bijoux_diamant', 1);
    const x = ok(S.passerLaMain(ok(S.choisirHeritier(e, 'enfant-2')).etat)).etat;
    expect([enTout(x, 'bijoux'), enTout(x, 'bijoux_diamant')]).toEqual([2, 1]);
    expect(S.lireBijoux(x).map((b) => b.libres)).toEqual([2, 1]);
  });
});

describe('en garantie d’un prêt', () => {
  const pays = avecSim(auRang(jai(jai(uneVieilleFamille(), 'bijoux', 2), 'bijoux_argent', 1), 2, 8), { pieces: 100 });
  const gages = (e: EtatJeu): readonly S.VueGage[] => S.lirePrets(e)!.gages.filter((g) => g.genre === 'bijou');
  const engage = ok(S.emprunter(pays, 'suzerain', 250, ['bijou/bijoux/1'])).etat;
  it('un bijou par ligne, à sa valeur ; engagé, il ne se vend, ne s’offre et ne se donne plus', () => {
    expect(gages(pays).map((g) => [g.cle, g.nom, g.valeur])).toEqual([['bijou/bijoux_argent/1', 'Anneau d’argent', 85], ['bijou/bijoux/1', 'Anneau au lapis-lazuli', 290], ['bijou/bijoux/2', 'Anneau au lapis-lazuli', 290]]);
    expect(gages(engage).map((g) => g.cle)).toEqual(['bijou/bijoux_argent/1', 'bijou/bijoux/2']);
    expect(S.lireBijoux(engage).find((b) => b.ressource === 'bijoux')).toMatchObject({ libres: 1, engages: 1 });
    expect(S.lireCommerce(engage)?.vendre.find((o) => o.ressource === 'bijoux')?.quantite ?? 1).toBe(1);
    const tous = ok(S.emprunter(engage, 'suzerain', 250, ['bijou/bijoux/2'])).etat;
    expect(refus(S.doter(tous, 'enfant-2', 0, 'bijoux'))).toBe('Tu n’as pas d’anneau au lapis-lazuli à donner.');
    expect(S.toucheAuGage(tous, avecSim(tous, { stocks: tous.simulation!.stocks.map((s) => { const { bijoux: _b, ...reste } = s.contenu; return { ...s, contenu: reste }; }) }))).toMatch(/garantie/);
    expect(S.toucheAuGage(tous, avecSim(tous, { stocks: tous.simulation!.stocks.map((s) => { const { bijoux_argent: _b, ...reste } = s.contenu; return { ...s, contenu: reste }; }) }))).toBeNull();
    expect(relu(tous).simulation!.prets).toEqual(tous.simulation!.prets);
  });
  it('dette non rendue : il prend ce bijou-là, rend la différence, et ne touche pas à celui d’un autre prêt', () => {
    let e = S.avancer(engage, 24 * 3 + 1);
    expect(e.simulation!.prets!.liste).toHaveLength(1);
    e = ok(S.emprunter(e, 'suzerain', 100, ['bijou/bijoux/2'])).etat;
    e = avecSim(e, { pieces: 0, prets: { ...e.simulation!.prets!, liste: e.simulation!.prets!.liste.map((p) => ({ ...p, fin: e.simulation!.pas })) } });
    const x = S.avancer(e, 24);
    expect(x.simulation!.prets!.dit!.quoi).toMatch(/a pris ta garantie, un anneau au lapis-lazuli, et te rend \d+ pièces?\.$/);
    expect(enTout(x, 'bijoux')).toBe(1);
    expect(x.simulation!.bilan.vendu.bijoux).toBe(1);
    expect(x.simulation!.prets!.demandes.length + x.simulation!.prets!.liste.length).toBe(1);
    expect(S.lireBijoux(x).find((b) => b.ressource === 'bijoux')).toMatchObject({ libres: 0, engages: 1 });
  });
  describe('où qu’elle soit', () => {
    const accorde = S.avancer(engage, 24 * 3 + 1);
    const echu = (e: EtatJeu): EtatJeu => avecSim(e, { pieces: 0, prets: { ...e.simulation!.prets!, liste: e.simulation!.prets!.liste.map((p) => ({ ...p, fin: e.simulation!.pas })) } });
    const sansBijou = (e: EtatJeu): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => { const { bijoux: _b, ...contenu } = s.contenu; return { ...s, contenu }; }), personnes: e.simulation!.personnes.map((p) => { const { bijoux: _b, ...porte } = p.porte; return { ...p, porte }; }) });
    /** La minute de la saisie : `avant` change le pays juste avant elle. */
    const saisie = (depart: EtatJeu, avant: (e: EtatJeu) => EtatJeu): { a: EtatJeu; b: EtatJeu } => {
      let e = echu(depart);
      for (const pas of [1, 1 / 60]) for (let n = 0; n < 60; n++) { const x = S.avancer(e, pas); if (!x.simulation!.prets!.liste.length) break; e = x; }
      const a = avant(e);
      const b = S.avancer(a, 1 / 60);
      expect([a.simulation!.prets!.liste.length, b.simulation!.prets!.liste.length]).toEqual([1, 0]);
      return { a, b };
    };
    it('portée par quelqu’un, elle est prise d’abord, à sa valeur, et rien d’autre avec', () => {
      const { a, b } = saisie(accorde, (e) => { const x = sansBijou(e); return avecSim(x, { personnes: x.simulation!.personnes.map((p, i) => (i === 1 ? { ...p, porte: { ...p.porte, bijoux: 1 } } : p)) }); });
      expect([enTout(a, 'bijoux'), enTout(b, 'bijoux')]).toEqual([1, 0]);
      expect(b.simulation!.prets!.dit!.quoi).toMatch(/a pris ta garantie, un anneau au lapis-lazuli, et te rend \d+ pièces?\.$/);
      const vendu = (e: EtatJeu): object => ({ ...e.simulation!.bilan.vendu });
      expect(vendu(b)).toEqual({ ...vendu(a), bijoux: 1 });
    });
    it('disparue pour de bon, le message ne dit que ce qui a été pris', () => {
      const { b } = saisie(accorde, sansBijou);
      expect(b.simulation!.bilan.vendu.bijoux).toBeUndefined();
      expect(b.simulation!.prets!.dit!.quoi).toMatch(/n’a pas trouvé ta garantie et (a pris à la place |n’a rien pris)/);
      expect(b.simulation!.prets!.dit!.quoi).not.toMatch(/a pris ta garantie|anneau au lapis/);
    });
  });
  it('une garantie illisible est laissée, sans erreur', () => {
    expect(['bijoux/1', 'bijoux_diamant/12'].map(sorteDuGage)).toEqual(['bijoux', 'bijoux_diamant']);
    expect(['bijoux', 'bijoux/0', 'or/1', 'bijoux/1/2', '', 'toString/1'].map(sorteDuGage)).toEqual([null, null, null, null, null, null]);
  });
});

describe('la vente', () => {
  const quandIlVient = (e: EtatJeu): EtatJeu => { for (let h = 0; h < 24 * 14 && e.simulation!.personnes.find((p) => p.etal)?.etal?.etape !== 'tenir'; h++) e = S.avancer(e, 1); return e; };
  it('la marchandise la plus chère pour son poids ; il ajoute de quoi en payer un, une fois, et seulement quand on le vend', () => {
    for (const r of IDS_BIJOUX) expect(S.ilAchete(r)).toBe(true);
    const visites = ok(S.activerVisiteurs(base)).etat;
    expect(S.lireCommerce(visites)!.bourse).toBe(MARCHAND.bourse);
    const e = quandIlVient(parTerre(visites, 'bijoux_diamant', 2));
    const p = e.simulation!.personnes.find((x) => x.etal)!;
    const prix = Math.floor(coutRessource('bijoux_diamant') * MARCHAND.achat);
    // Posséder sans vendre ne lui donne rien de plus : sa bourse est celle d'une partie sans bijou.
    expect(p.etal!.bourse).toBe(MARCHAND.bourse);
    expect(S.lireCommerce(parTerre(visites, 'bijoux_diamant', 2))!.bourse).toBe(MARCHAND.bourse);
    const la = avecSim(e, { personnes: e.simulation!.personnes.map((x, i) => (i ? x : { ...x, x: p.x + 1, y: p.y + 1 })) });
    expect(refus(S.echanger(la, { bijoux_diamant: 2 }, {}))).toBe(`Il n’a que ${MARCHAND.bourse + prix} pièces pour cela.`);
    // Autre chose ne profite pas de ce qu'il garde pour un bijou.
    expect(refus(S.echanger(avecSim(la, { stocks: la.simulation!.stocks.map((s) => (s.contenu.bijoux_diamant ? { ...s, contenu: { ...s.contenu, planches: 400 } } : s)) }), { planches: 400 }, {}))).toMatch(/^Il n’a que 120 pièces dans sa bourse/);
    // Un petit anneau vendu avant ne l'empêche pas : sa bourse y suffisait.
    expect([S.peutPayer(96, { bijoux_diamant: 1 }, { bijoux_anneau_cuivre: 1 }), S.peutPayer(96, { bijoux_diamant: 1 }, { bijoux_couronne: 1 }), S.peutPayer(120, { planches: 9 })]).toEqual([96 + prix, 96, 120]);
    // Ni cinq bûches vendues avant (7 pièces) : le bijou se paie à part.
    const buches = avecSim(la, { stocks: la.simulation!.stocks.map((s) => (s.contenu.bijoux_diamant ? { ...s, contenu: { ...s.contenu, bois: 5 } } : s)) });
    const apres = ok(S.echanger(buches, { bois: 5 }, {})).etat;
    expect(apres.simulation!.personnes.find((q) => q.etal)!.etal!.bourse).toBeLessThan(MARCHAND.bourse);
    expect(ok(S.echanger(apres, { bijoux_diamant: 1 }, {})).etat.simulation!.pieces - apres.simulation!.pieces).toBe(prix);
    ok(S.echanger(buches, { bois: 5, bijoux_diamant: 1 }, {}));
    const x = ok(S.echanger(la, { bijoux_diamant: 1 }, {})).etat;
    expect(x.simulation!.pieces - la.simulation!.pieces).toBe(prix);
    // Le second attendra le passage suivant.
    expect(x.simulation!.personnes.find((q) => q.etal)!.etal!.bourse).toBe(MARCHAND.bourse);
    expect(refus(S.echanger(x, { bijoux_diamant: 1 }, {}))).toBe('Il n’a que 120 pièces dans sa bourse.');
    expect(quandIlVient(visites).simulation!.personnes.find((q) => q.etal)!.etal!.bourse).toBe(MARCHAND.bourse);
  });
});
