import { describe, expect, it } from 'vitest';
import { PALIERS } from '../../src/donnees/cases';
import { METIERS } from '../../src/donnees/metiers';
import { MOBILIER } from '../../src/donnees/mobilier';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { type P, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { casesLibres, donnerCase, partsDeCases, retirerCase } from '../../src/jeu/interface/entrepots';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { Vie } from '../../src/jeu/moteur/vie';
import * as M from '../../src/modele';
import { creerExterieur } from '../../src/rendu/exterieur';
import * as S from '../../src/simulation';
import { contenanceCases, placeCases, repartirCases } from '../../src/simulation/cases';
import { dureeDe } from '../../src/simulation/rangement';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les rangements à cases : l'aire de dépôt (demande du créateur). */
brancher();
S.lecturesSeveres(true);
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const placer = (e: EtatJeu, q: Partial<S.Personne>): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((x) => (x.statut === 'joueur' ? { ...x, ...q } : x)) });
/** Le domaine sans ses rangements, une aire bâtie, et le joueur à côté, à huit heures. */
function avecAire(autres = false): { e: EtatJeu; id: string; cle: string } {
  let e: EtatJeu = autres ? D.e : { ...D.e, exterieurs: D.e.exterieurs.filter((x) => ![...D.buchers, D.grenier].includes(x.id) && x.type !== 'tas_pierres'), meubles: D.e.meubles.filter((x) => x.id !== D.caisse) };
  e = batiTout(ok(M.poserExterieur(e, { type: 'aire_depot', point: p(30, 12) })).etat);
  e = placer(sansSouci(vider({ ...e, horloge: { ...e.horloge, heure: 8, vitesse: 1 } })), { autonome: true, ...p(26, 17), chemin: [], activite: { genre: 'oisif', etape: 'faire' } });
  const id = e.exterieurs.at(-1)!.id;
  return { e, id, cle: `objet/${id}` };
}
const garde = (e: EtatJeu, id: string): Partial<Record<IdRessource, number>> => e.simulation!.stocks.find((s) => s.objetId === id)!.contenu;
const mettre = (e: EtatJeu, id: string, contenu: Partial<Record<IdRessource, number>>): EtatJeu => {
  const { bilan } = e.simulation!;
  const recolte: Partial<Record<IdRessource, number>> = { ...bilan.recolte };
  for (const [r, q] of Object.entries(contenu) as [IdRessource, number][]) recolte[r] = (recolte[r] ?? 0) + q;
  return avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === id ? { ...s, contenu } : s)), bilan: { ...bilan, recolte } });
};
const parTerre = (e: EtatJeu, r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'sol' ? s.contenu[r] ?? 0 : 0), 0);
const regler = (e: EtatJeu, id: string, choix: readonly (IdRessource | null)[]): EtatJeu => choix.reduce<EtatJeu>((x, r, i) => ok(S.reglerCase(x, id, i, r)).etat, e);

describe('le compte des cases', () => {
  it('une sorte par case : les siennes d’abord, puis les libres', () => {
    const { cases, reste } = repartirCases({ bois: 30, pierre: 5 }, ['bois', null, null], 20);
    expect(cases.map((c) => [c.ressource, c.quantite])).toEqual([['bois', 20], ['bois', 10], ['pierre', 5]]);
    expect(reste).toEqual({});
    expect(placeCases({ bois: 30, pierre: 5 }, ['bois', null, null], 20, 'bois')).toBe(10);
    expect(placeCases({ bois: 30, pierre: 5 }, ['bois', null, null], 20, 'pierre')).toBe(15);
    expect(placeCases({ bois: 30, pierre: 5 }, ['bois', null, null], 20, 'paille')).toBe(0);
    expect(contenanceCases(['bois', null, null], 20, 'paille')).toBe(40);
    expect(repartirCases({ bois: 30 }, ['paille', 'bois'], 20).reste).toEqual({ bois: 10 });
  });
});

describe('l’aire de dépôt', () => {
  it('se bâtit dès le début, seul et sans métier, avec trente bûches et six planches', () => {
    let e = ok(M.poserExterieur(epandre(epandre(placer(sansSouci(D.e), { autonome: true, metiers: {}, ...p(26, 17) }), 'bois', 40, p(24, 20)), 'planches', 8, p(24, 24)), { type: 'aire_depot', point: p(30, 12) })).etat;
    const id = e.exterieurs.at(-1)!.id;
    e = S.avancer({ ...e, horloge: { ...e.horloge, vitesse: 1 } }, 1 / 60);
    expect(S.devisChantier(e, id)!.materiaux.map((l) => [l.ressource, l.reste])).toEqual([['bois', 30], ['planches', 6]]);
    for (let h = 0; h < 60 && !S.lireCases(e, id); h++) e = S.avancer(e, 1);
    expect(S.lireCases(e, id)).toMatchObject({ nom: 'Aire de dépôt', par: 40 });
    expect(S.lireCases(e, id)!.cases).toHaveLength(10);
    // Payée au prix d'aujourd'hui : l'améliorer en reprend la moitié.
    expect(S.lireAmelioration(e, id)!.materiaux).toEqual({ bois: 3, planches: 11, paille: 8 });
  });
  it('une aire d’avant le nouveau prix ne redemande rien, bâtie ou en chantier, et ne rend que ce qu’elle a coûté', () => {
    const sans = (e: EtatJeu): EtatJeu => avecSim(e, { chantiers: e.simulation!.chantiers.map(({ tarif: _t, ...c }) => c), faits: e.simulation!.faits!.map(({ tarif: _t, ...f }) => f) });
    let e = ok(M.poserExterieur(epandre(placer(sansSouci(D.e), { autonome: true, metiers: {}, ...p(26, 17) }), 'bois', 14, p(24, 20)), { type: 'aire_depot', point: p(30, 12) })).etat;
    const id = e.exterieurs.at(-1)!.id;
    e = sans(S.avancer({ ...e, horloge: { ...e.horloge, vitesse: 1 } }, 1 / 60));
    expect(S.devisChantier(e, id)!.materiaux.map((l) => [l.ressource, l.reste])).toEqual([['bois', 10]]);
    for (let h = 0; h < 60 && !S.lireCases(e, id); h++) e = S.avancer(e, 1);
    expect(S.lireAmelioration(e, id)!.materiaux).toEqual({ bois: 13, planches: 14, paille: 8 });
    const rendu = e.simulation!.bilan.rendu?.bois ?? 0;
    const apres = S.avancer(ok(M.supprimerExterieur(e, id)).etat, 12);
    expect((apres.simulation!.bilan.rendu?.bois ?? 0) - rendu).toBe(5);
    expect(apres.simulation!.bilan.rendu?.planches ?? 0).toBe(e.simulation!.bilan.rendu?.planches ?? 0);
    verifierComptes(apres);
  });
  it('se règle case par case, et le garde avec la partie', () => {
    const { e: e0, id } = avecAire();
    let e = regler(e0, id, ['bois', 'bois', 'pierre']);
    expect(S.lireCases(e, id)!.cases.map((c) => c.choix)).toEqual(['bois', 'bois', 'pierre', ...Array(7).fill(null)]);
    const relu = M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu };
    expect(relu.etat.simulation!.cases).toEqual(e.simulation!.cases);
    e = regler(e, id, [null, null, null]);
    expect(e.simulation!.cases).toBeUndefined();
    expect(refus(S.reglerCase(e, id, 10, 'bois'))).toMatch(/n’existe pas/);
    expect(refus(S.reglerCase(e, id, 0, 'lait'))).toMatch(/ne se garde pas/);
    expect(refus(S.reglerCase(e, 'rien', 0, 'bois'))).toMatch(/pas de cases/);
  });
  it('une partie d’avant n’a pas ce champ ; un champ abîmé est laissé', () => {
    const { e, id } = avecAire();
    expect(e.simulation!.cases).toBeUndefined();
    const lire = (cases: unknown): unknown => (M.deserialiser(JSON.stringify({ ...JSON.parse(M.serialiser(e)), simulation: { ...e.simulation, cases } })) as { etat: EtatJeu }).etat.simulation!.cases;
    for (const x of [undefined, null, 3, [], { [id]: 'bois' }, { [id]: ['licorne', 7] }]) expect(lire(x)).toBeUndefined();
    expect(lire({ [id]: ['bois', 'licorne'] })).toEqual({ [id]: ['bois', null] });
  });
  it('changer une case pleine pose à côté ce qui n’y tient plus, sans rien perdre', () => {
    const { e: e0, id } = avecAire();
    // Dix cases de pierre : la dernière devient pour le bois.
    let e = mettre(e0, id, { pierre: 395 });
    const r = ok(S.reglerCase(e, id, 9, 'bois'));
    expect(r.avis).toMatch(/juste à côté/);
    e = r.etat;
    expect(garde(e, id)).toEqual({ pierre: 360 });
    expect(parTerre(e, 'pierre')).toBe(35);
    verifierComptes(e);
  });
  it('l’enlever rend tout ce qu’elle gardait, par terre', () => {
    const { e: e0, id } = avecAire();
    let e = mettre(e0, id, { pierre: 25, paille: 8 });
    e = S.avancer({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== id), horloge: { ...e.horloge, heure: 20 } }, 12);
    expect(e.simulation!.stocks.reduce((n, s) => n + (s.contenu.pierre ?? 0), 0) + e.simulation!.personnes.reduce((n, q) => n + (q.porte.pierre ?? 0), 0)).toBe(25);
    expect(e.simulation!.stocks.some((s) => s.objetId === id)).toBe(false);
    verifierComptes(e);
  });
  it('à ciel ouvert : mieux que par terre, moins bien qu’un vrai meuble', () => {
    for (const r of ['legumes', 'paille', 'pain'] as const) {
      expect(dureeDe(r, 'aire')).toBeGreaterThan(dureeDe(r, 'dehors'));
      expect(dureeDe(r, 'aire')).toBeLessThanOrEqual(dureeDe(r, 'meuble'));
    }
    const { e, id } = avecAire();
    expect(S.reserveDe(mettre(e, id, { legumes: 10 }), id)).toMatchObject({ lieu: 'aire', ou: 'dans une case, à ciel ouvert' });
  });
  it('la fiche mène aux cases, et l’on n’offre que ce qui existe ici', () => {
    const { e, id } = avecAire();
    const l = ficheDe(e, { exterieurId: id })!.lignes.find((x) => x.id === 'cases')!;
    expect(l).toMatchObject({ nom: 'Choisir les cases', page: { onglet: 'Réserves', sujet: { ecran: 'entrepot', id: `objet/${id}` } } });
    const choix = S.lireChoixDeCase(e);
    for (const r of ['fourrures', 'bois', 'planches', 'pierre', 'paille', 'argile', 'legumes'] as const) expect(choix).toContain(r);
    for (const r of ['lait', 'mithril'] as const) expect(choix as string[]).not.toContain(r);
    expect(S.lireChoixDeCase(donner(e, 'argile', 30, p(20, 20)))[0]).toBe('argile');
  });
});

describe('on s’en sert', { timeout: 60_000 }, () => {
  it('le joueur oisif range chaque chose dans sa case, et une case prise attend la même', () => {
    const { e: e0, id } = avecAire();
    let e = regler(e0, id, ['bois', 'pierre']);
    e = donner(donner(donner(epandre(e, 'bois', 44, p(26, 20)), 'pierre', 9, p(32, 20)), 'paille', 10, p(34, 20)), 'fruits', 3, p(24, 20));
    for (let k = 0; k < 20; k++) { e = S.avancer(e, 1); verifierComptes(e); }
    expect(['bois', 'pierre', 'paille'].map((r) => parTerre(e, r as IdRessource))).toEqual([0, 0, 0]);
    const cases = S.lireCases(e, id)!.cases;
    expect(cases[0]).toMatchObject({ ressource: 'bois', quantite: 40 });
    expect(cases[1]).toMatchObject({ ressource: 'pierre', quantite: 9 });
    // Quatre bûches de plus, la paille et les fruits ont pris chacun une case libre.
    expect(cases.filter((c) => c.ressource && !c.choix).map((c) => c.ressource).sort()).toEqual(['bois', 'fruits', 'paille']);
  });
  it('pleine, ou sans case pour cela : on n’y met rien', () => {
    const { e: e0, id } = avecAire();
    let e = regler(e0, id, Array(10).fill('pierre'));
    e = S.avancer(donner(e, 'bois', 6, p(28, 18)), 6);
    expect(parTerre(e, 'bois')).toBe(6);
    e = mettre(e, id, { pierre: 400 });
    e = S.avancer(donner(e, 'pierre', 5, p(30, 18)), 6);
    expect(garde(e, id)).toEqual({ pierre: 400 });
    expect(parTerre(e, 'pierre')).toBe(5);
  });
  it('un vrai rangement passe avant une case libre, une case choisie avant lui', () => {
    const { e, id } = avecAire(true);
    const loin = (x: EtatJeu, choix: IdRessource | null): number => {
      let y = choix ? ok(S.reglerCase(x, id, 0, choix)).etat : x;
      // À mi-chemin du bûcher et de l'aire.
      y = S.avancer(donner(y, 'bois', 4, p(21, 9)), 8);
      return garde(y, id).bois ?? 0;
    };
    expect(loin(e, null)).toBe(0);
    expect(loin(e, 'bois')).toBe(4);
  });
  it('« garde 40 pierres ici » : un transporteur regarnit, et les cases promises restent libres', () => {
    const { e: e0, id, cle } = avecAire();
    let e = engagerA(placer(e0, { autonome: false }), 'transporteur', p(28, 18));
    // Neuf cases de bois : une seule reste à la pierre.
    e = regler(e, id, Array(9).fill('bois'));
    expect(refus(S.reglerEntrepot(e, cle, 'pierre', 60))).toMatch(/que pour 40 ici/);
    e = ok(S.reglerEntrepot(e, cle, 'pierre', 40)).etat;
    e = epandre(donner(e, 'paille', 12, p(36, 18)), 'pierre', 44, p(26, 20));
    for (let k = 0; k < 24; k++) { e = S.avancer(e, 1); verifierComptes(e); }
    expect(garde(e, id)).toEqual({ pierre: 40 });
    expect(parTerre(e, 'pierre')).toBeCloseTo(4, 6);
    // La dernière case était promise à la pierre : la paille n'y est pas entrée.
    expect(parTerre(e, 'paille')).toBeGreaterThan(11);
    expect(S.lireEntrepot(e, cle)).toMatchObject({ nom: 'Aire de dépôt', capacite: 400, tenues: 1 });
  });
  it('« au plus » y vaut comme ailleurs', () => {
    const { e: e0, cle, id } = avecAire();
    const e = S.avancer(epandre(ok(S.limiterEntrepot(e0, cle, 'bois', 5)).etat, 'bois', 12, p(26, 20)), 12);
    expect(garde(e, id).bois).toBe(5);
  });
  it('un chantier vient s’y servir', () => {
    const { e: e0, id } = avecAire();
    let e = ok(M.poserExterieur(mettre(e0, id, { bois: 20 }), { type: 'tas_pierres', point: p(22, 24) })).etat;
    e = S.avancer(e, 12);
    expect(garde(e, id).bois).toBe(18);
    verifierComptes(e);
  });
  it('dix jours de rangement : rien ne se perd, ne se double ni ne tourne en rond', () => {
    const { e: e0, id } = avecAire();
    let e = regler(e0, id, ['bois', 'paille']);
    const sortes = ['bois', 'pierre', 'paille', 'argile', 'planches'] as const;
    let voyages = 0;
    for (let j = 0; j < 10; j++) {
      const r = sortes[j % sortes.length]!;
      e = epandre(e, r, 14, p(22 + (j % 3) * 4, 20 + (j % 4)));
      for (let k = 0; k < 24 * 60; k += 5) {
        const avant = e.simulation!.personnes[0]!.activite.genre;
        e = S.avancer(e, 5 / 60);
        if (avant !== 'porter' && e.simulation!.personnes[0]!.activite.genre === 'porter') voyages++;
      }
      verifierComptes(e, `jour ${j}`);
    }
    for (const r of sortes) expect(parTerre(e, r), r).toBe(0);
    expect(S.lireCases(e, id)!.cases.reduce((n, c) => n + c.quantite, 0)).toBeCloseTo(Object.values(garde(e, id)).reduce((n, q) => n + q!, 0), 5);
    expect(voyages).toBeLessThan(80);
  });
});

describe('améliorer sur place', { timeout: 60_000 }, () => {
  /** Le même objet, déjà bâti à ce palier. */
  const auPalier = (type: string): ReturnType<typeof avecAire> => {
    const { e, id, cle } = avecAire();
    return { id, cle, e: avecSim({ ...e, exterieurs: e.exterieurs.map((x) => (x.id === id ? { ...x, type } : x)) }, { faits: e.simulation!.faits!.map((f) => (f.id === id ? { ...f, type } : f)) }) };
  };
  const outille = (e: EtatJeu): EtatJeu => donner(e, 'outils', 3, p(24, 24));
  for (const [de, vers] of Object.entries(PALIERS).filter(([de]) => Object.hasOwn(MOBILIER, de))) it(`${de} devient ${vers} : rien n’en sort, les cases gardent leur choix`, () => {
    const { e: e0, id, cle } = auPalier(de);
    let e = ok(S.limiterEntrepot(regler(mettre(outille(e0), id, { sable: 18, osier: 12 }), id, ['sable', null, 'osier']), cle, 'argile', 0)).etat;
    // Un maître de chaque métier : on ne juge ici que l'amélioration.
    e = placer(e, { metiers: Object.fromEntries(Object.keys(METIERS).map((x) => [x, 2])) });
    // Le marbre attend son rang : on ne le montre pas à un manouvrier.
    if (vers === 'depot_marbre') expect(S.lireAmelioration(e, id)).toBeNull();
    e = avecSim(e, { richesse: undefined });
    const avant = S.lireAmelioration(e, id)!;
    expect(avant).toMatchObject({ type: vers });
    expect(avant.par).toBeGreaterThan(S.lireCases(e, id)!.par);
    for (const [r, q] of Object.entries(avant.materiaux) as [IdRessource, number][]) e = epandre(e, r, q, p(24 + Object.keys(avant.materiaux).indexOf(r) * 3, 20), 40);
    e = ok(S.reglerRangementAuto(e, false)).etat;
    const v = S.lireAmelioration(e, id)!;
    expect(v.raison).toBeUndefined();
    e = ok(S.ameliorerDepot(e, id)).etat;
    expect(refus(S.ameliorerDepot(e, id))).toMatch(/déjà/);
    expect(ficheDe(e, { exterieurId: id })!.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['cases', 'batir', 'arreter-ameliorer']));
    // La partie s'enregistre au milieu des travaux.
    e = S.avancer(e, 3);
    e = (M.deserialiser(M.serialiser(e)) as { etat: EtatJeu }).etat;
    expect(S.lireAmelioration(e, id)!.avancement).toBeDefined();
    for (let h = 0; h < 24 * 40 && e.simulation!.chantiers.length; h += 4) { e = S.avancer(e, 4); verifierComptes(e, `${de} ${h}`); }
    expect(e.simulation!.chantiers, S.chantierDe(e, id)?.raison).toEqual([]);
    expect(e.exterieurs.find((x) => x.id === id)!.type).toBe(vers);
    expect(S.lireCases(e, id)).toMatchObject({ par: avant.par });
    expect(S.lireCases(e, id)!.cases.slice(0, 3).map((c) => [c.choix, c.ressource])).toEqual([['sable', 'sable'], [null, null], ['osier', 'osier']]);
    expect(garde(e, id)).toMatchObject({ sable: 18, osier: 12 });
    expect(e.simulation!.entrepots![0]!.regles.argile).toEqual({ max: 0 });
    verifierComptes(e);
  });
  it('le palier suivant monte sur la carte, étape par étape, et ce que gardent les cases reste montré', () => {
    const { e: e0, id } = avecAire();
    let e = epandre(mettre(outille(e0), id, { pierre: 30 }), 'bois', 30, p(24, 20), 40);
    for (const [i, r] of (['planches', 'paille'] as const).entries()) e = epandre(e, r, 40, p(27 + i * 3, 20), 40);
    e = ok(S.ameliorerDepot(ok(S.reglerRangementAuto(e, false)).etat, id)).etat;
    const vu = (x: EtatJeu): ReturnType<Vie['ouvrages']['get']> => { const v = new Vie(); v.suivre(x, 0, 0); expect(v.objets.has(id)).toBe(false); return v.ouvrages.get(id); };
    expect(vu(e)).toBeUndefined();
    const crans: number[] = [];
    for (let h = 0; h < 24 * 20 && e.simulation!.chantiers.length; h++) {
      const o = vu(e);
      if (o) { expect(o).toMatchObject({ atelier: 'ameliorer', contenu: 'aire_couverte' }); if (o.avance !== crans.at(-1)) crans.push(o.avance!); }
      e = S.avancer(e, 1);
    }
    expect(crans.length).toBeGreaterThan(2);
    expect([...crans].sort((a, b) => a - b)).toEqual(crans);
    expect(vu(e)).toBeUndefined();
    // Le dessin : l'ancien entier, puis le nouveau par-dessus ; le toit en dernier.
    const objets = (avance: number): string[] => creerExterieur('aire_depot', 0, 0, 0, { graine: 1, modele: 0, stock: { '0/pierre': 30 }, atelier: 'ameliorer', contenu: 'aire_couverte', avance }).map((o) => o.couche);
    expect([objets(0.25), objets(0.875)]).toEqual([['exterieurBas', 'exterieurBas'], ['exterieurBas', 'exterieurBas', 'exterieurHaut']]);
  });
  it('y renoncer rend ce qu’on avait apporté, et laisse l’aire comme elle est', () => {
    const { e: e0, id } = avecAire();
    let e = epandre(mettre(outille(e0), id, { pierre: 30 }), 'bois', 30, p(24, 20), 40);
    for (const [i, r] of (['planches', 'paille'] as const).entries()) e = epandre(e, r, 40, p(27 + i * 3, 20), 40);
    e = ok(S.ameliorerDepot(ok(S.reglerRangementAuto(e, false)).etat, id)).etat;
    for (let i = 0; i < 24 * 60 && !(e.simulation!.chantiers[0]!.fait > 0.5); i++) e = S.avancer(e, 1 / 12);
    expect(e.simulation!.chantiers[0]!.fait).toBeGreaterThan(0);
    const { utilise } = e.simulation!.bilan;
    // L'aire enlevée pendant les travaux : ce qu'on y avait apporté retombe aussi.
    const otee = S.avancer(ok(M.supprimerExterieur(e, id)).etat, 1 / 60);
    expect(otee.simulation!.chantiers[0]!.apporte).toEqual({});
    verifierComptes(otee);
    e = ok(S.annulerAmelioration(e, id)).etat;
    expect(e.simulation!.chantiers).toEqual([]);
    // Même en plein ouvrage, rien n'est perdu que le travail.
    expect(e.simulation!.bilan.utilise).toEqual(utilise);
    expect(garde(e, id).pierre).toBe(30);
    expect(e.exterieurs.find((x) => x.id === id)!.type).toBe('aire_depot');
    verifierComptes(e);
  });
  it('sous un toit, la pluie n’y prend plus rien', () => {
    const lieu = (type: string): string => { const { e, id } = auPalier(type); return S.reserveDe(mettre(e, id, { legumes: 10 }), id)!.lieu; };
    expect(['aire_depot', 'aire_couverte', 'depot_bois', 'depot_pierre', 'depot_marbre'].map(lieu)).toEqual(['aire', 'meuble', 'meuble', 'frais', 'frais']);
  });
});

describe('les casiers d’intérieur', { timeout: 60_000 }, () => {
  const HALLE = `maison/${D.halle}`;
  /** La halle du domaine, vidée de ses rangements, avec des casiers le long du fond. */
  function garnie(types: readonly string[]): { e: EtatJeu; ids: string[] } {
    let e: EtatJeu = { ...D.e, exterieurs: D.e.exterieurs.filter((x) => ![...D.buchers, D.grenier].includes(x.id) && x.type !== 'tas_pierres'), meubles: D.e.meubles.filter((x) => x.id !== D.caisse) };
    const ids: string[] = [];
    for (const [i, type] of types.entries()) { e = ok(M.poserMeuble(e, { type, point: p(type.startsWith('rangee') ? 7.2 : 11 + i * 1.1, 5) })).etat; ids.push(e.meubles.at(-1)!.id); }
    e = placer(sansSouci(vider({ ...batiTout(e), horloge: { ...e.horloge, heure: 8, vitesse: 1 } })), { autonome: true, ...p(9, 9), chemin: [], activite: { genre: 'oisif', etape: 'faire' } });
    return { e, ids };
  }
  it('se posent dans un bâtiment, qui devient un seul entrepôt, et s’y règlent case par case', () => {
    const { e: e0, ids } = garnie(['rangee_bois', 'casier_bois', 'casier_bois']);
    expect(S.lireEntrepots(e0)).toMatchObject([{ cle: HALLE, nom: 'Halle', capacite: 420 }]);
    expect(S.lireCasesDuLieu(e0, HALLE).map((v) => [v.nom, v.par, v.cases.length])).toEqual([['Rangée de casiers', 60, 5], ['Casier de rangement', 60, 1], ['Casier de rangement', 60, 1]]);
    let e = regler(regler(e0, ids[0]!, ['bois', 'pierre']), ids[1]!, ['paille']);
    // Quoi va où : les cases. Combien en tout : la quantité à garder. L'une ne défait pas l'autre.
    expect(refus(S.reglerEntrepot(regler(regler(e, ids[0]!, Array(5).fill('bois')), ids[2]!, ['bois']), HALLE, 'pierre', 10))).toMatch(/Aucun meuble ici ne garde la pierre/);
    e = ok(S.reglerEntrepot(e, HALLE, 'bois', 70)).etat;
    e = engagerA(placer(e, { autonome: false }), 'transporteur', p(12, 13));
    e = donner(donner(epandre(e, 'bois', 72, p(20, 8)), 'pierre', 8, p(20, 14)), 'paille', 10, p(18, 12));
    for (let k = 0; k < 72; k++) { e = S.avancer(e, 1); verifierComptes(e); }
    const [rangee, seul] = [S.lireCases(e, ids[0]!)!.cases, S.lireCases(e, ids[1]!)!.cases];
    expect(rangee.slice(0, 2)).toMatchObject([{ ressource: 'bois', quantite: 60 }, { ressource: 'pierre', quantite: 8 }]);
    expect(seul[0]!.ressource).toBe('paille');
    expect(S.lireEntrepot(e, HALLE)).toMatchObject({ tenues: 1 });
    expect(parTerre(e, 'pierre') + parTerre(e, 'paille') + parTerre(e, 'bois')).toBe(0);
  });
  it('à l’abri : on s’y garde comme dans un meuble', () => {
    const { e, ids } = garnie(['casier_bois']);
    expect(S.reserveDe(mettre(e, ids[0]!, { legumes: 5 }), ids[0]!)).toMatchObject({ lieu: 'meuble', capacite: 60 });
    expect(ficheDe(mettre(e, ids[0]!, { legumes: 5 }), { meubleId: ids[0]! })!.lignes.map((l) => l.nom)).toContain('Choisir ce qu’on y met');
  });
  it('vendu ou enlevé, son contenu reste sur place, par terre', () => {
    const { e: e0, ids } = garnie(['casier_bois']);
    const e = S.avancer({ ...placer(mettre(e0, ids[0]!, { pierre: 12 }), { autonome: false }), meubles: e0.meubles.filter((x) => x.id !== ids[0]) }, 12);
    expect(parTerre(e, 'pierre')).toBe(12);
    verifierComptes(e);
  });
  it('s’améliorent eux aussi sur place, du bois à la pierre', () => {
    const { e: e0, ids } = garnie(['casier_bois']);
    const id = ids[0]!;
    let e = ok(S.reglerCase(mettre(donner(e0, 'outils', 3, p(12, 14)), id, { sable: 22 }), id, 0, 'sable')).etat;
    e = placer(e, { metiers: Object.fromEntries(Object.keys(METIERS).map((x) => [x, 2])) });
    for (const [i, [r, q]] of (Object.entries(S.lireAmelioration(e, id)!.materiaux) as [IdRessource, number][]).entries()) e = donner(e, r, q, p(8 + i * 2, 9));
    e = ok(S.ameliorerDepot(ok(S.reglerRangementAuto(e, false)).etat, id)).etat;
    for (let h = 0; h < 24 * 15 && e.simulation!.chantiers.length; h += 4) e = S.avancer(e, 4);
    expect(e.meubles.find((x) => x.id === id)!.type).toBe('casier_pierre');
    expect(S.lireCases(e, id)).toMatchObject({ par: 100, cases: [{ choix: 'sable', ressource: 'sable', quantite: 22 }] });
    verifierComptes(e);
  });
});

describe('les cases, par ressource', () => {
  const combien = (e: EtatJeu, id: string): Record<string, number> => Object.fromEntries(partsDeCases([S.lireCases(e, id)!]).map((x) => [x.ressource, x.cases]));
  it('« + » en donne une de plus, même quand elle s’était servie toute seule', () => {
    const { e: e0, id } = avecAire();
    let e = mettre(e0, id, { bois: 60, pierre: 5 });
    expect(combien(e, id)).toEqual({ bois: 2, pierre: 1 });
    expect(casesLibres([S.lireCases(e, id)!])).toBe(7);
    for (const n of [3, 4]) { e = ok(donnerCase(e, [id], 'bois')).etat; expect(combien(e, id)).toEqual({ bois: n, pierre: 1 }); }
    e = ok(donnerCase(e, [id], 'paille')).etat;
    expect(combien(e, id)).toEqual({ bois: 4, paille: 1, pierre: 1 });
    expect(garde(e, id)).toEqual({ bois: 60, pierre: 5 });
    expect([parTerre(e, 'bois'), parTerre(e, 'pierre')]).toEqual([0, 0]);
    verifierComptes(e);
  });
  it('plus de case libre : « + » le dit, et rien ne bouge', () => {
    const { e: e0, id } = avecAire();
    const e = mettre(e0, id, { pierre: 395 });
    expect(refus(donnerCase(e, [id], 'bois'))).toMatch(/plus de case libre/);
  });
  it('« − » rend une case vide ; pas vide, il le dit, et son contenu y reste', () => {
    const { e: e0, id } = avecAire();
    let e = regler(mettre(e0, id, { bois: 72 }), id, ['bois', 'bois', 'bois']);
    let r = ok(retirerCase(e, [id], 'bois'));
    expect(r.avis).toBeUndefined();
    e = r.etat;
    expect(combien(e, id)).toEqual({ bois: 2 });
    for (let k = 0; k < 2; k++) {
      r = ok(retirerCase(e, [id], 'bois'));
      expect(r.avis).toBe('Une case sera libre quand elle sera vide.');
      e = r.etat;
      expect(combien(e, id)).toEqual({ bois: 2 });
      expect(garde(e, id)).toEqual({ bois: 72 });
    }
    // Toutes rendues : il n'y a plus rien à reprendre.
    expect(partsDeCases([S.lireCases(e, id)!])[0]!.retirable).toBe(false);
    expect(refus(retirerCase(e, [id], 'bois'))).toMatch(/une fois vides/);
    expect(parTerre(e, 'bois')).toBe(0);
    verifierComptes(e);
  });
  it('d’un réglage case par case, dans le désordre, à « par ressource » : le même contenu, au grain près', () => {
    const { e: e0, id } = avecAire();
    let e = regler(mettre(e0, id, { bois: 55, pierre: 90, paille: 12 }), id, [null, 'pierre', 'paille', null, 'bois', null, 'pierre']);
    const avant = garde(e, id);
    expect(partsDeCases([S.lireCases(e, id)!]).reduce((n, x) => n + x.cases, 0) + casesLibres([S.lireCases(e, id)!])).toBe(10);
    const suite: ['+' | '-', IdRessource][] = [['+', 'bois'], ['-', 'pierre'], ['+', 'paille'], ['-', 'bois'], ['-', 'paille'], ['+', 'pierre'], ['+', 'osier'], ['-', 'osier']];
    for (const [quoi, r] of suite) {
      const x = quoi === '+' ? donnerCase(e, [id], r) : retirerCase(e, [id], r);
      if (x.ok) e = x.etat;
      expect(garde(e, id), `${quoi} ${r}`).toEqual(avant);
      for (const y of ['bois', 'pierre', 'paille'] as const) expect(parTerre(e, y)).toBe(0);
    }
    verifierComptes(e);
  });
});
