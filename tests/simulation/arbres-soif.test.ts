import { beforeAll, describe, expect, it } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import { CROISSANCE } from '../../src/donnees/croissance';
import type { EtatJeu, ExterieurPose } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import { ageDe, croissanceAu, croissanceDe, mouiller } from '../../src/modele/croissance';
import * as S from '../../src/simulation';
import type { JeuneEau, Parcelle, Personne } from '../../src/simulation/contrat';
import { actionsSur } from '../../src/simulation';
import { EAU } from '../../src/simulation/donnees/eau';
import { periodesSeches } from '../../src/simulation/eau';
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
  it('le personnage n’arrose jamais rien sans ordre, ni champ ni arbre, même « Prendre le travail qui attend » coché', () => {
    const e = verger(3);
    expect(e.simulation!.travailSeul).not.toBe(false);
    expect(vivre(e, 12).qui.size).toBe(0);
    // Avec des employés trop peu nombreux non plus.
    expect(vivre(verger(48, { gens: 1 }), 12).qui.has(S.ID_JOUEUR)).toBe(false);
  });
  it('un employé le fait de lui-même, un seau pour tant d’arbres, sans rien perdre ni créer', () => {
    const r = vivre(verger(S0.arbresParSeau + 1, { gens: 1 }), 24, (e) => boivent(e) === S0.arbresParSeau + 1);
    expect(boivent(r.e)).toBe(S0.arbresParSeau + 1);
    expect([...r.qui]).toEqual(['g0']);
    verifierComptes(r.e);
    // Deux fois au puits : le premier seau n'allait pas au-delà.
    let [e, pleins, avant] = [verger(S0.arbresParSeau + 1, { gens: 1 }), 0, 0];
    for (let k = 0; k < 24 * 60 && boivent(e) <= S0.arbresParSeau; k++) { e = S.avancer(e, 1 / 60); const { cle, reste } = e.simulation!.personnes[1]!.activite; const s = cle === CLE ? (reste ?? 0) : 0; if (s === S0.arbresParSeau && avant !== s) pleins++; avant = s; }
    expect(pleins).toBe(2);
  });
  it('les employés d’abord : à deux au plus, et le personnage ne s’en mêle pas', () => {
    const peu = vivre(verger(8, { gens: 3 }), 6);
    expect(peu.qui.has(S.ID_JOUEUR)).toBe(false);
    expect(peu.ensemble).toBe(1);
    expect(boivent(peu.e)).toBe(8);
    expect(vivre(verger(48, { gens: 3 }), 4).ensemble).toBeLessThanOrEqual(S0.personnes);
  });
  it('arrêté dans les priorités, personne', () => {
    const g = verger(3, { gens: 2 });
    expect(vivre({ ...g, simulation: { ...g.simulation!, importances: { ...g.simulation!.importances, arroser: 0 } } }, 4).qui.size).toBe(0);
  });
  it('sans eau à portée, humides, l’hiver ou promis à la hache, il n’y a rien à arroser', () => {
    // Loin de tout puits, il reste la rive : ce pays en a-t-il une à portée ? Sinon, personne ne part.
    const sans = verger(3, { loin: null, gens: 1 });
    const rive = S.eauLaPlusProche?.(sans, sans.exterieurs.at(-1)!, 80) ?? null;
    if (!rive) expect(vivre(sans, 3).qui.size).toBe(0);
    expect(vivre(verger(3, { gens: 1, eau: { mouille: (JOUR + 9) * 1440 } }), 3).qui.size).toBe(0);
    expect(vivre(verger(3, { jour: 90, gens: 1 }), 3).qui.size).toBe(0);
    expect(vivre(ok(S.designer(verger(1, { gens: 1 }), { genre: 'abattre', exterieurId: 'a0' })).etat, 2).qui.size).toBe(0);
  });
  it('dit ce qu’il fait : « les jeunes arbres », ou le nom de l’arbre s’il est seul', () => {
    const dit = (e: EtatJeu): string => { const r = vivre(e, 6, (x) => quiArrose(x).length > 0); return S.gens(r.e).find((p) => p.id === 'g0')!.phrase; };
    expect(dit(verger(3, { gens: 1 }))).toMatch(/les jeunes arbres/);
    expect(dit(verger(1, { gens: 1 }))).toMatch(/le pommier/);
    expect(dit(verger(1, { type: 'olivier', gens: 1 }))).toMatch(/l’olivier/);
  });
  it('en route avec son seau, il s’enregistre et reprend au même point ; le découpage du temps n’y change rien', () => {
    const { e } = vivre(verger(5, { gens: 1 }), 8, (x) => (x.simulation!.personnes[1]!.activite.cle === CLE && (x.simulation!.personnes[1]!.activite.reste ?? 0) > 1));
    const relu = ok(M.deserialiser(M.serialiser(e)));
    expect(relu.reparations).toEqual([]);
    expect(relu.etat.simulation!.jeunes).toEqual(e.simulation!.jeunes);
    expect(relu.etat.simulation!.personnes[1]!.activite).toEqual(e.simulation!.personnes[1]!.activite);
    let petits = e;
    for (let k = 0; k < 6 * 12; k++) petits = S.avancer(petits, 1 / 12);
    const grand = S.avancer(relu.etat, 6);
    // L'heure, additionnée, n'a pas les mêmes décimales.
    expect({ ...petits, horloge: null }).toEqual({ ...grand, horloge: null });
  });
});

describe('l’ordre « Arroser »', () => {
  const N = S0.arbresParSeau;
  const ordonner = (e: EtatJeu, id: string, qui = S.ID_JOUEUR): EtatJeu => ok(S.ordonner(e, qui, { genre: 'arroser_arbre', exterieurId: id })).etat;
  const refus = (e: EtatJeu, id = 'a0'): string => { const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'arroser_arbre', exterieurId: id }); return r.ok ? '' : r.raison; };
  const ordres = (e: EtatJeu, id = S.ID_JOUEUR) => e.simulation!.personnes.find((p) => p.id === id)!.ordres;
  const cles = (e: EtatJeu, heures: number, fini: (e: EtatJeu) => boolean): { e: EtatJeu; premier?: string } => {
    let premier: string | undefined;
    for (let k = 0; k < heures * 30 && !fini(e); k++) { e = S.avancer(e, 1 / 30); premier ??= e.simulation!.jeunes!.find((j) => j.mouille > (JOUR + 2) * 1440)?.id; }
    return { e, ...(premier !== undefined && { premier }) };
  };
  it('case décochée et sans employé : l’arbre demandé d’abord, puis ses voisins, un seul seau, et c’est fini', () => {
    const e = ordonner(ok(S.reglerTravailAuto(verger(N + 3), false)).etat, 'a5');
    const r = cles(e, 14, (x) => !ordres(x).length);
    expect(r.premier).toBe('a5');
    expect(boivent(r.e)).toBe(N);
    expect(ordres(r.e)).toHaveLength(0);
    // Il ne retourne pas au puits de lui-même.
    expect(boivent(S.avancer(r.e, 5))).toBe(N);
    verifierComptes(r.e);
  });
  it('les voisins sont tout près : un arbre loin de là attend', () => {
    const e = verger(3);
    const loin = { ...e, exterieurs: e.exterieurs.map((x) => (x.id === 'a2' ? { ...x, y: x.y + S0.voisins + 6 } : x)), simulation: { ...e.simulation!, travailSeul: false as const, faits: e.simulation!.faits!.map((f) => (f.id === 'a2' ? { ...f, y: f.y + S0.voisins + 6 } : f)) } };
    const r = cles(ordonner(loin, 'a0'), 10, (x) => !ordres(x).length);
    expect(eau(r.e, 'a1')!.mouille).toBeGreaterThan((JOUR + 2) * 1440);
    expect(eau(r.e, 'a2')!.mouille).toBe(JOUR * 1440);
  });
  it('se confie à l’un de ses gens', () => {
    const e = verger(2, { gens: 1 });
    const tranquille = { ...e, simulation: { ...e.simulation!, travailSeul: false as const, personnes: e.simulation!.personnes.map((p) => (p.statut === 'solde' ? { ...p, autonome: false } : p)) } };
    const r = vivre(ordonner(tranquille, 'a1', 'g0'), 8, (x) => boivent(x) === 2);
    expect([...vivre(ordonner(tranquille, 'a1', 'g0'), 8).e.simulation!.jeunes!].every((j) => j.mouille > (JOUR + 2) * 1440)).toBe(true);
    expect(boivent(r.e)).toBe(2);
  });
  it('refuse avec sa raison', () => {
    expect(refus(verger(1, { eau: { mouille: (JOUR + 1) * 1440 } }))).toMatch(/La terre est encore humide/);
    expect(refus(verger(1, { age: 400 }))).toMatch(/adulte : il n’a plus besoin d’eau/);
    expect(refus(verger(1, { jour: 90 }))).toMatch(/L’hiver, il dort/);
    expect(refus(base, 'rien')).not.toBe('');
    expect(S.ordreDArroser(verger(1), 'a0')).toEqual({ cle: 'w:arbre/a0', soif: true });
    // Un arbre d'avant, sans date : pas de ligne du tout.
    const v = verger(1);
    expect(S.ordreDArroser({ ...v, simulation: { ...v.simulation!, faits: v.simulation!.faits!.map(({ plante: _p, ...f }) => f) } }, 'a0')).toBeNull();
    expect(S.ordreDArroser(ok(M.supprimerExterieur(v, 'a0')).etat, 'a0')).toBeNull();
  });
  it('seul, il l’apprend d’une ligne sans gravité, qui se tait dès qu’on le demande ou qu’un employé s’en charge', () => {
    const avis = (e: EtatJeu) => S.alertes(e).filter((a) => a.id === 'arbres_soif');
    expect(avis(verger(3))).toMatchObject([{ niveau: 'info', phrase: '3 jeunes arbres ont soif et grandissent moins vite : tiens le doigt sur l’un d’eux pour l’arroser.', ou: { x: expect.any(Number) } }]);
    expect(avis(verger(1))[0]!.phrase).toBe('Le pommier a soif et grandit moins vite : tiens le doigt dessus pour l’arroser.');
    expect(avis(verger(3, { gens: 1 }))).toEqual([]);
    expect(avis(ordonner(verger(3), 'a0'))).toEqual([]);
    expect(avis(verger(3, { eau: { mouille: (JOUR + 2) * 1440 } }))).toEqual([]);
    expect(avis(verger(3, { jour: 90 }))).toEqual([]);
  });
  it('même promis à la hache, si le joueur le demande ; il s’enregistre et se reprend', () => {
    const e = ordonner(ok(S.reglerTravailAuto(ok(S.designer(verger(1), { genre: 'abattre', exterieurId: 'a0' })).etat, false)).etat, 'a0');
    const relu = ok(M.deserialiser(M.serialiser(S.avancer(e, 0.5))));
    expect(relu.reparations).toEqual([]);
    expect(cles(relu.etat, 8, (x) => !ordres(x).length).premier).toBe('a0');
  });
  it('la pluie arrive avant lui : l’ordre s’oublie sans reproche', () => {
    const e = S.avancer(ordonner(verger(1, { loin: 30 }), 'a0'), 0.2);
    const mouille = { ...e, simulation: { ...e.simulation!, jeunes: [{ id: 'a0', mouille: (JOUR + 5) * 1440, retard: 0 }] } };
    const r = S.avancer(mouille, 0.1);
    expect(ordres(r)).toHaveLength(0);
    expect(r.simulation!.personnes[0]!.refus).toBeUndefined();
  });
});

describe('hors d’atteinte à pied', () => {
  /** Une palissade sans portail tout autour de ces choses. */
  function clore(e: EtatJeu, x0: number, y0: number, x1: number, y1: number): EtatJeu {
    const r = ok(M.creerTraceObjet(e, { type: 'palissade', points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], ferme: true })).etat;
    const t = r.traces.at(-1)!;
    return { ...r, simulation: { ...r.simulation!, faits: [...r.simulation!.faits!, { id: t.id, genre: 'trace', type: t.type, x: x0, y: y0, mesure: 2 * (x1 - x0 + y1 - y0), qualite: 1 }] } };
  }
  /** Minutes passées à arroser en un jour, seaux remplis, arbres arrosés. */
  function jour(e: EtatJeu): { minutes: number; seaux: number; arroses: number } {
    let [minutes, seaux] = [0, 0];
    const avant = new Map<string, number>();
    for (let k = 0; k < 24 * 60; k++) {
      e = S.avancer(e, 1 / 60);
      for (const p of e.simulation!.personnes) {
        const la = p.activite.cle?.startsWith('w:arbre');
        const reste = la ? (p.activite.reste ?? 0) : 0;
        if (la) minutes++;
        if (reste > (avant.get(p.id) ?? 0)) seaux++;
        avant.set(p.id, reste);
      }
    }
    return { minutes, seaux, arroses: boivent(e) };
  }
  const puits = (e: EtatJeu) => e.exterieurs.find((x) => x.id === 'eau')!;
  /** Comme s'il n'y avait pas de rivière dans ce pays. */
  const sansRive = <T>(faire: () => T): T => { const { loin } = EAU; EAU.loin = 25; try { return faire(); } finally { EAU.loin = loin; } };
  const puitsClos = (e: EtatJeu): EtatJeu => { const p = puits(e); return clore(e, p.x - 3, p.y - 3, p.x + 3, p.y + 3); };
  it('puits enfermé, 40 arbres : sans autre eau, personne n’y perd sa journée ; avec une rive, on y va', { timeout: 60_000 }, () => {
    for (const gens of [1, 3]) {
      const e = puitsClos(verger(40, { gens }));
      const [r, autre] = [sansRive(() => jour(e)), jour(e)];
      if (process.env['MESURE']) console.log(`MESURE puits clos, ${gens} employés : ${JSON.stringify(r)}, avec une rive ${JSON.stringify(autre)}`);
      expect(r).toMatchObject({ seaux: 0, arroses: 0 });
      expect(r.minutes).toBeLessThan(60 * gens);
      expect(autre.arroses).toBeGreaterThan(0);
      expect(autre.seaux).toBeLessThanOrEqual(Math.ceil(autre.arroses / S0.arbresParSeau) + S0.personnes);
    }
  });
  const chez = (e: EtatJeu, dx: number): EtatJeu => { const a = e.exterieurs.find((x) => x.id === 'a0')!; return { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p, i) => ({ ...p, x: a.x + dx + i, y: a.y + 0.5 })) } }; };
  it('douze arbres enfermés : pas une minute perdue, pas un seau rempli', { timeout: 60_000 }, () => {
    const e = chez(verger(12, { gens: 1 }), -8);
    const a = e.exterieurs.find((x) => x.id === 'a0')!;
    const clos = (x: EtatJeu): EtatJeu => clore(x, a.x - 3, a.y - 3, a.x + 15, a.y + 11);
    const r = jour(clos(e));
    // Enfermé avec eux, sans eau : il le sait d'avance, et n'essaie pas toutes les heures.
    const dedans = jour(clos(chez(e, 2)));
    if (process.env['MESURE']) console.log(`MESURE arbres clos : ${JSON.stringify(r)}, enfermé avec eux ${JSON.stringify(dedans)}`);
    expect(r).toEqual({ minutes: 0, seaux: 0, arroses: 0 });
    expect(dedans).toEqual({ minutes: 0, seaux: 0, arroses: 0 });
    // Un enclos bien plus grand : il le sait aussi.
    expect(jour(clore(chez(verger(6, { gens: 1, loin: 30 }), 2), a.x - 15, a.y - 15, a.x + 15, a.y + 15))).toEqual({ minutes: 0, seaux: 0, arroses: 0 });
    // Le personnage enfermé de même : l'ordre est refusé d'avance, avec sa raison.
    const ordre = S.ordonner(clos(chez(e, 2)), S.ID_JOUEUR, { genre: 'arroser_arbre', exterieurId: 'a0' });
    expect(ordre.ok ? '' : ordre.raison).toBe('L’eau est hors d’atteinte : ouvre un passage jusqu’à elle.');
    // Enfermé avec un puits, il arrose.
    const p0 = puits(e);
    expect(jour(clore(chez(e, 2), p0.x - 3, a.y - 3, a.x + 15, a.y + 11)).arroses).toBe(12);
  });
  it('un seul arbre enfermé, le premier de tous : les autres s’arrosent quand même', { timeout: 60_000 }, () => {
    const e = chez(verger(6, { gens: 1 }), -8);
    const a = e.exterieurs.find((x) => x.id === 'a0')!;
    const r = vivre(clore(e, a.x - 1.9, a.y - 1.9, a.x + 1.9, a.y + 1.9), 14);
    expect(eau(r.e, 'a0')!.mouille).toBe(JOUR * 1440);
    expect(boivent(r.e)).toBe(5);
  });
  it('sur ordre : refusé d’avance avec sa raison et son remède, et ouvert dès qu’on ouvre', () => {
    const e = chez(verger(2), -8);
    const a = e.exterieurs.find((x) => x.id === 'a0')!;
    const raison = (x: EtatJeu): string => { const r = S.ordonner(x, S.ID_JOUEUR, { genre: 'arroser_arbre', exterieurId: 'a0' }); return r.ok ? '' : r.raison; };
    const arbreClos = clore(e, a.x - 3, a.y - 3, a.x + 11, a.y + 5);
    expect(raison(e)).toBe('');
    expect(sansRive(() => raison(puitsClos(chez(e, 8))))).toBe('L’eau est enfermée : pose un portail dans la clôture.');
    expect(raison(arbreClos)).toBe('Cet arbre est enfermé : pose un portail dans la clôture.');
    expect(S.ordreDArroser(arbreClos, 'a0')!.soif).toBe(false);
    // On n'invite pas le joueur à arroser ce qu'il ne peut pas rejoindre.
    expect(S.alertes(arbreClos).some((x) => x.id === 'arbres_soif')).toBe(false);
    const { traces: _traces, ...reste } = arbreClos;
    expect(raison({ ...reste, traces: e.traces })).toBe('');
  });
  it('fermé en route, l’ordre s’arrête et dit pourquoi', () => {
    const e = chez(verger(2), -8);
    const a = e.exterieurs.find((x) => x.id === 'a0')!;
    const parti = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'arroser_arbre', exterieurId: 'a0' })).etat, 0.1);
    const x = S.avancer(clore(parti, a.x - 3, a.y - 3, a.x + 11, a.y + 5), 4);
    expect(x.simulation!.personnes[0]!.ordres).toHaveLength(0);
    expect(x.simulation!.personnes[0]!.refus?.phrase).toBeTruthy();
  });
});

describe('un champ et des arbres assoiffés en même temps', () => {
  /** Un champ de choux qui a soif, plus loin du puits que les arbres, pendant une vraie période sèche. */
  function deux(gens: number, n: number): { e: EtatJeu; jour: number } {
    const graine = M.carteDe(base)!.graine;
    const p = [1, 2, 3, 4, 5].flatMap((a) => periodesSeches(graine, a)).find((x) => x.fin - x.debut >= 4)!;
    const e = verger(n, { gens, jour: p.debut, age: 40 });
    const a = e.exterieurs.find((x) => x.id === 'a0')!;
    const cases = Array.from({ length: 80 }, (_, i) => ({ x: a.x - 10 + (i % 10), y: a.y + 22 + Math.floor(i / 10) }));
    const champ: Parcelle = { id: 'choux', culture: 'choux', priorite: 2, cases, x: a.x - 5, y: a.y + 26, surface: 80, sol: 1, phase: 'pousse', depuis: 0, fait: 0, graines: 0, croissance: 0.3, herbes: 0, soin: 1, soif: 0.95 };
    return { e: { ...e, simulation: { ...e.simulation!, parcelles: [champ] } }, jour: p.debut };
  }
  it('le champ passe d’abord, même plus loin ; les arbres ensuite', () => {
    const { e, jour } = deux(1, 12);
    // Le personnage à part, pour ne suivre que l'employé.
    let x: EtatJeu = { ...e, simulation: { ...e.simulation!, travailSeul: false } };
    const suite: string[] = [];
    for (let k = 0; k < 30 * 14; k++) { x = S.avancer(x, 1 / 30); const c = x.simulation!.personnes[1]!.activite.cle; if (c?.startsWith('w:') && suite.at(-1) !== c) suite.push(c); }
    expect(suite[0]).toBe('w:choux');
    expect(suite).toContain(CLE);
    expect(x.simulation!.parcelles[0]!.arrose).toBeGreaterThan(jour);
  });
  it('déjà parti aux arbres, il finit son seau puis va au champ', () => {
    const { e } = deux(1, 12);
    const { parcelles } = e.simulation!;
    let x = vivre({ ...e, simulation: { ...e.simulation!, parcelles: [] } }, 6, (y) => (y.simulation!.personnes[1]!.activite.reste ?? 0) > 1).e;
    x = { ...x, simulation: { ...x.simulation!, parcelles } };
    const suite: string[] = [];
    for (let k = 0; k < 30 * 12; k++) { x = S.avancer(x, 1 / 30); const c = x.simulation!.personnes[1]!.activite.cle; if (c?.startsWith('w:') && suite.at(-1) !== c) suite.push(c); }
    expect(suite.slice(0, 2)).toEqual([CLE, 'w:choux']);
  });
  it('avec ou sans arbres à arroser, le champ ne perd rien de plus ; seul, le joueur envoie toujours son personnage au champ', () => {
    const jouer = (gens: number, arbres: boolean): Parcelle => {
      const { e } = deux(gens, 30);
      let x: EtatJeu = arbres ? e : { ...e, simulation: { ...e.simulation!, jeunes: e.simulation!.jeunes!.map((j) => ({ ...j, mouille: 1e8 })) } };
      for (let k = 0; k < 4; k++) x = S.avancer(x, 24);
      return x.simulation!.parcelles[0]!;
    };
    for (const gens of [0, 1]) {
      const [avec, sans] = [jouer(gens, true), jouer(gens, false)];
      if (process.env['MESURE']) console.log(`MESURE ${gens} employé : soin avec arbres ${avec.soin.toFixed(3)}, sans ${sans.soin.toFixed(3)}, pousse ${avec.croissance.toFixed(3)} / ${sans.croissance.toFixed(3)}`);
      expect(avec.soin, `${gens}`).toBeGreaterThanOrEqual(sans.soin - 0.01);
      expect(avec.croissance, `${gens}`).toBeGreaterThanOrEqual(sans.croissance - 0.01);
    }
    // Seul, il ne fait ni l'un ni l'autre ; sur ordre, si.
    const seul = vivre(deux(0, 30).e, 6);
    expect(seul.qui.size).toBe(0);
    const ordonne = S.avancer(ok(S.ordonner(deux(0, 30).e, S.ID_JOUEUR, { genre: 'arroser', parcelleId: 'choux' })).etat, 0.1);
    expect(ordonne.simulation!.personnes[0]!.activite.cle).toBe('w:choux');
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
    expect(S.avancer(verger(1, { age: 400 }), 24).simulation).not.toHaveProperty('jeunes');
    // Ceux d'avant, sans date : jamais de soif.
    const v = verger(1);
    const vieux = S.avancer({ ...v, simulation: { ...sim, faits: sim.faits!.map(({ plante: _p, ...f }) => f) } }, 24);
    expect(vieux.simulation).not.toHaveProperty('jeunes');
    expect(ageDe(vieux, 'a0')).toBeNull();
    // Arraché : son retard attend « Annuler », jusqu'à ce que l'on rouvre la partie.
    const avec = verger(2, { eau: { retard: 5000 } });
    const ote = S.avancer(ok(M.supprimerExterieur(avec, 'a0')).etat, 14);
    expect(eau(ote)!.retard).toBeGreaterThanOrEqual(5000);
    expect(eau(S.avancer(ok(M.deserialiser(M.serialiser(ote))).etat, 24))).toBeUndefined();
  }, 60_000);
  it('le retard compte partout : bois, taille et dessin', () => {
    const [sain, tard] = [verger(1, { age: 48, eau: { mouille: 1e7 } }), verger(1, { age: 48, eau: { mouille: 1e7, retard: 11 * 1440 } })];
    expect(croissanceDe(sain, 'a0')!.taille).toBe(2);
    expect(croissanceDe(tard, 'a0')!.taille).toBe(1);
    const bois = (e: EtatJeu) => actionsSur(e, { exterieurId: 'a0' }).find((x) => x.id === 'couper');
    expect(JSON.stringify(bois(sain))).not.toBe(JSON.stringify(bois(tard)));
  });
});
