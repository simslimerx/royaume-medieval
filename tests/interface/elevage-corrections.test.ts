import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { basseCour, ficheBasseCour, ficheEnclos, fichePre } from '../../src/jeu/interface/elevage';
import { ficheDe } from '../../src/jeu/interface/fiches';
import type { Session } from '../../src/jeu/interface/session';
import { Roulette } from '../../src/jeu/interface/roulette';
import { assezGrande } from '../../src/jeu/moteur/animaux';
import { BasseCour } from '../../src/jeu/moteur/basse-cour';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { type Ferme, auJour, avecSim, enclos, ferme, regler, troupe } from '../simulation/ferme';
import { brancher, ok, pret, rect } from '../simulation/joueur';

/** La fiche de l'enclos : tout doit pouvoir s'y lire, sur un téléphone de 390 px. */
vi.setConfig({ testTimeout: 120_000 });
let f: Ferme;
beforeAll(() => { brancher(); f = ferme({ l: 24, h: 24, etable: 9 }); });
const avec = (troupes: S.Troupe[], o: Partial<S.Enclos> = {}, jour = 14): EtatJeu => auJour(regler(f.e, { troupes, ...o }), jour, 11);
const fiche = (e: EtatJeu) => ficheEnclos(e, enclos(e).id)!;
const ouverte = (e: EtatJeu): EtatJeu => avecSim(e, { usure: { ...e.simulation!.usure!, degats: [{ id: 'degat-9', genre: 'cloture', type: 'cloture_piquets', a: { x: f.o.x + 2, y: f.o.y + f.h }, b: { x: f.o.x + 5, y: f.o.y + f.h }, depuis: 0 }] } });
/** Le petit menu, sur un téléphone en portrait. */
function menu(e: EtatJeu, cible: Parameters<typeof ficheDe>[1] = { enclosId: enclos(e).id }): Roulette {
  const s = { recolte: { lire: () => ficheDe(e, cible, {}), peutReculer: true }, camera: { zone: { x0: 0, y0: 100, x1: 390, y1: 780 } }, vibrer: () => {}, version: 0, souris: false, familles: { fermer() {} }, maFamille: { fermer() {} } } as unknown as Session;
  const r = new Roulette(s);
  expect(r.ouvrir({ x: 195, y: 420 }, false)).toBe(true);
  return r;
}
const tient = (r: Roulette): void => {
  const large = r.place.l - 10 - r.crans.filter((c) => c.ou === 'titre').length * 38;
  expect(r.plis).toBeGreaterThan(0);
  expect(r.plis).toBeLessThanOrEqual(5);
  expect(r.mesurer(r.sous, true)).toBeLessThanOrEqual(r.plis * large);
  expect(r.place.tete).toBe(36 + 13 * r.plis);
  expect(r.place.x).toBeGreaterThanOrEqual(0);
  expect(r.place.x + r.place.l).toBeLessThanOrEqual(390);
};

describe('la fiche de l’enclos', () => {
  it('le petit menu dit l’essentiel en entier, et « Détails » ouvre le reste', () => {
    const e = avec([troupe('poule', 6)]);
    const r = menu(e);
    expect(r.sous).toBe('6 poules en forme.');
    expect(r.crans.map((c) => c.id)).toContain('+details');
    tient(r);
    const infos = JSON.stringify(fiche(e).infos);
    for (const x of [/œufs? par jour/, /0 place au poulailler.*6 dehors/, /Grain pour l’hiver/, /Herbe à brouter/, /occupé/, /Pour|dorment dehors/]) expect(infos).toMatch(x);
  });
  it('la clôture ouverte, le portail retiré, le renard : dits dans le petit menu et dans la fiche', () => {
    const e = ouverte(avec([troupe('vache', 4, { malade: 3, etat: 0.2 }), troupe('mouton', 9, { faim: 0.9 }), troupe('poule', 2)]));
    const r = menu(e);
    expect(r.sous).toBe('Clôture ouverte. Malades : 4 vaches. Ont faim : 9 moutons.');
    tient(r);
    expect(fiche(e).infos![0]).toMatchObject({ texte: expect.stringMatching(/clôture est ouverte : répare-la/) as string, ton: 'manque' });
    const sans = { ...avec([troupe('poule', 2)]), traces: e.traces.map(({ portails: _p, ...t }) => t) } as EtatJeu;
    expect(menu(sans).sous).toMatch(/^Plus de portail\./);
    expect(fiche(sans).infos![0]!.texte).toMatch(/personne ne peut entrer/);
    // Le renard : on cherche un jour où ses traces se voient.
    const jour = Array.from({ length: 96 }, (_, j) => j).find((j) => S.lireElevage(avec([troupe('poule', 4)], {}, j))!.enclos[0]!.renard !== undefined)!;
    const rode = avec([troupe('poule', 4)], {}, jour);
    expect(menu(rode).sous).toMatch(/^Traces de renard\./);
    expect(JSON.stringify(fiche(rode).infos)).toMatch(/Des traces de renard : il faut un poulailler, ou un chien/);
  });
  it('un poulailler loin du milieu, la clôture ouverte : c’est toujours la fiche de l’enclos', () => {
    const p = pret(ok(M.poserExterieur(avec([troupe('poule', 4)]), { type: 'poulailler', point: { x: f.milieu.x + 8, y: f.milieu.y + 3 }, angle: 0 })).etat);
    const o = ouverte(p);
    expect(JSON.stringify(ficheBasseCour(o, o.exterieurs.at(-1)!, {})!.infos)).toMatch(/4 poules/);
  });
  it('l’étable, le pré, et un enclos vide se lisent en entier aussi', () => {
    tient(menu(f.e));
    tient(menu(f.e, { maisonId: f.e.maisons[0]!.id }));
    const e = ok(S.creerPre(f.e, rect(f.o.x, f.o.y + f.h + 4, 6, 5))).etat;
    const id = e.simulation!.elevage!.pres[0]!.id;
    tient(menu(e, { preId: id }));
    expect(menu(e, { preId: id }).crans.map((c) => c.id)).toContain('+details');
    expect(fichePre(e, id)!.infos).toHaveLength(2);
  });
  it('jamais deux lignes « Arrêter » pareilles', () => {
    let e = regler(avec([troupe('vache', 2), troupe('mouton', 6)], { attente: { lait: 2 }, tousLesJours: true }, 10), {});
    const faire = (id: string): void => { e = ok(fiche(e).lignes.find((l) => l.id === id)!.ordre!(e)).etat; };
    faire('enclos-soin');
    expect(menu(e).crans.filter((c) => /^Arrêter/.test(c.bref)).map((c) => c.bref)).toEqual(['Arrêter']);
    expect(menu(e).crans.find((c) => c.id === 'tous-les-jours')).toMatchObject({ bref: 'Il s’en occupe chaque jour', note: 'Oui' });
    faire('enclos-tonte');
    const l = menu(e).crans.map((c) => c.bref).filter((x) => /^Arrêter/.test(x));
    expect(new Set(l).size).toBe(l.length);
  });
});

it('au téléphone, un enclos de 32 m tout entier à l’écran montre encore ses volailles, poussins compris', () => {
  const betes = new BasseCour().betes(avec([troupe('poule', 4, { petits: [{ nombre: 2, depuis: 0 }] }), troupe('oie', 2)]), 0, new Set(), () => true).filter((b) => b.petite);
  expect(betes).toHaveLength(8);
  expect(betes.every((b) => assezGrande(b, 390 / 34))).toBe(true);
  expect(assezGrande({ longueur: 0.4 }, 390 / 34)).toBe(false);
});

describe('les mots', () => {
  it('une seule bête : au singulier', () => {
    const texte = JSON.stringify(fiche(avec([troupe('oie', 1)], {}, 5)).infos);
    expect(texte).toMatch(/Donne 0,5 œuf par jour/);
    expect(texte).toMatch(/Donnera 1 sac/);
    expect(texte).not.toMatch(/Donnent|Donneront/);
    expect(JSON.stringify(fiche(avec([troupe('oie', 1, { malade: 1, etat: 0.2 })])).infos)).toMatch(/"Malade"/);
    expect(basseCour(avec([troupe('oie', 1, { faim: 0.9 })]))[0]!.phrase).toMatch(/^Elle a faim\./);
    expect(JSON.stringify(fiche(avec([troupe('oie', 3)], {}, 5)).infos)).toMatch(/Donnent.*Donneront/);
  });
  it('Royaume, Biens : les œufs des nids ne se comptent qu’une fois', () => {
    const l = basseCour(avec([troupe('poule', 4), troupe('oie', 2)], { attente: { oeufs: 4 } }, 5));
    expect(l.filter((x) => /à ramasser/.test(x.phrase)).map((x) => x.phrase)).toEqual([expect.stringMatching(/4 œufs à ramasser/)]);
  });
});
