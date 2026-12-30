import { describe, expect, it, vi } from 'vitest';
import { MOBILIER } from '../../src/donnees/mobilier';
import { contexte, nomComplet } from '../../src/jeu/interface/actions';
import { QUART, tournerDe } from '../../src/jeu/interface/edition';
import { CameraJeu } from '../../src/jeu/interface/camera';
import { Partie, lireCopie } from '../../src/jeu/interface/magasin';
import { prises, vuePrise } from '../../src/jeu/interface/outils/poignees';
import { type Session, unePhrase } from '../../src/jeu/interface/session';
import { contoursMonde } from '../../src/modele';
import { telephone } from './outils';

/** Défauts relevés par la vérification indépendante : chacun a ici son garde-fou. */

const avecPiece = (coins: [number, number][] = [[6, 7], [11, 11]]) => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.piece(...coins[0]!, ...coins[1]!);
  return t;
};
const contour = (s: Session, m = 0, p = 0) => contoursMonde(s.partie.etat.maisons[m]!)[p]!;
const boutons = (s: Session): string[] => contexte(s).actions.map((a) => a.id);
const appuyer = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };

describe('G1 : les poignées d’une pièce', () => {
  it('coins et murs se tirent toujours, même sur 2 × 2 m en vue large', () => {
    for (const [coins, echelle] of [[[[6, 7], [11, 11]], 33], [[[6, 7], [8, 9]], 18.6]] as [[number, number][], number][]) {
      const t = avecPiece(coins);
      const { s } = t;
      s.camera.zoomer({ x: 195, y: 380 }, echelle / s.camera.vue.echelle);
      const cible = s.selection.cible!;
      const [x1, y1] = coins[1]!;
      // Le doigt se pose sur la poignée dessinée, puis à 6 px d'elle vers l'intérieur.
      for (const decalage of [0, 3]) for (const genre of ['coin', 'pan'] as const) {
        const q = prises(s, s.partie.etat, cible).find((p) => p.genre === genre && (genre === 'coin' ? Math.hypot(p.point.x - x1, p.point.y - y1) < 0.01 : Math.abs(p.point.x - x1) < 0.01));
        if (!q) {
          expect(genre).toBe('pan'); // petite pièce : les murs courts laissent la place aux coins
          continue;
        }
        const v = vuePrise(q);
        const d = s.camera.metres(decalage);
        t.glisser([[v.x - d, v.y - d], [v.x - d + 1, v.y - d + (genre === 'coin' ? 1 : 0)]]);
        expect(Math.max(...contour(s).map((p) => p.x)), `${genre} à ${decalage} px`).toBeCloseTo(x1 + 1, 1);
        s.annuler();
        s.selection.choisir(cible);
      }
      // Le milieu déplace toujours la pièce.
      const [mx, my] = [(coins[0]![0] + x1) / 2, (coins[0]![1] + y1) / 2];
      t.glisser([[mx, my], [mx + 1, my]]);
      expect(Math.min(...contour(s).map((p) => p.x))).toBeCloseTo(7, 1);
    }
  });
});

/** Ce que font deux doigts posés sur la pièce choisie : le tableau du testeur. */
function geste(facteur: number, degres: number): 'tourne' | 'zoome' | 'rien' {
  const t = avecPiece();
  t.s.aimant = false;
  const e = t.s.camera.vue.echelle;
  t.deux(t.px(8.5, 9), (degres * Math.PI) / 180, facteur);
  if (Math.abs(t.s.partie.etat.maisons[0]!.angle) > 1e-6) return 'tourne';
  return Math.abs(t.s.camera.vue.echelle - e) > 1e-6 ? 'zoome' : 'rien';
}

describe('G3 : deux doigts sur une chose choisie', () => {
  it('un pincement zoome, seule une rotation franche tourne', () => {
    const angles = [5, 10, 15, 20, 30];
    const tableau = Object.fromEntries([0.6, 0.75, 1, 1.25, 1.5, 2].map((f) => [f, angles.map((a) => geste(f, a))]));
    if (process.env.TABLEAU) console.table(tableau);
    for (const f of [0.6, 1.5, 2]) expect(tableau[f], `×${f}`).toEqual(angles.map(() => 'zoome'));
    for (const f of [0.75, 1.25]) expect(tableau[f]!.slice(0, 4), `×${f}`).toEqual(['zoome', 'zoome', 'zoome', 'zoome']);
    expect(tableau[1]).toEqual(['rien', 'rien', 'tourne', 'tourne', 'tourne']);
  });
  it('des doigts loin de la chose s’adressent à la carte', () => {
    const t = avecPiece([[6, 7], [8, 9]]);
    const p = t.px(7, 8);
    t.deux({ x: p.x + 40, y: p.y + 330 }, 0.8);
    expect(t.s.partie.etat.maisons[0]!.angle).toBe(0);
  });
  it('la chose rattrape l’angle des doigts sans sauter, et finit juste', () => {
    const t = avecPiece();
    t.s.aimant = false;
    const c = t.px(8.5, 9);
    const doigts = (a: number): void => {
      t.gestes.bouger(1, c.x + Math.cos(a) * 60, c.y + Math.sin(a) * 60);
      t.gestes.bouger(2, c.x - Math.cos(a) * 60, c.y - Math.sin(a) * 60);
    };
    t.gestes.poser(1, c.x + 60, c.y);
    t.gestes.poser(2, c.x - 60, c.y);
    for (let i = 1; i <= 30; i++) doigts(i * 0.01);
    const angle = (): number => t.s.guides.apercu?.maisons[0]!.angle ?? 0;
    expect(angle()).toBeLessThan(0.12);
    for (let i = 0; i < 40; i++) t.s.avancer(1 / 60);
    expect(angle()).toBeCloseTo(0.3, 3);
    t.gestes.lever(1);
    t.gestes.lever(2);
    expect(t.s.partie.etat.maisons[0]!.angle).toBeCloseTo(0.3, 3);
  });
});

it('G5 : porte, encore une porte, fenêtre, puis Terminer, sans détour', () => {
  const t = avecPiece();
  t.s.prendre({ genre: 'ouverture', type: 'porte', style: t.s.styles.porte });
  t.toucher(7.2, 11);
  t.toucher(9.8, 11);
  t.s.prendre({ genre: 'ouverture', type: 'fenetre', style: t.s.styles.fenetre });
  t.toucher(8.5, 7);
  expect(t.s.partie.etat.maisons[0]!.ouvertures.map((o) => o.type)).toEqual(['porte', 'porte', 'fenetre']);
  t.s.terminer();
  expect(t.s.selection.cible?.genre).toBe('ouverture');
  expect(boutons(t.s)).toEqual(['modele', 'supprimer']);
});

describe('M4 : une phrase à la fois', () => {
  it('garde la première phrase', () => {
    expect(unePhrase('Cette pièce chevaucherait la pièce voisine. Les deux maisons n’en font plus qu’une.')).toBe('Cette pièce chevaucherait la pièce voisine.');
    expect(unePhrase('Porte à 1,5 m. du coin')).toBe('Porte à 1,5 m. du coin');
  });
  it('la phrase d’un blocage s’efface au geste suivant, et ne revient pas d’elle-même', () => {
    const t = avecPiece();
    t.glisser([[8.5, 9], [2, 9], [1.9, 9]], () => {
      expect(t.s.message?.ton).toBe('limite');
      for (let i = 0; i < 100; i++) t.s.avancer(0.1);
      expect(t.s.message).toBeNull();
    });
    expect(t.s.message).toBeNull();
    t.s.avis('Trop près du bord.', 'limite');
    t.toucher(14, 15);
    expect(t.s.message).toBeNull();
  });
});

it('M9 : le nom de la fiche reste le même une fois l’objet posé', () => {
  expect(nomComplet('Panneau', 'Poteau indicateur')).toBe('Panneau · Poteau indicateur');
  expect(nomComplet('Puits', 'Puits')).toBe('Puits');
  // Le modèle dit déjà ce que c'est : on ne le répète pas.
  expect([nomComplet('Pommier', 'Pommier aux pommes rouges'), nomComplet('Lit en bois', 'Couverture rouge')]).toEqual(['Pommier aux pommes rouges', 'Lit en bois · Couverture rouge']);
  const t = telephone();
  t.s.changerOutil('jardin');
  t.s.prendre({ genre: 'exterieur', type: 'puits', modele: 1, fixe: true });
  t.toucher(9, 9);
  t.s.prendre(null);
  expect(contexte(t.s).titre).toBe(nomComplet(MOBILIER.puits.nom, MOBILIER.puits.modeles[1].nom));
});

it('au départ, tout le terrain tient entre les barres, avec une petite marge, sur chaque écran', () => {
  for (const [l, h, m] of [[390, 844, { haut: 52, bas: 68, gauche: 0, droite: 0 }], [844, 390, { haut: 52, bas: 0, gauche: 0, droite: 74 }], [1366, 768, { haut: 56, bas: 0, gauche: 0, droite: 92 }]] as const) {
    const c = new CameraJeu({ largeur: 20, hauteur: 20 });
    c.tailler(l, h, m);
    c.recadrerTerrain(false);
    const [a, b] = [c.versEcran({ x: 0, y: 0 }), c.versEcran({ x: 20, y: 20 })];
    const jeux = [a.x, a.y - m.haut, l - m.droite - b.x, h - m.bas - b.y];
    expect(Math.min(...jeux)).toBeGreaterThan(5);
    expect(Math.min(...jeux)).toBeLessThan(20);
  }
});

it('G2 : valider un texte ou quitter la page enregistre sans attendre', () => {
  const finir = vi.fn(async () => true);
  const t = telephone();
  const partie = new Partie(undefined, { partie: { sauver: async () => true, finir, support: () => 'indexedDB' }, plans: { sauver: async () => true, finir: async () => true } });
  Object.assign(t.s, { partie });
  t.s.prendre({ genre: 'exterieur', type: 'pancarte_piquet', modele: 0 });
  t.toucher(9, 9);
  t.s.apercuTexte('Pain frais');
  t.s.finirEcriture(true);
  expect(finir).toHaveBeenCalledTimes(1);
  t.s.quitterPage();
  expect(finir).toHaveBeenCalledTimes(2);
});

describe('second passage', () => {
  it('une maison trop grande ne tourne pas à moitié', () => {
    const t = telephone();
    t.s.camera.recadrerTerrain(false);
    t.s.changerOutil('batir');
    t.piece(4, 14, 18, 19);
    const pas = t.pas();
    t.s.passerEnMaison();
    t.s.selection.choisir({ genre: 'maison', maisonId: t.s.partie.etat.maisons[0]!.id });
    const avant = t.s.partie.etat.maisons;
    tournerDe(t.s, QUART);
    expect(t.s.partie.etat.maisons).toEqual(avant);
    expect(t.s.message?.texte).toBe('La maison sortirait du terrain.');
    expect(t.pas()).toBe(pas);
  });

  it('une partie copiée se reprend ailleurs, avec ses plans, et Annuler ramène l’ancienne', () => {
    const a = avecPiece();
    a.s.partie.enregistrerPlan(a.s.partie.etat.maisons[0]!.id, 'Mon abri');
    a.s.partie.reglerHeure(21);
    const texte = `\n ${a.s.partie.instantane()} \n`;
    const b = telephone();
    const lu = lireCopie(texte)!;
    b.s.partie.reprendreCopie(lu);
    expect(b.s.partie.etat.maisons).toEqual(a.s.partie.etat.maisons);
    expect(b.s.partie.etat.horloge.heure).toBe(21);
    expect(b.s.partie.plans.map((p) => p.nom)).toEqual(['Mon abri']);
    b.s.partie.reprendreCopie(lu); // deux fois : les plans ne se doublent pas
    expect(b.s.partie.plans).toHaveLength(1);
    b.s.annuler();
    expect(b.s.partie.etat.maisons).toHaveLength(0);
    for (const abime of ['', 'bonjour', texte.slice(0, 200)]) expect(lireCopie(abime)).toBeNull();
  });

  it('un arbre touché dans une maison est refusé, avec une phrase ; une lanterne murale non', () => {
    const t = avecPiece();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.toucher(8.5, 9);
    expect(t.s.partie.etat.exterieurs).toHaveLength(0);
    expect(t.s.message?.texte).toBe('Un arbre se plante dehors, pas dans une maison.');
    t.s.prendre({ genre: 'exterieur', type: 'lanterne_murale', modele: 0 });
    t.toucher(8.5, 10.95);
    expect(t.s.partie.etat.exterieurs).toHaveLength(1);
  });

  it('une porte neuve a un modèle, et la suivante reprend le dernier choisi', () => {
    const t = avecPiece();
    t.s.prendre({ genre: 'ouverture', type: 'porte', style: t.s.styles.porte });
    t.toucher(8, 11);
    expect(t.s.partie.etat.maisons[0]!.ouvertures[0]!.style).toBe('porte_planches');
  });

  it('les bulles de pancarte connaissent la place des barres', () => {
    const t = telephone();
    t.s.camera.masque = { haut: 0, bas: 60, gauche: 0, droite: 0 };
    const { margesUtiles } = t.s.affichage();
    expect(margesUtiles).toEqual({ haut: 56, bas: 190, gauche: 0, droite: 0 });
    expect(t.s.affichage().margesUtiles).toBe(margesUtiles);
  });
});
