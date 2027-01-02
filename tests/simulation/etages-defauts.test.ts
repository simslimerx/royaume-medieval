import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, garnirChantier, logis, monter } from '../../src/jeu/banc/etages';
import * as M from '../../src/modele';
import * as C from '../../src/modele/chantier-etages';
import { changerBalustrade } from '../../src/modele/balustrade';
import * as S from '../../src/simulation';
import { batiMaisonDe } from '../../src/simulation/bati';
import { liaisonDebout, nomDuNiveauBati, voleeFaite } from '../../src/simulation/etages-maisons';
import { volees } from '../../src/simulation/niveaux-marche';
import { comparer, ecarts } from './comptes';
import { brancher, ok } from './joueur';

/** Les défauts trouvés par la contre-vérification du lot 1, un par un. */
brancher();
const la = (e: EtatJeu, L: Pick<Logis, 'id'>): M.PlanMaison => e.maisons.find((h) => h.id === L.id)!;
const postes = (e: EtatJeu, L: Logis, n: number): Readonly<Record<string, number>> => batiMaisonDe(e, nomDuNiveauBati(L.id, n))?.postes ?? {};
const fait = (r: M.ResultatDetaille): EtatJeu => ok(r).etat as EtatJeu;
/** Enregistrée puis relue : la même, sans une réparation. */
const relue = (e: EtatJeu): void => { const r = M.deserialiser(M.serialiser(e)); expect(r.ok && [r.reparations, r.etat.maisons, r.etat.meubles]).toEqual([[], e.maisons, e.meubles]); };
const escalier = (L: Logis, mene: C.Destination, n = 0): Logis => monter(L, { forme: 'droit', richesse: 3, point: { x: L.o.x + 2.5, y: L.o.y + 3 }, mene }, n);

describe('ce qui est bâti ne se change pas pour rien', () => {
  it('un escalier plus riche se paie et se bâtit ; l’ancien sert jusque-là, et se voit', { timeout: 120_000 }, () => {
    const L = fini(escalier(ajouter(logis(), 1), 'etage'));
    const id = la(L.e, L).liaisons![0]!.id;
    const e = S.avancer(fait(C.enrichirLiaison(L.e, L.id, id, 9)), 1);
    expect([postes(e, L, 1)['sols/liaison/droit-9'] ?? 0, postes(e, L, 1)['sols/liaison/droit-3']]).toEqual([0, 1]);
    expect(e.simulation!.chantiers.some((c) => c.id === nomDuNiveauBati(L.id, 1))).toBe(true);
    const x = la(e, L).liaisons![0]!;
    expect([x.richesse, x.anciens, voleeFaite(e, la(e, L), x, 1), liaisonDebout(e, la(e, L), x).richesse, volees(e).length]).toEqual([9, [3], true, 3, volees(L.e).length]);
    relue(e);
    // Bâti : c'est le neuf, et l'ancien finit par rendre la moitié de ses matériaux.
    const f = fini({ ...L, e }).e;
    expect([postes(f, L, 1)['sols/liaison/droit-9'], liaisonDebout(f, la(f, L), la(f, L).liaisons![0]!).richesse]).toEqual([1, 9]);
    // Changer d'avis avant les travaux : rien n'est à refaire.
    const remis = S.avancer(fait(C.enrichirLiaison(e, L.id, id, 3)), 1);
    expect([postes(remis, L, 1)['sols/liaison/droit-3'], remis.simulation!.chantiers.some((c) => c.id === nomDuNiveauBati(L.id, 1)), la(remis, L).liaisons![0]!.richesse]).toEqual([1, false, 3]);
  });
  it('un escalier ôté ne donne pas le suivant ; une autre balustrade se paie ; un autre sol reste gratuit', () => {
    const L = fini(escalier(ajouter(logis({ galerie: true }), 1), 'etage'));
    const ote = fait(C.retirerLiaison(L.e, L.id, la(L.e, L).liaisons![0]!.id));
    const rond = S.avancer(fait(C.poserLiaison(ote, 0, { forme: 'rond', richesse: 9, double: true, point: { x: L.o.x + 5.5, y: L.o.y + 3 }, mene: 'etage' })), 1);
    expect([postes(rond, L, 1)['sols/liaison/rond-9-double'] ?? 0, voleeFaite(rond, la(rond, L), la(rond, L).liaisons![0]!, 1)]).toEqual([0, false]);
    const cases = Array.from({ length: 16 * 6 }, (_, i) => ({ x: Math.round(L.o.x * 2) + (i % 16), y: Math.round((L.o.y + 6) * 2) + Math.floor(i / 16) }));
    const balcon = fini({ ...L, e: fait(changerBalustrade(aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois')), L.id, 1, 'sculpte')) });
    const avant = Object.entries(postes(balcon.e, L, 1)).filter(([k]) => k.startsWith('sols/balustrade/'));
    const fer = S.avancer(fait(changerBalustrade(balcon.e, L.id, 1, 'fer')), 1);
    expect(avant.length).toBe(1);
    expect(Object.entries(postes(fer, L, 1)).filter(([k]) => k.startsWith('sols/balustrade/'))).toEqual(avant);
  });
  it('bâti pour de vrai : rien ne naît, rien ne se perd', { timeout: 120_000 }, () => {
    const nue = ajouter(logis({ mur: 'bois' }), 1);
    const L = garnirChantier(fini(monter(nue, { point: { x: nue.o.x + 2.5, y: nue.o.y + 3 } })));
    // Une échelle : sans le métier, on ne bâtit que jusqu'au niveau trois.
    let e = fait(C.enrichirLiaison(L.e, L.id, la(L.e, L).liaisons![0]!.id, 2));
    let compte = ecarts(e);
    for (let j = 0; j < 80 && !postes(e, L, 1)['sols/liaison/echelle-2']; j++) {
      for (const c of e.simulation!.chantiers) { const o = S.ordonner(e, 'joueur', { genre: 'chantier', chantierId: c.id }); if (o.ok) e = o.etat; }
      e = S.avancer(e, 6);
      compte = comparer(compte, e, `échelle plus riche, ${j}`);
      expect(volees(e).length).toBeGreaterThan(0);
    }
    expect(postes(e, L, 1)['sols/liaison/echelle-2']).toBeCloseTo(1, 2);
  });
});

describe('rien ne reste dans le vide', () => {
  const avecBalcon = (): Logis => {
    const L = escalier(ajouter(logis({ galerie: true }), 1), 'etage');
    const cases = Array.from({ length: 16 * 6 }, (_, i) => ({ x: Math.round(L.o.x * 2) + (i % 16), y: Math.round((L.o.y + 6) * 2) + Math.floor(i / 16) }));
    const e = aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois'));
    return { ...L, e: aNiveau(e, 1, (v) => M.poserMeuble(v, { type: 'coffre', point: { x: L.o.x + 4, y: L.o.y + 7.5 }, angle: 0 })) };
  };
  it('un coffre sur le balcon : un mur ôté, on le voit encore ; l’étage entier ne part pas sans lui', () => {
    const L = avecBalcon();
    const coffre = L.e.meubles.find((m) => m.auNiveau === 1)!;
    let e = L.e;
    let refus = '';
    for (let k = 0; k < 8 && !refus; k++) {
      const vue = C.vueOutils(e, 1);
      const h = [...vue.maisons, ...(vue.enceintes ?? [])].find((x) => x.id === L.id);
      if (!h?.murs?.length) break;
      const r = M.supprimerMur(vue, L.id, h.murs[0]!.id);
      const rendu = r.ok ? M.rendreNiveau(e, 1, r.etat) : r;
      if (!rendu.ok) { refus = rendu.raison; break; }
      e = rendu.etat;
      expect([e.meubles.find((m) => m.id === coffre.id), M.vueDuNiveau(e, 1).meubles.some((m) => m.id === coffre.id)]).toEqual([coffre, true]);
      relue(e);
    }
    expect(refus).toBe('Ce meuble serait dans le vide : pose-le sur le plancher.');
  });
  it('un grenier à balcon ne se soulève pas sur un étage qui ne le porterait pas', () => {
    let L = escalier(ajouter(logis({ galerie: true }), M.GRENIER), 'grenier');
    const cases = Array.from({ length: 16 * 6 }, (_, i) => ({ x: Math.round(L.o.x * 2) + (i % 16), y: Math.round((L.o.y + 6) * 2) + Math.floor(i / 16) }));
    L = { ...L, e: aNiveau(L.e, M.GRENIER, (v) => M.peindreSol(v, cases, 'bois')) };
    expect(C.balconsDe(la(L.e, L), M.GRENIER).length).toBe(1);
    const e = fait(C.poserLiaison(L.e, 0, { forme: 'echelle', richesse: 1, point: { x: L.o.x + 6, y: L.o.y + 2 }, mene: 'etage' }));
    for (const r of [C.commeEnBas(e, L.id, 1), C.ajouterNiveau(L.e, L.id, 1)]) expect(r.ok ? '' : r.raison).toBe(C.RAISONS_ETAGE.terrasse);
  });
});

describe('ce que l’on bâtit se relit tel quel', () => {
  const nue = (l: number, x = 0): Logis => logis({ l, h: 6, ...(x && {}) });
  it('des poteaux plus étroits que le mur : l’étage n’a que ses quatre murs', () => {
    let L = nue(8);
    const { x, y } = L.o;
    let e = L.e;
    for (const [a, b] of [[{ x: x + 2, y: y + 6 }, { x: x + 2, y: y + 8 }], [{ x: x + 2, y: y + 8 }, { x: x + 6, y: y + 8 }], [{ x: x + 6, y: y + 8 }, { x: x + 6, y: y + 6 }]] as const) e = fait(M.poserMur(e, a, b, { genre: 'poteaux' }));
    L = { ...L, e };
    for (const r of [ajouter(L, 1).e, fait(C.commeEnBas(escalier(L, 'etage').e, L.id, 1))]) {
      expect(M.etageDe(la(r, L), 1)!.murs.length).toBe(4);
      relue(r);
    }
  });
  it('une maison en L : les morceaux de sa pièce gardent leurs noms', () => {
    const L = nue(5);
    const o = { x: L.o.x + 8, y: L.o.y };
    let { e } = L;
    const tour = [[0, 0], [8, 0], [8, 3], [5, 3], [5, 6], [0, 6]] as const;
    tour.forEach((a, i) => { const b = tour[(i + 1) % tour.length]!; e = fait(M.poserMur(e, { x: o.x + a[0], y: o.y + a[1] }, { x: o.x + b[0], y: o.y + b[1] })); });
    const { id } = M.pieceSous(e, { x: o.x + 1, y: o.y + 1 })!.maison;
    expect(la(e, { id }).pieces.length).toBe(2);
    const r = fait(C.commeEnBas(escalier({ e, id, o }, 'etage').e, id, 1));
    expect(M.etageDe(la(r, { id }), 1)!.pieces.map((p) => p.id.replace(/\d+/, ''))).toEqual(['piece-', 'piece-~1']);
    relue(r);
  });
  it('une cour entre les pièces reste une cour, à l’étage comme au grenier', () => {
    const L = nue(9);
    const { x, y } = L.o;
    let e = L.e;
    for (const [a, b] of [[[0, 6], [0, 12]], [[0, 12], [9, 12]], [[9, 12], [9, 6]], [[3, 6], [3, 9]], [[3, 9], [6, 9]], [[6, 9], [6, 6]]] as const) e = fait(M.poserMur(e, { x: x + a[0], y: y + a[1] }, { x: x + b[0], y: y + b[1] }));
    for (const n of [1, M.GRENIER] as const) { const r = fait(C.ajouterNiveau(e, L.id, n)); relue(r); }
  });
  it('deux maisons à étage amenées l’une contre l’autre : un seul mur entre les deux étages', () => {
    const L = ajouter(nue(5), 1);
    const { x, y } = L.o;
    let e = L.e;
    e = fait(M.poserMur(e, { x: x + 12, y }, { x: x + 16, y }));
    for (const [a, b] of [[[16, 0], [16, 6]], [[16, 6], [12, 6]], [[12, 6], [12, 0]]] as const) e = fait(M.poserMur(e, { x: x + a[0], y: y + a[1] }, { x: x + b[0], y: y + b[1] }));
    const autre = M.pieceSous(e, { x: x + 14, y: y + 3 })!.maison.id;
    e = fait(C.ajouterNiveau(e, autre, 1));
    const r = fait(M.deplacerMaison(e, autre, { x: -7, y: 0 }));
    expect(r.maisons.length).toBe(e.maisons.length - 1);
    const un = r.maisons.find((m) => M.etageDe(m, 1))!;
    expect([M.etageDe(un, 1)!.murs.length, M.etageDe(un, 1)!.pieces.length]).toEqual([7, 2]);
    relue(r);
  });
});

it('une maison copiée : ses escaliers se comptent là où ils mènent, rien n’y est déjà bâti', () => {
  const L = fini(escalier(ajouter(logis(), M.GRENIER), 'grenier'));
  const e = fait(C.commeEnBas(fait(C.poserLiaison(L.e, 0, { forme: 'echelle', richesse: 1, point: { x: L.o.x + 6, y: L.o.y + 4 }, mene: 'etage' })), L.id, 1));
  expect(la(e, L).liaisons!.some((x) => x.bati === M.GRENIER)).toBe(true);
  const r = fait(M.dupliquerMaison(e, L.id, { x: 0, y: 12 }));
  const copie = r.maisons.find((h) => h.etages && h.id !== L.id)!;
  expect(copie.liaisons!.some((x) => x.bati !== undefined || x.anciens)).toBe(false);
});
it('un étage glissé sous un grenier seulement commencé : l’escalier se compte à l’étage, et se bâtit', () => {
  let L = escalier(logis(), 'grenier');
  L = { ...L, e: aNiveau(L.e, M.GRENIER, (v) => M.poserMur(v, { x: L.o.x + 5, y: L.o.y + 1 }, { x: L.o.x + 7, y: L.o.y + 1 })) };
  let e = fait(C.poserLiaison(L.e, 0, { forme: 'echelle', richesse: 1, point: { x: L.o.x + 6, y: L.o.y + 4 }, mene: 'etage' }));
  e = fini({ ...L, e: fait(C.commeEnBas(e, L.id, 1)) }).e;
  const x = la(e, L).liaisons!.find((y) => y.forme === 'droit')!;
  expect([x.vers, x.bati, voleeFaite(e, la(e, L), x, 1)]).toEqual([1, undefined, true]);
});
