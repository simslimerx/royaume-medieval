import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { MAISONS_BRANCHEES } from '../../src/jeu/interface/ajouts';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, planDuNiveau, serialiser } from '../../src/modele';
import type { EtageMaison, PlanMurs } from '../../src/modele/plan';
import { activerDemeures, avancer, etatDeMaison, matiereDe, usureDeMaison } from '../../src/simulation';
import type { Simulation } from '../../src/simulation/contrat';
import { commander } from '../../src/simulation/taches';
import { ANS_AVANT_RUINE, MATIERE_DU_MUR, etatSelon } from '../../src/simulation/donnees/demeures';
import { MURS } from '../../src/donnees/materiaux';

/** Le socle de la mise à jour des maisons : éteint, il ne change rien ; allumé, aucune maison n'est abîmée ; et rien ne se perd à l'enregistrement. */
const lire = (nom: string): Record<string, string> => (JSON.parse(readFileSync(new URL(`../interface/${nom}`, import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties;
const parties = { ...lire('parties-v3-042.json'), ...lire('parties-v6-000.json') };
const ouvrir = (texte: string): EtatJeu => { const r = deserialiser(texte); if (!r.ok) throw new Error(r.raison); return r.etat; };
/** La même commande, sans effet : ce que toute commande range au passage n'est pas l'affaire du réglage. */
const touche = (e: EtatJeu): EtatJeu => { const r = commander(e, () => undefined); if (!r.ok) throw new Error(r.raison); return r.etat; };
const allume = (e: EtatJeu): EtatJeu => { const r = activerDemeures(e); if (!r.ok) throw new Error(r.raison); return r.etat; };
const brut = (v: unknown): unknown => JSON.parse(JSON.stringify(v));
beforeAll(() => brancherCarte(generateur, climatPour));

it('le réglage est éteint tant que les lots ne sont pas réunis', () => expect(MAISONS_BRANCHEES).toBe(false));
it('chaque mur du jeu a sa matière, et cinq états se suivent', () => {
  expect(Object.keys(MATIERE_DU_MUR).sort()).toEqual(Object.keys(MURS).sort());
  expect(ANS_AVANT_RUINE).toEqual({ torchis: 6, bois: 10, colombage: 14, brique: 15, pierre_taille: 20, pierre: 30, marbre: 60 });
  expect([0, 0.24, 0.25, 0.5, 0.75, 0.99, 1].map(etatSelon)).toEqual(['neuve', 'neuve', 'patinee', 'usee', 'delabree', 'delabree', 'ruine']);
});

describe.each(Object.entries(parties))('une partie d’avant : %s', (_nom, texte) => {
  it('éteint : rien de nouveau ne s’y écrit', () => {
    const garde = serialiser(peupler(ouvrir(texte)));
    for (const mot of ['"demeures"', '"auNiveau"', '"etages"', '"liaisons"', '"lucarnes"']) expect(garde).not.toContain(mot);
  });
  it('allumé : toutes ses maisons sont neuves, et le reste est au détail près', { timeout: 120_000 }, () => {
    const e = touche(peupler(ouvrir(texte)));
    const a = allume(e);
    expect(allume(a)).toBe(a);
    for (const m of a.maisons) expect([usureDeMaison(a, m.id), etatDeMaison(a, m.id)]).toEqual([0, 'neuve']);
    const { demeures, ...reste } = a.simulation!;
    expect(demeures).toMatchObject({ soins: [], ruines: [] });
    expect(reste).toEqual(e.simulation);
    // Deux jours plus tard, le même pays que sans lui.
    const { demeures: _d, ...la } = avancer(a, 48).simulation as Simulation;
    expect(brut(la)).toEqual(brut(avancer(e, 48).simulation));
  });
});

describe('avec un étage, un lit en haut et une ruine', () => {
  const pays = (): { e: EtatJeu; id: string } => {
    const e = allume(peupler(ouvrir(Object.values(parties).find((t) => ouvrir(t).maisons.length)!)));
    const m = e.maisons[0] as PlanMurs;
    const nom = (v: string): string => `${v.replace(/-\d+$/, '')}-${Number(/\d+$/.exec(v)![0]) + 100_000}`;
    const etage: EtageMaison = {
      n: 1, coins: m.coins.map((c) => ({ ...c, id: nom(c.id) })), murs: m.murs.map((x) => ({ ...x, id: nom(x.id), a: nom(x.a), b: nom(x.b) })),
      salles: m.salles.map((s) => ({ ...s, id: nom(s.id), depart: nom(s.depart), murs: s.murs.map(nom) })), pieces: m.pieces.map((p) => ({ ...p, id: p.id.includes('~') ? p.id.replace(/^[^~]+/, nom) : nom(p.id), ...(p.salle !== undefined && { salle: nom(p.salle) }) })), ouvertures: [],
    };
    const c = m.pieces[0]!.contour;
    const centre = { x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length };
    const sim = e.simulation!;
    const { etages: _e, ...plan } = m;
    return {
      id: m.id,
      e: {
        ...e, compteur: 300_000, maisons: e.maisons.map((x) => (x === m ? { ...m, etages: [etage] } : x)),
        meubles: [...e.meubles, { id: 'meuble-299999', type: 'lit_planches', modele: 0, graine: 1, maisonId: m.id, ...centre, angle: 0, auNiveau: 1 }],
        simulation: {
          ...sim, demeures: { depuis: sim.demeures!.depuis, soins: [{ id: m.id, usure: 0.6, soin: 3.5, attend: 4, moi: true, dit: 2 }], ruines: [{ id: 'maison-299998', plan: { ...plan, id: 'maison-299998', x: plan.x + 200 }, jour: 2, reste: { bois: 4 } }] },
          personnes: sim.personnes.map((p, i) => (i ? p : { ...p, auNiveau: 1 })), stocks: [...sim.stocks, { id: 'stock-999999', genre: 'sol', x: m.x, y: m.y, contenu: { pierre: 3 }, auNiveau: -1 }],
        },
      },
    };
  };
  it('tout se relit à l’identique', () => {
    const { e, id } = pays();
    const lu = ouvrir(serialiser(e));
    expect(lu.maisons).toEqual(e.maisons);
    expect(lu.meubles).toEqual(e.meubles);
    expect(lu.simulation!.demeures).toEqual(e.simulation!.demeures);
    expect(lu.simulation!.personnes[0]!.auNiveau).toBe(1);
    expect(lu.simulation!.stocks.at(-1)).toMatchObject({ auNiveau: -1, contenu: { pierre: 3 } });
    expect(etatDeMaison(lu, id)).toBe('usee');
    expect(matiereDe(lu.maisons[0]!)).toBe(MATIERE_DU_MUR[lu.maisons[0]!.murs![0]!.materiau]);
  });
  it('illisible : une ruine ou un soin abîmé est laissé, le pays s’ouvre', () => {
    const { e } = pays();
    const b = JSON.parse(serialiser(e)) as { simulation: { demeures: { ruines: { plan: { murs: unknown } }[]; soins: { usure: unknown }[] } } };
    b.simulation.demeures.ruines[0]!.plan.murs = 'rien';
    b.simulation.demeures.soins[0]!.usure = 'vieux';
    const r = deserialiser(JSON.stringify(b));
    expect(r.ok && r.etat.simulation!.demeures).toEqual({ depuis: e.simulation!.demeures!.depuis, soins: [], ruines: [] });
  });
  it('deux jours passent : l’étage et son lit sont toujours là', { timeout: 120_000 }, () => {
    const { e, id } = pays();
    const plusTard = avancer(ouvrir(serialiser(e)), 48);
    const m = plusTard.maisons.find((x) => x.id === id)!;
    expect(planDuNiveau(m, 1)!.pieces).toHaveLength(e.maisons[0]!.etages![0]!.pieces.length);
    expect(plusTard.meubles.find((x) => x.id === 'meuble-299999')?.auNiveau).toBe(1);
  });
});
