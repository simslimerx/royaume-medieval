import { describe, expect, it } from 'vitest';
import { climatPour } from '../../src/carte';
import { remplissage } from '../../src/jeu/moteur/recolte';
import { boiteRecolte, objetsRecolte } from '../../src/jeu/moteur/recolte-dessin';
import { type SujetRecolte, poseRecolte } from '../../src/jeu/moteur/sujets';

describe('récolte', () => {
  it('ne montre une réserve vide qu’à zéro, et pleine qu’à ras bord', () => {
    expect([0, 0.001, 0.03, 0.5, 0.99, 1].map(remplissage)).toEqual([0, 0.125, 0.125, 0.5, 0.875, 1]);
  });
  it('dessine chaque étape à sa place, toute l’année', () => {
    const base: SujetRecolte = { genre: 'recolte', quoi: 'entame', type: 'chene', modele: 0, graine: 101, angle: 0.6, echelle: 1, vers: 2, part: 0.5, fin: 0, climat: climatPour(43) };
    for (const [quoi, type] of [['entame', 'sapin'], ['couche', 'bouleau'], ['couche', 'saule'], ['souche', ''], ['rocher', 'rocher_sauvage'], ['tas', 'fruits'], ['tas', 'bois'], ['baluchon', ''], ['terre', ''], ['branches', 'chene'], ['pierres', 'rocher_sauvage'], ['baies', 'buisson']] as const) {
      const s = { ...base, quoi, type, ...(quoi === 'tas' ? { part: 12 } : ['branches', 'pierres', 'baies'].includes(quoi) ? { part: 2 } : {}) };
      expect(objetsRecolte(s).length, quoi).toBeGreaterThan(0);
      const b = boiteRecolte(s);
      expect(b.x0 < 0 && b.y0 < 0 && b.x1 > 0 && b.y1 > 0, quoi).toBe(true);
    }
  });
  it('change de clé avec l’avancement, jamais d’identité : ce n’est pas un geste du joueur', () => {
    const s = { quoi: 'couche', type: 'chene', modele: 0, graine: 1, angle: 0, echelle: 1, vers: 1, fin: 0 } as const;
    const [a, b] = [0.1, 0.2].map((part) => poseRecolte('r:1', { x: 0, y: 0 }, { ...s, part }));
    expect(a!.cle).not.toBe(b!.cle);
    expect(a!.fixe).toBe(b!.fixe);
  });
});
