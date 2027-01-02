import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { type P, auJour, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { comparer, ecarts, tenter } from './comptes';
import { brancher, ok } from './joueur';

/**
 * ESSAI PERMANENT, suite de `conservation.test.ts` : les productions du chapitre 6. Dans des parties au hasard, à graine fixe, le compte de chaque ressource est chaque jour
 * celui de la veille, à ce que les règles produisent et consomment près. Un scénario par production : on lance, on renonce, on porte, on démonte en route.
 */
brancher();
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const bilan = (e: EtatJeu, quoi: 'recolte' | 'fabrique' | 'utilise' | 'brule' | 'mange', r: IdRessource): number => e.simulation!.bilan[quoi][r] ?? 0;
function jouer(e: EtatJeu, a: Alea, nom: string, graine: number, jours: number, geste: (e: EtatJeu, a: Alea, jour: number) => EtatJeu): EtatJeu {
  let compte = ecarts(e);
  for (let jour = 1; jour <= jours; jour++) {
    for (let k = 0; k < 4; k++) e = S.avancer(geste(e, a, jour), a.entre(2, 9));
    compte = comparer(compte, e, `${nom}, graine ${graine}, jour ${jour}`);
  }
  return e;
}
/** Le domaine vidé, avec ces ateliers dehors et ces gens, logés pour de bon. */
function lieu(jour: number, dehors: readonly string[], gens: readonly Parameters<typeof engagerA>[1][]): EtatJeu {
  let e = sansSouci(vider(auJour(D.e, jour, 7)));
  dehors.forEach((type, i) => { e = ok(M.poserExterieur(e, { type, point: p(30 + i * 8, 20) })).etat; });
  e = donner(batiTout(e), 'outils', 6, p(10, 13));
  gens.forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
  return avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
}
/** Ce que fait un joueur qui change d'avis devant ses ateliers : lancer, enchaîner, s'en occuper, renoncer, arrêter, porter ailleurs, démonter. */
function gestes(e: EtatJeu, a: Alea, recettes: readonly string[]): EtatJeu {
  const fours = S.lireFours(e)!.fours;
  if (!fours.length) return e;
  const f = a.choix(fours);
  switch (a.entier(0, 7)) {
    case 0: case 1: return tenter(e, S.lancerFournee(e, { objetId: f.objetId, recette: a.choix(recettes), encore: a.entier(0, 2) }));
    case 2: return f.fournee ? tenter(e, S.menerFournee(e, f.fournee.id)) : e;
    case 3: return f.fournee && a.chance(0.6) ? tenter(e, S.annulerFournee(e, f.fournee.id)) : e;
    case 4: return tenter(e, S.reglerAtelier(e, f.objetId, a.chance(0.7)));
    case 5: return fours.length > 1 && a.chance(0.3) ? tenter(e, M.supprimerExterieur(e, f.objetId)) : e;
    default: {
      const tas = e.simulation!.stocks.filter((s) => s.genre !== 'foyer' && Object.keys(s.contenu).length);
      if (!tas.length) return e;
      const s = a.choix(tas);
      return tenter(e, S.ordonner(e, a.choix(e.simulation!.personnes).id, { genre: 'porter', ressource: a.choix(Object.keys(s.contenu)) as IdRessource, de: s.id }, { file: a.chance(0.5) }));
    }
  }
}

describe('rien ne se crée ni ne disparaît : les productions du chapitre 6', () => {
  it.each([1, 2, 3, 4])('le verre et les bouteilles : sable, charbon des deux sortes, fournées lancées, laissées, abandonnées (graine %i)', (graine) => {
    const a = creerAlea(1100 + graine);
    let e = lieu(a.entier(20, 200), ['four_verrier', 'four_verrier', 'aire_depot'], ['verrier', 'transporteur']);
    e = epandre(e, 'sable', a.entier(40, 80), p(16, 16), 20);
    e = epandre(epandre(e, 'charbon', a.entier(10, 30), p(16, 25), 10), 'charbon_bois', a.entier(10, 40), p(16, 29), 10);
    for (const r of ['verre', 'bouteilles'] as const) if (a.chance(0.6)) e = tenter(e, S.reglerEntrepot(e, `objet/${e.exterieurs.at(-1)!.id}`, r, a.entier(4, 24)));
    e = jouer(e, a, 'verre', graine, 14, (x, h) => gestes(x, h, ['verre', 'bouteilles']));
    expect(bilan(e, 'fabrique', 'verre') + bilan(e, 'fabrique', 'bouteilles')).toBeGreaterThan(0);
    expect(bilan(e, 'utilise', 'sable')).toBeGreaterThan(0);
    expect(bilan(e, 'brule', 'charbon') + bilan(e, 'brule', 'charbon_bois')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3, 4])('presser et mettre en bouteilles à la fois : raisin, vin, bouteilles vides et pleines, lancés, commandés, gardés, abandonnés, démontés (graine %i)', (graine) => {
    const a = creerAlea(1500 + graine);
    let e = lieu(a.entier(20, 200), ['pressoir', 'pressoir', 'aire_depot'], ['vigneron', 'transporteur']);
    for (const [i, type] of (['tonneau', 'casier_vin'] as const).entries()) e = ok(M.poserMeuble(e, { type, point: p(5 + 2.5 * i, 7.5), angle: 0 })).etat;
    e = epandre(epandre(epandre(batiTout(e), 'raisin', a.entier(20, 50), p(16, 16), 20), 'bouteilles', a.entier(8, 30), p(16, 25), 10), 'vin', a.entier(2, 6), p(16, 29), 2);
    const casier = S.lireEntrepots(e).find((l) => l.cle !== undefined && S.lireEntrepot(e, l.cle)?.autres.some((x) => x.ressource === 'vin_bouteille'));
    if (casier && a.chance(0.5)) e = tenter(e, S.reglerEntrepot(e, casier.cle, 'vin_bouteille', a.entier(2, 12)));
    e = jouer(e, a, 'vin en bouteilles', graine, 16, (x, h) => {
      const f = S.lireFours(x)!.fours;
      return f.length && h.chance(0.3) ? tenter(x, S.commanderOuvrage(x, { objetId: h.choix(f).objetId, recette: h.choix(['vin', 'vin_bouteille', 'vin_bouteille']), combien: h.entier(1, 3) })) : gestes(x, h, ['vin', 'vin_bouteille']);
    });
    expect(bilan(e, 'fabrique', 'vin_bouteille')).toBeGreaterThan(0);
    // Un tonnelet et quatre vides à chaque fois.
    expect(bilan(e, 'utilise', 'bouteilles')).toBeCloseTo(4 * bilan(e, 'utilise', 'vin'), 6);
    expect(bilan(e, 'fabrique', 'vin_bouteille')).toBeLessThanOrEqual(bilan(e, 'utilise', 'bouteilles'));
  });

  it.each([1, 2, 3, 4])('les serres : semer, chauffer ou non, récolter, renoncer, en toute saison (graine %i)', (graine) => {
    const a = creerAlea(1200 + graine);
    // Du plein été au plein hiver.
    let e = lieu(a.choix([20, 40, 44, 70, 90]), ['petite_serre', 'grande_serre', 'aire_depot'], ['jardinier', 'transporteur']);
    e = epandre(epandre(e, 'graines_plants', 60, p(16, 16), 15), 'charbon', a.entier(10, 30), p(16, 25), 10);
    if (a.chance(0.6)) e = tenter(e, S.reglerEntrepot(e, `objet/${e.exterieurs.at(-1)!.id}`, 'legumes_serre', a.entier(6, 24)));
    e = jouer(e, a, 'serres', graine, 24, (x, h) => gestes(x, h, ['serre_legumes', 'serre_legumes_feu', 'serre_herbes', 'grande_legumes', 'grande_legumes_feu', 'grande_herbes']));
    expect(bilan(e, 'fabrique', 'legumes_serre') + bilan(e, 'fabrique', 'legumes')).toBeGreaterThan(0);
    expect(bilan(e, 'utilise', 'graines_plants')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3])('planter la vigne : rangs tracés, arrachés en plein chantier ou une fois en terre, puis rendus comme par Refaire (graine %i)', (graine) => {
    const a = creerAlea(1400 + graine);
    let e = lieu(a.entier(20, 60), [], ['jardinier', 'transporteur']);
    e = epandre(epandre(e, 'graines_plants', 120, p(16, 16), 30), 'bois', 60, p(16, 25), 20);
    let retires: EtatJeu['traces'][number][] = [];
    const rangs = (x: EtatJeu) => x.traces.filter((t) => t.type === 'rang_vigne');
    e = jouer(e, a, 'planter la vigne', graine, 14, (x, h) => {
      const [t] = rangs(x);
      if (t && h.chance(0.3)) { retires = [t]; return ok(M.supprimerTrace(x, t.id)).etat; }
      // Aussitôt, il est encore en terre ; plus tard, il se replante et se paie.
      if (retires.length && h.chance(0.5)) { const y = { ...x, traces: [...x.traces, ...retires.filter((r) => !x.traces.some((q) => q.id === r.id))] }; retires = []; return y; }
      const y = 24 + 2 * h.entier(0, 4);
      return h.chance(0.6) ? tenter(x, M.creerTraceObjet(x, { type: 'rang_vigne', points: [p(20, y), p(h.entier(24, 38), y)] })) : x;
    });
    expect(bilan(e, 'utilise', 'graines_plants')).toBeGreaterThan(0);
    expect(bilan(e, 'utilise', 'graines_plants')).toBeCloseTo(2 * (bilan(e, 'utilise', 'bois') - 2 * bilan(e, 'fabrique', 'outils')), 5);
  });

  it.each([1, 2])('le riz : semé, moissonné, porté, rangé, mangé, et ses champs coupés en route (graine %i)', (graine) => {
    const a = creerAlea(1300 + graine);
    let e = lieu(16, ['aire_depot'], ['paysan', 'transporteur', 'cuisinier']);
    // Ils ont faim pour de bon : le riz part aussi dans les assiettes.
    e = avecSim(e, { triche: undefined });
    e = ok(M.poserMeuble(e, { type: 'foyer', point: p(9, 7.5), angle: 0 })).etat;
    e = epandre(epandre(batiTout(e), 'bois', 40, p(16, 16), 20), 'graines_plants', 20, p(16, 19), 10);
    e = epandre(epandre(e, 'riz', 6, p(20, 16), 6), 'legumes', 6, p(22, 16), 6);
    const rect = (x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h }, (_, i) => p(x + (i % l), y + Math.floor(i / l)));
    e = ok(S.creerChamp(e, rect(18, 26, 8, 6), 'riz')).etat;
    e = avecSim(e, { parcelles: e.simulation!.parcelles.map((x) => ({ ...x, phase: 'mure' as const, croissance: 1, soin: 1 })) });
    e = jouer(e, a, 'riz', graine, 10, (x, h) => {
      if (h.chance(0.2)) return tenter(x, S.creerChamp(x, rect(h.entier(28, 40), 26, 3, 4), 'riz'));
      if (h.chance(0.15) && x.simulation!.parcelles.length > 1) return tenter(x, S.supprimerChamp(x, h.choix(x.simulation!.parcelles).id));
      const tas = x.simulation!.stocks.filter((s) => (s.contenu.riz ?? 0) > 0);
      return tas.length ? tenter(x, S.ordonner(x, h.choix(x.simulation!.personnes).id, { genre: 'porter', ressource: 'riz', de: h.choix(tas).id }, { file: h.chance(0.5) })) : x;
    });
    expect(bilan(e, 'recolte', 'riz')).toBeGreaterThan(6);
    expect(bilan(e, 'mange', 'riz')).toBeGreaterThan(0);
  });
});
