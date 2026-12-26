import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { creerVillage } from '../../src/jeu/interface/essai/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { brancherCarte, contientCase, contoursMonde, deserialiser, estRoute, serialiser } from '../../src/modele';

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
    for (const t of ['chat', 'chien', 'potager', 'puits', 'lanterne_jardin', 'ruche_paille', 'ruche_tronc', 'rucher_planches', 'petite_serre', 'grande_serre', 'bucher', 'meule_foin', 'grenier_pilotis', 'cloture_piquets']) expect(types, t).toContain(t);
    expect(etat.exterieurs.filter((e) => e.texte).length).toBeGreaterThanOrEqual(3);
  });
  it('ses rues sont des sols peints, et rien n’est bâti dessus', () => {
    expect(etat.traces.filter((t) => estRoute(t.type))).toEqual([]);
    expect(etat.dallages!.map((d) => d.sol).sort()).toEqual(['gravier', 'paves', 'terre_battue']);
    const surRue = (x: number, y: number) => etat.dallages!.some((d) => contientCase(d.cases, Math.floor(x * 2), Math.floor(y * 2)));
    for (const m of etat.maisons) expect(contoursMonde(m).flat().some((p) => surRue(p.x, p.y)), m.id).toBe(false);
    for (const e of etat.exterieurs) expect(surRue(e.x, e.y), e.type).toBe(false);
    for (const t of etat.traces) expect(t.trace.some((p) => surRue(p.x, p.y)), t.type).toBe(false);
  });
  it('un pont enjambe la rivière', () => {
    expect(etat.ponts).toHaveLength(1);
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
