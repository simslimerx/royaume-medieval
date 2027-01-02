import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { aChercher, chercher } from '../../src/jeu/interface/chercher';
import { menerVers } from '../../src/jeu/interface/construire/aFaire';
import { compterGardes, enReserve } from '../../src/jeu/interface/construire/enReserve';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { detailDe, signeDe, modelesDe } from '../../src/jeu/interface/construire/modeles';
import { type Case, caseDuModele, sectionsDe } from '../../src/jeu/interface/construire/sections';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, pret } from '../simulation/joueur';
import { verifierComptes } from '../simulation/verifier';
import { tracerPiece } from '../modele/outils';
import { telephone } from './outils';

/**
 * Placer un meuble déjà fait, depuis Construire : une pastille sur sa case, « Rien à payer », et jamais rien de doublé ni de perdu, que l'on pose, annule, refasse ou enlève.
 * Trois provenances : tissée à l'atelier (tapisserie), prise à la chasse (ramure), achetée (coffre).
 */
let base: EtatJeu;
let o: { x: number; y: number };
const TYPES = ['tapisserie', 'bois_cerf', 'coffre'] as const;
beforeAll(() => {
  brancher();
  // Le pays d'un vrai joueur, tout allumé ; la maison là où elle tient sans rien abattre.
  const e0 = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }));
  const d = M.carteDe(e0)!.depart;
  for (let y = 1; y < 32 && !o; y++) for (let x = 1; x < 31 && !o; x++) if (tracerPiece(e0, { x: d.x + x, y: d.y + y }, { x: d.x + x + 7, y: d.y + y + 6 }).ok) o = { x: d.x + x, y: d.y + y };
  let e = ok(tracerPiece(e0, o, { x: o.x + 7, y: o.y + 6 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 3.5, y: o.y + 6 }, 1)).etat;
  e = ok(S.activerMobilier(pret(e))).etat;
  const maisonId = e.maisons.find((h) => S.estCouverte(e, h))!.id;
  const ranges = [...TYPES, 'coffre'].map((type, i) => ({ id: `r${i}`, type, modele: type === 'coffre' ? 1 : 0, graine: 40 + i, finition: 'brut' as const, qualite: 0.9, maisonId, depuis: 0, ...(type === 'bois_cerf' && { offert: true as const }) }));
  base = { ...e, simulation: { ...e.simulation!, ranges, pieces: 500, richesse: { ...e.simulation!.richesse!, niveau: 22 } }, horloge: { ...e.horloge, heure: 9 } };
});
const pays = (e = base): ReturnType<typeof telephone> => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 40 });
  return t;
};
type T = ReturnType<typeof pays>;
const laCase = (e: EtatJeu, type: string): Case => caseDuModele(e, { source: 'meuble', id: type })!;
/** Où que l'on regarde, il est quelque part, et une seule fois : en réserve, ou sur le plan. */
const compte = (e: EtatJeu, type: string): number => new Set([...e.simulation!.ranges!, ...e.simulation!.faits!, ...e.meubles].filter((x) => x.type === type).map((x) => x.id)).size;
const stocks = (e: EtatJeu): string => JSON.stringify([e.simulation!.stocks.map((s) => s.contenu), e.simulation!.pieces]);
const OU: Record<string, [number, number]> = { tapisserie: [3.5, 0.3], bois_cerf: [1.5, 0.3], coffre: [5.5, 3] };
function placer(t: T, type: string): string {
  t.s.ouvrirCase(laCase(t.s.partie.etat, type));
  const { id } = enReserve(t.s.partie.etat).find((x) => x.type === type)!;
  t.choisir(`reserve/${id}`);
  return id;
}
const batir = (t: T, type: string): void => { const [x, y] = OU[type]!; t.batir(o.x + x, o.y + y); };
/** Le temps passe dans la partie ouverte. */
function passer(t: T, heures: number): void {
  const { partie } = t.s;
  partie.reglerVitesse(5);
  const fin = (partie.etat.horloge.jour ?? 0) * 24 + partie.etat.horloge.heure + heures;
  for (let k = 0; k < 40000 && (partie.etat.horloge.jour ?? 0) * 24 + partie.etat.horloge.heure < fin; k++) partie.avancer(0.5);
  partie.reglerVitesse(0);
}

describe('dans la liste', () => {
  it('chaque case dit combien attendent ; le même, au même dessin, ne fait qu’une ligne', () => {
    expect(enReserve(base).map((x) => [x.nom, x.combien])).toEqual([['Tapisserie', 1], ['Ramure de cerf', 1], ['Coffre', 2]]);
    const t = pays();
    const { quoi } = laCase(base, 'coffre');
    const l = modelesDe(t.s, quoi);
    expect(compterGardes(l.flatMap((m) => m.garde ?? []))).toBe(2);
    expect(l[0]).toMatchObject({ nom: 'Coffre', dessin: 1, dispo: { mot: '2 en réserve', ton: 'bon' } });
    expect(detailDe(t.s, quoi, l[0]!)).toEqual({ temps: 'Rien à payer', lignes: [] });
    expect(signeDe(base, l[0]!, detailDe(t.s, quoi, l[0]!))).toMatchObject({ mot: '2 en réserve', point: 'tout' });
    // Un neuf se commande toujours, à son prix, dessous.
    expect(l.find((m) => m.cle === 'meuble/coffre')?.garde).toBeUndefined();
    expect(l.some((m) => m.cle === 'meuble/coffre')).toBe(true);
  });
  it('un meuble gris redevient choisissable, une seule ligne ; la réserve vide, il redevient gris', () => {
    const t = pays();
    for (const type of ['tapisserie', 'bois_cerf']) {
      const { quoi } = laCase(base, type);
      const l = modelesDe(t.s, quoi).filter((m) => m.entree?.id === type);
      expect(l.map((m) => [m.cle.split('/')[0], !!m.acquis])).toEqual([['reserve', false]]);
      const vide = { ...base, simulation: { ...base.simulation!, ranges: [] } };
      const la = caseDuModele(vide, { source: 'meuble', id: type });
      for (const m of la ? modelesDe(pays(vide).s, la.quoi).filter((x) => x.entree?.id === type) : []) expect([m.cle, m.acquis]).toEqual([`meuble/${type}`, true]);
    }
  });
  it('trop haut pour son niveau : sa case se montre quand même, et la loupe le trouve', () => {
    const e = { ...base, simulation: { ...base.simulation!, richesse: { ...base.simulation!.richesse!, niveau: 1 } } } as EtatJeu;
    const cases = sectionsDe(e).flatMap((x) => x.cases);
    expect(cases.some((c) => 'sorte' in c.quoi && c.quoi.sorte.types.includes('tapisserie'))).toBe(true);
    const [x] = chercher(aChercher(pays(e).s), 'tapisserie');
    expect(x!.nom).toBe('Tapisserie');
  });
  it('« Voir », dans Royaume : la section où sont les pastilles, ou la liste s’il n’y en a que d’une sorte', () => {
    const t = pays();
    menerVers(t.s, 'reserve');
    expect([t.s.tiroir, t.s.construire.section, t.s.construire.liste]).toEqual(['construire', laCase(base, 'tapisserie').section, null]);
    const seul = { ...base, simulation: { ...base.simulation!, ranges: base.simulation!.ranges!.filter((r) => r.type === 'bois_cerf') } };
    const u = pays(seul);
    menerVers(u.s, 'reserve');
    expect(u.s.construire.liste).toMatchObject({ vise: 'reserve/r1' });
  });
});

describe.each(TYPES)('%s, de la réserve à sa place', (type) => {
  it('en main : « Rien à payer » ; Bâtir le pose sans devis, une seule fois, et plus rien ne reste en main', () => {
    const t = pays();
    const [avant, n] = [stocks(base), compte(base, type)];
    const id = placer(t, type);
    t.s.placement!.viser({ x: o.x + OU[type]![0], y: o.y + OU[type]![1] });
    expect(lireLigne(t.s)).toMatchObject({ morceaux: [{ texte: 'Rien à payer' }] });
    expect(contexte(t.s).actions.at(-1)!.libelle).toBe('Bâtir');
    // Rien n'est commandé avant « Bâtir ».
    expect(t.s.partie.etat.meubles).toBe(base.meubles);
    batir(t, type);
    expect(t.s.main).toBeNull();
    expect(t.s.partie.etat.meubles.at(-1)).toMatchObject({ id, type });
    expect(enReserve(t.s.partie.etat).filter((x) => x.type === type).reduce((q, x) => q + x.combien, 0)).toBe(n - 1);
    passer(t, 30);
    const e = t.s.partie.etat;
    expect(S.estFait(e, id)).toBe(true);
    expect(S.faitDe(e, id)).toMatchObject({ qualite: 0.9 });
    expect(compte(e, type)).toBe(n);
    expect(e.simulation!.bilan.utilise).toEqual(base.simulation!.bilan.utilise);
    expect(stocks(base)).toBe(avant);
    verifierComptes(e);
  });
  it.each([['tout de suite', 0], ['une fois à sa place', 30]] as const)('annuler %s : il est de nouveau en réserve ; refaire le replace', (_nom, heures) => {
    const t = pays();
    const n = compte(base, type);
    const garde = (e: EtatJeu): number => enReserve(e).filter((x) => x.type === type).reduce((q, x) => q + x.combien, 0);
    const id = placer(t, type);
    batir(t, type);
    if (heures) passer(t, heures);
    expect(S.estFait(t.s.partie.etat, id)).toBe(heures > 0);
    t.s.partie.annuler();
    // À l'écran, sans attendre que le temps reparte.
    expect(garde(t.s.partie.etat)).toBe(n);
    passer(t, 12);
    let e = t.s.partie.etat;
    expect([compte(e, type), garde(e)]).toEqual([n, n]);
    expect(e.simulation!.ranges!.find((r) => r.id === id)).toMatchObject({ type, qualite: 0.9, graine: base.simulation!.ranges!.find((r) => r.id === id)!.graine });
    expect(e.simulation!.bilan.rendu).toEqual(base.simulation!.bilan.rendu);
    verifierComptes(e);
    t.s.partie.refaire();
    passer(t, 30);
    e = t.s.partie.etat;
    expect([compte(e, type), garde(e), S.estFait(e, id)]).toEqual([n, n - 1, true]);
    // Et encore : ce n'est pas la première fois qu'il sort.
    t.s.partie.annuler();
    passer(t, 12);
    expect([compte(t.s.partie.etat, type), garde(t.s.partie.etat)]).toEqual([n, n]);
    verifierComptes(t.s.partie.etat);
  });
  it('déplacé, puis enlevé : il retourne en réserve, jamais démoli ; relue, la partie est la même', () => {
    const t = pays();
    const n = compte(base, type);
    const id = placer(t, type);
    batir(t, type);
    passer(t, 30);
    const bouge = M.deplacerMeuble(t.s.partie.etat, id, { x: 0.4, y: 0 });
    if (bouge.ok) t.s.partie.valider(bouge.etat);
    passer(t, 10);
    const e1 = t.s.partie.etat;
    expect(ok(M.deserialiser(M.serialiser(e1)) as { ok: true; etat: EtatJeu }).etat.simulation).toEqual(e1.simulation);
    expect(t.s.appliquer(M.supprimerMeuble(e1, id))).toBe(true);
    expect(t.s.message?.texte).toMatch(/retourne en réserve/);
    passer(t, 30);
    const e = t.s.partie.etat;
    expect([compte(e, type), e.meubles.some((x) => x.id === id), e.simulation!.ranges!.some((r) => r.id === id)]).toEqual([n, false, true]);
    expect(e.simulation!.bilan.rendu).toEqual(base.simulation!.bilan.rendu);
    expect(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat.simulation).toEqual(e.simulation);
    verifierComptes(e);
  });
});

it('sorti de la réserve puis changé, il y retourne tel qu’il est : son dessin d’aujourd’hui', () => {
  const t = pays();
  const id = placer(t, 'coffre');
  t.s.placement!.viser({ x: o.x + OU['coffre']![0], y: o.y + OU['coffre']![1] });
  batir(t, 'coffre');
  passer(t, 30);
  const e0 = t.s.partie.etat;
  const change = S.avancer({ ...e0, meubles: e0.meubles.map((m) => (m.id === id ? { ...m, modele: 1, teinte: '#aa3322' } : m)) }, 0.1);
  const e = S.avancer({ ...change, meubles: change.meubles.filter((m) => m.id !== id) }, 0.1);
  expect(S.aPlacer(e).find((r) => r.id === id)).toMatchObject({ modele: 1, teinte: '#aa3322', qualite: 0.9 });
});
it('de deux pareils, le dernier rentré sort d’abord', () => {
  const ranges = base.simulation!.ranges!.filter((r) => r.type === 'coffre');
  expect(ranges.length).toBe(2);
  expect(enReserve(base).find((x) => x.type === 'coffre')).toMatchObject({ id: ranges[1]!.id, combien: 2, range: ranges[1] });
});
