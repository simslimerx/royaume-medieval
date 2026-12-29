import { describe, expect, it } from 'vitest';
import { climatPour } from '../../src/carte';
import { avancementGlobal, carreauxDuChamp, creerCarreau, creerMaisonEnChantier } from '../../src/rendu/chantiers';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import { envPourHeure } from '../../src/rendu/env';
import { poseCarreau, poseChantier, poseRallonge } from '../../src/jeu/moteur/sujets';
import { cranDe } from '../../src/jeu/moteur/vie';

const plan = { id: 'h', x: 3, y: 4, angle: 0.3, graine: 5, toit: 'chaume', pieces: [{ id: 'p', sol: 'terre_battue', mur: 'bois', contour: [{ x: -2, y: -2 }, { x: 2, y: -2 }, { x: 2, y: 2 }, { x: -2, y: 2 }] }], ouvertures: [] } as unknown as Parameters<typeof poseChantier>[0];

describe('chantiers et champs', () => {
  it('ne montre ni un cran commencé vide, ni un cran inachevé fini', () => {
    expect([0, 0.001, 0.5, 0.999, 1].map((v) => cranDe(v))).toEqual([0, 1 / 12, 0.5, 11 / 12, 1]);
  });
  it('garde l’identité de la maison d’une étape à l’autre', () => {
    const [a, b] = [0.2, 0.6].map((t) => poseChantier(plan, avancementGlobal(t)));
    expect(a!.id).toBe('h:h');
    expect(b!.id).toBe(a!.id);
    expect(b!.cle).not.toBe(a!.cle);
  });
  it('une rallonge a son propre nom, et une ombre que le moteur sait relever à chaque étape', () => {
    const grand = { ...plan, pieces: [...plan.pieces, { id: 'q', sol: 'terre_battue', mur: 'bois', contour: [{ x: -2, y: -5 }, { x: 1, y: -5 }, { x: 1, y: -2 }, { x: -2, y: -2 }] }] };
    const [a, b] = [0.2, 0.6].map((t) => poseRallonge(grand, avancementGlobal(t), plan));
    expect([a!.id, b!.id]).toEqual(['x:h', 'x:h']);
    expect(a!.cle).not.toBe(b!.cle);
    const env = { ...envPourHeure(11), climat: climatPour(20) };
    const surface = (debout?: typeof plan) => (t: number): number => enregistrerOmbre(creerMaisonEnChantier(grand, avancementGlobal(t), { tas: false, ...(debout && { debout }) }).filter((o) => o.dessinerOmbre), env).maillage?.sommets.length ?? 0;
    const etapes = [0.05, 0.25, 0.35, 0.45, 0.55, 0.75, 0.95];
    const [tout, seule] = [etapes.map(surface()), etapes.map(surface(plan))];
    for (const i of [1, 2, 3]) expect(seule[i]!).toBeLessThan(tout[i]!);
  });
  it('sait relever l’ombre d’un carreau de champ, arrêtée à ses voisins', () => {
    const cases = Array.from({ length: 16 * 4 }, (_, i) => ({ x: i % 16, y: Math.floor(i / 16) }));
    const l = carreauxDuChamp(cases, { culture: 'ble', phase: 'mure' }, 7);
    expect(l.length).toBe(2);
    const env = { ...envPourHeure(11), climat: climatPour(20) };
    for (const c of l) {
      const { maillage } = enregistrerOmbre(creerCarreau(c.sujet), env);
      // Quatre bandes autour du carreau, en plus de la culture elle-même.
      expect(maillage!.pochoir.length).toBeGreaterThanOrEqual(4 * 2 * 9);
    }
    const p = poseCarreau('c:x/0,0', l[0]!.cle, l[0]!.sujet, { x: 0, y: 0 }, l[0]!.boite);
    expect(p.fixe).toBe(p.id);
  });
});
