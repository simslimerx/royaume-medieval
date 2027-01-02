import { describe, expect, it } from 'vitest';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { MEUBLES } from '../../src/donnees/meubles';
import { OUVERTURES } from '../../src/donnees/ouvertures';
import { PLANS } from '../../src/donnees/plans';
import { modeleOuverture } from '../../src/economie';

const plan = (id: string): (typeof PLANS)[number] => PLANS.find((p) => p.id === id)!;
const styles = (id: string, type: 'porte' | 'fenetre'): (string | undefined)[] => [...new Set(plan(id).maison.ouvertures.filter((o) => o.type === type).map((o) => o.style))];

describe('les plans tout faits', () => {
  it.each(PLANS.map((p) => [p.nom, p] as const))('%s : rien n’y dépasse son niveau', (_, p) => {
    const { toit, pieces, ouvertures } = p.maison;
    const niveaux: [string, number][] = [
      [`toit ${toit}`, TOITS[toit]!.niveau],
      ...pieces.flatMap((q): [string, number][] => [[`sol ${q.sol}`, SOLS[q.sol]!.niveau], [`mur ${q.mur}`, MURS[q.mur]!.niveau]]),
      ...ouvertures.map((o): [string, number] => [modeleOuverture(o), OUVERTURES[modeleOuverture(o)]!.niveau]),
      ...p.meubles.map((m): [string, number] => [m.type, MEUBLES[m.type]!.niveau]),
    ];
    for (const [nom, niveau] of niveaux) expect(niveau, nom).toBeLessThanOrEqual(p.niveau);
    for (const o of ouvertures) expect(OUVERTURES[modeleOuverture(o)]!.type, o.id).toBe(o.type);
  });

  it('les chaumières n’ont pas de verre ; la maison d’artisan a des tuiles rouges et des croisillons', () => {
    expect(styles('chaumiere_simple', 'fenetre')).toEqual(['volet_bois']);
    expect(styles('chaumiere_double', 'fenetre')).toEqual(['toile_ciree']);
    for (const id of ['chaumiere_simple', 'chaumiere_double']) expect(styles(id, 'porte')).toEqual(['porte_planches']);
    expect(plan('maison_artisan').maison.toit).toBe('tuiles');
    expect(styles('maison_artisan', 'fenetre')).toEqual(['fenetre_croisillons']);
    expect(plan('tour_octogonale').niveau).toBe(5);
  });

  it('les tuiles rouges viennent au niveau 3, les brunes au niveau 4', () => {
    expect([TOITS.tuiles!.niveau, TOITS.tuiles_brunes!.niveau]).toEqual([3, 4]);
  });
});
