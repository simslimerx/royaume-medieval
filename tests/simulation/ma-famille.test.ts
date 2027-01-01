import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { avecSim } from '../../src/jeu/banc/ferme';
import { ALIX, faireNaitre, jusqua, maries as seMarier, plait, unFoyer, uneFamille, vieillir } from '../../src/jeu/banc/domaine';
import { unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { annees, interditParLAge, naissance } from '../../src/simulation/ages';
import { ouvrir } from '../../src/simulation/monde';
import { ok, refus } from './joueur';

/** Ma famille, lots B0 à B4 : rien ne bouge tant qu'on est seul ; puis la cour, les noces, les enfants. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const AN = 48 * 1440;
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const qui = (e: EtatJeu, id: string): S.Personne => e.simulation!.personnes.find((p) => p.id === id)!;
/** Un domaine, un lit pour deux, Alix qui y travaille, et de quoi manger longtemps. */
const maison = unFoyer;

const barre = plait;
const unefois = (f: () => EtatJeu) => { let r: EtatJeu | null = null; return (): EtatJeu => (r ??= f()); };
const maries = unefois(() => seMarier(maison()));
const naitre = unefois(() => faireNaitre(maries()));

describe('B0, seul, rien ne change', () => {
  it('jour après jour, regarder Ma famille et la chronique n’écrit rien : ni lignée, ni âge, ni visage', () => {
    let [regarde, laisse] = [maison(), maison()];
    for (let j = 0; j < 12; j++) {
      S.lireLignee(regarde); S.lireChronique(regarde); S.alertes(regarde); S.gens(regarde); S.ageAffiche(regarde, ALIX); S.questionsLignee(regarde);
      [regarde, laisse] = [S.avancer(regarde, 24), S.avancer(laisse, 24)];
      const texte = M.serialiser(regarde);
      expect(texte, `jour ${j + 1}`).toBe(M.serialiser(laisse));
      expect(texte).not.toMatch(/"lignee"|"vie"|"parente"/);
    }
  }, 120_000);
  it('se relit tel quel, et une lignée abîmée ne casse rien', () => {
    const e = naitre();
    expect(relu(e).simulation!.lignee).toEqual(JSON.parse(JSON.stringify(e.simulation!.lignee)));
    expect(relu(e).simulation!.personnes.map((p) => p.vie)).toEqual(JSON.parse(JSON.stringify(e.simulation!.personnes.map((p) => p.vie))).map((x: unknown) => x ?? undefined));
    expect(JSON.parse(M.serialiser(S.avancer(relu(e), 30)))).toEqual(JSON.parse(M.serialiser(S.avancer(e, 30))));
    for (const mauvais of [3, [], { enfants: 'x', livre: [{ pas: 'x' }], noces: {}, invite: { membre: {} }, promenade: { avec: 'x' } }]) {
      const b = JSON.parse(M.serialiser(e)) as { simulation: Record<string, unknown> };
      b.simulation['lignee'] = mauvais;
      const r = M.deserialiser(JSON.stringify(b));
      if (!r.ok) throw new Error(r.raison);
      expect(() => { S.lireLignee(r.etat); S.avancer(r.etat, 26); }).not.toThrow();
    }
  }, 60_000);
});

describe('B1, les âges', () => {
  it('toi : vingt ans au départ, un de plus par an, trente-cinq au plus tant que tu es seul ; les ouvriers entre 19 et 45', () => {
    const p = moi(maison());
    const age = (pas: number): number => annees(naissance({ ...p }, pas), pas);
    expect([0, AN - 1, AN, 10 * AN, 15 * AN, 40 * AN].map(age)).toEqual([20, 20, 21, 30, 35, 35]);
    for (let i = 0; i < 200; i++) { const n = annees(naissance({ id: `journalier-${i}`, nom: 'Aubin' }, 5000), 5000); expect(n).toBeGreaterThanOrEqual(19); expect(n).toBeLessThanOrEqual(45); }
  });
  it('quarante-huit jours font un an, pas deux ; le visage de l’ouvrier marié ne change pas', () => {
    const e = maries();
    const a = S.ageAffiche(e, ALIX)!;
    const plus = { ...e, simulation: { ...e.simulation!, pas: e.simulation!.pas + AN } };
    expect(S.ageAffiche(plus, ALIX)).toBe(a + 1);
    const [avant, apres] = [S.gens(maison()), S.gens(jusqua(e, (x) => !x.simulation!.lignee!.fete, 6))].map((l) => l.find((g) => g.id === ALIX)!.personne);
    expect(apres).toMatchObject({ graine: avant!.graine, role: avant!.role });
  });
  it('un enfant ne va ni à la mine, ni sur un toit, ni à l’abattage ; un ancien non plus sur les toits', () => {
    const m = ouvrir(maries());
    const p = qui(maries(), ALIX);
    const a = (ans: number, genre: 'extraire' | 'abattre' | 'fondre' | 'cueillir' | 'becher' | 'desherber'): boolean => interditParLAge(m, { ...p, vie: { ne: m.sim.pas - Math.round((ans + 0.5) * AN) } }, { genre }) === null;
    expect([9, 14, 20, 65, 75].map((n) => a(n, 'extraire'))).toEqual([false, false, true, false, false]);
    expect([9, 14, 20].map((n) => a(n, 'abattre'))).toEqual([false, false, true]);
    expect([9, 14, 20, 65, 75].map((n) => a(n, 'becher'))).toEqual([false, true, true, true, false]);
    expect([9, 14, 20, 65, 75].map((n) => a(n, 'desherber'))).toEqual([true, true, true, true, true]);
  });
  it('se renomme sans changer de visage ni de sexe', () => {
    const e = ok(S.renommer(maison(), ALIX, '  Aude  ')).etat;
    expect(qui(e, ALIX)).toMatchObject({ nom: 'Aude', vie: { sexe: 'femme' } });
    expect(refus(S.renommer(e, ALIX, ' '))).toMatch(/prénom/);
    expect(S.gens(e).find((g) => g.id === ALIX)!.personne.graine).toBe(S.gens(maison()).find((g) => g.id === ALIX)!.personne.graine);
  });
});

describe('B2, la chronique', () => {
  it('retrouve les débuts dans l’état, dans l’ordre, sans rien inventer', () => {
    const c = S.lireChronique(maison())!;
    expect(c.maison[0]).toMatchObject({ an: 1, jour: 1, texte: expect.stringMatching(/Tu arrives/) });
    expect(c.maison.some((l) => /Alix entre à ton service/.test(l.texte))).toBe(true);
    const t = S.lireChronique(naitre())!.maison.map((l) => l.texte).join(' ');
    expect(t).toMatch(/Tu épouses Alix\./);
    expect(t).toMatch(/Naissance de /);
  });
});

describe('B3, la cour et les noces', () => {
  it('se promener : on se rejoint, on marche côte à côte, et la barre monte de huit points ; une fois par jour', () => {
    const e = maison();
    const avant = S.lirePromis(e, ALIX)!;
    expect(avant.barre).toBeGreaterThanOrEqual(30);
    expect(avant.barre).toBeLessThanOrEqual(50);
    expect(avant.demander.possible).toBe(false);
    let x = ok(S.sePromener(e, ALIX)).etat;
    expect(x.simulation!.lignee!.promenade).toBeDefined();
    let pres = 0;
    x = jusqua(x, (y) => { const [a, b] = [moi(y), qui(y, ALIX)]; if (Math.hypot(a.x - b.x, a.y - b.y) < 3) pres++; return !y.simulation!.lignee!.promenade; }, 8, 1 / 12);
    expect(pres).toBeGreaterThan(4);
    expect(S.lirePromis(x, ALIX)!.barre).toBe(avant.barre + 8);
    expect(refus(S.sePromener(x, ALIX))).toMatch(/déjà promenés/);
  });
  it('offrir : à son goût, douze points, et la chose sort de la réserve ; pas deux fois de suite', () => {
    const e = maison();
    const b = S.lirePromis(e, ALIX)!.barre;
    const x = ok(S.offrirA(e, ALIX)).etat;
    expect([b + 4, b + 12]).toContain(S.lirePromis(x, ALIX)!.barre);
    expect(M.serialiser(x)).not.toBe(M.serialiser(e));
    expect(refus(S.offrirA(x, ALIX))).toMatch(/dernier cadeau/);
  });
  it('sans se voir, la barre baisse après six jours', () => {
    const e = barre(maison(), 60);
    const s = e.simulation!;
    const dans = (j: number): number => S.lirePromis({ ...e, simulation: { ...s, pas: s.pas + j * 1440 } }, ALIX)!.barre;
    expect([0, 6, 7, 10].map(dans)).toEqual([60, 60, 59, 56]);
  });
  it('trop tôt, c’est non, doucement, et l’on redemande une saison plus tard ; sûr au-dessus de soixante-dix', () => {
    expect(refus(S.demanderEnMariage(barre(maison(), 40), ALIX))).toMatch(/connaissez pas encore/);
    const e = barre(maison(), 55);
    const r = ok(S.demanderEnMariage(e, ALIX));
    expect(r.avis).toMatch(/Laisse-moi le temps/);
    expect(refus(S.demanderEnMariage(r.etat, ALIX))).toMatch(/encore 12 jours/);
    expect(ok(S.demanderEnMariage(barre(maison(), 70), ALIX)).avis).toMatch(/dit oui/);
  });
  it('les noces : plus de contrat ni de salaire, un lit partagé, la même maison ; et l’on dort à deux', () => {
    const e = maries();
    const a = qui(e, ALIX);
    expect(a.contrat).toBeUndefined();
    expect(a.parente!.conjoint).toBe(S.ID_JOUEUR);
    expect(a.vie!.ne).toBeDefined();
    expect(S.lireLignee(e)!.conjoint).toMatchObject({ nom: 'Alix', metier: 'menuisière' });
    expect(S.gens(e).find((g) => g.id === ALIX)!.personne.noces).toBe(true);
    const nuit = S.avancer(e, 24 + 26 - e.horloge.heure);
    expect([moi(nuit).lit, moi(nuit).activite.genre]).toEqual([qui(nuit, ALIX).lit, 'dormir']);
    expect(nuit.meubles.find((m) => m.id === moi(nuit).lit)!.type).toBe('grande_paillasse');
  });
  it('le vin des noces : aucun d’abord, et rien n’est bu ; « le meilleur » tient quand on change de jour, se relit, et double l’entrain ; sans assez de bouteilles, on trinque à l’eau', () => {
    const e0 = ok(S.demanderEnMariage(barre(maison(), 90), ALIX)).etat;
    expect(S.lireLignee(e0)!.noces!.vin).toBeNull();
    const e = (q: number): EtatJeu => { const s = e0.simulation!; const i = s.stocks.findIndex((x) => x.genre === 'sol' || x.genre === 'reserve'); return avecSim(e0, { vin: { depuis: 0, millesimes: [], verres: {} }, stocks: s.stocks.map((x, k) => (k === i ? { ...x, contenu: { ...x.contenu, vin_bouteille: q } } : x)), entrepots: undefined }); };
    expect(S.lireLignee(e(30))!.noces!.vin).toMatchObject({ choix: 'aucun', offres: [{ choix: 'aucun' }, { choix: 'ordinaire', raison: expect.any(String) }, { choix: 'meilleur' }] });
    const choisi = (q: number): EtatJeu => ok(S.fixerNoces(ok(S.choisirVinDesNoces(e(q), 'meilleur')).etat, 3)).etat;
    expect(S.lireLignee(choisi(30))!.noces!.vin!.choix).toBe('meilleur');
    expect(lireSimulation(JSON.parse(JSON.stringify(choisi(30).simulation)))!.lignee!.noces!.vin).toBe('meilleur');
    expect(ok(S.choisirVinDesNoces(choisi(30), 'aucun')).etat.simulation!.lignee!.noces!.vin).toBeUndefined();
    const bues = (x: EtatJeu): number => { const y = jusqua(x, (z) => !!moi(z).parente?.conjoint, 24 * 8); const avant = S.quantiteDe(x, 'vin_bouteille'); return avant - S.quantiteDe(y, 'vin_bouteille'); };
    // Aux repas, quelques verres aussi (le tonneau est vide) : moins d'une bouteille par personne.
    expect(bues(choisi(30)) - bues(e(30))).toBeGreaterThan(0.9);
    expect(bues(choisi(0))).toBe(0);
  });
  it('sans vivres, les noces attendent trois jours, et on le dit', () => {
    let e = ok(S.demanderEnMariage(barre(maison(), 90), ALIX)).etat;
    e = avecSim(e, { stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: {} })) });
    const x = jusqua(e, (y) => !!y.simulation!.lignee!.noces?.reculees, 24 * 5);
    expect(S.alertes(x).find((a) => a.id === 'noces')!.phrase).toMatch(/manque de quoi nourrir/);
  });
  it('deux femmes ou deux hommes se marient aussi, et adoptent', () => {
    const e = ok(S.choisirSexe(maison(), 'femme')).etat;
    const x = jusqua(ok(S.demanderEnMariage(barre(e, 90), ALIX)).etat, (y) => !!moi(y).parente?.conjoint, 24 * 8);
    expect(refus(S.souhaiterUnEnfant(x))).toMatch(/adopter/);
    const v = vieillir(x, 12);
    const y = jusqua(ok(S.adopter(v)).etat, (z) => z.simulation!.lignee!.nes > 0, 40);
    const enfant = S.lireLignee(y)!.enfants[0]!;
    expect(enfant.adopte).toBe(true);
    expect(enfant.age).toBeGreaterThanOrEqual(3);
    expect(enfant.age).toBeLessThanOrEqual(11);
  });
  it('un parti écrit une fois l’an, dès paysan libre ; invité, il vient à pied, reste trois jours et repart', () => {
    let e = maison();
    e = avecSim(e, { richesse: { ...e.simulation!.richesse!, rang: 2, niveau: 6 } });
    const la = jusqua(e, (x) => !!S.lireLignee(x)!.lettre, 24 * 60, 12);
    expect(la.simulation!.lignee).toBeUndefined();
    const l = S.lireLignee(la)!.lettre!;
    expect(l.dot).toBeGreaterThanOrEqual(200);
    expect(S.lireLignee(ok(S.repondreAuParti(la, false)).etat)!.lettre).toBeNull();
    let x = ok(S.repondreAuParti(la, true)).etat;
    x = jusqua(x, (y) => y.simulation!.lignee!.invite?.etape === 'la', 24 * 4);
    const id = x.simulation!.lignee!.invite!.membre.id;
    expect(S.lirePromis(x, id)!.qui).toMatch(/par lettre/);
    expect(S.gens(x).some((g) => g.id === id)).toBe(true);
    x = jusqua(x, (y) => !y.simulation!.lignee!.invite, 24 * 6);
  }, 60_000);
});

describe('B3, avec quelqu’un d’une famille ou venu par lettre', () => {
  const pieces = (e: EtatJeu): number => e.simulation!.pieces + e.simulation!.familles!.familles.reduce((s, f) => s + f.bourse, 0);
  /** Un village d'une famille dont l'aînée a vingt ans, et de quoi se marier. */
  const village = unefois(() => {
    let e = unVillage(1);
    const s = e.simulation!;
    const f = s.familles!.familles[0]!;
    const aine: S.Membre = { id: `${f.id}/9`, nom: 'Mahaut', sexe: 'femme', ne: s.pas - Math.round(20.4 * AN), parents: [f.membres[0]!.id] };
    const h = e.maisons.find((x) => x.id !== f.terre?.maisonId)!;
    const lit = e.meubles.find((m) => m.maisonId === h.id && m.type === 'paillasse')!;
    e = { ...e, meubles: e.meubles.map((m) => (m.id === lit.id ? { ...m, type: 'grande_paillasse', x: m.x + 0.35 } : m)) };
    e = avecSim(e, { faits: s.faits!.map((x) => (x.id === lit.id ? { ...x, type: 'grande_paillasse' } : x)), familles: { ...s.familles!, familles: s.familles!.familles.map((x) => ({ ...x, bourse: 600, membres: [x.membres[0]!, aine, ...x.membres.slice(1)] })), village: { ...s.familles!.village!, estime: 60 } } });
    e = avecSim(e, { stocks: [...e.simulation!.stocks, { id: 'sol-901', genre: 'sol', x: moi(e).x + 1, y: moi(e).y, contenu: { pain: 900 }, baluchon: true }] });
    return S.avancer(e, (((33 - e.horloge.heure) % 24) + 24) % 24);
  });
  const id = (e: EtatJeu): string => `${e.simulation!.familles!.familles[0]!.id}/9`;
  it('la famille doit t’estimer ; la dot passe de sa bourse à la tienne, à la pièce près, et elle vient vivre chez toi avec son visage', () => {
    const e = village();
    const q = id(e);
    expect(S.lirePromis(e, q)!.qui).toMatch(/^Fille des /);
    const aime = (x: EtatJeu): EtatJeu => avecSim(x, { lignee: { enfants: [], nes: 0, livre: [], cours: { [q]: { barre: 95, maj: x.simulation!.pas } } } });
    const mal = aime(avecSim(e, { familles: { ...e.simulation!.familles!, village: { ...e.simulation!.familles!.village!, estime: 20 } } }));
    expect(refus(S.demanderEnMariage(mal, q))).toMatch(/estime/);
    const visage = S.gens(e).find((g) => g.id === q)!.personne;
    let x = ok(S.demanderEnMariage(aime(e), q)).etat;
    x = jusqua(x, (y) => !!y.simulation!.lignee!.noces && y.simulation!.lignee!.noces.pas - y.simulation!.pas <= 61, 24 * 5);
    const avant = pieces(x);
    const venues = (y: EtatJeu): number => y.simulation!.familles!.village!.livre.piecesVenues - y.simulation!.familles!.village!.livre.piecesParties;
    const v0 = venues(x);
    const y = jusqua(x, (z) => !!moi(z).parente?.conjoint, 3);
    expect(pieces(y) - avant).toBe(venues(y) - v0);
    const c = qui(y, moi(y).parente!.conjoint!);
    expect(c.nom).toBe('Mahaut');
    expect(y.simulation!.lignee!.livre.at(-1)!.n).toBeGreaterThanOrEqual(50);
    expect(y.simulation!.familles!.familles[0]!.membres.some((m) => m.id === q)).toBe(false);
    expect(S.gens(y).find((g) => g.id === c.id)!.personne).toMatchObject({ graine: visage.graine, sexe: 'femme' });
    expect(() => S.avancer(y, 48)).not.toThrow();
  }, 120_000);
  it('en promenade, elle quitte sa journée, t’attend, et marche à ton côté', () => {
    const e = village();
    const q = id(e);
    const g = S.gens(e).find((x) => x.id === q)!;
    // Tout près d'elle, pour la rejoindre aussitôt.
    const pres = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: g.x + 1.5, y: g.y + 1.5, chemin: [], ordres: [] } : p)) });
    const r = ok(S.sePromener(pres, q));
    let [x, loin] = [r.etat, 0];
    for (let k = 0; k < 40; k++) { x = S.avancer(x, 1 / 60); const m = S.gens(x).find((y) => y.id === q)!; if (x.simulation!.lignee!.promenade) loin = Math.max(loin, Math.hypot(m.x - moi(x).x, m.y - moi(x).y)); }
    expect(loin).toBeLessThan(6);
    // Puis elle rentre à pied : d'une demi-minute à l'autre, jamais plus que le pas de quelqu'un qui marche.
    let [saut, avant] = [0, S.gens(r.etat).find((y) => y.id === q)!];
    x = r.etat;
    for (let k = 0; k < 2 * 60 * 5; k++) { x = S.avancer(x, 1 / 120); const m = S.gens(x).find((y) => y.id === q)!; saut = Math.max(saut, Math.hypot(m.x - avant.x, m.y - avant.y)); avant = m; }
    expect(saut).toBeLessThan(0.8);
    const seule = S.gens({ ...x, simulation: { ...x.simulation!, lignee: undefined as never } }).find((y) => y.id === q)!;
    expect(Math.hypot(seule.x - avant.x, seule.y - avant.y)).toBeLessThan(0.01);
  }, 60_000);
  it('par lettre : les noces retiennent l’invité, qui reste chez toi avec sa dot', () => {
    let e = maison();
    e = avecSim(e, { richesse: { ...e.simulation!.richesse!, rang: 2, niveau: 6 } });
    e = jusqua(ok(S.repondreAuParti(jusqua(e, (x) => !!S.lireLignee(x)!.lettre, 24 * 60, 12), true)).etat, (y) => y.simulation!.lignee!.invite?.etape === 'la', 24 * 4);
    const i = e.simulation!.lignee!.invite!;
    e = avecSim(e, { lignee: { ...e.simulation!.lignee!, cours: { [i.membre.id]: { barre: 80, maj: e.simulation!.pas } } } });
    const x = ok(S.demanderEnMariage(e, i.membre.id)).etat;
    const y = jusqua(x, (z) => !!moi(z).parente?.conjoint, 24 * 6);
    expect(y.simulation!.lignee!.invite).toBeUndefined();
    expect(S.lireLignee(y)!.conjoint!.nom).toBe(i.membre.nom);
    expect(y.simulation!.lignee!.livre.at(-1)).toMatchObject({ quoi: 'mariage', n: i.dot });
  }, 60_000);
});

describe('B4, les enfants', () => {
  it('souhaité, il s’annonce, naît, prend la peau et les cheveux de ses parents, et attend son prénom', () => {
    const e = naitre();
    const [x] = S.lireLignee(e)!.enfants;
    expect(x).toMatchObject({ age: 0, aNommer: true, quoi: 'Au berceau' });
    const y = ok(S.renommer(e, x!.id, 'Lise')).etat;
    expect(S.lireLignee(y)!.enfants[0]).toMatchObject({ nom: 'Lise', aNommer: false });
    expect(S.lireChronique(y)!.maison.at(-1)!.texte).toBe('Naissance de Lise.');
    expect(S.gens(y).find((g) => g.id === x!.id)!.personne.age).toBe('nourrisson');
    expect(refus(S.souhaiterUnEnfant({ ...e, simulation: { ...e.simulation!, stocks: [] } }))).toMatch(/jours de vivres/);
  });
  it('de trois à sept ans, il joue près de la maison et mange une demi-ration ; sans rien, il a faim, et ne meurt pas', () => {
    let e = S.avancer(vieillir(naitre(), 4.5), 24);
    expect(S.lireLignee(e)!.enfants[0]).toMatchObject({ age: 4, quoi: 'Joue près de la maison' });
    const g = S.gens(e).find((x) => x.id === 'enfant-1')!;
    expect(g.personne.age).toBe('petit');
    const h = e.maisons.find((x) => x.id === e.simulation!.lignee!.maisonId)!;
    for (let k = 0; k < 24; k++) { e = S.avancer(e, 1); const q = S.gens(e).find((x) => x.id === 'enfant-1')!; expect(Math.hypot(q.x - h.x, q.y - h.y)).toBeLessThan(20); }
    e = avecSim(e, { stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: {} })) });
    e = jusqua(e, (x) => (x.simulation!.lignee!.faim ?? 0) > 0, 30);
    expect(S.alertes(e).some((a) => a.id === 'petits_faim')).toBe(true);
    expect(S.avancer(e, 24 * 6).simulation!.lignee!.enfants).toHaveLength(1);
  }, 60_000);
  it('à huit ans, il aide ; à douze, on lui choisit un métier ; à dix-huit, il le sait', () => {
    let e = S.avancer(vieillir(naitre(), 8.2), 24);
    expect(e.simulation!.lignee!.enfants).toHaveLength(0);
    expect(qui(e, 'enfant-1')).toMatchObject({ statut: 'solde', vie: { ouvrage: 0.4, faim: 0.75 }, parente: { parents: [S.ID_JOUEUR, ALIX] } });
    expect(refus(S.ordonner(e, 'enfant-1', { genre: 'abattre', sauvageId: arbre(e) }))).toMatch(/trop jeune|rien|Aucun|arbre/);
    expect(refus(S.choisirMetierEnfant(e, 'enfant-1', 'menuisier'))).toMatch(/douze ans/);
    e = S.avancer(vieillir(e, 4), 24);
    expect(S.lireLignee(e)!.enfants[0]).toMatchObject({ age: 12, aChoisir: true });
    expect(S.questionsLignee(e)).toContain('metier:enfant-1');
    const r = ok(S.choisirMetierEnfant(e, 'enfant-1', 'menuisier'));
    expect(r.avis).toMatch(/auprès de Alix|auprès d/);
    e = r.etat;
    expect(S.questionsLignee(e)).toEqual([]);
    // Six ans, nuit après nuit : on rejoue seulement les nuits, en reculant les naissances d'un mois entre chaque.
    for (let k = 0; k < 66 && S.lireLignee(e)!.enfants[0]!.age < 18; k++) e = S.avancer(vieillir(e, 0.08), 24);
    const p = qui(e, 'enfant-1');
    expect(p.vocation).toBe('menuisier');
    expect(p.metiers.menuisier).toBeGreaterThanOrEqual(0.7);
    expect(S.lireChronique(e)!.maison.at(-1)!.texte).toMatch(/dix-huit ans : menuisier/);
  }, 240_000);
  it('une maison de six : quatre âges, et rien de commandé à qui est trop petit', () => {
    const e = uneFamille();
    const l = S.lireLignee(e)!;
    expect(l.enfants.map((x) => x.age)).toEqual([12, 8, 4, 0]);
    expect(l.enfants.map((x) => x.personne.age)).toEqual(['adolescent', 'enfant', 'petit', 'nourrisson']);
    expect(S.gens(e).filter((g) => /^enfant-/.test(g.id))).toHaveLength(4);
    expect(refus(S.souhaiterUnEnfant(e))).toMatch(/déjà 4 enfants/);
    expect(refus(S.renvoyer(e, 'enfant-1'))).toMatch(/ta famille/);
    expect(refus(S.reglerSalaire(e, ALIX, 3))).toMatch(/ta famille/);
  }, 120_000);
  it('un mois sur la ferme : personne ne sort, rien ne casse, et l’enfant ne touche à rien de dangereux', () => {
    let e = S.avancer(vieillir(naitre(), 9), 24);
    const faits = new Set<string>();
    for (let k = 0; k < 24 * 8; k++) { e = S.avancer(e, 1); S.lireLignee(e); S.alertes(e); const t = S.gens(e).find((g) => g.id === 'enfant-1')!.travail; if (t) faits.add(t); }
    for (const x of ['abattre', 'batir', 'creuser', 'extraire', 'enlever_rocher', 'recolter']) expect(faits.has(x)).toBe(false);
  }, 120_000);
});
function arbre(e: EtatJeu): string {
  const p = moi(e);
  return M.blocsVisibles(e, { x0: p.x - 40, y0: p.y - 40, x1: p.x + 60, y1: p.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).find((s) => s.sorte === 'arbre' && M.estAMoi(e, s.x, s.y))?.id ?? 'rien';
}
