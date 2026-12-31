import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import * as M from '../../src/modele';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { IDS_RECETTES_FOUR, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import type { Contenu } from '../../src/simulation/contrat';
import { misDeCote } from '../../src/simulation/fours';
import { verifierComptes } from './verifier';
import { donner } from './ferme';
import { ok, refus } from './joueur';

/** « Il faut 2 tissus : les faire d'abord » : le composant et l'ouvrage, commandés ensemble. Réglages d'une vraie partie (`peupler`). */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
let garni: PaysAteliers;
let seul: PaysAteliers;
/** Le tapis, tel qu'il est au chapitre 6 : cette base ne l'a pas encore. Une fois réuni, cette ligne ne sert plus. */
const TAPIS = { atelier: 'metier_tisser', nom: 'Tapis', materiaux: { tissu: 3, laine: 3, teinture: 1 }, chaleur: 0, ouvrage: 20, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'tapis', quantite: 3 }, metiers: ['tisserand'], casse: 0.2, surOrdre: true };
const absent = !Object.hasOwn(RECETTES_FOUR, 'tapis');
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  if (absent) { (RECETTES_FOUR as unknown as Record<string, unknown>)['tapis'] = TAPIS; (IDS_RECETTES_FOUR as unknown as string[]).push('tapis'); }
  garni = paysDAteliers({ metiers: ['tisserand', 'fondeur'] });
  seul = paysDAteliers();
});
afterAll(() => { if (absent) { delete (RECETTES_FOUR as unknown as Record<string, unknown>)['tapis']; (IDS_RECETTES_FOUR as unknown as string[]).pop(); } });
const id = (type: string): string => garni.ou[type]!.id;
const vue = (e: EtatJeu, type: string): S.VueFour => S.lireFours(e)!.fours.find((f) => f.objetId === id(type))!;
const deux = (e: EtatJeu, type: string, recette: string, combien = 1): EtatJeu => ok(S.commanderAvecDabord(e, { objetId: id(type), recette, combien })).etat;
const sages = (e: EtatJeu): EtatJeu => ok(S.reglerAtelier(e, id('metier_tisser'), false)).etat;
const fabrique = (e: EtatJeu, r: 'tissu' | 'acier' | 'cuivre' | 'tapis'): number => e.simulation!.bilan.fabrique[r] ?? 0;
function jusqua(e: EtatJeu, quoi: (e: EtatJeu) => boolean, heures = 24 * 8): EtatJeu {
  for (let h = 0; h < heures && !quoi(e); h++) e = S.avancer(e, 1);
  expect(quoi(e)).toBe(true);
  return e;
}

describe('quand le proposer', () => {
  it('une seule matière manque, le même atelier la donne, et le reste est là pour les deux ensemble', () => {
    // Vingt-quatre laines, une teinture, pas de tissu : un tissu de laine (quatre), puis le tapis (trois).
    expect(S.lireDabord(garni.e, { recette: 'tapis' })).toMatchObject({ recette: 'tissu_laine', fois: 1, ressource: 'tissu', manque: 3 });
    // Cinq barres de fer sur six ; trois cuivres sur huit, et l'étain est là.
    expect(S.lireDabord(garni.e, { recette: 'acier' })).toMatchObject({ recette: 'fer', fois: 1, manque: 1 });
    expect(S.lireDabord(garni.e, { recette: 'bronze' })).toMatchObject({ recette: 'cuivre', fois: 2, manque: 5 });
  });
  it('jamais quand deux matières manquent, quand tout est là, ou quand la même laine servirait deux fois', () => {
    const sans = (r: 'etain' | 'teinture'): EtatJeu => ({ ...garni.e, simulation: { ...garni.e.simulation!, stocks: garni.e.simulation!.stocks.map((s) => { const { [r]: _r, ...contenu } = s.contenu; return { ...s, contenu }; }) } });
    expect(S.lireDabord(sans('etain'), { recette: 'bronze' })).toBeNull();
    expect(S.lireDabord(sans('teinture'), { recette: 'tapis' })).toBeNull();
    expect(S.lireDabord(garni.e, { recette: 'fer' })).toBeNull();
    const peu = paysDAteliers({ metiers: ['tisserand'], matieres: { laine: 6, teinture: 1 } }).e;
    expect(S.lireDabord(peu, { recette: 'tapis' })).toBeNull();
    // Du fil : la première recette dont on a les matières.
    expect(S.lireDabord(donner(peu, 'fil', 4, garni.o), { recette: 'tapis' })).toMatchObject({ recette: 'tissu_fil', fois: 1 });
  });
  it('sans tisserand, il en faut parfois un tour de plus : on compte selon qui le fera', () => {
    const e = donner(donner(seul.e, 'laine', 40, seul.o), 'teinture', 3, seul.o);
    expect(S.lireDabord(e, { recette: 'tapis', combien: 4 })?.fois).toBe(4);
    expect(S.lireDabord(donner(donner(garni.e, 'laine', 40, garni.o), 'teinture', 6, garni.o), { recette: 'tapis', combien: 4 })?.fois).toBe(3);
  });
});

describe('« Les deux »', () => {
  it('deux lignes, dans l’ordre, et chacune dit l’autre ; puis tout se fait et se compte', () => {
    let e = deux(sages(garni.e), 'metier_tisser', 'tapis');
    expect(vue(e, 'metier_tisser')).toMatchObject({ fournee: { recette: 'tissu_laine', afin: 'Tapis' }, file: [{ recette: 'tapis', attend: 'composant', phrase: 'Après le tissu de laine' }] });
    e = jusqua(e, (x) => vue(x, 'metier_tisser').fournee?.recette === 'tapis');
    expect(fabrique(e, 'tissu')).toBe(4);
    e = jusqua(e, (x) => fabrique(x, 'tapis') >= 3);
    expect(e.simulation!.fours!.file).toBeUndefined();
    verifierComptes(e);
  });
  it('l’acier : son fer d’abord, au feu, puis lui', () => {
    let e = deux(garni.e, 'four_fondeur', 'acier');
    expect(vue(e, 'four_fondeur').file[0]!.phrase).toBe('Après le fer');
    e = jusqua(e, (x) => fabrique(x, 'acier') >= 6);
    verifierComptes(e);
  });
  it('ce qui en sort lui est gardé : ni une quantité à garder, ni l’ouvrage placé devant ne le lui prend', () => {
    let e = donner(sages(garni.e), 'fil', 4, garni.o);
    e = deux(e, 'metier_tisser', 'tapis');
    e = ok(S.commanderOuvrage(e, { objetId: id('metier_tisser'), recette: 'tissu_fil' })).etat;
    e = ok(S.avancerOuvrage(e, vue(e, 'metier_tisser').file.at(-1)!.id)).etat;
    const coffre = S.lireEntrepots(e).find((l) => S.lireEntrepot(e, l.cle)!.autres.some((x) => x.ressource === 'tissu'))!;
    e = ok(S.reglerEntrepot(e, coffre.cle, 'tissu', 10)).etat;
    // Le tissu sort : le tapis commence tout de suite, devant l'autre.
    e = jusqua(e, (x) => fabrique(x, 'tissu') >= 4);
    expect(vue(e, 'metier_tisser')).toMatchObject({ fournee: { recette: 'tapis' }, file: [{ recette: 'tissu_fil' }] });
    verifierComptes(e);
  });
  it('oublier le composant ne supprime pas l’ouvrage : il attend sa matière comme les autres', () => {
    const e = deux(sages(garni.e), 'metier_tisser', 'tapis');
    const f = ok(S.annulerFournee(e, vue(e, 'metier_tisser').fournee!.id)).etat;
    expect(vue(f, 'metier_tisser')).toMatchObject({ etat: 'vide', file: [{ recette: 'tapis', attend: 'matiere', phrase: 'Attend : tissu' }] });
    // Oublier l'ouvrage laisse le composant se finir.
    const g = ok(S.oublierOuvrage(e, vue(e, 'metier_tisser').file[0]!.id)).etat;
    expect(vue(g, 'metier_tisser').fournee).toMatchObject({ recette: 'tissu_laine' });
    expect(vue(g, 'metier_tisser').fournee!.afin).toBeUndefined();
    verifierComptes(jusqua(g, (x) => fabrique(x, 'tissu') >= 4));
  });
  it('sans fondeur, les deux attendent ; et il faut deux lignes libres', () => {
    const e = deux(seul.e, 'four_fondeur', 'acier');
    expect(vue(e, 'four_fondeur').file.map((o) => [o.recette, o.attend, o.afin])).toEqual([['fer', 'metier', 'Acier'], ['acier', 'metier', undefined]]);
    let p = seul.e;
    for (const r of ['etain', 'plomb', 'argent', 'or', 'etain', 'plomb', 'argent', 'or']) p = ok(S.commanderOuvrage(p, { objetId: id('four_fondeur'), recette: r })).etat;
    expect(refus(S.commanderAvecDabord(p, { objetId: id('four_fondeur'), recette: 'acier' }))).toBe('La file est pleine : il faut deux lignes libres.');
  });
  it('ce qu’on a fait exprès est vraiment réservé : un chantier qui n’attend que du tissu n’y prend pas', () => {
    const bras = paysDAteliers({ metiers: ['tisserand', 'menuisier', 'transporteur'], matieres: { laine: 40, teinture: 6, planches: 60, clous: 20, plumes: 10 } });
    const pose = M.poserMeuble(bras.e, { type: 'lit_bois', point: { x: bras.o.x + 4, y: bras.o.y + 5 }, angle: 0 });
    if (!pose.ok) throw new Error(pose.raison);
    const n = pose.etat.meubles.at(-1)!.id;
    const metier = bras.ou['metier_tisser']!.id;
    const chantier = (x: EtatJeu): Contenu => x.simulation!.chantiers.find((c) => c.id === n)?.apporte ?? {};
    // D'abord, tout ce qui n'est pas du tissu : il ne lui manque plus que cela.
    let e = ok(S.reglerAtelier(pose.etat, metier, false)).etat;
    e = jusqua(e, (x) => (chantier(x).planches ?? 0) >= 16 && (chantier(x).teinture ?? 0) >= 1, 24 * 6);
    expect(chantier(e).tissu ?? 0).toBe(0);
    // Trois tapis : neuf coupons, donc trois tours de tissu. Ils s'amassent sous les yeux du porteur.
    e = ok(S.commanderAvecDabord(e, { objetId: metier, recette: 'tapis', combien: 3 })).etat;
    const aPart = (x: EtatJeu): number => misDeCote({ sim: x.simulation! as never }, 'tissu');
    let [plus, pris] = [0, 0];
    for (let q = 0; q < 24 * 12 * 2 && fabrique(e, 'tapis') < 9; q++) {
      e = S.avancer(e, 0.5);
      plus = Math.max(plus, aPart(e));
      if (aPart(e) > 0) pris = Math.max(pris, chantier(e).tissu ?? 0);
    }
    expect(plus).toBeGreaterThanOrEqual(8);
    expect(pris).toBeLessThanOrEqual(3);
    expect(fabrique(e, 'tapis')).toBe(9);
    // Trois tours ont suffi : aucun coupon n'a manqué. Et plus rien n'est retenu.
    expect([fabrique(e, 'tissu'), aPart(e)]).toEqual([12, 0]);
    verifierComptes(e);
  });
  it('réservé ou non se relit après une sauvegarde', () => {
    let e = deux(sages(garni.e), 'metier_tisser', 'tapis');
    e = jusqua(e, (x) => [...(x.simulation!.fours!.file ?? []), ...x.simulation!.fours!.fournees].some((o) => o.acquis));
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    expect(r.etat.simulation!.fours).toEqual(e.simulation!.fours);
  });
});
