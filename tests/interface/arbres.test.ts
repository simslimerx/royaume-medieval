import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ADULTE_DANS, direArbre, enAnnees } from '../../src/jeu/interface/arbres';
import { detailDe, modelesDe } from '../../src/jeu/interface/construire/modeles';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, contourCible, nouvellePartieCarte, quoiSous } from '../../src/modele';
import { avancer, commencer } from '../../src/simulation';
import { telephone } from './outils';

/** Ce que le joueur lit et touche d'un arbre qui grandit. */
const net = (t: string): string => t.replace(/\u00a0/g, ' ');
let e: EtatJeu;
let o: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  e = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(e)!.depart.x) + 24, y: Math.floor(carteDe(e)!.depart.y) + 24 };
});
/** Un arbre en terre depuis tant de jours. */
function plante(type: string, jours: number | null): { e: EtatJeu; id: string } {
  const jour = 290;
  const s = e.simulation!;
  const fait = { id: 'arbre', genre: 'exterieur' as const, type, ...o, qualite: 1, ...(jours !== null && { plante: Math.round((jour - jours) * 1440) }) };
  return { id: 'arbre', e: { ...e, exterieurs: [...e.exterieurs, { id: 'arbre', type, modele: 0, graine: 3, ...o, angle: 0 }], horloge: { ...e.horloge, jour, heure: 0 }, simulation: { ...s, faits: [...s.faits!, fait] } } };
}
const lire = (type: string, jours: number | null): { titre: string; dits: string[] | undefined; lignes: string[] } => {
  const { e: x, id } = plante(type, jours);
  const f = ficheDe(x, { exterieurId: id })!;
  return { titre: f.titre, dits: f.dits?.map(net), lignes: f.lignes.map((l) => net(`${l.nom} : ${l.sous ?? l.detail}`)) };
};

describe('la fiche de l’arbre', () => {
  it('dit sa taille, son âge, ce qu’il donne maintenant et ce qu’il donnera', () => {
    expect(lire('chene', 0)).toMatchObject({ titre: 'Chêne', dits: ['Pousse, planté aujourd’hui', 'Adulte dans 4 ans : 27 bûches'] });
    expect(lire('chene', 0).lignes[0]).toMatch(/^Couper : aucune bûche, moins d’une heure/i);
    const un = lire('chene', 48);
    expect(un.dits).toEqual(['Jeune plant, planté il y a 1 an', 'Adulte dans 3 ans : 27 bûches']);
    expect(un.lignes[0]).toMatch(/^Couper : 4 bûches, \d+ h$/);
    expect(un.lignes[1]).toMatch(/^Ramasser des branches : 2 bûches/);
    expect(lire('pommier', 48).dits).toContain('Pas encore de fruits');
    expect(lire('pommier', 130).dits).not.toContain('Pas encore de fruits');
    expect(lire('chene', 200)).toMatchObject({ dits: ['Arbre adulte, planté il y a 4 ans'] });
  });
  it('ne dit rien de neuf d’un arbre planté avant', () => {
    const f = lire('chene', null);
    expect(f.dits).toBeUndefined();
    expect(f.lignes[0]).toMatch(/^Couper : 27 bûches/);
    expect(direArbre(plante('chene', null).e, 'arbre')).toBeUndefined();
  });
  it('compte en jours, puis à la demi-année', () => {
    expect([1, 20, 47, 48, 59, 75, 96, 170, 192].map(enAnnees)).toEqual(['1 jour', '20 jours', '47 jours', '1 an', '1 an', '1 an et demi', '2 ans', '3 ans et demi', '4 ans']);
  });
});

describe('sous le doigt et dans Construire', () => {
  it('une pousse ne répond que là où on la voit ; un grand arbre, sur toute sa couronne', () => {
    const a = (jours: number | null): boolean => quoiSous(plante('chene', jours).e, { x: o.x + 2, y: o.y }, { tolerance: 0 }).some((c) => c.genre === 'exterieur' && c.exterieurId === 'arbre');
    expect([a(0), a(100), a(null)]).toEqual([false, false, true]);
    const large = (jours: number | null): number => { const { points } = contourCible(plante('chene', jours).e, { genre: 'exterieur', exterieurId: 'arbre' })!; return Math.max(...points.map((p) => p.x)) - o.x; };
    expect(large(0)).toBeCloseTo(0.6);
    expect(large(null)).toBeCloseTo(2.5);
  });
  it('avant de le planter, la liste dit qu’il sera adulte dans 4 ans ; rien n’est planté avant « Bâtir », et il naît tout petit', () => {
    const t = telephone(e);
    Object.assign(t.s.camera.vue, { cx: o.x, cy: o.y, echelle: 24 });
    t.s.ouvrirConstruire('arbres');
    const section = t.s.construire.sections().find((x) => x.id === 'arbres')!;
    const [ch, fl] = [section.cases.find((c) => c.nom === 'Chêne')!, t.s.construire.sections().find((x) => x.id === 'vegetation')!.cases[0]!];
    expect(detailDe(t.s, ch.quoi, modelesDe(t.s, ch.quoi)[0]!).temps).toContain(ADULTE_DANS);
    expect(detailDe(t.s, fl.quoi, modelesDe(t.s, fl.quoi)[0]!).temps).not.toMatch(/adulte/);
    const avant = t.s.partie.monde.exterieurs.length;
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    expect(t.s.partie.monde.exterieurs).toHaveLength(avant);
    t.batir(o.x, o.y);
    expect(t.s.partie.monde.exterieurs).toHaveLength(avant + 1);
    const neuf = t.s.partie.monde.exterieurs.at(-1)!;
    expect(avancer(t.s.partie.monde, 0.1).simulation!.chantiers.some((c) => c.id === neuf.id)).toBe(true);
    // « Annuler » : ni arbre, ni chantier, ni date.
    t.s.partie.annuler();
    const vide = avancer(t.s.partie.monde, 8);
    expect(vide.simulation!.chantiers.some((c) => c.id === neuf.id)).toBe(false);
    expect(JSON.stringify(vide.simulation!.faits)).not.toContain('plante');
  });
});
