import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { quittees } from '../../src/simulation/commerce';
import { NAISSANCES } from '../../src/simulation/donnees/elevage';
import { ouvrir } from '../../src/simulation/monde';
import { type Ferme, alerte, auJour, avecSim, donner, el, enclos, engager, ferme, nourrir, regler, troupe, vue } from './ferme';
import { brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les défauts du rapport 21 : « en garder N », la laine à l'étal, le lait du fromager, les naissances du même matin. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 600_000 });

const relue = (texte: string): EtatJeu => ok(M.deserialiser(texte) as { ok: true; etat: EtatJeu }).etat;
/** Une partie écrite avant : un seul nombre, `garder`, pour l'enclos entier. */
function ancienne(e: EtatJeu, garder: number): EtatJeu {
  const b = JSON.parse(M.serialiser(e)) as { simulation: { elevage: { enclos: Record<string, unknown>[] } } };
  for (const x of b.simulation.elevage.enclos) { delete x['gardes']; x['garder'] = garder; }
  return relue(JSON.stringify(b));
}
/** Du foin plein la meule et des gens nourris, pour ne regarder que le troupeau. */
function repu(f: Ferme, e: EtatJeu): EtatJeu {
  const meule = e.exterieurs.find((x) => x.type === 'meule_foin')!;
  const s = e.simulation!;
  const la = s.stocks.find((x) => x.objetId === meule.id)!;
  const q = Math.max(0, 40 - (la.contenu.fourrage ?? 0));
  const plein = avecSim(e, { stocks: s.stocks.map((x) => (x === la ? { ...x, contenu: { ...x.contenu, fourrage: (x.contenu.fourrage ?? 0) + q } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, fourrage: (s.bilan.recolte.fourrage ?? 0) + q } } });
  return nourrir(f, plein);
}
const seul = (f: Ferme, troupes: S.Troupe[], o: Partial<S.Enclos> = {}): EtatJeu => repu(f, engager(regler(f.e, { troupes, ...o }), 'eleveur', { x: f.milieu.x, y: f.milieu.y + 3 }));
const adultes = (e: EtatJeu, x: S.EspeceElevage): number => enclos(e).troupes.find((t) => t.espece === x)?.adultes ?? 0;
/** Tant de jours, nourri un jour sur deux ; `chaque` regarde chaque heure. */
function vivre(f: Ferme, e: EtatJeu, jours: number, chaque: (avant: EtatJeu, apres: EtatJeu) => void = () => {}): EtatJeu {
  for (let h = 0; h < jours * 24; h++) {
    if (h % 48 === 0) e = repu(f, e);
    const avant = e;
    e = S.avancer(e, 1);
    chaque(avant, e);
  }
  return e;
}
const grande = (): Ferme => ferme({ l: 34, h: 34, etable: 14 });

describe('« en garder N », sorte par sorte', () => {
  it('une vache et quatre cochons, « en garder 5 » dans une ancienne partie : la vache reste, et les cochons aussi tant que les petits sont petits', () => {
    const f = grande();
    let e = ancienne(auJour(seul(f, [troupe('vache', 1), troupe('cochon', 4)]), 2), 5);
    e = vivre(f, e, 26);
    expect(vue(e).troupes.find((t) => t.espece === 'cochon')!.petits).toBeGreaterThan(0);
    expect([adultes(e, 'vache'), adultes(e, 'cochon')]).toEqual([1, 4]);
  });
  it('trois ans, quatre sortes, « en garder » ce que l’on a : aucune sorte ne fond, et l’on garde toujours un couple', () => {
    const f = grande();
    const debut = [troupe('vache', 3), troupe('mouton', 8), troupe('chevre', 4), troupe('cochon', 4)];
    let e = auJour(seul(f, debut), 2);
    e = ok(S.reglerEnclos(e, enclos(e).id, { garder: { vache: 3, mouton: 8, chevre: 4, cochon: 4 } })).etat;
    let parties = 0;
    e = vivre(f, e, 3 * 48, (a, b) => {
      for (const t of debut) {
        expect(adultes(b, t.espece), t.espece).toBeGreaterThanOrEqual(t.adultes);
        parties += Math.max(0, adultes(a, t.espece) - adultes(b, t.espece));
      }
    });
    expect(parties).toBeGreaterThan(4);
  });
  it('l’ancien réglage passe à chaque sorte, jamais sous ce que l’on a', () => {
    const e = ancienne(regler(ferme().e, { troupes: [troupe('vache', 1), troupe('cochon', 7)] }), 5);
    expect(enclos(e).gardes).toEqual({ vache: 5, cochon: 7 });
    expect(vue(e).enTrop).toBe(0);
    expect(enclos(relue(M.serialiser(e))).gardes).toEqual({ vache: 5, cochon: 7 });
  });
  it('rien ne part sans avoir été annoncé la veille, ni plus que ce qui l’a été ; les jeunes mâles d’abord', () => {
    const f = grande();
    let e = auJour(seul(f, [troupe('mouton', 8, { males: 4, mue: 1, nees: 1 })], { gardes: { mouton: 4 } }), 2, 12);
    e = S.avancer(e, 1);
    expect(enclos(e).depart).toEqual({ jour: 3, quoi: 'vente', betes: { mouton: 4 } });
  });
  it.each(['eleveur', 'cuisine'] as const)('« %s » : chaque départ était annoncé un jour d’avant', (surplus) => {
    const f = grande();
    let e = auJour(seul(f, [troupe('mouton', 9, { males: 4, mue: 1, nees: 1 }), troupe('poule', 7)], { gardes: { mouton: 5, poule: 4 }, surplus, renard: 0 }), 1, 6);
    let vues = 0;
    e = vivre(f, e, 12, (a, b) => {
      const promis = enclos(a).depart;
      for (const x of ['mouton', 'poule'] as const) {
        // Chez le boucher, une bête sort quand il a fini : c'est le jour où elle a pris la file qui compte.
        const la = (y: EtatJeu): number => adultes(y, x) - (enclos(y).abattre?.[x] ?? 0);
        if (la(b) >= la(a)) continue;
        vues++;
        expect(promis?.betes[x] ?? 0).toBeGreaterThanOrEqual(la(a) - la(b));
        expect(promis!.jour).toBe(Math.floor(b.horloge.jour!));
      }
      const neuf = enclos(b).depart;
      if (neuf && neuf !== promis) expect(neuf.jour).toBeGreaterThan(Math.floor(a.horloge.jour!));
    });
    expect(vues).toBeGreaterThan(1);
    expect([adultes(e, 'mouton'), adultes(e, 'poule')]).toEqual([5, 4]);
    verifierComptes(e);
  });
  it('« Garder » : l’annonce s’efface, on garde ce que l’on a, et rien ne part', () => {
    const f = grande();
    let e = auJour(seul(f, [troupe('cochon', 6, { males: 3, nees: 1 })], { gardes: { cochon: 4 } }), 2, 12);
    e = S.avancer(e, 1);
    expect(alerte(e, 'betes_depart')!.phrase).toBe('Demain, 2 jeunes cochons mâles en trop partent avec le marchand, pour 44 pièces.');
    e = ok(S.garderBetes(e, enclos(e).id)).etat;
    expect([enclos(e).depart, enclos(e).gardes, alerte(e, 'betes_depart')]).toEqual([undefined, { cochon: 6 }, undefined]);
    expect(refus(S.garderBetes(e, enclos(e).id))).toMatch(/Aucune bête/);
    e = vivre(f, e, 3);
    expect(adultes(e, 'cochon')).toBe(6);
  });
  it('jamais une mère qui allaite ou qui porte, ni la dernière femelle, ni le dernier mâle', () => {
    const f = grande();
    const depart = (t: S.Troupe, jour: number): number => enclos(S.avancer(auJour(seul(f, [t], { gardes: { [t.espece]: 2 } }), jour, 12), 1)).depart?.betes[t.espece] ?? 0;
    const petits = (nombre: number, jour: number) => [{ nombre, depuis: jour * 1440 }];
    // Un mâle, cinq mères : trois allaitent.
    expect(depart(troupe('mouton', 6, { nees: 1, petits: petits(3, 2) }), 8)).toBe(2);
    expect(depart(troupe('mouton', 6, { nees: 1 }), 8)).toBe(4);
    // Le printemps, avant les naissances : toutes les mères portent.
    expect(depart(troupe('mouton', 6), 2)).toBe(0);
    expect(depart(troupe('mouton', 6, { males: 3 }), 2)).toBe(2);
    expect(depart(troupe('mouton', 2, { nees: 1 }), 8)).toBe(0);
    expect(depart(troupe('vache', 1), 8)).toBe(0);
  });
  it('un nouveau réglage ne fait rien partir le jour même, même quand le marchand est là', () => {
    const f = grande();
    let e = auJour(seul(f, [troupe('cochon', 6, { nees: 1 })]), 3, 5);
    for (let h = 0; h < 12 && !e.simulation!.personnes.some((p) => p.etal?.etape === 'tenir'); h++) e = S.avancer(e, 1);
    expect(e.simulation!.personnes.some((p) => p.etal?.etape === 'tenir')).toBe(true);
    e = ok(S.reglerEnclos(e, enclos(e).id, { garder: { cochon: 2 } })).etat;
    const jour = Math.floor(e.horloge.jour!);
    while (Math.floor(e.horloge.jour!) === jour) { expect(adultes(e, 'cochon')).toBe(6); e = S.avancer(e, 1); }
  });
  it('les petits qui grandissent se partagent entre mâles et femelles', () => {
    const f = grande();
    const e = auJour(seul(f, [troupe('cochon', 2, { nees: 1, petits: [{ nombre: 4, depuis: 0 }] })]), 36, 1);
    expect(enclos(S.avancer(e, 1)).troupes[0]).toMatchObject({ adultes: 6, males: 3 });
  });
});

it('des naissances du même matin : toutes dans une phrase', () => {
  const f = grande();
  let e = auJour(seul(f, [troupe('mouton', 6), troupe('chevre', 2), troupe('cochon', 2)]), NAISSANCES.jours[0], 7);
  e = S.avancer(e, 3);
  expect(alerte(e, 'betes_naissance')!.phrase).toBe('Trois agneaux, un chevreau et quatre porcelets sont nés.');
  expect(el(relue(M.serialiser(e)))).toEqual(el(e));
});

describe('la laine et les plumes à l’étal', () => {
  const sans = (troupes: S.Troupe[], niveau: number): string[] => {
    const e = regler(ferme().e, { troupes });
    const b = e.simulation!.bilan;
    return [...quittees(ouvrir(avecSim(e, { bilan: { ...b, recolte: { ...b.recolte, laine: 12, plumes: 12 } } })), niveau)];
  };
  it('elles restent tant que mes bêtes en donnent moins en un an que le marchand à la fois', () => {
    expect(sans([troupe('mouton', 1)], 10)).toEqual([]);
    expect(sans([troupe('oie', 1)], 11)).toEqual([]);
    // Six toisons au niveau 10, douze au niveau 15 ; dix sacs de plumes au niveau 11.
    expect(sans([troupe('mouton', 3)], 10)).toEqual(['laine']);
    expect(sans([troupe('mouton', 3)], 15)).toEqual([]);
    expect(sans([troupe('mouton', 6)], 15)).toEqual(['laine']);
    expect(sans([troupe('oie', 10)], 11)).toEqual(['plumes']);
  });
});

describe('le lait du fromager', () => {
  function laiterie(metier: 'fromager' | null, vaches = 2): { f: Ferme; e: EtatJeu; id: string } {
    const f = ferme();
    const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
    let e = pret(ok(M.poserMeuble(f.e, { type: 'egouttoir', point: { x: c.x + 4, y: c.y + 4.5 }, angle: Math.PI })).etat);
    const id = e.meubles.find((x) => x.type === 'egouttoir')!.id;
    e = engager(regler(e, { troupes: [troupe('vache', vaches, { nees: 1 })] }), 'eleveur', { x: f.milieu.x, y: f.milieu.y + 3 });
    if (metier) e = engager(e, metier, { x: c.x + 3.5, y: c.y + 7 });
    return { f, e: auJour(e, 12), id };
  }
  /** Des vivres trop justes : on boit le lait. */
  const juste = (f: Ferme, e: EtatJeu): EtatJeu => donner(repu(f, e), 'legumes', 1, { x: f.milieu.x + 2, y: f.o.y + f.h + 4 });
  it('deux vaches, trois personnes : il en fait, et les gens boivent le reste', () => {
    const l = laiterie('fromager');
    let e = juste(l.f, l.e);
    for (let j = 0; j < 24; j++) { e = S.avancer(e, 24); verifierComptes(e); }
    expect(e.simulation!.bilan.fabrique.fromage ?? 0).toBeGreaterThanOrEqual(4);
  });
  it('la fiche dit ce qui manque, et ce n’est pas un travail arrêté', () => {
    const l = laiterie('fromager');
    let e = l.e;
    for (let h = 0; h < 72 && !S.lireFours(e)!.fours[0]!.fournee?.raison; h++) e = S.avancer(e, 1);
    const v = S.lireFours(e)!.fours.find((x) => x.objetId === l.id)!;
    expect(v.fournee?.raison ?? v.attend).toMatch(/^Ton fromager met le lait de côté : il en manque encore \d seaux? de lait\. Tes bêtes en donnent environ 2 par jour\.$/);
    expect(S.alertes(e).map((a) => a.phrase).join()).not.toMatch(/fromager met le lait/);
    const sansBetes = regler(l.e, { troupes: [] });
    expect(S.lireFours(sansBetes)!.fours.find((x) => x.objetId === l.id)!.attend).toMatch(/Il te faut une vache ou des chèvres/);
  });
  it('sans fromager, rien n’est mis de côté, et l’atelier n’attend rien', () => {
    const l = laiterie(null);
    expect(S.lireFours(l.e)!.fours.find((x) => x.objetId === l.id)!.attend).toBeUndefined();
  });
});
