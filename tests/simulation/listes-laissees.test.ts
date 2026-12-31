import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, refus } from './joueur';

/** Un employé parti, ou au lit (`listes-laissees.ts`). */
brancher();
const D = domaine();
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const j = D.e.simulation!.personnes[0]!;
const depart = (): EtatJeu => engagerA(engagerA(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } })), 'paysan', { x: j.x + 1, y: j.y }, 0), 'cuisinier', { x: j.x, y: j.y + 1 }, 1);
const mettre = (e: EtatJeu, id: string, plus: Partial<S.Personne>): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === id ? { ...q, ...plus } : q)) });
const LISTE: S.Consigne[] = [{ travaux: ['abattre'], zone: S.zonePeinte([{ x: 4, y: 5 }, { x: 5, y: 5 }])! }, { travaux: ['scier'] }];
const lui = (e: EtatJeu, id: string): S.Personne => e.simulation!.personnes.find((q) => q.id === id)!;

describe('renvoyé', () => {
  const parti = (): EtatJeu => ok(S.renvoyer(mettre(depart(), COLIN, { consignes: LISTE }), COLIN)).etat;
  it('sa liste reste, se garde dans la sauvegarde, et le jeu le dit', () => {
    const e = parti();
    expect(e.simulation!.listesLaissees).toMatchObject([{ id: COLIN, consignes: LISTE }]);
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.listesLaissees).toEqual(e.simulation!.listesLaissees);
    expect(S.alertes(e).filter((a) => a.id === `liste-laissee:${COLIN}`)).toHaveLength(1);
  });
  it('donnée à un autre, elle vient après la sienne ; oubliée, plus rien', () => {
    const e = ok(S.donnerListeLaissee(mettre(parti(), AUBIN, { consignes: [{ travaux: ['cuisiner'] }] }), COLIN, AUBIN)).etat;
    expect(lui(e, AUBIN).consignes).toEqual([{ travaux: ['cuisiner'] }, ...LISTE]);
    expect(e.simulation!.listesLaissees).toBeUndefined();
    const oubliee = ok(S.donnerListeLaissee(parti(), COLIN)).etat;
    expect([oubliee.simulation!.listesLaissees, lui(oubliee, AUBIN).consignes]).toEqual([undefined, []]);
    expect(refus(S.donnerListeLaissee(oubliee, COLIN, AUBIN))).toMatch(/plus là/);
  });
  it('trop de travaux : refusé, et la liste reste', () => {
    const e = mettre(parti(), AUBIN, { consignes: Array.from({ length: 11 }, () => ({ travaux: ['ranger' as const] })) });
    expect(refus(S.donnerListeLaissee(e, COLIN, AUBIN))).toMatch(/12 au plus/);
  });
  it('sans liste, rien à laisser', () => expect(ok(S.renvoyer(depart(), COLIN)).etat.simulation!.listesLaissees).toBeUndefined());
});
it('au lit : ses travaux l’attendent, et on ne le dit qu’après une journée', () => {
  const e = mettre(depart(), COLIN, { consignes: LISTE });
  const dit = (depuis: number): boolean => S.alertes(mettre(e, COLIN, { alite: e.simulation!.pas - depuis })).some((a) => a.id === `absent:${COLIN}`);
  const loin = avecSim(e, { pas: 5000 });
  const la = (depuis: number): boolean => S.alertes(mettre(loin, COLIN, { alite: 5000 - depuis })).some((a) => a.id === `absent:${COLIN}`);
  expect([la(60), la(25 * 60), dit(10)]).toEqual([false, true, false]);
});
