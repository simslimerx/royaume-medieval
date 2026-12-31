import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireFile } from '../../src/jeu/interface/file';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { avec, brancher, ok, proches, rallier } from './joueur';

/** « J'ai cliqué sur un endroit et maintenant le personnage attend. Il peut continuer à faire ce qu'il fait s'il attend plus de 1 sec. » (le créateur, version 6.006) */
brancher();
const J = S.ID_JOUEUR;
const moi = (e: EtatJeu): Personne => e.simulation!.personnes.find((p) => p.id === J)!;
/** Une partie neuve, à telle heure, et deux arbres : demandés l'un après l'autre, ou seulement désignés. */
function partie(heure: number, sorte: 'ordres' | 'designes' | 'rien'): { e: EtatJeu; arbres: string[] } {
  let e = peupler(avec(3).e);
  e = S.avancer(e, Math.max(0, heure - e.horloge.heure));
  const arbres = proches(e, 'arbre', 3).map((s) => { e = rallier(e, s); return s.id; });
  for (const sauvageId of sorte === 'rien' ? [] : arbres.slice(0, 2)) {
    const d = { genre: 'abattre' as const, sauvageId };
    e = ok(sorte === 'ordres' ? S.ordonner(e, J, d, { file: true }) : S.designer(e, d)).etat;
  }
  return { e: S.avancer(e, 0.2), arbres };
}
const vaLa = (e: EtatJeu): EtatJeu => ok(S.allerA(e, { x: moi(e).x + 5, y: moi(e).y + 5 })).etat;
const arrive = (e: EtatJeu): EtatJeu => { let x = e; for (let i = 0; i < 120 && !moi(x).activite.halte; i++) x = S.avancer(x, 1 / 60); expect(moi(x).activite.halte).toBe(true); return x; };
/** Minutes de jeu avant qu'il se remette à l'ouvrage. */
const attente = (e: EtatJeu): number => { let x = e; for (let i = 1; i <= 90; i++) { x = S.avancer(x, 1 / 60); if (moi(x).activite.genre === 'travailler') return i; } return Infinity; };

describe('après un toucher du sol', () => {
  it.each([[10, 'ordres'], [10, 'designes'], [19.2, 'ordres'], [19.2, 'designes']] as const)('à %s h, %s : il s’y remet au bout d’une seconde (trois minutes de jeu)', (heure, sorte) => {
    const e = arrive(vaLa(partie(heure, sorte).e));
    const n = attente(e);
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(5);
  });
  it('la file reprend dans le même ordre : rien n’est perdu ni doublé', () => {
    const { e } = partie(10, 'ordres');
    const avant = moi(e).ordres.map((o) => o.id);
    expect(avant).toHaveLength(2);
    let x = arrive(vaLa(e));
    expect(moi(x).ordres.map((o) => o.id)).toEqual(avant);
    x = S.avancer(x, 0.2);
    expect(moi(x).ordres.map((o) => o.id)).toEqual(avant);
    expect(moi(x).activite.ordre).toBe(avant[0]);
    expect(x.simulation!.taches).toHaveLength(e.simulation!.taches.length);
  });
  it('un ordre donné pendant la seconde d’attente passe devant, et part aussitôt', () => {
    const { e, arbres } = partie(10, 'ordres');
    let x = arrive(vaLa(e));
    x = ok(S.ordonner(x, J, { genre: 'abattre', sauvageId: arbres[2]! }, { devant: true })).etat;
    const premier = moi(x).ordres[0]!;
    x = S.avancer(x, 2 / 60);
    expect(moi(x).activite.cle).toBe(premier.cle);
    expect(moi(x).ordres).toHaveLength(3);
  });
  it('sans rien à faire, il attend, et le jeu a raison de le dire', () => {
    const x = S.avancer(arrive(vaLa(partie(10, 'rien').e)), 0.2);
    expect(attente(x)).toBe(Infinity);
    expect(lireFile(x)!.maintenant.nom).toBe('Attend du travail');
  });
  it('tant qu’un travail est dans la liste, jamais « Attend du travail »', () => {
    for (const sorte of ['ordres', 'designes'] as const) {
      let x = vaLa(partie(10, sorte).e);
      const vus = new Set<string>();
      for (let i = 0; i < 60; i++) {
        x = S.avancer(x, 1 / 60);
        const f = lireFile(x)!;
        if (f.ensuite.length + f.apres.length) expect(f.maintenant.nom).not.toMatch(/^Attend du travail/);
        if (moi(x).activite.halte) vus.add(`${f.maintenant.nom} | ${f.maintenant.avant ?? ''}`);
      }
      expect([...vus]).toEqual([expect.stringMatching(sorte === 'ordres' ? /^Couper : / : /^Reprend dans un instant \| Couper : /)]);
    }
  });
  /** Quelqu'un qui reste planté là, à tant de mètres de l'endroit touché. */
  const avecQuelquUn = (e: EtatJeu, plusLoin: number, o: Partial<Personne> = {}): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, { ...nouvellePersonne({ id: 'aubin', nom: 'Aubin', statut: 'solde', vocation: 'paysan', metiers: {}, x: moi(e).x + 5 + plusLoin, y: moi(e).y + 5 }), autonome: false, contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 1e9 }, activite: { genre: 'oisif', etape: 'faire', reste: 9 }, ...o }] } });
  it('envoyé auprès de quelqu’un, il reste le temps de parler ; plus loin, non', () => {
    const { e } = partie(10, 'designes');
    const x = arrive(vaLa(avecQuelquUn(e, 1)));
    expect(lireFile(x)!.maintenant).toMatchObject({ nom: 'Attend', avant: 'Reste un moment auprès d’Aubin, puis reprend.' });
    expect(attente(x)).toBeGreaterThan(50);
    expect(attente(arrive(vaLa(avecQuelquUn(e, 9))))).toBeLessThanOrEqual(5);
  });
  it('si l’autre s’en va, il reprend aussitôt son travail', () => {
    const x = S.avancer(arrive(vaLa(avecQuelquUn(partie(10, 'designes').e, 1))), 0.2);
    expect(moi(x).activite.halte).toBe(true);
    const seul = { ...x, simulation: { ...x.simulation!, personnes: x.simulation!.personnes.filter((p) => p.id === J) } };
    expect(attente(seul)).toBeLessThanOrEqual(5);
  });
  it('un travail bloqué se dit, avec sa raison', () => {
    const { e } = partie(10, 'designes');
    const x = S.avancer(ok(S.reglerImportance(e, 'abattre', 0)).etat, 0.2);
    expect(moi(x).activite.genre).toBe('oisif');
    const { nom, avant } = lireFile(x)!.maintenant;
    expect(nom).toBe('Attend');
    expect(avant).toMatch(/est arrêté : remonte son importance/);
  });
});
