import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { CROISSANCE } from '../../src/donnees/croissance';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ADULTE_DANS, UN_SEAU, direArbre } from '../../src/jeu/interface/arbres';
import { detailDe, modelesDe } from '../../src/jeu/interface/construire/modeles';
import { lireFile } from '../../src/jeu/interface/file';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, contourCible, nouvellePartieCarte, quoiSous } from '../../src/modele';
import { avancer, commencer, prendraLeVent } from '../../src/simulation';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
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
  it('dit sa taille et ce qu’il donne aujourd’hui, jamais son âge', () => {
    expect(lire('chene', 0)).toMatchObject({ titre: 'Chêne', dits: ['Pousse'] });
    expect(lire('chene', 0).lignes[0]).toMatch(/^Couper : aucune bûche, moins d’une heure/i);
    const un = lire('chene', 48);
    expect(un.dits).toEqual(['Jeune plant']);
    expect(un.lignes[0]).toMatch(/^Couper : 4 bûches, \d+ h$/);
    expect(un.lignes[1]).toMatch(/^Ramasser des branches : 2 bûches/);
    expect(lire('pommier', 48).dits).toEqual(['Jeune plant', 'Pas encore de fruits']);
    expect(lire('pommier', 130).dits).toEqual(['Jeune arbre']);
    expect(lire('chene', 200).dits).toEqual(['Arbre adulte']);
  });
  it('dit qu’il a soif, et pourquoi il n’a pas de fruits', () => {
    const soif = (jours: number, eau: object): string[] => {
      const { e: x } = plante('pommier', jours);
      return direArbre({ ...x, simulation: { ...x.simulation!, jeunes: [{ id: 'arbre', mouille: 290 * 1440, retard: 0, ...eau }] } }, 'arbre')!;
    };
    expect(soif(130, {})).toEqual(['Jeune arbre', 'Il a soif : il grandit moins vite']);
    expect(UN_SEAU).toBe(`Un seau arrose ${CROISSANCE.soif.arbresParSeau} jeunes arbres`);
    expect(soif(130, { mouille: 291 * 1440, sec: 6 })).toEqual(['Jeune arbre', 'Il a manqué d’eau : pas de fruits cette année']);
    expect(soif(130, { mouille: 291 * 1440, sec: 5 })).toEqual(['Jeune arbre']);
    // Trop petit, il n'en aurait pas porté de toute façon.
    expect(soif(48, { mouille: 291 * 1440, sec: 6 })).toEqual(['Jeune plant', 'Pas encore de fruits']);
  });
  it('« Arroser » vient en premier quand il a soif, grisé avec sa raison sinon, et jamais sur un arbre d’avant', () => {
    const lignes = (jours: number | null, jeunes?: object[]) => { const { e: x } = plante('pommier', jours); return ficheDe({ ...x, simulation: { ...x.simulation!, ...(jeunes && { jeunes: jeunes as never }) } }, { exterieurId: 'arbre' })!.lignes; };
    const { e: x } = plante('pommier', 130);
    const puits = { id: 'eau', type: 'puits', modele: 0, graine: 1, x: o.x - 6, y: o.y, angle: 0 };
    const sec: EtatJeu = { ...x, exterieurs: [...x.exterieurs, puits], simulation: { ...x.simulation!, faits: [...x.simulation!.faits!, { id: 'eau', genre: 'exterieur', type: 'puits', x: puits.x, y: puits.y, qualite: 1 }], jeunes: [{ id: 'arbre', mouille: 289 * 1440, retard: 0 }] } };
    const l = ficheDe(sec, { exterieurId: 'arbre' })!.lignes;
    expect(l[0]).toMatchObject({ id: 'arroser', nom: 'Arroser', sorte: 'proposee', sous: UN_SEAU });
    // Montrer ce travail à quelqu'un marche comme pour les autres lignes.
    expect(l[0]!.demande).toEqual({ genre: 'arroser_arbre', exterieurId: 'arbre' });
    const demande = l[0]!.ordre!(sec);
    if (!demande.ok) throw new Error(demande.raison);
    expect(ficheDe(demande.etat, { exterieurId: 'arbre' })!.lignes.find((y) => y.id === 'arroser')).toMatchObject({ sorte: 'demandee', bouton: 'Arrêter' });
    expect(JSON.stringify(lireFile(demande.etat))).toContain('Arroser : pommier');
    const grise = lignes(130, [{ id: 'arbre', mouille: 291 * 1440, retard: 0 }]);
    expect(grise.at(-1)).toMatchObject({ id: 'arroser', sorte: 'refusee' });
    expect(net(grise.at(-1)!.detail)).toMatch(/^La terre est encore humide/);
    expect(lignes(400).at(-1)).toMatchObject({ id: 'arroser', sorte: 'refusee', detail: 'Il est adulte : il n’a plus besoin d’eau.' });
    expect(lignes(null).some((y) => y.id === 'arroser')).toBe(false);
  });
  it('ne dit rien de neuf d’un arbre planté avant', () => {
    const f = lire('chene', null);
    expect(f.dits).toBeUndefined();
    expect(f.lignes[0]).toMatch(/^Couper : 27 bûches/);
    expect(direArbre(plante('chene', null).e, 'arbre')).toBeUndefined();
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
  it('près d’un moulin à vent, la ligne du prix prévient avant « Bâtir » ; ailleurs, ou s’il est déjà arrêté, non', () => {
    const moulin = { id: 'moulin', type: 'moulin_vent', modele: 0, graine: 1, x: o.x + 40, y: o.y, angle: 0 };
    const avec: EtatJeu = { ...e, exterieurs: [...e.exterieurs, moulin], simulation: { ...e.simulation!, faits: [...e.simulation!.faits!, { id: 'moulin', genre: 'exterieur', type: 'moulin_vent', x: moulin.x, y: moulin.y, qualite: 1 }] } };
    const ligne = (type: string, dx: number): string => {
      const t = telephone(avec);
      Object.assign(t.s.camera.vue, { cx: moulin.x, cy: moulin.y, echelle: 24 });
      t.s.placer({ genre: 'exterieur', type, modele: 0 });
      t.s.placement!.viser({ x: moulin.x + dx, y: moulin.y });
      return lireLigne(t.s)!.morceaux.map((m) => m.texte).join(', ');
    };
    const libre = prendraLeVent(avec, 'chene', { x: moulin.x + 10, y: moulin.y });
    expect(libre).toBe(true);
    expect(ligne('chene', 10)).toMatch(/Ton moulin s’arrêtera quand l’arbre aura grandi/);
    expect(ligne('chene', 17)).not.toMatch(/moulin/);
    expect(ligne('buisson', 10)).not.toMatch(/moulin/);
    const arrete = { ...avec, exterieurs: [...avec.exterieurs, { id: 'grand', type: 'chene', modele: 0, graine: 2, x: moulin.x - 8, y: moulin.y, angle: 0 }], simulation: { ...avec.simulation!, faits: [...avec.simulation!.faits!, { id: 'grand', genre: 'exterieur' as const, type: 'chene', x: moulin.x - 8, y: moulin.y, qualite: 1 }] } };
    expect(prendraLeVent(arrete, 'chene', { x: moulin.x + 10, y: moulin.y })).toBe(false);
  });
});
