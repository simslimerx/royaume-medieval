import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { avecSim } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { detailDe, modelesDe, motDe, viseDe } from '../../src/jeu/interface/construire/modeles';
import { type Case, MATIERES } from '../../src/jeu/interface/construire/sections';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import { telephone } from './outils';

/** La liste d'une case : « pas capable de sélectionner le bois comme sol ». */
beforeAll(() => M.brancherCarte(generateur, climatPour));
/** Un pays neuf avec sa caravane, et ce qu'il faut de bûches. */
function neuf(bois: number, niveau = 1): EtatJeu {
  const e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  const s = e.simulation!;
  return avecSim(e, { richesse: { ...s.richesse!, niveau, rang: Math.ceil(niveau / 5) }, stocks: s.stocks.map((x) => ({ ...x, contenu: { ...x.contenu, bois, planches: 0 } })) });
}
const laCase = (t: ReturnType<typeof telephone>, nom: string): Case => t.s.construire.sections().find((x) => x.id === 'maison')!.cases.find((c) => c.nom === nom)!;

describe('choisir une matière', () => {
  for (const bois of [49, 1]) it(`le sol de bois se choisit d’un seul toucher, avec ${bois} bûche(s)`, () => {
    const e = neuf(bois);
    expect(e.simulation!.caravane!.lot.plancher).toBeGreaterThan(0);
    const t = telephone(e);
    t.s.ouvrirCase(laCase(t, 'Sol'));
    // Dehors, un sol se peint pour rien : ni la caravane ni un maçon n'ont à être nommés.
    const { quoi } = laCase(t, 'Sol');
    for (const m of modelesDe(t.s, quoi)) expect([m.cle, m.dispo.texte, detailDe(t.s, quoi, m).lignes.length]).toEqual([m.cle, 'Possible', 0]);
    t.choisir('sol/bois');
    expect([t.s.main?.genre, t.s.brosse.sol]).toEqual(['sol', 'bois']);
  });
  it('un mur dit son prix au mètre ; ce que l’on ne sait pas faire se dit sur sa ligne, et s’explique quand on le prend', () => {
    const t = telephone(neuf(49, 8));
    const { quoi } = laCase(t, 'Mur');
    const l = modelesDe(t.s, quoi);
    const pierre = l.find((m) => m.entree!.id.startsWith('pierre'))!;
    // Ce pays n'a pas de calcaire : cela passe avant le métier. Avec de la chaux en réserve, c'est le maçon qui manque.
    const e = neuf(49, 8);
    const avec = telephone(avecSim(e, { stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: { ...x.contenu, chaux: 9 } })) }));
    expect([pierre.dispo.mot, motDe(quoi, pierre)]).toEqual(['Pas de calcaire ici', 'Tracer']);
    expect(modelesDe(avec.s, quoi).find((m) => m.cle === pierre.cle)!.dispo.mot).toBe('Maçon');
    expect(detailDe(t.s, quoi, l.find((m) => m.entree!.id === 'colombages')!)).toMatchObject({ temps: 'Prix pour un mètre', lignes: expect.arrayContaining([expect.objectContaining({ ressource: 'bois' })]) });
    const dit = vi.spyOn(t.s, 'avis');
    t.s.ouvrirCase(laCase(t, 'Mur'));
    t.choisir(pierre.cle);
    expect(t.s.materiaux.mur).toMatch(/^pierre/);
    expect(dit.mock.calls.map((x) => x[0]).join()).toMatch(/pas de calcaire : pas de chaux ici/);
  });
  it('la liste s’ouvre sur ce que porte la caravane', () => {
    const t = telephone(neuf(49));
    const { quoi } = laCase(t, 'Mur');
    expect(viseDe(t.s.partie.etat, modelesDe(t.s, quoi))!.entree!.id).toBe('bois');
    expect(MATIERES.mur.types.length).toBeGreaterThan(modelesDe(t.s, quoi).length);
  });
});
