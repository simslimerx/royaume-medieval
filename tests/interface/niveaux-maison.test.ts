import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, logis, monter } from '../../src/jeu/banc/etages';
import { contexte } from '../../src/jeu/interface/actions';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { detailDe, modelesDe, signeDe } from '../../src/jeu/interface/construire/modeles';
import { caseDe, sectionsDe } from '../../src/jeu/interface/construire/sections';
import { balconsDe } from '../../src/modele/chantier-etages';
import { GRENIER, niveauDuMeuble, niveauxDe, peindreSol, pieceSous } from '../../src/modele';
import * as S from '../../src/simulation';
import { ID_JOUEUR } from '../../src/simulation/donnees/depart';
import { brancher } from '../simulation/joueur';
import { telephone } from './outils';

brancher();
let simple: Logis;
let haute: Logis;
beforeAll(() => {
  simple = logis({ lit: true });
  haute = fini(monter(ajouter(ajouter(logis({ lit: true }), 1), GRENIER), { richesse: 3, point: { x: simple.o.x + 6.5, y: simple.o.y + 1.5 } }));
});
/** Le niveau du joueur ne compte pas ici, sauf où l'essai le dit. */
const sansRang = (e: EtatJeu): EtatJeu => { const { richesse: _r, ...simulation } = e.simulation!; return { ...e, simulation }; };
function devant(L: Logis, e: EtatJeu = sansRang(L.e)) {
  const t = telephone(e);
  const { s } = t;
  const c = { x: L.o.x + 4, y: L.o.y + 3 };
  const centrer = (k = 5): void => { s.camera.recadrer({ x0: c.x - k, y0: c.y - k, x1: c.x + k, y1: c.y + k }, { marge: 0, anime: false }); };
  centrer();
  const vivre = (): void => { for (let i = 0; i < 4; i++) s.niveaux.avancer(0.2); };
  vivre();
  const maison = () => s.partie.reel.maisons.find((h) => h.id === L.id)!;
  const tuile = (id: string, cle: string, look = 0): void => { s.ouvrirConstruire('maison'); s.construire.ouvrirCase(caseDe(s.partie.etat, id)!); t.choisir(cle, look); };
  const lui = () => s.partie.reel.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!;
  return { ...t, c, centrer, vivre, maison, tuile, lui, r: s.niveaux };
}

describe('les boutons d’étage', () => {
  it('éteint, ni tuile, ni bouton, ni mot pour le moteur', () => {
    const { demeures: _d, ...simulation } = simple.e.simulation!;
    const t = devant(simple, { ...simple.e, simulation });
    expect(sectionsDe(t.s.partie.etat).flatMap((x) => x.cases).some((c) => c.id.startsWith('h-'))).toBe(false);
    expect([t.r.visible, t.r.liste]).toEqual([false, []]);
    expect(t.s.affichage()).not.toHaveProperty('niveau');
  });
  it('sans étage dans le pays, pas de bouton ; avec, ils paraissent de près et s’en vont de loin, en refermant tout', () => {
    expect(devant(simple).r.visible).toBe(false);
    const t = devant(haute);
    expect([t.r.visible, t.r.liste, t.r.n]).toEqual([true, [GRENIER, 1, 0], null]);
    t.r.choisir(1);
    expect(t.s.affichage().niveau).toEqual({ n: 1 });
    t.centrer(40);
    t.vivre();
    expect([t.r.visible, t.r.n]).toEqual([false, null]);
  });
  it('le même bouton referme ; le mur d’une maison ouverte aussi', () => {
    const t = devant(haute);
    t.r.choisir(1);
    t.r.choisir(1);
    expect(t.r.n).toBe(null);
  });
});

describe('bâtir au doigt', () => {
  it('un étage : l’écran y monte, Annuler le reprend, Refaire le rend ; rien ne bouge en bas', () => {
    const t = devant(simple);
    const { pieces } = t.maison();
    t.tuile('h-etage', 'haut/etage');
    t.s.placement!.viser(t.c);
    expect(t.s.placement!.bon).toBe(true);
    const l = lireLigne(t.s)!;
    expect([l.nom, l.morceaux.at(-1)!.texte]).toEqual(['Étage', 'Le toit d’avant est perdu']);
    expect(l.morceaux.some((m) => m.ressource === 'paille')).toBe(true);
    t.s.batirIci();
    expect([niveauxDe(t.maison()), t.r.n, t.s.partie.niveau]).toEqual([[0, 1], 1, 1]);
    expect(t.maison().pieces).toEqual(pieces);
    t.s.annuler();
    expect(niveauxDe(t.maison())).toEqual([0]);
    t.s.refaire();
    expect(niveauxDe(t.maison())).toEqual([0, 1]);
  });
  it('là-haut, les outils d’aujourd’hui : un lit posé à l’étage y est, et seulement là', () => {
    const t = devant(haute);
    t.s.ouvrirConstruire('dormir');
    t.r.choisir(1);
    const avant = t.s.partie.reel.meubles;
    t.s.placer({ genre: 'meuble', type: 'paillasse', modele: 0 });
    t.batir(haute.o.x + 2, haute.o.y + 4);
    const neuf = t.s.partie.reel.meubles.filter((m) => !avant.includes(m) && !avant.some((x) => x.id === m.id));
    expect(neuf.map((m) => [m.maisonId, niveauDuMeuble(m)])).toEqual([[haute.id, 1]]);
    t.r.choisir(0);
    expect(t.s.partie.etat.meubles.filter((m) => m.maisonId === haute.id)).toHaveLength(2);
    expect(t.s.affichage().niveau).toEqual({ n: 0, voulu: true });
  });
  it('une cloison à l’étage ne coupe pas la pièce du bas, et se défait', () => {
    const t = devant(haute);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(1);
    t.s.prendreMur();
    t.toucher(haute.o.x + 4, haute.o.y);
    t.toucher(haute.o.x + 4, haute.o.y + 6);
    t.s.trace.terminer();
    t.s.construire.terminer();
    expect(t.maison().pieces).toHaveLength(1);
    expect(t.maison().etages!.find((x) => x.n === 1)!.pieces).toHaveLength(2);
    t.s.annuler();
    expect(t.maison().etages!.find((x) => x.n === 1)!.pieces).toHaveLength(1);
  });
  it('un mur tracé à l’étage, hors de la maison, est refusé en une phrase', () => {
    const t = devant(haute);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(1);
    t.s.prendreMur();
    const { reel } = t.s.partie;
    t.toucher(haute.o.x + 2, haute.o.y + 8);
    t.toucher(haute.o.x + 6, haute.o.y + 8);
    expect(t.s.message?.texte ?? '').toMatch(/\.$/);
    expect(t.s.partie.reel.maisons).toEqual(reel.maisons);
  });
  it('l’échelle posée se touche : on l’améliore, on l’enlève', () => {
    const t = devant(haute);
    t.s.ouvrirConstruire('maison');
    const x = t.maison().liaisons![0]!;
    t.toucher(haute.o.x + x.x, haute.o.y + x.y);
    const m = contexte(t.s);
    expect([m.titre, m.actions.map((a) => a.libelle)]).toEqual(['Échelle', ['Améliorer', 'Enlever']]);
    m.actions[0]!.faire();
    expect(t.maison().liaisons![0]!.richesse).toBe(4);
    contexte(t.s).actions.at(-1)!.faire();
    expect(t.maison().liaisons ?? []).toEqual([]);
  });
  it('un banc se pose sur un balcon ; à côté, dans le vide, il se refuse', () => {
    let L = ajouter(logis({ mur: 'pierre', galerie: true }), 1);
    const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
    L = fini({ ...L, e: aNiveau(L.e, 1, (v) => peindreSol(v, cases, 'bois')) });
    const t = devant(L);
    t.s.ouvrirConstruire('village');
    t.r.choisir(1);
    t.s.placer({ genre: 'exterieur', type: 'banc_jardin', modele: 0 });
    t.s.placement!.viser({ x: L.o.x + 2, y: L.o.y + 11.5 });
    expect(t.s.placement!.bon).toBe(false);
    t.batir(L.o.x + 2, L.o.y + 7.5);
    expect(t.maison().etages![0]!.dehors?.map((x) => x.type)).toEqual(['banc_jardin']);
    t.s.annuler();
    expect(t.maison().etages![0]!.dehors ?? []).toEqual([]);
  });
  it('au balcon, un trait qui dépasse se garde là où il y a des poteaux ; tout dans le vide, il se refuse', () => {
    const L = fini(ajouter(logis({ mur: 'pierre', galerie: true }), 1));
    const t = devant(L);
    t.centrer(9);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(1);
    t.s.prendreSol('pierre');
    const sols = (): number => [...balconsDe(t.maison(), 1)].reduce((n, b) => n + b.cases.length * 0.25, 0);
    t.glisser([[L.o.x + 1, L.o.y + 11.5], [L.o.x + 6, L.o.y + 11.5]]);
    expect([sols(), t.s.message?.texte]).toEqual([0, 'Un balcon se pose sur des poteaux.']);
    let vu = 0;
    t.glisser([[L.o.x - 2, L.o.y + 7.5], [L.o.x + 10, L.o.y + 7.5], [L.o.x + 7, L.o.y + 11]], () => { t.s.brosse.suivre(); vu = t.s.brosse.devis!.surface; });
    expect(sols()).toBeGreaterThanOrEqual(8);
    expect(vu).toBe(sols());
    expect(lireLigne(t.s)!.morceaux[0]!.texte).toBe(`${String(sols()).replace('.', ',')}\u00a0m²`);
    expect(contexte(t.s).actions.at(-1)).toMatchObject({ libelle: 'Bâtir', inactif: false });
    expect(t.s.message?.texte ?? '').not.toMatch(/poteaux/);
  });
  it('la balustrade se touche : son modèle, un bout que l’on enlève, que l’on remet ; Annuler marche', () => {
    let L = ajouter(logis({ mur: 'pierre', galerie: true }), 1);
    const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
    L = fini({ ...L, e: aNiveau(L.e, 1, (v) => peindreSol(v, cases, 'bois')) });
    const t = devant(L);
    t.centrer(9);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(1);
    const bord: [number, number] = [L.o.x + 1.2, L.o.y + 9];
    const rampe = () => t.maison().etages![0]!.balustrade;
    t.toucher(...bord);
    expect([contexte(t.s).titre, contexte(t.s).actions.map((a) => a.libelle)]).toEqual(['Balustrade', ['Modèle', 'Enlever ce bout']]);
    contexte(t.s).actions[0]!.faire();
    expect(t.s.construire.liste!.change!.modeles().map((m) => m.nom)).toEqual(['Bois simple', 'Bois sculpté', 'Pierre', 'Fer forgé']);
    t.choisir('balustrade/pierre');
    expect(rampe()).toEqual({ modele: 'pierre' });
    contexte(t.s).actions.at(-1)!.faire();
    expect(rampe()!.otes).toHaveLength(1);
    expect([contexte(t.s).titre, contexte(t.s).actions.map((a) => a.libelle)]).toEqual(['Bord ouvert', ['Remettre']]);
    t.s.annuler();
    expect(rampe()).toEqual({ modele: 'pierre' });
    t.s.refaire();
    t.toucher(...bord);
    t.toucher(...bord);
    contexte(t.s).actions[0]!.faire();
    expect(rampe()).toEqual({ modele: 'pierre' });
  });
  it('des poteaux seuls au milieu du balcon : refusés, et l’on montre la balustrade', () => {
    let L = ajouter(logis({ mur: 'pierre', galerie: true }), 1);
    const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
    L = fini({ ...L, e: aNiveau(L.e, 1, (v) => peindreSol(v, cases, 'bois')) });
    const t = devant(L);
    t.centrer(9);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(1);
    t.s.hauteur = 'poteaux';
    t.s.prendreMur();
    t.toucher(L.o.x + 2, L.o.y + 7.5);
    t.toucher(L.o.x + 6, L.o.y + 7.5);
    t.s.trace.terminer();
    t.s.construire.terminer();
    expect(t.s.message?.texte).toBe('Ces poteaux ne porteraient rien. La balustrade se met toute seule : touche-la pour la changer.');
    expect(t.s.partie.monde.maisons.find((h) => h.id === L.id)!.etages![0]!.murs.some((m) => m.genre === 'poteaux')).toBe(false);
  });
  it('ôter un étage se demande ; meublé, il se refuse', () => {
    const t = devant(haute);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(GRENIER);
    t.toucher(haute.o.x + 2, haute.o.y + 4);
    const m = contexte(t.s);
    expect(m.titre).toBe('Grenier');
    m.actions.at(-1)!.faire();
    expect(t.s.construire.question?.titre).toBe('Ôter ce grenier ?');
    t.s.construire.repondre();
    expect(niveauxDe(t.maison())).toEqual([0, 1]);
  });
  it('le sous-sol attend son tour ; un étage se montre en gris avant le niveau 3', () => {
    const e = { ...simple.e, simulation: { ...simple.e.simulation!, richesse: { ...simple.e.simulation!.richesse!, niveau: 2, rang: 1 } } } as EtatJeu;
    const t = devant(simple, e);
    const q = caseDe(e, 'h-etage')!.quoi;
    const l = modelesDe(t.s, q);
    expect(l.map((m) => [m.nom, !!m.acquis, signeDe(e, m, detailDe(t.s, q, m)).mot])).toEqual([['Étage', true, 'Niv.\u00a03'], ['Grenier', true, 'Niv.\u00a03'], ['Sous-sol', true, 'Niv.\u00a03']]);
    expect(detailDe(t.s, q, l[2]!).note).toMatch(/bientôt/);
  });
});

describe('visiter là-haut', () => {
  it('toucher le plancher y envoie ton personnage ; l’écran le suit quand il change de niveau', { timeout: 60_000 }, () => {
    const t = devant(haute);
    t.s.changerOutil('agir');
    t.r.choisir(1);
    t.toucher(haute.o.x + 2, haute.o.y + 4.5);
    expect(t.lui().activite.vers).toBe('niveau/1');
    const aller = (fin: () => boolean): void => { for (let k = 0; k < 900 && !fin(); k++) { t.s.partie.avancer(0.25); t.vivre(); } expect(fin()).toBe(true); };
    t.s.partie.reglerVitesse(1);
    aller(() => t.lui().auNiveau === 1 && t.lui().activite.genre !== 'se_deplacer');
    expect(pieceSous(t.s.partie.reel, t.lui())?.maison.id).toBe(haute.id);
    t.r.choisir(0);
    t.toucher(haute.o.x + 3, haute.o.y + 4.5);
    t.r.choisir(1);
    aller(() => !t.lui().auNiveau);
    expect(t.r.n).toBe(0);
  });
  it('en haut, on ne touche pas quelqu’un d’en bas', () => {
    const t = devant(haute);
    const g = S.gens(t.s.partie.reel)[0]!;
    t.r.choisir(1);
    expect([t.r.cache({ ...g, auNiveau: 1 }), t.r.cache({ maisonId: haute.id }), t.r.cache({})]).toEqual([false, true, false]);
    t.r.choisir(0);
    expect([t.r.cache({ auNiveau: 1 }), t.r.cache({ maisonId: haute.id })]).toEqual([true, false]);
  });
});
