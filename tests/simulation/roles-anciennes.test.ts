import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { HABIT_DU_CRAN } from '../../src/simulation/donnees/habits';
import { brancher } from './joueur';
import { verifierComptes } from './verifier';

/** Les parties d'avant le rôle des meubles : elles s'ouvrent sans rien perdre, et la suite tient ses comptes. */
brancher();
vi.setConfig({ testTimeout: 300_000 });
const parties = ['parties-v3-042.json', 'parties-v4-043.json', 'parties-v4-049.json'].flatMap((f) =>
  Object.entries((JSON.parse(readFileSync(new URL(`../interface/${f}`, import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties).map(([nom, texte]) => [`${f} : ${nom}`, texte] as const));
const lire = (t: string): EtatJeu => { const r = M.deserialiser(t); if (!r.ok) throw new Error(r.raison); return r.etat; };
/** Deux villages d'essai ont reçu leur pain à la main : leurs comptes ne tombaient déjà pas juste dans le fichier. */
const juste = (e: EtatJeu): boolean => { try { verifierComptes(e); return true; } catch { return false; } };
it('les autres tenaient leurs comptes', () => expect(parties.filter(([, t]) => !juste(lire(t))).map(([n]) => n)).toEqual(['parties-v3-042.json : village, trois jours de plus', 'parties-v4-049.json : village']));
describe.each(parties)('%s', (_nom, texte) => {
  it('le même pays ; puis relu, puis cinq jours de plus', () => {
    const avant = lire(texte);
    const e = peupler(avant);
    const [s0, s] = [avant.simulation!, e.simulation!];
    // L'habit au niveau des gens (`tenue.test.ts`) : le personnage reçoit celui de son rang, compté au départ, et c'est tout ce qui s'ajoute.
    const habit = HABIT_DU_CRAN[s.richesse!.rang - 1]!;
    expect(s.roles).toEqual({ depuis: s.pas, tenue: { depuis: s.pas, offert: true }, habits: { [S.ID_JOUEUR]: habit } });
    expect([(s.bilan.depart[habit] ?? 0) - (s0.bilan.depart[habit] ?? 0), (s.bilan.utilise[habit] ?? 0) - (s0.bilan.utilise[habit] ?? 0)]).toEqual([1, 1]);
    expect([e.maisons, e.meubles, e.exterieurs]).toEqual([avant.maisons, avant.meubles, avant.exterieurs]);
    expect([s.stocks, s.pieces]).toEqual([s0.stocks, s0.pieces]);
    const plus = S.avancer(e, 24 * 5);
    if (juste(avant)) verifierComptes(plus);
    expect(plus.simulation!.personnes.length).toBeGreaterThanOrEqual(1);
    expect(S.alertes(plus).filter((a) => a.id === 'sel')).toEqual([]);
    expect(lire(M.serialiser(plus)).simulation!.roles).toEqual(plus.simulation!.roles);
  });
});
