import { beforeAll, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { aLHeure, noir } from '../../src/jeu/banc/noir';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { brancherCarte } from '../../src/modele';

beforeAll(() => brancherCarte(generateur, climatPour));
it('une lanterne posée chez soi se règle d’un toucher ; maisons éteintes, elle n’a pas de carte, comme avant', () => {
  const e = aLHeure(noir().e, 23);
  const id = e.meubles.find((m) => m.type === 'lanterne')!.id;
  const fiche = (x: EtatJeu) => ficheDe(x, { meubleId: id });
  const choisie = (x: EtatJeu): string[] => fiche(x)!.lignes.filter((l) => l.choisie).map((l) => l.nom);
  expect(fiche(e)!.lignes.map((l) => l.nom)).toEqual(['Automatique', 'Toute la nuit', 'Éteinte']);
  expect([fiche(e)!.avance!.texte, choisie(e)]).toEqual(['Encore 1 nuit', ['Toute la nuit']]);
  const r = fiche(e)!.lignes[0]!.ordre!(e);
  expect(r.ok && choisie(r.etat)).toEqual(['Automatique']);
  const { demeures: _d, ...sim } = e.simulation!;
  expect(fiche({ ...e, simulation: sim })).toBeNull();
});
