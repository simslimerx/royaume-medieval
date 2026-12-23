import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { creerVillage } from '../../src/jeu/interface/essai/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { brancherCarte, deserialiser, serialiser } from '../../src/modele';

describe('pays d’essai avec un village', () => {
  let etat: EtatJeu;
  const parts: number[] = [];
  beforeAll(async () => {
    brancherCarte(generateur, climatPour);
    etat = await creerVillage((p) => parts.push(p));
  });

  it('quinze bâtiments meublés, de plusieurs rangs de richesse', () => {
    expect(etat.maisons).toHaveLength(15);
    for (const m of etat.maisons) expect(etat.meubles.some((x) => x.maisonId === m.id), m.id).toBe(true);
    expect(new Set(etat.maisons.map((m) => TOITS[m.toit]!.niveau)).size).toBeGreaterThanOrEqual(6);
    expect(etat.maisons.flatMap((m) => m.pieces).filter((p) => SOLS[p.sol]!.niveau >= 7).length).toBeGreaterThanOrEqual(6);
    expect(etat.maisons.flatMap((m) => m.pieces).some((p) => MURS[p.mur]!.niveau >= 8)).toBe(true);
  });
  it('des bêtes, des jardins, des réserves et des pancartes', () => {
    const types = new Set([...etat.meubles, ...etat.exterieurs, ...etat.traces].map((x) => x.type));
    for (const t of ['chat', 'chien', 'potager', 'puits', 'lanterne_jardin', 'ruche_paille', 'ruche_tronc', 'rucher_planches', 'petite_serre', 'grande_serre', 'bucher', 'meule_foin', 'grenier_pilotis', 'cloture_piquets', 'route_terre', 'route_gravier', 'route_pavee']) expect(types, t).toContain(t);
    expect(etat.exterieurs.filter((e) => e.texte).length).toBeGreaterThanOrEqual(3);
  });
  it('un pont enjambe la rivière', () => {
    expect(etat.traces.flatMap((t) => t.ponts ?? [])).toHaveLength(1);
  });
  it('tout est valide : la partie se relit sans aucune réparation, et la création avance jusqu’au bout', () => {
    const r = deserialiser(serialiser(etat));
    expect(r.ok && r.reparations).toEqual([]);
    expect(parts).toEqual([...parts].sort((a, b) => a - b));
    expect(parts.at(-1)).toBe(1);
  });
  it('toujours le même', async () => {
    expect(serialiser(await creerVillage())).toBe(serialiser(etat));
  });
});
