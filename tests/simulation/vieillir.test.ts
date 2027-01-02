import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, logis as logisNu, monter } from '../../src/jeu/banc/etages';
import { auJour, avecSim, donner, engager } from '../../src/jeu/banc/ferme';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ANS_AVANT_RUINE, MATIERE_DU_MUR } from '../../src/simulation/donnees/demeures';
import { ID_JOUEUR } from '../../src/simulation/donnees/depart';
import { valeurDeLaMaison } from '../../src/simulation/avoir';
import type { Consigne } from '../../src/simulation/contrat';
import { joursDIncident } from '../../src/simulation/incidents-maison';
import { tenirMaisons } from '../../src/simulation/maisons-temps';
import { accorder } from '../../src/simulation/temps';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { choisirTravail, raisonBlocage, travailDe } from '../../src/simulation/travaux';
import { travailPermanent } from '../../src/simulation/ordres';
import { comparer, ecarts } from './comptes';
import { brancher, ok } from './joueur';

/** Le lot 5 : les maisons qui vieillissent, l'entretien, la réparation, les ruines et les petits ennuis. */
beforeAll(brancher);
const AN = 48;
/** Une maison seule, dont le toit vieillit aussi. */
const logis = (o?: Parameters<typeof logisNu>[0]): Logis => { const L = logisNu(o); return { ...L, e: S.avancer({ ...L.e, maisons: L.e.maisons.filter((h) => h.id === L.id), meubles: L.e.meubles.filter((f) => f.maisonId === L.id) }, 1) }; };
/** Seulement les minuits : des années en un instant. */
function minuits(e: EtatJeu, n: number, chaque?: (e: EtatJeu) => void): EtatJeu {
  for (let i = 0; i < n; i++) {
    const m = ouvrir(auJour(e, M.jourDe(e) >= 0 ? Math.floor(M.jourDe(e)) + 1 : 1, 0));
    const la = m.etat.maisons;
    tenirMaisons(m);
    if (m.etat.maisons !== la) accorder(m, true);
    e = fermer(m);
    chaque?.(e);
  }
  return e;
}
const soin = (e: EtatJeu, id: string) => e.simulation!.demeures!.soins.find((s) => s.id === id);
/** Les jours où l'état change, comptés depuis le jour où la maison est vue pour la première fois. */
function changements(L: Logis, max: number): number[] {
  const r: number[] = [];
  let avant = 'neuve';
  let n = -1;
  minuits(L.e, max + 1, (e) => {
    n++;
    const la = S.lireRuines(e).some((r) => r.id === L.id) ? 'ruine' : S.etatDeMaison(e, L.id);
    if (la !== avant) r.push(n);
    avant = la;
  });
  return r;
}
/** Sans ennuis tirés au sort, et le toit refait chaque jour s'il le faut : les murs seuls. */
const toitNeuf = (e: EtatJeu): EtatJeu => avecSim(e, { usure: undefined as never });
const use = (e: EtatJeu, id: string, usure: number, plus: object = {}): EtatJeu => {
  const jour = Math.floor(M.jourDe(e));
  const d = e.simulation!.demeures!;
  return avecSim(e, { demeures: { ...d, incidents: d.incidents ?? { depuis: jour, visites: {}, liste: [], debris: [] }, soins: [...d.soins.filter((s) => s.id !== id), { id, usure, soin: jour, attend: jour, pieces: e.maisons.find((h) => h.id === id)!.pieces.map((p) => p.id), ...plus }] } });
};
const phrases = (e: EtatJeu): string[] => S.alertes(e).map((a) => a.phrase);

describe('vieillir', () => {
  it.each(Object.entries(MATIERE_DU_MUR))('%s : chaque durée au jour près, sans aucun soin', (mur, matiere) => {
    const L = logis({ l: 5, h: 4, mur });
    const vie = ANS_AVANT_RUINE[matiere] * AN;
    expect(changements({ ...L, e: toitNeuf(L.e) }, vie)).toEqual([vie / 4, vie / 2, (vie * 3) / 4, vie].map(Math.ceil));
  });
  it('un toit troué la fait vieillir deux fois plus vite', () => {
    const L = logis({ l: 5, h: 4, mur: 'bois' });
    const troue = avecSim(L.e, { usure: { ...L.e.simulation!.usure!, depuis: 0, clotures: [], degats: [], toits: [{ id: L.id, pieces: [], type: 'chaume', etat: 0.1, trous: 1 }] } });
    expect(changements({ ...L, e: troue }, 10 * AN).at(-1)).toBe(5 * AN);
  });
  it('une ancienne partie : toutes neuves, aucun avertissement avant le premier changement d’état', { timeout: 60_000 }, () => {
    const { parties } = JSON.parse(readFileSync(new URL('../interface/parties-v6-000.json', import.meta.url), 'utf8')) as { parties: Record<string, string> };
    for (const texte of Object.values(parties)) {
      const lu = M.deserialiser(texte);
      if (!lu.ok || !lu.etat.maisons.length) continue;
      let e = ok(S.activerDemeures(peupler(lu.etat))).etat;
      const listes = JSON.stringify(e.simulation!.personnes.map((p) => p.consignes));
      // Déjà à étages depuis des années, sans les champs de ce lot : la même chose.
      e = avecSim(e, { demeures: { depuis: 0, soins: [], ruines: [] } });
      const avant = new Set(S.alertes(e).map((a) => a.id));
      e = minuits(e, 30);
      expect(e.simulation!.demeures!.soins.every((s) => s.usure < 0.25)).toBe(true);
      expect(e.simulation!.demeures!.incidents!.depuis).toBeGreaterThanOrEqual(Math.floor(M.jourDe(lu.etat)));
      for (const h of e.maisons) expect(S.etatDeMaison(e, h.id)).toBe('neuve');
      expect(S.alertes(e).filter((a) => !avant.has(a.id) && /patinée|usée|délabrée|ruine/.test(a.phrase))).toEqual([]);
      expect(JSON.stringify(e.simulation!.personnes.map((p) => p.consignes))).toBe(listes);
    }
  });
  it('à chaque état, le jeu le dit, avec le temps qui reste', () => {
    const L = logis({ mur: 'torchis' });
    expect(phrases(use(L.e, L.id, 0.1)).some((p) => /sans soin/.test(p))).toBe(false);
    expect(phrases(use(L.e, L.id, 0.25)).some((p) => /est patinée : usée dans 2 ans sans soin\./.test(p))).toBe(true);
    expect(phrases(use(L.e, L.id, 0.5)).some((p) => /est usée : délabrée dans 2 ans sans soin\./.test(p))).toBe(true);
    expect(phrases(use(L.e, L.id, 0.99)).some((p) => /est délabrée : en ruine dans 3 jours sans soin\./.test(p))).toBe(true);
  });
  it('se relit à l’identique', () => {
    const L = logis();
    const e = avecSim(use(L.e, L.id, 0.3, { moi: true }), {});
    const d = e.simulation!.demeures!;
    const plein = avecSim(e, { demeures: { ...d, incidents: { depuis: 2, visites: { [L.id]: 1.5 }, tire: 30, liste: [{ id: 'incident-1', quoi: 'souris', maisonId: L.id, jour: 30, fait: 0.5 }], debris: [{ id: 'x', meubles: [], materiaux: { bois: 3 }, perdu: { ble: 1 }, brises: 2, demande: 'deblayer', fait: 1, hauts: true }] } } });
    const lu = ok(M.deserialiser(M.serialiser(plein))).etat;
    expect(lu.simulation!.demeures).toEqual(plein.simulation!.demeures);
    const casse = JSON.parse(M.serialiser(plein)) as { simulation: { demeures: { incidents: unknown } } };
    casse.simulation.demeures.incidents = { depuis: 2, liste: 'non', debris: [3, { id: 4 }], visites: [] };
    const r = ok(M.deserialiser(JSON.stringify(casse))).etat.simulation!.demeures!.incidents!;
    expect([r.liste, r.debris, r.visites]).toEqual([[], [], {}]);
  });
});

describe('entretenir', () => {
  const visiter = (e: EtatJeu, id: string): EtatJeu => { const m = ouvrir(e); const t = travailDe(m, `d:maison/visite/${id}`)!; expect(t.heures).toBe(4); while (!ouvrage(m, t.cle)); return fermer(m); };
  const ouvrage = (m: ReturnType<typeof ouvrir>, cle: string): boolean => { const t = travailDe(m, cle); return !t || ouvrerPour(m, t); };
  it('une visite par an : elle ne vieillit jamais', () => {
    const L = logis({ mur: 'torchis', l: 5, h: 4 });
    let e = toitNeuf(L.e);
    for (let an = 0; an < 12; an++) { e = minuits(e, AN + (an ? 0 : 1)); e = visiter(e, L.id); expect(S.etatDeMaison(e, L.id)).toBe('neuve'); }
    expect(soin(e, L.id)!.usure).toBeLessThan(0.01);
  });
  it('s’il manque des gens, elle attend un an, puis recommence à vieillir', () => {
    const L = logis({ mur: 'torchis', l: 5, h: 4 });
    let e = visiter(minuits(toitNeuf(L.e), AN + 1), L.id);
    const u = soin(e, L.id)!.usure;
    e = minuits(e, 2 * AN);
    expect(soin(e, L.id)!.usure).toBe(u);
    expect(soin(e, L.id)!.attend).toBe(soin(e, L.id)!.soin + AN);
    e = minuits(e, 1);
    expect(soin(e, L.id)!.usure).toBeGreaterThan(u);
  });
  it('la visite garde l’état d’une maison abîmée, elle ne la répare pas', () => {
    const L = logis({ mur: 'pierre' });
    let e = use(L.e, L.id, 0.6);
    e = visiter(minuits(toitNeuf(e), AN), L.id);
    expect(S.etatDeMaison(e, L.id)).toBe('usee');
  });
  const avecDeux = (): { e: EtatJeu; L: Logis } => {
    const L = logis({ mur: 'torchis' });
    let e = use(L.e, L.id, 0.1, { soin: -1 });
    e = engager(engager(e, 'paysan', { x: L.o.x + 4, y: L.o.y + 9 }, 'gens-a'), 'paysan', { x: L.o.x + 5, y: L.o.y + 9 }, 'gens-b');
    const s = e.simulation!.demeures!;
    return { L, e: { ...avecSim(e, { demeures: { ...s, soins: s.soins.map((x) => ({ ...x, soin: 0, attend: 0 })) } }), horloge: { ...e.horloge, jour: 60, heure: 9 } } };
  };
  const liste = (e: EtatJeu, id: string, consignes: readonly Consigne[]): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, consignes: consignes as never } : p)) });
  const prend = (e: EtatJeu, id: string): string | undefined => { const m = ouvrir(e); const p = { ...m.sim.personnes.find((x) => x.id === id)!, autonome: true }; return (travailPermanent(m, p) ?? choisirTravail(m, p, (t) => t.genre === 'entretenir_maison'))?.cle; };
  it('personne ne l’a dans sa liste : ceux qui sont libres y vont, pas le personnage du joueur', () => {
    const { e, L } = avecDeux();
    expect(prend(e, 'gens-a')).toBe(`d:maison/visite/${L.id}`);
    expect(prend(e, ID_JOUEUR)).toBeUndefined();
    expect(prend(ok(S.entretenirMoiMeme(e, L.id)).etat, ID_JOUEUR)).toBe(`d:maison/visite/${L.id}`);
    expect(prend(ok(S.entretenirMoiMeme(e, L.id)).etat, 'gens-a')).toBeUndefined();
  });
  it('celui qui l’a dans sa liste y va, et lui seul ; sa zone compte', () => {
    const { e, L } = avecDeux();
    const c = (zone?: object): Consigne[] => [{ travaux: ['entretenir_maison'], ...zone } as Consigne];
    const confie = liste(e, 'gens-b', c());
    expect(prend(confie, 'gens-b')).toBe(`d:maison/visite/${L.id}`);
    expect(prend(confie, 'gens-a')).toBeUndefined();
    const ailleurs = liste(e, 'gens-b', c({ zone: { x: L.o.x + 200, y: L.o.y, rayon: 5 } }));
    expect(travailPermanent(ouvrir(ailleurs), ailleurs.simulation!.personnes.find((p) => p.id === 'gens-b')!)?.genre).not.toBe('entretenir_maison');
    expect(S.travauxAConfier(e, 'gens-a')).toContain('entretenir_maison');
    const { demeures: _d, ...sans } = e.simulation!;
    expect(S.travauxAConfier({ ...e, simulation: sans }, 'gens-a')).not.toContain('entretenir_maison');
  });
  it('en vrai : il y va, et la maison est entretenue', { timeout: 60_000 }, () => {
    const { e, L } = avecDeux();
    const apres = S.avancer(avecSim(e, { pas: 60 * 1440 + 9 * 60 }), 10);
    expect(soin(apres, L.id)).toMatchObject({ soin: 60 });
    expect(soin(apres, L.id)!.attend).toBeUndefined();
  });
});

describe('réparer', () => {
  const garni = (L: Logis, e: EtatJeu): EtatJeu => (['argile', 'paille', 'osier', 'bois', 'planches', 'pierre', 'chaux', 'pierre_taillee'] as const).reduce((x, r, i) => donner(x, r, 200, { x: L.o.x + 12 + i * 1.6, y: L.o.y + 2 }), e);
  it('un quart, la moitié, le plein prix ; 1, 2 et 4 jours ; un seul bouton pour le toit et les murs', () => {
    const L = logis({ mur: 'torchis' });
    const r = (u: number) => S.aReparer(use(L.e, L.id, u)).find((x) => x.maisonId === L.id);
    expect(r(0)).toBeUndefined();
    const [a, b, c] = [r(0.3)!, r(0.6)!, r(0.8)!];
    expect([a.heures, b.heures, c.heures]).toEqual([8, 16, 32]);
    const de = (x: typeof a) => Object.fromEntries(x.materiaux) as Record<string, number>;
    expect(de(a)['argile']! * 4).toBeGreaterThanOrEqual(de(c)['argile']!);
    expect(Math.abs(de(b)['argile']! * 2 - de(c)['argile']!)).toBeLessThanOrEqual(2);
    expect(S.aReparer(use(L.e, L.id, 0.6)).filter((x) => x.maisonId === L.id)).toHaveLength(1);
    // Le toit vieilli s'y ajoute.
    const e = use(L.e, L.id, 0.6);
    const vieux = avecSim(e, { usure: { depuis: 0, clotures: [], degats: [], toits: [{ id: L.id, pieces: L.e.maisons[0]!.pieces.map((p) => p.id), type: 'chaume', etat: 0.3, trous: 0 }] } });
    expect(de(S.aReparer(vieux).find((x) => x.maisonId === L.id)!)['paille']).toBeGreaterThan(de(b)['paille']!);
  });
  it('le prix affiché est le prix pris, et elle est comme neuve, toit compris', { timeout: 60_000 }, () => {
    const L = logis({ mur: 'torchis', l: 5, h: 4 });
    let e = garni(L, use(L.e, L.id, 0.6));
    const r = S.aReparer(e).find((x) => x.maisonId === L.id)!;
    expect(r.possible).toBe(true);
    const avant = e.simulation!.bilan.utilise;
    e = ok(S.ordonner(e, ID_JOUEUR, r.demande)).etat;
    for (let i = 0; i < 8 && S.etatDeMaison(e, L.id) !== 'neuve'; i++) e = S.avancer(e, 24);
    expect(S.etatDeMaison(e, L.id)).toBe('neuve');
    expect(soin(e, L.id)!.usure).toBe(0);
    for (const [x, q] of r.materiaux) expect((e.simulation!.bilan.utilise[x] ?? 0) - (avant[x] ?? 0)).toBeGreaterThanOrEqual(q - 1e-6);
    expect((e.simulation!.bilan.utilise['argile'] ?? 0) - (avant['argile'] ?? 0)).toBeCloseTo(Object.fromEntries(r.materiaux)['argile']!, 6);
  });
  it('s’il manque une matière, on dit laquelle', () => {
    const L = logis({ mur: 'torchis' });
    const e = donner(use(L.e, L.id, 0.6), 'argile', 200, { x: L.o.x + 12, y: L.o.y });
    expect(S.aReparer(e).find((x) => x.maisonId === L.id)!.raison).toMatch(/paille|osier|bois|bûche/);
  });
  it('usée ou délabrée, on perd de la valeur et de la chaleur ; patinée, rien', () => {
    const L = logis();
    const v = (u: number): number => valeurDeLaMaison(use(L.e, L.id, u), L.id);
    expect(v(0.3)).toBe(v(0));
    expect(v(0.6)).toBeLessThan(v(0.3));
    expect(v(0.8)).toBeLessThan(v(0.6));
  });
});

describe('tomber en ruine', () => {
  const haute = (): Logis => {
    let L = ajouter(ajouter(logis({ lit: true }), 1), M.GRENIER);
    L = monter(L, { point: { x: L.o.x + 6, y: L.o.y + 2.5 } });
    L = { ...L, e: ok(M.poserMeuble(L.e, { type: 'coffre', point: { x: L.o.x + 3.5, y: L.o.y + 1 }, angle: 0 })).etat };
    for (const [type, x, y] of [['lit_planches', 1.2, 1.8], ['coffre', 3.5, 1], ['table_bois', 3, 4]] as const) L = { ...L, e: aNiveau(L.e, 1, (v) => M.poserMeuble(v, { type, point: { x: L.o.x + x, y: L.o.y + y }, angle: 0 })) };
    return fini(L);
  };
  it('deux niveaux et un sous-sol : les comptes sont exacts, et personne n’est blessé', () => {
    const L = haute();
    const h = L.e.maisons.find((x) => x.id === L.id)!;
    const nom = (v: string): string => `${v}b`;
    const bas = M.planDuNiveau(h, 1)!;
    // Un sous-sol : les murs de l'étage, en dessous. Un coffre y est posé.
    const cave = { n: -1 as const, coins: bas.coins!.map((c) => ({ ...c, id: nom(c.id) })), murs: bas.murs!.map((x) => ({ ...x, id: nom(x.id), a: nom(x.a), b: nom(x.b) })), salles: bas.salles!.map((s) => ({ ...s, id: nom(s.id), depart: nom(s.depart), murs: s.murs.map(nom) })), pieces: bas.pieces.map((p) => ({ ...p, id: nom(p.id), ...(p.salle && { salle: nom(p.salle) }) })), ouvertures: [] };
    const coffre = L.e.meubles.find((f) => f.type === 'coffre' && !f.auNiveau)!;
    let e: EtatJeu = { ...L.e, maisons: L.e.maisons.map((x) => (x.id === L.id ? { ...x, etages: [cave, ...x.etages!] } : x)), meubles: [...L.e.meubles, { ...coffre, id: 'meuble-9999', auNiveau: -1 }] };
    e = fini({ ...L, e }).e;
    const la = (n: number): string => e.meubles.find((f) => f.type === 'coffre' && (f.auNiveau ?? 0) === n)!.id;
    const dans = (id: string, c: Record<string, number>): void => { e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === id ? { ...s, contenu: c as never } : s)) }); };
    e = S.avancer(e, 1 / 60);
    dans(la(0), { ble: 40 }); dans(la(1), { ble: 21 }); dans(la(-1), { ble: 10 });
    const meubles = e.meubles.filter((f) => f.maisonId === L.id);
    const nb = (f: (n: number) => boolean): number => meubles.filter((x) => f(x.auNiveau ?? 0)).length;
    const avant = ecarts(e);
    e = minuits(use(e, L.id, 1 - 1e-7), 1);
    expect(e.maisons.some((x) => x.id === L.id)).toBe(false);
    const [r] = S.lireRuines(e);
    // Un quart de 40, la moitié de 21 ; le sous-sol garde tout.
    expect(r!.perdu).toEqual({ ble: 20 });
    expect(r!.reste).toEqual({ ble: 51 });
    expect(r!.brises).toBe(Math.floor(nb((n) => n === 0) / 4) + Math.floor(nb((n) => n > 0) / 2));
    expect(r!.meubles).toHaveLength(meubles.length - r!.brises);
    expect([r!.hauts, r!.sousSol]).toEqual([true, true]);
    expect(r!.plan.etages!.map((x) => x.n)).toEqual([-1]);
    comparer(avant, e, 'après la chute');
    expect(e.simulation!.personnes.every((p) => p.sante >= 0.99 && !p.auNiveau)).toBe(true);
    expect(e.simulation!.chantiers).toEqual([]);
    expect(phrases(e).some((p) => /tombée en ruine/.test(p))).toBe(true);
    // Relue, la partie est la même.
    expect(ok(M.deserialiser(M.serialiser(e))).etat.simulation!.demeures).toEqual(e.simulation!.demeures);

    // On ramasse : tout ce qui attendait revient, et rien de plus.
    const faire = (x: EtatJeu): EtatJeu => { const m = ouvrir(x); const cle = `d:maison/ruine/${L.id}`; for (let t = travailDe(m, cle); t; t = travailDe(m, cle)) ouvrerPour(m, t); return fermer(m); };
    const ble = (x: EtatJeu): number => x.simulation!.stocks.reduce((n, s) => n + (s.contenu.ble ?? 0), 0);
    expect(ble(e)).toBe(0);
    e = faire(ok(S.demanderRuine(e, L.id, 'ramasser')).etat);
    expect(ble(e)).toBe(51);
    expect(e.simulation!.ranges).toHaveLength(r!.meubles.length);
    comparer(avant, e, 'après avoir ramassé');
    expect(S.demanderRuine(e, L.id, 'ramasser').ok).toBe(false);
    // On déblaie : un tiers des matériaux, et la place est libre.
    const bois = (x: EtatJeu): number => x.simulation!.stocks.reduce((n, s) => n + (s.contenu.pierre ?? 0), 0);
    const avait = bois(e);
    e = faire(ok(S.demanderRuine(e, L.id, 'deblayer')).etat);
    expect(bois(e) - avait).toBe(r!.materiaux.pierre);
    expect(S.lireRuines(e)).toEqual([]);
    comparer(avant, e, 'après avoir déblayé');
  });
  it('avant la chute, le jeu a prévenu quatre fois', () => {
    const L = logis({ mur: 'torchis', l: 5, h: 4 });
    const dites = new Set<string>();
    minuits(toitNeuf(L.e), 1);
    minuits(L.e, 6 * AN + 1, (e) => { for (const a of S.alertes(e)) for (const x of ['patinée :', 'usée :', 'délabrée :', 'tombée en ruine']) if (a.phrase.includes(x)) dites.add(x); });
    expect([...dites]).toEqual(['patinée :', 'usée :', 'délabrée :', 'tombée en ruine']);
  });
  it('le chat sort vivant ; on ne bâtit pas sur une ruine ; laissée, le jeu n’en parle plus, et la friche vient', () => {
    let L = logis({ l: 6, h: 5 });
    L = fini({ ...L, e: ok(M.poserMeuble(L.e, { type: 'chat', point: { x: L.o.x + 3, y: L.o.y + 2 }, angle: 0 })).etat });
    let e = minuits(use(L.e, L.id, 1 - 1e-7), 1);
    expect(e.meubles.filter((f) => f.type === 'chat').map((f) => f.maisonId)).toEqual([null]);
    e = ok(S.demanderRuine(e, L.id, 'laisser')).etat;
    expect(phrases(e).some((p) => /ruine/.test(p))).toBe(false);
    const friches: number[] = [];
    for (const j of [90, 10, 150, 250]) { e = minuits(e, j); friches.push(S.lireRuines(e)[0]!.friche); }
    expect(friches).toEqual([0, 1, 2, 3]);


    const h = { ...L.e.maisons.find((x) => x.id === L.id)!, id: 'maison-77777' };
    const m = ouvrir({ ...e, maisons: [...e.maisons, h] });
    accorder(m, true);
    const c = m.sim.chantiers.find((x) => x.id === 'maison-77777')!;
    expect(raisonBlocage(m, travailDe(m, `c:${c.id}`) ?? travailDe(m, `a:${c.id}`)!)).toMatch(/ruine/);
  });
  it('les vivres s’y gâtent sans avertissement', () => {
    const L = fini((() => { const x = logis(); return { ...x, e: ok(M.poserMeuble(x.e, { type: 'coffre', point: { x: x.o.x + 3.5, y: x.o.y + 1 }, angle: 0 })).etat }; })());
    let e = S.avancer(L.e, 1 / 60);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.genre === 'reserve' && s.objetId && e.meubles.some((f) => f.id === s.objetId) ? { ...s, contenu: { pain: 20, pierre: 8 } } : s)) });
    const avant = ecarts(e);
    e = minuits(use(e, L.id, 0.8), 5);
    const c = e.simulation!.stocks.find((s) => s.contenu.pierre === 8)!.contenu;
    expect(c.pain).toBeLessThan(17);
    comparer(avant, e, 'dans la maison délabrée');
    e = minuits(use(e, L.id, 1 - 1e-7), 45);
    expect(S.lireRuines(e)[0]!.reste).toEqual({ pierre: 6 });
    comparer(avant, e, 'sous la ruine');
  });
});

describe('les petits ennuis', () => {
  it('un ou deux par an, écrits d’avance', () => {
    for (let g = 1; g < 40; g++) for (let an = 0; an < 5; an++) { const l = joursDIncident(g, an); expect(l.length === 1 || l.length === 2).toBe(true); expect(l.every((j) => j >= an * AN && j < (an + 1) * AN)).toBe(true); }
  });
  it('ils arrivent, se disent, et ses gens les règlent', () => {
    const L = logis({ mur: 'marbre' });
    let vus = 0;
    let e = L.e;
    e = minuits(toitNeuf(e), 6 * AN, (x) => { vus = Math.max(vus, S.lireIncidents(x).length); });
    expect(vus).toBeGreaterThan(0);
    const [i] = S.lireIncidents(e);
    expect(phrases(e).some((p) => p.includes(i!.mal))).toBe(true);
    const m = ouvrir(e);
    for (let t = travailDe(m, i!.cle); t; t = travailDe(m, i!.cle)) ouvrerPour(m, t);
    expect(S.lireIncidents(fermer(m)).some((x) => x.id === i!.id)).toBe(false);
  });
});
import { ouvrer } from '../../src/simulation/travaux';
const ouvrerPour = (m: ReturnType<typeof ouvrir>, t: NonNullable<ReturnType<typeof travailDe>>): boolean => ouvrer(m, t, 0.5);
