import { describe, expect, it } from 'vitest';
import { entreesDe, listerCatalogue } from '../../src/catalogue';
import { listerRessources } from '../../src/catalogue/ressources';
import { METIERS } from '../../src/donnees/metiers';
import { COMMANDES_MAX, MAITRE, VEINES_LEGENDE } from '../../src/simulation/donnees/legendes';
import { FINITIONS_LEGENDE, FONTES, IDS_LEGENDE, METAUX_LEGENDE, NOMS_LEGENDE, OUTILS_LEGENDE, PRESTIGE } from '../../src/donnees/legendes';
import { PAR_PROFONDEUR } from '../../src/simulation/donnees/montagne';
import { MEUBLES } from '../../src/donnees/meubles';
import { RESSOURCES, type IdRessource } from '../../src/donnees/ressources';
import { coutMeuble, coutRecette, coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { estRoche, extrait, gisementsDe, morceauxDuProjet, profondeursDe, veinesLegende } from '../../src/simulation/roche';
import { recetteFinition } from '../../src/simulation/legendes';
import { avec, brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
const NOMS = /mithril|runite|soufflets/i;
const riche = (e: EtatJeu, c: Partial<Record<IdRessource, number>>): EtatJeu => {
  const s = e.simulation!;
  const plus = (a: object): Record<string, number> => Object.entries(c).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: plus(s.stocks[0]!.contenu) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: plus(s.bilan.depart) } } };
};
const metier = (e: EtatJeu, m: Record<string, number>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, ...m } })) } });
const relue = (e: EtatJeu): EtatJeu => ok(S.placerJoueur(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat)).etat;
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 60): EtatJeu => {
  for (let i = 0; i < max * 8 && !fini(e); i++) e = S.avancer(e, 3);
  expect(fini(e)).toBe(true);
  return e;
};
const allume = (graine = 1): EtatJeu => ok(S.activerLegendes(ok(S.activerMontagne(avec(graine).e)).etat)).etat;

describe('éteint, rien n’en paraît', () => {
  it('ni ressource, ni catalogue', () => {
    for (const l of [Object.keys(RESSOURCES), Object.values(RESSOURCES).map((r) => r.nom), Object.entries(RESSOURCES).map(([, r]) => r.unite), [...listerCatalogue().sections.flatMap(entreesDe), ...listerRessources().flatMap((g) => g.entrees)].map((x) => x.nom)]) for (const t of l) expect(t).not.toMatch(NOMS);
    expect(JSON.stringify(RESSOURCES)).not.toMatch(NOMS);
  });
  it('ni gisement, ni phrase, ni changement dans le jeu', () => {
    const e0 = ok(S.activerMontagne(avec().e)).etat;
    const c = M.carteDe(e0)!;
    expect(gisementsDe(e0)).toBe(c.gisements);
    expect(S.legendes(e0)).toBeNull();
    expect(S.offresFinition(e0, 'x')).toEqual([]);
    for (const r of [S.batirFourLegende(e0, c.depart), S.commanderLegende(e0, { genre: 'fondre', metal: 'mithril' }), S.annulerCommandeLegende(e0, 'x')]) expect(refus(r)).not.toMatch(NOMS);
    const e = S.avancer(e0, 30);
    expect(e.simulation!.legendes).toBeUndefined();
    for (const x of [e, S.alertes(e), S.inventaire(e), S.filons(e), S.stocks(e), S.actionsRoche(e, c.depart)]) expect(JSON.stringify(x)).not.toMatch(NOMS);
    // Dans la veine même, rien que de la roche ordinaire.
    for (const v of veinesLegende(c)) {
      const p = { x: Math.floor(v.x), y: Math.floor(v.y) };
      expect(JSON.stringify(extrait(e0, 'galerie', p))).not.toMatch(NOMS);
      expect(morceauxDuProjet(e0, { id: 'essai', forme: 'galerie', cases: [p] })[0]!.niveau).toBeLessThan(MAITRE.niveau);
    }
  }, 60_000);
});

describe('allumé : les veines', () => {
  it('il faut d’abord la montagne ; un pays déjà commencé les reçoit, toujours les mêmes, au plus profond', () => {
    refus(S.activerLegendes(avec().e));
    for (const graine of [1, 3, 5]) {
      const e = allume(graine);
      const c = M.carteDe(e)!;
      const l = veinesLegende(c);
      expect(gisementsDe(e)).toEqual([...c.gisements, ...l]);
      expect(gisementsDe(relue(e))).toEqual(gisementsDe(e));
      expect(new Set(l.map((g) => g.ressource))).toEqual(new Set(['minerai_mithril', 'minerai_runite']));
      expect(l.length).toBeLessThan(6);
      for (const g of l) {
        const [x, y] = [Math.floor(g.x), Math.floor(g.y)];
        expect(estRoche(e, x, y)).toBe(true);
        const v = VEINES_LEGENDE[g.ressource === 'minerai_mithril' ? 'mithril' : 'runite'];
        expect(profondeursDe(c)[y * c.cote + x]).toBeGreaterThanOrEqual(v.de);
        expect(profondeursDe(c)[y * c.cote + x]).toBeLessThanOrEqual(v.a);
        const m = morceauxDuProjet(e, { id: `essai-${x}`, forme: 'galerie', cases: [{ x, y }] })[0]!;
        expect(m).toMatchObject({ metier: 'mineur', niveau: MAITRE.niveau });
        // Une veine donne de quoi fondre un lingot ou deux, pas une montagne de métal.
        let blocs = 0;
        for (let j = y - 4; j <= y + 4; j++) for (let i = x - 4; i <= x + 4; i++) blocs += extrait(e, 'galerie', { x: i, y: j })[g.ressource as 'minerai_mithril'] ?? 0;
        expect(blocs).toBeGreaterThan(0);
        expect(blocs).toBeLessThan(20);
      }
    }
    // Rien d'ordinaire n'est plus profond que la première veine de légende n'est rare.
    expect(Math.max(...PAR_PROFONDEUR.map((p) => p.de))).toBeLessThan(VEINES_LEGENDE.runite.a);
  }, 60_000);

  it('seul un maître mineur les reconnaît en sondant', () => {
    const e = allume();
    const c = M.carteDe(e)!;
    const vrais = c.gisements;
    const o = { x: c.depart.x + 20, y: c.depart.y + 20 };
    let pied = { x: 0, y: 0 };
    let d = Infinity;
    for (let y = 9; y < c.cote - 9; y++) for (let x = 9; x < c.cote - 9; x++) if (profondeursDe(c)[y * c.cote + x] === 3 && Math.hypot(x - o.x, y - o.y) < d) [pied, d] = [{ x: x + 0.5, y: y + 0.5 }, Math.hypot(x - o.x, y - o.y)];
    const plein = { ...e.carte!.decouvert, lignes: e.carte!.decouvert.lignes.map(() => [0, e.carte!.decouvert.largeur]) };
    // Une veine près du pied, pour l'essai.
    const pres = riche({ ...e, carte: { ...e.carte!, decouvert: plein } }, { pain: 60, outils: 3 });
    try {
      (c as { gisements: unknown }).gisements = [{ ressource: 'minerai_mithril', x: pied.x, y: pied.y, rayon: 3, richesse: 0.8 }];
      const sonder = (x: EtatJeu): EtatJeu => { let r = ok(S.ordonner(x, S.ID_JOUEUR, { genre: 'prospecter', point: pied })).etat; for (let i = 0; i < 60 && r.simulation!.taches.length; i++) r = S.avancer(r, 3); return r; };
      expect(S.filons(sonder(metier(pres, { mineur: 1.05 })))).toEqual([]);
      const f = S.filons(sonder(metier(pres, { mineur: 1.3 })));
      expect(f.map((x) => x.ressource)).toEqual(['minerai_mithril']);
      expect(f[0]!.raison).toBeUndefined();
    } finally { (c as { gisements: unknown }).gisements = vrais; }
  }, 60_000);
});

describe('allumé : le four et l’ouvrage', () => {
  it('four, lingot, outil, objet et ferrures : tout se compte, et se relit', () => {
    let e = allume();
    const p = e.simulation!.personnes[0]!;
    const fait = (x: EtatJeu): EtatJeu => jusqua(x, (y) => !y.simulation!.legendes!.commandes.length);
    expect(refus(S.commanderLegende(e, { genre: 'fondre', metal: 'mithril' }))).toMatch(/four/);
    e = ok(S.batirFourLegende(e, p)).etat;
    refus(S.batirFourLegende(e, p));
    e = riche(e, { pain: 900, bois: 60, outils: 3 });
    expect(S.legendes(e)!.raison).toBe('Il faut un maître forgeron.');
    e = metier(e, { forgeron: 1.05 });
    expect(S.legendes(e)!.raison).toBe('Il faut un maître forgeron.');
    e = metier(e, { forgeron: 1.3 });
    expect(S.legendes(e)!.raison).toMatch(/^Il manque .*grès/);
    e = fait(riche(e, { gres: 40, briques: 60, chaux: 10, acier: 6, cuir: 4 }));
    expect(S.legendes(e)!.four).toMatchObject({ fini: true });

    e = riche(e, { minerai_mithril: 6, minerai_runite: 4, charbon: 40 });
    e = ok(S.commanderLegende(e, { genre: 'fondre', metal: 'mithril' })).etat;
    e = ok(S.commanderLegende(e, { genre: 'fondre', metal: 'mithril' })).etat;
    const id = e.simulation!.legendes!.commandes[1]!.id;
    expect(ok(S.annulerCommandeLegende(e, id)).etat.simulation!.legendes!.commandes).toHaveLength(1);
    const debut = jusqua(e, (x) => x.simulation!.legendes!.commandes[0]!.fait > 0, 3);
    refus(S.annulerCommandeLegende(debut, debut.simulation!.legendes!.commandes[0]!.id));
    expect(relue(debut).simulation!.legendes).toEqual(debut.simulation!.legendes);
    e = fait(e);
    expect(e.simulation!.bilan.fabrique.mithril).toBe(2);
    e = fait(ok(S.commanderLegende(e, { genre: 'outil', metal: 'mithril' })).etat);
    expect(S.legendes(e)!.outils[0]).toMatchObject({ nombre: 1 });
    e = fait(ok(S.commanderLegende(riche(e, { or: 1 }), { genre: 'objet', objet: 'coupe_mithril' })).etat);
    expect(S.legendes(e)!.objets).toEqual([{ id: 'coupe_mithril', nom: PRESTIGE.coupe_mithril!.nom, nombre: 1 }]);
    // Un outil de légende sert, et ne s'use presque pas.
    expect(e.simulation!.legendes!.outils.mithril.usure).toBeGreaterThan(0);
    verifierComptes(e);
    expect(relue(e).simulation!.legendes).toEqual(e.simulation!.legendes);
    for (let i = e.simulation!.legendes!.commandes.length; i < COMMANDES_MAX; i++) e = ok(S.commanderLegende(e, { genre: 'fondre', metal: 'runite' })).etat;
    refus(S.commanderLegende(e, { genre: 'fondre', metal: 'runite' }));
  }, 120_000);
  it('seuls les meubles les plus riches portent leurs ferrures', () => {
    const e = allume();
    const pose = (type: string) => ({ id: type, type, modele: 0, graine: 1, maisonId: null, x: 0, y: 0, angle: 0 });
    const avecMeubles = { ...e, meubles: ['coffre', 'armoire_forte', 'trone'].map(pose) } as EtatJeu;
    expect(['coffre', 'armoire_forte', 'trone'].map((t) => S.offresFinition(avecMeubles, t).length)).toEqual([0, 1, 2]);
    expect(recetteFinition('trone', 'runite').materiaux).toEqual({ runite: 2, or: 2 });
  });
});

describe('l’équilibre', () => {
  it('deux paliers au-dessus de l’or, un luxe de fin de partie', () => {
    expect(METAUX_LEGENDE.map((m) => RESSOURCES[m].niveau)).toEqual([8, 9]);
    expect(RESSOURCES.or.niveau).toBe(7);
    expect(coutRessource('mithril')).toBeGreaterThan(coutRessource('diamant'));
    expect(coutRessource('runite')).toBeGreaterThan(1.5 * coutRessource('mithril'));
    for (const id of IDS_LEGENDE) expect(RESSOURCES[id].nom).toMatch(new RegExp(Object.values(NOMS_LEGENDE).join('|'), 'i'));
    for (const [id, o] of Object.entries(PRESTIGE)) {
      const prix = coutRecette(o.recette).total;
      expect(prix, id).toBeGreaterThan(500);
      expect(prix, id).toBeLessThan(2 * coutMeuble('baldaquin_dore').total);
      expect(Math.max(...Object.keys(o.recette.materiaux).map((r) => RESSOURCES[r as IdRessource].niveau)), id).toBeLessThanOrEqual(o.niveau);
      expect(Object.keys(o.recette.materiaux).some((r) => r === 'mithril' || r === 'runite'), id).toBe(true);
    }
    for (const m of METAUX_LEGENDE) {
      expect(METIERS[FONTES[m].metier]).toBeDefined();
      expect(OUTILS_LEGENDE[m].duree).toBeGreaterThanOrEqual(20);
      // Un peu plus vite, jamais un prodige.
      expect(Math.max(OUTILS_LEGENDE[m].roche, OUTILS_LEGENDE[m].ailleurs)).toBeLessThanOrEqual(1.25);
      for (const f of Object.values(MEUBLES).filter((x) => x.categorie !== 'decor' && x.niveau >= FINITIONS_LEGENDE[m].niveau)) expect(coutRecette(recetteFinition(f.id, m)).total, f.id).toBeLessThan(coutMeuble(f.id).total);
    }
  });
});
