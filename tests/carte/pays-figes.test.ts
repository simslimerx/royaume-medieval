import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { VERSION_GENERATEUR, animauxDuBloc, genererCarte, guesDe, sauvagesDuBloc, type Carte, type TailleCarte } from '../../src/carte';
import { VERSION_ETAT } from '../../src/jeu/contrat';

vi.setConfig({ testTimeout: 120_000 });

/**
 * Les pays des joueurs ne sont jamais enregistrés : ils se refabriquent à chaque ouverture, à partir de leur graine.
 * Empreintes relevées sur la version 4.044, AVANT l'arrivée du pays de 2000 m. Si l'une change, des villages se
 * retrouvent dans l'eau : c'est le code qu'il faut corriger, pas cette liste.
 */
const FIGES: readonly (readonly [TailleCarte, number, string])[] = [
  ['petite', 7, '312112e3c2481b4895014dfb'],
  ['petite', 42, 'f0df6cd1904efb823b48f166'],
  ['petite', 2024, 'cefc80b0cd05a46682bba6a2'],
  ['petite', 90210, '7cfc7956389ee541730b7501'],
  ['moyenne', 7, '54223bb7d0703f79ab8bbd7a'],
  ['moyenne', 42, '38859e878e3985e6c9b6decd'],
  ['moyenne', 2024, '36caf6a399f1804d89d611e9'],
  ['moyenne', 90210, '51dc64ada571d5cebbc7e950'],
  ['grande', 7, '8f3b828afaf52cb11b69d7e0'],
  ['grande', 42, 'dc919174c85d2de9b99984f1'],
  ['grande', 2024, 'c3d866e1f5bd47be6cf876f3'],
  ['grande', 90210, 'cc417f32f424c51ac4eef67f'],
];

/** Tout ce que le joueur peut voir du pays : couches, lieux, gisements, gués, arbres et animaux. */
function empreinte(c: Carte): string {
  const h = createHash('sha256');
  for (const t of [c.sols, c.eaux, c.relief, c.varietes]) h.update(t);
  h.update(JSON.stringify([c.graine, c.taille, c.cote, c.depart, c.lieux, c.gisements, guesDe(c)]));
  for (let y = 0; y * 32 < c.cote; y++) for (let x = 0; x * 32 < c.cote; x++) h.update(JSON.stringify([sauvagesDuBloc(c, x, y), animauxDuBloc(c, x, y)]));
  return h.digest('hex').slice(0, 24);
}

it.each(FIGES)('pays figé : %s, graine %i', (taille, graine, attendue) => {
  expect(empreinte(genererCarte(graine, taille))).toBe(attendue);
});

it('les versions n’ont pas bougé', () => {
  expect([VERSION_GENERATEUR, VERSION_ETAT]).toEqual([3, 5]);
});
