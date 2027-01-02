import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { friche, avecGens, rueAgee, rueNeuve, rueTombee } from '../../src/jeu/banc/vieillir';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { ruineSous } from '../../src/jeu/interface/vieillir';
import * as S from '../../src/simulation';
import { brancher, ok } from '../simulation/joueur';

/** La fiche d'une maison qui vieillit, et celle d'une ruine. */
brancher();
const { ids, ou } = rueNeuve();
const ligne = (e: EtatJeu, c: Parameters<typeof ficheDe>[1], id: string) => ficheDe(e, c)!.lignes.find((l) => l.id === id);
const maison = { maisonId: ids['torchis']! };
const ruine = { ruineId: ids['tour']! };

describe('la fiche d’une maison', () => {
  it('son état, qui l’entretient, et un seul bouton pour réparer', () => {
    expect(ligne(rueAgee(0), maison, 'etat-maison')!.court).toBe('Comme neufs');
    expect(ligne(rueAgee(0), maison, 'reparer')).toBeUndefined();
    const e = rueAgee(3);
    expect(ligne(e, maison, 'etat-maison')).toMatchObject({ court: 'Délabrés', sorte: 'etat' });
    expect(ficheDe(e, maison)!.lignes.filter((l) => l.id === 'reparer').map((l) => l.nom)).toEqual(['Réparer la maison']);
    expect(ligne(e, maison, 'entretien')!.court).toBe('Personne');
    const moi = ok(ligne(e, maison, 'entretien')!.ordre!(e) as S.ResultatTache).etat;
    expect(ligne(moi, maison, 'entretien')!.court).toBe('Toi');
  });
  it('réparer : ses gens y vont, et on peut les aider', () => {
    const e = avecGens(rueAgee(2));
    const r = ligne(e, maison, 'reparer')!;
    expect(r.sorte).toBe('proposee');
    const apres = ok(r.ordre!(e) as S.ResultatTache).etat;
    expect(apres.simulation!.taches.find((t) => t.genre === 'reparer')!.pour).toBeUndefined();
    expect(ligne(apres, maison, 'reparer')!.bouton).toBe('Arrêter');
    expect(ok(ligne(apres, maison, 'aider')!.ordre!(apres) as S.ResultatTache).etat.simulation!.personnes[0]!.ordres).toHaveLength(1);
  });
  it('sans ce lot, rien ne s’ajoute', () => {
    const { demeures: _d, ...sim } = rueAgee(0).simulation!;
    expect(ficheDe({ ...rueAgee(0), simulation: sim }, maison)!.lignes.some((l) => l.id === 'etat-maison' || l.id === 'entretien')).toBe(false);
  });
});
describe('la fiche d’une ruine', () => {
  const e = rueTombee();
  it('on la touche, elle dit ce qui attend et ce qui est perdu ; déblayer demande Oui', () => {
    expect(ruineSous(e, ou['tour']!)!.id).toBe(ids['tour']);
    const f = ficheDe(e, ruine)!;
    expect(f.titre).toBe('Ruine');
    expect(f.infos!.map((i) => i.texte).join(' ')).toMatch(/étages sont tombés.*Sous les débris/);
    expect(f.lignes.map((l) => l.id)).toEqual(['ramasser', 'deblayer', 'laisser']);
    expect(ligne(e, ruine, 'deblayer')!.question!.texte).toMatch(/Construire/);
  });
  it('seul, c’est lui qui ramasse ; avec des gens, ce sont eux', () => {
    const seul = ok(ligne(e, ruine, 'ramasser')!.ordre!(e) as S.ResultatTache).etat;
    expect(seul.simulation!.personnes[0]!.ordres).toHaveLength(1);
    const g = avecGens(e);
    const eux = ok(ligne(g, ruine, 'ramasser')!.ordre!(g) as S.ResultatTache).etat;
    expect(eux.simulation!.personnes[0]!.ordres).toHaveLength(0);
    expect(ligne(eux, ruine, 'ramasser')!.bouton).toBe('Arrêter');
  });
  it('dix ans plus tard, la nature a tout repris', () => expect(ficheDe(friche(10), ruine)!.infos!.some((i) => /nature a tout repris/.test(i.texte))).toBe(true));
});
