import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte, consigne } from '../../src/jeu/interface/actions';
import { direAimants } from '../../src/jeu/interface/outils/suivi';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { changerSol, estEnMurs, planToutFait, supprimerMur, versMonde } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const faire = (t: Tel, id: string): void => {
  const a = contexte(t.s).actions.find((x) => x.id === id);
  if (!a) throw new Error(`pas de bouton ${id} : ${contexte(t.s).actions.map((x) => x.id).join()}`);
  a.faire();
};
const etat = (t: Tel) => t.s.partie.etat;
const RECTANGLE: [number, number][] = [[6, 7], [11, 7], [11, 11], [6, 11], [6, 7]];
const maison = () => {
  const t = telephone();
  t.murs(RECTANGLE);
  return t;
};

describe('tracer des murs de coin en coin', () => {
  it('Mur, puis Tracer : le premier toucher ne bâtit rien', () => {
    const t = telephone();
    t.s.ouvrirCase(t.s.construire.sections().find((x) => x.id === 'maison')!.cases.find((c) => c.nom === 'Mur')!);
    t.choisir('mur/torchis');
    expect([t.s.main, t.s.tiroir, t.s.materiaux.mur]).toEqual([{ genre: 'mur' }, null, 'torchis']);
    expect(consigne(t.s.main!, t.s.trace.coins)).toMatch(/premier coin/);
    t.toucher(6, 7);
    expect([t.s.tiroir, t.s.trace.coins]).toEqual([null, 1]);
    expect([t.s.partie.peutAnnuler, t.s.peutAnnuler]).toEqual([false, true]);
    expect(consigne(t.s.main!, t.s.trace.coins)).toMatch(/coin suivant/);
  });

  it('chaque toucher suivant pose un mur, avec le matériau du moment', () => {
    const t = telephone();
    t.s.materiaux = { mur: 'pierre' };
    t.murs([[6, 7], [11, 7]]);
    t.s.materiaux = { mur: 'torchis' };
    t.murs([[11, 11]]);
    expect(etat(t).enceintes?.[0]!.murs!.map((m) => m.materiau).sort()).toEqual(['pierre', 'torchis']);
    expect(etat(t).maisons).toHaveLength(0);
    expect(t.s.trace.coins).toBe(3);
  });

  it('retoucher le premier coin, même un peu à côté, ferme la maison ; l’outil reste en main', () => {
    const t = telephone();
    const k = t.s.camera.metres(18);
    t.murs([...RECTANGLE.slice(0, 4), [6 + k, 7 + k * 0.6]]);
    expect(etat(t).maisons).toHaveLength(1);
    expect(etat(t).enceintes ?? []).toHaveLength(0);
    expect(t.s.message?.texte).toBe('Ta maison est fermée : son toit est posé.');
    expect([t.s.main?.genre, t.s.trace.coins]).toEqual(['mur', 0]);
  });

  it('au doigt, vu de loin, on ferme encore', () => {
    const t = telephone();
    t.s.camera.recadrerTerrain(false);
    const k = t.s.camera.metres(20);
    t.murs([...RECTANGLE.slice(0, 4), [6 - k, 7]]);
    expect(etat(t).maisons).toHaveLength(1);
  });

  it('propose une porte une seule fois : « Ajouter » la pose, « Plus tard » passe', () => {
    for (const oui of [true, false]) {
      const t = maison();
      expect(contexte(t.s).titre).toBe('Ajouter une porte ici ?');
      expect(t.s.trace.placeDePorte()).not.toBeNull();
      faire(t, oui ? 'oui-porte' : 'sans-porte');
      expect(etat(t).maisons[0]!.ouvertures.map((o) => o.type)).toEqual(oui ? ['porte'] : []);
      expect(contexte(t.s).titre).toBe('');
      expect(t.s.main?.genre).toBe('mur');
    }
  });

  it('continuer à tracer, ou Retour, répond « plus tard »', () => {
    const t = maison();
    t.toucher(2, 2);
    expect([t.s.trace.questions.length, t.s.trace.coins]).toEqual([0, 1]);
    const u = maison();
    u.s.revenir();
    expect([u.s.trace.questions.length, u.s.main?.genre]).toEqual([0, 'mur']);
  });

  it('une cloison d’un mur à l’autre coupe la pièce, une aile l’agrandit', () => {
    const t = maison();
    faire(t, 'oui-porte');
    t.murs([[8.5, 7], [8.5, 11]]);
    expect(etat(t).maisons[0]!.salles).toHaveLength(2);
    expect([t.s.message?.texte, t.s.trace.coins]).toEqual(['Une pièce de plus.', 0]);
    faire(t, 'oui-porte');
    t.murs([[11, 7], [14, 7], [14, 11], [11, 11]]);
    expect(etat(t).maisons[0]!.salles).toHaveLength(3);
  });

  it('une forme en L ne fait qu’une pièce', () => {
    const t = telephone();
    t.murs([[5, 6], [12, 6], [12, 9], [8, 9], [8, 12], [5, 12], [5, 6]]);
    faire(t, 'sans-porte');
    t.bati();
    t.s.passerEnMaison();
    t.s.selection.choisir({ genre: 'maison', maisonId: etat(t).maisons[0]!.id });
    expect(contexte(t.s)).toMatchObject({ titre: 'Maison', sous: expect.stringMatching(/, une pièce$/) });
  });

  it('un muret ferme un enclos, sans toit ni question', () => {
    const t = telephone();
    t.s.hauteur = 'muret';
    t.murs(RECTANGLE);
    expect(etat(t).maisons).toHaveLength(0);
    expect(etat(t).enceintes![0]!.murs!.every((m) => m.genre === 'muret')).toBe(true);
    expect([t.s.message?.texte, t.s.trace.questions.length]).toEqual(['Ton enclos est fermé.', 0]);
  });

  it('sans aimant, un angle quelconque reste quelconque', () => {
    const [a, b] = [true, false].map((aimant) => {
      const t = telephone();
      t.s.aimant = aimant;
      t.murs([[6, 7], [10.1, 7.17]]);
      return etat(t).enceintes![0]!.coins!.map((c) => c.y);
    });
    expect(Math.abs(a![0]! - a![1]!)).toBeLessThan(1e-6);
    expect(Math.abs(b![0]! - b![1]!)).toBeCloseTo(0.17, 2);
  });
});

describe('annuler, refaire, terminer', () => {
  it('Annuler recule d’un coin et la chaîne continue de là, même après la fermeture', () => {
    const t = maison();
    t.s.annuler();
    expect([etat(t).maisons.length, t.s.trace.coins, t.s.trace.questions.length]).toEqual([0, 4, 0]);
    t.s.annuler();
    expect([etat(t).enceintes![0]!.murs!.length, t.s.trace.coins]).toEqual([2, 3]);
    t.murs([[7, 11], [6, 7]]);
    expect(etat(t).maisons).toHaveLength(1);
    for (let i = 0; i < 5; i++) t.s.annuler();
    expect([t.s.trace.coins, t.s.peutAnnuler, etat(t).enceintes ?? []]).toEqual([0, false, []]);
    for (let i = 0; i < 5; i++) t.s.refaire();
    expect([etat(t).maisons.length, t.s.peutRefaire]).toEqual([1, false]);
  });

  it('la porte ajoutée se défait avant le mur', () => {
    const t = maison();
    faire(t, 'oui-porte');
    t.s.annuler();
    expect([etat(t).maisons.length, etat(t).maisons[0]!.ouvertures.length]).toEqual([1, 0]);
    t.s.annuler();
    expect([etat(t).maisons.length, t.s.trace.coins]).toEqual([0, 4]);
    t.s.refaire();
    t.s.refaire();
    expect(etat(t).maisons[0]!.ouvertures).toHaveLength(1);
  });

  it('Terminer arrête la chaîne et garde les murs, puis range l’outil', () => {
    const t = telephone();
    t.murs([[6, 7], [11, 7]]);
    t.s.terminer();
    expect([t.s.main?.genre, t.s.trace.coins, etat(t).enceintes!.length]).toEqual(['mur', 0, 1]);
    t.s.terminer();
    expect(t.s.main).toBeNull();
    expect(etat(t).enceintes).toHaveLength(1);
  });

  it('retoucher le coin où l’on est arrête aussi', () => {
    const t = telephone();
    t.murs([[6, 7], [11, 7], [11, 7]]);
    expect([t.s.trace.coins, etat(t).enceintes![0]!.murs!.length]).toEqual([0, 1]);
  });

  it('au clavier : B, Retour arrière et Échap', () => {
    const t = telephone();
    const c = creerCommandes(t.s, { catalogue() {}, aide() {}, royaume() {}, diagnostic() {}, heure() {}, pointeur: () => null, fermerCouche: () => false, abandonnerGeste: () => false, repondre: () => false, alerte() {} });
    c['outil.mur']!();
    t.murs([[6, 7], [11, 7], [11, 11]]);
    c['supprimer']!();
    expect([t.s.trace.coins, etat(t).enceintes![0]!.murs!.length]).toEqual([2, 1]);
    c['echapper']!();
    // Comme « Effacer le tracé » : un seul geste, et Refaire rend les murs.
    expect([t.s.main, etat(t).enceintes?.length ?? 0]).toEqual([null, 0]);
    t.s.refaire();
    expect(etat(t).enceintes![0]!.murs).toHaveLength(1);
  });
});

describe('viser', () => {
  it('le doigt qui glisse vise au-dessus de lui, et le mur se pose en le levant', () => {
    const t = telephone();
    t.murs([[6, 7]]);
    t.s.aimant = false;
    const haut = t.s.camera.metres(56);
    t.glisser([[8, 12], [11, 11]], () => {
      const v = t.s.trace.visee!;
      expect(v.trait.point.x).toBeCloseTo(11, 2);
      expect(v.trait.point.y).toBeCloseTo(11 - haut, 2);
      expect(etat(t).enceintes ?? []).toHaveLength(0);
    });
    expect(etat(t).enceintes).toHaveLength(1);
    expect(t.s.trace.visee).toBeNull();
  });

  it('tout le terrain reste à portée : la visée descend jusqu’au bord de la carte, même le doigt sur la barre', () => {
    const t = telephone();
    t.murs([[10, 10]]);
    const { zone } = t.s.camera;
    t.gestes.poser(95, 200, 500);
    t.gestes.bouger(95, 200, 640);
    t.gestes.bouger(95, 200, zone.y1 + 40);
    expect(t.s.geste!.lieu!().y).toBeCloseTo(zone.y1 - 16, 0);
    t.gestes.lever(95);
    expect(etat(t).enceintes).toHaveLength(1);
  });

  it('un seul glissement, sans coin posé, trace un mur entier ; un tremblement ne pose qu’un coin', () => {
    const t = telephone();
    t.s.prendreMur();
    t.glisser([[6, 7], [11, 8]]);
    expect([etat(t).enceintes!.length, t.s.trace.coins]).toEqual([1, 2]);
    const u = telephone();
    u.s.prendreMur();
    u.glisser([[6, 7], [6.2, 7.1]]);
    expect([etat(u).enceintes ?? [], u.s.trace.coins]).toEqual([[], 1]);
  });

  it('un deuxième doigt abandonne la visée, pas la chaîne', () => {
    const t = telephone();
    t.murs([[6, 7]]);
    const [a, b] = [t.px(7, 7), t.px(11, 8)];
    t.gestes.poser(90, a.x, a.y);
    t.gestes.bouger(90, b.x, b.y);
    expect(t.s.trace.visee).not.toBeNull();
    t.gestes.poser(91, 300, 500);
    t.gestes.lever(91);
    t.gestes.lever(90);
    expect([t.s.trace.visee, t.s.trace.coins, etat(t).enceintes ?? []]).toEqual([null, 1, []]);
  });

  it('à la souris, le mur suit le pointeur et la maison se montre avant de se fermer', () => {
    const t = telephone();
    t.s.souris = true;
    t.murs(RECTANGLE.slice(0, 4));
    expect(t.s.survoler(t.px(8, 9))).toBe('crosshair');
    expect([t.s.trace.visee?.trait.longueur! > 1, t.s.guides.apercu]).toEqual([true, undefined]);
    t.s.survoler(t.px(6, 7));
    expect(t.s.trace.visee?.trait.ferme).toBe(true);
    expect(t.s.affichage().apercu?.maisons).toHaveLength(1);
    t.s.survoler(null);
    expect([t.s.trace.visee, t.s.guides.apercu]).toEqual([null, undefined]);
  });

  it('un refus se montre en rouge, dit pourquoi, et laisse la chaîne intacte', () => {
    const t = telephone();
    t.murs([[6, 7], [11, 7], [6.5, 7.3]]);
    expect(t.s.message?.ton).toBe('limite');
    expect(t.s.trace.visee?.r.ok).toBe(false);
    expect(t.s.trace.coins).toBe(2);
    // La souris absente ne l'efface pas ; le temps, si.
    t.s.survoler(null);
    expect(t.s.trace.visee).not.toBeNull();
    t.s.avancer(8);
    t.s.avancer(0.1);
    expect(t.s.trace.visee).toBeNull();
  });

  it('les mots des repères : deux au plus, sans répéter', () => {
    expect(direAimants(['equerre', 'equerre', 'longueur', undefined, 'aligne', 'mur'])).toEqual(['Angle droit', 'Aligné']);
  });
});

describe('le même geste pour ce qui est en longueur', () => {
  it('une clôture de coin en coin ; Terminer la laisse choisie, et la suivante est une autre', () => {
    const t = telephone();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 });
    for (const [x, y] of [[4, 13], [9, 13], [9, 16]] as const) t.toucher(x, y);
    expect(etat(t).traces).toHaveLength(1);
    expect(etat(t).traces[0]!.trace).toHaveLength(3);
    t.s.annuler();
    expect(etat(t).traces[0]!.trace).toHaveLength(2);
    t.s.terminer();
    expect([t.s.main?.genre, t.s.selection.cible?.genre]).toEqual(['trace', 'trace']);
    t.toucher(13, 13);
    t.toucher(13, 16);
    expect(etat(t).traces).toHaveLength(2);
    expect(etat(t).traces[1]!.modele).not.toBe(etat(t).traces[0]!.modele);
  });

  it('retoucher le premier coin ferme une haie', () => {
    const t = telephone();
    t.s.prendre({ genre: 'trace', type: 'haie', modele: 0 });
    for (const [x, y] of [[4, 13], [9, 13], [9, 17], [4, 13]] as const) t.toucher(x, y);
    expect([etat(t).traces.length, etat(t).traces[0]!.ferme, t.s.trace.coins]).toEqual([1, true, 0]);
  });
});

it('tout ce qui entre dans la partie est fait de murs, plans tout faits compris', () => {
  const t = telephone();
  t.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_double')! });
  t.toucher(10, 10);
  expect(etat(t).maisons.every((m) => estEnMurs(m))).toBe(true);
  expect(t.pas()).toBe(1);
});

it('une maison rouverte puis refermée retrouve son sol, et son identité', () => {
  const t = maison();
  const { id } = etat(t).maisons[0]!;
  const sol = changerSol(etat(t), id, etat(t).maisons[0]!.pieces[0]!.id, 'pierre');
  if (sol.ok) t.s.appliquer(sol, false);
  // Le mur de droite.
  const m = etat(t).maisons[0]!;
  const droite = m.murs!.find((x) => [x.a, x.b].every((c) => Math.abs(versMonde(m, m.coins!.find((y) => y.id === c)!).x - 11) < 0.01))!;
  const r = supprimerMur(etat(t), id, droite.id);
  if (!r.ok) throw new Error(r.raison);
  t.s.appliquer(r, false);
  expect(t.s.message?.texte).toBe('Cette maison n’est plus fermée.');
  expect(etat(t).enceintes![0]!.souvenirs).toHaveLength(1);
  t.murs([[11, 7], [11, 11]]);
  expect(etat(t).maisons.map((x) => [x.id, x.pieces[0]!.sol])).toEqual([[id, 'pierre']]);
});
