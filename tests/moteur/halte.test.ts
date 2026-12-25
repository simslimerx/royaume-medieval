import { describe, expect, it } from 'vitest';
import type { Sauvage } from '../../src/carte/contrat';
import { signeMontre } from '../../src/jeu/moteur/guides';
import { aneDuMarchand, poseHalte } from '../../src/jeu/moteur/halte';
import { BOITES_HALTE, objetsRecolte } from '../../src/jeu/moteur/recolte-dessin';
import { type SujetRecolte, poseExterieur, poseFauchee, poseSauvage } from '../../src/jeu/moteur/sujets';

describe('la halte du marchand', () => {
  const h = { id: 'marchand-1', x: 10, y: 20 };
  it('sépare ce qui ne bouge pas de l’âne', () => {
    expect(objetsRecolte(poseHalte(h).sujet as SujetRecolte)).toHaveLength(BOITES_HALTE.length);
    const [a, b, c] = [0, 0.05, 0.5].map((t) => aneDuMarchand(h, t).ou);
    expect(a!.pose.phase).toBe(b!.pose.phase);
    expect(c!.pose.phase).not.toBe(a!.pose.phase);
    expect([c!.x, c!.y]).toEqual([a!.x, a!.y]);
  });
});

describe('ce qui change un dessin sans être un geste du joueur', () => {
  it('une feuille au babillard change la clé, pas l’identité ; un panneau nu garde celle de toujours', () => {
    const e = { id: 'p', type: 'babillard', modele: 0, graine: 1, x: 0, y: 0, angle: 0 };
    const [nu, une, deux] = [undefined, [{ id: 'a' }], [{ id: 'a' }, { id: 'b', presse: true }]].map((f) => poseExterieur(e, 12, false, undefined, f));
    expect(new Set([nu!.cle, une!.cle, deux!.cle]).size).toBe(3);
    expect(une!.fixe).toBe(deux!.fixe);
    expect(une!.fixe).toBe(nu!.cle);
  });
  it('une touffe fauchée garde sa place et sa taille', () => {
    const s = { id: 's:1:2:3', sorte: 'buisson', type: 'fougere', modele: 0, x: 4, y: 5, echelle: 1, rayon: 0.4 } as unknown as Sauvage;
    const [a, b] = [poseSauvage(s), poseFauchee(s, 0.6)];
    expect(b).toMatchObject({ taille: a.taille, x: a.x, y: a.y, sujet: { fauchee: 0.6 } });
    expect(b.cle).not.toBe(a.cle);
  });
  it('un besoin passe avant une plainte', () => {
    expect(signeMontre({ contrat: { plainte: 'Pas payé' } })).toEqual({ besoin: 'plainte', grave: false });
    expect(signeMontre({ signe: { besoin: 'faim', grave: true }, contrat: { plainte: 'Pas payé' } })?.besoin).toBe('faim');
    expect(signeMontre({ contrat: {} })).toBeUndefined();
  });
});
