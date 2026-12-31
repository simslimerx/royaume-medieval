import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer, peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import { HABIT_DU_CRAN } from '../../src/simulation/donnees/habits';

/** Ce que l'on donne à l'ouverture d'une ancienne partie, vu sur des sauvegardes du code EN LIGNE (v6.000, `parties-v6-000.json`), et non sur celles des versions 3 et 4 seulement. */
const { parties } = JSON.parse(readFileSync(new URL('./parties-v6-000.json', import.meta.url), 'utf8')) as { parties: Record<string, string> };
const relire = (t: string): EtatJeu => { const r = deserialiser(t); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
beforeAll(() => brancherCarte(generateur, climatPour));

describe.each(Object.keys(parties))('une partie du jeu en ligne : %s', (nom) => {
  const rang = Number(nom.at(-1));
  it('reçoit l’habit de son rang, une seule fois ; garde son manteau ; ne perd ni avoir, ni niveau, ni pièce', { timeout: 60_000 }, () => {
    const avant = relire(parties[nom]!);
    const a = avant.simulation!;
    // Le jeu en ligne ne connaît ni la tenue, ni les bijoux portés.
    expect([a.roles!.tenue, a.roles!.habits, a.roles!.parures]).toEqual([undefined, undefined, undefined]);
    expect(Object.keys((JSON.parse(parties[nom]!) as { simulation: { roles: { manteaux: object } } }).simulation.roles.manteaux)).toEqual([S.ID_JOUEUR]);
    const e = peupler(avant);
    const s = e.simulation!;
    expect(s.roles!.habits).toEqual({ [S.ID_JOUEUR]: HABIT_DU_CRAN[rang - 1] });
    expect(s.roles!.fourres).toEqual({ [S.ID_JOUEUR]: 'manteaux' });
    expect((s.roles as { manteaux?: unknown }).manteaux).toBeUndefined();
    // Aucun bijou n'existait : rien à mettre, rien à raconter.
    expect(s.roles!.parures).toBeUndefined();
    expect(JSON.stringify(s.lignee?.livre ?? [])).not.toContain('parure');
    expect(s.pieces).toBe(a.pieces);
    expect(S.avoirDe(e).total).toBeGreaterThanOrEqual(S.avoirDe(avant).total - 1e-6);
    // Rouvrir ne redonne rien.
    expect(allumer(e)).toBe(e);
    const nu = S.enlever(e, S.ID_JOUEUR, 'habit');
    if (!nu.ok) throw new Error(nu.raison);
    expect(peupler(relire(serialiser(nu.etat))).simulation!.roles).toEqual(nu.etat.simulation!.roles);
  });
  it('seize jours plus tard, elle n’a perdu ni son rang ni son niveau', { timeout: 120_000 }, () => {
    const e = peupler(relire(parties[nom]!));
    const plus = S.avancer(e, 24 * 16).simulation!.richesse!;
    expect([plus.rang, plus.niveau]).toEqual([e.simulation!.richesse!.rang, e.simulation!.richesse!.niveau]);
  });
});
