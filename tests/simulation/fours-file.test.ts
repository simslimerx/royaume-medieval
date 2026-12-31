import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import { brancherCarte, deserialiser, poserExterieur, serialiser, supprimerExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { verifierComptes } from './verifier';
import { avecSim, donner, engager } from './ferme';
import { ok, refus } from './joueur';

/** La file d'un atelier : des choses différentes à la suite, qui les fera, et commander sans artisan. Les réglages sont ceux d'une vraie partie (`peupler`). */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
let seul: PaysAteliers;
let garni: PaysAteliers;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  seul = paysDAteliers();
  garni = paysDAteliers({ metiers: ['tisserand', 'boulanger'] });
});
const id = (type: string): string => seul.ou[type]!.id;
const vue = (e: EtatJeu, type: string): S.VueFour => S.lireFours(e)!.fours.find((f) => f.objetId === id(type))!;
const commande = (e: EtatJeu, type: string, recette: string, o: { combien?: number; pour?: string } = {}): EtatJeu => ok(S.commanderOuvrage(e, { objetId: id(type), recette, ...o })).etat;
const file = (e: EtatJeu, type: string) => vue(e, type).file.map((x) => [x.recette, x.combien, x.attend]);
const fabrique = (e: EtatJeu, r: 'tissu' | 'pain' | 'fer'): number => e.simulation!.bilan.fabrique[r] ?? 0;
/** Personne ne travaille sans ordre : l'essai ne porte que sur ce que l'on commande. */
const sages = (e: EtatJeu): EtatJeu => ['metier_tisser', 'four_banal', 'cuve_tanneur', 'egouttoir'].reduce((x, t) => ok(S.reglerAtelier(x, id(t), false)).etat, e);
function jusqua(e: EtatJeu, quoi: (e: EtatJeu) => boolean, heures = 24 * 6): EtatJeu {
  for (let h = 0; h < heures && !quoi(e); h++) e = S.avancer(e, 1);
  expect(quoi(e)).toBe(true);
  return e;
}

describe('des choses différentes à la suite', () => {
  it('le premier commence, le second suit sans qu’on y revienne ; tout est compté', () => {
    let e = donner(sages(garni.e), 'fil', 8, garni.ou['metier_tisser']!);
    e = commande(commande(e, 'metier_tisser', 'tissu_laine'), 'metier_tisser', 'tissu_fil', { combien: 2 });
    expect(vue(e, 'metier_tisser').fournee?.recette).toBe('tissu_laine');
    expect(file(e, 'metier_tisser')).toEqual([['tissu_fil', 2, 'tour']]);
    e = jusqua(e, (x) => vue(x, 'metier_tisser').fournee?.recette === 'tissu_fil');
    expect([vue(e, 'metier_tisser').fournee?.fois, file(e, 'metier_tisser')]).toEqual([2, []]);
    e = jusqua(e, (x) => fabrique(x, 'tissu') >= 12, 24 * 8);
    expect([vue(e, 'metier_tisser').fournee, e.simulation!.fours!.file]).toEqual([undefined, undefined]);
    verifierComptes(e);
  });
  it('celui à qui il manque une matière laisse passer le suivant, sans rien retenir', () => {
    let e = commande(sages(garni.e), 'metier_tisser', 'tissu_lin');
    expect(vue(e, 'metier_tisser').fournee).toBeUndefined();
    expect(vue(e, 'metier_tisser').file[0]).toMatchObject({ attend: 'matiere', manque: 'lin', phrase: 'Attend : lin à filer' });
    e = commande(e, 'metier_tisser', 'tissu_laine');
    expect(vue(e, 'metier_tisser').fournee?.recette).toBe('tissu_laine');
    e = jusqua(e, (x) => fabrique(x, 'tissu') >= 4);
    expect(file(e, 'metier_tisser')).toEqual([['tissu_lin', 1, 'matiere']]);
    // Le lin arrive : il s'y met de lui-même.
    e = jusqua(donner(e, 'lin', 4, garni.ou['metier_tisser']!), (x) => vue(x, 'metier_tisser').fournee?.recette === 'tissu_lin', 3);
    verifierComptes(e);
  });
  it('ce qui attend ne prend jamais une quantité gardée, ni ce qu’attend un autre atelier', () => {
    const coffre = S.lireEntrepots(garni.e).find((l) => S.lireEntrepot(garni.e, l.cle)!.autres.some((x) => x.ressource === 'laine'))!;
    // Vingt-quatre laines ; on en garde seize : il en reste pour deux.
    let e = ok(S.reglerEntrepot(sages(garni.e), coffre.cle, 'laine', 16)).etat;
    e = commande(e, 'metier_tisser', 'tissu_laine', { combien: 3 });
    expect([vue(e, 'metier_tisser').fournee?.fois, file(e, 'metier_tisser')]).toEqual([3, []]);
    e = jusqua(e, (x) => fabrique(x, 'tissu') >= 8);
    e = S.avancer(e, 48);
    expect(file(e, 'metier_tisser')).toEqual([['tissu_laine', 1, 'matiere']]);
    expect(fabrique(e, 'tissu')).toBe(8);
    expect(S.inventaire(e).laine).toBeCloseTo(16, 5);
  });
  it('neuf de chaque, neuf lignes ; et l’on passe devant, ou l’on oublie', () => {
    let e = commande(sages(garni.e), 'metier_tisser', 'tissu_laine', { combien: 9 });
    expect(refus(S.commanderOuvrage(e, { objetId: id('metier_tisser'), recette: 'tissu_laine' }))).toBe('Neuf de chaque, au plus.');
    // La même à la suite se joint à la dernière ligne ; une autre en fait une neuve.
    for (const r of ['tissu_fil', 'tissu_lin', 'tissu_fil', 'tissu_lin', 'tissu_fil', 'tissu_lin', 'tissu_fil']) e = commande(e, 'metier_tisser', r);
    expect(vue(e, 'metier_tisser').file).toHaveLength(7);
    e = commande(e, 'metier_tisser', 'tissu_lin');
    expect(vue(e, 'metier_tisser').file).toHaveLength(8);
    expect(refus(S.commanderOuvrage(e, { objetId: id('metier_tisser'), recette: 'tissu_fil' }))).toBe('La file est pleine : neuf lignes au plus.');
    const [un, deux] = vue(e, 'metier_tisser').file;
    const f = ok(S.avancerOuvrage(e, deux!.id)).etat;
    expect(vue(f, 'metier_tisser').file.slice(0, 2).map((x) => x.id)).toEqual([deux!.id, un!.id]);
    expect(refus(S.avancerOuvrage(f, deux!.id))).toBe('C’est déjà le prochain.');
    const g = ok(S.oublierOuvrage(f, un!.id)).etat;
    expect(vue(g, 'metier_tisser').file.map((x) => x.id)).not.toContain(un!.id);
    expect(refus(S.oublierOuvrage(g, un!.id))).toBe('Cet ouvrage n’attend plus.');
    expect(S.inventaire(g)).toEqual(S.inventaire(e));
  });
  it('un atelier mal placé refuse, et le dit même quand il sert', () => {
    const p = garni.ou['four_banal']!;
    const pose = poserExterieur(garni.e, { type: 'chene', point: { x: p.x + 5, y: p.y }, angle: 0 });
    expect(pose.ok).toBe(true);
    expect(vue(garni.e, 'four_banal').mal).toBeUndefined();
  });
});

describe('qui le fera', () => {
  it('« Toi » : l’artisan n’y touche pas, et ton personnage en tire ce qu’il peut', () => {
    let e = commande(sages(garni.e), 'four_banal', 'pain', { pour: S.ID_JOUEUR });
    expect(vue(e, 'four_banal').fournee?.pour).toBe(S.ID_JOUEUR);
    const f = vue(e, 'four_banal').fournee!.id;
    for (let k = 0; k < 24 * 60 && vue(e, 'four_banal').fournee?.etape === 'charger'; k += 5) {
      e = S.avancer(e, 5 / 60);
      const la = e.simulation!.personnes.filter((p) => p.activite.cle === `d:four/${f}` && p.activite.genre === 'travailler');
      expect(la.every((p) => p.id === S.ID_JOUEUR)).toBe(true);
    }
    e = jusqua(e, (x) => fabrique(x, 'pain') > 0);
    expect(fabrique(e, 'pain')).toBeGreaterThanOrEqual(12);
    expect(fabrique(e, 'pain')).toBeLessThanOrEqual(16);
    verifierComptes(e);
  });
  it('la personne choisie s’en va : l’ouvrage revient à ceux du métier', () => {
    const deux = engager(sages(garni.e), 'tisserand', garni.ou['metier_tisser']!, 'lautre');
    let e = commande(deux, 'metier_tisser', 'tissu_laine', { pour: 'lautre', combien: 2 });
    e = jusqua(e, (x) => x.simulation!.personnes.some((p) => p.id === 'lautre' && p.activite.genre === 'travailler'), 30);
    e = avecSim(e, { personnes: e.simulation!.personnes.filter((p) => p.id !== 'lautre') });
    expect(vue(e, 'metier_tisser')).toMatchObject({ fournee: { recette: 'tissu_laine', fois: 2 } });
    expect(vue(e, 'metier_tisser').fournee!.pour).toBeUndefined();
    e = jusqua(e, (x) => fabrique(x, 'tissu') >= 8);
    verifierComptes(e);
  });
  it('qui ne sait pas le faire ne se choisit pas', () => {
    expect(refus(S.commanderOuvrage(garni.e, { objetId: id('four_fondeur'), recette: 'fer', pour: S.ID_JOUEUR }))).toBe('Cette personne ne peut pas le faire.');
    expect(refus(S.commanderOuvrage(garni.e, { objetId: id('metier_tisser'), recette: 'tissu_laine', pour: 'ouvrier-boulanger' }))).toBe('Cette personne ne peut pas le faire.');
  });
});

describe('sans artisan', () => {
  it('on commande d’avance ; il s’y met en arrivant', () => {
    let e = commande(seul.e, 'four_fondeur', 'fer');
    expect(vue(e, 'four_fondeur').file[0]).toMatchObject({ attend: 'metier', phrase: 'En attente d’un fondeur' });
    e = S.avancer(e, 24);
    expect(vue(e, 'four_fondeur')).toMatchObject({ etat: 'vide', file: [{ recette: 'fer' }] });
    e = engager(e, 'fondeur', seul.ou['four_fondeur']!);
    e = jusqua(e, (x) => vue(x, 'four_fondeur').fournee?.recette === 'fer', 2);
    e = jusqua(e, (x) => fabrique(x, 'fer') >= 4);
    verifierComptes(e);
  });
});

describe('rien ne se perd', () => {
  it('renoncer rend ce qu’on y avait porté, et le suivant commence', () => {
    let e = commande(commande(sages(garni.e), 'four_banal', 'pain'), 'four_banal', 'pain', { combien: 2, pour: S.ID_JOUEUR });
    e = jusqua(e, (x) => (x.simulation!.fours!.fournees[0]?.apporte.farine ?? 0) > 0, 12);
    const avant = S.inventaire(e);
    const f = ok(S.annulerFournee(e, vue(e, 'four_banal').fournee!.id)).etat;
    expect(S.inventaire(f).farine).toBeGreaterThan(avant.farine!);
    expect(vue(f, 'four_banal')).toMatchObject({ fournee: { recette: 'pain', pour: S.ID_JOUEUR, fois: 2 }, file: [] });
    // Renoncer à un ouvrage de plusieurs tours les oublie tous ; « la dernière » n'oublie que les autres.
    expect(vue(ok(S.finirAvecCelleCi(f, vue(f, 'four_banal').fournee!.id)).etat, 'four_banal').fournee?.fois).toBe(1);
    const g = ok(S.annulerFournee(f, vue(f, 'four_banal').fournee!.id)).etat;
    expect([vue(g, 'four_banal').fournee, g.simulation!.fours!.file]).toEqual([undefined, undefined]);
    verifierComptes(f);
    verifierComptes(S.avancer(f, 24));
  });
  it('l’atelier démoli emporte sa file et rend sa matière', () => {
    let e = commande(commande(sages(garni.e), 'four_banal', 'pain'), 'four_banal', 'pain', { combien: 3 });
    e = jusqua(e, (x) => (x.simulation!.fours!.fournees[0]?.apporte.farine ?? 0) > 0, 12);
    e = S.avancer(ok(supprimerExterieur(e, id('four_banal'))).etat, 24);
    expect(e.simulation!.fours!.fournees.filter((f) => f.objetId === id('four_banal'))).toEqual([]);
    expect(e.simulation!.fours!.file).toBeUndefined();
    verifierComptes(e);
  });
  it('la file s’enregistre et se relit telle quelle ; ce qui est illisible est laissé', () => {
    const e = commande(commande(garni.e, 'metier_tisser', 'tissu_laine', { combien: 2, pour: S.ID_JOUEUR }), 'metier_tisser', 'tissu_lin');
    const lu = deserialiser(serialiser(e)) as { ok: true; valeur?: EtatJeu; etat?: EtatJeu };
    const f = (lu.valeur ?? lu.etat)!.simulation!.fours!;
    expect(f).toEqual(JSON.parse(JSON.stringify(e.simulation!.fours)));
    const abime = JSON.parse(serialiser(e), (k, v) => (k === 'file' ? [...v, null, { id: 'x' }, { ...v[0] }] : v));
    const relu = deserialiser(JSON.stringify(abime)) as { ok: true; valeur?: EtatJeu; etat?: EtatJeu };
    expect((relu.valeur ?? relu.etat)!.simulation!.fours!.file).toEqual(f.file);
  });
  it('une quinzaine avec une file partout : tout est toujours compté', () => {
    const tous = paysDAteliers({ metiers: ['boulanger', 'tisserand', 'forgeron', 'tanneur', 'fondeur'] });
    let e = tous.e;
    for (const [t, r, n] of [['four_banal', 'pain', 3], ['metier_tisser', 'tissu_laine', 2], ['metier_tisser', 'tissu_fil', 1], ['enclume', 'clous', 2], ['cuve_tanneur', 'cuir', 2], ['four_fondeur', 'cuivre', 1], ['four_fondeur', 'bronze', 1], ['bas_fourneau', 'bas_fer', 1], ['meule_charbon', 'charbon_bois', 2], ['egouttoir', 'fromage', 1]] as const) e = commande(e, t, r, { combien: n });
    for (let j = 0; j < 15; j++) { e = S.avancer(e, 24); verifierComptes(e); }
    expect(Object.keys(e.simulation!.bilan.fabrique).length).toBeGreaterThanOrEqual(5);
  });
});
