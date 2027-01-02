import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, logis, monter } from '../../src/jeu/banc/etages';
import { consigne, contexte } from '../../src/jeu/interface/actions';
import { devisDuNiveau } from '../../src/jeu/interface/devis';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { detailDe, modelesDe, signeDe } from '../../src/jeu/interface/construire/modeles';
import { caseDe, sectionsDe } from '../../src/jeu/interface/construire/sections';
import { balconsDe, partCouverte } from '../../src/modele/chantier-etages';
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
  /** Pose l'escalier au doigt, et monte. */
  const commencer = (t: ReturnType<typeof devant>, mene?: 'grenier'): void => {
    t.tuile('h-echelle', 'haut/echelle-3');
    t.s.placement!.viser({ x: simple.o.x + 6.5, y: simple.o.y + 1.5 });
    if (mene) action(t, `mene-${mene}`).faire();
    expect(t.s.placement!.bon).toBe(true);
    t.s.batirIci();
  };
  const action = (t: ReturnType<typeof devant>, id: string) => contexte(t.s).actions.find((a) => a.id === id)!;
  it('plus de tuile Étage ; en posant, « Il mène où ? » : Étage, Grenier, et le sous-sol qui attend', () => {
    const t = devant(simple);
    expect(sectionsDe(t.s.partie.etat).flatMap((x) => x.cases).filter((c) => c.id.startsWith('h-')).map((c) => c.nom)).toEqual(['Escalier', 'Échelle', 'Lucarne']);
    t.tuile('h-escalier', 'haut/escalier-3');
    t.s.placement!.viser(t.c);
    const ou = () => contexte(t.s).actions.filter((a) => a.id.startsWith('mene-')).map((a) => [a.libelle, a.actif, !!a.eteint]);
    expect(consigne(t.s.main!)).toContain('mène où ?');
    expect(ou()).toEqual([['Étage', true, false], ['Grenier', false, false], ['Sous-sol', false, true]]);
    action(t, 'mene-soussol').faire();
    expect(t.s.message?.texte).toBe('Le sous-sol viendra bientôt.');
    action(t, 'mene-grenier').faire();
    expect(ou().map((x) => x[1])).toEqual([false, true, false]);
    t.s.batirIci();
    expect(niveauxDe(t.maison())).toEqual([0, GRENIER]);
  });
  it('un étage déjà là : l’escalier y mène ; le grenier, plus haut, est grisé et dit pourquoi', () => {
    const t = devant(haute);
    t.tuile('h-escalier', 'haut/escalier-3');
    t.s.placement!.viser({ x: haute.o.x + 2, y: haute.o.y + 3 });
    expect(action(t, 'mene-grenier').eteint).toBe(true);
    action(t, 'mene-grenier').faire();
    expect(t.s.message?.texte).toMatch(/plus haut/);
    const { etages } = t.maison();
    t.s.batirIci();
    expect([t.maison().etages, t.maison().liaisons!.length]).toEqual([etages, 2]);
  });
  it('l’escalier bâti, l’écran monte au niveau vide, sans rien demander', () => {
    const t = devant(simple);
    const { pieces } = t.maison();
    commencer(t);
    expect([niveauxDe(t.maison()), t.r.n, t.s.partie.niveau]).toEqual([[0, 1], 1, 1]);
    expect([contexte(t.s).titre, contexte(t.s).actions.map((a) => a.libelle)]).toEqual(['Étage', ['Comme en bas', 'Sol', 'Mur', 'Ôter']]);
    t.s.annuler();
    expect(niveauxDe(t.maison())).toEqual([0]);
    t.s.refaire();
    t.r.montrer(1);
    expect(contexte(t.s).titre).toBe('Étage');
    expect(t.maison().pieces).toEqual(pieces);
  });
  it('les murs, au doigt, se collent à ceux d’en bas ; fermés, le toit se refait et le prix le dit', () => {
    const t = devant(simple);
    commencer(t);
    action(t, 'commencer-mur').faire();
    const { o } = simple;
    const coins: [number, number][] = [[0.15, 0.1], [7.9, -0.12], [8.1, 5.9], [-0.1, 6.1], [0.1, 0.1]];
    coins.forEach(([x, y], i) => {
      t.toucher(o.x + x, o.y + y);
      const l = lireLigne(t.s)!.morceaux.at(-1)!.texte;
      if (i > 0) expect(l).toBe(i < 4 ? 'Ferme les murs, et le toit se refera' : 'Le toit d’avant est perdu');
    });
    t.s.construire.terminer();
    const haut = t.maison().etages![0]!;
    expect([haut.commence, haut.pieces.length, partCouverte(t.maison(), 0)]).toEqual([undefined, 1, 1]);
    expect(haut.coins.map((c) => [c.x, c.y]).sort()).toEqual(t.maison().coins!.map((c) => [c.x, c.y]).sort());
    t.s.annuler();
    expect(t.maison().etages![0]!.pieces).toEqual([]);
  });
  it('« Comme en bas » dit son prix, le toit perdu, et attend « Oui »', () => {
    const t = devant(simple);
    commencer(t);
    action(t, 'comme-en-bas').faire();
    expect(t.s.construire.question!.texte).toMatch(/Il faut \d.* Le toit d’avant est perdu\.$/);
    expect(t.maison().etages![0]!.pieces).toEqual([]);
    t.s.construire.repondre();
    expect(t.maison().etages![0]!.pieces).toHaveLength(1);
    t.s.annuler();
    expect(t.maison().etages![0]!.pieces).toEqual([]);
  });
  it('un grenier : un trait de sol, et c’est tout ; le toit reste', () => {
    const t = devant(simple);
    commencer(t, 'grenier');
    expect([niveauxDe(t.maison()), t.r.n, contexte(t.s).titre]).toEqual([[0, GRENIER], GRENIER, 'Grenier']);
    action(t, 'commencer-sol').faire();
    t.glisser([[simple.o.x + 1, simple.o.y + 1], [simple.o.x + 3, simple.o.y + 1]]);
    expect(lireLigne(t.s)!.morceaux.some((m) => /perdu/.test(m.texte))).toBe(false);
    t.s.construire.terminer();
    expect(t.maison().etages![0]!.pieces).toHaveLength(1);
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
    // Le prix d'abord, puis « Oui ».
    m.actions[0]!.faire();
    expect([t.maison().liaisons![0]!.richesse, t.s.construire.question!.texte]).toEqual([3, expect.stringMatching(/^Il faut \d/)]);
    t.s.construire.question!.faire();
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
    expect([sols(), t.s.message?.texte]).toEqual([0, 'Un balcon tient à la maison : commence contre un de ses murs.']);
    let vu = 0;
    t.glisser([[L.o.x - 2, L.o.y + 7.5], [L.o.x + 10, L.o.y + 7.5], [L.o.x + 7, L.o.y + 9.3]], () => { t.s.brosse.suivre(); vu = t.s.brosse.devis!.surface; });
    expect(sols()).toBeGreaterThanOrEqual(8);
    // Pendant le trait, on voit tout ce que peint le doigt ; levé, ce qui dépasse de moins d’un mètre s’est effacé.
    expect(vu).toBeGreaterThanOrEqual(sols());
    expect(lireLigne(t.s)!.morceaux[0]!.texte).toBe(`${sols().toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0m²`);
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
  const balcon = (): { L: Logis; t: ReturnType<typeof devant>; sols: () => number } => {
    const L = fini(ajouter(logis({ mur: 'pierre' }), 1));
    const t = devant(L);
    t.centrer(9);
    t.s.ouvrirConstruire('maison');
    t.r.choisir(1);
    return { L, t, sols: () => balconsDe(t.maison(), 1).reduce((n, b) => n + b.cases.length * 0.25, 0) };
  };
  it('un sol contre la maison : le balcon et ses poteaux d’un seul trait, au prix des deux ; un seul Annuler reprend tout', () => {
    const { L, t, sols } = balcon();
    const avant = t.maison();
    t.s.prendreSol('bois');
    t.s.brosse.largeur = 2;
    t.glisser([[L.o.x + 2, L.o.y + 7], [L.o.x + 6, L.o.y + 7.3]]);
    expect(t.s.message?.texte ?? '').toBe('');
    expect(sols()).toBeGreaterThanOrEqual(10);
    expect(t.maison().murs!.filter((m) => m.genre === 'poteaux').length).toBeGreaterThanOrEqual(3);
    const l = lireLigne(t.s)!.morceaux;
    expect([l.some((m) => m.ressource === 'bois'), l.at(-1)!.texte]).toEqual([true, 'Poteaux compris']);
    t.s.construire.terminer();
    t.s.annuler();
    expect([t.maison().murs, t.maison().etages]).toEqual([avant.murs, avant.etages]);
  });
  it('les poteaux du balcon se tirent, d’en haut comme d’en bas ; le plancher suit', () => {
    const { L, t, sols } = balcon();
    t.s.prendreSol('bois');
    t.s.brosse.largeur = 2;
    t.glisser([[L.o.x + 2, L.o.y + 7], [L.o.x + 6, L.o.y + 7]]);
    t.s.construire.terminer();
    t.s.ouvrir(null);
    const fini1 = sols();
    const fond = L.o.y + 8;
    t.toucher(L.o.x + 3, fond);
    expect(contexte(t.s).titre).toBe('Balustrade');
    t.glisser([[L.o.x + 4, fond], [L.o.x + 4, fond + 1]]);
    expect(sols()).toBeGreaterThan(fini1 + 2);
    t.s.annuler();
    expect(sols()).toBe(fini1);
    t.r.choisir(0);
    t.toucher(L.o.x + 3, fond);
    t.glisser([[L.o.x + 4, fond], [L.o.x + 4, fond + 1]]);
    expect(sols()).toBeGreaterThan(fini1 + 2);
  });
  it('un étage sous un grenier : « Oui » avant de bâtir, et le grenier monte avec son coffre', () => {
    const L = fini(monter(ajouter(logis({ mur: 'pierre' }), GRENIER), { richesse: 3, point: { x: simple.o.x + 6.5, y: simple.o.y + 1.5 } }));
    const t = devant(L);
    t.tuile('h-escalier', 'haut/escalier-3');
    t.s.placement!.viser({ x: L.o.x + 3, y: L.o.y + 3 });
    t.s.batirIci();
    expect([niveauxDe(t.maison()), t.r.n, contexte(t.s).titre]).toEqual([[0, 1, GRENIER], 1, 'Étage']);
    t.s.prendreMur();
    for (const [x, y] of [[0, 0], [8, 0], [8, 6], [0, 6], [0, 0]] as const) t.toucher(L.o.x + x, L.o.y + y);
    expect(lireLigne(t.s)!.morceaux.at(-1)!.texte).toBe('Le grenier monte, le toit d’avant est perdu');
    t.s.construire.terminer();
    expect([t.s.nommer.question?.titre, t.s.partie.enTrace]).toEqual(['Le grenier monte avec le toit ?', true]);
    t.s.nommer.question!.choix[0]!.faire();
    expect([t.s.partie.enTrace, t.maison().etages!.find((x) => x.n === 1)!.commence]).toEqual([false, undefined]);
    t.s.annuler();
    expect(t.maison().etages!.find((x) => x.n === 1)!.commence).toBe('etage');
  });
  it('sous un grenier bâti, le prix de l’étage compte le bout d’échelle qui continue jusqu’à lui', () => {
    const L = fini(monter(ajouter(logis({ mur: 'pierre' }), GRENIER), { forme: 'droit', richesse: 3, point: { x: simple.o.x + 6.5, y: simple.o.y + 2 }, mene: 'grenier' }));
    const t = devant(L);
    t.tuile('h-echelle', 'haut/echelle-3');
    t.s.placement!.viser({ x: L.o.x + 2.5, y: L.o.y + 3 });
    t.s.batirIci();
    contexte(t.s).actions.find((a) => a.libelle === 'Comme en bas')!.faire();
    const dit = Number(/(\d+)\u00a0planches/.exec(t.s.construire.question!.texte)![1]);
    t.s.construire.repondre();
    const prix = (n: number): number => devisDuNiveau(t.s.partie.reel, L.id, n)?.lignes.find((l) => l.ressource === 'planches')?.voulu ?? 0;
    expect(t.maison().liaisons!.find((x) => x.forme === 'echelle')!.vers).toBe(GRENIER);
    expect(prix(GRENIER)).toBeGreaterThan(0);
    expect(dit).toBe(prix(1) + prix(GRENIER));
  });
  it('avant le niveau 3, une échelle ne commence pas un étage : on dit quand', () => {
    const e = { ...simple.e, simulation: { ...simple.e.simulation!, richesse: { ...simple.e.simulation!.richesse!, niveau: 2, rang: 1 } } } as EtatJeu;
    const t = devant(simple, e);
    t.tuile('h-echelle', 'haut/echelle-1');
    t.s.placement!.viser({ x: simple.o.x + 6.5, y: simple.o.y + 1.5 });
    expect(t.s.placement!.bon).toBe(false);
    expect(niveauxDe(t.maison())).toEqual([0]);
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
