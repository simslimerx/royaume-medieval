import { describe, expect, it } from 'vitest';
import type { Cible, EtatJeu } from '../../src/jeu/contrat';
import {
  PLANS, changerOuverture, changerStyleOuverture, creerPiece, deplacerArete, deplacerMaison, deplacerOuverture, deserialiser, deserialiserPlans, dupliquerMaison, enregistrerPlan, etatInitial,
  insererSommet, poserOuverture, poserOuvertureAuPoint, poserPlan, serialiser, serialiserPlans, typeDuStyle,
} from '../../src/modele';
import { avecPieces, maison, ok, p, refus } from './outils';

const PIECE = ['maison-1', 'piece-2'] as const;
type CibleOuverture = Extract<Cible, { genre: 'ouverture' }>;
const poser = (style?: string) => poserOuverture(avecPieces([2, 2, 7, 6]), { type: 'porte', maisonId: 'maison-1', pieceId: 'piece-2', cote: 0, ou: 0.5, style });
const styles = (e: EtatJeu): (string | undefined)[] => e.maisons.flatMap((m) => m.ouvertures.map((o) => o.style));

describe('style des portes et fenêtres', () => {
  it('se choisit à la pose ; absent, rien n’est stocké', () => {
    expect(styles(ok(poser('porte_chene')).etat)).toEqual(['porte_chene']);
    expect(Object.keys(maison(ok(poser()).etat).ouvertures[0]!)).not.toContain('style');
    expect(styles(ok(poserOuvertureAuPoint(avecPieces([2, 2, 7, 6]), 'fenetre', p(4, 2), 0.4, undefined, 'vitrail')).etat)).toEqual(['vitrail']);
    refus(poser('porte_en_or'));
    expect(refus(poser('vitrail')).raison).toContain('fenêtre');
    expect([typeDuStyle('vitrail'), typeDuStyle('porte_double'), typeDuStyle('toString')]).toEqual(['fenetre', 'porte', null]);
  });
  it('se change, se retire, refuse un style inconnu ou de l’autre type', () => {
    const r = ok(poser());
    const cible = r.cible as CibleOuverture;
    const e = ok(changerStyleOuverture(r.etat, cible, 'porte_ferree')).etat;
    expect(styles(e)).toEqual(['porte_ferree']);
    expect(ok(changerStyleOuverture(e, cible, 'porte_ferree')).etat).toBe(e);
    expect(maison(ok(changerStyleOuverture(e, cible, null)).etat).ouvertures[0]).toEqual(maison(r.etat).ouvertures[0]);
    refus(changerStyleOuverture(e, cible, 'inconnu'));
    refus(changerStyleOuverture(e, cible, 'volet_bois'));
    refus(changerStyleOuverture(e, { ...cible, ouvertureId: 'x' }, 'porte_double'));
    expect(styles(ok(changerOuverture(e, 'maison-1', cible.ouvertureId, { largeur: 1.4 })).etat)).toEqual(['porte_ferree']);
    expect(styles(ok(changerOuverture(e, 'maison-1', cible.ouvertureId, { type: 'fenetre' })).etat)).toEqual([undefined]);
  });
  it('survit aux déplacements, copies, fusions, plans et sauvegardes', () => {
    const r = ok(poser('porte_cloutee'));
    const id = (r.cible as CibleOuverture).ouvertureId;
    for (const x of [
      deplacerOuverture(r.etat, 'maison-1', id, p(7, 4)), deplacerArete(r.etat, ...PIECE, 1, 2), insererSommet(r.etat, ...PIECE, 0), creerPiece(r.etat, p(7, 2), p(10, 6)),
      deplacerMaison(ok(creerPiece(r.etat, p(12, 2), p(15, 6))).etat, 'maison-1', p(5, 0)),
    ]) expect(styles(ok(x).etat)).toEqual(['porte_cloutee']);
    expect(styles(ok(dupliquerMaison(r.etat, 'maison-1')).etat)).toEqual(['porte_cloutee', 'porte_cloutee']);
    expect(deserialiser(serialiser(r.etat))).toEqual({ ok: true, etat: r.etat, reparations: [] });
    const plan = enregistrerPlan([], r.etat, 'maison-1', 'Chez moi');
    if (!plan.ok) throw new Error(plan.raison);
    const lu = deserialiserPlans(serialiserPlans(plan.plans));
    if (!lu.ok) throw new Error(lu.raison);
    expect(styles(ok(poserPlan(etatInitial(), lu.valeur[0]!, p(10, 10))).etat)).toEqual(['porte_cloutee']);
    const garni = { ...PLANS[0]!, maison: { ...PLANS[0]!.maison, ouvertures: PLANS[0]!.maison.ouvertures.map((o) => (o.type === 'porte' ? { ...o, style: 'porte_planches' } : o)) } };
    expect(styles(ok(poserPlan(etatInitial(), garni, p(10, 10))).etat)).toContain('porte_planches');
  });
  it('un style inconnu dans une sauvegarde est retiré, pas l’ouverture', () => {
    const lu = deserialiser(serialiser(ok(poser('porte_chene')).etat).replace('porte_chene', 'porte_perdue'));
    if (!lu.ok) throw new Error(lu.raison);
    expect(styles(lu.etat)).toEqual([undefined]);
    expect(lu.reparations).toHaveLength(1);
  });
});
