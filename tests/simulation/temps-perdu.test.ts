import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher } from './joueur';

/** La part de son temps où un employé ne fait rien (`temps-perdu.ts`). */
brancher();
const D = domaine();
const lui = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((p) => p.id === 'ouvrier-0')!;
it('se compte debout, pour ses gens seulement, et se garde dans la sauvegarde', () => {
  let e = engagerA(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } })), 'paysan', { x: D.o.x + 16, y: D.o.y + 13 }, 0);
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  expect(S.partSansRienFaire(lui(e))).toBeNull();
  // Il vaque : sa phrase dit qu'il attend, et non « Fait le tour des champs ».
  const dit = (consignes: readonly S.Consigne[]): string => S.gens(avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, consignes, activite: { genre: 'vaquer', etape: 'faire', depuis: 0 } as never } : q)) })).find((q) => q.id === 'ouvrier-0')!.phrase;
  expect([dit([]), dit([{ travaux: ['abattre'] }])]).toEqual(['Attend une liste de travaux', 'Attend du travail']);
  let [heures, rien] = [0, 0];
  for (let i = 0; i < 48; i++) { e = S.avancer(e, 1); const { genre } = lui(e).activite; if (genre !== 'dormir') { heures++; if (genre === 'oisif' || genre === 'vaquer') rien++; } }
  expect(heures).toBeGreaterThan(20);
  expect(Math.abs(S.partSansRienFaire(lui(e))! - (100 * rien) / heures)).toBeLessThan(12);
  expect(e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!.eveil).toBeUndefined();
  const lu = M.deserialiser(M.serialiser(e));
  expect(lu.ok && lu.etat.simulation!.personnes.find((p) => p.id === 'ouvrier-0')!.eveil).toEqual(lui(e).eveil);
});
it('cent pour cent, zéro, et le passé qui s’efface', () => {
  expect(S.partSansRienFaire({ eveil: { heures: 20, rien: 20 } })).toBe(100);
  expect(S.partSansRienFaire({ eveil: { heures: 20, rien: 0 } })).toBe(0);
  expect(S.partSansRienFaire({ eveil: { heures: 3, rien: 3 } })).toBeNull();
});
