import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { basseCour, ficheEnclos, ficheRuche } from '../../src/jeu/interface/elevage';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { versionDepassee } from '../../src/jeu/interface/perimee';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { type Ferme, auJour, enclos, ferme, regler, troupe } from '../simulation/ferme';
import { brancher, ok, pret } from '../simulation/joueur';

/** Les défauts du rapport 21 à l'écran. */
vi.setConfig({ testTimeout: 120_000 });
let f: Ferme;
beforeAll(() => { brancher(); f = ferme({ l: 24, h: 24, etable: 9 }); });
const avec = (troupes: S.Troupe[], o: Partial<S.Enclos> = {}, jour = 14): EtatJeu => auJour(regler(f.e, { troupes, ...o }), jour, 11);

describe('combien en garder', () => {
  const menu = (e: EtatJeu, garder: S.EspeceElevage) => ficheDe(e, { enclosId: enclos(e).id, garder }, {})!;
  it('une ligne par sorte, qui ouvre son petit menu ; le premier choix ne fait partir personne', () => {
    const e = avec([troupe('vache', 1), troupe('cochon', 4, { petits: [{ nombre: 8, depuis: 14 * 1440 }] })]);
    const l = ficheEnclos(e, enclos(e).id)!.lignes.filter((x) => x.id.startsWith('garder-'));
    expect(l.map((x) => [x.nom, x.court])).toEqual([['Vaches à garder', 'sans limite'], ['Cochons à garder', 'sans limite']]);
    expect(l[1]!.vers).toEqual({ enclosId: enclos(e).id, garder: 'cochon' });
    const [premier] = menu(e, 'cochon').lignes;
    expect([premier!.nom, premier!.detail]).toEqual(['En garder 4', 'Aucune ne part.']);
    const apres = ok(premier!.ordre!(e)).etat;
    expect([enclos(apres).gardes, S.lireElevage(apres)!.enclos[0]!.enTrop]).toEqual([{ cochon: 4 }, 0]);
    const moins = ok(menu(apres, 'cochon').lignes.find((x) => x.nom === 'En garder 3')!.ordre!(apres)).etat;
    expect(enclos(moins).gardes).toEqual({ cochon: 3 });
    expect(menu(moins, 'cochon').lignes.map((x) => x.nom)).toEqual(['En garder 3', 'En garder 4', 'En garder 2', 'Autant qu’il y a de place']);
    expect(enclos(ok(menu(moins, 'cochon').lignes.at(-1)!.ordre!(moins)).etat).gardes).toBeUndefined();
  });
  it('un départ annoncé : dit en tête de la fiche, avec « Garder »', () => {
    const e = avec([troupe('mouton', 7, { males: 3 })], { gardes: { mouton: 5 }, depart: { jour: 15, quoi: 'vente', betes: { mouton: 2 } } });
    const fiche = ficheEnclos(e, enclos(e).id)!;
    expect(fiche.lignes[0]).toMatchObject({ id: 'garder-depart', sous: 'Départ demain', detail: 'Demain, 2 jeunes béliers en trop partent avec le marchand, pour 40 pièces.' });
    expect(fiche.resume).toMatch(/^Départ demain\./);
    expect(enclos(ok(fiche.lignes[0]!.ordre!(e)).etat)).toMatchObject({ gardes: { mouton: 7 } });
  });
});
it('Biens : le foin de l’enclos se dit une fois ; et la fiche dit quand on n’en montre qu’une partie', () => {
  const e = avec([troupe('vache', 1), troupe('mouton', 121)]);
  expect(basseCour(e).filter((x) => /Foin pour l’hiver/.test(x.phrase))).toHaveLength(1);
  expect(JSON.stringify(ficheEnclos(e, enclos(e).id)!.infos)).toMatch(/on en voit 120 au plus : les 122 sont bien là/);
  expect(JSON.stringify(ficheEnclos(f.e, enclos(f.e).id)!.infos)).not.toMatch(/au plus/);
});
it('la ruche : sa phrase entière sous le titre, et une loupe', () => {
  const e = pret(ok(M.poserExterieur(f.e, { type: 'rucher_planches', point: { x: f.o.x + f.l + 8, y: f.o.y + 21 }, angle: 0 })).etat);
  const id = e.exterieurs.find((x) => x.type === 'rucher_planches')!.id;
  const vivante = S.avancer(e, 1);
  const fiche = ficheRuche(vivante, id)!;
  expect(fiche.resume).toBe(S.lireRuche(vivante, id)!.phrase);
  expect(fiche.details).toBeUndefined();
});
it('une page restée sur une ancienne version le sait, sans jamais bloquer', () => {
  const l = new Map<string, string>();
  const local = { getItem: (k: string) => l.get(k) ?? null, setItem: (k: string, v: string) => void l.set(k, v) };
  const [vieille, neuve] = ['2026-12-23T16:10:00Z ab12cd3', '2026-12-29T08:00:00Z ff00aa1'];
  expect([versionDepassee(vieille, local), versionDepassee(neuve, local), versionDepassee(neuve, local), versionDepassee(vieille, local)]).toEqual([false, false, false, true]);
  expect([versionDepassee('', local), versionDepassee(vieille, null), versionDepassee(vieille, { getItem: () => { throw new Error('refusé'); }, setItem: () => {} })]).toEqual([false, false, false]);
});
