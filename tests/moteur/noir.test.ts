import { describe, expect, it } from 'vitest';
import { type LumierePosee, PART_VIVE, ecrireLumiere } from '../../src/jeu/moteur/lumieres-gl';
import { dansLeNoir, envDuNoir, grandeurDe, lueurSousTerre, noirDe, vifDe } from '../../src/jeu/moteur/noir';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lumiereAmbiance, lumiereFlamme, lumiereOuverture } from '../../src/rendu/lumieres';

describe('le noir', () => {
  it('sous une maison seulement : ni dehors, ni en haut, ni dans la mine', () => {
    expect([undefined, { lieu: 'maison-1', n: 0 }, { lieu: 'maison-1', n: 2 }, { lieu: 'montagne', n: -3 }].map(noirDe)).toEqual([0, 0, 0, 0]);
    expect([-1, -2].map((n) => noirDe({ lieu: 'maison-1', n }))).toEqual([1, 2]);
  });
  it('le deuxième sous-sol est tout noir, et l’heure n’y change rien', () => {
    expect(envDuNoir(2).ambiance).toBe('#000000');
    expect(envDuNoir(1).ambiance).not.toBe('#000000');
    for (const n of [1, 2] as const) expect(envDuNoir(n)).toMatchObject({ nuit: 1, ombre: { force: 0 } });
  });
  it('seules les flammes éclairent : ni clarté de pièce, ni lueur de fenêtre', () => {
    const l = (x: LumierePosee['l']): LumierePosee => ({ l: x, part: 1 });
    const carre = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
    const r = dansLeNoir([l(lumiereAmbiance(carre, 0.5)), l(lumiereOuverture(0, 0, 0)), l(lumiereFlamme(1, 1, 3, 0.9))]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ franche: true, l: { x: 1, y: 1, rayon: 3 } });
  });
});

describe('ce que l’on porte', () => {
  const etat = { meubles: [], simulation: { demeures: { depuis: 0, soins: [], ruines: [] }, ranges: [{ id: 'a', type: 'torche' }, { id: 'b', type: 'lanterne', richesse: 3 }], personnes: [{ id: 'un', lumiere: 'a', auNiveau: -1 }, { id: 'deux', lumiere: 'b', auNiveau: -1 }, { id: 'trois', lumiere: 'parti', auNiveau: -1 }, { id: 'quatre', auNiveau: -1 }, { id: 'cinq', lumiere: 'b' }] } } as unknown as EtatJeu;
  const qui = (id: string, joueur = false): LumierePosee | null => lueurSousTerre(etat, { id, x: 2, y: 3 }, joueur);
  it('la torche danse plus que la lanterne, qui porte plus loin', () => {
    const [t, l] = [qui('un')!, qui('deux')!];
    expect([t.l.rayon, l.l.rayon]).toEqual([2.4, 5]);
    expect(t.vif!).toBeGreaterThan(l.vif!);
  });
  it('sans rien, le joueur devine ses pieds, les autres rien', () => {
    expect(qui('quatre')).toBeNull();
    expect(qui('trois')).toBeNull();
    // Remonté, elle est éteinte.
    expect(qui('cinq')).toBeNull();
    const p = qui('quatre', true)!;
    expect(p.l.rayon).toBeLessThan(2.4);
    expect(p.vif).toBeUndefined();
  });
});

describe('les flammes', () => {
  it('nues, elles dansent beaucoup ; derrière une vitre, un peu ; une lueur de fenêtre, jamais', () => {
    const f = lumiereFlamme(0, 0);
    expect(vifDe('torche', f)).toBe(1);
    expect(vifDe('lanterne', f)).toBeLessThan(0.5);
    expect(vifDe('lanterne', f)).toBeGreaterThan(0);
    expect(vifDe(undefined, lumiereOuverture(0, 0, 0))).toBe(0);
  });
  it('une belle lanterne posée éclaire plus loin', () => {
    expect([undefined, { type: 'torche' }, { type: 'lanterne' }].map(grandeurDe)).toEqual([1, 1, 1]);
    expect(grandeurDe({ type: 'lanterne', richesse: 3 })).toBeGreaterThan(grandeurDe({ type: 'lanterne', richesse: 1 }));
  });
  it('ce que la carte reçoit : rien de neuf sans elles ; la part qui danse ne se confond jamais avec « dedans »', () => {
    const nature = (q: Partial<LumierePosee>): number => { let n = NaN; ecrireLumiere({ ajouter: (...v) => void (n = v[11]!) }, { l: lumiereFlamme(0, 0), part: 1, ...q }, 0); return n; };
    expect([nature({}), nature({ vif: 0 }), nature({ piece: true }), nature({ piece: true, dehors: true })]).toEqual([0, 0, 1, 0]);
    for (const vif of [0.35, 1]) for (const franche of [false, true]) {
      const n = nature({ vif, ...(franche && { franche: true as const }) });
      expect(n).toBeCloseTo((vif + Number(franche)) * PART_VIVE);
      expect(n).toBeLessThan(0.5);
      expect(nature({ vif, piece: true, ...(franche && { franche: true as const }) })).toBeCloseTo(1 + n);
    }
  });
});
