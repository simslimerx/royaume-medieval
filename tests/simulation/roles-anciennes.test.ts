import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { HABIT_DU_CRAN } from '../../src/simulation/donnees/habits';
import { avoirDe } from '../../src/simulation/avoir';
import { avecSim, donner } from './ferme';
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
    expect(s.roles).toEqual({ depuis: s.pas, tenue: { depuis: s.pas, offert: true }, habits: { [S.ID_JOUEUR]: habit }, dons: { [habit]: 1 } });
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

/** Ce que la mise à jour donne ou convertit (l'habit du rang, le manteau d'avant, les bijoux mis d'office) ne fait la fortune de personne. */
describe('la mise à jour ne change ni la fortune, ni le niveau, ni le rang', () => {
  const v6 = Object.entries((JSON.parse(readFileSync(new URL('../interface/parties-v6-000.json', import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties).map(([nom, t]) => [`parties-v6-000.json : ${nom}`, t] as const);
  const place = (e: EtatJeu) => { const { rang, niveau, fetes } = e.simulation!.richesse!; return { rang, niveau, fetes }; };
  // Avant la 0.043, il n'y avait pas encore de niveaux : l'ouverture en donne un.
  it.each([...parties, ...v6].filter(([, t]) => lire(t).simulation!.richesse))('%s', (_nom, texte) => {
    const avant = lire(texte);
    const { x, y } = avant.simulation!.personnes[0]!;
    // La même, telle quelle, puis avec un bijou de chaque sorte en réserve : ils se mettent d'eux-mêmes.
    for (const a of [avant, (['bijoux_argent', 'bijoux_collier_argent'] as const).reduce((e, b) => donner(e, b, 1, { x, y }), avant)]) {
      const e = peupler(a);
      expect(Object.keys(e.simulation!.roles!.dons!).length).toBeGreaterThan(0);
      expect(avoirDe(e).total).toBeCloseTo(avoirDe(a).total, 6);
      expect(place(e)).toEqual(place(a));
    }
    const sans = avecSim(peupler(avant), { roles: { depuis: avant.simulation!.pas } });
    expect(place(S.avancer(peupler(avant), 48))).toEqual(place(S.avancer(sans, 48)));
  });
  it('le don vendu ou perdu, le même habit cousu ensuite compte comme les autres', () => {
    const e = peupler(lire(v6[0]![1]));
    const habit = e.simulation!.roles!.habits![S.ID_JOUEUR]!;
    const { habits: _h, ...roles } = e.simulation!.roles!;
    const vendu = S.avancer(avecSim(e, { roles }), 2);
    expect(vendu.simulation!.roles!.dons![habit]).toBeUndefined();
    expect(lire(M.serialiser(e)).simulation!.roles!.dons).toEqual(e.simulation!.roles!.dons);
    const { x, y } = vendu.simulation!.personnes[0]!;
    expect(avoirDe(donner(vendu, habit, 1, { x, y })).total).toBeGreaterThan(avoirDe(vendu).total);
  });
});
