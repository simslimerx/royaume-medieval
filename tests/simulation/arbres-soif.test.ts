import { beforeAll, describe, expect, it } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import { CROISSANCE } from '../../src/donnees/croissance';
import type { EtatJeu, ExterieurPose } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import { ageDe, croissanceAu, croissanceDe, mouiller } from '../../src/modele/croissance';
import * as S from '../../src/simulation';
import type { JeuneEau, Personne } from '../../src/simulation/contrat';
import { actionsSur } from '../../src/simulation';
import { brancher, nouvelle, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Par temps sec, un jeune arbre a soif et prend du retard ; la pluie ou un seau l'arrête. */
const S0 = CROISSANCE.soif;
const JOUR = 100;
const CLE = 'w:arbres';
let base: EtatJeu;
beforeAll(() => { brancher(); base = allumer(nouvelle(1), true); }, 60_000);
/** `n` arbres assoiffés, plantés il y a `age` jours, un puits à `loin` mètres (null : aucun), et `gens` employés. */
function verger(n: number, o: { loin?: number | null; gens?: number; age?: number; type?: string; jour?: number; eau?: Partial<JeuneEau> } = {}): EtatJeu {
  const { loin = 10, gens = 0, age = 40, type = 'pommier', jour = JOUR, eau = {} } = o;
  const d = M.carteDe(base)!.depart;
  const c = { x: Math.floor(d.x) + 14, y: Math.floor(d.y) + 14 };
  const arbres = Array.from({ length: n }, (_, i): ExterieurPose => ({ id: `a${i}`, type, modele: 0, graine: i, x: c.x + (i % 4) * 4, y: c.y + Math.floor(i / 4) * 4, angle: 0 }));
  const tout = [...arbres, ...(loin === null ? [] : [{ id: 'eau', type: 'puits', modele: 0, graine: 1, x: c.x - loin, y: c.y, angle: 0 }])];
  const sim = base.simulation!;
  const moi = sim.personnes[0]!;
  const faits = tout.map((e) => ({ id: e.id, genre: 'exterieur' as const, type: e.type, x: e.x, y: e.y, qualite: 1, ...(e.type === type && { plante: (jour - age) * 1440 }) }));
  return {
    ...base, exterieurs: [...base.exterieurs, ...tout], horloge: { ...base.horloge, jour, heure: 6 },
    simulation: {
      ...sim, pas: jour * 1440 + 360, faits: [...sim.faits!, ...faits], jeunes: arbres.map((a) => ({ id: a.id, mouille: jour * 1440, retard: 0, ...eau })),
      personnes: [moi, ...Array.from({ length: gens }, (_, i): Personne => ({ ...moi, id: `g${i}`, nom: `G${i}`, statut: 'solde', x: moi.x + i }))],
    },
  };
}
const eau = (e: EtatJeu, id = 'a0'): JeuneEau | undefined => e.simulation!.jeunes?.find((j) => j.id === id);
const boivent = (e: EtatJeu): number => e.simulation!.jeunes!.filter((j) => j.mouille > (JOUR + 2) * 1440).length;
const quiArrose = (e: EtatJeu): string[] => e.simulation!.personnes.filter((p) => p.activite.cle === CLE).map((p) => p.id);
/** Avance de deux minutes en deux minutes, et note qui a arrosé. */
function vivre(e: EtatJeu, heures: number, fini: (e: EtatJeu) => boolean = () => false): { e: EtatJeu; qui: Set<string>; ensemble: number } {
  const qui = new Set<string>();
  let ensemble = 0;
  for (let k = 0; k < heures * 30 && !fini(e); k++) { e = S.avancer(e, 1 / 30); const l = quiArrose(e); l.forEach((x) => qui.add(x)); ensemble = Math.max(ensemble, l.length); }
  return { e, qui, ensemble };
}

describe('le retard', () => {
  it('arrosé à temps, quatre ans ; jamais arrosé, six ans au pire, sans jamais rétrécir', () => {
    for (let plante = 0; plante < 2 * JOURS_ANNEE; plante += 2.5) {
      const jamais = { mouille: plante * 1440, retard: 0 };
      let avant = 0;
      for (let j = 0; j <= 6 * JOURS_ANNEE; j += 0.5) {
        const c = croissanceAu(plante, plante + j, jamais);
        expect(c.couronne).toBeGreaterThanOrEqual(avant);
        expect(c.taille).toBeLessThanOrEqual(croissanceAu(plante, plante + j).taille);
        avant = c.couronne;
      }
      expect(croissanceAu(plante, plante + 6 * JOURS_ANNEE + 0.01, jamais).taille).toBe(6);
      expect(croissanceAu(plante, plante + 5 * JOURS_ANNEE, jamais).taille).toBeLessThan(6);
      expect(croissanceAu(plante, plante + 4 * JOURS_ANNEE + 0.01, { mouille: 1e9, retard: 0 }).taille).toBe(6);
    }
  });
  it('lui donner de l’eau arrête le retard sans le rattraper, et ne le fait jamais reculer', () => {
    const plante = 5 * 1440;
    let [j, avant]: [JeuneEau, number] = [{ id: 'a', mouille: plante, retard: 0 }, 0];
    for (let t = plante; t < plante + 5 * JOURS_ANNEE * 1440; t += 1007) {
      if (t % 7 === 0) {
        const apres = mouiller(plante, j, t);
        const [x, y] = [croissanceAu(5, t / 1440, j), croissanceAu(5, t / 1440, apres)];
        expect(y.couronne).toBeGreaterThanOrEqual(x.couronne);
        expect(apres.retard).toBeGreaterThanOrEqual(j.retard);
        expect(y.adulte).toBeLessThanOrEqual(x.adulte + 1e-6);
        j = apres;
      }
      const c = croissanceAu(5, t / 1440, j).couronne;
      expect(c).toBeGreaterThanOrEqual(avant);
      avant = c;
    }
  });
  it('l’hiver, il n’a pas soif et ne perd rien', () => {
    const j = { mouille: 38 * 1440, retard: 0 };
    expect(croissanceAu(0, 45, j)).not.toHaveProperty('soif');
    expect(croissanceAu(0, 47.9, j).couronne).toBe(croissanceAu(0, 47.9).couronne);
    expect(croissanceAu(0, 49, j).soif).toBe(true);
  });
  it('un jeune fruitier resté trop longtemps assoiffé ne porte pas cette année-là ; adulte, il porte toujours', () => {
    const j = { mouille: 150 * 1440, retard: 0 };
    expect(croissanceAu(20, 151, j).fruits).toBeCloseTo(1 / 3);
    expect(croissanceAu(20, 152, j).fruits).toBe(0);
    // Arrosé ensuite, l'année est perdue ; la suivante, non.
    const apres = mouiller(20 * 1440, { id: 'a', ...j }, 152 * 1440);
    expect(apres.sec).toBe(3);
    expect(croissanceAu(20, 153, apres).fruits).toBe(0);
    expect(croissanceAu(20, 194, { ...apres, mouille: 195 * 1440 }).fruits).toBeGreaterThan(0);
    expect(croissanceAu(0, 6 * 48 + 1, { mouille: 0, retard: 0 }).fruits).toBe(1);
  });
});

describe('arroser', () => {
  it('seul, le personnage le fait de lui-même, un seau pour tant d’arbres, sans rien perdre ni créer', () => {
    const r = vivre(verger(S0.arbresParSeau + 1), 24, (e) => boivent(e) === S0.arbresParSeau + 1);
    expect(boivent(r.e)).toBe(S0.arbresParSeau + 1);
    expect([...r.qui]).toEqual([S.ID_JOUEUR]);
    verifierComptes(r.e);
    // Deux fois au puits : le premier seau n'allait pas au-delà.
    let [e, pleins, avant] = [verger(S0.arbresParSeau + 1), 0, 0];
    for (let k = 0; k < 24 * 60 && boivent(e) <= S0.arbresParSeau; k++) { e = S.avancer(e, 1 / 60); const s = e.simulation!.personnes[0]!.activite.reste ?? 0; if (s === S0.arbresParSeau && avant !== s) pleins++; avant = s; }
    expect(pleins).toBe(2);
  });
  it('les employés d’abord : à deux au plus, et le personnage ne s’en mêle pas', () => {
    const peu = vivre(verger(8, { gens: 3 }), 6);
    expect(peu.qui.has(S.ID_JOUEUR)).toBe(false);
    expect(peu.ensemble).toBe(1);
    expect(boivent(peu.e)).toBe(8);
    expect(vivre(verger(48, { gens: 3 }), 4).ensemble).toBeLessThanOrEqual(S0.personnes);
  });
  it('« Prendre le travail qui attend » décoché, il ne le prend pas ; arrêté dans les priorités, personne', () => {
    const e = verger(3);
    expect(vivre(ok(S.reglerTravailAuto(e, false)).etat, 4).qui.size).toBe(0);
    const g = verger(3, { gens: 2 });
    expect(vivre({ ...g, simulation: { ...g.simulation!, importances: { ...g.simulation!.importances, arroser: 0 } } }, 4).qui.size).toBe(0);
  });
  it('sans eau à portée, humides, l’hiver ou promis à la hache, il n’y a rien à arroser', () => {
    // Loin de tout puits, il reste la rive : ce pays en a-t-il une à portée ? Sinon, personne ne part.
    const sans = verger(3, { loin: null });
    const rive = S.eauLaPlusProche?.(sans, sans.exterieurs.at(-1)!, 80) ?? null;
    if (!rive) expect(vivre(sans, 3).qui.size).toBe(0);
    expect(vivre(verger(3, { eau: { mouille: (JOUR + 9) * 1440 } }), 3).qui.size).toBe(0);
    expect(vivre(verger(3, { jour: 90 }), 3).qui.size).toBe(0);
    expect(vivre(ok(S.designer(verger(1), { genre: 'abattre', exterieurId: 'a0' })).etat, 2).qui.size).toBe(0);
  });
  it('dit ce qu’il fait : « les jeunes arbres », ou le nom de l’arbre s’il est seul', () => {
    const dit = (e: EtatJeu): string => { const r = vivre(e, 6, (x) => quiArrose(x).length > 0); return S.gens(r.e).find((p) => p.id === S.ID_JOUEUR)!.phrase; };
    expect(dit(verger(3))).toMatch(/les jeunes arbres/);
    expect(dit(verger(1))).toMatch(/le pommier/);
    expect(dit(verger(1, { type: 'olivier' }))).toMatch(/l’olivier/);
  });
  it('en route avec son seau, il s’enregistre et reprend au même point ; le découpage du temps n’y change rien', () => {
    const { e } = vivre(verger(5), 8, (x) => (x.simulation!.personnes[0]!.activite.cle === CLE && (x.simulation!.personnes[0]!.activite.reste ?? 0) > 1));
    const relu = ok(M.deserialiser(M.serialiser(e)));
    expect(relu.reparations).toEqual([]);
    expect(relu.etat.simulation!.jeunes).toEqual(e.simulation!.jeunes);
    expect(relu.etat.simulation!.personnes[0]!.activite).toEqual(e.simulation!.personnes[0]!.activite);
    let petits = e;
    for (let k = 0; k < 6 * 12; k++) petits = S.avancer(petits, 1 / 12);
    const grand = S.avancer(relu.etat, 6);
    // L'heure, additionnée, n'a pas les mêmes décimales.
    expect({ ...petits, horloge: null }).toEqual({ ...grand, horloge: null });
  });
});

describe('la pluie et la mémoire', () => {
  it('elle arrose tout le monde ; sans météo, personne n’a soif', () => {
    // Un an sans que personne n'arrose : la pluie seule fait qu'il perd bien moins qu'à sec.
    const e0 = verger(2, { age: 0, jour: 96, eau: { mouille: 99 * 1440 } });
    let e: EtatJeu = { ...e0, simulation: { ...e0.simulation!, importances: { ...e0.simulation!.importances, arroser: 0 } } };
    const fois = new Set<number>();
    for (let k = 0; k < 38; k++) { e = S.avancer(e, 24); fois.add(eau(e)!.mouille); }
    expect(fois.size).toBeGreaterThan(5);
    expect(eau(e)!.retard).toBeGreaterThan(0);
    expect(eau(e)!.retard / 1440).toBeLessThan(18);
    const { meteo: _meteo, ...sans } = verger(1).simulation!;
    const sec = S.avancer({ ...verger(1), simulation: sans as typeof sans & { version?: never } } as EtatJeu, 24);
    expect(eau(sec)!.mouille).toBeGreaterThan((JOUR + 3) * 1440);
    expect(vivre(sec, 3).qui.size).toBe(0);
  }, 60_000);
  it('un arbre planté naît humide ; adulte, disparu, il quitte la mémoire ; un pays sans arbre planté ne retient rien', () => {
    expect(S.avancer(base, 30).simulation).not.toHaveProperty('jeunes');
    const { jeunes: _jeunes, ...sim } = verger(1).simulation!;
    const ne = S.avancer({ ...verger(1), simulation: sim }, 2);
    expect(eau(ne)!.mouille).toBeGreaterThan((JOUR + S0.jours) * 1440);
    expect(S.avancer(verger(1, { age: 400 }), 2).simulation).not.toHaveProperty('jeunes');
    // Ceux d'avant, sans date : jamais de soif.
    const v = verger(1);
    const vieux = S.avancer({ ...v, simulation: { ...sim, faits: sim.faits!.map(({ plante: _p, ...f }) => f) } }, 24);
    expect(vieux.simulation).not.toHaveProperty('jeunes');
    expect(ageDe(vieux, 'a0')).toBeNull();
    // Arraché : il quitte la mémoire avec son ouvrage, et « Annuler » le rend avec son retard.
    const avec = verger(2, { eau: { retard: 5000 } });
    const ote = S.avancer(ok(M.supprimerExterieur(avec, 'a0')).etat, 2);
    expect(eau(ote)?.retard).toBe(5000);
    expect(eau(S.avancer(ote, 12))).toBeUndefined();
  }, 60_000);
  it('le retard compte partout : bois, taille et dessin', () => {
    const [sain, tard] = [verger(1, { age: 48, eau: { mouille: 1e7 } }), verger(1, { age: 48, eau: { mouille: 1e7, retard: 11 * 1440 } })];
    expect(croissanceDe(sain, 'a0')!.taille).toBe(2);
    expect(croissanceDe(tard, 'a0')!.taille).toBe(1);
    const bois = (e: EtatJeu) => actionsSur(e, { exterieurId: 'a0' }).find((x) => x.id === 'couper');
    expect(JSON.stringify(bois(sain))).not.toBe(JSON.stringify(bois(tard)));
  });
});
