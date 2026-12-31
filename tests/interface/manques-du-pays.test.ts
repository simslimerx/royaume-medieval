import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { dOuVient } from '../../src/jeu/interface/atelier';
import { devisObjet } from '../../src/jeu/interface/devis';
import { type Detail, detailDe, modelesDe } from '../../src/jeu/interface/construire/modeles';
import { sectionsDe } from '../../src/jeu/interface/construire/sections';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';
import { type Gisement, commencer, faisable, manquesDuPays } from '../../src/simulation';
import { telephone } from './outils';

/** Ce qu'un pays n'a pas (décision du créateur : laisser, mais le dire) : avant « Bâtir », et partout où l'on cherche d'où vient une matière. */
beforeAll(() => { vi.spyOn(performance, 'now').mockReturnValue(0); brancherCarte(generateur, climatPour); });
afterAll(() => void vi.restoreAllMocks());

const pays = (graine: number, contenu: Partial<Record<IdRessource, number>> = {}): EtatJeu => {
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine }));
  if (!r.ok) throw new Error(r.raison);
  const e = allumer(sansCaravane(r.etat), true);
  const s = e.simulation!;
  return { ...e, simulation: { ...s, richesse: { ...s.richesse!, rang: 6, niveau: 30 } as never, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, ...contenu } })) } };
};
/** Tout le tiroir de Construire, au niveau 30. */
const tiroir = (e: EtatJeu): { nom: string; mot: string; d: Detail }[] => {
  const t = telephone(e);
  return sectionsDe(e).flatMap((x) => x.cases).flatMap((c) => modelesDe(t.s, c.quoi).map((m) => ({ nom: m.nom, mot: m.dispo.mot, d: detailDe(t.s, c.quoi, m) })));
};
const demande = (d: Detail, r: IdRessource): boolean => d.lignes.some((l) => l.ressource === r && l.manque > 0);

describe('ce que ce pays n’a pas', () => {
  it.each<[number, Gisement[]]>([[1, ['calcaire']], [2, ['calcaire', 'gres']], [4, ['gres']], [10, ['gres', 'sable']], [12, []]])('pays %i : %j, et le tiroir le dit pour tout ce qui en demande, et pour rien d’autre', (graine, sans) => {
    const e = pays(graine);
    expect([...manquesDuPays(e)].sort()).toEqual(sans);
    const l = tiroir(e);
    expect(l.length).toBeGreaterThan(150);
    for (const [r, gisement, dit] of [['chaux', 'calcaire', 'Ce pays n’a pas de calcaire : pas de chaux ici.'], ['calcaire', 'calcaire', 'Ce pays n’a pas de calcaire'], ['gres', 'gres', 'Ce pays n’a pas de grès.']] as const) {
      const ceux = l.filter((x) => demande(x.d, r));
      expect(ceux.length).toBeGreaterThan(0);
      for (const x of ceux) expect((x.d.note ?? '').includes(dit), `${x.nom} : ${x.d.note}`).toBe(sans.includes(gisement));
    }
    // Pas un maçon à engager pour rien, ni deux fois la même phrase.
    for (const { nom, d: { note = '' } } of l.filter((x) => /n’a pas de (calcaire|grès)/.test(x.d.note ?? ''))) {
      expect(note, nom).not.toMatch(/engage|leçon|seul,/);
      expect(note.split('calcaire').length, nom).toBeLessThan(3);
    }
  }, 60000);
  it('la carte le dit en court, avec le modèle conseillé dessous', () => {
    const x = tiroir(pays(1)).find((y) => y.nom === 'Murs de pierre')!;
    expect(x.mot).toBe('Pas de calcaire ici');
    expect(x.d.note).toBe('Ce pays n’a pas de calcaire : pas de chaux ici. Choisis plutôt des murs de bois.');
  });
  it('qui a de la chaux en réserve n’en entend pas parler', () => {
    const e = pays(1, { chaux: 500, calcaire: 500 });
    expect(tiroir(e).filter((x) => /calcaire/.test(x.d.note ?? ''))).toEqual([]);
  });
  it('« d’où cela vient » et le devis le disent aussi ; ailleurs, la phrase d’avant', () => {
    expect(['chaux', 'calcaire', 'marbre', 'gres'].map((r) => dOuVient(pays(2), r as IdRessource))).toEqual(['Chaux : ce pays n’a pas de calcaire, donc pas de chaux.', 'Calcaire : ce pays n’en a pas.', 'Marbre : ce pays n’a pas de calcaire, donc pas de marbre.', 'Grès : ce pays n’en a pas.']);
    expect(dOuVient(pays(12), 'chaux')).toBe('Chaux : cuis du calcaire dans une meule à briques.');
    expect(devisObjet(pays(1), 'exterieur', 'fontaine')!.raison).toBe('Ce pays n’a pas de calcaire : pas de chaux ici.');
  });
  it('aucune règle n’a bougé : ce que l’on sait faire se lit comme avant', () => {
    expect(faisable(pays(1), { genre: 'mur', type: 'bois' })).toEqual(faisable(pays(12), { genre: 'mur', type: 'bois' }));
    expect(faisable(pays(1), { genre: 'mur', type: 'pierre' }).possible).toBe(faisable(pays(12), { genre: 'mur', type: 'pierre' }).possible);
  });
});
