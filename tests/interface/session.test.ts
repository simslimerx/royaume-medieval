import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { Partie, lireInstantane } from '../../src/jeu/interface/magasin';
import { prises, vuePrise } from '../../src/jeu/interface/outils/poignees';
import type { Session } from '../../src/jeu/interface/session';
import { contoursMonde, planToutFait, poseMonde, tailleMeuble } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const boite = (s: Session, i = 0, j = 0) => {
  const c = contoursMonde(s.partie.etat.maisons[i]!)[j]!;
  const [x, y] = [c.map((p) => p.x), c.map((p) => p.y)];
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map((v) => Math.round(v * 100) / 100 + 0);
};
const faire = (s: Session, id: string): void => {
  const a = contexte(s).actions.find((x) => x.id === id);
  if (!a) throw new Error(`pas de bouton ${id} : ${contexte(s).actions.map((x) => x.id).join()}`);
  a.faire();
};
/** Une pièce de 5 × 4 m, tracée au doigt. */
const avecPiece = () => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.glisser([[6, 7], [8, 9], [11.05, 11.04]]);
  return t;
};

describe('bâtir', () => {
  it('trace une pièce aimantée, en un seul pas, et la choisit', () => {
    const t = avecPiece();
    expect(boite(t.s)).toEqual([6, 7, 11, 11]);
    expect(t.s.selection.cible?.genre).toBe('piece');
    expect(t.pas()).toBe(1);
    t.s.annuler();
    expect(t.s.partie.etat.maisons).toHaveLength(0);
    expect(t.s.selection.cible).toBeNull();
    t.s.refaire();
    expect(boite(t.s)).toEqual([6, 7, 11, 11]);
  });

  it('montre l’aperçu et les cotes pendant le tracé, sans toucher à la partie', () => {
    const t = telephone();
    t.s.changerOutil('batir');
    t.glisser([[6, 7], [11, 11]], () => {
      expect(t.s.partie.etat.maisons).toHaveLength(0);
      const a = t.s.affichage();
      expect(a.apercu?.maisons).toHaveLength(1);
      expect(a.marques.map((m) => m.texte).filter(Boolean).sort()).toEqual(['4 m', '5 m']);
    });
  });

  it('une pièce trop petite ne crée rien et le dit', () => {
    const t = telephone();
    t.s.changerOutil('batir');
    t.glisser([[6, 7], [6.6, 7.6]]);
    expect(t.s.partie.etat.maisons).toHaveLength(0);
    expect(t.s.message?.ton).toBe('limite');
    expect(t.s.partie.peutAnnuler).toBe(false);
  });

  it('un deuxième doigt pendant le tracé l’abandonne', () => {
    const t = telephone();
    t.s.changerOutil('batir');
    const [a, b] = [t.px(6, 7), t.px(11, 11)];
    t.gestes.poser(1, a.x, a.y);
    t.gestes.bouger(1, b.x, b.y);
    t.gestes.poser(2, 300, 500);
    t.gestes.lever(2);
    t.gestes.lever(1);
    expect(t.s.partie.etat.maisons).toHaveLength(0);
    expect(t.s.affichage().apercu).toBeUndefined();
  });

  it('pointercancel garde un déplacement valable et nettoie les guides', () => {
    const t = avecPiece();
    const [a, b] = [t.px(8.5, 9), t.px(9.5, 9)];
    t.gestes.poser(9, a.x, a.y);
    t.gestes.bouger(9, b.x, b.y);
    t.gestes.perdre(9);
    expect(boite(t.s)[0]).toBe(7);
    expect(t.s.guides.marques).toHaveLength(0);
    expect(t.s.geste).toBeNull();
  });

  it('tire un coin, tire un mur, déplace la pièce', () => {
    const t = avecPiece();
    const rond = (x: number, y: number): [number, number] => {
      const v = vuePrise(prises(t.s, t.s.partie.etat, t.s.selection.cible!).find((q) => Math.hypot(q.point.x - x, q.point.y - y) < 0.01)!);
      return [v.x, v.y];
    };
    const [cx, cy] = rond(11, 11);
    t.glisser([[cx, cy], [cx + 1.02, cy + 1.03]]);
    expect(boite(t.s)[2]).toBe(12);
    const [c] = contoursMonde(t.s.partie.etat.maisons[0]!);
    expect(c).toContainEqual({ x: 12, y: 12 });
    t.s.annuler();
    t.s.toucher(t.px(8.5, 9), { double: false });
    const [mx, my] = rond(11, 9);
    t.glisser([[mx, my], [mx + 2.03, my + 0.2]]);
    expect(boite(t.s)).toEqual([6, 7, 13, 11]);
    t.glisser([[9, 9], [9, 11.04]]);
    expect(boite(t.s)).toEqual([6, 9, 13, 13]);
    expect(t.pas()).toBe(3);
  });

  it('un geste revenu à son départ ne laisse aucun pas', () => {
    const t = avecPiece();
    t.glisser([[8.5, 9], [9.5, 10], [8.5, 9]]);
    expect(t.pas()).toBe(1);
  });

  it('accole deux pièces tracées l’une contre l’autre', () => {
    const t = avecPiece();
    t.toucher(3, 3);
    t.glisser([[11.05, 7.05], [14, 11]]);
    expect(t.s.partie.etat.maisons).toHaveLength(1);
    expect(t.s.partie.etat.maisons[0]!.pieces).toHaveLength(2);
  });

  it('coupe un coin touché, ou celui qu’on désigne ensuite', () => {
    const t = avecPiece();
    t.toucher(6, 7);
    expect(t.s.selection.partie?.genre).toBe('sommet');
    faire(t.s, 'coin');
    expect(t.s.partie.etat.maisons[0]!.pieces[0]!.contour).toHaveLength(5);
    t.toucher(8.5, 9);
    faire(t.s, 'coin');
    expect(t.s.main?.genre).toBe('coin');
    t.toucher(11, 11);
    expect(t.s.partie.etat.maisons[0]!.pieces[0]!.contour).toHaveLength(6);
    expect(t.s.main).toBeNull();
  });

  it('pose porte et fenêtre en touchant un mur, les fait glisser, ouvre leur modèle', () => {
    const t = avecPiece();
    faire(t.s, 'porte');
    t.toucher(8, 11.1);
    expect(t.s.main).toMatchObject({ genre: 'ouverture', type: 'porte' });
    faire(t.s, 'terminer');
    faire(t.s, 'porte');
    expect(t.s.main).toMatchObject({ genre: 'ouverture', type: 'porte' });
    faire(t.s, 'terminer');
    t.toucher(8, 9);
    faire(t.s, 'fenetre');
    t.toucher(6.1, 9);
    const o = t.s.partie.etat.maisons[0]!.ouvertures;
    expect(o.map((x) => x.type)).toEqual(['porte', 'fenetre']);
    const avant = o[1]!.position;
    t.glisser([[6, 9], [6, 9.8]]);
    expect(t.s.partie.etat.maisons[0]!.ouvertures[1]!.position).not.toBeCloseTo(avant, 2);
    t.toucher(8, 11);
    expect(t.s.selection.cible?.genre).toBe('ouverture');
    expect(t.s.tiroir).toBe('ouverture');
  });

  it('bute au bord du terrain : fantôme rouge, phrase et vibration, état valable gardé', () => {
    const t = avecPiece();
    const coups: number[] = [];
    t.s.vibrer = (ms) => void coups.push(ms);
    t.glisser([[8.5, 9], [2, 9]], () => {
      const erreurs = t.s.affichage().marques.filter((m) => m.style === 'erreur');
      expect(erreurs.length).toBeGreaterThan(0);
      expect(t.s.message?.ton).toBe('limite');
    });
    expect(boite(t.s)[0]).toBe(0);
    expect(coups).toContain(22);
  });

  it('maison entière : se déplace d’un bloc avec ses meubles', () => {
    const t = telephone();
    t.s.prendre({ genre: 'plan', plan: planToutFait('chaumiere_double')! });
    t.toucher(10, 10);
    expect(t.s.maisonEntiere).toBe(true);
    expect(t.s.selection.cible?.genre).toBe('maison');
    const lire = () => t.s.partie.etat.meubles.map((m) => poseMonde(t.s.partie.etat, m));
    const avant = lire();
    t.glisser([[10, 10], [10, 11.5]]);
    const apres = lire();
    const dy = apres[0]!.y - avant[0]!.y;
    expect(dy).toBeGreaterThan(1);
    apres.forEach((p, i) => expect(p.y - avant[i]!.y).toBeCloseTo(dy, 6));
    expect(t.pas()).toBe(2);
  });
});

describe('deux doigts', () => {
  it('sans sélection : zooment la carte', () => {
    const t = telephone();
    const e = t.s.camera.vue.echelle;
    t.deux({ x: 195, y: 400 }, 0.5, 1.6);
    expect(t.s.camera.vue.echelle / e).toBeCloseTo(1.6, 2);
  });

  it('avec une pièce seule choisie : la tournent, avec un cran tous les 15 degrés', () => {
    const t = avecPiece();
    t.deux({ x: 195, y: 400 }, (31 * Math.PI) / 180);
    expect(t.s.partie.etat.maisons[0]!.angle).toBeCloseTo(Math.PI / 6, 5);
    t.s.aimant = false;
    t.deux({ x: 195, y: 400 }, (20 * Math.PI) / 180);
    expect(t.s.partie.etat.maisons[0]!.angle).toBeCloseTo((50 * Math.PI) / 180, 2);
    expect(t.pas()).toBe(3);
  });

  it('avec une chose choisie, un vrai pincement zoome quand même', () => {
    const t = avecPiece();
    const e = t.s.camera.vue.echelle;
    t.deux({ x: 195, y: 400 }, 0, 1.6);
    expect(t.s.camera.vue.echelle / e).toBeCloseTo(1.6, 1);
    expect(t.s.partie.etat.maisons[0]!.angle).toBe(0);
  });
});

describe('meubler', () => {
  const avecLit = () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'lit_bois', modele: 0 });
    t.toucher(8, 9);
    faire(t.s, 'terminer');
    return t;
  };

  it('pose, déplace, tourne, change de modèle, duplique et supprime', () => {
    const t = avecLit();
    expect(t.s.main).toBeNull();
    const id = t.s.partie.etat.meubles[0]!.id;
    expect(t.s.selection.cible).toEqual({ genre: 'meuble', meubleId: id });
    t.glisser([[8, 9], [8.6, 9.2]]);
    expect(poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!).x).toBeCloseTo(8.6, 2);
    faire(t.s, 'tourner');
    expect(t.s.partie.etat.meubles[0]!.angle).toBeCloseTo(Math.PI / 2, 5);
    faire(t.s, 'modele');
    expect(t.s.partie.etat.meubles[0]!.modele).toBe(1);
    faire(t.s, 'dupliquer');
    expect(t.s.partie.etat.meubles).toHaveLength(2);
    faire(t.s, 'supprimer');
    expect(t.s.partie.etat.meubles.map((m) => m.id)).toEqual([id]);
    expect(t.pas()).toBe(7);
  });

  it('tourne à deux doigts, et avec la poignée ronde', () => {
    const t = avecLit();
    t.deux({ x: 195, y: 300 }, 0.8);
    expect(t.s.partie.etat.meubles[0]!.angle).toBeCloseTo(Math.PI / 4, 5);
    t.s.annuler();
    const { cy } = t.s.camera.vue;
    expect(cy).toBeGreaterThan(0);
    // Poignée au-dessus du lit (2 m de long), tirée jusqu'à sa droite : un quart de tour.
    const haut = 9 - 1 - t.s.camera.metres(36);
    t.glisser([[8, haut], [9.4, 7.6], [10, 9]]);
    expect(t.s.partie.etat.meubles[0]!.angle).toBeCloseTo(Math.PI / 2, 5);
  });

  it('étire un tapis par son coin', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'tapis', modele: 0 });
    t.toucher(8, 9);
    faire(t.s, 'terminer');
    t.glisser([[9, 9.7], [9.8, 10.2]]);
    expect(tailleMeuble(t.s.partie.etat.meubles[0]!)).toMatchObject({ l: expect.closeTo(2.8, 1), h: expect.closeTo(1.9, 1) });
    const p = poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!);
    expect(p.x - 1.4).toBeCloseTo(7, 1);
  });

  it('glisser depuis le tiroir pose à l’endroit du lâcher', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'chaise', modele: 1 });
    const p = t.px(9, 9);
    t.gestes.adopter(5, { x: 100, y: 800 }, { x: 100, y: 700 });
    t.gestes.bouger(5, p.x, p.y);
    t.gestes.lever(5);
    expect(poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!).x).toBeCloseTo(9, 2);
    expect(t.s.partie.etat.meubles[0]!.modele).toBe(1);
  });
});

describe('jardin', () => {
  it('trace une clôture au doigt, plante et déplace un arbre', () => {
    const t = telephone();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 });
    t.glisser([[5, 14], [9, 14.4], [13, 14]], () => expect(t.s.affichage().apercu?.traces).toHaveLength(1));
    expect(t.s.partie.etat.traces).toHaveLength(1);
    t.s.prendre({ genre: 'exterieur', type: 'chene', modele: 2 });
    t.toucher(9, 8);
    t.glisser([[9, 8], [11, 9]]);
    expect(t.s.partie.etat.exterieurs[0]).toMatchObject({ type: 'chene', modele: 2, x: expect.closeTo(11, 5), y: expect.closeTo(9, 5) });
    expect(t.pas()).toBe(3);
  });

  it('un toucher avec une clôture en main explique le geste', () => {
    const t = telephone();
    t.s.prendre({ genre: 'trace', type: 'haie', modele: 0 });
    t.toucher(9, 9);
    expect(t.s.message?.texte).toMatch(/glisse/);
  });
});

describe('regarder', () => {
  it('toucher une maison ouvre son toit, ailleurs le referme ; glisser bouge la carte', () => {
    const t = avecPiece();
    t.s.changerOutil('regarder');
    t.s.selection.choisir(null);
    expect(t.s.affichage().toitsOuverts).toEqual([]);
    t.toucher(8, 9);
    expect(t.s.affichage().toitsOuverts).toEqual([t.s.partie.etat.maisons[0]!.id]);
    const x = t.s.camera.vue.cx;
    t.glisser([[8, 9], [6, 9]]);
    expect(t.s.camera.vue.cx).toBeCloseTo(x + 2, 4);
    expect(t.pas()).toBe(1);
    t.toucher(3, 14);
    expect(t.s.affichage().toitsOuverts).toEqual([]);
  });

  it('toucher long puis glisser emporte la chose', () => {
    const t = avecPiece();
    t.s.changerOutil('regarder');
    const [a, b] = [t.px(8, 9), t.px(9, 9)];
    t.gestes.poser(8, a.x, a.y);
    vi.advanceTimersByTime(600);
    t.gestes.bouger(8, b.x, b.y);
    t.gestes.lever(8);
    expect(boite(t.s)[0]).toBe(7);
  });

  it('double toucher sur le vide : tout le terrain', () => {
    const t = telephone();
    const p = t.px(9, 9);
    for (const id of [1, 2]) { t.gestes.poser(id, p.x, p.y); t.gestes.lever(id); t.passer(100); }
    for (let i = 0; i < 40; i++) t.s.avancer(1 / 60);
    expect(t.s.camera.vue.echelle).toBeCloseTo(t.s.camera.echelleMin, 5);
  });
});

describe('partie', () => {
  it('l’heure passe pendant un geste sans être perdue, et n’est pas un pas', () => {
    const t = telephone();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'trace', type: 'haie', modele: 0 });
    const debut = t.s.partie.etat.horloge.heure;
    t.glisser([[6, 7], [11, 11]], () => t.s.avancer(10));
    expect(t.s.partie.etat.horloge.heure).toBeCloseTo(debut + 1, 5);
    expect(t.pas()).toBe(1);
  });

  it('n’écrit rien tant que le joueur n’a pas accepté de remplacer une sauvegarde illisible', () => {
    const ecrits: string[] = [];
    const partie = new Partie(undefined, {
      partie: { sauver: async () => { ecrits.push('sauver'); return true; }, finir: async () => { ecrits.push('finir'); return true; }, support: () => null },
      plans: { sauver: async () => true, finir: async () => true },
    });
    partie.ecritureAutorisee = false;
    partie.reglerHeure(3);
    partie.finir();
    expect(ecrits).toEqual([]);
    partie.ecritureAutorisee = true;
    partie.finir();
    expect(ecrits).toEqual(['sauver', 'finir']);
  });

  it('un instantané se relit, un texte abîmé rend null', () => {
    const t = avecPiece();
    const lu = lireInstantane(t.s.partie.instantane());
    expect(lu?.etat.maisons).toEqual(t.s.partie.etat.maisons);
    expect(lireInstantane('{')).toBeNull();
    expect(lireInstantane({ partie: 'x' })).toBeNull();
  });
});
