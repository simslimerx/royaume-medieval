import { describe, expect, it } from 'vitest';
import { TOITS } from '../../src/donnees/materiaux';
import { ETAT_RICHE } from '../../src/jeu/banc/scene-essai';
import { ecrireLumiere, porteeDe } from '../../src/jeu/moteur/lumieres-gl';
import { clePlan } from '../../src/jeu/moteur/sujets';
import { envPourHeure } from '../../src/rendu/env';
import { lumiereAmbiance, lumiereFlamme } from '../../src/rendu/lumieres';
import { toitDeNuit } from '../../src/rendu/maison/toits-riches';
import { eclatMetal } from '../../src/rendu/metaux';
import { PALETTE, lireCouleur } from '../../src/rendu/palette';
import { FLOTTANTS_LUMIERE } from '../../src/jeu/moteur/gl';

describe('éclat des métaux', () => {
  it('ne change rien le jour, avive la nuit, et s’isole en noir', () => {
    const [jour, nuit] = [envPourHeure(13), envPourHeure(0)];
    expect(eclatMetal(PALETTE.or, jour)).toBe(PALETTE.or);
    const [r, , b] = lireCouleur(eclatMetal(PALETTE.or, nuit));
    const [r0, , b0] = lireCouleur(PALETTE.or);
    expect(r).toBeGreaterThan(r0);
    expect(b).toBeLessThan(b0);
    expect(lireCouleur(eclatMetal(PALETTE.or, { ...nuit, metal: 'noir' }))).toEqual([0, 0, 0]);
  });
  it('ne touche qu’aux toits de métal ou vernis', () => {
    for (const t of Object.values(TOITS)) {
      expect(toitDeNuit(t, envPourHeure(13))).toBe(t);
      if (!['cuivre', 'toit_dore', 'tuiles_vernissees'].includes(t.id)) expect(toitDeNuit(t, envPourHeure(0))).toBe(t);
    }
  });
});

describe('lumières pour la carte graphique', () => {
  const carre = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
  const sommets = (l: Parameters<typeof porteeDe>[0]) => {
    let n = 0;
    ecrireLumiere({ ajouter: (...v) => void (n += v.length) }, { l, part: 1 }, 0);
    return n / FLOTTANTS_LUMIERE;
  };
  it('écrit un carré, plus sa découpe s’il y en a une', () => {
    expect(sommets(lumiereFlamme(1, 1, 3))).toBe(6);
    expect(sommets({ ...lumiereFlamme(1, 1, 3), decoupe: carre })).toBe(6 + 12);
    expect(sommets(lumiereAmbiance(carre, 0.5))).toBe(12);
  });
  it('borne la portée à la pièce', () => {
    expect(porteeDe({ ...lumiereFlamme(1, 1, 3), decoupe: carre })).toEqual({ x0: 0, y0: 0, x1: 4, y1: 4 });
    expect(porteeDe(lumiereFlamme(1, 1, 3)).x1).toBeGreaterThan(4.6);
  });
});

it('changer le style d’une porte change l’image de la maison', () => {
  const plan = ETAT_RICHE.maisons[0]!;
  expect(clePlan({ ...plan, ouvertures: plan.ouvertures.map((o) => ({ ...o, style: undefined })) }).cle).not.toBe(clePlan(plan).cle);
});
