import { describe, expect, it, vi } from 'vitest';
import { auJour, avecSim, donner } from '../../src/jeu/banc/ferme';
import { type Domaine, domaine, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import { tourDesCases } from '../../src/jeu/moteur/limites';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { milieuDe, recolteDe, solMoyen } from '../../src/simulation/champs';
import { reunir } from '../../src/simulation/lots';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { cielDu } from '../../src/simulation/meteo-ciel';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Un champ est d'un seul tenant : trois bandes séparées sont trois champs, chacun avec sa semence (décision du créateur). */
brancher();
vi.setConfig({ testTimeout: 300_000 });
const D: Domaine = domaine();
type P = { x: number; y: number };
const rect = (x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h }, (_, i) => ({ x: D.o.x + x + (i % l), y: D.o.y + y + Math.floor(i / l) }));
/** Le champ de la capture : trois bandes de 5 m de haut, deux allées de 2 m. */
const BANDES = [rect(18, 22, 6, 5), rect(26, 22, 6, 5), rect(34, 22, 6, 5)];
const [ALLEE, ALLEE2] = [rect(24, 22, 2, 5), rect(32, 22, 2, 5)];
const PLEIN = rect(18, 22, 22, 5);
const JOUR = 30;
const base = (jour = JOUR): EtatJeu => donner(sansSouci(vider(auJour(D.e, jour, 8))), 'outils', 5, { x: D.o.x + 30, y: D.o.y + 30 });
const lots = (e: EtatJeu): readonly S.Parcelle[] => e.simulation!.parcelles;
const semer = (e: EtatJeu, cases: P[], c: S.IdCulture = 'pois'): EtatJeu => ok(S.creerChamp(e, cases, c)).etat;
const peindre = (e: EtatJeu, cases: P[]): EtatJeu => ok(M.peindreSol(e, cases.flatMap((c) => [0, 1, 2, 3].map((i) => ({ x: 2 * c.x + (i % 2), y: 2 * c.y + (i >> 1) }))), 'gravier')).etat;
const gommer = (e: EtatJeu, cases: P[]): EtatJeu => ok(M.gommerSol(e, cases.flatMap((c) => [0, 1, 2, 3].map((i) => ({ x: 2 * c.x + (i % 2), y: 2 * c.y + (i >> 1) }))))).etat;
/** Le sol est peint tout de suite, sans attendre l'ouvrier. */
const bati = (e: EtatJeu): EtatJeu => { const { ouvrages: _o, ...s } = e.simulation!; return { ...e, simulation: s }; };
const somme = (e: EtatJeu, f: (p: S.Parcelle) => number): number => lots(e).reduce((s, p) => s + f(p), 0);
const attendu = (e: EtatJeu): number => somme(e, (p) => recolteDe(p)[0]![1]);
const modifier = (e: EtatJeu, f: (p: S.Parcelle, i: number) => Partial<S.Parcelle>): EtatJeu => avecSim(e, { parcelles: lots(e).map((p, i) => ({ ...p, ...f(p, i) })) });
/** Une partie d'avant : ces cases-là ne font qu'un champ, même en morceaux. */
function dAvant(cases: P[], plus: Partial<S.Parcelle> = {}): EtatJeu {
  const e = semer(base(), cases);
  const p = lots(e)[0]!;
  return avecSim(e, { parcelles: [{ ...p, cases, ...milieuDe(cases), surface: cases.length, sol: solMoyen(e, p.culture, cases), ...plus }] });
}
const tenant = (e: EtatJeu): void => { for (const p of lots(e)) expect(tourDesCases(p.cases)).toHaveLength(1); };

describe('tracer', () => {
  it('trois bandes d’un seul coup font trois champs, et chacun change de semence seul', () => {
    const r = ok(S.creerChamp(base(), BANDES.flat(), 'pois'));
    expect(r.nombre).toBe(3);
    let { etat: e } = r;
    expect(lots(e).map((p) => p.surface)).toEqual([30, 30, 30]);
    tenant(e);
    const [a, b, c] = lots(e).map((p) => p.id) as [string, string, string];
    e = ok(S.changerCulture(e, b, 'choux')).etat;
    e = ok(S.changerCulture(e, c, 'raves')).etat;
    expect(lots(e).map((p) => [p.id, p.culture])).toEqual([[a, 'pois'], [b, 'choux'], [c, 'raves']]);
    e = ok(S.supprimerChamp(e, b)).etat;
    expect(lots(e).map((p) => p.id)).toEqual([a, c]);
  });
  it('par un coin, on ne se touche pas ; une miette reste avec son voisin', () => {
    expect(lots(semer(base(), [...rect(18, 22, 3, 3), ...rect(21, 25, 3, 3)])).map((p) => p.surface)).toEqual([9, 9]);
    const e = semer(base(), [...rect(18, 22, 5, 5), ...rect(30, 22, 5, 5), ...rect(28, 22, 1, 2)]);
    expect(lots(e).map((p) => p.surface).sort((x, y) => x - y)).toEqual([25, 27]);
    // Rien que des miettes, mais assez de terre : un champ, comme avant.
    expect(lots(semer(base(), [...rect(18, 22, 3, 1), ...rect(22, 22, 3, 1)]))).toHaveLength(1);
  });
  it('de la terre entre deux bandes de même semence en refait un seul champ', () => {
    let e = BANDES.reduce((x, b) => semer(x, b), base());
    expect(lots(e)).toHaveLength(3);
    const premier = lots(e)[0]!.id;
    const r = ok(S.creerChamp(e, ALLEE, 'pois'));
    expect([r.nombre, r.parcelleId]).toEqual([1, premier]);
    e = semer(r.etat, ALLEE2);
    expect(lots(e).map((p) => [p.id, p.surface])).toEqual([[premier, 110]]);
    expect(new Set(lots(e)[0]!.cases.map((c) => `${c.x},${c.y}`)).size).toBe(110);
  });
  it('deux voisins de semences différentes restent deux champs, et jamais plus de 400 m² d’un coup', () => {
    let e = semer(semer(base(), BANDES[0]!), rect(24, 22, 6, 5), 'choux');
    expect(lots(e)).toHaveLength(2);
    e = S.avancer(e, 24);
    expect(lots(e)).toHaveLength(2);
    e = semer(semer(base(), rect(17, 21, 15, 20)), rect(32, 21, 10, 20));
    expect(lots(e).map((p) => p.surface)).toEqual([300, 200]);
  });
  it('la terre qui touche un champ déjà levé attend la prochaine friche pour le rejoindre', () => {
    let e = modifier(semer(base(), BANDES[0]!), () => ({ phase: 'pousse', croissance: 0.5, depuis: JOUR * 1440 - 6000 }));
    e = semer(e, ALLEE);
    expect(lots(e).map((p) => [p.surface, !!p.aReunir])).toEqual([[30, false], [10, true]]);
    // Relue, la partie s'en souvient.
    const lue = M.deserialiser(M.serialiser(e)) as unknown as { ok: true; etat: EtatJeu };
    expect(lots(lue.etat)[1]!.aReunir).toBe(true);
    e = modifier(e, (p) => ({ phase: 'friche', origine: 'moisson', croissance: 0, fait: p.surface / 100 }));
    e = S.avancer(e, 1 / 60);
    expect(lots(e).map((p) => p.surface)).toEqual([40]);
    expect(lots(e)[0]!.fait).toBeGreaterThanOrEqual(0.4 - 1e-9);
  });
  it('deux champs voisins d’avant, de même semence, ne se réunissent pas tout seuls', () => {
    const e0 = semer(semer(base(), BANDES[0]!), rect(26, 22, 6, 5));
    const colle = modifier(e0, (p, i) => (i ? { cases: rect(24, 22, 6, 5), ...milieuDe(rect(24, 22, 6, 5)) } : {}));
    expect(lots(S.avancer(colle, 5))).toHaveLength(2);
  });
});

describe('couper', () => {
  const pousse = { phase: 'pousse' as const, croissance: 0.6, herbes: 0.2, soin: 0.9, araire: 0.7, avant: 'raves' as const, arrose: 60_000, soif: 0.1, graines: 0 };
  it('un chemin coupe en deux, deux chemins en trois : tout se partage, rien ne se perd', () => {
    const e0 = modifier(semer(bati(base()), PLEIN), () => ({ ...pousse, phase: 'bechee', fait: 2.2, graines: 1.1 }));
    const e2 = S.avancer(peindre(e0, ALLEE), 1 / 60);
    expect(lots(e2).map((p) => p.surface)).toEqual([70, 30]);
    const e3 = S.avancer(peindre(peindre(e0, ALLEE), ALLEE2), 1 / 60);
    expect(lots(e3).map((p) => p.surface)).toEqual([30, 30, 30]);
    expect(somme(e3, (p) => p.cachees?.length ?? 0)).toBe(20);
    // Les graines des cases couvertes restent dans le champ tant qu'il en veut encore.
    expect(somme(e3, (p) => p.graines)).toBeCloseTo(1.1, 9);
    for (const p of lots(e3)) expect(p).toMatchObject({ culture: 'pois', croissance: 0.6, herbes: 0.2, soin: 0.9, araire: 0.7, avant: 'raves', arrose: 60_000 });
    tenant(e3);
    // On enlève les chemins : la terre revient, et c'est de nouveau un seul champ.
    const e4 = S.avancer(gommer(gommer(e3, ALLEE), ALLEE2), 2 / 60);
    expect(lots(e4).map((p) => [p.surface, p.cachees])).toEqual([[110, undefined]]);
    expect(somme(e4, (p) => p.graines)).toBeCloseTo(1.1, 9);
  });
  it('réunis alors qu’ils poussent, ils donneront la somme des deux', () => {
    const deux = [rect(18, 22, 6, 5), rect(24, 22, 10, 5)];
    const e = modifier(semer(semer(base(), rect(18, 22, 6, 5)), rect(26, 22, 6, 5)), (_, i) => ({ ...pousse, depuis: JOUR * 1440 - 14_400, cases: deux[i]!, ...milieuDe(deux[i]!), surface: deux[i]!.length, soin: [0.9, 0.5][i]!, sol: [1, 0.8][i]! }));
    const m = ouvrir(e);
    reunir(m, lots(e)[1]!.id);
    const r = fermer(m);
    expect(lots(r).map((p) => [p.id, p.surface])).toEqual([[lots(e)[0]!.id, 80]]);
    expect(attendu(r)).toBeCloseTo(attendu(e), 9);
  });
  it('ordres, eau et paille suivent les morceaux', () => {
    let e = dAvant(BANDES.flat(), { ...pousse, phase: 'pousse', arrose: 0 });
    const id = lots(e)[0]!.id;
    e = avecSim(e, {
      cuisine: { ...e.simulation!.cuisine!, arrosages: { [id]: 45 } }, meteo: { depuis: 0, paille: { [id]: { fait: 0.9, pris: true } } },
      personnes: e.simulation!.personnes.map((q) => ({ ...q, ordres: [{ id: 'ordre-900', donnePar: 'joueur', transmis: true, remplace: true as const, genre: 'travailler' as const, cle: `p:${id}`, phase: 'pousse' as const }], consignes: [{ travaux: ['recolter' as const], parcelleId: id }], activite: { genre: 'travailler' as const, etape: 'faire' as const, cle: `w:${id}`, ordre: 'ordre-900' } })),
    });
    const r = ok(S.separerChamps(e)).etat;
    const ids = lots(r).map((p) => p.id);
    expect(ids).toHaveLength(3);
    expect(ids[0]).toBe(id);
    expect(r.simulation!.cuisine!.arrosages).toEqual(Object.fromEntries(ids.map((k) => [k, 15])));
    for (const k of ids) { expect(r.simulation!.meteo!.paille![k]!.fait).toBeCloseTo(0.3, 9); expect(r.simulation!.meteo!.paille![k]!.pris).toBe(true); }
    const [q] = r.simulation!.personnes;
    expect(q!.ordres.map((o) => o.cle)).toEqual(ids.map((k) => `p:${k}`));
    expect(new Set(q!.ordres.map((o) => o.id)).size).toBe(3);
    expect(q!.ordres.map((o) => o.remplace)).toEqual([true, undefined, undefined]);
    expect(q!.consignes.map((c) => c.parcelleId)).toEqual(ids);
    expect(q!.activite.cle).toBe(`w:${id}`);
  });
});

describe('une partie d’avant', () => {
  it('à l’ouverture, le champ en trois morceaux en fait trois, avec les mêmes totaux et les mêmes dates', () => {
    const e = dAvant(BANDES.flat(), { phase: 'mure', croissance: 1, soin: 0.8, fait: 1.5, depuis: 41_000, avant: 'raves' });
    const lue = (M.deserialiser(M.serialiser(e)) as unknown as { ok: true; etat: EtatJeu }).etat;
    expect(lots(lue)).toHaveLength(1);
    const r = allumer(lue);
    expect(lots(r)).toHaveLength(3);
    expect(lots(r)[0]!.id).toBe(lots(e)[0]!.id);
    expect(attendu(r)).toBeCloseTo(attendu(e), 9);
    expect(somme(r, (p) => p.fait)).toBeCloseTo(1.5, 9);
    for (const p of lots(r)) expect(p).toMatchObject({ depuis: 41_000, phase: 'mure', soin: 0.8 });
    expect(S.champs(r).map((c) => c.cases.length)).toEqual([30, 30, 30]);
    // Rouverte encore, rien ne bouge.
    expect(allumer(r)).toBe(r);
    const relue = (M.deserialiser(M.serialiser(r)) as unknown as { ok: true; etat: EtatJeu }).etat;
    expect(lots(relue)).toEqual(JSON.parse(JSON.stringify(lots(r))));
  });
  it('d’un seul tenant, il ne change pas : le même état', () => {
    const e = dAvant(PLEIN, { graines: 1 });
    expect(ok(S.separerChamps(e)).etat).toBe(e);
  });
});

describe('champ par champ', () => {
  it('la gelée ne prend que les champs qu’on n’a pas couverts, et l’on couvre une bande à la fois', () => {
    let j = 48; while (!cielDu(D.e.carte!.graine, j).gelee) j++;
    let e = modifier(semer(base(j - 1), BANDES.flat()), () => ({ phase: 'pousse', croissance: 0.05, depuis: (j - 2) * 1440 }));
    e = donner(avecSim(e, { meteo: { depuis: 0 } }), 'paille', 40, { x: D.o.x + 30, y: D.o.y + 30 });
    const [a, b] = lots(e);
    e = ok(S.couvrirChamp(e, a!.id)).etat;
    expect([S.gelDuChamp(e, a!.id)!.etat, S.gelDuChamp(e, b!.id)!.etat, S.gelDuChamp(e, a!.id)!.bottes]).toEqual(['demande', 'craint', 3]);
    e = avecSim(e, { meteo: { ...e.simulation!.meteo!, paille: { [a!.id]: { fait: 1, pris: true, couvert: true } } } });
    e = S.avancer(e, 24);
    const [x, y] = [a!.id, b!.id].map((id) => lots(e).find((p) => p.id === id)!);
    expect(y!.soin).toBeLessThan(x!.soin * 0.9);
  });
  it('un an, trois semences : semé, récolté, rien de perdu ni de compté deux fois', () => {
    let e = semer(donner(donner(base(1), 'graines_plants', 60, { x: D.o.x + 30, y: D.o.y + 30 }), 'pain', 200, { x: D.o.x + 28, y: D.o.y + 30 }), BANDES.flat());
    const ids = lots(e).map((p) => p.id);
    e = ok(S.changerCulture(ok(S.changerCulture(e, ids[1]!, 'choux')).etat, ids[2]!, 'raves')).etat;
    // Le joueur s'en occupe seul.
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => ({ ...q, autonome: true, x: D.o.x + 28, y: D.o.y + 14 })) });
    const recoltes = new Set<string>();
    for (let j = 0; j < 48; j++) {
      e = S.avancer(e, 24);
      verifierComptes(e, `jour ${j}`);
      expect(lots(e).map((p) => p.id)).toEqual(ids);
      expect(somme(e, (p) => p.cases.length)).toBe(90);
      for (const p of lots(e)) if (p.avant) recoltes.add(`${p.id}/${p.avant}`);
    }
    expect([...recoltes].sort()).toEqual([`${ids[0]}/pois`, `${ids[1]}/choux`, `${ids[2]}/raves`].sort());
  });
});

it('le tour d’un champ : quatre points pour un rectangle, et le ras de sa terre pour un L ou un anneau', () => {
  expect(tourDesCases([{ x: 1, y: 2 }, { x: 2, y: 2 }])).toEqual([[{ x: 1, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 3 }, { x: 1, y: 3 }]]);
  expect(tourDesCases([{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }])[0]).toHaveLength(6);
  const anneau = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3) })).filter((c) => c.x !== 1 || c.y !== 1);
  expect(tourDesCases(anneau).map((l) => l.length)).toEqual([4, 4]);
  expect(tourDesCases([{ x: 0, y: 0 }, { x: 1, y: 1 }]).map((l) => l.length)).toEqual([4, 4]);
});
