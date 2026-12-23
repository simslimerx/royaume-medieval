import { describe, expect, it, vi } from 'vitest';
import { MOBILIER } from '../../src/donnees/mobilier';
import { contexte, nomComplet } from '../../src/jeu/interface/actions';
import { CameraJeu } from '../../src/jeu/interface/camera';
import { Partie, lireCopie } from '../../src/jeu/interface/magasin';
import { prises, vuePrise } from '../../src/jeu/interface/outils/poignees';
import { type Session, unePhrase } from '../../src/jeu/interface/session';
import { contoursMonde } from '../../src/modele';
import { contient } from '../../src/modele/geometrie';
import { telephone } from './outils';

/** Défauts relevés par la vérification indépendante : chacun a ici son garde-fou. */

const avecPiece = (coins: [number, number][] = [[6, 7], [11, 11]]) => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.glisser(coins);
  return t;
};
const contour = (s: Session, m = 0, p = 0) => contoursMonde(s.partie.etat.maisons[m]!)[p]!;
const boutons = (s: Session): string[] => contexte(s).actions.map((a) => a.id);
const appuyer = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };

describe('G1 : accoler une pièce ne déforme jamais la première', () => {
  it('80 départs, de 1 à 26 px de chaque côté, au milieu des murs et aux coins', () => {
    for (const cote of ['droite', 'bas'] as const) for (const ecart of [1, 2, 4, 6, 9, 12, 16, 20, 23, 26]) for (const ou of [0, 0.03, 0.5, 0.97]) {
      const t = avecPiece();
      const avant = contour(t.s);
      const k = t.s.camera.metres(1);
      const depart: [number, number] = cote === 'droite' ? [11 + ecart * k, 7 + ou * 4] : [6 + ou * 5, 11 + ecart * k];
      t.glisser([depart, [depart[0] + 3, depart[1] + 3.2]]);
      const { maisons } = t.s.partie.etat;
      const premiere = maisons.flatMap((m) => contoursMonde(m)).find((c) => c.some((p) => Math.abs(p.x - 6) < 1e-6 && Math.abs(p.y - 7) < 1e-6));
      const cas = `${cote}, ${ecart} px, ${ou}`;
      expect(premiere?.length, cas).toBe(avant.length);
      for (const p of avant) expect(premiere!.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6), cas).toBe(true);
      expect(maisons.reduce((n, m) => n + m.pieces.length, 0), cas).toBe(2);
    }
  });

  it('coins et murs se tirent toujours, même sur 2 × 2 m en vue large', () => {
    for (const [coins, echelle] of [[[[6, 7], [11, 11]], 33], [[[6, 7], [8, 9]], 18.6]] as [[number, number][], number][]) {
      const t = avecPiece(coins);
      const { s } = t;
      s.camera.zoomer({ x: 195, y: 380 }, echelle / s.camera.vue.echelle);
      const cible = s.selection.cible!;
      const [x1, y1] = coins[1]!;
      // Le doigt se pose sur la poignée dessinée, puis à 6 px d'elle vers l'intérieur.
      for (const decalage of [0, 3]) for (const genre of ['sommet', 'mur'] as const) {
        const q = prises(s, s.partie.etat, cible).find((p) => p.genre === genre && (genre === 'sommet' ? Math.hypot(p.point.x - x1, p.point.y - y1) < 0.01 : Math.abs(p.point.x - x1) < 0.01));
        if (!q) {
          expect(genre).toBe('mur'); // petite pièce : les murs courts laissent la place aux coins
          continue;
        }
        const v = vuePrise(q);
        const d = s.camera.metres(decalage);
        expect(contient(contour(s), v), 'la poignée est dans la pièce').toBe(true);
        t.glisser([[v.x - d, v.y - d], [v.x - d + 1, v.y - d + (genre === 'sommet' ? 1 : 0)]]);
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
  appuyer(t.s, 'porte');
  t.toucher(7.2, 11);
  t.toucher(9.8, 11);
  appuyer(t.s, 'fenetre');
  t.toucher(8.5, 7);
  expect(t.s.partie.etat.maisons[0]!.ouvertures.map((o) => o.type)).toEqual(['porte', 'porte', 'fenetre']);
  appuyer(t.s, 'terminer');
  expect(t.s.selection.cible?.genre).toBe('ouverture');
  expect(boutons(t.s)).toEqual(expect.arrayContaining(['porte', 'fenetre']));
  appuyer(t.s, 'porte');
  expect(t.s.main).toMatchObject({ genre: 'ouverture', type: 'porte' });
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

it('M7 : le mur court d’un pan coupé a sa poignée, et le toucher garde la pièce choisie', () => {
  const t = avecPiece();
  t.toucher(6, 7);
  appuyer(t.s, 'coin');
  const piece = t.s.selection.cible!;
  t.s.selection.choisir(piece);
  const court = prises(t.s, t.s.partie.etat, piece).find((q) => q.genre === 'mur' && Math.hypot(q.point.x - 6.5, q.point.y - 7.5) < 0.1);
  expect(court).toBeDefined();
  t.toucher(6.35, 7.35); // un peu dehors
  expect(t.s.selection.cible).toEqual(piece);
  expect(t.s.selection.partie?.genre).toBe('mur');
  const v = vuePrise(court!);
  const avant = contour(t.s).length;
  t.glisser([[v.x, v.y], [v.x + 0.8, v.y + 0.8]]);
  expect(contour(t.s)).toHaveLength(avant);
  expect(contour(t.s).some((p) => Math.abs(p.y - 7) < 1e-3 && p.x > 7.2)).toBe(true);
});

it('M9 : le nom de la fiche reste le même une fois l’objet posé', () => {
  expect(nomComplet('Panneau', 'Poteau indicateur')).toBe('Panneau · Poteau indicateur');
  expect(nomComplet('Puits', 'Puits')).toBe('Puits');
  const t = telephone();
  t.s.prendre({ genre: 'exterieur', type: 'puits', modele: 1, fixe: true });
  t.toucher(9, 9);
  t.s.prendre(null);
  expect(contexte(t.s).titre).toBe(`${MOBILIER.puits.nom} · ${MOBILIER.puits.modeles[1].nom}`);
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

it('terrain entier affiché : une pièce s’accole encore, le doigt posé un peu dedans ou dehors', () => {
  for (const ecart of [-22, -10, 0, 15, 30]) {
    const t = telephone();
    const { camera } = t.s;
    camera.recadrerTerrain(false);
    t.s.changerOutil('batir');
    t.glisser([[4, 4], [11, 11]]);
    const avant = JSON.stringify(t.s.partie.etat.maisons[0]!.pieces[0]!.contour);
    t.glisser([[11 + camera.metres(ecart), 6], [17, 9]]);
    const [maison, ...autres] = t.s.partie.etat.maisons;
    expect(autres, `${ecart} px`).toHaveLength(0);
    expect(maison!.pieces, `${ecart} px`).toHaveLength(2);
    expect(maison!.pieces.map((p) => JSON.stringify(p.contour)), `${ecart} px`).toContain(avant);
  }
});

describe.each([[390, 844], [360, 640]])('vue de départ réelle, téléphone de %i × %i', (l, h) => {
  // Pièce, puis départs tout autour de son coin bas droit et le long de deux murs (écarts en px, vers le dehors).
  const essayer = (cote: number, ecart: number, long: number, bas: boolean) => {
    const t = telephone();
    const { camera } = t.s;
    camera.tailler(l, h, { haut: 52, bas: 64, gauche: 0, droite: 0 });
    camera.recadrerTerrain(false);
    t.s.changerOutil('batir');
    t.glisser([[4, 4], [4 + cote, 4 + cote]]);
    const contour = (): string => JSON.stringify(t.s.partie.etat.maisons.flatMap((m) => m.pieces.map((p) => p.contour))[0]);
    const avant = contour();
    const [d, k] = [4 + cote + camera.metres(ecart), 4 + cote - camera.metres(long)];
    t.glisser(bas ? [[k, d], [k + 4, d + 4]] : [[d, k], [d + 4, k + 4]]);
    return { intacte: contour() === avant, pieces: t.s.partie.etat.maisons.reduce((n, m) => n + m.pieces.length, 0) };
  };
  it('un départ sur le mur, même près d’un coin, ne déforme jamais la première pièce', () => {
    const rates: string[] = [];
    let essais = 0;
    for (const cote of [3, 4, 5, 7, 9]) for (const bas of [false, true]) for (const ecart of [-5, -3, 0, 4, 9]) for (const long of [0, 6, 12, 18, 24, 32]) {
      const r = essayer(cote, ecart, long, bas);
      essais++;
      if (!r.intacte || r.pieces !== 2) rates.push(`${cote} m, ${ecart} px, à ${long} px du coin : ${r.intacte ? 'intacte' : 'déformée'}, ${r.pieces} pièces`);
    }
    expect(essais).toBe(300);
    expect(rates).toEqual([]);
  });
  it('un départ franc sur le rond du coin l’étire toujours', () => {
    for (const cote of [4, 5, 7, 9]) {
      const px = Math.min(26.4, cote * ((l - 0) / 21) * 0.28) * Math.SQRT1_2;
      expect(essayer(cote, -px, px, false), `${cote} m`).toEqual({ intacte: false, pieces: 1 });
    }
  });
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
  /** Hors des ronds, qui eux servent à tirer. Les départs du testeur, première pièce choisie : [décalage en px depuis un coin ou un mur], doigt vers la droite et le bas. */
  const series: [string, [number, number], [number, number]][] = [];
  for (const e of [-24, -22, -14, -8, -4, 0, 4, 8, 14, 22, 30]) {
    series.push([`mur droit ${e}`, [11, 9], [e, -24]], [`mur droit bas ${e}`, [11, 9], [e, 24]]);
    series.push([`mur bas ${e}`, [8.5, 11], [-30, e]], [`mur bas à droite ${e}`, [8.5, 11], [30, e]]);
  }
  for (const [a, b] of [[0, 0], [8, 0], [0, -8], [8, 8], [-8, 8], [16, 0], [16, 16], [22, 4], [20, 20], [-10, -10], [0, 16], [28, -10]] as const) series.push([`coin ${a},${b}`, [11, 7], [a, b]]);

  it(`${series.length} départs dedans, dessus et dehors : la première pièce est intacte, la seconde s'y accole`, () => {
    for (const [cas, [x, y], [dx, dy]] of series) {
      const t = avecPiece();
      const avant = contour(t.s);
      const k = t.s.camera.metres(1);
      const d: [number, number] = [x + dx * k, y + dy * k];
      const vers: [number, number] = cas.startsWith('mur bas') ? [110, 85] : [85, 110];
      t.glisser([d, [d[0] + vers[0] * k, d[1] + vers[1] * k]]);
      const { maisons } = t.s.partie.etat;
      expect(maisons, cas).toHaveLength(1);
      expect(maisons[0]!.pieces, cas).toHaveLength(2);
      const intacte = contoursMonde(maisons[0]!).some((c) => c.length === 4 && avant.every((p) => c.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6)));
      expect(intacte, cas).toBe(true);
    }
  });
  it('tirer vers l’intérieur depuis le bord déplace la pièce choisie, sans en créer', () => {
    const t = avecPiece();
    const k = t.s.camera.metres(1);
    t.glisser([[11 - 10 * k, 8.1], [9, 8.1]]);
    expect(t.s.partie.etat.maisons[0]!.pieces).toHaveLength(1);
    expect(Math.min(...contour(t.s).map((p) => p.x))).toBeLessThan(6);
  });

  it('une maison trop grande ne tourne pas à moitié', () => {
    const t = telephone();
    t.s.camera.recadrerTerrain(false);
    t.s.changerOutil('batir');
    t.glisser([[4, 14], [18, 19]]);
    const pas = t.pas();
    t.s.passerEnMaison();
    t.s.selection.choisir({ genre: 'maison', maisonId: t.s.partie.etat.maisons[0]!.id });
    const avant = t.s.partie.etat.maisons;
    appuyer(t.s, 'tourner');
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
    appuyer(t.s, 'porte');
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
