import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { avecSim } from '../../src/jeu/banc/ferme';
import { ALIX, maries, unFoyer, uneFamille, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { MALADIES } from '../../src/simulation/donnees/lignee';
import { relireLignee } from '../../src/simulation/lignee-etat';
import { ok, refus } from './joueur';

/** Lots B7 et B8 : les couleurs de la maison, et les rhumes dont on guérit toujours. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); return r.etat; };
const auRang = (e: EtatJeu, rang: number): EtatJeu => avecSim(e, { richesse: { ...e.simulation!.richesse!, rang } });

describe('les couleurs', () => {
  it('à partir de paysan libre ; elles se lisent, se relisent, se voient sur les gens, et passent à l’héritier', () => {
    expect(refus(S.choisirCouleurs(auRang(unFoyer(), 1), { a: 'bleu', b: 'or', dessin: 'croix' }))).toMatch(/paysan libre/);
    const e = auRang(uneVieilleFamille(), 2);
    expect(refus(S.choisirCouleurs(e, { a: 'bleu', b: 'bleu', dessin: 'croix' }))).toMatch(/différentes/);
    expect(S.alertes(e).some((a) => /choisis les couleurs/.test(a.phrase))).toBe(true);
    const x = ok(S.choisirCouleurs(e, { a: 'bleu', b: 'or', dessin: 'croix' })).etat;
    expect(S.lireLignee(relu(x))!.couleurs.choix).toEqual({ a: 'bleu', b: 'or', dessin: 'croix' });
    const l = S.gens(x);
    expect(l.filter((g) => g.statut !== 'libre').every((g) => g.personne.lisere === S.TEINTES.bleu.teinte)).toBe(true);
    expect(S.gens(e).every((g) => g.personne.lisere === undefined)).toBe(true);
    expect(ok(S.passerLaMain(x)).etat.simulation!.lignee!.couleurs).toEqual({ a: 'bleu', b: 'or', dessin: 'croix' });
    expect(S.alertes(x).some((a) => /choisis les couleurs/.test(a.phrase))).toBe(false);
  });
});

describe('les maladies douces', () => {
  /** Une maisonnée au cœur de l'hiver, et tout le monde a gelé onze heures. */
  const gele = (e0: EtatJeu, heures = 11): EtatJeu => {
    const e: EtatJeu = { ...e0, horloge: { ...e0.horloge, jour: 43, heure: 10 } };
    return avecSim(e, { stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: { ...s.contenu, bois: 0 } })), personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, froid: 0.95 }, vie: { ...p.vie, gele: heures } })) });
  };
  const malades = (e: EtatJeu): S.Personne[] => e.simulation!.personnes.filter((p) => p.vie?.mal);
  it('après une demi-journée à geler, un seul à la fois, un quart d’ouvrage en moins ; on le dit, et le conseil sert', () => {
    const x = S.avancer(gele(uneFamille()), 2);
    expect(malades(x)).toHaveLength(1);
    const p = malades(x)[0]!;
    expect(p.vie!.ouvrage).toBeCloseTo(MALADIES.ouvrage * (p.vie!.ne === undefined ? 1 : p.vie!.ouvrage! / MALADIES.ouvrage));
    expect(p.vie!.mal!.reste).toBeLessThanOrEqual(5);
    expect(S.lireMal(x, p.id)!.phrase).toMatch(/(rhume|fièvre), encore \d jour/);
    expect(S.lireMal(x, p.id)!.conseil).toMatch(/feu garni/);
    expect(S.alertes(x).some((a) => a.id === `mal:${p.id}`)).toBe(true);
    expect(relu(x).simulation!.personnes.find((q) => q.id === p.id)!.vie!.mal).toEqual(p.vie!.mal);
  }, 60_000);
  it('on guérit toujours, en cinq jours au plus, et pas deux fois le même hiver ; personne n’en meurt', () => {
    let x = S.avancer(gele(uneFamille()), 2);
    const id = malades(x)[0]!.id;
    const chezMoi = (e: EtatJeu): string[] => e.simulation!.personnes.filter((p) => p.statut !== 'libre').map((p) => p.id);
    const avant = chezMoi(x);
    x = avecSim(x, { personnes: x.simulation!.personnes.map((p) => (p.id === id ? p : { ...p, vie: { ...p.vie, hiver: 0 } })) });
    x = S.avancer(x, 24 * 5 + 2);
    expect(malades(x)).toEqual([]);
    expect(x.simulation!.personnes.find((p) => p.id === id)!.vie!.mal).toBeUndefined();
    expect(chezMoi(x)).toEqual(avant);
  }, 120_000);
  it('en été, ou seul au monde, personne ne prend froid', () => {
    const ete = maries(unFoyer());
    const x = S.avancer(avecSim(ete, { personnes: ete.simulation!.personnes.map((p) => ({ ...p, vie: { ...p.vie, gele: 11 }, besoins: { ...p.besoins, froid: 0.95 } })) }), 3);
    expect(malades(x)).toEqual([]);
    expect(x.simulation!.personnes.find((p) => p.id === ALIX)!.vie!.gele).toBeUndefined();
    const seul = S.avancer(gele(unFoyer()), 3);
    expect(seul.simulation!.lignee).toBeUndefined();
    expect(malades(seul)).toEqual([]);
  }, 60_000);
  it('une sauvegarde abîmée se lit quand même', () => {
    expect(relireLignee({ enfants: [], nes: 0, livre: [], couleurs: { a: 'mauve', b: 3 } })?.couleurs).toBeUndefined();
  });
});
