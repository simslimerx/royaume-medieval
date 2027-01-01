import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ELEVAGE_BRANCHE } from '../../src/jeu/interface/ajouts';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';

/** Format 6 : tout le chapitre 5. Une partie de la version 4.049 s'ouvre sans rien perdre, et ne change pas tant qu'on ne fait pas d'enclos. */
const { parties } = JSON.parse(readFileSync(new URL('./parties-v4-049.json', import.meta.url), 'utf8')) as { parties: Record<string, string> };
type Brut = Record<string, unknown>;
const brut = (t: string): Brut => JSON.parse(t) as Brut;
const sans = (b: Brut, ...cles: string[]): Brut => Object.fromEntries(Object.entries(b).filter(([k]) => !cles.includes(k)));
/** « À rendre » se pose à chaque lecture d'une demeure de roche, depuis toujours. */
const sansRendre = (b: Brut): Brut => JSON.parse(JSON.stringify(b).replace(/"aRendre":true,?/g, '').replace(/,}/g, '}')) as Brut;
const lire = (t: string): { etat: EtatJeu; reparations: readonly string[] } => { const r = deserialiser(t); if (!r.ok) throw new Error(r.raison); return r; };
vi.setConfig({ testTimeout: 120_000 });
beforeAll(() => brancherCarte(generateur, climatPour));

it('l’élevage est allumé', () => expect(ELEVAGE_BRANCHE).toBe(true));

describe.each(Object.entries(parties))('une partie de la 4.049 : %s', (_n, texte) => {
  it('s’ouvre au format 6 sans réparation, champ pour champ', () => {
    expect(brut(texte)['version']).toBe(5);
    const { etat, reparations } = lire(texte);
    expect(reparations).toEqual([]);
    expect(brut(serialiser(etat))['version']).toBe(6);
    expect(sansRendre(sans(brut(serialiser(etat)), 'version'))).toEqual(sansRendre(sans(brut(texte), 'version')));
  });
  it('reçoit l’élevage, vide, et rien d’autre ; deux jours plus tard, il est toujours vide', () => {
    const e = lire(texte).etat;
    const p = peupler(e);
    expect(p.simulation!.elevage).toEqual({ enclos: [], pres: [] });
    // Les familles aussi ont leur place, vide (`tests/interface/familles.test.ts`) ; la météo et le rôle des meubles arrivent avec eux (`meteo.test.ts`, `roles.test.ts`).
    expect(p.simulation!.familles).toEqual({ familles: [], venues: 0 });
    // Les zones, elles, arrivent avec tout le terrain en commun (`terres.test.ts`).
    const { elevage: _e, familles: _g, meteo: _m, roles: _r, terres: _t, ranges, ...reste } = p.simulation!;
    // La réserve de meubles, vide (`menuisier-brodeur.test.ts`).
    expect(ranges).toEqual([]);
    const { elevage: _f, ...nu } = peupler(e, false).simulation!;
    // L'habit offert au personnage (`tenue.test.ts`) : inscrit au départ, porté aussitôt. Rien d'autre dans les comptes.
    const { depart, utilise } = nu.bilan;
    const h = p.simulation!.roles!.habits![S.ID_JOUEUR]!;
    const avant = { ...nu, bilan: { ...nu.bilan, depart: { ...depart, [h]: (depart[h] ?? 0) + 1 }, utilise: { ...utilise, [h]: (utilise[h] ?? 0) + 1 } } };
    expect(sansRendre(reste as unknown as Brut)).toEqual(sansRendre(avant as unknown as Brut));
    const plusTard = S.avancer(p, 48);
    expect(plusTard.simulation!.elevage).toEqual({ enclos: [], pres: [] });
    expect(S.alertes(plusTard).filter((a) => /enclos|bete|oeuf|renard|foin_haut/.test(a.id) && !/^bete:/.test(a.id))).toEqual([]);
  });
});

it('ce que les parts suivantes du chapitre 5 écriront n’est pas perdu par ce lot', () => {
  const b = brut(Object.values(parties)[0]!);
  const sim = b['simulation'] as Brut;
  const plus = { lignee: { nom: 'Brive', nes: 1, livre: [{ pas: 3, quoi: 'puits' }] }, meteo: { depuis: 1440 } };
  const personnes = (sim['personnes'] as Brut[]).map((p, i) => (i ? p : { ...p, vie: { ne: -20 } }));
  const relu = brut(serialiser(lire(JSON.stringify({ ...b, version: 6, simulation: { ...sim, ...plus, personnes } })).etat))['simulation'] as Brut;
  expect(relu).toMatchObject(plus);
  expect((relu['personnes'] as Brut[])[0]!['vie']).toEqual({ ne: -20 });
});
