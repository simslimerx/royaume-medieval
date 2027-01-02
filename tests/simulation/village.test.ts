import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { coutRessource } from '../../src/economie';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { auDebutDe, auRang, regler, unVillage, village } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les familles vivent, paient, vont bien ou mal, s'en vont (A3) ; les impôts, l'estime et la réputation (A4) ; les lieux communs (A5). Méthode : un domaine de niveau 3, des familles vraiment installées, puis des années jouées. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const premiere = (e: EtatJeu): S.Famille => familles(e)[0]!;
const compte = (e: EtatJeu): S.CompteFamille => premiere(e).compte!;
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const taux = (e: EtatJeu, loyer: number): EtatJeu => ok(S.reglerImpots(e, { loyer })).etat;
/** Des jours, un par un ; s'arrête dès que `fini`. */
const jours = (e: EtatJeu, n: number, fini: (e: EtatJeu, j: number) => boolean = () => false): { e: EtatJeu; j: number } => { let q = e; let j = 0; for (; j < n && !fini(q, j); j++) q = S.avancer(q, 24); return { e: q, j }; };
/** Tout ce que gardent les familles, en pièces au prix des choses ; et ce que dit le grand livre. */
const greniers = (e: EtatJeu): number => familles(e).reduce((s, f) => s + (f.compte ? f.compte.grenier + f.compte.cote : 0), 0);
const selonLeLivre = (e: EtatJeu): number => { const l = village(e).livre; return l.apporte + l.produit + l.recu + l.achete - l.mange - l.besoins - l.verse - l.emporte - l.perdu - l.vendu - l.bati; };
/** Ce qu'elles ont porté chez le joueur, en récolte et en pièces. */
const porte = (e: EtatJeu): number => village(e).livre.verse + village(e).livre.piecesVersees;
/** La même année sans une pièce chez elles : tout se paie en récolte. */
const sansPieces = (e: EtatJeu): EtatJeu => regler(e, {}, { bourse: 0 });
const bourses = (e: EtatJeu): number => familles(e).filter((f) => f.terre).reduce((s, f) => s + f.bourse, 0);
const vaut = (c: Readonly<Partial<Record<IdRessource, number>>>): number => (Object.entries(c) as [IdRessource, number][]).reduce((s, [r, q]) => s + coutRessource(r) * q, 0);

describe('A3, leur compte et leur bonheur', () => {
  it('une année ordinaire : elle produit ce que dit la table, mange, paie un dixième et met de côté', () => {
    const e = auDebutDe(unVillage(), 'ordinaire');
    const f = premiere(e);
    const fin = jours(e, 48).e;
    const a = village(fin).livre;
    const b = village(e).livre;
    const produit = a.produit - b.produit;
    const attendu = 900 + (f.membres.length - 4) * 40 - (f.membres.filter((m) => m.metier).length < 2 ? 410 : 0);
    expect(produit).toBeGreaterThan(attendu * 0.93 * (f.caractere === 'travailleur' ? 1.1 : 1));
    expect(produit).toBeLessThan(attendu * 1.07 * (f.caractere === 'travailleur' ? 1.1 : 1));
    // Un dixième, à une unité près et selon ce qui tombait avant et après.
    expect((porte(fin) - porte(e)) / produit).toBeGreaterThan(0.085);
    expect((porte(fin) - porte(e)) / produit).toBeLessThan(0.115);
    // Mis de côté : au grenier, dans la bourse, ou dans la maison.
    expect(greniers(fin) + bourses(fin) + village(fin).livre.bati).toBeGreaterThan(greniers(e) + bourses(e) + village(e).livre.bati + 60);
    expect(compte(fin).faim).toBe(0);
    expect(compte(fin).bonheur).toBeGreaterThan(75);
    expect(S.lireFamilles(fin)!.familles[0]!.compte).toMatchObject({ humeur: 'Contents', demande: false, toitFuit: false });
  }, 60_000);
  it('sans pièces, le loyer est payé en récolte, tous les six jours, dans les réserves ou devant la porte ; pas une pièce ne bouge', () => {
    const e = sansPieces(auDebutDe(unVillage(), 'ordinaire'));
    let q = e;
    const versements: number[] = [];
    for (let j = 0; j < 48; j++) {
      const avant = q.simulation!.bilan.achete.ble ?? 0;
      q = sansPieces(S.avancer(q, 24));
      const n = (q.simulation!.bilan.achete.ble ?? 0) - avant;
      if (n > 0) versements.push(n);
      verifierComptes(q, `jour ${j}`);
    }
    expect(versements).toHaveLength(8);
    expect(versements.every((n) => Number.isInteger(n))).toBe(true);
    expect(versements.reduce((s, n) => s + n, 0) * coutRessource('ble')).toBeCloseTo(village(q).livre.verse - village(e).livre.verse, 6);
    expect(q.simulation!.pieces).toBe(e.simulation!.pieces);
    expect(premiere(q).bourse).toBe(premiere(e).bourse);
    expect(S.lireFamilles(q)!.familles[0]!.loyerDit).toMatch(/Dernier loyer : \d+ gerbes?/);
  }, 60_000);
  it('on voit le père l’apporter ce jour-là, sans qu’il saute d’un endroit à l’autre', () => {
    let e = auDebutDe(unVillage(), 'ordinaire');
    const vus = new Set<string>();
    let avant = S.gens(e).filter((g) => g.famille);
    for (let k = 0; k < 7 * 24 * 12; k++) {
      e = S.avancer(e, 1 / 12);
      const la = S.gens(e).filter((g) => g.famille);
      la.forEach((g, i) => { const v = avant[i]!; expect(Math.hypot(g.x - v.x, g.y - v.y), `${g.phrase} après ${v.phrase}, ${e.horloge.heure}`).toBeLessThan(g.phrase === 'Joue' || v.phrase === 'Joue' ? 4.2 : 2.7); });
      if (la[0]!.phrase === 'Apporte son loyer' && la[0]!.dessin.objetPorte) vus.add(la[0]!.dessin.objetPorte);
      avant = la;
    }
    expect([...vus]).toEqual(['sac']);
  }, 60_000);
  it('au premier rang, pas de loyer ; devenu paysan libre, on les prévient douze jours avant', () => {
    let e = auDebutDe(auRang(unVillage(), 1, 3), 'ordinaire');
    e = regler(e, { libre: Number.MAX_SAFE_INTEGER });
    const sans = jours(e, 14).e;
    expect(porte(sans)).toBe(porte(e));
    expect(S.lireFamilles(sans)!.familles[0]!.loyerDit).toMatch(/pas paysan libre/);
    expect(S.lireImpots(sans)).toMatchObject({ impots: [], phrase: expect.stringMatching(/paysan libre/) });
    expect(refus(S.reglerImpots(sans, { loyer: 20 }))).toMatch(/paysan libre/);
    const libre = S.avancer(auRang(sans, 2, 6), 2);
    expect(S.alertes(libre).find((a) => a.id.startsWith('famille_loyer:'))?.phrase).toMatch(/dans 12 jours/);
    expect(porte(jours(libre, 11).e)).toBe(porte(libre));
    expect(porte(jours(libre, 20).e)).toBeGreaterThan(porte(libre));
  }, 60_000);
  it('une disette sans rien devant elle : la faim, un mot, le toit qui fuit, le départ annoncé douze jours avant avec sa cause, puis la route', () => {
    let e = regler(auDebutDe(unVillage(), 'disette'), { grenier: 60, repere: 60, cote: 0 }, { bourse: 0 });
    e = taux(e, 25);
    expect(S.alertes(S.avancer(e, 1)).find((a) => a.id === 'famille_annee')?.phrase).toMatch(/Mauvaise année/);
    const quand: Record<string, number> = {};
    const noter = (k: string, j: number): void => { quand[k] ??= j; };
    const { e: fin } = jours(e, 60, (q, j) => {
      const f = familles(q).find((x) => x.id === 'famille-1');
      if (!f?.compte) return true;
      if (f.compte.demande?.ouverte) noter('demande', j);
      if (f.compte.faim > 0) noter('faim', j);
      if (f.compte.toit >= 12) noter('toit', j);
      if (f.compte.part) { noter('annonce', j); quand.reste ??= Math.ceil((f.compte.part.pas - q.simulation!.pas) / 1440); expect(S.alertes(q).find((a) => a.id === 'famille_part:famille-1')?.phrase).toMatch(/partiront dans \d+ jours? : ils ne mangent pas à leur faim/); }
      quand.fin = j;
      return false;
    });
    expect(quand.demande!).toBeLessThan(quand.faim!);
    expect(quand.faim!).toBeLessThan(quand.toit!);
    expect(quand.toit!).toBeLessThan(quand.annonce!);
    expect(quand.reste).toBe(12);
    // L'année a pu tourner avant : sinon, la voilà partie, et sa maison reste.
    if (!familles(fin).some((f) => f.compte)) expect(S.lireLaissees(fin)[0]).toMatchObject({ jours: 48 });
  }, 60_000);
  it('la même disette, avec des vivres en zone commune : la famille y mange en dernier recours, et sa fiche le compte', () => {
    const nue = regler(auDebutDe(unVillage(), 'disette'), { grenier: 6, repere: 6, cote: 0 }, { bourse: 0 });
    const garni = ok(S.activerTerres(donner(nue, 'pain', 60, { x: nue.simulation!.personnes[0]!.x, y: nue.simulation!.personnes[0]!.y }))).etat;
    const pains = (e: EtatJeu): number => e.simulation!.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.pain ?? 0), 0);
    expect(pains(garni)).toBeGreaterThan(0);
    const { e: fin } = jours(garni, 12);
    const f = S.lireFamilles(fin)!.familles.find((x) => x.id === 'famille-1')!;
    expect(f.compte!.commun!.repas).toBeGreaterThan(0);
    expect(f.compte!.commun!.valeur).toBeGreaterThan(0);
    expect(compte(relu(fin)).commun).toEqual(compte(fin).commun);
    // Le livre tient toujours : rien ne se crée.
    expect(greniers(fin) - greniers(garni)).toBeCloseTo(selonLeLivre(fin) - selonLeLivre(garni), 4);
    // Tant qu'elle a de quoi, elle n'y touche pas ; et rien n'est commun, elle n'y prend rien.
    const riche = jours(regler(garni, { grenier: 500, repere: 500 }), 6).e;
    expect(compte(riche).commun).toBeUndefined();
    const prive = jours(ok(S.effacerTerre(garni, garni.simulation!.terres!.liste[0]!.id)).etat, 6).e;
    expect(compte(prive).commun).toBeUndefined();
  }, 60_000);
  it('sauver une famille : la même disette, avec trois ou quatre dons, et personne n’a faim', () => {
    let e = regler(auDebutDe(unVillage(), 'disette'), { grenier: 60, repere: 60, cote: 0 }, { bourse: 0 });
    e = donner(taux(e, 25), 'legumes', 300, { x: domaine().o.x + 12, y: domaine().o.y + 9 });
    const debut = greniers(e) - selonLeLivre(e);
    let dons = 0;
    let faim = 0;
    for (let j = 0; j < 48; j++) {
      e = S.avancer(e, 24);
      if (compte(e).demande?.ouverte) {
        const la = e.simulation!.stocks.reduce((s, x) => s + (x.contenu.legumes ?? 0), 0);
        const r = ok(S.donnerVivres(e, 'famille-1'));
        expect(r.avis).toMatch(/8 jours de vivres/);
        expect(r.etat.simulation!.stocks.reduce((s, x) => s + (x.contenu.legumes ?? 0), 0)).toBeLessThan(la);
        e = r.etat;
        verifierComptes(e, 'après un don');
        dons++;
      }
      faim = Math.max(faim, compte(e).faim);
    }
    expect(dons).toBeGreaterThanOrEqual(3);
    expect(dons).toBeLessThanOrEqual(6);
    expect(faim).toBeLessThanOrEqual(1);
    expect(compte(e).part).toBeUndefined();
    expect(greniers(e) - selonLeLivre(e)).toBeCloseTo(debut, 6);
  }, 60_000);
  it('on lui refait son toit, avec de la paille et du bois', () => {
    const e = regler(unVillage(), { toit: 14, bonheur: 40 });
    expect(S.lireFamilles(e)!.familles[0]!.compte).toMatchObject({ toitFuit: true });
    const { o } = domaine();
    const garni = donner(donner(e, 'paille', 20, { x: o.x + 12, y: o.y + 9 }), 'bois', 20, { x: o.x + 13, y: o.y + 9 });
    const r = ok(S.reparerLeurToit(garni, 'famille-1')).etat;
    expect(compte(r)).toMatchObject({ toit: 0, bonheur: 50 });
    expect(refus(S.reparerLeurToit(r, 'famille-1'))).toMatch(/bon état/);
    verifierComptes(r);
  });
  it('un an entier : toutes les pièces et toute la récolte du pays se retrouvent, une par une', () => {
    for (const n of [1, 6]) {
      const e = auDebutDe(unVillage(n), 'ordinaire');
      const fin = jours(e, 48).e;
      const [a, b] = [village(e).livre, village(fin).livre];
      // Les pièces : celles du joueur et des familles. Rien n'est entré, sauf avec ceux qui sont venus ; rien n'est sorti, sauf avec ceux qui sont partis.
      const pieces = (x: EtatJeu): number => x.simulation!.pieces + bourses(x);
      const nouvelles = familles(fin).filter((f) => f.terre && !familles(e).some((g) => g.id === f.id)).length;
      expect(nouvelles).toBe(0);
      expect(pieces(fin) - pieces(e)).toBeCloseTo((b.piecesVenues - a.piecesVenues) - (b.piecesParties - a.piecesParties) - (b.piecesRachat - a.piecesRachat), 6);
      // La récolte des familles : leur grand livre dit exactement ce qu'elles ont.
      expect(greniers(fin)).toBeCloseTo(selonLeLivre(fin), 6);
      // Ce qu'elles ont porté est entré chez le joueur, au même prix, et rien d'autre n'y est entré du dehors.
      expect(vaut(fin.simulation!.bilan.achete) - vaut(e.simulation!.bilan.achete)).toBeCloseTo(b.verse - a.verse, 6);
      verifierComptes(fin, `${n} familles`);
    }
  }, 120_000);
  it('se relit tel quel, se joue pareil après un rechargement, et un compte abîmé ne casse rien', () => {
    let [a, b] = [jours(auDebutDe(unVillage(), 'ordinaire'), 7).e, relu(jours(auDebutDe(unVillage(), 'ordinaire'), 7).e)];
    expect(JSON.parse(M.serialiser(b))).toEqual(JSON.parse(M.serialiser(a)));
    for (let k = 0; k < 8; k++) [a, b] = [S.avancer(a, 24), S.avancer(b, 24)];
    expect(JSON.parse(M.serialiser(b))).toEqual(JSON.parse(M.serialiser(a)));
    const brut = JSON.parse(M.serialiser(a)) as { simulation: { familles: { village: unknown; familles: { compte: unknown }[] } } };
    brut.simulation.familles.village = { estime: 'haute', zones: [{ id: 3 }], journal: 'non', taux: { loyer: 400, autre: 3 } };
    brut.simulation.familles.familles[0]!.compte = { grenier: 'plein' };
    const r = M.deserialiser(JSON.stringify(brut));
    if (!r.ok) throw new Error(r.raison);
    expect(village(r.etat)).toMatchObject({ estime: 50, reputation: 50, taux: { loyer: 100 }, journal: [] });
    expect(compte(S.avancer(r.etat, 24)).grenier).toBeGreaterThan(50);
  }, 60_000);
});

describe('A3, la maison laissée', () => {
  /** Une maison laissée avant le 2 janvier par une famille partie d'elle-même : sans `chassee`, elle garde sa moitié de prix. Depuis, toutes sont à leur plein prix : `defauts-connus.test.ts`. */
  const dElleMeme = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, laissees: e.simulation!.familles!.laissees!.map(({ chassee, abimee, ...l }) => { expect([chassee, abimee]).toEqual([true, 0.5]); return l; }) } } });
  const partis = (() => { let e: EtatJeu | null = null; return () => (e ??= dElleMeme(jours(taux(auDebutDe(unVillage(), 'ordinaire'), 100), 14, (q) => S.lireLaissees(q).length > 0).e)); })();
  it('laissée avant la règle du plein prix, elle est proposée un an à la moitié de sa valeur ; elle s’abîme, et son prix baisse', () => {
    const e = partis();
    const [l] = S.lireLaissees(e);
    expect(l).toMatchObject({ de: premiere(unVillage()).nom, jours: 48, possible: true });
    const plusTard = jours(e, 30, (q) => !S.lireLaissees(q).length).e;
    const [m] = S.lireLaissees(plusTard);
    expect(m!.prix).toBeLessThan(l!.prix * 0.75);
    expect(m!.etat).toBeCloseTo(1 - (0.6 * 30) / 48, 1);
    // Personne d'autre ne la prend avant un an, et on n'y bâtit pas.
    expect(m!.jours).toBe(18);
    const p = l!.parcelle!;
    const banc = M.poserExterieur(e, { type: 'banc_jardin', point: { x: p.x + 5.5, y: p.y + p.h - 1.2 } });
    if (banc.ok) expect(S.empieteChezEux(e, banc.etat)).toMatch(/ont laissé cette maison/);
    expect(S.avecFamilles(e).maisons).toHaveLength(e.maisons.length + 1);
  }, 60_000);
  it('rachetée, elle est au joueur : bâtie, meublée, habitable, sans chantier ; les pièces vont à ceux qui sont partis', () => {
    const e = partis();
    const [l] = S.lireLaissees(e);
    // Vingt-quatre jours sans personne : son toit a vieilli, et le reste après le rachat.
    const plusTard = { ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, laissees: e.simulation!.familles!.laissees!.map((x) => ({ ...x, depuis: x.depuis - 24 * 1440 })) } } };
    const vieille = ok(S.racheterMaison(plusTard, l!.id)).etat;
    expect(S.etatToit(vieille, vieille.maisons.at(-1)!.id)!.etat).toBeCloseTo(0.7, 1);
    expect(refus(S.racheterMaison({ ...e, simulation: { ...e.simulation!, pieces: 3 } }, l!.id))).toMatch(/manque/);
    const r = ok(S.racheterMaison(e, l!.id)).etat;
    expect(e.simulation!.pieces - r.simulation!.pieces).toBe(l!.prix);
    expect(village(r).livre.piecesRachat - village(e).livre.piecesRachat).toBe(l!.prix);
    expect(r.maisons).toHaveLength(e.maisons.length + 1);
    expect(JSON.stringify([r.maisons, r.meubles, r.exterieurs, r.traces])).not.toMatch(/famille-|laissee-/);
    const q = S.avancer(relu(r), 24);
    expect(q.simulation!.chantiers).toEqual([]);
    expect(S.maisonsVides(q).map((m) => m.maisonId)).toContain(r.maisons.at(-1)!.id);
    
    expect(S.lireLaissees(q)).toEqual([]);
    expect(S.avecFamilles({ ...q, simulation: { ...q.simulation!, familles: { ...q.simulation!.familles!, familles: [] } } }).maisons).toHaveLength(q.maisons.length);
    verifierComptes(q);
  }, 60_000);
  it('passé un an, la première famille qui passe la prend et s’y installe d’elle-même, sans rebâtir', () => {
    let e = partis();
    const [l] = S.lireLaissees(e);
    for (let j = 0; j < 47; j++) { e = S.avancer(e, 24); expect(S.lireLaissees(e).some((x) => x.id === l!.id), `jour ${j}`).toBe(true); }
    e = jusqua(e, (x) => !S.lireLaissees(x).length, 24 * 60, 6);
    const f = familles(e).find((x) => x.maison?.id === 'famille-1/maison')!;
    expect(f).toMatchObject({ etape: 'emmenage', terre: { facon: 'loue' } });
    expect(f.id).not.toBe('famille-1');
    expect(f.exterieurs![0]!.texte).toBe(`Les ${f.nom}`);
    e = jusqua(e, (x) => familles(x).some((y) => y.id === f.id && y.compte), 24 * 4);
    expect(S.gens(e).filter((g) => g.famille === f.id)).toHaveLength(f.membres.length);
    const pieces = bourses(e) - village(e).livre.piecesVenues + village(e).livre.piecesParties + village(e).livre.piecesVersees - village(e).livre.piecesRecues;
    // Ce qu'il a payé est parti avec les anciens.
    expect(pieces).toBeCloseTo(-village(e).livre.piecesRachat, 6);
  }, 120_000);
});

describe('acheter une terre à crédit', () => {
  it('un tiers comptant, le reste en deux ans sur la récolte : la plupart peuvent acheter, et l’avoir ne saute pas', () => {
    const e = quandIlsAttendent(domaine().e);
    const f = premiere(e);
    const { pre } = domaine();
    const p = { x: pre.x + 3, y: pre.y + 3, l: 12, h: Math.ceil(f.surface / 12) };
    const riche = (b: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, familles: [{ ...f, bourse: b }] } } });
    const t = S.trierParcelle(riche(300), f.id, p)!;
    expect(t.comptant).toBe(Math.ceil(t.prix / 3));
    expect(t.peutAcheter).toBe(true);
    expect(refus(S.installerFamille(riche(60), f.id, 'vendue', p))).toMatch(/le tiers du prix/);
    const r = ok(S.installerFamille(riche(300), f.id, 'vendue', p));
    expect(r.avis).toMatch(/tout de suite, et \d+ sur leur récolte, en deux ans/);
    expect(r.etat.simulation!.pieces - e.simulation!.pieces).toBe(t.comptant);
    expect(Math.abs(S.avoirDe(r.etat).total - S.avoirDe(riche(300)).total)).toBeLessThan(S.avoirDe(e).total * 0.03);
    // Deux ans, à peu près, et plus rien n'est dû ; et jamais de loyer.
    let q = auRang(jusqua(r.etat, (x) => !!premiere(x).compte), 2, 6);
    const du = premiere(q).terre!.du!;
    expect(du).toBe(t.prix - t.comptant);
    const avant = porte(q);
    const { e: fin, j } = jours(q, 48 * 3, (x) => premiere(x).terre?.du === undefined);
    q = fin;
    expect(j).toBeGreaterThan(80);
    expect(j).toBeLessThan(115);
    expect(porte(q) - avant).toBeGreaterThan(du - 25);
    expect(porte(q) - avant).toBeLessThanOrEqual(du + 1e-6);
    expect(S.lireFamilles(q)!.familles[0]!.loyerDit).toBe('Pas de loyer : ils sont chez eux.');
  }, 120_000);
  it('une maison à soi se vend de la même façon', () => {
    const e = quandIlsAttendent(domaine().e);
    const { vide } = domaine();
    const f = premiere(e);
    const v = S.venteMaison(e, f.id, vide)!;
    const riche = { ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, familles: [{ ...f, bourse: v.comptant + 10 }] } } };
    const r = ok(S.logerFamille(riche, f.id, vide, true)).etat;
    expect(r.simulation!.pieces - e.simulation!.pieces).toBe(v.comptant);
    expect(premiere(r)).toMatchObject({ bourse: 10, terre: { vendue: true, prix: v.prix, du: v.prix - v.comptant } });
    expect(Math.abs(S.avoirDe(r).total - S.avoirDe(e).total)).toBeLessThan(S.avoirDe(e).total * 0.03);
  });
});

describe('une maison vendue, puis laissée', () => {
  it('se rachète, ou passe à une autre famille qui y dort dès le premier soir', () => {
    const e = quandIlsAttendent(domaine().e);
    const { vide } = domaine();
    const f = premiere(e);
    const riche = { ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, familles: [{ ...f, bourse: 5000 }] } } };
    let q = jusqua(ok(S.logerFamille(riche, f.id, vide, true)).etat, (x) => !!premiere(x).compte, 48);
    q = regler(auRang(q, 2, 6), { part: { pas: q.simulation!.pas, cause: 'malheur' }, triste: 20, bonheur: 5 });
    q = jours(q, 4, (x) => S.lireLaissees(x).length > 0).e;
    const [l] = S.lireLaissees(q);
    expect(l).toMatchObject({ maisonId: vide });
    // Encore à eux : ni lit pour tes gens, ni maison vide, ni démolition.
    expect(S.maisonsVides(q).map((m) => m.maisonId)).not.toContain(vide);
    const r = ok(S.racheterMaison(q, l!.id)).etat;
    expect(r.maisons).toHaveLength(q.maisons.length);
    expect(S.maisonsVides(jusqua(r, (x) => !familles(x).length, 48)).map((m) => m.maisonId)).toContain(vide);
    expect(S.avoirDe(r).familles.maisons).toBeGreaterThan(S.avoirDe(q).familles.maisons);
    // Un an a passé : quelqu'un d'autre s'y installe.
    const vieille = { ...q, simulation: { ...q.simulation!, familles: { ...q.simulation!.familles!, laissees: q.simulation!.familles!.laissees!.map((x) => ({ ...x, depuis: x.depuis - 50 * 1440 })) } } };
    const n = jusqua(vieille, (x) => familles(x).some((y) => y.terre?.maisonId === vide && y.etape === 'installee'), 24 * 60);
    const nuit = jusqua(n, (x) => x.horloge.heure > 23 && x.horloge.heure < 23.9, 30, 0.5);
    const siens = S.gens(nuit).filter((g) => g.famille === familles(nuit).find((y) => y.terre?.maisonId === vide)!.id);
    expect(siens.length).toBeGreaterThan(1);
    expect(siens.every((g) => g.pose === 'dort' && g.maisonId === vide)).toBe(true);
  }, 60_000);
});

describe('A4, les impôts, l’estime et la réputation', () => {
  /** Six familles, une année ordinaire, sans rien changer. */
  const annee = (t: number): { restent: number; premier: number | null; verse: number; estime: number; reputation: number } => {
    // Tout le monde part de l'ordinaire.
    let q = taux(auDebutDe(unVillage(6), 'ordinaire'), t);
    q = { ...q, simulation: { ...q.simulation!, familles: { ...q.simulation!.familles!, village: { ...village(q), estime: 50, reputation: 50 } } } };
    const depart = porte(q);
    let premier: number | null = null;
    for (let j = 0; j < 48; j++) { q = S.avancer(q, 24); if (premier === null && (q.simulation!.familles!.village!.partis?.length ?? 0)) premier = j; }
    return { restent: familles(q).filter((f) => f.compte && f.numero <= 6).length, premier, verse: porte(q) - depart, estime: village(q).estime, reputation: village(q).reputation };
  };
  it('0, 10, 30, 60 et 100 % pendant un an, avec six familles', () => {
    const r = Object.fromEntries([0, 10, 30, 60, 100].map((t) => [t, annee(t)])) as Record<number, ReturnType<typeof annee>>;
    expect(r[0]).toMatchObject({ restent: 6, premier: null, verse: 0 });
    expect(r[0]!.estime).toBeGreaterThan(85);
    expect(r[10]).toMatchObject({ restent: 6, premier: null });
    expect(r[10]!.verse).toBeGreaterThan(440);
    expect(r[10]!.verse).toBeLessThan(760);
    expect(r[10]!.estime).toBeGreaterThan(60);
    // À trente, c'est lourd : presque tout le monde tient la première année, et l'estime baisse.
    expect(r[30]!.restent).toBeGreaterThanOrEqual(5);
    expect(r[30]!.verse).toBeGreaterThan(r[10]!.verse * 2.4);
    expect(r[30]!.estime).toBeLessThan(50);
    expect(r[60]!.restent).toBe(0);
    expect(r[60]!.premier!).toBeLessThan(24);
    expect(r[100]!.restent).toBe(0);
    expect(r[100]!.premier!).toBeLessThan(9);
    // Prendre plus ne rapporte pas plus : à cent, on ne touche qu'une fois.
    expect(r[100]!.verse).toBeLessThan(r[30]!.verse);
    expect(r[60]!.reputation).toBeLessThan(30);
    expect(r[100]!.reputation).toBeLessThan(r[60]!.reputation + 1);
  }, 400_000);
  it('la page prévient avant de valider, et ne change rien tant qu’on n’applique pas', () => {
    const e = auDebutDe(unVillage(6), 'ordinaire');
    const dix = S.essayerImpots(e, { loyer: 10 });
    expect(dix.parAn).toBeGreaterThan(500);
    expect(dix.parAn).toBeLessThan(760);
    expect(dix).toMatchObject({ jugement: 'supportable', partiraient: 0, premiere: null });
    expect(dix.alerte).toBeUndefined();
    const cent = S.essayerImpots(e, { loyer: 100 });
    expect(cent).toMatchObject({ jugement: 'insoutenable', partiraient: 6 });
    expect(cent.premiere!).toBeLessThanOrEqual(2);
    expect(cent.alerte).toMatch(/À 100 %, l’impôt ruine tes gens. Les 6 familles partiraient, la première dans 2 jours/);
    expect(S.lireImpots(e)).toMatchObject({ impots: [{ id: 'loyer', taux: 10 }], familles: 6 });
  }, 120_000);
  it('petite noblesse : la taille se lève même sur une terre vendue, le loyer jamais', () => {
    const loue = auRang(auDebutDe(unVillage(), 'ordinaire'), 5, 21);
    const vendu = { ...loue, simulation: { ...loue.simulation!, familles: { ...loue.simulation!.familles!, familles: familles(loue).map((f) => ({ ...f, terre: { ...f.terre!, facon: 'vendue' as const, prix: 400 } })) } } };
    expect(S.lireImpots(loue)!.impots.map((i) => i.id)).toEqual(['loyer', 'taille']);
    const v = S.essayerImpots(vendu, { loyer: 20, taille: 10 });
    expect(v.lignes.loyer).toBeUndefined();
    expect(v.poids).toBeCloseTo(10, 6);
    expect(S.essayerImpots(loue, { loyer: 20, taille: 10 }).poids).toBeCloseTo(28, 6);
  }, 60_000);
  it('faire grâce : douze jours sans rien prendre, et quinze points d’estime d’un coup', () => {
    const e = taux(auDebutDe(unVillage(6), 'ordinaire'), 20);
    const r = ok(S.faireGrace(e)).etat;
    expect(village(r).estime - village(e).estime).toBeCloseTo(Math.min(15, 100 - village(e).estime), 6);
    expect(refus(S.faireGrace(r))).toMatch(/déjà grâce/);
    const apres = jours(r, 11).e;
    expect(porte(apres)).toBe(porte(r));
    expect(porte(jours(apres, 9).e)).toBeGreaterThan(porte(r));
    expect(S.lireEstime(r)!.monteEstime.map((x) => x.quoi)).toContain('Tu as fait grâce');
  }, 120_000);
  it('monter puis baisser : la colère retombe, et ceux qui allaient partir restent', () => {
    let e = taux(auDebutDe(unVillage(), 'ordinaire'), 60);
    const monte = jours(e, 20, (q) => !!compte(q).part);
    e = monte.e;
    expect(compte(e).part).toMatchObject({ cause: 'impots' });
    expect(S.alertes(e).find((a) => a.id.startsWith('famille_part:'))?.phrase).toMatch(/l’impôt est trop lourd/);
    const colere = compte(e).colere;
    e = jours(taux(e, 10), 2).e;
    expect(compte(e).part).toBeUndefined();
    e = jours(e, 40).e;
    expect(compte(e).colere).toBeLessThan(colere);
    expect(compte(e).bonheur).toBeGreaterThan(70);
    expect(familles(e).filter((f) => f.compte)).toHaveLength(1);
  }, 60_000);
  it('mal vu, on reçoit moins de familles et le marchand saute des passages ; ordinaire, rien ne change', () => {
    const e = unVillage();
    const vu = (estime: number, reputation: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, village: { ...village(e), estime, reputation } } } });
    expect(S.lireEstime(vu(50, 50))!.effets).toEqual(['Les familles viennent comme partout ailleurs.']);
    expect(S.lireEstime(vu(50, 10))!.effets.join(' ')).toMatch(/viennent moins.*saute certains passages/);
    expect(S.lireEstime(vu(95, 95))!.effets.join(' ')).toMatch(/viennent plus vite.*meilleurs prix/);
    expect(S.lireCommerce(vu(50, 50))!.faveur).toEqual({ achat: 1, vente: 1 });
    expect(S.lireCommerce(vu(100, 100))!.faveur.vente).toBeCloseTo(1.1, 6);
  });
});

describe('les restes : la vraie date du marchand, le cadeau à leur goût, le renvoi', () => {
  it('le jour annoncé est celui où il vient vraiment, bien ou mal vu', () => {
    // Une réputation figée : on regarde les passages, pas l'oubli.
    const mal = (e: EtatJeu, reputation: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, village: { ...village(e), reputation } } } });
    const la = (e: EtatJeu): boolean => e.simulation!.personnes.some((p) => p.etal);
    for (const reputation of [100, 50, 45, 30, 10, 0]) {
      let q = mal(unVillage(), reputation);
      for (let n = 0; n < 2; n++) {
        while (la(q)) q = mal(S.avancer(q, 4), reputation);
        const promis = Math.floor(q.horloge.jour!) + S.lireCommerce(q)!.dans;
        for (let k = 0; k < 60 * 6 && !la(q); k++) q = mal(S.avancer(q, 4), reputation);
        expect([reputation, n, Math.floor(q.horloge.jour!)]).toEqual([reputation, n, promis]);
      }
      if (reputation >= 45) for (let j = 0; j < 96; j++) expect(S.prochainPassage(j + 0.1, reputation)).toEqual(S.prochainPassage(j + 0.1));
      else expect([...Array(96)].some((_, j) => S.prochainPassage(j + 0.1, reputation).dans > S.prochainPassage(j + 0.1).dans)).toBe(true);
    }
  }, 120_000);
  it('un cadeau à leur goût compte double, une fois ; il faut l’avoir', () => {
    const e = regler(unVillage(), { bonheur: 50 }, { gouts: { couleur: 'bleu', aime: 'lumiere' } });
    expect(refus(S.offrirCadeau(e, 'famille-1'))).toMatch(/4 bougies/);
    const p = e.simulation!.personnes[0]!;
    const garni = donner(e, 'bougies', 6, p);
    const [don, offre] = [ok(S.donnerVivres(garni, 'famille-1')).etat, ok(S.offrirCadeau(garni, 'famille-1')).etat];
    expect([compte(don).bonheur, compte(offre).bonheur]).toEqual([60, 70]);
    expect(village(offre).estime - 50).toBeCloseTo(2 * (village(don).estime - 50), 6);
    expect(refus(S.offrirCadeau(offre, 'famille-1'))).toMatch(/dernier cadeau/);
    expect(relu(offre)).toEqual(offre);
    verifierComptes(offre, 'offert');
    expect(greniers(offre)).toBeCloseTo(selonLeLivre(offre), 6);
  });
  it('renvoyée, elle a douze jours ; l’estime et la réputation baissent une seule fois ; chez elle, on ne la renvoie pas', () => {
    const e = unVillage();
    const r = ok(S.renvoyerFamille(e, 'famille-1')).etat;
    expect([village(r).estime - village(e).estime, village(r).reputation - village(e).reputation]).toEqual([-9, -4]);
    expect(refus(S.renvoyerFamille(r, 'famille-1'))).toMatch(/déjà dit/);
    expect(S.lireFamilles(r)!.familles[0]!.compte!.part!.phrase).toMatch(/12 jours : tu les as renvoyés/);
    expect(relu(r)).toEqual(r);
    const f = jours(r, 14, (x) => !familles(x).some((y) => y.compte));
    expect([12, 13]).toContain(f.j);
    expect(village(f.e).reputation).toBeGreaterThan(village(r).reputation - 0.01);
    expect(refus(S.renvoyerFamille(regler(e, {}, { terre: { ...premiere(e).terre!, facon: 'vendue', prix: 200 } }), 'famille-1'))).toMatch(/chez eux/);
  }, 60_000);
});

describe('A5, les lieux communs', () => {
  /** Un four à pain dans ta maison vide, à dix mètres du puits : la zone va de l'un à l'autre. */
  const avecFour = (e: EtatJeu): EtatJeu => {
    const { o } = domaine();
    for (let x = 27; x < 32; x += 0.25) for (const y of [3, 5.8]) { const r = M.poserMeuble(e, { type: 'four_pain', point: { x: o.x + x, y: o.y + y }, angle: 0 }); if (r.ok && r.etat.meubles.at(-1)!.maisonId === domaine().vide) return batiTout(r.etat); }
    throw new Error('Pas de place pour le four.');
  };
  const place = (): { x: number; y: number; l: number; h: number } => ({ x: domaine().puits.x - 2, y: domaine().puits.y - 5, l: 20, h: 9 });
  it('zone peinte : le puits et le four servent à tous tant qu’ils y sont ; effacée, à personne', () => {
    const f = avecFour(unVillage());
    const e = f.simulation!.terres ? f : ok(S.activerTerres(f)).etat;
    const quoi = (x: EtatJeu): string[] => S.lireCommuns(x)!.lieux.map((l) => l.quoi).sort();
    expect(quoi(e)).toEqual(['four', 'puits']);
    const id = e.simulation!.terres!.liste.find((t) => t.sorte === 'commune')!.id;
    expect(quoi(ok(S.effacerTerre(e, id)).etat)).toEqual([]);
    const { x, y } = domaine().puits;
    const autour = Array.from({ length: 9 }, (_, k) => ({ x: Math.floor(x) - 1 + (k % 3), y: Math.floor(y) - 1 + Math.floor(k / 3) }));
    expect(quoi(ok(S.peindreTerre(e, { id, sorte: 'commune', cases: autour })).etat)).toEqual(['puits']);
  });
  it('trace une zone : le puits et ce qui s’y partage servent à tous ; trop petite, trop grande ou sur une famille, c’est refusé', () => {
    // Le rectangle d'avant : une partie sans zones peintes (`terres.test.ts` pour les autres).
    const f = avecFour(unVillage());
    const { terres: _t, ...simulation } = f.simulation!;
    const e: EtatJeu = { ...f, simulation };
    const p = place();
    expect(S.trierZone(e, p).lieux.map((x) => x.quoi).sort()).toEqual(['four', 'puits']);
    expect(S.trierZone(e, { ...p, l: 1, h: 2 }).raison).toMatch(/plus grande/);
    expect(S.trierZone(e, { ...p, l: 30, h: 30 }).raison).toMatch(/trop grande/);
    const chez = premiere(e).terre!.parcelle!;
    expect(S.trierZone(e, { x: chez.x + 1, y: chez.y + 1, l: 4, h: 4 }).raison).toMatch(/terre d’une famille/);
    const r = ok(S.creerZoneCommune(e, p));
    expect(r.avis).toMatch(/servent maintenant à tout le village/);
    expect(refus(S.creerZoneCommune(r.etat, p))).toMatch(/déjà ici/);
    expect(relu(r.etat).simulation!.familles!.village!.zones).toEqual([{ id: 'zone-1', ...p }]);
    expect(S.lireCommuns(ok(S.retirerZoneCommune(r.etat, 'zone-1')).etat)!.lieux).toEqual([]);
  }, 60_000);
  it('un puits et un four communs plaisent, s’entretiennent à tour de rôle ; négligés, ils tombent en panne en quarante-huit jours, et cela se paie', () => {
    const p = place();
    const e = ok(S.creerZoneCommune(avecFour(auDebutDe(unVillage(), 'ordinaire')), p)).etat;
    const tenu = jours(e, 48).e;
    expect(S.lireCommuns(tenu)!.lieux.every((x) => x.etat === 1 && x.usagers === 1)).toBe(true);
    expect(S.lireCommuns(tenu)!.lieux[0]!.phrase).toMatch(/Au tour des/);
    expect(S.lireFamilles(tenu)!.familles[0]!.compte!.causes).toContainEqual({ quoi: 'Ils se servent des lieux communs', points: 4 });
    // Personne n'en a le cœur : la famille est malheureuse, année après année.
    let q = e;
    let panne: number | null = null;
    for (let j = 0; j < 60; j++) { q = S.avancer(regler(q, { bonheur: 10, triste: 0 }), 24); if (panne === null && S.lireCommuns(q)!.lieux.some((x) => x.panne)) panne = j + 1; }
    expect(panne).toBeGreaterThanOrEqual(47);
    expect(panne).toBeLessThanOrEqual(49);
    expect(S.alertes(q).find((a) => a.id.startsWith('famille_panne:'))?.phrase).toMatch(/en panne/);
    // En panne, elle gagne douze pour cent de moins avec deux lieux, et l'estime baisse.
    const gagne = (x: EtatJeu): number => { const a = regler(x, { bonheur: 10, triste: 0 }); return village(S.avancer(a, 24)).livre.produit - village(a).livre.produit; };
    const sain: EtatJeu = { ...q, simulation: { ...q.simulation!, familles: { ...q.simulation!.familles!, village: { ...village(q), communs: {} } } } };
    let [x, y]: [EtatJeu, EtatJeu] = [q, sain];
    if (gagne(y) === 0) [x, y] = [S.avancer(x, 24), S.avancer(y, 24)];
    expect(gagne(x) / gagne(y)).toBeCloseTo(0.88, 6);
    expect(S.lireEstime(q)!.baisseEstime.some((l) => /en panne/.test(l.quoi))).toBe(true);
    // Le joueur le remet en état.
    const id = S.lireCommuns(q)!.lieux[0]!.id;
    const garni = donner(donner(q, 'bois', 20, { x: domaine().o.x + 12, y: domaine().o.y + 9 }), 'pierre', 20, { x: domaine().o.x + 13, y: domaine().o.y + 9 });
    const r = ok(S.reparerCommun(garni, id)).etat;
    expect(S.lireCommuns(r)!.lieux.find((l) => l.id === id)).toMatchObject({ etat: 1, panne: false });
    verifierComptes(r);
  }, 120_000);
});
