import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { basseCour, ficheEnclos, infosEtable, lignesFumier } from '../../src/jeu/interface/elevage';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { BasseCour } from '../../src/jeu/moteur/basse-cour';
import { betesDuTroupeau, coucher } from '../../src/jeu/moteur/troupeau';
import * as S from '../../src/simulation';
import { type Ferme, auJour, enclos, ferme, regler, troupe } from '../simulation/ferme';
import { brancher, ok, rect } from '../simulation/joueur';

/** Les troupeaux à l'écran : leurs petits menus, leur page, et les bêtes que l'on voit. */
vi.setConfig({ testTimeout: 120_000 });
let f: Ferme;
beforeAll(() => { brancher(); f = ferme({ l: 24, h: 24, etable: 9 }); });
const avec = (troupes: S.Troupe[], o: Partial<S.Enclos> = {}, jour = 14): EtatJeu => auJour(regler(f.e, { troupes, ...o }), jour, 11);
const aHeure = (e: EtatJeu, heure: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure } });
const fiche = (e: EtatJeu) => ficheEnclos(e, enclos(e).id)!;
const ligne = (e: EtatJeu, id: string) => fiche(e).lignes.find((l) => l.id === id);

describe('les petits menus', () => {
  it('traire, tondre, mener chez le boucher : chaque ligne porte sa commande, accordée à la bête', () => {
    const e = avec([troupe('vache', 2), troupe('mouton', 6)], { attente: { lait: 2 } }, 10);
    expect(ligne(e, 'enclos-soin')).toMatchObject({ nom: 'Traire 2 seaux de lait', donne: 'lait' });
    expect(ligne(e, 'enclos-tonte')).toMatchObject({ nom: 'Tondre 6 moutons', donne: 'laine', detail: expect.stringMatching(/^12 toisons de laine, en 4 h( \d\d)?\.$/) });
    const trait = ok(ligne(e, 'enclos-soin')!.ordre!(e)).etat;
    expect(ficheEnclos(trait, enclos(e).id)!.lignes[0]).toMatchObject({ bouton: 'Arrêter', sorte: 'demandee' });
    expect(ligne(e, 'boucher-mouton')).toMatchObject({ nom: 'Un mouton chez le boucher', detail: 'Porte fermée. On en tire 2 quartiers de viande, 1 peau, 1 pain de suif.' });
    expect(ligne(e, 'boucher-vache')!.nom).toBe('Une vache chez le boucher');
    const b = ok(ligne(e, 'boucher-mouton')!.ordre!(e)).etat;
    expect(ligne(b, 'enclos-boucher')).toMatchObject({ detail: '1 bête l’attend.' });
    expect(ligne(b, 'boucher-mouton')).toBeDefined();
    expect(enclos(ok(ligne(b, 'boucher-garder-mouton')!.ordre!(b)).etat).abattre).toBeUndefined();
    const infos = JSON.stringify(fiche(e).infos);
    expect(infos).toMatch(/36 m² d’étable/);
    expect(infos).toMatch(/Donnent 2 seaux de lait par jour/);
    expect(infos).toMatch(/12 toisons de laine.*À tondre/);
    expect(infos).toMatch(/Foin pour l’hiver/);
  });
  it('les bêtes en trop : trois réglages, l’un après l’autre', () => {
    let e = avec([troupe('mouton', 6)], { gardes: { mouton: 6 } });
    const noms: string[] = [];
    for (let i = 0; i < 4; i++) { noms.push(ligne(e, 'surplus')!.nom); e = ok(ligne(e, 'surplus')!.ordre!(e)).etat; }
    expect(noms).toEqual(['En trop : vendues', 'En trop : à la cuisine', 'En trop : aucune naissance', 'En trop : vendues']);
  });
  it('l’étable que l’on touche dit ce qu’elle loge et mène à l’enclos ; une maison ordinaire reste une maison', () => {
    const e = avec([troupe('mouton', 2)]);
    const [etable, logis] = e.maisons;
    expect(infosEtable(e, etable!.id)).toMatchObject({ titre: 'Étable', infos: [{ texte: '36 m² : de quoi loger 9 vaches, ou 24 moutons.' }] });
    expect(ficheDe(e, { maisonId: etable!.id }, {})!.titre).toBe('Étable');
    expect(ficheDe(e, { maisonId: logis!.id }, {})!.titre).toBe('Maison');
    expect(ficheDe(e, { meubleId: e.meubles.find((x) => x.type === 'ratelier_foin')!.id }, {})!.lignes.map((l) => l.id)).toContain('tous-les-jours');
  });
  it('« Fumer ce champ » ne se montre qu’avec un tas de fumier', () => {
    let e = avec([troupe('vache', 1)]);
    e = ok(S.creerChamp(e, rect(f.o.x, f.o.y + f.h + 5, 8, 5), 'legumes')).etat;
    const p = e.simulation!.parcelles.at(-1)!.id;
    expect(lignesFumier(e, p).lignes).toEqual([]);
    const riche = regler(e, { fumier: 6 });
    expect(lignesFumier(riche, p).lignes[0]).toMatchObject({ nom: 'Fumer ce champ', detail: '2 charges de fumier : la récolte suivante donne 15 % de plus.' });
    const oui = ok(lignesFumier(riche, p).lignes[0]!.ordre!(riche)).etat;
    expect(ficheDe(oui, { parcelleId: p }, {})!.lignes.find((l) => l.id === 'fumer')!.nom).toBe('Fumé chaque année');
  });
  it('Royaume, Biens : une ligne par sorte, son état, et la cause quand cela ne va pas', () => {
    const e = avec([troupe('vache', 2), troupe('mouton', 30)], { attente: {} }, 10);
    const l = basseCour(e);
    expect(l.map((x) => [x.nom, x.icone])).toEqual([['2 vaches', 'sabot'], ['30 moutons', 'sabot']]);
    expect(l[0]!.phrase).toMatch(/2 seaux de lait par jour\. Foin pour l’hiver : 0 sur 236\./);
    expect(l[1]!.refus).toBe('8 sans place à l’étable.');
    expect(basseCour(avec([troupe('vache', 1, { malade: 3, etat: 0.2 })]))[0]!.refus).toBe('Malade : elle ne donne plus rien.');
  });
});

describe('les bêtes que l’on voit', () => {
  const RIEN: ReadonlySet<string> = new Set();
  const TROUPEAU = [troupe('vache', 3, { petits: [{ nombre: 1, depuis: 0 }] }), troupe('mouton', 8, { petits: [{ nombre: 2, depuis: 0 }] }), troupe('chevre', 2), troupe('cochon', 2)];
  it('autant qu’il y en a, jamais hors de la clôture, ni dans un mur', () => {
    const e = avec(TROUPEAU);
    const r = S.regionEnclos(e, enclos(e))!;
    const c = new BasseCour();
    for (let t = 0; t < 120; t += 0.1) {
      const l = c.betes(e, t, RIEN, () => true);
      expect(l).toHaveLength(18);
      if (Math.round(t * 10) % 10 === 0) for (const b of l) expect(S.dansLaRegion(r, b.ou), `${b.cle} à ${t}`).toBe(true);
    }
  });
  it('la nuit à l’étable : cachées sous le toit, chacune à sa place quand on l’ouvre, sans se marcher dessus ; dehors, celles qui n’ont pas de place', () => {
    const e = aHeure(avec(TROUPEAU), 23);
    const maison = e.maisons[0]!.id;
    expect(new BasseCour().betes(e, 0, RIEN, () => true)).toHaveLength(0);
    const vues = new BasseCour().betes(e, 0, new Set([maison]), () => true);
    expect(vues).toHaveLength(18);
    const [region, etables] = [S.regionEnclos(e, enclos(e))!, S.etablesDe(e, enclos(e).id)];
    const c = coucher(e, etables, region, betesDuTroupeau(e, enclos(e), 99));
    expect(c.places.every((p) => p && S.dansLaRegion(region, p.seuil))).toBe(true);
    for (const [i, a] of vues.entries()) for (const b of vues.slice(i + 1)) expect(Math.hypot(a.ou.x - b.ou.x, a.ou.y - b.ou.y), `${a.cle} et ${b.cle}`).toBeGreaterThan(0.3);
    const trop = aHeure(avec([troupe('mouton', 30)]), 23);
    expect(new BasseCour().betes(trop, 0, RIEN, () => true)).toHaveLength(6);
  });
  it('la tonte se voit : un mouton après l’autre, puis la laine repousse', () => {
    const noms = (o: Partial<S.Enclos>, t: Partial<S.Troupe> = {}): string[] => { const e = avec([troupe('mouton', 4, t)], o, 20); return betesDuTroupeau(e, enclos(e), 99).map((b) => b.nom); };
    expect(noms({})).toEqual(['mouton', 'mouton', 'mouton', 'mouton']);
    expect(noms({ tonte: 1.2 })).toEqual(['tondu', 'tondu', 'mouton', 'mouton']);
    const pas = (j: number): number => (20 - j) * 1440;
    expect(new Set(noms({}, { mue: 1, tondu: pas(2) }))).toEqual(new Set(['tondu']));
    expect(new Set(noms({}, { mue: 1, tondu: pas(18) }))).toEqual(new Set(['mi_laine']));
  });
  it('regarder ne change pas la partie', () => {
    const e = avec(TROUPEAU);
    const avant = JSON.stringify(e.simulation!.elevage);
    const c = new BasseCour();
    for (let t = 0; t < 10; t += 0.1) c.betes(e, t, RIEN, () => true);
    expect(JSON.stringify(e.simulation!.elevage)).toBe(avant);
  });
});
